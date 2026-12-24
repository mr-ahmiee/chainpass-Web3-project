import { Button, HStack, Heading, Stack, Text } from "@chakra-ui/react";
import { Link, useParams } from "react-router-dom";
import { EventTables, MoneyStats } from "../components/EventReport";
import { GateStaff, Scans } from "../components/GateStaff";
import OrganizerSignIn from "../components/OrganizerSignIn";
import { Address, Card, EmptyState, Loading, Page, Ready, StageBadge } from "../components/ui";
import { useEvent } from "../context/useEvent";
import { useSession } from "../context/useSession";
import { STATE, formatDate, formatDuration } from "../lib/chain";

function nextStep(event, payment) {
  if (event.paidByPlatform && event.state === STATE.SETTLED) return payment ? `ChainPass paid you by ${payment.method.toLowerCase()} on ${formatDate(payment.at)}. ${payment.note}` : "Settled. ChainPass has the money and will pay you directly.";
  return {
    [STATE.DRAFT]: "Approved, but not on sale yet.",
    [STATE.ACTIVE]: `After the event ends, ${formatDate(event.endsAt)}, ChainPass marks it completed. You are paid once ${formatDuration(event.disputeWindow)} have passed for problem reports.`,
    [STATE.COMPLETED]: `Payout can happen from ${formatDate(event.completedAt + event.disputeWindow)}, unless a problem is reported.`,
    [STATE.DISPUTED]: "ChainPass is reviewing a reported problem. The money stays in escrow until that is decided.",
    [STATE.CANCELLED]: "Ticket holders collect their refunds from escrow. There is no payout.",
    [STATE.SETTLED]: "Settled. The payout was sent to your wallet.",
  }[event.state];
}

function View() {
  const { id } = useParams();
  const event = useEvent();
  const { status, data, error, reload } = useSession(`/organizer/events/${id}/report`);
  if (status === "out") return <Page title="Your event"><OrganizerSignIn onDone={reload} /></Page>;
  if (!event || status === "error") {
    return (
      <Page title="Your event">
        <EmptyState title="This event could not be opened" action={<Button as={Link} to="/organizer">Your events</Button>}>{error || "There is no event with this number."}</EmptyState>
      </Page>
    );
  }
  if (status === "loading") return <Page title="Your event"><Loading /></Page>;
  return (
    <Page title={event.name} intro={`${formatDate(event.startsAt)}, ${event.venue}`} action={<Button as={Link} to={`/events/${id}`} variant="outline">View page</Button>}>
      <Stack spacing={6}>
        <Card>
          <HStack mb={3}><Heading as="h2" size="md">Status</Heading><StageBadge event={event} /></HStack>
          <Text>{nextStep(event, data.organizerPayment)}</Text>
          <Text mt={2} fontSize="sm" color="navy.500">{event.paidByPlatform ? "ChainPass pays you directly, so you need no wallet." : <>Payout wallet: <Address value={event.payout} />.</>} To cancel the event, contact ChainPass.</Text>
        </Card>
        <MoneyStats event={event} />
        <GateStaff eventId={event.id} />
        <EventTables report={data} error={error} />
        <Scans role="organizer" eventId={event.id} />
      </Stack>
    </Page>
  );
}

export default function OrganizerEvent() {
  return <Ready><View /></Ready>;
}
