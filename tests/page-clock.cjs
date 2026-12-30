// Time in the browser tests. The game's page gets a clock the test moves by hand, so a test sees the same frames, of
// the same length, on a fast laptop and on a busy CI machine: nothing in the game happens while the test isn't looking,
// and "3 seconds" is always 3 seconds of play. Chance is seeded too, so every run deals the same fruit.
//
// Runs inside the page before the game loads (openGame adds it). It takes the place of the timers, the animation frames
// and performance.now; it moves the CSS and scripted animations along with them; and it makes smooth scrolling instant.
//   hz     how many frames a second the page's screen shows (a phone's 60 or 120, a laptop's 144, a phone saving its
//          battery 30)
//   seed   for Math.random
// window.__clock.run(ms, each) lets time pass, calling each() after every frame if it's given; .until(fn, arg, ms) lets
// it pass until fn(arg) is truthy, and says whether it was. What the browser does in its own time (decoding a picture, encoding a file, playing sound) is not on this clock.
function pageClock({ hz, seed }) {
  const realTimeout = window.setTimeout.bind(window),
    realFrame = window.requestAnimationFrame.bind(window),
    FRAME = 1000 / hz;
  let now = 0,
    frame = 0, // frames shown so far: the time is counted from them, so it never drifts
    ids = 0,
    waiting = []; // the callbacks waiting for the next frame: [id, fn]
  const timers = new Map(); // id → { at, fn }

  performance.now = () => now;
  const born = Date.UTC(2026, 0, 1);
  Date.now = () => born + Math.floor(now);

  window.setTimeout = (fn, ms, ...args) => {
    const id = --ids; // below zero, so never mistaken for one of the browser's
    timers.set(id, { at: now + Math.max(0, ms || 0), fn: () => fn(...args) });
    // a timeout of no time isn't a wait but a way to let the browser breathe (the GIF maker does): due at once, it
    // runs with the clock standing still too
    if (!(ms > 0)) realTimeout(() => { const t = timers.get(id); if (t) { timers.delete(id); t.fn(); } }, 0);
    return id;
  };
  window.clearTimeout = id => timers.delete(id);
  window.setInterval = () => { throw new Error('the test clock has no setInterval: the game uses none'); };
  window.requestAnimationFrame = fn => (waiting.push([--ids, fn]), ids);
  window.cancelAnimationFrame = id => (waiting = waiting.filter(w => w[0] !== id));

  // the timers due by `end`, in the order they fall due (a timer may set another)
  const runTimers = end => {
    for (;;) {
      let next = null;
      for (const [id, t] of timers) if (t.at <= end && (!next || t.at < next.at)) next = { id, ...t };
      if (!next) break;
      timers.delete(next.id);
      now = Math.max(now, next.at);
      next.fn();
    }
    now = end;
  };

  // The animations on the page that come to an end are held, and moved on by hand. (The ones that never do, the sun's
  // rays and the clouds, are left alone.) A new one is held on the browser's next frame, before it has moved.
  const played = new WeakMap(); // animation → how far it has played (ms)
  const endOf = a => a.effect.getComputedTiming().endTime,
    ending = () => document.getAnimations().filter(a => a.playState !== 'finished' && endOf(a) !== Infinity);
  const hold = (a, at) => {
    played.set(a, at);
    a.pause();
    a.currentTime = at;
  };
  (function holdNew() {
    for (const a of ending()) if (!played.has(a)) hold(a, 0);
    realFrame(holdNew);
  })();
  // moves them on; true if one just ended
  const runAnimations = ms => {
    let ended = false;
    for (const a of ending()) {
      const at = (played.get(a) ?? 0) + ms;
      if (at < endOf(a)) hold(a, at);
      else {
        a.finish();
        ended = true;
      }
    }
    return ended;
  };

  const showFrame = async () => {
    const end = ++frame * FRAME;
    runTimers(end);
    const ended = runAnimations(FRAME),
      due = waiting;
    waiting = [];
    for (const [, fn] of due) fn(now);
    // the browser tells of an animation's end when it next draws
    if (ended) await new Promise(realFrame);
  };

  window.__clock = {
    // (then the browser draws once itself, so what it does as it draws, such as saying that a list scrolled, is done too)
    async run(ms, each = () => {}) {
      for (const last = frame + Math.round(ms / FRAME); frame < last; each()) await showFrame();
      await new Promise(realFrame);
    },
    async until(fn, arg, ms) {
      for (const last = frame + Math.round(ms / FRAME); ; await showFrame()) {
        if (await fn(arg)) return true;
        if (frame >= last) return false;
      }
    },
    // the cards and menus popping in are done popping in (an animation the game itself started, an icon flying to the
    // tray, goes on: the game waits for it to land)
    settle() {
      for (const a of ending()) if (a instanceof CSSAnimation || a instanceof CSSTransition) a.finish();
    },
  };

  const scrollTo = Element.prototype.scrollTo;
  Element.prototype.scrollTo = function (...args) {
    return args.length === 1 ? scrollTo.call(this, { ...args[0], behavior: 'instant' }) : scrollTo.apply(this, args);
  };

  // mulberry32, as in tests/unit/support.mjs
  let a = seed >>> 0;
  Math.random = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

module.exports = { pageClock };
