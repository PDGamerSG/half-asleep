/**
 * HALF stands up. DEAD does not.
 * Each letter leans on the next like tired people on a bench. Every few seconds the word
 * jolts upright, looks around, and sinks again.
 */
import { h, lerp, s } from './dom';

const SIZE = 230;
const TOP = 206;
const FLOOR = 402;
const CAP = SIZE * 0.72;
const LEAN = [3, 10, 24, 52].map((d) => (d * Math.PI) / 180);
const LAST = LEAN.length - 1;
const DARK = '#10211f';

interface Letter { g: SVGGElement; w: number; a: number; v: number; depth: { el: SVGTextElement; x: number; dy: number }[] }

function measure(ch: string): { left: number; right: number } {
  const g = document.createElement('canvas').getContext('2d');
  if (!g) return { left: 0, right: SIZE * 0.6 };
  g.font = `${SIZE}px 'Bagel Fat One'`;
  const m = g.measureText(ch);
  return { left: -m.actualBoundingBoxLeft, right: m.actualBoundingBoxRight };
}

/** Letter whose origin is its bottom-right corner, so it can topple about it. */
function letter(ch: string, face: string, side: string): Letter {
  const box = measure(ch);
  const t = (dy: number, fill: string, stroke: string, width: number) => {
    const el = s('text', { x: -box.right, y: dy, fill, stroke, 'stroke-width': width, 'stroke-linejoin': 'round' });
    el.textContent = ch;
    return el;
  };
  const layers = [t(14, DARK, DARK, 20), t(10, side, side, 3), t(5, side, side, 3)];
  const depth = layers.map((el) => ({ el, x: -box.right, dy: Number(el.getAttribute('y')) }));
  return { g: s('g', {}, ...layers, t(0, face, side, 0)), w: box.right - box.left, a: 0, v: 0, depth };
}

/** Positions of the toppled letters: each corner rests on the neighbour's back. */
function settle(letters: Letter[], left: number, squash: number): number {
  let x = left;
  let prev = 0;
  letters.forEach((l, i) => {
    x += (l.w * Math.cos(l.a) + l.w * Math.sin(l.a) * Math.tan(Math.min(prev, 1.2))) * 0.985 + (i ? (i === LAST ? -14 * Math.sin(l.a) : 7) : 0);
    prev = l.a;
    // The thickness always falls straight down, whichever way the letter has.
    for (const d of l.depth) {
      d.el.setAttribute('x', (d.x + d.dy * Math.sin(l.a)).toFixed(1));
      d.el.setAttribute('y', (d.dy * Math.cos(l.a)).toFixed(1));
    }
    l.g.setAttribute('transform', `translate(${x.toFixed(1)} ${FLOOR}) scale(1 ${squash.toFixed(4)}) rotate(${((l.a * 180) / Math.PI).toFixed(2)})`);
  });
  return x;
}

export interface Wordmark { el: HTMLElement; stop(): void }

export function createWordmark(still: boolean): Wordmark {
  const half = [...'HALF'].map((c) => letter(c, 'url(#ha-ruled)', '#c9ab6a'));
  const sleepy = [...'DEAD'].map((c) => letter(c, '#ff9e7a', '#c45c41'));
  sleepy.forEach((l, i) => { l.a = LEAN[i]; });
  const right = settle(sleepy, 20, 1) + CAP + 24;

  const halfWidth = half.reduce((n, l) => n + l.w + 7, 0);
  let x = Math.max(20, (right - halfWidth) * 0.36);
  for (const l of half) {
    x += l.w;
    l.g.setAttribute('transform', `translate(${x.toFixed(1)} ${TOP})`);
    x += 7;
  }

  const pattern = s('pattern', { id: 'ha-ruled', width: 40, height: 25, patternUnits: 'userSpaceOnUse', y: 6 },
    s('rect', { width: 40, height: 25, fill: '#fbf5e2' }), s('rect', { width: 40, height: 2.6, y: 20, fill: '#8ea2e6' }));
  const svg = s('svg', { viewBox: `0 0 ${right.toFixed(0)} ${FLOOR + 34}`, role: 'img', 'aria-label': 'Halfdead' },
    s('defs', {}, pattern), s('g', {}, ...half.map((l) => l.g)), s('g', {}, ...[...sleepy].reverse().map((l) => l.g)));

  let raf = 0;
  let last = performance.now();
  let clock = 0;
  const frame = (now: number) => {
    const dt = Math.min(0.04, (now - last) / 1000);
    last = now;
    clock += dt;
    const beat = clock % 8.6;
    const breath = Math.sin((clock * Math.PI * 2) / 4.6);
    sleepy.forEach((l, i) => {
      const awake = beat > 7.1 && beat < 8.1 - (LAST - i) * 0.05;
      const target = awake ? 0 : LEAN[i] + (breath * 0.011 * i * (i === LAST ? 0.3 : 1));
      const k = awake ? 190 : 5 + i * 0.4, damp = awake ? 15 : 3.6;
      l.v += ((target - l.a) * k - l.v * damp) * dt;
      l.a += l.v * dt;
      if (l.a > LEAN[i] + 0.06) { l.a = LEAN[i] + 0.06; l.v *= -0.25; }
    });
    settle(sleepy, 20, lerp(1, 1 + breath * 0.012, 1));
    raf = requestAnimationFrame(frame);
  };
  if (!still) raf = requestAnimationFrame(frame);
  return { el: h('h1', { class: 'wordmark' }, svg), stop: () => cancelAnimationFrame(raf) };
}
