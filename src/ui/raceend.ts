/** The door, open or closed. */
import type { UI } from '../contracts';
import { h } from './dom';
import { button, type Layer } from './layer';

const NTH = ['', 'First', 'Second', 'Third', 'Last'];
export function raceEnd(layer: Layer, r: Parameters<UI['raceEnd']>[0]): Promise<'again' | 'on'> {
  return new Promise((resolve) => {
    const go = (to: 'again' | 'on') => { void page.close(); resolve(to); };
    const again = button('Race again', () => go('again'), 'btn', 'Enter');
    const page = layer.open('race-end dim', r.won ? 'You got in' : 'The door closed', [
      h('div', { class: 'sheet ruled' }, h('h2', {}, r.won ? `${NTH[r.place]}. You are in.` : `${NTH[r.place]}. The door closed.`),
        h('p', {}, `Washroom to Room 8 in ${r.time.toFixed(1)} seconds.${r.best ? ' Your best yet.' : ''}`),
        h('p', { class: 'hand' }, r.won ? 'He has written "present" in very small letters.' : r.kicked ? 'He can see you through the window. He is still teaching.' : 'Two chairs were faster. One of them was empty.'),
        h('div', { class: 'actions' }, again, button(r.kicked ? 'Accept the absence' : 'Back to menu', () => go('on'), 'btn plain')))], again);
    again.focus();
  });
}
