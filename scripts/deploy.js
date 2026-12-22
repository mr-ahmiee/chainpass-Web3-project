// Deploys EventCreator and EventReader and saves their addresses and ABIs for the website.
//
//   npx hardhat run scripts/deploy.js --network localhost
//   npx hardhat run scripts/deploy.js --network sepolia

const fs = require("fs");
const path = require("path");

const CONTRACTS_DIR = path.join(__dirname, "..", "frontend", "src", "contracts");
// DEPLOYMENTS_FILE lets the browser tests keep their addresses apart from yours
const DEPLOYMENTS_FILE = process.env.DEPLOYMENTS_FILE || path.join(CONTRACTS_DIR, "deployments.json");

// Platform share of each resale, in basis points (200 = 2%)
const PLATFORM_FEE_BPS = Number(process.env.PLATFORM_FEE_BPS || 200);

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
  const balance = await deployer.getBalance();
  console.log(`Network:  ${ALLOWED_CHAINS[chainId]} (${chainId})`);
  console.log(`Deployer: ${deployer.address} (${ethers.utils.formatEther(balance)} ETH)`);

  const eventCreator = await deploy("EventCreator");
  const eventReader = await deploy("EventReader");

  const feeTx = await eventCreator.contract.setPlatformFee(PLATFORM_FEE_BPS, deployer.address);
  await feeTx.wait();
  console.log(`Platform resale fee: ${PLATFORM_FEE_BPS / 100}%`);

  save(chainId, eventCreator, eventReader);
}

async function deploy(name) {
  const contract = await (await ethers.getContractFactory(name)).deploy();
  const receipt = await contract.deployTransaction.wait();
  console.log(`${name}: ${contract.address}`);
  console.log(`  transaction ${receipt.transactionHash}, block ${receipt.blockNumber}, gas ${receipt.gasUsed}`);
  return { contract, address: contract.address, receipt };
}

function save(chainId, eventCreator, eventReader) {
  const deployments = fs.existsSync(DEPLOYMENTS_FILE) ? JSON.parse(fs.readFileSync(DEPLOYMENTS_FILE)) : {};
  deployments[chainId] = {
    network: ALLOWED_CHAINS[chainId],
    eventCreator: eventCreator.address,
    eventReader: eventReader.address,
    transactions: {
      eventCreator: eventCreator.receipt.transactionHash,
      eventReader: eventReader.receipt.transactionHash,
    },
    block: eventCreator.receipt.blockNumber,
    deployedAt: new Date().toISOString(),
  };
  fs.writeFileSync(DEPLOYMENTS_FILE, JSON.stringify(deployments, null, 2) + "\n");

  // The website needs only the ABI, not the bytecode
  for (const name of ["Event", "EventCreator", "EventReader"]) {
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
