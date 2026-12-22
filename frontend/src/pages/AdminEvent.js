import { useState } from "react";
import { Box, Button, Flex, Heading, HStack, Input, Stack, Td, Text, Tr } from "@chakra-ui/react";
import { Link, useParams } from "react-router-dom";
import AdminOnly from "../components/AdminSignIn";
import { EventTables, MoneyStats } from "../components/EventReport";
import { Address, Card, Confirm, DataTable, EmptyState, Field, Notice, Page, Ready, StageBadge } from "../components/ui";
import { useChainPass } from "../context/ChainPass";
import { useEvent } from "../context/useEvent";
import { useSession } from "../context/useSession";
import { api } from "../lib/api";
import { STATE, clock, formatDate, loadTickets, percent, ticketNumber, ticketsContract } from "../lib/chain";
import { formatUsdt } from "../lib/money";

const REFUND_BATCH = 40;

const ACTIONS = {
  activate: { label: "Open sales", send: (c, id) => c.activateEvent(id), text: "Tickets go on sale now." },
  complete: { label: "Mark completed", send: (c, id) => c.completeEvent(id), text: "Do this only if the event took place. The time for problem reports starts now, and no money moves yet." },
  dispute: { label: "Pause payout", send: (c, id) => c.disputeEvent(id), text: "Stops the payout while you look into a problem." },
  release: { label: "Dismiss and allow payout", send: (c, id) => c.resolveDispute(id, false), text: "The event goes back to completed and can be settled." },
  refund: { label: "Refund ticket holders", send: (c, id) => c.resolveDispute(id, true), danger: true, text: "Final. The event becomes cancelled and all the money held for it goes back to ticket holders." },
  settle: { label: "Settle and pay out", send: (c, id) => c.settleEvent(id) },
  cancel: { label: "Cancel event", send: (c, id) => c.cancelEvent(id), danger: true, text: "Final. Sales stop and every ticket holder can collect a refund. Guests who already entered can collect one too." },
};

function available(event) {
  const now = clock();
  const opensAt = event.completedAt + event.disputeWindow;
  switch (event.state) {
    case STATE.DRAFT: return ["activate", "cancel"];
    case STATE.ACTIVE: return now >= event.endsAt ? ["complete", "cancel"] : ["cancel"];
    case STATE.COMPLETED: return now >= opensAt ? ["settle"] : ["dispute"];
    case STATE.DISPUTED: return ["release", "refund"];
    default: return [];
  }
}

const hint = (event) => ({
  [STATE.ACTIVE]: `You can mark it completed after it ends, ${formatDate(event.endsAt)}.`,
  [STATE.COMPLETED]: `Payout opens ${formatDate(event.completedAt + event.disputeWindow)}. Until then you can pause it.`,
  [STATE.DISPUTED]: "Payout is paused. Decide whether to release the money or refund ticket holders.",
  [STATE.CANCELLED]: "Ticket holders can collect refunds themselves. You can also send refunds for them and pay the network fee.",
  [STATE.SETTLED]: "Settled. No money is held for this event.",
}[event.state]);

function Controls({ event }) {
  const { transact } = useChainPass();
  const [asking, setAsking] = useState(null);
  const [busy, setBusy] = useState(false);
  const fee = event.ticketEscrow.mul(event.feeBps).div(10000).add(event.resaleFeeEscrow);

  const run = async (label, send) => {
    setBusy(true);
    await transact(label, send);
    setBusy(false);
  };
  const refundAll = () =>
    run("Send refunds", async (signer) => {
      const ids = (await loadTickets(event.id)).filter((t) => t.owner).slice(0, REFUND_BATCH).map((t) => t.id);
      return ticketsContract(signer).refundTickets(ids);
    });

  return (
    <Card>
      <HStack mb={3}><Heading as="h2" size="md">Status</Heading><StageBadge event={event} /></HStack>
      <Text mb={4}>{hint(event)}</Text>
      <HStack flexWrap="wrap" spacing={3}>
        {available(event).map((key, i) => (
          <Button key={key} isLoading={busy} variant={i === 0 && !ACTIONS[key].danger ? "solid" : "outline"} colorScheme={ACTIONS[key].danger ? "red" : "brand"} onClick={() => setAsking(ACTIONS[key])}>
            {ACTIONS[key].label}
          </Button>
        ))}
        {event.state === STATE.CANCELLED && event.escrow.gt(0) && <Button isLoading={busy} onClick={refundAll}>Send up to {REFUND_BATCH} refunds</Button>}
      </HStack>
      {asking && (
        <Confirm title={`${asking.label}?`} confirm={asking.label} danger={asking.danger} onClose={() => setAsking(null)}
          onConfirm={() => run(asking.label, (signer) => asking.send(ticketsContract(signer), event.id))}>
          {asking.text || (
            <Text>
              Final. {formatUsdt(event.escrow.sub(fee))} goes to <Address value={event.payout} /> and {formatUsdt(fee)} to the platform: {percent(event.feeBps)} of ticket sales plus resale fees.
            </Text>
          )}
        </Confirm>
      )}
    </Card>
  );
}

