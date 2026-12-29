// Shared setup for the Fruit Smiles test suite.
// Each test gets a fresh iPhone-sized page with:
//  - window.__FS_TEST__ set, so the game exposes window.__fs (state + a few actions)
//  - an analyser spliced in front of the speakers, so tests can measure real audio output
//  - page errors collected, so any test can assert "no errors happened"
//  - saved data (localStorage) that starts empty, then lasts across reloads and copies opened with openCopy()
const path = require('path');
const fs = require('fs');
const http = require('http');
const { chromium, devices } = require('playwright');
const { downloadsSide, shareSide } = require('./fake-downloads.cjs');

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

// downloads: 'ok', 'decline' or 'none' gives the page a stand-in for the platform's downloads capability;
// (left out, the page is a plain web page of its own, as on GitHub Pages);
// share: 'ok', 'cancel' or 'needsTap' gives the page a phone's share sheet (see shareSide);
// style: a fruit style to open with (?style=, e.g. 'classic' for the drawn-in-code shapes the shape tests measure);
// colorScheme: 'dark' or 'light'; noWebp: the browser can't make WebP images (as on an iPhone)
async function openGame({ start = true, device = 'iPhone 13', viewport, downloads, share, colorScheme, noWebp, style, vol } = {}) {
  const b = await getBrowser();
  const opts = { ...devices[device] };
  if (viewport) opts.viewport = viewport;
  if (colorScheme) opts.colorScheme = colorScheme;
  const context = await b.newContext(opts);
  // every page in this context (a reload, or a second copy of the game) gets the same set-up
  // vol: the volume the first load starts with, as if the player had set it (a new player's is 0, silent); a reload
  // keeps what the game saved
  await context.addInitScript(vol => {
    window.__FS_TEST__ = true;
    try { if (!localStorage.getItem('__fs_test')) { localStorage.clear(); localStorage.setItem('__fs_test', '1'); if (vol != null) localStorage.setItem('fs_vol', JSON.stringify(vol)); } } catch (e) {}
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
  // a tap waits for cards and menus to finish popping in: on a busy machine (two test files at once) Playwright can
  // judge a button still before its card has settled, and the tap lands where the button just was. Animations that
  // never end (the sun's rays, the clouds) don't count.
  const tap = page.tap.bind(page);
  page.tap = async (selector, options) => {
    await page.waitForFunction(() => document.getAnimations().every(a => a.playState !== 'running' || a.effect.getComputedTiming().iterations === Infinity), null, { timeout: 5000 }).catch(() => {});
    return tap(selector, options);
  };
  await page.goto(await gameUrl() + (style ? `?style=${style}` : ''));
  await page.waitForFunction(() => window.__fs);
  // the game asks for the downloads capability as it loads; a save tapped before the answer comes finds none
  if (downloads) await page.waitForFunction(() => window.__fs.clip.dl !== 'pending');
  if (start) {
    await page.tap('#play');
    await page.waitForFunction(() => window.__fs.s.playing);
  }
  const api = {
    page, context, errors,
    state: () => page.evaluate(() => window.__fs.s),
    // loudest output level seen over a window of time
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
        await page.waitForTimeout(40);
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
    // load the page again, as a player coming back later would (saved data kept)
    reload: async () => { await page.reload(); await page.waitForFunction(() => window.__fs); },
    // a second copy of the game open at the same time, sharing saved data (another tab, or the chat panel and the full page)
    openCopy: async () => { const p = await context.newPage(); await p.goto(GAME); await p.waitForFunction(() => window.__fs); return p; },
    close: () => context.close(),
  };
  return api;
}

module.exports = { openGame, closeBrowser, getBrowser };
