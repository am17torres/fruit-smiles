// How a fruit is painted: in a sprite style, its picture cut from the style's sheet; otherwise drawn in vector, each
// fruit with its own body, markings, leaves and stem. A Rainbow is a spinning colour wheel. Every fruit gets a face,
// whose mood and blink the jar decides. Painted at the origin, radius r, on any canvas (the jar, the HUD, the guide).

import {
  APPLE,
  BLUE,
  COCO,
  DRAGON,
  KIWI,
  LIGHT,
  LIME,
  LOBE,
  ORANGE,
  PINE,
  PLUM,
  PUMP,
  STRAW,
  T,
  WM,
} from '../content/fruits.js';

// ---------- drawing ----------
// the outline of two overlapping circles side by side: centres at (±lr,0), radius lk
function lobePath(g, lr, lk) {
  const b = Math.atan2(Math.sqrt(Math.max(0, lk * lk - lr * lr)), lr);
  g.arc(lr, 0, lk, b - Math.PI, Math.PI - b);
  g.arc(-lr, 0, lk, b, 2 * Math.PI - b);
  g.closePath();
}
// outline of a fruit's body: a two-lobed fruit at its true size, the rest drawn round in a space that fruit() then stretches into the oval
function bodyPath(g, t, r) {
  g.beginPath();
  if (LOBE[t]) {
    lobePath(g, LOBE[t][0] * r, LOBE[t][1] * r);
    return;
  }
  if (t === STRAW) {
    g.moveTo(0, -r * 0.88);
    g.bezierCurveTo(r * 0.55, -r * 1.04, r * 1.04, -r * 0.7, r * 0.99, -r * 0.08);
    g.bezierCurveTo(r * 0.94, r * 0.46, r * 0.42, r * 0.97, 0, r);
    g.bezierCurveTo(-r * 0.42, r * 0.97, -r * 0.94, r * 0.46, -r * 0.99, -r * 0.08);
    g.bezierCurveTo(-r * 1.04, -r * 0.7, -r * 0.55, -r * 1.04, 0, -r * 0.88);
    g.closePath();
    return;
  }
  if (t === PUMP) {
    for (let k = 0; k <= 72; k++) {
      const q = (k / 72) * Math.PI * 2,
        x = Math.cos(q) * r;
      let y = Math.sin(q) * r;
      y +=
        r * 0.1 * Math.exp(-(((q - Math.PI * 1.5) / 0.32) ** 2)) -
        r * 0.05 * Math.exp(-(((q - Math.PI * 0.5) / 0.3) ** 2)); // pumpkin: dimple under the stem
      k ? g.lineTo(x, y) : g.moveTo(x, y);
    }
    g.closePath();
    return;
  }
  g.arc(0, 0, r, 0, 7);
}
// Dragon fruit: eight big leafy scales (bracts) lying flat on the skin, layered like a rosebud: the same pink as the
// skin, outlined by a thin pale edge, turning yellow-green only at the tips, which close into a bud on top.
// One bract is drawn in unit space (base at y=.35, tip at y=-.65) and stretched from its base to its tip.
function bractPath(g, open) {
  g.beginPath();
  g.moveTo(-0.5, 0.35);
  g.bezierCurveTo(-0.62, -0.02, -0.3, -0.34, 0.12, -0.65);
  g.bezierCurveTo(0.02, -0.3, 0.62, -0.04, 0.5, 0.35);
  if (!open) {
    g.quadraticCurveTo(0, 0.52, -0.5, 0.35);
    g.closePath();
  }
}
const BRACTS = [
  // base x,y -> tip x,y (in fruit radii), width, which way the tip curls
  [0, -0.6, 0, -1.2, 0.36, 1],
  [-0.25, -0.5, -0.16, -1.12, 0.42, -1],
  [0.25, -0.5, 0.16, -1.12, 0.42, 1], // the closed bud on top
  [-0.5, 0.05, -0.95, -0.62, 0.5, -1],
  [0.5, 0.05, 0.95, -0.62, 0.5, 1], // a big pair on the sides
  [-0.12, 0.82, 0.22, -0.62, 0.66, 1], // a big one behind the face, leaning, its tip above the eyes
  [-0.42, 0.78, -1, 0.12, 0.46, 1],
  [0.42, 0.78, 1, 0.12, 0.46, -1],
] // a lower pair, tips curling in
  // drawn top to bottom: like real scales, each lower one overlaps the ones above it
  .sort((p, q) => p[1] + p[3] - (q[1] + q[3]));
