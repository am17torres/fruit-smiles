// Instant replay: the last five seconds of play, kept as small pictures of the jar (15 a second), each with the score
// and a badge for any power-up used; a dialog that plays them on a loop; and saving them as an animated GIF or WebP
// (src/replay/gif.js, webp.js), through the viewer's downloads capability or the browser's own.

import { PNAME, PW } from '../content/powerups.js';
import { $ } from '../core/dom.js';
import { HEAD, JH, JW } from '../physics/units.js';
import { encodeGif } from './gif.js';
import { encodeWebp } from './webp.js';

// ---------- instant replay ----------
// While you play, a small copy of the jar is kept 15 times a second for the last 5 seconds of play (game time, so a
// pause doesn't eat into it). The camera button, or Save replay at game over, turns those frames into a looping GIF,
// or a WebP where the browser can make one, and offers the file to save or share.
export const CLIP_SEC = 5,
  CLIP_FPS = 15,
  CLIP_HOLD = 0.5,
  CLIP_MIN = 8,
  CL_W = 240,
  CL_X0 = -40,
  CL_Y0 = -HEAD - 6,
  CL_K = CL_W / (JW - 2 * CL_X0),
  CL_JH = Math.round((JH + 40 - CL_Y0) * CL_K),
  CL_FOOT = 34,
  CL_H = CL_JH + CL_FOOT;
export const canWebp = (() => {
  try {
    const c = document.createElement('canvas');
    c.width = c.height = 1;
    return c.toDataURL('image/webp').startsWith('data:image/webp');
  } catch (e) {
    return false;
  }
})();
// saving a file goes through the viewer (in the Claude app on a phone that is the share sheet); null where it can't
// on a plain web page of its own (such as GitHub Pages) the browser saves the file itself: the share sheet on a phone, a download elsewhere.
// Inside Claude's viewer (a frame, with window.claude) only the downloads capability can save.
const plainPage = !window.claude && window.top === window;
const plainSaver = {
  async save({ filename, data }) {
    const file = new File([data], filename, { type: data.type });
    if (matchMedia('(pointer:coarse)').matches && navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file] });
        return { status: 'shared' };
      } catch (e) {
        const n = e && e.name;
        if (n === 'AbortError' || n === 'NotAllowedError')
          throw Object.assign(new Error(n), {
            code: n === 'AbortError' ? 'declined' : 'needs_tap',
          });
      }
    }
    const a = document.createElement('a'),
      u = URL.createObjectURL(data);
    a.href = u;
    a.download = filename;
    a.hidden = true;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 60000);
    return { status: 'saved' };
  },
};
function cssColor(v) {
  const e = document.createElement('i');
  e.style.color = `var(${v})`;
  document.body.appendChild(e);
  const c = getComputedStyle(e).color;
  e.remove();
  return c;
}
// a power-up used while recording gets a badge in the replay: its icon and name pop in at the top left (clear of
// the fruit you're holding, most of the time), hold,
// then fade. Badges used close together stack, up to three.
export const BADGE = 1.8,
  BFONT = '700 16px Fredoka,system-ui,sans-serif',
  BNAME = { ...PNAME, blend: 'Blender', party: 'Fruit Party' },
  clipIcons = {},
  bctx = document.createElement('canvas').getContext('2d');

export class InstantReplay {
  frames = []; // the last few seconds, oldest first: { c (a canvas), g (its context), t (game time), score }
  pool = []; // frames dropped off the front, their canvases kept to draw new frames on
  events = []; // power-ups used while recording, for their badges: { k, t, slot (stacked 0-2), end (taken back at) }
  bg = null; // the backdrop, drawn once (again after the scene or the theme changes)
  ver = 0; // goes up whenever the frames change
  cost = 0; // time spent grabbing frames (ms), and how many: the cost per frame, for the tests
  grabs = 0;
  overT = 0; // game time the game ended (it records a moment past that)
  open = false; // the dialog is showing
  busy = false; // a file is being made or saved
  from = ''; // where the dialog was opened from: 'play' or 'over'
  shown = []; // the frames the dialog shows, as they were when it opened
  shownVer = -1;
  files = {}; // the files made of them, by format: { ver, blob }
  made = 0; // files made
  raf = 0; // the dialog's animation frame
  url = ''; // the object URL of the file shown
  dl = undefined; // how a file is saved: the viewer's downloads capability, the browser's (plainSaver), or null if it can't be; undefined until known
  ret; // what had focus before the dialog opened
  #game;
  #view;
  #canvas;
  #pause;
  #resume;

