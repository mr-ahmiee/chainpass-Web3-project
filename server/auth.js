const crypto = require("crypto");
const { promisify } = require("util");
const scrypt = promisify(crypto.scrypt);

const HOURS = { organizer: 24 * 7, admin: 8, staff: 16 };
const sha256 = (text) => crypto.createHash("sha256").update(text).digest("hex");
const seconds = () => Math.floor(Date.now() / 1000);

async function hashPassword(password, salt = crypto.randomBytes(16)) {
  const key = await scrypt(password, salt, 64, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
  return `${salt.toString("hex")}:${key.toString("hex")}`;
}

async function checkPassword(password, stored) {
  // Unknown users take the same time as known ones
  const [salt] = (stored || `${"00".repeat(16)}:`).split(":");
  const actual = Buffer.from(await hashPassword(password, Buffer.from(salt, "hex")));
  const expected = Buffer.from(stored || "x".repeat(actual.length));
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected) && Boolean(stored);
}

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
    start(res, kind, subject) {
      const token = crypto.randomBytes(32).toString("hex");
      const maxAge = HOURS[kind] * 3600;
      db.run("DELETE FROM sessions WHERE expires_at < ?", seconds());
      db.run("INSERT INTO sessions VALUES (?, ?, ?, ?)", sha256(token), kind, String(subject), seconds() + maxAge);
      res.appendHeader("Set-Cookie", cookie(kind, token, maxAge));
    },
    subject(req, kind) {
      const hash = read(req, kind);
      if (!hash) return null;
      return db.get("SELECT subject FROM sessions WHERE token_hash = ? AND kind = ? AND expires_at > ?", hash, kind, seconds())?.subject || null;
    },
    end(req, res, kind) {
      const hash = read(req, kind);
      if (hash) db.run("DELETE FROM sessions WHERE token_hash = ?", hash);
      res.appendHeader("Set-Cookie", cookie(kind, "", 0));
    },
  };
}

/** Allows `max` attempts per key in each window. Kept in memory, so it covers one server process. */
function createLimiter(max, windowMs) {
  const attempts = new Map();
  return (key) => {
    const now = Date.now();
    if (attempts.size > 10000) for (const [k, v] of attempts) if (v.until < now) attempts.delete(k);
    const entry = attempts.get(key);
    if (!entry || entry.until < now) {
      attempts.set(key, { count: 1, until: now + windowMs });
      return true;
    }
    return ++entry.count <= max;
  };
}

module.exports = { hashPassword, checkPassword, createStaffCode, hashStaffCode, createSessions, createLimiter, seconds };
