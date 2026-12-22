// Points tokenURI at the public address of the ChainPass server. Needs the wallet with the contract's admin role.
//   PUBLIC_URL=https://your-server.example npx hardhat run scripts/set-public-url.js --network sepolia
const fs = require("fs");
const path = require("path");

async function main() {
  const url = (process.env.PUBLIC_URL || "").replace(/\/$/, "");
  const { chainId } = await ethers.provider.getNetwork();
  if (![31337, 11155111].includes(chainId)) throw new Error(`Refusing to change chain ${chainId}. Only test networks are allowed.`);
  if (chainId !== 31337 && !/^https:\/\/(?!localhost|127\.)/.test(url)) throw new Error("Set PUBLIC_URL to the public https address of the server.");
  if (!url) throw new Error("Set PUBLIC_URL first.");
  const file = process.env.DEPLOYMENTS_FILE || path.join(__dirname, "../frontend/src/contracts/deployments.json");
  const contract = await ethers.getContractAt("ChainPassTickets", JSON.parse(fs.readFileSync(file))[chainId].tickets);
  const receipt = await (await contract.setBaseURI(`${url}/api/tickets/`)).wait();
  console.log(`Ticket metadata is now read from ${url}/api/tickets/<ticket ID>`);
  console.log(`Transaction ${receipt.transactionHash}`);
}

main().catch((error) => {
  console.error(error.message || error);
  process.exitCode = 1;
});
