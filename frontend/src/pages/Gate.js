import { useCallback, useRef, useState } from "react";
import { Box, Button, Heading, Input, SimpleGrid, Stack, Text } from "@chakra-ui/react";
import QrCamera from "../components/QrCamera";
import { Card, Field, Loading, Notice, Page } from "../components/ui";
import { useChainPass } from "../context/ChainPass";
import { useSession } from "../context/useSession";
import { api } from "../lib/api";
import { errorMessage, formatDate, ticketNumber } from "../lib/chain";

function SignIn({ onDone }) {
  const [code, setCode] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.post("/gate/login", { code });
      await onDone();
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };
  return (
    <Card as="form" onSubmit={submit} maxW="440px" mx="auto">
      <Stack spacing={5}>
        <Field label="Staff code" help="The event's organizer gives you this code. It works for one event. You don't need a wallet.">
          <Input fontFamily="mono" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="XXXX-XXXX-XXXX-XXXX" autoComplete="off" spellCheck={false} />
        </Field>
        {error && <Notice status="error">{error}</Notice>}
        <Button type="submit" isDisabled={!code.trim()} isLoading={busy}>Start checking tickets</Button>
      </Stack>
    </Card>
  );
}

const SCREENS = {
  valid: { title: "VALID", color: "green.700", text: "Checked in. Let them in." },
  exit: { title: "WENT OUT", color: "blue.700", text: "Saved. This ticket can come back in once." },
  used: { title: "ALREADY USED", color: "red.700", text: "Do not let them in on this ticket." },
  invalid: { title: "INVALID", color: "red.700", text: "Do not let them in on this ticket." },
  unknown: { title: "CANNOT VERIFY", color: "orange.700", text: "The ticket was not confirmed. Try again, or follow the event's fallback procedure." },
};

const WHAT = { in: "came in", out: "went out", back: "came back in" };

