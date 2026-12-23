#!/usr/bin/env python3
# BUCKSHOT ROULETTE v3.2.2 (#37210) — supply crate → real Soviet weapons ammo crate.
#   source : /workspace/bluff-club-v322-assets/soviet_ammo_crate.glb  (33.82 MB, lil_bentley, CC BY 4.0)
#            "Soviet Weapons Ammo Crate Box Animated Low Poly"
#            https://sketchfab.com/3d-models/soviet-weapons-ammo-crate-box-animated-low-poly-e8566467ba3f4dffb686a669add07b3f
#   output : /workspace/bluff-club/assets/models/soviet_ammo_crate.glb  (~0.55 MB)
#   · 3 × 4096² PNG textures re-encoded to WebP within the brief's 512–1024 px cap (iPad Safari OOM guard):
#     baseColor 1024 q86 · ORM 1024 q82 · normal 1024 q82
#   · geometry / node hierarchy (lid · locks · carbines · body) / pivot transforms / Scene animation preserved 1:1
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from compress_glb import compress

SRC = '/workspace/bluff-club-v322-assets/soviet_ammo_crate.glb'
DST = '/workspace/bluff-club/assets/models/soviet_ammo_crate.glb'

if __name__ == '__main__':
    compress(SRC, DST, max_color=1024, max_other=1024, q_color=86, q_other=82)
    print('crate size', round(os.path.getsize(DST) / 1e6, 2), 'MB')
