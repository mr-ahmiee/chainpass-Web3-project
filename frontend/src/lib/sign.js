import { ethers } from "ethers";
import { ADDRESSES, CHAIN_ID } from "../config";
import { api } from "./api";
import { DOMAIN, eventIdOf, readProvider, tokenContract } from "./chain";

// Wallet signatures. None of these is a transaction, so none costs gas.

const uints = (...names) => names.map((name) => ({ name, type: "uint256" }));

// --- Entry QR code ----------------------------------------------------------

export const QR_LIFETIME_SECONDS = 180;

export async function createEntryCode(signer, ticketId) {
  // The gate server checks the expiry, so use its clock and not this device's
  const { time } = await api.get("/status");
  const entry = { eventId: eventIdOf(ticketId), ticketId, nonce: ethers.utils.hexlify(ethers.utils.randomBytes(8)), expiry: time + QR_LIFETIME_SECONDS };
  const signature = await signer._signTypedData(DOMAIN, { TicketEntry: uints("eventId", "ticketId", "nonce", "expiry") }, entry);
  return ["CHAINPASS2", CHAIN_ID, ADDRESSES.tickets, entry.eventId, ticketId, entry.nonce, entry.expiry, signature].join("|");
}

// --- Resale listing ---------------------------------------------------------

export async function signListing(signer, listing) {
  return signer._signTypedData(DOMAIN, { Listing: uints("ticketId", "price", "nonce", "expiry") }, listing);
}

export async function signReport(signer, ticketId, message) {
  return signer.signMessage(`ChainPass problem report\n\nTicket: ${ticketId}\nNetwork: ${CHAIN_ID}\n\n${message}`);
}

// --- Token permit (EIP-2612) ------------------------------------------------

const PERMIT_TYPES = {
  Permit: [
    { name: "owner", type: "address" },
    { name: "spender", type: "address" },
    ...uints("value", "nonce", "deadline"),
  ],
};
const PERMIT_MINUTES = 30;

// Not every USDT supports permits: the one on Ethereum does not. Returns null when unsupported.
export async function permitDomain() {
  const token = tokenContract();
  try {
    const [name, separator] = await Promise.all([token.name(), token.DOMAIN_SEPARATOR(), token.nonces(ADDRESSES.tickets)]);
    const domain = { name, version: "1", chainId: CHAIN_ID, verifyingContract: ADDRESSES.token };
    // A different domain would make a signature the token refuses
    return ethers.utils._TypedDataEncoder.hashDomain(domain) === separator ? domain : null;
  } catch (error) {
    // ethers reports a lost connection the same way, so make sure the network still answers
    await readProvider.getBlockNumber();
    if (error.code === "CALL_EXCEPTION") return null;
    throw error;
  }
}

export async function signPermit(signer, domain, value) {
  const owner = await signer.getAddress();
  const [nonce, { timestamp }] = await Promise.all([tokenContract().nonces(owner), signer.provider.getBlock("latest")]);
  const deadline = Math.max(timestamp, Math.floor(Date.now() / 1000)) + PERMIT_MINUTES * 60;
  const signature = await signer._signTypedData(domain, PERMIT_TYPES, { owner, spender: ADDRESSES.tickets, value, nonce, deadline });
  const { v, r, s } = ethers.utils.splitSignature(signature);
  return { value, deadline, v, r, s };
}
