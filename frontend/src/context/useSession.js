import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../lib/api";

const POLL_MS = 5000;

// Data that needs a sign-in on the ChainPass server. status: loading, out, ready or error
export function useSession(path) {
  const [state, setState] = useState({ status: "loading", data: null, error: null });
  const latest = useRef(0);
  const pending = useRef(false);

  const reload = useCallback(async () => {
    const request = ++latest.current;
    pending.current = true;
    const finish = (next) => {
      if (request !== latest.current) return;
      pending.current = false;
      setState(next);
    };
    try {
      const data = await api.get(path);
      finish({ status: "ready", data, error: null });
    } catch (error) {
      if (error.status === 401 || error.status === 403) finish({ status: "out", data: null, error: null });
      else finish((old) => ({ ...old, status: old.data ? "ready" : "error", error: error.message }));
    }
  }, [path]);

  useEffect(() => {
    const requests = latest;
    reload();
    // On a slow connection, wait for the answer instead of asking again
    const timer = setInterval(() => document.visibilityState === "visible" && !pending.current && reload(), POLL_MS);
    return () => {
      clearInterval(timer);
      // Drops any answer still on its way
      requests.current++;
    };
  }, [reload]);

  return { ...state, reload };
}
