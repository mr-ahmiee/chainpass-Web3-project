// Puts the sample events on the Sepolia website, with some test sales: npm run seed:online
//   Organizer account: ORGANIZER_USERNAME and ORGANIZER_PASSWORD in .env. A random password is made the first time.
//   Events are approved with the operator key from .env, the same wallet the admin page uses.
//   Three throwaway wallets buy the tickets with test money. Run it again after a problem: it skips what is done.
const crypto = require("crypto");
const { ethers } = require("ethers");
const { EVENTS, createClient, requestFor, signIn } = require("./sample-events");
const { saveSettings, setting } = require("./settings");
const { abi } = require("../frontend/src/contracts/ChainPassTickets.json");
const token20 = require("../frontend/src/contracts/MockUSDT.json").abi;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const usdt = (n) => ethers.utils.parseUnits(String(n), 6);

(async () => {
  const site = (process.argv[2] || setting("PUBLIC_URL") || "").replace(/\/$/, "");
  const call = createClient(site);
  const { chainId, contract } = await call("/status");
  if (chainId !== 11155111) throw new Error(`${site} is not a Sepolia server.`);
  if (!setting("ORGANIZER_PASSWORD")) saveSettings({ ORGANIZER_USERNAME: "chainpass-events", ORGANIZER_PASSWORD: crypto.randomBytes(9).toString("base64url") });
  await signIn(call, { username: setting("ORGANIZER_USERNAME"), password: setting("ORGANIZER_PASSWORD") });

  const provider = new ethers.providers.StaticJsonRpcProvider(setting("SEPOLIA_RPC_URL") || "https://ethereum-sepolia-rpc.publicnode.com", chainId);
  const [deployer, operator] = ["DEPLOYER_PRIVATE_KEY", "OPERATOR_PRIVATE_KEY"].map((name) => new ethers.Wallet(setting(name), provider));
  const buyers = [0, 1, 2].map(() => ethers.Wallet.createRandom().connect(provider));
  const tickets = new ethers.Contract(contract, abi, provider);
  const token = new ethers.Contract(await tickets.token(), token20, provider);
  const tip = ethers.utils.parseUnits("0.05", 9);
  const fees = async () => ({ maxPriorityFeePerGas: tip, maxFeePerGas: (await provider.getBlock("latest")).baseFeePerGas.mul(2).add(tip) });
  let sent = 0, spent = ethers.constants.Zero;
  const send = async (transaction) => {
    const receipt = await (await transaction).wait();
    if (receipt.status !== 1) throw new Error(`Failed: ${receipt.transactionHash}`);
    sent++;
    spent = spent.add(receipt.gasUsed.mul(receipt.effectiveGasPrice));
    return receipt;
  };

  // --- Events
  const now = Math.floor(Date.now() / 1000);
  const byHash = async () => new Map((await tickets.getEvents(0, 100)).map((e, i) => [e.detailsHash, { ...e, id: i + 1 }]));
  const open = (requests, name) => requests.find((r) => r.details.name === name && r.details.category && r.status !== "rejected");
  const live = [];
  for (const event of EVENTS) {
    let request = open((await call("/organizer")).requests, event.name);
    if (!request) request = await call("/organizer/requests", requestFor(event, now));
    let onChain = (await byHash()).get(request.detailsHash);
    if (!onChain) {
      const { tiers, ...terms } = request.terms;
      await send(tickets.connect(operator).createTieredEvent({ ...terms, payout: request.payout, disputeWindow: 600, detailsHash: request.detailsHash }, tiers.map((t) => ({ ...t, sold: 0 })), true, await fees()));
      while (!(onChain = (await byHash()).get(request.detailsHash))) await sleep(3000);
    }
    live.push({ ...event, id: onChain.id, sold: onChain.sold });
    console.log(`Event ${onChain.id}: ${event.name}`);
  }

  // --- Sales
  const waiting = live.filter((e) => e.sold === 0);
  if (waiting.length) {
    for (const buyer of buyers) await send(deployer.sendTransaction({ to: buyer.address, value: ethers.utils.parseEther("0.0015"), ...(await fees()) }));
    // Each buyer works through its own list, one transaction at a time
    await Promise.all(buyers.map(async (buyer, n) => {
      await send(token.connect(buyer).mint(buyer.address, usdt(1000), await fees()));
      await send(token.connect(buyer).approve(contract, usdt(1000), await fees()));
      const orders = waiting.flatMap((e) => e.bought.map(([tier, quantity]) => ({ id: e.id, tier, quantity }))).filter((_, i) => i % buyers.length === n);
      for (const { id, tier, quantity } of orders) {
        await sleep(1500);
        await send(tickets.connect(buyer).purchaseTickets(id, tier, quantity, await fees()));
      }
    }));
  }
  for (const { id, name } of live) { const e = await tickets.getEvent(id); console.log(`${name}: ${e.sold} of ${e.supply} sold`); }
  console.log(`${sent} transactions, ${ethers.utils.formatEther(spent)} test ETH in network fees`);
})().catch((error) => { console.error(`STOPPED: ${error.reason || error.message}`.slice(0, 500)); process.exitCode = 1; });
