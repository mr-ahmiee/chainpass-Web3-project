# Demo hosting

One address serves everything: the website, the server and the ticket pictures.

```text
Three phones and the gate
        |
        v  https
Vercel ── website files (React)
        └─ /api ── ChainPass server (api/index.js)
                     ├── Neon PostgreSQL: accounts, events, entries, audit, posters
                     ├── Sepolia: reads, and the admin's transactions
                     └── Pinata IPFS (optional): ticket pictures
MetaMask ── Sepolia: purchases, resales, refunds
```

## Is Vercel enough?

Vercel alone is not, because its servers keep no files. **Vercel plus a hosted database is enough.** A separate server on Render is not needed.

| | Vercel + Neon (chosen) | Vercel + Render + Supabase |
| --- | --- | --- |
| Services to set up | One account; the database is added inside Vercel | Three accounts, with links between them |
| After a quiet period | The database wakes up in about a second | Render's free server [stops after 15 minutes](https://render.com/docs/free) and takes a while to start |
| Unused project | The database sleeps and wakes up when used | Supabase [pauses free projects after a week](https://supabase.com/pricing) |
| Address | One, so sign-in cookies stay strict | Two, joined by a rule |

The server only works when someone asks it something, so it suits Vercel's model. It uses plain PostgreSQL, so `DATABASE_URL` can point to another provider.

Vercel's Hobby plan is for personal, non-commercial use. A class demo fits. A business does not.

## What makes it safe with several server copies

Vercel can run many copies of the server at once. Anything they share is in the database:

- One entry per ticket, by primary key
- One approval per event request
- Limits on sign-in attempts
- Sessions, staff codes and listings

Tested with two copies taking turns on one PostgreSQL database, through the full browser suite.

## Local and online

| | Your computer | Online |
| --- | --- | --- |
| Start | `npm run server` | Vercel runs `api/index.js` |
| Blockchain | Hardhat, chain 31337 | Sepolia, chain 11155111 |
| Database | A file in `server/data` | PostgreSQL |
| Drawn pictures | `server/data/art` | Drawn when needed, then kept by Vercel's network for a week |

## Settings

| Name | Where | Secret |
| --- | --- | --- |
| `DATABASE_URL` | Vercel, added by Neon | Yes |
| `OPERATOR_PRIVATE_KEY` | Vercel and `.env` | Yes |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD_HASH` | Vercel and `.env` | Keep private |
| `DEPLOYER_PRIVATE_KEY` | `.env` only, never on Vercel | Yes |
| `PINATA_JWT` | Vercel, optional | Yes |
| `CHAIN_ID`, `REACT_APP_CHAIN_ID`, `NODEJS_HELPERS` | Vercel | No |
| `PUBLIC_URL` | Vercel, optional; `.env` | No |

`REACT_APP_` values end up in the browser, so a secret must never have such a name.

## Reading Sepolia

The free endpoint forgets sales records after a few days. The server copies them into its database, and asks a second free endpoint for older ones. For a smoother demo, put a free Alchemy or Infura address in `SEPOLIA_RPC_URL`.

## If the internet setup fails on the day

The same server can run on a laptop, with a temporary public address from Cloudflare's `cloudflared` program, which is already installed on the team's Windows laptop:

1. Build the website for Sepolia. In PowerShell: `$env:REACT_APP_CHAIN_ID='11155111'; npm run build --prefix frontend`
2. In `.env`, set `CHAIN_ID=11155111` and `SECURE_COOKIES=true`, then `npm run server`.
3. In another terminal: `cloudflared tunnel --url http://localhost:4000`

It prints an https address for the phones. This plan is **not tested yet**. The laptop must stay on, and it starts with an empty database.
