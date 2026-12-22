// Creates two wallets for Sepolia, used only for tests, and saves their keys in .env: npm run wallets:create
//   Deployer: puts the contracts on Sepolia and owns them.
//   Operator: the server's wallet, which approves, cancels and settles events for the admin page.
// Prints the addresses only. The keys are never shown.
const { ethers } = require("ethers");
const { saveSettings, setting } = require("./settings");

for (const [name, key] of [["Deployer", "DEPLOYER_PRIVATE_KEY"], ["Operator", "OPERATOR_PRIVATE_KEY"]]) {
  const existing = setting(key);
  const wallet = existing ? new ethers.Wallet(existing) : ethers.Wallet.createRandom();
  if (!existing) saveSettings({ [key]: wallet.privateKey });
  console.log(`${name} (${existing ? "already in .env" : "new"}): ${wallet.address}`);
}
console.log("\nSend Sepolia test ETH to the DEPLOYER address. The deploy script passes some on to the operator.");
