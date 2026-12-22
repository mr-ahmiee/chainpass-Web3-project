# NFT artwork and metadata

## Why wallets showed blank NFTs

Checked on the local blockchain on 22 December 2026, before the fix.

| Cause | Evidence |
| --- | --- |
| `tokenURI` was empty for every ticket | It returned `""` for ticket 1000001 and for the ticket on the older contract. The deploy script set the address only when `PUBLIC_URL` was given. |
| The event image was not an image | The banner field held a link to an Instagram post, which is a web page |
| No ticket pictures existed | Metadata reused the event's banner link, so all tickets of an event looked the same |
| MetaMask does not look for NFTs on this network | See the [MetaMask guide](METAMASK_DISPLAY_GUIDE.md) |

The contract itself was a valid ERC-721 with the metadata extension.

## Where to read more

- [Free artwork generator](FREE_NFT_ARTWORK_GENERATOR.md): how tickets are drawn and why each one differs
- [NFT metadata](NFT_METADATA_GUIDE.md): what wallets read
- [Storage setup](NFT_STORAGE_SETUP.md): server or IPFS

## Ticket types

- An event has General tickets, and optionally VIP, then Platinum. Each has its own price and supply.
- General has a silver line. VIP has a gold double border. Platinum has an iridescent double border and a sheen.
- Resale limits are set for General. For other types they grow with the price: if VIP costs 2.5 times General, its limits are 2.5 times higher. The contract enforces this.
- Refunds return the price of that ticket's type plus held resale fees.

![Collection page with DEMO events](images/demo-collection.jpg)
