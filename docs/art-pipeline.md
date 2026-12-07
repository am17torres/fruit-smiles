# Art pipeline: drawing styles to the shapes

Each fruit has one collision shape (`GEO` in `src/content/geometry.js`, between `// geometry` and `// end geometry`), shared by
every style. Today `tools/fit-sprites.py` fits that shape to the consensus of all the sheets, and no single shape can hug
every artist's silhouette. This plan turns it round: **the shape is fixed, and new styles are drawn to it.** A template
sheet shows the exact silhouettes; an image model (or a person) paints a style over them; a check accepts or rejects
each fruit; failures are regenerated or warped onto the shape.

## 1. The template

Made by `python3 tools/make-template.py` (add `"template": "python3 tools/make-template.py"` to `package.json` scripts
to run it as `npm run template`). It writes to `art/templates/`:

| file | what | use |
|---|---|---|
| `template.png` | 4x3 sheet on black; each body (union of its GEO circles) filled grey 128, 2 px white outline; a small cross at the body's middle; a dashed line at the body's top; a faint name in the cell corner | for people, and as img2img / ControlNet input (with `--no-labels`) |
| `mask.png` | white body on black, nothing else, anti-aliased | inpainting mask; acceptance check |
| `template.json` | per fruit: cell rectangle, middle `at` (px), `px` per size unit, body bounds | checker and warper |

Layout, matching the existing `art/*-sheet.jpg` so `fit-sprites.py` cuts a painted sheet unchanged:

