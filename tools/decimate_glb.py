#!/usr/bin/env python3
"""Vertex-clustering GLB geometry reducer (pure Python). Keeps POSITION/NORMAL/TEXCOORD_0, drops unused attrs."""
import sys, struct, json, math, os

def read_glb(path):
    b=open(path,'rb').read()
    magic,ver,length=struct.unpack('<III',b[:12]); assert magic==0x46546C67
    off=12; chunks=[]
    while off<len(b):
        clen,ctype=struct.unpack('<II',b[off:off+8]); chunks.append((ctype,b[off+8:off+8+clen])); off+=8+clen
    js=json.loads(next(c for t,c in chunks if t==0x4E4F534A))
    binc=next((c for t,c in chunks if t==0x004E4942),b'')
    return js,binc

def acc_bytes(js,binc,ai):
    a=js['accessors'][ai]; bv=js['bufferViews'][a['bufferView']]
    ct=a['componentType']; ncomp={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}[a['type']]
    size={5120:1,5121:1,5122:2,5123:2,5125:4,5126:4}[ct]
    stride=bv.get('byteStride') or ncomp*size
    start=bv.get('byteOffset',0)+a.get('byteOffset',0)
    if stride==ncomp*size:
        return binc[start:start+a['count']*stride], a
    out=bytearray()
    for i in range(a['count']):
        s=start+i*stride; out.extend(binc[s:s+ncomp*size])
    return bytes(out), a

def decode_vec(js,binc,ai,fmt,n):
    data,a=acc_bytes(js,binc,ai); cnt=a['count']
    return list(struct.unpack('<'+fmt*(cnt*n), data[:cnt*n*struct.calcsize(fmt)]))

def decode_idx(js,binc,ai):
    a=js['accessors'][ai]; data,_=acc_bytes(js,binc,ai)
    fmt={5121:'B',5123:'H',5125:'I'}[a['componentType']]
    sz=struct.calcsize(fmt)
    return list(struct.unpack('<'+fmt*a['count'], data[:a['count']*sz]))

