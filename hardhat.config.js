require("@nomicfoundation/hardhat-toolbox");
require("dotenv").config();

// Sends test ETH on the local network: npx hardhat --network localhost faucet <address>
require("./tasks/faucet");

const { SEPOLIA_RPC_URL, DEPLOYER_PRIVATE_KEY } = process.env;

/** @type import('hardhat/config').HardhatUserConfig */
module.exports = {
  solidity: {
    compilers: [
      // Earlier ETH contracts: optimized for size, because EventCreator embeds Event
      { version: "0.8.17", settings: { optimizer: { enabled: true, runs: 1 }, viaIR: true } },
    ],
    overrides: {
      // Chosen by measuring: this version is 24,574 bytes and the limit is 24,576
      "contracts/ChainPassTickets.sol": {
        version: "0.8.17",
        settings: { optimizer: { enabled: true, runs: 50 }, viaIR: true, metadata: { bytecodeHash: "none" } },
      },
    },
  },
  networks: {
    localhost: { url: process.env.LOCAL_RPC_URL || "http://127.0.0.1:8545" },
    // Test network only. There is deliberately no mainnet entry.
    sepolia: {
      url: SEPOLIA_RPC_URL || "https://ethereum-sepolia-rpc.publicnode.com",
      chainId: 11155111,
      accounts: DEPLOYER_PRIVATE_KEY ? [DEPLOYER_PRIVATE_KEY] : [],
    },
  },
};
