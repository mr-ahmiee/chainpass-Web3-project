import { useEffect, useRef, useState } from "react";
import {
  Box, Button, Center, Input, InputGroup, InputRightElement, Modal, ModalBody, ModalCloseButton, ModalContent, ModalFooter, ModalHeader,
  ModalOverlay, Progress, Select, Stack, Text, Textarea, useToast,
} from "@chakra-ui/react";
import { QRCodeSVG } from "qrcode.react";
import { TOKEN } from "../config";
import { useChainPass } from "../context/ChainPass";
import { api } from "../lib/api";
import { clock, errorMessage, formatDate, percent, ticketNumber } from "../lib/chain";
import { formatUsdt, parseUsdt } from "../lib/money";
import { QR_LIFETIME_SECONDS, createEntryCode, signListing, signReport } from "../lib/sign";
import { Field, Notice, Price } from "./ui";

// Stop showing a code a little early, so one scanned at the last second is still accepted
const SHOWN_SECONDS = QR_LIFETIME_SECONDS - 30;
const STATUS_EVERY_MS = 3000;

export function QrDialog({ ticket, event, onClose }) {
  const { getSigner } = useChainPass();
  const [code, setCode] = useState(null);
  const [left, setLeft] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [checkedInAt, setCheckedInAt] = useState(null);
  const until = useRef(0);

  useEffect(() => {
    if (!code) return undefined;
    const countdown = setInterval(() => {
      const seconds = Math.ceil((until.current - Date.now()) / 1000);
      setLeft(Math.max(0, seconds));
      if (seconds <= 0) setCode(null);
    }, 500);
    const status = setInterval(
      () => api.post("/entry-status", { code }).then((r) => r.checkedInAt && setCheckedInAt(r.checkedInAt), () => {}),
      STATUS_EVERY_MS
    );
    return () => {
      clearInterval(countdown);
      clearInterval(status);
    };
  }, [code]);

  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      const next = await createEntryCode(await getSigner(), ticket.id);
      until.current = Date.now() + SHOWN_SECONDS * 1000;
      setLeft(SHOWN_SECONDS);
      setCode(next);
    } catch (e) {
      setError(errorMessage(e));
    }
    setBusy(false);
  };

  return (
    <Modal isOpen onClose={onClose} size={{ base: "full", sm: "md" }}>
      <ModalOverlay />
      <ModalContent>
        <ModalHeader pr={12} overflowWrap="anywhere">{event.name}, ticket #{ticketNumber(ticket.id)}</ModalHeader>
        <ModalCloseButton />
        <ModalBody pb={8}>
          {checkedInAt ? <Notice status="success">Checked in {formatDate(checkedInAt)}. Enjoy the event.</Notice> : code ? (
            <Stack align="center" spacing={4}>
              <Box p={4} bg="white" border="1px solid" borderColor="navy.100" borderRadius="16px">
                <QRCodeSVG value={code} size={288} level="L" marginSize={2} title="Entry QR code" style={{ maxWidth: "100%", height: "auto" }} data-testid="entry-qr" />
              </Box>
              <Box w="100%">
                <Text textAlign="center" fontWeight={700}>Works for {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</Text>
                <Progress value={(left / SHOWN_SECONDS) * 100} size="sm" borderRadius="full" mt={2} aria-label="Time left" />
              </Box>
              <Text fontSize="sm" color="navy.500" textAlign="center">Show this to gate staff. Don't share it: the first scan uses your ticket.</Text>
              <Button variant="outline" onClick={create} isLoading={busy}>New code</Button>
            </Stack>
          ) : (
            <Stack spacing={5}>
              <Text>Your wallet will ask you to sign. This is not a transaction, so there is no network fee. The code works for {SHOWN_SECONDS / 60} minutes.</Text>
              {error && <Notice status="error">{error}</Notice>}
              <Center><Button size="lg" onClick={create} isLoading={busy} loadingText="Sign in your wallet">Create entry QR</Button></Center>
            </Stack>
          )}
        </ModalBody>
      </ModalContent>
    </Modal>
  );
}

const DAY = 86400;

export function SellDialog({ ticket, event, onClose, onListed }) {
  const { getSigner } = useChainPass();
  const toast = useToast();
  const [price, setPrice] = useState("");
  const [days, setDays] = useState("7");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const value = parseUsdt(price);
  const inRange = value && value.gt(0) && value.gte(event.minResalePrice) && value.lte(event.maxResalePrice);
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

  const range = `${formatUsdt(event.minResalePrice)} to ${formatUsdt(event.maxResalePrice)}`;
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
