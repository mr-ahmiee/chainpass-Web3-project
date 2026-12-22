// Server tests against a real local blockchain on port 8547: npm run test:server
const { after, before, test } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("crypto");
const fs = require("fs");
const http = require("http");
const os = require("os");
const path = require("path");
const { execFileSync, spawn } = require("child_process");
const { ethers } = require("ethers");
const { loadConfig } = require("./config");
const { createApp } = require("./app");
const { createRate } = require("./rate");
const { openDatabase } = require("./db");

const ROOT = path.join(__dirname, "..");
const HARDHAT = path.join(ROOT, "node_modules/hardhat/internal/cli/bootstrap.js");
const NODE_URL = "http://127.0.0.1:8547";
const DAY = 86400;
const usdt = (n) => ethers.utils.parseUnits(String(n), 6);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "chainpass-"));

let node, proxy, provider, config, tickets, token, wallets, apps;
let online = true;

// Sits between the server and the blockchain, so a test can cut the connection
function startProxy() {
  return new Promise((resolve) => {
    proxy = http.createServer((req, res) => {
      if (!online) return req.socket.destroy();
      req.pipe(http.request(NODE_URL, { method: "POST", headers: req.headers }, (r) => { res.writeHead(r.statusCode, r.headers); r.pipe(res); }).on("error", () => res.destroy()));
    }).listen(0, "127.0.0.1", () => resolve(`http://127.0.0.1:${proxy.address().port}`));
  });
}

// One browser: keeps its own cookies
function client(app = apps[0]) {
  const cookies = new Map();
  const call = async (method, url, body, headers = {}) => {
    const response = await fetch(`http://127.0.0.1:${app.address().port}/api${url}`, {
      method, body: body === undefined ? undefined : JSON.stringify(body),
      headers: { "Content-Type": "application/json", Cookie: [...cookies].map((c) => c.join("=")).join("; "), ...headers },
    });
    for (const line of response.headers.getSetCookie()) { const [, k, v] = /^([^=]+)=([^;]*)/.exec(line); cookies.set(k, v); }
    return { status: response.status, body: await response.json() };
  };
  return { get: (url) => call("GET", url), post: (url, body = {}, headers) => call("POST", url, body, headers) };
}

const now = async () => Math.max((await provider.getBlock("latest")).timestamp, Math.floor(Date.now() / 1000));
const wait = async (promise) => (await promise).wait();

async function entryCode(wallet, ticketId, o = {}) {
  const entry = { eventId: Math.floor(ticketId / 1e6), ticketId, nonce: ethers.utils.hexlify(crypto.randomBytes(8)), expiry: Math.floor(Date.now() / 1000) + (o.life ?? 150) };
  const domain = { name: "ChainPass", version: "2", chainId: o.chainId ?? 31337, verifyingContract: tickets.address };
  const signature = await wallet._signTypedData(domain, { TicketEntry: ["eventId", "ticketId", "nonce", "expiry"].map((name) => ({ name, type: "uint256" })) }, entry);
  return ["CHAINPASS2", 31337, tickets.address, entry.eventId, ticketId, entry.nonce, entry.expiry, signature].join("|");
}
const scan = (staff, code, scanId = crypto.randomUUID()) => staff.post("/gate/scan", { code, scanId }).then((r) => r.body);

async function adminClient(wallet = wallets.admin) {
  const c = client();
  const { body } = await c.post("/admin/challenge", { address: wallet.address });
  const login = await c.post("/admin/login", { nonce: body.nonce, signature: await wallet.signMessage(body.message) });
  return Object.assign(c, { login });
}
async function staffClient(admin, eventId, app) {
  const { body } = await admin.post(`/admin/events/${eventId}/staff`, { name: "Gate" });
  const c = client(app);
  assert.equal((await c.post("/gate/login", { code: body.code })).status, 200);
  return Object.assign(c, { code: body.code });
}
const requestBody = async (o = {}) => {
  const t = await now();
  return { name: "Campus Night", description: "Bands", venue: "Hall", imageURI: "", startsAt: t + 3 * DAY, checkInAt: t + 2 * DAY, endsAt: t + 4 * DAY,
    price: "10000000", supply: 50, canBeResold: true, minResalePrice: "5000000", maxResalePrice: "15000000", royaltyBps: 500, payout: wallets.organizer.address, ...o };
};
async function organizerClient(name) {
  const c = client();
  assert.equal((await c.post("/organizer/register", { username: name, password: "long enough password" })).status, 200);
  return c;
}
// Request, approve on-chain, and open check-in. Returns the event ID.
async function liveEvent(organizer, { openCheckIn = true, buyers = [] } = {}) {
  const { body: request } = await organizer.post("/organizer/requests", await requestBody());
  const t = request.terms;
  await wait(tickets.connect(wallets.admin).createEvent({ ...t, payout: request.payout, disputeWindow: 600, detailsHash: request.detailsHash }, true));
  const id = +(await tickets.eventCount());
  for (const b of buyers) await wait(tickets.connect(b).purchaseTicket(id));
  if (openCheckIn) { await provider.send("evm_setNextBlockTimestamp", [t.checkInAt]).catch(() => {}); await provider.send("evm_mine", []); }
  return { id, request };
}

