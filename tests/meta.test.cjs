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
