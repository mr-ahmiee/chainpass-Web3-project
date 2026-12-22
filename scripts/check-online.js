// Checks the online ChainPass before a demo: npm run check:online -- https://your-site.vercel.app
// Read-only. It signs in nowhere and sends no transaction.
const { ethers } = require("ethers");
const { setting } = require("./settings");
const deployment = require("../frontend/src/contracts/deployments.json")[11155111];
const { abi } = require("../frontend/src/contracts/ChainPassTickets.json");

const site = (process.argv[2] || setting("PUBLIC_URL") || "").replace(/\/$/, "");
let failed = 0;
async function check(name, test) {
  try {
    const note = await test();
    console.log(`OK    ${name}${note ? `: ${note}` : ""}`);
  } catch (error) {
    failed++;
    console.log(`FAIL  ${name}: ${error.message.slice(0, 200)}`);
  }
}
const expect = (ok, message) => { if (!ok) throw new Error(message); };
const api = async (path, status = 200) => {
  const response = await fetch(`${site}/api${path}`);
  const body = await response.json().catch(() => ({}));
  expect(response.status === status, `answer ${response.status} ${body.error || ""}`);
  return body;
};

(async () => {
  if (!/^https:\/\//.test(site)) throw new Error("Add the address of the site: npm run check:online -- https://your-site.vercel.app");
  if (!deployment) throw new Error("The contracts are not deployed on Sepolia yet: npm run deploy:sepolia");
  const provider = new ethers.providers.StaticJsonRpcProvider(setting("SEPOLIA_RPC_URL") || "https://ethereum-sepolia-rpc.publicnode.com", 11155111);
  const contract = new ethers.Contract(deployment.tickets, abi, provider);
  let events = [];
  await check("website opens over https", async () => { const r = await fetch(site); expect(r.ok && (await r.text()).includes("ChainPass"), `answer ${r.status}`); });
  await check("security headers are set", async () => { const h = (await fetch(site)).headers; expect(h.get("content-security-policy") && h.get("strict-transport-security"), "a header is missing"); });
  await check("server uses the Sepolia contract", async () => { const s = await api("/status"); expect(s.contract === deployment.tickets && s.chainId === 11155111, `it uses ${s.contract} on chain ${s.chainId}`); return s.contract; });
  await check("contract exists on Sepolia", async () => expect((await provider.getCode(deployment.tickets)).length > 2, "there is no code at this address"));
  await check("database answers", async () => { events = (await api("/events")).events; return `${events.length} described events`; });
  await check("sales history can be read", async () => expect((await api("/activity")).complete, "it is still catching up; run this again"));
  await check("admin page is closed without a password", async () => { await api("/admin", 401); await api("/admin/audit", 401); });
  await check("server wallet has its roles and test ETH", async () => {
    expect(setting("OPERATOR_PRIVATE_KEY"), "OPERATOR_PRIVATE_KEY is not in .env on this computer");
    const { address } = new ethers.Wallet(setting("OPERATOR_PRIVATE_KEY"));
    const roles = await Promise.all([contract.EVENT_MANAGER_ROLE(), contract.SETTLER_ROLE()]);
    expect((await Promise.all(roles.map((role) => contract.hasRole(role, address)))).every(Boolean), "a role is missing");
    const balance = Number(ethers.utils.formatEther(await provider.getBalance(address)));
    expect(balance > 0.002, `only ${balance} test ETH left`);
    return `${balance.toFixed(4)} test ETH`;
  });
  await check("a sold ticket has public metadata and a picture", async () => {
    // The newest sold ticket that was not refunded
    const ids = (await api("/activity")).trades.map((t) => t.ticketId);
    let id = null;
    for (const next of ids) if (!id && (await contract.ownerOf(next).then(() => true, () => false))) id = next;
    if (!id) return "no recent sale to check yet";
    const uri = await contract.tokenURI(id);
    expect(uri.startsWith(`${site}/`), `tokenURI is "${uri}". Set PUBLIC_URL in .env and run scripts/set-public-url.js`);
    const { name, image } = await (await fetch(uri)).json();
    const picture = await fetch(image.replace("ipfs://", "https://ipfs.io/ipfs/"));
    expect(picture.ok && /^image\//.test(picture.headers.get("content-type")), "the picture does not open");
    return name;
  });
  console.log(failed ? `\n${failed} problems` : "\nEverything checked is working. Still test the wallets and the camera on the real phones.");
  process.exitCode = failed ? 1 : 0;
})().catch((error) => { console.error(error.message); process.exitCode = 1; });
