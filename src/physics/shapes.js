// The shape of each fruit in the current style: what it collides with and what is drawn.
// A shape: parts, the ellipses its body is made of ([x, y, rx, ry] in size units from its middle; circles when rx = ry);
// box, its body's bounds; vis, the bounds of everything drawn, stems and leaves too; face, where its face goes and how
// big ([x, y, size]); M, its mass for its size (1: a circle of the usual weight); rho2, how its mass spreads (for turning);
// e, how far its furthest part reaches (for the quick test of which fruit might touch); orient and wide, for an oval
// born lying along the line between its parents.
// Every picture style collides with the shared shapes in content/geometry.js, so a style switch never moves a fruit;
// the classic style, drawn in code, has its own ovals and two-lobed fruit. A Rainbow (tier -1) is a circle in all.

import { APPLE, DRAGON, LOBE, PINE, PUMP, STRAW, T, WEIGHT } from '../content/fruits.js';
import { GEO } from '../content/geometry.js';

// the Rainbow
const WILD = {
  parts: [[0, 0, 1, 1]],
  box: [-1, -1, 1, 1],
  vis: [-1, -1, 1, 1],
  face: [0, 0, 1],
  M: 1,
  rho2: 0.5,
  e: 1,
};

// the classic fruit: one oval, or two round lobes side by side
function classicShape(t) {
  const L = LOBE[t],
    crown = t === APPLE || t === PINE || t === PUMP || t === DRAGON;
  let H;
  if (L) {
    const [a, k] = L;
    H = {
      parts: [
        [-a, 0, k, k],
        [a, 0, k, k],
      ],
      box: [-a - k, -k, a + k, k],
      face: [0, 0, k],
      M: (a + k) * k * WEIGHT[t],
      rho2: ((a + k) ** 2 + k * k) / 4,
    };
  } else {
    const sx = T[t][4],
      sy = T[t][5];
    H = {
      parts: [[0, 0, sx, sy]],
      box: [-sx, -sy, sx, sy],
      face: [0, t === STRAW ? -sy * 0.08 : 0, Math.min(sx, sy)],
      M: sx * sy * WEIGHT[t],
      rho2: (sx * sx + sy * sy) / 4,
      orient: sx !== sy,
      wide: sx > sy,
    };
  }
  const B = H.box;
  H.vis = [B[0], B[1] * (crown ? 1.4 : 1.08), B[2], B[3]];
  return H;
}

// a picture style's fruit: the shared shape (GEO) it collides with, and its own picture's bounds and face
function spriteShape(F, i) {
  const G = GEO[i];
  return {
    parts: G.parts.map(([x, y, k]) => [x, y, k, k]),
    box: G.box,
    vis: F.vis,
    face: F.face,
    M: WEIGHT[i],
    rho2: G.rho2,
  };
}

export class FruitShapes {
  #list = [];

  // takes on the shapes of style st (one of content/styles.js)
  use(st) {
    const S = T.map((f, i) => (st.fruit ? spriteShape(st.fruit[i], i) : classicShape(i)));
    for (const H of S) H.e = Math.max(...H.parts.map(q => Math.hypot(q[0], q[1]) + Math.max(q[2], q[3])));
    this.#list = S;
  }

  // every fruit's shape, by tier; setting it puts back a table read from here earlier (after a brief switch)
  get list() {
    return this.#list;
  }
  set list(S) {
    this.#list = S;
  }

  // the shape of fruit t
  of(t) {
    return t < 0 ? WILD : this.#list[t];
  }

  // A fruit's reach from its middle, in size units: half its width, how far it hangs below, how far its body reaches
  // up, and the most of any.
  halfWidth(t) {
    const B = this.of(t).box;
    return Math.max(-B[0], B[2]);
  }
  below(t) {
    return this.of(t).box[3];
  }
  above(t) {
    return -this.of(t).box[1];
  }
  reach(t) {
    const B = this.of(t).box;
    return Math.max(-B[0], B[2], -B[1], B[3]);
  }
}
