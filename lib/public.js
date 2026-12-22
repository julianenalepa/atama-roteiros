'use strict';
// Páginas públicas (somente leitura), renderizadas no servidor.
// Não contêm nenhum botão, link ou script do painel administrativo.
const { todayBR } = require('./repo');
const { videoEmbed, PROVIDER_LABEL } = require('./video');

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

const KIND_LABEL = { video: 'Roteiro de vídeo', estatico: 'Criativo para redes', banner: 'Banner', layout: 'Layout de site' };
const FORMAT_LABEL = { reels: 'Reels', stories: 'Stories', tiktok: 'TikTok', youtube: 'YouTube', feed: 'Feed', carrossel: 'Carrossel', outro: 'Outro',
  imagem: 'Imagem única', video_criativo: 'Vídeo (Reels / TikTok)',
  site: 'Site', redes: 'Redes sociais', impresso: 'Impresso', email: 'E-mail marketing', landing: 'Landing page', loja: 'Loja virtual' };
const hasFiles = (kind) => kind === 'estatico' || kind === 'banner';
const outputsLabel = (o) => (o ? String(o).split(',').map((x) => (x === 'feed' ? 'Feed' : 'Stories')).join(' + ') : '');
const kindLabel = (s) => `${KIND_LABEL[s.kind] || 'Atividade'}${s.format ? ' · ' + (FORMAT_LABEL[s.format] || s.format) : ''}${s.outputs ? ' · ' + outputsLabel(s.outputs) : ''}`;

// Como cada etapa aparece para o cliente na página de aprovação
function clientStage(s) {
  switch (s.stage) {
    case 'aprovacao': return { cls: 'wait', label: 'Aguardando sua aprovação', pending: true, phase: 'conteudo' };
    case 'aprovacao_arte': return { cls: 'wait', label: { video: 'Vídeo final aguardando sua aprovação', banner: 'Material aguardando sua aprovação' }[s.kind] || 'Arte final aguardando sua aprovação', pending: true, phase: 'arte' };
    case 'ajustes': return { cls: 'adj', label: { video: 'Ajustes solicitados no roteiro · em andamento', layout: 'Ajustes solicitados no layout · em andamento' }[s.kind] || 'Ajustes solicitados no conteúdo · em andamento' };
    case 'ajustes_arte': return { cls: 'adj', label: { video: 'Ajustes solicitados no vídeo · em andamento', banner: 'Ajustes solicitados no material · em andamento' }[s.kind] || 'Ajustes solicitados na arte · em andamento' };
    case 'producao': return { cls: 'ok', label: s.kind === 'estatico' ? 'Conteúdo aprovado · arte em produção' : s.kind === 'banner' ? 'Em produção' : 'Aprovado · em produção' };
    case 'concluido': return { cls: 'ok', label: 'Aprovado' };
    default: return { cls: 'adj', label: 'Em preparação' };
  }
}

function gallery(creatives, filePath) {
  if (!creatives || !creatives.length) return '';
  const item = (c, i) => {
    const src = esc(`${filePath}/f/${c.id}`);
    if (c.mime.startsWith('image/')) return `<figure class="slide"><img src="${src}" alt="Arte ${i + 1}" loading="lazy"><figcaption>${i + 1}/${creatives.length}</figcaption></figure>`;
    if (c.mime === 'video/mp4') return `<figure class="slide"><video src="${src}" controls playsinline preload="metadata"></video><figcaption>${i + 1}/${creatives.length}</figcaption></figure>`;
    return `<figure class="slide slide-file"><a href="${src}" target="_blank" rel="noopener">📄 ${esc(c.original_name || 'Arquivo PDF')}<small>Abrir arquivo</small></a><figcaption>${i + 1}/${creatives.length}</figcaption></figure>`;
  };
  return `<div class="gallery ${creatives.length > 1 ? 'multi' : ''}">${creatives.map(item).join('')}</div>
    ${creatives.length > 1 ? '<p class="swipe-hint">Deslize para o lado para ver todas as artes →</p>' : ''}`;
}

