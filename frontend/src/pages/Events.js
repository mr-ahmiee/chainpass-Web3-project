import { useState } from "react";
import { Button, Flex, FormControl, FormLabel, Input, Select, SimpleGrid } from "@chakra-ui/react";
import { Link } from "react-router-dom";
import { EmptyState, EventCard, Page, Ready } from "../components/ui";
import { useChainPass } from "../context/ChainPass";
import { STAGE } from "../lib/chain";

export default function Events() {
  const { events } = useChainPass();
  const [search, setSearch] = useState("");
  const [show, setShow] = useState("sale");

  const text = search.trim().toLowerCase();
  const visible = (events || [])
    .filter((e) => e.stage !== STAGE.PREP)
    .filter((e) => show === "all" || e.stage === STAGE.ACTIVE)
    .filter((e) => `${e.name} ${e.venue}`.toLowerCase().includes(text))
    .sort((a, b) => a.date - b.date);

  return (
    <Page title="Events" intro="Every listing is read live from the blockchain.">
      <Ready>
        <Flex gap={4} mb={8} direction={{ base: "column", sm: "row" }}>
          <FormControl maxW={{ sm: "340px" }}>
            <FormLabel>Search</FormLabel>
            <Input bg="white" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Event or venue" />
          </FormControl>
          <FormControl maxW={{ sm: "200px" }}>
            <FormLabel>Show</FormLabel>
            <Select bg="white" value={show} onChange={(e) => setShow(e.target.value)}>
              <option value="sale">On sale</option>
              <option value="all">All events</option>
            </Select>
          </FormControl>
        </Flex>
        {visible.length ? (
          <SimpleGrid columns={{ base: 1, sm: 2, lg: 3 }} spacing={6}>
            {visible.map((e) => <EventCard key={e.address} event={e} to={`/events/${e.address}`} />)}
          </SimpleGrid>
        ) : (
          <EmptyState title="No events found" action={<Button as={Link} to="/organizer/new">Create an event</Button>}>
            {text ? "Try another search." : "Nothing is on sale right now. Organizers can create the first event."}
          </EmptyState>
        )}
      </Ready>
    </Page>
  );
}
