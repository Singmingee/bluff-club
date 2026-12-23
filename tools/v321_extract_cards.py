#!/usr/bin/env python3
# BUCKSHOT ROULETTE v3.2.1 (#36859) — CARD SKIN 4 themes: extract the REAL original card artwork
# straight out of the user's downloaded deck atlas (orig_cards_atlas.png, embedded in playing_cards_52.glb).
#   · NO drawn / vector / SVG shapes — every pixel comes from the atlas illustration.
#   · the atlas stores every card MIRRORED (digits / letters reversed) → ImageOps.mirror() fix.
#   · 4 themes in the atlas: anime · cyberpunk · fantasy(vintage) · simple(=classic UI theme)
#   · each theme: 1 back card + 4 suit rows (spades, clubs, diamonds, hearts) × 13 ranks (A..K)
#   · card cells are located from the GLB front-face UV rects (same z>0.0003 rule the game uses)
#     + connected-component pixel bounds, then upscaled LANCZOS to 512×716 WebP (+ mild UnsharpMask).
import os, sys, json, struct, collections
import numpy as np, cv2
from PIL import Image, ImageOps, ImageFilter

ROOT = '/workspace/bluff-club'
ATLAS = '/workspace/downloads/orig_cards_atlas.png'
GLB = '/workspace/bluff-club-v25-assets/cards/playing_cards_52.glb'
OUT = f'{ROOT}/assets/cards/hd'
W, H = 512, 716
THEME_DIR = {'simple': 'classic', 'fantasy': 'fantasy', 'anime': 'anime', 'cyberpunk': 'cyberpunk'}
RANKS = ['ace', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'jack', 'queen', 'king']
SUITS = ['spades', 'clubs', 'diamonds', 'hearts']
SUIT_ROW = {'spades': 0, 'clubs': 1, 'diamonds': 2, 'hearts': 3}
CAP = {'ace': 'Ace', 'jack': 'Jack', 'queen': 'Queen', 'king': 'King'}
def fname(rank, suit):
    return f"{CAP.get(rank, rank)}_of_{suit[0].upper() + suit[1:]}.webp"

# base thresholds for the pixel-bound component pass (dark table background vs card face/back border)
THR = {'simple': 110, 'fantasy': 90, 'anime': 85, 'cyberpunk': 12}
# back card pixel rects measured on the atlas (1px rim included, no neighbour bleed)
BACK_BOX = {
    'anime': (228, 686, 281, 746),
    'cyberpunk': (233, 2, 276, 53),
    'fantasy': (227, 347, 271, 404),
    'simple': (748, 624, 787, 685),
}

# ---------------- GLB front-face UV rects (identical rule to js/game3d/mini3d.js _init) ----------------
def glb_front_rects():
    d = open(GLB, 'rb').read()
    off = 12; chunks = []
    while off < len(d):
        clen, ctype = struct.unpack('<I4s', d[off:off + 8]); chunks.append((ctype, clen, off + 8)); off += 8 + clen
    j = json.loads(d[chunks[0][2]:chunks[0][2] + chunks[0][1]])
    binoff = chunks[1][2]
    def acc(i):
        a = j['accessors'][i]; bv = j['bufferViews'][a['bufferView']]
        start = binoff + bv.get('byteOffset', 0) + a.get('byteOffset', 0)
        fmt = {5126: 'f', 5123: 'H', 5125: 'I', 5121: 'B'}[a['componentType']]
        sz = {5126: 4, 5123: 2, 5125: 4, 5121: 1}[a['componentType']]
        n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
        stride = bv.get('byteStride', sz * n)
        return [struct.unpack_from('<' + fmt * n, d, start + k * stride) for k in range(a['count'])]
    rects = {}
    for m in j['meshes']:
        mm = m['name'].split('_playing_cards')[0]
        mt = mm.split('_')
        theme = mt[0]; rank = mt[1]; suit = [x for x in mt[2:] if x in SUITS][0]
        pr = m['primitives'][0]
        uv = acc(pr['attributes']['TEXCOORD_0']); pos = acc(pr['attributes']['POSITION'])
        fz = [(p, u) for p, u in zip(pos, uv) if p[2] > 0.0003]   # front face only (back face is z=0)
        us = [u[0] * 1024 for _, u in fz]; vs = [u[1] * 1024 for _, u in fz]
        rects[(theme, rank, suit)] = (min(us), min(vs), max(us), max(vs))
    return rects

