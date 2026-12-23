# ChainPass on Base mainnet

**Status: prepared and tested on a private copy, not deployed.** The website still uses Sepolia.

The evaluation rubric accepts only a mainnet: Ethereum, Polygon, BNB Smart Chain, Base or Arbitrum. ChainPass uses Base because its fees were the lowest of the five when checked on 23 December 2026.

## What is different on Base

| | Sepolia | Base |
| --- | --- | --- |
| Currency for tickets | Mock USDT (mUSDT), unlimited test money | ChainPass Credit (CPC), fixed supply of 1,000,000,000 |
| How a customer gets it | Free from the wallet menu | Free from the wallet menu, 1,000 a week |
| Network fees | Test ETH, free | Real ETH |
| Prices in rupees | Shown | Not shown, because CPC has no cash value |
| Wallets for deploying and for the server | `DEPLOYER_…`, `OPERATOR_PRIVATE_KEY` | `BASE_DEPLOYER_…`, `BASE_OPERATOR_PRIVATE_KEY` |
| Database | The main one | A separate one, created by itself |

The ticket contract is the same code on both. CPC is not sold and cannot be exchanged for money. One claim a week, instead of one a day, slows down bots: see the stress test in the [economy model](ChainPass_Economy_Model.xlsx). Planned costs are in the [expense sheet](ChainPass_Expense_Sheet.xlsx). The contracts have not been security audited.

## Steps

1. `npm run wallets:create -- base` creates the two wallets. Keep a private copy of `.env`: it is the only place their keys are stored.
2. Send ETH **on the Base network** to the deployer address. 0.0005 ETH is enough for the deployment and the first events; 0.002 ETH leaves room for rehearsals and customer wallets.
3. Deploy. This spends real ETH:

   ```powershell
   $env:CONFIRM_MAINNET = "yes"; npm run deploy:base
   ```

4. Set `ONLINE_CHAIN_ID=8453` in `.env`, then `npm run hosting:push` and publish the website again.
5. `npm run seed:online` adds the events. It makes no sales on a mainnet.
6. `npm run check:online`
7. Optional: `npm run verify:base` publishes the source code of the contracts, so anyone can read it.

To go back to Sepolia, set `ONLINE_CHAIN_ID=11155111` and repeat step 4.

## The rubric, point by point

"Game" in the rubric is the ChainPass website here.

| Point | Where to show it |
| --- | --- |
| Live deployment | https://chainpass-tickets.vercel.app |
| Token contract: name, symbol, supply | The token's page on basescan.org |
| Wallet and balance | Connect MetaMask. The balance in the wallet menu equals the token balance on BaseScan |
| Currency is earned, spent or transferred | Wallet menu > **Get 1,000 CPC**, then buy a ticket |
| Transaction and persistence | **View on BaseScan** in the message. Reload the page: the balance stays |
| NFT contract, token ID, metadata | The ticket page shows the contract and token ID |
| Minting and owner | The purchase transaction, and the owner of that token ID on BaseScan |
| The site detects the NFT | **My tickets** lists it without any input |
| Use, and no access without it | The owner opens the ticket and makes an entry QR. Another wallet sees no QR for it, and the gate refuses an old owner's code |

## Test results, 24 December 2026

- 130 contract tests, 5 of them for CPC; 30 server tests on SQLite and on PostgreSQL
- 155 browser checks on a private chain that says it is Base, with CPC, PostgreSQL and the deployment script; 155 on the local chain with Mock USDT
- All three contracts were simulated on the real Base network without sending anything: 7.7 million gas, about 0.00005 ETH at that moment's price
