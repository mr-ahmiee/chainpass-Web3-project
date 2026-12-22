import { ethers } from "ethers";
import EventAbi from "../contracts/Event.json";
import EventCreatorAbi from "../contracts/EventCreator.json";
import EventReaderAbi from "../contracts/EventReader.json";
import { ADDRESSES, CHAIN, CHAIN_ID } from "../config";

export const STAGE = { PREP: 0, ACTIVE: 1, CHECKIN: 2, CANCELLED: 3, CLOSED: 4 };
export const TICKET = { VALID: 0, USED: 1, FOR_SALE: 2 };

const PAGE_SIZE = 50;

// Reads use a public endpoint, so events are visible without a wallet
export const readProvider = new ethers.providers.StaticJsonRpcProvider(CHAIN.rpcUrl, {
  chainId: CHAIN_ID,
  name: CHAIN.name,
});

export const factoryContract = (signer) =>
  new ethers.Contract(ADDRESSES.eventCreator, EventCreatorAbi.abi, signer || readProvider);
export const eventContract = (address, signer) => new ethers.Contract(address, EventAbi.abi, signer || readProvider);
const readerContract = () => new ethers.Contract(ADDRESSES.eventReader, EventReaderAbi.abi, readProvider);

export const sameAddress = (a, b) => Boolean(a && b) && a.toLowerCase() === b.toLowerCase();
export const isZero = (address) => sameAddress(address, ethers.constants.AddressZero);
export const shortAddress = (a) => (a ? `${a.slice(0, 6)}…${a.slice(-4)}` : "");

export function formatEth(value) {
  return `${ethers.utils.formatEther(value).replace(/\.0$/, "")} ETH`;
}

export function formatDate(seconds, options = { dateStyle: "medium", timeStyle: "short" }) {
  return seconds ? new Date(seconds * 1000).toLocaleString(undefined, options) : "Date not announced";
}

async function loadPages(loadPage) {
  const items = [];
  for (;;) {
    const page = await loadPage(items.length, PAGE_SIZE);
    items.push(...page);
    if (page.length < PAGE_SIZE) return items;
  }
}

function toEvent(info) {
  return {
    address: info.eventAddress,
    organizer: info.organizer,
    name: info.name,
    symbol: info.symbol,
    description: info.details.description,
    venue: info.details.venue,
    imageURI: info.details.imageURI,
    date: info.details.eventDate.toNumber(),
    stage: info.stage,
    price: info.price,
    supply: info.numTickets.toNumber(),
    left: info.numTicketsLeft.toNumber(),
    sold: info.numTickets.sub(info.numTicketsLeft).toNumber(),
    used: info.numTicketsUsed.toNumber(),
    checkedIn: info.numCheckedIn.toNumber(),
    canBeResold: info.canBeResold,
    royaltyPercent: info.royaltyPercent.toNumber(),
    platformFeeBps: info.platformFeeBps.toNumber(),
    minResalePrice: info.minResalePrice,
    maxResalePrice: info.maxResalePrice,
    resaleCount: info.resaleCount.toNumber(),
    resaleVolume: info.resaleVolume,
    resaleRoyalties: info.resaleRoyalties,
    createdAtBlock: info.createdAtBlock.toNumber(),
  };
}

export async function loadEvents(account) {
  const reader = readerContract();
  const infos = await loadPages((offset, limit) => reader.getEvents(ADDRESSES.eventCreator, offset, limit));
  const events = infos.map(toEvent);
  if (!account || !events.length) return events;

  const positions = await reader.getAccount(events.map((e) => e.address), account);
  return events.map((event, i) => ({
    ...event,
    mine: {
      tickets: positions[i].ticketCount.toNumber(),
      balance: positions[i].balance,
      isScanner: positions[i].isScanner,
      refundClaimed: positions[i].refundClaimed,
    },
  }));
}

export async function loadTickets(eventAddress) {
  const reader = readerContract();
  const tickets = await loadPages((offset, limit) => reader.getTickets(eventAddress, offset, limit));
  return tickets.map((t) => ({
    id: t.ticketID.toNumber(),
    event: eventAddress,
    holder: t.holder,
    status: t.status,
    resalePrice: t.resalePrice,
    registeredBuyer: isZero(t.registeredBuyer) ? null : t.registeredBuyer,
    approvedBuyer: isZero(t.approvedBuyer) ? null : t.approvedBuyer,
    scanner: isZero(t.scanner) ? null : t.scanner,
    usedAt: t.usedAt.toNumber(),
  }));
}

export async function loadScanners(eventAddress) {
  const list = await readerContract().getScanners(eventAddress);
  return [...new Set(list)].filter((account) => !isZero(account));
}

export async function loadResales(eventAddress) {
  const reader = readerContract();
  const resales = await loadPages((offset, limit) => reader.getResales(eventAddress, offset, limit));
  return resales
    .map((r) => ({
      ticketId: r.ticketID.toNumber(),
      seller: r.seller,
      buyer: r.buyer,
      price: r.price,
      time: r.time.toNumber(),
    }))
    .reverse();
}

// What this account can withdraw from an event right now
export function withdrawable(event, account) {
  if (!event.mine) return ethers.constants.Zero;
  const isOrganizer = sameAddress(event.organizer, account);
  const cancelled = event.stage === STAGE.CANCELLED;
  if (isOrganizer && !cancelled && event.stage !== STAGE.CLOSED) return ethers.constants.Zero;
  const refund = cancelled && !event.mine.refundClaimed ? event.price.mul(event.mine.tickets) : ethers.constants.Zero;
  return event.mine.balance.add(refund);
}

// The contract's own reason for refusing, or null if this was not clearly a contract refusal.
// ethers also reports lost connections as reverts ("missing revert data"), so only text that
// came from the contract counts. The gate scanner relies on null meaning "could not check".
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

export function errorMessage(error) {
  if (isUserRejection(error)) return "You declined the request in your wallet.";
  const reason = revertReason(error);
  if (reason) return reason.startsWith("AccessControl") ? "This wallet is not allowed to do that." : reason;
  if (/insufficient funds/i.test(error?.message || "")) {
    return "This wallet does not have enough test ETH for the price and network fee.";
  }
  if (error?.code === "NETWORK_ERROR" || error?.code === "SERVER_ERROR" || error?.code === "TIMEOUT") {
    return `Could not reach ${CHAIN.name}. Check your connection and try again.`;
  }
  return (error?.reason || error?.message || "Something went wrong.").slice(0, 160);
}
