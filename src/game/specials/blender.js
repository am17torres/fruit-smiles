// The Blender: a 3D whirlpool seen from the side. Every fruit in the jar smaller than a pineapple is flung up into a
// wide spinning column, spirals down the funnel and is gone into a smoothie worth what they all were; the smoothie spins
// a moment, then drains away and leaves the jar clean. Pineapples, watermelons and pumpkins ride it out in bubbles above
// the smoothie and drop back in at the end, so a Blender never costs you the big fruit you're building towards a Mega
// splash.
// The game starts it and ends it when update() says the smoothie has drained. Its fields are what the jar draws: the
// smoothie's level (L), the funnel's depth (vd), how far it has spun, its colours, and the kept fruit's bubbles.

import { LIGHT, PINE, T } from '../../content/fruits.js';
import { clamp, rnd, ss } from '../../core/math.js';
import { juice } from '../scores.js';
import { JH, JW } from '../../physics/units.js';

// its timeline, in seconds: the fruit go in until SW; the smoothie spins until HOLD and has drained by DRAIN
export const SW = 3.2,
  HOLD = 3.8,
  DRAIN = 5.4;
// the whirlpool's axis
export const CX = JW / 2;

// the kept fruit's bubbles sit in rows across the top of the jar, up to ROW in each: a fruit in one reaches at most BIG
// from its middle, less when several share the row (PAD: the room for the bubble round it and the gap to the next one)
const ROW = 4,
  BIG = 54,
  PAD = 12;

// where the bubble of the i-th of n kept fruit sits, and how far the fruit in it reaches
function bubble(i, n) {
  const row = Math.floor(i / ROW),
    inRow = Math.min(ROW, n - row * ROW),
    size = Math.min(BIG, JW / Math.min(ROW, n) / 2 - PAD);
  return { kx: (JW * ((i % ROW) + 0.5)) / inRow, ky: size + 20 + row * 2 * (size + PAD), size };
}

export class Blender {
  t = 0; // seconds since it started
  spin = 0; // how far the smoothie has turned
  vd = 0; // the funnel's depth
  L = 0; // the smoothie's level
  pts; // what the fruit in it are worth
  done = false; // the fruit are all in, and the smoothie made
  col; // the smoothie's colour, its light and deep shades
  lite;
  deep;
  cols; // the fruit's light colours, streaked through it
  maxL; // its level at its fullest
  w = 0; // how fast it spins now
  kept; // the fruit kept safe, each in its bubble: the fruit b, where it was (x0, y0, r0, a0), its size and place up there (rk, kx, ky), how far it has floated up (al)
  gurgled; // the drain has gurgled
  #game;

  // whether fruit b is kept safe: a pineapple or bigger
  static keeps(b) {
    return b.t >= PINE;
  }

  // game: the game whose jar it blends (its fruit are the ones to blend); keep: the fruit to keep safe, already taken
  // out of the jar
  constructor(game, keep) {
    this.#game = game;
    const bodies = game.physics.bodies;
    let A = 0,
      rgb = [0, 0, 0],
      pts = 0;
    const cols = [];
    bodies.forEach((b, i) => {
      b.order = i;
    });
    for (const b of bodies) {
      const a = b.r * b.r,
        c = b.t < 0 ? '#ff7ab0' : T[b.t][2];
      A += a;
      [1, 3, 5].forEach((i, j) => (rgb[j] += parseInt(c.slice(i, i + 2), 16) * a));
      pts += juice(b.t);
      if (b.t >= 0 && !cols.includes(LIGHT[b.t])) cols.push(LIGHT[b.t]);
      b.pa = (b.order / bodies.length) * Math.PI * 2 + rnd(-0.3, 0.3);
      b.lift = 0.25 + ((b.order * 0.618) % 1) * 0.7;
      b.pr = clamp(Math.abs(b.x - CX) + 20, 20, CX - b.r);
      b.py = b.y;
      b.r0 = b.r;
      b.depth = 0;
      b.dizzy = true;
    }
    // the smoothie is the colour of its fruit, mixed by how much of each went in (a grey mix: pink)
    const [r_, g_, b_] = rgb.map(x => x / A / 255),
      mx = Math.max(r_, g_, b_),
      mn = Math.min(r_, g_, b_),
      dd = mx - mn;
    let hue = 0;
    if (dd > 0) {
      hue = mx === r_ ? ((g_ - b_) / dd + 6) % 6 : mx === g_ ? (b_ - r_) / dd + 2 : (r_ - g_) / dd + 4;
      hue *= 60;
    }
    if (dd < 0.08) hue = 340;
    this.pts = pts;
    this.col = `hsl(${hue | 0} 92% 60%)`;
    this.lite = `hsl(${hue | 0} 100% 80%)`;
    this.deep = `hsl(${hue | 0} 75% 42%)`;
    this.cols = cols.length ? cols : ['#fff'];
    this.maxL = clamp(((Math.PI * A) / JW) * 1.3, 240, JH * 0.72);
    // (left to right as they lie in the jar, so they don't cross on the way up)
    this.kept = [...keep]
      .sort((a, b) => a.x - b.x)
      .map((b, i) => {
        const { kx, ky, size } = bubble(i, keep.length);
        b.mood = 'happy';
        b.moodT = game.clock.time + 99;
        b.sqT = -9;
        return {
          b,
          x0: b.x,
          y0: b.y,
          r0: b.r,
          a0: b.a,
          rk: Math.min(b.r, size / game.shapes.reach(b.t)),
          kx,
          ky,
          al: 0,
        };
      });
  }

