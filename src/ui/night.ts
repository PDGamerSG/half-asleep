/** 11 PM. Eight hours, one phone. The phone would like a word. */
import type { Day, DayReport, NightChoice, NightResult } from '../contracts';
import { art, arrowNav, h, rng } from './dom';
import { button, type Layer } from './layer';

const BLOCKS = ['11 PM to 1 AM', '1 AM to 3 AM', '3 AM to 5 AM', '5 AM to 7 AM'];
const CLOCK = ['11:00', '1:00', '3:00', '5:00', '7:00'];
const LABEL: Record<NightChoice, string> = { sleep: 'Sleep', reels: 'Reels', assignment: 'Assignment' };

const TEMPTATIONS: [app: string, text: string][] = [
  ['Reels', 'A man in Finland is pressure-washing a carpet. Part 1 of 9.'],
  ['Reels', 'Your cousin shared a reel. "this is literally you"'],
  ['Hostel group', '43 new messages. One of them is about you.'],
  ['Reels', 'You stopped at the part before the good part.'],
  ['Reels', 'A dog has learned to say "mama". Allegedly.'],
  ['Class group', 'Rohit: anyone awake? (seen by 61)'],
  ['Screen time', 'You are 4 minutes away from beating yesterday.'],
  ['Reels', 'Physics explained in 30 seconds. So it is basically studying.'],
];
const AFTER = ['It was 47 reels.', 'The carpet was very clean.', 'There was no part 2.', 'It did not say "mama".'];

const PHONE_ICON: Record<NightChoice, string> = {
  sleep: '<svg viewBox="0 0 24 24"><path d="M2 18V7M2 15h20v3M22 15v-2a4 4 0 0 0-4-4H9v6" fill="none"/><circle cx="5.6" cy="11.4" r="1.9"/></svg>',
  reels: '<svg viewBox="0 0 24 24"><rect x="5" y="2.5" width="14" height="19" rx="2" fill="none"/><path d="M10 8.5v7l6-3.500z"/></svg>',
  assignment: '<svg viewBox="0 0 24 24"><path d="M5 3h10l4 4v14H5zM8.500 11h7M8.500 15h5" fill="none"/></svg>',
};

const bedSvg = `<svg viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice">
<rect width="1600" height="1000" fill="#1b2747"/>
<g fill="none" stroke="#2a3a66" stroke-width="3"><path d="M0 190H1600M0 330H1600M0 470H1600M0 610H1600M0 750H1600M0 890H1600"/><path d="M130 0V1000M270 0V1000M410 0V1000M550 0V1000M690 0V1000M830 0V1000M970 0V1000M1110 0V1000M1250 0V1000M1390 0V1000M1530 0V1000"/></g>
<path d="M330 -90Q300 90 360 150Q800 214 1240 150Q1300 90 1270 -90Z" fill="#0d1428" opacity=".55"/>
<path d="M340 -120Q306 60 366 120Q800 184 1234 120Q1294 60 1260 -120Z" fill="#cfd3dd"/><path d="M366 120Q800 184 1234 120Q1210 96 1190 40Q800 130 410 40Q396 96 366 120Z" fill="#a4abc0"/>
<path d="M-40 800Q300 700 640 800T1240 790T1660 780V1040H-40Z" fill="#6f2f2c"/><path d="M-40 800Q300 700 640 800T1240 790T1660 780V826Q1540 830 1240 838T640 848T-40 848Z" fill="#8d403a"/>
<g fill="none" stroke="#c78a5a" stroke-width="7" opacity=".55"><path d="M-40 888Q300 788 640 888T1240 878T1660 868"/><path d="M-40 930Q300 830 640 930T1240 920T1660 910"/></g></svg>`;

/** The night remembers the day. */
function lead(day: Day, last: DayReport | null): string {
  if (day === 5) return 'The exam covers everything you wrote down. You have seen what you wrote down.';
  if (!last) return 'Sleep is allowed. Nobody has ever picked it four times.';
  const heard = `${Math.round(last.heardPct)}%`;
  if (day === 2) {
    return !last.survived ? 'Monday ended early, for you. You had slept two hours. Tonight you get to choose.'
      : last.heardPct >= 70 ? `You heard ${heard} of Monday on two hours of sleep. Tonight you get to choose. Do not get cocky.`
        : `You heard ${heard} of Monday on two hours of sleep. Tonight you get to choose. Think about Monday.`;
  }
  return !last.survived ? `${last.dayName} ended with you in the corridor. Sleep is allowed, you know.`
    : last.heardPct >= 70 ? `You heard ${heard} of ${last.dayName}. The phone is very proud and would like to celebrate.`
      : `You heard ${heard} of ${last.dayName}. Nobody has ever picked sleep four times.`;
}

