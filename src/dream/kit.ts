import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const tmpC = new THREE.Color();
export interface PaintOpt { emi?: number; gloss?: number; flow?: number; /** Darken toward the bottom, 0..1 */ ao?: number }

/** Bake colour and material values into the vertices so a whole prop is one draw call. */
export function paint(src: THREE.BufferGeometry, hex: number | string, o: PaintOpt = {}): THREE.BufferGeometry {
  const g = src.index ? src.toNonIndexed() : src;
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'aFlow') g.deleteAttribute(k);
  const pos = g.attributes.position, n = pos.count;
  const col = new Float32Array(n * 3), mat = new Float32Array(n * 3);
  tmpC.set(hex);
  g.computeBoundingBox();
  const lo = g.boundingBox!.min.y, span = Math.max(1e-4, g.boundingBox!.max.y - lo);
  const flow = g.attributes.aFlow as THREE.BufferAttribute | undefined;
  for (let i = 0; i < n; i++) {
    const k = 1 - (o.ao ?? 0) * (1 - (pos.getY(i) - lo) / span);
    col[i * 3] = tmpC.r * k; col[i * 3 + 1] = tmpC.g * k; col[i * 3 + 2] = tmpC.b * k;
    mat[i * 3] = o.emi ?? 0; mat[i * 3 + 1] = o.gloss ?? 0.05; mat[i * 3 + 2] = flow ? flow.getX(i) : (o.flow ?? 0);
  }
  if (flow) g.deleteAttribute('aFlow');
  g.setAttribute('aCol', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aMat', new THREE.BufferAttribute(mat, 3));
  return g;
}

export const merge = (list: THREE.BufferGeometry[]): THREE.BufferGeometry => {
  const g = mergeGeometries(list, false);
  if (!g) throw new Error('dream: merge failed');
  return g;
};

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3();
export function place(g: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, s = 1): THREE.BufferGeometry {
  return g.applyMatrix4(M.compose(P.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), S.setScalar(s)));
}

export function box(w: number, h: number, d: number, hex: number | string, x = 0, y = 0, z = 0, o: PaintOpt & { r?: number; rx?: number; ry?: number; rz?: number } = {}): THREE.BufferGeometry {
  const r = o.r ?? Math.min(w, h, d) * 0.18;
  return place(paint(new RoundedBoxGeometry(w, h, d, 1, r), hex, o), x, y, z, o.rx ?? 0, o.ry ?? 0, o.rz ?? 0);
}

export const lathe = (pts: [number, number][], seg = 24): THREE.BufferGeometry =>
  new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);

export function limb(a: THREE.Vector3Tuple, b: THREE.Vector3Tuple, r: number, seg = 10): THREE.BufferGeometry {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A);
  const g = new THREE.CapsuleGeometry(r, d.length(), 4, seg);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()));
  return g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
}
export const ball = (x: number, y: number, z: number, rx: number, ry = rx, rz = rx, seg = 18): THREE.BufferGeometry =>
  new THREE.SphereGeometry(1, seg, Math.max(8, Math.round(seg * 0.7))).scale(rx, ry, rz).translate(x, y, z);

