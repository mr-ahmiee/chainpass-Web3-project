// Deploys the currency and the ChainPass ticket and escrow contract, then saves their
// addresses and ABIs for the website and the server.
//
//   npx hardhat run scripts/deploy.js --network localhost
//   npx hardhat run scripts/deploy.js --network sepolia
//   CONFIRM_MAINNET=yes npx hardhat run scripts/deploy.js --network polygon      (costs real POL)
//
// If it stops halfway, go on with the contracts that already exist instead of paying for them again:
//   ALREADY_DEPLOYED=ChainPassCredit=0x<transaction>,ChainPassTickets=0x<transaction>

const fs = require("fs");
const path = require("path");
const { keyName } = require("../server/config");
const NETWORKS = require("../frontend/src/networks.json");

const CONTRACTS_DIR = path.join(__dirname, "..", "frontend", "src", "contracts");
// DEPLOYMENTS_FILE lets the browser tests keep their addresses apart from yours
const DEPLOYMENTS_FILE = process.env.DEPLOYMENTS_FILE || path.join(CONTRACTS_DIR, "deployments.json");

// In basis points: 100 = 1%
const PLATFORM_FEE_BPS = Number(process.env.PLATFORM_FEE_BPS || 200);
const RESALE_FEE_BPS = Number(process.env.RESALE_FEE_BPS || 100);
// Shortest dispute window an event may use. Short, so the full flow can be shown.
const MIN_DISPUTE_SECONDS = Number(process.env.MIN_DISPUTE_SECONDS || 600);

// Measured: about 7.9 million gas for everything below. The rest is a reserve.
const GAS_NEEDED = 9_000_000;
const ALREADY_DEPLOYED = Object.fromEntries((process.env.ALREADY_DEPLOYED || "").split(",").filter(Boolean).map((pair) => pair.split("=")));
// Public endpoints share work between nodes, so the next step waits until all of them know the last one
const confirmations = () => (network.name === "localhost" ? 1 : 3);
const done = async (sent) => (await sent).wait(confirmations());
// Set here, because Polygon refuses the small tips that libraries propose
let feesFor;
const fees = async () => {
  const tip = ethers.utils.parseUnits(feesFor.tipGwei, 9);
  return { maxPriorityFeePerGas: tip, maxFeePerGas: (await ethers.provider.getBlock("latest")).baseFeePerGas.mul(2).add(tip) };
};

async function main() {
  const { chainId } = await ethers.provider.getNetwork();
  if (network.name === "hardhat") {
    throw new Error("Use --network localhost, sepolia or polygon: the in-memory network is deleted when this script ends.");
  }
  const target = NETWORKS[chainId];
  if (!target) throw new Error(`Refusing to deploy to chain ${chainId}.`);

  feesFor = target;

  const [deployer] = await ethers.getSigners();
  if (!deployer) {
    throw new Error("No deployer account. Create the wallets first: npm run wallets:create");
  }
  // The server's wallet. It approves, cancels and settles events for the admin page, and can do nothing else.
  const operator = chainId !== 31337 && process.env[keyName(chainId, "OPERATOR")] ? new ethers.Wallet(process.env[keyName(chainId, "OPERATOR")]).address : deployer.address;
  console.log(`Network:  ${target.name} (${chainId})`);
  console.log(`Deployer: ${deployer.address} (${ethers.utils.formatEther(await deployer.getBalance())} ${target.coin})`);

  if (!target.testnet) {
    const [balance, { maxFeePerGas }] = [await deployer.getBalance(), await fees()];
    const needed = maxFeePerGas.mul(GAS_NEEDED); // about twice what it really costs
    console.log(`This is a mainnet. It needs up to about ${ethers.utils.formatEther(needed)} ${target.coin} of real money.`);
    if (balance.lt(needed)) throw new Error(`The deployer wallet does not have enough ${target.coin} on this network. Nothing was sent.`);
    if (operator === deployer.address && network.name !== "localhost") throw new Error("The server wallet is missing: npm run wallets:create -- mainnet. Nothing was sent.");
    if (!process.env.PUBLIC_URL) throw new Error("Set PUBLIC_URL first, or wallets cannot show the tickets. Nothing was sent.");
    if (process.env.CONFIRM_MAINNET !== "yes") throw new Error("Nothing was sent. Set CONFIRM_MAINNET=yes to deploy.");
  }

  const token = await deploy(target.token);
  const tickets = await deploy("ChainPassTickets", token.address, deployer.address, MIN_DISPUTE_SECONDS);

  const c = tickets.contract;
  // The platform's money goes here first. The admin page chooses the wallet it is passed on to.
  const platform = await deploy("PlatformWallet", deployer.address, operator, deployer.address);
  await done(c.setFees(PLATFORM_FEE_BPS, RESALE_FEE_BPS, platform.address, await fees()));
  await done(c.grantRole(await c.EVENT_MANAGER_ROLE(), operator, await fees()));
  await done(c.grantRole(await c.SETTLER_ROLE(), operator, await fees()));
  // Where wallets find ticket names and pictures. Without it, tokenURI is empty and wallets show a blank NFT.
  const publicUrl = (chainId === 31337 ? process.env.LOCAL_PUBLIC_URL || "http://localhost:4000" : process.env.PUBLIC_URL || "").replace(/\/$/, "");
  if (publicUrl) {
    await done(c.setBaseURI(`${publicUrl}/api/tickets/`, await fees()));
    console.log(`Ticket metadata: ${publicUrl}/api/tickets/<ticket ID>`);
  } else {
    console.warn("PUBLIC_URL is not set, so wallets cannot show ticket names or pictures. Set it later with scripts/set-public-url.js.");
  }
  console.log(`Contract owner and first admin wallet: ${deployer.address}`);
  console.log(`Server wallet for admin actions: ${operator}`);
  await fund(deployer, operator, target);
  console.log(`Fees: ${PLATFORM_FEE_BPS / 100}% of ticket sales, ${RESALE_FEE_BPS / 100}% of resales`);

  save(chainId, token, tickets, platform);
}

