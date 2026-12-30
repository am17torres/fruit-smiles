# Working on Fruit Smiles

## Guiding principle: keep the user's goal in front, and timebox side quests

Every task has a goal the user asked for (e.g. "make the tests faster"). When something unexpected gets in the way
(a flaky test, a failure only on CI, a layout edge case), stop before digging and ask:

1. **Does this block the goal, and how much?** Say how likely it is and what it costs: for players (how many, how
   visible) and for the work (does it block every deploy, or one run in ten?).
2. **What are the options?** Usually: fix the cause, adjust the test (a tolerance, a wait), or accept it and note it.
   Name them with a rough cost each.
3. **Ask before the second attempt.** One quick, obvious fix is fine. If it doesn't hold, present the options and a
   recommendation instead of trying a third and fourth idea in silence. The user decides how much an edge case is worth.
4. **Use the cheapest check.** Reproduce locally before pushing to CI to find out; measure once, broadly (every case),
   rather than fixing one case per CI run.

Lesson behind this: speeding up the test suite turned into three rounds of CI runs over a score-box layout case
(scores in the millions on a 320px phone) that only failed on GitHub's runner. The cause, a different Fredoka build
from Google Fonts, was worth fixing, but the user should have been asked after the first failure, with "loosen the
test" on the table.

## Tests

See `docs/testing.md`. In short:

- `npm test` runs only the suites the changes affect, and says why (the unit tests always run). Use it while working.
- `npm run test:unit`: the rules of play in Node, in under a second (`tests/unit/`).
- `npm run lint` and `npm run format:check` (`npm run format` fixes the layout); CI runs both.
- A change that should only move code: `node tools/parity.cjs --base <commit>` checks it behaves exactly the same.
- `npm run test:full` (about 2 minutes) before merging into main. GitHub runs it on pull requests and on main as a
  check; Pages publishes main by itself, so run it before merging, not after.
- The browser tests move the game's clock by hand (`g.play(ms)`, `g.until(fn)`) and seed its chance, so a failure is
  never bad luck: it fails again on the next run. Never wait for real time in one (the meta test checks).
- Never skip or delete a test to get green. Changing a tolerance is fine when the user agrees.

## The game

- The code is ES modules in `src/`, layered, with `src/main.js` as the composition root; styles in `css/game.css`;
  `index.html` has the markup. Read `docs/architecture.md` before adding a feature: the layers, the Game and its
  events, and recipes for a new power-up, event, special, page or setting.
- No bundler and no packages in the game. Pages serves the files as they are.
- After any change in `src/` or `css/`, run `npm run stamp`: it rewrites the versioned URLs in `index.html` so a new
  page never runs with an old cached module. The meta test fails if you forget.
- Fredoka ships in `fonts/`; don't load fonts or other assets from third parties, or the layout can differ between
  players and between test machines.
- `npm run og` remakes the share picture, `npm run icons` the icons, both from the game itself.

## Trying things out: the experiments page

Versions being tried out are played on one public Claude artifact, "Fruit Smiles (experiments)"
(https://claude.ai/artifact/KgRBNWMbsbx9iTmAqnM4e2, slug `97456754-39c0-42de-975b-f289a0aa56ff`), beside Main. Anyone
with its link can play it, and each upload reaches them at once. Add each experiment there, in one upload
(`npm run experiment -- <id>`); never make a new artifact for an idea. When a change has more than one version worth
trying, make them one experiment's variants rather than picking one alone. Merging into main drops the merged
experiment's switches first, then clears the page. `docs/experiments.md` has both procedures.
