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
