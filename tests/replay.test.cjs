// Instant replay: your last two drops are always kept (a wait with nothing moving cut short), and the camera turns them
// into a GIF or WebP to share.
// Saving goes through a stand-in for the platform's downloads capability (fake-downloads.cjs); every file the game
// offers is decoded here with the browser's own ImageDecoder, so these tests check the real file.
const { test, describe, after } = require('node:test');
const assert = require('node:assert/strict');
const { openGame, closeBrowser } = require('./helpers.cjs');
const { describeImage } = require('./fake-downloads.cjs');
const fs = require('fs');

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
  test('the replay keeps your last two drops, from just before the one before last, 15 frames a second', async () => {
    const g = await openGame();
    assert.equal(await g.page.evaluate(() => document.getElementById('clipB').disabled), true, 'nothing to show yet');
    await playFor(g, 1);
    assert.equal(await g.page.evaluate(() => document.getElementById('clipB').disabled), false, 'the camera is ready after a moment');
    for (const x of [100, 280, 190]) {
      await g.tapWorld(x, 200);
      await g.page.waitForTimeout(1200);
    }
    const c = await clipOf(g);
    assert.equal(c.drops.length, 2, 'the last two drops');
    const lead = c.drops[0] - c.ts[0];
    assert.ok(lead > 0.4 && lead < 0.7, `starts ${lead.toFixed(2)}s before the drop before last`);
    const gaps = c.ts.slice(1).map((t, i) => t - c.ts[i]).sort((a, b) => a - b),
      fps = 1 / gaps[gaps.length >> 1];
    assert.ok(fps > 13 && fps < 15.5, `${fps.toFixed(1)} frames a second`);
    assert.ok(c.cost < 10, `each frame kept costs ${c.cost.toFixed(2)}ms`);
    assert.deepEqual(g.errors, []);
    await g.close();
  });

  test('a wait with nothing moving is cut to a moment before the next drop', async () => {
    const g = await openGame();
    // a lime, which lies still once it lands: a blueberry dropped alone can seem to stop, then roll on half its width a
    // moment later, and the replay rightly keeps that (too little was cut in 2 of 6 tries with a blueberry, 0 of 6 here)
    await g.page.evaluate(() => { const f = window.__fs; f.held = f.tier('Lime'); });
    await g.tapWorld(190, 200);
    // the jar settles, then sits still for a few seconds
    await g.page.waitForFunction(() => window.__fs.clip.idle >= 8, null, { timeout: 15000 });
    await g.page.waitForTimeout(3000);
    const c = await clipOf(g);
    assert.ok(c.idle <= 0.6 * 15 + 1, `${c.idle} frames of the wait kept`);
    assert.ok(c.span - c.dur > 2.5, `plays ${c.dur.toFixed(1)}s of ${c.span.toFixed(1)}s`);
    // the next drop: the moment before it stays, as its lead-in
    await g.tapWorld(100, 200);
    await g.page.waitForTimeout(400);
    const d = await clipOf(g),
      drop = d.drops[d.drops.length - 1],
      before = d.ts.filter(t => t < drop && t > drop - 0.7).length;
    assert.ok(before >= 7, `${before} frames of the lead-in`);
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
    assert.ok((await clipOf(g)).last > a.last, 'recording carries on');
    await g.close();
  });

  test('a new game starts a fresh replay', async () => {
    const g = await openGame();
    await playFor(g, 1.5);
    await g.page.tap('#pauseB');
    const t0 = await g.page.evaluate(() => window.__fs.time); // the game's clock stands still while paused
    await g.page.tap('#oRestart'); await g.page.tap('#oRestartYes');
    const c = await clipOf(g);
    assert.ok(c.ts.every(t => t > t0), `${c.ts.filter(t => t <= t0).length} frames left from the last game`);
    assert.equal(await g.page.evaluate(() => document.getElementById('clipB').disabled), c.n < 8, 'the camera waits for new footage');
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
    const last = (await clipOf(g)).last;
    await g.page.waitForTimeout(300);
    assert.equal((await clipOf(g)).last, last, 'nothing is recorded while it is open');
    await g.page.tap('#clipBack');
    assert.equal((await g.state()).paused, false);
    await g.page.waitForTimeout(500);
    assert.ok((await clipOf(g)).last > last, 'recording carries on');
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
    const want = (c.dur + 1 / 15 + 0.5) * 1000;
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
    const want = (c.dur + 1 / 15 + 0.5) * 1000;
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

  test('inside Claude without file saving, the replay is still made and shown, with how to keep it', async () => {
    for (const downloads of ['none']) {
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

describe('saving on a plain web page (as on GitHub Pages)', () => {
  // the share sheet's file, decoded in the page
  const sharedFile = g => g.page.evaluate(async src => {
    const describe = (0, eval)('(' + src + ')'), f = window.__shared[0];
    return { name: f.name, type: f.type, size: f.size, ...(await describe(f, f.type)), pix: null };
  }, describeImage.toString());

  test('on a computer, Save GIF and Save WebP download the files (even where the browser could share)', async () => {
    const g = await openGame({ device: 'Desktop Chrome', viewport: { width: 1280, height: 800 }, start: false, share: 'ok' });
    await g.page.click('#play');
    await busyJar(g);
    await playFor(g, 2);
    await g.page.click('#clipB');
    await g.page.waitForFunction(() => window.__fs.clip.open);
    assert.equal(await g.page.textContent('#clipGif'), 'Save GIF');
    for (const [btn, ext, head] of [['#clipGif', 'gif', 'GIF89a'], ['#clipWebp', 'webp', 'RIFF']]) {
      const [dl] = await Promise.all([g.page.waitForEvent('download', { timeout: 30000 }), g.page.click(btn)]);
      assert.match(dl.suggestedFilename(), new RegExp(`^fruit-smiles-\\d+\\.${ext}$`));
      const bytes = fs.readFileSync(await dl.path());
      assert.equal(bytes.subarray(0, head.length).toString('latin1'), head, `a real ${ext} file`);
      if (ext === 'webp') assert.equal(bytes.subarray(8, 12).toString('latin1'), 'WEBP');
      assert.ok(bytes.length > 2000, `${bytes.length} bytes`);
      await g.page.waitForFunction(() => /Saved!/.test(document.getElementById('clipMsg').textContent));
    }
    assert.equal(await g.page.evaluate(() => window.__shareCalls), 0, 'no share sheet on a computer');
    await g.close();
  });

  test('on a phone, Save GIF opens the share sheet with the GIF', async () => {
    const g = await openGame({ share: 'ok' });
    await busyJar(g);
    await playFor(g, 2);
    await openReplay(g);
    assert.equal(await g.page.textContent('#clipGif'), 'Save GIF');
    await g.page.tap('#clipGif');
    await g.page.waitForFunction(() => window.__shared.length === 1, null, { timeout: 30000 });
    const f = await sharedFile(g);
    assert.match(f.name, /^fruit-smiles-\d+\.gif$/);
    assert.equal(f.type, 'image/gif');
    assert.ok(f.frames >= 8 && f.w === 240, JSON.stringify({ frames: f.frames, w: f.w }));
    await g.page.waitForFunction(() => /Shared!/.test(document.getElementById('clipMsg').textContent));
    await g.close();
  });

  test('closing the share sheet says it was not saved', async () => {
    const g = await openGame({ share: 'cancel' });
    await playFor(g, 1);
    await openReplay(g);
    await g.page.tap('#clipGif');
    await g.page.waitForFunction(() => document.getElementById('clipMsg').textContent === 'Not saved.', null, { timeout: 30000 });
    assert.equal(await g.page.evaluate(() => window.__shareCalls), 1);
    await g.close();
  });

  test('if the phone wants a fresh tap before sharing, it asks for one, and the next tap shares at once', async () => {
    const g = await openGame({ share: 'needsTap' });
    await playFor(g, 1);
    await openReplay(g);
    await g.page.tap('#clipGif');
    await g.page.waitForFunction(() => /Tap Save GIF again/.test(document.getElementById('clipMsg').textContent), null, { timeout: 30000 });
    assert.equal(await g.page.evaluate(() => window.__shared.length), 0);
    await g.page.tap('#clipGif');
    await g.page.waitForFunction(() => window.__shared.length === 1, null, { timeout: 5000 });
    assert.equal((await clipOf(g)).made, 1, 'the GIF was made once: the second tap only shares it');
    await g.close();
  });

  test('a phone that cannot share files downloads the replay instead', async () => {
    const g = await openGame();
    await playFor(g, 1);
    await openReplay(g);
    const [dl] = await Promise.all([g.page.waitForEvent('download', { timeout: 30000 }), g.page.tap('#clipGif')]);
    assert.match(dl.suggestedFilename(), /^fruit-smiles-\d+\.gif$/);
    await g.close();
  });
});

describe('the camera button', () => {
  test('sits at the right end of the top bar, beside the score, on phones and wide screens', async () => {
    for (const o of [{}, { viewport: { width: 360, height: 640 } }, { device: 'Desktop Chrome', viewport: { width: 1440, height: 900 }, start: false }, { viewport: { width: 844, height: 390 } }]) {
      const g = await openGame(o);
      if (o.start === false) await g.page.click('#play');
      const cam = await box(g, '#clipB'), score = await box(g, '#tScore'), menu = await box(g, '#pauseB'), W = await g.page.evaluate(() => innerWidth);
      const at = `${JSON.stringify(o)}: camera ${JSON.stringify(cam)}, score ${JSON.stringify(score)}`;
      assert.ok(Math.abs(cam.top - score.top) < 1 && Math.abs(cam.bottom - score.bottom) < 1, 'in the top row: ' + at);
      assert.ok(Math.abs(cam.left - score.right - 8) < 1.5, 'just right of the score: ' + at);
      assert.ok(Math.abs((cam.right - cam.left) - (menu.right - menu.left)) < 1, 'as wide as the menu: ' + at);
      assert.ok(cam.right <= W && cam.top >= 0, 'on screen: ' + at);
      const hit = await g.page.evaluate(c => { const e = document.elementFromPoint((c.left + c.right) / 2, (c.top + c.bottom) / 2); return e && e.closest('button') ? e.closest('button').id : ''; }, cam);
      assert.equal(hit, 'clipB', at);
      await g.close();
    }
  });
});

describe('power-ups in the replay', () => {
  // what a kept frame shows inside a badge's box: white (the badge), dark ink (its icon and name), each as a share
  const inBadge = (g, i, b) => g.page.evaluate(([i, b]) => {
    const d = window.__fs.clipCanvas(i).getContext('2d').getImageData(b.x, b.y, b.w, b.h).data, n = b.w * b.h;
    let white = 0, icon = 0, name = 0;
    for (let y = 0, j = 0; y < b.h; y++) for (let x = 0; x < b.w; x++, j += 4) {
      const [r, gg, bl] = [d[j], d[j + 1], d[j + 2]];
      if (r > 238 && gg > 238 && bl > 238) white++;
      else if (r < 90 && gg < 100 && bl < 140) { if (x >= 6 && x < 32) icon++; else if (x >= 34) name++; }
    }
    return { white: white / n, icon, name };
  }, [i, b]);
  const frameAt = (c, t) => c.ts.findIndex(x => x >= t);
  // how wide the badge is drawn in frame i: the span of pixels along its middle that differ from frame `ref`
  const badgeWidth = (g, i, ref, b) => g.page.evaluate(([i, ref, b]) => {
    const row = k => window.__fs.clipCanvas(k).getContext('2d').getImageData(0, b.y + (b.h >> 1) - 2, 240, 5).data;
    const d = row(i), r = row(ref);
    let lo = 1e9, hi = -1;
    for (let j = 0; j < d.length; j += 4) if (Math.abs(d[j] - r[j]) + Math.abs(d[j + 1] - r[j + 1]) + Math.abs(d[j + 2] - r[j + 2]) > 24) { const x = (j / 4) % 240; lo = Math.min(lo, x); hi = Math.max(hi, x); }
    return hi < 0 ? 0 : hi - lo + 1;
  }, [i, ref, b]);

  test('a power-up used while recording shows its icon and name: it pops in, holds, then fades', async () => {
    const g = await openGame();
    await g.page.evaluate(() => window.__fs.give('shake'));
    await playFor(g, 1);
    await g.page.tap('#p_shake');
    await g.page.waitForTimeout(2300);
    const c = await clipOf(g), use = c.events[0], b = await g.page.evaluate(() => window.__fs.clipBadgeBox('shake'));
    assert.deepEqual(c.events.map(e => e.k), ['shake']);
    const before = await inBadge(g, frameAt(c, use.t) - 1, b);
    const held = await inBadge(g, frameAt(c, use.t + 0.6), b), gone = await inBadge(g, frameAt(c, use.t + 1.85), b);
    assert.ok(before.white < 0.05, `no badge before: ${JSON.stringify(before)}`);
    assert.ok(held.white > 0.55 && held.icon >= 8 && held.name >= 15, `badge with icon and name: ${JSON.stringify(held)}`);
    // it pops in over a few frames: smaller at first, then a little bigger than its size, then settles
    const ref = frameAt(c, use.t) - 1, widths = [];
    for (let i = frameAt(c, use.t + 0.03); c.ts[i] < use.t + 0.6; i++) widths.push(await badgeWidth(g, i, ref, b));
    const full = await badgeWidth(g, frameAt(c, use.t + 0.6), ref, b);
    assert.ok(widths[0] < full * 0.95 && Math.max(...widths) > full, `it pops in: ${widths} then ${full}`);
    assert.ok(gone.white < 0.05, `then it's gone: ${JSON.stringify(gone)}`);
    await g.close();
  });

  test('every power-up gets its badge, at the moment it takes effect', async () => {
    const g = await openGame();
    await g.page.evaluate(() => { const f = window.__fs; f.clear(); f.noMerge = true; for (let i = 0; i < 6; i++) f.spawn(2 + (i % 3), 50 + i * 56, f.JH - 60, 0); for (const k of ['pop', 'grow', 'swap', 'magnet', 'shake', 'wild', 'undo', 'blend']) f.give(k); });
    await playFor(g, 1);
    const keys = async () => (await clipOf(g)).events.map(e => e.k);
    // the lowest fruit (for the Magnet, the lowest with a twin)
    const fruitAt = twin => g.page.evaluate(twin => { const B = window.__fs.balls().filter(b => b.t >= 0), b = B.filter(b => !twin || B.some(o => o !== b && o.t === b.t)).sort((a, b) => b.y - a.y)[0]; return { x: b.x, y: b.y }; }, twin);
    for (const k of ['pop', 'grow', 'magnet']) {
      await g.page.tap('#p_' + k);
      assert.ok(!(await keys()).includes(k), `${k} armed is not yet used`);
      const f = await fruitAt(k === 'magnet');
      await g.tapWorld(f.x, f.y);
      await g.page.waitForFunction(k => window.__fs.clip.events.some(e => e.k === k), k);
    }
    for (const k of ['swap', 'shake', 'wild']) { await g.page.tap('#p_' + k); await g.page.waitForTimeout(120); }
    await g.page.waitForTimeout(400);
    await g.tapWorld(190, 120); // drop (the rainbow), so there is something to undo
    await g.page.waitForTimeout(500);
    await g.page.tap('#pUndo');
    await g.page.waitForTimeout(400);
    await g.page.tap('#blendB', { force: true }); // it wobbles; a finger can still tap it
    await g.page.waitForTimeout(300);
    assert.deepEqual(await keys(), ['pop', 'grow', 'magnet', 'swap', 'shake', 'wild', 'undo', 'blend']);
    assert.deepEqual(await g.page.evaluate(() => window.__fs.clipIconsReady()), { pop: true, grow: true, swap: true, magnet: true, shake: true, wild: true, undo: true, blend: true, party: true });
    assert.deepEqual(g.errors, []);
    await g.close();
  });

  test('a power-up put away unused shows no badge, and a Rainbow taken back loses its badge', async () => {
    const g = await openGame();
    await g.page.evaluate(() => { const f = window.__fs; f.give('pop'); f.give('wild'); f.spawn(1, 190, 400, 0); });
    await playFor(g, 1);
    await g.page.tap('#p_pop');
    await g.page.tap('#p_pop', { force: true }); // a lit button wobbles
    assert.deepEqual((await clipOf(g)).events, [], 'Pop armed and put away');
    await g.page.tap('#p_wild');
    await g.page.waitForTimeout(600);
    await g.page.tap('#p_wild', { force: true });
    await g.page.waitForTimeout(600);
    const c = await clipOf(g), b = await g.page.evaluate(() => window.__fs.clipBadgeBox('wild'));
    assert.equal(c.events.length, 1);
    assert.ok(c.events[0].end > c.events[0].t, 'the badge was ended');
    assert.ok((await inBadge(g, frameAt(c, c.events[0].t + 0.4), b)).white > 0.55, 'shown while the rainbow was in hand');
    assert.ok((await inBadge(g, c.n - 1, b)).white < 0.05, 'gone once it was taken back');
    await g.close();
  });
});
