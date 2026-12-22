import { loadTickets } from "../lib/chain";
import { useLive } from "./useEvent";

// Tickets of the given events, reloaded whenever event data refreshes
export function useTickets(addresses) {
  const { data, error } = useLive(async () => (await Promise.all(addresses.map(loadTickets))).flat(), addresses.join(","));
  return { tickets: data, error };
}
