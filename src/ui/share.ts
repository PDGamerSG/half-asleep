/** Text you can paste into a group chat at 8:51 AM. */
import type { DayReport, NoteEntry } from '../contracts';

const face = (heard: number): string => (heard > 0.8 ? 'o_o' : heard > 0.35 ? 'o_-' : '-_-');
export const faces = (notes: NoteEntry[]): string => notes.map((n) => face(n.heard)).join(' ');

const count = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

export function faceText(r: DayReport, daily: boolean): string {
  const day = daily ? `daily lecture ${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}` : r.dayName;
  return `HALF-ASLEEP, ${day}: ${faces(r.notes)}\n${Math.round(r.heardPct)}% heard, ${count(r.slaps, 'slap', 'slaps')}, ${count(r.bluffs, 'lie', 'lies')} believed\n${location.origin}`;
}

export async function copyText(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}
