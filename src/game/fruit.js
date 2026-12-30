// A fruit in the jar: a physics body with what the game keeps about it. t is its tier (its place in content/fruits.js;
// -1 for a Rainbow, which matches anything). Fields the game sets only now and then (doom, mag, the Blender's) start
// out undefined, as falsy as before they were declared, but every fruit has the same fields from the start.

import { Body } from '../physics/body.js';

export class Fruit extends Body {
  t; // tier
  born; // game time it appeared
  mood = 'happy'; // its face: happy, worry...
  moodT; // until when its mood holds
  blink; // when it next blinks
  hit = 0; // until when it looks knocked
  sqT = -9; // when its last squash began
  sqK = 0; // how hard
  sqA = 0; // which way
  doom; // when a Mega splash's shockwave bursts it
  mag; // the fruit a Magnet pulls it towards
  tip; // an oval turning end down into a gap: { to (the angle), x (the gap's, if to one side), until } (see tipping.js)
  tipAt; // when and where it was last tried for a gap, and whether it tipped: { x, y, time, tipped }
  ripe; // made by a merge: the game time it can merge from (see RIPEN in game.js)
  // where it was a tick ago, how it was turned and its size: it's drawn between there and here (see jar-renderer.js)
  xWas;
  yWas;
  aWas;
  rWas;
  // the Blender's whirl: its place in the jar, angle, lift and radius in the spin, height, size before, depth, dizzy face
  order;
  pa;
  lift;
  pr;
  py;
  r0;
  depth;
  dizzy;

  constructor({ id, t, x, y, vx, vy, R, r, a, born, blink }) {
    super();
    this.id = id;
    this.t = t;
    this.x = x;
    this.y = y;
    this.vx = vx;
    this.vy = vy;
    this.R = R;
    this.r = r;
    this.a = a;
    this.born = born;
    this.moodT = born + 0.7;
    this.blink = blink;
    this.remember();
  }

  // a tick begins: where it is now is where it was
  remember() {
    this.xWas = this.x;
    this.yWas = this.y;
    this.aWas = this.a;
    this.rWas = this.r;
  }

  // a fruit as it was when copied ({...fruit}, for Undo), with some fields changed
  static restore(copy, changes) {
    return Object.assign(Object.create(Fruit.prototype), copy, changes);
  }
}
