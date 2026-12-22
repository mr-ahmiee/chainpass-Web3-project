// Creates a new wallet for Sepolia deployments and stores its key in .env.
// Prints the address only. The key is never shown.
const fs = require("fs");
const path = require("path");
const { ethers } = require("ethers");

const file = path.join(__dirname, "..", ".env");
const current = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : fs.readFileSync(file + ".example", "utf8");
const existing = current.match(/^DEPLOYER_PRIVATE_KEY=(\S+)/m);

if (existing) {
  console.log("A deployer wallet already exists in .env. Address:", new ethers.Wallet(existing[1]).address);
} else {
  const wallet = ethers.Wallet.createRandom();
  const line = `DEPLOYER_PRIVATE_KEY=${wallet.privateKey}`;
  const next = /^DEPLOYER_PRIVATE_KEY=.*$/m.test(current)
    ? current.replace(/^DEPLOYER_PRIVATE_KEY=.*$/m, line)
    : `${current.trimEnd()}\n${line}\n`;
  fs.writeFileSync(file, next, { mode: 0o600 });
  console.log("Created a test deployer wallet. The key is stored in .env.");
  console.log("Send Sepolia test ETH to this address:", wallet.address);
}
