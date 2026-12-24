const fs = require("fs");
const path = require("path");

// One schema and one set of queries for both databases: SQLite in a file on your computer, PostgreSQL when hosted.
// ID, INT and BYTES are replaced with each database's own types. Queries use ? for values.
const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (id ID, username TEXT NOT NULL, password TEXT NOT NULL, created_at INT NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS users_name ON users (lower(username));
CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, kind TEXT NOT NULL, subject TEXT NOT NULL, expires_at INT NOT NULL);
CREATE TABLE IF NOT EXISTS attempts (key TEXT PRIMARY KEY, count INT NOT NULL, ends_at INT NOT NULL);
CREATE TABLE IF NOT EXISTS requests (
  id ID, organizer_id INT NOT NULL REFERENCES users(id), ref TEXT NOT NULL UNIQUE,
  details TEXT NOT NULL, details_hash TEXT NOT NULL UNIQUE, terms TEXT NOT NULL, payout TEXT NOT NULL,
  payout_proof TEXT, status TEXT NOT NULL DEFAULT 'pending', reason TEXT, event_id INT UNIQUE, created_at INT NOT NULL,
  approving_at INT, tx_hash TEXT);
CREATE TABLE IF NOT EXISTS staff (
  id ID, event_id INT NOT NULL, name TEXT NOT NULL, code_hash TEXT NOT NULL UNIQUE, active INT NOT NULL DEFAULT 1, created_at INT NOT NULL);
-- The primary key makes redemption one-time, even with several gates or server processes
CREATE TABLE IF NOT EXISTS redemptions (
  ticket_id INT PRIMARY KEY, event_id INT NOT NULL, staff_id INT NOT NULL REFERENCES staff(id),
  owner TEXT NOT NULL, scan_id TEXT NOT NULL, signature TEXT NOT NULL, at INT NOT NULL);
CREATE INDEX IF NOT EXISTS redemptions_event ON redemptions(event_id);
-- After the first entry a ticket goes out and in by turns: odd steps are exits, even steps are returns.
-- Two gates that save the same step at once collide on the primary key, and no QR code counts twice.
CREATE TABLE IF NOT EXISTS movements (
  ticket_id INT NOT NULL, step INT NOT NULL, event_id INT NOT NULL, staff_id INT NOT NULL REFERENCES staff(id),
  code TEXT NOT NULL UNIQUE, scan_id TEXT NOT NULL, at INT NOT NULL, PRIMARY KEY (ticket_id, step));
CREATE INDEX IF NOT EXISTS movements_event ON movements(event_id);
CREATE TABLE IF NOT EXISTS scans (id ID, event_id INT NOT NULL, staff_id INT NOT NULL, ticket_id INT, result TEXT NOT NULL, reason TEXT, at INT NOT NULL);
CREATE INDEX IF NOT EXISTS scans_event ON scans(event_id);
CREATE TABLE IF NOT EXISTS listings (
  ticket_id INT PRIMARY KEY, event_id INT NOT NULL, seller TEXT NOT NULL, price TEXT NOT NULL, nonce TEXT NOT NULL,
  expiry INT NOT NULL, signature TEXT NOT NULL, created_at INT NOT NULL);
-- Purchases (no seller) and resales, copied from the contract's log
CREATE TABLE IF NOT EXISTS trades (
  tx_hash TEXT NOT NULL, log_index INT NOT NULL, event_id INT NOT NULL, ticket_id INT NOT NULL, seller TEXT,
  buyer TEXT NOT NULL, price TEXT NOT NULL, royalty TEXT NOT NULL, block INT NOT NULL, at INT NOT NULL, PRIMARY KEY (tx_hash, log_index));
