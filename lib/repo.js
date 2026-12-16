'use strict';
// Camada de acesso a dados: clientes → planejamentos → roteiros.
const { db, newId, newToken, now, getSetting, setSetting, tx, plain, plainAll } = require('./db');
const { sanitizeHtml } = require('./sanitize');

const STATUSES = ['aguardando', 'edicao', 'finalizado'];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

class ValidationError extends Error {
  constructor(msg) { super(msg); this.status = 400; }
}

function todayBR() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: process.env.TZ_APP || 'America/Sao_Paulo' }).format(new Date());
}

const str = (v, max = 500) => {
  if (v === undefined || v === null) return null;
  const s = String(v).trim().slice(0, max);
  return s === '' ? null : s;
};
const date = (v, label) => {
  const s = str(v, 10);
  if (!s) return null;
  if (!DATE_RE.test(s) || Number.isNaN(Date.parse(s + 'T00:00:00Z'))) throw new ValidationError(`Data inválida: ${label}`);
  return s;
};
function url(v) {
  let s = str(v, 2000);
  if (!s) return null;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = 'https://' + s;
  if (!/^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(s)) throw new ValidationError('Link de referência inválido. Use um endereço completo, como https://www.instagram.com/...');
  return s;
}
function logo(v) {
  if (v === undefined) return undefined;
  if (v === null || v === '') return null;
  const s = String(v);
  if (!/^data:image\/(png|jpeg|webp|gif);base64,[a-z0-9+/=]+$/i.test(s)) throw new ValidationError('Logotipo inválido. Envie uma imagem PNG, JPG ou WebP.');
  if (s.length > 800_000) throw new ValidationError('Logotipo muito grande.');
  return s;
}
function color(v) {
  const s = str(v, 7);
  return s && /^#[0-9a-f]{6}$/i.test(s) ? s : null;
}
function required(v, label, max) {
  const s = str(v, max);
  if (!s) throw new ValidationError(`Preencha o campo "${label}".`);
  return s;
}

/* ───────────── Clientes ───────────── */

const CLIENT_STATS = `
  (SELECT COUNT(*) FROM plannings p WHERE p.client_id = c.id) AS planning_count,
  (SELECT COUNT(*) FROM plannings p WHERE p.client_id = c.id AND p.archived = 0) AS active_planning_count,
  (SELECT COUNT(*) FROM scripts s JOIN plannings p ON p.id = s.planning_id WHERE p.client_id = c.id) AS script_count,
  (SELECT COUNT(*) FROM scripts s JOIN plannings p ON p.id = s.planning_id WHERE p.client_id = c.id AND s.status = 'aguardando') AS count_aguardando,
  (SELECT COUNT(*) FROM scripts s JOIN plannings p ON p.id = s.planning_id WHERE p.client_id = c.id AND s.status = 'edicao') AS count_edicao,
  (SELECT COUNT(*) FROM scripts s JOIN plannings p ON p.id = s.planning_id WHERE p.client_id = c.id AND s.status = 'finalizado') AS count_finalizado,
  (SELECT COUNT(*) FROM scripts s JOIN plannings p ON p.id = s.planning_id WHERE p.client_id = c.id AND s.status <> 'finalizado' AND s.deadline_date IS NOT NULL AND s.deadline_date < :today) AS count_atrasado
`;

