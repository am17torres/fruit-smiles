// The climb: the smallest fruit dealt moves up the fruit ladder as a game goes on (game/climb.js), by drops, merges or
// big fruit made; the hand deals by it, the page is told, and Undo takes it back with the drop.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { APPLE, BLUE, DRAGON, KIWI, LIME, MAX, ORANGE, STRAW } from '../../src/content/fruits.js';
import { APPLES, Climb, PACES, bigFruit } from '../../src/game/climb.js';
import { JW } from '../../src/physics/units.js';
import { dropAt, playing, run, withSeed } from './support.mjs';

// how often each fruit is dealt in n deals
function deals(game, n = 4000) {
  const got = new Array(7).fill(0);
  for (let i = 0; i < n; i++) got[game.hand.deal()]++;
  return got;
}

test('the floor climbs through each step by its cost, with a fraction on the way, and stops at the last', () => {
  const c = new Climb({ by: 'drops', cost: [10, 30] });
  assert.equal(c.floor, 0);
  for (let i = 0; i < 5; i++) c.dropped();
  assert.equal(c.floor, 0.5, 'half way through the first step');
  for (let i = 0; i < 5; i++) c.dropped();
  assert.equal(c.floor, 1, 'blueberries gone');
  for (let i = 0; i < 15; i++) c.dropped();
  assert.equal(c.floor, 1.5);
  for (let i = 0; i < 100; i++) c.dropped();
  assert.equal(c.floor, 2, 'it stops at the last step');
  assert.equal(c.top, 2);
  c.newGame();
  assert.equal(c.floor, 0, 'a new game starts at the bottom');
});

test('each fruit keeps all its chance above the floor, none below, and less of it the further on the floor is', () => {
  const c = new Climb({ by: 'drops', cost: [10, 10] });
  for (let i = 0; i < 14; i++) c.dropped();
  assert.deepEqual(
    [BLUE, STRAW, LIME].map(t => +c.share(t).toFixed(2)),
    [0, 0.6, 1],
  );
});

test('each pace counts its own thing: drops, merges, or big fruit made (an orange 1, each size up twice as much)', () => {
  const drops = new Climb(PACES.drops),
    merges = new Climb(PACES.merges),
    fruit = new Climb(PACES.fruit),
    off = new Climb(PACES.off);
  for (const c of [drops, merges, fruit, off]) {
    c.dropped();
    c.merged(LIME);
    c.merged(DRAGON);
  }
  assert.equal(drops.points, 1);
  assert.equal(merges.points, 2);
  assert.equal(fruit.points, 2, 'a lime counts nothing, a dragon fruit 2');
  assert.equal(off.floor, 0, 'off never moves');
  assert.deepEqual([ORANGE, MAX, MAX + 1].map(bigFruit), [1, 32, 64]);
});

test('apples come in as the strawberries go: none before, all of their weight once strawberries are gone', () => {
  const c = new Climb({ by: 'drops', cost: [10, 10], apples: 1 });
  const at = p => {
    c.points = p;
    return [c.appleShare, c.apples];
  };
  assert.deepEqual(at(5), [0, 0], 'none while blueberries are still dealt');
  assert.deepEqual(at(10), [0, 0], 'none as the blueberries go');
  assert.deepEqual(at(15), [0.5, 0.5], 'half way as the strawberries go');
  assert.deepEqual(at(40), [1, 1], 'all of it once they are gone');
  assert.equal(new Climb({ by: 'drops', cost: [1, 1] }).apples, 0, 'a pace without apples never deals them');
  assert.ok(APPLES > 0 && Object.values(PACES).every(p => !p.apples), 'no pace has apples unless they are switched on');
});

