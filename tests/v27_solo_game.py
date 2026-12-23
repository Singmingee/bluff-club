# BUCKSHOT ROULETTE v2.7 — SOLO GAMEPLAY REGRESSION (display lock · defib · cuffs · dealer aim · inverter/hardcore · phone · crate · hi-lo · briefcase · leak)
import os, sys, time, json, threading, http.server, socketserver, functools
from playwright.sync_api import sync_playwright
ROOT='/workspace/bluff-club'; PORT=9021
OUT=f'{ROOT}/screenshots/v27'; os.makedirs(OUT, exist_ok=True)
CHROME='/workspace/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell'
ENV=dict(os.environ); ENV['LD_LIBRARY_PATH']='/workspace/.local/chrome-deps/usr/lib/x86_64-linux-gnu:'+ENV.get('LD_LIBRARY_PATH','')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
    def handle(self):
        try: super().handle()
        except Exception: pass
socketserver.ThreadingTCPServer.allow_reuse_address=True
httpd=socketserver.ThreadingTCPServer(('127.0.0.1',PORT), functools.partial(Q, directory=ROOT))
threading.Thread(target=httpd.serve_forever, daemon=True).start()
BASE=f'http://127.0.0.1:{PORT}/'
SEED="""localStorage.clear();
const prof={ nickname:'승민', username:'Singmingee', chips:777777, bestChips:9999, streak:0, bestStreak:0, lastDaily:null, lastBailout:0, muted:true, wildOn:true, difficulty:'normal', pace:'normal', ante:250, history:[], stats:{}, lbMe:{net:0,wins:0,played:0},
 diffCleared:{easy:true,normal:true,hard:true}, bank:0, bankLog:[], minigame:{day:null,used:0},
 shop:{ owned:{ felt:['emerald'], finish:['gunmetal'], crt:['emerald'], title:['rookie','deadeye'], mask:['gas_black'], gunmodel:['base'], cardskin:['classic','vintage','anime','cyberpunk'], emote:['basic','devil','skull'] }, equipped:{ felt:'emerald', finish:'gunmetal', crt:'emerald', title:'deadeye', mask:null, gunmodel:'base', cardskin:'classic', emote:'basic' } }, updatedAt:Date.now() };
localStorage.setItem('bluffclub.accounts.v1', JSON.stringify({ singmingee:{ norm:'singmingee', username:'Singmingee', salt:'x', hash:'y', createdAt:1, updatedAt:1, profile:prof } }));
localStorage.setItem('bluffclub.session.v1', JSON.stringify({ norm:'singmingee' }));
localStorage.setItem('bluffclub.whatsnew.shown.v1','v2.7');
localStorage.setItem('bluffclub.update.dismissed.v1','v2.7');
window.__BLUFF_QA__={skippedGlide:true, speed:1.2, dtMax:0.3, noCloudPush:true};
"""
PASS=[]; FAIL=[]
def check(name, cond, extra=''):
    print(('PASS ' if cond else 'FAIL ')+name+(' :: '+str(extra)[:260] if extra!='' else ''), flush=True)
    (PASS if cond else FAIL).append(name)
def pywait(pg, expr, timeout=25.0, every=0.08):
    t0=time.time(); last=None
    while time.time()-t0<timeout:
        try:
            last=pg.evaluate(expr)
            if last: return last
        except Exception as e: last='ERR '+str(e)[:100]
        time.sleep(every)
    return None
def dbg(pg): return pg.evaluate("() => window.__bluff.getView().debug()")
def qa(pg, patch): pg.evaluate("(p) => { window.__bluff.getView().qaState(p); return true; }", patch); time.sleep(0.15)
def waitIdle(pg, timeout=25.0, phase=None):
    t0=time.time()
    while time.time()-t0<timeout:
        try:
            d=dbg(pg)
            if not d['busy'] and not d['loading'] and not d['drawing'] and d['phase'] not in ('anim','reload','deal','dealer_anim') and (phase is None or d['phase']==phase):
                return d
        except Exception: pass
        time.sleep(0.12)
    return None
def waitPlayer(pg, timeout=25.0):
    t0=time.time()
    while time.time()-t0<timeout:
        try:
            d=dbg(pg)
            if d['phase']=='player' and d['turn']=='player' and not d['busy'] and not d['loading'] and not d['drawing']:
                return d
        except Exception: pass
        time.sleep(0.1)
    return None
