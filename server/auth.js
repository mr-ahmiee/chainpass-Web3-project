const crypto = require("crypto");
const { promisify } = require("util");
const scrypt = promisify(crypto.scrypt);

const HOURS = { organizer: 24 * 7, admin: 8, staff: 16 };
const sha256 = (text) => crypto.createHash("sha256").update(text).digest("hex");
const seconds = () => Math.floor(Date.now() / 1000);

// scrypt with 32 MB of memory and three passes, one of the settings OWASP recommends
async function hashPassword(password, salt = crypto.randomBytes(16)) {
  const key = await scrypt(password.normalize("NFKC"), salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 });
  return `${salt.toString("hex")}:${key.toString("hex")}`;
}
const isPasswordHash = (text) => /^[0-9a-f]{32}:[0-9a-f]{128}$/.test(text);

async function checkPassword(password, stored) {
  // Unknown users take the same time as known ones
  const [salt] = (stored || `${"00".repeat(16)}:`).split(":");
  const actual = Buffer.from(await hashPassword(password, Buffer.from(salt, "hex")));
  const expected = Buffer.from(stored || "x".repeat(actual.length));
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected) && Boolean(stored);
}

const sameText = (a, b) => crypto.timingSafeEqual(Buffer.from(sha256(a)), Buffer.from(sha256(b)));

// Letters and digits that are hard to confuse; 16 of them are about 79 bits
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
function createStaffCode() {
  const letters = Array.from({ length: 16 }, () => ALPHABET[crypto.randomInt(ALPHABET.length)]).join("");
  return letters.match(/.{4}/g).join("-");
}
const hashStaffCode = (code) => sha256(String(code).toUpperCase().replace(/[^0-9A-Z]/g, ""));

function createSessions(db, secureCookies) {
  const cookieName = (kind) => `chainpass_${kind}`;
  const cookie = (kind, value, maxAge) =>
    `${cookieName(kind)}=${value}; Path=/api; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secureCookies ? "; Secure" : ""}`;
  const read = (req, kind) => {
    const found = (req.headers.cookie || "").split("; ").find((c) => c.startsWith(`${cookieName(kind)}=`));
    return found ? sha256(found.split("=")[1]) : null;
  };
  return {
    async start(res, kind, subject) {
      const token = crypto.randomBytes(32).toString("hex");
      const maxAge = HOURS[kind] * 3600;
      await db.run("DELETE FROM sessions WHERE expires_at < ?", seconds());
      await db.run("INSERT INTO sessions VALUES (?, ?, ?, ?)", sha256(token), kind, String(subject), seconds() + maxAge);
      res.appendHeader("Set-Cookie", cookie(kind, token, maxAge));
    },
    async subject(req, kind) {
      const hash = read(req, kind);
      if (!hash) return null;
      return (await db.get("SELECT subject FROM sessions WHERE token_hash = ? AND kind = ? AND expires_at > ?", hash, kind, seconds()))?.subject || null;
    },
    async end(req, res, kind) {
      const hash = read(req, kind);
      if (hash) await db.run("DELETE FROM sessions WHERE token_hash = ?", hash);
      res.appendHeader("Set-Cookie", cookie(kind, "", 0));
    },
  };
}

const WINDOW = 15 * 60;
/** Allows `max` attempts per key every 15 minutes. Kept in the database, so it covers every copy of the server. */
const createLimiter = (db, name, max) => async (key) => {
  const now = seconds();
  if (Math.random() < 0.02) await db.run("DELETE FROM attempts WHERE ends_at < ?", now);
  // Emails and network addresses are only stored as a hash
  const { count } = await db.get(`INSERT INTO attempts VALUES (?, 1, ?) ON CONFLICT (key) DO UPDATE SET
    count = CASE WHEN attempts.ends_at < ? THEN 1 ELSE attempts.count + 1 END,
    ends_at = CASE WHEN attempts.ends_at < ? THEN excluded.ends_at ELSE attempts.ends_at END RETURNING count`,
    sha256(`${name}|${key}`), now + WINDOW, now, now);
  return count <= max;
};

module.exports = { hashPassword, checkPassword, isPasswordHash, sameText, createStaffCode, hashStaffCode, createSessions, createLimiter, seconds };
