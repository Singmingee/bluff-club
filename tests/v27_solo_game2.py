# BUCKSHOT ROULETTE v2.7 — SOLO GAMEPLAY REGRESSION (fresh browser per section to avoid swiftshader context exhaustion)
import os, sys, time, json, threading, http.server, socketserver, functools
from playwright.sync_api import sync_playwright
ROOT='/workspace/bluff-club'; PORT=9023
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
    print(('PASS ' if cond else 'FAIL ')+name+(' :: '+str(extra)[:240] if extra!='' else ''), flush=True)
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
def qa(pg, patch): pg.evaluate("(p) => { window.__bluff.getView().qaState(p); return true; }", patch); time.sleep(0.18)
ZERO={'magnifier':0,'drink':0,'cuffs':0,'saw':0,'charge':0,'invert':0,'phone':0,'steal':0}
def new_page(p, viewport={'width':1024,'height':768}):
    b=p.chromium.launch(executable_path=CHROME, args=['--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox','--disable-dev-shm-usage'], env=ENV)
    ctx=b.new_context(viewport=viewport)
    pg=ctx.new_page(); pg.set_default_timeout(25000)
    errs=[]
    pg.on('pageerror', lambda e: (errs.append('PAGEERR '+str(e)[:240]), print(' !! PAGEERR', str(e)[:240], flush=True)))
    pg.on('console', lambda m: (errs.append('CON '+m.text[:180]), print(' !! CON', m.text[:180], flush=True)) if m.type=='error' else None)
    pg.add_init_script(SEED)
    return b, ctx, pg, errs
def openSolo(pg, diff='normal'):
    pg.goto(BASE+f'?net=local#/buckshot?ante=250&diff={diff}&speed=normal&instant=1', wait_until='domcontentloaded')
    return pywait(pg, "() => { const v=window.__bluff.getView(); if(!v||v.name!=='buckshot') return null; const d=v.debug(); return d.scene3d && d.scene3d.ready && !d.busy && !d.loading && !d.drawing && d.phase==='player'; }", 40)
def soloShoot(pg, target):
    pg.evaluate('(t) => { document.querySelector("[data-act=shoot][data-target="+t+"]").click(); }', target)
    time.sleep(0.36)
    pg.evaluate("(t) => { const b=[...document.querySelectorAll('[data-aim-target]')].find(x=>x.getAttribute('data-aim-target')===t); if (b) b.click(); }", target)
def waitPlayer(pg, timeout=25.0):
    t0=time.time()
    while time.time()-t0<timeout:
        try:
            d=dbg(pg)
            if d['phase']=='player' and d['turn']=='player' and not d['busy'] and not d['loading'] and not d['drawing']: return d
        except Exception: pass
        time.sleep(0.1)
    return None

