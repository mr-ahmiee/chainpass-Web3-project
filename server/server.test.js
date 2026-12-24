// Server tests against a real local blockchain: npm run test:server
// With TEST_POSTGRES=1 the same tests use a real PostgreSQL server, like the hosted version: npm run test:server:postgres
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
const { ChainUnavailable, createChain } = require("./chain");
const { createRate } = require("./rate");
const { createPinata } = require("./storage");
const { readImage, sha256 } = require("./artwork");
const { openDatabase } = require("./db");
const { hashPassword } = require("./auth");
const { fetchImage } = require("./fetch-image");
const { serialOf } = require("./serial");

const ROOT = path.join(__dirname, "..");
const HARDHAT = path.join(ROOT, "node_modules/hardhat/internal/cli/bootstrap.js");
const POSTGRES = process.env.TEST_POSTGRES === "1";
const PORT = POSTGRES ? 8557 : 8547;
const NODE_URL = `http://127.0.0.1:${PORT}`;
const ADMIN = { email: "admin@chainpass.test", password: "correct horse battery" };
const DAY = 86400;
const usdt = (n) => ethers.utils.parseUnits(String(n), 6);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "chainpass-"));

let postgres, node, proxy, provider, config, tickets, token, wallets, apps;
let online = true;
let logsWork = true;

// Sits between the server and the blockchain, so a test can cut the connection
function startProxy() {
  return new Promise((resolve) => {
    proxy = http.createServer((req, res) => {
      if (!online) return req.socket.destroy();
      if (!logsWork) {
        const chunks = [];
        req.on("data", (c) => chunks.push(c)).on("end", async () => {
          const body = Buffer.concat(chunks).toString();
          const pruned = { jsonrpc: "2.0", id: JSON.parse(body).id, error: { code: 4444, message: "pruned history unavailable" } };
          res.writeHead(200, { "Content-Type": "application/json" }).end(body.includes("eth_getLogs") ? JSON.stringify(pruned) : await (await fetch(NODE_URL, { method: "POST", headers: { "Content-Type": "application/json" }, body })).text());
        });
        return undefined;
      }
      return req.pipe(http.request(NODE_URL, { method: "POST", headers: req.headers }, (r) => { res.writeHead(r.statusCode, r.headers); r.pipe(res); }).on("error", () => res.destroy()));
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
  return { cookie: () => [...cookies].map((c) => c.join("=")).join("; "), get: (url) => call("GET", url), post: (url, body = {}, headers) => call("POST", url, body, headers) };
}

const now = async () => Math.max((await provider.getBlock("latest")).timestamp, Math.floor(Date.now() / 1000));
const wait = async (promise) => (await promise).wait();

async function entryCode(wallet, ticketId, o = {}) {
  const entry = { eventId: Math.floor(ticketId / 1e6), ticketId, nonce: ethers.utils.hexlify(crypto.randomBytes(8)), expiry: Math.floor(Date.now() / 1000) + (o.life ?? 150) };
  const domain = { name: "ChainPass", version: "2", chainId: o.chainId ?? 31337, verifyingContract: tickets.address };
  const signature = await wallet._signTypedData(domain, { TicketEntry: ["eventId", "ticketId", "nonce", "expiry"].map((name) => ({ name, type: "uint256" })) }, entry);
  return ["CHAINPASS2", 31337, tickets.address, entry.eventId, ticketId, entry.nonce, entry.expiry, signature].join("|");
}
const scan = (staff, code, scanId = crypto.randomUUID(), direction = "in") => staff.post("/gate/scan", { code, scanId, direction }).then((r) => r.body);
const leave = (staff, code, scanId) => scan(staff, code, scanId, "out");

// Signs in from its own address, because sign-ins are limited per address
let adminLogins = 0;
async function adminClient(app) {
  const c = client(app);
  assert.equal((await c.post("/admin/login", ADMIN, { "x-real-ip": `10.1.0.${++adminLogins}` })).status, 200);
  return c;
}
async function staffClient(organizer, eventId, app) {
  const { body } = await organizer.post(`/organizer/events/${eventId}/staff`, { name: "Gate" });
  const c = client(app);
  assert.equal((await c.post("/gate/login", { code: body.code })).status, 200);
  return Object.assign(c, { code: body.code });
}
const requestBody = async (o = {}) => {
  const t = await now();
  return { name: "Campus Night", artist: "The Band", description: "Bands", venue: "Hall", city: "Wah Cantt", theme: "stage", timeZone: "Asia/Karachi", startsAt: t + 3 * DAY, checkInAt: t + 2 * DAY, endsAt: t + 4 * DAY,
    price: "10000000", supply: 50, canBeResold: true, minResalePrice: "5000000", maxResalePrice: "15000000", royaltyBps: 500, payout: wallets.organizer.address, ...o };
};
const VIP = { price: "25000000", supply: 5 }, PLATINUM = { price: "60000000", supply: 2 };
let accounts = 0;
async function organizerClient(name) {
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
  for (const b of buyers) await wait(b.wallet ? tickets.connect(b.wallet).purchaseTickets(id, b.tier, 1) : tickets.connect(b).purchaseTicket(id));
  if (openCheckIn) { await provider.send("evm_setNextBlockTimestamp", [t.checkInAt]).catch(() => {}); await provider.send("evm_mine", []); }
  return { id, request };
}

before(async () => {
  node = spawn(process.execPath, [HARDHAT, "node", "--port", String(PORT)], { cwd: ROOT, stdio: "ignore" });
  provider = new ethers.providers.StaticJsonRpcProvider(NODE_URL, 31337);
  provider.pollingInterval = 50;
  for (let i = 0; i < 80 && !(await provider.getBlockNumber().then(() => true, () => false)); i++) await new Promise((r) => setTimeout(r, 250));
  const env = { ...process.env, LOCAL_RPC_URL: NODE_URL, DEPLOYMENTS_FILE: path.join(dir, "deployments.json"), PLATFORM_FEE_BPS: "500", RESALE_FEE_BPS: "200" };
  execFileSync(process.execPath, [HARDHAT, "run", "scripts/deploy.js", "--network", "localhost"], { cwd: ROOT, env, stdio: "ignore" });
  if (POSTGRES) {
    const { default: Embedded } = await import("embedded-postgres");
    postgres = new Embedded({ databaseDir: path.join(dir, "postgres"), user: "test", password: "test", port: 5439, persistent: false, onLog() {}, onError() {} });
    await postgres.initialise();
    await postgres.start();
    await postgres.createDatabase("chainpass");
  }
  config = { ...loadConfig({ DATABASE_URL: POSTGRES ? "postgres://test:test@127.0.0.1:5439/chainpass" : "", MAX_ATTEMPTS: "1000", ADMIN_EMAIL: "Admin@ChainPass.test", ADMIN_PASSWORD_HASH: await hashPassword(ADMIN.password), DEPLOYMENTS_FILE: env.DEPLOYMENTS_FILE, RPC_URL: await startProxy(), DATABASE: path.join(dir, "test.sqlite"), ART_DIR: path.join(dir, "art"), LOCAL_PUBLIC_URL: "https://chainpass.test/", FIXED_PKR_RATE: "280" }), trustProxy: true };
  // Hardhat's public test phrase
  const wallet = (i) => ethers.Wallet.fromMnemonic("test test test test test test test test test test test junk", `m/44'/60'/0'/0/${i}`).connect(provider);
  wallets = { admin: wallet(0), organizer: wallet(1), ahmed: wallet(2), sami: wallet(3), stranger: wallet(4) };
  tickets = new ethers.Contract(config.contract, config.abi, provider);
  token = new ethers.Contract(await tickets.token(), JSON.parse(fs.readFileSync(path.join(ROOT, "frontend/src/contracts/MockUSDT.json"))).abi, provider);
  for (const w of [wallets.ahmed, wallets.sami]) { await wait(token.connect(w).mint(w.address, usdt(1000))); await wait(token.connect(w).approve(tickets.address, usdt(1000))); }
  // Two servers on one database, like two gates handled by two processes
  apps = await Promise.all([0, 1].map(() => new Promise((resolve) => { const a = createApp(config).listen(0, "127.0.0.1", () => resolve(a)); })));
});
after(async () => {
  for (const a of apps || []) { a.closeAllConnections(); await new Promise((resolve) => a.close(resolve)); }
  proxy?.close(); node?.kill();
  // Lets the last database connections close first
  await new Promise((resolve) => setTimeout(resolve, 300));
  await postgres?.stop();
});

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
    { theme: "constructor" }, { category: "Nonsense" }, { theme: undefined }, { poster: "ab" }, { poster: "a".repeat(64) }, { timeZone: "Mars/Base" }, { tiers: [{ price: "0", supply: 1 }] }, { tiers: [{}, {}, {}] }, { tiers: [{ price: "1", supply: 999999 }] }])
    assert.equal((await org.post("/organizer/requests", await requestBody(o))).status, 400, JSON.stringify(o));
});

