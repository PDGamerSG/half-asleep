/** Everything on screen while you try to stay awake. Called every frame, writes only what changed. */
import type { HudState, UI } from '../contracts';
import { lectureForDay } from '../content/lectures';
import { art, clamp, h, held, rng } from './dom';
import { LivePage } from './handwriting';

type TouchKey = Parameters<Parameters<UI['onTouchKey']>[0]>[0];

/* ---------- Cached writers: no DOM write unless the value moved ---------- */
type Writer<T> = (value: T) => void;
function cached<T>(write: Writer<T>): Writer<T> {
  let last: T | undefined;
  return (v) => { if (v !== last) write((last = v)); };
}
const move = (el: HTMLElement | SVGElement) => cached<string>((v) => { el.style.transform = v; });
const fade = (el: HTMLElement | SVGElement) => cached<number>((v) => { el.style.opacity = String(v); });
const say = (el: HTMLElement) => cached<string>((v) => { el.textContent = v; });
const flag = (el: HTMLElement, name: string) => cached<boolean>((v) => { el.classList.toggle(name, v); });
const step = (v: number, n = 50): number => Math.round(v * n) / n;

const eyeSvg = (id: string, iris: string, veins: boolean): string => `
<svg viewBox="0 0 80 46"><defs><clipPath id="${id}"><path d="M4 24 Q40 -8 76 24 Q40 52 4 24Z"/></clipPath></defs>
<g clip-path="url(#${id})"><rect width="80" height="46" fill="#fffaf0"/>
${veins ? '<g class="veins" fill="none" stroke="#e0312b" stroke-width="1.5" stroke-linecap="round"><path d="M5 25 q7 -4 12 -1 t9 -3M9 30 q6 3 11 0 t8 2M12 17 q6 1 8 4M75 25 q-7 4 -12 0 t-9 2M71 31 q-6 1 -9 -2 t-8 3M68 17 q-5 1 -7 4"/></g>' : ''}
<g class="iris"><circle cx="40" cy="23" r="14" fill="${iris}"/><circle cx="40" cy="23" r="7" fill="#14100d"/><circle cx="45" cy="17" r="3.4" fill="#fff"/></g>
<g class="lid"><rect x="-4" y="-50" width="88" height="96" fill="#c98d62"/><path d="M-4 45.5H84" stroke="#3a2117" stroke-width="4"/></g></g>
<path d="M4 24 Q40 -8 76 24 Q40 52 4 24Z" fill="none" stroke="#2a1a13" stroke-width="3.4" stroke-linejoin="round"/></svg>`;

const PILLOW = 'M12 13 Q6 4 17 8 Q48 15 79 8 Q90 4 84 13 Q78 30 84 47 Q90 56 79 52 Q48 46 17 52 Q6 56 12 47 Q18 30 12 13Z';
const pillowSvg = `<svg viewBox="0 0 96 60"><defs><clipPath id="ha-pillow"><path d="${PILLOW}"/></clipPath></defs>
<path d="${PILLOW}" fill="#f6f0dc"/><g clip-path="url(#ha-pillow)"><rect class="fill" x="0" y="4" width="96" height="60" fill="#6a4bd8"/>
<path d="M22 0V60M34 0V60M46 0V60M58 0V60M70 0V60" stroke="#17302f" stroke-opacity=".16" stroke-width="2"/></g>
<path d="${PILLOW}" fill="none" stroke="#17302f" stroke-width="3" stroke-linejoin="round"/></svg>`;

const neckSvg = `<svg viewBox="0 0 150 92"><path d="M17 72 A62 62 0 0 1 133 72" fill="none" stroke="#17302f" stroke-width="11" stroke-linecap="round"/>
<path d="M17 72 A62 62 0 0 1 133 72" fill="none" stroke="#f6f0dc" stroke-width="6.5" stroke-linecap="round"/>
<path d="M17 72 A62 62 0 0 1 31 49M133 72 A62 62 0 0 0 119 49" fill="none" stroke="#e0312b" stroke-width="6.5" stroke-linecap="round"/>
<g class="head"><path d="M67 90 V62 H83 V90Z" fill="#c98d62" stroke="#2a1a13" stroke-width="3"/><path d="M55 40 Q55 18 75 18 Q95 18 95 40 Q95 66 75 66 Q55 66 55 40Z" fill="#d79c70" stroke="#2a1a13" stroke-width="3"/>
<path d="M53 40 Q48 10 75 11 Q102 10 97 40 Q92 27 82 26 Q70 32 58 28 Q54 33 53 40Z" fill="#22150f"/><path d="M63 45h8M79 45h8M71 56q4 -2 8 0" stroke="#2a1a13" stroke-width="3" stroke-linecap="round" fill="none"/></g></svg>`;

