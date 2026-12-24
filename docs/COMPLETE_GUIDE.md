# ChainPass: the complete guide

Everything you need to understand ChainPass, run it on your computer, and put your own copy online.

- [1. What ChainPass does](#1-what-chainpass-does)
- [2. How it is built](#2-how-it-is-built)
- [3. Run it on your computer](#3-run-it-on-your-computer)
- [4. Use it](#4-use-it)
- [5. Put your own copy online](#5-put-your-own-copy-online)
- [6. Money and wallets](#6-money-and-wallets)
- [7. All commands](#7-all-commands)
- [8. Settings](#8-settings)
- [9. Folders](#9-folders)
- [10. When something goes wrong](#10-when-something-goes-wrong)
- [11. Limits](#11-limits)

## 1. What ChainPass does

ChainPass sells event tickets as NFTs. A ticket belongs to the buyer's wallet, can be resold only within limits set by the organizer, and lets one person in once.

| Person | Page | Needs a wallet | Can |
| --- | --- | --- | --- |
| Customer | `/events`, `/tickets`, `/resale` | Yes, MetaMask | Buy up to 10 tickets at once, resell, make an entry QR code, collect refunds |
| Organizer | `/organizer` | No | Request events, turn a photo into ticket artwork, follow sales, resales and check-ins |
| Admin | `/admin` | No, email and password | Approve events, settle or cancel, feature events, change the admin wallet |
| Gate staff | `/gate` | No, a code | Scan tickets for one event |

A ticket's life:

1. The organizer requests an event. The admin approves it, which creates it on the blockchain.
2. The customer pays in test USDT. The contract keeps the money and creates the NFT in the same transaction.
3. The customer can resell it. The contract checks the price, pays the seller and moves the NFT together.
4. At the door, the owner's wallet signs a QR code that works for three minutes. Staff scan it, and the ticket is used up.
5. After the event, the contract pays out. If the event is cancelled, every owner can collect a refund.

## 2. How it is built

```mermaid
flowchart LR
  P[Phones and browsers] --> W[Website: React]
  P --> M[MetaMask]
  W --> S[Server: Node.js]
  S --> D[(Database: SQLite or PostgreSQL)]
  S --> B[Polygon]
  M --> B
  B --- T[ChainPassTickets]
  B --- U[ChainPassCredit]
  B --- A[PlatformWallet]
```

| Contract | Job |
| --- | --- |
| `ChainPassTickets` | Events, NFT tickets, escrow, resale, refunds and payout |
| `MockUSDT` | Test money that anyone can create |
| `PlatformWallet` | Receives ChainPass's money and passes it to the wallet the admin chose |

On the blockchain: ownership, payments, prices, limits, refunds. In the database: accounts, descriptions, posters, resale listings, gate staff, check-ins and the admin's history. Check-ins are kept off the blockchain so that scanning is instant and free.

## 3. Run it on your computer

You need:

- [Node.js](https://nodejs.org) 24 or newer. Hardhat prints a warning about new versions, which you can ignore
- [Git](https://git-scm.com)
- Chrome with the [MetaMask](https://metamask.io/download/) extension

No blockchain account, test ETH or paid service is needed for this part.

### Get the code

```sh
git clone https://github.com/mr-ahmiee/chainpass-Web3-project.git
cd chainpass-Web3-project
npm install
npm install --prefix frontend
```

### Start it

Use four terminals in the project folder, in this order. Leave 1, 3 and 4 running.

```sh
# Terminal 1: a private blockchain
npx hardhat node
```

```sh
# Terminal 2: the contracts, then the admin password
npm run deploy:local
npm run admin:password
```

```sh
# Terminal 3: the server
npm run server
```

```sh
# Terminal 4: the website
npm start --prefix frontend
```

Then fill it with ten sample events, in terminal 2:

```sh
npm run seed
```

Open http://localhost:3000.

### Connect MetaMask

1. Terminal 1 printed 20 test accounts with their keys. In MetaMask, import the key of **Account #0**. It already owns sample tickets. Import Account #3 as well, to try a resale.
2. On the website, press **Connect wallet**. It adds the local network to MetaMask.
3. Open the wallet menu at the top right and choose **Get 1,000 test mUSDT**.

These keys are public and the same for everyone. Never send real money to them.

After you restart terminal 1, everything on the local blockchain is gone. Run `npm run deploy:local`, restart terminal 3, and run `npm run seed` again.

## 4. Use it

### Organizer

1. `/organizer` > create an account > **Request event**.
2. Fill in the event. Under **Ticket artwork**, upload a clear photo of the performer or paste a link to one. A small AI model in your browser cuts out the person, and ChainPass places them on the theme you choose. This is free.
3. Set prices, quantities and resale limits. Add VIP and Platinum if you like.
4. Choose how you are paid: directly by ChainPass, which needs no wallet, or to your own wallet.
5. **Send for approval**.
6. After approval, open the event on `/organizer`. Under **Gate staff**, add each person, press **Copy code** and send it to them. **Delete** stops a person's access at once.

### Admin

1. `/admin` > sign in.
2. Check the request and its artwork > **Approve**. If the organizer gave a wallet address, confirm it first.
3. After the event: **Mark completed**, wait for the report period, then **Settle and pay out**.
4. For an organizer without a wallet: **Send to my wallet** on the admin page, pay the organizer, then write it down under **Pay the organizer**.

### Customer

1. Open an event, choose a type and quantity, and press **Buy**. MetaMask asks for a signature and one transaction.
2. **My tickets** shows each NFT with its own serial number and artwork.
3. **Resell** creates a listing with a signature. It costs nothing. The buyer pays the network fee.
4. When check-in opens, open the ticket and press **Create entry QR**.

### Gate staff

`/gate` > enter the code > **Coming in** > **Scan ticket**. When a guest steps out and wants to return, choose **Going out** and scan the exit QR from their ticket page.

| Screen | Meaning |
| --- | --- |
| VALID | Let them in |
| WENT OUT | The exit is saved. This ticket can come back in once |
| ALREADY USED | This ticket is already inside. Do not let them in |
| INVALID | Wrong event, expired code, or not the current owner. Ask for a new code |
| CANNOT VERIFY | No connection. The ticket was not checked. Try again |

Resale closes when check-in opens, so a used ticket can never be sold. When the event ends, its tickets stop working and leave My tickets.

## 5. Put your own copy online

This uses free plans and test money. You need a [GitHub](https://github.com), [Vercel](https://vercel.com) and Google account. Stop at any step and continue later.

**1. Make two wallets.** Their keys go into the file `.env`, which Git ignores. Only the addresses are printed.

```sh
npm run wallets:create
```

**2. Get test ETH.** Send 0.05 Sepolia ETH to the *Deployer* address from [Google's faucet](https://cloud.google.com/application/web3/faucet/ethereum/sepolia). Never pay for test ETH.

**3. Choose the admin password.**

```sh
npm run admin:password
```

**4. Put the contracts on Sepolia.** The addresses are saved in `frontend/src/contracts/deployments.json`.

```sh
npm run deploy:sepolia
```

**5. Create the Vercel project.** Choose a new project and the current folder.

```sh
npx vercel login
npx vercel link
```

**6. Add a database.** On vercel.com, open the project > **Storage** > create a **Neon** database on the free plan and connect it. This sets `DATABASE_URL`.

**7. Add the settings.** In the project's **Settings > Environment Variables**, add `CHAIN_ID` = `11155111`, `REACT_APP_CHAIN_ID` = `11155111` and `NODEJS_HELPERS` = `0`. Then send the private ones from `.env`, which are not printed:

```sh
npm run hosting:push
```

**8. Publish.**

```sh
npx vercel --prod
```

**9. Connect the NFTs to the site.** Write the address you got into `.env` as `PUBLIC_URL=https://...`, then:

```sh
npx hardhat run scripts/set-public-url.js --network sepolia
npm run hosting:push
npx vercel --prod
```

**10. Check it, and add the sample events.**

```sh
npm run check:online
npm run seed:online
```

On Vercel's free plan, a commit is only published if its author is the owner of the Vercel account. If a deployment is blocked, set `git config user.email` to that account's email and commit again.

### On a phone

1. Open the site in Chrome or Safari and press **Connect wallet**, then **Connect with MetaMask**.
2. The MetaMask app opens. Approve the request. It lists Ethereum Mainnet next to Polygon because MetaMask always adds it; ChainPass uses only Polygon.
3. Go back to the browser. The page is connected. For each payment, MetaMask opens again and you return the same way.

MetaMask waits one minute for an answer to a payment. **Open the site inside MetaMask** is the second way: it opens the whole site inside the MetaMask app.

A new wallet needs a little test ETH for network fees:

```sh
npm run fund -- 0xWalletAddress
```

## 6. Money and wallets

| Item | Amount |
| --- | --- |
| Platform fee on a ticket | 2% |
| Platform fee on a resale | 1% |
| Organizer's royalty on a resale | Set by the organizer |
| Largest fee the contract allows | 10% |

The ticket price and the network fee are separate. The price is in test USDT and goes into escrow. The network fee is in test ETH, depends on how busy the network is, and is the same for a cheap and an expensive ticket. ChainPass suggests a low fee to MetaMask, and you can change it there.

| Wallet | Held by | Can |
| --- | --- | --- |
| Deployer | You, in `.env` | Everything in the contracts. Never put it online |
| Operator | The server | Create, cancel, complete and settle events, and change the admin wallet |
| Admin wallet | The admin, for example in MetaMask | Only receives money. Change it on the admin page with your password |

No wallet can take money out of escrow. The contract pays only the organizer's fixed address, the platform fee and ticket owners.

## 7. All commands

| Command | What it does |
| --- | --- |
| `npx hardhat node` | Private blockchain |
| `npm run deploy:local` | Contracts on the private blockchain |
| `npm run server` | Server on port 4000 |
| `npm start --prefix frontend` | Website on port 3000 |
| `npm run seed` | Sample events on your computer |
| `npm run admin:password` | Set or change the admin's email and password |
| `npm test` | Contract tests |
| `npm run test:server` | Server tests |
| `npm run test:server:postgres` | The same tests on PostgreSQL |
| `npm run test:browser` | Whole product in Chrome. Needs [ffmpeg](https://ffmpeg.org) |
| `npm run test:browser:hosted` | The same on a stand-in for Vercel |
| `npm run gas` | Network fee measurements |
| `npm run wallets:create` | Deployer and operator wallets |
| `npm run deploy:sepolia` | Contracts on Sepolia |
| `npm run hosting:push` | Private settings to Vercel |
| `npx vercel --prod` | Publish the website and server |
| `npm run check:online` | Check the online site, read-only |
| `npm run seed:online` | Sample events on Sepolia |
| `npm run fund -- 0x...` | A little test ETH for a wallet |
| `npm run verify:sepolia` | Publishes the contract source code through Sourcify |
| `npm run deploy:mainnet` | Polygon mainnet, costs real POL: [guide](MAINNET.md) |

## 8. Settings

Copy `.env.example` to `.env`, or let the commands above create it. Never share or commit `.env`.

| Name | Needed for | Secret |
| --- | --- | --- |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD_HASH` | Admin page. Written by `npm run admin:password` | Keep private |
| `DEPLOYER_PRIVATE_KEY` | Deploying. Never put it on Vercel | Yes |
| `OPERATOR_PRIVATE_KEY` | Admin actions online | Yes |
| `DATABASE_URL` | Online only | Yes |
| `PUBLIC_URL` | NFT names and pictures online | No |
| `PINATA_JWT` | Optional: pictures on IPFS | Yes |
| `SEPOLIA_RPC_URL` | Optional: your own Alchemy or Infura address | Yes |
| `ONLINE_CHAIN_ID` | The online website's blockchain: 11155111 Sepolia, 137 Polygon | No |
| `MAINNET_DEPLOYER_PRIVATE_KEY`, `MAINNET_OPERATOR_PRIVATE_KEY` | Polygon wallets with real POL | Yes |
| `PLATFORM_FEE_BPS`, `RESALE_FEE_BPS` | Fees at deployment. 200 is 2% | No |

## 9. Folders

| Folder | Contents |
| --- | --- |
| `contracts/` | Solidity contracts. `Event.sol` and `EventReader.sol` are the earlier version, kept with their tests |
| `server/` | Server: accounts, check-in, artwork, metadata |
| `api/` | Starts the same server on Vercel |
| `frontend/` | Website |
| `scripts/` | The commands above |
| `test/`, `e2e/` | Contract tests, and tests in a real browser |
| `docs/` | More detail on each part |

## 10. When something goes wrong

| Problem | Do |
| --- | --- |
| `Could not read package.json` | You are in the wrong folder. Go into the project folder first |
| "Contracts are not deployed" | Run `npm run deploy:local` while terminal 1 is running |
| Events have no names or pictures | The server is not running, or was started before the last deployment. Restart it |
| "Admin sign-in is not set up" | `npm run admin:password`, then restart the server |
| MetaMask shows a nonce error after a restart | MetaMask > settings > clear activity data for that account |
| "Not enough test ETH" | Local: use one of the printed accounts. Sepolia: `npm run fund -- 0x...` or a faucet |
| "MetaMask is still waiting for an answer" | Open MetaMask and answer the request. If nothing is there, close the app completely, also from the recent apps, open it and connect again |
| The phone does not return to the browser by itself | Switch back to the browser yourself. The page updates |
| The NFT is not visible in MetaMask | Import it by hand: [guide](METAMASK_DISPLAY_GUIDE.md) |
| The camera does not open | Phones allow it only on https. **Use a photo instead** always works |
| Forgotten admin password | Set a new one with `npm run admin:password`. Online, also run `npm run hosting:push` and publish again |
| Vercel blocks a deployment because of the commit author | See the note at the end of part 5 |

## 11. Limits

- Test network only. The contracts have had no independent security audit. Do not use real money.
- ChainPass decides whether an event took place. Customers and organizers trust it for that.
- Check-ins are recorded by the server, not on the blockchain.
- The sample events, performers and sponsors are examples. None of them is connected to ChainPass.

More: [known limitations](KNOWN_LIMITATIONS.md), [admin security](ADMIN_SECURITY.md), [payment design](PAYMENT_ARCHITECTURE.md), [check-in design](QR_VERIFICATION_DESIGN.md), [artwork](FREE_NFT_ARTWORK_GENERATOR.md), [hosting](HOSTING.md), [test results](TEST_RESULTS.md).
