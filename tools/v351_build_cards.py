#!/usr/bin/env python3
# BUCKSHOT ROULETTE v3.5.1 (#39109) — CARD SKIN razor-sharp fronts (512×716 WebP, 4 themes).
#   Source: CC0 / public-domain vector deck "Vector-Playing-Cards" (notpeter · Byron Knoll, 54 lossless SVG)
#           /workspace/bluff-club-v351-assets/Vector-Playing-Cards/cards-svg/
#   · classic  : native SVG render (1024×1432 → 512×716 LANCZOS) — pure white card, upright, flip 0
#   · vintage  : CC0 parchment photo paper (OpenGameArt "Old Parchment Paper" by Downdate) + sepia / wine ink
#                + antique gold / burgundy border & medallion (ink layered on top → ranks never hidden)
#   · anime    : CC0 sakura photo pastel paper (Wikimedia "Cherry blossom against blue sky", Unsplash → CC0)
#                + plum / rose ink + rose frame & sakura crest
#   · cyberpunk: dark obsidian paper + CC0 cosmic nebula texture (Cethiel cosmic_back_0) + neon cyan / magenta ink
#                + neon frame & hex emblem + ink glow
# The vector artwork is used as the ink coverage mask — every rank / suit / pips / court figure comes from the SVG.
import os, sys, json
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageEnhance

ROOT = '/workspace/bluff-club'
A351 = '/workspace/bluff-club-v351-assets'
SVG_DIR = f'{A351}/Vector-Playing-Cards/cards-svg'
TEX = f'{A351}/textures'
RENDER = f'{A351}/cards-render'
HD = f'{ROOT}/assets/cards/hd'
W, H = 512, 716
SW, SH = 1024, 1432
CHROME = '/workspace/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell'
ENV = dict(os.environ); ENV['LD_LIBRARY_PATH'] = '/workspace/.local/chrome-deps/usr/lib/x86_64-linux-gnu:' + ENV.get('LD_LIBRARY_PATH', '')

SUITS = {'S': 'Spades', 'H': 'Hearts', 'D': 'Diamonds', 'C': 'Clubs'}
RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A']
CAP = {'A': 'Ace', 'J': 'Jack', 'Q': 'Queen', 'K': 'King'}


def out_name(svg_stem):
    """AS → Ace_of_Spades · 10H → 10_of_Hearts"""
    suit = svg_stem[-1]
    rank = svg_stem[:-1]
    return f"{CAP.get(rank, rank)}_of_{SUITS[suit]}"


def render_svgs():
    from playwright.sync_api import sync_playwright
    os.makedirs(RENDER, exist_ok=True)
    files = sorted(f for f in os.listdir(SVG_DIR) if f.endswith('.svg') and not f.startswith('Joker'))
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=CHROME, args=['--no-sandbox', '--disable-dev-shm-usage'], env=ENV)
        pg = b.new_page(viewport={'width': W, 'height': H}, device_scale_factor=2)
        for f in files:
            stem = f[:-4]
            dst = f'{RENDER}/{out_name(stem)}.png'
            if os.path.exists(dst):
                continue
            svg = open(os.path.join(SVG_DIR, f), encoding='utf-8').read()
            pg.set_content(f'<html><body style="margin:0;background:transparent"><div id="c" style="width:{W}px;height:{H}px;overflow:hidden">{svg}</div></body></html>')
            pg.evaluate("""() => { const s=document.querySelector('svg'); s.setAttribute('width','512'); s.setAttribute('height','716');
                s.setAttribute('preserveAspectRatio','none'); s.style.display='block'; }""")
            pg.screenshot(path=dst, clip={'x': 0, 'y': 0, 'width': W, 'height': H}, omit_background=True)
        b.close()
    print('rendered SVGs:', len(os.listdir(RENDER)))


# ---------------------------------------------------------------- paper textures (1024×1432 RGB float 0..1)
def cover(img, tw, th, crop_box=None):
    if crop_box:
        img = img.crop(crop_box)
    w, h = img.size
    s = max(tw / w, th / h)
    nw, nh = int(round(w * s)), int(round(h * s))
    img = img.resize((nw, nh), Image.LANCZOS)
    x = (nw - tw) // 2; y = (nh - th) // 2
    return img.crop((x, y, x + tw, y + th))


