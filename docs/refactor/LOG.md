# Refactor log

What happened, in order: decisions, measurements, surprises and blockers. The plan is in `PLAN.md`.

## Phase 0: safety net

- Baseline on `912521b` (untouched): full suite **147/147 pass, 4 min 19 s**.
- Strict mode: ES modules are always strict; the script was linted as a module (ESLint `no-undef`) and assigns no
  undeclared names, so the move is safe. Dead code found on the way: `SX`, `SY`, `GIFT`, and an unused `L` in `hud()`.
- Parity probe (`tools/parity.cjs`, 10 sessions, ~55 s): self-check run twice, identical. Mutation-tested: it catches
  a rolling-resistance change in the 7th significant digit, a 0.1 px change in the jar's rim, and one random number
  drawn fewer in the Blender's gurgle. A changed message was missed at first because no session reached the "Phew!"
  path; the overflow session now pops fruit to rescue a too-full jar once, and catches it.
- Things the probe leaves out because the browser does them on its own real-time schedule, not the game's: the
  tray's scroll-edge fade classes (scroll events), focus on an element that was just hidden or disabled, and sound
  and animation timing (`pending`, `musAt`, `acState`, `musOn`). The E2E suites cover those.
- Performance baseline: about **3.0-3.3 ms a frame** for a packed jar of 27 fruit at 2x pixels (physics, drawing and
  replay recording together; noise about ±0.3 ms).
- Python art tools (`fit-sprites.py`) need scipy, which this machine lacks: installing it to verify the retargeted
  tool later.

## Phase 1: lift and shift

- `css/game.css` and `src/main.js` hold the styles and script byte for byte, then formatted with Prettier: parity
  identical to `912521b` at each step.
- Full suite after the move: 145/147. Both failures looked at:
  - the meta test's font check expected double quotes; Prettier writes single ones. The test now accepts either.
  - play: "the store's Fruit section switches the look mid-game without moving a single fruit" saw a fruit move
    100 units. It passes on its own (twice). The test gives a falling pile a fixed 7 s of *real* time to settle;
    the game's clock slows when frames are slow (dt is capped), and I was running lint at the same time, so the pile
    was still falling. **Load-sensitive test, not a regression.** Option for later (yours to decide): wait until the
    pile is still instead of a fixed time. From here on nothing heavy runs beside the E2E suite.
  - My slip: I unwrapped the script's outer `{}` block while that suite was running (it reads files live).
    Equivalent code, confirmed by parity; the final full run is done on a quiet machine.
- Shared state: the 78 module-level `let`s that functions share became properties of 16 objects named for what will
  become their classes (`clock`, `art`, `contents`, `fx`, `scores`, `hand`, `game`, `danger`, `rewards`, `history`,
  `specials`, `snd`, `view`, `world`, `ui`, `input`), with a scope-aware codemod rather than search and replace (it
  handles shorthand properties, destructuring, and the locals that shadow globals, such as `S` in `shockTick`).
  Checked first that none of the new names shadows a browser global the script uses. Parity: identical.

## Phase 2: leaf modules

- Data to `src/content/` (fruit table, styles, skins, power-ups), helpers to `src/core/` (maths, colour, storage, the
  DOM lookup), the world's size to `src/physics/units.js`. Dead code removed: `SX`, `SY`, `GIFT`.
- The shapes (`geometry.js`) and styles (`styles.js`) are written by `tools/fit-sprites.py`. Prettier had already
  reformatted them in phase 1, which broke the tool's patterns; they are restored to the tool's compact layout and
  left out of Prettier. Both art tools now read and write those files. Checked by running the old tool on the base and
  the new one on the branch, each in a scratch copy with `--keep-geo`: byte-identical shapes, styles and all six
  pictures; `make-template.py`'s pictures identical, its JSON differing only in the source label it records. (scipy
  installed for this.)
- The GIF and WebP encoders take their inputs as arguments (`src/replay/`), with a `ByteWriter` class and the LZW
  dictionary as an object. Parity hashes the files made: identical.
