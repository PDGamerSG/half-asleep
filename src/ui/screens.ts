/** How to play, day card, settings and pause. */
import type { Lecture, Settings } from '../contracts';
import { art, h } from './dom';
import { button, dismissed, type Layer } from './layer';

const cap = (k: string) => `<span class="mini-key">${k}</span>`;
const TOUCH = matchMedia('(pointer: coarse)').matches;
const EYE = (x: number, y: number, open: boolean) => open
  ? `<path d="M${x - 17} ${y}q17 -21 34 0q-17 21 -34 0z" fill="#fffaf0" stroke="#17302f" stroke-width="3"/><circle cx="${x}" cy="${y}" r="6.500" fill="#5b3a22"/><circle cx="${x + 2}" cy="${y - 2}" r="2" fill="#fff"/>`
  : `<path d="M${x - 17} ${y - 2}q17 15 34 0" fill="none" stroke="#17302f" stroke-width="3.500" stroke-linecap="round"/><path d="M${x - 9} ${y + 6}l-3 6M${x} ${y + 8}v7M${x + 9} ${y + 6}l3 6" stroke="#17302f" stroke-width="2.500" stroke-linecap="round"/>`;
const HIM = '<circle cx="80" cy="26" r="15" fill="#b8703f"/><path d="M66 20q14 -20 28 0z" fill="#17302f"/><path d="M70 33q10 -7 20 0q-10 5 -20 0z" fill="#17302f"/><path d="M58 66v-8q0 -15 22 -15t22 15v8z" fill="#fffaf0" stroke="#17302f" stroke-width="2.500"/>';
const JOBS: [string, string, string, string][] = [
  ['Stay awake', TOUCH ? 'Hold the two eye buttons. They are your eyelids. Fingers cramp, so take turns.' : `Hold ${cap('Q')} and ${cap('P')}. They are your eyelids. Fingers cramp, so take turns.`, '#cfe0f6', `<path d="M80 0v80" stroke="#17302f" stroke-width="2" stroke-dasharray="5 5"/>${EYE(42, 40, true)}${EYE(118, 40, false)}`],
  ['Watch him', 'He writes: rest an eye. He turns round: open it. Sleep in front of him and he throws you out.', '#bfd9c8', `${HIM}<path d="M112 22l22 -9M113 32h25M112 42l22 9" stroke="#c2211c" stroke-width="4" stroke-linecap="round"/>`],
  ['Asleep? Get out of the dream', 'Catch 3 lost notes. That unlocks the door. If class looks wrong after that, you are still asleep.', '#f3b7a0', '<circle cx="34" cy="26" r="13" fill="#ffd36b"/><rect x="104" y="12" width="32" height="56" fill="#ff9e7a" stroke="#17302f" stroke-width="4"/><circle cx="129" cy="42" r="3" fill="#17302f"/><path d="M58 34l20 -7 7 22 -20 7z" fill="#fffaf0" stroke="#17302f" stroke-width="2.500"/><path d="M65 38l9 -3M67 45l9 -3" stroke="#1f3fd1" stroke-width="2.500"/>'],
  ['Thrown out? Hop back', 'Washroom to classroom, on one leg. The other is still asleep. The first two late students get in.', '#ffd98c', '<path d="M8 72h144" stroke="#17302f" stroke-width="3"/><circle cx="82" cy="14" r="9" fill="#b8703f"/><path d="M80 24l-4 20M58 26l21 4 22 -7" fill="none" stroke="#2f6bff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/><path d="M76 45l8 11 -5 13h7M76 45l-9 9 -15 -4" fill="none" stroke="#17302f" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><path d="M30 44h9l-9 10h9M18 28h7l-7 8h7" fill="none" stroke="#1f3fd1" stroke-width="3" stroke-linejoin="round"/><path d="M106 60q10 -16 20 0M130 62q7 -10 13 0" fill="none" stroke="#c2211c" stroke-width="3.500" stroke-linecap="round"/>'],
];

/** Shown before the first lecture and from the menus: the whole game in four pictures. */
export async function howTo(layer: Layer): Promise<void> {
  await new Promise<void>((resolve) => {
    const page = layer.open('howto dim', 'What you have to do', [
      h('div', { class: 'sheet brief' }, h('h2', {}, 'Survive five days of 8 AM lectures'),
        h('p', { class: 'brief-line' }, 'You slept two hours. What you hear becomes your notes. Friday is an exam on your notes.'),
        h('ol', {}, ...JOBS.map(([head, body, bg, pic], i) => h('li', {}, h('div', { class: 'brief-pic', style: `background:${bg}`, html: `<svg viewBox="0 0 160 80" aria-hidden="true">${pic}</svg>` }), h('h3', {}, `${i + 1}. ${head}`), h('p', { html: body })))),
        h('p', { class: 'brief-line' }, TOUCH ? 'When he asks you something, pick an answer or type a lie. Good lies count.' : 'When he asks you something, press 1, 2 or 3, or type a lie. Good lies count.'),
        button('I understand', () => void page.close().then(resolve), 'btn', 'Enter')),
    ]);
    page.el.querySelector<HTMLElement>('.btn')!.focus({ preventScroll: true });
    page.el.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); void page.close().then(resolve); } });
  });
}

