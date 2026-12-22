import { useState } from "react";
import { Box, Button, Flex, Heading, HStack, Input, Select, SimpleGrid, Stack, Text } from "@chakra-ui/react";
import { DesignArt } from "../components/Art";
import AdminOnly from "../components/AdminSignIn";
import { Address, Card, Confirm, EmptyState, EventCard, Field, Notice, Page, Price, Ready, Row } from "../components/ui";
import { useChainPass } from "../context/ChainPass";
import { useLive } from "../context/useEvent";
import { api } from "../lib/api";
import { TIERS, clock, formatDate, formatDuration, percent, ticketsContract } from "../lib/chain";
import { formatUsdt } from "../lib/money";

const DAY = 86400;
const WINDOWS = [DAY, 3 * DAY, 7 * DAY, 14 * DAY, 30 * DAY];

async function loadRules() {
  const contract = ticketsContract();
  const [minWindow, feeBps, resaleFeeBps] = await Promise.all([contract.minDisputeWindow(), contract.defaultFeeBps(), contract.defaultResaleFeeBps()]);
  return { minWindow: minWindow.toNumber(), feeBps, resaleFeeBps };
}

function Request({ request, rules, reload }) {
  const { transact, showError } = useChainPass();
  const [dialog, setDialog] = useState(null);
  const [text, setText] = useState("");
  const [window, setWindow] = useState(String(3 * DAY));
  const [busy, setBusy] = useState(false);
  const { details, terms } = request;
  const types = [{ price: terms.price, supply: terms.supply }, ...terms.tiers];
  const late = terms.checkInAt <= clock();
  const close = () => setDialog(null);

  const approve = async () => {
    setBusy(true);
    await transact("Approve event", (signer) =>
      ticketsContract(signer).createTieredEvent(
        { ...terms, payout: request.payout, disputeWindow: Number(window), detailsHash: request.detailsHash }, terms.tiers.map((t) => ({ ...t, sold: 0 })), true));
    await reload();
    setBusy(false);
  };
  const post = async (action, body) => {
    setBusy(true);
    try {
      await api.post(`/admin/requests/${request.id}/${action}`, body);
      await reload();
    } catch (error) {
      showError("Not saved", error);
    }
    setBusy(false);
  };
  const ask = (type) => { setText(""); setDialog(type); };

  return (
    <Card data-request={request.id}>
      <Heading as="h3" size="sm" overflowWrap="anywhere">{details.name}</Heading>
      <Text fontSize="sm" color="navy.500" mb={3}>From {request.organizer}, sent {formatDate(request.createdAt)}</Text>
      {details.description && <Text fontSize="sm" mb={3} whiteSpace="pre-wrap" noOfLines={6}>{details.description}</Text>}
      <SimpleGrid columns={3} spacing={2} mb={3}>
        {types.map((t, i) => <DesignArt key={i} event={{ ...details, id: request.id }} tier={i} />)}
      </SimpleGrid>
      {details.poster && <Text fontSize="sm" mb={2}>The organizer uploaded this poster and confirmed they may use it. Reject it if it shows a person, brand or logo they cannot speak for.</Text>}
      <Box as="dl" fontSize="sm">
        {details.artist && <Row label="Artist">{details.artist}</Row>}
        <Row label="Venue">{[details.venue, details.city].filter(Boolean).join(", ")}</Row>
        <Row label="Check-in, start, end">{[terms.checkInAt, details.startsAt, terms.endsAt].map((t) => formatDate(t)).join(" / ")}</Row>
        {types.map((t, i) => <Row key={i} label={types.length > 1 ? `${TIERS[i]} tickets` : "Tickets"}>{t.supply} at <Price inline value={t.price} /></Row>)}
        <Row label="Resale">{terms.maxResalePrice === "0" ? "Not allowed" : `${formatUsdt(terms.minResalePrice)} to ${formatUsdt(terms.maxResalePrice)}, ${percent(terms.royaltyBps)} royalty`}</Row>
        <Row label="Payout wallet"><Address value={request.payout} /></Row>
        <Row label="Payout check">{request.payoutProof || "Not confirmed yet"}</Row>
      </Box>
      {late && <Box mt={3}><Notice status="warning">Check-in time has passed, so this can no longer be approved.</Notice></Box>}
      <HStack mt={4} flexWrap="wrap">
        {request.payoutProof ? <Button isDisabled={!rules || late} isLoading={busy} onClick={() => ask("approve")}>Approve</Button>
          : <Button variant="outline" isLoading={busy} onClick={() => ask("payout")}>Confirm payout address</Button>}
        <Button variant="ghost" colorScheme="red" isDisabled={busy} onClick={() => ask("reject")}>Reject</Button>
      </HStack>
      {dialog === "approve" && (
        <Confirm title={`Approve ${details.name}?`} confirm="Approve and open sales" onClose={close} onConfirm={approve}>
          <Text mb={4}>
            Your wallet sends one transaction and you pay its network fee. The platform fee is {percent(rules.feeBps)} of ticket sales and {percent(rules.resaleFeeBps)} of resales. Prices, times and the payout address are then fixed.
          </Text>
          <Field label="Time for problem reports before payout">
            <Select value={window} onChange={(e) => setWindow(e.target.value)}>
              {!WINDOWS.includes(rules.minWindow) && <option value={rules.minWindow}>{formatDuration(rules.minWindow)} (shortest, for demos)</option>}
              {WINDOWS.filter((w) => w >= rules.minWindow).map((w) => <option key={w} value={w}>{formatDuration(w)}</option>)}
            </Select>
          </Field>
        </Confirm>
      )}
      {dialog === "payout" && (
        <Confirm title="Confirm payout address?" confirm="Confirm address" isDisabled={text.trim().length < 10} onClose={close} onConfirm={() => post("confirm-payout", { note: text })}>
          <Text mb={4}>Only do this if you checked <Address value={request.payout} /> with the organizer directly. A wrong address loses their money for good.</Text>
          <Field label="How you checked it" help="At least 10 characters. Kept in the audit record."><Input value={text} onChange={(e) => setText(e.target.value)} /></Field>
        </Confirm>
      )}
      {dialog === "reject" && (
        <Confirm title={`Reject ${details.name}?`} confirm="Reject" danger isDisabled={!text.trim()} onClose={close} onConfirm={() => post("reject", { reason: text })}>
          <Field label="Reason" help="The organizer sees this."><Input value={text} onChange={(e) => setText(e.target.value)} /></Field>
        </Confirm>
      )}
    </Card>
  );
}

