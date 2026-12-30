// The parity probe: plays the same scripted sessions on two copies of the game, an older commit and the working tree,
// with the browser tests' clock and seeded chance (tests/page-clock.cjs), and checks they behave identically: game state
// (exact positions and speeds of every fruit, score, power-ups...), the pixels of every canvas, the page's markup,
// focus and saved data, sampled every few frames. Made for refactoring: a change that only moves code around must pass.
//
//   node tools/parity.cjs                    compare with origin/main
//   node tools/parity.cjs --base 912521b     compare with another commit
//   node tools/parity.cjs --only play,menus  some sessions (see tools/parity/scenarios.cjs)
//   node tools/parity.cjs --self             the working tree against itself: checks the probe is deterministic
//   node tools/parity.cjs --perf             also time frames on a packed jar, old and new
// Traces are written to $TMPDIR/fruit-smiles-parity/traces for a closer look when something differs.
const { execFileSync } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const { pageClock } = require('../tests/page-clock.cjs');
const { probedPage } = require('./parity/page.cjs');
const { pixelsApart } = require('./parity/png.cjs');
const SCENARIOS = require('./parity/scenarios.cjs');
const { SETUP } = SCENARIOS;

const HZ = 60;
const ROOT = path.resolve(__dirname, '..');
const TMP = path.join(os.tmpdir(), 'fruit-smiles-parity');
const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const SELF = argv.includes('--self'), PERF = argv.includes('--perf');
const BASE = opt('--base', 'origin/main');
const ONLY = (opt('--only', '') || '').split(',').filter(Boolean);

// a copy of the game at a commit, extracted once and kept
function checkout(ref) {
  const sha = execFileSync('git', ['rev-parse', ref], { cwd: ROOT, encoding: 'utf8' }).trim();
  const dir = path.join(TMP, 'trees', sha);
  if (!fs.existsSync(path.join(dir, 'index.html'))) {
    fs.mkdirSync(dir, { recursive: true });
    execFileSync('sh', ['-c', `git archive ${sha} | tar -x -C "${dir}"`], { cwd: ROOT });
  }
  return { sha, dir };
}

