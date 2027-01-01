// Leaving the game and coming back: the game under way is saved and taken up again.  Run: npm run test:only -- saved-game
const { describe, test, after } = require('node:test');
const assert = require('node:assert/strict');
const { openGame, closeBrowser } = require('./helpers.cjs');

after(closeBrowser);

// a jar with a few fruit at rest, and a score
async function someGame(g) {
  await g.page.evaluate(() => { const f = window.__fs; f.clear(); [[6, 70], [4, 190], [2, 300]].forEach(([t, x]) => f.spawn(t, x, f.JH - f.T[t][1], 0)); f.setScore(700); });
  await g.play(1500);
}
const seen = g => g.page.evaluate(() => ({ score: document.getElementById('score').textContent, shown: [...document.querySelectorAll('.ov')].filter(o => !o.hidden).map(o => o.id) }));
const jar = g => g.page.evaluate(() => window.__fs.balls().map(b => [b.t, Math.round(b.x), Math.round(b.y)]));

describe('coming back to a game', () => {
  test('a refresh brings the game back paused, with its jar, score and hand; Resume plays on', async () => {
    const g = await openGame();
    await someGame(g);
    const was = await g.state(), fruit = await jar(g);
    await g.reload();
    const s = await g.state();
    assert.deepEqual(await jar(g), fruit);
    assert.deepEqual([s.score, s.held, s.next, s.pw, s.nextPower], [was.score, was.held, was.next, was.pw, was.nextPower]);
    assert.deepEqual([s.playing, s.paused], [true, true]);
    assert.deepEqual(await seen(g), { score: '700', shown: ['pause'] });
    await g.page.tap('#resume');
    await g.play(600);
    await g.tapWorld(190, 100);
    await g.play(100);
    assert.equal((await g.state()).n, fruit.length + 1, 'and play goes on');
    // again, straight after a drop
    await g.reload();
    assert.equal((await g.state()).n, fruit.length + 1);
    assert.deepEqual(g.errors, []);
    await g.close();
  });

  test('a page dropped in the background, without a word, comes back too', async () => {
    const g = await openGame();
    await someGame(g);
    await g.page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
    const B = await g.openCopy();
    assert.equal(await B.evaluate(() => window.__fs.s.score), 700);
    await g.close();
  });

  test('Restart from there starts a new game; before its first drop, a refresh opens the start card', async () => {
    const g = await openGame();
    await someGame(g);
    await g.reload();
    await g.page.tap('#oRestart'); await g.page.tap('#oRestartYes');
    assert.equal((await g.state()).n, 0);
    await g.play(100);
    await g.reload();
    assert.deepEqual(await seen(g), { score: '0', shown: ['start'] });
    await g.close();
  });

  test('a game that is over does not come back', async () => {
    const g = await openGame();
    await someGame(g);
    await g.page.evaluate(() => window.__fs.gameOver());
    await g.until(() => !document.getElementById('over').hidden);
    await g.reload();
    assert.deepEqual(await seen(g), { score: '0', shown: ['start'] });
    await g.close();
  });

  test('a game left in the middle of a Blender finishes it, the big fruit in their bubbles', async () => {
    const g = await openGame();
    await g.page.evaluate(() => { const f = window.__fs; f.clear(); f.spawn(f.MAX, 120, f.JH - 116, 0); f.spawn(f.tier('Pineapple'), 300, f.JH - 90, 0); f.spawn(1, 250, 100, 0); f.give('blend'); });
    await g.play(1000);
    await g.page.tap('#blendB', { force: true });
    await g.play(1300);
    await g.reload();
    assert.equal((await g.state()).blend, true);
    assert.deepEqual(await g.page.evaluate(() => window.__fs.kept.map(k => k.t)), [11, 9]);
    await g.page.tap('#resume');
    await g.until(() => !window.__fs.s.blend, null, 9000);
    assert.deepEqual((await g.state()).tiers.sort((a, b) => a - b), [9, 11]);
    assert.deepEqual(g.errors, []);
    await g.close();
  });
});