function dragonBracts(g, r) {
  const gr = g.createLinearGradient(0, 0.35, 0, -0.65);
  gr.addColorStop(0, '#e3308a');
  gr.addColorStop(0.55, '#f45ea8');
  gr.addColorStop(0.8, '#d6e56a');
  gr.addColorStop(1, '#74ba3e');
  for (const [bx, by, tx, ty, w, c] of BRACTS) {
    const dx = (tx - bx) * r,
      dy = (ty - by) * r,
      L = Math.hypot(dx, dy);
    g.save();
    g.translate(bx * r + dx * 0.35, by * r + dy * 0.35);
    g.rotate(Math.atan2(dy, dx) + Math.PI / 2);
    g.scale(w * r * c, L);
    g.fillStyle = gr;
    bractPath(g);
    g.fill();
    bractPath(g, true);
    g.lineJoin = 'round';
    g.strokeStyle = 'rgba(105,0,48,.3)';
    g.lineWidth = 0.09;
    g.stroke();
    g.strokeStyle = 'rgba(255,226,238,.9)';
    g.lineWidth = 0.035;
    g.stroke();
    g.restore();
  }
}
const INK = T.map((f, i) => ([BLUE, PLUM, KIWI, APPLE, DRAGON, COCO, WM, PUMP].includes(i) ? '#14080e' : '#3a1d2b'));
// A leaf from its base at (x,y), pointing along angle rot; bend curls the tip toward the leaf's own right side.
// Pointed at the tip, shaded light to dark across, with a midrib and side veins. tone: [light, dark] greens.
const LEAF = ['#72d562', '#2a8f3c'],
  LEAF2 = ['#3f9e48', '#1c6a2d'];
function leaf(g, x, y, len, wid, rot, bend, tone) {
  tone = tone || LEAF;
  const b = (bend || 0) * len;
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  const gr = g.createLinearGradient(0, -wid, 0, wid);
  gr.addColorStop(0, tone[0]);
  gr.addColorStop(1, tone[1]);
  g.fillStyle = gr;
  g.beginPath();
  g.moveTo(0, 0);
  g.bezierCurveTo(len * 0.28, -wid * 1.3, len * 0.72, b * 0.5 - wid * 1.05, len, b);
  g.bezierCurveTo(len * 0.72, b * 0.5 + wid * 1.05, len * 0.28, wid * 1.3, 0, 0);
  g.fill();
  g.strokeStyle = 'rgba(15,75,30,.5)';
  g.lineCap = 'round';
  g.lineWidth = Math.max(0.6, wid * 0.15);
  g.beginPath();
  g.moveTo(len * 0.04, 0);
  g.bezierCurveTo(len * 0.3, 0, len * 0.7, b * 0.5, len * 0.9, b * 0.88);
  g.stroke();
  g.lineWidth = Math.max(0.45, wid * 0.08);
  g.beginPath();
  for (const f of [0.3, 0.5, 0.7]) {
    const vx = len * f,
      vy = b * (1.5 * f * f - 0.5 * f * f * f);
    g.moveTo(vx, vy);
    g.lineTo(vx + len * 0.14, vy - wid * 0.62);
    g.moveTo(vx, vy);
    g.lineTo(vx + len * 0.14, vy + wid * 0.62);
  }
  g.stroke();
  g.restore();
}
// a short woody stem from (x,y) curving up to (x2,y2)
function stem(g, x, y, x2, y2, w) {
  g.strokeStyle = '#6b4a2a';
  g.lineWidth = w;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(x, y);
  g.quadraticCurveTo(x, y2, x2, y2);
  g.stroke();
}

export class FruitPainter {
  #art;
  #clock;
  #shapes;

  // art: the style in use (render/art-style.js); clock: the game's (faces blink, a Rainbow spins); shapes: each fruit's
  // drawn bounds (for icon)
  constructor({ art, clock, shapes }) {
    this.#art = art;
    this.#clock = clock;
    this.#shapes = shapes;
  }

  // fruit t, stems and leaves and all, as big as fits a w×h box centred on (cx,cy); returns its size
  icon(g, t, cx, cy, w, h, mood) {
    const V = this.#shapes.of(t).vis,
      R = Math.min(w / (V[2] - V[0]), h / (V[3] - V[1]));
    g.save();
    g.translate(cx - (R * (V[0] + V[2])) / 2, cy - (R * (V[1] + V[3])) / 2);
    this.paint(g, t, R, mood || 'happy', false, 0, 0);
    g.restore();
    return R;
  }
  // fruit t's icon as a picture (a data: URL, 96 px square)
  iconURL(t) {
    const c = document.createElement('canvas');
    c.width = c.height = 96;
    const g = c.getContext('2d');
    this.icon(g, t, 48, 48, 86, 86);
    return c.toDataURL();
  }

