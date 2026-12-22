/* Diagrama Design — painel administrativo (SPA sem dependências) */
'use strict';

/* ════════════════ Utilidades ════════════════ */

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const app = $('#app');
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const ic = (name, cls = '') => `<svg class="ic ${cls}"><use href="#i-${name}"/></svg>`;

async function api(method, path, body) {
  const opt = { method, headers: {} };
  if (body !== undefined) { opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(body); }
  else if (method !== 'GET') { opt.headers['Content-Type'] = 'application/json'; opt.body = '{}'; }
  const r = await fetch(path, opt);
  if (r.status === 401) { location.href = '/login'; throw new Error('Sessão expirada.'); }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || 'Algo deu errado. Tente novamente.');
  return data;
}

const STATUS = {
  aguardando: { label: 'Aguardando envio do material', short: 'Aguardando material' },
  edicao: { label: 'Em edição', short: 'Em edição' },
  finalizado: { label: 'Finalizado', short: 'Finalizado' },
};
const MONTHS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
const fmtDate = (iso) => (iso ? iso.split('-').reverse().join('/') : '—');
const period = (a, b) => (a || b ? `${fmtDate(a)} – ${fmtDate(b)}` : 'Sem período definido');
function daysDiff(a, b) { return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000); }
function deadlineState(s) {
  if (!s.deadline_date || s.status === 'finalizado') return null;
  const d = daysDiff(todayISO(), s.deadline_date);
  if (d < 0) return { cls: 'late', label: d === -1 ? 'Venceu ontem' : `Venceu há ${-d} dias` };
  if (d === 0) return { cls: 'soon', label: 'Vence hoje' };
  if (d === 1) return { cls: 'soon', label: 'Vence amanhã' };
  if (d <= 3) return { cls: 'soon', label: `Vence em ${d} dias` };
  return null;
}
function avatar(logo, name, color, size = 'md') {
  if (logo) return `<img class="av av-${size}" src="${esc(logo)}" alt="">`;
  const ini = String(name || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  return `<span class="av av-${size} av-txt" style="--c:${esc(color || '#0a6cd6')}">${esc(ini)}</span>`;
}
const pill = (st, short) => `<span class="pill pill-${st}"><i></i>${esc(short ? STATUS[st].short : STATUS[st].label)}</span>`;
function statusSelect(s) {
  return `<label class="status-sel st-${s.status}" title="Alterar status">
    <i></i><select data-change="status" data-id="${s.id}" aria-label="Status do roteiro">
      ${Object.entries(STATUS).map(([k, v]) => `<option value="${k}" ${k === s.status ? 'selected' : ''}>${esc(v.label)}</option>`).join('')}
    </select></label>`;
}
const shareUrl = (prefix, token) => `${location.origin}/${prefix}/${token}`;

let toastTimer;
function toast(msg, kind = 'ok') {
  const t = $('#toast');
  t.className = `toast show toast-${kind}`;
  t.textContent = msg;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.className = 'toast'; }, 2600);
}
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); }
  catch {
    const ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
  }
}
function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }

/* ════════════════ Modais ════════════════ */

function openModal({ title, body, footer = '', size = '', onMount }) {
  const root = $('#modal-root');
  const wrap = document.createElement('div');
  wrap.className = 'modal-backdrop';
  wrap.innerHTML = `<div class="modal ${size}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
    <div class="modal-head"><h2>${esc(title)}</h2><button class="icon-btn" data-close aria-label="Fechar">✕</button></div>
    <div class="modal-body">${body}</div>
    ${footer ? `<div class="modal-foot">${footer}</div>` : ''}
  </div>`;
  root.appendChild(wrap);
  document.body.classList.add('no-scroll');
  const close = () => { wrap.remove(); if (!root.children.length) document.body.classList.remove('no-scroll'); document.removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape' && root.lastElementChild === wrap) close(); };
  document.addEventListener('keydown', onKey);
  wrap.addEventListener('mousedown', (e) => { if (e.target === wrap) close(); });
  $$('[data-close]', wrap).forEach((b) => b.addEventListener('click', close));
  const m = { el: wrap, close };
  if (onMount) onMount(m);
  const first = $('input:not([type=hidden]):not([readonly]), select, textarea', wrap);
  if (first) setTimeout(() => first.focus(), 30);
  return m;
}
function confirmDialog({ title, message, confirm = 'Confirmar', danger = false }) {
  return new Promise((resolve) => {
    let done = false;
    const m = openModal({
      title, size: 'modal-sm',
      body: `<p class="confirm-msg">${message}</p>`,
      footer: `<button class="btn btn-ghost" data-close>Cancelar</button><button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-ok>${esc(confirm)}</button>`,
      onMount: (mm) => {
        $('[data-ok]', mm.el).addEventListener('click', () => { done = true; mm.close(); resolve(true); });
        new MutationObserver(() => { if (!mm.el.isConnected && !done) resolve(false); }).observe($('#modal-root'), { childList: true });
      },
    });
    setTimeout(() => $('[data-ok]', m.el).focus(), 40);
  });
}

function askText({ title, label, placeholder = '', confirm = 'OK' }) {
  return new Promise((resolve) => {
    let done = false;
    openModal({
      title, size: 'modal-sm',
      body: `<form id="ask-f"><label class="field"><span>${esc(label)}</span><input name="v" placeholder="${esc(placeholder)}" autocomplete="off"></label></form>`,
      footer: `<button class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-primary" form="ask-f" type="submit">${esc(confirm)}</button>`,
      onMount: (mm) => {
        $('#ask-f', mm.el).addEventListener('submit', (e) => { e.preventDefault(); done = true; const v = e.target.v.value.trim(); mm.close(); resolve(v); });
        new MutationObserver(() => { if (!mm.el.isConnected && !done) resolve(null); }).observe($('#modal-root'), { childList: true });
      },
    });
  });
}

/* ════════════════ Campo de data em português (dd/mm/aaaa) ════════════════ */
// Não usa o calendário nativo do navegador, que segue o idioma do sistema
// (em navegadores em inglês ele mostraria mm/dd/yyyy).

const WEEK_SHORT = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const isoToBr = (iso) => (iso ? iso.split('-').reverse().join('/') : '');
function brToIso(br) {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(br || '');
  if (!m) return null;
  const [, d, mo, y] = m.map(Number);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return `${m[3]}-${m[2]}-${m[1]}`;
}
function dateField({ name = '', id = '', value = '', label = '', compact = false }) {
  return `<div class="datefield ${compact ? 'df-compact' : ''}">
    <input type="hidden" ${name ? `name="${name}"` : ''} ${id ? `id="${id}"` : ''} value="${esc(value || '')}">
    <input type="text" class="df-text" inputmode="numeric" maxlength="10" placeholder="dd/mm/aaaa" value="${esc(isoToBr(value))}" aria-label="${esc(label)}" autocomplete="off">
    <button type="button" class="df-btn" aria-label="Abrir calendário" tabindex="-1">${ic('cal')}</button>
    <div class="df-pop" hidden></div>
  </div>`;
}
function setDateValue(hidden, iso, silent) {
  const wrap = hidden.closest('.datefield');
  hidden.value = iso || '';
  $('.df-text', wrap).value = isoToBr(iso);
  wrap.classList.remove('df-invalid');
  if (!silent) hidden.dispatchEvent(new Event('change', { bubbles: true }));
}
function renderCalendar(wrap, ym) {
  const pop = $('.df-pop', wrap);
  const hidden = $('input[type=hidden]', wrap);
  const [y, m] = ym;
  const first = new Date(y, m, 1).getDay();
  const days = new Date(y, m + 1, 0).getDate();
  const today = todayISO();
  let cells = '';
  for (let i = 0; i < first; i++) cells += '<span></span>';
  for (let d = 1; d <= days; d++) {
    const iso = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    cells += `<button type="button" data-day="${iso}" class="${iso === hidden.value ? 'sel' : ''} ${iso === today ? 'today' : ''}">${d}</button>`;
  }
  pop.innerHTML = `<div class="df-head">
      <button type="button" data-nav="-1" aria-label="Mês anterior">‹</button>
      <b>${MONTHS[m]} de ${y}</b>
      <button type="button" data-nav="1" aria-label="Próximo mês">›</button></div>
    <div class="df-week">${WEEK_SHORT.map((w) => `<span>${w}</span>`).join('')}</div>
    <div class="df-days">${cells}</div>
    <div class="df-foot"><button type="button" data-today>Hoje</button><button type="button" data-clear>Limpar</button></div>`;
  pop.dataset.ym = `${y}-${m}`;
}
function openCalendar(wrap) {
  $$('.df-pop').forEach((p) => { if (!wrap.contains(p)) p.hidden = true; });
  const pop = $('.df-pop', wrap);
  const v = $('input[type=hidden]', wrap).value || todayISO();
  renderCalendar(wrap, [Number(v.slice(0, 4)), Number(v.slice(5, 7)) - 1]);
  pop.hidden = false;
  const r = wrap.getBoundingClientRect();
  pop.classList.toggle('up', window.innerHeight - r.bottom < 320 && r.top > 320);
}
document.addEventListener('input', (e) => {
  const t = e.target.closest('.df-text');
  if (!t) return;
  const digits = t.value.replace(/\D/g, '').slice(0, 8);
  let out = digits.slice(0, 2);
  if (digits.length > 2) out += '/' + digits.slice(2, 4);
  if (digits.length > 4) out += '/' + digits.slice(4);
  t.value = out;
  const wrap = t.closest('.datefield');
  const hidden = $('input[type=hidden]', wrap);
  const iso = brToIso(out);
  if (iso) setDateValue(hidden, iso);
  else if (!out) setDateValue(hidden, '');
  else hidden.value = ''; // data incompleta: não é salva
});
document.addEventListener('focusout', (e) => {
  const t = e.target.closest && e.target.closest('.df-text');
  if (!t) return;
  const wrap = t.closest('.datefield');
  wrap.classList.toggle('df-invalid', !!t.value && !brToIso(t.value));
});
document.addEventListener('click', (e) => {
  const wrap = e.target.closest('.datefield');
  if (!wrap) { $$('.df-pop').forEach((p) => { p.hidden = true; }); return; }
  const pop = $('.df-pop', wrap);
  const hidden = $('input[type=hidden]', wrap);
  if (e.target.closest('.df-btn') || (e.target.closest('.df-text') && pop.hidden)) {
    if (e.target.closest('.df-btn') && !pop.hidden) { pop.hidden = true; return; }
    openCalendar(wrap); return;
  }
  const nav = e.target.closest('[data-nav]');
  if (nav) {
    const [y, m] = pop.dataset.ym.split('-').map(Number);
    const d = new Date(y, m + Number(nav.dataset.nav), 1);
    renderCalendar(wrap, [d.getFullYear(), d.getMonth()]); return;
  }
  const day = e.target.closest('[data-day]');
  if (day) { pop.hidden = true; setDateValue(hidden, day.dataset.day); return; }
  if (e.target.closest('[data-today]')) { pop.hidden = true; setDateValue(hidden, todayISO()); return; }
  if (e.target.closest('[data-clear]')) { pop.hidden = true; setDateValue(hidden, ''); }
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') $$('.df-pop').forEach((p) => { p.hidden = true; });
});

/* ════════════════ Menu de ações (⋮) ════════════════ */

function menu(items) {
  return `<div class="menu-wrap">
    <button class="icon-btn" data-action="toggle-menu" aria-label="Mais ações">${ic('dots')}</button>
    <div class="menu" role="menu">${items.filter(Boolean).map((it) => it === '-' ? '<hr>' :
      `<button role="menuitem" class="${it.danger ? 'danger' : ''}" ${Object.entries(it.data || {}).map(([k, v]) => `data-${k}="${esc(v)}"`).join(' ')}>${it.icon ? ic(it.icon) : ''}${esc(it.label)}</button>`).join('')}</div>
  </div>`;
}
document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-action="toggle-menu"]');
  $$('.menu.open').forEach((m) => { if (!t || m !== t.nextElementSibling) m.classList.remove('open'); });
  if (t) {
    e.stopPropagation();
    const m = t.nextElementSibling;
    m.classList.toggle('open');
    const r = t.getBoundingClientRect();
    m.classList.toggle('up', window.innerHeight - r.bottom < 260);
  }
});

/* ════════════════ Editor de texto rico ════════════════ */

const PASTE_TAGS = { B: 'b', STRONG: 'b', I: 'i', EM: 'i', U: 'u', S: 's', P: 'p', DIV: 'p', H1: 'h3', H2: 'h3', H3: 'h3', H4: 'h3', H5: 'h3', H6: 'h3', UL: 'ul', OL: 'ol', LI: 'li', BLOCKQUOTE: 'blockquote', BR: 'br', HR: 'hr', A: 'a', MARK: 'mark' };
function cleanPastedHtml(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const walk = (node) => {
    let out = '';
    node.childNodes.forEach((n) => {
      if (n.nodeType === 3) { out += esc(n.textContent); return; }
      if (n.nodeType !== 1) return;
      if (['SCRIPT', 'STYLE', 'META', 'TITLE', 'HEAD'].includes(n.tagName)) return;
      let inner = walk(n);
      const st = n.getAttribute('style') || '';
      let tag = PASTE_TAGS[n.tagName];
      if (tag === 'b' && /font-weight:\s*(normal|400)/.test(st)) tag = null;
      if (!tag && n.tagName === 'SPAN') {
        if (/font-style:\s*italic/.test(st)) inner = `<i>${inner}</i>`;
        if (/font-weight:\s*(bold|[6-9]00)/.test(st)) inner = `<b>${inner}</b>`;
        if (/text-decoration[^;]*underline/.test(st)) inner = `<u>${inner}</u>`;
      }
      if (!tag) { out += inner; return; }
      if (tag === 'br' || tag === 'hr') { out += `<${tag}>`; return; }
      if (tag === 'a') { const h = n.getAttribute('href') || ''; out += /^https?:/i.test(h) ? `<a href="${esc(h)}">${inner}</a>` : inner; return; }
      out += `<${tag}>${inner}</${tag}>`;
    });
    return out;
  };
  return walk(doc.body);
}

