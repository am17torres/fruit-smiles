// The fruit in your hand, the one after it, and where you're aiming.

import { JW } from '../physics/units.js';

export class Hand {
  held = 0; // the fruit to drop (tier; -1: a Rainbow)
  next = 0;
  wildFrom = null; // the fruit a Rainbow replaced, while that rainbow is still waiting to drop
  aimX = JW / 2; // where it drops, across the jar
  cool = 0; // seconds until the next drop is allowed
  #scores;

  // scores: the game's Scoreboard (bigger fruit are dealt once bigger fruit have been made)
  constructor(scores) {
    this.#scores = scores;
  }

  // a random fruit to drop: one of the five smallest, the bigger of them only once bigger fruit have been made, and
  // the smaller ones more often
  deal() {
    const top = Math.max(2, Math.min(4, this.#scores.biggest - 1));
    const w = [5, 5, 4, 3, 2].slice(0, top + 1);
    let s = w.reduce((a, b) => a + b),
      r = Math.random() * s;
    for (let i = 0; i < w.length; i++) {
      r -= w[i];
      if (r <= 0) return i;
    }
    return 0;
  }

  // a new game: two new fruit (once the scoreboard has been reset)
  newGame() {
    this.wildFrom = null;
    this.held = this.deal();
    this.next = this.deal();
    this.cool = 0;
  }

  // the held fruit has been dropped: the next one comes up, a new one is dealt, and there's a moment before the next
  // drop
  passOn() {
    this.held = this.next;
    this.wildFrom = null;
    this.next = this.deal();
    this.cool = 0.5;
  }

  update(dt) {
    this.cool = Math.max(0, this.cool - dt);
  }

  // for Undo (see undo.js): what a drop can change
  snapshot() {
    return { held: this.held, next: this.next, wildFrom: this.wildFrom };
  }
  restore(m) {
    this.held = m.held;
    this.next = m.next;
    this.wildFrom = m.wildFrom ?? null;
  }
}
