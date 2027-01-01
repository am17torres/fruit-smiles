// The game: a jar of fruit and the rules of play (the aggregate). It owns everything the rules touch: the clock, the
// jar's physics, the scoreboard and the record book, the hand, the overflow judge, the rewards, Undo's memento, the
// specials under way, and the particles, words and shake that are part of the game's state. It knows nothing of the
// page: what the player should see or hear, it tells through `events` (see events.js), at the moment it happens.
//
// Events, and what they mean (arguments in brackets):
//   changed                  the score, power-ups or state changed: the HUD should show it
//   handChanged              the fruit in hand or the next one changed
//   mode (m)                 a power-up now waits for a tap on a fruit ('pop', 'grow', 'magnet'), or no longer does ('')
//   seen (t)                 the biggest fruit seen this game so far is t
//   climbed (floor)          the smallest fruit dealt moved up the ladder: floor in tiers, with a fraction (climb.js)
//   outgrown (t)             fruit t will be dealt no more this game (after `climbed`)
//   newGame                  a new game began (before `changed` and `handChanged`)
//   restored                 the saved game was taken up again (before `changed` and `handChanged`; see saved-game.js)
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
//   powerUsed (k)            power-up k was used (one fewer in hand); also 'party', 'blend' and 'undo'
//   powerReturned (k)        power-up k was taken back before it did anything (one more in hand)
//   partyStarted             a Fruit Party began
//   partyHop (n)             a pair hops together in a Fruit Party, after n others
//   blendStarted             the Blender began
//   gurgle                   the Blender's smoothie starts to drain
//   kept                     the fruit the Blender kept safe drop back into the jar
//   undone                   the last drop was taken back (before `changed` and `handChanged`)
//   revived                  Undo took back the drop that ended the game: play goes on
//   warning                  the jar is too full: one last drop
//   gameOver                 the game is over (the score is final)

import { LIGHT, MAX, ORANGE, PUMP, T, WM, rad } from '../content/fruits.js';
import { PNAME } from '../content/powerups.js';
import { Clock, TICK } from '../core/clock.js';
import { clamp, rnd } from '../core/math.js';
import { Climb } from './climb.js';
import { Demos } from './demos.js';
import { Announcer, Particles, Shake } from './effects.js';
import { GameEvents } from './events.js';
import { Fruit } from './fruit.js';
import { Hand } from './hand.js';
import { OverflowJudge } from './overflow.js';
import { Rewards } from './rewards.js';
import { RecordBook, Scoreboard, juice } from './scores.js';
import { Blender } from './specials/blender.js';
import { Magnet } from './specials/magnet.js';
import { FruitParty } from './specials/party.js';
import { Shockwave } from './specials/shockwave.js';
import { Tipper } from './tipping.js';
import { UndoHistory } from './undo.js';
import { JH, JW } from '../physics/units.js';
import { PhysicsWorld } from '../physics/world.js';

// a parent moving this fast (units/s) counts half as much as one at rest in how a merged fruit moves on (see merge)
const STILL = 60;

// the physics takes this many steps a tick (of 1/240 s: a fast fruit moves little enough in one to never pass through
// another, and piles hold still)
const STEPS = 4;

// the power-ups that wait for a tap on a fruit
const TAPPED = ['pop', 'grow', 'magnet'];

// A fruit just made by a merge waits this long (s) before it can merge again. It's made where it merged, down in the
// pile, often already touching its next twin: without the wait a chain of merges went off in a frame or two, each
// link jumping the fruit down by its size, so it slammed down through the pile. With it, a chain goes pop, pop, pop.
const RIPEN = 0.17;

// Big fruit are hard to make, so two big fruit of a kind merge when they're nearly touching, not only touching: from
// an orange up, a gap of less than 4% of their size counts (2½ units for oranges, 4½ for pumpkins: a pixel or few).
// Two of them resting a hair apart, held by the fruit around them, would otherwise never merge.
const NEAR_FROM = ORANGE,
  NEAR = 0.04;

// how near a and b must come to merge: touching, or nearly for big fruit (see NEAR)
const reach = (a, b) => (a.t === b.t && a.t >= NEAR_FROM ? a.r * NEAR : 0);

