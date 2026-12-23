#!/usr/bin/env python3
# BUCKSHOT ROULETTE v3.2 #36407/#36423 — CARD SKIN 4 themes: 512×716 HD individual textures (52 fronts + back each)
# + shop thumbnails (768×432). Upright digits/letters (no mirroring), crisp 2× supersampled vector drawing.
import os, math, random
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageChops

ROOT = '/workspace/bluff-club'
OUT = f'{ROOT}/assets/cards/hd'
SHOP = f'{ROOT}/assets/shop'
W, H = 512, 716
S = 2  # supersample

F_SERIF_B = '/usr/share/fonts/truetype/freefont/FreeSerifBold.ttf'
F_SERIF = '/usr/share/fonts/truetype/freefont/FreeSerif.ttf'
F_SANS_B = '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf'
F_MONO_B = '/usr/share/fonts/truetype/liberation/LiberationMono-Bold.ttf'

SUITS = ['Spades', 'Clubs', 'Diamonds', 'Hearts']
RANKS = ['Ace', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'Jack', 'Queen', 'King']

PIP_LAYOUT = {
    1: [[50, 50]],
    2: [[50, 6], [50, 94]],
    3: [[50, 6], [50, 50], [50, 94]],
    4: [[24, 6], [76, 6], [24, 94], [76, 94]],
    5: [[24, 6], [76, 6], [50, 50], [24, 94], [76, 94]],
    6: [[24, 6], [76, 6], [24, 50], [76, 50], [24, 94], [76, 94]],
    7: [[24, 6], [76, 6], [50, 28], [24, 50], [76, 50], [24, 94], [76, 94]],
    8: [[24, 6], [76, 6], [50, 28], [24, 50], [76, 50], [50, 72], [24, 94], [76, 94]],
    9: [[24, 6], [76, 6], [24, 36], [76, 36], [50, 50], [24, 64], [76, 64], [24, 94], [76, 94]],
    10: [[24, 6], [76, 6], [50, 22], [24, 36], [76, 36], [24, 64], [76, 64], [50, 78], [24, 94], [76, 94]],
}

def font(path, px):
    return ImageFont.truetype(path, int(px))

def heart_pts(n=64, amp=1.0):
    pts = []
    for i in range(n):
        t = 2 * math.pi * i / n
        x = 16 * math.sin(t) ** 3
        y = -(13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t))
        pts.append((x / 32.0 * amp, y / 32.0 * amp))
    return pts

HEART = heart_pts(72)

def suit_poly(suit, cx, cy, size, rot180=False):
    """Return list of polygons (in draw pixels) for the suit glyph centred at (cx,cy), height ≈ size."""
    s = size
    def tr(pts):
        out = []
        for (x, y) in pts:
            if rot180:
                x, y = -x, -y
            out.append((cx + x * s, cy + y * s))
        return out
    if suit in ('Hearts', 'Diamonds'):
        if suit == 'Hearts':
            return [tr([(x, y * 1.08) for (x, y) in HEART])]
        pts = [(0, -0.52), (0.16, -0.28), (0.34, 0), (0.16, 0.28), (0, 0.52), (-0.16, 0.28), (-0.34, 0), (-0.16, -0.28)]
        return [tr(pts)]
    if suit == 'Spades':
        # upside-down heart + stem
        inv = [(x, -y * 1.08) for (x, y) in HEART]
        # shift lobes slightly up so the stem fits
        inv = [(x * 0.92, y * 0.92 - 0.06) for (x, y) in inv]
        stem = [(-0.05, 0.20), (0.05, 0.20), (0.15, 0.50), (-0.15, 0.50)]
        return [tr(inv), tr(stem)]
    # Clubs: 3 lobes + stem
    lobes = []
    for (lx, ly, r) in [(0, -0.26, 0.25), (-0.24, 0.04, 0.24), (0.24, 0.04, 0.24), (0, 0.02, 0.17)]:
        lobes.append(tr([(lx + r * math.cos(a * math.pi / 16), ly + r * math.sin(a * math.pi / 16)) for a in range(32)]))
    lobes.append(tr([(-0.05, 0.18), (0.05, 0.18), (0.15, 0.50), (-0.15, 0.50)]))
    return lobes

def draw_suit(d, suit, cx, cy, size, color, rot180=False, outline=None, glow=None):
    polys = suit_poly(suit, cx, cy, size, rot180)
    if outline:
        for p in polys:
            d.polygon(p, fill=outline)
        for p in polys:
            # slightly inset not trivial; draw same poly smaller via shrinking about center
            sp = [(cx + (x - cx) * 0.9, cy + (y - cy) * 0.9) for (x, y) in p]
            d.polygon(sp, fill=color)
    else:
        for p in polys:
            d.polygon(p, fill=color)
    # round joints (spades stem / club lobes) with small circles for smoothness
    if suit == 'Spades':
        r = size * 0.035
        for (py, w) in [(0.21, 0.05), (0.5, 0.15)]:
            yy = (cy + (-py if rot180 else py) * size)
            d.ellipse([cx - w * size - r, yy - r * 0.0, cx + w * size + r, yy + r * 0.0], fill=color)

# ---------------- card shells per theme ----------------

def rr(d, box, r, fill=None, outline=None, width=1):
    x0, y0, x1, y1 = box
    d.rounded_rectangle([x0, y0, x1, y1], radius=r, fill=fill, outline=outline, width=width)

def vgrad(size, c0, c1, c_mid=None):
    w, h = size
    img = Image.new('RGB', (1, h))
    px = img.load()
    for y in range(h):
        t = y / max(1, h - 1)
        if c_mid:
            if t < 0.5:
                u = t / 0.5
                c = [int(c0[i] + (c_mid[i] - c0[i]) * u) for i in range(3)]
            else:
                u = (t - 0.5) / 0.5
                c = [int(c_mid[i] + (c1[i] - c_mid[i]) * u) for i in range(3)]
        else:
            c = [int(c0[i] + (c1[i] - c0[i]) * t) for i in range(3)]
        px[0, y] = tuple(c)
    return img.resize((w, h))

def radial(size, c_in, c_out, cx=0.5, cy=0.45, r=0.85):
    w, h = size
    img = Image.new('RGB', (w, h), c_out)
    px = img.load()
    for y in range(0, h, 2):
        for x in range(0, w, 2):
            dx = (x / w - cx) / r
            dy = (y / h - cy) / r
            t = min(1.0, math.sqrt(dx * dx + dy * dy))
            c = tuple(int(c_in[i] + (c_out[i] - c_in[i]) * t) for i in range(3))
            for yy in range(y, min(h, y + 2)):
                for xx in range(x, min(w, x + 2)):
                    px[xx, yy] = c
    return img

