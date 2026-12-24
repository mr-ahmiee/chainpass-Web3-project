import { Box, Button } from "@chakra-ui/react";
import { Link } from "react-router-dom";
import ResaleList from "../components/ResaleList";
import { EmptyState, Loading, Notice, Page, RateNote, Ready } from "../components/ui";
import { useListings } from "../context/useListings";

function Listings() {
  const { listings, error, reload } = useListings();
  if (error && !listings) return <Notice status="error">{error}</Notice>;
  if (!listings) return <Loading />;
  if (!listings.length) {
    return (
      <EmptyState title="No tickets on resale" action={<Button as={Link} to="/events">Browse events</Button>}>
        Tickets that owners list for resale appear here.
      </EmptyState>
    );
  }
  return <><ResaleList listings={listings} showEvent onBought={reload} /><Box mt={6}><RateNote /></Box></>;
}

export default function Resale() {
  return (
    <Page band="resale" title="Resale" intro="Pay once and the ticket moves to your wallet in the same transaction.">
      <Ready><Listings /></Ready>
    </Page>
  );
}
