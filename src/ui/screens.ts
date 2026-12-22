/** Title, how to play, day card, settings and pause. */
import type { Day, Lecture, Settings, UI } from '../contracts';
import { art, arrowNav, h, torn } from './dom';
import { button, dismissed, type Layer } from './layer';
import { createWordmark } from './wordmark';

const DAYS = ['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
type TitlePick = Awaited<ReturnType<UI['title']>>;

export function title(layer: Layer, info: Parameters<UI['title']>[0], openSettings: () => Promise<void>): Promise<TitlePick> {
  return new Promise((resolve) => {
    const mark = createWordmark(layer.still);
    const pick = (choice: TitlePick) => {
      removeEventListener('keydown', onKey, true);
      void page.close().then(mark.stop);
      resolve(choice);
    };
    const row = (label: string, note: string, act: () => void) =>
      h('li', {}, h('button', { type: 'button', class: 'row', onclick: act }, h('span', {}, label), h('i', {}, note)));
    const start = button(info.hasSave ? 'Start again' : 'Go to class', () => pick('start'), 'btn btn-start', 'Enter');
    const resume = info.hasSave ? button('Continue', () => pick('continue'), 'btn btn-start', 'Enter') : null;
    const menu = h('div', { class: 'title-menu' },
      resume ?? start,
      h('ul', { class: 'slip', style: `clip-path:${torn('menu', 'b', 9, 40)}` },
        resume ? row('Start again', 'from Monday', () => pick('start')) : null,
        row('Daily lecture', 'same for everyone', () => pick('daily')),
        row('How to play', '20 seconds', () => void howTo(layer)),
        row('Settings', 'sound, webcam', () => void openSettings())),
    );
    if (resume && info.saveDay) resume.querySelector('span')!.append(h('small', {}, DAYS[info.saveDay as Day]));
    arrowNav(menu);
    const page = layer.open('title', 'Half-Asleep, main menu', [
      h('div', { class: 'title-stack' }, mark.el,
        h('p', { class: 'title-line' }, h('span', {}, 'It is 8 AM. You slept three hours. Hold your own eyelids open.')), menu,
        info.best ? h('p', { class: 'best' }, h('span', {}, `Best so far: ${info.best}`)) : null),
    ], resume ?? start);
    const onKey = (e: KeyboardEvent) => {
      if (page.el.inert || (e.key !== 'Enter' && e.key !== ' ')) return;
      if (page.el.contains(document.activeElement) && document.activeElement !== page.el) return;
      e.preventDefault();
      (resume ?? start).click();
    };
    addEventListener('keydown', onKey, true);
  });
}

const cap = (k: string) => `<span class="mini-key">${k}</span>`;
export async function howTo(layer: Layer): Promise<void> {
  const item = (keys: string, head: string, body: string) =>
    h('li', {}, h('div', { class: 'how-keys', html: keys }), h('div', {}, h('h3', {}, head), h('p', {}, body)));
  await new Promise<void>((resolve) => {
    const page = layer.open('howto dim', 'How to play', [
      h('div', { class: 'sheet ruled how' }, h('h2', {}, 'How to stay awake'),
        h('ul', {},
          item(cap('Q') + cap('P'), 'Hold up your eyelids', 'Q is the left one, P is the right one. Your fingers cramp, so take turns. Blinking is free. Naps are not.'),
          item(cap('W') + cap('O'), 'Balance your head', 'Tap W to tip it left and O to tip it right. It weighs five kilos and wants the desk.'),
          item(cap('Space'), 'Slap yourself', 'Wakes you up. Everyone hears it.'),
          item('<svg viewBox="0 0 64 40"><path d="M4 8h56M4 20h56M4 32h56" stroke="#9db0e6" stroke-width="1.5"/><path d="M6 17q3-9 6 0t6 0t6 1t6 2q12 3 30 14" fill="none" stroke="#1f3fd1" stroke-width="2.4" stroke-linecap="round"/></svg>', 'Your notes are the score', 'What you hear gets written down. What you miss becomes a scribble. Friday\'s exam is on all of it.'),
          item('<svg viewBox="0 0 64 40"><rect x="22" y="3" width="21" height="34" fill="#ff9e7a" stroke="#17302f" stroke-width="3"/><circle cx="38" cy="21" r="2" fill="#17302f"/></svg>', 'If you do fall asleep', 'Walk through the dream with WASD and the mouse, and find the door. If the classroom looks wrong afterwards, you are not awake. Click the wrong thing.')),
        button('Understood', () => void page.close().then(resolve), 'btn', 'Enter')),
    ]);
    page.el.querySelector<HTMLElement>('.btn')!.focus();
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

export async function dayCard(layer: Layer, lec: Lecture): Promise<void> {
  const leaf = h('div', { class: 'leaf' },
    h('div', { class: 'leaf-top' }, h('span', {}, 'December'), h('span', {}, '8:00 AM')),
    h('div', { class: 'leaf-day' }, lec.dayName),
    h('div', { class: 'leaf-lecture' }, lec.title),
    h('div', { class: 'leaf-twist' }, h('b', {}, lec.twistName), h('p', {}, lec.twistHint)),
    h('p', { class: 'leaf-omen' }, OMENS[lec.day - 1] ?? OMENS[0]));
  const page = layer.open('daycard', `${lec.dayName}, 8 AM. ${lec.title}. ${lec.twistName}. ${lec.twistHint}`, [
    h('div', { class: 'leaf under' }), leaf, h('div', { class: 'binding' })]);
  await dismissed(page.el, 2300, 300);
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
