import * as THREE from 'three';
import type { CreateDream, DreamInput, DreamView, LectureId } from '../contracts';
import { makeDoor } from './door';
import { makeNoise, rng } from './noise';
import { glowMaterial, makeMaterials, makeUniforms } from './shaders';
import type { Ctx, Mood, World } from './world';
import { astronomy } from './worlds/astronomy';
import { biology } from './worlds/biology';
import { history } from './worlds/history';
import { physics } from './worlds/physics';

export { dreamLine } from './lines';

const BUILDERS: Record<LectureId, (c: Ctx) => World> = { physics, history, biology, astronomy };
const ORDER: LectureId[] = ['physics', 'history', 'biology', 'astronomy'];
const EYE = 1.62, SPEED = 3.4, LIMIT = 45;
const clamp = THREE.MathUtils.clamp, damp = THREE.MathUtils.damp;
const wrapPi = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export const createDream: CreateDream = (renderer): DreamView => {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(66, 16 / 9, 0.05, 900);
  camera.rotation.order = 'YXZ';
  const noise = makeNoise(), u = makeUniforms(noise.texture), mats = makeMaterials(u);
  const door = makeDoor(u, mats);
  scene.add(door.group);

  // Drifting motes that wrap around the player.
  const dustU = { uCol: { value: new THREE.Color() }, uSize: { value: 0.02 }, uVel: { value: new THREE.Vector3() } };
  const dustG = new THREE.BufferGeometry(), dr = rng(2), dp = new Float32Array(700 * 3);
  for (let i = 0; i < dp.length; i++) dp[i] = dr() * 24;
  dustG.setAttribute('position', new THREE.BufferAttribute(dp, 3));
  const dust = new THREE.Points(dustG, glowMaterial(u,
    `uniform float uTime, uSize; uniform vec3 uVel; varying float vA;
     void main(){ vec3 p = position + uVel*uTime; p.x += sin(uTime*0.5 + position.y*3.0)*0.35; p.y += sin(uTime*0.4 + position.x*2.0)*0.25;
       p = mod(p - cameraPosition, 24.0) - 12.0; vec4 v = viewMatrix*vec4(p + cameraPosition, 1.0); float d = length(p);
       vA = smoothstep(12.0, 7.0, d)*smoothstep(0.5, 2.2, d)*(0.45 + 0.55*sin(uTime*1.3 + position.z*9.0));
       gl_Position = projectionMatrix*v; gl_PointSize = clamp(uSize*(0.6 + fract(position.x*7.3))*1100.0*projectionMatrix[1][1]/-v.z*0.6, 1.0, 14.0); }`,
    `uniform vec3 uCol; varying float vA; void main(){ float r = length(gl_PointCoord*2.0 - 1.0); gl_FragColor = vec4(uCol*max(vA, 0.0)*smoothstep(1.0, 0.0, r), 1.0); }`, dustU));
  dust.frustumCulled = false; dust.renderOrder = 80;
  scene.add(dust);

  const worlds = {} as Record<LectureId, World>;
  let built = false, disposed = false;
  let current: LectureId = 'physics', depth = 0, seed = 1;
  const pos = new THREE.Vector3(), vel = new THREE.Vector3(), doorPos = new THREE.Vector3(6, 0, -14);
  let yaw = 0, pitch = 0, yawV = 0, pitchV = 0, feet = 0, bob = 0, drift = 0, roll = 0, open = 0, clock = 0, tEnter = 0;
  let extraYaw = 0;

  const applyMood = (m: Mood, w: World) => {
    u.uZen.value.set(m.zen); u.uMid.value.set(m.mid); u.uHor.value.set(m.hor); u.uNad.value.set(m.nad); u.uSunCol.value.set(m.sun);
    u.uSunDir.value.set(...m.sunDir).normalize(); u.uSunK.value.set(...m.sunK);
    u.uKeyDir.value.set(...(m.keyDir ?? m.sunDir)).normalize(); u.uKeyCol.value.set(m.key).multiplyScalar(m.keyK);
    u.uAmbUp.value.set(m.ambUp).multiplyScalar(m.ambK); u.uAmbDn.value.set(m.ambDn).multiplyScalar(m.ambK); u.uRimCol.value.set(m.rim);
    u.uShade.value.set(...m.shade); u.uFog.value.set(...m.fog);
    dustU.uCol.value.set(m.dust.col).multiplyScalar(m.dust.k); dustU.uSize.value = m.dust.size; dustU.uVel.value.set(...m.dust.vel);
    u.uShadowOn.value = w.shadow?.map ? 1 : 0;
    if (w.shadow?.map) { u.uShadowMap.value = w.shadow.map; u.uShadowMat.value.copy(w.shadow.matrix!); }
  };

  /** The sun never moves, so shadows are drawn once into a 1024 map and only sampled after that. */
  const bakeShadow = (w: World): THREE.WebGLRenderTarget | null => {
    if (!w.shadow) return null;
    const { half, skip } = w.shadow;
    const rt = new THREE.WebGLRenderTarget(1024, 1024, { depthTexture: new THREE.DepthTexture(1024, 1024, THREE.FloatType) });
    rt.depthTexture!.minFilter = rt.depthTexture!.magFilter = THREE.NearestFilter;
    const cam = new THREE.OrthographicCamera(-half, half, half, -half, 1, 320);
    const dir = new THREE.Vector3(...(w.mood.keyDir ?? w.mood.sunDir)).normalize();
    const c = new THREE.Vector3(0, 0, -16);
    cam.position.copy(c).addScaledVector(dir, 160); cam.lookAt(c); cam.updateMatrixWorld();
    const s = new THREE.Scene(), old = skip.map((o) => o.visible);
    s.overrideMaterial = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    skip.forEach((o) => { o.visible = false; });
    const parent = w.group.parent, vis = w.group.visible;
    w.group.visible = true; s.add(w.group);
    renderer.setRenderTarget(rt); renderer.clear(); renderer.render(s, cam);
    if (parent) parent.add(w.group); else s.remove(w.group);
    w.group.visible = vis;
    skip.forEach((o, i) => { o.visible = old[i]; });
    s.overrideMaterial.dispose();
    w.shadow.map = rt.depthTexture!;
    w.shadow.matrix = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    return rt;
  };
  const targets: THREE.WebGLRenderTarget[] = [];

  const show = () => {
    const w = worlds[current];
    for (const id of ORDER) if (worlds[id]) worlds[id].group.visible = id === current;
    applyMood(w.mood, w);
    door.setMirror(current === 'astronomy');
    u.uWater.value = current === 'astronomy' ? 1 : 0;
  };

  const place = () => {
    const w = worlds[current], r = rng(seed * 13.7 + ORDER.indexOf(current) * 101 + 5);
    const dist = 14 + 20 * clamp(depth, 0, 1);
    pos.set((r() - 0.5) * 2, 0, 1 + r() * 1.5);
    // Off to one side, clear of anything big, and with a clear straight walk where possible.
    let best = -Infinity;
    const side = r() > 0.5 ? 1 : -1;
    for (let i = 0; i < 40; i++) {
      const s = i % 4 === 3 ? -side : side, a = s * ((current === 'history' ? 0.24 + r() * 0.52 : 0.4 + r() * 0.4));
      const x = pos.x + Math.sin(a) * dist, z = pos.z - Math.cos(a) * dist;
      let clear = 6;
      for (const c of w.colliders) {
        clear = Math.min(clear, Math.hypot(c.x - x, c.z - z) - c.r - 1.2);
        const t = clamp(((c.x - pos.x) * (x - pos.x) + (c.z - pos.z) * (z - pos.z)) / (dist * dist), 0, 1);
        clear = Math.min(clear, Math.hypot(pos.x + (x - pos.x) * t - c.x, pos.z + (z - pos.z) * t - c.z) - c.r - 0.2);
      }
      if (clear > best) { best = clear; doorPos.set(x, 0, z); }
    }
    doorPos.y = w.height(doorPos.x, doorPos.z) + (current === 'astronomy' ? 0 : 0.06);
    w.enter?.(r, doorPos);
    door.group.position.copy(doorPos);
    const face = Math.atan2(pos.x - doorPos.x, pos.z - doorPos.z) + (r() - 0.5) * 0.7;
    door.group.rotation.y = face;
    u.uDoor.value.copy(doorPos); u.uDoorFwd.value.set(Math.sin(face), 0, Math.cos(face));
    vel.set(0, 0, 0); yaw = 0; pitch = 0.05; yawV = pitchV = 0; drift = 0; roll = 0; open = 0; tEnter = clock; extraYaw = 0;
    feet = w.height(pos.x, pos.z);
    u.uCurl.value = current === 'astronomy' ? 0 : 0.0007 * depth;
    w.update?.(0, clock, depth);
    pose(0);
  };

  const pose = (t: number) => {
    const w = 1 + depth * 0.8;
    camera.position.set(pos.x, feet + EYE + Math.sin(bob) * 0.045 + Math.sin(t * 0.7) * 0.05, pos.z);
    camera.rotation.set(pitch + Math.sin(t * 0.43) * 0.01 * w, yaw + extraYaw + Math.sin(t * 0.31) * 0.014 * w, roll + Math.sin(t * 0.37) * 0.012 * w);
    camera.updateMatrixWorld();
  };

  const build = async () => {
    const ctx: Ctx = { u, mats, noise };
    const breathe = () => new Promise<void>((r) => setTimeout(r, 0));
    const warm = new THREE.WebGLRenderTarget(32, 32, { type: THREE.HalfFloatType });
    const first = current;
    for (const id of [first, ...ORDER.filter((o) => o !== first)]) {
      await breathe();
      if (disposed) return;
      const w = worlds[id] = BUILDERS[id](ctx);
      w.group.visible = false;
      scene.add(w.group);
      // Draw it once, tiny and off screen: uploads buffers and compiles programs before anyone looks.
      const prev = renderer.getRenderTarget(), auto = renderer.autoClear, keep = current;
      renderer.autoClear = true;
      const rt = bakeShadow(w);
      if (rt) targets.push(rt);
      current = id; show();
      renderer.setRenderTarget(warm); renderer.render(scene, camera);
      renderer.setRenderTarget(prev); renderer.autoClear = auto;
      current = keep; 
      if (worlds[current]) { show(); if (id === current) place(); }
    }
    warm.dispose();
    built = true;
    show(); place();
  };
  const ready = build().catch((e) => { console.error('dream: build failed', e); });

  const tilt = (t: number) => {
    // A slow lean every 17 s, held for a moment, then let go.
    const k = (t % 17) / 17, s = Math.sin(clamp((k - 0.45) / 0.45, 0, 1) * Math.PI);
    return s * s * (Math.floor(t / 17) % 2 ? -1 : 1) * (0.13 + 0.14 * depth);
  };

  const update = (dt: number, time: number, input: DreamInput | null): void => {
    dt = Math.min(dt, 0.1); clock = time;
    u.uTime.value = time;
    const w = worlds[current];
    if (!w) return;
    const t = time - tEnter;
    if (input) {
      yawV = input.yaw; pitchV = input.pitch;
      yaw += yawV; pitch = clamp(pitch + pitchV, -1.2, 1.25);
      extraYaw = damp(extraYaw, 0, 3, dt);
      const len = Math.max(1, Math.hypot(input.x, input.y)), s = Math.sin(yaw), c = Math.cos(yaw);
      const mx = input.x / len, my = input.y / len;
      const tx = (mx * c - my * s) * SPEED, tz = (-mx * s - my * c) * SPEED;
      const k = mx || my ? 3.6 : 2.2;
      vel.x = damp(vel.x, tx, k, dt); vel.z = damp(vel.z, tz, k, dt);
    } else {
      // Drift: enough parallax to feel afloat, never far enough to lose the composition.
      drift += dt;
      const v = 0.55 * Math.exp(-drift / 11), s = Math.sin(yaw), c = Math.cos(yaw);
      vel.x = damp(vel.x, -s * v, 1.2, dt); vel.z = damp(vel.z, -c * v, 1.2, dt);
      extraYaw = damp(extraYaw, Math.sin(t * 0.13) * 0.12, 0.8, dt);
      pitch = damp(pitch, 0.07, 0.4, dt);
    }
    // Beyond the edge the dream leans on you, then turns you round.
    const far = Math.hypot(pos.x, pos.z);
    if (far > LIMIT - 3) {
      const k = Math.min(1.6, (far - LIMIT + 3) / 4), nx = pos.x / far, nz = pos.z / far, out = vel.x * nx + vel.z * nz;
      if (out > 0) { vel.x -= nx * out * Math.min(1, k); vel.z -= nz * out * Math.min(1, k); }
      vel.x -= nx * k * dt * 2; vel.z -= nz * k * dt * 2;
      yaw += wrapPi(Math.atan2(pos.x, pos.z) - yaw) * Math.min(1, dt * 0.5 * k);
    }
    pos.x += vel.x * dt; pos.z += vel.z * dt;
    for (const c of w.colliders) {
      const dx = pos.x - c.x, dz = pos.z - c.z, d = Math.hypot(dx, dz), R = c.r + 0.35;
      if (d < R) { const k = (R - d) * Math.min(1, dt * 12) / (d || 1); pos.x += dx * k; pos.z += dz * k; }
    }
    feet = damp(feet, w.height(pos.x, pos.z), 5, dt);
    const sp = Math.hypot(vel.x, vel.z);
    bob += dt * (1 + sp * 1.7);
    const strafe = -(vel.x * Math.cos(yaw) - vel.z * Math.sin(yaw)) * 0.008;
    roll = damp(roll, (current === 'physics' ? tilt(t) : 0) + strafe, 2.5, dt);

    const dd = doorDistance();
    open = damp(open, clamp((7.5 - dd) / 5.5, 0, 1), 3, dt);
    door.set(open, time);
    w.update?.(dt, time, depth);
    pose(time);
  };
  const doorDistance = () => Math.hypot(doorPos.x - pos.x, doorPos.z - pos.z);

  return {
    scene, camera, ready,
    enter(theme, d, s) {
      current = theme; depth = clamp(d, 0, 1); seed = s;
      if (worlds[theme]) { show(); place(); }
    },
    update,
    doorDistance,
    // Positive: the door is to the right.
    doorBearing: () => wrapPi(Math.atan2(doorPos.x - pos.x, -(doorPos.z - pos.z)) + yaw + extraYaw),
    reachedDoor: () => built && doorDistance() < 1.3,
    dispose() {
      disposed = true;
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        const mt = m.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mt)) mt.forEach((x) => x.dispose()); else mt?.dispose();
      });
      targets.forEach((t) => { t.depthTexture?.dispose(); t.dispose(); });
      mats.dispose(); noise.texture.dispose();
    },
  };
};