// one sample of everything observable, taken inside the page
async function SAMPLE(opts) {
  await new Promise(done => setTimeout(done)); // what the tap just before set off at once (its first sound) is done
  const f = window.__fs;
  const s = { ...f.s };
  for (const k of ['pending', 'musAt', 'acState', 'musOn']) delete s[k]; // timing of sound and of animations in real time
  const fnv = u => { let h = 2166136261 >>> 0; for (let i = 0; i < u.length; i++) { h ^= u[i]; h = Math.imul(h, 16777619); } return (h >>> 0).toString(16); };
  const pix = id => {
    const c = document.getElementById(id);
    if (!c || !c.width || !c.height) return null;
    return `${c.width}x${c.height}:${fnv(new Uint32Array(c.getContext('2d').getImageData(0, 0, c.width, c.height).data.buffer))}`;
  };
  const body = document.body.cloneNode(true);
  for (const e of body.querySelectorAll('script')) e.remove();
  // the tray's scroll-edge fades follow scroll events, which the browser sends on its own schedule: left out
  const tray = body.querySelector('#tray');
  if (tray) tray.classList.remove('more', 'back');
  const root = document.documentElement, { cost, ...clip } = f.clip;
  const out = {
    s, balls: f.balls(), texts: f.texts, time: f.time, clip,
    audio: window.__audio ? `${window.__audio.n}:${window.__audio.h.toString(16)}` : null,
    px: { c: pix('c'), nextC: pix('nextC'), legC: pix('legC'), lad1: pix('lad1'), lad2: pix('lad2'), clipC: pix('clipC') },
    root: { style: root.getAttribute('style'), cls: root.className, scene: root.dataset.scene || null },
    dom: body.outerHTML.replace(/blob:[^"']+/g, 'blob:'),
    // focus on something just hidden or disabled moves to the body on the browser's own schedule, in real time: count it as there
    focus: (a => (a && a !== document.body && !a.disabled && a.getClientRects().length ? a.id || a.tagName : 'BODY'))(document.activeElement),
    store: Object.keys(localStorage).sort().map(k => [k, localStorage.getItem(k)]),
  };
  if (opts && opts.file) {
    const b = new Uint8Array(await (await fetch(document.getElementById('clipImg').src)).arrayBuffer());
    out.file = `${b.length}:${fnv(b)}`;
  }
  return out;
}

async function play(browser, url, name, dump) {
  const setup = SETUP[name] || {};
  const context = await browser.newContext({
    viewport: setup.viewport || { width: 390, height: 844 }, deviceScaleFactor: setup.dpr || 1,
    reducedMotion: 'reduce', colorScheme: 'light', acceptDownloads: true,
  });
  await context.addInitScript(pageClock, { hz: HZ, seed: setup.seed || 1 });
  await context.addInitScript(probedPage);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const samples = [], doms = {}, shots = {};
  let frame = 0;
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const take = async (label, opts, shot) => {
    const x = await page.evaluate(SAMPLE, opts || null);
    // the page as drawn (styles, layout, the menus): after taps and at marks, where the page changes
    // (compared with a tolerance, apart from the rest: see compare)
    if (shot) {
      const png = await page.screenshot({ animations: 'disabled', caret: 'hide' });
      shots[samples.length] = png;
      x.shot = true;
      if (process.env.PARITY_SHOTS && dump) { fs.mkdirSync(dump, { recursive: true }); fs.writeFileSync(path.join(dump, `${samples.length}.png`), png); }
    }
    const h = crypto.createHash('sha1').update(x.dom).digest('hex').slice(0, 12);
    doms[h] = x.dom; x.dom = h;
    samples.push({ label, frame, ...x });
  };
  const p = {
    async run(n, every = 10) {
      for (let done = 0; done < n;) {
        const k = Math.min(every, n - done);
        await page.evaluate(ms => window.__clock.run(ms), (k * 1000) / HZ);
        frame += k; done += k;
        await take('run');
      }
    },
    press: key => page.keyboard.press(key),
    async click(sel) { await page.click(sel, { timeout: 5000 }); await take(`click ${sel}`, null, true); },
    // a tap that starts work running in real time (encoding a picture): no sample until it is done
    press0: sel => page.click(sel, { timeout: 5000 }),
    async tapFruit(i) {
      const at = await page.evaluate(i => { const f = window.__fs, b = f.balls()[i]; return b ? f.toScreen(b.x, b.y) : null; }, i);
      if (at) await page.mouse.click(at.x, at.y);
      await take(`tap fruit ${i}`);
    },
    async tapHighest() {
      const at = await page.evaluate(() => { const f = window.__fs, b = f.balls().sort((a, b) => a.top - b.top)[0]; return b ? f.toScreen(b.x, b.y) : null; });
      if (at) await page.mouse.click(at.x, at.y);
      await take('tap highest fruit');
    },
    eval: (fn, arg) => page.evaluate(fn, arg),
    mark: (label, opts) => take(label, opts, true),
    // waits in real time for something the clock doesn't move (pictures arriving, a GIF being made): the game stands still
    async waitReal(fn, ms = 60000) {
      for (const t0 = Date.now(); !(await page.evaluate(fn)); await sleep(30)) if (Date.now() - t0 > ms) throw new Error(`${name}: timed out waiting for ${fn}`);
    },
  };
  await page.goto(url + (setup.style ? `?style=${setup.style}` : ''));
  // the menus' backdrop blur rasterises a level differently now and then: off on both sides, so screenshots compare exactly
  await page.addStyleTag({ content: '*{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}' });
  // ready: the game is up, its font and its fruit pictures are in (they arrive in real time; the game waits meanwhile)
  await p.waitReal(() => window.__fs && document.fonts.status === 'loaded' && (window.__fs.style.id === 'classic' || window.__fs.style.loaded));
  await p.run(30, 10);
  await SCENARIOS[name](p);
  await context.close();
  if (dump) {
    fs.mkdirSync(path.dirname(dump), { recursive: true });
    fs.writeFileSync(dump + '.json', JSON.stringify({ samples, errors }, null, 1));
    fs.writeFileSync(dump + '.dom.json', JSON.stringify(doms, null, 1));
  }
  return { samples, doms, shots, errors };
}

// where two values first differ, as a path and the two values
function firstDiff(a, b, at = '') {
  if (JSON.stringify(a) === JSON.stringify(b)) return null;
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { const d = firstDiff(a[k], b[k], `${at}.${k}`); if (d) return d; }
  }
  return { at: at || '(value)', a, b };
}
const short = v => { const s = JSON.stringify(v); return s && s.length > 160 ? s.slice(0, 160) + '…' : s; };

function domDiff(a, b) {
  let i = 0; while (i < a.length && a[i] === b[i]) i++;
  return `\n      old: …${a.slice(Math.max(0, i - 80), i + 120)}…\n      new: …${b.slice(Math.max(0, i - 80), i + 120)}…`;
}

function compare(name, A, B) {
  const errs = [...A.errors.map(e => `old: ${e}`), ...B.errors.map(e => `new: ${e}`)];
  if (A.samples.length !== B.samples.length) errs.push(`${A.samples.length} samples on the old side, ${B.samples.length} on the new`);
  const n = Math.min(A.samples.length, B.samples.length);
  for (let i = 0; i < n; i++) {
    const a = A.samples[i], b = B.samples[i];
    const d = firstDiff(a, b);
    if (!d) continue;
    let more = '';
    if (d.at === '.dom') more = domDiff(A.doms[a.dom], B.doms[b.dom]);
    errs.push(`sample ${i} (frame ${a.frame}, after "${a.label}"): ${d.at} differs\n      old: ${short(d.a)}\n      new: ${short(d.b)}${more}`);
    break;
  }
  // screenshots: the same but for a few pixels of anti-aliasing, which the browser varies now and then (seen: up to
  // 44 pixels, at most 30 levels apart). More than 20 pixels changed by more than 40 levels is a real difference.
  for (let i = 0; i < n && !errs.length; i++) {
    if (!A.shots[i] || !B.shots[i]) continue;
    const apart = pixelsApart(A.shots[i], B.shots[i], 40);
    if (apart > 20) { errs.push(`sample ${i} (frame ${A.samples[i].frame}, after "${A.samples[i].label}"): the page looks different (${apart} pixels; PARITY_SHOTS=1 saves the screenshots)`); break; }
  }
  return { n, errs };
}

async function perf(browser, url) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, reducedMotion: 'reduce' });
  await context.addInitScript(pageClock, { hz: HZ, seed: 5 });
  await context.addInitScript(probedPage);
  const page = await context.newPage();
  await page.goto(url);
  for (const t0 = Date.now(); !(await page.evaluate(() => window.__fs && window.__fs.style.loaded)) && Date.now() - t0 < 15000;) await new Promise(r => setTimeout(r, 30));
  await page.click('#play');
  await page.evaluate(async () => { await window.__clock.run(150); window.__fs.seedParty(); await window.__clock.run(500); });
  const runs = [];
  for (let k = 0; k < 7; k++) runs.push(await page.evaluate(async () => { const real = () => Performance.prototype.now.call(performance), t = real(); await window.__clock.run(2000); return (real() - t) / 120; }));
  const balls = await page.evaluate(() => window.__fs.s.n);
  await context.close();
  runs.sort((a, b) => a - b);
  return { median: runs[3], best: runs[0], balls };
}

