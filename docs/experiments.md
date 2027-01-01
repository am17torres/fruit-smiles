# The experiments page

Versions of the game being tried out are played on one public Claude artifact, beside a link to Main. Its address stays
the same; experiments come and go. Add each experiment to it: don't make a new artifact for an idea. When a change
has more than one version worth trying (two ways to do it, or a setting with more than one good value), make them one
experiment's variants, so they can be played side by side, rather than picking one alone.

- Title: Fruit Smiles (experiments)
- Slug: `97456754-39c0-42de-975b-f289a0aa56ff`
- Link: https://claude.ai/artifact/KgRBNWMbsbx9iTmAqnM4e2 (public: anyone with the link can open it, and each upload
  reaches them at once)

Its landing page lists Main and each experiment's variants. Main is a link to the game's own site, https://am17torres.github.io/fruit-smiles/,
so it's always what players have: Claude's viewer shows no other site in a frame, so it opens outside the page. A variant
plays in a frame below a bar back to the list, and its `#name` is its link: the page's link ending `#climb-drops` opens
that variant straight away. The page shows players no code: Main is "The game now", and the commit and branches in
`experiments.json` are for Claude, not shown. Each version has a Copy link button for its link, to send to someone. The
page can't read its own claude.ai address inside the viewer, so `LINK` in the landing page holds it.

## What's in it

| Path                           | What it is                                                                   |
| ------------------------------ | ---------------------------------------------------------------------------- |
| `index.html`                   | the landing page: `tools/experiments/index.html`                             |
| `experiments.json`             | what it lists (below); `tools/experiments/experiments.json` is the empty one |
| `main/`                        | the game's files the experiments are built on, as main was at `main` (below) |
| `main/<id>.html`, `main/<id>/` | an experiment: its page, and only the files its branch changed               |

An experiment's page sits beside Main's, so it plays with Main's music, pictures, fonts and every module it didn't
change. Its import map sends both Main's module paths and its own to the right copy, so each module loads once. Only
modules and `css/game.css` can differ from Main this way; the tool refuses anything else.

Why this shape: the artifact server copies at most 6 files a call and never within one artifact, and Claude reads in
full every file it publishes that it didn't write. An experiment that holds only what it changed goes up in one
`publish_files` call, so the user approves one upload, not dozens.

`experiments.json`:

```json
{
  "main": "73a0d5d",
  "experiments": [
    {
      "id": "climb",
      "title": "Fruit ladder climb",
      "about": "What it is and what to watch for, in a sentence or two.",
      "branch": "claude/…",
      "added": "17 Dec 2026",
      "variants": [
        { "hash": "climb-drops", "name": "By drops", "about": "…", "quick": "climb-drops-5", "quickName": "5× faster" }
      ]
    }
  ]
}
```

`main` is the commit the files in `main/` were made from. It can be behind the real main while its experiments are still
being played: they need the files they were built on. A variant's `hash` is the address hash the experiment's game reads (its
switches, e.g. `#climb-drops-apples`), and is also its `#name` on the landing page, so start each with the
experiment's id. `quick` is optional: a faster version of the same variant, for a quick look.

The `title`, `about`, `name` and `quickName` are for the people who play it, who don't know the code: write them in
their words. Say what they'll see on screen and how to make it happen, using the fruit's names and plain verbs ("lands
across a gap", "drops in"). Leave out words from the code ("tip", "squeeze", "end down"), tuning numbers ("8%",
"0.35"), and "before" or "Main" with nothing to say what they mean: say "the game now" or "the old way". Keep a
variant's `name` to a few words that set it apart, with the difference itself in its `about`. Before uploading, look at
the landing page with the new entry, at phone width too.

For example, players couldn't follow "Looks to either side (as on Main): an oval just off a gap's middle is tried a
little to either side, and moved over to the gap as it turns." They could follow "The game now: a fruit lying across a
gap, even a little off to one side of it, turns on its end, shifts over and drops in."

## Adding an experiment (from its thread)

1. Give the game its switches as address hashes, if it has variants (the climb's are an example: `src/main.js` at
   commit `eeb1eaa`, `git show eeb1eaa:src/main.js`): read on each load, never saved, and the plain address plays the
   default.
2. Commit (after `npm run stamp`: the tool reads the last commit), and `git fetch origin main`.
3. `npm run experiment -- <id>` writes the experiment's page and changed files to a temp folder and lists them.
4. Read in full each listed file you didn't write yourself.
5. Read the live `experiments.json` (`read_file`), and add the experiment's entry (replace it, if it's already there),
   written for players (above).
6. One `publish_files` call to the page (`base_version` from `get_artifact`): the listed files and `experiments.json`.
   Sending an experiment again after more commits: also `remove` its files that no longer differ from Main.
7. Give the user the page's link, with a variant's `#name` to open it directly.

## Merging into main (through Claude)

1. Drop the experiment's switches: the variant the user chose becomes the only behaviour, with no `#` links and no
   options left that weren't chosen; its tests and docs follow. Ask the user which variant won, if they haven't said.
2. `npm run test:full`, then merge into main and push, when the user asks.
3. Clear the page, in one `publish_files` call:
   - `npm run experiment -- main --from <commit>` (the `main` in the live `experiments.json`) lists every file main
     changed since then; read in full those you didn't write. Upload them, at `main/…`.
   - `experiments.json` back to `{ "main": "<the new main commit>", "experiments": [] }`.
   - `remove`: every experiment's files (`main/<id>.html`, `main/<id>/…`: `list_files` shows them), and any file the
     tool says is gone from main.
   - `index.html` too, if `tools/experiments/index.html` changed.
4. Delete the artifacts the merged experiment's thread made as previews (the user confirms each). Never another
   thread's, and never a public one.

A merge clears every experiment, not only the merged one: the others were built on the old main. One that is still
wanted is added again from its own thread, after bringing its branch up to date with main.

## Good to know

- Every experiment on the page shares one browser storage: best scores, settings and fruit found are the same across
  them all, and apart from the real site's (so Main's).
- Claude can't share the page or change who sees it; its owner does that on claude.ai.
