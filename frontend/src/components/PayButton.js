import { useCallback, useState } from "react";
import {
  Button, Input, InputGroup, InputRightElement, Modal, ModalBody, ModalCloseButton, ModalContent, ModalFooter, ModalHeader, ModalOverlay,
  Text,
} from "@chakra-ui/react";
import { ADDRESSES, TOKEN } from "../config";
import { useChainPass } from "../context/ChainPass";
import { ticketsContract, tokenContract } from "../lib/chain";
import { formatAmount, formatUsdt, parseUsdt } from "../lib/money";
import { permitDomain, signPermit } from "../lib/sign";
import { Field } from "./ui";

export function useGetTestMoney() {
  const { account, transact } = useChainPass();
  return useCallback(
    () => transact("Get test mUSDT", (signer) => tokenContract(signer).mint(account, parseUsdt("1000"))),
    [account, transact]
  );
}

function ApprovalDialog({ price, onApprove, onClose }) {
  const [limit, setLimit] = useState(formatAmount(price).replace(/,/g, ""));
  const value = parseUsdt(limit);
  const valid = value && value.gte(price);
  return (
    <Modal isOpen onClose={onClose} isCentered>
      <ModalOverlay />
      <ModalContent mx={4} as="form" onSubmit={(e) => { e.preventDefault(); if (valid) onApprove(value); }}>
        <ModalHeader pr={12}>Allow ChainPass to take payment</ModalHeader>
        <ModalCloseButton />
        <ModalBody>
          <Text mb={4}>
            This version of USDT cannot approve and pay in one step. Your wallet will ask you to confirm twice: once to set a limit, then to pay.
          </Text>
          <Field label="Spending limit" error={!valid && `Enter at least ${formatUsdt(price)}.`}
            help="A higher limit lets you buy again with one confirmation. Set only what you plan to spend.">
            <InputGroup>
              <Input value={limit} onChange={(e) => setLimit(e.target.value)} inputMode="decimal" autoComplete="off" />
              <InputRightElement w={20} color="navy.500">{TOKEN.symbol}</InputRightElement>
            </InputGroup>
          </Field>
        </ModalBody>
        <ModalFooter><Button type="submit" isDisabled={!valid}>Set limit and pay</Button></ModalFooter>
      </ModalContent>
    </Modal>
  );
}

/**
 * Takes a USDT payment in as few transactions as the token allows:
 * one with an existing allowance or a permit, two only the first time without permits.
 * call(contract, permit) sends the purchase. permit is null when an allowance is already in place.
 */
export default function PayButton({ label, price, call, onPaid, children, ...props }) {
  const { account, connect, connecting, transact, showError } = useChainPass();
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);

  const send = async (makePermit) => {
    const receipt = await transact(label, async (signer) => call(ticketsContract(signer), await makePermit(signer)));
    if (receipt) onPaid?.(receipt);
  };

  const pay = async () => {
    setBusy(true);
    try {
      const token = tokenContract();
      const [balance, allowance] = await Promise.all([token.balanceOf(account), token.allowance(account, ADDRESSES.tickets)]);
      if (balance.lt(price)) throw new Error(`This costs ${formatUsdt(price)} and your wallet has ${formatUsdt(balance)}.`);
      if (allowance.gte(price)) await send(() => null);
      else {
        const domain = await permitDomain();
        if (domain) await send((signer) => signPermit(signer, domain, price));
        else setAsking(true);
      }
    } catch (error) {
      showError("Payment not started", error);
    }
    setBusy(false);
  };

  const approveAndPay = async (limit) => {
    setAsking(false);
    setBusy(true);
    try {
      const current = await tokenContract().allowance(account, ADDRESSES.tickets);
      const approve = (value, title) => transact(title, (signer) => tokenContract(signer).approve(ADDRESSES.tickets, value));
      // USDT on Ethereum refuses to change a limit that is not zero
      const ready = current.isZero() || (await approve(0, "Clear the old spending limit"));
      if (ready && (await approve(limit, "Set spending limit"))) await send(() => null);
    } catch (error) {
      showError("Payment not started", error);
    }
    setBusy(false);
  };

  if (!account) return <Button {...props} onClick={() => connect()} isLoading={connecting}>Connect wallet to buy</Button>;
  return (
    <>
      <Button {...props} onClick={pay} isLoading={busy} loadingText="Check your wallet">{children}</Button>
      {asking && <ApprovalDialog price={price} onApprove={approveAndPay} onClose={() => setAsking(false)} />}
    </>
  );
}
