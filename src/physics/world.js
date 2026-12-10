// The jar as a physics world: rigid bodies under gravity, in a box open at the top (walls at x = 0 and x = width, the
// floor at y = height), touching one another. It knows nothing of the game: a listener takes part instead.
//   beforeStep(h)        before each step of h seconds, to add forces (the Magnet's pull)
//   near(a, b)           how close a and b must come for touched(a, b) to be asked: 0 for touching, more to ask about
//                        two bodies that are nearly touching (optional)
//   touched(a, b)        the first time a step finds a and b touching (or as near as near() says); returns true when it
//                        took the pair out of the step (merged them), and the solver then leaves them be
//   impact(a, b, vn, nx, ny)  two bodies knocked together, closing at vn (< 0) along the normal (nx, ny) from a to b
//   landed(b, vn)        a body hit the floor, closing at vn (< 0)
// Contacts are gathered once per step, pushed apart, then their impulses are solved together over a few passes
// (accumulated and clamped), so a fruit wedged between others rests still instead of being spun by friction. Each
// contact also starts from the impulse it needed the step before (warm start), so tall stacks converge and hold still.
// Body-on-body overlap is pushed out gently (40% a step): a hard shove there makes a squeezed small fruit creep
// through its neighbours, and with two-lobed fruit about it would then drop into a dip.

import { clamp } from '../core/math.js';
import { extent, overlap, supportPoint } from './parts.js';
import { G, JH, JW } from './units.js';

// the jar's walls and floor, as a body that never moves
const WALL = { im: 0, ii: 0, x: 0, y: 0, vx: 0, vy: 0, w: 0 };

// a knock between two bodies closing faster than this is reported (impact); on the floor, faster than LANDING
const KNOCK = -170,
  LANDING = -200;

export class PhysicsWorld {
  bodies = []; // in the order they were added; a body marked dead leaves at the end of the step
  roll = 0.98; // rolling resistance: bodies in contact stop rocking and rolling instead of see-sawing forever
  #contacts = [];
  #warm = new Map(); // each contact's impulses from the step before, by its key
  #shapeOf;
  #listener;
  #width;
  #height;
  #gravity;

  // shapeOf(body): the shape a body has now (see shapes.js); listener: as above
  constructor({ shapeOf, listener, width = JW, height = JH, gravity = G }) {
    this.#shapeOf = shapeOf;
    this.#listener = listener;
    this.#width = width;
    this.#height = height;
    this.#gravity = gravity;
  }

  // a body is added (it must be fitted to its shape first)
  add(b) {
    this.bodies.push(b);
  }

