#!/usr/bin/env python3
# BUCKSHOT ROULETTE v3.2.1 (#37047) — high-resolution CC0 card BACKS (512×716 WebP) for the 4 CARD SKIN themes.
#   · classic   ← BdRGames player_card_back_design_3_blue.svg   (CC0 vector SVG → 512×716 crisp render)
#   · fantasy   ← BdRGames player_card_back_design_3_red.svg    (CC0 vector SVG → 512×716 crisp render)
#   · anime     ← Cethiel cosmic_back_1.png                     (CC0 · dark cosmic gothic)
#   · cyberpunk ← Cethiel cosmic_back_0.png                     (CC0 · dark cosmic gothic)
# The BdR vector SVGs are rendered with headless Chromium (no SVG rasterizer installed) at the exact card size.
import os
from PIL import Image, ImageFilter

ROOT = '/workspace/bluff-club'
ASSETS = '/workspace/bluff-club-v321-assets/backs'
HD = f'{ROOT}/assets/cards/hd'
W, H = 512, 716
CHROME = '/workspace/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell'
ENV = dict(os.environ); ENV['LD_LIBRARY_PATH'] = '/workspace/.local/chrome-deps/usr/lib/x86_64-linux-gnu:' + ENV.get('LD_LIBRARY_PATH', '')

SVG_BACKS = {
    'classic': 'bdr/player_card_back_design_3_blue.svg',
    'fantasy': 'bdr/player_card_back_design_3_red.svg',
}
PNG_BACKS = {
    'anime': 'cosmic_back_1.png',
    'cyberpunk': 'cosmic_back_0.png',
}


def render_svgs():
    from playwright.sync_api import sync_playwright
    out = {}
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=CHROME, args=['--no-sandbox', '--disable-dev-shm-usage'], env=ENV)
        pg = b.new_page(viewport={'width': W, 'height': H}, device_scale_factor=1)
        for theme, rel in SVG_BACKS.items():
            svg = open(os.path.join(ASSETS, rel), encoding='utf-8').read()
            pg.set_content(f'<html><body style="margin:0;background:#fff"><div id="c">{svg}</div></body></html>')
            # v3.2.2 (#37215): the BdR SVGs carry width=250 height=350 and NO viewBox — without one the browser drew the
            # 250×350 card in the TOP-LEFT corner of the 512×716 page (huge white margin on the right / bottom).
            # Set viewBox="0 0 250 350" + preserveAspectRatio=none so the blue / red rosette frame fills the card FULL-BLEED.
            pg.evaluate("""() => { const s=document.querySelector('svg'); s.setAttribute('viewBox','0 0 250 350');
                s.setAttribute('width','512'); s.setAttribute('height','716');
                s.setAttribute('preserveAspectRatio','none'); s.style.display='block'; }""")
            tmp = f'/tmp/v321_back_{theme}.png'
            pg.screenshot(path=tmp)
            im = Image.open(tmp).convert('RGB')
            if im.size != (W, H):
                im = im.resize((W, H), Image.LANCZOS)
            out[theme] = im
            print('rendered svg', theme, im.size)
        b.close()
    return out


def main():
    imgs = render_svgs()
    for theme, rel in PNG_BACKS.items():
        im = Image.open(os.path.join(ASSETS, rel)).convert('RGB')
        # source is 500×667 (≈3:4); stretch straight to the poker card 512×716 so the ruby frame is never cropped
        im = im.resize((W, H), Image.Resampling.LANCZOS).filter(ImageFilter.UnsharpMask(radius=1.6, percent=55, threshold=2))
        imgs[theme] = im
        print('scaled png', theme, im.size)
    for theme in ['classic', 'fantasy', 'anime', 'cyberpunk']:
        d = os.path.join(HD, theme)
        os.makedirs(d, exist_ok=True)
        imgs[theme].convert('RGB').save(os.path.join(d, 'back.webp'), 'WEBP', quality=90, method=6)
        print('wrote', os.path.join(d, 'back.webp'), os.path.getsize(os.path.join(d, 'back.webp')))
    print('DONE')


if __name__ == '__main__':
    main()
