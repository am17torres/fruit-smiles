// The heads-up display around the jar: the score, the best and the stars; the power-up tray (counts, the Blender and
// Fruit Party, Undo) and its meter, with earned power-ups flying in; the next fruit; the row of fruit sizes on the
// cards; and the fruit ladder beside the jar (the fruit dealt, and how far the smallest dealt has climbed). refresh()
// brings the tray and scores up to date with the game.

import { MAX, T } from '../content/fruits.js';
import { PW } from '../content/powerups.js';
import { $ } from '../core/dom.js';
import { clamp } from '../core/math.js';

// a Mega splash's star flies from the splash up to its place beside the score, and pops in there with a chime
export const STAR =
  '<svg viewBox="0 0 24 24"><path d="M12 2.4l2.95 6.2 6.75.8-5 4.6 1.35 6.7L12 17.3l-6.05 3.4 1.35-6.7-5-4.6 6.75-.8z" fill="#ffc83d" stroke="#c98200" stroke-width="1.5" stroke-linejoin="round"/></svg>';
export const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
// what the hint says while a power-up waits for a tap on a fruit
const HINT = {
  pop: 'Tap a fruit to pop it',
  grow: 'Tap a fruit to grow it',
  magnet: 'Tap a fruit to pull in its twin',
};

const mDim = () => (document.documentElement.classList.contains('side') ? 'height' : 'width');

export class Hud {
  pending = {}; // power-ups earned and still flying to their buttons, by key: their counts don't show them yet
  legDirty = true; // the legend is to be drawn again, next frame
  #meterBusy = false; // the meter is showing an award (it fills, empties, and a badge pops)
  #flights = 0; // earned power-ups in flight to the tray
  #specialAt = -9; // game time a special power-up (the Blender, Fruit Party) last arrived in the tray
  #game;
  #view;
  #painter;
  #shapes;
  #sfx;

  // game: what it shows; view: the layout (for a star's flight from the jar); painter, shapes: the fruit icons; sfx: the
  // sounds of power-ups and stars arriving
  constructor({ game, view, painter, shapes, sfx }) {
    this.#game = game;
    this.#view = view;
    this.#painter = painter;
    this.#shapes = shapes;
    this.#sfx = sfx;
  }

