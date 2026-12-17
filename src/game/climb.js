// The climb: as a game goes on, the smallest fruit you're dealt moves up the fruit ladder. Blueberries come less and
// less often, until they stop; then strawberries go the same way; and so on, as far as the pace goes (to lime: once
// blueberries and strawberries are gone, it stops). It is slow on purpose. What moves it is still being tried out, so
// it is a choice (PACES): every drop, every merge, or the big fruit you make.
//
// The floor is how far it has got, in tiers: 0 deals every small fruit as usual; 1.4 deals no blueberries, and
// strawberries at 60% of their usual chance; 2 deals limes and up.
//
// Late apples can be switched on too (they're tried out apart from the climb, so no pace has them by itself): then
// apples come now and then late in a game: none while blueberries are still dealt, then a few more as the
// strawberries go, up to the pace's `apples` once they're gone (a weight against the hand's: a kiwi's is 2, so 1 is
// half as often as kiwis). That would be the climb's tension: bigger fruit fill the jar faster.

import { ORANGE } from '../content/fruits.js';
import { clamp } from '../core/math.js';

// What moves the climb (by), and what each step up costs (cost: one number a step, each step one fruit gone from the
// deal; as many steps as numbers, so [150, 350] stops at lime). The costs are set so that each pace loses its
// blueberries about 150 drops into a game, and is half way through the strawberries by about 325; limes stay. That is
// with the bot of tools/climb-sim.mjs, whose games last about 270 drops: run it to see what other costs would do.
//   drops   every drop counts 1
//   merges  every merge counts 1. A game has nearly as many merges as drops (each merge takes a fruit out of the jar,
//           and the jar holds only so many), so this goes at much the same speed, a little faster with good play
//   fruit   the big fruit you make: an orange counts 1, and each size up twice as much (a dragon fruit 2, a coconut 4,
//           a pineapple 8, a watermelon 16, a pumpkin 32, a Mega splash 64). It stands still until you make big fruit
//   off     it never moves: the deal as it was before the climb
export const PACES = {
  drops: { by: 'drops', cost: [150, 350] },
  merges: { by: 'merges', cost: [130, 350] },
  fruit: { by: 'fruit', cost: [25, 150] },
  off: { by: 'off', cost: [] },
};

// the late apples' weight when they're switched on ({ ...PACES.drops, apples: APPLES }): see tools/climb-sim.mjs
export const APPLES = 1;

// what a merge that made fruit t is worth to the 'fruit' pace (t: MAX + 1 for a Mega splash)
export const bigFruit = t => (t >= ORANGE ? 2 ** (t - ORANGE) : 0);

export class Climb {
  points = 0; // how far this game has come, in what the pace counts
  #pace;

  // pace: one of PACES, or one made up the same way (speed: how many times faster than its costs)
  constructor(pace = PACES.drops, speed = 1) {
    this.#pace = { by: pace.by, cost: pace.cost.map(c => c / speed), apples: pace.apples || 0 };
  }

  get by() {
    return this.#pace.by;
  }

  // the floor no climb goes past (the number of steps)
  get top() {
    return this.#pace.cost.length;
  }

  // the smallest fruit dealt, in tiers, with how far the next one is on its way out (see above)
  get floor() {
    let p = this.points;
    const cost = this.#pace.cost;
    for (let i = 0; i < cost.length; i++) {
      if (p < cost[i]) return i + p / cost[i];
      p -= cost[i];
    }
    return cost.length;
  }

  // how much of its usual chance fruit t keeps: all of it above the floor, none below it, and at the floor, less the
  // further on the climb is
  share(t) {
    const f = this.floor,
      i = Math.floor(f);
    return t < i ? 0 : t > i ? 1 : 1 - (f - i);
  }

  // how far apples have come into the deal: 0 until the blueberries are gone, 1 once the strawberries are too
  get appleShare() {
    return this.#pace.apples ? clamp(this.floor - 1, 0, 1) : 0;
  }

  // how often apples are dealt now, against the hand's weights (see above); fruit t's own weight is the hand's
  get apples() {
    return this.#pace.apples * this.appleShare;
  }

  // a new game: back to the bottom
  newGame() {
    this.points = 0;
  }

  // a fruit was dropped
  dropped() {
    if (this.#pace.by === 'drops') this.points++;
  }

  // two fruit merged into fruit t (MAX + 1: a Mega splash)
  merged(t) {
    if (this.#pace.by === 'merges') this.points++;
    else if (this.#pace.by === 'fruit') this.points += bigFruit(t);
  }

  // for Undo (see undo.js): what a drop can change
  snapshot() {
    return { points: this.points };
  }
  restore(m) {
    this.points = m?.points ?? 0;
  }
}
