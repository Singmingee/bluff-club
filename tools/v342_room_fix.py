#!/usr/bin/env python3
"""v3.4.2 (#38311) — surgical fixes on the decimated room GLBs (no re-bake needed):

  wine_cellar: the barrel-vault tunnel carries TWO full-width wooden lintel beams (authoring artefacts of the
    scanned cellar) that cut straight through the lobby / seated camera view. Drop those beam triangles →
    one open brick vault (end wall with the door & twin windows stays as the deep backdrop).
  warehouse: the near-black baked ground sheet + the shredded `gravas` rubble piles read as "black floor with
    broken grey shards" next to the table. Remove the rubble, give the ground a tiled concrete floor (same
    colonne-beton concrete texture as the room's columns) and re-tile its UVs across the whole floor.
  bunker: geometry untouched (placement/rescale is done in scene.js ROOM_THEMES).

Reads/writes assets/rooms/*.glb in place (backup in v34-work). Pure numpy GLB edit — deterministic, no pymeshlab.
"""
import json, struct, sys, os, shutil, math
import numpy as np

ROOT = '/workspace/bluff-club'
ROOMS = f'{ROOT}/assets/rooms'
BACKUP = '/workspace/v34-work/v341_backup_rooms'
COMP = {5120: ('b', 1), 5121: ('B', 1), 5122: ('h', 2), 5123: ('H', 2), 5125: ('I', 4), 5126: ('f', 4)}
NCOMP = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


def read_glb(path):
    b = open(path, 'rb').read()
    magic, ver, length = struct.unpack('<III', b[:12])
    assert magic == 0x46546C67
    off = 12; chunks = []
    while off < len(b):
        clen, ctype = struct.unpack('<II', b[off:off + 8])
        chunks.append((ctype, b[off + 8:off + 8 + clen])); off += 8 + clen
    js = json.loads(next(c for t, c in chunks if t == 0x4E4F534A))
    binc = next((c for t, c in chunks if t == 0x004E4942), b'')
    return js, binc


def acc(js, binc, ai):
    a = js['accessors'][ai]; bv = js['bufferViews'][a['bufferView']]
    fmt, sz = COMP[a['componentType']]; n = NCOMP[a['type']]
    start = bv.get('byteOffset', 0) + a.get('byteOffset', 0); cnt = a['count']; stride = bv.get('byteStride') or n * sz
    if stride == n * sz:
        arr = np.frombuffer(binc[start:start + cnt * stride], dtype=np.dtype('<' + fmt), count=cnt * n)
    else:
        arr = np.zeros((cnt, n), dtype=np.dtype('<' + fmt))
        for i in range(cnt):
            s = start + i * stride; arr[i] = np.frombuffer(binc[s:s + n * sz], dtype=np.dtype('<' + fmt), count=n)
    return arr.reshape(cnt, n) if n > 1 else arr


class Writer:
    """Rebuild a GLB from parsed meshes — same layout as our v3.4 pipeline output (flat root → mesh nodes)."""
    def __init__(self):
        self.bin = bytearray(); self.views = []; self.accs = []; self.meshes = []; self.nodes = []

    def add_bv(self, data, target=None):
        while len(self.bin) % 4: self.bin.append(0)
        off = len(self.bin); self.bin.extend(data)
        v = {'buffer': 0, 'byteOffset': off, 'byteLength': len(data)}
        if target: v['bufferView_target'] = None
        if target: v['target'] = target
        self.views.append(v); return len(self.views) - 1

    def add_acc(self, arr, ctype, atype, target, minmax=False):
        bv = self.add_bv(arr.tobytes(), target)
        a = {'bufferView': bv, 'componentType': ctype, 'count': int(arr.shape[0]) if arr.ndim > 1 else int(arr.shape[0]), 'type': atype}
        if minmax:
            a['min'] = arr.min(0).astype(float).tolist(); a['max'] = arr.max(0).astype(float).tolist()
        self.accs.append(a); return len(self.accs) - 1

    def add_prim(self, name, pos, nrm, uv, idx, mat):
        attrs = {'POSITION': self.add_acc(pos.astype(np.float32), 5126, 'VEC3', 34962, True)}
        if nrm is not None: attrs['NORMAL'] = self.add_acc(nrm.astype(np.float32), 5126, 'VEC3', 34962)
        if uv is not None: attrs['TEXCOORD_0'] = self.add_acc(uv.astype(np.float32), 5126, 'VEC2', 34962)
        flat = idx.reshape(-1)
        if len(pos) < 65535:
            ia = flat.astype(np.uint16); ct = 5123
        else:
            ia = flat.astype(np.uint32); ct = 5125
        ia_acc = self.add_acc(ia, ct, 'SCALAR', 34963)
        pr = {'attributes': attrs, 'indices': ia_acc}
        if mat is not None: pr['material'] = mat
        mi = len(self.meshes); self.meshes.append({'name': name, 'primitives': [pr]})
        self.nodes.append({'name': name, 'mesh': mi})

    def write(self, path, materials, textures, images, samplers):
        while len(self.bin) % 4: self.bin.append(0)
        nodes_out = [{'name': 'root', 'children': list(range(1, len(self.nodes) + 1))}] + self.nodes
        out = {'asset': {'version': '2.0', 'generator': 'bluff-club v3.4.2 room surgery'},
               'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': nodes_out, 'meshes': self.meshes,
               'materials': materials, 'textures': textures, 'images': images, 'samplers': samplers,
               'accessors': self.accs, 'bufferViews': self.views, 'buffers': [{'byteLength': len(self.bin)}]}
        jb = json.dumps(out, separators=(',', ':'), ensure_ascii=False).encode('utf-8')
        while len(jb) % 4: jb += b' '
        total = 12 + 8 + len(jb) + 8 + len(self.bin)
        with open(path, 'wb') as f:
            f.write(struct.pack('<III', 0x46546C67, 2, total))
            f.write(struct.pack('<II', len(jb), 0x4E4F534A)); f.write(jb)
            f.write(struct.pack('<II', len(self.bin), 0x004E4942)); f.write(bytes(self.bin))


