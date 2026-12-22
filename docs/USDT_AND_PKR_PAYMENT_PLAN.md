# USDT and PKR payment plan

## Now: mock USDT on test networks

- `MockUSDT` ("Mock USDT", mUSDT) has 6 decimals and supports EIP-2612 permits. It has no value. Its constructor refuses any chain except Hardhat (31337) and Sepolia (11155111).
- Anyone can mint up to 1,000 mUSDT at a time, from the wallet menu.
- Prices are stored as whole numbers of 0.000001 USDT.

## PKR estimate

- USDT is always the price. PKR is shown beside it as an estimate, and a rate change never changes the price.
- The server reads CoinGecko's USDT/PKR rate. If that fails, it uses the daily US dollar rate from ExchangeRate-API, which assumes 1 USDT is about 1 US dollar.
- The website shows the rate, its source and its time. An old rate gets a warning: over 2 hours for CoinGecko, over 26 hours for ExchangeRate-API. With no rate, the PKR amount is hidden.
- Both sources are free and need no key. Check their terms and attribution rules before production.

## Real USDT: what we checked

Read from each network on 22 December 2026. **Confirm every address on Tether's own website before production.**

| Network | Token contract | Decimals | Permit |
| --- | --- | --- | --- |
| Ethereum | `0xdAC17F958D2ee523a2206206994597C13D831ec7` | 6 | No |
| BNB Smart Chain | `0x55d398326f99059fF775485246999027B3197955` | **18** | No |
| Arbitrum | `0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9` (USD₮0) | 6 | Yes |
| Polygon | `0xc2132D05D31c914a87C6611C10748AEb04B58e8F` (USDT0) | 6 | Appears to |

- The BNB token is a Binance-Peg token. Confirm who issues and redeems it.
- USDT on Ethereum can switch on a transfer fee. It is off today. The contract rejects a payment that arrives short, so sales would stop rather than lose money.
- The website and server assume 6 decimals. Using BNB would need a change and new tests.
- Without permit, the website asks the customer to set a spending limit once, then uses one transaction while it lasts.

No production network is chosen. That needs team approval, along with wallet support, gateway support and new gas measurements. Tron and Solana would need different contracts and are out of scope.

## Later: paying in PKR through a gateway

Not built. EasyPaisa, JazzCash and cards are not connected.

### Before any code

1. Get a merchant account and written API approval from the provider.
2. Get legal advice on Pakistani payment, consumer protection, tax and virtual asset rules, including the positions of the State Bank of Pakistan and the national virtual assets regulator.
3. Decide who holds the PKR, who converts it, who refunds it and who handles disputes.
4. Get the team's explicit approval.

### Flow

1. The customer connects a wallet, which will receive the ticket. They need no USDT and no coins for gas.
2. The server creates an order: event, wallet, PKR amount, rate used, expiry. The browser never sets the amount.
3. The customer pays on the provider's page.
4. The provider sends the server a signed webhook. The server verifies the signature, then confirms the amount, currency, order and status with the provider.
5. Only then does a ChainPass relayer mint the ticket. **The platform pays this gas.**

### Rules

- Never issue a ticket because the browser says payment succeeded.
- Process each payment reference once. A repeated webhook must not mint a second ticket.
- Keep merchant secrets and the relayer key on the server, in a key manager. Never put them in the website, a `REACT_APP_` variable or Git.
- Reserve tickets for a short time during payment, and release them if it fails.
- Refund PKR through the provider. A PKR ticket must not claim USDT unless ChainPass deposited USDT for it.
- Reconcile with the provider daily.

### Contract change needed

The contract mints only to a buyer who pays USDT. The simplest safe extension is for the platform to pay USDT into escrow for the customer and mint to their wallet. Every ticket then stays backed by escrow and the refund rules do not change. The platform would need a USDT float and would carry the exchange risk.

### Costs to budget

Provider fees and settlement delay, refund fees, PKR to USDT conversion, exchange-rate movement, minting gas, fraud and chargebacks, and compliance. Get current figures from the provider.