def grain(arr, seed, amp=0.02):
    rng = np.random.default_rng(seed)
    return np.clip(arr + (rng.random(arr.shape[:2] + (1,), dtype=np.float32) - 0.5) * amp * 2, 0, 1)


def paper_fantasy():
    src = Image.open(f'{TEX}/parchment.jpg').convert('RGB')
    # interior only — the photo has a dark burnt rim
    im = cover(src, SW, SH, crop_box=(58, 40, 582, 440))
    im = ImageEnhance.Brightness(im).enhance(1.04)
    im = ImageEnhance.Color(im).enhance(0.95)
    a = np.asarray(im, dtype=np.float32) / 255.0
    # edge vintage vignette (aged corners)
    yy, xx = np.mgrid[0:SH, 0:SW].astype(np.float32)
    d = np.sqrt(((xx / SW - 0.5) * 1.06) ** 2 + ((yy / SH - 0.5) * 1.02) ** 2) / 0.5
    vig = np.clip(1.0 - 0.34 * np.clip(d - 0.62, 0, 1) ** 1.6 * 2.2, 0.6, 1.0)[..., None]
    return grain(a * vig, 31, 0.018)


def paper_anime():
    base = np.array([0.988, 0.945, 0.945], np.float32)  # ivory pink
    src = Image.open(f'{TEX}/sakura_c.jpg').convert('RGB')
    im = cover(src, SW, SH)
    im = im.filter(ImageFilter.GaussianBlur(2.2))  # soft watercolor backdrop
    im = ImageEnhance.Color(im).enhance(0.85)
    im = ImageEnhance.Brightness(im).enhance(1.10)
    a = np.asarray(im, dtype=np.float32) / 255.0
    # pastelize: heavy lift toward ivory pink, then keep a soft blossom wash
    wash = a * 0.30 + base * 0.70
    # keep the card centre airy/light so the crisp ink reads strongly
    yy, xx = np.mgrid[0:SH, 0:SW].astype(np.float32)
    d = np.sqrt(((xx / SW - 0.5) / 0.52) ** 2 + ((yy / SH - 0.5) / 0.54) ** 2)
    lift = np.clip(1.0 - d, 0, 1)[..., None]
    wash = wash * (1 - 0.34 * lift) + np.array([0.996, 0.978, 0.978], np.float32) * (0.34 * lift)
    # petal-pink rim tint
    rim = np.clip(d - 0.75, 0, 1)[..., None] * 0.22
    wash = wash * (1 - rim) + np.array([0.965, 0.66, 0.78], np.float32) * rim
    return grain(np.clip(wash, 0, 1), 17, 0.012)


def paper_cyber():
    src = Image.open('/workspace/bluff-club-v321-assets/backs/cosmic_back_0.png').convert('RGB')
    # different crop / flip than the back card so the front paper never looks like the back
    im = cover(src.transpose(Image.FLIP_LEFT_RIGHT), SW, SH)
    im = im.filter(ImageFilter.GaussianBlur(3.0))
    a = np.asarray(im, dtype=np.float32) / 255.0
    navy = np.array([0.024, 0.037, 0.070], np.float32)
    p = navy + a * 0.42
    yy, xx = np.mgrid[0:SH, 0:SW].astype(np.float32)
    d = np.sqrt(((xx / SW - 0.5) / 0.55) ** 2 + ((yy / SH - 0.5) / 0.56) ** 2)
    # magenta lower-left glow + cyan upper-right glow
    gl = np.clip(1.0 - d, 0, 1)[..., None]
    cyan = np.array([0.05, 0.42, 0.52], np.float32)
    mag = np.array([0.52, 0.08, 0.30], np.float32)
    top = np.clip(1 - (yy / SH) * 1.6, 0, 1)[..., None]
    p = p + gl * (cyan * 0.22 * top + mag * 0.20 * (1 - top))
    return grain(np.clip(p, 0, 1), 7, 0.010)