test("one administrator, with a password, a limit on guesses and no way to sign up", async () => {
  const from = (ip) => ({ "x-real-ip": ip });
  const c = client();
  for (const body of [{ ...ADMIN, password: "wrong" }, { ...ADMIN, email: "other@chainpass.test" }, { email: ADMIN.email }, {}, { email: ["x"], password: {} }])
    assert.equal((await c.post("/admin/login", body, from("10.2.0.1"))).status, 401);
  assert.equal((await c.get("/admin")).status, 401);
  for (const url of ["/admin/register", "/admin/signup", "/admin/challenge"]) assert.equal((await c.post(url, ADMIN)).status, 404);
  // An organizer session, or one with a changed cookie name, is not an admin session
  const org = await organizerClient("not-admin");
  assert.equal((await org.get("/admin")).status, 401);
  assert.equal((await org.post("/admin/events/1/action", { action: "cancel" })).status, 401);

  const response = await fetch(`http://127.0.0.1:${apps[0].address().port}/api/admin/login`, { method: "POST", headers: { "Content-Type": "application/json", ...from("10.2.0.2") }, body: JSON.stringify(ADMIN) });
  const [cookie] = response.headers.getSetCookie();
  assert.match(cookie, /^chainpass_admin=[0-9a-f]{64}; Path=\/api; HttpOnly; SameSite=Strict; Max-Age=28800$/);
  assert.equal((await client().get("/admin")).status, 401);
  assert.equal((await fetch(`http://127.0.0.1:${apps[1].address().port}/api/organizer`, { headers: { Cookie: cookie.split(";")[0].replace("admin", "organizer") } })).status, 401);

  const admin = await adminClient();
  const { body } = await admin.get("/admin");
  assert.equal(body.email, ADMIN.email);
  assert.deepEqual([body.operator.address, body.operator.isManager, body.operator.isSettler], [wallets.admin.address, true, true]);
  assert.doesNotMatch(JSON.stringify(body), /passwordHash|privateKey|ac0974bec39a17e3/i);
  await admin.post("/admin/logout");
  assert.equal((await admin.get("/admin")).status, 401);

  // Ten guesses per address, counted by both servers together
  let last;
  for (let i = 0; i < 11; i++) last = await client(apps[i % 2]).post("/admin/login", { ...ADMIN, password: "guess" }, from("10.2.0.3"));
  assert.equal(last.status, 429);
  assert.equal((await client().post("/admin/login", ADMIN, from("10.2.0.3"))).status, 429);
  const { body: log } = await (await adminClient()).get("/admin/audit");
  assert.ok(log.audit.some((x) => x.action === "failed sign-in"));
});