  // fruit t (-1: a Rainbow) at the origin, radius r: mood is its face ('happy', 'worry'...), blink shuts its eyes,
  // and (lx,ly) is where it looks
  paint(g, t, r, mood, blink, lx, ly) {
    const art = this.#art,
      clock = this.#clock;
    g.lineWidth = Math.max(1.5, r * 0.07);
    if (t < 0) {
      const cg = g.createConicGradient ? g.createConicGradient(clock.time * 2, 0, 0) : null;
      if (cg) {
        ['#ff4d6d', '#ffa23a', '#ffe14a', '#4fd067', '#4cc9f0', '#a77bff', '#ff4d6d'].forEach((c, i) =>
          cg.addColorStop(i / 6, c),
        );
      }
      g.fillStyle = cg || '#ffcd45';
      g.beginPath();
      g.arc(0, 0, r, 0, 7);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,.35)';
      g.beginPath();
      g.arc(0, 0, r * 0.62, 0, 7);
      g.fill();
      this.#face(g, r, 'happy', blink, lx, ly, '#2b1420');
      return;
    }
    // a sprite style: the fruit's picture, its middle on the body's middle, and the face on top
    if (art.sheet) {
      const F = art.style.fruit[t],
        k = r / F.px,
        [x0, y0, w0, h0] = F.src,
        sm = g.imageSmoothingEnabled;
      if (art.style.pixel) g.imageSmoothingEnabled = false;
      g.drawImage(art.sheet, x0, y0, w0, h0, -F.at[0] * k, -F.at[1] * k, w0 * k, h0 * k);
      g.imageSmoothingEnabled = sm;
      g.save();
      g.translate(F.face[0] * r, F.face[1] * r);
      this.#face(g, F.face[2] * r * 0.92, mood, blink, lx, ly, INK[t], t);
      g.restore();
      return;
    }
    const [, , c, d, sx, sy] = T[t],
      L = LOBE[t],
      hx = r * sx,
      hy = r * sy,
      nt = L ? -r * Math.sqrt(L[1] ** 2 - L[0] ** 2) : -hy; // nt: top of the dip between two lobes
    // things behind the body: the pineapple's crown, a fan of long pointed leaves, darker ones at the back
    if (t === PINE) {
      const by = -hy * 0.8;
      for (const [a, l, bk] of [
        [-2.5, 0.46, 1],
        [-0.64, 0.46, 1],
        [-2.12, 0.62, 1],
        [-1.02, 0.62, 1],
        [-1.84, 0.72, 0],
        [-1.3, 0.72, 0],
        [-1.57, 0.8, 0],
      ])
        leaf(
          g,
          (a + 1.57) * r * 0.1,
          by,
          r * l,
          r * 0.1,
          a,
          a < -1.6 ? -0.12 : a > -1.54 ? 0.12 : 0,
          bk ? LEAF2 : ['#62c95a', '#258a3a'],
        );
    }
    // the body: a two-lobed fruit at true size, the rest stretched into its oval
    g.save();
    if (!L) g.scale(sx, sy);
    const gr = g.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r * (L ? sx : 1));
    gr.addColorStop(0, LIGHT[t]);
    gr.addColorStop(0.6, c);
    gr.addColorStop(1, d);
    g.fillStyle = gr;
    bodyPath(g, t, r);
    g.fill();
    g.save();
    bodyPath(g, t, r);
    g.clip();
    if (t === WM) {
      g.strokeStyle = '#17652a';
      g.lineWidth = r * 0.14;
      g.lineCap = 'round';
      for (let k = -3; k <= 3; k++) {
        if (!k) continue;
        g.beginPath();
        g.moveTo(-r * 1.05, 0);
        for (let x = -r; x <= r; x += r / 9) {
          const w = Math.sqrt(Math.max(0, 1 - (x / r) ** 2));
          g.lineTo(x, k * r * 0.27 * w + ((((x / r) * 9) | 0) % 2 ? r * 0.035 : -r * 0.035) * w);
        }
        g.lineTo(r * 1.05, 0);
        g.stroke();
      }
    }
    if (t === PINE) {
      g.strokeStyle = 'rgba(150,85,0,.35)';
      g.lineWidth = r * 0.045;
      for (let k = -4; k <= 4; k++) {
        g.beginPath();
        g.moveTo(k * r * 0.4 - r, -r);
        g.lineTo(k * r * 0.4 + r, r);
        g.moveTo(k * r * 0.4 + r, -r);
        g.lineTo(k * r * 0.4 - r, r);
        g.stroke();
      }
    }
    if (t === STRAW) {
      g.fillStyle = '#fff3a0';
      for (let k = 0; k < 14; k++) {
        const q = k * 2.4,
          m = 0.3 + (k % 3) * 0.2;
        g.beginPath();
        g.ellipse(Math.cos(q) * r * m, Math.sin(q) * r * m * 0.9 + r * 0.12, r * 0.035, r * 0.06, q, 0, 7);
        g.fill();
      }
    }
    if (t === COCO) {
      g.fillStyle = 'rgba(255,220,180,.2)';
      for (let k = 0; k < 30; k++) {
        const q = k * 1.7,
          m = ((k % 5) / 5) * 0.9;
        g.save();
        g.translate(Math.cos(q) * r * m, Math.sin(q) * r * m);
        g.rotate(q);
        g.fillRect(0, 0, r * 0.1, r * 0.022);
        g.restore();
      }
    }
    if (t === LIME) {
      g.fillStyle = 'rgba(40,90,0,.18)';
      for (let k = 0; k < 18; k++) {
        const q = k * 2.2,
          m = 0.3 + (k % 4) * 0.18;
        g.beginPath();
        g.arc(Math.cos(q) * r * m, Math.sin(q) * r * m, r * 0.025, 0, 7);
        g.fill();
      }
    }
    if (t === ORANGE) {
      g.fillStyle = 'rgba(170,70,0,.2)';
      for (let k = 0; k < 20; k++) {
        const q = k * 2.2,
          m = 0.3 + (k % 4) * 0.18;
        g.beginPath();
        g.arc(Math.cos(q) * r * m, Math.sin(q) * r * m, r * 0.025, 0, 7);
        g.fill();
      }
    }
    // plum: the crease where its two lobes meet, and a pale waxy bloom
    if (t === PLUM) {
      g.strokeStyle = 'rgba(60,20,120,.42)';
      g.lineWidth = r * 0.05;
      g.beginPath();
      g.moveTo(0, nt);
      g.quadraticCurveTo(r * 0.12, 0, 0, -nt);
      g.stroke();
      g.fillStyle = 'rgba(220,210,255,.22)';
      g.beginPath();
      g.ellipse(r * 0.4, r * 0.32, r * 0.42, r * 0.3, 0.4, 0, 7);
      g.fill();
    }
    // apple: a shadowy hollow round the stem and a few pale freckles
    if (t === APPLE) {
      g.fillStyle = 'rgba(60,0,10,.32)';
      g.beginPath();
      g.ellipse(0, nt + r * 0.04, r * 0.2, r * 0.08, 0, 0, 7);
      g.fill();
      g.fillStyle = 'rgba(255,215,190,.28)';
      for (let k = 0; k < 16; k++) {
        const q = k * 2.4,
          m = 0.35 + (k % 4) * 0.17;
        g.beginPath();
        g.arc(Math.cos(q) * r * m * 1.15, Math.sin(q) * r * m * 0.8, r * 0.018, 0, 7);
        g.fill();
      }
    }
    // kiwi: fuzzy all over
    if (t === KIWI) {
      g.lineCap = 'round';
      g.lineWidth = Math.max(0.6, r * 0.022);
      for (let k = 0; k < 80; k++) {
        const q = k * 2.39996,
          m = Math.sqrt((k + 0.5) / 80) * 1.02,
          x = Math.cos(q) * r * m,
          y = Math.sin(q) * r * m,
          a2 = q * 3.1;
        g.strokeStyle = k % 3 ? 'rgba(70,45,10,.3)' : 'rgba(255,235,180,.24)';
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + Math.cos(a2) * r * 0.07, y + Math.sin(a2) * r * 0.07);
        g.stroke();
      }
    }
    if (t === PUMP) {
      g.strokeStyle = 'rgba(130,35,0,.38)';
      g.lineWidth = r * 0.05;
      for (const k of [0.28, 0.62]) {
        g.beginPath();
        g.ellipse(0, r * 0.02, r * k, r * 1.02, 0, 0, 7);
        g.stroke();
      }
    }
    g.restore();
    if (t === DRAGON) dragonBracts(g, r);
    g.fillStyle = 'rgba(255,255,255,.55)';
    g.beginPath();
    g.ellipse(-r * 0.42, -r * 0.45, r * 0.2, r * 0.11, -0.7, 0, 7);
    g.fill();
    g.restore();
    // on top
    // strawberry: a leafy green cap, the sepals spreading over its shoulders, and a little stem
    if (t === STRAW) {
      const cy = -hy * 0.84;
      for (const [a, l, bk] of [
        [-0.62, 0.62, 1],
        [0.1, 0.88, 1],
        [-0.24, 1, 0],
        [0.36, 0.92, 0],
      ])
        for (const sd of [-1, 1])
          leaf(g, 0, cy, r * 0.5 * l, r * 0.15, sd > 0 ? a : Math.PI - a, sd * 0.14, bk ? LEAF2 : LEAF);
      g.strokeStyle = '#3d8a35';
      g.lineWidth = r * 0.09;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(0, cy);
      g.quadraticCurveTo(-r * 0.02, cy - r * 0.2, r * 0.08, cy - r * 0.3);
      g.stroke();
    }
    if (t === BLUE) {
      g.fillStyle = d;
      g.beginPath();
      for (let k = 0; k < 5; k++) {
        const q = k * 1.2566 - 1.57;
        g.lineTo(Math.cos(q) * r * 0.28, -r * 0.82 + Math.sin(q) * r * 0.18);
      }
      g.fill();
    }
    if (t === LIME) {
      g.fillStyle = 'rgba(75,110,20,.6)';
      g.beginPath();
      g.ellipse(-hx * 0.9, 0, r * 0.045, r * 0.06, 0, 0, 7);
      g.fill();
    }
    if (t === ORANGE || t === PLUM) {
      stem(g, 0, nt * 0.96, -r * 0.05, nt - r * 0.2, r * 0.07);
      leaf(g, r * 0.02, nt * 1.02, r * 0.5, r * 0.15, -0.5, 0.1);
    }
    if (t === APPLE) {
      stem(g, 0, nt + r * 0.05, r * 0.1, nt - r * 0.28, r * 0.085);
      leaf(g, r * 0.05, nt - r * 0.12, r * 0.52, r * 0.17, -0.38, 0.1);
    }
    if (t === KIWI) {
      g.fillStyle = '#4a3a12';
      g.beginPath();
      g.ellipse(-hx * 0.985, 0, r * 0.045, r * 0.07, 0, 0, 7);
      g.fill();
    }
    if (t === PUMP) {
      leaf(g, -r * 0.06, -hy * 0.86, r * 0.46, r * 0.18, -2.55, -0.14);
      g.fillStyle = '#6b8a2a';
      g.beginPath();
      g.moveTo(-r * 0.09, -hy * 0.8);
      g.lineTo(-r * 0.07, -hy * 1.08);
      g.quadraticCurveTo(r * 0.06, -hy * 1.16, r * 0.15, -hy * 1.06);
      g.lineTo(r * 0.09, -hy * 0.8);
      g.closePath();
      g.fill();
      g.strokeStyle = '#4f8a2a';
      g.lineWidth = r * 0.035;
      g.beginPath();
      g.moveTo(r * 0.05, -hy * 0.95);
      g.bezierCurveTo(r * 0.35, -hy * 1.15, r * 0.45, -hy * 0.85, r * 0.3, -hy * 0.88);
      g.stroke();
    }
    g.save();
    if (t === STRAW) g.translate(0, -hy * 0.08);
    this.#face(g, r * Math.min(sx, sy), mood, blink, lx, ly, INK[t], t);
    g.restore();
  }

  #face(g, r, mood, blink, lx, ly, ink, t) {
    const clock = this.#clock;
    const ex = r * 0.3,
      ey = -r * 0.06,
      er = Math.max(2.2, r * 0.13);
    g.lineCap = 'round';
    g.strokeStyle = ink;
    g.fillStyle = ink;
    g.lineWidth = Math.max(1.6, r * 0.07);
    if (mood === 'ouch') {
      g.lineWidth = Math.max(1.8, r * 0.085);
      g.lineJoin = 'round';
      for (const s of [-1, 1]) {
        const cx = s * ex * 0.92;
        g.beginPath();
        g.moveTo(cx - s * er * 1.1, ey - er * 0.95);
        g.lineTo(cx + s * er * 0.75, ey);
        g.lineTo(cx - s * er * 1.1, ey + er * 0.95);
        g.stroke();
      }
      g.fillStyle = 'rgba(255,60,100,.55)';
      for (const s of [-1, 1]) {
        g.beginPath();
        g.ellipse(s * r * 0.52, r * 0.17, r * 0.16, r * 0.1, 0, 0, 7);
        g.fill();
      }
      g.beginPath();
      const w = r * 0.26,
        y0 = r * 0.3;
      g.moveTo(-w, y0);
      for (let k = 1; k <= 6; k++) g.lineTo(-w + (k * w) / 3, y0 + (k % 2 ? -1 : 1) * r * 0.05);
      g.stroke();
      return;
    }
    if (mood === 'dizzy') {
      for (const s of [-1, 1]) {
        g.beginPath();
        for (let a = 0; a < 12.6; a += 0.35) {
          const rr = (er * 1.15 * a) / 12.6,
            q = a * s + clock.time * 12;
          g.lineTo(s * ex + Math.cos(q) * rr, ey + Math.sin(q) * rr);
        }
        g.stroke();
      }
      g.beginPath();
      g.ellipse(0, r * 0.32, r * 0.12, r * 0.1, 0, 0, 7);
      g.fill();
      return;
    }
    if (mood === 'sleep') {
      for (const s of [-1, 1]) {
        g.beginPath();
        g.arc(s * ex, ey - er * 0.3, er, Math.PI * 0.15, Math.PI * 0.85);
        g.stroke();
      }
      g.fillStyle = 'rgba(255,80,120,.42)';
      for (const s of [-1, 1]) {
        g.beginPath();
        g.ellipse(s * r * 0.52, r * 0.17, r * 0.13, r * 0.08, 0, 0, 7);
        g.fill();
      }
      g.fillStyle = ink;
      g.beginPath();
      g.ellipse(0, r * 0.3, r * 0.07, r * 0.08, 0, 0, 7);
      g.fill();
      return;
    }
    if (mood === 'happy') {
      for (const s of [-1, 1]) {
        g.beginPath();
        g.arc(s * ex, ey + er * 0.5, er, Math.PI * 1.15, Math.PI * 1.85);
        g.stroke();
      }
    } else if (blink) {
      for (const s of [-1, 1]) {
        g.beginPath();
        g.moveTo(s * ex - er, ey);
        g.lineTo(s * ex + er, ey);
        g.stroke();
      }
    } else {
      const big = mood === 'worry' ? 1.25 : 1;
      for (const s of [-1, 1]) {
        g.fillStyle = ink;
        g.beginPath();
        g.ellipse(s * ex + lx * er * 0.35, ey + ly * er * 0.3, er * big * 0.85, er * big, 0, 0, 7);
        g.fill();
        g.fillStyle = '#fff';
        g.beginPath();
        g.arc(s * ex + lx * er * 0.35 + er * 0.3, ey + ly * er * 0.3 - er * 0.4, er * 0.32 * big, 0, 7);
        g.fill();
      }
      if (mood === 'sad') {
        for (const s of [-1, 1]) {
          g.beginPath();
          g.moveTo(s * ex - er * s * 1.1, ey - er * 2);
          g.lineTo(s * ex + er * s * 0.6, ey - er * 1.6);
          g.stroke();
        }
      }
    }
    g.fillStyle = 'rgba(255,80,120,.42)';
    for (const s of [-1, 1]) {
      g.beginPath();
      g.ellipse(s * r * 0.52, r * 0.17, r * 0.13, r * 0.08, 0, 0, 7);
      g.fill();
    }
    g.fillStyle = ink;
    g.beginPath();
    if (mood === 'worry') {
      g.ellipse(0, r * 0.3, r * 0.09, r * 0.12, 0, 0, 7);
      g.fill();
    } else if (mood === 'sad') {
      g.arc(0, r * 0.42, r * 0.2, Math.PI * 1.2, Math.PI * 1.8);
      g.stroke();
    } else if (mood === 'happy' || t % 3 === 0) {
      g.moveTo(-r * 0.24, r * 0.14);
      g.quadraticCurveTo(0, r * 0.62, r * 0.24, r * 0.14);
      g.closePath();
      g.fill();
      g.fillStyle = '#ff6f8e';
      g.beginPath();
      g.ellipse(0, r * 0.34, r * 0.1, r * 0.06, 0, 0, 7);
      g.fill();
    } else {
      g.arc(0, r * 0.1, r * 0.22, Math.PI * 0.18, Math.PI * 0.82);
      g.stroke();
    }
  }
}
