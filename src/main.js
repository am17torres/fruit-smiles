import { AudioEngine } from './audio/engine.js';
import { MusicPlayer } from './audio/music.js';
import { Sfx } from './audio/sfx.js';
import { STYLES } from './content/styles.js';
import { $ } from './core/dom.js';
import { store } from './core/storage.js';
import { Game } from './game/game.js';
import { FruitShapes } from './physics/shapes.js';
import { ArtStyle } from './render/art-style.js';
import { FruitPainter } from './render/fruit-painter.js';
import { JarRenderer } from './render/jar-renderer.js';
import { InstantReplay } from './replay/instant-replay.js';
import { testApi } from './testing/test-api.js';
import { Aim, Controls } from './ui/controls.js';
import { Guide } from './ui/guide.js';
import { Hud, reduceMotion } from './ui/hud.js';
import { Layout, Viewport } from './ui/layout.js';
import { Pages } from './ui/pages.js';
import { Session } from './ui/session.js';
import { Skins } from './ui/skins.js';
import { StorePage } from './ui/store-page.js';

const aim = new Aim();
const ui = {};
const view = new Viewport();
// each fruit's shape in the current style
const shapes = new FruitShapes();
// the game itself: the jar of fruit and the rules of play (see game/game.js)
const game = new Game({ shapes, store });
const { clock, hand } = game;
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
const renderer = new JarRenderer({ canvas: cv, ctx, game, painter, shapes, view, aim, jarSkin: () => skins.jar() });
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
    aim.pressing = false;
    game.setMode('');
    session.musicSync();
  },
  resume: () => {
    game.paused = false;
    session.musicSync();
  },
});
// the game on the page: start, pause, game over (see ui/session.js)
const session = new Session({ game, sound, music, skins, ui, replay, layout, hud, aim });
// the player's controls: pointer, keys and buttons (see ui/controls.js)
new Controls({
  canvas: cv,
  view,
  aim,
  ui,
  game,
  sound,
  sfx,
  hud,
  layout,
  pages,
  guide,
  storePage,
  session,
  replay,
}).wire();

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
    aim,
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