export interface Ring { x: number; y: number; z: number; rx: number; ry: number }
/** Skin a list of ellipses along Z. Smooth normals, no seam. */
export function loft(rings: Ring[], seg = 20): THREE.BufferGeometry {
  const pos: number[] = [], idx: number[] = [];
  for (const r of rings) for (let i = 0; i < seg; i++) {
    const a = (i / seg) * Math.PI * 2;
    pos.push(r.x + Math.cos(a) * r.rx, r.y + Math.sin(a) * r.ry, r.z);
  }
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < seg; i++) {
    const a = j * seg + i, b = j * seg + ((i + 1) % seg), c = a + seg, d = b + seg;
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  // The winding above faces outward when z increases along the list.
  if (rings[0].z > rings[rings.length - 1].z) {
    const n = g.attributes.normal;
    for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
    const ix = g.index!;
    for (let i = 0; i < ix.count; i += 3) { const t = ix.getX(i); ix.setX(i, ix.getX(i + 1)); ix.setX(i + 1, t); }
  }
  return g;
}
/** Resample sparse rings with Catmull-Rom so bodies read as one soft form. */
export function smoothRings(r: Ring[], n: number): Ring[] {
  const cr = (a: number, b: number, c: number, d: number, t: number) =>
    0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  const out: Ring[] = [];
  for (let i = 0; i < n; i++) {
    const f = (i / (n - 1)) * (r.length - 1), k = Math.min(r.length - 2, Math.floor(f)), t = f - k;
    const a = r[Math.max(0, k - 1)], b = r[k], c = r[k + 1], d = r[Math.min(r.length - 1, k + 2)];
    const g = (q: keyof Ring) => cr(a[q], b[q], c[q], d[q], t);
    out.push({ x: g('x'), y: g('y'), z: g('z'), rx: Math.max(0.005, g('rx')), ry: Math.max(0.005, g('ry')) });
  }
  return out;
}

export interface Inst {
  p: [number, number, number]; r?: [number, number, number]; s?: number | [number, number, number];
  /** phase, spin rad/s, bob metres, orbit rad/s around world origin */
  anim?: [number, number, number, number]; axis?: [number, number, number]; tint?: number | string; k?: number;
}
const dummyP = new THREE.Vector3(), dummyS = new THREE.Vector3();
export function setInst(m: THREE.InstancedMesh, i: number, it: Inst): void {
  const s = it.s ?? 1;
  E.set(it.r?.[0] ?? 0, it.r?.[1] ?? 0, it.r?.[2] ?? 0, 'YXZ');
  m.setMatrixAt(i, M.compose(dummyP.set(...it.p), Q.setFromEuler(E), typeof s === 'number' ? dummyS.setScalar(s) : dummyS.set(...s)));
  E.order = 'XYZ';
}
export function instanced(src: THREE.BufferGeometry, mat: THREE.Material, items: Inst[]): THREE.InstancedMesh {
  const g = src.clone();
  const n = items.length, an = new Float32Array(n * 4), ax = new Float32Array(n * 3), ti = new Float32Array(n * 3);
  const m = new THREE.InstancedMesh(g, mat, n);
  items.forEach((it, i) => {
    setInst(m, i, it);
    an.set(it.anim ?? [0, 0, 0, 0], i * 4);
    ax.set(it.axis ?? [0, 1, 0], i * 3);
    tmpC.set(it.tint ?? 0xffffff).multiplyScalar(it.k ?? 1);
    ti.set([tmpC.r, tmpC.g, tmpC.b], i * 3);
  });
  g.setAttribute('aAnim', new THREE.InstancedBufferAttribute(an, 4));
  g.setAttribute('aAxis', new THREE.InstancedBufferAttribute(ax, 3));
  g.setAttribute('aTint', new THREE.InstancedBufferAttribute(ti, 3));
  m.frustumCulled = false;
  return m;
}

