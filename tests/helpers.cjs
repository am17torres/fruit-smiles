// Shared setup for the Fruit Smiles test suite.
// Each test gets a fresh iPhone-sized page with:
//  - window.__FS_TEST__ set, so the game exposes window.__fs (state + a few actions)
//  - an analyser spliced in front of the speakers, so tests can measure real audio output
//  - page errors collected, so any test can assert "no errors happened"
//  - saved data (localStorage) that starts empty, then lasts across reloads and copies opened with openCopy()
//  - a clock the test moves by hand and seeded chance (see page-clock.cjs), so a test does the same thing every run on
//    any machine. Nothing in the game moves between two lines of a test; to let time pass or wait for something, use:
//      g.play(ms)               ms of play go by
//      g.until(fn, arg, ms)     play goes by until fn(arg) is true in the page; fails after ms of play (5 s)
//      g.eventually(fn, arg)    waits, in real time, for work the browser does by itself: loading a picture, making a file
//    (Playwright's own waits don't fit: waitForTimeout lets real time pass, not the game's, and waitForFunction would
//    wait for frames that never come. The meta suite checks no test uses them.)
const path = require('path');
const fs = require('fs');
const http = require('http');
const { chromium, devices } = require('playwright');
const { downloadsSide, shareSide } = require('./fake-downloads.cjs');
const { pageClock } = require('./page-clock.cjs');

// The game is served from a local web server, as the real page is, not opened as a file:
// a file:// page's saved data (localStorage) is sometimes lost across a reload in this browser.
const FILE = path.resolve(__dirname, '..', 'index.html');
let server, GAME;
async function gameUrl() {
  if (!server) {
    server = http.createServer((req, res) => {
      const u = decodeURIComponent(req.url.split('?')[0]);
      // the game: its page, styles and modules, its font, the pictures for its fruit styles, and its soundtracks with their covers
      if (u === '/index.html') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }); res.end(fs.readFileSync(FILE)); return; }
      const m = /^\/((styles|music)\/[\w-]+\.(webp|mp3)|fonts\/[\w-]+\.woff2|css\/[\w-]+\.css|src\/([\w-]+\/)*[\w-]+\.js)$/.test(u) && path.join(path.dirname(FILE), u);
      const TYPE = { mp3: 'audio/mpeg', webp: 'image/webp', woff2: 'font/woff2', css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8' };
      if (m && fs.existsSync(m)) { res.writeHead(200, { 'content-type': TYPE[m.split('.').pop()] }); res.end(fs.readFileSync(m)); return; }
      res.writeHead(404); res.end();
    });
    await new Promise(r => server.listen(0, '127.0.0.1', r));
    GAME = `http://127.0.0.1:${server.address().port}/index.html`;
  }
  return GAME;
}

let browser;
async function getBrowser() {
  if (!browser) browser = await chromium.launch();
  return browser;
}
async function closeBrowser() {
  if (browser) await browser.close();
  browser = null;
  if (server) await new Promise(r => server.close(r));
  server = null;
}

// fn(arg) in the page, asked again and again until it is truthy, for up to ms of real time
async function eventually(page, fn, arg, ms = 30000) {
  for (const end = Date.now() + ms; ; await new Promise(r => setTimeout(r, 20))) {
    if (await page.evaluate(fn, arg)) return;
    if (Date.now() > end) throw new Error(`still not so after ${ms / 1000} s: ${fn}`);
  }
}

// the page's time as openGame gives it to a test: moved by hand (page-clock.cjs)...
const handClock = page => ({
  play: ms => page.evaluate(ms => window.__clock.run(ms), ms),
  until: async (fn, arg, ms = 5000) => {
    const was = await page.evaluate(([src, arg, ms]) => window.__clock.until((0, eval)(`(${src})`), arg, ms), [fn.toString(), arg, ms]);
    if (!was) throw new Error(`still not so after ${ms / 1000} s of play: ${fn}`);
  },
  eventually: (fn, arg, ms) => eventually(page, fn, arg, ms),
  settle: () => page.evaluate(() => window.__clock.settle()),
});
// ...or real, as it is for a player
const realClock = page => ({
  play: ms => page.waitForTimeout(ms),
  until: (fn, arg, ms = 5000) => page.waitForFunction(fn, arg, { timeout: ms }),
  eventually: (fn, arg, ms) => eventually(page, fn, arg, ms),
  // (animations that never end, the sun's rays and the clouds, don't count)
  settle: () => page.waitForFunction(() => document.getAnimations().every(a => a.playState !== 'running' || a.effect.getComputedTiming().iterations === Infinity), null, { timeout: 5000 }).catch(() => {}),
});

