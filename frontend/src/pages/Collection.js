import { useState } from "react";
import { Box, Button, Center, Flex, FormControl, FormLabel, Heading, HStack, Link, Select, SimpleGrid, Skeleton, Text } from "@chakra-ui/react";
import { Link as RouterLink } from "react-router-dom";
import { TicketArt } from "../components/Art";
import { EmptyState, Notice, Page, Ready, TierPill } from "../components/ui";
import { isHidden } from "../config";
import { useChainPass } from "../context/ChainPass";
import { useTickets } from "../context/useTickets";
import { STATE, TIERS, ticketNumber } from "../lib/chain";

const STEP = 24;

export const TicketGrid = (props) => <SimpleGrid columns={{ base: 1, sm: 2, lg: 3 }} spacing={6} {...props} />;

function Gallery() {
  const { events } = useChainPass();
  const [eventId, setEventId] = useState("all");
  const [tier, setTier] = useState("all");
  const [shown, setShown] = useState(STEP);
  // Tickets leave the collection when their event ends
  const withTickets = events.filter((e) => e.sold > 0 && !e.ended && e.state !== STATE.CANCELLED && !isHidden(e.id));
  const { tickets, error } = useTickets(withTickets.map((e) => e.id));
  if (error && !tickets) return <Notice status="error">{error}</Notice>;

  const matching = (tickets || [])
    .filter((t) => t.owner && (eventId === "all" || t.eventId === Number(eventId)) && (tier === "all" || t.tier === Number(tier)))
    .sort((a, b) => b.eventId - a.eventId || b.tier - a.tier || a.id - b.id);
  const change = (set) => (e) => { set(e.target.value); setShown(STEP); };

  return (
    <>
      <Flex gap={4} mb={8} direction={{ base: "column", sm: "row" }}>
        <FormControl maxW={{ sm: "340px" }}>
          <FormLabel>Event</FormLabel>
          <Select bg="surface" value={eventId} onChange={change(setEventId)}>
            <option value="all">All events</option>
            {withTickets.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
          </Select>
        </FormControl>
        <FormControl maxW={{ sm: "200px" }}>
          <FormLabel>Ticket type</FormLabel>
          <Select bg="surface" value={tier} onChange={change(setTier)}>
            <option value="all">All types</option>
            {TIERS.map((name, i) => <option key={name} value={i}>{name}</option>)}
          </Select>
        </FormControl>
      </Flex>
      {!tickets ? <TicketGrid>{[1, 2, 3].map((i) => <Skeleton key={i} borderRadius="16px" sx={{ aspectRatio: "1" }} />)}</TicketGrid> : !matching.length ? (
        <EmptyState title="No tickets here yet" action={<Button as={RouterLink} to="/events">Browse events</Button>}>Every ticket sold appears here with its own artwork.</EmptyState>
      ) : (
        <TicketGrid>
          {matching.slice(0, shown).map((t) => {
            const event = events.find((e) => e.id === t.eventId);
            return (
              <Link key={t.id} as={RouterLink} to={`/tickets/${t.id}`} data-ticket={t.id} _hover={{ textDecoration: "none" }} borderRadius="16px" role="group">
                <TicketArt ticketId={t.id} event={event} tier={t.tier} transition="transform .2s" _groupHover={{ transform: "translateY(-4px)" }} />
                <Heading as="h2" size="sm" mt={3} noOfLines={1}>{event.name}</Heading>
                <HStack mt={1.5}><TierPill tier={t.tier} /><Text fontSize="sm" color="navy.500">#{String(ticketNumber(t.id)).padStart(5, "0")}</Text></HStack>
              </Link>
            );
          })}
        </TicketGrid>
      )}
      {matching.length > shown && <Center mt={8}><Button variant="outline" onClick={() => setShown(shown + STEP)}>Show more</Button></Center>}
      <Box mt={8}><Text fontSize="sm" color="navy.500">These pictures are collectibles. They do not open the gate: entry needs a live QR code that only the owner's wallet can create.</Text></Box>
    </>
  );
}

export default function Collection() {
  return (
    <Page band="collection" title="Collection" intro="Every ChainPass ticket is an NFT with its own number and artwork.">
      <Ready><Gallery /></Ready>
    </Page>
  );
}
