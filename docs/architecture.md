# Architecture

How the game's code is organised, the rules that keep it that way, and where a new feature goes. For the history of how
it got here from one `index.html`, see `refactor/PLAN.md` and `refactor/LOG.md`.

## In one paragraph

Plain ES modules, no bundler: GitHub Pages serves the files as they are and the browser loads `src/main.js`. The code
is layered, so the lower a module sits, the less it knows. At the bottom are data (`content/`) and small helpers
(`core/`). Above them is the domain: the jar's physics (`physics/`) and the rules of play (`game/`). They run without a
browser, which is how the unit tests run them in Node. Above the domain are the adapters to the page: drawing
(`render/`), sound (`audio/`), the page around the jar (`ui/`) and the instant replay (`replay/`). `main.js` builds every
object, hands each the objects it works with (constructor injection) and starts the frame loop. The `Game` never calls
the page. It tells the page what happened through its events (Observer), and the HUD, the sound effects, the session
and the replay listen.

To run it, serve the folder with any static server (for example `python3 -m http.server`) and open it; modules don't
load from `file://`.

## Layers

Lowest first. A module may import its own layer and the ones below it, never one above.

| layer | folders | knows about | must not use |
|---|---|---|---|
| 0 | `content/`, `core/` | nothing but each other (`core/` imports only `core/`) | |
| 1 | `physics/`, `game/` | layer 0 (`physics/` doesn't import `game/`) | the DOM, `window`, canvas, audio: language built-ins only |
| 2 | `render/`, `audio/` | layers 0–1 | |
| 3 | `ui/`, `replay/` | layers 0–2 | |
| 4 | `testing/` | everything below | |
| 5 | `main.js` | everything | nothing imports it |

What enforces this:

- `tests/unit/architecture.test.mjs` checks:
  - every module is in a layer
  - every import resolves, and none is a package
  - no layer imports one above it
  - nothing imports `main.js`
  - physics doesn't import game; core imports only core
  - there are no import cycles
  - layers 0–1 load in Node
- `eslint.config.mjs` gives the domain (`content/`, `physics/`, `game/`, and the pure parts of `core/`) only the
  language's own globals. A `document` or `window` that creeps in is an error.

Exception: `core/dom.js` (`$`) and `core/storage.js` (localStorage) touch the browser. They live in core because many
layers use them. Only the layers above the domain import them. The `Game` gets its storage injected: `new Game({ shapes, store })`.

## Module map

`content/`: data only.

- `fruits.js`: the fruit table `T` (name, size, colours), its tier constants (`MAX`, `WM`, `PUMP`...), and how heavy each
  fruit is for its size (`WEIGHT`: a kiwi twice the others, so it settles into the pile).
- `geometry.js`: the collision geometry for each style.
- `styles.js`: the art styles.
- `skins.js`: the Store's jars, scenes and songs.
- `powerups.js`: the power-ups' keys, names, icons and descriptions (`PW`, `PNAME`, `PDESC`).

`core/`: helpers with no game in them.

- `clock.js`: game time, separate from the wall clock, and the length of a tick (`TICK`).
- `math.js`: `clamp`, `rnd`, `ss`...
- `color.js`: `mix`.
- `dom.js`: `$`.
- `storage.js`: localStorage that never throws.

`physics/`: rigid bodies made of circles and ellipses. They know nothing of fruit.

- `units.js`: the jar's size, `JW` × `JH`.
- `parts.js`: the maths of overlap and support points for one part.
- `body.js`: `Body`, with its pose, motion and parts.
- `shapes.js`: `FruitShapes`, each tier's parts in the current style.
- `world.js`: `PhysicsWorld`, the bodies and the contact solver. It has a contact listener: `touched` (which may merge
  a pair), `near` (how close two bodies must come for `touched` to be asked: big fruit of a kind merge a hair apart),
  `impact`, `landed` and `beforeStep`. `touching(a, b, pad)` lets the listener weigh one touch against another (a
  fruit touching two of its kind merges with the lower one).

`game/`: the rules of play.

- `game.js`: `Game`, the aggregate, with the full list of events in its header.
- `fruit.js`: `Fruit extends Body`, adding tier, mood and squash.
- `hand.js`: the fruit in hand and the next one, and the deal: which fruit come, and how often. How the one in hand is
  held: it sways, and a lime or kiwi swings onto its end and back; it drops at the angle it's held at (`Game.heldAngle`).
- `climb.js`: `Climb`, how far the smallest fruit dealt has moved up the fruit ladder this game, by the big fruit made.
  See "The climb" below.
- `scores.js`: `Scoreboard` (score, combos, stars) and `RecordBook` (the best game, saved).
- `rewards.js`: power-ups in hand, and the score thresholds that earn them (each gap a tenth more, plus 600).
- `undo.js`: `UndoHistory`, the memento of the jar before the last drop.
- `saved-game.js`: `SavedGame`, the game under way kept in the store (`fs_game`) and taken up again. See "Leaving and
  coming back" below.
- `overflow.js`: `OverflowJudge`, which decides when a jar too full ends the game.
- `effects.js`: particles, the announcer (words in the jar) and screen shake.
- `tipping.js`: `Tipper`, which turns a full-grown oval resting across a gap it fits end first, and can sink a third of its
  size into, so that end goes down. It looks a little to either side too, and moves the oval over as it turns.
- `demos.js`: the demo jars.
- `specials/`: `Shockwave` (Mega splash), `FruitParty`, `Blender`, `Magnet`. Each is a small state object with its own
  lifecycle. `Hop` (`hop.js`) is a fruit hopping over the pile onto its twin: quick in a Fruit Party, a slow float
  for the Magnet.

`render/`: canvas drawing.

- `art-style.js`: the current art style, plus loading its sprite sheet.
- `fruit-painter.js`: draws a fruit (drawn in code, or from a sprite) with its face, and makes the icons.
- `jar-renderer.js`: draws a frame of the jar: the fruit (between their last two ticks), the specials, the words, the
  aim line.

`audio/`:

- `engine.js`: `AudioEngine`, which handles the context, volume and mute, and synthesises tones.
- `sfx.js`: `Sfx`. Its `listen(events)` turns game events into sounds.
- `music.js`: `MusicPlayer`.

`ui/`: the page around the jar.

- `layout.js`: `Viewport` (sizes and scale, plus `toWorld`) and `Layout` (fitting the canvas and HUD to the screen). It
  looks every frame whether the screen changed, so it needs no resize or rotation events (phones send them late).
- `hud.js`: `Hud`: the score box, the tray of power-ups, the meter, the next-fruit and legend pictures, stars flying.
- `pages.js`: `Pages`, the menu pages; one is open at a time and Back returns to where it came from.
- `guide.js`: the fruit guide and the power-ups page.
- `store-page.js`: the Store (styles and skins).
- `skins.js`: applies the chosen jar, scene and song.
- `session.js`: `Session`: start, coming back to a saved game, pause, restart, game over, Undo, demos, the music following the game's state.
- `controls.js`: `Aim` (press, drag, cancel) and `Controls`, which wires every input to the objects above.
- `frame-loop.js`: `FrameLoop`: each frame of the screen, runs the ticks of play now due and draws.

`replay/`:

- `instant-replay.js`: `InstantReplay`: records frames into a pool, from just before the drop before last (a wait with
  nothing moving cut to a moment), then shows the replay dialog with badges for the power-ups used, and saves the clip.
- `gif.js`, `webp.js`: the encoders, chosen by format (Strategy).
- `bytes.js`: `ByteWriter`.

`testing/`:

- `test-api.js`: `window.__fs`, a Facade over the objects for the browser suites. It is made only when
  `window.__FS_TEST__` is set.

## The Game and its events

`Game` (`game/game.js`) owns everything the rules touch: the clock, the physics, the hand, scores and records, rewards,
Undo, the overflow judge, the specials, and the particles, words and shake that are part of the game's state. Code
outside changes the game only through its methods, such as `drop()`, `usePower(k)`, `tap(x, y)`, `undo()`,
`startParty()`, `startBlend()`, `newGame()` and `step()` (one tick). It reads the state (`game.physics.bodies`,
`game.scores.score`, `game.rewards.pw`...) to draw it.

The game tells the rest what happened through `game.events`, a `GameEvents` (`on(name, fn)` and `emit(name, ...args)`).
Handlers run synchronously, at the moment the event is emitted, in the order they were added. That order matters:
some sounds draw random numbers, and the parity probe checks the order of every `Math.random()` call. `main.js` adds
`Sfx` first. The header of `game.js` lists every event and its arguments. Who listens:

| listener | events |
|---|---|
| `Sfx.listen` (`audio/sfx.js`) | dropped, bonk, merged, cheer, boom, shockPop, partyWon, warning, powerUsed, powerReturned, partyStarted, partyHop, blendStarted, gurgle, kept, gameOver |
| `Hud.listen` (`ui/hud.js`) | changed, handChanged, seen, climbed, starWon, rewarded, unlocked, mode, newGame, restored, undone |
| `InstantReplay.listen` (`replay/instant-replay.js`) | powerUsed, powerReturned (the badges), dropped (where the clip starts) |
| `Session.listen` (`ui/session.js`) | revived, gameOver |
| `SavedGame.listen` (`game/saved-game.js`) | newGame, dropped, gameOver |

## One frame, one tap

Screens differ: a phone shows 60 or 120 frames a second, a laptop 144, a phone saving its battery 30. The game doesn't.
It moves in ticks of 1/60 s (`TICK`) on every device, so the same drops make the same game everywhere. The physics adds
up small corrections each step, so steps of another length would pile the fruit a little differently.

Each frame, `FrameLoop`:

1. `layout.check()`: refits if the screen changed.
2. Takes the time since the last frame, at most two ticks' worth (a slow device plays slower rather than jumping ahead).
   If paused, it draws and stops there.
3. Runs the ticks now due: none, one or two calls of `game.step()`, each of which
   - Advances the game clock.
   - Runs the physics in 4 steps of 1/240 s, then lets the `Tipper` look for ovals lying across gaps; or runs the
     Blender instead.
   - Updates the Fruit Party, the shockwave, the hand, the particles and the words.
   - Asks the overflow judge, and moves the shake on.
4. `hud.drawLegend()`, if it is out of date.
5. `renderer.draw(ago)`. The game is now up to a tick ahead of the moment this frame shows, by `ago` seconds, so
   whatever moves is drawn where it was then: a fruit between its last two ticks (`Fruit.remember()` keeps the one
   before), a droplet back along its path. That keeps play smooth on a 144 Hz screen.
6. `replay.grab()`: keeps the frame for the instant replay.

Anything that changes with time belongs in a tick (`update(dt)`, called from `Game.step`), never in a frame, or it runs
twice as fast on a 120 Hz phone. `tests/unit/frame-loop.test.mjs` plays the same drops at 30, 60, 90, 120 and 144 Hz and
checks that the games match exactly.

A tap or drag goes through `Controls`:

- A press on the jar goes to `game.tap(x, y)` first (Pop or Grow waiting for a fruit). Otherwise it starts an aim
  (`Aim`), and the release calls `game.drop()`.
- Tray buttons call `game.usePower(k)`, `startParty()`, `startBlend()` or `session.undo()`.
- Keys, menus and the options are wired in the same place.

## Patterns in use

| pattern | where |
|---|---|
| Aggregate | `Game`: one entry point for every change to the game's state |
| Observer | `GameEvents`, plus `listen(events)` on `Sfx`, `Hud`, `Session` and `InstantReplay`; the physics' contact listener |
| State | the specials (`Shockwave`, `FruitParty`, `Blender`, `Magnet`). Each has its own fields and `update`, and the game ends it when `update` says it is done |
| Memento | `UndoHistory` keeps the snapshot from before the last drop; `Rewards.snapshot()`/`restore()` |
| Repository | `RecordBook` (the best game) and `SavedGame` (the game under way), read from and written to the store; `core/storage.js` |
| Strategy | the replay's encoders (GIF, WebP); how the replay saves a file (`dl`: the Claude viewer's downloads capability, the browser's own `plainSaver`, or none) |
| Flyweight | the fruit table `T` and `FruitShapes`: one description per tier, shared by every fruit of that tier |
| Object Pool | the replay's frames |
| Facade | `window.__fs` (`testing/test-api.js`) |
| Composition root + constructor injection | `main.js`; every class takes its collaborators in its constructor and keeps them in private `#` fields |

A note on callbacks: where a lower object has to reach an upper one, it is given a function instead of an import. For
example, `Pages` gets `onOpen`/`onClose`, `ArtStyle` gets `artChanged`, `Skins` gets `musicSync`, and `InstantReplay`
gets `pause`/`resume`. `main.js` closes the loop.

## Randomness and determinism

- The rules use `Math.random()` (through `rnd()` in `core/math.js`) and the game clock. Neither the physics nor the
  rules read the wall clock.
- The game moves in ticks of one length and draws no random numbers while drawing, so a seeded `Math.random` and the
  same taps give the same game every time, on any screen. The unit tests rely on this (`withSeed` in
  `tests/unit/support.mjs`), and so do the browser suites and the parity probe.
- The order of random draws is behaviour. Adding a key to `PNAME` changes which power-ups a given seed rewards (`Rewards`
  draws over `Object.keys(PNAME)`). So do a new random call, or an event listener that draws one. That's fine for a
  feature, but expect a parity probe against an older commit to differ from that point on.

## The climb

As a game goes on, the smallest fruit dealt moves up the fruit ladder: blueberries come less and less often, then not
at all, then strawberries go the same way, and there it stops (limes stay). What moves it is the big fruit you make: an
orange counts 1, each size up twice as much (a pumpkin 32, a Mega splash 64), so it stands still until you build big,
and goes faster the bigger you build. The column beside the jar shows it: the fruit that can be dealt sit on a bright
band whose top edge slides down through the fruit going out; a fruit gone from the deal falls asleep, grey. A fruit
going says goodbye in the jar ("Bye-bye, blueberries!").

- The rule is `game/climb.js` (`COST`: what each step costs, in big fruit). The `Hand` deals by it (`climb.share(t)`),
  the `Game` counts each merge into it (`#climbing`), tells `climbed` and `outgrown`, and keeps it in Undo's memento.
  `Hud.drawLegend()` draws it.
- It was chosen on Claude's experiments page (`docs/experiments.md`), where players tried it against a climb by drops,
  one by merges, and apples now and then late in a game; they picked this one, with no apples.
- `node tools/climb-sim.mjs` (or `npm run climb`) plays bot games in Node and reports when each fruit went, so a new
  cost can be measured before it's played: `--cost 20,120` tries one without editing the file.
- What simulated play showed: dropping no small fruit hardly shortens a game (about 270 drops, with or without
  blueberries) and scores about a fifth more, so a rising floor is a convenience more than a tension: a reward, here,
  for making big fruit. Dealing bigger fruit at the top is what makes a game harder: with strawberries to apples dealt,
  games were about 160 drops; with limes to oranges, about 85. With the bot, blueberries go about 160 drops into a
  game, and strawberries are rarely half gone by its end (about 240 drops).

## Leaving and coming back

A game under way survives a refresh or a closed tab. `SavedGame` writes it to the store with each drop, when the page is
hidden and as it's left (`Session.leave`), and `Session.comeBack` takes it up as the page opens, in the pause menu. A
game that is over, or has nothing in it yet, clears the save; a demo neither saves nor clears.

- New state that matters to play (a field on a fruit, the hand, a special) must survive it: fruit fields and a special's
  public fields are saved as they are, as long as they are plain data (no references to other fruit); anything else goes
  in `#snapshot` and `#restore`, with a test in `tests/unit/saved-game.test.mjs`.
- When a change would make an old save wrong (the jar's size, the order of the fruit), add 1 to `VERSION`: old saves are
  then ignored.

## Recipes

### A new power-up (one that acts at once, like Shake)

1. `content/powerups.js`: add `[key, label, svg]` to `PW` (the tray's order), the name to `PNAME`, and the line for the
   power-ups page to `PDESC`.
2. `game/game.js`, `usePower(k)`: add its branch. Add its effect on the game's state, then the shared end
   (`rewards.pw[k]--`, `changed`, `powerUsed`) runs for it. A power-up that waits for a tap goes in `TAPPED` with
   `pop`, `grow` and `magnet`, through `setMode(k)` and `tap()`, and its hint in `HINT` (`ui/hud.js`).
3. `audio/sfx.js`, `power(k)`: its sound.
4. Free, from `PNAME`: `Rewards` counts it and gives it as a reward. Free, from `PW`: its tray button (`Hud.buildTray`,
   `#p_<key>`), its click (`Controls`), its row on the power-ups page (`Guide`) and its replay badge (`InstantReplay`).
5. CSS only if its icon needs it.
6. Tests:
   - A unit test in `tests/unit/game.test.mjs`. Give it one (`game.rewards.pw.key = 1`), call `game.usePower('key')`,
     and check the state and `heard`.
   - A browser test in `tests/powerups.test.cjs` if the tray or the page needs checking.
7. `npm run stamp`, `npm test`.

### A new event

1. Emit it from `Game` (or a special) at the moment it happens: `this.events.emit('name', args)`.
2. Add it to the list in the header of `game.js`.
3. Listen in the `listen(events)` of the class that reacts (Sfx, Hud, Session, InstantReplay), or give a new class its
   own `listen` and call it in `main.js`. Mind the order of listeners for the same event: it runs in the order
   `main.js` adds them.

### A new special (a timed effect on the whole jar)

1. A class in `game/specials/`. It takes what it needs in its constructor, holds the special's state, and has
   `update(dt)` returning `false` when it's over. `FruitParty` and `Blender` are the models.
2. In `Game`:
   - A field (`this.party`...).
   - A `startX()` that checks it may start, uses the power-up, and emits.
   - The `update` call in `step()`.
   - An `#endX()`.
   - The guards in the other `start`s, in `usePower` and in the overflow check: specials don't overlap.
3. Drawing: `JarRenderer` reads the special's fields (`game.blend.L`...). The game never draws.
4. Sound and HUD: through events.
5. Unit test the class alone (as `domain.test.mjs` does for `Magnet`), and the start and end through the `Game`.

### A new menu page

1. Markup in `index.html`: a hidden `<div class="ov">` with the page's id and a `.go` (Back) button, like `#guide`.
   Give the tile that opens it, in the start card and the pause menu, `data-page="<id>"`. Its styles go in
   `css/game.css`.
2. `pages.open(id, from)` hides the menu it came from and shows the page, with focus on its Back button.
   `pages.close()` goes back, with focus on the tile that opened it. `main.js` gives `Pages` its `onOpen`/`onClose`.
   A page with content to build gets a small class like `Guide` (`{ pages, painter }`), made in `main.js`.
3. `Controls#menus` wires it: its `data-page` key goes in the map of openers, and its Back button goes with the other
   pages' close buttons.
4. Test in `tests/menus.test.cjs`.

### A new setting

1. Read it with `store.get('fs_name', default)` and write it with `store.set('fs_name', value)`. Every key starts with
   `fs_`, and old keys are kept, since players' saved data uses them.
2. The switch: markup in the options, wiring in `Controls#options`, and its label in `Session.labelSwitches`.
3. If the rules need it, inject it. Don't read the store from inside `game/`.

## Workflow and checks

| when | what | how long |
|---|---|---|
| after any change to `src/` or `css/` | `npm run stamp`: rewrites the import map and versions in `index.html` (`?v=` hashes, so a new page never runs with an old module from cache). The meta test fails if you forget | instant |
| while working | `npm test` (picks suites from what changed; the unit tests always run), `npm run test:unit` | seconds to minutes |
| before committing | `npm run lint`, `npm run format:check` (`npm run format` fixes); CI runs both | seconds |
| a change that should not change behaviour | `node tools/parity.cjs --base <commit>`: plays scripted sessions on both and compares state, pixels, markup and sounds exactly | about 1 minute |
| before merging into main | `npm run test:full` | about 2 minutes |

## Known gaps

Things to know, and what would make each worth doing. None of them affects players today.

- **`Game.usePower(k)` has a branch per power-up.** With four that act at once, that reads better than an object for
  each. If they grow logic of their own, move them to one file each in `game/powerups/`.
- **Long classes.** `game.js`, `fruit-painter.js`, `instant-replay.js`, `jar-renderer.js` and `hud.js` are 500 to 800
  lines, each with one clear job. The natural seams, if one keeps growing: the Mega splash out of `Game`, the replay
  dialog out of `InstantReplay`, the tray out of `Hud`.
- **No type checking.** Lint catches undefined names and unused code, not a wrong property name in a branch that
  rarely runs. JSDoc types with `tsc --checkJs` would, with no build step.
- **The first load fetches many small files**, about 17% slower on a cold cache than the single file it used to be.
  Play is unaffected. A bundled deploy would win it back; the options are in `refactor/LOG.md`, under Performance.
