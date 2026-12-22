import { useCallback, useState } from "react";
import { Box, Button, Flex, Heading, Link, Spinner, Stack, Text } from "@chakra-ui/react";
import { Link as RouterLink } from "react-router-dom";
import QrCamera from "../components/QrCamera";
import { Address, Card, EmptyState, Notice, Page, Ready, Stat } from "../components/ui";
import { explorerTx } from "../config";
import { useChainPass } from "../context/ChainPass";
import { useEvent } from "../context/useEvent";
import { useTickets } from "../context/useTickets";
import { STAGE, TICKET, eventContract, formatDate, isUserRejection, readProvider, sameAddress } from "../lib/chain";
import { checkEntryCode, failedCheck } from "../lib/qr";

// Green is only ever used for a check-in the blockchain has confirmed
const LOOK = {
  valid: { title: "VALID", mark: "✓", bg: "green.700" },
  used: { title: "ALREADY USED", mark: "✕", bg: "red.700" },
  invalid: { title: "INVALID", mark: "✕", bg: "red.700" },
  unknown: { title: "CANNOT VERIFY", mark: "?", bg: "orange.700" },
  ready: { title: "READY TO CHECK IN", mark: "", bg: "navy.700" },
};

// Decides what to show when a check-in transaction did not finish normally
async function resolveFailure(error, hash, scan, eventAddress) {
  if (isUserRejection(error)) return { ...scan, note: "You declined the request. The ticket is not checked in." };
  if (!hash) return failedCheck(error, scan.code, eventAddress);
  const receipt = await readProvider.getTransactionReceipt(hash).catch(() => null);
  if (receipt?.status === 1) return { ...scan, kind: "valid", hash };
  if (receipt) return checkEntryCode(scan.text, eventAddress);
  return {
    ...scan, kind: "unknown", hash,
    reason: "The check-in was sent but not confirmed. Look for this ticket under recent check-ins before you decide.",
  };
}

function Result({ scan, event, busy, onRedeem, onNext }) {
  const { title, mark, bg } = LOOK[scan.kind];
  return (
    <Box role="alert" data-result={scan.kind} bg={bg} color="white" borderRadius="20px" p={{ base: 6, md: 8 }} textAlign="center">
      {mark && <Text fontSize="6xl" lineHeight={1} fontWeight={800} aria-hidden="true">{mark}</Text>}
      <Heading as="h2" fontSize={{ base: "3xl", md: "5xl" }}>{title}</Heading>
      <Text mt={2} fontSize="lg">
        {scan.kind === "valid" ? "Checked in. Let them in."
          : scan.kind === "ready" ? "Do not let them in yet. Check in the ticket first."
          : scan.kind === "used" ? "This ticket has already been checked in. Do not let them in."
          : scan.reason}
      </Text>
      {scan.kind === "invalid" && <Text fontWeight={700}>Do not let them in with this code.</Text>}
      {scan.code && scan.kind !== "invalid" && (
        <Stack mt={5} spacing={1} bg="blackAlpha.300" borderRadius="12px" p={4} fontSize="md">
          <Text fontWeight={700} overflowWrap="anywhere">{event.name}</Text>
          <Text>Ticket #{scan.code.ticketId}</Text>
          {scan.holder && <Text>Owner <Box as="span" sx={{ a: { color: "white", textDecoration: "underline" } }}><Address value={scan.holder} /></Box></Text>}
          {scan.usedAt > 0 && <Text>Used {formatDate(scan.usedAt)}</Text>}
          {scan.hash && explorerTx(scan.hash) && <Link href={explorerTx(scan.hash)} isExternal textDecoration="underline">View transaction</Link>}
        </Stack>
      )}
      {scan.kind === "unknown" && (
        <Text mt={4} fontSize="sm">Reconnect and scan again. If you stay offline, follow the organizer's fallback: hold the guest aside and call the organizer.</Text>
      )}
      {scan.note && <Text mt={4} fontWeight={700}>{scan.note}</Text>}
      <Stack mt={6} spacing={3}>
        {scan.kind === "ready" && (
          <Button size="lg" h="64px" fontSize="xl" bg="white" color="navy.900" _hover={{ bg: "navy.50" }} onClick={onRedeem} isLoading={busy} loadingText="Checking in">Check in ticket</Button>
        )}
        <Button size="lg" variant={scan.kind === "ready" ? "ghost" : "solid"} bg={scan.kind === "ready" ? "transparent" : "white"}
          color={scan.kind === "ready" ? "white" : "navy.900"} _hover={{ opacity: 0.85 }} onClick={onNext} isDisabled={busy}>
          {scan.kind === "ready" ? "Scan a different ticket" : "Scan next ticket"}
        </Button>
      </Stack>
    </Box>
  );
}

