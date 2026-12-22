import deployments from "./contracts/deployments.json";

// Public settings only. Everything here ends up in the browser.
const CHAINS = {
  31337: {
    name: "Hardhat Local",
    rpcUrl: "http://127.0.0.1:8545",
    explorer: null,
  },
  11155111: {
    name: "Sepolia",
    rpcUrl: "https://ethereum-sepolia-rpc.publicnode.com",
    explorer: "https://sepolia.etherscan.io",
  },
};

export const CHAIN_ID = Number(process.env.REACT_APP_CHAIN_ID || 31337);
if (!CHAINS[CHAIN_ID]) {
  throw new Error(`Unsupported REACT_APP_CHAIN_ID: ${CHAIN_ID}. Only test networks are supported.`);
}

const deployment = deployments[CHAIN_ID] || {};

export const CHAIN = {
  ...CHAINS[CHAIN_ID],
  id: CHAIN_ID,
  hexId: `0x${CHAIN_ID.toString(16)}`,
  rpcUrl: process.env.REACT_APP_RPC_URL || CHAINS[CHAIN_ID].rpcUrl,
};

export const ADDRESSES = {
  eventCreator: process.env.REACT_APP_EVENT_CREATOR || deployment.eventCreator,
  eventReader: process.env.REACT_APP_EVENT_READER || deployment.eventReader,
};

export const IS_DEPLOYED = Boolean(ADDRESSES.eventCreator && ADDRESSES.eventReader);
export const IS_LOCAL = CHAIN_ID === 31337;

export const explorerTx = (hash) => (CHAIN.explorer ? `${CHAIN.explorer}/tx/${hash}` : null);
export const explorerAddress = (address) => (CHAIN.explorer ? `${CHAIN.explorer}/address/${address}` : null);
