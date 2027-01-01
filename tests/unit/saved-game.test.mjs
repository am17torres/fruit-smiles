// The game under way, saved as the page is left and taken up again when it opens (src/game/saved-game.js): a second Game
// with the same store stands in for the page opened again.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { APPLE, COCO, LIME, MAX, PINE, PLUM, STRAW, rad } from '../../src/content/fruits.js';
import { SavedGame } from '../../src/game/saved-game.js';
import { JH, JW } from '../../src/physics/units.js';
import { dropAt, memoryStore, playing, run, state, withSeed } from './support.mjs';

// a game whose page saves it, as main.js sets it up
function page(store = memoryStore()) {
  const { game, heard } = playing({ store });
  return { game, heard, store, saved: new SavedGame({ game, store }).listen(game.events) };
}

// the page is left and opened again: what it comes back with
function reopen(p) {
  p.saved.save();
  const q = page(p.store);
  q.back = q.saved.restore();
  return q;
}

test('a game left and come back to is the same game: the jar, the score, the hand, the power-ups and the climb', () =>
  withSeed(4, () => {
    const p = page();
    for (let i = 0; i < 45; i++) dropAt(p.game, 40 + ((i * 97) % (JW - 80)));
    p.game.hand.aimX = 77;
    p.game.step();
    const q = reopen(p);
    assert.ok(q.back);
    assert.deepEqual(state(q.game), state(p.game));
    for (const part of ['scores', 'climb', 'danger']) assert.deepEqual({ ...q.game[part] }, { ...p.game[part] }, part);
    assert.deepEqual(q.game.rewards.snapshot(), p.game.rewards.snapshot());
    assert.equal(q.game.clock.time, p.game.clock.time);
    assert.equal(q.game.hand.aimX, 77);
    assert.ok(q.heard.some(([e]) => e === 'restored'));
    // it plays on, and its new fruit have ids of their own
    assert.ok(dropAt(q.game, JW / 2));
    const ids = q.game.physics.bodies.map(b => b.id);
    assert.equal(new Set(ids).size, ids.length);
  }));

test('a settled pile holds still when it comes back', () =>
  withSeed(5, () => {
    const p = page();
    p.game.noMerge = true;
    for (let i = 0; i < 25; i++) dropAt(p.game, 40 + ((i * 97) % (JW - 80)));
    run(p.game, 6);
    const q = reopen(p);
    q.game.noMerge = true;
    run(q.game, 2);
    const moved = q.game.physics.bodies.map((b, i) => {
      const o = p.game.physics.bodies[i];
      return Math.hypot(b.x - o.x, b.y - o.y);
    });
    assert.ok(Math.max(...moved) < 2, `a fruit moved ${Math.max(...moved)}`);
  }));

test('Undo still takes back the last drop after coming back', () =>
  withSeed(6, () => {
    const p = page();
    for (let i = 0; i < 6; i++) dropAt(p.game, 60 + i * 50);
    run(p.game, 1);
    const before = state(p.game);
    dropAt(p.game, JW / 2);
    run(p.game, 1);
    const q = reopen(p);
    q.game.rewards.pw.undo = 1;
    q.game.undo();
    const after = state(q.game);
    assert.deepEqual([after.fruit, after.held, after.next], [before.fruit, before.held, before.next]);
  }));

test('a new best is still a new best after coming back', () =>
  withSeed(7, () => {
    const store = memoryStore({ fs_record: { score: 5, stars: 0 } }),
      p = page(store);
    p.game.spawn(APPLE, JW / 2 - 40, JH - 50);
    p.game.spawn(APPLE, JW / 2 + 40, JH - 50);
    run(p.game, 1);
    const { score, stars } = p.game.scores;
    assert.ok(score > 5);
    assert.ok(reopen(p).game.records.isNewBest(stars, score));
  }));

