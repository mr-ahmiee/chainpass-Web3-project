import {
  Accordion, AccordionButton, AccordionIcon, AccordionItem, AccordionPanel, Box, Button, Flex, Grid, Heading, HStack, Image, Link,
  SimpleGrid, Stack, Table, TableContainer, Tbody, Td, Text, Th, Thead, Tr, keyframes,
} from "@chakra-ui/react";
import { Link as RouterLink } from "react-router-dom";
import Activity, { LiveDot } from "../components/Activity";
import { DesignArt, EventArt } from "../components/Art";
import Proof from "../components/Proof";
import Sponsors from "../components/Sponsors";
import { Backdrop, Countdown, EventCard, FromPrice, Loading, Pill, asCards, useTitle } from "../components/ui";
import { CHAIN, GAS, IS_DEPLOYED, TOKEN, isHidden } from "../config";
import { useChainPass } from "../context/ChainPass";
import { CATEGORIES, TIERS, clock } from "../lib/chain";
import { parseUsdt } from "../lib/money";

const SAMPLES = [
  { id: 1, name: "Campus Music Night", venue: "University Auditorium", price: "10", image: "/samples/music.jpg" },
  { id: 2, name: "Student Startup Expo", venue: "Exhibition Hall", price: "5", image: "/samples/expo.jpg" },
  { id: 3, name: "Inter-College Cricket Final", venue: "Sports Ground", price: "8", image: "/samples/cricket.jpg" },
].map((event) => ({ ...event, price: parseUsdt(event.price), startsAt: 0 }));

const STEPS = [
  ["Connect and pay once", `Pay in ${TOKEN.name}${TOKEN.inDollars ? ", with the approximate PKR value beside it" : ""}. Your payment goes into escrow and the ticket arrives in the same transaction.`],
  ["Keep it or resell it", "Your ticket stays in your wallet. If plans change, list it within the organizer's price limits."],
  ["Show a fresh QR", "At the door, your wallet signs a QR code that works for a few minutes. There is no network fee for this."],
  ["Walk in once", "Staff scan the code, ChainPass checks the owner on the blockchain, and the ticket cannot be used for entry again."],
];

const FAQ = [
  ["Do I need real money?", CHAIN.testnet
    ? `No. ChainPass runs on a test network with ${TOKEN.name}, which has no real value. You can get some from the wallet menu.`
    : `Only for network fees, usually a few rupees or less. They are paid in ${CHAIN.coin} on ${CHAIN.name}. Tickets are paid in ${TOKEN.name}, which has no cash value. You can get 1,000 ${TOKEN.symbol} a week for free from the wallet menu.`],
  ["What do I need to buy a ticket?", `A wallet such as MetaMask on the network named at the top of this page, some ${TOKEN.symbol}, and a little ${GAS} for the network fee.`],
  ["When do I pay a network fee?", "When you buy a ticket, buy on resale, remove a resale listing or collect a refund. Listing a ticket, creating a QR code and being scanned at the gate are not transactions, so they have no network fee."],
  ["Who holds my money?", "The ChainPass contract. It can pay the organizer and the platform fee after a completed event, or refund ticket holders after a cancelled one. ChainPass decides which of the two applies, but cannot send the money anywhere else."],
  ["What happens if an event is cancelled?", "The current ticket holder collects the original ticket price plus the royalty and platform fee held from resales of that ticket. Any extra profit a reseller already received is not refunded, and each listing shows the refund you would get."],
  ["Can someone copy my QR code?", "A copy stops working after a few minutes, and each ticket is let in only once. Don't share a live QR code: whoever is scanned first gets in."],
  ["Does an organizer need a crypto wallet?", "No. An organizer signs in with a username and password. Without a wallet, ChainPass pays their share directly after the event."],
  ["When does the organizer get paid?", "After the event ends, ChainPass marks it completed and a waiting period for problem reports passes."],
  ["Can I pay in rupees?", TOKEN.inDollars
    ? "Not yet. PKR amounts are estimates to help you compare. Prices are fixed in USDT and do not change with the exchange rate."
    : `No. Tickets are paid only in ${TOKEN.symbol}.`],
  ["What if the gate has no internet?", "The scanner shows Cannot verify and never shows Valid. Staff then follow the event's fallback procedure."],
];