const OMENS = [
  'Good for: silence. Bad for: eye contact.',
  'Good for: back benches. Bad for: promises.',
  'Good for: coffee. Bad for: the front row.',
  'Good for: blankets. Bad for: projectors.',
  'Good for: remembering. Bad for: starting now.',
];

export async function dayCard(layer: Layer, lec: Lecture, level: number): Promise<void> {
  const subtitle = level === 1 ? 'You slept 2 hours. The rest was reels. Stay awake until the bell.' : '';
  const leaf = h('div', { class: 'leaf' },
    h('div', { class: 'leaf-top' }, h('span', {}, `Level ${level} of 8`), h('span', {}, level === 4 ? '3:00 AM' : '8:00 AM')),
    h('div', { class: 'leaf-day' }, lec.dayName),
    h('div', { class: 'leaf-lecture' }, lec.title),
    subtitle ? h('p', { class: 'leaf-sub' }, subtitle) : null,
    h('div', { class: 'leaf-twist' }, h('b', {}, lec.twistName), h('p', {}, lec.twistHint)),
    h('p', { class: 'leaf-omen' }, OMENS[lec.day - 1] ?? OMENS[0]));
  const page = layer.open('daycard', `Level ${level}. ${lec.dayName}. ${lec.title}. ${subtitle} ${lec.twistName}. ${lec.twistHint}`, [
    h('div', { class: 'leaf under' }), leaf, h('div', { class: 'binding' })]);
  await dismissed(page.el, subtitle ? 3200 : 2300, 300);
  await page.close();
}

/* ---------- Settings and pause ---------- */
function settingsForm(settings: Settings, changed: () => void): HTMLElement {
  const volume = h('input', { type: 'range', min: 0, max: 100, step: 5, value: Math.round(settings.volume * 100), id: 'ha-vol' });
  const out = h('output', { for: 'ha-vol' }, `${volume.value}%`);
  const paint = () => volume.style.setProperty('--at', `${volume.value}%`);
  paint();
  volume.addEventListener('input', () => { settings.volume = volume.valueAsNumber / 100; out.value = `${volume.value}%`; paint(); changed(); });
  const check = (key: 'captions' | 'reducedMotion' | 'webcam', label: string, note: string) => {
    const box = h('input', { type: 'checkbox', checked: settings[key] });
    box.addEventListener('change', () => { settings[key] = box.checked; changed(); });
    return h('label', { class: 'check' }, box, art('<svg viewBox="0 0 30 30"><rect x="3" y="6" width="20" height="20"/><path d="M7 15l6 8L28 3"/></svg>'), h('span', {}, h('b', {}, label), h('small', {}, note)));
  };
  return h('div', { class: 'form' },
    h('div', { class: 'volume' }, h('label', { for: 'ha-vol' }, 'Volume'), volume, out),
    check('captions', 'Captions', 'What the professor says. Reading is also hard right now.'),
    check('reducedMotion', 'Reduced motion', 'Less sway, no trembling.'),
    check('webcam', 'Webcam eyelids', 'Your real eyelids. Video never leaves this device.'));
}

export function settingsPage(layer: Layer, changed: () => void): Promise<void> {
  return new Promise((resolve) => {
    const page = layer.open('settings dim', 'Settings', [
      h('div', { class: 'sheet ruled form-sheet' }, h('h2', {}, 'Settings'), settingsForm(layer.settings, changed),
        button('Done', () => void page.close().then(resolve), 'btn', 'Esc'))]);
    page.el.querySelector<HTMLElement>('input')!.focus();
    page.el.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); void page.close().then(resolve); } });
  });
}

export function pause(layer: Layer, changed: () => void): Promise<'resume' | 'title'> {
  return new Promise((resolve) => {
    const leave = (to: 'resume' | 'title') => { void page.close(); resolve(to); };
    const go = button('Back to class', () => leave('resume'), 'btn', 'Esc');
    const page = layer.open('pause dim', 'Paused', [
      h('div', { class: 'sheet ruled form-sheet' }, h('h2', {}, 'Bathroom pass'),
        h('p', { class: 'hand' }, 'The professor has allowed you two minutes. He is counting.'),
        settingsForm(layer.settings, changed),
        h('div', { class: 'actions' }, go, button('How to play', () => void howTo(layer), 'btn plain'), button('Quit to title', () => leave('title'), 'btn plain')))], go);
    go.focus();
    const born = performance.now();
    page.el.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !e.repeat && performance.now() - born > 200) { e.stopPropagation(); leave('resume'); } });
  });
}