function GateScreen({ event }) {
  const { account, transact } = useChainPass();
  const { tickets, error } = useTickets([event.address]);
  const [scan, setScan] = useState(null);
  const [checking, setChecking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [rejected, setRejected] = useState([]);

  const show = useCallback((result) => {
    setScan(result);
    if (["used", "invalid", "unknown"].includes(result.kind)) {
      setRejected((list) => [{ kind: result.kind, ticketId: result.code?.ticketId, time: Date.now() / 1000 }, ...list].slice(0, 10));
    }
  }, []);

  const onScan = useCallback(async (text) => {
    setChecking(true);
    const result = await checkEntryCode(text, event.address);
    show({ ...result, text });
    setChecking(false);
  }, [event.address, show]);

  const redeem = async () => {
    setBusy(true);
    // Drop any note from an earlier attempt, so it can't contradict the new result
    const { note, ...current } = scan;
    setScan(current);
    const { ticketId, nonce, expiry, signature } = scan.code;
    let failure = null;
    const receipt = await transact(
      `Check in ticket #${ticketId}`,
      (signer) => eventContract(event.address, signer).redeemTicket(ticketId, nonce, expiry, signature),
      { onError: async (e, hash) => { failure = await resolveFailure(e, hash, current, event.address); } }
    );
    if (receipt) show({ ...current, kind: "valid", hash: receipt.transactionHash });
    else if (failure) show({ ...failure, text: scan.text });
    setBusy(false);
  };

  const entries = (tickets || []).filter((t) => t.status === TICKET.USED && t.scanner).sort((a, b) => b.usedAt - a.usedAt);

  return (
    <Stack spacing={6} maxW="640px" mx="auto">
      {event.stage !== STAGE.CHECKIN ? (
        <Notice status="warning">Check-in is not open for this event. The organizer opens it from the event's page.</Notice>
      ) : checking ? (
        <Card textAlign="center" py={16} role="status"><Spinner size="xl" color="brand.500" /><Text mt={4} fontWeight={700}>Checking the ticket on the blockchain</Text></Card>
      ) : scan ? (
        <Result scan={scan} event={event} busy={busy} onRedeem={redeem} onNext={() => setScan(null)} />
      ) : <QrCamera onScan={onScan} />}

      <Flex gap={4}>
        <Box flex="1"><Stat label="Checked in" value={event.checkedIn} note="All gates, from the contract" /></Box>
        <Box flex="1"><Stat label="Still to arrive" value={event.sold - event.used} /></Box>
      </Flex>

      <Card>
        <Heading as="h2" size="sm" mb={3}>Recent check-ins</Heading>
        {error && <Notice status="warning">This list may be out of date. {error}</Notice>}
        {!entries.length && !error && <Text color="navy.500">{tickets ? "No one has been checked in yet." : "Loading check-ins"}</Text>}
        <Stack spacing={2}>
          {entries.slice(0, 8).map((t) => (
            <Flex key={t.id} justify="space-between" gap={3} fontSize="sm">
              <Text fontWeight={700}>Ticket #{t.id}</Text>
              <Text color="navy.500">{sameAddress(t.scanner, account) ? "You" : "Another gate"}, {formatDate(t.usedAt)}</Text>
            </Flex>
          ))}
        </Stack>
      </Card>

      {rejected.length > 0 && (
        <Card>
          <Heading as="h2" size="sm">Turned away on this device</Heading>
          <Text fontSize="sm" color="navy.500" mb={3}>Not stored on the blockchain. Clears when you leave this page.</Text>
          <Stack spacing={2}>
            {rejected.map((r, i) => (
              <Flex key={rejected.length - i} justify="space-between" fontSize="sm">
                <Text fontWeight={700}>{r.ticketId === undefined ? "Unknown code" : `Ticket #${r.ticketId}`}</Text>
                <Text color="navy.500">{LOOK[r.kind].title}, {formatDate(r.time, { timeStyle: "short" })}</Text>
              </Flex>
            ))}
          </Stack>
        </Card>
      )}
    </Stack>
  );
}

function Assigned() {
  const event = useEvent();
  if (!event?.mine?.isScanner) {
    return (
      <EmptyState title="You are not gate staff for this event" action={<Button as={RouterLink} to="/gate">Your events</Button>}>
        Ask the organizer to add this wallet as gate staff.
      </EmptyState>
    );
  }
  return <GateScreen event={event} />;
}

export default function Scanner() {
  const event = useEvent();
  return (
    <Page title={event ? event.name : "Gate check-in"} intro="Scan each guest's QR code, then check them in.">
      <Ready wallet purpose="Connect the wallet the organizer added as gate staff."><Assigned /></Ready>
    </Page>
  );
}
