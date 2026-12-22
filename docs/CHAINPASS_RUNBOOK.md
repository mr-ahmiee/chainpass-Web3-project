# ChainPass runbook

Run commands from the `nft-ticketing` folder unless a step says otherwise.

## Local setup

1. Start the blockchain and leave it running: `npx hardhat node`
2. In a second terminal, deploy: `npm run deploy:local`
3. Start the server and leave it running: `npm run server`
4. In a third terminal: `cd frontend`, then `npm start`. Open http://localhost:3000.

To fill the site with four DEMO events and tickets, run `npm run seed:demo` in another terminal. Account #0 receives a General, VIP and Platinum ticket for each.

Restarting the blockchain erases all events. Deploy again, then restart the server.

### MetaMask

1. Click **Connect wallet**. The site adds the local network for you.
2. `npx hardhat node` prints test accounts. Account #0 is the ChainPass admin. Import it and two or three others as customers.
3. To get test USDT, open the wallet menu at the top right and choose **Get 1,000 test mUSDT**.
4. To see mUSDT inside MetaMask, import the token address shown as `token` in `frontend/src/contracts/deployments.json`.
5. If MetaMask reports a nonce error after a blockchain restart, clear the activity data for that account in MetaMask's settings.

The printed keys are public. Never send real funds to those accounts.

## Demo script

For a short demo, use a check-in time 5 minutes away, a start time 6 minutes away and an end time 10 minutes away.

1. **Organizer:** Organizer > create an account > **Request event**. No wallet is needed. Choose a theme or upload a poster, and add VIP or Platinum if you like. Use the address of account #1 as the payout wallet.
2. **Confirm the payout address:** connect account #1 and choose **Sign to confirm**, or let the admin confirm it.
3. **Admin:** open **Admin** in the page footer, connect account #0 and sign in. Choose **Approve**.
4. **Customer:** Events > open the event > **Buy ticket**. MetaMask asks for a signature, then for one transaction.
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

`npm test`, `npm run test:server`, `npm run test:browser` and `npm run gas`. They use their own blockchains and do not touch your local one.

## Sepolia

Not done yet.

1. `node scripts/create-deployer.js` creates a wallet for test deployments and saves its key in `.env`. It prints the address only.
2. Send Sepolia test ETH to that address from a faucet.
3. In `.env`, set `ADMIN_ADDRESS` to the MetaMask address that will run the admin page. Otherwise the deployer is the admin.
4. Set `PUBLIC_URL` to the public https address of the server, or wallets cannot show ticket pictures. See [storage setup](NFT_STORAGE_SETUP.md).
5. `npm run deploy:sepolia` deploys and saves the addresses and transaction hashes.
6. Optional: put an Etherscan API key in `.env`, then run `npm run verify:sepolia`.
7. Set `CHAIN_ID=11155111` in `.env` for the server.

Never commit `.env`, paste the key anywhere, or use that wallet for real funds.

## Hosting

The website needs the server at `/api` on the same address. The simplest setup is one host that runs the server: build the website with `REACT_APP_CHAIN_ID=11155111`, and the server also serves `frontend/build`.

Vercel can host only the website. Without the server, event names, organizer accounts, resale and check-in do not work there. To use Vercel, host the server elsewhere and add a rewrite from `/api/` to it in `frontend/vercel.json`, before the existing rewrite.

| Website variable | Required | Default |
| --- | --- | --- |
| `REACT_APP_CHAIN_ID` | For Sepolia | `31337` |
| `REACT_APP_RPC_URL` | No | A public Sepolia endpoint |
| `REACT_APP_TICKETS`, `REACT_APP_TOKEN` | No | Addresses in `deployments.json` |

`REACT_APP_` values are public, so never put a secret in one. Server settings are described in `.env.example`.
