// The climb: the smallest fruit dealt moves up the fruit ladder as big fruit are made (game/climb.js); the hand deals by
// it, the page is told, and Undo takes it back with the drop.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { APPLE, BLUE, COCO, DRAGON, LIME, MAX, ORANGE, STRAW } from '../../src/content/fruits.js';
import { COST, Climb, bigFruit } from '../../src/game/climb.js';
import { JW } from '../../src/physics/units.js';
import { dropAt, playing, run, withSeed } from './support.mjs';

// how often each fruit is dealt in n deals
function deals(game, n = 4000) {
  const got = new Array(7).fill(0);
  for (let i = 0; i < n; i++) got[game.hand.deal()]++;
  return got;
}

test('the floor climbs through each step by its cost, with a fraction on the way, and stops at the last', () => {
  const c = new Climb([10, 30]);
  assert.equal(c.floor, 0);
  for (let i = 0; i < 5; i++) c.merged(ORANGE);
  assert.equal(c.floor, 0.5, 'half way through the first step');
  for (let i = 0; i < 5; i++) c.merged(ORANGE);
  assert.equal(c.floor, 1, 'blueberries gone');
  for (let i = 0; i < 15; i++) c.merged(ORANGE);
  assert.equal(c.floor, 1.5);
  for (let i = 0; i < 100; i++) c.merged(ORANGE);
  assert.equal(c.floor, 2, 'it stops at the last step');
  assert.equal(c.top, 2);
  assert.equal(new Climb().top, COST.length, 'the game climbs as far as its cost goes');
  c.newGame();
  assert.equal(c.floor, 0, 'a new game starts at the bottom');
});

test('each fruit keeps all its chance above the floor, none below, and less of it the further on the floor is', () => {
  const c = new Climb([10, 10]);
  c.points = 14;
  assert.deepEqual(
    [BLUE, STRAW, LIME].map(t => +c.share(t).toFixed(2)),
    [0, 0.6, 1],
  );
});

test('only big fruit move it: an orange 1, each size up twice as much, a Mega splash 64', () => {
  const c = new Climb();
  c.merged(LIME);
  c.merged(APPLE);
  assert.equal(c.points, 0, 'fruit smaller than an orange count nothing');
  c.merged(DRAGON);
  assert.equal(c.points, 2, 'a dragon fruit 2');
  assert.deepEqual([ORANGE, DRAGON, COCO, MAX, MAX + 1].map(bigFruit), [1, 2, 4, 32, 64]);
});

test('the hand deals no fruit below the floor, fewer of the one going out, the rest as usual, and never an apple', () =>
  withSeed(5, () => {
    const { game } = playing({ climbCost: [10, 10] });
    game.scores.biggest = 9; // big fruit made: the hand deals up to kiwis
    const before = deals(game);
    game.climb.points = 5;
    const half = deals(game);
    game.climb.points = 15;
    const after = deals(game);
    assert.ok(before[BLUE] > 900, `blueberries dealt at first: ${before}`);
    assert.ok(half[BLUE] > 300 && half[BLUE] < before[BLUE] * 0.75, `half as many on the way out: ${half}`);
    assert.equal(after[BLUE], 0, `none once gone: ${after}`);
    assert.ok(after[STRAW] > 0 && after[STRAW] < after[LIME], `strawberries going out: ${after}`);
    game.climb.points = 100;
    const top = deals(game);
    assert.equal(top[BLUE] + top[STRAW], 0, `limes and up at the top of the climb: ${top}`);
    for (const got of [before, half, after, top]) assert.equal(got[APPLE], 0, 'nothing bigger than a kiwi');
  }));

test('big fruit move the climb and drops do not; the page is told as it moves, and each fruit outgrown says goodbye', () =>
  withSeed(6, () => {
    const { game, heard } = playing({ climbCost: [2, 2] });
    game.noMerge = true; // only the merges made here
    dropAt(game, JW / 2);
    assert.equal(game.climb.points, 0, 'a drop counts nothing');
    const merge = (t, x) => game.merge(game.spawn(t, x, 300), game.spawn(t, x, 360));
    merge(APPLE, JW / 4); // an orange: 1
    assert.ok(heard.some(([e, f]) => e === 'climbed' && f === 0.5));
    assert.ok(!heard.some(([e]) => e === 'outgrown'));
    merge(APPLE, (3 * JW) / 4);
    assert.ok(heard.some(([e, t]) => e === 'outgrown' && t === BLUE));
    run(game, 1);
    assert.ok(
      game.announcer.texts.some(t => t.txt === 'Bye-bye, blueberries!'),
      JSON.stringify(game.announcer.texts.map(t => t.txt)),
    );
    merge(DRAGON, JW / 2); // a coconut: 4, past the last step
    run(game, 1);
    assert.ok(heard.some(([e, t]) => e === 'outgrown' && t === STRAW));
    assert.equal(heard.filter(([e]) => e === 'outgrown').length, 2, 'each fruit says goodbye once');
    assert.equal(game.climb.floor, 2);
    for (let i = 0; i < 6; i++) assert.ok(game.hand.deal() >= LIME, 'limes and up only');
  }));

test('two apples squished into an orange in the jar move the climb', () =>
  withSeed(7, () => {
    const { game } = playing();
    game.hand.held = APPLE;
    dropAt(game, JW / 2);
    run(game, 1.5);
    game.hand.held = APPLE;
    dropAt(game, JW / 2);
    run(game, 2);
    assert.equal(game.climb.points, 1);
  }));

test('Undo takes the climb back with the drop', () =>
  withSeed(8, () => {
    const { game, heard } = playing({ climbCost: [2, 2] });
    game.hand.held = APPLE;
    dropAt(game, JW / 2);
    run(game, 1.5);
    assert.equal(game.climb.floor, 0);
    game.rewards.pw.undo = 1;
    game.hand.cool = 0;
    game.hand.held = APPLE;
    dropAt(game, JW / 2);
    run(game, 2);
    assert.equal(game.climb.floor, 0.5, 'the drop made an orange');
    game.undo();
    assert.equal(game.climb.floor, 0, 'back to where it was before the drop');
    assert.ok(heard.some(([e]) => e === 'undone'));
  }));

test('a new game starts the climb again', () => {
  const { game } = playing();
  game.climb.points = 40;
  assert.ok(game.climb.floor > 1);
  game.newGame();
  assert.equal(game.climb.floor, 0);
});
