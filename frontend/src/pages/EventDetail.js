import { useState } from "react";
import { Box, Button, Divider, Grid, Heading, Link, Stack, Text } from "@chakra-ui/react";
import { Link as RouterLink } from "react-router-dom";
import PayButton, { useGetTestMoney } from "../components/PayButton";
import ResaleList from "../components/ResaleList";
import { Address, Card, EmptyState, EventArt, Notice, Price, RateNote, Ready, Row, StageBadge } from "../components/ui";
import { ADDRESSES, explorerTx } from "../config";
import { useChainPass } from "../context/ChainPass";
import { useEvent } from "../context/useEvent";
import { useListings } from "../context/useListings";
import { STATE, formatDate, formatDuration, percent, sameAddress, ticketNumber, ticketsContract } from "../lib/chain";
import { formatUsdt } from "../lib/money";

function ticketFrom(receipt) {
  const contract = ticketsContract();
  for (const log of receipt.logs) {
    if (!sameAddress(log.address, ADDRESSES.tickets)) continue;
    const { name, args } = contract.interface.parseLog(log);
    if (name === "TicketPurchased") return args.ticketId.toNumber();
  }
  return null;
}

function BuyBox({ event }) {
  const { account, balance } = useChainPass();
  const getTestMoney = useGetTestMoney();
  const [bought, setBought] = useState(null);

  const closed = {
    [STATE.DRAFT]: "Ticket sales have not opened yet.",
    [STATE.CANCELLED]: "This event was cancelled. Ticket holders can collect their refund in My tickets.",
    [STATE.COMPLETED]: "This event has ended.",
    [STATE.DISPUTED]: "This event has ended and ChainPass is reviewing it.",
    [STATE.SETTLED]: "This event has ended.",
  }[event.state] || (!event.onSale ? "This event has ended." : event.left === 0 ? "All tickets are sold. Check resale tickets below." : null);
  const short = account && balance && balance.lt(event.price);

  return (
    <Card>
      <Text color="navy.500" fontSize="sm" fontWeight={600}>Ticket price</Text>
      <Price value={event.price} size="lg" />
      <Box mt={2}><RateNote /></Box>
      <Text mt={2} fontSize="sm" color="navy.500">Your wallet adds a small network fee in test ETH.</Text>
      <Divider my={4} />
      <Text fontWeight={600} mb={4}>{event.left} of {event.supply} tickets left</Text>
      {bought && (
        <Box mb={4}>
          <Notice status="success">
            Ticket #{ticketNumber(bought.id)} is yours.{" "}
            <Link as={RouterLink} to="/tickets" textDecoration="underline">View my tickets</Link>
            {explorerTx(bought.hash) && <>{" or "}<Link href={explorerTx(bought.hash)} isExternal textDecoration="underline">see it on Etherscan</Link></>}.
          </Notice>
        </Box>
      )}
      {closed ? <Notice>{closed}</Notice> : short ? (
        <Stack>
          <Text fontSize="sm">Your wallet has {formatUsdt(balance)}, which is not enough.</Text>
          <Button w="100%" size="lg" onClick={getTestMoney}>Get 1,000 test mUSDT</Button>
        </Stack>
      ) : (
        <PayButton w="100%" size="lg" label="Buy ticket" price={event.price}
          call={(contract, permit) => (permit ? contract.purchaseTicketWithPermit(event.id, permit) : contract.purchaseTicket(event.id))}
          onPaid={(receipt) => setBought({ id: ticketFrom(receipt), hash: receipt.transactionHash })}>
          {bought ? "Buy another" : "Buy ticket"}
        </PayButton>
      )}
    </Card>
  );
}

function ResaleTickets({ event }) {
  const { listings, error, reload } = useListings(event.id);
  if (!event.resaleOpen) return null;
  return (
    <Box>
      <Heading as="h2" size="md" mb={4}>Resale tickets</Heading>
      {listings?.length ? <ResaleList listings={listings} onBought={reload} /> : error ? <Notice status="error">{error}</Notice> : (
        <Text color="navy.500">No tickets are listed for resale.</Text>
      )}
    </Box>
  );
}

