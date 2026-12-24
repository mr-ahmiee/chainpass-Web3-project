# Showing tickets in MetaMask

**Tested on 24 December 2026** with the MetaMask app on an Android phone, on Polygon: importing ticket 1000001 by hand works, and the name and description appear. The picture did not appear. The website's request log shows why: MetaMask read the ticket's details but never asked for the picture. Its [source code](https://github.com/MetaMask/core/blob/main/packages/assets-controllers/src/NftController.ts) removes picture links that its link check refuses. Since then the picture is sent inside the details, without a link. **That fix has not been confirmed on a phone yet.** ChainPass always shows the ticket itself, whatever MetaMask does.

## What to expect

| Network | Found automatically | Import by hand |
| --- | --- | --- |
| Hardhat Local | No | Possible, only on the computer running the server. The picture may still not appear, because its address is `localhost`. |
| Polygon | No | Yes |
| Sepolia | No | Yes. The server must have a public https address first. |

MetaMask's documentation limits automatic NFT detection to certain main networks. Its [developer page](https://docs.metamask.io/wallet/how-to/display/tokens/) names Ethereum Mainnet and its [support page](https://support.metamask.com/manage-crypto/nfts/nft-tokens-in-your-metamask-wallet/) lists a few more. Neither includes Polygon or Sepolia.

## Import a ticket

**From ChainPass:** My tickets > open the ticket > **Add to wallet**. MetaMask calls this feature experimental and offers it only in the browser extension.

**By hand:**

1. In MetaMask, switch to the account that owns the ticket.
2. Open **NFTs** on the home screen, choose **Import NFT** and pick the network shown on the ticket page.
3. Copy the contract address and token ID from **See it in MetaMask** on the ticket page. The token ID is the long number, such as 1000001, not the ticket number.

## If the picture is blank

1. **Tickets bought before this version** stay blank. They belong to an older contract with no metadata. Remove them from MetaMask and buy a new test ticket.
2. Open `<PUBLIC_URL>/api/tickets/<token ID>` in a browser. If that fails, the server is off or its address is wrong.
3. Paste the `image` value from that answer into the address bar. For `ipfs://CID`, use `https://ipfs.io/ipfs/CID`.
4. In MetaMask's security and privacy settings, check that showing NFT media is on, and that an IPFS gateway is on if you use IPFS. Setting names change between versions.
5. MetaMask keeps the first answer it received. Open the NFT, press the three dots, choose **Remove NFT**, and import it again. This only changes MetaMask's list. Never press **Send**.

## Test to do with a real wallet

Import a ticket on Polygon again after the fix. Write down the MetaMask version and whether the picture appeared.
