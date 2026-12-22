/** Opens every screen with believable data. `?s=name` opens one and hides the buttons. */
import type { DayReport, EndingId, EndingInfo, ExamItem, HudState, Judgement, NoteEntry } from '../src/contracts';
import { LECTURES, allFacts } from '../src/content/lectures';
import { createUI } from '../src/ui';

const ui = createUI(document.getElementById('ui')!);
const HEARD = [1, 0.95, 0.55, 0.3, 0.75, 0.1];
const notesFor = (day: number): NoteEntry[] => LECTURES[day - 1].facts.map((f, i) => ({ factId: f.id, text: f.note, heard: HEARD[(i + day - 1) % 6], done: true }));
const verdicts: Record<string, Judgement> = {
  correct: { score: 1, verdict: 'correct', reply: 'Correct. I will be checking your pulse later.', source: 'embedding' },
  bluff: { score: 0.4, verdict: 'bluff', reply: 'That is not what I said. But you said it with your whole chest, so sit down.', source: 'llm' },
  caught: { score: 0, verdict: 'caught', reply: 'The Moon does not have a syllabus. Neither, it appears, do you.', source: 'llm' },
};
const rep: DayReport = { day: 1, dayName: 'Monday', lectureTitle: 'Physics: Falling', survived: true, reason: '', heardPct: 61, dreamSeconds: 34, slaps: 7, bluffs: 1, suspicionPeak: 0.88, notes: notesFor(1) };
const ends: Record<EndingId, Partial<EndingInfo>> = {
  topper: { grade: 'A+', examPct: 94, totalSleepBlocks: 9, slaps: 11 }, larper: { grade: 'B', examPct: 58, bluffsWon: 5 }, dean: { grade: 'F', examPct: 12, daysSurvived: 1 },
  scraped: { grade: 'D', examPct: 34 }, rested: { grade: 'A', examPct: 88, totalSleepBlocks: 16, slaps: 0, dreamSeconds: 0, bluffsWon: 0 },
};
const items: ExamItem[] = allFacts().filter((_, i) => i % 4 === 1).map(({ fact, lecture }, i) => ({ fact, lecture, heard: HEARD[i % 6] }));

let mode: HudState['mode'] = 'class';
let raf = 0;
let steps = false;
let side: number | null = null;
function runHud(still?: number): void {
  cancelAnimationFrame(raf);
  ui.showHud(true);
  const t0 = performance.now();
  const lec = LECTURES[0];
  const notes: NoteEntry[] = [];
  const loop = (now: number) => {
    const t = still ?? Math.max(0, now - t0) / 1000;
    const k = Math.min(5, Math.floor(t / 7));
    const attention = [1, 1, 0.55, 0.12, 0.8, 0.3][k] + Math.sin(t) * 0.08;
    if (still !== undefined && !notes.length) notes.push(...notesFor(1).slice(0, 5));
    if (still === undefined && notes.length <= k) {
      if (notes.length) { const p = notes[notes.length - 1]; p.done = true; p.heard = [1, 1, 0.55, 0.12, 0.8, 0.3][k - 1]; }
      notes.push({ factId: lec.facts[k].id, text: lec.facts[k].note, heard: 0, done: false });
    }
    const strain = (t * 0.16) % 1.25;
    ui.hud({
      lidL: 0.9 - Math.min(1, strain) * 0.5, lidR: 0.5 + Math.sin(t) * 0.4, strainL: Math.min(1, strain), strainR: 0.3, crampL: strain > 1, crampR: false,
      neck: Math.sin(t * 0.9) * 0.9, sleepiness: 0.5 + Math.sin(t * 0.3) * 0.45, suspicion: 0.5 - Math.cos(t * 0.35) * 0.45, slapReady: (t * 0.3) % 1.2,
      timeLeft: 54 - t, progress: (t % 54) / 54, profState: Math.sin(t * 0.35) > 0.5 ? 'staring' : 'lecturing', caption: lec.facts[k].line, heardNow: attention, notes, mode,
      dreamDepth: 0.4, doorBearing: Math.sin(t * 0.6) * 1.6, doorDistance: 31 - (t % 30), day: 1,
      reveal: { neck: !steps || t > 3, slap: !steps || t > 6, notes: !steps || t > 1.5 }, ...(side === null ? {} : { profX: side }),
    } as HudState);
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);
}

const log = (v: unknown) => console.log('result', JSON.stringify(v));
const show: Record<string, () => unknown> = {
  title: () => ui.title({ hasSave: false, saveDay: null, best: null }).then(log),
  titleSave: () => ui.title({ hasSave: true, saveDay: 3, best: 'B+, one bluff, eleven slaps' }).then(log),
  howTo: () => ui.howTo().then(log),
  hud: () => { mode = 'class'; runHud(); },
  hudFull: () => { mode = 'class'; runHud(5.5); },
  dream: () => { mode = 'dream'; runHud(); },
  fakeWake: () => { mode = 'fakeWake'; runHud(); },
  monday: () => { steps = true; mode = 'class'; runHud(); },
  left: () => { side = -2; mode = 'class'; runHud(5.5); },
  toasts: () => { for (const [t, tone] of [['Your eyes stay open by themselves. Suspicious. Click what is wrong here.', 'info'], ['He can only see your LEFT eye. Open that one.', 'bad'], ['Elbow. You owe them.', 'good'], ['Forehead, meet desk.', 'bad']] as const) ui.toast(t, tone); },
  toast: () => { ui.toast('He is looking', 'bad'); ui.toast('Elbow received', 'good'); },
  dayCard: () => ui.dayCard(LECTURES[2]).then(log),
  monCard: () => ui.dayCard(LECTURES[0]).then(log),
  night: () => ui.night(2, 'Tuesday').then(log),
  ask: () => ui.ask({ fact: LECTURES[0].facts[3], heard: 0.2, seconds: 20 }).then(log),
  correct: () => ui.verdict(verdicts.correct).then(log),
  bluff: () => ui.verdict(verdicts.bluff).then(log),
  caught: () => ui.verdict(verdicts.caught).then(log),
  report: () => ui.report(rep, true).then(log),
  thursday: () => ui.report({ ...rep, day: 4, dayName: 'Thursday' }, false).then(log),
  mondayNight: () => ui.report(rep, true).then(() => ui.night(2, 'Tuesday')).then(log),
  exam: () => ui.exam(items, async (_i, a) => verdicts[a.length > 14 ? 'correct' : a.length > 6 ? 'bluff' : 'caught'], [1, 2, 4].flatMap(notesFor)).then(log),
  pause: () => ui.pause().then(log),
};
for (const id of Object.keys(ends) as EndingId[]) {
  show[id] = () => ui.ending({ id, grade: 'C', examPct: 50, totalSleepBlocks: 4, dreamSeconds: 87, slaps: 19, bluffsWon: 3, daysSurvived: 4, ...ends[id] }).then(log);
}
ui.onSettings((s) => console.log('settings', JSON.stringify(s)));
ui.onTouchKey((k, d) => console.log('touch', k, d));

const nav = document.getElementById('bench')!;
const only = new URLSearchParams(location.search).get('s');
if (only) { nav.remove(); for (const s of only.split(',')) show[s]?.(); }
else for (const [name, run] of Object.entries(show)) {
  const b = document.createElement('button');
  b.textContent = name;
  b.onclick = () => run();
  nav.append(b);
}
