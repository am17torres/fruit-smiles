// A Fruit Party: every matching pair in the jar hops together and squishes, one after another. The smallest pair goes
// first, so each squish can set up the next (two kiwis make an apple, which pairs with the apple already there...), and
// as they come less than a second apart the combo climbs with every one. It ends when nothing in the jar matches.
// The game starts it (a party with no pairs to squish isn't used up) and ends it when update() says it's over.

import { clamp, rnd } from '../../core/math.js';
import { CONF } from '../effects.js';

export class FruitParty {
  // its combo tops out here, so it pays two or three Blenders' worth, not more than the Mega splash that won it
  static MAX = 10;

  n = 0; // pairs squished so far
  pts; // the score when it began (the jar shows what it has added)
  wait = 0.5; // seconds until the next pair hops
  hop = null; // the pair hopping together now: m hops along an arc onto an, which stays put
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
      const H = this.hop,
        m = H.m,
        an = H.an;
      if (an.dead || m.dead) {
        m.ghost = false;
        this.hop = null;
        return true;
      } // one of the pair went in a Mega splash's shockwave
      H.t += dt;
      const u = Math.min(1, H.t / H.dur),
        e = u * u * (3 - 2 * u);
      m.x = H.x0 + (an.x - H.x0) * e;
      m.y = H.y0 + (an.y - H.y0) * e - H.arc * Math.sin(Math.PI * u);
      m.a += dt * 8 * H.spin;
      if (Math.random() < dt * 45)
        game.particles.add({
          x: m.x,
          y: m.y,
          vx: rnd(-40, 40),
          vy: rnd(-80, 10),
          r: rnd(2, 3.5),
          c: CONF[(Math.random() * CONF.length) | 0],
          life: 0.45,
          max: 0.45,
        });
      if (u >= 1) {
        m.ghost = false;
        m.x = an.x;
        m.y = an.y;
        game.merge(an, m);
        this.n++;
        this.hop = null;
        this.wait = Math.max(0.08, 0.28 - this.n * 0.012);
        game.particles.confetti(an.x, an.y, 10, an.r * 0.5);
      }
      return true;
    }
    this.wait -= dt;
    if (this.wait > 0) return true;
    const pr = FruitParty.pairIn(game.physics.bodies);
    if (!pr || this.n >= 120) return false;
    const [an, m] = pr,
      d = Math.hypot(an.x - m.x, an.y - m.y);
    m.ghost = true;
    m.vx = m.vy = m.w = 0;
    m.mood = an.mood = 'happy';
    m.moodT = an.moodT = game.clock.time + 1;
    game.events.emit('partyHop', this.n);
    game.physics.bodies = game.physics.bodies.filter(b => b !== m);
    game.physics.bodies.push(m); // drawn on top while it hops
    this.hop = {
      m,
      an,
      t: 0,
      dur: clamp(d / 900, 0.2, 0.42),
      x0: m.x,
      y0: m.y,
      arc: 28 + d * 0.22,
      spin: m.x < an.x ? 1 : -1,
    };
    return true;
  }
}
