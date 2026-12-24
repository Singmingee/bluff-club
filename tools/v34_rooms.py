#!/usr/bin/env python3
"""v3.4 — basement room themes (warehouse / bunker / wine_cellar · all CC BY) → lightweight WebP GLBs.

Pipeline:
  1. our GLB parser extracts per-primitive arrays + world transforms + material map
  2. primitives sharing (material, world transform) are MERGED first (Sketchfab 65k-vertex chunks are
     triangle-order splits of one mesh — decimating each chunk separately shatters them)
  3. pymeshlab QUADRIC EDGE COLLAPSE decimation per merged group (texture filter for scan meshes)
  4. wedge UVs expanded to per-vertex TEXCOORD_0 (+ area-weighted normals, baked to world space)
  5. textures → WebP (512px warehouse/bunker · 1024px wine-cellar atlas); specGloss/unlit → standard PBR
  6. bunker: exterior (grass / roof / trees / exterior lights / shadows) stripped + skins/animations dropped
Output: assets/rooms/<name>.glb (~1–3 MB each)
"""
import io, json, os, struct, sys, time, subprocess
import numpy as np
from PIL import Image

ROOT = '/workspace/bluff-club'
SRC = '/workspace/bluff-club-v34-assets/rooms'
OUT = f'{ROOT}/assets/rooms'
WORK = '/workspace/v34-work'
os.makedirs(OUT, exist_ok=True); os.makedirs(WORK, exist_ok=True)

COMP = {5120: ('b', 1), 5121: ('B', 1), 5122: ('h', 2), 5123: ('H', 2), 5125: ('I', 4), 5126: ('f', 4)}
NCOMP = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


def read_glb(path):
    b = open(path, 'rb').read()
    magic, ver, length = struct.unpack('<III', b[:12])
    assert magic == 0x46546C67
    off = 12
    chunks = []
    while off < len(b):
        clen, ctype = struct.unpack('<II', b[off:off + 8])
        chunks.append((ctype, b[off + 8:off + 8 + clen]))
        off += 8 + clen
    js = json.loads(next(c for t, c in chunks if t == 0x4E4F534A))
    binc = next((c for t, c in chunks if t == 0x004E4942), b'')
    return js, binc


def acc_array(js, binc, ai):
    a = js['accessors'][ai]
    bv = js['bufferViews'][a['bufferView']]
    fmt, sz = COMP[a['componentType']]
    n = NCOMP[a['type']]
    stride = bv.get('byteStride') or (n * sz)
    start = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
    cnt = a['count']
    if stride == n * sz:
        raw = binc[start:start + cnt * stride]
        arr = np.frombuffer(raw, dtype=np.dtype('<' + fmt), count=cnt * n)
    else:
        out = np.zeros((cnt, n), dtype=np.dtype('<' + fmt))
        for i in range(cnt):
            s = start + i * stride
            out[i] = np.frombuffer(binc[s:s + n * sz], dtype=np.dtype('<' + fmt), count=n)
        arr = out.reshape(-1)
    return arr.reshape(cnt, n) if n > 1 else arr


def mat_world(js):
    nodes = js['nodes']
    parent = {}
    for i, n in enumerate(nodes):
        for c in n.get('children', []):
            parent[c] = i

    def trs(n):
        if 'matrix' in n:
            return np.array(n['matrix'], dtype=np.float64).reshape(4, 4).T
        M = np.eye(4)
        if 'scale' in n:
            M = np.diag(list(n['scale']) + [1.0]) @ M
        if 'rotation' in n:
            x, y, z, w = n['rotation']
            R = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), 0],
                          [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), 0],
                          [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y), 0],
                          [0, 0, 0, 1]], dtype=np.float64)
            M = R @ M
        if 'translation' in n:
            T = np.eye(4)
            T[:3, 3] = n['translation']
            M = T @ M
        return M

    cache = {}

    def W(i):
        if i in cache:
            return cache[i]
        M = trs(nodes[i])
        if i in parent:
            M = W(parent[i]) @ M
        cache[i] = M
        return M

    return W


