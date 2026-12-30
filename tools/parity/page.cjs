// What the parity probe adds to the page before the game loads (a Playwright init script), besides the browser tests'
// own clock and seeded chance (tests/page-clock.cjs), so that the same taps give the same game, frame for frame:
//  - the window.__fs test API is turned on and saved data starts empty
//  - every sound the game makes is logged: each audio node made and each value set on it, in order, folded into a
//    running hash (window.__audio), as the probe can't hear (values only: the audio clock runs in real time)
function probedPage() {
  window.__FS_TEST__ = true;
  try { localStorage.clear(); } catch (e) {}

  window.__audio = { n: 0, h: 2166136261 };
  const note = x => {
    const a = window.__audio, u = String(x);
    a.n++;
    for (let i = 0; i < u.length; i++) { a.h ^= u.charCodeAt(i); a.h = Math.imul(a.h, 16777619) >>> 0; }
  };
  if (window.BaseAudioContext && window.AudioParam) {
    for (const k of ['createOscillator', 'createGain', 'createBiquadFilter', 'createBufferSource'])
      BaseAudioContext.prototype[k] = (f => function (...a) { note(k); return f.apply(this, a); })(BaseAudioContext.prototype[k]);
    for (const k of ['setValueAtTime', 'linearRampToValueAtTime', 'exponentialRampToValueAtTime'])
      AudioParam.prototype[k] = (f => function (v, t) { note(k[0] + (+v).toPrecision(8)); return f.call(this, v, t); })(AudioParam.prototype[k]);
    const type = Object.getOwnPropertyDescriptor(OscillatorNode.prototype, 'type');
    Object.defineProperty(OscillatorNode.prototype, 'type', { ...type, set(v) { note(v); type.set.call(this, v); } });
  }
}

module.exports = { probedPage };
