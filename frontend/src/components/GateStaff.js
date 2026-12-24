import { useState } from "react";
import { Box, Button, Flex, Heading, Input, Link, Stack, Td, Text, Tr, useClipboard } from "@chakra-ui/react";
import { useChainPass } from "../context/ChainPass";
import { useSession } from "../context/useSession";
import { api } from "../lib/api";
import { formatDate, ticketNumber } from "../lib/chain";
import { Card, Confirm, DataTable, Field, Notice } from "./ui";

/** Shown once, right after someone is added */
function NewCode({ name, code }) {
  const { onCopy, hasCopied } = useClipboard(code, 3000);
  return (
    <Box mt={5} bg="brand.50" borderRadius="12px" p={4} role="status">
      <Text>Code for <Text as="span" fontWeight={700}>{name}</Text>:</Text>
      <Flex mt={1} gap={3} align={{ sm: "center" }} direction={{ base: "column", sm: "row" }}>
        <Text fontFamily="mono" fontSize={{ base: "lg", sm: "xl" }} fontWeight={800} whiteSpace="nowrap" data-testid="staff-code">{code}</Text>
        <Button size="sm" onClick={onCopy} minW="110px">{hasCopied ? "Copied" : "Copy code"}</Button>
      </Flex>
      <Text fontSize="sm" mt={2}>
        Send it to them now. It is not shown again. They enter it on <Link href="/gate" isExternal color="brand.700" textDecoration="underline" wordBreak="break-all">{window.location.host}/gate</Link>. If it is lost, delete this person and add them again.
      </Text>
    </Box>
  );
}

/** The organizer adds and deletes the people at the door */
export function GateStaff({ eventId }) {
  const { showError } = useChainPass();
  const { data, error, reload } = useSession(`/organizer/events/${eventId}/staff`);
  const [name, setName] = useState("");
  const [created, setCreated] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [busy, setBusy] = useState(false);

  const add = async (e) => {
    e.preventDefault();
    const before = new Set((data?.staff || []).map((s) => s.id));
    setBusy(true);
    try {
      const { code } = await api.post(`/organizer/events/${eventId}/staff`, { name });
      setCreated({ name: name.trim(), code, before });
      setName("");
      await reload();
    } catch (err) {
      showError("Staff not added", err);
    }
    setBusy(false);
  };
  const remove = async ({ id }) => {
    try {
      await api.post(`/organizer/staff/${id}/remove`);
      // A code that no longer works must not stay on the screen
      if (created && !created.before.has(id)) setCreated(null);
      await reload();
    } catch (err) {
      showError("Staff not deleted", err);
    }
  };

  return (
    <Card>
      <Heading as="h2" size="md">Gate staff</Heading>
      <Text color="navy.500" mt={1} mb={5}>Add the people who check tickets at your door. Each gets a code that only works for this event. They don't need a wallet.</Text>
      <Flex as="form" onSubmit={add} gap={3} align="flex-end" maxW="520px">
        <Field label="Staff name"><Input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} autoComplete="off" /></Field>
        <Button type="submit" flexShrink={0} isDisabled={!name.trim()} isLoading={busy}>Add staff</Button>
      </Flex>
      {created && <NewCode key={created.code} {...created} />}
      <Stack mt={5} spacing={2}>
        {error && <Notice status="error">{error}</Notice>}
        {data && !data.staff.length && <Text color="navy.500">No gate staff yet.</Text>}
        {(data?.staff || []).map((s) => (
          <Flex key={s.id} justify="space-between" align="center" gap={3} bg="navy.50" borderRadius="10px" px={4} py={2} data-staff={s.id}>
            <Box minW={0}>
              <Text fontWeight={600} overflowWrap="anywhere">{s.name}</Text>
              <Text fontSize="sm" color="navy.500">Added {formatDate(s.created_at)}</Text>
            </Box>
            <Button size="sm" flexShrink={0} variant="outline" colorScheme="red" aria-label={`Delete ${s.name}`} onClick={() => setDeleting(s)}>Delete</Button>
          </Flex>
        ))}
      </Stack>
      {deleting && (
        <Confirm title={`Delete ${deleting.name}?`} confirm="Delete" danger onClose={() => setDeleting(null)} onConfirm={() => remove(deleting)}>
          Their code stops working and their phone is signed out at once, so they can't scan any more tickets. Tickets they already scanned stay checked in.
        </Confirm>
      )}
    </Card>
  );
}

/** For the admin, who can see who is at the door but not change it */
export function GateStaffNames({ eventId }) {
  const { data, error } = useSession(`/admin/events/${eventId}/staff`);
  return (
    <Card>
      <Heading as="h2" size="md">Gate staff</Heading>
      <Text color="navy.500" mt={1} mb={3}>The organizer adds and deletes gate staff on their own event page.</Text>
      {error && <Notice status="error">{error}</Notice>}
      {data && <Text overflowWrap="anywhere">{data.staff.length ? data.staff.map((s) => s.name).join(", ") : "No gate staff yet."}</Text>}
    </Card>
  );
}

const RESULTS = { valid: "Let in", exit: "Went out", used: "Already used", invalid: "Invalid", unknown: "Cannot verify" };

/** role: organizer or admin */
export function Scans({ role, eventId }) {
  const { data, error } = useSession(`/${role}/events/${eventId}/scans`);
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
