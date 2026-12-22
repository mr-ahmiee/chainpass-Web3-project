// Publishes the source of the deployed Sepolia contracts on Etherscan (API v2).
//   npx hardhat run scripts/verify.js --network sepolia
const fs = require("fs");
const path = require("path");

const API = "https://api.etherscan.io/v2/api";
const SOURCES = { EventCreator: "contracts/Event.sol", EventReader: "contracts/EventReader.sol" };

async function main() {
  const apikey = process.env.ETHERSCAN_API_KEY;
  if (!apikey) throw new Error("Set ETHERSCAN_API_KEY in .env first.");
  const { chainId } = await ethers.provider.getNetwork();
  const file = path.join(__dirname, "..", "frontend", "src", "contracts", "deployments.json");
  const deployment = JSON.parse(fs.readFileSync(file))[chainId];
  if (chainId !== 11155111 || !deployment) throw new Error("No Sepolia deployment found.");

  for (const [name, source] of Object.entries(SOURCES)) {
    const address = deployment[name[0].toLowerCase() + name.slice(1)];
    const build = await artifacts.getBuildInfo(`${source}:${name}`);
    const guid = await call(chainId, apikey, {
      module: "contract", action: "verifysourcecode", codeformat: "solidity-standard-json-input",
      contractaddress: address, contractname: `${source}:${name}`,
      compilerversion: `v${build.solcLongVersion}`, sourceCode: JSON.stringify(build.input),
    });
    if (/already verified/i.test(guid)) { console.log(`${name}: already verified`); continue; }
    let status;
    do {
      await new Promise((r) => setTimeout(r, 5000));
      status = await call(chainId, apikey, { module: "contract", action: "checkverifystatus", guid });
    } while (/pending/i.test(status));
    console.log(`${name} ${address}: ${status}`);
  }
}

async function call(chainid, apikey, params) {
  const response = await fetch(`${API}?chainid=${chainid}`, {
    method: "POST", body: new URLSearchParams({ apikey, ...params }),
  });
  const body = await response.json();
  if (body.status !== "1" && !/pending|already verified/i.test(body.result)) throw new Error(body.result);
  return body.result;
}

main().catch((error) => { console.error(error.message); process.exit(1); });
