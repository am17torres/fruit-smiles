// How the game tells the rest of the program what happened (Observer). Handlers run at once, in the order they were
// added, inside the emit: the game emits each event at the exact point the sound, the HUD or the replay must react,
// because some of them draw random numbers or read the game's state, and that order is part of how the game plays.
// The events the game emits are listed in game.js.
export class GameEvents {
  #handlers = new Map();

  // calls fn(...args) whenever `name` is emitted; returns this, to chain
  on(name, fn) {
    const hs = this.#handlers.get(name);
    if (hs) hs.push(fn);
    else this.#handlers.set(name, [fn]);
    return this;
  }

  emit(name, ...args) {
    const hs = this.#handlers.get(name);
    if (hs) for (const h of hs) h(...args);
  }
}
