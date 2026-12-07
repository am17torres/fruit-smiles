#!/usr/bin/env python3
"""Make a fruit style from a sprite sheet: one command, and the style is in the game.

  npm run style -- path/to/gems.png            (or: python3 tools/fit-sprites.py path/to/gems.png)
  npm run style -- pixel.png --pixel           pixel art, drawn without smoothing so it stays crisp
  npm run style -- sheet.jpg --style gems --name "Gem stones"
  npm run style -- --remove gems               take a style out again
  npm run style                                just make everything again from the sheets in art/
  npm run style -- --keep-geo                  the same, but keep the game's fruit shapes: only the pictures change

SHEET: a picture of the 12 fruit in order (rows of 4, smallest first: blueberry, strawberry, lime, plum / kiwi, apple,
orange, dragon fruit / coconut, pineapple, watermelon, pumpkin) on a see-through background (a PNG with transparency:
best, as nothing has to be guessed), or on a flat one: black, or one bright colour that no fruit is (magenta, say),
which is keyed out first.
The style is named after the file (gems.png or gems-sheet.jpg: style "gems", shown in the menu as "Gems") unless
--style / --name say otherwise. Adding a sheet for a style that's there already replaces it (keeping its name and --pixel).

One shape per fruit, for every style. Each fruit collides with the same circles whatever it looks like, so switching
styles mid-game never moves a fruit. Those circles are fitted to the consensus of all the styles' pictures of that fruit
(each lined up on its middle and sized to the same area: where a third of them or more are, the fruit is), so no one style's quirk
decides the shape; then each style's pictures are moved and sized to sit on them as closely as they can. Adding a style
nudges the shapes a little, for every style: that's why every style is made again each time, from its sheet in art/.

It writes:
  - art/STYLE-sheet.EXT     the sheet itself, kept so the style can be made again
  - styles/STYLE.webp       each style's fruit, cut out and packed into one picture (the game loads this)
  - src/content/geometry.js the shapes (between `// geometry` and `// end geometry`)
  - src/content/styles.js   each style's data (between `// style:STYLE` and `// end style:STYLE`), so they show in the
                            Fruit style menu
  - art/STYLE-check.png     for you to look at (not kept in git): each fruit dimmed, the shape it collides with in
                            yellow, red where something is drawn but doesn't collide (should be only stems, leaves,
                            spikes, fuzz), blue where something collides but isn't drawn (should be next to none)
and prints, per fruit, how closely each style's picture matches the shared shape. Then run `npm test`: a test checks
every style against what is painted.

For each fruit in a sheet it finds:
  - the fruit, cut out: everything not black, with black pockets (inside a curly vine, say) see-through, and soft
    edges recovered from how bright the edge pixels are against the black;
  - its body: the fruit without thin bits (stems, leaves, spikes), by an opening a sixth of its size wide. For the
    fruit listed in --leafy, green is not body either (a leaf on an orange, a crown on a pineapple);
  - where its face goes: on the body's middle line, as big as fits inside the body.
Needs numpy, scipy and Pillow.
"""
import sys, json, re, argparse, os, shutil, hashlib
import numpy as np
from PIL import Image
from scipy import ndimage as nd

ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
ap.add_argument('sheet', nargs='?', help='the sprite sheet: a picture of the 12 fruit on black')
ap.add_argument('style', nargs='?', help='(old form) the style id; same as --style')
ap.add_argument('--style', dest='style_opt', default=None, help='the style id (default: from the file name)')
ap.add_argument('--name', default=None, help='the name shown in the menu (default: the id, capitalised)')
ap.add_argument('--pixel', action='store_true', help='pixel art: drawn without smoothing, so it stays crisp')
ap.add_argument('--remove', metavar='STYLE', help='take this style out of the game')
ap.add_argument('--leafy', default='3,5,6,9,11', help='fruit (0-11) whose green parts are not body')
ap.add_argument('--keep-geo', action='store_true', help="keep the game's fruit shapes as they are: only cut the pictures and place them on those shapes")
ap.add_argument('--quorum', type=int, default=1, help='how many styles must cover a spot for it to be fruit (default 1: any)')
ap.add_argument('--root', default=os.path.join(os.path.dirname(__file__), '..'), help='the game folder (default: this one)')
A = ap.parse_args()
LEAFY = {int(x) for x in A.leafy.split(',') if x}
NAMES = ['Blueberry', 'Strawberry', 'Lime', 'Plum', 'Kiwi', 'Apple', 'Orange', 'Dragon fruit', 'Coconut', 'Pineapple', 'Watermelon', 'Pumpkin']
ROOT = os.path.abspath(A.root); ART = os.path.join(ROOT, 'art')
# the game's data files this writes: generated, in this compact layout, and left out of Prettier
GEO_FILE = os.path.join(ROOT, 'src', 'content', 'geometry.js'); STYLES_FILE = os.path.join(ROOT, 'src', 'content', 'styles.js')
GEO_JS = open(GEO_FILE).read(); STYLES_JS = open(STYLES_FILE).read()
STYLE_PAT = lambda s: re.compile(rf" // style:{re.escape(s)}\n.*? // end style:{re.escape(s)}\n", re.S)
GEO_PAT = re.compile(r"// geometry\n.*?// end geometry\n", re.S)
if not GEO_PAT.search(GEO_JS): sys.exit(f'{GEO_FILE}: no `// geometry` ... `// end geometry` block')
f3 = lambda z: float('%.3g' % z)

