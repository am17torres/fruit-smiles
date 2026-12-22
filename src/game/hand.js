// The fruit in your hand, the one after it, and where you're aiming.

import { JW } from '../physics/units.js';

// how often each of the five smallest fruit is dealt, against the others
export const DEAL = [5, 5, 4, 3, 2];
// only the ovals among them (strawberries, limes and kiwis), for the experiments page's quick look at ovals tipping
export const OVALS = [0, 5, 4, 0, 2];

// How the fruit in hand is held. Every fruit sways a little (SWAY radians, a sway every 2π/3 s), and drops upright,
// whatever the sway. A strawberry hangs on its end; a lime or kiwi hangs lying down. Tried out on the experiments page
// (docs/experiments.md), one that hangs lying down can turn onto its end in the hand by itself, and drops at the angle
// it's held at:
//   turn   it turns onto its end over TURNS s after it comes up, and stays so, swaying like a strawberry
//   swing  it swings from lying onto its end and back, every SWINGS s: let go when it's on its end
export const HOLDS = ['turn', 'swing'];
const SWAY = 0.12,
  TURNS = 1,
  SWINGS = 2.4;

export class Hand {
  held = 0; // the fruit to drop (tier; -1: a Rainbow)
  next = 0;
  wildFrom = null; // the fruit a Rainbow replaced, while that rainbow is still waiting to drop
  aimX = JW / 2; // where it drops, across the jar
  cool = 0; // seconds until the next drop is allowed
  age = 0; // seconds since the fruit in hand came up
  #scores;
  #climb;
  #deal;
  #hold;
  #aged; // the fruit `age` is for

  // scores: the game's Scoreboard (bigger fruit are dealt once bigger fruit have been made); climb: how far the smallest
  // fruit dealt has moved up (climb.js); deal: how often each is dealt (DEAL, or OVALS); hold: how it's held (one of
  // HOLDS, or null: as ever)
  constructor(scores, climb, deal = DEAL, hold = null) {
    this.#scores = scores;
    this.#climb = climb;
    this.#deal = deal;
    this.#hold = hold;
  }

  // whether a fruit drops at the angle it's held at (see HOLDS)
  get turns() {
    return this.#hold !== null;
  }

  // the angle the fruit in hand is held at, at this time; d: the turn (radians) that would stand it on its end
  angle(d, time) {
    const sway = Math.sin(time * 3) * SWAY;
    if (this.#hold === 'turn') {
      const k = Math.min(1, this.age / TURNS);
      return d * k * k * (3 - 2 * k) + sway;
    }
    if (this.#hold === 'swing') return (d * (1 - Math.cos((this.age * 2 * Math.PI) / SWINGS))) / 2 + sway;
    return sway;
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
    this.age = 0;
  }

  update(dt) {
    this.cool = Math.max(0, this.cool - dt);
    // a different fruit in hand (a drop, a Swap, Undo) starts its turn again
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
