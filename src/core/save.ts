import type { Day, NightChoice, NoteEntry } from '../contracts';
import { firstLevel, LEVELS } from '../content/levels';

export interface WeekState {
  v: 1; seed: number; day: Day; level: number;
  /** The next lecture starts with him already looking at you. */
  late: boolean;
  notes: NoteEntry[]; nights: NightChoice[][]; lies: string[];
  dreamSeconds: number; slaps: number; bluffsWon: number; daysSurvived: number; thrownOut: number;
  mateHelps: boolean;
}
const KEY = 'half-asleep:week', BEST = 'half-asleep:best';
export const newWeek = (seed = Math.floor(Math.random() * 1e9)): WeekState => ({ v: 1, seed, day: 1, level: 1, late: false, notes: [], nights: [], lies: [], dreamSeconds: 0, slaps: 0, bluffsWon: 0, daysSurvived: 0, thrownOut: 0, mateHelps: true });
export function loadWeek(): WeekState | null {
  try { const w = JSON.parse(localStorage.getItem(KEY) ?? 'null'); return w?.v === 1 && Number.isInteger(w.day) && w.day >= 1 && w.day <= 5 && [w.notes, w.nights, w.lies].every(Array.isArray) ? { ...newWeek(w.seed), ...w, level: LEVELS[(w.level ?? 0) - 1]?.day === w.day ? w.level : firstLevel(w.day) } : null; } catch { return null; }
}
export function saveWeek(w: WeekState | null) { try { if (w) localStorage.setItem(KEY, JSON.stringify(w)); else localStorage.removeItem(KEY); } catch { /* private mode */ } }
export const loadBest = () => { try { return localStorage.getItem(BEST); } catch { return null; } };
export const saveBest = (s: string) => { try { localStorage.setItem(BEST, s); } catch { /* private mode */ } };

const RACE = 'half-asleep.race';
export function loadRaceBest(): number | null { try { const v = Number(localStorage.getItem(RACE)); return v > 5 ? v : null; } catch { return null; } }
export function saveRaceBest(t: number): void { try { localStorage.setItem(RACE, t.toFixed(2)); } catch { /* private window */ } }

/** The best stars on each level. Every level is open from the start. */
const STARS = 'half-asleep:levels';
export function loadStars(): number[] {
  try { const p = JSON.parse(localStorage.getItem(STARS) ?? 'null'); return LEVELS.map((_, i) => Math.min(3, Math.max(0, Number(p?.stars?.[i]) || 0))); } catch { return LEVELS.map(() => 0); }
}
export function finishLevel(n: number, got: number): void {
  const stars = loadStars(); stars[n - 1] = Math.max(stars[n - 1]!, got);
  try { localStorage.setItem(STARS, JSON.stringify({ stars })); } catch { /* private window */ }
}
