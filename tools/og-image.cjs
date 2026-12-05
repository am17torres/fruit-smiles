// Makes og.png, the 1200x630 picture shown when someone shares a link to the game, from the game itself:
// its sky, hills and picnic cloth, a jar of happy fruit on the right, and the start card on the left.
// Run: npm run og   (writes og.png beside index.html)
const fs = require('fs');
const http = require('http');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'og.png');
const W = 1200, H = 630;

// the look of the picture: no top bar or power-ups, the jar moved right, the start card on the left without its dim backdrop
const CSS = `
#top,#bar{visibility:hidden!important;height:0!important;padding:0!important;min-height:0!important}
#legend,#meter,#blendB,#hint,#pause,#over,#guide,#powers,#clip{display:none!important}
#c{transform:translateX(240px)}
#start{background:none!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important;place-items:center start!important;padding:0 0 0 64px!important}
#start .card{width:480px!important;padding:30px 30px 28px!important;animation:none!important}
#start .card h1{font-size:72px!important}
#start .card p{font-size:21px!important;line-height:1.4!important}
#start .card .ladder{height:84px!important;margin:14px 0 6px!important}
#start .card .go{height:66px!important;font-size:28px!important;margin-top:16px!important}
`;

// a pleasant pile, biggest at the bottom: [fruit, x, y] in the jar's own units (380 wide, 560 tall)
const PILE = [
  ['Watermelon', 105, 470], ['Pineapple', 285, 470], ['Coconut', 300, 330], ['Dragon fruit', 120, 320],
  ['Orange', 215, 300], ['Apple', 60, 210], ['Kiwi', 330, 210], ['Plum', 160, 200], ['Lime', 250, 190],
  ['Strawberry', 95, 120], ['Blueberry', 300, 120], ['Strawberry', 210, 100], ['Blueberry', 150, 80],
];

(async () => {
  const server = http.createServer((req, res) => {
    if (req.url.split('?')[0] !== '/index.html') { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(fs.readFileSync(path.join(ROOT, 'index.html')));
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 2, colorScheme: 'light', reducedMotion: 'reduce' });
    await page.addInitScript(css => {
      window.__FS_TEST__ = true;
      document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = css; document.head.appendChild(s); });
    }, CSS);
    await page.goto(`http://127.0.0.1:${server.address().port}/index.html`);
    await page.waitForFunction(() => window.__fs && document.fonts.status === 'loaded');
    await page.waitForTimeout(500); // the start card's fruit ladder is drawn at its final size
    await page.click('#play');
    await page.evaluate(pile => {
      const f = window.__fs; f.noMerge = true; f.clear();
      for (const [name, x, y] of pile) f.spawn(f.tier(name), x, y, 0);
    }, PILE);
    await page.waitForTimeout(3500); // let the pile settle
    await page.evaluate(() => { document.getElementById('start').hidden = false; });
    await page.waitForTimeout(400);
    await page.screenshot({ path: OUT, scale: 'css', type: 'png' });
  } finally {
    await browser.close();
    server.close();
  }
  console.log(`wrote ${path.relative(ROOT, OUT)} (${fs.statSync(OUT).size} bytes)`);
})();
