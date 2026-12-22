import type { Day, Fact, Judgement, Lecture, NightResult, NoteEntry, ProfState } from '../contracts';

/**
 * The lecture simulation. Pure logic: no DOM, no three.js, seeded randomness, fixed inputs.
 * Every number that makes the game feel like fighting your own face lives in TUNING.
 */
export const TUNING = {
  startSleep: [0.64, 0.5, 0.36, 0.2, 0.02], // by blocks slept (0..4)
  riseBase: 0.012, risePerDay: 0.0025, warmFan: 1.35, projector: 1.3,
  oneEyeRest: 0.03, restFloor: 0.34, dreamRest: 0.05, dreamDepthRest: 0.04,
  lidUp: 6.5, lidFallMin: 0.35, lidFallMax: 1.25,
  holdRested: 10, holdTired: 5.5, holdByDay: [1, 0.86, 0.78, 0.7], strainRecover: 0.8, crampTime: 1.1,
  neckFrom: 3, neckInstability: 0.9, neckSleep: 1.3, neckPush: 4.6, neckDamp: 2.1,
  bangSuspicion: 0.13, bangWake: 0.14,
  slapWake: 0.16, slapFade: 0.72, slapCooldown: 8, slapSeen: 0.1, slapHeard: 0.02,
  suspicionSeen: 0.15, suspicionAsleep: 0.17, suspicionDecay: 0.014,
  fallAsleepAfter: 1.6, fakeWakeLimit: 17,
  sleepGrace: 6,
  firstFact: 2.4, factGap: 1.1,
} as const;

export interface SimInput {
  q: boolean; w: boolean; o: boolean; p: boolean;
  slap: boolean;
  /** Webcam mode replaces the lid keys with real eyelids. */
  eyes: { lidL: number; lidR: number; roll: number } | null;
}

export type SimEvent =
  | { type: 'fact'; fact: Fact }
  | { type: 'factDone'; fact: Fact; heard: number }
  | { type: 'question'; fact: Fact; heard: number }
  | { type: 'prof'; state: ProfState }
  | { type: 'cramp'; eye: 'L' | 'R' }
  | { type: 'headBang' }
  | { type: 'microsleep' }
  | { type: 'slap'; seen: boolean; ghost: boolean }
  | { type: 'asleep'; depth: number }
  | { type: 'realWake'; how: 'door' | 'elbow' | 'anomaly' }
  | { type: 'fakeWake' }
  | { type: 'sinkBack' }
  | { type: 'busted' }
  | { type: 'blindSide'; needs: 'LEFT' | 'RIGHT' | 'BOTH' | 'ANY' }
  | { type: 'bell' };

export interface SimConfig {
  day: Day; lecture: Lecture; night: NightResult; seed: number;
  /** The benchmate owes you one. */
  mateHelps: boolean;
  /** Gentle first lecture: professor waits before the first stare. */
  tutorial?: boolean;
}

export type SimMode = 'class' | 'dream' | 'fakeWake';

export function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

export class LectureSim {
  lid = { L: 0.9, R: 0.9 };
  strain = { L: 0, R: 0 };
  cramp = { L: 0, R: 0 };
  neck = 0; neckVel = 0;
  sleep: number;
  suspicion = 0; suspicionPeak = 0;
  slapCool = 0; slaps = 0;
  t = 0;
  mode: SimMode = 'class';
  dreamDepth = 0; dreamSeconds = 0; dreams = 0;
  prof: { state: ProfState; x: number; targetX: number; timer: number } = { state: 'lecturing', x: 0, targetX: 0.8, timer: 5 };
  notes: NoteEntry[] = [];
  factIndex = -1; factT = 0;
  heardNow = 1;
  over: null | 'bell' | 'busted' = null;
  /** The lecture waits: only the eyelids run. Used while the first lesson is taught. */
  hold = false;
  mateUsed = false;
  bluffs = 0;
  readonly duration: number;
  private heardAcc = 0;
  private closedFor = 0;
  /** Too tired: the body takes over and both lids lock shut. */
  private blackout = false;
  private fakeT = 0;
  private asked = new Set<string>();
  private questionsDue = 0;
  private hints = 0; private hintCool = 0;
  private rng: () => number;
  private wander = 0;
  private events: SimEvent[] = [];
  private inFact = false;
  private gap: number = TUNING.firstFact;
  private riseRate: number;

