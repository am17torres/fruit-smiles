#!/usr/bin/env python3
"""Draw the fruit shapes as a template sheet, for drawing (or generating) a new fruit style TO the shapes.

  python3 tools/make-template.py                      art/templates/template.png, mask.png, template.json
  python3 tools/make-template.py --no-labels          no fruit names (use this one as image-model input)
  python3 tools/make-template.py --no-guides          no centre marks or stem lines either: just the silhouettes
  python3 tools/make-template.py --size 2000x1493 --out art/templates

It reads the shared collision shapes (`const GEO=[...]` between `// geometry` and `// end geometry` in
src/content/geometry.js) and draws each fruit's body, the union of its circles, in its cell of a 4x3 sheet on black: the
same layout as the style sheets in art/ (smallest fruit first, rows of 4), so a sheet painted over it can go straight to
tools/fit-sprites.py.

It writes, in --out:
  - template.png   black background; each body filled mid-grey with a thin white outline. Guides (unless --no-guides):
                   a small cross at the body's middle and a dashed line at the top of the body (stems, leaves and crowns
                   may go above it, outside the body; the body itself may not). A faint name in the corner (unless
                   --no-labels).
  - mask.png       white body on black, nothing else: the inpainting mask (paint here, keep the rest black).
  - template.json  where each body is: cell, middle (pixels) and pixels per size unit, so a checker can compare a
                   painted sheet with the template.
Every fruit is drawn at the same scale (--unit pixels per size unit), as in the existing sheets. Needs numpy and Pillow.
"""
import argparse, json, os, re, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont

NAMES = ['Blueberry', 'Strawberry', 'Lime', 'Plum', 'Kiwi', 'Apple', 'Orange', 'Dragon fruit', 'Coconut', 'Pineapple',
         'Watermelon', 'Pumpkin']
HERE = os.path.dirname(os.path.abspath(__file__))

ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
ap.add_argument('--size', default='2000x1493', help='sheet size WxH in pixels (default 2000x1493, like art/*-sheet.jpg)')
ap.add_argument('--out', default=os.path.join(HERE, '..', 'art', 'templates'), help='folder to write to')
ap.add_argument('--game', default=os.path.join(HERE, '..', 'src', 'content', 'geometry.js'), help='where GEO is read from')
ap.add_argument('--unit', type=float, default=0, help='pixels per size unit (default: 28%% of the smaller cell side)')
ap.add_argument('--no-labels', action='store_true', help='leave out the fruit names')
ap.add_argument('--no-guides', action='store_true', help='leave out the centre marks and stem lines')
ap.add_argument('--fill', type=int, default=128, help='grey level of the body (default 128)')
A = ap.parse_args()

m = re.fullmatch(r'(\d+)[xX](\d+)', A.size)
if not m: sys.exit(f'--size: expected WxH, got {A.size!r}')
W, H = int(m[1]), int(m[2])
CW, CH = W / 4, H / 3

# ---- the shapes: the JS array literal between the markers, made into JSON (bare keys quoted, trailing commas dropped)
src = open(A.game, encoding='utf-8').read()
blk = re.search(r'// geometry\n(.*?)// end geometry', src, re.S)
if not blk: sys.exit(f'{A.game}: no `// geometry` ... `// end geometry` block')
arr = re.search(r'const\s+GEO\s*=\s*(\[.*\])\s*;', blk[1], re.S)
if not arr: sys.exit(f'{A.game}: no `const GEO=[...]` in the geometry block')
js = re.sub(r'//[^\n]*', '', arr[1])
js = re.sub(r'([{,]\s*)([A-Za-z_]\w*)\s*:', r'\1"\2":', js)
js = re.sub(r',\s*([\]}])', r'\1', js)
GEO = json.loads(js)
if len(GEO) != 12: sys.exit(f'expected 12 fruit in GEO, found {len(GEO)}')

def box(g):  # the body's bounds in size units, from its circles (GEO's own box is on a coarse grid)
    P = np.array(g['parts'], float)
    return P[:, 0] - P[:, 2], P[:, 1] - P[:, 2], P[:, 0] + P[:, 2], P[:, 1] + P[:, 2]
