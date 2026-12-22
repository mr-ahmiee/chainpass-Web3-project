import { useMemo } from "react";
import { api } from "../lib/api";
import { useLive } from "./useEvent";
import { useChainPass } from "./ChainPass";
import { useTickets } from "./useTickets";

// Open resale listings with their event and current refund value
export function useListings(eventId) {
  const { events } = useChainPass();
  const { data, error, reload } = useLive(async () => (await api.get("/listings")).listings, "listings");
  const wanted = (data || []).filter((l) => !eventId || l.eventId === eventId);
  const ids = [...new Set(wanted.map((l) => l.eventId))].sort((a, b) => a - b);
  const { tickets, error: ticketError } = useTickets(ids);

  const listings = useMemo(() => {
    if (!data || !tickets || !events) return null;
    return data
      .filter((l) => !eventId || l.eventId === eventId)
      .map((l) => ({ ...l, event: events.find((e) => e.id === l.eventId), ticket: tickets.find((t) => t.id === l.ticketId) }))
      .filter((l) => l.event?.resaleOpen && l.ticket);
  }, [data, tickets, events, eventId]);

  return { listings, error: error || ticketError, reload };
}