function createEditor(host, { html = '', placeholder = '', minHeight = 260, scenes = false } = {}) {
  host.classList.add('editor');
  host.innerHTML = `
    <div class="ed-toolbar" role="toolbar">
      <button type="button" data-cmd="bold" title="Negrito (Ctrl+B)"><b>B</b></button>
      <button type="button" data-cmd="italic" title="Itálico (Ctrl+I)"><i>I</i></button>
      <button type="button" data-cmd="underline" title="Sublinhado (Ctrl+U)"><u>S</u></button>
      <span class="ed-sep"></span>
      ${scenes ? '<button type="button" data-cmd="scene" class="ed-wide" title="Inserir nova cena">+ Cena</button>' : ''}
      <button type="button" data-cmd="h3" class="ed-wide" title="Título / cabeçalho de cena">Título</button>
      <button type="button" data-cmd="blockquote" class="ed-wide" title="Destacar como fala">${scenes ? 'Fala' : 'Destaque'}</button>
      <button type="button" data-cmd="p" class="ed-wide" title="Texto normal">Texto</button>
      <span class="ed-sep"></span>
      <button type="button" data-cmd="insertUnorderedList" title="Lista com marcadores">• Lista</button>
      <button type="button" data-cmd="insertOrderedList" title="Lista numerada">1. Lista</button>
      <button type="button" data-cmd="mark" title="Marca-texto">▍Marcar</button>
      <button type="button" data-cmd="hr" title="Linha separadora">―</button>
      <button type="button" data-cmd="link" title="Inserir link">${ic('link')}</button>
      <span class="ed-sep"></span>
      <button type="button" data-cmd="removeFormat" title="Limpar formatação">⌫ Limpar</button>
    </div>
    <div class="ed-area rich" contenteditable="true" spellcheck="true" style="min-height:${minHeight}px" data-placeholder="${esc(placeholder)}"></div>`;
  const area = $('.ed-area', host);
  area.innerHTML = html || '';
  const listeners = [];
  const changed = () => { area.classList.toggle('is-empty', !area.textContent.trim() && !area.querySelector('li,hr')); listeners.forEach((f) => f()); };
  changed();

  const blockOf = () => {
    const sel = getSelection();
    if (!sel.rangeCount) return null;
    let n = sel.anchorNode;
    while (n && n !== area) { if (n.nodeType === 1 && /^(H3|BLOCKQUOTE|P|LI)$/.test(n.tagName)) return n; n = n.parentNode; }
    return null;
  };
  const refresh = () => {
    $$('[data-cmd]', host).forEach((b) => {
      const c = b.dataset.cmd;
      let on = false;
      try {
        if (['bold', 'italic', 'underline', 'insertUnorderedList', 'insertOrderedList'].includes(c)) on = document.queryCommandState(c);
        if (c === 'h3' || c === 'blockquote') { const bl = blockOf(); on = !!bl && bl.closest(c.toUpperCase()) !== null; }
      } catch { /* noop */ }
      b.classList.toggle('on', on);
    });
  };

  host.addEventListener('mousedown', (e) => { if (e.target.closest('[data-cmd]')) e.preventDefault(); });
  host.addEventListener('click', (e) => {
    const b = e.target.closest('[data-cmd]');
    if (!b) return;
    area.focus();
    const c = b.dataset.cmd;
    document.execCommand('styleWithCSS', false, false);
    if (c === 'h3' || c === 'blockquote') {
      const bl = blockOf();
      const inside = bl && bl.closest(c.toUpperCase());
      document.execCommand('formatBlock', false, inside ? 'p' : c);
    } else if (c === 'p') {
      document.execCommand('formatBlock', false, 'p');
    } else if (c === 'scene') {
      const n = area.querySelectorAll('h3').length + 1;
      document.execCommand('insertHTML', false, `<h3>Cena ${n}</h3><p><br></p>`);
    } else if (c === 'hr') {
      document.execCommand('insertHorizontalRule');
    } else if (c === 'mark') {
      const sel = getSelection();
      if (sel.rangeCount && !sel.isCollapsed) {
        const markEl = sel.anchorNode && (sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentNode).closest('mark');
        if (markEl && area.contains(markEl)) { markEl.replaceWith(...markEl.childNodes); }
        else {
          const frag = sel.getRangeAt(0).cloneContents();
          const tmp = document.createElement('div'); tmp.appendChild(frag);
          document.execCommand('insertHTML', false, `<mark>${tmp.innerHTML}</mark>`);
        }
      }
    } else if (c === 'link') {
      const sel = getSelection();
      const saved = sel.rangeCount ? sel.getRangeAt(0).cloneRange() : null;
      askText({ title: 'Inserir link', label: 'Endereço do link', placeholder: 'https://…', confirm: 'Inserir link' }).then((url) => {
        if (!url || !saved) return;
        area.focus();
        const s2 = getSelection(); s2.removeAllRanges(); s2.addRange(saved);
        const href = /^https?:\/\//i.test(url) ? url : 'https://' + url;
        if (saved.collapsed) document.execCommand('insertHTML', false, `<a href="${esc(href)}">${esc(url)}</a>`);
        else document.execCommand('createLink', false, href);
        changed();
      });
    } else if (c === 'removeFormat') {
      document.execCommand('removeFormat');
      document.execCommand('formatBlock', false, 'p');
    } else {
      document.execCommand(c);
    }
    changed(); refresh();
  });
  area.addEventListener('paste', (e) => {
    const cd = e.clipboardData;
    if (!cd) return;
    e.preventDefault();
    const h = cd.getData('text/html');
    if (h) document.execCommand('insertHTML', false, cleanPastedHtml(h));
    else {
      const t = cd.getData('text/plain');
      document.execCommand('insertHTML', false, t.split(/\r?\n/).map((l) => (l.trim() ? `<p>${esc(l)}</p>` : '<p><br></p>')).join(''));
    }
  });
  area.addEventListener('input', changed);
  area.addEventListener('keyup', refresh);
  area.addEventListener('mouseup', refresh);
  area.addEventListener('focus', () => { try { document.execCommand('defaultParagraphSeparator', false, 'p'); } catch { /* noop */ } });

  return {
    getHTML: () => (area.textContent.trim() || area.querySelector('li,hr') ? area.innerHTML : ''),
    onChange: (f) => listeners.push(f),
    focus: () => area.focus(),
  };
}

/* ════════════════ Imagens (logotipo) ════════════════ */

function readLogo(file) {
  return new Promise((resolve, reject) => {
    if (!/^image\/(png|jpeg|webp|gif|svg\+xml)$/.test(file.type)) return reject(new Error('Envie uma imagem PNG, JPG, WebP ou SVG.'));
    const fr = new FileReader();
    fr.onload = () => {
      const img = new Image();
      img.onload = () => {
        const max = 256;
        const scale = Math.min(1, max / Math.max(img.width || max, img.height || max));
        const w = Math.max(1, Math.round((img.width || max) * scale)), h = Math.max(1, Math.round((img.height || max) * scale));
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        c.getContext('2d').drawImage(img, 0, 0, w, h);
        resolve(c.toDataURL('image/png'));
      };
      img.onerror = () => reject(new Error('Não foi possível ler a imagem.'));
      img.src = fr.result;
    };
    fr.readAsDataURL(file);
  });
}

/* ════════════════ Compartilhamento ════════════════ */

const SHARE_LABEL = {
  global: { title: 'Link geral do videomaker', desc: 'Reúne os roteiros de vídeo liberados para produção de todos os clientes (planejamentos ativos).', who: 'profissional' },
  client: { title: 'Link do videomaker — cliente', desc: 'Reúne os roteiros de vídeo liberados para produção deste cliente.', who: 'profissional' },
  planning: { title: 'Link do videomaker — planejamento', desc: 'Reúne os roteiros de vídeo liberados para produção deste planejamento.', who: 'profissional' },
  script: { title: 'Link do videomaker — atividade', desc: 'Mostra somente esta atividade, com roteiro, referência, datas e instruções.', who: 'profissional' },
  approval_planning: { title: 'Link de aprovação do cliente', desc: 'O cliente vê tudo o que foi enviado para aprovação neste planejamento e pode aprovar ou pedir ajustes.', who: 'cliente' },
  approval_script: { title: 'Link de aprovação desta atividade', desc: 'O cliente vê somente esta atividade e pode aprovar ou pedir ajustes.', who: 'cliente' },
};
async function openShare(kind, id, name) {
  let info;
  try { info = await api('GET', `/api/share/${kind}/${id}`); } catch (e) { return toast(e.message, 'err'); }
  const L = SHARE_LABEL[kind];
  openModal({
    title: L.title, size: 'modal-md',
    body: `<div class="share-box">
      ${name ? `<p class="share-name">${esc(name)}</p>` : ''}
      <p class="muted small">${esc(L.desc)} ${L.who === 'cliente' ? 'Não precisa de login. O cliente só consegue aprovar ou pedir ajustes, nunca editar.' : 'Quem receber o link apenas visualiza: não precisa de login e não consegue editar nada.'}</p>
      <div class="share-url ${info.enabled ? '' : 'disabled'}">
        <input readonly value="${esc(location.origin + info.path)}" aria-label="Link público">
        <button class="btn btn-primary btn-sm" data-s="copy">${ic('copy')} Copiar</button>
        <a class="btn btn-ghost btn-sm" data-s="open" href="${esc(info.path)}" target="_blank" rel="noopener">${ic('ext')} Abrir</a>
      </div>
      <label class="switch-row">
        <span class="switch"><input type="checkbox" data-s="toggle" ${info.enabled ? 'checked' : ''}><span></span></span>
        <span><b data-s="state">${info.enabled ? 'Link ativo' : 'Link desativado'}</b><small>Desativado, o link deixa de abrir imediatamente.</small></span>
      </label>
      <div class="share-regen">
        <div><b>Gerar novo link</b><small>O link atual para de funcionar e um novo endereço é criado.</small></div>
        <button class="btn btn-ghost btn-sm" data-s="regen">Gerar novo link</button>
      </div>
      <p class="muted small note">Cada link é independente: desativar este não afeta os demais links (cliente, planejamento ou geral).</p>
    </div>`,
    onMount: (m) => {
      const input = $('input[readonly]', m.el);
      const set = (inf) => {
        info = inf;
        input.value = location.origin + inf.path;
        $('[data-s="open"]', m.el).href = inf.path;
        $('.share-url', m.el).classList.toggle('disabled', !inf.enabled);
        $('[data-s="toggle"]', m.el).checked = inf.enabled;
        $('[data-s="state"]', m.el).textContent = inf.enabled ? 'Link ativo' : 'Link desativado';
      };
      $('[data-s="copy"]', m.el).addEventListener('click', async () => {
        if (!info.enabled) return toast('Ative o link antes de copiar.', 'err');
        await copyText(input.value); toast('Link copiado! É só colar no WhatsApp.');
      });
      $('[data-s="toggle"]', m.el).addEventListener('change', async (e) => {
        try { set(await api('POST', `/api/share/${kind}/${id}`, { action: e.target.checked ? 'enable' : 'disable' })); toast(info.enabled ? 'Link ativado.' : 'Link desativado.'); refreshQuiet(); }
        catch (err) { toast(err.message, 'err'); e.target.checked = !e.target.checked; }
      });
      $('[data-s="regen"]', m.el).addEventListener('click', async () => {
        if (!await confirmDialog({ title: 'Gerar novo link?', message: 'O link atual deixará de funcionar para quem já o recebeu. Será preciso enviar o novo link.', confirm: 'Gerar novo link' })) return;
        try { set(await api('POST', `/api/share/${kind}/${id}`, { action: 'regenerate' })); toast('Novo link gerado.'); refreshQuiet(); }
        catch (err) { toast(err.message, 'err'); }
      });
      input.addEventListener('focus', () => input.select());
    },
  });
}
async function quickCopy(prefix, token, enabled, kind, id, name) {
  if (enabled === '0' || enabled === 0 || enabled === false) {
    toast('Este link está desativado.', 'err');
    return openShare(kind, id, name);
  }
  await copyText(shareUrl(prefix, token));
  toast(prefix === 'ap' || prefix === 'ai' ? 'Link de aprovação copiado! É só mandar para o cliente.' : 'Link copiado!');
}

/* ════════════════ Formulários: cliente e planejamento ════════════════ */

const COLORS = ['#0a6cd6', '#0e9f6e', '#e3a008', '#e02424', '#7e3af2', '#0b1220', '#ff5a1f', '#0694a2'];

function clientForm(client) {
  const c = client || {};
  let logo = c.logo || null;
  const m = openModal({
    title: client ? 'Editar cliente' : 'Novo cliente', size: 'modal-md',
    body: `<form id="cf" class="form-grid" novalidate>
      <div class="logo-field">
        <div class="logo-prev" id="lp"></div>
        <div>
          <label class="btn btn-ghost btn-sm">Enviar logotipo<input type="file" accept="image/*" hidden id="lf"></label>
          <button type="button" class="btn btn-link btn-sm" id="lr">Remover</button>
          <p class="muted small">PNG, JPG ou SVG. A imagem é ajustada automaticamente.</p>
        </div>
      </div>
      <label class="field span2"><span>Nome do cliente *</span><input name="name" maxlength="120" required value="${esc(c.name || '')}" placeholder="Ex.: Microgem Informática"></label>
      <div class="field span2"><span>Cor de identificação</span>
        <div class="swatches">${COLORS.map((col) => `<button type="button" class="sw ${col === (c.color || COLORS[0]) ? 'on' : ''}" data-col="${col}" style="--c:${col}" aria-label="Cor ${col}"></button>`).join('')}
        <input type="color" name="color" value="${esc(c.color || COLORS[0])}" aria-label="Outra cor"></div>
      </div>
      <label class="field"><span>Responsável</span><input name="contact_name" value="${esc(c.contact_name || '')}" placeholder="Nome do contato"></label>
      <label class="field"><span>Telefone / WhatsApp</span><input name="contact_phone" value="${esc(c.contact_phone || '')}" placeholder="(00) 00000-0000"></label>
      <label class="field"><span>E-mail</span><input name="contact_email" type="email" value="${esc(c.contact_email || '')}" placeholder="contato@cliente.com"></label>
      <label class="field"><span>Instagram</span><input name="instagram" value="${esc(c.instagram || '')}" placeholder="@cliente"></label>
      <label class="field span2"><span>Observações</span><textarea name="notes" rows="3" placeholder="Informações úteis sobre o cliente, identidade visual, pastas…">${esc(c.notes || '')}</textarea></label>
      <p class="form-error span2" hidden></p>
    </form>`,
    footer: `<button class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-primary" form="cf" type="submit">${client ? 'Salvar alterações' : 'Adicionar cliente'}</button>`,
    onMount: (mm) => {
      const f = $('#cf', mm.el);
      const paint = () => { $('#lp', mm.el).innerHTML = logo ? `<img src="${esc(logo)}" alt="">` : `<span>${ic('plus')}</span>`; $('#lr', mm.el).hidden = !logo; };
      paint();
      $('#lf', mm.el).addEventListener('change', async (e) => {
        const file = e.target.files[0]; if (!file) return;
        try { logo = await readLogo(file); paint(); } catch (err) { toast(err.message, 'err'); }
      });
      $('#lr', mm.el).addEventListener('click', () => { logo = null; paint(); });
      $$('.sw', mm.el).forEach((b) => b.addEventListener('click', () => {
        $$('.sw', mm.el).forEach((x) => x.classList.remove('on')); b.classList.add('on'); f.color.value = b.dataset.col;
      }));
      f.addEventListener('submit', async (e) => {
        e.preventDefault();
        const body = Object.fromEntries(new FormData(f));
        delete body[''];
        body.logo = logo;
        try {
          const saved = client ? await api('PUT', `/api/clients/${client.id}`, body) : await api('POST', '/api/clients', body);
          mm.close();
          toast(client ? 'Cliente atualizado.' : 'Cliente adicionado.');
          if (client) render(); else location.hash = `#/clientes/${saved.id}`;
        } catch (err) { const el = $('.form-error', f); el.textContent = err.message; el.hidden = false; }
      });
    },
  });
  return m;
}

