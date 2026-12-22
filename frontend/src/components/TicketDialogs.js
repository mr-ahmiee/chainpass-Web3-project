import { useEffect, useRef, useState } from "react";
import {
  Box, Button, Center, FormControl, FormErrorMessage, FormHelperText, FormLabel, Input, InputGroup, InputRightElement, Modal, ModalBody,
  ModalCloseButton, ModalContent, ModalFooter, ModalHeader, ModalOverlay, Progress, Stack, Text,
} from "@chakra-ui/react";
import { ethers } from "ethers";
import { QRCodeSVG } from "qrcode.react";
import { useChainPass } from "../context/ChainPass";
import { TICKET, errorMessage, eventContract, formatEth } from "../lib/chain";
import { QR_LIFETIME_SECONDS, createEntryCode } from "../lib/qr";
import { Notice } from "./ui";

export function parseEth(text) {
  try {
    const value = ethers.utils.parseEther(text.trim());
    return value.gte(0) ? value : null;
  } catch (_) {
    return null;
  }
}

// Stop showing a code a little early, so one scanned at the last second still has time to confirm
const SHOWN_SECONDS = QR_LIFETIME_SECONDS - 30;

export function QrDialog({ ticket, event, onClose }) {
  const { getSigner } = useChainPass();
  const [code, setCode] = useState(null);
  const [left, setLeft] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const until = useRef(0);
  const used = ticket.status === TICKET.USED;

  useEffect(() => {
    if (!code) return undefined;
    const timer = setInterval(() => {
      const seconds = Math.ceil((until.current - Date.now()) / 1000);
      setLeft(Math.max(0, seconds));
      if (seconds <= 0) setCode(null);
    }, 500);
    return () => clearInterval(timer);
  }, [code]);

  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      const next = await createEntryCode(await getSigner(), event.address, ticket.id);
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
        <ModalHeader pr={12} overflowWrap="anywhere">{event.name}, ticket #{ticket.id}</ModalHeader>
        <ModalCloseButton />
        <ModalBody pb={8}>
          {used ? <Notice status="success">This ticket is checked in. Enjoy the event.</Notice> : code ? (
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
              <Text>Your wallet will ask you to sign. Signing is free and sends no transaction. The code works for about {Math.round(SHOWN_SECONDS / 60 * 2) / 2} minutes.</Text>
              {error && <Notice status="error">{error}</Notice>}
              <Center><Button size="lg" onClick={create} isLoading={busy} loadingText="Sign in your wallet">Create entry QR</Button></Center>
            </Stack>
          )}
        </ModalBody>
      </ModalContent>
    </Modal>
  );
}

export function SellDialog({ ticket, event, onClose }) {
  const { transact } = useChainPass();
  const [price, setPrice] = useState("");
  const [busy, setBusy] = useState(false);
  const value = parseEth(price);
  const inRange = value && value.gte(event.minResalePrice) && value.lte(event.maxResalePrice);
  const royalty = value && value.mul(event.royaltyPercent).div(100);
  const fee = value && value.mul(event.platformFeeBps).div(10000);

  const list = async (e) => {
    e.preventDefault();
    if (!inRange) return;
    setBusy(true);
    const receipt = await transact(`List ticket #${ticket.id}`, (signer) => eventContract(event.address, signer).setTicketForSale(ticket.id, value));
    setBusy(false);
    if (receipt) onClose();
  };

  return (
    <Modal isOpen onClose={onClose} isCentered>
      <ModalOverlay />
      <ModalContent as="form" onSubmit={list} mx={4}>
        <ModalHeader pr={12}>Resell ticket #{ticket.id}</ModalHeader>
        <ModalCloseButton />
        <ModalBody>
          <FormControl isInvalid={price !== "" && !inRange}>
            <FormLabel>Your price</FormLabel>
            <InputGroup>
              <Input value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" autoComplete="off" />
              <InputRightElement w={14} color="navy.500">ETH</InputRightElement>
            </InputGroup>
            <FormErrorMessage>Enter a price from {formatEth(event.minResalePrice)} to {formatEth(event.maxResalePrice)}.</FormErrorMessage>
            {(price === "" || inRange) && <FormHelperText>Allowed: {formatEth(event.minResalePrice)} to {formatEth(event.maxResalePrice)}</FormHelperText>}
          </FormControl>
          {inRange && (
            <Text mt={4} fontSize="sm">
              You receive <b>{formatEth(value.sub(royalty).sub(fee))}</b> after {formatEth(royalty)} royalty and {formatEth(fee)} platform fee.
            </Text>
          )}
          <Text mt={4} fontSize="sm" color="navy.500">You approve the buyer before they pay. Your earnings then wait in My tickets for you to withdraw.</Text>
        </ModalBody>
        <ModalFooter><Button type="submit" isDisabled={!inRange} isLoading={busy} loadingText="Listing">List for resale</Button></ModalFooter>
      </ModalContent>
    </Modal>
  );
}
