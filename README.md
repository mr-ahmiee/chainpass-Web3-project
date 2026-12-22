# ChainPass

Event ticketing and resale with NFT tickets. Customers pay once in USDT, the money stays in an escrow contract until the event is settled or refunded, and gate staff scan a signed QR code without a blockchain transaction.

**Test networks only.** ChainPass uses Mock USDT with no real value and has not had a security audit.

## Run it locally

You need a recent Node.js, Google Chrome and MetaMask. In four terminals, in this order:

```sh
npm install && npx hardhat node          # 1: local blockchain
npm run deploy:local                     # 2: contracts
npm run server                           # 3: ChainPass server
cd frontend && npm install && npm start  # 4: website at http://localhost:3000
```

Set the admin password with `npm run admin:password`, then restart the server. Run `npm run seed:demo` in another terminal to add DEMO events.

![ChainPass events with DEMO artwork](docs/images/demo-events.jpg)

See [docs/CHAINPASS_RUNBOOK.md](docs/CHAINPASS_RUNBOOK.md) for wallet setup, a demo script and Sepolia.

## Tests

```sh
npm test              # contracts
npm run test:server   # server
npm run test:browser  # whole product in Chrome, needs ffmpeg
npm run gas           # gas measurements
```

## Documents

- [Current state](docs/CHAINPASS_CURRENT_STATE.md)
- [Payment architecture](docs/CHAINPASS_PAYMENT_ARCHITECTURE.md)
- [Escrow accounting and refunds](docs/ESCROW_ACCOUNTING_AND_REFUNDS.md)
- [QR verification design](docs/QR_VERIFICATION_DESIGN.md)
- **Live demo:** https://chainpass-tickets.vercel.app, with its [Sepolia contracts and transactions](docs/SEPOLIA_DEPLOYMENT.md)
- **Three-phone demo:** [setup](docs/DEMO_SETUP.md), [guide](docs/THREE_DEVICE_DEMO_GUIDE.md), [live script](docs/PROFESSOR_LIVE_DEMO_SCRIPT.md), [hosting](docs/DEMO_HOSTING_ARCHITECTURE.md)
- [Admin security](docs/ADMIN_SECURITY.md)
- [Web3 gaming requirement](docs/WEB3_GAMING_GAP.md)
- [Free artwork generator](docs/FREE_NFT_ARTWORK_GENERATOR.md) and [NFT metadata](docs/NFT_METADATA_GUIDE.md)
- [NFT artwork and metadata](docs/NFT_ARTWORK_AND_METADATA.md)
- [NFT storage setup](docs/NFT_STORAGE_SETUP.md)
- [Showing tickets in MetaMask](docs/METAMASK_DISPLAY_GUIDE.md)
- [NFT visual test results](docs/NFT_VISUAL_TEST_RESULTS.md)
- [Gas report](docs/GAS_OPTIMIZATION_REPORT.md)
- [USDT and PKR plan](docs/USDT_AND_PKR_PAYMENT_PLAN.md)
- [Test results](docs/CHAINPASS_TEST_RESULTS.md)
- [Known limitations](docs/KNOWN_LIMITATIONS.md)
- [Runbook](docs/CHAINPASS_RUNBOOK.md)
- [Implementation report](docs/CHAINPASS_IMPLEMENTATION_REPORT.md)

## Credits

ChainPass is built by Ahmed Hassan and Abdul Sami on top of [mgysel/nft-ticketing](https://github.com/mgysel/nft-ticketing) (TicketChain), used under the MIT License. See [LICENSE](LICENSE) and [NOTICE](NOTICE).
