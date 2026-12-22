# ChainPass Phase 1 implementation report

22 December 2026, branch `chainpass-custom`.

## Completed and tested on a local blockchain

- ChainPass branding, landing page and responsive layout
- Attendee, organizer and gate staff dashboards
- Ticket purchase, resale with limits, royalty and platform fee, withdrawals, cancellation and refunds
- Event-specific gate staff roles
- Signed QR codes that expire, and one-time check-in enforced by the contract
- Camera scanning, using a simulated camera, and photo scanning
- CANNOT VERIFY result when the blockchain is unreachable

## Implemented but not tested

- Real MetaMask with the new website, and a physical phone camera
- Sepolia deployment and Etherscan verification scripts
- Etherscan links, which appear only on Sepolia
- Vercel configuration (its headers and page routing were tested on a local server)

## Not implemented

- PKR, stablecoin or any real-money payment
- Organizer identity checks
- Offline check-in
- Off-chain analytics; every dashboard figure comes from the contract, except the scanner's list of codes turned away on that device, which is labelled

## Requires external approval or a paid service

- Sepolia: a funded test wallet (free)
- Vercel: account sign-in
- Etherscan verification: a free API key
- Before any real use: a security audit, legal review and merchant approval

## How check-in works

1. The holder's wallet signs the ticket number, a random number and an expiry time about three minutes ahead. The signature is tied to the chain and event contract.
2. The scanner asks the contract whether the code is valid. This changes nothing.
3. Staff press **Check in ticket**. The contract checks the staff role, stage, expiry, signature, current owner and earlier use, then marks the ticket used and burns the NFT.
4. VALID appears after the transaction is confirmed.

## Main design decisions

- **`EventReader` is a separate contract** because the main contract was close to the size limit. It holds no money and cannot change anything.
- **The compiler uses `viaIR` and size optimization** for the same reason.
- **Ticket money is locked until the event starts.** The organizer can withdraw only after the start time and after ending the event.
- **The platform fee applies to resales only.** It is 2% by default, capped at 10%, and fixed for each event at creation.

## Changed files

| Area | Files |
| --- | --- |
| Contracts | `contracts/Event.sol`, `contracts/EventReader.sol` |
| Tests | `test/ChainPass.js`, `e2e/` |
| Website | `frontend/src/`, `frontend/public/`, `frontend/vercel.json` |
| Scripts and settings | `scripts/`, `tasks/faucet.js`, `hardhat.config.js`, `.env.example`, `.gitignore` |

## Next actions

1. Fund the deployer wallet and deploy to Sepolia.
2. Repeat the full flow there with real MetaMask and a phone.
3. Publish the Vercel preview and test it.
