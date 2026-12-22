import { useRef, useState } from "react";
import {
  AlertDialog, AlertDialogBody, AlertDialogContent, AlertDialogFooter, AlertDialogHeader, AlertDialogOverlay, Box, Button, Flex, Heading,
  HStack, Input, Modal, ModalBody, ModalCloseButton, ModalContent, ModalFooter, ModalHeader, ModalOverlay, SimpleGrid, Stack, Table,
  TableContainer, Tbody, Td, Text, Th, Thead, Tr,
} from "@chakra-ui/react";
import { ethers } from "ethers";
import { Link } from "react-router-dom";
import DetailsFields, { Field, detailErrors, toDetails, toLocalInput } from "../components/DetailsFields";
import Withdrawals from "../components/Withdrawals";
import { Address, Card, EmptyState, Loading, Notice, Page, Ready, StageBadge, Stat } from "../components/ui";
import { useChainPass } from "../context/ChainPass";
import { useEvent, useLive } from "../context/useEvent";
import { useTickets } from "../context/useTickets";
import { STAGE, TICKET, eventContract, formatDate, formatEth, loadResales, loadScanners, sameAddress } from "../lib/chain";

function Confirm({ title, children, confirm, danger, onConfirm, onClose }) {
  const cancel = useRef();
  return (
    <AlertDialog isOpen onClose={onClose} leastDestructiveRef={cancel} isCentered>
      <AlertDialogOverlay />
      <AlertDialogContent mx={4}>
        <AlertDialogHeader>{title}</AlertDialogHeader>
        <AlertDialogBody>{children}</AlertDialogBody>
        <AlertDialogFooter>
          <Button ref={cancel} variant="ghost" onClick={onClose}>Go back</Button>
          <Button ml={3} colorScheme={danger ? "red" : "brand"} onClick={() => { onClose(); onConfirm(); }}>{confirm}</Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

const ACTIONS = {
  sales: { stage: STAGE.ACTIVE, label: "Open ticket sales" },
  checkin: { stage: STAGE.CHECKIN, label: "Open check-in", text: "Ticket sales and resales pause while check-in is open. You can reopen sales if you need to." },
  reopen: { stage: STAGE.ACTIVE, label: "Reopen ticket sales", text: "Check-in pauses while sales are open." },
  close: { stage: STAGE.CLOSED, label: "End event", text: "This is final. Sales and check-in stop for good, and you can withdraw your ticket money." },
  cancel: { stage: STAGE.CANCELLED, label: "Cancel event", danger: true, text: "This is final. Everyone holding an unused ticket can withdraw the original ticket price. You keep money only from tickets already checked in and from resale royalties." },
};

function StageControls({ event }) {
  const { transact } = useChainPass();
  const [asking, setAsking] = useState(null);
  const [busy, setBusy] = useState(false);
  const started = event.date * 1000 <= Date.now();
  const available = {
    [STAGE.PREP]: ["sales", "cancel"],
    [STAGE.ACTIVE]: ["checkin", "close", "cancel"],
    [STAGE.CHECKIN]: ["close", "reopen", "cancel"],
  }[event.stage] || [];

  const run = async ({ stage, label }) => {
    setBusy(true);
    await transact(label, (signer) => eventContract(event.address, signer).setStage(stage));
    setBusy(false);
  };
  if (!available.length) return <Text color="navy.500">{event.stage === STAGE.CANCELLED ? "This event is cancelled. Ticket holders can withdraw refunds." : "This event has ended."}</Text>;
  return (
    <>
      <HStack flexWrap="wrap" spacing={3}>
        {available.map((key, i) => {
          const action = ACTIONS[key];
          return (
            <Button key={key} variant={i === 0 ? "solid" : "outline"} colorScheme={action.danger ? "red" : "brand"} isLoading={busy}
              isDisabled={key === "close" && !started} onClick={() => (action.text ? setAsking(action) : run(action))}>
              {action.label}
            </Button>
          );
        })}
      </HStack>
      {event.stage !== STAGE.PREP && !started && (
        <Text mt={3} fontSize="sm" color="navy.500">You can end the event and withdraw ticket money after it starts, {formatDate(event.date)}.</Text>
      )}
      {asking && (
        <Confirm title={`${asking.label}?`} confirm={asking.label} danger={asking.danger} onClose={() => setAsking(null)} onConfirm={() => run(asking)}>
          {asking.text}
        </Confirm>
      )}
    </>
  );
}

function EditDetails({ event, onClose }) {
  const { transact } = useChainPass();
  const [values, setValues] = useState({
    description: event.description, venue: event.venue, imageURI: event.imageURI, date: event.date ? toLocalInput(event.date) : "",
  });
  const [busy, setBusy] = useState(false);
  const dateChanged = !event.date || values.date !== toLocalInput(event.date);
  const errors = detailErrors(values, event.stage === STAGE.ACTIVE && dateChanged ? event.date : 0);
  const save = async (e) => {
    e.preventDefault();
    if (Object.keys(errors).length) return;
    const details = toDetails(values);
    // The date field has no seconds, so keep the exact original unless it was changed
    if (!dateChanged) details.eventDate = event.date;
    setBusy(true);
    const receipt = await transact("Update event", (signer) => eventContract(event.address, signer).setDetails(details));
    setBusy(false);
    if (receipt) onClose();
  };
  return (
    <Modal isOpen onClose={onClose} size="2xl" scrollBehavior="inside">
      <ModalOverlay />
      <ModalContent as="form" onSubmit={save} noValidate mx={4}>
        <ModalHeader>Edit event details</ModalHeader>
        <ModalCloseButton />
        <ModalBody>
          <Stack spacing={5}>
            <DetailsFields values={values} errors={errors} set={(key) => (e) => { const next = e.target.value; setValues((old) => ({ ...old, [key]: next })); }} />
          </Stack>
        </ModalBody>
        <ModalFooter><Button type="submit" isLoading={busy} loadingText="Saving">Save changes</Button></ModalFooter>
      </ModalContent>
    </Modal>
  );
}

function Staff({ event }) {
  const { transact } = useChainPass();
  const { data: staff, error } = useLive(() => loadScanners(event.address), event.address);
  const [address, setAddress] = useState("");
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState(null);
  const trimmed = address.trim();
  const valid = ethers.utils.isAddress(trimmed);
  const already = (staff || []).some((s) => sameAddress(s, trimmed));

  const change = async (label, method, account) => {
    setBusy(true);
    const receipt = await transact(label, async (signer) => {
      const contract = eventContract(event.address, signer);
      return contract[method](await contract.SCANNER_ROLE(), account);
    });
    setBusy(false);
    return receipt;
  };
  const add = async (e) => {
    e.preventDefault();
    if (valid && !already && (await change("Add gate staff", "grantRole", trimmed))) setAddress("");
  };

  return (
    <Card>
      <Heading as="h2" size="md">Gate staff</Heading>
      <Text color="navy.500" mt={1} mb={5}>Only these wallets can check in tickets, and only for this event. Add your own wallet if you will scan too.</Text>
      <Flex as="form" onSubmit={add} gap={3} align="flex-start" direction={{ base: "column", sm: "row" }}>
        <Field label="Staff wallet address" error={trimmed && (!valid ? "Enter a full wallet address that starts with 0x." : already ? "This wallet is already gate staff." : null)}>
          <Input fontFamily="mono" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="0x" autoComplete="off" />
        </Field>
        <Button type="submit" mt={{ sm: 7 }} flexShrink={0} isDisabled={!valid || already} isLoading={busy}>Add staff</Button>
      </Flex>
      <Stack mt={5} spacing={2}>
        {error && <Notice status="error">{error}</Notice>}
        {!staff && !error && <Text color="navy.500">Loading staff</Text>}
        {staff && !staff.length && <Text color="navy.500">No gate staff yet.</Text>}
        {(staff || []).map((s) => (
          <Flex key={s} justify="space-between" align="center" bg="navy.50" borderRadius="10px" px={4} py={2}>
            <Address value={s} />
            <Button size="sm" variant="ghost" colorScheme="red" onClick={() => setRemoving(s)}>Remove</Button>
          </Flex>
        ))}
      </Stack>
      {removing && (
        <Confirm title="Remove gate staff?" confirm="Remove" danger onClose={() => setRemoving(null)}
          onConfirm={() => change("Remove gate staff", "revokeRole", removing)}>
          <Address value={removing} /> will no longer be able to check in tickets.
        </Confirm>
      )}
    </Card>
  );
}

const DataTable = ({ head, children }) => (
  <TableContainer tabIndex={0}>
    <Table size="sm"><Thead><Tr>{head.map((h) => <Th key={h} textTransform="none" letterSpacing={0}>{h}</Th>)}</Tr></Thead><Tbody>{children}</Tbody></Table>
  </TableContainer>
);

function Resales({ event }) {
  const { data, error } = useLive(() => loadResales(event.address), event.address);
  return (
    <Card>
      <Heading as="h2" size="md" mb={1}>Resale history</Heading>
      <Text color="navy.500" mb={4}>
        {formatEth(event.resaleVolume)} resold, {formatEth(event.resaleRoyalties)} earned in royalties at {event.royaltyPercent}%.
      </Text>
      {error ? <Notice status="error">{error}</Notice> : !data?.length ? <Text color="navy.500">{data ? "No resales yet." : "Loading resales"}</Text> : (
        <DataTable head={["Ticket", "Price", "Royalty", "Seller", "Buyer", "Time"]}>
          {data.map((r, i) => (
            <Tr key={data.length - i}>
              <Td>#{r.ticketId}</Td><Td>{formatEth(r.price)}</Td><Td>{formatEth(r.price.mul(event.royaltyPercent).div(100))}</Td>
              <Td><Address value={r.seller} /></Td><Td><Address value={r.buyer} /></Td><Td>{formatDate(r.time)}</Td>
            </Tr>
          ))}
        </DataTable>
      )}
    </Card>
  );
}

const STATUS = {
  [TICKET.VALID]: () => "Unused",
  [TICKET.FOR_SALE]: (t) => `On resale for ${formatEth(t.resalePrice)}`,
  [TICKET.USED]: (t) => `${t.scanner ? "Checked in" : "Given up by holder"} ${formatDate(t.usedAt)}`,
};

function TicketTable({ event }) {
  const { tickets, error } = useTickets([event.address]);
  return (
    <Card>
      <Heading as="h2" size="md" mb={4}>Sold tickets</Heading>
      {error ? <Notice status="error">{error}</Notice> : !tickets?.length ? <Text color="navy.500">{tickets ? "No tickets sold yet." : "Loading tickets"}</Text> : (
        <Box maxH="420px" overflowY="auto">
          <DataTable head={["Ticket", "Holder", "Status"]}>
            {tickets.map((t) => <Tr key={t.id}><Td>#{t.id}</Td><Td><Address value={t.holder} /></Td><Td>{STATUS[t.status](t)}</Td></Tr>)}
          </DataTable>
        </Box>
      )}
    </Card>
  );
}

function Manage() {
  const { account, events } = useChainPass();
  const event = useEvent();
  const [editing, setEditing] = useState(false);
  if (!events) return <Page title="Manage event"><Loading /></Page>;
  if (!event || !sameAddress(event.organizer, account)) {
    return (
      <Page title="Manage event">
        <EmptyState title={event ? "This is not your event" : "Event not found"} action={<Button as={Link} to="/organizer">Your events</Button>}>
          {event ? "Connect the wallet that created it to manage it." : "This address is not a ChainPass event on this network."}
        </EmptyState>
      </Page>
    );
  }
  const editable = event.stage === STAGE.PREP || event.stage === STAGE.ACTIVE;
  return (
    <Page title={event.name} intro={`${formatDate(event.date)}${event.venue ? `, ${event.venue}` : ""}`}
      action={
        <HStack>
          {editable && <Button variant="outline" onClick={() => setEditing(true)}>Edit details</Button>}
          <Button as={Link} to={`/events/${event.address}`} variant="outline">View page</Button>
        </HStack>
      }>
      <Stack spacing={6}>
        <Card>
          <HStack mb={4}><Heading as="h2" size="md">Status</Heading><StageBadge event={event} /></HStack>
          <StageControls event={event} />
        </Card>
        <Withdrawals events={[event]} />
        <Box>
          <SimpleGrid columns={{ base: 2, lg: 4 }} spacing={4}>
            <Stat label="Tickets sold" value={`${event.sold} of ${event.supply}`} note={`${event.left} left`} />
            <Stat label="First sales" value={formatEth(event.price.mul(event.sold))} note={`${formatEth(event.price)} each, before any refunds`} />
            <Stat label="Checked in" value={event.checkedIn} note={event.used > event.checkedIn ? `${event.used - event.checkedIn} given up by holders` : undefined} />
            <Stat label="Unused tickets" value={event.sold - event.used} />
          </SimpleGrid>
          <Text fontSize="sm" color="navy.500" mt={3}>All figures are read from the event contract, <Address value={event.address} />.</Text>
        </Box>
        <Staff event={event} />
        <Resales event={event} />
        <TicketTable event={event} />
      </Stack>
      {editing && <EditDetails event={event} onClose={() => setEditing(false)} />}
    </Page>
  );
}

export default function ManageEvent() {
  const { account } = useChainPass();
  if (!account) return <Page title="Manage event"><Ready wallet purpose="Connect the wallet that created this event." /></Page>;
  return <Manage />;
}
