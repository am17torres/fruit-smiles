// Playing with friends: host a game, share the code, see everyone's score ranked.
// Each player is a real game page; they share named rooms through the fake `room` in fake-room.cjs,
// which behaves like the artifact platform's and logs everything a page sends.
const { test, describe, after } = require('node:test');
const assert = require('node:assert/strict');
const { openGame, closeBrowser, getBrowser } = require('./helpers.cjs');
const { createRelay, addBot } = require('./fake-room.cjs');

after(closeBrowser);

const NOMP = /signed in to Claude/;
const ready = g => g.page.waitForFunction(() => window.__fs.s.mp.api !== 'pending');
async function setup(g, name, fruit) {
  await ready(g);
  await g.page.click('#mpOpen');
  await g.page.fill('#mpName', name);
  if (fruit) await g.page.click(`#mpAvs [aria-label="${fruit}"]`);
}
async function host(g, name, fruit) {
  await setup(g, name, fruit);
  await g.page.click('#mpHost');
  await g.page.waitForFunction(() => window.__fs.s.mp.code);
  return (await g.state()).mp.code;
}
async function join(g, name, fruit, code) {
  await setup(g, name, fruit);
  await g.page.fill('#mpCode', code);
  await g.page.click('#mpJoin');
  await g.page.waitForFunction(() => window.__fs.s.mp.code);
}
// what a list shows, one line per player: "1. Ana (you): 500"
const rows = (g, sel) => g.page.evaluate(s => [...document.querySelectorAll(s + ' li')].map(li => li.getAttribute('aria-label')), sel);
const until = (g, sel, want) => g.page.waitForFunction(([s, w]) => JSON.stringify([...document.querySelectorAll(s + ' li')].map(li => li.getAttribute('aria-label'))) === JSON.stringify(w), [sel, want], { timeout: 4000 })
  .catch(async () => assert.deepEqual(await rows(g, sel), want));
const setScore = (g, v) => g.page.evaluate(v => window.__fs.setScore(v), v);
const box = (g, sel) => g.page.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right }; }, sel);

describe('hosting and joining', () => {
  test('hosting gives a 4-character code, and a friend joins with it', async () => {
    const relay = createRelay();
    const A = await openGame({ start: false, room: relay }), B = await openGame({ start: false, room: relay });
    const code = await host(A, 'Ana', 'Plum');
    assert.match(code, /^[A-HJ-NP-Z2-9]{4}$/, 'easy to read out: no 0/O, 1/I/L');
    assert.equal(await A.page.textContent('#mpShow'), code);
    await until(A, '#mpWho', ['1. Ana (you): 0']);
    assert.equal(await A.page.isVisible('#mpAlone'), true, 'says nobody else is here yet');
    await join(B, 'Ben', 'Orange', ' ' + code.toLowerCase() + ' '); // typed loosely
    await until(A, '#mpWho', ['1. Ana (you): 0', '1. Ben: 0']);
    await until(B, '#mpWho', ['1. Ben (you): 0', '1. Ana: 0']);
    assert.equal(await A.page.isVisible('#mpAlone'), false);
    // each sees the other's chosen fruit
    const avs = await B.page.evaluate(() => window.__fs.board().map(e => [e.n, window.__fs.T[e.a][0]]));
    assert.deepEqual(avs.sort(), [['Ana', 'Plum'], ['Ben', 'Orange']]);
    assert.deepEqual([...A.errors, ...B.errors], []);
    await A.close(); await B.close();
  });

  test('everyone sees everyone\'s score, ranked, as it changes', async () => {
    const relay = createRelay();
    const A = await openGame({ start: false, room: relay }), B = await openGame({ start: false, room: relay });
    const code = await host(A, 'Ana', 'Plum');
    await join(B, 'Ben', 'Kiwi', code);
    await A.page.click('#mpGo'); await B.page.click('#mpGo');
    assert.equal((await A.state()).playing && (await B.state()).playing, true, 'both are playing');
    assert.equal(await A.page.isVisible('#board'), true, 'the scores are on screen during play');
    await setScore(A, 500);
    await until(B, '#board', ['1. Ana: 500', '2. Ben (you): 0']);
    await setScore(B, 900);
    await until(A, '#board', ['1. Ben: 900', '2. Ana (you): 500']);
    await setScore(A, 900); // a tie shares the place
    await until(B, '#board', ['1. Ben (you): 900', '1. Ana: 900']);
    await A.close(); await B.close();
  });

  test('a third player and their scores reach everyone', async () => {
    const relay = createRelay();
    const A = await openGame({ start: false, room: relay });
    const code = await host(A, 'Ana');
    await A.page.click('#mpGo');
    const c = await addBot(await getBrowser(), relay, code, { n: 'Cleo', a: 9, s: 120 });
    const d = await addBot(await getBrowser(), relay, code, { n: 'Dev', a: 3, s: 4500 });
    await until(A, '#board', ['1. Dev: 4,500', '2. Cleo: 120', '3. Ana (you): 0']);
    await c.set({ s: 9000 });
    await until(A, '#board', ['1. Cleo: 9,000', '2. Dev: 4,500', '3. Ana (you): 0']);
    await c.close(); await d.close(); await A.close();
  });
});