test("the admin changes the receiving wallet with the password, and organizers need no wallet", async () => {
  const org = await organizerClient("no-wallet"), admin = await adminClient();
  const { body: request } = await org.post("/organizer/requests", await requestBody({ payout: "", category: "Qawwali", theme: "mehfil" }));
  assert.deepEqual([request.payout, request.paidByPlatform, request.details.category], [config.platform, true, "Qawwali"]);
  // Nothing to confirm first, because the money comes to ChainPass
  const approved = await admin.post(`/admin/requests/${request.id}/approve`, { disputeWindow: 600 });
  await provider.waitForTransaction(approved.body.hash);
  const id = +(await tickets.eventCount());
  assert.equal((await tickets.getEvent(id)).payout, config.platform);

  const from = { "x-real-ip": "10.4.0.1" };
  const change = (o, c = admin) => c.post("/admin/platform-wallet", { address: wallets.stranger.address, password: ADMIN.password, ...o }, from);
  assert.equal((await change({}, org)).status, 401);
  assert.match((await change({ password: "wrong" })).body.error, /password is wrong/);
  assert.equal((await change({ address: "0x1" })).status, 400);
  assert.equal((await change({ address: ethers.constants.AddressZero })).status, 404, "refused by the contract");
  const changed = await change();
  await provider.waitForTransaction(changed.body.hash);
  assert.equal((await admin.get("/admin")).body.platform.wallet, wallets.stranger.address);
  assert.equal((await change()).status, 400);

  await wait(tickets.connect(wallets.ahmed).purchaseTickets(id, 0, 2));
  const act = async (url, body) => { const r = await admin.post(url, body); assert.equal(r.status, 200, r.body.error); if (r.body.hash) await provider.waitForTransaction(r.body.hash); };
  const pay = (o) => admin.post(`/admin/events/${id}/organizer-payment`, { method: "Cash", note: "Paid at the office", ...o });
  assert.match((await pay()).body.error, /Settle/);
  await provider.send("evm_setNextBlockTimestamp", [Math.max(request.terms.endsAt, (await now()) + 1)]); await provider.send("evm_mine", []);
  await act(`/admin/events/${id}/action`, { action: "complete" });
  await provider.send("evm_increaseTime", [601]); await provider.send("evm_mine", []);
  await act(`/admin/events/${id}/action`, { action: "settle" });
  const before = await token.balanceOf(wallets.stranger.address);
  assert.ok(BigInt((await admin.get("/admin")).body.platform.balance) >= 20000000n);
  await act("/admin/platform-wallet/send", {});
  assert.ok((await token.balanceOf(wallets.stranger.address)).sub(before).gte(usdt(20)));
  assert.equal((await admin.post("/admin/platform-wallet/send")).status, 404, "nothing left to send");

  assert.equal((await pay({ method: "Magic" })).status, 400);
  assert.equal((await pay()).status, 200);
  assert.equal((await pay()).status, 409);
  await new Promise((r) => setTimeout(r, 3100));
  await org.get("/organizer");
  assert.equal((await org.get(`/organizer/events/${id}/report`)).body.organizerPayment.method, "Cash");
  const own = await liveEvent(org, { openCheckIn: false });
  assert.match((await admin.post(`/admin/events/${own.id}/organizer-payment`, { method: "Cash", note: "Paid at the office" })).body.error, /own wallet/);

  await admin.post(`/admin/events/${id}/feature`, { featured: true });
  await admin.post(`/admin/events/${id}/feature`, { featured: true });
  assert.ok((await client().get("/events")).body.featured.includes(id));
  await admin.post(`/admin/events/${id}/feature`, { featured: false });
  assert.ok(!(await client().get("/events")).body.featured.includes(id));
  assert.equal((await org.post(`/admin/events/${id}/feature`, { featured: true })).status, 401);
});

