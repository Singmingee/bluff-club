# v3.4.2 #38311 — room fix verification: warehouse / wine_cellar / bunker × lobby + solo(reveal SHELL RACK + seated)
# Each view is captured in its own fresh page (one screenshot per page → no swiftshader context-loss artifacts).
import os, time, json, threading, http.server, socketserver, functools
from playwright.sync_api import sync_playwright
from PIL import Image
import numpy as np
ROOT='/workspace/bluff-club'; PORT=int(os.environ.get('PORT','9380')); OUT=f'{ROOT}/screenshots/v342'; os.makedirs(OUT, exist_ok=True)
ROOMS=os.environ.get('ROOMS','warehouse,wine_cellar,bunker').split(',')
CHROME='/workspace/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell'
ENV=dict(os.environ); ENV['LD_LIBRARY_PATH']='/workspace/.local/chrome-deps/usr/lib/x86_64-linux-gnu:'+ENV.get('LD_LIBRARY_PATH','')
ARGS=['--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox','--disable-dev-shm-usage','--autoplay-policy=no-user-gesture-required','--disable-gpu-watchdog']
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
socketserver.ThreadingTCPServer.allow_reuse_address=True
httpd=socketserver.ThreadingTCPServer(('127.0.0.1',PORT),functools.partial(Q,directory=ROOT)); threading.Thread(target=httpd.serve_forever,daemon=True).start()
BASE=f'http://127.0.0.1:{PORT}/'
def seed_js(room, auto_crate=False):
    owned={'title':['rookie','deadeye'],'finish':['gunmetal'],'crt':['emerald'],'mask':['gas_black'],'gunmodel':['base','tactical_pump'],'cardskin':['classic'],'emote':['basic'],'itemskin':['saw_rusted'],'theme':['fluorescent','bloodmoon','warehouse','bunker','wine_cellar']}
    eq={'title':'deadeye','finish':'gunmetal','crt':'emerald','mask':'gas_black','gunmodel':'tactical_pump','cardskin':'classic','emote':'basic','itemskin':{'saw':'saw_rusted'}}
    prof={'nickname':'승민','username':'Singmingee','chips':777777,'bestChips':9999,'streak':0,'bestStreak':0,'lastDaily':None,'lastBailout':0,'muted':True,'wildOn':True,'difficulty':'normal','pace':'normal','ante':250,'tableTier':'normal','diffCleared':{'easy':True,'normal':True,'hard':True},'history':[],'stats':{},'lbMe':{'net':0,'wins':0,'played':0},'bank':0,'bankLog':[],'minigame':{'day':None,'used':0},'lastRoomPass':'','dailyChallenge':{'lastDay':None,'totalClears':0,'lastReward':0},'shop':{'owned':owned,'equipped':eq},'settings':{'autoOpenCrate':auto_crate,'roomTheme':room,'lightMood':'tungsten'},'jackpot':{'lastFree':None,'tickets':{'spin':0,'skin':0,'discount':0,'minigame':0},'lossStreak':0,'totalSpins':0,'bestWin':0,'lastResult':None},'updatedAt':123}
    acc={'singmingee':{'norm':'singmingee','username':'Singmingee','salt':'x','hash':'y','createdAt':1,'updatedAt':1,'isAdmin':False,'profile':prof}}
    return ("localStorage.clear();localStorage.setItem('bluffclub.accounts.v1',JSON.stringify("+json.dumps(acc)+"));localStorage.setItem('bluffclub.session.v1',JSON.stringify({norm:'singmingee'}));localStorage.setItem('bluffclub.whatsnew.shown.v1','v3.4.2');localStorage.setItem('bluffclub.update.dismissed.v1','v3.4.2');window.__BLUFF_QA__={skippedGlide:true,speed:1,dtMax:0.3,noCloudPush:true};")
