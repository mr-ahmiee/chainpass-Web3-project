# ChainPass

Decentralized event ticketing and resale. Organizers sell NFT tickets, holders resell them within price limits set in the contract, and gate staff check each ticket in once with a signed QR code.

**Test network only.** ChainPass uses test ETH with no real value and has not had a security audit.

## Run it locally

You need Node.js, Google Chrome and MetaMask. In three terminals:

```sh
npm install && npx hardhat node          # 1: local blockchain
npm run deploy:local                     # 2: contracts, after 1 has started
cd frontend && npm install && npm start  # 3: website at http://localhost:3000
```

See [docs/CHAINPASS_RUNBOOK.md](docs/CHAINPASS_RUNBOOK.md) for wallet setup, a demo script, Sepolia and Vercel.

## Tests

```sh
npm test              # contracts
npm run test:browser  # whole website in Chrome, needs ffmpeg
```

## Documents

- [Current state](docs/CHAINPASS_CURRENT_STATE.md)
- [Implementation report](docs/CHAINPASS_IMPLEMENTATION_REPORT.md)
- [Runbook](docs/CHAINPASS_RUNBOOK.md)
- [Test results](docs/CHAINPASS_TEST_RESULTS.md)
- [Known limitations](docs/KNOWN_LIMITATIONS.md)
- [Future PKR payments](docs/FUTURE_PKR_PAYMENTS.md)

## Credits

ChainPass is built by Ahmed Hassan and Abdul Sami on top of [mgysel/nft-ticketing](https://github.com/mgysel/nft-ticketing) (TicketChain), used under the MIT License. See [LICENSE](LICENSE) and [NOTICE](NOTICE).
