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
import { Hud } from './ui/hud.js';
import { Layout, Viewport } from './ui/layout.js';
import { Pages } from './ui/pages.js';
import { Session } from './ui/session.js';
import { Skins } from './ui/skins.js';
import { StorePage } from './ui/store-page.js';

const aim = new Aim();
const view = new Viewport();
// each fruit's shape in the current style
const shapes = new FruitShapes();
// the game itself: the jar of fruit and the rules of play (see game/game.js)
const game = new Game({ shapes, store });
const { clock } = game;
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
const cv = $('c'),
  ctx = cv.getContext('2d');
// the jar, drawn each frame (see render/jar-renderer.js)
const renderer = new JarRenderer({ canvas: cv, ctx, game, painter, shapes, view, aim, jarSkin: () => skins.jar() });
// what's shown around the jar (see ui/hud.js)
const hud = new Hud({ game, view, painter, shapes, sfx }).listen(game.events);
// where everything goes on the screen (see ui/layout.js)
const layout = new Layout({ view, hud, canvas: cv });
// the menus' pages: the guide and the Store (see ui/pages.js, ui/guide.js, ui/store-page.js)
const pages = new Pages({
  onOpen: () => session.askRestart(false),
  onClose: id => {
    if (id === 'store') session.musicSync();
  },
});
const guide = new Guide({ pages, painter });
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

hud.buildTray();

layout.watch();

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
  if (hud.legDirty) hud.drawLegend();
  renderer.draw();
  replay.grab();
  requestAnimationFrame(frame);
}

// ---------- UI ----------
// the fruit's style changed: every picture of a fruit is drawn again
function artChanged() {
  guide.restyle();
  storePage.restyle();
  hud.restyle();
}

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
}).listen(game.events);
// the game on the page: start, pause, game over (see ui/session.js)
const session = new Session({ game, sound, music, skins, replay, layout, hud, aim, pages }).listen(game.events);
// the player's controls: pointer, keys and buttons (see ui/controls.js)
new Controls({
  canvas: cv,
  view,
  aim,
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
    pages,
    view,
    aim,
    hud,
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