function listClients() {
  return plainAll(db.prepare(`SELECT c.*, ${CLIENT_STATS} FROM clients c ORDER BY c.name COLLATE NOCASE`).all({ today: todayBR() }));
}
function getClient(id) {
  return plain(db.prepare(`SELECT c.*, ${CLIENT_STATS} FROM clients c WHERE c.id = :id`).get({ id, today: todayBR() }));
}
function clientFields(b, partial) {
  const f = {
    name: partial && b.name === undefined ? undefined : required(b.name, 'Nome do cliente', 120),
    logo: logo(b.logo),
    color: b.color === undefined && partial ? undefined : color(b.color),
    contact_name: b.contact_name === undefined && partial ? undefined : str(b.contact_name, 120),
    contact_phone: b.contact_phone === undefined && partial ? undefined : str(b.contact_phone, 60),
    contact_email: b.contact_email === undefined && partial ? undefined : str(b.contact_email, 160),
    instagram: b.instagram === undefined && partial ? undefined : str(b.instagram, 120),
    notes: b.notes === undefined && partial ? undefined : str(b.notes, 4000),
  };
  return f;
}
function createClient(b) {
  const f = clientFields(b, false);
  const id = newId(), t = now();
  db.prepare(`INSERT INTO clients (id, name, logo, color, contact_name, contact_phone, contact_email, instagram, notes, share_token, share_enabled, created_at, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`)
    .run(id, f.name, f.logo ?? null, f.color, f.contact_name, f.contact_phone, f.contact_email, f.instagram, f.notes, newToken(), t, t);
  return getClient(id);
}
function updateClient(id, b) {
  if (!getClient(id)) return null;
  const f = clientFields(b, true);
  const sets = [], vals = [];
  for (const [k, v] of Object.entries(f)) if (v !== undefined) { sets.push(`${k} = ?`); vals.push(v); }
  sets.push('updated_at = ?'); vals.push(now());
  db.prepare(`UPDATE clients SET ${sets.join(', ')} WHERE id = ?`).run(...vals, id);
  return getClient(id);
}
function deleteClient(id) {
  return db.prepare('DELETE FROM clients WHERE id = ?').run(id).changes > 0;
}

/* ───────────── Planejamentos ───────────── */

const PLANNING_SELECT = `
  SELECT p.*, c.name AS client_name, c.logo AS client_logo, c.color AS client_color,
    (SELECT COUNT(*) FROM scripts s WHERE s.planning_id = p.id) AS script_count,
    (SELECT COUNT(*) FROM scripts s WHERE s.planning_id = p.id AND s.status = 'aguardando') AS count_aguardando,
    (SELECT COUNT(*) FROM scripts s WHERE s.planning_id = p.id AND s.status = 'edicao') AS count_edicao,
    (SELECT COUNT(*) FROM scripts s WHERE s.planning_id = p.id AND s.status = 'finalizado') AS count_finalizado,
    (SELECT COUNT(*) FROM scripts s WHERE s.planning_id = p.id AND s.status <> 'finalizado' AND s.deadline_date IS NOT NULL AND s.deadline_date < :today) AS count_atrasado,
    (SELECT COUNT(*) FROM scripts s WHERE s.planning_id = p.id AND s.status <> 'finalizado' AND s.deadline_date IS NOT NULL AND s.deadline_date >= :today AND s.deadline_date <= :soon) AS count_proximo,
    (SELECT MIN(s.deadline_date) FROM scripts s WHERE s.planning_id = p.id AND s.status <> 'finalizado' AND s.deadline_date IS NOT NULL) AS next_deadline
  FROM plannings p JOIN clients c ON c.id = p.client_id`;

function addDays(iso, n) {
  const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10);
}
const statParams = () => { const today = todayBR(); return { today, soon: addDays(today, 3) }; };

