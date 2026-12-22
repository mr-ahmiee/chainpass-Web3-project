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
const { createPinata } = require("./storage");
const { readImage, sha256 } = require("./artwork");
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
  return { name: "Campus Night", artist: "The Band", description: "Bands", venue: "Hall", city: "Wah Cantt", theme: "stage", timeZone: "Asia/Karachi", startsAt: t + 3 * DAY, checkInAt: t + 2 * DAY, endsAt: t + 4 * DAY,
    price: "10000000", supply: 50, canBeResold: true, minResalePrice: "5000000", maxResalePrice: "15000000", royaltyBps: 500, payout: wallets.organizer.address, ...o };
};
let accounts = 0;
async function organizerClient(name) {
  // Each server limits sign-ups per address, and all tests share one address
  const c = client(apps[accounts++ % 2]);
  assert.equal((await c.post("/organizer/register", { username: name, password: "long enough password" })).status, 200);
  return c;
}
// Request, approve on-chain, and open check-in. Returns the event ID.
async function liveEvent(organizer, { openCheckIn = true, buyers = [], body } = {}) {
  const { body: request } = await organizer.post("/organizer/requests", await requestBody(body));
  const t = request.terms;
  await wait(tickets.connect(wallets.admin).createTieredEvent({ ...t, payout: request.payout, disputeWindow: 600, detailsHash: request.detailsHash }, t.tiers.map((x) => ({ ...x, sold: 0 })), true));
  const id = +(await tickets.eventCount());
  for (const b of buyers) await wait(b.wallet ? tickets.connect(b.wallet).purchaseTier(id, b.tier) : tickets.connect(b).purchaseTicket(id));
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
  config = { ...loadConfig({ DEPLOYMENTS_FILE: env.DEPLOYMENTS_FILE, RPC_URL: await startProxy(), DATABASE: path.join(dir, "test.sqlite"), ART_DIR: path.join(dir, "art"), PUBLIC_URL: "https://chainpass.test/", FIXED_PKR_RATE: "280" }) };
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
  for (const o of [{ name: "" }, { price: "0" }, { price: "1.5" }, { price: 10 }, { supply: 0 }, { payout: "0x12" }, { imageURI: "javascript:alert(1)" }, { startsAt: 1 }, { royaltyBps: 9000 }, { minResalePrice: "99000000" },
    { theme: "constructor" }, { theme: undefined }, { poster: "ab" }, { poster: "a".repeat(64) }, { timeZone: "Mars/Base" }, { tiers: [{ price: "0", supply: 1 }] }, { tiers: [{}, {}, {}] }, { tiers: [{ price: "1", supply: 999999 }] }])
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

// --- Ticket pictures and metadata

const base = () => `http://127.0.0.1:${apps[0].address().port}`;
const VIP = { price: "25000000", supply: 5 }, PLATINUM = { price: "60000000", supply: 2 };
const picture = async (url, app = apps[0]) => {
  const response = await fetch(`http://127.0.0.1:${app.address().port}/api${url}`);
  const data = Buffer.from(await response.arrayBuffer());
  return { status: response.status, type: response.headers.get("content-type"), origin: response.headers.get("access-control-allow-origin"), data, info: readImage(data) };
};
const jpeg = fs.readFileSync(path.join(ROOT, "frontend/public/hero.jpg"));

test("every minted ticket has its own token URI, metadata and picture", async () => {
  const org = await organizerClient("art");
  const { ahmed, sami } = wallets;
  const a = await liveEvent(org, { openCheckIn: false, body: { name: "Sound <Fest> & \"More\"", tiers: [VIP, PLATINUM] }, buyers: [ahmed, { wallet: ahmed, tier: 1 }, { wallet: sami, tier: 2 }] });
  const b = await liveEvent(org, { openCheckIn: false, body: { name: "Night Play", artist: "Rang", venue: "Arts Hall", theme: "velvet" }, buyers: [sami] });
  const ids = [a.id * 1e6 + 1, a.id * 1e6 + 2, a.id * 1e6 + 3, b.id * 1e6 + 1];
  const all = await Promise.all(ids.map(async (id) => {
    const uri = await tickets.tokenURI(id);
    assert.equal(uri, `http://localhost:4000/api/tickets/${id}`);
    const response = await fetch(base() + new URL(uri).pathname);
    assert.equal(response.headers.get("access-control-allow-origin"), "*");
    return response.json();
  }));
  const trait = (m, name) => m.attributes.find((t) => t.trait_type === name)?.value;
  assert.deepEqual(all.map((m) => trait(m, "Ticket Type")), ["General", "VIP", "Platinum", "General"]);
  assert.deepEqual(all.map((m) => trait(m, "Event")), [a, a, a, b].map((e) => e.request.details.name));
  assert.deepEqual([trait(all[3], "Artist"), trait(all[3], "Venue"), trait(all[3], "City"), trait(all[3], "Status")], ["Rang", "Arts Hall", "Wah Cantt", "Valid"]);
  assert.equal(all[1].name, 'Sound <Fest> & "More" - VIP Ticket #00002');
  assert.equal(all[1].external_url, `https://chainpass.test/tickets/${ids[1]}`);
  assert.equal(new Set(all.map((m) => m.name)).size, 4);
  // One number per ticket within an event, whatever its type
  assert.deepEqual(all.slice(0, 3).map((m) => trait(m, "Ticket Number")), ["00001", "00002", "00003"]);

  const files = await Promise.all(all.map(async (m) => {
    assert.match(m.image, /^https:\/\/chainpass\.test\/api\/tickets\/\d+\/image\.png$/);
    return picture(new URL(m.image).pathname.replace("/api", ""));
  }));
  for (const file of files) assert.deepEqual([file.status, file.type, file.info, file.origin], [200, "image/png", { type: "image/png", width: 1000, height: 1000 }, "*"]);
  assert.equal(new Set(files.map((x) => sha256(x.data))).size, 4);
  assert.equal((await picture(`/tickets/${ids[0]}/image.png?size=small`)).info.width, 500);
  // The metadata must never carry something that opens the gate
  assert.doesNotMatch(JSON.stringify(all), /CHAINPASS2|0x[0-9a-f]{40}/i);
});

test("tickets that do not exist have no metadata or picture", async () => {
  const org = await organizerClient("ghost");
  const { id } = await liveEvent(org, { openCheckIn: false });
  for (const ticket of [id * 1e6 + 1, 999 * 1e6 + 1, 5]) for (const url of [`/tickets/${ticket}`, `/tickets/${ticket}/image.png`])
    assert.equal((await picture(url)).status, 404, url);
});

test("metadata stays the same after resale while the owner changes", async () => {
  const org = await organizerClient("art-resale");
  const { ahmed, sami } = wallets;
  const { id } = await liveEvent(org, { openCheckIn: false, body: { tiers: [VIP] }, buyers: [{ wallet: ahmed, tier: 1 }] });
  const ticketId = id * 1e6 + 1;
  const read = async () => [await tickets.tokenURI(ticketId), (await client().get(`/tickets/${ticketId}`)).body, sha256((await picture(`/tickets/${ticketId}/image.png`)).data)];
  const before = await read();
  // VIP costs 2.5 times General, so its limits are 12.5 to 37.5
  const signed = async (price) => {
    const listing = { ticketId, price, nonce: "0", expiry: (await now()) + DAY };
    const types = { Listing: ["ticketId", "price", "nonce", "expiry"].map((name) => ({ name, type: "uint256" })) };
    return { ...listing, signature: await ahmed._signTypedData({ name: "ChainPass", version: "2", chainId: 31337, verifyingContract: tickets.address }, types, listing) };
  };
  assert.equal((await client().post("/listings", await signed("12000000"))).status, 400);
  assert.equal((await client().post("/listings", await signed("37500001"))).status, 400);
  const good = await signed("37500000");
  assert.equal((await client().post("/listings", good)).status, 200);
  await wait(tickets.connect(sami).buyListedTicket(good, good.signature));
  assert.equal(await tickets.ownerOf(ticketId), sami.address);
  assert.deepEqual(await read(), before);
});

test("an uploaded poster is checked, saved and drawn on the ticket", async () => {
  const org = await organizerClient("poster");
  const upload = (data, c = org) => c.post("/organizer/posters", { image: Buffer.from(data).toString("base64") });
  assert.equal((await upload(jpeg, client())).status, 401);
  for (const bad of ["<svg xmlns='http://www.w3.org/2000/svg'/>", "GIF89a", "", Buffer.from("ffd8ffff", "hex"), Buffer.from("ffd8ffe00000ffe00000", "hex")]) assert.equal((await upload(bad)).status, 400);
  const tiny = Buffer.alloc(33); Buffer.from("89504e470d0a1a0a", "hex").copy(tiny); tiny.writeUInt32BE(50, 16); tiny.writeUInt32BE(50, 20);
  assert.match((await upload(tiny)).body.error, /at least 600/);
  tiny.writeUInt32BE(50000, 16); tiny.writeUInt32BE(50000, 20);
  assert.match((await upload(tiny)).body.error, /at most 4096/);
  assert.equal((await upload(Buffer.alloc(3.5 * 1024 * 1024))).status, 413);
  const { body } = await upload(jpeg);
  const plain = await liveEvent(org, { openCheckIn: false, buyers: [wallets.ahmed] });
  const withPoster = await liveEvent(org, { openCheckIn: false, body: { poster: body.poster }, buyers: [wallets.ahmed] });
  const banner = await picture(`/artwork/${withPoster.request.ref}`);
  assert.deepEqual([banner.type, sha256(banner.data)], ["image/jpeg", sha256(jpeg)]);
  assert.equal((await picture(`/artwork/${plain.request.ref}`)).info.width, 1200);
  assert.notEqual(sha256((await picture(`/tickets/${plain.id * 1e6 + 1}/image.png`)).data), sha256((await picture(`/tickets/${withPoster.id * 1e6 + 1}/image.png`)).data));
  // The poster is part of the description whose hash is on the blockchain
  assert.match(JSON.stringify(withPoster.request.details), new RegExp(body.poster));
  assert.equal((await picture("/artwork/000000000000")).status, 404);
});

test("organizers preview all three ticket types before sending", async () => {
  const org = await organizerClient("preview");
  const send = (o, c = org) => c.post("/organizer/preview", { theme: "mosaic", startsAt: Math.floor(Date.now() / 1000), ...o });
  assert.equal((await send({}, client())).status, 401);
  assert.equal((await send({ theme: "nope" })).status, 400);
  const { body } = await send({ name: "\u0000Bad \ud800 text \u0642\u0648\u0627\u0644\u06cc" });
  assert.deepEqual(body.designs.map((d) => d.tier), ["General", "VIP", "Platinum"]);
  assert.equal(new Set(body.designs.map((d) => d.image)).size, 3);
  for (const d of body.designs) assert.equal(readImage(Buffer.from(d.image.split(",")[1], "base64")).width, 500);
});

test("with an IPFS provider, metadata points to ipfs:// and each picture is uploaded once", async () => {
  const org = await organizerClient("ipfs");
  const { id } = await liveEvent(org, { openCheckIn: false, buyers: [wallets.ahmed, wallets.ahmed, wallets.ahmed] });
  const uploads = [];
  let failures = 0, answer = 200;
  const provider = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = Buffer.concat(chunks);
    uploads.push({ auth: req.headers.authorization, body });
    const bad = failures-- > 0;
    res.writeHead(bad ? 500 : answer, { "Content-Type": "application/json" }).end(JSON.stringify({ data: { cid: `bafy${sha256(body).replace(/[0189]/g, "a")}` } }));
  });
  await new Promise((resolve) => provider.listen(0, "127.0.0.1", resolve));
  const ipfs = createPinata({ jwt: "test-token", url: `http://127.0.0.1:${provider.address().port}/`, pause: 5 });
  const app = createApp(config, { ipfs });
  await new Promise((resolve) => app.listen(0, "127.0.0.1", resolve));
  const metadata = async (n) => (await (await fetch(`http://127.0.0.1:${app.address().port}/api/tickets/${id * 1e6 + n}`)).json());
  try {
    failures = 2;
    const [first, again] = await Promise.all([metadata(1), metadata(1)]);
    assert.match(first.image, /^ipfs:\/\/bafy[a-z2-7]+$/);
    assert.equal(again.image, first.image);
    assert.equal(uploads.length, 3, "two failures and one success, shared by both requests");
    await metadata(1);
    assert.equal(uploads.length, 3, "the address is remembered");
    assert.equal(uploads[2].auth, "Bearer test-token");
    const sent = uploads[2].body.toString("latin1");
    assert.match(sent, /name="network"\r\n\r\npublic/);
    assert.ok(uploads[2].body.includes((await picture(`/tickets/${id * 1e6 + 1}/image.png`)).data), "the uploaded file is the ticket picture");
    assert.notEqual((await metadata(2)).image, first.image);
    // A refused key is not retried, and the ticket still has a working picture
    answer = 401;
    const before = uploads.length, third = await metadata(3);
    assert.equal(uploads.length - before, 1);
    assert.equal(third.image, `https://chainpass.test/api/tickets/${id * 1e6 + 3}/image.png`);
    assert.doesNotMatch(JSON.stringify([first, third]), /test-token/);
  } finally {
    app.closeAllConnections(); app.close(); provider.close();
  }
});

test("pictures are drawn once, and redrawn if a file is lost", async () => {
  const org = await organizerClient("cache");
  const { id } = await liveEvent(org, { openCheckIn: false, buyers: [wallets.ahmed] });
  const url = `/tickets/${id * 1e6 + 1}/image.png`;
  const count = () => fs.readdirSync(path.join(dir, "art")).length;
  const before = count();
  const same = await Promise.all(Array.from({ length: 12 }, () => picture(url)));
  assert.equal(new Set(same.map((p) => sha256(p.data))).size, 1);
  assert.equal(count(), before + 1);
  fs.rmSync(path.join(dir, "art", `${sha256(same[0].data)}.png`));
  assert.equal(sha256((await picture(url)).data), sha256(same[0].data));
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
