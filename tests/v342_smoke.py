# v3.4.2 quick smoke — lobby + solo + shop load with zero console/page errors (cloud account + room changes)
import os, time, json, threading, http.server, socketserver, functools
from playwright.sync_api import sync_playwright
ROOT='/workspace/bluff-club'; PORT=9393
CHROME='/workspace/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell'
ENV=dict(os.environ); ENV['LD_LIBRARY_PATH']='/workspace/.local/chrome-deps/usr/lib/x86_64-linux-gnu:'+ENV.get('LD_LIBRARY_PATH','')
ARGS=['--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox','--disable-dev-shm-usage','--autoplay-policy=no-user-gesture-required','--disable-gpu-watchdog']
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
socketserver.ThreadingTCPServer.allow_reuse_address=True
httpd=socketserver.ThreadingTCPServer(('127.0.0.1',PORT),functools.partial(Q,directory=ROOT)); threading.Thread(target=httpd.serve_forever,daemon=True).start()
BASE=f'http://127.0.0.1:{PORT}/'
owned={'title':['rookie','deadeye'],'finish':['gunmetal'],'crt':['emerald'],'mask':['gas_black'],'gunmodel':['base','tactical_pump'],'cardskin':['classic'],'emote':['basic'],'itemskin':['saw_rusted'],'theme':['fluorescent','bloodmoon','warehouse','bunker','wine_cellar']}
eq={'title':'deadeye','finish':'gunmetal','crt':'emerald','mask':'gas_black','gunmodel':'tactical_pump','cardskin':'classic','emote':'basic','itemskin':{'saw':'saw_rusted'}}
prof={'nickname':'승민','username':'Singmingee','chips':777777,'bestChips':9999,'streak':0,'bestStreak':0,'lastDaily':None,'lastBailout':0,'muted':True,'wildOn':True,'difficulty':'normal','pace':'normal','ante':250,'tableTier':'normal','diffCleared':{'easy':True,'normal':True,'hard':True},'history':[],'stats':{},'lbMe':{'net':0,'wins':0,'played':0},'bank':0,'bankLog':[],'minigame':{'day':None,'used':0},'lastRoomPass':'','dailyChallenge':{'lastDay':None,'totalClears':0,'lastReward':0},'shop':{'owned':owned,'equipped':eq},'settings':{'autoOpenCrate':False,'roomTheme':'basement','lightMood':'tungsten'},'jackpot':{'lastFree':None,'tickets':{'spin':0,'skin':0,'discount':0,'minigame':0},'lossStreak':0,'totalSpins':0,'bestWin':0,'lastResult':None},'updatedAt':123}
acc={'singmingee':{'norm':'singmingee','username':'Singmingee','salt':'x','hash':'y','createdAt':1,'updatedAt':1,'isAdmin':False,'profile':prof}}
SEED=("localStorage.clear();localStorage.setItem('bluffclub.accounts.v1',JSON.stringify("+json.dumps(acc)+"));localStorage.setItem('bluffclub.session.v1',JSON.stringify({norm:'singmingee'}));localStorage.setItem('bluffclub.whatsnew.shown.v1','v3.4.2');localStorage.setItem('bluffclub.update.dismissed.v1','v3.4.2');window.__BLUFF_QA__={skippedGlide:true,speed:1,dtMax:0.3,noCloudPush:true};")
res={}
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=CHROME,args=ARGS,env=ENV)
    ctx=b.new_context(viewport={'width':1024,'height':768},device_scale_factor=1); pg=ctx.new_page(); pg.set_default_timeout(40000); errs=[]
    pg.on('pageerror', lambda e: errs.append('PAGEERR '+str(e)[:200]) if 'WebGL' not in str(e) else None)
    pg.on('console', lambda m: errs.append('CON '+m.text[:180]) if (m.type=='error' and 'WebGL context' not in m.text and 'Failed to load resource' not in m.text) else None)
    pg.add_init_script(SEED)
    pg.goto(BASE+'?net=local#/lobby', wait_until='domcontentloaded')
    t0=time.time(); ok=None
    while time.time()-t0<60:
        ok=pg.evaluate("() => { const s=window.__BS_SCENES__ && window.__BS_SCENES__.at(-1); if(!s||!s.ready) return null; const i=s.qaInfo(); return i.room ? i.room : null; }")
        if ok: break
        time.sleep(0.15)
    res['lobby_room']=ok; res['lobby_errors']=errs[:3]; errs.clear()
    # auth modal text + version label
    res['version']=pg.evaluate("() => { try { return { label: document.title, stored: localStorage.getItem('bluffclub.whatsnew.shown.v1') }; } catch(_){ return null; } }")
    # shop theme section + thumbnail fetch status
    pg.evaluate("() => { location.hash = '#/shop'; }")
    t0=time.time()
    while time.time()-t0<25:
        if pg.evaluate("() => !!document.querySelector('.shop-section[data-cat=\"theme\"]')"): break
        time.sleep(0.1)
    pg.evaluate("() => { const sec=document.querySelector('.shop-section[data-cat=\"theme\"]'); if (sec) sec.scrollIntoView(); }")
    time.sleep(1.2)
    imgs=pg.evaluate("() => Array.from(document.querySelectorAll('.shop-section[data-cat=\"theme\"] img.shop-thumb')).map(i => ({ src: i.getAttribute('src'), w: i.naturalWidth, h: i.naturalHeight, ok: i.complete && i.naturalWidth > 0 }))")
    res['shop_thumbs']=imgs
    res['shop_errors']=errs[:3]; errs.clear()
    # solo 3D (basement default) boots clean
    pg.goto(BASE+'?net=local#/buckshot?ante=250&instant=1', wait_until='domcontentloaded')
    t0=time.time(); sr=None
    while time.time()-t0<90:
        sr=pg.evaluate("() => { const v=window.__bluff.getView(); if(!v||!v.debug) return null; const d=v.debug(); return (d.scene3d && d.scene3d.ready && d.scene3d.info && d.scene3d.info.room && d.scene3d.info.room.active) ? d.scene3d.info.room : null; }")
        if sr: break
        time.sleep(0.15)
    res['solo_room']=sr; res['solo_errors']=errs[:3]
    b.close()
print(json.dumps(res, ensure_ascii=False, indent=1)[:3000])
