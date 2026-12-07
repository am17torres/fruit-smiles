// The game: a jar of fruit and the rules of play (the aggregate). It owns everything the rules touch: the clock, the
// jar's physics, the scoreboard and the record book, the hand, the overflow judge, the rewards, Undo's memento, the
// specials under way, and the particles, words and shake that are part of the game's state. It knows nothing of the
// page: what the player should see or hear, it tells through `events` (see events.js), at the moment it happens.
//
// Events, and what they mean (arguments in brackets):
//   changed                  the score, power-ups or state changed: the HUD should show it
//   handChanged              the fruit in hand or the next one changed
//   mode (m)                 a power-up now waits for a tap on a fruit ('pop', 'grow'), or no longer does ('')
//   seen (t)                 the biggest fruit seen this game so far is t
//   newGame                  a new game began (before `changed` and `handChanged`)
//   dropped                  a fruit was dropped
//   bonk (v, t)              fruit t knocked into something at speed v
//   merged (t, combo)        two fruit t merged, combo merges in a row
//   cheer                    something to cheer: a watermelon, a pumpkin, a Mega splash, a smoothie
//   boom                     a Mega splash bursts
//   starWon (x, y)           a Mega splash at (x,y) won a star (now on the scoreboard)
//   shockPop (t)             a shockwave burst fruit t
//   rewarded (keys)          the score earned these power-ups (already in hand)
//   unlocked (k)             the Blender or a Fruit Party ('blend', 'party') is in hand, and remembered as found
//   partyWon                 a Fruit Party was won

import { MAX, PUMP, T, WM, rad } from '../content/fruits.js';
import { PNAME } from '../content/powerups.js';
import { Clock } from '../core/clock.js';
import { clamp, rnd } from '../core/math.js';
import { Announcer, Particles, Shake } from './effects.js';
import { GameEvents } from './events.js';
import { Fruit } from './fruit.js';
import { Hand } from './hand.js';
import { OverflowJudge } from './overflow.js';
import { Rewards } from './rewards.js';
import { RecordBook, Scoreboard, juice } from './scores.js';
import { Shockwave } from './specials/shockwave.js';
import { UndoHistory } from './undo.js';
import { JH, JW } from '../physics/units.js';
import { PhysicsWorld } from '../physics/world.js';

// a Fruit Party's combo tops out here, so it pays two or three Blenders' worth, not more than the Mega splash that won it
export const PARTY_MAX = 10;

// the shout when a merge makes one of the two biggest fruit
const SHOUT = {
  [WM]: ['WATERMELON!', '#4fd067'],
  [PUMP]: ['PUMPKIN!', '#ff9a3c'],
};

export class Game {
  playing = false; // a game is under way (not the title screen)
  over = false;
  paused = false;
  mode = ''; // a power-up waiting for a tap on a fruit: 'pop' or 'grow'
  demo = false; // the jar is a demo's, and the game proper starts when it ends
  noMerge = false; // fruit don't merge (while a demo jar is built; tests)
  showShapes = false; // outline what collides (tests and tuning only)
  // the specials under way, if any
  shock = null; // a Mega splash's shockwave (specials/shockwave.js)
  party = null; // a Fruit Party
  blend = null; // the Blender
  magnetT = 0; // the Magnet pulls until this game time
  uid = 0; // the next fruit's id
  #store;