def copy_images(js, binc, w):
    """Copy the existing image bufferViews + textures + samplers verbatim, remapping bufferView indices."""
    images = []
    for im in js.get('images', []):
        nv = w.add_bv(0, None) if False else None
        bv = js['bufferViews'][im['bufferView']]
        raw = binc[bv.get('byteOffset', 0):bv.get('byteOffset', 0) + bv['byteLength']]
        while len(w.bin) % 4: w.bin.append(0)
        off = len(w.bin); w.bin.extend(raw)
        w.views.append({'buffer': 0, 'byteOffset': off, 'byteLength': len(raw)})
        images.append({'bufferView': len(w.views) - 1, 'mimeType': im.get('mimeType', 'image/webp')})
    return images


def parse_meshes(js, binc):
    mats = js.get('materials', [])
    out = []
    for n in js['nodes']:
        if 'mesh' not in n: continue
        m = js['meshes'][n['mesh']]
        for pr in m['primitives']:
            pos = acc(js, binc, pr['attributes']['POSITION']).astype(np.float64)
            nrm = acc(js, binc, pr['attributes']['NORMAL']).astype(np.float64) if 'NORMAL' in pr['attributes'] else None
            uv = acc(js, binc, pr['attributes']['TEXCOORD_0']).astype(np.float64) if 'TEXCOORD_0' in pr['attributes'] else None
            idx = acc(js, binc, pr['indices']).reshape(-1, 3).astype(np.int64) if 'indices' in pr else np.arange(len(pos)).reshape(-1, 3)
            out.append(dict(name=m.get('name', n.get('name', 'mesh')), pos=pos, nrm=nrm, uv=uv, idx=idx,
                            mat=pr.get('material'), matname=(mats[pr['material']].get('name', '') if pr.get('material') is not None else '')))
    return out


def world_of(pos, rotY, scale, oy, oz, ox=0.0, bounds=None):
    """scene.js _applyRoomTheme placement: rotY → scale → bbox min.y to −1.12+oy → bbox centre x/z to 0 (+ox/oz)."""
    c, s = math.cos(rotY), math.sin(rotY)
    R = np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
    P = pos @ R.T * scale
    return P


def place_offsets(P, oy, oz, ox=0.0):
    mn, mx = P.min(0), P.max(0)
    px = -(mn[0] + mx[0]) / 2 + ox; py = (-1.12 - mn[1]) + oy; pz = -(mn[2] + mx[2]) / 2 + oz
    return np.array([px, py, pz])


def backup(name):
    os.makedirs(BACKUP, exist_ok=True)
    src = f'{ROOMS}/{name}.glb'; dst = f'{BACKUP}/{name}.glb'
    if not os.path.exists(dst):
        shutil.copy2(src, dst)


