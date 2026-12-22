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

/* ───── Migrações: atividades (vídeo/estático), etapas, aprovação e artes ───── */

const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

function columns(table) {
  return new Set(db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name));
}
function addColumn(table, col, def, after) {
  if (columns(table).has(col)) return false;
  db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`);
  if (after) after();
  return true;
}
function fillTokens(table, col) {
  const rows = db.prepare(`SELECT id FROM ${table} WHERE ${col} IS NULL`).all();
  const up = db.prepare(`UPDATE ${table} SET ${col} = ? WHERE id = ?`);
  rows.forEach((r) => up.run(newToken(), r.id));
  db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS idx_${table}_${col} ON ${table}(${col})`);
}

// Tipo da atividade: roteiro de vídeo ou criativo estático
addColumn('scripts', 'kind', "TEXT NOT NULL DEFAULT 'video'");
addColumn('scripts', 'format', 'TEXT');
addColumn('scripts', 'caption_html', "TEXT NOT NULL DEFAULT ''");
addColumn('scripts', 'needs_approval', 'INTEGER NOT NULL DEFAULT 0');
// Etapa do fluxo. Roteiros já existentes entram direto em produção (ou concluídos).
addColumn('scripts', 'stage', "TEXT NOT NULL DEFAULT 'producao'", () => {
  db.exec("UPDATE scripts SET stage = 'concluido' WHERE status = 'finalizado'");
});
addColumn('scripts', 'approval_token', 'TEXT', () => fillTokens('scripts', 'approval_token'));
addColumn('scripts', 'approval_enabled', 'INTEGER NOT NULL DEFAULT 1');
addColumn('scripts', 'video_url', 'TEXT');
addColumn('plannings', 'approval_token', 'TEXT', () => fillTokens('plannings', 'approval_token'));
addColumn('plannings', 'approval_enabled', 'INTEGER NOT NULL DEFAULT 1');

db.exec(`
  CREATE TABLE IF NOT EXISTS creatives (
    id            TEXT PRIMARY KEY,
    script_id     TEXT NOT NULL REFERENCES scripts(id) ON DELETE CASCADE,
    file          TEXT NOT NULL,
    mime          TEXT NOT NULL,
    original_name TEXT,
    size          INTEGER NOT NULL DEFAULT 0,
    position      INTEGER NOT NULL DEFAULT 0,
    created_at    TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_creatives_script ON creatives(script_id);

  CREATE TABLE IF NOT EXISTS approvals (
    id         TEXT PRIMARY KEY,
    script_id  TEXT NOT NULL REFERENCES scripts(id) ON DELETE CASCADE,
    phase      TEXT NOT NULL,             -- conteudo | arte
    decision   TEXT NOT NULL,             -- enviado | aprovado | ajustes
    comment    TEXT,
    author     TEXT,
    source     TEXT NOT NULL DEFAULT 'cliente',  -- cliente | equipe
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_approvals_script ON approvals(script_id);
`);
// Arquivos já enviados ao cliente: um novo envio após ajustes substitui esses arquivos
addColumn('creatives', 'sent', 'INTEGER NOT NULL DEFAULT 0');
// Criativos: tipo de conteúdo (imagem única, carrossel, vídeo) + saídas (feed e/ou stories)
addColumn('scripts', 'outputs', 'TEXT');
db.exec(`
  UPDATE scripts SET format = 'imagem', outputs = 'feed' WHERE kind = 'estatico' AND format = 'feed';
  UPDATE scripts SET format = 'imagem', outputs = 'stories' WHERE kind = 'estatico' AND format = 'stories';
  UPDATE scripts SET format = 'imagem', outputs = 'feed,stories' WHERE kind = 'estatico' AND (format = 'outro' OR format IS NULL);
  UPDATE scripts SET outputs = 'feed,stories' WHERE kind = 'estatico' AND format = 'carrossel' AND outputs IS NULL;
`);

// Remove arquivos de artes cujo registro não existe mais (ex.: atividade excluída)
function sweepUploads() {
  const known = new Set(db.prepare('SELECT file FROM creatives').all().map((r) => r.file));
  for (const f of fs.readdirSync(UPLOAD_DIR)) {
    if (!known.has(f)) { try { fs.unlinkSync(path.join(UPLOAD_DIR, f)); } catch { /* noop */ } }
  }
}

function tx(fn) {
  db.exec('BEGIN');
  try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
}

const plain = (row) => (row ? { ...row } : row);
const plainAll = (rows) => rows.map((r) => ({ ...r }));

module.exports = { db, DB_FILE, UPLOAD_DIR, newId, newToken, now, getSetting, setSetting, tx, plain, plainAll, sweepUploads };