function listPlannings(q = {}) {
  const where = [], params = statParams();
  if (q.client) { where.push('p.client_id = :client'); params.client = q.client; }
  if (q.archived === '1') where.push('p.archived = 1');
  else if (q.archived !== 'all') where.push('p.archived = 0');
  if (q.from) { where.push('(p.end_date IS NULL OR p.end_date >= :from)'); params.from = date(q.from, 'início'); }
  if (q.to) { where.push('(p.start_date IS NULL OR p.start_date <= :to)'); params.to = date(q.to, 'fim'); }
  if (q.q) { where.push('(p.name LIKE :q OR c.name LIKE :q)'); params.q = `%${q.q}%`; }
  const sql = `${PLANNING_SELECT} ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY COALESCE(p.start_date, substr(p.created_at,1,10)) DESC, c.name COLLATE NOCASE`;
  return plainAll(db.prepare(sql).all(params));
}
function getPlanning(id) {
  return plain(db.prepare(`${PLANNING_SELECT} WHERE p.id = :id`).get({ ...statParams(), id }));
}
function planningFields(b, partial) {
  const f = {};
  if (!partial || b.name !== undefined) f.name = required(b.name, 'Nome do planejamento', 120);
  if (!partial || b.start_date !== undefined) f.start_date = date(b.start_date, 'início do período');
  if (!partial || b.end_date !== undefined) f.end_date = date(b.end_date, 'fim do período');
  if (b.archived !== undefined) f.archived = b.archived ? 1 : 0;
  if (f.start_date && f.end_date && f.end_date < f.start_date) throw new ValidationError('A data final do período deve ser posterior à data inicial.');
  return f;
}
function createPlanning(b) {
  const client = getClient(String(b.client_id || ''));
  if (!client) throw new ValidationError('Selecione um cliente válido.');
  const f = planningFields(b, false);
  const id = newId(), t = now();
  db.prepare(`INSERT INTO plannings (id, client_id, name, start_date, end_date, archived, share_token, share_enabled, created_at, updated_at)
              VALUES (?, ?, ?, ?, ?, 0, ?, 1, ?, ?)`).run(id, client.id, f.name, f.start_date, f.end_date, newToken(), t, t);
  return getPlanning(id);
}
function updatePlanning(id, b) {
  const cur = getPlanning(id);
  if (!cur) return null;
  const f = planningFields(b, true);
  const s = f.start_date !== undefined ? f.start_date : cur.start_date;
  const e = f.end_date !== undefined ? f.end_date : cur.end_date;
  if (s && e && e < s) throw new ValidationError('A data final do período deve ser posterior à data inicial.');
  if (b.client_id !== undefined) {
    if (!getClient(String(b.client_id))) throw new ValidationError('Selecione um cliente válido.');
    f.client_id = String(b.client_id);
  }
  const sets = Object.keys(f).map((k) => `${k} = ?`);
  sets.push('updated_at = ?');
  db.prepare(`UPDATE plannings SET ${sets.join(', ')} WHERE id = ?`).run(...Object.values(f), now(), id);
  return getPlanning(id);
}
function deletePlanning(id) {
  return db.prepare('DELETE FROM plannings WHERE id = ?').run(id).changes > 0;
}

/* ───────────── Roteiros ───────────── */

const SCRIPT_LIST_COLS = `s.id, s.planning_id, s.name, s.reference_url, s.publish_date, s.deadline_date, s.status,
  s.share_token, s.share_enabled, s.created_at, s.updated_at,
  p.name AS planning_name, p.archived AS planning_archived, p.start_date AS planning_start, p.end_date AS planning_end,
  c.id AS client_id, c.name AS client_name, c.logo AS client_logo, c.color AS client_color`;
const SCRIPT_FROM = 'FROM scripts s JOIN plannings p ON p.id = s.planning_id JOIN clients c ON c.id = p.client_id';

