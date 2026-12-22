# Admin security

There is one administrator. The account comes from the server's settings, and no page or route can create another.

## Two separate things

| | Website admin sign-in | Blockchain permission |
| --- | --- | --- |
| Answers | Who is using the admin page? | Which wallet may change events in the contract? |
| Held by | A person, with email and password | The server's operator wallet |
| Checked by | The ChainPass server, on every request | The smart contract, on every transaction |
| Gives access to | Requests, staff, records, and asking the server to act | Creating, cancelling, completing and settling events |

A password alone cannot change the blockchain. When the admin presses **Approve**:

1. The server checks the admin session.
2. It checks the request, and that nobody is approving it already.
3. It signs a transaction with the operator wallet and sends it.
4. The contract checks that this wallet has the right role.
5. The server records the action with its transaction hash.

## How the account is protected

| Risk | Protection |
| --- | --- |
| Someone signs up as admin | No such route exists |
| Password read from the database, code or Git | It is never stored. The settings hold a scrypt hash (32 MB, 3 passes) with a random salt |
| Guessing | 10 attempts per address in 15 minutes, counted in the database for all server copies |
| Learning whether the email is right | The same message and the same work either way |
| Stolen cookie through a script | `HttpOnly`, so scripts cannot read it, and a content security policy |
| Requests from another website | `SameSite=Strict`, and only JSON requests are accepted |
| Unencrypted connection | `Secure` cookies online |
| Forgotten session | Ends after 8 hours, on **Sign out**, or when the password changes |
| Hiding the page but not the data | Every admin route checks the session itself. The website's own check is only for convenience |

scrypt was chosen over Argon2id because it is built into every current version of Node.js and needs no extra package.

## The operator wallet

- Its key is only in the server's settings. It is not in the website, the database, Git or any answer from the server.
- It can create, cancel, complete and settle events. It **cannot** take money: the contract sends funds only to the organizer's fixed payout address, the disclosed platform fee and ticket owners.
- It cannot change fees, roles or the picture address. Only the deployer wallet can, and that key stays off the server.
- Someone who stole it could still approve fake events or cancel real ones. For real money, use separate wallets and a multisig instead of a key on a server.

## Records

The admin page lists every sign-in, failed sign-in, approval, rejection, payout check, staff change and event action, with time and transaction. The records are in the server's database, so someone with access to the database could change them. The transactions on the blockchain cannot be changed.

## Setting or changing the password

```sh
npm run admin:password
```

It asks for the email and password and saves only the hash in `.env`. Online, also update `ADMIN_PASSWORD_HASH` in Vercel and deploy again. There is no reset link: whoever controls the server's settings controls the account.

## Not included

Two-factor sign-in and email alerts are not built. No independent security audit has been done.
