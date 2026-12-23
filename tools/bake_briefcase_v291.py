#!/usr/bin/env python3
"""v2.9.1 — cash_briefcase_clean.glb → cash_briefcase.glb bake.

Source: briefcase_with_money_low_poly_game_ready (tech.service.allwe, CC BY 4.0, Sketchfab)
  · Top_Cash_4    = open lid (Object_11 shell + Object_9 inner organizer lining)
  · Bottom_Cash_7 = base shell + flat bill-stack quad + latches + handle

Bake output (level, square, front +Z, width = 1.0, base bottom y = 0, hinge at back):
  · BODY       base shell (+latches/handle) mesh, gunmetal material
  · CASH_BILLS flat bill quad inside the base — own material (matte paper, vivid dollar texture)
  · LID_TOP    node at the hinge pivot, rotation 0 = upright open pose → rotation.x = +PI/2 = sealed shut
               (children: LID_SHELL + LID_LINING meshes stored relative to the pivot)
  · texture: exterior aluminum atlas regions re-toned to dark gunmetal (bills / interior / chrome latch kept)
"""
import json, struct, sys
import numpy as np
from PIL import Image
import io

SRC = sys.argv[1] if len(sys.argv) > 1 else '/workspace/bluff-club-v291-assets/cash_briefcase_clean.glb'
DST = sys.argv[2] if len(sys.argv) > 2 else '/workspace/bluff-club/assets/3d/cash_briefcase.glb'

raw = open(SRC, 'rb').read()
off = 12; js = None; binc = None
while off < len(raw):
    clen, ct = struct.unpack('<II', raw[off:off + 8])
    if ct == 0x4E4F534A: js = json.loads(raw[off + 8:off + 8 + clen])
    elif ct == 0x004E4942: binc = bytearray(raw[off + 8:off + 8 + clen])
    off += 8 + clen

def nmat(n):
    if 'matrix' in n: return np.array(n['matrix'], dtype=float).reshape(4, 4).T
    M = np.eye(4)
    if 'translation' in n: M[:3, 3] = n['translation']
    return M

par = {}
for i, n in enumerate(js['nodes']):
    for c in n.get('children', []): par[c] = i
def world(i):
    M = nmat(js['nodes'][i])
    return world(par[i]) @ M if i in par else M

def acc_read(ai):
    a = js['accessors'][ai]; bv = js['bufferViews'][a['bufferView']]
    o = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
    cc = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
    dt = {5126: '<f4', 5123: '<u2', 5125: '<u4', 5121: 'u1'}[a['componentType']]
    return np.frombuffer(bytes(binc[o:o + a['count'] * cc * np.dtype(dt).itemsize]), dtype=dt, count=a['count'] * cc).reshape(-1, cc).astype(np.float64 if dt == '<f4' else np.int64 if dt != 'u1' else np.int64)

def load_node_mesh(ni):
    n = js['nodes'][ni]; m = js['meshes'][n['mesh']]; pr = m['primitives'][0]
    P = acc_read(pr['attributes']['POSITION']); N = acc_read(pr['attributes']['NORMAL']); UV = acc_read(pr['attributes']['TEXCOORD_0'])
    idx = acc_read(pr['indices']).reshape(-1).astype(np.int64)
    W = world(ni); R = W[:3, :3]
    Pw = P @ R.T + W[:3, 3]
    Nw = N @ np.linalg.inv(R).T
    Nw /= np.maximum(1e-9, np.linalg.norm(Nw, axis=1, keepdims=True))
    return {'P': Pw, 'N': Nw, 'UV': UV, 'idx': idx, 'name': n['name']}

# ---- collect the three meshes (lid: node 11 shell + node 9 lining; base: node 14) ----
lid_shell = load_node_mesh(11)
lid_lining = load_node_mesh(9)
base_all = load_node_mesh(14)

# ---- split the base's flat bill quad (4 verts, uv in the top-left bills cell) ----
def components(m):
    parent = np.arange(len(m['P']))
    def find(a):
        while parent[a] != a:
            parent[a] = parent[parent[a]]; a = parent[a]
        return a
    tri = m['idx'].reshape(-1, 3)
    for a, b, c in tri:
        ra, rb, rc = find(a), find(b), find(c)
        parent[rb] = ra; parent[rc] = ra
    return np.array([find(i) for i in range(len(m['P']))])

comp = components(base_all)
bill_roots = set()
for r in set(comp.tolist()):
    vs = np.where(comp == r)[0]
    uv = base_all['UV'][vs]
    if len(vs) <= 4 and uv[:, 1].max() < 0.30 and uv[:, 1].min() > 0.005 and uv[:, 0].max() < 0.37:
        bill_roots.add(r)
