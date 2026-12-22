/** Opens and closes full-screen pages: focus, keyboard scope and exit animation in one place. */
import type { Settings } from '../contracts';
import { GAME_KEYS, h, wait } from './dom';

export interface Page { el: HTMLElement; close(): Promise<void> }

export class Layer {
  constructor(private readonly root: HTMLElement, readonly settings: Settings) {}

  get still(): boolean {
    return this.settings.reducedMotion || matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  open(name: string, label: string, content: (Node | null)[], focus?: HTMLElement): Page {
    const back = document.activeElement as HTMLElement | null;
    const below = [...this.root.querySelectorAll<HTMLElement>(':scope > .screen')];
    for (const s of below) s.inert = true;
    const el = h('section', { class: `screen ${name}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': label, tabindex: '-1' }, ...content);
    this.root.append(el);
    (focus ?? el.querySelector<HTMLElement>('[data-focus]') ?? el).focus({ preventScroll: true });
    // Tab stays inside the page, and game keys never reach the game behind it.
    el.addEventListener('keydown', (e) => {
      if (GAME_KEYS.has(e.code)) e.stopPropagation();
      if (e.key !== 'Tab') return;
      const items = [...el.querySelectorAll<HTMLElement>('button,input,[href],[tabindex="0"]')].filter((n) => n.offsetParent && !n.hasAttribute('disabled'));
      const edge = e.shiftKey ? items[0] : items[items.length - 1];
      if (document.activeElement === edge || !items.includes(document.activeElement as HTMLElement)) {
        e.preventDefault();
        (e.shiftKey ? items[items.length - 1] : items[0])?.focus();
      }
    });
    let closed = false;
    return {
      el,
      close: async () => {
        if (closed) return;
        closed = true;
        for (const s of below) s.inert = false;
        el.classList.add('leaving');
        el.inert = true;
        if (!this.still) await wait(240);
        el.remove();
        if (back?.isConnected) back.focus({ preventScroll: true });
      },
    };
  }
}

/** Resolves on Enter, Space, Escape or a click, after a short guard so a held key cannot skip the page. */
export function dismissed(el: HTMLElement, afterMs: number, guardMs = 450): Promise<void> {
  return new Promise((resolve) => {
    const born = performance.now();
    const done = () => { removeEventListener('keydown', onKey, true); clearTimeout(timer); resolve(); };
    const onKey = (e: KeyboardEvent) => {
      if (!['Enter', ' ', 'Escape'].includes(e.key)) return;
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat && performance.now() - born > guardMs) done();
    };
    const timer = setTimeout(done, afterMs);
    addEventListener('keydown', onKey, true);
    el.addEventListener('click', () => { if (performance.now() - born > 250) done(); });
  });
}

export const button = (label: string, onClick: () => void, cls = 'btn', key?: string): HTMLButtonElement =>
  h('button', { class: cls, type: 'button', onclick: onClick }, h('span', {}, label), key ? h('kbd', {}, key) : null);
