import { useState } from "react";
import { Button } from "@chakra-ui/react";
import { useChainPass } from "../context/ChainPass";
import { useSession } from "../context/useSession";
import { api } from "../lib/api";
import { sameAddress, shortAddress } from "../lib/chain";
import { EmptyState, Loading, Notice } from "./ui";

/** Shows children(session) once a wallet with a ChainPass role has signed in */
export default function AdminOnly({ children }) {
  const { account, connect, connecting, getSigner, showError } = useChainPass();
  const session = useSession("/admin");
  const [busy, setBusy] = useState(false);

  const signIn = async () => {
    setBusy(true);
    try {
      const { nonce, message } = await api.post("/admin/challenge", { address: account });
      await api.post("/admin/login", { nonce, signature: await (await getSigner()).signMessage(message) });
      await session.reload();
    } catch (error) {
      showError("Not signed in", error);
    }
    setBusy(false);
  };

  if (session.status === "loading") return <Loading label="Loading" />;
  if (session.status === "error") return <Notice status="error">{session.error}</Notice>;
  if (session.status === "ready" && sameAddress(session.data.address, account)) return children(session);
  return (
    <EmptyState title="Admin sign-in"
      action={account ? <Button onClick={signIn} isLoading={busy} loadingText="Sign in your wallet">Sign in as {shortAddress(account)}</Button>
        : <Button onClick={() => connect()} isLoading={connecting}>Connect wallet</Button>}>
      Use a wallet that has a ChainPass role in the contract. Signing in is a signature with no network fee.
    </EmptyState>
  );
}