def convert_material(m):
    exts = m.get('extensions') or {}
    if 'KHR_materials_pbrSpecularGlossiness' in exts:
        sg = exts.pop('KHR_materials_pbrSpecularGlossiness')
        pbr = m.get('pbrMetallicRoughness') or {}
        if 'diffuseTexture' in sg:
            pbr['baseColorTexture'] = sg['diffuseTexture']
        if 'diffuseFactor' in sg:
            pbr['baseColorFactor'] = sg['diffuseFactor']
        pbr['metallicFactor'] = 0.0
        pbr['roughnessFactor'] = max(0.6, 1.0 - float(sg.get('glossinessFactor', 1.0)) * 0.7)
        m['pbrMetallicRoughness'] = pbr
    if 'KHR_materials_unlit' in exts:
        exts.pop('KHR_materials_unlit')
        pbr = m.get('pbrMetallicRoughness') or {}
        pbr['metallicFactor'] = 0.0
        pbr['roughnessFactor'] = 0.92
        m['pbrMetallicRoughness'] = pbr
    if exts:
        m['extensions'] = exts
    else:
        m.pop('extensions', None)
    return m


def compute_normals(V, F):
    N = np.zeros_like(V, dtype=np.float64)
    if len(F) == 0:
        return np.zeros((len(V), 3), dtype=np.float32)
    a = V[F[:, 0]]; b = V[F[:, 1]]; c = V[F[:, 2]]
    fn = np.cross(b - a, c - a)
    for k in range(3):
        np.add.at(N, F[:, k], fn)
    ln = np.linalg.norm(N, axis=1, keepdims=True)
    ln[ln < 1e-12] = 1.0
    return (N / ln).astype(np.float32)


def expand_wedge(V, F, U, N):
    nf = len(F)
    vi = F.reshape(-1)
    uv = U.reshape(-1, 2).astype(np.float64)
    q = np.round(uv * 8192).astype(np.int64)
    keys = np.stack([vi.astype(np.int64), q[:, 0], q[:, 1]], axis=1)
    uniq, inv = np.unique(keys, axis=0, return_inverse=True)
    inv = inv.reshape(-1)
    nv = len(uniq)
    idx_src = uniq[:, 0]
    P = V[idx_src].astype(np.float32)
    NN = N[idx_src].astype(np.float32) if N is not None else None
    UU = np.zeros((nv, 2), dtype=np.float32)
    UU[:, 0] = (uniq[:, 1].astype(np.float64)) / 8192.0
    UU[:, 1] = (uniq[:, 2].astype(np.float64)) / 8192.0
    FF = inv.reshape(nf, 3).astype(np.uint32)
    return P, NN, UU, FF