- **Browser baseline: unchanged.** The new classes use private fields and methods (Safari 15, Chrome 84, Firefox 90)
  and `??=` (Safari 14, Chrome 85, Firefox 79). The original already needed more: it draws with the canvas's
  `roundRect`, with no fallback (Safari 16, Chrome 99, Firefox 112). So the refactor costs no player a browser that
  could run the game before. (An earlier version of this note had the original's baseline as Chrome 80, from optional
  chaining alone; `roundRect` is the newest thing it uses.)

## Phase 3: the domain

- `FruitShapes`, then physics as its own layer: part maths, `Body`, `Fruit extends Body`, `PhysicsWorld` with a
  contact listener. Frame time on the packed-jar benchmark: 2.83 ms against 2.78 ms on the base (noise is ±0.3 ms).
- Effects (`Particles`, `Announcer`, `Shake`), `Clock`, `Scoreboard` and `RecordBook`, `Hand`, `OverflowJudge`,
  `Rewards`, `UndoHistory` with snapshots (Memento). Parity identical after each.
- **Flaky tests, measured (not regressions).** The full suite on the branch (at "Scoreboard and RecordBook") failed one
  test: "the store's Fruit section switches the look mid-game without moving a single fruit" (a fruit moved 7.76
  units; the limit is 2). The same full suite on the untouched base `912521b`, run the same way right after, failed
  the same test (16.07 units) and also "tapping the title 5 times starts a nearly full jar with a Blender ready"
  (pile top at 177, line at 0). Run alone, the style test passed 5 of 5 on both. Cause: these tests give the physics a
  fixed amount of *real* time (7 s) to settle a pile dropped from far above the jar; the full suite runs two files at
  once, frames get slow, the game clock caps each frame's step, so less game time passes and the pile is still
  moving. Options for you: (a) leave as is (fails now and then under load, on main too); (b) have those tests wait
  until the pile is still, or step the game clock rather than wait on the wall clock (more robust, a small test
  change); (c) loosen the limit (hides real shifts; not recommended). I've left the tests unchanged.
- `Game` (`game/game.js`), the aggregate, takes ownership of the clock, the physics world and its contact rules, and
  every rule object above; main.js makes one and destructures its parts, so the drawing and UI code read them as
  before. Spawning, dropping, merging, the Mega splash and its `Shockwave`, rewards and unlocks move in. What the
  player sees or hears they tell through `GameEvents` (Observer), emitted where the old code called the sound or the
  HUD. Parity identical.
- Caught by parity, not by lint: renaming `prep` to the method `game.fit` turned `bodies.forEach(prep)` into
  `forEach(game.fit)`, which loses its `this` (Undo broke). The codemod now warns whenever a function used as a value
  becomes a method.
- The specials become classes, each a small state machine the game steps and ends: `FruitParty`, `Blender`, `Magnet`
  (`game/specials/`), and `Demos` builds the demo jars. Power-ups, the Pop and Grow taps, Undo, a new game, game over
  and the frame's step (`game.step(dt)`) move into `Game`. main.js now only turns clicks and keys into calls on the
  game (after waking the audio, as before) and turns the game's events into sound, HUD and replay badges. The probe
  covers every path that moved: each power-up, Undo by both buttons and the Z key (and after game over), the three
  demos and game over. Parity identical.
- The codemod had two bugs, both caught before anything was committed (a syntax error, then an overlap it refused):
  references nested in a dropped declaration were checked against only the nearest one, and a comment trailing code
  on its line was taken for the next declaration's. Both fixed.

## Phase 4: presentation

