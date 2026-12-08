// The Magnet power-up: you tap a fruit, and the nearest one like it hops over the pile onto it and the two squish (see
// hop.js). Then, for a few seconds, every other fruit is pulled towards the nearest one like it.
// (It used to be the pull alone. In a pile the pull rarely brings two fruit together, as others sit between them: in
// simulated play it merged two coconuts twice in 403 uses, and nothing bigger.)

import { Hop } from './hop.js';

export class Magnet {
  until = 0; // it pulls until this game time
  hop = null; // the twin of the fruit tapped, hopping onto it (hop.js)

  // the fruit nearest b that's like it, if there is one (a Rainbow has none)
  static twinOf(b, bodies) {
    if (b.t < 0) return null;
    let best = null,
      bd = Infinity;
    for (const o of bodies) {
      if (o === b || o.t !== b.t || o.dead || o.doom || o.ghost) continue;
      const d = (o.x - b.x) ** 2 + (o.y - b.y) ** 2;
      if (d < bd) {
        bd = d;
        best = o;
      }
    }
    return best;
  }

  active(time) {
    return time < this.until;
  }

  // the pull starts, at game time `time`
  start(time) {
    this.until = time + 3;
  }

  // fruit m hops onto its twin b, in game
  hopOnto(game, b, m) {
    this.hop = new Hop(game, b, m);
  }

  stop() {
    if (this.hop) this.hop.m.ghost = false;
    this.hop = null;
    this.until = 0;
  }

  // a frame of dt seconds: the twin hops on
  update(dt) {
    if (this.hop && this.hop.update(dt) !== 'hopping') this.hop = null;
  }

  // a physics step of h seconds: each fruit is pulled towards its nearest match, which it keeps as `mag` (the jar draws
  // the pull); a Rainbow isn't pulled, and nor are the twins of a hop, which are on their way to each other
  pull(bodies, h) {
    const an = this.hop?.an;
    for (const a of bodies) {
      a.mag = null;
      if (a.t < 0 || a.ghost || a === an) continue;
      let bd = 1e9;
      for (const b of bodies) {
        if (b === a || b.t !== a.t || b.ghost || b === an) continue;
        const d = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
        if (d < bd) {
          bd = d;
          a.mag = b;
        }
      }
      if (a.mag) {
        const d = Math.sqrt(bd) || 1;
        a.vx += ((a.mag.x - a.x) / d) * 2000 * h;
        a.vy += ((a.mag.y - a.y) / d) * 2000 * h;
      }
    }
  }
}