with sync_playwright() as p:
    # ================= SECTION 1: DISPLAY LOCK + DEFIB =================
    print('== A/B. DISPLAY LOCK + DEFIB ==', flush=True)
    b,ctx,pg,errs=new_page(p)
    check('solo instant load ready', bool(openSolo(pg)))
    qa(pg, {'hp':{'player':4,'dealer':4}, 'maxHp':4, 'shells':['L','L','B','B'], 'remaining':{'live':2,'blank':2}, 'comp':{'live':2,'blank':2}, 'items':dict(ZERO), 'ditems':dict(ZERO), 'phase':'player','turn':'player','busy':False,'tension':False,'blackout':{'player':False,'dealer':False}})
    time.sleep(0.3)
    soloShoot(pg, 'dealer')
    held=None; t0=time.time(); compMid=None
    while time.time()-t0<4.0:
        d=dbg(pg)
        if d['display']:
            held=d['display']; compMid=pg.evaluate("() => document.querySelector('.bs-comp').innerText"); break
        time.sleep(0.02)
    check('aim hold: display snapshot exists (pre-blast values)', bool(held), held)
    check('HUD numbers LOCKED during aim hold (pre-blast LIVE 2)', ('LIVE 2' in (compMid or '')) and ('남은 LIVE 2' in (compMid or '')), compMid)
    pg.screenshot(path=f'{OUT}/v27_display_lock_hold.png')
    # page-side tight poll: capture exact HUD text when display clears
    snap=pg.evaluate("""() => new Promise((res) => { const t0=performance.now(); const tick=()=>{ const d=window.__bluff.getView().debug(); if(!d.display){ res({rem:d.remaining, comp: d.comp, hud: document.querySelector('.bs-comp').innerText}); return; } if(performance.now()-t0>3000){ res(null); return; } requestAnimationFrame(tick); }; tick(); })""")
    check('HUD updates at exact blast (post-blast remaining shown, no pre-blast values)', bool(snap) and f"LIVE {snap['rem']['live']}" in snap['hud'] and '남은 LIVE 2' not in snap['hud'], snap)
    waitPlayer(pg, 12)
    # DEFIB surviving hit
    qa(pg, {'hp':{'player':2,'dealer':4}, 'maxHp':4, 'shells':['L','L','L'], 'remaining':{'live':3,'blank':0}, 'comp':{'live':3,'blank':0}, 'items':dict(ZERO), 'ditems':dict(ZERO), 'phase':'player','turn':'player','busy':False,'tension':False,'sawed':False,'dsawed':False,'blackout':{'player':False,'dealer':False},'defibUsed':False})
    time.sleep(0.2)
    def0=dbg(pg)['scene3d']['info']['defibPlays']
    pg.evaluate("() => window.__bluff.getView().qaDealerTurn()")
    seen=None; t0=time.time(); shot=False
    while time.time()-t0<12:
        inf=dbg(pg)['scene3d']['info']
        da=inf['defibAnim']
        if da and da['kind']=='revive' and da['t']>0.75 and da['t']<2.3 and not shot:
            seen=inf; shot=True; pg.screenshot(path=f'{OUT}/v27_defib_closeup.png'); break
        time.sleep(0.03)
    check('surviving hit HP>0: defib close-up exactly at chest-front (0, 0.74, 1.62) centered', bool(seen) and abs(seen['defibPos']['x'])<0.05 and abs(seen['defibPos']['y']-0.74)<0.05 and abs(seen['defibPos']['z']-1.62)<0.05 and seen['defibPos']['vis'], seen['defibPos'] if seen else None)
    d=waitPlayer(pg, 18)
    check('after surviving hit: HP 2→1, defib played once, game continues', bool(d) and d['hp']['player']==1 and d['scene3d']['info']['defibPlays']==def0+1, {'hp':d['hp'] if d else None,'plays':d['scene3d']['info']['defibPlays'] if d else None})
    qa(pg, {'hp':{'player':2,'dealer':4}, 'shells':['L','L','L'], 'remaining':{'live':3,'blank':0}, 'comp':{'live':3,'blank':0}, 'items':dict(ZERO), 'ditems':dict(ZERO), 'phase':'player','turn':'player','busy':False,'tension':False,'sawed':False,'dsawed':False})
    time.sleep(0.2)
    pg.evaluate("() => window.__bluff.getView().qaDealerTurn()")
    d=waitPlayer(pg, 18)
    check('second surviving hit triggers defib AGAIN (every HP>0 hit)', bool(d) and d['hp']['player']==1 and d['scene3d']['info']['defibPlays']==def0+2, d['scene3d']['info']['defibPlays'] if d else None)
    # DEFIB HP===0
    qa(pg, {'hp':{'player':1,'dealer':4}, 'shells':['L','L','L'], 'remaining':{'live':3,'blank':0}, 'comp':{'live':3,'blank':0}, 'items':dict(ZERO), 'ditems':dict(ZERO), 'phase':'player','turn':'player','busy':False,'tension':False,'sawed':False,'dsawed':False})
    time.sleep(0.2)
    defB=dbg(pg)['scene3d']['info']['defibPlays']
    pg.evaluate("() => window.__bluff.getView().qaDealerTurn()")
    t0=time.time(); done=None; revived=False
    while time.time()-t0<16:
        d=dbg(pg)
        if d['scene3d']['info']['defibPlays']!=defB: revived=True
        if d['phase']=='gameOver' or d.get('over') is not None: done=d; break
        time.sleep(0.05)
    time.sleep(0.4); print('   death state:', done['phase'] if done else None, (done or {}).get('over'), 'errs', len(errs), errs[:2], flush=True)
    try: pg.screenshot(path=f'{OUT}/v27_defib_death.png')
    except Exception as e: print('   shot fail', str(e)[:80], flush=True)
    check('HP===0: clean defeat (gameOver, over.win=false) and defib NEVER fired', bool(done) and not revived and done['scene3d']['info']['defibPlays']==defB and done['over'] and done['over'].get('win') is False, {'phase':done['phase'] if done else None,'over':done['over'] if done else None,'revived':revived})
    print('  section1 errors:', len(errs), errs[:3], flush=True)
    b.close()

    # ================= SECTION 2: CUFFS (#33856) + DEALER AIM/GUN (#33840) =================
    print('== C/D. CUFFS + DEALER AIM/GUN ==', flush=True)
    b,ctx,pg,errs=new_page(p)
    check('solo ready (C/D)', bool(openSolo(pg)))
    time.sleep(0.3)
    qa(pg, {'hp':{'player':6,'dealer':6}, 'maxHp':6, 'shells':['B','L','L','L'], 'remaining':{'live':3,'blank':1}, 'comp':{'live':3,'blank':1},
            'items':dict(ZERO, cuffs=1), 'ditems':dict(ZERO), 'phase':'player','turn':'player','busy':False,'tension':False,'sawed':False,'dsawed':False,'cuffed':False,'playerCuffed':False,'blackout':{'player':False,'dealer':False},'defibUsed':False})
    time.sleep(0.2)
    pg.evaluate("() => document.querySelector('.bs-item[data-item=\"cuffs\"]').click()"); time.sleep(0.25)
    pg.evaluate("() => { const b=document.querySelector('[data-act=\"item-use\"]'); if (b) b.click(); }")
    ok=pywait(pg, "() => { const d=window.__bluff.getView().debug(); return !d.busy && d.cuffed===true; }", 6)
    check('cuffs applied (cuffed=true)', bool(ok))
    time.sleep(0.3)
    soloShoot(pg, 'self')
    d=waitPlayer(pg, 12)
    check('cuffs → self BLANK: extra turn kept AND cuffs released immediately', bool(d) and d['turn']=='player' and d['cuffed'] is False and any('수갑 해제' in l for l in d['log']), {'turn':d['turn'] if d else None,'cuffed':d['cuffed'] if d else None,'log':d['log'][:2] if d else None})
    pg.screenshot(path=f'{OUT}/v27_cuffs_released.png')
    soloShoot(pg, 'dealer')
    ok=pywait(pg, "() => { const d=window.__bluff.getView().debug(); return d.phase==='dealer' && !d.busy; }", 10)
    d=dbg(pg)
    check('then next shot passes turn to dealer (no 3rd consecutive player turn)', bool(ok) and d['turn']=='dealer' and d['cuffed'] is False, {'turn':d['turn'],'cuffed':d['cuffed'],'hp':d['hp']})
    # playerCuffed 2 dealer shots
    print('  .. playerCuffed 2-shot check', flush=True)
    pg.goto(BASE+'?net=local#/buckshot?ante=250&diff=normal&speed=normal&instant=1', wait_until='domcontentloaded')
    ok=pywait(pg, "() => { const v=window.__bluff.getView(); if(!v||v.name!=='buckshot') return null; const d=v.debug(); return d.scene3d && d.scene3d.ready && d.phase==='player' && !d.busy && !d.loading && !d.drawing; }", 40)
    time.sleep(0.3)
    qa(pg, {'hp':{'player':6,'dealer':6}, 'maxHp':6, 'shells':['L','L','L','L'], 'remaining':{'live':4,'blank':0}, 'comp':{'live':4,'blank':0}, 'items':dict(ZERO), 'ditems':dict(ZERO),
            'phase':'dealer','turn':'dealer','busy':False,'tension':False,'sawed':False,'dsawed':False,'cuffed':False,'playerCuffed':True,'blackout':{'player':False,'dealer':False},'defibUsed':False})
    time.sleep(0.2)
    pg.evaluate("() => window.__bluff.getView().qaDealerTurn()")
    shots=[]; lastHp=6; t0=time.time(); done=None
    while time.time()-t0<50:
        d=dbg(pg)
        if d['hp']['player']!=lastHp: shots.append(lastHp-d['hp']['player']); lastHp=d['hp']['player']
        if d['phase']=='player' and d['turn']=='player' and not d['busy']: done=d; break
        time.sleep(0.06)
    check('playerCuffed: dealer shoots exactly 2 times (hp 6→4), then player turn, cuffs consumed', bool(done) and done['hp']['player']==4 and shots==[1,1] and done['playerCuffed'] is False, {'hp':done['hp']['player'] if done else None,'shots':shots,'turn':done['turn'] if done else None})
    # dealer self-blank flicker & post-shot gun
    print('  .. dealer self-shot + post-shot gun', flush=True)
    pg.goto(BASE+'?net=local#/buckshot?ante=250&diff=normal&speed=normal&instant=1', wait_until='domcontentloaded')
    ok=pywait(pg, "() => { const v=window.__bluff.getView(); if(!v||v.name!=='buckshot') return null; const d=v.debug(); return d.scene3d && d.scene3d.ready && d.phase==='player' && !d.busy && !d.loading && !d.drawing; }", 40)
    time.sleep(0.3)
    qa(pg, {'hp':{'player':6,'dealer':6}, 'maxHp':6, 'shells':['B','B','B'], 'remaining':{'live':0,'blank':3}, 'comp':{'live':0,'blank':3}, 'items':dict(ZERO), 'ditems':dict(ZERO),
            'phase':'dealer','turn':'dealer','busy':False,'tension':False,'sawed':False,'dsawed':False,'cuffed':False,'playerCuffed':False,'blackout':{'player':False,'dealer':False},'defibUsed':False})
    time.sleep(0.2)
    pg.evaluate("() => window.__bluff.getView().qaDealerTurn()")
    sawSelf=False; bad=[]; t0=time.time()
    while time.time()-t0<8:
        d=dbg(pg); inf=d['scene3d']['info']
        if inf['dealerGunMode']=='self': sawSelf=True
        if inf['dealerGunVisible'] and abs(inf['gunYaw'])>0.25: bad.append({'dealerUpYaw':inf['gunYaw']})
        if inf['gunPivotVisible'] and abs(inf['gunYaw'])>1.2: bad.append({'gunPivotSelf':inf['gunYaw']})
        if d['shells'] and len(d['shells'])<3: break
        time.sleep(0.03)
    check('dealer self BLANK: dealer gun aims at self, zero player-gun self-aim flicker', sawSelf and len(bad)==0, {'sawSelf':sawSelf,'bad':bad[:2]})
    # dealer live → player, then check player gun rests on table
    time.sleep(1.0)
    qa(pg, {'hp':{'player':6,'dealer':6}, 'shells':['L','L','L'], 'remaining':{'live':3,'blank':0}, 'comp':{'live':3,'blank':0}, 'phase':'dealer','turn':'dealer','busy':False,'tension':False,'sawed':False,'dsawed':False})
    time.sleep(0.8)
    d=waitPlayer(pg, 30)
    time.sleep(0.4)
    inf=dbg(pg)['scene3d']['info']
    check('after dealer shot: player gun at rest on table (gunPivot visible, yaw≈0), dealer gun lowered', bool(d) and inf['gunPivotVisible'] and abs(inf['gunYaw'])<0.35 and not inf['dealerGunVisible'], inf)
    pg.screenshot(path=f'{OUT}/v27_post_dealer_shot.png')
    print('  section2 errors:', len(errs), errs[:3], flush=True)
    b.close()

    # ================= SECTION 3: INVERTER / HARDCORE / PHONE / CRATE =================
    print('== E/F/G. INVERTER + HARDCORE + PHONE + CRATE ==', flush=True)
    b,ctx,pg,errs=new_page(p)
    check('solo ready (E)', bool(openSolo(pg)))
    time.sleep(0.3)
    qa(pg, {'hp':{'player':4,'dealer':4}, 'maxHp':4, 'shells':['L','B','L','B'], 'remaining':{'live':2,'blank':2}, 'comp':{'live':2,'blank':2}, 'items':dict(ZERO, invert=1), 'ditems':dict(ZERO), 'phase':'player','turn':'player','busy':False,'tension':False,'sawed':False,'dsawed':False,'inverted':False,'blackout':{'player':False,'dealer':False},'defibUsed':False})
    time.sleep(0.3)
    pg.evaluate("() => document.querySelector('.bs-item[data-item=\"invert\"]').click()"); time.sleep(0.25)
    pg.evaluate("() => { const b=document.querySelector('[data-act=\"item-use\"]'); if (b) b.click(); }")
    ok=pywait(pg, "() => { const d=window.__bluff.getView().debug(); return d.inverted===true && !d.busy; }", 8)
    time.sleep(0.3)
    comp=pg.evaluate("() => document.querySelector('.bs-comp').innerText")
    check('inverter: HUD masked LIVE ?? · BLANK ??', bool(ok) and 'LIVE ??' in comp and 'BLANK ??' in comp, comp)
    pg.screenshot(path=f'{OUT}/v27_inverter_crt.png')
    # phone
    qa(pg, {'shells':['L','B','L','B','B'], 'remaining':{'live':2,'blank':3}, 'comp':{'live':2,'blank':3}, 'items':dict(ZERO, phone=1), 'inverted':False, 'tension':False, 'busy':False, 'phase':'player','turn':'player'})
    time.sleep(0.3)
    pg.evaluate("() => document.querySelector('.bs-item[data-item=\"phone\"]').click()"); time.sleep(0.25)
    pg.evaluate("() => { const b=document.querySelector('[data-act=\"item-use\"]'); if (b) b.click(); }")
    ok=pywait(pg, "() => { const d=window.__bluff.getView().debug(); return d.prediction && !d.busy; }", 8)
    time.sleep(0.6)
    d=dbg(pg); pred=d['prediction']
    sub=pg.evaluate("() => { const e=document.querySelector('.bs3d-subtitle'); return e? e.innerText : ''; }")
    hudPred=pg.evaluate("() => { const e=document.querySelector('.bs-pred'); return e? e.innerText : ''; }")
    exp=(f"앞으로 {pred['idx']+1}번째 탄" if pred and pred['idx']>0 else "바로 다음 탄") if pred else None
    check('phone: ordinal-only phrase, NO remaining counts leaked (subtitle + HUD)', bool(pred) and 0<=pred['idx']<5 and (exp in (sub or '') or exp in (hudPred or '')) and '남은' not in (sub or '') and '남은' not in (hudPred or ''), {'pred':pred,'sub':sub[:100],'hud':hudPred})
    check('phone: predicted type matches actual shell at idx', bool(pred) and pred['type']==d['shells'][pred['idx']], {'pred':pred,'shells':d['shells']})
    pg.screenshot(path=f'{OUT}/v27_phone.png')
    # crate dealing
    qa(pg, {'shells':['B'], 'remaining':{'live':0,'blank':1}, 'comp':{'live':0,'blank':1}, 'items':dict(ZERO), 'ditems':dict(ZERO), 'inverted':False, 'tension':False, 'busy':False, 'phase':'player','turn':'player','sawed':False,'dsawed':False})
    time.sleep(0.3)
    soloShoot(pg, 'self')
    crateTxt=None; t0=time.time()
    while time.time()-t0<12:
        try:
            dd=pg.evaluate("() => { const d=window.__bluff.getView().debug(); return {drawing:d.drawing, loading:d.loading, phase:d.phase}; }")
            if dd['drawing'] or dd['loading'] or dd['phase']=='reload':
                crateTxt=pg.evaluate("() => document.body.innerText")
                pg.screenshot(path=f'{OUT}/v27_crate_dealing.png')
                if dd['drawing'] and not dd['loading']: break
        except Exception: pass
        time.sleep(0.1)
    txt=crateTxt or ''
    check('supply crate dealing: no verbose item-list text / crate-last removed', ('각자' not in txt) and ('개씩' not in txt) and not pg.evaluate("() => !!document.querySelector('.bs-crate-last')"), {'len':len(txt)})
    waitPlayer(pg, 25)
    # hardcore fresh page
    pg.goto(BASE+'?net=local#/buckshot?ante=250&diff=hardcore&speed=normal&instant=1', wait_until='domcontentloaded')
    ok=pywait(pg, "() => { const v=window.__bluff.getView(); if(!v||v.name!=='buckshot') return null; const d=v.debug(); return d.scene3d && d.scene3d.ready && !d.busy && !d.loading && !d.drawing && d.phase==='player'; }", 40)
    time.sleep(0.5)
    d2=dbg(pg); comp2=pg.evaluate("() => document.querySelector('.bs-comp').innerText")
    check('hardcore solo: counts hidden from start (LIVE ?? + 하드코어 note)', bool(ok) and d2['hardcore'] and d2['masked'] and 'LIVE ??' in comp2 and '하드코어' in comp2, comp2)
    pg.screenshot(path=f'{OUT}/v27_hardcore_crt.png')
    print('  section3 errors:', len(errs), errs[:3], flush=True)
    b.close()

    # ================= SECTION 4: HI-LOW =================
    print('== H. HI-LOW ==', flush=True)
    b,ctx,pg,errs=new_page(p)
    pg.goto(BASE+'?net=local#/minigames?game=hilo', wait_until='domcontentloaded')
    ok=pywait(pg, "() => window.__bluff.getView() && window.__bluff.getView().name === 'minigames'", 10)
    time.sleep(1.2)
    quotaTxt=pg.evaluate("() => { const q=document.querySelector('#mgQuota'); return q? q.innerText : ''; }")
    check('admin unlimited: minigame quota shows ∞', '∞' in quotaTxt, quotaTxt)
    pg.evaluate("() => { const b=document.querySelector('[data-act=\"hilo-start\"]'); if(b) b.click(); }")
    ok=pywait(pg, "() => { const d=window.__bluff.getView().debug(); return d.hilo && d.hilo.phase==='play' && d.hilo.cur && d.hilo.cards && d.hilo.cards.length>=1; }", 12)
    check('hi-lo started; first card on stage', bool(ok))
    time.sleep(0.9)
    hands=0; slotLog=[]; lossInfo=None
    for step in range(10):
        h=dbg(pg)['hilo']
        if h['phase']!='play' or not h['cur']: break
        cards=pg.evaluate("() => window.__bluff.getView().debug().hilo.cards")
        slotLog.append([(c['slot'], c['meshes'], c['rotY']) for c in cards])
        cur=h['cur']['r']
        dirn=('high' if cur>=9 else 'low') if h['streak']>=2 else ('high' if cur<=7 else 'low')
        if h['streak']<2 and step>=2: dirn=('high' if cur>=8 else 'low')
        pg.evaluate("(d) => { const b=document.querySelector('[data-act=\"hilo-'+d+'\"]'); if (b) b.click(); }", dirn)
        t0=time.time(); seenRev=False
        while time.time()-t0<4.0:
            st=pg.evaluate("() => { const d=window.__bluff.getView().debug().hilo; const tag=document.querySelector('.hl-mismatch-tag'); const stg=document.querySelector('.mg-stage'); return {phase:d.phase, streak:d.streak, reveal:!!d.reveal, tag: tag? tag.innerText : '', mismatch: stg? stg.classList.contains('mismatch'):false}; }")
            if st['reveal'] and not seenRev:
                seenRev=True; lossInfo={'state':st}
                pg.screenshot(path=f'{OUT}/v27_hilo_reveal_loss.png')
                tA=time.time()
                while time.time()-tA<2.5:
                    ph=pg.evaluate("() => window.__bluff.getView().debug().hilo.phase")
                    if ph!='play':
                        lossInfo['holdSec']=time.time()-tA; lossInfo['endPhase']=ph; lossInfo['endResult']=pg.evaluate("() => window.__bluff.getView().debug().hilo.result"); break
                    time.sleep(0.02)
            if st['phase']!='play': break
            time.sleep(0.05)
        hands+=1; time.sleep(0.35)
        if lossInfo: break
        pg.evaluate("() => { const b=document.querySelector('[data-act=\"hilo-start\"]'); if (b && !b.disabled) b.click(); }")
        pywait(pg, "() => { const d=window.__bluff.getView().debug(); return d.hilo && d.hilo.phase==='play'; }", 5)
        time.sleep(0.75)
    check('hi-lo: cards stay visible across consecutive hands (slot0 + slot1 both present)', len(slotLog)>=2 and any(len(s)==2 for s in slotLog), slotLog[:4])
    check('hi-lo: losing card revealed FIRST w/ mismatch tag ~0.7s before streak ends', bool(lossInfo) and '실패' in lossInfo['state']['tag'] and lossInfo['state']['mismatch'] and 0.5<=(lossInfo.get('holdSec') or 0)<=1.3 and lossInfo.get('endPhase')=='over', {k:lossInfo[k] for k in lossInfo if k!='state'} if lossInfo else None)
    print('  section4 errors:', len(errs), errs[:3], flush=True)
    b.close()

    # ================= SECTION 5: BRIEFCASE (#33875) =================
    print('== I. BRIEFCASE ==', flush=True)
    b,ctx,pg,errs=new_page(p)
    check('solo ready (I)', bool(openSolo(pg)))
    time.sleep(0.3)
    pg.evaluate("() => window.__bluff.getView().qaBriefcase()")
    ok=pywait(pg, "() => { const d=window.__bluff.getView().debug(); return d.casePrompt === true; }", 12)
    time.sleep(1.3) # let push-in finish
    inf=dbg(pg)['scene3d']['info']; bc=inf.get('briefcase')
    check('briefcase CLOSED: lid fully sealed (1.52 rad), frontal (rotY 0), grounded on table (minY≈0.006), clean stage', bool(ok) and bool(bc) and abs(bc['lidRotX']-1.52)<0.02 and abs(bc['rotY'])<0.01 and abs(bc['minY']-0.006)<0.03 and bc['clean'] and bc['traysVisible']==0 and bc['shells']==0, bc)
    style=pg.evaluate("() => { const o=document.querySelector('.bs-over.case-prompt'); const h=document.querySelector('.bs3d'); const btn=document.querySelector('.bs-case-open'); const b=btn?btn.getBoundingClientRect():null; const cs=o?getComputedStyle(o):null; return o? {bg:cs.backgroundColor, bf:cs.backdropFilter||cs.webkitBackdropFilter, align:cs.alignItems, hudOp: h?getComputedStyle(h.querySelector('#bsHud')||h.querySelector('.bs-hud')||document.createElement('div')).opacity:'', btnBottom: b? Math.round(b.bottom):0, vh: window.innerHeight, btnH: b? Math.round(b.height):0, btnW: b? Math.round(b.width):0 }: null; }")
    check('case prompt: NO blur, slim bottom prompt (button near bottom, low height)', bool(style) and 'rgba(0, 0, 0, 0)' in (style['bg'] or '') and (style['bf'] in (None,'none','')) and style['btnBottom']>style['vh']-90 and style['btnH']<110, style)
    check('case stage: HUD hidden (opacity 0)', (style or {}).get('hudOp')=='0', (style or {}).get('hudOp'))
    pg.screenshot(path=f'{OUT}/v27_briefcase_closed.png')
    pg.evaluate("() => document.querySelector('.bs-over.case-prompt').click()")
    time.sleep(1.3)
    inf2=dbg(pg)['scene3d']['info']; bc2=inf2.get('briefcase')
    check('briefcase OPENED: hinge rotated open (lidRotX≈0.03), grounded, still clean', bool(bc2) and abs(bc2['lidRotX']-0.03)<0.06 and abs(bc2['minY']-0.006)<0.03 and bc2['clean'], bc2)
    pg.screenshot(path=f'{OUT}/v27_briefcase_opened.png')
    print('  section5 errors:', len(errs), errs[:3], flush=True)
    b.close()

    # ================= SECTION 6: LEAK PROBE (item 5) =================
    print('== J. LEAK PROBE ==', flush=True)
    b,ctx,pg,errs=new_page(p)
    check('solo ready (J)', bool(openSolo(pg)))
    time.sleep(2.0)
    inf0=dbg(pg)['scene3d']['info']['mem']
    qa(pg, {'hp':{'player':10,'dealer':10}, 'maxHp':10, 'shells':['B']*25, 'remaining':{'live':0,'blank':25}, 'comp':{'live':0,'blank':25}, 'items':dict(ZERO), 'ditems':dict(ZERO), 'phase':'player','turn':'player','busy':False,'tension':False,'inverted':False,'blackout':{'player':False,'dealer':False}})
    time.sleep(0.4)
    for i in range(20):
        soloShoot(pg, 'self')
        ok=pywait(pg, "(n) => { const d=window.__bluff.getView().debug(); return d.shells.length <= n && d.phase==='player' && !d.busy && !d.drawing && !d.loading; }".replace('(n) =>','(n) =>') if False else "() => { const d=window.__bluff.getView().debug(); return d.phase==='player' && !d.busy && !d.drawing && !d.loading && !d.display; }", 6)
        time.sleep(0.15)
        if not ok: print('   shot wait timeout at', i, flush=True); break
    # live VFX path x10
    pg.evaluate("() => window.__bluff.getView().qaVfx(10)")
    time.sleep(2.8)
    pg.evaluate("() => window.__bluff.getView().qaClearShells()")
    time.sleep(0.6)
    inf1=dbg(pg)['scene3d']['info']['mem']
    dg=inf1['geometries']-inf0['geometries']; dt=inf1['textures']-inf0['textures']; dc=inf1['children']-inf0['children']
    check('leak probe: after 20 shots + 10 live VFX, geometries/textures/scene children stay flat', abs(dg)<=2 and abs(dt)<=1 and abs(dc)<=4, {'before':inf0,'after':inf1,'delta':{'geo':dg,'tex':dt,'children':dc}})
    # round transitions (1R → 2R → 3R) re-check
    pg.evaluate("() => window.__bluff.getView().qaRound(2)"); time.sleep(4.0)
    pg.evaluate("() => window.__bluff.getView().qaRound(3)"); time.sleep(4.0)
    pg.evaluate("() => { const d=window.__bluff.getView().debug(); return d; }")
    inf2=dbg(pg)['scene3d']['info']['mem']
    check('leak probe: after round 2→3 transitions memory still flat', abs(inf2['geometries']-inf0['geometries'])<=3 and abs(inf2['textures']-inf0['textures'])<=1 and abs(inf2['children']-inf0['children'])<=4, {'before':inf0,'after':inf2})
    print('  section6 errors:', len(errs), errs[:3], flush=True)
    b.close()

print('PASS', len(PASS), 'FAIL', len(FAIL), FAIL)
