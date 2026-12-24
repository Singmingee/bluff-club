# v3.4.1 — capture clean in-scene theme thumbnails (THEME shop category) from the live 3D lobby stage
import os, sys, time, json, threading, http.server, socketserver, functools
from playwright.sync_api import sync_playwright
from PIL import Image
ROOT='/workspace/bluff-club'; PORT=9342; OUT=f'{ROOT}/tests/tmp/thumbs'; os.makedirs(OUT, exist_ok=True)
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
def seed(room, mood):
    st={'autoOpenCrate':False,'roomTheme':room,'lightMood':mood}
    prof={'nickname':'승민','username':'Singmingee','chips':777777,'bestChips':9999,'streak':0,'bestStreak':0,'lastDaily':None,'lastBailout':0,'muted':True,'wildOn':True,'difficulty':'normal','pace':'normal','ante':250,'tableTier':'normal','diffCleared':{'easy':True,'normal':True,'hard':True},'history':[],'stats':{},'lbMe':{'net':0,'wins':0,'played':0},'bank':0,'bankLog':[],'minigame':{'day':None,'used':0},'lastRoomPass':'','dailyChallenge':{'lastDay':None,'totalClears':0,'lastReward':0},'shop':{'owned':owned,'equipped':eq},'settings':st,'jackpot':{'lastFree':None,'tickets':{'spin':0,'skin':0,'discount':0,'minigame':0},'lossStreak':0,'totalSpins':0,'bestWin':0,'lastResult':None},'updatedAt':123}
    acc={'singmingee':{'norm':'singmingee','username':'Singmingee','salt':'x','hash':'y','createdAt':1,'updatedAt':1,'isAdmin':False,'profile':prof}}
    return ("localStorage.clear();sessionStorage.clear();localStorage.setItem('bluffclub.accounts.v1',JSON.stringify("+json.dumps(acc)+"));"
            "localStorage.setItem('bluffclub.session.v1',JSON.stringify({norm:'singmingee'}));localStorage.setItem('bluffclub.whatsnew.shown.v1','v3.4.1');localStorage.setItem('bluffclub.update.dismissed.v1','v3.4.1');"
            "window.__BLUFF_QA__={skippedGlide:true,speed:1,dtMax:0.3,noCloudPush:true};")
jobs=[('fluorescent','basement','fluorescent'),('bloodmoon','basement','bloodmoon'),('warehouse','warehouse','tungsten'),('bunker','bunker','tungsten'),('wine_cellar','wine_cellar','tungsten')]
HIDE="""() => { for (const s of ['.topbar','.home-content','.home-deal-card','#phoneNav','.global-notice','#updateBanner','.toast-root','#modalRoot','#fxLayer']) document.querySelectorAll(s).forEach(e=>e.style.display='none'); const h=document.querySelector('.home-stage-root'); if(h){h.style.position='fixed';h.style.inset='0';h.style.zIndex='1';} const sh=document.querySelector('.home-shade'); if(sh) sh.style.display='none'; }"""
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=CHROME,args=ARGS,env=ENV)
    for tid, room, mood in jobs:
        ctx=b.new_context(viewport={'width':1024,'height':768},device_scale_factor=1)
        pg=ctx.new_page(); pg.set_default_timeout(40000)
        pg.add_init_script(seed(room,mood))
        pg.goto(BASE+'?net=local#/lobby',wait_until='domcontentloaded')
        t0=time.time(); ok=None
        while time.time()-t0<40:
            try:
                ok=pg.evaluate("([r,m]) => { const s=window.__BS_SCENES__ && window.__BS_SCENES__.at(-1); if(!s||!s.ready) return null; const i=s.qaInfo(); return (i.room.active===r && i.mood===m) ? true : null; }",[room,mood])
                if ok: break
            except Exception as e: pass
            time.sleep(0.15)
        if not ok: print('not ready', tid); pg.close(); ctx.close(); continue
        pg.evaluate(HIDE); time.sleep(1.0); pg.evaluate(HIDE); time.sleep(0.3)
        raw=f'{OUT}/{tid}_raw.png'
        ok2=False
        for attempt in range(4):
            try:
                pg.screenshot(path=raw, timeout=60000); ok2=True; break
            except Exception as e:
                print('shot retry', tid, attempt, str(e)[:80], flush=True); time.sleep(1.0)
        if not ok2: print('shot failed', tid); pg.close(); ctx.close(); continue
        im=Image.open(raw).convert('RGB')
        w,h=im.size
        # crop center 4:2.5 band (exclude extreme top/bottom), then resize to 640×400
        ch=int(w*0.625)
        top=max(0,(h-ch)//2 + 20)
        im2=im.crop((0, top, w, min(h, top+ch))).resize((640,400), Image.LANCZOS)
        im2.save(f'{OUT}/{tid}.jpg', quality=92)
        print('captured', tid, im.size, '->', im2.size, flush=True)
        pg.close(); ctx.close()
    b.close()
