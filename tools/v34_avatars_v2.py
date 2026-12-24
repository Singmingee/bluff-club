import os, sys, time, json, threading, http.server, socketserver, functools
import numpy as np
from PIL import Image, ImageFilter, ImageEnhance
from playwright.sync_api import sync_playwright

ROOT='/workspace'; PORT=9364
OUT='/workspace/v34-work/avatars_v2'; os.makedirs(OUT, exist_ok=True)
DEST='/workspace/bluff-club/assets/avatars'
CHROME='/workspace/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell'
ENV=dict(os.environ); ENV['LD_LIBRARY_PATH']='/workspace/.local/chrome-deps/usr/lib/x86_64-linux-gnu:'+ENV.get('LD_LIBRARY_PATH','')
ARGS=['--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox','--disable-dev-shm-usage','--disable-gpu-watchdog']
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
    def handle(self):
        try: super().handle()
        except Exception: pass
socketserver.ThreadingTCPServer.allow_reuse_address=True
httpd=socketserver.ThreadingTCPServer(('127.0.0.1',PORT),functools.partial(Q,directory=ROOT))
threading.Thread(target=httpd.serve_forever,daemon=True).start()
BASE=f'http://127.0.0.1:{PORT}'

# name, glb, only, mat, yaw, pitch, startZoom
JOBS=[
 ('av_futuristic_helmet','futuristic_helmet.glb',-1,'helmet',0.0,0.0,0.0,0.75),
 ('av_mech_droid','mech_droid.glb',-1,'',0.0,0.0,0.0,0.80),
 ('av_venetian_mask','venetian_mask.glb',-1,'obsidian',0.0,0.0,0.55,0.90),
]+[(f'av_kitsune_{i+1:02d}','kitsune_set10.glb',i,'',0.0,0.0,0.0,0.90) for i in range(10)]

TARGET=0.82   # subject max dimension fills 82% of the frame (78~86% spec)
TARGETS={'av_venetian_mask':0.845}
SIZE=512

def alpha_bbox(im, thr=12):
    a=np.asarray(im)[:,:,3]
    ys,xs=np.where(a>thr)
    if len(xs)==0: return None
    return (int(xs.min()),int(ys.min()),int(xs.max())+1,int(ys.max())+1)

def render_raw(pg, glb, only, mat, yaw, pitch, roll, zoom, size=1024):
    pg.set_viewport_size({'width':size,'height':size})
    url=f"{BASE}/bluff-club/tests/v34_avatar_render.html?glb=/bluff-club-v34-assets/avatars/{glb}&only={only}&mat={mat}&yaw={yaw}&pitch={pitch}&roll={roll}&zoom={zoom}&nobg=1&t={int(time.time()*1000)}"
    pg.goto(url, wait_until='domcontentloaded')
    t0=time.time(); st=None
    while time.time()-t0<120:
        st=pg.evaluate("() => window.__READY ? window.__DIMS : (window.__ERR ? {err: window.__ERR} : null)")
        if st: break
        time.sleep(0.2)
    time.sleep(0.35)
    raw=f'{OUT}/_raw.png'
    pg.screenshot(path=raw, omit_background=True)
    return Image.open(raw).convert('RGBA'), st

def radial_bg(S=SIZE):
    y,x=np.mgrid[0:S,0:S].astype(np.float32)
    cx,cy=S*0.5,S*0.46
    r=np.sqrt((x-cx)**2+(y-cy)**2)/(S*0.62)
    r=np.clip(r,0,1)
    stops=[(0.0,(44,52,68)),(0.42,(28,34,46)),(0.78,(14,17,24)),(1.0,(8,10,15))]
    out=np.zeros((S,S,3),dtype=np.float32)
    for i in range(len(stops)-1):
        p0,c0=stops[i]; p1,c1=stops[i+1]
        m=(r>=p0)&(r<=p1)
        t=((r-p0)/(p1-p0+1e-6))[...,None]
        col=np.array(c0,dtype=np.float32)*(1-t)+np.array(c1,dtype=np.float32)*t
        out[m]=col[m]
    return out

BG=radial_bg()

