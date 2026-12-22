import { Button, Heading, SimpleGrid, Text } from "@chakra-ui/react";
import { ethers } from "ethers";
import { Link } from "react-router-dom";
import Withdrawals from "../components/Withdrawals";
import { EmptyState, EventCard, Page, Ready, Stat } from "../components/ui";
import { useChainPass } from "../context/ChainPass";
import { formatEth, sameAddress } from "../lib/chain";

function Overview() {
  const { account, events } = useChainPass();
  const mine = events.filter((e) => sameAddress(e.organizer, account)).reverse();
  if (!mine.length) {
    return (
      <EmptyState title="No events yet" action={<Button as={Link} to="/organizer/new">Create an event</Button>}>
        Events you create with this wallet appear here.
      </EmptyState>
    );
  }
  const total = (pick) => mine.reduce((sum, e) => sum + pick(e), 0);
  const eth = (pick) => formatEth(mine.reduce((sum, e) => sum.add(pick(e)), ethers.constants.Zero));
  return (
    <>
      <SimpleGrid columns={{ base: 2, lg: 4 }} spacing={4} mb={3}>
        <Stat label="Events" value={mine.length} />
        <Stat label="Tickets sold" value={total((e) => e.sold)} note={`of ${total((e) => e.supply)}`} />
        <Stat label="First sales" value={eth((e) => e.price.mul(e.sold))} note="Before any refunds" />
        <Stat label="Resale royalties" value={eth((e) => e.resaleRoyalties)} />
      </SimpleGrid>
      <Text fontSize="sm" color="navy.500" mb={8}>All figures are read from the event contracts.</Text>
      <Withdrawals events={mine} />
      <Heading as="h2" size="md" mb={4}>Your events</Heading>
      <SimpleGrid columns={{ base: 1, sm: 2, lg: 3 }} spacing={6}>
        {mine.map((e) => (
          <EventCard key={e.address} event={e} to={`/organizer/${e.address}`}
            footer={<Text fontSize="sm" fontWeight={600} mt="auto" pt={2}>{e.sold} sold, {e.checkedIn} checked in</Text>} />
        ))}
      </SimpleGrid>
    </>
  );
}

export default function Organizer() {
  return (
    <Page title="Organizer" intro="Create events, follow sales and manage your gate team." action={<Button as={Link} to="/organizer/new">Create event</Button>}>
      <Ready wallet purpose="Connect the wallet you use to organize events."><Overview /></Ready>
    </Page>
  );
}
