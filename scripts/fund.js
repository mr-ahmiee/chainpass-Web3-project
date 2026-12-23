// Sends a little ETH from the deployer to customer wallets, for their network fees:
//   npm run fund -- 0xCustomer 0xSecondCustomer
// Uses the blockchain of the online website (ONLINE_CHAIN_ID in .env). On Base this is real money.
const { ethers } = require("ethers");
const { chainId, fees, gas, network, wallet } = require("./online");
// Enough for about 30 purchases at the fees this project suggests
const AMOUNT = chainId === 8453 ? "0.0001" : "0.002";

(async () => {
  const addresses = process.argv.slice(2).map((a) => ethers.utils.getAddress(a));
  if (!addresses.length) throw new Error("Add one or more wallet addresses: npm run fund -- 0x...");
  for (const to of addresses) {
    const tx = await wallet("deployer").sendTransaction({ to, value: ethers.utils.parseEther(AMOUNT), ...(await fees()) });
    await tx.wait(2);
    console.log(`Sent ${AMOUNT} ${gas} to ${to}: ${network.explorer}/tx/${tx.hash}`);
  }
})().catch((error) => {
  console.error(error.code === "INSUFFICIENT_FUNDS" ? `The deployer wallet does not have enough ${gas} on ${network.name}.` : error.reason || error.message);
  process.exitCode = 1;
});
