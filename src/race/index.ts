import * as THREE from 'three';
import type { AudioEngine } from '../contracts';
import { createProfessor, createStudent } from '../characters';
import { ContactShadows } from '../core/contact';
import { mulberry } from '../core/sim';
import { corridor } from './corridor';
import { RaceHud } from './hud';
import { Legs } from './legs';
import { chaiCup, LOW, prop, type PropKind } from './props';
import { layout, RaceSim, LANES, LENGTH, TUNE, type RaceResult } from './rules';

export type { RaceResult } from './rules';
type Act = 'left' | 'right' | 'hop';
const HIP = 0.8;
const damp = (a: number, b: number, rate: number, dt: number) => a + (b - a) * (1 - Math.exp(-rate * dt));

/** Washroom to classroom on one leg each. The other leg is still asleep. Four late students, two places. */
export class Race {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(64, 1, 0.1, 160);
  readonly ready: Promise<unknown>;
  readonly hud: RaceHud;
  private riders; private prof = createProfessor(); private shadows = new ContactShadows(4);
  private things = new THREE.Group(); private cups: THREE.Group[] = []; private props: THREE.Group[] = [];
  private sim: RaceSim | null = null; private done: ((r: RaceResult) => void) | null = null;
  private count = 0; private shake = 0; private dust: THREE.Points; private sparks: { p: THREE.Vector3; v: THREE.Vector3; life: number }[] = [];
  private mine = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.26, 4).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: '#2f6bff' }));
  private after = 0; private fell = 0;

  constructor(ui: HTMLElement, private audio: AudioEngine) {
    corridor(this.scene, LENGTH);
    this.hud = new RaceHud(ui, (k, on) => this.press(k, on));
    this.riders = [4, 1, 3, 5].map((variant, i) => {
      const root = new THREE.Group(), lean = new THREE.Group(), body = createStudent(variant, true), legs = new Legs(new THREE.MeshStandardMaterial({ color: ['#2f6bff', '#c2392c', '#e0a12e', '#6a4bd8'][i], roughness: 0.6 }));
      lean.add(body.group, legs.group); body.group.rotation.y = legs.group.rotation.y = Math.PI; root.add(lean); this.scene.add(root);
      return { root, lean, body, legs, hip: HIP, squash: 0, pitch: 0, roll: 0 };
    });
    this.riders[0]!.root.add(this.mine);
    this.prof.group.position.set(2.05, 0, -LENGTH - 2.2); this.scene.add(this.prof.group, this.things, this.shadows.mesh);
    this.ready = Promise.all([this.prof.ready, ...this.riders.map((r) => r.body.ready)]);
    this.dust = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(90 * 3), 3)), new THREE.PointsMaterial({ color: '#fff0c8', size: 0.13, transparent: true, opacity: 0.75, depthWrite: false }));
    this.dust.frustumCulled = false; this.scene.add(this.dust);
    const KEYS: Record<string, Act> = { ArrowLeft: 'left', KeyA: 'left', KeyQ: 'left', ArrowRight: 'right', KeyD: 'right', KeyP: 'right', ArrowUp: 'hop', KeyW: 'hop', Space: 'hop' };
    addEventListener('keydown', (e) => { const k = KEYS[e.code]; if (!this.sim || !k || e.metaKey || e.ctrlKey) return; e.preventDefault(); if (!e.repeat) this.press(k, true); });
    addEventListener('keyup', (e) => { const k = KEYS[e.code]; if (k) this.press(k, false); });
    addEventListener('blur', () => { for (const k of ['left', 'right', 'hop'] as const) this.press(k, false); });
  }

  get running() { return !!this.sim; }
  private down = { left: false, right: false, hop: false };
  private press(k: Act, on: boolean) {
    if (this.down[k] === on) return;
    this.down[k] = on; const s = this.sim; if (!s) return;
    s.steer(+this.down.right - +this.down.left);
    if (k === 'hop') { if (on && this.count <= 0) s.press(); else if (!on) s.release(); }
  }

  start(seed: number, hard: number): Promise<RaceResult> {
    const course = layout(mulberry(seed));
    this.things.clear();
    this.props = course.props.map((o) => { const g = prop(o.kind as PropKind); g.position.set(LANES[o.lane]!, 0, -o.at); g.rotation.y = LOW[o.kind as PropKind] ? ((o.at * 1.7) % 0.6) - 0.3 : 0; this.things.add(g); return g; });
    this.cups = course.cups.map((o) => { const g = chaiCup(); g.position.set(LANES[o.lane]!, 0.62, -o.at); this.things.add(g); return g; });
    this.sim = new RaceSim(course, mulberry(seed + 7), hard); this.count = 4.2; this.after = 0; this.sparks = [];
    this.riders.forEach((r) => { r.hip = HIP; r.pitch = r.roll = r.squash = 0; }); this.down = { left: false, right: false, hop: false };
    this.camera.position.set(1.6, 1.7, 5.2); this.camera.fov = 64;
    this.prof.setState('staring'); this.hud.show(true); this.audio.ambience('race');
    return new Promise((res) => { this.done = res; });
  }

  private burst(at: THREE.Vector3, n: number) { for (let i = 0; i < n; i++) { this.sparks.push({ p: at.clone(), v: new THREE.Vector3((Math.random() - 0.5) * 5, Math.random() * 4, (Math.random() - 0.5) * 5), life: 0.6 }); } if (this.sparks.length > 90) this.sparks.splice(0, this.sparks.length - 90); }

  update(dt: number, time: number) {
    const s = this.sim; if (!s) return;
    const me = s.racers[0]!;
    if (this.count > 0) {
      const before = Math.ceil(this.count - 0.2); this.count -= dt; const now = Math.ceil(this.count - 0.2);
      if (now !== before) this.audio.play(now > 0 ? 'chalk' : 'bell', now > 0 ? 1.2 : 0.7);
      this.hud.count(this.count <= 0.2 ? 'HOP' : now > 3 ? '' : String(now));
    } else {
      this.hud.count(s.time < 0.7 ? 'HOP' : '');
      // A key that was already down at the start, or on the floor, still counts.
      if (this.down.hop && !me.held && me.down <= 0 && me.awake <= 0 && me.y <= 0 && me.ground > 0.04) s.press();
      s.step(dt);
      for (const e of s.events.splice(0)) {
        const p = this.riders[e.who]!.root.position;
        if (e.type === 'chai') { this.cups[e.index]!.visible = false; if (e.who === 0) { this.audio.play('correct'); this.hud.say('LEG AWAKE!', 'good'); this.burst(p.clone().setY(0.7), 14); } }
        if (e.type === 'hop' && e.who === 0) { this.audio.play('elbow', 0.3 + e.index * 0.04); if (e.index === TUNE.chainMax) this.hud.say('RHYTHM!', 'good'); }
        if (e.type === 'land') { this.riders[e.who]!.squash = 1; if (e.who === 0) this.burst(p.clone().setY(0.06), 2); }
        if (e.type === 'trip' || e.type === 'topple') { this.burst(p.clone().setY(0.3), 12); if (e.who === 0) { this.shake = 1; this.audio.play('headBang'); this.audio.play('laugh', 0.35); this.hud.say(e.type === 'trip' ? CRASH[s.course.props[e.index]!.kind]! : FELL[this.fell++ % FELL.length]!, 'bad'); } }
        if (e.type === 'bump' && (e.who === 0 || e.index === 0)) { this.audio.play('elbow', 0.8); this.shake = Math.max(this.shake, 0.35); this.hud.say('Excuse me.', 'bad'); }
      }
      if (me.finished && !this.after) { this.after = 1.5; this.audio.play('bell'); const pl = s.place(); this.prof.setState(pl <= 2 ? 'lecturing' : 'angry'); this.hud.say(pl <= 2 ? 'IN!' : 'TOO LATE', pl <= 2 ? 'good' : 'bad'); }
      if (this.after) { this.after -= dt; if (this.after <= 0) { const r = s.result(); this.sim = null; this.hud.show(false); this.done?.(r); this.done = null; return; } }
    }
    this.riders.forEach((r, i) => {
      const c = s.racers[i]!, floor = c.down > 0, up = floor && c.down < 0.3, awake = c.awake > 0 || c.finished > 0;
      r.squash = damp(r.squash, 0, 9, dt);
      const strain = Math.max(0, c.bend * TUNE.charge - 0.6), bend = Math.min(1, c.bend) * 0.24 + r.squash * 0.1;
      r.hip = damp(r.hip, floor && !up ? 0.62 : HIP - bend, 26, dt);
      r.pitch = damp(r.pitch, floor && !up ? (c.face ? -1.45 : -0.25) : c.y > 0 ? -0.2 : awake ? -0.16 : -0.05 - bend * 0.7, floor ? 11 : 9, dt);
      r.roll = floor && !up ? damp(r.roll, c.face ? 0.12 : Math.sign(c.lean || 1) * 1.5, 10, dt) : damp(r.roll, c.lean, up ? 9 : 30, dt);
      r.root.position.set(c.x, c.y + (floor && !up ? 0.12 : 0), -c.z);
      r.lean.rotation.set(r.pitch, 0, -r.roll + Math.sin(time * 50) * strain * 0.05);
      r.body.group.position.y = r.hip - 0.5; r.body.flail = floor ? 1 : Math.min(1, Math.abs(c.lean) * 1.8);
      r.legs.update(dt, time + i, { hip: r.hip, air: Math.min(1, c.y * 2.2), vy: c.vy, awake, speed: awake ? c.v : 0, flail: floor ? 1 : 0 });
      r.body.setMood('awake'); r.body.update(dt, time);
      this.shadows.set(i, c.x + (floor ? Math.sin(r.roll) * 0.5 : 0), 0.004, -c.z, 0.62 - c.y * 0.2 + (floor ? 0.4 : 0), 0.62 - c.y * 0.2 + (floor ? 0.4 : 0));
    });
    this.mine.position.set(0, 1.98 + Math.sin(time * 5) * 0.05, 0); this.mine.rotation.y = time * 2;
    this.cups.forEach((g, i) => { g.rotation.y = time * 2.4 + i; g.position.y = 0.66 + Math.sin(time * 3 + i) * 0.07; });
    if (me.awake > 0 && Math.random() < 0.7) this.sparks.push({ p: new THREE.Vector3(me.x + (Math.random() - 0.5) * 0.5, 0.15, -me.z + 0.4), v: new THREE.Vector3((Math.random() - 0.5) * 1.5, 1 + Math.random(), 2), life: 0.5 });
    const pos = this.dust.geometry.getAttribute('position') as THREE.BufferAttribute;
    this.sparks = this.sparks.filter((q) => (q.life -= dt) > 0);
    for (let i = 0; i < 90; i++) { const q = this.sparks[i]; if (q) { q.v.y -= 9 * dt; q.p.addScaledVector(q.v, dt); pos.setXYZ(i, q.p.x, Math.max(0.05, q.p.y), q.p.z); } else pos.setXYZ(i, 0, -9, 0); } pos.needsUpdate = true;
    this.prof.lookAt(this.camera.position, 1); this.prof.speak(this.audio.voiceLevel()); this.prof.update(dt, time);
    // Low chase camera that drops back when you speed up.
    this.shake = damp(this.shake, 0, 5, dt);
    const cam = this.camera, back = 3.7 + me.v * 0.05, end = me.finished ? Math.min(me.z, LENGTH + 2) : me.z;
    cam.position.x = damp(cam.position.x, me.x * 0.72 + 0.55, 6, dt); cam.position.y = damp(cam.position.y, 1.95 + me.y * 0.3, 6, dt); cam.position.z = damp(cam.position.z, -end + back, this.count > 0 ? 2.5 : 16, dt);
    cam.position.x += Math.sin(time * 57) * 0.05 * this.shake; cam.position.y += Math.sin(time * 43) * 0.06 * this.shake;
    cam.lookAt(me.x * 0.82, 1.02, -end - 6); cam.rotation.z += Math.sin(time * 39) * 0.02 * this.shake;
    const aspect = innerWidth / innerHeight, fov = (aspect < 1 ? 78 : 62) + (me.awake > 0 ? 13 : 0); cam.aspect = aspect; cam.fov = damp(cam.fov, fov, 5, dt); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    this.hud.keys(me.down > 0 ? 0 : me.lean, Math.min(1, me.bend), me.down > 0, me.awake > 0);
    this.hud.update(s.place(), s.racers.map((r) => Math.min(1, r.z / LENGTH)), s.time);
  }
}
const CRASH: Record<string, string> = { wet: 'The sign did say.', bucket: 'Mop. Meet face.', books: 'Finally, some books.', dog: 'Sorry, sir.', bin: 'You belong here.', trolley: 'Not the chai!' };
const FELL = ['Timber.', 'Wrong leg.', 'The floor is awake.', 'Gravity: noted.'];