CREATE INDEX IF NOT EXISTS trades_event ON trades(event_id);
CREATE TABLE IF NOT EXISTS reports (id ID, event_id INT NOT NULL, ticket_id INT NOT NULL UNIQUE, owner TEXT NOT NULL, message TEXT NOT NULL, at INT NOT NULL);
-- Posters exist nowhere else, so they are kept here. Drawn pictures can be drawn again and are only files.
CREATE TABLE IF NOT EXISTS posters (hash TEXT PRIMARY KEY, type TEXT NOT NULL, data BYTES NOT NULL, created_at INT NOT NULL);
CREATE TABLE IF NOT EXISTS pictures (key TEXT PRIMARY KEY, file TEXT NOT NULL, type TEXT NOT NULL, cid TEXT);
CREATE TABLE IF NOT EXISTS audit (id ID, actor TEXT NOT NULL, action TEXT NOT NULL, detail TEXT, tx_hash TEXT, event_id INT, at INT NOT NULL);
-- Money handed to organizers who have no wallet, written down by the admin
CREATE TABLE IF NOT EXISTS organizer_payments (event_id INT PRIMARY KEY, method TEXT NOT NULL, note TEXT NOT NULL, at INT NOT NULL);
CREATE TABLE IF NOT EXISTS featured (event_id INT PRIMARY KEY);
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
`;
const schemaFor = (types) => SCHEMA.replace(/--.*$/gm, "").replace(/\b(ID|INT|BYTES)\b/g, (name) => types[name]);

function openSqlite(file) {
  const { DatabaseSync } = require("node:sqlite");
  if (file !== ":memory:") fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  // FULL: a redemption is on disk before the gate is told VALID
  db.exec("PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");
  db.exec(schemaFor({ ID: "INTEGER PRIMARY KEY", INT: "INTEGER", BYTES: "BLOB" }));
  const cache = new Map();
  const prepare = (sql) => {
    if (!cache.has(sql)) cache.set(sql, db.prepare(sql));
    return cache.get(sql);
  };
  return {
    all: async (sql, args) => prepare(sql).all(...args),
    run: async (sql, args) => Number(prepare(sql).run(...args).changes),
    close: async () => db.close(),
  };
}

async function createDatabase(home, name) {
  const { Client } = require("pg");
  const client = new Client({ connectionString: home, connectionTimeoutMillis: 10000 });
  await client.connect();
  try {
    await client.query(`CREATE DATABASE "${name.replace(/[^a-z0-9_]/g, "")}"`);
  } catch (error) {
    // Another copy of the server created it at the same moment
    if (!["42P04", "23505"].includes(error.code)) throw error;
  } finally {
    await client.end();
  }
}

function openPostgres(url, home) {
  const { Pool, types } = require("pg");
  // Every number stored here is below 2^53
  const getTypeParser = (oid, format) => (oid === 20 ? Number : types.getTypeParser(oid, format));
  const pool = new Pool({ connectionString: url, max: 5, idleTimeoutMillis: 5000, connectionTimeoutMillis: 10000, types: { getTypeParser } });
  // An idle connection closed by the provider is replaced on the next query
  pool.on("error", (error) => console.error(`Database connection closed: ${error.message}`));

  let ready = null;
  const prepare = async () => {
    const client = await pool.connect().catch(async (error) => {
      // 3D000: the server has no database with this name yet
      if (error.code !== "3D000" || !home) throw error;
      await createDatabase(home, new URL(url).pathname.slice(1));
      // A database made a moment ago can be slow to answer the first time
      return pool.connect().catch(() => pool.connect());
    });
    try {
      // Several server copies can start at once; the lock lets one of them create the tables
      await client.query(`BEGIN; SELECT pg_advisory_xact_lock(7236401);
        ${schemaFor({ ID: "BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY", INT: "BIGINT", BYTES: "BYTEA" })} COMMIT;`);
    } catch (error) {
      await client.query("ROLLBACK").catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  };
  const query = async (sql, args) => {
    ready ||= prepare().catch((error) => { ready = null; throw error; });
    await ready;
    let n = 0;
    return pool.query(sql.replace(/\?/g, () => `$${++n}`), args);
  };
  return {
    all: async (sql, args) => (await query(sql, args)).rows,
    run: async (sql, args) => (await query(sql, args)).rowCount,
    close: () => pool.end(),
    pool,
  };
}

/**
 * @param {string} address A file path for SQLite, or a postgres:// address
 * @param {string} [home] A database that exists on the same PostgreSQL server, used to create a missing one
 */
function openDatabase(address, home) {
  const db = /^postgres(ql)?:\/\//.test(address) ? openPostgres(address, home) : openSqlite(address);
  return {
    all: (sql, ...args) => db.all(sql, args),
    get: async (sql, ...args) => (await db.all(sql, args))[0],
    /** Number of rows changed */
    run: (sql, ...args) => db.run(sql, args),
    meta: async (key) => (await db.all("SELECT value FROM meta WHERE key = ?", [key]))[0]?.value,
    setMeta: (key, value) => db.run("INSERT INTO meta VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value", [key, String(value)]),
    close: db.close,
    pool: db.pool,
  };
}

module.exports = { openDatabase };
