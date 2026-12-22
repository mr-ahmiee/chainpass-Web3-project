# ChainPass current state

> Kept for reference. The [complete guide](../COMPLETE_GUIDE.md) replaces it.

As of 22 December 2026, branch `chainpass-custom` (local, not pushed).

ChainPass now sells tickets for USDT held in escrow. The earlier version, where organizers were paid in ETH by their own event contract, is in Git history. Its contracts and tests remain in the repository but are no longer deployed.

## What works

Tested on local blockchains with mock USDT. See the [test results](../TEST_RESULTS.md).

| Person | Can |
| --- | --- |
| Customer | Buy up to 10 tickets at once, collect tickets with their own artwork and serial, browse, choose General, VIP or Platinum, buy in one transaction, see PKR estimates, resell within limits, buy resale tickets, show an entry QR, report a problem, collect refunds |
| Organizer | Sign up without a wallet, turn an artist photo into ticket artwork, request events, prove the payout address, follow sales, resales, entries and escrow |
| Admin | Sign in with one protected account, approve or reject events, manage gate staff, mark completed, pause or resolve, settle, cancel, send refunds, see scan records, sales and the audit history |
| Gate staff | Sign in with a code, scan by camera or photo with no transaction |

## Deployment status

| Network | Status |
| --- | --- |
| Hardhat Local (31337) | Deployed; addresses in `frontend/src/contracts/deployments.json` |
| Sepolia (11155111) | Deployed; see [addresses and transactions](../SEPOLIA_DEPLOYMENT.md) |
| Website, server and database (Vercel and Neon) | Online at https://chainpass-tickets.vercel.app |
| Any mainnet | Blocked in the deploy script, the token, the website and the server |

## What is needed next

1. A full rehearsal on three real phones with the real MetaMask app.
2. The professor's answer about the [gaming requirement](../presentation/WEB3_GAMING_GAP.md).
