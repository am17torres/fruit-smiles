# Refactor plan: from one file to a structured codebase

Goal: move the game out of `index.html` into modules organised by responsibility, with object-oriented building
blocks a bigger game can grow on, **without changing what players see, hear or play**. Written before any code moved;
`LOG.md` beside it records what happened, decisions made on the way, and blockers.

## What we start from

- `index.html`, 1,655 lines / 173 KB: link-preview head (40 lines), CSS (240), markup (120), and one 1,250-line
  script. About 60 module-level `let` variables are shared by every part of it (score, balls, time, paused, blend...).
- 8 Playwright suites (~4.5 min in total) that drive the real page through two contracts: DOM ids (~70 selectors)
  and the `window.__fs` test API (24 members). Both contracts stay exactly as they are.
- Tools that write into `index.html`: `tools/fit-sprites.py` (the `GEO` and `STYLES` blocks between marker comments)
  and `tools/make-template.py` (reads `GEO`). `tools/test-changed.cjs` maps changed lines of `index.html` to suites by
  keywords.
- GitHub Pages publishes `main` as static files, with no build step.

## Target shape

Native ES modules, no bundler: Pages keeps serving files as they are, the browser loads source as written, and there
is nothing to build or forget to build.

```
index.html            head tags, markup, the stylesheet link, module preloads, one <script type="module">
css/game.css          the styles, unchanged
src/main.js           composition root: creates every object, wires them together, starts the loop
src/core/             small framework-free building blocks: Clock, Rng, Emitter, storage, maths
src/content/          data only: fruit table, collision geometry, styles, skins, power-up definitions, icons
src/physics/          Fruit body, collision shapes, contact maths, PhysicsWorld (no DOM, no game rules)
src/game/             rules: Game (aggregate + events), scoring and records, rewards, power-up commands, undo,
                      overflow judging, announcer, particles, Blender, Fruit Party, Mega splash shockwave, demos
src/render/           canvas drawing: fruit painter (classic and sprite strategies), faces, jar, smoothie, frame
src/audio/            AudioEngine, sound effects, music player
src/ui/               layout, HUD (score box, tray, meter), menus and pages, store, input, scene skins
src/replay/           recorder (frame pool, badges), replay dialog, GIF and WebP encoders, file savers
src/testing/          the window.__fs facade, created only when window.__FS_TEST__ is set
```

### Methodology

Layered architecture with dependencies pointing inwards (ports and adapters): `content` and `core` depend on nothing;
`physics` on those; `game` on physics; `render`, `audio`, `ui` and `replay` on game; `main.js` wires them. The domain
(`physics`, `game`) never touches the DOM, so it can be tested in Node in milliseconds.

The patterns are the ones game code naturally calls for (Nystrom, *Game Programming Patterns*, and the GoF):

| Pattern | Where |
|---|---|
| Game Loop + Update Method | `GameLoop` with fixed 240 Hz physics substeps; each subsystem has `update(dt)` |
| Observer | `Game` emits domain events (merged, scored, power-up used, game over...); HUD, sound, replay subscribe |
| Command | each power-up is an object with `canUse()` / `use()`; input maps to commands |
| Memento | Undo: the snapshot taken before each drop |
| State | jar specials (Blender, Fruit Party, shockwave) as objects with their own lifecycle; game phase |
| Strategy | fruit art (classic drawn-in-code vs sprite sheet); file saving (downloads capability, share sheet, none); image encoders (GIF, WebP) |
| Flyweight | fruit types: one shared description per tier, many fruit bodies |
| Object Pool | replay frames (already pooled; kept) |
| Repository | persisted records and settings behind one storage object |
| Null Object | silent sound effects for headless tests and Node unit tests |
| Facade | `window.__fs` test API |
| Composition root / DI | `main.js` is the only place that knows every concrete class |

## How it is tested

Four layers, from fastest to most complete:

1. **Static checks** (seconds): ESLint for undeclared and unused names (ES modules are strict mode; the script was
   checked and assigns no undeclared names), and a TypeScript check of JSDoc types to catch misspelt properties.
2. **Parity probe** (new, ~1-2 min, `tools/parity.cjs`): the main safety net for a refactor. It loads the old and
   the new game side by side with a seeded `Math.random`, a virtual clock (`performance.now`,
   `requestAnimationFrame`, `setTimeout`) and reduced motion, so each game is a pure function of its inputs. It plays
   scripted sessions (drops, merges, combos, every power-up, Undo, Blender, Fruit Party, Mega splash, game over,
   the classic style, the store, sideways layout) and compares, frame by frame: game state (exact floating-point
   positions), canvas pixels, and the DOM. A refactor that keeps every random number in the same order and every draw
   call the same produces bit-identical output; the first difference is reported with the frame and field.
