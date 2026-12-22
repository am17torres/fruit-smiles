// The fruit in your hand, the one after it, and where you're aiming.

import { JW } from '../physics/units.js';

// how often each of the five smallest fruit is dealt, against the others
export const DEAL = [5, 5, 4, 3, 2];
// only the ovals among them (strawberries, limes and kiwis), for the experiments page's quick look at ovals tipping
export const OVALS = [0, 5, 4, 0, 2];

export class Hand {
  held = 0; // the fruit to drop (tier; -1: a Rainbow)
  next = 0;
  wildFrom = null; // the fruit a Rainbow replaced, while that rainbow is still waiting to drop
  aimX = JW / 2; // where it drops, across the jar
  cool = 0; // seconds until the next drop is allowed
  #scores;
  #climb;
  #deal;

  // scores: the game's Scoreboard (bigger fruit are dealt once bigger fruit have been made); climb: how far the smallest
  // fruit dealt has moved up (climb.js); deal: how often each is dealt (DEAL, or OVALS)
  constructor(scores, climb, deal = DEAL) {
    this.#scores = scores;
    this.#climb = climb;
    this.#deal = deal;
  }

  // the biggest fruit dealt now: a lime at first, up to a kiwi once bigger fruit have been made (and never below the
  // climb's floor)
  get top() {
    return Math.max(2, Math.min(4, this.#scores.biggest - 1), Math.ceil(this.#climb.floor));
  }

  // a random fruit to drop: one of the five smallest, up to the top, and the smaller ones more often; less and less of
  // the smallest as the climb goes on, then none of them
  deal() {
    const climb = this.#climb,
      w = this.#deal.slice(0, this.top + 1).map((v, i) => v * climb.share(i));
    let s = w.reduce((a, b) => a + b),
      r = Math.random() * s;
    for (let i = 0; i < w.length; i++) {
      r -= w[i];
      if (r <= 0 && w[i] > 0) return i;
    }
    return w.findIndex(v => v > 0);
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
