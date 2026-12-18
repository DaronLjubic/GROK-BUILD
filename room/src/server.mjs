// Dispatch room server: node:http only, no dependencies.
// Run from the repo root:  node room/src/server.mjs   →  http://localhost:8787
import { createServer } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');
const WEB = join(HERE, '..', 'web');
if (existsSync(join(ROOT, '.env')) && typeof process.loadEnvFile === 'function') process.loadEnvFile(join(ROOT, '.env'));

const { Room, HttpError } = await import('./room.mjs');
const { isMock, modelName } = await import('./llm.mjs');

const PORT = Number(process.env.ROOM_PORT || 8787);
const HOST = process.env.ROOM_HOST || '127.0.0.1';
const ALLOWED_ORIGINS = new Set(['http://localhost:5173', 'http://127.0.0.1:5173', `http://localhost:${PORT}`, `http://127.0.0.1:${PORT}`]);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml' };

const rooms = { cafe: new Room('cafe') };

function send(res, status, body, headers = {}) {
  const isJson = typeof body !== 'string';
  res.writeHead(status, { 'content-type': isJson ? 'application/json' : 'text/plain; charset=utf-8', ...headers });
  res.end(isJson ? JSON.stringify(body) : body);
}

async function readJson(req) {
  let raw = '';
  for await (const chunk of req) { raw += chunk; if (raw.length > 20000) throw new HttpError(413, 'Body too large'); }
  try { return raw ? JSON.parse(raw) : {}; } catch { throw new HttpError(400, 'Invalid JSON'); }
}

function serveFile(res, file) {
  const full = normalize(join(WEB, file));
  if (!full.startsWith(WEB) || !existsSync(full)) return send(res, 404, 'Not found');
  res.writeHead(200, { 'content-type': TYPES[extname(full)] || 'application/octet-stream', 'cache-control': 'no-store' });
  res.end(readFileSync(full));
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const origin = req.headers.origin;
  const cors = origin && ALLOWED_ORIGINS.has(origin) ? { 'access-control-allow-origin': origin, vary: 'origin' } : {};
  if (req.method === 'OPTIONS') return send(res, 204, '', { ...cors, 'access-control-allow-methods': 'GET,POST', 'access-control-allow-headers': 'content-type' });
  try {
    const p = url.pathname;
    if (p === '/' ) { res.writeHead(302, { location: '/room/cafe?as=lead' }); return res.end(); }
    if (p === '/health') return send(res, 200, { ok: true, model: isMock() ? 'offline template' : modelName() }, cors);
    if (p === '/app.js' || p === '/style.css' || p === '/favicon.svg') return serveFile(res, p.slice(1));

    const m = p.match(/^\/room\/([a-z0-9-]+)(\/.*)?$/);
    if (!m) return send(res, 404, 'Not found');
    const room = rooms[m[1]];
    if (!room) return send(res, 404, { error: 'Unknown room' }, cors);
    const rest = m[2] || '';

    if (rest === '' && req.method === 'GET') {
      if ((req.headers.accept || '').includes('text/html')) return serveFile(res, 'index.html');
      return send(res, 200, room.snapshot(), cors);
    }
    if (rest === '/events' && req.method === 'GET') {
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive', ...cors });
      const push = (state) => res.write(`event: room\ndata: ${JSON.stringify(state)}\n\n`);
      push(room.snapshot());
      const off = room.onChange(push);
      const ping = setInterval(() => res.write(': ping\n\n'), 15000);
      req.on('close', () => { off(); clearInterval(ping); });
      return;
    }
    const v = rest.match(/^\/v\/(\d+)$/);
    if (v && req.method === 'GET') {
      const n = Number(v[1]);
      if (!room.state.versions.some((x) => x.n === n)) return send(res, 404, 'No such version');
      // Agent-written HTML is shown with scripts off, even outside the sandboxed iframe.
      return send(res, 200, room.html(n), {
        'content-type': 'text/html; charset=utf-8',
        'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; img-src data:; form-action 'none'",
        'cache-control': 'no-store',
      });
    }
    if (rest === '/actions' && req.method === 'POST') {
      const action = await readJson(req);
      await room.act(action);
      return send(res, 200, room.snapshot(), cors);
    }
    return send(res, 404, 'Not found');
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    if (status === 500) console.error(e);
    return send(res, status, { error: e.message, room: e.room ?? null }, cors);
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Dispatch room on http://localhost:${PORT}  (${isMock() ? 'offline template, set XAI_API_KEY for Grok' : `Grok ${modelName()}`})`);
  console.log(`  Client: http://localhost:${PORT}/room/cafe?as=client`);
  console.log(`  Lead:   http://localhost:${PORT}/room/cafe?as=lead`);
});