test("a new admin password ends older sessions, and secure cookies are marked", async () => {
  const admin = await adminClient();
  const other = createApp({ ...config, secureCookies: true, admin: { ...config.admin, passwordHash: await hashPassword("another password") } });
  await new Promise((resolve) => other.listen(0, "127.0.0.1", resolve));
  const missing = createApp({ ...config, admin: null });
  await new Promise((resolve) => missing.listen(0, "127.0.0.1", resolve));
  try {
    assert.equal((await admin.get("/admin")).status, 200);
    const url = `http://127.0.0.1:${other.address().port}/api/admin`;
    assert.equal((await fetch(url, { headers: { Cookie: admin.cookie() } })).status, 401);
    const login = await fetch(`${url}/login`, { method: "POST", headers: { "Content-Type": "application/json", "x-real-ip": "10.3.0.1" }, body: JSON.stringify({ email: ADMIN.email, password: "another password" }) });
    assert.match(login.headers.getSetCookie()[0], /; Secure$/);
    assert.equal((await client(missing).post("/admin/login", ADMIN)).status, 503);
    assert.equal((await fetch(`http://127.0.0.1:${missing.address().port}/api/admin`, { headers: { Cookie: admin.cookie() } })).status, 401);
  } finally {
    for (const app of [other, missing]) { app.closeAllConnections(); app.close(); }
  }
});

test("the admin runs an event through the server's wallet, and every step is recorded", async () => {
  const org = await organizerClient("managed"), admin = await adminClient();
  const { body: request } = await org.post("/organizer/requests", await requestBody({ name: "Managed", tiers: [VIP] }));
  const approve = (o = {}) => admin.post(`/admin/requests/${request.id}/approve`, { disputeWindow: 600, ...o });
  assert.match((await approve()).body.error, /payout address/);
  await admin.post(`/admin/requests/${request.id}/confirm-payout`, { note: "Called the organizer" });
  assert.equal((await approve({ disputeWindow: -1 })).status, 400);
  // The contract refuses this window, so nothing is sent and the request can be approved again
  assert.match((await approve({ disputeWindow: 1 })).body.error, /Dispute window/);
  const count = +(await tickets.eventCount());
  const answers = await Promise.all([approve(), approve(), approve()]);
  assert.deepEqual(answers.map((a) => a.status).sort(), [200, 409, 409], "a double tap creates one event");
  const { hash } = answers.find((a) => a.status === 200).body;
  assert.equal((await provider.waitForTransaction(hash)).status, 1);
  assert.equal(+(await tickets.eventCount()), count + 1);
  const id = count + 1;
  assert.equal((await tickets.getEvent(id)).detailsHash, request.detailsHash);
  await new Promise((r) => setTimeout(r, 3100));
  assert.equal((await org.get("/organizer")).body.requests[0].status, "live");
  assert.equal((await approve()).status, 404);

  await wait(tickets.connect(wallets.ahmed).purchaseTickets(id, 1, 3));
  const act = (action) => admin.post(`/admin/events/${id}/action`, { action });
  for (const bad of ["settle", "complete"]) assert.equal((await act(bad)).status, 404, bad);
  for (const bad of ["constructor", "grantRole", undefined]) assert.equal((await act(bad)).status, 400);
  assert.equal((await act("cancel")).status, 200);
  const before = await token.balanceOf(wallets.ahmed.address);
  const refunds = await act("send-refunds");
  await provider.waitForTransaction(refunds.body.hash);
  assert.equal((await token.balanceOf(wallets.ahmed.address)).sub(before).toString(), usdt(75).toString());
  assert.equal((await act("send-refunds")).status, 400);

  const { audit } = (await admin.get("/admin/audit")).body;
  const mine = audit.filter((x) => x.eventId === id || x.detail?.startsWith("Managed"));
  assert.deepEqual(mine.map((x) => x.action), ["send 3 refunds", "cancel event", "approve event", "confirm payout address"]);
  assert.equal(mine[2].txHash, hash);
  assert.ok(mine.every((x) => x.actor === ADMIN.email));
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
  const staff = await staffClient(org, id);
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
  const gates = await Promise.all([staffClient(org, id, apps[0]), staffClient(org, id, apps[1])]);
  const codes = await Promise.all(Array.from({ length: 40 }, () => entryCode(wallets.ahmed, id * 1e6 + 1)));
  const results = await Promise.all(codes.map((c, i) => scan(gates[i % 2], c)));
  assert.equal(results.filter((r) => r.result === "valid").length, 1);
  assert.equal(results.filter((r) => r.result === "used").length, 39);
});

test("a retry of the same scan is not a second entry", async () => {
  const org = await organizerClient("retry"), admin = await adminClient();
  const { id } = await liveEvent(org, { buyers: [wallets.ahmed] });
  const staff = await staffClient(org, id), otherGate = await staffClient(org, id);
  const code = await entryCode(wallets.ahmed, id * 1e6 + 1), scanId = crypto.randomUUID();
  assert.equal((await scan(staff, code, scanId)).result, "valid");
  assert.equal((await scan(staff, code, scanId)).result, "valid");
  assert.equal((await scan(otherGate, code, scanId)).result, "used");
  assert.equal((await staff.get("/gate")).body.checkedIn, 1);
});

