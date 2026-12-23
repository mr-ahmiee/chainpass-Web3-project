// Browser tests on a private local chain: node e2e/run.js
// HOSTED=1 runs them against a stand-in for Vercel with PostgreSQL (e2e/hosted.js), on a private chain that says it is Polygon.
// Needs Google Chrome and ffmpeg (for the simulated camera). Uses ports 8546, 8090 and 8091.
const { spawn, execSync } = require("child_process");
const fs = require("fs");
const path = require("path");
const { hashPassword } = require("../server/auth");
process.env.E2E_CHAIN = process.env.HOSTED === "1" ? "137" : "31337";
const { ADMIN, CHAIN_ID } = require("./lib");

const ROOT = path.join(__dirname, "..");
const OUTPUT = path.join(__dirname, "output");
const BUILD = path.join(OUTPUT, "build");
const DEPLOYMENTS = path.join(OUTPUT, "deployments.json");
const RPC = "http://127.0.0.1:8546";
// Account #0 of every Hardhat chain. Published in its documentation and worthless elsewhere.
const OPERATOR = "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80";
const children = [];

const start = (args, env = {}) =>
  children.push(
    spawn(process.execPath, args, {
      cwd: ROOT,
      stdio: ["pipe", "ignore", "inherit"],
      env: { ...process.env, ...env },
    }),
  );
const run = (command, options = {}) =>
  execSync(command, { cwd: ROOT, stdio: "inherit", ...options, env: { ...process.env, ...options.env } });

async function waitFor(url, options) {
  for (let i = 0; i < 60; i++) {
    if (
      await fetch(url, options).then(
        (r) => r.ok,
        () => false,
      )
    )
      return;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`${url} did not start`);
}

(async () => {
  const chainId = {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: '{"jsonrpc":"2.0","id":1,"method":"eth_chainId","params":[]}',
  };
  if (
    await fetch(RPC, chainId).then(
      () => true,
      () => false,
    )
  )
    throw new Error("Port 8546 is in use. Stop that program first.");
  // KEEP_BUILD=1 skips the website build when only tests changed
  const keep = process.env.KEEP_BUILD === "1" && fs.existsSync(BUILD);
  fs.mkdirSync(OUTPUT, { recursive: true });
  for (const name of fs.readdirSync(OUTPUT)) {
    if (!(keep && name === "build")) fs.rmSync(path.join(OUTPUT, name), { recursive: true, force: true });
  }

  start(["node_modules/hardhat/internal/cli/bootstrap.js", "node", "--port", "8546"], { HARDHAT_CHAIN_ID: String(CHAIN_ID) });
  await waitFor(RPC, chainId);
  run("npx hardhat run scripts/deploy.js --network localhost", {
    env: { LOCAL_RPC_URL: RPC, DEPLOYMENTS_FILE: DEPLOYMENTS, PLATFORM_FEE_BPS: "500", RESALE_FEE_BPS: "200", LOCAL_PUBLIC_URL: "http://localhost:8090", PUBLIC_URL: "http://localhost:8090", MAINNET_OPERATOR_PRIVATE_KEY: OPERATOR, CONFIRM_MAINNET: "yes" },
  });
  const { tickets, token, platform } = JSON.parse(fs.readFileSync(DEPLOYMENTS))[CHAIN_ID];
  const build = {
    cwd: path.join(ROOT, "frontend"),
    stdio: ["ignore", "ignore", "inherit"],
    env: {
      CI: "true",
      BUILD_PATH: BUILD,
      REACT_APP_CHAIN_ID: String(CHAIN_ID),
      REACT_APP_RPC_URL: RPC,
      REACT_APP_TICKETS: tickets,
      REACT_APP_TOKEN: token,
      REACT_APP_PLATFORM: platform,
    },
  };
  if (!keep) {
    run("node frontend/scripts/copy-segmentation.js");
    run("npx react-scripts build", build);
  }
  // The server reaches the blockchain through a proxy, so a test can cut only that connection
  start(["e2e/proxy.js", "8091", RPC]);
  start([process.env.HOSTED === "1" ? "e2e/hosted.js" : "server/index.js"], {
    CHAIN_ID: String(CHAIN_ID),
    PUBLIC_URL: "http://localhost:8090",
    MAINNET_OPERATOR_PRIVATE_KEY: OPERATOR,
    PORT: "8090",
    RPC_URL: "http://127.0.0.1:8091",
    DEPLOYMENTS_FILE: DEPLOYMENTS,
    DATABASE: path.join(OUTPUT, "server.sqlite"),
    WEBSITE_DIR: BUILD,
    LOCAL_PUBLIC_URL: "http://localhost:8090",
    ART_DIR: path.join(OUTPUT, "art"),
    PINATA_JWT: "",
    FIXED_PKR_RATE: "280",
    ADMIN_EMAIL: ADMIN.email,
    ADMIN_PASSWORD_HASH: await hashPassword(ADMIN.password),
    DATABASE_URL: "",
    POSTGRES_URL: "",
  });
  await waitFor("http://localhost:8090/api/status");
  run("node e2e/flow.js");
  // These do not depend on each other
  const finished = ["e2e/art.js", "e2e/layout.js", "e2e/phones.js"].map(
    (file) =>
      new Promise((resolve) => {
        const child = spawn(process.execPath, [file], { cwd: ROOT, stdio: "inherit" });
        children.push(child);
        child.on("exit", resolve);
      }),
  );
  const codes = await Promise.all(finished);
  if (codes.some((code) => code !== 0)) throw new Error("Browser tests failed");
})()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    // Closing the input first lets the database stop cleanly
    children.forEach((child) => child.stdin?.end());
    if (process.env.HOSTED === "1") await new Promise((resolve) => setTimeout(resolve, 3000));
    children.forEach((child) => child.kill());
  });