(async () => {
  const names = ONLY.length ? ONLY : Object.keys(SCENARIOS).filter(k => k !== 'SETUP');
  const bad = names.filter(n => !SCENARIOS[n] || n === 'SETUP');
  if (bad.length) { console.error(`No session called ${bad.join(', ')}`); process.exit(2); }
  const base = SELF ? { sha: 'working tree', dir: ROOT } : checkout(BASE);
  const old = await serve(base.dir), cur = await serve(ROOT);
  const browser = await chromium.launch();
  const out = path.join(TMP, 'traces');
  console.log(`Parity: ${SELF ? 'the working tree against itself' : `${BASE} (${base.sha.slice(0, 7)}) against the working tree`}`);
  let failed = 0;
  const t0 = Date.now();
  try {
    // two sessions at a time (four pages), the longest first; the pages' clock is the probe's, so none slows another
    const queue = [...names].sort((a, b) => (b === 'overflow') - (a === 'overflow'));
    const player = async () => {
      const name = queue.shift();
      if (!name) return;
      const t = Date.now();
      const [A, B] = await Promise.all([play(browser, old.url, name, path.join(out, `${name}.old`)), play(browser, cur.url, name, path.join(out, `${name}.new`))]);
      const { n, errs } = compare(name, A, B);
      console.log(`  ${errs.length ? 'DIFFERS' : 'same   '} ${name.padEnd(9)} ${String(n).padStart(4)} samples  ${((Date.now() - t) / 1000).toFixed(1)}s`);
      for (const e of errs) console.log('    ' + e);
      if (errs.length) failed++;
      await player();
    };
    await Promise.all([player(), player()]);
    if (PERF) {
      const [a, b] = [await perf(browser, old.url), await perf(browser, cur.url)];
      console.log(`  frame time on a packed jar (${a.balls} fruit, 2x pixels): old ${a.median.toFixed(2)} ms (best ${a.best.toFixed(2)}), new ${b.median.toFixed(2)} ms (best ${b.best.toFixed(2)})`);
    }
  } finally {
    await browser.close(); old.close(); cur.close();
  }
  console.log(`${failed ? `${failed} session(s) differ` : 'All sessions identical'} (${((Date.now() - t0) / 1000).toFixed(0)}s). Traces: ${out}`);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