test("no blockchain connection gives unknown, never valid", async () => {
  const org = await organizerClient("offline"), admin = await adminClient();
  const { id } = await liveEvent(org, { buyers: [wallets.ahmed] });
  const staff = await staffClient(org, id);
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
  const staff = await staffClient(org, a.id);
  assert.match((await scan(staff, await entryCode(ahmed, b.id * 1e6 + 1))).reason, /different event/);
  for (const url of ["/admin", "/organizer", `/admin/events/${a.id}/report`]) assert.equal((await staff.get(url)).status, 401);
  assert.equal((await staff.post("/organizer/requests", await requestBody())).status, 401);
  assert.equal((await staff.post(`/organizer/events/${a.id}/staff`, { name: "x" })).status, 401);
  assert.equal((await client().post("/gate/scan", { code: "x", scanId: crypto.randomUUID() })).status, 401);
  assert.equal((await client().post("/gate/login", { code: "AAAA-AAAA-AAAA-AAAA" })).status, 401);
  const { body } = await org.get(`/organizer/events/${a.id}/staff`);
  await org.post(`/organizer/staff/${body.staff[0].id}/remove`);
  assert.equal((await staff.post("/gate/scan", { code: "x", scanId: crypto.randomUUID() })).status, 401);
  assert.equal((await client().post("/gate/login", { code: staff.code })).status, 401);
});

test("only the event's own organizer adds and deletes gate staff, and the admin only looks", async () => {
  const org = await organizerClient("door"), other = await organizerClient("other-door"), admin = await adminClient();
  const { id } = await liveEvent(org, { buyers: [wallets.ahmed] });
  const first = await staffClient(org, id), second = await staffClient(org, id);
  const [one] = (await org.get(`/organizer/events/${id}/staff`)).body.staff;

  for (const c of [other, admin, client()]) {
    const expected = c === other ? 404 : 401;
    assert.equal((await c.get(`/organizer/events/${id}/staff`)).status, expected);
    assert.equal((await c.get(`/organizer/events/${id}/scans`)).status, expected);
    assert.equal((await c.post(`/organizer/events/${id}/staff`, { name: "x" })).status, expected);
    assert.equal((await c.post(`/organizer/staff/${one.id}/remove`)).status, expected);
  }
  assert.deepEqual((await admin.get(`/admin/events/${id}/staff`)).body.staff.map((s) => s.name), ["Gate", "Gate"]);
  assert.equal((await admin.post(`/admin/events/${id}/staff`, { name: "x" })).status, 404);
  assert.equal((await admin.post(`/admin/staff/${one.id}/remove`)).status, 404);

  // Deleting one person leaves the other working
  assert.equal((await org.post(`/organizer/staff/${one.id}/remove`)).status, 200);
  assert.equal((await org.post(`/organizer/staff/${one.id}/remove`)).status, 404);
  assert.equal((await first.get("/gate")).status, 401);
  assert.equal((await first.post("/gate/scan", { code: "x", scanId: crypto.randomUUID() })).status, 401);
  assert.equal((await client().post("/gate/login", { code: first.code })).status, 401);
  assert.equal((await scan(second, await entryCode(wallets.ahmed, id * 1e6 + 1))).result, "valid");
  const { audit } = (await admin.get("/admin/audit")).body;
  assert.deepEqual([audit[0].action, audit[0].actor, audit[0].eventId], ["remove gate staff", "door", id]);
});

test("a guest who is scanned out can come back once, and a ticket never has two people inside", async () => {
  const org = await organizerClient("reentry");
  const { ahmed, sami } = wallets;
  const { id } = await liveEvent(org, { buyers: [ahmed, sami] });
  const gates = await Promise.all([staffClient(org, id, apps[0]), staffClient(org, id, apps[1])]);
  const [staff] = gates, ticket = id * 1e6 + 1;
  const code = (w = ahmed, o) => entryCode(w, ticket, o);

  assert.match((await leave(staff, await code())).reason, /not checked in/);
  const entry = await code();
  assert.equal((await scan(staff, entry)).result, "valid");
  assert.equal((await scan(staff, await code())).result, "used", "a friend cannot enter while the guest is inside");
  assert.match((await leave(staff, entry)).reason, /already scanned/, "the entry code is not an exit code");
  assert.match((await leave(staff, await code(sami))).reason, /owner/);
  assert.match((await leave(staff, await code(ahmed, { life: -1 }))).reason, /expired/);
  assert.equal((await staff.get("/gate")).body.outside, 0);

  const out = await code(), outScan = crypto.randomUUID();
  assert.equal((await leave(staff, out, outScan)).result, "exit");
  assert.equal((await leave(staff, out, outScan)).result, "exit", "a lost reply can be asked for again");
  assert.match((await leave(staff, await code())).reason, /already marked as outside/);
  assert.match((await scan(staff, out)).reason, /already scanned/, "a photo of the exit code does not open the gate");
  assert.match((await scan(staff, entry)).reason, /already scanned/);
  let { body: gate } = await staff.get("/gate");
  assert.deepEqual([gate.checkedIn, gate.outside, gate.recent.map((r) => r.what)], [1, 1, ["out", "in"]]);
  const spare = await code();
  let { body: status } = await staff.post("/entry-status", { code: spare });
  assert.deepEqual([status.outside, status.scanned], [true, false]);

  // The guest and a friend try to come back at the same moment, at two gates
  const codes = await Promise.all(Array.from({ length: 20 }, () => code()));
  const results = await Promise.all(codes.map((c, i) => scan(gates[i % 2], c)));
  assert.equal(results.filter((r) => r.result === "valid" && r.back).length, 1);
  assert.equal(results.filter((r) => r.result === "used").length, 19);
  ({ body: status } = await staff.post("/entry-status", { code: spare }));
  assert.deepEqual([status.outside, status.checkedInAt > 0], [false, true]);
  assert.deepEqual((await staff.post("/entry-status", { code: await code(sami) })).body, { checkedInAt: null });

  // Out needs no blockchain, but coming in does
  online = false;
  assert.equal((await leave(staff, await code())).result, "exit");
  const back = await code(), backScan = crypto.randomUUID();
  const cut = await scan(staff, back, backScan);
  online = true;
  assert.equal(cut.result, "unknown");
  assert.equal((await scan(staff, back, backScan)).back, true);
  const { body: report } = await org.get(`/organizer/events/${id}/report`);
  assert.deepEqual([report.checkedIn, report.outside], [1, 0]);
});

