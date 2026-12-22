import { useState } from "react";
import { Button, Flex, Heading, Stack, Text } from "@chakra-ui/react";
import { useChainPass } from "../context/ChainPass";
import { STAGE, eventContract, formatEth, withdrawable } from "../lib/chain";
import { Card } from "./ui";

function Withdrawal({ event, amount }) {
  const { transact } = useChainPass();
  const [busy, setBusy] = useState(false);
  const withdraw = async () => {
    setBusy(true);
    await transact(`Withdraw ${formatEth(amount)}`, (signer) => eventContract(event.address, signer).withdraw());
    setBusy(false);
  };
  return (
    <Card py={4} borderColor="brand.300">
      <Flex justify="space-between" align={{ sm: "center" }} direction={{ base: "column", sm: "row" }} gap={4}>
        <Text overflowWrap="anywhere"><b>{formatEth(amount)}</b> from {event.name}{event.stage === STAGE.CANCELLED && " (cancelled)"}</Text>
        <Button onClick={withdraw} isLoading={busy} loadingText="Withdrawing">Withdraw</Button>
      </Flex>
    </Card>
  );
}

// Refunds, resale earnings and overpayments waiting for this account
export default function Withdrawals({ events }) {
  const { account } = useChainPass();
  const ready = events.map((event) => ({ event, amount: withdrawable(event, account) })).filter(({ amount }) => amount.gt(0));
  if (!ready.length) return null;
  return (
    <Stack spacing={3} mb={8}>
      <Heading as="h2" size="md">Ready to withdraw</Heading>
      {ready.map(({ event, amount }) => <Withdrawal key={event.address} event={event} amount={amount} />)}
    </Stack>
  );
}