const planeSvg = '<svg viewBox="0 0 80 80"><path d="M40 4 L68 72 L43 60 L40 76 L37 60 L12 72Z" fill="#f6f0dc" stroke="#17302f" stroke-width="3" stroke-linejoin="round"/><path d="M40 4 L43 60 L40 76 L37 60Z" fill="#c9bd98"/><path d="M27 48 L36 50M22 60 L34 54M53 48 L44 50M58 60 L46 54" stroke="#1f3fd1" stroke-width="1.6"/></svg>';

const PROF: Record<HudState['profState'], string> = {
  writing: 'Facing the board', lecturing: 'Lecturing', turning: 'Turning round', staring: 'Looking at you', asking: 'Asking you', angry: 'Done with you',
};

/** Optional: where he stands (metres, negative is your left). With it, the HUD lights the eye he can see. */
type HudInput = HudState & { profX?: number };

interface KeyView { el: HTMLElement; shake: Writer<string>; heat: Writer<number> }

export class Hud {
  readonly el: HTMLElement;
  captions = true;
  still = false;
  private readonly page = new LivePage();
  private readonly parts: ReturnType<Hud['build']>;
  private last = performance.now();
  private lastCaption = '';
  private words: { el: HTMLElement; at: number }[] = [];
  private fakeSince = 0;
  private readonly known = new Map<string, boolean>();
  private touch: ((key: TouchKey, down: boolean) => void)[] = [];

  constructor() {
    this.el = h('div', { class: 'hud', hidden: true });
    this.parts = this.build();
    if (matchMedia('(pointer: coarse)').matches) this.el.classList.add('touch');
    addEventListener('touchstart', () => this.el.classList.add('touch'), { once: true, passive: true });
  }

  onTouch(cb: (key: TouchKey, down: boolean) => void): void { this.touch.push(cb); }

