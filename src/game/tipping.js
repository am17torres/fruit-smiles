// Ovals tip into gaps thin end first. A long fruit (a strawberry, lime, kiwi, dragon fruit or pumpkin: one whose body
// is at least a tenth longer one way than the other) that has come to rest lying across a gap it would fit through end
// first turns that end down and slides in, instead of staying across the top of it.
// How it knows: once a frame, each oval at rest and full grown is tried out turned end down, where it lies and then a
// little to either side, and each time a third of its size lower too. If both poses are clear of the walls, the floor
// and every other fruit, there's a gap under it that its end fits, deep enough to be worth turning for. It is then
// turned towards end down for a moment, and moved over to the gap if it found it to one side, and the physics does the
// rest: it slides in, or the fruit about it stop it. An oval that found no gap is tried again a moment later; one that
// tipped, only once it has moved.
// To either side: an oval resting off the middle of a gap, or tilted part way into it, often fits end down only once it
// moves over. Tried only where it lay, it stayed there, turned part way (players wanted ovals to turn far enough to
// fall in skinny).
// Not while it grows: a fruit just made by a merge would be tried at its small size, fit, turn, then grow and be pushed
// back up, standing on end where it was (players saw kiwis and limes twist in place).

import { clamp } from '../core/math.js';
import { extent, overlap } from '../physics/parts.js';
import { JH, JW } from '../physics/units.js';

const LONG = 1.1, // an oval: its body this much longer one way than the other
  TILTED = 0.35, // more than this (radians) from end down, it's lying across
  SLOW = 40, // at rest: moving slower than this (units/s), and turning slower than SPIN (radians/s)
  SPIN = 1.5,
  MOVED = 0.15, // after tipping, tried again once it has moved this share of its size
  AGAIN = 0.5, // with no gap found, tried again after this long (s)
  DOWN = 0.35, // the second pose: this share of its size lower (a shallower dip isn't worth turning for)
  SIDE = [0, -0.1, 0.1, -0.2, 0.2], // tried where it lies, then this share of its size to either side, nearest first
  CLEAR = 1.5, // a pose overlapping anything by less than this (units) is clear
  TURN = 9, // it turns towards end down at this many radians a second for each radian to go, up to MAXW, for FOR s
  MAXW = 7,
  FOR = 0.6,
  SLIDE = 60; // moving over to a gap to one side as it turns: TURN units a second for each unit to go, up to this many

// The ways of tipping tried out on Claude's experiments page (docs/experiments.md); the game plays `side`.
//   before   tried only where it lies, and turned there (the rules before ovals looked to either side)
//   side     tried a little to either side too, and moved over to the gap as it turns
//   squeeze  as side, and a gap it would push its neighbours aside to fit, by up to 8% of its size, counts too
export const TIPPING = {
  before: { side: [0], squeeze: 0 },
  side: { side: SIDE, squeeze: 0 },
  squeeze: { side: SIDE, squeeze: 0.08 },
};

export class Tipper {
  #shapes;
  #rules;

  // shapes: each fruit's shape (physics/shapes.js); rules: one of TIPPING
  constructor(shapes, rules = TIPPING.side) {
    this.#shapes = shapes;
    this.#rules = rules;
  }

  // once a frame, after the physics: each full-grown oval at rest across a gap it fits starts to tip
  check(bodies, time) {
    for (const b of bodies) {
      if (b.tip || b.ghost || b.dead || b.doom || b.t < 0 || !b.touch || b.r < b.R) continue;
      if (Math.hypot(b.vx, b.vy) > SLOW || Math.abs(b.w) > SPIN) continue;
      const was = b.tipAt;
      if (was && (was.tipped ? Math.hypot(b.x - was.x, b.y - was.y) < b.r * MOVED : time < was.time + AGAIN)) continue;
      const d = this.toEnd(b);
      if (Math.abs(d) < TILTED) continue;
      const k = this.#rules.side.find(
          k => this.#clear(b, bodies, d, k * b.r, 0) && this.#clear(b, bodies, d, k * b.r, b.r * DOWN),
        ),
        tipped = k !== undefined;
      b.tipAt = { x: b.x, y: b.y, time, tipped };
      if (tipped) b.tip = { to: b.a + d, x: k ? b.x + k * b.r : null, until: time + FOR };
    }
  }

  // before each physics step: an oval tipping turns towards end down, and moves over to the gap if it's to one side,
  // until it's end down or its moment is up
  steer(bodies, time) {
    for (const b of bodies) {
      if (!b.tip) continue;
      const left = b.tip.to - b.a;
      if (Math.abs(left) < 0.05 || time > b.tip.until || b.ghost) b.tip = null;
      else {
        b.w = clamp(left * TURN, -MAXW, MAXW);
        if (b.tip.x !== null) b.vx = clamp((b.tip.x - b.x) * TURN, -SLIDE, SLIDE);
      }
    }
  }

  // the angle (radians, the nearer way round) that turns body b end down, its long side up and down; 0 if it's no oval
  toEnd(b) {
    const B = this.#shapes.of(b.t).box,
      w = B[2] - B[0],
      h = B[3] - B[1];
    if (Math.max(w, h) < LONG * Math.min(w, h)) return 0;
    let d = (Math.PI / 2 - b.a - (w > h ? 0 : Math.PI / 2)) % Math.PI;
    if (d > Math.PI / 2) d -= Math.PI;
    if (d <= -Math.PI / 2) d += Math.PI;
    return d;
  }

  // whether body b, turned by d and moved over by dx and down by dy, would be clear of the walls, the floor and the
  // other bodies
  #clear(b, bodies, d, dx, dy) {
    const H = this.#shapes.of(b.t),
      { x, y, a } = b,
      clear = Math.max(CLEAR, this.#rules.squeeze * b.r);
    b.a = a + d;
    b.x = x + dx;
    b.y = y + dy;
    b.fit(H);
    let ok = b.P.every(p => {
      const hw = extent(p, 1, 0);
      return p.x - hw > -clear && p.x + hw < JW + clear && p.y + extent(p, 0, 1) < JH + clear;
    });
    for (const o of bodies) {
      if (!ok) break;
      if (o === b || o.dead || o.ghost || Math.hypot(o.x - b.x, o.y - b.y) >= o.e + b.e) continue;
      o.place();
      ok = b.P.every(p => o.P.every(q => !(overlap(p, q)?.[2] > clear)));
    }
    b.a = a;
    b.x = x;
    b.y = y;
    b.fit(H);
    return ok;
  }
}
