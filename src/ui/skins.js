// The skins in use: the jar, the scene behind it and the song, each picked in the Store (content/skins.js lists them;
// a skin not owned falls back to the first). The scene is a set of CSS variables on the page.

import { SCENE_VARS, SKINS, owns } from '../content/skins.js';

const THEME0 = document.querySelector('meta[name=theme-color]').content;

export class Skins {
  #store;
  #musicSync;

  // store: where the choices are kept; musicSync(): the song changed
  constructor({ store, musicSync }) {
    this.#store = store;
    this.#musicSync = musicSync;
  }

  of(kind) {
    const store = this.#store;
    const want = store.get('fs_skin', {}) || {},
      L = SKINS[kind];
    return L.find(x => x.id === want[kind] && owns(kind, x.id)) || L[0];
  }

  jar() {
    return this.of('jar');
  }

  applyScene() {
    const sc = this.of('scene'),
      st = document.documentElement.style;
    for (const v of SCENE_VARS) {
      if (sc.vars) st.setProperty('--' + v, sc.vars[v]);
      else st.removeProperty('--' + v);
    }
    document.documentElement.dataset.scene = sc.id;
    document.querySelector('meta[name=theme-color]').content = sc.vars ? sc.vars.sky1 : THEME0;
  }

  use(kind, id) {
    const store = this.#store,
      musicSync = this.#musicSync;
    if (!owns(kind, id)) return;
    const want = { ...(store.get('fs_skin', {}) || {}), [kind]: id };
    store.set('fs_skin', want);
    if (kind === 'scene') this.applyScene();
    if (kind === 'music') musicSync();
  }
}
