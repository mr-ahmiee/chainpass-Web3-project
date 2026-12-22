# Gas report

Measured 22 December 2026 with `npm run gas`. "Local" is the gas used on the Hardhat chain. "Sepolia" is a read-only estimate against the live network: nothing was sent.

## Transactions per customer flow

| Flow | Transactions | Who pays the network fee |
| --- | --- | --- |
| Connect, browse, sign in | 0 | Nobody |
| Buy a ticket, token with permit | **1** | Customer |
| Buy a ticket, token without permit, first time | **2** (set a limit, then buy) | Customer |
| Buy again while the limit lasts | **1** | Customer |
| List a ticket for resale | **0** | Nobody |
| Buy a resale ticket | **1**, or 2 the first time without permit | Buyer |
| Remove a resale listing early | **1** | Seller |
| Create an entry QR | **0** | Nobody |
| Be scanned at the gate | **0** | Nobody |
| Collect a refund | **1**, or 0 if the platform sends it | Customer, or platform |

The browser tests count each wallet's transactions to confirm these numbers, except the platform-sent refund, where they check the money received.

Platform transactions: create, complete, cancel and settle, one each per event, plus optional refund batches. A real wallet also needs test ETH for its fee, and mock USDT must be minted once (1 transaction, test networks only).

## Gas used

| Action | Local | Sepolia estimate |
| --- | --- | --- |
| Buy with permit | 153,166 | 275,434 |
| Buy with an existing limit | 124,778 | 252,833 |
| Buy ten tickets together, with permit | 373,325 | Not estimated |
| Set a spending limit | 45,983 | 128,993 |
| First ticket of an event, with permit | 204,454 | Not estimated |
| Buy on resale with permit (first resale of the event) | 212,806 | 766,832 |
| Remove a listing | 48,379 | 131,499 |
| Create event, General only | 146,976 | Not estimated |
| Create event with VIP and Platinum | 201,533 | Not estimated |
| Mark completed | 38,777 | Not estimated |
| Settle event | 135,672 | Not estimated |
| Cancel event | 37,866 | Not estimated |
| Refund one ticket | 98,461 | Not estimated |
| Refund ten tickets together | 234,057 | Not estimated |
| Deploy MockUSDT | 1,118,497 | Not estimated |
| Deploy ChainPassTickets | 5,509,047 | Not estimated |

Sepolia charges much more for writing new storage than the local chain does. If a production network adopts the same pricing, use the Sepolia column. The resale cost is highest for the first resale of each event, which writes most of the new records.

Ticket types added about 2% to a purchase. Drawing pictures and showing the QR use no gas. Ticket types also made the contract larger, so it is now compiled with a lower optimizer setting (50 instead of 1000) to stay under the size limit: 24,574 of 24,576 bytes. There is no room for more features in this contract.

## What reduced gas

- **Tip:** wallets and libraries often propose a tip of 1.5 gwei. ChainPass suggests 0.05, which was enough on Sepolia. Cancelling an event cost 0.000002 test ETH on 23 December 2026.
- **Several tickets:** ten bought together use about 37,300 gas each instead of 153,200.
- **Scanning:** one transaction per guest before, none now.
- **Resale:** four transactions before (list, request, approve, pay) plus a withdrawal by the seller. Now one, sent by the buyer.
- **Buying:** permit and purchase share one transaction.
- **Events:** one contract holds all events. The earlier design deployed a contract per event, about 31 million gas each on Sepolia.
- **Refunds:** ten together use about 23,400 gas each instead of 98,500.

## Cost on possible production networks

Local gas multiplied by the gas price and coin price at one moment on 22 December 2026. It uses the gas figures from before ticket types were added, which are 2 to 3% lower for customers and 8% lower for settlement. Prices move, so measure again before choosing.

| | Ethereum | BNB Smart Chain | Polygon | Arbitrum |
| --- | --- | --- | --- | --- |
| Gas price (gwei) | 0.423 | 0.05 | 279 | 0.020 |
| USDT supports permit | No | No | Yes | Yes |
| First purchase | Rs 28.7 (2 transactions) | Rs 1.0 (2 transactions) | Rs 0.6 | Rs 1.2 + data fee |
| Next purchase | Rs 20.9 | Rs 0.7 | Rs 0.6 | Rs 1.2 + data fee |
| Refund one ticket | Rs 16.4 | Rs 0.6 | Rs 0.4 | Rs 0.8 + data fee |
| Settle an event | Rs 21.5 | Rs 0.8 | Rs 0.5 | Rs 1.0 + data fee |

Arbitrum adds a fee for posting data to Ethereum, which this measurement does not include. Token details are in the [USDT and PKR plan](USDT_AND_PKR_PAYMENT_PLAN.md).

## Sponsored gas

Someone always pays gas. If ChainPass sponsors it later, the platform pays. A relayer or ERC-4337 paymaster could do this, but it needs a funded wallet, rate limits per customer and event, and monitoring for abuse. It is not built. The basic flow works without it.
