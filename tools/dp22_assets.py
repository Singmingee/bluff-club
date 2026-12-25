#!/usr/bin/env python3
"""DEBT PIT v2.2 asset prep.

  kiosk_atm.glb          — 0.72 MB, geometry/UV 100% untouched → copied as-is
  abandoned_cabinet.glb  — 51.7 MB, 870-vert-class low-poly: NEVER decimate.
                           Only the 3 embedded 4096² PNG textures are resized to
                           1024 px WebP q88 (geometry / UV / node transforms kept byte-for-byte).
"""
import sys, io, os, json, struct
from PIL import Image

SRC = '/workspace/debt-pit-assets/3d'
DST = '/workspace/bluff-club/debt-pit/assets/3d'


def read_glb(path):
    b = open(path, 'rb').read()
    magic, ver, length = struct.unpack('<III', b[:12])
    assert magic == 0x46546C67, 'not glb'
    off = 12
    chunks = []
    while off < len(b):
        clen, ctype = struct.unpack('<II', b[off:off + 8])
        chunks.append((ctype, b[off + 8:off + 8 + clen]))
        off += 8 + clen
    js = json.loads(next(c for t, c in chunks if t == 0x4E4F534A))
    bin_ = next((c for t, c in chunks if t == 0x004E4942), b'')
    return js, bin_


def write_glb(path, js, bin_):
    jb = json.dumps(js, separators=(',', ':'), ensure_ascii=False).encode('utf-8')
    while len(jb) % 4:
        jb += b' '
    total = 12 + 8 + len(jb) + 8 + len(bin_)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, total))
        f.write(struct.pack('<II', len(jb), 0x4E4F534A)); f.write(jb)
        f.write(struct.pack('<II', len(bin_), 0x004E4942)); f.write(bin_)
    return total


def shrink_images(src, dst, maxdim=1024, q=88):
    js, bin_ = read_glb(src)
    bvs = js['bufferViews']
    counts = []
    for m in js.get('meshes', []):
        for p in m['primitives']:
            counts.append(js['accessors'][p['attributes']['POSITION']]['count'])
    before_verts = sum(counts)
    bv_bytes = [bin_[bv.get('byteOffset', 0): bv.get('byteOffset', 0) + bv.get('byteLength', 0)] for bv in bvs]
    replaced = {}
    for i, im in enumerate(js.get('images', [])):
        if 'bufferView' not in im:
            continue
        bi = im['bufferView']
        raw = bv_bytes[bi]
        pil = Image.open(io.BytesIO(raw))
        w, h = pil.size
        if max(w, h) > maxdim:
            sc = maxdim / float(max(w, h))
            pil = pil.resize((max(1, round(w * sc)), max(1, round(h * sc))), Image.LANCZOS)
        if pil.mode not in ('RGB', 'RGBA'):
            pil = pil.convert('RGB')
        out = io.BytesIO()
        pil.save(out, format='WEBP', quality=q, method=6)
        data = out.getvalue()
        im['mimeType'] = 'image/webp'
        replaced[bi] = data
        print(f'  image[{i}] {w}x{h} {len(raw)} B -> {pil.size[0]}x{pil.size[1]} webp q{q} {len(data)} B')
    newbin = bytearray()
    for bi, bv in enumerate(bvs):
        data = replaced.get(bi, bv_bytes[bi])
        while len(newbin) % 4:
            newbin.append(0)
        bv['byteOffset'] = len(newbin)
        bv['byteLength'] = len(data)
        newbin.extend(data)
    while len(newbin) % 4:
        newbin.append(0)
    js['buffers'][0]['byteLength'] = len(newbin)
    total = write_glb(dst, js, bytes(newbin))
    # verify geometry untouched
    js2, bin2 = read_glb(dst)
    after_verts = sum(js2['accessors'][p['attributes']['POSITION']]['count'] for m in js2['meshes'] for p in m['primitives'])
    print(f'{os.path.basename(src)}: {os.path.getsize(src)/1e6:.2f} MB -> {os.path.basename(dst)}: {total/1e6:.2f} MB | verts {before_verts} -> {after_verts} | meshes {len(js2["meshes"])} | images {len(js2["images"])}')
    return total, before_verts, after_verts


if __name__ == '__main__':
    os.makedirs(DST, exist_ok=True)
    # 1) kiosk_atm — copy as-is (UV / geometry 100% preserved)
    k_src = f'{SRC}/kiosk_atm.glb'
    k_dst = f'{DST}/kiosk_atm.glb'
    open(k_dst, 'wb').write(open(k_src, 'rb').read())
    print(f'kiosk_atm.glb copied as-is: {os.path.getsize(k_dst)/1e6:.2f} MB')
    # 2) abandoned_cabinet — texture-only shrink (1024 WebP q88), zero decimation
    tot, v0, v1 = shrink_images(f'{SRC}/abandoned_cabinet.glb', f'{DST}/abandoned_cabinet.glb', 1024, 88)
    assert v0 == v1, 'vertex count changed!'
    print('OK')
