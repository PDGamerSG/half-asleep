/** Friday. Open book. The book is yours, which is the problem. */
import type { ExamAnswer, ExamItem, Judgement, NoteEntry } from '../contracts';
import { LECTURES } from '../content/lectures';
import { art, guardInput, h, wait } from './dom';
import { notesSvg } from './handwriting';
import { button, type Layer } from './layer';

const TICK = '<svg viewBox="0 0 120 90"><path d="M8 50Q24 60 38 82Q56 34 112 6"/></svg>';
const CROSS = '<svg viewBox="0 0 120 90"><path d="M22 10Q60 44 98 82M100 8Q56 40 20 84"/></svg>';
const HALF_TICK = '<svg viewBox="0 0 120 90"><path d="M8 50Q24 60 38 82Q56 34 112 6M52 68L98 50"/></svg>';
export const RED_RING = '<svg viewBox="0 0 200 150" preserveAspectRatio="none"><path pathLength="1" d="M150 14Q86 -4 36 34T30 122Q92 164 158 124T166 30Q140 8 92 12"/></svg>';
const MARKS_EACH = 5;

export function exam(layer: Layer, items: ExamItem[], judge: (item: ExamItem, answer: string) => Promise<Judgement>, notes: NoteEntry[]): Promise<ExamAnswer[]> {
  return new Promise((resolve) => {
    const answers: ExamAnswer[] = [];
    const book = h('div', { class: 'book', tabindex: '0', 'aria-label': 'Your notebook' });
    const sections = new Map<string, HTMLElement>();
    for (const lec of LECTURES) {
      const own = notes.filter((n) => lec.facts.some((f) => f.id === n.factId));
      const part = h('div', { class: 'book-part' }, h('h3', {}, `${lec.dayName.slice(0, 3)}, ${lec.title}`),
        own.length ? notesSvg(own, 440, { size: 20, pitch: 26 }) : h('p', { class: 'absent' }, 'No notes. You were not there, or not awake.'));
      sections.set(lec.id, part);
      book.append(part);
    }
    const desk = h('div', { class: 'paper-body' });
    const tally = h('ol', { class: 'tally', 'aria-hidden': 'true' }, ...items.map((_, i) => h('li', {}, String(i + 1))));
    const page = layer.open('exam', 'Friday exam', [h('div', { class: 'exam-desk' },
      h('div', { class: 'sheet exam-book' }, h('p', { class: 'cover' }, 'Open book. This is the book.'), book),
      h('div', { class: 'sheet exam-paper' },
        h('header', {}, h('h2', {}, 'Surprise examination'), h('p', {}, `Answer all ${items.length} questions. ${MARKS_EACH} marks each. Spelling is forgiven. Sleeping is not.`), tally),
        desk))]);

    const total = () => answers.reduce((n, a) => n + Math.round(a.judgement.score * MARKS_EACH), 0);

    const question = (i: number) => {
      const item = items[i];
      const input = h('input', { type: 'text', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', maxlength: 160, 'aria-label': 'Your answer', placeholder: 'Write here' });
      const submit = h('button', { type: 'submit', class: 'btn' }, h('span', {}, 'Hand it in'), h('kbd', {}, 'Enter'));
      const skip = button('Leave it blank', () => void grade(''), 'btn plain');
      const row = h('div', { class: 'actions' }, submit, skip);
      const result = h('div', { class: 'result', 'aria-live': 'polite' });
      const form = h('form', { class: 'question', onsubmit: (e: Event) => { e.preventDefault(); if (input.value.trim()) void grade(input.value.trim()); else input.focus(); } },
        h('p', { class: 'q-no' }, `Question ${i + 1}`), h('h3', {}, item.fact.question), h('div', { class: 'answer-line' }, input), result, row);
      desk.replaceChildren(form);
      guardInput(input, 150);
      input.focus({ preventScroll: true });
      const part = sections.get(item.lecture);
      for (const s of sections.values()) s.classList.toggle('open', s === part);
      if (part) book.scrollTo({ top: part.offsetTop - 12, behavior: layer.still ? 'auto' : 'smooth' });

      let sent = false;
      const grade = async (answer: string) => {
        if (sent) return;
        sent = true;
        input.readOnly = true;
        row.remove();
        result.replaceChildren(h('p', { class: 'marking' }, answer ? 'Marking' : 'Blank. Bold.'));
        const [j] = await Promise.all([
          answer ? judge(item, answer).catch((): Judgement => ({ score: 0, verdict: 'caught', reply: 'I could not read this.', source: 'rules' })) : Promise.resolve<Judgement>({ score: 0, verdict: 'caught', reply: 'An honest answer. No marks for honesty.', source: 'rules' }),
          wait(layer.still ? 100 : 650)]);
        if (j.verdict === 'caught' && j.score < 0.3) j.score = 0; // no pity marks for noise
        answers.push({ item, answer, judgement: j });
        const got = Math.round(j.score * MARKS_EACH);
        tally.children[i].className = got >= 3 ? 'ok' : got ? 'part' : 'no';
        const more = button(i + 1 < items.length ? 'Next question' : 'Put the pen down', () => (i + 1 < items.length ? question(i + 1) : final()), 'btn', 'Enter');
        result.replaceChildren(art(got >= 3 ? TICK : got ? HALF_TICK : CROSS, 'pen-mark'),
          h('b', { class: 'got' }, `${got}/${MARKS_EACH}`), h('p', { class: 'red' }, j.reply), got < MARKS_EACH ? h('p', { class: 'model' }, `Expected: ${item.fact.answers[0]}`) : '');
        form.append(h('div', { class: 'actions' }, more));
        more.focus({ preventScroll: true });
      };
    };

    const final = () => {
      const max = items.length * MARKS_EACH;
      const sum = total();
      const pct = max ? Math.round((sum / max) * 100) : 0;
      const num = h('b', {}, '0');
      const done = button('Collect the result', () => { void page.close(); resolve(answers); }, 'btn', 'Enter');
      desk.replaceChildren(h('div', { class: 'final' },
        h('div', { class: 'ring', role: 'img', 'aria-label': `${sum} out of ${max}` }, art(RED_RING), num, h('span', {}, `out of ${max}`)),
        h('p', { class: 'red' }, pct >= 85 ? 'Excellent. I checked twice.' : pct >= 60 ? 'Good. You were awake for some of this.' : pct >= 33 ? 'Pass. Do not make eye contact with me.' : 'The sheet was very clean. I will say that.'), done));
      done.focus({ preventScroll: true });
      const t0 = performance.now(), length = layer.still ? 1 : 1500;
      const count = (now: number) => {
        const t = Math.min(1, Math.max(0, (now - t0) / length));
        num.textContent = String(Math.round(sum * (1 - (1 - t) ** 3)));
        if (t < 1) requestAnimationFrame(count);
      };
      requestAnimationFrame(count);
    };
    if (items.length) question(0); else final();
  });
}
