// The game plays the same on every screen: the frame loop runs the same ticks whatever the frame rate, and what's drawn
// moves smoothly between them. Here a script plays the same game on each kind of screen.
import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, test } from 'node:test';
import { TICK } from '../../src/core/clock.js';
import { FrameLoop } from '../../src/ui/frame-loop.js';
import { playing, state, withSeed } from './support.mjs';

// the frames of some real screens: how long the i-th one takes (ms)
const every = hz => () => 1000 / hz;
const SCREENS = {
  '60 Hz': every(60),
  '60 Hz, times rounded to a millisecond (iPhone)': i => [17, 16, 17][i % 3],
  '90 Hz': every(90),
  '120 Hz': every(120),
  '144 Hz': every(144),
  '30 Hz (a phone saving its battery)': every(30),
};

let due; // the frame asked for
beforeEach(() => {
  globalThis.requestAnimationFrame = fn => (due = fn);
});
afterEach(() => {
  delete globalThis.requestAnimationFrame;
});

// a game on a screen with these frames: run(s) shows s seconds of them. drawn: how long before the game's own time each
// frame shows
function screen(frame, game) {
  const drawn = [];
  let now = performance.now(),
    i = 0,
    shown = 0;
  new FrameLoop({
    game,
    layout: { check() {} },
    hud: { legDirty: false },
    renderer: { draw: ago => drawn.push(ago) },
    replay: { grab() {} },
  }).start();
  due(now); // the first frame, no time after the page loaded
  const next = () => {
    const ms = frame(i++);
    shown += ms / 1000;
    due((now += ms));
  };
  return {
    drawn,
    next,
    run(s) {
      for (const until = shown + s - 1e-6; shown < until;) next();
    },
  };
}

// 40 drops across the jar, one every 2/3 s (a moment every screen shows a frame at, but for the rounded one)
const play = frame =>
  withSeed(4, () => {
    const { game } = playing(),
      s = screen(frame, game);
    for (let k = 0; k < 40; k++) {
      game.hand.aimX = 40 + ((k * 67) % 300);
      game.drop();
      s.run(2 / 3);
    }
    return { ...state(game), ticks: Math.round(game.clock.time / TICK) };
  });

describe('the game on every kind of screen', () => {
  test('the same drops make the same game, to the last fruit, at 30, 60, 90, 120 and 144 frames a second', () => {
    const at60 = play(SCREENS['60 Hz']);
    assert.ok(at60.score > 100 && at60.fruit.length > 5, 'a game worth comparing');
    for (const hz of ['90 Hz', '120 Hz', '144 Hz', '30 Hz (a phone saving its battery)'])
      assert.deepEqual(play(SCREENS[hz]), at60, hz);
  });

  test('play runs at the same speed on all of them: a second is a second', () => {
    for (const [name, frame] of Object.entries(SCREENS)) {
      const { game } = playing(),
        t0 = game.clock.time;
      screen(frame, game).run(10);
      assert.ok(
        Math.abs(game.clock.time - t0 - 10) < 2 * TICK,
        `${name}: ${(game.clock.time - t0).toFixed(3)} s of play`,
      );
    }
  });

  test('what is drawn moves evenly from frame to frame, never less than a tick behind the game or ahead of it', () => {
    for (const [name, frame] of Object.entries(SCREENS)) {
      const { game } = playing(),
        s = screen(frame, game),
        shown = () => game.clock.time - s.drawn.at(-1);
      let was = shown();
      for (let i = 0; i < 300; i++) {
        s.next();
        const ago = s.drawn.at(-1),
          moved = shown() - was;
        assert.ok(ago > -1e-5 && ago < TICK, `${name}: drawn ${ago} s before the game`);
        assert.ok(Math.abs(moved - frame(i) / 1000) < 1e-9, `${name}: frame ${i} moved the picture on ${moved} s`);
        was += moved;
      }
    }
  });

  test('a device too slow for 30 frames a second plays slower, and a hidden tab does not jump ahead', () => {
    const { game } = playing(),
      s = screen(() => 100, game),
      t0 = game.clock.time;
    s.run(1);
    assert.ok(Math.abs(game.clock.time - t0 - 10 * 2 * TICK) < 1e-9, 'two ticks a frame, at most');
  });

  test('paused, the game and the picture hold still, and play goes on from there', () => {
    const { game } = playing(),
      s = screen(SCREENS['144 Hz'], game);
    s.run(0.1);
    const time = game.clock.time,
      ago = s.drawn.at(-1);
    game.paused = true;
    s.run(5);
    assert.equal(game.clock.time, time);
    assert.equal(s.drawn.at(-1), ago);
    game.paused = false;
    s.run(1);
    assert.ok(Math.abs(game.clock.time - time - 1) < TICK);
  });
});
