import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { ethers } from "ethers";
import { Link, useToast } from "@chakra-ui/react";
import { CHAIN, CHAIN_ID, IS_DEPLOYED, TOKEN, explorerTx } from "../config";
import { api } from "../lib/api";
import { connectApp, disconnectApp, loadApp, onPhone, reopenApp, restoreApp, usesApp, wallet, wasConnectedToApp } from "../lib/wallet";
import { errorMessage, isUserRejection, loadEvents, readProvider, tokenContract } from "../lib/chain";

const Context = createContext(null);
export const useChainPass = () => useContext(Context);

// Often enough for three phones to follow each other
const REFRESH_MS = 8000;

// The public endpoint can be a block behind the wallet. The transaction is already
// confirmed here, so a failure to catch up must not look like a failed transaction.
async function waitForBlock(blockNumber) {
  for (let i = 0; i < 20; i++) {
    const latest = await readProvider.getBlockNumber().catch(() => 0);
    if (latest >= blockNumber) return;
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
}

export function ChainPassProvider({ children }) {
  const toast = useToast();
  const [account, setAccount] = useState(null);
  const [walletChainId, setWalletChainId] = useState(null);
  const [connecting, setConnecting] = useState(false);
  const [events, setEvents] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [version, setVersion] = useState(0);
  const [serverDown, setServerDown] = useState(false);
  const [rate, setRate] = useState(null);
  const [balance, setBalance] = useState(null);
  const [walletHelp, setWalletHelp] = useState(false);
  // Some wallet apps add themselves to the page a moment after it loads
  const [walletFound, setWalletFound] = useState(Boolean(wallet()));
  const [viaApp, setViaApp] = useState(false);
  const asking = useRef(false);
  const latestLoad = useRef(0);

  // --- Wallet -------------------------------------------------------------

  useEffect(() => {
    if (walletFound) return undefined;
    const onFound = () => setWalletFound(Boolean(wallet()));
    window.addEventListener("ethereum#initialized", onFound, { once: true });
    if (wasConnectedToApp()) restoreApp().then(() => { setViaApp(true); onFound(); }, () => {});
    return () => window.removeEventListener("ethereum#initialized", onFound);
  }, [walletFound]);

  useEffect(() => {
    const connected = wallet();
    if (!walletFound || !connected) return undefined;
    const onAccounts = ([next]) => setAccount(next ? ethers.utils.getAddress(next) : null);
    const onChain = (id) => setWalletChainId(Number(id));
    // Restores a connection the user already approved, without a popup
    connected.request({ method: "eth_accounts" }).then(onAccounts).catch(() => {});
    connected.request({ method: "eth_chainId" }).then(onChain).catch(() => {});
    connected.on?.("accountsChanged", onAccounts);
    connected.on?.("chainChanged", onChain);
    return () => {
      connected.removeListener?.("accountsChanged", onAccounts);
      connected.removeListener?.("chainChanged", onChain);
    };
  }, [walletFound]);

  const switchNetwork = useCallback(async () => {
    try {
      await wallet().request({ method: "wallet_switchEthereumChain", params: [{ chainId: CHAIN.hexId }] });
    } catch (error) {
      const unknownChain = error.code === 4902 || error.data?.originalError?.code === 4902;
      if (!unknownChain) throw error;
      await wallet().request({
        method: "wallet_addEthereumChain",
        params: [
          {
            chainId: CHAIN.hexId,
            chainName: CHAIN.name,
            rpcUrls: [CHAIN.rpcUrl],
            nativeCurrency: { name: CHAIN.testnet ? "Test Ether" : "Ether", symbol: "ETH", decimals: 18 },
            blockExplorerUrls: CHAIN.explorer ? [CHAIN.explorer] : undefined,
          },
        ],
      });
    }
    const id = Number(await wallet().request({ method: "eth_chainId" }));
    setWalletChainId(id);
    if (id !== CHAIN_ID) throw new Error(`Please switch your wallet to ${CHAIN.name}.`);
  }, []);

  const showError = useCallback(
    (title, error) =>
      toast({
        title,
        description: errorMessage(error),
        status: isUserRejection(error) ? "info" : "error",
        duration: 9000,
        isClosable: true,
      }),
    [toast]
  );

  const connect = useCallback(
    async ({ chooseAccount = false, withApp = false } = {}) => {
      if (!wallet() && !withApp) {
        setWalletHelp(true);
        // Ready by the time the button is pressed, because phones only open another app right after a tap
        if (onPhone()) loadApp().catch(() => {});
        return;
      }
      // A second request while MetaMask still shows the first one is refused by MetaMask
      if (asking.current) return;
      asking.current = true;
      setConnecting(true);
      try {
        if (withApp || usesApp()) {
          const [selected] = await connectApp({ again: chooseAccount });
          setViaApp(true);
          setWalletFound(true);
          setWalletHelp(false);
          setAccount(ethers.utils.getAddress(selected));
          await switchNetwork();
          return;
        }
        if (chooseAccount) {
          await wallet().request({ method: "wallet_requestPermissions", params: [{ eth_accounts: {} }] });
        }
        // Asks only when needed. A new request fails while an older one is still open in MetaMask.
        const known = chooseAccount ? [] : await wallet().request({ method: "eth_accounts" }).catch(() => []);
        const [selected] = known.length ? known : await wallet().request({ method: "eth_requestAccounts" });
        setAccount(ethers.utils.getAddress(selected));
        await switchNetwork();
      } catch (error) {
        showError("Wallet not connected", error);
      } finally {
        asking.current = false;
        setConnecting(false);
      }
    },
    [showError, switchNetwork]
  );

  const disconnect = useCallback(async () => {
    await disconnectApp();
    setViaApp(false);
    setWalletFound(Boolean(wallet()));
    setAccount(null);
  }, []);

  const getSigner = useCallback(async () => {
    if (!wallet()) throw new Error("No wallet found. Install MetaMask in this browser.");
    if (!account) throw new Error("Connect your wallet first.");
    const id = Number(await wallet().request({ method: "eth_chainId" }));
    if (id !== CHAIN_ID) await switchNetwork();
    const signer = new ethers.providers.Web3Provider(wallet(), "any").getSigner(account);
    // Suggests a small tip. Wallets often propose far more than these networks need. The user can still change it.
    const send = signer.sendTransaction.bind(signer);
    signer.sendTransaction = async (tx) => {
      const { baseFeePerGas } = await readProvider.getBlock("latest").catch(() => ({}));
      const maxPriorityFeePerGas = ethers.utils.parseUnits(CHAIN.tipGwei, 9);
      return send(baseFeePerGas ? { ...tx, maxPriorityFeePerGas, maxFeePerGas: baseFeePerGas.mul(2).add(maxPriorityFeePerGas) } : tx);
    };
    return signer;
  }, [account, switchNetwork]);

  // --- Events -------------------------------------------------------------

  const refresh = useCallback(async () => {
    if (!IS_DEPLOYED) return;
    const load = ++latestLoad.current;
    try {
      const [next, funds] = await Promise.all([loadEvents(), account ? tokenContract().balanceOf(account) : null]);
      if (load !== latestLoad.current) return;
      setEvents(next.events);
      setServerDown(next.serverDown);
      setBalance(funds);
      setLoadError(null);
      setVersion((v) => v + 1);
    } catch (error) {
      if (load === latestLoad.current) setLoadError(errorMessage(error));
    }
  }, [account]);

  useEffect(() => {
    refresh();
    const timer = setInterval(() => document.visibilityState === "visible" && refresh(), REFRESH_MS);
    return () => clearInterval(timer);
  }, [refresh]);

  // The PKR rate is only a guide, so a failure just hides it
  useEffect(() => {
    if (!TOKEN.inDollars) return undefined;
    const load = () => api.get("/rate").then(({ pkr }) => setRate(pkr), () => {});
    load();
    const timer = setInterval(load, 5 * 60 * 1000);
    return () => clearInterval(timer);
  }, []);

  // --- Transactions -------------------------------------------------------

  // Reports success only after the transaction is confirmed. Returns the receipt, or null on failure.
  // start() sends the transaction and returns { hash, wait }.
  const follow = useCallback(
    async (label, description, start, { onError } = {}) => {
      const id = toast({ title: label, description, status: "loading", duration: null });
      const link = (hash) =>
        explorerTx(hash) && (
          <Link href={explorerTx(hash)} isExternal textDecoration="underline">
            View on {CHAIN.explorerName}
          </Link>
        );
      let hash = null;
      try {
        const tx = await start();
        hash = tx.hash;
        toast.update(id, {
          title: `${label}: waiting for confirmation`,
          description: link(tx.hash) || "The blockchain is processing it.",
          status: "loading",
          duration: null,
        });
        const receipt = await tx.wait();
        await waitForBlock(receipt.blockNumber);
        await refresh();
        toast.update(id, {
          title: `${label}: confirmed`,
          description: link(receipt.transactionHash),
          status: "success",
          duration: 7000,
          isClosable: true,
        });
        return receipt;
      } catch (error) {
        toast.close(id);
        showError(`${label}: not completed`, error);
        await onError?.(error, hash);
        refresh();
        return null;
      }
    },
    [refresh, showError, toast]
  );
  /** A transaction from the connected wallet */
  const transact = useCallback((label, send, options) => follow(label, usesApp() ? "Confirm in the MetaMask app, then come back to this page." : "Confirm in your wallet.", async () => send(await getSigner()), options), [follow, getSigner]);
  /** An admin action. The ChainPass server sends the transaction and answers with its hash. */
  const transactOnServer = useCallback(
    (label, path, body) =>
      follow(label, "Sending from the ChainPass server wallet.", async () => {
        const { hash } = await api.post(path, body);
        const wait = async () => {
          const receipt = await readProvider.waitForTransaction(hash, 1, 180000);
          if (receipt.status !== 1) throw new Error("The contract refused this transaction.");
          return receipt;
        };
        return { hash, wait };
      }),
    [follow]
  );

  const value = useMemo(
    () => ({
      account,
      connecting,
      connect,
      // Only for the MetaMask app. In other cases the wallet itself manages the connection.
      disconnect: viaApp ? disconnect : null,
      reopenApp,
      switchNetwork: () => switchNetwork().catch((error) => showError("Network not changed", error)),
      wrongNetwork: Boolean(account) && walletChainId !== null && walletChainId !== CHAIN_ID,
      getSigner,
      transact,
      transactOnServer,
      walletHelp,
      closeWalletHelp: () => setWalletHelp(false),
      showError,
      events,
      loadError,
      serverDown,
      rate,
      balance,
      refresh,
      version,
    }),
    [account, connecting, connect, disconnect, viaApp, switchNetwork, walletChainId, getSigner, transact, transactOnServer, walletHelp, showError, events, loadError, serverDown, rate, balance, refresh, version]
  );

  return <Context.Provider value={value}>{children}</Context.Provider>;
}
