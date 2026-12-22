import * as THREE from 'three';
import type { AudioEngine } from '../contracts';
import { createProfessor, createStudent } from '../characters';
import { ContactShadows } from '../core/contact';
import { mulberry } from '../core/sim';
import { corridor } from './corridor';
import { RaceHud } from './hud';
import { chaiCup, chair, LOW, prop, type PropKind } from './props';
import { layout, RaceSim, LANES, LENGTH, type RaceResult } from './rules';

export type { RaceResult } from './rules';
const damp = (a: number, b: number, rate: number, dt: number) => a + (b - a) * (1 - Math.exp(-rate * dt));

/** Washroom to classroom on office chairs. Four late students, two places. */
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
  private after = 0;

  constructor(ui: HTMLElement, private audio: AudioEngine) {
    corridor(this.scene, LENGTH);
    this.hud = new RaceHud(ui, (k) => this.press(k));
    this.riders = [4, 1, 3, 5].map((variant, i) => {
      const root = new THREE.Group(), lean = new THREE.Group(), body = createStudent(variant), seat = chair(['#2f6bff', '#c2392c', '#e0a12e', '#6a4bd8'][i]!);
      body.group.position.y = -0.03; lean.add(seat.group, body.group); lean.rotation.y = Math.PI; root.add(lean); this.scene.add(root);
      return { root, lean, body, wheels: seat.wheels, roll: 0, x: 0 };
    });
    this.riders[0]!.root.add(this.mine);
    this.prof.group.position.set(2.05, 0, -LENGTH - 2.2); this.scene.add(this.prof.group, this.things, this.shadows.mesh);
    this.ready = Promise.all([this.prof.ready, ...this.riders.map((r) => r.body.ready)]);
    this.dust = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(90 * 3), 3)), new THREE.PointsMaterial({ color: '#fff0c8', size: 0.13, transparent: true, opacity: 0.75, depthWrite: false }));
    this.dust.frustumCulled = false; this.scene.add(this.dust);
    addEventListener('keydown', (e) => {
      if (!this.sim || e.metaKey || e.ctrlKey) return;
      const k = ({ ArrowLeft: 'left', KeyA: 'left', KeyQ: 'left', ArrowRight: 'right', KeyD: 'right', KeyP: 'right', ArrowUp: 'hop', KeyW: 'hop', Space: 'hop' } as const)[e.code as 'Space'];
      if (k) { e.preventDefault(); if (!e.repeat) this.press(k); }
    });
  }

  get running() { return !!this.sim; }
  private press(k: 'left' | 'right' | 'hop') {
    const s = this.sim; if (!s || this.count > 0) return;
    if (k === 'hop') { if (s.hop()) this.audio.play('elbow', 0.5); } else s.steer(k === 'left' ? -1 : 1);
  }

  start(seed: number, hard: number): Promise<RaceResult> {
    const course = layout(mulberry(seed));
    this.things.clear();
    this.props = course.props.map((o) => { const g = prop(o.kind as PropKind); g.position.set(LANES[o.lane]!, 0, -o.at); g.rotation.y = LOW[o.kind as PropKind] ? ((o.at * 1.7) % 0.6) - 0.3 : 0; this.things.add(g); return g; });
    this.cups = course.cups.map((o) => { const g = chaiCup(); g.position.set(LANES[o.lane]!, 0.62, -o.at); this.things.add(g); return g; });
    this.sim = new RaceSim(course, mulberry(seed + 7), hard); this.count = 3.2; this.after = 0; this.sparks = [];
    this.riders.forEach((r, i) => { r.x = this.sim!.racers[i]!.x; r.root.visible = true; });
    this.camera.position.set(0.4, 2.2, 6.5); this.camera.fov = 64;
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
      this.hud.count(this.count <= 0.2 ? 'RUN' : String(Math.min(3, now)));
    } else {
      this.hud.count(s.time < 0.7 ? 'RUN' : '');
      s.step(dt);
      for (const e of s.events.splice(0)) {
        const p = this.riders[e.who]!.root.position;
        if (e.type === 'chai') { this.cups[e.index]!.visible = false; if (e.who === 0) { this.audio.play('correct'); this.hud.say('CHAI!', 'good'); this.burst(p.clone().setY(0.7), 14); } }
        if (e.type === 'crash') { this.burst(p.clone().setY(0.4), 12); if (e.who === 0) { this.shake = 1; this.audio.play('headBang'); this.audio.play('laugh', 0.35); this.hud.say(CRASH[this.props[e.index] ? s.course.props[e.index]!.kind : 'wet'], 'bad'); } }
        if (e.type === 'bump' && (e.who === 0 || e.index === 0)) { this.audio.play('elbow'); this.shake = Math.max(this.shake, 0.5); this.hud.say(e.who === 0 ? 'Rude.' : 'Excuse me.', e.who === 0 ? 'bad' : 'good'); }
      }
      if (me.finished && !this.after) { this.after = 1.5; this.audio.play('bell'); const pl = s.place(); this.prof.setState(pl <= 2 ? 'lecturing' : 'angry'); this.hud.say(pl <= 2 ? 'IN!' : 'TOO LATE', pl <= 2 ? 'good' : 'bad'); }
      if (this.after) { this.after -= dt; if (this.after <= 0) { const r = s.result(); this.sim = null; this.hud.show(false); this.done?.(r); this.done = null; return; } }
    }
    this.riders.forEach((r, i) => {
      const c = s.racers[i]!, vx = (c.x - r.x) / Math.max(dt, 0.001); r.x = c.x; r.roll += (c.v * dt) / 0.055;
      const wob = this.count > 0 ? Math.sin(time * 26 + i * 2) * 0.02 : Math.sin(time * 15 + i) * 0.012 * Math.min(1, c.v / 8);
      r.root.position.set(c.x, c.y, -c.z);
      r.lean.rotation.set(-Math.min(0.14, c.boost > 0 ? 0.14 : 0) , Math.PI + c.spin, damp(r.lean.rotation.z, THREE.MathUtils.clamp(vx * 0.05, -0.32, 0.32) + wob, 14, dt));
      for (const w of r.wheels) w.rotation.x = r.roll;
      r.body.setMood(c.stun > 0 ? 'nodding' : 'awake'); r.body.update(dt, time);
      this.shadows.set(i, c.x, 0.004, -c.z, 1.1 - c.y * 0.3, 1.15 - c.y * 0.3);
    });
    this.mine.position.set(0, 1.72 + Math.sin(time * 5) * 0.05, 0); this.mine.rotation.y = time * 2;
    this.cups.forEach((g, i) => { g.rotation.y = time * 2.4 + i; g.position.y = 0.66 + Math.sin(time * 3 + i) * 0.07; });
    if (me.boost > 0 && Math.random() < 0.7) this.sparks.push({ p: new THREE.Vector3(me.x + (Math.random() - 0.5) * 0.5, 0.15, -me.z + 0.4), v: new THREE.Vector3((Math.random() - 0.5) * 1.5, 1 + Math.random(), 2), life: 0.5 });
    const pos = this.dust.geometry.getAttribute('position') as THREE.BufferAttribute;
    this.sparks = this.sparks.filter((q) => (q.life -= dt) > 0);
    for (let i = 0; i < 90; i++) { const q = this.sparks[i]; if (q) { q.v.y -= 9 * dt; q.p.addScaledVector(q.v, dt); pos.setXYZ(i, q.p.x, Math.max(0.05, q.p.y), q.p.z); } else pos.setXYZ(i, 0, -9, 0); } pos.needsUpdate = true;
    this.prof.lookAt(this.camera.position, 1); this.prof.speak(this.audio.voiceLevel()); this.prof.update(dt, time);
    // Low chase camera that drops back when you speed up.
    this.shake = damp(this.shake, 0, 5, dt);
    const cam = this.camera, back = 3.9 + me.v * 0.05, end = me.finished ? Math.min(me.z, LENGTH + 2) : me.z;
    cam.position.x = damp(cam.position.x, me.x * 0.72 + 0.12, 6, dt); cam.position.y = damp(cam.position.y, 2.15 + me.y * 0.35, 6, dt); cam.position.z = damp(cam.position.z, -end + back, this.count > 0 ? 2.5 : 16, dt);
    cam.position.x += Math.sin(time * 57) * 0.05 * this.shake; cam.position.y += Math.sin(time * 43) * 0.06 * this.shake;
    cam.lookAt(me.x * 0.82, 1.02, -end - 6); cam.rotation.z += Math.sin(time * 39) * 0.02 * this.shake;
    const aspect = innerWidth / innerHeight, fov = (aspect < 1 ? 78 : 62) + (me.boost > 0 ? 13 : 0); cam.aspect = aspect; cam.fov = damp(cam.fov, fov, 5, dt); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    this.hud.update(s.place(), s.racers.map((r) => Math.min(1, r.z / LENGTH)), s.time);
  }
}
const CRASH: Record<string, string> = { wet: 'The sign did say.', bucket: 'Mop. Meet face.', books: 'Finally, some books.', dog: 'Sorry, sir.', bin: 'You belong here.', trolley: 'Not the chai!' };
