# v3.4.1 #38221 — all 4 maps visual sweep: lobby + solo in-game × phone(390x844) & tablet(1024x768)
import os, time, json, threading, http.server, socketserver, functools
from playwright.sync_api import sync_playwright
from PIL import Image
ROOT='/workspace/bluff-club'; PORT=int(os.environ.get('PORT','9348')); OUT=f'{ROOT}/screenshots/v341'; os.makedirs(OUT, exist_ok=True)
MODE=os.environ.get('MAP_MODE','lobby')
CHROME='/workspace/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell'
ENV=dict(os.environ); ENV['LD_LIBRARY_PATH']='/workspace/.local/chrome-deps/usr/lib/x86_64-linux-gnu:'+ENV.get('LD_LIBRARY_PATH','')
ARGS=['--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox','--disable-dev-shm-usage','--autoplay-policy=no-user-gesture-required','--disable-gpu-watchdog']
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
socketserver.ThreadingTCPServer.allow_reuse_address=True
httpd=socketserver.ThreadingTCPServer(('127.0.0.1',PORT),functools.partial(Q,directory=ROOT)); threading.Thread(target=httpd.serve_forever,daemon=True).start()
BASE=f'http://127.0.0.1:{PORT}/'
def seed_js(room):
    owned={'title':['rookie','deadeye'],'finish':['gunmetal'],'crt':['emerald'],'mask':['gas_black'],'gunmodel':['base','tactical_pump'],'cardskin':['classic'],'emote':['basic'],'itemskin':['saw_rusted'],'theme':['fluorescent','bloodmoon','warehouse','bunker','wine_cellar']}
    eq={'title':'deadeye','finish':'gunmetal','crt':'emerald','mask':'gas_black','gunmodel':'tactical_pump','cardskin':'classic','emote':'basic','itemskin':{'saw':'saw_rusted'}}
    prof={'nickname':'승민','username':'Singmingee','chips':777777,'bestChips':9999,'streak':0,'bestStreak':0,'lastDaily':None,'lastBailout':0,'muted':True,'wildOn':True,'difficulty':'normal','pace':'normal','ante':250,'tableTier':'normal','diffCleared':{'easy':True,'normal':True,'hard':True},'history':[],'stats':{},'lbMe':{'net':0,'wins':0,'played':0},'bank':0,'bankLog':[],'minigame':{'day':None,'used':0},'lastRoomPass':'','dailyChallenge':{'lastDay':None,'totalClears':0,'lastReward':0},'shop':{'owned':owned,'equipped':eq},'settings':{'autoOpenCrate':False,'roomTheme':room,'lightMood':'tungsten'},'jackpot':{'lastFree':None,'tickets':{'spin':0,'skin':0,'discount':0,'minigame':0},'lossStreak':0,'totalSpins':0,'bestWin':0,'lastResult':None},'updatedAt':123}
    acc={'singmingee':{'norm':'singmingee','username':'Singmingee','salt':'x','hash':'y','createdAt':1,'updatedAt':1,'isAdmin':False,'profile':prof}}
    return ("localStorage.clear();localStorage.setItem('bluffclub.accounts.v1',JSON.stringify("+json.dumps(acc)+"));localStorage.setItem('bluffclub.session.v1',JSON.stringify({norm:'singmingee'}));localStorage.setItem('bluffclub.whatsnew.shown.v1','v3.4.1');localStorage.setItem('bluffclub.update.dismissed.v1','v3.4.1');window.__BLUFF_QA__={skippedGlide:true,speed:1,dtMax:0.3,noCloudPush:true};")
def wait(pg, e, t=60, every=0.1):
    t0=time.time(); last=None
    while time.time()-t0<t:
        try:
            last=pg.evaluate(e)
            if last: return last
        except Exception as ex: last='ERR '+str(ex)[:120]
        time.sleep(every)
    return None
def shot(pg, path):
    for _ in range(4):
        try: pg.screenshot(path=path, timeout=60000); return True
        except Exception: time.sleep(0.8)
    return False
