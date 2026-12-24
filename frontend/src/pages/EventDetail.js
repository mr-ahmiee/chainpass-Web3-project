import { useState } from "react";
import { Box, Button, Divider, Flex, Grid, Heading, HStack, IconButton, Radio, RadioGroup, SimpleGrid, Stack, Text } from "@chakra-ui/react";
import { Link as RouterLink } from "react-router-dom";
import { DesignArt, EventArt } from "../components/Art";
import MintSuccess from "../components/MintSuccess";
import PayButton, { useGetTestMoney } from "../components/PayButton";
import ResaleList from "../components/ResaleList";
import { Address, Availability, Card, Countdown, EmptyState, Notice, Pill, Price, RateNote, Ready, Row, StageBadge, TxLink, useTitle } from "../components/ui";
import { ADDRESSES, GAS, TOKEN } from "../config";
import { useChainPass } from "../context/ChainPass";
import { useEvent } from "../context/useEvent";
import { useListings } from "../context/useListings";
import { STATE, formatDate, formatDuration, percent, resaleLimits, sameAddress, ticketsContract } from "../lib/chain";
import { formatUsdt } from "../lib/money";

const MAX_AT_ONCE = 10;

/** Token IDs of the tickets created by a purchase, read from the transaction itself */
function ticketsFrom(receipt) {
  const contract = ticketsContract();
  return receipt.logs.filter((log) => sameAddress(log.address, ADDRESSES.tickets)).map((log) => contract.interface.parseLog(log))
    .filter(({ name }) => name === "TicketPurchased").map(({ args }) => args.ticketId.toNumber());
}

function BuyBox({ event }) {
  const { account, balance } = useChainPass();
  const getTestMoney = useGetTestMoney();
  const [bought, setBought] = useState(null);
  const [celebrating, setCelebrating] = useState(false);
  const [wanted, setWanted] = useState(1);
  const [chosen, setChosen] = useState(() => Math.max(0, event.tiers.findIndex((t) => t.left > 0)));
  const tier = event.tiers[chosen];
  const several = event.tiers.length > 1;

  const closed = {
    [STATE.DRAFT]: "Ticket sales have not opened yet.",
    [STATE.CANCELLED]: "This event was cancelled. Ticket holders can collect their refund in My tickets.",
    [STATE.COMPLETED]: "This event has ended.",
    [STATE.DISPUTED]: "This event has ended and ChainPass is reviewing it.",
    [STATE.SETTLED]: "This event has ended.",
  }[event.state] || (!event.onSale ? "This event has ended." : event.left === 0 ? "All tickets are sold. Check resale tickets below." : null);
  const soldOut = !closed && tier.left === 0;
  const most = Math.max(1, Math.min(MAX_AT_ONCE, tier.left));
  const quantity = Math.min(wanted, most);
  const total = tier.price.mul(quantity);
  const short = account && balance && balance.lt(total);

  return (
    <Card>
      {several && !closed && (
        <RadioGroup value={String(chosen)} onChange={(v) => setChosen(Number(v))} mb={5}>
          <Text as="p" color="navy.500" fontSize="sm" fontWeight={600} mb={2}>Ticket type</Text>
          <Stack spacing={2}>
            {event.tiers.map((t, i) => (
              <Flex as="label" key={t.name} align="center" gap={3} border="2px solid" borderColor={i === chosen ? "brand.500" : "navy.100"} borderRadius="12px" px={3} py={2.5} cursor={t.left ? "pointer" : "not-allowed"}>
                <Radio value={String(i)} isDisabled={!t.left} />
                <Text fontWeight={700} flex="1">{t.name}</Text>
                <Text fontSize="sm" color="navy.600">{t.left ? formatUsdt(t.price) : "Sold out"}</Text>
              </Flex>
            ))}
          </Stack>
        </RadioGroup>
      )}
      <Text color="navy.500" fontSize="sm" fontWeight={600}>{several ? `${tier.name} ticket price` : "Ticket price"}</Text>
      <Price value={tier.price} size="lg" />
      <Box mt={2}><RateNote /></Box>
      <Divider my={4} />
      {event.onSale && <Box mb={5}><Availability left={tier.left} supply={tier.supply} large /></Box>}
      {!closed && !soldOut && (
        <Box mb={5}>
          <Flex justify="space-between" align="center" mb={3}>
            <Text fontWeight={700}>How many</Text>
            <HStack>
              <IconButton size="sm" variant="outline" aria-label="One ticket fewer" icon={<Text as="span" fontSize="lg">−</Text>} isDisabled={quantity <= 1} onClick={() => setWanted(quantity - 1)} />
              <Text minW="28px" textAlign="center" fontWeight={800} aria-live="polite" data-quantity={quantity}>{quantity}</Text>
              <IconButton size="sm" variant="outline" aria-label="One ticket more" icon={<Text as="span" fontSize="lg">+</Text>} isDisabled={quantity >= most} onClick={() => setWanted(quantity + 1)} />
            </HStack>
          </Flex>
          <Box bg="navy.50" borderRadius="12px" px={4} py={2} fontSize="sm" as="dl">
            <Row label={`${quantity} × ${tier.name}`}>{formatUsdt(total)}</Row>
            <Row label="NFTs you receive">{quantity}</Row>
            <Row label="Network fee">Small, in {GAS}</Row>
          </Box>
        </Box>
      )}
      {bought && (
        <Box mb={4}>
          <Notice status="success">
            {bought.ids.length === 1 ? "Your ticket is" : `Your ${bought.ids.length} tickets are`} in your wallet. Transaction <TxLink hash={bought.hash} />
          </Notice>
        </Box>
      )}
      {closed ? <Notice>{closed}</Notice> : soldOut ? <Notice>{tier.name} tickets are sold out. Choose another type.</Notice> : account && !balance ? (
        // Until the balance is known, it is not clear which button is the right one
        <Button w="100%" size="lg" isLoading loadingText="Checking your balance" />
      ) : short ? (
        <Stack>
          <Text fontSize="sm">Your wallet has {formatUsdt(balance)}, which is not enough.</Text>
          <Button w="100%" size="lg" onClick={getTestMoney}>Get 1,000 {TOKEN.symbol}</Button>
        </Stack>
      ) : (
        <PayButton w="100%" size="lg" label={quantity === 1 ? "Buy ticket" : `Buy ${quantity} tickets`} price={total}
          call={(contract, permit) => (permit ? contract.purchaseTicketsWithPermit(event.id, chosen, quantity, permit) : contract.purchaseTickets(event.id, chosen, quantity))}
          onPaid={(receipt) => { setBought({ ids: ticketsFrom(receipt), tier: chosen, hash: receipt.transactionHash }); setCelebrating(true); setWanted(1); }}>
          {quantity === 1 ? "Buy ticket" : `Buy ${quantity} tickets`}
        </PayButton>
      )}
      {celebrating && bought.ids.length > 0 && <MintSuccess event={event} {...bought} onClose={() => setCelebrating(false)} />}
    </Card>
  );
}