  private key(name: TouchKey, code: string, label: string): KeyView {
    const heat = h('i', { class: 'heat' });
    const el = h('div', { class: `key key-${name.toLowerCase()}`, 'data-code': code }, h('span', { class: 'cap' }, heat, h('b', {}, label)), h('em', { class: 'cramp' }, 'CRAMP'));
    const send = (down: boolean) => (e: PointerEvent) => {
      e.preventDefault();
      if (down) el.setPointerCapture(e.pointerId);
      if (el.classList.contains('tapped') === down) return;
      el.classList.toggle('tapped', down);
      for (const cb of this.touch) cb(name, down);
    };
    el.addEventListener('pointerdown', send(true));
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) el.addEventListener(type, send(false));
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    return { el, shake: move(el), heat: fade(heat) };
  }

  private build() {
    const q = this.key('Q', 'KeyQ', 'Q'), w = this.key('W', 'KeyW', 'W'), o = this.key('O', 'KeyO', 'O'), p = this.key('P', 'KeyP', 'P');
    const slap = this.key('Space', 'Space', matchMedia('(pointer: coarse)').matches ? 'Slap yourself' : 'Space: slap yourself');
    const pass = this.key('B', 'KeyB', matchMedia('(pointer: coarse)').matches ? 'Washroom' : 'B: washroom');
    const eyeL = art(eyeSvg('ha-eye-l', '#5b3a22', false), 'lid-eye'), eyeR = art(eyeSvg('ha-eye-r', '#5b3a22', false), 'lid-eye');
    const neck = art(neckSvg, 'neck-art');
    const keys = h('div', { class: 'keys', 'aria-hidden': 'true' },
      h('div', { class: 'group lid-l' }, eyeL, q.el, h('span', { class: 'tape' }, 'Hold: left eyelid')),
      h('div', { class: 'group neck' }, neck, h('div', { class: 'pair' }, w.el, o.el), h('span', { class: 'tape' }, 'Tap: neck')),
      h('div', { class: 'group lid-r' }, eyeR, p.el, h('span', { class: 'tape' }, 'Hold: right eyelid')),
      h('div', { class: 'spare' }, slap.el, pass.el));

    const pillow = art(pillowSvg, 'pillow');
    const sleepText = h('span', { class: 'tape' }, 'Sleepy');
    const profEye = art(eyeSvg('ha-eye-p', '#6b4a1f', true), 'prof-eye');
    const profText = h('span', { class: 'tape' }, 'Lecturing');
    const rule = h('span', { class: 'side-rule' }, 'He only sees the eye on his side');
    const clock = h('b', { class: 'clock' }, '0:00');
    const marker = h('i', { class: 'marker' });
    const ruler = h('div', { class: 'ruler' }, h('span', { class: 'ticks' }), marker);
    const top = h('div', { class: 'hud-top' },
      h('div', { class: 'gauge' }, pillow, sleepText),
      h('div', { class: 'gauge time' }, ruler, h('span', { class: 'time-tag' }, clock, ' until the bell')),
      h('div', { class: 'gauge prof' }, profEye, profText, rule));

    const caption = h('p', { class: 'caption' });
    const plane = art(planeSvg, 'plane');
    const metres = h('b', {}, ''), alarm = h('span', { class: 'cue-alarm' });
    const cue = h('div', { class: 'dream-cue' }, plane, h('div', { class: 'cue-text' }, alarm, metres, h('span', { class: 'cue-how' }, matchMedia('(pointer: coarse)').matches ? 'Steer with the eye buttons' : 'Steer with the arrow keys or the mouse')));
    const off = h('p', { class: 'off-note' }, `...something is off. ${matchMedia('(pointer: coarse)').matches ? 'Tap' : 'Click'} it.`);
    this.el.append(top, caption, keys, this.page.el, cue, off);

    const find = (box: HTMLElement, sel: string) => box.querySelector<SVGElement>(sel)!;
    return {
      q, w, o, p, slap,
      lidL: move(find(eyeL, '.lid')), lidR: move(find(eyeR, '.lid')),
      head: move(find(neck, '.head')), neckBad: flag(neck, 'bad'),
      group: { neck: this.keysGroup(keys, '.neck'), slap: slap.el, notes: this.page.el },
      rule: say(rule), ruleOn: flag(rule, 'on'), wantL: flag(q.el, 'wanted'), wantR: flag(p.el, 'wanted'),
      pushW: flag(w.el, 'wanted'), pushO: flag(o.el, 'wanted'),
      crampL: flag(q.el, 'cramped'), crampR: flag(p.el, 'cramped'),
      slapFill: move(slap.el.querySelector<HTMLElement>('.heat')!), slapReady: flag(slap.el, 'ready'),
      pillow: move(pillow), fill: move(find(pillow, '.fill')), sleepText: say(sleepText),
      profLid: move(find(profEye, '.lid')), veins: fade(find(profEye, '.veins')), profEye: move(profEye), profText: say(profText), profBad: flag(profText, 'bad'),
      pass: flag(pass.el, 'unseen'), clock: say(clock), marker: move(marker), caption,
      plane: move(plane), metres: say(metres), alarm: say(alarm),
      mode: cached<string>((v) => { this.el.dataset.mode = v; }),
      off: flag(this.el, 'is-off'),
      heading: cached<number>((d) => { const l = lectureForDay(d); this.page.setHeading(d > 4 ? 'Friday: the exam' : `${l.dayName.slice(0, 3)}, ${l.title}`); }),
      blur: cached<number>((v) => { caption.dataset.blur = String(v); }),
    };
  }

  private keysGroup(keys: HTMLElement, sel: string): HTMLElement { return keys.querySelector<HTMLElement>(sel)!; }

  /** Monday hands you one thing at a time. A new thing gets one small beat of attention. */
  private reveal(which: 'neck' | 'slap' | 'notes', on: boolean): void {
    const before = this.known.get(which);
    if (before === on) return;
    this.known.set(which, on);
    const el = this.parts.group[which];
    el.classList.toggle('unseen', !on);
    el.classList.toggle('arrive', on && before === false);
  }

  show(on: boolean): void {
    this.el.hidden = !on;
    this.last = performance.now();
    if (!on) for (const el of this.el.querySelectorAll('.tapped')) el.classList.remove('tapped');
  }

  private setCaption(text: string): void {
    this.lastCaption = text;
    const r = rng(text);
    this.words = text.split(' ').filter(Boolean).map((w, i) => ({ el: h('span', { style: `animation-delay:${i * 45}ms` }, `${w} `), at: 0.08 + r() * 0.8 }));
    this.parts.caption.replaceChildren(h('span', { class: 'strip' }, ...this.words.map((w) => w.el)));
    this.parts.caption.hidden = !text;
  }

  update(st: HudInput): void {
    const now = performance.now();
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    const v = this.parts;

    v.mode(st.mode === 'dream' ? 'dream' : 'class');
    this.fakeSince = st.mode === 'fakeWake' ? this.fakeSince || now : 0;
    v.off(this.fakeSince > 0 && now - this.fakeSince > 4000);

    if (st.mode === 'dream') {
      // doorBearing: positive is to the right of where you look.
      v.plane(`rotate(${((st.doorBearing * 180) / Math.PI).toFixed(0)}deg)`);
      v.metres(st.pagesLeft ? `Lost note, ${Math.round(st.doorDistance)} m. ${st.pagesLeft} to go.` : st.doorDistance < 3 ? 'Door. Right there.' : `Door, ${Math.round(st.doorDistance)} m`);
      v.alarm(st.alarm === undefined ? '' : `Alarm in ${Math.ceil(st.alarm)}`);
      return;
    }

    this.reveal('neck', st.reveal.neck);
    this.reveal('slap', st.reveal.slap);
    this.reveal('notes', st.reveal.notes);

    const cramped = (k: KeyView, strain: number, phase: number) => {
      k.heat(step(strain * strain));
      const amp = this.still || strain < 0.4 ? 0 : (strain - 0.4) * 5;
      k.shake(amp ? `translate(${(Math.sin(now * 0.071 + phase) * amp).toFixed(1)}px,${(Math.cos(now * 0.093 + phase) * amp * 0.6).toFixed(1)}px)` : '');
    };
    cramped(v.q, st.crampL ? 1 : st.strainL, 0);
    cramped(v.p, st.crampR ? 1 : st.strainR, 2);
    v.crampL(st.crampL);
    v.crampR(st.crampR);
    const lid = (open: number) => `translateY(${(-46 * step(clamp(open), 60)).toFixed(1)}px)`;
    v.lidL(lid(st.lidL));
    v.lidR(lid(st.lidR));

    v.head(`rotate(${(clamp(st.neck, -1.1, 1.1) * 62).toFixed(1)}deg)`);
    v.neckBad(Math.abs(st.neck) > 0.66);
    v.pushW(st.neck > 0.3);
    v.pushO(st.neck < -0.3);
    v.slapFill(`scaleX(${step(clamp(st.slapReady), 80)})`);
    v.slapReady(st.slapReady >= 1);
    v.pass(!st.pass);

    v.fill(`translateY(${(52 * (1 - step(clamp(st.sleepiness)))).toFixed(1)}px)`);
    const plump = 0.94 + step(st.sleepiness) * 0.2;
    v.pillow(`scale(${plump.toFixed(3)})`);
    v.sleepText(st.sleepiness < 0.25 ? 'Awake, somehow' : st.sleepiness < 0.5 ? 'Sleepy' : st.sleepiness < 0.78 ? 'Very sleepy' : 'Nearly gone');
    const sus = clamp(st.suspicion);
    v.profLid(lid(0.16 + sus * 0.84));
    v.veins(step(clamp((sus - 0.25) / 0.6), 25));
    v.profEye(`scale(${(1 + step(sus) * 0.16).toFixed(3)})`);
    v.profText(PROF[st.profState]);
    v.profBad(st.profState === 'staring' || st.profState === 'asking' || st.profState === 'angry');

    const seen = st.profState === 'staring' || st.profState === 'turning';
    const x = st.profX;
    v.ruleOn(seen);
    if (seen) v.rule(st.day === 1 ? 'Any open eye will do' : x === undefined ? 'He only sees the eye on his side' : x < -0.6 ? 'He sees your left eye' : x > 0.6 ? 'He sees your right eye' : 'He sees both eyes');
    v.wantL(seen && st.day > 1 && x !== undefined && x <= 0.6 && st.lidL < 0.4);
    v.wantR(seen && st.day > 1 && x !== undefined && x >= -0.6 && st.lidR < 0.4);

    const left = Math.max(0, Math.ceil(st.timeLeft));
    v.clock(`${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`);
    v.marker(`translateX(${(step(clamp(st.progress), 400) * 100).toFixed(2)}%)`);

    const text = this.captions ? st.caption : '';
    if (text !== this.lastCaption) this.setCaption(text);
    if (text) {
      v.blur(Math.round((1 - clamp(st.heardNow)) * 4));
      for (const word of this.words) {
        const gone = word.at > st.heardNow + 0.12;
        if (gone !== (word.el.className === 'gone')) word.el.className = gone ? 'gone' : '';
      }
    }

    v.heading(st.day);
    this.page.update(dt, st.notes, clamp(st.heardNow));
  }

  /** Show real key presses on the caps. */
  pressKeys(): void {
    for (const el of this.el.querySelectorAll<HTMLElement>('.key')) el.classList.toggle('down', held.has(el.dataset.code ?? ''));
  }
}
