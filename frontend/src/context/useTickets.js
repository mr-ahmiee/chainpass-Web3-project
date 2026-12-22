import { loadTickets } from "../lib/chain";
import { useLive } from "./useEvent";

// Tickets of the given events, reloaded whenever event data refreshes
export function useTickets(eventIds) {
  const { data, error } = useLive(async () => (await Promise.all(eventIds.map(loadTickets))).flat(), eventIds.join(","));
  return { tickets: data, error };
}
