# Known limitations

## Safety and trust

- No independent security audit. Test network only.
- Anyone can create an event under any name. ChainPass does not verify organizers.
- The organizer controls event stages and is trusted to run the event. They can postpone it, or end it after the start time without opening check-in. If they never end or cancel it, ticket money stays locked.
- After a cancellation, each holder gets the original ticket price. Someone who paid more on resale loses the difference.
- A live QR can be copied while it is valid. The ticket still admits only one person: whoever is checked in first.
- A holder can give up a ticket by calling the contract directly. It counts as used but never as a gate check-in.
- Wallet addresses, purchases and check-ins are public on the blockchain.
- The scanner reads from a single RPC endpoint and trusts its answers. The contract still decides every check-in.

## At the gate

- Each check-in is a transaction. Expect roughly 12 seconds or more on Sepolia, and staff need test ETH for fees.
- Offline check-in is not possible by design.
- On a phone, the wallet and website must run together, usually in the wallet app's built-in browser. Camera access there is untested; **Use a photo instead** is the backup.

## Scale

- The website reloads all events and their tickets every 15 seconds. This suits a demo, not thousands of tickets.
- The default public endpoint may limit traffic. Set `REACT_APP_RPC_URL` to a dedicated endpoint for a larger demo.
- `EventCreator` is 313 bytes below the contract size limit. New contract features will need a different deployment pattern, such as minimal proxies.
- Creating an event uses about 31 million gas on Sepolia, by estimate. This costs little test ETH but would matter on a paid network.

## Maintenance

- Create React App is no longer maintained, and `npm audit` still reports problems in older dependencies, with none critical in the website's runtime packages. The two high ones are in `ws`, which ethers 5 uses only under Node.js, not in the browser. Move to a current build tool before any production use.
- Hardhat 2.12 does not officially support Node 26.
