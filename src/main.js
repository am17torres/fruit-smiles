import { AudioEngine } from './audio/engine.js';
import { MusicPlayer } from './audio/music.js';
import { Sfx } from './audio/sfx.js';
import { T } from './content/fruits.js';
import { PW } from './content/powerups.js';
import { STYLES } from './content/styles.js';
import { $ } from './core/dom.js';
import { store } from './core/storage.js';
import { Game } from './game/game.js';
import { FruitShapes } from './physics/shapes.js';
import { JW } from './physics/units.js';
import { ArtStyle } from './render/art-style.js';
import { FruitPainter } from './render/fruit-painter.js';
import { JarRenderer } from './render/jar-renderer.js';
import { InstantReplay } from './replay/instant-replay.js';
import { testApi } from './testing/test-api.js';
import { Guide } from './ui/guide.js';
import { Hud, STAR, reduceMotion } from './ui/hud.js';
import { Layout, Viewport } from './ui/layout.js';
import { Pages } from './ui/pages.js';
import { Skins } from './ui/skins.js';
import { StorePage } from './ui/store-page.js';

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
// the menus' pages: the guide and the Store (see ui/pages.js, ui/guide.js, ui/store-page.js)
const pages = new Pages({
  ui,
  onOpen: () => rsAsk(false),
  onClose: id => {
    if (id === 'store') musicSync();
  },
});
const guide = new Guide({ ui, pages, painter });
const storePage = new StorePage({ art, shapes, painter, renderer, sound, skins, sfx, pages, musicSync });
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
  storePage.restyle();
  if (typeof hand.next === 'number') {
    hud.drawNext();
    hud.ladder($('lad1'));
  }
}
// which of the menus' pages is open, and the menu it was opened from (see ui/pages.js)
ui.page = null;
ui.pageFrom = null;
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
    if (e.key === 'Escape') pages.close();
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
    ({ guide: f => guide.openFruit(f), powers: f => guide.openPowers(f), store: f => storePage.open(f) })[
      b.dataset.page
    ](from);
  };
$('gClose').onclick = $('pClose').onclick = $('shopClose').onclick = () => pages.close();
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
    pickStyle: id => storePage.pickStyle(id),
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
storePage.restyle();
game.newGame();
layout.fit();
requestAnimationFrame(frame);
storePage.preload();
(document.fonts ? document.fonts.ready : Promise.resolve()).then(() => {
  layout.fit();
  replay.bg = null;
  hud.ladder($('lad1'));
  hud.drawNext();
});
setTimeout(() => hud.ladder($('lad1')), 300);
