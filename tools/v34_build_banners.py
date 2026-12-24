#!/usr/bin/env python3
"""v3.4 — title card banner textures (Screaming Brain Studios · CC0 horror 512 + space 1024).

Composes each title's banner from real CC0 textures + transparent stains + dark vignette + grain:
  · general / cellar / hardcore / roulette titles → Horror Metal / Wall / Brick + Stains + vignette  (512×512 WebP q90)
  · rare / legend / neon / boss / abyss / 777 titles → Blue / Purple / Green Nebula + grain + vignette (1024×1024 WebP q88)
Output: assets/titles/<titleId>.webp
"""
import io, os, re, zipfile
import numpy as np
from PIL import Image

ROOT = '/workspace/bluff-club'
HZ = '/workspace/bluff-club-v34-assets/banners/horror_512.zip'
SP = '/workspace/bluff-club-v34-assets/banners/space_1024.zip'
OUT = f'{ROOT}/assets/titles'
os.makedirs(OUT, exist_ok=True)

Z_H = zipfile.ZipFile(HZ)
Z_S = zipfile.ZipFile(SP)


def entries(zf, folder):
    return sorted([n for n in zf.namelist() if n.lower().endswith('.png') and f'/{folder}/' in n])


def _idx(zf):
    return {n.split('/')[-1]: n for n in zf.namelist() if n.lower().endswith('.png')}


HZ_IDX = _idx(Z_H)
SP_IDX = _idx(Z_S)


def load(zf, name):
    base = name.split('/')[-1]
    idx = HZ_IDX if zf is Z_H else SP_IDX
    norm = re.sub(r' 0(\d)', r' \1', base)
    return Image.open(io.BytesIO(zf.read(idx.get(base) or idx.get(norm) or norm))).convert('RGBA')