  // shapes: each fruit's shape (physics/shapes.js); store: where the record and what's been found are kept
  constructor({ shapes, store }) {
    this.shapes = shapes;
    this.#store = store;
    this.events = new GameEvents();
    this.clock = new Clock();
    this.scores = new Scoreboard();
    this.records = new RecordBook(store);
    this.hand = new Hand(this.scores);
    this.danger = new OverflowJudge();
    this.rewards = new Rewards();
    this.undoHistory = new UndoHistory();
    this.particles = new Particles();
    this.announcer = new Announcer(this.clock);
    this.shake = new Shake();
    this.physics = new PhysicsWorld({ shapeOf: b => shapes.of(b.t), listener: this.#contactRules() });
  }

  // ---------- fruit ----------

  // fits the fruit's body to its shape in the current style
  fit(b) {
    b.fit(this.shapes.of(b.t));
  }

  // a new fruit of tier t in the jar at (x,y): moving at (vx,vy), at size r0 (growing to its own), turned by a
  spawn(t, x, y, vx, vy, r0, a) {
    const b = new Fruit({
      id: this.uid++,
      t,
      x,
      y,
      vx: vx || 0,
      vy: vy || 0,
      R: rad(t),
      r: r0 || rad(t),
      a: a == null ? rnd(-0.04, 0.04) : a,
      born: this.clock.time,
      blink: rnd(1, 4),
    });
    this.fit(b);
    this.physics.bodies.push(b);
    if (this.scores.see(t)) this.events.emit('seen', t);
    return b;
  }

  // the fruit becomes tier t (it grows to its new size)
  setTier(b, t) {
    b.t = t;
    b.R = rad(t);
    this.fit(b);
  }

  // ---------- play ----------

  // drops the fruit in hand where it's aimed, if a drop is allowed now
  drop() {
    const { hand, shapes } = this;
    if (this.over || !this.playing || hand.cool > 0 || this.mode || this.blend || this.party || this.danger.settling)
      return;
    const r = rad(hand.held),
      hx = r * shapes.halfWidth(hand.held);
    hand.aimX = clamp(hand.aimX, hx, JW - hx);
    this.undoHistory.keep({
      fruit: this.physics.bodies.map(b => ({ ...b })),
      scores: this.scores.snapshot(),
      hand: hand.snapshot(),
      rewards: this.rewards.snapshot(),
    });
    this.spawn(hand.held, hand.aimX, -r * shapes.below(hand.held) - 18, 0, 60);
    hand.passOn();
    this.events.emit('dropped');
    this.events.emit('handChanged');
    this.events.emit('changed');
    this.danger.dropped(this.clock.time);
  }

  // two fruit merge into the next size up where they meet (two pumpkins: a Mega splash)
  merge(a, b) {
    const { clock, scores, particles, announcer } = this;
    a.dead = b.dead = true;
    const t = a.t < 0 ? b.t : a.t;
    const wa = a.R * a.R,
      wb = b.R * b.R,
      x = (a.x * wa + b.x * wb) / (wa + wb),
      y = (a.y * wa + b.y * wb) / (wa + wb);
    scores.merged(clock.time, this.party ? PARTY_MAX : Infinity);
    const base = (((t + 1) * (t + 2)) / 2) * 2;
    let gain = base * scores.combo;
    if (t === MAX) {
      gain = 3000 * scores.combo;
      this.#megaSplash(x, y);
    } else {
      const nt = t + 1;
      // an oval is born lying along the line between its two parents, so it fills the space they left (a sprite's fruit is born upright)
      let ang = 0;
      if (this.shapes.of(nt).orient) {
        const L = Math.atan2(b.y - a.y, b.x - a.x);
        ang = this.shapes.of(nt).wide ? L : L - Math.PI / 2;
        ang = ((((ang + Math.PI / 2) % Math.PI) + Math.PI) % Math.PI) - Math.PI / 2;
      }
      const n = this.spawn(nt, x, y, (a.vx + b.vx) * 0.25, Math.min(a.vy, b.vy) * 0.3 - 60, Math.max(a.r, b.r), ang);
      n.w = (a.w + b.w) * 0.3;
      n.mood = 'happy';
      n.moodT = clock.time + 1;
      n.sqT = clock.time;
      n.sqK = 0.12;
      n.sqA = -Math.PI / 2;
      scores.biggest = Math.max(scores.biggest, nt);
      particles.burst(x, y, T[t][2], 10 + t * 2);
      particles.ring(x, y, T[nt][1], T[nt][2]);
      this.events.emit('merged', t, scores.combo);
      if (t >= 5) this.shake.atLeast((3 + t) / 2);
      if (SHOUT[nt]) {
        this.events.emit('cheer');
        announcer.say(x, y - 60, SHOUT[nt][0], 34, SHOUT[nt][1]);
      }
      // the secret: squishing two watermelons together unlocks the Blender
      if (t === WM) this.unlockBlender('Secret unlocked: Blender!');
    }
    scores.score += gain;
    if (this.party) this.party.bump = clock.time;
    else announcer.say(x, y, '+' + gain.toLocaleString(), 18 + Math.min(14, t * 2), '#fff');
    if (scores.combo >= 2) {
      announcer.texts = announcer.texts.filter(x => !x.combo);
      announcer.say(
        JW / 2,
        JH * 0.32,
        'Combo ×' + scores.combo + '!',
        26 + Math.min(22, scores.combo * 4),
        ['#ffd93b', '#ff4d6d', '#9be055', '#6a86ff'][scores.combo % 4],
        true,
      ).combo = 1;
    }
    if (!this.shock && !this.party) this.checkPowers(); // during a Mega splash or a Fruit Party, the rewards wait for it to finish
    this.events.emit('changed');
  }

  // MEGA SPLASH: two pumpkins burst, and the shockwave bursts every other fruit in the jar as it passes them, each
  // worth what it would make in a smoothie. When it has passed, the prize: a Fruit Party.
  #megaSplash(x, y) {
    const { particles, scores } = this;
    particles.burst(x, y, T[MAX][2], 60, true);
    particles.burst(x, y, '#ffd93b', 40);
    this.shake.amp = 22;
    this.events.emit('boom');
    this.events.emit('cheer');
    particles.add(
      { ring: 1, x, y, r: 30, R: 760, c: '#ffd93b', life: 0.8, max: 0.8 },
      { ring: 1, x, y, r: 10, R: 620, c: '#fff', life: 0.65, max: 0.65 },
    );
    this.announcer.announce('MEGA SPLASH!', 44, '#ffd93b', { hold: 2, now: true });
    if (scores.stars < 3) {
      scores.stars++;
      this.events.emit('changed');
      this.events.emit('starWon', x, y);
    }
    if (!this.shock) this.shock = new Shockwave();
    this.shock.splash(x, y, this.clock.time, this.physics.bodies);
  }

  // bursts the fruit the shockwave has reached; once it has passed them all, it's over, and each splash in it wins a
  // Fruit Party
  shockTick() {
    const { clock, scores, particles, shock } = this;
    let popped = false;
    for (const o of this.physics.bodies) {
      if (!shock.due(o, clock.time)) continue;
      o.dead = true;
      popped = true;
      const v = juice(o.t);
      shock.pts += v;
      scores.score += v;
      const c = o.t < 0 ? '#fff' : T[o.t][2];
      particles.burst(o.x, o.y, c, 10 + Math.max(0, o.t) * 2);
      particles.ring(o.x, o.y, o.r, '#fff');
      this.events.emit('shockPop', o.t);
    }
    if (popped) {
      this.physics.bodies = this.physics.bodies.filter(b => !b.dead);
      this.events.emit('changed');
    }
    if (shock.passed(clock.time)) {
      this.shock = null;
      if (shock.pts) this.announcer.announce('Shockwave +' + shock.pts.toLocaleString(), 28, '#fff');
      for (let i = 0; i < shock.n; i++) this.unlockParty('You won a Fruit Party!');
      if (!this.party) this.checkPowers();
      this.events.emit('changed');
    }
  }

  // gives the rewards the score has earned, each announced
  checkPowers() {
    const got = this.rewards.earn(this.scores.score);
    for (const k of got) this.announcer.announce('Bonus: +1 ' + PNAME[k], 24, '#fff');
    if (got.length) this.events.emit('rewarded', got);
  }

  // the two special power-ups: one more in hand, announced, and remembered as found
  unlockBlender(msg) {
    this.#unlock('blend', msg, '#ff9ad0', 24);
  }
  unlockParty(msg) {
    this.#unlock('party', msg, '#ffd93b', 28);
    this.events.emit('partyWon');
  }
  #unlock(k, msg, col, size) {
    this.rewards.pw[k]++;
    this.events.emit('unlocked', k);
    this.#store.set(k === 'blend' ? 'fs_blender' : 'fs_party', true);
    this.announcer.announce(msg, size, col, { after: 0.7, hold: 1.5 });
    this.events.emit('changed');
  }

