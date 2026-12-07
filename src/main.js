import { AudioEngine } from './audio/engine.js';
import { MusicPlayer } from './audio/music.js';
import { Sfx } from './audio/sfx.js';
import { BLUE, COCO, DRAGON, LIME, MAX, ORANGE, STRAW, T } from './content/fruits.js';
import { PDESC, PNAME, PW } from './content/powerups.js';
import { SKINS, owns } from './content/skins.js';
import { STYLES } from './content/styles.js';
import { $ } from './core/dom.js';
import { store } from './core/storage.js';
import { Game } from './game/game.js';
import { FruitShapes } from './physics/shapes.js';
import { JH, JW } from './physics/units.js';
import { ArtStyle } from './render/art-style.js';
import { FruitPainter } from './render/fruit-painter.js';
import { JarRenderer } from './render/jar-renderer.js';
import { InstantReplay } from './replay/instant-replay.js';
import { testApi } from './testing/test-api.js';
import { Hud, STAR, reduceMotion } from './ui/hud.js';
import { Layout, Viewport } from './ui/layout.js';
import { Skins } from './ui/skins.js';

const input = {};
const ui = {};
const view = new Viewport();
// each fruit's shape in the current style
const shapes = new FruitShapes();
// the game itself: the jar of fruit and the rules of play (see game/game.js)
const game = new Game({ shapes, store });
const { clock, scores, records, hand, rewards, undoHistory } = game;
// the fruit's look, and the skins (jar, scene, song) picked in the Store
const art = new ArtStyle({ shapes, game, artChanged: () => artChanged() });
const skins = new Skins({ store, musicSync: () => musicSync() });
// how a fruit is painted, in the current style (see render/fruit-painter.js)
const painter = new FruitPainter({ art, clock, shapes });
// the sound: the engine everything plays through, the sound effects (they play the game's events themselves), and the
// music
const sound = new AudioEngine({
  muted: store.get('fs_mute', false),
  vol: Math.min(100, Math.max(0, +store.get('fs_vol', 80) || 0)),
  onContext: () => music.lost(),
  onRunning: () => musicSync(),
});
const sfx = new Sfx(sound, game).listen(game.events);
const music = new MusicPlayer(sound);
// what the game tells the screen (see the list of events in game/game.js; the sounds listen for themselves)
game.events
  .on('changed', () => hud.refresh())
  .on('handChanged', () => hud.drawNext())
  .on('seen', () => {
    ui.legDirty = true;
  })
  .on('starWon', (x, y) => hud.flyStar(x, y))
  .on('rewarded', ks => hud.award(ks))
  // the two special power-ups arrive with a flourish at the front of the tray
  .on('unlocked', k => {
    ui.specialAt = clock.time;
    const el = $(k === 'blend' ? 'blendB' : 'partyB');
    el.hidden = false;
    hud.trayFit();
    $('tray').scrollTo({ left: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
    el.classList.remove('new');
    void el.offsetWidth;
    el.classList.add('new');
  })
  .on('mode', m => {
    $('hint').textContent = m === 'grow' ? 'Tap a fruit to grow it' : 'Tap a fruit to pop it';
    $('hint').style.display = m ? 'block' : 'none';
    hud.refresh();
  })
  .on('newGame', () => {
    ui.legDirty = true;
    ui.pending = {};
  })
  .on('undone', () => {
    ui.pending = {};
  })
  .on('revived', () => {
    $('over').hidden = true;
    musicSync();
  })
  .on('gameOver', () => showGameOver())
  .on('powerUsed', k => replay.power(k))
  .on('powerReturned', k => replay.powerBack(k));
const cv = $('c'),
  ctx = cv.getContext('2d');
// the jar, drawn each frame (see render/jar-renderer.js)
const renderer = new JarRenderer({ canvas: cv, ctx, game, painter, shapes, view, input, jarSkin: () => skins.jar() });
// what's shown around the jar (see ui/hud.js)
const hud = new Hud({ ui, game, view, painter, shapes, sfx });
// where everything goes on the screen (see ui/layout.js)
const layout = new Layout({ view, hud, ui, canvas: cv });
const musicOn = () => sound.vol > 0;
skins.applyScene();

// ---------- state ----------
ui.pending = {};
ui.legDirty = true;
$('tray').insertAdjacentHTML(
  'beforeend',
  PW.map(
    ([k, l, ic]) =>
      `<button class="pw" id="p_${k}" data-k="${k}" aria-label="${l}">${ic}<span>${l}</span><b>0</b></button>`,
  ).join(''),
);

// ---------- sound (see audio/) ----------
// iOS only lets sound start inside a finished tap, so every tap, click or key gives it another chance
for (const ev of ['pointerup', 'touchend', 'click', 'keydown'])
  addEventListener(ev, () => sound.wake(), { capture: true, passive: true });
// ---------- music (see audio/music.js) ----------
// It plays during a game, paused too (so the volume slider can be heard as it moves), and in the Store so a song can be
// heard as it's picked; it fades out on game over, while a clip plays and while the page is hidden. The song is the one
// picked in the Store.
function musicSync() {
  const tr = skins.of('music'),
    want = sound.vol > 0 && !document.hidden && (ui.page === 'store' || (game.playing && !game.over && !replay.open));
  music.sync(want, tr.id);
}

layout.watch();

// when a special power-up last arrived in the tray (see the game's `unlocked` event)
ui.specialAt = -9;
ui.flights = 0;

// ---------- undo ----------
// the Undo buttons (in the tray, and on the game-over card) and the Z key
function undo() {
  sound.wake();
  game.undo();
}

// drawn top to bottom: like real scales, each lower one overlaps the ones above it

// ---------- loop ----------
let last = performance.now();
function frame(now) {
  layout.check();
  let dt = Math.min(0.034, (now - last) / 1000);
  last = now;
  if (game.paused) {
    renderer.draw();
    requestAnimationFrame(frame);
    return;
  }
  game.step(dt);
  if (ui.legDirty) hud.drawLegend();
  renderer.draw();
  replay.grab();
  requestAnimationFrame(frame);
}

// ---------- UI ----------
ui.meterBusy = false;
// another copy of the game saved a better record
addEventListener('storage', e => {
  if (e.key !== 'fs_best' && e.key !== 'fs_record') return;
  if (records.reload()) hud.refresh();
});
ui.gIcons = null;
function artChanged() {
  ui.gIcons = null;
  ui.legDirty = true;
  storeArt();
  if (typeof hand.next === 'number') {
    hud.drawNext();
    hud.ladder($('lad1'));
  }
}
function guideIcon(t) {
  const c = document.createElement('canvas');
  c.width = c.height = 96;
  const g = c.getContext('2d');
  painter.icon(g, t, 48, 48, 86, 86);
  return c.toDataURL();
}
// a list that scrolls fades out at the bottom while there is more below
function listFade(gl) {
  gl.scrollTop = 0;
  gl.onscroll = () => gl.classList.toggle('more', gl.scrollTop + gl.clientHeight < gl.scrollHeight - 4);
  gl.onscroll();
}
function openGuide(from) {
  if (!ui.gIcons) {
    ui.gIcons = T.map((f, i) => guideIcon(i));
    $('gList').innerHTML =
      `<div class="gr"><span class="st">Smallest</span><img class="res" src="${ui.gIcons[0]}" alt=""><span>${T[0][0]}</span></div>` +
      T.map(
        (f, i) =>
          `<div class="gr"><img src="${ui.gIcons[i]}" alt=""><i>+</i><img src="${ui.gIcons[i]}" alt=""><i>=</i>` +
          (i < MAX
            ? `<img class="res" src="${ui.gIcons[i + 1]}" alt=""><span>${T[i + 1][0]}</span>`
            : `<span class="mega">Mega splash! <span class="stars">${STAR}</span></span>`) +
          `</div>`,
      ).join('');
  }
  openPage('guide', from);
  listFade($('gList'));
}
// the store's Fruit section: each style as a card with its blueberry, like the jar and scene cards. Each card's picture
// is drawn once, as soon as that style's sheet is in, so the store never shows them arriving: every style's sheet is
// fetched in the background as the game starts (the one in use first), and the cards are made then too
function stylePreview(id, c) {
  const st = STYLES[id],
    g = c.getContext('2d');
  g.clearRect(0, 0, c.width, c.height);
  const was = [art.style, shapes.list, art.sheet];
  art.style = st;
  shapes.use(st);
  art.sheet = st.ready || null;
  try {
    painter.icon(g, BLUE, 80, 82, 116, 116, 'happy');
  } finally {
    [art.style, shapes.list, art.sheet] = was;
  }
}
function styleRows() {
  const L = $('fList');
  if (L.children.length) return L;
  for (const id of shownStyles()) {
    const b = document.createElement('button'),
      c = document.createElement('canvas');
    b.className = 'sk sty';
    b.setAttribute('role', 'radio');
    b.dataset.id = id;
    c.className = 'pv';
    c.width = c.height = 160;
    b.append(
      c,
      Object.assign(document.createElement('span'), {
        textContent: STYLES[id].name,
      }),
      document.createElement('em'),
    );
    b.onclick = () => pickStyle(id);
    L.append(b);
    // drawn when its sheet is in (or, if it can't be had, as the drawn-in-code fruit)
    if (!STYLES[id].img) stylePreview(id, c);
    else art.load(STYLES[id]).then(() => stylePreview(id, c));
  }
  return L;
}
function styleList() {
  const cur = art.id;
  for (const b of styleRows().children) {
    const on = b.dataset.id === cur;
    b.setAttribute('aria-checked', on);
    b.querySelector('em').textContent = on ? 'Using' : 'Free';
  }
}
function pickStyle(id) {
  if (!owns('fruit', id)) return;
  const was = art.id;
  store.set('fs_style', id);
  art.use(id);
  art.refit();
  styleList();
  storeArt();
  if (id !== was) {
    sfx.picked();
  }
}
function preloadStyles() {
  const cur = art.style.img ? art.load(art.style) : Promise.resolve();
  cur
    .then(() => {
      for (const id of shownStyles()) if (STYLES[id].img) art.load(STYLES[id]);
    })
    .then(styleRows);
}
// the store offers fruit styles only when there is more than one to choose from
const shownStyles = () => Object.keys(STYLES).filter(k => !STYLES[k].hidden);
function openPowers(from) {
  const ic = sel => {
      const v = document.querySelector(sel);
      return v ? v.outerHTML : '';
    },
    row = (cls, icon, name, what) =>
      `<div class="pr"><span class="${cls}">${icon}</span><span><b>${name}</b>${what}</span></div>`;
  $('pList').innerHTML =
    [['undo', '#pUndo svg'], ...PW.map(([k]) => [k, '#p_' + k + ' svg'])]
      .map(([k, sel]) => row('pi', ic(sel), PNAME[k], PDESC[k]))
      .join('') +
    (store.get('fs_blender', false)
      ? row('pi bl', ic('#blendB svg'), 'Blender', PDESC.blend)
      : row('pi sec', '?', 'Secret', 'There’s one more power-up to find. Keep squishing fruit!')) +
    // once you've found the Blender, a second secret: something better still
    (store.get('fs_party', false)
      ? row('pi pt', ic('#partyB svg'), 'Fruit Party', PDESC.party)
      : store.get('fs_blender', false)
        ? row('pi sec', '?', 'Secret', 'There’s one more, even better than the Blender. Think big!')
        : '');
  openPage('powers', from);
  listFade($('pList'));
}
// the menus' pages (the fruit guide, power-ups and the store) open in place of the menu they were opened from, the start
// card or the pause menu, and go back to it
ui.page = null;
ui.pageFrom = null;
function openPage(id, from) {
  if (ui.page) return;
  ui.page = id;
  ui.pageFrom = from;
  rsAsk(false);
  $(from).hidden = true;
  $(id).hidden = false;
  $(id).querySelector('.go').focus({ preventScroll: true });
}
function closePage() {
  if (!ui.page) return;
  const id = ui.page;
  ui.page = null;
  $(id).hidden = true;
  $(ui.pageFrom).hidden = false;
  const b = $(ui.pageFrom).querySelector(`[data-page=${id}]`);
  if (b) b.focus({ preventScroll: true });
  if (id === 'store') musicSync();
}
// the store: a tile for every look, with a picture of it; tap one to use it. "Using" marks the one in use in each section
function openStore(from) {
  const one = shownStyles().length < 2;
  $('fHead').hidden = $('fList').hidden = one;
  if (!one) styleList();
  if (!$('skList').firstChild) storeList();
  storeMarks();
  openPage('store', from);
  listFade($('shopList'));
  musicSync();
}
function storeList() {
  const L = $('skList');
  const pic = (k, x) =>
    k === 'jar'
      ? '<canvas class="pv" width="160" height="160"></canvas>'
      : k === 'music'
        ? `<img class="pv" src="music/${x.id}.webp" alt="" width="240" height="240">`
        : `<span class="pv" style="background:${scenePic(x)}"></span>`;
  L.innerHTML = [
    ['jar', 'Jars'],
    ['scene', 'Scenes'],
    ['music', 'Music'],
  ]
    .map(
      ([k, t]) =>
        `<h2 class="sh">${t}</h2><div class="sg">` +
        SKINS[k]
          .map(
            x =>
              `<button class="sk" data-kind="${k}" data-id="${x.id}" aria-pressed="false">${pic(k, x)}<span>${x.name}</span>${x.kind ? `<small>${x.kind}</small>` : ''}<em></em></button>`,
          )
          .join('') +
        '</div>',
    )
    .join('');
  for (const b of L.querySelectorAll('.sk')) {
    if (b.dataset.kind === 'jar')
      jarPic(
        b.querySelector('canvas'),
        SKINS.jar.find(x => x.id === b.dataset.id),
      );
    b.onclick = () => {
      sound.wake();
      if (skins.of(b.dataset.kind).id === b.dataset.id) return;
      skins.use(b.dataset.kind, b.dataset.id);
      storeMarks();
      sfx.picked();
    };
  }
}
function storeMarks() {
  for (const b of $('skList').querySelectorAll('.sk')) {
    const k = b.dataset.kind,
      x = SKINS[k].find(x => x.id === b.dataset.id),
      on = skins.of(k).id === x.id;
    b.setAttribute('aria-pressed', on);
    b.querySelector('em').textContent = on ? 'Using' : owns(k, x.id) ? (x.price ? x.price : 'Free') : x.price;
  }
}
// a scene's picture: its sky, sun, two hills and the cloth
function scenePic(x) {
  const v = x.vars || x.show;
  return `radial-gradient(circle at 72% 30%,${v.sun} 0 12%,transparent 13%),linear-gradient(${v.sky1},${v.sky2} 56%,${v.h1} 56% 68%,${v.h2} 68% 80%,${v.cloth} 80%)`;
}
// a jar's picture: the jar in that look, with a few happy fruit in it
function jarPic(c, sk) {
  const g = c.getContext('2d'),
    k = c.height / (JH + 70);
  g.clearRect(0, 0, c.width, c.height);
  g.save();
  g.translate((c.width - JW * k) / 2, 28 * k);
  g.scale(k, k);
  renderer.jar(g, sk, true);
  for (const [t, x, y] of [
    [COCO, 92, JH - 77],
    [DRAGON, 268, JH - 69],
    [ORANGE, 170, JH - 178],
    [LIME, 300, JH - 166],
    [STRAW, 64, JH - 180],
  ]) {
    g.save();
    g.translate(x, y);
    painter.paint(g, t, T[t][1], 'happy', false, 0, 0);
    g.restore();
  }
  g.restore();
}
// the pictures that show the fruit in the style in use: the guide tiles' strawberry and the jars in the store
function storeArt() {
  for (const im of document.querySelectorAll('.pgt .fi')) im.src = guideIcon(STRAW);
  for (const b of $('skList').querySelectorAll('.sk[data-kind=jar]'))
    jarPic(
      b.querySelector('canvas'),
      SKINS.jar.find(x => x.id === b.dataset.id),
    );
}
// Restart asks first, so a stray tap can't throw a game away
function rsAsk(on) {
  $('rsAsk').hidden = !on;
  $('oRestart').hidden = on;
  if (on) $('oRestartNo').focus({ preventScroll: true });
}
function setPause(p) {
  if (ui.page || (p && (!game.playing || game.over || replay.open))) return;
  game.paused = p;
  input.pressing = false;
  $('pause').hidden = !p;
  rsAsk(false);
  if (p) {
    game.setMode('');
    optLabels();
  }
  musicSync();
}
// the switches say what they're set to, in words and by their look (a crossed-out icon when off)
function optLabels() {
  const sw = (id, on, txt) => {
      const b = $(id);
      b.querySelector('span').textContent = txt;
      b.classList.toggle('off', !on);
      b.setAttribute('aria-pressed', on);
    },
    d = document,
    full = !!(d.fullscreenElement || d.webkitFullscreenElement);
  $('oVol').value = sound.vol;
  sw('oSfx', !sound.muted, 'Effects ' + (sound.muted ? 'off' : 'on'));
  const f = $('oFs');
  f.hidden = !fsOK;
  f.setAttribute('aria-label', full ? 'Exit full screen' : 'Full screen');
  f.title = f.getAttribute('aria-label');
  f.setAttribute('aria-pressed', full);
}
// the game is over: the final score, the best, and a moment later the game-over card
function showGameOver() {
  replay.overT = clock.time;
  hud.refresh();
  musicSync();
  $('fScore').textContent = scores.score.toLocaleString();
  $('fBest').textContent = records.score.toLocaleString();
  hud.starRow($('fBestS'), records.stars);
  const fs = $('fStars');
  fs.hidden = !scores.stars;
  fs.innerHTML = [0, 1, 2].map(i => (i < scores.stars ? STAR : STAR.replace('<svg', '<svg class="no"'))).join('');
  fs.setAttribute('aria-label', scores.stars + ' of 3 stars');
  $('fBig').textContent = scores.biggest >= 0 ? T[scores.biggest][0] : '–';
  $('fCombo').textContent = '×' + scores.topCombo;
  const ou = $('oUndo');
  ou.hidden = !(undoHistory.ready && rewards.pw.undo);
  ou.textContent = 'Undo last drop (' + rewards.pw.undo + ' left)';
  setTimeout(() => {
    $('over').hidden = false;
    hud.ladder($('lad2'));
  }, 900);
}
function start() {
  sound.wake();
  game.demo = false;
  game.newGame();
  replay.clear();
  game.playing = true;
  game.paused = false;
  $('start').hidden = true;
  $('over').hidden = true;
  $('pause').hidden = true;
  layout.fit();
  musicSync();
}

input.pressing = false;
input.pressArm = false;
input.cancelAim = false;
cv.addEventListener('pointerdown', e => {
  sound.wake();
  if (!game.playing || game.over || game.paused) return;
  const p = view.toWorld(e);
  if (game.tap(p.x, p.y)) return;
  if (game.blend || game.party) return;
  input.pressing = true;
  input.pressArm = p.y >= 0;
  input.cancelAim = false;
  hand.aimX = p.x;
  cv.setPointerCapture?.(e.pointerId);
});
// drag a press from inside the jar back up above the top line to cancel the drop
cv.addEventListener('pointermove', e => {
  if (!game.playing) return;
  const p = view.toWorld(e);
  if (input.pressing) {
    if (p.y >= 0) input.pressArm = true;
    input.cancelAim = input.pressArm && p.y < 0;
  }
  if (e.pointerType === 'mouse' || input.pressing) hand.aimX = p.x;
});
cv.addEventListener('pointerup', e => {
  if (!input.pressing) return;
  const p = view.toWorld(e);
  input.pressing = false;
  input.cancelAim = false;
  if (input.pressArm && p.y < 0) {
    sfx.cancel();
    return;
  }
  hand.aimX = p.x;
  game.drop();
});
cv.addEventListener('pointercancel', () => {
  input.pressing = false;
  input.cancelAim = false;
});
addEventListener('keydown', e => {
  if (replay.open) {
    if (e.key === 'Escape') replay.closeDialog();
    return;
  }
  if (ui.page) {
    if (e.key === 'Escape') closePage();
    return;
  }
  if (!game.playing || game.over) return;
  if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
    setPause(!game.paused);
    return;
  }
  if (game.paused) return;
  if (e.key === 'ArrowLeft') hand.aimX -= 18;
  else if (e.key === 'ArrowRight') hand.aimX += 18;
  else if (e.key === ' ' || e.key === 'ArrowDown') {
    e.preventDefault();
    game.drop();
  }
  hand.aimX = Math.max(0, Math.min(JW, hand.aimX));
});
addEventListener('keydown', e => {
  if ((e.key === 'z' || e.key === 'Z') && game.playing && !game.paused && !replay.open) {
    e.preventDefault();
    undo();
  }
});

for (const [k] of PW)
  $('p_' + k).onclick = () => {
    sound.wake();
    game.usePower(k);
  };
$('pUndo').onclick = $('oUndo').onclick = undo;
// centre every icon's artwork in its box, so each sits on the same line whatever its shape
for (const sv of document.querySelectorAll('.pw svg')) {
  try {
    const g = sv.getBBox();
    if (g.width)
      sv.setAttribute(
        'viewBox',
        `${(g.x + g.width / 2 - 12).toFixed(2)} ${(g.y + g.height / 2 - 12).toFixed(2)} 24 24`,
      );
  } catch (e) {}
}
$('blendB').onclick = () => {
  sound.wake();
  game.startBlend();
};
$('partyB').onclick = () => {
  sound.wake();
  game.startParty();
};
for (const b of document.querySelectorAll('.pgt'))
  b.onclick = () => {
    sound.wake();
    const from = b.closest('.ov').id;
    ({ guide: openGuide, powers: openPowers, store: openStore })[b.dataset.page](from);
  };
$('gClose').onclick = $('pClose').onclick = $('shopClose').onclick = closePage;
const trayEl = $('tray');
trayEl.addEventListener('scroll', () => hud.trayFit(), { passive: true });
trayEl.addEventListener(
  'wheel',
  e => {
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      trayEl.scrollLeft += e.deltaY;
      e.preventDefault();
    }
  },
  { passive: false },
);
$('play').onclick = start;
$('again').onclick = start;
const fsOK = !!(document.fullscreenEnabled || document.webkitFullscreenEnabled);
$('pauseB').onclick = () => {
  sound.wake();
  setPause(!game.paused);
};
$('resume').onclick = () => setPause(false);
$('oRestart').onclick = () => rsAsk(true);
$('oRestartNo').onclick = () => {
  rsAsk(false);
  $('oRestart').focus({ preventScroll: true });
};
$('oRestartYes').onclick = () => {
  rsAsk(false);
  start();
};
$('oVol').oninput = e => {
  sound.wake();
  sound.setVol(e.target.value);
  musicSync();
};
$('oVol').onchange = e => {
  sound.setVol(e.target.value);
  store.set('fs_vol', sound.vol);
  if (!sound.muted) sfx.tick();
};
$('oSfx').onclick = () => {
  sound.muted = !sound.muted;
  store.set('fs_mute', sound.muted);
  optLabels();
  sound.wake();
};
document.addEventListener('visibilitychange', () => {
  if (document.hidden) setPause(true);
  musicSync();
});
optLabels();
$('oFs').onclick = () => {
  const d = document,
    el = d.documentElement;
  try {
    if (d.fullscreenElement || d.webkitFullscreenElement) {
      (d.exitFullscreen || d.webkitExitFullscreen).call(d);
    } else {
      const p = (el.requestFullscreen || el.webkitRequestFullscreen).call(el, {
        navigationUI: 'hide',
      });
      p && p.catch && p.catch(() => {});
    }
  } catch (e) {}
};
for (const ev of ['fullscreenchange', 'webkitfullscreenchange'])
  document.addEventListener(ev, () => {
    optLabels();
    setTimeout(() => layout.fit(), 60);
  });