def disk(r):
    y, x = np.ogrid[-r:r + 1, -r:r + 1]; return x * x + y * y <= r * r

def sheet_of(style):
    sh = sorted(f for f in os.listdir(ART) if f.startswith(style + '-sheet.')) if os.path.isdir(ART) else []
    return os.path.join(ART, sh[0]) if sh else None

# ---- which styles: those in the game (in their order), plus the one being added; each with its sheet, name and flags
styles = []  # [id, sheet, name, pixel]
for sid in re.findall(r" // style:(\w+)\n", STYLES_JS):
    blk = STYLE_PAT(sid).search(STYLES_JS)[0]
    styles.append([sid, sheet_of(sid), re.search(r"name:'((?:[^'\\]|\\.)*)'", blk)[1].replace("\\'", "'"), 'pixel:true' in blk])
if A.remove:
    if A.remove not in [s[0] for s in styles]: sys.exit(f'no style {A.remove!r} in the game')
    styles = [s for s in styles if s[0] != A.remove]
    for f in [os.path.join(ROOT, 'styles', A.remove + '.webp'), os.path.join(ART, A.remove + '-check.png'), sheet_of(A.remove)]:
        if f and os.path.exists(f): os.remove(f); print('removed', f)
if A.sheet:
    sid = A.style_opt or A.style or re.sub(r'[-_ ]?sheet$', '', os.path.splitext(os.path.basename(A.sheet))[0], flags=re.I)
    sid = re.sub(r'\W+', '_', sid.lower()).strip('_')
    if not re.match(r'^[a-z]\w*$', sid) or sid == 'classic': sys.exit(f'pick a style id with --style (got {sid!r})')
    keep = os.path.join(ART, sid + '-sheet' + os.path.splitext(A.sheet)[1].lower()); os.makedirs(ART, exist_ok=True)
    if os.path.abspath(A.sheet) != os.path.abspath(keep):
        for f in os.listdir(ART):  # a new sheet for a style replaces its old one
            if f.startswith(sid + '-sheet.'): os.remove(os.path.join(ART, f))
        shutil.copyfile(A.sheet, keep); print('kept the sheet as', keep)
    old = next((s for s in styles if s[0] == sid), None)
    entry = [sid, keep, A.name or (old[2] if old else sid.replace('_', ' ').capitalize()), A.pixel or bool(old and old[3])]
    if old: styles[styles.index(old)] = entry
    else: styles.append(entry)
