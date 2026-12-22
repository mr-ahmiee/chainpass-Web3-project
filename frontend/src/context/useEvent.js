import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { errorMessage } from "../lib/chain";
import { useChainPass } from "./ChainPass";

// The event named in the page address
export function useEvent() {
  const { id } = useParams();
  const { events } = useChainPass();
  return (events || []).find((event) => String(event.id) === id);
}

// Runs load() again whenever event data refreshes, keeping the last good data on error
export function useLive(load, key) {
  const { version } = useChainPass();
  const [reloads, setReloads] = useState(0);
  const [state, setState] = useState({ data: null, error: null });
  useEffect(() => {
    let active = true;
    load()
      .then((data) => active && setState({ data, error: null }))
      .catch((error) => active && setState((old) => ({ ...old, error: errorMessage(error) })));
    return () => {
      active = false;
    };
    // load is recreated on every render; key says when it really changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, version, reloads]);
  return { ...state, reload: () => setReloads((n) => n + 1) };
}
