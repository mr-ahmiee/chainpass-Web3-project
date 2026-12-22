import { Button } from "@chakra-ui/react";
import { Link } from "react-router-dom";
import ResaleList from "../components/ResaleList";
import { EmptyState, Loading, Notice, Page, Ready } from "../components/ui";
import { useChainPass } from "../context/ChainPass";
import { useTickets } from "../context/useTickets";
import { STAGE, TICKET } from "../lib/chain";

function Listings() {
  const { events } = useChainPass();
  const open = events.filter((e) => e.stage === STAGE.ACTIVE && e.canBeResold && e.sold > 0);
  const { tickets, error } = useTickets(open.map((e) => e.address));
  if (error && !tickets) return <Notice status="error">{error}</Notice>;
  if (!tickets) return <Loading />;
  const listed = tickets.filter((t) => t.status === TICKET.FOR_SALE && open.some((e) => e.address === t.event));
  if (!listed.length) {
    return (
      <EmptyState title="No tickets on resale" action={<Button as={Link} to="/events">Browse events</Button>}>
        Tickets that owners list for resale appear here.
      </EmptyState>
    );
  }
  return <ResaleList tickets={listed} events={events} showEvent />;
}

export default function Resale() {
  return (
    <Page title="Resale" intro="Ask to buy, wait for the seller to approve you, then pay. The ticket and the payment change hands together.">
      <Ready><Listings /></Ready>
    </Page>
  );
}