def repair_uv(Vnew, Vold, Uold, Fold):
    """Re-derive per-vertex UV for decimated vertices from the nearest original vertex (spatial hash)."""
    nv_old = len(Vold)
    cvi = Fold.reshape(-1).astype(np.int64)
    cuv = Uold.reshape(-1, 2).astype(np.float64)
    if len(cuv) == nv_old:
        per_uv = cuv
    else:
        uniq, first = np.unique(cvi, return_index=True)
        per_uv = np.zeros((nv_old, 2), dtype=np.float64)
        per_uv[uniq] = cuv[first]
    bmin = Vold.min(0); bmax = Vold.max(0)
    cell = max(float((bmax - bmin).max()) / 140.0, 1e-6)
    ijk = np.floor((Vold - bmin) / cell).astype(np.int64)
    grid = {}
    for i in range(nv_old):
        k = (int(ijk[i, 0]), int(ijk[i, 1]), int(ijk[i, 2]))
        grid.setdefault(k, []).append(i)
    out = np.zeros((len(Vnew), 2), dtype=np.float32)
    nijk = np.floor((Vnew - bmin) / cell).astype(np.int64)
    for i in range(len(Vnew)):
        p = Vnew[i]
        best = -1; bd = 1e30
        found = False
        for r in (0, 1, 2, 4, 8, 16):
            kx, ky, kz = int(nijk[i, 0]), int(nijk[i, 1]), int(nijk[i, 2])
            for dx in range(-r, r + 1):
                for dy in range(-r, r + 1):
                    for dz in range(-r, r + 1):
                        if r > 0 and abs(dx) != r and abs(dy) != r and abs(dz) != r:
                            continue  # only the shell of the cube
                        lst = grid.get((kx + dx, ky + dy, kz + dz))
                        if not lst:
                            continue
                        for j in lst:
                            d = (Vold[j, 0] - p[0]) ** 2 + (Vold[j, 1] - p[1]) ** 2 + (Vold[j, 2] - p[2]) ** 2
                            if d < bd:
                                bd = d; best = j
                        found = True
            if found:
                break
        if best >= 0:
            out[i] = per_uv[best]
        else:
            # fallback: nearest via coarse sample
            d = ((Vold[::max(1, nv_old // 4000)] - p) ** 2).sum(1)
            best = np.argmin(d) * max(1, nv_old // 4000)
            out[i] = per_uv[best]
    return out


def write_plain_glb(path, groups):
    """Minimal GLB (geometry + UV + material index only) for pymeshlab input."""
    accs, views, binc = [], [], bytearray()

    def add_bv(data, target=None):
        while len(binc) % 4:
            binc.append(0)
        off = len(binc); binc.extend(data)
        bv = {'buffer': 0, 'byteOffset': off, 'byteLength': len(data)}
        if target:
            bv['target'] = target
        views.append(bv); return len(views) - 1

    meshes, nodes, mats = [], [{'name': 'root', 'children': []}], []
    for gi, g in enumerate(groups):
        P = g['pos'].astype(np.float32); U = g['uv'].astype(np.float32)
        F = g['idx'].reshape(-1, 3)
        attrs = {}
        vi = add_bv(P.tobytes(), 34962)
        accs.append({'bufferView': vi, 'componentType': 5126, 'count': len(P), 'type': 'VEC3', 'min': P.min(0).astype(float).tolist(), 'max': P.max(0).astype(float).tolist()})
        attrs['POSITION'] = len(accs) - 1
        vi = add_bv(U.tobytes(), 34962)
        accs.append({'bufferView': vi, 'componentType': 5126, 'count': len(U), 'type': 'VEC2'})
        attrs['TEXCOORD_0'] = len(accs) - 1
        flat = F.reshape(-1)
        ia = flat.astype(np.uint32)
        vi = add_bv(ia.tobytes(), 34963)
        accs.append({'bufferView': vi, 'componentType': 5125, 'count': len(flat), 'type': 'SCALAR'})
        meshes.append({'name': f'g{gi}', 'primitives': [{'attributes': attrs, 'indices': len(accs) - 1, 'material': 0}]})
        nodes.append({'name': f'g{gi}', 'mesh': gi})
        nodes[0]['children'].append(len(nodes) - 1)
    mats.append({'name': 'room', 'doubleSided': True, 'pbrMetallicRoughness': {'baseColorFactor': [1, 1, 1, 1], 'baseColorTexture': {'index': 0}}})
    # tiny dummy texture so pymeshlab treats every face as textured (enables the texture-aware quadric filter)
    buf = io.BytesIO()
    Image.new('RGB', (4, 4), (128, 128, 128)).save(buf, 'PNG')
    tvi = add_bv(buf.getvalue())
    images = [{'bufferView': tvi, 'mimeType': 'image/png'}]
    textures = [{'source': 0, 'sampler': 0}]
    samplers = [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 10497, 'wrapT': 10497}]
    while len(binc) % 4:
        binc.append(0)
    js = {'asset': {'version': '2.0'}, 'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': nodes, 'meshes': meshes,
          'materials': mats, 'textures': textures, 'images': images, 'samplers': samplers,
          'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': len(binc)}]}
    jb = json.dumps(js, separators=(',', ':')).encode()
    while len(jb) % 4:
        jb += b' '
    total = 12 + 8 + len(jb) + 8 + len(binc)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, total))
        f.write(struct.pack('<II', len(jb), 0x4E4F534A)); f.write(jb)
        f.write(struct.pack('<II', len(binc), 0x004E4942)); f.write(bytes(binc))


