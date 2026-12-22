import * as THREE from 'three';
import { bench, box, chair, clock, instanced, merge, paperPlane, setInst, textbook, tiffin, type Inst } from '../kit';
import { rng } from '../noise';
import { glowMaterial, makeSky } from '../shaders';
import { type Collider, type Ctx, type World } from '../world';

const SKY = /* glsl */ `
const vec3 SUN = vec3(0.2949, 0.2170, -0.9306);
vec3 stars(vec3 d){
  vec3 c = vec3(0.0);
  for (int i = 0; i < 3; i++) {
    float s = i == 0 ? 46.0 : (i == 1 ? 95.0 : 170.0);
    vec3 p = d*s, id = floor(p), f = fract(p) - 0.5;
    float h = hash13(id + float(i)*17.0);
    if (h > (i == 0 ? 0.955 : 0.915)) {
      vec3 o = vec3(fract(h*913.0), fract(h*517.0), fract(h*271.0)) - 0.5;
      float r = length(f - o*0.55);
      float tw = 0.65 + 0.35*sin(uTime*(0.6 + fract(h*77.0)*1.8) + h*400.0);
      float b = i == 0 ? 3.4 : (i == 1 ? 1.5 : 0.75);
      c += mix(vec3(0.65, 0.78, 1.0), vec3(1.0, 0.82, 0.66), fract(h*331.0)) * smoothstep(i == 0 ? 0.12 : 0.17, 0.0, r) * b * tw;
    }
  }
  return c;
}
vec3 upper(vec3 d, float crisp){
  vec3 c = skyBase(d);
  float ang = acos(clamp(dot(d, SUN), -1.0, 1.0));
  const float R = 0.40;
  vec3 axis = normalize(vec3(-0.42, 0.72, 0.55));
  float band = dot(d, axis);
  float n1 = textureLod(uNoise, d.xy*0.55 + d.z*0.4, 0.0).r, n2 = textureLod(uNoise, d.zy*1.3 + d.x, 0.0).g;
  float mw = exp(-band*band*16.0) * smoothstep(0.25, 0.85, n1*0.65 + n2*0.5);
  float dustl = smoothstep(0.42, 0.7, n2*0.7 + n1*0.4) * exp(-band*band*120.0);
  c += (mix(vec3(0.05, 0.07, 0.34), vec3(0.42, 0.12, 0.40), n2) * mw * 0.42) * (1.0 - 0.75*dustl);
  if (ang > R) {
    c += stars(d) * crisp * (0.75 + mw*1.6);
    float o = ang - R;
    float fl = textureLod(uNoise, vec2(atan(d.y - SUN.y, d.x - SUN.x)*0.6366, o*0.7 - uTime*0.006), 0.0).r;
    c += vec3(1.0, 0.13, 0.04) * (exp(-o*9.0)*0.42 + exp(-o*30.0)*0.8*(0.4 + fl*1.3));
  } else {
    float k = ang / R, mu = sqrt(max(1.0 - k*k, 0.0));
    vec3 t = normalize(cross(SUN, vec3(0.0, 1.0, 0.0))), b = cross(t, SUN);
    vec2 q = vec2(dot(d, t), dot(d, b)) / R; q *= 1.0/(0.55 + 0.45*mu);
    float a = textureLod(uNoise, q*0.24 + uTime*0.0012, 0.0).r;
    float e = textureLod(uNoise, q*0.62 + a*0.35 - uTime*0.0021, 0.0).b;
    float g = textureLod(uNoise, q*1.7 + e*0.1, 0.0).g;
    float heat = mu*0.62 + a*0.34 + (1.0 - e)*0.12 + g*0.14 - 0.12;
    vec3 s = mix(vec3(0.55, 0.012, 0.015), vec3(1.0, 0.07, 0.015), smoothstep(0.12, 0.55, heat));
    s = mix(s, vec3(1.7, 0.36, 0.06), smoothstep(0.55, 1.08, heat));
    float spot = smoothstep(0.30, 0.16, textureLod(uNoise, q*0.31 + 0.37, 1.0).g);
    s *= 1.0 - spot*0.72;
    s += vec3(1.3, 0.24, 0.05) * smoothstep(0.90, 1.0, k) * 0.9;
    c = mix(s, c + vec3(1.5, 0.3, 0.08), smoothstep(0.985, 1.0, k));
  }
  return c;
}
vec3 sky(vec3 d){
  if (d.y >= 0.0) return upper(d, 1.0);
  float t = cameraPosition.y / max(-d.y, 0.0008);
  vec2 p = cameraPosition.xz + d.xz*t;
  float calm = 1.0 / (1.0 + t*0.02);
  vec2 g = vec2(textureLod(uNoise, p*0.045 + uTime*0.006, 0.0).r, textureLod(uNoise, p.yx*0.05 - uTime*0.005, 0.0).g) - 0.5;
  g += (vec2(textureLod(uNoise, p*vec2(0.16, 0.5) + uTime*0.012, 0.0).g, textureLod(uNoise, p*vec2(0.14, 0.42) - uTime*0.01, 0.0).r) - 0.5) * 0.5;
  float dr = length(p - cameraPosition.xz);
  float ring = sin(dr*5.0 - uTime*2.6) * exp(-dr*0.42) * 0.05;
  vec3 n = normalize(vec3(g.x*0.045*calm + ring*(p.x - cameraPosition.x)/(dr + 0.1), 1.0, g.y*0.045*calm + ring*(p.y - cameraPosition.z)/(dr + 0.1)));
  vec3 rd = reflect(d, n); rd.y = abs(rd.y);
  float fr = 0.30 + 0.70*pow(1.0 - max(-d.y, 0.0), 3.0);
  vec3 c = upper(normalize(rd), 1.5) * fr * vec3(0.72, 0.76, 1.0);
  c += vec3(0.004, 0.006, 0.022);
  c += vec3(0.9, 0.2, 0.08) * smoothstep(0.02, 0.0, -d.y) * 0.22;
  vec3 dd = vec3(p.x, 0.0, p.y) - uDoorP; float dl = dot(dd, dd);
  c += vec3(1.0, 0.86, 0.62) * uDoorG * 0.26 / (1.0 + dl*0.5);
  return c;
}`;

