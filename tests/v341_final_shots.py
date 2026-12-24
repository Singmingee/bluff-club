# v3.4.1 — final visual verification captures (same seed/composition as the before baseline)
import os, time, json, threading, http.server, socketserver, functools
from playwright.sync_api import sync_playwright
from PIL import Image, ImageChops
ROOT='/workspace/bluff-club'; PORT=9351; OUT=f'{ROOT}/screenshots/v341'
CHROME='/workspace/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell'
ENV=dict(os.environ); ENV['LD_LIBRARY_PATH']='/workspace/.local/chrome-deps/usr/lib/x86_64-linux-gnu:'+ENV.get('LD_LIBRARY_PATH','')
ARGS=['--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox','--disable-dev-shm-usage','--autoplay-policy=no-user-gesture-required','--disable-gpu-watchdog']
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
socketserver.ThreadingTCPServer.allow_reuse_address=True
httpd=socketserver.ThreadingTCPServer(('127.0.0.1',PORT),functools.partial(Q,directory=ROOT)); threading.Thread(target=httpd.serve_forever,daemon=True).start()
BASE=f'http://127.0.0.1:{PORT}/'
def seed_js(owned_theme=None, chips=777777):
    owned={'title':['rookie','deadeye','jx_777','ch_volley','legend'],'finish':['gunmetal','gold'],'crt':['emerald'],'mask':['gas_black','hannya'],'gunmodel':['base','tactical_pump'],'cardskin':['classic'],'emote':['basic'],'itemskin':['pill_rx','saw_rusted']}
    if owned_theme is not None: owned['theme']=owned_theme
    eq={'title':'deadeye','finish':'gunmetal','crt':'emerald','mask':'gas_black','gunmodel':'tactical_pump','cardskin':'classic','emote':'basic','itemskin':{'saw':'saw_rusted'}}
    prof={'nickname':'승민','username':'Singmingee','chips':chips,'bestChips':9999,'streak':0,'bestStreak':0,'lastDaily':None,'lastBailout':0,'muted':True,'wildOn':True,'difficulty':'normal','pace':'normal','ante':250,'tableTier':'normal','diffCleared':{'easy':True,'normal':True,'hard':True},'history':[],'stats':{},'lbMe':{'net':0,'wins':0,'played':0},'bank':0,'bankLog':[],'minigame':{'day':None,'used':0},'lastRoomPass':'','dailyChallenge':{'lastDay':None,'totalClears':0,'lastReward':0},'shop':{'owned':owned,'equipped':eq},'settings':{'autoOpenCrate':False,'roomTheme':'basement','lightMood':'tungsten'},'jackpot':{'lastFree':None,'tickets':{'spin':1,'skin':1,'discount':1,'minigame':1},'lossStreak':0,'totalSpins':0,'bestWin':0,'lastResult':None},'updatedAt':123}
    acc={'singmingee':{'norm':'singmingee','username':'Singmingee','salt':'x','hash':'y','createdAt':1,'updatedAt':1,'isAdmin':False,'profile':prof}}
    return ("localStorage.clear();localStorage.setItem('bluffclub.accounts.v1',JSON.stringify("+json.dumps(acc)+"));localStorage.setItem('bluffclub.session.v1',JSON.stringify({norm:'singmingee'}));localStorage.setItem('bluffclub.whatsnew.shown.v1','v3.4.1');localStorage.setItem('bluffclub.update.dismissed.v1','v3.4.1');window.__BLUFF_QA__={skippedGlide:true,speed:1,dtMax:0.3,noCloudPush:true};")
def wait(pg, e, t=60, every=0.1, arg=None):
    t0=time.time(); last=None
    while time.time()-t0<t:
        try:
            last=pg.evaluate(e, arg) if arg is not None else pg.evaluate(e)
            if last: return last
        except Exception as ex: last='ERR '+str(ex)[:100]
        time.sleep(every)
    return None
