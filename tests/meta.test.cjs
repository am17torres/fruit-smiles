// How a shared link looks: the link-preview tags in index.html and the picture they point to.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const head = html.slice(0, html.indexOf('</head>'));
const meta = (attr, name) => { const m = head.match(new RegExp(`<meta ${attr}="${name}" content="([^"]*)">`)); return m && m[1]; };
const SITE = 'https://am17torres.github.io/fruit-smiles/';

test('the page has a title, a description and Open Graph tags for link previews', () => {
  assert.equal(meta('property', 'og:title'), 'Fruit Smiles');
  assert.equal(meta('property', 'og:type'), 'website');
  assert.equal(meta('property', 'og:url'), SITE);
  const d = meta('name', 'description');
  assert.ok(d && d.length >= 50 && d.length <= 200, `description: ${d}`);
  assert.equal(meta('property', 'og:description'), d);
  assert.ok(meta('property', 'og:image:alt'), 'the picture is described');
});

test('the preview picture is a full web address to og.png on the site, for Open Graph and for X (Twitter)', () => {
  assert.equal(meta('property', 'og:image'), SITE + 'og.png', 'previews need a full https address');
  assert.equal(meta('name', 'twitter:image'), SITE + 'og.png');
  assert.equal(meta('name', 'twitter:card'), 'summary_large_image', 'the big picture, not a small square');
  assert.equal(meta('property', 'og:image:width'), '1200');
  assert.equal(meta('property', 'og:image:height'), '630');
});

test('og.png is there: a 1200 x 630 PNG under 1 MB', () => {
  const b = fs.readFileSync(path.join(ROOT, 'og.png'));
  assert.equal(b.subarray(1, 4).toString('latin1'), 'PNG');
  assert.deepEqual([b.readUInt32BE(16), b.readUInt32BE(20)], [1200, 630]);
  assert.ok(b.length < 1024 * 1024, `${b.length} bytes`);
});

test("Claude's artifact page uses the same picture as its thumbnail", () => {
  const at = html.indexOf('<link rel="artifact-thumbnail" href="og.png">');
  assert.ok(at > 0 && at < 8000, 'named in the first 8 KB of the page');
});

test('GitHub Pages serves the files as they are', () => {
  assert.ok(fs.existsSync(path.join(ROOT, '.nojekyll')));
});

const png = f => { const b = fs.readFileSync(path.join(ROOT, f)); assert.equal(b.subarray(1, 4).toString('latin1'), 'PNG', f); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
const link = rel => { const m = head.match(new RegExp(`<link rel="${rel}"[^>]*href="([^"]*)"`)); return m && m[1]; };

test('search engines get a canonical address and structured data for the game', () => {
  assert.equal(link('canonical'), SITE);
  const ld = head.match(/<script type="application\/ld\+json">(.*?)<\/script>/s);
  assert.ok(ld, 'JSON-LD is there');
  const j = JSON.parse(ld[1]);
  assert.equal(j['@type'], 'VideoGame');
  assert.equal(j.url, SITE);
  assert.equal(j.image, SITE + 'og.png');
  assert.equal(j.description, meta('name', 'description'));
  assert.equal(meta('name', 'twitter:image:alt'), meta('property', 'og:image:alt'));
});

test('the tab icon, home-screen icon and app manifest are there and the right sizes', () => {
  assert.equal(link('icon'), 'favicon.ico');
  const ico = fs.readFileSync(path.join(ROOT, 'favicon.ico'));
  assert.deepEqual([ico.readUInt16LE(0), ico.readUInt16LE(2)], [0, 1], 'an icon file');
  const sizes = Array.from({ length: ico.readUInt16LE(4) }, (_, i) => ico.readUInt8(6 + 16 * i));
  assert.deepEqual(sizes.sort((a, b) => a - b), [16, 32, 48]);
  assert.deepEqual(png('icons/favicon-32.png'), [32, 32]);
  assert.equal(link('apple-touch-icon'), 'icons/apple-touch-icon.png');
  assert.deepEqual(png('icons/apple-touch-icon.png'), [180, 180]);
  assert.equal(link('manifest'), 'manifest.webmanifest');
  const m = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.webmanifest'), 'utf8'));
  assert.equal(m.name, 'Fruit Smiles');
  assert.equal(m.start_url, './');
  for (const i of m.icons) { const [w, h] = png(i.src); assert.equal(`${w}x${h}`, i.sizes, i.src); }
  assert.ok(m.icons.some(i => i.purpose === 'maskable'), 'a maskable icon for Android');
});

test('the Fredoka font ships with the game, so every player and test measures the same letters', () => {
  const css = fs.readFileSync(path.join(ROOT, 'css', 'game.css'), 'utf8');
  assert.ok(/<link rel="stylesheet" href="css\/game\.css(\?v=[0-9a-f]+)?">/.test(html), 'the page uses css/game.css (stamped: see tools/stamp.cjs)');
  assert.ok(!/fonts\.(googleapis|gstatic)\.com/.test(html + css), 'no font from Google');
  for (const f of ['fredoka-latin.woff2', 'fredoka-latin-ext.woff2']) {
    const b = fs.readFileSync(path.join(ROOT, 'fonts', f));
    assert.equal(b.subarray(0, 4).toString('latin1'), 'wOF2', f);
    assert.ok(new RegExp(`url\\((["'])\\.\\./fonts/${f}\\1\\)`).test(css), `${f} is in an @font-face (relative to css/)`);
  }
  // the preloaded file is the one the stylesheet asks for, or the browser fetches it twice
  assert.ok(html.includes('<link rel="preload" href="fonts/fredoka-latin.woff2" as="font" type="font/woff2" crossorigin>'));
  assert.ok(fs.existsSync(path.join(ROOT, 'fonts', 'OFL.txt')), "the font's licence travels with it");
});

test('index.html is stamped with the code as it is (npm run stamp), so an update never mixes old and new files', () => {
  const { stamp } = require('../tools/stamp.cjs');
  assert.ok(stamp(html) === html, 'the stamps in index.html are out of date: run npm run stamp');
  const map = JSON.parse(head.match(/<script type="importmap">(.*?)<\/script>/)[1]).imports;
  assert.ok(Object.keys(map).includes('./src/main.js') && Object.keys(map).length > 40, 'the import map lists the modules');
  assert.ok(head.indexOf('type="importmap"') < head.indexOf('rel="modulepreload"'), 'the import map comes before any module');
});

test('the browser suites move the clock by hand: none waits for real time to pass', () => {
  // a real wait gives a busy machine less play than a quick one, so what a test sees depends on where it runs. Use
  // g.play, g.until and g.eventually (tests/helpers.cjs)
  const banned = /waitForTimeout|waitForFunction|waitForSelector|Date\.now|setTimeout|requestAnimationFrame/;
  for (const f of fs.readdirSync(__dirname).filter(f => /\.test\.cjs$|^game-helpers\.cjs$/.test(f) && f !== 'meta.test.cjs'))
    fs.readFileSync(path.join(__dirname, f), 'utf8').split('\n').forEach((line, i) =>
      assert.ok(!banned.test(line), `tests/${f}:${i + 1} waits for real time: ${line.trim()}`));
});
