# ChainPass current state

As of 22 December 2026, branch `chainpass-custom` (local, not pushed).

## Starting point

The upstream project had a working event factory, ticket purchase, resale and refund flow. An audit found eight contract problems (C1 to C8) and twelve website problems. All eight contract problems were fixed before Phase 1 and their tests still pass. The old single-page interface was replaced; it remains in Git history.

## What works

Everything below was tested on a local blockchain. See the [test results](CHAINPASS_TEST_RESULTS.md).

| Area | Works |
| --- | --- |
| Attendee | Browse without a wallet, buy, see tickets, resell within limits, withdraw earnings and refunds, create an entry QR |
| Organizer | Create, edit, open sales, open check-in, end or cancel an event; add and remove staff; see sales, resales and check-ins |
| Gate staff | See assigned events, scan by camera or photo, check in once, see recent entries |

## What was reused

- The factory and per-event ERC-721 contract design, event stages, purchase, resale and refund logic
- React, Chakra UI, ethers and Hardhat
- All 64 earlier tests, unchanged

## What Phase 1 added

- Contracts: event details, staff roles, signed QR check-in, platform fee, resale history, and `EventReader`, a read-only helper for the website
- Website: new brand, landing page, three dashboards, resale market and scanner
- Tooling: Sepolia deploy and verify scripts, Vercel configuration, browser tests

## Deployment status

| Network | Status |
| --- | --- |
| Hardhat Local (31337) | Deployed; addresses in `frontend/src/contracts/deployments.json` |
| Sepolia (11155111) | **Not deployed** |
| Vercel preview | **Not deployed** |
| Mainnet | Blocked in the deploy script and the website |

## Blockers

1. Sepolia needs a deployer wallet with test ETH. A team member must use a faucet.
2. Vercel needs a team member to sign in.
3. Etherscan verification needs a free API key.

Run commands are in the [runbook](CHAINPASS_RUNBOOK.md).