async function planningForm(planning, presetClientId) {
  let clients;
  try { clients = await api('GET', '/api/clients'); } catch (e) { return toast(e.message, 'err'); }
  if (!clients.length) { toast('Cadastre um cliente antes de criar um planejamento.', 'err'); return clientForm(); }
  const p = planning || {};
  const cid = p.client_id || presetClientId || '';
  const now = new Date();
  const nextMonth = `${now.getFullYear() + (now.getMonth() === 11 ? 1 : 0)}-${String((now.getMonth() + 1) % 12 + 1).padStart(2, '0')}`;
  openModal({
    title: planning ? 'Editar planejamento' : 'Novo planejamento', size: 'modal-md',
    body: `<form id="pf" class="form-grid" novalidate>
      <label class="field span2"><span>Cliente *</span>
        <select name="client_id" required>${clients.map((c) => `<option value="${c.id}" ${c.id === cid ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
      ${planning ? '' : `<div class="field span2"><span>Mês de referência <small class="muted">(preenche nome e período)</small></span>
        <div class="two"><select name="_m" aria-label="Mês">${MONTHS.map((mn, i) => `<option value="${i + 1}" ${i + 1 === Number(nextMonth.slice(5)) ? 'selected' : ''}>${mn}</option>`).join('')}</select>
        <select name="_y" aria-label="Ano">${[0, 1, 2].map((k) => now.getFullYear() - 1 + k).map((y) => `<option ${y === Number(nextMonth.slice(0, 4)) ? 'selected' : ''}>${y}</option>`).join('')}</select></div></div>`}
      <label class="field span2"><span>Nome do planejamento *</span><input name="name" maxlength="120" required value="${esc(p.name || '')}" placeholder="Ex.: Janeiro 2027"></label>
      <div class="field"><span>Início do período</span>${dateField({ name: 'start_date', value: p.start_date, label: 'Início do período' })}</div>
      <div class="field"><span>Fim do período</span>${dateField({ name: 'end_date', value: p.end_date, label: 'Fim do período' })}</div>
      <p class="form-error span2" hidden></p>
    </form>`,
    footer: `<button class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-primary" form="pf" type="submit">${planning ? 'Salvar alterações' : 'Criar planejamento'} →</button>`,
    onMount: (mm) => {
      const f = $('#pf', mm.el);
      const fillMonth = () => {
        if (!f._m) return;
        const y = Number(f._y.value), mo = Number(f._m.value);
        const last = new Date(y, mo, 0).getDate();
        f.name.value = `${MONTHS[mo - 1]} ${y}`;
        setDateValue(f.start_date, `${y}-${String(mo).padStart(2, '0')}-01`);
        setDateValue(f.end_date, `${y}-${String(mo).padStart(2, '0')}-${last}`);
      };
      if (f._m) { fillMonth(); f._m.addEventListener('change', fillMonth); f._y.addEventListener('change', fillMonth); }
      f.addEventListener('submit', async (e) => {
        e.preventDefault();
        const badDate = $$('.df-text', f).find((t) => t.value && !brToIso(t.value));
        if (badDate) { const el = $('.form-error', f); el.textContent = `Data inválida em "${badDate.getAttribute('aria-label')}". Use o formato dd/mm/aaaa.`; el.hidden = false; return; }
        const body = Object.fromEntries(new FormData(f));
        delete body._m; delete body._y;
        try {
          const saved = planning ? await api('PUT', `/api/plannings/${planning.id}`, body) : await api('POST', '/api/plannings', body);
          mm.close();
          toast(planning ? 'Planejamento atualizado.' : 'Planejamento criado. Agora adicione as atividades.');
          if (planning) render(); else location.hash = `#/planejamentos/${saved.id}`;
        } catch (err) { const el = $('.form-error', f); el.textContent = err.message; el.hidden = false; }
      });
    },
  });
}

/* ════════════════ Etapas e tipos ════════════════ */

const KIND = {
  video: { label: 'Vídeo', long: 'Roteiro de vídeo', icon: 'video', plural: 'Vídeos' },
  estatico: { label: 'Criativo', long: 'Criativo para redes', icon: 'image', plural: 'Criativos' },
  banner: { label: 'Banner', long: 'Banner', icon: 'banner', plural: 'Banners' },
  layout: { label: 'Layout', long: 'Layout de site', icon: 'layout', plural: 'Layouts' },
};
const FORMAT_LABEL = { imagem: 'Imagem única', video_criativo: 'Vídeo', reels: 'Reels', stories: 'Stories', tiktok: 'TikTok', youtube: 'YouTube', feed: 'Feed', carrossel: 'Carrossel', outro: 'Outro',
  site: 'Site', redes: 'Redes sociais', impresso: 'Impresso', email: 'E-mail marketing', landing: 'Landing page', loja: 'Loja virtual' };
const FORMATS = {
  video: ['reels', 'stories', 'tiktok', 'youtube', 'outro'],
  estatico: ['imagem', 'carrossel', 'video_criativo'],
  banner: ['site', 'redes', 'impresso', 'email', 'outro'],
  layout: ['site', 'landing', 'loja', 'outro'],
};
const hasFiles = (kind) => kind === 'estatico' || kind === 'banner';
const STAGE = {
  rascunho: { label: 'Conteúdo em criação', short: 'Rascunho', col: 'conteudo', tone: 'gray' },
  ajustes: { label: 'Cliente solicitou ajustes no conteúdo', short: 'Ajustes solicitados', col: 'conteudo', tone: 'orange' },
  aprovacao: { label: 'Aguardando aprovação do cliente', short: 'Com o cliente', col: 'cliente', tone: 'blue' },
  producao: { label: 'Em produção', short: 'Produção', col: 'producao', tone: 'violet' },
  ajustes_arte: { label: 'Cliente solicitou ajustes na arte', short: 'Ajustes solicitados', col: 'producao', tone: 'orange' },
  aprovacao_arte: { label: 'Arte aguardando aprovação do cliente', short: 'Arte com o cliente', col: 'arte', tone: 'blue' },
  concluido: { label: 'Concluído', short: 'Concluído', col: 'concluido', tone: 'green' },
};
const COLUMNS = [
  { id: 'conteudo', title: 'Conteúdo', hint: 'Em criação ou com ajustes solicitados' },
  { id: 'cliente', title: 'Com o cliente', hint: 'Textos, roteiros e layouts em aprovação' },
  { id: 'producao', title: 'Produção', hint: 'Gravação, artes e banners' },
  { id: 'arte', title: 'Aprovação final', hint: 'Arte, banner ou vídeo com o cliente' },
  { id: 'concluido', title: 'Concluído', hint: 'Aprovado e finalizado' },
];
// Rótulos que mudam conforme o tipo
function stageInfo(s) {
  const k = s.kind;
  if (s.stage === 'aprovacao_arte') {
    if (k === 'video') return { label: 'Vídeo final aguardando aprovação do cliente', short: 'Vídeo com o cliente', tone: 'blue' };
    if (k === 'banner') return { label: 'Material aguardando aprovação do cliente', short: 'Com o cliente', tone: 'blue' };
  }
  if (s.stage === 'ajustes_arte') {
    if (k === 'video') return { label: 'Cliente solicitou ajustes no vídeo', short: 'Ajustes solicitados', tone: 'orange' };
    if (k === 'banner') return { label: 'Cliente solicitou ajustes no material', short: 'Ajustes solicitados', tone: 'orange' };
  }
  if (s.stage === 'ajustes' && k === 'video') return { label: 'Cliente solicitou ajustes no roteiro', short: 'Ajustes solicitados', tone: 'orange' };
  if (s.stage === 'ajustes' && k === 'layout') return { label: 'Cliente solicitou ajustes no layout', short: 'Ajustes solicitados', tone: 'orange' };
  if (s.stage === 'rascunho' && k === 'layout') return { label: 'Layout em preparação', short: 'Rascunho', tone: 'gray' };
  if (s.stage === 'producao' && k === 'banner') return { label: 'Em produção · suba o material', short: 'Produção', tone: 'violet' };
  return STAGE[s.stage];
}
function phaseName(phase, kind) {
  if (phase === 'arte') {
    if (kind === 'video') return { o: 'o vídeo final', no: 'no vídeo final', de: 'o vídeo final de' };
    if (kind === 'banner') return { o: 'o material', no: 'no material', de: 'o material de' };
    return { o: 'a arte', no: 'na arte', de: 'a arte de' };
  }
  if (kind === 'video') return { o: 'o roteiro', no: 'no roteiro', de: 'o roteiro de' };
  if (kind === 'layout') return { o: 'o layout', no: 'no layout', de: 'o layout de' };
  return { o: 'o conteúdo', no: 'no conteúdo', de: 'o conteúdo de' };
}
const sentToClient = (s) => s.stage !== 'rascunho' && (!!s.needs_approval || ['aprovacao_arte', 'ajustes_arte'].includes(s.stage) || (s.approvals || []).some((a) => a.phase === 'arte'));

const outputsLabel = (o) => (o ? String(o).split(',').map((x) => (x === 'feed' ? 'Feed' : 'Stories')).join(' + ') : '');
const kindChip = (s) => `<span class="kchip k-${s.kind}">${ic(KIND[s.kind].icon)}${esc(KIND[s.kind].label)}${s.format ? ' · ' + esc(FORMAT_LABEL[s.format] || s.format) : ''}${s.outputs ? ' · ' + esc(outputsLabel(s.outputs)) : ''}</span>`;
const stageBadge = (s) => `<span class="sbadge t-${stageInfo(s).tone}">${esc(stageInfo(s).short)}</span>`;
function prodLabel(s) {
  if (s.kind === 'video' && s.stage === 'producao') return STATUS[s.status].short;
  if (hasFiles(s.kind) && s.stage === 'producao') {
    const n = s.creative_count;
    return n ? `${n} arquivo${n > 1 ? 's' : ''} · enviar ao cliente` : s.kind === 'banner' ? 'Subir o material' : 'Subir as artes';
  }
  return '';
}
const coverUrl = (id) => `/api/creatives/${id}/file`;

// Qual ação leva a atividade para a coluna escolhida no quadro
function transitionFor(s, col) {
  const from = s.stage;
  const k = s.kind;
  if (STAGE[from].col === col) return null;
  const confirmApproved = (what) => ({ action: 'aprovar_manual', confirm: `Marcar ${what} pelo cliente (ex.: aprovou pelo WhatsApp)?`, msg: 'Aprovação registrada.' });

  if (k === 'banner') {
    if (col === 'arte' && ['producao', 'ajustes_arte'].includes(from)) return { action: 'enviar_arte', msg: 'Material enviado ao cliente. Compartilhe o link de aprovação.' };
    if (col === 'producao' && from === 'aprovacao_arte') return { action: 'cancelar_arte', msg: 'Envio cancelado.' };
    if (col === 'producao' && from === 'concluido') return { action: 'reabrir', msg: 'Atividade reaberta.' };
    if (col === 'concluido' && ['aprovacao_arte', 'ajustes_arte'].includes(from)) return confirmApproved('o material como aprovado');
    if (col === 'conteudo' || col === 'cliente') return { error: 'Banners não têm etapa de conteúdo: suba o material e envie para a aprovação final.' };
    return { error: 'O banner é concluído quando o cliente aprova o material.' };
  }
  if (k === 'layout') {
    if (col === 'cliente' && ['rascunho', 'ajustes'].includes(from)) return { action: 'enviar_aprovacao', msg: 'Layout enviado ao cliente. Compartilhe o link de aprovação.' };
    if (col === 'conteudo' && from === 'aprovacao') return { action: 'cancelar_envio', msg: 'Envio cancelado.' };
    if (col === 'conteudo' && from === 'concluido') return { action: 'reabrir', msg: 'Atividade reaberta.' };
    if (col === 'concluido' && ['aprovacao', 'ajustes'].includes(from)) return confirmApproved('o layout como aprovado');
    return { error: 'Layouts vão de Conteúdo para Com o cliente e, aprovados, para Concluído.' };
  }

  const isStatic = k === 'estatico';
  if (col === 'cliente') {
    if (['rascunho', 'ajustes'].includes(from)) return { action: 'enviar_aprovacao', msg: 'Conteúdo enviado ao cliente. Compartilhe o link de aprovação.' };
    return { error: 'Somente conteúdos em criação podem ser enviados ao cliente.' };
  }
  if (col === 'producao') {
    if (['rascunho', 'ajustes'].includes(from) && !isStatic && !s.needs_approval) return { action: 'liberar_producao', msg: 'Liberado para produção.' };
    if (['rascunho', 'ajustes'].includes(from) && !isStatic) return { action: 'liberar_producao', confirm: 'Liberar para produção sem a aprovação do cliente?', msg: 'Liberado para produção.' };
    if (['aprovacao', 'ajustes'].includes(from)) return confirmApproved('o conteúdo como aprovado');
    if (from === 'aprovacao_arte') return { action: 'cancelar_arte', msg: 'Envio cancelado.' };
    if (from === 'concluido') return { action: 'reabrir', msg: 'Atividade reaberta.' };
    if (isStatic && from === 'rascunho') return { error: 'Criativos estáticos precisam da aprovação do cliente antes da produção.' };
  }
  if (col === 'conteudo') {
    if (from === 'aprovacao') return { action: 'cancelar_envio', msg: 'Envio cancelado. O conteúdo voltou para criação.' };
    if (['producao', 'concluido', 'ajustes_arte'].includes(from)) return { action: 'voltar_conteudo', confirm: 'Voltar esta atividade para a fase de conteúdo? Ela precisará ser aprovada de novo.', msg: 'Atividade voltou para conteúdo.' };
  }
  if (col === 'arte') {
    if (!isStatic) {
      if (!['producao', 'ajustes_arte', 'concluido'].includes(from)) return { error: 'O vídeo vai para aprovação final depois da produção.' };
      if (!s.video_url) return { error: 'Abra a atividade e cole o link do vídeo finalizado (Google Drive) antes de enviar ao cliente.' };
      return { action: 'enviar_arte', msg: 'Vídeo enviado ao cliente. Compartilhe o link de aprovação.' };
    }
    if (['producao', 'ajustes_arte'].includes(from)) return { action: 'enviar_arte', msg: 'Artes enviadas ao cliente.' };
    return { error: 'A arte só pode ir para o cliente depois que o conteúdo for aprovado e as artes enviadas.' };
  }
  if (col === 'concluido') {
    if (from === 'producao' && !isStatic) return { action: 'concluir', msg: 'Atividade concluída.' };
    if (['aprovacao_arte', 'ajustes_arte'].includes(from)) return confirmApproved(isStatic ? 'a arte como aprovada' : 'o vídeo como aprovado');
    if (isStatic) return { error: 'O criativo é concluído quando o cliente aprova a arte.' };
    return { error: 'Libere para produção antes de concluir.' };
  }
  return { error: 'Essa mudança não é possível nesta etapa.' };
}
async function runTransition(s, t) {
  if (!t) return false;
  if (t.error) { toast(t.error, 'err'); return false; }
  if (t.confirm && !await confirmDialog({ title: 'Confirmar mudança', message: esc(t.confirm), confirm: 'Confirmar' })) return false;
  await api('POST', `/api/scripts/${s.id}/stage`, { action: t.action });
  toast(t.msg);
  return true;
}

/* ════════════════ Barra lateral ════════════════ */

async function renderSidebar() {
  const host = $('#side-clients');
  if (!host) return;
  try {
    const clients = await api('GET', '/api/clients');
    const cur = (location.hash.match(/^#\/clientes\/([^/]+)/) || [])[1];
    host.innerHTML = clients.length
      ? clients.map((c) => `<a class="side-client ${c.id === cur ? 'on' : ''}" href="#/clientes/${c.id}">${avatar(c.logo, c.name, c.color, 'xs')}<span>${esc(c.name)}</span>${c.count_atrasado ? '<i class="dot-late" title="Prazos vencidos"></i>' : ''}</a>`).join('')
      : '<p class="side-empty">Nenhum cliente ainda.</p>';
  } catch { /* noop */ }
}
document.addEventListener('click', (e) => {
  if (e.target.closest('[data-action="toggle-side"]')) document.body.classList.toggle('side-open');
  else if (e.target.closest('.side a') || e.target.closest('.side-backdrop')) document.body.classList.remove('side-open');
});

/* ════════════════ Componentes ════════════════ */

const empty = (title, text, cta = '', icon = 'video') => `<div class="empty"><div class="empty-ico">${ic(icon)}</div><h3>${esc(title)}</h3><p>${esc(text)}</p>${cta}</div>`;

function stageBar(p) {
  const total = p.script_count;
  if (!total) return '<div class="sbar empty-bar"></div><span class="muted small">Nenhuma atividade ainda</span>';
  const seg = (n, cls, label) => (n ? `<i class="${cls}" style="flex:${n}" title="${n} ${label}"></i>` : '');
  return `<div class="sbar">${seg(p.stage_concluido, 't-green', 'concluídas')}${seg(p.stage_producao, 't-violet', 'em produção')}${seg(p.stage_aprovacao, 't-blue', 'com o cliente')}${seg(p.stage_ajustes, 't-orange', 'com ajustes')}${seg(p.stage_rascunho, 't-gray', 'em criação')}</div>
    <div class="sbar-legend">
      <span>${p.stage_concluido}/${total} concluídas</span>
      ${p.stage_aprovacao ? `<span class="c-blue">${p.stage_aprovacao} com o cliente</span>` : ''}
      ${p.stage_ajustes ? `<span class="c-orange">${p.stage_ajustes} com ajustes</span>` : ''}
      ${p.count_atrasado ? `<span class="c-red">${p.count_atrasado} atrasada${p.count_atrasado > 1 ? 's' : ''}</span>` : ''}
    </div>`;
}

function kindCounts(p) {
  const parts = [[p.video_count, 'vídeo', 'vídeos'], [p.static_count, 'estático', 'estáticos'], [p.banner_count, 'banner', 'banners'], [p.layout_count, 'layout', 'layouts']]
    .filter(([n]) => n).map(([n, a, b]) => `${n} ${n === 1 ? a : b}`);
  return parts.length ? parts.join(' · ') : 'Nenhuma atividade';
}

function planningCards(list, { showClient = true } = {}) {
  return `<div class="pgrid">${list.map((p) => `
    <article class="pcard ${p.archived ? 'is-archived' : ''}" style="--c:${esc(p.client_color || '#85712f')}">
      <a class="pcard-main" href="#/planejamentos/${p.id}">
        <div class="pcard-top">
          ${showClient ? avatar(p.client_logo, p.client_name, p.client_color, 'sm') : ''}
          <div class="pcard-t">
            ${showClient ? `<span class="pcard-client">${esc(p.client_name)}</span>` : ''}
            <b>${esc(p.name)}</b>
          </div>
          ${p.archived ? '<span class="sbadge t-gray">Arquivado</span>' : ''}
        </div>
        <div class="pcard-meta">${ic('cal')}${esc(period(p.start_date, p.end_date))}<span>·</span>${esc(kindCounts(p))}</div>
        ${stageBar(p)}
      </a>
      <div class="pcard-foot">
        <button class="btn btn-ghost btn-sm" data-action="copy" data-prefix="ap" data-token="${p.approval_token}" data-enabled="${p.approval_enabled}" data-kind="approval_planning" data-id="${p.id}" data-name="${esc(p.name)}">${ic('check')}Link de aprovação</button>
        ${menu([
          { label: 'Copiar link do videomaker', icon: 'video', data: { action: 'copy', prefix: 'p', token: p.share_token, enabled: p.share_enabled, kind: 'planning', id: p.id, name: p.name } },
          { label: 'Gerenciar links', icon: 'link', data: { action: 'share', kind: 'approval_planning', id: p.id, name: `${p.client_name} · ${p.name}` } },
          '-',
          { label: 'Editar planejamento', icon: 'edit', data: { action: 'edit-planning', id: p.id } },
          { label: p.archived ? 'Restaurar (desarquivar)' : 'Arquivar', icon: 'archive', data: { action: 'archive-planning', id: p.id, archived: p.archived ? '0' : '1' } },
          { label: 'Excluir planejamento', icon: 'trash', danger: true, data: { action: 'delete-planning', id: p.id, name: p.name } },
        ])}
      </div>
    </article>`).join('')}</div>`;
}

function activityRows(list, { showContext = true } = {}) {
  if (!list.length) return '';
  return `<div class="alist">${list.map((s) => {
    const dl = deadlineState({ ...s, status: s.stage === 'concluido' ? 'finalizado' : s.status });
    return `<div class="arow ${dl ? 'row-' + dl.cls : ''}">
      <a class="arow-main" href="#/atividade/${s.id}">
        ${s.cover_id ? `<img class="thumb" src="${coverUrl(s.cover_id)}" alt="" loading="lazy">` : `<span class="thumb thumb-ico k-${s.kind}">${ic(KIND[s.kind].icon)}</span>`}
        <span class="arow-t"><b>${esc(s.name)}</b><small>${kindChip(s)}${showContext ? ` <span class="ctx">${esc(s.client_name)} · ${esc(s.planning_name)}</span>` : ''}</small></span>
      </a>
      <div class="arow-d"><span class="m-label">Publicação</span>${esc(fmtDate(s.publish_date))}</div>
      <div class="arow-d"><span class="m-label">Prazo</span>${esc(fmtDate(s.deadline_date))}${dl ? `<span class="dl dl-${dl.cls}">${esc(dl.label)}</span>` : ''}</div>
      <div class="arow-s">${s.kind === 'video' && ['producao', 'concluido'].includes(s.stage) ? statusSelect(s) : stageBadge(s)}</div>
      <div class="row-actions">${cardMenu(s)}</div>
    </div>`;
  }).join('')}</div>`;
}

function cardMenu(s) {
  return menu([
    { label: 'Abrir atividade', icon: 'edit', data: { action: 'goto', href: `#/atividade/${s.id}` } },
    sentToClient(s) ? { label: 'Copiar link de aprovação', icon: 'check', data: { action: 'copy', prefix: 'ai', token: s.approval_token, enabled: s.approval_enabled, kind: 'approval_script', id: s.id, name: s.name } } : null,
    s.kind === 'video' ? { label: 'Copiar link do videomaker', icon: 'video', data: { action: 'copy', prefix: 'r', token: s.share_token, enabled: s.share_enabled, kind: 'script', id: s.id, name: s.name } } : null,
    '-',
    { label: 'Duplicar', icon: 'dup', data: { action: 'duplicate-script', id: s.id } },
    { label: 'Excluir', icon: 'trash', danger: true, data: { action: 'delete-script', id: s.id, name: s.name } },
  ]);
}

function boardCard(s) {
  const dl = deadlineState({ ...s, status: s.stage === 'concluido' ? 'finalizado' : s.status });
  const warn = s.stage === 'ajustes' || s.stage === 'ajustes_arte';
  const sub = warn ? `<span class="c-orange">✎ ${esc(stageInfo(s).short)}</span>` : prodLabel(s) ? `<span>${esc(prodLabel(s))}</span>` : '';
  return `<article class="bcard ${warn ? 'is-warn' : ''} ${dl ? 'is-' + dl.cls : ''}" draggable="true" data-id="${s.id}">
    ${s.cover_id ? `<img class="bcover" src="${coverUrl(s.cover_id)}" alt="" loading="lazy" draggable="false">` : ''}
    <div class="bcard-top">${kindChip(s)}${cardMenu(s)}</div>
    <a class="bcard-name" href="#/atividade/${s.id}" draggable="false">${esc(s.name)}</a>
    <div class="bcard-meta">
      <span title="Publicação">${ic('cal')}${esc(fmtDate(s.publish_date))}</span>
      ${dl ? `<span class="dl-${dl.cls}">${esc(dl.label)}</span>` : s.deadline_date && s.stage !== 'concluido' ? `<span title="Prazo">Prazo ${esc(fmtDate(s.deadline_date).slice(0, 5))}</span>` : ''}
    </div>
    ${sub ? `<div class="bcard-sub">${sub}</div>` : ''}
  </article>`;
}

/* ════════════════ Telas ════════════════ */

const ui = {
  clientsQ: '',
  plannings: { tab: 'planejamentos', client: '', from: '', to: '', q: '', archived: '0', kind: '', stage: '', prazo: '' },
  board: { mode: 'quadro', kind: '', q: '' },
  client: { archived: '0', kind: '', q: '' },
};

/* ── Painel ── */
async function viewDashboard() {
  const [withClient, adjust, late, soon, recent, prod] = await Promise.all([
    api('GET', '/api/scripts?stage=aprovacao&archived=0'),
    api('GET', '/api/scripts?stage=ajustes&archived=0'),
    api('GET', '/api/scripts?prazo=atrasado&archived=0'),
    api('GET', '/api/scripts?prazo=proximo&archived=0'),
    api('GET', '/api/recent-decisions'),
    api('GET', '/api/scripts?stage=producao&archived=0'),
  ]);
  const h = new Date().getHours();
  const hello = h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
  const when = (iso) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const mini = (list, emptyTxt) => (list.length ? `<div class="mini">${list.slice(0, 8).map((s) => `
      <a class="mini-row" href="#/atividade/${s.id}">${avatar(s.client_logo, s.client_name, s.client_color, 'xs')}
        <span><b>${esc(s.name)}</b><small>${esc(s.client_name)} · ${esc(s.planning_name)}</small></span>${kindChip(s)}</a>`).join('')}
      ${list.length > 8 ? `<p class="muted small more">+ ${list.length - 8} outras</p>` : ''}</div>` : `<p class="muted small pad">${esc(emptyTxt)}</p>`);
  const attention = [...adjust, ...late.filter((x) => !adjust.find((a) => a.id === x.id))];
  app.innerHTML = `
    <div class="page-head"><div><h1>${hello}!</h1><p class="muted">Tudo o que precisa da sua atenção, em um só lugar.</p></div>
      <div class="ph-actions"><button class="btn btn-primary" data-action="new-planning">${ic('plus')} Novo planejamento</button></div></div>
    <div class="kpis">
      <a class="kpi" href="#/planejamentos" data-action="dash-filter" data-stage="aprovacao"><b>${withClient.length}</b><span>Com o cliente</span><i class="t-blue"></i></a>
      <a class="kpi" href="#/planejamentos" data-action="dash-filter" data-stage="ajustes"><b>${adjust.length}</b><span>Ajustes solicitados</span><i class="t-orange"></i></a>
      <a class="kpi" href="#/planejamentos" data-action="dash-filter" data-stage="producao"><b>${prod.length}</b><span>Em produção</span><i class="t-violet"></i></a>
      <a class="kpi ${late.length ? 'kpi-late' : ''}" href="#/planejamentos" data-action="dash-filter" data-prazo="atrasado"><b>${late.length}</b><span>Prazos vencidos</span><i class="t-red"></i></a>
      <a class="kpi" href="#/planejamentos" data-action="dash-filter" data-prazo="proximo"><b>${soon.length}</b><span>Prazo nos próximos 3 dias</span><i class="t-yellow"></i></a>
    </div>
    <div class="dash">
      <section class="panel"><h2>${ic('alert')} Precisa de atenção</h2>${mini(attention, 'Nada pendente. Tudo em dia! 🎉')}</section>
      <section class="panel"><h2>${ic('check')} Aguardando o cliente</h2>${mini(withClient, 'Nenhum conteúdo aguardando aprovação.')}</section>
      <section class="panel span2"><h2>${ic('chat')} Últimas respostas dos clientes</h2>
        ${recent.length ? `<div class="feed">${recent.map((a) => `<a class="feed-row" href="#/atividade/${a.script_id}">
          <span class="fdot ${a.decision === 'aprovado' ? 't-green' : 't-orange'}"></span>
          <span><b>${esc(a.author || 'Cliente')}</b> ${a.decision === 'aprovado' ? 'aprovou ' + phaseName(a.phase, a.kind).de : 'solicitou ajustes ' + phaseName(a.phase, a.kind).no + ' de'} <b>${esc(a.name)}</b>
          <small>${esc(a.client_name)} · ${esc(a.planning_name)} · ${esc(when(a.created_at))}</small>
          ${a.comment ? `<q>${esc(a.comment)}</q>` : ''}</span></a>`).join('')}</div>` : '<p class="muted small pad">As respostas dos clientes aparecem aqui.</p>'}
      </section>
    </div>`;
}

/* ── Clientes ── */
async function viewClients() {
  const clients = await api('GET', '/api/clients');
  const q = ui.clientsQ.toLowerCase();
  const list = clients.filter((c) => !q || c.name.toLowerCase().includes(q));
  app.innerHTML = `
    <div class="page-head"><div><h1>Clientes <span class="count">${clients.length}</span></h1></div>
      <div class="ph-actions">
        <div class="search">${ic('search')}<input id="cq" type="search" placeholder="Buscar cliente…" value="${esc(ui.clientsQ)}"></div>
        <button class="btn btn-primary" data-action="new-client">${ic('plus')} Novo cliente</button>
      </div></div>
    ${!clients.length ? empty('Nenhum cliente cadastrado', 'Comece adicionando o primeiro cliente.', `<button class="btn btn-primary" data-action="new-client">${ic('plus')} Adicionar cliente</button>`, 'users')
    : !list.length ? empty('Nenhum cliente encontrado', 'Tente outro termo de busca.', '', 'search')
    : `<div class="ctable">
      <div class="ct-head"><span>Cliente</span><span>Planejamentos ativos</span><span>Atividades</span><span>Situação</span><span></span></div>
      ${list.map((c) => `<div class="ct-row" style="--c:${esc(c.color || '#85712f')}">
        <a class="ct-name" href="#/clientes/${c.id}">${avatar(c.logo, c.name, c.color, 'md')}<span><b>${esc(c.name)}</b><small>${esc(c.instagram || c.contact_name || '—')}</small></span></a>
        <div><span class="m-label">Planejamentos ativos</span>${c.active_planning_count}</div>
        <div><span class="m-label">Atividades</span>${c.script_count}</div>
        <div class="ct-tags">
          ${c.count_atrasado ? `<span class="sbadge t-red">${c.count_atrasado} atrasada${c.count_atrasado > 1 ? 's' : ''}</span>` : ''}
          ${c.script_count && !c.count_atrasado ? '<span class="sbadge t-green">Em dia</span>' : ''}
          ${!c.script_count ? '<span class="muted small">Sem atividades</span>' : ''}
        </div>
        <div class="row-actions">
          <button class="btn btn-ghost btn-sm" data-action="new-planning" data-client="${c.id}">${ic('plus')}<span class="hide-md">Planejamento</span></button>
          ${menu([
            { label: 'Editar cliente', icon: 'edit', data: { action: 'edit-client', id: c.id } },
            { label: 'Copiar link do videomaker', icon: 'video', data: { action: 'copy', prefix: 'c', token: c.share_token, enabled: c.share_enabled, kind: 'client', id: c.id, name: c.name } },
            '-',
            { label: 'Excluir cliente', icon: 'trash', danger: true, data: { action: 'delete-client', id: c.id, name: c.name } },
          ])}
        </div>
      </div>`).join('')}</div>`}`;
  const cq = $('#cq');
  if (cq) cq.addEventListener('input', debounce(() => { ui.clientsQ = cq.value; viewClients().then(() => { const n = $('#cq'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }); }, 200));
}

async function viewClient(id) {
  const st = ui.client;
  if (st.id !== id) Object.assign(st, { id, archived: '0', kind: '', q: '' });
  const qs = new URLSearchParams({ client: id });
  if (st.kind) qs.set('kind', st.kind);
  if (st.q) qs.set('q', st.q);
  const [c, plannings, scripts] = await Promise.all([
    api('GET', `/api/clients/${id}`),
    api('GET', `/api/plannings?client=${id}&archived=${st.archived}`),
    api('GET', '/api/scripts?' + qs),
  ]);
  const contact = [
    c.contact_name && `<span>${ic('users')}${esc(c.contact_name)}</span>`,
    c.contact_phone && `<span>${ic('phone')}${esc(c.contact_phone)}</span>`,
    c.contact_email && `<a href="mailto:${esc(c.contact_email)}">${ic('mail')}${esc(c.contact_email)}</a>`,
    c.instagram && `<a href="https://instagram.com/${esc(c.instagram.replace(/^@/, ''))}" target="_blank" rel="noopener">${ic('at')}${esc(c.instagram.replace(/^@/, ''))}</a>`,
  ].filter(Boolean).join('');
  app.innerHTML = `
    <nav class="crumbs"><a href="#/clientes">Clientes</a>${ic('chev')}<b>${esc(c.name)}</b></nav>
    <section class="chero" style="--c:${esc(c.color || '#85712f')}">
      ${avatar(c.logo, c.name, c.color, 'xl')}
      <div class="chero-t"><h1>${esc(c.name)}</h1>${contact ? `<div class="contact">${contact}</div>` : ''}${c.notes ? `<p class="notes">${esc(c.notes)}</p>` : ''}</div>
      <div class="hero-actions">
        <button class="btn btn-ghost btn-sm" data-action="edit-client" data-id="${c.id}">${ic('edit')} Editar</button>
        ${menu([
          { label: 'Copiar link do videomaker (cliente)', icon: 'video', data: { action: 'copy', prefix: 'c', token: c.share_token, enabled: c.share_enabled, kind: 'client', id: c.id, name: c.name } },
          { label: 'Gerenciar link do videomaker', icon: 'link', data: { action: 'share', kind: 'client', id: c.id, name: c.name } },
          '-',
          { label: 'Excluir cliente', icon: 'trash', danger: true, data: { action: 'delete-client', id: c.id, name: c.name, back: '1' } },
        ])}
      </div>
    </section>
    <section class="section">
      <div class="section-head"><h2>Planejamentos</h2>
        <div class="seg"><button class="${st.archived === '0' ? 'on' : ''}" data-action="client-archived" data-v="0">Ativos</button><button class="${st.archived === '1' ? 'on' : ''}" data-action="client-archived" data-v="1">Arquivados</button></div>
        <button class="btn btn-primary btn-sm ml-auto" data-action="new-planning" data-client="${c.id}">${ic('plus')} Novo planejamento</button></div>
      ${plannings.length ? planningCards(plannings, { showClient: false })
        : st.archived === '1' ? empty('Nenhum planejamento arquivado', 'Planejamentos arquivados ficam guardados aqui como histórico.', '', 'archive')
        : empty('Nenhum planejamento ativo', 'Crie o primeiro planejamento deste cliente, por exemplo "Janeiro 2027".', `<button class="btn btn-primary" data-action="new-planning" data-client="${c.id}">${ic('plus')} Criar planejamento</button>`, 'cal')}
    </section>
    <section class="section">
      <div class="section-head"><h2>Todas as atividades</h2><span class="muted small">inclui planejamentos anteriores e arquivados</span></div>
      <div class="filters"><div class="search">${ic('search')}<input id="csq" type="search" placeholder="Pesquisar pelo nome…" value="${esc(st.q)}"></div>${kindChips(st.kind, 'client-kind')}</div>
      ${scripts.length ? activityRows(scripts) : empty('Nenhuma atividade encontrada', st.q || st.kind ? 'Ajuste a busca ou os filtros.' : 'As atividades criadas nos planejamentos aparecem aqui.')}
    </section>`;
  const csq = $('#csq');
  csq.addEventListener('input', debounce(() => { st.q = csq.value; viewClient(id).then(() => { const n = $('#csq'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }); }, 250));
}

function kindChips(cur, action) {
  return `<div class="chips">${[['', 'Todos'], ...Object.entries(KIND).map(([k, v]) => [k, v.plural])].map(([v, l]) => `<button class="chip ${v === cur ? 'on' : ''}" data-action="${action}" data-v="${v}">${v ? ic(KIND[v].icon) : ''}${l}</button>`).join('')}</div>`;
}

function stageChips(cur, action) {
  const items = [['', 'Todas as etapas'], ['rascunho', 'Em criação'], ['aprovacao', 'Com o cliente'], ['ajustes', 'Ajustes solicitados'], ['producao', 'Produção'], ['concluido', 'Concluído'], ['proximo', 'Prazo próximo'], ['atrasado', 'Prazo vencido']];
  return `<div class="chips">${items.map(([v, l]) => `<button class="chip ${v === cur ? 'on' : ''}" data-action="${action}" data-v="${v}">${l}</button>`).join('')}</div>`;
}

/* ── Planejamentos ── */
async function viewPlannings() {
  const st = ui.plannings;
  const qs = new URLSearchParams();
  if (st.client) qs.set('client', st.client);
  if (st.from) qs.set('from', st.from);
  if (st.to) qs.set('to', st.to);
  if (st.q) qs.set('q', st.q);
  const clients = await api('GET', '/api/clients');
  let data, scripts;
  if (st.tab === 'planejamentos') {
    qs.set('archived', st.archived);
    data = await api('GET', '/api/plannings?' + qs);
  } else {
    if (st.kind) qs.set('kind', st.kind);
    if (st.stage) qs.set('stage', st.stage);
    if (st.prazo) qs.set('prazo', st.prazo);
    scripts = await api('GET', '/api/scripts?' + qs);
  }
  const anyFilter = st.client || st.from || st.to || st.q || st.kind || st.stage || st.prazo;
  app.innerHTML = `
    <div class="page-head"><div><h1>Planejamentos</h1></div>
      <div class="ph-actions"><button class="btn btn-primary" data-action="new-planning">${ic('plus')} Novo planejamento</button></div></div>
    <div class="tabs">
      <button class="${st.tab === 'planejamentos' ? 'on' : ''}" data-action="tab" data-v="planejamentos">${ic('board')} Planejamentos</button>
      <button class="${st.tab === 'atividades' ? 'on' : ''}" data-action="tab" data-v="atividades">${ic('list')} Todas as atividades</button>
    </div>
    <div class="toolbar">
      <div class="search">${ic('search')}<input id="pq" type="search" placeholder="${st.tab === 'atividades' ? 'Pesquisar pelo nome da atividade…' : 'Pesquisar planejamento ou cliente…'}" value="${esc(st.q)}"></div>
      <select id="pc" class="sel" aria-label="Cliente"><option value="">Todos os clientes</option>${clients.map((c) => `<option value="${c.id}" ${c.id === st.client ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
      <div class="range"><span>${st.tab === 'atividades' ? 'Publicação' : 'Período'}</span>${dateField({ id: 'pf', value: st.from, label: 'Data inicial', compact: true })}<span>até</span>${dateField({ id: 'pt', value: st.to, label: 'Data final', compact: true })}</div>
      ${st.tab === 'planejamentos' ? `<div class="seg"><button class="${st.archived === '0' ? 'on' : ''}" data-action="archived" data-v="0">Ativos</button><button class="${st.archived === '1' ? 'on' : ''}" data-action="archived" data-v="1">Arquivados</button></div>` : ''}
      ${anyFilter ? '<button class="btn btn-link btn-sm" data-action="clear-filters">Limpar filtros</button>' : ''}
    </div>
    ${st.tab === 'atividades' ? `<div class="filters">${kindChips(st.kind, 'p-kind')}${stageChips(st.prazo || st.stage, 'p-stage')}</div>` : ''}
    <div class="mt">${st.tab === 'planejamentos'
      ? (data.length ? planningCards(data) : empty(anyFilter ? 'Nenhum planejamento encontrado' : st.archived === '1' ? 'Nenhum planejamento arquivado' : 'Nenhum planejamento ainda', anyFilter ? 'Ajuste os filtros para ver mais resultados.' : 'Crie o primeiro planejamento para começar a montar o quadro de atividades.', anyFilter ? '' : `<button class="btn btn-primary" data-action="new-planning">${ic('plus')} Novo planejamento</button>`, 'board'))
      : (scripts.length ? `<p class="muted small result-count">${scripts.length} atividade${scripts.length > 1 ? 's' : ''}</p>${activityRows(scripts)}` : empty('Nenhuma atividade encontrada', anyFilter ? 'Ajuste os filtros para ver mais resultados.' : 'As atividades de todos os planejamentos aparecem aqui.'))}</div>`;
  const reload = () => viewPlannings();
  const pq = $('#pq');
  pq.addEventListener('input', debounce(() => { st.q = pq.value; reload().then(() => { const n = $('#pq'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }); }, 250));
  $('#pc').addEventListener('change', (e) => { st.client = e.target.value; reload(); });
  $('#pf').addEventListener('change', (e) => { st.from = e.target.value; reload(); });
  $('#pt').addEventListener('change', (e) => { st.to = e.target.value; reload(); });
}

/* ── Quadro do planejamento ── */
async function viewBoard(id) {
  const st = ui.board;
  if (st.id !== id) Object.assign(st, { id, kind: '', q: '' });
  const p = await api('GET', `/api/plannings/${id}`);
  const q = st.q.toLowerCase();
  const list = p.scripts.filter((s) => (!st.kind || s.kind === st.kind) && (!q || s.name.toLowerCase().includes(q)));
  const byCol = Object.fromEntries(COLUMNS.map((c) => [c.id, []]));
  list.forEach((s) => byCol[STAGE[s.stage].col].push(s));

  app.innerHTML = `
    <nav class="crumbs"><a href="#/planejamentos">Planejamentos</a>${ic('chev')}<a href="#/clientes/${p.client_id}">${esc(p.client_name)}</a>${ic('chev')}<b>${esc(p.name)}</b></nav>
    <div class="board-head">
      <div class="bh-id">${avatar(p.client_logo, p.client_name, p.client_color, 'lg')}
        <div><h1>${esc(p.client_name)} <span class="sep">·</span> ${esc(p.name)}</h1>
        <span class="muted">${ic('cal')} ${esc(period(p.start_date, p.end_date))} · ${p.script_count} atividade${p.script_count === 1 ? '' : 's'}${p.archived ? ' · <b>Arquivado</b>' : ''}</span></div></div>
      <div class="hero-actions">
        <button class="btn btn-ghost btn-sm" data-action="copy" data-prefix="ap" data-token="${p.approval_token}" data-enabled="${p.approval_enabled}" data-kind="approval_planning" data-id="${p.id}" data-name="${esc(p.name)}">${ic('check')} Link de aprovação</button>
        <button class="btn btn-ghost btn-sm" data-action="copy" data-prefix="p" data-token="${p.share_token}" data-enabled="${p.share_enabled}" data-kind="planning" data-id="${p.id}" data-name="${esc(p.name)}">${ic('video')} Link do videomaker</button>
        <button class="btn btn-primary btn-sm" data-action="new-activity" data-planning="${p.id}">${ic('plus')} Nova atividade</button>
        ${menu([
          { label: 'Visualizar página de aprovação', icon: 'ext', data: { action: 'open-public', prefix: 'ap', token: p.approval_token, enabled: p.approval_enabled } },
          { label: 'Visualizar página do videomaker', icon: 'ext', data: { action: 'open-public', prefix: 'p', token: p.share_token, enabled: p.share_enabled } },
          { label: 'Gerenciar link de aprovação', icon: 'link', data: { action: 'share', kind: 'approval_planning', id: p.id, name: `${p.client_name} · ${p.name}` } },
          { label: 'Gerenciar link do videomaker', icon: 'link', data: { action: 'share', kind: 'planning', id: p.id, name: `${p.client_name} · ${p.name}` } },
          '-',
          { label: 'Editar planejamento', icon: 'edit', data: { action: 'edit-planning', id: p.id } },
          { label: p.archived ? 'Restaurar (desarquivar)' : 'Arquivar', icon: 'archive', data: { action: 'archive-planning', id: p.id, archived: p.archived ? '0' : '1' } },
          { label: 'Excluir planejamento', icon: 'trash', danger: true, data: { action: 'delete-planning', id: p.id, name: p.name, back: p.client_id } },
        ])}
      </div>
    </div>
    <div class="board-tools">
      <div class="seg"><button class="${st.mode === 'quadro' ? 'on' : ''}" data-action="board-mode" data-v="quadro">${ic('board')} Quadro</button><button class="${st.mode === 'lista' ? 'on' : ''}" data-action="board-mode" data-v="lista">${ic('list')} Lista</button></div>
      ${kindChips(st.kind, 'board-kind')}
      <div class="search">${ic('search')}<input id="bq" type="search" placeholder="Pesquisar atividade…" value="${esc(st.q)}"></div>
    </div>
    ${!p.scripts.length ? empty('Nenhuma atividade neste planejamento', 'Crie roteiros de vídeo ou criativos estáticos. Cada um percorre o quadro até ser concluído.', `<button class="btn btn-primary" data-action="new-activity" data-planning="${p.id}">${ic('plus')} Nova atividade</button>`, 'board')
    : st.mode === 'lista' ? (list.length ? activityRows(list, { showContext: false }) : empty('Nenhuma atividade com esses filtros', 'Ajuste a busca ou o tipo.', '', 'search'))
    : `<div class="board" id="board">${COLUMNS.map((c) => `
      <section class="bcol" data-col="${c.id}">
        <header><b>${esc(c.title)}</b><span class="bcount">${byCol[c.id].length}</span></header>
        <p class="bhint">${esc(c.hint)}</p>
        <div class="bcol-list">${byCol[c.id].map(boardCard).join('') || '<div class="bdrop">Arraste uma atividade para cá</div>'}</div>
        ${c.id === 'conteudo' ? `<button class="badd" data-action="new-activity" data-planning="${p.id}">${ic('plus')} Adicionar atividade</button>` : ''}
      </section>`).join('')}</div>
      <p class="muted small board-tip">Dica: arraste os cards entre as colunas para mudar a etapa. No celular, abra a atividade para mudar a etapa.</p>`}`;

  const bq = $('#bq');
  bq.addEventListener('input', debounce(() => { st.q = bq.value; viewBoard(id).then(() => { const n = $('#bq'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }); }, 150));

  // Arrastar e soltar entre colunas
  const board = $('#board');
  if (!board) return;
  let dragging = null;
  board.addEventListener('dragstart', (e) => {
    const card = e.target.closest('.bcard');
    if (!card) return;
    dragging = p.scripts.find((s) => s.id === card.dataset.id);
    card.classList.add('dragging');
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', card.dataset.id);
    $$('.bcol', board).forEach((col) => {
      const t = transitionFor(dragging, col.dataset.col);
      col.classList.toggle('drop-ok', !!t && !t.error);
      col.classList.toggle('drop-no', !!t && !!t.error);
    });
  });
  board.addEventListener('dragend', () => { $$('.dragging, .drop-ok, .drop-no, .drop-over', board).forEach((el) => el.classList.remove('dragging', 'drop-ok', 'drop-no', 'drop-over')); dragging = null; });
  board.addEventListener('dragover', (e) => {
    const col = e.target.closest('.bcol');
    if (!col || !dragging) return;
    e.preventDefault();
    $$('.drop-over', board).forEach((x) => { if (x !== col) x.classList.remove('drop-over'); });
    col.classList.add('drop-over');
  });
  board.addEventListener('drop', async (e) => {
    const col = e.target.closest('.bcol');
    if (!col || !dragging) return;
    e.preventDefault();
    const s = dragging;
    const t = transitionFor(s, col.dataset.col);
    try { if (await runTransition(s, t)) refreshQuiet(); } catch (err) { toast(err.message, 'err'); }
  });
}

/* ── Nova atividade: escolha do tipo ── */
function chooseKind(planningId) {
  openModal({
    title: 'Nova atividade', size: 'modal-md',
    body: `<div class="kind-pick">
      <button class="kp" data-kind="video"><span class="kp-ico k-video">${ic('video')}</span><b>Roteiro de vídeo</b><small>Roteiro para gravação. A aprovação do cliente é opcional; depois segue para o videomaker.</small></button>
      <button class="kp" data-kind="estatico"><span class="kp-ico k-estatico">${ic('image')}</span><b>Criativo para redes</b><small>Imagem única, carrossel ou vídeo curto, em feed e/ou stories. O cliente aprova o texto, você sobe as artes e ele aprova a arte final.</small></button>
      <button class="kp" data-kind="banner"><span class="kp-ico k-banner">${ic('banner')}</span><b>Banner</b><small>O briefing já vem pronto: você sobe o material direto e o cliente aprova ou solicita ajustes.</small></button>
      <button class="kp" data-kind="layout"><span class="kp-ico k-layout">${ic('layout')}</span><b>Layout de site</b><small>Coloque o link do layout na descrição e envie. O cliente aprova ou solicita ajustes.</small></button>
    </div>`,
    onMount: (m) => $$('.kp', m.el).forEach((b) => b.addEventListener('click', () => { m.close(); location.hash = `#/atividade/nova/${planningId}/${b.dataset.kind}`; })),
  });
}

/* ── Atividade (criar / editar) ── */
const CONTENT_TYPES = [
  ['imagem', 'Imagem única', 'image'],
  ['carrossel', 'Carrossel', 'carousel'],
  ['video_criativo', 'Vídeo (Reels / TikTok)', 'video'],
];
function contentTypeField(data) {
  const fmt = FORMATS.estatico.includes(data.format) ? data.format : 'imagem';
  const outs = (data.outputs || 'feed,stories').split(',');
  return `<div class="field"><span>Tipo de conteúdo</span>
    <div class="seg-pick">${CONTENT_TYPES.map(([v, l, icon]) => `<label class="seg-opt"><input type="radio" name="format" value="${v}" ${v === fmt ? 'checked' : ''}><span>${ic(icon)}${esc(l)}</span></label>`).join('')}</div></div>
    <div class="field" id="outputs-field" ${fmt === 'video_criativo' ? 'hidden' : ''}><span>Onde vai sair</span>
      <div class="seg-pick seg-multi">${[['feed', 'Feed'], ['stories', 'Stories']].map(([v, l]) => `<label class="seg-opt"><input type="checkbox" name="outputs" value="${v}" ${outs.includes(v) ? 'checked' : ''}><span>${ic('check')}${l}</span></label>`).join('')}</div>
      <small class="hint">Normalmente saem juntos. Desmarque se for só feed ou só stories.</small></div>`;
}
let formGuard = null; // retorna true se houver alterações não salvas
let activeSave = null; // Ctrl+S na página da atividade
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's' && activeSave && /^#\/atividade\//.test(location.hash)) { e.preventDefault(); activeSave(); }
});

function stepper(s) {
  const steps = s.kind === 'banner'
    ? [['producao', 'Material'], ['arte', 'Aprovação do cliente'], ['concluido', 'Concluído']]
    : s.kind === 'layout'
    ? [['conteudo', 'Layout'], ['cliente', 'Aprovação do cliente'], ['concluido', 'Concluído']]
    : s.kind === 'estatico'
    ? [['conteudo', 'Conteúdo'], ['cliente', 'Aprovação do texto'], ['producao', 'Artes'], ['arte', 'Aprovação da arte'], ['concluido', 'Concluído']]
    : s.needs_approval
      ? [['conteudo', 'Roteiro'], ['cliente', 'Aprovação do roteiro'], ['producao', 'Produção'], ['arte', 'Aprovação do vídeo'], ['concluido', 'Concluído']]
      : [['conteudo', 'Roteiro'], ['producao', 'Produção'], ['arte', 'Aprovação do vídeo'], ['concluido', 'Concluído']];
  const cur = STAGE[s.stage].col;
  const idx = steps.findIndex(([k]) => k === cur);
  return `<ol class="stepper">${steps.map(([k, l], i) => `<li class="${i < idx ? 'done' : i === idx ? 'cur' : ''} ${i === idx && (s.stage === 'ajustes' || s.stage === 'ajustes_arte') ? 'warn' : ''} ${k === 'arte' && s.kind === 'video' && i < idx && !(s.approvals || []).some((a) => a.phase === 'arte') ? 'skipped' : ''}"><i>${i < idx ? '✓' : i + 1}</i><span>${esc(l)}</span></li>`).join('')}</ol>`;
}

function stagePanel(s) {
  const L = [];
  const lastAdj = [...(s.approvals || [])].reverse().find((a) => a.decision === 'ajustes');
  const btn = (action, label, cls = 'btn-primary', icon = '') => `<button type="button" class="btn ${cls} btn-block" data-action="stage" data-stage-action="${action}">${icon ? ic(icon) : ''}${esc(label)}</button>`;
  let info = '';
  switch (s.stage) {
    case 'rascunho':
      if (s.kind === 'layout') {
        info = 'Coloque o link do layout (Figma, site de teste…) na descrição, salve e envie para o cliente aprovar.';
        L.push(btn('enviar_aprovacao', 'Enviar layout para aprovação', 'btn-primary', 'send'));
        break;
      }
      if (s.kind === 'estatico' || s.needs_approval) {
        info = 'Quando o conteúdo estiver pronto, envie para o cliente aprovar.';
        L.push(btn('enviar_aprovacao', 'Enviar para aprovação do cliente', 'btn-primary', 'send'));
      }
      if (s.kind === 'video') {
        if (!s.needs_approval) info = 'Este vídeo não precisa de aprovação do cliente.';
        L.push(btn('liberar_producao', 'Liberar para produção', s.needs_approval ? 'btn-ghost' : 'btn-primary', 'play'));
      }
      break;
    case 'ajustes':
      info = s.kind === 'layout' ? 'Ajustes solicitados pelo cliente. Faça as alterações, atualize o link na descrição se mudou, salve e envie de novo.' : 'Ajustes solicitados pelo cliente. Edite o conteúdo, salve e envie de novo.';
      L.push(btn('enviar_aprovacao', 'Reenviar para aprovação', 'btn-primary', 'send'));
      L.push(btn('aprovar_manual', 'Marcar como aprovado', 'btn-ghost', 'check'));
      break;
    case 'aprovacao':
      info = 'Aguardando a resposta do cliente pelo link de aprovação.';
      L.push(btn('aprovar_manual', 'Cliente aprovou por outro canal', 'btn-ghost', 'check'));
      L.push(btn('cancelar_envio', 'Cancelar envio e editar', 'btn-link'));
      break;
    case 'producao':
      if (s.kind === 'banner') {
        info = s.creatives.length ? 'Confira o material e envie para o cliente aprovar.' : 'Suba o material do banner logo ao lado e envie para o cliente aprovar.';
        L.push(btn('enviar_arte', 'Enviar para aprovação do cliente', 'btn-primary', 'send'));
        break;
      }
      if (s.kind === 'estatico') {
        info = s.creatives.length ? 'Confira as artes e envie para o cliente aprovar a versão final.' : 'Conteúdo aprovado! Agora suba as artes logo abaixo.';
        L.push(btn('enviar_arte', 'Enviar artes para aprovação', 'btn-primary', 'send'));
      } else {
        info = s.video_url ? 'Vídeo pronto? Envie o link para o cliente aprovar, ou conclua sem a aprovação dele.' : 'Roteiro liberado. Compartilhe o link com o videomaker. Quando o vídeo ficar pronto, cole o link do Drive abaixo e envie para o cliente aprovar.';
        L.push(btn('enviar_arte', 'Enviar vídeo para aprovação', s.video_url ? 'btn-primary' : 'btn-ghost', 'send'));
        L.push(btn('concluir', 'Concluir sem aprovação do cliente', 'btn-ghost', 'check'));
      }
      L.push(btn('voltar_conteudo', 'Voltar para conteúdo', 'btn-link'));
      break;
    case 'ajustes_arte':
      if (s.kind === 'video') {
        info = 'Ajustes solicitados no vídeo. Faça os ajustes, atualize o link abaixo (se mudou) e envie de novo.';
        L.push(btn('enviar_arte', 'Reenviar vídeo para aprovação', 'btn-primary', 'send'));
        L.push(btn('aprovar_manual', 'Marcar vídeo como aprovado', 'btn-ghost', 'check'));
      } else {
        info = 'Ajustes solicitados pelo cliente. Suba a nova versão: ela substitui os arquivos enviados antes. Depois, envie de novo.';
        L.push(btn('enviar_arte', 'Reenviar para aprovação', 'btn-primary', 'send'));
        L.push(btn('aprovar_manual', s.kind === 'banner' ? 'Marcar material como aprovado' : 'Marcar arte como aprovada', 'btn-ghost', 'check'));
      }
      break;
    case 'aprovacao_arte':
      info = s.kind === 'video' ? 'Vídeo enviado. O cliente assiste pelo link de aprovação e aprova ou solicita ajustes.' : 'Material enviado. O cliente aprova ou solicita ajustes pelo link de aprovação.';
      L.push(btn('aprovar_manual', 'Cliente aprovou por outro canal', 'btn-ghost', 'check'));
      L.push(btn('cancelar_arte', s.kind === 'video' ? 'Cancelar envio e trocar o vídeo' : 'Cancelar envio e trocar arquivos', 'btn-link'));
      break;
    case 'concluido':
      info = s.kind === 'layout' ? 'Layout aprovado pelo cliente.' : s.kind === 'banner' ? 'Material aprovado pelo cliente.' : s.kind === 'estatico' ? 'Arte aprovada pelo cliente. Pronto para publicar!'
        : (s.approvals || []).some((a) => a.phase === 'arte' && a.decision === 'aprovado') ? 'Vídeo aprovado pelo cliente. Pronto para publicar!' : 'Vídeo finalizado.';
      if (s.kind === 'video' && !(s.approvals || []).some((a) => a.phase === 'arte' && a.decision === 'aprovado')) L.push(btn('enviar_arte', 'Enviar vídeo para aprovação do cliente', s.video_url ? 'btn-primary' : 'btn-ghost', 'send'));
      L.push(btn('reabrir', 'Reabrir atividade', 'btn-ghost'));
      break;
  }
  const approvalLink = sentToClient(s) ? `
    <div class="linkbox"><span>${ic('check')} Link de aprovação desta atividade</span>
      <div class="btn-row">
        <button type="button" class="btn btn-ghost btn-sm" data-action="copy" data-prefix="ai" data-token="${s.approval_token}" data-enabled="${s.approval_enabled}" data-kind="approval_script" data-id="${s.id}" data-name="${esc(s.name)}">${ic('copy')} Copiar</button>
        <button type="button" class="btn btn-ghost btn-sm" data-action="open-public" data-prefix="ai" data-token="${s.approval_token}" data-enabled="${s.approval_enabled}">${ic('ext')} Ver</button>
        <button type="button" class="btn btn-link btn-sm" data-action="share" data-kind="approval_script" data-id="${s.id}" data-name="${esc(s.name)}">Gerenciar</button>
      </div><small>Para enviar várias de uma vez, use o link de aprovação do planejamento.</small></div>` : '';
  const proLink = s.kind === 'video' ? `
    <div class="linkbox"><span>${ic('video')} Link do videomaker</span>
      <div class="btn-row">
        <button type="button" class="btn btn-ghost btn-sm" data-action="copy" data-prefix="r" data-token="${s.share_token}" data-enabled="${s.share_enabled}" data-kind="script" data-id="${s.id}" data-name="${esc(s.name)}">${ic('copy')} Copiar</button>
        <button type="button" class="btn btn-ghost btn-sm" data-action="open-public" data-prefix="r" data-token="${s.share_token}" data-enabled="${s.share_enabled}">${ic('ext')} Ver</button>
        <button type="button" class="btn btn-link btn-sm" data-action="share" data-kind="script" data-id="${s.id}" data-name="${esc(s.name)}">Gerenciar</button>
      </div>${['rascunho', 'aprovacao', 'ajustes'].includes(s.stage) ? '<small class="c-orange">Ainda não liberado: o videomaker verá um aviso de que o roteiro está em aprovação.</small>' : ''}</div>` : '';
  return `<div class="spanel">
    <div class="spanel-stage"><span class="sbadge t-${stageInfo(s).tone}">${esc(stageInfo(s).label)}</span>
      ${s.kind === 'video' && ['producao', 'concluido'].includes(s.stage) ? `<div class="prod">Status da produção ${statusSelect(s)}</div>` : ''}</div>
    ${lastAdj && (s.stage === 'ajustes' || s.stage === 'ajustes_arte') ? `<div class="adj-box"><b>${esc(lastAdj.author || 'Cliente')} solicitou:</b><p>${esc(lastAdj.comment || '')}</p></div>` : ''}
    ${info ? `<p class="spanel-info">${esc(info)}</p>` : ''}
    <div class="spanel-actions">${L.join('')}</div>
    ${approvalLink}${proLink}
  </div>`;
}

function historyPanel(s) {
  if (!s.approvals || !s.approvals.length) return '';
  const when = (iso) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });
  const txt = (a) => {
    const ph = phaseName(a.phase, s.kind);
    if (a.decision === 'enviado') return `Enviado ${ph.o} para aprovação`;
    if (a.decision === 'aprovado') return `${a.author || 'Cliente'} aprovou ${ph.o}${a.source === 'equipe' ? ' (registrado pela equipe)' : ''}`;
    return `${a.author || 'Cliente'} solicitou ajustes ${ph.no}`;
  };
  return `<section class="side-card"><h3>${ic('chat')} Histórico de aprovação</h3><ol class="timeline">${[...s.approvals].reverse().map((a) => `
    <li class="tl-${a.decision}"><b>${esc(txt(a))}</b><time>${esc(when(a.created_at))}</time>${a.comment ? `<p>${esc(a.comment)}</p>` : ''}</li>`).join('')}</ol></section>`;
}

