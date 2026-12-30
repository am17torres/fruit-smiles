// The frame loop: each animation frame the layout is checked, the ticks of play now due are run (unless paused), the
// legend is drawn if it changed, the jar is drawn, and the instant replay keeps the frame.
//
// A phone shows 60 or 120 frames a second, a laptop 144, an old phone 30; the game's ticks are the same length on all of
// them (core/clock.js). So a frame runs as many ticks as are due (one, none, or two), and the game is then up to a tick
// ahead of the moment the frame shows. The renderer is told how far, and draws what moves between its last two ticks:
// the picture is smooth at any rate, and what happens in the jar never depends on it.

import { TICK } from '../core/clock.js';

// a frame moves the game on by this much at most (seconds): after a long gap (a hidden tab), or on a device too slow for
// 30 frames a second, the game slows down rather than jumping ahead
const LONGEST = 2 * TICK;

export class FrameLoop {
  #game;
  #layout;
  #renderer;
  #hud;
  #replay;
  #last = performance.now(); // when the last frame was
  #ahead = 0; // how far the game is ahead of the frame shown (seconds, less than a tick)
  #onFrame = now => this.#frame(now); // made once, not each frame

  // game: what ticks; layout: checked every frame (a phone that turns can settle late); renderer: draws the jar;
  // hud: draws the legend when it changed; replay: keeps each frame played
  constructor({ game, layout, renderer, hud, replay }) {
    this.#game = game;
    this.#layout = layout;
    this.#renderer = renderer;
    this.#hud = hud;
    this.#replay = replay;
  }

  start() {
    requestAnimationFrame(this.#onFrame);
  }

  #frame(now) {
    const dt = Math.min(LONGEST, (now - this.#last) / 1000);
    this.#last = now;
    this.#layout.check();
    if (this.#game.paused) this.#renderer.draw(this.#ahead);
    else {
      this.#ahead -= dt;
      // (a millionth of a second isn't a tick due, only rounding)
      for (; this.#ahead < -1e-6; this.#ahead += TICK) this.#game.step();
      if (this.#hud.legDirty) this.#hud.drawLegend();
      this.#renderer.draw(this.#ahead);
      this.#replay.grab();
    }
    requestAnimationFrame(this.#onFrame);
  }
}
