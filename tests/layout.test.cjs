// Layout and the HUD on different screens.  Run: npm run test:only -- layout
const { test, describe, after } = require('node:test');
const assert = require('node:assert/strict');
const { openGame, closeBrowser } = require('./helpers.cjs');

after(closeBrowser);

describe('layout', () => {
  test('on its side everything sits on one grid: two panels round the full-height jar, edges and rows lined up', async () => {
    for (const viewport of [{ width: 844, height: 390 }, { width: 667, height: 375 }, { width: 932, height: 430 }]) {
      const g = await openGame({ viewport });
      await g.page.evaluate(() => { const f = window.__fs; f.give('pop'); f.give('grow'); f.give('undo'); });
      await g.play(300);
      const r = await g.page.evaluate(() => {
        const b = e => { const q = (typeof e === 'string' ? document.querySelector(e) : e).getBoundingClientRect(); return { l: q.left, t: q.top, r: q.right, b: q.bottom, h: q.height }; };
        const f = window.__fs;
        return { menu: b('#pauseB'), score: b('#tScore'), cam: b('#clipB'), next: b('#tNext'), lad: b('#legend .lt'), gift: b('#mBadge'), bar: b('#meter .mt'),
          rows: [...document.querySelectorAll('#tray .pw:not([hidden]), #tray .slot')].map(b), L: b('#sideL'), R: b('#sideR'),
          jarL: f.toScreen(-14.5, 0).x, jarR: f.toScreen(f.JW + 14.5, 0).x, jarTop: f.toScreen(0, -130).y, floor: f.toScreen(0, f.JH).y, W: innerWidth, H: innerHeight };
      });
      const at = JSON.stringify(viewport);
      assert.equal(r.rows.length, 5, 'five power-up rows ' + at);
      // columns: the left panel's pieces share both edges; the score and power-ups share both edges; so do the camera and the gift
      for (const k of ['next', 'lad']) { near(r[k].l, r.menu.l, k + ' left ' + at); near(r[k].r, r.menu.r, k + ' right ' + at); }
      for (const x of r.rows) { near(x.l, r.score.l, 'power-up left ' + at); near(x.r, r.score.r, 'power-up right ' + at); }
      near(r.gift.l, r.cam.l, 'gift left ' + at); near(r.gift.r, r.cam.r, 'gift right ' + at);
      near((r.bar.l + r.bar.r) / 2, (r.cam.l + r.cam.r) / 2, 'progress bar centred under the gift ' + at);
      // rows: one top line, then the first power-up row shared by Next and the gift, then one bottom line
      for (const k of ['score', 'cam']) near(r[k].t, r.menu.t, k + ' top ' + at);
      for (const k of ['next', 'gift']) { near(r[k].t, r.rows[0].t, k + ' top ' + at); near(r[k].b, r.rows[0].b, k + ' bottom ' + at); }
      for (const k of ['lad', 'bar']) near(r[k].b, r.rows[4].b, k + ' bottom ' + at);
      for (let i = 1; i < 5; i++) { near(r.rows[i].h, r.rows[0].h, 'equal rows ' + at); near(r.rows[i].t - r.rows[i - 1].b, 8, 'gutter ' + at); }
      assert.ok(r.rows[0].h >= 44, 'a power-up is still a thumb target ' + at);
      // the jar between the panels, nothing overlapping it, and the panels the same height
      assert.ok(r.L.r < r.jarL && r.jarR < r.R.l, 'the jar sits between the panels ' + at);
      near(r.L.t, r.R.t, 'panel tops ' + at); near(r.L.b, r.R.b, 'panel bottoms ' + at);
      assert.ok(r.jarTop >= 0 && r.floor <= r.H && r.floor - r.jarTop > r.H * 0.75, 'the jar and its aiming space take most of the height ' + at);
      assert.deepEqual(g.errors, []);
      await g.close();
    }
  });

  test('turning the phone mid-game keeps the jar on screen and big, even when the new size arrives late', async () => {
    const g = await openGame();
    const jar = () => g.page.evaluate(() => { const f = window.__fs, a = f.toScreen(0, 0), b = f.toScreen(f.JW, f.JH); return { l: a.x, t: a.y, r: b.x, b: b.y, W: innerWidth, H: innerHeight, cw: document.getElementById('c').width }; });
    const onScreen = j => j.l >= 0 && j.r <= j.W && j.t >= 0 && j.b <= j.H && j.r - j.l > 100;
    // what an iPhone does on a turn: resize fires while innerHeight still says the old (portrait) height,
    // and the real height comes through a moment later with no second resize event
    await g.page.evaluate(() => { window.__ih = Object.getOwnPropertyDescriptor(window, 'innerHeight'); Object.defineProperty(window, 'innerHeight', { configurable: true, get: () => 664 }); });
    await g.page.setViewportSize({ width: 844, height: 390 });
    await g.play(50);
    await g.page.evaluate(() => Object.defineProperty(window, 'innerHeight', window.__ih));
    await g.play(300);
    let j = await jar();
    assert.equal(j.H, 390);
    assert.ok(onScreen(j), 'the jar is on screen on its side: ' + JSON.stringify(j));
    assert.ok(j.b - j.t > 260, 'and takes most of the height, with the bars beside it: ' + JSON.stringify(j));
    assert.equal(j.cw, Math.round(844 * Math.min(2, await g.page.evaluate(() => devicePixelRatio))), 'and the canvas fills the new width');
    await g.page.setViewportSize({ width: 390, height: 664 });
    await g.play(300);
    j = await jar();
    assert.ok(onScreen(j), 'and again when turned back: ' + JSON.stringify(j));
    assert.deepEqual(g.errors, []);
    await g.close();
  });

  test('turning the phone on the start card draws its row of fruit again, to the new width', async () => {
    const g = await openGame({ start: false });
    const row = () => g.page.evaluate(() => { const c = document.getElementById('lad1'); return { drawn: c.width, shown: Math.floor(c.clientWidth * devicePixelRatio) }; });
    await g.play(100);
    const upright = await row();
    assert.equal(upright.drawn, upright.shown);
    await g.page.setViewportSize({ width: 844, height: 390 });
    await g.play(100);
    const turned = await row();
    assert.ok(turned.shown > upright.shown, 'the card is wider now');
    assert.equal(turned.drawn, turned.shown);
    await g.close();
  });

  // the edges of things, in screen pixels
  const grid = g => g.page.evaluate(() => {
    const box = e => { const r = (typeof e === 'string' ? document.querySelector(e) : e).getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width, h: r.height }; };
    const f = window.__fs, RIM = 14.5, slots = [...document.querySelectorAll('#tray .pw:not([hidden]), #tray .slot')].map(box);
    return { menu: box('#pauseB'), next: box('#tNext'), nextFruit: box('#nextC'), ladder: box('#legend .lt'), cam: box('#clipB'), score: box('#tScore'), track: box('#meter'),
      slots, jarL: f.toScreen(-RIM, 0).x, jarR: f.toScreen(f.JW + RIM, 0).x, fill: f.toScreen(0, 0).y, aim: f.toScreen(0, -130).y, W: innerWidth, sw: document.documentElement.scrollWidth };
  });
  const near = (a, b, at) => assert.ok(Math.abs(a - b) < 1.5, `${a} vs ${b}: ${at}`);
  const SIZES = [{}, { viewport: { width: 360, height: 640 } }, { viewport: { width: 390, height: 844 } }, { device: 'Desktop Chrome', viewport: { width: 1440, height: 900 }, start: false }];

  test('column 1 holds the menu, Next, the fruit ladder and the first power-up, all one width', async () => {
    for (const o of SIZES) {
      const g = await openGame(o);
      if (o.start === false) await g.page.click('#play');
      await g.page.evaluate(() => window.__fs.give('pop'));
      const r = await grid(g), at = JSON.stringify(o);
      for (const k of ['next', 'ladder']) { near(r[k].l, r.menu.l, k + ' ' + at); near(r[k].w, r.menu.w, k + ' ' + at); }
      near(r.slots[0].l, r.menu.l, 'first slot ' + at); near(r.slots[0].w, r.menu.w, 'first slot ' + at);
      near(r.ladder.t - r.next.b, 8, 'Next, then the ladder: ' + at);
      near(r.ladder.t, r.fill, 'the ladder starts level with the jar\'s fill line: ' + at);
      await g.close();
    }
  });

  test('every box is as tall as a power-up: the top row, Next and the tray', async () => {
    for (const o of SIZES) {
      const g = await openGame(o);
      if (o.start === false) await g.page.click('#play');
      await g.page.evaluate(() => window.__fs.give('pop'));
      const r = await grid(g), at = JSON.stringify(o), pw = r.slots[0];
      assert.ok(pw.h >= 48, 'a power-up is a comfortable thumb target: ' + at);
      for (const k of ['menu', 'score', 'cam', 'next']) near(r[k].h, pw.h, k + ' ' + at);
      for (const sl of r.slots) near(sl.h, pw.h, 'slot ' + at);
      assert.ok(r.nextFruit.t >= r.next.t && r.nextFruit.b <= r.next.b && r.nextFruit.w >= 30, 'the next fruit fits its box, under its label: ' + at);
      // on a phone on its side the top bar is beside the jar, to the right of Next, rather than above it
      assert.ok(r.next.t - r.menu.b >= 7.5 || r.menu.l - r.next.r >= 7.5, 'Next stays clear of the top bar: ' + at);
      near(r.ladder.t - r.next.b, 8, 'Next sits just above the ladder: ' + at);
      near(r.ladder.t, r.fill, 'which starts level with the fill line: ' + at);
      await g.close();
    }
  });

  test('the jar fills columns 2-5: the score box and camera above it and the tray below line up with its edges', async () => {
    for (const o of SIZES) {
      const g = await openGame(o);
      if (o.start === false) await g.page.click('#play');
      const r = await grid(g), at = JSON.stringify(o);
      assert.equal(r.slots.length, 5, at);
      near(r.score.l, r.jarL, 'score left ' + at); near(r.score.r, r.slots[3].r, 'score over columns 2-4 ' + at);
      near(r.cam.l, r.slots[4].l, 'camera over column 5 ' + at); near(r.cam.r, r.jarR, 'camera right ' + at);
      near(r.cam.t, r.menu.t, 'camera in the top row ' + at); near(r.cam.b, r.menu.b, 'camera as tall as the menu ' + at);
      near(r.slots[1].l, r.jarL, 'slot 2 ' + at); near(r.slots[4].r, r.jarR, 'slot 5 ' + at);
      near(r.track.l, r.menu.l, 'track left ' + at); near(r.track.r, r.jarR, 'track right ' + at);
      for (let i = 1; i < 5; i++) near(r.slots[i].l - r.slots[i - 1].r, 8, 'gutter ' + at);
      // the play area takes all the height it can: its aiming space, or Next above the fill line, reaches the gutter under the
      // top bar. A tall phone has height to spare: it goes to the sky above, keeping the play area by your thumb
      assert.ok(r.next.t - r.menu.b >= 7.5 && r.aim - r.menu.b >= 7.5, 'nothing under the top bar ' + at);
      if (!(o.viewport && o.viewport.height === 844)) near(Math.min(r.next.t, r.aim) - r.menu.b, 8, 'gutter under the top bar ' + at);
      assert.ok(r.sw <= r.W, 'nothing spills sideways: ' + at);
      await g.close();
    }
  });

  test('on a wide screen the whole grid is centred round the jar', async () => {
    const g = await openGame({ device: 'Desktop Chrome', viewport: { width: 1440, height: 900 }, start: false });
    await g.page.click('#play');
    const r = await grid(g);
    near((r.menu.l + r.jarR) / 2, r.W / 2, 'centred');
    assert.ok(r.jarR - r.jarL > 400, `the jar is big: ${r.jarR - r.jarL}`);
    await g.close();
  });

  test('the tray shows only what you hold, with empty slots until five are filled', async () => {
    const g = await openGame();
    const count = () => g.page.evaluate(() => ({ held: [...document.querySelectorAll('#tray .pw')].filter(b => !b.hidden).map(b => b.id), slots: document.querySelectorAll('#tray .slot').length }));
    assert.deepEqual(await count(), { held: [], slots: 5 });
    await g.page.evaluate(() => { window.__fs.give('magnet'); window.__fs.give('undo'); });
    assert.deepEqual(await count(), { held: ['pUndo', 'p_magnet'], slots: 3 }, 'Undo first, then the others in their usual order');
    await g.page.evaluate(() => { for (const k of ['pop', 'grow', 'swap', 'shake', 'wild']) window.__fs.give(k); });
    const r = await count();
    assert.equal(r.held.length, 7); assert.equal(r.slots, 0);
    assert.ok(await g.page.evaluate(() => { const t = document.getElementById('tray'); return t.scrollWidth > t.clientWidth && t.classList.contains('more'); }), 'more than five: it scrolls, and the edge fades to say so');
    await g.page.evaluate(() => { const f = window.__fs; f.give('magnet', -1); });
    assert.equal((await count()).held.includes('p_magnet'), false, 'used up: it leaves the tray');
    await g.close();
  });

  test('the Blender arrives in the first slot, and the tray scrolls back to show it', async () => {
    const g = await openGame();
    await g.page.evaluate(() => { for (const k of ['undo', 'pop', 'grow', 'swap', 'magnet', 'shake', 'wild']) window.__fs.give(k); const t = document.getElementById('tray'); t.scrollLeft = t.scrollWidth; });
    await g.play(200);
    await g.page.evaluate(() => window.__fs.give('blend'));
    await g.until(() => document.getElementById('tray').scrollLeft < 1, null, 2000);
    const r = await grid(g), first = await g.page.evaluate(() => [...document.querySelectorAll('#tray .pw')].find(b => !b.hidden).id);
    assert.equal(first, 'blendB');
    const b = await g.page.evaluate(() => document.getElementById('blendB').getBoundingClientRect().left);
    near(b, r.menu.l, 'under the fruit column');
    await g.close();
  });

  test('power-up icons and labels line up', async () => {
    const g = await openGame();
    await g.page.evaluate(() => { for (const k of ['blend', 'undo', 'pop', 'grow', 'swap']) window.__fs.give(k); });
    const m = await g.page.evaluate(() => [...document.querySelectorAll('.pw')].filter(b => !b.hidden).map(b => ({
      id: b.id, btn: b.getBoundingClientRect().top, icon: b.querySelector('svg').getBoundingClientRect().top, label: b.querySelector('span').getBoundingClientRect().top })));
    assert.equal(m.length, 5);
    for (const k of ['btn', 'icon', 'label']) {
      const v = m.map(x => x[k]);
      assert.ok(Math.max(...v) - Math.min(...v) < 0.6, `${k} tops differ: ${JSON.stringify(m)}`);
    }
    await g.close();
  });

  test('everything fits a small 360px phone, and a phone on its side', async () => {
    for (const vp of [{ width: 360, height: 640 }, { width: 844, height: 390 }]) {
      const g = await openGame({ viewport: vp });
      const r = await g.page.evaluate(() => { const b = s => document.querySelector(s).getBoundingClientRect();
        const f = window.__fs;
        return { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, top: b('#top').top, tray: b('#tray').bottom, leg: b('#legend').top, topB: b('#top').bottom, topL: b('#top').left,
          legR: b('#legend').right, jarTop: f.toScreen(0, -24).y, jarR: f.toScreen(f.JW + 14.5, 0).x, jarH: f.toScreen(0, f.JH).y - f.toScreen(0, 0).y }; });
      const at = JSON.stringify({ vp, r });
      assert.ok(r.sw <= vp.width && r.sh <= vp.height, at);
      assert.ok(r.tray <= vp.height && r.top >= 0, at);
      const beside = r.legR <= r.topL && r.jarR <= r.topL; // on its side, the top bar sits to the right of the jar
      assert.ok(beside || (r.leg >= r.topB && r.jarTop >= r.topB), 'nothing slides under the top bar: ' + at);
      if (vp.width > vp.height) assert.ok(beside && r.jarH > 260, 'on its side the jar takes the height, with the bars beside it: ' + at);
      await g.close();
    }
  });
});

