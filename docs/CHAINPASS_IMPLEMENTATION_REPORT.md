# ChainPass implementation report

22 December 2026, branch `chainpass-custom`. Phase 2: USDT payments, escrow and gas-free scanning.

## Built and tested locally

- One contract for events, USDT escrow, NFT tickets, signed resale, settlement and refunds
- Mock USDT with permits, and a two-step fallback for tokens without permits
- Server for organizer accounts, event requests, staff codes, resale listings, PKR rate and QR check-in
- Website for customers, organizers, admins and gate staff

## On-chain and off-chain

| On-chain (contract) | Off-chain (server or signature) |
| --- | --- |
| Event price, supply, times, fees, payout address, state | Event name, description, venue and image, checked against a hash in the contract |
| Payment, escrow, settlement, refunds | PKR estimate |
| Ticket ownership | Entry records and scan history |
| Resale payment, transfer, price limits, listing removal | Resale listing signature |
| Platform roles | Organizer accounts, staff codes, problem reports |

## Built but not tested

- Real MetaMask with this version, and a physical phone camera
- Sepolia deployment and Etherscan verification scripts
- Etherscan links, which appear only on Sepolia

## Not built

- Any real-money payment, including EasyPaisa, JazzCash and real USDT
- Sponsored gas, on-chain anchoring of entry records, password reset, offline check-in

## Needs approval or an outside service

- Sepolia: a funded test wallet (free)
- Hosting for the server, which may cost money
- Before any real use: a security audit, legal review, a multisig, and a choice of network

## Main files

| Area | Files |
| --- | --- |
| Contracts | `contracts/ChainPassTickets.sol`, `contracts/MockUSDT.sol`; fix in `contracts/Event.sol` |
| Server | `server/` |
| Website | `frontend/src/` |
| Tests | `test/ChainPassTickets.js`, `server/server.test.js`, `e2e/` |
| Scripts | `scripts/deploy.js`, `scripts/verify.js`, `scripts/gas-report.js` |
