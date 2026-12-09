// The jar, drawn each frame: the glass in the look picked in the Store, the fruit (squashed when knocked, faces by mood),
// the fruit in hand and where it's aimed, the Blender's smoothie and the kept fruit's bubble, the Magnet's pull, the
// particles and words, and the warnings at the top. It only reads the game. Its canvas is in jar units, scaled to the
// screen by the layout (view).

import { T, rad } from '../content/fruits.js';
import { clamp, rnd } from '../core/math.js';
import { CX } from '../game/specials/blender.js';
import { Magnet } from '../game/specials/magnet.js';
import { HEAD, JH, JW } from '../physics/units.js';

export class JarRenderer {
  #canvas;
  #ctx;
  #game;
  #painter;
  #shapes;
  #view;
  #aim;
  #jarSkin;

  constructor({ canvas, ctx, game, painter, shapes, view, aim, jarSkin }) {
    this.#canvas = canvas;
    this.#ctx = ctx;
    this.#game = game;
    this.#painter = painter;
    this.#shapes = shapes;
    this.#view = view;
    this.#aim = aim;
    this.#jarSkin = jarSkin;
  }

  draw() {
    const ctx = this.#ctx,
      game = this.#game,
      painter = this.#painter,
      shapes = this.#shapes,
      view = this.#view,
      aim = this.#aim,
      clock = this.#game.clock,
      physics = this.#game.physics,
      scores = this.#game.scores,
      hand = this.#game.hand,
      danger = this.#game.danger,
      particles = this.#game.particles,
      announcer = this.#game.announcer,
      shake = this.#game.shake,
      cv = this.#canvas;
    const sx = shake.amp ? rnd(-shake.amp, shake.amp) : 0,
      sy = shake.amp ? rnd(-shake.amp, shake.amp) : 0;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.setTransform(view.dpr * view.S, 0, 0, view.dpr * view.S, view.dpr * (view.OX + sx), view.dpr * (view.OY + sy));
    this.jar(ctx);
    if (game.blend) {
      const bk = physics.bodies.filter(b => b.depth < 0).sort((a, b) => a.depth - b.depth);
      for (const b of bk) this.#drawBall(b);
    }
    this.#drawSmoothie(ctx);
    // aim guide + held fruit
    if (game.playing && !game.over && !game.blend && !game.party) {
      const r = rad(hand.held),
        hx = r * shapes.halfWidth(hand.held),
        hy = r * shapes.below(hand.held),
        x = clamp(hand.aimX, hx, JW - hx),
        y = -hy - 18,
        cx = aim.pressing && aim.cancelAim;
      if (!cx) {
        ctx.strokeStyle = 'rgba(255,255,255,.45)';
        ctx.lineWidth = 3;
        ctx.setLineDash([2, 10]);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x, y + hy);
        ctx.lineTo(x, JH);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      if (!game.mode) {
        const k = hand.cool > 0 ? Math.max(0, 1 - hand.cool / 0.5) : 1,
          e = k < 1 ? k * k * (3 - 2 * k) : 1;
        if (e > 0) {
          ctx.save();
          if (cx) ctx.globalAlpha = 0.35;
          ctx.translate(x, y);
          ctx.scale(e, e);
          ctx.rotate(Math.sin(clock.time * 3) * 0.12);
          painter.paint(ctx, hand.held, r, 'normal', false, 0, 1);
          ctx.restore();
        }
      }
    }
    // fruit are inside the glass: a leaf or stem that pokes past a wall or the floor is hidden behind it (open at the top)
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(0, -JH * 3, JW, JH * 4, [0, 0, 26, 26]);
    ctx.clip();
    for (const b of game.blend
      ? physics.bodies.filter(b => b.depth >= 0).sort((a, b) => a.depth - b.depth)
      : physics.bodies)
      this.#drawBall(b);
    ctx.restore();
    if (game.blend && game.blend.keep) this.#drawKeep(game.blend.keep);
    if (game.magnet.active(clock.time)) {
      ctx.strokeStyle = 'rgba(255,77,109,' + (0.5 + 0.2 * Math.sin(clock.time * 4)) + ')'; // a slow, soft pulse
      ctx.lineWidth = 4;
      ctx.setLineDash([3, 9]);
      ctx.lineCap = 'round';
      for (const a of physics.bodies)
        if (a.mag && (a.mag.mag !== a || a.id < a.mag.id)) {
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(a.mag.x, a.mag.y);
          ctx.stroke();
        }
      ctx.setLineDash([]);
    }
    for (const p of particles.list) {
      const k = p.life / p.max;
      ctx.globalAlpha = Math.max(0, k);
      if (p.ring) {
        ctx.strokeStyle = p.c;
        ctx.lineWidth = 6 * k;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.R - (p.R - p.r) * k, 0, 7);
        ctx.stroke();
      } else {
        ctx.fillStyle = p.c;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * (0.4 + k * 0.6), 0, 7);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    for (const t of announcer.texts) {
      if (t.wait > 0) continue;
      const k = t.life / t.max,
        s = t.center ? (k > 0.85 ? 1 + (k - 0.85) * 4 : 1) : 1;
      ctx.globalAlpha = Math.min(1, k * 2.5);
      ctx.font = `700 ${t.size * s}px Fredoka,system-ui,sans-serif`;
      ctx.lineWidth = t.size * 0.22;
      ctx.strokeStyle = 'rgba(29,43,79,.85)';
      ctx.strokeText(t.txt, t.x, t.y);
      ctx.fillStyle = t.col;
      ctx.fillText(t.txt, t.x, t.y);
    }
    ctx.globalAlpha = 1;
    // the party's running total, up where the fruit you're holding usually waits
    if (game.party && scores.score > game.party.pts) {
      const k = 1 + Math.max(0, 0.16 - (clock.time - game.party.bump)) * 1.6,
        tx = 'Party +' + (scores.score - game.party.pts).toLocaleString();
      ctx.save();
      ctx.translate(JW / 2, -HEAD * 0.42);
      ctx.scale(k, k);
      ctx.font = '700 34px Fredoka,system-ui,sans-serif';
      ctx.lineWidth = 7;
      ctx.strokeStyle = 'rgba(29,43,79,.85)';
      ctx.strokeText(tx, 0, 0);
      ctx.fillStyle = '#ffd93b';
      ctx.fillText(tx, 0, 0);
      ctx.restore();
    }
    if (aim.pressing && aim.cancelAim && game.playing && !game.over) {
      ctx.font = '700 20px Fredoka,system-ui,sans-serif';
      ctx.lineWidth = 5;
      ctx.strokeStyle = 'rgba(29,43,79,.85)';
      ctx.strokeText('Let go to cancel', JW / 2, 26);
      ctx.fillStyle = '#fff';
      ctx.fillText('Let go to cancel', JW / 2, 26);
    }
    if (danger.lastDrop && !game.over) {
      const m = danger.lastDrop === 1 ? 'Too full! One last drop' : 'Will it fit?',
        k = danger.lastDrop === 1 ? 1 + 0.05 * Math.sin(clock.time * 8) : 1;
      ctx.save();
      ctx.translate(JW / 2, -HEAD + 16);
      ctx.scale(k, k);
      ctx.font = '700 22px Fredoka,system-ui,sans-serif';
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#fff';
      ctx.strokeText(m, 0, 0);
      ctx.fillStyle = '#ff3d5a';
      ctx.fillText(m, 0, 0);
      ctx.restore();
    }
  }

