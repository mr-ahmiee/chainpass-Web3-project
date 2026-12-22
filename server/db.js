const fs = require("fs");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY, username TEXT NOT NULL UNIQUE COLLATE NOCASE, password TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY, kind TEXT NOT NULL, subject TEXT NOT NULL, expires_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS challenges (nonce TEXT PRIMARY KEY, message TEXT NOT NULL, address TEXT NOT NULL, expires_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS requests (
  id INTEGER PRIMARY KEY, organizer_id INTEGER NOT NULL REFERENCES users(id), ref TEXT NOT NULL UNIQUE,
  details TEXT NOT NULL, details_hash TEXT NOT NULL UNIQUE, terms TEXT NOT NULL, payout TEXT NOT NULL,
  payout_proof TEXT, status TEXT NOT NULL DEFAULT 'pending', reason TEXT, event_id INTEGER UNIQUE, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS staff (
  id INTEGER PRIMARY KEY, event_id INTEGER NOT NULL, name TEXT NOT NULL, code_hash TEXT NOT NULL UNIQUE,
  active INTEGER NOT NULL DEFAULT 1, created_at INTEGER NOT NULL);
-- The primary key makes redemption one-time, even with several gates or server processes
CREATE TABLE IF NOT EXISTS redemptions (
  ticket_id INTEGER PRIMARY KEY, event_id INTEGER NOT NULL, staff_id INTEGER NOT NULL REFERENCES staff(id),
  owner TEXT NOT NULL, scan_id TEXT NOT NULL, signature TEXT NOT NULL, at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS redemptions_event ON redemptions(event_id);
CREATE TABLE IF NOT EXISTS scans (
  id INTEGER PRIMARY KEY, event_id INTEGER NOT NULL, staff_id INTEGER NOT NULL, ticket_id INTEGER, result TEXT NOT NULL,
  reason TEXT, at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS scans_event ON scans(event_id);
CREATE TABLE IF NOT EXISTS listings (
  ticket_id INTEGER PRIMARY KEY, event_id INTEGER NOT NULL, seller TEXT NOT NULL, price TEXT NOT NULL, nonce TEXT NOT NULL,
  expiry INTEGER NOT NULL, signature TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS resales (
  tx_hash TEXT NOT NULL, log_index INTEGER NOT NULL, event_id INTEGER NOT NULL, ticket_id INTEGER NOT NULL, seller TEXT NOT NULL,
  buyer TEXT NOT NULL, price TEXT NOT NULL, royalty TEXT NOT NULL, block INTEGER NOT NULL, PRIMARY KEY (tx_hash, log_index));
CREATE TABLE IF NOT EXISTS reports (
  id INTEGER PRIMARY KEY, event_id INTEGER NOT NULL, ticket_id INTEGER NOT NULL UNIQUE, owner TEXT NOT NULL, message TEXT NOT NULL,
  at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS pictures (key TEXT PRIMARY KEY, file TEXT NOT NULL, type TEXT NOT NULL, cid TEXT);
CREATE TABLE IF NOT EXISTS audit (id INTEGER PRIMARY KEY, actor TEXT NOT NULL, action TEXT NOT NULL, detail TEXT, at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
`;

function openDatabase(file) {
  if (file !== ":memory:") fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  // FULL: a redemption is on disk before the gate is told VALID
  db.exec("PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");
  db.exec(SCHEMA);
  const cache = new Map();
  const prepare = (sql) => {
    if (!cache.has(sql)) cache.set(sql, db.prepare(sql));
    return cache.get(sql);
  };
  return {
    get: (sql, ...args) => prepare(sql).get(...args),
    all: (sql, ...args) => prepare(sql).all(...args),
    run: (sql, ...args) => prepare(sql).run(...args),
    meta: (key) => prepare("SELECT value FROM meta WHERE key = ?").get(key)?.value,
    setMeta: (key, value) =>
      prepare("INSERT INTO meta VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value").run(key, String(value)),
    close: () => db.close(),
  };
}

module.exports = { openDatabase };