def openSolo(pg, diff='normal'):
    pg.goto(BASE+f'?net=local#/buckshot?ante=250&diff={diff}&speed=normal&instant=1', wait_until='domcontentloaded')
    ok=pywait(pg, "() => { const v=window.__bluff.getView(); if(!v||v.name!=='buckshot') return null; const d=v.debug(); return d.scene3d && d.scene3d.ready && !d.busy && !d.loading && !d.drawing && d.phase==='player'; }", 40)
    return ok
def soloShoot(pg, target):
    pg.evaluate("(t) => { document.querySelector(`[data-act=\"shoot\"][data-target=\"${t}\"]`).click(); }", target)
    time.sleep(0.35)
    pg.evaluate("(t) => { const b=[...document.querySelectorAll('[data-aim-target]')].find(x=>x.getAttribute('data-aim-target')===t); if (b) b.click(); }", target)

with sync_playwright() as p:
    b=p.chromium.launch(executable_path=CHROME, args=['--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox','--disable-dev-shm-usage'], env=ENV)
    ctx=b.new_context(viewport={'width':1024,'height':768})
    pg=ctx.new_page(); pg.set_default_timeout(25000); errs=[]
    pg.on('pageerror', lambda e: (errs.append('PAGEERR '+str(e)[:240]), print(' !! PAGEERR', str(e)[:240], flush=True)))
    pg.on('console', lambda m: (errs.append('CON '+m.text[:180]), print(' !! CON', m.text[:180], flush=True)) if m.type=='error' else None)
    pg.add_init_script(SEED)

    # ---------- A. DISPLAY LOCK (#33800) ----------
    print('== A. DISPLAY LOCK ==', flush=True)
    check('solo instant load ready', bool(openSolo(pg)))
    qa(pg, {'hp':{'player':4,'dealer':4}, 'maxHp':4, 'shells':['L','L','B'], 'remaining':{'live':2,'blank':1}, 'comp':{'live':2,'blank':1},
            'items':{'magnifier':0,'drink':0,'cuffs':0,'saw':0,'charge':0,'invert':0,'phone':0,'steal':0}, 'ditems':{'magnifier':0,'drink':0,'cuffs':0,'saw':0,'charge':0,'invert':0,'phone':0,'steal':0},
            'phase':'player','turn':'player','busy':False,'tension':False,'sawed':False,'dsawed':False,'blackout':{'player':False,'dealer':False},'defibUsed':False})
    time.sleep(0.3)
    comp0=pg.evaluate("() => document.querySelector('.bs-comp').innerText")
    soloShoot(pg, 'dealer')
    # poll for display lock snapshot (mid aim hold)
    held=None; t0=time.time(); compMid=None; shotAt=None
    while time.time()-t0<4.0:
        d=dbg(pg)
        if d['display']:
            held=d['display']; compMid=pg.evaluate("() => document.querySelector('.bs-comp').innerText"); break
        time.sleep(0.03)
    check('aim hold: internal remaining already/at fire but display snapshot exists', bool(held), held)
    if held:
        check('HUD numbers LOCKED during aim hold (still pre-blast LIVE 2)', ('LIVE 2' in (compMid or '')), compMid)
        pg.screenshot(path=f'{OUT}/v27_display_lock_hold.png')
    # wait until display released & HUD updates
    ok=pywait(pg, "() => { const d=window.__bluff.getView().debug(); return !d.display && d.remaining && d.remaining.live===1; }", 1.2)
    dNow=dbg(pg)
    compAfter=pg.evaluate("() => document.querySelector('.bs-comp').innerText")
    check('HUD updates at exact blast (shows post-blast remaining)', bool(ok) and f"LIVE {dNow['remaining']['live']}" in compAfter and f"BLANK {dNow['remaining']['blank']}" in compAfter and 'LIVE 2 · BLANK 1' not in compAfter, {'comp':compAfter,'rem':dNow['remaining']})
    # scene state lock check: debug scene info during hold not exposed; rely on HUD+display snapshot
    pg.evaluate("() => { window.__fixHoldCheck = true; }")

    # ---------- B. DEFIB HP>0 x2 / HP===0 ----------
    print('== B. DEFIB ==', flush=True)
    towait=waitPlayer(pg, 12)
    qa(pg, {'hp':{'player':2,'dealer':4}, 'maxHp':4, 'shells':['L','L','L'], 'remaining':{'live':3,'blank':0}, 'comp':{'live':3,'blank':0},
            'items':{'magnifier':0,'drink':0,'cuffs':0,'saw':0,'charge':0,'invert':0,'phone':0,'steal':0}, 'ditems':{'magnifier':0,'drink':0,'cuffs':0,'saw':0,'charge':0,'invert':0,'phone':0,'steal':0},
            'phase':'player','turn':'player','busy':False,'tension':False,'sawed':False,'dsawed':False,'blackout':{'player':False,'dealer':False},'defibUsed':False})
    time.sleep(0.2)
    d0=dbg(pg); def0=d0['scene3d']['info']['defibPlays']
    pg.evaluate("() => window.__bluff.getView().qaDealerTurn()")
    seen=None; t0=time.time(); shot_taken=False
    while time.time()-t0<12:
        d=dbg(pg); inf=d['scene3d']['info']
        if inf['defibAnim'] and inf['defibAnim']['kind']=='revive' and not shot_taken and inf['defibAnim']['t']>0.05:
            seen=inf; shot_taken=True
            pg.screenshot(path=f'{OUT}/v27_defib_closeup.png')
            break
        time.sleep(0.04)
    check('surviving hit (HP>0): defib close-up visible at chest-front (z≈1.62, y≈0.74)', bool(seen) and abs(seen['defibPos']['z']-1.62)<0.25 and abs(seen['defibPos']['y']-0.74)<0.2, seen)
    d=waitPlayer(pg, 15)
    check('after surviving hit: HP 2→1, game continues on player turn', bool(d) and d['hp']['player']==1 and d['scene3d']['info']['defibPlays']==def0+1, d['hp'] if d else None)
    # second surviving hit triggers defib AGAIN (every surviving hit)
    qa(pg, {'hp':{'player':2,'dealer':4}, 'shells':['L','L','L'], 'remaining':{'live':3,'blank':0}, 'comp':{'live':3,'blank':0}, 'items':{'magnifier':0,'drink':0,'cuffs':0,'saw':0,'charge':0,'invert':0,'phone':0,'steal':0}, 'ditems':{'magnifier':0,'drink':0,'cuffs':0,'saw':0,'charge':0,'invert':0,'phone':0,'steal':0}, 'phase':'player','turn':'player','busy':False,'tension':False,'sawed':False,'dsawed':False})
    time.sleep(0.2)
    pg.evaluate("() => window.__bluff.getView().qaDealerTurn()")
    d=waitPlayer(pg, 15)
    check('second surviving hit triggers defib again (plays +1)', bool(d) and d['hp']['player']==1 and d['scene3d']['info']['defibPlays']==def0+2, d['scene3d']['info']['defibPlays'] if d else None)
    # HP===0 death — defib NEVER fires
    qa(pg, {'hp':{'player':1,'dealer':4}, 'shells':['L','L','L'], 'remaining':{'live':3,'blank':0}, 'comp':{'live':3,'blank':0}, 'items':{'magnifier':0,'drink':0,'cuffs':0,'saw':0,'charge':0,'invert':0,'phone':0,'steal':0}, 'ditems':{'magnifier':0,'drink':0,'cuffs':0,'saw':0,'charge':0,'invert':0,'phone':0,'steal':0}, 'phase':'player','turn':'player','busy':False,'tension':False,'sawed':False,'dsawed':False})
    time.sleep(0.2)
    d0=dbg(pg); defBefore=d0['scene3d']['info']['defibPlays']
    pg.evaluate("() => window.__bluff.getView().qaDealerTurn()")
    reviveSeen=False; t0=time.time(); over=None
    while time.time()-t0<14:
        d=dbg(pg); inf=d['scene3d']['info']
        if inf['defibPlays']!=defBefore: reviveSeen=True
        if d['phase']=='over': over=d; break
        time.sleep(0.04)
    pg.screenshot(path=f'{OUT}/v27_defib_death.png')
    check('HP===0: clean defeat (over, lose) and defib NEVER revived', bool(over) and not reviveSeen and over['scene3d']['info']['defibPlays']==defBefore and over['over'].get('win') is False, {'over': over['over'] if over else None, 'reviveSeen':reviveSeen, 'plays': over['scene3d']['info']['defibPlays'] if over else None, 'hp': over['hp'] if over else None})

    # ---------- C. CUFFS RULE (#33856) ----------
    print('== C. CUFFS ==', flush=True)
    pg.evaluate("() => window.__bluff.go('#/buckshot?ante=250&diff=normal&speed=normal&instant=1')")
    ok=pywait(pg, "() => { const v=window.__bluff.getView(); if(!v||v.name!=='buckshot') return null; const d=v.debug(); return d.scene3d && d.scene3d.ready && d.phase==='player' && !d.busy && !d.loading && !d.drawing; }", 40)
    time.sleep(0.3)
    qa(pg, {'hp':{'player':6,'dealer':6}, 'maxHp':6, 'shells':['B','L','L','L'], 'remaining':{'live':3,'blank':1}, 'comp':{'live':3,'blank':1},
            'items':{'magnifier':0,'drink':0,'cuffs':1,'saw':0,'charge':0,'invert':0,'phone':0,'steal':0}, 'ditems':{'magnifier':0,'drink':0,'cuffs':0,'saw':0,'charge':0,'invert':0,'phone':0,'steal':0},
            'phase':'player','turn':'player','busy':False,'tension':False,'sawed':False,'dsawed':False,'cuffed':False,'playerCuffed':False,'blackout':{'player':False,'dealer':False},'defibUsed':False})
    time.sleep(0.2)
    pg.evaluate("() => { document.querySelector('.bs-item[data-item=\"cuffs\"]').click(); }")
    time.sleep(0.25)
    pg.evaluate("() => { const b=document.querySelector('[data-act=\"item-use\"]'); if (b) b.click(); }")
    ok=pywait(pg, "() => { const d=window.__bluff.getView().debug(); return !d.busy && d.cuffed===true; }", 6)
    check('cuffs applied (cuffed=true)', bool(ok), dbg(pg)['cuffed'])
    time.sleep(0.3)
    # self BLANK → extra turn AND cuffs released immediately
    soloShoot(pg, 'self')
    d=waitPlayer(pg, 12)
    check('cuffs → self BLANK: extra turn kept AND cuffs released', bool(d) and d['turn']=='player' and d['cuffed'] is False and any('수갑 해제' in l for l in d['log']), {'turn': d['turn'] if d else None, 'cuffed': d['cuffed'] if d else None, 'log': d['log'][:3] if d else None})
    pg.screenshot(path=f'{OUT}/v27_cuffs_released.png')
    # next shot at dealer (LIVE) → turn passes to dealer (no 3rd player turn)
    soloShoot(pg, 'dealer')
    ok=pywait(pg, "() => { const d=window.__bluff.getView().debug(); return (d.phase==='dealer' || d.turn==='dealer') && !d.busy; }", 10)
    d=dbg(pg)
    check('after self-BLANK, next shot passes turn to dealer (no 3rd consecutive turn)', bool(ok) and d['turn']=='dealer' and d['cuffed'] is False, {'turn':d['turn'],'cuffed':d['cuffed'],'hp':d['hp']})
    # playerCuffed: exactly 2 dealer shots then player's turn
    print('  .. playerCuffed 2-shot check', flush=True)
    pg.evaluate("() => window.__bluff.go('#/buckshot?ante=250&diff=normal&speed=normal&instant=1')")
    ok=pywait(pg, "() => { const v=window.__bluff.getView(); if(!v||v.name!=='buckshot') return null; const d=v.debug(); return d.scene3d && d.scene3d.ready && d.phase==='player' && !d.busy && !d.loading && !d.drawing; }", 40)
    time.sleep(0.3)
    qa(pg, {'hp':{'player':6,'dealer':6}, 'maxHp':6, 'shells':['L','L','L','L'], 'remaining':{'live':4,'blank':0}, 'comp':{'live':4,'blank':0},
            'items':{'magnifier':0,'drink':0,'cuffs':0,'saw':0,'charge':0,'invert':0,'phone':0,'steal':0}, 'ditems':{'magnifier':0,'drink':0,'cuffs':0,'saw':0,'charge':0,'invert':0,'phone':0,'steal':0},
            'phase':'dealer','turn':'dealer','busy':False,'tension':False,'sawed':False,'dsawed':False,'cuffed':False,'playerCuffed':True,'blackout':{'player':False,'dealer':False},'defibUsed':False})
    time.sleep(0.2)
    pg.evaluate("() => window.__bluff.getView().qaDealerTurn()")
    shots=[]; lastHp=6; t0=time.time(); done=None
    while time.time()-t0<45:
        d=dbg(pg)
        if d['hp']['player']!=lastHp: shots.append(lastHp-d['hp']['player']); lastHp=d['hp']['player']
        if d['phase']=='player' and d['turn']=='player' and not d['busy']: done=d; break
        time.sleep(0.06)
    check('playerCuffed: dealer shoots exactly 2 times (hp 6→4), no 3rd dealer shot, then player turn', bool(done) and done['hp']['player']==4 and len(shots)==2 and done['playerCuffed'] is False, {'hp':done['hp']['player'] if done else None,'shots':shots,'turn':done['turn'] if done else None})

    # ---------- D. DEALER SELF-AIM FLICKER + POST-SHOT GUN (#33840) ----------
    print('== D. DEALER AIM/GUN ==', flush=True)
    pg.evaluate("() => window.__bluff.go('#/buckshot?ante=250&diff=normal&speed=normal&instant=1')")
    ok=pywait(pg, "() => { const v=window.__bluff.getView(); if(!v||v.name!=='buckshot') return null; const d=v.debug(); return d.scene3d && d.scene3d.ready && d.phase==='player' && !d.busy && !d.loading && !d.drawing; }", 40)
    time.sleep(0.3)
    qa(pg, {'hp':{'player':6,'dealer':6}, 'maxHp':6, 'shells':['B','B','B'], 'remaining':{'live':0,'blank':3}, 'comp':{'live':0,'blank':3},
            'items':{'magnifier':0,'drink':0,'cuffs':0,'saw':0,'charge':0,'invert':0,'phone':0,'steal':0}, 'ditems':{'magnifier':0,'drink':0,'cuffs':0,'saw':0,'charge':0,'invert':0,'phone':0,'steal':0},
            'phase':'dealer','turn':'dealer','busy':False,'tension':False,'sawed':False,'dsawed':False,'cuffed':False,'playerCuffed':False,'blackout':{'player':False,'dealer':False},'defibUsed':False})
    time.sleep(0.2)
    pg.evaluate("() => window.__bluff.getView().qaDealerTurn()")
    sawSelfMode=False; badFlick=[]; t0=time.time(); shotDone=False
    while time.time()-t0<6:
        inf=dbg(pg)['scene3d']['info']
        if inf['dealerGunMode']=='self': sawSelfMode=True
        if inf['dealerGunVisible'] and abs(inf['gunYaw'])>0.25: badFlick.append({'dealerUpYaw': inf['gunYaw']})
        if inf['gunPivotVisible'] and abs(inf['gunYaw'])>1.2: badFlick.append({'gunPivotSelf':inf['gunYaw']})
        # stop once player's turn arrived
        d=dbg(pg)
        if d['turn']=='player' and d['phase']=='player' and not d['busy'] and d['shells'] and len(d['shells'])<3: shotDone=True; break
        time.sleep(0.04)
    check('dealer self shot: no player-gun self-aim flicker while dealer gun is up', sawSelfMode and len(badFlick)==0, {'selfMode':sawSelfMode,'bad':badFlick[:2]})
    # let dealer finish the self-BLANK (extra turn) → then set LIVE for dealer→player and wait for player turn
    qa(pg, {'hp':{'player':6,'dealer':6}, 'shells':['L','L','L'], 'remaining':{'live':3,'blank':0}, 'comp':{'live':3,'blank':0}, 'phase':'dealer','turn':'dealer','busy':False,'tension':False})
    time.sleep(1.0)
    d=waitPlayer(pg, 30)
    time.sleep(0.4)
    inf=dbg(pg)['scene3d']['info']
    check('after dealer shot: player gun at rest on table (gunPivot visible, yaw≈0), dealer gun lowered', bool(d) and inf['gunPivotVisible'] and abs(inf['gunYaw'])<0.35 and not inf['dealerGunVisible'], inf)
    pg.screenshot(path=f'{OUT}/v27_post_dealer_shot.png')

    # ---------- E. INVERTER + HARDCORE ----------
    print('== E. INVERTER/HARDCORE ==', flush=True)
    pg.evaluate("() => window.__bluff.go('#/buckshot?ante=250&diff=normal&speed=normal&instant=1')")
    ok=pywait(pg, "() => { const v=window.__bluff.getView(); if(!v||v.name!=='buckshot') return null; const d=v.debug(); return d.scene3d && d.scene3d.ready && d.phase==='player' && !d.busy && !d.loading && !d.drawing; }", 40)
    time.sleep(0.3)
    qa(pg, {'hp':{'player':4,'dealer':4}, 'maxHp':4, 'shells':['L','B','L','B'], 'remaining':{'live':2,'blank':2}, 'comp':{'live':2,'blank':2},
            'items':{'magnifier':0,'drink':0,'cuffs':0,'saw':0,'charge':0,'invert':1,'phone':0,'steal':0}, 'ditems':{'magnifier':0,'drink':0,'cuffs':0,'saw':0,'charge':0,'invert':0,'phone':0,'steal':0},
            'phase':'player','turn':'player','busy':False,'tension':False,'sawed':False,'dsawed':False,'inverted':False,'blackout':{'player':False,'dealer':False},'defibUsed':False})
    time.sleep(0.3)
    pg.evaluate("() => { document.querySelector('.bs-item[data-item=\"invert\"]').click(); }")
    time.sleep(0.25)
    pg.evaluate("() => { const b=document.querySelector('[data-act=\"item-use\"]'); if (b) b.click(); }")
    ok=pywait(pg, "() => { const d=window.__bluff.getView().debug(); return d.inverted===true && !d.busy; }", 8)
    time.sleep(0.3)
    comp=pg.evaluate("() => document.querySelector('.bs-comp').innerText")
    check('inverter: counts masked LIVE ?? · BLANK ?? in HUD', bool(ok) and 'LIVE ??' in comp and 'BLANK ??' in comp, comp)
    pg.screenshot(path=f'{OUT}/v27_inverter_crt.png')
    # hardcore page
    pg2=ctx.new_page(); pg2.set_default_timeout(25000)
    pg2.on('pageerror', lambda e: (errs.append('PAGEERR2 '+str(e)[:200]), print(' !! PAGEERR2', str(e)[:200], flush=True)))
    ok=openSolo(pg2, 'hardcore')
    check('hardcore solo loads', bool(ok))
    time.sleep(0.5)
    d2=dbg(pg2)
    comp2=pg2.evaluate("() => document.querySelector('.bs-comp').innerText")
    check('hardcore: counts hidden from start (LIVE ??, 하드코어 note)', d2['hardcore'] and d2['masked'] and 'LIVE ??' in comp2 and '하드코어' in comp2, comp2)
    pg2.screenshot(path=f'{OUT}/v27_hardcore_crt.png')
    # during opening reveal hardcore must NOT show counts in HUD
    pg2.evaluate("() => window.__bluff.go('#/buckshot?ante=250&diff=hardcore&speed=normal&instant=1')")
    ok=pywait(pg2, "() => { const v=window.__bluff.getView(); if(!v||v.name!=='buckshot') return null; const d=v.debug(); return d.scene3d && d.scene3d.ready && !d.busy && !d.drawing && d.loading; }", 25)
    if ok:
        compR=pg2.evaluate("() => document.querySelector('.bs-comp') ? document.querySelector('.bs-comp').innerText : ''")
        check('hardcore: HUD stays masked during opening shell reveal too', ('??' in compR) or ('숨' in compR), compR)
        pg2.screenshot(path=f'{OUT}/v27_hardcore_reveal.png')
    pg2.close()

    # ---------- F. PHONE INDEX ----------
    print('== F. PHONE ==', flush=True)
    pg.evaluate("() => window.__bluff.go('#/buckshot?ante=250&diff=normal&speed=normal&instant=1')")
    ok=pywait(pg, "() => { const v=window.__bluff.getView(); if(!v||v.name!=='buckshot') return null; const d=v.debug(); return d.scene3d && d.scene3d.ready && d.phase==='player' && !d.busy && !d.loading && !d.drawing; }", 40)
    time.sleep(0.3)
    qa(pg, {'hp':{'player':4,'dealer':4}, 'maxHp':4, 'shells':['L','B','L','B','B'], 'remaining':{'live':2,'blank':3}, 'comp':{'live':2,'blank':3},
            'items':{'magnifier':0,'drink':0,'cuffs':0,'saw':0,'charge':0,'invert':0,'phone':1,'steal':0}, 'ditems':{'magnifier':0,'drink':0,'cuffs':0,'saw':0,'charge':0,'invert':0,'phone':0,'steal':0},
            'phase':'player','turn':'player','busy':False,'tension':False,'sawed':False,'dsawed':False,'inverted':False,'blackout':{'player':False,'dealer':False},'defibUsed':False})
    time.sleep(0.3)
    pg.evaluate("() => { document.querySelector('.bs-item[data-item=\"phone\"]').click(); }")
    time.sleep(0.25)
    pg.evaluate("() => { const b=document.querySelector('[data-act=\"item-use\"]'); if (b) b.click(); }")
    ok=pywait(pg, "() => { const d=window.__bluff.getView().debug(); return d.prediction && !d.busy; }", 8)
    time.sleep(0.5)
    d=dbg(pg)
    pred=d['prediction']; sub=pg.evaluate("() => { const e=document.querySelector('.bs3d-subtitle'); return e? e.innerText : ''; }")
    hudPred=pg.evaluate("() => { const e=document.querySelector('.bs-pred'); return e? e.innerText : ''; }")
    exp=(f"앞으로 {pred['idx']+1}번째 탄" if pred and pred['idx']>0 else "바로 다음 탄") if pred else None
    check('phone: ordinal-only phrase (NO remaining counts leaked)', bool(pred) and 0<=pred['idx']<5 and (exp in (sub or '')) and (exp in (hudPred or '')) and ('남은' not in (sub or '')) and ('남은' not in (hudPred or '')), {'pred':pred,'sub':sub[:120],'hud':hudPred})
    check('phone: correct type predicted', pred and pred['type']==d['shells'][pred['idx']], {'pred':pred,'shells':d['shells']})

    # ---------- G. SUPPLY CRATE TEXT (silent dealing) ----------
    print('== G. CRATE DEALING ==', flush=True)
    pg.evaluate("() => window.__bluff.go('#/buckshot?ante=250&diff=normal&speed=normal&instant=1')")
    ok=pywait(pg, "() => { const v=window.__bluff.getView(); if(!v||v.name!=='buckshot') return null; const d=v.debug(); return d.scene3d && d.scene3d.ready && d.phase==='player' && !d.busy && !d.loading && !d.drawing; }", 40)
    time.sleep(0.3)
    qa(pg, {'hp':{'player':4,'dealer':4}, 'maxHp':4, 'round':2, 'shells':['B'], 'remaining':{'live':0,'blank':1}, 'comp':{'live':0,'blank':1}, 'items':{'magnifier':0,'drink':0,'cuffs':0,'saw':0,'charge':0,'invert':0,'phone':0,'steal':0}, 'ditems':{'magnifier':0,'drink':0,'cuffs':0,'saw':0,'charge':0,'invert':0,'phone':0,'steal':0}, 'phase':'player','turn':'player','busy':False,'tension':False,'sawed':False,'dsawed':False,'inverted':False,'blackout':{'player':False,'dealer':False},'defibUsed':False})
    time.sleep(0.3)
    soloShoot(pg, 'self')
    # poll during reload drawing
    crateText=None; t0=time.time()
    while time.time()-t0<10:
        try:
            dd=pg.evaluate("() => { const d=window.__bluff.getView().debug(); const c=document.querySelector('.bs3d-crate, .bs-crate, #bsCrate'); const sub=document.querySelector('.bs3d-subtitle'); return {drawing:d.drawing, phase:d.phase, loading:d.loading, crate:c? c.innerText: '', sub: sub? sub.innerText : '', last: !!document.querySelector('.bs-crate-last')}; }")
            if dd['drawing'] or dd['loading'] or dd['phase']=='reload':
                crateText=pg.evaluate("() => document.body.innerText")
                pg.screenshot(path=f'{OUT}/v27_crate_dealing.png')
                if dd['drawing'] and not dd['loading']: break
        except Exception: pass
        time.sleep(0.12)
    txt=crateText or ''
    check('supply crate dealing: no verbose item-list text / no crate-last card', ('각자' not in txt) and ('개씩' not in txt) and not pg.evaluate("() => !!document.querySelector('.bs-crate-last')"), {'hasCrate': '나눠' in txt})
    waitPlayer(pg, 20)

    # ---------- H. HI-LOW ----------
    print('== H. HI-LOW ==', flush=True)
    pg.evaluate("() => window.__bluff.go('#/minigames?game=hilo')")
    ok=pywait(pg, "() => window.__bluff.getView() && window.__bluff.getView().name === 'minigames'", 10)
    time.sleep(1.2)
    quotaTxt=pg.evaluate("() => { const q=document.querySelector('#mgQuota'); return q? q.innerText : ''; }")
    check('admin unlimited: minigame quota shows ∞', '∞' in quotaTxt, quotaTxt)
    pg.evaluate("() => { const b=document.querySelector('[data-act=\"hilo-start\"]'); if(b) b.click(); }")
    ok=pywait(pg, "() => { const d=window.__bluff.getView().debug(); return d.hilo && d.hilo.phase==='play' && d.hilo.cur && d.hilo.cards && d.hilo.cards.length>=1; }", 12)
    check('hi-lo started; first card on stage', bool(ok), dbg(pg).get('hilo'))
    time.sleep(0.8)
    hands=0; slotLog=[]; lossInfo=None
    for step in range(8):
        h=dbg(pg)['hilo']
        if h['phase']!='play' or not h['cur']: break
        cards=pg.evaluate("() => window.__bluff.getView().debug().hilo.cards")
        slotLog.append([(c['slot'], c['meshes'], c['rotY']) for c in cards])
        cur=h['cur']['r']
        # choose likely losing direction (to test reveal-on-loss) after 2 wins
        if h['streak']>=2:
            dirn='high' if cur>=9 else 'low'
        else:
            dirn='high' if cur<=7 else 'low'
        pg.evaluate("(d) => { const b=document.querySelector(`[data-act=\"hilo-${d}\"]`); if (b) b.click(); }", dirn)
        # watch flip & possible reveal hold
        t0=time.time(); seenRev=False
        while time.time()-t0<4.0:
            st=pg.evaluate("() => { const d=window.__bluff.getView().debug().hilo; const tag=document.querySelector('.hl-mismatch-tag'); const stg=document.querySelector('.mg-stage'); return {phase:d.phase, streak:d.streak, reveal:!!d.reveal, tag: tag? tag.innerText : '', mismatch: stg? stg.classList.contains('mismatch'):false, cards: d.cards}; }")
            if st['reveal'] and not seenRev:
                seenRev=True; lossInfo={'t': time.time(), 'state': st}
                pg.screenshot(path=f'{OUT}/v27_hilo_reveal_loss.png')
                # measure how long reveal stays before phase over
                tA=time.time(); dur=None
                while time.time()-tA<2.5:
                    ph=pg.evaluate("() => window.__bluff.getView().debug().hilo.phase")
                    if ph!='play': dur=time.time()-tA; break
                    time.sleep(0.02)
                if lossInfo: lossInfo['holdSec']=dur; lossInfo['endPhase']=pg.evaluate("() => window.__bluff.getView().debug().hilo.phase"); lossInfo['endResult']=pg.evaluate("() => window.__bluff.getView().debug().hilo.result")
            if st['phase']!='play': break
            time.sleep(0.05)
        hands+=1
        time.sleep(0.35)
        if lossInfo: break
        # next hand
        pg.evaluate("() => { const b=document.querySelector('[data-act=\"hilo-start\"]'); if (b && !b.disabled) b.click(); }")
        pywait(pg, "() => { const d=window.__bluff.getView().debug(); return d.hilo && d.hilo.phase==='play'; }", 5)
        time.sleep(0.7)
    check('hi-lo: both cards visible (slot 0 + slot 1) across consecutive hands', len(slotLog)>=1 and any(len(s)==2 for s in slotLog) and all(len(s)>=1 for s in slotLog), slotLog[:4])
    check('hi-lo: losing card revealed FIRST with mismatch tag ~0.7s before streak ends', bool(lossInfo) and '실패' in lossInfo['state']['tag'] and lossInfo['state']['mismatch'] and 0.5 <= (lossInfo.get('holdSec') or 0) <= 1.2 and lossInfo.get('endPhase')=='over', lossInfo)

    print('errors so far:', len(errs), errs[:5], flush=True)
    ctx.close(); b.close()
print('PASS', len(PASS), 'FAIL', len(FAIL), FAIL)
