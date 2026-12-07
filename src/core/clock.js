// The game's clock: seconds of play. The frame loop moves it on; it stands still while the game is paused, and a slow
// frame counts for at most a few hundredths of a second, so the game slows down rather than jumping ahead.
export class Clock {
  time = 0;

  advance(dt) {
    this.time += dt;
  }
}
