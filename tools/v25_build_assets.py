#!/usr/bin/env python3
"""v2.5 asset pipeline: GLB split (gas masks) + texture WebP compression + grid decimation (cash briefcase).

No node/npm/gltf-transform available in this sandbox, so this keeps the same WebP 512~1024 q80~85
texture policy as v2.3/v2.4 `compress_glb.py`, plus a geometry grid-decimator for the 825k-tri
untextured briefcase (which has no textures to shrink).
"""
import os, sys, io, json, struct
import numpy as np
from PIL import Image

SRC = '/workspace/bluff-club-v25-assets'
DST3D = '/workspace/bluff-club/assets/3d'

COMP = {512: 'SCALAR', 5120: 'BYTE', 5121: 'UBYTE', 5122: 'SHORT', 5123: 'USHORT', 5125: 'UINT', 5126: 'FLOAT'}
NCOMP = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
DTYPE = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}


def load_glb(p):
    b = open(p, 'rb').read()
    off = 12
    js = None
    binc = b''
    while off < len(b):
        clen, ctype = struct.unpack('<II', b[off:off + 8])
        if ctype == 0x4E4F534A:
            js = json.loads(b[off + 8:off + 8 + clen])
        elif ctype == 0x004E4942:
            binc = b[off + 8:off + 8 + clen]
        off += 8 + clen
    return js, binc


def save_glb(p, js, binc):
    while len(binc) % 4:
        binc += b'\0'
    js['buffers'][0]['byteLength'] = len(binc)
    jb = json.dumps(js, separators=(',', ':'), ensure_ascii=False).encode('utf-8')
    while len(jb) % 4:
        jb += b' '
    total = 12 + 8 + len(jb) + 8 + len(binc)
    with open(p, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, total))
        f.write(struct.pack('<II', len(jb), 0x4E4F534A))
        f.write(jb)
        f.write(struct.pack('<II', len(binc), 0x004E4942))
        f.write(binc)


def read_accessor(js, binc, idx):
    a = js['accessors'][idx]
    bv = js['bufferViews'][a['bufferView']]
    dt = np.dtype(DTYPE[a['componentType']])
    nc = NCOMP[a['type']]
    start = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
    stride = bv.get('byteStride')
    count = a['count']
    if stride and stride != dt.itemsize * nc:
        out = np.zeros((count, nc), dtype=dt)
        for i in range(count):
            out[i] = np.frombuffer(binc, dtype=dt, count=nc, offset=start + i * stride)
        return out
    arr = np.frombuffer(binc, dtype=dt, count=count * nc, offset=start)
    return arr.reshape((count, nc)) if nc > 1 else arr.reshape((count,))


# ---------------- prune (split multi-mask glb) ----------------