// a demo by link: the game's address ending #blender-demo, #mega-demo or #party-demo
const DEMOS = {
    '#blender-demo': ['Play Blender demo', () => game.demos.blender()],
    '#mega-demo': ['Play Mega Splash demo', () => game.demos.mega()],
    '#party-demo': ['Play Fruit Party demo', () => game.demos.party()],
  },
  playTxt = $('play').textContent;
function startDemo(seed = () => game.demos.blender()) {
  start();
  seed();
}
input.titleTaps = 0;
input.titleT = 0;
$('title').addEventListener('click', () => {
  const n = performance.now();
  input.titleTaps = n - input.titleT < 700 ? input.titleTaps + 1 : 1;
  input.titleT = n;
  if (input.titleTaps >= 5) {
    input.titleTaps = 0;
    startDemo();
  }
});
const demoLink = () => DEMOS[location.hash],
  playLabel = () => {
    $('play').textContent = demoLink() ? demoLink()[0] : playTxt;
  };
playLabel();
$('play').onclick = () => {
  const d = demoLink();
  if (d) startDemo(d[1]);
  else start();
};
addEventListener('hashchange', () => {
  playLabel();
  const d = demoLink();
  if (d && game.playing && !game.over && !game.blend && !game.party) d[1]();
});

// ---------- instant replay (see replay/instant-replay.js) ----------
const replay = new InstantReplay({
  game,
  view,
  canvas: cv,
  pause: () => {
    game.paused = true;
    input.pressing = false;
    game.setMode('');
    musicSync();
  },
  resume: () => {
    game.paused = false;
    musicSync();
  },
});
$('clipB').onclick = () => {
  sound.wake();
  replay.openDialog('play');
};
$('oClip').onclick = () => replay.openDialog('over');
$('clipBack').onclick = () => replay.closeDialog();
$('clipGif').onclick = () => replay.save('gif');
$('clipWebp').onclick = () => replay.save('webp');

// the test API, for the tests and the parity probe (see testing/test-api.js)
if (window.__FS_TEST__)
  window.__fs = testApi({
    game,
    sound,
    music,
    renderer,
    replay,
    shapes,
    art,
    ui,
    view,
    input,
    hud: () => hud.refresh(),
    icon: (g, t, cx, cy, w, h, mood) => painter.icon(g, t, cx, cy, w, h, mood),
    pickStyle,
    skinOf: kind => skins.of(kind),
    jarSkin: () => skins.jar(),
    musicOn,
  });
// ?style=classic picks a style for this visit; otherwise the one chosen before, or Cartoon
// a saved choice that is no longer offered (Classic, say) goes back to the default
{
  const saved = store.get('fs_style', '');
  art.use(
    new URLSearchParams(location.search).get('style') || (STYLES[saved] && !STYLES[saved].hidden ? saved : 'cartoon'),
  );
}
storeArt();
game.newGame();
layout.fit();
requestAnimationFrame(frame);
preloadStyles();
(document.fonts ? document.fonts.ready : Promise.resolve()).then(() => {
  layout.fit();
  replay.bg = null;
  hud.ladder($('lad1'));
  hud.drawNext();
});
setTimeout(() => hud.ladder($('lad1')), 300);