  constructor(readonly cfg: SimConfig) {
    this.rng = mulberry(cfg.seed);
    const slept = cfg.night.blocks.filter((b) => b === 'sleep').length;
    this.sleep = TUNING.startSleep[clamp(slept, 0, 4)];
    const twist = cfg.lecture.twist === 'warmFan' ? TUNING.warmFan : cfg.lecture.twist === 'projector' ? TUNING.projector : 1;
    this.riseRate = (TUNING.riseBase + TUNING.risePerDay * (cfg.day - 1)) * twist * [1, 0.86, 0.66, 0.4, 0.08][slept];
    const f = cfg.lecture.facts;
    this.duration = TUNING.firstFact + f.reduce((s, x) => s + x.dur + TUNING.factGap, 0) + 1.2;
    this.prof.timer = cfg.tutorial ? 9 : 5;
    // One hand starts a little tired, so holding both keys closes one eye first, never both.
    if (cfg.tutorial) this.strain.R = 0.2;
  }

  get fact(): Fact | null { return this.inFact ? this.cfg.lecture.facts[this.factIndex] : null; }
  get progress() { return clamp(this.t / this.duration); }
  get timeLeft() { return Math.max(0, this.duration - this.t); }
  get awake() { return this.mode === 'class' && Math.max(this.lid.L, this.lid.R) > 0.25; }
  get slapReady() { return 1 - clamp(this.slapCool / TUNING.slapCooldown); }

  /** The eye he can see must be open. Standing left he sees the left eye, in the middle he sees both. */
  get looksAwake() {
    if (this.mode !== 'class') return false;
    const l = this.lid.L > 0.35, r = this.lid.R > 0.35;
    if (this.cfg.day === 1) return l || r; // Monday is kind
    const eyes = this.prof.x < -0.6 ? l : this.prof.x > 0.6 ? r : l && r;
    return eyes && Math.abs(this.neck) < 0.72;
  }

  drain(): SimEvent[] { const e = this.events; this.events = []; return e; }

  step(dt: number, input: SimInput) {
    if (this.over) return;
    if (this.hold) { this.stepLids(dt, input); return; }
    this.t += dt;
    this.slapCool = Math.max(0, this.slapCool - dt);
    this.stepLecture(dt);
    this.stepProfessor(dt);
    if (input.slap) this.slap();
    if (this.mode !== 'dream') { this.stepLids(dt, input); this.stepNeck(dt, input); }
    if (this.mode === 'class') this.stepAwake(dt);
    else if (this.mode === 'dream') this.stepDream(dt);
    else this.stepFake(dt);
    this.stepSuspicion(dt);
    if (!this.over && this.t >= this.duration) { this.over = 'bell'; this.events.push({ type: 'bell' }); }
  }

  /** Called by the engine when the player walks through the dream door. */
  throughDoor() {
    if (this.mode !== 'dream') return;
    // Monday plays fair the first time. From Tuesday on, no door can be trusted.
    const sure = this.cfg.day === 1 ? this.dreams === 2 : this.cfg.day === 2 && this.dreams === 1;
    const never = this.cfg.day === 1 && this.dreams === 1;
    const fake = !never && (sure || this.rng() < 0.45) && this.timeLeft > 8;
    if (fake) {
      this.mode = 'fakeWake'; this.fakeT = 0; this.openEyes();
      this.events.push({ type: 'fakeWake' });
    } else this.wake('door');
  }
  /** Back from the washroom with a wet face. The lecture goes on from where you left it. */
  rejoin() {
    this.over = null; this.mode = 'class'; this.openEyes();
    this.suspicion = 0.1; this.sleep = Math.min(this.sleep, 0.42); this.slapCool = 0;
    this.prof.state = 'lecturing'; this.prof.timer = 4; this.events = [];
  }
  /** A page caught in the dream repairs the worst note you have. */
  recover(): NoteEntry | null {
    this.sleep = clamp(this.sleep - 0.05, 0.08);
    const n = this.notes.filter((x) => x.done && x.heard < 0.85).sort((a, b) => a.heard - b.heard)[0];
    if (n) n.heard = 0.95;
    return n ?? null;
  }
  spotAnomaly() { if (this.mode === 'fakeWake') this.wake('anomaly'); }