// a fruit's name for many of them, in lower case: blueberries, limes
const plural = name => name.toLowerCase().replace(/y$/, 'ie') + 's';

// the shout when a merge makes one of the two biggest fruit
const SHOUT = {
  [WM]: ['WATERMELON!', '#4fd067'],
  [PUMP]: ['PUMPKIN!', '#ff9a3c'],
};

export class Game {
  playing = false; // a game is under way (not the title screen)
  over = false;
  paused = false;
  mode = ''; // a power-up waiting for a tap on a fruit: 'pop', 'grow' or 'magnet'
  demo = false; // the jar is a demo's, and the game proper starts when it ends
  noMerge = false; // fruit don't merge (while a demo jar is built; tests)
  // the specials under way, if any
  shock = null; // a Mega splash's shockwave (specials/shockwave.js)
  party = null; // a Fruit Party (specials/party.js)
  blend = null; // the Blender (specials/blender.js)
  uid = 0; // the next fruit's id
  #store;

  // shapes: each fruit's shape (physics/shapes.js); store: where the record and what's been found are kept; climbCost:
  // what each step of the climb costs (climb.js's COST, unless a test tries another)
  constructor({ shapes, store, climbCost }) {
    this.shapes = shapes;
    this.#store = store;
    this.events = new GameEvents();
    this.clock = new Clock();
    this.scores = new Scoreboard();
    this.records = new RecordBook(store);
    this.climb = new Climb(climbCost);
    this.hand = new Hand(this.scores, this.climb);
    this.danger = new OverflowJudge();
    this.rewards = new Rewards();
    this.undoHistory = new UndoHistory();
    this.particles = new Particles();
    this.announcer = new Announcer(this.clock);
    this.shake = new Shake();
    this.magnet = new Magnet();
    this.tipper = new Tipper(shapes);
    this.demos = new Demos(this);
    this.physics = new PhysicsWorld({ shapeOf: b => shapes.of(b.t), listener: this.#contactRules() });
    // the best game is saved as it's played, so a closed tab loses nothing (a demo doesn't count)
    this.events.on('changed', () => {
      const { stars, score } = this.scores;
      if (!this.demo && this.records.beatenBy(stars, score)) this.records.save(stars, score);
    });
  }

  // whether the player can act: a game is on, not paused, with no Blender or Fruit Party under way
  get #inPlay() {
    return this.playing && !this.over && !this.paused && !this.blend && !this.party;
  }

  // ---------- the game ----------

  // a new game: an empty jar, a new hand, nothing in hand but what the score earns (the record stays)
  newGame() {
    this.records.newGame();
    this.physics.bodies = [];
    this.particles.clear();
    this.announcer.clear();
    this.scores.reset();
    this.climb.newGame();
    this.hand.newGame();
    this.over = false;
    this.danger.clear();
    this.mode = '';
    this.rewards.newGame();
    this.undoHistory.forget();
    this.blend = null;
    this.party = null;
    this.shock = null;
    this.magnet.stop();
    this.events.emit('newGame');
    this.events.emit('changed');
    this.events.emit('handChanged');
    this.setMode('');
  }

  // a power-up waiting for a tap on a fruit ('pop', 'grow', 'magnet'), or none ('')
  setMode(m) {
    this.mode = m;
    this.events.emit('mode', m);
  }

  // the game is over (the jar stayed too full)
  end() {
    this.over = true;
    this.danger.clear();
    this.events.emit('gameOver');
  }

  // a tick (see core/clock.js), not paused: the clock moves on, and with it the physics, the special under way, the
  // effects, and the judging of a too-full jar
  step() {
    this.clock.tick();
    for (const b of this.physics.bodies) b.remember();
    if (this.playing) {
      if (this.blend) {
        if (!this.blend.update(TICK)) this.#endBlend();
      } else {
        for (let i = 0; i < STEPS; i++) this.physics.step(TICK / STEPS);
        this.tipper.check(this.physics.bodies, this.clock.time);
        if (this.party && !this.party.update(TICK)) this.#endParty();
        this.magnet.update(TICK);
        if (this.shock) this.#shockTick();
      }
    }
    this.hand.update(TICK);
    this.particles.update(TICK);
    this.announcer.update(TICK);
    // a jar too full: one last drop, then the jar is judged (see overflow.js)
    if (this.playing && !this.over && !this.blend && !this.party) {
      const verdict = this.danger.judge(TICK, this.clock.time, this.physics.bodies);
      if (verdict === 'over') this.end();
      else if (verdict === 'safe') this.announcer.say(JW / 2, JH * 0.4, 'Phew! Keep going', 30, '#9be055', true);
      else if (verdict === 'warning') this.events.emit('warning');
    }
    this.shake.update();
  }

  // the demo is over: the game proper starts
  #endDemo() {
    this.demo = false;
    this.newGame();
    this.announcer.say(JW / 2, JH * 0.5, 'Demo over. Now it counts!', 26, '#fff', true);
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

  // the angle the fruit in hand is held at, now or `ago` seconds ago: it sways, and a lime or kiwi swings onto its end
  // and back (see hand.js)
  heldAngle(ago = 0) {
    const t = this.hand.held;
    return Hand.angle(t >= 0 ? this.tipper.toEnd({ t, a: 0 }) : 0, this.hand.age - ago, this.clock.time - ago);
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
    if (!this.#inPlay || hand.cool > 0 || this.mode || this.magnet.hop || this.danger.settling) return;
    const r = rad(hand.held),
      hx = r * shapes.halfWidth(hand.held);
    hand.aimX = clamp(hand.aimX, hx, JW - hx);
    this.undoHistory.keep({
      fruit: this.physics.bodies.map(b => ({ ...b })),
      scores: this.scores.snapshot(),
      hand: hand.snapshot(),
      rewards: this.rewards.snapshot(),
      climb: this.climb.snapshot(),
    });
    // it drops at the angle it's held at: let go of a lime on its end, and it drops in skinny (see hand.js)
    this.spawn(hand.held, hand.aimX, -r * shapes.below(hand.held) - 18, 0, 60, undefined, this.heldAngle());
    hand.passOn();
    this.danger.dropped(this.clock.time);
    this.events.emit('dropped');
    this.events.emit('handChanged');
    this.events.emit('changed');
  }

  // count moves the climb on (a merge that made big fruit): if the smallest fruit dealt moved up, the page is told, and
  // a fruit no longer dealt says goodbye
  #climbing(count) {
    const was = this.climb.floor;
    count();
    const now = this.climb.floor;
    if (now === was) return;
    this.events.emit('climbed', now);
    for (let t = Math.floor(was); t < Math.floor(now); t++) {
      this.events.emit('outgrown', t);
      this.announcer.announce(`Bye-bye, ${plural(T[t][0])}!`, 26, LIGHT[t], { after: 0.3, hold: 1.6 });
    }
  }

  // Two fruit merge into the next size up (two pumpkins: a Mega splash). The new fruit is made in the column of the
  // newer of the two, as deep as the lower one: a fruit you drop merges in the column you dropped it in (where you aim
  // is yours to choose), down where its twin was, and grows there, pushing its neighbours aside. Made on top instead,
  // it fell a whole fruit into the gap below and sent its neighbours flying. A merged fruit is the newer one when it
  // meets its next twin, so a chain of merges stays in its column.
  merge(a, b) {
    const { clock, scores, particles, announcer } = this;
    a.dead = b.dead = true;
    const t = a.t < 0 ? b.t : a.t,
      x = (b.born > a.born || (b.born === a.born && b.id > a.id) ? b : a).x,
      y = Math.max(a.y, b.y);
    const wa = (a.R * a.R) / (1 + Math.hypot(a.vx, a.vy) / STILL),
      wb = (b.R * b.R) / (1 + Math.hypot(b.vx, b.vy) / STILL);
    scores.merged(clock.time, this.party ? FruitParty.MAX : Infinity);
    const gain = (t === MAX ? 3000 : (t + 1) * (t + 2)) * scores.combo;
    if (t === MAX) this.#megaSplash(x, y);
    else {
      const nt = t + 1;
      // an oval is born lying along the line between its two parents, so it fills the space they left (a sprite's fruit is born upright)
      let ang = 0;
      if (this.shapes.of(nt).orient) {
        const L = Math.atan2(b.y - a.y, b.x - a.x);
        ang = this.shapes.of(nt).wide ? L : L - Math.PI / 2;
        ang = ((((ang + Math.PI / 2) % Math.PI) + Math.PI) % Math.PI) - Math.PI / 2;
      }
      // it moves on as its parents did, the still one counting most (no hop up)
      const n = this.spawn(
        nt,
        x,
        y,
        ((a.vx * wa + b.vx * wb) / (wa + wb)) * 0.5,
        ((a.vy * wa + b.vy * wb) / (wa + wb)) * 0.5,
        Math.max(a.r, b.r),
        ang,
      );
      n.w = (a.w + b.w) * 0.3;
      n.ripe = clock.time + RIPEN;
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
    // the climb, after the merge's own news: a fruit's goodbye waits behind a Mega splash or the Blender's unlocking
    this.#climbing(() => this.climb.merged(t + 1));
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
  #shockTick() {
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

  // ---------- power-ups ----------

  // power-up k from the tray (not the Blender or a Fruit Party): Pop, Grow and the Magnet wait for a tap on a fruit
  // (tapping them again takes that back); the others act at once.
  usePower(k) {
    const { hand, rewards, clock } = this;
    if (!this.#inPlay) return;
    if (TAPPED.includes(k)) {
      if (this.mode === k) this.setMode('');
      else if (rewards.pw[k] > 0 && this.physics.bodies.length && !this.magnet.hop) this.setMode(k);
      return;
    }
    // tapping Rainbow again, before the rainbow drops, takes it back: your fruit returns and so does the power-up
    if (k === 'wild' && hand.held < 0 && hand.wildFrom != null) {
      hand.held = hand.wildFrom;
      hand.wildFrom = null;
      rewards.pw.wild++;
      hand.cool = Math.min(hand.cool, 0.15);
      this.events.emit('changed');
      this.events.emit('powerReturned', 'wild');
      return;
    }
    if (!rewards.pw[k]) return;
    if (k === 'shake') {
      for (const b of this.physics.bodies) {
        b.vy -= rnd(450, 750) * Math.min(1.4, 60 / b.R + 0.5);
        b.vx += rnd(-260, 260);
        b.w += rnd(-5, 5);
        b.mood = 'worry';
        b.moodT = clock.time + 0.8;
      }
      this.shake.amp = 12;
    }
    if (k === 'wild') {
      if (hand.held < 0) return;
      hand.wildFrom = hand.held;
      hand.held = -1;
      hand.cool = Math.min(hand.cool, 0.15);
    }
    if (k === 'swap') {
      if (hand.held < 0) return;
      [hand.held, hand.next] = [hand.next, hand.held];
      this.events.emit('handChanged');
      hand.cool = Math.min(hand.cool, 0.2);
    }
    rewards.pw[k]--;
    this.setMode('');
    this.events.emit('changed');
    this.events.emit('powerUsed', k);
  }

  // A tap on the jar at (x,y). If Pop, Grow or the Magnet is waiting for one, it's used on the fruit there, if any.
  // Returns whether the tap was theirs (and so not the start of an aim).
  tap(x, y) {
    if (!TAPPED.includes(this.mode)) return false;
    const b = this.physics.bodies.find(b => b.contains(x, y, 6) && !b.ghost);
    if (b) {
      if (this.mode === 'pop') this.#pop(b);
      else if (this.mode === 'grow') this.#grow(b);
      else this.#magnetOn(b);
    }
    return true;
  }

  // the Magnet on fruit b: its nearest twin floats onto it and they squish, and every other fruit is pulled towards the
  // nearest one like it for a few seconds (see magnet.js). A fruit with no twin keeps the Magnet waiting for another tap.
  #magnetOn(b) {
    const m = Magnet.twinOf(b, this.physics.bodies),
      time = this.clock.time;
    if (!m) {
      this.announcer.say(b.x, b.y - b.r, b.t < 0 ? 'A rainbow has no twin' : 'No twin in the jar', 20, '#fff');
      return;
    }
    for (const o of this.physics.bodies) {
      o.mood = 'happy';
      o.moodT = time + 3;
    }
    this.magnet.hopOnto(this, b, m);
    this.magnet.start(time);
    this.announcer.say(JW / 2, JH * 0.4, 'Magnet!', 32, '#ff4d6d', true);
    this.rewards.pw.magnet--;
    this.setMode('');
    this.events.emit('powerUsed', 'magnet');
  }

  #pop(b) {
    b.dead = true;
    this.physics.bodies = this.physics.bodies.filter(x => !x.dead);
    this.particles.burst(b.x, b.y, b.t < 0 ? '#fff' : T[b.t][2], 24);
    this.particles.ring(b.x, b.y, b.r, '#fff');
    this.rewards.pw.pop--;
    this.setMode('');
    this.events.emit('powerUsed', 'pop');
  }

  // a fruit grows to the next size up (not a pumpkin, or a Rainbow)
  #grow(b) {
    if (b.t < 0 || b.t >= MAX) {
      this.announcer.say(b.x, b.y - b.r, 'Already huge!', 20, '#fff');
      return;
    }
    const time = this.clock.time;
    this.setTier(b, b.t + 1);
    if (this.scores.see(b.t)) this.events.emit('seen', b.t);
    b.mood = 'happy';
    b.moodT = time + 1;
    b.sqT = time;
    b.sqK = 0.25;
    b.sqA = -Math.PI / 2;
    this.scores.biggest = Math.max(this.scores.biggest, b.t);
    this.particles.ring(b.x, b.y, b.R, T[b.t][2]);
    this.particles.burst(b.x, b.y, T[b.t][2], 18);
    this.rewards.pw.grow--;
    this.setMode('');
    this.events.emit('powerUsed', 'grow');
  }

  // Undo takes back the last drop: the jar, the score, the hand, the rewards and the climb as they were just before it
  // (even a drop that ended the game)
  undo() {
    const { clock, rewards, hand } = this;
    if (!this.undoHistory.ready || !rewards.pw.undo || this.blend || this.party || !this.playing || this.paused) return;
    const u = rewards.pw.undo - 1,
      m = this.undoHistory.take();
    this.physics.bodies = m.fruit.map(b =>
      Fruit.restore(b, {
        P: null,
        hit: 0,
        sqT: clock.time,
        sqK: 0.12,
        sqA: -Math.PI / 2,
        mood: 'happy',
        moodT: clock.time + 0.7,
      }),
    );
    this.physics.bodies.forEach(b => this.fit(b));
    this.scores.restore(m.scores);
    hand.restore(m.hand);
    this.climb.restore(m.climb);
    rewards.restore(m.rewards);
    rewards.pw.undo = u;
    this.events.emit('undone');
    this.scores.combo = 0;
    this.particles.clear();
    this.announcer.clear();
    this.shock = null;
    this.danger.clear();
    hand.cool = 0.25;
    this.magnet.stop();
    this.events.emit('powerUsed', 'undo');
    this.announcer.say(JW / 2, JH * 0.4, 'Undo!', 36, '#ffe14a', true);
    if (this.over) {
      this.over = false;
      this.events.emit('revived');
    }
    this.setMode('');
    this.events.emit('handChanged');
    this.events.emit('changed');
  }

  // ---------- the specials: Fruit Party and Blender ----------

  startParty() {
    if (!this.#inPlay || !this.rewards.pw.party || this.magnet.hop || this.shock) return;
    if (!FruitParty.pairIn(this.physics.bodies)) {
      this.announcer.say(JW / 2, JH * 0.5, 'No pairs yet: save it!', 24, '#fff', true);
      return;
    }
    this.rewards.pw.party--;
    this.events.emit('powerUsed', 'party');
    this.undoHistory.forget();
    this.setMode('');
    this.magnet.stop();
    this.party = new FruitParty(this);
    this.announcer.announce('Fruit Party!', 40, '#ffd93b', { hold: 1.4 });
    this.events.emit('partyStarted');
    this.particles.confetti(JW / 2, 20, 50, JW / 2 - 20);
    for (const b of this.physics.bodies) {
      b.mood = 'happy';
      b.moodT = this.clock.time + 1.5;
    }
    this.events.emit('changed');
  }

  #endParty() {
    const P = this.party;
    this.party = null;
    if (this.demo) {
      this.#endDemo();
      return;
    }
    const got = this.scores.score - P.pts;
    if (got)
      this.announcer.announce('Party over! +' + got.toLocaleString(), 30, '#ffd93b', {
        hold: 1.6,
      });
    if (!this.shock) this.checkPowers();
    this.events.emit('changed');
  }

  startBlend() {
    if (!this.#inPlay || !this.rewards.pw.blend || this.magnet.hop || this.shock) return;
    // pineapples and bigger are kept safe: they ride out the whirl in bubbles above the smoothie, then drop back in, so a
    // Blender never costs you the big fruit you're building towards a Mega splash (see specials/blender.js)
    const keep = this.physics.bodies.filter(Blender.keeps),
      go = this.physics.bodies.filter(b => !Blender.keeps(b));
    if (!go.length) {
      this.announcer.say(JW / 2, JH * 0.5, 'Nothing to blend yet!', 24, '#fff', true);
      return;
    }
    this.physics.bodies = go;
    this.rewards.pw.blend--;
    this.events.emit('powerUsed', 'blend');
    this.undoHistory.forget();
    this.danger.clear();
    this.setMode('');
    this.blend = new Blender(this, keep);
    this.events.emit('blendStarted');
    this.events.emit('changed');
  }

  // the smoothie has drained: the bubbles pop and the kept fruit drop back into the clean jar, growing back to their
  // size on the way down
  #endBlend() {
    const kept = this.blend.kept,
      time = this.clock.time;
    this.blend = null;
    this.hand.cool = 0;
    this.danger.clear();
    for (const { b, rk } of kept) {
      b.vx = 0;
      b.vy = -40;
      b.w = 0;
      b.born = time;
      b.moodT = time + 1.2;
      this.fit(b);
      this.physics.bodies.push(b);
      this.particles.ring(b.x, b.y, rk * 1.5, '#fff');
      this.particles.burst(b.x, b.y, '#fff', 14);
    }
    if (kept.length) this.events.emit('kept');
    if (this.demo) this.#endDemo();
    else
      this.announcer.say(
        JW / 2,
        JH * 0.55,
        kept.length > 1
          ? 'Your big fruit are safe!'
          : kept.length
            ? `Your ${T[kept[0].b.t][0].toLowerCase()} is safe!`
            : 'Squeaky clean!',
        26,
        '#fff',
        true,
      );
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

  // whether a and b may merge now: a pair of a kind (or a Rainbow and a fruit), both ripe, in a game that's on
  #mergeable(a, b) {
    const time = this.clock.time;
    return (
      !this.over &&
      !this.noMerge &&
      !a.doom &&
      !b.doom &&
      !(a.ripe > time) &&
      !(b.ripe > time) &&
      ((a.t === b.t && a.t >= 0) || a.t < 0 !== b.t < 0)
    );
  }

  // whether a touches a fruit lower down than b (y grows downwards) that it could merge with instead
  #lowerTwin(a, b) {
    return this.physics.bodies.some(
      c =>
        c !== a &&
        c !== b &&
        !c.dead &&
        !c.ghost &&
        c.y > b.y &&
        this.#mergeable(a, c) &&
        this.physics.touching(a, c, reach(a, c)),
    );
  }

  // how the game takes part in the physics (see physics/world.js)
  #contactRules() {
    const game = this;
    return {
      // the Magnet: each fruit is pulled towards the nearest one like it
      beforeStep(h) {
        if (game.magnet.active(game.clock.time)) game.magnet.pull(game.physics.bodies, h);
        game.tipper.steer(game.physics.bodies, game.clock.time);
      },
      // big fruit of a kind are asked about once they're nearly touching (see NEAR)
      near: reach,
      // matching fruit merge the moment they touch, anywhere, up above the line too; a fruit touching two it could
      // merge with merges with the lower one (that pair is asked too, in the same step)
      touched(a, b) {
        if (!game.#mergeable(a, b) || game.#lowerTwin(a, b) || game.#lowerTwin(b, a)) return false;
        game.merge(a, b);
        return true;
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
