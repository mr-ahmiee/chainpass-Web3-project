// Runs the whole money and ticket flow with real transactions on a ChainPass server: node scripts/smoke-test.js <address>
// Sepolia or the local chain only. Makes two short DEMO events, two throwaway customer wallets, and checks every receipt.
// Events are approved with the operator key from .env, the same wallet the server uses for the admin page.
const { ethers } = require("ethers");
const { createClient } = require("./sample-events");
const { setting } = require("./settings");
const { abi } = require("../frontend/src/contracts/ChainPassTickets.json");
const token20 = require("../frontend/src/contracts/MockUSDT.json").abi;

const site = (process.argv[2] || "").replace(/\/$/, "");
const usdt = (n) => ethers.utils.parseUnits(String(n), 6);
const uints = (...names) => names.map((name) => ({ name, type: "uint256" }));
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const links = [];
let passed = 0;
const ok = (condition, name) => { if (!condition) throw new Error(`Check failed: ${name}`); passed++; console.log(`  OK  ${name}`); };

(async () => {
  const visitor = createClient(site), organizer = createClient(site);
  const { chainId, contract } = await visitor("/status");
  if (![31337, 11155111].includes(chainId)) throw new Error("Only for test networks.");
  const local = chainId === 31337;
  const provider = new ethers.providers.StaticJsonRpcProvider(process.env.RPC_URL || (local ? "http://127.0.0.1:8545" : setting("SEPOLIA_RPC_URL") || "https://ethereum-sepolia-rpc.publicnode.com"), chainId);
  if (local) provider.pollingInterval = 200;
  const wallet = (key, i) => (local ? ethers.Wallet.fromMnemonic("test test test test test test test test test test test junk", `m/44'/60'/0'/0/${i}`) : new ethers.Wallet(setting(key))).connect(provider);
  const deployer = wallet("DEPLOYER_PRIVATE_KEY", 0), operator = wallet("OPERATOR_PRIVATE_KEY", 0);
  // Only for this run, only with test money, and never saved
  const [alice, bob] = [0, 1].map(() => ethers.Wallet.createRandom().connect(provider));
  const tickets = new ethers.Contract(contract, abi, provider);
  const token = new ethers.Contract(await tickets.token(), token20, provider);

  const send = async (label, sent) => {
    const tx = await sent;
    const receipt = await tx.wait();
    if (receipt.status !== 1) throw new Error(`${label} failed`);
    links.push([label, receipt.transactionHash, receipt.gasUsed.toNumber()]);
    console.log(`  tx  ${label}: ${receipt.transactionHash} (gas ${receipt.gasUsed})`);
    await sleep(local ? 0 : 3000); // the public endpoint's nodes follow each other with a small delay
    return receipt;
  };
  const chainTime = async () => (await provider.getBlock("latest")).timestamp;
  const until = async (time, what) => {
    if (local) { await provider.send("evm_setNextBlockTimestamp", [Math.max(time, (await chainTime()) + 1)]); await provider.send("evm_mine", []); return; }
    console.log(`  ... waiting for ${what}, about ${Math.max(0, Math.ceil((time - (await chainTime())) / 60))} min`);
    while ((await chainTime()) < time) await sleep(10000);
  };
  const permit = async (signer, value) => {
    const [nonce, deadline] = [await token.nonces(signer.address), (await chainTime()) + 3600];
    const signature = await signer._signTypedData({ name: await token.name(), version: "1", chainId, verifyingContract: token.address },
      { Permit: [{ name: "owner", type: "address" }, { name: "spender", type: "address" }, ...uints("value", "nonce", "deadline")] }, { owner: signer.address, spender: contract, value, nonce, deadline });
    const { v, r, s } = ethers.utils.splitSignature(signature);
    return { value, deadline, v, r, s };
  };
  const minted = (receipt) => receipt.logs.filter((l) => l.address === contract).map((l) => tickets.interface.parseLog(l)).filter((l) => l.name === "TicketPurchased").map((l) => l.args.ticketId.toNumber());

  console.log(`Site ${site}\nChain ${chainId}, contract ${contract}\n\n1. Customer wallets`);
  for (const [name, w] of [["first", alice], ["second", bob]]) {
    await send(`Test ETH for the ${name} customer`, deployer.sendTransaction({ to: w.address, value: ethers.utils.parseEther("0.003") }));
    await send(`Test USDT for the ${name} customer`, token.connect(w).mint(w.address, usdt(1000)));
  }

  console.log("\n2. Organizer sends two events, the operator wallet approves them");
  await organizer("/organizer/register", { username: `smoke-${Date.now().toString(36)}`, password: ethers.utils.hexlify(ethers.utils.randomBytes(20)) });
  const now = Math.max(await chainTime(), Math.floor(Date.now() / 1000));
  const events = [];
  for (const name of ["System Check: Payout", "System Check: Refund"]) {
    const request = await organizer("/organizer/requests", {
      name, artist: "Test signal", description: "Automatic test of ChainPass. Not a real event.", venue: "Test Hall", city: "Wah Cantt", theme: "mosaic", timeZone: "Asia/Karachi",
      checkInAt: now + 480, startsAt: now + 500, endsAt: now + 600, price: String(usdt(10)), supply: 20, tiers: [{ price: String(usdt(25)), supply: 5 }],
      canBeResold: true, minResalePrice: String(usdt(5)), maxResalePrice: String(usdt(15)), royaltyBps: 500, payout: deployer.address });
    const { tiers, ...terms } = request.terms;
    await send(`Approve ${name}`, tickets.connect(operator).createTieredEvent({ ...terms, payout: request.payout, disputeWindow: 600, detailsHash: request.detailsHash }, tiers.map((t) => ({ ...t, sold: 0 })), true));
    events.push({ id: (await tickets.eventCount()).toNumber(), request });
  }
  const [paid, refunded] = events.map((e) => e.id);
  await sleep(4000);
  const shown = (await visitor(`/events?count=${refunded}`)).events.filter((e) => e.id >= paid);
  ok(shown.length === 2 && shown.every((e, i) => ethers.utils.id(e.details) === events[i].request.detailsHash), "the website shows both events with the approved description");

  console.log("\n3. Purchase: payment and NFTs in one transaction");
  const bought = await send("Buy 3 General tickets", tickets.connect(alice).purchaseTicketsWithPermit(paid, 0, 3, await permit(alice, usdt(30))));
  const ids = minted(bought);
  ok(ids.length === 3 && (await Promise.all(ids.map((id) => tickets.ownerOf(id)))).every((o) => o === alice.address), `NFTs ${ids.join(", ")} belong to the customer`);
  ok((await token.balanceOf(alice.address)).eq(usdt(970)) && (await tickets.getEvent(paid)).ticketEscrow.eq(usdt(30)), "30 mUSDT moved from the customer into escrow");
  const [vip] = minted(await send("Buy 1 VIP ticket", tickets.connect(bob).purchaseTicketsWithPermit(refunded, 1, 1, await permit(bob, usdt(25)))));
  const metadata = await Promise.all(ids.map((id) => visitor(`/tickets/${id}`)));
  const serials = metadata.map((m) => m.attributes.find((a) => a.trait_type === "Serial").value);
  ok(new Set(serials).size === 3, `every NFT has its own serial: ${serials.join(", ")}`);
  const pictures = await Promise.all(ids.map(async (id) => { const r = await fetch(`${site}/api/tickets/${id}/image.jpg?size=small`); return r.ok && r.headers.get("content-type") === "image/jpeg" ? ethers.utils.sha256(new Uint8Array(await r.arrayBuffer())) : null; }));
  ok(pictures.every(Boolean) && new Set(pictures).size === 3, "every NFT has its own picture");
  if (!local) ok((await tickets.tokenURI(ids[0])) === `${site}/api/tickets/${ids[0]}`, "tokenURI points to this website");

  console.log("\n4. Resale: a signed listing, then one transaction by the buyer");
  const listing = { ticketId: ids[0], price: String(usdt(12)), nonce: "0", expiry: Math.floor(Date.now() / 1000) + 86400 };
  const signature = await alice._signTypedData({ name: "ChainPass", version: "2", chainId, verifyingContract: contract }, { Listing: uints("ticketId", "price", "nonce", "expiry") }, listing);
  await visitor("/listings", { ...listing, signature });
  await send("Buy the ticket on resale", tickets.connect(bob).buyListedTicketWithPermit(listing, signature, await permit(bob, usdt(12))));
  ok((await tickets.ownerOf(ids[0])) === bob.address, "the NFT now belongs to the second customer");
  // Fees come from the event itself, because new events may use other ones
  const { feeBps, resaleFeeBps, royaltyBps } = await tickets.getEvent(paid);
  const share = (amount, bps) => usdt(amount).mul(bps).div(10000);
  const sellerGets = usdt(12).sub(share(12, royaltyBps + resaleFeeBps)), organizerGets = usdt(30).sub(share(30, feeBps)).add(share(12, royaltyBps)), platformGets = share(30, feeBps).add(share(12, resaleFeeBps));
  const text = (amount) => ethers.utils.formatUnits(amount, 6);
  ok((await token.balanceOf(alice.address)).eq(usdt(970).add(sellerGets)), `the seller received ${text(sellerGets)} mUSDT, after royalty and fee`);
  await sleep(4000);
  const { trades } = await visitor(`/tickets/${ids[0]}/history`);
  ok(trades.length === 2 && trades[1].buyer === bob.address, "the website lists the sale and the resale with their transactions");

  console.log("\n5. Cancellation and refund");
  await send("Cancel the second event", tickets.connect(operator).cancelEvent(refunded));
  const before = await token.balanceOf(bob.address);
  await send("Refund the VIP ticket", tickets.connect(bob).refundTickets([vip]));
  ok((await token.balanceOf(bob.address)).sub(before).eq(usdt(25)), "the customer got 25 mUSDT back");
  ok(await tickets.ownerOf(vip).then(() => false, () => true), "the refunded NFT no longer exists");

  console.log("\n6. Completion and settlement");
  const organizerBefore = await token.balanceOf(deployer.address);
  await until(events[0].request.terms.endsAt + 1, "the event to end");
  await send("Mark the first event completed", tickets.connect(operator).completeEvent(paid));
  await until((await tickets.getEvent(paid)).completedAt + 601, "the time for problem reports to pass");
  await send("Settle the first event", tickets.connect(operator).settleEvent(paid));
  const settled = await tickets.getEvent(paid);
  ok(settled.state === 5 && settled.paidToOrganizer.eq(organizerGets) && settled.paidToPlatform.eq(platformGets), `escrow paid ${text(organizerGets)} mUSDT to the organizer and ${text(platformGets)} to the platform`);
  ok((await token.balanceOf(deployer.address)).sub(organizerBefore).eq(organizerGets), "the organizer's money arrived in the payout wallet");
  ok((await tickets.getEvent(paid)).ticketEscrow.isZero(), "nothing is left in escrow for this event");

  console.log(`\n${passed} checks passed, ${links.length} transactions confirmed`);
  if (!local) for (const [label, hash] of links) console.log(`| ${label} | https://sepolia.etherscan.io/tx/${hash} |`);
})().catch((error) => { console.error(`\nSTOPPED: ${error.reason || error.message}`.slice(0, 600)); process.exitCode = 1; });
