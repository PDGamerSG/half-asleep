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

/** Which levels are open, and the best stars on each. */
const STARS = 'half-asleep:levels';
export interface Progress { open: number; stars: number[] }
export function loadProgress(): Progress {
  try { const p = JSON.parse(localStorage.getItem(STARS) ?? 'null'); return Number.isInteger(p?.open) && Array.isArray(p.stars) ? { open: Math.min(8, Math.max(1, p.open)), stars: p.stars.map((x: unknown) => Number(x) || 0) } : { open: 1, stars: [] }; } catch { return { open: 1, stars: [] }; }
}
function keep(p: Progress) { try { localStorage.setItem(STARS, JSON.stringify(p)); } catch { /* private window */ } }
export function finishLevel(n: number, stars: number): void {
  const p = loadProgress(); for (let i = 0; i < 8; i++) p.stars[i] ??= 0;
  p.stars[n - 1] = Math.max(p.stars[n - 1]!, stars); p.open = Math.min(8, Math.max(p.open, n + 1)); keep(p);
}
export const openAll = (): void => keep({ ...loadProgress(), open: 8 });