function videoPanel(s) {
  const locked = s.stage === 'aprovacao_arte';
  const v = s.video;
  return `<section class="arts" id="video-final">
    <div class="arts-head"><h3>${ic('video')} Vídeo finalizado</h3>${v && v.provider !== 'link' ? `<span class="sbadge t-green">${esc({ drive: 'Google Drive', youtube: 'YouTube', vimeo: 'Vimeo' }[v.provider])}</span>` : ''}</div>
    <label class="field"><span>Link do vídeo (Google Drive)</span>
      <div class="input-ic">${ic('link')}<input name="video_url" inputmode="url" value="${esc(s.video_url || '')}" placeholder="https://drive.google.com/file/d/…" ${locked ? 'readonly' : ''}>
      ${s.video_url ? `<a class="icon-btn" href="${esc(v ? v.open : s.video_url)}" target="_blank" rel="noopener noreferrer" title="Abrir em nova aba">${ic('ext')}</a>` : ''}</div>
      <small class="hint">${locked ? 'Para trocar o vídeo, cancele o envio ao lado.' : 'No Drive: clique com o botão direito no vídeo → Compartilhar → em "Acesso geral" escolha <b>Qualquer pessoa com o link</b> → Copiar link. Também aceita YouTube e Vimeo.'}</small></label>
    ${v && v.embed ? `<div class="player ${v.vertical ? 'player-v' : ''}"><iframe src="${esc(v.embed)}" title="Prévia do vídeo" loading="lazy" allow="autoplay; fullscreen; picture-in-picture; encrypted-media" allowfullscreen referrerpolicy="strict-origin"></iframe></div>
      <small class="hint">É assim que o cliente vai assistir. Se aparecer "Você precisa de acesso", ajuste o compartilhamento no Drive.</small>` : ''}
    ${v && !v.embed ? '<p class="hint c-orange">Este link não é de um arquivo de vídeo do Drive, YouTube ou Vimeo. O cliente verá um botão para abrir o link em outra aba.</p>' : ''}
  </section>`;
}

