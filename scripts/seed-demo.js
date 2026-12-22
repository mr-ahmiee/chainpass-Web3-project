// Fills a local ChainPass with DEMO events and tickets, to show the artwork. Start the blockchain and the server first.
//   npx hardhat run scripts/seed-demo.js --network localhost
// The names are invented. No real artist, venue or organizer is involved.
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const SERVER = process.env.SERVER_URL || "http://localhost:4000";
const DAY = 86400;
const usdt = (n) => ethers.utils.parseUnits(String(n), 6);

const EVENTS = [
  { name: "Lahore Sound Festival (DEMO)", artist: "The Indigo Band", venue: "Riverside Lawn", city: "Lahore", theme: "stage", days: 30, prices: [10, 25, 60],
    description: "DEMO event. An evening of live bands under the lights." },
  { name: "Northern Nights (DEMO)", artist: "Saba and the Peaks", venue: "Open Air Theatre", city: "Skardu", theme: "aurora", days: 45, prices: [12, 30, 75],
    description: "DEMO event. Acoustic music below the mountains." },
  { name: "Qawwali Under the Stars (DEMO)", artist: "Noor Ensemble", venue: "Heritage Courtyard", city: "Multan", theme: "mosaic", days: 21, prices: [8, 20, 50],
    description: "DEMO event. A traditional night in a tiled courtyard." },
  { name: "Campus Bass Night (DEMO)", artist: "Volt Unit", venue: "University Auditorium", city: "Wah Cantt", theme: "pulse", days: 14, prices: [5, 15, 40],
    description: "DEMO event. Student DJs until late." },
];

async function main() {
  const { chainId } = await ethers.provider.getNetwork();
  if (chainId !== 31337) throw new Error("Demo data is only for the local blockchain.");
  const status = await fetch(`${SERVER}/api/status`).then((r) => r.json()).catch(() => null);
  if (!status) throw new Error(`Start the ChainPass server first: npm run server (${SERVER})`);
  const deployments = JSON.parse(fs.readFileSync(process.env.DEPLOYMENTS_FILE || path.join(__dirname, "../frontend/src/contracts/deployments.json")));
  const { tickets: address, token: tokenAddress } = deployments[chainId];
  if (status.contract !== address) throw new Error("The server uses another deployment. Restart it, then try again.");
  const tickets = await ethers.getContractAt("ChainPassTickets", address);
  const token = await ethers.getContractAt("MockUSDT", tokenAddress);
  const [admin, organizer, fan] = await ethers.getSigners();
  const wait = async (sent) => (await sent).wait();

  let cookie = "";
  const post = async (url, body) => {
    const response = await fetch(`${SERVER}/api${url}`, { method: "POST", headers: { "Content-Type": "application/json", Cookie: cookie }, body: JSON.stringify(body) });
    const [set] = response.headers.getSetCookie();
    if (set) cookie = set.split(";")[0];
    const answer = await response.json();
    if (!response.ok) throw new Error(answer.error);
    return answer;
  };
  // Nobody needs to sign in as this account again, so its password is not kept
  await post("/organizer/register", { username: `demo-${crypto.randomBytes(4).toString("hex")}`, password: crypto.randomBytes(24).toString("hex") });

  for (const buyer of [admin, fan]) {
    await wait(token.connect(buyer).mint(buyer.address, usdt(1000)));
    await wait(token.connect(buyer).approve(address, usdt(1000)));
  }
  const now = Math.max((await ethers.provider.getBlock("latest")).timestamp, Math.floor(Date.now() / 1000));
  for (const { days, prices, ...details } of EVENTS) {
    // 7:30 in the evening in Pakistan
    const startsAt = Math.floor((now + days * DAY) / DAY) * DAY + 14.5 * 3600;
    const [general, vip, platinum] = prices.map((p) => usdt(p).toString());
    const request = await post("/organizer/requests", {
      ...details, timeZone: "Asia/Karachi", startsAt, checkInAt: startsAt - 2 * 3600, endsAt: startsAt + 4 * 3600, price: general, supply: 200,
      tiers: [{ price: vip, supply: 40 }, { price: platinum, supply: 10 }], canBeResold: true,
      minResalePrice: usdt(prices[0] / 2).toString(), maxResalePrice: usdt(prices[0] * 1.5).toString(), royaltyBps: 500, payout: organizer.address,
    });
    const { tiers, ...terms } = request.terms;
    await wait(tickets.connect(admin).createTieredEvent({ ...terms, payout: request.payout, disputeWindow: 600, detailsHash: request.detailsHash }, tiers.map((t) => ({ ...t, sold: 0 })), true));
    const id = (await tickets.eventCount()).toNumber();
    for (const [buyer, tier] of [[admin, 0], [admin, 1], [admin, 2], [fan, 0], [fan, 1]]) await wait(tickets.connect(buyer).purchaseTier(id, tier));
    console.log(`Event ${id}: ${details.name}, tickets ${id}000001 to ${id}000005`);
  }
  console.log(`Account #0 (${admin.address}) holds General, VIP and Platinum tickets for each. See ${SERVER.replace(":4000", ":3000")}/collection`);
}

main().catch((error) => {
  console.error(error.message || error);
  process.exitCode = 1;
});
