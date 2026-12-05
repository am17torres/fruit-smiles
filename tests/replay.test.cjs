// Instant replay: the last 5 seconds of play are always kept, and the camera turns them into a GIF or WebP to share.
// Saving goes through a stand-in for the platform's downloads capability (fake-downloads.cjs); every file the game
// offers is decoded here with the browser's own ImageDecoder, so these tests check the real file.
const { test, describe, after } = require('node:test');
const assert = require('node:assert/strict');
const { openGame, closeBrowser } = require('./helpers.cjs');
const { describeImage } = require('./fake-downloads.cjs');

after(closeBrowser);

const clipOf = g => g.page.evaluate(() => window.__fs.clip);
// on screen as far as the layout goes (a [hidden] attribute that a style overrides still shows)
const visible = (g, sel) => g.page.evaluate(s => { const e = document.querySelector(s); return !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden'; }, sel);
const box = (g, sel) => g.page.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right }; }, sel);
// play until the replay holds at least `secs` seconds
const playFor = (g, secs) => g.page.waitForFunction(s => window.__fs.clip.span >= s, secs, { timeout: 15000 });
async function openReplay(g) {
  await g.page.tap('#clipB');
  await g.page.waitForFunction(() => window.__fs.clip.open);
}
// drop a few fruit (and a pumpkin, sitting at the bottom) so the replay has something to show
const busyJar = g => g.page.evaluate(() => { const f = window.__fs; f.clear(); f.spawn(f.MAX, 190, f.JH - 120, 0); for (let i = 0; i < 8; i++) f.spawn(i % 5, 40 + i * 40, 60 + (i % 3) * 40); });
// the n-th file the game offered, decoded; plus how far its last frame is from the last frame kept, and the colour at one spot
async function savedFile(g, i, at) {
  await g.page.waitForFunction(n => window.__saved.length > n, i, { timeout: 30000 });
  return g.page.evaluate(async ([i, src, at]) => {
    const describe = (0, eval)('(' + src + ')'), s = window.__saved[i];
    const d = await describe(s.blob, s.blob.type);
    const kept = window.__fs.clipCanvas(-1).getContext('2d').getImageData(0, 0, d.w, d.h).data;
    let err = 0;
    for (let j = 0; j < kept.length; j += 4) for (let c = 0; c < 3; c++) err += Math.abs(kept[j + c] - d.pix[j + c]);
    const k = (Math.round(at.y) * d.w + Math.round(at.x)) * 4;
    return { name: s.filename, size: s.blob.size, type: d.type, w: d.w, h: d.h, frames: d.frames, forever: d.loop === Infinity, ms: d.ms, err: err / (kept.length / 4 * 3), spot: d.pix.slice(k, k + 3) };
  }, [i, describeImage.toString(), at]);
}

