const crypto = require("crypto");

// No letters that look like digits
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const HALF = 1048576; // 20 bits

/**
 * The code printed on a ticket, such as CP-7K3Q-M9XD. It looks random but is worked out from the token ID, so it never changes.
 * The steps below (a Feistel network) can be reversed, which means two token IDs can never get the same code.
 * It identifies a ticket. It is not a secret and does not open the gate.
 */
function serialOf(ticketId) {
  if (!Number.isSafeInteger(ticketId) || ticketId < 0 || ticketId >= HALF * HALF) throw new RangeError("Token ID is out of range");
  let left = Math.floor(ticketId / HALF), right = ticketId % HALF;
  for (let round = 0; round < 6; round++) {
    const mix = crypto.createHash("sha256").update(`ChainPass serial ${round} ${right}`).digest().readUIntBE(0, 3) % HALF;
    [left, right] = [right, left ^ mix];
  }
  let value = left * HALF + right, text = "";
  for (let i = 0; i < 8; i++) {
    text = ALPHABET[value % 32] + text;
    value = Math.floor(value / 32);
  }
  return `CP-${text.slice(0, 4)}-${text.slice(4)}`;
}

module.exports = { serialOf };
