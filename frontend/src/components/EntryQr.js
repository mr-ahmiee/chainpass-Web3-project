import { useEffect, useRef, useState } from "react";
import { Box, Button, Progress, Stack, Text } from "@chakra-ui/react";
import { QRCodeSVG } from "qrcode.react";
import { useChainPass } from "../context/ChainPass";
import { api } from "../lib/api";
import { STATE, clock, errorMessage, formatDate } from "../lib/chain";
import { QR_LIFETIME_SECONDS, createEntryCode } from "../lib/sign";
import { Notice } from "./ui";

// Stop showing a code a little early, so one scanned at the last second is still accepted
const SHOWN_SECONDS = QR_LIFETIME_SECONDS - 30;
const STATUS_EVERY_MS = 3000;

function LiveCode({ ticket }) {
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

  if (checkedInAt) return <Notice status="success">Checked in {formatDate(checkedInAt)}. Enjoy the event.</Notice>;
  if (!code) {
    return (
      <Stack spacing={4} align="flex-start">
        <Text>Your wallet will ask you to sign. This is not a transaction, so there is no network fee. The code works for {SHOWN_SECONDS / 60} minutes.</Text>
        {error && <Notice status="error">{error}</Notice>}
        <Button size="lg" onClick={create} isLoading={busy} loadingText="Sign in your wallet">Create entry QR</Button>
      </Stack>
    );
  }
  return (
    <Stack align="center" spacing={4}>
      <Box p={3} bg="white" border="1px solid" borderColor="navy.100" borderRadius="16px">
        <QRCodeSVG value={code} size={288} level="L" marginSize={2} title="Entry QR code" style={{ maxWidth: "100%", height: "auto" }} data-testid="entry-qr" />
      </Box>
      <Box w="100%">
        <Text textAlign="center" fontWeight={700}>Works for {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</Text>
        <Progress value={(left / SHOWN_SECONDS) * 100} size="sm" borderRadius="full" mt={2} aria-label="Time left" />
      </Box>
      <Text fontSize="sm" color="navy.500" textAlign="center">Show this to gate staff. Don't share it: the first scan uses your ticket.</Text>
      <Button variant="outline" onClick={create} isLoading={busy}>New code</Button>
    </Stack>
  );
}

/** The only code that opens the gate. It is signed on demand and never part of the NFT picture. */
export default function EntryQr({ ticket, event }) {
  if (event.state === STATE.CANCELLED) return <Text color="navy.500">This event was cancelled, so there is no entry.</Text>;
  if (event.state !== STATE.ACTIVE || clock() >= event.endsAt) return <Text color="navy.500">This event has ended.</Text>;
  if (!event.checkInOpen) return <Text color="navy.500">Your entry QR appears here when check-in opens, {formatDate(event.checkInAt)}.</Text>;
  return <LiveCode ticket={ticket} />;
}