function Result({ outcome, onRetry, onNext, busy }) {
  const leaving = outcome.direction === "out";
  const screen = { ...SCREENS[outcome.result] };
  if (outcome.back) screen.text = "Welcome back. Let them in.";
  if (leaving && outcome.result === "invalid") screen.text = "No exit was saved for this ticket.";
  if (leaving && outcome.result === "unknown") screen.text = "No exit was saved. Try again before they leave.";
  return (
    <Box className="ink" data-result={outcome.result} role="alert" bg={screen.color} color="white" borderRadius="20px" p={{ base: 6, md: 10 }} textAlign="center">
      <Heading as="h2" fontSize={{ base: "4xl", md: "6xl" }}>{screen.title}</Heading>
      <Text fontSize="xl" fontWeight={700} mt={3}>{screen.text}</Text>
      {outcome.reason && <Text mt={3}>{outcome.reason}</Text>}
      {outcome.ticketId && <Text mt={3}>Ticket #{ticketNumber(outcome.ticketId)}</Text>}
      {outcome.result === "used" && <Text>Went in {formatDate(outcome.at)}, and no exit was scanned since.</Text>}
      <Stack mt={8} spacing={3} align="center">
        {outcome.result === "unknown" && <Button size="lg" bg="white" color="navy.900" onClick={onRetry} isLoading={busy}>Try again</Button>}
        <Button size="lg" variant={outcome.result === "unknown" ? "outline" : "solid"} bg={outcome.result === "unknown" ? "transparent" : "white"}
          color={outcome.result === "unknown" ? "white" : "navy.900"} _hover={{ opacity: 0.9 }} onClick={onNext} isDisabled={busy}>
          Scan next ticket
        </Button>
      </Stack>
    </Box>
  );
}

function Scanner({ session }) {
  const { reload } = session;
  const [outcome, setOutcome] = useState(null);
  const [busy, setBusy] = useState(false);
  const [started, setStarted] = useState(false);
  const [direction, setDirection] = useState("in");
  const current = useRef(null);

  const check = useCallback(async () => {
    setBusy(true);
    try {
      setOutcome({ ...(await api.post("/gate/scan", current.current)), direction: current.current.direction });
    } catch (error) {
      // Only a clear answer from the server may say anything else about a ticket
      setOutcome({ ...(error.status === 400 ? { result: "invalid", reason: "This is not a ChainPass entry QR code." } : { result: "unknown", reason: errorMessage(error) }), direction: current.current.direction });
    }
    setBusy(false);
    reload();
  }, [reload]);

  const onScan = useCallback((code) => {
    setStarted(true);
    // Trying again sends the same reference, so a lost reply is not mistaken for a second entry
    current.current = { code, scanId: crypto.randomUUID(), direction };
    check();
  }, [check, direction]);

  if (outcome) return <Result outcome={outcome} busy={busy} onRetry={check} onNext={() => setOutcome(null)} />;
  if (busy) return <Loading label="Checking ticket" />;
  return (
    <Box>
      <SimpleGrid columns={2} spacing={2} mb={3} p={1.5} bg="navy.100" borderRadius="14px" role="group" aria-label="Direction">
        {[["in", "Coming in"], ["out", "Going out"]].map(([key, label]) => (
          <Button key={key} className={direction === key ? "ink" : undefined} h="52px" fontSize="lg" variant={direction === key ? "solid" : "ghost"} bg={direction === key ? (key === "in" ? "green.700" : "orange.700") : "transparent"} color={direction === key ? "white" : "navy.700"}
            _hover={{ opacity: 0.9 }} aria-pressed={direction === key} onClick={() => setDirection(key)}>{label}</Button>
        ))}
      </SimpleGrid>
      <Text mb={4} fontSize="sm" color="navy.600">
        {direction === "in" ? "Scan each guest who enters. A ticket that is already inside is refused."
          : "Scan a guest who steps out and wants to come back, as they walk out. Without this scan, their ticket stays used."}
      </Text>
      <QrCamera key={direction} onScan={onScan} autoStart={started} label={direction === "in" ? "Scan ticket" : "Scan exit"} />
    </Box>
  );
}

function Working({ session }) {
  const { events } = useChainPass();
  const { data, error, reload } = session;
  const event = (events || []).find((e) => e.id === data.eventId);
  const signOut = async () => {
    await api.post("/gate/logout").catch(() => {});
    reload();
  };
  return (
    <Page title={event?.name || `Event #${data.eventId}`} intro={`Signed in as ${data.name}. Scanning sends no transaction and has no network fee.`} action={<Button variant="ghost" onClick={signOut}>Sign out</Button>}>
      <Stack spacing={6} maxW="640px" mx="auto">
        {error && <Notice status="error">{error}</Notice>}
        {event?.ended ? <Notice>This event has ended. Its tickets no longer let anyone in.</Notice> : event && !event.checkInOpen && <Notice>Check-in is not open. It opens {formatDate(event.checkInAt)}.</Notice>}
        <Scanner session={session} />
        <Card>
          <SimpleGrid columns={3} spacing={3} textAlign="center">
            {[["Checked in", data.checkedIn, "count"], ["Inside now", data.checkedIn - data.outside, "inside"], ["Stepped out", data.outside, "outside"]].map(([label, value, id]) => (
              <Box key={id}><Text fontSize="2xl" fontWeight={800} data-testid={id}>{value}</Text><Text fontSize="sm" color="navy.500">{label}</Text></Box>
            ))}
          </SimpleGrid>
          <Stack mt={3} spacing={1}>
            {data.recent.map((r) => <Text key={r.id} fontSize="sm" color="navy.500">Ticket #{ticketNumber(r.ticketId)} {WHAT[r.what]}, {formatDate(r.at)}{r.mine ? "" : ", other gate"}</Text>)}
          </Stack>
        </Card>
      </Stack>
    </Page>
  );
}

export default function Gate() {
  const session = useSession("/gate");
  if (session.status === "ready") return <Working session={session} />;
  return (
    <Page title="Gate staff" intro="Check tickets at the door.">
      {session.status === "loading" ? <Loading label="Loading" /> : session.status === "error" ? <Notice status="error">{session.error}</Notice> : <SignIn onDone={session.reload} />}
    </Page>
  );
}
