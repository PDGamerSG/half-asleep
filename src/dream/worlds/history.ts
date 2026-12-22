import * as THREE from 'three';
import { ball, box, chalk, clock, instanced, lathe, limb, loft, merge, paint, place, smoothRings, terrain, textbook, type Inst } from '../kit';
import { rng } from '../noise';
import { makeSky } from '../shaders';
import { mist, type Collider, type Ctx, type World } from '../world';

const SKY = /* glsl */ `
vec3 sky(vec3 d){
  vec3 c = skyBase(d);
  float ang = acos(clamp(dot(d, uSunDir), -1.0, 1.0));
  c += vec3(1.0, 0.86, 0.5) * smoothstep(0.092, 0.086, ang) * 2.6;
  c += vec3(1.0, 0.6, 0.2) * smoothstep(0.006, 0.0, abs(ang - 0.17)) * 0.16;
  float hy = max(d.y, 0.0) + 0.1;
  vec2 q = d.xz / hy;
  float n = textureLod(uNoise, q*vec2(0.05, 0.018) + vec2(uTime*0.0016, 0.0), 0.0).r;
  float m = textureLod(uNoise, q*vec2(0.13, 0.04) + 0.3, 0.0).g;
  float cl = smoothstep(0.52, 0.86, n*0.75 + m*0.32) * smoothstep(0.02, 0.2, d.y);
  c = mix(c, mix(vec3(0.62, 0.80, 0.42), vec3(1.2, 0.82, 0.4), smoothstep(1.3, 0.1, ang)), cl*0.55);
  float az = atan(d.x, -d.z) / 6.2831853;
  float me = textureLod(uNoise, vec2(az*3.0, 0.21), 1.0).r;
  float mesa = 0.012 + 0.10*smoothstep(0.5, 0.62, me) + 0.05*smoothstep(0.62, 0.7, me);
  c = mix(c, mix(uHor, vec3(0.75, 0.24, 0.12), 0.35), smoothstep(0.0, 0.004, mesa - d.y)*0.8);
  float far = 0.02 + 0.05*textureLod(uNoise, vec2(az*5.0, 0.7), 2.0).g;
  c = mix(c, mix(uHor, vec3(0.7, 0.2, 0.1), 0.2), smoothstep(0.0, 0.01, far - d.y)*0.7);
  return c;
}`;

const STONE = 0xf6d3ae, STONE2 = 0xe09a6e, GOLD = 0xffc04a, GREEN = 0x2f8f74;

