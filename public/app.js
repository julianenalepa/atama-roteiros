/* Atama · Roteiros — painel administrativo (SPA sem dependências) */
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
        new MutationObserver(() => { if (!mm.el.isConnected && !done) resolve(''); }).observe($('#modal-root'), { childList: true });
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
  global: { title: 'Link geral — todos os roteiros', desc: 'Reúne os roteiros de todos os clientes (planejamentos ativos), organizados por cliente e planejamento.' },
  client: { title: 'Link do cliente', desc: 'Reúne todos os roteiros dos planejamentos ativos deste cliente.' },
  planning: { title: 'Link do planejamento', desc: 'Reúne todos os roteiros deste planejamento.' },
  script: { title: 'Link do roteiro', desc: 'Mostra somente este roteiro, com roteiro completo, referência, datas e instruções.' },
};
async function openShare(kind, id, name) {
  let info;
  try { info = await api('GET', `/api/share/${kind}/${id}`); } catch (e) { return toast(e.message, 'err'); }
  const L = SHARE_LABEL[kind];
  openModal({
    title: L.title, size: 'modal-md',
    body: `<div class="share-box">
      ${name ? `<p class="share-name">${esc(name)}</p>` : ''}
      <p class="muted small">${esc(L.desc)} Quem receber o link apenas visualiza: não precisa de login e não consegue editar nada.</p>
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
  toast('Link de visualização copiado!');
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
          toast(planning ? 'Planejamento atualizado.' : 'Planejamento criado. Agora adicione os roteiros.');
          if (planning) render(); else location.hash = `#/planejamentos/${saved.id}`;
        } catch (err) { const el = $('.form-error', f); el.textContent = err.message; el.hidden = false; }
      });
    },
  });
}

/* ════════════════ Componentes de listagem ════════════════ */

function statusSummary(p) {
  const total = p.script_count;
  if (!total) return '<span class="muted small">Nenhum roteiro ainda</span>';
  const pct = (n) => `${(n / total) * 100}%`;
  const done = p.count_finalizado === total;
  return `<div class="sum">
    <div class="bar" title="${p.count_finalizado} de ${total} finalizados">
      <i class="b-finalizado" style="width:${pct(p.count_finalizado)}"></i><i class="b-edicao" style="width:${pct(p.count_edicao)}"></i><i class="b-aguardando" style="width:${pct(p.count_aguardando)}"></i>
    </div>
    <div class="sum-txt">
      ${done ? '<span class="ok-txt">✓ Todos os roteiros finalizados</span>' : `
        ${p.count_aguardando ? `<span class="tag tag-aguardando">${p.count_aguardando} aguardando</span>` : ''}
        ${p.count_edicao ? `<span class="tag tag-edicao">${p.count_edicao} em edição</span>` : ''}
        ${p.count_finalizado ? `<span class="tag tag-finalizado">${p.count_finalizado} finalizado${p.count_finalizado > 1 ? 's' : ''}</span>` : ''}`}
      ${p.count_atrasado ? `<span class="tag tag-late">${ic('alert')}${p.count_atrasado} atrasado${p.count_atrasado > 1 ? 's' : ''}</span>` : ''}
      ${p.count_proximo ? `<span class="tag tag-soon">${p.count_proximo} prazo próximo</span>` : ''}
    </div>
  </div>`;
}

function planningRows(list, { showClient = true } = {}) {
  if (!list.length) return '';
  return `<div class="list plist">
    <div class="list-head"><span>${showClient ? 'Cliente / planejamento' : 'Planejamento'}</span><span>Andamento dos roteiros</span><span class="ta-r">Ações</span></div>
    ${list.map((p) => `<div class="list-row ${p.archived ? 'is-archived' : ''}">
      <a class="pl-id" href="#/planejamentos/${p.id}">
        ${showClient ? avatar(p.client_logo, p.client_name, p.client_color, 'md') : `<span class="pl-ico">${ic('cal')}</span>`}
        <span><b>${showClient ? `<span class="muted-b">[${esc(p.client_name)}]</span> ` : ''}${esc(p.name)}</b>
        <span class="date-chip">${ic('cal')}${esc(period(p.start_date, p.end_date))}</span>
        ${p.archived ? '<span class="tag tag-arch">Arquivado</span>' : ''}</span>
      </a>
      <div class="pl-sum">${statusSummary(p)}</div>
      <div class="row-actions">
        <a class="btn btn-primary btn-sm" href="#/planejamentos/${p.id}">Gerenciar</a>
        <button class="btn btn-ghost btn-sm" data-action="copy" data-prefix="p" data-token="${p.share_token}" data-enabled="${p.share_enabled}" data-kind="planning" data-id="${p.id}" data-name="${esc(p.name)}" title="Copiar link do planejamento">${ic('link')}<span class="hide-md">Copiar link</span></button>
        ${menu([
          { label: 'Compartilhar / gerenciar link', icon: 'link', data: { action: 'share', kind: 'planning', id: p.id, name: `${p.client_name} · ${p.name}` } },
          { label: 'Abrir página pública', icon: 'ext', data: { action: 'open-public', prefix: 'p', token: p.share_token, enabled: p.share_enabled } },
          '-',
          { label: 'Editar planejamento', icon: 'edit', data: { action: 'edit-planning', id: p.id } },
          { label: p.archived ? 'Restaurar (desarquivar)' : 'Arquivar', icon: 'archive', data: { action: 'archive-planning', id: p.id, archived: p.archived ? '0' : '1' } },
          { label: 'Excluir planejamento', icon: 'trash', danger: true, data: { action: 'delete-planning', id: p.id, name: p.name } },
        ])}
      </div>
    </div>`).join('')}
  </div>`;
}