describe('recording', () => {
  test('the last 5 seconds of play are always kept, 15 frames a second, and no more', async () => {
    const g = await openGame();
    assert.equal(await g.page.evaluate(() => document.getElementById('clipB').disabled), true, 'nothing to show yet');
    await playFor(g, 1);
    assert.equal(await g.page.evaluate(() => document.getElementById('clipB').disabled), false, 'the camera is ready after a moment');
    await playFor(g, 4.9);
    await g.page.waitForTimeout(1500);
    const c = await clipOf(g);
    assert.ok(c.span <= 5 && c.span > 4.7, `holds ${c.span.toFixed(2)}s`);
    const fps = (c.n - 1) / c.span;
    assert.ok(fps > 13 && fps < 15.5, `${fps.toFixed(1)} frames a second`);
    assert.ok(c.cost < 10, `each frame kept costs ${c.cost.toFixed(2)}ms`);
    assert.deepEqual(g.errors, []);
    await g.close();
  });

  test('pausing does not eat into the replay', async () => {
    const g = await openGame();
    await playFor(g, 1.5);
    await g.page.tap('#pauseB');
    const a = await clipOf(g);
    await g.page.waitForTimeout(2000);
    const b = await clipOf(g);
    assert.equal(b.n, a.n);
    assert.equal(b.last, a.last);
    await g.page.tap('#resume');
    await g.page.waitForTimeout(600);
    assert.ok((await clipOf(g)).n > a.n, 'recording carries on');
    await g.close();
  });

  test('a new game starts a fresh replay', async () => {
    const g = await openGame();
    await playFor(g, 1.5);
    await g.page.tap('#pauseB');
    await g.page.tap('#oRestart');
    const c = await clipOf(g);
    assert.ok(c.n < 8, `${c.n} frames left from the last game`);
    assert.equal(await g.page.evaluate(() => document.getElementById('clipB').disabled), true);
    await g.close();
  });

  test('at game over the replay keeps the final moments, not the jar sitting still', async () => {
    const g = await openGame({ downloads: 'ok' });
    await busyJar(g);
    await playFor(g, 2);
    await g.page.evaluate(() => window.__fs.gameOver());
    await g.page.waitForTimeout(3500);
    const c = await clipOf(g);
    assert.ok(c.last <= c.overT + 1.25 && c.last > c.overT, `last frame ${(c.last - c.overT).toFixed(2)}s after the end`);
    assert.equal(await visible(g, '#over'), true);
    assert.equal(await visible(g, '#oClip'), true);
    await g.page.tap('#oClip');
    await g.page.waitForFunction(() => window.__fs.clip.open);
    await g.page.tap('#clipBack');
    assert.equal(await visible(g, '#clip'), false);
    assert.equal(await visible(g, '#over'), true, 'back to the game-over card');
    await g.close();
  });

  test('the replay follows the light and dark themes', async () => {
    for (const [scheme, sky] of [['light', [0x3e, 0xc3, 0xf0]], ['dark', [0x0a, 0x18, 0x38]]]) {
      const g = await openGame({ colorScheme: scheme });
      await playFor(g, 0.5);
      const px = await g.page.evaluate(() => Array.from(window.__fs.clipCanvas(-1).getContext('2d').getImageData(3, 3, 1, 1).data));
      assert.ok(px.slice(0, 3).every((v, i) => Math.abs(v - sky[i]) < 12), `${scheme}: sky ${px} vs ${sky}`);
      await g.close();
    }
  });
});

describe('the replay screen', () => {
  test('the camera pauses the game and plays the replay back; Back carries on', async () => {
    const g = await openGame();
    await busyJar(g);
    await playFor(g, 1.5);
    await openReplay(g);
    const s = await g.state();
    assert.equal(s.paused, true);
    assert.equal(await visible(g, '#pause'), false, 'no pause menu over it');
    assert.equal(await visible(g, '#clipC'), true);
    const balls = () => g.page.evaluate(() => JSON.stringify(window.__fs.balls().map(b => [b.x.toFixed(2), b.y.toFixed(2)])));
    const sig = () => g.page.evaluate(() => { const d = document.getElementById('clipC').getContext('2d').getImageData(0, 0, 240, 380).data; let h = 0; for (let i = 0; i < d.length; i += 97) h = (h * 31 + d[i]) | 0; return h; });
    const b0 = await balls(), p0 = await sig();
    await g.page.waitForTimeout(500);
    assert.equal(await balls(), b0, 'the fruit wait');
    assert.notEqual(await sig(), p0, 'the replay moves');
    const n = (await clipOf(g)).n;
    await g.page.waitForTimeout(300);
    assert.equal((await clipOf(g)).n, n, 'nothing is recorded while it is open');
    await g.page.tap('#clipBack');
    assert.equal((await g.state()).paused, false);
    await g.page.waitForTimeout(500);
    assert.ok((await clipOf(g)).n > n || (await clipOf(g)).span > 1.5);
    assert.deepEqual(g.errors, []);
    await g.close();
  });

  test('Escape closes the replay, and keys do not play behind it', async () => {
    const g = await openGame({ device: 'Desktop Chrome', viewport: { width: 1280, height: 800 }, start: false });
    await g.page.click('#play');
    await playFor(g, 1);
    await g.page.click('#clipB');
    await g.page.waitForFunction(() => window.__fs.clip.open);
    const n = (await g.state()).n;
    await g.page.keyboard.press(' ');
    await g.page.keyboard.press('z');
    await g.page.waitForTimeout(300);
    assert.equal((await g.state()).n, n, 'no fruit dropped');
    await g.page.keyboard.press('Escape');
    assert.equal(await visible(g, '#clip'), false);
    assert.equal((await g.state()).paused, false);
    await g.close();
  });

  test('the replay screen fits a phone and a short laptop window', async () => {
    for (const o of [{ viewport: { width: 390, height: 664 } }, { viewport: { width: 360, height: 560 } }, { device: 'Desktop Chrome', viewport: { width: 1200, height: 609 }, start: false }]) {
      const g = await openGame(o);
      if (o.start === false) await g.page.click('#play');
      await playFor(g, 1);
      await g.page.evaluate(() => document.getElementById('clipB').click());
      await g.page.waitForTimeout(500);
      const c = await box(g, '#clip .card'), back = await box(g, '#clipBack'), h = o.viewport.height;
      assert.ok(c.top >= 0 && back.bottom <= h, `${JSON.stringify(o.viewport)}: card ${c.top}..${c.bottom}, Back ends ${back.bottom}`);
      await g.close();
    }
  });
});

