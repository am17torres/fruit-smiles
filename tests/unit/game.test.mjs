// The rules of play, with nobody watching: the Game aggregate driven by script (see support.mjs), as a new feature
// would drive it. These run in Node in well under a second; the browser suites (tests/*.test.cjs) cover the page.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { T } from '../../src/content/fruits.js';
import { JH, JW } from '../../src/physics/units.js';
import { dropAt, playing, run, state, withSeed } from './support.mjs';

test('a dropped fruit falls into the jar and comes to rest on its floor', () =>
  withSeed(1, () => {
    const { game, heard } = playing();
    game.hand.held = 2;
    assert.ok(dropAt(game, JW / 2), 'the drop is allowed');
    assert.ok(heard.some(([e]) => e === 'dropped'));
    run(game, 3);
    const [b] = game.physics.bodies;
    assert.equal(game.physics.bodies.length, 1);
    assert.equal(b.t, 2);
    assert.ok(Math.abs(b.vy) < 5, `at rest (vy ${b.vy})`);
    assert.ok(b.y > JH * 0.8 && b.y < JH, `on the floor (y ${b.y})`);
    assert.ok(b.x > 0 && b.x < JW);
  }));

test('two fruit of a kind that touch merge into the next size up, and score', () =>
  withSeed(2, () => {
    const { game, heard } = playing();
    game.hand.held = 3;
    dropAt(game, JW / 2);
    run(game, 1.5);
    game.hand.held = 3;
    dropAt(game, JW / 2);
    run(game, 2);
    assert.deepEqual(
      game.physics.bodies.map(b => b.t),
      [4],
    );
    assert.ok(game.scores.score > 0, 'a merge scores');
    assert.ok(
      heard.some(([e, t]) => e === 'merged' && t === 3),
      'merged (3, combo) is told',
    );
  }));

test("the next fruit becomes the one in hand, and both are small fruit (a hand never deals what it can't drop)", () =>
  withSeed(3, () => {
    const { game } = playing();
    for (let i = 0; i < 30; i++) {
      const next = game.hand.next;
      dropAt(game, 40 + ((i * 97) % (JW - 80)));
      assert.equal(game.hand.held, next);
      assert.ok(game.hand.next >= 0 && game.hand.next < T.length / 2, `next ${game.hand.next}`);
    }
  }));

test('the same seed plays the same game: the rules are deterministic', () => {
  const play = seed =>
    withSeed(seed, () => {
      const { game } = playing();
      for (let i = 0; i < 25; i++) {
        dropAt(game, 30 + ((i * 131) % (JW - 60)));
        run(game, 0.4);
      }
      run(game, 2);
      return state(game);
    });
  const a = play(7);
  assert.deepEqual(play(7), a);
  assert.ok(a.fruit.length > 1);
  assert.notDeepEqual(play(8), a, 'a different seed, a different game');
});

test('Undo takes back the last drop: the jar, the score and the hand as they were', () =>
  withSeed(4, () => {
    const { game, heard } = playing();
    game.hand.held = 3;
    dropAt(game, JW / 2);
    run(game, 1.5);
    const before = state(game);
    game.rewards.pw.undo = 1;
    // the drop to take back lands on a fruit of its kind: they merge, and score
    game.hand.held = 3;
    dropAt(game, JW / 2);
    run(game, 2);
    assert.ok(game.scores.score > before.score, 'the drop scored');
    assert.notEqual(game.physics.bodies[0].t, 3, 'and merged');
    game.undo();
    const after = state(game);
    assert.deepEqual(
      after.fruit.map(f => f[0]),
      before.fruit.map(f => f[0]),
    );
    assert.equal(after.score, before.score);
    assert.equal(after.next, before.next);
    assert.equal(game.rewards.pw.undo, 0, 'one Undo used');
    assert.ok(heard.some(([e, k]) => e === 'powerUsed' && k === 'undo'));
  }));

test('a jar that stays too full warns, allows one last drop, then ends the game', () =>
  withSeed(5, () => {
    const { game, heard } = playing();
    game.noMerge = true;
    // a column of big fruit, up past the top line
    for (let i = 0; i < 9; i++) game.spawn(9, 60 + (i % 3) * 130, JH - 60 - Math.floor(i / 3) * 170, 0, 0);
    run(game, 4);
    assert.ok(
      heard.some(([e]) => e === 'warning'),
      'warned',
    );
    assert.equal(game.over, false, 'not over before the last drop');
    dropAt(game, JW / 2); // the last drop (still no merges: nothing gets the jar back under the line)
    run(game, 6);
    assert.equal(game.over, true);
    assert.ok(heard.some(([e]) => e === 'gameOver'));
    assert.equal(dropAt(game, JW / 2), false, 'no drops once it is over');
  }));

test('the score earns power-ups at each threshold, and the HUD is told', () =>
  withSeed(6, () => {
    const { game, heard } = playing();
    game.scores.score = 499;
    game.checkPowers();
    assert.equal(
      Object.values(game.rewards.pw).reduce((a, b) => a + b, 0),
      0,
    );
    game.scores.score = 500;
    game.checkPowers();
    const got = heard.filter(([e]) => e === 'rewarded').flatMap(([, ks]) => ks);
    assert.equal(got.length, 1);
    assert.equal(game.rewards.pw[got[0]], 1);
    assert.ok(game.rewards.nextPower > 500);
  }));

test('a new game empties the jar and resets the score, and keeps the record', () =>
  withSeed(9, () => {
    const { game } = playing();
    game.scores.score = 1234;
    game.records.save(0, 1234);
    dropAt(game, JW / 2);
    game.newGame();
    assert.equal(game.physics.bodies.length, 0);
    assert.equal(game.scores.score, 0);
    assert.equal(game.records.score, 1234);
  }));