function listScripts(q = {}) {
  const where = [], params = {};
  if (q.planning) { where.push('s.planning_id = :planning'); params.planning = q.planning; }
  if (q.client) { where.push('c.id = :client'); params.client = q.client; }
  if (q.status && STATUSES.includes(q.status)) { where.push('s.status = :status'); params.status = q.status; }
  if (q.q) { where.push('s.name LIKE :q'); params.q = `%${q.q}%`; }
  if (q.from) { where.push('s.publish_date >= :from'); params.from = date(q.from, 'início'); }
  if (q.to) { where.push('s.publish_date <= :to'); params.to = date(q.to, 'fim'); }
  if (q.archived === '0') where.push('p.archived = 0');
  if (q.prazo === 'atrasado') { where.push("s.status <> 'finalizado' AND s.deadline_date < :today"); params.today = todayBR(); }
  if (q.prazo === 'proximo') {
    where.push("s.status <> 'finalizado' AND s.deadline_date >= :today AND s.deadline_date <= :soon");
    Object.assign(params, statParams());
  }
  const order = q.planning
    ? 'ORDER BY COALESCE(s.publish_date, \'9999\'), s.created_at'
    : 'ORDER BY COALESCE(s.publish_date, \'9999\') DESC, c.name COLLATE NOCASE, s.created_at';
  return plainAll(db.prepare(`SELECT ${SCRIPT_LIST_COLS} ${SCRIPT_FROM} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ${order}`).all(params));
}
function getScript(id) {
  return plain(db.prepare(`SELECT ${SCRIPT_LIST_COLS}, s.body_html, s.instructions_html ${SCRIPT_FROM} WHERE s.id = ?`).get(id));
}
function scriptFields(b, partial) {
  const f = {};
  if (!partial || b.name !== undefined) f.name = required(b.name, 'Nome do roteiro', 200);
  if (!partial || b.body_html !== undefined) f.body_html = sanitizeHtml(b.body_html).slice(0, 500_000);
  if (!partial || b.instructions_html !== undefined) f.instructions_html = sanitizeHtml(b.instructions_html).slice(0, 200_000);
  if (!partial || b.reference_url !== undefined) f.reference_url = url(b.reference_url);
  if (!partial || b.publish_date !== undefined) f.publish_date = date(b.publish_date, 'Data de publicação');
  if (!partial || b.deadline_date !== undefined) f.deadline_date = date(b.deadline_date, 'Data limite de envio');
  if (!partial || b.status !== undefined) {
    const st = b.status === undefined ? 'aguardando' : String(b.status);
    if (!STATUSES.includes(st)) throw new ValidationError('Status inválido.');
    f.status = st;
  }
  return f;
}
function createScript(b) {
  const planning = getPlanning(String(b.planning_id || ''));
  if (!planning) throw new ValidationError('Planejamento não encontrado.');
  const f = scriptFields(b, false);
  const id = newId(), t = now();
  db.prepare(`INSERT INTO scripts (id, planning_id, name, body_html, reference_url, publish_date, deadline_date, instructions_html, status, share_token, share_enabled, created_at, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`)
    .run(id, planning.id, f.name, f.body_html, f.reference_url, f.publish_date, f.deadline_date, f.instructions_html, f.status, newToken(), t, t);
  return getScript(id);
}
function updateScript(id, b) {
  if (!getScript(id)) return null;
  const f = scriptFields(b, true);
  if (b.planning_id !== undefined) {
    if (!getPlanning(String(b.planning_id))) throw new ValidationError('Planejamento não encontrado.');
    f.planning_id = String(b.planning_id);
  }
  const sets = Object.keys(f).map((k) => `${k} = ?`);
  sets.push('updated_at = ?');
  db.prepare(`UPDATE scripts SET ${sets.join(', ')} WHERE id = ?`).run(...Object.values(f), now(), id);
  return getScript(id);
}
function duplicateScript(id, planningId) {
  const s = getScript(id);
  if (!s) return null;
  return createScript({
    planning_id: planningId || s.planning_id,
    name: `${s.name} (cópia)`.slice(0, 200),
    body_html: s.body_html,
    instructions_html: s.instructions_html,
    reference_url: s.reference_url,
    publish_date: s.publish_date,
    deadline_date: s.deadline_date,
    status: 'aguardando',
  });
}
function deleteScript(id) {
  return db.prepare('DELETE FROM scripts WHERE id = ?').run(id).changes > 0;
}

/* ───────────── Compartilhamento ───────────── */

const SHARE_TABLES = { client: 'clients', planning: 'plannings', script: 'scripts' };
const SHARE_PREFIX = { global: 'g', client: 'c', planning: 'p', script: 'r' };