function scriptRows(list, { showContext = true } = {}) {
  if (!list.length) return '';
  return `<div class="list slist ${showContext ? '' : 'no-ctx'}">
    <div class="list-head"><span>Roteiro</span><span>Publicação</span><span>Envio do material</span><span>Status</span><span class="ta-r">Ações</span></div>
    ${list.map((s) => {
      const dl = deadlineState(s);
      return `<div class="list-row ${dl ? 'row-' + dl.cls : ''} ${s.status === 'finalizado' ? 'row-done' : ''}">
        <a class="s-name" href="#/roteiro/${s.id}">
          <span class="s-ico">${ic('video')}</span>
          <span><b>${esc(s.name)}</b>${showContext ? `<small>${esc(s.client_name)} · ${esc(s.planning_name)}</small>` : ''}
          ${s.reference_url ? '<small class="ref-mini">' + ic('link') + 'com referência</small>' : ''}</span>
        </a>
        <div class="s-date"><span class="m-label">Publicação</span>${esc(fmtDate(s.publish_date))}</div>
        <div class="s-date"><span class="m-label">Envio até</span>${esc(fmtDate(s.deadline_date))}${dl ? `<span class="dl dl-${dl.cls}">${esc(dl.label)}</span>` : ''}</div>
        <div class="s-status">${statusSelect(s)}</div>
        <div class="row-actions">
          <a class="icon-btn" href="#/roteiro/${s.id}" title="Editar roteiro">${ic('edit')}</a>
          <button class="icon-btn" data-action="copy" data-prefix="r" data-token="${s.share_token}" data-enabled="${s.share_enabled}" data-kind="script" data-id="${s.id}" data-name="${esc(s.name)}" title="Copiar link de visualização">${ic('link')}</button>
          ${menu([
            { label: 'Copiar link de visualização', icon: 'copy', data: { action: 'copy', prefix: 'r', token: s.share_token, enabled: s.share_enabled, kind: 'script', id: s.id, name: s.name } },
            { label: 'Abrir página pública', icon: 'ext', data: { action: 'open-public', prefix: 'r', token: s.share_token, enabled: s.share_enabled } },
            { label: 'Gerenciar link', icon: 'link', data: { action: 'share', kind: 'script', id: s.id, name: s.name } },
            '-',
            { label: 'Editar', icon: 'edit', data: { action: 'goto', href: `#/roteiro/${s.id}` } },
            { label: 'Duplicar', icon: 'dup', data: { action: 'duplicate-script', id: s.id } },
            { label: 'Excluir', icon: 'trash', danger: true, data: { action: 'delete-script', id: s.id, name: s.name } },
          ])}
        </div>
      </div>`;
    }).join('')}
  </div>`;
}

const empty = (title, text, cta = '') => `<div class="empty"><div class="empty-ico">${ic('video')}</div><h3>${esc(title)}</h3><p>${esc(text)}</p>${cta}</div>`;

/* ════════════════ Telas ════════════════ */

const ui = {
  clientsQ: '',
  plannings: { tab: 'planejamentos', client: '', from: '', to: '', status: '', q: '', archived: '0', prazo: '' },
  planning: { status: '', q: '' },
  client: { archived: '0', status: '', q: '' },
};

