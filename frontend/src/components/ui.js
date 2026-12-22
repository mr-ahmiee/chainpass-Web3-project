import {
  Alert, AlertDescription, AlertIcon, Badge, Box, Button, Center, Flex, Heading, HStack, Image, Link, Spinner, Stack, Text,
} from "@chakra-ui/react";
import { Link as RouterLink } from "react-router-dom";
import { useChainPass } from "../context/ChainPass";
import { explorerAddress } from "../config";
import { STAGE, formatDate, formatEth, shortAddress } from "../lib/chain";

export function LogoMark({ size = 32 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="15" fill="#0f8579" />
      <path d="M13 20h38v7a5 5 0 0 0 0 10v7H13v-7a5 5 0 0 0 0-10z" fill="#fff" />
      <path d="M25 32.5l5.2 5.2L40 27.5" fill="none" stroke="#0a1728" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Logo({ color = "navy.900" }) {
  return (
    <HStack spacing={2.5}>
      <LogoMark />
      <Text as="span" fontWeight={800} fontSize="xl" letterSpacing="-0.03em" color={color}>
        ChainPass
      </Text>
    </HStack>
  );
}

export const Page = ({ title, intro, action, children }) => (
  <Box maxW="1160px" mx="auto" px={{ base: 4, md: 8 }} py={{ base: 8, md: 12 }}>
    <Flex justify="space-between" align={{ md: "flex-end" }} direction={{ base: "column", md: "row" }} gap={4} mb={8}>
      <Box>
        <Heading as="h1" size="xl" overflowWrap="anywhere">{title}</Heading>
        {intro && <Text mt={2} color="navy.500" maxW="65ch">{intro}</Text>}
      </Box>
      {action}
    </Flex>
    {children}
  </Box>
);

export const Card = (props) => (
  <Box bg="white" border="1px solid" borderColor="navy.100" borderRadius="16px" p={{ base: 4, md: 6 }} {...props} />
);

export const Stat = ({ label, value, note }) => (
  <Card p={5}>
    <Text fontSize="sm" color="navy.500" fontWeight={600}>{label}</Text>
    <Text fontSize="2xl" fontWeight={800} mt={1} overflowWrap="anywhere">{value}</Text>
    {note && <Text fontSize="xs" color="navy.500" mt={1}>{note}</Text>}
  </Card>
);

export function stageLabel(event) {
  if (event.stage === STAGE.ACTIVE && event.left === 0) return ["Sold out", "orange"];
  return {
    [STAGE.PREP]: ["Not on sale yet", "gray"],
    [STAGE.ACTIVE]: ["On sale", "green"],
    [STAGE.CHECKIN]: ["Check-in open", "blue"],
    [STAGE.CANCELLED]: ["Cancelled", "red"],
    [STAGE.CLOSED]: ["Ended", "gray"],
  }[event.stage];
}

export const Pill = (props) => <Badge borderRadius="full" px={3} py={1} textTransform="none" fontWeight={700} {...props} />;

export function StageBadge({ event }) {
  const [label, colorScheme] = stageLabel(event);
  return <Pill colorScheme={colorScheme}>{label}</Pill>;
}

export function Address({ value }) {
  const url = explorerAddress(value);
  const text = <Text as="span" fontFamily="mono" fontSize="sm" title={value}>{shortAddress(value)}</Text>;
  return url ? <Link href={url} isExternal color="brand.600">{text}</Link> : text;
}

// Only plain web or IPFS images; anything else falls back to the generated artwork
export function imageUrl(uri) {
  if (/^ipfs:\/\/[\w./-]+$/.test(uri || "")) return uri.replace("ipfs://", "https://ipfs.io/ipfs/");
  return /^https:\/\/\S+$/.test(uri || "") ? uri : null;
}

const ART = [["#0f2239", "#24a99c"], ["#07453f", "#8edbd2"], ["#214067", "#f2b84b"], ["#17304f", "#ef8a6f"]];

export function EventArt({ event, ...props }) {
  const seed = parseInt((event.address || "0x0").slice(2, 8), 16) || event.name.length;
  const [background, line] = ART[seed % ART.length];
  const x = 60 + (seed % 280);
  const artwork = (
    <Box as="svg" viewBox="0 0 400 220" preserveAspectRatio="xMidYMid slice" w="100%" h="100%" aria-hidden="true">
      <rect width="400" height="220" fill={background} />
      {[30, 62, 94, 126, 158, 190, 222, 254].map((r) => (
        <circle key={r} cx={x} cy="220" r={r} fill="none" stroke={line} strokeWidth="9" opacity={1 - r / 290} />
      ))}
    </Box>
  );
  const url = imageUrl(event.imageURI);
  return (
    <Box overflow="hidden" bg={background} {...props}>
      {url ? <Image src={url} alt="" w="100%" h="100%" objectFit="cover" fallback={artwork} referrerPolicy="no-referrer" /> : artwork}
    </Box>
  );
}

export function EventCard({ event, to, sample, footer }) {
  const body = (
    <Stack as="article" h="100%" spacing={0} bg="white" border="1px solid" borderColor="navy.100" borderRadius="16px" overflow="hidden"
      transition="border-color .15s, box-shadow .15s" _hover={to ? { borderColor: "brand.400", boxShadow: "md" } : undefined}>
      <EventArt event={event} h="170px" />
      <Stack p={5} spacing={2} flex="1">
        <HStack justify="space-between">
          {sample ? <Pill colorScheme="orange">Sample event</Pill> : <StageBadge event={event} />}
          <Text fontWeight={800}>{formatEth(event.price)}</Text>
        </HStack>
        <Heading as="h3" size="md" overflowWrap="anywhere">{event.name}</Heading>
        <Text fontSize="sm" color="navy.500">{formatDate(event.date)}</Text>
        <Text fontSize="sm" color="navy.500" noOfLines={1}>{event.venue || "Venue not announced"}</Text>
        {footer || (!sample && (
          <Text fontSize="sm" fontWeight={600} mt="auto" pt={2}>{event.left} of {event.supply} tickets left</Text>
        ))}
      </Stack>
    </Stack>
  );
  return to ? <Link as={RouterLink} to={to} _hover={{ textDecoration: "none" }} borderRadius="16px">{body}</Link> : body;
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
