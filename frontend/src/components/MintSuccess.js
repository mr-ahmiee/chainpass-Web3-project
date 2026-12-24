import { Box, Button, HStack, Modal, ModalBody, ModalCloseButton, ModalContent, ModalOverlay, SimpleGrid, Text, keyframes } from "@chakra-ui/react";
import { Link as RouterLink } from "react-router-dom";
import { CHAIN, explorerTx } from "../config";
import { ticketNumber } from "../lib/chain";
import { TicketArt } from "./Art";

const reveal = keyframes`0% { transform: perspective(900px) rotateY(-100deg) scale(.7); opacity: 0; } 60% { transform: perspective(900px) rotateY(14deg) scale(1.03); opacity: 1; } 100% { transform: none; }`;
const fall = keyframes`0% { transform: translate3d(0,-20px,0) rotate(0); opacity: 1; } 100% { transform: translate3d(var(--drift),460px,0) rotate(720deg); opacity: 0; }`;
const COLORS = ["#ff4fa0", "#5fd4ff", "#ffd36b", "#34d399", "#9b6bff"];
// Fixed positions, so the pieces do not jump when the page updates
const PIECES = Array.from({ length: 36 }, (_, i) => ({ left: (i * 37) % 100, delay: ((i * 53) % 90) / 100, drift: ((i * 71) % 160) - 80, color: COLORS[i % COLORS.length], round: i % 3 === 0 }));

/** Celebrates a confirmed purchase. ids: tickets read from the transaction itself. */
export default function MintSuccess({ event, tier, ids, hash, onClose }) {
  const many = ids.length > 1;
  return (
    <Modal isOpen onClose={onClose} isCentered size={many ? "2xl" : "md"} scrollBehavior="inside">
      <ModalOverlay bg="rgba(7,13,26,.82)" backdropFilter="blur(6px)" />
      <ModalContent className="ink" mx={4} bg="navy.900" color="white" overflow="hidden" data-minted={ids.length}>
        <Box position="absolute" inset={0} pointerEvents="none" aria-hidden="true">
          {PIECES.map((p, i) => (
            <Box key={i} position="absolute" top={0} left={`${p.left}%`} w="9px" h={p.round ? "9px" : "14px"} borderRadius={p.round ? "full" : "2px"} bg={p.color}
              style={{ "--drift": `${p.drift}px` }} animation={`${fall} 2.4s ${p.delay}s ease-in both`} />
          ))}
        </Box>
        <ModalCloseButton zIndex={2} />
        <ModalBody py={8} textAlign="center">
          <Text as="h2" fontSize="2xl" fontWeight={800}>{many ? `${ids.length} tickets are yours` : "Your ticket is yours"}</Text>
          <Text color="navy.100" mt={1} mb={6}>{many ? "Each one is its own NFT, with its own serial number and artwork." : `Ticket #${ticketNumber(ids[0])} is now an NFT in your wallet.`}</Text>
          <SimpleGrid columns={many ? { base: 2, sm: Math.min(4, ids.length) } : 1} spacing={3} maxW={many ? undefined : "300px"} mx="auto">
            {ids.map((id, i) => <Box key={id} animation={`${reveal} .9s ${0.1 + i * 0.12}s cubic-bezier(.2,.8,.2,1) both`}><TicketArt ticketId={id} event={event} tier={tier} large={!many} /></Box>)}
          </SimpleGrid>
          <HStack mt={7} justify="center" flexWrap="wrap">
            <Button as={RouterLink} to={many ? "/tickets" : `/tickets/${ids[0]}`} bg="brand.300" color="navy.900" _hover={{ bg: "brand.200" }}>{many ? "My tickets" : "View your ticket"}</Button>
            {explorerTx(hash) ? <Button as="a" href={explorerTx(hash)} target="_blank" rel="noreferrer" variant="outline" color="white" borderColor="navy.400" _hover={{ bg: "navy.700" }}>See it on {CHAIN.explorerName}</Button>
              : <Text fontSize="xs" color="navy.200" w="100%" wordBreak="break-all">{CHAIN.name} transaction {hash}</Text>}
          </HStack>
        </ModalBody>
      </ModalContent>
    </Modal>
  );
}
