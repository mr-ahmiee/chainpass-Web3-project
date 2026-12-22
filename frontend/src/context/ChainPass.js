import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { ethers } from "ethers";
import { Link, useToast } from "@chakra-ui/react";
import { CHAIN, CHAIN_ID, IS_DEPLOYED, explorerTx } from "../config";
import { api } from "../lib/api";
import { errorMessage, isUserRejection, loadEvents, readProvider, tokenContract } from "../lib/chain";

const Context = createContext(null);
export const useChainPass = () => useContext(Context);

const REFRESH_MS = 15000;
const wallet = () => window.ethereum;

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
  const latestLoad = useRef(0);

  // --- Wallet -------------------------------------------------------------

  useEffect(() => {
    if (!wallet()) return undefined;
    const onAccounts = ([next]) => setAccount(next ? ethers.utils.getAddress(next) : null);
    const onChain = (id) => setWalletChainId(Number(id));
    // Restores a connection the user already approved, without a popup
    wallet().request({ method: "eth_accounts" }).then(onAccounts).catch(() => {});
    wallet().request({ method: "eth_chainId" }).then(onChain).catch(() => {});
    wallet().on?.("accountsChanged", onAccounts);
    wallet().on?.("chainChanged", onChain);
    return () => {
      wallet().removeListener?.("accountsChanged", onAccounts);
      wallet().removeListener?.("chainChanged", onChain);
    };
  }, []);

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
            nativeCurrency: { name: "Test Ether", symbol: "ETH", decimals: 18 },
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
    async ({ chooseAccount = false } = {}) => {
      if (!wallet()) {
        toast({
          title: "No wallet found",
          description: "Install MetaMask in this browser, then try again.",
          status: "warning",
          duration: 9000,
          isClosable: true,
        });
        return;
      }
      setConnecting(true);
      try {
        if (chooseAccount) {
          await wallet().request({ method: "wallet_requestPermissions", params: [{ eth_accounts: {} }] });
        }
        const [selected] = await wallet().request({ method: "eth_requestAccounts" });
        setAccount(ethers.utils.getAddress(selected));
        await switchNetwork();
      } catch (error) {
        showError("Wallet not connected", error);
      } finally {
        setConnecting(false);
      }
    },
    [showError, switchNetwork, toast]
  );

  const getSigner = useCallback(async () => {
    if (!wallet()) throw new Error("No wallet found. Install MetaMask in this browser.");
    if (!account) throw new Error("Connect your wallet first.");
    const id = Number(await wallet().request({ method: "eth_chainId" }));
    if (id !== CHAIN_ID) await switchNetwork();
    return new ethers.providers.Web3Provider(wallet(), "any").getSigner(account);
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
    const load = () => api.get("/rate").then(({ pkr }) => setRate(pkr), () => {});
    load();
    const timer = setInterval(load, 5 * 60 * 1000);
    return () => clearInterval(timer);
  }, []);

  // --- Transactions -------------------------------------------------------

  // Reports success only after the transaction is confirmed. Returns the receipt, or null on failure.
  const transact = useCallback(
    async (label, send, { onError } = {}) => {
      const id = toast({ title: label, description: "Confirm in your wallet.", status: "loading", duration: null });
      const link = (hash) =>
        explorerTx(hash) && (
          <Link href={explorerTx(hash)} isExternal textDecoration="underline">
            View on Etherscan
          </Link>
        );
      let hash = null;
      try {
        const tx = await send(await getSigner());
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
    [getSigner, refresh, showError, toast]
  );

  const value = useMemo(
    () => ({
      account,
      connecting,
      connect,
      switchNetwork: () => switchNetwork().catch((error) => showError("Network not changed", error)),
      wrongNetwork: Boolean(account) && walletChainId !== null && walletChainId !== CHAIN_ID,
      getSigner,
      transact,
      showError,
      events,
      loadError,
      serverDown,
      rate,
      balance,
      refresh,
      version,
    }),
    [account, connecting, connect, switchNetwork, walletChainId, getSigner, transact, showError, events, loadError, serverDown, rate, balance, refresh, version]
  );

  return <Context.Provider value={value}>{children}</Context.Provider>;
}
