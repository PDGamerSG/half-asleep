import { h } from '../ui/dom';
import './race.css';

const NTH = ['', '1st', '2nd', '3rd', '4th'], TOUCH = matchMedia('(pointer: coarse)').matches;
export class RaceHud {
  private place = h('b', {}, '4th'); private clock = h('span', {}, '0.0'); private big = h('div', { class: 'race-count' }); private msg = h('div', { class: 'race-msg' });
  private dots = [0, 1, 2, 3].map((i) => h('i', { class: `dot d${i}` })); private el: HTMLElement; private last = '';
  constructor(root: HTMLElement, press: (k: 'left' | 'right' | 'hop') => void) {
    const key = (k: string, t: string) => h('span', {}, h('kbd', {}, k), t);
    this.el = h('div', { class: 'race', hidden: true },
      h('div', { class: 'race-place' }, this.place, h('small', {}, 'First two get in')),
      h('div', { class: 'race-bar' }, h('em', {}, 'Washroom'), h('div', { class: 'race-line' }, ...this.dots), h('em', {}, 'Room 8')),
      h('div', { class: 'race-time' }, this.clock, ' s'), this.big, this.msg,
      TOUCH ? h('div', { class: 'race-keys touchy' }, 'Tap left or right to steer. Tap the middle to hop.') : h('div', { class: 'race-keys' }, key('←', ''), key('→', 'change lane'), key('Space', 'hop'), h('span', {}, 'Chai makes you fast')));
    root.append(this.el);
    this.el.addEventListener('pointerdown', (e) => { e.preventDefault(); const x = e.clientX / innerWidth; press(x < 0.36 ? 'left' : x > 0.64 ? 'right' : 'hop'); });
  }
  show(on: boolean) { this.el.hidden = !on; this.msg.textContent = ''; }
  count(t: string) { if (t === this.last) return; this.last = t; this.big.textContent = t; this.pop(this.big); }
  say(t: string, tone: 'good' | 'bad') { this.msg.textContent = t; this.msg.className = `race-msg ${tone}`; this.msg.getAnimations().forEach((a) => a.cancel()); this.msg.animate([{ opacity: 0, transform: 'translateX(-50%) scale(.6) rotate(-5deg)' }, { opacity: 1, transform: 'translateX(-50%) scale(1.06) rotate(-3deg)', offset: 0.16 }, { opacity: 1, transform: 'translateX(-50%) scale(1) rotate(-3deg)', offset: 0.75 }, { opacity: 0, transform: 'translateX(-50%) translateY(-14px) rotate(-3deg)' }], { duration: 1100, fill: 'forwards' }); }
  private pop(el: HTMLElement) { el.animate([{ transform: 'translate(-50%,-50%) scale(1.5)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(1)', opacity: 1 }], { duration: 180, easing: 'cubic-bezier(.2,.9,.3,1)' }); }
  update(place: number, at: number[], time: number) {
    if (this.place.textContent !== NTH[place]) { this.place.textContent = NTH[place]!; this.place.dataset.ok = String(place <= 2); }
    this.clock.textContent = time.toFixed(1);
    at.forEach((v, i) => { this.dots[i]!.style.left = `${(v * 100).toFixed(1)}%`; });
  }
}
