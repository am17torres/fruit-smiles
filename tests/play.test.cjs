// Core play and the fruit: dropping, merging, shapes, sizes and colours.  Run: npm run test:only -- play
const { test, describe, after } = require('node:test');
const assert = require('node:assert/strict');
const { openGame, closeBrowser } = require('./helpers.cjs');
const { perFrame, extent, flatness } = require('./game-helpers.cjs');

after(closeBrowser);

describe('core play', () => {
  test('on a fast screen a falling fruit is drawn further down every frame, by as much as it fell', async () => {
    for (const hz of [90, 120, 144]) {
      const g = await openGame({ hz });
      await g.page.evaluate(() => {
        const f = window.__fs, draw = CanvasRenderingContext2D.prototype.translate;
        f.clear(); f.spawn(f.tier('Lime'), 100, -40, 0);
        // where the jar draws it: the one thing drawn at x 100
        CanvasRenderingContext2D.prototype.translate = function (x, y) { if (this.canvas.id === 'c' && Math.abs(x - 100) < 1) window.__drawnAt = y; return draw.call(this, x, y); };
      });
      const y = (await perFrame(g, 400, () => ({ y: window.__drawnAt }))).map(f => f.y), fell = y.slice(1).map((v, i) => v - y[i]);
      assert.ok(y[y.length - 1] > 60, `${hz} Hz: it fell to ${y[y.length - 1]}`);
      // it falls faster and faster, by a little more each frame: never standing still for a frame, then jumping two
      // (0.4 of a unit is under half a pixel on a phone)
      for (let i = 1; i < fell.length; i++) assert.ok(fell[i] > 0 && Math.abs(fell[i] - fell[i - 1]) < 0.4, `${hz} Hz: frame ${i} moved it ${fell[i].toFixed(2)}, the one before ${fell[i - 1].toFixed(2)}`);
      await g.close();
    }
  });

  test('two matching fruits merge into the next size', async () => {
    const g = await openGame();
    await g.page.evaluate(() => { const f = window.__fs; f.clear(); f.spawn(0, 100, f.JH - 17); f.spawn(0, 125, f.JH - 17); });
    await g.play(300);
    assert.deepEqual((await g.state()).tiers, [1]);
    await g.close();
  });

  test('pause freezes the jar', async () => {
    const g = await openGame();
    await g.page.evaluate(() => { window.__fs.clear(); window.__fs.spawn(4, 190, 50); });
    await g.page.tap('#pauseB');
    const y1 = (await g.page.evaluate(() => window.__fs.balls()))[0].y;
    await g.play(500);
    const y2 = (await g.page.evaluate(() => window.__fs.balls()))[0].y;
    assert.equal(y1, y2);
    await g.close();
  });

  test('Swap trades the current and next fruit', async () => {
    const g = await openGame();
    await g.page.evaluate(() => window.__fs.give('swap'));
    const s0 = await g.state();
    await g.page.tap('#p_swap');
    const s = await g.state();
    assert.equal(s.held, s0.next);
    assert.equal(s.next, s0.held);
    await g.close();
  });

  test('tapping Rainbow again takes it back: your fruit and the power-up return', async () => {
    const g = await openGame();
    await g.page.evaluate(() => window.__fs.give('wild'));
    const s0 = await g.state();
    const lit = () => g.page.evaluate(() => document.getElementById('p_wild').classList.contains('on'));
    await g.page.tap('#p_wild');
    let s = await g.state();
    assert.equal(s.held, -1);
    assert.equal(s.pw.wild, 0);
    assert.equal(await lit(), true);
    assert.equal(await g.page.isEnabled('#p_wild'), true);
    // the lit button is red, so the rainbow's red band turns white to stay visible
    const band = () => g.page.evaluate(() => getComputedStyle(document.querySelector('#p_wild .red')).stroke);
    assert.equal(await band(), 'rgb(255, 255, 255)');
    await g.page.tap('#p_wild', { force: true }); // a lit button wobbles; a finger can still tap it
    s = await g.state();
    assert.equal(s.held, s0.held);
    assert.equal(s.next, s0.next);
    assert.equal(s.pw.wild, 1);
    assert.equal(await lit(), false);
    assert.equal(await band(), 'rgb(255, 77, 109)', 'back to red once the button is unlit');
    // and it can be used again
    await g.page.tap('#p_wild');
    assert.equal((await g.state()).held, -1);
    await g.close();
  });

  test('once the rainbow is dropped it is spent', async () => {
    const g = await openGame();
    await g.page.evaluate(() => { window.__fs.clear(); window.__fs.give('wild'); });
    await g.page.tap('#p_wild');
    await g.play(250);
    await g.tapWorld(190, 220);
    let s = await g.state();
    assert.deepEqual(s.tiers, [-1]);
    assert.equal(s.pw.wild, 0);
    assert.equal(await g.page.isEnabled('#p_wild'), false);
    await g.play(600);
    const held = (await g.state()).held;
    await g.page.evaluate(() => document.getElementById('p_wild').click());
    s = await g.state();
    assert.equal(s.held, held);
    assert.equal(s.pw.wild, 0);
    await g.close();
  });

  test('undoing a rainbow drop brings the rainbow back, still cancellable', async () => {
    const g = await openGame();
    await g.page.evaluate(() => { window.__fs.clear(); window.__fs.give('wild'); window.__fs.give('undo'); });
    const s0 = await g.state();
    await g.page.tap('#p_wild');
    await g.play(250);
    await g.tapWorld(190, 220);
    await g.page.tap('#pUndo');
    let s = await g.state();
    assert.equal(s.held, -1);
    assert.equal(s.n, 0);
    await g.page.tap('#p_wild', { force: true });
    s = await g.state();
    assert.equal(s.held, s0.held);
    assert.equal(s.pw.wild, 1);
    await g.close();
  });

  test('dragging up above the line cancels the drop', async () => {
    const g = await openGame();
    await g.page.evaluate(() => window.__fs.clear());
    const s0 = await g.state();
    const f = await g.finger(190, 220);
    await f.move(190, 120);
    assert.equal((await g.state()).cancelling, false);
    await f.move(170, 40);
    await f.move(150, -30);
    assert.equal((await g.state()).cancelling, true);
    await f.up();
    await g.play(300);
    let s = await g.state();
    assert.equal(s.n, 0);
    assert.equal(s.held, s0.held);
    assert.equal(s.cancelling, false);
    // and the next ordinary tap drops straight away
    await g.tapWorld(190, 220);
    s = await g.state();
    assert.equal(s.n, 1);
    assert.equal(s.held, s0.next);
    await g.close();
  });

  test('dragging above the line and back down still drops', async () => {
    const g = await openGame();
    await g.page.evaluate(() => window.__fs.clear());
    const f = await g.finger(190, 220);
    await f.move(190, -30);
    await f.move(260, 150);
    assert.equal((await g.state()).cancelling, false);
    await f.up();
    assert.equal((await g.state()).n, 1);
    await g.close();
  });

  test('a tap up by the hanging fruit still drops', async () => {
    const g = await openGame();
    await g.page.evaluate(() => window.__fs.clear());
    await g.tapWorld(190, -40);
    assert.equal((await g.state()).n, 1);
    await g.close();
  });

  test('a played session has no errors', async () => {
    const g = await openGame();
    for (let i = 0; i < 20; i++) {
      await g.tapWorld(40 + ((i * 67) % 300), 100);
      await g.play(520);
    }
    assert.deepEqual(g.errors, []);
    await g.close();
  });
});