function crown(r: number): THREE.BufferGeometry {
  const L = [paint(lathe([[r, 0], [r * 1.06, 0.02], [r * 1.06, r * 0.4], [r, r * 0.42], [r * 0.94, r * 0.4], [r * 0.94, 0.0]], 28), GOLD, { gloss: 0.8, emi: 0.06 })];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    L.push(place(paint(new THREE.ConeGeometry(r * 0.27, r * 0.75, 4).translate(0, r * 0.7, r), GOLD, { gloss: 0.8, emi: 0.06 }), 0, 0, 0, 0, a, 0));
    L.push(place(paint(ball(0, r * 1.1, r, r * 0.1, r * 0.1, r * 0.1, 8), 0xe0312b, { gloss: 0.8, emi: 0.15 }), 0, 0, 0, 0, a, 0));
  }
  return merge(L);
}
function plinth(h: number, w: number): THREE.BufferGeometry[] {
  return [box(w * 1.16, h * 0.18, w * 1.16, STONE2, 0, h * 0.09, 0, { ao: 0.3 }), box(w, h * 0.7, w, STONE, 0, h * 0.5, 0, { ao: 0.35 }), box(w * 1.12, h * 0.14, w * 1.12, STONE2, 0, h * 0.92, 0)];
}
/** Face asleep: closed lids, nose, open mouth. Origin at the head centre, looks +Z. */
function head(r: number): THREE.BufferGeometry {
  const L = [paint(ball(0, 0, 0, r * 0.86, r, r * 0.92, 24), STONE), paint(ball(0, r * 0.2, -r * 0.14, r * 0.94, r * 0.92, r * 0.92, 24), STONE2)];
  L.push(paint(ball(0, -r * 0.06, r * 0.9, r * 0.12, r * 0.2, r * 0.14, 10), STONE));
  for (const s of [-1, 1]) {
    L.push(paint(ball(s * r * 0.34, r * 0.06, r * 0.74, r * 0.22, r * 0.13, r * 0.16, 12), 0xffdcba));
    const lash = new THREE.TorusGeometry(r * 0.2, r * 0.026, 5, 12, Math.PI).rotateZ(Math.PI).translate(s * r * 0.34, r * 0.06, r * 0.88);
    L.push(paint(lash, 0x5a2418), paint(ball(s * r * 0.86, -r * 0.05, 0, r * 0.1, r * 0.2, r * 0.13, 10), STONE));
  }
  L.push(paint(ball(0, -r * 0.45, r * 0.78, r * 0.17, r * 0.13, r * 0.08, 12), 0x5a2418));
  return merge(L);
}
/** Standing pharaoh in a hoodie, arms crossed over textbooks, head fallen to one side. About 6.6 m. */
function standing(): THREE.BufferGeometry {
  const body = smoothRings([
    { x: 0, y: 0, z: 0, rx: 0.95, ry: 0.72 }, { x: 0, y: 0, z: 1.1, rx: 0.86, ry: 0.62 }, { x: 0, y: 0, z: 2.1, rx: 0.8, ry: 0.56 },
    { x: 0, y: 0, z: 2.9, rx: 0.98, ry: 0.6 }, { x: 0, y: 0, z: 3.5, rx: 1.12, ry: 0.58 }, { x: 0, y: 0, z: 3.9, rx: 0.72, ry: 0.46 }, { x: 0, y: 0, z: 4.12, rx: 0.26, ry: 0.26 },
  ], 26);
  const g = loft(body, 26).rotateX(-Math.PI / 2);
  const L = [...plinth(1.2, 2.5), paint(g.translate(0, 1.2, 0), STONE, { ao: 0.35 })];
  for (const s of [-1, 1]) {
    L.push(paint(limb([s * 1.02, 4.55, 0.05], [s * 1.12, 3.65, 0.36], 0.27), STONE), paint(limb([s * 1.12, 3.65, 0.36], [-s * 0.38, 4.12, 0.78], 0.22), STONE));
    L.push(paint(limb([s * 0.4, 1.3, 0.62], [s * 0.4, 1.32, 0.95], 0.24), STONE2));
  }
  L.push(box(0.9, 1.15, 0.24, GREEN, 0, 3.95, 0.52, { rz: 0.12, r: 0.05 }), box(0.86, 0.12, 0.26, GOLD, 0, 4.3, 0.54, { rz: 0.12, gloss: 0.8 }));
  L.push(paint(new THREE.TorusGeometry(0.52, 0.2, 10, 22).rotateX(Math.PI / 2 - 0.2).translate(0, 5.2, -0.1), STONE2));
  L.push(place(merge([head(0.68), crown(0.6).rotateX(-0.12).translate(0, 0.45, -0.05)]), 0.2, 5.98, 0.18, 0.3, 0.1, -0.42));
  return merge(L);
}
/** Face down on the desk, crown sliding off. */
function slumped(): THREE.BufferGeometry {
  const L = [...plinth(1.2, 3)];
  L.push(box(3.1, 0.18, 1.5, STONE2, 0, 3.0, 0.75), box(0.22, 1.8, 1.2, STONE, -1.3, 2.05, 0.75, { ao: 0.3 }), box(0.22, 1.8, 1.2, STONE, 1.3, 2.05, 0.75, { ao: 0.3 }), box(2.4, 1.0, 1.0, STONE, 0, 1.6, -0.85, { ao: 0.3 }));
  const torso = smoothRings([{ x: 0, y: 2.3, z: -1.3, rx: 0.7, ry: 0.5 }, { x: 0, y: 2.9, z: -1.05, rx: 0.95, ry: 0.85 }, { x: 0, y: 3.6, z: -0.35, rx: 1.12, ry: 0.72 }, { x: 0, y: 3.65, z: 0.25, rx: 0.9, ry: 0.5 }, { x: 0, y: 3.5, z: 0.55, rx: 0.3, ry: 0.3 }], 20);
  L.push(paint(loft(torso, 24), STONE, { ao: 0.25 }));
  for (const s of [-1, 1]) L.push(paint(limb([s * 1.02, 3.6, 0.05], [s * 1.25, 3.28, 0.85], 0.27), STONE), paint(limb([s * 1.25, 3.28, 0.85], [-s * 0.35, 3.25, 1.2], 0.23), STONE));
  L.push(place(merge([head(0.7), crown(0.62).translate(0, 0.46, 0)]), 0.1, 3.95, 0.95, 0.25, 0.35, -1.0));
  return merge(L);
}

