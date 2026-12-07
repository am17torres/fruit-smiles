# Testing

The tests are split by kind, one file each in `tests/`, so a change only waits for the suites it can affect.

| suite | file | covers | about |
|---|---|---|---|
| meta | `meta.test.cjs` | link-preview tags, icons, manifest, the bundled font (no browser) | 1 s |
| audio | `audio.test.cjs` | music, effects, the volume slider, interruptions | 30 s |
| powerups | `powerups.test.cjs` | rewards, Blender, Fruit Party, Undo | 2 min |
| splash | `splash.test.cjs` | Mega splash, stars, score and best, a jar too full | 1.5 min |
| play | `play.test.cjs` | dropping, merging, fruit shapes, sizes, colours | 1.5 min |
| layout | `layout.test.cjs` | layout on phones, tablets, sideways; the HUD | 1 min |
| menus | `menus.test.cjs` | fruit guide, power-ups page, pause menu, Store | 45 s |
| replay | `replay.test.cjs` | recording, the replay screen, saving | 1.5 min |

Times are for each file alone. Two files run at once: with three, timing-sensitive tests (animations, GIF making) fail now and then on a 4-core machine.

## Commands

- `npm test` runs the suites the changes on this branch can affect (since it left `origin/main`, including
  uncommitted and new files), and prints which ones it picked and why. `meta` always runs.
- `npm run test:only -- audio menus` runs the suites you name.
- `npm run test:full` runs everything (about 4.5 minutes, down from 9.5). Run it before merging into main.
- `node tools/test-changed.cjs --dry` shows what `npm test` would run without running it.

How `npm test` picks (`tools/test-changed.cjs`): a test file picks itself. Shared test helpers pick every suite that
opens the game. `music/` picks audio and menus, `styles/` and `art/` pick play and menus. Icons, `og.png`, the
manifest, `tools/` and `package.json` pick meta. Docs pick nothing. `index.html` holds the whole game, so each
changed line is matched by where it is (the tags at the top pick meta) and by its words (`music`, `clip`, `@media`,
`blend`...). A line that matches no suite's words runs every game suite.

This is a quick check while you work. It can miss things, which is why the full suite is the gate to the live site.

## On GitHub

`.github/workflows/tests.yml` runs the full suite on every pull request into main and every push to main. GitHub
Pages publishes main by itself ("Deploy from a branch"), so the run is a check, not a gate: if it goes red, main has
a problem to fix. Making it a gate (Pages source "GitHub Actions" with a deploy job) was tried and its deploy step
failed; if it's tried again, copy GitHub's own Pages workflow, with a separate build job and deploy job.
