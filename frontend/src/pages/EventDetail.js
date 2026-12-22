import { useState } from "react";
import { Box, Button, Divider, Flex, Grid, Heading, HStack, Link, Stack, Text } from "@chakra-ui/react";
import { Link as RouterLink } from "react-router-dom";
import ResaleList from "../components/ResaleList";
import { Address, Card, EmptyState, EventArt, Notice, Ready, StageBadge } from "../components/ui";
import { explorerTx } from "../config";
import { useChainPass } from "../context/ChainPass";
import { useEvent } from "../context/useEvent";
import { useTickets } from "../context/useTickets";
import { STAGE, TICKET, eventContract, formatDate, formatEth, sameAddress } from "../lib/chain";

const Row = ({ label, children }) => (
  <Flex justify="space-between" gap={4} py={2.5} borderBottom="1px solid" borderColor="navy.50" _last={{ border: 0 }}>
    <Text as="dt" color="navy.500">{label}</Text>
    <Text as="dd" fontWeight={600} textAlign="right" overflowWrap="anywhere">{children}</Text>
  </Flex>
);

function BuyBox({ event }) {
  const { account, connect, connecting, transact } = useChainPass();
  const [busy, setBusy] = useState(false);
  const [bought, setBought] = useState(null);

  const buy = async () => {
    setBusy(true);
    const receipt = await transact("Buy ticket", (signer) => eventContract(event.address, signer).buyTicket({ value: event.price }));
    if (receipt) {
      const contract = eventContract(event.address);
      const minted = receipt.logs
        .filter((log) => sameAddress(log.address, event.address))
        .map((log) => { try { return contract.interface.parseLog(log); } catch (_) { return null; } })
        .find((log) => log?.name === "Transfer");
      setBought({ id: minted?.args.tokenId.toString(), hash: receipt.transactionHash });
    }
    setBusy(false);
  };

  const closed = {
    [STAGE.PREP]: "Ticket sales have not opened yet.",
    [STAGE.CHECKIN]: "Ticket sales have ended and check-in is open.",
    [STAGE.CANCELLED]: "This event was cancelled. Ticket holders can withdraw their refund from My tickets.",
    [STAGE.CLOSED]: "This event has ended.",
  }[event.stage] || (event.left === 0 ? "All tickets are sold. Check resale tickets below." : null);

  return (
    <Card>
      <Text color="navy.500" fontSize="sm" fontWeight={600}>Ticket price</Text>
      <Text fontSize="3xl" fontWeight={800}>{formatEth(event.price)}</Text>
      <Text fontSize="sm" color="navy.500">Test ETH, no real value. Your wallet adds a small network fee.</Text>
      <Divider my={4} />
      <Text fontWeight={600} mb={4}>{event.left} of {event.supply} tickets left</Text>
      {bought && (
        <Box mb={4}>
          <Notice status="success">
            Ticket {bought.id && `#${bought.id} `}is yours.{" "}
            <Link as={RouterLink} to="/tickets" textDecoration="underline">View my tickets</Link>
            {explorerTx(bought.hash) && <>{" or "}<Link href={explorerTx(bought.hash)} isExternal textDecoration="underline">see it on Etherscan</Link></>}.
          </Notice>
        </Box>
      )}
      {closed ? <Notice>{closed}</Notice> : account ? (
        <Button w="100%" size="lg" onClick={buy} isLoading={busy} loadingText="Buying">{bought ? "Buy another" : "Buy ticket"}</Button>
      ) : (
        <Button w="100%" size="lg" onClick={() => connect()} isLoading={connecting}>Connect wallet to buy</Button>
      )}
    </Card>
  );
}

function ResaleTickets({ event }) {
  const { tickets, error } = useTickets([event.address]);
  const listed = (tickets || []).filter((t) => t.status === TICKET.FOR_SALE);
  if (event.stage !== STAGE.ACTIVE || !event.canBeResold) return null;
  return (
    <Box>
      <Heading as="h2" size="md" mb={4}>Resale tickets</Heading>
      {error ? <Notice status="error">{error}</Notice> : listed.length ? <ResaleList tickets={listed} events={[event]} /> : (
        <Text color="navy.500">No tickets are listed for resale.</Text>
      )}
    </Box>
  );
}

function Detail() {
  const { account } = useChainPass();
  const event = useEvent();
  if (!event) {
    return <EmptyState title="Event not found" action={<Button as={RouterLink} to="/events">Browse events</Button>}>This address is not a ChainPass event on this network.</EmptyState>;
  }
  return (
    <>
      <EventArt event={event} h={{ base: "200px", md: "320px" }} borderRadius="20px" mb={8} />
      <Grid templateColumns={{ base: "minmax(0,1fr)", lg: "minmax(0,1fr) 360px" }} gap={10} alignItems="start">
        <Stack spacing={8}>
          <Box>
            <HStack spacing={3}>
              <StageBadge event={event} />
              {sameAddress(event.organizer, account) && <Button as={RouterLink} to={`/organizer/${event.address}`} size="xs" variant="outline">Manage event</Button>}
            </HStack>
            <Heading as="h1" size="xl" mt={3} overflowWrap="anywhere">{event.name}</Heading>
            <Text mt={2} fontSize="lg" color="navy.600">{formatDate(event.date, { dateStyle: "full", timeStyle: "short" })}</Text>
            <Text fontSize="lg" color="navy.600" overflowWrap="anywhere">{event.venue || "Venue not announced"}</Text>
          </Box>
          <Box display={{ lg: "none" }}><BuyBox event={event} /></Box>
          {event.description && <Text whiteSpace="pre-wrap" maxW="70ch" overflowWrap="anywhere">{event.description}</Text>}
          <Card>
            <Heading as="h2" size="md" mb={2}>Resale rules</Heading>
            {event.canBeResold ? (
              <Box as="dl">
                <Row label="Allowed resale price">{formatEth(event.minResalePrice)} to {formatEth(event.maxResalePrice)}</Row>
                <Row label="Organizer royalty">{event.royaltyPercent}% of the resale price</Row>
                <Row label="Platform fee">{event.platformFeeBps / 100}% of the resale price</Row>
              </Box>
            ) : <Text color="navy.500">Tickets for this event cannot be resold.</Text>}
          </Card>
          <ResaleTickets event={event} />
          <Card>
            <Heading as="h2" size="md" mb={2}>Verify this event</Heading>
            <Box as="dl">
              <Row label="Event contract"><Address value={event.address} /></Row>
              <Row label="Organizer wallet"><Address value={event.organizer} /></Row>
            </Box>
            <Text fontSize="sm" color="navy.500" mt={3}>
              Anyone can create an event, and ChainPass does not check who organizers are. Confirm the organizer's wallet with them before you buy.
            </Text>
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
