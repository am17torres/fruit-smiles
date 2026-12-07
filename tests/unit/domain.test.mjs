// The small parts of the rules, one at a time: events, the scoreboard and record book, rewards, Undo's memento, the
// overflow judge, the magnet, the physics' near touches, and the helpers they use.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { mix } from '../../src/core/color.js';
import { clamp } from '../../src/core/math.js';
import { GameEvents } from '../../src/game/events.js';
import { OverflowJudge } from '../../src/game/overflow.js';
import { Rewards } from '../../src/game/rewards.js';
import { RecordBook, Scoreboard, beats, juice } from '../../src/game/scores.js';
import { Magnet } from '../../src/game/specials/magnet.js';
import { UndoHistory } from '../../src/game/undo.js';
import { Body } from '../../src/physics/body.js';
import { overlap } from '../../src/physics/parts.js';
import { PhysicsWorld } from '../../src/physics/world.js';
import { ByteWriter } from '../../src/replay/bytes.js';
import { memoryStore, withSeed } from './support.mjs';

test('GameEvents: handlers run at once, in the order they were added, with the arguments', () => {
  const ev = new GameEvents(),
    got = [];
  ev.on('a', (x, y) => got.push(['first', x, y])).on('a', x => got.push(['second', x]));
  ev.on('b', () => got.push(['b']));
  ev.emit('a', 1, 2);
  ev.emit('nobody listens');
  assert.deepEqual(got, [
    ['first', 1, 2],
    ['second', 1],
  ]);
});

test('Scoreboard: merges within 1.1 s of each other make a combo, up to a cap; a gap starts again', () => {
  const s = new Scoreboard();
  assert.equal(s.merged(10), 1);
  assert.equal(s.merged(10.5), 2);
  assert.equal(s.merged(11.5), 3);
  assert.equal(s.merged(13), 1, 'a gap of 1.5 s');
  assert.equal(s.topCombo, 3);
  s.merged(13.1, 2);
  assert.equal(s.merged(13.2, 2), 2, 'capped');
  assert.equal(s.see(4), true);
  assert.equal(s.see(3), false, 'not the biggest seen');
});

test('scores: more stars beat more points; a fruit is worth more the bigger it is', () => {
  assert.ok(beats(1, 10, 0, 99999));
  assert.ok(beats(1, 11, 1, 10));
  assert.ok(!beats(1, 10, 1, 10), 'a tie is not a win');
  assert.equal(juice(-1), 10, 'a Rainbow');
  for (let t = 1; t < 12; t++) assert.ok(juice(t) > juice(t - 1));
});

test('RecordBook: keeps the best game; reads an old points-only best; takes up a better one saved elsewhere', () => {
  const store = memoryStore({ fs_best: 900 }),
    r = new RecordBook(store);
  assert.deepEqual([r.stars, r.score], [0, 900], 'the old best counts as a game with no stars');
  r.save(0, 500);
  assert.deepEqual([r.stars, r.score], [0, 900], 'a worse game is not kept');
  r.save(1, 200);
  assert.deepEqual([r.stars, r.score], [1, 200]);
  assert.ok(r.isNewBest(1, 200));
  assert.deepEqual(store.get('fs_record'), { score: 200, stars: 1 });
  assert.equal(store.get('fs_best'), 900, 'fs_best keeps the most points, for older copies of the game');
  store.set('fs_record', { score: 50, stars: 2 });
  assert.equal(r.reload(), true);
  assert.deepEqual([r.stars, r.score], [2, 50]);
  assert.equal(r.reload(), false, 'nothing better now');
});

test('Rewards: one power-up at each threshold, each threshold further on; several at once if the score jumps', () =>
  withSeed(11, () => {
    const r = new Rewards();
    r.newGame();
    assert.deepEqual(r.earn(499), []);
    const one = r.earn(500);
    assert.equal(one.length, 1);
    assert.equal(r.powerFrom, 500);
    const gap1 = r.nextPower - 500;
    const more = r.earn(20000);
    assert.ok(more.length > 3, `${more.length} at once`);
    assert.ok(r.nextPower > 20000);
    assert.ok(r.nextPower - r.powerFrom > gap1, 'the gaps grow');
    const total = Object.values(r.pw).reduce((a, b) => a + b, 0);
    assert.equal(total, 1 + more.length);
    assert.ok(r.recent.length <= 3);
    const m = r.snapshot();
    r.earn(99999);
    r.restore(m);
    assert.deepEqual(r.snapshot(), m, 'a snapshot puts it back');
  }));

test('UndoHistory: keeps one memento, given back once', () => {
  const u = new UndoHistory();
  assert.equal(u.ready, false);
  u.keep({ n: 1 });
  u.keep({ n: 2 });
  assert.equal(u.ready, true);
  assert.deepEqual(u.take(), { n: 2 });
  assert.equal(u.ready, false);
  assert.equal(u.take(), null);
  u.keep({ n: 3 });
  u.forget();
  assert.equal(u.ready, false);
});

