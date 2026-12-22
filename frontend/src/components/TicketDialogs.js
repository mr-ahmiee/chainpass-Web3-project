import { useState } from "react";
import {
  Box, Button, Input, InputGroup, InputRightElement, Modal, ModalBody, ModalCloseButton, ModalContent, ModalFooter, ModalHeader,
  ModalOverlay, Select, Stack, Text, Textarea, useToast,
} from "@chakra-ui/react";
import { TOKEN } from "../config";
import { useChainPass } from "../context/ChainPass";
import { api } from "../lib/api";
import { clock, errorMessage, percent, resaleLimits, ticketNumber } from "../lib/chain";
import { formatUsdt, parseUsdt } from "../lib/money";
import { signListing, signReport } from "../lib/sign";
import { Field, Notice, Price } from "./ui";

const DAY = 86400;

export function SellDialog({ ticket, event, onClose, onListed }) {
  const { getSigner } = useChainPass();
  const toast = useToast();
  const [price, setPrice] = useState("");
  const [days, setDays] = useState("7");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const value = parseUsdt(price);
  const [lowest, highest] = resaleLimits(event, ticket.tier);
  const inRange = value && value.gt(0) && value.gte(lowest) && value.lte(highest);
  const royalty = value && value.mul(event.royaltyBps).div(10000);
  const fee = value && value.mul(event.resaleFeeBps).div(10000);

  const list = async (e) => {
    e.preventDefault();
    if (!inRange) return;
    setBusy(true);
    setError(null);
    try {
      const listing = {
        ticketId: ticket.id, price: value.toString(), nonce: ticket.listingNonce.toString(), expiry: Math.min(clock() + Number(days) * DAY, event.checkInAt),
      };
      await api.post("/listings", { ...listing, signature: await signListing(await getSigner(), listing) });
      toast({ title: `Ticket #${ticketNumber(ticket.id)} is listed`, status: "success", duration: 7000, isClosable: true });
      onListed();
      onClose();
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };

  const range = `${formatUsdt(lowest)} to ${formatUsdt(highest)}`;
  return (
    <Modal isOpen onClose={onClose} isCentered>
      <ModalOverlay />
      <ModalContent as="form" onSubmit={list} mx={4}>
        <ModalHeader pr={12}>Resell ticket #{ticketNumber(ticket.id)}</ModalHeader>
        <ModalCloseButton />
        <ModalBody>
          <Stack spacing={4}>
            <Field label="Your price" error={price !== "" && !inRange && `Enter a price from ${range}.`} help={`Allowed: ${range}`}>
              <InputGroup>
                <Input value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" autoComplete="off" />
                <InputRightElement w={20} color="navy.500">{TOKEN.symbol}</InputRightElement>
              </InputGroup>
            </Field>
            <Field label="List for">
              <Select value={days} onChange={(e) => setDays(e.target.value)}>
                <option value="1">1 day</option><option value="3">3 days</option><option value="7">7 days</option>
              </Select>
            </Field>
            {inRange && (
              <Box fontSize="sm">
                <Text>
                  You receive <b><Price inline value={value.sub(royalty).sub(fee)} /></b> when it sells, after {formatUsdt(royalty)} royalty ({percent(event.royaltyBps)}) and {formatUsdt(fee)} platform fee ({percent(event.resaleFeeBps)}).
                </Text>
              </Box>
            )}
            <Text fontSize="sm" color="navy.500">
              Listing is a signature, with no network fee. Anyone can then buy at this price until it expires. To change the price or stop the sale early you need to remove the listing, which is a transaction with a small network fee.
            </Text>
            {error && <Notice status="error">{error}</Notice>}
          </Stack>
        </ModalBody>
        <ModalFooter><Button type="submit" isDisabled={!inRange} isLoading={busy} loadingText="Sign in your wallet">List for resale</Button></ModalFooter>
      </ModalContent>
    </Modal>
  );
}

export function ReportDialog({ ticket, event, onClose }) {
  const { getSigner } = useChainPass();
  const toast = useToast();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const text = message.trim();
  const valid = text.length >= 10 && text.length <= 500;
  const send = async (e) => {
    e.preventDefault();
    if (!valid) return;
    setBusy(true);
    setError(null);
    try {
      await api.post("/reports", { ticketId: ticket.id, message: text, signature: await signReport(await getSigner(), ticket.id, text) });
      toast({ title: "Report sent", description: "ChainPass reviews reports before the organizer is paid.", status: "success", duration: 7000, isClosable: true });
      onClose();
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };
  return (
    <Modal isOpen onClose={onClose} isCentered>
      <ModalOverlay />
      <ModalContent as="form" onSubmit={send} mx={4}>
        <ModalHeader pr={12} overflowWrap="anywhere">Report a problem with {event.name}</ModalHeader>
        <ModalCloseButton />
        <ModalBody>
          <Field label="What went wrong?" help="10 to 500 characters. ChainPass sees this with your wallet address.">
            <Textarea rows={4} maxLength={500} value={message} onChange={(e) => setMessage(e.target.value)} />
          </Field>
          {error && <Box mt={4}><Notice status="error">{error}</Notice></Box>}
        </ModalBody>
        <ModalFooter><Button type="submit" isDisabled={!valid} isLoading={busy} loadingText="Sign in your wallet">Sign and send</Button></ModalFooter>
      </ModalContent>
    </Modal>
  );
}
