// The test API: window.__fs, there only when window.__FS_TEST__ is set before the game loads. The end-to-end tests
// (tests/) and the parity probe (tools/parity.cjs) read the game and drive it through it. Its members and the shapes
// of what they return are a contract with both: add to it freely, but change or remove nothing without changing them.

import { MAX, T, WM } from '../content/fruits.js';
import { GEO } from '../content/geometry.js';
import { STYLES } from '../content/styles.js';
import { JH, JW } from '../physics/units.js';
import { CLIP_FPS, CLIP_HOLD, CL_H, CL_K, CL_W, CL_X0, CL_Y0, canWebp, clipIcons } from '../replay/instant-replay.js';

export function testApi({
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
  icon,
  pickStyle,
  skinOf,
  jarSkin,
  musicOn,
}) {
  const { clock, physics, scores, records, hand, danger, rewards, undoHistory, announcer, shake } = game;
  return {
    get s() {
      return {
        score: scores.score,
        best: records.score,
        stars: scores.stars,
        bestStars: records.stars,
        recent: [...rewards.recent],
        pw: { ...rewards.pw },
        pending: { ...hud.pending },
        n: physics.bodies.length,
        tiers: physics.bodies.map(b => b.t),
        nextPower: rewards.nextPower,
        powerFrom: rewards.powerFrom,
        blend: !!game.blend,
        party: !!game.party,
        shock: !!game.shock,
        combo: scores.combo,
        snap: undoHistory.ready,
        over: game.over,
        paused: game.paused,
        playing: game.playing,
        musicOn: musicOn(),
        muted: sound.muted,
        vol: sound.vol,
        musOn: music.on,
        track: skinOf('music').id,
        musAt: music.el ? music.el.currentTime : 0,
        page: pages.page,
        jar: jarSkin().id,
        scene: skinOf('scene').id,
        acState: sound.ac ? sound.ac.state : 'none',
        held: hand.held,
        next: hand.next,
        mode: game.mode,
        last: danger.lastDrop,
        cancelling: aim.pressing && aim.cancelAim,
        shake: shake.amp,
        climb: game.climb.floor,
        top: hand.top,
      };
    },
    get ac() {
      return sound.ac;
    },
    balls: () =>
      physics.bodies.map(b => ({
        t: b.t,
        x: b.x,
        y: b.y,
        r: b.r,
        a: b.a,
        w: b.w,
        vx: b.vx,
        vy: b.vy,
        top: b.top(),
        hx: b.hx,
        hy: b.hy,
        parts: b.place().map(p => ({ x: p.x, y: p.y, hx: p.hx, hy: p.hy })),
        sq: renderer.squash(b),
      })),
    icon: (g, t, cx, cy, w, h, mood) => icon(g, t, cx, cy, w, h, mood),
    pickStyle,
    STYLES,
    GEO,
    get style() {
      return {
        id: Object.keys(STYLES).find(k => STYLES[k] === art.style),
        loaded: !!art.sheet,
        shapes: shapes.list,
        fruit: art.style.fruit || null,
        img: art.style.img || null,
      };
    },
    spawn: (t, x, y, a) => {
      game.spawn(t, x, y, 0, 0, 0, a);
    },
    tier: name => T.findIndex(f => f[0] === name),
    clear: () => {
      physics.bodies = [];
    },
    give: (k, n) => {
      rewards.pw[k] = (rewards.pw[k] || 0) + (n || 1);
      hud.refresh();
    },
    T,
    set noMerge(v) {
      game.noMerge = v;
    },
    // the fruit in hand (a tier), for a test that needs to drop a particular one
    set held(t) {
      hand.held = t;
    },
    set shapes(v) {
      game.showShapes = v;
    },
    set roll(v) {
      physics.roll = v;
    },
    setScore: v => {
      scores.score = v;
      game.checkPowers();
      hud.refresh();
    },
    // moves the climb to this many points (as if that much big fruit had been made: an orange 1, see game/climb.js)
    setClimb: p => {
      game.climb.points = p;
      hud.legDirty = true;
    },
    setStars: n => {
      scores.stars = n;
      hud.refresh();
    },
    toScreen: (x, y) => ({ x: view.OX + x * view.S, y: view.OY + y * view.S }),
    JW,
    JH,
    MAX,
    WM,
    gameOver: () => game.end(),
    get clip() {
      const f = replay.frames;
      return {
        events: replay.events.map(e => ({
          k: e.k,
          t: e.t,
          end: e.end,
          slot: e.slot,
        })),
        ts: f.map(x => x.t),
        n: f.length,
        span: f.length ? f[f.length - 1].t - f[0].t : 0,
        dur: replay.durations(f).reduce((a, d) => a + d, 0) - (f.length ? 1 / CLIP_FPS + CLIP_HOLD : 0), // as it plays
        idle: f.length - 1 - f.findLastIndex(x => !x.idle), // frames of the wait going on now (see InstantReplay.grab)
        drops: replay.drops.slice(),
        last: f.length ? f[f.length - 1].t : 0,
        open: replay.open,
        busy: replay.busy,
        cost: replay.grabs ? replay.cost / replay.grabs : 0,
        webp: canWebp,
        dl: replay.dl === undefined ? 'pending' : replay.dl ? 'ok' : 'none',
        made: replay.made,
        W: CL_W,
        H: CL_H,
        overT: replay.overT,
      };
    },
    clipBadgeBox: (k, slot) => replay.badgeBox({ k, slot: slot || 0 }),
    clipIconsReady: () =>
      Object.fromEntries(Object.entries(clipIcons).map(([k, im]) => [k, im.complete && im.naturalWidth > 0])),
    clipCanvas: i => {
      const f = replay.open ? replay.shown : replay.frames;
      return f[i < 0 ? f.length + i : i].c;
    },
    toClip: (x, y) => ({ x: (x - CL_X0) * CL_K, y: (y - CL_Y0) * CL_K }),
    get time() {
      return clock.time;
    },
    seedDemo: () => game.demos.blender(),
    seedMega: () => game.demos.mega(),
    seedParty: () => game.demos.party(),
    get keep() {
      const K = game.blend && game.blend.keep;
      return K ? { t: K.b.t, x: K.b.x, y: K.b.y, r: K.b.r, R: K.b.R } : null;
    },
    get texts() {
      return announcer.texts.map(t => ({
        txt: t.txt,
        wait: t.wait || 0,
        on: !(t.wait > 0),
        y: t.y,
        life: t.life,
        stage: !!t.stage,
      }));
    },
    get demo() {
      return game.demo;
    },
  };
}
