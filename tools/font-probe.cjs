// Diagnostic: which font the game's text uses here, and how wide the score box's text measures.
const { openGame, closeBrowser } = require('../tests/helpers.cjs');
(async () => {
  const g = await openGame({ viewport: { width: 320, height: 568 } });
  for (const wait of [0, 600, 3000]) {
    await g.page.waitForTimeout(wait);
    console.log(`after +${wait}ms`, JSON.stringify(await g.page.evaluate(() => {
      const c = document.createElement('canvas').getContext('2d'), w = f => { c.font = f; return +c.measureText('1,234,560').width.toFixed(2); };
      return { status: document.fonts.status, loaded: [...document.fonts].filter(f => f.status === 'loaded').map(f => f.family + f.weight),
        states: [...document.fonts].map(f => f.weight + ':' + f.status).join(' '), fredoka: w('700 18px Fredoka'), fallback: w('700 18px system-ui'), sans: w('700 18px sans-serif') };
    })));
  }
  await g.close(); await closeBrowser();
})();
