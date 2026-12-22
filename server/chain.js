const { ethers } = require("ethers");

const STATE = { DRAFT: 0, ACTIVE: 1, COMPLETED: 2, CANCELLED: 3, DISPUTED: 4, SETTLED: 5 };
const TICKETS_PER_EVENT = 1000000;
const PAGE = 50;
const LOG_CHUNK = 5000;
// A node this far behind may show an old owner or event state
const MAX_BLOCK_AGE = 600;

/** The blockchain could not be read. Never treat this as an answer about a ticket. */
class ChainUnavailable extends Error {}

const LISTING_TYPES = { Listing: ["ticketId", "price", "nonce", "expiry"].map((name) => ({ name, type: "uint256" })) };
const ENTRY_TYPES = { TicketEntry: ["eventId", "ticketId", "nonce", "expiry"].map((name) => ({ name, type: "uint256" })) };

function createChain(config) {
  const provider = new ethers.providers.StaticJsonRpcProvider({ url: config.rpcUrl, timeout: 8000 }, config.chainId);
  const contract = new ethers.Contract(config.contract, config.abi, provider);
  const domain = { name: "ChainPass", version: "2", chainId: config.chainId, verifyingContract: config.contract };

  // Only a decoded reason from the contract is a real refusal. ethers also reports lost connections as reverts.
  const read = async (action) => {
    try {
      return await action();
    } catch (error) {
      if (error.errorName === "Error" && error.errorArgs) throw Object.assign(new Error(error.errorArgs[0]), { refusal: true });
      throw new ChainUnavailable(error.message);
    }
  };

  const tiers = new Map();
  let cache = { at: 0, promise: null };

  const chain = {
    provider,
    contract,

    /** Current blockchain time. Throws if the node is behind. */
    async now() {
      const { timestamp } = await read(() => provider.getBlock("latest"));
      const clock = Math.floor(Date.now() / 1000);
      // A quiet local chain mines no blocks, so its last block may be old
      if (config.isLocal) return Math.max(timestamp, clock);
      if (clock - timestamp > MAX_BLOCK_AGE) throw new ChainUnavailable("The blockchain node is behind");
      return timestamp;
    },

    event: (eventId) => read(() => contract.getEvent(eventId)),

    /** Every event, cached for a moment because each page needs it. A caller that knows of more events gets a fresh list. */
    async events(atLeast = 0) {
      const age = Date.now() - cache.at;
      const known = cache.promise ? (await cache.promise).length : 0;
      if (!cache.promise || age > 3000 || (known < atLeast && age > 300)) {
        const promise = read(async () => {
          const all = [];
          for (;;) {
            const page = await contract.getEvents(all.length, PAGE);
            all.push(...page);
            if (page.length < PAGE) return all.map((event, i) => ({ ...event, id: i + 1 }));
          }
        });
        cache = { at: Date.now(), promise };
        promise.catch(() => (cache = { at: 0, promise: null }));
      }
      return cache.promise;
    },

    /** Current owner, or null if the ticket does not exist or was refunded */
    ownerOf: (ticketId) =>
      read(() => contract.ownerOf(ticketId)).catch((error) => {
        if (error.refusal) return null;
        throw error;
      }),

    /** 0 General, 1 VIP, 2 Platinum. Fixed at purchase, so it is read once. */
    async tierOf(ticketId) {
      if (!tiers.has(ticketId)) tiers.set(ticketId, (await read(() => contract.tierOf(ticketId))).toNumber());
      return tiers.get(ticketId);
    },

    /** Resale limits for one ticket. They grow with the price of its type, rounded down like in the contract. */
    async resaleLimits(event, ticketId) {
      const tier = await chain.tierOf(ticketId);
      const price = tier === 0 ? event.price : await read(() => contract.tierPrice(Math.floor(ticketId / TICKETS_PER_EVENT), tier));
      return [event.minResalePrice, event.maxResalePrice].map((limit) => limit.mul(price).div(event.price));
    },

    listingNonce: (ticketId) => read(() => contract.listingNonce(ticketId)),

    tickets: (eventId) =>
      read(async () => {
        const all = [];
        for (;;) {
          const page = await contract.getTickets(eventId, all.length, PAGE);
          all.push(...page);
          if (page.length < PAGE) return all;
        }
      }),

    roles: (address) =>
      read(async () => {
        const [manager, settler] = await Promise.all([contract.EVENT_MANAGER_ROLE(), contract.SETTLER_ROLE()]);
        const [isManager, isSettler, isAdmin] = await Promise.all(
          [manager, settler, ethers.constants.HashZero].map((role) => contract.hasRole(role, address)));
        return { isManager, isSettler, isAdmin };
      }),

    /** Completed resales since the last call, for the history shown to organizers */
    async resalesFrom(block) {
      const latest = await read(() => provider.getBlockNumber());
      const logs = [];
      for (let from = block; from <= latest; from += LOG_CHUNK) {
        logs.push(...(await read(() => contract.queryFilter(contract.filters.TicketResold(), from, Math.min(from + LOG_CHUNK - 1, latest)))));
      }
      return { logs, next: latest + 1 };
    },

    listingSigner: (listing, signature) => recover(() => ethers.utils.verifyTypedData(domain, LISTING_TYPES, listing, signature)),
    entrySigner: (entry, signature) => recover(() => ethers.utils.verifyTypedData(domain, ENTRY_TYPES, entry, signature)),
    messageSigner: (message, signature) => recover(() => ethers.utils.verifyMessage(message, signature)),
  };
  return chain;
}

function recover(action) {
  try {
    return action();
  } catch (_) {
    return null;
  }
}

module.exports = { createChain, ChainUnavailable, STATE, TICKETS_PER_EVENT };
