import { Button, Link, Modal, ModalBody, ModalCloseButton, ModalContent, ModalFooter, ModalHeader, ModalOverlay, Stack, Text } from "@chakra-ui/react";
import { metamaskAppLink } from "../config";
import { useChainPass } from "../context/ChainPass";
import { onPhone } from "../lib/wallet";
import { Notice } from "./ui";

/** Shown when "Connect wallet" is pressed in a browser without a wallet */
export default function WalletHelp() {
  const { walletHelp, closeWalletHelp, connect, connecting, reopenApp } = useChainPass();
  const phone = onPhone();
  return (
    <Modal isOpen={walletHelp} onClose={closeWalletHelp} isCentered>
      <ModalOverlay />
      <ModalContent mx={4}>
        <ModalHeader pr={12}>{phone ? "Connect your wallet" : "No wallet in this browser"}</ModalHeader>
        <ModalCloseButton />
        <ModalBody>
          <Stack spacing={3}>
            {phone ? (
              <>
                <Text>MetaMask opens and asks for permission. Approve it, then come back to this browser. You stay on this page.</Text>
                {connecting && <Notice>Waiting for MetaMask. If you came back without approving, press the button below.</Notice>}
                <Text fontSize="sm" color="navy.500">No MetaMask yet? Install it from <Link href="https://metamask.io/download/" isExternal textDecoration="underline">metamask.io</Link>, create a wallet, then come back here.</Text>
              </>
            ) : <Text>Install the MetaMask extension from its official website, then reload this page.</Text>}
          </Stack>
        </ModalBody>
        <ModalFooter>
          {phone ? (
            <Stack w="100%" spacing={3}>
              {connecting
                ? <Button size="lg" onClick={reopenApp}>Open MetaMask again</Button>
                : <Button size="lg" onClick={() => connect({ withApp: true })}>Connect with MetaMask</Button>}
              <Button as="a" variant="ghost" href={metamaskAppLink()}>Open the site inside MetaMask</Button>
              <Text fontSize="xs" color="navy.500" textAlign="center">Use the second button only if the first does not work.</Text>
            </Stack>
          ) : <Button as="a" w="100%" size="lg" href="https://metamask.io/download/" target="_blank" rel="noreferrer">Get MetaMask</Button>}
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