describe('fruit', () => {
  test('a pineapple is drawn behind every other fruit, whichever came first, so its leaves hide none', async () => {
    const g = await openGame();
    const order = await g.page.evaluate(async () => {
      const f = window.__fs, draw = CanvasRenderingContext2D.prototype.translate, xs = { 90: 'blueberry', 120: 'pineapple', 150: 'strawberry' };
      f.noMerge = true; f.clear();
      f.spawn(f.tier('Blueberry'), 90, 200, 0); f.spawn(f.tier('Pineapple'), 120, 290, 0); f.spawn(f.tier('Strawberry'), 150, 200, 0);
      let drawn = [];
      CanvasRenderingContext2D.prototype.translate = function (x, y) { const k = xs[Math.round(x / 30) * 30]; if (this.canvas.id === 'c' && k && y > 150) drawn.push(k); return draw.call(this, x, y); };
      await window.__clock.run(17);
      CanvasRenderingContext2D.prototype.translate = draw;
      return drawn.slice(0, 3);
    });
    assert.deepEqual(order, ['pineapple', 'blueberry', 'strawberry']);
    await g.close();
  });

  test('the twelve fruits, in order', async () => {
    const g = await openGame();
    const T = await g.page.evaluate(() => window.__fs.T);
    assert.deepEqual(T.map(f => f[0]), ['Blueberry', 'Strawberry', 'Lime', 'Plum', 'Kiwi', 'Apple', 'Orange', 'Dragon fruit', 'Coconut', 'Pineapple', 'Watermelon', 'Pumpkin']);
    await g.close();
  });

  test('each fruit is a steady step bigger than the last, and all (the rainbow too) are 5%, then 2% smaller than they were', async () => {
    const g = await openGame();
    const T = await g.page.evaluate(() => window.__fs.T);
    const was = [16.2, 23.8, 31.4, 39, 46.6, 55.1, 63.7, 72.2, 80.8, 93.1, 106.4, 121.6]; // already 5% under the first sizes
    T.forEach((f, i) => assert.ok(Math.abs(f[1] / was[i] - 0.95 * 0.98) < 1e-9, `${f[0]}: ${f[1]} vs ${was[i]}`));
    for (let i = 1; i < T.length; i++) { const k = T[i][1] / T[i - 1][1]; assert.ok(k > 1.08 && k < 1.5, `${T[i][0]} is ${k.toFixed(2)}x ${T[i - 1][0]}`); }
    // the fruit in the jar are those sizes; a rainbow is strawberry-sized
    const r = await g.page.evaluate(n => { const f = window.__fs; f.clear(); f.noMerge = true;
      for (let t = -1; t < n; t++) f.spawn(t, f.JW / 2, 100);
      return f.balls().map(b => [b.t, b.r]); }, T.length);
    assert.equal(r.length, T.length + 1);
    for (const [t, rad] of r) assert.ok(Math.abs(rad - was[t < 0 ? 1 : t] * 0.95 * 0.98) < 1e-9, `fruit ${t}: radius ${rad}`);
    await g.close();
  });

  test('every fruit has its own colour (apple and strawberry included)', async () => {
    const g = await openGame();
    const T = await g.page.evaluate(() => window.__fs.T);
    // CIE76 colour difference in Lab: under ~20 reads as "the same colour" at a glance
    const lab = h => { const f = c => (c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      const [r, gg, b] = [1, 3, 5].map(i => f(parseInt(h.slice(i, i + 2), 16)));
      const X = (0.4124 * r + 0.3576 * gg + 0.1805 * b) / 0.95047, Y = 0.2126 * r + 0.7152 * gg + 0.0722 * b, Z = (0.0193 * r + 0.1192 * gg + 0.9505 * b) / 1.08883;
      const F = t => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
      return [116 * F(Y) - 16, 500 * (F(X) - F(Y)), 200 * (F(Y) - F(Z))]; };
    let worst = [1e9];
    for (let i = 0; i < T.length; i++) for (let j = i + 1; j < T.length; j++) {
      const a = lab(T[i][2]), b = lab(T[j][2]), d = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
      if (d < worst[0]) worst = [d, T[i][0], T[j][0]];
    }
    assert.ok(worst[0] > 20, `closest pair: ${worst[1]} / ${worst[2]} (${worst[0].toFixed(1)})`);
    await g.close();
  });

  test('ovals tip over and come to rest on their long side', async () => {
    const g = await openGame({ style: 'classic' });
    await g.page.evaluate(() => { const f = window.__fs; f.noMerge = true; f.clear(); f.spawn(f.tier('Kiwi'), 120, 470, 0.6); f.spawn(f.tier('Strawberry'), 300, 520, 0.03); });
    await g.play(6500); // the little strawberry starts balanced on its tip: it takes a while to topple and stop rocking
    const [kiwi, straw] = await g.page.evaluate(() => window.__fs.balls());
    assert.ok(flatness(kiwi.a) < 0.05, `kiwi (wide oval) lies flat: angle ${kiwi.a.toFixed(3)}`);
    assert.ok(Math.abs(flatness(straw.a) - Math.PI / 2) < 0.05, `strawberry (tall oval) stood up, then fell onto its side: angle ${straw.a.toFixed(3)}`);
    await g.close();
  });

  test('what you see is what collides: ovals rest exactly on the floor and against each other', async () => {
    const g = await openGame({ style: 'classic' });
    await g.page.evaluate(() => { const f = window.__fs; f.noMerge = true; f.clear(); f.spawn(f.WM, 130, 400, 0.3); f.spawn(f.tier('Kiwi'), 118, 250, 0.2); }); // the kiwi lands on the melon and slides down its shoulder
    await g.play(4000);
    const [melon, kiwi] = await g.page.evaluate(() => window.__fs.balls());
    assert.ok(Math.abs(melon.y + extent(melon, 0, 1) - 560) < 0.5, 'the watermelon outline sits on the floor');
    // the kiwi comes to rest on the watermelon's shoulder: the gap between the outlines is about zero
    const dx = kiwi.x - melon.x, dy = kiwi.y - melon.y, d = Math.hypot(dx, dy);
    const gap = d - extent(melon, dx / d, dy / d) - extent(kiwi, dx / d, dy / d);
    assert.ok(gap < 1, `outlines touch (centre-line gap ${gap.toFixed(2)})`);
    assert.ok(gap > -3, `outlines do not sink into each other (centre-line gap ${gap.toFixed(2)})`);
    await g.close();
  });

  test('apples and plums are two overlapping circles: they settle level, sitting on both lobes', async () => {
    const g = await openGame({ style: 'classic' });
    await g.page.evaluate(() => { const f = window.__fs; f.noMerge = true; f.clear(); f.spawn(f.tier('Apple'), 120, 380, 0.5); f.spawn(f.tier('Plum'), 270, 420, -0.6); });
    await g.play(3500);
    for (const b of await g.page.evaluate(() => window.__fs.balls())) {
      assert.equal(b.parts.length, 2, 'made of two lobes');
      assert.ok(flatness(b.a) < 0.02, `lies level: angle ${b.a.toFixed(3)}`);
      for (const p of b.parts) assert.ok(Math.abs(p.y + p.hy - 560) < 0.5, 'each lobe rests on the floor');
    }
    await g.close();
  });

  test('a small fruit settles into the dip between an apple\'s lobes, touching both', async () => {
    const g = await openGame({ style: 'classic' });
    await g.page.evaluate(() => { const f = window.__fs; f.noMerge = true; f.clear(); const a = f.tier('Apple'); f.spawn(a, 190, 560 - f.T[a][1] * f.T[a][5], 0); });
    await g.play(800);
    await g.page.evaluate(() => window.__fs.spawn(0, 194, 380, 0));
    await g.play(3000);
    const [apple, berry] = await g.page.evaluate(() => window.__fs.balls());
    assert.ok(Math.abs(berry.x - apple.x) < 1.5, `the blueberry rolled into the middle (${(berry.x - apple.x).toFixed(2)} off)`);
    for (const p of apple.parts) {
      const gap = Math.hypot(berry.x - p.x, berry.y - p.y) - p.hx - berry.r;
      assert.ok(gap < 1 && gap > -2, `touches the ${p.x < apple.x ? 'left' : 'right'} lobe (gap ${gap.toFixed(2)})`);
    }
    assert.ok(berry.y - (apple.top - berry.r) > 1, 'it sits down in the dip, lower than it would on a smooth round top');
    await g.close();
  });

  test('matching fruit merge up above the top line too', async () => {
    const g = await openGame();
    await g.page.evaluate(() => { const f = window.__fs; f.clear(); const l = f.tier('Lime'); f.spawn(l, 160, -110, 0); f.spawn(l, 220, -110, 0); });
    const fr = await perFrame(g, 600, f => { const b = f.balls(); return { n: b.length, y: b.length ? b[0].y : 0, t: b.length ? b[0].t : -9 }; });
    const at = fr.find(x => x.n === 1);
    assert.ok(at, 'the limes merged');
    // was: nothing merged until both were well inside the jar, so a pile up at the line could never combine
    assert.ok(at.y < -60, `merged at y ${at.y.toFixed(0)}: the line is at 0, the limes touched at -110`);
    const T = await g.page.evaluate(() => window.__fs.T);
    assert.equal(T[at.t][0], 'Plum');
    await g.close();
  });

  test('two apples merge into an orange', async () => {
    const g = await openGame();
    await g.page.evaluate(() => { const f = window.__fs; f.clear(); const a = f.tier('Apple'); f.spawn(a, 150, 500, 0); f.spawn(a, 230, 500, 0); });
    await g.play(800);
    const T = await g.page.evaluate(() => window.__fs.T);
    assert.deepEqual((await g.state()).tiers.map(t => T[t][0]), ['Orange']);
    await g.close();
  });

  test('a resting pile holds still: no creeping, no spinning faces', async () => {
    const g = await openGame();
    await g.page.evaluate(() => { const f = window.__fs; f.noMerge = true; f.clear();
      for (let i = 0; i < 18; i++) f.spawn([0, 1, 2, 3, 4, 5, 2, 3][(i * 5) % 8], 40 + (i * 67) % 300, -100 - i * 70, (i % 5) * 0.4); });
    // Now and then a few fruit shift together as one eases into a gap (two-lobed fruit leave dips between their lobes).
    // That settling is over in a moment, so the pile is judged by the stillest of three one-second windows after it lands.
    // Settled: up to 2.2 units of sliding in all (18 fruit) and 6° of turning in all. With the solver's warm start broken
    // it never settles: it turns 12-50° in every window.
    await g.play(8000);
    const snaps = [];
    for (let w = 0; w < 4; w++) { snaps.push(await g.page.evaluate(() => window.__fs.balls())); if (w < 3) await g.play(1000); }
    const windows = [0, 1, 2].map(w => { const a = snaps[w], b = snaps[w + 1];
      return { slid: a.reduce((t, x, i) => t + Math.hypot(x.x - b[i].x, x.y - b[i].y), 0), turned: a.reduce((t, x, i) => t + Math.abs(x.a - b[i].a) * 180 / Math.PI, 0) }; });
    const still = windows.reduce((m, w) => w.slid < m.slid ? w : m);
    assert.ok(still.slid < 5, `the pile kept sliding: ${still.slid.toFixed(2)} units in all in its stillest second`);
    assert.ok(still.turned < 9, `the pile kept turning: ${still.turned.toFixed(1)}° in all in its stillest second`);
    await g.close();
  });

  test('a dropped fruit lands with a small bump: no bouncing, no jelly wobble', async () => {
    const g = await openGame();
    await g.page.evaluate(() => { const f = window.__fs; f.clear(); f.spawn(f.tier('Lime'), 190, -40); });
    const fr = await perFrame(g, 2200, f => { const b = f.balls()[0]; return { y: b.y, vy: b.vy, sq: b.sq }; });
    const hit = fr.findIndex((x, i) => i && fr[i - 1].vy > 0 && x.vy <= 0);
    assert.ok(hit > 0, 'it landed');
    const after = fr.slice(hit), hop = fr[fr.length - 1].y - Math.min(...after.map(x => x.y));
    // was: an 11-unit hop and a second bounce, squashed by 26% and wobbling back and forth three times
    assert.ok(hop < 6, `it hopped ${hop.toFixed(1)} units off the floor`);
    const peak = Math.max(...fr.map(x => Math.abs(x.sq)));
    assert.ok(peak > 0.05 && peak <= 0.15, `it squashed by ${(peak * 100).toFixed(0)}%`);
    const late = Math.max(...after.filter(x => x.t - after[0].t > 250).map(x => Math.abs(x.sq)));
    assert.ok(late < 0.015, `still wobbling a quarter second after landing: ${(late * 100).toFixed(1)}%`);
    await g.close();
  });

  test('merging big fruit gives the screen a gentle nudge, not a hard shake', async () => {
    const g = await openGame();
    await g.page.evaluate(() => { const f = window.__fs; f.clear(); const c = f.tier('Coconut'); f.spawn(c, 125, 480, 0); f.spawn(c, 255, 480, 0); });
    const fr = await perFrame(g, 900, f => ({ shake: f.s.shake, n: f.s.n }));
    assert.equal(fr[fr.length - 1].n, 1, 'the coconuts merged');
    const peak = Math.max(...fr.map(x => x.shake));
    // was 11px of jitter for a coconut merge
    assert.ok(peak > 2 && peak <= 6, `the screen shook ${peak.toFixed(1)}px`);
    await g.close();
  });

  // The cartoon style's fruit are pictures; their collision circles are fitted to each picture by tools/fit-sprites.py.
  // Read each picture's see-through-ness back from the page and check the circles against what is actually painted.
  async function paintedVsOutline(g, id) {
    return g.page.evaluate(async id => {
      const st = window.__fs.STYLES[id], t = st.pixel ? 10 : 6, im = new Image(); im.src = st.img; await im.decode();
      return st.fruit.map((F, i) => {
        const [sx, sy, w, h] = F.src, c = document.createElement('canvas'); c.width = w; c.height = h;
        const x = c.getContext('2d'); x.drawImage(im, sx, sy, w, h, 0, 0, w, h);
        const A = x.getImageData(0, 0, w, h).data, painted = (px, py) => px >= 0 && py >= 0 && px < w && py < h && A[(py * w + px) * 4 + 3] > 128;
        const [cx, cy] = F.at, r = F.px, inside = (px, py) => window.__fs.GEO[i].parts.some(([u, v, k]) => (px - cx - u * r) ** 2 + (py - cy - v * r) ** 2 <= (k * r) ** 2);
        let n = 0, on = 0;
        // is anything drawn there: fur is partly see-through, and a wisp of it counts (a fifth opaque or more)
        const drawn = (px, py) => A[(py * w + px) * 4 + 3] > 48;
        for (let py = 0; py < h; py += 2) for (let px = 0; px < w; px += 2) if (inside(px, py)) { n++; if (drawn(px, py)) on++; }
        // from the middle straight out, along the lower half (where nothing leafy grows): where the paint ends vs where the outline ends
        let past = 0, gap = 0;
        for (let a = 20; a <= 160; a += 10) {
          const ux = Math.cos(a * Math.PI / 180), uy = Math.sin(a * Math.PI / 180), end = f => { let s = 0; while (s < 3 * r && f(Math.round(cx + ux * s), Math.round(cy + uy * s))) s++; return s; };
          // solid paint: wisps and tufts under 12 pixels thick (a coconut's hairs, in pictures ~330 pixels across) are
          // drawn, not part of the fruit's edge; pixel art draws its hairs in whole blocks, so there a block thicker
          const solid = (px, py) => painted(px, py) && painted(px - t, py) && painted(px + t, py) && painted(px, py - t) && painted(px, py + t);
          const e = (end(solid) + t - end(inside)) / r;
          past = Math.max(past, e); gap = Math.max(gap, -e);
        }
        return { painted: on / n, past, gap };
      });
    }, id);
  }

  test('in every style, fruit collide where they are painted: the outline is all fruit and follows its edge', async () => {
    const g = await openGame({ start: false });
    const T = await g.page.evaluate(() => window.__fs.T);
    const ids = await g.page.evaluate(() => Object.keys(window.__fs.STYLES).filter(k => window.__fs.STYLES[k].img));
    assert.deepEqual(ids, ['cartoon', 'photo', 'pixel', 'gems', 'watercolor', 'origami']);
    for (const id of ids) { const pixelArt = await g.page.evaluate(id => !!window.__fs.STYLES[id].pixel, id); (await paintedVsOutline(g, id)).forEach((x, i) => {
      // one shape for every style sits a little outside the slimmest picture, so a sliver of it can be empty (at most
      // the dip at an apple's top or bottom: about 4%)
      assert.ok(x.painted > 0.95, `${id} ${T[i][0]}: ${(100 * (1 - x.painted)).toFixed(1)}% of what collides is see-through`);
      // Every style collides with the same shapes, so each picture only sits close to its fruit's shape. From the middle
      // down and round the sides, a picture never reaches more than 6% of the fruit's size past it (no sinking into a
      // neighbour); pixel art's edge is a staircase of blocks, about 5% of a fruit each, so there one block more.
      // (Not the dragon fruit's: its spikes stick out all round, and like stems and leaves they are only drawn.)
      // A pineapple's scales end in points round its sides (the photo's most of all): like spikes, those tips are only
      // drawn, so its picture may reach a little further (up to 9%)
      if (T[i][0] !== 'Dragon fruit') assert.ok(x.past < (pixelArt || T[i][0] === 'Pineapple' ? 0.09 : 0.06), `${id} ${T[i][0]}: the picture reaches ${(100 * x.past).toFixed(1)}% of its size past its shape`);
      // Where styles differ the shape leans outward, so the gaps can be bigger, but only under a dimple (the dip at the
      // bottom of an apple or a plum, filled for the styles that are round there), never more than a tenth or so
      if (T[i][0] !== 'Dragon fruit') assert.ok(x.gap < 0.11, `${id} ${T[i][0]}: a gap of ${(100 * x.gap).toFixed(1)}% of its size between its picture and its shape`);
    }); }
    await g.close();
  });

  test("each style's picture is asked for by an address that changes with it, and one of another size is never cut up", async () => {
    // the browser may keep a style's picture for a while. Each fruit is cut out of it by position, so a new game paired
    // with an older picture would draw pieces of the wrong fruit: the address carries a fingerprint of the picture
    const fs = require('fs'), path = require('path'), crypto = require('crypto');
    let g = await openGame({ start: false });
    const S = await g.page.evaluate(() => Object.entries(window.__fs.STYLES).filter(([, s]) => s.img).map(([id, s]) => [id, s.img, s.size]));
    assert.ok(S.length >= 6);
    const root = path.resolve(__dirname, '..');
    for (const [id, img, size] of S) {
      const [file, v] = img.split('?v=');
      assert.equal(file, `styles/${id}.webp`);
      const buf = fs.readFileSync(path.join(root, file));
      assert.equal(v, crypto.createHash('sha1').update(buf).digest('hex').slice(0, 10), `${id}: the address names this picture (run the style tool again)`);
      // a WebP's size is in its header: VP8X keeps width - 1 and height - 1 in 24 bits each
      assert.equal(buf.toString('ascii', 12, 16), 'VP8X');
      assert.deepEqual(size, [buf.readUIntLE(24, 3) + 1, buf.readUIntLE(27, 3) + 1], `${id}: the size written down is the picture's`);
    }
    // an older picture, of another size, where the cartoon one should be: the fruit are drawn in code instead
    await g.context.route(/\/styles\/cartoon\.webp(\?|$)/, r => r.fulfill({ status: 200, contentType: 'image/webp', body: fs.readFileSync(path.join(root, 'styles/photo.webp')) }));
    await g.reload();
    await g.eventually(() => window.__fs.style.id === 'classic');
    assert.equal(await g.page.evaluate(() => window.__fs.style.loaded), false);
    await g.close();
  });

  test('the game opens in the cartoon style; ?style=classic draws the fruit in code; a missing picture falls back to that', async () => {
    let g = await openGame({ start: false });
    await g.eventually(() => window.__fs.style.loaded);
    assert.equal(await g.page.evaluate(() => window.__fs.style.id), 'cartoon');
    await g.close();
    g = await openGame({ start: false, style: 'classic' });
    assert.deepEqual(await g.page.evaluate(() => [window.__fs.style.id, window.__fs.style.img]), ['classic', null]);
    await g.close();
    g = await openGame({ start: false });
    await g.context.route(/\/styles\/[\w-]+\.webp(\?|$)/, r => r.fulfill({ status: 404 }));
    await g.reload({ fresh: true });
    await g.eventually(() => window.__fs.style.id === 'classic');
    await g.page.tap('#play');
    await g.page.evaluate(() => { const f = window.__fs; f.clear(); f.spawn(f.tier('Apple'), 190, 300, 0); });
    await g.play(1500);
    assert.equal((await g.page.evaluate(() => window.__fs.balls()))[0].parts.length, 2, 'classic apples, two lobes');
    await g.close();
  });

  test('the store offers each picture style, not Classic; with only one style there is no Fruit section', async () => {
    const g = await openGame();
    await g.page.tap('#pauseB');
    await g.page.tap('#oStore');
    assert.deepEqual(await g.page.$$eval('.sty', b => b.map(x => [x.dataset.id, x.querySelector('span').textContent])), [['cartoon', 'Cartoon'], ['photo', 'Photo'], ['pixel', 'Pixel'], ['gems', 'Gems'], ['watercolor', 'Watercolor'], ['origami', 'Origami']]);
    assert.equal(await g.page.isVisible('#fHead'), true);
    await g.page.tap('#shopClose');
    await g.page.evaluate(() => { const S = window.__fs.STYLES; for (const k of ['photo', 'pixel', 'gems', 'watercolor', 'origami']) S[k].hidden = true; });
    await g.page.tap('#oStore');
    assert.equal(await g.page.isVisible('#fHead'), false);
    assert.equal(await g.page.isVisible('#fList'), false);
    assert.equal(await g.page.isVisible('.sk[data-kind=jar]'), true, 'jars and scenes are still there');
    await g.page.evaluate(() => localStorage.setItem('fs_style', '"classic"'));
    await g.reload();
    assert.equal(await g.page.evaluate(() => window.__fs.style.id), 'cartoon');
    await g.close();
  });

  test('the store\'s Fruit section switches the look mid-game without moving a single fruit, and the choice is kept', async () => {
    const g = await openGame();
    await g.page.evaluate(() => { const f = window.__fs; f.noMerge = true; f.clear();
      [5, 3, 4, 6, 1, 2, 3, 1, 0, 7, 0, 2, 4, 1, 8, 5].forEach((t, i) => f.spawn(t, 50 + (i * 83) % 290, -80 - i * 90, (i % 4) * .7)); });
    await g.play(7000);
    const before = await g.page.evaluate(() => window.__fs.balls());
    await g.page.tap('#pauseB');
    await g.page.tap('#oStore');
    assert.equal(await g.page.isVisible('#store'), true);
    assert.deepEqual(await g.page.$$eval('.sty[aria-checked=true]', b => b.map(x => [x.dataset.id, x.querySelector('em').textContent])), [['cartoon', 'Using']]);
    await g.page.tap('.sty[data-id=pixel]');
    assert.deepEqual(await g.page.$$eval('.sty[aria-checked=true]', b => b.map(x => x.dataset.id)), ['pixel']);
    await g.page.keyboard.press('Escape');
    assert.equal(await g.page.isVisible('#pause'), true, 'Escape goes back to the menu');
    await g.page.tap('#resume');
    await g.play(1500);
    // every style collides with the same shapes, so the pile doesn't shift (a settled pile still creeps a hair on its own)
    const after = await g.page.evaluate(() => window.__fs.balls());
    const moved = Math.max(...before.map((b, i) => Math.hypot(b.x - after[i].x, b.y - after[i].y)));
    assert.ok(moved < 2, `a fruit moved ${moved.toFixed(2)} units when the style changed`);
    assert.deepEqual(after.map(b => b.parts.length), before.map(b => b.parts.length), 'same shapes');
    await g.reload();
    assert.equal(await g.page.evaluate(() => window.__fs.style.id), 'pixel', 'still pixel next time');
    assert.deepEqual(g.errors, []);
    await g.close();
  });

  test('the store\'s Fruit section is drawn before it opens, so its pictures never flash in', async () => {
    const g = await openGame();  // a fresh browser: nothing cached
    // every style's picture is fetched as the game starts, and its row drawn from it, all while the page is hidden
    await g.eventually(() => Object.values(window.__fs.STYLES).every(s => !s.img || s.ready), null, 10000);
    await g.play(100);
    const drawn = () => g.page.$$eval('.sty canvas', cs => cs.map(c => {
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0;
      for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n++;
      return n / (c.width * c.height);
    }));
    assert.equal(await g.page.isVisible('#store'), false);
    const before = await drawn();
    assert.equal(before.length, 6, 'a card for each style, made ahead');
    for (const f of before) assert.ok(f > .3, `a card's picture is drawn before the page opens (${(f * 100).toFixed(0)}% painted)`);
    // opening the page shows those same rows: nothing is made or drawn again
    await g.page.evaluate(() => { for (const c of document.querySelectorAll('.sty canvas')) c.dataset.was = '1'; });
    await g.page.tap('#pauseB');
    await g.page.tap('#oStore');
    assert.ok(await g.page.$$eval('.sty canvas', cs => cs.every(c => c.dataset.was === '1')), 'the same cards, not new ones');
    await g.page.tap('.sty[data-id=gems]');
    assert.ok(await g.page.$$eval('.sty canvas', cs => cs.every(c => c.dataset.was === '1')), 'picking a style keeps them too');
    assert.deepEqual(g.errors, []);
    await g.close();
  });

  test('two pumpkins make a mega splash', async () => {
    const g = await openGame();
    await g.page.evaluate(() => { const f = window.__fs; f.clear(); f.spawn(f.MAX, 190, f.JH - 116, 0); f.spawn(f.MAX, 190, f.JH - 340, 0); });
    await g.play(1500);
    const s = await g.state();
    assert.equal(s.n, 0, 'both pumpkins burst');
    assert.ok(s.score >= 1000);
    await g.close();
  });
});
