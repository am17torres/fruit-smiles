// Helpers for the unit tests: a seeded Math.random (the game's randomness, made repeatable), a store kept in memory
// (in place of localStorage), and a game with nobody watching, to play by script.
import { STYLES } from '../../src/content/styles.js';
import { Game } from '../../src/game/game.js';
import { FruitShapes } from '../../src/physics/shapes.js';

// mulberry32: a small, good-enough generator of numbers in [0, 1) from a 32-bit seed
export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// runs fn with Math.random seeded, and puts the real one back after
export function withSeed(seed, fn) {
  const was = Math.random;
  Math.random = seeded(seed);
  try {
    return fn();
  } finally {
    Math.random = was;
  }
}

// a store like core/storage.js, kept in memory
export function memoryStore(init = {}) {
  const m = new Map(Object.entries(init).map(([k, v]) => [k, JSON.stringify(v)]));
  return {
    get: (k, d) => (m.has(k) ? JSON.parse(m.get(k)) : d),
    set: (k, v) => m.set(k, JSON.stringify(v)),
    has: k => m.has(k),
  };
}

// a game under way in the Cartoon style, with every event it tells kept in `heard` ([name, ...args]); climbCost: what
// each step of the climb costs (game/climb.js), as in production if left out; hold: how the fruit in hand is held
// (game/hand.js's HOLDS), as ever if left out
export function playing({ store = memoryStore(), climbCost, hold } = {}) {
  const shapes = new FruitShapes();
  shapes.use(STYLES.cartoon);
  const game = new Game({ shapes, store, climbCost, hold });
  const heard = [];
  const emit = game.events.emit.bind(game.events);
  game.events.emit = (name, ...args) => {
    heard.push([name, ...args]);
    emit(name, ...args);
  };
  game.newGame();
  game.playing = true;
  return { game, heard, store };
}

// lets s seconds of play go by, a frame at a time (the frame the browser would give: 1/60 s)
export function run(game, s) {
  for (let i = 0, n = Math.round(s * 60); i < n; i++) game.step(1 / 60);
}

// drops the fruit in hand at x, once a drop is allowed (waiting up to 3 s for it)
export function dropAt(game, x) {
  for (let i = 0; i < 180 && game.hand.cool > 0; i++) game.step(1 / 60);
  game.hand.aimX = x;
  const n = game.physics.bodies.length;
  game.drop();
  return game.physics.bodies.length > n;
}

// what a game is, as plain data: enough to tell two games apart
export function state(game) {
  const r = v => Math.round(v * 1000) / 1000;
  return {
    score: game.scores.score,
    over: game.over,
    held: game.hand.held,
    next: game.hand.next,
    pw: { ...game.rewards.pw },
    fruit: game.physics.bodies.map(b => [b.t, r(b.x), r(b.y), r(b.a)]),
  };
}