function phaseName(phase, kind) {
  if (phase === 'arte') return kind === 'video' ? { o: 'o vídeo final', no: 'no vídeo final' } : kind === 'banner' ? { o: 'o material', no: 'no material' } : { o: 'a arte', no: 'na arte' };
  return kind === 'video' ? { o: 'o roteiro', no: 'no roteiro' } : kind === 'layout' ? { o: 'o layout', no: 'no layout' } : { o: 'o conteúdo', no: 'no conteúdo' };
}
function history(approvals, kind) {
  const list = (approvals || []).filter((a) => a.decision !== 'enviado' || a.comment);
  if (!list.length) return '';
  const label = (a) => {
    const ph = phaseName(a.phase, kind);
    if (a.decision === 'enviado') return `A equipe enviou ${ph.o}`;
    if (a.decision === 'aprovado') return `${a.author || 'Cliente'} aprovou ${ph.o}`;
    return `${a.author || 'Cliente'} pediu ajustes ${ph.no}`;
  };
  const when = (iso) => new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  return `<details class="hist"><summary>Histórico (${list.length})</summary><ol>${list.map((a) => `
    <li class="h-${esc(a.decision)}"><b>${esc(label(a))}</b><time>${esc(when(a.created_at))}</time>${a.comment ? `<p>${esc(a.comment)}</p>` : ''}</li>`).join('')}</ol></details>`;
}

// Player do vídeo finalizado (Drive, YouTube ou Vimeo) para assistir na própria página
function videoPlayer(s) {
  const v = videoEmbed(s.video_url, s.format);
  if (!v) return '';
  const open = `<a class="ref-btn" href="${esc(v.open)}" target="_blank" rel="noopener noreferrer"><span class="ref-ico" aria-hidden="true">▶</span><span><b>Abrir ${v.provider === 'link' ? 'o vídeo' : 'no ' + esc(PROVIDER_LABEL[v.provider])}</b><small>${v.embed ? 'Se o vídeo não carregar aqui, abra por este botão.' : 'O vídeo abre em uma nova aba.'}</small></span></a>`;
  if (!v.embed) return open;
  return `<div class="player ${v.vertical ? 'player-v' : ''}"><iframe src="${esc(v.embed)}" title="Vídeo finalizado" loading="lazy" allow="autoplay; fullscreen; picture-in-picture; encrypted-media" allowfullscreen referrerpolicy="strict-origin"></iframe></div>${open}`;
}

function layout({ title, body, description, subtitle = 'Roteiros de gravação', script = 'pub.js' }) {
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow">
<meta name="referrer" content="no-referrer">
<meta name="theme-color" content="#ffffff">
<title>${esc(title)} · Diagrama Design</title>
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description || 'Roteiros de gravação · Diagrama Design')}">
<meta property="og:site_name" content="Diagrama Design">
<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/assets/pub.css?v=7">
</head>
<body>
<header class="brand">
  <div class="wrap">
    <img class="brand-logo" src="/assets/logo.svg?v=7" alt="Diagrama Design" width="172" height="64">
    <div class="brand-sub">${esc(subtitle)}</div>
  </div>