def prune_glb(js, binc, keep_child_idx):
    """Keep the scene root chain down to keep_child_idx and its whole subtree; drop all sibling branches."""
    nodes = js['nodes']
    parent = {}
    for i, n in enumerate(nodes):
        for c in n.get('children', []):
            parent[c] = i
    keep = set()

    def add_sub(i):
        keep.add(i)
        for c in nodes[i].get('children', []):
            add_sub(c)

    add_sub(keep_child_idx)
    cur = keep_child_idx
    while cur in parent:
        cur = parent[cur]
        keep.add(cur)

    used_meshes, used_mats, used_tex, used_img, used_samp, used_acc, used_bv = [], [], [], [], [], [], []

    def mi(lst, v):
        if v not in lst:
            lst.append(v)
        return lst.index(v)

    mesh_copies = {}
    new_nodes = []

    def walk_copy(i):
        ni = len(new_nodes)
        new_nodes.append(None)
        n = dict(nodes[i])
        if 'children' in n:
            n['children'] = [walk_copy(c) for c in n['children'] if c in keep]
        if 'mesh' in n:
            m = json.loads(json.dumps(js['meshes'][n['mesh']]))
            for pr in m['primitives']:
                pr['attributes'] = {k: mi(used_acc, ai) for k, ai in pr['attributes'].items()}
                if 'indices' in pr:
                    pr['indices'] = mi(used_acc, pr['indices'])
                if 'material' in pr:
                    pr['material'] = mi(used_mats, pr['material'])
            nm = mi(used_meshes, n['mesh'])
            n['mesh'] = nm
            mesh_copies[nm] = m
        new_nodes[ni] = n
        return ni

    root_inds = [walk_copy(r) for r in js['scenes'][0]['nodes']]

    new_mats = []
    for mi_old in used_mats:
        m = json.loads(json.dumps(js['materials'][mi_old]))
        pbr = m.get('pbrMetallicRoughness', {})
        for key in ('baseColorTexture', 'metallicRoughnessTexture'):
            if key in pbr and 'index' in pbr[key]:
                pbr[key]['index'] = mi(used_tex, pbr[key]['index'])
        for key in ('normalTexture', 'occlusionTexture', 'emissiveTexture'):
            if key in m and 'index' in m[key]:
                m[key]['index'] = mi(used_tex, m[key]['index'])
        new_mats.append(m)

    new_tex = []
    for told in used_tex:
        t = dict(js['textures'][told])
        if 'source' in t:
            t['source'] = mi(used_img, t['source'])
        if 'sampler' in t:
            t['sampler'] = mi(used_samp, t['sampler'])
        new_tex.append(t)
    new_img = [dict(js['images'][i]) for i in used_img]
    new_samp = [dict(js['samplers'][i]) for i in used_samp]
    new_acc = []
    for aold in used_acc:
        a = dict(js['accessors'][aold])
        a['bufferView'] = mi(used_bv, a['bufferView'])
        new_acc.append(a)
    for im in new_img:
        if 'bufferView' in im:
            im['bufferView'] = mi(used_bv, im['bufferView'])

    new_bv = []
    newbin = bytearray()
    for bvold in used_bv:
        bv = dict(js['bufferViews'][bvold])
        data = binc[bv.get('byteOffset', 0):bv.get('byteOffset', 0) + bv['byteLength']]
        while len(newbin) % 4:
            newbin.append(0)
        bv['byteOffset'] = len(newbin)
        newbin.extend(data)
        new_bv.append(bv)

    js_out = {
        'asset': js.get('asset', {'version': '2.0'}),
        'scene': 0,
        'scenes': [{'nodes': root_inds}],
        'nodes': new_nodes,
        'meshes': [mesh_copies[i] for i in range(len(used_meshes))],
        'materials': new_mats,
        'textures': new_tex,
        'images': new_img,
        'accessors': new_acc,
        'bufferViews': new_bv,
        'buffers': [{'byteLength': len(newbin)}],
    }
    if new_samp:
        js_out['samplers'] = new_samp
    return js_out, bytes(newbin)


# ---------------- texture compression (WebP q82-85, 512~1024) ----------------

def compress_textures(js, binc, max_color=1024, max_other=512, q_color=84, q_other=82):
    bvs = js.get('bufferViews', [])
    imgs = js.get('images', [])
    base_imgs = set()
    for m in js.get('materials', []):
        pbr = m.get('pbrMetallicRoughness', {})
        for key in ('baseColorTexture',):
            t = pbr.get(key)
            if t and 'index' in t:
                tex = js.get('textures', [])[t['index']]
                if 'source' in tex:
                    base_imgs.add(tex['source'])
        if m.get('emissiveTexture') and 'index' in m['emissiveTexture']:
            tex = js['textures'][m['emissiveTexture']['index']]
            if 'source' in tex:
                base_imgs.add(tex['source'])
    bv_bytes = [binc[bv.get('byteOffset', 0):bv.get('byteOffset', 0) + bv.get('byteLength', 0)] for bv in bvs]
    replaced = {}
    for i, im in enumerate(imgs):
        if 'bufferView' not in im:
            continue
        bi = im['bufferView']
        raw = bv_bytes[bi]
        try:
            pil = Image.open(io.BytesIO(raw))
        except Exception as e:
            print('  skip image', i, e)
            continue
        is_color = i in base_imgs
        maxdim = max_color if is_color else max_other
        q = q_color if is_color else q_other
        w, h = pil.size
        if max(w, h) > maxdim:
            sc = maxdim / float(max(w, h))
            pil = pil.resize((max(1, int(w * sc)), max(1, int(h * sc))), Image.LANCZOS)
        if pil.mode not in ('RGB', 'RGBA'):
            pil = pil.convert('RGBA' if 'A' in pil.getbands() else 'RGB')
        out = io.BytesIO()
        pil.save(out, format='WEBP', quality=q, method=6)
        data = out.getvalue()
        # keep smaller of original/webp when webp would grow a small non-color map
        if not is_color and len(data) > len(raw) * 1.05 and max(w, h) <= maxdim:
            continue
        im['mimeType'] = 'image/webp'
        replaced[bi] = data
        print(f'   image[{i}] {"base" if is_color else "other"} {len(raw)//1024}KB -> {len(data)//1024}KB {pil.size[0]}x{pil.size[1]} q{q}')
    newbin = bytearray()
    for bi, bv in enumerate(bvs):
        data = replaced.get(bi, bv_bytes[bi])
        while len(newbin) % 4:
            newbin.append(0)
        bv['byteOffset'] = len(newbin)
        bv['byteLength'] = len(data)
        newbin.extend(data)
    js['buffers'][0]['byteLength'] = len(newbin)
    return js, bytes(newbin)


