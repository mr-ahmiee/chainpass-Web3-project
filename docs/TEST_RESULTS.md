# ChainPass test results

Run on 24 December 2026, Windows 10, Node 26, on local blockchains. Hardhat warns that it does not officially support this Node version.

| Check | Command | Result |
| --- | --- | --- |
| Original contract tests (`Event.js`, `EventSecurity.js`), files unchanged | `npm test` | 64 of 64 passed |
| Earlier ChainPass contract tests (`ChainPass.js`), one regression test added | `npm test` | 21 of 21 passed |
| USDT escrow contract tests (`ChainPassTickets.js`) | `npm test` | 28 of 28 passed |
| Ticket type, quantity and token URI tests (`TicketTiers.js`) | `npm test` | 9 of 9 passed |
| Admin wallet contract tests (`PlatformWallet.js`) | `npm test` | 3 of 3 passed |
| Currency contract tests (`ChainPassCredit.js`) | `npm test` | 5 of 5 passed |
| Server tests on SQLite | `npm run test:server` | 33 of 33 passed |
| The same tests on PostgreSQL 17 | `npm run test:server:postgres` | 33 of 33 passed |
| Browser flow | `npm run test:browser` | 71 of 71 passed |
| Ticket artwork, three phone-sized browsers at once, and layout and readable text of 17 pages at 1280, 768 and 360 px, in light and dark mode | `npm run test:browser` | 158 of 158 passed |
| All 229 browser tests against a stand-in for Vercel: two server copies, PostgreSQL, and a chain that says it is Polygon | `npm run test:browser:hosted` | 229 of 229 passed |
| Website production build, warnings as errors | Part of the browser tests | Passed |

The first two rows test the earlier ETH contracts, which ChainPass no longer deploys. They stay so that fixes C1 to C8 remain checked.

**Not tested:** the real MetaMask app with this version, real phones and their cameras, and a real IPFS provider. The public site was tested with script-controlled wallets: see [Sepolia deployment](SEPOLIA_DEPLOYMENT.md).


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
| 16a | Only the event's organizer adds and deletes gate staff, and a deleted code stops at once | | Yes | Yes |
| 16b | A guest scanned out returns once; without an exit scan the ticket stays used | | Yes, 20 at once on two servers | Yes |
| 16c | Tickets of an ended event open nothing and leave My tickets | | Yes | Yes |
| 17 | Platform fee and rounding | Yes | | Yes |
| 18 | Event cannot be settled twice | Yes | | Yes |

One contract test also makes 150 random purchases, resales, cancellations, refunds and settlements, and checks after each one that escrow equals what is owed.

## How the browser tests work

They use real Chrome, contracts and server. MetaMask is replaced by a stand-in wallet that signs with local test accounts. The camera is a video of a QR code made by the website. A fixed exchange rate is used.

## Admin and demo requirements

| Requirement | Tested in |
| --- | --- |
| No admin sign-up, wrong password refused, limit on guesses across two servers | Server, browser |
| Organizer, staff and visitor sessions cannot open admin routes | Server, browser |
| Password change ends old sessions; cookies are `HttpOnly`, `SameSite=Strict` and `Secure` online | Server |
| A double tap on Approve creates one event | Server |
| Every admin action is recorded with its transaction | Server, browser |
| Ten tickets in one transaction are ten NFTs with different pictures and serials | Contract, server, browser |
| 120,000 serials without a repeat | One-time check |
| Image links cannot reach private addresses | Server, browser |
| Changes appear on the other phones without a reload | Browser |
| A database of another contract is refused | Server |
| The admin wallet changes only with the password, and money follows it | Contract, server, browser |
| An organizer without a wallet is paid through ChainPass, and the payment is recorded once | Contract, server |
| Every theme draws 170 random tickets without a failure | One-time check |

## Problems the tests found, now fixed

- The free Sepolia endpoint deletes sales records after a few days, which would have broken the sales history. A second endpoint now fills the gap.
- An image that was too large broke the connection instead of showing a message.
- Tickets were still let in after the event's end time, until the admin marked it completed. The gate now refuses them.
- Adding gate staff to a newly approved event failed for up to three seconds.
- A newly approved event appeared without its name at first.
- An organizer who opened a new event's report directly could see "Event not found".
- On a slow connection, automatic refreshes could keep a dashboard from ever loading.
- While reviewing resale: a seller could list at a new price while the cheaper signed listing was still valid. The server now refuses until the first listing is removed.
