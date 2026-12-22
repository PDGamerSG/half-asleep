import * as THREE from 'three';
import { bench, ceilingFan, chair, clock, instanced, pencil, setInst, terrain, textbook, tiffin, type Inst } from '../kit';
import { rng } from '../noise';
import { makeSky } from '../shaders';
import { mist, type Ctx, type World } from '../world';

const SKY = /* glsl */ `
vec4 bank(vec3 d, float tiles, float off, float base, float amp, vec3 lit, vec3 dark){
  float az = atan(d.x, -d.z) / 6.2831853 + off;
  float big = textureLod(uNoise, vec2(az*tiles, off), 1.0).r;
  float puff = textureLod(uNoise, vec2(az*tiles*3.0, d.y*2.4 + off), 1.0).b;
  float top = base + amp*(smoothstep(0.35, 0.8, big)*0.8 + puff*0.42*smoothstep(0.2, 0.7, big));
  float k = smoothstep(0.0, 0.045, top - d.y);
  float e = clamp((top - d.y) / (amp*0.9), 0.0, 1.0);
  float s = max(dot(d, uSunDir), 0.0);
  vec3 c = mix(lit, dark, smoothstep(0.0, 0.75, e*0.9 + (0.55 - puff)*0.9));
  c += uSunCol * pow(s, 14.0) * (1.0 - e) * 0.8;
  c = mix(c, uHor, smoothstep(0.09, 0.0, d.y)*0.75);
  return vec4(c, k);
}
vec3 sky(vec3 d){
  vec3 c = skyBase(d);
  float s = dot(d, uSunDir);
  float ang = acos(clamp(s, -1.0, 1.0));
  vec3 disc = mix(vec3(1.35, 0.16, 0.16), vec3(2.0, 0.92, 0.22), smoothstep(-0.15, 0.13, d.y - uSunDir.y));
  float on = smoothstep(0.176, 0.170, ang);
  c = mix(c, disc, on);
  float hy = max(d.y, 0.0) + 0.12;
  vec2 cu = d.xz / hy;
  float ci = textureLod(uNoise, cu*vec2(0.035, 0.11) + uTime*0.0011, 0.0).r;
  float ci2 = textureLod(uNoise, cu*vec2(0.09, 0.2) - uTime*0.0008, 0.0).g;
  float cir = smoothstep(0.5, 0.86, ci*0.72 + ci2*0.34) * smoothstep(0.05, 0.3, d.y) * (1.0 - on*0.8);
  c = mix(c, mix(vec3(1.0, 0.42, 0.46), vec3(1.25, 0.46, 0.28), smoothstep(0.2, 1.0, s)), cir*0.4);
  float st = hash13(floor(d*190.0));
  c += vec3(1.0, 0.9, 1.0) * step(0.9982, st) * smoothstep(0.42, 0.85, d.y) * 0.9;
  vec4 b = bank(d, 2.0, 0.13, 0.02, 0.22, vec3(1.0, 0.44, 0.44), vec3(0.42, 0.19, 0.66)); c = mix(c, b.rgb, b.a*0.8);
  b = bank(d, 3.0, 0.57, 0.0, 0.11, vec3(1.15, 0.56, 0.42), vec3(0.50, 0.22, 0.68)); c = mix(c, b.rgb, b.a*0.92);
  return c;
}`;

