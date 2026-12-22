/** Five ways a week can end. Each one is a different piece of paper. */
import type { EndingInfo } from '../contracts';
import { ENDINGS, type EndingCopy } from './ending-copy';
import { art, h, s } from './dom';
import { button, type Layer } from './layer';
import { copyText as copy } from './share';
import { drawShareCard, shareText } from './sharecard';
import { RED_RING } from './exam';

const p = (text: string) => h('p', {}, text);
const grade = (e: EndingInfo) => h('div', { class: 'ring', role: 'img', 'aria-label': `Grade ${e.grade}` }, art(RED_RING), h('b', {}, e.grade), h('span', {}, `${Math.round(e.examPct)}%`));

const stats = (e: EndingInfo): [string, string][] => [
  ['Exam', `${Math.round(e.examPct)}%${e.homework ? `, ${e.homework} of it for assignments` : ''}`], ['Hours slept this week', String(e.totalSleepBlocks * 2)], ['Class time spent dreaming', `${Math.round(e.dreamSeconds)} s`],
  ['Self-slaps', String(e.slaps)], ['Bluffs believed', String(e.bluffsWon)], ['Lectures survived', `${e.daysSurvived} of 4`],
];
const table = (e: EndingInfo) => h('table', {}, h('tbody', {}, ...stats(e).map(([k, v]) => h('tr', {}, h('th', { scope: 'row' }, k), h('td', {}, v)))));

/** Notice board: the merit list, with you written at the top. */
function topper(e: EndingInfo, c: EndingCopy): HTMLElement {
  const others = ['Ananya R.', 'Rohit (asleep)', 'Ananya S.', 'The other Rohit'];
  return h('div', { class: 'doc merit' }, h('i', { class: 'pin a' }), h('i', { class: 'pin b' }), h('p', { class: 'letterhead' }, 'Notice. Merit list, surprise examination'), h('h2', {}, c.title),
    h('ol', { class: 'ranks' }, h('li', { class: 'you' }, h('span', {}, 'Yuo'), h('b', {}, `${Math.round(e.examPct)}`)),
      ...others.map((n, i) => h('li', {}, h('span', {}, n), h('b', {}, String(Math.max(3, Math.round(e.examPct - 6 - i * 7 - (i > 2 ? 19 : 0)))))))),
    ...c.body.map(p), table(e));
}

/** An award with a border, a seal and no meaning. */
function larper(e: EndingInfo, c: EndingCopy): HTMLElement {
  const points = Array.from({ length: 48 }, (_, i) => { const a = (i / 48) * Math.PI * 2, r = i % 2 ? 50 : 43; return `${(60 + Math.cos(a) * r).toFixed(1)},${(60 + Math.sin(a) * r).toFixed(1)}`; }).join(' ');
  const seal = s('svg', { class: 'seal', viewBox: '0 0 120 170', 'aria-hidden': 'true' }, s('path', { d: 'M36 92L24 164L45 150L58 168L62 96L66 168L78 150L98 164L84 92Z', fill: '#a01f1a' }),
    s('polygon', { points, fill: '#e0312b' }), s('circle', { cx: 60, cy: 60, r: 33, fill: 'none', stroke: '#f6f0dc', 'stroke-width': 2.5 }), s('path', { d: 'M40 58Q50 50 58 58M64 60Q72 66 82 60M46 74Q62 86 78 70', fill: 'none', stroke: '#f6f0dc', 'stroke-width': 4, 'stroke-linecap': 'round' }));
  return h('div', { class: 'doc award' }, h('p', { class: 'letterhead' }, 'The Department of Sounding Right'), h('h2', {}, c.title), ...c.body.map(p),
    h('p', { class: 'signed' }, h('span', {}, `Awarded for ${e.bluffsWon} successful ${e.bluffsWon === 1 ? 'lie' : 'lies'} and a grade of ${e.grade}`)), table(e), seal);
}

/** Typed on office letterhead, stamped by somebody enjoying it. */
function dean(e: EndingInfo, c: EndingCopy): HTMLElement {
  return h('div', { class: 'doc letter' }, h('p', { class: 'letterhead' }, 'Office of the Dean', h('small', {}, 'Ref. SLEEP/8AM/61   Copy to: parents, hostel, the desk')), h('h2', {}, `Subject: ${c.title}`), ...c.body.map(p),
    h('p', { class: 'yours' }, 'Yours, fully awake,'), h('p', { class: 'sign' }, 'The Dean'), h('div', { class: 'stamp' }, 'BRING PARENT'), table(e));
}

/** A marksheet where every number is doing its best. */
function scraped(e: EndingInfo, c: EndingCopy): HTMLElement {
  return h('div', { class: 'doc marksheet' }, h('p', { class: 'letterhead' }, 'Statement of marks'), h('h2', {}, c.title), h('div', { class: 'marks-row' }, table(e), grade(e)), ...c.body.map(p),
    h('p', { class: 'fine' }, 'This marksheet is valid only if nobody looks at it closely.'));
}

/** Nothing on the page but the answer. */
function rested(e: EndingInfo, c: EndingCopy): HTMLElement {
  return h('div', { class: 'doc quiet' }, ...c.body.map(p), h('p', { class: 'fine' }, `${e.totalSleepBlocks * 2} hours of sleep. ${Math.round(e.examPct)}% in the exam. ${e.slaps ? `${e.slaps} slaps, from habit.` : 'No slaps.'}`));
}

const DOCS = { topper, larper, dean, scraped, rested };

export function ending(layer: Layer, e: EndingInfo): Promise<'again' | 'title'> {
  return new Promise((resolve) => {
    const words = ENDINGS[e.id];
    const card = drawShareCard(e);
    card.setAttribute('role', 'img');
    card.setAttribute('aria-label', `Share card: ${words.title}, grade ${e.grade}`);
    const status = h('p', { class: 'share-status', role: 'status' });
    const blob = () => new Promise<Blob>((ok, no) => card.toBlob((b) => (b ? ok(b) : no(new Error('no image'))), 'image/png'));
    const download = async () => {
      const url = URL.createObjectURL(await blob());
      h('a', { href: url, download: `half-asleep-${e.id}.png` }).click();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      status.textContent = 'Saved. Frame it.';
    };
    const copyImage = async () => {
      try {
        // Safari needs the promise itself, not the awaited blob.
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob() })]);
        status.textContent = 'Image copied.';
      } catch { await download(); }
    };
    const copyText = async () => {
      status.textContent = (await copy(shareText(e))) ? 'Text copied.' : 'This browser will not let me copy. Relatable.';
    };
    const leave = (to: 'again' | 'title') => { void page.close(); resolve(to); };
    const again = button(e.id === 'rested' ? 'Do it wrong again' : 'Repeat the week', () => leave('again'), 'btn');
    const page = layer.open(`ending end-${e.id}`, words.title, [h('div', { class: 'ending-grid' }, DOCS[e.id](e, words),
      h('div', { class: 'share' }, h('div', { class: 'share-card' }, card),
        h('div', { class: 'actions' }, button('Copy image', () => void copyImage(), 'btn plain'), button('Download', () => void download(), 'btn plain'), button('Copy text', () => void copyText(), 'btn plain')), status,
        h('div', { class: 'actions main' }, again, button('Title screen', () => leave('title'), 'btn plain'))))], again);
    again.focus({ preventScroll: true });
  });
}
