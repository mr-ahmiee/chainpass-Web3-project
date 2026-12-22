# Sepolia deployment

Deployed on 22 December 2026. Test network only: nothing here has real value.

| | |
| --- | --- |
| Website and server | https://chainpass-tickets.vercel.app |
| Network | Ethereum Sepolia, chain ID 11155111 |
| ChainPassTickets | [0x8D41F57d212d288eBBc8943F3fd2ff6359885f0a](https://sepolia.etherscan.io/address/0x8D41F57d212d288eBBc8943F3fd2ff6359885f0a) |
| MockUSDT | [0x7F186A4429F916b097d21eA068bD49ab92E6F968](https://sepolia.etherscan.io/address/0x7F186A4429F916b097d21eA068bD49ab92E6F968) |
| Owner and fee receiver | 0x0D57B500309f92568dcF28faeed7deC7d311Ba74 |
| Server wallet for admin actions | 0xBd6f895224277b97FaC68F703EbC1FD67BBc3562 |
| Database | Neon PostgreSQL, free plan, Frankfurt |

| Setup | Transaction |
| --- | --- |
| Deploy MockUSDT | https://sepolia.etherscan.io/tx/0x51131f64be4cf3e4574aea599f1d17737919ad0057699184304d1781d836e59d |
| Deploy ChainPassTickets | https://sepolia.etherscan.io/tx/0xc1b2954fa38a642fc714ea74e27f6d9feda69014b473dc430426c4844977877f |
| Point NFTs to the website | https://sepolia.etherscan.io/tx/0xa1d4589cc106e085d2a73b6376c80ba187480a2499188746889f2c33302e765f |

The website moved from another vercel.app address to this one on 23 December 2026. Events 1 to 6 were tests. The website's lists leave them out (`hiddenEvents` in `frontend/src/contracts/deployments.json`), but they stay visible on the blockchain.

## Test with real transactions

`npm run smoke -- https://chainpass-tickets.vercel.app` ran the whole money and ticket flow against the public website: 14 checks passed and 13 transactions were confirmed. It used two temporary wallets controlled by the script, not MetaMask. The events were approved with the operator key directly, not through the admin page.

| Step | Transaction |
| --- | --- |
| Test ETH for the first customer | https://sepolia.etherscan.io/tx/0xda88052f0328aad1d70e00df25144ac9e84f61775f519d5cf6d4679483ce892d |
| Test USDT for the first customer | https://sepolia.etherscan.io/tx/0x7fb5b865435cb9d15a68cd7a2e4b440ca065d673e38761051367a7ab07faa056 |
| Test ETH for the second customer | https://sepolia.etherscan.io/tx/0xc0a29651a8041ed6680d5c900b1d9c20196fd1443c596c46b148a135950ab385 |
| Test USDT for the second customer | https://sepolia.etherscan.io/tx/0x311fb75601926ac5fe4a2ef980510422e283adf433c5bd18c2b3b3e9ab466b81 |
| Approve System Check: Payout (DEMO) | https://sepolia.etherscan.io/tx/0x2fc1ce2bced57979dcdcfb3c27a7ab7a06d8ac923c1574057a98fcb575187a92 |
| Approve System Check: Refund (DEMO) | https://sepolia.etherscan.io/tx/0x56acc093639a83e55d81213b8a0affa946162b3f598fed9671fbdebcd92d3842 |
| Buy 3 General tickets | https://sepolia.etherscan.io/tx/0x3dea6c53692b0908e689ca48e5f200717eb603561dae6ba26fdb039d5bcc2675 |
| Buy 1 VIP ticket | https://sepolia.etherscan.io/tx/0xa6efeafa201f5deddc01fb478459696abeeeb730319f87d7981a638d80bf09cd |
| Buy the ticket on resale | https://sepolia.etherscan.io/tx/0x06cf2741396c19af3075ba7ad2cc03b03785ae49d7b93c7dde46dcfb9c8408d0 |
| Cancel the second event | https://sepolia.etherscan.io/tx/0x80d6c476c1a44d7f969c8bf3de75056feab34708d9b4638a756f9051970e412c |
| Refund the VIP ticket | https://sepolia.etherscan.io/tx/0x073b2f040de994847caab5c55676cd7272f4eeaa27f70b90047dda34cb51e772 |
| Mark the first event completed | https://sepolia.etherscan.io/tx/0x5596f9261d6a9df4ee5e9aae65226c0dc5a2dfcd223dbe4999e8848fad0210b0 |
| Settle the first event | https://sepolia.etherscan.io/tx/0xf75d6e51200d33c1b3738fe285b81588bf7f9efc9a2bbda715d173ef8a9cea7d |

Checked: three NFTs from one purchase belong to the buyer, each with its own serial and picture; payment went into escrow; `tokenURI` points to the website; resale moved the NFT and paid the seller 11.16 mUSDT; a cancelled event refunded 25 mUSDT and removed the NFT; settlement paid the organizer 29.1 and the platform 1.74 mUSDT and left nothing in escrow.

Transactions on Sepolia use more gas than on the local chain. Buying three tickets used 976,284 gas, against 263,024 locally.

## Entry test on the public website

23 December 2026, event 3, "System Check: Entry (DEMO)". The event was approved and the gate staff added on the online admin page. Two temporary wallets signed the codes, and a script sent them to the scanner's server. No camera was used.

| Scan | Result |
| --- | --- |
| Before check-in opened | INVALID |
| First owner, after reselling the ticket | INVALID, not the current owner |
| Expired code | INVALID, expired |
| New owner | **VALID** |
| The same code again | **ALREADY USED** |
| A fresh code for the same ticket | **ALREADY USED** |
| Another ticket | VALID |

The guest's wallet sent no transaction for entry. The organizer's report showed 2 check-ins.

[Purchase of two tickets](https://sepolia.etherscan.io/tx/0x9972d9a06dd5f61cae2e19fc2f860991c85a9ead466339ec328fb3db6d36b904), [resale](https://sepolia.etherscan.io/tx/0xcad298d6b648cc732be9a8ef48e436a8d7b57b581fbd5e7d93db6a69939d0c2d).
