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

- `npm test` runs only the suites the changes affect, and says why. Use it while working.
- `npm run test:full` (about 4.5 minutes) before merging into main. GitHub runs it on pull requests and on main as a
  check; Pages publishes main by itself, so run it before merging, not after.
- Never skip or delete a test to get green. Changing a tolerance is fine when the user agrees.

## The game

- Everything is in `index.html`. Fredoka ships in `fonts/`; don't load fonts or other assets from third parties, or
  the layout can differ between players and between test machines.
- `npm run og` remakes the share picture, `npm run icons` the icons, both from the game itself.
