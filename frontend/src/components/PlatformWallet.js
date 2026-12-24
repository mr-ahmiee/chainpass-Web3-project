import { useState } from "react";
import { Box, Button, Flex, FormErrorMessage, FormControl, FormLabel, Heading, HStack, Input, Modal, ModalBody, ModalCloseButton, ModalContent, ModalFooter, ModalHeader, ModalOverlay, SimpleGrid, Stack, Text } from "@chakra-ui/react";
import { ethers } from "ethers";
import { ADDRESSES } from "../config";
import { useChainPass } from "../context/ChainPass";
import { sameAddress, shortAddress } from "../lib/chain";
import { formatUsdt } from "../lib/money";
import { Address, Card, Notice } from "./ui";

function ChangeWallet({ current, onChange, onClose }) {
  const { account, connect } = useChainPass();
  const [address, setAddress] = useState("");
  const [password, setPassword] = useState("");
  const valid = ethers.utils.isAddress(address.trim()) && !sameAddress(address.trim(), current);
  return (
    <Modal isOpen onClose={onClose} isCentered>
      <ModalOverlay />
      <ModalContent mx={4} as="form" onSubmit={(e) => { e.preventDefault(); if (valid && password) onChange({ address: address.trim(), password }); }}>
        <ModalHeader pr={12}>Change the admin wallet</ModalHeader>
        <ModalCloseButton />
        <ModalBody>
          <Stack spacing={4}>
            <Text>Money ChainPass receives from now on, and anything still waiting, goes to the new wallet. Check every character.</Text>
            <FormControl isInvalid={Boolean(address) && !valid}>
              <FormLabel>New wallet address</FormLabel>
              <Input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="0x" fontFamily="mono" autoComplete="off" spellCheck={false} />
              <FormErrorMessage>Enter a full wallet address that is different from the current one.</FormErrorMessage>
            </FormControl>
            <Button size="sm" variant="outline" alignSelf="flex-start" onClick={() => (account ? setAddress(account) : connect())}>{account ? `Use my connected wallet ${shortAddress(account)}` : "Connect a wallet to fill this in"}</Button>
            <FormControl>
              <FormLabel>Your admin password</FormLabel>
              <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
            </FormControl>
          </Stack>
        </ModalBody>
        <ModalFooter><Button type="submit" isDisabled={!valid || !password}>Change wallet</Button></ModalFooter>
      </ModalContent>
    </Modal>
  );
}

/** Where the platform's money goes. The admin can change it at any time. */
export default function PlatformWallet({ platform, escrow, reload }) {
  const { account, transactOnServer } = useChainPass();
  const [changing, setChanging] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!platform) return <Notice>The admin wallet can be changed here once the PlatformWallet contract is deployed.</Notice>;
  const run = async (label, path, body) => {
    setBusy(true);
    setChanging(false);
    await transactOnServer(label, path, body);
    await reload();
    setBusy(false);
  };
  const waiting = ethers.BigNumber.from(platform.balance);
  return (
    <Card data-admin-wallet={platform.wallet}>
      <Heading as="h2" size="md">Where the ticket money is</Heading>
      <Text color="navy.500" mt={1} mb={5}>A buyer never pays a person directly. The money moves through three places, and each one can be opened on the blockchain explorer.</Text>
      <SimpleGrid as="ol" listStyleType="none" columns={{ base: 1, md: 3 }} spacing={3} mb={5}>
        {[
          ["1. Ticket contract", escrow, ADDRESSES.tickets, "Every payment waits here until the event has ended and you press Settle and pay out."],
          ["2. ChainPass contract", waiting, platform.address, "After settlement: the platform fees, and the ticket money of organizers without a wallet."],
          ["3. Your admin wallet", ethers.BigNumber.from(platform.walletBalance), platform.wallet, "Arrives when you press Send to my wallet. Then pay those organizers and write it down on the event's page."],
        ].map(([title, amount, address, text]) => (
          <Box as="li" key={title} bg="navy.50" borderRadius="12px" p={4}>
            <Text fontSize="sm" color="navy.600" fontWeight={700}>{title}</Text>
            <Text fontSize="xl" fontWeight={800} mt={1} data-money={title[0]}>{formatUsdt(amount)}</Text>
            <Text fontSize="sm"><Address value={address} /></Text>
            <Text fontSize="sm" color="navy.500" mt={2}>{text}</Text>
          </Box>
        ))}
      </SimpleGrid>
      {account && !sameAddress(account, platform.wallet) && (
        <Box mb={5}><Notice status="warning">The wallet connected in this browser, {shortAddress(account)}, is not the admin wallet, {shortAddress(platform.wallet)}. Ticket money will not show in it. If it should, press Change wallet.</Notice></Box>
      )}
      <Flex gap={3} flexWrap="wrap">
        <HStack flexWrap="wrap">
          <Button onClick={() => run("Send money to the admin wallet", "/admin/platform-wallet/send")} isDisabled={waiting.isZero()} isLoading={busy}>Send to my wallet</Button>
          <Button variant="outline" onClick={() => setChanging(true)} isDisabled={busy}>Change wallet</Button>
        </HStack>
      </Flex>
      {changing && <ChangeWallet current={platform.wallet} onClose={() => setChanging(false)} onChange={(body) => run("Change admin wallet", "/admin/platform-wallet", body)} />}
    </Card>
  );
}
