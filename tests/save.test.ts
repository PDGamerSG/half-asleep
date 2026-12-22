import { afterEach, expect, it, vi } from 'vitest';
import { loadWeek, newWeek } from '../src/core/save';

const stored = (v: unknown) => vi.stubGlobal('localStorage', { getItem: () => (typeof v === 'string' ? v : JSON.stringify(v)) });
afterEach(() => vi.unstubAllGlobals());

it('ignores a damaged save instead of starting a broken week', () => {
  for (const bad of ['{', 'null', { v: 1, day: 3 }, { ...newWeek(1), day: 2.5 }, { ...newWeek(1), day: 9 }, { ...newWeek(1), v: 0 }, { ...newWeek(1), notes: {} }]) { stored(bad); expect(loadWeek()).toBeNull(); }
});
it('loads a good save and fills in what an older one lacks', () => {
  const { mateHelps: _, ...old } = { ...newWeek(7), day: 4 as const };
  stored(old); expect(loadWeek()).toEqual({ ...newWeek(7), day: 4, level: 6 });
});
