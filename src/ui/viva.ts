/** The professor points at you. Then he decides. */
import type { Judgement, QuestionPrompt } from '../contracts';
import { art, guardInput, h, held, rng } from './dom';
import { notesSvg } from './handwriting';
import { button, dismissed, type Layer } from './layer';

const SLATE = 'polygon(0 1.5%,1.200% 0,38% .4%,99% 0,100% 2%,99.700% 61%,96.500% 66%,97.200% 71%,92% 78%,90.500% 85%,84% 89%,82.500% 95%,77% 100%,2% 99.600%,0 97%,.4% 40%)';

export function ask(layer: Layer, q: QuestionPrompt): Promise<string> {
  return new Promise((resolve) => {
    const order = rng(q.fact.id), options = [q.fact.answers[0]!, ...q.fact.wrong].map((t) => ({ t, r: order() })).sort((a, b) => a.r - b.r).map((o) => o.t);
    const choices = h('div', { class: 'choices', role: 'group', 'aria-label': 'Possible answers' }, ...options.map((t, i) => h('button', { type: 'button', onclick: () => end(t) }, h('kbd', {}, String(i + 1)), t)));
    const input = h('input', { type: 'text', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', maxlength: 160, 'aria-label': 'Your answer', placeholder: 'Or type your own answer. Bluffing is allowed.' });
    const bar = h('i', {}), secs = h('b', {}, String(Math.ceil(q.seconds)));
    let done = false;
    const end = (text: string) => {
      if (done) return;
      done = true;
      clearInterval(timer);
      void page.close();
      resolve(text);
    };
    const form = h('form', { class: 'answer', onsubmit: (e: Event) => { e.preventDefault(); if (input.value.trim()) end(input.value.trim()); else input.focus(); } },
      input, h('button', { class: 'btn', type: 'submit' }, h('span', {}, 'Answer'), h('kbd', {}, 'Enter')));
    const useless = q.heard < 0.6;
    const page = layer.open('ask', 'The professor is asking you a question', [
      h('div', { class: 'viva' },
        h('div', { class: 'slate' }, h('div', { class: 'slate-face', style: `clip-path:${SLATE}` },
          h('p', { class: 'you' }, 'You. Yes, you. Stand up.'),
          h('h2', {}, q.fact.question),
          h('div', { class: 'timer', role: 'timer' }, bar, secs))),
        choices,
        h('div', { class: 'viva-low' },
          h('div', { class: 'scrap' }, h('span', {}, useless ? 'Your notes on this:' : 'Your notes, for once:'),
            notesSvg([{ factId: q.fact.id, text: q.fact.note, heard: q.heard, done: true }], 330, { size: 20, pitch: 27, minLines: 2 }),
            useless ? h('small', {}, 'Not helpful. Bluff with confidence.') : null),
          form)),
    ]);
    guardInput(input);
    // 1, 2 and 3 choose. Any letter starts typing, unless that key was already down for an eyelid.
    const stuck = new Set(held), born = performance.now();
    page.el.addEventListener('keyup', (e) => stuck.delete(e.code));
    page.el.addEventListener('keydown', (e) => {
      if (e.target === input || e.repeat || stuck.has(e.code) || e.metaKey || e.ctrlKey || performance.now() - born < 350) return;
      const n = Number(e.key);
      if (e.key.length === 1 && n >= 1 && n <= options.length) { e.preventDefault(); end(options[n - 1]!); } else if (/^[a-z]$/i.test(e.key) && (!'qpwob'.includes(e.key.toLowerCase()) || performance.now() - born > 2500)) input.focus();
    });
    const shrink = bar.animate([{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], { duration: q.seconds * 1000, fill: 'forwards' });
    // He waits if you look away: the clock only runs while this tab is visible.
    let left = q.seconds, last = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      if (document.hidden) { shrink.pause(); last = now; return; }
      if (shrink.playState === 'paused') { last = now; shrink.play(); }
      left -= (now - last) / 1000;
      last = now;
      secs.textContent = String(Math.max(0, Math.ceil(left)));
      page.el.classList.toggle('hurry', left < 6);
      if (left <= 0) end(input.value.trim()); // whatever you got out in time counts
    }, 200);
  });
}

const MARKS: Record<Judgement['verdict'], { word: string; mark: string; tone: string }> = {
  correct: { word: 'CORRECT', tone: 'good', mark: '<svg viewBox="0 0 120 90"><path d="M8 50Q24 60 38 82Q56 34 112 6"/></svg>' },
  bluff: { word: 'NICE BLUFF', tone: 'so-so', mark: '<svg viewBox="0 0 120 90"><path d="M8 50Q24 60 38 82Q56 34 112 6M52 68L98 50"/></svg>' },
  caught: { word: 'CAUGHT', tone: 'bad', mark: '<svg viewBox="0 0 120 90"><path d="M22 10Q60 44 98 82M100 8Q56 40 20 84"/></svg>' },
};
const SOURCE: Record<Judgement['source'], string> = { llm: 'Judged live by the AI professor', embedding: 'Judged by meaning, on this device', rules: 'Judged by the answer key' };

export async function verdict(layer: Layer, j: Judgement): Promise<void> {
  const m = MARKS[j.verdict];
  const page = layer.open(`verdict ${m.tone}`, `${m.word}. ${j.reply}`, [
    h('div', { class: 'verdict-sheet sheet ruled' }, art(m.mark, 'pen-mark'), h('div', { class: 'stamp' }, m.word),
      h('blockquote', {}, j.reply), h('p', { class: 'source' }, SOURCE[j.source]),
      button('Sit down', () => undefined, 'btn plain', 'Enter'))]);
  // A spoken reply needs time to arrive and to finish.
  await dismissed(page.el, j.voice ? 4000 + j.reply.length * 80 : 2600 + j.reply.length * 45, 500);
  await page.close();
}
