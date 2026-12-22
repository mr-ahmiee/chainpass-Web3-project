# Showing tickets in MetaMask

**Display in real MetaMask has not been tested yet**, on any network. ChainPass always shows the ticket itself, whatever MetaMask does.

## What to expect

| Network | Found automatically | Import by hand |
| --- | --- | --- |
| Hardhat Local | No | Possible, only on the computer running the server. The picture may still not appear, because its address is `localhost`. |
| Sepolia | No | Yes. The server must have a public https address first. |

MetaMask's documentation limits automatic NFT detection to certain main networks. Its [developer page](https://docs.metamask.io/wallet/how-to/display/tokens/) names Ethereum Mainnet and its [support page](https://support.metamask.com/manage-crypto/nfts/nft-tokens-in-your-metamask-wallet/) lists a few more. Neither includes Sepolia.

## Import a ticket

**From ChainPass:** My tickets > open the ticket > **Add to wallet**. MetaMask calls this feature experimental and offers it only in the browser extension.

**By hand:**

1. In MetaMask, switch to the network shown on the ticket page and to the account that owns the ticket.
2. Open the NFTs tab and choose **Import NFT**.
3. Copy the contract address and token ID from **See it in MetaMask** on the ticket page. The token ID is the long number, such as 1000001, not the ticket number.

## If the picture is blank

1. **Tickets bought before this version** stay blank. They belong to an older contract with no metadata. Remove them from MetaMask and buy a new test ticket.
2. Open `<PUBLIC_URL>/api/tickets/<token ID>` in a browser. If that fails, the server is off or its address is wrong.
3. Open the `image` address from that answer. For `ipfs://CID`, use `https://ipfs.io/ipfs/CID`.
4. In MetaMask's security and privacy settings, check that showing NFT media is on, and that an IPFS gateway is on if you use IPFS. Setting names change between versions.
5. MetaMask may keep the first answer it received. Remove the NFT from its list and import it again. This does not affect the ticket.

## Test to do with a real wallet

On Sepolia, with a public server: import one General, one VIP and one Platinum ticket. Record the MetaMask version, whether each picture and name appeared, and a screenshot in the [visual test results](archive/NFT_VISUAL_TEST_RESULTS.md).
