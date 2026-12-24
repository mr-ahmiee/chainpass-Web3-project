import { Box, Flex, SimpleGrid, Text, keyframes } from "@chakra-ui/react";
import { isHidden } from "../config";
import { useChainPass } from "../context/ChainPass";
import { useLive } from "../context/useEvent";
import { api } from "../lib/api";
import { clock, shortAddress, ticketNumber } from "../lib/chain";
import { formatUsdt } from "../lib/money";
import { TxLink } from "./ui";

const pulse = keyframes`0% { box-shadow: 0 0 0 0 rgba(52,211,153,.6); } 100% { box-shadow: 0 0 0 10px rgba(52,211,153,0); }`;
export const LiveDot = () => <Box as="span" display="inline-block" w="9px" h="9px" borderRadius="full" bg="green.400" animation={`${pulse} 1.6s infinite`} aria-hidden="true" />;

function ago(at) {
  const s = Math.max(0, clock() - at);
  const [n, unit] = s < 60 ? [s, "second"] : s < 3600 ? [Math.floor(s / 60), "minute"] : s < 86400 ? [Math.floor(s / 3600), "hour"] : [Math.floor(s / 86400), "day"];
  return s < 5 ? "just now" : `${n} ${unit}${n === 1 ? "" : "s"} ago`;
}

/** Latest purchases and resales, read from the contract's log */
export default function Activity({ limit = 6 }) {
  const { events } = useChainPass();
  const { data, error } = useLive(() => api.get("/activity"), "activity");
  const name = (id) => events?.find((e) => e.id === id)?.name || `Event #${id}`;
  if (!data) return <Text color="navy.500">{error || "Loading the latest transactions."}</Text>;
  const trades = data.trades.filter((t) => !isHidden(t.eventId)).slice(0, limit);
  if (!trades.length) return <Text color="navy.500">No ticket has been sold yet. The first sale will show up here.</Text>;
  return (
    <SimpleGrid columns={{ base: 1, lg: 2 }} spacing={3}>
      {trades.map((t) => (
        <Flex key={`${t.txHash}-${t.ticketId}`} data-trade={t.ticketId} justify="space-between" gap={4} bg="surface" border="1px solid" borderColor="navy.100" borderRadius="12px" px={4} py={3}>
          <Box minW={0}>
            <Text fontWeight={700} noOfLines={1}>{name(t.eventId)}, ticket #{ticketNumber(t.ticketId)}</Text>
            <Text fontSize="sm" color="navy.500">{t.seller ? "Resold to" : "Bought by"} {shortAddress(t.buyer)} for {formatUsdt(t.price)}</Text>
          </Box>
          <Box textAlign="right" flexShrink={0}>
            <Text fontSize="xs" color="navy.500">{ago(t.at)}</Text>
            <TxLink hash={t.txHash}>View transaction</TxLink>
          </Box>
        </Flex>
      ))}
    </SimpleGrid>
  );
}
