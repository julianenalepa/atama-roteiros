'use strict';
// Camada de acesso a dados: clientes → planejamentos → roteiros.
const fs = require('node:fs');
const path = require('node:path');
const { db, UPLOAD_DIR, newId, newToken, now, getSetting, setSetting, tx, plain, plainAll, sweepUploads } = require('./db');
const { sanitizeHtml } = require('./sanitize');
const { videoEmbed } = require('./video');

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
function url(v, label = 'Link de referência', example = 'https://www.instagram.com/...') {
  let s = str(v, 2000);
  if (!s) return null;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = 'https://' + s;
  if (!/^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(s)) throw new ValidationError(`${label} inválido. Use um endereço completo, como ${example}`);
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
  (SELECT COUNT(*) FROM scripts s JOIN plannings p ON p.id = s.planning_id WHERE p.client_id = c.id AND s.stage <> 'concluido' AND s.deadline_date IS NOT NULL AND s.deadline_date < :today) AS count_atrasado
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
  const ok = db.prepare('DELETE FROM clients WHERE id = ?').run(id).changes > 0;
  if (ok) sweepUploads();
  return ok;
}


/* ───────────── Planejamentos ───────────── */

const PLANNING_SELECT = `
  SELECT p.*, c.name AS client_name, c.logo AS client_logo, c.color AS client_color,
    (SELECT COUNT(*) FROM scripts s WHERE s.planning_id = p.id) AS script_count,
    (SELECT COUNT(*) FROM scripts s WHERE s.planning_id = p.id AND s.kind = 'video') AS video_count,
    (SELECT COUNT(*) FROM scripts s WHERE s.planning_id = p.id AND s.kind = 'estatico') AS static_count,
    (SELECT COUNT(*) FROM scripts s WHERE s.planning_id = p.id AND s.kind = 'banner') AS banner_count,
    (SELECT COUNT(*) FROM scripts s WHERE s.planning_id = p.id AND s.kind = 'layout') AS layout_count,
    (SELECT COUNT(*) FROM scripts s WHERE s.planning_id = p.id AND s.status = 'aguardando') AS count_aguardando,
    (SELECT COUNT(*) FROM scripts s WHERE s.planning_id = p.id AND s.status = 'edicao') AS count_edicao,
    (SELECT COUNT(*) FROM scripts s WHERE s.planning_id = p.id AND s.status = 'finalizado') AS count_finalizado,
    (SELECT COUNT(*) FROM scripts s WHERE s.planning_id = p.id AND s.stage = 'rascunho') AS stage_rascunho,
    (SELECT COUNT(*) FROM scripts s WHERE s.planning_id = p.id AND s.stage IN ('aprovacao','aprovacao_arte')) AS stage_aprovacao,
    (SELECT COUNT(*) FROM scripts s WHERE s.planning_id = p.id AND s.stage IN ('ajustes','ajustes_arte')) AS stage_ajustes,
    (SELECT COUNT(*) FROM scripts s WHERE s.planning_id = p.id AND s.stage = 'producao') AS stage_producao,
    (SELECT COUNT(*) FROM scripts s WHERE s.planning_id = p.id AND s.stage = 'concluido') AS stage_concluido,
    (SELECT COUNT(*) FROM scripts s WHERE s.planning_id = p.id AND s.stage <> 'concluido' AND s.deadline_date IS NOT NULL AND s.deadline_date < :today) AS count_atrasado,
    (SELECT COUNT(*) FROM scripts s WHERE s.planning_id = p.id AND s.stage <> 'concluido' AND s.deadline_date IS NOT NULL AND s.deadline_date >= :today AND s.deadline_date <= :soon) AS count_proximo,
    (SELECT MIN(s.deadline_date) FROM scripts s WHERE s.planning_id = p.id AND s.stage <> 'concluido' AND s.deadline_date IS NOT NULL) AS next_deadline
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
  db.prepare(`INSERT INTO plannings (id, client_id, name, start_date, end_date, archived, share_token, share_enabled, approval_token, approval_enabled, created_at, updated_at)
              VALUES (?, ?, ?, ?, ?, 0, ?, 1, ?, 1, ?, ?)`).run(id, client.id, f.name, f.start_date, f.end_date, newToken(), newToken(), t, t);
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
  const ok = db.prepare('DELETE FROM plannings WHERE id = ?').run(id).changes > 0;
  if (ok) sweepUploads();
  return ok;
}

/* ───────────── Atividades (roteiros de vídeo e criativos estáticos) ─────────────

  Etapas (stage):
    rascunho        conteúdo em criação
    aprovacao       conteúdo aguardando o cliente
    ajustes         cliente pediu ajustes no conteúdo
    producao        conteúdo aprovado: vídeo vai para gravação/edição; estático recebe as artes
    aprovacao_arte  artes (estático) ou vídeo finalizado (link do Drive) aguardando o cliente
    ajustes_arte    cliente pediu ajustes nas artes ou no vídeo finalizado
    concluido       finalizado
*/

const KINDS = ['video', 'estatico', 'banner', 'layout'];
// Tipos que recebem arquivos (upload) para o cliente aprovar
const FILE_KINDS = ['estatico', 'banner'];
const OUTPUTS = ['feed', 'stories'];
const hasFiles = (kind) => FILE_KINDS.includes(kind);
const STAGES = ['rascunho', 'aprovacao', 'ajustes', 'producao', 'aprovacao_arte', 'ajustes_arte', 'concluido'];
const FORMATS = {
  video: ['reels', 'stories', 'tiktok', 'youtube', 'outro'],
  estatico: ['imagem', 'carrossel', 'video_criativo'],
  banner: ['site', 'redes', 'impresso', 'email', 'outro'],
  layout: ['site', 'landing', 'loja', 'outro'],
};

const SCRIPT_LIST_COLS = `s.id, s.planning_id, s.name, s.kind, s.format, s.outputs, s.reference_url, s.publish_date, s.deadline_date, s.status, s.stage,
  s.needs_approval, s.video_url, s.share_token, s.share_enabled, s.approval_token, s.approval_enabled, s.created_at, s.updated_at,
  (SELECT COUNT(*) FROM creatives cr WHERE cr.script_id = s.id) AS creative_count,
  (SELECT cr.id FROM creatives cr WHERE cr.script_id = s.id AND cr.mime LIKE 'image/%' ORDER BY cr.position, cr.created_at LIMIT 1) AS cover_id,
  p.name AS planning_name, p.archived AS planning_archived, p.start_date AS planning_start, p.end_date AS planning_end,
  c.id AS client_id, c.name AS client_name, c.logo AS client_logo, c.color AS client_color`;
const SCRIPT_FROM = 'FROM scripts s JOIN plannings p ON p.id = s.planning_id JOIN clients c ON c.id = p.client_id';

function listScripts(q = {}) {
  const where = [], params = {};
  if (q.planning) { where.push('s.planning_id = :planning'); params.planning = q.planning; }
  if (q.client) { where.push('c.id = :client'); params.client = q.client; }
  if (q.kind && KINDS.includes(q.kind)) { where.push('s.kind = :kind'); params.kind = q.kind; }
  if (q.status && STATUSES.includes(q.status)) { where.push('s.status = :status'); params.status = q.status; }
  if (q.stage === 'aprovacao') where.push("s.stage IN ('aprovacao','aprovacao_arte')");
  else if (q.stage === 'ajustes') where.push("s.stage IN ('ajustes','ajustes_arte')");
  else if (q.stage && STAGES.includes(q.stage)) { where.push('s.stage = :stage'); params.stage = q.stage; }
  if (q.q) { where.push('s.name LIKE :q'); params.q = `%${q.q}%`; }
  if (q.from) { where.push('s.publish_date >= :from'); params.from = date(q.from, 'início'); }
  if (q.to) { where.push('s.publish_date <= :to'); params.to = date(q.to, 'fim'); }
  if (q.archived === '0') where.push('p.archived = 0');
  if (q.prazo === 'atrasado') { where.push("s.stage <> 'concluido' AND s.deadline_date < :today"); params.today = todayBR(); }
  if (q.prazo === 'proximo') {
    where.push("s.stage <> 'concluido' AND s.deadline_date >= :today AND s.deadline_date <= :soon");
    Object.assign(params, statParams());
  }
  const order = q.planning
    ? 'ORDER BY COALESCE(s.publish_date, \'9999\'), s.created_at'
    : 'ORDER BY COALESCE(s.publish_date, \'9999\') DESC, c.name COLLATE NOCASE, s.created_at';
  return plainAll(db.prepare(`SELECT ${SCRIPT_LIST_COLS} ${SCRIPT_FROM} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ${order}`).all(params));
}
function listCreatives(scriptId) {
  return plainAll(db.prepare('SELECT id, script_id, mime, original_name, size, position, sent, created_at FROM creatives WHERE script_id = ? ORDER BY position, created_at').all(scriptId));
}
function listApprovals(scriptId) {
  return plainAll(db.prepare('SELECT id, phase, decision, comment, author, source, created_at FROM approvals WHERE script_id = ? ORDER BY created_at').all(scriptId));
}
function getScript(id, { withExtras = true } = {}) {
  const s = plain(db.prepare(`SELECT ${SCRIPT_LIST_COLS}, s.body_html, s.instructions_html, s.caption_html ${SCRIPT_FROM} WHERE s.id = ?`).get(id));
  if (s && withExtras) { s.creatives = listCreatives(id); s.approvals = listApprovals(id); }
  if (s) s.video = videoEmbed(s.video_url, s.format);
  return s;
}
function scriptFields(b, partial, kind) {
  const f = {};
  if (!partial || b.name !== undefined) f.name = required(b.name, 'Nome da atividade', 200);
  if (!partial || b.body_html !== undefined) f.body_html = sanitizeHtml(b.body_html).slice(0, 500_000);
  if (!partial || b.instructions_html !== undefined) f.instructions_html = sanitizeHtml(b.instructions_html).slice(0, 200_000);
  if (!partial || b.caption_html !== undefined) f.caption_html = sanitizeHtml(b.caption_html).slice(0, 100_000);
  if (!partial || b.reference_url !== undefined) f.reference_url = url(b.reference_url);
  if (!partial || b.video_url !== undefined) f.video_url = kind === 'video' ? url(b.video_url, 'Link do vídeo', 'https://drive.google.com/file/d/...') : null;
  if (!partial || b.publish_date !== undefined) f.publish_date = date(b.publish_date, 'Data de publicação');
  if (!partial || b.deadline_date !== undefined) f.deadline_date = date(b.deadline_date, 'Data limite');
  if (!partial || b.format !== undefined) {
    const fm = str(b.format, 20);
    f.format = fm && FORMATS[kind].includes(fm) ? fm : (kind === 'estatico' ? 'imagem' : null);
    // Imagem única e carrossel saem em feed e/ou stories (por padrão, os dois juntos)
    if (kind === 'estatico' && f.format !== 'video_criativo') {
      const raw = b.outputs === undefined ? ['feed', 'stories'] : Array.isArray(b.outputs) ? b.outputs : String(b.outputs || '').split(',');
      const outs = OUTPUTS.filter((o) => raw.map(String).includes(o));
      if (!outs.length) throw new ValidationError('Escolha pelo menos uma saída: Feed ou Stories.');
      f.outputs = outs.join(',');
    } else f.outputs = null;
  }
  if (kind === 'estatico' || kind === 'layout') f.needs_approval = 1;
  else if (kind === 'banner') f.needs_approval = 0;
  else if (!partial || b.needs_approval !== undefined) f.needs_approval = b.needs_approval ? 1 : 0;
  return f;
}
function createScript(b) {
  const planning = getPlanning(String(b.planning_id || ''));
  if (!planning) throw new ValidationError('Planejamento não encontrado.');
  const kind = KINDS.includes(b.kind) ? b.kind : 'video';
  const f = scriptFields(b, false, kind);
  let status = 'aguardando';
  if (b.status !== undefined) {
    if (!STATUSES.includes(String(b.status))) throw new ValidationError('Status inválido.');
    status = String(b.status);
  }
  // Vídeo sem aprovação do cliente segue direto para produção, como antes.
  // Banner: o briefing já vem pronto, então começa direto no envio do material.
  let stage = (kind === 'video' && !f.needs_approval) || kind === 'banner' ? 'producao' : 'rascunho';
  if (b.stage !== undefined && STAGES.includes(String(b.stage))) stage = String(b.stage); // usado na duplicação
  if (kind === 'video' && stage === 'producao' && status === 'finalizado') stage = 'concluido';
  const id = newId(), t = now();
  db.prepare(`INSERT INTO scripts (id, planning_id, name, kind, format, outputs, body_html, caption_html, reference_url, publish_date, deadline_date, instructions_html,
                status, stage, needs_approval, share_token, share_enabled, approval_token, approval_enabled, created_at, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, 1, ?, ?)`)
    .run(id, planning.id, f.name, kind, f.format, f.outputs, f.body_html, f.caption_html, f.reference_url, f.publish_date, f.deadline_date, f.instructions_html,
      status, stage, f.needs_approval, newToken(), newToken(), t, t);
  return getScript(id);
}
function updateScript(id, b) {
  const cur = getScript(id, { withExtras: false });
  if (!cur) return null;
  const f = scriptFields(b, true, cur.kind);
  if (b.planning_id !== undefined) {
    if (!getPlanning(String(b.planning_id))) throw new ValidationError('Planejamento não encontrado.');
    f.planning_id = String(b.planning_id);
  }
  if (b.status !== undefined) {
    if (!STATUSES.includes(String(b.status))) throw new ValidationError('Status inválido.');
    f.status = String(b.status);
    // Vídeo em produção: "Finalizado" conclui a atividade; voltar o status reabre.
    if (cur.kind === 'video' && (cur.stage === 'producao' || cur.stage === 'concluido')) {
      f.stage = f.status === 'finalizado' ? 'concluido' : 'producao';
    }
  }
  // Vídeo que deixou de exigir aprovação e ainda estava em rascunho segue para produção.
  if (cur.kind === 'video' && f.needs_approval === 0 && cur.stage === 'rascunho') f.stage = 'producao';
  const sets = Object.keys(f).map((k) => `${k} = ?`);
  sets.push('updated_at = ?');
  db.prepare(`UPDATE scripts SET ${sets.join(', ')} WHERE id = ?`).run(...Object.values(f), now(), id);
  return getScript(id);
}
function duplicateScript(id, planningId) {
  const s = getScript(id, { withExtras: false });
  if (!s) return null;
  return createScript({
    planning_id: planningId || s.planning_id,
    kind: s.kind,
    format: s.format,
    outputs: s.outputs || undefined,
    name: `${s.name} (cópia)`.slice(0, 200),
    body_html: s.body_html,
    caption_html: s.caption_html,
    instructions_html: s.instructions_html,
    reference_url: s.reference_url,
    publish_date: s.publish_date,
    deadline_date: s.deadline_date,
    needs_approval: s.needs_approval,
    status: 'aguardando',
  });
}
function deleteScript(id) {
  const ok = db.prepare('DELETE FROM scripts WHERE id = ?').run(id).changes > 0;
  if (ok) sweepUploads();
  return ok;
}

/* ───────────── Fluxo de aprovação ───────────── */

function logApproval(scriptId, phase, decision, { comment = null, author = null, source = 'equipe' } = {}) {
  db.prepare('INSERT INTO approvals (id, script_id, phase, decision, comment, author, source, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .run(newId(), scriptId, phase, decision, comment, author, source, now());
}
function setStage(id, stage, extra = {}) {
  const sets = ['stage = ?', 'updated_at = ?'];
  const vals = [stage, now()];
  for (const [k, v] of Object.entries(extra)) { sets.push(`${k} = ?`); vals.push(v); }
  db.prepare(`UPDATE scripts SET ${sets.join(', ')} WHERE id = ?`).run(...vals, id);
}

// Ações da equipe interna
function stageAction(id, action, body = {}) {
  const s = getScript(id, { withExtras: false });
  if (!s) return null;
  const note = str(body.note, 2000);
  const isStatic = hasFiles(s.kind); // estático ou banner: aprovação de arquivos
  const fail = (msg) => { throw new ValidationError(msg); };
  tx(() => {
    switch (action) {
      case 'enviar_aprovacao':
        if (s.kind === 'banner') fail('Banners vão direto para a aprovação do material: envie os arquivos e clique em enviar.');
        if (!['rascunho', 'ajustes'].includes(s.stage)) fail('Esta atividade não está em fase de conteúdo.');
        setStage(id, 'aprovacao', { needs_approval: 1 });
        logApproval(id, 'conteudo', 'enviado', { comment: note });
        break;
      case 'cancelar_envio':
        if (s.stage !== 'aprovacao') fail('O conteúdo não está aguardando aprovação.');
        setStage(id, 'rascunho');
        break;
      case 'liberar_producao':
        if (s.kind !== 'video') fail('Somente roteiros de vídeo podem ser liberados para produção sem aprovação.');
        if (!['rascunho', 'ajustes'].includes(s.stage)) fail('Esta atividade não está em fase de conteúdo.');
        setStage(id, 'producao', { status: 'aguardando' });
        break;
      case 'aprovar_manual': // cliente aprovou por outro canal (WhatsApp, e-mail…)
        if (s.stage === 'aprovacao' || s.stage === 'ajustes') {
          if (s.kind === 'layout') setStage(id, 'concluido');
          else setStage(id, 'producao', s.kind === 'video' ? { status: 'aguardando' } : {});
          logApproval(id, 'conteudo', 'aprovado', { comment: note, author: 'Equipe Diagrama', source: 'equipe' });
        } else if (s.stage === 'aprovacao_arte' || s.stage === 'ajustes_arte') {
          setStage(id, 'concluido', s.kind === 'video' ? { status: 'finalizado' } : {});
          logApproval(id, 'arte', 'aprovado', { comment: note, author: 'Equipe Diagrama', source: 'equipe' });
        } else fail('Não há nada aguardando aprovação nesta atividade.');
        break;
      case 'enviar_arte': {
        if (s.kind === 'video') { // vídeo finalizado: o cliente aprova pelo link do Drive
          if (!['producao', 'ajustes_arte', 'concluido'].includes(s.stage)) fail('O vídeo só pode ser enviado ao cliente depois que o roteiro estiver em produção.');
          if (!s.video_url) fail('Cole o link do vídeo finalizado (Google Drive) antes de enviar ao cliente.');
          setStage(id, 'aprovacao_arte', { status: 'finalizado' });
          logApproval(id, 'arte', 'enviado', { comment: note });
          break;
        }
        if (!isStatic) fail('Layouts são aprovados pela descrição, sem envio de arquivos.');
        if (!['producao', 'ajustes_arte'].includes(s.stage)) fail('As artes só podem ser enviadas depois que o conteúdo for aprovado.');
        const n = db.prepare('SELECT COUNT(*) AS n FROM creatives WHERE script_id = ?').get(id).n;
        if (!n) fail('Envie pelo menos um arquivo antes de pedir a aprovação.');
        setStage(id, 'aprovacao_arte');
        db.prepare('UPDATE creatives SET sent = 1 WHERE script_id = ?').run(id);
        logApproval(id, 'arte', 'enviado', { comment: note });
        break;
      }
      case 'cancelar_arte':
        if (s.stage !== 'aprovacao_arte') fail(isStatic ? 'As artes não estão aguardando aprovação.' : 'O vídeo não está aguardando aprovação.');
        setStage(id, 'producao');
        break;
      case 'concluir':
        if (s.stage !== 'producao') fail('Só é possível concluir uma atividade em produção.');
        if (s.kind !== 'video') fail('Esta atividade é concluída quando o cliente aprova.');
        setStage(id, 'concluido', { status: 'finalizado' });
        break;
      case 'reabrir':
        if (s.stage !== 'concluido') fail('A atividade não está concluída.');
        if (s.kind === 'layout') setStage(id, 'rascunho');
        else setStage(id, 'producao', s.kind === 'video' ? { status: 'edicao' } : {});
        break;
      case 'voltar_conteudo':
        if (s.kind === 'banner') fail('Banners não têm fase de conteúdo.');
        if (!['producao', 'concluido', 'ajustes_arte'].includes(s.stage)) fail('A atividade já está na fase de conteúdo.');
        setStage(id, 'rascunho');
        break;
      default:
        fail('Ação inválida.');
    }
  });
  return getScript(id);
}

// Decisão do cliente pela página pública de aprovação
function clientDecision(scope, scriptId, body = {}) {
  const s = scriptInScope(scope, scriptId);
  if (!s) return null;
  const decision = body.decision === 'aprovar' ? 'aprovado' : body.decision === 'ajustes' ? 'ajustes' : null;
  if (!decision) throw new ValidationError('Escolha aprovar ou pedir ajustes.');
  const author = str(body.name, 80);
  if (!author) throw new ValidationError('Informe seu nome.');
  const comment = str(body.comment, 4000);
  if (decision === 'ajustes' && !comment) throw new ValidationError('Descreva os ajustes que você gostaria.');
  let phase, next, extra = {};
  if (s.stage === 'aprovacao') {
    phase = 'conteudo';
    next = decision === 'aprovado' ? (s.kind === 'layout' ? 'concluido' : 'producao') : 'ajustes';
    if (decision === 'aprovado' && s.kind === 'video') extra = { status: 'aguardando' };
  } else if (s.stage === 'aprovacao_arte') {
    phase = 'arte';
    next = decision === 'aprovado' ? 'concluido' : 'ajustes_arte';
    if (s.kind === 'video') extra = { status: decision === 'aprovado' ? 'finalizado' : 'edicao' };
  } else {
    throw new ValidationError('Este conteúdo não está mais aguardando aprovação. Atualize a página.');
  }
  tx(() => {
    setStage(scriptId, next, extra);
    logApproval(scriptId, phase, decision, { comment, author, source: 'cliente' });
  });
  return getScript(scriptId);
}

function listRecentDecisions(limit = 8) {
  return plainAll(db.prepare(`SELECT a.id, a.phase, a.decision, a.comment, a.author, a.created_at, s.id AS script_id, s.name, s.kind,
      p.name AS planning_name, c.name AS client_name, c.logo AS client_logo, c.color AS client_color
    FROM approvals a JOIN scripts s ON s.id = a.script_id JOIN plannings p ON p.id = s.planning_id JOIN clients c ON c.id = p.client_id
    WHERE a.source = 'cliente' ORDER BY a.created_at DESC LIMIT ?`).all(limit));
}

/* ───────────── Artes (upload) ───────────── */

const MAX_UPLOAD = 40 * 1024 * 1024;
const FILE_TYPES = {
  'image/png': { ext: 'png', ok: (b) => b[0] === 0x89 && b.toString('latin1', 1, 4) === 'PNG' },
  'image/jpeg': { ext: 'jpg', ok: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  'image/webp': { ext: 'webp', ok: (b) => b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP' },
  'image/gif': { ext: 'gif', ok: (b) => b.toString('latin1', 0, 4) === 'GIF8' },
  'application/pdf': { ext: 'pdf', ok: (b) => b.toString('latin1', 0, 5) === '%PDF-' },
  'video/mp4': { ext: 'mp4', ok: (b) => b.toString('latin1', 4, 8) === 'ftyp' },
};
function addCreative(scriptId, buf, mime, originalName) {
  const s = getScript(scriptId, { withExtras: false });
  if (!s) return null;
  if (!hasFiles(s.kind)) throw new ValidationError('Este tipo de atividade não recebe arquivos.');
  if (!['producao', 'ajustes_arte'].includes(s.stage)) throw new ValidationError('O upload das artes é liberado depois que o cliente aprova o conteúdo.');
  const t = FILE_TYPES[mime];
  if (!t || !buf.length || !t.ok(buf)) throw new ValidationError('Formato não aceito. Envie PNG, JPG, WebP, GIF, PDF ou MP4.');
  // Depois de um pedido de ajustes, o primeiro arquivo novo substitui a versão enviada antes.
  if (s.stage === 'ajustes_arte') {
    const old = db.prepare('SELECT id, file FROM creatives WHERE script_id = ? AND sent = 1').all(scriptId);
    if (old.length) {
      db.prepare('DELETE FROM creatives WHERE script_id = ? AND sent = 1').run(scriptId);
      for (const o of old) { try { fs.unlinkSync(path.join(UPLOAD_DIR, o.file)); } catch { /* noop */ } }
    }
  }
  const id = newId();
  const file = `${id}.${t.ext}`;
  fs.writeFileSync(path.join(UPLOAD_DIR, file), buf);
  const pos = db.prepare('SELECT COALESCE(MAX(position), -1) + 1 AS n FROM creatives WHERE script_id = ?').get(scriptId).n;
  db.prepare('INSERT INTO creatives (id, script_id, file, mime, original_name, size, position, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .run(id, scriptId, file, mime, str(originalName, 200), buf.length, pos, now());
  db.prepare('UPDATE scripts SET updated_at = ? WHERE id = ?').run(now(), scriptId);
  return listCreatives(scriptId);
}
function getCreative(id) {
  return plain(db.prepare('SELECT * FROM creatives WHERE id = ?').get(id));
}
function deleteCreative(id) {
  const c = getCreative(id);
  if (!c) return null;
  const s = getScript(c.script_id, { withExtras: false });
  if (s.stage === 'aprovacao_arte') throw new ValidationError('As artes estão com o cliente. Cancele o envio para poder alterá-las.');
  if (s.stage === 'concluido') throw new ValidationError('As artes já foram aprovadas. Reabra a atividade para alterá-las.');
  db.prepare('DELETE FROM creatives WHERE id = ?').run(id);
  try { fs.unlinkSync(path.join(UPLOAD_DIR, c.file)); } catch { /* noop */ }
  return listCreatives(c.script_id);
}
function moveCreative(id, dir) {
  const c = getCreative(id);
  if (!c) return null;
  const list = listCreatives(c.script_id);
  const i = list.findIndex((x) => x.id === id);
  const j = i + (dir < 0 ? -1 : 1);
  if (j < 0 || j >= list.length) return list;
  [list[i], list[j]] = [list[j], list[i]];
  const up = db.prepare('UPDATE creatives SET position = ? WHERE id = ?');
  tx(() => list.forEach((x, k) => up.run(k, x.id)));
  return listCreatives(c.script_id);
}
const creativePath = (c) => path.join(UPLOAD_DIR, c.file);

/* ───────────── Compartilhamento ───────────── */

// Cada tipo de link: tabela, coluna e prefixo da URL pública
const SHARE_DEF = {
  client: { table: 'clients', col: 'share', prefix: 'c' },
  planning: { table: 'plannings', col: 'share', prefix: 'p' },
  script: { table: 'scripts', col: 'share', prefix: 'r' },
  approval_planning: { table: 'plannings', col: 'approval', prefix: 'ap' },
  approval_script: { table: 'scripts', col: 'approval', prefix: 'ai' },
};
const PREFIX_KIND = { g: 'global', c: 'client', p: 'planning', r: 'script', ap: 'approval_planning', ai: 'approval_script' };

function shareInfo(kind, id) {
  if (kind === 'global') {
    return { kind, token: getSetting('global_share_token'), enabled: getSetting('global_share_enabled') === '1', path: `/g/${getSetting('global_share_token')}` };
  }
  const d = SHARE_DEF[kind];
  if (!d) return null;
  const row = db.prepare(`SELECT ${d.col}_token AS token, ${d.col}_enabled AS enabled FROM ${d.table} WHERE id = ?`).get(id);
  if (!row) return null;
  return { kind, id, token: row.token, enabled: !!row.enabled, path: `/${d.prefix}/${row.token}` };
}
function shareAction(kind, id, action) {
  if (kind === 'global') {
    if (action === 'enable') setSetting('global_share_enabled', '1');
    else if (action === 'disable') setSetting('global_share_enabled', '0');
    else if (action === 'regenerate') setSetting('global_share_token', newToken());
    else throw new ValidationError('Ação inválida.');
    return shareInfo('global');
  }
  const d = SHARE_DEF[kind];
  if (!d || !shareInfo(kind, id)) return null;
  if (action === 'enable') db.prepare(`UPDATE ${d.table} SET ${d.col}_enabled = 1 WHERE id = ?`).run(id);
  else if (action === 'disable') db.prepare(`UPDATE ${d.table} SET ${d.col}_enabled = 0 WHERE id = ?`).run(id);
  else if (action === 'regenerate') db.prepare(`UPDATE ${d.table} SET ${d.col}_token = ? WHERE id = ?`).run(newToken(), id);
  else throw new ValidationError('Ação inválida.');
  return shareInfo(kind, id);
}

/* ───────────── Consultas públicas ───────────── */

function publicByToken(prefix, token) {
  const kind = PREFIX_KIND[prefix];
  if (!kind || typeof token !== 'string' || !/^[A-Za-z0-9_-]{16,64}$/.test(token)) return null;
  if (kind === 'global') {
    if (getSetting('global_share_enabled') !== '1' || getSetting('global_share_token') !== token) return null;
    return { kind };
  }
  const d = SHARE_DEF[kind];
  const row = db.prepare(`SELECT id FROM ${d.table} WHERE ${d.col}_token = ? AND ${d.col}_enabled = 1`).get(token);
  return row ? { kind, id: row.id } : null;
}

// Links para os profissionais (todos / cliente / planejamento) mostram somente roteiros de
// vídeo liberados para produção — nunca conteúdo que ainda está com o cliente.
const PRO_STAGES = ['producao', 'concluido', 'aprovacao_arte', 'ajustes_arte'];
const PRO_FILTER = "s.kind = 'video' AND s.stage IN ('producao','concluido','aprovacao_arte','ajustes_arte')";
// Na página de aprovação: o que já foi enviado ao cliente (conteúdo ou vídeo/arte final)
const SENT_FILTER = "s.stage <> 'rascunho' AND (s.needs_approval = 1 OR EXISTS (SELECT 1 FROM approvals a WHERE a.script_id = s.id AND a.phase = 'arte'))";
function sentToClient(s) {
  if (s.stage === 'rascunho') return false;
  return !!s.needs_approval || !!db.prepare("SELECT 1 FROM approvals WHERE script_id = ? AND phase = 'arte' LIMIT 1").get(s.id);
}
function publicScripts(scope) {
  const cols = SCRIPT_LIST_COLS;
  const ord = "COALESCE(s.publish_date,'9999'), s.created_at";
  if (scope.kind === 'global') return plainAll(db.prepare(`SELECT ${cols} ${SCRIPT_FROM} WHERE p.archived = 0 AND ${PRO_FILTER} ORDER BY c.name COLLATE NOCASE, COALESCE(p.start_date,'') DESC, p.created_at, ${ord}`).all());
  if (scope.kind === 'client') return plainAll(db.prepare(`SELECT ${cols} ${SCRIPT_FROM} WHERE c.id = ? AND p.archived = 0 AND ${PRO_FILTER} ORDER BY COALESCE(p.start_date,'') DESC, p.created_at, ${ord}`).all(scope.id));
  if (scope.kind === 'planning') return plainAll(db.prepare(`SELECT ${cols} ${SCRIPT_FROM} WHERE p.id = ? AND ${PRO_FILTER} ORDER BY ${ord}`).all(scope.id));
  if (scope.kind === 'approval_planning') return plainAll(db.prepare(`SELECT ${cols}, s.body_html, s.caption_html ${SCRIPT_FROM} WHERE p.id = ? AND ${SENT_FILTER} ORDER BY ${ord}`).all(scope.id));
  if (scope.kind === 'approval_script') {
    const s = getScript(scope.id);
    return s && sentToClient(s) ? [s] : [];
  }
  return [];
}
function scriptInScope(scope, scriptId) {
  const s = getScript(scriptId);
  if (!s) return null;
  const pro = s.kind === 'video' && PRO_STAGES.includes(s.stage);
  if (scope.kind === 'global' && pro && !s.planning_archived) return s;
  if (scope.kind === 'client' && pro && s.client_id === scope.id && !s.planning_archived) return s;
  if (scope.kind === 'planning' && pro && s.planning_id === scope.id) return s;
  if (scope.kind === 'script' && s.id === scope.id) return s;
  // Aprovação: somente atividades já enviadas ao cliente (nunca rascunhos)
  if (scope.kind === 'approval_planning' && s.planning_id === scope.id && sentToClient(s)) return s;
  if (scope.kind === 'approval_script' && s.id === scope.id && sentToClient(s)) return s;
  return null;
}

module.exports = {
  STATUSES, STAGES, KINDS, FILE_KINDS, FORMATS, MAX_UPLOAD, FILE_TYPES, ValidationError, todayBR, addDays,
  listClients, getClient, createClient, updateClient, deleteClient,
  listPlannings, getPlanning, createPlanning, updatePlanning, deletePlanning,
  listScripts, getScript, createScript, updateScript, duplicateScript, deleteScript,
  stageAction, clientDecision, listRecentDecisions,
  addCreative, getCreative, deleteCreative, moveCreative, creativePath, listCreatives,
  shareInfo, shareAction, publicByToken, publicScripts, scriptInScope, tx,
};
