import { CHAIN } from "../config";

// Two kinds of wallet: one that adds itself to the page (the MetaMask extension, or MetaMask's own browser on a phone), and
// the MetaMask app on a phone while this page stays open in Chrome or Safari. The second uses MetaMask Connect.

const REMEMBER = "chainpass.metamask-app";
let app = null;
let loading = null;

export const wallet = () => window.ethereum || app?.provider || null;
export const usesApp = () => !window.ethereum && Boolean(app);
export const onPhone = () => /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform));

const remember = (on) => {
  try {
    if (on) localStorage.setItem(REMEMBER, "1");
    else localStorage.removeItem(REMEMBER);
  } catch (_) {
    // Private windows may refuse storage. The connection then lasts until the page is closed.
  }
};
export const wasConnectedToApp = () => {
  try {
    return !window.ethereum && localStorage.getItem(REMEMBER) === "1";
  } catch (_) {
    return false;
  }
};

/** Downloads MetaMask Connect when it is first needed, so other visitors never load it */
export function loadApp() {
  loading ||= import("@metamask/connect-evm")
    .then(({ createEVMClient }) => createEVMClient({
      dapp: { name: "ChainPass", url: window.location.origin, iconUrl: `${window.location.origin}/icon-512.png` },
      api: { supportedNetworks: { [CHAIN.hexId]: CHAIN.rpcUrl } },
      analytics: { enabled: false },
    }))
    .then((client) => ({ client, provider: client.getProvider() }))
    .catch((error) => {
      loading = null;
      throw error;
    });
  return loading;
}

/** Brings back a connection from an earlier visit, without opening the app */
export async function restoreApp() {
  app = await loadApp();
  return app.provider;
}

/** Opens the MetaMask app to ask for permission. The answer comes back to this page. */
export async function connectApp({ again = false } = {}) {
  const next = await loadApp();
  const { accounts } = await next.client.connect({ chainIds: [CHAIN.hexId], forceRequest: again });
  app = next;
  remember(true);
  return accounts;
}

/** Opens the app again for a request that is still waiting. The first connectApp() receives the answer. */
export async function reopenApp() {
  const { client } = await loadApp();
  // While one request is waiting, connect() only opens the app again and then reports that
  await client.connect({ chainIds: [CHAIN.hexId] }).catch(() => {});
}

export async function disconnectApp() {
  remember(false);
  const { client } = app || {};
  app = null;
  await client?.disconnect().catch(() => {});
}
