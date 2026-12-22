import { useState } from "react";
import { Button, Checkbox, Heading, Input, InputGroup, InputRightElement, SimpleGrid, Stack, Textarea } from "@chakra-ui/react";
import { ethers } from "ethers";
import { useNavigate } from "react-router-dom";
import OrganizerSignIn from "../components/OrganizerSignIn";
import { Card, Field, Loading, Notice, Page, imageUrl } from "../components/ui";
import { TOKEN } from "../config";
import { useChainPass } from "../context/ChainPass";
import { useSession } from "../context/useSession";
import { api } from "../lib/api";
import { errorMessage } from "../lib/chain";
import { formatPkr, parseUsdt } from "../lib/money";

const EMPTY = {
  name: "", description: "", venue: "", imageURI: "", startsAt: "", checkInAt: "", endsAt: "", price: "", supply: "",
  canBeResold: true, minResalePrice: "", maxResalePrice: "", royalty: "5", payout: "",
};
const toSeconds = (local) => Math.floor(new Date(local).getTime() / 1000);
const whole = (text) => (/^\d{1,6}$/.test(text.trim()) ? Number(text) : null);

// The same limits as the server, checked early
function findErrors(v) {
  const errors = {};
  const required = { name: "Enter an event title.", venue: "Enter a venue.", startsAt: "Choose when the event starts.", checkInAt: "Choose when check-in opens.", endsAt: "Choose when the event ends." };
  for (const [key, message] of Object.entries(required)) if (!v[key].trim()) errors[key] = message;
  if (v.name.trim().length > 80) errors.name = "Use a shorter title.";
  if (v.venue.trim().length > 200) errors.venue = "Use a shorter venue name.";
  if (v.description.trim().length > 2000) errors.description = "Use a shorter description.";
  if (v.imageURI.trim() && !imageUrl(v.imageURI.trim())) errors.imageURI = "Use a link that starts with https:// or ipfs://.";
  if (v.startsAt && toSeconds(v.startsAt) * 1000 < Date.now() + 60000) errors.startsAt = "Choose a time in the future.";
  if (v.checkInAt && toSeconds(v.checkInAt) * 1000 < Date.now() + 60000) errors.checkInAt = "Choose a time in the future.";
  else if (v.checkInAt && v.startsAt && v.checkInAt > v.startsAt) errors.checkInAt = "Check-in must open before the event starts.";
  if (v.endsAt && v.startsAt && v.endsAt <= v.startsAt) errors.endsAt = "The event must end after it starts.";
  if (!parseUsdt(v.price)?.gt(0)) errors.price = "Enter a price above zero, with up to 6 decimals.";
  if (!whole(v.supply)) errors.supply = "Enter a whole number from 1 to 999,999.";
  if (v.canBeResold) {
    const min = parseUsdt(v.minResalePrice), max = parseUsdt(v.maxResalePrice);
    if (!min) errors.minResalePrice = "Enter a price.";
    if (!max?.gt(0)) errors.maxResalePrice = "Enter a price above zero.";
    else if (min && max.lt(min)) errors.maxResalePrice = "This must be at least the lowest price.";
    if (whole(v.royalty) === null || whole(v.royalty) > 50) errors.royalty = "Enter a whole number from 0 to 50.";
  }
  if (!ethers.utils.isAddress(v.payout.trim())) errors.payout = "Enter a full wallet address that starts with 0x.";
  return errors;
}

function MoneyInput({ label, error, help, value, onChange, ...props }) {
  const { rate } = useChainPass();
  const amount = parseUsdt(value);
  return (
    <Field label={label} error={error} help={amount && rate ? `≈ ${formatPkr(amount, rate.rate)}${rate.stale ? " (rate out of date)" : ""}` : help} {...props}>
      <InputGroup>
        <Input value={value} onChange={onChange} inputMode="decimal" autoComplete="off" />
        <InputRightElement w={20} color="navy.500">{TOKEN.symbol}</InputRightElement>
      </InputGroup>
    </Field>
  );
}