print('bill quad comps:', len(bill_roots), 'verts', [int((comp == r).sum()) for r in bill_roots])
tri = base_all['idx'].reshape(-1, 3)
bill_mask_tri = np.array([comp[t[0]] in bill_roots for t in tri])
bill_tri = tri[bill_mask_tri]
body_tri = tri[~bill_mask_tri]
bills = {'P': base_all['P'].copy(), 'N': base_all['N'].copy(), 'UV': base_all['UV'].copy(), 'idx': bill_tri.reshape(-1), 'name': 'CASH_BILLS'}
body = {'P': base_all['P'].copy(), 'N': base_all['N'].copy(), 'UV': base_all['UV'].copy(), 'idx': body_tri.reshape(-1), 'name': 'BODY'}

# ---- level the LID: the lid is authored leaning ~9 deg forward (ajar) — straighten it to vertical ----
# fit the lid lining quad's long axis (bottom edge -> top edge)
LP = lid_lining['P']
top = LP[LP[:, 1] > LP[:, 1].mean()]; bot = LP[LP[:, 1] <= LP[:, 1].mean()]
dz = top[:, 2].mean() - bot[:, 2].mean(); dy = top[:, 1].mean() - bot[:, 1].mean()
tilt = np.arctan2(dz, dy)          # forward lean (rad)
print('lid forward lean: %.3f deg' % np.degrees(tilt))
hy, hz = bot[:, 1].min(), bot[:, 2].min()
def rot_x_about(P, ang, y0, z0):
    c, s = np.cos(ang), np.sin(ang)
    y = P[:, 1] - y0; z = P[:, 2] - z0
    Q = P.copy(); Q[:, 1] = y0 + y * c - z * s; Q[:, 2] = z0 + y * s + z * c
    return Q
def rot_n(N, ang):
    c, s = np.cos(ang), np.sin(ang)
    Q = N.copy(); Q[:, 1] = N[:, 1] * c - N[:, 2] * s; Q[:, 2] = N[:, 1] * s + N[:, 2] * c
    return Q
# level: rotate by -tilt about X at hinge (hy, hz)
for L in (lid_shell, lid_lining):
    L['P'] = rot_x_about(L['P'], -tilt, hy, hz)
    L['N'] = rot_n(L['N'], -tilt)
lpxy = np.vstack([lid_shell['P'], lid_lining['P']])
print('lid leveled bounds x[%.3f,%.3f] y[%.3f,%.3f] z[%.3f,%.3f]' % (lpxy[:, 0].min(), lpxy[:, 0].max(), lpxy[:, 1].min(), lpxy[:, 1].max(), lpxy[:, 2].min(), lpxy[:, 2].max()))

# ---- base metrics ----
BP = body['P']
# main shell = largest component of the base
bcomp = components(body)
sizes = {int(r): int((bcomp == r).sum()) for r in set(bcomp.tolist())}
main_root = max(sizes, key=sizes.get)
mainP = BP[bcomp == main_root]
rim_top = float(mainP[:, 1].max())
body_front = float(mainP[:, 2].max())
body_back = float(mainP[:, 2].min())
body_x = (float(mainP[:, 0].min()), float(mainP[:, 0].max()))
print('base main shell: rim_top %.4f back %.3f front %.3f x[%.3f,%.3f]' % (rim_top, body_back, body_front, body_x[0], body_x[1]))
print('base all bounds y[%.3f,%.3f] z[%.3f,%.3f]  bills y[%.3f,%.3f]' % (BP[:, 1].min(), BP[:, 1].max(), BP[:, 2].min(), BP[:, 2].max(), bills['P'][bills['idx']][:, 1].min(), bills['P'][bills['idx']][:, 1].max()))

# ---- hinge pivot: closed (lid rotated +90 deg about X around pivot) seats on the rim and reaches the base front ----
Y0, Y1 = lpxy[:, 1].min(), lpxy[:, 1].max()
Z0, Z1 = lpxy[:, 2].min(), lpxy[:, 2].max()
targetY = rim_top + 0.0015       # closed lid bottom face: dead flush on the rim (no gap, hides bills)
targetZ = body_front + 0.004     # closed lid front edge just over the front rim
# after +90: y'' = yp + zp - z ; z'' = zp - yp + y
s1 = targetY + Z1                 # yp + zp
s2 = targetZ - Y1                 # zp - yp
zp = (s1 + s2) / 2.0
yp = s1 - zp
print('pivot y %.4f z %.4f  (lid Y0 %.4f Y1 %.4f Z0 %.4f Z1 %.4f)' % (yp, zp, Y0, Y1, Z0, Z1))

