// Fills a local ChainPass with DEMO events and tickets. Start the blockchain and the server first: npm run seed:demo
// For the online version, use scripts/seed-online.js instead.
const fs = require("fs");
const path = require("path");
const { EVENTS, createClient, requestFor } = require("./demo-events");

const SERVER = process.env.SERVER_URL || "http://localhost:4000";
// Works only on this computer's test server, so it is not a secret
const ORGANIZER = { username: "chainpass-events", password: "local test only" };
const usdt = (n) => ethers.utils.parseUnits(String(n), 6);

async function main() {
  const { chainId } = await ethers.provider.getNetwork();
  if (chainId !== 31337) throw new Error("This script is only for the local blockchain. Online: npm run seed:online");
  const call = createClient(SERVER);
  const status = await call("/status").catch(() => null);
  if (!status) throw new Error(`Start the ChainPass server first: npm run server (${SERVER})`);
  const deployments = JSON.parse(fs.readFileSync(process.env.DEPLOYMENTS_FILE || path.join(__dirname, "../frontend/src/contracts/deployments.json")));
  const { tickets: address, token: tokenAddress } = deployments[chainId];
  if (status.contract !== address) throw new Error("The server uses another deployment. Restart it, then try again.");
  const tickets = await ethers.getContractAt("ChainPassTickets", address);
  const token = await ethers.getContractAt("MockUSDT", tokenAddress);
  const [admin, organizer, fan] = await ethers.getSigners();
  const wait = async (sent) => (await sent).wait();

  await call("/organizer/register", ORGANIZER).catch((error) => {
    if (error.status !== 409) throw error;
    return call("/organizer/login", ORGANIZER);
  });
  for (const buyer of [admin, fan]) {
    // The test token gives out at most 1,000 at a time
    for (let i = 0; i < 2; i++) await wait(token.connect(buyer).mint(buyer.address, usdt(1000)));
    await wait(token.connect(buyer).approve(address, usdt(2000)));
  }
  const now = Math.max((await ethers.provider.getBlock("latest")).timestamp, Math.floor(Date.now() / 1000));
  for (const event of EVENTS) {
    const request = await call("/organizer/requests", requestFor(event, now, organizer.address));
    const { tiers, ...terms } = request.terms;
    await wait(tickets.connect(admin).createTieredEvent({ ...terms, payout: request.payout, disputeWindow: 600, detailsHash: request.detailsHash }, tiers.map((t) => ({ ...t, sold: 0 })), true));
    const id = (await tickets.eventCount()).toNumber();
    // Account #0 gets one of each type, so its collection shows all three designs
    for (const tier of [0, 1, 2]) await wait(tickets.connect(admin).purchaseTickets(id, tier, 1));
    for (const [tier, quantity] of event.bought) await wait(tickets.connect(fan).purchaseTickets(id, tier, quantity));
    const { sold, supply } = await tickets.getEvent(id);
    console.log(`Event ${id}: ${event.name}, ${sold} of ${supply} sold`);
  }
  console.log(`Account #0 (${admin.address}) holds a General, VIP and Platinum ticket for each.`);
  console.log(`Organizer sign-in for this computer only: ${ORGANIZER.username} / ${ORGANIZER.password}`);
}

main().catch((error) => {
  console.error(error.message || error);
  process.exitCode = 1;
});
