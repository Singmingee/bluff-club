#!/usr/bin/env python3
"""v3.5 (#38927) — EMOTE PACK shop preview thumbnails (assets/shop/emote-<id>.png).

The shop used to render five raw 16×16 in-game sprite PNGs inline (30 px each). On iPad Safari
that collapsed into broken-image placeholders with the long alt text leaking into the card.
Now each pack gets one crisp 640×240 composite preview built from the real CC0 emotes
(Simply Expressive) — 5 emotions upscaled nearest ×7 (112 px) with a soft drop shadow.
"""
import os
from PIL import Image, ImageFilter, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'assets/shop')
PACKS = {
    'basic': ('normal', '#26303b', '#0b0e13'),
    'devil': ('monster_01', '#3a1816', '#120708'),
    'skull': ('monster_02', '#26323a', '#080d11'),
}
PICKS = ['laugh', 'angry', 'crying', 'cool', 'wink']
W, H = 640, 240


def build(pack, sub, glow, base):
    W_, H_ = W, H
    bg = Image.new('RGBA', (W_, H_), base)
    px = bg.load()
    # soft radial glow centred on the icon row
    cx, cy = W_ // 2, H_ // 2
    gr, gg, gb = tuple(int(glow[i:i + 2], 16) for i in (1, 3, 5))
    br, bg_, bb = tuple(int(base[i:i + 2], 16) for i in (1, 3, 5))
    maxd = (W_ * W_ + H_ * H_) ** 0.5 * 0.52
    for y in range(H_):
        for x in range(W_):
            d = ((x - cx) ** 2 + (y - cy) ** 2) ** 0.5 / maxd
            t = max(0.0, 1.0 - d) ** 1.6 * 0.85
            px[x, y] = (int(br + (gr - br) * t), int(bg_ + (gg - bg_) * t), int(bb + (gb - bb) * t), 255)
    # icons
    cell = 112
    step = 124
    x0 = (W_ - (step * 4 + cell)) // 2
    y0 = (H_ - cell) // 2
    for i, emo in enumerate(PICKS):
        src = Image.open(os.path.join(ROOT, 'assets/emotes', sub, emo + '.png')).convert('RGBA')
        icon = src.resize((cell, cell), Image.NEAREST)
        ix = x0 + i * step
        # drop shadow from the icon alpha
        sh = Image.new('RGBA', (W_, H_), (0, 0, 0, 0))
        a = icon.split()[3].filter(ImageFilter.GaussianBlur(7))
        dark = Image.new('RGBA', icon.size, (0, 0, 0, 255))
        sh.paste(dark, (ix + 2, y0 + 6), a.point(lambda v: int(v * 0.62)))
        bg = Image.alpha_composite(bg, sh)
        bg.paste(icon, (ix, y0), icon)
    # faint bottom vignette for depth
    vig = Image.new('RGBA', (W_, H_), (0, 0, 0, 0))
    dv = ImageDraw.Draw(vig)
    for y in range(H_):
        t = max(0.0, (y - H_ * 0.55) / (H_ * 0.45))
        dv.line([(0, y), (W_, y)], fill=(0, 0, 0, int(120 * t * t)))
    bg = Image.alpha_composite(bg, vig)
    out = os.path.join(OUT, f'emote-{pack}.png')
    bg.convert('RGB').save(out, optimize=True)
    print(out, os.path.getsize(out), 'bytes')


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for pack, (sub, glow, base) in PACKS.items():
        build(pack, sub, glow, base)