/** The professor, as the ancients would have drawn him: parting, glasses, moustache, disappointment. */
const FACE: { pts: [number, number][]; close?: boolean }[] = [
  { pts: [[-0.72, 0.42], [-0.7, -0.15], [-0.52, -0.62], [-0.2, -0.92], [0.2, -0.92], [0.52, -0.62], [0.7, -0.15], [0.72, 0.42]] },
  { pts: [[-0.72, 0.42], [-0.8, 0.82], [-0.45, 1.12], [0.05, 1.2], [0.5, 1.1], [0.8, 0.8], [0.72, 0.42], [0.42, 0.72], [-0.25, 0.86], [-0.72, 0.42]] },
  { pts: [[-0.6, 0.3], [-0.5, 0.42], [-0.22, 0.42], [-0.12, 0.28], [-0.18, 0.06], [-0.36, 0.0], [-0.55, 0.08]], close: true },
  { pts: [[0.6, 0.3], [0.5, 0.42], [0.22, 0.42], [0.12, 0.28], [0.18, 0.06], [0.36, 0.0], [0.55, 0.08]], close: true },
  { pts: [[-0.12, 0.28], [0.12, 0.28]] }, { pts: [[-0.6, 0.3], [-0.72, 0.34]] }, { pts: [[0.6, 0.3], [0.72, 0.34]] },
  { pts: [[-0.6, 0.62], [-0.36, 0.64], [-0.12, 0.52]] }, { pts: [[0.6, 0.62], [0.36, 0.64], [0.12, 0.52]] },
  { pts: [[0.0, 0.2], [-0.12, -0.18], [0.0, -0.25], [0.12, -0.18]] },
  { pts: [[-0.42, -0.46], [-0.22, -0.32], [0, -0.36], [0.22, -0.32], [0.42, -0.46], [0.2, -0.45], [0, -0.42], [-0.2, -0.45]], close: true },
  { pts: [[-0.2, -0.66], [0, -0.6], [0.2, -0.66]] },
  { pts: [[-0.72, 0.3], [-0.86, 0.26], [-0.84, 0.0], [-0.7, -0.1]] }, { pts: [[0.72, 0.3], [0.86, 0.26], [0.84, 0.0], [0.7, -0.1]] },
  { pts: [[-0.3, -0.88], [-0.34, -1.12], [-0.95, -1.36]] }, { pts: [[0.3, -0.88], [0.34, -1.12], [0.95, -1.36]] }, { pts: [[-0.34, -1.12], [0, -1.4], [0.34, -1.12]] },
];
function constellation(): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], kind: number[] = [], seen = new Map<string, boolean>();
  const quad = (c: number[][], k: number, ph: number) => { for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(c[i][0], c[i][1], 0); uv.push([-1, 1, 1, -1][i], [-1, -1, 1, 1][i]); kind.push(k, ph); } };
  const r = rng(3);
  for (const s of FACE) {
    const n = s.pts.length, m = s.close ? n : n - 1;
    for (let i = 0; i < m; i++) {
      const a = s.pts[i], b = s.pts[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy), g = Math.min(0.03, l * 0.15), w = 0.011;
      const ux = dx / l, uy = dy / l, A = [a[0] + ux * g, a[1] + uy * g], B = [b[0] - ux * g, b[1] - uy * g];
      quad([[A[0] + uy * w, A[1] - ux * w], [B[0] + uy * w, B[1] - ux * w], [B[0] - uy * w, B[1] + ux * w], [A[0] - uy * w, A[1] + ux * w]], 0, r());
    }
    for (const p of s.pts) { const k = p.join(); if (seen.has(k)) continue; seen.set(k, true); const z = 0.042 + r() * 0.045; quad([[p[0] - z, p[1] - z], [p[0] + z, p[1] - z], [p[0] + z, p[1] + z], [p[0] - z, p[1] + z]], 1, r()); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aKind', new THREE.Float32BufferAttribute(kind, 2));
  return g;
}

export function astronomy(ctx: Ctx): World {
  const { mats, u } = ctx, r = rng(53), group = new THREE.Group(), colliders: Collider[] = [];
  const sky = makeSky(u, `uniform vec3 uDoor; uniform float uDoorGlow;\n#define uDoorP uDoor\n#define uDoorG uDoorGlow\n${SKY}`);
  group.add(sky);
  const solid = mats.get('solid', { fog: 0.7 }), wet = mats.get('solid', { fog: 0.7, mirror: true });
  /** Everything is drawn twice: once above the glass, once below it. */
  const add = (g: THREE.BufferGeometry, items: Inst[]): THREE.InstancedMesh => {
    const a = instanced(g, solid, items), b = new THREE.InstancedMesh(a.geometry, wet, items.length);
    b.instanceMatrix = a.instanceMatrix; b.frustumCulled = false;
    group.add(b, a);
    return a;
  };

  // One desk, one chair, one enormous sun.
  add(bench(), [
    { p: [3.4, 0, -13.5], r: [0, 0.5, 0], s: 1.7 }, { p: [-13, -0.35, -9], r: [0.14, 1.2, 0.2], s: 1.6 }, { p: [15, -0.4, -22], r: [-0.2, -0.7, 0.16], s: 2 }, { p: [-21, -0.6, -31], r: [0.3, 0.3, -0.25], s: 2.4 },
    { p: [12, -0.3, 9], r: [0.1, 2.2, 0.2], s: 1.6 }, { p: [-10, -0.4, 17], r: [0.2, 4, 0.1], s: 1.8 }, { p: [29, -0.6, -5], r: [0.2, 5, 0.3], s: 2.4 }, { p: [2, -0.4, 32], r: [0.15, 3, 0.2], s: 2 },
  ]);
  for (const [x, z, R] of [[3.4, -13.5, 1.7], [-13, -9, 1.6], [15, -22, 2], [-21, -31, 2.4], [12, 9, 1.6], [-10, 17, 1.8], [29, -5, 2.4], [2, 32, 2]]) colliders.push({ x, z, r: R });
  add(chair(), [
    { p: [8.6, -0.25, -17], r: [0.3, 2.4, 0.25], s: 1.8 }, { p: [-6.2, -0.3, -20], r: [-0.3, 0.6, 0.4], s: 1.8 }, { p: [-24, -0.4, -14], r: [0.4, 1, 0.2], s: 2.2 }, { p: [22, -0.4, 15], r: [0.3, 3, 0.3], s: 2 }, { p: [-20, -0.4, 6], r: [0.2, 2, -0.4], s: 2 },
  ]);
  add(clock(0xffe8c4, 0xa8683a, 0.05), [{ p: [-43, 2.2, -46], r: [-0.18, 0.5, 0.3], s: 8.5 }, { p: [40, 1.4, 16], r: [-0.2, -1.8, -0.2], s: 6 }]);
  colliders.push({ x: -43, z: -46, r: 8 });
  const cols = [0xe0312b, 0x2f8f74, 0x6a4bd8, 0xffb648, 0x1f7fd1], raft: Inst[] = [];
  for (let i = 0; i < 26; i++) { const a = r() * 6.28, d = 7 + r() * 34; raft.push({ p: [Math.cos(a) * d, -0.12, Math.sin(a) * d], r: [(r() - 0.5) * 0.14, r() * 6.28, (r() - 0.5) * 0.14], s: 1 + r() * 1.1, tint: cols[i % 5], anim: [r() * 6, 0, 0.03, 0] }); }
  const rafts = add(textbook(), raft);
  add(tiffin(), Array.from({ length: 9 }, () => { const a = r() * 6.28, d = 8 + r() * 26; return { p: [Math.cos(a) * d, -0.2, Math.sin(a) * d], r: [0.25, r() * 6, 0.2], s: 1.2 + r(), anim: [r() * 6, 0, 0.05, 0] } as Inst; }));

  // Paper planes on slow orbits.
  const planes: Inst[] = [];
  for (let i = 0; i < 64; i++) {
    const a = r() * 6.28, d = 9 + r() * 46, w = 0.035 + r() * 0.03, up = 2.2 + r() * 20;
    // orbit(+) carries a point from +X toward -Z, so the nose points along the tangent.
    planes.push({ p: [Math.cos(a) * d, up, Math.sin(a) * d], r: [-0.05, Math.PI / 2 - a + Math.PI / 2, 0.42], s: 0.8 + r() * 1.3, anim: [r() * 0.3, 0, 0.7, w], axis: [0, 0, 1], tint: i % 7 === 0 ? 0xffb8a0 : 0xffffff });
  }
  add(paperPlane(), planes);

  // Staircase of light, climbing across the face of the sun.
  const S: Inst[] = [], n = 40;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), a = -0.55 + t * 1.25, d = 14 + t * 58, x = Math.sin(a) * d - 1.5, z = -Math.cos(a) * d;
    const w = 2.6 + t * 4.4;
    S.push({ p: [x, 0.12 + Math.pow(t, 1.2) * 52, z], r: [0, -a - 0.9 + t * 0.5, 0], s: [w, 0.8 + t * 2.2, 0.55 + t * 0.95], tint: 0xffffff, k: 1 - t * 0.25, anim: [i * 0.11, 0, 0.12, 0] });
  }
  add(merge([box(1, 0.12, 1, 0xffc880, 0, 0, 0, { emi: 0.24, r: 0.03 }), box(1.02, 0.03, 0.06, 0xfff0d0, 0, 0.05, 0.5, { emi: 0.8, r: 0.01 })]), S);
  colliders.push({ x: -9.4, z: -13, r: 1.2 });

  const fv = (mir: boolean) => `attribute vec2 aKind; uniform float uTime; varying vec2 vUv; varying vec2 vK; varying float vY;
    void main(){ vUv = uv; vK = aKind; vec4 w = modelMatrix*vec4(position, 1.0); w.xz += cameraPosition.xz; vY = w.y;
    ${mir ? 'w.y = -w.y; w.x += sin(w.y*0.35 + uTime*0.8)*0.7;' : ''} gl_Position = projectionMatrix*viewMatrix*w; }`;
  const ff = (k: string) => `uniform float uTime; varying vec2 vUv; varying vec2 vK; varying float vY;
    void main(){ vec3 c; float tw = 0.75 + 0.25*sin(uTime*(0.8 + vK.y*1.6) + vK.y*60.0);
      if (vK.x > 0.5) { float r = length(vUv); float cr = max(0.0, 1.0 - abs(vUv.x*vUv.y)*40.0)*max(0.0, 1.0 - r);
        c = vec3(1.0, 0.93, 0.8)*(smoothstep(0.42, 0.0, r)*2.6 + cr*0.8)*tw; }
      else c = vec3(0.5, 0.68, 1.0)*pow(max(0.0, 1.0 - abs(vUv.y)), 1.2)*0.5*(0.7 + 0.3*tw);
      gl_FragColor = vec4(c*${k}, 1.0); }`;
  const cg = constellation();
  for (const mir of [false, true]) {
    const m = new THREE.Mesh(cg, glowMaterial(u, fv(mir), ff(mir ? '0.42' : '1.0')));
    m.position.set(-118, 92, -200); m.lookAt(0, 0, 0); m.scale.setScalar(53); m.frustumCulled = false; m.renderOrder = 55;
    group.add(m);
  }

  return {
    group, colliders, height: () => 0,
    enter(_rand, door) {
      // Nothing may float across the way out.
      raft.forEach((it, i) => setInst(rafts, i, Math.hypot(it.p[0] - door.x, it.p[2] - door.z) < 4 ? { ...it, s: 0.0001 } : it));
      rafts.instanceMatrix.needsUpdate = true;
    },
    mood: {
      zen: 0x02031a, mid: 0x060a34, hor: 0x1c0c3a, nad: 0x02030f, sun: 0xff3010, sunDir: [0.2949, 0.217, -0.9306], sunK: [6, 0.05],
      key: 0xff5a2c, keyK: 2.2, ambUp: 0x3a40b8, ambDn: 0x4a1238, ambK: 0.42, rim: 0xff6a38,
      shade: [0.25, 2.4, 3.2, 0.2], fog: [0.0042, 0.9, 0, 0.1],
      dust: { col: 0xffc0a0, k: 0.9, size: 0.018, vel: [0.03, 0.09, 0.02] },
    },
  };
}
