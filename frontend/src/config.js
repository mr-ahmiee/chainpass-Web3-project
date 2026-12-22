import deployments from "./contracts/deployments.json";

// Public settings only. Everything here ends up in the browser.
const CHAINS = {
  31337: { name: "Hardhat Local", rpcUrl: "http://127.0.0.1:8545", explorer: null },
  11155111: { name: "Sepolia", rpcUrl: "https://ethereum-sepolia-rpc.publicnode.com", explorer: "https://sepolia.etherscan.io" },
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
  tickets: process.env.REACT_APP_TICKETS || deployment.tickets,
  token: process.env.REACT_APP_TOKEN || deployment.token,
  // Pays organizers who have no wallet. Null on older deployments.
  platform: process.env.REACT_APP_PLATFORM || deployment.platform || null,
};

// Finished test events. They stay on the blockchain, but the website's lists leave them out.
const HIDDEN_EVENTS = new Set(deployment.hiddenEvents || []);
export const isHidden = (eventId) => HIDDEN_EVENTS.has(eventId);

export const TOKEN = { symbol: "mUSDT", decimals: 6 };

export const IS_DEPLOYED = Boolean(ADDRESSES.tickets && ADDRESSES.token);

/** Opens this page inside the MetaMask app, which is how phones connect */
export const metamaskAppLink = () => `https://link.metamask.io/dapp/${window.location.host}${window.location.pathname}`;

export const explorerTx = (hash) => (CHAIN.explorer ? `${CHAIN.explorer}/tx/${hash}` : null);
export const explorerAddress = (address) => (CHAIN.explorer ? `${CHAIN.explorer}/address/${address}` : null);
