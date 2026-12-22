# ChainPass test results

Run on 22 December 2026, Windows 10, Node 26, on local blockchains. Hardhat warns that it does not officially support this Node version.

| Check | Command | Result |
| --- | --- | --- |
| Original contract tests (`Event.js`, `EventSecurity.js`), files unchanged | `npm test` | 64 of 64 passed |
| Earlier ChainPass contract tests (`ChainPass.js`), one regression test added | `npm test` | 21 of 21 passed |
| USDT escrow contract tests (`ChainPassTickets.js`) | `npm test` | 28 of 28 passed |
| Ticket type and token URI tests (`TicketTiers.js`) | `npm test` | 7 of 7 passed |
| Server tests | `npm run test:server` | 22 of 22 passed |
| Browser flow | `npm run test:browser` | 55 of 55 passed |
| Browser artwork tests | `npm run test:browser` | 21 of 21 passed |
| Page layout, 16 pages at 1280, 768 and 360 px | `npm run test:browser` | 48 of 48 passed |
| Website production build, warnings as errors | Part of the browser tests | Passed |

The first two rows test the earlier ETH contracts, which ChainPass no longer deploys. They stay so that fixes C1 to C8 remain checked.

**Not tested:** real MetaMask with this version, a physical phone camera, Sepolia deployment, Vercel, a real IPFS provider, and any hosted server.

Artwork and metadata have their own page: [NFT visual test results](NFT_VISUAL_TEST_RESULTS.md).

## Required scenarios

| # | Scenario | Contract | Server | Browser |
| --- | --- | --- | --- | --- |
| 1 | Permit purchase and mint in one transaction | Yes | | Yes, transactions counted |
| 2 | USDT with 6 decimals | Yes | | Yes |
| 3 | NFT minted to the buyer | Yes | | Yes |
| 4 | Money locked in escrow | Yes | | Yes |
| 5 | Unauthorized withdrawal rejected | Yes | | No such button |
| 6 | Settlement of a completed event | Yes | | Yes, exact amounts |
| 7 | Refund after cancellation | Yes | | Yes |
| 8 | Double refund rejected | Yes | | Yes |
| 9 | Resale accounting and ownership | Yes | | Yes, exact amounts |
| 10 | Resale, then cancellation | Yes | | Yes, exact amount |
| 11 | Expired QR rejected | | Yes | Yes |
| 12 | QR signed by the wrong wallet rejected | | Yes | |
| 13 | Current owner checked after resale | | Yes | |
| 14 | Duplicate entry rejected | | Yes, 40 at once on two servers | Yes |
| 15 | No network gives CANNOT VERIFY | | Yes | Yes, both connections |
| 16 | Staff cannot admit guests to another event | | Yes | Yes |
| 17 | Platform fee and rounding | Yes | | Yes |
| 18 | Event cannot be settled twice | Yes | | Yes |

One contract test also makes 150 random purchases, resales, cancellations, refunds and settlements, and checks after each one that escrow equals what is owed.

## How the browser tests work

They use real Chrome, contracts and server. MetaMask is replaced by a stand-in wallet that signs with local test accounts. The camera is a video of a QR code made by the website. A fixed exchange rate is used.

## Problems the tests found, now fixed

- An image that was too large broke the connection instead of showing a message.
- Adding gate staff to a newly approved event failed for up to three seconds.
- A newly approved event appeared without its name at first.
- An organizer who opened a new event's report directly could see "Event not found".
- On a slow connection, automatic refreshes could keep a dashboard from ever loading.
- While reviewing resale: a seller could list at a new price while the cheaper signed listing was still valid. The server now refuses until the first listing is removed.
