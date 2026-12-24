import { useState } from "react";
import { Box, Button, Flex, FormControl, FormLabel, Input, Select, SimpleGrid } from "@chakra-ui/react";
import { Link, useSearchParams } from "react-router-dom";
import Sponsors from "../components/Sponsors";
import { EmptyState, EventCard, Page, RateNote, Ready } from "../components/ui";
import { TOKEN, isHidden } from "../config";
import { useChainPass } from "../context/ChainPass";
import { CATEGORIES, STATE } from "../lib/chain";

export default function Events() {
  const { events } = useChainPass();
  const [search, setSearch] = useState("");
  const [show, setShow] = useState("sale");
  const [city, setCity] = useState("");
  // In the address, so the home page can link to one type
  const [params, setParams] = useSearchParams();
  const type = params.get("type") || "";
  const types = CATEGORIES.filter((c) => c === type || (events || []).some((e) => e.category === c && !isHidden(e.id)));
  const cities = [...new Set((events || []).filter((e) => !isHidden(e.id)).map((e) => e.city).filter(Boolean))].sort();

  const text = search.trim().toLowerCase();
  const visible = (events || [])
    .filter((e) => e.state !== STATE.DRAFT && !isHidden(e.id))
    .filter((e) => show === "all" || e.onSale)
    .filter((e) => (!city || e.city === city) && (!type || e.category === type))
    .filter((e) => `${e.name} ${e.artist} ${e.place}`.toLowerCase().includes(text))
    .sort((a, b) => b.featured - a.featured || a.startsAt - b.startsAt);

  return (
    <>
    <Page band="events" title="Events" intro={`Prices are in ${TOKEN.name}. Remaining tickets are read live from the blockchain.`}>
      <Ready>
        <Flex gap={4} mb={8} direction={{ base: "column", sm: "row" }}>
          <FormControl maxW={{ sm: "340px" }}>
            <FormLabel>Search</FormLabel>
            <Input bg="surface" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Event, artist or city" />
          </FormControl>
          <FormControl maxW={{ sm: "200px" }}>
            <FormLabel>Show</FormLabel>
            <Select bg="surface" value={show} onChange={(e) => setShow(e.target.value)}>
              <option value="sale">On sale</option>
              <option value="all">All events</option>
            </Select>
          </FormControl>
          {cities.length > 1 && (
            <FormControl maxW={{ sm: "200px" }}>
              <FormLabel>City</FormLabel>
              <Select bg="surface" value={city} onChange={(e) => setCity(e.target.value)}>
                <option value="">All cities</option>
                {cities.map((c) => <option key={c}>{c}</option>)}
              </Select>
            </FormControl>
          )}
        </Flex>
        {types.length > 0 && (
          <Flex gap={2} mb={8} flexWrap="wrap" role="group" aria-label="Event type">
            {["", ...types].map((t) => <Button key={t} size="sm" borderRadius="full" variant={t === type ? "solid" : "outline"} aria-pressed={t === type} onClick={() => setParams(t ? { type: t } : {}, { replace: true })}>{t || "All types"}</Button>)}
          </Flex>
        )}
        {visible.length ? (
          <SimpleGrid columns={{ base: 1, sm: 2, lg: 3 }} spacing={6}>
            {visible.map((e) => <EventCard key={e.id} event={e} to={`/events/${e.id}`} />)}
          </SimpleGrid>
        ) : (
          <EmptyState title="No events found" action={<Button as={Link} to="/organizer/new">Request an event</Button>}>
            {text ? "Try another search." : "Nothing is on sale right now. Organizers can request the first event."}
          </EmptyState>
        )}
        <Box mt={6}><RateNote /></Box>
      </Ready>
    </Page>
    <Sponsors />
    </>
  );
}
