# Three-phone demo

All phones open the same website address. What each person sees depends on how they sign in.

| Phone | Page | Signs in with | MetaMask |
| --- | --- | --- | --- |
| 1. Customer | Events, My tickets, Resale | Wallet | **Needed** |
| 2. Admin | `/admin` | Admin email and password | Not needed |
| 3. Organizer | `/organizer` | Username and password | Not needed |
| Gate, on the admin's phone or a laptop | `/gate` | Staff code from the admin | Not needed |

The second customer can be a second account in the MetaMask app on phone 1, or a fourth phone.

## MetaMask on a phone

Open the site in Chrome and press **Connect wallet**, then **Connect with MetaMask**. The MetaMask app opens only for the approval; then go back to Chrome. If that does not work on a phone, use **Open the site inside MetaMask**, which opens the page inside the MetaMask app.

To act as the second customer, change the account in MetaMask, then choose **Use another account** in ChainPass's wallet menu.

## What updates by itself

Nobody has to reload a page.

| Action | Shows up on |
| --- | --- |
| Organizer sends an event | Admin's phone |
| Admin approves it | Customer's and organizer's phones |
| Customer buys | Organizer's sales, chart and remaining tickets; admin's totals and live list |
| Ticket is resold | The first owner loses it, the new owner gets it, resale history grows |
| Guest is scanned | Organizer's and admin's check-in counts |

In the local test with three phone-sized browsers, each step took between 1 and 7 seconds. On Sepolia, add the time for a block, usually about 12 seconds.

![A ticket on a phone](../images/ticket-phone.jpg)

## Before you start

- Run `npm run check:online`.
- All phones charged, online, and screen lock set to long.
- Customer accounts have test ETH. The customer gets test USDT on the site during the demo.
- The admin's phone is signed in. The session lasts 8 hours.
- The camera is allowed for the gate page. **Use a photo instead** is the backup.

**Not tested yet:** real phones and the real MetaMask app. Connecting from the browser was tested with a stand-in for the app. Do a full rehearsal before the presentation.
