// The Store: a tile for every look (the fruit's style, the jar, the scene, the music), with a picture of it; tap one to
// use it. "Using" marks the one in use in each section. Every style's sheet is fetched in the background as the game
// starts (preload), and its card made then, so the Store never shows its pictures arriving.

import { BLUE, COCO, DRAGON, LIME, ORANGE, STRAW, T } from '../content/fruits.js';
import { SKINS, owns } from '../content/skins.js';
import { STYLES } from '../content/styles.js';
import { $ } from '../core/dom.js';
import { store } from '../core/storage.js';
import { JH, JW } from '../physics/units.js';
import { listFade } from './pages.js';

// the store offers fruit styles only when there is more than one to choose from
const shownStyles = () => Object.keys(STYLES).filter(k => !STYLES[k].hidden);
// a scene's picture: its sky, sun, two hills and the cloth
function scenePic(x) {
  const v = x.vars || x.show;
  return `radial-gradient(circle at 72% 30%,${v.sun} 0 12%,transparent 13%),linear-gradient(${v.sky1},${v.sky2} 56%,${v.h1} 56% 68%,${v.h2} 68% 80%,${v.cloth} 80%)`;
}

export class StorePage {
  #art;
  #shapes;
  #painter;
  #renderer;
  #sound;
  #skins;
  #sfx;
  #pages;
  #musicSync;

  // art, shapes, painter, renderer: the fruit's style and how its pictures are drawn; sound, sfx: a pick's sound;
  // skins: the jars, scenes and songs, and which are in use; pages: opens it; musicSync(): the music follows the Store
  constructor({ art, shapes, painter, renderer, sound, skins, sfx, pages, musicSync }) {
    this.#art = art;
    this.#shapes = shapes;
    this.#painter = painter;
    this.#renderer = renderer;
    this.#sound = sound;
    this.#skins = skins;
    this.#sfx = sfx;
    this.#pages = pages;
    this.#musicSync = musicSync;
  }

  // opens the Store, in place of menu `from`
  open(from) {
    const musicSync = this.#musicSync;
    const one = shownStyles().length < 2;
    $('fHead').hidden = $('fList').hidden = one;
    if (!one) this.#styleList();
    if (!$('skList').firstChild) this.#storeList();
    this.#storeMarks();
    this.#pages.open('store', from);
    listFade($('shopList'));
    musicSync();
  }

  pickStyle(id) {
    const art = this.#art,
      sfx = this.#sfx;
    if (!owns('fruit', id)) return;
    const was = art.id;
    store.set('fs_style', id);
    art.use(id);
    art.refit();
    this.#styleList();
    this.restyle();
    if (id !== was) {
      sfx.picked();
    }
  }

  preload() {
    const art = this.#art;
    const cur = art.style.img ? art.load(art.style) : Promise.resolve();
    cur
      .then(() => {
        for (const id of shownStyles()) if (STYLES[id].img) art.load(STYLES[id]);
      })
      .then(() => this.#styleRows());
  }

  // the pictures that show the fruit in the style in use: the guide tiles' strawberry and the jars in the store
  restyle() {
    const painter = this.#painter;
    for (const im of document.querySelectorAll('.pgt .fi')) im.src = painter.iconURL(STRAW);
    for (const b of $('skList').querySelectorAll('.sk[data-kind=jar]'))
      this.#jarPic(
        b.querySelector('canvas'),
        SKINS.jar.find(x => x.id === b.dataset.id),
      );
  }

