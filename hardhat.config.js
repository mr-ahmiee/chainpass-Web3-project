require("@nomicfoundation/hardhat-toolbox");
require("dotenv").config();

// Sends test ETH on the local network: npx hardhat --network localhost faucet <address>
require("./tasks/faucet");

const { SEPOLIA_RPC_URL, DEPLOYER_PRIVATE_KEY } = process.env;

/** @type import('hardhat/config').HardhatUserConfig */
module.exports = {
  solidity: {
    version: "0.8.17",
    // Optimized for size: EventCreator embeds Event and must stay under 24576 bytes
    settings: { optimizer: { enabled: true, runs: 1 } },
  },
  networks: {
    // Test network only. There is deliberately no mainnet entry.
    sepolia: {
      url: SEPOLIA_RPC_URL || "https://ethereum-sepolia-rpc.publicnode.com",
      chainId: 11155111,
      accounts: DEPLOYER_PRIVATE_KEY ? [DEPLOYER_PRIVATE_KEY] : [],
    },
  },
};