# closed check
c, s = 0.0, 1.0
closed_y = yp + zp - lpxy[:, 2]
closed_z = zp - yp + lpxy[:, 1]
print('CLOSED lid: y[%.4f,%.4f] z[%.4f,%.4f]  (base rim %.4f, bills top %.4f, front %.3f)' % (closed_y.min(), closed_y.max(), closed_z.min(), closed_z.max(), rim_top, bills['P'][bills['idx']][:, 1].max(), body_front))

# ---- normalize to canonical: x center 0, base bottom y = 0, base back z = 0, main shell width = 1.0 ----
k = 1.0 / (body_x[1] - body_x[0])
cx = (body_x[0] + body_x[1]) / 2.0
by = BP[:, 1].min()
bz = float(BP[:, 2].min())
def norm(P):
    Q = P.copy()
    Q[:, 0] = (Q[:, 0] - cx) * k
    Q[:, 1] = (Q[:, 1] - by) * k
    Q[:, 2] = (Q[:, 2] - bz) * k
    return Q
for M in (body, bills, lid_shell, lid_lining):
    M['P'] = norm(M['P'])
piv = np.array([0.0, (yp - by) * k, (zp - bz) * k])
print('scale k=%.4f pivot(norm)=%s' % (k, np.round(piv, 4)))

# lid vertices relative to the pivot
for L in (lid_shell, lid_lining):
    L['Pr'] = L['P'] - piv
final_lid = np.vstack([lid_shell['P'], lid_lining['P']])
final_body = body['P']
print('FINAL body y[%.3f,%.3f] x[%.3f,%.3f] z[%.3f,%.3f]' % (final_body[:, 1].min(), final_body[:, 1].max(), final_body[:, 0].min(), final_body[:, 0].max(), final_body[:, 2].min(), final_body[:, 2].max()))
print('FINAL lid(open) y[%.3f,%.3f] z[%.3f,%.3f]' % (final_lid[:, 1].min(), final_lid[:, 1].max(), final_lid[:, 2].min(), final_lid[:, 2].max()))

# ---- texture: dark gunmetal for the aluminum exterior regions; vivid dollar bills ----
im_bv = js['images'][0]['bufferView']
bv = js['bufferViews'][im_bv]
img_bytes = bytes(binc[bv.get('byteOffset', 0):bv.get('byteOffset', 0) + bv['byteLength']])
img = Image.open(io.BytesIO(img_bytes)).convert('RGB')
A = np.asarray(img).astype(np.float64) / 255.0
H, W = A.shape[:2]
print('texture', W, H)

def gunmetal(px):
    """px (...,3) sRGB 0..1 → dark brushed gunmetal."""
    lum = px @ np.array([0.299, 0.587, 0.114])
    # keep the brushed gradient: bright streaks stay visible but everything sits in a dark steel range
    f = 0.075 + 0.40 * np.power(np.clip(lum, 0, 1), 1.35)
    tint = np.array([0.80, 0.86, 0.95])
    out = f[..., None] * tint
    return np.clip(out, 0, 1)

# exterior aluminum panels: bottom half of the atlas (v >= 0.57 → row 584+)
y0 = int(0.568 * H) - 2
A[y0:, :, :] = gunmetal(A[y0:, :, :])
# lid ribs strip (u 0.385..0.675, v 0.105..0.205)
ry0, ry1 = int(0.100 * H), int(0.210 * H)
rx0, rx1 = int(0.380 * W), int(0.680 * W)
A[ry0:ry1, rx0:rx1, :] = gunmetal(A[ry0:ry1, rx0:rx1, :])

# dollar bills (top-left 0..0.37 × 0..0.285): crisp, greener, higher contrast — original dollar colour kept vivid
by0, by1 = 0, int(0.286 * H)
bx0, bx1 = 0, int(0.372 * W)
B = A[by0:by1, bx0:bx1, :]
lumB = B @ np.array([0.299, 0.587, 0.114])
sat = 1.10; con = 1.16
mean = lumB.mean()
B2 = (B - mean) * con + mean
lum2 = B2 @ np.array([0.299, 0.587, 0.114])
B2 = lum2[..., None] + (B2 - lum2[..., None]) * sat   # boost saturation slightly
# subtle green-cash emphasis: nudge cyan/green up, red down a hair
B2 = B2 * np.array([0.95, 1.045, 0.98])
A[by0:by1, bx0:bx1, :] = np.clip(B2, 0, 1)

