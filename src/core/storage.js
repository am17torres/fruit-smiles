// The game's saved settings and records, in localStorage as JSON. Never throws: with storage blocked or full (private
// browsing, say) reads give the default and writes are dropped, and the game plays on without saving.

export const store = {
  get(k, d) {
    try {
      const v = localStorage.getItem(k);
      return v == null ? d : JSON.parse(v);
    } catch (e) {
      return d;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem(k, JSON.stringify(v));
    } catch (e) {}
  },
};
