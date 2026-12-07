// Fruit Smiles test suite.  Run:  npm test
const { test, describe, after } = require('node:test');
const assert = require('node:assert/strict');
const { openGame, closeBrowser } = require('./helpers.cjs');

after(closeBrowser);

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

describe('audio', () => {
  test('a fresh load plays the first song at the starting volume, with effects on', async () => {
    const g = await openGame();
    const s = await g.state();
    assert.equal(s.musicOn, true);
    assert.equal(s.track, 'sunday-orchard-combo');
    assert.equal(s.vol, 80);
    assert.equal(s.muted, false);
    assert.ok(await g.peakLevel() > AUDIBLE, 'music should be audible');
    await g.page.tap('#pauseB');
    assert.equal(await g.page.textContent('#oSfx'), 'Effects on');
    assert.equal(await g.page.isVisible('[data-kind=music][data-id=none]'), false);
    assert.deepEqual(g.errors, []);
    await g.close();
  });

  test('with music on, pressing Play starts music you can hear', async () => {
    const g = await openGame();
    const s = await g.state();
    assert.equal(s.acState, 'running');
    assert.equal(s.musOn, true);
    assert.ok(await g.peakLevel() > AUDIBLE, 'music should be audible');
    assert.deepEqual(g.errors, []);
    await g.close();
  });

  test('the Store sells six soundtracks with their covers; picking one plays it there and in the game, and is remembered', async () => {
    const g = await openGame();
    await g.page.tap('#pauseB');
    await g.page.tap('#oStore');
    const ids = await g.page.$$eval('[data-kind=music]', bs => bs.map(b => b.dataset.id));
    assert.deepEqual(ids, ['sunday-orchard-combo', 'pockets-of-sunlight', 'citrus-cascade', 'where-gems-breathe', 'citrus-creases', 'midday-market-rush']);
    await g.page.waitForFunction(() => [...document.querySelectorAll('[data-kind=music] img')].every(i => i.complete && i.naturalWidth > 0));
    await g.page.tap('[data-kind=music][data-id=midday-market-rush]');
    assert.equal(await g.page.getAttribute('[data-kind=music][data-id=midday-market-rush]', 'aria-pressed'), 'true');
    assert.equal(await g.page.textContent('[data-kind=music][data-id=midday-market-rush] em'), 'Using');
    assert.equal(await g.page.getAttribute('[data-kind=music][data-id=sunday-orchard-combo]', 'aria-pressed'), 'false');
    assert.ok(await g.peakLevel() > AUDIBLE, 'it plays in the Store, so you can hear what you picked');
    await g.page.tap('#shopClose');
    assert.ok(await g.peakLevel() > AUDIBLE, 'and keeps playing in the pause menu');
    await g.page.tap('#resume');
    assert.ok(await g.peakLevel() > AUDIBLE, 'music should be audible');
    const s = await g.state();
    assert.equal(s.track, 'midday-market-rush');
    assert.equal(s.musicOn, true);
    assert.ok(s.musAt > 0, 'the song is playing');
    await g.reload();
    await g.page.tap('#play');
    await g.page.waitForFunction(() => window.__fs.s.playing);
    assert.equal((await g.state()).track, 'midday-market-rush', 'remembered');
    assert.deepEqual(g.errors, []);
    await g.close();
  });

  test('one volume slider sets the level of the music and the sound effects, and is remembered', async () => {
    const g = await openGame();
    const loud = await g.peakLevel();
    await g.page.tap('#pauseB');
    assert.equal(await g.page.inputValue('#oVol'), '80');
    await g.page.fill('#oVol', '30');
    await g.page.waitForTimeout(300);
    const quiet = await g.peakLevel();
    assert.ok(quiet > SILENT && quiet < loud * 0.4, `quieter music, heard right there in the pause menu (${quiet} against ${loud})`);
    await g.page.tap('#resume');
    await g.page.tap('#pauseB');
    await g.page.fill('#oVol', '0');
    await g.page.tap('#resume');
    await g.page.waitForTimeout(300);
    await g.tapWorld(190, 200);
    assert.ok(await g.peakLevel(800) < SILENT, 'at 0, music and the drop are both silent');
    await g.reload();
    await g.page.tap('#play');
    await g.page.waitForFunction(() => window.__fs.s.playing);
    assert.equal((await g.state()).vol, 0, 'remembered');
    await g.close();
  });

  test('music stops while the page is hidden, and carries on from there when it comes back', async () => {
    const g = await openGame();
    await g.page.waitForFunction(() => window.__fs.s.musAt > 1);
    const hide = h => g.page.evaluate(h => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); document.dispatchEvent(new Event('visibilitychange')); }, h);
    await hide(true);
    await g.page.waitForTimeout(900);
    const at = (await g.state()).musAt;
    assert.equal((await g.state()).paused, true, 'the game pauses');
    await g.page.waitForTimeout(500);
    assert.equal((await g.state()).musAt, at, 'the song stopped');
    await hide(false);
    await g.page.waitForFunction(at => window.__fs.s.musAt > at + .3, at);
    assert.ok((await g.state()).musAt < at + 3, 'carried on rather than starting over');
    assert.equal((await g.state()).paused, true, 'still paused, with music playing');
    await g.close();
  });

  test('sound wakes up after the phone interrupts it', async () => {
    const g = await openGame();
    // what iPhone Safari does on an app switch or lock screen: the context goes to the
    // iOS-only 'interrupted' state (not 'suspended'), and stays there until resumed
    await g.page.evaluate(async () => {
      const a = window.__fs.ac, real = a.resume.bind(a);
      await a.suspend();
      Object.defineProperty(a, 'state', { configurable: true, get: () => 'interrupted' });
      a.resume = () => { delete a.state; a.resume = real; return real(); };
    });
    assert.notEqual((await g.state()).acState, 'running');
    await g.tapWorld(190, 200);
    await g.page.waitForTimeout(300);
    assert.equal((await g.state()).acState, 'running');
    assert.ok(await g.peakLevel() > AUDIBLE, 'music should be back');
    await g.close();
  });

  test('music keeps playing while paused, and stops on game over', async () => {
    const g = await openGame();
    await g.page.tap('#pauseB');
    assert.ok(await g.peakLevel() > AUDIBLE, 'playing in the pause menu');
    await g.page.tap('#resume');
    await g.page.evaluate(() => window.__fs.gameOver());
    await g.page.waitForTimeout(1500);
    assert.ok(await g.peakLevel(300) < SILENT, 'quiet on game over');
    await g.close();
  });
});

describe('power-up rewards', () => {
  // counts every flying element during an award and returns the busiest moment
  async function watchFlight(g) {
    return g.page.evaluate(() => new Promise(res => {
      let maxIcons = 0, maxBoxes = 0, bigSparks = 0, iconsInSparks = 0;
      const t0 = performance.now();
      (function look() {
        maxIcons = Math.max(maxIcons, document.querySelectorAll('.fly svg').length);
        maxBoxes = Math.max(maxBoxes, document.querySelectorAll('.fly').length);
        for (const s of document.querySelectorAll('.spark')) {
          if (s.getBoundingClientRect().width > 12 * 1.5) bigSparks++;
          if (s.querySelector('svg')) iconsInSparks++;
        }
        if (performance.now() - t0 < 1200) requestAnimationFrame(look);
        else res({ maxIcons, maxBoxes, bigSparks, iconsInSparks });
      })();
    }));
  }
  const shown = (g, id) => g.page.textContent(`#${id} b`).then(Number);

  test('one reward flies exactly one icon box', async () => {
    const g = await openGame();
    const before = (await g.state()).pw.pop;
    const watching = watchFlight(g);
    await g.withRandom(0, () => window.__fs.setScore(500)); // random 0 -> Pop
    const seen = await watching;
    assert.equal(seen.maxBoxes, 1, 'only one box should fly');
    assert.equal(seen.maxIcons, 1, 'only one icon should fly');
    assert.equal(seen.iconsInSparks, 0, 'the trail must not carry icons');
    assert.equal(seen.bigSparks, 0, 'the trail is small sparkles, not boxes');
    const s = await g.state();
    assert.equal(s.pw.pop, before + 1);
    assert.equal(await shown(g, 'p_pop'), before + 1);
    assert.equal(await g.page.locator('.fly, .spark').count(), 0, 'everything cleaned up');
    await g.close();
  });

  test('the count goes up when the icon lands, not before', async () => {
    const g = await openGame();
    const before = (await g.state()).pw.pop;
    await g.withRandom(0, () => window.__fs.setScore(500));
    assert.equal(await shown(g, 'p_pop'), before, 'not yet');
    await g.page.waitForSelector('.fly');
    await g.page.waitForSelector('.fly', { state: 'detached', timeout: 2000 });
    assert.equal(await shown(g, 'p_pop'), before + 1);
    await g.close();
  });

  test('the whole reward takes under a second', async () => {
    const g = await openGame();
    const t0 = Date.now();
    await g.withRandom(0, () => window.__fs.setScore(500));
    await g.page.waitForSelector('.fly');
    await g.page.waitForSelector('.fly', { state: 'detached', timeout: 2000 });
    assert.ok(Date.now() - t0 < 1000, `took ${Date.now() - t0}ms`);
    await g.close();
  });

  test('two rewards at once fly two icons and add two', async () => {
    const g = await openGame();
    const watching = watchFlight(g);
    await g.withRandom(0.8, () => window.__fs.setScore(1075)); // two rewards in one go
    const seen = await watching;
    assert.equal(seen.maxIcons, 2);
    const pw = (await g.state()).pw;
    assert.equal(Object.values(pw).reduce((a, b) => a + b, 0), 2, JSON.stringify(pw));
    await g.close();
  });

  // the next n rewards, one at a time, in order
  const nextRewards = (g, n) => g.page.evaluate(n => {
    const f = window.__fs, out = [];
    for (let i = 0; i < n; i++) {
      const before = f.s.pw;
      f.setScore(f.s.nextPower);
      const after = f.s.pw;
      out.push(Object.keys(after).find(k => after[k] > before[k]));
    }
    document.querySelectorAll('.fly,.spark').forEach(e => e.remove());
    return out;
  }, n);
  // the next reward, with Math.random giving the rolls listed
  const rewardWithRolls = (g, rolls) => g.page.evaluate(rolls => {
    const f = window.__fs, R = Math.random, q = [...rolls];
    Math.random = () => q.length ? q.shift() : R();
    try { const b = f.s.pw; f.setScore(f.s.nextPower); const a = f.s.pw; return Object.keys(a).find(k => a[k] > b[k]); } finally { Math.random = R; }
  }, rolls);
  const restart = async g => { await g.page.tap('#pauseB'); await g.page.tap('#oRestart'); await g.page.tap('#oRestartYes'); };

  test('a power-up just given is a fifth as likely to come straight back, but still can', async () => {
    const g = await openGame();
    assert.equal(await rewardWithRolls(g, [0]), 'pop', 'a roll of 0 gives the first, Pop');
    // the next roll lands where Pop would be with even chances (the first seventh), but past Pop's shrunken share
    assert.notEqual(await rewardWithRolls(g, [0.1]), 'pop');
    await restart(g);
    assert.equal(await rewardWithRolls(g, [0]), 'pop');
    assert.equal(await rewardWithRolls(g, [0.02]), 'pop', 'inside its smaller share it can still repeat');
    await g.close();
  });

  test('over many games: each power-up about 1 in 7, straight repeats rare, three of a kind uncommon', async () => {
    const g = await openGame();
    const games = [];
    for (let game = 0; game < 300; game++) {
      if (game) await g.page.evaluate(() => document.getElementById('oRestartYes').click());
      games.push(await nextRewards(g, 8));
    }
    const all = games.flat(), share = k => all.filter(x => x === k).length / all.length;
    for (const k of ['pop', 'grow', 'swap', 'magnet', 'shake', 'wild', 'undo']) assert.ok(share(k) > 0.11 && share(k) < 0.18, `${k}: ${(share(k) * 100).toFixed(1)}%`);
    let pairs = 0, same = 0;
    for (const s of games) for (let i = 1; i < s.length; i++) { pairs++; if (s[i] === s[i - 1]) same++; }
    // with even chances a straight repeat is 1 in 7 (14%); a fifth of the weight makes it about 3%
    assert.ok(same / pairs > 0.012 && same / pairs < 0.065, `straight repeats: ${(same / pairs * 100).toFixed(1)}%`);
    const triple = games.map(s => s.slice(0, 6)).filter(s => s.some(k => s.filter(x => x === k).length >= 3)).length / games.length;
    // was 29% of 6-reward games; now about 11%
    assert.ok(triple < 0.2, `three of a kind in ${(triple * 100).toFixed(0)}% of 6-reward games`);
    await g.close();
  });

  test('each game starts with no history', async () => {
    const g = await openGame();
    await nextRewards(g, 3);
    assert.equal((await g.state()).recent.length, 3);
    await restart(g);
    assert.deepEqual((await g.state()).recent, []);
    await g.close();
  });

  test('undoing the drop that earned a reward takes it out of the history too', async () => {
    const g = await openGame();
    await nextRewards(g, 1);
    await g.page.evaluate(() => { const f = window.__fs; f.give('undo'); f.clear(); f.setScore(f.s.nextPower - 1); });
    const s0 = await g.state();
    await g.tapWorld(60, 100); // the drop: what Undo goes back to
    await g.page.waitForTimeout(150);
    await g.page.evaluate(() => { const f = window.__fs; f.spawn(0, 300, f.JH - 15, 0); f.spawn(0, 316, f.JH - 15, 0); }); // a merge that earns the reward
    await g.page.waitForFunction(n => window.__fs.s.recent.length === n + 1, s0.recent.length, { timeout: 3000 });
    await g.page.tap('#pUndo');
    const s = await g.state();
    assert.equal(s.score, s0.score);
    assert.deepEqual(s.recent, s0.recent);
    await g.close();
  });

  test('a reward for a scrolled-off button scrolls the tray to it', async () => {
    const g = await openGame();
    await g.withRandom(0.8, () => window.__fs.setScore(500)); // Rainbow is off to the right
    await g.page.waitForSelector('.fly');
    await g.page.waitForSelector('.fly', { state: 'detached', timeout: 2000 });
    await g.page.waitForTimeout(300);
    const vis = await g.page.evaluate(() => {
      const t = document.getElementById('tray').getBoundingClientRect(), b = document.getElementById('p_wild').getBoundingClientRect();
      return {ok: b.left >= t.left - 1 && b.right <= t.right + 1, t: [t.left, t.right], b: [b.left, b.right]};
    });
    assert.ok(vis.ok, JSON.stringify(vis));
    await g.close();
  });

  test('an Undo reward scrolls the tray back to Undo, at its start', async () => {
    const g = await openGame();
    await g.page.evaluate(() => { const t = document.getElementById('tray'); t.scrollLeft = t.scrollWidth; });
    await g.page.waitForTimeout(200);
    const hidden = await g.page.evaluate(() => document.getElementById('pUndo').getBoundingClientRect().right <= document.getElementById('tray').getBoundingClientRect().left + 10);
    assert.ok(hidden, 'Undo scrolled out of sight first');
    await g.withRandom(0.9, () => window.__fs.setScore(500)); // random 0.9 -> Undo
    await g.page.waitForSelector('.fly');
    await g.page.waitForSelector('.fly', { state: 'detached', timeout: 2000 });
    await g.page.waitForTimeout(300);
    const vis = await g.page.evaluate(() => {
      const t = document.getElementById('tray').getBoundingClientRect(), b = document.getElementById('pUndo').getBoundingClientRect();
      return { ok: b.left >= t.left - 1 && b.right <= t.right + 1, t: [t.left, t.right], b: [b.left, b.right], n: +document.querySelector('#pUndo b').textContent };
    });
    assert.ok(vis.ok, JSON.stringify(vis));
    assert.equal(vis.n, 1);
    await g.close();
  });

  test('reward schedule: 500, then 1075, 1909, 3118', async () => {
    const g = await openGame();
    await g.page.evaluate(() => window.__fs.setScore(499));
    assert.equal((await g.state()).nextPower, 500, 'no reward below 500');
    const steps = [];
    for (const v of [500, 1075, 1909]) {
      await g.page.evaluate(v => window.__fs.setScore(v), v);
      steps.push((await g.state()).nextPower);
    }
    assert.deepEqual(steps, [1075, 1909, 3118]);
    await g.close();
  });

  test('a new game starts with no power-ups', async () => {
    const g = await openGame();
    assert.deepEqual((await g.state()).pw, { pop: 0, grow: 0, swap: 0, magnet: 0, shake: 0, wild: 0, undo: 0, blend: 0, party: 0 });
    const disabled = await g.page.evaluate(() => [...document.querySelectorAll('.pw')].every(b => b.disabled));
    assert.ok(disabled, 'every power-up button starts greyed out');
    await g.close();
  });

  test('the track over the tray fills toward the next reward and says how many points are left', async () => {
    const g = await openGame();
    await g.page.evaluate(() => window.__fs.setScore(250));
    const r = await g.page.evaluate(() => ({ fill: document.getElementById('mFill').style.width, text: document.getElementById('mText').textContent,
      track: document.getElementById('meter').getBoundingClientRect(), tray: document.getElementById('tray').getBoundingClientRect() }));
    assert.equal(r.fill, '50%');
    assert.equal(r.text, '250 points to the next power-up');
    assert.ok(r.track.bottom <= r.tray.top + 1, 'the track sits over the tray');
    await g.close();
  });

  test('on a narrow screen the words get shorter rather than cut off', async () => {
    for (const [viewport, text] of [[{ width: 280, height: 600 }, '250 to go'], [{ width: 390, height: 664 }, '250 points to the next power-up']]) {
      const g = await openGame({ viewport });
      await g.page.evaluate(() => window.__fs.setScore(250));
      const r = await g.page.evaluate(() => { const t = document.getElementById('mText'); return { text: t.textContent, fits: t.scrollWidth <= t.clientWidth }; });
      assert.equal(r.text, text, JSON.stringify(viewport));
      assert.ok(r.fits, JSON.stringify(viewport));
      await g.close();
    }
  });
});