  // ---------- the jar's physics ----------

  // a fruit knocked by another at speed vn (negative: closing) along angle ang squashes, the harder the bigger the other
  #scrunch(q, o, vn, ang) {
    const time = this.clock.time,
      m = (o.r / q.r) ** 1.2;
    if (m <= 0.35) return;
    const k2 = Math.min(0.14, (-vn / 4400) * Math.min(1.4, m));
    q.hit = Math.max(q.hit, time + 0.22 + Math.min(0.25, -vn / 3000));
    if (k2 > q.sqK * 0.6 || time - q.sqT > 0.25) {
      q.sqT = time;
      q.sqK = k2;
      q.sqA = ang;
    }
  }

  // how the game takes part in the physics (see physics/world.js)
  #contactRules() {
    const game = this;
    return {
      // the Magnet: each fruit is pulled towards the nearest one like it
      beforeStep(h) {
        if (game.clock.time >= game.magnetT) return;
        const bodies = game.physics.bodies;
        for (const a of bodies) {
          a.mag = null;
          if (a.t < 0) continue;
          let bd = 1e9;
          for (const b of bodies) {
            if (b === a || b.t !== a.t) continue;
            const d = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
            if (d < bd) {
              bd = d;
              a.mag = b;
            }
          }
          if (a.mag) {
            const d = Math.sqrt(bd) || 1;
            a.vx += ((a.mag.x - a.x) / d) * 2000 * h;
            a.vy += ((a.mag.y - a.y) / d) * 2000 * h;
          }
        }
      },
      // matching fruit merge the moment they touch, anywhere, up above the line too
      touched(a, b) {
        if (!game.over && !game.noMerge && !a.doom && !b.doom && ((a.t === b.t && a.t >= 0) || a.t < 0 !== b.t < 0)) {
          game.merge(a, b);
          return true;
        }
        return false;
      },
      impact(a, b, vn, nx, ny) {
        const ang = Math.atan2(ny, nx);
        game.#scrunch(a, b, vn, ang);
        game.#scrunch(b, a, vn, ang);
        game.events.emit('bonk', -vn, Math.min(a.t, b.t) < 0 ? 3 : Math.min(a.t, b.t));
      },
      landed(b, vn) {
        const time = game.clock.time;
        b.hit = time + 0.25 + Math.min(0.2, -vn / 3500);
        b.sqT = time;
        b.sqK = Math.min(0.14, -vn / 4000);
        b.sqA = Math.PI / 2;
        game.events.emit('bonk', -vn, Math.max(0, b.t));
      },
    };
  }
}
