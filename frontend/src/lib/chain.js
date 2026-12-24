import { ethers } from "ethers";
import TicketsAbi from "../contracts/ChainPassTickets.json";
import CreditAbi from "../contracts/ChainPassCredit.json";
import MockAbi from "../contracts/MockUSDT.json";
import { ADDRESSES, CHAIN, CHAIN_ID, GAS, TOKEN } from "../config";
import { ApiError, api } from "./api";

export const STATE = { DRAFT: 0, ACTIVE: 1, COMPLETED: 2, CANCELLED: 3, DISPUTED: 4, SETTLED: 5 };
export const TIERS = ["General", "VIP", "Platinum"];
export const CATEGORIES = ["Concert", "Qawwali", "Festival", "University", "Sports", "Comedy", "Food", "Business"];
export const TICKETS_PER_EVENT = 1000000;
export const DOMAIN = { name: "ChainPass", version: "2", chainId: CHAIN_ID, verifyingContract: ADDRESSES.tickets };

const PAGE_SIZE = 50;

// Reads use a public endpoint, so events are visible without a wallet
export const readProvider = new ethers.providers.StaticJsonRpcProvider(CHAIN.rpcUrl, { chainId: CHAIN_ID, name: CHAIN.name });

export const ticketsContract = (signer) => new ethers.Contract(ADDRESSES.tickets, TicketsAbi.abi, signer || readProvider);
const isCredit = TOKEN.contract === "ChainPassCredit";
export const tokenContract = (signer) => new ethers.Contract(ADDRESSES.token, (isCredit ? CreditAbi : MockAbi).abi, signer || readProvider);
/** Gets 1,000 of the currency for free */
export const claimTokens = (signer, account) => (isCredit ? tokenContract(signer).claim() : tokenContract(signer).mint(account, ethers.utils.parseUnits("1000", TOKEN.decimals)));

export const sameAddress = (a, b) => Boolean(a && b) && a.toLowerCase() === b.toLowerCase();
export const isZero = (address) => sameAddress(address, ethers.constants.AddressZero);
export const shortAddress = (a) => (a ? `${a.slice(0, 6)}…${a.slice(-4)}` : "");
export const eventIdOf = (ticketId) => Math.floor(ticketId / TICKETS_PER_EVENT);
export const ticketNumber = (ticketId) => ticketId % TICKETS_PER_EVENT;
export const clock = () => Math.floor(Date.now() / 1000);

export function formatDate(seconds, options = { dateStyle: "medium", timeStyle: "short" }) {
  return seconds ? new Date(seconds * 1000).toLocaleString(undefined, options) : "Date not announced";
}

export function formatDuration(seconds) {
  const [unit, size] = [["day", 86400], ["hour", 3600], ["minute", 60]].find(([, n]) => seconds >= n) || ["second", 1];
  const count = Math.round((seconds / size) * 10) / 10;
  return `${count} ${unit}${count === 1 ? "" : "s"}`;
}

export const percent = (bps) => `${bps / 100}%`;

async function loadPages(loadPage) {
  const items = [];
  for (;;) {
    const page = await loadPage(items.length, PAGE_SIZE);
    items.push(...page);
    if (page.length < PAGE_SIZE) return items;
  }
}

/** Resale limits for one ticket type. They grow with its price, rounded down like in the contract. */
export function resaleLimits(event, tier) {
  const { price } = event.tiers[tier];
  return [event.minResalePrice, event.maxResalePrice].map((limit) => limit.mul(price).div(event.price));
}

function toEvent(e, extraTiers, id, detailsText, featured) {
  // The contract stores a hash of the description, so an edited one is not shown as genuine
  const genuine = detailsText !== undefined && ethers.utils.id(detailsText) === e.detailsHash;
  const details = genuine ? JSON.parse(detailsText) : {};
  const now = clock();
  const others = extraTiers.map((t) => ({ price: t.price, supply: t.supply, sold: t.sold }));
  const general = {
    price: e.price,
    supply: e.supply - others.reduce((n, t) => n + t.supply, 0),
    // The two reads can be a block apart, so never go below zero
    sold: Math.max(0, e.sold - others.reduce((n, t) => n + t.sold, 0)),
  };
  return {
    id,
    // One entry per ticket type: General, then VIP and Platinum if the event has them
    tiers: [general, ...others].map((t, i) => ({ ...t, name: TIERS[i], left: Math.max(0, t.supply - t.sold) })),
    genuine,
    name: details.name || `Event #${id}`,
    description: details.description || "",
    venue: details.venue || "",
    city: details.city || "",
    place: [details.venue, details.city].filter(Boolean).join(", "),
    artist: details.artist || "",
    category: details.category || "",
    featured,
    // Names the artwork on the server. Empty when the description is not the approved one.
    ref: details.ref || "",
    startsAt: details.startsAt || e.endsAt,
    state: e.state,
    price: e.price,
    supply: e.supply,
    sold: e.sold,
    left: e.supply - e.sold,
    minResalePrice: e.minResalePrice,
    maxResalePrice: e.maxResalePrice,
    canBeResold: e.maxResalePrice.gt(0),
    checkInAt: e.checkInAt,
    endsAt: e.endsAt,
    completedAt: e.completedAt,
    disputeWindow: e.disputeWindow,
    payout: e.payout,
    paidByPlatform: sameAddress(e.payout, ADDRESSES.platform),
    feeBps: e.feeBps,
    resaleFeeBps: e.resaleFeeBps,
    royaltyBps: e.royaltyBps,
    ticketEscrow: e.ticketEscrow,
    royaltyEscrow: e.royaltyEscrow,
    resaleFeeEscrow: e.resaleFeeEscrow,
    escrow: e.ticketEscrow.add(e.royaltyEscrow).add(e.resaleFeeEscrow),
    resaleVolume: e.resaleVolume,
    resaleCount: e.resaleCount,
    paidToOrganizer: e.paidToOrganizer,
    paidToPlatform: e.paidToPlatform,
    refunded: e.refunded,
    // Tickets of an ended event no longer work. Cancelled ones are waiting for a refund instead.
    ended: [STATE.COMPLETED, STATE.DISPUTED, STATE.SETTLED].includes(e.state) || (e.state === STATE.ACTIVE && now >= e.endsAt),
    onSale: e.state === STATE.ACTIVE && now < e.endsAt,
    resaleOpen: e.state === STATE.ACTIVE && now < e.checkInAt && e.maxResalePrice.gt(0),
    checkInOpen: e.state === STATE.ACTIVE && now >= e.checkInAt,
  };
}

