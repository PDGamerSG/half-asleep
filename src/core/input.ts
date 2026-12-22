import type { SimInput } from './sim';

type Key = 'Q' | 'W' | 'O' | 'P' | 'Space';
const typing = () => { const e = document.activeElement; return e instanceof HTMLInputElement || e instanceof HTMLTextAreaElement; };

/** Keyboard, pointer and touch in one place. */
export class Input {
  private keys = new Set<string>();
  private touch = new Set<Key>();
  private slapQueued = false;
  pointer = { x: 0, y: 0 };
  clicked = false;
  onEscape: (() => void) | null = null;
  constructor(canvas: HTMLElement) {
    addEventListener('keydown', (e) => {
      if (e.code === 'Escape') { this.onEscape?.(); return; }
      if (typing() || e.metaKey || e.ctrlKey) return;
      if (e.code === 'Space' && !e.repeat) this.slapQueued = true;
      this.keys.add(e.code);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.clear());
    addEventListener('pointermove', (e) => { this.pointer.x = (e.clientX / innerWidth) * 2 - 1; this.pointer.y = -((e.clientY / innerHeight) * 2 - 1); });
    canvas.addEventListener('pointerdown', (e) => { this.pointer.x = (e.clientX / innerWidth) * 2 - 1; this.pointer.y = -((e.clientY / innerHeight) * 2 - 1); this.clicked = true; });
  }
  clear() { this.keys.clear(); this.touch.clear(); this.slapQueued = false; this.clicked = false; }
  setTouch(key: Key, down: boolean) { if (down) { this.touch.add(key); if (key === 'Space') this.slapQueued = true; } else this.touch.delete(key); }
  private has(code: string, key?: Key) { return this.keys.has(code) || (!!key && this.touch.has(key)); }
  sim(eyes: SimInput['eyes']): SimInput {
    const slap = this.slapQueued; this.slapQueued = false;
    return { q: this.has('KeyQ', 'Q'), w: this.has('KeyW', 'W'), o: this.has('KeyO', 'O'), p: this.has('KeyP', 'P'), slap, eyes };
  }
  /** Dream walking: WASD or arrows, steering with the pointer. Touch: Q/P strafe, W/O walk. */
  dream(dt: number) {
    const x = (this.has('KeyD') || this.touch.has('P') ? 1 : 0) - (this.has('KeyA') || this.touch.has('Q') ? 1 : 0);
    const y = (this.has('KeyW') || this.has('ArrowUp') || this.touch.has('W') || this.touch.has('O') ? 1 : 0) - (this.has('KeyS') || this.has('ArrowDown') ? 1 : 0);
    const dead = (v: number) => Math.sign(v) * Math.max(0, Math.abs(v) - 0.12) / 0.88;
    const turn = (this.has('ArrowRight') ? 1 : 0) - (this.has('ArrowLeft') ? 1 : 0);
    return { x, y, yaw: -(dead(this.pointer.x) * 1.9 + turn * 1.6) * dt, pitch: dead(this.pointer.y) * 0.8 * dt };
  }
  takeClick() { const c = this.clicked; this.clicked = false; return c; }
}