describe('blender', () => {

  test('merging two watermelons makes a pumpkin and unlocks the Blender', async () => {
    const g = await openGame();
    assert.equal(await g.page.isVisible('#blendB'), false, 'hidden at the start');
    await mergeTwoWatermelons(g);
    const s = await g.state();
    assert.equal(s.pw.blend, 1);
    const T = await g.page.evaluate(() => window.__fs.T);
    assert.deepEqual(s.tiers.map(t => T[t][0]), ['Pumpkin'], 'both watermelons became one pumpkin');
    assert.equal(await g.page.isVisible('#blendB'), true);
    await g.close();
  });

  test('just having a watermelon (here grown from a pineapple) does not unlock it', async () => {
    const g = await openGame();
    await g.page.evaluate(() => { const f = window.__fs; f.clear(); f.spawn(f.WM - 1, 190, f.JH - 108, 0); f.give('grow'); });
    await g.page.waitForTimeout(300);
    await g.page.tap('#p_grow');
    await g.tapWorld(190, 560 - 100);
    await g.page.waitForTimeout(300);
    const s = await g.state();
    const T = await g.page.evaluate(() => window.__fs.T);
    assert.deepEqual(s.tiers.map(t => T[t][0]), ['Watermelon'], 'the pineapple became a watermelon');
    assert.equal(s.pw.blend, 0);
    assert.equal(await g.page.isVisible('#blendB'), false);
    await g.close();
  });

  test('blending turns everything but your biggest fruit into a smoothie, scores, and hands control back', async () => {
    const g = await openGame();
    await mergeTwoWatermelons(g);
    await g.page.evaluate(() => { const f = window.__fs; f.spawn(3, 60, f.JH - 32); f.spawn(5, 300, f.JH - 47); f.spawn(2, 190, f.JH - 26); });
    await g.page.waitForTimeout(500);
    const before = await g.state();
    assert.ok(before.n >= 3);
    await g.page.tap('#blendB', { force: true });
    await g.page.waitForTimeout(300);
    assert.equal((await g.state()).blend, true);
    await g.tapWorld(190, 100); // dropping is ignored mid-blend
    await g.page.waitForTimeout(5600);
    const s = await g.state();
    assert.equal(s.blend, false);
    assert.deepEqual(s.tiers, [11], 'only the pumpkin is left');
    assert.ok(s.score > before.score, 'smoothie points were added');
    assert.equal(s.pw.blend, 0);
    assert.equal(await g.page.isVisible('#blendB'), false);
    assert.deepEqual(g.errors, []);
    await g.close();
  });
});

describe('blender demo', () => {
  test('tapping the title 5 times starts a nearly full jar with a Blender ready', async () => {
    const g = await openGame({ start: false });
    for (let i = 0; i < 5; i++) await g.page.tap('#title');
    await g.page.waitForFunction(() => window.__fs.s.playing);
    await g.page.waitForTimeout(1500); // let it settle
    const s = await g.state(), balls = await g.page.evaluate(() => window.__fs.balls());
    assert.ok(s.n >= 12, `only ${s.n} fruit`);
    const top = Math.min(...balls.map(b => b.top));
    assert.ok(top > 0 && top < 130, `pile top is ${top} (line is at 0)`);
    assert.equal(s.pw.blend, 1);
    assert.equal(await g.page.isVisible('#blendB'), true);
    assert.equal(s.over, false);
    await g.close();
  });

  test('the demo jar holds still: nothing merges by itself and it is not game over', async () => {
    const g = await openGame();
    await g.page.evaluate(() => window.__fs.seedDemo());
    await g.page.evaluate(() => window.__fs.seedDemo()); // running it again still gives one Blender
    assert.equal((await g.state()).pw.blend, 1);
    const n0 = (await g.state()).n;
    await g.page.waitForTimeout(3500);
    const s = await g.state();
    assert.equal(s.n, n0, 'no merges');
    assert.equal(s.over, false);
    await g.close();
  });

  test('blending the full demo jar clears it, without touching the best score', async () => {
    const g = await openGame();
    await g.page.evaluate(() => window.__fs.seedDemo());
    await g.page.waitForTimeout(800);
    await g.page.tap('#blendB', { force: true });
    await g.page.waitForFunction(() => window.__fs.s.score > 0, null, { timeout: 8000 }); // the smoothie is scored
    let s = await g.state();
    assert.equal(s.n, 0);
    assert.equal(s.best, 0, 'demo points do not count as a best');
    assert.equal(await g.page.textContent('#best'), '0');
    await g.page.waitForFunction(() => !window.__fs.s.blend, null, { timeout: 8000 });
    s = await g.state();
    assert.equal(s.best, 0);
    assert.equal(await g.page.evaluate(() => localStorage.getItem('fs_best')), null, 'nothing saved');
    assert.deepEqual(g.errors, []);
    await g.close();
  });

  test('once the demo jar is blended, a real game starts and its points count', async () => {
    const g = await openGame({ start: false });
    await g.page.evaluate(() => localStorage.setItem('fs_best', '100'));
    await g.reload();
    for (let i = 0; i < 5; i++) await g.page.tap('#title');
    await g.page.waitForFunction(() => window.__fs.s.playing);
    await g.page.waitForTimeout(800);
    await g.page.tap('#blendB', { force: true });
    await g.page.waitForFunction(() => !window.__fs.s.blend && window.__fs.s.n === 0, null, { timeout: 10000 });
    let s = await g.state();
    assert.equal(s.score, 0, 'the demo points are gone: a fresh game');
    assert.equal(s.best, 100);
    assert.equal(await g.page.evaluate(() => window.__fs.demo), false);
    assert.equal(s.pw.blend, 0);
    // was: a score of 1,968 with the best stuck at 100 for the rest of the game
    await mergePair(g, 9); // 110 points: more than the best of 100
    s = await g.state();
    assert.ok(s.score > 0 && s.best === s.score, JSON.stringify({ score: s.score, best: s.best }));
    assert.equal(await g.page.evaluate(() => localStorage.getItem('fs_best')), String(s.score));
    await g.close();
  });
});