function artsPanel(s) {
  if (!hasFiles(s.kind)) return '';
  const canUpload = ['producao', 'ajustes_arte'].includes(s.stage);
  const locked = ['rascunho', 'ajustes', 'aprovacao'].includes(s.stage);
  const oldVersion = s.stage === 'ajustes_arte' && s.creatives.some((c) => c.sent);
  const title = s.kind === 'banner' ? 'Material' : 'Artes';
  return `<section class="arts" id="arts">
    <div class="arts-head"><h3>${ic('image')} ${title} ${s.creatives.length ? `<span class="count">${s.creatives.length}</span>` : ''}</h3>
      ${canUpload ? `<label class="btn btn-primary btn-sm">${ic('upload')} ${oldVersion ? 'Enviar nova versão' : 'Enviar arquivos'}<input type="file" id="art-input" accept="image/png,image/jpeg,image/webp,image/gif,application/pdf,video/mp4" multiple hidden></label>` : ''}</div>
    ${locked ? `<div class="arts-locked">${ic('lock')}<div><b>Upload liberado após a aprovação do conteúdo</b><small>Envie o texto para o cliente. Quando ele aprovar, o upload das artes é liberado aqui mesmo, nesta atividade.</small></div></div>` : ''}
    ${oldVersion ? `<div class="arts-replace">${ic('upload')}<div><b>Versão anterior (enviada ao cliente)</b><small>Ao subir a nova versão, todos os arquivos abaixo são substituídos. Em carrossel, envie todos os slides de novo, na ordem.</small></div></div>` : ''}
    ${canUpload ? `<div class="dropzone" id="dropzone">${ic('upload')}<b>${oldVersion ? 'Arraste a nova versão para cá' : 'Arraste os arquivos para cá'}</b><small>${s.kind === 'estatico' && s.outputs === 'feed,stories' ? 'Suba as versões do <b>feed</b> e dos <b>stories</b> · ' : ''}PNG, JPG, WebP, GIF, PDF ou MP4 · até 40 MB cada${s.format === 'carrossel' ? ' · envie na ordem dos slides' : ''}</small><div id="up-progress" class="up-progress"></div></div>` : ''}
    ${s.creatives.length ? `<div class="art-grid">${s.creatives.map((c, i) => `
      <figure class="art ${oldVersion && c.sent ? 'art-old' : ''}">
        <a href="/api/creatives/${c.id}/file" target="_blank" rel="noopener" class="art-media">${c.mime.startsWith('image/') ? `<img src="/api/creatives/${c.id}/file" alt="" loading="lazy">` : c.mime === 'video/mp4' ? `<video src="/api/creatives/${c.id}/file" muted preload="metadata"></video>` : `<span class="art-file">${ic('file')}PDF</span>`}</a>
        <figcaption><span class="art-n">${i + 1}</span><span class="art-name" title="${esc(c.original_name || '')}">${esc(c.original_name || 'arte')}</span>
          ${canUpload ? `<span class="art-tools">
            <button type="button" class="icon-btn" data-action="art-move" data-id="${c.id}" data-dir="-1" title="Mover para antes" ${i === 0 ? 'disabled' : ''}>‹</button>
            <button type="button" class="icon-btn" data-action="art-move" data-id="${c.id}" data-dir="1" title="Mover para depois" ${i === s.creatives.length - 1 ? 'disabled' : ''}>›</button>
            <button type="button" class="icon-btn danger" data-action="art-delete" data-id="${c.id}" title="Remover">${ic('trash')}</button></span>` : ''}
        </figcaption>
      </figure>`).join('')}</div>` : !locked && !canUpload ? '<p class="muted small">Nenhuma arte enviada.</p>' : ''}
  </section>`;
}