# ---------------- grid decimation (geometry only, preserves COLOR_0/NORMAL/POSITION) ----------------

def decimate_grid(js, binc, cells=72, keep_attrs=('POSITION', 'NORMAL', 'COLOR_0')):
    acc = js['accessors']
    bvs = js['bufferViews']
    # read all accessors lazily
    cache = {}

    def get(ai):
        if ai not in cache:
            cache[ai] = read_accessor(js, binc, ai)
        return cache[ai]

    new_acc_data = {}  # old accessor idx -> (arr, type, compType, normalized)
    for mi, mesh in enumerate(js['meshes']):
        for pi, pr in enumerate(mesh['primitives']):
            if 'indices' not in pr:
                continue
            pos = get(pr['attributes']['POSITION']).astype(np.float64)
            idx = get(pr['indices']).reshape(-1).astype(np.int64)
            idx = idx.reshape(-1, 3)
            mn = pos.min(axis=0)
            mx = pos.max(axis=0)
            ext = mx - mn
            cell = max(float(ext.max()), 1e-9) / float(cells)
            q = np.floor((pos - mn) / cell).astype(np.int64)
            # unique cells
            key = q[:, 0] * 1000003 * 1000003 + q[:, 1] * 1000003 + q[:, 2]
            uniq, inv = np.unique(key, return_inverse=True)
            nc = len(uniq)
            cnt = np.bincount(inv, minlength=nc).astype(np.float64)
            npos = np.zeros((nc, 3), np.float64)
            np.add.at(npos, inv, pos)
            npos /= cnt[:, None]
            tidx = inv[idx]
            good = (tidx[:, 0] != tidx[:, 1]) & (tidx[:, 1] != tidx[:, 2]) & (tidx[:, 0] != tidx[:, 2])
            tidx = tidx[good]
            # dedupe faces by sorted vertex set
            if len(tidx):
                sk = np.sort(tidx, axis=1)
                k2 = sk[:, 0] * nc * nc + sk[:, 1] * nc + sk[:, 2]
                _, fidx = np.unique(k2, return_index=True)
                tidx = tidx[np.sort(fidx)]
            pr['indices'] = None  # placeholder, will assign new accessor ids below
            pr['_old_idx_acc'] = pr.get('indices_old')
            new_attrs = {}
            for k in list(pr['attributes'].keys()):
                if k not in keep_attrs:
                    del pr['attributes'][k]
                    continue
                ai = pr['attributes'][k]
                a = acc[ai]
                arr = get(ai)
                if k == 'POSITION':
                    narr = npos.astype(np.float32)
                    new_attrs[k] = ('POSITION', narr, 5126, 'VEC3')
                elif k == 'NORMAL':
                    nn = np.zeros((nc, 3), np.float64)
                    np.add.at(nn, inv, arr.astype(np.float64))
                    ln = np.linalg.norm(nn, axis=1, keepdims=True)
                    ln[ln == 0] = 1
                    nn = (nn / ln).astype(np.float32)
                    new_attrs[k] = ('NORMAL', nn, 5126, 'VEC3')
                elif k == 'COLOR_0':
                    c = arr.astype(np.float64)
                    if c.ndim == 1:
                        c = c.reshape(-1, 1)
                    cn = np.zeros((nc, c.shape[1]), np.float64)
                    np.add.at(cn, inv, c)
                    cn /= cnt[:, None]
                    ct = 'VEC3' if c.shape[1] == 3 else 'VEC4'
                    if a['componentType'] == 5126:
                        narr = cn.astype(np.float32)
                        new_attrs[k] = ('COLOR_0', narr, 5126, ct)
                    else:
                        norm = a.get('normalized', False)
                        mxv = 65535.0 if a['componentType'] == 5123 else 255.0
                        narr = np.clip(cn * mxv, 0, mxv).astype(DTYPE[a['componentType']])
                        new_attrs[k] = ('COLOR_0', narr, a['componentType'], ct)
            new_attrs['__indices'] = ('INDICES', tidx.reshape(-1).astype(np.uint32), 5125, 'SCALAR')
            # store for rebuild
            pr['_dec'] = list(new_attrs.items())

    # rebuild all accessors/bufferViews cleanly
    new_acc_list = []
    new_bv_list = []
    newbin = bytearray()

    def push(arr, ctype, typ, target=None, norm_=False, compute_minmax=False):
        arr = np.ascontiguousarray(arr)
        while len(newbin) % 4:
            newbin.append(0)
        off = len(newbin)
        data = arr.tobytes()
        newbin.extend(data)
        bv = {'buffer': 0, 'byteOffset': off, 'byteLength': len(data)}
        if target:
            bv['target'] = target
        new_bv_list.append(bv)
        bv_i = len(new_bv_list) - 1
        a = {'bufferView': bv_i, 'componentType': ctype, 'count': int(len(arr)), 'type': typ}
        if norm_ and ctype != 5126:
            a['normalized'] = True
        if compute_minmax or typ == 'POSITION':
            if arr.ndim == 1:
                a['min'] = [float(arr.min())]; a['max'] = [float(arr.max())]
            else:
                a['min'] = [float(x) for x in arr.min(axis=0)]; a['max'] = [float(x) for x in arr.max(axis=0)]
        new_acc_list.append(a)
        return len(new_acc_list) - 1

    # copy non-mesh accessors/images bufferViews that are replaced later? We rebuild entirely.
    # First: record original image bytes per bufferView so compression runs after.
    img_data = {}
    for im in js.get('images', []):
        if 'bufferView' in im:
            bv = bvs[im['bufferView']]
            img_data[im['bufferView']] = binc[bv.get('byteOffset', 0):bv.get('byteOffset', 0) + bv['byteLength']]

    new_meshes = []
    for mesh in js['meshes']:
        m2 = dict(mesh)
        prims = []
        for pr in mesh['primitives']:
            if '_dec' in pr:
                p2 = {k: v for k, v in pr.items() if k not in ('_dec', 'attributes', 'indices')}
                attrs = {}
                idx_acc = None
                for k, (kind, arr, ctype, typ) in pr['_dec']:
                    if kind == 'INDICES':
                        idx_acc = push(arr, 5125, 'SCALAR', target=34963)
                    else:
                        attrs[k] = push(arr, ctype, typ, target=34962, norm_=True, compute_minmax=(k == 'POSITION'))
                p2['attributes'] = attrs
                p2['indices'] = idx_acc
                prims.append(p2)
            else:
                # untouched primitive: re-copy its accessors as-is
                p2 = dict(pr)
                attrs = {}
                for k, ai in pr['attributes'].items():
                    a = acc[ai]
                    arr = get(ai)
                    attrs[k] = push(arr, a['componentType'], a['type'], target=34962, norm_=a.get('normalized', False), compute_minmax=(k == 'POSITION'))
                p2['attributes'] = attrs
                if 'indices' in pr:
                    a = acc[pr['indices']]
                    p2['indices'] = push(get(pr['indices']).reshape(-1), a['componentType'], 'SCALAR', target=34963)
                prims.append(p2)
        m2['primitives'] = prims
        new_meshes.append(m2)

    # images -> new bufferViews
    for im in js.get('images', []):
        if 'bufferView' in im:
            data = img_data[im['bufferView']]
            while len(newbin) % 4:
                newbin.append(0)
            off = len(newbin)
            newbin.extend(data)
            new_bv_list.append({'buffer': 0, 'byteOffset': off, 'byteLength': len(data)})
            im['bufferView'] = len(new_bv_list) - 1
    js['accessors'] = new_acc_list
    js['bufferViews'] = new_bv_list
    js['meshes'] = new_meshes
    js['buffers'][0]['byteLength'] = len(newbin)
    return js, bytes(newbin)


