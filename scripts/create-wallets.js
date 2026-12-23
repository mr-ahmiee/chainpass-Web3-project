// Creates two wallets and saves their keys in .env: npm run wallets:create (Sepolia) or npm run wallets:create -- base
//   Deployer: puts the contracts on the blockchain and owns them.
//   Operator: the server's wallet, which approves, cancels and settles events for the admin page.
// Prints the addresses only. The keys are never shown. Base wallets hold real money: keep a private copy of .env.
const { ethers } = require("ethers");
const { saveSettings, setting } = require("./settings");
const { keyName } = require("../server/config");
const NETWORKS = require("../frontend/src/networks.json");

const chainId = { undefined: 11155111, sepolia: 11155111, base: 8453 }[process.argv[2]];
if (!chainId) throw new Error("Use: npm run wallets:create -- base");
for (const who of ["DEPLOYER", "OPERATOR"]) {
  const name = keyName(chainId, who);
  const existing = setting(name);
  const wallet = existing ? new ethers.Wallet(existing) : ethers.Wallet.createRandom();
  if (!existing) saveSettings({ [name]: wallet.privateKey });
  console.log(`${NETWORKS[chainId].name} ${who.toLowerCase()} (${existing ? "already in .env" : "new"}): ${wallet.address}`);
}
console.log(`\nSend ${NETWORKS[chainId].testnet ? "test ETH" : "ETH"} on the ${NETWORKS[chainId].name} network to the DEPLOYER address. The deploy script passes some on to the operator.`);
