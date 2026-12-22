// Writes a .br file next to every large text or wasm file in dist, so the server never compresses while someone waits.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { promisify } from 'node:util';
import { brotliCompress, constants } from 'node:zlib';

const squeeze = promisify(brotliCompress), kinds = new Set(['.html', '.js', '.mjs', '.css', '.json', '.svg', '.wasm', '.glb', '.txt']);
const files = readdirSync('dist', { recursive: true }).map((f) => join('dist', f)).filter((f) => kinds.has(extname(f)));
await Promise.all(files.map(async (f) => {
  const raw = readFileSync(f);
  if (raw.length < 1024) return;
  const small = await squeeze(raw, { params: { [constants.BROTLI_PARAM_QUALITY]: 9, [constants.BROTLI_PARAM_SIZE_HINT]: raw.length } });
  if (small.length < raw.length * 0.95) writeFileSync(`${f}.br`, small);
}));