before(async () => {
  node = spawn(process.execPath, [HARDHAT, "node", "--port", "8547"], { cwd: ROOT, stdio: "ignore" });
  provider = new ethers.providers.StaticJsonRpcProvider(NODE_URL, 31337);
  provider.pollingInterval = 50;
  for (let i = 0; i < 80 && !(await provider.getBlockNumber().then(() => true, () => false)); i++) await new Promise((r) => setTimeout(r, 250));
  const env = { ...process.env, LOCAL_RPC_URL: NODE_URL, DEPLOYMENTS_FILE: path.join(dir, "deployments.json") };
  execFileSync(process.execPath, [HARDHAT, "run", "scripts/deploy.js", "--network", "localhost"], { cwd: ROOT, env, stdio: "ignore" });
  config = { ...loadConfig({ DEPLOYMENTS_FILE: env.DEPLOYMENTS_FILE, RPC_URL: await startProxy(), DATABASE: path.join(dir, "test.sqlite"), FIXED_PKR_RATE: "280" }) };
  // Hardhat's public test phrase
  const wallet = (i) => ethers.Wallet.fromMnemonic("test test test test test test test test test test test junk", `m/44'/60'/0'/0/${i}`).connect(provider);
  wallets = { admin: wallet(0), organizer: wallet(1), ahmed: wallet(2), sami: wallet(3), stranger: wallet(4) };
  tickets = new ethers.Contract(config.contract, config.abi, provider);
  token = new ethers.Contract(await tickets.token(), JSON.parse(fs.readFileSync(path.join(ROOT, "frontend/src/contracts/MockUSDT.json"))).abi, provider);
  for (const w of [wallets.ahmed, wallets.sami]) { await wait(token.connect(w).mint(w.address, usdt(1000))); await wait(token.connect(w).approve(tickets.address, usdt(1000))); }
  // Two servers on one database, like two gates handled by two processes
  apps = await Promise.all([0, 1].map(() => new Promise((resolve) => { const a = createApp(config).listen(0, "127.0.0.1", () => resolve(a)); })));
});
after(() => { apps?.forEach((a) => { a.closeAllConnections(); a.close(); }); proxy?.close(); node?.kill(); });

test("organizer accounts need no wallet, and stay separate", async () => {
  const a = await organizerClient("org-a"), b = await organizerClient("org-b");
  const { body: r } = await a.post("/organizer/requests", await requestBody());
  assert.equal(r.status, "pending");
  assert.equal((await b.get("/organizer")).body.requests.length, 0);
  assert.equal((await b.get(`/organizer/requests/${r.id}/payout-message`)).status, 404);
  assert.equal((await client().get("/organizer")).status, 401);
  assert.equal((await client().post("/organizer/login", { username: "org-a", password: "wrong password" })).status, 401);
  assert.equal((await client().post("/organizer/login", { username: "ORG-A", password: "long enough password" })).status, 200);
  assert.equal((await client().post("/organizer/register", { username: "org-c", password: "short" })).status, 400);
  assert.equal((await client().post("/organizer/register", { username: "Org-A", password: "long enough password" })).status, 409);
});

test("repeated wrong passwords are blocked", async () => {
  const c = client();
  let last;
  for (let i = 0; i < 11; i++) last = await c.post("/organizer/login", { username: "victim", password: "guess" });
  assert.equal(last.status, 429);
});

