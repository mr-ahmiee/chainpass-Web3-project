# Escrow accounting and refunds

## Rules

1. A primary purchase puts the full ticket price in escrow.
2. On resale, the seller is paid at once. The royalty and platform resale fee go into escrow, recorded against that ticket.
3. When an event is settled, the platform takes its fee and the resale fees. The organizer gets everything else.
4. When an event is cancelled, each ticket's **current owner** gets the original price plus all resale fees held for that ticket.
5. Neither the platform nor the organizer earns anything from a cancelled event.

Fees round down to the smallest unit, 0.000001 USDT. The organizer receives the remainder, so nothing is left over.

## Example: Ahmed sells to Sami

Ticket price 100 USDT, resale price 120, platform fee 5%, resale fee 2%, royalty 5%. (An example. New events use 2% and 1%.)

**Ahmed buys.** Ahmed pays 100. Escrow holds 100.

**Ahmed resells to Sami.** Sami pays 120: 111.60 to Ahmed, 6.00 royalty and 2.40 resale fee to escrow. Escrow holds 108.40.

| | Event succeeds | Event is cancelled |
| --- | --- | --- |
| Organizer receives | 95.00 + 6.00 = **101.00** | **0** |
| Platform receives | 5.00 + 2.40 = **7.40** | **0** |
| Sami receives | The event | 100.00 + 8.40 = **108.40** |
| Ahmed has received | 111.60 | 111.60 |
| Total paid out | 220.00 | 220.00 |
| Total paid in | 220.00 | 220.00 |
| Left in escrow | 0 | 0 |

If the event is cancelled, Sami loses 11.60: the part of the resale premium that Ahmed already received. The contract does not hold that money, so ChainPass must never promise it. The website shows the exact refund value before a resale purchase.

If Sami had paid less than the original price, Sami's refund could be more than Sami paid. The first payment funds it, so the escrow still balances.

After several resales, the last owner gets the original price plus the fees from every resale of that ticket.

## Guarantees checked by tests

- Escrow for an event equals the refund value of all its tickets until it is settled.
- The contract's USDT balance is never less than the total escrow.
- A refund burns the ticket, so it cannot be claimed twice.
- An event cannot be settled twice, or both settled and refunded.

USDT sent to the contract by mistake cannot be recovered, because a recovery function would weaken the rule that nobody can withdraw freely.

## If a payout fails

A token issuer can block an address. A blocked payout address makes settlement fail and the money stays in escrow. A blocked ticket holder affects only their own refund.
