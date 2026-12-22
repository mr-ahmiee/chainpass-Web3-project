# Future PKR payments

Nothing here is built. ChainPass accepts test ETH only. EasyPaisa, JazzCash, cards and stablecoins are not connected.

## Before any code

1. Get a merchant account and written API approval from the payment provider.
2. Get legal advice on Pakistani payment, consumer protection, tax and virtual asset rules, including the current positions of the State Bank of Pakistan and the national virtual assets regulator.
3. Decide who holds customer money, who pays refunds and who handles disputes.
4. Get the team's explicit approval. Real payments are outside the current scope.

## Required design

1. The website asks a ChainPass server to create an order. The server sets the amount.
2. The customer pays on the provider's page.
3. The provider notifies the server with a signed webhook.
4. The server verifies the signature, then checks the amount, currency, order and status with the provider.
5. Only then does the server issue the ticket.

## Rules

- Never issue a ticket because the browser says payment succeeded.
- Process each payment reference once. Repeated webhooks must not issue a second ticket.
- Keep merchant secrets and the issuing key on the server, never in the website or a `REACT_APP_` variable.
- Reserve tickets for a short time during payment, and release them if it fails.
- Record every status change, and reconcile with the provider daily.
- Refund PKR through the provider, not through the contract.

## Contract change needed

Today only a buyer paying ETH can receive a ticket. PKR sales need a restricted issuer role, a unique payment reference per ticket, and separate accounting so that PKR tickets cannot claim ETH refunds.
