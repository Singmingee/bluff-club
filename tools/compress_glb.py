#!/usr/bin/env python3
"""Gentle GLB compressor: downscale embedded PNG/JPEG textures to WebP q82-85, preserve geometry/UV/materials."""
import sys, struct, json, io, os
from PIL import Image

def compress(src, dst, max_color=1024, max_other=512, q_color=84, q_other=82):
    b = open(src, 'rb').read()
    magic, ver, length = struct.unpack('<III', b[:12])
    assert magic == 0x46546C67, 'not glb'
    off = 12
    chunks = []
    while off < len(b):
        clen, ctype = struct.unpack('<II', b[off:off+8])
        chunks.append((ctype, b[off+8:off+8+clen]))
        off += 8 + clen
    jchunk = next(c for t, c in chunks if t == 0x4E4F534A)
    bchunk = next((c for t, c in chunks if t == 0x004E4942), b'')
    js = json.loads(jchunk)
    bufviews = js.get('bufferViews', [])
    images = js.get('images', [])
    # find which image is baseColor via materials
    base_imgs = set()
    for m in js.get('materials', []):
        pbr = m.get('pbrMetallicRoughness', {})
        for key in ('baseColorTexture',):
            t = pbr.get(key)
            if t and 'index' in t:
                tex = js.get('textures', [])[t['index']]
                if 'source' in tex: base_imgs.add(tex['source'])
    # extract current bufferView bytes from BIN chunk
    bv_bytes = []
    for bv in bufviews:
        o = bv.get('byteOffset', 0); l = bv.get('byteLength', 0)
        bv_bytes.append(bchunk[o:o+l])
    # encode images
    replaced = {}
    for i, im in enumerate(images):
        if 'bufferView' not in im: continue
        bi = im['bufferView']
        raw = bv_bytes[bi]
        try:
            pil = Image.open(io.BytesIO(raw))
        except Exception as e:
            print('skip image', i, e); continue
        is_color = i in base_imgs
        maxdim = max_color if is_color else max_other
        q = q_color if is_color else q_other
        w, h = pil.size
        if max(w, h) > maxdim:
            scale = maxdim / float(max(w, h))
            pil = pil.resize((max(1, int(w*scale)), max(1, int(h*scale))), Image.LANCZOS)
        if pil.mode not in ('RGB', 'RGBA'):
            pil = pil.convert('RGBA' if 'A' in pil.getbands() else 'RGB')
        out = io.BytesIO()
        pil.save(out, format='WEBP', quality=q, method=6)
        data = out.getvalue()
        im['mimeType'] = 'image/webp'
        replaced[bi] = data
        print(f'  image[{i}] {"baseColor" if is_color else "other"}: {len(raw)} -> {len(data)} bytes ({pil.size[0]}x{pil.size[1]} webp q{q})')
    # rebuild binary buffer, preserving every bufferView; replaced views get new bytes
    newbin = bytearray()
    for bi, bv in enumerate(bufviews):
        data = replaced.get(bi, bv_bytes[bi])
        while len(newbin) % 4: newbin.append(0)
        bv['byteOffset'] = len(newbin)
        bv['byteLength'] = len(data)
        newbin.extend(data)
    while len(newbin) % 4: newbin.append(0)
    js['buffers'][0]['byteLength'] = len(newbin)
    # re-serialize
    jb = json.dumps(js, separators=(',', ':'), ensure_ascii=False).encode('utf-8')
    while len(jb) % 4: jb += b' '
    total = 12 + 8 + len(jb) + 8 + len(newbin)
    with open(dst, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, total))
        f.write(struct.pack('<II', len(jb), 0x4E4F534A)); f.write(jb)
        f.write(struct.pack('<II', len(newbin), 0x004E4942)); f.write(bytes(newbin))
    print(f'{os.path.basename(src)} {len(b)/1e6:.2f} MB -> {os.path.basename(dst)} {total/1e6:.2f} MB')

if __name__ == '__main__':
    src, dst = sys.argv[1], sys.argv[2]
    mc = int(sys.argv[3]) if len(sys.argv) > 3 else 1024
    mo = int(sys.argv[4]) if len(sys.argv) > 4 else 512
    compress(src, dst, mc, mo)
