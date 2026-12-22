// Adds a PlatformWallet to a ChainPass that is already deployed, and applies the current fees to new events:
//   npx hardhat run scripts/add-platform-wallet.js --network sepolia
const fs = require("fs");
const path = require("path");

const DIR = path.join(__dirname, "..", "frontend", "src", "contracts");
const FILE = path.join(DIR, "deployments.json");

async function main() {
  const { chainId } = await ethers.provider.getNetwork();
  const deployments = JSON.parse(fs.readFileSync(FILE));
  const deployment = deployments[chainId];
  if (![31337, 11155111].includes(chainId) || !deployment) throw new Error("ChainPass is not deployed on this test network.");
  if (deployment.platform) throw new Error(`There is one already: ${deployment.platform}`);
  const [deployer] = await ethers.getSigners();
  const operator = chainId === 31337 ? deployer.address : new ethers.Wallet(process.env.OPERATOR_PRIVATE_KEY).address;
  const args = [deployer.address, operator, deployer.address];
  const platform = await (await ethers.getContractFactory("PlatformWallet")).deploy(...args);
  const receipt = await platform.deployTransaction.wait();
  console.log(`PlatformWallet: ${platform.address}\n  transaction ${receipt.transactionHash}, gas ${receipt.gasUsed}`);
  const tickets = await ethers.getContractAt("ChainPassTickets", deployment.tickets);
  const [fee, resaleFee] = [Number(process.env.PLATFORM_FEE_BPS || 200), Number(process.env.RESALE_FEE_BPS || 100)];
  const { transactionHash } = await (await tickets.setFees(fee, resaleFee, platform.address)).wait();
  console.log(`Fees for new events: ${fee / 100}% of ticket sales, ${resaleFee / 100}% of resales\n  transaction ${transactionHash}`);
  deployment.platform = platform.address;
  deployment.transactions.platform = receipt.transactionHash;
  deployment.constructorArguments.PlatformWallet = args;
  fs.writeFileSync(FILE, JSON.stringify(deployments, null, 2) + "\n");
  const { abi } = artifacts.readArtifactSync("PlatformWallet");
  fs.writeFileSync(path.join(DIR, "PlatformWallet.json"), JSON.stringify({ contractName: "PlatformWallet", abi }, null, 2) + "\n");
}

main().catch((error) => { console.error(error.message || error); process.exitCode = 1; });
