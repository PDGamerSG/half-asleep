/** The whole interface. The engine talks to it only through the `UI` contract. */
import '@fontsource/bagel-fat-one/latin.css';
import '@fontsource/kalam/latin-400.css';
import '@fontsource/kalam/latin-700.css';
import '@fontsource-variable/familjen-grotesk';
import './tokens.css';
import './hud.css';
import './screens.css';
import './retro.css';
import '@fontsource/vt323/latin.css';
import type { CreateUI, DayReport, Settings } from '../contracts';
import { paperGrain, wait } from './dom';
import { ending } from './ending';
import { exam } from './exam';
import { resetMetrics } from './handwriting';
import { Hud } from './hud';
import { Layer } from './layer';
import { night } from './night';
import { report } from './report';
import { h } from './dom';
import { levelClear } from './levelclear';
import { raceEnd } from './raceend';
import { title } from './retro';
import { dayCard, howTo, pause, settingsPage } from './screens';
import { Toasts } from './toasts';
import { ask, verdict } from './viva';

const STORE = 'half-asleep.settings';

function loadSettings(): Settings {
  const fresh: Settings = { volume: 0.8, captions: true, reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches, webcam: false };
  try {
    // The webcam always starts off: switching it on should be a choice, every time.
    return { ...fresh, ...(JSON.parse(localStorage.getItem(STORE) ?? '{}') as Partial<Settings>), webcam: false };
  } catch { return fresh; }
}

export const createUI: CreateUI = (root) => {
  root.classList.add('ha');
  document.documentElement.style.setProperty('--grain', paperGrain());
  const settings = loadSettings();
  const listeners: ((s: Settings) => void)[] = [];
  const hud = new Hud();
  const toasts = new Toasts();
  let yesterday: DayReport | null = null;
  const coach = h('div', { class: 'coach', role: 'status', hidden: true });
  root.append(hud.el, toasts.el, coach);
  const layer = new Layer(root, settings);

  const applySettings = () => {
    root.classList.toggle('still', layer.still);
    hud.still = layer.still;
    hud.captions = settings.captions;
  };
  const changed = () => {
    applySettings();
    try { localStorage.setItem(STORE, JSON.stringify(settings)); } catch { /* private window */ }
    for (const cb of listeners) cb(settings);
  };
  applySettings();
  for (const type of ['keydown', 'keyup', 'blur'] as const) addEventListener(type, () => hud.pressKeys());

  // Letter shapes are measured, so pages wait briefly for the fonts.
  const fonts = Promise.race([
    Promise.all([document.fonts.load("40px 'Bagel Fat One'", 'HALF'), document.fonts.load('20px Kalam', 'abc'), document.fonts.load('700 20px Kalam', 'abc'), document.fonts.load("20px 'Familjen Grotesk Variable'", 'abc')]).then(resetMetrics),
    wait(2500),
  ]).catch(() => undefined);

  return {
    settings,
    onSettings: (cb) => { listeners.push(cb); },
    onTouchKey: (cb) => hud.onTouch(cb),
    title: async (info) => {
      await fonts;
      const pick = await title(layer, info, () => settingsPage(layer, changed));
      if (pick === 'start' || pick === 1) await howTo(layer);
      yesterday = null;
      return pick;
    },
    howTo: () => howTo(layer),
    night: async (day, dayName) => { await fonts; return night(layer, day, dayName, yesterday); },
    dayCard: (lecture, level) => dayCard(layer, lecture, level),
    levelClear: (r) => levelClear(layer, r),
    showHud: (on) => { hud.show(on); if (!on) toasts.clear(); },
    hud: (state) => hud.update(state),
    ask: (q) => ask(layer, q),
    verdict: (j) => verdict(layer, j),
    report: async (r, canSkip) => { await fonts; yesterday = r; return report(layer, r, canSkip); },
    exam: async (items, judge, notes) => { await fonts; return exam(layer, items, judge, notes); },
    ending: async (e) => { await fonts; return ending(layer, e); },
    coach: (text, small) => {
      coach.hidden = !text;
      if (!text) return;
      coach.replaceChildren(...text.split(/(\[\w+\])/).filter(Boolean).map((t) => (t[0] === '[' ? h('kbd', {}, t.slice(1, -1)) : document.createTextNode(t))), ...(small ? [h('small', {}, small)] : []));
      coach.style.animation = 'none'; void coach.offsetWidth; coach.style.animation = '';
    },
    raceEnd: (r) => raceEnd(layer, r),
    pause: () => pause(layer, changed),
    toast: (text, tone = 'info') => toasts.add(text, tone),
  };
};
