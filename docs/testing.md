# Testing

The tests are split by kind, one file each, so a change only waits for the suites it can affect. The unit tests run the
rules of play in Node with no browser; the other suites open the game in headless Chromium (Playwright).

| suite | file | covers | about |
|---|---|---|---|
| unit | `unit/*.test.mjs` | the Game driven by script (drops, merges and near merges, ovals tipping into gaps, Undo, game over, rewards, the climb, determinism), the same game on every kind of screen, its parts, the GIF encoder, and the shape of the code (layers, no cycles) | under 1 s |
| meta | `meta.test.cjs` | link-preview tags, icons, manifest, the bundled font, the version stamps in `index.html` (no browser) | 1 s |
| audio | `audio.test.cjs` | music, effects, the volume slider, interruptions | 30 s |
| powerups | `powerups.test.cjs` | rewards, Blender, Fruit Party, Undo | 40 s |
| splash | `splash.test.cjs` | Mega splash, stars, score and best, a jar too full | 30 s |
| play | `play.test.cjs` | dropping, merging, fruit shapes, sizes, colours | 30 s |
| layout | `layout.test.cjs` | layout on phones, tablets, sideways; the HUD | 30 s |
| menus | `menus.test.cjs` | fruit guide, power-ups page, pause menu, Store | 15 s |
| saved-game | `saved-game.test.cjs` | leaving a game and coming back to it | 10 s |
| replay | `replay.test.cjs` | recording, the replay screen, saving | 30 s |

Times are for each file alone, on a 4-core machine.

## Time and chance belong to the test

A test does the same thing every run, on any machine. If one fails, it fails again when you run it again: there is no
"just re-run it". That holds because the page never moves by itself:

- **Time.** `openGame()` gives the page a clock that the test moves by hand (`tests/page-clock.cjs`): the timers, the
  animation frames, `performance.now` and the page's animations all follow it. `g.play(ms)` lets the game play for ms;
  `g.until(fn, arg, ms)` plays until something is so. Between two lines of a test, nothing in the game moves. It also
  runs faster than life: 11 seconds of play take about 2.
- **Chance.** `Math.random` is seeded, so every run deals the same fruit.
- **The browser's own work** (loading a picture, making a GIF, telling another tab) is not on that clock.
  `g.eventually(fn)` waits for it.

The rules, which the meta suite checks: no `waitForTimeout`, `waitForFunction`, `waitForSelector` or `Date.now` in a
browser suite. They wait for real time to pass, which gives a busy machine less play than a quick one. Before this, 4 of
the last 7 full runs failed somewhere, in one test or another.

`openGame({ realTime: true })` keeps the page's real clock, for what can only be measured in real time: the audio
suite (sound plays on the sound card's time) and what recording a frame costs.

A test can still pass by luck, if it only holds for the fruit this seed deals. Try others, and other screens:
`FS_SEED=7 FS_HZ=120 npm run test:only -- play`.

## Commands

- `npm test` runs the suites the changes on this branch can affect (since it left `origin/main`, including
  uncommitted and new files), and prints which ones it picked and why. `unit` and `meta` always run. It also warns
  when the version stamps in `index.html` are out of date (`npm run stamp`).
- `npm run test:unit` runs only the unit tests.
- `npm run test:only -- audio menus` runs the suites you name.
- `npm run test:full` runs everything (about 2 minutes). Run it before merging into main.
- `node tools/test-changed.cjs --dry` shows what `npm test` would run without running it.

How `npm test` picks (`tools/test-changed.cjs`): a test file picks itself. Shared test helpers pick every suite that
opens the game. `music/` picks audio and menus, `styles/` and `art/` pick play and menus. Icons, `og.png`, the
manifest, `tools/`, `package.json` and the lint and format configs pick meta. Docs pick nothing.

- Code in `src/` is picked by path. For example, `audio/` picks audio, `replay/` picks replay, the specials pick
  powerups and splash, and `ui/hud.js` picks the suites that look at the HUD.
- Anything the whole game rests on runs every game suite: `main.js`, `core/`, `physics/`, `render/`, `testing/`, and
  the rest of `game/`, `content/` and `ui/` (the Game itself, the fruit table, layout, controls, the frame loop).
- `css/game.css` lines are matched by their words (`music`, `clip`, `@media`, `blend`...).
- `index.html` lines are matched by where they are: the tags at the top and the version stamps pick meta; the markup
  is matched by its words.
- A line that matches no suite's words runs every game suite.

There are two other checks:

- `npm run lint` (ESLint: undefined names, unused code, browser globals in the rules of play) and
  `npm run format:check` (Prettier) cover `src/` and `tests/unit/`.
- For a change that should not change behaviour (a refactor), `node tools/parity.cjs --base <commit>` plays scripted
  sessions on both commits and compares the game state, the canvas pixels, the markup, saved data and the sounds,
  exactly, every few frames (about 1 minute). It uses the browser tests' clock and seeded chance.

This is a quick check while you work. It can miss things, which is why the full suite is the gate to the live site.

## On GitHub

`.github/workflows/tests.yml` runs lint, the formatting check and the full suite on every pull request into main and
every push to main. GitHub
Pages publishes main by itself ("Deploy from a branch"), so the run is a check, not a gate: if it goes red, main has
a problem to fix. Making it a gate (Pages source "GitHub Actions" with a deploy job) was tried and its deploy step
failed; if it's tried again, copy GitHub's own Pages workflow, with a separate build job and deploy job.
