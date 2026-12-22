import * as THREE from 'three';
import { ball, box, instanced, lathe, loft, merge, paint, pillow, place, smoothRings, terrain, type Inst, type Ring } from '../kit';
import { rng } from '../noise';
import { BEAM_FRAG, BEAM_VERT, glowMaterial, makeSky } from '../shaders';
import { mist, type Collider, type Ctx, type World } from '../world';

const SKY = /* glsl */ `
vec3 sky(vec3 d){
  vec3 c = skyBase(d);
  vec3 s = normalize(vec3(0.16, 1.0, -0.42));
  float up = dot(d, s);
  vec3 t = normalize(cross(s, vec3(0.0, 0.0, 1.0))), b = cross(s, t);
  float a = atan(dot(d, t), dot(d, b));
  float r1 = textureLod(uNoise, vec2(a*0.6366 + uTime*0.003, uTime*0.004), 0.0).r;
  float r2 = textureLod(uNoise, vec2(a*1.9099 - uTime*0.005, 0.4), 0.0).g;
  float ray = smoothstep(0.42, 0.85, r1*0.6 + r2*0.5);
  c += vec3(0.10, 0.75, 0.85) * ray * smoothstep(0.05, 1.0, up) * 0.42;
  vec2 q = d.xz / (max(d.y, 0.0) + 0.25);
  float ca = textureLod(uNoise, q*0.16 + uTime*0.006, 0.0).b * textureLod(uNoise, q.yx*0.13 - uTime*0.005, 0.0).b;
  c += vec3(0.35, 1.0, 0.95) * pow(ca*1.5, 4.0) * smoothstep(0.35, 1.0, d.y) * 0.7;
  float az = atan(d.x, -d.z) / 6.2831853;
  float hill = 0.02 + 0.16*textureLod(uNoise, vec2(az*2.0, 0.35), 1.0).b*smoothstep(0.35, 0.7, textureLod(uNoise, vec2(az*3.0, 0.8), 2.0).r);
  c = mix(c, vec3(0.02, 0.07, 0.30), smoothstep(0.0, 0.03, hill - d.y)*0.6);
  return c;
}`;

