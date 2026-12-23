#!/usr/bin/env python3
"""v2.8 — cash_briefcase.glb level & axis-align bake (see plan: closed lid was skewed because the Sketchfab model is
authored tilted with an oblique, ajar lid). Result: level, square briefcase facing +Z; LID_* nodes upright & vertical
(hinge exactly along X at the base back-top edge) → runtime closed = pivot.rotation.x = +PI/2 (flush, level)."""
import json, struct, sys
import numpy as np

SRC = sys.argv[1] if len(sys.argv) > 1 else '/workspace/tmp/cash_briefcase_orig.glb'
DST = sys.argv[2] if len(sys.argv) > 2 else '/workspace/bluff-club/assets/3d/cash_briefcase.glb'
LID_MESHES = (11, 16, 20, 21)  # lid outer shell + inner lining + two latches (Layer_2 x2, Layer_6 x2)

b = open(SRC, 'rb').read()
off = 12; js = None; binc = b''
while off < len(b):
    clen, ctype = struct.unpack('<II', b[off:off + 8])
    if ctype == 0x4E4F534A: js = json.loads(b[off + 8:off + 8 + clen])
    elif ctype == 0x004E4942: binc = bytearray(b[off + 8:off + 8 + clen])
    off += 8 + clen

def read(ai, nc):
    a = js['accessors'][ai]; bv = js['bufferViews'][a['bufferView']]
    o = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
    return np.frombuffer(bytes(binc[o:o + a['count'] * nc * 4]), dtype='f4', count=a['count'] * nc).reshape(-1, nc).copy()

def write(ai, nc, data):
    a = js['accessors'][ai]; bv = js['bufferViews'][a['bufferView']]
    o = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
    binc[o:o + a['count'] * nc * 4] = np.asarray(data, dtype='f4').tobytes()

M = []
for mi, m in enumerate(js['meshes']):
    pr = m['primitives'][0]
    M.append({'mi': mi, 'pos': read(pr['attributes']['POSITION'], 3), 'nor': read(pr['attributes']['NORMAL'], 3),
              'col': read(pr['attributes']['COLOR_0'], 4)[:, :3].mean(0), 'n': len(read(pr['attributes']['POSITION'], 3)),
              'pAcc': pr['attributes']['POSITION'], 'nAcc': pr['attributes']['NORMAL']})

bills = [m for m in M if m['n'] >= 1500 and m['col'].mean() > 0.65]
coherent = bills[:14]  # 14 clean bill stacks define the true briefcase grid axes
majors, mids, nors = [], [], []
for m in coherent:
    P = m['pos'] - m['pos'].mean(0); w, v = np.linalg.eigh(P.T @ P)
    nors.append(v[:, 0]); mids.append(v[:, 1]); majors.append(v[:, 2])
def align(vecs):
    out = []
    for v in vecs:
        u = v / np.linalg.norm(v)
        if out and np.dot(u, out[0]) < 0: u = -u
        out.append(u)
    return out
A = np.mean(align(majors), axis=0); A /= np.linalg.norm(A)
B = np.mean(align(mids), axis=0); B /= np.linalg.norm(B)
Y = np.mean(align(nors), axis=0); Y /= np.linalg.norm(Y)
B = B - np.dot(B, A) * A; B /= np.linalg.norm(B)
Y = Y - np.dot(Y, A) * A - np.dot(Y, B) * B; Y /= np.linalg.norm(Y)
X, Z = B, A
if np.dot(np.cross(X, Y), Z) < 0: X = -X
R = np.vstack([X, Y, Z])
for m in M:
    m['pos'] = m['pos'] @ R.T
    m['nor'] = m['nor'] @ R.T

# --- level the LID: rotate lid meshes about X so the lid plane is exactly vertical (0 deg), hinged at its bottom edge ---
lid = np.vstack([m['pos'] for m in M if m['mi'] in LID_MESHES])
P = np.c_[lid[:, 1], np.ones(len(lid))]
coef, *_ = np.linalg.lstsq(P, lid[:, 2], rcond=None)
angle = np.arctan(coef[0])  # slope dz/dy of the lid plane
# rotate by +angle? lid direction (0,1,slope) → vertical: rotate about X by +atan(slope) when slope<0 (check sign empirically)
def rot_x(p, a):
    c, s = np.cos(a), np.sin(a)
    q = p.copy()
    q[:, 1] = p[:, 1] * c - p[:, 2] * s
    q[:, 2] = p[:, 1] * s + p[:, 2] * c
    return q
lid0 = np.vstack([m['pos'] for m in M if m['mi'] in LID_MESHES])
# pivot line: lid bottom edge (min y slice)
ymin = lid0[:, 1].min()
bottom = lid0[lid0[:, 1] < ymin + 0.001]
piv_y, piv_z = float(bottom[:, 1].mean()), float(bottom[:, 2].mean())
rel = lid0 - np.array([0, piv_y, piv_z])
best = None
for a in (abs(angle), -abs(angle)):
    test = rot_x(rel, a)
    # verticality: fit slope of z vs y
    c2, *_ = np.linalg.lstsq(np.c_[test[:, 1], np.ones(len(test))], test[:, 2], rcond=None)
    if best is None or abs(c2[0]) < best[0]: best = (abs(c2[0]), a, c2[0])
