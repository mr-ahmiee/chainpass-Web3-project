// Measures gas for every action: npx hardhat run scripts/gas-report.js
// Uses the in-memory chain. For Sepolia it copies the contracts' state into read-only
// eth_estimateGas requests, so it sends no transaction there and needs no key.

const SEPOLIA = process.env.SEPOLIA_RPC_URL || "https://ethereum-sepolia-rpc.publicnode.com";
const DAY = 86400;
const usdt = (n) => ethers.utils.parseUnits(String(n), 6);
const uints = (...names) => names.map((name) => ({ name, type: "uint256" }));

async function main() {
  const [admin, organizer, ahmed, sami, zara] = await ethers.getSigners();
  const token = await (await ethers.getContractFactory("MockUSDT")).deploy();
  const tickets = await (await ethers.getContractFactory("ChainPassTickets")).deploy(token.address, admin.address, 0);
  const setup = [];
  const local = [];
  const send = async (promise, label) => {
    const receipt = await (await promise).wait();
    setup.push(receipt.transactionHash);
    if (label) local.push([label, receipt.gasUsed.toNumber()]);
    return receipt;
  };
  local.push(["Deploy MockUSDT", (await token.deployTransaction.wait()).gasUsed.toNumber()]);
  local.push(["Deploy ChainPassTickets", (await tickets.deployTransaction.wait()).gasUsed.toNumber()]);
  setup.push(token.deployTransaction.hash, tickets.deployTransaction.hash);

  await send(tickets.setFees(500, 200, admin.address));
  await send(tickets.grantRole(await tickets.EVENT_MANAGER_ROLE(), admin.address));
  await send(tickets.grantRole(await tickets.SETTLER_ROLE(), admin.address));
  for (const buyer of [ahmed, sami, zara]) await send(token.connect(buyer).mint(buyer.address, usdt(1000)));

  const now = (await ethers.provider.getBlock("latest")).timestamp;
  const config = {
    payout: organizer.address, price: usdt(10), supply: 500, checkInAt: now + 10 * DAY, endsAt: now + 11 * DAY,
    disputeWindow: 0, minResalePrice: usdt(5), maxResalePrice: usdt(15), royaltyBps: 500, detailsHash: ethers.utils.id("details"),
  };
  const permit = async (signer, value, chainId = 31337) => {
    const deadline = now + 5 * DAY;
    const signature = await signer._signTypedData(
      { name: "Mock USDT", version: "1", chainId, verifyingContract: token.address },
      { Permit: [{ name: "owner", type: "address" }, { name: "spender", type: "address" }, ...uints("value", "nonce", "deadline")] },
      { owner: signer.address, spender: tickets.address, value, nonce: await token.nonces(signer.address), deadline });
    const { v, r, s } = ethers.utils.splitSignature(signature);
    return { value, deadline, v, r, s };
  };
  const listing = async (seller, ticketId, price, chainId = 31337) => {
    const l = { ticketId, price, nonce: await tickets.listingNonce(ticketId), expiry: now + 5 * DAY };
    return [l, await seller._signTypedData({ name: "ChainPass", version: "2", chainId, verifyingContract: tickets.address }, { Listing: uints("ticketId", "price", "nonce", "expiry") }, l)];
  };

  await send(tickets.createEvent(config, true), "Create event");
  await send(tickets.connect(ahmed).purchaseTicketWithPermit(1, await permit(ahmed, usdt(10))), "First ticket of an event, with permit");
  await send(tickets.connect(sami).purchaseTicketWithPermit(1, await permit(sami, usdt(10))), "Buy ticket with permit");
  await send(token.connect(zara).approve(tickets.address, usdt(500)), "Approve a spending limit");
  await send(tickets.connect(zara).purchaseTicket(1), "Buy ticket with an existing limit");

  const sepolia = await estimateOnSepolia({ setup, token, tickets, ahmed, sami, zara, permit, listing }).catch((error) => error.message);

  await send(tickets.connect(sami).buyListedTicketWithPermit(...(await listing(ahmed, 1000001, usdt(12))), await permit(sami, usdt(12))), "Buy resale ticket with permit");
  await send(tickets.connect(zara).cancelListings(1000003), "Remove a listing");

  const tiers = [{ price: usdt(25), supply: 50, sold: 0 }, { price: usdt(60), supply: 10, sold: 0 }];
  await send(tickets.createEvent(config, true));
  await send(tickets.createTieredEvent(config, tiers, true), "Create event with VIP and Platinum");
  await send(tickets.connect(sami).purchaseTicketsWithPermit(3, 0, 1, await permit(sami, usdt(10))));
  await send(tickets.connect(sami).purchaseTicketsWithPermit(3, 1, 1, await permit(sami, usdt(25))));
  await send(tickets.connect(sami).purchaseTicketsWithPermit(3, 0, 1, await permit(sami, usdt(10))), "Buy General ticket (event with types)");
  await send(tickets.connect(sami).purchaseTicketsWithPermit(3, 1, 1, await permit(sami, usdt(25))), "Buy VIP ticket (event with types)");
  await send(tickets.connect(sami).purchaseTicketsWithPermit(3, 0, 10, await permit(sami, usdt(100))), "Buy ten tickets together");
  for (let i = 0; i < 11; i++) await send(tickets.connect(zara).purchaseTicket(2));
  await send(tickets.cancelEvent(2), "Cancel event");
  await send(tickets.connect(zara).refundTickets([2000001]), "Refund one ticket");
  await send(tickets.refundTickets(Array.from({ length: 10 }, (_, i) => 2000002 + i)), "Refund ten tickets together");
  await ethers.provider.send("evm_setNextBlockTimestamp", [config.endsAt + 1]);
  await send(tickets.completeEvent(1), "Mark completed");
  await send(tickets.settleEvent(1), "Settle event");

  console.log("\nLocal chain (Hardhat)");
  for (const [label, gas] of local) console.log(`${label.padEnd(42)} ${gas.toLocaleString("en-US").padStart(11)}`);
  console.log("\nSepolia estimates (read-only)");
  if (typeof sepolia === "string") console.log(`Not available: ${sepolia.slice(0, 300)}`);
  else for (const [label, gas] of sepolia) console.log(`${label.padEnd(42)} ${gas.toLocaleString("en-US").padStart(11)}`);
}