  applyJudgement(j: Judgement) {
    if (j.verdict === 'correct') this.suspicion = clamp(this.suspicion - 0.28);
    else if (j.verdict === 'bluff') { this.suspicion = clamp(this.suspicion - 0.12); this.bluffs++; }
    else this.suspicion = clamp(this.suspicion + 0.26);
    this.sleep = clamp(this.sleep - 0.12); // fear is a stimulant
    this.openEyes();
    this.prof.state = 'lecturing'; this.prof.timer = 4;
    if (this.suspicion >= 1) this.bust();
  }

  private openEyes() { this.lid.L = this.lid.R = 1; this.strain.L = this.strain.R = 0; this.cramp.L = this.cramp.R = 0; this.neck = 0; this.neckVel = 0; this.closedFor = 0; this.blackout = false; }

  private wake(how: 'door' | 'elbow' | 'anomaly') {
    this.mode = 'class'; this.openEyes();
    this.events.push({ type: 'realWake', how });
  }

  private slap() {
    if (this.slapCool > 0) return;
    this.slapCool = this.mode === 'dream' ? 1.5 : TUNING.slapCooldown;
    if (this.mode !== 'class') { this.events.push({ type: 'slap', seen: false, ghost: true }); return; }
    this.slaps++;
    const seen = this.prof.state === 'staring' || this.prof.state === 'turning';
    this.sleep = clamp(this.sleep - TUNING.slapWake * TUNING.slapFade ** (this.slaps - 1));
    this.suspicion = clamp(this.suspicion + (seen ? TUNING.slapSeen : TUNING.slapHeard));
    this.openEyes();
    this.events.push({ type: 'slap', seen, ghost: false });
  }

  private stepLids(dt: number, input: SimInput) {
    const hold = lerp(TUNING.holdRested, TUNING.holdTired, smooth(0.1, 0.95, this.sleep)) * (TUNING.holdByDay[this.cfg.day - 1] ?? 0.7);
    const fall = lerp(TUNING.lidFallMin, TUNING.lidFallMax, this.sleep);
    const rest = 1 - smooth(0.06, 0.3, this.sleep); // rested eyelids stay up by themselves
    // In a fake wake-up your eyes stay open on their own. That is the first clue.
    if (this.mode === 'fakeWake') { this.lid.L = this.lid.R = 1; this.strain.L = this.strain.R = 0; return; }
    for (const eye of ['L', 'R'] as const) {
      if (this.blackout) { this.lid[eye] = Math.max(0, this.lid[eye] - dt * 1.4); continue; }
      if (input.eyes) {
        const v = eye === 'L' ? input.eyes.lidL : input.eyes.lidR;
        this.lid[eye] += (v - this.lid[eye]) * Math.min(1, dt * 14);
        this.strain[eye] = 0; this.cramp[eye] = 0;
        continue;
      }
      const held = eye === 'L' ? input.q : input.p;
      if (this.cramp[eye] > 0) {
        this.cramp[eye] -= dt;
        this.lid[eye] = Math.max(0, this.lid[eye] - dt * 4);
        if (this.cramp[eye] <= 0) { this.cramp[eye] = 0; this.strain[eye] = 0.35; }
        continue;
      }
      if (held) {
        this.lid[eye] = Math.min(1, this.lid[eye] + dt * TUNING.lidUp * (1 - this.strain[eye] * 0.45));
        this.strain[eye] += (dt / hold) * (1 - rest);
        if (this.strain[eye] >= 1) { this.strain[eye] = 1; this.cramp[eye] = TUNING.crampTime; this.events.push({ type: 'cramp', eye }); }
      } else {
        this.strain[eye] = Math.max(0, this.strain[eye] - dt * TUNING.strainRecover);
        if (this.lid[eye] > rest) this.lid[eye] = Math.max(rest, this.lid[eye] - dt * fall);
        else this.lid[eye] = Math.min(rest, this.lid[eye] + dt * 2);
      }
    }
  }

