/**
 * Your handwriting. One pen, three uses: the live notebook, the static pages, and the share card.
 * Awake, it is neat. As `ruin` rises the line slides downhill, letters distort,
 * and in the end the pen gives up on letters and drags across the page.
 */
import { clamp, h, rng, s } from './dom';
import type { NoteEntry } from '../contracts';

export interface Glyph { ch: string; x: number; y: number; rot: number; skew: number; sx: number; sy: number }
export interface PenBox { left: number; right: number; top: number; pitch: number; size: number; maxLines?: number }

const widths = new Map<string, number>();
let ruler: CanvasRenderingContext2D | null = null;
const FACE = "Kalam, 'Familjen Grotesk Variable', sans-serif";

/** Forget widths measured before the font arrived. */
export const resetMetrics = (): void => widths.clear();

function charWidth(ch: string): number {
  let w = widths.get(ch);
  if (w === undefined) {
    ruler ??= document.createElement('canvas').getContext('2d');
    if (!ruler) return 0.5;
    ruler.font = `100px ${FACE}`;
    w = ruler.measureText(ch).width / 100;
    widths.set(ch, w);
  }
  return w;
}
const textWidth = (t: string): number => [...t].reduce((n, c) => n + charWidth(c), 0);

/** How ruined the writing is at position t (0..1) of a line you were awake `heard` of. */
export function ruinAt(t: number, heard: number): number {
  if (heard >= 0.88) return 0;
  return clamp((t - heard * 0.85) / (0.2 + heard * 0.4) + (1 - heard) * 0.32);
}

export class Pen {
  x: number;
  y: number;
  line = 0;
  d = '';
  private ruin = 0;
  private dragging = 0;
  private readonly rand: () => number;

  constructor(private readonly box: PenBox, seed: string) {
    this.rand = rng(seed);
    this.x = box.left;
    this.y = box.top;
  }

  private get base(): number { return this.box.top + this.line * this.box.pitch; }

  /** Write character i of text. Returns a glyph, or null when the pen only dragged. */
  feed(text: string, i: number, ruin: number): Glyph | null {
    const { box, rand } = this;
    const ch = text[i];
    this.ruin += (ruin - this.ruin) * (ruin > this.ruin ? 0.3 : 0.6);
    const r = clamp((this.ruin - 0.1) / 0.9);

    if (i > 0 && text[i - 1] === ' ' && this.line < (box.maxLines ?? 2) - 1) {
      const end = text.indexOf(' ', i);
      const word = textWidth(text.slice(i, end < 0 ? undefined : end)) * box.size;
      if (this.x + word > box.right && this.ruin < 0.6) {
        this.line++;
        this.x = box.left + box.size * 0.5;
        this.y = this.base;
        this.dragging = 0;
      }
    }

    const step = charWidth(ch) * box.size * (1 + r * (rand() * 0.55));
    const x = this.x, y = this.y;
    this.x += step;
    if (this.ruin < 0.18) this.y += (this.base - this.y) * 0.45;
    else {
      const sag = clamp((this.y - this.base) / (box.pitch * 1.5));
      this.y += step * r * 0.3 * (1 - sag) + (rand() - 0.5) * r * 1.6;
    }

    if (this.ruin > 0.78) {
      this.drag(x, y, step);
      return null;
    }
    this.dragging = 0;
    if (ch === ' ') return null;
    const wob = rand() - 0.5;
    return {
      ch, x, y: y + (rand() - 0.5) * 0.7,
      rot: wob * 2.2 + r * (12 + wob * 46),
      skew: -r * 16 * rand(),
      sx: 1 + r * (rand() * 0.9 - 0.1),
      sy: 1 + (rand() - 0.5) * 0.06 + r * (rand() * 0.7 - 0.35),
    };
  }

  private drag(x: number, y: number, step: number): void {
    if (this.dragging === 0) this.d += `M${x.toFixed(1)} ${(y - this.box.size * 0.12).toFixed(1)}`;
    const n = this.dragging++;
    const amp = this.box.size * Math.max(0.04, 0.62 - n * 0.04) * (0.55 + this.rand() * 0.75) * (n % 2 ? 0.55 : -1);
    const mid = x + step * (0.3 + this.rand() * 0.7);
    this.d += `Q${mid.toFixed(1)} ${(y + amp).toFixed(1)} ${this.x.toFixed(1)} ${(this.y - this.box.size * 0.1).toFixed(1)}`;
  }