export function physics(ctx: Ctx): World {
  const { noise, mats, u } = ctx, r = rng(11);
  const group = new THREE.Group();
  const ss = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  const height = (x: number, z: number): number => {
    const d = Math.hypot(x, z);
    const b = noise.at(4, x / 210 + 0.2, z / 210), b2 = noise.at(4, x / 62, z / 62 + 0.4), big = noise.at(0, x / 700 + 0.1, z / 700 + 0.3);
    const near = (b - 0.5) * 2.6 + (b2 - 0.55) * 4.2;
    const mid = ss(24, 90, d) * ((b - 0.35) * 20 + (b2 - 0.4) * 5);
    const far = ss(90, 330, d) * (Math.pow(big, 2.4) * 30 + noise.at(4, x / 560, z / 560 + 0.6) * 52);
    return near * (0.45 + 0.55 * ss(4, 20, d)) + mid + far - ss(420, 620, d) * 30;
  };
  const sea = new THREE.Mesh(terrain(height, 0xffd9d2), mats.get('cloud'));
  sea.frustumCulled = false;
  group.add(sea, makeSky(u, SKY));

  // The fan that turns like a planet.
  const fan = new THREE.Mesh(ceilingFan(), mats.get('solid', { fog: 0.2 }));
  fan.scale.setScalar(118);
  const tilt = new THREE.Group();
  tilt.position.set(-66, 92, -210);
  tilt.rotation.set(0.92, 0, -0.3);
  tilt.add(fan);
  group.add(tilt);

  const solid = mats.get('solid', { fog: 0.8 });
  const ring = (n: number, r0: number, r1: number, y0: number, y1: number, f: (i: number, a: number, d: number, y: number) => Partial<Inst>): Inst[] =>
    Array.from({ length: n }, (_, i) => {
      const a = r() * Math.PI * 2, d = r0 + (r1 - r0) * Math.sqrt(r()), y = y0 + (y1 - y0) * r();
      return { p: [Math.cos(a) * d, y, Math.sin(a) * d], ...f(i, a, d, y) };
    });
  const lean = (k: number): [number, number, number] => [(r() - 0.5) * k, r() * 6.28, (r() - 0.5) * k];

  const pTint = [0xffffff, 0xffffff, 0xff8a8a, 0x9a8cff, 0xffd0d8];
  group.add(instanced(pencil(), solid, ring(420, 7, 85, 2.2, 46, (i, _a, d) => ({
    r: lean(0.7), s: 0.7 + r() * 0.8 + d * 0.022, anim: [r() * 6, (r() - 0.5) * 0.5, 0.35, 0.006 + r() * 0.012], axis: [0.2, 1, 0.1], tint: pTint[i % 5],
  }))));

  const hero: Inst[] = [
    { p: [-5.2, 2.0, -11], r: [0.35, 0.7, -0.3], s: 1.5 }, { p: [4.8, 4.4, -15], r: [-0.4, -0.5, 0.35], s: 1.7 },
    { p: [-10.5, 6.5, -21], r: [0.6, 1.4, 0.5], s: 2 }, { p: [12, 9.5, -27], r: [0.3, 2.4, -0.6], s: 2.4 }, { p: [0.8, 10.5, -25], r: [0.9, 0.3, 0.2], s: 2 },
  ].map((h) => ({ ...h, anim: [r() * 6, 0.05, 0.5, 0], axis: [0.3, 1, 0.2] }) as Inst);
  group.add(instanced(bench(), solid, [...hero, ...ring(26, 16, 80, 4, 44, (_i, _a, d) => ({
    r: lean(1.6), s: 1.4 + d * 0.035, anim: [r() * 6, (r() - 0.5) * 0.22, 1.6, 0.007] as Inst['anim'], axis: [0.4, 1, 0.3] as Inst['axis'],
  }))]));
  group.add(instanced(chair(), solid, ring(30, 9, 70, 2.5, 38, (_i, _a, d) => ({
    r: lean(2.2), s: 1.2 + d * 0.03, anim: [r() * 6, (r() - 0.5) * 0.3, 1.2, 0.009], axis: [0.5, 1, 0.2],
  }))));
  group.add(instanced(tiffin(), solid, ring(14, 9, 45, 2.5, 22, () => ({ r: lean(1.6), s: 1.6 + r() * 1.6, anim: [r() * 6, 0.25, 0.7, 0.01], axis: [0.3, 1, 0] }))));
  group.add(instanced(clock(), solid, [
    { p: [46, 24, -52], r: [-0.1, -0.7, 0.2], s: 6, anim: [0.1, 0.03, 1.2, 0], axis: [0, 0, 1] },
    { p: [-34, 9, -38], r: [0.1, 0.8, -0.3], s: 3, anim: [2, 0.05, 0.9, 0], axis: [0, 0, 1] },
    { p: [36, 14, 34], r: [0, 3.9, 0.2], s: 4.5, anim: [3, 0.03, 1, 0], axis: [0, 0, 1] },
  ]));

  // Stepping stones, laid toward the door on every visit.
  const N = 20, cols = [0xe0312b, 0x21463a, 0x6a4bd8, 0xffb648, 0x1f7fd1, 0xf06a9a];
  const stoneAt = Array.from({ length: N }, () => new THREE.Vector4());
  const stones = instanced(textbook(), solid, Array.from({ length: N }, (_, i) => ({ p: [0, 0, 0], tint: cols[i % cols.length] }) as Inst));
  group.add(stones);

  group.add(mist(ctx, Array.from({ length: 46 }, (_, i) => {
    const a = (i / 46) * 6.283 + r() * 0.2, d = 18 + r() * 90;
    return { x: Math.cos(a) * d, z: Math.sin(a) * d, y: height(Math.cos(a) * d, Math.sin(a) * d) + 0.6, s: 9 + d * 0.18, h: 2.4 + d * 0.05 };
  }), 0xf58a96, 0.36));

  return {
    group, colliders: [],
    mood: {
      zen: 0x1c10a0, mid: 0x8a34c4, hor: 0xff5836, nad: 0x5a34b8, sun: 0xff6a20, sunDir: [0.27, 0.17, -1], sunK: [6, 0.24],
      key: 0xffa060, keyK: 2.1, keyDir: [0.5, 0.36, -0.7], ambUp: 0x6a4be8, ambDn: 0xf0607c, ambK: 0.46, rim: 0xffb27a,
      shade: [0.26, 2.6, 1.4, 0.2], fog: [0.0042, 0.96, 0, 0.16],
      dust: { col: 0xffd2a0, k: 1.5, size: 0.028, vel: [0.12, 0.16, 0.05] },
    },
    height: (x, z) => {
      let h = height(x, z);
      for (const s of stoneAt) if (Math.abs(x - s.x) < 0.9 && Math.abs(z - s.z) < 0.9) h = Math.max(h, s.y);
      return h;
    },
    enter(rand, door) {
      const L = Math.hypot(door.x, door.z), nx = -door.z / L, nz = door.x / L, bend = (rand() - 0.5) * 5;
      const used = Math.min(N, Math.round(L / 1.75));
      for (let i = 0; i < N; i++) {
        if (i >= used) { setInst(stones, i, { p: [0, -50, 0], s: 0.001 }); stoneAt[i].set(0, -50, 0, 0); continue; }
        const t = 0.12 + 0.8 * (i / (used - 1)), c = Math.sin(t * Math.PI) * bend + (rand() - 0.5) * 0.5;
        const x = door.x * t + nx * c, z = door.z * t + nz * c, s = 1.0 + rand() * 0.3, y = height(x, z) + 0.1 + rand() * 0.12;
        setInst(stones, i, { p: [x, y, z], r: [(rand() - 0.5) * 0.12, rand() * 6.28, (rand() - 0.5) * 0.12], s });
        stoneAt[i].set(x, y + 0.24 * s, z, s);
      }
      stones.instanceMatrix.needsUpdate = true;
    },
    update(_dt, time) { fan.rotation.y = -time * 0.16; },
  };
}
