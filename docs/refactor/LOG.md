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