describe('Mega Splash demo', () => {
  test('the #mega-demo link sets up a pumpkin, a watermelon on it and one in your hand: drop it anywhere for a MEGA SPLASH', async () => {
    for (const x of [30, 190, 350]) {
      const g = await openGame({ start: false });
      await g.page.evaluate(() => { location.hash = 'mega-demo'; });
      await g.page.waitForFunction(() => document.getElementById('play').textContent === 'Play Mega Splash demo');
      await g.page.tap('#play');
      await g.page.waitForFunction(() => window.__fs.s.playing);
      await g.page.waitForTimeout(1500);
      let s = await g.state();
      assert.deepEqual([s.tiers[0], s.tiers[s.tiers.length - 1]], [11, 10], 'a pumpkin, then a watermelon');
      assert.ok(s.tiers.slice(1, -1).every(t => t <= 3), 'small fruit beside them, for the shockwave');
      assert.equal(s.held, 10, 'holding a watermelon');
      assert.ok(s.n >= 6, 'with small fruit beside them: ' + s.n);
      await g.page.waitForTimeout(800);
      assert.equal((await g.state()).n, s.n, 'nothing merges by itself');
      assert.equal(s.over, false);
      const p = await g.page.evaluate(x => window.__fs.toScreen(x, 300), x);
      await g.page.touchscreen.tap(p.x, p.y);
      await g.page.waitForFunction(() => window.__fs.s.n === 0 && window.__fs.s.pw.party === 1, null, { timeout: 5000 });
      s = await g.state();
      assert.ok(s.score >= 6000, 'the splash is worth 3,000, doubled by the combo: ' + s.score);
      assert.equal(s.pw.blend, 1, 'a Blender for the watermelons');
      assert.equal(s.pw.party, 1, 'and a Fruit Party for the splash');
      assert.equal(s.best, 0, 'demo points do not count as a best');
      assert.equal(await g.page.evaluate(() => localStorage.getItem('fs_best')), null);
      assert.deepEqual([s.stars, s.bestStars], [1, 0], 'the splash earns a star, but a demo star does not count either');
      assert.equal(await g.page.evaluate(() => localStorage.getItem('fs_record')), null);
      assert.deepEqual(g.errors, []);
      await g.close();
    }
  });

  test('without a demo link, Play is just Play', async () => {
    const g = await openGame({ start: false });
    assert.equal(await g.page.textContent('#play'), 'Play');
    await g.page.evaluate(() => { location.hash = 'mega-demo'; });
    await g.page.waitForFunction(() => document.getElementById('play').textContent !== 'Play');
    await g.page.evaluate(() => { location.hash = ''; });
    await g.page.waitForFunction(() => document.getElementById('play').textContent === 'Play');
    await g.close();
  });
});

// what the jar shows in its middle: the big announcements that take turns there
const stageWatch = (g, ms) => g.page.evaluate(ms => new Promise(res => {
  const seen = [], t0 = performance.now(); let most = 0;
  const tick = () => { const on = window.__fs.texts.filter(t => t.stage && t.on).map(t => t.txt);
    most = Math.max(most, on.length); for (const t of on) if (seen[seen.length - 1] !== t && !seen.includes(t)) seen.push(t);
    if (performance.now() - t0 < ms) requestAnimationFrame(tick); else res({ seen, most }); };
  tick();
}), ms);
const smoothie = t => (t + 1) * (t + 2) * 3; // what a fruit is worth in a smoothie, or to a Mega splash's shockwave

describe('the Blender keeps your biggest fruit', () => {
  test('it floats up in a bubble while the rest is blended, then drops back in: only the rest is scored', async () => {
    const g = await openGame();
    await g.page.evaluate(() => { const f = window.__fs; f.clear(); f.spawn(f.MAX, 190, f.JH - 116, 0); f.spawn(1, 25, f.JH - 25, 0); f.spawn(3, 352, f.JH - 40, 0); f.spawn(5, 50, 120, 0); f.give('blend'); });
    await g.page.waitForTimeout(1500);
    const s0 = await g.state();
    assert.equal(s0.n, 4);
    await g.page.tap('#blendB', { force: true });
    await g.page.waitForTimeout(1300);
    const mid = await g.page.evaluate(() => window.__fs.keep);
    assert.equal(mid.t, 11, 'the pumpkin is the one kept');
    assert.ok(mid.y < 110 && mid.r < mid.R * 0.6, 'up at the top of the jar, shrunk into its bubble: ' + JSON.stringify(mid));
    await g.page.waitForFunction(() => !window.__fs.s.blend, null, { timeout: 9000 });
    let s = await g.state();
    assert.deepEqual(s.tiers, [11]);
    assert.equal(s.score - s0.score, smoothie(1) + smoothie(3) + smoothie(5), 'the smoothie is the other three');
    assert.equal(s.pw.blend, 0);
    await g.page.waitForTimeout(1500);
    const b = (await g.page.evaluate(() => window.__fs.balls()))[0];
    assert.ok(b.y > 400 && Math.abs(b.r - (await g.page.evaluate(() => window.__fs.T[11][1]))) < 1, 'back on the floor at full size: ' + JSON.stringify(b));
    assert.equal(s.over, false);
    assert.deepEqual(g.errors, []);
    await g.close();
  });

  test('with only that one fruit in the jar there is nothing to blend, and the Blender is not used up', async () => {
    const g = await openGame();
    await g.page.evaluate(() => { const f = window.__fs; f.clear(); f.spawn(f.WM, 190, f.JH - 100, 0); f.give('blend'); });
    await g.page.waitForTimeout(500);
    await g.page.tap('#blendB', { force: true });
    await g.page.waitForTimeout(300);
    const s = await g.state();
    assert.equal(s.blend, false);
    assert.equal(s.pw.blend, 1);
    assert.deepEqual(s.tiers, [10]);
    await g.close();
  });
});

describe('MEGA SPLASH', () => {
  // two pumpkins, one about to land on the other, and small fruit around them
  const twoPumpkins = g => g.page.evaluate(() => { const f = window.__fs; f.clear();
    f.spawn(1, 25, f.JH - 25, 0); f.spawn(2, 352, f.JH - 32, 0); f.spawn(4, 30, 150, 0); f.spawn(f.MAX, 190, f.JH - 116, 0); f.spawn(f.MAX, 190, f.JH - 340, 0); });

  test('pays 3,000, its shockwave bursts every other fruit for what it would make in a smoothie, and wins a Fruit Party', async () => {
    const g = await openGame();
    await twoPumpkins(g);
    await g.page.waitForFunction(() => window.__fs.s.shock, null, { timeout: 3000 });
    const t0 = Date.now();
    await g.page.waitForFunction(() => !window.__fs.s.shock, null, { timeout: 3000 });
    assert.ok(Date.now() - t0 < 1200, 'the shockwave passes in under a second');
    const s = await g.state();
    assert.equal(s.n, 0, 'the jar is empty');
    assert.equal(s.score, 3000 + smoothie(1) + smoothie(2) + smoothie(4));
    assert.equal(s.pw.party, 1, 'the prize: a Fruit Party');
    assert.equal(s.pw.blend, 0, 'not a Blender');
    assert.equal(await g.page.evaluate(() => localStorage.getItem('fs_party')), 'true', 'remembered as found');
    assert.deepEqual(g.errors, []);
    await g.close();
  });

  test('takes the stage at once; the news after it waits its turn instead of piling up on it', async () => {
    const g = await openGame();
    // two watermelons squish into a pumpkin (that unlocks the Blender), and another pumpkin lands on it moments later
    await g.page.evaluate(() => { const f = window.__fs; f.clear(); f.spawn(f.WM, 100, f.JH - 99, 0); f.spawn(f.WM, 280, f.JH - 99, 0); f.spawn(1, 25, f.JH - 25, 0); f.spawn(f.MAX, 190, f.JH - 380, 0); });
    const w = await stageWatch(g, 7000);
    assert.equal(w.most, 1, 'one announcement at a time: ' + JSON.stringify(w));
    assert.equal(w.seen[0], 'MEGA SPLASH!', 'the splash goes first, ahead of the Blender news queued before it: ' + JSON.stringify(w.seen));
    for (const m of ['Secret unlocked: Blender!', 'You won a Fruit Party!']) assert.ok(w.seen.includes(m), m + ' ' + JSON.stringify(w.seen));
    assert.ok(w.seen.some(m => /^Shockwave \+\d/.test(m)), JSON.stringify(w.seen));
    const bonus = w.seen.findIndex(m => /^Bonus/.test(m));
    assert.ok(bonus > w.seen.indexOf('You won a Fruit Party!'), 'power-up rewards come after the prize: ' + JSON.stringify(w.seen));
    await g.close();
  });

  test('the Fruit Party arrives at the front of the tray and stays in view while the rewards fly in', async () => {
    const g = await openGame();
    await g.page.evaluate(() => { const f = window.__fs; for (const k of ['pop', 'grow', 'swap', 'magnet', 'shake', 'wild']) f.give(k); });
    await twoPumpkins(g);
    await g.page.waitForFunction(() => window.__fs.s.pw.party === 1, null, { timeout: 4000 });
    await g.page.waitForTimeout(2500); // the rewards have landed
    const r = await g.page.evaluate(() => { const tr = document.getElementById('tray'), pb = document.getElementById('partyB'), a = tr.getBoundingClientRect(), b = pb.getBoundingClientRect();
      return { first: [...tr.querySelectorAll('.pw')].find(x => !x.hidden).id, scroll: tr.scrollLeft, inView: b.left >= a.left - 1 && b.right <= a.right + 1 }; });
    assert.deepEqual(r, { first: 'partyB', scroll: 0, inView: true });
    await g.close();
  });
});

describe('Mega splash stars', () => {
  // a pumpkin lands on a pumpkin beside a little fruit: one Mega splash, then wait for its shockwave to pass
  const splash = async g => {
    const before = (await g.state()).stars;
    await g.page.evaluate(() => { const f = window.__fs; f.clear(); f.spawn(2, 30, f.JH - 30, 0); f.spawn(f.MAX, 190, f.JH - 116, 0); f.spawn(f.MAX, 190, f.JH - 340, 0); });
    await g.page.waitForFunction(() => window.__fs.s.shock, null, { timeout: 3000 });
    await g.page.waitForFunction(() => !window.__fs.s.shock && !window.__fs.s.party, null, { timeout: 3000 });
    return before;
  };
  const shown = g => g.page.evaluate(() => ({ cur: document.querySelectorAll('#curS svg').length, best: document.querySelectorAll('#bestS svg').length,
    label: document.getElementById('bestL').textContent, number: document.getElementById('best').textContent }));
  const record = g => g.page.evaluate(() => JSON.parse(localStorage.getItem('fs_record')));

  test('every Mega splash earns a star beside the score, up to three; a fourth still pays', async () => {
    const g = await openGame();
    assert.equal((await shown(g)).cur, 0, 'no stars to start with');
    for (let i = 1; i <= 4; i++) {
      const s0 = await g.state();
      await splash(g);
      const s = await g.state();
      assert.equal(s.stars, Math.min(i, 3), 'splash ' + i);
      assert.equal((await shown(g)).cur, Math.min(i, 3));
      assert.ok(s.score >= s0.score + 3000, 'splash ' + i + ' still pays its 3,000');
    }
    await g.page.waitForTimeout(1300); // the last star has landed
    assert.equal(await g.page.evaluate(() => document.querySelectorAll('#curS svg.arr, .fstar').length), 0, 'no star left in flight or hidden');
    await g.page.tap('#pauseB'); await g.page.tap('#oRestart'); await g.page.tap('#oRestartYes');
    assert.equal((await g.state()).stars, 0, 'a new game starts with none');
    assert.equal((await shown(g)).cur, 0);
    assert.deepEqual(g.errors, []);
    await g.close();
  });

  test('stars count before points: one star beats a bigger best with none, and the record keeps both', async () => {
    const g = await openGame();
    await g.page.evaluate(() => localStorage.setItem('fs_best', '20000')); // a best from before stars: points only
    await g.reload(); await g.page.tap('#play');
    assert.deepEqual(await shown(g), { cur: 0, best: 0, label: 'Best', number: '20,000' });
    await splash(g);
    const s = await g.state();
    assert.ok(s.score < 20000);
    assert.deepEqual([s.best, s.bestStars], [s.score, 1], 'fewer points, but a star: the new best');
    assert.equal((await shown(g)).label, 'New best!');
    assert.deepEqual(await record(g), { score: s.score, stars: 1 }, 'saved with its star');
    await g.reload();
    assert.deepEqual(await shown(g), { cur: 0, best: 1, label: 'Best', number: s.score.toLocaleString('en-US') }, 'and it comes back with its star');
    await g.page.tap('#play');
    await g.page.evaluate(() => window.__fs.setScore(50000));
    assert.equal((await g.state()).best, s.score, 'more points without a star do not beat it');
    assert.equal((await shown(g)).label, 'Best');
    await g.close();
  });

  test('with the same stars, points break the tie', async () => {
    const g = await openGame();
    await g.page.evaluate(() => localStorage.setItem('fs_record', JSON.stringify({ score: 5000, stars: 1 })));
    await g.reload(); await g.page.tap('#play');
    await splash(g);
    let s = await g.state();
    assert.ok(s.score < 5000 && s.stars === 1);
    assert.deepEqual([s.best, s.bestStars], [5000, 1], 'one star each and fewer points: not a new best');
    await g.page.evaluate(() => window.__fs.setScore(6000));
    s = await g.state();
    assert.deepEqual([s.best, s.bestStars], [6000, 1], 'one star each and more points: the new best');
    assert.deepEqual(await record(g), { score: 6000, stars: 1 });
    await g.close();
  });

  test('a copy that missed the news never saves over a record with more stars', async () => {
    const g = await openGame();
    // another copy of the game saved a starred record while this one heard nothing
    await g.page.evaluate(() => localStorage.setItem('fs_record', JSON.stringify({ score: 3036, stars: 1 })));
    await g.page.evaluate(() => window.__fs.setScore(10000));
    assert.deepEqual(await record(g), { score: 3036, stars: 1 }, 'the starred record is kept');
    assert.deepEqual(await shown(g), { cur: 0, best: 1, label: 'Best', number: '3,036' }, 'and shown');
    await g.close();
  });

  test('undo takes a star back along with the splash', async () => {
    const g = await openGame();
    await g.page.evaluate(() => window.__fs.give('undo'));
    await g.tapWorld(190, 100); // the drop undo goes back to
    await g.page.waitForTimeout(300);
    await splash(g);
    assert.equal((await g.state()).stars, 1);
    await g.page.tap('#pUndo');
    assert.equal((await g.state()).stars, 0);
    assert.equal((await shown(g)).cur, 0);
    await g.close();
  });

  test('game over shows the stars you earned, and the best with its stars', async () => {
    const g = await openGame();
    await splash(g); await splash(g);
    await g.page.evaluate(() => window.__fs.gameOver());
    await g.page.waitForSelector('#over', { state: 'visible' });
    const r = await g.page.evaluate(() => { const f = document.getElementById('fStars');
      return { hidden: f.hidden, got: f.querySelectorAll('svg:not(.no)').length, missed: f.querySelectorAll('svg.no').length, label: f.getAttribute('aria-label'), best: document.querySelectorAll('#fBestS svg').length }; });
    assert.deepEqual(r, { hidden: false, got: 2, missed: 1, label: '2 of 3 stars', best: 2 });
    await g.close();
  });

  test('a game without a star shows no stars at game over', async () => {
    const g = await openGame();
    await g.page.evaluate(() => window.__fs.gameOver());
    await g.page.waitForSelector('#over', { state: 'visible' });
    assert.equal(await g.page.evaluate(() => document.getElementById('fStars').hidden), true);
    await g.close();
  });

  test('three stars on both sides still fit a narrow score box', async () => {
    for (const viewport of [{ width: 320, height: 568 }, { width: 844, height: 390 }, { width: 390, height: 844 }]) {
      const g = await openGame({ viewport });
      await g.page.evaluate(() => localStorage.setItem('fs_record', JSON.stringify({ score: 45210, stars: 3 })));
      await g.reload(); await g.page.tap('#play');
      for (let i = 0; i < 3; i++) await splash(g);
      await g.page.waitForTimeout(1300);
      const r = await g.page.evaluate(() => { const box = document.getElementById('tScore'), cur = box.querySelector('.cur'), b = box.getBoundingClientRect();
        const inside = [...box.querySelectorAll('.stars svg')].every(e => { const r = e.getBoundingClientRect(); return r.left >= b.left && r.right <= b.right && r.top >= b.top && r.bottom <= b.bottom; });
        const apart = (() => { const a = document.getElementById('curS').getBoundingClientRect(), d = box.querySelector('.bst').getBoundingClientRect(); return a.right <= d.left; })();
        return { fits: box.scrollWidth <= box.clientWidth && cur.scrollWidth <= cur.clientWidth + 0.5, inside, apart, n: box.querySelectorAll('.stars svg').length }; });
      assert.deepEqual(r, { fits: true, inside: true, apart: true, n: 6 }, JSON.stringify(viewport));
      await g.close();
    }
  });
});

