# NFT metadata

Every ticket is an ERC-721 NFT. `tokenURI(1000003)` returns `<PUBLIC_URL>/api/tickets/1000003`, and that address returns the name, picture and details.

A real answer from the local server:

```json
{
  "name": "HAVI Live Concert - Platinum Ticket #00003",
  "description": "Official ChainPass digital ticket for HAVI Live Concert, City Auditorium, Wah Cantt. The picture is a collectible. Entry needs the live QR code from ChainPass.",
  "image": "data:image/jpeg;base64,/9j/4AAQSkZJ…",
  "external_url": "http://localhost:4000/tickets/1000003",
  "attributes": [
    {"trait_type": "Event", "value": "HAVI Live Concert"},
    {"trait_type": "Artist", "value": "HAVI"},
    {"trait_type": "Venue", "value": "City Auditorium"},
    {"trait_type": "City", "value": "Wah Cantt"},
    {"trait_type": "Ticket Type", "value": "Platinum"},
    {"trait_type": "Ticket Number", "value": "00003"},
    {"trait_type": "Serial", "value": "CP-CYBD-3PSC"},
    {"trait_type": "Theme", "value": "Pulse"},
    {"trait_type": "Status", "value": "Valid"},
    {"display_type": "date", "trait_type": "Event Date", "value": 1799159400}
  ]
}
```

`image` holds the picture itself, 500 pixels wide and shortened above. MetaMask drops picture links it does not trust, and a picture inside the answer needs no link. The full size stays at `<PUBLIC_URL>/api/tickets/<ID>/image.jpg`. With IPFS set up, `image` is an `ipfs://` address. See [storage setup](NFT_STORAGE_SETUP.md).

- **Serial** is explained in the [artwork generator](FREE_NFT_ARTWORK_GENERATOR.md).
- Ticket numbers count up within each event, across all types. The token ID is unique across ChainPass.
- **Status** follows the event: Valid, Event cancelled or Event ended. It does not say whether a ticket was used at the gate, because that would publish who attended. Wallets may keep showing an old status.
- A refunded ticket no longer exists, so it has no metadata.


## Rules

- Everything comes from the description whose hash the admin approved on the blockchain, and from the contract itself. The server refuses to describe a ticket that does not match.
- Resale changes the owner, not the metadata. Name, serial, number and picture stay the same.
- The owner is not in the metadata. Ask the contract with `ownerOf`.
- Nothing in it opens the gate. Entry needs a code signed by the current owner's wallet. See [QR verification design](QR_VERIFICATION_DESIGN.md).

## Check it yourself

1. Open the ticket on ChainPass and copy the contract and token ID.
2. On Sepolia Etherscan, open the contract > **Read Contract** > `tokenURI` and enter the token ID.
3. Open the address it returns, then paste the `image` value into the address bar.

For wallets, see the [MetaMask guide](METAMASK_DISPLAY_GUIDE.md). For picture storage, see [storage setup](NFT_STORAGE_SETUP.md).
