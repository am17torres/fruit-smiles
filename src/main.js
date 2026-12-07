import { AudioEngine } from './audio/engine.js';
import { MusicPlayer } from './audio/music.js';
import { Sfx } from './audio/sfx.js';
import { BLUE, COCO, DRAGON, LIME, MAX, ORANGE, STRAW, T, WM } from './content/fruits.js';
import { GEO } from './content/geometry.js';
import { PDESC, PNAME, PW } from './content/powerups.js';
import { SCENE_VARS, SKINS, owns } from './content/skins.js';
import { STYLES } from './content/styles.js';
import { $ } from './core/dom.js';
import { clamp } from './core/math.js';
import { store } from './core/storage.js';
import { Game } from './game/game.js';
import { FruitShapes } from './physics/shapes.js';
import { HEAD, JH, JW } from './physics/units.js';
import { FruitPainter } from './render/fruit-painter.js';
import { JarRenderer } from './render/jar-renderer.js';
import { CL_H, CL_K, CL_W, CL_X0, CL_Y0, InstantReplay, canWebp, clipIcons } from './replay/instant-replay.js';

const input = {};
const ui = {};
const view = {};
const art = {};
art.style = undefined;
art.sheet = null;
// each fruit's shape in the current style
const shapes = new FruitShapes();
// the game itself: the jar of fruit and the rules of play (see game/game.js)
const game = new Game({ shapes, store });
const { clock, physics, scores, records, hand, danger, rewards, undoHistory, announcer, shake } = game;
// how a fruit is painted, in the current style (see render/fruit-painter.js)
const painter = new FruitPainter({ art, clock });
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
  .on('changed', () => hud())
  .on('handChanged', () => drawNext())
  .on('seen', () => {
    ui.legDirty = true;
  })
  .on('starWon', (x, y) => flyStar(x, y))
  .on('rewarded', ks => meterAward(ks))
  // the two special power-ups arrive with a flourish at the front of the tray
  .on('unlocked', k => {
    ui.specialAt = clock.time;
    const el = $(k === 'blend' ? 'blendB' : 'partyB');
    el.hidden = false;
    trayFit();
    $('tray').scrollTo({ left: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
    el.classList.remove('new');
    void el.offsetWidth;
    el.classList.add('new');
  })
  .on('mode', m => {
    $('hint').textContent = m === 'grow' ? 'Tap a fruit to grow it' : 'Tap a fruit to pop it';
    $('hint').style.display = m ? 'block' : 'none';
    hud();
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
// each style's picture, fetched once: a promise of the loaded image (or of null, if it can't be had). Each fruit is cut
// out of it by position, so a picture of another size (an older one, say, kept by the browser) is no use: it would
// draw pieces of the wrong fruit
const sheets = {};
function loadSheet(st) {
  return (
    sheets[st.img] ||
    (sheets[st.img] = new Promise(ok => {
      const im = new Image();
      im.onload = () => {
        if (st.size && (im.naturalWidth !== st.size[0] || im.naturalHeight !== st.size[1])) return ok(null);
        st.ready = im;
        ok(im);
      };
      im.onerror = () => ok(null);
      im.src = st.img;
    }))
  );
}
function useStyle(id) {
  art.style = STYLES[id] || STYLES.classic;
  shapes.use(art.style);
  art.sheet = art.style.ready || null;
  if (art.style.img && !art.sheet) {
    const want = art.style;
    loadSheet(want).then(im => {
      if (art.style !== want) return;
      if (im) {
        art.sheet = im;
        artChanged();
      } else {
        useStyle('classic');
        reshape();
      }
    });
  }
}
// the jar's fruit take on the current style's shapes, where they are (a switch from the menu, mid-game)
function reshape() {
  for (const b of physics.bodies) game.fit(b);
  artChanged();
}
// draws fruit t, stems and leaves and all, as big as fits a w×h box centred on (cx,cy); returns its size
function icon(g, t, cx, cy, w, h, mood) {
  const V = shapes.of(t).vis,
    R = Math.min(w / (V[2] - V[0]), h / (V[3] - V[1]));
  g.save();
  g.translate(cx - (R * (V[0] + V[2])) / 2, cy - (R * (V[1] + V[3])) / 2);
  painter.paint(g, t, R, mood || 'happy', false, 0, 0);
  g.restore();
  return R;
}
const cv = $('c'),
  ctx = cv.getContext('2d');
const skinOf = kind => {
  const want = store.get('fs_skin', {}) || {},
    L = SKINS[kind];
  return L.find(x => x.id === want[kind] && owns(kind, x.id)) || L[0];
};
const jarSkin = () => skinOf('jar');
// the jar, drawn each frame (see render/jar-renderer.js)
const renderer = new JarRenderer({ canvas: cv, ctx, game, painter, shapes, view, input, jarSkin });
const THEME0 = document.querySelector('meta[name=theme-color]').content;
function applyScene() {
  const sc = skinOf('scene'),
    st = document.documentElement.style;
  for (const v of SCENE_VARS) {
    if (sc.vars) st.setProperty('--' + v, sc.vars[v]);
    else st.removeProperty('--' + v);
  }
  document.documentElement.dataset.scene = sc.id;
  document.querySelector('meta[name=theme-color]').content = sc.vars ? sc.vars.sky1 : THEME0;
}
function useSkin(kind, id) {
  if (!owns(kind, id)) return;
  const want = { ...(store.get('fs_skin', {}) || {}), [kind]: id };
  store.set('fs_skin', want);
  if (kind === 'scene') applyScene();
  if (kind === 'music') musicSync();
}
const musicOn = () => sound.vol > 0;
applyScene();

// ---------- state ----------
ui.pending = {};
ui.legDirty = true;
view.W = 0;
view.H = 0;
view.dpr = 1;
view.S = 1;
view.OX = 0;
view.OY = 0;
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
  const tr = skinOf('music'),
    want = sound.vol > 0 && !document.hidden && (ui.page === 'store' || (game.playing && !game.over && !replay.open));
  music.sync(want, tr.id);
}

// ---------- layout ----------
// One grid for everything: five equal columns with 8 px gutters. Column 1 holds the menu, the fruit column (Next, the
// ladder) and the first power-up; the jar fills columns 2-5 exactly, so every edge lines up. The column width is whatever
// lets the jar be as big as the screen allows: the width on a phone, the height on a wide screen (where the whole grid
// then sits centred, grouped round the jar).
// One height for every box, set by the power-ups: they're what you tap mid-game, with your thumb, often in a hurry, so
// they get room for a 28px icon, its name and the count badge (62px; 54px on a short screen, still past the 48px a
// fingertip needs). The menu, the score, the camera and Next all take that height.
const GU = 8,
  RIM = 14.5,
  FOOT = 18; // gutter; the jar's glass reaches RIM past its walls, and its shadow FOOT below its floor
// A phone that turns can report its new size late, or in steps (iPhone Safari fires resize before the safe-area edges
// and sometimes the height have settled), so the layout remembers what it was made for and is redone whenever that
// changes (fitCheck, every frame); a layout that would leave no room for the jar keeps the last good one and tries again.
view.laidFor = '';
const fitKey = () => {
  const sa = $('safe').getBoundingClientRect();
  return [innerWidth, innerHeight, window.devicePixelRatio, sa.left, sa.right, sa.top, sa.bottom]
    .map(v => Math.round(v * 10))
    .join();
};
function fitCheck() {
  if (fitKey() !== view.laidFor) layout();
}
function layout() {
  const was = [view.W, view.H, view.dpr, view.S, view.OX, view.OY];
  view.laidFor = fitKey();
  view.dpr = Math.min(2, window.devicePixelRatio || 1);
  view.W = innerWidth;
  view.H = innerHeight;
  const rs = document.documentElement.style,
    sh = view.H < 600 ? 54 : 62;
  rs.setProperty('--sh', sh + 'px'); // the power-up height: every box's
  const sa = $('safe').getBoundingClientRect(),
    L0 = sa.left + 12,
    R0 = sa.right - 12;
  // A phone on its side (wider than tall, and short): the jar takes the whole height, between the two panels (see .side)
  const side = view.W > view.H && view.H < 600;
  document.documentElement.classList.toggle('side', side);
  const tr = $('top').getBoundingClientRect(),
    br = $('bar').getBoundingClientRect(),
    need = HEAD + JH + FOOT;
  let C, gw, gx, lx;
  let sideVars = null;
  if (side) {
    const pad = 10,
      gap = 12,
      y0 = sa.top + 10,
      y1 = sa.bottom - 8,
      ah = y1 - y0;
    view.S = Math.min(ah / need, (ah - sh - GU) / (JH + FOOT));
    const fixed = 4 * pad + 2 * gap + 3 * GU; // panel padding, the gaps either side of the jar, the right panel's gutters
    C = Math.min(sh, (R0 - L0 - fixed - (JW + 2 * RIM) * view.S) / 5);
    if (C < 44) {
      C = 44;
      view.S = Math.min(view.S, (R0 - L0 - fixed - 5 * C) / (JW + 2 * RIM));
    }
    const jw = (JW + 2 * RIM) * view.S,
      total = fixed + 5 * C + jw,
      x0 = L0 + (R0 - L0 - total) / 2,
      r1 = y0 + pad,
      r2 = r1 + sh + GU,
      lh = y1 - pad - r2,
      rh = (lh - 4 * GU) / 5;
    lx = x0 + pad;
    view.OX = x0 + 2 * pad + C + gap + RIM * view.S;
    gx = x0 + 2 * pad + C + gap + jw + gap + pad;
    gw = 4 * C + 3 * GU;
    view.OY = y1 - (JH + FOOT) * view.S;
    sideVars = {
      '--plx': x0,
      '--plw': C + 2 * pad,
      '--prx': gx - pad,
      '--prw': gw + 2 * pad,
      '--pt': y0,
      '--ph': ah,
      '--rx': gx,
      '--rw': gw,
      '--r1': r1,
      '--r2': r2,
      '--lh': lh,
      '--rh': rh,
    };
  } else {
    const tb = tr.bottom + GU,
      bb = view.H - br.top + GU,
      ah = view.H - tb - bb;
    // as tall as the height allows: the aiming space and the jar, with room above the fill line for Next and its gutter
    const sH = Math.min(ah / need, (ah - sh - GU) / (JH + FOOT));
    const cw = (R0 - L0 - 4 * GU) / 5,
      chh = (sH * (JW + 2 * RIM) - 3 * GU) / 4;
    C = Math.max(44, Math.min(cw, chh));
    gw = 5 * C + 4 * GU;
    gx = lx = L0 + (R0 - L0 - gw) / 2;
    // the jar fills columns 2-5; only on a very short screen is it smaller, centred in them
    view.S = Math.min((4 * C + 3 * GU) / (JW + 2 * RIM), sH);
    view.OX = gx + C + GU + (4 * C + 3 * GU - (JW + 2 * RIM) * view.S) / 2 + RIM * view.S;
    view.OY = view.H - bb - (JH + FOOT) * view.S;
  } // just above the reward track; spare height goes to the sky above
  if (!(view.W > 0 && view.H > 0 && view.S > 0 && isFinite(view.OX) && isFinite(view.OY))) {
    [view.W, view.H, view.dpr, view.S, view.OX, view.OY] = was;
    view.laidFor = '';
    return;
  } // not settled yet: next frame tries again
  if (cv.width !== Math.round(view.W * view.dpr) || cv.height !== Math.round(view.H * view.dpr)) {
    cv.width = view.W * view.dpr;
    cv.height = view.H * view.dpr;
  }
  // the fruit ladder starts level with the jar's fill line; Next sits just above it, beside the fruit you're holding
  let ct = view.OY - GU - sh,
    ch = view.OY + (JH + RIM) * view.S - ct,
    nh = sh;
  if (sideVars) {
    ct = sideVars['--r2'];
    ch = sideVars['--lh'];
    nh = sideVars['--rh'];
    for (const k in sideVars) rs.setProperty(k, sideVars[k] + 'px');
  }
  for (const [k, v] of [
    ['--gx', gx],
    ['--gw', gw],
    ['--lx', lx],
    ['--gc', C],
    ['--ct', ct],
    ['--ch', ch],
    ['--nf', Math.round(Math.min(C - 12, nh - 20))],
    ['--fy', view.OY + (JH + 8) * view.S],
  ])
    rs.setProperty(k, v + 'px');
  {
    const f = $('mFill');
    f.style.width = f.style.height = '';
    meter();
  } // the progress fill runs up instead of across on its side
  ui.legDirty = true;
  drawNext();
  trayFit();
  hud();
}
// the tray shows what you hold, Blender first; empty slots keep its shape until five columns are filled
function trayFit() {
  const tr = $('tray'),
    shown = [...tr.querySelectorAll('.pw')].filter(b => !b.hidden).length;
  let slots = tr.querySelectorAll('.slot').length;
  const want = Math.max(0, 5 - shown);
  while (slots < want) {
    tr.insertAdjacentHTML('beforeend', '<div class="slot" aria-hidden="true"></div>');
    slots++;
  }
  while (slots > want) {
    tr.querySelector('.slot').remove();
    slots--;
  }
  tr.classList.toggle('tight', parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--gc')) < 56);
  tr.classList.toggle(
    'more',
    tr.scrollWidth > tr.clientWidth + 1 && tr.scrollLeft + tr.clientWidth < tr.scrollWidth - 4,
  );
  tr.classList.toggle('back', tr.scrollLeft > 4);
}
addEventListener('resize', layout);
// after a turn, look again as things settle; fitCheck in every frame catches anything later still
for (const ev of ['resize', 'orientationchange'])
  addEventListener(ev, () => {
    for (const ms of [100, 300, 800]) setTimeout(fitCheck, ms);
  });
if (window.visualViewport) visualViewport.addEventListener('resize', fitCheck);

// a Mega splash's star flies from the splash up to its place beside the score, and pops in there with a chime
const STAR =
  '<svg viewBox="0 0 24 24"><path d="M12 2.4l2.95 6.2 6.75.8-5 4.6 1.35 6.7L12 17.3l-6.05 3.4 1.35-6.7-5-4.6 6.75-.8z" fill="#ffc83d" stroke="#c98200" stroke-width="1.5" stroke-linejoin="round"/></svg>';
function flyStar(wx, wy) {
  const slot = $('curS').children[scores.stars - 1];
  if (!slot) return;
  slot.classList.add('arr');
  const land = () => {
    slot.classList.remove('arr', 'got');
    void slot.getBoundingClientRect();
    slot.classList.add('got');
    sfx.star();
  };
  if (reduceMotion) {
    land();
    return;
  }
  const ax = view.OX + wx * view.S,
    ay = view.OY + wy * view.S,
    b = slot.getBoundingClientRect(),
    dx = b.left + b.width / 2 - ax,
    dy = b.top + b.height / 2 - ay,
    el = document.createElement('div');
  el.className = 'fstar';
  el.innerHTML = STAR;
  el.style.left = ax + 'px';
  el.style.top = ay + 'px';
  document.body.appendChild(el);
  el.animate(
    [
      { transform: 'translate(-50%,-50%) scale(.4)', opacity: 0 },
      {
        transform: `translate(calc(-50% + ${dx * 0.12}px),calc(-50% + ${dy * 0.12 - 50}px)) scale(3.2) rotate(140deg)`,
        opacity: 1,
        offset: 0.32,
      },
      {
        transform: `translate(calc(-50% + ${dx}px),calc(-50% + ${dy}px)) scale(.6) rotate(360deg)`,
        opacity: 1,
      },
    ],
    { duration: 1150, easing: 'cubic-bezier(.45,0,.55,1)', fill: 'both' },
  ).onfinish = () => {
    el.remove();
    land();
  };
}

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
  fitCheck();
  let dt = Math.min(0.034, (now - last) / 1000);
  last = now;
  if (game.paused) {
    renderer.draw();
    requestAnimationFrame(frame);
    return;
  }
  game.step(dt);
  if (ui.legDirty) drawLegend();
  renderer.draw();
  replay.grab();
  requestAnimationFrame(frame);
}

// ---------- UI ----------
ui.meterBusy = false;
function meter() {
  const left = Math.max(0, rewards.nextPower - scores.score),
    n = left.toLocaleString();
  $('mText').textContent =
    $('meter').clientWidth < 270 ? n + ' to go' : n + (left === 1 ? ' point' : ' points') + ' to the next power-up';
  if (ui.meterBusy) return;
  const p = clamp((scores.score - rewards.powerFrom) / Math.max(1, rewards.nextPower - rewards.powerFrom), 0, 1);
  $('mFill').style[mDim()] = p * 100 + '%';
  $('meter').classList.toggle('near', p > 0.8);
  $('meter').setAttribute('aria-valuenow', Math.round(p * 100));
}
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const mDim = () => (document.documentElement.classList.contains('side') ? 'height' : 'width');
function meterAward(ks) {
  const d = mDim();
  ui.meterBusy = true;
  const f = $('mFill'),
    m = $('meter'),
    bd = $('mBadge');
  m.classList.remove('near');
  for (const k of ks) ui.pending[k] = (ui.pending[k] || 0) + 1;
  hud();
  f.style.transition = d + ' .2s ease-out';
  f.style[d] = '100%';
  m.classList.add('full');
  sfx.meterFull();
  setTimeout(() => {
    bd.classList.remove('got');
    void bd.offsetWidth;
    bd.classList.add('got');
    ks.forEach((k, i) => setTimeout(() => fly(k), i * 120));
    f.style.transition = d + ' .4s ease-in';
    f.style[d] = '0';
    m.classList.remove('full');
  }, 220);
  setTimeout(() => {
    f.style.transition = '';
    ui.meterBusy = false;
    meter();
  }, 700);
  setTimeout(() => bd.classList.remove('got'), 850);
}
// the earned icon arcs from the gift box into its button: about half a second, never blocks play
function fly(k) {
  const btn = $(k === 'undo' ? 'pUndo' : 'p_' + k),
    svg = btn.querySelector('svg');
  ui.flights++;
  const land = () => {
    ui.pending[k] = Math.max(0, (ui.pending[k] || 0) - 1);
    if (!--ui.flights && clock.time - ui.specialAt < 6)
      $('tray').scrollTo({
        left: 0,
        behavior: reduceMotion ? 'auto' : 'smooth',
      });
    hud();
    btn.classList.remove('got');
    void btn.offsetWidth;
    btn.classList.add('got');
    sfx.landed();
  };
  if (reduceMotion) {
    land();
    return;
  }
  let shift = 0;
  {
    const tr = $('tray'),
      tl = tr.getBoundingClientRect(),
      bl = btn.getBoundingClientRect();
    if (bl.left < tl.left + 10 || bl.right > tl.right - 26) {
      const to = clamp(btn.offsetLeft - 10, 0, tr.scrollWidth - tr.clientWidth);
      shift = to - tr.scrollLeft;
      tr.scrollTo({ left: to, behavior: 'smooth' });
    }
  }
  const a = $('mBadge').getBoundingClientRect(),
    b = svg.getBoundingClientRect(),
    x0 = a.left + a.width / 2,
    y0 = a.top + a.height / 2,
    dx = b.left + b.width / 2 - shift - x0,
    dy = b.top + b.height / 2 - y0;
  const kf = [
    { transform: 'translate(-50%,-50%) scale(.5)', opacity: 0.7 },
    {
      transform: `translate(calc(-50% + ${dx * 0.3}px),calc(-50% + ${dy * 0.3 - 70}px)) scale(1.35)`,
      opacity: 1,
      offset: 0.35,
    },
    {
      transform: `translate(calc(-50% + ${dx}px),calc(-50% + ${dy}px)) scale(.75)`,
      opacity: 1,
    },
  ];
  const mk = c => {
    const el = document.createElement('div');
    el.className = c;
    el.innerHTML = svg.outerHTML;
    el.style.left = x0 + 'px';
    el.style.top = y0 + 'px';
    document.body.appendChild(el);
    return el;
  };
  [10, 8, 6, 5, 4].forEach((sz, i) => {
    const sp = document.createElement('div');
    sp.className = 'spark';
    sp.style.cssText = `left:${x0}px;top:${y0}px;width:${sz}px;height:${sz}px`;
    document.body.appendChild(sp);
    sp.animate(
      kf.map(f => ({ ...f, opacity: 0.9 - i * 0.12 })),
      {
        duration: 480,
        delay: 35 + i * 35,
        easing: 'cubic-bezier(.45,0,.55,1)',
        fill: 'both',
      },
    ).onfinish = () => sp.remove();
  });
  const el = mk('fly');
  el.animate(kf, {
    duration: 480,
    easing: 'cubic-bezier(.45,0,.55,1)',
    fill: 'both',
  }).onfinish = () => {
    el.remove();
    land();
  };
}
function hud() {
  meter();
  if (!game.demo && records.beatenBy(scores.stars, scores.score)) records.save(scores.stars, scores.score);
  const st = scores.score.toLocaleString(),
    L = st.length;
  $('score').textContent = st;
  $('best').textContent = records.score.toLocaleString();
  starRow($('curS'), scores.stars);
  starRow($('bestS'), records.stars);
  // past the best you came in with, and still the record (another copy may have saved a better one): the crown says so, rather than a second copy of the same number
  const nb = !game.demo && scores.score > 0 && records.isNewBest(scores.stars, scores.score);
  $('tBest').classList.toggle('nb', nb);
  $('bestL').textContent = nb ? 'New best!' : 'Best';
  // each side steps down only as far as it must to fit: Best inside its 35% first, then the score in the rest
  const sb = $('tScore'),
    cur = sb.firstElementChild,
    bs = $('tBest'),
    spill = e => [e, ...e.children].some(c => c.scrollWidth > c.clientWidth + 0.5);
  sb.classList.remove('tl', 'tr', 'sm', 'xs', 'bsm', 'bxs', 'bwrap', 'bgrow');
  for (const c of ['tr', 'bsm', 'bxs', 'bwrap', 'bgrow']) if (spill(bs)) sb.classList.add(c);
  for (const c of ['tl', 'sm', 'xs']) if (spill(cur)) sb.classList.add(c);
  const show = (b, n, on) => {
    const was = b.hidden;
    b.hidden = !(n > 0 || on);
    b.querySelector('b').textContent = Math.max(0, n - (ui.pending[b.dataset.k] || 0));
    b.classList.toggle('incoming', n > 0 && n <= (ui.pending[b.dataset.k] || 0) && !on);
    return was !== b.hidden;
  };
  // a tray at its start stays there when a new power-up appears (scroll snapping would otherwise keep the old first one in view)
  const tr = $('tray'),
    at0 = tr.scrollLeft < 4;
  let moved = false;
  for (const [k] of PW) {
    const b = $('p_' + k),
      on = game.mode === k || (k === 'wild' && hand.wildFrom != null);
    moved = show(b, rewards.pw[k], on) || moved;
    b.disabled = !rewards.pw[k] && !on;
    b.classList.toggle('on', on);
  }
  const u = $('pUndo');
  moved = show(u, rewards.pw.undo, false) || moved;
  u.disabled = !rewards.pw.undo || !undoHistory.ready;
  const bb = $('blendB'),
    had = !bb.hidden;
  moved = show(bb, rewards.pw.blend, false) || moved;
  bb.disabled = !rewards.pw.blend;
  const pb = $('partyB'),
    hadP = !pb.hidden;
  moved = show(pb, rewards.pw.party, !!game.party) || moved;
  pb.disabled = !rewards.pw.party && !game.party;
  pb.classList.toggle('on', !!game.party);
  pb.querySelector('b').style.visibility = rewards.pw.party ? '' : 'hidden';
  if (moved) {
    trayFit();
    if (at0) {
      tr.scrollLeft = 0;
      trayFit();
    }
  }
  if ((!had && !bb.hidden) || (!hadP && !pb.hidden))
    tr.scrollTo({ left: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
}
// the best is the highest score in this browser, whichever copy of the game made it: read what is stored before writing over it
// stars beside a label: redrawn only when the count changes, so a star still arriving keeps its place
function starRow(el, n) {
  if (el.childElementCount === n) return;
  el.innerHTML = STAR.repeat(n);
  if (n) {
    el.setAttribute('role', 'img');
    el.setAttribute('aria-label', n + (n > 1 ? ' stars' : ' star'));
  } else {
    el.removeAttribute('role');
    el.removeAttribute('aria-label');
  }
}
// another copy of the game saved a better record
addEventListener('storage', e => {
  if (e.key !== 'fs_best' && e.key !== 'fs_record') return;
  if (records.reload()) hud();
});
function drawNext() {
  const c = $('nextC'),
    g = c.getContext('2d');
  g.setTransform(2, 0, 0, 2, 0, 0);
  g.clearRect(0, 0, 64, 64);
  icon(g, hand.next, 32, 33, 54, 54, 'normal');
}
function ladder(c) {
  const w = c.clientWidth || 320,
    h = c.clientHeight || 70,
    r2 = window.devicePixelRatio || 1;
  c.width = w * r2;
  c.height = h * r2;
  const g = c.getContext('2d');
  g.scale(r2, r2);
  const hw = i => T[i][1] * shapes.halfWidth(i),
    tot = T.reduce((a, f, i) => a + hw(i) * 2, 0),
    sc = Math.min(
      ((w - 12) / tot) * 1.4,
      (h - 16) / (T[MAX][1] * (shapes.of(MAX).vis[3] - shapes.of(MAX).vis[1]) * 1.12),
    );
  const rr = i => Math.max(5, T[i][1] * sc),
    span = T.reduce((a, f, i) => a + rr(i) * shapes.halfWidth(i) * 2 * (i < MAX ? 0.74 : 1), 0);
  let x = Math.max(6, (w - span) / 2);
  T.forEach((f, i) => {
    const r = rr(i);
    g.save();
    g.translate(x + r * shapes.halfWidth(i), h - r * shapes.below(i) - 4);
    g.globalAlpha = game.over && i > scores.biggest ? 0.35 : 1;
    painter.paint(g, i, r, 'happy', false, 0, 0);
    g.restore();
    x += r * shapes.halfWidth(i) * 2 * 0.74;
  });
}
// the fruit guide: a column beside the jar, smallest at the top, biggest at the bottom; ones you haven't made yet are faded
function drawLegend() {
  ui.legDirty = false;
  const c = $('legC'),
    w = c.clientWidth,
    h = c.clientHeight;
  if (!w || !h) return;
  const r2 = Math.min(3, window.devicePixelRatio || 1);
  c.width = w * r2;
  c.height = h * r2;
  const g = c.getContext('2d');
  g.scale(r2, r2);
  const n = T.length,
    rel = i => 0.52 + (0.48 * i) / (n - 1),
    gap = 4,
    k = Math.min((h - gap * n) / T.reduce((a, f, i) => a + rel(i), 0), w - 6);
  let y = gap / 2;
  for (let i = 0; i < n; i++) {
    const d = rel(i) * k;
    if (i) {
      g.fillStyle = 'rgba(29,43,79,.28)';
      g.beginPath();
      g.moveTo(w / 2 - 3, y - gap / 2 - 1.2);
      g.lineTo(w / 2, y - gap / 2 + 1.2);
      g.lineTo(w / 2 + 3, y - gap / 2 - 1.2);
      g.fill();
    }
    g.save();
    g.globalAlpha = i <= Math.max(2, scores.seen) ? 1 : 0.32;
    icon(g, i, w / 2, y + d / 2, d * 1.06, d * 1.06);
    g.restore();
    y += d + gap;
  }
}
ui.gIcons = null;
function artChanged() {
  ui.gIcons = null;
  ui.legDirty = true;
  storeArt();
  if (typeof hand.next === 'number') {
    drawNext();
    ladder($('lad1'));
  }
}
function guideIcon(t) {
  const c = document.createElement('canvas');
  c.width = c.height = 96;
  const g = c.getContext('2d');
  icon(g, t, 48, 48, 86, 86);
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
    icon(g, BLUE, 80, 82, 116, 116, 'happy');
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
    else loadSheet(STYLES[id]).then(() => stylePreview(id, c));
  }
  return L;
}
const styleId = () => Object.keys(STYLES).find(k => STYLES[k] === art.style);
function styleList() {
  const cur = styleId();
  for (const b of styleRows().children) {
    const on = b.dataset.id === cur;
    b.setAttribute('aria-checked', on);
    b.querySelector('em').textContent = on ? 'Using' : 'Free';
  }
}
function pickStyle(id) {
  if (!owns('fruit', id)) return;
  const was = styleId();
  store.set('fs_style', id);
  useStyle(id);
  reshape();
  styleList();
  storeArt();
  if (id !== was) {
    sfx.picked();
  }
}
function preloadStyles() {
  const cur = art.style.img ? loadSheet(art.style) : Promise.resolve();
  cur
    .then(() => {
      for (const id of shownStyles()) if (STYLES[id].img) loadSheet(STYLES[id]);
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
      if (skinOf(b.dataset.kind).id === b.dataset.id) return;
      useSkin(b.dataset.kind, b.dataset.id);
      storeMarks();
      sfx.picked();
    };
  }
}
function storeMarks() {
  for (const b of $('skList').querySelectorAll('.sk')) {
    const k = b.dataset.kind,
      x = SKINS[k].find(x => x.id === b.dataset.id),
      on = skinOf(k).id === x.id;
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
  hud();
  musicSync();
  $('fScore').textContent = scores.score.toLocaleString();
  $('fBest').textContent = records.score.toLocaleString();
  starRow($('fBestS'), records.stars);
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
    ladder($('lad2'));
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
  layout();
  musicSync();
}

function toWorld(e) {
  return {
    x: (e.clientX - view.OX) / view.S,
    y: (e.clientY - view.OY) / view.S,
  };
}
input.pressing = false;
input.pressArm = false;
input.cancelAim = false;
cv.addEventListener('pointerdown', e => {
  sound.wake();
  if (!game.playing || game.over || game.paused) return;
  const p = toWorld(e);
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
  const p = toWorld(e);
  if (input.pressing) {
    if (p.y >= 0) input.pressArm = true;
    input.cancelAim = input.pressArm && p.y < 0;
  }
  if (e.pointerType === 'mouse' || input.pressing) hand.aimX = p.x;
});
cv.addEventListener('pointerup', e => {
  if (!input.pressing) return;
  const p = toWorld(e);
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
trayEl.addEventListener('scroll', trayFit, { passive: true });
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
    setTimeout(layout, 60);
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

if (window.__FS_TEST__)
  window.__fs = {
    get s() {
      return {
        score: scores.score,
        best: records.score,
        stars: scores.stars,
        bestStars: records.stars,
        recent: [...rewards.recent],
        pw: { ...rewards.pw },
        pending: { ...ui.pending },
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
        page: ui.page,
        jar: jarSkin().id,
        scene: skinOf('scene').id,
        acState: sound.ac ? sound.ac.state : 'none',
        held: hand.held,
        next: hand.next,
        mode: game.mode,
        last: danger.lastDrop,
        cancelling: input.pressing && input.cancelAim,
        shake: shake.amp,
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
      hud();
    },
    T,
    set noMerge(v) {
      game.noMerge = v;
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
      hud();
    },
    setStars: n => {
      scores.stars = n;
      hud();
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
// ?style=classic picks a style for this visit; otherwise the one chosen before, or Cartoon
// a saved choice that is no longer offered (Classic, say) goes back to the default
{
  const saved = store.get('fs_style', '');
  useStyle(
    new URLSearchParams(location.search).get('style') || (STYLES[saved] && !STYLES[saved].hidden ? saved : 'cartoon'),
  );
}
storeArt();
game.newGame();
layout();
requestAnimationFrame(frame);
preloadStyles();
(document.fonts ? document.fonts.ready : Promise.resolve()).then(() => {
  layout();
  replay.bg = null;
  ladder($('lad1'));
  drawNext();
});
setTimeout(() => ladder($('lad1')), 300);
