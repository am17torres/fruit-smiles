// The game's clock: seconds of play. The game moves on in ticks, all of the same length whatever the screen, so a drop
// falls, rolls and merges the same way on every device; the frame loop (ui/frame-loop.js) runs the ticks that are due.
export const TICK = 1 / 60;

export class Clock {
  time = 0;

  tick() {
    this.time += TICK;
  }
}
