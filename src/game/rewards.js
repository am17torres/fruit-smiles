// The power-ups in hand, and the rewards the score earns: one more at each threshold, each a little further on than
// the last (the gap grows by a tenth, plus 600: 500, 1,150, 1,865, 2,652, 3,517...). Points come at a steady rate, about
// 35 a drop, so that is a power-up every 20 to 30 drops all game. (It grew by 45% each time: by the seventh, 80 drops.)
// Rewards are random, but a power-up given recently is less likely to come straight back: the one just given is a fifth
// as likely as usual, the one before that half, the one before that 80%, then back to normal. Repeats still happen,
// less often. Each game starts with no history.

import { PNAME } from '../content/powerups.js';

const RECENT = [0.2, 0.5, 0.8];

export class Rewards {
  pw = {}; // how many of each power-up are in hand, by key (blend and party too)
  nextPower = 500; // the score that earns the next reward
  powerFrom = 0; // the score the last one was earned at (where the meter starts)
  recent = []; // the last few given, oldest first

  // a new game: nothing in hand
  newGame() {
    this.nextPower = 500;
    this.powerFrom = 0;
    this.recent = [];
    this.pw = {
      pop: 0,
      grow: 0,
      swap: 0,
      magnet: 0,
      shake: 0,
      wild: 0,
      undo: 0,
      blend: 0,
      party: 0,
    };
  }

  // gives every reward a score has earned and not yet had; returns their keys, in order
  earn(score) {
    const got = [];
    while (score >= this.nextPower) {
      this.powerFrom = this.nextPower;
      this.nextPower += Math.round(this.nextPower * 0.1 + 600);
      const k = this.#pick();
      this.recent = [...this.recent, k].slice(-RECENT.length);
      this.pw[k]++;
      got.push(k);
    }
    return got;
  }

  // for Undo (see undo.js): what a drop can change
  snapshot() {
    return { nextPower: this.nextPower, powerFrom: this.powerFrom, pw: { ...this.pw }, recent: [...this.recent] };
  }
  restore(m) {
    this.nextPower = m.nextPower;
    this.powerFrom = m.powerFrom;
    this.recent = [...(m.recent || [])];
    this.pw = { ...m.pw };
  }

  #pick() {
    const ks = Object.keys(PNAME),
      w = ks.map(k => {
        const i = this.recent.lastIndexOf(k);
        return i < 0 ? 1 : (RECENT[this.recent.length - 1 - i] ?? 1);
      });
    let r = Math.random() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < ks.length; i++) {
      r -= w[i];
      if (r < 0) return ks[i];
    }
    return ks[ks.length - 1];
  }
}
