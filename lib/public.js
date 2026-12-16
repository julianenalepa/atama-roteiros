'use strict';
// Páginas públicas (somente leitura), renderizadas no servidor.
// Não contêm nenhum botão, link ou script do painel administrativo.
const { todayBR } = require('./repo');

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const STATUS = {
  aguardando: { label: 'Aguardando envio do material', short: 'Aguardando material' },
  edicao: { label: 'Em edição', short: 'Em edição' },
  finalizado: { label: 'Finalizado', short: 'Finalizado' },
};
const WEEKDAYS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

function fmtDate(iso) {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}
function fmtLong(iso) {
  if (!iso) return 'Não definida';
  const [y, m, d] = iso.split('-').map(Number);
  const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return `${WEEKDAYS[wd]}, ${d} de ${MONTHS[m - 1]} de ${y}`;
}
function daysBetween(a, b) {
  return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);
}
function deadlineState(s, today = todayBR()) {
  if (!s.deadline_date || s.status === 'finalizado') return null;
  const diff = daysBetween(today, s.deadline_date);
  if (diff < 0) return { cls: 'late', label: diff === -1 ? 'Prazo venceu ontem' : `Prazo vencido há ${-diff} dias` };
  if (diff === 0) return { cls: 'soon', label: 'Prazo termina hoje' };
  if (diff === 1) return { cls: 'soon', label: 'Prazo termina amanhã' };
  if (diff <= 3) return { cls: 'soon', label: `Faltam ${diff} dias` };
  return null;
}
function period(p) {
  if (!p.start && !p.end) return '';
  return `${fmtDate(p.start)} – ${fmtDate(p.end)}`;
}
function initials(name) {
  return esc(String(name || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase());
}
function avatar(logo, name, color, size = 'md') {
  if (logo) return `<img class="av av-${size}" src="${esc(logo)}" alt="">`;
  return `<span class="av av-${size} av-txt" style="--c:${esc(color || '#0a6cd6')}">${initials(name)}</span>`;
}
function statusPill(st) {
  return `<span class="pill pill-${esc(st)}"><i></i>${esc(STATUS[st]?.label || st)}</span>`;
}

function layout({ title, body, description }) {
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow">
<meta name="referrer" content="no-referrer">
<meta name="theme-color" content="#0b1220">
<title>${esc(title)} · Atama Digital</title>
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description || 'Roteiros de gravação · Atama Digital')}">
<meta property="og:site_name" content="Atama Digital">
<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/assets/pub.css?v=3">
</head>
<body>
<header class="brand">
  <div class="wrap">
    <div class="brand-mark"><span class="dot"></span>ATAMA DIGITAL</div>
    <div class="brand-sub">Roteiros de gravação</div>
  </div>