test('the hand deals a few apples late in a game, once an orange has been made, and never before', () =>
  withSeed(10, () => {
    const { game } = playing({ climb: { by: 'drops', cost: [10, 10], apples: 1 } });
    game.scores.biggest = APPLE; // apples made, but no orange yet
    game.climb.points = 15;
    assert.equal(deals(game)[APPLE], 0, 'no apples before an orange');
    assert.equal(game.hand.top, KIWI);
    game.scores.biggest = ORANGE;
    const got = deals(game, 12000);
    assert.equal(game.hand.top, APPLE);
    assert.equal(game.hand.topShare, 0.5, 'apples half way in');
    // weights at floor 1.5: strawberry 2.5, lime 4, plum 3, kiwi 2, apple 0.5: an apple 1 drop in 24
    const share = got[APPLE] / 12000;
    assert.ok(share > 0.03 && share < 0.055, `about 4% apples: ${share}`);
    assert.equal(got[ORANGE], 0, 'nothing bigger than an apple');
    game.climb.points = 5;
    assert.equal(deals(game)[APPLE], 0, 'none while blueberries are still dealt');
    assert.equal(game.hand.topShare, 1);
  }));

test('speed makes a pace that many times faster', () => {
  const c = new Climb(PACES.drops, 10);
  for (let i = 0; i < PACES.drops.cost[0] / 10; i++) c.dropped();
  assert.equal(c.floor, 1);
});

test('the hand deals no fruit below the floor, fewer of the one going out, and the rest as usual', () =>
  withSeed(5, () => {
    const { game } = playing({ climb: { by: 'drops', cost: [10, 10] } });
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
    assert.equal(after[5], 0, 'nothing bigger than a kiwi');
  }));

test('drops move the climb; the page is told as it moves, and each fruit outgrown says goodbye', () =>
  withSeed(6, () => {
    const { game, heard } = playing({ climb: { by: 'drops', cost: [2, 2] } });
    dropAt(game, JW / 4);
    assert.ok(heard.some(([e, f]) => e === 'climbed' && f === 0.5));
    assert.ok(!heard.some(([e]) => e === 'outgrown'));
    dropAt(game, JW / 2);
    assert.ok(heard.some(([e, t]) => e === 'outgrown' && t === BLUE));
    run(game, 1);
    assert.ok(
      game.announcer.texts.some(t => t.txt === 'Bye-bye, blueberries!'),
      JSON.stringify(game.announcer.texts.map(t => t.txt)),
    );
    for (let i = 0; i < 4; i++) dropAt(game, ((i + 1) * JW) / 6);
    run(game, 2);
    assert.ok(heard.some(([e, t]) => e === 'outgrown' && t === STRAW));
    assert.equal(heard.filter(([e]) => e === 'outgrown').length, 2, 'each fruit says goodbye once');
    assert.equal(game.climb.floor, 2);
    for (let i = 0; i < 6; i++) {
      assert.ok(game.hand.next >= LIME, `limes and up only: ${game.hand.next}`);
      dropAt(game, ((i % 5) + 1) * (JW / 6));
    }
  }));

test('merges move the climb under the merges pace', () =>
  withSeed(7, () => {
    const { game } = playing({ climb: PACES.merges });
    game.hand.held = 3;
    dropAt(game, JW / 2);
    run(game, 1.5);
    game.hand.held = 3;
    dropAt(game, JW / 2);
    run(game, 2);
    assert.equal(game.climb.points, 1);
  }));

test('Undo takes the climb back with the drop', () =>
  withSeed(8, () => {
    const { game, heard } = playing({ climb: { by: 'drops', cost: [4, 4] } });
    for (let i = 0; i < 3; i++) dropAt(game, ((i + 1) * JW) / 4);
    run(game, 1);
    assert.equal(game.climb.floor, 0.75);
    game.rewards.pw.undo = 1;
    game.hand.cool = 0;
    dropAt(game, JW / 2);
    assert.equal(game.climb.floor, 1);
    run(game, 0.5);
    game.undo();
    assert.equal(game.climb.floor, 0.75, 'back to where it was before the drop');
    assert.ok(heard.some(([e]) => e === 'undone'));
  }));

test('a new game starts the climb again', () =>
  withSeed(9, () => {
    const { game } = playing({ climb: { by: 'drops', cost: [1] } });
    dropAt(game, JW / 2);
    assert.equal(game.climb.floor, 1);
    game.newGame();
    assert.equal(game.climb.floor, 0);
  }));
