const { ethers } = require("ethers");

const STATE = { DRAFT: 0, ACTIVE: 1, COMPLETED: 2, CANCELLED: 3, DISPUTED: 4, SETTLED: 5 };
const TICKETS_PER_EVENT = 1000000;
const PAGE = 50;
const LOG_CHUNK = 5000;
// After a long pause, history is caught up over several visits instead of one slow request
const LOG_CHUNKS = 8;
// A node this far behind may show an old owner or event state
const MAX_BLOCK_AGE = 600;

/** The blockchain could not be read. Never treat this as an answer about a ticket. */
class ChainUnavailable extends Error {}

const LISTING_TYPES = { Listing: ["ticketId", "price", "nonce", "expiry"].map((name) => ({ name, type: "uint256" })) };
const ENTRY_TYPES = { TicketEntry: ["eventId", "ticketId", "nonce", "expiry"].map((name) => ({ name, type: "uint256" })) };

function createChain(config) {
  const provider = new ethers.providers.StaticJsonRpcProvider({ url: config.rpcUrl, timeout: 8000 }, config.chainId);
  const contract = new ethers.Contract(config.contract, config.abi, provider);
  const platform = config.platform && new ethers.Contract(config.platform, config.platformAbi, provider);
  const token = new ethers.Contract(config.token, ["function balanceOf(address) view returns (uint256)"], provider);
  const history = config.historyUrl && new ethers.providers.StaticJsonRpcProvider({ url: config.historyUrl, timeout: 8000 }, config.chainId);
  const domain = { name: "ChainPass", version: "2", chainId: config.chainId, verifyingContract: config.contract };

  // Only a decoded reason from the contract is a real refusal. ethers also reports lost connections as reverts.
  const read = async (action) => {
    try {
      return await action();
    } catch (error) {
      if (error.code === "INSUFFICIENT_FUNDS") throw Object.assign(new Error("The server wallet has nothing left for the network fee."), { refusal: true });
      if (error.errorName === "Error" && error.errorArgs) throw Object.assign(new Error(error.errorArgs[0]), { refusal: true });
      throw new ChainUnavailable(error.message);
    }
  };

  const operator = config.operatorKey ? new ethers.Wallet(config.operatorKey, provider) : null;
  const tiers = new Map();
  let wallet = { at: 0, promise: null };
  let cache = { at: 0, promise: null };

  // The library's own guess is a tip of 1.5 gwei, far more than these networks need
  const fees = async () => {
    const { baseFeePerGas } = await provider.getBlock("latest");
    const maxPriorityFeePerGas = ethers.utils.parseUnits(config.tipGwei, 9);
    return { maxPriorityFeePerGas, maxFeePerGas: baseFeePerGas.mul(2).add(maxPriorityFeePerGas) };
  };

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

    /** Purchases and resales from a block on, with the time each happened. caughtUp is false when there is more to read. */
    async tradesFrom(block) {
      const latest = await read(() => provider.getBlockNumber());
      const topics = [["TicketPurchased", "TicketResold"].map((name) => contract.interface.getEventTopic(name))];
      const logs = [];
      let from = block;
      for (let i = 0; i < LOG_CHUNKS && from <= latest; i++) {
        const filter = { address: config.contract, topics, fromBlock: from, toBlock: Math.min(from + LOG_CHUNK - 1, latest) };
        logs.push(...(await read(() => provider.getLogs(filter).catch((error) => {
          if (!history) throw error;
          return history.getLogs(filter);
        }))));
        from = filter.toBlock + 1;
      }
      const times = new Map();
      await Promise.all([...new Set(logs.map((l) => l.blockNumber))].map(async (n) => times.set(n, (await read(() => provider.getBlock(n))).timestamp)));
      // Public endpoints share work between nodes, and one may miss the newest logs. The last blocks are read again.
      return { trades: logs.map((l) => ({ ...contract.interface.parseLog(l), txHash: l.transactionHash, logIndex: l.logIndex, block: l.blockNumber, at: times.get(l.blockNumber) })), next: Math.max(block, Math.min(from, latest + 1 - config.logOverlap)), caughtUp: from > latest };
    },

    // --- The platform's own wallet, used for the admin's actions

    /** Its address, balance and rights, read again after 15 seconds */
    async operator() {
      if (!operator) return null;
      if (!wallet.promise || Date.now() - wallet.at > 15000) {
        const promise = Promise.all([read(() => operator.getBalance()), chain.roles(operator.address)])
          .then(([balance, roles]) => ({ address: operator.address, balance: ethers.utils.formatEther(balance), ...roles }));
        wallet = { at: Date.now(), promise };
        promise.catch(() => { wallet = { at: 0, promise: null }; });
      }
      return wallet.promise;
    },
    /** The platform's receiving contract: the wallet it passes money on to, and what is waiting there */
    async platformWallet() {
      if (!platform) return null;
      const [wallet, balance] = await read(() => Promise.all([platform.wallet(), token.balanceOf(platform.address)]));
      const received = await read(() => token.balanceOf(wallet));
      return { address: platform.address, wallet, balance: balance.toString(), walletBalance: received.toString() };
    },
    /** Sends a transaction and returns its hash without waiting for it to be mined */
    async act(name, args, target = contract) {
      if (!operator) throw Object.assign(new Error("The platform wallet is not set up on this server."), { refusal: true });
      const signed = target.connect(operator);
      // Asks the contract first, so a refusal costs nothing and comes with its reason
      await read(() => signed.callStatic[name](...args)).catch((error) => { throw Object.assign(error, { unsent: true }); });
      return (await read(async () => signed[name](...args, await fees()))).hash;
    },
    actOnPlatform: (name, args) => {
      if (!platform) throw Object.assign(new Error("The platform wallet contract is not deployed yet."), { refusal: true });
      return chain.act(name, args, platform);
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