describe('HUD', () => {
  test('the top row is the menu, one box for Score and Best, then the camera, all the same height', async () => {
    const g = await openGame();
    const r = await g.page.evaluate(() => ['pauseB', 'tScore', 'clipB'].map(id => { const b = document.getElementById(id).getBoundingClientRect(); return { top: b.top, h: b.height, l: b.left }; }));
    for (const x of r.slice(1)) assert.ok(Math.abs(x.top - r[0].top) < 0.5 && Math.abs(x.h - r[0].h) < 0.5, JSON.stringify(r));
    assert.ok(r[0].l < r[1].l && r[1].l < r[2].l, 'in that order, left to right');
    assert.equal(await g.page.evaluate(() => document.getElementById('tBest').parentElement.id), 'tScore', 'Best lives inside the score box');
    await g.close();
  });

  test('the score is the big number, Best is smaller beside it, and six or more digits fit', async () => {
    for (const vp of [undefined, { width: 360, height: 640 }]) {
      const g = await openGame(vp ? { viewport: vp } : {});
      await g.page.evaluate(() => localStorage.setItem('fs_best', '120480'));
      await g.reload();
      for (const v of [0, 98765, 104250, 1234567]) {
        await g.page.evaluate(v => window.__fs.setScore(v), v);
        const r = await g.page.evaluate(() => { const sz = id => parseFloat(getComputedStyle(document.getElementById(id)).fontSize), box = document.getElementById('tScore');
          return { score: sz('score'), best: sz('best'), fits: box.scrollWidth <= box.clientWidth && document.querySelector('#tScore .cur').scrollWidth <= document.querySelector('#tScore .cur').clientWidth + 0.5 }; });
        assert.ok(r.score > r.best, `score bigger than best at ${v}: ${JSON.stringify(r)}`);
        assert.ok(r.fits, `fits at ${v} on ${JSON.stringify(vp)}`);
      }
      await g.close();
    }
  });

  test('the score box splits 65 / 35 and holds it as the numbers and stars change; nothing ever spills out', async () => {
    const states = [ // the saved record, then this game's score and stars
      [{ score: 20000, stars: 0 }, 0, 0], [{ score: 45210, stars: 2 }, 12040, 1],
      [{ score: 123456, stars: 3 }, 98765, 3], [{ score: 20000, stars: 1 }, 30500, 2], [{ score: 1234567, stars: 3 }, 1234560, 3]];
    for (const [viewport, phone] of [[{ width: 430, height: 932 }, true], [{ width: 390, height: 844 }, true], [{ width: 360, height: 640 }, true], [{ width: 320, height: 568 }, false], [{ width: 844, height: 390 }, false]]) {
      const g = await openGame({ viewport });
      for (const [rec, sc, st] of states) {
        if (viewport.width === 844 && sc >= 1e6) continue; // a sideways phone's box is too narrow for two numbers in the millions at once
        await g.page.evaluate(r => localStorage.setItem('fs_record', JSON.stringify(r)), rec);
        await g.reload({ fresh: true }); await g.page.tap('#play');
        await g.page.evaluate(([sc, st]) => { window.__fs.setStars(st); window.__fs.setScore(sc); }, [sc, st]);
        await g.play(600); // stars popped in
        const r = await g.page.evaluate(() => { const box = document.getElementById('tScore'), b = box.getBoundingClientRect(), d = document.getElementById('tBest').getBoundingClientRect();
          const shown = [...box.querySelectorAll('small, b, .stars svg, i')].filter(e => getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().width > 0);
          const fs = id => parseFloat(getComputedStyle(document.getElementById(id)).fontSize);
          return { split: (d.left - b.left) / b.width * 100, spill: [box, ...box.querySelectorAll('*')].filter(e => e.scrollWidth > e.clientWidth + 0.5).map(e => e.id || e.className || e.tagName),
            outside: shown.filter(e => { const r = e.getBoundingClientRect(); return r.left < b.left || r.right > b.right || r.top < b.top || r.bottom > b.bottom; }).map(e => e.id || e.tagName),
            crossing: shown.filter(e => { const r = e.getBoundingClientRect(); return r.left < d.left - 0.5 && r.right > d.left + 0.5; }).map(e => e.id || e.tagName),
            score: fs('score'), best: fs('best'), label: fs('bestL') }; });
        const at = JSON.stringify({ viewport, rec, sc, st, r });
        assert.deepEqual([r.spill, r.outside, r.crossing], [[], [], []], 'everything fits inside its side: ' + at);
        if (phone && rec.score < 1e6) assert.ok(Math.abs(r.split - 65) < 1, 'the divider sits at 65%: ' + at);
        else assert.ok(r.split > 55 && r.split < 66, 'a best in the millions, or the narrowest boxes: Best may take a little more room: ' + at);
        assert.ok(r.score > r.best && r.best >= 12 && r.label >= 11, 'the score stays the big number, and Best stays readable: ' + at);
      }
      await g.close();
    }
  });

  test('past your best, the Best side shows a crown instead of a second copy of the number', async () => {
    const g = await openGame();
    await g.page.evaluate(() => localStorage.setItem('fs_best', '120480'));
    await g.reload({ fresh: true });
    await g.page.tap('#play');
    const side = () => g.page.evaluate(() => ({ label: document.getElementById('bestL').textContent, crown: getComputedStyle(document.querySelector('#tBest i')).display !== 'none', number: getComputedStyle(document.getElementById('best')).display !== 'none', best: document.getElementById('best').textContent }));
    await g.page.evaluate(() => window.__fs.setScore(104250));
    assert.deepEqual(await side(), { label: 'Best', crown: false, number: true, best: '120,480' });
    await g.page.evaluate(() => window.__fs.setScore(125900));
    assert.deepEqual(await side(), { label: 'New best!', crown: true, number: false, best: '125,900' }, 'the best is still saved as the score climbs');
    await g.page.tap('#pauseB'); await g.page.tap('#oRestart'); await g.page.tap('#oRestartYes');
    assert.deepEqual(await side(), { label: 'Best', crown: false, number: true, best: '125,900' }, 'a new game starts with the new best to beat');
    await g.close();
  });
});
