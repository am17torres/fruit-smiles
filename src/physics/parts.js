// The maths of one part of a fruit's body: an ellipse with its middle at (x, y), half-axes hx and hy, turned by the
// angle whose cosine and sine are c and s; a circle when round (hx = hy). Overlaps come from the separating-axis test
// on two parts' support functions, so what is drawn is exactly what collides. Plain functions on plain objects: they
// run thousands of times a frame.

// half-width of part b measured along unit direction (nx,ny)
export function extent(b, nx, ny) {
  const u = nx * b.c + ny * b.s,
    v = ny * b.c - nx * b.s;
  return Math.sqrt(b.hx * b.hx * u * u + b.hy * b.hy * v * v);
}

// the point of part b's outline furthest along (nx,ny), relative to its centre
export function supportPoint(b, nx, ny) {
  const u = nx * b.c + ny * b.s,
    v = ny * b.c - nx * b.s,
    h = Math.sqrt(b.hx * b.hx * u * u + b.hy * b.hy * v * v) || 1,
    px = (b.hx * b.hx * u) / h,
    py = (b.hy * b.hy * v) / h;
  return [px * b.c - py * b.s, px * b.s + py * b.c];
}

// overlap of parts a and b (each one ellipse or circle): [nx,ny,depth] with the normal pointing from a to b, or null if apart.
// With pad, parts less than pad apart count too, as if each were pad/2 bigger (the depth then includes pad).
export function overlap(a, b, pad = 0) {
  const dx = b.x - a.x,
    dy = b.y - a.y;
  if (a.round && b.round) {
    const rs = a.hx + b.hx + pad,
      d2 = dx * dx + dy * dy;
    if (d2 >= rs * rs) return null;
    const d = Math.sqrt(d2) || 0.01;
    return [dx / d, dy / d, rs - d];
  }
  const f = th => {
    const c = Math.cos(th),
      s = Math.sin(th);
    return extent(a, c, s) + extent(b, c, s) + pad - dx * c - dy * s;
  };
  const t0 = Math.atan2(dy, dx),
    st = Math.PI / 8;
  let bt = t0,
    bv = f(t0);
  if (bv <= 0) return null;
  for (let k = 1; k <= 4; k++)
    for (const sg of [-1, 1]) {
      const th = t0 + sg * k * st,
        v = f(th);
      if (v <= 0) return null;
      if (v < bv) {
        bv = v;
        bt = th;
      }
    }
  let lo = bt - st,
    hi = bt + st,
    x1 = hi - 0.618034 * (hi - lo),
    x2 = lo + 0.618034 * (hi - lo),
    f1 = f(x1),
    f2 = f(x2);
  for (let i = 0; i < 14; i++) {
    if (f1 < f2) {
      hi = x2;
      x2 = x1;
      f2 = f1;
      x1 = hi - 0.618034 * (hi - lo);
      f1 = f(x1);
    } else {
      lo = x1;
      x1 = x2;
      f1 = f2;
      x2 = lo + 0.618034 * (hi - lo);
      f2 = f(x2);
    }
  }
  const th = (lo + hi) / 2,
    v = f(th);
  return v > 0 ? [Math.cos(th), Math.sin(th), v] : null;
}

// whether point (x,y) is inside part p grown by pad on every side
export function partContains(p, x, y, pad) {
  const dx = x - p.x,
    dy = y - p.y,
    u = dx * p.c + dy * p.s,
    v = dy * p.c - dx * p.s;
  return (u / (p.hx + pad)) ** 2 + (v / (p.hy + pad)) ** 2 < 1;
}
