import { Box, Button, Flex, Heading, HStack, Link, Stack, Text } from "@chakra-ui/react";
import { ethers } from "ethers";
import { Link as RouterLink } from "react-router-dom";
import { useChainPass } from "../context/ChainPass";
import { percent, sameAddress, ticketNumber } from "../lib/chain";
import { formatUsdt } from "../lib/money";
import { TicketArt } from "./Art";
import PayButton from "./PayButton";
import { Address, Card, Price, TierPill } from "./ui";

function Listing({ listing, showEvent, onBought }) {
  const { account } = useChainPass();
  const { event, ticket } = listing;
  const price = ethers.BigNumber.from(listing.price);
  const share = (bps) => price.mul(bps).div(10000);
  // What this buyer would get back, which is less than the price paid
  const refund = ticket.refundValue.add(share(event.royaltyBps)).add(share(event.resaleFeeBps));
  const signed = { ticketId: listing.ticketId, price: listing.price, nonce: listing.nonce, expiry: listing.expiry };
  const number = ticketNumber(listing.ticketId);

  return (
    <Card py={4} data-listing={listing.ticketId}>
      <Flex justify="space-between" align={{ sm: "center" }} direction={{ base: "column", sm: "row" }} gap={5}>
        <Box as={RouterLink} to={`/tickets/${listing.ticketId}`} w={{ base: "100%", sm: "150px" }} flexShrink={0}>
          <TicketArt ticketId={listing.ticketId} event={event} tier={ticket.tier} />
        </Box>
        <Stack spacing={1} flex="1">
          <HStack><TierPill tier={ticket.tier} /></HStack>
          <Heading as="h3" size="sm" overflowWrap="anywhere">
            {showEvent && <><Link as={RouterLink} to={`/events/${event.id}`}>{event.name}</Link>, </>}ticket #{number}
          </Heading>
          <Price value={price} />
          <Text fontSize="sm" color="navy.500">
            Original price {formatUsdt(event.tiers[ticket.tier].price)}. Seller <Address value={listing.seller} />
          </Text>
          <Text fontSize="sm" color="navy.500">
            Includes {percent(event.royaltyBps)} organizer royalty and {percent(event.resaleFeeBps)} platform fee. If the event is cancelled you get back {formatUsdt(refund)}.
          </Text>
        </Stack>
        {sameAddress(listing.seller, account) ? (
          <Button as={RouterLink} to="/tickets" variant="outline" flexShrink={0}>Manage listing</Button>
        ) : (
          <PayButton flexShrink={0} label={`Buy ticket #${number}`} price={price} onPaid={onBought}
            call={(contract, permit) =>
              permit
                ? contract.buyListedTicketWithPermit(signed, listing.signature, permit)
                : contract.buyListedTicket(signed, listing.signature)}>
            Buy for {formatUsdt(price)}
          </PayButton>
        )}
      </Flex>
    </Card>
  );
}

export default function ResaleList({ listings, showEvent, onBought }) {
  return <Stack spacing={3}>{listings.map((l) => <Listing key={l.ticketId} listing={l} showEvent={showEvent} onBought={onBought} />)}</Stack>;
}