function Staff({ eventId }) {
  const { showError } = useChainPass();
  const { data, error, reload } = useSession(`/admin/events/${eventId}/staff`);
  const [name, setName] = useState("");
  const [created, setCreated] = useState(null);
  const [removing, setRemoving] = useState(null);

  const add = async (e) => {
    e.preventDefault();
    try {
      const { code } = await api.post(`/admin/events/${eventId}/staff`, { name });
      setCreated({ name, code });
      setName("");
      reload();
    } catch (err) {
      showError("Staff not added", err);
    }
  };
  const remove = async ({ id }) => {
    try {
      await api.post(`/admin/staff/${id}/remove`);
      reload();
    } catch (err) {
      showError("Staff not removed", err);
    }
  };

  return (
    <Card>
      <Heading as="h2" size="md">Gate staff</Heading>
      <Text color="navy.500" mt={1} mb={5}>Each person gets a code that only lets them check in tickets for this event. They don't need a wallet.</Text>
      <Flex as="form" onSubmit={add} gap={3} align="flex-end" maxW="520px">
        <Field label="Staff name"><Input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} autoComplete="off" /></Field>
        <Button type="submit" flexShrink={0} isDisabled={!name.trim()}>Add staff</Button>
      </Flex>
      {created && (
        <Box mt={5} bg="brand.50" borderRadius="10px" p={4}>
          <Text>Code for {created.name}:</Text>
          <Text fontFamily="mono" fontSize="xl" fontWeight={800} data-testid="staff-code">{created.code}</Text>
          <Text fontSize="sm" mt={1}>Copy it now. It is not shown again. If it is lost, remove this person and add them again.</Text>
        </Box>
      )}
      <Stack mt={5} spacing={2}>
        {error && <Notice status="error">{error}</Notice>}
        {data && !data.staff.length && <Text color="navy.500">No gate staff yet.</Text>}
        {(data?.staff || []).map((s) => (
          <Flex key={s.id} justify="space-between" align="center" bg="navy.50" borderRadius="10px" px={4} py={2}>
            <Text>{s.name}</Text>
            <Button size="sm" variant="ghost" colorScheme="red" onClick={() => setRemoving(s)}>Remove</Button>
          </Flex>
        ))}
      </Stack>
      {removing && (
        <Confirm title="Remove gate staff?" confirm="Remove" danger onClose={() => setRemoving(null)} onConfirm={() => remove(removing)}>
          {removing.name}'s code stops working at once.
        </Confirm>
      )}
    </Card>
  );
}

const RESULTS = { valid: "Valid", used: "Already used", invalid: "Invalid", unknown: "Cannot verify" };

function Scans({ eventId }) {
  const { data, error } = useSession(`/admin/events/${eventId}/scans`);
  return (
    <Card>
      <Heading as="h2" size="md" mb={4}>Scan record</Heading>
      {error && <Notice status="error">{error}</Notice>}
      {data && (!data.scans.length ? <Text color="navy.500">No scans yet.</Text> : (
        <DataTable head={["Time", "Ticket", "Result", "Staff", "Reason"]}>
          {data.scans.map((s) => (
            <Tr key={s.id}>
              <Td>{formatDate(s.at)}</Td><Td>{s.ticketId ? `#${ticketNumber(s.ticketId)}` : ""}</Td><Td>{RESULTS[s.result]}</Td><Td>{s.staff}</Td><Td>{s.reason}</Td>
            </Tr>
          ))}
        </DataTable>
      ))}
    </Card>
  );
}

function View({ session }) {
  const { id } = useParams();
  const event = useEvent();
  const { data, error } = useSession(`/admin/events/${id}/report`);
  if (!event) return <EmptyState title="Event not found" action={<Button as={Link} to="/admin">All events</Button>}>There is no event with this number.</EmptyState>;
  const reports = session.data.requests.find((r) => r.eventId === event.id)?.reports || [];
  return (
    <Stack spacing={6}>
      <Controls event={event} />
      {reports.length > 0 && (
        <Card borderColor="red.200">
          <Heading as="h2" size="md" mb={4}>Problems reported by ticket holders</Heading>
          <Stack spacing={4}>
            {reports.map((r) => (
              <Box key={r.ticketId}>
                <Text fontSize="sm" color="navy.500">Ticket #{ticketNumber(r.ticketId)}, <Address value={r.owner} />, {formatDate(r.at)}</Text>
                <Text overflowWrap="anywhere">{r.message}</Text>
              </Box>
            ))}
          </Stack>
        </Card>
      )}
      <MoneyStats event={event} />
      <Staff eventId={event.id} />
      <EventTables report={data} error={error} />
      <Scans eventId={event.id} />
    </Stack>
  );
}

function Titled() {
  const event = useEvent();
  return (
    <Page title={event?.name || "Event"} intro={event && `${formatDate(event.startsAt)}, ${event.venue}`} action={<Button as={Link} to="/admin" variant="outline">All events</Button>}>
      <Ready><AdminOnly>{(session) => <View session={session} />}</AdminOnly></Ready>
    </Page>
  );
}

export default Titled;