function Detail() {
  const { serverDown } = useChainPass();
  const event = useEvent();
  if (!event) {
    return <EmptyState title="Event not found" action={<Button as={RouterLink} to="/events">Browse events</Button>}>There is no event with this number on this network.</EmptyState>;
  }
  return (
    <>
      <EventArt event={event} h={{ base: "200px", md: "320px" }} borderRadius="20px" mb={8} />
      <Grid templateColumns={{ base: "minmax(0,1fr)", lg: "minmax(0,1fr) 360px" }} gap={10} alignItems="start">
        <Stack spacing={8}>
          <Box>
            <StageBadge event={event} />
            <Heading as="h1" size="xl" mt={3} overflowWrap="anywhere">{event.name}</Heading>
            <Text mt={2} fontSize="lg" color="navy.600">{formatDate(event.startsAt, { dateStyle: "full", timeStyle: "short" })}</Text>
            <Text fontSize="lg" color="navy.600" overflowWrap="anywhere">{event.venue || "Venue not announced"}</Text>
          </Box>
          {!event.genuine && !serverDown && (
            <Notice status="warning">The description of this event is missing or does not match the one approved on the blockchain. Check with ChainPass before you buy.</Notice>
          )}
          <Box display={{ lg: "none" }}><BuyBox event={event} /></Box>
          {event.description && <Text whiteSpace="pre-wrap" maxW="70ch" overflowWrap="anywhere">{event.description}</Text>}
          <Card>
            <Heading as="h2" size="md" mb={2}>Where your money goes</Heading>
            <Text color="navy.500" mb={3}>
              The ChainPass contract holds your payment. The organizer is paid after the event has ended, ChainPass has marked it completed, and {formatDuration(event.disputeWindow)} have passed for problem reports. If the event is cancelled, you can collect a refund.
            </Text>
            <Box as="dl">
              <Row label="Check-in opens">{formatDate(event.checkInAt)}</Row>
              <Row label="Event ends">{formatDate(event.endsAt)}</Row>
              <Row label="Platform fee">{percent(event.feeBps)}, taken from the organizer's share</Row>
            </Box>
          </Card>
          <Card>
            <Heading as="h2" size="md" mb={2}>Resale rules</Heading>
            {event.canBeResold ? (
              <Box as="dl">
                <Row label="Allowed resale price">{formatUsdt(event.minResalePrice)} to {formatUsdt(event.maxResalePrice)}</Row>
                <Row label="Organizer royalty">{percent(event.royaltyBps)} of the resale price</Row>
                <Row label="Platform fee">{percent(event.resaleFeeBps)} of the resale price</Row>
                <Row label="Resale closes">{formatDate(event.checkInAt)}</Row>
              </Box>
            ) : <Text color="navy.500">Tickets for this event cannot be resold.</Text>}
            {event.canBeResold && (
              <Text fontSize="sm" color="navy.500" mt={3}>
                If you pay more than the original price on resale, a cancellation does not refund the part the seller received. Each listing shows the refund you would get.
              </Text>
            )}
          </Card>
          <ResaleTickets event={event} />
          <Card>
            <Heading as="h2" size="md" mb={2}>On the blockchain</Heading>
            <Box as="dl">
              <Row label="Event number">{event.id}</Row>
              <Row label="Ticket and escrow contract"><Address value={ADDRESSES.tickets} /></Row>
              <Row label="Organizer's payout wallet"><Address value={event.payout} /></Row>
              <Row label="Held in escrow now">{formatUsdt(event.escrow)}</Row>
            </Box>
          </Card>
        </Stack>
        <Box display={{ base: "none", lg: "block" }} position="sticky" top="88px"><BuyBox event={event} /></Box>
      </Grid>
    </>
  );
}

export default function EventDetail() {
  return <Box maxW="1160px" mx="auto" px={{ base: 4, md: 8 }} py={{ base: 6, md: 10 }}><Ready><Detail /></Ready></Box>;
}
