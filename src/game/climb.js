// The climb: as a game goes on, the smallest fruit you're dealt moves up the fruit ladder. Blueberries come less and
// less often, until they stop; then strawberries go the same way, and there it stops (limes stay). What moves it is the
// big fruit you make: an orange counts 1, and each size up twice as much (a dragon fruit 2, a coconut 4, a pineapple 8,
// a watermelon 16, a pumpkin 32, a Mega splash 64). It stands still until you make big fruit, and goes faster the bigger
// they are: building big makes the deal easier. (Players chose this on the experiments page, over a climb by drops or
// by merges, and over apples coming late in a game.)
//
// The floor is how far it has got, in tiers: 0 deals every small fruit as usual; 1.4 deals no blueberries, and
// strawberries at 60% of their usual chance; 2 deals limes and up.

import { ORANGE } from '../content/fruits.js';

// What each step up costs, in big fruit made (one number a step, each step one fruit gone from the deal; as many steps
// as numbers, so [25, 150] stops at lime). With the bot of tools/climb-sim.mjs, whose games last about 270 drops,
// blueberries go about 160 drops into a game, once some big fruit have been made. Run it to see what other costs do.
export const COST = [25, 150];

// what a merge that made fruit t is worth to the climb (t: MAX + 1 for a Mega splash)
export const bigFruit = t => (t >= ORANGE ? 2 ** (t - ORANGE) : 0);

export class Climb {
  points = 0; // the big fruit made this game, by bigFruit
  #cost;

  // cost: what each step costs (COST; the tests and the simulator try others)
  constructor(cost = COST) {
    this.#cost = cost;
  }

  // the floor no climb goes past (the number of steps)
  get top() {
    return this.#cost.length;
  }

  // the smallest fruit dealt, in tiers, with how far the next one is on its way out (see above)
  get floor() {
    let p = this.points;
    const cost = this.#cost;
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

  // a new game: back to the bottom
  newGame() {
    this.points = 0;
  }

  // two fruit merged into fruit t (MAX + 1: a Mega splash)
  merged(t) {
    this.points += bigFruit(t);
  }

  // for Undo (see undo.js): what a drop can change
  snapshot() {
    return { points: this.points };
  }
  restore(m) {
    this.points = m?.points ?? 0;
  }
}