async function viewClients() {
  const clients = await api('GET', '/api/clients');
  const q = ui.clientsQ.toLowerCase();
  const list = clients.filter((c) => !q || c.name.toLowerCase().includes(q));
  app.innerHTML = `
    <div class="page-head">
      <div class="ph-title"><h1>Clientes</h1><span class="count">${clients.length}</span></div>
      <div class="ph-actions">
        <div class="search">${ic('search')}<input id="cq" type="search" placeholder="Buscar cliente…" value="${esc(ui.clientsQ)}"></div>
        <button class="btn btn-primary" data-action="new-client">${ic('plus')} Novo cliente</button>
      </div>
    </div>
    ${!clients.length ? empty('Nenhum cliente cadastrado', 'Comece adicionando o primeiro cliente da Atama.', `<button class="btn btn-primary" data-action="new-client">${ic('plus')} Adicionar cliente</button>`)
    : !list.length ? empty('Nenhum cliente encontrado', 'Tente outro termo de busca.')
    : `<div class="client-grid">${list.map((c) => `
      <article class="client-card" style="--c:${esc(c.color || '#0a6cd6')}">
        <div class="cc-tools">
          <button class="icon-btn" data-action="edit-client" data-id="${c.id}" title="Editar cliente">${ic('edit')}</button>
          <button class="icon-btn" data-action="delete-client" data-id="${c.id}" data-name="${esc(c.name)}" title="Excluir cliente">${ic('trash')}</button>
        </div>
        <a class="cc-main" href="#/clientes/${c.id}">
          ${avatar(c.logo, c.name, c.color, 'xl')}
          <h3>${esc(c.name)}</h3>
          <p class="cc-meta">${c.active_planning_count} planejamento${c.active_planning_count === 1 ? '' : 's'} ativo${c.active_planning_count === 1 ? '' : 's'} · ${c.script_count} roteiro${c.script_count === 1 ? '' : 's'}</p>
          <div class="cc-tags">
            ${c.count_aguardando ? `<span class="tag tag-aguardando">${c.count_aguardando} aguardando</span>` : ''}
            ${c.count_edicao ? `<span class="tag tag-edicao">${c.count_edicao} em edição</span>` : ''}
            ${c.count_atrasado ? `<span class="tag tag-late">${c.count_atrasado} atrasado${c.count_atrasado > 1 ? 's' : ''}</span>` : ''}
            ${c.script_count && !c.count_aguardando && !c.count_edicao ? '<span class="tag tag-finalizado">Tudo finalizado</span>' : ''}
          </div>
        </a>
        <div class="cc-label">Planejamentos</div>
        <div class="cc-foot">
          <a class="btn btn-soft btn-sm" href="#/clientes/${c.id}">Ver todos (${c.planning_count})</a>
          <button class="btn btn-primary btn-sm" data-action="new-planning" data-client="${c.id}">${ic('plus')} Novo</button>
        </div>
      </article>`).join('')}</div>`}`;
  const cq = $('#cq');
  if (cq) cq.addEventListener('input', debounce(() => { ui.clientsQ = cq.value; viewClients().then(() => { const n = $('#cq'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }); }, 200));
}

async function viewClient(id) {
  const st = ui.client;
  if (st.id !== id) Object.assign(st, { id, archived: '0', status: '', q: '' });
  const [c, plannings, scripts] = await Promise.all([
    api('GET', `/api/clients/${id}`),
    api('GET', `/api/plannings?client=${id}&archived=${st.archived}`),
    api('GET', `/api/scripts?client=${id}${st.status ? '&status=' + st.status : ''}${st.q ? '&q=' + encodeURIComponent(st.q) : ''}`),
  ]);
  const contact = [
    c.contact_name && `<span>${esc(c.contact_name)}</span>`,
    c.contact_phone && `<span>${esc(c.contact_phone)}</span>`,
    c.contact_email && `<a href="mailto:${esc(c.contact_email)}">${esc(c.contact_email)}</a>`,
    c.instagram && `<a href="https://instagram.com/${esc(c.instagram.replace(/^@/, ''))}" target="_blank" rel="noopener">${esc(c.instagram.startsWith('@') ? c.instagram : '@' + c.instagram)}</a>`,
  ].filter(Boolean).join('<i class="dot-sep"></i>');

  app.innerHTML = `
    <nav class="crumbs"><a href="#/clientes">Clientes</a><span>/</span><b>${esc(c.name)}</b></nav>
    <section class="hero" style="--c:${esc(c.color || '#0a6cd6')}">
      ${avatar(c.logo, c.name, c.color, 'xl')}
      <div class="hero-txt">
        <h1>${esc(c.name)}</h1>
        ${contact ? `<div class="contact">${contact}</div>` : ''}
        ${c.notes ? `<p class="notes">${esc(c.notes)}</p>` : ''}
      </div>
      <div class="hero-actions">
        <button class="btn btn-ghost btn-sm" data-action="copy" data-prefix="c" data-token="${c.share_token}" data-enabled="${c.share_enabled}" data-kind="client" data-id="${c.id}" data-name="${esc(c.name)}">${ic('link')} Copiar link do cliente</button>
        <button class="btn btn-ghost btn-sm" data-action="edit-client" data-id="${c.id}">${ic('edit')} Editar</button>
        ${menu([
          { label: 'Gerenciar link do cliente', icon: 'link', data: { action: 'share', kind: 'client', id: c.id, name: c.name } },
          { label: 'Abrir página pública', icon: 'ext', data: { action: 'open-public', prefix: 'c', token: c.share_token, enabled: c.share_enabled } },
          '-',
          { label: 'Excluir cliente', icon: 'trash', danger: true, data: { action: 'delete-client', id: c.id, name: c.name, back: '1' } },
        ])}
      </div>
    </section>

    <div class="stats">
      <div class="stat"><b>${c.active_planning_count}</b><span>Planejamentos ativos</span></div>
      <div class="stat"><b>${c.script_count}</b><span>Roteiros no total</span></div>
      <div class="stat s-aguardando"><b>${c.count_aguardando}</b><span>Aguardando material</span></div>
      <div class="stat s-edicao"><b>${c.count_edicao}</b><span>Em edição</span></div>
      <div class="stat s-finalizado"><b>${c.count_finalizado}</b><span>Finalizados</span></div>
      <div class="stat ${c.count_atrasado ? 's-late' : ''}"><b>${c.count_atrasado}</b><span>Prazos vencidos</span></div>
    </div>

    <section class="section">
      <div class="section-head">
        <h2>Planejamentos</h2>
        <div class="seg" role="tablist">
          <button class="${st.archived === '0' ? 'on' : ''}" data-action="client-archived" data-v="0">Ativos</button>
          <button class="${st.archived === '1' ? 'on' : ''}" data-action="client-archived" data-v="1">Arquivados</button>
        </div>
        <button class="btn btn-primary btn-sm ml-auto" data-action="new-planning" data-client="${c.id}">${ic('plus')} Novo planejamento</button>
      </div>
      ${plannings.length ? planningRows(plannings, { showClient: false })
        : st.archived === '1' ? empty('Nenhum planejamento arquivado', 'Planejamentos arquivados ficam guardados aqui como histórico.')
        : empty('Nenhum planejamento ativo', 'Crie o primeiro planejamento deste cliente, por exemplo "Janeiro 2027".', `<button class="btn btn-primary" data-action="new-planning" data-client="${c.id}">${ic('plus')} Criar planejamento</button>`)}
    </section>

    <section class="section">
      <div class="section-head">
        <h2>Todos os roteiros do cliente</h2>
        <span class="muted small">Inclui planejamentos anteriores e arquivados</span>
      </div>
      <div class="filters">
        <div class="search">${ic('search')}<input id="csq" type="search" placeholder="Pesquisar roteiro pelo nome…" value="${esc(st.q)}"></div>
        ${statusChips(st.status, 'client-status')}
      </div>
      ${scripts.length ? scriptRows(scripts.map((s) => ({ ...s })), { showContext: true }) : empty('Nenhum roteiro encontrado', st.q || st.status ? 'Ajuste a busca ou os filtros.' : 'Os roteiros criados nos planejamentos aparecem aqui.')}
    </section>`;
  const csq = $('#csq');
  csq.addEventListener('input', debounce(() => { st.q = csq.value; viewClient(id).then(() => { const n = $('#csq'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }); }, 250));
}

function statusChips(cur, action, extra = []) {
  const items = [['', 'Todos'], ['aguardando', 'Aguardando material'], ['edicao', 'Em edição'], ['finalizado', 'Finalizado'], ...extra];
  return `<div class="chips">${items.map(([v, l]) => `<button class="chip ${v === cur ? 'on' : ''}" data-action="${action}" data-v="${v}">${v && STATUS[v] ? `<i class="c-${v}"></i>` : v === 'atrasado' ? '<i class="c-late"></i>' : v === 'proximo' ? '<i class="c-soon"></i>' : ''}${esc(l)}</button>`).join('')}</div>`;
}

async function viewPlannings() {
  const st = ui.plannings;
  const qs = new URLSearchParams();
  if (st.client) qs.set('client', st.client);
  if (st.from) qs.set('from', st.from);
  if (st.to) qs.set('to', st.to);
  if (st.q) qs.set('q', st.q);
  let data, scripts;
  const [clients, dash] = await Promise.all([api('GET', '/api/clients'), api('GET', '/api/dashboard')]);
  if (st.tab === 'planejamentos') {
    qs.set('archived', st.archived);
    data = await api('GET', '/api/plannings?' + qs);
    if (st.status) data = data.filter((p) => p['count_' + st.status] > 0);
  } else {
    if (st.status) qs.set('status', st.status);
    if (st.prazo) qs.set('prazo', st.prazo);
    scripts = await api('GET', '/api/scripts?' + qs);
  }
  const anyFilter = st.client || st.from || st.to || st.q || st.status || st.prazo;

  app.innerHTML = `
    <div class="page-head">
      <div class="ph-title"><h1>Planejamentos</h1></div>
      <div class="ph-actions">
        <button class="btn btn-ghost" data-action="share" data-kind="global" data-id="all">${ic('link')} Link geral de todos os roteiros</button>
        <button class="btn btn-primary" data-action="new-planning">${ic('plus')} Novo planejamento</button>
      </div>
    </div>

    ${dash.atrasados || dash.proximos ? `<div class="alerts">
      ${dash.atrasados ? `<button class="alert alert-late" data-action="prazo" data-v="atrasado">${ic('alert')}<b>${dash.atrasados}</b> roteiro${dash.atrasados > 1 ? 's' : ''} com prazo de envio vencido</button>` : ''}
      ${dash.proximos ? `<button class="alert alert-soon" data-action="prazo" data-v="proximo">${ic('cal')}<b>${dash.proximos}</b> com prazo nos próximos 3 dias</button>` : ''}
    </div>` : ''}

    <div class="tabs">
      <button class="${st.tab === 'planejamentos' ? 'on' : ''}" data-action="tab" data-v="planejamentos">Por planejamento</button>
      <button class="${st.tab === 'roteiros' ? 'on' : ''}" data-action="tab" data-v="roteiros">Todos os roteiros</button>
    </div>

    <div class="toolbar">
      <div class="search">${ic('search')}<input id="pq" type="search" placeholder="${st.tab === 'roteiros' ? 'Pesquisar pelo nome do roteiro…' : 'Pesquisar planejamento ou cliente…'}" value="${esc(st.q)}"></div>
      <select id="pc" class="sel" aria-label="Cliente"><option value="">Todos os clientes</option>${clients.map((c) => `<option value="${c.id}" ${c.id === st.client ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
      <div class="range"><span>${st.tab === 'roteiros' ? 'Publicação' : 'Período'}</span>${dateField({ id: 'pf', value: st.from, label: 'Data inicial', compact: true })}<span>até</span>${dateField({ id: 'pt', value: st.to, label: 'Data final', compact: true })}</div>
      ${st.tab === 'planejamentos' ? `<div class="seg">
        <button class="${st.archived === '0' ? 'on' : ''}" data-action="archived" data-v="0">Ativos</button>
        <button class="${st.archived === '1' ? 'on' : ''}" data-action="archived" data-v="1">Arquivados</button>
      </div>` : ''}
      ${anyFilter ? '<button class="btn btn-link btn-sm" data-action="clear-filters">Limpar filtros</button>' : ''}
    </div>
    ${statusChips(st.tab === 'roteiros' && st.prazo ? st.prazo : st.status, 'pstatus', st.tab === 'roteiros' ? [['proximo', 'Prazo próximo'], ['atrasado', 'Prazo vencido']] : [])}

    <div class="mt">
    ${st.tab === 'planejamentos'
      ? (data.length ? planningRows(data) : empty(anyFilter ? 'Nenhum planejamento encontrado' : st.archived === '1' ? 'Nenhum planejamento arquivado' : 'Nenhum planejamento ainda', anyFilter ? 'Ajuste os filtros para ver mais resultados.' : 'Entre em um cliente e crie o primeiro planejamento.', anyFilter ? '' : `<button class="btn btn-primary" data-action="new-planning">${ic('plus')} Novo planejamento</button>`))
      : (scripts.length ? `<p class="muted small result-count">${scripts.length} roteiro${scripts.length > 1 ? 's' : ''}</p>${scriptRows(scripts)}` : empty('Nenhum roteiro encontrado', anyFilter ? 'Ajuste os filtros para ver mais resultados.' : 'Os roteiros cadastrados em qualquer planejamento aparecem aqui.'))}
    </div>`;

  const reload = () => viewPlannings();
  const pq = $('#pq');
  pq.addEventListener('input', debounce(() => { st.q = pq.value; reload().then(() => { const n = $('#pq'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }); }, 250));
  $('#pc').addEventListener('change', (e) => { st.client = e.target.value; reload(); });
  $('#pf').addEventListener('change', (e) => { st.from = e.target.value; reload(); });
  $('#pt').addEventListener('change', (e) => { st.to = e.target.value; reload(); });
}

async function viewPlanning(id) {
  const st = ui.planning;
  if (st.id !== id) Object.assign(st, { id, status: '', q: '' });
  const p = await api('GET', `/api/plannings/${id}`);
  const q = st.q.toLowerCase();
  const list = p.scripts.filter((s) => (!st.status || (st.status === 'atrasado' ? deadlineState(s)?.cls === 'late' : st.status === 'proximo' ? deadlineState(s)?.cls === 'soon' : s.status === st.status)) && (!q || s.name.toLowerCase().includes(q)));

  app.innerHTML = `
    <nav class="crumbs"><a href="#/planejamentos">Planejamentos</a><span>/</span><a href="#/clientes/${p.client_id}">${esc(p.client_name)}</a><span>/</span><b>${esc(p.name)}</b></nav>
    <section class="plan-hero">
      <div class="ph-id">
        ${avatar(p.client_logo, p.client_name, p.client_color, 'lg')}
        <div>
          <h1><span class="muted-b">[${esc(p.client_name)}]</span> ${esc(p.name)}</h1>
          <span class="date-chip">${ic('cal')}${esc(period(p.start_date, p.end_date))}</span>
          ${p.archived ? '<span class="tag tag-arch">Arquivado</span>' : ''}
        </div>
      </div>
      <div class="hero-actions">
        <button class="btn btn-ghost btn-sm" data-action="copy" data-prefix="p" data-token="${p.share_token}" data-enabled="${p.share_enabled}" data-kind="planning" data-id="${p.id}" data-name="${esc(p.name)}">${ic('link')} Copiar link do planejamento</button>
        <button class="btn btn-ghost btn-sm" data-action="open-public" data-prefix="p" data-token="${p.share_token}" data-enabled="${p.share_enabled}" title="Ver como o profissional verá">${ic('ext')}<span class="hide-md">Visualizar</span></button>
        ${menu([
          { label: 'Gerenciar link do planejamento', icon: 'link', data: { action: 'share', kind: 'planning', id: p.id, name: `${p.client_name} · ${p.name}` } },
          { label: 'Link do cliente', icon: 'link', data: { action: 'share', kind: 'client', id: p.client_id, name: p.client_name } },
          '-',
          { label: 'Editar planejamento', icon: 'edit', data: { action: 'edit-planning', id: p.id } },
          { label: p.archived ? 'Restaurar (desarquivar)' : 'Arquivar', icon: 'archive', data: { action: 'archive-planning', id: p.id, archived: p.archived ? '0' : '1' } },
          { label: 'Excluir planejamento', icon: 'trash', danger: true, data: { action: 'delete-planning', id: p.id, name: p.name, back: p.client_id } },
        ])}
      </div>
    </section>

    <div class="plan-summary">${statusSummary(p)}</div>

    <div class="section-head">
      <h2>Roteiros <span class="count">${p.scripts.length}</span></h2>
      <a class="btn btn-primary ml-auto" href="#/roteiro/novo/${p.id}">${ic('plus')} Novo roteiro</a>
    </div>
    ${p.scripts.length ? `
      <div class="filters">
        <div class="search">${ic('search')}<input id="sq" type="search" placeholder="Pesquisar roteiro…" value="${esc(st.q)}"></div>
        ${statusChips(st.status, 'plan-status', [['proximo', 'Prazo próximo'], ['atrasado', 'Prazo vencido']])}
      </div>
      ${list.length ? scriptRows(list, { showContext: false }) : empty('Nenhum roteiro com esses filtros', 'Ajuste a busca ou o status.')}`
    : empty('Nenhum roteiro neste planejamento', 'Adicione o primeiro roteiro de vídeo para começar.', `<a class="btn btn-primary" href="#/roteiro/novo/${p.id}">${ic('plus')} Adicionar roteiro</a>`)}`;
  const sq = $('#sq');
  if (sq) sq.addEventListener('input', debounce(() => { st.q = sq.value; viewPlanning(id).then(() => { const n = $('#sq'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }); }, 150));
}

/* ── Formulário de roteiro ── */

let formGuard = null; // função que retorna true se houver alterações não salvas

async function viewScriptForm(scriptId, planningId) {
  const s = scriptId ? await api('GET', `/api/scripts/${scriptId}`) : null;
  const p = await api('GET', `/api/plannings/${s ? s.planning_id : planningId}`);
  const isNew = !s;
  const data = s || { name: '', body_html: '', instructions_html: '', reference_url: '', publish_date: p.start_date && p.start_date >= todayISO() ? p.start_date : '', deadline_date: '', status: 'aguardando' };
  const draftKey = `atama-draft:${s ? s.id : 'new:' + p.id}`;

  app.innerHTML = `
    <nav class="crumbs"><a href="#/planejamentos">Planejamentos</a><span>/</span><a href="#/planejamentos/${p.id}">${esc(p.client_name)} · ${esc(p.name)}</a><span>/</span><b>${isNew ? 'Novo roteiro' : 'Editar roteiro'}</b></nav>
    <form id="sf" class="script-form" novalidate>
      <header class="sf-head">
        <div class="ph-id">
          ${avatar(p.client_logo, p.client_name, p.client_color, 'lg')}
          <div><b class="sf-title">[${esc(p.client_name)}] ${esc(p.name)}</b>
          <span class="date-chip">${ic('cal')}${esc(period(p.start_date, p.end_date))}</span></div>
        </div>
        <div class="sf-head-right">
          <span class="sf-mode">${isNew ? 'Novo roteiro' : 'Editar roteiro'}</span>
          <label class="status-sel big st-${data.status}"><i></i>
            <select name="status" aria-label="Status">${Object.entries(STATUS).map(([k, v]) => `<option value="${k}" ${k === data.status ? 'selected' : ''}>${esc(v.label)}</option>`).join('')}</select>
          </label>
        </div>
      </header>
      <div id="draft-banner"></div>
      <div class="sf-body">
        <div class="sf-left">
          <label class="field"><span>Nome do roteiro *</span><input name="name" maxlength="200" required value="${esc(data.name)}" placeholder="Ex.: Apresentação de produto, Vídeo institucional…"></label>
          <div class="field"><span>Tipo de roteiro</span><div class="type-card">${ic('video')}<div><b>Roteiro de vídeo</b><small>Instruções para gravação de vídeo</small></div></div></div>
          <label class="field"><span>Link de referência</span>
            <div class="input-ic">${ic('link')}<input name="reference_url" inputmode="url" value="${esc(data.reference_url || '')}" placeholder="https://www.instagram.com/p/…">
            <a class="icon-btn" id="ref-open" target="_blank" rel="noopener noreferrer" title="Abrir referência em nova aba" ${data.reference_url ? `href="${esc(data.reference_url)}"` : 'hidden'}>${ic('ext')}</a></div>
            <small class="hint">Pinterest, Instagram, TikTok, YouTube… cole o link completo.</small>
          </label>
          <div class="two">
            <div class="field"><span>Data de publicação</span>${dateField({ name: 'publish_date', value: data.publish_date, label: 'Data de publicação' })}</div>
            <div class="field"><span>Data limite de envio</span>${dateField({ name: 'deadline_date', value: data.deadline_date, label: 'Data limite de envio' })}</div>
          </div>
          <p class="hint" id="dl-hint"></p>
          ${s ? `<div class="sf-share">
            <b>Compartilhar com o profissional</b>
            <small>Página somente leitura, sem login, ideal para enviar pelo WhatsApp.</small>
            <div class="btn-row">
              <button type="button" class="btn btn-ghost btn-sm" data-action="copy" data-prefix="r" data-token="${s.share_token}" data-enabled="${s.share_enabled}" data-kind="script" data-id="${s.id}" data-name="${esc(s.name)}">${ic('copy')} Copiar link de visualização</button>
              <button type="button" class="btn btn-ghost btn-sm" data-action="open-public" data-prefix="r" data-token="${s.share_token}" data-enabled="${s.share_enabled}">${ic('ext')} Abrir</button>
              <button type="button" class="btn btn-link btn-sm" data-action="share" data-kind="script" data-id="${s.id}" data-name="${esc(s.name)}">Gerenciar link</button>
            </div>
          </div>` : '<p class="hint">O link de visualização é gerado automaticamente ao salvar o roteiro.</p>'}
        </div>
        <div class="sf-right">
          <div class="field"><span>Roteiro</span><div id="ed-body"></div>
            <small class="hint">Use <b>+ Cena</b> para separar as cenas e <b>Fala</b> para destacar o que deve ser dito.</small></div>
        </div>
        <div class="sf-full">
          <div class="field"><span>Instruções adicionais</span><div id="ed-instr"></div></div>
        </div>
      </div>
      <p class="form-error" hidden></p>
      <footer class="sf-foot">
        ${s ? `<button type="button" class="btn btn-link danger" data-action="delete-script" data-id="${s.id}" data-name="${esc(s.name)}" data-back="${p.id}">${ic('trash')} Excluir</button>
               <button type="button" class="btn btn-ghost" data-action="duplicate-script" data-id="${s.id}" data-open="1">${ic('dup')} Duplicar</button>` : ''}
        <span class="ml-auto save-state muted small" id="save-state"></span>
        <a class="btn btn-ghost" href="#/planejamentos/${p.id}">Cancelar</a>
        ${isNew ? '<button type="button" class="btn btn-ghost" id="save-new">Salvar e adicionar outro</button>' : ''}
        <button type="submit" class="btn btn-primary">${isNew ? 'Adicionar roteiro' : 'Salvar alterações'} →</button>
      </footer>
    </form>`;

  const f = $('#sf');
  const edBody = createEditor($('#ed-body'), { html: data.body_html, placeholder: 'Escreva o roteiro completo aqui. Ex.: Cena 1 — abertura no balcão da loja…', minHeight: 380, scenes: true });
  const edInstr = createEditor($('#ed-instr'), { html: data.instructions_html, placeholder: 'Orientações complementares: usar takes já gravados, seguir identidade visual, trilha sonora…', minHeight: 140 });

  const collect = () => ({
    name: f.name.value, status: f.status.value, reference_url: f.reference_url.value,
    publish_date: f.publish_date.value, deadline_date: f.deadline_date.value,
    body_html: edBody.getHTML(), instructions_html: edInstr.getHTML(),
  });
  const initial = JSON.stringify(collect());
  let saving = false;
  const dirty = () => !saving && JSON.stringify(collect()) !== initial;
  formGuard = dirty;

  const stateEl = $('#save-state');
  const saveDraft = debounce(() => {
    if (!f.isConnected) return;
    if (dirty()) { localStorage.setItem(draftKey, JSON.stringify({ at: Date.now(), data: collect() })); stateEl.textContent = 'Alterações não salvas · rascunho guardado neste navegador'; }
    else { localStorage.removeItem(draftKey); stateEl.textContent = ''; }
  }, 600);
  f.addEventListener('input', saveDraft);
  f.addEventListener('change', saveDraft);
  edBody.onChange(saveDraft); edInstr.onChange(saveDraft);

  // Rascunho local (proteção contra perda de dados)
  try {
    const d = JSON.parse(localStorage.getItem(draftKey) || 'null');
    if (d && JSON.stringify(d.data) !== initial) {
      const when = new Date(d.at).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
      $('#draft-banner').innerHTML = `<div class="draft">${ic('alert')}<span>Há um rascunho não salvo de <b>${when}</b>.</span><button type="button" class="btn btn-sm btn-primary" id="dr-yes">Restaurar</button><button type="button" class="btn btn-sm btn-link" id="dr-no">Descartar</button></div>`;
      $('#dr-yes').onclick = () => {
        const dd = d.data;
        f.name.value = dd.name; f.status.value = dd.status; f.reference_url.value = dd.reference_url || '';
        setDateValue(f.publish_date, dd.publish_date || ''); setDateValue(f.deadline_date, dd.deadline_date || '');
        $('#ed-body .ed-area').innerHTML = dd.body_html || ''; $('#ed-instr .ed-area').innerHTML = dd.instructions_html || '';
        $$('.ed-area', f).forEach((a) => a.dispatchEvent(new Event('input')));
        f.status.dispatchEvent(new Event('change')); f.reference_url.dispatchEvent(new Event('input'));
        $('#draft-banner').innerHTML = '';
        toast('Rascunho restaurado. Lembre-se de salvar.');
      };
      $('#dr-no').onclick = () => { localStorage.removeItem(draftKey); $('#draft-banner').innerHTML = ''; };
    }
  } catch { /* noop */ }

  const stSel = $('.status-sel', f);
  f.status.addEventListener('change', () => { stSel.className = `status-sel big st-${f.status.value}`; updateHint(); });
  const refOpen = $('#ref-open');
  f.reference_url.addEventListener('input', () => {
    const v = f.reference_url.value.trim();
    refOpen.hidden = !v;
    if (v) refOpen.href = /^https?:\/\//i.test(v) ? v : 'https://' + v;
  });
  const updateHint = () => {
    const dl = deadlineState({ deadline_date: f.deadline_date.value, status: f.status.value });
    const h = $('#dl-hint');
    let msg = dl ? `<span class="dl dl-${dl.cls}">${esc(dl.label)}</span>` : '';
    if (f.deadline_date.value && f.publish_date.value && f.deadline_date.value > f.publish_date.value) msg += ' <span class="dl dl-soon">Atenção: o envio está depois da publicação.</span>';
    h.innerHTML = msg;
  };
  f.publish_date.addEventListener('change', updateHint);
  f.deadline_date.addEventListener('change', updateHint);
  updateHint();

  const save = async (after) => {
    const err = $('.form-error', f);
    err.hidden = true;
    if (!f.name.value.trim()) { err.textContent = 'Preencha o nome do roteiro.'; err.hidden = false; f.name.focus(); return; }
    const badDate = $$('.df-text', f).find((t) => t.value && !brToIso(t.value));
    if (badDate) { err.textContent = `Data inválida em "${badDate.getAttribute('aria-label')}". Use o formato dd/mm/aaaa.`; err.hidden = false; badDate.closest('.datefield').classList.add('df-invalid'); badDate.focus(); return; }
    const body = collect();
    try {
      saving = true;
      const saved = isNew ? await api('POST', '/api/scripts', { ...body, planning_id: p.id }) : await api('PUT', `/api/scripts/${s.id}`, body);
      localStorage.removeItem(draftKey);
      formGuard = null;
      if (after === 'stay') { toast('Alterações salvas.'); saving = false; return viewScriptForm(saved.id); }
      if (after === 'new') { toast('Roteiro adicionado. Preencha o próximo.'); return viewScriptForm(null, p.id); }
      toast(isNew ? 'Roteiro adicionado!' : 'Alterações salvas.');
      location.hash = `#/planejamentos/${p.id}`;
    } catch (e2) { saving = false; err.textContent = e2.message; err.hidden = false; err.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
  };
  f.addEventListener('submit', (e) => { e.preventDefault(); save(); });
  const sn = $('#save-new'); if (sn) sn.addEventListener('click', () => save('new'));
  f.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(isNew ? undefined : 'stay'); } });
  if (isNew) f.name.focus();
}