/** Disc of rings, dense near the middle, reaching the horizon. Heights and normals come from `h`. */
export function terrain(h: (x: number, z: number) => number, hex: number, far = 620): THREE.BufferGeometry {
  const seg = 220, radii: number[] = [0.01];
  for (let r = 0.6; r < far; r += Math.max(0.55, r * 0.028)) radii.push(r);
  radii.push(far);
  const n = radii.length * seg, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
  const idx: number[] = [], v = new THREE.Vector3();
  tmpC.set(hex);
  let k = 0;
  for (const r of radii) for (let i = 0; i < seg; i++, k++) {
    const a = (i / seg) * Math.PI * 2, x = Math.cos(a) * r, z = Math.sin(a) * r, e = Math.max(0.25, r * 0.012);
    const y = h(x, z);
    v.set(h(x - e, z) - h(x + e, z), 2 * e, h(x, z - e) - h(x, z + e)).normalize();
    pos.set([x, y, z], k * 3); nor.set([v.x, v.y, v.z], k * 3); col.set([tmpC.r, tmpC.g, tmpC.b], k * 3);
  }
  for (let j = 0; j < radii.length - 1; j++) for (let i = 0; i < seg; i++) {
    const a = j * seg + i, b = j * seg + ((i + 1) % seg), c = a + seg, d = b + seg;
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('aCol', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aMat', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  g.setIndex(idx);
  return g;
}

/* ---------- Classroom objects ---------- */
const TEAK = 0xa8683a, TEAK2 = 0x8a5632, IRON = 0x2f4a48;

export function bench(): THREE.BufferGeometry {
  const L: THREE.BufferGeometry[] = [];
  L.push(box(1.7, 0.05, 0.42, TEAK, 0, 0.76, -0.12, { rx: 0.12, gloss: 0.25 }), box(1.62, 0.04, 0.3, TEAK2, 0, 0.55, -0.1));
  L.push(box(1.7, 0.05, 0.3, TEAK, 0, 0.45, 0.62, { gloss: 0.25 }), box(1.7, 0.2, 0.035, TEAK2, 0, 0.82, 0.8, { rx: 0.12 }));
  for (const x of [-0.78, 0.78]) {
    L.push(box(0.05, 0.76, 0.05, IRON, x, 0.38, -0.28), box(0.05, 0.74, 0.05, IRON, x, 0.37, 0.04));
    L.push(box(0.05, 0.46, 0.05, IRON, x, 0.22, 0.52), box(0.05, 0.92, 0.05, IRON, x, 0.46, 0.77), box(0.05, 0.05, 1.1, IRON, x, 0.07, 0.24));
  }
  L.push(box(1.6, 0.05, 0.05, IRON, 0, 0.12, -0.28));
  return merge(L);
}
export function chair(): THREE.BufferGeometry {
  const L = [box(0.46, 0.045, 0.44, TEAK, 0, 0.46, 0, { gloss: 0.25 })];
  for (const x of [-0.19, 0.19]) L.push(box(0.045, 0.46, 0.045, TEAK2, x, 0.23, -0.18), box(0.045, 1, 0.045, TEAK2, x, 0.5, 0.19));
  for (const y of [0.66, 0.8, 0.94]) L.push(box(0.4, 0.075, 0.03, TEAK, 0, y, 0.19));
  L.push(box(0.36, 0.03, 0.03, TEAK2, 0, 0.18, -0.18), box(0.36, 0.03, 0.03, TEAK2, 0, 0.18, 0.19));
  return merge(L);
}
export function pencil(): THREE.BufferGeometry {
  const cyl = (r0: number, r1: number, h: number, y: number, hex: number, o: PaintOpt = {}) => paint(new THREE.CylinderGeometry(r0, r1, h, 6).translate(0, y, 0), hex, o);
  return merge([
    cyl(0.055, 0.055, 1.05, 0, 0xffb01f, { gloss: 0.4 }), cyl(0.055, 0.018, 0.17, -0.61, 0xf3cf9c), cyl(0.018, 0.002, 0.06, -0.725, 0x25203a),
    cyl(0.058, 0.058, 0.09, 0.57, 0xd9d4e6, { gloss: 0.8 }), cyl(0.052, 0.056, 0.1, 0.66, 0xff6f8e),
  ]);
}
/** Unit textbook: 1 wide, 0.24 high, 1.35 deep. White cover, so instances tint it. */
export function textbook(detail = true): THREE.BufferGeometry {
  const L = [
    box(1, 0.03, 1.35, 0xffffff, 0, 0.225, 0, { r: 0.012, gloss: 0.18 }), box(1, 0.03, 1.35, 0xffffff, 0, 0.015, 0, { r: 0.012, gloss: 0.18 }),
    box(0.05, 0.24, 1.35, 0xffffff, -0.49, 0.12, 0, { r: 0.02, gloss: 0.18 }),
  ];
  for (let i = 0; i < 6; i++) L.push(box(0.94 - (i % 2) * 0.012, 0.031, 1.28 - (i % 2) * 0.012, i % 2 ? 0xe2d3ae : 0xfaf0d6, 0.0, 0.045 + i * 0.03, 0, { r: 0.004 }));
  if (detail) {
    for (const z of [-0.5, -0.42, 0.5]) L.push(box(0.012, 0.2, 0.03, 0xffd27a, -0.516, 0.12, z, { gloss: 0.8, r: 0.003 }));
    L.push(box(0.62, 0.008, 0.36, 0xfff1d0, 0.02, 0.243, -0.25, { r: 0.003 }), box(0.4, 0.008, 0.04, 0xfff1d0, 0.02, 0.243, 0.35, { r: 0.003 }));
  }
  return merge(L);
}
export function chalk(): THREE.BufferGeometry {
  return paint(lathe([[0, -0.5], [0.05, -0.5], [0.06, -0.47], [0.055, 0.46], [0.04, 0.5], [0, 0.5]], 12), 0xffffff);
}
export function tiffin(): THREE.BufferGeometry {
  const L: THREE.BufferGeometry[] = [];
  const steel = 0xc9d2dc, o = { gloss: 0.9 };
  for (let i = 0; i < 3; i++) L.push(paint(lathe([[0, 0], [0.2, 0], [0.22, 0.02], [0.22, 0.15], [0.232, 0.16], [0.232, 0.175], [0, 0.175]], 28).translate(0, i * 0.18, 0), steel, o));
  L.push(paint(lathe([[0.232, 0], [0.232, 0.02], [0.2, 0.05], [0, 0.065]], 28).translate(0, 0.54, 0), steel, o));
  for (const x of [-0.25, 0.25]) L.push(box(0.02, 0.68, 0.05, 0xb08a4a, x, 0.36, 0, o));
  L.push(box(0.5, 0.025, 0.06, 0xb08a4a, 0, 0.71, 0, o));
  return merge(L);
}
/** Ceiling fan, blade span 2 (radius 1), hub at the origin, rod up. */
export function ceilingFan(): THREE.BufferGeometry {
  const L = [
    paint(lathe([[0, -0.09], [0.1, -0.085], [0.16, -0.05], [0.18, 0], [0.16, 0.05], [0.06, 0.08], [0.05, 0.16], [0, 0.16]], 36), 0xf4e6cf, { gloss: 0.4 }),
    paint(lathe([[0.181, -0.012], [0.19, 0], [0.181, 0.012]], 36), 0xffb648, { gloss: 0.8 }),
    paint(new THREE.CylinderGeometry(0.018, 0.018, 1.1, 10).translate(0, 0.65, 0), 0xf4e6cf, { gloss: 0.4 }),
    paint(lathe([[0.09, 0], [0.07, 0.07], [0.03, 0.12], [0, 0.12]], 20).translate(0, 1.12, 0), 0xf4e6cf),
  ];
  for (let b = 0; b < 3; b++) {
    const rings: Ring[] = [];
    for (let i = 0; i <= 12; i++) {
      const t = i / 12, w = 0.075 + 0.05 * Math.sin(t * Math.PI * 0.75);
      const tip = t > 0.92 ? 0.62 : 1;
      rings.push({ x: 0.02 * t, y: -0.01 * t, z: 0.27 + t * 0.73, rx: w * tip, ry: 0.007 });
    }
    rings.unshift({ x: 0, y: 0, z: 0.269, rx: 0.002, ry: 0.001 }); rings.push({ x: 0.02, y: -0.01, z: 1.001, rx: 0.002, ry: 0.001 });
    const blade = loft(rings, 14).rotateZ(0);
    const g = merge([paint(blade, 0xf7ead6, { gloss: 0.25 }), box(0.05, 0.012, 0.2, 0xffb648, 0, 0.004, 0.24, { gloss: 0.8 }), box(0.19, 0.016, 0.03, 0xffb648, 0.02, -0.008, 0.9, { gloss: 0.6 })]);
    L.push(place(g, 0, 0, 0, 0, (b * Math.PI * 2) / 3, 0));
  }
  return merge(L);
}
/** Wall clock, radius 1, facing +Z. Hands at ten past eight-ish. */
export function clock(face = 0xfff6e0, rim = 0xd98b3a, emi = 0.0): THREE.BufferGeometry {
  const L = [
    paint(lathe([[0.88, 0.02], [0.9, 0.1], [0.97, 0.13], [1.03, 0.08], [1.04, -0.06], [0.9, -0.1], [0, -0.1]], 56).rotateX(Math.PI / 2), rim, { gloss: 0.7 }),
    paint(new THREE.CircleGeometry(0.9, 48).translate(0, 0, 0.03), face, { emi }),
  ];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2, big = i % 3 === 0;
    L.push(place(box(big ? 0.06 : 0.03, big ? 0.17 : 0.1, 0.02, 0x2b1f3a, 0, 0.76, 0.045, { r: 0.004 }), 0, 0, 0, 0, 0, a));
  }
  L.push(place(box(0.07, 0.5, 0.03, 0x2b1f3a, 0, 0.2, 0.06), 0, 0, 0, 0, 0, 2.1), place(box(0.045, 0.74, 0.03, 0x2b1f3a, 0, 0.3, 0.08), 0, 0, 0, 0, 0, -0.35));
  L.push(paint(ball(0, 0, 0.08, 0.07), 0xe0312b, { gloss: 0.6 }));
  return merge(L);
}
/** Pillow with pinched corners and a piped seam, about 1 x 0.4 x 0.7. White so instances tint it. */
export function pillow(): THREE.BufferGeometry {
  // Sides pulled in, corners rounded off.
  const out = (t: number) => 1 - 0.09 * (1 - t * t) - 0.13 * Math.pow(Math.abs(t), 7);
  const n = 14, side = (dir: number): THREE.BufferGeometry => {
    const g = new THREE.PlaneGeometry(2, 2, n, n).rotateX(-Math.PI / 2 * dir), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      // Ease the grid toward the rim, where the curve is tightest.
      const u = Math.sin(p.getX(i) * Math.PI / 2), v = Math.sin(p.getZ(i) * Math.PI / 2);
      const e = Math.max(0, (1 - u * u) * (1 - v * v));
      const crease = 0.018 * Math.sin(u * 9 + v * 4) * Math.pow(1 - e, 3) * Math.pow(e, 0.3);
      p.setXYZ(i, u * out(v) * 0.55, dir * (0.33 * Math.pow(e, 0.36) + crease), v * out(u) * 0.38);
    }
    g.computeVertexNormals();
    return paint(g, 0xffffff);
  };
  const rim: THREE.Vector3[] = [];
  for (let k = 0; k < 4; k++) for (let i = 0; i < 8; i++) {
    const t = -1 + i / 4, [u, v] = [[t, -1], [1, t], [-t, 1], [-1, -t]][k];
    rim.push(new THREE.Vector3(u * out(v) * 0.555, 0, v * out(u) * 0.385));
  }
  return merge([side(1), side(-1), paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rim, true), 48, 0.014, 5, true), 0xffffff, { emi: 0.22 })]);
}
export function paperPlane(): THREE.BufferGeometry {
  const v: number[] = [], tri = (...a: number[]) => v.push(...a);
  const n = [0, 0, 1], wl = [-0.55, 0.12, -0.8], wr = [0.55, 0.12, -0.8], cl = [-0.05, 0.08, -0.8], cr = [0.05, 0.08, -0.8], k = [0, -0.22, -0.8];
  for (const f of [[n, wl, cl], [n, cr, wr], [n, cl, k], [n, k, cr]]) { tri(...f[0], ...f[1], ...f[2]); tri(...f[0], ...f[2], ...f[1]); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.computeVertexNormals();
  return paint(g, 0xfdf8ea, { emi: 0.22 });
}