  /** End of the line. A half-heard line trails off the edge of the page. */
  finish(heard: number): void {
    if (heard >= 0.62) return;
    const { box, rand } = this;
    const y = this.y - box.size * 0.1;
    if (this.dragging === 0) this.d += `M${this.x.toFixed(1)} ${y.toFixed(1)}`;
    const dx = Math.max(24, box.right + box.size * 3 - this.x);
    const sag = clamp((this.y - this.base) / (box.pitch * 1.8));
    const drop = box.pitch * (0.2 + (1 - heard) * (1.3 + rand() * 0.5) * (1 - sag * 0.8));
    this.d += `c${(dx * 0.22).toFixed(1)} ${(-3 + rand() * 7).toFixed(1)} ${(dx * 0.3).toFixed(1)} ${(drop * 0.15).toFixed(1)} ${(dx * 0.5).toFixed(1)} ${(drop * 0.4).toFixed(1)}`
      + `s${(dx * 0.32).toFixed(1)} ${(drop * 0.35).toFixed(1)} ${(dx * 0.5).toFixed(1)} ${(drop * 0.6).toFixed(1)}`;
  }
}

export function glyphNode(g: Glyph): SVGTextElement {
  const el = s('text', {
    transform: `translate(${g.x.toFixed(1)} ${g.y.toFixed(1)}) rotate(${g.rot.toFixed(1)}) skewX(${g.skew.toFixed(1)}) scale(${g.sx.toFixed(2)} ${g.sy.toFixed(2)})`,
  });
  el.textContent = g.ch;
  return el;
}

/** A ruined line needs the next one too, so the scribble has somewhere to go. */
const linesUsed = (pen: Pen, heard: number): number => Math.max(pen.line + 1, heard < 0.55 ? 2 : 1);

export interface Written { glyphs: Glyph[]; d: string; lines: number }

export function layoutNote(note: Pick<NoteEntry, 'factId' | 'text' | 'heard'>, box: PenBox): Written {
  const pen = new Pen(box, note.factId);
  const glyphs: Glyph[] = [];
  for (let i = 0; i < note.text.length; i++) {
    const g = pen.feed(note.text, i, ruinAt(i / note.text.length, note.heard));
    if (g) glyphs.push(g);
  }
  pen.finish(note.heard);
  return { glyphs, d: pen.d, lines: linesUsed(pen, note.heard) };
}

/** A block of notes as one SVG on ruled lines. */
export function notesSvg(notes: NoteEntry[], width = 420, opts: { size?: number; pitch?: number; minLines?: number } = {}): SVGSVGElement {
  const size = opts.size ?? 21, pitch = opts.pitch ?? 28;
  const ink = s('g', { class: 'ink' });
  let line = 0;
  for (const note of notes) {
    const w = layoutNote(note, { left: 14, right: width - 10, top: (line + 1) * pitch - 7, pitch, size });
    for (const g of w.glyphs) ink.append(glyphNode(g));
    if (w.d) ink.append(s('path', { d: w.d }));
    line += w.lines;
  }
  const rows = Math.max(line + 1, opts.minLines ?? 0);
  const rules = s('g', { class: 'rules' });
  for (let i = 1; i <= rows; i++) rules.append(s('path', { d: `M0 ${i * pitch - 0.5}H${width}` }));
  return s('svg', {
    class: 'notes', viewBox: `0 0 ${width} ${rows * pitch}`, role: 'img', style: `--hand:${size}px`,
    'aria-label': notes.length ? `Your notes: ${notes.map((n) => (n.heard > 0.6 ? n.text : `${n.text.slice(0, Math.ceil(n.text.length * n.heard * 0.8))}, then a scribble`)).join('. ')}` : 'An empty page',
  }, rules, ink);
}

/** Same handwriting on a canvas, for the share card. */
export function drawNote(g: CanvasRenderingContext2D, note: NoteEntry, box: PenBox): number {
  const w = layoutNote(note, box);
  g.font = `${box.size}px ${FACE}`;
  for (const c of w.glyphs) {
    g.save();
    g.translate(c.x, c.y);
    g.rotate((c.rot * Math.PI) / 180);
    g.transform(1, 0, Math.tan((c.skew * Math.PI) / 180), 1, 0, 0);
    g.scale(c.sx, c.sy);
    g.fillText(c.ch, 0, 0);
    g.restore();
  }
  g.stroke(new Path2D(w.d));
  return w.lines;
}

/* ---------- The live notebook in the HUD ---------- */
interface LiveNote { id: string; pen: Pen; text: string; i: number; ink: SVGGElement; path: SVGPathElement; live: boolean; over: boolean; budget: number }

const PAGE = { w: 340, h: 344, left: 52, right: 330, top: 72, pitch: 22, size: 17.5 };

export class LivePage {
  readonly el: HTMLElement;
  private readonly sheet = s('g', { class: 'ink' });
  private readonly nib: SVGGElement;
  private readonly heading = s('text', { x: PAGE.left, y: 38, class: 'page-title' });
  private notes: LiveNote[] = [];
  private nibAt = '';

