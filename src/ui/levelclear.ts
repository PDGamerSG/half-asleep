/** Between levels: what you did, how many stars, what is next. */
import type { UI } from '../contracts';
import { h } from './dom';
import { button, type Layer } from './layer';

export const starRow = (n: number): HTMLElement => h('span', { class: 'stars', role: 'img', 'aria-label': `${n} of 3 stars` }, ...[1, 2, 3].map((i) => h('i', { class: i <= n ? 'on' : '' }, '★')));

export function levelClear(layer: Layer, r: Parameters<UI['levelClear']>[0]): Promise<'again' | 'on'> {
  return new Promise((resolve) => {
    const go = (to: 'again' | 'on') => { void page.close(); resolve(to); };
    const on = button(r.next, () => go('on'), r.stars ? 'btn' : 'btn plain', r.stars ? 'Enter' : undefined), again = button('Try again', () => go('again'), r.stars ? 'btn plain' : 'btn', r.stars ? undefined : 'Enter');
    const page = layer.open('race-end dim', `Level ${r.level}`, [
      h('div', { class: 'sheet ruled' }, h('p', { class: 'level-tag' }, `Level ${r.level} of 8`), h('h2', {}, r.title), starRow(r.stars),
        h('p', {}, r.line), h('p', { class: 'hand' }, r.joke), h('div', { class: 'actions' }, ...(r.stars ? [on, again] : [again, on])))], r.stars ? on : again);
    (r.stars ? on : again).focus();
  });
}