export function night(layer: Layer, day: Day, dayName: string, last: DayReport | null): Promise<NightResult> {
  return new Promise((resolve) => {
    const picks: (NightChoice | null)[] = [null, null, null, null];
    const rand = rng(`${dayName}${Date.now()}`);
    const clock = h('div', { class: 'ph-clock' }, CLOCK[0]);
    const alarm = h('div', { class: 'ph-date' }, `Alarm at 7:00. ${dayName} at 8:00.`);
    const rows = BLOCKS.map((label, i) => {
      const options = (Object.keys(LABEL) as NightChoice[]).map((c) =>
        h('button', { type: 'button', class: `opt opt-${c}`, 'aria-pressed': 'false', 'aria-label': `${label}: ${LABEL[c]}`, onclick: () => set(i, c) }, art(PHONE_ICON[c]), LABEL[c]));
      return { options, el: h('div', { class: 'block', role: 'group', 'aria-label': label }, h('span', { class: 'block-time' }, label), h('div', { class: 'opts' }, ...options)) };
    });
    const go = button('Fill all four blocks', () => finish(), 'btn');
    go.disabled = true;
    const tray = h('div', { class: 'ph-tray', 'aria-live': 'polite' });
    const tally = h('ul', {});
    const note = h('div', { class: 'sticky' }, h('h3', {}, `${dayName} morning, honestly`), tally);
    const phone = h('div', { class: 'phone' }, h('div', { class: 'ph-screen' },
      h('div', { class: 'ph-bar' }, h('span', {}, 'Hostel WiFi'), h('span', {}, '61%')), alarm, clock, tray,
      h('div', { class: 'blocks' }, ...rows.map((r) => r.el))));
    const page = layer.open('night', 'The night before. Fill four two-hour blocks.', [art(bedSvg, 'bed'),
      h('div', { class: 'night-grid' }, phone, h('div', { class: 'night-side' }, h('h2', {}, 'Eight hours until the alarm'),
        h('p', { class: 'night-lead' }, lead(day, last)), note, go))]);
    arrowNav(phone);
    rows[0].options[0].focus();

    const paint = () => {
      const count = (c: NightChoice) => picks.filter((p) => p === c).length;
      const [sleep, reels, work] = [count('sleep'), count('reels'), count('assignment')];
      const filled = sleep + reels + work;
      rows.forEach((r, i) => r.options.forEach((o, k) => o.setAttribute('aria-pressed', String(picks[i] === (Object.keys(LABEL) as NightChoice[])[k]))));
      clock.textContent = CLOCK[filled];
      const lids = sleep * 2 - reels - work;
      const line = (what: string, value: string, tone: string) => h('li', {}, h('span', {}, what), h('b', { class: tone }, value));
      tally.replaceChildren(
        line('Sleep', `${sleep * 2} h`, sleep > 1 ? 'good' : 'bad'),
        line('Eyelids', !filled ? 'to be decided' : lids > 4 ? 'light as paper' : lids > 0 ? 'lighter' : lids > -3 ? 'heavy' : 'two wet mattresses', !filled ? '' : lids > 0 ? 'good' : 'bad'),
        line('Charm when bluffing', reels > 1 ? 'convincing' : reels ? 'nearly there' : 'normal', reels > 1 ? 'good' : ''),
        line('Exam marks', work ? `+${work * 2}` : 'no change', work ? 'good' : ''));
      go.disabled = filled < 4;
      go.querySelector('span')!.textContent = filled < 4 ? `${4 - filled} ${filled === 3 ? 'block' : 'blocks'} left to fill` : sleep === 4 ? 'Switch the phone off' : 'Put the phone face down';
    };
    const set = (i: number, c: NightChoice) => {
      picks[i] = c;
      paint();
      if (c === 'sleep' && !tray.childElementCount && rand() < 0.6) later(500);
    };

    let timer = 0;
    let shown = Math.floor(rand() * TEMPTATIONS.length);
    const later = (ms: number) => { clearTimeout(timer); timer = window.setTimeout(ping, ms); };
    const clear = () => { tray.replaceChildren(); later(4200 + rand() * 3000); };
    const ping = () => {
      const [app, text] = TEMPTATIONS[shown++ % TEMPTATIONS.length];
      const open = h('button', { type: 'button', class: 'ph-open', onclick: () => {
        const at = picks.lastIndexOf('sleep') >= 0 ? picks.lastIndexOf('sleep') : picks.indexOf(null);
        if (at >= 0) { picks[at] = 'reels'; paint(); rows[at].el.classList.add('robbed'); setTimeout(() => rows[at].el.classList.remove('robbed'), 900); }
        const after = AFTER[Math.floor(rand() * AFTER.length)];
        tray.replaceChildren(h('div', { class: 'ph-note done' }, h('p', {}, at >= 0 ? `${after} ${BLOCKS[at]} is gone.` : after)));
        rows[Math.max(0, at)].options[1].focus();
        clearTimeout(timer);
        timer = window.setTimeout(clear, 2600);
      } }, 'Just one');
      const no = h('button', { type: 'button', class: 'ph-no', onclick: () => { clear(); rows[0].options[0].focus(); } }, 'Not now');
      tray.replaceChildren(h('div', { class: 'ph-note' }, h('b', {}, app), h('p', {}, text), h('div', {}, open, no)));
    };
    const finish = () => {
      if (picks.includes(null)) return;
      clearTimeout(timer);
      void page.close();
      resolve({ blocks: picks as NightChoice[] });
    };
    paint();
    later(2600);
  });
}
