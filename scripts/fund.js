// Sends a little Sepolia test ETH from the deployer to demo wallets, for their network fees:
//   npm run fund -- 0xCustomer 0xSecondCustomer
const { ethers } = require("ethers");
const { setting } = require("./settings");
// Enough for about 30 purchases at the fees this project suggests
const AMOUNT = "0.002";

(async () => {
  const addresses = process.argv.slice(2).map((a) => ethers.utils.getAddress(a));
  if (!addresses.length) throw new Error("Add one or more wallet addresses: npm run fund -- 0x...");
  if (!setting("DEPLOYER_PRIVATE_KEY")) throw new Error("There is no deployer wallet yet: npm run wallets:create");
  const provider = new ethers.providers.JsonRpcProvider(setting("SEPOLIA_RPC_URL") || "https://ethereum-sepolia-rpc.publicnode.com");
  if ((await provider.getNetwork()).chainId !== 11155111) throw new Error("This script only works on Sepolia.");
  const wallet = new ethers.Wallet(setting("DEPLOYER_PRIVATE_KEY"), provider);
  for (const to of addresses) {
    const tx = await wallet.sendTransaction({ to, value: ethers.utils.parseEther(AMOUNT) });
    await tx.wait();
    console.log(`Sent ${AMOUNT} test ETH to ${to}: https://sepolia.etherscan.io/tx/${tx.hash}`);
  }
})().catch((error) => {
  console.error(error.code === "INSUFFICIENT_FUNDS" ? "The deployer wallet does not have enough test ETH. Use a faucet first." : error.reason || error.message);
  process.exitCode = 1;
});
