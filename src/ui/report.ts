/** The day's notebook page, checked and returned. */
import type { DayReport } from '../contracts';
import { h } from './dom';
import { starRow } from './levelclear';
import { copyText, faces, faceText } from './share';
import { notesSvg } from './handwriting';
import { button, type Layer } from './layer';

const duration = (sec: number): string => (sec < 60 ? `${Math.round(sec)} s` : `${Math.floor(sec / 60)} min ${Math.round(sec % 60)} s`);

function remarks(r: DayReport): string[] {
  const out: string[] = [];
  if (!r.survived) out.push(r.reason || 'Left the room before the lecture did.');
  if (r.heardPct >= 85) out.push('Suspiciously complete. Who wrote this?');
  else if (r.heardPct >= 60) out.push('Legible. I am as surprised as you.');
  else if (r.heardPct >= 35) out.push('Starts as notes. Ends as weather.');
  else out.push('This is a drawing of a hill.');
  if (r.dreamSeconds > 25) out.push('You talk in your sleep. You were also wrong in your sleep.');
  if (r.slaps >= 6) out.push('Please stop hitting my student.');
  if (r.bluffs > 0) out.push(r.bluffs > 1 ? 'Confident. Wrong. Confident again.' : 'One good lie. I counted.');
  if (r.suspicionPeak > 0.85 && r.survived) out.push('I know. You know I know.');
  return out.slice(0, 3);
}

export function report(layer: Layer, r: DayReport, canSkip: boolean): Promise<'next' | 'exam'> {
  return new Promise((resolve) => {
    const stat = (k: string, v: string) => h('tr', {}, h('th', { scope: 'row' }, k), h('td', {}, v));
    const pct = Math.round(r.heardPct);
    const leave = (to: 'next' | 'exam') => { void page.close(); resolve(to); };
    const next = button(r.level ? 'Next level' : 'Tomorrow', () => leave('next'), 'btn', 'Enter');
    const status = h('span', { class: 'copied', role: 'status' });
    const copy = async () => { status.textContent = (await copyText(faceText(r))) ? 'Copied.' : 'This browser said no.'; };
    const face = h('div', { class: 'my-face' }, h('code', { 'aria-label': 'Your face, one per fact' }, faces(r.notes)), button('Copy my face', () => void copy(), 'btn plain'), status);
    const page = layer.open('report dim', `${r.dayName} report`, [
      h('div', { class: 'sheet report-sheet' },
        h('header', {}, r.level ? h('p', { class: 'level-tag' }, `Level ${r.level} of 8 `, starRow(r.stars ?? 0)) : null, h('h2', {}, r.lectureTitle), h('p', {}, r.survived ? `${r.dayName}. You stayed until the bell.` : `${r.dayName}. You did not stay until the bell.`),
          h('div', { class: 'score', role: 'img', 'aria-label': `${pct} percent heard` }, h('b', {}, String(pct)), h('span', {}, '100'))),
        h('div', { class: 'report-notes' }, notesSvg(r.notes, 440, { minLines: 10 })),
        h('div', { class: 'report-side' },
          h('table', {}, h('tbody', {}, stat('Lecture heard', `${pct}%`), stat('Time spent in a dream', duration(r.dreamSeconds)), stat('Slaps, self-inflicted', String(r.slaps)),
            stat('Bluffs that worked', String(r.bluffs)), stat('Closest he got to throwing you out', `${Math.round(r.suspicionPeak * 100)}%`))),
          h('div', { class: 'remarks' }, h('h3', {}, 'Teacher\'s remarks'), ...remarks(r).map((t) => h('p', {}, t))),
          face,
          h('div', { class: 'actions' }, next, canSkip ? button('Skip to Friday\'s exam', () => leave('exam'), 'link') : null)))], next);
    next.focus();
  });
}
