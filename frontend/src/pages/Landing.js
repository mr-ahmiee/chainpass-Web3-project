import {
  Accordion, AccordionButton, AccordionIcon, AccordionItem, AccordionPanel, Box, Button, Flex, Grid, Heading, HStack, Image, Link,
  SimpleGrid, Stack, Text,
} from "@chakra-ui/react";
import { ethers } from "ethers";
import { Link as RouterLink } from "react-router-dom";
import { EventCard, Loading } from "../components/ui";
import { IS_DEPLOYED } from "../config";
import { useChainPass } from "../context/ChainPass";
import { STAGE } from "../lib/chain";

const SAMPLES = [
  { address: "0x000001", name: "Campus Music Night", venue: "University Auditorium", price: "0.01" },
  { address: "0x000002", name: "Student Startup Expo", venue: "Exhibition Hall", price: "0.005" },
  { address: "0x000003", name: "Inter-College Cricket Final", venue: "Sports Ground", price: "0.008" },
].map((event) => ({ ...event, price: ethers.utils.parseEther(event.price), date: 0 }));

const STEPS = [
  ["Buy with your wallet", "The organizer's contract takes payment and issues your ticket in the same transaction."],
  ["Keep it or resell it", "Your ticket stays in your wallet. If plans change, list it within the organizer's price limits."],
  ["Show a fresh QR", "At the door, your wallet signs a QR code that works for about three minutes."],
  ["Check in once", "Gate staff scan it and the contract marks the ticket used. It cannot be used again."],
];

const FAQ = [
  ["Do I need real money?", "No. ChainPass runs on a test network. Test ETH is free and has no real value."],
  ["What do I need to buy a ticket?", "A browser wallet such as MetaMask, switched to the network named at the top of this page, with a little test ETH."],
  ["Can someone copy my QR code?", "A copy stops working after a few minutes, and a ticket can only be checked in once. Don't share a live QR code: whoever is scanned first gets in."],
  ["What happens if an event is cancelled?", "Current ticket holders can withdraw the original ticket price. A buyer who paid more on resale gets the original price back, not the resale price."],
  ["When does the organizer get paid?", "Ticket money stays in the event contract. The organizer can withdraw it after the event has started and been closed."],
  ["What if the gate has no internet?", "The scanner shows Cannot verify and never shows Valid. Staff then follow the organizer's fallback procedure."],
];

const Section = ({ children, bg, ...props }) => (
  <Box as="section" bg={bg} {...props}>
    <Box maxW="1160px" mx="auto" px={{ base: 4, md: 8 }} py={{ base: 14, md: 20 }}>{children}</Box>
  </Box>
);

const Title = ({ children, intro }) => (
  <Box mb={10} maxW="60ch">
    <Heading as="h2" fontSize={{ base: "2xl", md: "4xl" }}>{children}</Heading>
    {intro && <Text mt={3} fontSize="lg" opacity={0.8}>{intro}</Text>}
  </Box>
);

const Fact = ({ title, children }) => (
  <Box borderTop="2px solid" borderColor="brand.400" pt={4}>
    <Heading as="h3" size="sm">{title}</Heading>
    <Text mt={2} opacity={0.8}>{children}</Text>
  </Box>
);

function UpcomingEvents() {
  const { events, loadError } = useChainPass();
  if (IS_DEPLOYED && !events && !loadError) return <Loading />;
  const upcoming = (events || [])
    .filter((e) => e.stage === STAGE.ACTIVE && e.date * 1000 > Date.now())
    .sort((a, b) => a.date - b.date)
    .slice(0, 3);
  return (
    <>
      {!upcoming.length && (
        <Text mb={5} color="navy.500">
          {loadError ? "Live events could not be loaded." : "No live events are on sale right now."} These samples show what a listing looks like and can't be bought.
        </Text>
      )}
      <SimpleGrid columns={{ base: 1, md: 3 }} spacing={6}>
        {upcoming.length
          ? upcoming.map((e) => <EventCard key={e.address} event={e} to={`/events/${e.address}`} />)
          : SAMPLES.map((e) => <EventCard key={e.address} event={e} sample />)}
      </SimpleGrid>
    </>
  );
}

const Result = ({ color, title, children }) => (
  <Box bg={color} color="white" borderRadius="14px" p={5}>
    <Text fontWeight={800} fontSize="xl">{title}</Text>
    <Text fontSize="sm" mt={1}>{children}</Text>
  </Box>
);

