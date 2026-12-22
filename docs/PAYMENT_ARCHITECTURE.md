# ChainPass payment architecture

Customers pay in USDT. The money stays in an escrow contract until the event is settled or refunded. Test networks only, with mock USDT.

## What the audit of the earlier contracts found

The ETH contracts (`Event.sol`, `EventCreator`) keep fixes C1 to C8, but they do not fit the new business model:

| Finding | Effect | Action |
| --- | --- | --- |
| An event made with `createEvent` has no date, so the organizer could close it at once and withdraw all ticket money | Early withdrawal | Fixed: an event from the factory cannot be closed without a date |
| With a date, the organizer alone can close and withdraw as soon as the event starts | No dispute period, no independent check | Replaced by the new escrow contract |
| The organizer decides cancellation and refunds | Customers depend on the organizer | Replaced by platform roles and time limits |
| Each check-in and each resale step is a transaction | Gas for staff, sellers and buyers | Moved off-chain, or into one transaction |
| Each event deploys its own contract | About 31 million gas per event on Sepolia | One contract now holds all events |

`buyTicket` refunds overpayment as a withdrawable balance, and direct transfers are blocked. Both were correct. The ETH contracts stay in the repository with their tests, but ChainPass no longer deploys or uses them.

## Parts

| Part | Job |
| --- | --- |
| `ChainPassTickets` contract | Events, USDT escrow, ERC-721 tickets, resale, settlement, refunds |
| `MockUSDT` contract | Test token, 6 decimals, with permit. Refuses to deploy outside test networks |
| Server (`server/`) | Organizer accounts, event requests, staff access, resale listings, PKR rate, QR check-in |
| Website (`frontend/`) | Customer, organizer, admin and gate pages |

The server never holds money or a private key. If it is offline, tickets, escrow and refunds still exist on-chain.

## Event states

```
Draft -> Active -> Completed -> Settled
  |        |           |  ^
  |        |           v  |
  |        |        Disputed
  v        v           |
  Cancelled <----------+
```

`Settled` and `Cancelled` are final. Event price, supply, times, payout address, fees and resale limits cannot change after creation. To postpone an event, cancel it, which opens refunds, and create a new one.

## Who can do what

| Action | Who | Condition |
| --- | --- | --- |
| Create, activate, cancel an event | Event manager | Cancel only from Draft or Active |
| Mark completed | Event manager | After the event's end time |
| Open a dispute | Event manager | During the dispute window |
| Resolve a dispute | Settler | Release or refund |
| Settle | Settler; anyone after 30 more days | Completed, and dispute window over |
| Refund | Anyone, but money goes only to the ticket's owner | Cancelled |
| Expire to refunds | Anyone | Active 60 days after the end time, or disputed for 60 days |
| Set default fees, up to 10% | Admin | New events only |
| Withdraw escrow freely | **Nobody. No such function exists** | |

The two "anyone" rules stop money being locked forever if the platform disappears. For real money, give the settler and admin roles to a multisig, with the event manager as a different wallet.

What escrow cannot prevent: the platform could approve a fake event, or mark a failed event as completed and ignore complaints. Customers still trust the platform to judge what happened.

## Purchase

1. The customer's wallet signs a permit. This is free.
2. The customer sends one transaction. The contract takes the exact price into escrow and mints the ticket.

If the token has no permit, the customer first approves an allowance they choose. Later purchases need one transaction while the allowance lasts. The contract uses `SafeERC20` and rejects a payment if it receives less than the full price.

## Check-in and resale

- QR check-in is off-chain: see [QR verification design](QR_VERIFICATION_DESIGN.md).
- Resale closes on-chain when check-in opens. A used ticket therefore cannot be resold.
- Amounts for every case are in [Escrow accounting and refunds](ESCROW_ACCOUNTING_AND_REFUNDS.md).

## Who pays gas

| Action | Payer |
| --- | --- |
| Browse, connect, sign, list for resale, scan | Nobody: no transaction |
| Buy, or buy on resale | Buyer |
| Create, complete, cancel, settle | Platform |
| Refund | The customer who claims it, or the platform when it sends refunds in batches |

## Organizers without a wallet

Organizers sign in with a username and password. They choose one of two ways to be paid:

- **By ChainPass directly.** Their share goes to the `PlatformWallet` contract, and from there to the admin's wallet. The admin pays them in cash, by bank or in crypto and records it. They must trust ChainPass to do so.
- **To their own wallet.** They prove control of the address with a free signature, or the admin confirms it another way and records how. The address is fixed when the event is created on-chain, and the contract pays it.

## Fees

New events pay 2% of ticket sales and 1% of resales to ChainPass. The contract never allows more than 10%. Each event keeps the fees it was created with.
