#!/usr/bin/env python3
"""Make a fruit style from a sprite sheet: one command, and the style is in the game.

  npm run style -- path/to/gems.png            (or: python3 tools/fit-sprites.py path/to/gems.png)
  npm run style -- pixel.png --pixel           pixel art, drawn without smoothing so it stays crisp
  npm run style -- sheet.jpg --style gems --name "Gem stones"

SHEET: a picture of the 12 fruit in order (rows of 4, smallest first: blueberry, strawberry, lime, plum / kiwi, apple,
orange, dragon fruit / coconut, pineapple, watermelon, pumpkin) on a flat black background.
The style is named after the file (gems.png or gems-sheet.jpg: style "gems", shown in the menu as "Gems") unless
--style / --name say otherwise. Running it again for the same style replaces that style (keeping its name and --pixel).

It writes:
  - art/STYLE-sheet.EXT   the sheet itself, kept so the style can be made again
  - styles/STYLE.webp     all the fruit, cut out and packed into one picture (the game loads this)
  - index.html            the style's data, between `// style:STYLE` and `// end style:STYLE`, so it shows in the menu
  - art/STYLE-check.png   for you to look at: each fruit dimmed, its collision outline in yellow, red where something
                          is drawn but doesn't collide (should be only stems, leaves, spikes), blue where something
                          collides but isn't drawn (should be next to none)
and prints, per fruit, how many circles it got and how closely they match. Then run `npm test`: a test checks every
style's outlines against what is painted.

For each fruit it finds:
  - the fruit, cut out: everything not black, with black pockets (inside a curly vine, say) see-through, and soft
    edges recovered from how bright the edge pixels are against the black;
  - its body: the fruit without thin bits (stems, leaves, spikes), by an opening a sixth of its size wide. For the
    fruit listed in --leafy, green is not body either (a leaf on an orange, a crown on a pineapple);
  - its size unit: the radius of a circle with the same area as the body, so every style fills the jar alike;
  - its collision shape: a few circles, nudged to match the body as closely as possible, keeping only those that help;
  - where its face goes: on the body's middle line, as big as fits inside the body.
Needs numpy, scipy and Pillow.
"""
import sys, json, re, argparse, os
import numpy as np
from PIL import Image
from scipy import ndimage as nd

ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
ap.add_argument('sheet', help='the sprite sheet: a picture of the 12 fruit on black')
ap.add_argument('style', nargs='?', help='(old form) the style id; same as --style')
ap.add_argument('--style', dest='style_opt', default=None, help='the style id (default: from the file name)')
ap.add_argument('--leafy', default='5,6,9,11', help='fruit (0-11) whose green parts are not body')
ap.add_argument('--name', default=None, help='the name shown in the menu (default: the id, capitalised)')
ap.add_argument('--pixel', action='store_true', help='pixel art: drawn without smoothing, so it stays crisp')
ap.add_argument('--game', default=os.path.join(os.path.dirname(__file__), '..', 'index.html'))
A = ap.parse_args()
A.style = A.style_opt or A.style or re.sub(r'[-_ ]?sheet$', '', os.path.splitext(os.path.basename(A.sheet))[0], flags=re.I)
A.style = re.sub(r'\W+', '_', A.style.lower()).strip('_')
if not re.match(r'^[a-z]\w*$', A.style) or A.style == 'classic': sys.exit(f'pick a style id with --style (got {A.style!r})')
ROOT = os.path.dirname(os.path.abspath(A.game))
LEAFY = {int(x) for x in A.leafy.split(',') if x}
NAMES = ['Blueberry', 'Strawberry', 'Lime', 'Plum', 'Kiwi', 'Apple', 'Orange', 'Dragon fruit', 'Coconut', 'Pineapple', 'Watermelon', 'Pumpkin']

def disk(r):
    y, x = np.ogrid[-r:r + 1, -r:r + 1]; return x * x + y * y <= r * r

