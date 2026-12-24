import { useEffect, useState } from "react";
import { Box, Center, Flex, Skeleton, Text } from "@chakra-ui/react";
import { STATE, TIERS, eventIdOf, ticketNumber } from "../lib/chain";

const RETRIES = 2;
const RETRY_MS = 1500;

/** An image with a loading skeleton. It tries again twice, then shows the fallback. */
function Picture({ src, alt, fallback, ...props }) {
  const [state, setState] = useState({ src, attempt: 0, status: "loading" });
  // A different picture starts from the beginning
  const current = state.src === src ? state : { src, attempt: 0, status: "loading" };
  const { attempt, status } = current;

  useEffect(() => {
    if (status !== "waiting") return undefined;
    const timer = setTimeout(() => setState({ src, attempt: attempt + 1, status: "loading" }), RETRY_MS * 2 ** attempt);
    return () => clearTimeout(timer);
  }, [status, attempt, src]);

  const failed = () => setState({ src, attempt, status: attempt < RETRIES ? "waiting" : "failed" });
  return (
    <Box position="relative" overflow="hidden" data-picture={status} {...props}>
      {status === "failed" || !src ? fallback : (
        <>
          {status !== "ready" && <Skeleton position="absolute" inset={0} startColor="navy.100" endColor="navy.200" />}
          {status !== "waiting" && (
            <Box as="img" key={attempt} src={attempt ? `${src}${src.includes("?") ? "&" : "?"}retry=${attempt}` : src} alt={alt}
              w="100%" h="100%" objectFit="cover" display="block" opacity={status === "ready" ? 1 : 0} transition="opacity .25s"
              onLoad={() => setState({ src, attempt, status: "ready" })} onError={failed} />
          )}
        </>
      )}
    </Box>
  );
}

const COLORS = [["#0f2239", "#24a99c"], ["#4a1273", "#ff7cc0"], ["#214067", "#f2b84b"], ["#6b1a55", "#ff9d45"]];

function Rings({ id }) {
  const seed = Number(id) * 137;
  const [background, line] = COLORS[Number(id) % COLORS.length];
  const x = 60 + (seed % 280);
  return (
    <Box as="svg" viewBox="0 0 400 220" preserveAspectRatio="xMidYMid slice" w="100%" h="100%" display="block" aria-hidden="true">
      <rect width="400" height="220" fill={background} />
      {[30, 62, 94, 126, 158, 190, 222, 254].map((r) => (
        <circle key={r} cx={x} cy="220" r={r} fill="none" stroke={line} strokeWidth="9" opacity={1 - r / 290} />
      ))}
    </Box>
  );
}

/** Artwork of an event: the organizer's poster, or the theme drawn by the server */
export const EventArt = ({ event, ...props }) => (
  <Picture src={event.image || (event.ref && `/api/artwork/${event.ref}`)} alt="" fallback={<Rings id={event.id} />} {...props} />
);

/** A ticket in plain HTML, so its owner still sees what it is when the picture cannot be loaded */
function PlainTicket({ event, tier, ticketId }) {
  const [background, line] = COLORS[(event?.id || 1) % COLORS.length];
  return (
    <Flex bg={background} color="white" h="100%" p="8%" direction="column" justify="space-between" border="3px solid" borderColor={line} borderRadius="inherit">
      <Flex justify="space-between" fontWeight={800} fontSize="sm"><Text>ChainPass</Text><Text color={line}>{TIERS[tier]}</Text></Flex>
      <Box>
        <Text fontWeight={800} fontSize="xl" lineHeight={1.2} noOfLines={3}>{event?.name}</Text>
        {ticketId && <Text mt={2} fontFamily="mono">#{ticketNumber(ticketId)}</Text>}
        <Text mt={2} fontSize="xs">The ticket picture could not be loaded. Your ticket is not affected.</Text>
      </Box>
    </Flex>
  );
}

/** The NFT picture of a sold ticket, the same one wallets read from the metadata */
export function TicketArt({ ticketId, event, tier, large, ...props }) {
  const number = String(ticketNumber(ticketId)).padStart(5, "0");
  // After the event the server prints that across the picture. A new address skips the copy the browser kept.
  const query = [!large && "size=small", (event?.ended || event?.state === STATE.CANCELLED) && "ended=1"].filter(Boolean).join("&");
  return (
    <Picture src={`/api/tickets/${ticketId}/image.jpg${query && `?${query}`}`} sx={{ aspectRatio: "1" }} borderRadius="16px" bg="navy.900"
      alt={`${TIERS[tier]} ticket ${number} for ${event?.name || `event ${eventIdOf(ticketId)}`}`}
      fallback={<PlainTicket event={event} tier={tier} ticketId={ticketId} />} {...props} />
  );
}

/** How a ticket type of this event looks, before one is bought */
export const DesignArt = ({ event, tier, ...props }) => (
  <Picture src={event.ref && `/api/artwork/${event.ref}/${tier}`} alt={`${TIERS[tier]} ticket design`} sx={{ aspectRatio: "1" }} borderRadius="14px" bg="navy.900"
    fallback={<PlainTicket event={event} tier={tier} />} {...props} />
);

export const PreviewArt = ({ image, tier, busy }) => (
  <Box position="relative" sx={{ aspectRatio: "1" }} borderRadius="14px" overflow="hidden" bg="navy.100">
    {image ? <Box as="img" src={image} alt={`${tier} ticket design`} w="100%" h="100%" display="block" opacity={busy ? 0.6 : 1} transition="opacity .2s" />
      : <Center h="100%"><Skeleton position="absolute" inset={0} /></Center>}
  </Box>
);