# ---------------------------------------------------------------- theme decorations (drawn UNDER the ink layer)
def deco_fantasy(im):
    d = ImageDraw.Draw(im, 'RGBA')
    gold = (122, 90, 42, 235); wine = (122, 44, 36, 255); gold_l = (201, 162, 78, 255)
    # double antique frame
    d.rounded_rectangle([16, 16, SW - 17, SH - 17], radius=26, outline=gold, width=7)
    d.rounded_rectangle([34, 34, SW - 35, SH - 35], radius=16, outline=(122, 90, 42, 170), width=2)
    # corner diamonds
    for cx, cy in [(48, 48), (SW - 48, 48), (48, SH - 48), (SW - 48, SH - 48)]:
        d.polygon([(cx, cy - 15), (cx + 11, cy), (cx, cy + 15), (cx - 11, cy)], fill=gold_l, outline=gold)
    # centre medallion watermark (behind ink) — burgundy seal with gold ring & compass star
    cx, cy, R = SW // 2, SH // 2 + 30, 118
    d.ellipse([cx - R, cy - R, cx + R, cy + R], fill=(122, 44, 36, 44), outline=(201, 162, 78, 150), width=4)
    d.ellipse([cx - R + 16, cy - R + 16, cx + R - 16, cy + R - 16], outline=(122, 44, 36, 110), width=3)
    for k in range(8):
        import math
        a = k * math.pi / 4
        r1 = R - 24 if k % 2 == 0 else R - 44
        d.line([(cx + math.cos(a) * 22, cy + math.sin(a) * 22), (cx + math.cos(a) * r1, cy + math.sin(a) * r1)], fill=(201, 162, 78, 120), width=3)
    d.ellipse([cx - 20, cy - 20, cx + 20, cy + 20], fill=(122, 44, 36, 110), outline=(201, 162, 78, 160), width=3)
    return im