test("payout address needs a signature from that address", async () => {
  const org = await organizerClient("payout");
  const { body: r } = await org.post("/organizer/requests", await requestBody());
  const { body } = await org.get(`/organizer/requests/${r.id}/payout-message`);
  const prove = async (w) => org.post(`/organizer/requests/${r.id}/payout-proof`, { signature: await w.signMessage(body.message) });
  assert.equal((await prove(wallets.stranger)).status, 400);
  assert.match((await prove(wallets.organizer)).body.payoutProof, /Signed/);
});

test("bad event requests are refused", async () => {
  const org = await organizerClient("bad");
  for (const o of [{ name: "" }, { price: "0" }, { price: "1.5" }, { price: 10 }, { supply: 0 }, { payout: "0x12" }, { imageURI: "javascript:alert(1)" }, { startsAt: 1 }, { royaltyBps: 9000 }, { minResalePrice: "99000000" }])
    assert.equal((await org.post("/organizer/requests", await requestBody(o))).status, 400, JSON.stringify(o));
});

test("only wallets with an on-chain role are admins", async () => {
  const stranger = await adminClient(wallets.stranger);
  assert.equal(stranger.login.status, 403);
  assert.equal((await stranger.get("/admin")).status, 401);
  const admin = await adminClient();
  assert.equal((await admin.get("/admin")).status, 200);
  // A login code works once
  const c = client();
  const { body } = await c.post("/admin/challenge", { address: wallets.admin.address });
  const login = { nonce: body.nonce, signature: await wallets.admin.signMessage(body.message) };
  assert.equal((await c.post("/admin/login", login)).status, 200);
  assert.equal((await client().post("/admin/login", login)).status, 401);
});

test("approved events link to their request by hash", async () => {
  const org = await organizerClient("link");
  const { id, request } = await liveEvent(org, { openCheckIn: false });
  await new Promise((r) => setTimeout(r, 3100));
  const mine = (await org.get("/organizer")).body.requests.find((r) => r.id === request.id);
  assert.deepEqual([mine.status, mine.eventId], ["live", id]);
  const shown = (await client().get("/events")).body.events.find((e) => e.id === id);
  assert.equal(ethers.utils.id(shown.details), (await tickets.getEvent(id)).detailsHash);
});

test("QR check-in: one valid entry, no transaction, and every bad code refused", async () => {
  const org = await organizerClient("gate"), admin = await adminClient();
  const { ahmed, sami } = wallets;
  const { id } = await liveEvent(org, { buyers: [ahmed, ahmed, sami] });
  const other = await liveEvent(org, { openCheckIn: false, buyers: [ahmed] });
  const staff = await staffClient(admin, id);
  const [t1, t2, t3] = [1, 2, 3].map((n) => id * 1e6 + n);
  const block = await provider.getBlockNumber();

  assert.equal((await scan(staff, "hello")).result, "invalid");
  assert.match((await scan(staff, await entryCode(ahmed, t1, { life: -1 }))).reason, /expired/);
  assert.equal((await scan(staff, await entryCode(ahmed, t1, { life: 3600 }))).result, "invalid");
  assert.match((await scan(staff, await entryCode(sami, t1))).reason, /current owner/);
  assert.equal((await scan(staff, await entryCode(ahmed, t1, { chainId: 1 }))).result, "invalid");
  assert.match((await scan(staff, await entryCode(ahmed, other.id * 1e6 + 1))).reason, /different event/);
  assert.match((await scan(staff, await entryCode(ahmed, id * 1e6 + 9))).reason, /does not exist/);
  // Changing the ticket number inside a signed code breaks the signature
  assert.equal((await scan(staff, (await entryCode(ahmed, t1)).replace(`|${t1}|`, `|${t3}|`))).result, "invalid");

  const code = await entryCode(ahmed, t1);
  const first = await scan(staff, code);
  assert.deepEqual([first.result, first.owner, first.ticketId], ["valid", ahmed.address, t1]);
  assert.equal((await scan(staff, code)).result, "used");
  assert.equal((await scan(staff, await entryCode(ahmed, t1))).result, "used");
  assert.equal((await scan(staff, await entryCode(ahmed, t2))).result, "valid");
  assert.equal(await provider.getBlockNumber(), block, "scanning must not create blocks");

  const { body: log } = await admin.get(`/admin/events/${id}/scans`);
  assert.equal(log.scans.length, 12);
  assert.deepEqual(Object.keys(log.scans[0]).sort(), ["at", "id", "reason", "result", "staff", "ticketId"]);
  assert.ok((await staff.post("/entry-status", { code })).body.checkedInAt > 0);
  assert.equal((await staff.post("/entry-status", { code: await entryCode(sami, t1) })).body.checkedInAt, null);
});