/* ════════════════ Ações globais (delegação) ════════════════ */

const actions = {
  'new-client': () => clientForm(),
  'edit-client': async (el) => clientForm(await api('GET', `/api/clients/${el.dataset.id}`)),
  'delete-client': async (el) => {
    const ok = await confirmDialog({ title: 'Excluir cliente?', danger: true, confirm: 'Excluir definitivamente',
      message: `Tem certeza que deseja excluir <b>${esc(el.dataset.name)}</b>? Todos os planejamentos e roteiros deste cliente também serão excluídos e os links públicos deixarão de funcionar. Esta ação não pode ser desfeita.` });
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
      message: `Excluir o planejamento <b>${esc(el.dataset.name)}</b> e todos os seus roteiros? Os links públicos deixarão de funcionar. Se quiser apenas guardar como histórico, use <b>Arquivar</b>.` });
    if (!ok) return;
    await api('DELETE', `/api/plannings/${el.dataset.id}`);
    toast('Planejamento excluído.');
    if (el.dataset.back) location.hash = `#/clientes/${el.dataset.back}`; else render();
  },
  'delete-script': async (el) => {
    const ok = await confirmDialog({ title: 'Excluir roteiro?', danger: true, confirm: 'Excluir roteiro',
      message: `Excluir o roteiro <b>${esc(el.dataset.name)}</b>? O link de visualização deixará de funcionar.` });
    if (!ok) return;
    await api('DELETE', `/api/scripts/${el.dataset.id}`);
    toast('Roteiro excluído.');
    formGuard = null;
    if (el.dataset.back) location.hash = `#/planejamentos/${el.dataset.back}`; else render();
  },
  'duplicate-script': async (el) => {
    if (el.dataset.open && formGuard && formGuard() && !await confirmDialog({ title: 'Alterações não salvas', message: 'A cópia será feita a partir da última versão salva. Deseja continuar e descartar as alterações atuais?', confirm: 'Duplicar mesmo assim' })) return;
    const copy = await api('POST', `/api/scripts/${el.dataset.id}/duplicate`, {});
    toast('Roteiro duplicado. A cópia já está aberta para edição.');
    formGuard = null;
    location.hash = `#/roteiro/${copy.id}`;
  },
  share: (el) => openShare(el.dataset.kind, el.dataset.id, el.dataset.name),
  copy: (el) => quickCopy(el.dataset.prefix, el.dataset.token, el.dataset.enabled, el.dataset.kind, el.dataset.id, el.dataset.name),
  'open-public': (el) => {
    if (el.dataset.enabled === '0') return toast('Este link está desativado.', 'err');
    window.open(`/${el.dataset.prefix}/${el.dataset.token}`, '_blank', 'noopener');
  },
  goto: (el) => { location.hash = el.dataset.href; },
  logout: async () => { await api('POST', '/api/logout'); location.href = '/login'; },
  tab: (el) => { ui.plannings.tab = el.dataset.v; ui.plannings.status = ''; ui.plannings.prazo = ''; render(); },
  archived: (el) => { ui.plannings.archived = el.dataset.v; render(); },
  pstatus: (el) => {
    const v = el.dataset.v;
    if (v === 'atrasado' || v === 'proximo') { ui.plannings.prazo = v; ui.plannings.status = ''; } else { ui.plannings.status = v; ui.plannings.prazo = ''; }
    render();
  },
  prazo: (el) => { Object.assign(ui.plannings, { tab: 'roteiros', prazo: el.dataset.v, status: '', archived: '0' }); render(); },
  'clear-filters': () => { Object.assign(ui.plannings, { client: '', from: '', to: '', status: '', q: '', prazo: '' }); render(); },
  'plan-status': (el) => { ui.planning.status = el.dataset.v; render(); },
  'client-status': (el) => { ui.client.status = el.dataset.v; render(); },
  'client-archived': (el) => { ui.client.archived = el.dataset.v; render(); },
};