def shot(pg, name):
    for _ in range(4):
        try: pg.screenshot(path=f'{OUT}/{name}', timeout=60000); print('shot', name, flush=True); return
        except Exception: time.sleep(0.8)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=CHROME,args=ARGS,env=ENV)
    ctx=b.new_context(viewport={'width':1024,'height':768},device_scale_factor=1); pg=ctx.new_page(); pg.set_default_timeout(35000)
    pg.add_init_script(seed_js()); pg.goto(BASE+'?net=local#/lobby', wait_until='domcontentloaded')
    wait(pg, "() => { const s=window.__BS_SCENES__ && window.__BS_SCENES__.at(-1); return (s && s.ready && s.mode==='home') ? true : null; }", 60)
    time.sleep(1.0)
    shot(pg, 'v341_after_lobby.png')
    pg.evaluate("() => { location.hash='#/jackpot'; }")
    wait(pg, "() => { const v=window.__bluff.getView(); if(!v||!v.debug) return false; const d=v.debug(); return d.screen==='jackpot' && d.scene3d && d.scene3d.ready; }", 45); time.sleep(0.8)
    shot(pg, 'v341_after_jackpot_1024x768.png')
    pg.evaluate("() => { location.hash='#/collection'; }")
    wait(pg, "() => { const v=window.__bluff.getView(); if(!v||!v.debug) return false; const d=v.debug(); return d.screen==='collection' && d.scene3d && d.scene3d.ready; }", 45)
    wait(pg, "() => { const d=window.__bluff.getView().debug(); return d.scene3d && d.scene3d.current===true ? true : null; }", 30); time.sleep(0.9)
    shot(pg, 'v341_after_collection_1024x768.png')
    pg.evaluate("() => { location.hash='#/shop'; }")
    wait(pg, "() => document.body.dataset.screen==='shop' && document.querySelectorAll('.shop-section[data-cat=\"title\"] .shop-card').length===36", 20)
    pg.evaluate("() => { const sec=document.querySelector('.shop-section[data-cat=\"title\"]'); window.scrollTo(0, sec.getBoundingClientRect().top + window.scrollY - 70); }"); time.sleep(1.0)
    shot(pg, 'v341_after_shop_titles_1024x768.png')
    ctx.close()
    # owned-theme shop section screenshot (scrolled)
    ctx=b.new_context(viewport={'width':1024,'height':768},device_scale_factor=1); pg=ctx.new_page(); pg.set_default_timeout(35000)
    pg.add_init_script(seed_js(owned_theme=['fluorescent'])); pg.goto(BASE+'?net=local#/lobby', wait_until='domcontentloaded')
    wait(pg, "() => document.body.dataset.screen==='lobby' && !!document.querySelector('#hubShop')", 20)
    pg.evaluate("() => { location.hash='#/shop'; }")
    wait(pg, "() => document.body.dataset.screen==='shop' && !!document.querySelector('.shop-section[data-cat=\"theme\"]')", 20); time.sleep(0.6)
    pg.evaluate("() => { const sec=document.querySelector('.shop-section[data-cat=\"theme\"]'); window.scrollTo(0, sec.getBoundingClientRect().top + window.scrollY - 80); }"); time.sleep(0.8)
    shot(pg, 'v341_shop_theme_section_1024x768.png')
    ctx.close(); b.close()
# copy before lobby for side-by-side + pixel diff
import shutil
shutil.copy(f'{OUT}/v341_before_lobby_basement.png', f'{OUT}/v341_before_lobby.png')
a=Image.open(f'{OUT}/v341_before_lobby.png').convert('RGB'); bb=Image.open(f'{OUT}/v341_after_lobby.png').convert('RGB')
d=ImageChops.difference(a,bb); import numpy as np
arr=np.asarray(d).astype(float)
print('lobby diff mean', round(arr.mean(),3), 'max', int(arr.max()), 'pct>8', round((arr.max(axis=2)>8).mean()*100,2), flush=True)
