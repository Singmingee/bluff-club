#!/usr/bin/env python3
"""v3.5 (#39042) — surgical removal of the STATIC brown lever baked into slot_machine.glb.

The CC BY "Vintage Slot Machine" model ships with its own non-animated lever (arm + round hub + base)
protruding from the right side. Our jackpot view adds an articulated steel lever (jackpot.js
_buildLever · LEVER_PIVOT), so two levers overlapped in the render.

The static lever is its own disconnected 166-triangle island (all vertices exclusive — zero shared
vertices with the cabinet, so removing it leaves no hole/tear in the body). We replace those
triangle indices with degenerate zero-area triangles (i,i,i): the index buffer / accessor layout
stays byte-identical, nothing renders for them, and the rest of the mesh (positions/normals/UVs/
textures) is untouched.

Usage:
  python3 tools/v35_slot_lever_fix.py [--src PATH] [--dst PATH] [--dry]
"""
import sys, os, argparse
sys.path.insert(0, '/workspace/.pylibs')
from pygltflib import GLTF2
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEF_SRC = os.path.join(ROOT, 'assets/3d/slot_machine.glb')
MODEL_SCALE = 2.35 / 774.95
MACHINE_Y = 1.2


def quat_to_mat(q):
    x, y, z, w = q
    return np.array([
        [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
        [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
        [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)],
    ])


def node_mat(n):
    if n.matrix is not None:
        return np.array(n.matrix, dtype=np.float64).reshape(4, 4).T
    M = np.eye(4)
    R = quat_to_mat(n.rotation) if n.rotation else np.eye(3)
    S = np.diag(n.scale) if n.scale else np.eye(3)
    M[:3, :3] = R @ S
    M[:3, 3] = n.translation or [0, 0, 0]
    return M


def acc_view(g, blob, ai):
    a = g.accessors[ai]
    bv = g.bufferViews[a.bufferView]
    off = (bv.byteOffset or 0) + (a.byteOffset or 0)
    nc = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a.type]
    dt = {5121: np.uint8, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}[a.componentType]
    return np.frombuffer(blob, dtype=dt, count=a.count * nc, offset=off).reshape(-1, nc) if nc > 1 else np.frombuffer(blob, dtype=dt, count=a.count, offset=off)


def find_lever_tris(g, blob):
    prim = g.meshes[0].primitives[0]
    pos = acc_view(g, blob, prim.attributes.POSITION).astype(np.float64)
    idx = acc_view(g, blob, prim.indices).reshape(-1, 3).astype(np.int64)
    # world transform of the mesh node chain (Sketchfab_model → … → Object_6)
    Mw = np.eye(4)
    chain = [0]
    while chain:
        ni = chain.pop(0)
        n = g.nodes[ni]
        Mw = Mw @ node_mat(n)
        chain = list(n.children or []) + chain if len(g.nodes) == 7 else chain
    # simple chain 0→1→…→6 (this GLB is a single linear hierarchy)
    if len(g.nodes) == 7:
        Mw = np.eye(4)
        for i in range(7):
            Mw = Mw @ node_mat(g.nodes[i])
    w = (Mw[:3, :3] @ pos.T).T + Mw[:3, 3]
    w = w * MODEL_SCALE
    w[:, 1] += MACHINE_Y
    # weld vertices by rounded position → connected islands
    parent = list(range(len(pos)))

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    def union(a, b):
        ra, rb = find(a), find(b)
        if ra != rb:
            parent[rb] = ra

    seen = {}
    for i, v in enumerate(pos):
        k = tuple(np.round(v, 2))
        if k in seen:
            union(i, seen[k])
        else:
            seen[k] = i
    for t in idx:
        union(t[0], t[1])
        union(t[1], t[2])
    comp = np.array([find(t[0]) for t in idx])
    tc = w[idx].mean(1)
    sel = np.zeros(len(idx), bool)
    for root in set(comp.tolist()):
        m = comp == root
        c = tc[m].mean(0)
        # the static lever: right of the cabinet side wall (x>0.55) and above the hub base (y>0.8)
        if c[0] > 0.55 and c[1] > 0.8:
            sel |= m
    return idx, sel, tc


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--src', default=DEF_SRC)
    ap.add_argument('--dst', default=DEF_SRC)
    ap.add_argument('--dry', action='store_true')
    a = ap.parse_args()
    g = GLTF2().load(a.src)
    blob = bytearray(g.binary_blob())
    idx, sel, tc = find_lever_tris(g, blob)
    print(f'source: {a.src}')
    print(f'triangles total {len(idx)} · static lever {int(sel.sum())} · remaining {len(idx) - int(sel.sum())}')
    if sel.sum():
        print('lever bbox world x[%.3f,%.3f] y[%.3f,%.3f] z[%.3f,%.3f]' % (
            tc[sel, 0].min(), tc[sel, 0].max(), tc[sel, 1].min(), tc[sel, 1].max(), tc[sel, 2].min(), tc[sel, 2].max()))
    if a.dry:
        return
    # rewrite index accessor in place: degenerate (i,i,i) for the removed triangles
    prim = g.meshes[0].primitives[0]
    acc = g.accessors[prim.indices]
    bv = g.bufferViews[acc.bufferView]
    off = (bv.byteOffset or 0) + (acc.byteOffset or 0)
    nc = 1
    dtype = {5121: np.uint8, 5123: np.uint16, 5125: np.uint32}[acc.componentType]
    arr = np.frombuffer(blob, dtype=dtype, count=acc.count, offset=off).copy().reshape(-1, 3)
    arr[sel] = arr[sel][:, :1]  # (i,i,i) → zero-area degenerate
    blob[off:off + arr.nbytes] = arr.tobytes()
    g.set_binary_blob(bytes(blob))
    g.save(a.dst)
    print(f'saved → {a.dst} ({os.path.getsize(a.dst)} bytes) · removed {int(sel.sum())} lever triangles (degenerate)')


if __name__ == '__main__':
    main()
