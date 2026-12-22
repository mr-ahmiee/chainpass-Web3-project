require("@nomicfoundation/hardhat-toolbox");

// The next line is part of the sample project, you don't need it in your
// project. It imports a Hardhat task definition, that can be used for
// testing the frontend.
require("./tasks/faucet");

/** @type import('hardhat/config').HardhatUserConfig */
module.exports = {
  solidity: {
    version: "0.8.17",
    // Keeps EventCreator, which embeds Event, under the 24576 byte limit
    settings: { optimizer: { enabled: true, runs: 200 } },
  },
};
