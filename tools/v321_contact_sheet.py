#!/usr/bin/env python3
# BUCKSHOT ROULETTE v3.2.1 (#36859) — visual proof contact sheet:
# 4 themes × (A♠ · 7♥ · Q♦ · K♣ · BACK) rendered straight from the shipped 512×716 WebP files.
import os
from PIL import Image, ImageDraw, ImageFont

ROOT = '/workspace/bluff-club'
HD = f'{ROOT}/assets/cards/hd'
OUT = f'{ROOT}/screenshots/v322'
KRFONT = '/usr/share/fonts/pickle-hwp/NotoSansCJKkr-Regular.ttf'
MONO = '/usr/share/fonts/truetype/liberation/LiberationMono-Bold.ttf'
THEMES = [('classic', 'CLASSIC'), ('fantasy', 'VINTAGE PARCHMENT'), ('anime', 'ANIME'), ('cyberpunk', 'DARK CYBER')]
FILES = ['Ace_of_Spades.webp', '7_of_Hearts.webp', 'Queen_of_Diamonds.webp', 'King_of_Clubs.webp', 'back.webp']
CAPS = ['A♠', '7♥', 'Q♦', 'K♣', 'BACK']


def sheet(themes, out_path, cw=236, ch=330, gap=16, top=54):
    W = gap + len(FILES) * (cw + gap)
    H = top + len(themes) * (ch + gap + 26)
    im = Image.new('RGB', (W, H), (18, 19, 22))
    d = ImageDraw.Draw(im)
    f = ImageFont.truetype(MONO, 26)
    fs = ImageFont.truetype(MONO, 15)
    d.text((gap, 12), 'BUCKSHOT ROULETTE v3.2.2 — CARD SKIN (full-bleed backs) · original atlas artwork (no code-drawn cards)', font=fs, fill=(226, 190, 105))
    for r, (dirn, label) in enumerate(themes):
        y = top + r * (ch + gap + 26)
        for c, fn in enumerate(FILES):
            x = gap + c * (cw + gap)
            card = Image.open(os.path.join(HD, dirn, fn)).convert('RGB').resize((cw, ch), Image.LANCZOS)
            im.paste(card, (x, y))
            d.rectangle([x - 1, y - 1, x + cw, y + ch], outline=(52, 54, 60))
        d.text((gap + 2, y + ch - 2), f'{label}', font=f, fill=(240, 240, 244))
        d.text((gap + 190, y + ch + 6), '   '.join(CAPS), font=fs, fill=(150, 154, 162))
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    im.save(out_path)
    print('saved', out_path, im.size)


def main():
    sheet(THEMES, f'{OUT}/v322_contact_sheet_4themes.png')
    for dirn, label in THEMES:
        sheet([(dirn, label)], f'{OUT}/v322_contact_sheet_{dirn}.png')


if __name__ == '__main__':
    main()
