# Put the demo online

> Kept for reference. The [complete guide](../COMPLETE_GUIDE.md) replaces it.

Do this once, a day or more before the presentation. Everything here uses test money only. Run commands in the `nft-ticketing` folder on the laptop that has the project.

**Status:** steps 1 to 8 were done on 22 and 23 December 2026. The site is https://chainpass-tickets.vercel.app, and the addresses are in [SEPOLIA_DEPLOYMENT.md](../SEPOLIA_DEPLOYMENT.md). Step 9 is still to be done. Use the other steps to set it up again.

## 1. Create the wallets

```sh
npm run wallets:create
```

It prints two addresses and saves both keys in `.env`. Never share that file.

## 2. Get test ETH

Send at least 0.05 Sepolia test ETH to the **Deployer** address from a faucet. [Google Cloud's faucet](https://cloud.google.com/application/web3/faucet/ethereum/sepolia) needs a Google account. If it refuses, the [pk910 faucet](https://sepolia-faucet.pk910.de/) lets your computer earn test ETH. Never pay for test ETH.

Deploying uses about 0.01 test ETH.

## 3. Choose the admin password

```sh
npm run admin:password
```

## 4. Deploy the contracts

```sh
npm run deploy:sepolia
```

This also gives the server's wallet some test ETH. It ends with a warning about `PUBLIC_URL`; step 8 fixes that.

## 5. Create the Vercel project

Create a free account at https://vercel.com, then:

```sh
npx vercel login
npx vercel link
```

Accept a new project and the current folder.

## 6. Add the database and settings

1. On vercel.com, open the project > **Storage** > create a **Neon** Postgres database on the free plan and connect it to the project for all environments. This adds `DATABASE_URL` by itself.
2. Add `CHAIN_ID=11155111`, `REACT_APP_CHAIN_ID=11155111` and `NODEJS_HELPERS=0` in **Settings > Environment Variables**.
3. Send the private settings from `.env` to the project. Nothing is printed:

```sh
npm run hosting:push
```

## 7. Deploy the website

```sh
npx vercel
```

This makes a preview. Open its address while signed in to Vercel and look around. Then:

```sh
npx vercel --prod
```

The address it prints, such as `https://chainpass-tickets.vercel.app`, is the one for all phones. Preview addresses ask visitors to sign in to Vercel, so do not use them on the phones.

## 8. Connect the NFTs to the website

Put the address in `.env` as `PUBLIC_URL=https://...`, then:

```sh
npx hardhat run scripts/set-public-url.js --network sepolia
npm run check:online
```

Fix anything marked FAIL before you continue.

## 9. Prepare the phones

1. Install MetaMask on the customer's phone. Create a **new** wallet for the demo with two accounts: Customer and Second customer.
2. Give both accounts test ETH for network fees:

```sh
npm run fund -- 0xCustomer 0xSecondCustomer
```

3. Optional: send three DEMO events for approval, so the site is not empty:

```sh
npm run seed:online
```

4. Go through the [demo script](../presentation/LIVE_PRESENTATION_SCRIPT.md) once from start to end on the real phones.

## Changing something later

- On the free plan, Vercel only accepts commits whose author is the owner of the Vercel account. This project's Git is set up that way on the team laptop.
- Website or server code: `npx vercel --prod`.
- A setting in Vercel: change it, then deploy again. Old deployments keep old settings.
- Contract: deploy it again, make a new database, then repeat steps 6 to 8. One database belongs to one contract.
