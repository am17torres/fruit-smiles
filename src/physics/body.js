// A rigid body that can slide, roll and tip over: its middle (x, y) and velocity (vx, vy), its angle a (c and s are
// its cosine and sine) and spin w, and its size r, which grows towards R. fit() makes its parts from a shape (see
// shapes.js): an oval is one exact ellipse and the body is its own one part; any other shape is a few overlapping
// circles (P, each with its offset ox, oy from the middle) that follow the middle and the angle, so a fruit can rest
// on more than one of them, and a small fruit can settle into the dip between two.

import { extent, partContains } from './parts.js';

export class Body {
  id; // unique in its world, for the contact cache's keys
  x = 0;
  y = 0;
  vx = 0;
  vy = 0;
  w = 0; // spin, radians a second
  a = 0; // angle
  r = 0; // size now (a fruit grows into its size when it's born)
  R = 0; // size it grows to
  // set by fit(): the angle's cosine and sine, whether it has more than one part, its parts, its inverse mass and
  // inverse moment of inertia, and how far its furthest part reaches (for the quick test of what might touch)
  c;
  s;
  multi;
  P;
  im;
  ii;
  e;
  // as its own one part (an oval): its half-axes, whether it's a circle, its part number
  hx;
  hy;
  round;
  i;
  touch; // touching something this step (rolling resistance applies)
  ghost; // not simulated: moved by hand, it collides with nothing (a fruit hopping in a Fruit Party)
  dead; // gone: taken out of the world at the end of the step

  // makes the body's parts, mass and reach from shape H at its current size and angle
  fit(H) {
    this.c = Math.cos(this.a);
    this.s = Math.sin(this.a);
    const Q = H.parts,
      r = this.r;
    if (Q.length === 1 && !Q[0][0] && !Q[0][1]) {
      this.multi = 0;
      this.hx = r * Q[0][2];
      this.hy = r * Q[0][3];
      this.round = Q[0][2] === Q[0][3];
      this.i = 0;
      if (!this.P || this.P[0] !== this) this.P = [this];
    } else {
      this.multi = 1;
      if (!this.P || this.P.o !== this || this.P.length !== Q.length) (this.P = Q.map((q, i) => ({ i }))).o = this;
      this.P.forEach((p, i) => {
        const q = Q[i];
        p.ox = q[0] * r;
        p.oy = q[1] * r;
        p.hx = q[2] * r;
        p.hy = q[3] * r;
        p.round = q[2] === q[3];
      });
      this.place();
    }
    const m = r * r * H.M;
    this.im = 1 / m;
    this.ii = 1 / (m * r * r * H.rho2);
    this.e = r * H.e;
  }

  // moves the parts to follow the middle and the angle; returns them
  place() {
    const P = this.P;
    if (this.multi)
      for (const p of P) {
        p.x = this.x + p.ox * this.c - p.oy * this.s;
        p.y = this.y + p.ox * this.s + p.oy * this.c;
        p.c = this.c;
        p.s = this.s;
      }
    return P;
  }

  // the highest point of its body (the least y)
  top() {
    let m = 1e9;
    for (const p of this.place()) m = Math.min(m, p.y - extent(p, 0, 1));
    return m;
  }

  // whether point (x,y) is on it, with pad to spare
  contains(x, y, pad) {
    return this.place().some(p => partContains(p, x, y, pad));
  }
}
