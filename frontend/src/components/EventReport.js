import { Heading, SimpleGrid, Stack, Td, Text, Tr } from "@chakra-ui/react";
import { STATE, TIERS, formatDate, percent, ticketNumber } from "../lib/chain";
import { formatUsdt } from "../lib/money";
import SalesChart from "./SalesChart";
import { Address, Card, DataTable, Loading, Notice, Stat, TxLink } from "./ui";

/** Where all the money of one event is. Read from the contract. */
export function MoneyStats({ event }) {
  const share = event.ticketEscrow.sub(event.ticketEscrow.mul(event.feeBps).div(10000)).add(event.royaltyEscrow);
  const cancelled = event.state === STATE.CANCELLED;
  return (
    <SimpleGrid columns={{ base: 1, sm: 2, lg: 4 }} spacing={4}>
      <Stat label="Tickets sold" value={`${event.sold} of ${event.supply}`} note={event.tiers.map((t) => (event.tiers.length > 1 ? `${t.name}: ${t.sold} of ${t.supply} at ${formatUsdt(t.price)}` : `${formatUsdt(t.price)} each`)).join(". ")} />
      <Stat label="Held in escrow" value={formatUsdt(event.escrow)} note={cancelled ? "Owed to ticket holders" : event.state === STATE.SETTLED ? "Everything was paid out" : "Locked until settlement or refund"} />
      {cancelled ? (
        <Stat label="Refunded" value={formatUsdt(event.refunded)} />
      ) : event.state === STATE.SETTLED ? (
        <Stat label="Paid to organizer" value={formatUsdt(event.paidToOrganizer)} note={`Platform received ${formatUsdt(event.paidToPlatform)}`} />
      ) : (
        <Stat label="Organizer's share" value={formatUsdt(share)} note={`After the ${percent(event.feeBps)} platform fee, with royalties`} />
      )}
      <Stat label="Resales" value={event.resaleCount} note={`${formatUsdt(event.resaleVolume)} in total, ${percent(event.royaltyBps)} royalty`} />
    </SimpleGrid>
  );
}

export function EventTables({ report, error }) {
  if (!report) return error ? <Notice status="error">{error}</Notice> : <Loading label="Loading tickets" />;
  const { tickets, purchases, resales } = report;
  const bought = new Map(purchases.map((p) => [p.ticketId, p]));
  return (
    <Stack spacing={6}>
      <SalesChart purchases={purchases} />
      <Card>
        <Heading as="h2" size="md" mb={1}>Sold tickets</Heading>
        <Text color="navy.500" mb={4}>{report.checkedIn} checked in{report.outside > 0 && `, ${report.outside} of them outside right now`}. Entry records are kept by the ChainPass server, not on the blockchain.</Text>
        {!tickets.length ? <Text color="navy.500">No tickets sold yet.</Text> : (
          <DataTable head={["Ticket", "Type", "Sold", "Owner", "Entry", "Purchase"]}>
            {tickets.map((t) => (
              <Tr key={t.id}>
                <Td>#{ticketNumber(t.id)}</Td><Td>{TIERS[t.tier]}</Td><Td>{bought.has(t.id) && formatDate(bought.get(t.id).at)}</Td><Td>{t.owner ? <Address value={t.owner} /> : "Refunded"}</Td>
                <Td>{t.checkedInAt ? `Checked in ${formatDate(t.checkedInAt)}${t.outside ? ", now outside" : ""}` : "Not used"}</Td><Td><TxLink hash={bought.get(t.id)?.txHash} /></Td>
              </Tr>
            ))}
          </DataTable>
        )}
      </Card>
      <Card>
        <Heading as="h2" size="md" mb={4}>Resale history</Heading>
        {!resales.complete && <Text color="orange.700" mb={3}>The blockchain could not be read just now, so recent resales may be missing.</Text>}
        {!resales.sales.length ? <Text color="navy.500">No resales yet.</Text> : (
          <DataTable head={["Ticket", "Time", "Price", "Royalty", "Seller", "Buyer", "Transaction"]}>
            {resales.sales.map((r) => (
              <Tr key={`${r.txHash}-${r.ticketId}`}>
                <Td>#{ticketNumber(r.ticketId)}</Td><Td>{formatDate(r.at)}</Td><Td>{formatUsdt(r.price)}</Td><Td>{formatUsdt(r.royalty)}</Td>
                <Td><Address value={r.seller} /></Td><Td><Address value={r.buyer} /></Td><Td><TxLink hash={r.txHash} /></Td>
              </Tr>
            ))}
          </DataTable>
        )}
      </Card>
    </Stack>
  );
}
