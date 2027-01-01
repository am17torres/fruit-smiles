// Sound: music, effects, the volume slider, and coming back after interruptions.  Run: npm run test:only -- audio
// A new player's volume is 0 (silent), so the tests that listen start as a player who turned it up: openGame({ vol: 80 }).
const { test, describe, after } = require('node:test');
const assert = require('node:assert/strict');
const helpers = require('./helpers.cjs');
const { AUDIBLE, SILENT } = require('./game-helpers.cjs');

// sound plays on the sound card's time, so here the page keeps its real clock too
const openGame = options => helpers.openGame({ realTime: true, ...options });
after(helpers.closeBrowser);

describe('audio', () => {
  test('a fresh load starts silent, the volume at 0, with effects on; turned up, the first song plays', async () => {
    const g = await openGame();
    const s = await g.state();
    assert.equal(s.vol, 0);
    assert.equal(s.musicOn, false);
    assert.equal(s.track, 'sunday-orchard-combo');
    assert.equal(s.muted, false);
    assert.ok(await g.peakLevel() < SILENT, 'silent');
    await g.page.tap('#pauseB');
    assert.equal(await g.page.inputValue('#oVol'), '0');
    assert.equal(await g.page.textContent('#oSfx'), 'Effects on');
    assert.equal(await g.page.isVisible('[data-kind=music][data-id=none]'), false);
    await g.page.fill('#oVol', '80');
    await g.play(300);
    assert.ok(await g.peakLevel() > AUDIBLE, 'turned up, the music plays, heard right there in the pause menu');
    assert.deepEqual(g.errors, []);
    await g.close();
  });

  test('with music on, pressing Play starts music you can hear', async () => {
    const g = await openGame({ vol: 80 });
    const s = await g.state();
    assert.equal(s.acState, 'running');
    assert.equal(s.musOn, true);
    assert.ok(await g.peakLevel() > AUDIBLE, 'music should be audible');
    assert.deepEqual(g.errors, []);
    await g.close();
  });

  test('the Store sells six soundtracks with their covers; picking one plays it there and in the game, and is remembered', async () => {
    const g = await openGame({ vol: 80 });
    await g.page.tap('#pauseB');
    await g.page.tap('#oStore');
    const ids = await g.page.$$eval('[data-kind=music]', bs => bs.map(b => b.dataset.id));
    assert.deepEqual(ids, ['sunday-orchard-combo', 'pockets-of-sunlight', 'citrus-cascade', 'where-gems-breathe', 'citrus-creases', 'midday-market-rush']);
    await g.eventually(() => [...document.querySelectorAll('[data-kind=music] img')].every(i => i.complete && i.naturalWidth > 0));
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
    await g.reload({ fresh: true });
    await g.page.tap('#play');
    await g.until(() => window.__fs.s.playing);
    assert.equal((await g.state()).track, 'midday-market-rush', 'remembered');
    assert.deepEqual(g.errors, []);
    await g.close();
  });

  test('one volume slider sets the level of the music and the sound effects, and is remembered', async () => {
    const g = await openGame({ vol: 80 });
    const loud = await g.peakLevel();
    await g.page.tap('#pauseB');
    assert.equal(await g.page.inputValue('#oVol'), '80');
    await g.page.fill('#oVol', '30');
    await g.play(300);
    const quiet = await g.peakLevel();
    assert.ok(quiet > SILENT && quiet < loud * 0.4, `quieter music, heard right there in the pause menu (${quiet} against ${loud})`);
    await g.page.tap('#resume');
    await g.page.tap('#pauseB');
    await g.page.fill('#oVol', '0');
    await g.page.tap('#resume');
    await g.play(300);
    await g.tapWorld(190, 200);
    assert.ok(await g.peakLevel(800) < SILENT, 'at 0, music and the drop are both silent');
    await g.reload({ fresh: true });
    await g.page.tap('#play');
    await g.until(() => window.__fs.s.playing);
    assert.equal((await g.state()).vol, 0, 'remembered');
    await g.close();
  });

  test('music stops while the page is hidden, and carries on from there when it comes back', async () => {
    const g = await openGame({ vol: 80 });
    await g.until(() => window.__fs.s.musAt > 1);
    const hide = h => g.page.evaluate(h => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); document.dispatchEvent(new Event('visibilitychange')); }, h);
    await hide(true);
    await g.play(900);
    const at = (await g.state()).musAt;
    assert.equal((await g.state()).paused, true, 'the game pauses');
    await g.play(500);
    assert.equal((await g.state()).musAt, at, 'the song stopped');
    await hide(false);
    await g.until(at => window.__fs.s.musAt > at + .3, at);
    assert.ok((await g.state()).musAt < at + 3, 'carried on rather than starting over');
    assert.equal((await g.state()).paused, true, 'still paused, with music playing');
    await g.close();
  });

  test('sound wakes up after the phone interrupts it', async () => {
    const g = await openGame({ vol: 80 });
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
    await g.play(300);
    assert.equal((await g.state()).acState, 'running');
    assert.ok(await g.peakLevel() > AUDIBLE, 'music should be back');
    await g.close();
  });

  test('music keeps playing while paused, and stops on game over', async () => {
    const g = await openGame({ vol: 80 });
    await g.page.tap('#pauseB');
    assert.ok(await g.peakLevel() > AUDIBLE, 'playing in the pause menu');
    await g.page.tap('#resume');
    await g.page.evaluate(() => window.__fs.gameOver());
    await g.play(1500);
    assert.ok(await g.peakLevel(300) < SILENT, 'quiet on game over');
    await g.close();
  });
});