/** 21 m, nose at +Z. One eye open (its right side), the other closed. */
function dolphin(): THREE.BufferGeometry {
  const back = 0x2f6fd0, belly = 0xbfe9ff;
  const body = smoothRings([
    { x: 0, y: -0.35, z: 11.2, rx: 0.12, ry: 0.1 }, { x: 0, y: -0.33, z: 10.6, rx: 0.42, ry: 0.3 }, { x: 0, y: -0.25, z: 9.3, rx: 0.62, ry: 0.44 },
    { x: 0, y: 0.0, z: 8.4, rx: 1.0, ry: 0.9 }, { x: 0, y: 0.22, z: 7.3, rx: 1.5, ry: 1.5 }, { x: 0, y: 0.2, z: 5, rx: 1.95, ry: 1.95 },
    { x: 0, y: 0.1, z: 2, rx: 2.2, ry: 2.25 }, { x: 0, y: 0.1, z: -1.5, rx: 1.95, ry: 2.1 }, { x: 0, y: 0.15, z: -5, rx: 1.2, ry: 1.5 },
    { x: 0, y: 0.15, z: -8, rx: 0.52, ry: 0.85 }, { x: 0, y: 0.1, z: -9.8, rx: 0.26, ry: 0.4 }, { x: 0, y: 0.1, z: -10.4, rx: 0.06, ry: 0.08 },
  ], 60);
  const g = paint(loft(body, 32), 0xffffff, { gloss: 0.45 });
  const n = g.attributes.normal, c = g.attributes.aCol, p = g.attributes.position, A = new THREE.Color(back), B = new THREE.Color(belly), C = new THREE.Color();
  for (let i = 0; i < c.count; i++) {
    const t = THREE.MathUtils.smoothstep(-n.getY(i) + Math.sin(p.getZ(i) * 0.5) * 0.12, -0.12, 0.42);
    C.copy(A).lerp(B, t); c.setXYZ(i, C.r, C.g, C.b);
  }
  const fin = (len: number, chord: number, sweep: number, thick: number): THREE.BufferGeometry => {
    const R: Ring[] = [];
    for (let i = 0; i <= 14; i++) {
      const t = i / 14, w = chord * (1 - Math.pow(t, 1.7) * 0.9) * (0.92 + 0.08 * Math.cos(t * 3));
      R.push({ x: sweep * t * t + (chord - w) * 0.35, y: 0, z: t * len, rx: w * 0.5, ry: thick * (1 - t * 0.8) });
    }
    R.push({ x: sweep * 1.03 + chord * 0.32, y: 0, z: len * 1.015, rx: 0.02, ry: 0.01 });
    return paint(loft(smoothRings(R, 26), 18), back, { gloss: 0.45 });
  };
  // fin() grows along +Z with its chord on X and its trailing edge toward +X.
  const L = [g, place(fin(2.7, 2.6, 1.9, 0.22).rotateX(-Math.PI / 2).rotateY(-Math.PI / 2).scale(1, 1, 1), 0, 2.0, -0.6)];
  for (const s of [-1, 1]) {
    const f = fin(3.4, 1.7, 1.9, 0.2).rotateY(Math.PI / 2).rotateX(0);     // grows along +X, chord on Z, trailing toward -Z
    if (s < 0) { f.applyMatrix4(new THREE.Matrix4().makeRotationZ(Math.PI)); }
    L.push(place(f, s * 1.5, -1.0, 4.3, 0, 0, -s * 0.5));
    const k = fin(3.1, 2.0, 1.5, 0.16).rotateY(Math.PI / 2);
    if (s < 0) k.applyMatrix4(new THREE.Matrix4().makeRotationZ(Math.PI));
    L.push(place(k, s * 0.05, 0.1, -9.9));
    // Smile line and blush.
    L.push(paint(limbCurve([[s * 0.3, -0.48, 10.7], [s * 0.66, -0.42, 9.4], [s * 0.98, -0.32, 8.5], [s * 1.46, 0.0, 7.6]], 0.05), 0x0d2a66, { emi: 0.0001, flow: 1 }));
    L.push(paint(ball(s * 1.72, -0.28, 6.5, 0.1, 0.34, 0.5, 12), 0xff8fb0, { emi: 0.12, flow: 1 }));
  }
  // Open eye on -X: glowing iris, wet highlight, tired lid.
  const o = (e: number) => ({ emi: e, flow: 1, gloss: 0.8 });
  L.push(paint(ball(-1.62, 0.42, 7.0, 0.2, 0.52, 0.56, 20), 0x0a1c4a, o(0)), paint(ball(-1.73, 0.41, 7.02, 0.16, 0.42, 0.44, 20), 0xfff2c4, o(0.75)), paint(ball(-1.82, 0.4, 7.05, 0.1, 0.27, 0.28, 18), 0xff9a2e, o(0.7)), paint(ball(-1.88, 0.4, 7.07, 0.07, 0.15, 0.16, 14), 0x05060f, o(0)), paint(ball(-1.94, 0.52, 7.18, 0.03, 0.06, 0.06, 8), 0xffffff, o(1)));
  const lid = new THREE.SphereGeometry(1, 20, 8, 0, Math.PI * 2, 0, Math.PI * 0.42).scale(0.34, 0.6, 0.62).translate(-1.62, 0.44, 7.0);
  L.push(paint(lid, 0x2558b4, { flow: 1, gloss: 0.4 }));
  // Closed eye on +X.
  L.push(paint(limbCurve([[1.6, 0.46, 7.55], [1.76, 0.26, 7.2], [1.8, 0.24, 6.85], [1.84, 0.44, 6.45]], 0.055), 0x0d2a66, { flow: 1 }));
  return merge(L);
}
function limbCurve(pts: THREE.Vector3Tuple[], r: number): THREE.BufferGeometry {
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), 16, r, 6);
}

