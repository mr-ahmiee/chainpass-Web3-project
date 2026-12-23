# ChainPass on Polygon mainnet

**Status: prepared and tested on a private copy, not deployed.** The website still uses Sepolia.

The evaluation rubric accepts only a mainnet: Ethereum, Polygon, BNB Smart Chain, Base or Arbitrum. ChainPass uses Polygon because starting there costs the least real money. Deploying costs about 2.3 POL (Rs 36), and Binance lets us withdraw as little as 0.44 POL. Base has lower fees, but its smallest Binance withdrawal is about 3 dollars. All prices are in the [expense sheet](ChainPass_Expense_Sheet.xlsx).

## What is different on Polygon

| | Sepolia | Polygon |
| --- | --- | --- |
| Currency for tickets | Mock USDT (mUSDT), unlimited test money | ChainPass Credit (CPC), fixed supply of 1,000,000,000 |
| How a customer gets it | Free from the wallet menu | Free from the wallet menu, 1,000 a week |
| Network fees | Test ETH, free | Real POL |
| Prices in rupees | Shown | Not shown, because CPC has no cash value |
| Wallets for deploying and for the server | `DEPLOYER_…`, `OPERATOR_PRIVATE_KEY` | `MAINNET_DEPLOYER_…`, `MAINNET_OPERATOR_PRIVATE_KEY` |
| Database | The main one | A separate one, created by itself |

The ticket contract is the same code on both. CPC is not sold and cannot be exchanged for money. One claim a week, instead of one a day, slows down bots: see the stress test in the [economy model](ChainPass_Economy_Model.xlsx). The contracts have not been security audited.

## Steps

1. `npm run wallets:create -- mainnet` creates the two wallets. Keep a private copy of `.env`: it is the only place their keys are stored.
2. Send 7 POL **on the Polygon network** to the deployer address. The script asks for at least 4.86.
3. Deploy. This spends real POL:

   ```powershell
   $env:CONFIRM_MAINNET = "yes"; npm run deploy:mainnet
   ```

4. Set `ONLINE_CHAIN_ID=137` in `.env`, then `npm run hosting:push` and publish the website again.
5. `npm run seed:online` adds one event with ten General tickets at 100 CPC. Check-in opens 20 minutes later. It makes no sales on a mainnet.
6. `npm run check:online`
7. Optional: `npm run verify:mainnet` publishes the source code of the contracts, so anyone can read it.

To go back to Sepolia, set `ONLINE_CHAIN_ID=11155111` and repeat step 4.

## The rubric, point by point

"Game" in the rubric is the ChainPass website here.

| Point | Where to show it |
| --- | --- |
| Live deployment | https://chainpass-tickets.vercel.app |
| Token contract: name, symbol, supply | The token's page on polygonscan.com |
| Wallet and balance | Connect MetaMask. The balance in the wallet menu equals the token balance on PolygonScan |
| Currency is earned, spent or transferred | Wallet menu > **Get 1,000 CPC**, then buy a ticket |
| Transaction and persistence | **View on PolygonScan** in the message. Reload the page: the balance stays |
| NFT contract, token ID, metadata | The ticket page shows the contract and token ID |
| Minting and owner | The purchase transaction, and the owner of that token ID on PolygonScan |
| The site detects the NFT | **My tickets** lists it without any input |
| Use, and no access without it | The owner opens the ticket and makes an entry QR. Another wallet sees no QR for it, and the gate refuses an old owner's code |

The Roman Urdu guide for the presentation is [ChainPass_Guide_Roman_Urdu.pdf](ChainPass_Guide_Roman_Urdu.pdf).

## Test results, 24 December 2026

- 130 contract tests, 5 of them for CPC; 30 server tests on SQLite and on PostgreSQL
- 155 browser checks on a private chain that says it is Polygon, with CPC, PostgreSQL and the deployment script; 155 on the local chain with Mock USDT
- The whole launch was rehearsed on a private chain with Polygon's fee of 250 gwei and 7 POL: deploying, adding the event, claiming CPC and buying a ticket. 3.5 POL stayed in the deployer wallet and 1.1 POL in the server wallet
- All three contracts were simulated on the real Polygon network without sending anything: 7.76 million gas
- The real online database created and opened a new mainnet database. The first time takes about 16 seconds

Not tested: real transactions on Polygon, and the real MetaMask app on a phone.
