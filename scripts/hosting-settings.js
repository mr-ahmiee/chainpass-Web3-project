// Writes the settings the online version needs to .env.hosting, for Vercel's "Import .env" button: npm run hosting:settings
// It contains secrets. Delete it after importing. Git ignores it.
const fs = require("fs");
const path = require("path");
const { FILE, setting } = require("./settings");

const { chainId, deployment, hasKey, names, network } = require("./online");
const problems = [
  !deployment && `Deploy the contracts to ${network.name} first`,
  !(setting("ADMIN_EMAIL") && setting("ADMIN_PASSWORD_HASH")) && "Choose the admin password first: npm run admin:password",
  !hasKey("operator") && "Create the wallets first: npm run wallets:create",
].filter(Boolean);
if (problems.length) {
  problems.forEach((p) => console.error(p));
  process.exit(1);
}
const values = {
  CHAIN_ID: String(chainId), REACT_APP_CHAIN_ID: String(chainId), NODEJS_HELPERS: "0",
  ...Object.fromEntries(["ADMIN_EMAIL", "ADMIN_PASSWORD_HASH", names.operator, "PUBLIC_URL", "SEPOLIA_RPC_URL", "MAINNET_RPC_URL", "PINATA_JWT"].map((name) => [name, setting(name)]).filter(([, value]) => value)),
};
const file = path.join(path.dirname(FILE), ".env.hosting");
fs.writeFileSync(file, `${Object.entries(values).map(([name, value]) => `${name}=${value}`).join("\n")}\n`, { mode: 0o600 });
console.log(`Wrote ${Object.keys(values).join(", ")} to .env.hosting.`);
console.log("Import that file in Vercel: your project > Settings > Environment Variables > Import .env. Then delete it.");
console.log("Do not add a DEPLOYER key to Vercel. The website does not need it.");