out_img = Image.fromarray((np.clip(A, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGB')
png_buf = io.BytesIO(); out_img.save(png_buf, format='PNG', optimize=True)
png_bytes = png_buf.getvalue()
print('texture out bytes', len(png_bytes))
try:
    out_img.save('/workspace/tmp/v291/briefcase_tex_v291.png')
except Exception:
    pass

# ---- build the new GLB ----
bins = bytearray()
views = []; accs = []
def add_view(data, target=None):
    while len(bins) % 4: bins.append(0)
    o = len(bins); bins.extend(data)
    v = {'buffer': 0, 'byteOffset': o, 'byteLength': len(data)}
    if target: v['target'] = target
    views.append(v); return len(views) - 1
def add_acc(arr, ctype, atype, target=None, minmax=False):
    data = np.asarray(arr).tobytes()
    v = add_view(data, target)
    a = {'bufferView': v, 'componentType': ctype, 'count': int(len(arr)), 'type': atype}
    if minmax:
        a['min'] = [float(x) for x in np.asarray(arr).min(0)]
        a['max'] = [float(x) for x in np.asarray(arr).max(0)]
    accs.append(a); return len(accs) - 1

def pack_mesh(M, P, mat_index):
    aP = add_acc(P.astype('<f4'), 5126, 'VEC3', 34962, minmax=True)
    aN = add_acc(M['N'].astype('<f4'), 5126, 'VEC3', 34962)
    aU = add_acc(M['UV'].astype('<f4'), 5126, 'VEC2', 34962)
    aI = add_acc(M['idx'].astype('<u2'), 5123, 'SCALAR', 34963)
    return {'attributes': {'POSITION': aP, 'NORMAL': aN, 'TEXCOORD_0': aU}, 'indices': aI, 'material': mat_index, 'mode': 4}

# materials
img_view = add_view(png_bytes)
textures = [{'sampler': 0, 'source': 0}]
images = [{'bufferView': img_view, 'mimeType': 'image/png', 'name': 'briefcase_v291_gunmetal'}]
samplers = [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 10497, 'wrapT': 10497}]
materials = [
    {'name': 'gunmetal_shell', 'doubleSided': True, 'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicFactor': 0.35, 'roughnessFactor': 0.52}},
    {'name': 'cash_bills', 'doubleSided': True, 'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicFactor': 0.0, 'roughnessFactor': 0.9}},
    {'name': 'lid_lining', 'doubleSided': True, 'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicFactor': 0.0, 'roughnessFactor': 0.92}},
]
meshes = [
    {'name': 'BodyMesh', 'primitives': [pack_mesh(body, body['P'], 0)]},
    {'name': 'CashBillsMesh', 'primitives': [pack_mesh(bills, bills['P'], 1)]},
    {'name': 'LidShellMesh', 'primitives': [pack_mesh(lid_shell, lid_shell['Pr'], 0)]},
    {'name': 'LidLiningMesh', 'primitives': [pack_mesh(lid_lining, lid_lining['Pr'], 2)]},
]
nodes = [
    {'name': 'BriefcaseRoot', 'children': [1, 2, 3]},
    {'name': 'BODY', 'mesh': 0},
    {'name': 'CASH_BILLS', 'mesh': 1},
    {'name': 'LID_TOP', 'mesh': 2, 'children': [4], 'translation': [round(float(piv[0]), 6), round(float(piv[1]), 6), round(float(piv[2]), 6)]},
    {'name': 'LID_LINING', 'mesh': 3},
]
gltf = {
    'asset': {'version': '2.0', 'generator': 'buckshot-roulette bake_briefcase_v291',
              'extras': {'author': 'tech.service.allwe (https://sketchfab.com/tech.service.allwe)', 'license': 'CC-BY-4.0',
                          'source': 'https://sketchfab.com/3d-models/briefcase-with-money-low-poly-game-ready-8cf9e71ba4c34ddaa4157bbe929e1197',
                          'title': 'briefcase_with_money_low_poly_game_ready'}},
    'scene': 0, 'scenes': [{'name': 'Scene', 'nodes': [0]}],
    'nodes': nodes, 'meshes': meshes, 'materials': materials, 'textures': textures, 'images': images, 'samplers': samplers,
    'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': len(bins)}],
}
while len(bins) % 4: bins.append(0)
gltf['buffers'][0]['byteLength'] = len(bins)
jb = json.dumps(gltf, separators=(',', ':')).encode()
while len(jb) % 4: jb += b' '
total = 12 + 8 + len(jb) + 8 + len(bins)
out = struct.pack('<III', 0x46546C67, 2, total) + struct.pack('<II', len(jb), 0x4E4F534A) + jb + struct.pack('<II', len(bins), 0x004E4942) + bytes(bins)
open(DST, 'wb').write(out)
print('wrote', DST, len(out), 'bytes')