def deco_anime(im):
    d = ImageDraw.Draw(im, 'RGBA')
    rose = (240, 143, 180, 235); rose_l = (255, 205, 222, 220); plum = (130, 60, 94, 150)
    d.rounded_rectangle([14, 14, SW - 15, SH - 15], radius=36, outline=rose, width=8)
    d.rounded_rectangle([32, 32, SW - 33, SH - 33], radius=24, outline=rose_l, width=3)
    # sakura petals at the corners (5-petal blossom shapes, soft pink)
    import math
    def blossom(cx, cy, r, col):
        for k in range(5):
            a = -math.pi / 2 + k * 2 * math.pi / 5
            px, py = cx + math.cos(a) * r * 0.62, cy + math.sin(a) * r * 0.62
            d.ellipse([px - r * 0.46, py - r * 0.46, px + r * 0.46, py + r * 0.46], fill=col)
        d.ellipse([cx - r * 0.22, cy - r * 0.22, cx + r * 0.22, cy + r * 0.22], fill=(255, 232, 168, 220))
    for cx, cy in [(74, 74), (SW - 74, 74), (74, SH - 74), (SW - 74, SH - 74)]:
        blossom(cx, cy, 34, (244, 150, 188, 210))
    # centre sakura crest watermark (behind the ink)
    blossom(SW // 2, SH // 2 + 26, 150, (240, 150, 190, 30))
    d.ellipse([SW // 2 - 150, SH // 2 - 124, SW // 2 + 150, SH // 2 + 176], outline=(244, 170, 200, 80), width=3)
    return im


def deco_cyber(im):
    d = ImageDraw.Draw(im, 'RGBA')
    cyan = (63, 227, 255, 235); mag = (255, 63, 143, 200); cyan_d = (63, 227, 255, 110)
    # scanlines
    for y in range(0, SH, 8):
        d.line([(0, y), (SW, y)], fill=(120, 220, 255, 12), width=1)
    # neon frame + corner brackets
    d.rectangle([16, 16, SW - 17, SH - 17], outline=cyan, width=4)
    d.rectangle([30, 30, SW - 31, SH - 31], outline=mag, width=2)
    L = 86
    for (x0, y0, dx, dy) in [(16, 16, 1, 1), (SW - 16, 16, -1, 1), (16, SH - 16, 1, -1), (SW - 16, SH - 16, -1, -1)]:
        d.line([(x0, y0), (x0 + dx * L, y0)], fill=cyan, width=10)
        d.line([(x0, y0), (x0, y0 + dy * L)], fill=cyan, width=10)
    # centre hex emblem watermark (behind ink)
    import math
    cx, cy, R = SW // 2, SH // 2 + 26, 150
    hexp = [(cx + math.cos(math.pi / 6 + k * math.pi / 3) * R, cy + math.sin(math.pi / 6 + k * math.pi / 3) * R) for k in range(6)]
    d.polygon(hexp, outline=cyan_d, width=5)
    hexp2 = [(cx + math.cos(math.pi / 6 + k * math.pi / 3) * (R - 20), cy + math.sin(math.pi / 6 + k * math.pi / 3) * (R - 20)) for k in range(6)]
    d.polygon(hexp2, outline=(255, 63, 143, 80), width=3)
    d.ellipse([cx - 96, cy - 96, cx + 96, cy + 96], outline=cyan_d, width=3)
    d.line([(cx - R - 26, cy), (cx + R + 26, cy)], fill=(63, 227, 255, 70), width=2)
    d.line([(cx, cy - R - 30), (cx, cy + R + 30)], fill=(255, 63, 143, 70), width=2)
    return im


THEMES = {
    'classic':   None,
    'fantasy':   dict(paper=paper_fantasy, deco=deco_fantasy, ink=(58, 42, 26), red=(122, 44, 36), glow=0.0),
    'anime':     dict(paper=paper_anime,   deco=deco_anime,   ink=(62, 34, 58), red=(206, 34, 96), glow=0.0),
    'cyberpunk': dict(paper=paper_cyber,   deco=deco_cyber,   ink=(63, 227, 255), red=(255, 63, 143), glow=1.0),
}


def build_classic(name, rgba):
    # native vector render (white paper already in the SVG) → direct LANCZOS 512×716
    im = rgba.resize((W, H), Image.LANCZOS).convert('RGB')
    # flatten transparent rounded corners to white
    base = Image.new('RGB', (W, H), (255, 255, 255)); base.paste(im, (0, 0), rgba.resize((W, H), Image.LANCZOS).split()[3])
    return base


def compose_theme(name, rgba, cfg, paper):
    a = np.asarray(rgba, dtype=np.float32) / 255.0
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    mn = np.minimum(g, b)
    aTot = 1.0 - mn
    aRed = np.clip((r - (g + b) * 0.5), 0, None)
    aRed = np.minimum(aRed, aTot)
    aInk = np.clip(aTot - aRed, 0, 1)
    aBg = np.clip(1.0 - aTot, 0, 1)
    ink = np.array(cfg['ink'], np.float32) / 255.0
    red = np.array(cfg['red'], np.float32) / 255.0
    out = paper * aBg[..., None] + ink[None, None, :] * aInk[..., None] + red[None, None, :] * aRed[..., None]
    if cfg['glow'] > 0:
        # neon halo = blurred ink / red coverage added around strokes
        def blur(mask):
            m = Image.fromarray(np.clip(mask * 255, 0, 255).astype(np.uint8), 'L').filter(ImageFilter.GaussianBlur(9))
            return np.asarray(m, dtype=np.float32) / 255.0
        gi = blur(aInk); gr = blur(aRed)
        out = out + (ink[None, None, :] * gi[..., None] * 0.42 + red[None, None, :] * gr[..., None] * 0.38) * (1 - 0.5 * aTot[..., None])
    out = np.clip(out, 0, 1)
    im = Image.fromarray((out * 255).astype(np.uint8), 'RGB')
    return im.resize((W, H), Image.LANCZOS)


def main():
    render_svgs()
    files = sorted(f for f in os.listdir(RENDER) if f.endswith('.png'))
    paper_cache = {}
    built = 0
    for theme, cfg in THEMES.items():
        d = f'{HD}/{theme}'; os.makedirs(d, exist_ok=True)
        paper = None
        if cfg:
            if theme not in paper_cache:
                pim = Image.fromarray((cfg['paper']() * 255).astype(np.uint8), 'RGB')
                paper_cache[theme] = pim
            pim = paper_cache[theme].copy()
            pim = cfg['deco'](pim)
            paper = np.asarray(pim, dtype=np.float32) / 255.0
        for f in files:
            name = f[:-4]
            rgba = Image.open(f'{RENDER}/{f}').convert('RGBA')
            if theme == 'classic':
                im = build_classic(name, rgba)
            else:
                im = compose_theme(name, rgba, cfg, paper)
            im.save(f'{d}/{name}.webp', 'WEBP', quality=84, method=6)
            built += 1
        print('theme done', theme, built, flush=True)
    print('DONE', built)


if __name__ == '__main__':
    main()
