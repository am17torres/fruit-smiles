import { AudioEngine } from './audio/engine.js';
import { MusicPlayer } from './audio/music.js';
import { Sfx } from './audio/sfx.js';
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
import { Hud, reduceMotion } from './ui/hud.js';
import { Layout, Viewport } from './ui/layout.js';
import { Pages } from './ui/pages.js';
import { Session } from './ui/session.js';
import { Skins } from './ui/skins.js';
import { StorePage } from './ui/store-page.js';

const input = {};
const ui = {};
const view = new Viewport();
// each fruit's shape in the current style
const shapes = new FruitShapes();
// the game itself: the jar of fruit and the rules of play (see game/game.js)
const game = new Game({ shapes, store });
const { clock, records, hand } = game;
// the fruit's look, and the skins (jar, scene, song) picked in the Store
const art = new ArtStyle({ shapes, game, artChanged: () => artChanged() });
const skins = new Skins({ store, musicSync: () => session.musicSync() });
// how a fruit is painted, in the current style (see render/fruit-painter.js)
const painter = new FruitPainter({ art, clock, shapes });
// the sound: the engine everything plays through, the sound effects (they play the game's events themselves), and the
// music
const sound = new AudioEngine({
  muted: store.get('fs_mute', false),
  vol: Math.min(100, Math.max(0, +store.get('fs_vol', 80) || 0)),
  onContext: () => music.lost(),
  onRunning: () => session.musicSync(),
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
    session.musicSync();
  })
  .on('gameOver', () => session.showGameOver())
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
  onOpen: () => session.askRestart(false),
  onClose: id => {
    if (id === 'store') session.musicSync();
  },
});
const guide = new Guide({ ui, pages, painter });
const storePage = new StorePage({
  art,
  shapes,
  painter,
  renderer,
  sound,
  skins,
  sfx,
  pages,
  musicSync: () => session.musicSync(),
});
const musicOn = () => sound.vol > 0;
skins.applyScene();

// ---------- state ----------
ui.pending = {};
ui.legDirty = true;
hud.buildTray();

// ---------- sound (see audio/) ----------
// iOS only lets sound start inside a finished tap, so every tap, click or key gives it another chance
for (const ev of ['pointerup', 'touchend', 'click', 'keydown'])
  addEventListener(ev, () => sound.wake(), { capture: true, passive: true });

layout.watch();

// when a special power-up last arrived in the tray (see the game's `unlocked` event)
ui.specialAt = -9;
ui.flights = 0;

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

// ---------- instant replay (see replay/instant-replay.js) ----------
const replay = new InstantReplay({
  game,
  view,
  canvas: cv,
  pause: () => {
    game.paused = true;
    input.pressing = false;
    game.setMode('');
    session.musicSync();
  },
  resume: () => {
    game.paused = false;
    session.musicSync();
  },
});
// the game on the page: start, pause, game over (see ui/session.js)
const session = new Session({ game, sound, music, skins, ui, replay, layout, hud, input });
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
    session.setPause(!game.paused);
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
    session.undo();
  }
});

for (const [k] of PW)
  $('p_' + k).onclick = () => {
    sound.wake();
    game.usePower(k);
  };
$('pUndo').onclick = $('oUndo').onclick = () => session.undo();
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
$('again').onclick = () => session.start();
$('pauseB').onclick = () => {
  sound.wake();
  session.setPause(!game.paused);
};
$('resume').onclick = () => session.setPause(false);
$('oRestart').onclick = () => session.askRestart(true);
$('oRestartNo').onclick = () => {
  session.askRestart(false);
  $('oRestart').focus({ preventScroll: true });
};
$('oRestartYes').onclick = () => {
  session.askRestart(false);
  session.start();
};
$('oVol').oninput = e => {
  sound.wake();
  sound.setVol(e.target.value);
  session.musicSync();
};
$('oVol').onchange = e => {
  sound.setVol(e.target.value);
  store.set('fs_vol', sound.vol);
  if (!sound.muted) sfx.tick();
};
$('oSfx').onclick = () => {
  sound.muted = !sound.muted;
  store.set('fs_mute', sound.muted);
  session.labelSwitches();
  sound.wake();
};
document.addEventListener('visibilitychange', () => {
  if (document.hidden) session.setPause(true);
  session.musicSync();
});
session.labelSwitches();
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
    session.labelSwitches();
    setTimeout(() => layout.fit(), 60);
  });

input.titleTaps = 0;
input.titleT = 0;
$('title').addEventListener('click', () => {
  const n = performance.now();
  input.titleTaps = n - input.titleT < 700 ? input.titleTaps + 1 : 1;
  input.titleT = n;
  if (input.titleTaps >= 5) {
    input.titleTaps = 0;
    session.startDemo();
  }
});
session.playLabel();
$('play').onclick = () => session.play();
addEventListener('hashchange', () => session.hashChanged());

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