  // game: the Game; view: the layout (where the jar is on the screen); canvas: the screen's canvas, which each frame is
  // copied from; pause(), resume(): play stops while the dialog shows, if it's opened during play
  constructor({ game, view, canvas, pause, resume }) {
    this.#game = game;
    this.#view = view;
    this.#canvas = canvas;
    this.#pause = pause;
    this.#resume = resume;
    $('clipC').width = CL_W;
    $('clipC').height = CL_H;
    (async () => {
      let d = null;
      try {
        const c = window.claude;
        d = c && typeof c.use === 'function' ? await c.use('downloads') : null;
      } catch (e) {
        d = null;
      }
      this.dl = d || (plainPage ? plainSaver : null);
      this.#refresh();
    })();
    // the backdrop is the page's: drawn again when the colours change
    try {
      matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
        this.bg = null;
      });
    } catch (e) {}
    new MutationObserver(() => {
      this.bg = null;
    }).observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme', 'data-scene', 'class'],
    });
    // each badge's icon as an image, from the button it lives on (power-up tray, Undo, Blender)
    for (const [k, sel] of [
      ...PW.map(([k]) => [k, '#p_' + k + ' svg']),
      ['undo', '#pUndo svg'],
      ['blend', '#blendB svg'],
      ['party', '#partyB svg'],
    ]) {
      const sv = document.querySelector(sel);
      if (!sv) continue;
      const c = sv.cloneNode(true);
      c.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      c.setAttribute('width', '48');
      c.setAttribute('height', '48');
      c.setAttribute('style', 'color:#1d2b4f');
      const im = new Image();
      im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(c));
      clipIcons[k] = im;
    }
    this.#refresh();
  }

  // what the page shows behind the jar (sky, hills, picnic cloth), with a strip along the bottom for the name and score
  #backdrop() {
    const c = document.createElement('canvas');
    c.width = CL_W;
    c.height = CL_H;
    const g = c.getContext('2d'),
      fy = Math.round((JH + 8 - CL_Y0) * CL_K);
    const sky = g.createLinearGradient(0, 0, 0, fy);
    sky.addColorStop(0, cssColor('--sky1'));
    sky.addColorStop(0.75, cssColor('--sky2'));
    g.fillStyle = sky;
    g.fillRect(0, 0, CL_W, fy);
    const hh = Math.round(CL_JH * 0.3);
    g.save();
    g.translate(-CL_W * 0.2, fy - hh);
    g.scale(CL_W / 700, hh / 260);
    g.fillStyle = cssColor('--h1');
    g.fill(new Path2D('M0 120C180 30 380 40 560 110S920 20 1200 90V260H0Z'));
    g.fillStyle = cssColor('--h2');
    g.fill(new Path2D('M0 190C220 110 470 150 660 185S1010 120 1200 170V260H0Z'));
    g.restore();
    g.fillStyle = cssColor('--cloth');
    g.fillRect(0, fy, CL_W, CL_JH - fy);
    g.fillStyle = cssColor('--check');
    for (let x = 0; x < CL_W; x += 24) g.fillRect(x, fy, 12, CL_JH - fy);
    for (let y = fy; y < CL_JH; y += 24) g.fillRect(0, y, CL_W, Math.min(12, CL_JH - y));
    g.fillStyle = '#fff';
    g.fillRect(0, CL_JH, CL_W, CL_FOOT);
    g.fillStyle = 'rgba(29,43,79,.12)';
    g.fillRect(0, CL_JH, CL_W, 2);
    g.font = '700 18px Fredoka,system-ui,sans-serif';
    g.textBaseline = 'middle';
    g.textAlign = 'left';
    const y = CL_JH + CL_FOOT / 2 + 1;
    g.fillStyle = '#ff4d6d';
    g.fillText('Fruit', 12, y);
    g.fillStyle = '#ff9a26';
    g.fillText('Smiles', 12 + g.measureText('Fruit ').width, y);
    return c;
  }

  // after each drawn frame: keep a copy of the jar's part of the screen, at most 15 a second, the last 5 seconds' worth
  grab() {
    const game = this.#game,
      view = this.#view,
      cv = this.#canvas,
      clock = this.#game.clock,
      scores = this.#game.scores;
    if (!game.playing || game.paused || this.open || (game.over && clock.time - this.overT > 1.2)) return;
    const lastF = this.frames[this.frames.length - 1];
    if (lastF && clock.time - lastF.t < 1 / CLIP_FPS - 0.002) return;
    const t0 = performance.now();
    while (this.frames.length && this.frames[0].t <= clock.time - CLIP_SEC) this.pool.push(this.frames.shift());
    let f = this.pool.pop();
    if (!f) {
      const c = document.createElement('canvas');
      c.width = CL_W;
      c.height = CL_H;
      f = { c, g: c.getContext('2d') };
    }
    if (!this.bg) this.bg = this.#backdrop();
    const g = f.g;
    g.drawImage(this.bg, 0, 0);
    // the source stays inside the screen's canvas: Safari draws nothing for a rectangle that runs off it
    let sx = view.dpr * (view.OX + CL_X0 * view.S),
      sy = view.dpr * (view.OY + CL_Y0 * view.S),
      sw = (view.dpr * view.S * CL_W) / CL_K,
      sh = (view.dpr * view.S * CL_JH) / CL_K,
      dx = 0,
      dy = 0,
      dw = CL_W,
      dh = CL_JH;
    const kx = dw / sw,
      ky = dh / sh;
    if (sx < 0) {
      dx -= sx * kx;
      dw += sx * kx;
      sw += sx;
      sx = 0;
    }
    if (sy < 0) {
      dy -= sy * ky;
      dh += sy * ky;
      sh += sy;
      sy = 0;
    }
    if (sx + sw > cv.width) {
      const o = sx + sw - cv.width;
      sw -= o;
      dw -= o * kx;
    }
    if (sy + sh > cv.height) {
      const o = sy + sh - cv.height;
      sh -= o;
      dh -= o * ky;
    }
    if (sw > 1 && sh > 1) g.drawImage(cv, sx, sy, sw, sh, dx, dy, dw, dh);
    g.font = '700 18px Fredoka,system-ui,sans-serif';
    g.textAlign = 'right';
    g.textBaseline = 'middle';
    g.fillStyle = '#1d2b4f';
    g.fillText(scores.score.toLocaleString(), CL_W - 12, CL_JH + CL_FOOT / 2 + 1);
    for (const e of this.events) {
      const a = clock.time - e.t;
      if (a >= 0 && a < BADGE && !(e.end && clock.time - e.end >= 0.25)) this.#badge(g, e, a);
    }
    f.t = clock.time;
    f.score = scores.score;
    this.frames.push(f);
    this.ver++;
    this.cost += performance.now() - t0;
    this.grabs++;
    if (this.frames.length === CLIP_MIN) this.#refresh();
  }

  // a power-up used, or given back, shows in the clip as a badge (see power, powerBack)
  listen(events) {
    events.on('powerUsed', k => this.power(k)).on('powerReturned', k => this.powerBack(k));
    return this;
  }

  power(k) {
    const clock = this.#game.clock;
    const used = new Set(this.events.filter(e => clock.time - e.t < BADGE && !e.end).map(e => e.slot));
    let slot = 0;
    while (used.has(slot) && slot < 2) slot++;
    this.events.push({ k, t: clock.time, slot, end: 0 });
  }

  // a Rainbow taken back before it drops wasn't used after all: its badge goes
  powerBack(k) {
    const clock = this.#game.clock;
    for (const e of this.events) if (e.k === k && !e.end && clock.time - e.t < BADGE) e.end = clock.time;
  }

  badgeBox(e) {
    bctx.font = BFONT;
    const w = Math.round(8 + 22 + 6 + bctx.measureText(BNAME[e.k]).width + 12),
      h = 32;
    return { x: 10, y: 8 + e.slot * 38, w, h };
  }

  #badge(g, e, a) {
    const clock = this.#game.clock;
    const b = this.badgeBox(e),
      k = Math.min(1, a / 0.4),
      f = 1 + 2.70158 * (k - 1) ** 3 + 1.70158 * (k - 1) ** 2,
      s = 0.4 + 0.6 * f;
    const al =
      Math.min(1, a / 0.12) *
      (a > BADGE - 0.35 ? (BADGE - a) / 0.35 : 1) *
      (e.end ? Math.max(0, 1 - (clock.time - e.end) / 0.25) : 1);
    if (al <= 0) return;
    g.save();
    g.globalAlpha = al;
    g.translate(b.x + b.w / 2, b.y + b.h / 2);
    g.scale(s, s);
    g.translate(-b.w / 2, -b.h / 2);
    g.fillStyle = 'rgba(0,40,60,.25)';
    g.beginPath();
    g.roundRect(0, 3, b.w, b.h, b.h / 2);
    g.fill();
    g.fillStyle = '#fff';
    g.beginPath();
    g.roundRect(0, 0, b.w, b.h, b.h / 2);
    g.fill();
    const im = clipIcons[e.k];
    if (im && im.complete && im.naturalWidth) g.drawImage(im, 8, 5, 22, 22);
    g.font = BFONT;
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.fillStyle = '#1d2b4f';
    g.fillText(BNAME[e.k], 36, b.h / 2 + 1);
    g.restore();
  }

  clear() {
    this.pool.push(...this.frames);
    this.frames = [];
    this.events = [];
    this.ver++;
    this.#refresh();
  }

  #refresh() {
    const ok = this.frames.length >= CLIP_MIN;
    $('clipB').disabled = !ok;
    $('oClip').hidden = !ok;
    this.#labels();
  }

  #labels() {
    const v = this.dl ? 'Save' : 'Make';
    $('clipGif').textContent = v + ' GIF';
    $('clipWebp').textContent = v + ' WebP';
    $('clipGif').disabled = $('clipWebp').disabled = this.busy;
    $('clipWebp').hidden = !canWebp;
    $('clipBtns').classList.toggle('one', !canWebp);
  }

  #say(t) {
    $('clipMsg').textContent = t;
  }

  // when each frame starts (seconds from the first) and how long the clip runs: the last frame lingers a moment
  #times(fr) {
    const t = fr.map(f => f.t - fr[0].t);
    return { t, end: t[t.length - 1] + 1 / CLIP_FPS + CLIP_HOLD };
  }

  #durations(fr) {
    const { t, end } = this.#times(fr);
    return t.map((x, i) => (i + 1 < t.length ? t[i + 1] : end) - x);
  }

  // the dialog: the replay on a loop, and buttons to save it as a GIF or a WebP
  openDialog(from) {
    if (this.open || this.frames.length < CLIP_MIN) return;
    this.open = true;
    this.from = from;
    if (from === 'play') this.#pause();
    this.shown = this.frames.slice();
    this.shownVer = this.ver;
    this.#say('');
    this.#preview(null);
    this.#labels();
    $('clip').hidden = false;
    this.ret = document.activeElement;
    $('clip').querySelector('.card').focus({ preventScroll: true });
    const { t, end } = this.#times(this.shown),
      g = $('clipC').getContext('2d'),
      t0 = performance.now();
    let cur = -1;
    const tick = now => {
      if (!this.open) return;
      const e = ((now - t0) / 1000) % end;
      let i = 0;
      while (i + 1 < t.length && t[i + 1] <= e) i++;
      if (i !== cur) {
        g.drawImage(this.shown[i].c, 0, 0);
        cur = i;
      }
      this.raf = requestAnimationFrame(tick);
    };
    tick(t0);
  }

  closeDialog() {
    if (!this.open) return;
    this.open = false;
    cancelAnimationFrame(this.raf);
    $('clip').hidden = true;
    if (this.ret && this.ret.focus) this.ret.focus({ preventScroll: true });
    if (this.from === 'play') this.#resume();
  }

  // the preview becomes the file itself once it's made, so what you see is what you send (and can be pressed and held)
  #preview(blob) {
    if (this.url) {
      URL.revokeObjectURL(this.url);
      this.url = '';
    }
    const im = $('clipImg');
    if (blob) {
      this.url = URL.createObjectURL(blob);
      im.src = this.url;
    } else im.removeAttribute('src');
    im.hidden = !blob;
    $('clipC').hidden = !!blob;
  }

  async save(fmt) {
    if (this.busy || !this.open) return;
    const name = fmt === 'gif' ? 'GIF' : 'WebP';
    this.busy = true;
    this.#labels();
    let made = false;
    try {
      let f = this.files[fmt];
      if (!f || f.ver !== this.shownVer) {
        this.#say(`Making your ${name}…`);
        const prog = p => this.#say(`Making your ${name}… ${Math.round(p * 100)}%`);
        const how = { width: CL_W, height: CL_H, durations: this.#durations(this.shown), onProgress: prog },
          blob = fmt === 'gif' ? await encodeGif(this.shown, how) : await encodeWebp(this.shown, how);
        f = this.files[fmt] = { ver: this.shownVer, blob };
        this.made++;
      }
      made = true;
      if (!this.open) return;
      this.#preview(f.blob);
      if (!this.dl) {
        this.#say('Saving files isn’t available here. Press and hold the replay (or right-click it) to keep it.');
        return;
      }
      this.#say('');
      const r = await this.dl.save({
        filename: `fruit-smiles-${this.shown[this.shown.length - 1].score}.${fmt}`,
        data: f.blob,
      });
      this.#say(r && r.status === 'shared' ? 'Shared! Make another any time.' : 'Saved! Now send it to a friend.');
    } catch (e) {
      const c = e && e.code;
      if (!made) this.#say(`Couldn’t make the ${name}.`);
      else {
        this.#say(
          c === 'declined'
            ? 'Not saved.'
            : c === 'needs_tap'
              ? `Your ${name} is ready. Tap Save ${name} again to share it.`
              : c === 'rate_limited'
                ? 'One moment, then try again.'
                : c === 'too_large'
                  ? 'That file is too big to save here.'
                  : c === 'host_unavailable'
                    ? 'This app can’t save files. Open the game in a browser to save your replay.'
                    : 'Couldn’t save it here. Press and hold the replay (or right-click it) to keep it.',
        );
        if (
          c === 'host_unavailable' ||
          c === 'unavailable' ||
          c === 'not_granted' ||
          c === 'capability_disabled' ||
          c === 'capability_removed'
        )
          this.dl = null;
      }
    } finally {
      this.busy = false;
      this.#labels();
    }
  }
}
