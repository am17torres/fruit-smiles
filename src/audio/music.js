// The music: recorded soundtracks (music/<id>.mp3, levelled to the same loudness, -16 LUFS), one at a time, on a loop.
// It runs through the same audio context as the sound effects (a media element source into `out`, then the master
// gain), so it follows the volume slider, wakes with the rest of the sound after an interruption, and isn't cut by the
// iPhone's silent switch. The page decides when it should play; sync() fades it in or out.

export class MusicPlayer {
  on = false; // it should be playing
  out = null; // its gain, into the engine's master
  el = null; // the audio element playing the file
  ctx = null; // the context `out` belongs to
  id = ''; // the track loaded
  stop = 0; // the timer that pauses it once faded out
  #engine;

  // engine: the AudioEngine it plays through
  constructor(engine) {
    this.#engine = engine;
  }

  // the engine made a new context: the old way in is gone
  lost() {
    this.out = null;
    this.on = false;
  }

  // plays track `id` if `want` (waking the sound if need be), or fades out and pauses where it is
  sync(want, id) {
    const engine = this.#engine;
    if (want) engine.wake();
    const ac = engine.ac;
    if (!ac) return;
    // a media element can only ever feed one context, so a new context gets a new element
    if (!this.out || this.ctx !== ac) {
      if (this.el) this.el.pause();
      this.ctx = ac;
      this.out = ac.createGain();
      this.out.gain.value = 0;
      this.out.connect(engine.master);
      this.el = new Audio();
      this.el.loop = true;
      this.el.preload = 'auto';
      this.id = '';
      try {
        ac.createMediaElementSource(this.el).connect(this.out);
      } catch (e) {}
    }
    if (this.id !== id) {
      this.id = id;
      this.el.src = 'music/' + id + '.mp3';
    }
    clearTimeout(this.stop);
    this.on = want;
    if (want && this.el.paused) this.el.play().catch(() => {});
    // fade, then pause the file so it picks up where it left off
    if (!want && !this.el.paused)
      this.stop = setTimeout(() => {
        if (!this.on) this.el.pause();
      }, 500);
    this.out.gain.cancelScheduledValues(ac.currentTime);
    this.out.gain.setTargetAtTime(want ? 0.5 : 0, ac.currentTime, want ? 0.25 : 0.08);
  }
}