function Designs({ event }) {
  if (!event.ref) return null;
  return (
    <Box>
      <Heading as="h2" size="md" mb={1}>Your NFT ticket</Heading>
      <Text color="navy.500" mb={4}>Every ticket sold gets its own serial number, colours and seal.</Text>
      <SimpleGrid columns={event.tiers.length === 1 ? 1 : { base: 2, md: 3 }} spacing={4} maxW={event.tiers.length === 1 ? "340px" : undefined}>
        {event.tiers.map((t, i) => <DesignArt key={t.name} event={event} tier={i} />)}
      </SimpleGrid>
    </Box>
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
  useTitle(event?.name);
  if (!event) {
    return <EmptyState title="Event not found" action={<Button as={RouterLink} to="/events">Browse events</Button>}>There is no event with this number on this network.</EmptyState>;
  }
  return (
    <>
      <Box className="ink" position="relative" borderRadius="24px" overflow="hidden" mb={8} bg="navy.900" color="white" boxShadow="0 30px 60px -36px rgba(10,23,40,.9)">
        <EventArt event={event} position="absolute" inset={0} h="100%" w="100%" />
        <Box position="absolute" inset={0} bg="linear-gradient(180deg, rgba(7,16,29,.05) 20%, rgba(7,16,29,.62) 58%, rgba(7,16,29,.94) 100%)" />
        <Flex position="relative" direction="column" justify="flex-end" minH={{ base: "420px", md: "520px" }} p={{ base: 5, md: 9 }}>
          <HStack><StageBadge event={event} />{event.category && <Pill bg="rgba(10,23,40,.78)" color="white">{event.category}</Pill>}</HStack>
          <Heading as="h1" fontSize={{ base: "3xl", md: "6xl" }} lineHeight={1.05} mt={4} overflowWrap="anywhere">{event.name}</Heading>
          {event.artist && <Text mt={2} fontSize={{ base: "lg", md: "2xl" }} fontWeight={700} color="brand.200">{event.artist}</Text>}
          <Flex mt={5} gap={5} justify="space-between" align={{ md: "flex-end" }} direction={{ base: "column", md: "row" }}>
            <Box fontSize={{ base: "md", md: "lg" }}>
              <Text>{formatDate(event.startsAt, { dateStyle: "full", timeStyle: "short" })}</Text>
              <Text overflowWrap="anywhere">{event.place || "Venue not announced"}</Text>
            </Box>
            {event.onSale && <Countdown until={event.startsAt} />}
          </Flex>
        </Flex>
      </Box>
      <Grid templateColumns={{ base: "minmax(0,1fr)", lg: "minmax(0,1fr) 360px" }} gap={10} alignItems="start">
        <Stack spacing={8}>
          {!event.genuine && !serverDown && (
            <Notice status="warning">The description of this event is missing or does not match the one approved on the blockchain. Check with ChainPass before you buy.</Notice>
          )}
          <Box display={{ lg: "none" }}><BuyBox event={event} /></Box>
          <Designs event={event} />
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
                <Row label="Allowed resale price">{event.tiers.map((t, i) => <Text key={t.name}>{event.tiers.length > 1 && `${t.name}: `}{resaleLimits(event, i).map(formatUsdt).join(" to ")}</Text>)}</Row>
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
              <Row label="Organizer's payout">{event.paidByPlatform ? <>Through ChainPass <Address value={event.payout} /></> : <Address value={event.payout} />}</Row>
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