# ---- curated mapping: titleId -> (kind, base, stain_or_overlay, tint) ----
# kind 'horror' = 512×512 · 'nebula' = 1024×1024
TITLES = {
    # --- general (10) : Horror Metal / Wall / Brick + transparent Stains ---
    'rookie':     ('horror', 'Metal/Horror_Metal_02-512x512.png',  'Stains/Horror_Stain_04-512x512.png', None),
    'heart':      ('horror', 'Wall/Horror_Wall_03-512x512.png',    'Stains/Horror_Stain_07-512x512.png', None),
    'deadeye':    ('horror', 'Metal/Horror_Metal_05-512x512.png',  'Stains/Horror_Stain_02-512x512.png', None),
    'lastshot':   ('horror', 'Wall/Horror_Wall_08-512x512.png',    'Stains/Horror_Stain_11-512x512.png', None),
    'master':     ('horror', 'Brick/Horror_Brick_03-512x512.png',  'Stains/Horror_Stain_05-512x512.png', None),
    'undertaker': ('horror', 'Stone/Horror_Stone_02-512x512.png',  'Stains/Horror_Stain_09-512x512.png', None),
    'allin':      ('horror', 'Metal/Horror_Metal_09-512x512.png',  'Stains/Horror_Stain_12-512x512.png', None),
    'plague':     ('horror', 'Brick/Horror_Brick_08-512x512.png',  'Stains/Horror_Stain_03-512x512.png', None),
    'midnight':   ('horror', 'Wall/Horror_Wall_12-512x512.png',    'Stains/Horror_Stain_13-512x512.png', None),
    'legend':     ('nebula', 'Purple Nebula/Purple Nebula 03 - 1024x1024.png', 'Starfields/Starfield 04 - 1024x1024.png', (255, 215, 130)),
    # --- attendance roulette limited (4) ---
    'fate_gambler':  ('nebula', 'Purple Nebula/Purple Nebula 05 - 1024x1024.png', 'Starfields/Starfield 01 - 1024x1024.png', None),
    'cellar_ghost':  ('nebula', 'Green Nebula/Green Nebula 02 - 1024x1024.png',   'Stains/Horror_Stain_10-512x512.png', None),
    'gold_hand':     ('nebula', 'Purple Nebula/Purple Nebula 07 - 1024x1024.png', 'Starfields/Starfield 06 - 1024x1024.png', (255, 205, 110)),
    'roulette_ruler':('nebula', 'Blue Nebula/Blue Nebula 05 - 1024x1024.png',     'Starfields/Starfield 02 - 1024x1024.png', None),
    # --- daily challenge (10 existing) ---
    'ch_ripper':    ('nebula', 'Purple Nebula/Purple Nebula 02 - 1024x1024.png', 'Stains/Horror_Stain_01-512x512.png', None),
    'ch_survivor':  ('nebula', 'Green Nebula/Green Nebula 04 - 1024x1024.png',   'Starfields/Starfield 03 - 1024x1024.png', None),
    'ch_unbroken':  ('nebula', 'Blue Nebula/Blue Nebula 02 - 1024x1024.png',     'Starfields/Starfield 05 - 1024x1024.png', None),
    'ch_inverter':  ('nebula', 'Purple Nebula/Purple Nebula 06 - 1024x1024.png', 'Starfields/Starfield 07 - 1024x1024.png', None),
    'ch_12sec':     ('nebula', 'Blue Nebula/Blue Nebula 06 - 1024x1024.png',     'Starfields/Starfield 08 - 1024x1024.png', None),
    'ch_pharmacist':('nebula', 'Green Nebula/Green Nebula 05 - 1024x1024.png',   'Stains/Horror_Stain_06-512x512.png', None),
    'ch_blind':     ('nebula', 'Purple Nebula/Purple Nebula 01 - 1024x1024.png', 'Stains/Horror_Stain_08-512x512.png', None),
    'ch_stealer':   ('nebula', 'Blue Nebula/Blue Nebula 03 - 1024x1024.png',     'Stains/Horror_Stain_14-512x512.png', None),
    'ch_brawler':   ('nebula', 'Green Nebula/Green Nebula 06 - 1024x1024.png',   'Stains/Horror_Stain_15-512x512.png', None),
    'ch_heavy':     ('nebula', 'Purple Nebula/Purple Nebula 08 - 1024x1024.png', 'Starfields/Starfield 06 - 1024x1024.png', None),
    # --- NEW 10 daily challenge rules (v3.4) ---
    'ch_volley':    ('nebula', 'Blue Nebula/Blue Nebula 07 - 1024x1024.png',     'Stains/Horror_Stain_02-512x512.png', None),
    'ch_nocuffs':   ('nebula', 'Green Nebula/Green Nebula 07 - 1024x1024.png',   'Starfields/Starfield 01 - 1024x1024.png', None),
    'ch_bigmag':    ('nebula', 'Purple Nebula/Purple Nebula 04 - 1024x1024.png', 'Stains/Horror_Stain_11-512x512.png', None),
    'ch_onetool':   ('nebula', 'Blue Nebula/Blue Nebula 08 - 1024x1024.png',     'Starfields/Starfield 04 - 1024x1024.png', None),
    'ch_fury':      ('nebula', 'Purple Nebula/Purple Nebula 06 - 1024x1024.png', 'Stains/Horror_Stain_05-512x512.png', (255, 120, 90)),
    'ch_blindone':  ('nebula', 'Green Nebula/Green Nebula 08 - 1024x1024.png',   'Stains/Horror_Stain_07-512x512.png', None),
    'ch_sawfest':   ('nebula', 'Blue Nebula/Blue Nebula 04 - 1024x1024.png',     'Stains/Horror_Stain_12-512x512.png', None),
    'ch_nosteal':   ('nebula', 'Green Nebula/Green Nebula 03 - 1024x1024.png',   'Starfields/Starfield 02 - 1024x1024.png', None),
    'ch_drink2':    ('nebula', 'Purple Nebula/Purple Nebula 03 - 1024x1024.png', 'Starfields/Starfield 07 - 1024x1024.png', (140, 230, 255)),
    'ch_crit':      ('nebula', 'Green Nebula/Green Nebula 01 - 1024x1024.png',   'Stains/Horror_Stain_09-512x512.png', (255, 200, 90)),
    # --- v3.4 free jackpot 777 limited titles ---
    'jx_777':       ('nebula', 'Purple Nebula/Purple Nebula 08 - 1024x1024.png', 'Starfields/Starfield 03 - 1024x1024.png', (255, 214, 92)),
    'jx_hunter':    ('nebula', 'Blue Nebula/Blue Nebula 01 - 1024x1024.png',     'Stains/Horror_Stain_13-512x512.png', (255, 90, 70)),
}

# extra aliases for new challenge ids (kept in one place for shop.js)
EXTRA_ALIASES = {'ch_liveflood': 'ch_volley', 'ch_cuffban': 'ch_nocuffs', 'ch_tool1': 'ch_onetool',
                 'ch_sawparty': 'ch_sawfest', 'ch_stealban': 'ch_nosteal', 'ch_healplus': 'ch_fury'}


