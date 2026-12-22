// Deploys mock USDT and the ChainPass ticket and escrow contract, then saves their
// addresses and ABIs for the website and the server.
//
//   npx hardhat run scripts/deploy.js --network localhost
//   npx hardhat run scripts/deploy.js --network sepolia

const fs = require("fs");
const path = require("path");

const CONTRACTS_DIR = path.join(__dirname, "..", "frontend", "src", "contracts");
// DEPLOYMENTS_FILE lets the browser tests keep their addresses apart from yours
const DEPLOYMENTS_FILE = process.env.DEPLOYMENTS_FILE || path.join(CONTRACTS_DIR, "deployments.json");

// In basis points: 100 = 1%
const PLATFORM_FEE_BPS = Number(process.env.PLATFORM_FEE_BPS || 200);
const RESALE_FEE_BPS = Number(process.env.RESALE_FEE_BPS || 100);
// Shortest dispute window an event may use. Short on test networks, so the full flow can be shown.
const MIN_DISPUTE_SECONDS = Number(process.env.MIN_DISPUTE_SECONDS || 600);

// Only test networks. Mainnet is deliberately not allowed.
const ALLOWED_CHAINS = { 31337: "Hardhat Local", 11155111: "Sepolia" };

async function main() {
  const { chainId } = await ethers.provider.getNetwork();
  if (network.name === "hardhat") {
    throw new Error("Use --network localhost or --network sepolia: the in-memory network is deleted when this script ends.");
  }
  if (!ALLOWED_CHAINS[chainId]) {
    throw new Error(`Refusing to deploy to chain ${chainId}. Only test networks are allowed.`);
  }

  const [deployer] = await ethers.getSigners();
  if (!deployer) {
    throw new Error("No deployer account. Set DEPLOYER_PRIVATE_KEY in .env (see .env.example).");
  }
  // The server's wallet. It approves, cancels and settles events for the admin page, and can do nothing else.
  const operator = chainId !== 31337 && process.env.OPERATOR_PRIVATE_KEY ? new ethers.Wallet(process.env.OPERATOR_PRIVATE_KEY).address : deployer.address;
  console.log(`Network:  ${ALLOWED_CHAINS[chainId]} (${chainId})`);
  console.log(`Deployer: ${deployer.address} (${ethers.utils.formatEther(await deployer.getBalance())} ETH)`);

  const token = await deploy("MockUSDT");
  const tickets = await deploy("ChainPassTickets", token.address, deployer.address, MIN_DISPUTE_SECONDS);

  const c = tickets.contract;
  // The platform's money goes here first. The admin page chooses the wallet it is passed on to.
  const platform = await deploy("PlatformWallet", deployer.address, operator, deployer.address);
  await (await c.setFees(PLATFORM_FEE_BPS, RESALE_FEE_BPS, platform.address)).wait();
  await (await c.grantRole(await c.EVENT_MANAGER_ROLE(), operator)).wait();
  await (await c.grantRole(await c.SETTLER_ROLE(), operator)).wait();
  // Where wallets find ticket names and pictures. Without it, tokenURI is empty and wallets show a blank NFT.
  const publicUrl = (chainId === 31337 ? process.env.LOCAL_PUBLIC_URL || "http://localhost:4000" : process.env.PUBLIC_URL || "").replace(/\/$/, "");
  if (publicUrl) {
    await (await c.setBaseURI(`${publicUrl}/api/tickets/`)).wait();
    console.log(`Ticket metadata: ${publicUrl}/api/tickets/<ticket ID>`);
  } else {
    console.warn("PUBLIC_URL is not set, so wallets cannot show ticket names or pictures. Set it later with scripts/set-public-url.js.");
  }
  console.log(`Contract owner and first admin wallet: ${deployer.address}`);
  console.log(`Server wallet for admin actions: ${operator}`);
  await fund(deployer, operator);
  console.log(`Fees: ${PLATFORM_FEE_BPS / 100}% of ticket sales, ${RESALE_FEE_BPS / 100}% of resales`);

  save(chainId, token, tickets, platform);
}

/** Gives the server's wallet a little test ETH for network fees */
async function fund(deployer, operator) {
  if (operator === deployer.address || (await ethers.provider.getBalance(operator)).gte(ethers.utils.parseEther("0.005"))) return;
  const share = (await deployer.getBalance()).div(4);
  const value = share.gt(ethers.utils.parseEther("0.02")) ? ethers.utils.parseEther("0.02") : share;
  await (await deployer.sendTransaction({ to: operator, value })).wait();
  console.log(`Sent ${ethers.utils.formatEther(value)} test ETH to the server wallet`);
}

async function deploy(name, ...args) {
  const contract = await (await ethers.getContractFactory(name)).deploy(...args);
  const receipt = await contract.deployTransaction.wait();
  console.log(`${name}: ${contract.address}`);
  console.log(`  transaction ${receipt.transactionHash}, block ${receipt.blockNumber}, gas ${receipt.gasUsed}`);
  return { contract, address: contract.address, receipt, args };
}

function save(chainId, token, tickets, platform) {
  const deployments = fs.existsSync(DEPLOYMENTS_FILE) ? JSON.parse(fs.readFileSync(DEPLOYMENTS_FILE)) : {};
  deployments[chainId] = {
    network: ALLOWED_CHAINS[chainId],
    tickets: tickets.address,
    token: token.address,
    platform: platform.address,
    transactions: { tickets: tickets.receipt.transactionHash, token: token.receipt.transactionHash, platform: platform.receipt.transactionHash },
    constructorArguments: { MockUSDT: token.args, ChainPassTickets: tickets.args, PlatformWallet: platform.args },
    block: token.receipt.blockNumber,
    deployedAt: new Date().toISOString(),
  };
  fs.writeFileSync(DEPLOYMENTS_FILE, JSON.stringify(deployments, null, 2) + "\n");

  // The website needs only the ABI, not the bytecode
  for (const name of ["ChainPassTickets", "MockUSDT", "PlatformWallet"]) {
    const { abi } = artifacts.readArtifactSync(name);
    fs.writeFileSync(path.join(CONTRACTS_DIR, `${name}.json`), JSON.stringify({ contractName: name, abi }, null, 2) + "\n");
  }
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error.message || error);
    process.exit(1);
  });
