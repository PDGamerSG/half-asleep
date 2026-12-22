/** Small DOM helpers shared by every screen. */
type Child = Node | string | null | undefined | false;
type Props = Record<string, unknown>;

const SVG_NS = 'http://www.w3.org/2000/svg';

function apply(el: Element, props: Props, children: Child[]): void {
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key.startsWith('on') && typeof value === 'function') {
      el.addEventListener(key.slice(2).toLowerCase(), value as EventListener);
    } else if (key === 'html') el.innerHTML = String(value);
    else el.setAttribute(key, value === true ? '' : String(value));
  }
  for (const child of children) if (child) el.append(child);
}

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  apply(el, props, children);
  return el;
}

export function s<K extends keyof SVGElementTagNameMap>(tag: K, props: Props = {}, ...children: Child[]): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG_NS, tag);
  apply(el, props, children);
  return el;
}

/** Parse a trusted inline SVG string. */
export function art(markup: string, className = ''): HTMLElement {
  return h('span', { class: `art ${className}`, 'aria-hidden': 'true', html: markup });
}

export const clamp = (v: number, lo = 0, hi = 1): number => Math.min(hi, Math.max(lo, v));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/** Deterministic random numbers, so a page looks the same every time it is drawn. */
export function rng(seed: string | number): () => number {
  let a = 2166136261;
  for (const c of String(seed)) a = Math.imul(a ^ c.charCodeAt(0), 16777619);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Clip-path for paper torn along the chosen sides. Depth is in pixels. */
export function torn(seed: string, sides: string, depth = 7, steps = 34): string {
  const r = rng(seed);
  const pts: string[] = [];
  const edge = (side: string, at: (t: number, d: number) => string) => {
    if (!sides.includes(side)) return pts.push(at(0, 0));
    for (let i = 0; i < steps; i++) pts.push(at((i + r() * 0.6) / steps, r() * r() * depth));
  };
  edge('t', (t, d) => `${(t * 100).toFixed(1)}% ${d.toFixed(1)}px`);
  edge('r', (t, d) => `calc(100% - ${d.toFixed(1)}px) ${(t * 100).toFixed(1)}%`);
  edge('b', (t, d) => `${(100 - t * 100).toFixed(1)}% calc(100% - ${d.toFixed(1)}px)`);
  edge('l', (t, d) => `${d.toFixed(1)}px ${(100 - t * 100).toFixed(1)}%`);
  return `polygon(${pts.join(',')})`;
}

/** Faint paper fibre, drawn once and tiled. */
export function paperGrain(): string {
  const c = document.createElement('canvas');
  c.width = c.height = 220;
  const g = c.getContext('2d');
  if (!g) return 'none';
  const r = rng('paper');
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = r() > 0.5 ? 'rgba(90,70,30,.07)' : 'rgba(255,255,255,.22)';
    g.fillRect(r() * 220, r() * 220, 1 + r(), 1);
  }
  g.lineWidth = 0.6;
  for (let i = 0; i < 46; i++) {
    const x = r() * 220, y = r() * 220, a = r() * 6.3;
    g.strokeStyle = 'rgba(110,85,40,.10)';
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + Math.cos(a) * 6, y + Math.sin(a) * 6, x + Math.cos(a + 0.6) * 13, y + Math.sin(a + 0.6) * 13);
    g.stroke();
  }
  return `url(${c.toDataURL()})`;
}

/* ---------- Keys ---------- */
export const GAME_KEYS = new Set(['KeyQ', 'KeyW', 'KeyO', 'KeyP', 'Space']);
/** Physical keys down right now, tracked globally so inputs can ignore a key that was held before they opened. */
export const held = new Set<string>();
addEventListener('keydown', (e) => held.add(e.code), true);
addEventListener('keyup', (e) => held.delete(e.code), true);
addEventListener('blur', () => held.clear());

/** Stop game keys leaking into a text field, and typed keys leaking into the game. */
export function guardInput(input: HTMLInputElement, graceMs = 350): void {
  const stuck = new Set([...held]);
  const opened = performance.now();
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') return;
    const early = GAME_KEYS.has(e.code) && performance.now() - opened < graceMs;
    if (stuck.has(e.code) || early) {
      stuck.add(e.code);
      e.preventDefault();
    }
    e.stopPropagation();
  });
  input.addEventListener('keyup', (e) => {
    // A key held since before the input opened must still be released in the game.
    if (!stuck.delete(e.code)) e.stopPropagation();
  });
}

/** Arrow keys move between focusable choices inside a container. */
export function arrowNav(box: HTMLElement, selector = 'button'): void {
  box.addEventListener('keydown', (e) => {
    const dir = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    if (!dir) return;
    const items = [...box.querySelectorAll<HTMLElement>(selector)].filter((el) => !el.hasAttribute('disabled'));
    const at = items.indexOf(document.activeElement as HTMLElement);
    items[(at + dir + items.length) % items.length]?.focus();
    e.preventDefault();
  });
}
