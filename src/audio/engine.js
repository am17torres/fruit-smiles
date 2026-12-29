// The sound system: one Web Audio context, made at the first tap (browsers allow sound only after one), and a master
// gain at the volume slider's level that everything the game plays goes through. tone() is the little synthesiser the
// sound effects are made of.

export class AudioEngine {
  ac = null; // the audio context, once there is one
  master = null; // everything the game plays goes through it, at the volume slider's level
  muted; // the sound effects are off (the music follows the volume slider only)
  vol; // the volume slider, 0-100
  #onContext;
  #onRunning;

  // muted, vol: as stored; onContext(): a new context was made (anything tied to the old one must be made again);
  // onRunning(): the context is running again (after an interruption, a call, the page coming back)
  constructor({ muted, vol, onContext, onRunning }) {
    this.muted = muted;
    this.vol = vol;
    this.#onContext = onContext;
    this.#onRunning = onRunning;
  }

  // the slider's 0-100 as a gain: squared, so it feels even to the ear; 80 is the game's full level (it starts at 0,
  // silent, until the player turns it up)
  get gain() {
    return (this.vol / 80) ** 2;
  }

  setVol(v) {
    this.vol = Math.min(100, Math.max(0, Math.round(+v) || 0));
    if (this.master) this.master.gain.setTargetAtTime(this.gain, this.ac.currentTime, 0.02);
  }

  // Makes the context if there isn't a live one, and wakes it. Call it from inside a tap, click or key: iOS only lets
  // sound start there (a silent buffer, played once, unlocks it for good).
  wake() {
    if (!this.ac || this.ac.state === 'closed') {
      try {
        try {
          if (navigator.audioSession) navigator.audioSession.type = 'playback';
        } catch (e) {}
        this.ac = new (window.AudioContext || window.webkitAudioContext)();
        this.#onContext();
        this.master = this.ac.createGain();
        this.master.gain.value = this.gain;
        this.master.connect(this.ac.destination);
        this.ac.onstatechange = () => {
          if (this.ac.state === 'running') this.#onRunning();
        };
      } catch (e) {}
    }
    if (!this.ac) return;
    if (this.ac.state !== 'running') this.ac.resume().catch(() => {});
    if (!this.ac.__unlocked) {
      this.ac.__unlocked = 1;
      try {
        const s = this.ac.createBufferSource();
        s.buffer = this.ac.createBuffer(1, 1, 22050);
        s.connect(this.ac.destination);
        s.start(0);
      } catch (e) {}
    }
  }

  // a tone of frequency f (Hz) for dur seconds, of oscillator type `type`, at volume vol, its pitch sliding to f*slide
  tone(f, dur, type, vol, slide) {
    if (this.muted || !this.ac) return;
    const t = this.ac.currentTime,
      o = this.ac.createOscillator(),
      g = this.ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(f * slide, t + dur * 0.6);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur);
  }
}