describe('saving', () => {
  test('Save GIF makes a looping GIF of the replay and offers it to save', async () => {
    const g = await openGame({ downloads: 'ok' });
    await busyJar(g);
    await playFor(g, 2.5);
    await openReplay(g);
    const c = await clipOf(g);
    const pumpkin = await g.page.evaluate(() => { const f = window.__fs, b = f.balls().find(b => b.t === f.MAX); return f.toClip(b.x, b.y); });
    await g.page.tap('#clipGif');
    const f = await savedFile(g, 0, pumpkin);
    assert.match(f.name, /^fruit-smiles-\d+\.gif$/);
    assert.equal(f.type, 'image/gif');
    assert.deepEqual([f.w, f.h], [c.W, c.H]);
    assert.ok(f.frames >= 2 && f.frames <= c.n, `${f.frames} frames of ${c.n}`);
    assert.equal(f.forever, true, 'it loops');
    const want = (c.span + 1 / 15 + 0.5) * 1000;
    assert.ok(Math.abs(f.ms - want) < 40, `runs ${f.ms}ms, want ${want.toFixed(0)}`);
    assert.ok(f.err < 4, `colours off by ${f.err.toFixed(2)} on average`);
    assert.ok(f.spot[0] > 150 && f.spot[0] > f.spot[1] && f.spot[1] > f.spot[2], `the pumpkin is where it should be: ${f.spot}`);
    assert.match(await g.page.textContent('#clipMsg'), /Saved/);
    assert.equal(await visible(g, '#clipImg'), true, 'the preview is now the file itself');
    assert.equal(await visible(g, '#clipC'), false);
    assert.match(await g.page.getAttribute('#clipImg', 'src'), /^blob:/);
    // saving again offers the same file, without making it again
    await g.page.tap('#clipGif');
    await g.page.waitForFunction(() => window.__saved.length === 2);
    assert.equal((await clipOf(g)).made, 1);
    assert.deepEqual(g.errors, []);
    await g.close();
  });

  test('Save WebP makes a looping WebP of the replay', async () => {
    const g = await openGame({ downloads: 'ok' });
    await busyJar(g);
    await playFor(g, 2);
    await openReplay(g);
    const c = await clipOf(g);
    assert.equal(c.webp, true);
    const pumpkin = await g.page.evaluate(() => { const f = window.__fs, b = f.balls().find(b => b.t === f.MAX); return f.toClip(b.x, b.y); });
    await g.page.tap('#clipWebp');
    const f = await savedFile(g, 0, pumpkin);
    assert.match(f.name, /^fruit-smiles-\d+\.webp$/);
    assert.equal(f.type, 'image/webp');
    assert.deepEqual([f.w, f.h], [c.W, c.H]);
    assert.ok(f.frames >= 2 && f.frames <= c.n, `${f.frames} frames of ${c.n}`);
    assert.equal(f.forever, true, 'it loops');
    const want = (c.span + 1 / 15 + 0.5) * 1000;
    assert.ok(Math.abs(f.ms - want) < 40, `runs ${f.ms}ms, want ${want.toFixed(0)}`);
    assert.ok(f.err < 6, `colours off by ${f.err.toFixed(2)} on average`);
    assert.ok(f.spot[0] > 150 && f.spot[0] > f.spot[1] && f.spot[1] > f.spot[2], `the pumpkin is where it should be: ${f.spot}`);
    assert.deepEqual(g.errors, []);
    await g.close();
  });

  test('if the player declines the save, the game says so and they can try again', async () => {
    const g = await openGame({ downloads: 'decline' });
    await playFor(g, 1);
    await openReplay(g);
    await g.page.tap('#clipGif');
    await g.page.waitForFunction(() => window.__offers === 1 && !window.__fs.clip.busy);
    assert.equal(await g.page.textContent('#clipMsg'), 'Not saved.');
    assert.equal(await g.page.evaluate(() => document.getElementById('clipGif').disabled), false);
    await g.close();
  });

  test('where saving files is not available, the replay is still made and shown, with how to keep it', async () => {
    for (const downloads of ['none', undefined]) {
      const g = await openGame({ downloads });
      await g.page.waitForFunction(() => window.__fs.clip.dl !== 'pending');
      await playFor(g, 1);
      await openReplay(g);
      assert.equal(await g.page.textContent('#clipGif'), 'Make GIF');
      await g.page.tap('#clipGif');
      await g.page.waitForFunction(() => !document.getElementById('clipImg').hidden);
      assert.match(await g.page.getAttribute('#clipImg', 'src'), /^blob:/);
      assert.match(await g.page.textContent('#clipMsg'), /Press and hold/);
      const ok = await g.page.evaluate(() => new Promise(r => { const i = document.getElementById('clipImg'); i.decode().then(() => r(i.naturalWidth), () => r(0)); }));
      assert.equal(ok, 240, 'the image shows');
      await g.close();
    }
  });

  test('where the browser cannot make WebP (as on an iPhone), only GIF is offered', async () => {
    const g = await openGame({ downloads: 'ok', noWebp: true });
    await playFor(g, 1);
    await openReplay(g);
    assert.equal(await visible(g, '#clipWebp'), false);
    const gif = await box(g, '#clipGif'), card = await box(g, '#clip .card');
    assert.ok(gif.right - gif.left > (card.right - card.left) * 0.7, 'Save GIF takes the whole row');
    await g.close();
  });
});

