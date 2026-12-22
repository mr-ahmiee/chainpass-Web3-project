import { useState } from "react";
import { Box, Button, Checkbox, Heading, Input, InputGroup, InputRightElement, SimpleGrid, Stack } from "@chakra-ui/react";
import { useNavigate } from "react-router-dom";
import DetailsFields, { Field, detailErrors, toDetails } from "../components/DetailsFields";
import { parseEth } from "../components/TicketDialogs";
import { Card, Notice, Page, Ready } from "../components/ui";
import { useChainPass } from "../context/ChainPass";
import { factoryContract, formatEth } from "../lib/chain";

const EMPTY = {
  name: "", symbol: "", description: "", venue: "", date: "", imageURI: "",
  supply: "100", price: "0.01", canBeResold: true, minResale: "0.005", maxResale: "0.015", royalty: "5",
};

function validate(v) {
  const errors = detailErrors(v);
  if (!v.name.trim()) errors.name = "Enter an event title.";
  else if (v.name.trim().length > 80) errors.name = "Use 80 characters or fewer.";
  if (!/^[A-Za-z0-9]{2,10}$/.test(v.symbol)) errors.symbol = "Use 2 to 10 letters or numbers.";
  if (!/^\d+$/.test(v.supply) || Number(v.supply) < 1 || Number(v.supply) > 100000) errors.supply = "Enter a number from 1 to 100000.";
  if (!parseEth(v.price)) errors.price = "Enter a price in ETH, such as 0.01.";
  if (v.canBeResold) {
    const min = parseEth(v.minResale), max = parseEth(v.maxResale);
    if (!min) errors.minResale = "Enter a price in ETH.";
    if (!max) errors.maxResale = "Enter a price in ETH.";
    else if (min && max.lt(min)) errors.maxResale = "This must be at least the lowest price.";
    if (!/^\d+$/.test(v.royalty) || Number(v.royalty) > 50) errors.royalty = "Enter a whole number from 0 to 50.";
  }
  return errors;
}

const Eth = ({ value, onChange }) => (
  <InputGroup><Input value={value} onChange={onChange} inputMode="decimal" /><InputRightElement w={14} color="navy.500">ETH</InputRightElement></InputGroup>
);

function Form() {
  const { transact } = useChainPass();
  const navigate = useNavigate();
  const [values, setValues] = useState(EMPTY);
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const errors = submitted ? validate(values) : {};
  const set = (key) => (e) => {
    const next = e.target.type === "checkbox" ? e.target.checked : e.target.value;
    setValues((old) => ({ ...old, [key]: next }));
  };

  const submit = async (e) => {
    e.preventDefault();
    setSubmitted(true);
    if (Object.keys(validate(values)).length) return;
    const zero = parseEth("0");
    const config = {
      numTickets: values.supply,
      price: parseEth(values.price),
      canBeResold: values.canBeResold,
      royaltyPercent: values.canBeResold ? values.royalty : 0,
      minResalePrice: values.canBeResold ? parseEth(values.minResale) : zero,
      maxResalePrice: values.canBeResold ? parseEth(values.maxResale) : zero,
      eventName: values.name.trim(),
      eventSymbol: values.symbol.toUpperCase(),
    };
    setBusy(true);
    const receipt = await transact("Create event", (signer) => factoryContract(signer).createEventWithDetails(config, toDetails(values)));
    setBusy(false);
    const created = receipt?.events?.find((log) => log.event === "CreateEvent");
    if (created) navigate(`/organizer/${created.args._event}`);
  };

  return (
    <Stack as="form" onSubmit={submit} spacing={6} noValidate maxW="820px">
      <Card>
        <Heading as="h2" size="md" mb={5}>About the event</Heading>
        <Stack spacing={5}>
          <SimpleGrid columns={{ base: 1, md: 2 }} spacing={5}>
            <Field label="Event title" isRequired error={errors.name}><Input value={values.name} onChange={set("name")} /></Field>
            <Field label="Ticket code" isRequired error={errors.symbol} help="Short name shown in wallets, such as CMN">
              <Input value={values.symbol} onChange={set("symbol")} />
            </Field>
          </SimpleGrid>
          <DetailsFields values={values} set={set} errors={errors} />
        </Stack>
      </Card>
      <Card>
        <Heading as="h2" size="md" mb={5}>Tickets</Heading>
        <SimpleGrid columns={{ base: 1, md: 2 }} spacing={5}>
          <Field label="Number of tickets" isRequired error={errors.supply}><Input value={values.supply} onChange={set("supply")} inputMode="numeric" /></Field>
          <Field label="Ticket price" isRequired error={errors.price} help="Test ETH, no real value"><Eth value={values.price} onChange={set("price")} /></Field>
        </SimpleGrid>
      </Card>
      <Card>
        <Heading as="h2" size="md" mb={5}>Resale</Heading>
        <Checkbox isChecked={values.canBeResold} onChange={set("canBeResold")}>Let ticket holders resell</Checkbox>
        {values.canBeResold && (
          <SimpleGrid columns={{ base: 1, md: 3 }} spacing={5} mt={5}>
            <Field label="Lowest resale price" error={errors.minResale}><Eth value={values.minResale} onChange={set("minResale")} /></Field>
            <Field label="Highest resale price" error={errors.maxResale}><Eth value={values.maxResale} onChange={set("maxResale")} /></Field>
            <Field label="Your royalty" error={errors.royalty} help="Percent of each resale">
              <InputGroup><Input value={values.royalty} onChange={set("royalty")} inputMode="numeric" /><InputRightElement color="navy.500">%</InputRightElement></InputGroup>
            </Field>
          </SimpleGrid>
        )}
      </Card>
      <Notice>
        Ticket supply, price{parseEth(values.price) && ` (${formatEth(parseEth(values.price))})`} and resale rules can't be changed after you create the event. You open ticket sales in the next step.
      </Notice>
      {submitted && Object.keys(errors).length > 0 && <Notice status="error">Check the highlighted fields.</Notice>}
      <Box><Button type="submit" size="lg" isLoading={busy} loadingText="Creating event">Create event</Button></Box>
    </Stack>
  );
}

export default function CreateEvent() {
  return (
    <Page title="Create an event">
      <Ready wallet purpose="The wallet you connect becomes the organizer of the event."><Form /></Ready>
    </Page>
  );
}
