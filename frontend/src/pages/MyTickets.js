import { useState } from "react";
import { Box, Button, Flex, Heading, HStack, Link, SimpleGrid, Stack, Text } from "@chakra-ui/react";
import { ethers } from "ethers";
import { Link as RouterLink } from "react-router-dom";
import { QrDialog, ReportDialog, SellDialog } from "../components/TicketDialogs";
import { Card, Confirm, EmptyState, EventArt, Loading, Notice, Page, Pill, Price, Ready } from "../components/ui";
import { ADDRESSES, CHAIN } from "../config";
import { useChainPass } from "../context/ChainPass";
import { useListings } from "../context/useListings";
import { useTickets } from "../context/useTickets";
import { STATE, clock, formatDate, sameAddress, ticketNumber, ticketsContract } from "../lib/chain";
import { formatUsdt } from "../lib/money";

const REFUND_BATCH = 40;

function ticketStatus(event, listing) {
  if (event.state === STATE.CANCELLED) return ["Refund ready", "red"];
  if (event.state !== STATE.ACTIVE || clock() >= event.endsAt) return ["Event ended", "gray"];
  return listing ? ["On resale", "orange"] : ["Valid", "green"];
}

const canReport = (event) =>
  (event.state === STATE.ACTIVE && clock() >= event.startsAt) ||
  (event.state === STATE.COMPLETED && clock() < event.completedAt + event.disputeWindow);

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

function TicketCard({ ticket, event, listing, listingsKnown, open }) {
  const [label, colorScheme] = ticketStatus(event, listing);
  const number = ticketNumber(ticket.id);
  return (
    <Flex as="article" data-ticket={ticket.id} bg="white" border="1px solid" borderColor="navy.100" borderRadius="16px" overflow="hidden" direction="column">
      <EventArt event={event} h="96px" />
      <Stack p={5} spacing={3} flex="1" borderTop="2px dashed" borderColor="navy.100">
        <HStack justify="space-between">
          <Text fontWeight={800}>Ticket #{number}</Text>
          <Pill colorScheme={colorScheme}>{label}</Pill>
        </HStack>
        <Box>
          <Heading as="h2" size="md" overflowWrap="anywhere"><Link as={RouterLink} to={`/events/${event.id}`}>{event.name}</Link></Heading>
          <Text fontSize="sm" color="navy.500" mt={1}>{formatDate(event.startsAt)}</Text>
          <Text fontSize="sm" color="navy.500">{event.venue}</Text>
        </Box>
        {listing && <Text fontSize="sm">Listed for <Price inline value={listing.price} /> until {formatDate(listing.expiry)}</Text>}
        <HStack mt="auto" pt={2} flexWrap="wrap">
          {event.checkInOpen && clock() < event.endsAt && <Button onClick={() => open("qr")}>Show entry QR</Button>}
          {event.resaleOpen && !listing && listingsKnown && <Button variant="outline" onClick={() => open("sell")}>Resell</Button>}
          {event.resaleOpen && listing && <Button variant="outline" onClick={() => open("remove")}>Remove from resale</Button>}
          {canReport(event) && <Button variant="ghost" onClick={() => open("report")}>Report a problem</Button>}
          {CHAIN.explorer && (
            <Link href={`${CHAIN.explorer}/nft/${ADDRESSES.tickets}/${ticket.id}`} isExternal fontSize="sm" color="brand.600">View on Etherscan</Link>
          )}
        </HStack>
        {event.state === STATE.ACTIVE && !event.checkInOpen && (
          <Text fontSize="xs" color="navy.500">Your entry QR appears here when check-in opens, {formatDate(event.checkInAt)}.</Text>
        )}
        {event.state < STATE.CANCELLED && <Text fontSize="xs" color="navy.500">Refund if cancelled: {formatUsdt(ticket.refundValue)}</Text>}
      </Stack>
    </Flex>
  );
}

function Tickets() {
  const { account, events, transact } = useChainPass();
  const { tickets, error } = useTickets(events.filter((e) => e.sold > 0).map((e) => e.id));
  const { listings, error: listingError, reload } = useListings();
  const [dialog, setDialog] = useState(null);
  if (error && !tickets) return <Notice status="error">{error}</Notice>;
  if (!tickets) return <Loading />;

  const find = (id) => events.find((e) => e.id === id);
  const listingOf = (t) => (listings || []).find((l) => l.ticketId === t.id);
  const ended = (t) => find(t.eventId).state !== STATE.ACTIVE;
  const mine = tickets
    .filter((t) => sameAddress(t.owner, account) && find(t.eventId))
    .sort((a, b) => ended(a) - ended(b) || find(a.eventId).startsAt - find(b.eventId).startsAt || a.id - b.id);
  const selected = dialog && mine.find((t) => t.id === dialog.id);
  const close = () => setDialog(null);
  const props = selected && { ticket: selected, event: find(selected.eventId), onClose: close };

  return (
    <>
      <Refunds tickets={mine} find={find} />
      {listingError && <Box mb={6}><Notice status="warning">Resale listings could not be loaded. {listingError}</Notice></Box>}
      {mine.length ? (
        <SimpleGrid columns={{ base: 1, md: 2, lg: 3 }} spacing={6}>
          {mine.map((t) => (
            <TicketCard key={t.id} ticket={t} event={find(t.eventId)} listing={listingOf(t)} listingsKnown={Boolean(listings) && !listingError}
              open={(type) => setDialog({ type, id: t.id })} />
          ))}
        </SimpleGrid>
      ) : (
        <EmptyState title="No tickets yet" action={<Button as={RouterLink} to="/events">Browse events</Button>}>
          Tickets you buy with this wallet appear here.
        </EmptyState>
      )}
      {selected && dialog.type === "qr" && <QrDialog {...props} />}
      {selected && dialog.type === "sell" && <SellDialog {...props} onListed={reload} />}
      {selected && dialog.type === "report" && <ReportDialog {...props} />}
      {selected && dialog.type === "remove" && (
        <Confirm title="Remove from resale?" confirm="Remove" onClose={close}
          onConfirm={async () => {
            await transact(`Remove ticket #${ticketNumber(selected.id)} from resale`, (signer) => ticketsContract(signer).cancelListings(selected.id));
            reload();
          }}>
          This is a transaction with a small network fee. It makes the signed listing useless, even to someone who saved a copy.
        </Confirm>
      )}
    </>
  );
}

export default function MyTickets() {
  return (
    <Page title="My tickets" intro="Tickets, resale listings and refunds for the connected wallet.">
      <Ready wallet purpose="Your tickets live in your wallet. Connect it to see them."><Tickets /></Ready>
    </Page>
  );
}
