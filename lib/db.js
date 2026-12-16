'use strict';
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });
const DB_FILE = path.join(DATA_DIR, 'atama.db');

const db = new DatabaseSync(DB_FILE);
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  PRAGMA busy_timeout = 5000;

  CREATE TABLE IF NOT EXISTS clients (
    id            TEXT PRIMARY KEY,
    name          TEXT NOT NULL,
    logo          TEXT,
    color         TEXT,
    contact_name  TEXT,
    contact_phone TEXT,
    contact_email TEXT,
    instagram     TEXT,
    notes         TEXT,
    share_token   TEXT UNIQUE NOT NULL,
    share_enabled INTEGER NOT NULL DEFAULT 1,
    created_at    TEXT NOT NULL,
    updated_at    TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS plannings (
    id            TEXT PRIMARY KEY,
    client_id     TEXT NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
    name          TEXT NOT NULL,
    start_date    TEXT,
    end_date      TEXT,
    archived      INTEGER NOT NULL DEFAULT 0,
    share_token   TEXT UNIQUE NOT NULL,
    share_enabled INTEGER NOT NULL DEFAULT 1,
    created_at    TEXT NOT NULL,
    updated_at    TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_plannings_client ON plannings(client_id);

  CREATE TABLE IF NOT EXISTS scripts (
    id                TEXT PRIMARY KEY,
    planning_id       TEXT NOT NULL REFERENCES plannings(id) ON DELETE CASCADE,
    name              TEXT NOT NULL,
    body_html         TEXT NOT NULL DEFAULT '',
    reference_url     TEXT,
    publish_date      TEXT,
    deadline_date     TEXT,
    instructions_html TEXT NOT NULL DEFAULT '',
    status            TEXT NOT NULL DEFAULT 'aguardando'
                      CHECK (status IN ('aguardando','edicao','finalizado')),
    share_token       TEXT UNIQUE NOT NULL,
    share_enabled     INTEGER NOT NULL DEFAULT 1,
    created_at        TEXT NOT NULL,
    updated_at        TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_scripts_planning ON scripts(planning_id);

  CREATE TABLE IF NOT EXISTS settings (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token      TEXT PRIMARY KEY,
    expires_at INTEGER NOT NULL
  );
`);

const newId = () => crypto.randomUUID();
// 144 bits aleatórios, codificados em base64url: não sequencial e impossível de adivinhar.
const newToken = () => crypto.randomBytes(18).toString('base64url');
const now = () => new Date().toISOString();

function getSetting(key) {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
  return row ? row.value : null;
}
function setSetting(key, value) {
  db.prepare('INSERT INTO settings(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, String(value));
}
if (!getSetting('global_share_token')) setSetting('global_share_token', newToken());
if (!getSetting('global_share_enabled')) setSetting('global_share_enabled', '1');

function tx(fn) {
  db.exec('BEGIN');
  try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
}

const plain = (row) => (row ? { ...row } : row);
const plainAll = (rows) => rows.map((r) => ({ ...r }));

module.exports = { db, DB_FILE, newId, newToken, now, getSetting, setSetting, tx, plain, plainAll };
