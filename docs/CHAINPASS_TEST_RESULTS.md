# ChainPass test results

Run on 22 December 2026, Windows 10, Node 26, Hardhat local chain. Hardhat warns that it does not officially support this Node version.

| Check | Result |
| --- | --- |
| Contract tests, earlier suite (`Event.js`, `EventSecurity.js`) | 64 of 64 passed, files unchanged |
| Contract tests, new suite (`ChainPass.js`) | 20 of 20 passed |
| Browser flow (`e2e/flow.js`) | 34 of 34 passed |
| Page layout at 1280, 768 and 360 px (`e2e/layout.js`) | 30 of 30 passed |
| Production build with warnings treated as errors | Passed, local and Sepolia settings |
| Contract size (limit 24,576 bytes) | EventCreator 24,263; Event 18,745 |
| Deployment gas estimate against live Sepolia | Accepted; nothing was sent |

Reproduce with `npm test` and `npm run test:browser`.

## Required scenarios

| # | Scenario | Contract test | Browser test |
| --- | --- | --- | --- |
| 1 | Organizer creates an event | Yes | Yes |
| 2 | Customer buys a ticket | Yes | Yes |
| 3 | NFT ownership updates | Yes | Yes |
| 4 | Unauthorized wallet cannot redeem | Yes | Yes |
| 5 | Authorized scanner can redeem | Yes | Yes |
| 6 | Second redemption rejected | Yes, including two gates in one block | Yes |
| 7 | Wrong event ticket rejected | Yes | Yes |
| 8 | Resale price limits | Yes | Yes |
| 9 | Old or expired QR rejected | Yes, including a seller's QR after resale | Yes |
| 10 | Cancellation and refund | Yes | Yes |

## How the browser tests work

They use real Chrome and real contracts. MetaMask is replaced by a stand-in wallet that signs with local test accounts. The camera is a video of a QR code shown by the website.

## Problems the tests found, now fixed

- With no connection, the scanner showed INVALID instead of CANNOT VERIFY.
- A VALID screen could keep the message "not checked in" from an earlier declined request.
- Free Sepolia endpoints refuse old event logs, which would have emptied the staff list and resale history. Both are now stored in the contract.

## Not tested

- Real MetaMask with the new website
- A physical phone camera
- Anything on Sepolia or Vercel
