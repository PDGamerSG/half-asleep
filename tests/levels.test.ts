import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { dreamStars, examStars, lectureStars, LEVELS, raceStars } from '../src/content/levels';
import { finishLevel, loadProgress, openAll } from '../src/core/save';

beforeEach(() => { const m = new Map<string, string>(); vi.stubGlobal('localStorage', { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }); });
afterEach(() => vi.unstubAllGlobals());

it('has eight levels in order, and days never go backwards', () => {
  expect(LEVELS.map((l) => l.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  LEVELS.forEach((l, i) => { if (i) expect(l.day).toBeGreaterThanOrEqual(LEVELS[i - 1]!.day); });
});
it('opens the next level even with no stars, so nobody gets stuck', () => { finishLevel(1, 0); expect(loadProgress()).toMatchObject({ open: 2 }); });
it('keeps the best stars and never closes a level again', () => {
  finishLevel(3, 3); finishLevel(3, 1); finishLevel(1, 2);
  expect(loadProgress()).toEqual({ open: 4, stars: [2, 0, 3, 0, 0, 0, 0, 0] });
});
it('stops at eight, and can open everything for a visitor in a hurry', () => { finishLevel(8, 1); expect(loadProgress().open).toBe(8); openAll(); expect(loadProgress().open).toBe(8); });
it('gives stars only for getting through', () => {
  expect([lectureStars(false, 100), lectureStars(true, 10), lectureStars(true, 90)]).toEqual([0, 1, 3]);
  expect([1, 2, 3, 4].map(raceStars)).toEqual([3, 2, 0, 0]);
  expect([dreamStars(15, true), dreamStars(44, true), dreamStars(45, false)]).toEqual([3, 1, 0]);
  expect([39, 40, 60, 80].map(examStars)).toEqual([0, 1, 2, 3]);
});