describe('what is shared', () => {
  test('only the name, the fruit and the score ever leave a player\'s device', async () => {
    const relay = createRelay();
    const A = await openGame({ start: false, room: relay }), B = await openGame({ start: false, room: relay });
    const code = await host(A, 'Ana', 'Apple');
    await join(B, 'Maximilianus the Great', 'Coconut', code);
    await A.page.click('#mpGo'); await B.page.click('#mpGo');
    await setScore(A, 300); await setScore(B, 1200);
    await A.page.evaluate(() => window.__fs.gameOver());
    await A.page.waitForTimeout(1100);
    await A.page.click('#again');
    await setScore(A, 80);
    await A.page.waitForTimeout(300);
    await B.page.click('#pauseB'); await B.page.click('#oFriends'); await B.page.click('#mpLeave');
    await A.page.waitForTimeout(300);
    assert.ok(relay.log.length >= 6, `${relay.log.length} updates sent`);
    for (const { patch } of relay.log) {
      assert.deepEqual(Object.keys(patch).filter(k => !['n', 'a', 's'].includes(k)), [], `only n, a and s: ${JSON.stringify(patch)}`);
      if ('n' in patch) assert.ok(typeof patch.n === 'string' && patch.n.length > 0 && [...patch.n].length <= 14, `a name of up to 14 characters: ${patch.n}`);
      if ('a' in patch) assert.ok(Number.isInteger(patch.a) && patch.a >= 0 && patch.a < 12, `a fruit: ${patch.a}`);
      if ('s' in patch) assert.ok(Number.isInteger(patch.s) && patch.s >= 0, `a score: ${patch.s}`);
    }
    assert.ok(relay.log.some(l => l.patch.n === 'Maximilianus t'), 'long names are cut to 14 characters');
    assert.ok(relay.log.some(l => l.patch.s === 0 && !('n' in l.patch)), 'a new game shares its fresh 0');
    await A.close(); await B.close();
  });

  test('a name is shown as text, never as markup', async () => {
    const relay = createRelay();
    const A = await openGame({ start: false, room: relay }), B = await openGame({ start: false, room: relay });
    const code = await host(A, 'Ana');
    await join(B, '<b>Hi</b>', null, code);
    await until(A, '#mpWho', ['1. <b>Hi</b>: 0', '1. Ana (you): 0'].sort((x, y) => (x.includes('you') ? -1 : y.includes('you') ? 1 : 0)));
    const r = await A.page.evaluate(() => { const li = [...document.querySelectorAll('#mpWho li')].find(l => !l.classList.contains('me')); return { text: li.querySelector('span').textContent, tags: li.querySelector('span').children.length }; });
    assert.deepEqual(r, { text: '<b>Hi</b>', tags: 0 });
    await A.close(); await B.close();
  });

  test('odd data from another page cannot break the board', async () => {
    const relay = createRelay();
    const A = await openGame({ start: false, room: relay });
    const code = await host(A, 'Ana');
    await A.page.click('#mpGo');
    const bots = [
      await addBot(await getBrowser(), relay, code, { n: 'Zed', a: 99, s: 'lots' }),       // bad fruit and score
      await addBot(await getBrowser(), relay, code, { s: 5000 }),                          // no name yet: not shown
      await addBot(await getBrowser(), relay, code, { n: 'Neg', a: 2.5, s: -40 }),
    ];
    await until(A, '#board', ['1. Ana (you): 0', '1. Neg: 0', '1. Zed: 0']);
    const avs = await A.page.evaluate(() => window.__fs.board().map(e => e.a));
    assert.deepEqual(avs, [1, 0, 0], 'unknown fruit fall back to a blueberry');
    assert.deepEqual(A.errors, []);
    for (const b of bots) await b.close();
    await A.close();
  });
});

