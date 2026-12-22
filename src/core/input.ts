import { held } from '../ui/dom';
import type { SimInput } from './sim';

type Key = 'Q' | 'W' | 'O' | 'P' | 'B' | 'Space';
const typing = () => { const e = document.activeElement; return e instanceof HTMLInputElement || e instanceof HTMLTextAreaElement; };

const at = (e: PointerEvent) => ({ x: (e.clientX / innerWidth) * 2 - 1, y: -((e.clientY / innerHeight) * 2 - 1) });

/** Keyboard, pointer and touch in one place. */
export class Input {
  private keys = new Set<string>();
  private touch = new Set<Key>();
  private slapQueued = false;
  private passQueued = false;
  pointer = { x: 0, y: 0 };
  /** Where the last click landed. The pointer itself returns to the middle when a finger lifts. */
  tap = { x: 0, y: 0 };
  clicked = false;
  onEscape: (() => void) | null = null;
  constructor(canvas: HTMLElement) {
    addEventListener('keydown', (e) => {
      if (e.code === 'Escape') { this.onEscape?.(); return; }
      if (typing() || e.metaKey || e.ctrlKey) return;
      if (e.code === 'Space' && !e.repeat) this.slapQueued = true;
      if (e.code === 'KeyB' && !e.repeat) this.passQueued = true;
      this.keys.add(e.code);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => { this.clear(); this.keys.clear(); });
    addEventListener('pointermove', (e) => { if (e.pointerType !== 'touch' || e.target === canvas) this.pointer = at(e); });
    // A lifted finger must stop turning the head.
    for (const t of ['pointerup', 'pointercancel'] as const) addEventListener(t, (e) => { if (e.pointerType === 'touch' && e.target === canvas) this.pointer = { x: 0, y: 0 }; });
    canvas.addEventListener('pointerdown', (e) => { this.pointer = at(e); this.tap = at(e); this.clicked = true; });
  }
  /** Forgets everything except eyelid and neck keys that are physically still down: the browser will not report those again. */
  clear() { this.keys = new Set(['KeyQ', 'KeyW', 'KeyO', 'KeyP'].filter((k) => held.has(k))); this.touch.clear(); this.slapQueued = false; this.passQueued = false; this.clicked = false; }
  setTouch(key: Key, down: boolean) { if (down) { this.touch.add(key); if (key === 'Space') this.slapQueued = true; if (key === 'B') this.passQueued = true; } else this.touch.delete(key); }
  private has(code: string, key?: Key) { return this.keys.has(code) || (!!key && this.touch.has(key)); }
  sim(eyes: SimInput['eyes']): SimInput {
    const slap = this.slapQueued; this.slapQueued = false;
    return { q: this.has('KeyQ', 'Q'), w: this.has('KeyW', 'W'), o: this.has('KeyO', 'O'), p: this.has('KeyP', 'P'), slap, eyes };
  }
  /** Dream walking: you drift forward by yourself. Arrows, A and D, Q and P, or the pointer steer. S or down stops. */
  dream(dt: number) {
    const stop = this.has('KeyS') || this.has('ArrowDown');
    const dead = (v: number) => Math.sign(v) * Math.max(0, Math.abs(v) - 0.12) / 0.88;
    const on = (...codes: string[]) => (codes.some((c) => this.keys.has(c)) ? 1 : 0);
    const turn = Math.max(on('ArrowRight', 'KeyD', 'KeyP'), this.touch.has('P') ? 1 : 0) - Math.max(on('ArrowLeft', 'KeyA', 'KeyQ'), this.touch.has('Q') ? 1 : 0);
    return { x: 0, y: stop ? 0 : 1, yaw: -(dead(this.pointer.x) * (turn ? 0 : 1.7) + turn * 1.7) * dt, pitch: 0 };
  }
  takePass() { const p = this.passQueued; this.passQueued = false; return p; }
  takeClick() { const c = this.clicked; this.clicked = false; return c; }
}
