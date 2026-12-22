// Publishes the source of the deployed Sepolia contracts on Etherscan (API v2).
//   npx hardhat run scripts/verify.js --network sepolia
const fs = require("fs");
const path = require("path");

const API = "https://api.etherscan.io/v2/api";
const CONTRACTS = {
  MockUSDT: { source: "contracts/MockUSDT.sol", key: "token" },
  ChainPassTickets: { source: "contracts/ChainPassTickets.sol", key: "tickets" },
  PlatformWallet: { source: "contracts/PlatformWallet.sol", key: "platform" },
};

async function main() {
  const apikey = process.env.ETHERSCAN_API_KEY;
  if (!apikey) throw new Error("Set ETHERSCAN_API_KEY in .env first.");
  const { chainId } = await ethers.provider.getNetwork();
  const file = path.join(__dirname, "..", "frontend", "src", "contracts", "deployments.json");
  const deployment = JSON.parse(fs.readFileSync(file))[chainId];
  if (chainId !== 11155111 || !deployment) throw new Error("No Sepolia deployment found.");

  for (const [name, { source, key }] of Object.entries(CONTRACTS)) {
    const address = deployment[key];
    const { interface: abi } = await ethers.getContractFactory(name);
    const constructorArguments = abi.encodeDeploy(deployment.constructorArguments[name]).slice(2);
    const build = await artifacts.getBuildInfo(`${source}:${name}`);
    const guid = await call(chainId, apikey, {
      module: "contract", action: "verifysourcecode", codeformat: "solidity-standard-json-input",
      contractaddress: address, contractname: `${source}:${name}`,
      compilerversion: `v${build.solcLongVersion}`, sourceCode: JSON.stringify(build.input), constructorArguements: constructorArguments,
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
  // "constructorArguements" is how Etherscan spells this field
  const response = await fetch(`${API}?chainid=${chainid}`, {
    method: "POST", body: new URLSearchParams({ apikey, ...params }),
  });
  const body = await response.json();
  if (body.status !== "1" && !/pending|already verified/i.test(body.result)) throw new Error(body.result);
  return body.result;
}

main().catch((error) => { console.error(error.message); process.exit(1); });