# ---- cut the sheet into its 12 fruit
img = np.asarray(Image.open(A.sheet).convert('RGB')).astype(float); H, W = img.shape[:2]
v = img.max(2); dark = v < 18
lab, n = nd.label(dark); sz = nd.sum(dark, lab, range(1, n + 1))
edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
pockets = {i + 1 for i, s in enumerate(sz) if s > 120}
fg = ~np.isin(lab, list(edge | pockets))
fl, fn = nd.label(fg); fs = nd.sum(fg, fl, range(1, fn + 1))
big = [i + 1 for i, s in enumerate(fs) if s > 2000]
if len(big) != 12: sys.exit(f'expected 12 fruit, found {len(big)}')
cen = {i: nd.center_of_mass(fl == i) for i in big}
order = sorted(big, key=lambda i: (int(cen[i][0] // (H / 3)), cen[i][1]))
own = {i: fl == i for i in order}
for s in (i + 1 for i, x in enumerate(fs) if 30 < x <= 2000):  # crumbs: a leaf drawn apart from its fruit
    cy, cx = nd.center_of_mass(fl == s); own[min(order, key=lambda i: np.hypot(cy - cen[i][0], cx - cen[i][1]))] |= fl == s

rows, sprites, checks = [], [], []
for k, i in enumerate(order):
    ys, xs = np.where(own[i]); y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    m = own[i][y0:y1, x0:x1]; c = img[y0:y1, x0:x1]; vv = c.max(2)
    # soft edges: against black, an edge pixel is its colour times how much of it there is
    core = nd.binary_erosion(m, iterations=3)
    _, (iy, ix) = nd.distance_transform_edt(~core, return_indices=True)
    inner = c[iy, ix]; vin = np.maximum(inner.max(2), 1)
    band = nd.binary_dilation(m, iterations=2) & ~core
    a = core.astype(float); a[band] = np.clip(vv[band] / vin[band], 0, 1); a[band & (vv < 14)] = 0
    rgba = np.dstack([np.where(band[..., None], inner, c), a * 255]).clip(0, 255).astype(np.uint8)
    # the body
    R0 = np.sqrt(m.sum() / np.pi); r0 = int(round(.16 * R0)); mb = m.copy()
    # leaf: a clearly coloured pixel whose hue is green, from yellow-green on. Shine (near white) is not leaf, however
    # green it is. The pineapple's body is golden, so its crown starts a little further along; the pumpkin's leaf is
    # olive, and its body far from it, so there leaf starts sooner
    if k in LEAFY:
        mx, mn = c.max(2), c.min(2); ch = np.maximum(mx - mn, 1e-6)
        hue = np.where(mx == c[..., 1], 60 * (2 + (c[..., 2] - c[..., 0]) / ch), np.where(mx == c[..., 0], 60 * (((c[..., 1] - c[..., 2]) / ch) % 6), 60 * (4 + (c[..., 0] - c[..., 1]) / ch)))
        mb &= ~((hue >= {9: 62, 11: 40}.get(k, 55)) & (hue <= 175) & (ch / np.maximum(mx, 1) > .3) & (mx > 40))
    p = np.pad(mb, r0 + 2); b = nd.binary_opening(p, disk(r0))[r0 + 2:-r0 - 2, r0 + 2:-r0 - 2]
    l, nl = nd.label(b)
    if nl > 1: b = l == (np.argmax(nd.sum(b, l, range(1, nl + 1))) + 1)
    yy, xx = np.where(a > .02); t0, t1, l0, l1 = yy.min(), yy.max() + 1, xx.min(), xx.max() + 1
    rgba, b = rgba[t0:t1, l0:l1], b[t0:t1, l0:l1]
    Ab = b.sum(); r = np.sqrt(Ab / np.pi); cy, cx = nd.center_of_mass(b)
    by, bx = np.nonzero(b); rho2 = ((by - cy) ** 2 + (bx - cx) ** 2).mean() / r ** 2
    # collision circles: start from the biggest circles inside the body, then nudge them to match it
    D = nd.distance_transform_edt(np.pad(b, 1))[1:-1, 1:-1]
    Y, X = np.mgrid[0:b.shape[0], 0:b.shape[1]]
    cand = [(y, x, D[y, x]) for y in range(0, b.shape[0], 3) for x in range(0, b.shape[1], 3) if D[y, x] > r * .18]
    cov = np.zeros_like(b); parts = []
    for _ in range(7):
        def gain(y, x, R):  # how much of the body this circle would add
            sl = np.s_[int(max(0, y - R)):int(y + R + 1), int(max(0, x - R)):int(x + R + 1)]
            return (((Y[sl] - y) ** 2 + (X[sl] - x) ** 2 <= R * R) & ~cov[sl]).sum()
        y, x, R = max(cand, key=lambda c_: gain(*c_))
        cov |= (Y - y) ** 2 + (X - x) ** 2 <= R * R; parts.append((x, y, R))
        if cov.sum() / Ab >= .985: break
    # matched on a grid with room round the picture, so a circle can't grow past its edge unnoticed
    q = max(1, int(round(r / 40))); M = int(np.ceil(.5 * r / q)); bs = np.pad(b[::q, ::q], M); Ys, Xs = np.mgrid[0:bs.shape[0], 0:bs.shape[1]]
    P = [[x / q + M, y / q + M, R / q] for x, y, R in parts]
    def match(P):
        U = np.zeros_like(bs)
        for x, y, R in P: U |= (Xs - x) ** 2 + (Ys - y) ** 2 <= R * R
        return (U & bs).sum() / (U | bs).sum()
    cur = match(P)
    for stp in (2, 1, .5, .5, .25, .25):
        for j in range(len(P)):
            for d in range(3):
                for sg in (stp, -stp):
                    T = [p_[:] for p_ in P]; T[j][d] += sg; mv = match(T)
                    if mv > cur + 1e-5: P, cur = T, mv
        while len(P) > 1:
            drops = [match(P[:j] + P[j + 1:]) for j in range(len(P))]; j = int(np.argmax(drops))
            if cur - drops[j] < .006: P.pop(j); cur = drops[j]
            else: break
    parts = [((x - M) * q, (y - M) * q, R * q) for x, y, R in P]
    fx = int(round(cx)); col = D[:, fx]; fy = int(np.argmax(col)); fr = col[fy]
    f3 = lambda z: float('%.3g' % z)
    pr = [[f3((x - cx) / r), f3((y - cy) / r), f3(R / r)] for x, y, R in parts]
    if len(pr) == 1: pr[0][0] = pr[0][1] = 0
    rows.append(dict(at=[round(cx, 1), round(cy, 1)], px=round(r, 2), parts=pr,
                     face=[f3((fx - cx) / r), f3((fy - cy) / r), f3(fr / r)],
                     box=[f3((bx.min() - cx) / r), f3((by.min() - cy) / r), f3((bx.max() + 1 - cx) / r), f3((by.max() + 1 - cy) / r)],
                     vis=[f3(-cx / r), f3(-cy / r), f3((rgba.shape[1] - cx) / r), f3((rgba.shape[0] - cy) / r)], rho2=round(rho2, 3)))
    sprites.append(rgba); checks.append((rgba, parts, cx, cy, r))
    print(f'{NAMES[k]:13s} {len(pr)} circles, match {cur:.3f}')

# ---- pack the sprites into one picture: three rows of four
G = 4; grid = [sprites[i * 4:i * 4 + 4] for i in range(3)]
Wt = max(sum(s.shape[1] + G for s in g) for g in grid) + G; Ht = sum(max(s.shape[0] for s in g) + G for g in grid) + G
atlas = np.zeros((Ht, Wt, 4), np.uint8); y = G
for gi, g in enumerate(grid):
    x = G
    for j, s in enumerate(g):
        atlas[y:y + s.shape[0], x:x + s.shape[1]] = s; rows[gi * 4 + j]['src'] = [x, y, s.shape[1], s.shape[0]]; x += s.shape[1] + G
    y += max(s.shape[0] for s in g) + G
root = os.path.dirname(os.path.abspath(A.game)); os.makedirs(os.path.join(root, 'styles'), exist_ok=True)
out = os.path.join(root, 'styles', A.style + '.webp'); Image.fromarray(atlas).save(out, quality=88, method=6)
print('wrote', out, os.path.getsize(out) // 1024, 'KB')

# ---- the style's data, into the game
keys = ['src', 'at', 'px', 'parts', 'face', 'box', 'vis', 'rho2']
data = ',\n  '.join(json.dumps({k: f[k] for k in keys}, separators=(',', ':')) for f in rows)
g = open(A.game).read()
pat = re.compile(rf" // style:{re.escape(A.style)}\n.*? // end style:{re.escape(A.style)}\n", re.S)
old = pat.search(g)
if old and not A.name: A.name = (re.search(r"name:'([^']*)'", old[0]) or [None, None])[1]
if old and 'pixel:true' in old[0]: A.pixel = True
name = (A.name or A.style.replace('_', ' ').capitalize()).replace("'", "\\'")
px = ',pixel:true' if A.pixel else ''
block = f" // style:{A.style}\n {A.style}:{{name:'{name}',img:'styles/{A.style}.webp'{px},fruit:[\n  {data}]}},\n // end style:{A.style}\n"
if old: g = pat.sub(lambda _: block, g)
else:  # a new style goes last, after the other styles (the menu lists them in this order)
    ends = list(re.finditer(r" // end style:[\w-]+\n", g))
    if not ends: sys.exit('could not find where the styles are in ' + A.game)
    g = g[:ends[-1].end()] + block + g[ends[-1].end():]
open(A.game, 'w').write(g); print('updated', A.game)

# ---- keep the sheet, and draw the check picture
import shutil
keep = os.path.join(ROOT, 'art', A.style + '-sheet' + os.path.splitext(A.sheet)[1].lower())
os.makedirs(os.path.dirname(keep), exist_ok=True)
if os.path.abspath(A.sheet) != os.path.abspath(keep): shutil.copyfile(A.sheet, keep); print('kept the sheet as', keep)
tiles = []
for rgba, parts, cx, cy, r in checks:
    h, w = rgba.shape[:2]; a = rgba[..., 3] > 128; Y, X = np.mgrid[0:h, 0:w]; U = np.zeros((h, w), bool)
    for x, y, R in parts: U |= (X - x) ** 2 + (Y - y) ** 2 <= R * R
    o = np.full((h, w, 3), 30.); o[a] = rgba[a, :3] * .45 + 30
    o[a & ~U] = [255, 60, 60]; o[U & ~a] = [60, 140, 255]; o[U & ~nd.binary_erosion(U, iterations=2)] = [255, 255, 0]
    t = Image.fromarray(o.astype(np.uint8)); t.thumbnail((300, 300)); tiles.append(t)
sheet_img = Image.new('RGB', (1200, 900), (20, 20, 20))
for i, t in enumerate(tiles): sheet_img.paste(t, ((i % 4) * 300 + (300 - t.width) // 2, (i // 4) * 300 + (300 - t.height) // 2))
chk = os.path.join(ROOT, 'art', A.style + '-check.png'); sheet_img.save(chk)
print(f"\ndone: style '{A.style}' (\"{name}\") is in the game's Fruit style menu.\nlook at {chk}, then run npm test")
