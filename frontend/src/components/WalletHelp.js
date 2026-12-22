import { Button, Link, Modal, ModalBody, ModalCloseButton, ModalContent, ModalFooter, ModalHeader, ModalOverlay, Stack, Text } from "@chakra-ui/react";
import { metamaskAppLink } from "../config";
import { useChainPass } from "../context/ChainPass";

const onPhone = () => /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform));

/** Shown when "Connect wallet" is pressed in a browser without a wallet */
export default function WalletHelp() {
  const { walletHelp, closeWalletHelp } = useChainPass();
  const phone = onPhone();
  return (
    <Modal isOpen={walletHelp} onClose={closeWalletHelp} isCentered>
      <ModalOverlay />
      <ModalContent mx={4}>
        <ModalHeader pr={12}>{phone ? "Open ChainPass in MetaMask" : "No wallet in this browser"}</ModalHeader>
        <ModalCloseButton />
        <ModalBody>
          <Stack spacing={3}>
            {phone ? (
              <>
                <Text>On a phone, your wallet lives in the MetaMask app. This opens the same page inside it, and you can connect there.</Text>
                <Text fontSize="sm" color="navy.500">No MetaMask yet? Install it from <Link href="https://metamask.io/download/" isExternal textDecoration="underline">metamask.io</Link>, create a wallet, then come back here.</Text>
              </>
            ) : <Text>Install the MetaMask extension from its official website, then reload this page.</Text>}
          </Stack>
        </ModalBody>
        <ModalFooter>
          <Button as="a" w="100%" size="lg" href={phone ? metamaskAppLink() : "https://metamask.io/download/"} target={phone ? undefined : "_blank"} rel="noreferrer">
            {phone ? "Open in MetaMask" : "Get MetaMask"}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