BUNKER_EXCLUDE_MATS = {'GrassTransp', 'FloorGrass', 'Roof', 'TreeMat', 'LightNTransparency', 'ACUnitNSafe', 'Shadows'}
ROOM_CFG = {
    'warehouse':   dict(src='warehouse.glb',   target_faces=38000, tex_max=512,  q=82, exclude_mats=set(), texfilter=False, repair_uv=True, weld=0.0005),
    'bunker':      dict(src='bunker.glb',      target_faces=22000, tex_max=512,  q=80, exclude_mats=BUNKER_EXCLUDE_MATS, texfilter=False, repair_uv=True, weld=0.002),
    'wine_cellar': dict(src='wine_cellar.glb', target_faces=40000, tex_max=1024, q=86, exclude_mats=set(), texfilter=False, repair_uv=True, weld=0.0005),
}


def build(name, cfg):
    t0 = time.time()
    js, binc = read_glb(f"{SRC}/{cfg['src']}")
    W = mat_world(js)
    mats = js.get('materials', [])

    # ---- collect primitives & merge groups by (material, world matrix) ----
    groups = {}
    total_faces = 0
    for mi, m in enumerate(js.get('meshes', [])):
        ni = next((i for i, n in enumerate(js['nodes']) if n.get('mesh') == mi), None)
        M = W(ni) if ni is not None else np.eye(4)
        for pr in m.get('primitives', []):
            mat_idx = pr.get('material')
            mname = mats[mat_idx].get('name', '') if mat_idx is not None and mat_idx < len(mats) else ''
            if mname in cfg['exclude_mats']:
                continue
            pos = acc_array(js, binc, pr['attributes']['POSITION']).astype(np.float64)
            uv = acc_array(js, binc, pr['attributes']['TEXCOORD_0']).astype(np.float64) if 'TEXCOORD_0' in pr['attributes'] else np.zeros((len(pos), 2))
            idx = acc_array(js, binc, pr['indices']).reshape(-1, 3).astype(np.int64) if 'indices' in pr else np.arange(len(pos), dtype=np.int64).reshape(-1, 3)
            key = mat_idx  # merge every primitive of the same material (world space) → few draw calls
            g = groups.get(key)
            if g is None:
                g = groups[key] = dict(mat=mat_idx, M=M, mname=mname, pos=[], uv=[], idx=[], offset=0.0, bbox=np.array([1e9] * 3))
            # pre-transform positions to world so merging happens in world space (same M for group anyway)
            Pw = pos @ M[:3, :3].T + M[:3, 3]
            g['pos'].append(Pw); g['uv'].append(uv); g['idx'].append(idx + g['offset'])
            g['offset'] += len(Pw)
            g['bbox'] = np.minimum(g['bbox'], Pw.min(0))
            total_faces += len(idx)
    glist = list(groups.values())
    for g in glist:
        for k in ('pos', 'uv', 'idx'):
            g[k] = np.concatenate(g[k], axis=0)
    # merge smaller groups that are still large & same material & same bbox region? (keep as is)

    # ---- temp GLB → pymeshlab quadric decimation ----
    tmp_glb = f'{WORK}/{name}_merged.glb'
    write_plain_glb(tmp_glb, glist)
    libdir = f'{WORK}/lib'
    if not os.path.exists(f'{libdir}/libOpenGL.so.0'):
        os.symlink('/lib/x86_64-linux-gnu/libGL.so.1', f'{libdir}/libOpenGL.so.0')
    env = dict(os.environ); env['LD_LIBRARY_PATH'] = libdir + ':' + env.get('LD_LIBRARY_PATH', '')
    work_npz = f'{WORK}/{name}_dec.npz'
    ratio = min(1.0, cfg['target_faces'] / max(1, total_faces))
    helper = os.path.join(os.path.dirname(__file__), 'v34_room_decimate.py')
    cfg_json = json.dumps({'ratio': ratio, 'target_faces': cfg['target_faces'], 'signatures': [[len(g['pos']), len(g['idx'])] for g in glist], 'texfilter': bool(cfg.get('texfilter')), 'weld': cfg.get('weld', 0)})
    r = subprocess.run([sys.executable, helper, tmp_glb, work_npz, cfg_json], env=env, capture_output=True, text=True)
    print((r.stdout or '').strip())
    if r.returncode != 0:
        print(r.stderr[-1500:]); raise SystemExit('decimation helper failed')
    npz = np.load(work_npz, allow_pickle=True)
    layers = npz['layers']
    print(f'   [{name}] prims→groups {len(glist)} · faces {total_faces:,} → ratio {ratio:.3f} · {time.time()-t0:.1f}s', flush=True)

    # ---- assemble final GLB (world-space baked geometry) ----
    out_accessors, out_views, out_bin = [], [], bytearray()

    def add_bv(data, target=None):
        while len(out_bin) % 4:
            out_bin.append(0)
        off = len(out_bin); out_bin.extend(data)
        bv = {'buffer': 0, 'byteOffset': off, 'byteLength': len(data)}
        if target:
            bv['target'] = target
        out_views.append(bv); return len(out_views) - 1

    used_mat_ids = sorted({g['mat'] for g in glist if g['mat'] is not None})
    mat_remap = {old: i for i, old in enumerate(used_mat_ids)}
    now_mats = []
    for old_mi in used_mat_ids:
        m = json.loads(json.dumps(mats[old_mi]))
        now_mats.append(convert_material(m))
    tex_out, img_out, tex_map, img_map = [], [], {}, {}
    src_images = js.get('images', []); src_tex = js.get('textures', [])

    def map_tex(ti, is_color):
        if ti is None:
            return None
        if ti in tex_map:
            return tex_map[ti]
        t = src_tex[ti]; si = t.get('source'); ni = None
        if si is not None and si < len(src_images):
            im = src_images[si]
            if im.get('bufferView') is not None:
                if si in img_map:
                    ni = img_map[si]
                else:
                    bv = js['bufferViews'][im['bufferView']]
                    raw = binc[bv.get('byteOffset', 0):bv.get('byteOffset', 0) + bv.get('byteLength', 0)]
                    try:
                        pil = Image.open(io.BytesIO(raw))
                        if pil.mode not in ('RGB', 'RGBA'):
                            pil = pil.convert('RGBA' if 'A' in pil.getbands() else 'RGB')
                        mx = cfg['tex_max'] if is_color else max(256, cfg['tex_max'] // 2)
                        if max(pil.size) > mx:
                            sc = mx / float(max(pil.size))
                            pil = pil.resize((max(1, int(pil.size[0] * sc)), max(1, int(pil.size[1] * sc))), Image.LANCZOS)
                        buf = io.BytesIO()
                        pil.save(buf, 'WEBP', quality=cfg['q'] if is_color else max(60, cfg['q'] - 8), method=6)
                        data = buf.getvalue()
                        vi = add_bv(data)
                        img_out.append({'bufferView': vi, 'mimeType': 'image/webp'})
                        ni = len(img_out) - 1; img_map[si] = ni
                    except Exception as e:
                        print('   img skip', si, str(e)[:80])
        nt = {'sampler': t.get('sampler', 0)} if 'sampler' in t else {}
        if ni is not None:
            nt['source'] = ni
        tex_out.append(nt); tex_map[ti] = len(tex_out) - 1
        return tex_map[ti]

    for m in now_mats:
        pbr = m.get('pbrMetallicRoughness')
        if pbr:
            if 'baseColorTexture' in pbr:
                pbr['baseColorTexture']['index'] = map_tex(pbr['baseColorTexture'].get('index'), True)
            if 'metallicRoughnessTexture' in pbr:
                pbr['metallicRoughnessTexture']['index'] = map_tex(pbr['metallicRoughnessTexture'].get('index'), False)
        for key, is_col in (('normalTexture', False), ('occlusionTexture', False), ('emissiveTexture', True)):
            if key in m and m[key].get('index') is not None:
                m[key]['index'] = map_tex(m[key].get('index'), is_col)

    meshes_out, nodes_out = [], []
    got_verts = 0; got_faces = 0
    for li, lay in enumerate(layers):
        meta = lay if isinstance(lay, dict) else lay.item()
        V = npz[f'V{li}'].astype(np.float64)
        F = npz[f'F{li}'].astype(np.int64)
        U = npz[f'U{li}'].astype(np.float64)
        G = glist[int(meta['prim'])]
        N = compute_normals(V, F)
        if cfg.get('repair_uv'):
            # noTex quadric collapses across UV seams → rebuild per-vertex UV from the nearest original vertex
            Uv = repair_uv(V, G['pos'], G['uv'], G['idx']).astype(np.float64)
            U = Uv[F.reshape(-1)]
        P, NN, UU, FF = expand_wedge(V, F, U, N)
        if len(FF) == 0 or len(P) == 0:
            continue
        attrs = {}
        vi = add_bv(P.tobytes(), 34962)
        out_accessors.append({'bufferView': vi, 'componentType': 5126, 'count': len(P), 'type': 'VEC3',
                              'min': P.min(0).astype(float).tolist(), 'max': P.max(0).astype(float).tolist()})
        attrs['POSITION'] = len(out_accessors) - 1
        vi = add_bv(NN.tobytes(), 34962)
        out_accessors.append({'bufferView': vi, 'componentType': 5126, 'count': len(NN), 'type': 'VEC3'})
        attrs['NORMAL'] = len(out_accessors) - 1
        vi = add_bv(UU.tobytes(), 34962)
        out_accessors.append({'bufferView': vi, 'componentType': 5126, 'count': len(UU), 'type': 'VEC2'})
        attrs['TEXCOORD_0'] = len(out_accessors) - 1
        flat = FF.reshape(-1)
        if len(P) < 65535:
            ia = flat.astype(np.uint16); ct = 5123
        else:
            ia = flat.astype(np.uint32); ct = 5125
        vi = add_bv(ia.tobytes(), 34963)
        out_accessors.append({'bufferView': vi, 'componentType': ct, 'count': len(flat), 'type': 'SCALAR'})
        pr = {'attributes': attrs, 'indices': len(out_accessors) - 1}
        if G['mat'] is not None:
            pr['material'] = mat_remap[G['mat']]
        mi_out = len(meshes_out)
        meshes_out.append({'name': f'{G["mname"]}_{li}', 'primitives': [pr]})
        nodes_out.append({'name': f'{G["mname"]}_{li}', 'mesh': mi_out})
        got_verts += len(P); got_faces += len(FF)

    while len(out_bin) % 4:
        out_bin.append(0)
    nodes_out = [{'name': name, 'children': list(range(1, len(nodes_out) + 1))}] + nodes_out
    out = {
        'asset': {'version': '2.0', 'generator': 'bluff-club v3.4 room pipeline (merged + pymeshlab quadric)'},
        'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': nodes_out, 'meshes': meshes_out,
        'materials': now_mats, 'textures': tex_out, 'images': img_out,
        'samplers': js.get('samplers', [{}]) or [{}],
        'accessors': out_accessors, 'bufferViews': out_views, 'buffers': [{'byteLength': len(out_bin)}],
    }
    jb = json.dumps(out, separators=(',', ':'), ensure_ascii=False).encode('utf-8')
    while len(jb) % 4:
        jb += b' '
    total = 12 + 8 + len(jb) + 8 + len(out_bin)
    dst = f'{OUT}/{name}.glb'
    with open(dst, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, total))
        f.write(struct.pack('<II', len(jb), 0x4E4F534A)); f.write(jb)
        f.write(struct.pack('<II', len(out_bin), 0x004E4942)); f.write(bytes(out_bin))
    print(f'[{name}] {os.path.getsize(SRC + "/" + cfg["src"]) / 1e6:6.1f} MB → {total / 1e6:5.2f} MB · faces {total_faces:,} → {got_faces:,} ({100 * got_faces / max(1, total_faces):.1f}%) · '
          f'verts {got_verts:,} · groups {len(meshes_out)} · mats {len(now_mats)} · imgs {len(img_out)} · {time.time() - t0:.1f}s', flush=True)


if __name__ == '__main__':
    names = sys.argv[1:] or ['warehouse', 'bunker', 'wine_cellar']
    for nm in names:
        build(nm, ROOM_CFG[nm])