lo_y = min(min(box(g)[1]) for g in GEO); hi_y = max(max(box(g)[3]) for g in GEO)
lo_x = min(min(box(g)[0]) for g in GEO); hi_x = max(max(box(g)[2]) for g in GEO)

# ---- the layout: one scale for every fruit; the middle a little low in the cell, so stems and crowns fit above
R = A.unit or .28 * min(CW, CH)
margin = .04 * CH
if (hi_x - lo_x) * R > CW - 2 * margin: sys.exit(f'--unit {R:.0f} too big: the widest body does not fit its cell')
CY = CH - margin - hi_y * R          # the middle, from the cell's top: the lowest body just clears the bottom
if CY + lo_y * R < margin: sys.exit(f'--unit {R:.0f} too big: the tallest body does not fit its cell')

# ---- draw: the signed distance to the union of circles (negative inside), so edges come out smooth at any size
Y, X = np.mgrid[0:H, 0:W].astype(np.float32) + .5
sdf = np.full((H, W), np.inf, np.float32)
cells = []
for k, g in enumerate(GEO):
    r, c = divmod(k, 4)
    x0, y0 = c * CW, r * CH
    cx, cy = x0 + CW / 2, y0 + CY
    ys, xs = slice(int(y0), int(np.ceil(y0 + CH))), slice(int(x0), int(np.ceil(x0 + CW)))
    for u, v, w in g['parts']:
        d = np.hypot(X[ys, xs] - (cx + u * R), Y[ys, xs] - (cy + v * R)) - w * R
        sdf[ys, xs] = np.minimum(sdf[ys, xs], d)
    b = box(g)
    cells.append(dict(name=NAMES[k], cell=[round(x0, 1), round(y0, 1), round(CW, 1), round(CH, 1)],
                      at=[round(cx, 1), round(cy, 1)], px=round(R, 2),
                      body=[round(cx + min(b[0]) * R, 1), round(cy + min(b[1]) * R, 1),
                            round(cx + max(b[2]) * R, 1), round(cy + max(b[3]) * R, 1)]))

inside = np.clip(.5 - sdf, 0, 1)                       # coverage of each pixel by the body
lw = max(1.5, W / 1000)                                # outline width, pixels
edge = np.clip(lw / 2 + .5 - np.abs(sdf), 0, 1)
img = inside * A.fill
img = img * (1 - edge) + 255 * edge
os.makedirs(A.out, exist_ok=True)
Image.fromarray((inside * 255 + .5).astype(np.uint8)).save(os.path.join(A.out, 'mask.png'))

out = Image.fromarray(np.clip(img + .5, 0, 255).astype(np.uint8)).convert('RGB')
dr = ImageDraw.Draw(out)
guide = (90, 90, 90)
if not A.no_guides:
    for cl in cells:
        cx, cy = cl['at']; s = .08 * R
        dr.line([(cx - s, cy), (cx + s, cy)], fill=(200, 200, 200), width=2)
        dr.line([(cx, cy - s), (cx, cy + s)], fill=(200, 200, 200), width=2)
        # stems, leaves and crowns go above this line; the body stays below it
        x0, y0, cw, _ = cl['cell']; top = cl['body'][1] - 2
        xa, dash = x0 + .08 * cw, .025 * cw
        while xa < x0 + .92 * cw:
            dr.line([(xa, top), (min(xa + dash, x0 + .92 * cw), top)], fill=guide, width=2); xa += 2 * dash
if not A.no_labels:
    try: font = ImageFont.load_default(size=max(10, int(CH * .035)))
    except TypeError: font = ImageFont.load_default()
    for cl in cells:
        x0, y0 = cl['cell'][:2]
        dr.text((x0 + .02 * CW, y0 + .02 * CH), cl['name'], fill=(70, 70, 70), font=font)
out.save(os.path.join(A.out, 'template.png'))

json.dump(dict(size=[W, H], grid=[4, 3], unit_px=round(R, 2), source='src/content/geometry.js GEO', fruit=cells),
          open(os.path.join(A.out, 'template.json'), 'w'), indent=1)
print(f'wrote {", ".join(os.path.relpath(os.path.join(A.out, f)) for f in ["template.png", "mask.png", "template.json"])}'
      f' ({W}x{H}, {R:.0f} px per size unit)')