async function estimateOnSepolia({ setup, token, tickets, ahmed, sami, zara, permit, listing }) {
  const rpc = async (method, params) => {
    const response = await fetch(SEPOLIA, {
      method: "POST", headers: { "content-type": "application/json" }, signal: AbortSignal.timeout(20000),
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    });
    const { result, error } = await response.json();
    if (error) throw new Error(error.message);
    return result;
  };
  // Every storage slot the setup wrote, read back with its final value
  const slots = new Set();
  for (const hash of setup) {
    const { structLogs } = await ethers.provider.send("debug_traceTransaction", [hash, { disableMemory: true, disableStorage: true }]);
    for (const { op, stack } of structLogs) if (op === "SSTORE") slots.add(ethers.utils.hexZeroPad("0x" + stack[stack.length - 1].replace(/^0x/, ""), 32));
  }
  const overrides = {};
  for (const { address } of [token, tickets]) {
    const state = {};
    for (const slot of slots) {
      const value = await ethers.provider.send("eth_getStorageAt", [address, ethers.utils.hexStripZeros(slot) === "0x" ? "0x0" : ethers.utils.hexValue(slot), "latest"]);
      if (BigInt(value) !== 0n) state[slot] = value;
    }
    overrides[address] = { code: await ethers.provider.getCode(address), state };
  }
  for (const { address } of [ahmed, sami, zara]) overrides[address] = { balance: "0xde0b6b3a7640000", code: "0x" };
  const id = 11155111;
  const calls = [
    ["Buy ticket with permit", sami, tickets, "purchaseTicketWithPermit", [1, await permit(sami, usdt(10), id)]],
    ["Buy ticket with an existing limit", zara, tickets, "purchaseTicket", [1]],
    ["Approve a spending limit", ahmed, token, "approve", [tickets.address, usdt(500)]],
    ["Buy resale ticket with permit", sami, tickets, "buyListedTicketWithPermit", [...(await listing(ahmed, 1000001, usdt(12), id)), await permit(sami, usdt(12), id)]],
    ["Remove a listing", ahmed, tickets, "cancelListings", [1000001]],
  ];
  const rows = [];
  for (const [label, from, contract, method, args] of calls) {
    const tx = { from: from.address, to: contract.address, data: contract.interface.encodeFunctionData(method, args) };
    rows.push([label, Number(await rpc("eth_estimateGas", [tx, "latest", overrides]))]);
  }
  rows.push(["Gas price (gwei)", Number(ethers.utils.formatUnits(await rpc("eth_gasPrice", []), 9))]);
  return rows;
}

main().then(() => process.exit(0), (error) => { console.error(error); process.exit(1); });
