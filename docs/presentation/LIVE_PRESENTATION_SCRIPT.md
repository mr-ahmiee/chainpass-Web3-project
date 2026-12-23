# Live presentation script

About 20 minutes. Setup is in [DEMO_SETUP.md](../COMPLETE_GUIDE.md).

**Order matters:** resale closes when check-in opens, so that a used ticket can never be sold. Show the resale first and the QR code after it.

## Event times

When you create the event, set these times from now:

| Field | Time |
| --- | --- |
| Check-in opens | 12 minutes from now |
| Starts | 13 minutes from now |
| Ends | 20 minutes from now |

## Part 1: Create and approve

| # | Phone | Do | Say |
| --- | --- | --- | --- |
| 1 | Organizer | Sign in > **Request event**. Title "HAVI Live", artist, venue, city, times. | "The organizer needs no crypto wallet." |
| 2 | Organizer | Upload the artist photo. Show the cut-out and the three previews. | "The cut-out AI is free and runs in this browser." |
| 3 | Organizer | General 10 mUSDT, 12 tickets. Resale 5 to 20. Payout: "ChainPass pays me directly". **Send for approval**. | "The resale limits will be enforced by the contract." |
| 4 | Admin | The request appears. **Approve**, with the shortest time for problem reports. | "The password opens this page. The server's wallet has the blockchain permission." |
| 5 | Admin | Audit history > **View transaction**. | "This event now exists on Sepolia." |

## Part 2: Buy

| # | Phone | Do | Say |
| --- | --- | --- | --- |
| 6 | Customer | The event appears. Open it. Show the bar with the remaining tickets. | "This number comes from the contract." |
| 7 | Customer | Connect MetaMask. Wallet menu > **Get 1,000 test mUSDT**. | "Test money with no value." |
| 8 | Customer | Choose 10 tickets > **Buy**. One signature, then one transaction. | "Ten NFTs in one transaction." |
| 9 | Customer | The tickets appear. **See it on Etherscan**. | "The transaction shows ten NFTs created for this wallet." |
| 10 | Organizer | Sales, chart and remaining tickets have changed. | "Nobody reloaded a page." |
| 11 | Customer | The bar is red. Open two tickets and compare serial, colours and seal. | "Same artist, but each NFT is different." |

## Part 3: Resell

| # | Phone | Do | Say |
| --- | --- | --- | --- |
| 12 | Customer | Open ticket #1 > **Resell** > try 50. It is refused. Enter 15. | "Listing is a signature, so it has no network fee." |
| 13 | Second customer | Switch account. Get test mUSDT. **Resale** > **Buy for 15 mUSDT**. | "Payment and ticket change hands together." |
| 14 | Second customer | Open the ticket. Show **Ownership history** and both transactions. | "The serial is unchanged. Only the owner changed." |
| 15 | Customer | Switch back. Open the same ticket: it belongs to another wallet. | "The first owner can no longer make its QR code." |

## Part 4: Enter

Start when check-in has opened.

| # | Phone | Do | Say |
| --- | --- | --- | --- |
| 16 | Admin | Open the event > **Add staff** > copy the code. | |
| 17 | Gate | `/gate` > enter the code > **Scan ticket**. | "Staff have no wallet and can only scan this event." |
| 18 | Second customer | Ticket #1 > **Create entry QR** > sign. | "It works for three minutes and is not in the NFT picture." |
| 19 | Gate | Scan: **VALID**. | "It read the owner from the blockchain, with no transaction." |
| 20 | Gate | Scan again: **ALREADY USED**. | "A copy or screenshot does not work twice." |
| 21 | Gate | Turn off the internet and scan another ticket: **CANNOT VERIFY**. | "It never says valid when it cannot check." |

## Part 5: Settle, if there is time

After the event ends: Admin > **Mark completed**. Ten minutes later: **Settle and pay out**. Then **Send to my wallet**, and record the organizer's payment on the event page. **Change wallet** shows that the admin can move to another wallet with the password. To show refunds instead, cancel another event and collect the refund as its customer.

## If something goes wrong

| Problem | Do |
| --- | --- |
| A transaction takes long | Keep talking. Open its Etherscan link. Sepolia can be slow. |
| MetaMask shows nothing | Open the MetaMask app; the request is waiting there. |
| "MetaMask is still waiting for an answer" | Answer it in MetaMask, or close the app completely, open it and connect again. |
| "Not enough test ETH" | `npm run fund -- 0xAddress` on the laptop. |
| The camera does not start | **Use a photo instead**. |
| The NFT is not visible in MetaMask | Show it in ChainPass and on Etherscan, then import it by hand: [guide](../METAMASK_DISPLAY_GUIDE.md). |
| The site is down | Show the local version on the laptop. |

## Questions you may get

- **Why blockchain?** Anyone can check who owns a ticket, and the resale limits and refunds do not depend on trusting ChainPass's website.
- **What still needs trust?** ChainPass decides whether an event took place, and its server records who entered.
- **Is it a game?** No. See [WEB3_GAMING_GAP.md](WEB3_GAMING_GAP.md) and agree this with the professor before the presentation.
