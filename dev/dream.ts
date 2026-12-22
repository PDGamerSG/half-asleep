// Private test page. 1-4 pick a theme, WASD and mouse to move, R reseeds, N toggles the drift camera.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { LectureId } from '../src/contracts';
import { createDream } from '../src/dream';

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.info.autoReset = false;
document.body.appendChild(renderer.domElement);
const t0 = performance.now();
const dream = createDream(renderer);
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType, samples: 4 }));
composer.addPass(new RenderPass(dream.scene, dream.camera));
composer.addPass(new UnrealBloomPass(new THREE.Vector2(960, 540), 0.32, 0.6, 0.95));
composer.addPass(new OutputPass());
const size = (w: number, h: number) => { renderer.setSize(w, h); composer.setSize(w, h); dream.camera.aspect = w / h; dream.camera.updateProjectionMatrix(); };
const q = new URLSearchParams(location.search), ids: LectureId[] = ['physics', 'history', 'biology', 'astronomy'];
size(innerWidth, innerHeight);
let auto = !q.has('still'), theme = (q.get('theme') ?? 'physics') as LectureId, seed = 1, drift = false, time = 0;
const keys = new Set<string>(); let yaw = 0, pitch = 0;
addEventListener('keydown', (e) => {
  keys.add(e.code); const n = '1234'.indexOf(e.key);
  if (n >= 0) theme = ids[n]; if (e.code === 'KeyR') seed++; if (e.code === 'KeyN') drift = !drift;
  if (n >= 0 || e.code === 'KeyR') dream.enter(theme, 0.3, seed);
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('mousedown', () => renderer.domElement.requestPointerLock());
addEventListener('mousemove', (e) => { if (document.pointerLockElement) { yaw -= e.movementX * 0.0022; pitch -= e.movementY * 0.0022; } });
const draw = () => { renderer.info.reset(); composer.render(); };
let last = performance.now(), fps = 60;
const loop = (now: number) => {
  requestAnimationFrame(loop);
  if (!auto) return;
  const dt = (now - last) / 1000; last = now; time += Math.min(dt, 0.1); fps += (1 / Math.max(dt, 1e-3) - fps) * 0.05;
  const has = (k: string) => (keys.has(k) ? 1 : 0);
  dream.update(dt, time, drift ? null : { x: has('KeyD') - has('KeyA'), y: has('KeyW') - has('KeyS'), yaw, pitch });
  yaw = pitch = 0; draw();
  document.getElementById('h')!.textContent = `${theme} ${fps.toFixed(0)}fps door ${dream.doorDistance().toFixed(1)}m ${(dream.doorBearing() * 57.3).toFixed(0)}deg calls ${renderer.info.render.calls} tris ${(renderer.info.render.triangles / 1000).toFixed(0)}k`;
};
dream.enter(theme, 0.3, seed);
const api = {
  ready: false, buildMs: 0, dream, renderer, THREE,
  shot(o: { theme: LectureId; depth?: number; seed?: number; secs?: number; yaw?: number; pitch?: number; walk?: number; toDoor?: number; w?: number; h?: number; drift?: boolean }) {
    auto = false; size(o.w ?? 1600, o.h ?? 900); time = 0;
    dream.update(0, 0, null); dream.enter(o.theme, o.depth ?? 0, o.seed ?? 1);
    const step = (i: { x: number; y: number; yaw: number; pitch: number } | null) => { time += 1 / 60; dream.update(1 / 60, time, i); };
    for (let i = 0; i < (o.secs ?? 2) * 60; i++) step(o.drift ? null : { x: 0, y: 0, yaw: 0, pitch: 0 });
    if (o.toDoor !== undefined) for (let i = 0; i < 1800 && dream.doorDistance() > o.toDoor; i++) step({ x: 0, y: 1, yaw: -dream.doorBearing() * 0.1, pitch: 0 });
    if (o.toDoor !== undefined) for (let i = 0; i < 60; i++) step({ x: 0, y: 0, yaw: -dream.doorBearing() * 0.1, pitch: 0 });
    for (let i = 0; i < (o.walk ?? 0) * 60; i++) step({ x: 0, y: 1, yaw: 0, pitch: 0 });
    if (o.yaw || o.pitch) step({ x: 0, y: 0, yaw: o.yaw ?? 0, pitch: o.pitch ?? 0 });
    draw();
    return { url: renderer.domElement.toDataURL('image/jpeg', 0.92), calls: renderer.info.render.calls, tris: renderer.info.render.triangles, door: dream.doorDistance(), bearing: dream.doorBearing(), reached: dream.reachedDoor() };
  },
  /** Real GPU time: render n frames and wait for the last one to finish. */
  bench(id: LectureId, n = 60) {
    auto = false; size(1920, 1080); dream.enter(id, 0.3, 1);
    const rt = new THREE.WebGLRenderTarget(1920, 1080, { type: THREE.HalfFloatType }), px = new Uint16Array(4), gl = renderer.getContext();
    const run = (k: number) => { const a = performance.now(); for (let i = 0; i < k; i++) { time += 1 / 60; dream.update(1 / 60, time, null); renderer.setRenderTarget(rt); renderer.render(dream.scene, dream.camera); } renderer.readRenderTargetPixels(rt, 0, 0, 1, 1, px); gl.finish(); return performance.now() - a; };
    run(5); const ms = run(n) / n; renderer.setRenderTarget(null); rt.dispose(); return ms;
  },
};
(window as unknown as { api: typeof api }).api = api;
void dream.ready.then(() => { api.ready = true; api.buildMs = performance.now() - t0; });
requestAnimationFrame(loop);
