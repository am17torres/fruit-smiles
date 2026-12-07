// Makes the page's icons from the game's own art: a smiling orange (the Cartoon style) on the game's pool-water sky.
//   favicon.ico                 16, 32 and 48 px, the orange alone on a clear background, for browser tabs
//   icons/favicon-32.png         the same at 32 px, for browsers that prefer a PNG
//   icons/apple-touch-icon.png   180 px, full-bleed sky (iOS rounds the corners itself)
//   icons/icon-192.png, icon-512.png            a rounded sky tile, for the web app manifest
//   icons/icon-maskable-512.png  full-bleed sky with the orange inside the middle 60%, so any mask shape keeps it whole
// Run: npm run icons
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const serve = require('./serve.cjs');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'icons');

// [file, size, background: none | tile (rounded) | bleed, how much of the side the fruit takes]
const ICONS = [
  ['fav-16', 16, 'none', 1.0], ['fav-32', 32, 'none', 1.0], ['fav-48', 48, 'none', 1.0],
  ['favicon-32.png', 32, 'none', 1.0],
  ['apple-touch-icon.png', 180, 'bleed', 0.74],
  ['icon-192.png', 192, 'tile', 0.74], ['icon-512.png', 512, 'tile', 0.74],
  ['icon-maskable-512.png', 512, 'bleed', 0.58],
];

// a .ico holding PNG images (every browser since IE Vista-era reads these)
function ico(pngs) {
  const head = Buffer.alloc(6 + 16 * pngs.length);
  head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(pngs.length, 4);
  let off = head.length;
  pngs.forEach(([size, b], i) => {
    const e = 6 + 16 * i;
    head.writeUInt8(size >= 256 ? 0 : size, e); head.writeUInt8(size >= 256 ? 0 : size, e + 1);
    head.writeUInt16LE(1, e + 4); head.writeUInt16LE(32, e + 6);
    head.writeUInt32LE(b.length, e + 8); head.writeUInt32LE(off, e + 12);
    off += b.length;
  });
  return Buffer.concat([head, ...pngs.map(p => p[1])]);
}

(async () => {
  const site = await serve();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 600, height: 600 }, colorScheme: 'light' });
    await page.addInitScript(() => { window.__FS_TEST__ = true; localStorage.clear(); });
    await page.goto(site.url);
    await page.waitForFunction(() => window.__fs && window.__fs.style.loaded && window.__fs.style.id === 'cartoon');
    fs.mkdirSync(OUT, { recursive: true });
    const ico_parts = [];
    for (const [name, size, bg, k] of ICONS) {
      const url = await page.evaluate(([size, bg, k]) => {
        const f = window.__fs, c = document.createElement('canvas'); c.width = c.height = size;
        const g = c.getContext('2d');
        if (bg !== 'none') {
          const sky = g.createLinearGradient(0, 0, 0, size); sky.addColorStop(0, '#3ec3f0'); sky.addColorStop(1, '#bdf1ff');
          g.fillStyle = sky; g.beginPath();
          if (bg === 'tile') g.roundRect(0, 0, size, size, size * 0.22); else g.rect(0, 0, size, size);
          g.fill();
        }
        // drawn at 4x and scaled down, so small sizes stay crisp and the face stays readable
        const big = document.createElement('canvas'); big.width = big.height = size * 4;
        const bg2 = big.getContext('2d'); bg2.imageSmoothingQuality = 'high';
        f.icon(bg2, f.tier('Orange'), size * 2, size * 2.06, size * 4 * k, size * 4 * k, 'happy');
        g.imageSmoothingQuality = 'high'; g.drawImage(big, 0, 0, size, size);
        return c.toDataURL('image/png');
      }, [size, bg, k]);
      const png = Buffer.from(url.split(',')[1], 'base64');
      if (name.startsWith('fav-')) ico_parts.push([size, png]);
      else fs.writeFileSync(path.join(OUT, name), png);
    }
    fs.writeFileSync(path.join(ROOT, 'favicon.ico'), ico(ico_parts));
  } finally {
    await browser.close();
    site.close();
  }
  for (const f of ['favicon.ico', ...fs.readdirSync(OUT).map(f => 'icons/' + f)])
    console.log(`wrote ${f} (${fs.statSync(path.join(ROOT, f)).size} bytes)`);
})();