describe('coming and going', () => {
  test('leaving takes you off everyone\'s board, and closing the game does too', async () => {
    const relay = createRelay();
    const A = await openGame({ start: false, room: relay }), B = await openGame({ start: false, room: relay });
    const code = await host(A, 'Ana');
    await join(B, 'Ben', null, code);
    const c = await addBot(await getBrowser(), relay, code, { n: 'Cleo', a: 4, s: 10 });
    await A.page.click('#mpGo'); await B.page.click('#mpGo');
    await until(A, '#board', ['1. Cleo: 10', '2. Ana (you): 0', '2. Ben: 0']);
    await B.page.click('#pauseB');
    assert.equal(await B.page.textContent('#oFriends'), 'Friends · ' + code, 'the menu shows the game you are in');
    await B.page.click('#oFriends'); await B.page.click('#mpLeave');
    assert.match(await B.page.textContent('#mpMsg'), /left/);
    assert.equal((await B.state()).mp.code, '');
    await B.page.click('#mpBack'); await B.page.click('#resume');
    assert.equal(await B.page.isVisible('#board'), false, 'back to solo: no scores row');
    await until(A, '#board', ['1. Cleo: 10', '2. Ana (you): 0']);
    await c.close();
    await until(A, '#board', ['1. Ana (you): 0']);
    await A.close(); await B.close();
  });

  test('if the room drops, play carries on solo', async () => {
    const relay = createRelay();
    const A = await openGame({ start: false, room: relay });
    const code = await host(A, 'Ana');
    await A.page.click('#mpGo');
    await relay.kill(A.page, 'fs-' + code.toLowerCase());
    await A.page.waitForFunction(() => !window.__fs.s.mp.code);
    assert.equal(await A.page.isVisible('#board'), false);
    assert.equal((await A.state()).playing, true);
    assert.deepEqual(A.errors, []);
    await A.close();
  });

  test('joining from the menu mid-game keeps your score and goes back to the game', async () => {
    const relay = createRelay();
    const A = await openGame({ start: true, room: relay });
    await ready(A);
    await setScore(A, 700);
    await A.page.click('#pauseB'); await A.page.click('#oFriends');
    await A.page.fill('#mpName', 'Ana'); await A.page.click('#mpHost');
    await A.page.waitForFunction(() => window.__fs.s.mp.code);
    assert.equal(await A.page.textContent('#mpGo'), 'Back to game');
    await A.page.click('#mpGo');
    const s = await A.state();
    assert.equal(s.paused, false); assert.equal(s.score, 700);
    await until(A, '#board', ['1. Ana (you): 700']);
    assert.ok(relay.log.some(l => l.patch.s === 700), 'friends get your score as it stands');
    await A.close();
  });

  test('typing a name does not pause, drop or undo', async () => {
    const relay = createRelay();
    const A = await openGame({ start: true, room: relay });
    await ready(A);
    await A.page.click('#pauseB'); await A.page.click('#oFriends');
    const n0 = (await A.state()).n;
    await A.page.click('#mpName');
    await A.page.keyboard.type('Pia Zed '); // one p (pause key), then a space (drop key)
    const s = await A.state();
    assert.equal(await A.page.inputValue('#mpName'), 'Pia Zed ');
    assert.equal(s.paused, true, 'p did not unpause');
    assert.equal(s.n, n0, 'space did not drop a fruit');
    await A.close();
  });
});