  #drawBall(b) {
    const ctx = this.#ctx,
      game = this.#game,
      painter = this.#painter,
      shapes = this.#shapes,
      clock = this.#game.clock,
      hand = this.#game.hand;
    if (game.blend && b.pr) {
      const c = b.t < 0 ? '#fff' : T[b.t][2];
      ctx.strokeStyle = c;
      ctx.lineCap = 'round';
      for (let q = 0; q < 3; q++) {
        ctx.globalAlpha = 0.3 - q * 0.08;
        ctx.lineWidth = b.r * (1.5 - q * 0.35);
        ctx.beginPath();
        ctx.ellipse(CX, b.py, b.pr, b.pr * 0.18, 0, b.pa - 0.35 - q * 0.35, b.pa - 0.05 - q * 0.35);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    ctx.save();
    ctx.translate(b.x, b.y);
    const k = this.squash(b);
    if (k) {
      ctx.rotate(b.sqA);
      ctx.scale(1 - k, 1 + k * 0.7);
      ctx.rotate(-b.sqA);
    }
    ctx.rotate(b.a);
    const dx = hand.aimX - b.x,
      dy = -80 - b.y,
      dl = Math.hypot(dx, dy) || 1,
      ca = Math.cos(-b.a),
      sa = Math.sin(-b.a),
      lx = dx / dl,
      ly = dy / dl;
    const bl = (clock.time + b.blink) % 4 < 0.12;
    painter.paint(ctx, b.t, b.r, this.#moodOf(b), bl, lx * ca - ly * sa, lx * sa + ly * ca);
    // a power-up waits for a tap: the fruit it can be used on glow (for the Magnet, those with a twin)
    if (game.mode && (game.mode !== 'magnet' || Magnet.twinOf(b, game.physics.bodies))) {
      const B = shapes.of(b.t).box;
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.5 + 0.4 * Math.sin(clock.time * 10)) + ')';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(
        (b.r * (B[0] + B[2])) / 2,
        (b.r * (B[1] + B[3])) / 2,
        (b.r * (B[2] - B[0])) / 2 + 4,
        (b.r * (B[3] - B[1])) / 2 + 4,
        0,
        0,
        7,
      );
      ctx.stroke();
    }
    ctx.restore();
    if (game.showShapes) {
      ctx.save();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#ff0';
      for (const p of b.place()) {
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, p.hx, p.hy, b.a, 0, 7);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  // the jar, in the look picked in the Store; still: a picture of it (the Store's), with no fill line warning
  jar(g, sk = this.#jarSkin(), still) {
    const clock = this.#game.clock,
      danger = this.#game.danger;
    g.fillStyle = 'rgba(0,30,50,.18)';
    g.beginPath();
    g.ellipse(JW / 2, JH + 16, JW * 0.62, 18, 0, 0, 7);
    g.fill();
    g.fillStyle = sk.glass;
    g.beginPath();
    g.roundRect(0, -12, JW, JH + 12, [4, 4, 26, 26]);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,.22)';
    g.beginPath();
    g.roundRect(14, 10, 14, JH - 50, 7);
    g.fill();
    g.beginPath();
    g.roundRect(36, 10, 6, JH * 0.5, 3);
    g.fill();
    const p = () => {
      g.beginPath();
      g.moveTo(-6, -16);
      g.lineTo(-6, JH - 22);
      g.quadraticCurveTo(-6, JH + 6, 22, JH + 6);
      g.lineTo(JW - 22, JH + 6);
      g.quadraticCurveTo(JW + 6, JH + 6, JW + 6, JH - 22);
      g.lineTo(JW + 6, -16);
    };
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.save();
    g.translate(0, 6);
    g.strokeStyle = 'rgba(0,40,60,.2)';
    g.lineWidth = 12;
    p();
    g.stroke();
    g.restore();
    g.strokeStyle = sk.edge || 'rgba(29,43,79,.28)';
    g.lineWidth = 17;
    p();
    g.stroke();
    g.strokeStyle = sk.rim;
    g.lineWidth = 12;
    p();
    g.stroke();
    // striped jars: each colour a dash, the colours taking turns all the way round
    if (sk.stripes) {
      const n = sk.stripes.length,
        L = sk.dash || 22;
      g.lineCap = 'butt';
      g.lineWidth = 12;
      sk.stripes.forEach((c, i) => {
        g.strokeStyle = c;
        g.setLineDash([L, L * (n - 1)]);
        g.lineDashOffset = -i * L;
        p();
        g.stroke();
      });
      g.setLineDash([]);
      g.lineDashOffset = 0;
      g.lineCap = 'round';
    }
    g.strokeStyle = sk.lid;
    g.lineWidth = 12;
    g.beginPath();
    g.moveTo(-6, -16);
    g.lineTo(-6, -6);
    g.moveTo(JW + 6, -16);
    g.lineTo(JW + 6, -6);
    g.stroke();
    const dang = !still && (danger.dangerT > 0 || danger.lastDrop);
    g.strokeStyle = dang ? `rgba(255,60,90,${0.6 + 0.4 * Math.sin(clock.time * 18)})` : 'rgba(255,255,255,.55)';
    g.lineWidth = dang ? 4 : 3;
    g.setLineDash([10, 9]);
    g.beginPath();
    g.moveTo(4, 0);
    g.lineTo(JW - 4, 0);
    g.stroke();
    g.setLineDash([]);
  }

  // a bump squashes a fruit a little: one quick squish and a small rebound, then it's still (not a jelly wobble)
  squash(b) {
    const clock = this.#game.clock;
    const age = clock.time - b.sqT;
    return age < 0.45 && b.sqK > 0 ? b.sqK * Math.cos(age * 24) * Math.exp(-age * 13) : 0;
  }

  #moodOf(b) {
    const game = this.#game,
      clock = this.#game.clock;
    if (b.dizzy) return 'dizzy';
    if (game.over) return 'sad';
    if (game.paused) return 'sleep';
    if (clock.time < b.hit) return 'ouch';
    if (clock.time < b.moodT) return b.mood;
    if (b.top() < 10 && clock.time - b.born > 1) return 'worry';
    return 'normal';
  }

  // ---------- the Blender, drawn (its whirl is game/specials/blender.js) ----------
  // the fruit the Blender keeps, in its bubble
  #drawKeep(K) {
    const ctx = this.#ctx,
      shapes = this.#shapes;
    const b = K.b,
      R = b.r * shapes.reach(b.t) + 9;
    this.#drawBall(b);
    ctx.save();
    ctx.globalAlpha = K.al;
    ctx.fillStyle = 'rgba(255,255,255,.14)';
    ctx.strokeStyle = 'rgba(255,255,255,.9)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(b.x, b.y, R, 0, 7);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.75)';
    ctx.beginPath();
    ctx.ellipse(b.x - R * 0.45, b.y - R * 0.52, R * 0.2, R * 0.09, -0.65, 0, 7);
    ctx.fill();
    ctx.restore();
  }

