// The game under way, kept in the store so that leaving the page (a refresh, a closed tab, a phone that drops a page in
// the background) doesn't lose it. It's saved with each drop and as the page is left (ui/session.js), and taken up
// again when the page opens. Everything that matters to play is kept: the jar, the score, the hand, the power-ups, the
// climb, Undo's last drop, a jar being judged too full, and a special under way. What only passes (juice, words, the
// shake) isn't. Game time goes on from where it was, so every time kept on a fruit still holds.
// A demo isn't saved, nor does it touch the game that is; a game that has ended, or not begun, clears it.

import { rad } from '../content/fruits.js';
import { Blender } from './specials/blender.js';
import { FruitParty } from './specials/party.js';
import { Shockwave } from './specials/shockwave.js';
import { Fruit } from './fruit.js';

const KEY = 'fs_game';

// what a saved game looks like: one of another version is left alone. Add 1 when a change here, to the jar's size or to
// the fruit table would make an old one wrong.
const VERSION = 1;

// A fruit as plain data. Left out: its parts and what else fit() works out again, and the fruit a Magnet pulls it
// towards (it finds it again at the next step).
function pack(b) {
  const o = { ...b };
  for (const k of ['P', 'mag', 'c', 's', 'im', 'ii', 'e', 'hx', 'hy', 'i', 'multi', 'round']) delete o[k];
  return o;
}

export class SavedGame {
  #game;
  #store;
  #at = null; // the game time it was last saved or taken up

  // game: the game to save; store: where (core/storage.js)
  constructor({ game, store }) {
    this.#game = game;
    this.#store = store;
  }

  listen(events) {
    events
      .on('newGame', () => (this.#at = null))
      .on('dropped', () => this.#write())
      .on('gameOver', () => this.#write());
    return this;
  }

  // The page is being left: saves the game under way. Not if no time has passed since it was last saved or taken up: a
  // copy of the game left paused in another tab then never puts its old jar over the one played since.
  save() {
    if (this.#game.clock.time !== this.#at) this.#write();
  }

  #write() {
    const game = this.#game;
    if (!game.playing || game.demo) return;
    this.#at = game.clock.time;
    const begun = game.physics.bodies.length || game.blend || game.scores.score;
    this.#store.set(KEY, begun && !game.over ? this.#snapshot() : null);
  }

  // takes up the saved game, if there is one; returns whether there was. The game it's given is a new one.
  restore() {
    const game = this.#game,
      m = this.#store.get(KEY, null);
    if (!m || m.v !== VERSION) return false;
    try {
      this.#restore(m);
    } catch (e) {
      // not a saved game after all: a new one
      game.newGame();
      return false;
    }
    this.#at = game.clock.time;
    game.events.emit('restored');
    game.events.emit('changed');
    game.events.emit('handChanged');
    return true;
  }

  #snapshot() {
    const { clock, physics, scores, records, hand, rewards, climb, danger, undoHistory, magnet, party, blend, shock } =
      this.#game;
    // a fruit hopping is put back where it took off: it hops again
    const hop = (party || magnet).hop,
      fruit = physics.bodies.map(b => {
        const o = pack(b);
        return b === hop?.m ? { ...o, x: hop.x0, y: hop.y0, ghost: false } : o;
      });
    const undo = undoHistory.memento;
    return {
      v: VERSION,
      time: clock.time,
      uid: this.#game.uid,
      fruit,
      scores: { ...scores },
      before: { scoreBefore: records.scoreBefore, starsBefore: records.starsBefore },
      hand: { ...hand.snapshot(), aimX: hand.aimX, cool: hand.cool },
      rewards: rewards.snapshot(),
      climb: climb.snapshot(),
      danger: { ...danger },
      undo: undo && { ...undo, fruit: undo.fruit.map(pack) },
      magnet: { until: magnet.until, from: magnet.from, hop: magnet.hop && [magnet.hop.an.id, magnet.hop.m.id] },
      party: party && { n: party.n, pts: party.pts },
      blend: blend && { ...blend, kept: blend.kept.map(K => ({ ...K, b: pack(K.b) })) },
      shock: shock && { ...shock },
    };
  }

  #restore(m) {
    const game = this.#game,
      { clock, physics, scores, records, hand, rewards, climb, danger, undoHistory, magnet } = game;
    const unpack = o => {
      const b = Fruit.restore(o, { R: rad(o.t) });
      game.fit(b);
      b.remember();
      return b;
    };
    clock.time = m.time;
    game.uid = m.uid;
    // the specials first: a Blender is made from the fruit in the jar, and this one has its own already
    if (m.blend)
      game.blend = Object.assign(new Blender(game, []), m.blend, {
        kept: m.blend.kept.map(K => ({ ...K, b: unpack(K.b) })),
      });
    physics.bodies = m.fruit.map(unpack);
    Object.assign(scores, m.scores);
    Object.assign(records, m.before);
    hand.restore(m.hand);
    rewards.restore({ ...m.rewards, pw: { ...rewards.pw, ...m.rewards.pw } });
    climb.restore(m.climb);
    Object.assign(danger, m.danger);
    if (m.undo) undoHistory.keep(m.undo);
    if (m.party) game.party = Object.assign(new FruitParty(game), m.party);
    if (m.shock) game.shock = Object.assign(new Shockwave(), m.shock);
    magnet.from = m.magnet.from;
    magnet.until = m.magnet.until;
    if (m.magnet.hop) {
      const [an, twin] = m.magnet.hop.map(id => physics.bodies.find(b => b.id === id));
      magnet.hopOnto(game, an, twin);
    }
  }
}
