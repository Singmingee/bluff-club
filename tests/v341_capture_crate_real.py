# v3.4.1 — REAL solo flow supply crate captures (phone 390x844, iPad 1024x768): waiting → opening → dealing
import os, time, json, threading, http.server, socketserver, functools
from playwright.sync_api import sync_playwright
ROOT='/workspace/bluff-club'; PORT=9346; OUT=f'{ROOT}/screenshots/v341'
CHROME='/workspace/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell'
ENV=dict(os.environ); ENV['LD_LIBRARY_PATH']='/workspace/.local/chrome-deps/usr/lib/x86_64-linux-gnu:'+ENV.get('LD_LIBRARY_PATH','')
ARGS=['--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox','--disable-dev-shm-usage','--autoplay-policy=no-user-gesture-required','--disable-gpu-watchdog']
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
socketserver.ThreadingTCPServer.allow_reuse_address=True
httpd=socketserver.ThreadingTCPServer(('127.0.0.1',PORT),functools.partial(Q,directory=ROOT)); threading.Thread(target=httpd.serve_forever,daemon=True).start()
BASE=f'http://127.0.0.1:{PORT}/'
def seed_js():
    prof={'nickname':'승민','username':'Singmingee','chips':777777,'bestChips':9999,'streak':0,'bestStreak':0,'lastDaily':None,'lastBailout':0,'muted':True,'wildOn':True,'difficulty':'normal','pace':'normal','ante':250,'tableTier':'normal','diffCleared':{'easy':True,'normal':True,'hard':True},'history':[],'stats':{},'lbMe':{'net':0,'wins':0,'played':0},'bank':0,'bankLog':[],'minigame':{'day':None,'used':0},'lastRoomPass':'','dailyChallenge':{'lastDay':None,'totalClears':0,'lastReward':0},'shop':{'owned':{'title':['rookie','deadeye'],'finish':['gunmetal'],'crt':['emerald'],'mask':['gas_black'],'gunmodel':['base'],'cardskin':['classic'],'emote':['basic'],'itemskin':['saw_rusted'],'theme':[]},'equipped':{'title':'deadeye','finish':'gunmetal','crt':'emerald','mask':'gas_black','gunmodel':'base','cardskin':'classic','emote':'basic','itemskin':{'saw':'saw_rusted'}}},'settings':{'autoOpenCrate':False,'roomTheme':'basement','lightMood':'tungsten'},'jackpot':{'lastFree':None,'tickets':{'spin':0,'skin':0,'discount':0,'minigame':0},'lossStreak':0,'totalSpins':0,'bestWin':0,'lastResult':None},'updatedAt':123}
    acc={'singmingee':{'norm':'singmingee','username':'Singmingee','salt':'x','hash':'y','createdAt':1,'updatedAt':1,'isAdmin':False,'profile':prof}}
    return ("localStorage.clear();localStorage.setItem('bluffclub.accounts.v1',JSON.stringify("+json.dumps(acc)+"));localStorage.setItem('bluffclub.session.v1',JSON.stringify({norm:'singmingee'}));localStorage.setItem('bluffclub.whatsnew.shown.v1','v3.4.1');localStorage.setItem('bluffclub.update.dismissed.v1','v3.4.1');window.__BLUFF_QA__={skippedGlide:true,speed:1,dtMax:0.3,noCloudPush:true};")
def wait(pg, e, t=60, every=0.1):
    t0=time.time(); last=None
    while time.time()-t0<t:
        try:
            last=pg.evaluate(e)
            if last: return last
        except Exception as ex: last='ERR '+str(ex)[:100]
        time.sleep(every)
    print('  timeout', last, flush=True); return None
def shot(pg, name):
    for _ in range(4):
        try: pg.screenshot(path=f'{OUT}/{name}', timeout=60000); print('  shot', name, flush=True); return
        except Exception: time.sleep(0.8)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=CHROME,args=ARGS,env=ENV)
    for w,h,tag in [(390,844,'phone_390x844'),(1024,768,'ipad_1024x768')]:
        ctx=b.new_context(viewport={'width':w,'height':h},device_scale_factor=1,is_mobile=w<=540,has_touch=w<=540)
        pg=ctx.new_page(); pg.set_default_timeout(35000); pg.add_init_script(seed_js())
        pg.goto(BASE+'?net=local#/buckshot?ante=250&instant=1', wait_until='domcontentloaded')
        print(tag, 'load instant solo...', flush=True)
        hint=wait(pg, "() => { const el=document.querySelector('#bs3dSubtitle'); return (el && el.classList.contains('show') && el.classList.contains('crate-hint')) ? el.textContent : null; }", 70)
        print(tag, 'crate hint:', hint, flush=True); time.sleep(0.3)
        shot(pg, f'v341_crate_{tag}_waiting.png')
        pg.evaluate("() => { const el=document.querySelector('#bs3dSubtitle.crate-hint'); if(el) el.click(); }")
        dealt=wait(pg, "() => { const d=window.__bluff.getView().debug(); return (d.drawing && d.drawShown >= 1) ? true : null; }", 20, 0.05)
        print(tag, 'dealing:', dealt, flush=True)
        # layout-state tooltip (same content the real hover tooltip shows for the crate)
        pg.evaluate("""() => { const tip=document.querySelector('#bs3dTip'); if(tip){ tip.innerHTML='<b>보급 상자</b><span>재장전마다 열려 새 도구를</span><span>테이블 격자 칸에 나눠 준다.</span>'; tip.style.left='50%'; tip.style.top='auto'; tip.classList.add('show'); } const el=document.querySelector('#bs3dSubtitle'); if(el){ el.classList.remove('show'); el.style.display='none'; } return true; }""")
        shot(pg, f'v341_crate_{tag}_dealing.png')
        pg.close(); ctx.close()
        # pass 2: lid-opening frame (click hint → 0.28s)
        ctx=b.new_context(viewport={'width':w,'height':h},device_scale_factor=1,is_mobile=w<=540,has_touch=w<=540)
        pg=ctx.new_page(); pg.set_default_timeout(35000); pg.add_init_script(seed_js())
        pg.goto(BASE+'?net=local#/buckshot?ante=250&instant=1', wait_until='domcontentloaded')
        h2=wait(pg, "() => { const el=document.querySelector('#bs3dSubtitle'); return (el && el.classList.contains('show') && el.classList.contains('crate-hint')) ? el.textContent : null; }", 60)
        print(tag, 'pass2 hint:', h2, flush=True)
        pg.evaluate("() => { const el=document.querySelector('#bs3dSubtitle.crate-hint'); if(el) el.click(); }")
        time.sleep(0.26); shot(pg, f'v341_crate_{tag}_opening.png')
        pg.close(); ctx.close()
    b.close()