QA="(c) => window.__bluff.getView().qaState(Object.assign({ round:2, maxHp:4, hp:{player:3,dealer:2}, phase:'player', turn:'player', busy:false, tension:false, turnTimer:null, toolsThisTurn:0, shells:['L','B','L','B'], remaining:{live:2,blank:2}, comp:{live:2,blank:2}, items:{magnifier:1,saw:1,drink:1,charge:1}, itemSlots:['magnifier','saw','drink','charge',null,null,null,null], ditems:{cuffs:1,phone:1}, dealerSlots:['cuffs','phone',null,null,null,null,null,null] }, c||{}))"
def wait(pg, e, t=60, every=0.08, arg=None):
    t0=time.time(); last=None
    while time.time()-t0<t:
        try:
            last=pg.evaluate(e, arg) if arg is not None else pg.evaluate(e)
            if last: return last
        except Exception as ex: last='ERR '+str(ex)[:120]
        time.sleep(every)
    return last
def shot(pg, path):
    for _ in range(4):
        try: pg.screenshot(path=path, timeout=60000); return True
        except Exception: time.sleep(0.8)
    return False
def meanpx(path):
    return float(np.asarray(Image.open(path).convert('RGB')).astype(int)[100:700,50:970].mean())
RES={}
def newpage(b, room, auto_crate=False):
    ctx=b.new_context(viewport={'width':1024,'height':768},device_scale_factor=1)
    pg=ctx.new_page(); pg.set_default_timeout(40000); errs=[]
    pg.on('pageerror', lambda e: errs.append(str(e)[:160]) if 'WebGL' not in str(e) else None)
    pg.on('console', lambda m: errs.append(m.text[:150]) if (m.type=='error' and 'WebGL context' not in m.text and 'Failed to load resource' not in m.text and 'CONTEXT_LOST' not in m.text) else None)
    pg.add_init_script(seed_js(room, auto_crate))
    return ctx, pg, errs
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=CHROME,args=ARGS,env=ENV)
    for room in ROOMS:
        # ---- 1) lobby ----
        ctx,pg,errs=newpage(b, room)
        pg.goto(BASE+'?net=local#/lobby', wait_until='domcontentloaded')
        st=wait(pg, "(r) => { const s=window.__BS_SCENES__ && window.__BS_SCENES__.at(-1); if(!s||!s.ready) return null; const i=s.qaInfo(); return (i.room.active===r && i.mood==='tungsten') ? i : null; }", 60, 0.1, room)
        wait(pg, "() => { const s=window.__BS_SCENES__ && window.__BS_SCENES__.at(-1); return (s && s.time > 1.6) ? true : null; }", 10, 0.1)
        name=f'v342_{room}_lobby.png'; shot(pg, f'{OUT}/{name}')
        RES[f'{room}_lobby']={'ok':bool(st),'mean':round(meanpx(f'{OUT}/{name}'),1),'errors':errs[:3],'shot':name}
        pg.close(); ctx.close()
        # ---- 2) solo SHELL RACK reveal (natural deal reveal, one shot) ----
        got=False
        for attempt in range(2):
            ctx,pg,errs=newpage(b, room)
            pg.goto(BASE+'?net=local#/buckshot?ante=250&instant=1', wait_until='domcontentloaded')
            wait(pg, "() => { const v=window.__bluff.getView(); if(!v||!v.debug) return null; const d=v.debug(); return (d.scene3d && d.scene3d.ready) ? true : null; }", 90, 0.1)
            ok=wait(pg, "() => { const s=window.__BS_SCENES__ && window.__BS_SCENES__.at(-1); if(!s||!s.qaInfo) return null; const q=s.qaInfo(); if(!q.room || q.room.active!=='%s') return null; if(!s.reveal || !s.reveal.active || s.reveal.racked || s.reveal.loaded>0) return null; return true; }" % room, 25, 0.04)
            if ok:
                time.sleep(0.55)
                name=f'v342_{room}_solo.png'; shot(pg, f'{OUT}/{name}')
                m=meanpx(f'{OUT}/{name}')
                if m>20: got=True
                pg.close(); ctx.close()
                if got: break
            else:
                pg.close(); ctx.close()
        RES[f'{room}_solo']={'reveal':got,'mean':round(m if ok else 0,1),'errors':errs[:3],'shot':f'v342_{room}_solo.png'}
        # ---- 3) solo seated play view (auto crate ON → reaches player turn without clicks) ----
        for attempt in range(2):
            ctx,pg,errs=newpage(b, room, auto_crate=True)
            pg.goto(BASE+'?net=local#/buckshot?ante=250&instant=1', wait_until='domcontentloaded')
            wait(pg, "() => { const v=window.__bluff.getView(); if(!v||!v.debug) return null; const d=v.debug(); return (d.scene3d && d.scene3d.ready) ? true : null; }", 90, 0.1)
            wait(pg, "() => { const s=window.__BS_SCENES__ && window.__BS_SCENES__.at(-1); if(!s||!s.reveal||!s.reveal.active) return null; return true; }", 25, 0.05)
            # wait for the auto-open crate flow to finish → player turn
            ready=wait(pg, "() => { const d=window.__bluff.getView().debug(); return (d.phase==='player' && !d.busy && !d.drawing && !d.crateWaiting && d.shells.length>0) ? true : null; }", 45, 0.15)
            if not ready:
                # fallback: click the crate hint if it shows
                for _ in range(80):
                    pg.evaluate("() => { const el=document.querySelector('#bs3dSubtitle.crate-hint'); if (el) el.click(); }")
                    if pg.evaluate("() => { const d=window.__bluff.getView().debug(); return (d.phase==='player' && !d.busy && !d.drawing && d.shells.length>0) ? true : null; }"): break
                    time.sleep(0.3)
            seated=False; cam=None
            for att in range(60):
                if att % 4 == 0: pg.evaluate(QA, {'aim':None,'aimSelect':False})
                time.sleep(0.25)
                cam=pg.evaluate("() => { const s=window.__BS_SCENES__.at(-1); return s.camera ? [s.camera.position.x, s.camera.position.y, s.camera.position.z] : null; }")
                if cam and abs(cam[0])<0.05 and abs(cam[1]-0.92)<0.03 and abs(cam[2]-2.62)<0.08: seated=True; break
            seg=[]
            for k in range(3):
                pg.evaluate(QA, {'aim':None,'aimSelect':False}); time.sleep(0.9)
                name=f'v342_{room}_seat.png'; shot(pg, f'{OUT}/{name}')
                arr=np.asarray(Image.open(f'{OUT}/{name}').convert('RGB')).astype(int)
                reg=arr[430:560,330:640]; fg=float(reg[:,:,1].mean()); seg.append(round(fg,1))
                if fg>85: break   # felt grid overlay + CRT canvas textures alive
                pg.evaluate("() => { const s=window.__BS_SCENES__.at(-1); try { s.gridOverlay.material.map.needsUpdate=true; if (s.rackDecal) s.rackDecal.material.map.needsUpdate=true; if (s.monitorTex) s.monitorTex.needsUpdate=true; } catch(_){} }")
            # verify the felt grid overlay + CRT canvas textures are alive (mean green pixel of table area > 0 check)
            alive=pg.evaluate("() => { const s=window.__BS_SCENES__.at(-1); const g=s.gridOverlay; return { gridVis: !!(g&&g.visible), gridMap: !!(g&&g.material&&g.material.map&&g.material.map.image&&g.material.map.image.width), rackDecal: !!(s.rackDecal&&s.rackDecal.material.map&&s.rackDecal.material.map.image), ctxLost: !!(s.renderer.getContext() && s.renderer.getContext().isContextLost && s.renderer.getContext().isContextLost()) }; }")
            RES[f'{room}_seat']={'cam':cam,'seated':seated,'mean':seg[-1],'tries':seg,'alive':alive,'errors':errs[:3],'shot':f'v342_{room}_seat.png'}
            pg.close(); ctx.close()
            if seg[-1]>25: break
        print(room, 'lobby', RES[f'{room}_lobby']['ok'], 'solo', RES[f'{room}_solo']['reveal'], RES[f'{room}_solo']['mean'], 'seat', RES[f'{room}_seat']['mean'], RES[f'{room}_seat']['seated'], RES[f'{room}_seat']['alive'], RES[f'{room}_seat']['errors'], flush=True)
    b.close()
json.dump(RES, open(f'{ROOT}/tests/results/v342_maps.json','w',encoding='utf-8'), ensure_ascii=False, indent=1)