describe('Fruit Party', () => {
  // pairs apart from each other: strawberries, limes, plums, then a kiwi and an apple waiting for theirs
  const pairs = g => g.page.evaluate(() => { const f = window.__fs; f.clear();
    for (const [t, x, y] of [[3, 40, 520], [3, 340, 520], [2, 120, 420], [2, 300, 300], [1, 60, 300], [1, 330, 200], [4, 190, 480], [5, 200, 200]]) f.spawn(t, x, y, 0); });

  test('every matching pair hops together and squishes, smallest first, the combo climbing, until nothing matches', async () => {
    const g = await openGame();
    await g.page.evaluate(() => window.__fs.setScore(450));
    await pairs(g);
    await g.page.evaluate(() => { window.__fs.give('party'); window.__fs.give('shake'); });
    await g.page.waitForTimeout(1500);
    const s0 = await g.state();
    await g.page.tap('#partyB');
    assert.equal((await g.state()).party, true);
    // while it runs: no drops, no other power-ups, no rewards on stage
    await g.tapWorld(190, 100);
    await g.page.tap('#p_shake');
    const w = await stageWatch(g, 1800);
    let s = await g.state();
    assert.equal(s.held, s0.held, 'the drop was ignored');
    assert.equal(s.pw.shake, 1, 'Shake was not used');
    assert.ok(!w.seen.some(m => /^Bonus/.test(m)), 'no rewards mid-party: ' + JSON.stringify(w.seen));
    await g.page.waitForFunction(() => !window.__fs.s.party, null, { timeout: 8000 });
    s = await g.state();
    // strawberries make a lime; two of the three limes a plum; two of the plums a kiwi; the kiwis an apple; the apples an orange
    assert.deepEqual([...s.tiers].sort((a, b) => a - b), [2, 3, 6]);
    assert.equal(s.score - s0.score, 6 * 1 + 12 * 2 + 20 * 3 + 30 * 4 + 42 * 5, 'each squish times its place in the combo');
    assert.equal(s.pw.party, 0);
    assert.ok(await g.page.evaluate(() => window.__fs.clip.events.some(e => e.k === 'party')), 'its badge is in the replay');
    const after = await stageWatch(g, 2500);
    assert.ok(after.seen.some(m => /^Party over! \+420$/.test(m)), JSON.stringify(after.seen));
    assert.ok(after.seen.some(m => /^Bonus/.test(m)), 'the reward it earned comes once the party is over: ' + JSON.stringify(after.seen));
    assert.deepEqual(g.errors, []);
    await g.close();
  });

  test('with nothing to pair up it is not used up', async () => {
    const g = await openGame();
    await g.page.evaluate(() => { const f = window.__fs; f.clear(); f.spawn(1, 60, f.JH - 30, 0); f.spawn(2, 190, f.JH - 35, 0); f.spawn(3, 320, f.JH - 40, 0); f.give('party'); });
    await g.page.waitForTimeout(400);
    await g.page.tap('#partyB');
    await g.page.waitForTimeout(300);
    const s = await g.state();
    assert.equal(s.party, false);
    assert.equal(s.pw.party, 1);
    await g.close();
  });

  test('a party\'s combo tops out at ×10, so it never pays more than the Mega splash that won it', async () => {
    const g = await openGame();
    await g.page.evaluate(() => window.__fs.seedParty());
    await g.page.waitForTimeout(1000);
    await g.page.tap('#partyB');
    const top = await g.page.evaluate(() => new Promise(res => { let m = 0; const tick = () => { const s = window.__fs.s; m = Math.max(m, s.combo); if (s.party) requestAnimationFrame(tick); else res(m); }; tick(); }));
    assert.equal(top, 10);
    await g.close();
  });

  test('the #party-demo link hands you a packed jar and a Fruit Party; when the party is over, a real game starts', async () => {
    const g = await openGame({ start: false });
    await g.page.evaluate(() => { location.hash = 'party-demo'; });
    await g.page.waitForFunction(() => document.getElementById('play').textContent === 'Play Fruit Party demo');
    await g.page.tap('#play');
    await g.page.waitForTimeout(1200);
    let s = await g.state();
    assert.ok(s.n >= 15, 'a packed jar: ' + s.n);
    assert.equal(s.pw.party, 1);
    assert.equal(await g.page.isVisible('#partyB'), true);
    await g.page.tap('#partyB');
    await g.page.waitForFunction(() => !window.__fs.s.party, null, { timeout: 15000 });
    s = await g.state();
    assert.equal(await g.page.evaluate(() => window.__fs.demo), false);
    assert.equal(s.score, 0, 'the demo points are gone: a fresh game');
    assert.equal(s.n, 0);
    assert.equal(await g.page.evaluate(() => localStorage.getItem('fs_best')), null);
    assert.deepEqual(g.errors, []);
    await g.close();
  });
});

describe('undo', () => {
  test('undo takes back the last drop', async () => {
    const g = await openGame();
    await g.page.evaluate(() => window.__fs.give('undo'));
    const s0 = await g.state();
    await g.tapWorld(190, 100);
    await g.page.waitForTimeout(800);
    assert.equal((await g.state()).n, s0.n + 1);
    await g.page.tap('#pUndo');
    const s = await g.state();
    assert.equal(s.n, s0.n);
    assert.equal(s.score, s0.score);
    assert.equal(s.pw.undo, s0.pw.undo - 1);
    assert.equal(s.held, s0.held, 'the same fruit is back in hand');
    await g.close();
  });

  test('undo rescues a lost game', async () => {
    const g = await openGame();
    await g.page.evaluate(() => window.__fs.give('undo'));
    await g.tapWorld(190, 100);
    await g.page.waitForTimeout(500);
    await g.page.evaluate(() => window.__fs.gameOver());
    await g.page.waitForSelector('#over:not([hidden])');
    await g.page.tap('#oUndo');
    const s = await g.state();
    assert.equal(s.over, false);
    assert.equal(await g.page.isVisible('#over'), false);
    await g.close();
  });
});

describe('core play', () => {
  test('two matching fruits merge into the next size', async () => {
    const g = await openGame();
    await g.page.evaluate(() => { const f = window.__fs; f.clear(); f.spawn(0, 100, f.JH - 17); f.spawn(0, 125, f.JH - 17); });
    await g.page.waitForTimeout(300);
    assert.deepEqual((await g.state()).tiers, [1]);
    await g.close();
  });

  test('pause freezes the jar', async () => {
    const g = await openGame();
    await g.page.evaluate(() => { window.__fs.clear(); window.__fs.spawn(4, 190, 50); });
    await g.page.tap('#pauseB');
    const y1 = (await g.page.evaluate(() => window.__fs.balls()))[0].y;
    await g.page.waitForTimeout(500);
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
    await g.page.waitForTimeout(250);
    await g.tapWorld(190, 220);
    let s = await g.state();
    assert.deepEqual(s.tiers, [-1]);
    assert.equal(s.pw.wild, 0);
    assert.equal(await g.page.isEnabled('#p_wild'), false);
    await g.page.waitForTimeout(600);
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
    await g.page.waitForTimeout(250);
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
    await g.page.waitForTimeout(300);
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
      await g.page.waitForTimeout(520);
    }
    assert.deepEqual(g.errors, []);
    await g.close();
  });
});

