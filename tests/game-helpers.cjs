// Helpers shared by the game's test files (audio, power-ups, splash, play, layout, menus).

// Levels are RMS of the signal reaching the speakers. Music sits around 0.05-0.1.
const AUDIBLE = 0.005, SILENT = 0.001;

// records fn(window.__fs) every animation frame for ms milliseconds, inside the page (with t, ms since start)
const perFrame = (g, ms, fn) => g.page.evaluate(([ms, src]) => new Promise(res => {
  const f = (0, eval)('(' + src + ')'), out = [], t0 = performance.now();
  const tick = () => { out.push({ t: performance.now() - t0, ...f(window.__fs) }); if (performance.now() - t0 < ms) requestAnimationFrame(tick); else res(out); };
  requestAnimationFrame(tick);
}), [ms, fn.toString()]);

// pick a song in the Store, from the pause menu, and go back to the game
async function pickMusic(g, id) {
  await g.page.tap('#pauseB');
  await g.page.tap('#oStore');
  await g.page.tap(`[data-kind=music][data-id="${id}"]`);
  await g.page.tap('#shopClose');
  await g.page.tap('#resume');
}

async function toggleInPauseMenu(g, ids) {
  await g.page.tap('#pauseB');
  for (const id of ids) await g.page.tap(id);
  await g.page.tap('#resume');
}

// two fruit of one kind just touching at the bottom of a cleared jar, left to squish together
async function mergePair(g, t) {
  await g.page.evaluate(t => { const f = window.__fs, r = f.T[t][1]; f.clear(); f.spawn(t, f.JW / 2 - r * 0.6, f.JH - r, 0); f.spawn(t, f.JW / 2 + r * 0.6, f.JH - r, 0); }, t); // overlapping a little: ovals are narrower than r
  await g.page.waitForFunction(t => window.__fs.s.tiers.join() === String(t + 1), t, { timeout: 3000 });
}
// two watermelons side by side, squished into a pumpkin: that unlocks the Blender
async function mergeTwoWatermelons(g) {
  await g.page.evaluate(() => { const f = window.__fs; f.clear(); f.spawn(f.WM, 100, f.JH - 99, 0); f.spawn(f.WM, 280, f.JH - 99, 0); });
  await g.page.waitForTimeout(400);
}

// what the jar shows in its middle: the big announcements that take turns there
const stageWatch = (g, ms) => g.page.evaluate(ms => new Promise(res => {
  const seen = [], t0 = performance.now(); let most = 0;
  const tick = () => { const on = window.__fs.texts.filter(t => t.stage && t.on).map(t => t.txt);
    most = Math.max(most, on.length); for (const t of on) if (seen[seen.length - 1] !== t && !seen.includes(t)) seen.push(t);
    if (performance.now() - t0 < ms) requestAnimationFrame(tick); else res({ seen, most }); };
  tick();
}), ms);
const smoothie = t => (t + 1) * (t + 2) * 3; // what a fruit is worth in a smoothie, or to a Mega splash's shockwave

// half-width of an oval fruit measured along a direction, from what balls() reports
const extent = (b, nx, ny) => { const c = Math.cos(b.a), s = Math.sin(b.a), u = nx * c + ny * s, v = ny * c - nx * s; return Math.hypot(b.hx * u, b.hy * v); };
const flatness = a => { a = ((a % Math.PI) + Math.PI) % Math.PI; return Math.min(a, Math.PI - a); }; // 0 when lying the way it was drawn

module.exports = { AUDIBLE, SILENT, perFrame, pickMusic, toggleInPauseMenu, mergePair, mergeTwoWatermelons, stageWatch, smoothie, extent, flatness };