def compose_horror(base_name, stain_name, tint):
    base = load(Z_H, base_name).convert('RGB')
    if stain_name:
        st = load(Z_H, stain_name)
        # stains are transparent PNG overlays — lay the grime over the wall/metal
        st = st.resize(base.size, Image.LANCZOS)
        base = Image.alpha_composite(base.convert('RGBA'), st).convert('RGB')
    arr = np.asarray(base, dtype=np.float32) / 255.0
    if tint:
        t = np.array(tint, dtype=np.float32) / 255.0
        arr = arr * (0.55 + 0.55 * t)
    # filmic contrast + slight desaturation + dark vignette (edges) + bottom fade for the title text
    lum = arr.mean(axis=2, keepdims=True)
    arr = lum + (arr - lum) * 0.86
    arr = np.clip((arr - 0.5) * 1.12 + 0.46, 0, 1)
    h, w = arr.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    nx = (xx / (w - 1) - 0.5) * 2.0
    ny = (yy / (h - 1) - 0.5) * 2.0
    r = np.sqrt(nx * nx + ny * ny)
    vig = np.clip(1.0 - 0.55 * np.clip((r - 0.42) / 0.85, 0, 1) ** 1.35, 0.28, 1.0)
    bot = 0.62 + 0.38 * np.clip(1.0 - (yy / (h - 1) - 0.46) / 0.54, 0, 1)
    arr = arr * (vig * bot)[..., None]
    rng = np.random.default_rng(abs(hash(os.path.basename(base_name))) % (2 ** 32))
    arr += rng.normal(0, 0.012, arr.shape).astype(np.float32)
    return Image.fromarray((np.clip(arr, 0, 1) * 255).astype(np.uint8), 'RGB')


def compose_nebula(base_name, overlay_name, tint):
    base = load(Z_S, base_name).convert('RGB')
    if overlay_name:
        is_horror_ov = ('Stains/' in overlay_name) or overlay_name.split('/')[-1].startswith('Horror_')
        ov = load(Z_H if is_horror_ov else Z_S, overlay_name)
        ov = ov.resize(base.size, Image.LANCZOS)
        # stars / stains as a light-screen layer
        ova = np.asarray(ov, dtype=np.float32) / 255.0
        ba = np.asarray(base, dtype=np.float32) / 255.0
        if is_horror_ov:
            # grime multiplies the nebula darker where the stain is opaque
            ba = ba * (1.0 - ova[..., 3:4] * 0.45) + ba * ova[..., :3] * 0.25
        else:
            ba = ba + ova[..., :3] * 0.34
        base = Image.fromarray((np.clip(ba, 0, 1) * 255).astype(np.uint8), 'RGB')
    arr = np.asarray(base, dtype=np.float32) / 255.0
    if tint:
        t = np.array(tint, dtype=np.float32) / 255.0
        arr = arr * (0.62 + 0.62 * t)
    arr = np.clip((arr - 0.5) * 1.10 + 0.5, 0, 1)
    h, w = arr.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    nx = (xx / (w - 1) - 0.5) * 2.0
    ny = (yy / (h - 1) - 0.5) * 2.0
    r = np.sqrt(nx * nx + ny * ny)
    vig = np.clip(1.0 - 0.5 * np.clip((r - 0.46) / 0.85, 0, 1) ** 1.4, 0.32, 1.0)
    bot = 0.66 + 0.34 * np.clip(1.0 - (yy / (h - 1) - 0.5) / 0.5, 0, 1)
    arr = arr * (vig * bot)[..., None]
    rng = np.random.default_rng(abs(hash(os.path.basename(base_name) + os.path.basename(overlay_name or ''))) % (2 ** 32))
    arr += rng.normal(0, 0.010, arr.shape).astype(np.float32)
    return Image.fromarray((np.clip(arr, 0, 1) * 255).astype(np.uint8), 'RGB')


def main():
    total = 0
    for tid, (kind, base, over, tint) in TITLES.items():
        im = compose_horror(base, over, tint) if kind == 'horror' else compose_nebula(base, over, tint)
        q = 90 if kind == 'horror' else 88
        dst = f'{OUT}/{tid}.webp'
        im.save(dst, 'WEBP', quality=q, method=6)
        sz = os.path.getsize(dst)
        total += sz
        print(f'{tid:16s} {kind:6s} {im.size[0]}x{im.size[1]} {sz/1024:6.1f} KB')
    for alias, target in EXTRA_ALIASES.items():
        src = f'{OUT}/{target}.webp'
        if os.path.exists(src):
            open(f'{OUT}/{alias}.webp', 'wb').write(open(src, 'rb').read())
    print(f'TOTAL {len(TITLES)} titles · {total/1e6:.2f} MB')


if __name__ == '__main__':
    main()