describe('layout', () => {
  test('on its side everything sits on one grid: two panels round the full-height jar, edges and rows lined up', async () => {
    for (const viewport of [{ width: 844, height: 390 }, { width: 667, height: 375 }, { width: 932, height: 430 }]) {
      const g = await openGame({ viewport });
      await g.page.evaluate(() => { const f = window.__fs; f.give('pop'); f.give('grow'); f.give('undo'); });
      await g.page.waitForTimeout(300);
      const r = await g.page.evaluate(() => {
        const b = e => { const q = (typeof e === 'string' ? document.querySelector(e) : e).getBoundingClientRect(); return { l: q.left, t: q.top, r: q.right, b: q.bottom, h: q.height }; };
        const f = window.__fs;
        return { menu: b('#pauseB'), score: b('#tScore'), cam: b('#clipB'), next: b('#tNext'), lad: b('#legend .lt'), gift: b('#mBadge'), bar: b('#meter .mt'),
          rows: [...document.querySelectorAll('#tray .pw:not([hidden]), #tray .slot')].map(b), L: b('#sideL'), R: b('#sideR'),
          jarL: f.toScreen(-14.5, 0).x, jarR: f.toScreen(f.JW + 14.5, 0).x, jarTop: f.toScreen(0, -130).y, floor: f.toScreen(0, f.JH).y, W: innerWidth, H: innerHeight };
      });
      const at = JSON.stringify(viewport);
      assert.equal(r.rows.length, 5, 'five power-up rows ' + at);
      // columns: the left panel's pieces share both edges; the score and power-ups share both edges; so do the camera and the gift
      for (const k of ['next', 'lad']) { near(r[k].l, r.menu.l, k + ' left ' + at); near(r[k].r, r.menu.r, k + ' right ' + at); }
      for (const x of r.rows) { near(x.l, r.score.l, 'power-up left ' + at); near(x.r, r.score.r, 'power-up right ' + at); }
      near(r.gift.l, r.cam.l, 'gift left ' + at); near(r.gift.r, r.cam.r, 'gift right ' + at);
      near((r.bar.l + r.bar.r) / 2, (r.cam.l + r.cam.r) / 2, 'progress bar centred under the gift ' + at);
      // rows: one top line, then the first power-up row shared by Next and the gift, then one bottom line
      for (const k of ['score', 'cam']) near(r[k].t, r.menu.t, k + ' top ' + at);
      for (const k of ['next', 'gift']) { near(r[k].t, r.rows[0].t, k + ' top ' + at); near(r[k].b, r.rows[0].b, k + ' bottom ' + at); }
      for (const k of ['lad', 'bar']) near(r[k].b, r.rows[4].b, k + ' bottom ' + at);
      for (let i = 1; i < 5; i++) { near(r.rows[i].h, r.rows[0].h, 'equal rows ' + at); near(r.rows[i].t - r.rows[i - 1].b, 8, 'gutter ' + at); }
      assert.ok(r.rows[0].h >= 44, 'a power-up is still a thumb target ' + at);
      // the jar between the panels, nothing overlapping it, and the panels the same height
      assert.ok(r.L.r < r.jarL && r.jarR < r.R.l, 'the jar sits between the panels ' + at);
      near(r.L.t, r.R.t, 'panel tops ' + at); near(r.L.b, r.R.b, 'panel bottoms ' + at);
      assert.ok(r.jarTop >= 0 && r.floor <= r.H && r.floor - r.jarTop > r.H * 0.75, 'the jar and its aiming space take most of the height ' + at);
      assert.deepEqual(g.errors, []);
      await g.close();
    }
  });

  test('turning the phone mid-game keeps the jar on screen and big, even when the new size arrives late', async () => {
    const g = await openGame();
    const jar = () => g.page.evaluate(() => { const f = window.__fs, a = f.toScreen(0, 0), b = f.toScreen(f.JW, f.JH); return { l: a.x, t: a.y, r: b.x, b: b.y, W: innerWidth, H: innerHeight, cw: document.getElementById('c').width }; });
    const onScreen = j => j.l >= 0 && j.r <= j.W && j.t >= 0 && j.b <= j.H && j.r - j.l > 100;
    // what an iPhone does on a turn: resize fires while innerHeight still says the old (portrait) height,
    // and the real height comes through a moment later with no second resize event
    await g.page.evaluate(() => { window.__ih = Object.getOwnPropertyDescriptor(window, 'innerHeight'); Object.defineProperty(window, 'innerHeight', { configurable: true, get: () => 664 }); });
    await g.page.setViewportSize({ width: 844, height: 390 });
    await g.page.waitForTimeout(50);
    await g.page.evaluate(() => Object.defineProperty(window, 'innerHeight', window.__ih));
    await g.page.waitForTimeout(300);
    let j = await jar();
    assert.equal(j.H, 390);
    assert.ok(onScreen(j), 'the jar is on screen on its side: ' + JSON.stringify(j));
    assert.ok(j.b - j.t > 260, 'and takes most of the height, with the bars beside it: ' + JSON.stringify(j));
    assert.equal(j.cw, Math.round(844 * Math.min(2, await g.page.evaluate(() => devicePixelRatio))), 'and the canvas fills the new width');
    await g.page.setViewportSize({ width: 390, height: 664 });
    await g.page.waitForTimeout(300);
    j = await jar();
    assert.ok(onScreen(j), 'and again when turned back: ' + JSON.stringify(j));
    assert.deepEqual(g.errors, []);
    await g.close();
  });

  // the edges of things, in screen pixels
  const grid = g => g.page.evaluate(() => {
    const box = e => { const r = (typeof e === 'string' ? document.querySelector(e) : e).getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width, h: r.height }; };
    const f = window.__fs, RIM = 14.5, slots = [...document.querySelectorAll('#tray .pw:not([hidden]), #tray .slot')].map(box);
    return { menu: box('#pauseB'), next: box('#tNext'), nextFruit: box('#nextC'), ladder: box('#legend .lt'), cam: box('#clipB'), score: box('#tScore'), track: box('#meter'),
      slots, jarL: f.toScreen(-RIM, 0).x, jarR: f.toScreen(f.JW + RIM, 0).x, fill: f.toScreen(0, 0).y, aim: f.toScreen(0, -130).y, W: innerWidth, sw: document.documentElement.scrollWidth };
  });
  const near = (a, b, at) => assert.ok(Math.abs(a - b) < 1.5, `${a} vs ${b}: ${at}`);
  const SIZES = [{}, { viewport: { width: 360, height: 640 } }, { viewport: { width: 390, height: 844 } }, { device: 'Desktop Chrome', viewport: { width: 1440, height: 900 }, start: false }];

  test('column 1 holds the menu, Next, the fruit ladder and the first power-up, all one width', async () => {
    for (const o of SIZES) {
      const g = await openGame(o);
      if (o.start === false) await g.page.click('#play');
      await g.page.evaluate(() => window.__fs.give('pop'));
      const r = await grid(g), at = JSON.stringify(o);
      for (const k of ['next', 'ladder']) { near(r[k].l, r.menu.l, k + ' ' + at); near(r[k].w, r.menu.w, k + ' ' + at); }
      near(r.slots[0].l, r.menu.l, 'first slot ' + at); near(r.slots[0].w, r.menu.w, 'first slot ' + at);
      near(r.ladder.t - r.next.b, 8, 'Next, then the ladder: ' + at);
      near(r.ladder.t, r.fill, 'the ladder starts level with the jar\'s fill line: ' + at);
      await g.close();
    }
  });

  test('every box is as tall as a power-up: the top row, Next and the tray', async () => {
    for (const o of SIZES) {
      const g = await openGame(o);
      if (o.start === false) await g.page.click('#play');
      await g.page.evaluate(() => window.__fs.give('pop'));
      const r = await grid(g), at = JSON.stringify(o), pw = r.slots[0];
      assert.ok(pw.h >= 48, 'a power-up is a comfortable thumb target: ' + at);
      for (const k of ['menu', 'score', 'cam', 'next']) near(r[k].h, pw.h, k + ' ' + at);
      for (const sl of r.slots) near(sl.h, pw.h, 'slot ' + at);
      assert.ok(r.nextFruit.t >= r.next.t && r.nextFruit.b <= r.next.b && r.nextFruit.w >= 30, 'the next fruit fits its box, under its label: ' + at);
      // on a phone on its side the top bar is beside the jar, to the right of Next, rather than above it
      assert.ok(r.next.t - r.menu.b >= 7.5 || r.menu.l - r.next.r >= 7.5, 'Next stays clear of the top bar: ' + at);
      near(r.ladder.t - r.next.b, 8, 'Next sits just above the ladder: ' + at);
      near(r.ladder.t, r.fill, 'which starts level with the fill line: ' + at);
      await g.close();
    }
  });

  test('the jar fills columns 2-5: the score box and camera above it and the tray below line up with its edges', async () => {
    for (const o of SIZES) {
      const g = await openGame(o);
      if (o.start === false) await g.page.click('#play');
      const r = await grid(g), at = JSON.stringify(o);
      assert.equal(r.slots.length, 5, at);
      near(r.score.l, r.jarL, 'score left ' + at); near(r.score.r, r.slots[3].r, 'score over columns 2-4 ' + at);
      near(r.cam.l, r.slots[4].l, 'camera over column 5 ' + at); near(r.cam.r, r.jarR, 'camera right ' + at);
      near(r.cam.t, r.menu.t, 'camera in the top row ' + at); near(r.cam.b, r.menu.b, 'camera as tall as the menu ' + at);
      near(r.slots[1].l, r.jarL, 'slot 2 ' + at); near(r.slots[4].r, r.jarR, 'slot 5 ' + at);
      near(r.track.l, r.menu.l, 'track left ' + at); near(r.track.r, r.jarR, 'track right ' + at);
      for (let i = 1; i < 5; i++) near(r.slots[i].l - r.slots[i - 1].r, 8, 'gutter ' + at);
      // the play area takes all the height it can: its aiming space, or Next above the fill line, reaches the gutter under the
      // top bar. A tall phone has height to spare: it goes to the sky above, keeping the play area by your thumb
      assert.ok(r.next.t - r.menu.b >= 7.5 && r.aim - r.menu.b >= 7.5, 'nothing under the top bar ' + at);
      if (!(o.viewport && o.viewport.height === 844)) near(Math.min(r.next.t, r.aim) - r.menu.b, 8, 'gutter under the top bar ' + at);
      assert.ok(r.sw <= r.W, 'nothing spills sideways: ' + at);
      await g.close();
    }
  });

  test('on a wide screen the whole grid is centred round the jar', async () => {
    const g = await openGame({ device: 'Desktop Chrome', viewport: { width: 1440, height: 900 }, start: false });
    await g.page.click('#play');
    const r = await grid(g);
    near((r.menu.l + r.jarR) / 2, r.W / 2, 'centred');
    assert.ok(r.jarR - r.jarL > 400, `the jar is big: ${r.jarR - r.jarL}`);
    await g.close();
  });

  test('the tray shows only what you hold, with empty slots until five are filled', async () => {
    const g = await openGame();
    const count = () => g.page.evaluate(() => ({ held: [...document.querySelectorAll('#tray .pw')].filter(b => !b.hidden).map(b => b.id), slots: document.querySelectorAll('#tray .slot').length }));
    assert.deepEqual(await count(), { held: [], slots: 5 });
    await g.page.evaluate(() => { window.__fs.give('magnet'); window.__fs.give('undo'); });
    assert.deepEqual(await count(), { held: ['pUndo', 'p_magnet'], slots: 3 }, 'Undo first, then the others in their usual order');
    await g.page.evaluate(() => { for (const k of ['pop', 'grow', 'swap', 'shake', 'wild']) window.__fs.give(k); });
    const r = await count();
    assert.equal(r.held.length, 7); assert.equal(r.slots, 0);
    assert.ok(await g.page.evaluate(() => { const t = document.getElementById('tray'); return t.scrollWidth > t.clientWidth && t.classList.contains('more'); }), 'more than five: it scrolls, and the edge fades to say so');
    await g.page.evaluate(() => { const f = window.__fs; f.give('magnet', -1); });
    assert.equal((await count()).held.includes('p_magnet'), false, 'used up: it leaves the tray');
    await g.close();
  });

  test('the Blender arrives in the first slot, and the tray scrolls back to show it', async () => {
    const g = await openGame();
    await g.page.evaluate(() => { for (const k of ['undo', 'pop', 'grow', 'swap', 'magnet', 'shake', 'wild']) window.__fs.give(k); const t = document.getElementById('tray'); t.scrollLeft = t.scrollWidth; });
    await g.page.waitForTimeout(200);
    await g.page.evaluate(() => window.__fs.give('blend'));
    await g.page.waitForFunction(() => document.getElementById('tray').scrollLeft < 1, null, { timeout: 2000 });
    const r = await grid(g), first = await g.page.evaluate(() => [...document.querySelectorAll('#tray .pw')].find(b => !b.hidden).id);
    assert.equal(first, 'blendB');
    const b = await g.page.evaluate(() => document.getElementById('blendB').getBoundingClientRect().left);
    near(b, r.menu.l, 'under the fruit column');
    await g.close();
  });

  test('power-up icons and labels line up', async () => {
    const g = await openGame();
    await g.page.evaluate(() => { for (const k of ['blend', 'undo', 'pop', 'grow', 'swap']) window.__fs.give(k); });
    const m = await g.page.evaluate(() => [...document.querySelectorAll('.pw')].filter(b => !b.hidden).map(b => ({
      id: b.id, btn: b.getBoundingClientRect().top, icon: b.querySelector('svg').getBoundingClientRect().top, label: b.querySelector('span').getBoundingClientRect().top })));
    assert.equal(m.length, 5);
    for (const k of ['btn', 'icon', 'label']) {
      const v = m.map(x => x[k]);
      assert.ok(Math.max(...v) - Math.min(...v) < 0.6, `${k} tops differ: ${JSON.stringify(m)}`);
    }
    await g.close();
  });

  test('everything fits a small 360px phone, and a phone on its side', async () => {
    for (const vp of [{ width: 360, height: 640 }, { width: 844, height: 390 }]) {
      const g = await openGame({ viewport: vp });
      const r = await g.page.evaluate(() => { const b = s => document.querySelector(s).getBoundingClientRect();
        const f = window.__fs;
        return { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, top: b('#top').top, tray: b('#tray').bottom, leg: b('#legend').top, topB: b('#top').bottom, topL: b('#top').left,
          legR: b('#legend').right, jarTop: f.toScreen(0, -24).y, jarR: f.toScreen(f.JW + 14.5, 0).x, jarH: f.toScreen(0, f.JH).y - f.toScreen(0, 0).y }; });
      const at = JSON.stringify({ vp, r });
      assert.ok(r.sw <= vp.width && r.sh <= vp.height, at);
      assert.ok(r.tray <= vp.height && r.top >= 0, at);
      const beside = r.legR <= r.topL && r.jarR <= r.topL; // on its side, the top bar sits to the right of the jar
      assert.ok(beside || (r.leg >= r.topB && r.jarTop >= r.topB), 'nothing slides under the top bar: ' + at);
      if (vp.width > vp.height) assert.ok(beside && r.jarH > 260, 'on its side the jar takes the height, with the bars beside it: ' + at);
      await g.close();
    }
  });
});

