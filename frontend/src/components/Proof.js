import { Box, Button, Heading, HStack, Link, SimpleGrid, Text } from "@chakra-ui/react";
import { ADDRESSES, CHAIN, TOKEN, explorerAddress } from "../config";
import { shortAddress } from "../lib/chain";

const CONTRACTS = [
  ["NFT tickets", "ChainPass Ticket (CPASS), ERC-721", "Creates every ticket, holds the payments and enforces the resale limits.", ADDRESSES.tickets],
  ["Currency", `${TOKEN.name} (${TOKEN.symbol}), ERC-20`, TOKEN.inDollars ? "Test money that stands in for USDT." : "1,000,000,000 in total and nobody can create more. Each wallet can claim 1,000 a week for free.", ADDRESSES.token],
  ["Payouts", "Platform wallet", "Receives the platform fee and pays organizers who have no wallet.", ADDRESSES.platform],
].filter(([, , , address]) => address);

/** The contracts as small links, for the footer */
export const Contracts = (props) => CHAIN.explorer && ADDRESSES.tickets ? (
  <HStack spacing={5} fontSize="xs" flexWrap="wrap" {...props}>
    <Text fontWeight={700}>On {CHAIN.name}</Text>
    {CONTRACTS.map(([name, , , address]) => <Link key={name} href={explorerAddress(address)} isExternal textDecoration="underline">{name} {shortAddress(address)}</Link>)}
  </HStack>
) : null;

/** The contracts with what each one does, and a button that opens it on the block explorer */
export default function Proof() {
  return (
    <SimpleGrid columns={{ base: 1, md: 3 }} spacing={5} data-proof>
      {CONTRACTS.map(([name, kind, text, address]) => (
        <Box key={name} display="flex" flexDirection="column" bg="rgba(15,34,57,.82)" border="1px solid" borderColor="whiteAlpha.300" borderRadius="20px" p={6} sx={{ backdropFilter: "blur(10px)" }}>
          <Heading as="h3" size="md">{name}</Heading>
          <Text mt={1} fontWeight={700} color="brand.200" fontSize="sm">{kind}</Text>
          <Text mt={3} color="navy.100">{text}</Text>
          <Text mt={4} mb={5} fontFamily="mono" fontSize="xs" color="navy.100" overflowWrap="anywhere">{address}</Text>
          {CHAIN.explorer && <Button as="a" mt="auto" href={explorerAddress(address)} target="_blank" rel="noreferrer" variant="outline" color="white" borderColor="navy.300" _hover={{ bg: "navy.600" }}>View on {CHAIN.explorerName}</Button>}
        </Box>
      ))}
    </SimpleGrid>
  );
}