test("40 scans at once on two servers admit one guest", async () => {
  const org = await organizerClient("race"), admin = await adminClient();
  const { id } = await liveEvent(org, { buyers: [wallets.ahmed] });
  const gates = await Promise.all([staffClient(admin, id, apps[0]), staffClient(admin, id, apps[1])]);
  const codes = await Promise.all(Array.from({ length: 40 }, () => entryCode(wallets.ahmed, id * 1e6 + 1)));
  const results = await Promise.all(codes.map((c, i) => scan(gates[i % 2], c)));
  assert.equal(results.filter((r) => r.result === "valid").length, 1);
  assert.equal(results.filter((r) => r.result === "used").length, 39);
});

test("a retry of the same scan is not a second entry", async () => {
  const org = await organizerClient("retry"), admin = await adminClient();
  const { id } = await liveEvent(org, { buyers: [wallets.ahmed] });
  const staff = await staffClient(admin, id), otherGate = await staffClient(admin, id);
  const code = await entryCode(wallets.ahmed, id * 1e6 + 1), scanId = crypto.randomUUID();
  assert.equal((await scan(staff, code, scanId)).result, "valid");
  assert.equal((await scan(staff, code, scanId)).result, "valid");
  assert.equal((await scan(otherGate, code, scanId)).result, "used");
  assert.equal((await staff.get("/gate")).body.checkedIn, 1);
});

test("no blockchain connection gives unknown, never valid", async () => {
  const org = await organizerClient("offline"), admin = await adminClient();
  const { id } = await liveEvent(org, { buyers: [wallets.ahmed] });
  const staff = await staffClient(admin, id);
  const code = await entryCode(wallets.ahmed, id * 1e6 + 1);
  online = false;
  const result = await scan(staff, code);
  online = true;
  assert.equal(result.result, "unknown");
  assert.equal((await staff.get("/gate")).body.checkedIn, 0);
  assert.equal((await scan(staff, code)).result, "valid");
});

test("staff can only scan, only for their event, until removed", async () => {
  const org = await organizerClient("staff"), admin = await adminClient();
  const { ahmed } = wallets;
  const a = await liveEvent(org, { buyers: [ahmed] }), b = await liveEvent(org, { buyers: [ahmed] });
  const staff = await staffClient(admin, a.id);
  assert.match((await scan(staff, await entryCode(ahmed, b.id * 1e6 + 1))).reason, /different event/);
  for (const url of ["/admin", "/organizer", `/admin/events/${a.id}/report`]) assert.equal((await staff.get(url)).status, 401);
  assert.equal((await staff.post("/organizer/requests", await requestBody())).status, 401);
  assert.equal((await staff.post(`/admin/events/${a.id}/staff`, { name: "x" })).status, 401);
  assert.equal((await client().post("/gate/scan", { code: "x", scanId: crypto.randomUUID() })).status, 401);
  assert.equal((await client().post("/gate/login", { code: "AAAA-AAAA-AAAA-AAAA" })).status, 401);
  const { body } = await admin.get(`/admin/events/${a.id}/staff`);
  await admin.post(`/admin/staff/${body.staff[0].id}/remove`);
  assert.equal((await staff.post("/gate/scan", { code: "x", scanId: crypto.randomUUID() })).status, 401);
  assert.equal((await client().post("/gate/login", { code: staff.code })).status, 401);
});

