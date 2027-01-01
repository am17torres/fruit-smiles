// The rules of play, with nobody watching: the Game aggregate driven by script (see support.mjs), as a new feature
// would drive it. These run in Node in well under a second; the browser suites (tests/*.test.cjs) cover the page.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { APPLE, COCO, DRAGON, KIWI, LIME, ORANGE, PINE, PLUM, PUMP, T, WM, rad } from '../../src/content/fruits.js';
import { GEO } from '../../src/content/geometry.js';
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

test('the best game is saved as it is played, unless it is a demo', () =>
  withSeed(4, () => {
    const { game, store } = playing(),
      pair = () => {
        for (const y of [100, 160]) game.spawn(PLUM, JW / 2, JH - y, 0, 0, null, 0);
        run(game, 1);
      };
    pair();
    const { score } = game.scores;
    assert.ok(score > 0, 'the plums merged');
    assert.equal(game.records.score, score);
    assert.deepEqual(store.get('fs_record'), { score, stars: 0 }, 'saved at once, not at the end of the game');
    game.demo = true;
    pair();
    assert.ok(game.scores.score > score);
    assert.equal(game.records.score, score, 'a demo doesn’t count');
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

test('a fruit dropped onto one of its kind merges in the column it was dropped in, down where that one was, and never hops up', () =>
  withSeed(11, () => {
    const { game } = playing();
    const rest = game.spawn(PLUM, JW / 2, JH - rad(PLUM) * game.shapes.below(PLUM), 0, 0, null, 0);
    run(game, 1);
    const { x, y } = rest;
    game.hand.held = PLUM;
    dropAt(game, JW / 2 + 10);
    const dropped = game.physics.bodies.find(b => b !== rest && b.t === PLUM);
    let born, last;
    for (let i = 0; i < 120 && !born; i++) {
      last = { x: dropped.x, y: dropped.y };
      game.step();
      born = game.physics.bodies.find(b => b.t === PLUM + 1);
    }
    assert.ok(born, 'they merged');
    assert.ok(Math.abs(born.x - last.x) < rad(PLUM) * 0.2, `born at x ${born.x}; the dropped plum was at ${last.x}`);
    assert.ok(Math.abs(last.x - x) > 5, `the dropped plum landed off to one side (${last.x} vs ${x})`);
    // half way between the two would be most of a plum higher up
    assert.ok(Math.abs(born.y - y) < rad(PLUM) * 0.2, `born at y ${born.y}; the plum in the jar was at ${y}`);
    let top = born.y;
    for (let i = 0; i < 90; i++) {
      game.step();
      top = Math.min(top, born.y);
    }
    assert.ok(top > born.y - 3, `it never rose above where it rests (${top} vs ${born.y})`);
  }));

test('a fruit that touches two of its kind merges with the lower one', () =>
  withSeed(11, () => {
    const { game } = playing();
    game.noMerge = true;
    const r = rad(ORANGE),
      rc = rad(COCO);
    // the higher orange sits on a coconut, the lower one on the floor; the higher one is in the jar first, so it's
    // the first pair the physics finds
    game.spawn(COCO, JW - rc, JH - rc, 0, 0, null, 0);
    const high = game.spawn(ORANGE, JW - rc, JH - 2 * rc - r, 0, 0, null, 0);
    const low = game.spawn(ORANGE, JW - 2 * rc - r - 20, JH - r, 0, 0, null, 0);
    run(game, 1);
    // a third orange just touching both, above them
    const mx = (low.x + high.x) / 2,
      my = (low.y + high.y) / 2,
      half = Math.hypot(high.x - low.x, high.y - low.y) / 2,
      d = 2 * r - 1,
      h = Math.sqrt(d * d - half * half),
      ux = (high.x - low.x) / (2 * half),
      uy = (high.y - low.y) / (2 * half);
    const dropped = game.spawn(ORANGE, mx + uy * h, my - ux * h, 0, 0, null, 0);
    assert.ok(game.physics.touching(dropped, low) && game.physics.touching(dropped, high), 'it touches both');
    game.noMerge = false;
    game.step();
    assert.ok(dropped.dead && low.dead, 'it merged with the lower one');
    assert.ok(!high.dead, 'the higher one is still there');
  }));

// two fruit t lying on the floor `gap` apart, side by side, after half a second: the tiers in the jar
function pairApart(t, gap) {
  const { game } = playing();
  const parts = GEO[t].parts,
    r = rad(t),
    left = -Math.min(...parts.map(([px, , k]) => px - k)) * r,
    right = Math.max(...parts.map(([px, , k]) => px + k)) * r,
    y = JH - r * game.shapes.below(t);
  game.spawn(t, JW / 2 - right - gap / 2, y, 0, 0, null, 0);
  game.spawn(t, JW / 2 + left + gap / 2, y, 0, 0, null, 0);
  run(game, 0.5);
  return game.physics.bodies.map(b => b.t);
}

test('two big fruit of a kind merge when a hair apart; smaller ones, or ones further apart, wait to touch', () =>
  withSeed(12, () => {
    assert.deepEqual(pairApart(COCO, 2), [COCO + 1], 'coconuts 2 units apart merge');
    assert.deepEqual(pairApart(ORANGE, 1.5), [ORANGE + 1], 'so do oranges 1.5 apart');
    assert.deepEqual(pairApart(COCO, 5), [COCO, COCO], 'coconuts 5 apart stay as they are');
    assert.deepEqual(pairApart(KIWI, 1), [KIWI, KIWI], 'kiwis wait until they touch');
    assert.deepEqual(pairApart(KIWI, -1), [KIWI + 1], 'and then merge');
  }));

// a dragon fruit lying on its side, dropped at (x, y) across the gap between fruit l and r, each against a wall: where
// it is three seconds later, with ovals tipping into gaps (tipping 'on'), not ('off'), or tipping, but with the dragon
// fruit taken all along for one still growing ('growing')
function dragonAcross(l, r, x, y, tipping) {
  const { game } = playing();
  game.noMerge = true;
  let d;
  const check = game.tipper.check.bind(game.tipper);
  game.tipper.check = (bodies, time) => {
    if (tipping === 'off') return;
    const R = d?.R;
    if (d && tipping === 'growing') d.R = d.r + 1;
    check(bodies, time);
    if (d) d.R = R;
  };
  game.spawn(l, rad(l), JH - rad(l));
  game.spawn(r, JW - rad(r), JH - rad(r));
  run(game, 1);
  d = game.spawn(DRAGON, x, y, 0, 0, null, Math.PI / 2);
  run(game, 3);
  return { d, y: d.y, toEnd: game.tipper.toEnd(d) };
}
// a deep gap: between a kiwi and a pineapple, the dragon fruit fits end first and sinks half its size; dropped across
// its middle, or off it by `off` of the dragon fruit's size
const deep = (tipping, off = 0) =>
  dragonAcross(
    KIWI,
    PINE,
    (2 * rad(KIWI) + JW - 2 * rad(PINE)) / 2 + off * rad(DRAGON),
    JH - 2 * rad(KIWI) - rad(DRAGON),
    tipping,
  );

test('an oval lying across a gap it fits end first turns that end down and slides in', () =>
  withSeed(13, () => {
    const lying = deep('off'),
      tipped = deep('on');
    assert.ok(Math.abs(lying.toEnd) > 1, 'without tipping it stays lying across the gap');
    assert.ok(Math.abs(tipped.toEnd) < 0.6, `tipped end down, near enough (${tipped.toEnd.toFixed(2)} radians off)`);
    assert.ok(
      tipped.y > lying.y + rad(DRAGON) / 3,
      `and sits lower: ${tipped.y.toFixed(0)} against ${lying.y.toFixed(0)}`,
    );
  }));

test('an oval lying across a gap off its middle moves over as it turns end down, and slides in', () =>
  withSeed(13, () => {
    // 0.4 of its size towards the kiwi: turned end down where it lies, it would catch on the kiwi
    const lying = deep('off', -0.4),
      tipped = deep('on', -0.4);
    assert.ok(Math.abs(lying.toEnd) > 1, 'without tipping it stays lying across the gap');
    assert.ok(Math.abs(tipped.toEnd) < 0.6, `tipped end down, near enough (${tipped.toEnd.toFixed(2)} radians off)`);
    assert.ok(
      tipped.y > lying.y + rad(DRAGON) / 3,
      `and sits lower: ${tipped.y.toFixed(0)} against ${lying.y.toFixed(0)}`,
    );
  }));

// a lime is held for `wait` s, then dropped: how far it is from end down as it drops, and whether it drops at the angle
// it was drawn at
const heldLime = wait =>
  withSeed(14, () => {
    const { game } = playing();
    game.hand.held = LIME;
    run(game, wait);
    const shown = game.heldAngle();
    dropAt(game, JW / 2);
    const [b] = game.physics.bodies;
    return { toEnd: Math.abs(game.tipper.toEnd(b)), asShown: Math.abs(b.a - shown) < 1e-9 };
  });

test('a lime in hand swings onto its end and back, and drops at the angle it was drawn at', () => {
  const up = heldLime(0.1),
    on = heldLime(1.2),
    back = heldLime(2.4);
  assert.ok(
    up.toEnd > Math.PI / 2 - 0.2,
    `as it comes up, it's lying down (${up.toEnd.toFixed(2)} radians from end down)`,
  );
  assert.ok(on.toEnd < 0.13, `halfway through a swing, on its end (${on.toEnd.toFixed(2)})`);
  assert.ok(back.toEnd > Math.PI / 2 - 0.13, `a whole swing on, lying down again (${back.toEnd.toFixed(2)})`);
  assert.ok(up.asShown && on.asShown && back.asShown, 'it drops at the angle it was drawn at');
});

test('a gap it could sink into only a little is not worth turning for', () =>
  withSeed(13, () => {
    // between an orange and an apple, end down it would reach the floor after a quarter of its size
    const { d, toEnd } = dragonAcross(ORANGE, APPLE, JW / 2, JH - 2 * rad(ORANGE) - 30, 'on');
    assert.ok(Math.abs(toEnd) > 1, `it stays lying across (${toEnd.toFixed(2)} radians from end down)`);
    assert.equal(d.tipAt?.tipped, false, 'it was tried, and found no gap worth it');
  }));

test('a fruit still growing (just made by a merge) is not tipped', () =>
  withSeed(13, () => {
    // at its small size it would fit, turn, then grow and be pushed back up, standing on end where it was
    const { d, toEnd } = deep('growing');
    assert.ok(Math.abs(toEnd) > 1, `it stays lying across the gap (${toEnd.toFixed(2)} radians from end down)`);
    assert.equal(d.tipAt, undefined, 'never tried');
  }));

test('an oval lying on the floor, or on a flat bed of fruit, stays lying', () =>
  withSeed(14, () => {
    const { game } = playing();
    game.noMerge = true;
    const lime = game.spawn(LIME, JW / 2, JH - rad(LIME) * game.shapes.below(LIME), 0, 0, null, 0);
    run(game, 3);
    assert.ok(Math.abs(Math.abs(game.tipper.toEnd(lime)) - Math.PI / 2) < 0.2, 'lying on its long side');
    assert.equal(lime.tip, undefined, 'it never tipped');
    assert.equal(game.tipper.toEnd(game.spawn(ORANGE, 100, 100)), 0, 'an orange is no oval');
  }));

// a coconut against each wall, on the floor, with fruit of four other kinds stacked between them, and a Magnet in hand:
// the game, what it heard, and the two coconuts
function coconutsApart() {
  const { game, heard } = playing();
  const l = game.spawn(COCO, rad(COCO), JH - rad(COCO)),
    r = game.spawn(COCO, JW - rad(COCO), JH - rad(COCO));
  [LIME, PLUM, KIWI, APPLE].forEach((t, i) => game.spawn(t, JW / 2, JH - 40 - i * 90));
  run(game, 2);
  game.rewards.pw.magnet = 1;
  return { game, heard, l, r };
}

test('the Magnet: tap a fruit, and its twin floats over the pile onto it and they squish; the rest pull', () =>
  withSeed(15, () => {
    const { game, heard, l, r } = coconutsApart();
    const names = () => game.physics.bodies.map(b => T[b.t][0]).sort();
    assert.deepEqual(names(), ['Apple', 'Coconut', 'Coconut', 'Kiwi', 'Lime', 'Plum'], 'the coconuts are held apart');
    game.usePower('magnet');
    assert.equal(game.mode, 'magnet', 'it waits for a tap on a fruit');
    const at = { x: l.x, y: l.y };
    game.tap(l.x, l.y);
    assert.equal(game.mode, '');
    assert.equal(game.rewards.pw.magnet, 0, 'used up');
    assert.ok(heard.some(([k, p]) => k === 'powerUsed' && p === 'magnet'));
    assert.ok(r.ghost, 'the twin across the jar floats over, through the fruit in its way');
    assert.ok(game.magnet.active(game.clock.time), 'and every other fruit is pulled towards its match');
    run(game, 1);
    assert.deepEqual(names(), ['Apple', 'Kiwi', 'Lime', 'Pineapple', 'Plum'], 'the two coconuts made a pineapple');
    const pine = game.physics.bodies.find(b => b.t === COCO + 1);
    assert.ok(
      Math.abs(pine.x - at.x) < rad(COCO) / 2,
      `where the coconut tapped was: ${pine.x.toFixed(0)}, ${at.x.toFixed(0)}`,
    );
    run(game, 2.5);
    assert.ok(game.magnet.active(game.clock.time), 'the pull goes on');
    run(game, 0.6);
    assert.ok(!game.magnet.active(game.clock.time), 'for 4 seconds');
  }));

test('the Magnet on a fruit with no twin says so, and waits for another tap; tapping its button again puts it away', () =>
  withSeed(16, () => {
    const { game } = coconutsApart();
    const kiwi = game.physics.bodies.find(b => b.t === KIWI);
    game.usePower('magnet');
    game.tap(kiwi.x, kiwi.y);
    assert.ok(
      game.announcer.texts.some(t => t.txt === 'No twin in the jar'),
      'it says so',
    );
    assert.equal(game.mode, 'magnet', 'still waiting');
    assert.equal(game.rewards.pw.magnet, 1, 'not used up');
    assert.equal(game.magnet.hop, null);
    game.usePower('magnet');
    assert.equal(game.mode, '');
    assert.equal(game.rewards.pw.magnet, 1);
  }));

test('a chain of merges goes pop, pop, pop: a fruit just made by a merge waits a moment before it merges again', () =>
  withSeed(17, () => {
    const { game } = playing();
    // a kiwi on the floor and a plum resting beside it, against it; another plum falls on that one
    game.spawn(KIWI, JW / 2, JH - rad(KIWI));
    const p = game.spawn(PLUM, JW / 2 + rad(KIWI) + rad(PLUM), JH - rad(PLUM));
    run(game, 1);
    const at = [];
    game.events.on('merged', t => at.push([T[t][0], game.clock.time]));
    game.spawn(PLUM, p.x, p.y - 2 * rad(PLUM) - 40);
    run(game, 2);
    assert.deepEqual(
      at.map(m => m[0]),
      ['Plum', 'Kiwi'],
      'the two plums make a kiwi, which meets the kiwi beside it and they make an apple',
    );
    const wait = at[1][1] - at[0][1];
    assert.ok(wait >= 0.17 && wait < 0.4, `the second ${wait.toFixed(2)} s after the first: a beat, not a frame`);
  }));

test('while the Magnet works the jar settles softly into the gap the twin leaves; a fruit dropped meanwhile falls as usual', () =>
  withSeed(18, () => {
    const { game } = playing();
    // a coconut on the floor at each side, the right one with a plum and a kiwi stacked on it
    const l = game.spawn(COCO, rad(COCO), JH - rad(COCO)),
      r = game.spawn(COCO, JW - rad(COCO), JH - rad(COCO));
    const above = [
      game.spawn(KIWI, r.x, r.y - rad(COCO) - rad(KIWI)),
      game.spawn(PLUM, r.x, r.y - rad(COCO) - 2 * rad(KIWI) - rad(PLUM)),
    ];
    run(game, 2);
    const y0 = above.map(b => b.y);
    game.rewards.pw.magnet = 1;
    game.usePower('magnet');
    game.tap(l.x, l.y); // the right coconut floats away from under them
    let fastest = 0;
    for (let i = 0; i < 120; i++) {
      game.step();
      for (const b of above) fastest = Math.max(fastest, Math.hypot(b.vx, b.vy));
    }
    assert.ok(
      above.every((b, i) => b.y > y0[i] + 50),
      'they settled into the gap',
    );
    assert.ok(fastest < 250, `softly: never faster than ${fastest.toFixed(0)} units/s (falling that far: about 700)`);
    // still pulling: a fruit dropped now falls at its usual speed
    assert.ok(game.magnet.active(game.clock.time));
    assert.ok(dropAt(game, JW / 2));
    const d = game.physics.bodies[game.physics.bodies.length - 1];
    let fall = 0;
    for (let i = 0; i < 30; i++) {
      game.step();
      fall = Math.max(fall, d.vy);
    }
    assert.ok(fall > 500, `the dropped fruit fell at up to ${fall.toFixed(0)} units/s`);
  }));

// a jar with these fruit, settled (none merging), and a Blender under way
function blending(tiers) {
  const p = playing(),
    { game } = p;
  game.noMerge = true;
  tiers.forEach((t, i) => {
    game.spawn(t, 90 + ((i * 130) % 260), -60);
    run(game, 1.2);
  });
  run(game, 2);
  game.rewards.pw.blend = 1;
  game.startBlend();
  return p;
}
const tiersOf = game => game.physics.bodies.map(b => b.t).sort((a, b) => a - b);

test('the Blender keeps every pineapple, watermelon and pumpkin, and blends the rest, coconuts too', () =>
  withSeed(12, () => {
    const { game, heard } = blending([PINE, COCO, PUMP, LIME, WM, APPLE]);
    run(game, 2);
    const juice = t => (t + 1) * (t + 2) * 3;
    assert.deepEqual(
      game.blend.kept.map(K => K.b.t).sort((a, b) => a - b),
      [PINE, WM, PUMP],
    );
    // each in a bubble of its own, inside the jar
    const at = game.blend.kept.map(({ b }) => ({ x: b.x, y: b.y, R: b.r * game.shapes.reach(b.t) + 9 }));
    at.forEach((a, i) => {
      assert.ok(a.x - a.R > 0 && a.x + a.R < JW, `in the jar: ${JSON.stringify(a)}`);
      for (const b of at.slice(i + 1)) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > a.R + b.R, 'apart');
    });
    run(game, 9);
    assert.equal(game.blend, null);
    assert.deepEqual(tiersOf(game), [PINE, WM, PUMP]);
    assert.equal(game.scores.score, juice(COCO) + juice(LIME) + juice(APPLE));
    assert.ok(heard.some(([e]) => e === 'kept'));
    assert.equal(game.over, false);
    assert.ok(
      game.physics.bodies.every(b => b.top() > 0 && Math.abs(b.r - rad(b.t)) < 1),
      'back in the jar at full size',
    );
  }));

test('with no pineapple or bigger in the jar the Blender blends it all, the biggest too', () =>
  withSeed(13, () => {
    const { game, heard } = blending([COCO, LIME]);
    run(game, 7);
    assert.deepEqual(tiersOf(game), []);
    assert.ok(!heard.some(([e]) => e === 'kept'));
  }));

test('with nothing smaller than a pineapple there is nothing to blend, and the Blender is not used up', () =>
  withSeed(14, () => {
    const { game } = blending([PINE, WM]);
    assert.equal(game.blend, null);
    assert.equal(game.rewards.pw.blend, 1);
  }));

test('a jar with five pineapples and more in it comes through the Blender under the line', () =>
  withSeed(15, () => {
    const { game } = blending([PINE, PINE, PINE, PINE, WM, LIME, LIME]);
    assert.equal(game.blend.kept.length, 5);
    run(game, 12);
    assert.deepEqual(tiersOf(game), [PINE, PINE, PINE, PINE, WM]);
    assert.equal(game.danger.lastDrop, 0);
  }));

test('a kiwi weighs as much as the bigger orange, and more than an apple', () =>
  withSeed(16, () => {
    const { game } = playing(),
      mass = t => 1 / game.spawn(t, JW / 2, 100).im;
    assert.ok(mass(KIWI) > mass(APPLE), `${mass(KIWI)} against ${mass(APPLE)}`);
    assert.ok(Math.abs(mass(KIWI) / mass(ORANGE) - 1) < 0.1, `${mass(KIWI)} against ${mass(ORANGE)}`);
  }));
