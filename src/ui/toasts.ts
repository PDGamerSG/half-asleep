/** Slips of paper that say one thing and leave. Two on screen, two waiting, never in a hurry. */
import { h } from './dom';

type Tone = 'info' | 'bad' | 'good';
interface Slip { el: HTMLElement; text: string; born: number; life: number }

const MIN_MS = 2200;
const readingTime = (text: string): number => Math.min(5200, Math.max(MIN_MS + 200, 1100 + text.length * 55));

export class Toasts {
  readonly el = h('div', { class: 'toasts', 'aria-live': 'polite' });
  private shown: Slip[] = [];
  private waiting: { text: string; tone: Tone }[] = [];
  private timer = 0;

  add(text: string, tone: Tone): void {
    const same = this.shown.find((s) => s.text === text);
    if (same) { same.born = performance.now(); return; }
    if (this.waiting.some((w) => w.text === text)) return;
    this.waiting.push({ text, tone });
    if (this.waiting.length > 2) this.waiting.shift();
    this.tick();
  }

  clear(): void {
    clearTimeout(this.timer);
    this.shown = [];
    this.waiting = [];
    this.el.replaceChildren();
  }

  private tick = (): void => {
    clearTimeout(this.timer);
    const now = performance.now();
    // A slip leaves when it has been read, or after the minimum if something is waiting for its place.
    const due = (s: Slip) => s.born + (this.waiting.length && this.shown.length >= 2 ? MIN_MS : s.life);
    for (const s of [...this.shown]) if (now >= due(s)) this.drop(s);
    while (this.waiting.length && this.shown.length < 2) {
      const { text, tone } = this.waiting.shift()!;
      const el = h('p', { class: `toast ${tone}${text.length > 30 ? ' long' : ''}` }, text);
      this.el.append(el);
      this.shown.push({ el, text, born: now, life: readingTime(text) });
    }
    if (this.shown.length) this.timer = window.setTimeout(this.tick, Math.max(30, Math.min(...this.shown.map(due)) - now));
  };

  private drop(s: Slip): void {
    this.shown = this.shown.filter((x) => x !== s);
    s.el.remove();
  }
}
