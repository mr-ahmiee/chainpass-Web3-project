import { useState } from "react";
import { Box, Button, Code, Grid, Heading, HStack, Link, Stack, Text, useClipboard } from "@chakra-ui/react";
import { Link as RouterLink, useParams } from "react-router-dom";
import { TicketArt } from "../components/Art";
import EntryQr from "../components/EntryQr";
import TicketActions, { ticketStatus } from "../components/TicketActions";
import { Address, Card, EmptyState, Loading, Notice, Pill, Price, Ready, Row, TierPill, TxLink, useTitle } from "../components/ui";
import { ADDRESSES, CHAIN } from "../config";
import { useChainPass } from "../context/ChainPass";
import { useLive } from "../context/useEvent";
import { wallet } from "../lib/wallet";
import { useListings } from "../context/useListings";
import { api } from "../lib/api";
import { useTickets } from "../context/useTickets";
import { STATE, TIERS, errorMessage, eventIdOf, formatDate, sameAddress, ticketNumber } from "../lib/chain";
import { formatUsdt } from "../lib/money";

const Copyable = ({ value }) => {
  const { onCopy, hasCopied } = useClipboard(value);
  return (
    <HStack justify="flex-end" flexWrap="wrap">
      <Code bg="navy.50" fontSize="xs" wordBreak="break-all" textAlign="left">{value}</Code>
      <Button size="xs" variant="outline" onClick={onCopy}>{hasCopied ? "Copied" : "Copy"}</Button>
    </HStack>
  );
};

function InWallet({ ticket }) {
  const { getSigner } = useChainPass();
  const [message, setMessage] = useState(null);
  const add = async () => {
    setMessage(null);
    try {
      await getSigner(); // switches to the right network first
      const added = await wallet().request({ method: "wallet_watchAsset", params: { type: "ERC721", options: { address: ADDRESSES.tickets, tokenId: String(ticket.id) } } });
      setMessage(added === false ? ["warning", "The wallet did not add it. You can import it by hand with the details below."]
        : ["info", "Your wallet accepted the request. The picture can take a while to appear there."]);
    } catch (error) {
      setMessage(["warning", `${errorMessage(error)} You can still import it by hand with the details below.`]);
    }
  };
  return (
    <Card>
      <Heading as="h2" size="md" mb={2}>See it in MetaMask</Heading>
      <Text color="navy.500" mb={4}>
        The NFT is already in your wallet's account. MetaMask does not look for NFTs by itself on every network, so you may need to import it once with these two values.
      </Text>
      <Button variant="outline" onClick={add} mb={3}>Add to wallet</Button>
      {message && <Box mb={3}><Notice status={message[0]}>{message[1]}</Notice></Box>}
      <Box as="dl">
        <Row label="Contract"><Copyable value={ADDRESSES.tickets} /></Row>
        <Row label="Token ID"><Copyable value={String(ticket.id)} /></Row>
        <Row label="Network">{CHAIN.name}</Row>
      </Box>
    </Card>
  );
}

/** Every owner this ticket has had, with the transaction that proves it */
function History({ history, error }) {
  if (!history) return error ? <Text color="navy.500">{error}</Text> : <Text color="navy.500">Loading the history.</Text>;
  return (
    <Stack as="ol" listStyleType="none" spacing={0}>
      {history.trades.map((t, i) => (
        <HStack as="li" key={`${t.txHash}-${i}`} align="flex-start" spacing={4} pb={i === history.trades.length - 1 ? 0 : 5} position="relative">
          <Box mt={1.5} w="12px" h="12px" borderRadius="full" bg={t.seller ? "orange.400" : "brand.500"} flexShrink={0} />
          {i < history.trades.length - 1 && <Box position="absolute" left="5px" top="20px" bottom="-4px" w="2px" bg="navy.100" />}
          <Box>
            <Text fontWeight={700}>{t.seller ? "Resold" : "Created and sold"} for {formatUsdt(t.price)}</Text>
            <Text fontSize="sm" color="navy.500">{t.seller && <><Address value={t.seller} /> to </>}<Address value={t.buyer} />, {formatDate(t.at)}</Text>
            <TxLink hash={t.txHash}>View transaction</TxLink>
          </Box>
        </HStack>
      ))}
      {!history.complete && <Text fontSize="sm" color="orange.700">The blockchain could not be read just now, so recent changes may be missing.</Text>}
    </Stack>
  );
}