- 2000x1493 (`--size WxH` for other sizes), 4 columns x 3 rows of equal cells (500 x 497.7).
- Order: Blueberry, Strawberry, Lime, Plum / Kiwi, Apple, Orange, Dragon fruit / Coconut, Pineapple, Watermelon, Pumpkin.
- One scale for every fruit (default 28% of the cell's short side = 139 px per size unit; `--unit` to change), as the
  existing sheets draw every fruit about the same size. In-game size comes from the fruit table, not the sheet.
- The middle sits low in the cell (the lowest body clears the cell bottom by 4%), leaving about 1.1 size units above
  the body for stems, leaves and crowns (a pineapple crown needs ~1.1).
- Above the dashed line, outside the body: stems, leaves, crowns, spikes may go. Everything else stays inside the
  outline. Background stays pure black (`fit-sprites.py` treats max channel < 18 as background).

Options: `--no-labels` (always for model input: text in the image gets painted), `--no-guides` (silhouettes only),
`--fill`, `--out`.

## 2. Generating a style

Generate per fruit cell, not the whole sheet at once: models hold one silhouette far better than twelve. Crop the
cell from `template.png --no-labels --no-guides` and `mask.png` (rectangles in `template.json`), generate, paste back.

Three ways, best first:

1. **Inpainting with the mask** (SDXL / Flux inpaint, or any editor with a mask input). Input: the template cell;
   mask: the body dilated by ~8% of size *above the dashed line only* (so a stem can grow up) and by ~1% elsewhere.
   Denoise 1.0 inside the mask; outside stays black. Strongest guarantee of silhouette.
2. **ControlNet-style conditioning** (Canny / lineart / segmentation from the template). Control weight 0.8-1.0,
   end step 0.8-1.0. Use the outline-only render for Canny, the mask for segmentation. Good for styles where the
   model needs freedom inside the body (pixel art, gems).
3. **img2img** on the grey template, strength 0.55-0.7. Weakest: shapes drift at high strength, style is weak at
   low. Use only when 1 and 2 aren't available (e.g. a chat image model: attach the template, see the prompt below).

Run 4-8 seeds per fruit and keep the best by the acceptance score (section 3), not by eye.

### Prompt template

```
{STYLE_DESC}. A single {FRUIT}, {FRUIT_DESC}, filling the grey silhouette exactly: same outline, same size,
same position. Front view, centred, no perspective tilt. {EXTRAS_RULE}
Pure black background (#000000), no shadow, no ground, no glow, no reflection, no text, no border.
```

Negative: `text, letters, watermark, drop shadow, cast shadow, floor, gradient background, vignette, multiple fruit,
cropped, cut off, outline outside the shape, halo, glow`.

`EXTRAS_RULE`: "Stem / leaves may stick out above the top of the shape only." for fruit with extras; "Nothing outside the
shape." for the rest.

`STYLE_DESC`, one line per style, e.g.:

- cartoon: "Flat cartoon game sprite, bold clean shapes, soft cel shading, thick dark outline inside the edge"
- photo: "Studio photograph, sharp focus, soft key light from top left"
- pixel: "64x64 pixel art, limited palette, no anti-aliasing, upscaled with nearest neighbour"
- gems: "Faceted cut gemstone carved in the shape of the fruit, crisp facets, internal sparkle"

`FRUIT_DESC` (shared by all styles; matches the shapes in GEO):

| # | fruit | description | extras above the line |
|---|---|---|---|
| 0 | Blueberry | round dusty-blue berry, small five-point crown at top | none |
| 1 | Strawberry | red, wider at top, rounded tip at bottom, yellow seeds | green leafy cap |
| 2 | Lime | green, oval wider than tall, small nub at each end | none |
| 3 | Plum | deep purple, round with a faint vertical crease | short stem |
| 4 | Kiwi | fuzzy brown, oval wider than tall | none |
| 5 | Apple | red, slightly lumpy, wider at top | stem and one leaf |
| 6 | Orange | round, dimpled orange peel | small leaf |
| 7 | Dragon fruit | pink, egg-shaped, green-tipped scales at the sides and top | green scale tips |
| 8 | Coconut | round, brown, hairy husk | none |
| 9 | Pineapple | golden, tall oval, diamond pattern | green spiky crown |
| 10 | Watermelon | round, dark green with light stripes | short stem |
| 11 | Pumpkin | orange, wide, ribbed lobes | stem and leaf |

Keep this table in step with GEO: if a shape changes (section 5), change its description.

### Keeping the silhouette

- Say "filling the grey silhouette exactly" and "same outline, same size" in the prompt; models weight that.
- Inpainting: keep the mask tight (above); ControlNet: weight ≥ 0.8; img2img: strength ≤ 0.7.
- No shadows, glows or rims: they are "drawn" and land outside the shape. Ask for none, and reject them in the check.
- Body colours near black (a black olive, a dark gem) get read as background by the cutter: keep body pixels'
  brightest channel ≥ 30, or add a lighter rim inside the edge.
- Post-process before checking: set every pixel outside the dilated mask (section 2.1) to pure black.

## 3. Acceptance check, per fruit

Cut the painted cell the way `fit-sprites.py` does (non-black, then its body by an opening a sixth of the fruit's size,
leaf-green removed for the leafy fruit), put it on the template's grid with the template's own middle and scale (no
re-placement), and measure:

| measure | pass |
|---|---|
| IoU of cut body vs template body | ≥ 0.97 |
| body paint outside the template (excluding the above-the-line zone) | ≤ 6% of size: no pixel more than 0.06 size units outside the outline |
| template body left unpainted | ≤ 2% of the body's area |
| body middle vs template middle | ≤ 0.03 size units |
| background outside the dilated mask | max channel < 18 everywhere |

On failure, in order:

1. **Regenerate** that fruit (new seed; for drift, raise ControlNet weight or tighten the mask). Up to ~8 tries.
2. **Auto-warp** the best try onto the template: move and scale it to the best IoU (as `place()` in `fit-sprites.py`
   does), then if still short, a radial warp: for each angle from the middle, stretch the picture's body edge to the
   template's edge (smooth over ~20 degrees; extras above the line move with the edge below them). Re-check. Warps up
   to ~8% of radius look natural; more than that, regenerate or fix by hand.
3. **Hand fix**: paint over the edge in an editor using `mask.png` as a selection.

Then run `npm run style -- newstyle-sheet.png`, look at `art/newstyle-check.png` (red = drawn but not colliding: only
extras; blue = colliding but not drawn: next to none), and `npm test`.

## 4. Locking the shapes

`fit-sprites.py` currently re-fits GEO from all the sheets every run, so a template-drawn sheet still nudges the
shapes, and the template drifts from what the game uses. For a draw-to-the-shape pipeline the shapes must be the
source of truth: `fit-sprites.py` needs a mode (e.g. `--keep-geo`) that reads GEO from `src/content/geometry.js`, skips
`fit_circles`, and only places each style on it. Once all styles are drawn to the template, that becomes the default.

## 5. Authoring a shape

A shape is a list of circles `[u, v, k]` in size units (middle at 0,0; y down; 1 unit = the fruit's radius), plus
`box` and `rho2`, which follow from the circles.

1. Start from the silhouette you want: a reference picture, or a sketch. Either edit `parts` by hand (3-6 circles: one
   big one for the body, smaller ones for lobes and points), or draw the silhouette as a white-on-black mask and fit
   it with `fit_circles` from `fit-sprites.py` (it takes a mask on its grid).
2. Normalise: the body's middle at (0,0) and its equal-area radius 1 (as `fit-sprites.py` does); recompute `box` and
   `rho2` (mean squared distance from the middle over the body, divided by radius squared).
3. Put it in GEO, run `npm run template`, look at `template.png`. Avoid notches between circles smaller than ~0.05
   units: they show as bumps in the template that no artist will draw (the current blueberry, orange and coconut have
   some; worth smoothing to fewer circles).
4. Regenerate that fruit in every style (section 2), check (section 3), `npm test`.

A new fruit (a 13th) also needs an entry in the fruit table `T` in `src/content/fruits.js`, a 13th cell (the sheet layout and
`fit-sprites.py` assume 4x3 = 12; that's a separate change), and a row in the description table above.

## 6. Shape variants and skins per shape

Today: one shape per fruit, every skin drawn to it. If a skin needs a different silhouette (a "gems" pumpkin cut as a
hexagon, say), that is a **shape variant**, not a looser check:

- Shapes become keyed: `GEO[fruit]` is the default, `GEO_VARIANTS[variant][fruit]` overrides some fruit.
- A style names its variant (`shape:'faceted'`); fruit it doesn't override use the default.
- `make-template.py --variant faceted` draws that variant's template; skins for it are drawn to it.
- Physics: fruit of one kind still need one shape at a time, so switching to a style with another variant must
  re-shape live fruit (or only be allowed between games). That trade-off needs a decision before building it.

Until then: one shape per fruit, and skins that don't fit get redrawn or warped, not refitted.

## 7. Iterating

- Keep generated tries in `art/gen/STYLE/FRUIT-SEED.png` (untracked) with their scores, so the best can be re-picked.
- Version the prompt table here; when a style is regenerated, note the model, method and settings in its sheet's
  commit message.
- Next tools to write: `tools/check-sheet.py` (section 3, reading `template.json` and `mask.png`, printing a pass/fail
  table and writing a check picture), then `tools/warp-to-template.py` (section 3, step 2).
