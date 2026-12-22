// Browser tests on a private local chain: node e2e/run.js
// Needs Google Chrome and ffmpeg (for the simulated camera). Uses ports 8546 and 8090.
const { spawn, execSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const OUTPUT = path.join(__dirname, "output");
const BUILD = path.join(OUTPUT, "build");
const DEPLOYMENTS = path.join(OUTPUT, "deployments.json");
const RPC = "http://127.0.0.1:8546";
const children = [];

const start = (args) => children.push(spawn(process.execPath, args, { cwd: ROOT, stdio: "ignore" }));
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
  fs.rmSync(OUTPUT, { recursive: true, force: true });
  fs.mkdirSync(OUTPUT);

  start(["node_modules/hardhat/internal/cli/bootstrap.js", "node", "--port", "8546"]);
  await waitFor(RPC, chainId);
  run("npx hardhat run scripts/deploy.js --network localhost", {
    env: { LOCAL_RPC_URL: RPC, DEPLOYMENTS_FILE: DEPLOYMENTS },
  });
  const { eventCreator, eventReader } = JSON.parse(fs.readFileSync(DEPLOYMENTS))[31337];
  run("npx react-scripts build", {
    cwd: path.join(ROOT, "frontend"),
    stdio: ["ignore", "ignore", "inherit"],
    env: {
      CI: "true",
      BUILD_PATH: BUILD,
      REACT_APP_CHAIN_ID: "31337",
      REACT_APP_RPC_URL: RPC,
      REACT_APP_EVENT_CREATOR: eventCreator,
      REACT_APP_EVENT_READER: eventReader,
    },
  });
  start(["e2e/server.js", BUILD, "8090", "frontend/vercel.json"]);
  await waitFor("http://localhost:8090/");
  run("node e2e/flow.js");
  run("node e2e/layout.js");
})()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => children.forEach((child) => child.kill()));
