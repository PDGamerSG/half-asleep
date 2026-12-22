import { describe, expect, it } from 'vitest';
import { LectureSim, type SimInput } from '../src/core/sim';
import { lectureForDay } from '../src/content/lectures';
import type { Day, NightChoice } from '../src/contracts';

const night = (n: number) => ({ blocks: Array.from({ length: 4 }, (_, i): NightChoice => (i < n ? 'sleep' : 'reels')) });
const idle: SimInput = { q: false, w: false, o: false, p: false, slap: false, eyes: null };
type Policy = (s: LectureSim) => Partial<SimInput>;
const neck: Policy = (s) => ({ w: s.neck + s.neckVel * 0.35 > 0.22, o: s.neck + s.neckVel * 0.35 < -0.22 });
const skilled: Policy = (s) => {
  const look = s.prof.state === 'turning' || s.prof.state === 'staring';
  const needL = look && s.prof.x < 0.6, needR = look && s.prof.x > -0.6;
  const turnL = Math.floor(s.t / 1.8) % 2 === 0;
  return { ...neck(s), q: (needL || (!needR && turnL)) && s.strain.L < 0.93, p: (needR || (!needL && !turnL)) && s.strain.R < 0.93, slap: s.sleep > 0.85 && !look };
};
const masher: Policy = (s) => ({ ...neck(s), q: true, p: true });
function run(day: Day, slept: number, policy: Policy, seed: number, doorAfter = 7) {
  const s = new LectureSim({ day, lecture: lectureForDay(day), night: night(slept), seed, mateHelps: true });
  let dream = 0, fake = 0;
  for (let i = 0; i < 60 * 120 && !s.over; i++) {
    s.step(1 / 60, { ...idle, ...policy(s) });
    dream = s.mode === 'dream' ? dream + 1 / 60 : 0; fake = s.mode === 'fakeWake' ? fake + 1 / 60 : 0;
    if (dream > doorAfter) s.throughDoor();
    if (fake > 6) s.spotAnomaly();
    for (const e of s.drain()) if (e.type === 'question') s.applyJudgement({ score: 0.5, verdict: 'bluff', reply: '', source: 'rules' });
  }
  return { over: s.over, heard: s.notes.reduce((a, n) => a + n.heard, 0) / 6, dreams: s.dreams, slaps: s.slaps, sus: s.suspicionPeak };
}
const many = (day: Day, slept: number, p: Policy) => {
  const r = Array.from({ length: 40 }, (_, i) => run(day, slept, p, 100 + i * 17));
  return { survive: r.filter((x) => x.over === 'bell').length / 40, heard: r.reduce((a, x) => a + x.heard, 0) / 40, dreams: r.reduce((a, x) => a + x.dreams, 0) / 40, sus: r.reduce((a, x) => a + x.sus, 0) / 40 };
};
describe('lecture balance', () => {
  it.runIf(process.env.BALANCE)('prints the table', () => {
    const rows: Record<string, unknown>[] = [];
    for (const day of [1, 2, 3, 4] as Day[]) for (const slept of [0, 2, 4]) for (const [name, p] of Object.entries({ skilled, masher, nothing: (() => ({})) as Policy })) {
      const m = many(day, slept, p); rows.push({ day, slept, name, ...Object.fromEntries(Object.entries(m).map(([k, v]) => [k, +v.toFixed(2)])) });
    }
    console.table(rows);
  });
  it('rewards skill over doing nothing when tired', () => {
    const a = many(1, 0, skilled), b = many(1, 0, () => ({}));
    expect(a.heard).toBeGreaterThan(b.heard + 0.25);
    expect(a.survive).toBeGreaterThan(0.85);
  });
  it('makes a full night of sleep the winning move', () => {
    const r = many(4, 4, () => ({}));
    expect(r.heard).toBeGreaterThan(0.95); expect(r.survive).toBe(1);
  });
  it('never fakes the first wake-up and always fakes the second', () => {
    const s = new LectureSim({ day: 1, lecture: lectureForDay(1), night: night(0), seed: 5, mateHelps: false });
    s.mode = 'dream'; s.dreams = 1; s.throughDoor(); expect(s.mode).toBe('class');
    s.mode = 'dream'; s.dreams = 2; s.throughDoor(); expect(s.mode).toBe('fakeWake');
    s.spotAnomaly(); expect(s.mode).toBe('class');
  });
  it('shows the split screen to someone who just holds both keys on Monday', () => {
    const s = new LectureSim({ day: 1, lecture: lectureForDay(1), night: night(1), seed: 3, mateHelps: true, tutorial: true });
    let split = 0;
    for (let i = 0; i < 60 * 20; i++) { s.step(1 / 60, { ...idle, q: true, p: true }); if ((s.lid.L < 0.15) !== (s.lid.R < 0.15)) split += 1 / 60; }
    expect(split).toBeGreaterThan(4);
  });
  it('always fakes the first wake-up on Tuesday', () => {
    const s = new LectureSim({ day: 2, lecture: lectureForDay(2), night: night(1), seed: 8, mateHelps: true, tutorial: false });
    s.mode = 'dream'; s.dreams = 1; s.throughDoor(); expect(s.mode).toBe('fakeWake');
  });
  it('always gets its question in, even if you slept through the cue', () => {
    let asked = 0;
    for (let seed = 0; seed < 30; seed++) {
      const s = new LectureSim({ day: 1, lecture: lectureForDay(1), night: night(1), seed, mateHelps: true, tutorial: true });
      let dream = 0, q = 0;
      while (!s.over) {
        s.step(1 / 60, { ...idle, ...masher(s) });
        dream = s.mode === 'dream' ? dream + 1 / 60 : 0; if (dream > 8) s.throughDoor(); if (s.mode === 'fakeWake') s.spotAnomaly();
        for (const e of s.drain()) if (e.type === 'question') { q++; s.applyJudgement({ score: 0, verdict: 'bluff', reply: '', source: 'rules' }); }
      }
      if (q) asked++;
    }
    expect(asked).toBeGreaterThanOrEqual(28);
  });
  it('is deterministic for a seed', () => { expect(run(2, 1, skilled, 9)).toEqual(run(2, 1, skilled, 9)); });
});
