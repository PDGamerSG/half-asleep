/** The homepage of a college that last paid its web designer in 1999. */
import { LEVELS } from '../content/levels';
import type { UI } from '../contracts';
import { arrowNav, h } from './dom';
import { type Layer } from './layer';
import { starRow } from './levelclear';
import { howTo } from './screens';
import { createWordmark } from './wordmark';

type Pick = Awaited<ReturnType<UI['title']>>;

/** Pixel art from strings: one character is one pixel. */
function pixels(rows: string[], colours: Record<string, string>, cls: string): HTMLElement {
  const c = h('canvas', { class: `px ${cls}`, width: rows[0]!.length, height: rows.length, 'aria-hidden': 'true' }), g = c.getContext('2d')!;
  rows.forEach((r, y) => [...r].forEach((k, x) => { if (colours[k]) { g.fillStyle = colours[k]!; g.fillRect(x, y, 1, 1); } }));
  return c;
}
const MOON = ['....yyyyy...', '..yyyyww....', '.yyyyw......', '.yyyy.......', 'yyyyy.......', 'yyyyy.......', 'yyyyy.......', 'yoyyyy....y.', '.yoyyyyyyyy.', '.yooyyyyyyy.', '..yyoooyyy..', '....yyyyy...'];
const LOCK = ['..yyyy..', '.y....y.', '.y....y.', 'yyyyyyyy', 'yyykkyyy', 'yyykkyyy', 'yyyyyyyy'];
const Z = ['ppppp', '...pp', '..pp.', '.pp..', 'ppppp'];
const CLOCK = ['.r..........r.', 'rrr.kkkkkk.rrr', '.rkkwwwwwwkkr.', '.kwwwwkwwwwwk.', 'kwwwwwkwwwwwwk', 'kwwwwwkwwwwwwk', 'kwwwwwkkkkwwwk', 'kwwwwwwwwwwwwk', 'kwwwwwwwwwwwwk', '.kwwwwwwwwwwk.', '.kkkwwwwwwkkk.', '.kk.kkkkkk.kk.'];

/** Night sky with a few stars that blink one at a time, like the class. */
function sky(still: boolean): { el: HTMLCanvasElement; stop(): void } {
  const el = h('canvas', { class: 'sky', 'aria-hidden': 'true' }), g = el.getContext('2d')!;
  const stars = Array.from({ length: 150 }, (_, i) => ({ x: (i * 0.61803) % 1, y: (i * 0.75487 + 0.13) % 1, s: i % 9 === 0 ? 3 : i % 3 === 0 ? 2 : 1, p: i * 1.7, c: ['#fff', '#fff', '#8ff4ff', '#ffb0e4', '#ffe76b'][i % 5]! }));
  const draw = (t: number) => {
    const w = (el.width = Math.ceil(innerWidth / 2)), k = (el.height = Math.ceil(innerHeight / 2));
    for (const s of stars) {
      const a = Math.sin(t * 1.3 + s.p); if (a < -0.75) continue;
      const x = Math.round(s.x * w), y = Math.round(s.y * k); g.fillStyle = s.c; g.globalAlpha = 0.55 + 0.45 * a;
      if (s.s === 3) { g.fillRect(x - 2, y, 5, 1); g.fillRect(x, y - 2, 1, 5); } else g.fillRect(x, y, 1, 1);
    }
  };
  draw(1); let t = 0; const timer = still ? 0 : window.setInterval(() => draw((t += 0.18)), 180);
  return { el, stop: () => clearInterval(timer) };
}

