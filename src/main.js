import { AudioEngine } from './audio/engine.js';
import { MusicPlayer } from './audio/music.js';
import { Sfx } from './audio/sfx.js';
import { STYLES } from './content/styles.js';
import { $ } from './core/dom.js';
import { store } from './core/storage.js';
import { APPLES, PACES } from './game/climb.js';
import { Game } from './game/game.js';
import { FruitShapes } from './physics/shapes.js';
import { ArtStyle } from './render/art-style.js';
import { FruitPainter } from './render/fruit-painter.js';
import { JarRenderer } from './render/jar-renderer.js';
import { InstantReplay } from './replay/instant-replay.js';
import { testApi } from './testing/test-api.js';
import { Aim, Controls } from './ui/controls.js';
import { FrameLoop } from './ui/frame-loop.js';
import { Guide } from './ui/guide.js';
import { Hud } from './ui/hud.js';
import { Layout, Viewport } from './ui/layout.js';
import { Pages } from './ui/pages.js';
import { Session } from './ui/session.js';
import { Skins } from './ui/skins.js';
import { StorePage } from './ui/store-page.js';

// The composition root: makes every part of the game, hands each the parts it works with, and starts it. Nothing
// imports this module. The parts, by layer (each layer uses only the ones above it):
//   content/, core/          what the fruit, power-ups, skins and styles are; small helpers (DOM, storage, maths)
//   physics/, game/          the jar's physics and the rules of play: the Game, which tells the rest through its events
//   render/, audio/          drawing the fruit and the jar; the sound effects and music
//   ui/, replay/             the page round the jar: HUD, layout, menus, session, controls; the instant replay
//   testing/                 the test API (only with window.__FS_TEST__)

// ---------- the game ----------
// each fruit's shape in the current style, and the game itself: the jar of fruit and the rules of play
const shapes = new FruitShapes();
// What moves the smallest fruit dealt up the ladder is still being tried out (game/climb.js), on Claude's experiments
// page (docs/experiments.md). An address ending #climb-merges, #climb-fruit or #climb-off plays that pace in place of
// drops; -apples adds the late apples (#climb-drops-apples), and a number makes the climb that many times as fast
// (#climb-fruit-4, #climb-drops-apples-5). A hash, not a query, so it reaches the game in Claude's viewer too. Nothing
// is kept: an address without one plays by drops, with no apples.
const climbLink = /^#climb-([a-z]+)((?:-[a-z0-9.]+)*)$/.exec(location.hash),
  climbOpts = climbLink ? climbLink[2].split('-') : [],
  pace = (climbLink && PACES[climbLink[1]]) || PACES.drops;
const game = new Game({
  shapes,
  store,
  climb: climbOpts.includes('apples') ? { ...pace, apples: APPLES } : pace,
  speed: Math.max(0.1, +climbOpts.find(o => /^\d/.test(o)) || 1),
});

// ---------- how it looks and sounds ----------
// the fruit's look, and the skins (jar, scene, song) picked in the Store
const art = new ArtStyle({ shapes, game, artChanged: () => artChanged() });
const skins = new Skins({ store, musicSync: () => session.musicSync() });
// how a fruit is painted, in the current style
const painter = new FruitPainter({ art, clock: game.clock, shapes });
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

// ---------- the page ----------
// where the jar is on the screen, and a press on it
const view = new Viewport();
const aim = new Aim();
const canvas = $('c');
// the jar, drawn each frame
const renderer = new JarRenderer({
  canvas,
  ctx: canvas.getContext('2d'),
  game,
  painter,
  shapes,
  view,
  aim,
  jarSkin: () => skins.jar(),
});
// what's shown around the jar: scores, power-ups, next fruit, ladder, legend
const hud = new Hud({ game, view, painter, shapes, sfx }).listen(game.events);
// where everything goes on the screen
const layout = new Layout({ view, hud, canvas });
// the menus' pages: the guide and the Store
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
skins.applyScene();
hud.buildTray();
layout.watch();

// the fruit's style changed: every picture of a fruit is drawn again
function artChanged() {
  guide.restyle();
  storePage.restyle();
  hud.restyle();
}

// the instant replay: the last moments of play, kept as they're drawn, to watch and save as a clip
const replay = new InstantReplay({
  game,
  view,
  canvas,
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
// the game on the page: start, pause, game over, the music
const session = new Session({ game, sound, music, skins, replay, layout, hud, aim, pages }).listen(game.events);
// the player's controls: pointer, keys and buttons
new Controls({
  canvas,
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
const loop = new FrameLoop({ game, layout, renderer, hud, replay });

// the test API, for the tests and the parity probe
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
    musicOn: () => sound.vol > 0,
  });

// ---------- start ----------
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
loop.start();
storePage.preload();
// once the font is in, everything measured in it is laid out and drawn again
(document.fonts ? document.fonts.ready : Promise.resolve()).then(() => {
  layout.fit();
  replay.bg = null;
  hud.ladder($('lad1'));
  hud.drawNext();
});
setTimeout(() => hud.ladder($('lad1')), 300);
