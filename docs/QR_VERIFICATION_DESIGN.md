# QR verification design

Scanning a ticket sends no blockchain transaction. Ownership comes from the blockchain. Whether a ticket was already used comes from the ChainPass server.

## Steps

1. When check-in opens, the owner chooses **Create entry QR**. The website takes the time from the server.
2. The owner's wallet signs an EIP-712 message: event, ticket, random number and expiry, tied to the chain and contract. The code expires after 3 minutes and is shown for 2.5.
3. Gate staff scan it. The scanner sends the code to the server with a random scan reference.
4. The server checks, in order:
   1. The staff member is signed in, active and assigned to this event.
   2. The code is well formed, and for this chain, contract and event.
   3. The ticket was not used before.
   4. The code has not expired, and does not claim more than 5 minutes.
   5. On the blockchain: the event is active, check-in is open, and the ticket's **current owner** made the signature.
5. The server inserts one row, with the ticket number as primary key. Only one insert can succeed, even with several gates or server processes. VALID is sent after the row is saved.

## Results

| Result | When |
| --- | --- |
| VALID | All checks passed and the entry was saved now |
| ALREADY USED | This ticket has an entry, with its time |
| INVALID | Expired, forged, other event, not the current owner, cancelled event, or check-in not open |
| CANNOT VERIFY | The scanner cannot reach the server, or the server cannot read the blockchain |

A failed connection never shows VALID. If the reply to a successful scan is lost, **Try again** sends the same scan reference, so staff see VALID for that guest. A different scan of that ticket shows ALREADY USED.

## Attacks

| Attack | Defence |
| --- | --- |
| Old screenshot | Expires in 3 minutes |
| Fresh screenshot sent to a friend | Only one of them can enter: whoever is scanned first |
| Seller keeps a QR after resale | Resale closes before check-in opens, and the owner is read again at each scan |
| Edited ticket number | The signature no longer matches |
| Code from another event, network or contract | Refused |
| Two gates scan at the same moment | The database accepts one. Tested with 40 scans through two server instances sharing one database |
| Staff member scans for another event | Their access code covers one event |
| Someone guesses a staff code | 16 random characters, stored as a hash, with a limit on attempts |

## Staff permissions

The admin creates a code for each person and event. It is shown once and can be revoked at once. Staff can only scan and see their event's recent entries. They cannot create events, see the admin page or move money.

## Audit record

Every scan is saved with staff member, time, event, ticket, result and reason. Admin actions such as sign-in, payout confirmation and staff changes are saved separately.

## What this design trusts

- **Check-in status is off-chain.** The blockchain does not know who entered. The ChainPass database is the only record, so it needs backups. Someone who controls the server could change it.
- **The server's RPC endpoint** must report the current owner correctly. A node more than 10 minutes behind is treated as unreachable.
- **Smart contract wallets** cannot make an entry QR yet, because the server accepts only signatures from ordinary wallets such as MetaMask accounts.

## Optional: anchoring the record

After an event, the platform could publish one Merkle root of all entries on-chain, for one transaction per event. Later changes to the record would then be detectable. It would not prove the entries were correct when written. Not built.
