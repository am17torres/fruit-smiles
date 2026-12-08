// Too full? No countdown: once fruit have sat over the top line for a moment, the player gets one last drop. Once that
// drop (and any merges it sets off) settles, the jar is judged: still over the line ends the game, back under it and
// play goes on.

export class OverflowJudge {
  dangerT = 0; // how long the jar has been too full, near enough
  lastDrop = 0; // 0: fine; 1: too full, so one last drop is allowed; 2: that drop is settling
  judgeT = 0; // when the last drop was made

  // all is well again (a new game, a jar emptied)
  clear() {
    this.dangerT = 0;
    this.lastDrop = 0;
  }

  // whether the last drop is settling, and no drop is allowed until the jar is judged
  get settling() {
    return this.lastDrop === 2;
  }

  // a fruit was dropped at game time `time`
  dropped(time) {
    if (this.lastDrop === 1) {
      this.lastDrop = 2;
      this.judgeT = time;
    }
  }

  // A frame of dt seconds at game time `time`, with these fruit in the jar. Returns what happened: 'over' (the game
  // is lost), 'safe' (the last drop settled under the line), 'warning' (the jar just got too full), or nothing.
  judge(dt, time, bodies) {
    const risky = bodies.some(b => !b.doom && !b.ghost && b.top() < 0 && time - b.born > 1.2 && Math.abs(b.vy) < 120);
    if (this.lastDrop === 2) {
      const calm = time - this.judgeT > 1.3 && bodies.every(b => Math.hypot(b.vx, b.vy) < 90);
      if (calm || time - this.judgeT > 5) {
        if (risky) return 'over';
        this.lastDrop = 0;
        this.dangerT = 0;
        return 'safe';
      }
    } else if (this.lastDrop === 1) {
      if (!risky) {
        this.dangerT -= dt;
        if (this.dangerT <= 0) {
          this.lastDrop = 0;
          this.dangerT = 0;
        }
      } else this.dangerT = 0.6;
    } else {
      this.dangerT = risky ? this.dangerT + dt : Math.max(0, this.dangerT - dt * 2);
      if (this.dangerT >= 0.6) {
        this.lastDrop = 1;
        return 'warning';
      }
    }
    return null;
  }
}
