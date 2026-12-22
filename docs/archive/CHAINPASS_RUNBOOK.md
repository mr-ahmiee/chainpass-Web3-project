# ChainPass runbook

> Kept for reference. The [complete guide](../COMPLETE_GUIDE.md) replaces it.

Run commands from the `nft-ticketing` folder unless a step says otherwise.

## Local setup

1. Start the blockchain and leave it running: `npx hardhat node`
2. In a second terminal, deploy: `npm run deploy:local`
3. Start the server and leave it running: `npm run server`
4. In a third terminal: `cd frontend`, then `npm start`. Open http://localhost:3000.

The admin page needs a password. Set it once with `npm run admin:password`, then restart the server.

To fill the site with three DEMO events and tickets, run `npm run seed:demo` in another terminal. Account #0 receives a General, VIP and Platinum ticket for each.

Restarting the blockchain erases all events. Deploy again, then restart the server.

### MetaMask

1. Click **Connect wallet**. The site adds the local network for you.
2. `npx hardhat node` prints test accounts. Import two or three of them as customers.
3. To get test USDT, open the wallet menu at the top right and choose **Get 1,000 test mUSDT**.
4. To see mUSDT inside MetaMask, import the token address shown as `token` in `frontend/src/contracts/deployments.json`.
5. If MetaMask reports a nonce error after a blockchain restart, clear the activity data for that account in MetaMask's settings.

The printed keys are public. Never send real funds to those accounts.

## Demo script

For a short demo, use a check-in time 5 minutes away, a start time 6 minutes away and an end time 10 minutes away.

1. **Organizer:** Organizer > create an account > **Request event**. No wallet is needed. Choose a theme or upload a poster, and add VIP or Platinum if you like. Use the address of account #1 as the payout wallet.
2. **Confirm the payout address:** connect account #1 and choose **Sign to confirm**, or let the admin confirm it.
3. **Admin:** open **Admin** in the page footer and sign in with the email and password. Choose **Approve**.
4. **Customer:** Events > open the event > choose how many, up to 10 > **Buy**. MetaMask asks for a signature, then for one transaction.
5. **Resale (optional, before check-in opens):** the customer chooses **Resell** in My tickets. A second customer buys it under Resale.
6. **Admin:** open the event, add gate staff and copy the code.
7. **Gate:** open **Gate staff** in another browser, enter the code, then **Scan ticket**.
8. **Customer:** when check-in opens, My tickets > **View QR** > **Create entry QR** and sign. Staff scan it: VALID. Scan again: ALREADY USED.
9. **Admin:** after the end time, **Mark completed**. Ten minutes later, **Settle and pay out**. To show refunds instead, choose **Cancel event** before completing it.

## Scanner results

| Screen | Staff action |
| --- | --- |
| VALID (green) | Let them in |
| ALREADY USED (red) | Do not let them in |
| INVALID (red) | Ask for a new code. If it fails again, do not let them in |
| CANNOT VERIFY (amber) | Press **Try again**, then follow the fallback |

**Fallback when offline:** hold the guest aside, reconnect or switch to mobile data, and try again. If the connection stays down, the person in charge decides. Write down the ticket number and wallet address.

## Tests

| Command | Tests |
| --- | --- |
| `npm test` | Contracts |
| `npm run test:server` | Server, on SQLite |
| `npm run test:server:postgres` | Server, on a temporary PostgreSQL |
| `npm run test:browser` | Whole product in Chrome, needs ffmpeg |
| `npm run test:browser:hosted` | The same against a stand-in for Vercel |
| `npm run gas` | Gas measurements |

They use their own blockchains and databases and do not touch your local ones.

## Sepolia and hosting

Done: see [SEPOLIA_DEPLOYMENT.md](../SEPOLIA_DEPLOYMENT.md). To repeat or change it, follow [DEMO_SETUP.md](../COMPLETE_GUIDE.md). For the live presentation, use the [demo script](../presentation/LIVE_PRESENTATION_SCRIPT.md).

Etherscan verification is optional: put a free Etherscan API key in `.env`, then run `npm run verify:sepolia`.
