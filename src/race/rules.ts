/** Pure race logic: no DOM, no three.js. One leg is still asleep, so everybody hops. */
export const LANES = [-1.8, 0, 1.8], LENGTH = 146, WALL = 2.75;
export const TUNE = {
  gravity: 15, charge: 0.34, strain: 1.5,
  up: [2.5, 4.6], push: [4.9, 7.6], chain: 0.06, chainMax: 6, chainTime: 0.42,
  tip: 1.5, calm: 1.5, input: 5.2, kick: 0.42, fall: 0.82, drift: 5,
  down: 1.4, mash: 0.11, clear: 0.3, awake: 2.2, run: 10.5,
};
export type Kind = 'wet' | 'bucket' | 'books' | 'dog' | 'bin' | 'trolley';
const TALL = new Set<Kind>(['bin', 'trolley']);
export interface Course { props: { lane: number; at: number; kind: Kind }[]; cups: { lane: number; at: number }[] }
export interface Racer {
  x: number; y: number; vy: number; z: number; v: number;
  /** Radians away from upright, positive to the right, and how fast that changes. */
  lean: number; leanV: number; steer: number;
  /** Knee: is hop held, and for how long on the ground. */
  held: boolean; tap: number; bend: number; ground: number; chain: number;
  /** Seconds left on the floor, and which way you went: 1 forward, 0 sideways. */
  down: number; face: number;
  /** Seconds left with both legs awake. */
  awake: number; finished: number; pace: number; plan: number;
}
export interface RaceResult { place: number; time: number; won: boolean }
export type RaceEvent = { type: 'chai' | 'trip' | 'topple' | 'bump' | 'hop' | 'land'; who: number; index: number };
const mix = (a: number[], k: number) => a[0]! + (a[1]! - a[0]!) * k;

export function layout(rng: () => number): Course {
  const props: Course['props'] = [], cups: Course['cups'] = [], low: Kind[] = ['wet', 'bucket', 'books', 'dog'], tall: Kind[] = ['bin', 'trolley'];
  const pick = <T,>(a: T[]) => a[Math.floor(rng() * a.length)]!;
  let n = 0;
  for (let at = 17; at < LENGTH - 9; at += 10.5 + rng() * 3) {
    const free = Math.floor(rng() * 3), lanes = [0, 1, 2].filter((l) => l !== free);
    if (n < 3 || rng() < 0.6) lanes.splice(Math.floor(rng() * 2), 1);
    for (const lane of lanes) props.push({ lane, at, kind: n > 1 && rng() < 0.4 ? pick(tall) : pick(low) });
    if (n % 3 === 1) cups.push({ lane: free, at: at + 5.5 });
    n++;
  }
  return { props, cups };
}

export class RaceSim {
  time = 0; events: RaceEvent[] = []; racers: Racer[];
  private hit = new Set<string>(); private taken = new Set<number>();
  constructor(readonly course: Course, private rng: () => number, hard = 0) {
    const make = (x: number, z: number, pace: number): Racer => ({ x, y: 0, vy: 0, z, v: 0, lean: 0, leanV: 0, steer: 0, held: false, tap: 0, bend: 0, ground: 0, chain: 0, down: 0, face: 0, awake: 0, finished: 0, pace, plan: 0 });
    this.racers = [make(0, 0, 1), make(LANES[0]!, 0.9, 0.86 + hard * 0.06), make(LANES[2]!, 0.9, 0.945 + hard * 0.06), make(0.3, 2, 0.99 + hard * 0.06)];
  }
  /** -1, 0 or 1 for as long as the key is down. */
  steer(d: number) { this.racers[0]!.steer = d; }
  press() { const r = this.racers[0]!; if (r.finished) return; if (r.down > 0) { r.down = Math.max(0.05, r.down - TUNE.mash); return; } r.held = true; r.tap = 0.16; }
  release() { const r = this.racers[0]!; r.held = false; }
  place() { const me = this.racers[0]!; return 1 + this.racers.filter((r, i) => i && (me.finished ? r.finished > 0 && r.finished < me.finished : r.finished > 0 || r.z > me.z)).length; }
  result(): RaceResult { const p = this.place(); return { place: p, time: this.racers[0]!.finished || this.time, won: p <= 2 }; }

  step(dt: number) {
    this.time += dt;
    this.racers.forEach((r, i) => {
      if (i && !r.finished) this.drive(r);
      r.awake = Math.max(0, r.awake - dt); r.tap = Math.max(0, r.tap - dt);
      if (r.finished) { r.v = Math.max(0, r.v - 9 * dt); r.lean *= 1 - Math.min(1, 6 * dt); this.fly(r, i, dt); r.z += r.v * dt; return; }
      if (r.down > 0) {
        r.down -= dt; r.v = Math.max(0, r.v - 14 * dt); r.y = Math.max(0, r.y - 3 * dt); r.z += r.v * dt;
        if (r.down <= 0) { r.down = 0; r.y = r.vy = r.lean = r.leanV = r.bend = r.chain = 0; r.held = false; }
        return;
      }
      if (r.awake > 0) { r.v += (TUNE.run - r.v) * Math.min(1, 7 * dt); r.y = 0; r.vy = 0; r.bend = 0; r.ground = 0; r.lean += (r.steer * 0.34 - r.lean) * Math.min(1, 7 * dt); r.leanV = 0; }
      else {
        this.fly(r, i, dt);
        if (r.y <= 0) this.knee(r, i, dt);
        // An upside-down pendulum in jeans.
        r.leanV += (TUNE.tip * Math.sin(r.lean) * 1.6 - TUNE.calm * r.leanV + r.steer * TUNE.input) * dt; r.lean += r.leanV * dt;
        if (Math.abs(r.lean) > TUNE.fall) this.drop(r, i, 'topple', 0);
      }
      r.z += r.v * dt; r.x += Math.sin(r.lean) * TUNE.drift * dt;
      if (Math.abs(r.x) > WALL) { r.x = Math.sign(r.x) * WALL; if (r.lean * r.x > 0) { r.lean *= 0.5; r.leanV = -Math.sign(r.x) * 0.7; } }
      if (r.z >= LENGTH) { r.finished = this.time; r.held = false; r.steer = 0; }
      this.touch(r, i);
    });
    this.bumps();
  }