/** Gives the server's wallet a little money for network fees */
async function fund(deployer, operator, target) {
  const most = ethers.utils.parseEther(String(target.lowBalance * 10));
  if (operator === deployer.address || (await ethers.provider.getBalance(operator)).gte(most.div(4))) return;
  const share = (await deployer.getBalance()).div(4);
  const value = share.gt(most) ? most : share;
  await done(deployer.sendTransaction({ to: operator, value, ...(await fees()) }));
  console.log(`Sent ${ethers.utils.formatEther(value)} ${target.coin} to the server wallet`);
}

async function deploy(name, ...args) {
  const factory = await ethers.getContractFactory(name);
  if (ALREADY_DEPLOYED[name]) {
    const receipt = await ethers.provider.getTransactionReceipt(ALREADY_DEPLOYED[name]);
    const sent = await ethers.provider.getTransaction(ALREADY_DEPLOYED[name]);
    // The same code and the same constructor values, or it is another contract
    if (receipt?.status !== 1 || !receipt.contractAddress || sent.data !== factory.getDeployTransaction(...args).data) {
      throw new Error(`${ALREADY_DEPLOYED[name]} did not create this ${name}.`);
    }
    console.log(`${name}: ${receipt.contractAddress} (already deployed)`);
    return { contract: factory.attach(receipt.contractAddress), address: receipt.contractAddress, receipt, args };
  }
  const contract = await factory.deploy(...args, await fees());
  const receipt = await contract.deployTransaction.wait(confirmations());
  console.log(`${name}: ${contract.address}`);
  console.log(`  transaction ${receipt.transactionHash}, block ${receipt.blockNumber}, gas ${receipt.gasUsed}`);
  return { contract, address: contract.address, receipt, args };
}

function save(chainId, token, tickets, platform) {
  const deployments = fs.existsSync(DEPLOYMENTS_FILE) ? JSON.parse(fs.readFileSync(DEPLOYMENTS_FILE)) : {};
  deployments[chainId] = {
    network: NETWORKS[chainId].name,
    tickets: tickets.address,
    token: token.address,
    platform: platform.address,
    transactions: { tickets: tickets.receipt.transactionHash, token: token.receipt.transactionHash, platform: platform.receipt.transactionHash },
    constructorArguments: { [NETWORKS[chainId].token]: token.args, ChainPassTickets: tickets.args, PlatformWallet: platform.args },
    block: token.receipt.blockNumber,
    deployedAt: new Date().toISOString(),
  };
  fs.writeFileSync(DEPLOYMENTS_FILE, JSON.stringify(deployments, null, 2) + "\n");

  // The website needs only the ABI, not the bytecode
  for (const name of ["ChainPassTickets", "ChainPassCredit", "MockUSDT", "PlatformWallet"]) {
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
