import { useEffect, useRef, useState } from "react";
import {
  Alert, AlertDescription, AlertDialog, AlertDialogBody, AlertDialogContent, AlertDialogFooter, AlertDialogHeader, AlertDialogOverlay,
  AlertIcon, Badge, Box, Button, Center, Flex, FormControl, FormErrorMessage, FormHelperText, FormLabel, Heading, HStack, Link,
  Spinner, Stack, Table, TableContainer, Tbody, Text, Th, Thead, Tr, keyframes,
} from "@chakra-ui/react";
import { Link as RouterLink } from "react-router-dom";
import { useChainPass } from "../context/ChainPass";
import { TOKEN, explorerAddress, explorerTx } from "../config";
import { STATE, TIERS, clock, formatDate, shortAddress } from "../lib/chain";
import { formatPkr, formatUsdt } from "../lib/money";
import { EventArt } from "./Art";

export function LogoMark({ size = 32 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="15" fill="#0f8579" />
      <path d="M13 20h38v7a5 5 0 0 0 0 10v7H13v-7a5 5 0 0 0 0-10z" fill="#fff" />
      <path d="M25 32.5l5.2 5.2L40 27.5" fill="none" stroke="#0a1728" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** compact leaves room for the buttons beside it on a phone */
export function Logo({ color = "navy.900", compact }) {
  return (
    <HStack spacing={compact ? { base: 1.5, md: 2.5 } : 2.5}>
      <LogoMark size={compact ? 30 : 32} />
      <Text as="span" fontWeight={800} fontSize={compact ? { base: "md", sm: "xl" } : "xl"} letterSpacing="-0.03em" color={color}>
        ChainPass
      </Text>
    </HStack>
  );
}

/** Names the browser tab after the page */
export function useTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} | ChainPass` : "ChainPass | Own your ticket. Verify it on-chain.";
  }, [title]);
}

/** A wide picture that fades into navy, behind white text */
export const Backdrop = ({ src, position = "center", fade = "linear-gradient(90deg, rgba(7,16,29,.94) 0%, rgba(7,16,29,.72) 45%, rgba(7,16,29,.25) 100%)" }) => (
  <Box position="absolute" inset={0} aria-hidden="true">
    <Box as="img" src={src} alt="" w="100%" h="100%" objectFit="cover" objectPosition={position} display="block" />
    <Box position="absolute" inset={0} bg={fade} />
    <Box position="absolute" inset={0} bg="linear-gradient(180deg, transparent 55%, rgba(7,16,29,.75) 100%)" />
  </Box>
);

/** band: a picture in /bands for the pages that customers visit */
export const Page = ({ title, intro, action, band, children }) => {
  useTitle(title);
  const inside = { maxW: "1160px", mx: "auto", px: { base: 4, md: 8 } };
  const head = (
    <Flex justify="space-between" align={{ md: "flex-end" }} direction={{ base: "column", md: "row" }} gap={4}>
      <Box>
        <Heading as="h1" size={band ? "2xl" : "xl"} overflowWrap="anywhere">{title}</Heading>
        {intro && <Text mt={band ? 3 : 2} fontSize={band ? "lg" : undefined} color={band ? "navy.50" : "navy.500"} maxW="65ch">{intro}</Text>}
      </Box>
      {action}
    </Flex>
  );
  return (
    <>
      {band && <Box className="ink" position="relative" bg="navy.900" color="white" overflow="hidden"><Backdrop src={`/bands/${band}.jpg`} /><Box position="relative" {...inside} pt={{ base: 16, md: 28 }} pb={{ base: 8, md: 12 }}>{head}</Box></Box>}
      <Box {...inside} py={{ base: 8, md: 12 }}>
        {!band && <Box mb={8}>{head}</Box>}
        {children}
      </Box>
    </>
  );
};

export const Card = (props) => (
  <Box bg="surface" border="1px solid" borderColor="navy.100" borderRadius="16px" p={{ base: 4, md: 6 }} {...props} />
);

export const Stat = ({ label, value, note }) => (
  <Card p={5}>
    <Text fontSize="sm" color="navy.500" fontWeight={600}>{label}</Text>
    <Text fontSize="2xl" fontWeight={800} mt={1} overflowWrap="anywhere">{value}</Text>
    {note && <Text fontSize="xs" color="navy.500" mt={1}>{note}</Text>}
  </Card>
);

export function stateLabel(event) {
  if (event.state === STATE.ACTIVE) {
    if (clock() >= event.endsAt) return ["Ended", "gray"];
    if (clock() >= event.checkInAt) return ["Check-in open", "blue"];
    return event.left === 0 ? ["Sold out", "orange"] : ["On sale", "green"];
  }
  return {
    [STATE.DRAFT]: ["Not on sale yet", "gray"],
    [STATE.COMPLETED]: ["Completed, awaiting settlement", "purple"],
    [STATE.CANCELLED]: ["Cancelled", "red"],
    [STATE.DISPUTED]: ["Under review", "orange"],
    [STATE.SETTLED]: ["Completed", "gray"],
  }[event.state];
}

/** Ticket price with its approximate PKR value */
export function Price({ value, size = "md", inline = false }) {
  const { rate } = useChainPass();
  const pkr = rate && `≈ ${formatPkr(value, rate.rate)}`;
  if (inline) return <>{formatUsdt(value)}{pkr && ` (${pkr})`}</>;
  return (
    <Box>
      <Text fontWeight={800} fontSize={size === "lg" ? "3xl" : "md"} lineHeight={1.2}>{formatUsdt(value)}</Text>
      {pkr && <Text fontSize={size === "lg" ? "md" : "xs"} color="navy.500">{pkr}</Text>}
    </Box>
  );
}

export function RateNote() {
  const { rate } = useChainPass();
  if (!TOKEN.inDollars) return <Text fontSize="xs" color="navy.500">{TOKEN.name} has no cash value. You can get it for free.</Text>;
  if (!rate) return <Text fontSize="xs" color="navy.500">The PKR estimate is unavailable right now.</Text>;
  return (
    <Text fontSize="xs" color={rate.stale ? "orange.700" : "navy.500"} fontWeight={rate.stale ? 700 : 400}>
      {rate.stale && "This PKR rate is out of date. "}
      PKR is an estimate at Rs {rate.rate.toFixed(2)} per USDT, from {rate.source}, updated {formatDate(rate.updatedAt)}. You pay in USDT.
    </Text>
  );
}

export const Pill = (props) => <Badge borderRadius="full" px={3} py={1} textTransform="none" fontWeight={700} {...props} />;

export function StageBadge({ event }) {
  const [label, colorScheme] = stateLabel(event);
  return <Pill colorScheme={colorScheme}>{label}</Pill>;
}

export function Address({ value }) {
  const url = explorerAddress(value);
  const text = <Text as="span" fontFamily="mono" fontSize="sm" title={value}>{shortAddress(value)}</Text>;
  return url ? <Link href={url} isExternal color="brand.600">{text}</Link> : text;
}

/** Link to a transaction on the block explorer. The local chain has no explorer, so only the hash is shown there. */
export function TxLink({ hash, children }) {
  if (!hash) return null;
  const url = explorerTx(hash);
  const text = <Text as="span" fontFamily={children ? undefined : "mono"} fontSize="sm" title={hash}>{children || shortAddress(hash)}</Text>;
  return url ? <Link href={url} isExternal color="brand.600" textDecoration="underline">{text}</Link> : <Text as="span" fontFamily="mono" fontSize="sm" title={hash}>{shortAddress(hash)}</Text>;
}

const shimmer = keyframes`from { transform: translateX(-100%); } to { transform: translateX(300%); }`;
const throb = keyframes`0%, 100% { opacity: 1; } 50% { opacity: .55; }`;
const LEVELS = {
  good: { fill: "linear-gradient(90deg,#0f8579,#34d399)", track: "green.100", color: "green.700" },
  low: { fill: "linear-gradient(90deg,#d97706,#fbbf24)", track: "orange.100", color: "orange.700" },
  last: { fill: "linear-gradient(90deg,#b91c1c,#f87171)", track: "red.100", color: "red.700" },
};

/** How many tickets are left. The bar empties and turns from green to orange to red. The total is not shown. */
export function Availability({ left, supply, large }) {
  const share = supply ? left / supply : 0;
  // Starts full and runs down to the real figure
  const [width, setWidth] = useState(100);
  useEffect(() => {
    const timer = setTimeout(() => setWidth(left ? Math.max(3, share * 100) : 100), 120);
    return () => clearTimeout(timer);
  }, [left, share]);
  const name = share > 0.4 ? "good" : share > 0.2 ? "low" : "last";
  const level = LEVELS[name];
  return (
    <Box data-left={left} data-level={left ? name : "none"}>
      <Flex justify="space-between" align="baseline" mb={1.5} fontSize="sm">
        <Text fontWeight={800} fontSize={large ? "lg" : "sm"} color={level.color} animation={left && name === "last" ? `${throb} 1.6s ease-in-out infinite` : undefined}>
          {left ? `${left.toLocaleString()} ${left === 1 ? "ticket" : "tickets"} left` : "SOLD OUT"}
        </Text>
        <Text color="navy.500" fontSize="xs" fontWeight={600}>{left ? { good: "Available", low: "Selling fast", last: "Almost gone" }[name] : ""}</Text>
      </Flex>
      <Box h={large ? "12px" : "8px"} bg={level.track} borderRadius="full" overflow="hidden" aria-hidden="true">
        <Box h="100%" w={`${width}%`} borderRadius="full" bg={level.fill} position="relative" overflow="hidden" transition="width 1.4s cubic-bezier(.2,.8,.2,1), background .6s">
          {left > 0 && <Box position="absolute" inset={0} w="35%" bg="linear-gradient(90deg,transparent,rgba(255,255,255,.65),transparent)" animation={`${shimmer} 2.6s ease-in-out infinite`} />}
        </Box>
      </Box>
    </Box>
  );
}

/** Days, hours and minutes until an event starts */
export function Countdown({ until }) {
  const [now, setNow] = useState(clock);
  useEffect(() => {
    const timer = setInterval(() => setNow(clock()), 15000);
    return () => clearInterval(timer);
  }, []);
  const left = until - now;
  if (left <= 0) return null;
  const parts = [[Math.floor(left / 86400), "days"], [Math.floor(left / 3600) % 24, "hours"], [Math.floor(left / 60) % 60, "min"]];
  return (
    <HStack spacing={2} role="timer" aria-label={`Starts in ${parts.map((p) => p.join(" ")).join(", ")}`}>
      {parts.map(([value, unit]) => (
        <Box key={unit} aria-hidden="true" minW="62px" textAlign="center" bg="rgba(10,23,40,.72)" border="1px solid" borderColor="whiteAlpha.300" borderRadius="12px" px={2} py={2} sx={{ backdropFilter: "blur(8px)" }}>
          <Text fontSize="xl" fontWeight={800} lineHeight={1.1} color="white" sx={{ fontVariantNumeric: "tabular-nums" }}>{value}</Text>
          <Text fontSize="xs" color="navy.100">{unit}</Text>
        </Box>
      ))}
    </HStack>
  );
}

/** Day and month in a small calendar tile */
const DateTile = ({ at }) => {
  const part = (options) => new Date(at * 1000).toLocaleDateString("en-GB", { timeZone: "Asia/Karachi", ...options });
  return (
    <Box className="ink" position="absolute" top={3} right={3} bg="white" color="navy.900" borderRadius="12px" px={3} py={1.5} textAlign="center" lineHeight={1.1} boxShadow="0 8px 20px -8px rgba(0,0,0,.6)" aria-hidden="true">
      <Text fontSize="xl" fontWeight={800}>{part({ day: "numeric" })}</Text>
      <Text fontSize="xs" fontWeight={700} color="brand.600">{part({ month: "short" })}</Text>
    </Box>
  );
};

const TIER_STYLES = [
  { bg: "navy.100", color: "navy.700" },
  { bgGradient: "linear(to-r, #f7dc85, #e0a93a)", color: "#3d2700" },
  { bgGradient: "linear(to-r, #cfeffb, #cdbdff, #ffd0ee)", color: "#2a1b57" },
];
export const TierPill = ({ tier }) => <Pill {...TIER_STYLES[tier]}>{TIERS[tier]}</Pill>;

/** Lowest ticket price, marked "From" when the event has several types */
export function FromPrice({ event }) {
  if (!event.tiers || event.tiers.length === 1) return <Price value={event.price} />;
  const lowest = event.tiers.reduce((min, t) => (t.price.lt(min) ? t.price : min), event.price);
  return <><Text as="span" fontSize="xs" color="navy.500">From</Text><Price value={lowest} /></>;
}

export function EventCard({ event, to, sample, footer }) {
  const body = (
    <Stack as="article" h="100%" spacing={0} bg="surface" border="1px solid" borderColor="navy.100" borderRadius="20px" overflow="hidden" boxShadow="0 10px 30px -22px rgba(10,23,40,.6)"
      transition="transform .25s, border-color .25s, box-shadow .25s" sx={{ "& [data-art]": { transition: "transform .6s" } }}
      _hover={to ? { borderColor: "brand.400", boxShadow: "0 18px 40px -18px rgba(10,23,40,.45)", transform: "translateY(-4px)", "& [data-art]": { transform: "scale(1.06)" } } : undefined}>
      <Box overflow="hidden" position="relative">
        <EventArt event={event} h="240px" data-art />
        {!sample && <DateTile at={event.startsAt} />}
        <HStack position="absolute" top={3} left={3}>
          {event.featured && <Pill bg="#ffd23f" color="#3d2700">★ Featured</Pill>}
          {event.category && <Pill bg="rgba(10,23,40,.78)" color="white">{event.category}</Pill>}
        </HStack>
      </Box>
      <Stack p={5} spacing={2} flex="1">
        <HStack justify="space-between" align="flex-start">
          {sample ? <Pill colorScheme="orange">Sample event</Pill> : <StageBadge event={event} />}
          <Box textAlign="right"><FromPrice event={event} /></Box>
        </HStack>
        <Heading as="h3" size="md" overflowWrap="anywhere">{event.name}</Heading>
        {event.artist && <Text fontSize="sm" fontWeight={700} color="brand.600">{event.artist}</Text>}
        <Text fontSize="sm" color="navy.500">{formatDate(event.startsAt)}</Text>
        <Text fontSize="sm" color="navy.500" noOfLines={1}>{event.place || event.venue || "Venue not announced"}</Text>
        {footer || (!sample && (
          <Box mt="auto" pt={3}>{event.onSale ? <Availability left={event.left} supply={event.supply} /> : <Text fontSize="sm" color="navy.500">Ticket sales are closed.</Text>}</Box>
        ))}
      </Stack>
    </Stack>
  );
  return to ? <Link as={RouterLink} to={to} _hover={{ textDecoration: "none" }} borderRadius="20px">{body}</Link> : body;
}

export const EmptyState = ({ title, children, action }) => (
  <Card textAlign="center" py={12}>
    <Center mb={4}><LogoMark size={44} /></Center>
    <Heading as="h2" size="md">{title}</Heading>
    <Text color="navy.500" mt={2} mb={action ? 6 : 0} maxW="46ch" mx="auto">{children}</Text>
    {action}
  </Card>
);

export const Loading = ({ label = "Loading from the blockchain" }) => (
  <Center py={16} role="status"><Spinner color="brand.500" mr={3} /><Text color="navy.500">{label}</Text></Center>
);

export const Notice = ({ status = "info", children }) => (
  <Alert status={status} borderRadius="12px" alignItems="flex-start">
    <AlertIcon /><AlertDescription>{children}</AlertDescription>
  </Alert>
);

// Shows children only once a wallet is connected and event data has loaded
export function Ready({ wallet = false, purpose, children }) {
  const { account, connect, connecting, events, loadError, refresh } = useChainPass();
  if (wallet && !account) {
    return (
      <EmptyState title="Connect your wallet" action={<Button onClick={() => connect()} isLoading={connecting}>Connect wallet</Button>}>
        {purpose}
      </EmptyState>
    );
  }
  if (!events && loadError) {
    return <EmptyState title="Events could not be loaded" action={<Button onClick={refresh}>Try again</Button>}>{loadError}</EmptyState>;
  }
  if (!events) return <Loading />;
  return children;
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

export const Row = ({ label, children }) => (
  <Flex justify="space-between" gap={4} py={2.5} borderBottom="1px solid" borderColor="navy.50" _last={{ border: 0 }}>
    <Text as="dt" color="navy.500">{label}</Text>
    <Box as="dd" fontWeight={600} textAlign="right" overflowWrap="anywhere">{children}</Box>
  </Flex>
);

/** A table on wide screens. On a phone each row becomes a small card, with the column names beside the values. */
export const asCards = (head) => ({
  "@media (max-width: 47.99em)": {
    whiteSpace: "normal",
    "& table, & tbody": { display: "block" },
    "& thead": { position: "absolute", w: "1px", h: "1px", overflow: "hidden", clipPath: "inset(50%)" },
    "& tr": { display: "block", bg: "navy.50", borderRadius: "12px", px: 3, py: 2, mb: 2.5 },
    "& td": { display: "flex", justifyContent: "space-between", gap: 4, px: 0, py: 1, border: 0, textAlign: "right", overflowWrap: "anywhere", minW: "0 !important" },
    "& td:empty": { display: "none" },
    ...Object.fromEntries(head.map((name, i) => [`& td:nth-of-type(${i + 1})::before`, { content: `"${name}"`, color: "navy.500", fontWeight: 600, flexShrink: 0, textAlign: "left" }])),
  },
});

export const DataTable = ({ head, children }) => (
  <TableContainer tabIndex={0} maxH="420px" overflowY="auto" sx={asCards(head)}>
    <Table size="sm"><Thead><Tr>{head.map((h) => <Th key={h} textTransform="none" letterSpacing={0}>{h}</Th>)}</Tr></Thead><Tbody>{children}</Tbody></Table>
  </TableContainer>
);

export function Confirm({ title, children, confirm, danger, onConfirm, onClose, isDisabled }) {
  const cancel = useRef();
  return (
    <AlertDialog isOpen onClose={onClose} leastDestructiveRef={cancel} isCentered>
      <AlertDialogOverlay />
      <AlertDialogContent mx={4}>
        <AlertDialogHeader>{title}</AlertDialogHeader>
        <AlertDialogBody>{children}</AlertDialogBody>
        <AlertDialogFooter>
          <Button ref={cancel} variant="ghost" onClick={onClose}>Go back</Button>
          <Button ml={3} colorScheme={danger ? "red" : "brand"} isDisabled={isDisabled} onClick={() => { onClose(); onConfirm(); }}>{confirm}</Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