ROOMS=['basement','warehouse','bunker','wine_cellar']
RES={}
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=CHROME,args=ARGS,env=ENV)
    for room in ROOMS:
        for (w,h,tag) in [(1024,768,'ipad'),(390,844,'phone')]:
            mobile = w <= 540
            ctx=b.new_context(viewport={'width':w,'height':h},device_scale_factor=1,is_mobile=mobile,has_touch=mobile)
            pg=ctx.new_page(); pg.set_default_timeout(40000); errs=[]
            pg.on('pageerror', lambda e: errs.append(str(e)[:160]) if 'WebGL' not in str(e) else None)
            pg.on('console', lambda m: errs.append(m.text[:150]) if (m.type=='error' and 'WebGL context' not in m.text and 'Failed to load resource' not in m.text) else None)
            pg.add_init_script(seed_js(room))
            if MODE=='lobby':
                pg.goto(BASE+'?net=local#/lobby', wait_until='domcontentloaded')
                t0=time.time(); last=None
                while time.time()-t0<60:
                    try:
                        last=pg.evaluate("(r) => { const s=window.__BS_SCENES__ && window.__BS_SCENES__.at(-1); if(!s||!s.ready) return null; const i=s.qaInfo(); return (i.room.active===r && i.mood==='tungsten') ? i : null; }", room)
                        if last: break
                    except Exception as ex: last=str(ex)[:100]
                    time.sleep(0.1)
                time.sleep(0.9)
                name=f'v341_map_lobby_{room}_{tag}.png'; shot(pg, f'{OUT}/{name}')
                RES[f'{room}_{tag}']={'room':(last or {}).get('room') if isinstance(last,dict) else last, 'mood':(last or {}).get('mood') if isinstance(last,dict) else None, 'shot':name, 'errors':errs[:3]}
            else:
                pg.goto(BASE+'?net=local#/buckshot?ante=250&instant=1', wait_until='domcontentloaded')
                ok=wait(pg, "() => { const v=window.__bluff.getView(); if(!v||!v.debug) return null; const d=v.debug(); return (d.scene3d && d.scene3d.ready) ? true : null; }", 90, 0.1)
                t0=time.time(); last=None
                while time.time()-t0<30:
                    try:
                        last=pg.evaluate("(r) => { const s=window.__BS_SCENES__ && window.__BS_SCENES__.at(-1); if(!s||!s.qaInfo) return null; const q=s.qaInfo(); return (q.room && q.room.active===r) ? q : null; }", room)
                        if last: break
                    except Exception as ex: last=str(ex)[:100]
                    time.sleep(0.1)
                pg.evaluate("() => window.__bluff.getView().qaState({ round:2, maxHp:4, hp:{player:3,dealer:2}, phase:'player', turn:'player', busy:false, tension:false, shells:['L','B','L','B'], remaining:{live:2,blank:2}, comp:{live:2,blank:2}, items:{magnifier:1,saw:1,drink:1,charge:1}, itemSlots:['magnifier','saw','drink','charge',null,null,null,null], ditems:{cuffs:1,phone:1}, dealerSlots:['cuffs','phone',null,null,null,null,null,null] })")
                time.sleep(1.4)
                name=f'v341_map_solo_{room}_{tag}.png'; shot(pg, f'{OUT}/{name}')
                RES[f'{room}_{tag}']={'room':last.get('room') if isinstance(last,dict) else last, 'mood':last.get('mood') if isinstance(last,dict) else None, 'shot':name, 'errors':errs[:3]}
            print(MODE, room, tag, RES[f'{room}_{tag}'], flush=True)
            pg.close(); ctx.close()
    b.close()
json.dump(RES, open(f'{ROOT}/tests/results/v341_maps_{MODE}.json','w',encoding='utf-8'), ensure_ascii=False, indent=1)
# contact sheet: 4 rooms × 2 devices (scaled)
try:
    def sheet():
        cw, ch = 440, 330
        S=Image.new('RGB',(cw*4, ch*2),(8,8,10))
        for i,room in enumerate(ROOMS):
            for j,tag in enumerate(['ipad','phone']):
                im=Image.open(f'{OUT}/v341_map_{MODE}_{room}_{tag}.png').convert('RGB')
                if tag=='phone':
                    # fit portrait phone into cell height, centered horizontally
                    th=ch; tw=int(im.width*th/im.height); im=im.resize((tw,th))
                    S.paste(im,(i*cw+(cw-tw)//2, j*ch))
                else:
                    tw=cw; th=int(im.height*tw/im.width); im=im.resize((tw,th))
                    S.paste(im,(i*cw, j*ch+(ch-th)//2))
        S.save(f'{OUT}/v341_maps_{MODE}.png')
        print('sheet saved', f'{OUT}/v341_maps_{MODE}.png', flush=True)
    sheet()
except Exception as e:
    print('sheet err', e, flush=True)
