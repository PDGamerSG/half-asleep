import { h } from '../ui/dom';
import './race.css';

const NTH = ['', '1st', '2nd', '3rd', '4th'], TOUCH = matchMedia('(pointer: coarse)').matches;
export class RaceHud {
  private place = h('b', {}, '4th'); private clock = h('span', {}, '0.0'); private big = h('div', { class: 'race-count' }); private msg = h('div', { class: 'race-msg' });
  private dots = [0, 1, 2, 3].map((i) => h('i', { class: `dot d${i}` })); private el: HTMLElement; private last = '';
  private bar = h('i', { class: 'bend' }); private hopText = h('span', {}, ''); private hop = h('div', { class: 'race-key hop' }, this.bar, h('kbd', {}, TOUCH ? 'Middle' : 'Space'), this.hopText);
  private lean = ['←', '→'].map((k, i) => h('div', { class: 'race-key' }, h('kbd', {}, k), h('span', {}, i ? 'lean right' : 'lean left')));
  private tip = h('div', { class: 'race-tip' }, h('b', {}, 'Your other leg is still asleep.'), h('span', {}, TOUCH ? 'Hold the middle to bend, let go to hop. Hold a side to stay upright.' : 'Hold Space to bend, let go to hop. Arrows keep you upright.'));
  constructor(root: HTMLElement, press: (k: 'left' | 'right' | 'hop', on: boolean) => void) {
    this.el = h('div', { class: 'race', hidden: true },
      h('div', { class: 'race-place' }, this.place, h('small', {}, 'First two get in')),
      h('div', { class: 'race-bar' }, h('em', {}, 'Washroom'), h('div', { class: 'race-line' }, ...this.dots), h('em', {}, 'Room 8')),
      h('div', { class: 'race-time' }, this.clock, ' s'), this.big, this.msg,
      h('div', { class: `race-keys${TOUCH ? ' touchy' : ''}` }, this.lean[0]!, this.hop, this.lean[1]!), this.tip);
    root.append(this.el);
    const fingers = new Map<number, 'left' | 'right' | 'hop'>(), up = (e: PointerEvent) => { const k = fingers.get(e.pointerId); if (k) { fingers.delete(e.pointerId); press(k, false); } };
    this.el.addEventListener('pointerdown', (e) => { e.preventDefault(); const x = e.clientX / innerWidth, k = x < 0.33 ? 'left' : x > 0.67 ? 'right' : 'hop'; fingers.set(e.pointerId, k); press(k, true); });
    addEventListener('pointerup', up); addEventListener('pointercancel', up);
  }
  /** Lights the key that keeps you upright, and fills the hop key while the knee bends. */
  keys(lean: number, bend: number, floor: boolean, awake: boolean) {
    this.lean[0]!.classList.toggle('want', lean > 0.3); this.lean[1]!.classList.toggle('want', lean < -0.3); this.hop.classList.toggle('want', floor);
    this.bar.style.transform = `scaleX(${bend.toFixed(2)})`; const t = floor ? 'mash to get up' : awake ? 'two legs. Run!' : 'hold, let go: hop'; if (this.hopText.textContent !== t) this.hopText.textContent = t;
  }
  show(on: boolean) { this.el.hidden = !on; this.tip.classList.remove('gone'); this.msg.textContent = ''; }
  count(t: string) { if (t === this.last) return; if (t === 'HOP') setTimeout(() => this.tip.classList.add('gone'), 1500); this.last = t; this.big.textContent = t; this.pop(this.big); }
  say(t: string, tone: 'good' | 'bad') { this.msg.textContent = t; this.msg.className = `race-msg ${tone}`; this.msg.getAnimations().forEach((a) => a.cancel()); this.msg.animate([{ opacity: 0, transform: 'translateX(-50%) scale(.6) rotate(-5deg)' }, { opacity: 1, transform: 'translateX(-50%) scale(1.06) rotate(-3deg)', offset: 0.16 }, { opacity: 1, transform: 'translateX(-50%) scale(1) rotate(-3deg)', offset: 0.75 }, { opacity: 0, transform: 'translateX(-50%) translateY(-14px) rotate(-3deg)' }], { duration: 1100, fill: 'forwards' }); }
  private pop(el: HTMLElement) { el.animate([{ transform: 'translate(-50%,-50%) scale(1.5)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(1)', opacity: 1 }], { duration: 180, easing: 'cubic-bezier(.2,.9,.3,1)' }); }
  update(place: number, at: number[], time: number) {
    if (this.place.textContent !== NTH[place]) { this.place.textContent = NTH[place]!; this.place.dataset.ok = String(place <= 2); }
    this.clock.textContent = time.toFixed(1);
    at.forEach((v, i) => { this.dots[i]!.style.left = `${(v * 100).toFixed(1)}%`; });
  }
}