describe('Undo in the power-up tray', () => {
  test('Undo is the first power-up in the tray, and looks like the rest', async () => {
    const g = await openGame();
    await g.page.evaluate(() => { window.__fs.give('undo'); window.__fs.give('pop'); });
    const r = await g.page.evaluate(() => {
      const u = document.getElementById('pUndo'), p = document.getElementById('p_pop'), cs = e => getComputedStyle(e), ub = u.getBoundingClientRect(), pb = p.getBoundingClientRect();
      return { parent: u.parentElement.id, first: [...u.parentElement.children].find(b => !b.hidden).id, cls: u.className, w: [ub.width, pb.width], h: [ub.height, pb.height], top: [ub.top, pb.top], bg: [cs(u).backgroundColor, cs(p).backgroundColor] };
    });
    assert.equal(r.parent, 'tray');
    assert.equal(r.first, 'pUndo');
    assert.equal(r.cls, 'pw');
    assert.deepEqual(r.w, [r.w[1], r.w[1]], 'same width');
    assert.deepEqual(r.h, [r.h[1], r.h[1]], 'same height');
    assert.ok(Math.abs(r.top[0] - r.top[1]) < 0.6, `same line: ${r.top}`);
    assert.equal(r.bg[0], r.bg[1], 'same colour: no longer the special yellow one');
    await g.close();
  });

  test('it scrolls with the tray, and still works', async () => {
    const g = await openGame();
    await g.page.evaluate(() => { for (const k of ['undo', 'pop', 'grow', 'swap', 'magnet', 'shake', 'wild']) window.__fs.give(k); const t = document.getElementById('tray'); t.scrollLeft = t.scrollWidth; });
    await g.page.waitForTimeout(200);
    const gone = await g.page.evaluate(() => document.getElementById('pUndo').getBoundingClientRect().right <= document.getElementById('tray').getBoundingClientRect().left + 10);
    assert.ok(gone, 'scrolled away with the others');
    await g.page.evaluate(() => window.__fs.give('undo'));
    const n0 = (await g.state()).n;
    await g.tapWorld(190, 100);
    await g.page.waitForTimeout(800);
    await g.page.tap('#pUndo');
    const s = await g.state();
    assert.equal(s.n, n0, 'the drop was taken back');
    assert.equal(s.pw.undo, 1, 'two held, one used');
    await g.close();
  });
});

// ---- fruit shapes, sizes and colours ----
// sizes before the 15% size-up
// half-width of an oval fruit measured along a direction, from what balls() reports
const extent = (b, nx, ny) => { const c = Math.cos(b.a), s = Math.sin(b.a), u = nx * c + ny * s, v = ny * c - nx * s; return Math.hypot(b.hx * u, b.hy * v); };
const flatness = a => { a = ((a % Math.PI) + Math.PI) % Math.PI; return Math.min(a, Math.PI - a); }; // 0 when lying the way it was drawn

describe('fruit', () => {
  test('the twelve fruits, in order', async () => {
    const g = await openGame();
    const T = await g.page.evaluate(() => window.__fs.T);
    assert.deepEqual(T.map(f => f[0]), ['Blueberry', 'Strawberry', 'Lime', 'Plum', 'Kiwi', 'Apple', 'Orange', 'Dragon fruit', 'Coconut', 'Pineapple', 'Watermelon', 'Pumpkin']);
    await g.close();
  });

  test('each fruit is a steady step bigger than the last, and all (the rainbow too) are 5% smaller than they were', async () => {
    const g = await openGame();
    const T = await g.page.evaluate(() => window.__fs.T);
    const was = [16.2, 23.8, 31.4, 39, 46.6, 55.1, 63.7, 72.2, 80.8, 93.1, 106.4, 121.6]; // already 5% under the first sizes
    T.forEach((f, i) => assert.ok(Math.abs(f[1] / was[i] - 0.95) < 1e-9, `${f[0]}: ${f[1]} vs ${was[i]}`));
    for (let i = 1; i < T.length; i++) { const k = T[i][1] / T[i - 1][1]; assert.ok(k > 1.08 && k < 1.5, `${T[i][0]} is ${k.toFixed(2)}x ${T[i - 1][0]}`); }
    // the fruit in the jar are those sizes; a rainbow is strawberry-sized
    const r = await g.page.evaluate(n => { const f = window.__fs; f.clear(); f.noMerge = true;
      for (let t = -1; t < n; t++) f.spawn(t, f.JW / 2, 100);
      return f.balls().map(b => [b.t, b.r]); }, T.length);
    assert.equal(r.length, T.length + 1);
    for (const [t, rad] of r) assert.ok(Math.abs(rad - was[t < 0 ? 1 : t] * 0.95) < 1e-9, `fruit ${t}: radius ${rad}`);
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
    await g.page.waitForTimeout(6500); // the little strawberry starts balanced on its tip: it takes a while to topple and stop rocking
    const [kiwi, straw] = await g.page.evaluate(() => window.__fs.balls());
    assert.ok(flatness(kiwi.a) < 0.05, `kiwi (wide oval) lies flat: angle ${kiwi.a.toFixed(3)}`);
    assert.ok(Math.abs(flatness(straw.a) - Math.PI / 2) < 0.05, `strawberry (tall oval) stood up, then fell onto its side: angle ${straw.a.toFixed(3)}`);
    await g.close();
  });

  test('what you see is what collides: ovals rest exactly on the floor and against each other', async () => {
    const g = await openGame({ style: 'classic' });
    await g.page.evaluate(() => { const f = window.__fs; f.noMerge = true; f.clear(); f.spawn(f.WM, 130, 400, 0.3); f.spawn(f.tier('Kiwi'), 118, 250, 0.2); }); // the kiwi lands on the melon and slides down its shoulder
    await g.page.waitForTimeout(4000);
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
    await g.page.waitForTimeout(3500);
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
    await g.page.waitForTimeout(800);
    await g.page.evaluate(() => window.__fs.spawn(0, 194, 380, 0));
    await g.page.waitForTimeout(3000);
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
    await g.page.waitForTimeout(800);
    const T = await g.page.evaluate(() => window.__fs.T);
    assert.deepEqual((await g.state()).tiers.map(t => T[t][0]), ['Orange']);
    await g.close();
  });

  test('a resting pile holds still: no creeping, no spinning faces', async () => {
    const g = await openGame();
    await g.page.evaluate(() => { const f = window.__fs; f.noMerge = true; f.clear();
      for (let i = 0; i < 18; i++) f.spawn([0, 1, 2, 3, 4, 5, 2, 3][(i * 5) % 8], 40 + (i * 67) % 300, -100 - i * 70, (i % 5) * 0.4); });
    // Substeps follow real frame times, so each run settles a little differently, and now and then a few fruit
    // shift together as one eases into a gap (two-lobed fruit leave dips between their lobes). That settling is over
    // in a moment, so the pile is judged by the stillest of three one-second windows after it lands.
    // Settled: 0.2-3 units of sliding in all (18 fruit), under 9° of turning in all.
    // With the solver's warm start broken it never settles: 9-15 units and 17-60° in every window.
    await g.page.waitForTimeout(8000);
    const snaps = [];
    for (let w = 0; w < 4; w++) { snaps.push(await g.page.evaluate(() => window.__fs.balls())); if (w < 3) await g.page.waitForTimeout(1000); }
    const windows = [0, 1, 2].map(w => { const a = snaps[w], b = snaps[w + 1];
      return { slid: a.reduce((t, x, i) => t + Math.hypot(x.x - b[i].x, x.y - b[i].y), 0), turned: a.reduce((t, x, i) => t + Math.abs(x.a - b[i].a) * 180 / Math.PI, 0) }; });
    const still = windows.reduce((m, w) => w.slid < m.slid ? w : m);
    assert.ok(still.slid < 5, `the pile kept sliding: ${still.slid.toFixed(2)} units in all in its stillest second`);
    assert.ok(still.turned < 14, `the pile kept turning: ${still.turned.toFixed(1)}° in all in its stillest second`);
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
    await g.page.waitForFunction(() => window.__fs.style.id === 'classic');
    assert.equal(await g.page.evaluate(() => window.__fs.style.loaded), false);
    await g.close();
  });

  test('the game opens in the cartoon style; ?style=classic draws the fruit in code; a missing picture falls back to that', async () => {
    let g = await openGame({ start: false });
    await g.page.waitForFunction(() => window.__fs.style.loaded);
    assert.equal(await g.page.evaluate(() => window.__fs.style.id), 'cartoon');
    await g.close();
    g = await openGame({ start: false, style: 'classic' });
    assert.deepEqual(await g.page.evaluate(() => [window.__fs.style.id, window.__fs.style.img]), ['classic', null]);
    await g.close();
    g = await openGame({ start: false });
    await g.context.route(/\/styles\/[\w-]+\.webp(\?|$)/, r => r.fulfill({ status: 404 }));
    await g.reload();
    await g.page.waitForFunction(() => window.__fs.style.id === 'classic');
    await g.page.tap('#play');
    await g.page.evaluate(() => { const f = window.__fs; f.clear(); f.spawn(f.tier('Apple'), 190, 300, 0); });
    await g.page.waitForTimeout(1500);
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
    await g.page.waitForTimeout(7000);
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
    await g.page.waitForTimeout(1500);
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
    await g.page.waitForFunction(() => Object.values(window.__fs.STYLES).every(s => !s.img || s.ready), null, { timeout: 10000 });
    await g.page.waitForTimeout(100);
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
    await g.page.waitForTimeout(1500);
    const s = await g.state();
    assert.equal(s.n, 0, 'both pumpkins burst');
    assert.ok(s.score >= 1000);
    await g.close();
  });
});