# --------------------------------------------------------------------------- wine_cellar
def fix_wine_cellar():
    name = 'wine_cellar'; backup(name)
    js, binc = read_glb(f'{ROOMS}/{name}.glb')
    meshes = parse_meshes(js, binc)
    rotY, scale, oy, oz = math.pi / 2, 1.08, -0.15, 0.6
    allP = np.concatenate([world_of(m['pos'], rotY, scale, oy, oz) for m in meshes], 0)
    off = place_offsets(allP, oy, oz)
    # world-space boxes of the two cross-beams (measured from the placed mesh)
    boxes = [((-1.40, 1.40), (1.03, 1.85), (-1.60, -0.88)),   # beam B  (dealer side)
             ((-1.40, 1.40), (1.03, 1.65), (2.00, 2.72))]     # beam A  (player side)
    w = Writer()
    for m in meshes:
        Pw = world_of(m['pos'], rotY, scale, oy, oz) + off
        cent = Pw[m['idx']].mean(axis=1)
        drop = np.zeros(len(m['idx']), dtype=bool)
        for (x0, x1), (y0, y1), (z0, z1) in boxes:
            drop |= (cent[:, 0] > x0) & (cent[:, 0] < x1) & (cent[:, 1] > y0) & (cent[:, 1] < y1) & (cent[:, 2] > z0) & (cent[:, 2] < z1)
        keep = m['idx'][~drop]
        used = np.unique(keep)
        remap = -np.ones(len(m['pos']), dtype=np.int64); remap[used] = np.arange(len(used))
        pos = m['pos'][used]; nrm = m['nrm'][used] if m['nrm'] is not None else None; uv = m['uv'][used] if m['uv'] is not None else None
        idx = remap[keep]
        w.add_prim(m['name'], pos, nrm, uv, idx, m['mat'])
        print(f'  {name}: {m["name"]} tris {len(m["idx"]):6d} → {len(keep):6d} (dropped {int(drop.sum())})')
    images = copy_images(js, binc, w)
    w.write(f'{ROOMS}/{name}.glb', js['materials'], js['textures'], images, js.get('samplers', [{}]))
    print(f'[{name}] written {os.path.getsize(f"{ROOMS}/{name}.glb")/1e6:.2f} MB')


# --------------------------------------------------------------------------- warehouse
def fix_warehouse():
    name = 'warehouse'; backup(name)
    js, binc = read_glb(f'{ROOMS}/{name}.glb')
    meshes = parse_meshes(js, binc)
    rotY, scale, oy, oz = math.pi / 2, 0.52, 0.0, 0.0
    allP = np.concatenate([world_of(m['pos'], rotY, scale, oy, oz) for m in meshes if not m['name'].startswith('gravas')], 0)
    off = place_offsets(allP, oy, oz)
    mats = js['materials']
    # concrete material for the floor = clone of colonne-beton (index found by name)
    conc = next(m for m in mats if m.get('name') == 'colonne-beton')
    sol = json.loads(json.dumps(conc)); sol['name'] = 'sol-beton'
    pbr = sol.setdefault('pbrMetallicRoughness', {})
    pbr['baseColorFactor'] = [0.62, 0.62, 0.62, 1.0]
    pbr['roughnessFactor'] = 0.95; pbr['metallicFactor'] = 0.0
    sol['doubleSided'] = True
    mats_new = list(mats) + [sol]
    sol_idx = len(mats_new) - 1
    w = Writer()
    for m in meshes:
        nm = m['name']
        if nm.startswith('gravas'):
            print(f'  {name}: DROP rubble {nm} ({len(m["idx"])} tris)')
            continue
        Pw = world_of(m['pos'], rotY, scale, oy, oz) + off
        uv = m['uv']; mat = m['mat']
        if nm.startswith('material_7'):   # the baked near-black ground sheet → concrete floor
            uv = np.stack([Pw[:, 0] / 2.4, Pw[:, 2] / 2.4], axis=1)
            mat = sol_idx
            print(f'  {name}: floor {nm} re-tiled ({len(m["idx"])} tris) → sol-beton')
        w.add_prim(nm, m['pos'], m['nrm'], uv, m['idx'], mat)
    images = copy_images(js, binc, w)
    w.write(f'{ROOMS}/{name}.glb', mats_new, js['textures'], images, js.get('samplers', [{}]))
    print(f'[{name}] written {os.path.getsize(f"{ROOMS}/{name}.glb")/1e6:.2f} MB')


if __name__ == '__main__':
    which = sys.argv[1:] or ['wine_cellar', 'warehouse']
    if 'wine_cellar' in which: fix_wine_cellar()
    if 'warehouse' in which: fix_warehouse()