  // moves the world on by h seconds
  step(h) {
    this.#listener.beforeStep(h);
    // gravity first, then contacts settle the velocities, then everything moves: resting bodies never sink, so
    // nothing needs shoving back out
    for (const b of this.bodies) {
      if (b.ghost) {
        b.fit(this.#shapeOf(b));
        continue;
      }
      b.vy += this.#gravity * h;
      b.vx *= 0.9995;
      b.vy *= 0.9995;
      b.w = clamp(b.w * (b.touch ? this.roll : 0.999), -20, 20);
      b.touch = 0;
      b.r += (b.R - b.r) * Math.min(1, h * 14);
      b.fit(this.#shapeOf(b));
    }
    const n = this.bodies.length,
      L = this.#listener;
    this.#contacts = [];
    for (let i = 0; i < n; i++) {
      const a = this.bodies[i];
      if (a.dead || a.ghost) continue;
      for (let j = i + 1; j < n; j++) {
        const b = this.bodies[j];
        if (b.dead || b.ghost) continue;
        const pad = L.near ? L.near(a, b) : 0,
          dx = b.x - a.x,
          dy = b.y - a.y,
          rs = a.e + b.e + pad;
        if (dx * dx + dy * dy >= rs * rs) continue;
        if (this.#touchPair(a, b, pad)) break;
      }
    }
    // walls and floor, part by part (a body can rest on more than one of its parts)
    for (const b of this.bodies) {
      if (b.dead || b.ghost) continue;
      for (const p of b.P) {
        b.place();
        const k = -1 - (b.id * 8 + p.i) * 3,
          hw = extent(p, 1, 0);
        if (p.x - hw < 0) {
          const q = supportPoint(p, -1, 0);
          this.#addContact(b, WALL, -1, 0, hw - p.x, p.x + q[0], p.y + q[1], 0.12, 0.35, 1, k);
        }
        if (p.x + hw > this.#width) {
          const q = supportPoint(p, 1, 0);
          this.#addContact(b, WALL, 1, 0, p.x + hw - this.#width, p.x + q[0], p.y + q[1], 0.12, 0.35, 1, k - 1);
        }
        const hh = extent(p, 0, 1);
        if (p.y + hh > this.#height) {
          const q = supportPoint(p, 0, 1),
            vn = this.#addContact(b, WALL, 0, 1, p.y + hh - this.#height, p.x + q[0], p.y + q[1], 0.08, 0.5, 1, k - 2);
          if (vn < LANDING) this.#listener.landed(b, vn);
        }
      }
    }
    this.#solve(12);
    this.#warm = new Map();
    for (const c of this.#contacts) this.#warm.set(c.key, [c.jn, c.jt]);
    this.#contacts = [];
    if (this.bodies.some(b => b.dead)) this.bodies = this.bodies.filter(b => !b.dead);
    for (const b of this.bodies) {
      if (b.ghost) continue;
      b.x += b.vx * h;
      b.y += b.vy * h;
      b.a += b.w * h;
    }
  }

  // whether a and b touch, or come less than pad apart (for a listener weighing one touch against another)
  touching(a, b, pad = 0) {
    const dx = b.x - a.x,
      dy = b.y - a.y,
      rs = a.e + b.e + pad;
    if (dx * dx + dy * dy >= rs * rs) return false;
    a.place();
    b.place();
    return a.P.some(pa => b.P.some(pb => overlap(pa, pb, pad)));
  }

  // every part of a against every part of b: the listener hears of the first touch, or of the first pair of parts
  // less than pad apart (and may take the pair), then each touching pair of parts gets its own contact, remembered
  // under its own key for the warm start
  #touchPair(a, b, pad) {
    let first = true;
    const key = (a.id * 65536 + b.id) * 64;
    for (const pa of a.P)
      for (const pb of b.P) {
        a.place();
        b.place();
        const c = overlap(pa, pb, pad);
        if (!c) continue;
        if (first) {
          first = false;
          if (this.#listener.touched(a, b)) return true;
        }
        if (c[2] <= pad) continue; // near, not touching
        const [nx, ny] = c,
          pen = c[2] - pad,
          sa = supportPoint(pa, nx, ny),
          sb = supportPoint(pb, nx, ny),
          px = (pa.x + sa[0] + pb.x - sb[0]) / 2,
          py = (pa.y + sa[1] + pb.y - sb[1]) / 2;
        const vn = this.#addContact(a, b, nx, ny, pen, px, py, 0.06, 0.4, 0.4, key + pa.i * 8 + pb.i);
        if (vn < KNOCK) this.#listener.impact(a, b, vn, nx, ny);
      }
    return false;
  }

  // A contact between A and B at point (px,py), normal (nx,ny) from A to B, overlapping by pen: pushes them apart by
  // the share corr of the overlap, and records it for the solver with its restitution e and friction mu. Returns how
  // fast they were closing (negative: closing).
  #addContact(A, B, nx, ny, pen, px, py, e, mu, corr, key) {
    const ims = A.im + B.im,
      k = (Math.max(0, pen - 0.02) * corr) / ims;
    A.x -= nx * k * A.im;
    A.y -= ny * k * A.im;
    B.x += nx * k * B.im;
    B.y += ny * k * B.im;
    A.touch = B.touch = 1;
    const rax = px - A.x,
      ray = py - A.y,
      rbx = px - B.x,
      rby = py - B.y,
      ran = rax * ny - ray * nx,
      rbn = rbx * ny - rby * nx,
      rat = rax * nx + ray * ny,
      rbt = rbx * nx + rby * ny;
    const vn = (B.vx - B.w * rby - A.vx + A.w * ray) * nx + (B.vy + B.w * rbx - A.vy - A.w * rax) * ny;
    const c = {
      A,
      B,
      nx,
      ny,
      rax,
      ray,
      rbx,
      rby,
      mu,
      key,
      kn: ims + A.ii * ran * ran + B.ii * rbn * rbn,
      kt: ims + A.ii * rat * rat + B.ii * rbt * rbt,
      jn: 0,
      jt: 0,
      tgt: vn < -150 ? -e * vn : 0,
    };
    this.#contacts.push(c);
    const old = this.#warm.get(key);
    if (old && !c.tgt) {
      c.jn = old[0] * 0.95;
      c.jt = clamp(old[1] * 0.95, -mu * c.jn, mu * c.jn);
      push(c, nx * c.jn - ny * c.jt, ny * c.jn + nx * c.jt);
    }
    return vn;
  }

  // the contacts' impulses, solved together: normal (no pulling) then friction (within mu of the normal), each pass
  #solve(passes) {
    for (let it = 0; it < passes; it++)
      for (const c of this.#contacts) {
        const { A, B, nx, ny } = c;
        let rx = B.vx - B.w * c.rby - A.vx + A.w * c.ray,
          ry = B.vy + B.w * c.rbx - A.vy - A.w * c.rax;
        const jn = Math.max(0, c.jn + (c.tgt - (rx * nx + ry * ny)) / c.kn),
          dn = jn - c.jn;
        c.jn = jn;
        if (dn) push(c, nx * dn, ny * dn);
        rx = B.vx - B.w * c.rby - A.vx + A.w * c.ray;
        ry = B.vy + B.w * c.rbx - A.vy - A.w * c.rax;
        const jt = clamp(c.jt + (ny * rx - nx * ry) / c.kt, -c.mu * jn, c.mu * jn),
          dt = jt - c.jt;
        c.jt = jt;
        if (dt) push(c, -ny * dt, nx * dt);
      }
  }
}

// applies impulse (jx,jy) at contact c: to B, and the opposite to A
function push(c, jx, jy) {
  const { A, B } = c;
  A.vx -= jx * A.im;
  A.vy -= jy * A.im;
  A.w -= A.ii * (c.rax * jy - c.ray * jx);
  B.vx += jx * B.im;
  B.vy += jy * B.im;
  B.w += B.ii * (c.rbx * jy - c.rby * jx);
}
