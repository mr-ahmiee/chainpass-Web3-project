# ChainPass on Polygon mainnet

**Status: live since 24 December 2026.** https://chainpass-tickets.vercel.app uses these contracts.

| Contract | Address |
| --- | --- |
| ChainPassTickets (NFT, symbol CPASS) | [`0x512bc738EeA15E1458d9426f6c8724D4e74eC758`](https://polygonscan.com/address/0x512bc738EeA15E1458d9426f6c8724D4e74eC758) |
| ChainPassCredit (CPC, 1,000,000,000 in total) | [`0xC9B16CDAbb01B14ad7e358288bd2C91ca73802A9`](https://polygonscan.com/address/0xC9B16CDAbb01B14ad7e358288bd2C91ca73802A9) |
| PlatformWallet | [`0xB50820F3981c8212Aed7A4b074707d513abE3ac1`](https://polygonscan.com/address/0xB50820F3981c8212Aed7A4b074707d513abE3ac1) |

| Transaction | Hash | Gas | POL |
| --- | --- | --- | --- |
| Create ChainPassCredit (CPC) | [`0x185dcf4a…9ae72c`](https://polygonscan.com/tx/0x185dcf4a324c22d704d652bd9167f997a0c9f00a8d19b09275c53811f19ae72c) | 1,273,839 | 0.3694 |
| Create ChainPassTickets (NFT) | [`0x30c860d1…0e3598`](https://polygonscan.com/tx/0x30c860d1cc197edddf40333553992860939b748375129e05893b568faa0e3598) | 5,525,045 | 1.6023 |
| Create PlatformWallet | [`0x19bb186a…9685aa`](https://polygonscan.com/tx/0x19bb186af1fa0e987fb8f0e3cb816feba1e742709ff0f8fbae3f68d1389685aa) | 896,051 | 0.2599 |
| Set the fees of 2% and 1% | [`0x9088e952…28eaa2`](https://polygonscan.com/tx/0x9088e952b31326b6b6d338d5e4492d24e20aa76cd68d6677bea665247828eaa2) | 38,232 | 0.0111 |
| Give the server wallet the event role | [`0xe323e0f3…00ea60`](https://polygonscan.com/tx/0xe323e0f3752235aeb241ce6f716d1abfb939e5626bdfcb78e5a3ec0a8000ea60) | 61,385 | 0.0178 |
| Give the server wallet the payout role | [`0x94e669c1…ce2c0e`](https://polygonscan.com/tx/0x94e669c1663c1dce93c729350b78dc948a2cf8ed9c13cfec939a5c28a3ce2c0e) | 61,385 | 0.0178 |
| Point NFTs to the website | [`0x55d0537c…e9fb1c`](https://polygonscan.com/tx/0x55d0537c936212947af37fae45a38e5a49499bb4602d1d7db88c2ff525e9fb1c) | 100,464 | 0.0291 |
| Send 1.17 POL to the server wallet | [`0x8e525a2c…7086fe`](https://polygonscan.com/tx/0x8e525a2c95fb198238c1499d6d04d929c9075e41f7e571cde5cb3162327086fe) | 21,000 | 0.0061 |
| Create the event | [`0x906484dd…6df11a`](https://polygonscan.com/tx/0x906484dd8694a59369284bd23d14ba3129f6530e21d5d2cb2e041f50c16df11a) | 168,195 | 0.0488 |
| **Total** | | **8,145,596** | **2.3622** |

## Events on sale

| ID | Event | Date | CPC: General / VIP / Platinum | Tickets | Resale | Created in | POL |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | ChainPass Music Festival | 7 January 2027 | 100 | 10 | No, check-in is open | [`0x906484dd…6df11a`](https://polygonscan.com/tx/0x906484dd8694a59369284bd23d14ba3129f6530e21d5d2cb2e041f50c16df11a) | 0.0488 |
| 2 | Air University Concert Night | 7 February 2027 | 100 / 250 / 500 | 140 | No, check-in is open | [`0x3335bfe6…0b263c`](https://polygonscan.com/tx/0x3335bfe6aed2b13a5d94d30160b6c198a49ebb00123ed69203c31451970b263c) | 0.0672 |
| 3 | Atif Aslam Tribute Night | 23 January 2027 | 150 / 350 / 700 | 160 | Yes | [`0xffd80afc…b6b960`](https://polygonscan.com/tx/0xffd80afc3a9d49ab78779aaba2c8ba796cebe12f8c43439680fea8e6b5b6b960) | 0.0672 |
| 4 | Mehfil-e-Qawwali | 17 January 2027 | 120 / 300 / 600 | 80 | Yes | [`0x6e2d1265…920bb5`](https://polygonscan.com/tx/0x6e2d1265cacd201d315c734d177e249796f36f8d36da7f437158397efe920bb5) | 0.0672 |
| 5 | Inter-University Cricket Final | 29 January 2027 | 60 / 150 / 300 | 200 | Yes | [`0xfdf6a70e…00c9f0`](https://polygonscan.com/tx/0xfdf6a70edc7e2a27c0bffc4ed3d96cf64514bc2646ceff082b3682843a00c9f0) | 0.0672 |
| 6 | Drone and AI Expo 2027 | 14 February 2027 | 80 / 200 | 150 | Yes | [`0x4c9b82b6…460375`](https://polygonscan.com/tx/0x4c9b82b69f1911375937432e7cfc8df88595f2ada8443c84dccdcfe221460375) | 0.0591 |

Events 2 to 6 were added on 24 December 2026 and cost 0.3279 POL together, paid by the server wallet. All are samples, and each event page says so. Everything spent on the mainnet so far: 2.7859 POL (about Rs 43).

The evaluation rubric accepts only a mainnet: Ethereum, Polygon, BNB Smart Chain, Base or Arbitrum. ChainPass uses Polygon because starting there costs the least real money. Deploying cost 2.31 POL (Rs 36), and Binance lets us withdraw as little as 0.44 POL. Base has lower fees, but its smallest Binance withdrawal is about 3 dollars. All prices are in the [expense sheet](ChainPass_Expense_Sheet.xlsx).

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

   If it stops halfway, do not start again from zero: name the contracts that exist already, as described at the top of `scripts/deploy.js`.
4. Set `ONLINE_CHAIN_ID=137` in `.env`, then `npm run hosting:push` and publish the website again.
5. `npm run seed:online` adds the events in `MAINNET_EVENTS` (`scripts/sample-events.js`) that are not there yet. It makes no sales on a mainnet.
6. `npm run check:online`
7. Optional: `npm run verify:mainnet` publishes the source code of the contracts, so anyone can read it.

To go back to Sepolia, set `ONLINE_CHAIN_ID=11155111` and repeat step 4.

## The rubric, point by point

"Game" in the rubric is the ChainPass website here. Full answers with links are in the [rubric answers](ChainPass_Rubric_Answers.pdf).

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

After the launch, on the real Polygon network:

- `npm run check:online` passed: website, contracts, database, currency, server wallet and its roles, and the public metadata and picture of the first sold ticket
- The first deployment stopped after creating CPC. The free Polygon address we used (PublicNode) answers with an error while a transaction is still on its way. The website and the server would have had the same problem, so both now use dRPC, with Tenderly for old sales records. The deployment script learned to go on with contracts that exist, and nothing was paid for twice
- 130 contract tests and 30 server tests passed again after this change
- First customer, from the MetaMask app on a real phone: claimed 1,000 CPC ([`0x269f2a59…6343b2`](https://polygonscan.com/tx/0x269f2a59017771ba74ae6891b0006c71a2a196e0529ce14ff9d621e3c16343b2), 0.0239 POL) and bought ticket 1000001 for 100 CPC ([`0xbbe265db…61bc51`](https://polygonscan.com/tx/0xbbe265dbd91b45993d4510f63fd230b046bac6ff6d71517fd9b494055061bc51), 0.0719 POL). Polygon shows that wallet as the owner, and its balance is 900 CPC

- After the redesign and the new artwork: 30 server tests on SQLite and on PostgreSQL, and 155 browser checks on the local setup and on a stand-in for Vercel, all passed
- After organizers got their own gate staff, guests could step out and return, and tickets ended with their event: 33 server tests on SQLite and on PostgreSQL, 168 browser checks on the local setup and 169 on the stand-in for Vercel, all passed
- After dark mode was added: 33 server tests on SQLite, and 229 browser checks on the local setup and on the stand-in for Vercel, all passed. They now also measure the contrast of the text on every page in both modes

Not tested yet: showing the picture of the NFT inside the MetaMask app, and scanning an entry QR code with real phone cameras on Polygon.
