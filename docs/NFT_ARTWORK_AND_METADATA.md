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

## How it works now

1. The organizer picks one of six themes or uploads a poster, and sees General, VIP and Platinum previews.
2. The description, theme and poster hash are stored together. The hash of that text goes into the contract on approval, so the artwork cannot be swapped for a different one unnoticed.
3. A purchase mints the ticket. Its type (General, VIP or Platinum) is recorded in the contract.
4. `tokenURI(1000124)` returns `<PUBLIC_URL>/api/tickets/1000124`.
5. The server checks on the blockchain that the ticket exists, reads its type, draws the picture once, saves it and returns the metadata.

Drawing costs no gas and adds no transaction. No AI service is used or needed. An organizer can make a poster with any tool they have rights to and upload it.

## Design

- 1000 by 1000 pixel PNG, drawn from an SVG template with open-licensed fonts. A smaller copy is used in lists.
- Themes: Stage lights, Aurora, Sunrise, Mosaic, Pulse, Velvet. Each has its own shapes, colours and lettering.
- General has a silver line. VIP has a gold double border. Platinum has an iridescent double border and a sheen.
- Printed on each ticket: ChainPass, ticket type, artist, event, date and time at the venue, venue and city, ticket number, token ID.
- Themed artwork varies slightly from ticket to ticket. Tickets with a poster share the poster and differ in type, number and token ID.
- Urdu and Arabic text is supported.

![Collection page with four DEMO events](images/demo-collection.jpg)

## Metadata

A real answer from the local server:

```json
{
  "name": "Qawwali Under the Stars (DEMO) - Platinum Ticket #00003",
  "description": "Official ChainPass digital ticket for Qawwali Under the Stars (DEMO), Heritage Courtyard, Multan. The picture is a collectible. Entry needs the live QR code from ChainPass.",
  "image": "http://localhost:4000/api/tickets/3000003/image.png",
  "external_url": "http://localhost:4000/tickets/3000003",
  "attributes": [
    { "trait_type": "Event", "value": "Qawwali Under the Stars (DEMO)" },
    { "trait_type": "Artist", "value": "Noor Ensemble" },
    { "trait_type": "Venue", "value": "Heritage Courtyard" },
    { "trait_type": "City", "value": "Multan" },
    { "trait_type": "Ticket Type", "value": "Platinum" },
    { "trait_type": "Ticket Number", "value": "00003" },
    { "trait_type": "Theme", "value": "Mosaic" },
    { "trait_type": "Status", "value": "Valid" },
    { "display_type": "date", "trait_type": "Event Date", "value": 1799764200 }
  ]
}
```

With IPFS set up, `image` is an `ipfs://` address. See [storage setup](NFT_STORAGE_SETUP.md).

- Ticket numbers count up within each event, across all types. The token ID is unique across ChainPass.
- **Status** follows the event: Valid, Event cancelled or Event ended. It does not say whether a ticket was used at the gate, because that would publish who attended. Wallets may keep showing an old status.
- A refunded ticket no longer exists, so it has no metadata.

## The entry QR is separate

Neither the picture nor the metadata contains anything that opens the gate. The entry QR is signed by the owner's wallet when needed, lasts three minutes and works once. It appears beside the artwork on the ticket page. See [QR verification design](QR_VERIFICATION_DESIGN.md).

## Ticket types

- An event has General tickets, and optionally VIP, then Platinum. Each has its own price and supply.
- Resale limits are set for General. For other types they grow with the price: if VIP costs 2.5 times General, its limits are 2.5 times higher. The contract enforces this.
- Refunds return the price of that ticket's type plus held resale fees.

## Posters

- PNG or JPEG, 600 by 400 to 4096 by 4096 pixels, up to 3 MB. The website resizes larger photos and drops hidden data such as location.
- The organizer must confirm they may use the image. The admin sees every design before approving. ChainPass cannot check image rights by itself.
