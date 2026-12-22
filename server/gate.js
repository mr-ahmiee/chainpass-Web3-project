const { ChainUnavailable, STATE, TICKETS_PER_EVENT } = require("./chain");
const { seconds } = require("./auth");

const PREFIX = "CHAINPASS2";
const MAX_LIFETIME = 300;

function parseEntryCode(text) {
  const [prefix, chainId, contract, eventId, ticketId, nonce, expiry, signature, ...rest] = String(text).split("|");
  const id = /^[1-9]\d{0,14}$/;
  const wellFormed =
    prefix === PREFIX && rest.length === 0 && id.test(chainId) && /^0x[0-9a-f]{40}$/i.test(contract) && id.test(eventId) &&
    id.test(ticketId) && /^0x[0-9a-f]{1,64}$/i.test(nonce) && id.test(expiry) && /^0x[0-9a-f]{130}$/i.test(signature);
  return wellFormed
    ? { chainId: Number(chainId), contract, eventId: Number(eventId), ticketId: Number(ticketId), nonce, expiry: Number(expiry), signature }
    : null;
}

/**
 * QR check-in. Reads the blockchain without a transaction, then redeems once in the database.
 * Results: valid (redeemed now), used, invalid, unknown (could not check, never let in on this).
 */
function createGate({ db, chain, config }) {
  const invalid = (reason, code) => ({ result: "invalid", reason, ticketId: code?.ticketId });
  const redemption = (ticketId) => db.get("SELECT * FROM redemptions WHERE ticket_id = ?", ticketId);
  const used = (row) => ({ result: "used", ticketId: row.ticket_id, owner: row.owner, at: row.at });

  /** Signature and event checks that need no network */
  function readCode(text, eventId) {
    const code = parseEntryCode(text);
    if (!code) return { problem: invalid("This is not a ChainPass entry QR code.") };
    if (code.chainId !== config.chainId || code.contract.toLowerCase() !== config.contract.toLowerCase())
      return { problem: invalid("This ticket is from a different network.", code) };
    if (Math.floor(code.ticketId / TICKETS_PER_EVENT) !== code.eventId) return { problem: invalid("This QR code is not valid.", code) };
    if (eventId !== undefined && code.eventId !== eventId) return { problem: invalid("This ticket is for a different event.", code) };
    const { signature, ...entry } = code;
    const signer = chain.entrySigner({ eventId: entry.eventId, ticketId: entry.ticketId, nonce: entry.nonce, expiry: entry.expiry }, signature);
    if (!signer) return { problem: invalid("This QR code is not valid.", code) };
    return { code, signer };
  }

  async function redeem(text, scanId, staff) {
    const { problem, code, signer } = readCode(text, staff.event_id);
    if (problem) return problem;

    const earlier = await redemption(code.ticketId);
    if (earlier) {
      // The same scan sent again because the first reply was lost. It is the same guest, not a second entry.
      const sameScan = earlier.scan_id === scanId && earlier.staff_id === staff.id && earlier.signature === code.signature;
      return sameScan ? { ...used(earlier), result: "valid" } : used(earlier);
    }
    if (code.expiry < seconds()) return invalid("This QR code has expired. Ask the guest for a new one.", code);
    if (code.expiry > seconds() + MAX_LIFETIME) return invalid("This QR code is not valid.", code);

    const [event, owner, now] = await Promise.all([chain.event(code.eventId), chain.ownerOf(code.ticketId), chain.now()]);
    if (event.state === STATE.CANCELLED) return invalid("This event was cancelled.", code);
    if (event.state !== STATE.ACTIVE) return invalid("This event is not open for check-in.", code);
    // Resale closes on-chain at the same moment, so a used ticket can never be sold on
    if (now < event.checkInAt) return invalid("Check-in has not opened yet.", code);
    if (!owner) return invalid("This ticket does not exist.", code);
    if (owner !== signer) return invalid("This QR code was not made by the ticket's current owner.", code);

    const at = seconds();
    const changes = await db.run(
      "INSERT INTO redemptions VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT (ticket_id) DO NOTHING",
      code.ticketId, code.eventId, staff.id, owner, scanId, code.signature, at);
    return changes === 1 ? { result: "valid", ticketId: code.ticketId, owner, at } : used(await redemption(code.ticketId));
  }

  return {
    async scan(text, scanId, staff) {
      let outcome;
      try {
        outcome = await redeem(text, scanId, staff);
      } catch (error) {
        if (!(error instanceof ChainUnavailable)) throw error;
        outcome = { result: "unknown", reason: "The blockchain could not be reached, so this ticket was not checked.", ticketId: parseEntryCode(text)?.ticketId };
      }
      await db.run("INSERT INTO scans (event_id, staff_id, ticket_id, result, reason, at) VALUES (?, ?, ?, ?, ?, ?)",
        staff.event_id, staff.id, outcome.ticketId ?? null, outcome.result, outcome.reason ?? null, seconds());
      return outcome;
    },

    /** Tells the holder of a signed code whether that ticket was checked in. The signature keeps attendance private. */
    async status(text) {
      const { code, signer } = readCode(text);
      const row = code && (await redemption(code.ticketId));
      return { checkedInAt: row && row.owner === signer ? row.at : null };
    },
  };
}

module.exports = { createGate, parseEntryCode };