// (once the jar is lost the judge says 'over' every frame it is asked; the game stops asking, so these stop listening)
test('OverflowJudge: a jar too full for 0.6 s warns; after the last drop settles it is over, or safe', () => {
  const over = { doom: false, born: 0, vx: 0, vy: 0, top: () => -10 },
    under = { ...over, top: () => 10 };
  const j = new OverflowJudge();
  let time = 2,
    said = [];
  const frames = (n, bodies) => {
    for (let i = 0; i < n; i++) {
      time += 1 / 60;
      const v = j.judge(1 / 60, time, bodies);
      if (v) said.push(v);
      if (v === 'over') return;
    }
  };
  frames(30, [over]);
  assert.deepEqual(said, [], 'half a second is not enough');
  frames(10, [over]);
  assert.deepEqual(said, ['warning']);
  j.dropped(time);
  assert.equal(j.settling, true);
  frames(120, [over]);
  assert.deepEqual(said, ['warning', 'over']);

  const k = new OverflowJudge();
  said = [];
  const judge2 = (n, bodies) => {
    for (let i = 0; i < n; i++) {
      time += 1 / 60;
      const v = k.judge(1 / 60, time, bodies);
      if (v) said.push(v);
    }
  };
  judge2(40, [over]);
  k.dropped(time);
  judge2(120, [under]);
  assert.deepEqual(said, ['warning', 'safe']);
  assert.equal(k.settling, false);
});

test('Magnet: pulls for 3 seconds of game time', () => {
  const m = new Magnet();
  assert.equal(!!m.active(0), false);
  m.start(10);
  assert.ok(m.active(12.9));
  assert.ok(!m.active(13.1));
  m.start(20);
  m.stop();
  assert.ok(!m.active(20.5));
});

test('overlap: with a pad, parts less than the pad apart count, the depth counting the pad', () => {
  const circle = (x, k) => ({ x, y: 0, hx: k, hy: k, c: 1, s: 0, round: true }),
    oval = (x, a) => ({ x, y: 0, hx: 10, hy: 6, c: Math.cos(a), s: Math.sin(a), round: false });
  assert.equal(overlap(circle(0, 10), circle(21, 10)), null, 'circles 1 apart');
  assert.deepEqual(overlap(circle(0, 10), circle(21, 10), 2), [1, 0, 1]);
  assert.equal(overlap(circle(0, 10), circle(23, 10), 2), null, '3 apart is more than the pad');
  assert.equal(overlap(oval(0, 0), oval(21, 0)), null, 'ovals end to end, 1 apart');
  const [nx, , d] = overlap(oval(0, 0), oval(21, 0), 2);
  assert.ok(Math.abs(nx - 1) < 1e-3 && Math.abs(d - 1) < 1e-3, `[${nx}, ${d}]`);
});

test('PhysicsWorld: near() says how close two bodies must come to be asked about; nearly touching is not pushed', () => {
  const H = { parts: [[0, 0, 1, 1]], M: 1, rho2: 0.5, e: 1 };
  for (const pad of [0, 2]) {
    const asked = [],
      world = new PhysicsWorld({
        shapeOf: () => H,
        gravity: 0,
        listener: {
          beforeStep() {},
          near: () => pad,
          touched: (a, b) => asked.push([a.id, b.id]) && false,
          impact() {},
          landed() {},
        },
      });
    const [a, b] = [100, 121].map((x, id) => Object.assign(new Body(), { id, x, y: 100, r: 10, R: 10 }));
    for (const o of [a, b]) {
      o.fit(H);
      world.add(o);
    }
    world.step(1 / 240);
    assert.deepEqual(asked, pad ? [[0, 1]] : [], `pad ${pad}`);
    assert.deepEqual([a.x, b.x, a.vx, b.vx], [100, 121, 0, 0], 'not pushed apart');
  }
});

test('helpers: clamp, colour mix, little-endian bytes', () => {
  assert.equal(clamp(5, 0, 3), 3);
  assert.equal(clamp(-1, 0, 3), 0);
  assert.equal(mix('#000000', '#ffffff', 0.5), 'rgb(128,128,128)');
  assert.equal(mix('#ff0000', '#0000ff', 0), 'rgb(255,0,0)');
  const w = new ByteWriter();
  w.str('GIF');
  w.u16(0x1234);
  w.u32(0xdeadbeef);
  for (let i = 0; i < 70000; i++) w.byte(i & 255); // past the first buffer
  const out = w.out();
  assert.deepEqual([...out.subarray(0, 9)], [71, 73, 70, 0x34, 0x12, 0xef, 0xbe, 0xad, 0xde]);
  assert.equal(out.length, 9 + 70000);
  assert.equal(out[9 + 69999], 69999 & 255);
});
