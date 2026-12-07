// Colours.

// a blend of two #rrggbb colours, t of the way from a to b, as an rgb() string
export const mix = (a, b, t) => {
  const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const x = p(a),
    y = p(b);
  return 'rgb(' + x.map((v, i) => Math.round(v + (y[i] - v) * t)).join(',') + ')';
};
