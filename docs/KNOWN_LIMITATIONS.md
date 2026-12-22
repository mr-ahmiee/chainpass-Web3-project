# Known limitations

## Safety and trust

- No independent security audit. Test networks only. Do not use real money.
- Customers trust the platform to judge events. It could approve a fake event, or mark a failed event as completed. It cannot send escrow anywhere except the organizer, the disclosed fee and ticket owners.
- One wallet holds every platform role after deployment. Real money needs a multisig and separate wallets.
- After a cancellation, a resale buyer gets the original price plus held fees, not the premium the seller received. The website shows the amount before purchase.
- If the token issuer blocks the payout address, settlement fails and the money stays in escrow.
- Events cannot be postponed or edited after approval. Cancel and create a new one.
- Wallet addresses and purchases are public on the blockchain.

## Legal

No legal review has been done. Holding customer money, stablecoins, PKR payments, refunds and personal data may all be regulated in Pakistan. Get advice before any real use.

## Server

- Accounts, event descriptions, listings, staff codes and entries live in one SQLite file in `server/data`. There are no automatic backups. Losing it loses the entry record, but not tickets or money.
- It needs a host with a permanent disk. Vercel cannot run it. A hosted server or database may cost money and needs approval.
- Organizer accounts have no password reset, email check or two-factor sign-in.
- Attempt limits are kept in memory, per server process. Behind a proxy, all visitors would share one address and one limit until the server is set up to read the proxy's header.
- Use HTTPS and `SECURE_COOKIES=true` anywhere except your own computer.

## Ticket artwork

- Display in real MetaMask and storage with a real IPFS provider are untested.
- Metadata text always comes from the ChainPass server, even when pictures are on IPFS. See [storage setup](NFT_STORAGE_SETUP.md).
- Wallets may keep an old picture or status. The contract does not announce metadata changes.
- ChainPass relies on the organizer's word and the admin's review for image rights.
- Platinum tickets need VIP tickets in the same event, and there are at most three types.

## At the gate

- Staff need a working connection. There is no offline check-in.
- Check-in status is off-chain: see [QR verification design](QR_VERIFICATION_DESIGN.md).
- A guest needs their wallet and a connection to make a QR.
- Smart contract wallets can buy tickets but cannot make an entry QR yet.
- Phone cameras are untested. **Use a photo instead** is the backup, and camera access needs HTTPS.

## Scale

- The website reloads all events and their tickets every 15 seconds. This suits a demo, not thousands of tickets.
- Free RPC endpoints limit traffic and drop old logs. The server saves resale history as it reads it, so a long gap in running it could miss old resales.

## Maintenance

- Create React App is no longer maintained. `npm audit` reports problems in older dependencies, with none critical in the website's runtime packages.
- Hardhat 2.12 does not officially support Node 26.
- The server uses Node's built-in SQLite, so it needs a recent Node version.