export default function Landing() {
  return (
    <>
      <Section bg="navy.900" color="white">
        <Grid templateColumns={{ base: "1fr", lg: "1fr 1.1fr" }} gap={{ base: 10, lg: 14 }} alignItems="center">
          <Box>
            <Heading as="h1" fontSize={{ base: "4xl", md: "6xl" }} lineHeight={1.05}>
              Own Your Ticket. <Box as="span" color="brand.300">Verify It <Box as="span" whiteSpace="nowrap">On-Chain.</Box></Box>
            </Heading>
            <Text fontSize="lg" color="navy.100" mt={6} maxW="48ch">
              Buy event tickets straight from the organizer, resell them within fair price limits, and check in with a QR code that only works once.
            </Text>
            <HStack mt={8} spacing={3} flexWrap="wrap">
              <Button as={RouterLink} to="/events" size="lg" bg="brand.300" color="navy.900" _hover={{ bg: "brand.200" }}>Browse events</Button>
              <Button as={RouterLink} to="/organizer" size="lg" variant="outline" color="white" borderColor="navy.400" _hover={{ bg: "navy.700" }}>Create an event</Button>
            </HStack>
          </Box>
          <Image src="/hero.jpg" alt="Illustration of a concertgoer holding a phone with a ticket QR code outside a venue" borderRadius="20px" w="100%" />
        </Grid>
      </Section>

      <Section>
        <Flex justify="space-between" align="flex-start" gap={4}>
          <Title>Upcoming events</Title>
          <Button as={RouterLink} to="/events" variant="ghost" flexShrink={0}>See all</Button>
        </Flex>
        <UpcomingEvents />
      </Section>

      <Section bg="white">
        <Title>How ChainPass works</Title>
        <SimpleGrid as="ol" listStyleType="none" columns={{ base: 1, sm: 2, lg: 4 }} spacing={8}>
          {STEPS.map(([title, text], i) => (
            <Box as="li" key={title}>
              <Text fontSize="3xl" fontWeight={800} color="brand.500">{i + 1}</Text>
              <Heading as="h3" size="sm" mt={2}>{title}</Heading>
              <Text mt={2} color="navy.500">{text}</Text>
            </Box>
          ))}
        </SimpleGrid>
      </Section>

      <Section>
        <Title intro="Each ticket is an NFT: a record on the blockchain that says which wallet owns it.">Your wallet holds the ticket</Title>
        <SimpleGrid columns={{ base: 1, md: 3 }} spacing={8}>
          <Fact title="Ownership is public">Anyone can check that a ticket is real and which wallet address holds it.</Fact>
          <Fact title="No personal details">Tickets store a wallet address, never your name, email or phone number.</Fact>
          <Fact title="No side deals">Tickets only move through ChainPass resale, so a seller cannot send the same ticket twice.</Fact>
        </SimpleGrid>
      </Section>

      <Section bg="navy.800" color="white">
        <Title intro="The contract enforces these rules, so no website can skip them.">Resale with limits</Title>
        <SimpleGrid columns={{ base: 1, md: 3 }} spacing={8}>
          <Fact title="Price floor and ceiling">The organizer sets the lowest and highest resale price. Listings outside that range are refused.</Fact>
          <Fact title="Organizer royalty">A share of every resale goes to the organizer, shown before you list or buy.</Fact>
          <Fact title="Seller approves the buyer">A buyer asks for the ticket, the seller approves, then the buyer pays and receives it in one step.</Fact>
        </SimpleGrid>
      </Section>

      <Section>
        <Grid templateColumns={{ base: "1fr", lg: "1fr 1fr" }} gap={12} alignItems="center">
          <Box>
            <Title intro="The QR code is signed by the ticket owner's wallet, tied to one event, and expires within minutes.">A QR check-in that works once</Title>
            <Text color="navy.500">
              Only gate staff chosen by the organizer can check tickets in. The green result appears after the blockchain confirms the entry, not before.
            </Text>
          </Box>
          <Stack spacing={3} aria-label="Examples of scanner results">
            <Text fontSize="sm" color="navy.500" fontWeight={600}>What staff see (examples)</Text>
            <Result color="green.700" title="Valid">Checked in. Let them in.</Result>
            <Result color="red.700" title="Already used">This ticket was checked in earlier.</Result>
            <Result color="orange.700" title="Cannot verify">No connection. The ticket was not checked.</Result>
          </Stack>
        </Grid>
      </Section>

      <Section bg="white">
        <Title>For organizers</Title>
        <SimpleGrid columns={{ base: 1, md: 2 }} spacing={8}>
          <Fact title="Set your own rules">Choose supply, price, resale range and royalty when you create the event.</Fact>
          <Fact title="See sales as they happen">Tickets sold, resales, royalties and check-ins are read directly from the contract.</Fact>
          <Fact title="Control your gate team">Add or remove staff wallets for each event at any time.</Fact>
          <Fact title="Handle changes fairly">Postpone an event, or cancel it and let ticket holders withdraw their refund.</Fact>
        </SimpleGrid>
        <Button as={RouterLink} to="/organizer/new" mt={10} size="lg">Create an event</Button>
      </Section>

      <Section>
        <Title>Questions</Title>
        <Accordion allowToggle maxW="80ch">
          {FAQ.map(([question, answer]) => (
            <AccordionItem key={question} borderColor="navy.100">
              <h3>
                <AccordionButton py={4}>
                  <Text flex="1" textAlign="left" fontWeight={700}>{question}</Text><AccordionIcon />
                </AccordionButton>
              </h3>
              <AccordionPanel pb={5} color="navy.600">{answer}</AccordionPanel>
            </AccordionItem>
          ))}
        </Accordion>
        <Text mt={6} fontSize="sm" color="navy.500">
          Need a wallet? Get MetaMask from its <Link href="https://metamask.io" isExternal textDecoration="underline">official website</Link>.
        </Text>
      </Section>
    </>
  );
}
