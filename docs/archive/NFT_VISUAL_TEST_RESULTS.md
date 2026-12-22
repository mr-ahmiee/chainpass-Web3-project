# NFT visual test results

> Kept for reference. The [complete guide](../COMPLETE_GUIDE.md) replaces it.

Run on 22 December 2026 on local blockchains, with real Chrome and a stand-in wallet.

| # | Required test | Result | Checked in |
| --- | --- | --- | --- |
| 1 | `tokenURI` exists for every minted ticket | Pass | Contract, server |
| 2 | Metadata is valid JSON | Pass | Server, browser |
| 3 | Image address is valid and reachable | Pass (local server) | Server, browser |
| 4 | Metadata matches the event | Pass | Server |
| 5 | Two tickets have different metadata and pictures | Pass | Server |
| 6 | Artwork matches the event | Pass | Server: a picture is stored under the hash of the approved description |
| 7 | Ticket numbers are unique | Pass | Contract, server |
| 8 | Metadata and picture are the same after resale | Pass | Contract, server |
| 9 | Owner changes after transfer | Pass | Contract, server |
| 10 | Metadata has no entry code | Pass | Server |
| 11 | Expired QR and replay are rejected | Pass | Server, browser (existing tests) |
| 12 | A failed picture is retried, then replaced by a readable ticket | Pass | Browser |

Also checked: form previews, theme change, broken and oversized posters, permission checkbox, admin review, one transaction per purchase, sold-out types, visitor view without a QR, filters, IPFS upload with failures (stand-in provider), 17 pages at three screen sizes, the in-browser cut-out, image styles, image links, and ten tickets bought together.

**Not tested:** real MetaMask, a real IPFS provider, Sepolia, marketplaces.

## Examples

Three DEMO events on the local site. They are not real concerts. Create them with `npm run seed:demo`.

| Event | Theme |
| --- | --- |
| HAVI Live Concert (DEMO) | Pulse |
| Atif Aslam Live (DEMO) | Stage lights |
| ChainPass Music Festival (DEMO) | Aurora |

![One image, many tickets](../images/artwork-examples.jpg)

![Collection](../images/collection.jpg)

![Events](../images/events.jpg)

![Event page](../images/event-page.jpg)

![Ticket on a phone, seen by a visitor](../images/ticket-phone.jpg)