test("after the event ends its tickets open nothing, and their picture and details say so", async () => {
  const org = await organizerClient("ending");
  const { id, request } = await liveEvent(org, { buyers: [wallets.ahmed, wallets.ahmed] });
  const staff = await staffClient(org, id), ticket = id * 1e6 + 1;
  const status = async () => (await client().get(`/tickets/${ticket}`)).body;
  const valid = await status(), url = `/api/tickets/${ticket}/image.jpg?size=small`;
  const cacheOf = async (path) => { const r = await fetch(`http://127.0.0.1:${apps[0].address().port}${path}`); return [sha256(Buffer.from(await r.arrayBuffer())), r.headers.get("cache-control")]; };
  const [before] = await cacheOf(url);
  // Asked for too early, the address for ended events must not be kept anywhere
  assert.equal((await cacheOf(`${url}&ended=1`))[1], "no-store");
  assert.equal((await scan(staff, await entryCode(wallets.ahmed, ticket))).result, "valid");

  await provider.send("evm_setNextBlockTimestamp", [request.terms.endsAt]);
  await provider.send("evm_mine", []);
  assert.match((await scan(staff, await entryCode(wallets.ahmed, ticket + 1))).reason, /has ended/);
  const ended = await status(), read = (t) => t.attributes.find((a) => a.trait_type === "Status").value;
  assert.deepEqual([read(valid), read(ended)], ["Valid", "Event ended"]);
  assert.notEqual(ended.image, valid.image);
  const [after, cache] = await cacheOf(`${url}&ended=1`);
  assert.notEqual(after, before);
  assert.match(cache, /max-age/);
  // The NFT itself stays with its owner. No one can take it out of a wallet.
  assert.equal(await tickets.ownerOf(ticket), wallets.ahmed.address);
});

test("before check-in, after resale and after cancellation", async () => {
  const org = await organizerClient("resale"), admin = await adminClient();
  const { ahmed, sami } = wallets;
  const { id, request } = await liveEvent(org, { openCheckIn: false, buyers: [ahmed, ahmed] });
  const staff = await staffClient(org, id), ticketId = id * 1e6 + 1;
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
const picture = async (url, app = apps[0]) => {
  const response = await fetch(`http://127.0.0.1:${app.address().port}/api${url}`);
  const data = Buffer.from(await response.arrayBuffer());
  return { status: response.status, type: response.headers.get("content-type"), origin: response.headers.get("access-control-allow-origin"), data, info: readImage(data) };
};
const jpeg = fs.readFileSync(path.join(ROOT, "e2e/person.jpg"));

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
    // The picture itself is inside, because MetaMask can refuse a link to it
    const ticket = new URL(m.external_url).pathname, small = await picture(`${ticket}/image.jpg?size=small`);
    assert.equal(m.image, `data:image/jpeg;base64,${small.data.toString("base64")}`);
    return picture(`${ticket}/image.jpg`);
  }));
  for (const file of files) assert.deepEqual([file.status, file.type, file.info, file.origin], [200, "image/jpeg", { type: "image/jpeg", width: 1000, height: 1000 }, "*"]);
  assert.equal(new Set(files.map((x) => sha256(x.data))).size, 4);
  assert.equal((await picture(`/tickets/${ids[0]}/image.jpg?size=small`)).info.width, 500);
  const head = await fetch(`${base()}/api/tickets/${ids[0]}/image.jpg`, { method: "HEAD" });
  assert.deepEqual([head.status, head.headers.get("content-type"), (await head.arrayBuffer()).byteLength], [200, "image/jpeg", 0]);
  // The metadata must never carry something that opens the gate
  assert.doesNotMatch(JSON.stringify(all.map((m) => ({ ...m, image: null }))), /CHAINPASS2|0x[0-9a-f]{40}/i);
});

test("tickets that do not exist have no metadata or picture", async () => {
  const org = await organizerClient("ghost");
  const { id } = await liveEvent(org, { openCheckIn: false });
  for (const ticket of [id * 1e6 + 1, 999 * 1e6 + 1, 5]) for (const url of [`/tickets/${ticket}`, `/tickets/${ticket}/image.jpg`])
    assert.equal((await picture(url)).status, 404, url);
});

