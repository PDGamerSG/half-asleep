/** The homepage of a college that last paid its web designer in 1999. */
import type { Day, UI } from '../contracts';
import { arrowNav, h } from './dom';
import { type Layer } from './layer';
import { howTo } from './screens';
import { createWordmark } from './wordmark';

const DAYS = ['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
type Pick = Awaited<ReturnType<UI['title']>>;

/** Pixel art from strings: one character is one pixel. */
function pixels(rows: string[], colours: Record<string, string>, cls: string): HTMLElement {
  const c = h('canvas', { class: `px ${cls}`, width: rows[0]!.length, height: rows.length, 'aria-hidden': 'true' }), g = c.getContext('2d')!;
  rows.forEach((r, y) => [...r].forEach((k, x) => { if (colours[k]) { g.fillStyle = colours[k]!; g.fillRect(x, y, 1, 1); } }));
  return c;
}
const MOON = ['....yyyyy...', '..yyyyww....', '.yyyyw......', '.yyyy.......', 'yyyyy.......', 'yyyyy.......', 'yyyyy.......', 'yoyyyy....y.', '.yoyyyyyyyy.', '.yooyyyyyyy.', '..yyoooyyy..', '....yyyyy...'];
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
    const start = info.hasSave ? play('CONTINUE', () => pick('continue'), 'Enter') : play('GO 2 CLASS', () => pick('start'), 'Enter');
    const link = (label: string, act: () => void) => h('li', {}, h('button', { type: 'button', class: 'weblink', onclick: act }, label));
    const card = (tag: string, tone: string, img: string, name: string, lines: string[], ...actions: (HTMLElement | null)[]) =>
      h('article', { class: 'zone' }, h('div', { class: 'shot' }, h('img', { src: `${import.meta.env.BASE_URL}home/${img}.jpg`, alt: '', width: 480, height: 270 }), h('b', { class: `burst ${tone}` }, tag)),
        h('div', { class: 'zone-text' }, h('h2', {}, name), ...lines.map((l) => h('p', {}, l)), h('div', { class: 'zone-go' }, ...actions)));
    const marquee = ['WELCOME 2 THE 8 AM LECTURE!!!', 'ATTENDANCE IS COMPULSORY', 'CONSCIOUSNESS IS OPTIONAL', 'NO RUNNING IN THE CORRIDOR', 'EXAM ON FRIDAY :('];
    const strip = () => h('span', {}, ...marquee.flatMap((m) => [h('i', {}, '★'), m]));
    const menu = h('nav', { class: 'panel side', 'aria-label': 'Main menu' }, h('h3', {}, 'MAIN MENU'),
      h('ul', {}, info.hasSave ? link('Start from Monday', () => pick('start')) : null, link('What do I do?', () => void howTo(layer)), link('Washroom Derby', () => pick('race')), link('Daily lecture', () => pick('daily')), link('Settings', () => void openSettings())),
      h('div', { class: 'widget' }, pixels(CLOCK, { r: '#ff4f5e', k: '#2b2350', w: '#f6f7ff' }, 'clock'), h('p', {}, 'Hours slept'), h('p', { class: 'lcd' }, '0000002')),
      info.best || info.raceBest ? h('div', { class: 'widget' }, h('p', {}, 'Your records'), info.best ? h('p', { class: 'lcd' }, `EXAM ${info.best}`) : null, info.raceBest ? h('p', { class: 'lcd' }, `RACE ${info.raceBest}s`) : null) : null);
    const games = h('section', { class: 'panel games' }, h('h3', {}, h('span', {}, '★ THE CLASS ZONE ★'), h('small', {}, 'FREE 4 STUDENTS')),
      card('8 AM!', 'hot', 'week', 'Half-Asleep: The Week', info.hasSave && info.saveDay ? [`${DAYS[info.saveDay as Day]} is waiting.`, 'So is he.'] : ['Five days. Two eyelids.', 'Can you stay awake for 60 seconds?'], start),
      card('L8!', 'new', 'race', 'Washroom Derby', ['Thrown out of class?', 'Race back on a chair with wheels.'], play('RACE', () => pick('race'))),
      card('2DAY!', 'day', 'dream', 'Daily Lecture', ['Zero hours of sleep.', 'Same lecture for everyone on Earth.'], play('SUFFER', () => pick('daily'))));
    arrowNav(menu); arrowNav(games);
    const page = layer.open('title retro', 'Half-Asleep, home page', [stars.el,
      h('div', { class: 'site' },
        h('header', {}, pixels(MOON, { y: '#ffe44d', w: '#fff8c4', o: '#f0a92e' }, 'moon'), mark.el, h('div', { class: 'zs', 'aria-hidden': 'true' }, ...[0, 1, 2].map((i) => pixels(Z, { p: ['#8ff4ff', '#ff9ee0', '#c3a6ff'][i]! }, `z z${i}`)))),
        h('div', { class: 'marquee' }, h('div', {}, strip(), strip())),
        h('div', { class: 'cols' }, menu, games),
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
