import { useState } from "react";
import { Box, Button, Flex, Heading, HStack, Link, SimpleGrid, Stack, Text } from "@chakra-ui/react";
import { ethers } from "ethers";
import { Link as RouterLink } from "react-router-dom";
import { TicketArt } from "../components/Art";
import TicketActions, { ticketStatus } from "../components/TicketActions";
import { Card, EmptyState, Loading, Notice, Page, Pill, Price, Ready, TierPill } from "../components/ui";
import { useChainPass } from "../context/ChainPass";
import { useListings } from "../context/useListings";
import { useTickets } from "../context/useTickets";
import { STATE, clock, formatDate, sameAddress, ticketNumber, ticketsContract } from "../lib/chain";
import { formatUsdt } from "../lib/money";

const REFUND_BATCH = 40;

function Refunds({ tickets, find }) {
  const { transact } = useChainPass();
  const [busy, setBusy] = useState(false);
  const due = tickets.filter((t) => find(t.eventId).state === STATE.CANCELLED);
  if (!due.length) return null;
  const batch = due.slice(0, REFUND_BATCH);
  const total = batch.reduce((sum, t) => sum.add(t.refundValue), ethers.constants.Zero);
  const collect = async () => {
    setBusy(true);
    await transact(`Refund ${formatUsdt(total)}`, (signer) => ticketsContract(signer).refundTickets(batch.map((t) => t.id)));
    setBusy(false);
  };
  return (
    <Card mb={8} borderColor="brand.300" bg="brand.50">
      <Flex justify="space-between" align={{ sm: "center" }} direction={{ base: "column", sm: "row" }} gap={4}>
        <Box>
          <Heading as="h2" size="md">Refund ready</Heading>
          <Text mt={1}><Price inline value={total} /> for {batch.length === 1 ? "1 ticket" : `${batch.length} tickets`} to cancelled events. The tickets are given up in return.</Text>
        </Box>
        <Button onClick={collect} isLoading={busy} flexShrink={0}>Collect refund</Button>
      </Flex>
    </Card>
  );
}

function TicketCard({ ticket, event, listing, listingsKnown, reload }) {
  const [label, colorScheme] = ticketStatus(event, listing);
  const page = `/tickets/${ticket.id}`;
  const entry = event.state === STATE.ACTIVE && clock() < event.endsAt;
  return (
    <Flex as="article" data-ticket={ticket.id} bg="white" border="1px solid" borderColor="navy.100" borderRadius="20px" overflow="hidden" direction="column"
      transition="box-shadow .2s" _hover={{ boxShadow: "lg" }}>
      <Link as={RouterLink} to={page} p={3} pb={0}><TicketArt ticketId={ticket.id} event={event} tier={ticket.tier} /></Link>
      <Stack p={5} spacing={3} flex="1">
        <HStack justify="space-between"><TierPill tier={ticket.tier} /><Pill colorScheme={colorScheme}>{label}</Pill></HStack>
        <Box>
          <Heading as="h2" size="md" overflowWrap="anywhere"><Link as={RouterLink} to={page}>{event.name}</Link></Heading>
          <Text fontSize="sm" color="navy.500" mt={1}>{formatDate(event.startsAt)}</Text>
          <Text fontSize="sm" color="navy.500">{event.place}</Text>
          <Text fontSize="sm" color="navy.500">Ticket #{ticketNumber(ticket.id)}, token ID {ticket.id}</Text>
        </Box>
        {listing && <Text fontSize="sm">Listed for <Price inline value={listing.price} /> until {formatDate(listing.expiry)}</Text>}
        <HStack mt="auto" pt={2} flexWrap="wrap">
          <Button as={RouterLink} to={page} variant={entry ? "solid" : "outline"}>{entry ? "View QR" : "View ticket"}</Button>
          <TicketActions {...{ ticket, event, listing, listingsKnown, reload }} />
        </HStack>
        {event.state === STATE.ACTIVE && !event.checkInOpen && <Text fontSize="xs" color="navy.500">The entry QR opens with check-in, {formatDate(event.checkInAt)}.</Text>}
        {event.state < STATE.CANCELLED && <Text fontSize="xs" color="navy.500">Refund if cancelled: {formatUsdt(ticket.refundValue)}</Text>}
      </Stack>
    </Flex>
  );
}

function Tickets() {
  const { account, events } = useChainPass();
  const { tickets, error } = useTickets(events.filter((e) => e.sold > 0).map((e) => e.id));
  const { listings, error: listingError, reload } = useListings();
  if (error && !tickets) return <Notice status="error">{error}</Notice>;
  if (!tickets) return <Loading />;

  const find = (id) => events.find((e) => e.id === id);
  const listingOf = (t) => (listings || []).find((l) => l.ticketId === t.id);
  const ended = (t) => find(t.eventId).state !== STATE.ACTIVE;
  const mine = tickets
    .filter((t) => sameAddress(t.owner, account) && find(t.eventId))
    .sort((a, b) => ended(a) - ended(b) || find(a.eventId).startsAt - find(b.eventId).startsAt || a.id - b.id);
  return (
    <>
      <Refunds tickets={mine} find={find} />
      {listingError && <Box mb={6}><Notice status="warning">Resale listings could not be loaded. {listingError}</Notice></Box>}
      {mine.length ? (
        <SimpleGrid columns={{ base: 1, md: 2, lg: 3 }} spacing={6}>
          {mine.map((t) => (
            <TicketCard key={t.id} ticket={t} event={find(t.eventId)} listing={listingOf(t)} listingsKnown={Boolean(listings) && !listingError} reload={reload} />
          ))}
        </SimpleGrid>
      ) : (
        <EmptyState title="No tickets yet" action={<Button as={RouterLink} to="/events">Browse events</Button>}>
          Tickets you buy with this wallet appear here.
        </EmptyState>
      )}
    </>
  );
}

export default function MyTickets() {
  return (
    <Page band="tickets" title="My tickets" intro="Tickets, resale listings and refunds for the connected wallet.">
      <Ready wallet purpose="Your tickets live in your wallet. Connect it to see them."><Tickets /></Ready>
    </Page>
  );
}
