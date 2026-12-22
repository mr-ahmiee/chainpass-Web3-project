import { ethers } from "ethers";
import { CHAIN_ID, IS_LOCAL } from "../config";
import { eventContract, readProvider, revertReason, sameAddress } from "./chain";

// Entry QR codes. The holder signs {ticket, nonce, expiry} with their wallet; the
// chain ID and event contract are part of the signature. The contract checks all of
// it again when the ticket is redeemed, so this file is never the only safeguard.

export const QR_LIFETIME_SECONDS = 180;
const PREFIX = "CHAINPASS1";

const TYPES = {
  TicketEntry: [
    { name: "ticketId", type: "uint256" },
    { name: "nonce", type: "uint256" },
    { name: "expiry", type: "uint256" },
  ],
};

// Prefer blockchain time: a phone clock may be wrong. A quiet local chain has old blocks.
async function chainTime() {
  const { timestamp } = await readProvider.getBlock("latest");
  return IS_LOCAL ? Math.max(timestamp, Math.floor(Date.now() / 1000)) : timestamp;
}

export async function createEntryCode(signer, eventAddress, ticketId) {
  const now = await chainTime();
  const nonce = ethers.BigNumber.from(ethers.utils.randomBytes(8));
  const expiry = now + QR_LIFETIME_SECONDS;
  const domain = { name: "ChainPass", version: "1", chainId: CHAIN_ID, verifyingContract: eventAddress };
  const signature = await signer._signTypedData(domain, TYPES, { ticketId, nonce, expiry });
  return [PREFIX, CHAIN_ID, eventAddress, ticketId, nonce.toHexString(), expiry, signature].join("|");
}

export function parseEntryCode(text) {
  const [prefix, chainId, event, ticketId, nonce, expiry, signature, ...rest] = String(text).split("|");
  const wellFormed =
    prefix === PREFIX &&
    rest.length === 0 &&
    /^\d{1,12}$/.test(chainId) &&
    ethers.utils.isAddress(event || "") &&
    /^\d{1,12}$/.test(ticketId) &&
    /^0x[0-9a-f]{1,64}$/i.test(nonce) &&
    /^\d{1,12}$/.test(expiry) &&
    /^0x([0-9a-f]{2}){1,2000}$/i.test(signature);
  if (!wellFormed) return null;
  return { chainId: Number(chainId), event, ticketId: Number(ticketId), nonce, expiry: Number(expiry), signature };
}

const ALREADY_USED = /already used/i;

// Result kinds: ready, used, invalid, unknown. "unknown" means we could not check,
// and must never be shown as valid.
export async function checkEntryCode(text, eventAddress) {
  const code = parseEntryCode(text);
  if (!code) return { kind: "invalid", reason: "This is not a ChainPass entry QR code." };
  if (code.chainId !== CHAIN_ID) return { kind: "invalid", code, reason: "This ticket is on a different network." };
  if (!sameAddress(code.event, eventAddress)) {
    return { kind: "invalid", code, reason: "This ticket is for a different event." };
  }
  try {
    const holder = await eventContract(eventAddress).verifyEntry(code.ticketId, code.nonce, code.expiry, code.signature);
    return { kind: "ready", code, holder };
  } catch (error) {
    return failedCheck(error, code, eventAddress);
  }
}

export async function failedCheck(error, code, eventAddress) {
  const reason = revertReason(error);
  if (!reason) {
    return { kind: "unknown", code, reason: "The blockchain could not be reached, so this ticket was not checked." };
  }
  if (!ALREADY_USED.test(reason)) return { kind: "invalid", code, reason };
  try {
    const checkIn = await eventContract(eventAddress).checkIns(code.ticketId);
    return { kind: "used", code, reason, holder: checkIn.holder, usedAt: checkIn.time.toNumber() };
  } catch (_) {
    return { kind: "used", code, reason };
  }
}