def cluster_prim(js,binc,pr,N,target_ratio):
    pos=decode_vec(js,binc,pr['attributes']['POSITION'],'f',3)
    nv=len(pos)//3
    if nv < 60: return None
    normal=None; uv=None
    if 'NORMAL' in pr['attributes']:
        normal=decode_vec(js,binc,pr['attributes']['NORMAL'],'f',3)
    if 'TEXCOORD_0' in pr['attributes']:
        uv=decode_vec(js,binc,pr['attributes']['TEXCOORD_0'],'f',2)
    if 'indices' in pr: idx=decode_idx(js,binc,pr['indices'])
    else: idx=list(range(nv))
    # bbox
    xs=pos[0::3]; ys=pos[1::3]; zs=pos[2::3]
    minx,maxx=min(xs),max(xs); miny,maxy=min(ys),max(ys); minz,maxz=min(zs),max(zs)
    sx=max(maxx-minx,1e-6); sy=max(maxy-miny,1e-6); sz=max(maxz-minz,1e-6)
    # anisotropic-aware cell size: aim for ~nv*target_ratio clusters regardless of thin/long shapes
    maxd=max(sx,sy,sz)
    ex=max(sx,maxd*0.06); ey=max(sy,maxd*0.06); ez=max(sz,maxd*0.06)
    tgt=max(24.0, nv*target_ratio)
    cell=(ex*ey*ez/tgt)**(1.0/3.0)
    if cell<=0: cell=maxd/48.0
    # tune cell size so resulting cluster count isn't wildly off
    for _ in range(3):
        ncx=max(1,min(1400,int(math.ceil(ex/cell)))); ncy=max(1,int(math.ceil(ey/cell))); ncz=max(1,int(math.ceil(ez/cell)))
        if ncx*ncy*ncz > 400000: cell *= 1.5
        else: break
    cx=max(1,int(math.ceil(sx/cell))); cy=max(1,int(math.ceil(sy/cell))); cz=max(1,int(math.ceil(sz/cell)))
    cell_of=[0]*nv
    agg={}
    for i in range(nv):
        x,y,z=pos[3*i],pos[3*i+1],pos[3*i+2]
        ix=min(cx-1,int((x-minx)/cell)); iy=min(cy-1,int((y-miny)/cell)); iz=min(cz-1,int((z-minz)/cell))
        key=(ix,iy,iz)
        cell_of[i]=key
        a=agg.get(key)
        if a is None:
            agg[key]=[x,y,z,normal[3*i] if normal else 0,normal[3*i+1] if normal else 1,normal[3*i+2] if normal else 0,uv[2*i] if uv else 0,uv[2*i+1] if uv else 0,1]
        else:
            a[0]+=x; a[1]+=y; a[2]+=z
            if normal: a[3]+=normal[3*i]; a[4]+=normal[3*i+1]; a[5]+=normal[3*i+2]
            if uv: a[6]+=uv[2*i]; a[7]+=uv[2*i+1]
            a[8]+=1
    new_id={}; P=[]; NN=[]; U=[]
    for key,a in agg.items():
        c=a[8]; new_id[key]=len(P)//3
        P.extend([a[0]/c,a[1]/c,a[2]/c])
        nx,ny,nz=a[3],a[4],a[5]; l=math.sqrt(nx*nx+ny*ny+nz*nz) or 1.0
        NN.extend([nx/l,ny/l,nz/l])
        if uv: U.extend([a[6]/c,a[7]/c])
    NI=[]; seen=set()
    for t in range(0,len(idx)-2,3):
        a=new_id[cell_of[idx[t]]]; b=new_id[cell_of[idx[t+1]]]; c=new_id[cell_of[idx[t+2]]]
        if a==b or b==c or a==c: continue
        # avoid exact duplicate triangles
        k=tuple(sorted((a,b,c)))
        if k in seen: continue
        seen.add(k); NI.extend([a,b,c])
    if not NI: return None
    return P, NN if normal else None, U if uv else None, NI