function Dashboard({ session }) {
  const { events } = useChainPass();
  const { data: rules } = useLive(loadRules, "rules");
  const { data, error, reload } = session;
  const pending = data.requests.filter((r) => r.status === "pending");
  const byEvent = new Map(data.requests.filter((r) => r.eventId).map((r) => [r.eventId, r]));
  return (
    <Stack spacing={10}>
      {error && <Notice status="error">{error}</Notice>}
      <Box>
        <Heading as="h2" size="md" mb={4}>Waiting for approval</Heading>
        {pending.length ? <SimpleGrid columns={{ base: 1, lg: 2 }} spacing={6}>{pending.map((r) => <Request key={r.id} request={r} rules={rules} reload={reload} />)}</SimpleGrid>
          : <Text color="navy.500">No requests are waiting.</Text>}
      </Box>
      <Box>
        <Heading as="h2" size="md" mb={4}>Events</Heading>
        {!events.length ? <EmptyState title="No events yet">Events appear here after you approve a request.</EmptyState> : (
          <SimpleGrid columns={{ base: 1, sm: 2, lg: 3 }} spacing={6}>
            {[...events].reverse().map((e) => {
              const reports = byEvent.get(e.id)?.reports.length || 0;
              return (
                <EventCard key={e.id} event={e} to={`/admin/events/${e.id}`}
                  footer={
                    <Flex mt="auto" pt={2} gap={3} fontSize="sm" fontWeight={600} flexWrap="wrap">
                      <Text>{formatUsdt(e.escrow)} in escrow</Text>
                      {reports > 0 && <Text color="red.700">{reports} {reports === 1 ? "problem" : "problems"} reported</Text>}
                    </Flex>
                  } />
              );
            })}
          </SimpleGrid>
        )}
      </Box>
    </Stack>
  );
}

export default function Admin() {
  return (
    <Page title="ChainPass admin" intro="Approve events, manage gate staff, and settle or cancel events.">
      <Ready><AdminOnly>{(session) => <Dashboard session={session} />}</AdminOnly></Ready>
    </Page>
  );
}
