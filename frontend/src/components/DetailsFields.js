import { FormControl, FormErrorMessage, FormHelperText, FormLabel, Input, SimpleGrid, Textarea } from "@chakra-ui/react";
import { ethers } from "ethers";
import { imageUrl } from "./ui";

const bytes = (text) => ethers.utils.toUtf8Bytes(text).length;
const pad = (n) => String(n).padStart(2, "0");

export function toLocalInput(seconds) {
  const d = new Date(seconds * 1000);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const toSeconds = (local) => Math.floor(new Date(local).getTime() / 1000);

export const toDetails = (values) => ({
  description: values.description.trim(),
  venue: values.venue.trim(),
  imageURI: values.imageURI.trim(),
  eventDate: toSeconds(values.date),
});

// The same limits as the contract, checked early so nobody pays for a refused transaction
export function detailErrors(values, earliest = 0) {
  const errors = {};
  if (!values.venue.trim()) errors.venue = "Enter a venue.";
  else if (bytes(values.venue.trim()) > 200) errors.venue = "Use a shorter venue name.";
  if (bytes(values.description.trim()) > 1000) errors.description = "Use a shorter description.";
  if (values.imageURI.trim() && !imageUrl(values.imageURI.trim())) errors.imageURI = "Use a link that starts with https:// or ipfs://.";
  else if (bytes(values.imageURI.trim()) > 500) errors.imageURI = "Use a shorter link.";
  if (!values.date) errors.date = "Choose a date and time.";
  else if (toSeconds(values.date) * 1000 < Date.now() + 60000) errors.date = "Choose a time in the future.";
  else if (toSeconds(values.date) < earliest) errors.date = "Once sales open, an event can be postponed but not moved earlier.";
  return errors;
}

export function Field({ label, help, error, children, ...props }) {
  return (
    <FormControl isInvalid={Boolean(error)} {...props}>
      <FormLabel>{label}</FormLabel>
      {children}
      {error ? <FormErrorMessage>{error}</FormErrorMessage> : help && <FormHelperText>{help}</FormHelperText>}
    </FormControl>
  );
}

export default function DetailsFields({ values, set, errors }) {
  return (
    <>
      <Field label="Description" error={errors.description} help="Public and permanent. Don't include private details.">
        <Textarea rows={4} value={values.description} onChange={set("description")} />
      </Field>
      <SimpleGrid columns={{ base: 1, md: 2 }} spacing={5}>
        <Field label="Venue" isRequired error={errors.venue}><Input value={values.venue} onChange={set("venue")} /></Field>
        <Field label="Date and time" isRequired error={errors.date} help="Your local time">
          <Input type="datetime-local" value={values.date} onChange={set("date")} />
        </Field>
      </SimpleGrid>
      <Field label="Banner image link" error={errors.imageURI} help="Optional. Without one, ChainPass draws a banner for you.">
        <Input type="url" value={values.imageURI} onChange={set("imageURI")} placeholder="https://" />
      </Field>
    </>
  );
}
