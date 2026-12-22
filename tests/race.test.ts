import { describe, expect, it } from 'vitest';
import { mulberry } from '../src/core/sim';
import { LANES, LENGTH, layout, RaceSim } from '../src/race/rules';

/** A person: sees late by `lag` frames, holds the hop key for `hold` seconds, and only looks up `care` of the time. */
function run(seed: number, o: { lag?: number; hold?: number; balance?: boolean; care?: number }, hard = 0) {
  const { lag = 14, hold = 0.3, balance = true, care = 0.8 } = o, rng = mulberry(seed + 99), course = layout(mulberry(seed)), s = new RaceSim(course, mulberry(seed + 7), hard), me = s.racers[0]!;
  const past: { lean: number; leanV: number; x: number; z: number }[] = []; let falls = 0, seen = -1, goal = 0, down = 0;
  for (let i = 0; i < 60 * 90 && !me.finished; i++) {
    past.push({ lean: me.lean, leanV: me.leanV, x: me.x, z: me.z }); const p = past[Math.max(0, i - lag)]!;
    if (balance) {
      const k = course.props.findIndex((q) => q.at > p.z && q.at < p.z + 8);
      if (k !== seen) { seen = k; if (rng() < care) goal = LANES.filter((x) => !course.props.some((q) => q.at > p.z && q.at < p.z + 8 && LANES[q.lane] === x)).sort((a, b) => Math.abs(a - p.x) - Math.abs(b - p.x))[0] ?? p.x; }
      const off = Math.max(-0.3, Math.min(0.3, (goal - p.x) * 0.3)) - p.lean - p.leanV * 0.6;
      s.steer(Math.abs(off) < 0.09 ? 0 : Math.sign(off));
    }
    if (me.down > 0) { if (i % 12 === 0) s.press(); } else if (me.held) { down += 1 / 60; if (down >= hold && me.y <= 0) s.release(); } else if (me.y <= 0 && me.awake <= 0 && me.ground > 0.05) { s.press(); down = 0; }
    s.step(1 / 60); falls += s.events.splice(0).filter((e) => e.who === 0 && (e.type === 'trip' || e.type === 'topple')).length;
  }
  return { ...s.result(), falls };
}
const rate = (o: Parameters<typeof run>[1], hard = 0) => { const all = Array.from({ length: 60 }, (_, i) => run(i * 17 + 3, o, hard)), avg = (f: (r: (typeof all)[number]) => number) => +(all.reduce((n, r) => n + f(r), 0) / all.length).toFixed(2); return { win: avg((r) => +r.won), time: avg((r) => r.time), falls: avg((r) => r.falls) }; };

describe('washroom race, on one leg', () => {
  it('always leaves a way through', () => {
    for (let seed = 0; seed < 60; seed++) {
      const at = new Map<number, Set<number>>();
      for (const p of layout(mulberry(seed)).props) at.set(p.at, (at.get(p.at) ?? new Set()).add(p.lane));
      for (const lanes of at.values()) expect(lanes.size).toBeLessThan(LANES.length);
    }
  });
  it('is kind to people who balance, and unkind to people who only hop', () => {
    const good = rate({}), slow = rate({ lag: 22, care: 0.5, hold: 0.2 }), tapper = rate({ hold: 0.06 }), blind = rate({ balance: false }), late = rate({}, 1.4);
    console.info('race', { good, slow, tapper, blind, late });
    expect(good.win).toBeGreaterThan(0.7); expect(slow.win).toBeGreaterThan(0.2); expect(blind.win).toBeLessThan(slow.win); expect(blind.win).toBeLessThan(0.4); expect(late.win).toBeGreaterThan(0.3);
    expect(good.time).toBeGreaterThan(14); expect(good.time).toBeLessThan(32);
  });
  it('gets longer hops from a longer bend, and a fall from too long a one', () => {
    const hop = (hold: number) => { const s = new RaceSim({ props: [], cups: [] }, () => 0.5); s.press(); for (let t = 0; t < hold; t += 1 / 60) s.step(1 / 60); s.release(); for (let i = 0; i < 90; i++) s.step(1 / 60); return s.racers[0]!; };
    expect(hop(0.34).z).toBeGreaterThan(hop(0.03).z + 1); expect(hop(0.03).z).toBeGreaterThan(1); expect(hop(1.7).z).toBeLessThan(0.5);
  });
  it('gets everybody else to the door', () => { const s = new RaceSim(layout(mulberry(4)), mulberry(5)); for (let i = 0; i < 60 * 80; i++) s.step(1 / 60); expect(s.racers.slice(1).every((r) => r.finished > 0 && r.z < LENGTH + 8)).toBe(true); });
});