describe('HUD', () => {
  test('the top row is the menu, one box for Score and Best, then the camera, all the same height', async () => {
    const g = await openGame();
    const r = await g.page.evaluate(() => ['pauseB', 'tScore', 'clipB'].map(id => { const b = document.getElementById(id).getBoundingClientRect(); return { top: b.top, h: b.height, l: b.left }; }));
    for (const x of r.slice(1)) assert.ok(Math.abs(x.top - r[0].top) < 0.5 && Math.abs(x.h - r[0].h) < 0.5, JSON.stringify(r));
    assert.ok(r[0].l < r[1].l && r[1].l < r[2].l, 'in that order, left to right');
    assert.equal(await g.page.evaluate(() => document.getElementById('tBest').parentElement.id), 'tScore', 'Best lives inside the score box');
    await g.close();
  });

  test('the score is the big number, Best is smaller beside it, and six or more digits fit', async () => {
    for (const vp of [undefined, { width: 360, height: 640 }]) {
      const g = await openGame(vp ? { viewport: vp } : {});
      await g.page.evaluate(() => localStorage.setItem('fs_best', '120480'));
      await g.reload();
      for (const v of [0, 98765, 104250, 1234567]) {
        await g.page.evaluate(v => window.__fs.setScore(v), v);
        const r = await g.page.evaluate(() => { const sz = id => parseFloat(getComputedStyle(document.getElementById(id)).fontSize), box = document.getElementById('tScore');
          return { score: sz('score'), best: sz('best'), fits: box.scrollWidth <= box.clientWidth && document.querySelector('#tScore .cur').scrollWidth <= document.querySelector('#tScore .cur').clientWidth + 0.5 }; });
        assert.ok(r.score > r.best, `score bigger than best at ${v}: ${JSON.stringify(r)}`);
        assert.ok(r.fits, `fits at ${v} on ${JSON.stringify(vp)}`);
      }
      await g.close();
    }
  });

  test('the score box splits 65 / 35 and holds it as the numbers and stars change; nothing ever spills out', async () => {
    const states = [ // the saved record, then this game's score and stars
      [{ score: 20000, stars: 0 }, 0, 0], [{ score: 45210, stars: 2 }, 12040, 1],
      [{ score: 123456, stars: 3 }, 98765, 3], [{ score: 20000, stars: 1 }, 30500, 2], [{ score: 1234567, stars: 3 }, 1234560, 3]];
    for (const [viewport, phone] of [[{ width: 430, height: 932 }, true], [{ width: 390, height: 844 }, true], [{ width: 360, height: 640 }, true], [{ width: 320, height: 568 }, false], [{ width: 844, height: 390 }, false]]) {
      const g = await openGame({ viewport });
      for (const [rec, sc, st] of states) {
        if (viewport.width === 844 && sc >= 1e6) continue; // a sideways phone's box is too narrow for two numbers in the millions at once
        await g.page.evaluate(r => localStorage.setItem('fs_record', JSON.stringify(r)), rec);
        await g.reload(); await g.page.tap('#play');
        await g.page.evaluate(([sc, st]) => { window.__fs.setStars(st); window.__fs.setScore(sc); }, [sc, st]);
        await g.page.waitForTimeout(600); // stars popped in
        const r = await g.page.evaluate(() => { const box = document.getElementById('tScore'), b = box.getBoundingClientRect(), d = document.getElementById('tBest').getBoundingClientRect();
          const shown = [...box.querySelectorAll('small, b, .stars svg, i')].filter(e => getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().width > 0);
          const fs = id => parseFloat(getComputedStyle(document.getElementById(id)).fontSize);
          return { split: (d.left - b.left) / b.width * 100, spill: [box, ...box.querySelectorAll('*')].filter(e => e.scrollWidth > e.clientWidth + 0.5).map(e => e.id || e.className || e.tagName),
            outside: shown.filter(e => { const r = e.getBoundingClientRect(); return r.left < b.left || r.right > b.right || r.top < b.top || r.bottom > b.bottom; }).map(e => e.id || e.tagName),
            crossing: shown.filter(e => { const r = e.getBoundingClientRect(); return r.left < d.left - 0.5 && r.right > d.left + 0.5; }).map(e => e.id || e.tagName),
            score: fs('score'), best: fs('best'), label: fs('bestL') }; });
        const at = JSON.stringify({ viewport, rec, sc, st, r });
        assert.deepEqual([r.spill, r.outside, r.crossing], [[], [], []], 'everything fits inside its side: ' + at);
        if (phone && rec.score < 1e6) assert.ok(Math.abs(r.split - 65) < 1, 'the divider sits at 65%: ' + at);
        else assert.ok(r.split > 55 && r.split < 66, 'a best in the millions, or the narrowest boxes: Best may take a little more room: ' + at);
        assert.ok(r.score > r.best && r.best >= 12 && r.label >= 11, 'the score stays the big number, and Best stays readable: ' + at);
      }
      await g.close();
    }
  });

  test('past your best, the Best side shows a crown instead of a second copy of the number', async () => {
    const g = await openGame();
    await g.page.evaluate(() => localStorage.setItem('fs_best', '120480'));
    await g.reload();
    await g.page.tap('#play');
    const side = () => g.page.evaluate(() => ({ label: document.getElementById('bestL').textContent, crown: getComputedStyle(document.querySelector('#tBest i')).display !== 'none', number: getComputedStyle(document.getElementById('best')).display !== 'none', best: document.getElementById('best').textContent }));
    await g.page.evaluate(() => window.__fs.setScore(104250));
    assert.deepEqual(await side(), { label: 'Best', crown: false, number: true, best: '120,480' });
    await g.page.evaluate(() => window.__fs.setScore(125900));
    assert.deepEqual(await side(), { label: 'New best!', crown: true, number: false, best: '125,900' }, 'the best is still saved as the score climbs');
    await g.page.tap('#pauseB'); await g.page.tap('#oRestart'); await g.page.tap('#oRestartYes');
    assert.deepEqual(await side(), { label: 'Best', crown: false, number: true, best: '125,900' }, 'a new game starts with the new best to beat');
    await g.close();
  });
});

describe('score and best', () => {
  const saved = g => g.page.evaluate(() => localStorage.getItem('fs_best'));
  const tiles = g => g.page.evaluate(() => ({ score: document.getElementById('score').textContent, best: document.getElementById('best').textContent }));

  test('the best follows the score the moment a merge passes it, and is saved then', async () => {
    const g = await openGame();
    assert.deepEqual(await tiles(g), { score: '0', best: '0' });
    await mergePair(g, 6);
    const s = await g.state();
    assert.ok(s.score > 0);
    assert.equal(s.best, s.score);
    assert.deepEqual(await tiles(g), { score: String(s.score), best: String(s.score) });
    assert.equal(await saved(g), String(s.score), 'saved straight away, not at game over');
    await g.close();
  });

  test('the best comes back after a reload; a lower game leaves it, a higher one replaces it; game over shows it', async () => {
    const g = await openGame();
    await mergePair(g, 6);
    const first = (await g.state()).score;
    await g.reload();
    assert.equal((await g.state()).best, first);
    assert.equal((await tiles(g)).best, String(first));
    await g.page.tap('#play');
    await mergePair(g, 0);
    let s = await g.state();
    assert.ok(s.score < first && s.best === first, 'a lower score leaves the best alone');
    await mergePair(g, 8);
    s = await g.state();
    assert.ok(s.score > first && s.best === s.score, 'a higher score replaces it');
    assert.equal(await saved(g), String(s.score));
    await g.page.evaluate(() => window.__fs.gameOver());
    await g.page.waitForSelector('#over', { state: 'visible' });
    assert.equal(await g.page.textContent('#fBest'), s.score.toLocaleString('en-US'));
    assert.equal(await g.page.textContent('#fScore'), s.score.toLocaleString('en-US'));
    await g.close();
  });

  test('big scores are saved and shown in full', async () => {
    const g = await openGame();
    await g.page.evaluate(() => window.__fs.setScore(1234567));
    assert.equal((await tiles(g)).best, '1,234,567');
    assert.equal(await saved(g), '1234567');
    await g.reload();
    assert.equal((await g.state()).best, 1234567);
    await g.close();
  });

  test('a second copy of the game open at the same time never lowers the best', async () => {
    // two tabs, or the game beside the chat and on its own page, share one saved best
    const g = await openGame();
    const B = await g.openCopy();
    await B.tap('#play');
    await B.evaluate(() => window.__fs.setScore(5000));
    await g.page.waitForFunction(() => window.__fs.s.best === 5000, null, { timeout: 2000 }).catch(() => {});
    assert.equal((await tiles(g)).best, '5,000', 'the first copy shows the new best too');
    await g.page.evaluate(() => window.__fs.setScore(1000));
    // was: the first copy, still thinking the best was 0, saved 1,000 over 5,000
    assert.equal(await saved(g), '5000');
    assert.equal((await g.state()).best, 5000);
    const C = await g.openCopy();
    assert.equal(await C.evaluate(() => window.__fs.s.best), 5000, 'and it is still 5,000 next time');
    await g.page.evaluate(() => window.__fs.setScore(6000));
    assert.equal(await saved(g), '6000', 'a higher score from either copy still counts');
    await g.close();
  });

  test('a copy that missed the news (asleep in the background) still checks before saving', async () => {
    const g = await openGame();
    // another copy saved 5,000 while this one heard nothing: a page never hears about its own writes, so write it here
    await g.page.evaluate(() => localStorage.setItem('fs_best', '5000'));
    assert.equal((await g.state()).best, 0, 'this copy still thinks the best is 0');
    await g.page.evaluate(() => window.__fs.setScore(1000));
    assert.equal(await saved(g), '5000', 'the higher best is kept');
    assert.equal((await tiles(g)).best, '5,000', 'and shown');
    await g.close();
  });
});

