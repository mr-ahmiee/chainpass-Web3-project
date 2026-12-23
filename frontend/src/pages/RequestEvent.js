import { useState } from "react";
import { Box, Button, Checkbox, Heading, Input, InputGroup, InputRightElement, Radio, RadioGroup, Select, SimpleGrid, Stack, Text, Textarea } from "@chakra-ui/react";
import { ethers } from "ethers";
import { useNavigate } from "react-router-dom";
import ArtworkEditor from "../components/ArtworkEditor";
import OrganizerSignIn from "../components/OrganizerSignIn";
import { Card, Field, Loading, Notice, Page } from "../components/ui";
import { TOKEN } from "../config";
import { useChainPass } from "../context/ChainPass";
import { useSession } from "../context/useSession";
import { api } from "../lib/api";
import { CATEGORIES, errorMessage } from "../lib/chain";
import { formatPkr, parseUsdt } from "../lib/money";

const EMPTY = {
  name: "", category: "Concert", artist: "", description: "", venue: "", city: "", theme: "stage", poster: null, look: "photo", cutout: false, allowed: false, startsAt: "", checkInAt: "", endsAt: "", price: "", supply: "",
  vip: false, vipPrice: "", vipSupply: "", platinum: false, platinumPrice: "", platinumSupply: "",
  canBeResold: true, minResalePrice: "", maxResalePrice: "", royalty: "5", hasWallet: "no", payout: "",
};
const TIME_ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;
const toSeconds = (local) => Math.floor(new Date(local).getTime() / 1000);
// The contract knows the types in this order, so Platinum needs VIP
const extraTypes = (v) => (!v.vip ? [] : v.platinum ? ["vip", "platinum"] : ["vip"]);
const TYPE_NAMES = { vip: "VIP", platinum: "Platinum" };
const whole = (text) => (/^\d{1,6}$/.test(text.trim()) ? Number(text) : null);

