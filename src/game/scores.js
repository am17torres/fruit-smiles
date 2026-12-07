// The game in play's score, and the record book: the best game there has been.

// The best game is the one with the most MEGA SPLASH stars; between games with as many stars, the most points.
export function beats(s1, p1, s2, p2) {
  return s1 > s2 || (s1 === s2 && p1 > p2);
}

// what a fruit is worth when it goes into a smoothie or a shockwave bursts it (a Rainbow: 10)
export const juice = t => (t < 0 ? 10 : (t + 1) * (t + 2) * 3);

export class Scoreboard {
  score = 0;
  stars = 0; // MEGA SPLASH stars, up to 3
  combo = 0; // merges in a row, each within 1.1 s of the one before
  topCombo = 0;
  lastMerge = -9; // game time of the last merge
  biggest = -1; // the biggest fruit made this game (tier)
  seen = -1; // the biggest fruit seen this game, as far as the fruit guide goes

  // a new game
  reset() {
    this.stars = 0;
    this.score = 0;
    this.combo = 0;
    this.topCombo = 0;
    this.biggest = -1;
    this.seen = -1;
  }

  // a merge at game time `time`: within 1.1 s of the one before it adds to the combo, up to cap; returns the combo
  merged(time, cap = Infinity) {
    this.combo = time - this.lastMerge < 1.1 ? this.combo + 1 : 1;
    this.combo = Math.min(this.combo, cap);
    this.lastMerge = time;
    this.topCombo = Math.max(this.topCombo, this.combo);
    return this.combo;
  }

  // fruit t is in the jar: true if it's the biggest seen yet this game
  see(t) {
    if (t <= this.seen) return false;
    this.seen = t;
    return true;
  }

  // for Undo (see undo.js): what a drop can change
  snapshot() {
    return { score: this.score, stars: this.stars, biggest: this.biggest, topCombo: this.topCombo };
  }
  restore(m) {
    this.score = m.score;
    this.biggest = m.biggest;
    this.topCombo = m.topCombo;
    this.stars = m.stars || 0;
  }
}

// The best game, kept in storage as one record, so its stars and points always belong to the same game. A copy of the
// game from before stars kept only its points (fs_best): those count as a game with no stars, and fs_best still holds
// the most points any game made, for those copies to read. Another copy of the game (another tab) may save a better
// record at any time.
export class RecordBook {
  score = 0;
  stars = 0;
  // the record as this game began: beating it is a new best
  scoreBefore = 0;
  starsBefore = 0;
  #store;

  // store: where the record is kept (core/storage.js)
  constructor(store) {
    this.#store = store;
    ({ score: this.score, stars: this.stars } = this.#read());
    this.newGame();
  }

  // a game begins: the record it plays against is the one there is now
  newGame() {
    this.scoreBefore = this.score;
    this.starsBefore = this.stars;
  }

  // whether a game with these stars and points beats the record
  beatenBy(stars, score) {
    return beats(stars, score, this.stars, this.score);
  }

  // whether a game with these stars and points is the record, and beat the one there was when it began
  isNewBest(stars, score) {
    return beats(stars, score, this.starsBefore, this.scoreBefore) && score === this.score && stars === this.stars;
  }

  // keeps the better of the stored record, this one, and a game with these stars and points
  save(stars, score) {
    let rec = this.#read();
    if (beats(this.stars, this.score, rec.stars, rec.score)) rec = { score: this.score, stars: this.stars };
    if (beats(stars, score, rec.stars, rec.score)) rec = { score, stars };
    this.score = rec.score;
    this.stars = rec.stars;
    this.#store.set('fs_record', rec);
    this.#store.set('fs_best', Math.max(+this.#store.get('fs_best', 0) || 0, this.score));
  }

  // takes up the stored record if another copy of the game saved a better one; returns whether it did
  reload() {
    const r = this.#read();
    if (!beats(r.stars, r.score, this.stars, this.score)) return false;
    this.score = r.score;
    this.stars = r.stars;
    return true;
  }

  #read() {
    let r = { score: 0, stars: 0 };
    const j = this.#store.get('fs_record', null);
    if (j && typeof j === 'object')
      r = {
        score: Math.max(0, +j.score || 0),
        stars: Math.min(3, Math.max(0, +j.stars || 0)),
      };
    const old = +this.#store.get('fs_best', 0) || 0;
    return beats(0, old, r.stars, r.score) ? { score: old, stars: 0 } : r;
  }
}