document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-action]');
  if (!el || el.dataset.action === 'toggle-menu') return;
  const fn = actions[el.dataset.action];
  if (!fn) return;
  e.preventDefault();
  $$('.menu.open').forEach((m) => m.classList.remove('open'));
  try { await fn(el, e); } catch (err) { toast(err.message, 'err'); }
});

// Alteração rápida de status direto na listagem
document.addEventListener('change', async (e) => {
  const sel = e.target.closest('select[data-change="status"]');
  if (!sel) return;
  const wrap = sel.closest('.status-sel');
  const prev = [...wrap.classList].find((c) => c.startsWith('st-'));
  wrap.classList.remove(prev); wrap.classList.add('st-' + sel.value);
  try {
    await api('PATCH', `/api/scripts/${sel.dataset.id}/status`, { status: sel.value });
    toast(`Status: ${STATUS[sel.value].label}`);
    refreshQuiet();
  } catch (err) {
    toast(err.message, 'err');
    wrap.classList.remove('st-' + sel.value); wrap.classList.add(prev); sel.value = prev.slice(3);
  }
});

/* ════════════════ Roteador ════════════════ */

let currentHash = location.hash;
async function render() {
  const h = location.hash || '#/clientes';
  const parts = h.replace(/^#\/?/, '').split('/');
  $$('.nav a').forEach((a) => a.classList.toggle('on', a.dataset.nav === (parts[0] === 'roteiro' || parts[0] === 'planejamentos' ? 'planejamentos' : 'clientes')));
  try {
    if (parts[0] === 'clientes' && parts[1]) await viewClient(parts[1]);
    else if (parts[0] === 'planejamentos' && parts[1]) await viewPlanning(parts[1]);
    else if (parts[0] === 'planejamentos') await viewPlannings();
    else if (parts[0] === 'roteiro' && parts[1] === 'novo') await viewScriptForm(null, parts[2]);
    else if (parts[0] === 'roteiro' && parts[1]) await viewScriptForm(parts[1]);
    else await viewClients();
  } catch (err) {
    app.innerHTML = empty('Não foi possível carregar', err.message, '<a class="btn btn-primary" href="#/clientes">Voltar para Clientes</a>');
  }
}
// Recarrega a tela atual mantendo a rolagem (usado após mudanças rápidas)
async function refreshQuiet() {
  if (/^#\/roteiro\//.test(location.hash)) return;
  const y = scrollY;
  await render();
  scrollTo(0, y);
}

window.addEventListener('hashchange', async () => {
  if (formGuard && formGuard()) {
    const target = location.hash;
    history.replaceState(null, '', currentHash);
    const ok = await confirmDialog({ title: 'Descartar alterações?', message: 'Há alterações não salvas neste roteiro. Um rascunho fica guardado neste navegador, mas é recomendável salvar antes de sair.', confirm: 'Sair sem salvar', danger: true });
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

if (!location.hash) history.replaceState(null, '', '#/clientes');
currentHash = location.hash;
render();
