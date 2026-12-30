// Helpers shared by the game's test files (audio, power-ups, splash, play, layout, menus).

const assert = require('node:assert/strict');

// Levels are RMS of the signal reaching the speakers. Music sits around 0.05-0.1.
const AUDIBLE = 0.005, SILENT = 0.001;

// lets ms of play go by, and returns fn(window.__fs) after every frame of it (with t, the ms since the start)
const perFrame = (g, ms, fn) => g.page.evaluate(async ([ms, src]) => {
  const f = (0, eval)('(' + src + ')'), out = [], t0 = performance.now();
  await window.__clock.run(ms, () => out.push({ t: performance.now() - t0, ...f(window.__fs) }));
  return out;
}, [ms, fn.toString()]);

// two fruit of one kind just touching at the bottom of a cleared jar, left to squish together
async function mergePair(g, t) {
  await g.page.evaluate(t => { const f = window.__fs, r = f.T[t][1]; f.clear(); f.spawn(t, f.JW / 2 - r * 0.6, f.JH - r, 0); f.spawn(t, f.JW / 2 + r * 0.6, f.JH - r, 0); }, t); // overlapping a little: ovals are narrower than r
  await g.until(t => window.__fs.s.tiers.join() === String(t + 1), t, 3000);
}
// two watermelons side by side, squished into a pumpkin: that unlocks the Blender
async function mergeTwoWatermelons(g) {
  await g.page.evaluate(() => { const f = window.__fs; f.clear(); f.spawn(f.WM, 100, f.JH - 99, 0); f.spawn(f.WM, 280, f.JH - 99, 0); });
  await g.play(400);
}

// the demos' jar: random fruit, packed nearly to the top and under the line. (Over 400 deals it had 14 to 33 fruit, and
// its top was 17 to 158 below the line, in a jar 560 deep.)
async function assertPacked(g) {
  const balls = await g.page.evaluate(() => window.__fs.balls()), top = Math.min(...balls.map(b => b.top));
  assert.ok(balls.length >= 12 && top > 0 && top < 180, `a packed jar: ${balls.length} fruit, their top at ${top} (the line is at 0)`);
}

// what the jar shows in its middle: the big announcements that take turns there
async function stageWatch(g, ms) {
  const frames = await perFrame(g, ms, f => ({ on: f.texts.filter(t => t.stage && t.on).map(t => t.txt) }));
  return { seen: [...new Set(frames.flatMap(f => f.on))], most: Math.max(...frames.map(f => f.on.length)) };
}
const smoothie = t => (t + 1) * (t + 2) * 3; // what a fruit is worth in a smoothie, or to a Mega splash's shockwave

// half-width of an oval fruit measured along a direction, from what balls() reports
const extent = (b, nx, ny) => { const c = Math.cos(b.a), s = Math.sin(b.a), u = nx * c + ny * s, v = ny * c - nx * s; return Math.hypot(b.hx * u, b.hy * v); };
const flatness = a => { a = ((a % Math.PI) + Math.PI) % Math.PI; return Math.min(a, Math.PI - a); }; // 0 when lying the way it was drawn

module.exports = { AUDIBLE, SILENT, perFrame, assertPacked, mergePair, mergeTwoWatermelons, stageWatch, smoothie, extent, flatness };
