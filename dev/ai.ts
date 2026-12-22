import { createAI, createEyeTracker } from '../src/ai/index';
import { allFacts } from '../src/content/lectures';
import { DATASET } from './ai.dataset';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const facts = allFacts().map((f) => f.fact), ai = createAI(), eyes = createEyeTracker(), lies: string[] = [];
const log = (s: string) => { $('log').textContent = `${s}\n${$('log').textContent}`; };
facts.forEach((f) => $<HTMLSelectElement>('fact').add(new Option(`${f.id}: ${f.question}`, f.id)));
let worst = 0, last = performance.now(), looking = false;
const frame = (t: number) => {
  worst = Math.max(worst * 0.995, t - last); last = t;
  const e = looking ? eyes.read() : null;
  $('status').textContent = `${JSON.stringify(ai.status())} worst frame ${worst.toFixed(0)} ms ${looking ? (e ? `L ${e.lidL.toFixed(2)} R ${e.lidR.toFixed(2)} roll ${e.roll.toFixed(2)}` : 'no face') : ''}`;
  requestAnimationFrame(frame);
};
requestAnimationFrame(frame);
ai.warmUp();
$('ask').onclick = async () => {
  const fact = facts.find((f) => f.id === $<HTMLSelectElement>('fact').value)!, answer = $<HTMLInputElement>('answer').value, t = performance.now();
  const j = await ai.judge({ fact, answer, heard: +$<HTMLInputElement>('heard').value, lies, context: 'class' });
  if (j.verdict === 'bluff') lies.push(answer);
  log(`${answer} -> ${j.verdict} ${j.score.toFixed(2)} ${j.source} ${(performance.now() - t).toFixed(0)} ms\n   ${j.reply}`);
};
$('all').onclick = async () => {
  const n = { r: [0, 0], w: [0, 0], n: [0, 0] }, t = performance.now();
  let count = 0, bluffs = 0;
  for (const f of facts) for (const k of ['r', 'w', 'n'] as const) for (const answer of DATASET[f.id]![k]) {
    const j = await ai.judge({ fact: f, answer, heard: 1, lies: [], context: 'class' });
    n[k][1]!++; count++;
    if (j.verdict === 'bluff') bluffs++;
    if ((j.verdict === 'correct') === (k === 'r')) n[k][0]!++; else log(`  miss (${k}) ${f.id}: ${answer} ${j.score.toFixed(2)}`);
  }
  log(`${JSON.stringify(n)} bluffs ${bluffs}, ${((performance.now() - t) / count).toFixed(1)} ms each, ${JSON.stringify(ai.status())}`);
};
$('eyes').onclick = async () => { looking = await eyes.start(); log(`webcam ${looking}`); };
