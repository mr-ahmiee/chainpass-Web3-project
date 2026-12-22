import { useState } from "react";
import { Box, Button, Flex, Heading, HStack, Link, SimpleGrid, Stack, Text } from "@chakra-ui/react";
import { Link as RouterLink } from "react-router-dom";
import { QrDialog, SellDialog } from "../components/TicketDialogs";
import Withdrawals from "../components/Withdrawals";
import { Address, EmptyState, EventArt, Loading, Notice, Page, Pill, Ready } from "../components/ui";
import { CHAIN } from "../config";
import { useChainPass } from "../context/ChainPass";
import { useTickets } from "../context/useTickets";
import { STAGE, TICKET, eventContract, formatDate, formatEth, sameAddress } from "../lib/chain";

function ticketStatus(ticket, event) {
  if (ticket.status === TICKET.USED) return ticket.scanner ? ["Checked in", "blue"] : ["Given up", "gray"];
  if (event.stage === STAGE.CANCELLED) return ["Event cancelled", "red"];
  if (event.stage === STAGE.CLOSED) return ["Not used", "gray"];
  if (ticket.status === TICKET.FOR_SALE) return ["On resale", "orange"];
  return ["Valid", "green"];
}

function TicketCard({ ticket, event, open }) {
  const { transact } = useChainPass();
  const [label, colorScheme] = ticketStatus(ticket, event);
  const active = event.stage === STAGE.ACTIVE;
  const listed = ticket.status === TICKET.FOR_SALE;
  const usable = ticket.status !== TICKET.USED;
  const contract = (signer) => eventContract(event.address, signer);
  const request = ticket.registeredBuyer && !sameAddress(ticket.registeredBuyer, ticket.approvedBuyer) ? ticket.registeredBuyer : null;

  return (
    <Flex as="article" data-ticket={ticket.id} bg="white" border="1px solid" borderColor="navy.100" borderRadius="16px" overflow="hidden" direction="column">
      <EventArt event={event} h="96px" />
      <Stack p={5} spacing={3} flex="1" borderTop="2px dashed" borderColor="navy.100">
        <HStack justify="space-between">
          <Text fontWeight={800}>Ticket #{ticket.id}</Text>
          <Pill colorScheme={colorScheme}>{label}</Pill>
        </HStack>
        <Box>
          <Heading as="h2" size="md" overflowWrap="anywhere"><Link as={RouterLink} to={`/events/${event.address}`}>{event.name}</Link></Heading>
          <Text fontSize="sm" color="navy.500" mt={1}>{formatDate(event.date)}</Text>
          <Text fontSize="sm" color="navy.500">{event.venue}</Text>
        </Box>
        <Text fontSize="sm">Owner: <Address value={ticket.holder} /> (you)</Text>
        {ticket.usedAt > 0 && <Text fontSize="sm">{label} {formatDate(ticket.usedAt)}</Text>}
        {listed && usable && <Text fontSize="sm">Listed for {formatEth(ticket.resalePrice)}</Text>}
        {listed && active && ticket.approvedBuyer && <Text fontSize="sm">Waiting for <Address value={ticket.approvedBuyer} /> to pay</Text>}
        {listed && active && request && (
          <Box bg="brand.50" borderRadius="10px" p={3}>
            <Text fontSize="sm"><Address value={request} /> wants to buy this ticket.</Text>
            <Button size="sm" mt={2} onClick={() => transact(`Approve buyer for ticket #${ticket.id}`, (s) => contract(s).approveAsBuyer(request, ticket.id))}>
              Approve buyer
            </Button>
          </Box>
        )}
        <HStack mt="auto" pt={2} flexWrap="wrap">
          {usable && event.stage === STAGE.CHECKIN && <Button onClick={() => open("qr")}>Show entry QR</Button>}
          {usable && active && !listed && event.canBeResold && <Button variant="outline" onClick={() => open("sell")}>Resell</Button>}
          {usable && listed && (
            <Button variant="outline" onClick={() => transact(`Remove ticket #${ticket.id} from resale`, (s) => contract(s).removeTicketFromSale(ticket.id))}>
              Remove from resale
            </Button>
          )}
          {CHAIN.explorer && usable && (
            <Link href={`${CHAIN.explorer}/nft/${event.address}/${ticket.id}`} isExternal fontSize="sm" color="brand.600">View on Etherscan</Link>
          )}
        </HStack>
        {usable && active && <Text fontSize="xs" color="navy.500">Your entry QR appears here when the organizer opens check-in.</Text>}
      </Stack>
    </Flex>
  );
}

function Tickets() {
  const { account, events } = useChainPass();
  const { tickets, error } = useTickets(events.filter((e) => e.sold > 0).map((e) => e.address));
  const [dialog, setDialog] = useState(null);
  if (error && !tickets) return <Notice status="error">{error}</Notice>;
  if (!tickets) return <Loading />;

  const find = (address) => events.find((e) => e.address === address);
  const mine = tickets
    .filter((t) => sameAddress(t.holder, account) && find(t.event))
    .sort((a, b) => (a.status === TICKET.USED) - (b.status === TICKET.USED) || find(a.event).date - find(b.event).date);
  const selected = dialog && mine.find((t) => t.event === dialog.event && t.id === dialog.id);

  return (
    <>
      <Withdrawals events={events} />
      {mine.length ? (
        <SimpleGrid columns={{ base: 1, md: 2, lg: 3 }} spacing={6}>
          {mine.map((t) => (
            <TicketCard key={`${t.event}-${t.id}`} ticket={t} event={find(t.event)} open={(type) => setDialog({ type, event: t.event, id: t.id })} />
          ))}
        </SimpleGrid>
      ) : (
        <EmptyState title="No tickets yet" action={<Button as={RouterLink} to="/events">Browse events</Button>}>
          Tickets you buy with this wallet appear here.
        </EmptyState>
      )}
      {selected && dialog.type === "qr" && <QrDialog ticket={selected} event={find(selected.event)} onClose={() => setDialog(null)} />}
      {selected && dialog.type === "sell" && <SellDialog ticket={selected} event={find(selected.event)} onClose={() => setDialog(null)} />}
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
