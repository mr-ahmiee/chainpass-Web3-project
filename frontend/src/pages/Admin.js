import { useState } from "react";
import { Box, Button, Flex, Heading, HStack, Input, Select, SimpleGrid, Stack, Td, Text, Tr } from "@chakra-ui/react";
import { ethers } from "ethers";
import Activity from "../components/Activity";
import { DesignArt } from "../components/Art";
import AdminOnly from "../components/AdminSignIn";
import PlatformWallet from "../components/PlatformWallet";
import { Address, Card, Confirm, DataTable, EmptyState, EventCard, Field, Notice, Page, Price, Ready, Row, Stat, TxLink } from "../components/ui";
import { CHAIN, GAS, isHidden } from "../config";
import { useChainPass } from "../context/ChainPass";
import { useLive } from "../context/useEvent";
import { useSession } from "../context/useSession";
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
  const { transactOnServer, showError } = useChainPass();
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
    await transactOnServer("Approve event", `/admin/requests/${request.id}/approve`, { disputeWindow: Number(window) });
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
        {details.category && <Row label="Event type">{details.category}</Row>}
        {request.paidByPlatform ? <Row label="Payout">No wallet. You pay the organizer yourself</Row> : (
          <>
            <Row label="Payout wallet"><Address value={request.payout} /></Row>
            <Row label="Payout check">{request.payoutProof || "Not confirmed yet"}</Row>
          </>
        )}
      </Box>
      {late && <Box mt={3}><Notice status="warning">Check-in time has passed, so this can no longer be approved.</Notice></Box>}
      <HStack mt={4} flexWrap="wrap">
        {request.payoutProof ? <Button isDisabled={!rules || late} isLoading={busy || request.approving} loadingText="Approving" onClick={() => ask("approve")}>Approve</Button>
          : <Button variant="outline" isLoading={busy} onClick={() => ask("payout")}>Confirm payout address</Button>}
        <Button variant="ghost" colorScheme="red" isDisabled={busy} onClick={() => ask("reject")}>Reject</Button>
      </HStack>
      {dialog === "approve" && (
        <Confirm title={`Approve ${details.name}?`} confirm="Approve and open sales" onClose={close} onConfirm={approve}>
          <Text mb={4}>
            The ChainPass server wallet sends one transaction and pays its network fee. The platform fee is {percent(rules.feeBps)} of ticket sales and {percent(rules.resaleFeeBps)} of resales. Prices, times and the payout address are then fixed.
          </Text>
          <Field label="Time for problem reports before payout">
            <Select value={window} onChange={(e) => setWindow(e.target.value)}>
              {!WINDOWS.includes(rules.minWindow) && <option value={rules.minWindow}>{formatDuration(rules.minWindow)} (shortest)</option>}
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

/** The wallet that sends the admin's transactions. Its key stays on the server. */
function ServerWallet({ operator }) {
  if (!operator) return <Notice status="warning">The server wallet is not set up, so events cannot be approved or settled. See docs/ADMIN_SECURITY.md.</Notice>;
  const balance = Number(operator.balance);
  return (
    <Stack spacing={3}>
      {balance < CHAIN.lowBalance && <Notice status="warning">The server wallet is almost out of {GAS}. Send it some {GAS} on {CHAIN.name}, or admin actions will fail.</Notice>}
      {!(operator.isManager && operator.isSettler) && <Notice status="warning">The server wallet is missing a role in the contract, so some actions will be refused.</Notice>}
      <Text fontSize="sm" color="navy.500">Admin actions are sent by the server wallet <Address value={operator.address} />, which has {balance.toFixed(CHAIN.testnet ? 4 : 6)} {GAS} for network fees.</Text>
    </Stack>
  );
}

function AuditLog() {
  const { data, error } = useSession("/admin/audit");
  const { events } = useChainPass();
  const name = (id) => events?.find((e) => e.id === id)?.name || `Event #${id}`;
  return (
    <Card>
      <Heading as="h2" size="md" mb={1}>Audit history</Heading>
      <Text color="navy.500" mb={4}>Every sign-in and admin action, kept by the server. Newest first.</Text>
      {error && <Notice status="error">{error}</Notice>}
      {data && (
        <DataTable head={["Time", "Action", "About", "By", "Transaction"]}>
          {data.audit.map((a) => (
            <Tr key={a.id}>
              <Td>{formatDate(a.at)}</Td><Td textTransform="capitalize">{a.action}</Td><Td whiteSpace="normal" minW="220px">{[a.eventId && name(a.eventId), a.detail].filter(Boolean).join(": ")}</Td><Td>{a.actor}</Td><Td><TxLink hash={a.txHash} /></Td>
            </Tr>
          ))}
        </DataTable>
      )}
    </Card>
  );
}

function Dashboard({ session }) {
  const events = useChainPass().events.filter((e) => !isHidden(e.id));
  const { data: rules } = useLive(loadRules, "rules");
  const { data, error, reload } = session;
  const pending = data.requests.filter((r) => r.status === "pending");
  const sum = (key) => events.reduce((total, e) => total.add(e[key]), ethers.constants.Zero);
  const count = (key) => events.reduce((total, e) => total + e[key], 0);
  const signOut = async () => {
    await api.post("/admin/logout").catch(() => {});
    reload();
  };
  const byEvent = new Map(data.requests.filter((r) => r.eventId).map((r) => [r.eventId, r]));
  return (
    <Stack spacing={10}>
      {error && <Notice status="error">{error}</Notice>}
      <Box>
        <Flex justify="space-between" align="center" gap={3} mb={4} flexWrap="wrap">
          <Text>Signed in as <Text as="span" fontWeight={700}>{data.email}</Text></Text>
          <Button size="sm" variant="outline" onClick={signOut}>Sign out</Button>
        </Flex>
        <SimpleGrid columns={{ base: 2, lg: 4 }} spacing={4} mb={4}>
          <Stat label="NFT tickets sold" value={count("sold")} note={`In ${events.length} ${events.length === 1 ? "event" : "events"}`} />
          <Stat label="Held in escrow" value={formatUsdt(sum("escrow"))} />
          <Stat label="Resales" value={count("resaleCount")} note={formatUsdt(sum("resaleVolume"))} />
          <Stat label="Checked in" value={data.requests.reduce((n, r) => n + (isHidden(r.eventId) ? 0 : r.checkedIn), 0)} />
        </SimpleGrid>
        <ServerWallet operator={data.operator} />
      </Box>
      <PlatformWallet platform={data.platform} escrow={sum("escrow")} reload={reload} />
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
                      <Text>{e.sold} of {e.supply} sold</Text>
                      <Text>{formatUsdt(e.escrow)} in escrow</Text>
                      {reports > 0 && <Text color="red.700">{reports} {reports === 1 ? "problem" : "problems"} reported</Text>}
                    </Flex>
                  } />
              );
            })}
          </SimpleGrid>
        )}
      </Box>
      <Box>
        <Heading as="h2" size="md" mb={4}>Latest sales and resales</Heading>
        <Activity limit={8} />
      </Box>
      <AuditLog />
    </Stack>
  );
}

export default function Admin() {
  return (
    <Page title="ChainPass admin" intro="Approve events, follow the money, and settle or cancel events.">
      <Ready><AdminOnly>{(session) => <Dashboard session={session} />}</AdminOnly></Ready>
    </Page>
  );
}
