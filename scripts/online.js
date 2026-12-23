// Which blockchain the online website uses, and the settings that belong to it. ONLINE_CHAIN_ID in .env: 11155111 or 137.
const { ethers } = require("ethers");
const { setting } = require("./settings");
const { keyName, rpcName } = require("../server/config");
const NETWORKS = require("../frontend/src/networks.json");

const chainId = Number(process.env.ONLINE_CHAIN_ID || setting("ONLINE_CHAIN_ID") || 11155111);
const network = NETWORKS[chainId];
if (!network || chainId === 31337) throw new Error(`ONLINE_CHAIN_ID ${chainId} is not supported.`);

const rpcUrl = process.env.RPC_URL || setting(rpcName(chainId)) || network.rpcUrl;
const provider = new ethers.providers.StaticJsonRpcProvider(rpcUrl, chainId);
const names = { deployer: keyName(chainId, "DEPLOYER"), operator: keyName(chainId, "OPERATOR") };
const key = (who) => process.env[names[who]] || setting(names[who]);

module.exports = {
  chainId,
  network,
  provider,
  names,
  deployment: require("../frontend/src/contracts/deployments.json")[chainId],
  hasKey: (who) => Boolean(key(who)),
  wallet(who) {
    if (!key(who)) throw new Error(`${names[who]} is not in .env yet: npm run wallets:create`);
    return new ethers.Wallet(key(who), provider);
  },
  async fees() {
    const tip = ethers.utils.parseUnits(network.tipGwei, 9);
    return { maxPriorityFeePerGas: tip, maxFeePerGas: (await provider.getBlock("latest")).baseFeePerGas.mul(2).add(tip) };
  },
  gas: network.testnet ? `test ${network.coin}` : network.coin,
};
