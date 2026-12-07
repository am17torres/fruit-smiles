// The layout: where the jar sits on the screen and how big it is (the Viewport), and the boxes round it, on one grid.
// fit() works it all out from the screen's size and safe area; check() redoes it whenever that changes.

import { $ } from '../core/dom.js';
import { HEAD, JH, JW } from '../physics/units.js';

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

// Where the jar is on the screen: W x H the screen in CSS pixels at device pixel ratio dpr; a jar unit is S CSS pixels;
// (OX, OY) is the jar's top-left (its fill line, left wall) on the screen. laidFor: the screen the layout was made for.
export class Viewport {
  W = 0;
  H = 0;
  dpr = 1;
  S = 1;
  OX = 0;
  OY = 0;
  laidFor = '';

  // a pointer event's position in the jar's units
  toWorld(e) {
    return {
      x: (e.clientX - this.OX) / this.S,
      y: (e.clientY - this.OY) / this.S,
    };
  }
}

export class Layout {
  #view;
  #hud;
  #ui;
  #canvas;

  // view: the Viewport it sets; hud: told to fit its boxes to the new layout; ui: the page's state (the legend is to
  // be redrawn); canvas: the game's canvas, sized to the screen
  constructor({ view, hud, ui, canvas }) {
    this.#view = view;
    this.#hud = hud;
    this.#ui = ui;
    this.#canvas = canvas;
  }

  fit() {
    const view = this.#view,
      hud = this.#hud,
      ui = this.#ui,
      cv = this.#canvas;
    const was = [view.W, view.H, view.dpr, view.S, view.OX, view.OY];
    view.laidFor = this.#key();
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
      hud.meter();
    } // the progress fill runs up instead of across on its side
    ui.legDirty = true;
    hud.drawNext();
    hud.trayFit();
    hud.refresh();
  }

  // after a resize, a turn or a change of the visual viewport: lay out again (frame() calls check() too, every frame)
  watch() {
    addEventListener('resize', () => this.fit());
    // after a turn, look again as things settle; check() in every frame catches anything later still
    for (const ev of ['resize', 'orientationchange'])
      addEventListener(ev, () => {
        for (const ms of [100, 300, 800]) setTimeout(() => this.check(), ms);
      });
    if (window.visualViewport) visualViewport.addEventListener('resize', () => this.check());
  }

  check() {
    const view = this.#view;
    if (this.#key() !== view.laidFor) this.fit();
  }

  // A phone that turns can report its new size late, or in steps (iPhone Safari fires resize before the safe-area edges
  // and sometimes the height have settled), so the layout remembers what it was made for and is redone whenever that
  // changes (check(), every frame); a layout that would leave no room for the jar keeps the last good one and tries again.
  #key() {
    const sa = $('safe').getBoundingClientRect();
    return [innerWidth, innerHeight, window.devicePixelRatio, sa.left, sa.right, sa.top, sa.bottom]
      .map(v => Math.round(v * 10))
      .join();
  }
}
