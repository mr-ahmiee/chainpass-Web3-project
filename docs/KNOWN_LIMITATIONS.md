# Known limitations

## Safety and trust

- Organizers without a wallet are paid by the admin outside the contract. They must trust ChainPass for that step.
- No independent security audit. Do not sell tickets for real money.
- Customers trust the platform to judge events. It could approve a fake event, or mark a failed event as completed. It cannot send escrow anywhere except the organizer, the disclosed fee and ticket owners.
- The key that approves and settles events is on the server. It cannot take money, but real money needs a multisig. See [admin security](ADMIN_SECURITY.md).
- After a cancellation, a resale buyer gets the original price plus held fees, not the premium the seller received. The website shows the amount before purchase.
- If the token issuer blocks the payout address, settlement fails and the money stays in escrow.
- Events cannot be postponed or edited after approval. Cancel and create a new one.
- Wallet addresses and purchases are public on the blockchain.

## Legal

No legal review has been done. Holding customer money, stablecoins, PKR payments, refunds and personal data may all be regulated in Pakistan. Get advice before any real use.

## Server

- Accounts, event descriptions, posters, listings, staff codes and entries live in one database: a file on your computer, PostgreSQL online. Losing it loses the entry record, but not tickets or money.
- Free hosting plans have limits and can change. Vercel's free plan is for non-commercial use.
- Organizer accounts have no password reset, email check or two-factor sign-in.
- Sign-in limits count per network address. People on the same Wi-Fi share one limit.
- Use HTTPS and `SECURE_COOKIES=true` anywhere except your own computer.

## Ticket artwork

- The cut-out finds people, not artists. Group photos and busy pictures can give rough edges. It was tested in Chrome on Windows only.
- Display in real MetaMask and storage with a real IPFS provider are untested.
- Metadata text always comes from the ChainPass server, even when pictures are on IPFS. See [storage setup](NFT_STORAGE_SETUP.md).
- Wallets may keep an old picture or status. The contract does not announce metadata changes, so "Event ended" appears after the owner refreshes the NFT.
- ChainPass relies on the organizer's word and the admin's review for image rights.
- The contract is 2 bytes below the size limit, so new features need a second contract.
- Platinum tickets need VIP tickets in the same event, and there are at most three types.

## At the gate

- Staff need a working connection. There is no offline check-in.
- Check-in status is off-chain: see [QR verification design](QR_VERIFICATION_DESIGN.md).
- A guest needs their wallet and a connection to make a QR, also to step out and come back.
- After an exit scan, the gate cannot tell whether the same person returns. It only makes sure that one ticket is one person.
- Smart contract wallets can buy tickets but cannot make an entry QR yet.
- Phone cameras are untested. **Use a photo instead** is the backup, and camera access needs HTTPS.

## Scale

- The website reloads all events and their tickets every 8 seconds. This suits a demo, not thousands of tickets.
- Free RPC endpoints limit traffic and drop old logs. The server saves resale history as it reads it, so a long gap in running it could miss old resales.

## Maintenance

- Create React App is no longer maintained. `npm audit` reports problems in older dependencies, with none critical in the website's runtime packages.
- Hardhat 2.12 does not officially support Node 26.
- On your computer the server uses Node's built-in SQLite, so it needs a recent Node version.
