import { useState } from "react";
import { Box, Button, Flex, Heading, HStack, SimpleGrid, Stack, Text } from "@chakra-ui/react";
import { Link } from "react-router-dom";
import { DesignArt } from "../components/Art";
import OrganizerSignIn from "../components/OrganizerSignIn";
import { Address, Card, EmptyState, EventCard, Loading, Notice, Page, Pill, Price } from "../components/ui";
import { useChainPass } from "../context/ChainPass";
import { useSession } from "../context/useSession";
import { api } from "../lib/api";
import { TIERS, formatDate, sameAddress, shortAddress } from "../lib/chain";

function PayoutProof({ request, reload }) {
  const { account, connect, getSigner, showError } = useChainPass();
  const [busy, setBusy] = useState(false);
  const sign = async () => {
    setBusy(true);
    try {
      const { message } = await api.get(`/organizer/requests/${request.id}/payout-message`);
      await api.post(`/organizer/requests/${request.id}/payout-proof`, { signature: await (await getSigner()).signMessage(message) });
      await reload();
    } catch (error) {
      showError("Payout address not confirmed", error);
    }
    setBusy(false);
  };
  if (request.payoutProof) return <Text fontSize="sm" color="green.700" fontWeight={600}>Payout address confirmed. Waiting for ChainPass to review.</Text>;
  return (
    <Box bg="orange.50" borderRadius="10px" p={4}>
      <Text fontWeight={700}>Confirm the payout address</Text>
      <Text fontSize="sm" mt={1} mb={3}>
        Sign with that wallet to prove it is yours. There is no network fee. If the wallet belongs to an exchange or someone else, ask ChainPass to confirm it another way.
      </Text>
      {!account ? <Button size="sm" onClick={() => connect()}>Connect wallet</Button> : sameAddress(account, request.payout) ? (
        <Button size="sm" onClick={sign} isLoading={busy}>Sign to confirm</Button>
      ) : <Text fontSize="sm" fontWeight={600}>Switch your wallet to {shortAddress(request.payout)} to sign.</Text>}
    </Box>
  );
}

const STATUS = { pending: ["Waiting for approval", "orange"], rejected: ["Not approved", "red"] };

function Request({ request, reload }) {
  const [label, colorScheme] = STATUS[request.status];
  return (
    <Card data-request={request.id}>
      <Flex justify="space-between" gap={3} mb={3}>
        <Heading as="h3" size="sm" overflowWrap="anywhere">{request.details.name}</Heading>
        <Pill colorScheme={colorScheme} flexShrink={0}>{label}</Pill>
      </Flex>
      <SimpleGrid columns={3} spacing={2} mb={3}>
        {[request.terms, ...request.terms.tiers].map((_, i) => <DesignArt key={i} event={{ ...request.details, id: request.id }} tier={i} />)}
      </SimpleGrid>
      <Text fontSize="sm" color="navy.500">{formatDate(request.details.startsAt)}, {request.details.venue}</Text>
      <Text fontSize="sm" color="navy.500" mb={4}>
        {[request.terms, ...request.terms.tiers].map((t, i) => <Text as="span" key={i}>{t.supply} {request.terms.tiers.length ? TIERS[i] : "tickets"} at <Price inline value={t.price} />. </Text>)}Payout to <Address value={request.payout} />
      </Text>
      {request.status === "rejected" ? <Notice status="error">{request.reason}</Notice> : <PayoutProof request={request} reload={reload} />}
    </Card>
  );
}

function Dashboard({ session }) {
  const { events, loadError } = useChainPass();
  const { data, error, reload } = session;
  const live = data.requests.filter((r) => r.eventId);
  const open = data.requests.filter((r) => !r.eventId);
  if (!data.requests.length) {
    return <EmptyState title="No events yet" action={<Button as={Link} to="/organizer/new">Request an event</Button>}>Send your event to ChainPass. It goes on sale once it is approved.</EmptyState>;
  }
  return (
    <Stack spacing={8}>
      {error && <Notice status="error">{error}</Notice>}
      {open.length > 0 && (
        <Box>
          <Heading as="h2" size="md" mb={4}>Requests</Heading>
          <SimpleGrid columns={{ base: 1, lg: 2 }} spacing={6}>{open.map((r) => <Request key={r.id} request={r} reload={reload} />)}</SimpleGrid>
        </Box>
      )}
      {live.length > 0 && (
        <Box>
          <Heading as="h2" size="md" mb={4}>Your events</Heading>
          {!events ? (loadError ? <Notice status="error">{loadError}</Notice> : <Loading />) : (
            <SimpleGrid columns={{ base: 1, sm: 2, lg: 3 }} spacing={6}>
              {live.map((r) => ({ ...r, event: events.find((e) => e.id === r.eventId) })).filter((r) => r.event).map(({ event, checkedIn }) => (
                <EventCard key={event.id} event={event} to={`/organizer/events/${event.id}`}
                  footer={<Text fontSize="sm" fontWeight={600} mt="auto" pt={2}>{event.sold} sold, {checkedIn} checked in</Text>} />
              ))}
            </SimpleGrid>
          )}
        </Box>
      )}
    </Stack>
  );
}

export default function Organizer() {
  const session = useSession("/organizer");
  const signOut = async () => {
    await api.post("/organizer/logout").catch(() => {});
    session.reload();
  };
  return (
    <Page title="Organizer" intro="Request events, follow sales and see where the money is."
      action={session.status === "ready" && (
        <HStack>
          <Button variant="ghost" onClick={signOut}>Sign out {session.data.username}</Button>
          <Button as={Link} to="/organizer/new">Request event</Button>
        </HStack>
      )}>
      {session.status === "loading" && <Loading label="Loading your events" />}
      {session.status === "error" && <EmptyState title="Your events could not be loaded" action={<Button onClick={session.reload}>Try again</Button>}>{session.error}</EmptyState>}
      {session.status === "out" && <OrganizerSignIn onDone={session.reload} />}
      {session.status === "ready" && <Dashboard session={session} />}
    </Page>
  );
}
