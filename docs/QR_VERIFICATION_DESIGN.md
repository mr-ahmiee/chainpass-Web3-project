# QR verification design

Scanning a ticket sends no blockchain transaction. Ownership comes from the blockchain. Whether a ticket was already used comes from the ChainPass server.

## Steps

1. When check-in opens, the owner chooses **Create entry QR**. The website takes the time from the server.
2. The owner's wallet signs an EIP-712 message: event, ticket, random number and expiry, tied to the chain and contract. The code expires after 3 minutes and is shown for 2.5.
3. Gate staff scan it. The scanner sends the code to the server with a random scan reference.
4. The server checks, in order:
   1. The staff member is signed in, active and assigned to this event.
   2. The code is well formed, and for this chain, contract and event.
   3. The ticket is not already inside, and this code was not scanned before.
   4. The code has not expired, and does not claim more than 5 minutes.
   5. On the blockchain: the event is active, check-in is open, the event has not ended, and the ticket's **current owner** made the signature.
5. The server inserts one row, with the ticket number as primary key. Only one insert can succeed, even with several gates or server processes. VALID is sent after the row is saved.

## Stepping out and coming back

A guest who only goes out for a moment must be able to return, but a ticket must never let in two people.

1. Inside, the guest opens the ticket and chooses **Create exit QR**.
2. Staff choose **Going out** and scan it while the guest walks out. The screen shows WENT OUT, and the ticket now counts as outside.
3. To return, the guest creates a new entry QR. Staff scan it under **Coming in**. The screen shows VALID, and the ticket counts as inside again.

A ticket goes out and in by turns, so between any two entries there is always an exit. While the guest is inside, a friend with the same ticket gets ALREADY USED. Every code works for one scan, so a photo of the exit code opens nothing. Exits and returns are numbered rows with a unique key: when two gates scan at once, one wins.

What it cannot do: it does not know faces. After an exit scan the owner could let someone else use that one place. Staff must also scan the exit only when the person really leaves. A guest who left without an exit scan gets ALREADY USED, and the organizer decides.

## After the event

At the end time in the contract, every ticket stops working: the gate answers INVALID, the website shows no QR, and the ticket leaves My tickets and the collection. An owner can still find it while problem reports are open. The picture and details that wallets read say **Event ended**. The NFT itself stays in the owner's wallet. The contract only burns tickets that are refunded, and nobody can take an NFT out of someone else's wallet.

## Results

| Result | When |
| --- | --- |
| VALID | All checks passed and the entry, or the return, was saved now |
| WENT OUT | The exit was saved now |
| ALREADY USED | This ticket is inside, with the time it went in |
| INVALID | Expired, forged, scanned before, other event, not the current owner, cancelled or ended event, or check-in not open |
| CANNOT VERIFY | The scanner cannot reach the server, or the server cannot read the blockchain |

A failed connection never shows VALID. If the reply to a successful scan is lost, **Try again** sends the same scan reference, so staff see VALID for that guest. A different scan of that ticket shows ALREADY USED.

## Attacks

| Attack | Defence |
| --- | --- |
| Old screenshot | Expires in 3 minutes |
| Fresh screenshot sent to a friend | Only one of them can enter: whoever is scanned first |
| Photo of someone's exit code | Each code works for one scan |
| Owner and friend both try to return after one exit | The database accepts one. Tested with 20 scans through two servers |
| Seller keeps a QR after resale | Resale closes before check-in opens, and the owner is read again at each scan |
| Edited ticket number | The signature no longer matches |
| Code from another event, network or contract | Refused |
| Two gates scan at the same moment | The database accepts one. Tested with 40 scans through two server instances sharing one database |
| Staff member scans for another event | Their access code covers one event |
| Someone guesses a staff code | 16 random characters, stored as a hash, with a limit on attempts |

## Staff permissions

The organizer adds each person on the event's page, copies the code and sends it. The code is shown once. **Delete** ends the code and every open scanner of that person at once. Other organizers cannot see or change it, and the admin can only see the names. Staff can only scan and see their event's recent entries. They cannot create events, see the admin page or move money.

## Audit record

Every scan is saved with staff member, time, event, ticket, result and reason. Admin actions such as sign-in, payout confirmation and staff changes are saved separately.

## What this design trusts

- **Check-in status is off-chain.** The blockchain does not know who entered. The ChainPass database is the only record, so it needs backups. Someone who controls the server could change it.
- **The server's RPC endpoint** must report the current owner correctly. A node more than 10 minutes behind is treated as unreachable.
- **Smart contract wallets** cannot make an entry QR yet, because the server accepts only signatures from ordinary wallets such as MetaMask accounts.

## Optional: anchoring the record

After an event, the platform could publish one Merkle root of all entries on-chain, for one transaction per event. Later changes to the record would then be detectable. It would not prove the entries were correct when written. Not built.
