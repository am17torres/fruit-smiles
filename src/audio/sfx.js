// The sound effects: each a few synthesised tones (engine.js). listen() plays the game's events (see game/game.js);
// the page plays the rest (a pick in the Store, a cancelled aim...). Sounds play at once, inside the event: some draw
// random numbers (the gurgle), and that order is part of how the game plays.

import { rnd } from '../core/math.js';

export class Sfx {
  #engine;
  #game;
  #lastBonk = 0; // game time of the last knock heard (knocks closer than that are one sound)
  #lastShockPop = 0; // likewise for a shockwave's bursts

  // engine: the AudioEngine; game: the Game (a knock isn't heard while a demo jar is being built)
  constructor(engine, game) {
    this.#engine = engine;
    this.#game = game;
  }

  // plays the game's events
  listen(events) {
    events
      .on('dropped', () => this.drop())
      .on('bonk', (v, t) => this.bonk(v, t))
      .on('merged', (t, combo) => this.pop(t, combo))
      .on('cheer', () => this.cheer())
      .on('boom', () => this.boom())
      .on('shockPop', t => this.shockPop(t))
      .on('partyWon', () => this.fanfare())
      .on('warning', () => this.warn())
      .on('powerUsed', k => this.power(k))
      .on('powerReturned', () => this.tone(660, 0.25, 'triangle', 0.1, 0.5))
      .on('partyStarted', () => this.party())
      .on('partyHop', n => this.tone(620 + Math.min(12, n) * 40, 0.1, 'triangle', 0.08, 1.6))
      .on('blendStarted', () => this.whirr())
      .on('gurgle', () => this.gurgle())
      .on('kept', () => this.tone(1250, 0.14, 'sine', 0.12, 0.6))
      .on('gameOver', () => this.boom());
    return this;
  }

  tone(f, dur, type, vol, slide) {
    this.#engine.tone(f, dur, type, vol, slide);
  }

  // ---------- the game ----------

  // two fruit of tier t merge, combo merges in a row: higher for smaller fruit and longer combos
  pop(t, c) {
    this.tone(880 - t * 55 + c * 60, 0.22, 'sine', 0.25, 1.7);
    this.tone(440 - t * 25, 0.12, 'triangle', 0.12, 0.6);
  }

  drop() {
    this.tone(300, 0.12, 'sine', 0.12, 0.5);
  }

  boom() {
    this.tone(160, 0.5, 'sawtooth', 0.12, 0.3);
    this.tone(90, 0.6, 'sine', 0.3, 0.4);
  }

  cheer() {
    [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.tone(f, 0.2, 'triangle', 0.12, 1.01), i * 80));
  }

  // fruit t knocked at speed v: louder the harder, and no more than one knock every 60 ms
  bonk(v, t) {
    const { noMerge, clock } = this.#game;
    if (noMerge || clock.time - this.#lastBonk < 0.06) return;
    this.#lastBonk = clock.time;
    this.tone(240 - t * 12, 0.09, 'sine', Math.min(0.16, v / 3000), 0.55);
  }

  // a shockwave bursts fruit t (a burst every 45 ms at most: a wave bursts many at once)
  shockPop(t) {
    const time = this.#game.clock.time;
    if (time - this.#lastShockPop > 0.045) {
      this.#lastShockPop = time;
      this.pop(Math.max(0, t), 3);
    }
  }

  // power-up k used (the Blender and a Fruit Party have their own sounds, as they start)
  power(k) {
    if (k === 'pop') this.pop(2, 1);
    else if (k === 'grow') this.tone(500, 0.3, 'triangle', 0.14, 2);
    else if (k === 'shake') this.tone(200, 0.4, 'square', 0.06, 2);
    else if (k === 'wild') this.tone(660, 0.3, 'triangle', 0.12, 2);
    else if (k === 'swap') {
      this.tone(520, 0.14, 'triangle', 0.12, 1.4);
      setTimeout(() => this.tone(760, 0.14, 'triangle', 0.12, 0.7), 90);
    } else if (k === 'magnet') this.tone(260, 0.7, 'sine', 0.14, 3);
    else if (k === 'undo') {
      this.tone(900, 0.35, 'sine', 0.15, 0.35);
      this.tone(1300, 0.25, 'triangle', 0.06, 0.4);
    }
  }

  // the Blender: two detuned saws through a filter that opens as it spins up
  whirr() {
    const { ac, muted, master } = this.#engine;
    if (muted || !ac) return;
    const t = ac.currentTime,
      f = ac.createBiquadFilter(),
      g = ac.createGain();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(400, t);
    f.frequency.linearRampToValueAtTime(2200, t + 3);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.09, t + 0.3);
    g.gain.setValueAtTime(0.09, t + 3);
    g.gain.exponentialRampToValueAtTime(0.001, t + 3.6);
    f.connect(g).connect(master);
    for (const d of [0, 7]) {
      const o = ac.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(60 + d, t);
      o.frequency.exponentialRampToValueAtTime(210 + d, t + 3.1);
      o.connect(f);
      o.start(t);
      o.stop(t + 3.7);
    }
  }

  party() {
    [523, 659, 784, 1046, 1318].forEach((f, i) => setTimeout(() => this.tone(f, 0.14, 'square', 0.045, 1.02), i * 55));
    setTimeout(() => this.tone(1568, 0.45, 'triangle', 0.1, 1.4), 300);
  }

  fanfare() {
    [
      [523, 0],
      [659, 120],
      [784, 240],
      [1046, 360],
      [784, 520],
      [1046, 640],
    ].forEach(([f, d]) => setTimeout(() => this.tone(f, d > 500 ? 0.35 : 0.16, 'triangle', 0.13, 1.01), d + 700));
  }

  warn() {
    this.tone(700, 0.16, 'square', 0.05, 0.85);
    setTimeout(() => this.tone(520, 0.3, 'square', 0.05, 0.7), 170);
  }

  // the smoothie drains: nine random glugs, falling (it draws its random numbers now, in the game's order)
  gurgle() {
    for (let i = 0; i < 9; i++)
      setTimeout(() => this.tone(rnd(140, 300) - i * 8, 0.14, 'sine', 0.16, 0.45), i * 150 + rnd(0, 60));
  }

  // ---------- the page ----------

  // a Mega splash's star lands beside the score
  star() {
    this.tone(1568, 0.18, 'sine', 0.12, 1.3);
    this.tone(2093, 0.3, 'triangle', 0.07, 1.2);
  }

  // the power-up meter fills
  meterFull() {
    this.tone(1046, 0.2, 'triangle', 0.1, 1.5);
  }

  // an earned power-up lands in its button
  landed() {
    this.tone(1318, 0.12, 'sine', 0.1, 1.3);
  }

  // a new look or song picked
  picked() {
    this.tone(620, 0.12, 'triangle', 0.1, 1.6);
    setTimeout(() => this.tone(930, 0.14, 'triangle', 0.08, 1.2), 80);
  }

  // an aim dragged back above the jar: no drop
  cancel() {
    this.tone(360, 0.14, 'sine', 0.1, 0.7);
  }

  // the volume slider let go: a tick at the new level
  tick() {
    this.tone(620, 0.12, 'triangle', 0.1, 1.6);
  }
}