  constructor() {
    const rules = s('g', { class: 'rules' });
    for (let y = PAGE.top + 5; y < PAGE.h; y += PAGE.pitch) rules.append(s('path', { d: `M0 ${y}H${PAGE.w}` }));
    const holes = s('g', { class: 'holes' });
    for (const y of [58, 172, 286]) holes.append(s('circle', { cx: 17, cy: y, r: 6.5 }));
    this.nib = s('g', { class: 'nib' });
    this.nib.innerHTML = '<g transform="rotate(34)"><path d="M0 0 L-3.6 -13 H3.6 Z" fill="#d9c9a0"/><path d="M0 0 L-1.3 -4.6 H1.3 Z" fill="#26324f"/><path d="M-4.6 -13 H4.6 V-86 Q4.6 -90 0 -90 Q-4.6 -90 -4.6 -86 Z" fill="#1f3fd1"/><path d="M-4.6 -13 H-1.6 V-88 Q-4.6 -89 -4.6 -86 Z" fill="#5a75ec"/><path d="M-4.6 -30 H4.6 V-34 H-4.6 Z" fill="#132a92"/><path d="M4.6 -84 H8 V-56 L6 -52 V-80 H4.6 Z" fill="#e9e2c8"/></g>';
    this.el = h('div', { class: 'livepage' }, s('svg', { viewBox: `0 0 ${PAGE.w} ${PAGE.h}`, 'aria-hidden': 'true' },
      s('defs', {}, s('clipPath', { id: 'ha-page' }, s('path', { d: `M0 0H${PAGE.w}V${PAGE.h}H0Z` }))),
      rules, s('path', { class: 'margin', d: `M42 0V${PAGE.h}M45 0V${PAGE.h}` }), holes, this.heading,
      s('g', { 'clip-path': 'url(#ha-page)' }, this.sheet), this.nib));
  }

  setHeading(text: string): void { this.heading.textContent = text; }

  private clear(): void {
    this.sheet.replaceChildren();
    this.notes = [];
  }

  private write(n: LiveNote, count: number, ruin: (t: number) => number): void {
    const before = n.pen.d;
    for (; count > 0 && n.i < n.text.length; count--, n.i++) {
      const g = n.pen.feed(n.text, n.i, ruin(n.i / n.text.length));
      if (g) n.ink.append(glyphNode(g));
    }
    if (n.pen.d !== before) n.path.setAttribute('d', n.pen.d);
  }

  private close(n: LiveNote, heard: number): void {
    if (n.over) return;
    this.write(n, n.text.length, (t) => ruinAt(t, heard));
    n.pen.finish(heard);
    n.path.setAttribute('d', n.pen.d);
    n.over = true;
  }

  update(dt: number, entries: NoteEntry[], attention: number): void {
    if (this.notes.length > entries.length || (this.notes[0] && this.notes[0].id !== entries[0]?.factId)) this.clear();
    for (let k = 0; k < entries.length; k++) {
      const entry = entries[k];
      let n = this.notes[k];
      if (!n) {
        const prev = this.notes[k - 1];
        if (prev) this.close(prev, entries[k - 1].heard);
        const line = this.notes.reduce((sum, p, i) => sum + linesUsed(p.pen, entries[i].heard), 0);
        const ink = s('g'), path = s('path');
        ink.append(path);
        this.sheet.append(ink);
        n = {
          id: entry.factId, text: entry.text, i: 0, ink, path, live: !entry.done, over: false, budget: 0,
          pen: new Pen({ left: PAGE.left, right: PAGE.right, top: PAGE.top + line * PAGE.pitch, pitch: PAGE.pitch, size: PAGE.size }, entry.factId),
        };
        this.notes.push(n);
      }
      if (n.over) continue;
      n.budget += dt * (n.live && !entry.done ? n.text.length / 6.5 : 34);
      const count = Math.floor(n.budget);
      n.budget -= count;
      if (count) this.write(n, count, n.live && !entry.done ? () => 1 - attention : (t) => ruinAt(t, entry.heard));
      if (entry.done && n.i >= n.text.length) this.close(n, entry.heard);
    }
    const last = this.notes[this.notes.length - 1];
    const busy = last && !last.over && last.i < last.text.length;
    const at = busy
      ? `translate(${Math.min(last.pen.x, PAGE.w - 4).toFixed(1)}px,${last.pen.y.toFixed(1)}px) rotate(${((1 - attention) * 38).toFixed(0)}deg)`
      : 'translate(316px,320px) rotate(52deg)';
    if (at !== this.nibAt) this.nib.style.transform = this.nibAt = at;
  }
}