def main():
    os.makedirs(DST3D, exist_ok=True)
    os.makedirs(DST3D + '/skins', exist_ok=True)
    report = []

    def run(name, src, dst, color=1024, other=512, qc=84, qo=82, cells=None):
        js, binc = load_glb(src)
        if cells:
            js, binc = decimate_grid(js, binc, cells=cells)
        js, binc = compress_textures(js, binc, color, other, qc, qo)
        save_glb(dst, js, binc)
        report.append((name, os.path.getsize(src) / 1e6, os.path.getsize(dst) / 1e6))
        print(f'== {name}: {os.path.getsize(src)/1e6:.2f} MB -> {os.path.getsize(dst)/1e6:.2f} MB')

    # --- GUNS (4) : textures 1024 color / 512 other, q84/82
    run('gun_winchester1887', f'{SRC}/guns/winchester_1887.glb', f'{DST3D}/skins/gun_winchester1887.glb', 1024, 512, 85, 82)
    run('gun_r870_police', f'{SRC}/guns/r870_police_magnum.glb', f'{DST3D}/skins/gun_r870_police.glb', 1024, 512, 84, 82)
    run('gun_benelli_m4', f'{SRC}/guns/benelli_m4.glb', f'{DST3D}/skins/gun_benelli_m4.glb', 1024, 512, 84, 82)
    run('gun_tactical_pump', f'{SRC}/guns/tactical_pump.glb', f'{DST3D}/skins/gun_tactical_pump.glb', 1024, 512, 84, 82)

    # --- GAS MASKS (4 split) : group nodes 2('4'), 9('3'), 16('2'), 23('1')
    js, binc = load_glb(f'{SRC}/masks/gas_masks.glb')
    for idx, tag in [(2, 'gas4'), (9, 'gas3'), (16, 'gas2'), (23, 'gas1')]:
        pjs, pb = prune_glb(js, binc, idx)
        pjs, pb = compress_textures(pjs, pb, 1024, 512, 84, 82)
        out = f'{DST3D}/skins/mask_{tag}.glb'
        save_glb(out, pjs, pb)
        print(f'== mask_{tag}: {os.path.getsize(out)/1e6:.2f} MB (pruned from {len(binc)/1e6:.1f}MB source)')

    run('mask_oni_metallic', f'{SRC}/masks/metallic_oni_mask.glb', f'{DST3D}/skins/mask_oni_metallic.glb', 1024, 512, 84, 82, cells=110)
    run('mask_oni_samurai', f'{SRC}/masks/samurai_oni_mask.glb', f'{DST3D}/skins/mask_oni_samurai.glb', 1024, 512, 84, 82)
    run('mask_hannya', f'{SRC}/masks/hannya_mask_skull.glb', f'{DST3D}/skins/mask_hannya.glb', 1024, 512, 84, 82)

    # --- ROULETTE / REVOLVER / CARDS
    run('roulette_wheel', f'{SRC}/roulette/roulette_wheel.glb', f'{DST3D}/roulette_wheel.glb', 1024, 512, 84, 82, cells=120)
    run('colt_python', f'{SRC}/revolver/colt_python_357.glb', f'{DST3D}/colt_python.glb', 1024, 512, 84, 82)
    run('playing_cards_52', f'{SRC}/cards/playing_cards_52.glb', f'{DST3D}/playing_cards_52.glb', 1024, 512, 85, 82)

    # --- CASH BRIEFCASE: no textures, 825k tris → grid decimate + strip accessor bloat
    run('cash_briefcase', f'{SRC}/cashcase/cash_briefcase.glb', f'{DST3D}/cash_briefcase.glb', 1024, 512, 84, 82, cells=40)

    print('\n--- REPORT ---')
    for n, a, b in report:
        print(f'{n:22s} {a:7.2f} MB -> {b:6.2f} MB')


if __name__ == '__main__':
    main()