  #surfY(x, B) {
    const clock = this.#game.clock;
    const y0 = JH - B.L,
      u = (x - CX) / (48 + B.vd * 0.25);
    return (
      y0 +
      B.vd * Math.exp(-u * u) +
      Math.sin(x * 0.045 + B.spin * 0.7) * 4 * (1 - B.vd / 200) +
      Math.sin(x * 0.025 - clock.time * 5) * 3
    );
  }

  #drawSmoothie(g) {
    const game = this.#game,
      clock = this.#game.clock;
    const B = game.blend;
    if (!B) return;
    if (B.L > 0.5) {
      const y0 = JH - B.L;
      g.save();
      g.beginPath();
      g.roundRect(0, -12, JW, JH + 12, [4, 4, 26, 26]);
      g.clip();
      g.beginPath();
      g.moveTo(0, JH + 20);
      for (let x = 0; x <= JW; x += 6) g.lineTo(x, this.#surfY(x, B));
      g.lineTo(JW, JH + 20);
      g.closePath();
      const gr = g.createLinearGradient(0, y0, 0, JH);
      gr.addColorStop(0, B.lite);
      gr.addColorStop(1, B.col);
      g.globalAlpha = 0.95;
      g.fillStyle = gr;
      g.fill();
      g.globalAlpha = 1;
      g.clip();
      // shading: the liquid's rounded sides and the dark throat of the vortex
      const sg = g.createLinearGradient(0, 0, JW, 0);
      sg.addColorStop(0, 'rgba(0,0,0,.1)');
      sg.addColorStop(0.25, 'rgba(0,0,0,0)');
      sg.addColorStop(0.75, 'rgba(0,0,0,0)');
      sg.addColorStop(1, 'rgba(0,0,0,.1)');
      g.fillStyle = sg;
      g.fillRect(0, y0 - B.vd, JW, JH);
      const th = g.createRadialGradient(CX, y0 + B.vd, 4, CX, y0 + B.vd, 40 + B.vd * 0.6);
      th.addColorStop(0, B.deep);
      th.addColorStop(1, 'rgba(0,0,0,0)');
      g.globalAlpha = 0.55;
      g.fillStyle = th;
      g.fillRect(0, y0 - 20, JW, B.vd + 120);
      g.globalAlpha = 1;
      // helical bands wrapping the rotating liquid: only the front half shows, brightest at the middle
      const N = 8,
        half = CX - 6;
      g.lineCap = 'round';
      for (let i = 0; i < N; i++) {
        const col = i % 2 ? '#fff' : B.cols[(i >> 1) % B.cols.length];
        g.strokeStyle = col;
        for (let y = y0 - 6; y < JH; y += 10) {
          const ph = B.spin + (i * Math.PI * 2) / N + (y - y0) * 0.02,
            c = Math.cos(ph);
          if (c <= 0.05) continue;
          const ph2 = ph + 0.2,
            x1 = CX + Math.sin(ph) * half,
            x2 = CX + Math.sin(ph2) * half;
          g.globalAlpha = c * c * (i % 2 ? 0.38 : 0.3);
          g.lineWidth = 2 + c * 5;
          g.beginPath();
          g.moveTo(x1, y);
          g.lineTo(x2, y + 10);
          g.stroke();
        }
      }
      // spiral arms on the surface, seen at an angle, sucked into the throat
      g.lineWidth = 4;
      g.strokeStyle = '#fff';
      for (let k = 0; k < 3; k++) {
        g.globalAlpha = 0.55;
        g.beginPath();
        for (let s2 = 0; s2 <= 1; s2 += 0.04) {
          const a = B.spin * 1.25 + k * 2.094 + s2 * 5,
            rr = 6 + s2 * (half - 10),
            px = CX + Math.cos(a) * rr;
          g.lineTo(px, this.#surfY(px, B) - Math.sin(a) * rr * 0.12 + 3);
        }
        g.stroke();
      }
      g.globalAlpha = 1;
      g.fillStyle = 'rgba(255,255,255,.5)';
      for (let k = 0; k < 18; k++) {
        const by = JH - ((clock.time * 80 + k * 53) % Math.max(1, B.L)),
          bx = CX + Math.sin(B.spin * 0.8 + k * 2.3) * (half - 10) * (0.3 + (k % 5) * 0.15);
        g.beginPath();
        g.arc(bx, by, 2 + (k % 4), 0, 7);
        g.fill();
      }
      g.restore();
    }
    g.save();
    g.translate(CX, JH - 14);
    g.fillStyle = 'rgba(154,163,184,.95)';
    for (let k = 0; k < 2; k++) {
      const a = B.spin * 2.6 + k * Math.PI,
        c = Math.cos(a);
      g.beginPath();
      g.ellipse(c * 28, Math.sin(a) * 4, Math.abs(c) * 28 + 3, 6, 0, 0, 7);
      g.fill();
    }
    g.fillStyle = '#1d2b4f';
    g.beginPath();
    g.arc(0, 0, 9, 0, 7);
    g.fill();
    g.fillStyle = '#ffd93b';
    g.beginPath();
    g.arc(0, 0, 3.5, 0, 7);
    g.fill();
    g.restore();
  }
}
