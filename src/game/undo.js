// Undo takes back the last drop. Just before each drop the game keeps a memento of everything a drop can change (the
// fruit in the jar, copied, and the scoreboard's, the hand's, the rewards' and the climb's own snapshots); Undo puts it back. Only
// the last drop can be taken back, and only once: whatever changes the jar another way (the Blender, a Fruit Party, a
// new game) forgets it.
export class UndoHistory {
  #memento = null;

  // whether there is a drop to take back
  get ready() {
    return this.#memento !== null;
  }

  // the memento itself, left in place (to save it with the game, see saved-game.js)
  get memento() {
    return this.#memento;
  }

  keep(memento) {
    this.#memento = memento;
  }

  forget() {
    this.#memento = null;
  }

  // the memento of the last drop, which is then gone
  take() {
    const m = this.#memento;
    this.#memento = null;
    return m;
  }
}