</header>
<main class="wrap">
${body}
</main>
<footer class="foot wrap">Página somente para visualização · Diagrama Design</footer>
<script src="/assets/${script}?v=7" defer></script>
</body>
</html>`;
}

function notFound() {
  return layout({
    title: 'Link indisponível',
    body: `<section class="empty-state">
      <div class="empty-ico">⌁</div>
      <h1>Link indisponível</h1>
      <p>Este link de visualização foi desativado ou o conteúdo não existe mais.<br>Peça um novo link à equipe da Diagrama Design.</p>
    </section>`,
  });
}

function sections(list) {
  return list.filter(Boolean).map(([title, html], i) => `
    <section class="block">
      <h2><span class="num">${i + 1}</span>${esc(title)}</h2>
      ${html}
    </section>`).join('');
}

const lastAdjust = (s) => [...(s.approvals || [])].reverse().find((a) => a.decision === 'ajustes');

function renderScript(s, { back, basePath = '' } = {}) {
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

  ${s.needs_approval && ['rascunho', 'aprovacao', 'ajustes'].includes(s.stage) ? '<div class="notice">⚠ Este conteúdo ainda está em aprovação com o cliente e pode sofrer alterações.</div>' : ''}
  ${s.kind === 'video' && s.stage === 'ajustes_arte' && lastAdjust(s) ? `<div class="notice notice-adj"><b>✎ O cliente pediu ajustes no vídeo:</b><br>${esc(lastAdjust(s).comment || '')}</div>` : ''}
  <article class="script">
    <div class="script-head">
      <span class="kind">${esc(kindLabel(s))}</span>
      <h1>${esc(s.name)}</h1>
      ${s.kind === 'video' ? statusPill(s.status) : `<span class="pill pill-${s.stage === 'concluido' ? 'finalizado' : 'edicao'}"><i></i>${esc(clientStage(s).label)}</span>`}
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

    ${sections([
      s.kind === 'estatico' && s.creatives && s.creatives.length ? ['Artes', gallery(s.creatives, basePath)] : null,
      s.kind === 'video' && s.video_url ? ['Vídeo finalizado', videoPlayer(s)] : null,
      s.kind === 'estatico' ? ['Legenda', `<div class="rich">${s.caption_html || '<p class="muted">Sem legenda.</p>'}</div>`] : null,
      [s.kind === 'estatico' ? 'Briefing da arte' : 'Roteiro', `<div class="rich">${s.body_html || '<p class="muted">Ainda não preenchido.</p>'}</div>`],
      ['Referência', ref],
      ['Instruções adicionais', `<div class="rich">${s.instructions_html || '<p class="muted">Sem instruções adicionais.</p>'}</div>`],
    ])}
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


/* ───────────── Página de aprovação do cliente ───────────── */

function stepText(s, st) {
  let t = '';
  if (s.kind === 'banner') {
    if (st.phase === 'arte') t = 'Confira o material e aprove ou solicite ajustes.';
  } else if (s.kind === 'layout') {
    if (st.phase === 'conteudo') t = 'Abra o link do layout na descrição, confira e aprove ou solicite ajustes.';
  } else if (s.kind === 'estatico') {
    if (st.phase === 'arte') t = 'Etapa 2 de 2 · o texto já foi aprovado, agora confira a arte final.';
    else if (st.phase === 'conteudo') t = 'Etapa 1 de 2 · aprove o texto. Depois você recebe a arte final para aprovar.';
  } else if (st.phase === 'arte') {
    t = s.needs_approval ? 'O roteiro já foi aprovado. Agora assista ao vídeo finalizado.' : 'Assista ao vídeo finalizado e aprove ou peça ajustes.';
  } else if (st.phase === 'conteudo') t = 'Aprove o roteiro antes da gravação.';
  return t ? `<p class="ap-step">${esc(t)}</p>` : '';
}

function approvalCard(s, { basePath, single }) {
  const st = clientStage(s);
  const filePath = single ? basePath : `${basePath}/${s.id}`;
  const action = single ? `${basePath}/decisao` : `${basePath}/${s.id}/decisao`;
  const art = hasFiles(s.kind) && s.creatives && s.creatives.length && ['aprovacao_arte', 'ajustes_arte', 'concluido'].includes(s.stage);
  const finalVideo = s.kind === 'video' && s.video_url && ['aprovacao_arte', 'ajustes_arte', 'concluido'].includes(s.stage);
  const blocks = [
    art ? [s.kind === 'banner' ? 'Material para aprovação' : 'Arte final', gallery(s.creatives, filePath)] : null,
    s.kind === 'layout' ? ['Layout', `<div class="rich">${s.body_html || '<p class="muted">—</p>'}</div>`] : null,
    s.kind === 'banner' && s.body_html ? ['Briefing', `<details class="fold"><summary>Ver o briefing</summary><div class="rich">${s.body_html}</div></details>`] : null,
    finalVideo ? ['Vídeo finalizado', videoPlayer(s)] : null,
    s.kind === 'estatico' ? ['Legenda', `<div class="rich">${s.caption_html || '<p class="muted">Sem legenda.</p>'}</div>`] : null,
    s.kind === 'estatico' && !art ? ['O que a arte vai mostrar', `<div class="rich">${s.body_html || '<p class="muted">—</p>'}</div>`] : null,
    s.kind === 'video' && !finalVideo ? ['Roteiro do vídeo', `<div class="rich">${s.body_html || '<p class="muted">—</p>'}</div>`] : null,
    s.kind === 'video' && finalVideo ? ['Roteiro do vídeo', `<details class="fold"><summary>Ver o roteiro aprovado</summary><div class="rich">${s.body_html || '<p class="muted">—</p>'}</div></details>`] : null,
    s.reference_url ? ['Referência', `<a class="ref-btn" href="${esc(s.reference_url)}" target="_blank" rel="noopener noreferrer"><span class="ref-ico" aria-hidden="true">↗</span><span><b>Abrir referência</b><small>${esc(s.reference_url.replace(/^https?:\/\/(www\.)?/, '').slice(0, 60))}</small></span></a>`] : null,
  ];
  const lastAdj = [...(s.approvals || [])].reverse().find((a) => a.decision === 'ajustes');
  return `
  <article class="ap-card ap-${st.cls}" id="item-${esc(s.id)}" data-name="${esc(s.name.toLowerCase())}">
    <header class="ap-head">
      <div>
        <span class="kind">${esc(kindLabel(s))}</span>
        <h2>${esc(s.name)}</h2>
        <span class="ap-date">📅 Publicação: <b>${esc(fmtDate(s.publish_date))}</b>${s.publish_date ? ` · ${esc(fmtLong(s.publish_date))}` : ''}</span>
      </div>
      <span class="ap-state ap-state-${st.cls}">${esc(st.label)}</span>
    </header>
    ${stepText(s, st)}
    ${st.cls === 'adj' && lastAdj ? `<div class="ap-adj"><b>Ajustes que você solicitou:</b> ${esc(lastAdj.comment || '')}</div>` : ''}
    ${blocks.filter(Boolean).map(([t, h]) => `<section class="ap-block"><h3>${esc(t)}</h3>${h}</section>`).join('')}
    ${history(s.approvals, s.kind)}
    ${st.pending ? `
    <form class="ap-form" data-action="${esc(action)}">
      <p class="ap-q">${st.phase === 'arte' ? ({ video: 'O vídeo está aprovado?', banner: 'O material está aprovado?' }[s.kind] || 'A arte está aprovada?') : ({ video: 'O roteiro está aprovado?', layout: 'O layout está aprovado?' }[s.kind] || 'O conteúdo está aprovado?')}</p>
      <div class="ap-btns">
        <button type="button" class="b-ok" data-decision="aprovar">✓ Aprovar</button>
        <button type="button" class="b-adj" data-decision="ajustes">✎ Solicitar ajustes</button>
      </div>
      <div class="ap-adjust" hidden>
        <label>O que precisa mudar?<textarea name="comment" rows="4" maxlength="4000" placeholder="Descreva os ajustes com o máximo de detalhes…"></textarea></label>
        <button type="button" class="b-send" data-decision="ajustes-enviar">Enviar solicitação de ajustes</button>
      </div>
      <p class="ap-err" hidden></p>
    </form>` : ''}
  </article>`;
}

function renderApproval({ kind, items, planning, basePath }) {
  const single = kind === 'approval_script';
  const first = items[0] || planning || {};
  const clientName = first.client_name;
  const pending = items.filter((s) => clientStage(s).pending);
  const others = items.filter((s) => !clientStage(s).pending);
  const header = `
  <section class="context">
    ${avatar(first.client_logo, clientName, first.client_color, 'lg')}
    <div>
      <div class="ctx-line"><span>Cliente</span><b>${esc(clientName)}</b></div>
      <div class="ctx-line"><span>Planejamento</span><b>${esc(single ? first.planning_name : planning.name)}</b></div>
    </div>
  </section>`;
  const nameBox = pending.length ? `
  <section class="ap-who">
    <label>Seu nome <small>(aparece junto com a sua resposta)</small><input id="ap-name" maxlength="80" autocomplete="name" placeholder="Ex.: Mariana — Marketing"></label>
  </section>` : '';
  const summary = single ? '' : `
  <div class="ap-summary">
    <div><b>${pending.length}</b><span>${pending.length === 1 ? 'aguardando sua aprovação' : 'aguardando sua aprovação'}</span></div>
    <div><b>${others.length}</b><span>já respondidos</span></div>
  </div>`;
  let list = '';
  if (!items.length) list = '<section class="empty-state small"><p>Nenhum conteúdo foi enviado para aprovação ainda.</p></section>';
  else {
    if (pending.length) list += `${single ? '' : '<h2 class="ap-sec">Aguardando sua aprovação</h2>'}${pending.map((s) => approvalCard(s, { basePath, single })).join('')}`;
    else if (!single) list += '<div class="ap-done">🎉 Tudo respondido! Não há nada aguardando sua aprovação no momento.</div>';
    if (others.length) list += `${single ? '' : `<details class="ap-others" ${pending.length ? '' : 'open'}><summary>Já respondidos (${others.length})</summary>`}${others.map((s) => approvalCard(s, { basePath, single })).join('')}${single ? '' : '</details>'}`;
  }
  return layout({
    title: single ? `Aprovação: ${first.name}` : `Aprovação — ${clientName} · ${planning.name}`,
    description: pending.length ? `${pending.length} conteúdo(s) aguardando sua aprovação` : 'Aprovação de conteúdo · Diagrama Design',
    subtitle: 'Aprovação de conteúdo',
    script: 'aprov.js',
    body: `${header}${summary}${nameBox}<div id="ap-list">${list}</div>`,
  });
}

module.exports = { renderScript, renderGroup, renderApproval, notFound, esc };
