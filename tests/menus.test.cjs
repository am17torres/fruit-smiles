// Menus and pages: the fruit guide, the power-ups page, the pause menu and the Store.  Run: npm run test:only -- menus
const { test, describe, after } = require('node:test');
const assert = require('node:assert/strict');
const { openGame, closeBrowser } = require('./helpers.cjs');
const { mergeTwoWatermelons } = require('./game-helpers.cjs');

after(closeBrowser);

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
    await g.play(300);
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
    assert.equal(await g.page.isVisible('#powers'), true);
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
    assert.match(rows.find(r => r.name === 'Magnet').what, /4 seconds/);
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
    assert.match(bl.what, /every pineapple, watermelon and pumpkin safe/);
    last = rows[rows.length - 1];
    assert.equal(last.name, 'Secret', 'and a new secret after it');
    assert.match(last.what, /better than the Blender/);
    assert.doesNotMatch(last.what, /Party|pumpkin|Mega/i, 'no spoilers');
    await g.page.tap('#pClose');
    await g.page.tap('#resume');
    await g.page.evaluate(() => { const f = window.__fs; f.clear(); f.spawn(f.MAX, 190, f.JH - 116, 0); f.spawn(f.MAX, 190, f.JH - 340, 0); });
    await g.until(() => window.__fs.s.pw.party === 1, null, 5000);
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

describe('menus', () => {
  test('Restart asks first: Keep playing leaves the game as it was, Restart starts over', async () => {
    const g = await openGame();
    await g.tapWorld(190, -60);
    await g.play(300);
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
    await g.play(100);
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

describe('a tap outside a menu closes it', () => {
  const open = g => g.page.evaluate(() => [...document.querySelectorAll('.ov')].filter(o => !o.hidden).map(o => o.id));
  const outside = async g => { await g.page.evaluate(() => window.__clock.settle()); await g.page.touchscreen.tap(6, 400); };

  test('the pause menu: the game plays on, and the tap drops nothing', async () => {
    const g = await openGame();
    await g.page.tap('#pauseB');
    await g.page.tap('#pause h1');
    assert.deepEqual(await open(g), ['pause'], 'a tap on the card itself does nothing');
    await outside(g);
    assert.deepEqual(await open(g), []);
    const s = await g.state();
    assert.deepEqual([s.paused, s.n], [false, 0]);
    await g.close();
  });

  test('its pages go back to the menu they came from, as their own button does', async () => {
    const g = await openGame({ start: false });
    for (const [tile, page] of [['#sGuide', 'guide'], ['#sPow', 'powers'], ['#sStore', 'store']]) {
      await g.page.tap(tile);
      assert.deepEqual(await open(g), [page]);
      await outside(g);
      assert.deepEqual(await open(g), ['start'], page);
    }
    await outside(g);
    assert.deepEqual(await open(g), ['start'], 'the start card stays: there is no game behind it');
    assert.equal((await g.state()).playing, false);
    await g.close();
  });

  test('dragging from the card to outside it (the volume slider, say) does not close it', async () => {
    const g = await openGame({ device: 'Desktop Chrome', start: false });
    await g.page.click('#play');
    await g.page.click('#pauseB');
    await g.page.evaluate(() => window.__clock.settle());
    const b = await g.page.locator('#oVol').boundingBox();
    await g.page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await g.page.mouse.down();
    await g.page.mouse.move(8, b.y, { steps: 4 });
    await g.page.mouse.up();
    assert.deepEqual(await open(g), ['pause']);
    await g.page.mouse.click(8, b.y);
    assert.deepEqual(await open(g), []);
    await g.close();
  });
});
