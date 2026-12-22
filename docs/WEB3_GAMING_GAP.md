# ChainPass and a Web3 gaming requirement

**ChainPass is a Web3 application, not a game.** The project notes say that the Week 8 lab manual describes a Web3 **gaming** project. That manual is not in this repository, so its exact marking rules were not checked. **Ask the professor before the presentation.**

## What ChainPass has

| Topic | Status |
| --- | --- |
| Smart contracts on a public test network | Built and tested locally. Sepolia deployment is still to be done |
| NFTs (ERC-721) with unique artwork and metadata | Yes |
| Fungible token (ERC-20) | Only mock USDT, for payment. It is not a game or reward token |
| Marketplace with rules in the contract | Yes: resale limits, royalty and platform fee |
| Escrow, refunds and settlement | Yes |
| Wallet sign-in and signed messages | Yes |

## What a gaming project often needs, and ChainPass lacks

| Topic | Missing |
| --- | --- |
| Gameplay | Goals, rules, levels, winning or losing |
| Player assets | Items or characters whose features matter in play |
| Game economy | A token that is earned and spent, with limits on its supply |
| Player progress | Points, ranks or achievements |
| Governance | Votes by token holders |
| Randomness or on-chain game logic | None |

## Questions for the professor

1. Is an NFT ticketing application accepted in place of a game?
2. If not, would a small game layer on top of ChainPass be enough?
3. Are a reward token, player assets or governance marked separately?
4. Which network must be used, and must the contract be verified on Etherscan?

## A game layer that would fit

Only if the professor asks for it. None of this is built.

| Idea | How it would work | Covers |
| --- | --- | --- |
| Fan Quest | A checked-in ticket earns points. Points unlock levels and badge NFTs that cannot be sold | Progress, player assets |
| FAN token | A test ERC-20 token earned by attending and spent on badge upgrades, with a fixed supply | Fungible token, economy |
| Fan vote | Badge holders vote on the next event's theme | Governance |

These would be new contracts beside the current one, which is at its size limit.