// downloads: 'ok', 'decline' or 'none' gives the page a stand-in for the platform's downloads capability;
// (left out, the page is a plain web page of its own, as on GitHub Pages);
// share: 'ok', 'cancel' or 'needsTap' gives the page a phone's share sheet (see shareSide);
// style: a fruit style to open with (?style=, e.g. 'classic' for the drawn-in-code shapes the shape tests measure);
// colorScheme: 'dark' or 'light'; noWebp: the browser can't make WebP images (as on an iPhone);
// vol: the volume the first load starts with, as if the player had set it (a new player's is 0, silent);
// hz: the screen's frames a second; seed: for the game's chance (FS_HZ=120 FS_SEED=7 npm run test:only -- play tries
// other ones, to see that a test doesn't pass by luck);
// realTime: the page keeps its real clock (the audio suite: sound plays on the sound card's time, not the page's)
async function openGame({ start = true, device = 'iPhone 13', viewport, downloads, share, colorScheme, noWebp, style, vol, hz = +process.env.FS_HZ || 60, seed = +process.env.FS_SEED || 1, realTime = false } = {}) {
  const b = await getBrowser();
  const opts = { ...devices[device] };
  if (viewport) opts.viewport = viewport;
  if (colorScheme) opts.colorScheme = colorScheme;
  const context = await b.newContext(opts);
  // every page in this context (a reload, or a second copy of the game) gets the same set-up
  if (!realTime) await context.addInitScript(pageClock, { hz, seed });
  await context.addInitScript(vol => {
    window.__FS_TEST__ = true;
    try { if (!localStorage.getItem('__fs_test')) { localStorage.clear(); localStorage.setItem('__fs_test', '1'); if (vol != null) localStorage.setItem('fs_vol', JSON.stringify(vol)); }
      if (sessionStorage.getItem('__fs_fresh')) { sessionStorage.removeItem('__fs_fresh'); localStorage.removeItem('fs_game'); } } catch (e) {}
    const A = window.AudioContext;
    window.__ctxs = [];
    window.AudioContext = class extends A {
      constructor(...a) {
        super(...a);
        window.__ctxs.push(this);
        this.__an = this.createAnalyser();
        this.__an.fftSize = 2048;
      }
    };
    const connect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (t, ...r) {
      if (t instanceof AudioDestinationNode && this.context.__an) connect.call(this, this.context.__an);
      return connect.call(this, t, ...r);
    };
    // root-mean-square level of what is reaching the speakers right now
    window.__rms = () => {
      const a = window.__ctxs[window.__ctxs.length - 1];
      if (!a) return 0;
      const d = new Float32Array(2048);
      a.__an.getFloatTimeDomainData(d);
      let s = 0;
      for (const x of d) s += x * x;
      return Math.sqrt(s / d.length);
    };
  }, vol ?? null);
  if (downloads) await context.addInitScript(downloadsSide, downloads);
  if (share) await context.addInitScript(shareSide, share);
  if (noWebp) await context.addInitScript(() => {
    const to = HTMLCanvasElement.prototype.toDataURL, tb = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toDataURL = function (t, ...r) { return to.call(this, t === 'image/webp' ? 'image/png' : t, ...r); };
    HTMLCanvasElement.prototype.toBlob = function (cb, t, ...r) { return tb.call(this, cb, t === 'image/webp' ? 'image/png' : t, ...r); };
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  const time = realTime ? realClock(page) : handClock(page);
  // cards and menus have finished popping in before a tap: a button is where it looks to be
  for (const press of ['tap', 'click']) {
    const real = page[press].bind(page);
    page[press] = async (selector, options) => { await time.settle(); return real(selector, options); };
  }
  const url = await gameUrl() + (style ? `?style=${style}` : '');
  // the page is ready once the game runs and its font and pictures are in: from then on nothing arrives by itself
  const ready = () => time.eventually(async () => { if (!window.__fs) return false; await document.fonts.ready; const s = window.__fs.style; return (!s.img || s.loaded) && Object.values(window.__fs.clipIconsReady()).every(Boolean); });
  await page.goto(url);
  await ready();
  // the game asks for the downloads capability as it loads; a save tapped before the answer comes finds none
  if (downloads) await time.eventually(() => window.__fs.clip.dl !== 'pending');
  if (start) {
    await page.tap('#play');
    await time.until(() => window.__fs.s.playing);
  }
  const api = {
    page, context, errors,
    play: time.play, until: time.until, eventually: time.eventually,
    state: () => page.evaluate(() => window.__fs.s),
    // loudest output level seen over a window of time (with realTime)
    peakLevel: async (ms = 1200) => {
      let peak = 0;
      for (let t = 0; t < ms; t += 60) {
        await page.waitForTimeout(60);
        peak = Math.max(peak, await page.evaluate(() => window.__rms()));
      }
      return peak;
    },
    // tap inside the jar at world coordinates
    tapWorld: async (x, y) => {
      const p = await page.evaluate(([x, y]) => window.__fs.toScreen(x, y), [x, y]);
      await page.touchscreen.tap(p.x, p.y);
    },
    // put one finger down at world coordinates; returns { move(x, y), up() } (real touch events)
    finger: async (x, y) => {
      const cdp = await context.newCDPSession(page);
      const at = (x, y) => page.evaluate(([x, y]) => window.__fs.toScreen(x, y), [x, y]);
      const touch = async (type, x, y) => {
        const p = type === 'touchEnd' ? null : await at(x, y);
        await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ x: p.x, y: p.y, id: 1 }] : [] });
        await time.play(40);
      };
      await touch('touchStart', x, y);
      return {
        move: (x, y) => touch('touchMove', x, y),
        up: async () => { await touch('touchEnd'); await cdp.detach(); },
      };
    },
    // make Math.random return a fixed value for the next call(s) of fn
    withRandom: (v, fn) => page.evaluate(([v, src]) => {
      const R = Math.random; Math.random = () => v;
      try { return (0, eval)(src)(); } finally { Math.random = R; }
    }, [v, `(${fn})`]),
    // load the page again, as a player coming back later would (saved data kept): a game under way is there again, in the
    // pause menu. fresh: without that game (the rest of the saved data kept), so the page opens on the start card
    reload: async ({ fresh = false } = {}) => {
      if (fresh) await page.evaluate(() => sessionStorage.setItem('__fs_fresh', '1'));
      await page.reload(); await ready();
    },
    // a second copy of the game open at the same time, sharing saved data (another tab, or the chat panel and the full page)
    openCopy: async () => { const p = await context.newPage(); await p.goto(url); await eventually(p, () => window.__fs); return p; },
    close: () => context.close(),
  };
  return api;
}

module.exports = { openGame, closeBrowser, getBrowser };
