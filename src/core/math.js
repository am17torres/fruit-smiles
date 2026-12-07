// Small number helpers.

// a random number from a up to b (Math.random: the tests seed it, so the order of calls matters)
export const rnd = (a, b) => a + Math.random() * (b - a);

// v kept within a..b
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v)),
  // smoothstep: 0 below a, 1 above b, easing in and out between
  ss = (a, b, x) => {
    const t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