// leaves the game `at` seconds after start(game), and checks it ends up as it does played straight through
function through(name, set, start, at) {
  test(`${name} goes on where it was`, () => {
    const end = leave =>
      withSeed(8, () => {
        let p = page();
        set(p.game);
        run(p.game, 1);
        start(p.game);
        run(p.game, at);
        if (leave) {
          assert.ok(p.game.blend || p.game.party || p.game.shock || p.game.magnet.hop, 'left in the middle of it');
          p = reopen(p);
          assert.ok(p.back);
        }
        run(p.game, 9);
        const g = p.game;
        assert.ok(!g.blend && !g.party && !g.shock && !g.magnet.hop, 'it is over');
        // (how many power-ups, not which: that is drawn by chance)
        const { blend, party, ...rest } = g.rewards.pw,
          earned = Object.values(rest).reduce((a, n) => a + n);
        return { score: g.scores.score, fruit: g.physics.bodies.map(b => b.t).sort(), blend, party, earned };
      });
    assert.deepEqual(end(true), end(false));
  });
}
const give = (g, k) => (g.rewards.pw[k] = 1);
through(
  'the Blender, its big fruit in their bubbles,',
  g => [PINE, LIME, MAX, PLUM].forEach((t, i) => g.spawn(t, 70 + i * 80, JH - 60 - i * 110)),
  g => (give(g, 'blend'), g.startBlend()),
  1.5,
);
through(
  'the Blender, its smoothie made,',
  g => [PINE, LIME, PLUM].forEach((t, i) => g.spawn(t, 90 + i * 100, JH - 100)),
  g => (give(g, 'blend'), g.startBlend()),
  4,
);
through(
  'a Fruit Party, a pair in the air,',
  g => [STRAW, COCO, STRAW].forEach((t, i) => g.spawn(t, 40 + i * 150, JH - rad(t))),
  g => (give(g, 'party'), g.startParty()),
  0.6,
);
through(
  'the Magnet, the twin floating over,',
  g => [PLUM, COCO, PLUM].forEach((t, i) => g.spawn(t, 50 + i * 140, JH - rad(t))),
  g => {
    give(g, 'magnet');
    g.usePower('magnet');
    g.tap(g.physics.bodies[0].x, g.physics.bodies[0].y);
  },
  0.3,
);
through(
  'a Mega splash, its shockwave spreading,',
  g => g.spawn(LIME, 30, 40),
  g => {
    g.merge(g.spawn(MAX, 200, JH - 120), g.spawn(MAX, 210, JH - 120));
  },
  0.1,
);

test('nothing comes back from a game that has not begun, one that is over, or a demo', () =>
  withSeed(9, () => {
    const p = page();
    run(p.game, 1);
    assert.equal(reopen(p).back, false, 'not begun');
    dropAt(p.game, JW / 2);
    assert.ok(reopen(p).back);
    p.game.end();
    assert.equal(page(p.store).saved.restore(), false, 'over: forgotten at once');

    const q = page();
    dropAt(q.game, JW / 2);
    run(q.game, 1);
    q.saved.save();
    const game = page(q.store).game,
      demo = new SavedGame({ game, store: q.store });
    game.demos.blender();
    run(game, 1);
    demo.save();
    assert.equal(reopen(q).game.physics.bodies.length, 1, "a demo leaves the saved game as it was, and isn't saved");
  }));

test('a copy left paused does not put its old jar over the one played since', () =>
  withSeed(10, () => {
    const p = page();
    dropAt(p.game, 100);
    run(p.game, 1);
    const old = reopen(p); // opened, never played on
    dropAt(p.game, 250);
    run(p.game, 1);
    p.saved.save();
    old.saved.save();
    assert.equal(page(p.store).saved.restore() && p.store.get('fs_game').fruit.length, 2);
  }));

test('a saved game of another version, or no game at all, starts a new one', () =>
  withSeed(11, () => {
    for (const fs_game of [{ v: 0, fruit: [] }, { v: 1, time: 5, uid: 3, fruit: [{ t: 99 }] }, 'nonsense', 7]) {
      const p = page(memoryStore({ fs_game }));
      assert.equal(p.saved.restore(), false);
      assert.equal(p.game.physics.bodies.length, 0);
      assert.ok(dropAt(p.game, JW / 2), 'and it plays');
    }
  }));
