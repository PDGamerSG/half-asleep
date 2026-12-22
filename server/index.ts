/** Serves the built game and the professor's API from one address. Used on Render; Vercel uses api/ directly. */
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { pipeline } from 'node:stream';
import { friendly, GET, POST } from '../api/professor';

const ROOT = resolve(process.env.STATIC_DIR ?? 'dist');
const MAX_BODY = 8000;
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.wasm': 'application/wasm',
  '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.woff': 'font/woff',
  '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.glb': 'model/gltf-binary', '.txt': 'text/plain; charset=utf-8',
};

async function api(req: IncomingMessage, res: ServerResponse): Promise<void> {
  let out: Response;
  const origin = req.headers.origin;
  if (friendly(origin)) { res.setHeader('access-control-allow-origin', origin); res.setHeader('vary', 'origin'); }
  if (req.method === 'OPTIONS') { res.writeHead(204, { 'access-control-allow-methods': 'GET, POST', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400' }).end(); return; }
  if (req.method === 'GET') out = await GET(new Request(new URL(req.url ?? '/', 'http://localhost')));
  else if (req.method === 'POST') {
    const parts: Buffer[] = [];
    let size = 0;
    for await (const chunk of req) {
      size += (chunk as Buffer).length;
      if (size > MAX_BODY) { res.writeHead(413, { connection: 'close' }).end(); return; }
      parts.push(chunk as Buffer);
    }
    const headers = new Headers();
    for (const name of ['host', 'origin', 'sec-fetch-site', 'x-forwarded-host', 'content-type']) {
      const v = req.headers[name];
      if (typeof v === 'string') headers.set(name, v);
    }
    // The proxy in front sets cf-connecting-ip itself; the start of x-forwarded-for can be made up by the caller.
    const ip = req.headers['cf-connecting-ip'] ?? String(req.headers['x-forwarded-for'] ?? '').split(',').at(-1)?.trim();
    headers.set('x-forwarded-for', String(ip || req.socket.remoteAddress || 'unknown'));
    out = await POST(new Request('http://localhost/api/professor', { method: 'POST', headers, body: Buffer.concat(parts) }));
  } else { res.writeHead(405, { allow: 'GET, POST' }).end(); return; }
  res.writeHead(out.status, Object.fromEntries(out.headers)).end(Buffer.from(await out.arrayBuffer()));
}

function file(req: IncomingMessage, res: ServerResponse, path: string): void {
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, { allow: 'GET, HEAD' }).end(); return; }
  const full = normalize(join(ROOT, path === '/' ? 'index.html' : path));
  if (!full.startsWith(ROOT + sep) || !existsSync(full) || !statSync(full).isFile()) {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('Absent.');
    return;
  }
  const ext = extname(full), { size, mtimeMs } = statSync(full), etag = `W/"${size.toString(36)}-${Math.trunc(mtimeMs).toString(36)}"`;
  const headers: Record<string, string | number> = {
    'content-type': TYPES[ext] ?? 'application/octet-stream', etag, vary: 'accept-encoding', 'x-content-type-options': 'nosniff',
    // Vite puts a content hash in every name under /assets.
    'cache-control': path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : /^\/(models|audio)\//.test(path) ? 'public, max-age=86400' : 'no-cache',
  };
  if (req.headers['if-none-match'] === etag) { res.writeHead(304, headers).end(); return; }
  // tools/precompress.mjs writes the .br files during the build.
  const br = /\bbr\b/.test(String(req.headers['accept-encoding'] ?? '')) && existsSync(`${full}.br`);
  if (br) headers['content-encoding'] = 'br';
  headers['content-length'] = br ? statSync(`${full}.br`).size : size;
  res.writeHead(200, headers);
  if (req.method === 'HEAD') { res.end(); return; }
  pipeline(createReadStream(br ? `${full}.br` : full), res, () => { /* a closed tab is not an error */ });
}

createServer((req, res) => {
  let path: string;
  try { path = decodeURIComponent(new URL(req.url ?? '/', 'http://localhost').pathname); } catch { res.writeHead(400).end(); return; }
  if (path === '/healthz') { res.writeHead(200, { 'content-type': 'text/plain' }).end('awake'); return; }
  if (path === '/api/professor') { api(req, res).catch(() => { if (!res.headersSent) res.writeHead(500); res.end(); }); return; }
  try { file(req, res, path); } catch { if (!res.headersSent) res.writeHead(500); res.end(); }
}).listen(Number(process.env.PORT) || 3000, '0.0.0.0', () => console.log('The professor is in.'));