</header>
<main class="wrap">
${body}
</main>
<footer class="foot wrap">Página somente para visualização · Atama Digital</footer>
<script src="/assets/pub.js?v=3" defer></script>
</body>
</html>`;
}

function notFound() {
  return layout({
    title: 'Link indisponível',
    body: `<section class="empty-state">
      <div class="empty-ico">⌁</div>
      <h1>Link indisponível</h1>
      <p>Este link de visualização foi desativado ou o conteúdo não existe mais.<br>Peça um novo link à equipe da Atama.</p>
    </section>`,
  });
}

function renderScript(s, { back } = {}) {
  const dl = deadlineState(s);
  const ref = s.reference_url
    ? `<a class="ref-btn" href="${esc(s.reference_url)}" target="_blank" rel="noopener noreferrer">
        <span class="ref-ico" aria-hidden="true">↗</span>
        <span><b>Abrir referência</b><small>${esc(s.reference_url.replace(/^https?:\/\/(www\.)?/, '').slice(0, 60))}</small></span>
      </a>`
    : '<p class="muted">Nenhum link de referência informado.</p>';

  const body = `
  ${back ? `<a class="back" href="${esc(back.href)}">← ${esc(back.label)}</a>` : ''}
  <section class="context">
    ${avatar(s.client_logo, s.client_name, s.client_color, 'lg')}
    <div>
      <div class="ctx-line"><span>Cliente</span><b>${esc(s.client_name)}</b></div>
      <div class="ctx-line"><span>Planejamento</span><b>${esc(s.planning_name)}</b></div>
    </div>
  </section>

  <article class="script">
    <div class="script-head">
      <h1>${esc(s.name)}</h1>
      ${statusPill(s.status)}
    </div>

    <div class="dates">
      <div class="date-card">
        <span class="date-label">Data de publicação</span>
        <strong>${esc(fmtDate(s.publish_date))}</strong>
        <small>${esc(fmtLong(s.publish_date))}</small>
      </div>
      <div class="date-card ${dl ? 'dc-' + dl.cls : ''}">
        <span class="date-label">Envio do material até</span>
        <strong>${esc(fmtDate(s.deadline_date))}</strong>
        <small>${dl ? `<em class="dl dl-${dl.cls}">${esc(dl.label)}</em>` : esc(fmtLong(s.deadline_date))}</small>
      </div>
    </div>

    <section class="block">
      <h2><span class="num">1</span>Roteiro</h2>
      <div class="rich">${s.body_html || '<p class="muted">Roteiro ainda não preenchido.</p>'}</div>
    </section>

    <section class="block">
      <h2><span class="num">2</span>Referência</h2>
      ${ref}
    </section>

    <section class="block">
      <h2><span class="num">3</span>Instruções adicionais</h2>
      <div class="rich">${s.instructions_html || '<p class="muted">Sem instruções adicionais.</p>'}</div>
    </section>
  </article>`;
  return layout({ title: `${s.name} — ${s.client_name}`, description: `Roteiro de gravação · ${s.client_name} · ${s.planning_name}`, body });
}

function renderGroup({ kind, scripts, client, planning, basePath }) {
  const today = todayBR();
  // Agrupa: cliente → planejamento → roteiros
  const clients = new Map();
  for (const s of scripts) {
    if (!clients.has(s.client_id)) clients.set(s.client_id, { id: s.client_id, name: s.client_name, logo: s.client_logo, color: s.client_color, plannings: new Map() });
    const c = clients.get(s.client_id);
    if (!c.plannings.has(s.planning_id)) c.plannings.set(s.planning_id, { id: s.planning_id, name: s.planning_name, start: s.planning_start, end: s.planning_end, scripts: [] });
    c.plannings.get(s.planning_id).scripts.push(s);
  }

  let header;
  if (kind === 'planning') {
    header = `<section class="context">${avatar(planning.client_logo, planning.client_name, planning.client_color, 'lg')}<div>
      <div class="ctx-line"><span>Cliente</span><b>${esc(planning.client_name)}</b></div>
      <div class="ctx-line"><span>Planejamento</span><b>${esc(planning.name)}</b></div>
      ${period({ start: planning.start_date, end: planning.end_date }) ? `<div class="ctx-line"><span>Período</span><b>${esc(period({ start: planning.start_date, end: planning.end_date }))}</b></div>` : ''}
    </div></section>`;
  } else if (kind === 'client') {
    header = `<section class="context">${avatar(client.logo, client.name, client.color, 'lg')}<div>
      <div class="ctx-line"><span>Cliente</span><b>${esc(client.name)}</b></div>
      <div class="ctx-line"><span>Planejamentos</span><b>Todos os planejamentos ativos</b></div>
    </div></section>`;
  } else {
    header = `<section class="context context-plain"><div>
      <h1 class="page-title">Todos os roteiros</h1>
      <p class="muted">Roteiros de todos os clientes, organizados por cliente e planejamento.</p>
    </div></section>`;
  }

  const counts = { aguardando: 0, edicao: 0, finalizado: 0 };
  scripts.forEach((s) => { counts[s.status]++; });

  const clientOptions = kind === 'global' && clients.size > 1
    ? `<select id="f-client" class="sel" aria-label="Filtrar por cliente"><option value="">Todos os clientes</option>${[...clients.values()].map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('')}</select>`
    : '';

  const filters = scripts.length ? `
  <div class="filters">
    <div class="search"><span aria-hidden="true">⌕</span><input id="f-q" type="search" placeholder="Pesquisar roteiro pelo nome…" autocomplete="off"></div>
    <div class="chips" role="group" aria-label="Filtrar por status">
      <button class="chip on" data-st="">Todos <b>${scripts.length}</b></button>
      <button class="chip" data-st="aguardando"><i class="c-aguardando"></i>Aguardando <b>${counts.aguardando}</b></button>
      <button class="chip" data-st="edicao"><i class="c-edicao"></i>Em edição <b>${counts.edicao}</b></button>
      <button class="chip" data-st="finalizado"><i class="c-finalizado"></i>Finalizado <b>${counts.finalizado}</b></button>
    </div>
    ${clientOptions}
  </div>` : '';

  const row = (s) => {
    const dl = deadlineState(s, today);
    return `<li class="row" data-st="${esc(s.status)}" data-name="${esc(s.name.toLowerCase())}">
      <a href="${esc(basePath)}/${esc(s.id)}">
        <div class="row-main">
          <span class="row-name">${esc(s.name)}</span>
          <span class="row-dates">
            <span><small>Publicação</small> ${esc(fmtDate(s.publish_date))}</span>
            <span class="${dl ? 'dl-' + dl.cls + '-txt' : ''}"><small>Envio até</small> ${esc(fmtDate(s.deadline_date))}${dl ? ` · ${esc(dl.label)}` : ''}</span>
          </span>
        </div>
        <div class="row-side">${statusPill(s.status)}<span class="chev" aria-hidden="true">›</span></div>
      </a>
    </li>`;
  };

  const planningBlock = (p, open) => `
    <details class="plan" ${open ? 'open' : ''}>
      <summary>
        <span class="plan-title"><b>${esc(p.name)}</b>${period(p) ? `<small>${esc(period(p))}</small>` : ''}</span>
        <span class="plan-count">${p.scripts.length} ${p.scripts.length === 1 ? 'roteiro' : 'roteiros'}</span>
      </summary>
      <ul class="rows">${p.scripts.map(row).join('')}</ul>
    </details>`;

  let list;
  if (!scripts.length) {
    list = '<section class="empty-state small"><p>Nenhum roteiro disponível por aqui ainda.</p></section>';
  } else if (kind === 'global') {
    list = [...clients.values()].map((c) => `
      <section class="client-group" data-client="${esc(c.id)}">
        <h2 class="client-h">${avatar(c.logo, c.name, c.color, 'sm')}<span>${esc(c.name)}</span></h2>
        ${[...c.plannings.values()].map((p) => planningBlock(p, true)).join('')}
      </section>`).join('');
  } else {
    const ps = [...clients.values()].flatMap((c) => [...c.plannings.values()]);
    list = ps.map((p, i) => planningBlock(p, kind === 'planning' || i < 3)).join('');
  }

  const title = kind === 'planning' ? `${planning.name} — ${planning.client_name}` : kind === 'client' ? `Roteiros — ${client.name}` : 'Todos os roteiros';
  return layout({
    title,
    description: `${scripts.length} roteiro(s) de gravação`,
    body: `${header}${filters}<div id="list">${list}</div><p id="no-results" class="empty-state small" hidden>Nenhum roteiro encontrado com esses filtros.</p>`,
  });
}

module.exports = { renderScript, renderGroup, notFound, esc };
