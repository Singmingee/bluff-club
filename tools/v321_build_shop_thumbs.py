#!/usr/bin/env python3
# BUCKSHOT ROULETTE v3.2.1 (#36859) — shop CARD SKIN thumbnails (768×432) rebuilt from the REAL original atlas cards.
# No drawn card graphics: the cards pasted here are the extracted 512×716 WebP textures (assets/cards/hd/).
import os
from PIL import Image, ImageFilter, ImageDraw

ROOT = '/workspace/bluff-club'
HD = f'{ROOT}/assets/cards/hd'
SHOP = f'{ROOT}/assets/shop'
THEMES = [('classic', 'classic'), ('vintage', 'fantasy'), ('anime', 'anime'), ('cyberpunk', 'cyberpunk')]
TW, TH = 768, 432


def radial(size, c_in, c_out, cx=0.5, cy=0.42, r=0.85):
    w, h = size
    img = Image.new('RGB', (w, h), c_out)
    px = img.load()
    for y in range(0, h, 2):
        for x in range(0, w, 2):
            dx = (x / w - cx) / r; dy = (y / h - cy) / r
            t = min(1.0, (dx * dx + dy * dy) ** 0.5)
            c = tuple(int(c_in[i] + (c_out[i] - c_in[i]) * t) for i in range(3))
            for yy in range(y, min(h, y + 2)):
                for xx in range(x, min(w, x + 2)):
                    px[xx, yy] = c
    return img


def build(src_dir, out_name):
    im = radial((TW, TH), (26, 28, 34), (4, 5, 7), cx=0.5, cy=0.42, r=0.8).convert('RGBA')
    d = ImageDraw.Draw(im)
    # gold table arc at bottom (same stage as v3.2)
    d.ellipse([-140, 300, TW + 140, 760], outline=(196, 158, 80, 255), width=12)
    d.ellipse([-150, 322, TW + 150, 790], fill=(12, 20, 30, 255), outline=(120, 92, 44, 255), width=4)

    def card(file):
        return Image.open(os.path.join(HD, src_dir, file)).convert('RGBA')

    def paste_rot(img, cx, cy, ang, cw, ch):
        r = img.resize((cw, ch), Image.LANCZOS).rotate(ang, expand=True, resample=Image.BICUBIC)
        sh = Image.new('RGBA', r.size, (0, 0, 0, 0))
        sh.paste(Image.new('RGBA', r.size, (0, 0, 0, 165)), (0, 0), r.split()[3])
        sh = sh.filter(ImageFilter.GaussianBlur(11))
        im.alpha_composite(sh, (int(cx - r.width / 2) + 9, int(cy - r.height / 2) + 13))
        im.alpha_composite(r, (int(cx - r.width / 2), int(cy - r.height / 2)))

    # back (right, behind) · Ace of Spades (left) · Queen of Hearts (front centre)
    paste_rot(card('back.webp'), 512, 204, 12, 186, 260)
    paste_rot(card('Ace_of_Spades.webp'), 196, 206, -13, 186, 260)
    paste_rot(card('Queen_of_Hearts.webp'), 348, 196, -2, 206, 288)
    im.convert('RGB').save(os.path.join(SHOP, out_name), 'PNG', optimize=True)
    print('thumb', out_name)


def main():
    os.makedirs(SHOP, exist_ok=True)
    for shop_id, src_dir in THEMES:
        build(src_dir, f'cardskin-{shop_id}.png')


if __name__ == '__main__':
    main()
