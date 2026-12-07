// The fruit's look: the style in use (vector, or a sprite sheet) and its picture. Switching style switches the fruit's
// shapes too, and the fruit in the jar take them on where they are. A style's picture is fetched once and kept; if it
// can't be had, the game falls back to Classic.

import { STYLES } from '../content/styles.js';

// each style's picture, fetched once: a promise of the loaded image (or of null, if it can't be had). Each fruit is cut
// out of it by position, so a picture of another size (an older one, say, kept by the browser) is no use: it would
// draw pieces of the wrong fruit
const sheets = {};

export class ArtStyle {
  style; // the style in use (content/styles.js)
  sheet = null; // its picture, once loaded (a sprite style); null: drawn in vector
  #shapes;
  #game;
  #artChanged;

  // shapes: the fruit's shapes, which follow the style; game: its fruit are refitted to a new style; artChanged(): the
  // look changed (the page redraws what it painted)
  constructor({ shapes, game, artChanged }) {
    this.#shapes = shapes;
    this.#game = game;
    this.#artChanged = artChanged;
  }

  load(st) {
    return (
      sheets[st.img] ||
      (sheets[st.img] = new Promise(ok => {
        const im = new Image();
        im.onload = () => {
          if (st.size && (im.naturalWidth !== st.size[0] || im.naturalHeight !== st.size[1])) return ok(null);
          st.ready = im;
          ok(im);
        };
        im.onerror = () => ok(null);
        im.src = st.img;
      }))
    );
  }

  use(id) {
    const shapes = this.#shapes,
      artChanged = this.#artChanged;
    this.style = STYLES[id] || STYLES.classic;
    shapes.use(this.style);
    this.sheet = this.style.ready || null;
    if (this.style.img && !this.sheet) {
      const want = this.style;
      this.load(want).then(im => {
        if (this.style !== want) return;
        if (im) {
          this.sheet = im;
          artChanged();
        } else {
          this.use('classic');
          this.refit();
        }
      });
    }
  }

  // the jar's fruit take on the current style's shapes, where they are (a switch from the menu, mid-game)
  refit() {
    const game = this.#game,
      artChanged = this.#artChanged,
      physics = this.#game.physics;
    for (const b of physics.bodies) game.fit(b);
    artChanged();
  }

  get id() {
    return Object.keys(STYLES).find(k => STYLES[k] === this.style);
  }
}
