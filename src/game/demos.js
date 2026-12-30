// The demo jars, for showing a special off: a jar packed nearly to the top with no two matching fruit touching (so
// nothing merges) and a Blender or a Fruit Party to try, or a jar set up for a Mega splash. Each is built by running
// the physics on its own until the pile settles, then made still. Play proper starts when the demo's special ends.

import { BLUE, COCO, LIME, PLUM, PUMP, STRAW, T, WM } from '../content/fruits.js';
import { rnd } from '../core/math.js';
import { JH, JW } from '../physics/units.js';

const closeTo = (a, b, pad) => Math.hypot(a.x - b.x, a.y - b.y) < a.e + b.e + pad;

export class Demos {
  #game;

  constructor(game) {
    this.#game = game;
  }

  // Blender demo: the packed jar, and a Blender
  blender() {
    const g = this.#game;
    this.#pile();
    g.rewards.pw.blend = 0;
    g.unlockBlender('Blender demo: tap the Blender!');
    g.events.emit('changed');
  }

  // Fruit Party demo: the same packed jar, full of fruit that would match if only they could meet, and a Fruit Party
  party() {
    const g = this.#game;
    this.#pile();
    g.rewards.pw.party = 0;
    g.unlockParty('Party demo: tap Fruit Party!');
    g.events.emit('changed');
  }

  // Mega Splash demo: a pumpkin with a watermelon resting on it, small fruit tucked down the sides, and a watermelon in
  // your hand. Drop it on the other one: they make a second pumpkin, which lands on the first, two pumpkins burst in a
  // MEGA SPLASH, and its shockwave bursts the small fruit
  mega() {
    const g = this.#game,
      { shapes, hand } = g;
    this.#begin();
    const hb = t => T[t][1] * shapes.below(t),
      ht = t => T[t][1] * shapes.above(t);
    g.spawn(PUMP, JW / 2, JH - hb(PUMP), 0, 0, 0, 0);
    this.#settle(1);
    for (let k = 0; k < 8; k++) {
      const t = [LIME, STRAW, BLUE, STRAW][k >> 1],
        hx = T[t][1] * shapes.halfWidth(t),
        side = k % 2;
      g.spawn(t, side ? JW - hx - 1 : hx + 1, JH * 0.3, 0, 0, 0, 0);
      this.#settle(0.4);
    }
    g.spawn(WM, JW / 2, JH - hb(PUMP) - ht(PUMP) - hb(WM) - 2, 0, 0, 0, 0);
    this.#settle(1.5);
    this.#unmatch(6, 0.5, BLUE, PLUM);
    g.noMerge = false;
    this.#still();
    hand.held = WM;
    hand.next = hand.deal();
    hand.wildFrom = null;
    g.scores.biggest = PUMP;
    g.events.emit('handChanged');
    const t = g.announcer.say(JW / 2, JH * 0.1, 'Drop the watermelon!', 26, '#fff', true);
    t.life = t.max = 3;
    g.events.emit('changed');
  }

  // an empty jar, for a demo to build in (with merging off until it's built)
  #begin() {
    const g = this.#game;
    g.physics.bodies = [];
    g.particles.clear();
    g.announcer.clear();
    g.shock = null;
    g.undoHistory.forget();
    g.danger.clear();
    g.demo = true;
    g.noMerge = true;
  }

  // a jar packed nearly to the top with random fruit, no two matching ones touching
  #pile() {
    const g = this.#game,
      { shapes, physics } = g;
    this.#begin();
    const top = () => Math.min(JH, ...physics.bodies.map(b => b.top()));
    for (let round = 0; round < 5; round++) {
      for (let k = 0; k < 40 && top() > 62; k++) {
        const t = STRAW + Math.floor(Math.random() * (top() < 200 ? 5 : COCO)),
          r = T[t][1],
          hx = r * shapes.halfWidth(t);
        g.spawn(t, rnd(hx, JW - hx), -r * shapes.below(t) - 10, 0, 0, 0, rnd(-0.3, 0.3));
        this.#settle(0.6);
      }
      physics.bodies = physics.bodies.filter(b => b.top() > 8);
      this.#unmatch(4, 0.5);
      if (top() < 90) break;
    }
    this.#settle(1);
    // the last fixes can swap a fruit for a bigger one: keep the pile under the line, with no matching pair touching
    for (let k = 0; k < 6; k++) {
      this.#unmatch(6, 0.4);
      if (top() >= 20) break;
      physics.bodies = physics.bodies.filter(b => b.top() >= 20);
      this.#settle(0.5);
    }
    g.noMerge = false;
    this.#still();
    g.scores.biggest = COCO;
  }

  // runs the physics on its own for sec seconds
  #settle(sec) {
    const physics = this.#game.physics;
    for (let i = 0; i < sec * 240; i++) physics.step(1 / 240);
  }

  // makes sure no two matching fruit (between tiers lo and hi) are within pad of each other, or they'd merge the moment
  // play starts, by turning one of each such pair into a fruit none of its neighbours is; settles sec after each pass
  #unmatch(pad, sec, lo = STRAW, hi = COCO) {
    const g = this.#game,
      bodies = () => g.physics.bodies;
    for (let pass = 0; pass < 8; pass++) {
      let fixed = 0;
      for (const a of bodies())
        for (const b of bodies()) {
          if (a === b || a.t !== b.t || a.t > hi || !closeTo(a, b, pad)) continue;
          const near = bodies()
            .filter(o => o !== b && closeTo(o, b, 12))
            .map(o => o.t);
          const alt = [b.t - 1, b.t + 1, b.t - 2, b.t + 2, b.t - 3, b.t + 3].find(
            x => x >= lo && x <= hi && !near.includes(x),
          );
          if (alt != null) {
            g.setTier(b, alt);
            b.r = b.R;
            g.fit(b);
            fixed++;
          }
        }
      this.#settle(sec);
      if (!fixed) break;
    }
  }

  // every fruit at rest and calm, as if it had been there a while
  #still() {
    const g = this.#game;
    for (const b of g.physics.bodies) {
      b.vx = b.vy = b.w = 0;
      b.born = g.clock.time - 5;
      b.remember();
      b.moodT = 0;
      b.hit = 0;
      b.sqT = -9;
    }
  }
}