describe('when playing with friends is not possible', () => {
  test('without the room (signed out or a public link) the game says why, and solo play is untouched', async () => {
    const g = await openGame({ start: false });
    await ready(g);
    await g.page.click('#mpOpen');
    assert.match(await g.page.textContent('#mpMsg'), NOMP);
    assert.equal(await g.page.isDisabled('#mpHost'), true);
    assert.equal(await g.page.isDisabled('#mpJoin'), true);
    await g.page.click('#mpBack');
    await g.page.click('#play');
    assert.equal((await g.state()).playing, true);
    assert.equal(await g.page.isVisible('#board'), false);
    assert.deepEqual(g.errors, []);
    await g.close();
  });

  test('if the platform refuses the join, the player is told why', async () => {
    const relay = createRelay();
    const g = await openGame({ start: false, room: relay, roomMode: 'deny' });
    await setup(g, 'Ana');
    await g.page.click('#mpHost');
    await g.page.waitForFunction(() => /signed in/.test(document.getElementById('mpMsg').textContent));
    assert.equal(await g.page.isVisible('#mpSetup'), true, 'still on the setup card');
    await g.close();
  });

  test('a code must be 4 letters or numbers, and a name comes first', async () => {
    const relay = createRelay();
    const g = await openGame({ start: false, room: relay });
    await setup(g, '');
    await g.page.click('#mpHost');
    assert.equal(await g.page.textContent('#mpMsg'), 'Type your name first');
    await g.page.fill('#mpName', 'Ana');
    await g.page.fill('#mpCode', 'ab');
    await g.page.click('#mpJoin');
    assert.equal(await g.page.textContent('#mpMsg'), 'A game code is 4 letters or numbers');
    assert.equal(relay.rooms.size, 0, 'nothing was joined');
    await g.close();
  });
});

describe('scores on screen', () => {
  const crowd = async (opts, n) => {
    const relay = createRelay();
    const A = await openGame({ start: false, room: relay, ...opts });
    const code = await host(A, 'Ana');
    await A.page.click('#mpGo');
    const names = ['Bea', 'Charlie', 'Dev', 'Eun-ji', 'Francesca', 'Gus', 'Hiro', 'Ivy'], bots = [];
    for (let i = 0; i < n - 1; i++) bots.push(await addBot(await getBrowser(), relay, code, { n: names[i], a: (i * 5) % 12, s: 4000 - i * 650 }));
    await setScore(A, 1500);
    await A.page.waitForFunction(k => window.__fs.board().length === k, n);
    await A.page.waitForTimeout(150);
    return { A, done: async () => { for (const b of bots) await b.close(); await A.close(); } };
  };

  test('on a phone the scores sit in a row under the top bar, clear of the jar', async () => {
    const { A, done } = await crowd({}, 3);
    const b = await box(A, '#board'), top = await box(A, '#top');
    const head = await A.page.evaluate(() => window.__fs.toScreen(0, -130).y);
    assert.ok(b.top >= top.bottom - 1, `below the top bar: ${b.top} vs ${top.bottom}`);
    assert.ok(b.bottom <= head + 1, `above the jar's head room: ${b.bottom} vs ${head}`);
    assert.deepEqual(await rows(A, '#board'), ['1. Bea: 4,000', '2. Charlie: 3,350', '3. Ana (you): 1,500']);
    const names = await A.page.evaluate(() => [...document.querySelectorAll('#board li span')].map(s => getComputedStyle(s).display));
    assert.ok(names.every(d => d !== 'none'), 'three players fit with their names');
    await done();
  });

  test('a phone with many friends shows the leaders and you, plus how many more', async () => {
    const { A, done } = await crowd({}, 7);
    const r = await rows(A, '#board');
    assert.equal(r[0], '1. Bea: 4,000');
    assert.ok(r.includes('5. Ana (you): 1,500'), JSON.stringify(r));
    const more = r[r.length - 1];
    assert.match(more, /^\d more$/);
    assert.equal(r.length - 1 + parseInt(more), 7, 'shown plus the count is everyone');
    const fit = await A.page.evaluate(() => { const b = document.getElementById('board'); return b.scrollWidth <= b.clientWidth + 1; });
    assert.ok(fit, 'nothing is cut off');
    // everyone is still listed in full in the menu
    await A.page.click('#pauseB'); await A.page.click('#oFriends');
    assert.equal((await rows(A, '#mpWho')).length, 7);
    await done();
  });

  test('a small 360px phone fits with friends', async () => {
    const { A, done } = await crowd({ viewport: { width: 360, height: 640 } }, 5);
    const r = await A.page.evaluate(() => ({ sw: document.documentElement.scrollWidth, board: document.getElementById('board').getBoundingClientRect().right, meter: document.getElementById('meter').getBoundingClientRect().right }));
    assert.ok(r.sw <= 360 && r.board <= 360 && r.meter <= 360, JSON.stringify(r));
    await done();
  });

  test('on a wide screen the scores sit in a column beside the jar, everyone listed', async () => {
    const { A, done } = await crowd({ device: 'Desktop Chrome', viewport: { width: 1440, height: 900 } }, 7);
    assert.equal(await A.page.getAttribute('#board', 'class'), 'side');
    const b = await box(A, '#board'), lg = await box(A, '#legend');
    assert.ok(b.right < lg.left && b.left > 0, `left of the fruit guide: ${JSON.stringify(b)} vs ${lg.left}`);
    assert.equal((await rows(A, '#board')).length, 7);
    await done();
  });

  test('the game-over card shows how everyone did', async () => {
    const relay = createRelay();
    const A = await openGame({ start: false, room: relay }), B = await openGame({ start: false, room: relay });
    const code = await host(A, 'Ana');
    await join(B, 'Ben', null, code);
    await A.page.click('#mpGo'); await B.page.click('#mpGo');
    await setScore(B, 2000); await setScore(A, 1200);
    await A.page.evaluate(() => window.__fs.gameOver());
    await A.page.waitForSelector('#over:not([hidden])');
    await until(A, '#fWho', ['1. Ben: 2,000', '2. Ana (you): 1,200']);
    await A.close(); await B.close();
  });
});