# ---------------- grid (col x-range per rank, row y-range per suit) from pixel components ----------------
def cc_bounds(lum, thr, min_area=120, max_w=46):
    mask = (lum > thr).astype(np.uint8)
    n, lab, stats, _ = cv2.connectedComponentsWithStats(mask, connectivity=8)
    return mask, lab, stats

def build_grid(lum, theme, uvrects):
    thr = THR[theme]
    _, lab, stats = cc_bounds(lum, thr)
    col_votes = collections.defaultdict(collections.Counter)
    row_votes = collections.defaultdict(collections.Counter)
    for (t, rank, suit), (u0, v0, u1, v1) in uvrects.items():
        if t != theme: continue
        x0, y0, x1, y1 = int(u0), int(v0), int(np.ceil(u1)), int(np.ceil(v1))
        sub = lab[max(0, y0 - 2):y1 + 2, max(0, x0 - 2):x1 + 2]
        vals, cnts = np.unique(sub[sub > 0], return_counts=True)
        if len(vals) == 0: continue
        bx, by, bw, bh, area = stats[vals[np.argmax(cnts)]]
        if bw > 46 or bh > 80:   # merged blob (neon glow touching neighbours) → vote only from clean cells
            continue
        col_votes[rank][(int(bx), int(bx + bw - 1))] += 1
        row_votes[suit][(int(by), int(by + bh - 1))] += 1
    cols = [col_votes[r].most_common(1)[0][0] for r in RANKS]
    rows = [row_votes[s].most_common(1)[0][0] for s in SUITS]
    return cols, rows

def main():
    im = Image.open(ATLAS).convert('RGB')
    lum = np.asarray(im).astype(float).mean(axis=2)
    uvrects = glb_front_rects()
    print('GLB front rects:', len(uvrects))
    sheets = {}
    for theme, dname in THEME_DIR.items():
        cols, rows = build_grid(lum, theme, uvrects)
        print(f'== {theme} -> {dname}')
        print('  cols', cols)
        print('  rows', rows)
        # sanity: every card UV centre falls inside its grid cell
        for rank, suit in [(r, s) for s in SUITS for r in RANKS]:
            u0, v0, u1, v1 = uvrects[(theme, rank, suit)]
            cx, cy = (u0 + u1) / 2, (v0 + v1) / 2
            (gx0, gx1), (gy0, gy1) = cols[RANKS.index(rank)], rows[SUIT_ROW[suit]]
            assert gx0 - 3 <= cx <= gx1 + 3 and gy0 - 3 <= cy <= gy1 + 3, f'grid mismatch {theme} {rank} {suit}: uv {cx:.1f},{cy:.1f} cell {gx0}-{gx1},{gy0}-{gy1}'
        tdir = os.path.join(OUT, dname)
        os.makedirs(tdir, exist_ok=True)
        made = 0
        for rank, suit in [(r, s) for s in SUITS for r in RANKS]:
            (gx0, gx1) = cols[RANKS.index(rank)]
            (gy0, gy1) = rows[SUIT_ROW[suit]]
            crop = im.crop((gx0, gy0, gx1 + 1, gy1 + 1))
            # v3.2.1 (#37047): the atlas stores every card VERTICALLY FLIPPED (flipY of the real card). Mirroring it
            # horizontally left the faces/pips/royals upside-down (180° rotated card: corners looked fine, Q/K heads
            # and spade pips hung inverted). ImageOps.flip() = vertical flip restores the true upright card.
            crop = ImageOps.flip(crop)
            up = crop.resize((W, H), Image.Resampling.LANCZOS)
            up = up.filter(ImageFilter.UnsharpMask(radius=3.0, percent=95, threshold=2))
            up.save(os.path.join(tdir, fname(rank, suit)), 'WEBP', quality=88, method=6)
            made += 1
        # v3.2.1 (#37047): card BACKS are no longer cut from the atlas — they are the new high-resolution CC0 back
        # designs rendered by tools/v321_build_backs.py (BdRGames vector SVG · Cethiel Dark Cosmic).
        print(f'  wrote {made} fronts  (card px {cols[0][1]-cols[0][0]+1}×{rows[0][1]-rows[0][0]+1})')
    print('DONE')

if __name__ == '__main__':
    main()