def add_noise(img, strength=10, seed=1, mono=True):
    rnd = random.Random(seed)
    w, h = img.size
    px = img.load()
    for y in range(0, h, 1):
        for x in range(0, w, 2):
            n = rnd.randint(-strength, strength)
            r, g, b = px[x, y][:3]
            v = (max(0, min(255, r + n)), max(0, min(255, g + n)), max(0, min(255, b + n)))
            px[x, y] = v
            if x + 1 < w:
                px[x + 1, y] = v

# theme palettes
THEMES = {
    'classic': dict(suit={'Spades': (26, 26, 34), 'Clubs': (26, 26, 34), 'Hearts': (194, 32, 44), 'Diamonds': (194, 32, 44)},
                    ink=(26, 26, 34), red=(194, 32, 44), rank_font=F_SERIF_B, file='classic'),
    'fantasy': dict(suit={'Spades': (58, 40, 22), 'Clubs': (58, 40, 22), 'Hearts': (123, 38, 30), 'Diamonds': (123, 38, 30)},
                    ink=(58, 40, 22), red=(123, 38, 30), rank_font=F_SERIF_B, file='fantasy'),
    'anime': dict(suit={'Spades': (96, 76, 240), 'Clubs': (18, 158, 190), 'Hearts': (255, 47, 109), 'Diamonds': (255, 122, 69)},
                  ink=(70, 56, 140), red=(255, 47, 109), rank_font=F_SANS_B, file='anime'),
    'cyberpunk': dict(suit={'Spades': (178, 107, 255), 'Clubs': (46, 230, 255), 'Hearts': (255, 45, 85), 'Diamonds': (255, 159, 46)},
                      ink=(46, 230, 255), red=(255, 45, 85), rank_font=F_MONO_B, file='cyberpunk'),
}

SMALL_PIP = 1  # placeholder

