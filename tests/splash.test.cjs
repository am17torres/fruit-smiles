// Mega splash, stars, score and best, and a jar too full.  Run: npm run test:only -- splash
const { test, describe, after } = require('node:test');
const assert = require('node:assert/strict');
const { openGame, closeBrowser } = require('./helpers.cjs');
const { mergePair, stageWatch, smoothie } = require('./game-helpers.cjs');

after(closeBrowser);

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
    // 9 s: long enough for all of it, the blueberries' goodbye included (the pumpkin and the splash move the climb)
    const w = await stageWatch(g, 9000);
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

describe('jar too full', () => {
  // four pumpkins stacked (merging switched off) poke well above the line, and stay over it once the tower slumps
  // against the wall: two can't sit side by side. (Three slumped to just under the line once fruit got 2% smaller.)
  async function overfill(g) {
    await g.page.evaluate(() => { const f = window.__fs; f.noMerge = true; f.clear(); [116, 346, 576, 806].forEach(d => f.spawn(f.MAX, 190, f.JH - d, 0)); });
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
