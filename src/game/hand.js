// The fruit in your hand, the one after it, and where you're aiming.

import { APPLE } from '../content/fruits.js';
import { JW } from '../physics/units.js';

// how often each of the five smallest fruit is dealt, against the others
const DEAL = [5, 5, 4, 3, 2];

export class Hand {
  held = 0; // the fruit to drop (tier; -1: a Rainbow)
  next = 0;
  wildFrom = null; // the fruit a Rainbow replaced, while that rainbow is still waiting to drop
  aimX = JW / 2; // where it drops, across the jar
  cool = 0; // seconds until the next drop is allowed
  #scores;
  #climb;

  // scores: the game's Scoreboard (bigger fruit are dealt once bigger fruit have been made); climb: how far the smallest
  // fruit dealt has moved up (climb.js)
  constructor(scores, climb) {
    this.#scores = scores;
    this.#climb = climb;
  }

  // the biggest fruit dealt now: a lime at first, up to a kiwi once bigger fruit have been made (and never below the
  // climb's floor); late in a game, once an orange has been made, now and then an apple
  get top() {
    return this.#apples() ? APPLE : Math.max(2, Math.min(4, this.#scores.biggest - 1), Math.ceil(this.#climb.floor));
  }

  // how far the top fruit is in the deal: all the way, but for apples coming in (the column draws it)
  get topShare() {
    return this.#apples() ? this.#climb.appleShare : 1;
  }

  // how often apples are dealt now (climb.js), once an orange has been made: bigger fruit come only after bigger fruit
  #apples() {
    return this.#scores.biggest > APPLE ? this.#climb.apples : 0;
  }

  // a random fruit to drop: one of the five smallest, up to the top, and the smaller ones more often; less and less of
  // the smallest as the climb goes on, then none of them; late in a game, now and then an apple
  deal() {
    const climb = this.#climb,
      w = DEAL.slice(0, this.top + 1).map((v, i) => v * climb.share(i));
    if (this.top === APPLE) w.push(this.#apples());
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
