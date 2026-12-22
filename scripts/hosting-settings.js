// Writes the settings the online version needs to .env.hosting, for Vercel's "Import .env" button: npm run hosting:settings
// It contains secrets. Delete it after importing. Git ignores it.
const fs = require("fs");
const path = require("path");
const { FILE, setting } = require("./settings");

const deployment = require("../frontend/src/contracts/deployments.json")[11155111];
const problems = [
  !deployment && "Deploy the contracts to Sepolia first: npm run deploy:sepolia",
  !(setting("ADMIN_EMAIL") && setting("ADMIN_PASSWORD_HASH")) && "Choose the admin password first: npm run admin:password",
  !setting("OPERATOR_PRIVATE_KEY") && "Create the wallets first: npm run wallets:create",
].filter(Boolean);
if (problems.length) {
  problems.forEach((p) => console.error(p));
  process.exit(1);
}
const values = {
  CHAIN_ID: "11155111", REACT_APP_CHAIN_ID: "11155111", NODEJS_HELPERS: "0",
  ...Object.fromEntries(["ADMIN_EMAIL", "ADMIN_PASSWORD_HASH", "OPERATOR_PRIVATE_KEY", "PUBLIC_URL", "SEPOLIA_RPC_URL", "PINATA_JWT"].map((name) => [name, setting(name)]).filter(([, value]) => value)),
};
const file = path.join(path.dirname(FILE), ".env.hosting");
fs.writeFileSync(file, `${Object.entries(values).map(([name, value]) => `${name}=${value}`).join("\n")}\n`, { mode: 0o600 });
console.log(`Wrote ${Object.keys(values).join(", ")} to .env.hosting.`);
console.log("Import that file in Vercel: your project > Settings > Environment Variables > Import .env. Then delete it.");
console.log("Do not add DEPLOYER_PRIVATE_KEY to Vercel. The website does not need it.");
