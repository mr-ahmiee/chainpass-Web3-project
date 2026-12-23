const fs = require("fs");
const os = require("os");
const path = require("path");
const { isPasswordHash } = require("./auth");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });

const { abi } = require("../frontend/src/contracts/ChainPassTickets.json");
const { abi: platformAbi } = require("../frontend/src/contracts/PlatformWallet.json");
const NETWORKS = require("../frontend/src/networks.json");
// Account #0 of every local Hardhat chain. This key is printed in Hardhat's documentation and is worthless elsewhere.
const LOCAL_OPERATOR = "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80";

// Mainnet has wallets of its own, so a key that was only made for tests never holds real money
const PREFIX = { 11155111: "", 137: "MAINNET_" };
const keyName = (chainId, who) => `${PREFIX[chainId]}${who}_PRIVATE_KEY`;
const rpcName = (chainId) => `${{ 11155111: "SEPOLIA", 137: "MAINNET" }[chainId]}_RPC_URL`;

function loadConfig(env = process.env) {
  const chainId = Number(env.CHAIN_ID || 31337);
  if (!NETWORKS[chainId]) throw new Error(`Unsupported CHAIN_ID ${chainId}.`);
  const isLocal = chainId === 31337;
  const deployments = env.DEPLOYMENTS_FILE ? JSON.parse(fs.readFileSync(env.DEPLOYMENTS_FILE)) : require("../frontend/src/contracts/deployments.json");
  const deployment = deployments[chainId];
  if (!deployment?.tickets) throw new Error(`ChainPass is not deployed on ${NETWORKS[chainId].name}. Run the deploy script first.`);

  // Vercel sets VERCEL. Its servers keep no files, so data must live in a hosted database.
  const hosted = Boolean(env.VERCEL);
  const databaseUrl = env.DATABASE_URL || env.POSTGRES_URL;
  if (hosted && !databaseUrl) throw new Error("Set DATABASE_URL to a PostgreSQL database.");
  if (env.ADMIN_PASSWORD_HASH && !isPasswordHash(env.ADMIN_PASSWORD_HASH)) throw new Error("ADMIN_PASSWORD_HASH is not valid. Create it with: npm run admin:password");

  const port = Number(env.PORT || 4000);
  const hostedUrl = env.VERCEL_PROJECT_PRODUCTION_URL && `https://${env.VERCEL_PROJECT_PRODUCTION_URL}`;
  if (hosted && !isLocal && !env.PUBLIC_URL && !hostedUrl) throw new Error("Set PUBLIC_URL to the https address of this website.");
  return {
    chainId,
    isLocal,
    network: NETWORKS[chainId].name,
    rpcUrl: env.RPC_URL || (isLocal ? null : env[rpcName(chainId)]) || NETWORKS[chainId].rpcUrl,
    // Asked for sales history when the first endpoint has forgotten it
    historyUrl: env.RPC_URL ? null : NETWORKS[chainId].historyUrl,
    tipGwei: NETWORKS[chainId].tipGwei,
    logOverlap: NETWORKS[chainId].logOverlap,
    contract: deployment.tickets,
    token: deployment.token,
    // Receives platform fees, and ticket money for organizers without a wallet
    platform: deployment.platform || null,
    deployBlock: deployment.block,
    abi,
    platformAbi,
    port,
    // Where wallets and marketplaces reach this server. PUBLIC_URL in .env is the online site, so the local chain ignores it.
    publicUrl: ((isLocal ? env.LOCAL_PUBLIC_URL : env.PUBLIC_URL) || hostedUrl || `http://localhost:${port}`).replace(/\/$/, ""),
    secureCookies: hosted || env.SECURE_COOKIES === "true",
    // Vercel replaces x-real-ip with the visitor's real address. Elsewhere anyone could fake that header.
    trustProxy: hosted,
    // On your computer: one file per deployment, so data never mixes between contracts
    database: (databaseUrl && databaseFor(databaseUrl, chainId, deployment.tickets)) ||
      env.DATABASE || path.join(__dirname, "data", `${chainId}-${deployment.tickets.slice(2, 10).toLowerCase()}.sqlite`),
    // Where a missing PostgreSQL database is created from
    databaseHome: databaseUrl || null,
    artFolder: env.ART_DIR || (hosted ? path.join(os.tmpdir(), "chainpass-art") : path.join(__dirname, "data", "art")),
    pinataJwt: env.PINATA_JWT || null,
    website: env.WEBSITE_DIR || path.join(__dirname, "..", "frontend", "build"),
    fixedPkrRate: env.FIXED_PKR_RATE ? Number(env.FIXED_PKR_RATE) : null,
    admin: env.ADMIN_EMAIL && env.ADMIN_PASSWORD_HASH ? { email: env.ADMIN_EMAIL.trim().toLowerCase(), passwordHash: env.ADMIN_PASSWORD_HASH } : null,
    // Sends the admin's transactions. Never leaves the server.
    // The local chain only knows its own account, also when .env holds the Sepolia key.
    operatorKey: isLocal ? LOCAL_OPERATOR : env[keyName(chainId, "OPERATOR")] || null,
    maxAttempts: Number(env.MAX_ATTEMPTS || 100),
  };
}

/** Mainnet gets a database of its own on the same PostgreSQL server, named after the contract. Test networks keep the given one. */
function databaseFor(address, chainId, tickets) {
  if (NETWORKS[chainId].testnet) return address;
  const url = new URL(address);
  url.pathname = `/chainpass_${chainId}_${tickets.slice(2, 10).toLowerCase()}`;
  return url.toString();
}

module.exports = { loadConfig, databaseFor, keyName, rpcName };
