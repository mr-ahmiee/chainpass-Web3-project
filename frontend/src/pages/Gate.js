import { SimpleGrid, Text } from "@chakra-ui/react";
import { EmptyState, EventCard, Page, Ready } from "../components/ui";
import { useChainPass } from "../context/ChainPass";
import { STAGE } from "../lib/chain";

function Assigned() {
  const { events } = useChainPass();
  const mine = events
    .filter((e) => e.mine?.isScanner && e.stage !== STAGE.CANCELLED && e.stage !== STAGE.CLOSED)
    .sort((a, b) => (b.stage === STAGE.CHECKIN) - (a.stage === STAGE.CHECKIN) || a.date - b.date);
  if (!mine.length) {
    return <EmptyState title="No events assigned">Ask the organizer to add this wallet as gate staff, then come back to this page.</EmptyState>;
  }
  return (
    <SimpleGrid columns={{ base: 1, sm: 2, lg: 3 }} spacing={6}>
      {mine.map((e) => (
        <EventCard key={e.address} event={e} to={`/gate/${e.address}`}
          footer={<Text fontSize="sm" fontWeight={600} mt="auto" pt={2}>{e.checkedIn} checked in</Text>} />
      ))}
    </SimpleGrid>
  );
}

export default function Gate() {
  return (
    <Page title="Gate staff" intro="Choose the event you are working at.">
      <Ready wallet purpose="Connect the wallet the organizer added as gate staff."><Assigned /></Ready>
    </Page>
  );
}
