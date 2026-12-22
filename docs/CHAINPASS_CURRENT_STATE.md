# ChainPass current state

As of 22 December 2026, branch `chainpass-custom` (local, not pushed).

ChainPass now sells tickets for USDT held in escrow. The earlier version, where organizers were paid in ETH by their own event contract, is in Git history. Its contracts and tests remain in the repository but are no longer deployed.

## What works

Tested on local blockchains with mock USDT. See the [test results](CHAINPASS_TEST_RESULTS.md).

| Person | Can |
| --- | --- |
| Customer | Collect tickets with their own artwork, browse, choose General, VIP or Platinum, buy in one transaction, see PKR estimates, resell within limits, buy resale tickets, show an entry QR, report a problem, collect refunds |
| Organizer | Sign up without a wallet, design ticket artwork, request events, prove the payout address, follow sales, resales, entries and escrow |
| Admin | Approve or reject events, manage gate staff, mark completed, pause or resolve, settle, cancel, send refunds, see scan records |
| Gate staff | Sign in with a code, scan by camera or photo with no transaction |

## Deployment status

| Network | Status |
| --- | --- |
| Hardhat Local (31337) | Deployed; addresses in `frontend/src/contracts/deployments.json` |
| Sepolia (11155111) | **Not deployed** |
| Website and server hosting | **Not deployed** |
| Any mainnet | Blocked in the deploy script, the token, the website and the server |

## What is needed next

1. Try the whole flow with real MetaMask and a phone camera, including [ticket pictures](METAMASK_DISPLAY_GUIDE.md).
2. Sepolia needs a deployer wallet with test ETH. A team member must use a faucet.
3. The server needs a host with a permanent disk and a public https address. Wallets read ticket pictures from it.
4. Etherscan verification needs a free API key.