/** Branching neuron. Every vertex stores its path length from the soma so sparks can run along it. */
function neuron(seed: number): THREE.BufferGeometry {
  const r = rng(seed), L: THREE.BufferGeometry[] = [], tips: THREE.Vector3[] = [];
  const tube = (from: THREE.Vector3, dir: THREE.Vector3, len: number, r0: number, r1: number, flow: number, depth: number, lift: number): void => {
    const pts = [from.clone()], d = dir.clone(), segs = depth > 3 ? 7 : 5;
    for (let i = 0; i < segs; i++) {
      d.x += (r() - 0.5) * 0.5; d.z += (r() - 0.5) * 0.5; d.y += (r() - 0.5) * 0.3 + lift; d.normalize();
      pts.push(pts[i].clone().addScaledVector(d, len / segs));
    }
    const n = segs * (depth > 1 ? 3 : 2), rad = depth > 2 ? 7 : depth > 0 ? 5 : 4;
    const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n, 1, rad), p = g.attributes.position, nn = g.attributes.normal, f = new Float32Array(p.count);
    for (let i = 0; i <= n; i++) for (let j = 0; j <= rad; j++) {
      const k = i * (rad + 1) + j, w = r0 + (r1 - r0) * (i / n);
      p.setXYZ(k, p.getX(k) + nn.getX(k) * (w - 1), p.getY(k) + nn.getY(k) * (w - 1), p.getZ(k) + nn.getZ(k) * (w - 1));
      f[k] = flow + (i / n) * len;
    }
    g.setAttribute('aFlow', new THREE.BufferAttribute(f, 1));
    L.push(paint(g, depth > 2 ? 0x6a3fd0 : 0x9a4fe0, { gloss: 0.3, emi: 0.05 }));
    const end = pts[pts.length - 1];
    if (depth === 0) { tips.push(end); return; }
    const kids = depth > 2 ? 3 : 2;
    for (let i = 0; i < kids; i++) {
      const a = r() * 6.28, nd = d.clone().add(new THREE.Vector3(Math.cos(a), 0.15, Math.sin(a)).multiplyScalar(0.85)).normalize();
      tube(end, nd, len * (0.6 + r() * 0.22), r1, r1 * 0.55, flow + len, depth - 1, 0.04);
    }
  };
  tube(new THREE.Vector3(0, -0.4, 0), new THREE.Vector3(0.05, 1, 0), 4.6, 0.42, 0.24, 0, 4, 0.12);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.28 + r(); tube(new THREE.Vector3(0, 0.5, 0), new THREE.Vector3(Math.cos(a), 0.1, Math.sin(a)), 2.6, 0.2, 0.05, 40, 0, -0.12); }
  for (const t of tips) L.push(paint(ball(t.x, t.y, t.z, 0.13, 0.13, 0.13, 8), r() > 0.35 ? 0x52f0ff : 0xff7fe0, { emi: 0.5, flow: r() * 40 }));
  return merge(L);
}

