'use strict';
// Sanitizador HTML por lista de permissões (allowlist).
// Tudo o que vem do editor de texto passa por aqui antes de ser salvo,
// garantindo que as páginas públicas nunca executem scripts injetados.

const ALLOWED = new Set([
  'p', 'br', 'b', 'strong', 'i', 'em', 'u', 's', 'ul', 'ol', 'li',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'a', 'hr', 'div', 'mark',
]);
const VOID = new Set(['br', 'hr']);
// Elementos cujo conteúdo inteiro deve ser descartado.
const DROP_CONTENT = new Set(['script', 'style', 'iframe', 'object', 'embed', 'noscript', 'template', 'svg', 'math', 'title', 'head', 'textarea', 'select']);
const RENAME = { strong: 'b', em: 'i', div: 'p', h1: 'h3', h2: 'h3', h4: 'h3', h5: 'h3', h6: 'h3' };

function decodeEntities(s) {
  return s
    .replace(/&#x([0-9a-f]+);?/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);?/g, (_, d) => String.fromCodePoint(parseInt(d, 10)))
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
}

function escAttr(s) {
  return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function safeUrl(raw) {
  const url = decodeEntities(raw || '').replace(/[\u0000-\u0020\u007f]/g, '');
  if (/^(https?:|mailto:)/i.test(url)) return url;
  return null;
}

function sanitizeHtml(input) {
  const html = String(input || '');
  let out = '';
  let i = 0;
  const stack = [];
  const tagRe = /<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/y;

  while (i < html.length) {
    const ch = html[i];
    if (ch === '<') {
      if (html.startsWith('<!--', i)) {
        const end = html.indexOf('-->', i + 4);
        i = end === -1 ? html.length : end + 3;
        continue;
      }
      if (html[i + 1] === '!' || html[i + 1] === '?') {
        const end = html.indexOf('>', i);
        i = end === -1 ? html.length : end + 1;
        continue;
      }
      tagRe.lastIndex = i;
      const m = tagRe.exec(html);
      if (!m) { out += '&lt;'; i++; continue; }
      i = tagRe.lastIndex;
      const closing = m[1] === '/';
      let name = m[2].toLowerCase();
      const attrs = m[3] || '';

      if (DROP_CONTENT.has(name)) {
        if (!closing && !/\/\s*$/.test(attrs)) {
          const closeRe = new RegExp('</' + name + '\\s*>', 'ig');
          closeRe.lastIndex = i;
          const cm = closeRe.exec(html);
          i = cm ? closeRe.lastIndex : html.length;
        }
        continue;
      }
      if (!ALLOWED.has(name)) continue; // remove a tag, mantém o texto
      name = RENAME[name] || name;

      if (VOID.has(name)) { if (!closing) out += `<${name}>`; continue; }

      if (closing) {
        const idx = stack.lastIndexOf(name);
        if (idx === -1) continue;
        while (stack.length > idx) out += `</${stack.pop()}>`;
        continue;
      }

      if (name === 'a') {
        const hm = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(attrs);
        const href = hm ? safeUrl(hm[1] ?? hm[2] ?? hm[3]) : null;
        if (!href) continue; // link inválido: mantém só o texto
        out += `<a href="${escAttr(href)}" target="_blank" rel="noopener noreferrer nofollow">`;
      } else {
        out += `<${name}>`;
      }
      stack.push(name);
      continue;
    }
    if (ch === '>') { out += '&gt;'; i++; continue; }
    if (ch === '&') {
      const em = /^&(#\d+|#x[0-9a-f]+|[a-z][a-z0-9]*);/i.exec(html.slice(i, i + 12));
      if (em) { out += em[0]; i += em[0].length; } else { out += '&amp;'; i++; }
      continue;
    }
    out += ch;
    i++;
  }
  while (stack.length) out += `</${stack.pop()}>`;
  // Remove parágrafos vazios repetidos e espaços sobrando
  out = out.replace(/(<p>(\s|&nbsp;|<br>)*<\/p>\s*){2,}/g, '<p><br></p>').trim();
  if (/^(<p>(\s|&nbsp;|<br>)*<\/p>|<br>|\s)*$/.test(out)) return '';
  return linkify(out);
}

// Transforma endereços digitados no texto (https://… ou www.…) em links clicáveis.
// Recebe HTML já filtrado: só mexe no texto fora das tags e fora de links existentes.
function linkify(html) {
  let inLink = 0;
  return html.split(/(<[^>]+>)/).map((part) => {
    if (part.startsWith('<')) {
      if (/^<a\b/i.test(part)) inLink++;
      else if (/^<\/a>/i.test(part)) inLink = Math.max(0, inLink - 1);
      return part;
    }
    if (inLink) return part;
    return part.replace(/\b(?:https?:\/\/|www\.)[^\s<>"']+/gi, (m) => {
      const trail = (m.match(/[.,;:!?)\]]+$/) || [''])[0];
      const u = trail ? m.slice(0, -trail.length) : m;
      if (u.length < 8) return m;
      const href = /^www\./i.test(u) ? 'https://' + u : u;
      return `<a href="${href}" target="_blank" rel="noopener noreferrer nofollow">${u}</a>${trail}`;
    });
  }).join('');
}

function htmlToText(html) {
  return decodeEntities(String(html || '').replace(/<(br|\/p|\/li|\/h3|\/blockquote)>/g, ' ').replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
}

module.exports = { sanitizeHtml, safeUrl, htmlToText };