describe('the camera button', () => {
  test('sits above the fruit guide, clear of the top bar, on phones and wide screens', async () => {
    for (const o of [{}, { viewport: { width: 360, height: 640 } }, { device: 'Desktop Chrome', viewport: { width: 1440, height: 900 }, start: false }]) {
      const g = await openGame(o);
      const cam = await box(g, '#clipB'), q = await box(g, '#legQ'), bar = await box(g, '#top');
      assert.ok(Math.abs(cam.left - q.left) < 1 && cam.bottom <= q.top - 6, `${JSON.stringify(o)}: camera ${JSON.stringify(cam)}, guide ${JSON.stringify(q)}`);
      assert.ok(cam.top >= bar.bottom + 4 && cam.left >= 0, 'below the top bar, on screen');
      await g.close();
    }
  });

  test('on a short, wide window it sits beside the fruit guide instead', async () => {
    const g = await openGame({ viewport: { width: 844, height: 390 } });
    const cam = await box(g, '#clipB'), q = await box(g, '#legQ'), bar = await box(g, '#top');
    assert.ok(cam.right <= q.left - 6 && Math.abs(cam.top - q.top) < 1, `camera ${JSON.stringify(cam)}, guide ${JSON.stringify(q)}`);
    assert.ok(cam.top >= bar.bottom && cam.left >= 0);
    await g.close();
  });
});
