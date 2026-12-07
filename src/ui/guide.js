// The guide's two pages: the fruit, each pair and what it makes (its pictures drawn once, in the style in use), and the
// power-ups, with the secret ones still to find.

import { MAX, T } from '../content/fruits.js';
import { PDESC, PNAME, PW } from '../content/powerups.js';
import { $ } from '../core/dom.js';
import { store } from '../core/storage.js';
import { STAR } from './hud.js';
import { listFade } from './pages.js';

export class Guide {
  #icons = null; // each fruit's picture, made the first time the guide opens in a style
  #pages;
  #painter;

  // pages: opens them; painter: draws the fruit
  constructor({ pages, painter }) {
    this.#pages = pages;
    this.#painter = painter;
  }

  openFruit(from) {
    const painter = this.#painter;
    if (!this.#icons) {
      this.#icons = T.map((f, i) => painter.iconURL(i));
      $('gList').innerHTML =
        `<div class="gr"><span class="st">Smallest</span><img class="res" src="${this.#icons[0]}" alt=""><span>${T[0][0]}</span></div>` +
        T.map(
          (f, i) =>
            `<div class="gr"><img src="${this.#icons[i]}" alt=""><i>+</i><img src="${this.#icons[i]}" alt=""><i>=</i>` +
            (i < MAX
              ? `<img class="res" src="${this.#icons[i + 1]}" alt=""><span>${T[i + 1][0]}</span>`
              : `<span class="mega">Mega splash! <span class="stars">${STAR}</span></span>`) +
            `</div>`,
        ).join('');
    }
    this.#pages.open('guide', from);
    listFade($('gList'));
  }

  // the fruit's style changed: the pictures are made again, next time
  restyle() {
    this.#icons = null;
  }

  openPowers(from) {
    const ic = sel => {
        const v = document.querySelector(sel);
        return v ? v.outerHTML : '';
      },
      row = (cls, icon, name, what) =>
        `<div class="pr"><span class="${cls}">${icon}</span><span><b>${name}</b>${what}</span></div>`;
    $('pList').innerHTML =
      [['undo', '#pUndo svg'], ...PW.map(([k]) => [k, '#p_' + k + ' svg'])]
        .map(([k, sel]) => row('pi', ic(sel), PNAME[k], PDESC[k]))
        .join('') +
      (store.get('fs_blender', false)
        ? row('pi bl', ic('#blendB svg'), 'Blender', PDESC.blend)
        : row('pi sec', '?', 'Secret', 'There’s one more power-up to find. Keep squishing fruit!')) +
      // once you've found the Blender, a second secret: something better still
      (store.get('fs_party', false)
        ? row('pi pt', ic('#partyB svg'), 'Fruit Party', PDESC.party)
        : store.get('fs_blender', false)
          ? row('pi sec', '?', 'Secret', 'There’s one more, even better than the Blender. Think big!')
          : '');
    this.#pages.open('powers', from);
    listFade($('pList'));
  }
}