function Form() {
  const navigate = useNavigate();
  const [values, setValues] = useState(EMPTY);
  const [showErrors, setShowErrors] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState(null);
  const errors = findErrors(values);
  const shown = showErrors ? errors : {};
  const set = (key) => (e) => { const next = e.target.value; setValues((old) => ({ ...old, [key]: next })); };
  const input = (key, props) => <Input value={values[key]} onChange={set(key)} {...props} />;

  const submit = async (e) => {
    e.preventDefault();
    setShowErrors(true);
    if (Object.keys(errors).length) return;
    setBusy(true);
    setFailure(null);
    const { name, description, venue, imageURI, canBeResold, payout } = values;
    const units = (key) => parseUsdt(values[key]).toString();
    try {
      await api.post("/organizer/requests", {
        name, description, venue, imageURI, payout: payout.trim(), canBeResold,
        startsAt: toSeconds(values.startsAt), checkInAt: toSeconds(values.checkInAt), endsAt: toSeconds(values.endsAt),
        price: units("price"), supply: whole(values.supply),
        ...(canBeResold && { minResalePrice: units("minResalePrice"), maxResalePrice: units("maxResalePrice"), royaltyBps: whole(values.royalty) * 100 }),
      });
      navigate("/organizer");
    } catch (error) {
      setFailure(errorMessage(error));
      setBusy(false);
    }
  };

  return (
    <Stack as="form" onSubmit={submit} noValidate spacing={6} maxW="760px">
      <Card>
        <Heading as="h2" size="md" mb={5}>Event</Heading>
        <Stack spacing={5}>
          <Field label="Event title" isRequired error={shown.name}>{input("name")}</Field>
          <Field label="Description" error={shown.description} help="Shown publicly. Don't include private details.">
            <Textarea rows={4} value={values.description} onChange={set("description")} />
          </Field>
          <Field label="Venue" isRequired error={shown.venue}>{input("venue")}</Field>
          <SimpleGrid columns={{ base: 1, md: 3 }} spacing={5}>
            <Field label="Starts" isRequired error={shown.startsAt} help="Your local time">{input("startsAt", { type: "datetime-local" })}</Field>
            <Field label="Check-in opens" isRequired error={shown.checkInAt} help="Resale stops at this time">{input("checkInAt", { type: "datetime-local" })}</Field>
            <Field label="Ends" isRequired error={shown.endsAt} help="Payout can start after this">{input("endsAt", { type: "datetime-local" })}</Field>
          </SimpleGrid>
          <Field label="Banner image link" error={shown.imageURI} help="Optional. Without one, ChainPass draws a banner for you.">{input("imageURI", { type: "url", placeholder: "https://" })}</Field>
        </Stack>
      </Card>
      <Card>
        <Heading as="h2" size="md" mb={5}>Tickets</Heading>
        <SimpleGrid columns={{ base: 1, md: 2 }} spacing={5} mb={5}>
          <MoneyInput label="Ticket price" isRequired error={shown.price} help="Charged in USDT" value={values.price} onChange={set("price")} />
          <Field label="Number of tickets" isRequired error={shown.supply}>{input("supply", { inputMode: "numeric" })}</Field>
        </SimpleGrid>
        <Checkbox isChecked={values.canBeResold} onChange={(e) => { const next = e.target.checked; setValues((old) => ({ ...old, canBeResold: next })); }}>Allow resale</Checkbox>
        {values.canBeResold && (
          <SimpleGrid columns={{ base: 1, md: 3 }} spacing={5} mt={5}>
            <MoneyInput label="Lowest resale price" error={shown.minResalePrice} value={values.minResalePrice} onChange={set("minResalePrice")} />
            <MoneyInput label="Highest resale price" error={shown.maxResalePrice} value={values.maxResalePrice} onChange={set("maxResalePrice")} />
            <Field label="Your royalty (%)" error={shown.royalty} help="Your share of each resale">{input("royalty", { inputMode: "numeric" })}</Field>
          </SimpleGrid>
        )}
      </Card>
      <Card>
        <Heading as="h2" size="md" mb={5}>Payout</Heading>
        <Field label="Payout wallet address" isRequired error={shown.payout}
          help="Receives your USDT after the event is settled. It cannot be changed once the event is approved, so check every character.">
          {input("payout", { fontFamily: "mono", placeholder: "0x", autoComplete: "off", spellCheck: false })}
        </Field>
      </Card>
      {failure && <Notice status="error">{failure}</Notice>}
      {showErrors && Object.keys(errors).length > 0 && <Notice status="warning">Check the highlighted fields.</Notice>}
      <Button type="submit" size="lg" alignSelf="flex-start" isLoading={busy} loadingText="Sending">Send for approval</Button>
    </Stack>
  );
}

export default function RequestEvent() {
  const session = useSession("/organizer");
  return (
    <Page title="Request an event" intro="ChainPass reviews each event. Price, times, resale rules and the payout address are fixed once it is approved.">
      {session.status === "loading" ? <Loading label="Loading" /> : session.status === "out" ? <OrganizerSignIn onDone={session.reload} />
        : session.status === "error" ? <Notice status="error">{session.error}</Notice> : <Form />}
    </Page>
  );
}
