// The frame loop: each animation frame the layout is checked, the game steps on (unless paused), the legend is drawn
// if it changed, the jar is drawn, and the instant replay keeps the frame.

export class FrameLoop {
  #game;
  #layout;
  #renderer;
  #hud;
  #replay;
  #last = performance.now(); // when the last frame was
  #tick = now => this.#frame(now); // made once, not each frame

  // game: what steps on; layout: checked every frame (a phone that turns can settle late); renderer: draws the jar;
  // hud: draws the legend when it changed; replay: keeps each frame played
  constructor({ game, layout, renderer, hud, replay }) {
    this.#game = game;
    this.#layout = layout;
    this.#renderer = renderer;
    this.#hud = hud;
    this.#replay = replay;
  }

  start() {
    requestAnimationFrame(this.#tick);
  }

  #frame(now) {
    const game = this.#game,
      renderer = this.#renderer,
      hud = this.#hud;
    this.#layout.check();
    // a long gap (a hidden tab, a slow frame) steps no more than one frame's worth
    let dt = Math.min(0.034, (now - this.#last) / 1000);
    this.#last = now;
    if (game.paused) {
      renderer.draw();
      requestAnimationFrame(this.#tick);
      return;
    }
    game.step(dt);
    if (hud.legDirty) hud.drawLegend();
    renderer.draw();
    this.#replay.grab();
    requestAnimationFrame(this.#tick);
  }
}