  // the store's Fruit section: each style as a card with its blueberry, like the jar and scene cards. Each card's picture
  // is drawn once, as soon as that style's sheet is in, so the store never shows them arriving: every style's sheet is
  // fetched in the background as the game starts (the one in use first), and the cards are made then too
  #stylePreview(id, c) {
    const art = this.#art,
      shapes = this.#shapes,
      painter = this.#painter;
    const st = STYLES[id],
      g = c.getContext('2d');
    g.clearRect(0, 0, c.width, c.height);
    const was = [art.style, shapes.list, art.sheet];
    art.style = st;
    shapes.use(st);
    art.sheet = st.ready || null;
    try {
      painter.icon(g, BLUE, 80, 82, 116, 116, 'happy');
    } finally {
      [art.style, shapes.list, art.sheet] = was;
    }
  }

  #styleRows() {
    const art = this.#art;
    const L = $('fList');
    if (L.children.length) return L;
    for (const id of shownStyles()) {
      const b = document.createElement('button'),
        c = document.createElement('canvas');
      b.className = 'sk sty';
      b.setAttribute('role', 'radio');
      b.dataset.id = id;
      c.className = 'pv';
      c.width = c.height = 160;
      b.append(
        c,
        Object.assign(document.createElement('span'), {
          textContent: STYLES[id].name,
        }),
        document.createElement('em'),
      );
      b.onclick = () => this.pickStyle(id);
      L.append(b);
      // drawn when its sheet is in (or, if it can't be had, as the drawn-in-code fruit)
      if (!STYLES[id].img) this.#stylePreview(id, c);
      else art.load(STYLES[id]).then(() => this.#stylePreview(id, c));
    }
    return L;
  }

  #styleList() {
    const art = this.#art;
    const cur = art.id;
    for (const b of this.#styleRows().children) {
      const on = b.dataset.id === cur;
      b.setAttribute('aria-checked', on);
      b.querySelector('em').textContent = on ? 'Using' : 'Free';
    }
  }

  #storeList() {
    const sound = this.#sound,
      skins = this.#skins,
      sfx = this.#sfx;
    const L = $('skList');
    const pic = (k, x) =>
      k === 'jar'
        ? '<canvas class="pv" width="160" height="160"></canvas>'
        : k === 'music'
          ? `<img class="pv" src="music/${x.id}.webp" alt="" width="240" height="240">`
          : `<span class="pv" style="background:${scenePic(x)}"></span>`;
    L.innerHTML = [
      ['jar', 'Jars'],
      ['scene', 'Scenes'],
      ['music', 'Music'],
    ]
      .map(
        ([k, t]) =>
          `<h2 class="sh">${t}</h2><div class="sg">` +
          SKINS[k]
            .map(
              x =>
                `<button class="sk" data-kind="${k}" data-id="${x.id}" aria-pressed="false">${pic(k, x)}<span>${x.name}</span>${x.kind ? `<small>${x.kind}</small>` : ''}<em></em></button>`,
            )
            .join('') +
          '</div>',
      )
      .join('');
    for (const b of L.querySelectorAll('.sk')) {
      if (b.dataset.kind === 'jar')
        this.#jarPic(
          b.querySelector('canvas'),
          SKINS.jar.find(x => x.id === b.dataset.id),
        );
      b.onclick = () => {
        sound.wake();
        if (skins.of(b.dataset.kind).id === b.dataset.id) return;
        skins.use(b.dataset.kind, b.dataset.id);
        this.#storeMarks();
        sfx.picked();
      };
    }
  }

  #storeMarks() {
    const skins = this.#skins;
    for (const b of $('skList').querySelectorAll('.sk')) {
      const k = b.dataset.kind,
        x = SKINS[k].find(x => x.id === b.dataset.id),
        on = skins.of(k).id === x.id;
      b.setAttribute('aria-pressed', on);
      b.querySelector('em').textContent = on ? 'Using' : owns(k, x.id) ? (x.price ? x.price : 'Free') : x.price;
    }
  }

  // a jar's picture: the jar in that look, with a few happy fruit in it
  #jarPic(c, sk) {
    const painter = this.#painter,
      renderer = this.#renderer;
    const g = c.getContext('2d'),
      k = c.height / (JH + 70);
    g.clearRect(0, 0, c.width, c.height);
    g.save();
    g.translate((c.width - JW * k) / 2, 28 * k);
    g.scale(k, k);
    renderer.jar(g, sk, true);
    for (const [t, x, y] of [
      [COCO, 92, JH - 77],
      [DRAGON, 268, JH - 69],
      [ORANGE, 170, JH - 178],
      [LIME, 300, JH - 166],
      [STRAW, 64, JH - 180],
    ]) {
      g.save();
      g.translate(x, y);
      painter.paint(g, t, T[t][1], 'happy', false, 0, 0);
      g.restore();
    }
    g.restore();
  }
}
