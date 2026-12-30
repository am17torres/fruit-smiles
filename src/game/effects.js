// What the jar shows besides the fruit: particles (juice, confetti, rings), the words that float up from a merge or
// take turns in the middle of the jar, and the jar's shake. All in jar units and game time, moved on by update(dt).
// They are part of the game's state, not only its looks: they draw random numbers, in the game's order.

import { rnd } from '../core/math.js';
import { JH, JW } from '../physics/units.js';

// confetti colours
export const CONF = ['#ff4d6d', '#ffd93b', '#4fd067', '#4cc9f0', '#a77bff', '#ff9a3c'];

// Each particle: x, y, vx, vy, r (size), c (colour), life (seconds left) and max (its whole life). A ring (ring: 1)
// stays put and grows from r to R; any other falls.
export class Particles {
  list = [];

  // n drops of juice of colour col flying out of (x,y); big: a Mega splash's, faster and bigger
  burst(x, y, col, n, big) {
    for (let i = 0; i < n; i++) {
      const a = rnd(0, 7),
        s = rnd(80, big ? 700 : 340);
      this.list.push({
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s - 120,
        r: rnd(2, big ? 9 : 5),
        c: Math.random() < 0.3 ? '#fff' : col,
        life: rnd(0.5, 1),
        max: 1,
      });
    }
  }

  // a ring of colour c growing out of (x,y), from 0.6 r to 1.5 r
  ring(x, y, r, c) {
    this.list.push({
      ring: 1,
      x,
      y,
      r: r * 0.6,
      R: r * 1.5,
      c,
      life: 0.35,
      max: 0.35,
    });
  }

  // n pieces of confetti thrown up from y, across spread either side of x
  confetti(x, y, n, spread) {
    for (let i = 0; i < n; i++)
      this.list.push({
        x: x + rnd(-spread, spread),
        y,
        vx: rnd(-160, 160),
        vy: rnd(-420, -120),
        r: rnd(2.5, 5.5),
        c: CONF[i % CONF.length],
        life: rnd(0.7, 1.3),
        max: 1.3,
      });
  }

  // particles made elsewhere (each as above)
  add(...ps) {
    this.list.push(...ps);
  }

  clear() {
    this.list = [];
  }

  update(dt) {
    for (const p of this.list) {
      p.life -= dt;
      if (!p.ring) {
        p.vy += 900 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.98;
      }
    }
    this.list = this.list.filter(p => p.life > 0);
  }
}

// Words in the jar. Each text: x, y, txt, size, col (colour), life and max (seconds), center (in the middle of the
// jar, bigger and slower), wait (seconds before it shows) and stage (an announcement).
// Big announcements take turns in the middle of the jar, so they never land on top of one another: each waits for the
// one before it to have its moment. A text in the middle clears any other there that it would overlap.
export class Announcer {
  texts = [];
  stageFree = 0; // when the middle of the jar is next free
  #clock;

  constructor(clock) {
    this.#clock = clock;
  }

  // an announcement. hold: how long it shows; after: the least it waits (to let something else show first); now: it
  // can't wait (a Mega splash), so it takes the stage at once and everything still waiting moves back behind it
  announce(txt, size, col, { hold = 1.3, after = 0, now = false } = {}) {
    const time = this.#clock.time;
    if (now) {
      const d = hold * 0.8;
      for (const t of this.texts) if (t.wait > 0) t.wait += d;
      this.stageFree = Math.max(this.stageFree, time) + d;
    }
    const w = now ? 0 : Math.max(after, this.stageFree - time);
    if (!now) this.stageFree = time + w + hold * 0.8;
    this.texts.push({
      x: JW / 2,
      y: JH * 0.5,
      txt,
      size,
      col,
      life: hold,
      max: hold,
      center: true,
      wait: w,
      stage: 1,
    });
    if (!w) this.#onStage(this.texts[this.texts.length - 1]);
  }

  // words at (x,y) right away: a score floating up, or (center) a message in the middle; returns the text
  say(x, y, txt, size, col, center) {
    if (center) this.texts = this.texts.filter(t => !t.center || t.wait > 0 || Math.abs(t.y - y) > 45);
    const t = {
      x,
      y,
      txt,
      size,
      col,
      life: center ? 1.3 : 0.9,
      max: center ? 1.3 : 0.9,
      center,
    };
    this.texts.push(t);
    return t;
  }

  clear() {
    this.texts = [];
    this.stageFree = 0;
  }

  update(dt) {
    const woke = [];
    for (const t of this.texts) {
      if (t.wait > 0) {
        t.wait -= dt;
        if (t.wait <= 0) {
          t.wait = 0;
          woke.push(t);
        }
        continue;
      }
      t.life -= dt;
      t.y -= (t.center ? 20 : 50) * dt;
    }
    woke.forEach(t => this.#onStage(t));
    this.texts = this.texts.filter(t => t.life > 0);
  }

  // text t takes the middle of the jar: whatever showing there it would overlap goes
  #onStage(t) {
    this.texts = this.texts.filter(o => o === t || !o.center || o.wait > 0 || Math.abs(o.y - t.y) > 45);
  }
}

// how far the jar shakes, in jar units: set by a jolt, dying away over a few ticks; (x, y): where it's shaken to now
export class Shake {
  amp = 0;
  x = 0;
  y = 0;

  // shakes at least this hard
  atLeast(a) {
    this.amp = Math.max(this.amp, a);
  }

  update() {
    this.amp *= 0.86;
    if (this.amp < 0.3) this.amp = 0;
    this.x = this.amp && rnd(-this.amp, this.amp);
    this.y = this.amp && rnd(-this.amp, this.amp);
  }
}