  // a tick of dt seconds; returns false once the smoothie has drained
  update(dt) {
    const game = this.#game;
    this.t += dt;
    const t = this.t,
      e = Math.min(1, t / SW);
    // the kept fruit float up to the top of the jar in their bubbles, shrinking to fit, and bob there
    for (const K of this.kept) {
      const b = K.b,
        u = ss(0, 0.75, t);
      b.remember(); // it's out of the jar, so the game doesn't
      K.al = u;
      b.x = K.x0 + (K.kx - K.x0) * u;
      b.y = K.y0 + (K.ky - K.y0) * u + Math.sin(t * 2.4) * 4 * u;
      b.r = K.r0 + (K.rk - K.r0) * u;
      b.a = K.a0 * (1 - u) + Math.sin(t * 1.7) * 0.12 * u;
    }
    // angular speed: spin-up, full whirl, coast while holding, then the drain spins hardest
    this.w = t < SW ? 0.6 + e ** 1.6 * 15 : t < HOLD ? 9 : 9 + ss(HOLD, DRAIN, t) * 8;
    this.spin += this.w * dt;
    if (t < SW) {
      this.L = this.maxL * ss(0.04, 0.55, e);
      this.vd = Math.min(this.L * 0.6, ss(0.2, 1, e) * 150);
      game.shake.atLeast(1 + e * 5);
      // first the fruit are flung up and out into a wide spinning column, then they spiral down the funnel
      const shrink = 1 - ss(0.62, 1, e),
        bottom = JH - 50,
        lift = e < 0.42;
      for (const b of game.physics.bodies) {
        b.pa += this.w * dt * (1 + 30 / (b.pr + 30));
        const ty = lift ? JH - b.lift * this.maxL * 1.05 : bottom;
        b.py += (ty - b.py) * Math.min(1, dt * (lift ? 3.2 : 0.8 + e * 3));
        const wide = CX - b.r0 * 0.55 - 6,
          fr = lift
            ? wide * (0.75 + b.lift * 0.3)
            : clamp(20 + (JH - b.py) * 0.6, 20, wide) * (1 - ss(0.45, 1, e) * 0.55);
        b.pr += (fr - b.pr) * Math.min(1, dt * (lift ? 3 : 2.2));
        b.depth = Math.sin(b.pa);
        const sc = 1 + b.depth * 0.22;
        b.r = Math.max(0.5, b.r0 * sc * shrink);
        b.a += this.w * dt * 1.6;
        b.x = clamp(CX + Math.cos(b.pa) * b.pr, b.r, JW - b.r);
        b.y = clamp(b.py + b.depth * b.pr * 0.18, -80, JH - b.r);
        if (b.depth > 0 && Math.random() < dt * 14) {
          const v = this.w * b.pr * 0.5;
          game.particles.add({
            x: b.x,
            y: b.y,
            vx: -Math.sin(b.pa) * v + rnd(-40, 40),
            vy: rnd(-320, -120),
            r: rnd(2, 6) * (b.r0 / 40 + 0.5),
            c: b.t < 0 ? '#fff' : T[b.t][2],
            life: rnd(0.35, 0.7),
            max: 0.7,
          });
        }
      }
    } else if (!this.done) {
      // all in: the smoothie, and its points
      this.done = true;
      game.physics.bodies = [];
      game.scores.score += this.pts;
      game.checkPowers();
      game.events.emit('changed');
      game.events.emit('cheer');
      // below the bubbles, if there are any
      const low = Math.max(0, ...this.kept.map(K => K.ky + K.rk * game.shapes.reach(K.b.t) + 40));
      game.announcer.say(
        JW / 2,
        Math.max(JH - this.maxL - 50, low),
        'Smoothie! +' + this.pts.toLocaleString(),
        34,
        '#fff',
        true,
      );
      for (let k = 0; k < 34; k++)
        game.particles.add({
          x: CX + rnd(-60, 60),
          y: JH - this.maxL + this.vd * 0.6,
          vx: rnd(-160, 160),
          vy: rnd(-480, -180),
          r: rnd(3, 8),
          c: k % 3 ? this.lite : '#fff',
          life: rnd(0.6, 1.1),
          max: 1.1,
        });
    } else if (t < HOLD) {
      this.vd = Math.min(this.L * 0.7, 120 + Math.sin(t * 9) * 10);
      game.shake.atLeast(2);
    } else if (t < DRAIN) {
      const k = (t - HOLD) / (DRAIN - HOLD);
      if (!this.gurgled) {
        this.gurgled = 1;
        game.events.emit('gurgle');
      }
      this.L = this.maxL * (1 - ss(0, 1, k));
      this.vd = Math.min(this.L * 0.85, 120 + k * 80);
    } else return false;
    return true;
  }
}