for s in styles:
    if not s[1]: sys.exit(f'no sheet for the {s[0]} style in art/ (art/{s[0]}-sheet.png, say)')
if not styles: sys.exit('no styles: give a sheet')

# ---- a sheet on a coloured background (magenta, say) is first put on black, as if it had been painted there.
# The background is the colour round the sheet's edge: the pixels near it that join the edge, and big pockets of it
# inside a fruit (a tendril's loop), however small. Everything else is fruit and stays opaque, however close its colour comes to the
# background's (a gem's pink facet). Only a rim twelve pixels deep (fur and fibres let the background through that far) next to the background is partly see-through: each rim
# pixel is split into the solid fruit colour round it and the background, and keeps just its fruit part, which is what it
# would have been against black. Solid fruit is kept off black (max channel 20 at least), so nothing in a fruit reads as
# background below.
def unkey(img):
    edge = np.concatenate([img[:4].reshape(-1, 3), img[-4:].reshape(-1, 3), img[:, :4].reshape(-1, 3), img[:, -4:].reshape(-1, 3)])
    bg = np.median(edge, 0); d = np.sqrt(((img - bg) ** 2).sum(2))
    near = d < max(35, np.percentile(np.sqrt(((edge - bg) ** 2).sum(1)), 99.5) * 1.5)
    lab, n = nd.label(near); sz = nd.sum(near, lab, range(1, n + 1))
    keep = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    keep |= {i + 1 for i, s in enumerate(sz) if s > 4}  # a fruit is never this colour: any pocket of it is background
    back = np.isin(lab, list(keep)); fruit = ~back
    solid = nd.binary_erosion(fruit, iterations=12); rim = fruit & ~solid
    # the fruit colour a rim pixel is split against: the solid fruit round it, smoothed (one pixel deep in a fibre can be
    # tinged with the background itself), and where none is near, the nearest solid pixel's
    w = nd.gaussian_filter(solid.astype(float), 10); F = np.dstack([nd.gaussian_filter(img[..., j] * solid, 10) for j in range(3)]) / np.maximum(w, 1e-6)[..., None]
    _, (iy, ix) = nd.distance_transform_edt(~solid, return_indices=True); far = w < .02; F[far] = img[iy, ix][far]
    FB = F - bg; a = np.clip(((img - bg) * FB).sum(2) / np.maximum((FB ** 2).sum(2), 1), 0, 1)
    out = np.zeros_like(img)
    out[solid] = img[solid]
    out[rim] = np.clip(img[rim] - (1 - a[rim])[:, None] * bg, 0, 255)
    # taking too much of the background away leaves its missing colour behind (green, for magenta): a rim pixel that is
    # mostly background (a wisp of fur) is never further that way, against its red, than the fruit round it. A pixel that
    # is mostly fruit (a dark outline) keeps its colour
    miss = int(np.argmin(bg)); o, f, ar = out[rim], F[rim], a[rim]
    if miss: o[:, miss] = np.where(ar < .75, np.minimum(o[:, miss], o[:, 0] * np.maximum(f[:, miss], 1) / np.maximum(f[:, 0], 1) + 6), o[:, miss])
    out[rim] = o
    lift = solid & (out.max(2) < 20); out[lift] += (20 - out[lift].max(1))[:, None]
    # how much of each pixel is fruit: the cut uses this as it is, rather than guessing it from how bright the pixel is
    # against black (which would make a dark outline see-through)
    A = np.zeros(img.shape[:2]); A[solid] = 1; A[rim] = a[rim]
    return out, A

