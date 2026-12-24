#!/usr/bin/env python3
"""Helper (run with LD_LIBRARY_PATH pointing at a symlinked libOpenGL) — pymeshlab quadric decimation per layer.
Outputs npz: V{i}, F{i}, U{i} per layer + layers metadata (prim index matched by signature faces/verts).
"""
import sys, json, time
import numpy as np
import pymeshlab as pm

src, out, cfg_json = sys.argv[1], sys.argv[2], sys.argv[3]
cfg = json.loads(cfg_json)
ratio = cfg['ratio']; target_faces = cfg['target_faces']
sig_list = [tuple(x) for x in cfg['signatures']]  # per kept prim: (verts, faces)

ms = pm.MeshSet()
ms.load_new_mesh(src)
n = ms.mesh_number()
# map layer → prim via (verts, faces) signature
remaining = {}
for idx, sig in enumerate(sig_list):
    remaining.setdefault(sig, []).append(idx)
layer_meta = []
todo = []
for li in range(n):
    ms.set_current_mesh(li)
    m = ms.current_mesh()
    sig = (m.vertex_number(), m.face_number())
    bucket = remaining.get(sig)
    if bucket:
        pi = bucket.pop(0)
    else:
        # nearest signature fallback
        pi = min(range(len(sig_list)), key=lambda k: abs(sig_list[k][0] - sig[0]) + abs(sig_list[k][1] - sig[1]))
    layer_meta.append({'layer': li, 'prim': pi, 'verts': sig[0], 'faces': sig[1]})
    if sig[1] > 1200:
        tf = max(120, int(round(sig[1] * ratio)))
        if tf < sig[1] * 0.92:
            todo.append((li, tf))

for li, tf in todo:
    ms.set_current_mesh(li)
    try:
        if cfg.get('weld'):
            ms.meshing_merge_close_vertices(threshold=pm.PureValue(float(cfg['weld'])))
        if cfg.get('texfilter'):
            ms.meshing_decimation_quadric_edge_collapse_with_texture(
                targetfacenum=tf, targetperc=0.0, preserveboundary=False, boundaryweight=0.3,
                optimalplacement=True, planarquadric=True, qualitythr=0.15, extratcoordw=0.05, preservenormal=False)
        else:
            ms.meshing_decimation_quadric_edge_collapse(
                targetfacenum=tf, targetperc=0.0, preserveboundary=False, boundaryweight=0.5,
                optimalplacement=True, planarquadric=True, qualitythr=0.5, preservenormal=True)
    except Exception as e:
        print('   decimate fail layer', li, str(e)[:100])

outd = {'layers': np.array(layer_meta, dtype=object)}
for li in range(n):
    ms.set_current_mesh(li)
    m = ms.current_mesh()
    V = m.vertex_matrix()
    F = m.face_matrix()
    U = m.wedge_tex_coord_matrix() if m.has_wedge_tex_coord() else np.zeros((len(F) * 3, 2))
    outd[f'V{li}'] = V.astype(np.float32)
    outd[f'F{li}'] = F.astype(np.int32)
    outd[f'U{li}'] = U.astype(np.float32)
np.savez(out, **outd)
print(f'   pymeshlab: layers {n} · decimated {len(todo)} · faces {sum(m["faces"] for m in layer_meta):,} → {sum(len(outd[f"F{i}"]) for i in range(n)):,}', flush=True)