test("before check-in, after resale and after cancellation", async () => {
  const org = await organizerClient("resale"), admin = await adminClient();
  const { ahmed, sami } = wallets;
  const { id, request } = await liveEvent(org, { openCheckIn: false, buyers: [ahmed, ahmed] });
  const staff = await staffClient(admin, id), ticketId = id * 1e6 + 1;
  assert.match((await scan(staff, await entryCode(ahmed, ticketId))).reason, /not opened/);

  const listing = { ticketId, price: "12000000", nonce: "0", expiry: (await now()) + DAY };
  const types = { Listing: ["ticketId", "price", "nonce", "expiry"].map((name) => ({ name, type: "uint256" })) };
  const sign = (w, l) => w._signTypedData({ name: "ChainPass", version: "2", chainId: 31337, verifyingContract: tickets.address }, types, l);
  // The server uses real time, and this chain has been moved ahead; keep the listing within its limit
  const span = listing.expiry - Math.floor(Date.now() / 1000);
  assert.ok(span < 30 * DAY);
  assert.equal((await client().post("/listings", { ...listing, signature: await sign(sami, listing) })).status, 403);
  const expensive = { ...listing, price: "99000000" };
  assert.equal((await client().post("/listings", { ...expensive, signature: await sign(ahmed, expensive) })).status, 400);
  assert.equal((await client().post("/listings", { ...listing, signature: await sign(ahmed, listing) })).status, 200);
  const dearer = { ...listing, price: "14000000" };
  assert.equal((await client().post("/listings", { ...dearer, signature: await sign(ahmed, dearer) })).status, 409);
  // The public event list is cached for three seconds
  await new Promise((r) => setTimeout(r, 3100));
  const shown = (await client().get("/listings")).body.listings.find((l) => l.ticketId === ticketId);
  await wait(tickets.connect(sami).buyListedTicket({ ticketId, price: shown.price, nonce: shown.nonce, expiry: shown.expiry }, shown.signature));
  assert.equal((await client().get("/listings")).body.listings.some((l) => l.ticketId === ticketId), false);

  const { body: report } = await org.get(`/organizer/events/${id}/report`);
  assert.deepEqual([report.resales.complete, report.resales.sales[0].buyer, report.resales.sales[0].price], [true, sami.address, "12000000"]);

  await provider.send("evm_setNextBlockTimestamp", [Math.max(request.terms.checkInAt, (await now()) + 1)]);
  await provider.send("evm_mine", []);
  assert.match((await scan(staff, await entryCode(ahmed, ticketId))).reason, /current owner/);
  assert.equal((await scan(staff, await entryCode(sami, ticketId))).result, "valid");
  await wait(tickets.connect(wallets.admin).cancelEvent(id));
  assert.match((await scan(staff, await entryCode(ahmed, ticketId + 1))).reason, /cancelled/);
});

test("problem reports need the ticket owner's signature", async () => {
  const org = await organizerClient("report"), admin = await adminClient();
  const { id } = await liveEvent(org, { openCheckIn: false, buyers: [wallets.ahmed] });
  const ticketId = id * 1e6 + 1, message = "The show never started.";
  const text = `ChainPass problem report\n\nTicket: ${ticketId}\nNetwork: 31337\n\n${message}`;
  const send = async (w) => client().post("/reports", { ticketId, message, signature: await w.signMessage(text) });
  assert.equal((await send(wallets.sami)).status, 403);
  assert.equal((await send(wallets.ahmed)).status, 200);
  await new Promise((r) => setTimeout(r, 3100));
  assert.equal((await admin.get("/admin")).body.requests.find((r) => r.eventId === id).reports[0].message, message);
});

test("cross-site form posts and stray paths are refused", async () => {
  assert.equal((await client().post("/organizer/login", {}, { "Content-Type": "text/plain" })).status, 415);
  const raw = await fetch(`http://127.0.0.1:${apps[0].address().port}/..%2f..%2fpackage.json`);
  assert.equal(raw.status, 404);
});

test("the PKR rate falls back, is marked stale, and never invents a value", async () => {
  const db = openDatabase(":memory:");
  let clock = 1.8e12, answers = {};
  const fetchJson = async (url) => { const a = answers[url.includes("coingecko") ? "a" : "b"]; if (!a) throw new Error("down"); return a; };
  const make = () => createRate(db, { fetchJson, now: () => clock });
  assert.equal(await make()(), null);
  answers = { b: { rates: { PKR: 276 }, time_last_update_unix: clock / 1000 } };
  assert.equal((await make()()).source, "ExchangeRate-API");
  answers = { a: { tether: { pkr: 280, last_updated_at: clock / 1000 } } };
  const getRate = make();
  assert.deepEqual(await getRate(), { rate: 280, updatedAt: clock / 1000, source: "CoinGecko", stale: false });
  answers = { a: { tether: { pkr: 0, last_updated_at: clock / 1000 } } };
  clock += 3 * 3600 * 1000;
  assert.deepEqual([(await getRate()).rate, (await getRate()).stale], [280, true]);
});
