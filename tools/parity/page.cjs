// What the parity probe adds to the page before the game loads (a Playwright init script), so that the game becomes a
// pure function of its inputs: the same seed and the same taps give the same game, frame for frame.
//  - Math.random is a seeded generator (mulberry32)
//  - time is virtual: performance.now() moves only when the probe advances a frame, requestAnimationFrame callbacks run
//    only then, and setTimeout callbacks run in order of their due time on the same clock
//  - the window.__fs test API is turned on and saved data starts empty
//  - every sound the game makes is logged: each audio node made and each value set on it, in order, folded into a
//    running hash (window.__audio), as the probe can't hear (values only: the audio clock runs in real time)
// The probe drives it through window.__vt (see below) and reads the game through window.__fs and the page itself.

function deterministicPage(seed) {
  window.__FS_TEST__ = true;
  try { localStorage.clear(); } catch (e) {}

  let s = seed >>> 0;
  Math.random = function random() {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const realNow = performance.now.bind(performance);
  let now = 1000;
  Performance.prototype.now = function () { return now; };

  let frames = new Map(), frameId = 0;
  window.requestAnimationFrame = cb => { frames.set(++frameId, cb); return frameId; };
  window.cancelAnimationFrame = id => { frames.delete(id); };

  let timers = [], timerId = 0;
  window.setTimeout = (cb, ms, ...args) => {
    const id = ++timerId;
    if (typeof cb === 'function') timers.push({ id, at: now + Math.max(0, +ms || 0), cb, args });
    return id;
  };
  window.clearTimeout = id => { timers = timers.filter(t => t.id !== id); };
  window.setInterval = () => { throw new Error('parity probe: setInterval is not virtualised'); };

  // runs every timer due by `until`, earliest first (ties in the order they were set), the clock at each one's time
  function runTimers(until) {
    for (;;) {
      let next = null;
      for (const t of timers) if (t.at <= until && (!next || t.at < next.at || (t.at === next.at && t.id < next.id))) next = t;
      if (!next) return;
      timers = timers.filter(t => t !== next);
      now = Math.max(now, next.at);
      next.cb(...next.args);
    }
  }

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

  window.__vt = {
    // advance n frames of ms each: timers due in the frame run first, then the animation-frame callbacks
    frames(n, ms = 1000 / 60) {
      for (let i = 0; i < n; i++) {
        const to = now + ms;
        runTimers(to);
        now = to;
        const cbs = [...frames.values()];
        frames.clear();
        for (const cb of cbs) cb(now);
      }
    },
    // only the timers (for work that waits on setTimeout(0) between steps, such as making a GIF)
    timers(ms = 0) { runTimers(now + ms); now += ms; },
    get now() { return now; },
    realNow,
  };
}

module.exports = { deterministicPage };