a_lid = best[1]
print('lid slope %.4f → rotate %+.3f deg (residual slope %.5f)' % (coef[0], np.degrees(a_lid), best[2]))
for m in M:
    if m['mi'] in LID_MESHES:
        m['pos'] = rot_x(m['pos'] - np.array([0, piv_y, piv_z]), a_lid) + np.array([0, piv_y, piv_z])
        m['nor'] = rot_x(m['nor'], a_lid)

# --- recenter & rescale: base (non-lid, non-bill shell) centre x/z = 0, bottom y = 0, base width = 1.0 ---
base_shell = [m for m in M if m['mi'] not in LID_MESHES and not (m['n'] >= 1500 and m['col'].mean() > 0.65)]
bp = np.vstack([m['pos'] for m in base_shell])
bmin, bmax = bp.min(0), bp.max(0)
W = bmax[0] - bmin[0]
k = 1.0 / W
shift = np.array([(bmin[0] + bmax[0]) / 2, bmin[1], (bmin[2] + bmax[2]) / 2])
for m in M:
    m['pos'] = (m['pos'] - shift) * k
# 180deg yaw so the hinge sits at the BACK (z min) and the closed lid folds FORWARD (+Z, toward the camera)
for m in M:
    m['pos'] = np.c_[-m['pos'][:, 0], m['pos'][:, 1], -m['pos'][:, 2]]
    m['nor'] = np.c_[-m['nor'][:, 0], m['nor'][:, 1], -m['nor'][:, 2]]

# canonical OPEN pose: lid vertical, bottom edge exactly at base rim top (y = Hb), lid back face flush with base back
bp = np.vstack([m['pos'] for m in base_shell])
Hb = float(bp[:, 1].max()); zBack = float(bp[:, 2].min())
lp = np.vstack([m['pos'] for m in M if m['mi'] in LID_MESHES])
dy = Hb - float(lp[:, 1].min())
dz = zBack - float(lp[:, 2].max())
for m in M:
    if m['mi'] in LID_MESHES:
        m['pos'] = m['pos'] + np.array([0.0, dy, dz])

bp = np.vstack([m['pos'] for m in base_shell])
lp = np.vstack([m['pos'] for m in M if m['mi'] in LID_MESHES])
print('BASE  x[%.3f,%.3f] y[%.3f,%.3f] z[%.3f,%.3f]' % (bp[:, 0].min(), bp[:, 0].max(), bp[:, 1].min(), bp[:, 1].max(), bp[:, 2].min(), bp[:, 2].max()))
print('LID   x[%.3f,%.3f] y[%.3f,%.3f] z[%.3f,%.3f]' % (lp[:, 0].min(), lp[:, 0].max(), lp[:, 1].min(), lp[:, 1].max(), lp[:, 2].min(), lp[:, 2].max()))
print('HINGE y_h=%.4f z_h=%.4f  (lid thickness T=%.4f, lid height=%.4f)' % (Hb, zBack, lp[:, 2].max() - lp[:, 2].min(), lp[:, 1].max() - lp[:, 1].min()))
hc = np.array([0, Hb, zBack])
closed = rot_x(lp - hc, np.pi / 2) + hc
print('CLOSED lid bounds x[%.3f,%.3f] y[%.3f,%.3f] z[%.3f,%.3f]  (base top y=%.3f, base z[%.3f,%.3f])' % (closed[:, 0].min(), closed[:, 0].max(), closed[:, 1].min(), closed[:, 1].max(), closed[:, 2].min(), closed[:, 2].max(), Hb, bp[:, 2].min(), bp[:, 2].max()))

# --- write back POSITION / NORMAL + accessor min/max ---
for m in M:
    write(m['pAcc'], 3, m['pos'])
    write(m['nAcc'], 3, m['nor'])
    a = js['accessors'][m['pAcc']]
    a['min'] = [float(x) for x in m['pos'].min(0)]
    a['max'] = [float(x) for x in m['pos'].max(0)]
# v2.8: drop the Sketchfab wrapper matrices (node0 = scale ~22.8 + rotation, node1 = diag(1,-1,-1)) — the baked
# accessor data IS the final model space now.
for nd in js['nodes']:
    if 'matrix' in nd: del nd['matrix']
    for k in ('rotation', 'scale', 'translation'):
        if k in nd: del nd[k]
# tag lid nodes so the runtime hinge rig is unambiguous
for nd in js['nodes']:
    if nd.get('mesh') in LID_MESHES:
        nd['name'] = 'LID_' + str(nd.get('name', 'mesh'))
# also tag the parent wrappers of those nodes
for i, nd in enumerate(js['nodes']):
    if 'children' in nd and any(js['nodes'][c].get('mesh') in LID_MESHES for c in nd['children']):
        nd['name'] = 'LID_' + str(nd.get('name', 'grp'))

js['buffers'][0]['byteLength'] = len(binc)
jb = json.dumps(js, separators=(',', ':'), ensure_ascii=False).encode('utf-8')
while len(jb) % 4: jb += b' '
while len(binc) % 4: binc.append(0)
total = 12 + 8 + len(jb) + 8 + len(binc)
with open(DST, 'wb') as f:
    f.write(struct.pack('<III', 0x46546C67, 2, total))
    f.write(struct.pack('<II', len(jb), 0x4E4F534A)); f.write(jb)
    f.write(struct.pack('<II', len(binc), 0x004E4942)); f.write(bytes(binc))
print('wrote', DST, '%.2f MB' % (total / 1e6))