  private stepNeck(dt: number, input: SimInput) {
    if (input.eyes) {
      this.neck += (clamp(input.eyes.roll / 0.45, -1.2, 1.2) - this.neck) * Math.min(1, dt * 10);
      this.neck = clamp(this.neck, -0.95, 0.95);
      return;
    }
    if (this.cfg.day < TUNING.neckFrom) return;
    const s = this.sleep;
    this.wander += ((this.rng() * 2 - 1) * 2.4 - this.wander) * Math.min(1, dt * 1.6);
    let acc = this.neck * (TUNING.neckInstability + TUNING.neckSleep * s) + this.wander * (0.1 + 0.8 * s);
    if (input.w) acc -= TUNING.neckPush;
    if (input.o) acc += TUNING.neckPush;
    if (s < 0.1) acc -= this.neck * 6;
    this.neckVel += (acc - this.neckVel * TUNING.neckDamp) * dt;
    this.neck += this.neckVel * dt;
    if (Math.abs(this.neck) >= 1) {
      this.neck = 0; this.neckVel = 0;
      if (this.mode === 'class') {
        this.sleep = clamp(this.sleep - TUNING.bangWake);
        this.suspicion = clamp(this.suspicion + TUNING.bangSuspicion);
      }
      this.lid.L = this.lid.R = 1; this.closedFor = 0;
      this.events.push({ type: 'headBang' });
    }
  }

  private stepAwake(dt: number) {
    if (this.sleep >= 1 && !this.blackout) { this.blackout = true; this.events.push({ type: 'microsleep' }); }
    const closed = (this.lid.L < 0.12 ? 1 : 0) + (this.lid.R < 0.12 ? 1 : 0);
    this.sleep = clamp(this.sleep + this.riseRate * dt - (closed === 1 && this.sleep > TUNING.restFloor + 0.3 * this.t / this.duration ? TUNING.oneEyeRest * dt : 0));
    this.closedFor = closed === 2 && !(this.cfg.tutorial && this.t < TUNING.sleepGrace) ? this.closedFor + dt : 0;
    if (this.closedFor > TUNING.fallAsleepAfter) {
      this.mode = 'dream'; this.dreams++; this.closedFor = 0;
      this.dreamDepth = clamp(0.15 + this.sleep * 0.6 + (this.dreams - 1) * 0.12);
      this.events.push({ type: 'asleep', depth: this.dreamDepth });
    }
  }

  private stepDream(dt: number) {
    this.dreamSeconds += dt;
    this.lid.L = this.lid.R = 0; this.strain.L = this.strain.R = 0;
    this.sleep = clamp(this.sleep - (TUNING.dreamRest + TUNING.dreamDepthRest * this.dreamDepth) * dt, 0.08);
    if (this.cfg.mateHelps && !this.mateUsed && this.suspicion > 0.72) { this.mateUsed = true; this.wake('elbow'); }
  }

  private stepFake(dt: number) {
    this.fakeT += dt;
    if (this.fakeT > TUNING.fakeWakeLimit) {
      this.mode = 'dream'; this.dreams++;
      this.dreamDepth = clamp(this.dreamDepth + 0.2);
      this.events.push({ type: 'sinkBack' });
    }
  }

