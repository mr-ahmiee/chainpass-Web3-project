import { useEffect } from "react";
import {
  Box, Button, Container, Flex, HStack, IconButton, Link, Menu, MenuButton, MenuItem, MenuList, Stack, Text, useClipboard, useDisclosure,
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
    return <Button size="sm" bg="brand.300" color="navy.900" _hover={{ bg: "brand.200" }} onClick={() => connect()} isLoading={connecting} loadingText="Check wallet">Connect wallet</Button>;
  }
  return (
    <Menu placement="bottom-end">
      <MenuButton as={Button} size="sm" variant="outline" fontFamily="mono" color="white" borderColor="navy.400" _hover={{ bg: "navy.700" }} _active={{ bg: "navy.700" }}>{shortAddress(account)}</MenuButton>
      <MenuList zIndex={20}>
        {balance && <Text px={3} py={2} fontSize="sm" fontWeight={700}>{formatUsdt(balance)}</Text>}
        <MenuItem onClick={getTestMoney}>Get 1,000 {TOKEN.symbol}</MenuItem>
        <MenuItem onClick={onCopy} closeOnSelect={false}>{hasCopied ? "Address copied" : "Copy address"}</MenuItem>
        <MenuItem onClick={() => connect({ chooseAccount: true })}>Use another account</MenuItem>
        {disconnect && <MenuItem onClick={disconnect}>Disconnect</MenuItem>}
        {CHAIN.explorer && <MenuItem as="a" href={explorerAddress(account)} target="_blank" rel="noreferrer">View on {CHAIN.explorerName}</MenuItem>}
      </MenuList>
    </Menu>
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
      <Link href="#main" position="absolute" left="-999px" _focus={{ left: 4, top: 2, zIndex: 30, bg: "white", p: 2 }}>Skip to content</Link>
      <Box bg="brand.700" color="white" textAlign="center" fontSize="xs" fontWeight={600} py={1.5} px={4}>
        {CHAIN.testnet
          ? `${CHAIN.name} test network. Payments use ${TOKEN.name}, test money with no real value.`
          : `Live on ${CHAIN.name}. Tickets are paid in ${TOKEN.name} (${TOKEN.symbol}), which has no cash value. Network fees are paid in real ${CHAIN.coin}.`}
      </Box>
      <Box as="header" bg="rgba(10,23,40,.94)" color="white" borderBottom="1px solid" borderColor="whiteAlpha.200" position="sticky" top={0} zIndex={10} sx={{ backdropFilter: "blur(12px)" }}>
        <Flex maxW="1160px" mx="auto" px={{ base: 4, md: 8 }} h="64px" align="center" justify="space-between">
          <Link as={RouterLink} to="/" aria-label="ChainPass home" _hover={{}}><Logo color="white" /></Link>
          <HStack as="nav" aria-label="Main" display={{ base: "none", lg: "flex" }} spacing={1}>
            {LINKS.map(([to, label]) => <NavItem key={to} to={to}>{label}</NavItem>)}
          </HStack>
          <HStack>
            <WalletButton />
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
      <Box as="footer" bg="navy.900" color="navy.200">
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
