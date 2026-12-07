// MEGA SPLASH's shockwave: it spreads out from the splash and bursts every other fruit in the jar as it reaches them.
// The game bursts each doomed fruit when its time comes (see Game), adding what it's worth to the wave's total; once the
// wave has passed every fruit it's over, and each splash it carried wins a Fruit Party. A second splash while one wave
// is still spreading joins it.

// how fast the shockwave spreads, in jar units a second
export const WAVE = 900;

export class Shockwave {
  pts = 0; // what the fruit it burst were worth
  n = 0; // the splashes it carries
  end = -Infinity; // when it has passed every fruit it doomed

  // a splash at (x,y) at game time `time`: dooms every fruit in the jar not already going, each to burst as the wave
  // reaches it, worried until then
  splash(x, y, time, bodies) {
    let end = time + 0.1;
    for (const o of bodies) {
      if (o.dead || o.doom) continue;
      o.doom = time + 0.12 + Math.hypot(o.x - x, o.y - y) / WAVE;
      o.mood = 'worry';
      o.moodT = o.doom;
      end = Math.max(end, o.doom);
    }
    this.n++;
    this.end = Math.max(this.end, end);
  }

  // whether the fruit is due to burst at game time `time`
  due(o, time) {
    return o.doom && !o.dead && time >= o.doom;
  }

  passed(time) {
    return time >= this.end;
  }
}
