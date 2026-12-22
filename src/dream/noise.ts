import * as THREE from 'three';

/** Small seeded generator so every layout is repeatable. */
export function rng(seed: number): () => number {
  let a = (Math.floor(seed * 7919) ^ 0x9e3779b9) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const SIZE = 512;
/** Tileable channels: 0 soft fbm, 1 second fbm, 2 round billows, 3 fine grain, 4 smooth domes (CPU only). All 0..1. */
export interface NoiseSet {
  ch: Float32Array[];
  texture: THREE.DataTexture;
  /** Bilinear lookup, u and v in tiles. */
  at(c: number, u: number, v: number): number;
}

function fbm(seed: number, base: number, octaves: number, gain: number): Float32Array {
  const out = new Float32Array(SIZE * SIZE);
  const r = rng(seed);
  let amp = 1;
  for (let o = 0, cells = base; o < octaves; o++, cells *= 2, amp *= gain) {
    const g = new Float32Array(cells * cells);
    for (let i = 0; i < g.length; i++) g[i] = r();
    const s = cells / SIZE;
    for (let y = 0; y < SIZE; y++) {
      const fy = y * s, y0 = Math.floor(fy), ty = fy - y0, sy = ty * ty * (3 - 2 * ty);
      const r0 = (y0 % cells) * cells, r1 = ((y0 + 1) % cells) * cells;
      for (let x = 0; x < SIZE; x++) {
        const fx = x * s, x0 = Math.floor(fx), tx = fx - x0, sx = tx * tx * (3 - 2 * tx);
        const a = x0 % cells, b = (x0 + 1) % cells;
        const top = g[r0 + a] + (g[r0 + b] - g[r0 + a]) * sx;
        const bot = g[r1 + a] + (g[r1 + b] - g[r1 + a]) * sx;
        out[y * SIZE + x] += (top + (bot - top) * sy) * amp;
      }
    }
  }
  return normalise(out);
}

/** Union of round bumps: reads as cumulus from above. */
function billow(seed: number): Float32Array {
  const out = new Float32Array(SIZE * SIZE);
  const r = rng(seed);
  let amp = 1;
  for (const cells of [5, 11, 23, 47]) {
    const px = new Float32Array(cells * cells), py = new Float32Array(cells * cells), pr = new Float32Array(cells * cells);
    for (let i = 0; i < px.length; i++) { px[i] = r(); py[i] = r(); pr[i] = 0.75 + r() * 0.5; }
    const s = cells / SIZE;
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
      const fx = x * s, fy = y * s, cx = Math.floor(fx), cy = Math.floor(fy);
      let best = 0;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const gx = cx + i, gy = cy + j;
        const k = ((gy + cells) % cells) * cells + ((gx + cells) % cells);
        const dx = gx + px[k] - fx, dy = gy + py[k] - fy;
        const h = 1 - (dx * dx + dy * dy) / pr[k];
        if (h > best) best = h;
      }
      out[y * SIZE + x] += Math.sqrt(best) * amp;
    }
    amp *= 0.42;
  }
  return normalise(out);
}

/** Two octaves of smooth domes with soft creases. Used for the shape of the cloud sea. */
function domes(seed: number): Float32Array {
  const out = new Float32Array(SIZE * SIZE), r = rng(seed);
  for (const [cells, amp] of [[6, 1], [13, 0.4]]) {
    const n = cells * cells, px = new Float32Array(n), py = new Float32Array(n), ph = new Float32Array(n);
    for (let i = 0; i < n; i++) { px[i] = r(); py[i] = r(); ph[i] = 0.55 + r() * 0.45; }
    const s = cells / SIZE;
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
      const fx = x * s, fy = y * s, cx = Math.floor(fx), cy = Math.floor(fy);
      let sum = 0;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const gx = cx + i, gy = cy + j, k = ((gy + cells) % cells) * cells + ((gx + cells) % cells);
        const dx = gx + px[k] - fx, dy = gy + py[k] - fy, h = 1 - (dx * dx + dy * dy) / 1.05;
        if (h > 0) { const q = Math.sqrt(h) * ph[k], q2 = q * q, q4 = q2 * q2; sum += q4 * q4; }   // 8-norm: a soft max
      }
      out[y * SIZE + x] += Math.pow(sum, 0.125) * amp;
    }
  }
  return normalise(out);
}

function normalise(a: Float32Array): Float32Array {
  let lo = Infinity, hi = -Infinity;
  for (const v of a) { if (v < lo) lo = v; if (v > hi) hi = v; }
  for (let i = 0; i < a.length; i++) a[i] = (a[i] - lo) / (hi - lo);
  return a;
}

export function makeNoise(): NoiseSet {
  const ch = [fbm(3, 4, 6, 0.5), fbm(17, 6, 6, 0.55), billow(5), fbm(29, 64, 3, 0.7), domes(8)];
  const data = new Uint8Array(SIZE * SIZE * 4);
  for (let i = 0; i < SIZE * SIZE; i++) for (let c = 0; c < 4; c++) data[i * 4 + c] = ch[c][i] * 255;
  const texture = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  const at = (c: number, u: number, v: number): number => {
    const a = ch[c];
    const x = (u - Math.floor(u)) * SIZE, y = (v - Math.floor(v)) * SIZE;
    const x0 = Math.floor(x) % SIZE, y0 = Math.floor(y) % SIZE, x1 = (x0 + 1) % SIZE, y1 = (y0 + 1) % SIZE;
    const tx = x - Math.floor(x), ty = y - Math.floor(y);
    const p = a[y0 * SIZE + x0], q = a[y0 * SIZE + x1], r = a[y1 * SIZE + x0], s = a[y1 * SIZE + x1];
    return p + (q - p) * tx + (r + (s - r) * tx - p - (q - p) * tx) * ty;
  };
  return { ch, texture, at };
}