# ---- cut a sheet into its 12 fruit: each one's picture (RGBA), its body (a mask the same size), and the body's
# middle and equal-area radius in that picture's pixels
def cut(path, pixel=False):
    src = Image.open(path); keyed = None
    if 'A' in src.getbands() and np.asarray(src.getchannel('A')).min() < 255:
        # a sheet with its own see-through background (a PNG cut-out): its opacity is used as it is, nothing is guessed.
        # The colour is put on black (each pixel times how much of it there is), as the rest of the cut expects
        rgba = np.asarray(src.convert('RGBA')).astype(float); keyed = rgba[..., 3] / 255
        img = rgba[..., :3] * keyed[..., None]; H, W = img.shape[:2]
    else:
        img = np.asarray(src.convert('RGB')).astype(float); H, W = img.shape[:2]
        rim = np.concatenate([img[:4].reshape(-1, 3), img[-4:].reshape(-1, 3), img[:, :4].reshape(-1, 3), img[:, -4:].reshape(-1, 3)])
        if np.median(rim.max(1)) >= 18: img, keyed = unkey(img)  # not on black: key the background out first
    v = img.max(2); dark = v < 18 if keyed is None else keyed < .02
    lab, n = nd.label(dark); sz = nd.sum(dark, lab, range(1, n + 1))
    edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    pockets = {i + 1 for i, s in enumerate(sz) if s > 120}
    fg = ~np.isin(lab, list(edge | pockets))
    # a halo: a patch of near-black grey left round a fruit's edge (where a sparkle reaches out into the background), joined to
    # the background through more of the same, is not drawn; nor is the paler grey glow on the rim right by it. It still
    # counts as body, as before: the shapes and how the pictures sit on them stay as they were
    ch = img.max(2) - img.min(2); grey = fg & (v < 50) & (ch < 14) & (keyed is None)  # (a keyed sheet has no black to leave a halo)
    # Only a thick patch (4 pixels in, at least) is a halo: a photo's thin dark rim is the fruit's own shadow, and stays
    gl, gn = nd.label(grey); deep = nd.maximum(nd.distance_transform_edt(grey), gl, range(1, gn + 1)) if gn else []
    halo = np.isin(gl, [i for i in set(np.unique(gl[nd.binary_dilation(~fg) & grey])) - {0} if deep[i - 1] >= 4])
    if halo.any():
        halo |= nd.binary_dilation(halo, iterations=4) & nd.binary_dilation(~fg | halo, iterations=3) & fg & (v < 100) & (ch < 22)
    fl, fn = nd.label(fg); fs = nd.sum(fg, fl, range(1, fn + 1))
    big = [i + 1 for i, s in enumerate(fs) if s > 2000]
    if len(big) != 12: sys.exit(f'{path}: expected 12 fruit, found {len(big)}')
    cen = {i: nd.center_of_mass(fl == i) for i in big}
    order = sorted(big, key=lambda i: (int(cen[i][0] // (H / 3)), cen[i][1]))
    own = {i: fl == i for i in order}
    for s in (i + 1 for i, x in enumerate(fs) if 30 < x <= 2000):  # crumbs: a leaf drawn apart from its fruit
        cy, cx = nd.center_of_mass(fl == s); own[min(order, key=lambda i: np.hypot(cy - cen[i][0], cx - cen[i][1]))] |= fl == s
    out = []
    for k, i in enumerate(order):
        ys, xs = np.where(own[i]); y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
        m = own[i][y0:y1, x0:x1]; c = img[y0:y1, x0:x1]; vv = c.max(2); hm = halo[y0:y1, x0:x1]
        # the body
        R0 = np.sqrt(m.sum() / np.pi); r0 = int(round(.16 * R0)); mb = m.copy()
        # leaf: a clearly coloured pixel whose hue is green, from yellow-green on. Shine (near white) is not leaf, however
        # green it is. The pineapple's body is golden, so its crown starts a little further along; the pumpkin's leaf
        # is olive, and its body far from it, so there leaf starts sooner
        if k in LEAFY:
            mx, mn = c.max(2), c.min(2); ch = np.maximum(mx - mn, 1e-6)
            hue = np.where(mx == c[..., 1], 60 * (2 + (c[..., 2] - c[..., 0]) / ch), np.where(mx == c[..., 0], 60 * (((c[..., 1] - c[..., 2]) / ch) % 6), 60 * (4 + (c[..., 0] - c[..., 1]) / ch)))
            mb &= ~((hue >= {9: 62, 11: 40}.get(k, 55)) & (hue <= 175) & (ch / np.maximum(mx, 1) > .3) & (mx > 40))
        # dark spots inside the fruit (a coconut's eyes, the end of a kiwi) are fruit, not background: fill a hole when a
        # thick ring of fruit runs round it (a tendril's loop is thin, and stays see-through)
        hl, hn = nd.label(nd.binary_fill_holes(m) & ~m)
        for h in range(1, hn + 1):
            g = hl == h; ring = nd.binary_dilation(g, disk(max(2, r0 // 2))) & ~g
            if mb[ring].mean() > .85: m = m | g; mb = mb | g
        p = np.pad(mb, r0 + 2); b = nd.binary_opening(p, disk(r0))[r0 + 2:-r0 - 2, r0 + 2:-r0 - 2]
        l, nl = nd.label(b)
        if nl > 1: b = l == (np.argmax(nd.sum(b, l, range(1, nl + 1))) + 1)
        b = nd.binary_fill_holes(b)
        # soft edges: against black, an edge pixel is its colour times how much of it there is
        drawn = m & ~hm; core = nd.binary_erosion(drawn, iterations=3)
        _, (iy, ix) = nd.distance_transform_edt(~core, return_indices=True)
        inner = c[iy, ix]; vin = np.maximum(inner.max(2), 1)
        band = nd.binary_dilation(drawn, iterations=2) & ~core
        a = core.astype(float); a[band] = np.clip(vv[band] / vin[band], 0, 1); a[band & (vv < 14)] = 0; a[hm] = 0
        rgba = np.dstack([np.where(band[..., None], inner, c), a * 255]).clip(0, 255).astype(np.uint8)
        if keyed is not None:  # keyed: each pixel's own share of fruit, and its colour without the black it was put on
            a = keyed[y0:y1, x0:x1] * m; a[a < .02] = 0
            if pixel: a = (a >= .5).astype(float)  # pixel art has hard edges: a pixel is there or it isn't
            rgba = np.dstack([c / np.maximum(a, .02)[..., None], a * 255]).clip(0, 255).astype(np.uint8)
        yy, xx = np.where(a > .02); t0, t1, l0, l1 = yy.min(), yy.max() + 1, xx.min(), xx.max() + 1
        rgba, b = rgba[t0:t1, l0:l1], b[t0:t1, l0:l1]
        cy, cx = nd.center_of_mass(b)
        out.append(dict(rgba=rgba, body=b, at=[cx, cy], px=np.sqrt(b.sum() / np.pi)))
    return out

CUT = {}
for s in styles:
    print('cutting', os.path.relpath(s[1], ROOT)); CUT[s[0]] = cut(s[1], s[3])

# ---- the shared shapes. Bodies are compared on one grid in size units (L each side of the middle, S cells per unit)
L, S = 1.8, 48
gu = (np.arange(int(2 * L * S)) + .5) / S - L
GX, GY = np.meshgrid(gu, gu)
def sample(f, at, px):  # a style's body, seen on the grid, its middle at `at` and px pixels to a size unit
    b = f['body']; x = np.round(at[0] + GX * px).astype(int); y = np.round(at[1] + GY * px).astype(int)
    ok = (x >= 0) & (y >= 0) & (x < b.shape[1]) & (y < b.shape[0])
    return ok & b[np.clip(y, 0, b.shape[0] - 1), np.clip(x, 0, b.shape[1] - 1)]
def union(P, X=GX, Y=GY):
    U = np.zeros(X.shape, bool)
    for u, v, w in P: U |= (X - u) ** 2 + (Y - v) ** 2 <= w * w
    return U
iou = lambda U, B: (U & B).sum() / max((U | B).sum(), 1)

def fit_circles(B):  # a few circles matching a mask on the grid: biggest circles inside first, then nudged to match
    D = nd.distance_transform_edt(np.pad(B, 1))[1:-1, 1:-1] / S; Ab = B.sum()
    cand = [(GX[y, x], GY[y, x], D[y, x]) for y in range(0, B.shape[0], 2) for x in range(0, B.shape[1], 2) if D[y, x] > .18]
    cov = np.zeros_like(B); P = []
    for _ in range(7):
        u, v, w = max(cand, key=lambda c: (((GX - c[0]) ** 2 + (GY - c[1]) ** 2 <= c[2] ** 2) & ~cov).sum())
        cov |= (GX - u) ** 2 + (GY - v) ** 2 <= w * w; P.append([u, v, w])
        if cov.sum() / Ab >= .985: break
    cur = iou(union(P), B)
    for stp in (.04, .02, .01, .01, .005, .005):
        for j in range(len(P)):
            for d in range(3):
                for sg in (stp, -stp):
                    T = [p[:] for p in P]; T[j][d] += sg; mv = iou(union(T), B)
                    if mv > cur + 1e-5: P, cur = T, mv
        while len(P) > 1:  # keep only the circles that help
            drops = [iou(union(P[:j] + P[j + 1:]), B) for j in range(len(P))]; j = int(np.argmax(drops))
            if cur - drops[j] < .006: P.pop(j); cur = drops[j]
            else: break
    return P

def place(f, P, at, px):  # move and size a style's picture until its body matches the circles best
    U = union(P); cur = iou(U, sample(f, at, px))
    for stp in (.04, .02, .01, .005, .0025):
        for _ in range(3):
            for d in range(3):
                for sg in (1, -1):
                    t = [at[0], at[1], px]; t[d] += sg * stp * px; mv = iou(U, sample(f, t[:2], t[2]))
                    if mv > cur + 1e-6: at, px, cur = t[:2], t[2], mv
    return at, px, cur

GEO, PLACE, SAME = [], {s[0]: [] for s in styles}, {s[0]: set() for s in styles}
if A.keep_geo:
    m = re.search(r"const GEO=(\[.*?\]);\n// end geometry", GEO_JS, re.S)
    if not m: sys.exit('--keep-geo: the game has no fruit shapes yet')
    KEPT = json.loads(m[1])
    OLD = {s[0]: np.asarray(Image.open(f).convert('RGBA')) for s in styles for f in [os.path.join(ROOT, 'styles', s[0] + '.webp')] if os.path.exists(f)}
for k in range(12):
    pl = {s[0]: (CUT[s[0]][k]['at'], CUT[s[0]][k]['px']) for s in styles}
    if A.keep_geo:  # the shapes stay; each picture is moved and sized onto them, from where the game has it now
        same = set()
        for sid in pl:
            blk = STYLE_PAT(sid).search(STYLES_JS)
            rows = re.findall(r'"src":\[(\d+),(\d+),(\d+),(\d+)\],"at":\[([-\d.]+),([-\d.]+)\],"px":([-\d.]+)', blk[0]) if blk else []
            # a picture with the same outline as the one in the game keeps exactly where it sits; one about the same size
            # starts from where the game has it; a new picture (from a new sheet, or a sheet at another size) starts
            # from its own body's middle and size
            x, y, w, h = (int(z) for z in rows[k][:4]) if len(rows) == 12 else (0, 0, 0, 0); f = CUT[sid][k]['rgba']
            old = ([float(rows[k][4]), float(rows[k][5])], float(rows[k][6])) if len(rows) == 12 else None
            if f.shape[:2] == (h, w) and sid in OLD and ((OLD[sid][y:y + h, x:x + w, 3] > 128) != (f[..., 3] > 128)).mean() < .001:
                same.add(sid); pl[sid] = old
            elif old and abs(f.shape[0] / max(h, 1) - 1) < .05 and abs(f.shape[1] / max(w, 1) - 1) < .05:
                # both starts are tried, as where the game has it can be off by more than a small search recovers from
                a, b = place(CUT[sid][k], KEPT[k]['parts'], *old), place(CUT[sid][k], KEPT[k]['parts'], *pl[sid])
                pl[sid] = (a if a[2] >= b[2] else b)[:2]
        P = KEPT[k]['parts']; pl = {sid: pl[sid] if sid in same else place(CUT[sid][k], P, *pl[sid])[:2] for sid in pl}
    for rnd in range(0 if A.keep_geo else 3):
        # where the styles' bodies are: in at least --quorum of them (default 1: any). Where they disagree the shape
        # leans outward, as a gap (under one style's dimple, say) is far less to see than one fruit's picture sinking
        # into another's
        C = np.sum([sample(CUT[sid][k], *pl[sid]) for sid in pl], axis=0) >= min(A.quorum, len(pl))
        l, nl = nd.label(C)
        if nl > 1: C = l == (np.argmax(nd.sum(C, l, range(1, nl + 1))) + 1)
        # size unit: the consensus body's own middle and equal-area radius
        cx, cy, rr = GX[C].mean(), GY[C].mean(), np.sqrt(C.sum() / np.pi) / S
        P = [[(u - cx) / rr, (v - cy) / rr, w / rr] for u, v, w in fit_circles(C)]
        if len(P) == 1: P[0][0] = P[0][1] = 0
        pl = {sid: place(CUT[sid][k], P, *pl[sid])[:2] for sid in pl}
    U = union(P)
    if A.keep_geo: GEO.append(KEPT[k])
    else:
        rho2 = (GX[U] ** 2 + GY[U] ** 2).mean() / (np.sqrt(U.sum() / np.pi) / S) ** 2
        GEO.append(dict(parts=[[f3(u), f3(v), f3(w)] for u, v, w in P],
                        box=[f3(GX[U].min()), f3(GY[U].min()), f3(GX[U].max()), f3(GY[U].max())], rho2=round(rho2, 3)))
    line = []
    for sid in pl:
        at, px, m = place(CUT[sid][k], P, *pl[sid])
        if A.keep_geo and sid in same: at, px = pl[sid]; SAME[sid].add(k)
        PLACE[sid].append((at, px)); line.append(f'{sid} {m:.3f}')
    print(f'{NAMES[k]:13s} {len(P)} circles; match {", ".join(line)}')

# ---- each style: its pictures packed into one, its data, and its check picture
blocks = []
for sid, sheet, name, pixel in styles:
    rows, sprites = [], []
    for k, f in enumerate(CUT[sid]):
        (cx, cy), r = PLACE[sid][k]; rgba = f['rgba']
        D = nd.distance_transform_edt(np.pad(f['body'], 1))[1:-1, 1:-1]
        fx = int(round(min(max(cx, 0), D.shape[1] - 1))); col = D[:, fx]; fy = int(np.argmax(col))
        rows.append(dict(at=[round(cx, 1), round(cy, 1)], px=round(r, 2), face=[f3((fx - cx) / r), f3((fy - cy) / r), f3(col[fy] / r)],
                         vis=[f3(-cx / r), f3(-cy / r), f3((rgba.shape[1] - cx) / r), f3((rgba.shape[0] - cy) / r)]))
        if k in SAME[sid]:  # unchanged: its numbers stay exactly as they were
            for key in ('face', 'vis'): rows[-1][key] = json.loads(re.findall(rf'"{key}":(\[[^\]]*\])', STYLE_PAT(sid).search(STYLES_JS)[0])[k])
        sprites.append(rgba)
    G = 4; grid = [sprites[i * 4:i * 4 + 4] for i in range(3)]
    Wt = max(sum(s.shape[1] + G for s in g) for g in grid) + G; Ht = sum(max(s.shape[0] for s in g) + G for g in grid) + G
    atlas = np.zeros((Ht, Wt, 4), np.uint8); y = G
    for gi, g in enumerate(grid):
        x = G
        for j, s in enumerate(g):
            atlas[y:y + s.shape[0], x:x + s.shape[1]] = s; rows[gi * 4 + j]['src'] = [x, y, s.shape[1], s.shape[0]]; x += s.shape[1] + G
        y += max(s.shape[0] for s in g) + G
    os.makedirs(os.path.join(ROOT, 'styles'), exist_ok=True)
    out = os.path.join(ROOT, 'styles', sid + '.webp'); Image.fromarray(atlas).save(out, quality=88, method=6)
    # the picture's address carries a fingerprint of it, so a browser that kept an older picture can't pair it with
    # this data (each fruit is cut out of the picture by position); its size is written down too, for the game to check
    ver = hashlib.sha1(open(out, 'rb').read()).hexdigest()[:10]
    data = ',\n  '.join(json.dumps({k: f[k] for k in ['src', 'at', 'px', 'face', 'vis']}, separators=(',', ':')) for f in rows)
    nm = name.replace('\\', '\\\\').replace("'", "\\'")
    blocks.append(f" // style:{sid}\n {sid}:{{name:'{nm}',img:'styles/{sid}.webp?v={ver}',size:[{Wt},{Ht}]{',pixel:true' if pixel else ''},fruit:[\n  {data}]}},\n // end style:{sid}\n")
    tiles = []
    for k, f in enumerate(CUT[sid]):
        (cx, cy), r = PLACE[sid][k]; rgba = f['rgba']; h, w = rgba.shape[:2]; a = rgba[..., 3] > 128
        Y, X = np.mgrid[0:h, 0:w]; U = union([(cx + u * r, cy + v * r, q * r) for u, v, q in GEO[k]['parts']], X, Y)
        o = np.full((h, w, 3), 30.); o[a] = rgba[a, :3] * .45 + 30
        o[a & ~U] = [255, 60, 60]; o[U & ~a] = [60, 140, 255]; o[U & ~nd.binary_erosion(U, iterations=2)] = [255, 255, 0]
        t = Image.fromarray(o.astype(np.uint8)); t.thumbnail((300, 300)); tiles.append(t)
    chk = Image.new('RGB', (1200, 900), (20, 20, 20))
    for i, t in enumerate(tiles): chk.paste(t, ((i % 4) * 300 + (300 - t.width) // 2, (i // 4) * 300 + (300 - t.height) // 2))
    chk.save(os.path.join(ART, sid + '-check.png'))

# ---- into the game: the shapes, then the styles, in place of the old ones
geo = ',\n '.join(json.dumps(g, separators=(',', ':')) for g in GEO)
gblock = ("// geometry\n// Every fruit style collides with these shapes, so switching styles never moves a fruit. Made by tools/fit-sprites.py\n"
          "// from all the styles' pictures together; each style's pictures are moved and sized to sit on them. Per fruit: the circles\n"
          "// its body is made of (x, y, radius, in size units from its middle), its body's bounds, and how its mass spreads (rho2).\n"
          f"export const GEO=[\n {geo}];\n// end geometry\n")
open(GEO_FILE, 'w').write(GEO_PAT.sub(lambda _: gblock, GEO_JS))
g = re.sub(r" // style:(\w+)\n.*? // end style:\1\n", '', STYLES_JS, flags=re.S)
cls = g.index("classic:{name:'Classic'"); anchor = g.index('\n', cls) + 1  # the styles go after Classic, in order
open(STYLES_FILE, 'w').write(g[:anchor] + ''.join(blocks) + g[anchor:])
print(f"\ndone: {', '.join(s[2] for s in styles)} in the game's Fruit style menu, all with the same fruit shapes.")
print(f"look at {', '.join('art/' + s[0] + '-check.png' for s in styles)}, then run npm test")