test("metadata stays the same after resale while the owner changes", async () => {
  const org = await organizerClient("art-resale");
  const { ahmed, sami } = wallets;
  const { id } = await liveEvent(org, { openCheckIn: false, body: { tiers: [VIP] }, buyers: [{ wallet: ahmed, tier: 1 }] });
  const ticketId = id * 1e6 + 1;
  const read = async () => [await tickets.tokenURI(ticketId), (await client().get(`/tickets/${ticketId}`)).body, sha256((await picture(`/tickets/${ticketId}/image.jpg`)).data)];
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
  assert.match((await upload(tiny)).body.error, /at least 300/);
  tiny.writeUInt32BE(50000, 16); tiny.writeUInt32BE(50000, 20);
  assert.match((await upload(tiny)).body.error, /at most 4096/);
  assert.equal((await upload(Buffer.alloc(3.5 * 1024 * 1024))).status, 413);
  const { body } = await upload(jpeg);
  const plain = await liveEvent(org, { openCheckIn: false, buyers: [wallets.ahmed] });
  const withPoster = await liveEvent(org, { openCheckIn: false, body: { poster: body.poster }, buyers: [wallets.ahmed] });
  const banner = await picture(`/artwork/${withPoster.request.ref}`);
  assert.deepEqual([banner.type, banner.info.width], ["image/jpeg", 1200]);
  assert.equal((await picture(`/artwork/${plain.request.ref}`)).info.width, 1200);
  assert.notEqual(sha256((await picture(`/tickets/${plain.id * 1e6 + 1}/image.jpg`)).data), sha256((await picture(`/tickets/${withPoster.id * 1e6 + 1}/image.jpg`)).data));
  // The poster is part of the description whose hash is on the blockchain
  assert.match(JSON.stringify(withPoster.request.details), new RegExp(body.poster));
  assert.equal((await picture("/artwork/000000000000")).status, 404);
});

test("an artist image can be linked, restyled and cut out, and still differs on every ticket", async () => {
  const org = await organizerClient("artist");
  const linked = createApp(config, { fetchImage: async (url) => { if (url !== "https://images.example/artist.jpg") throw Object.assign(new Error("x"), { problem: "No." }); return { type: "image/jpeg", data: jpeg }; } });
  await new Promise((resolve) => linked.listen(0, "127.0.0.1", resolve));
  const fetchLink = (url, cookie = org.cookie()) => fetch(`http://127.0.0.1:${linked.address().port}/api/organizer/fetch-image`, { method: "POST", headers: { "Content-Type": "application/json", Cookie: cookie }, body: JSON.stringify({ url }) });
  const good = await fetchLink("https://images.example/artist.jpg");
  assert.equal((await good.json()).image, jpeg.toString("base64"));
  assert.deepEqual([(await fetchLink("https://images.example/x")).status, (await fetchLink("https://images.example/artist.jpg", "")).status], [400, 401]);
  linked.closeAllConnections(); linked.close();

  const { body: { poster } } = await org.post("/organizer/posters", { image: jpeg.toString("base64") });
  const preview = async (o) => (await org.post("/organizer/preview", { theme: "stage", startsAt: Math.floor(Date.now() / 1000), poster, ...o })).body.designs?.[0].image;
  const designs = await Promise.all([{}, { look: "duotone" }, { look: "pop" }, { cutout: true }, { cutout: true, look: "duotone" }].map(preview));
  assert.equal(new Set(designs).size, 5);
  assert.equal(await preview({ look: "constructor" }), undefined);

  // Ten tickets bought together: one artist image, ten different pictures and serials
  const { id } = await liveEvent(org, { openCheckIn: false, body: { poster, cutout: true } });
  await wait(tickets.connect(wallets.sami).purchaseTickets(id, 0, 10));
  const ids = Array.from({ length: 10 }, (_, i) => id * 1e6 + i + 1);
  const [files, metadata] = await Promise.all([Promise.all(ids.map((t) => picture(`/tickets/${t}/image.jpg?size=small`))), Promise.all(ids.map(async (t) => (await client().get(`/tickets/${t}`)).body))]);
  assert.equal(new Set(files.map((f) => sha256(f.data))).size, 10);
  const serials = metadata.map((m) => m.attributes.find((t) => t.trait_type === "Serial").value);
  assert.equal(new Set(serials).size, 10);
  assert.deepEqual(serials, ids.map(serialOf));
  for (const serial of serials) assert.match(serial, /^CP-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/);
});