  // shows what the game tells it (see the list of events in game/game.js)
  listen(events) {
    events
      .on('changed', () => this.refresh())
      .on('handChanged', () => this.drawNext())
      .on('seen', () => {
        this.legDirty = true;
      })
      .on('climbed', () => {
        this.legDirty = true;
      })
      .on('starWon', (x, y) => this.flyStar(x, y))
      .on('rewarded', ks => this.award(ks))
      .on('unlocked', k => this.#unlocked(k))
      .on('mode', m => this.#mode(m))
      .on('newGame', () => {
        this.legDirty = true;
        this.pending = {};
      })
      .on('restored', () => {
        this.legDirty = true;
      })
      .on('undone', () => {
        this.legDirty = true;
        this.pending = {};
      });
    return this;
  }

  // a special power-up (k: 'blend' or 'party') arrives with a flourish at the front of the tray
  #unlocked(k) {
    this.#specialAt = this.#game.clock.time;
    const el = $(k === 'blend' ? 'blendB' : 'partyB');
    el.hidden = false;
    this.trayFit();
    $('tray').scrollTo({ left: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
    el.classList.remove('new');
    void el.offsetWidth;
    el.classList.add('new');
  }

  // a power-up that needs a fruit tapped is waiting for one (m: 'pop', 'grow' or 'magnet'), or no longer is (m: '')
  #mode(m) {
    $('hint').textContent = HINT[m] || HINT.pop;
    $('hint').style.display = m ? 'block' : 'none';
    this.refresh();
  }

  // the fruit's style changed: the legend, Next and the ladder are drawn again
  restyle() {
    this.legDirty = true;
    if (typeof this.#game.hand.next === 'number') {
      this.drawNext();
      this.ladder($('lad1'));
    }
  }

  // the power-up buttons, at the end of the tray (after Undo, the Blender and Fruit Party); then every icon's artwork
  // centred in its box, so each sits on the same line whatever its shape
  buildTray() {
    $('tray').insertAdjacentHTML(
      'beforeend',
      PW.map(
        ([k, l, ic]) =>
          `<button class="pw" id="p_${k}" data-k="${k}" aria-label="${l}">${ic}<span>${l}</span><b>0</b></button>`,
      ).join(''),
    );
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
  }

  // the layout changed: everything drawn or measured to its size is redone
  fitted() {
    this.legDirty = true;
    this.drawNext();
    if ($('lad1').clientWidth) this.ladder($('lad1')); // (not while the start card is hidden)
    this.trayFit();
    this.refresh();
  }

  refresh() {
    const game = this.#game,
      scores = this.#game.scores,
      records = this.#game.records,
      hand = this.#game.hand,
      rewards = this.#game.rewards,
      undoHistory = this.#game.undoHistory;
    this.meter();
    const st = scores.score.toLocaleString();
    $('score').textContent = st;
    $('best').textContent = records.score.toLocaleString();
    this.starRow($('curS'), scores.stars);
    this.starRow($('bestS'), records.stars);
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
      b.querySelector('b').textContent = Math.max(0, n - (this.pending[b.dataset.k] || 0));
      b.classList.toggle('incoming', n > 0 && n <= (this.pending[b.dataset.k] || 0) && !on);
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
      this.trayFit();
      if (at0) {
        tr.scrollLeft = 0;
        this.trayFit();
      }
    }
    if ((!had && !bb.hidden) || (!hadP && !pb.hidden))
      tr.scrollTo({ left: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
  }

  meter() {
    const scores = this.#game.scores,
      rewards = this.#game.rewards;
    const left = Math.max(0, rewards.nextPower - scores.score),
      n = left.toLocaleString();
    $('mText').textContent =
      $('meter').clientWidth < 270 ? n + ' to go' : n + (left === 1 ? ' point' : ' points') + ' to the next power-up';
    if (this.#meterBusy) return;
    const p = clamp((scores.score - rewards.powerFrom) / Math.max(1, rewards.nextPower - rewards.powerFrom), 0, 1);
    $('mFill').style[mDim()] = p * 100 + '%';
    $('meter').classList.toggle('near', p > 0.8);
    $('meter').setAttribute('aria-valuenow', Math.round(p * 100));
  }

  award(ks) {
    const sfx = this.#sfx;
    const d = mDim();
    this.#meterBusy = true;
    const f = $('mFill'),
      m = $('meter'),
      bd = $('mBadge');
    m.classList.remove('near');
    for (const k of ks) this.pending[k] = (this.pending[k] || 0) + 1;
    this.refresh();
    f.style.transition = d + ' .2s ease-out';
    f.style[d] = '100%';
    m.classList.add('full');
    sfx.meterFull();
    setTimeout(() => {
      bd.classList.remove('got');
      void bd.offsetWidth;
      bd.classList.add('got');
      ks.forEach((k, i) => setTimeout(() => this.#fly(k), i * 120));
      f.style.transition = d + ' .4s ease-in';
      f.style[d] = '0';
      m.classList.remove('full');
    }, 220);
    setTimeout(() => {
      f.style.transition = '';
      this.#meterBusy = false;
      this.meter();
    }, 700);
    setTimeout(() => bd.classList.remove('got'), 850);
  }

  // the earned icon arcs from the gift box into its button: about half a second, never blocks play
  #fly(k) {
    const sfx = this.#sfx,
      clock = this.#game.clock;
    const btn = $(k === 'undo' ? 'pUndo' : 'p_' + k),
      svg = btn.querySelector('svg');
    this.#flights++;
    const land = () => {
      this.pending[k] = Math.max(0, (this.pending[k] || 0) - 1);
      if (!--this.#flights && clock.time - this.#specialAt < 6)
        $('tray').scrollTo({
          left: 0,
          behavior: reduceMotion ? 'auto' : 'smooth',
        });
      this.refresh();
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

  flyStar(wx, wy) {
    const view = this.#view,
      sfx = this.#sfx,
      scores = this.#game.scores;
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

  // stars beside a label: redrawn only when the count changes, so a star still arriving keeps its place
  starRow(el, n) {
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

  drawNext() {
    const painter = this.#painter,
      hand = this.#game.hand;
    const c = $('nextC'),
      g = c.getContext('2d');
    g.setTransform(2, 0, 0, 2, 0, 0);
    g.clearRect(0, 0, 64, 64);
    painter.icon(g, hand.next, 32, 33, 54, 54, 'normal');
  }

  ladder(c) {
    const game = this.#game,
      painter = this.#painter,
      shapes = this.#shapes,
      scores = this.#game.scores;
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

  // The fruit column beside the jar: the fruit ladder, smallest at the top, biggest at the bottom. The fruit you can be
  // dealt sit on a bright band. Its top edge is the climb (game/climb.js): it slides down through the smallest fruit as
  // that fruit goes out of the deal; a fruit gone from it is grey and asleep. Fruit you haven't made yet this game are
  // faded too.
  drawLegend() {
    const painter = this.#painter,
      { scores, climb, hand } = this.#game;
    this.legDirty = false;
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
    // each fruit's place down the column (the top of it) and its size; edge(i) is the line between fruit i-1 and i
    const at = [],
      size = [];
    let y = gap / 2;
    for (let i = 0; i < n; i++) {
      at[i] = y;
      size[i] = rel(i) * k;
      y += size[i] + gap;
    }
    const edge = i => (i < n ? at[i] : y) - gap / 2;
    // the band of fruit dealt, from the climb's floor (part way through the fruit going out) to the biggest dealt
    const floor = climb.floor,
      f0 = Math.floor(floor),
      out = floor - f0,
      top = hand.top,
      y0 = edge(f0) + (edge(f0 + 1) - edge(f0)) * out,
      y1 = edge(top + 1);
    g.fillStyle = 'rgba(255,255,255,.85)';
    g.beginPath();
    g.roundRect(2, y0 + 1, w - 4, y1 - y0 - 2, Math.min((w - 4) / 2, 12));
    g.fill();
    for (let i = 0; i < n; i++) {
      const d = size[i],
        gone = i < f0 ? 1 : i === f0 ? out : 0;
      if (i) {
        g.fillStyle = 'rgba(29,43,79,.28)';
        g.beginPath();
        g.moveTo(w / 2 - 3, at[i] - gap / 2 - 1.2);
        g.lineTo(w / 2, at[i] - gap / 2 + 1.2);
        g.lineTo(w / 2 + 3, at[i] - gap / 2 - 1.2);
        g.fill();
      }
      g.save();
      g.globalAlpha = gone ? 1 - 0.6 * gone : i <= Math.max(2, scores.seen) ? 1 : 0.32;
      if (gone) g.filter = `grayscale(${gone})`;
      painter.icon(g, i, w / 2, at[i] + d / 2, d * 1.06, d * 1.06, gone === 1 ? 'sleep' : 'happy');
      g.restore();
    }
  }

  // the tray shows what you hold, Blender first; empty slots keep its shape until five columns are filled
  trayFit() {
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
}