def enhance(subject_rgba, bright=1.0, contrast=1.0, gamma=1.0, sat=1.0, rim=(150,180,255), rim_str=0.0, glow=0.0):
    """subject_rgba: RGBA numpy float (h,w,4) on 512 canvas."""
    rgb=subject_rgba[:,:,:3].copy(); a=subject_rgba[:,:,3].copy()
    amask=a/255.0
    # gamma / brightness / contrast on premultiplied-safe rgb (subject pixels only)
    x=np.clip(rgb/255.0,0,1)
    if gamma!=1.0: x=np.power(x,1.0/gamma)
    x=np.clip((x*bright-0.0),0,1)
    if contrast!=1.0: x=np.clip(0.5+(x-0.5)*contrast,0,1)
    if sat!=1.0:
        lum=(x[...,0]*0.299+x[...,1]*0.587+x[...,2]*0.114)[...,None]
        x=np.clip(lum+(x-lum)*sat,0,1)
    out=x*255.0
    # soft outer glow halo behind subject (cool slate), helps dark silhouettes separate from bg
    if glow>0:
        m=Image.fromarray((amask*255).astype(np.uint8))
        halo=np.asarray(m.filter(ImageFilter.GaussianBlur(18))).astype(np.float32)/255.0
        out=out+halo[...,None]*np.array(rim,dtype=np.float32)*glow
        out=np.clip(out,0,255)
    # rim light: inner edge highlight (alpha minus eroded alpha), blurred
    if rim_str>0:
        m=Image.fromarray((amask*255).astype(np.uint8))
        er=np.asarray(m.filter(ImageFilter.MinFilter(9))).astype(np.float32)/255.0
        edge=np.clip(amask-er,0,1)
        edge=np.asarray(Image.fromarray((edge*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(3))).astype(np.float32)/255.0
        out=out+edge[...,None]*np.array(rim,dtype=np.float32)*rim_str
        out=np.clip(out,0,255)
    return out, amask

# per-avatar grading: (bright, contrast, gamma, sat, rim_str, glow)
GRADE={
 'av_futuristic_helmet': (1.30,1.12,1.10,1.05, 0.28, 0.10),
 'av_mech_droid':        (1.08,1.06,1.04,1.06, 0.18, 0.07),
 'av_venetian_mask':     (1.58,1.18,1.24,1.10, 0.36, 0.17),
 'av_kitsune_02':        (1.32,1.10,1.12,1.06, 0.22, 0.09),
 'av_kitsune_04':        (1.18,1.07,1.06,1.06, 0.18, 0.07),
 'av_kitsune_07':        (1.36,1.10,1.12,1.06, 0.22, 0.09),
 'av_kitsune_08':        (1.30,1.12,1.10,1.10, 0.24, 0.10),
 'av_kitsune_05':        (1.12,1.05,1.04,1.02, 0.16, 0.06),
 'av_kitsune_09':        (1.10,1.05,1.04,1.02, 0.16, 0.06),
}

def compose(raw_rgba, name):
    bb=alpha_bbox(raw_rgba, 10)
    x0,y0,x1,y1=bb
    crop=raw_rgba.crop((x0,y0,x1,y1))
    bw,bh=crop.size
    scale=(TARGET*SIZE)/max(bw,bh)
    nw,nh=max(1,round(bw*scale)),max(1,round(bh*scale))
    crop=crop.resize((nw,nh),Image.LANCZOS)
    canvas=np.zeros((SIZE,SIZE,4),dtype=np.float32)
    ox=(SIZE-nw)//2; oy=(SIZE-nh)//2
    # slight upward bias so the mask/face reads centered in circular frames
    oy=max(0,oy-4)
    arr=np.asarray(crop).astype(np.float32)
    canvas[oy:oy+nh, ox:ox+nw]=arr
    g=GRADE.get(name,(1.0,1.0,1.0,1.0,0.14,0.05))
    out,amask=enhance(canvas, bright=g[0], contrast=g[1], gamma=g[2], sat=g[3], rim_str=g[4], glow=g[5])
    bg=BG.copy()
    final=bg*(1-amask[...,None])+out*amask[...,None]
    im=Image.fromarray(np.clip(final,0,255).astype(np.uint8))
    return im, bb, (nw,nh)

if __name__=='__main__':
    names=sys.argv[1:]
    results={}
    with sync_playwright() as p:
        b=p.chromium.launch(executable_path=CHROME,args=ARGS,env=ENV)
        ctx=b.new_context(viewport={'width':1024,'height':1024})
        pg=ctx.new_page(); pg.set_default_timeout(30000)
        for (name,glb,only,mat,yaw,pitch,roll,z0) in JOBS:
            if names and name not in names: continue
            zoom=z0; tgt=TARGETS.get(name,TARGET)
            for it in range(5):
                raw,st=render_raw(pg,glb,only,mat,yaw,pitch,roll,zoom)
                bb=alpha_bbox(raw,10)
                if not bb: print(name,'NO ALPHA',st); break
                x0,y0,x1,y1=bb
                # clipped at the viewport edge → step back a bit
                if x0<=2 or y0<=2 or x1>=1021 or y1>=1021:
                    zoom=float(np.clip(zoom*1.10, 0.2, 2.2)); continue
                frac=max(x1-x0, y1-y0)/1024.0
                if (tgt*0.96)<=frac<=0.86: break
                zoom=float(np.clip(zoom*(frac/tgt), 0.2, 2.2))
            raw.save(f'{OUT}/{name}_raw.png')
            im,bb,sz=compose(raw,name)
            out=f'{OUT}/{name}.webp'
            im.save(out,'WEBP',quality=90,method=6)
            # luminance stats of subject region
            a=np.asarray(raw)[:,:,3]; rgb=np.asarray(im).astype(float)
            lum=(rgb[...,0]*.299+rgb[...,1]*.587+rgb[...,2]*.114)
            results[name]={'zoom':round(zoom,3),'frac':round(max(bb[2]-bb[0],bb[3]-bb[1])/1024.0,3),'size':sz,'meanLum':round(float(lum.mean()),1)}
            print(name, results[name], flush=True)
        b.close()
    json.dump(results, open(f'{OUT}/_results.json','w'), indent=1)
