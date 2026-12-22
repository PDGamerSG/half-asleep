/** Pure race logic: no DOM, no three.js. */
export const LANES = [-1.95, 0, 1.95], LENGTH = 300;
export const TUNE = { top: 14.2, accel: 9, boost: 6.5, boostTime: 1.5, hop: 5.6, gravity: 17, clear: 0.34, stun: 0.55, crash: 0.28, steer: 11 };
export type Kind = 'wet' | 'bucket' | 'books' | 'dog' | 'bin' | 'trolley';
const TALL = new Set<Kind>(['bin', 'trolley']);
export interface Course { props: { lane: number; at: number; kind: Kind }[]; cups: { lane: number; at: number }[] }
export interface Racer { lane: number; x: number; y: number; vy: number; z: number; v: number; top: number; spin: number; stun: number; boost: number; finished: number; skill: number; seen: number }
export interface RaceResult { place: number; time: number; won: boolean }
export type RaceEvent = { type: 'chai' | 'crash' | 'bump'; who: number; index: number };

export function layout(rng: () => number): Course {
  const props: Course['props'] = [], cups: Course['cups'] = [], low: Kind[] = ['wet', 'bucket', 'books', 'dog'], tall: Kind[] = ['bin', 'trolley'];
  const pick = <T,>(a: T[]) => a[Math.floor(rng() * a.length)]!;
  let gap = 17, n = 0;
  for (let at = 30; at < LENGTH - 16; at += gap + rng() * 3) {
    const free = Math.floor(rng() * 3), two = n > 1 && rng() < 0.62, lanes = [0, 1, 2].filter((l) => l !== free);
    if (!two) lanes.splice(Math.floor(rng() * 2), 1);
    for (const lane of lanes) props.push({ lane, at, kind: n > 0 && rng() < 0.45 ? pick(tall) : pick(low) });
    if (n % 2 === 0) cups.push({ lane: rng() < 0.7 ? free : pick([0, 1, 2]), at: at + gap * 0.5 });
    gap = Math.max(12.5, gap - 0.4); n++;
  }
  return { props, cups };
}

export class RaceSim {
  time = 0; events: RaceEvent[] = []; racers: Racer[];
  private hit: Set<string> = new Set(); private taken = new Set<number>();
  constructor(readonly course: Course, private rng: () => number, hard = 0) {
    const make = (lane: number, z: number, top: number, skill: number): Racer => ({ lane, x: LANES[lane]!, y: 0, vy: 0, z, v: 0, top, spin: 0, stun: 0, boost: 0, finished: 0, skill, seen: -1 });
    this.racers = [make(1, 0, TUNE.top, 1), make(0, 1.6, 11.9 + hard * 0.5, 0.72), make(2, 1.6, 12.5 + hard * 0.45, 0.78), make(1, 3.4, 12.9 + hard * 0.4, 0.82)];
  }
  steer(d: -1 | 1) { const r = this.racers[0]!; if (r.finished || r.stun > 0.25) return; r.lane = Math.min(2, Math.max(0, r.lane + d)); }
  hop(r = this.racers[0]!) { if (r.y > 0.02 || r.stun > 0 || r.finished) return false; r.vy = TUNE.hop; r.y = 0.03; return true; }
  place() { const me = this.racers[0]!; return 1 + this.racers.filter((r, i) => i && (me.finished ? r.finished > 0 && r.finished < me.finished : r.finished > 0 || r.z > me.z)).length; }
  result(): RaceResult { const p = this.place(); return { place: p, time: this.racers[0]!.finished || this.time, won: p <= 2 }; }

  step(dt: number) {
    this.time += dt;
    const me = this.racers[0]!;
    this.racers.forEach((r, i) => {
      if (i && !r.finished) this.drive(r);
      const band = i ? Math.min(1.1, Math.max(-2.6, (me.z - r.z) * 0.09)) : 0;
      const top = r.finished ? 0 : r.top + band + (r.boost > 0 ? TUNE.boost : 0);
      r.boost = Math.max(0, r.boost - dt); r.stun = Math.max(0, r.stun - dt);
      r.spin = r.stun > 0 ? r.spin + dt * 13 : Math.abs(r.spin % 6.283) < 0.3 ? 0 : r.spin + dt * 13;
      if (r.stun <= 0) r.v += Math.max(-(r.finished ? 11 : 8) * dt, Math.min((r.boost > 0 ? 22 : TUNE.accel) * dt, top - r.v));
      r.z += r.v * dt; r.x += (LANES[r.lane]! - r.x) * (1 - Math.exp(-TUNE.steer * dt));
      if (r.y > 0) { r.vy -= TUNE.gravity * dt; r.y = Math.max(0, r.y + r.vy * dt); }
      if (!r.finished && r.z >= LENGTH) r.finished = this.time;
      this.touch(r, i);
    });
    this.bumps();
  }

  private touch(r: Racer, who: number) {
    if (r.finished) return;
    this.course.props.forEach((o, index) => {
      if (Math.abs(o.at - r.z) > 0.75 || Math.abs(LANES[o.lane]! - r.x) > 0.95 || this.hit.has(`${who}:${index}`)) return;
      if (!TALL.has(o.kind) && r.y > TUNE.clear) return;
      this.hit.add(`${who}:${index}`); r.v *= TUNE.crash; r.stun = TUNE.stun; r.boost = 0; this.events.push({ type: 'crash', who, index });
    });
    this.course.cups.forEach((o, index) => {
      if (this.taken.has(index) || Math.abs(o.at - r.z) > 0.9 || Math.abs(LANES[o.lane]! - r.x) > 0.95 || (who && this.rng() < 0.97)) return;
      this.taken.add(index); r.boost = TUNE.boostTime; this.events.push({ type: 'chai', who, index });
    });
  }

  private bumps() {
    for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) {
      const a = this.racers[i]!, b = this.racers[j]!;
      if (a.finished || b.finished || Math.abs(a.z - b.z) > 1.15 || Math.abs(a.x - b.x) > 0.95 || Math.abs(a.y - b.y) > 0.6) continue;
      const [back, front] = a.z < b.z ? [a, b] : [b, a], fi = front === a ? i : j, bi = front === a ? j : i;
      if (back.boost > 0 && front.stun <= 0) { front.stun = 0.5; front.v *= 0.45; this.events.push({ type: 'bump', who: fi, index: bi }); }
      else if (back.v > front.v) { back.v = front.v * 0.97; front.v += 0.4; }
      if (back !== this.racers[0] && back.stun <= 0) { const other = back.lane === 1 ? (this.rng() < 0.5 ? 0 : 2) : 1; if (!this.blocked(other, back.z)) back.lane = other; }
    }
  }
  private blocked(lane: number, z: number) { return this.course.props.some((o) => o.lane === lane && o.at > z - 0.8 && o.at < z + 7.5); }

  /** Rivals look one obstacle ahead and sometimes do not. */
  private drive(r: Racer) {
    const k = this.course.props.findIndex((o) => o.lane === r.lane && o.at > r.z && o.at < r.z + 7.5);
    if (k < 0 || k === r.seen) { const o = this.course.props[k]; if (o && r.vy === -99 && o.at - r.z < 2.6) { r.vy = 0; this.hop(r); } return; }
    r.seen = k;
    if (this.rng() > r.skill) return;
    const open = [0, 1, 2].filter((l) => Math.abs(l - r.lane) === 1 && !this.blocked(l, r.z));
    if (open.length) r.lane = open[Math.floor(this.rng() * open.length)]!;
    else if (!TALL.has(this.course.props[k]!.kind)) r.vy = -99;
  }
}
