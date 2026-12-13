// The Magnet power-up: you tap a fruit, and the nearest one like it floats over the pile onto it and the two squish
// (see hop.js). For a few seconds, every other fruit is pulled towards the nearest one like it.
// (It used to be the pull alone. In a pile the pull rarely brings two fruit together, as others sit between them: in
// simulated play it merged two coconuts twice in 403 uses, and nothing bigger.)
// It's gentle: the twin floats rather than flies, and while the Magnet works the jar moves as if through syrup, so the
// fruit drift together and settle softly into the gap the twin leaves, instead of dropping and knocking about. In
// simulated mid-game jars that halves the loud knocks and the speed of the fastest fruit, for about as many merges.

import { Hop } from './hop.js';

const FOR = 4, // seconds it pulls
  PULL = 2000, // how hard (units/s², gravity is 1500)
  SYRUP = 10, // while it works, the jar's fruit lose this much of their speed a second (by e^-SYRUP·t): they drift
  // at no more than PULL / SYRUP, and fall at no more than gravity / SYRUP
  FLOAT = { speed: 400, min: 0.5, max: 0.9, arc: 14, arcK: 0.08, spin: 1.2 }; // the twin's float (see Hop)

export class Magnet {
  until = 0; // it pulls until this game time
  from = 0; // the game time it was used: a fruit dropped since falls as usual
  hop = null; // the twin of the fruit tapped, floating onto it (hop.js)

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
    this.from = time;
    this.until = time + FOR;
  }

  // fruit m floats onto its twin b, in game
  hopOnto(game, b, m) {
    this.hop = new Hop(game, b, m, FLOAT);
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
  // the pull); a Rainbow isn't pulled, and nor are the twins of a hop, which are on their way to each other. Then the
  // syrup: the fruit that were in the jar when it was used, and those made from them, slow down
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
        a.vx += ((a.mag.x - a.x) / d) * PULL * h;
        a.vy += ((a.mag.y - a.y) / d) * PULL * h;
      }
    }
    const k = Math.exp(-SYRUP * h);
    for (const b of bodies) {
      if (b.ghost || (b.born > this.from && b.ripe === undefined)) continue; // dropped since: it falls as usual
      b.vx *= k;
      b.vy *= k;
      b.w *= k;
    }
  }
}
