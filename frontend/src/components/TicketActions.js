import { useState } from "react";
import { Button, Link } from "@chakra-ui/react";
import { ADDRESSES, CHAIN } from "../config";
import { useChainPass } from "../context/ChainPass";
import { STATE, clock, ticketNumber, ticketsContract } from "../lib/chain";
import { ReportDialog, SellDialog } from "./TicketDialogs";
import { Confirm } from "./ui";

export function ticketStatus(event, listing) {
  if (event.state === STATE.CANCELLED) return ["Refund ready", "red"];
  if (event.state !== STATE.ACTIVE || clock() >= event.endsAt) return ["Event ended", "gray"];
  return listing ? ["On resale", "orange"] : ["Valid", "green"];
}

const canReport = (event) =>
  (event.state === STATE.ACTIVE && clock() >= event.startsAt) ||
  (event.state === STATE.COMPLETED && clock() < event.completedAt + event.disputeWindow);

/** What the owner can do with a ticket, besides entering */
export default function TicketActions({ ticket, event, listing, listingsKnown, reload }) {
  const { transact } = useChainPass();
  const [dialog, setDialog] = useState(null);
  const props = { ticket, event, onClose: () => setDialog(null) };
  return (
    <>
      {event.resaleOpen && !listing && listingsKnown && <Button variant="outline" onClick={() => setDialog("sell")}>Resell</Button>}
      {event.resaleOpen && listing && <Button variant="outline" onClick={() => setDialog("remove")}>Remove from resale</Button>}
      {canReport(event) && <Button variant="ghost" onClick={() => setDialog("report")}>Report a problem</Button>}
      {CHAIN.explorer && <Button as={Link} href={`${CHAIN.explorer}/nft/${ADDRESSES.tickets}/${ticket.id}`} isExternal variant="ghost">View on explorer</Button>}
      {dialog === "sell" && <SellDialog {...props} onListed={reload} />}
      {dialog === "report" && <ReportDialog {...props} />}
      {dialog === "remove" && (
        <Confirm title="Remove from resale?" confirm="Remove" onClose={props.onClose}
          onConfirm={async () => {
            await transact(`Remove ticket #${ticketNumber(ticket.id)} from resale`, (signer) => ticketsContract(signer).cancelListings(ticket.id));
            reload();
          }}>
          This is a transaction with a small network fee. It makes the signed listing useless, even to someone who saved a copy.
        </Confirm>
      )}
    </>
  );
}
