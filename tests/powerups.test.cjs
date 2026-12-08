// Power-ups: rewards, the Blender, Fruit Party and Undo.  Run: npm run test:only -- powerups
const { test, describe, after } = require('node:test');
const assert = require('node:assert/strict');
const { openGame, closeBrowser } = require('./helpers.cjs');
const { mergePair, mergeTwoWatermelons, stageWatch, smoothie } = require('./game-helpers.cjs');

after(closeBrowser);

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
    await g.withRandom(0.8, () => window.__fs.setScore(1150)); // two rewards in one go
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

  test('reward schedule: 500, then 1150, 1865, 2652', async () => {
    const g = await openGame();
    await g.page.evaluate(() => window.__fs.setScore(499));
    assert.equal((await g.state()).nextPower, 500, 'no reward below 500');
    const steps = [];
    for (const v of [500, 1150, 1865]) {
      await g.page.evaluate(v => window.__fs.setScore(v), v);
      steps.push((await g.state()).nextPower);
    }
    assert.deepEqual(steps, [1150, 1865, 2652]);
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

  test('Magnet: its button asks for a fruit; tapping one brings its twin hopping over the fruit between them', async () => {
    const g = await openGame();
    await g.page.evaluate(() => { const f = window.__fs; f.clear(); f.spawn(6, 62, f.JH - 61, 0); f.spawn(6, f.JW - 62, f.JH - 61, 0); f.spawn(5, 190, f.JH - 53, 0); f.give('magnet'); });
    await g.page.waitForTimeout(600);
    await g.page.tap('#p_magnet');
    assert.equal(await g.page.textContent('#hint'), 'Tap a fruit to pull in its twin');
    assert.equal((await g.state()).mode, 'magnet');
    await g.tapWorld(62, 560 - 61);
    await g.page.waitForTimeout(900);
    const s = await g.state();
    const T = await g.page.evaluate(() => window.__fs.T);
    assert.deepEqual(s.tiers.map(t => T[t][0]).sort(), ['Apple', 'Dragon fruit'], 'the two oranges made a dragon fruit');
    assert.equal(s.pw.magnet, 0);
    assert.equal(s.mode, '');
    assert.equal(await g.page.isVisible('#hint'), false);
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
