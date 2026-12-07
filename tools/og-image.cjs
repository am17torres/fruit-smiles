// Makes og.png, the 1200x630 picture shown when someone shares a link to the game, from the game itself in its
// default (Cartoon) style: its sky, hills and picnic cloth, a jar of happy fruit on the right, and on the left the
// start card, with a tagline and a "free, in your browser" line in place of its rules and Play button.
// Run: npm run og   (writes og.png beside index.html)
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const serve = require('./serve.cjs');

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
#start .card .go{height:66px!important;font-size:26px!important;margin-top:18px!important}
#start .card .tiles{display:none!important}
#start .card .tag{font-size:27px!important;font-weight:600;color:var(--ink)!important;margin:12px 0 4px!important}
`;

// a pleasant pile, biggest at the bottom: [fruit, x, y] in the jar's own units (380 wide, 560 tall)
const PILE = [
  ['Watermelon', 105, 470], ['Pineapple', 285, 470], ['Coconut', 300, 330], ['Dragon fruit', 120, 320],
  ['Orange', 215, 300], ['Apple', 60, 210], ['Kiwi', 330, 210], ['Plum', 160, 200], ['Lime', 250, 190],
  ['Strawberry', 95, 120], ['Blueberry', 300, 120], ['Strawberry', 210, 100], ['Blueberry', 150, 80],
  // a second layer, so the jar is full up to near its rim
  ['Kiwi', 90, 30], ['Apple', 290, 10], ['Plum', 190, -10], ['Lime', 320, -70],
  ['Strawberry', 140, -60], ['Strawberry', 250, -70], ['Blueberry', 200, -100],
];

(async () => {
  const site = await serve();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 2, colorScheme: 'light', reducedMotion: 'reduce' });
    await page.addInitScript(css => {
      window.__FS_TEST__ = true; localStorage.clear();
      document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = css; document.head.appendChild(s); });
    }, CSS);
    await page.goto(site.url);
    await page.waitForFunction(() => window.__fs && window.__fs.style.loaded && document.fonts.status === 'loaded');
    await page.waitForTimeout(500); // the start card's fruit ladder is drawn at its final size
    await page.click('#play');
    await page.evaluate(pile => {
      const f = window.__fs; f.noMerge = true; f.clear();
      for (const [name, x, y] of pile) f.spawn(f.tier(name), x, y, 0);
    }, PILE);
    await page.waitForTimeout(4500); // let the pile settle
    await page.evaluate(() => {
      const card = document.querySelector('#start .card'), [rules, from] = card.querySelectorAll('p');
      rules.className = 'tag'; rules.textContent = 'The squishy fruit-merging game';
      from.textContent = 'Squish two of a kind into the next one up, from blueberry all the way to pumpkin';
      from.style.cssText = 'font-size:21px;margin:0;line-height:1.35';
      document.getElementById('play').textContent = 'Free to play in your browser';
      document.getElementById('start').hidden = false;
    });
    await page.waitForTimeout(400);
    await page.screenshot({ path: OUT, scale: 'css', type: 'png' });
  } finally {
    await browser.close();
    site.close();
  }
  console.log(`wrote ${path.relative(ROOT, OUT)} (${fs.statSync(OUT).size} bytes)`);
})();
