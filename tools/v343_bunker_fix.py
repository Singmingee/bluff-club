#!/usr/bin/env python3
"""v3.4.3 (#38462) — underground bunker surgery.

The bunker scan is a long narrow control-room hall (raw x = 5.9 m width, raw z = 11.3 m length):
  +x wall (raw x≈2.2): armoured doors · framed poster · world map · low sideboard
  -x wall (raw x≈-3.7): control console desk · wall monitors · computer racks · TV stacks
v3.4.2 placed it diagonally (rotY 0.8, scale 0.58) so its BACK wall (z=-2.07) sat IN FRONT of the dealer
(dealer head at z=-3.05, chin down to y≈0.33 → mouth/chin clipped) and the -x wall console/TVs landed
right in front of the player camera (huge steel box covering YOU-L).

v3.4.3 squares the hall to the screen axis (ROOM_THEMES.bunker rotY=+π/2): the +x wall becomes the
backdrop behind the dealer — armoured doors (left) · framed poster · world map (right) — and the hall is
cut down to just that backdrop:
  * keep ONLY: MetalFloor (whole), Wall_1 back plane, DoorsVents doors/vents on the +x wall,
    WoodNPaper map + poster (high on the wall, raw y ≥ -0.05)
  * drop: PultNPeripherals (console desk / sideboard / end desk), TVsNshit (TV stacks / ceiling cables),
    ComputerNCam (computer racks), TvScreens (wall monitors), TrashCanMat, LightReflectd, Correspondence
    (ceiling lamp / wire loops) and every triangle above the wall top or in front of the wall plane.
Sideboard & box piles (raw y < -0.05) are removed so nothing rises behind the dealer's chin.

Run:  python3 tools/v343_bunker_fix.py [out.glb]
Without args it rewrites assets/rooms/bunker.glb (pristine v3.4.2 copy kept in /workspace/v34-work/v342_backup_rooms).
"""
import sys, os, shutil
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from v342_room_fix import read_glb, parse_meshes, Writer, copy_images

ROOT = '/workspace/bluff-club'
SRC = f'{ROOT}/assets/rooms/bunker.glb'
BACKUP = '/workspace/v34-work/v342_backup_rooms/bunker.glb'

XCUT = 1.85     # raw x: backdrop plane is x≈2.21 (world z ≈ -3.45); keep only x >= 1.85 (z <= -3.03)
YMAX = 1.74     # raw y: wall top = 1.69
ZMAX = 4.15     # raw z: beyond the map's right edge → drop right-edge clutter
DROP_MESHES = ('PultNPeripherals', 'TVsNshit', 'ComputerNCam', 'TvScreens', 'TrashCanMat',
               'LightReflectd', 'Correspondence')


def run(src_path, out):
    js, binc = read_glb(src_path)
    meshes = parse_meshes(js, binc)
    w = Writer()
    stats = []
    for m in meshes:
        nm = m['name']
        pos = m['pos']; idx = m['idx']
        cent = pos[idx].mean(axis=1)
        if nm.startswith('MetalFloor'):
            drop = np.zeros(len(idx), dtype=bool)          # tile floor kept whole
        elif nm.startswith(DROP_MESHES):
            drop = np.ones(len(idx), dtype=bool)           # console desks / TV racks / computers / monitors / clutter
        else:
            drop = (cent[:, 0] < XCUT) | (cent[:, 1] > YMAX) | (cent[:, 2] > ZMAX)
            if nm.startswith('WoodNPaper'):
                drop |= (cent[:, 1] < -0.05)               # only the wall map + framed poster (drop low boxes/papers)
        keep = idx[~drop]
        stats.append((nm, len(idx), len(keep), int(drop.sum())))
        if len(keep) == 0:
            continue
        used = np.unique(keep)
        remap = -np.ones(len(pos), dtype=np.int64); remap[used] = np.arange(len(used))
        w.add_prim(nm, pos[used], m['nrm'][used] if m['nrm'] is not None else None,
                   m['uv'][used] if m['uv'] is not None else None, remap[keep], m['mat'])
    images = copy_images(js, binc, w)
    w.write(out, js['materials'], js['textures'], images, js.get('samplers', [{}]))
    for nm, a, b, d in stats:
        print(f'  {nm:<22} {a:>6} → {b:>6} (dropped {d})')
    print(f'written {out} {os.path.getsize(out)/1e6:.2f} MB')


def main():
    argv = sys.argv[1:]
    if argv and argv[0] == 'restore':
        if os.path.exists(BACKUP):
            shutil.copy2(BACKUP, SRC); print('restored bunker.glb from backup')
        return
    if argv:
        src = BACKUP if os.path.exists(BACKUP) else SRC
        run(src, argv[0]); return
    os.makedirs(os.path.dirname(BACKUP), exist_ok=True)
    if not os.path.exists(BACKUP):
        shutil.copy2(SRC, BACKUP)
    run(BACKUP, SRC)


if __name__ == '__main__':
    main()
