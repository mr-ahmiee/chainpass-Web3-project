# ChainPass runbook

Run commands from the `nft-ticketing` folder unless a step says otherwise.

## Local setup

1. Start the blockchain and leave it running: `npx hardhat node`
2. In a second terminal, deploy: `npm run deploy:local`
3. In a third terminal: `cd frontend`, then `npm start`. Open http://localhost:3000.

Restarting the blockchain erases all events. Deploy again afterwards.

### MetaMask

1. Click **Connect wallet**. The site adds the local network for you.
2. `npx hardhat node` prints test accounts. Import separate ones for organizer, buyer and gate staff.
3. If MetaMask reports a nonce error after a blockchain restart, clear the activity data for that account in MetaMask's settings.

The printed keys are public. Never send real funds to those accounts.

## Demo script

1. **Organizer:** Organizer > Create event. Then **Open ticket sales**.
2. **Buyer:** Events > open the event > **Buy ticket**. It appears in My tickets.
3. **Resale (optional):** the buyer chooses **Resell**. A second buyer opens Resale > **Ask to buy**. The seller approves in My tickets, and the second buyer pays.
4. **Organizer:** add the staff wallet under Gate staff, then **Open check-in**.
5. **Buyer:** My tickets > **Show entry QR** > **Create entry QR**, and sign.
6. **Staff:** Gate staff > choose the event > **Scan ticket** > **Check in ticket**. The green VALID screen appears after confirmation.
7. Scan the same QR again. It shows ALREADY USED.

## Scanner results

| Screen | Meaning | Staff action |
| --- | --- | --- |
| READY TO CHECK IN | Signature and owner are correct, not checked in yet | Press **Check in ticket** |
| VALID (green) | The blockchain confirmed the check-in | Let them in |
| ALREADY USED (red) | Checked in earlier | Do not let them in |
| INVALID (red) | Expired, forged, or for another event | Ask for a new code; otherwise do not let them in |
| CANNOT VERIFY (amber) | The ticket could not be checked | Follow the fallback below |

**Fallback when offline:** hold the guest aside, reconnect or switch to mobile data, and scan a new code. If the connection stays down, only the organizer decides who enters. Write down the ticket number and wallet address so the ticket can be checked in later.

## Sepolia

1. `node scripts/create-deployer.js` creates a wallet for test deployments and saves its key in `.env`. It prints the address only.
2. Send Sepolia test ETH to that address from a faucet.
3. `npm run deploy:sepolia` deploys and saves the addresses and transaction hashes.
4. Optional: put an Etherscan API key in `.env`, then run `npm run verify:sepolia`.

Never commit `.env`, paste the key anywhere, or use that wallet for real funds.

## Vercel preview

Deploy to Sepolia first, or the preview has no events. From the `frontend` folder:

1. `npx vercel@latest login`
2. `npx vercel@latest deploy --target=preview --build-env REACT_APP_CHAIN_ID=11155111`

If the project is imported from Git instead, set the root directory to `frontend` and add `REACT_APP_CHAIN_ID=11155111` for Preview. `REACT_APP_` values are public, so never put a secret in one.

| Variable | Required | Default |
| --- | --- | --- |
| `REACT_APP_CHAIN_ID` | For Sepolia | `31337` |
| `REACT_APP_RPC_URL` | No | A public Sepolia endpoint |
| `REACT_APP_EVENT_CREATOR`, `REACT_APP_EVENT_READER` | No | Addresses in `deployments.json` |