async function viewActivity(scriptId, planningId, newKind) {
  const s = scriptId ? await api('GET', `/api/scripts/${scriptId}`) : null;
  const p = await api('GET', `/api/plannings/${s ? s.planning_id : planningId}`);
  const isNew = !s;
  const kind = s ? s.kind : (KIND[newKind] ? newKind : 'video');
  const data = s || { kind, name: '', format: FORMATS[kind][0], body_html: '', caption_html: '', instructions_html: '', reference_url: '', publish_date: p.start_date && p.start_date >= todayISO() ? p.start_date : '', deadline_date: '', needs_approval: ['estatico', 'layout'].includes(kind) ? 1 : 0, stage: kind === 'banner' ? 'producao' : 'rascunho', creatives: [], approvals: [] };
  const draftKey = `atama-draft:${s ? s.id : 'new:' + p.id + ':' + kind}`;
  const isStatic = kind === 'estatico';
  const isBanner = kind === 'banner';
  const isLayout = kind === 'layout';
  const isVideo = kind === 'video';
  const NEW_TITLE = { video: 'Novo roteiro de vídeo', estatico: 'Novo criativo', banner: 'Novo banner', layout: 'Novo layout de site' };
  const NAME_PH = { video: 'Ex.: Apresentação de produto, Vídeo institucional…', estatico: 'Ex.: Post — Promoção de verão', banner: 'Ex.: Banner home — Black Friday', layout: 'Ex.: Layout da página inicial' };
  const DEADLINE = { video: 'Envio do material até', estatico: 'Prazo da arte', banner: 'Prazo do banner', layout: 'Prazo do layout' };
  const BODY = {
    video: ['Roteiro', 'Use <b>+ Cena</b> para separar as cenas e <b>Fala</b> para destacar o que deve ser dito.'],
    estatico: ['Briefing da arte', 'Descreva o que a arte deve mostrar: textos da imagem, fotos, elementos. O cliente também vê este briefing.'],
    banner: ['Briefing (opcional)', 'Cole aqui o briefing que o cliente mandou. Ele aparece recolhido na página de aprovação.'],
    layout: ['Descrição e link do layout', 'Cole o link do layout (Figma, Adobe XD, site de teste…). Todo link colado aqui fica clicável para o cliente.'],
  };

  app.innerHTML = `
    <nav class="crumbs"><a href="#/planejamentos/${p.id}">${ic('back')} ${esc(p.client_name)} · ${esc(p.name)}</a></nav>
    <form id="sf" class="activity" novalidate>
      <header class="act-head">
        <div class="act-title">${kindChip(data)}<h1>${isNew ? NEW_TITLE[kind] : esc(data.name)}</h1></div>
        ${isNew ? '' : stepper(data)}
      </header>
      <div id="draft-banner"></div>
      <div class="act-body">
        <div class="act-main">
          ${s && (isStatic || isBanner) && !['rascunho', 'ajustes', 'aprovacao'].includes(s.stage) ? artsPanel(s) : ''}
          ${s && isVideo && ['producao', 'ajustes_arte', 'aprovacao_arte', 'concluido'].includes(s.stage) ? videoPanel(s) : ''}
          <div class="card-block">
            <label class="field"><span>Nome da atividade *</span><input name="name" maxlength="200" required value="${esc(data.name)}" placeholder="${NAME_PH[kind]}"></label>
            ${isStatic ? contentTypeField(data) : ''}
            <div class="grid3${isStatic ? ' grid2' : ''}">
              ${isStatic ? '' : `<label class="field"><span>Formato</span><select name="format">${FORMATS[kind].map((f) => `<option value="${f}" ${f === data.format ? 'selected' : ''}>${FORMAT_LABEL[f]}</option>`).join('')}</select></label>`}
              <div class="field"><span>Data de publicação</span>${dateField({ name: 'publish_date', value: data.publish_date, label: 'Data de publicação' })}</div>
              <div class="field"><span>${DEADLINE[kind]}</span>${dateField({ name: 'deadline_date', value: data.deadline_date, label: DEADLINE[kind] })}</div>
            </div>
            <p class="hint" id="dl-hint"></p>
            ${isVideo ? `<label class="toggle-row"><span class="switch"><input type="checkbox" name="needs_approval" ${data.needs_approval ? 'checked' : ''} ${!isNew && !['rascunho', 'producao'].includes(data.stage) ? 'disabled' : ''}><span></span></span>
              <span><b>Precisa da aprovação do cliente</b><small>O roteiro só vai para o videomaker depois que o cliente aprovar.</small></span></label>` : ''}
            <label class="field"><span>Link de referência</span>
              <div class="input-ic">${ic('link')}<input name="reference_url" inputmode="url" value="${esc(data.reference_url || '')}" placeholder="https://www.instagram.com/p/…">
              <a class="icon-btn" id="ref-open" target="_blank" rel="noopener noreferrer" title="Abrir referência em nova aba" ${data.reference_url ? `href="${esc(data.reference_url)}"` : 'hidden'}>${ic('ext')}</a></div>
              <small class="hint">Pinterest, Instagram, TikTok, YouTube… cole o link completo.</small></label>
          </div>
          ${isStatic ? `<div class="card-block"><div class="field"><span>Legenda do post</span><div id="ed-caption"></div><small class="hint">Texto que vai na publicação. O cliente aprova esta legenda na primeira etapa.</small></div></div>` : ''}
          <div class="card-block"><div class="field"><span>${BODY[kind][0]}</span><div id="ed-body"></div>
            <small class="hint">${BODY[kind][1]}</small></div></div>
          <div class="card-block"><div class="field"><span>Instruções internas</span><div id="ed-instr"></div><small class="hint">${isVideo ? 'Aparece para o videomaker, nunca para o cliente.' : 'Visível somente para a equipe.'}</small></div></div>
          ${s && isStatic && ['rascunho', 'ajustes', 'aprovacao'].includes(s.stage) ? artsPanel(s) : ''}
        </div>
        <aside class="act-side">
          ${s ? stagePanel(s) : `<div class="spanel"><p class="spanel-info">${isBanner ? 'Depois de criar, o campo de upload aparece aqui mesmo: suba o material e envie para o cliente aprovar.' : isLayout ? 'Depois de salvar, envie o layout para o cliente aprovar. Ele abre o link pela descrição.' : isStatic ? 'Depois de salvar, envie o conteúdo para o cliente aprovar. Com a aprovação, o upload das artes é liberado aqui mesmo.' : 'Sem a opção “Precisa da aprovação do cliente”, o roteiro vai direto para produção ao salvar. Com ela, você envia para o cliente aprovar antes.'}</p></div>`}
          ${s ? historyPanel(s) : ''}
        </aside>
      </div>
      <p class="form-error" hidden></p>
      <footer class="act-foot">
        ${s ? `<button type="button" class="btn btn-link danger" data-action="delete-script" data-id="${s.id}" data-name="${esc(s.name)}" data-back="${p.id}">${ic('trash')}<span class="hide-sm">Excluir</span></button>
               <button type="button" class="btn btn-ghost" data-action="duplicate-script" data-id="${s.id}" data-open="1">${ic('dup')}<span class="hide-sm">Duplicar</span></button>` : ''}
        <span class="ml-auto save-state muted small" id="save-state"></span>
        <a class="btn btn-ghost" href="#/planejamentos/${p.id}">${isNew ? 'Cancelar' : 'Voltar'}</a>
        <button type="submit" class="btn btn-primary">${isNew ? 'Criar atividade' : 'Salvar alterações'}</button>
      </footer>
    </form>`;

  const f = $('#sf');
  const edCaption = isStatic ? createEditor($('#ed-caption'), { html: data.caption_html, placeholder: 'Escreva a legenda do post…', minHeight: 120 }) : null;
  const BODY_PH = { video: 'Escreva o roteiro completo aqui. Ex.: Cena 1 — abertura no balcão da loja…', estatico: 'Ex.: Foto do produto em destaque, título "Até 30% OFF", selo da marca…', banner: 'Briefing recebido do cliente…', layout: 'Ex.: Layout da home: https://www.figma.com/…' };
  const edBody = createEditor($('#ed-body'), { html: data.body_html, placeholder: BODY_PH[kind], minHeight: isVideo ? 340 : isLayout ? 200 : 160, scenes: isVideo });
  const edInstr = createEditor($('#ed-instr'), { html: data.instructions_html, placeholder: isVideo ? 'Usar takes já gravados, seguir identidade visual, trilha sonora…' : 'Observações para a equipe de criação…', minHeight: 110 });

  const collect = () => ({
    name: f.name.value, format: f.format.value,
    ...(isStatic ? { outputs: $$('[name=outputs]:checked', f).map((x) => x.value) } : {}), reference_url: f.reference_url.value,
    publish_date: f.publish_date.value, deadline_date: f.deadline_date.value,
    needs_approval: isVideo ? !!(f.needs_approval && f.needs_approval.checked) : !isBanner,
    caption_html: edCaption ? edCaption.getHTML() : '',
    ...(f.video_url ? { video_url: f.video_url.value } : {}),
    body_html: edBody.getHTML(), instructions_html: edInstr.getHTML(),
  });
  const initial = JSON.stringify(collect());
  let saving = false;
  const dirty = () => !saving && JSON.stringify(collect()) !== initial;
  formGuard = dirty;

  const stateEl = $('#save-state');
  const saveDraft = debounce(() => {
    if (!f.isConnected) return;
    if (dirty()) { localStorage.setItem(draftKey, JSON.stringify({ at: Date.now(), data: collect() })); stateEl.textContent = 'Alterações não salvas'; }
    else { localStorage.removeItem(draftKey); stateEl.textContent = ''; }
  }, 600);
  // Tipo de conteúdo: vídeo não tem saídas; imagem/carrossel precisam de pelo menos uma
  function syncOutputs() {
    const of = $('#outputs-field');
    if (of) of.hidden = f.format.value === 'video_criativo';
  }
  f.addEventListener('change', (e) => {
    if (e.target.name === 'format') syncOutputs();
    if (e.target.name === 'outputs' && !$$('[name=outputs]:checked', f).length) {
      e.target.checked = true;
      toast('Escolha pelo menos uma saída: Feed ou Stories.', 'err');
    }
  });
  f.addEventListener('input', saveDraft);
  f.addEventListener('change', saveDraft);
  [edCaption, edBody, edInstr].filter(Boolean).forEach((ed) => ed.onChange(saveDraft));

  try {
    const d = JSON.parse(localStorage.getItem(draftKey) || 'null');
    if (d && JSON.stringify(d.data) !== initial) {
      const when = new Date(d.at).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
      $('#draft-banner').innerHTML = `<div class="draft">${ic('alert')}<span>Há um rascunho não salvo de <b>${when}</b>.</span><button type="button" class="btn btn-sm btn-primary" id="dr-yes">Restaurar</button><button type="button" class="btn btn-sm btn-link" id="dr-no">Descartar</button></div>`;
      $('#dr-yes').onclick = () => {
        const dd = d.data;
        f.name.value = dd.name; f.format.value = dd.format || f.format.value; f.reference_url.value = dd.reference_url || '';
        setDateValue(f.publish_date, dd.publish_date || ''); setDateValue(f.deadline_date, dd.deadline_date || '');
        if (f.needs_approval) f.needs_approval.checked = !!dd.needs_approval;
        if (dd.outputs) $$('[name=outputs]', f).forEach((x) => { x.checked = dd.outputs.includes(x.value); });
        syncOutputs();
        if (edCaption) $('#ed-caption .ed-area').innerHTML = dd.caption_html || '';
        $('#ed-body .ed-area').innerHTML = dd.body_html || ''; $('#ed-instr .ed-area').innerHTML = dd.instructions_html || '';
        $$('.ed-area', f).forEach((a) => a.dispatchEvent(new Event('input')));
        f.reference_url.dispatchEvent(new Event('input'));
        $('#draft-banner').innerHTML = '';
        toast('Rascunho restaurado. Lembre-se de salvar.');
      };
      $('#dr-no').onclick = () => { localStorage.removeItem(draftKey); $('#draft-banner').innerHTML = ''; };
    }
  } catch { /* noop */ }

  const refOpen = $('#ref-open');
  f.reference_url.addEventListener('input', () => {
    const v = f.reference_url.value.trim();
    refOpen.hidden = !v;
    if (v) refOpen.href = /^https?:\/\//i.test(v) ? v : 'https://' + v;
  });
  const updateHint = () => {
    const dl = deadlineState({ deadline_date: f.deadline_date.value, status: data.stage === 'concluido' ? 'finalizado' : 'aguardando' });
    let msg = dl ? `<span class="dl dl-${dl.cls}">${esc(dl.label)}</span>` : '';
    if (f.deadline_date.value && f.publish_date.value && f.deadline_date.value > f.publish_date.value) msg += ' <span class="dl dl-soon">Atenção: o prazo está depois da publicação.</span>';
    $('#dl-hint').innerHTML = msg;
  };
  f.publish_date.addEventListener('change', updateHint);
  f.deadline_date.addEventListener('change', updateHint);
  updateHint();

  const save = async (after) => {
    const err = $('.form-error', f);
    err.hidden = true;
    if (!f.name.value.trim()) { err.textContent = 'Preencha o nome da atividade.'; err.hidden = false; f.name.focus(); f.name.scrollIntoView({ block: 'center' }); return null; }
    const badDate = $$('.df-text', f).find((t) => t.value && !brToIso(t.value));
    if (badDate) { err.textContent = `Data inválida em "${badDate.getAttribute('aria-label')}". Use o formato dd/mm/aaaa.`; err.hidden = false; badDate.closest('.datefield').classList.add('df-invalid'); badDate.focus(); return null; }
    const body = collect();
    try {
      saving = true;
      const saved = isNew ? await api('POST', '/api/scripts', { ...body, kind, planning_id: p.id }) : await api('PUT', `/api/scripts/${s.id}`, body);
      localStorage.removeItem(draftKey);
      formGuard = null;
      if (after === 'silent') return saved;
      toast(isNew ? 'Atividade criada!' : 'Alterações salvas.');
      if (isNew) { location.hash = `#/atividade/${saved.id}`; return saved; }
      saving = false;
      await viewActivity(saved.id);
      return saved;
    } catch (e2) { saving = false; err.textContent = e2.message; err.hidden = false; err.scrollIntoView({ block: 'center', behavior: 'smooth' }); return null; }
  };
  f.addEventListener('submit', (e) => { e.preventDefault(); save(); });
  activeSave = () => (f.isConnected && !$('.modal-backdrop') ? save() : null);
  if (isNew) f.name.focus();
  if (!s) return;

  // Ações de etapa: salvam as alterações antes de avançar
  f.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-action="stage"]');
    if (!b) return;
    e.preventDefault(); e.stopPropagation();
    const action = b.dataset.stageAction;
    const confirms = {
      aprovar_manual: 'Registrar que o cliente aprovou por outro canal (WhatsApp, e-mail, reunião)?',
      voltar_conteudo: 'Voltar esta atividade para a fase de conteúdo? Ela precisará ser aprovada de novo.',
      liberar_producao: s.needs_approval ? 'Liberar para produção sem a aprovação do cliente?' : null,
    };
    let note = null;
    if (action === 'aprovar_manual') {
      note = await askText({ title: 'Aprovação por outro canal', label: 'Observação (opcional)', placeholder: 'Ex.: aprovado pelo WhatsApp em 10/01', confirm: 'Registrar aprovação' });
      if (note === null) return;
    } else if (confirms[action] && !await confirmDialog({ title: 'Confirmar', message: esc(confirms[action]), confirm: 'Confirmar' })) return;
    if (dirty()) { const ok = await save('silent'); if (!ok) return; }
    try {
      await api('POST', `/api/scripts/${s.id}/stage`, { action, note });
      const msgs = { enviar_aprovacao: 'Enviado ao cliente! Copie o link de aprovação e mande para ele.', enviar_arte: s.kind === 'video' ? 'Vídeo enviado ao cliente! Copie o link de aprovação e mande para ele.' : 'Artes enviadas ao cliente!', aprovar_manual: 'Aprovação registrada.', liberar_producao: 'Liberado para produção.', concluir: 'Atividade concluída!', reabrir: 'Atividade reaberta.', cancelar_envio: 'Envio cancelado.', cancelar_arte: 'Envio da arte cancelado.', voltar_conteudo: 'Voltou para a fase de conteúdo.' };
      toast(msgs[action] || 'Etapa atualizada.');
      formGuard = null;
      await viewActivity(s.id);
    } catch (err) { toast(err.message, 'err'); }
  });

  // Upload das artes
  const input = $('#art-input');
  const dz = $('#dropzone');
  const upload = async (files) => {
    const list = [...files];
    if (!list.length) return;
    if (dirty()) { const ok = await save('silent'); if (!ok) return; }
    const prog = $('#up-progress');
    let done = 0;
    for (const file of list) {
      if (prog) prog.textContent = `Enviando ${done + 1} de ${list.length}: ${file.name}…`;
      try {
        const r = await fetch(`/api/scripts/${s.id}/creatives`, { method: 'POST', headers: { 'Content-Type': file.type || 'application/octet-stream', 'X-Atama-Upload': '1', 'X-File-Name': encodeURIComponent(file.name) }, body: file });
        const d = await r.json().catch(() => ({}));
        if (r.status === 401) { location.href = '/login'; return; }
        if (!r.ok) throw new Error(`${file.name}: ${d.error || 'falha no envio'}`);
        done++;
      } catch (err) { toast(err.message, 'err'); }
    }
    if (done) toast(`${done} arquivo${done > 1 ? "s enviados" : " enviado"}.`);
    formGuard = null;
    await viewActivity(s.id);
    const a = $('#arts'); if (a) a.scrollIntoView({ block: 'start' });
  };
  if (input) input.addEventListener('change', () => upload(input.files));
  if (dz) {
    dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('over'); });
    dz.addEventListener('dragleave', () => dz.classList.remove('over'));
    dz.addEventListener('drop', (e) => { e.preventDefault(); dz.classList.remove('over'); upload(e.dataTransfer.files); });
    dz.addEventListener('click', (e) => { if (!e.target.closest('label') && input) input.click(); });
  }
}

