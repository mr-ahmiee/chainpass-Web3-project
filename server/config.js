const fs = require("fs");
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });

const CONTRACTS = path.join(__dirname, "..", "frontend", "src", "contracts");
const NETWORKS = {
  31337: { name: "Hardhat Local", rpcUrl: "http://127.0.0.1:8545" },
  11155111: { name: "Sepolia", rpcUrl: "https://ethereum-sepolia-rpc.publicnode.com" },
};

function loadConfig(env = process.env) {
  const chainId = Number(env.CHAIN_ID || 31337);
  if (!NETWORKS[chainId]) throw new Error(`Unsupported CHAIN_ID ${chainId}. Only test networks are supported.`);
  const file = env.DEPLOYMENTS_FILE || path.join(CONTRACTS, "deployments.json");
  const deployment = JSON.parse(fs.readFileSync(file))[chainId];
  if (!deployment?.tickets) throw new Error(`ChainPass is not deployed on ${NETWORKS[chainId].name}. Run the deploy script first.`);
  const sepoliaUrl = chainId === 11155111 ? env.SEPOLIA_RPC_URL : undefined;
  const port = Number(env.PORT || 4000);
  const publicUrl = (env.PUBLIC_URL || `http://localhost:${port}`).replace(/\/$/, "");
  return {
    chainId,
    isLocal: chainId === 31337,
    network: NETWORKS[chainId].name,
    rpcUrl: env.RPC_URL || sepoliaUrl || NETWORKS[chainId].rpcUrl,
    contract: deployment.tickets,
    deployBlock: deployment.block,
    abi: JSON.parse(fs.readFileSync(path.join(CONTRACTS, "ChainPassTickets.json"))).abi,
    port,
    // Where wallets and marketplaces reach this server
    publicUrl,
    secureCookies: env.SECURE_COOKIES === "true",
    // One database per deployment, so data never mixes between contracts
    database: env.DATABASE || path.join(__dirname, "data", `${chainId}-${deployment.tickets.slice(2, 10).toLowerCase()}.sqlite`),
    artFolder: env.ART_DIR || path.join(__dirname, "data", "art"),
    pinataJwt: env.PINATA_JWT || null,
    website: env.WEBSITE_DIR || path.join(__dirname, "..", "frontend", "build"),
    fixedPkrRate: env.FIXED_PKR_RATE ? Number(env.FIXED_PKR_RATE) : null,
  };
}

module.exports = { loadConfig };