  private stepSuspicion(dt: number) {
    if (this.prof.state === 'staring') {
      if (this.mode !== 'class') this.suspicion += TUNING.suspicionAsleep * dt;
      else if (!this.looksAwake) {
        this.suspicion += TUNING.suspicionSeen * (1 + 0.1 * (this.cfg.day - 1)) * dt;
        if (this.hints < 2 && this.t > this.hintCool && Math.abs(this.neck) < 0.72) {
          this.hints++; this.hintCool = this.t + 9;
          this.events.push({ type: 'blindSide', needs: this.cfg.day === 1 ? 'ANY' : this.prof.x < -0.6 ? 'LEFT' : this.prof.x > 0.6 ? 'RIGHT' : 'BOTH' });
        }
      }
      else this.suspicion -= 0.03 * dt;
    } else this.suspicion -= TUNING.suspicionDecay * dt;
    this.suspicion = clamp(this.suspicion);
    this.suspicionPeak = Math.max(this.suspicionPeak, this.suspicion);
    if (this.suspicion >= 1) this.bust();
  }
  private bust() { if (!this.over) { this.over = 'busted'; this.prof.state = 'angry'; this.events.push({ type: 'busted' }); } }

  private stepProfessor(dt: number) {
    const p = this.prof;
    const walking = p.state === 'lecturing' || p.state === 'writing';
    if (walking) p.x += clamp(p.targetX - p.x, -1, 1) * Math.min(1, dt * 0.9);
    p.timer -= dt;
    if (p.timer > 0) return;
    const r = this.rng(), day = this.cfg.day;
    const set = (state: ProfState, timer: number) => { p.state = state; p.timer = timer; this.events.push({ type: 'prof', state }); };
    if (p.state === 'turning') set('staring', 2.6 + r * 1.2 + day * 0.15);
    else if (p.state === 'staring') { this.pickSpot(); set(r < 0.55 ? 'writing' : 'lecturing', 3.4 + this.rng() * 2.6); }
    else if (p.state === 'writing') { this.pickSpot(); if (r < 0.4) set('lecturing', 2.5 + this.rng() * 2); else set('turning', 1.0); }
    else set('turning', 1.0);
  }
  private pickSpot() {
    const spots = [-2.5, -1.4, 0, 1.4, 2.5].filter((x) => Math.abs(x - this.prof.x) > 0.9);
    this.prof.targetX = spots[Math.floor(this.rng() * spots.length)];
  }

  private stepLecture(dt: number) {
    const facts = this.cfg.lecture.facts;
    if (!this.inFact) {
      this.heardNow = this.hearing();
      // A due question waits for you to be awake. He has all morning.
      if (this.questionsDue > 0 && this.mode === 'class' && this.factIndex >= 0 && this.gap < TUNING.factGap - 0.25) { this.questionsDue--; this.question(); return; }
      this.gap -= dt;
      if (this.gap <= 0 && this.factIndex + 1 < facts.length) {
        this.factIndex++; this.factT = 0; this.heardAcc = 0; this.inFact = true;
        const f = facts[this.factIndex];
        this.notes.push({ factId: f.id, text: f.note, heard: 1, done: false });
        this.events.push({ type: 'fact', fact: f });
      }
      return;
    }
    const f = facts[this.factIndex], n = this.notes[this.factIndex];
    this.factT += dt;
    this.heardNow = this.hearing();
    this.heardAcc += this.heardNow * dt;
    n.heard = clamp((this.heardAcc / Math.max(0.01, this.factT)) * 1.08);
    if (this.factT < f.dur) return;
    n.done = true; this.inFact = false; this.gap = TUNING.factGap;
    this.events.push({ type: 'factDone', fact: f, heard: n.heard });
    if (this.factIndex === 1 || this.factIndex === 4) this.questionsDue++;
  }
  private question() {
    const pool = this.notes.filter((n) => n.done && !this.asked.has(n.factId)).sort((a, b) => a.heard - b.heard);
    if (!pool.length) return;
    const n = pool[0], fact = this.cfg.lecture.facts.find((x) => x.id === n.factId)!;
    this.asked.add(n.factId);
    this.prof.state = 'asking'; this.prof.timer = 3;
    this.events.push({ type: 'question', fact, heard: n.heard });
  }
  private hearing() { return this.mode === 'class' ? smooth(0.12, 0.45, Math.max(this.lid.L, this.lid.R)) : 0; }
}