/* ── Central de links ── */
async function viewLinks() {
  const [plannings, clients, global] = await Promise.all([api('GET', '/api/plannings'), api('GET', '/api/clients'), api('GET', '/api/share/global/all')]);
  const row = (title, sub, prefix, token, enabled, kind, id, name) => `
    <div class="lrow ${enabled ? '' : 'off'}"><div><b>${esc(title)}</b><small>${esc(sub)}</small></div>
      <div class="btn-row">${enabled ? '' : '<span class="sbadge t-gray">Desativado</span>'}
        <button class="btn btn-ghost btn-sm" data-action="copy" data-prefix="${prefix}" data-token="${token}" data-enabled="${enabled ? 1 : 0}" data-kind="${kind}" data-id="${id}" data-name="${esc(name)}">${ic('copy')} Copiar</button>
        <button class="btn btn-ghost btn-sm" data-action="open-public" data-prefix="${prefix}" data-token="${token}" data-enabled="${enabled ? 1 : 0}">${ic('ext')}</button>
        <button class="btn btn-link btn-sm" data-action="share" data-kind="${kind}" data-id="${id}" data-name="${esc(name)}">Gerenciar</button></div></div>`;
  app.innerHTML = `
    <div class="page-head"><div><h1>Links</h1><p class="muted">Todos os links públicos, sem login. Desative ou gere um novo link quando precisar.</p></div></div>
    <section class="panel"><h2>${ic('check')} Aprovação do cliente</h2><p class="muted small pad0">Mande para o cliente: ele vê o que foi enviado para aprovação no planejamento e aprova ou pede ajustes.</p>
      ${plannings.length ? plannings.map((p) => row(`${p.client_name} · ${p.name}`, `${p.stage_aprovacao} aguardando o cliente`, 'ap', p.approval_token, p.approval_enabled, 'approval_planning', p.id, `${p.client_name} · ${p.name}`)).join('') : '<p class="muted small">Nenhum planejamento ativo.</p>'}</section>
    <section class="panel"><h2>${ic('video')} Videomaker</h2><p class="muted small pad0">Mande para quem vai gravar: só aparecem roteiros de vídeo liberados para produção.</p>
      ${row('Link geral', 'Todos os clientes e planejamentos ativos', 'g', global.token, global.enabled, 'global', 'all', 'Todos os roteiros')}
      ${clients.map((c) => row(c.name, 'Todos os planejamentos ativos do cliente', 'c', c.share_token, c.share_enabled, 'client', c.id, c.name)).join('')}
      ${plannings.map((p) => row(`${p.client_name} · ${p.name}`, 'Somente este planejamento', 'p', p.share_token, p.share_enabled, 'planning', p.id, `${p.client_name} · ${p.name}`)).join('')}</section>`;
}

