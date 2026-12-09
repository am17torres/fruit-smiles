// A fruit hopping onto another of its kind: it leaves the pile along an arc, passing through every fruit in its way (a
// ghost: it collides with nothing), lands on the other, and the two squish. The Fruit Party hops its pairs one after
// another; the Magnet hops the twin of the fruit you tap.

import { clamp, rnd } from '../../core/math.js';
import { CONF } from '../effects.js';

// how a hop goes: it takes its distance over speed seconds (units/s), but at least min and at most max; it rises arc
// units, plus arcK of its distance, at the top; and spins at spin radians a second
const QUICK = { speed: 900, min: 0.2, max: 0.42, arc: 28, arcK: 0.22, spin: 8 }; // a Fruit Party's: a lively hop

export class Hop {
  static QUICK = QUICK;
  t = 0; // seconds since it took off
  #game;
  #spin;

  // fruit m hops onto fruit an, which stays put; both are in game's jar. style: how it goes (QUICK, or the like)
  constructor(game, an, m, style = QUICK) {
    const d = Math.hypot(an.x - m.x, an.y - m.y);
    this.#game = game;
    this.m = m;
    this.an = an;
    m.ghost = true;
    m.vx = m.vy = m.w = 0;
    m.mood = an.mood = 'happy';
    m.moodT = an.moodT = game.clock.time + 1;
    game.physics.bodies = game.physics.bodies.filter(b => b !== m);
    game.physics.bodies.push(m); // drawn on top while it hops
    this.dur = clamp(d / style.speed, style.min, style.max);
    this.x0 = m.x;
    this.y0 = m.y;
    this.arc = style.arc + d * style.arcK;
    this.spin = m.x < an.x ? 1 : -1;
    this.#spin = style.spin;
  }

  // a frame of dt seconds: 'hopping', 'landed' (the two have squished), or 'gone' (one of them went another way, in a
  // Mega splash's shockwave say: the one hopping drops from where it is)
  update(dt) {
    const game = this.#game,
      { m, an } = this;
    if (an.dead || m.dead) {
      m.ghost = false;
      return 'gone';
    }
    this.t += dt;
    const u = Math.min(1, this.t / this.dur),
      e = u * u * (3 - 2 * u);
    m.x = this.x0 + (an.x - this.x0) * e;
    m.y = this.y0 + (an.y - this.y0) * e - this.arc * Math.sin(Math.PI * u);
    m.a += dt * this.#spin * this.spin;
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
    if (u < 1) return 'hopping';
    m.ghost = false;
    m.x = an.x;
    m.y = an.y;
    game.merge(an, m);
    return 'landed';
  }
}