3. **Unit tests** (new, Node, < 1 s): for the pure modules as they are extracted (contact maths, record comparison,
   reward weighting, announcer queueing, encoders...). They are the tests future features will lean on.
4. **The existing E2E suites**, unchanged except for helpers that serve the new files: run at the end of every phase
   and in full before the branch is offered for merging.

Every step: change, lint, parity (bit-exact), commit. Every phase: full suite, push.

## Order of work (strangler fig: the old script shrinks as each piece moves out)

0. **Safety net.** Baseline full suite. Build and self-check the parity probe (old vs old must be identical).
   Measure frame and physics cost on a packed jar for later comparison.
1. **Lift and shift.** CSS to `css/game.css` (font URLs become `../fonts/`), script to `src/main.js` as a module,
   byte for byte. Test server serves the new paths. Format with Prettier (an AST-preserving change).
2. **Leaf modules.** Data (`content/`), maths and storage, the encoders, the contact maths: pure code with no
   shared state. Point `fit-sprites.py` and `make-template.py` at `src/content/`.
3. **Domain.** Replace the shared `let` variables subsystem by subsystem with objects (using a scope-aware codemod
   for renames, not search and replace), then move each into its class: Clock, Rng, Fruit and PhysicsWorld, Particles,
   Announcer, specials, rewards, undo, overflow judge, and the `Game` aggregate.
4. **Presentation.** Renderer, audio, layout, HUD, menus, store, input, replay; the test facade; `main.js` ends as
   the composition root.
5. **Tooling and docs.** `test-changed.cjs` maps paths to suites; unit tests; lint and type-check scripts; cache
   busting for the new files; architecture doc; CLAUDE.md and testing docs; performance comparison; full suite.

Behaviour changes, including performance work that changes timing, come only after parity is reached, one at a time,
each measured and recorded in the log.

## The domain, in detail (phase 3)

Physics knows nothing of the game's rules; the game knows nothing of the DOM. Each seam is an interface:

- `FruitShapes` (`physics/shapes.js`): each fruit's collision circles or oval and its drawn bounds, for the current
  style. Physics, drawing and layout all ask it; switching style swaps its table, never the object.
- Part maths (`physics/parts.js`): extent, support point and the overlap test for one ellipse or circle. Pure functions,
  as they run thousands of times a frame.
- `Body` (`physics/body.js`): pose, motion, mass and parts, fitted to a shape. `Fruit` (`game/fruit.js`) extends it
  with what the game keeps per fruit (tier, mood, squash, doom). Every field is set in the constructor, so the engine
  sees one object shape (faster than fields added later).
- `PhysicsWorld` (`physics/world.js`): the bodies, the contact solver and its warm-start cache. A contact listener
  (Observer, with a return value) is how the game takes part: `touched(a, b)` may merge the pair (it says so, and
  the solver skips it), `impact` and `landed` report hard knocks, `beforeStep` adds forces (the Magnet).
- `Game` (`game/game.js`), the aggregate: hand, scoreboard and records, rewards, overflow judge, undo (Memento),
  the specials (Blender, Fruit Party, Shockwave: each a small state machine), particles and announcements. It emits
  events (`merged`, `dropped`, `gameOver`, ...) that sound, HUD and replay subscribe to. Events fire synchronously, at
  the exact point the old code called the sound or the HUD, because some sounds draw random numbers and read the
  clock: the order of every `Math.random()` call is part of the behaviour the parity probe checks.

## Risks and what handles them

| Risk | Handling |
|---|---|
| A random number drawn in a different order changes the game | Parity probe compares exact state every few frames |
| A draw call lost or reordered | Parity probe compares canvas pixels |
| Markup or HUD state differs | Parity probe compares the DOM; E2E suites |
| Rarely run branches break (typo in a property name) | Type check of JSDoc types; lint; E2E |
| Module scripts run later than an inline script | Both run after the markup is parsed; parity + E2E confirm |
| Font paths break when CSS moves to `css/` | `../fonts/`; meta test reads the stylesheet |
| GitHub Pages caches files for 10 minutes: a new `index.html` with an old module would fail to start | Versioned URLs (`?v=hash`, as the style pictures already use) via an import map, kept current by a tool and checked by the meta test |
| Many files load slower than one | `modulepreload` for every module: one round trip after the HTML, in parallel over HTTP/2 |
| Tools that edit `index.html` write to the wrong place | Retargeted and verified by re-running them with no change in output |
| `npm test` picks suites by keywords in `index.html` | Path-based mapping for `src/` and `css/` |
| The game is also shown in Claude's artifact viewer | Noted in the log: it must be published with all its files |
| An overnight session can be interrupted | Small commits, pushed at each phase; this plan and the log say where things stand |