def write_prim(js, out_views, out_bin, P, NN, U, NI, material, mode=None):
    def add_acc(arr, fmt, typ, count, target=None, minmax=False):
        data=struct.pack('<'+fmt*len(arr), *arr)
        while len(out_bin)%4: out_bin.append(0)
        off=len(out_bin); out_bin.extend(data)
        bv={'buffer':0,'byteOffset':off,'byteLength':len(data)}
        if target: bv['target']=target
        out_views.append(bv); vi=len(out_views)-1
        acc={'bufferView':vi,'componentType':5126 if fmt=='f' else 5125,'count':count,'type':typ}
        if fmt=='f' and typ=='VEC3':
            acc['min']=[min(arr[0::3]),min(arr[1::3]),min(arr[2::3])]
            acc['max']=[max(arr[0::3]),max(arr[1::3]),max(arr[2::3])]
        js['accessors'].append(acc); return len(js['accessors'])-1
    attrs={}
    attrs['POSITION']=add_acc(P,'f','VEC3',len(P)//3,34962,True)
    if NN: attrs['NORMAL']=add_acc(NN,'f','VEC3',len(NN)//3,34962)
    if U: attrs['TEXCOORD_0']=add_acc(U,'f','VEC2',len(U)//2,34962)
    ia=add_acc(NI,'I','SCALAR',len(NI),34963)
    pr={'attributes':attrs,'indices':ia}
    if material is not None: pr['material']=material
    if mode is not None: pr['mode']=mode
    return pr

def main(src,dst,target_verts=55000):
    js,binc=read_glb(src)
    old_bv=js.get('bufferViews',[])
    # preserve non-geometry bufferViews via mapping (images etc)
    mesh_bv=set()
    for m in js.get('meshes',[]):
        for pr in m.get('primitives',[]):
            for ai in list(pr.get('attributes',{}).values())+([pr['indices']] if 'indices' in pr else []):
                a=js['accessors'][ai]
                if 'bufferView' in a: mesh_bv.add(a['bufferView'])
    keep_map={}; out_views=[]; out_bin=bytearray()
    for bi,bv in enumerate(old_bv):
        if bi in mesh_bv: continue
        data=binc[bv.get('byteOffset',0):bv.get('byteOffset',0)+bv.get('byteLength',0)]
        while len(out_bin)%4: out_bin.append(0)
        nb=dict(bv); nb['byteOffset']=len(out_bin); nb['byteLength']=len(data)
        out_bin.extend(data); out_views.append(nb); keep_map[bi]=len(out_views)-1
    # remap images/accessors/extensions that refer to kept bufferViews (images only typically)
    for im in js.get('images',[]):
        if 'bufferView' in im and im['bufferView'] in keep_map: im['bufferView']=keep_map[im['bufferView']]
    # estimate vertices; decide clustering resolution adaptive per mesh
    total_old=sum(js['accessors'][pr['attributes']['POSITION']]['count'] for m in js['meshes'] for pr in m['primitives'])
    ratio=float(sys.argv[3]) if len(sys.argv)>3 else 24.0
    new_accessors=[]  # we will rebuild accessors from scratch? references in nodes use meshes -> primitives, so safe to clear accessors except animations/skins (none)
    # easier: keep old accessors list (used refs become unreachable) and append new; bufferViews appended
    new_meshes=[]
    got=0
    for m in js.get('meshes',[]):
        prims=[]
        for pr in m.get('primitives',[]):
            pos=decode_vec(js,binc,pr['attributes']['POSITION'],'f',3); nv=len(pos)//3
            res=None
            if nv>80:
                # pick N to roughly hit ratio: estimate cells via repeated tries
                best=None
                for N in (24,36,52,72,96,128,160):
                    r=cluster_prim(js,binc,pr,N,ratio)
                    if not r: continue
                    nlen=len(r[0])//3
                    if best is None or abs(nlen - nv*ratio) < abs(len(best[0])//3 - nv*ratio):
                        best=r
                    if nlen <= nv*max(ratio*0.75,0.03): break
                res=best
            if res is None:
                # keep original small prim (copy raw attrs into new buffer)
                P=pos; NN=None; U=None
                if 'NORMAL' in pr['attributes']: NN=decode_vec(js,binc,pr['attributes']['NORMAL'],'f',3)
                if 'TEXCOORD_0' in pr['attributes']: U=decode_vec(js,binc,pr['attributes']['TEXCOORD_0'],'f',2)
                NI=decode_idx(js,binc,pr['indices']) if 'indices' in pr else list(range(nv))
                res=(P,NN,U,NI)
            P,NN,U,NI=res
            if not NI: continue
            pr2=write_prim(js,out_views,out_bin,P,NN,U,NI,pr.get('material'),pr.get('mode'))
            prims.append(pr2); got+=len(P)//3
        m['primitives']=prims
    js['bufferViews']=out_views
    while len(out_bin)%4: out_bin.append(0)
    js['buffers']=[{'byteLength':len(out_bin)}]
    jb=json.dumps(js,separators=(',',':'),ensure_ascii=False).encode()
    while len(jb)%4: jb+=b' '
    total=12+8+len(jb)+8+len(out_bin)
    with open(dst,'wb') as f:
        f.write(struct.pack('<III',0x46546C67,2,total))
        f.write(struct.pack('<II',len(jb),0x4E4F534A)); f.write(jb)
        f.write(struct.pack('<II',len(out_bin),0x004E4942)); f.write(bytes(out_bin))
    print(f'{os.path.basename(src)}: {total_old} -> {got} verts, {os.path.getsize(src)/1e6:.1f} MB -> {total/1e6:.2f} MB')

if __name__=='__main__':
    main(sys.argv[1],sys.argv[2], float(sys.argv[3]) if len(sys.argv)>3 else 24.0)