export function title(layer: Layer, info: Parameters<UI['title']>[0], openSettings: () => Promise<void>): Promise<Pick> {
  return new Promise((resolve) => {
    const mark = createWordmark(layer.still), stars = sky(layer.still);
    const pick = (choice: Pick) => { removeEventListener('keydown', onKey, true); void page.close().then(() => { mark.stop(); stars.stop(); }); resolve(choice); };
    const play = (label: string, act: () => void, key?: string) => h('button', { type: 'button', class: 'play', onclick: act }, `${label} >>`, key ? h('kbd', {}, key) : null);
    const start = info.saveLevel ? play(`LEVEL ${info.saveLevel}`, () => pick('continue'), 'Enter') : play('GO 2 CLASS', () => pick('start'), 'Enter');
    const link = (label: string, act: () => void) => h('li', {}, h('button', { type: 'button', class: 'weblink', onclick: act }, label));
    const pic = (img: string, w: number, ht: number) => h('img', { src: `${import.meta.env.BASE_URL}home/${img}.jpg`, alt: '', width: w, height: ht });
    const tile = (l: (typeof LEVELS)[number]) => {
      const shut = l.n > info.open, now = l.n === (info.saveLevel ?? 1), got = info.stars[l.n - 1] ?? 0;
      return h('li', {}, h('button', { type: 'button', class: `level${shut ? ' shut' : ''}${now ? ' now' : ''}`, disabled: shut, 'aria-label': `Level ${l.n}, ${l.name}. ${shut ? 'Locked.' : l.goal}`, onclick: () => pick(l.n) },
        pic(l.img, 480, 270), h('b', {}, String(l.n)), shut ? pixels(LOCK, { y: '#fff04a', k: '#1c1163' }, 'lock') : null, h('span', { class: 'level-name' }, l.name), h('small', {}, l.goal), shut ? h('span', { class: 'stars' }, 'LOCKED') : starRow(got)));
    };
    const marquee = ['WELCOME 2 THE 8 AM LECTURE!!!', 'ATTENDANCE IS COMPULSORY', 'CONSCIOUSNESS IS OPTIONAL', 'NO RUNNING IN THE CORRIDOR', 'EXAM ON FRIDAY :('];
    const strip = () => h('span', {}, ...marquee.flatMap((m) => [h('i', {}, '★'), m]));
    const menu = h('nav', { class: 'panel side', 'aria-label': 'Main menu' }, h('h3', {}, 'MAIN MENU'),
      h('ul', {}, info.saveLevel ? link('Start again', () => pick('start')) : null, link('What do I do?', () => void howTo(layer)), link('Settings', () => void openSettings()), info.open < 8 ? link('Unlock all levels', () => { info.unlock(); info.open = 8; map.replaceChildren(...LEVELS.map(tile)); }) : null),
      h('div', { class: 'widget' }, pixels(CLOCK, { r: '#ff4f5e', k: '#2b2350', w: '#f6f7ff' }, 'clock'), h('p', {}, 'Hours slept'), h('p', { class: 'lcd' }, '0000002')),
      info.best || info.raceBest ? h('div', { class: 'widget' }, h('p', {}, 'Your records'), info.best ? h('p', { class: 'lcd' }, `EXAM ${info.best}`) : null, info.raceBest ? h('p', { class: 'lcd' }, `RACE ${info.raceBest}s`) : null) : null);
    const total = info.stars.reduce((n, x) => n + x, 0), saved = info.saveLevel ? LEVELS[info.saveLevel - 1]! : null;
    const map = h('ol', { class: 'levels' }, ...LEVELS.map(tile));
    const game = h('section', { class: 'panel games' }, h('h3', {}, h('span', {}, '★ 1 WEEK, 8 LEVELS ★'), h('small', {}, `${total}/24 STARS`)),
      h('div', { class: 'hero' }, h('div', { class: 'shot' }, pic('hero', 760, 428), h('b', { class: 'burst hot' }, '8 AM!')),
        h('div', { class: 'zone-text' }, h('h2', {}, saved ? `${saved.name} is waiting.` : 'Survive one week of 8 AM lectures'),
          h('p', {}, saved ? `${saved.goal}.` : 'You slept two hours. Hold your own eyelids open.'), h('div', { class: 'zone-go' }, start))), map);
    arrowNav(menu); arrowNav(map);
    const page = layer.open('title retro', 'Half-Asleep, home page', [stars.el,
      h('div', { class: 'site' },
        h('header', {}, pixels(MOON, { y: '#ffe44d', w: '#fff8c4', o: '#f0a92e' }, 'moon'), mark.el, h('div', { class: 'zs', 'aria-hidden': 'true' }, ...[0, 1, 2].map((i) => pixels(Z, { p: ['#8ff4ff', '#ff9ee0', '#c3a6ff'][i]! }, `z z${i}`)))),
        h('div', { class: 'marquee' }, h('div', {}, strip(), strip())),
        h('div', { class: 'cols' }, menu, game),
        h('footer', {}, 'Best viewed with 1 eye open ★ This page has been under construction since 1999')),
    ], start);
    const onKey = (e: KeyboardEvent) => {
      if (page.el.inert || (e.key !== 'Enter' && e.key !== ' ')) return;
      if (page.el.contains(document.activeElement) && document.activeElement !== page.el) return;
      e.preventDefault(); start.click();
    };
    addEventListener('keydown', onKey, true);
  });
}