/* ════════════════ Ações globais (delegação) ════════════════ */

const actions = {
  'new-client': () => clientForm(),
  'edit-client': async (el) => clientForm(await api('GET', `/api/clients/${el.dataset.id}`)),
  'delete-client': async (el) => {
    const ok = await confirmDialog({ title: 'Excluir cliente?', danger: true, confirm: 'Excluir definitivamente',
      message: `Tem certeza que deseja excluir <b>${esc(el.dataset.name)}</b>? Todos os planejamentos, atividades e artes deste cliente também serão excluídos e os links deixarão de funcionar. Esta ação não pode ser desfeita.` });
    if (!ok) return;
    await api('DELETE', `/api/clients/${el.dataset.id}`);
    toast('Cliente excluído.');
    if (el.dataset.back) location.hash = '#/clientes'; else render();
  },
  'new-planning': (el) => planningForm(null, el.dataset.client),
  'edit-planning': async (el) => planningForm(await api('GET', `/api/plannings/${el.dataset.id}`)),
  'archive-planning': async (el) => {
    await api('PUT', `/api/plannings/${el.dataset.id}`, { archived: el.dataset.archived === '1' });
    toast(el.dataset.archived === '1' ? 'Planejamento arquivado. Ele continua disponível em "Arquivados".' : 'Planejamento restaurado.');
    render();
  },
  'delete-planning': async (el) => {
    const ok = await confirmDialog({ title: 'Excluir planejamento?', danger: true, confirm: 'Excluir definitivamente',
      message: `Excluir o planejamento <b>${esc(el.dataset.name)}</b> com todas as atividades e artes? Os links deixarão de funcionar. Para só guardar como histórico, use <b>Arquivar</b>.` });
    if (!ok) return;
    await api('DELETE', `/api/plannings/${el.dataset.id}`);
    toast('Planejamento excluído.');
    if (el.dataset.back) location.hash = `#/clientes/${el.dataset.back}`; else render();
  },
  'new-activity': (el) => chooseKind(el.dataset.planning),
  'delete-script': async (el) => {
    const ok = await confirmDialog({ title: 'Excluir atividade?', danger: true, confirm: 'Excluir atividade',
      message: `Excluir <b>${esc(el.dataset.name)}</b>? As artes enviadas também serão apagadas e os links deixarão de funcionar.` });
    if (!ok) return;
    await api('DELETE', `/api/scripts/${el.dataset.id}`);
    toast('Atividade excluída.');
    formGuard = null;
    if (el.dataset.back) location.hash = `#/planejamentos/${el.dataset.back}`; else render();
  },
  'duplicate-script': async (el) => {
    if (el.dataset.open && formGuard && formGuard() && !await confirmDialog({ title: 'Alterações não salvas', message: 'A cópia será feita a partir da última versão salva. Deseja continuar e descartar as alterações atuais?', confirm: 'Duplicar mesmo assim' })) return;
    const copy = await api('POST', `/api/scripts/${el.dataset.id}/duplicate`, {});
    toast('Atividade duplicada. A cópia começa na fase de conteúdo, sem as artes.');
    formGuard = null;
    location.hash = `#/atividade/${copy.id}`;
  },
  'art-move': async (el) => { await api('POST', `/api/creatives/${el.dataset.id}/move`, { dir: Number(el.dataset.dir) }); formGuard = null; await render(); const a = $('#arts'); if (a) a.scrollIntoView({ block: 'start' }); },
  'art-delete': async (el) => {
    if (!await confirmDialog({ title: 'Remover arte?', danger: true, confirm: 'Remover', message: 'Remover esta arte da atividade?' })) return;
    await api('DELETE', `/api/creatives/${el.dataset.id}`); toast('Arte removida.'); formGuard = null; await render(); const a = $('#arts'); if (a) a.scrollIntoView({ block: 'start' });
  },
  share: (el) => openShare(el.dataset.kind, el.dataset.id, el.dataset.name),
  copy: (el) => quickCopy(el.dataset.prefix, el.dataset.token, el.dataset.enabled, el.dataset.kind, el.dataset.id, el.dataset.name),
  'open-public': (el) => {
    if (el.dataset.enabled === '0') return toast('Este link está desativado.', 'err');
    window.open(`/${el.dataset.prefix}/${el.dataset.token}`, '_blank', 'noopener');
  },
  goto: (el) => { location.hash = el.dataset.href; },
  logout: async () => { await api('POST', '/api/logout'); location.href = '/login'; },
  tab: (el) => { ui.plannings.tab = el.dataset.v; render(); },
  archived: (el) => { ui.plannings.archived = el.dataset.v; render(); },
  'p-kind': (el) => { ui.plannings.kind = el.dataset.v; render(); },
  'p-stage': (el) => {
    const v = el.dataset.v;
    if (v === 'atrasado' || v === 'proximo') Object.assign(ui.plannings, { prazo: v, stage: '' }); else Object.assign(ui.plannings, { stage: v, prazo: '' });
    render();
  },
  'dash-filter': (el) => {
    Object.assign(ui.plannings, { tab: 'atividades', stage: el.dataset.stage || '', prazo: el.dataset.prazo || '', kind: '', client: '', from: '', to: '', q: '' });
    if (location.hash === '#/planejamentos') render(); else location.hash = '#/planejamentos';
  },
  'clear-filters': () => { Object.assign(ui.plannings, { client: '', from: '', to: '', q: '', kind: '', stage: '', prazo: '' }); render(); },
  'board-mode': (el) => { ui.board.mode = el.dataset.v; render(); },
  'board-kind': (el) => { ui.board.kind = el.dataset.v; render(); },
  'client-kind': (el) => { ui.client.kind = el.dataset.v; render(); },
  'client-archived': (el) => { ui.client.archived = el.dataset.v; render(); },
};

document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-action]');
  if (!el || ['toggle-menu', 'stage', 'toggle-side'].includes(el.dataset.action)) return;
  const fn = actions[el.dataset.action];
  if (!fn) return;
  e.preventDefault();
  $$('.menu.open').forEach((m) => m.classList.remove('open'));
  try { await fn(el, e); } catch (err) { toast(err.message, 'err'); }
});

// Status de produção do vídeo direto na listagem
document.addEventListener('change', async (e) => {
  const sel = e.target.closest('select[data-change="status"]');
  if (!sel) return;
  const wrap = sel.closest('.status-sel');
  const prev = [...wrap.classList].find((c) => c.startsWith('st-'));
  wrap.classList.remove(prev); wrap.classList.add('st-' + sel.value);
  try {
    await api('PATCH', `/api/scripts/${sel.dataset.id}/status`, { status: sel.value });
    toast(sel.value === 'finalizado' ? 'Vídeo finalizado e concluído!' : `Status: ${STATUS[sel.value].label}`);
    if (/^#\/atividade\//.test(location.hash)) { formGuard = null; render(); } else refreshQuiet();
  } catch (err) {
    toast(err.message, 'err');
    wrap.classList.remove('st-' + sel.value); wrap.classList.add(prev); sel.value = prev.slice(3);
  }
});

/* ════════════════ Roteador ════════════════ */

let currentHash = location.hash;
async function render() {
  const h = location.hash || '#/painel';
  const parts = h.replace(/^#\/?/, '').split('/');
  const section = parts[0] === 'atividade' ? 'planejamentos' : parts[0] || 'painel';
  $$('.side-nav a').forEach((a) => a.classList.toggle('on', a.dataset.nav === section));
  try {
    if (parts[0] === 'clientes' && parts[1]) await viewClient(parts[1]);
    else if (parts[0] === 'clientes') await viewClients();
    else if (parts[0] === 'planejamentos' && parts[1]) await viewBoard(parts[1]);
    else if (parts[0] === 'planejamentos') await viewPlannings();
    else if (parts[0] === 'atividade' && parts[1] === 'nova') await viewActivity(null, parts[2], parts[3]);
    else if (parts[0] === 'atividade' && parts[1]) await viewActivity(parts[1]);
    else if (parts[0] === 'links') await viewLinks();
    else await viewDashboard();
  } catch (err) {
    app.innerHTML = empty('Não foi possível carregar', err.message, '<a class="btn btn-primary" href="#/painel">Voltar ao painel</a>', 'alert');
  }
  renderSidebar();
}
async function refreshQuiet() {
  if (/^#\/atividade\//.test(location.hash)) return;
  const y = scrollY;
  await render();
  scrollTo(0, y);
}

window.addEventListener('hashchange', async () => {
  if (formGuard && formGuard()) {
    const target = location.hash;
    history.replaceState(null, '', currentHash);
    const ok = await confirmDialog({ title: 'Descartar alterações?', message: 'Há alterações não salvas nesta atividade. Um rascunho fica guardado neste navegador, mas é recomendável salvar antes de sair.', confirm: 'Sair sem salvar', danger: true });
    if (!ok) return;
    formGuard = null;
    location.hash = target;
    return;
  }
  formGuard = null;
  currentHash = location.hash;
  scrollTo(0, 0);
  render();
});
window.addEventListener('beforeunload', (e) => { if (formGuard && formGuard()) { e.preventDefault(); e.returnValue = ''; } });

if (!location.hash) history.replaceState(null, '', '#/painel');
currentHash = location.hash;
render();
