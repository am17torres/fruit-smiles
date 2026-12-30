// The fruit in your hand, the one after it, and where you're aiming.

import { JW } from '../physics/units.js';

// how often each of the five smallest fruit is dealt, against the others
const DEAL = [5, 5, 4, 3, 2];

// How the fruit in hand is held. Every fruit sways a little (SWAY radians, a sway every 2π/3 s). One that hangs lying
// down, a lime or a kiwi (a strawberry hangs on its end), also swings onto its end and back, every SWING s, lying down
// as it comes up. It drops at the angle it's held at, so a player who lets go while it's on its end drops it in skinny,
// end first into a gap. Players wanted ovals to fall in skinny: this won on Claude's experiments page over turning
// onto its end in the hand and staying so, and over turning only once in the jar (tipping.js still does that).
const SWAY = 0.12,
  SWING = 2.4;

export class Hand {
  held = 0; // the fruit to drop (tier; -1: a Rainbow)
  next = 0;
  wildFrom = null; // the fruit a Rainbow replaced, while that rainbow is still waiting to drop
  aimX = JW / 2; // where it drops, across the jar
  cool = 0; // seconds until the next drop is allowed
  age = 0; // seconds since the fruit in hand came up
  #scores;
  #climb;
  #aged; // the fruit `age` is for

  // scores: the game's Scoreboard (bigger fruit are dealt once bigger fruit have been made); climb: how far the smallest
  // fruit dealt has moved up (climb.js)
  constructor(scores, climb) {
    this.#scores = scores;
    this.#climb = climb;
  }

  // the angle the fruit in hand is held at, at this age and game time (see SWING); d: the turn (radians) that would
  // stand it on its end (0 for one that hangs on its end, or a round one)
  static angle(d, age, time) {
    return (d * (1 - Math.cos((age * 2 * Math.PI) / SWING))) / 2 + Math.sin(time * 3) * SWAY;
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
      w = DEAL.slice(0, this.top + 1).map((v, i) => v * climb.share(i));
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
    this.age = 0;
  }

  update(dt) {
    this.cool = Math.max(0, this.cool - dt);
    // a different fruit in hand (a drop, a Swap, Undo) starts its swing again, lying down
    if (this.held !== this.#aged) {
      this.#aged = this.held;
      this.age = 0;
    } else this.age += dt;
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