const Section = ({ children, bg, backdrop, ...props }) => (
  <Box as="section" bg={bg} {...props}>
    {backdrop}
    <Box position="relative" maxW="1160px" mx="auto" px={{ base: 4, md: 8 }} py={{ base: 14, md: 20 }}>{children}</Box>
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

// Each step of the product, and what it writes to the blockchain
const COST_HEAD = ["Step", "Transaction", "Who pays the fee"];
const COSTS = [
  ["Sign up as an organizer, request an event", "No", "Nobody"],
  ["Approve, settle or cancel an event", "Yes", "ChainPass"],
  ["Browse events, connect a wallet", "No", "Nobody"],
  ["Buy up to 10 tickets", "Yes, one", "Customer"],
  ["Create ticket artwork", "No", "Nobody"],
  ["List a ticket for resale", "No, a signature", "Nobody"],
  ["Buy a resale ticket", "Yes, one", "Buyer"],
  ["Create an entry QR code", "No, a signature", "Nobody"],
  ["Scan a QR code at the gate", "No, only a check", "Nobody"],
  ["Collect a refund", "Yes, one", "Customer"],
];

const float = keyframes`0%, 100% { translate: 0 0; } 50% { translate: 0 -14px; }`;
const FAN = [["-9deg", "-22%", "4%", 0], ["8deg", "22%", "4%", 1.3], ["0deg", "0%", "0%", 0.6]];

/** Real ticket designs from the next events */
function Hero() {
  const { events } = useChainPass();
  const next = (events || []).filter((e) => e.onSale && e.ref && !isHidden(e.id)).sort((a, b) => b.featured - a.featured || a.startsAt - b.startsAt);
  if (!next.length) return <Box />;
  // The best type of up to three events, so the pictures differ
  const picks = [0, 1, 2].map((i) => next[i % next.length]).map((event, i) => ({ event, tier: Math.max(0, event.tiers.length - 1 - Math.floor(i / next.length)) }));
  return (
    <Box position="relative" sx={{ aspectRatio: { base: "1.15", md: "1.25" } }} data-hero="tickets">
      <Box position="absolute" inset="8%" borderRadius="full" bg="radial-gradient(circle, rgba(7,16,29,.75), transparent 70%)" filter="blur(20px)" />
      {picks.map(({ event, tier }, i) => {
        const [turn, x, y, delay] = FAN[i];
        return (
          <Box key={i} as={RouterLink} to={`/events/${event.id}`} aria-label={event.name} position="absolute" left="20%" top="8%" w="60%" zIndex={i} transform={`translate(${x}, ${y}) rotate(${turn})`}
            transition="transform .4s" _hover={{ transform: `translate(${x}, ${y}) rotate(0deg) scale(1.05)`, zIndex: 4 }}>
            <Box animation={`${float} 6s ${delay}s ease-in-out infinite`}><DesignArt event={event} tier={tier} borderRadius="20px" boxShadow="0 30px 60px -20px rgba(0,0,0,.7)" /></Box>
          </Box>
        );
      })}
    </Box>
  );
}

/** The next event across the whole width */
function Spotlight({ event }) {
  return (
    <Box className="ink" position="relative" borderRadius="24px" overflow="hidden" bg="navy.900" color="white" mb={6} boxShadow="0 30px 60px -36px rgba(10,23,40,.9)" data-spotlight={event.id}>
      <EventArt event={event} position="absolute" inset={0} h="100%" w="100%" />
      <Box position="absolute" inset={0} bg={{ base: "linear-gradient(180deg, rgba(7,16,29,.1), rgba(7,16,29,.93) 70%)", md: "linear-gradient(90deg, rgba(7,16,29,.94) 0%, rgba(7,16,29,.7) 42%, rgba(7,16,29,.05) 85%)" }} />
      <Flex position="relative" direction="column" justify="flex-end" align="flex-start" minH={{ base: "460px", md: "440px" }} p={{ base: 5, md: 10 }} maxW="640px">
        <HStack><Pill bg="brand.300" color="navy.900">Next event</Pill>{event.category && <Pill bg="rgba(10,23,40,.78)" color="white">{event.category}</Pill>}</HStack>
        <Heading as="h3" mt={4} fontSize={{ base: "3xl", md: "5xl" }} lineHeight={1.05} overflowWrap="anywhere">{event.name}</Heading>
        <Text mt={3} fontSize="lg">{[event.artist, event.place].filter(Boolean).join(" · ")}</Text>
        <Box mt={5}><Countdown until={event.startsAt} /></Box>
        <HStack mt={6} spacing={5} align="center">
          <Button as={RouterLink} to={`/events/${event.id}`} size="lg" bg="brand.300" color="navy.900" _hover={{ bg: "brand.200" }}>Get tickets</Button>
          <Box sx={{ "& p, & span": { color: "white" } }}><FromPrice event={event} /></Box>
        </HStack>
      </Flex>
    </Box>
  );
}

const drift = keyframes`from { transform: translateX(0); } to { transform: translateX(-50%); }`;

/** Every ticket type of the events on sale, in a slow moving row */
function TicketWall() {
  const { events } = useChainPass();
  const designs = (events || []).filter((e) => e.onSale && e.ref && !isHidden(e.id)).flatMap((event) => event.tiers.map((_, tier) => ({ event, tier })));
  if (designs.length < 4) return null;
  return (
    <Box as="section" className="ink" bg="navy.900" color="white" py={{ base: 14, md: 20 }} overflow="hidden" aria-label="Ticket designs">
      <Box maxW="1160px" mx="auto" px={{ base: 4, md: 8 }}>
        <Title intro="Each one is an NFT with its own serial number, light and seal. VIP has a gold frame, Platinum a holographic one.">Tickets worth keeping</Title>
      </Box>
      <Flex w="max-content" animation={`${drift} ${designs.length * 6}s linear infinite`} _hover={{ animationPlayState: "paused" }}>
        {[0, 1].map((copy) => (
          <Flex key={copy} aria-hidden={copy === 1}>
            {designs.map(({ event, tier }) => (
              <Link key={`${event.id}-${tier}`} as={RouterLink} to={`/events/${event.id}`} tabIndex={copy ? -1 : undefined} aria-label={`${TIERS[tier]} ticket, ${event.name}`} w={{ base: "230px", md: "310px" }} mr={5} transition="transform .3s" _hover={{ transform: "translateY(-8px)" }}>
                <DesignArt event={event} tier={tier} borderRadius="20px" />
              </Link>
            ))}
          </Flex>
        ))}
      </Flex>
    </Box>
  );
}

function UpcomingEvents() {
  const { events, loadError } = useChainPass();
  if (IS_DEPLOYED && !events && !loadError) return <Loading />;
  const upcoming = (events || [])
    .filter((e) => e.onSale && e.startsAt > clock() && !isHidden(e.id))
    .sort((a, b) => b.featured - a.featured || a.startsAt - b.startsAt)
    .slice(0, 7);
  const cards = upcoming.slice(upcoming.length > 1 ? 1 : 0);
  return (
    <>
      {!upcoming.length && (
        <Text mb={5} color="navy.500">
          {loadError ? "Live events could not be loaded." : "No live events are on sale right now."} These samples show what a listing looks like and can't be bought.
        </Text>
      )}
      {upcoming.length > 1 && <Spotlight event={upcoming[0]} />}
      <SimpleGrid columns={{ base: 1, md: 2, lg: 3 }} spacing={6}>
        {upcoming.length
          ? cards.map((e) => <EventCard key={e.id} event={e} to={`/events/${e.id}`} />)
          : SAMPLES.map((e) => <EventCard key={e.id} event={e} sample />)}
        {/* Fills the last place in the row */}
        {cards.length % 3 === 2 && (
          <Flex className="ink" direction="column" justify="flex-end" align="flex-start" position="relative" overflow="hidden" borderRadius="20px" bg="navy.900" color="white" p={6} minH="280px">
            <Backdrop src="/bands/events.jpg" fade="linear-gradient(180deg, rgba(7,16,29,.35), rgba(7,16,29,.92) 70%)" />
            <Heading as="h3" size="lg" position="relative">Your event could be here</Heading>
            <Text position="relative" mt={2} color="navy.50">Choose a theme, set your prices and resale rules, and ChainPass draws the tickets.</Text>
            <Button position="relative" as={RouterLink} to="/organizer/new" mt={5} bg="brand.300" color="navy.900" _hover={{ bg: "brand.200" }}>Request an event</Button>
          </Flex>
        )}
      </SimpleGrid>
    </>
  );
}

const Result = ({ color, title, children }) => (
  <Box className="ink" bg={color} color="white" borderRadius="14px" p={5}>
    <Text fontWeight={800} fontSize="xl">{title}</Text>
    <Text fontSize="sm" mt={1}>{children}</Text>
  </Box>
);

const LABELS = { University: "University events", Business: "Tech and business", Food: "Food festivals" };
const Categories = () => (
  <SimpleGrid columns={{ base: 2, md: 4 }} spacing={{ base: 3, md: 5 }}>
    {CATEGORIES.map((name) => (
      <Link key={name} as={RouterLink} to={`/events?type=${name}`} bg="#0a1728" position="relative" borderRadius="16px" overflow="hidden" sx={{ aspectRatio: { base: "1.15", md: "1.5" } }}
        _hover={{ textDecoration: "none", "& img": { transform: "scale(1.08)" } }}>
        <Image src={`/categories/${name.toLowerCase()}.jpg`} alt="" loading="lazy" w="100%" h="100%" objectFit="cover" transition="transform .6s" />
        <Box position="absolute" inset={0} bg="linear-gradient(180deg, transparent 40%, rgba(7,13,26,.85))" />
        <Text position="absolute" left={4} bottom={3} color="white" fontWeight={800} fontSize={{ base: "md", md: "xl" }}>{LABELS[name] || name}</Text>
      </Link>
    ))}
  </SimpleGrid>
);

export default function Landing() {
  useTitle(null);
  return (
    <>
      <Section className="ink" bg="navy.900" color="white" position="relative" overflow="hidden" backdrop={<Backdrop src="/hero.jpg" position="center 40%" fade={{ base: "rgba(7,16,29,.78)", md: "linear-gradient(90deg, rgba(7,16,29,.95) 0%, rgba(7,16,29,.8) 45%, rgba(7,16,29,.35) 100%)" }} />}>
        <Grid templateColumns={{ base: "1fr", lg: "1fr 1.1fr" }} gap={{ base: 10, lg: 14 }} alignItems="center" minH={{ lg: "560px" }}>
          <Box>
            <Heading as="h1" fontSize={{ base: "4xl", md: "6xl" }} lineHeight={1.05}>
              Own Your Ticket. <Box as="span" color="brand.300">Verify It <Box as="span" whiteSpace="nowrap">On-Chain.</Box></Box>
            </Heading>
            <Text fontSize="xl" color="navy.50" mt={6} maxW="44ch">
              Pay once in {TOKEN.symbol}, get your ticket as an NFT, and show a QR code at the door. Your money stays in escrow until the event has happened.
            </Text>
            <HStack mt={8} spacing={3} flexWrap="wrap">
              <Button as={RouterLink} to="/events" size="lg" bg="brand.300" color="navy.900" _hover={{ bg: "brand.200" }}>Browse events</Button>
              <Button as={RouterLink} to="/organizer" size="lg" variant="outline" color="white" borderColor="navy.400" _hover={{ bg: "navy.700" }}>Request an event</Button>
            </HStack>
          </Box>
          <Hero />
        </Grid>
      </Section>

      <Section>
        <Flex justify="space-between" align="flex-start" gap={4}>
          <Title>Upcoming events</Title>
          <Button as={RouterLink} to="/events" variant="ghost" flexShrink={0}>See all</Button>
        </Flex>
        <UpcomingEvents />
      </Section>

      <TicketWall />

      <Section bg="surface">
        <Title intro="Concerts, qawwali nights, university events, sports and more.">Find your kind of event</Title>
        <Categories />
      </Section>

      <Sponsors />

      {IS_DEPLOYED && (
        <Section bg="navy.50">
          <Title intro="Every sale and resale is a public transaction that anyone can check.">
            <HStack as="span" display="inline-flex" spacing={4}><LiveDot /><span>Live from the blockchain</span></HStack>
          </Title>
          <Activity />
        </Section>
      )}

      {IS_DEPLOYED && (
        <Section className="ink" bg="navy.900" color="white" position="relative" overflow="hidden" backdrop={<Backdrop src="/bands/resale.jpg" fade="rgba(7,16,29,.82)" />}>
          <Title intro={`ChainPass runs on public smart contracts on ${CHAIN.name}. Look at them without trusting this website.`}>Check it yourself</Title>
          <Proof />
        </Section>
      )}

      <Section bg="surface">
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

      <Section className="ink" bg="navy.800" color="white">
        <Title intro="The contract enforces these rules, so no website can skip them.">Resale with limits</Title>
        <SimpleGrid columns={{ base: 1, md: 3 }} spacing={8}>
          <Fact title="Price floor and ceiling">The organizer sets the lowest and highest resale price. Listings outside that range are refused.</Fact>
          <Fact title="Organizer royalty">A share of every resale goes to the organizer, shown before you list or buy.</Fact>
          <Fact title="One step for the buyer">The buyer pays and receives the ticket in one transaction. The seller is paid at the same moment.</Fact>
        </SimpleGrid>
      </Section>

      <Section>
        <Grid templateColumns={{ base: "1fr", lg: "1fr 1fr" }} gap={12} alignItems="center">
          <Box>
            <Title intro="The QR code is signed by the ticket owner's wallet, tied to one event, and expires within minutes.">A QR check-in that works once</Title>
            <Text color="navy.500">
              Staff see Valid only after ChainPass has read the current owner from the blockchain and saved the entry. Entries are recorded by the ChainPass server, so scanning sends no transaction.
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

      <Section bg="surface">
        <Title>For organizers</Title>
        <SimpleGrid columns={{ base: 1, md: 2 }} spacing={8}>
          <Fact title="Set your own rules">Choose supply, price, resale range and royalty when you request the event.</Fact>
          <Fact title="See sales as they happen">Follow tickets sold, resales, royalties, check-ins and the money held in escrow.</Fact>
          <Fact title="No wallet to sign in">Use a username and password. You can be paid to a wallet, or directly by ChainPass.</Fact>
          <Fact title="Refunds are covered">Ticket money stays in the contract, so it is there if an event has to be cancelled.</Fact>
        </SimpleGrid>
        <Button as={RouterLink} to="/organizer/new" mt={10} size="lg">Request an event</Button>
      </Section>

      <Section bg="navy.50">
        <Title intro="Only steps that move money or tickets are transactions.">What uses the blockchain, and who pays the network fee</Title>
        <TableContainer bg="surface" border="1px solid" borderColor="navy.100" borderRadius="16px" p={{ base: 3, md: 0 }} tabIndex={0} sx={asCards(COST_HEAD)}>
          <Table>
            <Thead><Tr>{COST_HEAD.map((h) => <Th key={h} textTransform="none" letterSpacing={0} fontSize="sm">{h}</Th>)}</Tr></Thead>
            <Tbody>{COSTS.map(([step, transaction, payer]) => <Tr key={step}><Td fontWeight={600} whiteSpace={{ base: "normal", md: "nowrap" }}>{step}</Td><Td whiteSpace="normal">{transaction}</Td><Td>{payer}</Td></Tr>)}</Tbody>
          </Table>
        </TableContainer>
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
