// The Magnet power-up: for a few seconds, each fruit is pulled towards the nearest one like it.

export class Magnet {
  until = 0; // it pulls until this game time

  active(time) {
    return time < this.until;
  }

  start(time) {
    this.until = time + 3;
  }

  stop() {
    this.until = 0;
  }

  // a physics step of h seconds: each fruit is pulled towards its nearest match, which it keeps as `mag` (the jar draws
  // the pull); a Rainbow isn't pulled
  pull(bodies, h) {
    for (const a of bodies) {
      a.mag = null;
      if (a.t < 0) continue;
      let bd = 1e9;
      for (const b of bodies) {
        if (b === a || b.t !== a.t) continue;
        const d = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
        if (d < bd) {
          bd = d;
          a.mag = b;
        }
      }
      if (a.mag) {
        const d = Math.sqrt(bd) || 1;
        a.vx += ((a.mag.x - a.x) / d) * 2000 * h;
        a.vy += ((a.mag.y - a.y) / d) * 2000 * h;
      }
    }
  }
}
