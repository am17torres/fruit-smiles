// A Fruit Party: every matching pair in the jar hops together and squishes, one after another. The smallest pair goes
// first, so each squish can set up the next (two kiwis make an apple, which pairs with the apple already there...), and
// as they come less than a second apart the combo climbs with every one. It ends when nothing in the jar matches.
// The game starts it (a party with no pairs to squish isn't used up) and ends it when update() says it's over.

import { Hop } from './hop.js';

export class FruitParty {
  // its combo tops out here, so it pays two or three Blenders' worth, not more than the Mega splash that won it
  static MAX = 10;

  n = 0; // pairs squished so far
  pts; // the score when it began (the jar shows what it has added)
  wait = 0.5; // seconds until the next pair hops
  hop = null; // the pair hopping together now (hop.js): m hops along an arc onto an, which stays put
  bump = -9; // game time of the last squish (the running total bounces)
  #game;

  constructor(game) {
    this.#game = game;
    this.pts = game.scores.score;
  }

  // the pair to squish next: of the smallest matching fruit, the two nearest each other; the higher one hops down onto
  // the lower one. Null if nothing matches. A Rainbow, a fruit going in a shockwave or one already hopping don't count.
  static pairIn(bodies) {
    let best = null;
    for (const a of bodies) {
      if (a.t < 0 || a.dead || a.doom || a.ghost) continue;
      for (const b of bodies) {
        if (b === a || b.t !== a.t || b.dead || b.doom || b.ghost) continue;
        const d = (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
        if (!best || a.t < best.t || (a.t === best.t && d < best.d)) best = { a, b, t: a.t, d };
      }
    }
    if (!best) return null;
    return best.a.y >= best.b.y ? [best.a, best.b] : [best.b, best.a];
  }

  // a frame of dt seconds; returns false once there's nothing left to squish
  update(dt) {
    const game = this.#game;
    if (this.hop) {
      const { an } = this.hop,
        was = this.hop.update(dt);
      if (was === 'hopping') return true;
      this.hop = null;
      if (was === 'landed') {
        this.n++;
        this.wait = Math.max(0.08, 0.28 - this.n * 0.012);
        game.particles.confetti(an.x, an.y, 10, an.r * 0.5);
      }
      return true;
    }
    this.wait -= dt;
    if (this.wait > 0) return true;
    const pr = FruitParty.pairIn(game.physics.bodies);
    if (!pr || this.n >= 120) return false;
    const [an, m] = pr;
    this.hop = new Hop(game, an, m);
    game.events.emit('partyHop', this.n);
    return true;
  }
}