describe('short screens', () => {
  const reach = async (g, sel) => { await g.page.click(sel, { timeout: 3000 }); };
  test('the friends card fits a short laptop window, Back button and all', async () => {
    const g = await openGame({ start: false, device: 'Desktop Chrome', viewport: { width: 1200, height: 609 }, roomMode: 'none' });
    await ready(g);
    await g.page.click('#mpOpen');
    await g.page.waitForSelector('#mpMsg:not(:empty)');
    await g.page.waitForTimeout(600);
    const c = await box(g, '#mp .card'), back = await box(g, '#mpBack');
    assert.ok(c.top >= 0 && back.bottom <= 609, `card ${JSON.stringify(c)}, Back ${JSON.stringify(back)}`);
    await g.close();
  });

  test('on a phone held sideways the cards scroll, so every button can be reached', async () => {
    const g = await openGame({ start: false, viewport: { width: 844, height: 340 }, roomMode: 'none' });
    await ready(g);
    await reach(g, '#mpOpen');
    await g.page.waitForTimeout(600);
    assert.ok((await box(g, '#mp h1')).top >= 0, 'the title is not cut off at the top');
    await reach(g, '#mpBack');
    await g.page.waitForFunction(() => document.getElementById('mp').hidden);
    await reach(g, '#play');
    await g.page.waitForFunction(() => window.__fs.s.playing);
    await g.close();
  });
});

describe('small comforts', () => {
  test('your name, fruit and last code are remembered', async () => {
    const relay = createRelay();
    const A = await openGame({ start: false, room: relay });
    const code = await host(A, 'Ana', 'Pineapple');
    await A.page.click('#mpLeave'); await A.page.click('#mpBack');
    await A.page.click('#mpOpen');
    assert.equal(await A.page.inputValue('#mpName'), 'Ana');
    assert.equal(await A.page.inputValue('#mpCode'), code);
    assert.equal(await A.page.getAttribute('#mpAvs [aria-checked="true"]', 'aria-label'), 'Pineapple');
    await A.close();
  });

  test('Copy code puts the code on the clipboard', async () => {
    const relay = createRelay();
    const A = await openGame({ start: false, room: relay });
    await A.context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const code = await host(A, 'Ana');
    await A.page.click('#mpCopy');
    await A.page.waitForFunction(() => document.getElementById('mpCopy').textContent !== 'Copy code');
    assert.equal(await A.page.textContent('#mpCopy'), 'Copied!');
    assert.equal(await A.page.evaluate(() => navigator.clipboard.readText()), code);
    await A.close();
  });
});
