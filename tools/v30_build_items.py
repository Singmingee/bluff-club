#!/usr/bin/env python3
"""v3.0 ITEM SKIN asset pipeline — 11 Sketchfab CC BY item GLBs -> lightweight web GLBs.

No node/npm in this sandbox: reuses the same PIL WebP texture policy as v2.3~v2.9
(`compress_textures`: baseColor 1024px q84 · other maps 512px q82), preserving geometry / UV / materials.
Source: /workspace/bluff-club-v30-assets/items/*.glb  ->  bluff-club/assets/3d/items/*.glb
"""
import os, sys, io, json, struct
from PIL import Image

SRC = '/workspace/bluff-club-v30-assets/items'
DST = '/workspace/bluff-club/assets/3d/items'
os.makedirs(DST, exist_ok=True)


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
    # texture -> which slots use it (baseColor / other) — a texture used as baseColor anywhere is treated as color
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


def main():
    only = sys.argv[1:] if len(sys.argv) > 1 else None
    report = []
    total_src = total_dst = 0
    for fn in sorted(os.listdir(SRC)):
        if not fn.endswith('.glb'):
            continue
        if only and not any(o in fn for o in only):
            continue
        src = os.path.join(SRC, fn)
        dst = os.path.join(DST, fn)
        js, binc = load_glb(src)
        print(f'== {fn}: {os.path.getsize(src)/1e6:.2f} MB')
        js, binc = compress_textures(js, binc, 512, 256, 84, 82)
        save_glb(dst, js, binc)
        a = os.path.getsize(src) / 1e6
        b = os.path.getsize(dst) / 1e6
        report.append((fn, a, b))
        total_src += a
        total_dst += b
    print('\n--- REPORT ---')
    for n, a, b in report:
        print(f'{n:34s} {a:7.2f} MB -> {b:6.2f} MB ({100*b/a:4.1f}%)')
    if report:
        print(f'TOTAL {total_src:.2f} MB -> {total_dst:.2f} MB ({100*total_dst/total_src:.1f}%)')


if __name__ == '__main__':
    main()
