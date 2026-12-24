<div align="center">

# ChainPass

**Event tickets you own. Resell them within fair limits. Walk in with a live QR code.**

[**Open the website**](https://chainpass-tickets.vercel.app) · [Complete guide](docs/COMPLETE_GUIDE.md) · [Contracts on Polygon](docs/MAINNET.md) · [Rubric answers](docs/ChainPass_Rubric_Answers.pdf) · [Economy model](docs/ChainPass_Economy_Model.xlsx)

![Solidity](https://img.shields.io/badge/Solidity-0.8.17-363636) ![React](https://img.shields.io/badge/React-18-149eca) ![Node.js](https://img.shields.io/badge/Node.js-24%2B-339933) ![Network](https://img.shields.io/badge/Network-Polygon%20mainnet-6b5bd2)

![ChainPass home page](docs/images/home.jpg)

</div>

## Why we built it

Buying a ticket online usually means trusting a screenshot. You cannot tell whether it is real, whether it was sold to three other people, or how much the seller added on top.

ChainPass makes every ticket an NFT. Anyone can check who owns it. It can only be resold inside the price limits the organizer set, and it opens the gate exactly once.

It is our Web3 course project. It runs on Polygon mainnet. Tickets are paid in ChainPass Credit (CPC), our own currency, which is free to claim and has no cash value. Only the small network fees are real money, in POL.

## What you can do

| | |
| --- | --- |
| **Buy** | Up to 10 tickets in one transaction. Each one is a separate NFT with its own serial number and artwork |
| **Resell** | List a ticket for free. The contract enforces the price limits and pays the seller in the same transaction |
| **Get your money back** | Payments stay in escrow until the event has happened. If it is cancelled, every owner can collect a refund |
| **Enter** | Your wallet signs a QR code that works for three minutes and only once. A screenshot does not help anyone |
| **Organize** | No crypto wallet needed. Upload a photo of the performer and get finished ticket artwork, free |
| **Run the platform** | Approve events, manage gate staff, follow sales live and settle payouts from one protected dashboard |

## A look inside

| Events | Ticket collection |
| --- | --- |
| ![Events page](docs/images/events.jpg) | ![Collection of NFT tickets](docs/images/collection.jpg) |

| Buying | A ticket on a phone | Organizer | Admin |
| --- | --- | --- | --- |
| ![Ten tickets bought at once](docs/images/phone-bought.jpg) | ![Ticket page on a phone](docs/images/ticket-phone.jpg) | ![Organizer dashboard](docs/images/phone-organizer.jpg) | ![Admin dashboard](docs/images/phone-admin.jpg) |

Every ticket is drawn when it is sold, with its own serial number, light and seal. The scenes are our own 3D renders, and an organizer can add a photo of the performer:

![Ticket designs for eight kinds of event](docs/images/artwork-examples.jpg)

## Run it yourself

You need [Node.js](https://nodejs.org) 24 or newer, Git, and Chrome with MetaMask.

```sh
git clone https://github.com/mr-ahmiee/chainpass-Web3-project.git
cd chainpass-Web3-project
npm install
npm install --prefix frontend
```

Then, in four terminals, in this order:

```sh
npx hardhat node                                  # 1. private blockchain, keep it running
npm run deploy:local && npm run admin:password    # 2. contracts, and your admin password
npm run server                                    # 3. server, keep it running
npm start --prefix frontend                       # 4. website on http://localhost:3000
```

Add ten sample events with `npm run seed`. In Windows PowerShell 5, run the two commands in line 2 one after the other.

The [complete guide](docs/COMPLETE_GUIDE.md) covers MetaMask, each role, every command, and how to put your own copy online with Vercel.

## How it works

```mermaid
sequenceDiagram
  participant O as Organizer
  participant A as Admin
  participant K as Contract
  participant C as Customer
  participant G as Gate
  O->>A: Requests an event
  A->>K: Approves it
  C->>K: Pays in test USDT
  K->>C: Sends the NFT ticket
  C->>G: Shows a signed QR code
  G->>K: Reads the current owner
  G->>C: Valid, once
  A->>K: Settles the event
  K->>O: Pays out from escrow
```

| Part | Built with |
| --- | --- |
| Smart contracts | Solidity, OpenZeppelin, Hardhat |
| Website | React, Chakra UI, ethers |
| Server | Node.js, SQLite on your computer, PostgreSQL online |
| Ticket artwork | SVG drawn on the server, and MediaPipe in the browser to cut out the performer |
| Hosting | Vercel and Neon |

Ownership, payments, limits and refunds are on the blockchain. Descriptions, staff codes and check-ins are on the server, so scanning a ticket is instant and costs nothing.

## Contracts on Polygon

| Contract | Address |
| --- | --- |
| ChainPassTickets (NFT) | [`0x512bc738EeA15E1458d9426f6c8724D4e74eC758`](https://polygonscan.com/address/0x512bc738EeA15E1458d9426f6c8724D4e74eC758) |
| ChainPassCredit (CPC) | [`0xC9B16CDAbb01B14ad7e358288bd2C91ca73802A9`](https://polygonscan.com/address/0xC9B16CDAbb01B14ad7e358288bd2C91ca73802A9) |
| PlatformWallet | [`0xB50820F3981c8212Aed7A4b074707d513abE3ac1`](https://polygonscan.com/address/0xB50820F3981c8212Aed7A4b074707d513abE3ac1) |

An earlier version ran on the Sepolia test network: [its contracts and test transactions](docs/SEPOLIA_DEPLOYMENT.md).

## Tests

```sh
npm test                # 130 contract tests
npm run test:server     # 30 server tests
npm run test:browser    # 155 checks in a real browser, needs ffmpeg
```

What they cover, and what is still untested, is in the [test results](docs/TEST_RESULTS.md).

## Good to know

- ChainPass is a student project. It has not had a security audit, so please don't use it with real money.
- The events, performers and sponsors on the website are examples. None of them is connected to us.
- More detail: [payments](docs/PAYMENT_ARCHITECTURE.md), [check-in](docs/QR_VERIFICATION_DESIGN.md), [admin security](docs/ADMIN_SECURITY.md), [artwork](docs/FREE_NFT_ARTWORK_GENERATOR.md), [known limits](docs/KNOWN_LIMITATIONS.md).

## Team

**Ahmed Hassan**: smart contracts, testing and deployment
**Abdul Sami**: website, wallet connection and dashboards

© 2026 Ahmed Hassan and Abdul Sami. ChainPass started from the open-source project [mgysel/nft-ticketing](https://github.com/mgysel/nft-ticketing) and keeps its MIT license. See [LICENSE](LICENSE) and [NOTICE](NOTICE).
