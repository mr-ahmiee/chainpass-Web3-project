import { Button, Flex, Heading, Link, Stack, Text } from "@chakra-ui/react";
import { Link as RouterLink } from "react-router-dom";
import { useChainPass } from "../context/ChainPass";
import { eventContract, formatEth, sameAddress } from "../lib/chain";
import { Address, Card } from "./ui";

// Buying a resale ticket: the buyer asks, the seller approves, then the buyer pays
function ResaleAction({ ticket }) {
  const { account, connect, transact } = useChainPass();
  if (!account) return <Button onClick={() => connect()}>Connect to buy</Button>;
  if (sameAddress(ticket.holder, account)) return <Button as={RouterLink} to="/tickets" variant="outline">Manage listing</Button>;
  if (sameAddress(ticket.approvedBuyer, account)) {
    return (
      <Button
        onClick={() =>
          transact(`Buy ticket #${ticket.id}`, (signer) =>
            eventContract(ticket.event, signer).buyTicketFromUser(ticket.id, { value: ticket.resalePrice }))
        }
      >
        Pay {formatEth(ticket.resalePrice)}
      </Button>
    );
  }
  if (ticket.approvedBuyer) return <Text fontSize="sm" color="navy.500">Reserved for another buyer</Text>;
  if (sameAddress(ticket.registeredBuyer, account)) return <Text fontSize="sm" color="navy.500">Waiting for the seller to approve you</Text>;
  return (
    <Button
      onClick={() => transact(`Request ticket #${ticket.id}`, (signer) => eventContract(ticket.event, signer).registerAsBuyer(ticket.id))}
    >
      Ask to buy
    </Button>
  );
}

export default function ResaleList({ tickets, events, showEvent }) {
  return (
    <Stack spacing={3}>
      {tickets.map((ticket) => {
        const event = events.find((e) => e.address === ticket.event);
        return (
          <Card key={`${ticket.event}-${ticket.id}`} py={4}>
            <Flex justify="space-between" align={{ sm: "center" }} direction={{ base: "column", sm: "row" }} gap={4}>
              <Stack spacing={1}>
                <Heading as="h3" size="sm" overflowWrap="anywhere">
                  {showEvent && <><Link as={RouterLink} to={`/events/${event.address}`}>{event.name}</Link>, </>}ticket #{ticket.id}
                </Heading>
                <Text fontSize="sm" color="navy.500">
                  {formatEth(ticket.resalePrice)} (original price {formatEth(event.price)}). Seller <Address value={ticket.holder} />
                </Text>
              </Stack>
              <ResaleAction ticket={ticket} />
            </Flex>
          </Card>
        );
      })}
    </Stack>
  );
}
