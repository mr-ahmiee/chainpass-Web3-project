// Shared helpers. The wallet is a stand-in that signs with the local test chain's accounts
const { chromium } = require("playwright-core"),
  fs = require("fs"),
  { execFileSync } = require("child_process");
// run.js sets these. The local tests use Mock USDT, the hosted ones a private chain that says it is Polygon, with CPC.
const CHAIN_ID = Number(process.env.E2E_CHAIN || 31337),
  SYMBOL = CHAIN_ID === 137 ? "CPC" : "mUSDT";
const RPC = "http://127.0.0.1:8546",
  BASE = "http://localhost:8090",
  OUT = __dirname + "/output/";
fs.mkdirSync(OUT, { recursive: true });
const rpc = async (method, params = []) => {
  const j = await (
    await fetch(RPC, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    })
  ).json();
  if (j.error) throw Error(j.error.message);
  return j.result;
};
const stub = ({ account, RPC }) => {
  const L = {};
  window.__reject = null;
  window.ethereum = {
    isMetaMask: true,
    on: (e, f) => (L[e] = L[e] || []).push(f),
    removeListener: () => {},
    request: async ({ method, params }) => {
      if (method === "eth_requestAccounts" || method === "eth_accounts")
        return method === "eth_requestAccounts" || localStorage.c ? ((localStorage.c = 1), [account]) : [];
      if (/^wallet_/.test(method)) return null;
      if (window.__reject === method) throw Object.assign(Error("User denied"), { code: 4001 });
      const r = await fetch(RPC, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params: params || [] }),
      });
      const j = await r.json();
      if (j.error) throw Object.assign(Error(j.error.message), j.error);
      return j.result;
    },
  };
};
let fails = 0;
const results = [];
const began = Date.now();
const check = (n, ok, x = "") => {
  results.push([n, !!ok]);
  if (!ok) fails++;
  console.log(`${((Date.now() - began) / 1000).toFixed(0).padStart(3)}s ` + (ok ? "PASS " : "FAIL ") + n + (ok ? "" : "  " + x));
};
const errors = [];
async function user(browser, account, opt = {}) {
  const c = await browser.newContext({ viewport: { width: 1280, height: 900 }, permissions: ["camera"], ...opt });
  if (account) await c.addInitScript(stub, { account, RPC });
  // Lets a test move the page to the day of the event
  await c.clock.install();
  const p = await c.newPage();
  p.setDefaultTimeout(12000);
  p.on("console", (m) => m.type() === "error" && errors.push(m.text().slice(0, 200)));
  p.on("pageerror", (e) => errors.push("PAGE " + e.message));
  return p;
}
const go = (p, u) => p.goto(BASE + u, { waitUntil: "load" });
const connect = async (p) => {
  await p.locator("header").getByRole("button", { name: "Connect wallet" }).click();
  await p.locator("header").getByRole("button", { name: /0x/i }).waitFor();
};
// Made up for these tests. The real account is set in .env.
const ADMIN = { email: "admin@chainpass.test", password: "browser test password" };
const adminSignIn = async (p) => {
  await go(p, "/admin");
  await p.getByLabel("Email").fill(ADMIN.email);
  await p.getByLabel("Password").fill(ADMIN.password);
  await p.getByRole("button", { name: "Sign in" }).click();
  await p.getByRole("button", { name: "Sign out" }).waitFor();
};
/** Presses the visible buy button and returns the new token IDs shown in the success window */
const buyTickets = async (p) => {
  await p.locator("button:visible", { hasText: /^Buy (ticket|\d+ tickets)$/ }).click();
  const won = p.locator("[data-minted]");
  await won.waitFor();
  await won.locator("[data-picture]").first().waitFor();
  const ids = await won.locator("img").evaluateAll((l) => l.map((i) => Number(/tickets\/(\d+)/.exec(i.src)[1])));
  await won.getByRole("button", { name: "Close" }).click();
  await won.waitFor({ state: "detached" });
  return ids;
};
const done = (p, label) =>
  p
    .getByText(label + ": confirmed")
    .first()
    .waitFor();
const cam = (png, name) => {
  const f = OUT + name + ".mjpeg";
  execFileSync("ffmpeg", [
    "-loglevel",
    "error",
    "-y",
    "-loop",
    "1",
    "-i",
    png,
    "-vf",
    "scale=420:420,pad=640:480:110:30:color=gray",
    "-t",
    "1",
    "-r",
    "10",
    "-pix_fmt",
    "yuvj420p",
    "-q:v",
    "2",
    f,
  ]);
  return f;
};
const camBrowser = (f) =>
  chromium.launch({
    channel: "chrome",
    args: [
      "--use-fake-ui-for-media-stream",
      "--use-fake-device-for-media-stream",
      "--use-file-for-fake-video-capture=" + f,
    ],
  });
module.exports = {
  CHAIN_ID,
  SYMBOL,
  chromium,
  rpc,
  check,
  user,
  go,
  connect,
  done,
  ADMIN,
  adminSignIn,
  buyTickets,
  cam,
  camBrowser,
  errors,
  OUT,
  results,
  fails: () => fails,
  RPC,
  BASE,
};
