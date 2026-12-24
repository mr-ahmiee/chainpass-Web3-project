# NFT picture storage

| Mode | When | Where pictures live | `image` in the metadata |
| --- | --- | --- | --- |
| Server | No `PINATA_JWT` | On your computer: `server/data/art`. Online: drawn when needed and kept by Vercel's network | The picture itself, as `data:image/jpeg;base64,…` |
| IPFS | `PINATA_JWT` is set | Public IPFS through Pinata, plus a copy on the server | `ipfs://<CID>` |

**Tested:** server mode, and IPFS mode against a stand-in provider. **Not tested:** a real Pinata account. That needs a team member to create one.

## Turn on IPFS

1. Create an account at https://pinata.cloud and check that its free plan covers your needs.
2. Create an API key that can only upload files, and copy its JWT.
3. Put it in `.env` in the `nft-ticketing` folder: `PINATA_JWT=...`. Online, add it to Vercel's environment variables and deploy again. Never put it in a `REACT_APP_` variable, a screenshot or Git.
4. On your computer, restart the server. It prints which mode is active, never the key.
5. Open `<PUBLIC_URL>/api/tickets/<ID>` for a sold ticket. `image` should start with `ipfs://`.
6. Check the picture at `https://ipfs.io/ipfs/<CID>`. The first load can be slow.

A picture is uploaded the first time its metadata is requested, once per ticket, and its address is remembered. The server tries three times. If that fails, the metadata carries the picture itself and the upload is tried again after a minute. A refused key is not retried within a request.

## Public address

Wallets on other computers cannot open `localhost`. For Sepolia, `PUBLIC_URL` must be the server's public https address.

- If you know the address already, set it in `.env` before `npm run deploy:sepolia`. The deploy script stores it in the contract, and warns if it is missing.
- To set or change it later, use the deployer wallet:

```sh
npx hardhat run scripts/set-public-url.js --network sepolia
```

## What depends on the server

The metadata text always comes from the ChainPass server, even in IPFS mode. If the server is gone, wallets may lose names and pictures, but owners keep their tickets. Putting an IPFS address in the contract at each purchase would remove this dependency but cost every buyer more gas.

After sales end, all metadata could be uploaded as one IPFS folder and `setBaseURI` pointed at it. That is not built, and it would need one folder for every event, because the contract has a single address.

## Backups

Everything that cannot be drawn again, including posters, is in the database. Back up `server/data` on your computer, or the PostgreSQL database online.
