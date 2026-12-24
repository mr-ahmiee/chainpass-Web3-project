import { useEffect } from "react";
import {
  Box, Button, Container, Flex, HStack, IconButton, Link, Menu, MenuButton, MenuItem, MenuList, Portal, Stack, Text, useClipboard, useColorMode, useDisclosure,
} from "@chakra-ui/react";
import { NavLink, Link as RouterLink, useLocation } from "react-router-dom";
import { CHAIN, IS_DEPLOYED, TOKEN, explorerAddress } from "../config";
import { useChainPass } from "../context/ChainPass";
import { shortAddress } from "../lib/chain";
import { formatUsdt } from "../lib/money";
import { useGetTestMoney } from "./PayButton";
import { Contracts } from "./Proof";
import { Logo } from "./ui";
import WalletHelp from "./WalletHelp";

const LINKS = [
  ["/events", "Events"], ["/resale", "Resale"], ["/tickets", "My tickets"], ["/collection", "Collection"], ["/organizer", "Organizer"], ["/gate", "Gate staff"],
];

// For the bar at the bottom of phones. The menu at the top has every page.
const TABS = [
  ["/events", "Events", "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4"],
  ["/tickets", "Tickets", "M3 7h18v4a2 2 0 0 0 0 4v3H3v-3a2 2 0 0 0 0-4zM14 7v11"],
  ["/resale", "Resale", "M4 9h14l-4-4M20 15H6l4 4"],
  ["/organizer", "Organizer", "M4 20V10M10 20V4M16 20v-7M21 20H3"],
  ["/gate", "Gate", "M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M8 12h8"],
];

const TabBar = () => (
  <Flex as="nav" className="ink" aria-label="Quick links" display={{ base: "flex", md: "none" }} position="fixed" bottom={0} left={0} right={0} zIndex={10} bg="navy.900" borderTop="1px solid" borderColor="whiteAlpha.300" pb="env(safe-area-inset-bottom)">
    {TABS.map(([to, label, path]) => (
      <Link key={to} as={NavLink} to={to} flex="1" minW={0} py={2} display="flex" flexDirection="column" alignItems="center" fontSize="xs" fontWeight={600} color="navy.200" _hover={{ textDecoration: "none" }} _activeLink={{ color: "brand.200" }}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={path} /></svg>
        <Text as="span" mt={0.5}>{label}</Text>
      </Link>
    ))}
  </Flex>
);

const NavItem = ({ to, children, ...props }) => (
  <Link as={NavLink} to={to} px={3} py={2} borderRadius="8px" fontWeight={600} fontSize="sm" color="navy.100"
    _hover={{ bg: "whiteAlpha.100", color: "white" }} _activeLink={{ color: "brand.200", bg: "whiteAlpha.100" }} {...props}>
    {children}
  </Link>
);

function WalletButton() {
  const { account, connect, disconnect, connecting, balance } = useChainPass();
  const { onCopy, hasCopied } = useClipboard(account || "");
  const getTestMoney = useGetTestMoney();
  if (!account) {
    return <Button size="sm" px={{ base: 2.5, md: 3 }} bg="brand.300" color="navy.900" _hover={{ bg: "brand.200" }} onClick={() => connect()} isLoading={connecting} loadingText="Check wallet" aria-label="Connect wallet">Connect<Box as="span" display={{ base: "none", sm: "inline" }}>&nbsp;wallet</Box></Button>;
  }
  return (
    <Menu placement="bottom-end">
      <MenuButton as={Button} size="sm" variant="outline" px={{ base: 2.5, md: 3 }} fontFamily="mono" color="white" borderColor="navy.400" _hover={{ bg: "navy.700" }} _active={{ bg: "navy.700" }}>{shortAddress(account)}</MenuButton>
      {/* Outside the header, whose white text would be invisible on the menu */}
      <Portal><MenuList rootProps={{ zIndex: 20 }}>
        {balance && <Text px={3} py={2} fontSize="sm" fontWeight={700}>{formatUsdt(balance)}</Text>}
        <MenuItem onClick={getTestMoney}>Get 1,000 {TOKEN.symbol}</MenuItem>
        <MenuItem onClick={onCopy} closeOnSelect={false}>{hasCopied ? "Address copied" : "Copy address"}</MenuItem>
        <MenuItem onClick={() => connect({ chooseAccount: true })}>Use another account</MenuItem>
        {disconnect && <MenuItem onClick={disconnect}>Disconnect</MenuItem>}
        {CHAIN.explorer && <MenuItem as="a" href={explorerAddress(account)} target="_blank" rel="noreferrer">View on {CHAIN.explorerName}</MenuItem>}
      </MenuList></Portal>
    </Menu>
  );
}

const SUN = "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2.5M12 19.5V22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M2 12h2.5M19.5 12H22M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8";
const MOON = "M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11z";

/** Shows the mode you get by pressing it */
function ModeButton() {
  const { colorMode, toggleColorMode } = useColorMode();
  const dark = colorMode === "dark";
  const label = dark ? "Switch to light mode" : "Switch to dark mode";
  return (
    <IconButton size="sm" variant="ghost" color="white" _hover={{ bg: "whiteAlpha.200" }} _active={{ bg: "whiteAlpha.300" }} onClick={toggleColorMode} aria-label={label} title={label}
      icon={<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={dark ? SUN : MOON} /></svg>} />
  );
}

