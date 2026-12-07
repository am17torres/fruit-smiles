// The menus' pages (the fruit guide, the power-ups and the Store) open in place of the menu they were opened from, the
// start card or the pause menu, and go back to it.

import { $ } from '../core/dom.js';

// a list that scrolls fades out at the bottom while there is more below
export function listFade(gl) {
  gl.scrollTop = 0;
  gl.onscroll = () => gl.classList.toggle('more', gl.scrollTop + gl.clientHeight < gl.scrollHeight - 4);
  gl.onscroll();
}

export class Pages {
  #ui;
  #onOpen;
  #onClose;

  // ui: the page's state (which page is open, and from where); onOpen(): a page opened; onClose(id): page id closed
  constructor({ ui, onOpen, onClose }) {
    this.#ui = ui;
    this.#onOpen = onOpen;
    this.#onClose = onClose;
  }

  open(id, from) {
    const ui = this.#ui;
    if (ui.page) return;
    ui.page = id;
    ui.pageFrom = from;
    this.#onOpen();
    $(from).hidden = true;
    $(id).hidden = false;
    $(id).querySelector('.go').focus({ preventScroll: true });
  }

  close() {
    const ui = this.#ui;
    if (!ui.page) return;
    const id = ui.page;
    ui.page = null;
    $(id).hidden = true;
    $(ui.pageFrom).hidden = false;
    const b = $(ui.pageFrom).querySelector(`[data-page=${id}]`);
    if (b) b.focus({ preventScroll: true });
    this.#onClose(id);
  }
}