- The full suite at "specials, power-ups, undo and the frame step" (7b64c3a): 147 of 147 passed.
- Sound becomes `AudioEngine` (the context, master volume and `tone`), `Sfx` (every effect by name; it subscribes to the
  game's events itself) and `MusicPlayer` (`src/audio/`). The page's own sounds are named too (`sfx.picked()`,
  `sfx.cancel()`...), not loose `tone()` calls.
- **The probe now hears.** Until now it compared state, pixels, markup and storage, but not sound, so a sound effect
  broken by the move would have passed. It now logs every audio node the game makes and every value set on one, in
  order, as a running hash in each sample. Checked both ways: identical against the base, and a pop pitched 1 Hz
  higher is caught at the first merge.
- Drawing: `FruitPainter` (`render/fruit-painter.js`: a fruit in the current style, sprite or vector, with its face)
  and `JarRenderer` (`render/jar-renderer.js`: the frame). Each gets what it reads through its constructor (the game,
  the canvas, the painter, the layout); nothing imports main.js. Made with a new codemod (functions to methods, deps
  injected); lint caught the one thing it got wrong (a dep in a parameter default), and the codemod now refuses that
  case. Parity identical.
- Instant replay becomes one class, `InstantReplay` (`replay/instant-replay.js`): the recording, its badges, the
  dialog and saving. Its state object (`clip`) became its own documented fields; play pausing while the dialog shows
  is a pair of hooks the page passes in, so the replay doesn't reach into input or the music. Its setup (canvas size,
  the save capability, badge icons taken from the tray's buttons) runs in the constructor, made where it was before,
  after main.js has built the tray. Parity identical (the replay session compares the saved files' hashes).
- The test API (`window.__fs`) moves to `testing/test-api.js`, its body verbatim: a facade made from the parts it is
  given. Same members, same shapes (the tests and the probe both read it). Parity identical.
- The look: `ArtStyle` (`render/art-style.js`) is the fruit's style and its sprite sheet, with loading, switching and
  refitting the jar's fruit; `Skins` (`ui/skins.js`) is the jar, scene and song picked in the Store. The codemod's
  unbound-method warning caught three skin methods passed as values (to the renderer and the test API); they're
  wrapped. Parity identical.

### 4.x — HUD becomes a class (`src/ui/hud.js`)

- `Hud({ ui, game, view, painter, shapes, sfx })`: refresh() (was `hud()`), meter, award (was `meterAward`), flyStar,
  starRow, drawNext, ladder, drawLegend, trayFit. The fruit icon moved onto `FruitPainter.icon` first (it was a free
  function of main.js the HUD, the guide and the test API share).
- The two places that passed a HUD function as a value (the test API's `hud`, the tray's scroll listener) now pass an
  arrow, so the method keeps its `this`.
- Parity: all sessions identical. main.js: 1264 → 917 lines.

### 4.x — Layout and Viewport (`src/ui/layout.js`)

- `Viewport`: the shared `view` object becomes a class with the same fields (W, H, dpr, S, OX, OY, laidFor) and
  `toWorld(e)`, which was a free function of main.js.
- `Layout({ view, hud, ui, canvas })`: fit() (was `layout()`), check() (was `fitCheck()`), watch() (the resize,
  orientation and visual-viewport listeners, registered at the same point of boot as before, in the same order).
- Parity: all sessions identical.

### 4.x — The menus' pages (`src/ui/pages.js`, `guide.js`, `store-page.js`)

- `Pages({ ui, onOpen, onClose })`: open(id, from), close(); `listFade` with it. What opening and closing a page does
  besides (the restart question goes away; the music follows the Store) is the composition root's, as callbacks.
- `Guide({ ui, pages, painter })`: openFruit (was `openGuide`), openPowers.
- `StorePage({ art, shapes, painter, renderer, sound, skins, sfx, pages, musicSync })`: open, pickStyle, preload
  (was `preloadStyles`), restyle (was `storeArt`); the style and skin lists are private.
- `FruitPainter.iconURL(t)`: the fruit icon as a picture (was `guideIcon`), used by the guide and the Store.
- Slip caught before commit: the codemod ran on Guide before `pages` existed in main.js, so the import fixer made the
  new modules import it from main.js (a cycle). Fixed by hand; the check that nothing imports main.js is now part of
  every step, and becomes a test in phase 5.
- Parity: all sessions identical.

### 4.x — Session (`src/ui/session.js`), and the tray built by the HUD

- First a reordering with no new class, verified on its own: the power-up buttons and the centring of their icons
  became `Hud.buildTray()`, at the point of boot where the buttons were inserted; the instant replay is now made before
  the controls are wired (it reads the tray's icons as it is made, so they must be centred first, as before). Parity:
  identical.
- `Session({ game, sound, music, skins, ui, replay, layout, hud, input })`: start, setPause, askRestart (was `rsAsk`),
  labelSwitches (was `optLabels`), showGameOver, musicSync, undo, startDemo, playLabel, play, hashChanged. The demo
  table became a private method; `fsOK` and Play's words became fields. A dead `$('play').onclick = start` (overwritten
  a few lines later by the demo-aware handler) is gone.
- Parity: all sessions identical.

### 4.x — Controls and Aim (`src/ui/controls.js`)

- `Aim`: the press on the jar (pressing, pressArm, cancelAim), was the shared `input` object; named `aim` everywhere
  (the renderer, the session, the test API's internals; the `window.__fs` shape is unchanged).
- `Controls({ canvas, view, aim, ui, game, sound, sfx, hud, layout, pages, guide, storePage, session, replay }).wire()`:
  every listener and button handler of main.js, grouped into private methods (wake the sound, records saved by
  another copy, pointer, keys, tray, menus, game buttons, options, title and demo links, clips). Listeners of one
  type on one target are registered in the same order as before (the two `keydown` handlers on window above all); the
  title's tap counter became private fields.
- The worker restarted mid-step once; the step's script had failed on an ambiguous anchor before writing anything, so
  nothing was half-done. The script now asserts each anchor's count.
- Parity: all sessions identical, before and after the rename.

### 4.x — The shared `ui` bag is gone

- Each piece of state now lives with its owner: `Hud` (pending power-up counts and the legend flag, public because the
  frame loop and the test API read them; the meter's award, the flights in progress and when a special arrived,
  private), `Pages.page` (and the menu it came from, private), `Guide`'s fruit pictures (private, dropped by
  `restyle()`).
- The page's reactions to the game's events moved into the classes that react, as `listen(events)`, the same way
  `Sfx` already did (Observer): `Hud.listen` (scores, tray, next fruit, legend, stars, power-ups, the hint for a power-up
  waiting for a tap), `Session.listen` (game over, revived by Undo), `InstantReplay.listen` (power-up badges). For each
  event name the listeners run in the same order as before (the sound first).
- `artChanged` is three calls: `guide.restyle()`, `storePage.restyle()`, `hud.restyle()`.
- Parity: all sessions identical.

### 4.x — FrameLoop, and main.js as the composition root

- `FrameLoop({ game, layout, renderer, hud, replay })`: the frame function and its `last` time, as a class; its
  requestAnimationFrame callback is made once (a bound field), not per frame.
- main.js (now ~190 lines) only makes the parts, hands each what it works with, and starts the game: the same order of
  construction and of side effects as before. Its header states the layering, which holds today: content/core ←
  physics/game ← render/audio ← ui/replay ← testing (each imports only layers to its left; nothing imports main.js).
- A comment orphaned by a codemod earlier (the dragon fruit's bracts, "drawn top to bottom: like real scales") went
  back where it belongs. Phase 5 adds a broad check: every comment of the original script must be somewhere in src/.
- Parity: all sessions identical.

## Phase 5 — tooling, tests, cache-busting

Checkpoint first: the full browser suite on Phase 4's final commit (346150f): **147/147 pass**.

### Unit tests (`tests/unit/`, `npm run test:unit`, under a second)

- `game.test.mjs`: the Game aggregate driven headless by script, with a seeded Math.random: a drop comes to rest on the
  floor; two of a kind merge and score; the hand deals small fruit and passes next to held; **the same seed plays the
  same game** (determinism, the base for replays or networked play later); Undo restores the jar, score and hand; an
  overfull jar warns, allows one last drop, then ends; power-ups at score thresholds; a new game keeps the record.
- `domain.test.mjs`: GameEvents order, Scoreboard combos, beats/juice, RecordBook (old fs_best, another tab's
  record), Rewards thresholds and snapshot/restore, UndoHistory, OverflowJudge's state machine, Magnet, helpers.
- `gif.test.mjs`: the GIF encoder's output read back block by block: size, loop, one image per changed frame, delays.
- `architecture.test.mjs`: imports resolve; no packages; nothing imports main.js; each layer imports only its own and
  lower layers; physics knows nothing of the game; core imports nothing; no cycles; the domain loads in Node.
- Mutation checks (each injected, then reverted): a wider combo window, Undo forgetting the score, the game importing
  the HUD: each caught. The first Undo test missed "forgets the score" (its scenario never scored); fixed so the undone
  drop merges. Three first-run failures were wrong expectations in the new tests, not game bugs (the overflow judge
  says 'over' every frame once lost, by design; my game-over scenario re-enabled merging, so the jar recovered).

### Lint and format (`npm run lint`, `npm run format:check`; both in CI now)

- ESLint 10 (eslint 9 is out of support) and Prettier 3, pinned exactly in devDependencies; CI's existing install
  step installs them (checked). Rules are about mistakes, not style. The domain layer (content/, physics/, game/, the
  pure parts of core/) gets only JavaScript's built-in globals, so a browser API can't creep into the rules.
- Findings: a dead local in the HUD (`L = st.length`, dead in the original too) removed; `owns(kind, id)` keeps its
  parameters (the signature for when looks can be earned) with a reasoned disable comment.

### Cache-busting (`tools/stamp.cjs`, `npm run stamp`)

- Why: the game used to be one index.html, atomic. Now it is ~50 files, and GitHub Pages lets browsers keep each for
  10 minutes; a reload re-asks only for the page, so just after a deploy the new index.html could run with old cached
  modules: a mix of versions. The stamp gives every module, and the stylesheet, an address that changes with its
  contents (`src/ui/hud.js?v=…`), through an import map (modules import each other by plain path) plus modulepreload
  links (all modules fetched at once rather than one import level at a time).
- Checked in Chromium: 51 code requests, 51 distinct files, all stamped, none fetched twice; the game boots and plays.
  Browsers without import maps (Safari < 16.4) ignore the map and load plain paths, as before; every browser the game
  supports (it needs canvas roundRect) that has modulepreload also has import maps, so nothing loads twice.
- The meta suite fails if the stamps are stale (checked by editing a module without restamping); `npm test` prints a
  note too. The font test now accepts the stamped stylesheet link (same intent: the page uses css/game.css).
- Not covered (logged as follow-up): assets the code loads by path (music, art sheets) are not stamped; they change
  rarely and with new names in practice.

### `npm test` picks suites for src/ and css/

- Path rules for each part of src/ (e.g. src/audio → audio; src/ui/hud.js → powerups, splash, layout, play; physics,
  render, core, the layout, controls and frame loop → every game suite), words for css/ lines, index.html's head and
  stamps → meta. The unit tests always run. Checked with --dry against several bases.
- Parity after all of this (stamped page, HUD dead-code removal): all sessions identical.

### Comment audit (every comment of the original script, looked for in src/)

- 244 comments in the original script; 58 not found word for word. Triaged by a distinctive phrase each: all but two
  were reworded or rewrapped into a module or class header, or were section banners dropped on purpose (the modules
  are the sections now). Two had been lost when code moved, both rationale worth keeping: why the Blender keeps your
  biggest fruit safe (so it never costs you a Mega splash), and what tapping Rainbow again does. Both restored.
- The check is a one-off script (not a test: comments are free to change from here on).

### Performance: the original (912521b) against the refactor

Measured in headless Chromium; the harnesses are one-off scripts (described here, not committed).

- **Gameplay, CPU per frame** (the same 15 s scripted game: a fruit every 250 ms, merges and all; Chrome's own
  counters; 4 rounds, versions alternating): script **1.95 ms → 1.94 ms** per frame (medians; the rounds overlap:
  1.77–1.96 against 1.81–1.99), same frame count (901), layout + style 492 → 475 ms, heap 4.2 → 4.3 MB. **No change.**
- **First load, to the game ready** (HTTP/2 with gzip, as GitHub Pages serves; emulated networks; 4 rounds each):

  | network                      | original | refactor | difference     |
  |------------------------------|----------|----------|----------------|
  | fast 4G (40 ms RTT, 20 Mbps) | 532 ms   | 628 ms   | +96 ms (+18%)  |
  | slow 4G (150 ms RTT, 4 Mbps) | 2005 ms  | 2337 ms  | +332 ms (+17%) |

  Why: 61 KB of gzipped code becomes 103 KB (each of 50 files compressed on its own, the fuller comments, the
  formatting; without comments it would be 62.5 KB + 7.6 KB of CSS), and the modules arrive one round trip after the
  page. Without modulepreload it would be one round trip per level of imports (5–6); with it, one. Repeat visits come
  from the cache (the stamps make that safe).
- **Decision for you (not taken overnight, as it changes how the site deploys):**
  1. *Accept it* for now: ~0.1 s on a good phone network, ~0.3 s on a poor one, first visit only; gameplay unchanged.
  2. *Deploy a bundle*: a GitHub Action bundles and minifies src/ (esbuild, one file) and publishes to Pages; the source
     stays as it is. Expected: at or below the original's load time. Needs Pages' source switched from "Deploy from a
     branch" to "GitHub Actions" (a repository setting), and the tests run against the built page too. A build step
     would also open the door to TypeScript later.
  Recommendation: 1 now, 2 when the next feature work touches deployment.

## Wrap-up

### Final check (at the commit after "Architecture guide")

- `npm run test:full`: **172/172 pass in 4 min 27 s**. That is the 147 browser tests the baseline had, all unchanged
  apart from the meta font test now accepting a stamped stylesheet link, plus the stamp test and 24 unit tests. The
  baseline took 4 min 19 s.
- Parity against the original (`912521b`): **all 10 sessions identical** (69 s), at every step of the refactor and at
  the end.
- `npm run lint`, `npm run format:check`, `node tools/stamp.cjs --check`: clean.
- In Chromium: the stamped page loads 51 files, each once, none unversioned; the game boots and plays.

### Where it differs from PLAN.md, and why

| plan | done | why |
|---|---|---|
| Power-ups as Command objects (`canUse()`/`use()`) | `Game.usePower(k)` is still one method with a branch per key | The branches share guards and the end of the method. Splitting them without changing the order of a random draw or an event needs care, and the rest of the work had more value for the night. It's first on the "next" list in `architecture.md`. |
| `Rng` in core, injected | `Math.random()` through `rnd()`, as the original did | Bit-exact parity with the original needs the same calls. Easy once parity no longer matters: one object, passed where `rnd()` is used. |
| `Emitter` in core | `GameEvents` in `game/events.js` | Only the game emits. It can move down to core if another part ever needs one. |
| `GameLoop` with `update(dt)` on each subsystem | `FrameLoop` (`ui/frame-loop.js`) calls `game.step(dt)`, which updates the parts in order | The order of updates is behaviour. `Game.step` keeps it in one place. |
| Null Object sound for tests | none | The `Game` makes no sound, so the unit tests need none. |
| Type check of JSDoc (`tsc --checkJs`) | ESLint only (undefined names, unused code, browser globals in the domain) | No JSDoc types were written. They'd cost a large diff for a check the parity probe and the E2E suites covered during the refactor. It's listed as a gap. |
| Fruit art as a Strategy (vector or sprite) | a branch in `FruitPainter` | Two kinds, one check. Listed as a gap for when there's a third. |

Everything else in the plan is built: the layers and their tests, the Aggregate, Observer, State, Memento, Repository,
Strategy (encoders, saving), Flyweight, Object Pool, Facade, the composition root, cache-busting, the unit tests, and
`npm test` picking by path.

### Blockers and things for you to decide

There was nothing I couldn't get past. Three things are yours to decide:

1. **First load ~17% slower** on a cold cache; gameplay unchanged. The options and my recommendation are under
   Performance above. If you choose the bundled deploy, note that `docs/testing.md` records an earlier try at a Pages
   deploy from Actions whose deploy step failed. Start from GitHub's own Pages workflow, with separate build and
   deploy jobs.
2. **Two timing-sensitive tests** fail now and then under load, on main as well as here. The options are under
   Phase 3. I left them unchanged.
3. **The game in Claude's artifact viewer.** The game saves replays through the viewer's downloads capability when it
   runs there (`replay/instant-replay.js`). It used to be one file. Publishing it now needs every file it loads:
   - `index.html`
   - `css/`
   - all of `src/`
   - `fonts/`
   - the style pictures and music
   A single-file publish would load a page whose modules are missing. I haven't published anything. When you next
   publish, use a multi-file publish of the folder, or tell me and I'll do it.

### What's next

`docs/architecture.md` is the guide for building on this. Its last section lists the gaps in order of usefulness for
new features: power-up Commands, an injected `Rng` (needed for anything seeded: daily jars, shared replays), splitting
the five big classes, and type checks.
