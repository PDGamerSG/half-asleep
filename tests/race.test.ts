import { describe, expect, it } from 'vitest';
import { mulberry } from '../src/core/sim';
import { LANES, LENGTH, layout, RaceSim } from '../src/race/rules';

const TALL = new Set(['bin', 'trolley']);
/** `care` is how often the player reads the obstacle in time. */
function run(seed: number, care: number, hard = 0) {
  const rng = mulberry(seed + 99), course = layout(mulberry(seed)), s = new RaceSim(course, mulberry(seed + 7), hard), me = s.racers[0]!;
  let seen = -1;
  for (let i = 0; i < 60 * 70 && !me.finished; i++) {
    const k = course.props.findIndex((o) => o.lane === me.lane && o.at > me.z && o.at < me.z + 7);
    if (k >= 0 && k !== seen) {
      seen = k;
      if (rng() < care) {
        const free = [0, 1, 2].filter((l) => Math.abs(l - me.lane) === 1 && !course.props.some((o) => o.lane === l && o.at > me.z - 1 && o.at < me.z + 8));
        if (free.length) s.steer((free[0]! - me.lane) as -1 | 1); else if (!TALL.has(course.props[k]!.kind)) seen = -2;
      }
    }
    if (seen === -2 && course.props.some((o) => o.lane === me.lane && o.at > me.z && o.at - me.z < 2.6)) { s.hop(); seen = -1; }
    s.step(1 / 60);
  }
  return s.result();
}
const rate = (care: number, hard = 0) => { let w = 0, t = 0; for (let i = 0; i < 80; i++) { const r = run(i * 17 + 3, care, hard); w += r.won ? 1 : 0; t += r.time; } return { win: w / 80, time: t / 80 }; };

describe('washroom race', () => {
  it('always leaves a lane open', () => {
    for (let seed = 0; seed < 60; seed++) {
      const at = new Map<number, Set<number>>();
      for (const p of layout(mulberry(seed)).props) at.set(p.at, (at.get(p.at) ?? new Set()).add(p.lane));
      for (const lanes of at.values()) expect(lanes.size).toBeLessThan(LANES.length);
    }
  });
  it('is short, kind to people who look, and unkind to people who do not', () => {
    const good = rate(0.92), poor = rate(0.55), none = rate(0);
    console.info('race', good, poor, none, rate(0.92, 1.5));
    expect(good.win).toBeGreaterThan(0.7);
    expect(poor.win).toBeGreaterThan(0.12);
    expect(none.win).toBeLessThan(0.3);
    expect(good.time).toBeGreaterThan(17); expect(good.time).toBeLessThan(32);
  });
  it('stops at the door', () => { const s = new RaceSim(layout(mulberry(4)), mulberry(5)); for (let i = 0; i < 60 * 80; i++) s.step(1 / 60); expect(s.racers.every((r) => r.finished > 0 && r.z < LENGTH + 14)).toBe(true); });
});