describe('fruit guide', () => {
  test('the fruit column: Next on top, then the ladder; no ? anywhere', async () => {
    const g = await openGame();
    assert.equal(await g.page.isVisible('#legend'), true, 'the guide column is on screen');
    const r = await g.page.evaluate(() => ({ q: document.querySelectorAll('#legQ, #legend .mb').length, order: [...document.getElementById('legend').children].map(e => e.id || e.className),
      text: [...document.querySelectorAll('button')].filter(b => b.offsetParent && b.textContent.trim() === '?').length }));
    assert.deepEqual(r, { q: 0, order: ['tNext', 'lt'], text: 0 });
    await g.close();
  });

  test('the fruit guide in the menu shows every merge', async () => {
    const g = await openGame();
    await g.page.tap('#pauseB');
    await g.page.tap('#oGuide');
    assert.equal(await g.page.isVisible('#guide'), true);
    assert.equal((await g.state()).paused, true);
    const rows = await g.page.$$eval('#gList .gr', rs => rs.map(r => r.textContent.replace(/\s+/g, ' ').trim()));
    assert.equal(rows.length, 13);
    assert.match(rows[0], /Smallest\s*Blueberry/, 'the smallest fruit is named too');
    assert.match(rows[1], /Strawberry/);
    assert.match(rows[3], /Plum/);
    assert.match(rows[4], /Kiwi/);
    assert.match(rows[5], /Apple/);
    assert.match(rows[7], /Dragon fruit/);
    assert.match(rows[8], /Coconut/);
    assert.match(rows[10], /Watermelon/);
    assert.match(rows[11], /Pumpkin/);
    assert.match(rows[12], /Mega splash/);
    await g.close();
  });

  test('the fruit column itself is not a button: tapping it does not open the guide', async () => {
    const g = await openGame();
    const c = await g.page.evaluate(() => { const r = document.querySelector('#legend .lt').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    const hit = await g.page.evaluate(({ x, y }) => document.elementFromPoint(x, y).id, c);
    assert.equal(hit, 'c', 'a tap on the column goes through to the game');
    await g.page.touchscreen.tap(c.x, c.y);
    await g.page.waitForTimeout(300);
    assert.equal(await g.page.isVisible('#guide'), false);
    assert.equal((await g.state()).paused, false);
    await g.close();
  });

  test('the guide returns to the menu, by its button or Escape', async () => {
    const g = await openGame();
    assert.equal(await g.page.getAttribute('#pauseB', 'aria-label'), 'Menu', 'the top-left button is a menu button');
    await g.page.tap('#pauseB');
    await g.page.tap('#oGuide');
    assert.equal(await g.page.isVisible('#guide'), true);
    assert.equal(await g.page.isVisible('#pause'), false);
    await g.page.tap('#gClose');
    assert.equal(await g.page.isVisible('#pause'), true);
    assert.equal((await g.state()).paused, true);
    await g.page.tap('#oGuide');
    await g.page.keyboard.press('Escape');
    assert.equal(await g.page.isVisible('#guide'), false);
    assert.equal(await g.page.isVisible('#pause'), true);
    assert.equal((await g.state()).paused, true);
    await g.close();
  });
});

describe('power-ups page', () => {
  // each row: the icon's markup (empty for none), its name and what it does
  const rowsOf = g => g.page.$$eval('#pList .pr', rs => rs.map(r => ({ icon: r.querySelector('svg') ? r.querySelector('svg').children.length : 0,
    name: r.querySelector('b').textContent, what: r.textContent.slice(r.querySelector('b').textContent.length).trim() })));
  async function openPowers(g) {
    await g.page.tap('#pauseB');
    await g.page.tap('#oPow');
    await g.page.waitForSelector('#powers', { state: 'visible' });
  }

  test('the menu has a Power-ups page: every power-up with its icon, name and what it does', async () => {
    const g = await openGame();
    await openPowers(g);
    assert.equal(await g.page.isVisible('#pause'), false);
    assert.equal((await g.state()).paused, true);
    const rows = await rowsOf(g);
    assert.deepEqual(rows.map(r => r.name), ['Undo', 'Pop', 'Grow', 'Swap', 'Magnet', 'Shake', 'Rainbow', 'Secret']);
    for (const r of rows.slice(0, 7)) {
      assert.ok(r.icon > 0, `${r.name} has its icon`);
      assert.ok(r.what.length > 15, `${r.name} says what it does: ${r.what}`);
    }
    // the icons are the tray's own
    const same = await g.page.evaluate(() => [...document.querySelectorAll('#pList .pr')].slice(0, 7).map(r => r.querySelector('svg').innerHTML)
      .every((h, i) => h === document.querySelectorAll('#tray .pw:not(#blendB):not(#partyB) svg')[i].innerHTML));
    assert.ok(same, 'each icon matches its button');
    assert.match(rows.find(r => r.name === 'Undo').what, /last drop/);
    assert.match(rows.find(r => r.name === 'Pop').what, /pop/i);
    assert.match(rows.find(r => r.name === 'Grow').what, /next one up/);
    assert.match(rows.find(r => r.name === 'Swap').what, /next/);
    assert.match(rows.find(r => r.name === 'Magnet').what, /3 seconds/);
    assert.match(rows.find(r => r.name === 'Rainbow').what, /any fruit/);
    assert.match(await g.page.textContent('#powers .card > p'), /gift meter/);
    await g.close();
  });

  test('the Blender stays a secret until you have found one, and then the Fruit Party is the next secret', async () => {
    const g = await openGame();
    await openPowers(g);
    let rows = await rowsOf(g), last = rows[rows.length - 1];
    assert.equal(last.name, 'Secret');
    assert.equal(rows.filter(r => r.name === 'Secret').length, 1, 'one secret at a time');
    assert.doesNotMatch(last.what, /Blender|watermelon/i, 'no spoilers');
    await g.page.tap('#pClose');
    await g.page.tap('#resume');
    await mergeTwoWatermelons(g);
    assert.equal((await g.state()).pw.blend, 1, 'found one');
    await openPowers(g);
    rows = await rowsOf(g);
    const bl = rows.find(r => r.name === 'Blender');
    assert.ok(bl && bl.icon > 0, 'the Blender, with its icon');
    assert.match(bl.what, /watermelon/);
    assert.match(bl.what, /biggest fruit/);
    last = rows[rows.length - 1];
    assert.equal(last.name, 'Secret', 'and a new secret after it');
    assert.match(last.what, /better than the Blender/);
    assert.doesNotMatch(last.what, /Party|pumpkin|Mega/i, 'no spoilers');
    await g.page.tap('#pClose');
    await g.page.tap('#resume');
    await g.page.evaluate(() => { const f = window.__fs; f.clear(); f.spawn(f.MAX, 190, f.JH - 116, 0); f.spawn(f.MAX, 190, f.JH - 340, 0); });
    await g.page.waitForFunction(() => window.__fs.s.pw.party === 1, null, { timeout: 5000 });
    await openPowers(g);
    rows = await rowsOf(g);
    assert.deepEqual(rows.map(r => r.name).slice(-2), ['Blender', 'Fruit Party']);
    last = rows[rows.length - 1];
    assert.ok(last.icon > 0, 'with its icon');
    assert.match(last.what, /Mega splash/);
    await g.close();
  });

  test('Got it and Escape go back to the menu; the game stays paused', async () => {
    const g = await openGame();
    await openPowers(g);
    await g.page.tap('#pClose');
    assert.equal(await g.page.isVisible('#powers'), false);
    assert.equal(await g.page.isVisible('#pause'), true);
    await g.page.tap('#oPow');
    await g.page.keyboard.press('Escape');
    assert.equal(await g.page.isVisible('#powers'), false);
    assert.equal(await g.page.isVisible('#pause'), true);
    assert.equal((await g.state()).paused, true);
    await g.page.tap('#resume');
    assert.equal((await g.state()).paused, false);
    await g.close();
  });

  test('it fits on small phones: the list scrolls and Got it stays on screen', async () => {
    for (const viewport of [{ width: 390, height: 664 }, { width: 360, height: 560 }, { width: 844, height: 390 }]) {
      const g = await openGame({ viewport });
      await openPowers(g);
      const r = await g.page.evaluate(() => { const b = document.getElementById('pClose').getBoundingClientRect(), l = document.getElementById('pList');
        return { bottom: b.bottom, top: b.top, H: innerHeight, scrolls: l.scrollHeight > l.clientHeight, fade: l.classList.contains('more') }; });
      if (viewport.height > 400) assert.ok(r.bottom <= r.H && r.top >= 0, `${JSON.stringify(viewport)}: ${JSON.stringify(r)}`);
      assert.ok(r.scrolls && r.fade, `the list scrolls, fading at the bottom: ${JSON.stringify(r)}`);
      await g.close();
    }
  });
});

describe('jar too full', () => {
  // three pumpkins stacked (merging switched off) poke well above the line
  async function overfill(g) {
    await g.page.evaluate(() => { const f = window.__fs; f.noMerge = true; f.clear(); [116, 346, 576].forEach(d => f.spawn(f.MAX, 190, f.JH - d, 0)); });
    await g.page.waitForFunction(() => window.__fs.s.last === 1, null, { timeout: 5000 });
  }

  test('a full jar is not a countdown: it waits for one last drop', async () => {
    const g = await openGame();
    await overfill(g);
    await g.page.waitForTimeout(6000);
    const s = await g.state();
    assert.equal(s.over, false, 'no game over without a drop');
    assert.equal(s.last, 1, 'still waiting for the last drop');
    await g.close();
  });

  test('if the last drop leaves the jar over the line, the game ends', async () => {
    const g = await openGame();
    await overfill(g);
    await g.tapWorld(190, -60);
    assert.equal((await g.state()).last, 2, 'the drop is being judged');
    await g.page.waitForFunction(() => window.__fs.s.over, null, { timeout: 7000 });
    await g.page.waitForSelector('#over:not([hidden])');
    await g.close();
  });

  test('there is only one last drop: more taps are ignored while it settles', async () => {
    const g = await openGame();
    await overfill(g);
    await g.tapWorld(190, -60);
    const n = (await g.state()).n;
    await g.page.waitForTimeout(600); // past the normal drop cooldown
    await g.tapWorld(120, -60);
    assert.equal((await g.state()).n, n, 'no second fruit');
    await g.close();
  });

  test('if the jar is back under the line once the last drop settles, play goes on', async () => {
    const g = await openGame();
    await overfill(g);
    await g.tapWorld(190, -60);
    await g.page.evaluate(() => window.__fs.clear()); // as if the drop set off merges that emptied the top
    await g.page.waitForFunction(() => window.__fs.s.last === 0, null, { timeout: 7000 });
    assert.equal((await g.state()).over, false);
    await g.page.waitForTimeout(300);
    await g.tapWorld(190, -60);
    assert.equal((await g.state()).n, 1, 'dropping works again');
    await g.close();
  });
});

describe('menus', () => {
  test('Restart asks first: Keep playing leaves the game as it was, Restart starts over', async () => {
    const g = await openGame();
    await g.tapWorld(190, -60);
    await g.page.waitForTimeout(300);
    await g.page.tap('#pauseB');
    await g.page.tap('#oRestart');
    assert.equal(await g.page.isVisible('#rsAsk'), true, 'the question shows');
    assert.equal(await g.page.isVisible('#oRestart'), false);
    await g.page.tap('#oRestartNo');
    assert.equal(await g.page.isVisible('#rsAsk'), false);
    let s = await g.state();
    assert.equal(s.n, 1, 'the fruit is still there');
    assert.equal(s.paused, true, 'still in the menu');
    await g.page.tap('#oRestart');
    await g.page.tap('#oRestartYes');
    s = await g.state();
    assert.equal(s.n, 0, 'a fresh jar');
    assert.equal(s.paused, false);
    assert.equal(await g.page.isVisible('#pause'), false);
    await g.close();
  });

  test('closing the menu with the question still showing puts Restart back as it was', async () => {
    const g = await openGame();
    await g.page.tap('#pauseB'); await g.page.tap('#oRestart'); await g.page.tap('#resume');
    await g.page.tap('#pauseB');
    assert.equal(await g.page.isVisible('#rsAsk'), false);
    assert.equal(await g.page.isVisible('#oRestart'), true);
    await g.close();
  });

  test('the switches show their setting: crossed out and pressed state follow the choice', async () => {
    const g = await openGame();
    await g.page.tap('#pauseB');
    assert.equal(await g.page.getAttribute('#oSfx', 'aria-pressed'), 'true');
    await g.page.tap('#oSfx');
    assert.equal(await g.page.textContent('#oSfx'), 'Effects off');
    assert.equal(await g.page.getAttribute('#oSfx', 'aria-pressed'), 'false');
    assert.equal(await g.page.isVisible('#oSfx .x'), true, 'crossed out');
    assert.equal((await g.state()).muted, true);
    await g.close();
  });

  test('the start card opens the guide, power-ups and store, and each comes back to it', async () => {
    const g = await openGame({ start: false });
    for (const [tile, page, close] of [['#sGuide', '#guide', '#gClose'], ['#sPow', '#powers', '#pClose'], ['#sStore', '#store', '#shopClose']]) {
      await g.page.tap(tile);
      assert.equal(await g.page.isVisible(page), true, page + ' opens');
      assert.equal(await g.page.isVisible('#start'), false);
      await g.page.tap(close);
      assert.equal(await g.page.isVisible(page), false);
      assert.equal(await g.page.isVisible('#start'), true, page + ' comes back to the start card');
    }
    await g.page.tap('#sStore');
    await g.page.keyboard.press('Escape');
    assert.equal(await g.page.isVisible('#start'), true, 'Escape too');
    assert.equal((await g.state()).playing, false, 'the game has not started');
    await g.page.tap('#play');
    assert.equal((await g.state()).playing, true);
    assert.deepEqual(g.errors, []);
    await g.close();
  });
});

describe('store', () => {
  const jarRim = g => g.page.evaluate(() => { // the colour of the jar's left wall, halfway down
    const f = window.__fs, p = f.toScreen(-6, f.JH / 2), c = document.getElementById('c'), k = c.width / c.clientWidth;
    return [...c.getContext('2d').getImageData(Math.round(p.x * k), Math.round(p.y * k), 1, 1).data].slice(0, 3);
  });

  test('every look is free to pick: Glass and Picnic to start, one tap changes the jar and the scene, and the choice is kept', async () => {
    const g = await openGame();
    let s = await g.state();
    assert.deepEqual([s.jar, s.scene], ['glass', 'picnic']);
    const before = await jarRim(g);
    await g.page.tap('#pauseB');
    await g.page.tap('#oStore');
    assert.equal(await g.page.isVisible('#store'), true);
    assert.equal((await g.state()).paused, true, 'the game waits while you shop');
    const tiles = await g.page.$$eval('#skList .sk', bs => bs.map(b => [b.dataset.kind, b.querySelector('em').textContent, b.getAttribute('aria-pressed')]));
    assert.equal(tiles.filter(t => t[0] === 'jar').length, 6);
    assert.equal(tiles.filter(t => t[0] === 'scene').length, 6);
    assert.equal(tiles.filter(t => t[0] === 'music').length, 6);
    assert.deepEqual(tiles.filter(t => t[2] === 'true').map(t => t[1]), ['Using', 'Using', 'Using'], 'one in use in each section');
    assert.ok(tiles.filter(t => t[2] === 'false').every(t => t[1] === 'Free'), 'and the rest are free');
    await g.page.tap('[data-kind=jar][data-id=gold]');
    await g.page.tap('[data-kind=scene][data-id=night]');
    assert.equal(await g.page.getAttribute('[data-kind=jar][data-id=gold]', 'aria-pressed'), 'true');
    assert.equal(await g.page.getAttribute('[data-kind=jar][data-id=glass]', 'aria-pressed'), 'false');
    s = await g.state();
    assert.deepEqual([s.jar, s.scene], ['gold', 'night']);
    const sky = () => g.page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--sky1').trim());
    assert.equal(await sky(), '#0a1838', 'the sky turns to night');
    await g.page.tap('#shopClose');
    assert.equal(await g.page.isVisible('#pause'), true, 'back to the menu');
    await g.page.tap('#resume');
    await g.page.waitForTimeout(100);
    assert.notDeepEqual(await jarRim(g), before, 'the jar is drawn in gold');
    await g.reload();
    s = await g.state();
    assert.deepEqual([s.jar, s.scene], ['gold', 'night'], 'still picked next time');
    assert.equal(await sky(), '#0a1838');
    assert.deepEqual(g.errors, []);
    await g.close();
  });

  test('Picnic gives the sky back to the device: day or night, as it likes', async () => {
    const g = await openGame({ start: false, colorScheme: 'dark' });
    const sky = () => g.page.evaluate(() => getComputedStyle(document.body).backgroundImage.match(/rgb\([^)]*\)/g).pop());
    const dark = await sky();
    await g.page.tap('#sStore');
    await g.page.tap('[data-kind=scene][data-id=sunset]');
    assert.notEqual(await sky(), dark);
    await g.page.tap('[data-kind=scene][data-id=picnic]');
    assert.equal(await sky(), dark);
    await g.close();
  });
});
