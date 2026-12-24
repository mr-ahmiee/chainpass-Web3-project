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
    ? {
        chainId: Number(chainId), contract, eventId: Number(eventId), ticketId: Number(ticketId), nonce, expiry: Number(expiry), signature,
        // Names this code by what was signed. The same signature can be written in more than one way.
        key: `${ticketId}:${BigInt(nonce)}:${expiry}`,
      }
    : null;
}

/**
 * QR check-in. Reads the blockchain without a transaction, then redeems once in the database.
 * A guest who steps out is scanned at the exit, which lets the ticket in once more. So a ticket never has two people inside.
 * Results: valid (let in now), exit (marked as outside now), used, invalid, unknown (could not check, never let in on this).
 */
function createGate({ db, chain, config }) {
  const invalid = (reason, code) => ({ result: "invalid", reason, ticketId: code?.ticketId });
  const redemption = (ticketId) => db.get("SELECT * FROM redemptions WHERE ticket_id = ?", ticketId);
  const lastMove = (ticketId) => db.get("SELECT * FROM movements WHERE ticket_id = ? ORDER BY step DESC LIMIT 1", ticketId);
  const isExit = (move) => Boolean(move) && move.step % 2 === 1;
  const used = (entry, move) => ({ result: "used", ticketId: entry.ticket_id, owner: entry.owner, at: move ? move.at : entry.at });
  const moved = (entry, move) => ({ result: isExit(move) ? "exit" : "valid", ticketId: entry.ticket_id, owner: entry.owner, at: move.at, ...(isExit(move) ? {} : { back: true }) });
  /** Saves an exit or a return. Null if another gate changed this ticket first. */
  async function saveMove(entry, step, code, scanId, staff) {
    const move = { step, at: seconds() };
    const changes = await db.run("INSERT INTO movements (ticket_id, step, event_id, staff_id, code, scan_id, at) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING",
      entry.ticket_id, step, entry.event_id, staff.id, code.key, scanId, move.at);
    return changes === 1 ? moved(entry, move) : null;
  }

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

  async function redeem(text, scanId, staff, leaving) {
    const { problem, code, signer } = readCode(text, staff.event_id);
    if (problem) return problem;

    const entry = await redemption(code.ticketId);
    const move = entry && (await lastMove(code.ticketId));
    if (entry) {
      // The same scan sent again because the first reply was lost. It is the same guest, not a second entry.
      const same = (row, key) => row.scan_id === scanId && row.staff_id === staff.id && key === code.key;
      if (!leaving && same(entry, entry.signature)) return { ...used(entry), result: "valid", repeated: true };
      if (move && isExit(move) === leaving && same(move, move.code)) return { ...moved(entry, move), repeated: true };
    }
    if (leaving && !entry) return invalid("This ticket was not checked in, so there is no exit to save.", code);
    if (leaving && isExit(move)) return invalid("This ticket is already marked as outside.", code);
    if (!leaving && entry && !isExit(move)) return used(entry, move);

    if (code.expiry < seconds()) return invalid("This QR code has expired. Ask the guest for a new one.", code);
    if (code.expiry > seconds() + MAX_LIFETIME) return invalid("This QR code is not valid.", code);
    if (entry && (entry.signature === code.key || (await db.get("SELECT 1 AS yes FROM movements WHERE code = ?", code.key)))) return invalid("This QR code was already scanned. Ask the guest for a new one.", code);
    if (leaving) {
      // Nobody is let in here, and a used ticket cannot change hands, so this works without the blockchain
      if (signer !== entry.owner) return invalid("This QR code was not made by the ticket's owner.", code);
      return (await saveMove(entry, (move?.step || 0) + 1, code, scanId, staff)) || invalid("This ticket was just scanned at another gate.", code);
    }

    const [event, owner, now] = await Promise.all([chain.event(code.eventId), chain.ownerOf(code.ticketId), chain.now()]);
    if (event.state === STATE.CANCELLED) return invalid("This event was cancelled.", code);
    if (event.state !== STATE.ACTIVE) return invalid("This event is not open for check-in.", code);
    // Resale closes on-chain at the same moment, so a used ticket can never be sold on
    if (now < event.checkInAt) return invalid("Check-in has not opened yet.", code);
    if (now >= event.endsAt) return invalid("This event has ended, so its tickets no longer work.", code);
    if (!owner) return invalid("This ticket does not exist.", code);
    if (owner !== signer) return invalid("This QR code was not made by the ticket's current owner.", code);

    if (entry) return (await saveMove(entry, move.step + 1, code, scanId, staff)) || used(entry, await lastMove(code.ticketId));
    const at = seconds();
    const changes = await db.run(
      "INSERT INTO redemptions VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT (ticket_id) DO NOTHING",
      code.ticketId, code.eventId, staff.id, owner, scanId, code.key, at);
    return changes === 1 ? { result: "valid", ticketId: code.ticketId, owner, at } : used(await redemption(code.ticketId));
  }

  return {
    async scan(text, scanId, staff, leaving = false) {
      let outcome;
      try {
        outcome = await redeem(text, scanId, staff, leaving);
      } catch (error) {
        if (!(error instanceof ChainUnavailable)) throw error;
        outcome = { result: "unknown", reason: "The blockchain could not be reached, so this ticket was not checked.", ticketId: parseEntryCode(text)?.ticketId };
      }
      const { repeated, ...answer } = outcome;
      if (!repeated) {
        await db.run("INSERT INTO scans (event_id, staff_id, ticket_id, result, reason, at) VALUES (?, ?, ?, ?, ?, ?)",
          staff.event_id, staff.id, answer.ticketId ?? null, answer.result, answer.reason ?? (answer.back ? "Came back in" : null), seconds());
      }
      return answer;
    },

    /** Tells the holder of a signed code where that ticket is now. The signature keeps attendance private. */
    async status(text) {
      const { code, signer } = readCode(text);
      const entry = code && (await redemption(code.ticketId));
      if (!entry || entry.owner !== signer) return { checkedInAt: null };
      const move = await lastMove(code.ticketId);
      const scanned = entry.signature === code.key || Boolean(await db.get("SELECT 1 AS yes FROM movements WHERE code = ?", code.key));
      return { checkedInAt: entry.at, outside: isExit(move), changedAt: move ? move.at : entry.at, scanned };
    },
  };
}

module.exports = { createGate, parseEntryCode };
