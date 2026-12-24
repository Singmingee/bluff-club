#!/usr/bin/env python3
"""v3.4 — compress slot_machine.glb (doomsentinel · Vintage Slot Machine · CC BY) textures to 1024px WebP.
Keeps geometry/UV/materials intact. Output: assets/3d/slot_machine.glb
"""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from compress_glb import compress

SRC = '/workspace/bluff-club-v34-assets/slot_machine.glb'
DST = '/workspace/bluff-club/assets/3d/slot_machine.glb'

if __name__ == '__main__':
    compress(SRC, DST, max_color=1024, max_other=1024, q_color=88, q_other=86)