export function history(ctx: Ctx): World {
  const { noise, mats, u } = ctx, r = rng(23), group = new THREE.Group(), colliders: Collider[] = [];
  const ss = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  const height = (x: number, z: number): number => {
    const d = Math.hypot(x, z), lane = ss(5, 20, Math.abs(x)) * 0.85 + 0.15;
    const w = noise.at(0, x / 260, z / 260) * 5;
    const s = Math.sin(x * 0.045 + z * 0.085 + w), ridge = Math.pow(0.5 + 0.5 * s, 1.8);
    const n = noise.at(0, x / 170 + 0.4, z / 170);
    return (ridge * 2.1 + n * 1.6 - 1.4) * lane * (1 + ss(50, 260, d) * 7) + (n - 0.5) * 0.5;
  };
  const sand = new THREE.Mesh(terrain(height, 0xf0602f), mats.get('dune'));
  sand.frustumCulled = false;
  const sky = makeSky(u, SKY);
  group.add(sand, sky);

  // Throne: courses of giant textbooks.
  const TZ = -46, solid = mats.get('solid', { fog: 0.75 });
  const covers = [0xb3261e, 0x1f6f5c, 0xd98a1f, 0x7a1f4a, 0x2b4fa0, 0xe8c27a, 0x8e2f16];
  const books: Inst[] = [];
  const stack = (x: number, z: number, w: number, dp: number, y0: number, y1: number) => {
    let y = y0;
    while (y < y1) {
      const s = 1 + (r() - 0.5) * 0.16, h = 1.1 + r() * 0.7, flip = r() > 0.5 ? Math.PI : 0;
      books.push({ p: [x + (r() - 0.5) * w * 0.09, y, z + (r() - 0.5) * 0.5], r: [0, flip + (r() - 0.5) * 0.16, 0], s: [w * s, h / 0.24, (dp / 1.35) * s], tint: covers[Math.floor(r() * covers.length)] });
      y += h;
    }
    return y;
  };
  for (const x of [-5, 5]) stack(x, TZ, 9.6, 12, -1.5, 8.5);
  stack(0, TZ + 1, 8, 13, -1.5, 8.6);
  for (const x of [-8.6, 8.6]) stack(x, TZ + 1.2, 4.2, 12, 8.6, 14);
  for (const x of [-5.2, 0, 5.2]) stack(x, TZ - 5, 5.6, 4.4, 8.6, x === 0 ? 31 : 27.5);
  for (const x of [-9.6, 9.6]) stack(x, TZ - 5.2, 3.8, 4.6, 8.6, 22);
  for (let i = 0; i < 6; i++) books.push({ p: [0, -0.7 + i * 1.35, TZ + 14.5 - i * 1.45], r: [0, i % 2 ? Math.PI : 0, 0], s: [9 - i * 0.35, 5.4, 2.6], tint: covers[i] });
  for (let i = 0; i < 16; i++) {
    const a = r() * 6.28, d = 13 + r() * 12;
    books.push({ p: [Math.cos(a) * d, -0.3 + height(Math.cos(a) * d, TZ + Math.sin(a) * d * 0.7), TZ + Math.sin(a) * d * 0.7], r: [(r() - 0.5) * 0.6, r() * 6, (r() - 0.5) * 0.6], s: [2.6, 3, 2.6], tint: covers[i % 7] });
  }
  group.add(instanced(textbook(), solid, books));
  const seat = new THREE.Mesh(merge([box(11.5, 1.3, 9.5, 0xd01526, 0, 9.3, TZ + 1.6, { r: 0.6, gloss: 0.15, emi: 0.07 }), box(9.5, 9, 1, 0xd01526, 0, 16.5, TZ - 2.6, { r: 0.45, gloss: 0.15, emi: 0.07 })]), solid);
  group.add(seat);
  const sun = new THREE.Mesh(clock(0xffe9b0, GOLD, 0.12), solid);
  sun.scale.setScalar(5.6); sun.position.set(0, 35.5, TZ - 4.4);
  group.add(sun);
  const sticks: Inst[] = [];
  for (let i = 0; i < 15; i++) { const a = -1.25 + (i / 14) * 2.5; sticks.push({ p: [Math.sin(a) * 8.2, 35.5 + Math.cos(a) * 8.2, TZ - 4.7], r: [0, 0, -a], s: [9, i % 2 ? 3.6 : 5.4, 9], tint: [0xfff4e0, 0xffd27a, 0xff9e8a][i % 3] }); }
  for (const x of [-9.6, 9.6]) for (const k of [-1, 0, 1]) sticks.push({ p: [x + k * 1.1, 24.4 - Math.abs(k), TZ - 5.2], s: [9, 5, 9], tint: 0xfff4e0 });
  for (let i = 0; i < 40; i++) { const a = r() * 6.28, d = 6 + r() * 40, x = Math.cos(a) * d, z = Math.sin(a) * d; if (Math.abs(x) > 3) sticks.push({ p: [x, height(x, z) + 0.1, z], r: [1.5, r() * 6, r() * 0.4], s: 1.5 + r() * 1.6, tint: [0xffffff, 0xffd0c0, 0xbfe8d0][i % 3] }); }
  group.add(instanced(chalk(), solid, sticks));
  colliders.push({ x: 0, z: TZ, r: 15 });

  // Avenue.
  const up: Inst[] = [], down: Inst[] = [], poles: Inst[] = [], cloth: Inst[] = [];
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) {
    const x = s * 7.6, z = -6 - i * 5.6, it: Inst = { p: [x, height(x, z) - 0.25, z], r: [0, -s * Math.PI / 2 + s * 0.35, 0], s: 1 + i * 0.03 };
    ((i + (s > 0 ? 1 : 0)) % 2 ? down : up).push(it);
    colliders.push({ x, z, r: 2 });
    const px = s * 11.6, pz = z - 2.8, py = height(px, pz);
    poles.push({ p: [px, py, pz] }); cloth.push({ p: [px - s * 0.1, py + 12.6, pz], r: [0, s * 0.25, 0], anim: [r() * 6, 0, 0, 0], tint: i % 2 ? 0xffffff : 0xffb58a });
  }
  group.add(instanced(standing(), solid, up), instanced(slumped(), solid, down));
  group.add(instanced(merge([paint(new THREE.CylinderGeometry(0.12, 0.17, 13.6, 10).translate(0, 6.8, 0), 0x7a3a20, { ao: 0.3 }), paint(ball(0, 13.8, 0, 0.36), GOLD, { gloss: 0.8, emi: 0.1 }), box(3, 0.14, 0.14, 0x7a3a20, 0, 12.7, 0)]), solid, poles));
  const flag = (w: number, h: number, y: number, hex: number, z: number) => {
    const g = new THREE.PlaneGeometry(w, h, 5, 26).translate(0, y, z), n = g.toNonIndexed(), p = n.attributes.position, f = new Float32Array(p.count);
    for (let i = 0; i < p.count; i++) f[i] = Math.pow(Math.min(1, -p.getY(i) / 11), 1.4);
    n.setAttribute('aFlow', new THREE.BufferAttribute(f, 1));
    return paint(n, hex, { gloss: 0.1 });
  };
  const L = [flag(2.4, 10.6, -5.3, 0xc4161f, 0)];
  for (const z of [-0.03, 0.03]) L.push(flag(0.14, 10.6, -5.3, GOLD, z).translate(-1.05, 0, 0), flag(0.14, 10.6, -5.3, GOLD, z).translate(1.05, 0, 0), flag(1.3, 1.3, -3, GOLD, z), flag(0.95, 0.95, -3, 0xc4161f, z * 1.6), flag(1.9, 0.2, -9.6, GOLD, z), flag(1.9, 0.2, -10, GOLD, z));
  const flags = instanced(merge(L), mats.get('sway', { sway: 1.1, fog: 0.75 }), cloth);
  group.add(flags);

  // Copper coins.
  const coinG = () => {
    const o = { gloss: 0.75, emi: 0.05 }, G = [paint(lathe([[0, -0.07], [0.86, -0.07], [0.88, -0.1], [0.98, -0.1], [1, -0.08], [1, 0.08], [0.98, 0.1], [0.88, 0.1], [0.86, 0.07], [0, 0.07]], 56), 0xd9682e, o)];
    for (const s of [-1, 1]) {
      const f = [paint(ball(0, 0.02, 0, 0.3, 0.1, 0.36, 20), 0xf08a48, o), paint(ball(0, 0.02, 0.44, 0.44, 0.08, 0.15, 16), 0xf08a48, o)];
      for (let i = 0; i < 5; i++) f.push(place(paint(new THREE.ConeGeometry(0.07, 0.24, 4), 0xf08a48, o), (i - 2) * 0.12, 0.07, -0.43 - 0.03 * (2 - Math.abs(i - 2)), -Math.PI / 2));
      for (let i = 0; i < 24; i++) { const a = (i / 24) * 6.283; f.push(paint(ball(Math.cos(a) * 0.76, 0.07, Math.sin(a) * 0.76, 0.03, 0.03, 0.03, 6), 0xf08a48, o)); }
      G.push(s > 0 ? merge(f) : place(merge(f), 0, 0, 0, Math.PI));
    }
    return merge(G);
  };
  const coins: Inst[] = [];
  for (const [x, z, s, tx, ty, sink] of [[-15, -14, 4.2, 1.25, 0.5, 0.2], [17, -24, 5.4, 1.4, -0.7, 0.25], [4.4, -3.4, 0.9, 1.1, 0.4, 0.3], [-20, 8, 3.4, 1.2, 1.4, 0.2], [21, 6, 4, 1.35, -1.9, 0.1], [-4.6, 8, 1.5, 1.2, 2.4, 0.3], [-28, -34, 7, 1.3, 0.9, 0.2], [12, 20, 2.6, 1.3, 3.3, 0.1]]) {
    coins.push({ p: [x, height(x, z) + s * sink, z], r: [tx, ty, 0.15], s }); colliders.push({ x, z, r: s * 0.75 + 0.4 });
  }
  group.add(instanced(coinG(), solid, coins));
  // Rolling ones: spin matches the distance travelled, so they do not slide.
  const rollers = [{ R: 27, s: 1.7, w: 0.07, a: 2.4 }, { R: 22, s: 1.1, w: -0.09, a: 0.2 }, { R: 33, s: 2.4, w: 0.05, a: 5.4 }];
  const rg = instanced(coinG(), solid, [{ p: [0, 0, 0] }, { p: [0, 0, 0] }, { p: [0, 0, 0] }]);
  group.add(rg);
  const rm = new THREE.Matrix4(), rq = new THREE.Quaternion(), rq2 = new THREE.Quaternion(), re = new THREE.Euler(), rp = new THREE.Vector3(), rs = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);

  const haze = mist(ctx, Array.from({ length: 34 }, (_, i) => {
    const a = (i / 34) * 6.283, d = 26 + r() * 80, x = Math.cos(a) * d, z = Math.sin(a) * d;
    return { x, z, y: height(x, z) + 1.4, s: 12 + d * 0.16, h: 1.8 + d * 0.03 };
  }), 0xff9a55, 0.34);
  group.add(haze);

  return {
    group, colliders, height,
    shadow: { half: 62, skip: [sky, haze, rg, sand, flags] },
    mood: {
      zen: 0x04705a, mid: 0x3fb488, hor: 0xffb04a, nad: 0xb8451f, sun: 0xffb347, sunDir: [-0.78, 0.42, -0.72], sunK: [7, 0.5],
      key: 0xffbe74, keyK: 2.6, ambUp: 0x9a6a78, ambDn: 0xd8482a, ambK: 0.62, rim: 0xffd28a,
      shade: [0.12, 3, 1.3, 0.42], fog: [0.0062, 0.94, 0, 0.12],
      dust: { col: 0xffc98a, k: 1.1, size: 0.022, vel: [0.7, 0.05, 0.2] },
    },
    update(_dt, time) {
      for (let i = 0; i < 3; i++) {
        const c = rollers[i], a = c.a + time * c.w, x = Math.cos(a) * c.R, z = Math.sin(a) * c.R;
        re.set(0, 0, Math.PI / 2); rq.setFromEuler(re);                    // stand the coin up, axis along X
        rq2.setFromAxisAngle(Y, -(time * c.w * c.R) / c.s); rq.multiply(rq2); // roll about its own axis
        re.set(0, -a, c.w > 0 ? 0.1 : -0.1); rq2.setFromEuler(re); rq.premultiply(rq2);
        rm.compose(rp.set(x, height(x, z) + c.s * 0.94, z), rq, rs.setScalar(c.s));
        rg.setMatrixAt(i, rm);
      }
      rg.instanceMatrix.needsUpdate = true;
    },
  };
}