function Detail({ ticketId }) {
  const { account, events, connect, connecting } = useChainPass();
  const event = events.find((e) => e.id === eventIdOf(ticketId));
  useTitle(event && `Ticket #${ticketNumber(ticketId)}, ${event.name}`);
  const { tickets, error } = useTickets(event ? [event.id] : []);
  const { listings, error: listingError, reload } = useListings(event?.id);
  const { data: history, error: historyError } = useLive(() => api.get(`/tickets/${ticketId}/history`), ticketId);
  const missing = (
    <EmptyState title="Ticket not found" action={<Button as={RouterLink} to="/tickets">My tickets</Button>}>This ticket does not exist, or it was refunded.</EmptyState>
  );
  if (!event) return missing;
  if (!tickets) return error ? <Notice status="error">{error}</Notice> : <Loading />;
  const ticket = tickets.find((t) => t.id === ticketId);
  if (!ticket?.owner) return missing;

  const mine = sameAddress(ticket.owner, account);
  const listing = (listings || []).find((l) => l.ticketId === ticketId);
  const [label, colorScheme] = ticketStatus(event, listing);
  const enterNow = mine && event.checkInOpen && event.onSale;

  return (
    <Grid templateColumns={{ base: "minmax(0,1fr)", lg: "minmax(0,1.1fr) minmax(0,1fr)" }} gap={{ base: 6, lg: 10 }} alignItems="start" data-ticket={ticketId}>
      {/* At the door the QR matters most, so on a phone it comes before the picture */}
      <Box order={{ base: enterNow ? 2 : 1, lg: 1 }} position={{ lg: "sticky" }} top="88px">
        <TicketArt ticketId={ticketId} event={event} tier={ticket.tier} large borderRadius="22px" boxShadow="0 24px 60px -24px rgba(10,23,40,.55)" />
      </Box>
      <Stack spacing={6} order={{ base: enterNow ? 1 : 2, lg: 2 }}>
        <Box>
          <HStack mb={3}><TierPill tier={ticket.tier} /><Pill colorScheme={colorScheme}>{label}</Pill></HStack>
          <Heading as="h1" size="xl" overflowWrap="anywhere">{event.name}</Heading>
          {event.artist && <Text fontSize="lg" fontWeight={700} color="brand.600" mt={1}>{event.artist}</Text>}
          <Text mt={2} color="navy.600">{formatDate(event.startsAt, { dateStyle: "full", timeStyle: "short" })}</Text>
          <Text color="navy.600" overflowWrap="anywhere">{event.place}</Text>
        </Box>
        {mine ? (
          <Card id="qr">
            <Heading as="h2" size="md" mb={4}>Entry QR</Heading>
            <EntryQr key={ticketId} ticket={ticket} event={event} />
          </Card>
        ) : (
          <Notice>
            {account ? "This ticket belongs to another wallet. Only its owner can create the entry QR." : <>Is this your ticket? <Button variant="link" color="inherit" textDecoration="underline" onClick={() => connect()} isLoading={connecting}>Connect its wallet</Button> to see the entry QR.</>}
          </Notice>
        )}
        {mine && event.state === STATE.CANCELLED && <Notice status="warning">Collect your refund of {formatUsdt(ticket.refundValue)} in <Link as={RouterLink} to="/tickets" textDecoration="underline">My tickets</Link>.</Notice>}
        {mine && <HStack flexWrap="wrap"><TicketActions ticket={ticket} event={event} listing={listing} listingsKnown={Boolean(listings) && !listingError} reload={reload} /></HStack>}
        <Card>
          <Heading as="h2" size="md" mb={2}>Ticket details</Heading>
          <Box as="dl">
            <Row label="Ticket number">#{String(ticketNumber(ticketId)).padStart(5, "0")}</Row>
            {history && <Row label="Serial"><Text as="span" fontFamily="mono">{history.serial}</Text></Row>}
            <Row label="Ticket type">{TIERS[ticket.tier]}</Row>
            <Row label="Token ID">{ticketId}</Row>
            <Row label="Owner"><Address value={ticket.owner} /></Row>
            {listing && <Row label="On resale for"><Price inline value={listing.price} /></Row>}
            <Row label="Event"><Link as={RouterLink} to={`/events/${event.id}`} color="brand.600">View event page</Link></Row>
          </Box>
        </Card>
        <Card>
          <Heading as="h2" size="md" mb={4}>Ownership history</Heading>
          <History history={history} error={historyError} />
        </Card>
        {mine && <InWallet ticket={ticket} />}
      </Stack>
    </Grid>
  );
}

export default function Ticket() {
  const { id } = useParams();
  return <Box maxW="1160px" mx="auto" px={{ base: 4, md: 8 }} py={{ base: 6, md: 10 }}><Ready><Detail key={id} ticketId={/^\d{7,15}$/.test(id) ? Number(id) : 0} /></Ready></Box>;
}