function shareInfo(kind, id) {
  if (kind === 'global') {
    return { kind, token: getSetting('global_share_token'), enabled: getSetting('global_share_enabled') === '1', path: `/g/${getSetting('global_share_token')}` };
  }
  const table = SHARE_TABLES[kind];
  if (!table) return null;
  const row = db.prepare(`SELECT share_token, share_enabled FROM ${table} WHERE id = ?`).get(id);
  if (!row) return null;
  return { kind, id, token: row.share_token, enabled: !!row.share_enabled, path: `/${SHARE_PREFIX[kind]}/${row.share_token}` };
}
function shareAction(kind, id, action) {
  if (kind === 'global') {
    if (action === 'enable') setSetting('global_share_enabled', '1');
    else if (action === 'disable') setSetting('global_share_enabled', '0');
    else if (action === 'regenerate') setSetting('global_share_token', newToken());
    else throw new ValidationError('Ação inválida.');
    return shareInfo('global');
  }
  const table = SHARE_TABLES[kind];
  if (!table || !shareInfo(kind, id)) return null;
  if (action === 'enable') db.prepare(`UPDATE ${table} SET share_enabled = 1 WHERE id = ?`).run(id);
  else if (action === 'disable') db.prepare(`UPDATE ${table} SET share_enabled = 0 WHERE id = ?`).run(id);
  else if (action === 'regenerate') db.prepare(`UPDATE ${table} SET share_token = ? WHERE id = ?`).run(newToken(), id);
  else throw new ValidationError('Ação inválida.');
  return shareInfo(kind, id);
}

/* ───────────── Consultas públicas (somente leitura) ───────────── */

function publicByToken(kind, token) {
  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{16,64}$/.test(token)) return null;
  if (kind === 'global') {
    if (getSetting('global_share_enabled') !== '1' || getSetting('global_share_token') !== token) return null;
    return { kind };
  }
  const table = SHARE_TABLES[kind];
  const row = db.prepare(`SELECT id FROM ${table} WHERE share_token = ? AND share_enabled = 1`).get(token);
  return row ? { kind, id: row.id } : null;
}
function publicScripts(scope) {
  // Links gerais (todos / cliente) mostram apenas planejamentos ativos (não arquivados).
  const cols = `${SCRIPT_LIST_COLS}`;
  if (scope.kind === 'global') return plainAll(db.prepare(`SELECT ${cols} ${SCRIPT_FROM} WHERE p.archived = 0 ORDER BY c.name COLLATE NOCASE, COALESCE(p.start_date,'') DESC, p.created_at, COALESCE(s.publish_date,'9999'), s.created_at`).all());
  if (scope.kind === 'client') return plainAll(db.prepare(`SELECT ${cols} ${SCRIPT_FROM} WHERE c.id = ? AND p.archived = 0 ORDER BY COALESCE(p.start_date,'') DESC, p.created_at, COALESCE(s.publish_date,'9999'), s.created_at`).all(scope.id));
  if (scope.kind === 'planning') return plainAll(db.prepare(`SELECT ${cols} ${SCRIPT_FROM} WHERE p.id = ? ORDER BY COALESCE(s.publish_date,'9999'), s.created_at`).all(scope.id));
  return [];
}
function scriptInScope(scope, scriptId) {
  const s = getScript(scriptId);
  if (!s) return null;
  if (scope.kind === 'global' && !s.planning_archived) return s;
  if (scope.kind === 'client' && s.client_id === scope.id && !s.planning_archived) return s;
  if (scope.kind === 'planning' && s.planning_id === scope.id) return s;
  if (scope.kind === 'script' && s.id === scope.id) return s;
  return null;
}

module.exports = {
  STATUSES, ValidationError, todayBR, addDays,
  listClients, getClient, createClient, updateClient, deleteClient,
  listPlannings, getPlanning, createPlanning, updatePlanning, deletePlanning,
  listScripts, getScript, createScript, updateScript, duplicateScript, deleteScript,
  shareInfo, shareAction, publicByToken, publicScripts, scriptInScope, tx,
};