export async function loadEvents() {
  const contract = ticketsContract();
  const [events, extraTiers] = await Promise.all([
    loadPages((offset, limit) => contract.getEvents(offset, limit)),
    loadPages((offset, limit) => contract.getExtraTiers(offset, limit)),
  ]);
  // Tickets and money do not depend on the server, so events still load without it.
  // The count lets the server notice an event it has not read yet.
  const described = await api.get(`/events?count=${events.length}`).catch(() => null);
  const details = new Map((described?.events || []).map((e) => [e.id, e.details]));
  const featured = new Set(described?.featured);
  return { events: events.map((e, i) => toEvent(e, extraTiers[i] || [], i + 1, details.get(i + 1), featured.has(i + 1))), serverDown: !described };
}

export async function loadTickets(eventId) {
  const contract = ticketsContract();
  const tickets = await loadPages((offset, limit) => contract.getTickets(eventId, offset, limit));
  return tickets.map((t) => ({
    id: t.ticketId.toNumber(),
    eventId,
    tier: t.tier,
    // Null once refunded
    owner: isZero(t.owner) ? null : t.owner,
    refundValue: t.refundValue,
    listingNonce: t.listingNonce,
  }));
}

// The contract's own reason for refusing, or null if this was not clearly a contract refusal.
// ethers also reports lost connections as reverts ("missing revert data"), so only text that
// came from the contract counts.
export function revertReason(error) {
  const seen = new Set();
  const search = (value) => {
    if (!value || seen.has(value)) return null;
    if (typeof value === "string") {
      const match = value.match(/reverted with reason string '(.+?)'/) || value.match(/execution reverted: ([^"\\]+)/);
      return match ? match[1].trim() : null;
    }
    if (typeof value !== "object") return null;
    seen.add(value);
    if (value.errorName === "Error" && value.errorArgs) return value.errorArgs[0];
    for (const key of ["error", "data", "originalError", "reason", "message", "body"]) {
      const found = search(value[key]);
      if (found) return found;
    }
    return null;
  };
  return search(error);
}

export function isUserRejection(error) {
  return error?.code === 4001 || error?.code === "ACTION_REJECTED";
}

const FRIENDLY = {
  "ERC20: transfer amount exceeds balance": `This wallet does not have enough ${TOKEN.symbol}.`,
  "ERC20: insufficient allowance": "The payment was not approved. Try again.",
  "ERC721: invalid token ID": "This ticket was already refunded.",
};

export function errorMessage(error) {
  if (error instanceof ApiError) return error.message;
  if (isUserRejection(error)) return "You declined the request in your wallet.";
  // -32002: MetaMask still shows, or has lost sight of, an earlier request
  if (error?.code === -32002 || /already pending/i.test(error?.message || "")) {
    return "MetaMask is still waiting for an answer to your earlier request. Open MetaMask and answer it. If you see nothing there, close the MetaMask app completely (also from your recent apps), open it again and try once more.";
  }
  // The MetaMask app on a phone. The user may still approve after this.
  if (/transport request timed out/i.test(error?.message || "")) {
    return "MetaMask did not answer in time. If you approved a payment, check My Tickets before you try again.";
  }
  const reason = revertReason(error);
  if (reason) return reason.startsWith("AccessControl") ? "This wallet is not allowed to do that." : FRIENDLY[reason] || reason;
  if (/insufficient funds/i.test(error?.message || "")) return `This wallet does not have enough ${GAS} for the network fee.`;
  if (error?.code === "NETWORK_ERROR" || error?.code === "SERVER_ERROR" || error?.code === "TIMEOUT") {
    return `Could not reach ${CHAIN.name}. Check your connection and try again.`;
  }
  return (error?.reason || error?.message || "Something went wrong.").slice(0, 160);
}