  private fly(r: Racer, who: number, dt: number) {
    if (r.y <= 0 && r.vy <= 0) return;
    r.vy -= TUNE.gravity * dt; r.y += r.vy * dt;
    if (r.y <= 0) {
      r.y = r.vy = r.ground = r.bend = 0; this.events.push({ type: 'land', who, index: 0 });
      r.leanV += (this.rng() - 0.5) * 2 * TUNE.kick * (1 + r.chain * 0.07);
    }
  }
  /** On the floor: bend while hop is held, jump when it is let go. */
  private knee(r: Racer, who: number, dt: number) {
    r.ground += dt; r.v = Math.max(0, r.v - (r.held ? 3 : 9) * dt);
    if (r.held) { r.bend += dt / TUNE.charge; r.tap = 0.1; if (r.bend * TUNE.charge > TUNE.strain) this.drop(r, who, 'topple', 0); return; }
    if (r.bend <= 0 && r.tap <= 0) { if (r.ground > TUNE.chainTime) r.chain = 0; return; }
    const k = Math.min(1, r.bend);
    r.chain = r.ground - Math.min(r.bend, 1) * TUNE.charge < 0.2 ? Math.min(TUNE.chainMax, r.chain + 1) : 0;
    r.vy = mix(TUNE.up, k); r.y = 0.001; r.v = mix(TUNE.push, k) * (1 + r.chain * TUNE.chain) * r.pace; r.bend = r.tap = 0;
    this.events.push({ type: 'hop', who, index: r.chain });
  }
  private drop(r: Racer, who: number, type: 'trip' | 'topple', index: number) {
    r.down = TUNE.down; r.face = type === 'trip' ? 1 : 0; r.v *= type === 'trip' ? 0.5 : 0.3; r.held = false; r.bend = r.chain = 0; r.awake = 0; this.events.push({ type, who, index });
  }

  private touch(r: Racer, who: number) {
    if (r.finished || r.down > 0) return;
    this.course.props.forEach((o, index) => {
      if (Math.abs(o.at - r.z) > 0.55 || Math.abs(LANES[o.lane]! - r.x) > 0.72 || this.hit.has(`${who}:${index}`)) return;
      if (r.awake > 0 || (!TALL.has(o.kind) && r.y > TUNE.clear)) return;
      this.hit.add(`${who}:${index}`); this.drop(r, who, 'trip', index);
    });
    this.course.cups.forEach((o, index) => {
      if (this.taken.has(index) || Math.abs(o.at - r.z) > 0.8 || Math.abs(LANES[o.lane]! - r.x) > 0.95 || (who && this.rng() < 0.97)) return;
      this.taken.add(index); r.awake = TUNE.awake; r.held = false; r.bend = 0; this.events.push({ type: 'chai', who, index });
    });
  }

  /** Two people on two legs in total. Nobody falls, but both regret it. */
  private bumps() {
    for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) {
      const a = this.racers[i]!, b = this.racers[j]!;
      if (a.finished || b.finished || a.down > 0 || b.down > 0 || Math.abs(a.z - b.z) > 0.7 || Math.abs(a.x - b.x) > 0.62) continue;
      const side = Math.sign(a.x - b.x) || 1, hard = Math.abs(a.leanV - b.leanV) < 0.9;
      a.x += side * 0.05; b.x -= side * 0.05;
      if (hard) { a.leanV += side * 0.45; b.leanV -= side * 0.45; this.events.push({ type: 'bump', who: i, index: j }); }
    }
  }

  /** Rivals hop, balance badly, and look one obstacle ahead. */
  private drive(r: Racer) {
    const ahead = this.course.props.filter((o) => o.at > r.z + 0.3 && o.at < r.z + 6.5), near = (x: number) => ahead.some((o) => Math.abs(LANES[o.lane]! - x) < 0.95);
    let goal = r.x; if (near(r.x)) goal = [...LANES].filter((x) => !near(x)).sort((a, b) => Math.abs(a - r.x) - Math.abs(b - r.x))[0] ?? r.x;
    const want = Math.max(-0.4, Math.min(0.4, (goal - r.x) * 0.45)), off = want - r.lean - r.leanV * 0.55;
    r.steer = Math.abs(off) < 0.05 ? 0 : Math.max(-1, Math.min(1, off * 4));
    if (r.y > 0 || r.down > 0 || r.awake > 0) return;
    if (!r.held && r.ground === 0) r.plan = 0.25 + this.rng() * 0.75;
    if (!r.held && r.bend <= 0) r.held = r.ground > 0.03; else if (r.bend >= r.plan) r.held = false;
  }
}
