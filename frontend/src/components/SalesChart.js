import { useState } from "react";
import { Box, Flex, Heading, Text } from "@chakra-ui/react";
import { ethers } from "ethers";
import { clock } from "../lib/chain";
import { formatUsdt } from "../lib/money";
import { Card } from "./ui";

const HOUR = 3600, DAY = 86400;
const STEPS = [[300, "5 minutes"], [HOUR, "hour"], [DAY, "day"], [7 * DAY, "week"]];
const COLUMNS = 12;

/** Groups purchases into 12 equal periods that end now, using the shortest period that covers every sale */
function group(purchases) {
  const now = clock();
  const oldest = Math.min(...purchases.map((p) => p.at), now);
  const [size, unit] = STEPS.find(([s]) => now - oldest < s * COLUMNS) || [Math.ceil((now - oldest + 1) / COLUMNS), null];
  const columns = Array.from({ length: COLUMNS }, (_, i) => ({ from: now - size * (COLUMNS - i), count: 0, money: ethers.constants.Zero }));
  for (const { at, price } of purchases) {
    const column = columns[Math.min(COLUMNS - 1, Math.max(0, Math.floor((at - columns[0].from) / size)))];
    column.count++;
    column.money = column.money.add(price);
  }
  const format = size < DAY ? { hour: "numeric", minute: "2-digit" } : { day: "numeric", month: "short" };
  return { columns: columns.map((c) => ({ ...c, label: new Date(c.from * 1000).toLocaleString(undefined, format) })), unit };
}

/** Tickets sold over time. The exact figures are also in the table of sold tickets below it. */
export default function SalesChart({ purchases }) {
  const [active, setActive] = useState(null);
  if (!purchases.length) return null;
  const { columns, unit } = group(purchases);
  const highest = Math.max(...columns.map((c) => c.count));
  const shown = active === null ? null : columns[active];
  return (
    <Card>
      <Heading as="h2" size="md">Tickets sold over time</Heading>
      <Text color="navy.500" fontSize="sm" mb={5} aria-live="polite" minH="1.5em">
        {shown ? `From ${shown.label}: ${shown.count} ${shown.count === 1 ? "ticket" : "tickets"}, ${formatUsdt(shown.money)}` : unit ? `Each bar is one ${unit}, up to now` : "Twelve equal periods, up to now"}
      </Text>
      <Flex h="160px" align="flex-end" gap="2px" borderBottom="1px solid" borderColor="navy.200" role="img"
        aria-label={`Tickets sold in twelve periods up to now: ${columns.map((c) => c.count).join(", ")}`} onMouseLeave={() => setActive(null)}>
        {columns.map((c, i) => (
          <Flex key={c.from} flex="1" h="100%" direction="column" justify="flex-end" align="center" onMouseEnter={() => setActive(i)} onClick={() => setActive(i)}>
            {c.count === highest && columns.findIndex((x) => x.count === highest) === i && <Text fontSize="xs" fontWeight={700} color="navy.700">{c.count}</Text>}
            <Box w="100%" maxW="28px" h={c.count ? `${Math.max(3, (c.count / highest) * 82)}%` : 0} bg={active === i ? "brand.700" : "brand.500"} borderTopRadius="4px" transition="height .5s, background .15s" />
          </Flex>
        ))}
      </Flex>
      <Flex justify="space-between" mt={2} fontSize="xs" color="navy.500"><Text>{columns[0].label}</Text><Text>Now</Text></Flex>
    </Card>
  );
}
