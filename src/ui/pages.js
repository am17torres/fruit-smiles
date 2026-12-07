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
  page = null; // the page open ('guide', 'powers', 'store'), or null
  #from = null; // the menu it was opened from
  #onOpen;
  #onClose;

  // onOpen(): a page opened; onClose(id): page id closed
  constructor({ onOpen, onClose }) {
    this.#onOpen = onOpen;
    this.#onClose = onClose;
  }

  open(id, from) {
    if (this.page) return;
    this.page = id;
    this.#from = from;
    this.#onOpen();
    $(from).hidden = true;
    $(id).hidden = false;
    $(id).querySelector('.go').focus({ preventScroll: true });
  }

  close() {
    if (!this.page) return;
    const id = this.page;
    this.page = null;
    $(id).hidden = true;
    $(this.#from).hidden = false;
    const b = $(this.#from).querySelector(`[data-page=${id}]`);
    if (b) b.focus({ preventScroll: true });
    this.#onClose(id);
  }
}
