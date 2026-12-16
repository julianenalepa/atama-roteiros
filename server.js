'use strict';
// Verifica a versão do Node antes de tudo (o banco embutido exige 22.13+).
{
  const [maj, min] = process.versions.node.split('.').map(Number);
  if (maj < 22 || (maj === 22 && min < 13)) {
    console.error(`\n  Sua versão do Node.js (${process.versions.node}) é antiga.\n  Instale a versão LTS mais recente em https://nodejs.org/pt e tente de novo.\n`);
    process.exit(1);
  }
}
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const { db, DB_FILE } = require('./lib/db');
const repo = require('./lib/repo');
const pub = require('./lib/public');

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'atama2027';
const SESSION_DAYS = 30;
const PUBLIC_DIR = path.join(__dirname, 'public');
const COOKIE = 'atama_sess';

if (!process.env.ADMIN_PASSWORD) {
  console.warn('⚠  ADMIN_PASSWORD não definida — usando a senha padrão "atama2027". Defina a variável de ambiente antes de publicar.');
}

/* ───────────── Utilidades HTTP ───────────── */

const BASE_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'DENY',
};
const CSP = "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'";

function send(res, status, body, headers = {}) {
  res.writeHead(status, { ...BASE_HEADERS, ...headers });
  res.end(body);
}
function json(res, status, data) {
  send(res, status, JSON.stringify(data), { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
}
function html(res, status, body, extra = {}) {
  send(res, status, body, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Security-Policy': CSP, ...extra });
}
function redirect(res, location) {
  send(res, 302, '', { Location: location });
}
function readBody(req, limit = 3_000_000) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { reject(Object.assign(new Error('Conteúdo muito grande.'), { status: 413 })); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw) return resolve({});
      try { resolve(JSON.parse(raw)); } catch { reject(Object.assign(new Error('JSON inválido.'), { status: 400 })); }
    });
    req.on('error', reject);
  });
}
function parseCookies(req) {
  const out = {};
  (req.headers.cookie || '').split(';').forEach((p) => {
    const i = p.indexOf('=');
    if (i > 0) out[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim());
  });
  return out;
}
const isHttps = (req) => (req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https' || req.socket.encrypted;

/* ───────────── Autenticação (painel interno) ───────────── */

const sha = (s) => crypto.createHash('sha256').update(String(s)).digest();
function passwordOk(input) {
  return crypto.timingSafeEqual(sha(input), sha(ADMIN_PASSWORD));
}
function createSession() {
  const token = crypto.randomBytes(32).toString('base64url');
  db.prepare('INSERT INTO sessions(token, expires_at) VALUES(?, ?)').run(token, Date.now() + SESSION_DAYS * 86400000);
  db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(Date.now());
  return token;
}
function isAuthed(req) {
  const t = parseCookies(req)[COOKIE];
  if (!t) return false;
  const row = db.prepare('SELECT expires_at FROM sessions WHERE token = ?').get(t);
  return !!row && row.expires_at > Date.now();
}
function sessionCookie(req, token, maxAge) {
  return `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${isHttps(req) ? '; Secure' : ''}`;
}
const loginAttempts = new Map();
function rateLimited(ip) {
  const now = Date.now();
  const e = loginAttempts.get(ip) || { n: 0, t: now };
  if (now - e.t > 15 * 60000) { e.n = 0; e.t = now; }
  e.n++; loginAttempts.set(ip, e);
  return e.n > 10;
}

/* ───────────── Arquivos estáticos ───────────── */

const MIME = { '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.html': 'text/html; charset=utf-8', '.ico': 'image/x-icon' };
function serveAsset(res, name) {
  const safe = path.basename(name);
  const file = path.join(PUBLIC_DIR, safe);
  const ext = path.extname(safe);
  if (!MIME[ext] || ext === '.html' || !fs.existsSync(file)) return send(res, 404, 'Não encontrado');
  send(res, 200, fs.readFileSync(file), { 'Content-Type': MIME[ext], 'Cache-Control': 'public, max-age=300' });
}
function servePage(res, name) {
  html(res, 200, fs.readFileSync(path.join(PUBLIC_DIR, name)));
}

/* ───────────── API administrativa ───────────── */

const api = [];
const route = (method, pattern, handler) => {
  const keys = [];
  const re = new RegExp('^' + pattern.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '$');
  api.push({ method, re, keys, handler });
};
const must = (v) => { if (!v) throw Object.assign(new Error('Registro não encontrado.'), { status: 404 }); return v; };

route('GET', '/api/me', () => ({ ok: true }));
route('GET', '/api/dashboard', () => ({
  today: repo.todayBR(),
  atrasados: repo.listScripts({ prazo: 'atrasado', archived: '0' }).length,
  proximos: repo.listScripts({ prazo: 'proximo', archived: '0' }).length,
}));

route('GET', '/api/clients', () => repo.listClients());
route('POST', '/api/clients', (_p, b) => repo.createClient(b));
route('GET', '/api/clients/:id', (p) => must(repo.getClient(p.id)));
route('PUT', '/api/clients/:id', (p, b) => must(repo.updateClient(p.id, b)));
route('DELETE', '/api/clients/:id', (p) => ({ ok: must(repo.deleteClient(p.id)) }));

route('GET', '/api/plannings', (_p, _b, q) => repo.listPlannings(q));
route('POST', '/api/plannings', (_p, b) => repo.createPlanning(b));
route('GET', '/api/plannings/:id', (p) => {
  const planning = must(repo.getPlanning(p.id));
  return { ...planning, scripts: repo.listScripts({ planning: p.id }) };
});
route('PUT', '/api/plannings/:id', (p, b) => must(repo.updatePlanning(p.id, b)));
route('DELETE', '/api/plannings/:id', (p) => ({ ok: must(repo.deletePlanning(p.id)) }));

route('GET', '/api/scripts', (_p, _b, q) => repo.listScripts(q));
route('POST', '/api/scripts', (_p, b) => repo.createScript(b));
route('GET', '/api/scripts/:id', (p) => must(repo.getScript(p.id)));
route('PUT', '/api/scripts/:id', (p, b) => must(repo.updateScript(p.id, b)));
route('PATCH', '/api/scripts/:id/status', (p, b) => must(repo.updateScript(p.id, { status: b.status })));
route('POST', '/api/scripts/:id/duplicate', (p, b) => must(repo.duplicateScript(p.id, b.planning_id)));
route('DELETE', '/api/scripts/:id', (p) => ({ ok: must(repo.deleteScript(p.id)) }));

route('GET', '/api/share/:kind/:id', (p) => must(repo.shareInfo(p.kind, p.id)));
route('POST', '/api/share/:kind/:id', (p, b) => must(repo.shareAction(p.kind, p.id, b.action)));

async function handleApi(req, res, url) {
  if (url.pathname === '/api/login' && req.method === 'POST') {
    const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
    if (rateLimited(ip)) return json(res, 429, { error: 'Muitas tentativas. Aguarde alguns minutos.' });
    const b = await readBody(req);
    if (!passwordOk(b.password || '')) return json(res, 401, { error: 'Senha incorreta.' });
    loginAttempts.delete(ip);
    res.setHeader('Set-Cookie', sessionCookie(req, createSession(), SESSION_DAYS * 86400));
    return json(res, 200, { ok: true });
  }
  if (url.pathname === '/api/logout' && req.method === 'POST') {
    const t = parseCookies(req)[COOKIE];
    if (t) db.prepare('DELETE FROM sessions WHERE token = ?').run(t);
    res.setHeader('Set-Cookie', sessionCookie(req, '', 0));
    return json(res, 200, { ok: true });
  }

  if (!isAuthed(req)) return json(res, 401, { error: 'Sessão expirada. Faça login novamente.' });
  // Proteção extra contra CSRF: mutações só com JSON vindo do próprio painel.
  if (req.method !== 'GET' && !(req.headers['content-type'] || '').includes('application/json')) {
    return json(res, 415, { error: 'Requisição inválida.' });
  }

  for (const r of api) {
    if (r.method !== req.method) continue;
    const m = r.re.exec(url.pathname);
    if (!m) continue;
    const params = {};
    r.keys.forEach((k, i) => { params[k] = decodeURIComponent(m[i + 1]); });
    const body = req.method === 'GET' ? {} : await readBody(req);
    const query = Object.fromEntries(url.searchParams);
    return json(res, 200, await r.handler(params, body, query));
  }
  return json(res, 404, { error: 'Rota não encontrada.' });
}

/* ───────────── Páginas públicas (somente leitura, sem login) ───────────── */

const PUBLIC_KINDS = { g: 'global', c: 'client', p: 'planning', r: 'script' };

function handlePublic(req, res, prefix, token, scriptId) {
  const headers = { 'X-Robots-Tag': 'noindex, nofollow' };
  const notFound = () => html(res, 404, pub.notFound(), headers);
  const scope = repo.publicByToken(PUBLIC_KINDS[prefix], token);
  if (!scope) return notFound();
  const base = `/${prefix}/${token}`;

  if (scope.kind === 'script') {
    if (scriptId) return notFound();
    const s = repo.scriptInScope(scope, scope.id);
    return s ? html(res, 200, pub.renderScript(s), headers) : notFound();
  }
  if (scriptId) {
    const s = repo.scriptInScope(scope, scriptId);
    return s ? html(res, 200, pub.renderScript(s, { back: { href: base, label: 'Voltar para a lista' } }), headers) : notFound();
  }
  const scripts = repo.publicScripts(scope);
  if (scope.kind === 'global') return html(res, 200, pub.renderGroup({ kind: 'global', scripts, basePath: base }), headers);
  if (scope.kind === 'client') return html(res, 200, pub.renderGroup({ kind: 'client', scripts, client: repo.getClient(scope.id), basePath: base }), headers);
  return html(res, 200, pub.renderGroup({ kind: 'planning', scripts, planning: repo.getPlanning(scope.id), basePath: base }), headers);
}

/* ───────────── Servidor ───────────── */

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const p = url.pathname;
  try {
    if (p.startsWith('/api/')) return await handleApi(req, res, url);
    if (p.startsWith('/assets/')) return serveAsset(res, p.slice(8));
    if (p === '/favicon.ico') return serveAsset(res, 'favicon.svg');
    if (p === '/health') return json(res, 200, { ok: true });

    const pm = /^\/([gcpr])\/([A-Za-z0-9_-]+)(?:\/([0-9a-f-]{36}))?\/?$/.exec(p);
    if (pm && req.method === 'GET') return handlePublic(req, res, pm[1], pm[2], pm[3]);

    if (p === '/login') return isAuthed(req) ? redirect(res, '/') : servePage(res, 'login.html');
    if (p === '/' || p === '/index.html') return isAuthed(req) ? servePage(res, 'index.html') : redirect(res, '/login');

    return html(res, 404, pub.notFound(), { 'X-Robots-Tag': 'noindex' });
  } catch (err) {
    const status = err.status || 500;
    if (status === 500) console.error(err);
    if (p.startsWith('/api/')) return json(res, status, { error: status === 500 ? 'Erro interno. Tente novamente.' : err.message });
    return send(res, status, 'Erro');
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Atama · Roteiros rodando em http://localhost:${PORT}`);
  console.log(`Banco de dados: ${DB_FILE}`);
});

function shutdown() { server.close(() => { db.close(); process.exit(0); }); setTimeout(() => process.exit(0), 3000).unref(); }
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