def corner_index(suit, rank, theme, color):
    """Returns RGBA image (big, S-scaled) of the corner index block: rank letter + small suit below."""
    key = f'{rank}{suit}'
    # cache per theme/rank/suit/color
    ck = ('corner', theme, key, color)
    if ck in _cache:
        return _cache[ck]
    cw, ch = int(0.24 * W * S), int(0.24 * H * S)
    im = Image.new('RGBA', (cw, ch), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    th = THEMES[theme]
    fs = int(H * S * (0.105 if len(rank) == 1 else 0.092))
    f = font(th['rank_font'], fs)
    label = {'Ace': 'A', 'Jack': 'J', 'Queen': 'Q', 'King': 'K'}.get(rank, rank)
    # centre horizontally, top aligned
    bb = d.textbbox((0, 0), label, font=f)
    tw, thh = bb[2] - bb[0], bb[3] - bb[1]
    tx = (cw - tw) / 2 - bb[0]
    ty = 2
    if theme == 'cyberpunk':
        # neon glow text
        glow = Image.new('RGBA', (cw, ch), (0, 0, 0, 0))
        gd = ImageDraw.Draw(glow)
        gd.text((tx, ty), label, font=f, fill=color + (255,))
        glow = glow.filter(ImageFilter.GaussianBlur(6))
        im = Image.alpha_composite(im, glow)
        d = ImageDraw.Draw(im)
    d.text((tx, ty), label, font=f, fill=color + (255,))
    # small suit under the rank
    ss = ch * 0.34
    draw_suit(d, suit, cw / 2, ch * 0.78, ss, color + (255,))
    _cache[ck] = im
    return im

_cache = {}

def corner_blocks(im, suit, rank, theme, color):
    th = THEMES[theme]
    c = corner_index(suit, rank, theme, color)
    cw, ch = c.size
    # top-left
    im.alpha_composite(c, (int(0.055 * W * S), int(0.045 * H * S)))
    # bottom-right (rotate 180° — upright, never mirrored)
    cr = c.rotate(180)
    im.alpha_composite(cr, (int((W - 0.055 * W) * S - cw), int((H - 0.045 * H) * S - ch)))

def field_rect():
    return (0.24 * W * S, 0.165 * H * S, 0.76 * W * S, 0.835 * H * S)

def draw_pips(d, suit, rank, theme, color):
    n = 1 if rank == 'Ace' else {'Jack': 11, 'Queen': 12, 'King': 13}.get(rank, int(rank) if rank.isdigit() else 1)
    if n > 10:
        return False
    layout = PIP_LAYOUT[n]
    fx0, fy0, fx1, fy1 = field_rect()
    fw, fh = fx1 - fx0, fy1 - fy0
    if n == 1:
        size = fh * 0.62
    elif n <= 3:
        size = fh * 0.34
    elif n <= 6:
        size = fh * 0.29
    else:
        size = fh * 0.192
    for (px_, py_) in layout:
        cx = fx0 + fw * px_ / 100.0
        cy = fy0 + fh * py_ / 100.0
        rot = (py_ > 50)
        draw_suit(d, suit, cx, cy, size, color + (255,), rot180=rot)
    return True

# ---------------- court card art ----------------

def draw_court(im, d, suit, rank, theme):
    th = THEMES[theme]
    col = th['suit'][suit]
    ink = th['ink']
    fx0, fy0, fx1, fy1 = field_rect()
    cx, cy = (fx0 + fx1) / 2, (fy0 + fy1) / 2
    fw, fh = fx1 - fx0, fy1 - fy0
    letter = {'Jack': 'J', 'Queen': 'Q', 'King': 'K'}[rank]
    isK, isQ, isJ = rank == 'King', rank == 'Queen', rank == 'Jack'

    if theme == 'classic':
        # ornate royal panel
        rr(d, (fx0, fy0, fx1, fy1), 18 * S, fill=(250, 244, 226, 255), outline=(88, 74, 60, 255), width=3 * S)
        rr(d, (fx0 + 12 * S, fy0 + 12 * S, fx1 - 12 * S, fy1 - 12 * S), 12 * S, outline=(178, 148, 86, 255), width=2 * S)
        # background rays
        for i in range(12):
            a = i * math.pi / 6
            x1 = cx + math.cos(a) * fw * 0.48
            y1 = cy + math.sin(a) * fh * 0.42
            d.line([cx, cy, x1, y1], fill=(236, 222, 190, 150), width=2 * S)
        # robe / shoulders
        d.polygon([(cx - fw * 0.36, fy1 - 26 * S), (cx - fw * 0.20, cy + fh * 0.10), (cx + fw * 0.20, cy + fh * 0.10), (cx + fw * 0.36, fy1 - 26 * S)],
                  fill=(46, 82, 140, 255), outline=(24, 40, 74, 255))
        # robe centre stripe (red)
        d.polygon([(cx - fw * 0.07, cy + fh * 0.12), (cx + fw * 0.07, cy + fh * 0.12), (cx + fw * 0.11, fy1 - 30 * S), (cx - fw * 0.11, fy1 - 30 * S)], fill=(176, 44, 52, 255))
        # gold trim
        for sx in (-1, 1):
            d.line([(cx + sx * fw * 0.075, cy + fh * 0.13), (cx + sx * fw * 0.115, fy1 - 32 * S)], fill=(224, 190, 110, 255), width=3 * S)
        # head + hair
        hy = cy - fh * 0.05
        d.ellipse([cx - fw * 0.12, hy - fh * 0.13, cx + fw * 0.12, hy + fh * 0.11], fill=(246, 222, 198, 255), outline=(60, 44, 30, 255), width=2 * S)
        if isQ:
            # long hair
            d.pieslice([cx - fw * 0.18, hy - fh * 0.18, cx + fw * 0.18, hy + fh * 0.30], 160, 380, fill=(150, 92, 46, 255))
            d.ellipse([cx - fw * 0.11, hy - fh * 0.12, cx + fw * 0.11, hy + fh * 0.10], fill=(246, 222, 198, 255))
        elif isK:
            # beard
            d.polygon([(cx - fw * 0.11, hy + fh * 0.05), (cx + fw * 0.11, hy + fh * 0.05), (cx + fw * 0.06, hy + fh * 0.17), (cx, hy + fh * 0.20), (cx - fw * 0.06, hy + fh * 0.17)], fill=(120, 118, 124, 255))
        else:
            # jack: side-swept hair + cap
            d.chord([cx - fw * 0.13, hy - fh * 0.15, cx + fw * 0.13, hy + fh * 0.02], 180, 360, fill=(150, 92, 46, 255))
        # eyes
        for sx in (-1, 1):
            d.ellipse([cx + sx * fw * 0.05 - 3 * S, hy - 2 * S, cx + sx * fw * 0.05 + 3 * S, hy + 4 * S], fill=(30, 26, 24, 255))
        # crown
        crown_y = hy - fh * 0.14
        ch = fh * (0.11 if isK else 0.085 if isQ else 0.06)
        if isJ:
            # helmet plume
            d.pieslice([cx - fw * 0.12, crown_y - ch, cx + fw * 0.12, crown_y + ch], 195, 345, fill=(176, 44, 52, 255))
            d.ellipse([cx - 7 * S, crown_y - ch * 0.98, cx + 7 * S, crown_y - ch * 0.62], fill=(240, 210, 130, 255))
        else:
            base_y = crown_y + 4 * S
            pts = [(cx - fw * 0.15, base_y), (cx - fw * 0.17, crown_y - ch * 0.2), (cx - fw * 0.11, crown_y + ch * 0.45), (cx - fw * 0.055, crown_y - ch * 0.75),
                   (cx, crown_y + ch * 0.3), (cx + fw * 0.055, crown_y - ch * 0.75), (cx + fw * 0.11, crown_y + ch * 0.45), (cx + fw * 0.17, crown_y - ch * 0.2), (cx + fw * 0.15, base_y)]
            d.polygon(pts, fill=(232, 196, 96, 255), outline=(110, 80, 24, 255))
            d.rectangle([cx - fw * 0.16, base_y, cx + fw * 0.16, base_y + 10 * S], fill=(214, 170, 70, 255), outline=(110, 80, 24, 255))
            for gx in (-0.10, 0, 0.10):
                d.ellipse([cx + gx * fw - 5 * S, base_y + 1 * S, cx + gx * fw + 5 * S, base_y + 11 * S], fill=(176, 44, 52, 255))
        # suit emblem at bottom
        draw_suit(d, suit, cx, fy1 - fh * 0.12, fh * 0.17, col + (255,))
        # big letter watermark top corners inside panel
        fl = font(th['rank_font'], int(fh * 0.16))
        d.text((fx0 + 15 * S, fy0 + 8 * S), letter, font=fl, fill=(176, 148, 92, 210))
        return

    if theme == 'fantasy':
        # gothic arch parchment panel
        rr(d, (fx0, fy0, fx1, fy1), 10 * S, fill=(226, 204, 160, 255), outline=(70, 48, 24, 255), width=4 * S)
        rr(d, (fx0 + 10 * S, fy0 + 10 * S, fx1 - 10 * S, fy1 - 10 * S), 6 * S, outline=(122, 86, 42, 255), width=2 * S)
        # pointed arch
        arch = [(fx0 + 16 * S, fy1 - 16 * S)] + [(fx0 + 16 * S, fy0 + fh * 0.36)]
        for i in range(24):
            t = i / 23.0
            ax = (fx0 + 16 * S) + (fw * 0.5 - 16 * S) * t
            ay = (fy0 + fh * 0.36) - math.sin(t * math.pi / 2) * fh * 0.18
            arch.append((ax, ay))
        for i in range(24):
            t = (23 - i) / 23.0
            ax = (fx1 - 16 * S) - (fw * 0.5 - 16 * S) * t
            ay = (fy0 + fh * 0.36) - math.sin(t * math.pi / 2) * fh * 0.18
            arch.append((ax, ay))
        arch += [(fx1 - 16 * S, fy0 + fh * 0.36), (fx1 - 16 * S, fy1 - 16 * S)]
        d.polygon(arch, fill=(196, 166, 118, 255), outline=(70, 48, 24, 255))
        # inner arch
        arch2 = [(x + (cx - x) * 0.06, y + (cy - y) * 0.04) for (x, y) in arch]
        d.polygon(arch2, fill=(238, 220, 180, 255), outline=(122, 86, 42, 255))
        # shoulders/robes sepia
        d.polygon([(cx - fw * 0.32, fy1 - 40 * S), (cx - fw * 0.17, cy + fh * 0.10), (cx + fw * 0.17, cy + fh * 0.10), (cx + fw * 0.32, fy1 - 40 * S)], fill=(112, 70, 38, 255))
        d.polygon([(cx - fw * 0.09, cy + fh * 0.10), (cx + fw * 0.09, cy + fh * 0.10), (cx + fw * 0.12, fy1 - 40 * S), (cx - fw * 0.12, fy1 - 40 * S)], fill=(150, 42, 34, 255))
        hy = cy - fh * 0.04
        d.ellipse([cx - fw * 0.11, hy - fh * 0.12, cx + fw * 0.11, hy + fh * 0.10], fill=(226, 200, 168, 255), outline=(70, 48, 24, 255), width=2 * S)
        if isQ:
            d.pieslice([cx - fw * 0.17, hy - fh * 0.17, cx + fw * 0.17, hy + fh * 0.28], 155, 385, fill=(84, 54, 30, 255))
            d.ellipse([cx - fw * 0.105, hy - fh * 0.115, cx + fw * 0.105, hy + fh * 0.095], fill=(226, 200, 168, 255))
        elif isK:
            d.polygon([(cx - fw * 0.10, hy + fh * 0.04), (cx + fw * 0.10, hy + fh * 0.04), (cx + fw * 0.06, hy + fh * 0.16), (cx, hy + fh * 0.20), (cx - fw * 0.06, hy + fh * 0.16)], fill=(82, 62, 44, 255))
        else:
            d.chord([cx - fw * 0.12, hy - fh * 0.14, cx + fw * 0.12, hy + fh * 0.01], 180, 360, fill=(84, 54, 30, 255))
        for sx in (-1, 1):
            d.ellipse([cx + sx * fw * 0.045 - 3 * S, hy - 1 * S, cx + sx * fw * 0.045 + 3 * S, hy + 5 * S], fill=(48, 30, 16, 255))
        crown_y = hy - fh * 0.135
        ch = fh * (0.105 if isK else 0.08 if isQ else 0.06)
        if isJ:
            d.pieslice([cx - fw * 0.11, crown_y - ch, cx + fw * 0.11, crown_y + ch], 200, 340, fill=(112, 70, 38, 255))
            d.ellipse([cx - 6 * S, crown_y - ch * 0.92, cx + 6 * S, crown_y - ch * 0.60], fill=(198, 160, 84, 255))
        else:
            base_y = crown_y + 3 * S
            pts = [(cx - fw * 0.14, base_y), (cx - fw * 0.16, crown_y - ch * 0.15), (cx - fw * 0.10, crown_y + ch * 0.45), (cx - fw * 0.05, crown_y - ch * 0.7),
                   (cx, crown_y + ch * 0.3), (cx + fw * 0.05, crown_y - ch * 0.7), (cx + fw * 0.10, crown_y + ch * 0.45), (cx + fw * 0.16, crown_y - ch * 0.15), (cx + fw * 0.14, base_y)]
            d.polygon(pts, fill=(196, 152, 70, 255), outline=(78, 54, 22, 255))
            d.rectangle([cx - fw * 0.145, base_y, cx + fw * 0.145, base_y + 9 * S], fill=(166, 120, 52, 255), outline=(78, 54, 22, 255))
        draw_suit(d, suit, cx, fy1 - fh * 0.13, fh * 0.17, col + (255,))
        fl = font(th['rank_font'], int(fh * 0.15))
        d.text((fx0 + 16 * S, fy0 + 10 * S), letter, font=fl, fill=(122, 86, 42, 230))
        return

    if theme == 'anime':
        # soft lavender royal panel with anime-style bust silhouette
        rr(d, (fx0, fy0, fx1, fy1), 26 * S, fill=(246, 238, 255, 255), outline=(176, 150, 255, 255), width=3 * S)
        rr(d, (fx0 + 12 * S, fy0 + 12 * S, fx1 - 12 * S, fy1 - 12 * S), 18 * S, outline=(255, 255, 255, 255), width=2 * S)
        # sparkle dots
        rnd = random.Random(hash((suit, rank)) & 0xffff)
        for _ in range(14):
            sx = rnd.uniform(fx0 + 24 * S, fx1 - 24 * S); sy = rnd.uniform(fy0 + 24 * S, fy1 - 24 * S)
            r = rnd.uniform(2, 5) * S
            d.ellipse([sx - r, sy - r, sx + r, sy + r], fill=(196, 178, 255, 150))
        # shoulders / outfit
        body_c = (120, 104, 232, 255) if not isQ else (255, 150, 196, 255)
        dark_c = (74, 58, 160, 255)
        d.polygon([(cx - fw * 0.36, fy1 - 26 * S), (cx - fw * 0.22, cy + fh * 0.14), (cx + fw * 0.22, cy + fh * 0.14), (cx + fw * 0.36, fy1 - 26 * S)], fill=body_c)
        d.polygon([(cx - fw * 0.08, cy + fh * 0.14), (cx + fw * 0.08, cy + fh * 0.14), (cx, cy + fh * 0.24)], fill=(255, 255, 255, 255))
        # collar ribbon
        d.polygon([(cx, cy + fh * 0.18), (cx - fw * 0.10, cy + fh * 0.12), (cx - fw * 0.06, cy + fh * 0.24)], fill=dark_c)
        d.polygon([(cx, cy + fh * 0.18), (cx + fw * 0.10, cy + fh * 0.12), (cx + fw * 0.06, cy + fh * 0.24)], fill=dark_c)
        d.ellipse([cx - 9 * S, cy + fh * 0.155, cx + 9 * S, cy + fh * 0.155 + 18 * S], fill=col + (255,))
        # head (anime proportion: big)
        hy = cy - fh * 0.06
        hw = fw * 0.16
        hh = fh * 0.135
        # back hair
        if isQ:
            d.ellipse([cx - hw * 1.35, hy - hh * 1.15, cx + hw * 1.35, hy + hh * 2.5], fill=(64, 44, 128, 255))
            d.ellipse([cx - hw * 1.7, hy + hh * 1.2, cx - hw * 0.7, hy + hh * 4.2], fill=(64, 44, 128, 255))
            d.ellipse([cx + hw * 0.7, hy + hh * 1.2, cx + hw * 1.7, hy + hh * 4.2], fill=(64, 44, 128, 255))
        elif isJ:
            d.ellipse([cx - hw * 1.26, hy - hh * 1.2, cx + hw * 1.26, hy + hh * 1.9], fill=(54, 96, 180, 255))
        else:
            d.ellipse([cx - hw * 1.26, hy - hh * 1.3, cx + hw * 1.26, hy + hh * 2.2], fill=(56, 34, 80, 255))
        # face
        d.ellipse([cx - hw, hy - hh, cx + hw, hy + hh], fill=(255, 240, 233, 255), outline=(120, 86, 150, 255), width=2 * S)
        # bangs
        d.chord([cx - hw * 1.05, hy - hh * 1.12, cx + hw * 1.05, hy + hh * 0.55], 182, 358, fill=(96, 70, 168, 255) if not isJ else (54, 96, 180, 255))
        # big anime eyes
        for sx in (-1, 1):
            ex = cx + sx * hw * 0.46
            ey = hy + hh * 0.12
            d.ellipse([ex - hw * 0.26, ey - hh * 0.24, ex + hw * 0.26, ey + hh * 0.24], fill=(255, 255, 255, 255), outline=(70, 52, 120, 255), width=2 * S)
            d.ellipse([ex - hw * 0.16, ey - hh * 0.14, ex + hw * 0.16, ey + hh * 0.20], fill=col + (255,))
            d.ellipse([ex - hw * 0.07, ey - hh * 0.10, ex + hw * 0.04, ey + hh * 0.0], fill=(255, 255, 255, 255))
        # blush
        for sx in (-1, 1):
            d.ellipse([cx + sx * hw * 0.72 - hw * 0.16, hy + hh * 0.42, cx + sx * hw * 0.72 + hw * 0.16, hy + hh * 0.62], fill=(255, 190, 205, 160))
        # crown (kawaii)
        cy0 = hy - hh * 1.08
        chh = fh * (0.085 if isK else 0.068 if isQ else 0.05)
        if isJ:
            # small tiara
            d.polygon([(cx - fw * 0.09, cy0 + 6 * S), (cx, cy0 - chh * 0.5), (cx + fw * 0.09, cy0 + 6 * S)], fill=(255, 214, 120, 255), outline=(180, 120, 40, 255))
        else:
            pts = [(cx - fw * 0.13, cy0 + 8 * S), (cx - fw * 0.14, cy0 - chh * 0.3), (cx - fw * 0.08, cy0 + chh * 0.35), (cx - fw * 0.04, cy0 - chh * 0.8), (cx, cy0 + chh * 0.2),
                   (cx + fw * 0.04, cy0 - chh * 0.8), (cx + fw * 0.08, cy0 + chh * 0.35), (cx + fw * 0.14, cy0 - chh * 0.3), (cx + fw * 0.13, cy0 + 8 * S)]
            d.polygon(pts, fill=(255, 214, 120, 255), outline=(180, 120, 40, 255))
            d.ellipse([cx - 8 * S, cy0 - chh * 0.15, cx + 8 * S, cy0 + 16 * S], fill=col + (255,))
        # suit emblem + sakura petals
        draw_suit(d, suit, cx, fy1 - fh * 0.115, fh * 0.16, col + (255,))
        for (a, rr_) in [((fx1 - 32 * S, fy0 + 36 * S), 13), ((fx0 + 32 * S, fy1 - 36 * S), 11)]:
            for k in range(5):
                ang = k * 2 * math.pi / 5 - math.pi / 2
                px_, py_ = a[0] + math.cos(ang) * rr_ * S * 0.62, a[1] + math.sin(ang) * rr_ * S * 0.62
                d.ellipse([px_ - rr_ * S * 0.55, py_ - rr_ * S * 0.4, px_ + rr_ * S * 0.55, py_ + rr_ * S * 0.4], fill=(255, 170, 210, 210))
        fl = font(th['rank_font'], int(fh * 0.15))
        d.text((fx0 + 18 * S, fy0 + 10 * S), letter, font=fl, fill=col + (220,))
        return

    # cyberpunk: neon geometric figure on black
    rr(d, (fx0, fy0, fx1, fy1), 4 * S, fill=(3, 6, 12, 255), outline=col + (255,), width=3 * S)
    # inner cut-corner frame
    inset = 14 * S
    cut = 26 * S
    pts = [(fx0 + inset + cut, fy0 + inset), (fx1 - inset - cut, fy0 + inset), (fx1 - inset, fy0 + inset + cut), (fx1 - inset, fy1 - inset - cut),
           (fx1 - inset - cut, fy1 - inset), (fx0 + inset + cut, fy1 - inset), (fx0 + inset, fy1 - inset - cut), (fx0 + inset, fy0 + inset + cut), (fx0 + inset + cut, fy0 + inset)]
    d.line(pts, fill=(46, 230, 255, 200), width=2 * S)
    # neon shoulders / angular torso
    d.polygon([(cx - fw * 0.34, fy1 - 34 * S), (cx - fw * 0.24, cy + fh * 0.12), (cx - fw * 0.08, cy + fh * 0.06), (cx - fw * 0.04, cy + fh * 0.20),
               (cx + fw * 0.04, cy + fh * 0.20), (cx + fw * 0.08, cy + fh * 0.06), (cx + fw * 0.24, cy + fh * 0.12), (cx + fw * 0.34, fy1 - 34 * S)],
              fill=(10, 14, 24, 255), outline=col + (255,))
    d.line([(cx - fw * 0.20, cy + fh * 0.18), (cx - fw * 0.28, fy1 - 44 * S)], fill=col + (200,), width=2 * S)
    d.line([(cx + fw * 0.20, cy + fh * 0.18), (cx + fw * 0.28, fy1 - 44 * S)], fill=col + (200,), width=2 * S)
    d.line([(cx, cy + fh * 0.20), (cx, fy1 - 44 * S)], fill=(46, 230, 255, 220), width=2 * S)
    # head: angular visor helmet
    hy = cy - fh * 0.045
    hw, hh = fw * 0.16, fh * 0.14
    head = [(cx - hw, hy - hh * 0.2), (cx - hw * 0.72, hy - hh), (cx + hw * 0.72, hy - hh), (cx + hw, hy - hh * 0.2), (cx + hw * 0.78, hy + hh * 0.75), (cx, hy + hh * 1.05), (cx - hw * 0.78, hy + hh * 0.75)]
    d.polygon(head, fill=(7, 11, 20, 255), outline=col + (255,))
    # visor
    d.polygon([(cx - hw * 0.82, hy - hh * 0.15), (cx + hw * 0.82, hy - hh * 0.15), (cx + hw * 0.62, hy + hh * 0.28), (cx - hw * 0.62, hy + hh * 0.28)], fill=(46, 230, 255, 190))
    d.line([(cx - hw * 0.5, hy + hh * 0.06), (cx + hw * 0.5, hy + hh * 0.06)], fill=(255, 255, 255, 230), width=2 * S)
    # neon crown brackets
    if isJ:
        d.line([(cx - fw * 0.11, hy - hh * 1.0), (cx, hy - hh * 1.55), (cx + fw * 0.11, hy - hh * 1.0)], fill=col + (255,), width=3 * S)
    else:
        cy0 = hy - hh * 0.95
        big = 1.0 if isK else 0.8
        pts = [(cx - fw * 0.14 * big, cy0), (cx - fw * 0.16 * big, cy0 - fh * 0.06 * big), (cx - fw * 0.09 * big, cy0 - fh * 0.02 * big), (cx - fw * 0.045 * big, cy0 - fh * 0.11 * big),
               (cx, cy0 - fh * 0.03 * big), (cx + fw * 0.045 * big, cy0 - fh * 0.11 * big), (cx + fw * 0.09 * big, cy0 - fh * 0.02 * big), (cx + fw * 0.16 * big, cy0 - fh * 0.06 * big), (cx + fw * 0.14 * big, cy0)]
        d.line(pts + [pts[0]], fill=col + (255,), width=3 * S)
    # circuit traces
    d.line([(fx0 + 26 * S, fy0 + fh * 0.26), (cx - fw * 0.26, fy0 + fh * 0.26)], fill=col + (180,), width=2 * S)
    d.ellipse([cx - fw * 0.26 - 5 * S, fy0 + fh * 0.26 - 5 * S, cx - fw * 0.26 + 5 * S, fy0 + fh * 0.26 + 5 * S], fill=(46, 230, 255, 255))
    d.line([(fx1 - 26 * S, fy1 - fh * 0.26), (cx + fw * 0.26, fy1 - fh * 0.26)], fill=col + (180,), width=2 * S)
    d.ellipse([cx + fw * 0.26 - 5 * S, fy1 - fh * 0.26 - 5 * S, cx + fw * 0.26 + 5 * S, fy1 - fh * 0.26 + 5 * S], fill=(255, 255, 255, 220))
    draw_suit(d, suit, cx, fy1 - fh * 0.12, fh * 0.16, col + (255,))
    fl = font(th['rank_font'], int(fh * 0.16))
    d.text((fx0 + 20 * S, fy0 + 12 * S), letter, font=fl, fill=col + (255,))
    return

# ---------------- theme faces ----------------

def draw_back(theme):
    im = Image.new('RGBA', (W * S, H * S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    w, h = W * S, H * S
    if theme == 'classic':
        # navy/blue classic lattice + gold frame + spade medallion (original back)
        bg = vgrad((w, h), (18, 30, 72), (14, 24, 58), (22, 38, 88))
        im.paste(bg, (0, 0))
        d = ImageDraw.Draw(im)
        rr(d, (0, 0, w, h), 34 * S, outline=(226, 198, 126, 255), width=6 * S)
        rr(d, (14 * S, 14 * S, w - 14 * S, h - 14 * S), 22 * S, outline=(206, 176, 104, 230), width=2 * S)
        # diamond lattice
        step = 34 * S
        for i in range(-h, w + h, step):
            d.line([(i, 26 * S), (i + h, h - 26 * S)], fill=(70, 104, 178, 170), width=1 * S)
            d.line([(i + h, 26 * S), (i, h - 26 * S)], fill=(70, 104, 178, 170), width=1 * S)
        # centre medallion
        cx, cy = w / 2, h / 2
        d.ellipse([cx - 104 * S, cy - 104 * S, cx + 104 * S, cy + 104 * S], fill=(16, 28, 66, 255), outline=(226, 198, 126, 255), width=6 * S)
        d.ellipse([cx - 84 * S, cy - 84 * S, cx + 84 * S, cy + 84 * S], outline=(170, 190, 236, 190), width=3 * S)
        draw_suit(d, 'Spades', cx, cy + 4 * S, 130 * S, (232, 206, 134, 255))
        for (px_, py_) in [(40, 40), (w - 40, 40), (40, h - 40), (w - 40, h - 40)]:
            d.ellipse([px_ - 10 * S, py_ - 10 * S, px_ + 10 * S, py_ + 10 * S], outline=(226, 198, 126, 220), width=2 * S)
        return im
    if theme == 'fantasy':
        # dark antique gold compass back (original)
        bg = radial((w, h), (58, 44, 28), (22, 16, 10), cx=0.5, cy=0.5, r=0.8)
        im.paste(bg, (0, 0))
        d = ImageDraw.Draw(im)
        rr(d, (0, 0, w, h), 30 * S, outline=(160, 126, 62, 255), width=6 * S)
        rr(d, (16 * S, 16 * S, w - 16 * S, h - 16 * S), 20 * S, outline=(112, 86, 40, 255), width=3 * S)
        cx, cy = w / 2, h / 2
        for rad, wd in [(180, 3), (140, 2), (96, 2), (52, 3)]:
            d.ellipse([cx - rad * S, cy - rad * S, cx + rad * S, cy + rad * S], outline=(172, 134, 64, 230), width=wd * S)
        # compass rose 8-point star
        for k in range(8):
            ang = k * math.pi / 4 - math.pi / 2
            L = (186 if k % 2 == 0 else 118) * S
            wd = (30 if k % 2 == 0 else 20) * S
            tip = (cx + math.cos(ang) * L, cy + math.sin(ang) * L)
            l = (cx + math.cos(ang + 1.45) * wd, cy + math.sin(ang + 1.45) * wd)
            r = (cx + math.cos(ang - 1.45) * wd, cy + math.sin(ang - 1.45) * wd)
            d.polygon([(cx, cy), l, tip], fill=(196, 152, 74, 255))
            d.polygon([(cx, cy), r, tip], fill=(120, 88, 40, 255))
            d.line([(cx, cy), tip], fill=(236, 202, 126, 255), width=2 * S)
        d.ellipse([cx - 24 * S, cy - 24 * S, cx + 24 * S, cy + 24 * S], fill=(42, 30, 16, 255), outline=(214, 174, 96, 255), width=4 * S)
        d.ellipse([cx - 9 * S, cy - 9 * S, cx + 9 * S, cy + 9 * S], fill=(214, 174, 96, 255))
        # corner flourishes
        for (px_, py_) in [(38, 38), (w - 38, 38), (38, h - 38), (w - 38, h - 38)]:
            d.ellipse([px_ - 14 * S, py_ - 14 * S, px_ + 14 * S, py_ + 14 * S], outline=(160, 126, 66, 220), width=2 * S)
            d.ellipse([px_ - 5 * S, py_ - 5 * S, px_ + 5 * S, py_ + 5 * S], fill=(160, 126, 66, 220))
        # top/bottom small diamonds
        for yy in (64 * S, h - 64 * S):
            d.polygon([(cx, yy - 14 * S), (cx + 12 * S, yy), (cx, yy + 14 * S), (cx - 12 * S, yy)], outline=(172, 134, 64, 220))
        return im
    if theme == 'anime':
        # purple sakura emblem back (original)
        bg = vgrad((w, h), (64, 38, 122), (40, 22, 84), (86, 52, 156))
        im.paste(bg, (0, 0))
        d = ImageDraw.Draw(im)
        rr(d, (0, 0, w, h), 34 * S, outline=(238, 214, 255, 255), width=6 * S)
        rr(d, (15 * S, 15 * S, w - 15 * S, h - 15 * S), 22 * S, outline=(206, 176, 255, 200), width=2 * S)
        rnd = random.Random(42)
        # scattered petals
        for _ in range(38):
            px_ = rnd.uniform(30 * S, w - 30 * S); py_ = rnd.uniform(30 * S, h - 30 * S)
            rr_ = rnd.uniform(9, 16) * S; ang = rnd.uniform(0, math.pi)
            petal = Image.new('RGBA', (int(rr_ * 2), int(rr_ * 1.2)), (0, 0, 0, 0))
            pd = ImageDraw.Draw(petal)
            pd.ellipse([0, 0, rr_ * 2, rr_ * 1.2], fill=(255, 180, 224, 120))
            petal = petal.rotate(math.degrees(ang), expand=True)
            im.alpha_composite(petal, (int(px_), int(py_)))
        d = ImageDraw.Draw(im)
        cx, cy = w / 2, h / 2
        # big sakura blossom emblem
        d.ellipse([cx - 150 * S, cy - 150 * S, cx + 150 * S, cy + 150 * S], fill=(48, 26, 96, 235), outline=(236, 208, 255, 255), width=5 * S)
        for k in range(5):
            ang = k * 2 * math.pi / 5 - math.pi / 2
            px_, py_ = cx + math.cos(ang) * 64 * S, cy + math.sin(ang) * 64 * S
            petal = Image.new('RGBA', (150 * S, 110 * S), (0, 0, 0, 0))
            pd = ImageDraw.Draw(petal)
            pd.ellipse([6 * S, 8 * S, 144 * S, 102 * S], fill=(255, 176, 222, 255), outline=(255, 236, 250, 255), width=2 * S)
            pd.ellipse([92 * S, 26 * S, 126 * S, 46 * S], fill=(255, 224, 244, 255))
            petal = petal.rotate(-math.degrees(ang) + 90, expand=True)
            im.alpha_composite(petal, (int(px_ - petal.width / 2), int(py_ - petal.height / 2)))
        d = ImageDraw.Draw(im)
        d.ellipse([cx - 22 * S, cy - 22 * S, cx + 22 * S, cy + 22 * S], fill=(255, 236, 160, 255), outline=(214, 150, 40, 255), width=3 * S)
        for k in range(5):
            a = k * 2 * math.pi / 5
            d.line([cx, cy, cx + math.cos(a) * 16 * S, cy + math.sin(a) * 16 * S], fill=(214, 150, 40, 255), width=2 * S)
        return im
    # cyberpunk: neon purple/cyan diamond circuit back (original)
    bg = vgrad((w, h), (8, 12, 24), (6, 8, 16), (12, 14, 30))
    im.paste(bg, (0, 0))
    d = ImageDraw.Draw(im)
    rr(d, (0, 0, w, h), 30 * S, outline=(178, 107, 255, 255), width=4 * S)
    rr(d, (14 * S, 14 * S, w - 14 * S, h - 14 * S), 20 * S, outline=(46, 230, 255, 180), width=2 * S)
    cx, cy = w / 2, h / 2
    # concentric rotated squares (diamonds): purple outside, cyan inside
    for i, (rad, col, wd) in enumerate([(190, (178, 107, 255), 5), (152, (46, 230, 255), 4), (112, (178, 107, 255), 3), (72, (46, 230, 255), 3)]):
        pts = [(cx, cy - rad * S), (cx + rad * S * 0.72, cy), (cx, cy + rad * S), (cx - rad * S * 0.72, cy), (cx, cy - rad * S)]
        d.line(pts, fill=col + (230,), width=wd * S)
    # circuit traces & nodes
    for (x0, y0, x1, y1, col) in [(cx - 200 * S, cy - 120 * S, cx - 110 * S, cy - 120 * S, (46, 230, 255)),
                                   (cx + 200 * S, cy + 120 * S, cx + 110 * S, cy + 120 * S, (178, 107, 255)),
                                   (cx - 200 * S, cy + 150 * S, cx - 120 * S, cy + 150 * S, (178, 107, 255)),
                                   (cx + 200 * S, cy - 140 * S, cx + 120 * S, cy - 140 * S, (46, 230, 255))]:
        d.line([(x0, y0), (x1, y1)], fill=col + (210,), width=2 * S)
        d.ellipse([x1 - 6 * S, y1 - 6 * S, x1 + 6 * S, y1 + 6 * S], fill=(255, 255, 255, 230))
    # centre hex
    for rad, col in [(40, (46, 230, 255)), (24, (178, 107, 255))]:
        pts = [(cx + math.cos(k * math.pi / 3) * rad * S, cy + math.sin(k * math.pi / 3) * rad * S) for k in range(6)]
        d.line(pts + [pts[0]], fill=col + (255,), width=3 * S)
    d.ellipse([cx - 8 * S, cy - 8 * S, cx + 8 * S, cy + 8 * S], fill=(236, 250, 255, 255))
    return im

def draw_face(theme, suit, rank):
    th = THEMES[theme]
    w, h = W * S, H * S
    if theme == 'classic':
        im = radial((w, h), (255, 253, 247), (242, 236, 222), cx=0.5, cy=0.45, r=0.95).convert('RGBA')
        d = ImageDraw.Draw(im)
        rr(d, (5 * S, 5 * S, w - 5 * S, h - 5 * S), 30 * S, outline=(206, 198, 180, 255), width=3 * S)
        rr(d, (16 * S, 16 * S, w - 16 * S, h - 16 * S), 22 * S, outline=(232, 226, 212, 255), width=1 * S)
    elif theme == 'fantasy':
        im = radial((w, h), (232, 212, 172), (150, 116, 74), cx=0.5, cy=0.45, r=0.78).convert('RGBA')
        # parchment specks
        rnd = random.Random(7)
        d = ImageDraw.Draw(im)
        for _ in range(1700):
            x = rnd.randrange(0, w); y = rnd.randrange(0, h)
            c = (90, 62, 34, rnd.randrange(10, 46)) if rnd.random() < 0.6 else (255, 240, 210, rnd.randrange(10, 40))
            r = rnd.choice([1, 1, 1, 2]) * S
            d.ellipse([x - r, y - r, x + r, y + r], fill=c)
        # burnt edge vignette
        vig = Image.new('L', (w, h), 0)
        vd = ImageDraw.Draw(vig)
        vd.rectangle([26 * S, 26 * S, w - 26 * S, h - 26 * S], fill=255)
        vig = vig.filter(ImageFilter.GaussianBlur(26 * S))
        dark = Image.new('RGBA', (w, h), (60, 36, 16, 255))
        im = Image.composite(im, dark, vig)
        d = ImageDraw.Draw(im)
        rr(d, (14 * S, 14 * S, w - 14 * S, h - 14 * S), 16 * S, outline=(74, 50, 24, 255), width=5 * S)
        rr(d, (26 * S, 26 * S, w - 26 * S, h - 26 * S), 8 * S, outline=(112, 82, 42, 220), width=2 * S)
        # corner gothic ornaments
        for (px_, py_, sx, sy) in [(34 * S, 34 * S, 1, 1), (w - 34 * S, 34 * S, -1, 1), (34 * S, h - 34 * S, 1, -1), (w - 34 * S, h - 34 * S, -1, -1)]:
            ax0, ax1 = sorted([px_, px_ + sx * 54 * S]); ay0, ay1 = sorted([py_, py_ + sy * 54 * S])
            d.ellipse([ax0, ay0, ax1, ay1], outline=(96, 68, 34, 220), width=2 * S)
            d.polygon([(px_ + sx * 10 * S, py_), (px_ + sx * 22 * S, py_ + sy * 12 * S), (px_ + sx * 10 * S, py_ + sy * 24 * S), (px_, py_ + sy * 12 * S)], fill=(96, 68, 34, 200))
    elif theme == 'anime':
        im = vgrad((w, h), (255, 252, 255), (232, 222, 255), (246, 240, 255)).convert('RGBA')
        d = ImageDraw.Draw(im)
        # diagonal pastel sheen
        sheen = Image.new('RGBA', (w, h), (0, 0, 0, 0))
        sd = ImageDraw.Draw(sheen)
        sd.polygon([(0, h * 0.62), (w, h * 0.44), (w, h * 0.62), (0, h * 0.8)], fill=(214, 196, 255, 70))
        im.alpha_composite(sheen)
        d = ImageDraw.Draw(im)
        rr(d, (5 * S, 5 * S, w - 5 * S, h - 5 * S), 34 * S, outline=(188, 164, 255, 255), width=4 * S)
        rr(d, (16 * S, 16 * S, w - 16 * S, h - 16 * S), 24 * S, outline=(255, 255, 255, 230), width=2 * S)
        # sakura corner petals
        for (px_, py_) in [(44 * S, 44 * S), (w - 44 * S, 44 * S), (44 * S, h - 44 * S), (w - 44 * S, h - 44 * S)]:
            for k in range(5):
                ang = k * 2 * math.pi / 5
                d.ellipse([px_ + math.cos(ang) * 11 * S - 9 * S, py_ + math.sin(ang) * 11 * S - 7 * S, px_ + math.cos(ang) * 11 * S + 9 * S, py_ + math.sin(ang) * 11 * S + 7 * S], fill=(255, 178, 218, 170))
            d.ellipse([px_ - 4 * S, py_ - 4 * S, px_ + 4 * S, py_ + 4 * S], fill=(255, 226, 150, 220))
    else:  # cyberpunk
        im = radial((w, h), (12, 16, 28), (3, 4, 8), cx=0.5, cy=0.42, r=0.85).convert('RGBA')
        d = ImageDraw.Draw(im)
        col = th['suit'][suit]
        # fine grid
        for gx in range(0, w, 32 * S):
            d.line([(gx, 0), (gx, h)], fill=(46, 230, 255, 12), width=1 * S)
        for gy in range(0, h, 32 * S):
            d.line([(0, gy), (w, gy)], fill=(46, 230, 255, 12), width=1 * S)
        # angular cut-corner neon frame (suit colour)
        cut = 40 * S
        frame = [(cut, 8 * S), (w - cut, 8 * S), (w - 8 * S, cut), (w - 8 * S, h - cut), (w - cut, h - 8 * S), (cut, h - 8 * S), (8 * S, h - cut), (8 * S, cut), (cut, 8 * S)]
        d.line(frame, fill=col + (255,), width=4 * S)
        inner = [(cut + 10 * S, 20 * S), (w - cut - 10 * S, 20 * S), (w - 20 * S, cut + 10 * S), (w - 20 * S, h - cut - 10 * S), (w - cut - 10 * S, h - 20 * S), (cut + 10 * S, h - 20 * S), (20 * S, h - cut - 10 * S), (20 * S, cut + 10 * S), (cut + 10 * S, 20 * S)]
        d.line(inner, fill=(46, 230, 255, 120), width=1 * S)
        # circuit traces in corners
        for (x0, y0, x1, y1, cc) in [(30 * S, 70 * S, 70 * S, 70 * S, (46, 230, 255)), (w - 30 * S, h - 70 * S, w - 70 * S, h - 70 * S, col)]:
            d.line([(x0, y0), (x1, y1)], fill=cc + (190,), width=2 * S)
            d.ellipse([x1 - 4 * S, y1 - 4 * S, x1 + 4 * S, y1 + 4 * S], fill=(236, 250, 255, 220))
    return im

def render_card(theme, suit, rank):
    th = THEMES[theme]
    im = draw_face(theme, suit, rank)
    d = ImageDraw.Draw(im)
    col = th['suit'][suit]
    # centre pips or court art
    if rank in ('Jack', 'Queen', 'King'):
        draw_court(im, d, suit, rank, theme)
        d = ImageDraw.Draw(im)
    else:
        draw_pips(d, suit, rank, theme, col)
    corner_blocks(im, suit, rank, theme, col)
    out = im.convert('RGB').resize((W, H), Image.LANCZOS)
    return out

def render_back(theme):
    im = draw_back(theme)
    return im.convert('RGB').resize((W, H), Image.LANCZOS)

def thumb(theme, front_card, back_img):
    TW, TH = 768, 432
    bg = radial((TW, TH), (26, 28, 34), (4, 5, 7), cx=0.5, cy=0.42, r=0.8)
    im = bg.convert('RGBA')
    d = ImageDraw.Draw(im)
    # gold table arc at bottom
    d.ellipse([-140, 300, TW + 140, 760], outline=(196, 158, 80, 255), width=12)
    d.ellipse([-150, 322, TW + 150, 790], fill=(12, 20, 30, 255), outline=(120, 92, 44, 255), width=4)
    cw, ch = 208, 291
    fr = front_card.resize((cw, ch), Image.LANCZOS).convert('RGBA')
    bk = back_img.resize((cw, ch), Image.LANCZOS).convert('RGBA')

    def paste_rot(img, cx, cy, ang):
        r = img.rotate(ang, expand=True, resample=Image.BICUBIC)
        # shadow
        sh = Image.new('RGBA', r.size, (0, 0, 0, 0))
        sh.paste(Image.new('RGBA', r.size, (0, 0, 0, 150)), (0, 0), r.split()[3])
        sh = sh.filter(ImageFilter.GaussianBlur(10))
        im.alpha_composite(sh, (int(cx - r.width / 2) + 8, int(cy - r.height / 2) + 12))
        im.alpha_composite(r.convert('RGBA'), (int(cx - r.width / 2), int(cy - r.height / 2)))

    paste_rot(fr, 258, 198, -6)
    paste_rot(bk, 512, 196, 6)
    return im.convert('RGB')

def main():
    _cache.clear()
    os.makedirs(OUT, exist_ok=True)
    for theme, th in THEMES.items():
        tdir = os.path.join(OUT, th['file'])
        os.makedirs(tdir, exist_ok=True)
        back = render_back(theme)
        back.save(os.path.join(tdir, 'back.webp'), 'WEBP', quality=95, method=4)
        for suit in SUITS:
            for rank in RANKS:
                card = render_card(theme, suit, rank)
                card.save(os.path.join(tdir, f'{rank}_of_{suit}.webp'), 'WEBP', quality=95, method=4)
        # shop thumbnail (front = Queen of Hearts, back = theme back)
        qh = render_card(theme, 'Hearts', 'Queen')
        th_img = thumb(theme, qh, back)
        shop_name = {'classic': 'classic', 'fantasy': 'vintage', 'anime': 'anime', 'cyberpunk': 'cyberpunk'}[theme]
        th_img.save(os.path.join(SHOP, f'cardskin-{shop_name}.png'), 'PNG')
        print('done', theme)

if __name__ == '__main__':
    main()