// The same limits as the server, checked early
function findErrors(v) {
  const errors = {};
  const required = { name: "Enter an event title.", venue: "Enter a venue.", startsAt: "Choose when the event starts.", checkInAt: "Choose when check-in opens.", endsAt: "Choose when the event ends." };
  for (const [key, message] of Object.entries(required)) if (!v[key].trim()) errors[key] = message;
  if (v.name.trim().length > 80) errors.name = "Use a shorter title.";
  if (v.venue.trim().length > 200) errors.venue = "Use a shorter venue name.";
  if (v.description.trim().length > 2000) errors.description = "Use a shorter description.";
  if (v.artist.trim().length > 80) errors.artist = "Use a shorter name.";
  if (v.city.trim().length > 80) errors.city = "Use a shorter city name.";
  if (v.poster && !v.allowed) errors.allowed = "Confirm that you may use this image, or remove it.";
  if (v.startsAt && toSeconds(v.startsAt) * 1000 < Date.now() + 60000) errors.startsAt = "Choose a time in the future.";
  if (v.checkInAt && toSeconds(v.checkInAt) * 1000 < Date.now() + 60000) errors.checkInAt = "Choose a time in the future.";
  else if (v.checkInAt && v.startsAt && v.checkInAt > v.startsAt) errors.checkInAt = "Check-in must open before the event starts.";
  if (v.endsAt && v.startsAt && v.endsAt <= v.startsAt) errors.endsAt = "The event must end after it starts.";
  if (!parseUsdt(v.price)?.gt(0)) errors.price = "Enter a price above zero, with up to 6 decimals.";
  if (!whole(v.supply)) errors.supply = "Enter a whole number from 1 to 999,999.";
  for (const type of extraTypes(v)) {
    if (!parseUsdt(v[`${type}Price`])?.gt(0)) errors[`${type}Price`] = "Enter a price above zero, with up to 6 decimals.";
    if (!whole(v[`${type}Supply`])) errors[`${type}Supply`] = "Enter a whole number from 1 to 999,999.";
  }
  const total = ["supply", ...extraTypes(v).map((type) => `${type}Supply`)].reduce((sum, key) => sum + (whole(v[key]) || 0), 0);
  if (total > 999999 && !errors.supply) errors.supply = "All types together can have up to 999,999 tickets.";
  if (v.canBeResold) {
    const min = parseUsdt(v.minResalePrice), max = parseUsdt(v.maxResalePrice);
    if (!min) errors.minResalePrice = "Enter a price.";
    if (!max?.gt(0)) errors.maxResalePrice = "Enter a price above zero.";
    else if (min && max.lt(min)) errors.maxResalePrice = "This must be at least the lowest price.";
    if (whole(v.royalty) === null || whole(v.royalty) > 50) errors.royalty = "Enter a whole number from 0 to 50.";
  }
  if (v.hasWallet === "yes" && !ethers.utils.isAddress(v.payout.trim())) errors.payout = "Enter a full wallet address that starts with 0x.";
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
    const { name, category, artist, description, venue, city, theme, poster, look, cutout, canBeResold, hasWallet, payout } = values;
    const units = (key) => parseUsdt(values[key]).toString();
    try {
      await api.post("/organizer/requests", {
        name, category, artist, description, venue, city, theme, poster, look, cutout, timeZone: TIME_ZONE, payout: hasWallet === "yes" ? payout.trim() : "", canBeResold,
        startsAt: toSeconds(values.startsAt), checkInAt: toSeconds(values.checkInAt), endsAt: toSeconds(values.endsAt),
        price: units("price"), supply: whole(values.supply),
        tiers: extraTypes(values).map((type) => ({ price: units(`${type}Price`), supply: whole(values[`${type}Supply`]) })),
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
          <Field label="Event type"><Select value={values.category} onChange={set("category")}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</Select></Field>
          <Field label="Artist or performer" error={shown.artist} help="Optional. Printed on every ticket.">{input("artist")}</Field>
          <Field label="Description" error={shown.description} help="Shown publicly. Don't include private details.">
            <Textarea rows={4} value={values.description} onChange={set("description")} />
          </Field>
          <SimpleGrid columns={{ base: 1, md: 2 }} spacing={5}>
            <Field label="Venue" isRequired error={shown.venue}>{input("venue")}</Field>
            <Field label="City" error={shown.city}>{input("city")}</Field>
          </SimpleGrid>
          <SimpleGrid columns={{ base: 1, md: 3 }} spacing={5}>
            <Field label="Starts" isRequired error={shown.startsAt} help="Your local time">{input("startsAt", { type: "datetime-local" })}</Field>
            <Field label="Check-in opens" isRequired error={shown.checkInAt} help="Resale stops at this time">{input("checkInAt", { type: "datetime-local" })}</Field>
            <Field label="Ends" isRequired error={shown.endsAt} help="Payout can start after this">{input("endsAt", { type: "datetime-local" })}</Field>
          </SimpleGrid>
        </Stack>
      </Card>
      <ArtworkEditor theme={values.theme} poster={values.poster} look={values.look} cutout={values.cutout} allowed={values.allowed} error={shown.allowed}
        details={{ name: values.name, artist: values.artist, venue: values.venue, city: values.city, timeZone: TIME_ZONE, startsAt: values.startsAt ? toSeconds(values.startsAt) : 0 }}
        onChange={(change) => setValues((old) => ({ ...old, ...change }))} />
      <Card>
        <Heading as="h2" size="md" mb={5}>Tickets</Heading>
        <Heading as="h3" size="sm" mb={3}>General</Heading>
        <SimpleGrid columns={{ base: 1, md: 2 }} spacing={5} mb={5}>
          <MoneyInput label="Ticket price" isRequired error={shown.price} help={`Charged in ${TOKEN.symbol}`} value={values.price} onChange={set("price")} />
          <Field label="Number of tickets" isRequired error={shown.supply}>{input("supply", { inputMode: "numeric" })}</Field>
        </SimpleGrid>
        {["vip", "platinum"].map((type) => (
          <Box key={type} mb={5}>
            <Checkbox isChecked={values[type] && (type === "vip" || values.vip)} isDisabled={type === "platinum" && !values.vip}
              onChange={(e) => { const next = e.target.checked; setValues((old) => ({ ...old, [type]: next })); }}>
              Add {TYPE_NAMES[type]} tickets{type === "platinum" && !values.vip && " (needs VIP first)"}
            </Checkbox>
            {extraTypes(values).includes(type) && (
              <SimpleGrid columns={{ base: 1, md: 2 }} spacing={5} mt={3}>
                <MoneyInput label={`${TYPE_NAMES[type]} price`} isRequired error={shown[`${type}Price`]} help={`Charged in ${TOKEN.symbol}`} value={values[`${type}Price`]} onChange={set(`${type}Price`)} />
                <Field label={`${TYPE_NAMES[type]} quantity`} isRequired error={shown[`${type}Supply`]}>{input(`${type}Supply`, { inputMode: "numeric" })}</Field>
              </SimpleGrid>
            )}
          </Box>
        ))}
        <Checkbox isChecked={values.canBeResold} onChange={(e) => { const next = e.target.checked; setValues((old) => ({ ...old, canBeResold: next })); }}>Allow resale</Checkbox>
        {values.canBeResold && (
          <SimpleGrid columns={{ base: 1, md: 3 }} spacing={5} mt={5}>
            <MoneyInput label="Lowest resale price" error={shown.minResalePrice} value={values.minResalePrice} onChange={set("minResalePrice")} />
            <MoneyInput label="Highest resale price" error={shown.maxResalePrice} value={values.maxResalePrice} onChange={set("maxResalePrice")} />
            <Field label="Your royalty (%)" error={shown.royalty} help="Your share of each resale">{input("royalty", { inputMode: "numeric" })}</Field>
          </SimpleGrid>
        )}
        {values.canBeResold && values.vip && <Text mt={3} fontSize="sm" color="navy.500">These are the limits for General tickets. For VIP and Platinum they grow with the ticket price: a type that costs twice as much gets twice the limits.</Text>}
      </Card>
      <Card>
        <Heading as="h2" size="md" mb={5}>Payout</Heading>
        <RadioGroup value={values.hasWallet} onChange={(next) => setValues((old) => ({ ...old, hasWallet: next }))}>
          <Stack spacing={3}>
            <Radio value="no">I have no wallet. ChainPass pays me directly</Radio>
            <Radio value="yes">Pay to my own wallet</Radio>
          </Stack>
        </RadioGroup>
        {values.hasWallet === "no" ? <Text mt={4} fontSize="sm" color="navy.500">After the event, ChainPass pays your share in cash, by bank transfer or in crypto, and records it on your event's page.</Text> : (
          <Field mt={5} label="Payout wallet address" isRequired error={shown.payout}
            help={`Receives your ${TOKEN.symbol} after the event is settled. It cannot be changed once the event is approved, so check every character.`}>
            {input("payout", { fontFamily: "mono", placeholder: "0x", autoComplete: "off", spellCheck: false })}
          </Field>
        )}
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
    <Page title="Request an event" intro="ChainPass reviews each event. Price, times and resale rules are fixed once it is approved.">
      {session.status === "loading" ? <Loading label="Loading" /> : session.status === "out" ? <OrganizerSignIn onDone={session.reload} />
        : session.status === "error" ? <Notice status="error">{session.error}</Notice> : <Form />}
    </Page>
  );
}