test("image links cannot reach private addresses, and only return images", async () => {
  for (const url of ["http://example.com/a.jpg", "file:///etc/passwd", "https://127.0.0.1/a.jpg", "https://[::1]/a", "https://[::ffff:10.0.0.1]/a", "https://169.254.169.254/latest", "https://user:pw@example.com/a", "https://example.com:8080/a", "https://0x7f000001/a", "https://2130706433/", "x", ""])
    await assert.rejects(fetchImage(url), (error) => /https:\/\//.test(error.problem), url);
  // A name that points inside the network is refused when the connection is made
  await assert.rejects(fetchImage("https://localhost/a.jpg"), (error) => /could not be downloaded/.test(error.problem));
  // Stands in for a website
  const site = (answers) => (url, options, respond) => {
    const [statusCode, headers, body] = answers[url.href] || [404, {}, ""];
    const response = require("stream").Readable.from([Buffer.from(body)]);
    setImmediate(() => respond(Object.assign(response, { statusCode, headers })));
    return { on() {} };
  };
  const request = site({
    "https://a.example/ok": [200, { "content-type": "image/png; x" }, "data"], "https://a.example/page": [200, { "content-type": "text/html" }, "<p>"], "https://a.example/svg": [200, { "content-type": "image/svg+xml" }, "<svg/>"],
    "https://a.example/big": [200, { "content-type": "image/png" }, Buffer.alloc(3 * 1024 * 1024 + 1)], "https://a.example/move": [302, { location: "/ok" }, ""],
    "https://a.example/inside": [302, { location: "http://169.254.169.254/" }, ""], "https://a.example/loop": [302, { location: "/loop" }, ""],
  });
  assert.equal((await fetchImage("https://a.example/ok", { request })).data.toString(), "data");
  assert.equal((await fetchImage("https://a.example/move", { request })).type, "image/png");
  for (const [name, message] of [["page", /web page/], ["svg", /web page/], ["big", /larger than 3 MB/], ["none", /could not be downloaded/], ["inside", /https:/], ["loop", /could not be downloaded/]])
    await assert.rejects(fetchImage(`https://a.example/${name}`, { request }), (error) => message.test(error.problem), name);
});

test("purchases and resales are listed with their transactions", async () => {
  const org = await organizerClient("history");
  const { ahmed, sami } = wallets;
  const { id } = await liveEvent(org, { openCheckIn: false });
  const bought = await wait(tickets.connect(ahmed).purchaseTickets(id, 0, 2));
  const ticketId = id * 1e6 + 2;
  const listing = { ticketId, price: "12000000", nonce: "0", expiry: (await now()) + DAY };
  const types = { Listing: ["ticketId", "price", "nonce", "expiry"].map((name) => ({ name, type: "uint256" })) };
  const resold = await wait(tickets.connect(sami).buyListedTicket(listing, await ahmed._signTypedData({ name: "ChainPass", version: "2", chainId: 31337, verifyingContract: tickets.address }, types, listing)));
  await new Promise((r) => setTimeout(r, 2100));
  const { body: history } = await client(apps[1]).get(`/tickets/${ticketId}/history`);
  assert.equal(history.serial, serialOf(ticketId));
  assert.deepEqual(history.trades.map((t) => [t.seller, t.buyer, t.price, t.txHash]), [[null, ahmed.address, "10000000", bought.transactionHash], [ahmed.address, sami.address, "12000000", resold.transactionHash]]);
  assert.equal(history.trades[0].at, (await provider.getBlock(bought.blockNumber)).timestamp);
  const { body: activity } = await client().get("/activity");
  assert.equal(activity.trades[0].txHash, resold.transactionHash);
  const { body: report } = await org.get(`/organizer/events/${id}/report`);
  assert.deepEqual([report.purchases.length, report.resales.sales.length], [2, 1]);
});

test("sales history survives an endpoint that forgets old logs", async () => {
  logsWork = false;
  try {
    const alone = await createChain(config).tradesFrom(0).catch((error) => error);
    assert.ok(alone instanceof ChainUnavailable);
    const chain = createChain({ ...config, historyUrl: NODE_URL });
    const { trades, caughtUp } = await chain.tradesFrom(0);
    assert.ok(trades.length > 5 && caughtUp && trades.every((t) => t.at > 0));
    // A long pause is caught up in steps, without skipping a block
    await provider.send("hardhat_mine", [ethers.utils.hexValue(45000)]);
    const first = await chain.tradesFrom(0), second = await chain.tradesFrom(first.next);
    assert.deepEqual([first.caughtUp, first.next, second.caughtUp], [false, 40000, true]);
    assert.equal(first.trades.length + second.trades.length, trades.length);
  } finally {
    logsWork = true;
  }
});

test("a database that belongs to another contract is refused", async () => {
  const app = createApp({ ...config, contract: wallets.stranger.address });
  await new Promise((resolve) => app.listen(0, "127.0.0.1", resolve));
  const { status, body } = await client(app).get("/status");
  app.closeAllConnections(); app.close();
  assert.deepEqual([status, /another ChainPass contract/.test(body.error)], [503, true]);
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
    assert.ok(uploads[2].body.includes((await picture(`/tickets/${id * 1e6 + 1}/image.jpg`)).data), "the uploaded file is the ticket picture");
    assert.notEqual((await metadata(2)).image, first.image);
    // A refused key is not retried, and the ticket still has a working picture
    answer = 401;
    const before = uploads.length, third = await metadata(3);
    assert.equal(uploads.length - before, 1);
    assert.match(third.image, /^data:image\/jpeg;base64,/);
    assert.doesNotMatch(JSON.stringify([first, third]), /test-token/);
  } finally {
    app.closeAllConnections(); app.close(); provider.close();
  }
});

test("pictures are drawn once, and redrawn if a file is lost", async () => {
  const org = await organizerClient("cache");
  const { id } = await liveEvent(org, { openCheckIn: false, buyers: [wallets.ahmed] });
  const url = `/tickets/${id * 1e6 + 1}/image.jpg`;
  const count = () => fs.readdirSync(path.join(dir, "art")).length;
  const before = count();
  const same = await Promise.all(Array.from({ length: 12 }, () => picture(url)));
  assert.equal(new Set(same.map((p) => sha256(p.data))).size, 1);
  assert.equal(count(), before + 1);
  fs.rmSync(path.join(dir, "art", `${sha256(same[0].data)}.jpg`));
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