const Banner = ({ children, ...props }) => (
  <Box role="status" bg="orange.100" color="orange.900" px={4} py={2.5} textAlign="center" fontSize="sm" fontWeight={600} {...props}>{children}</Box>
);

export default function Layout({ children }) {
  const { pathname } = useLocation();
  const { wrongNetwork, switchNetwork, events, loadError, serverDown } = useChainPass();
  const { isOpen, onToggle, onClose } = useDisclosure();

  useEffect(() => {
    window.scrollTo(0, 0);
    onClose();
  }, [pathname, onClose]);

  return (
    <Flex direction="column" minH="100vh">
      <Link href="#main" position="absolute" left="-999px" _focus={{ left: 4, top: 2, zIndex: 30, bg: "surface", p: 2 }}>Skip to content</Link>
      <Box className="ink" bg="brand.700" color="white" textAlign="center" fontSize="xs" fontWeight={600} py={1.5} px={4}>
        <Text display={{ base: "none", md: "block" }}>
          {CHAIN.testnet
            ? `${CHAIN.name} test network. Payments use ${TOKEN.name}, test money with no real value.`
            : `Live on ${CHAIN.name}. Tickets are paid in ${TOKEN.name} (${TOKEN.symbol}), which has no cash value. Network fees are paid in real ${CHAIN.coin}.`}
        </Text>
        <Text display={{ md: "none" }}>{CHAIN.testnet ? `${CHAIN.name} test network. ${TOKEN.symbol} has no real value.` : `Live on ${CHAIN.name}. ${TOKEN.symbol} has no cash value, fees are in real ${CHAIN.coin}.`}</Text>
      </Box>
      <Box as="header" className="ink" bg="rgba(10,23,40,.94)" color="white" borderBottom="1px solid" borderColor="whiteAlpha.200" position="sticky" top={0} zIndex={10} sx={{ backdropFilter: "blur(12px)" }}>
        <Flex maxW="1160px" mx="auto" px={{ base: 4, md: 8 }} h="64px" align="center" justify="space-between">
          <Link as={RouterLink} to="/" aria-label="ChainPass home" _hover={{}}><Logo color="white" compact /></Link>
          <HStack as="nav" aria-label="Main" display={{ base: "none", lg: "flex" }} spacing={1}>
            {LINKS.map(([to, label]) => <NavItem key={to} to={to}>{label}</NavItem>)}
          </HStack>
          <HStack spacing={{ base: 1, md: 2 }}>
            <WalletButton />
            <ModeButton />
            <IconButton display={{ lg: "none" }} size="sm" variant="ghost" color="white" _hover={{ bg: "whiteAlpha.200" }} onClick={onToggle} aria-expanded={isOpen}
              aria-label={isOpen ? "Close menu" : "Open menu"} icon={<Text as="span" fontSize="xl" lineHeight={1}>{isOpen ? "✕" : "☰"}</Text>} />
          </HStack>
        </Flex>
        {isOpen && (
          <Stack as="nav" aria-label="Main" display={{ lg: "none" }} px={4} pb={4} spacing={1}>
            {LINKS.map(([to, label]) => <NavItem key={to} to={to} py={3} fontSize="md">{label}</NavItem>)}
          </Stack>
        )}
      </Box>
      {!IS_DEPLOYED && <Banner>The ChainPass contracts are not deployed on {CHAIN.name} yet, so live events are unavailable.</Banner>}
      {wrongNetwork && (
        <Banner>
          Your wallet is on another network.{" "}
          <Button size="xs" ml={2} colorScheme="orange" onClick={switchNetwork}>Switch to {CHAIN.name}</Button>
        </Banner>
      )}
      {events && loadError && <Banner>Live updates paused, so figures may be out of date. {loadError}</Banner>}
      {serverDown && !loadError && <Banner>The ChainPass server is offline. Event details, resale and check-in are unavailable. Tickets and refunds still work.</Banner>}
      <Box as="main" id="main" flex="1">{children}</Box>
      <WalletHelp />
      <TabBar />
      <Box as="footer" className="ink" bg="navy.900" color="navy.200" pb={{ base: "calc(60px + env(safe-area-inset-bottom))", md: 0 }}>
        <Container maxW="1160px" px={{ base: 4, md: 8 }} py={10}>
          <Flex justify="space-between" gap={8} direction={{ base: "column", md: "row" }}>
            <Box maxW="42ch">
              <Logo color="white" />
              <Text mt={3} fontSize="sm">Event tickets you own, resell within fair limits, and verify at the door.</Text>
            </Box>
            <HStack spacing={5} fontSize="sm" flexWrap="wrap" align="flex-start">
              {[...LINKS, ["/admin", "Admin"]].map(([to, label]) => <Link key={to} as={RouterLink} to={to}>{label}</Link>)}
            </HStack>
          </Flex>
          <Contracts mt={8} />
          <Text mt={8} pt={6} borderTop="1px solid" borderColor="navy.700" fontSize="xs">
            © {new Date().getFullYear()} Ahmed Hassan and Abdul Sami. ChainPass is a student project{CHAIN.testnet && " on a test network"} and has not been security audited.
          </Text>
        </Container>
      </Box>
    </Flex>
  );
}
