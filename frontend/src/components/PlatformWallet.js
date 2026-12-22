import { useState } from "react";
import { Box, Button, Flex, FormErrorMessage, FormControl, FormLabel, Heading, HStack, Input, Modal, ModalBody, ModalCloseButton, ModalContent, ModalFooter, ModalHeader, ModalOverlay, SimpleGrid, Stack, Text } from "@chakra-ui/react";
import { ethers } from "ethers";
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
export default function PlatformWallet({ platform, reload }) {
  const { transactOnServer } = useChainPass();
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
      <Heading as="h2" size="md">Admin wallet</Heading>
      <Text color="navy.500" mt={1} mb={5}>Receives the platform fees, and the ticket money of organizers without a wallet. Pay those organizers yourself, then write it down on the event's page.</Text>
      <SimpleGrid columns={{ base: 1, md: 2 }} spacing={5} mb={5}>
        <Box><Text fontSize="sm" color="navy.500" fontWeight={600}>Current wallet</Text><Text fontSize="lg" fontWeight={800}><Address value={platform.wallet} /></Text></Box>
        <Box><Text fontSize="sm" color="navy.500" fontWeight={600}>Waiting to be sent</Text><Text fontSize="lg" fontWeight={800}>{formatUsdt(waiting)}</Text></Box>
      </SimpleGrid>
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