export function biology(ctx: Ctx): World {
  const { noise, mats, u } = ctx, r = rng(37), group = new THREE.Group(), colliders: Collider[] = [];
  const ss = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  const height = (x: number, z: number): number => {
    const d = Math.hypot(x, z), n = noise.at(0, x / 120, z / 120), m = noise.at(1, x / 60 + 0.3, z / 60);
    const c = Math.SQRT1_2 * 0.42, gx = c * (x + z), gz = c * (z - x), fx = gx - Math.floor(gx) - 0.5, fz = gz - Math.floor(gz) - 0.5;
    const puff = Math.sqrt(Math.max(0, (1 - 4 * fx * fx) * (1 - 4 * fz * fz)));
    return ((n - 0.5) * 3.4 + (m - 0.5) * 1.4) * (0.5 + ss(8, 40, d) * 1.4) + puff * 0.28 * (1 - ss(40, 90, d)) + ss(70, 300, d) * n * 26;
  };
  const bed = new THREE.Mesh(terrain(height, 0xffffff), mats.get('quilt'));
  bed.frustumCulled = false;
  const sky = makeSky(u, SKY);
  group.add(bed, sky);

  const solid = mats.get('solid'), dol = new THREE.Mesh(dolphin(), mats.get('swim', { fog: 0.62 }));
  dol.frustumCulled = false;
  const calf = new THREE.Mesh(dol.geometry, dol.material);
  calf.frustumCulled = false; calf.scale.setScalar(0.4);
  group.add(dol, calf);

  // Pillow coral.
  const P: Inst[] = [], tints = [0xff6fa8, 0xffa07a, 0xb48cff, 0x5fe0e6, 0xffd98a, 0x7f9cff];
  const cluster = (x: number, z: number, s: number) => {
    const g = height(x, z), k = Math.floor(r() * 6), n = 4 + Math.floor(r() * 4);
    let y = g + 0.1 * s;
    for (let i = 0; i < n; i++) {
      const f = 1 - i / (n * 1.1), sz = s * (0.5 + f * 1.1);
      P.push({ p: [x + (r() - 0.5) * 0.5 * s, y, z + (r() - 0.5) * 0.5 * s], r: [(r() - 0.5) * 0.45, r() * 6.28, (r() - 0.5) * 0.45], s: sz * 1.5, tint: tints[(k + i) % 6], k: 0.8 + r() * 0.3 });
      y += 0.62 * sz;
    }
    for (let i = 0; i < 7; i++) { const a = r() * 6.28, d = s * (1.1 + r() * 0.8), px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d; P.push({ p: [px, height(px, pz) + 0.2 * s, pz], r: [(r() - 0.5) * 1.1, r() * 6.28, (r() - 0.5) * 0.9], s: s * (0.9 + r() * 0.6), tint: tints[(k + 1 + i) % 6], k: 0.8 }); }
    colliders.push({ x, z, r: s * 1.25 });
  };
  for (const [x, z, s] of [[-8.5, -9, 1.1], [11.5, -13, 1.5], [-17, -19, 2.2], [3.5, -8, 0.7], [21, -22, 3.4], [-24, -4, 2.4], [16, 2, 1.9], [-12, 11, 2], [8, 14, 1.8], [-27, -32, 4], [32, 8, 3], [24, 25, 2.8], [-26, 22, 3], [2, 31, 3], [12, -40, 4.2]]) cluster(x, z, s);
  const pg = pillow(), pm = pg.attributes.aMat;
  for (let i = 0; i < pm.count; i++) pm.setX(i, Math.max(pm.getX(i), 0.05));
  group.add(instanced(pg, solid, P));

  // Neuron trees.
  const T: Inst[][] = [[], []];
  [[-13.5, -14, 1.25], [17, -19, 1.7], [-5.5, -33, 2], [-21, -26, 2.2], [27, -33, 2.9], [22, -6, 1.5], [-19, 5, 1.6], [12, 23, 1.7], [-33, -14, 2.7], [-8, 26, 1.8], [36, 20, 2.6], [-36, -52, 4], [48, -58, 4.6], [4, -66, 4.2]].forEach(([x, z, s], i) => {
    T[i % 2].push({ p: [x, height(x, z), z], r: [0, r() * 6.28, 0], s }); colliders.push({ x, z, r: 0.5 * s + 0.3 });
  });
  group.add(instanced(neuron(5), mats.get('flow', { fog: 0.8 }), T[0]), instanced(neuron(9), mats.get('flow', { fog: 0.8 }), T[1]));

  // Blanket kelp: striped, waving, standing up on its own.
  const strip = (w: number, hex: number, z: number, emi = 0): THREE.BufferGeometry => {
    const g = new THREE.PlaneGeometry(w, 11, 3, 24).translate(0, 5.5, z), n = g.toNonIndexed(), p = n.attributes.position, f = new Float32Array(p.count);
    for (let i = 0; i < p.count; i++) { f[i] = Math.pow(p.getY(i) / 11, 1.3); p.setX(i, p.getX(i) * (1 - 0.25 * f[i]) + Math.sin(p.getY(i) * 0.6) * 0.35); }
    n.setAttribute('aFlow', new THREE.BufferAttribute(f, 1));
    return paint(n, hex, { emi, ao: 0.6 });
  };
  const kelpG = merge([strip(1.5, 0xffffff, 0), ...[-0.012, 0.012].flatMap((z) => [strip(0.1, 0xfff3d0, z, 0.3).translate(-0.52, 0, 0), strip(0.22, 0xfff3d0, z, 0.06), strip(0.1, 0xfff3d0, z, 0.3).translate(0.52, 0, 0)])]);
  const K: Inst[] = [];
  for (const [x, z, n] of [[-9, -20, 5], [11, -27, 6], [-17, -12, 5], [19, -13, 5], [-6, -42, 7], [28, -18, 6], [-30, -22, 7], [14, 11, 5], [-16, 17, 6], [30, 30, 6], [0, 24, 5], [-40, 4, 7]]) for (let i = 0; i < n; i++) {
    const px = x + (r() - 0.5) * 5, pz = z + (r() - 0.5) * 5;
    K.push({ p: [px, height(px, pz) - 0.2, pz], r: [0, r() * 6.28, 0], s: [1, 0.7 + r() * 0.75, 1], anim: [r() * 6, 0, 0, 0], tint: [0x1fa08a, 0x2f6fe0, 0xd04fb0, 0x18b0b8][Math.floor(r() * 4)] });
  }
  const kelp = instanced(kelpG, mats.get('sway', { sway: 1.5, fog: 0.9 }), K);
  group.add(kelp);

  // Bedside lamps that became jellyfish.
  const shade = lathe([[0.34, 0.62], [0.36, 0.63], [0.62, 0.02], [0.6, 0], [0.32, 0.6]], 26);
  const jl: THREE.BufferGeometry[] = [paint(shade, 0xffa650, { emi: 0.42 }), paint(lathe([[0.66, 0.0], [0.64, 0.05], [0.6, 0.0]], 26), 0xfff0c8, { emi: 0.6 }), paint(ball(0, 0.22, 0, 0.17, 0.2, 0.17, 12), 0xfff0c8, { emi: 1 })];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * 6.283, x = Math.cos(a) * 0.5, z = Math.sin(a) * 0.5, g = limbCurve([[x, 0, z], [x * 0.9, -0.6, z * 1.1], [x * 1.2, -1.2, z * 0.9], [x * 0.8, -1.9 - (i % 3) * 0.3, z]], 0.018);
    const p = g.attributes.position, f = new Float32Array(p.count); for (let k = 0; k < p.count; k++) f[k] = Math.max(0, -p.getY(k)) * 0.25;
    g.setAttribute('aFlow', new THREE.BufferAttribute(f, 1)); jl.push(paint(g, 0xffc890, { emi: 0.3 }));
  }
  const J: Inst[] = [[-4.6, 4.6, -12, 1.3], [7, 7, -17, 1.8], [-13, 9, -24, 2.3], [16, 6, -9, 1.4], [2, 12, -34, 2.6], [-20, 6, -8, 1.6], [25, 13, -36, 3], [-9, 6, 12, 1.5], [13, 8, 16, 1.8], [-28, 12, 16, 2.4], [33, 9, 4, 2.2]].map(([x, y, z, s]) => ({ p: [x, y, z], s, r: [0.12, r() * 6, 0.1], anim: [r() * 6, 0.05, 0.8, 0] }) as Inst);
  const jelly = instanced(merge(jl), mats.get('sway', { sway: 0.5, fog: 0.8 }), J);
  group.add(jelly);

  // The bed itself, far off: a headboard the size of a stadium.
  const wood = 0x6a4bd8, hb: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) hb.push(box(5, 62, 5, wood, s * 62, 22, -150, { r: 1 }), paint(ball(s * 62, 57, -150, 5, 5, 5, 18), 0xffc27a, { emi: 0.35 }));
  hb.push(box(124, 6, 3.6, wood, 0, 46, -150, { r: 1.2 }), box(124, 4, 3, wood, 0, 20, -150, { r: 1 }));
  for (let i = -7; i <= 7; i++) hb.push(box(2, 26, 2, wood, i * 7.8, 33, -150, { r: 0.6 }));
  const board = new THREE.Mesh(merge(hb), mats.get('solid', { fog: 0.6 }));
  group.add(board);

  const shafts = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1.9, 1, 20, 1, true).translate(0, -0.5, 0).rotateX(Math.PI).translate(0, 0, 0), glowMaterial(u, BEAM_VERT, BEAM_FRAG, { uBeam: { value: new THREE.Color(0x4fd8ff) }, uBeamNear: { value: 4.5 }, uBeamK: { value: 0.15 } }), 7);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler();
  [[-9, -26, 2.6], [6, -34, 3.4], [19, -28, 2.8], [-24, -18, 3], [30, 0, 3], [-6, 24, 3], [16, 26, 2.6]].forEach(([x, z, s], i) => shafts.setMatrixAt(i, M.compose(new THREE.Vector3(x + 9, 44, z - 12), Q.setFromEuler(E.set(Math.PI + 0.26, 0, 0.2)), new THREE.Vector3(s, 50, s))));
  shafts.frustumCulled = false; shafts.renderOrder = 65;
  group.add(shafts);
  const haze = mist(ctx, Array.from({ length: 24 }, (_, i) => { const a = (i / 24) * 6.283, d = 30 + r() * 60, x = Math.cos(a) * d, z = Math.sin(a) * d; return { x, z, y: height(x, z) + 1.5, s: 13 + d * 0.14, h: 2.4 + d * 0.03 }; }), 0x1c6ad8, 0.3);
  group.add(haze);

  let t0 = 0, last = 0;
  const swim = (m: THREE.Mesh, a: number, R: number, y: number, z0: number) => {
    // Heading +X when in front of the player, so the open eye faces the middle of the scene.
    m.position.set(Math.sin(a) * R * 1.25, y + Math.sin(a * 2 + 1) * 1.3, z0 - Math.cos(a) * R);
    m.rotation.set(Math.sin(a * 2) * 0.08, Math.atan2(Math.cos(a) * 1.25, Math.sin(a)), 0.1, 'YXZ');
  };
  return {
    group, colliders, height,
    shadow: { half: 48, skip: [sky, haze, shafts, dol, calf, bed, kelp, jelly, board] },
    mood: {
      zen: 0x0a4a9a, mid: 0x07186a, hor: 0x10309a, nad: 0x120f4a, sun: 0x28c8f0, sunDir: [0.16, 0.9, -0.42], sunK: [5, 0.3],
      key: 0xb8f0ff, keyK: 0.95, ambUp: 0x5a78d8, ambDn: 0xa03fc0, ambK: 0.34, rim: 0x55e8ff,
      shade: [0.5, 2.4, 1.5, 0.16], fog: [0.0088, 0.95, 0, 0.1],
      dust: { col: 0x9ff4ff, k: 1.3, size: 0.026, vel: [0.08, 0.14, 0.05] },
    },
    enter() { t0 = last; },
    update(_dt, time) {
      last = time;
      const a = -0.42 + (time - t0) * 0.05;
      swim(dol, a, 19, 7.6, -3);
      swim(calf, a - 2.6, 19, 6.5, 0);
    },
  };
}
