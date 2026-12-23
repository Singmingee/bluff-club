# BUCKSHOT ROULETTE v2.7.1 — EMERGENCY HOTFIX QA
#  1) #34371 multi → lobby → solo: multi scoreboard ('WAITING FOR PLAYERS…') never leaks into solo
#  2) #34374 Hi-Low razor-sharp 512×716 per-card textures (only 2 live, disposed, correct orientation)
#  3) #34413 3D defibrillator removed — HP>0 surviving hit = blackout → white flash + shock sound; HP 0 = no flash
#  4) #34424 single-source BGM / no stacked audio on fast view switches
import os, sys, time, json, threading, http.server, socketserver, functools
from playwright.sync_api import sync_playwright
ROOT='/workspace/bluff-club'; PORT=int(os.environ.get('PORT','9031')); OUT=f'{ROOT}/screenshots/v271'; os.makedirs(OUT, exist_ok=True)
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
def seed(theme='classic'):
    return """
localStorage.clear();
const prof={ nickname:'승민', username:'Singmingee', chips:777777, bestChips:9999, streak:0, bestStreak:0, lastDaily:null, lastBailout:0, muted:true, wildOn:true, difficulty:'normal', pace:'normal', ante:250, history:[], stats:{}, lbMe:{net:0,wins:0,played:0},
 diffCleared:{easy:true,normal:true,hard:true}, bank:0, bankLog:[], minigame:{day:null,used:0}, lastRoomPass:'',
 shop:{ owned:{ felt:['emerald'], finish:['gunmetal'], crt:['emerald'], title:['rookie','deadeye'], mask:['gas_black'], gunmodel:['base'], cardskin:['classic','vintage','anime','cyberpunk'], emote:['basic','devil','skull'] }, equipped:{ felt:'emerald', finish:'gunmetal', crt:'emerald', title:'deadeye', mask:null, gunmodel:'base', cardskin:'THEME', emote:'basic' } }, updatedAt:Date.now() };
localStorage.setItem('bluffclub.accounts.v1', JSON.stringify({ singmingee:{ norm:'singmingee', username:'Singmingee', salt:'x', hash:'y', createdAt:1, updatedAt:1, profile:prof } }));
localStorage.setItem('bluffclub.session.v1', JSON.stringify({ norm:'singmingee' }));
localStorage.setItem('bluffclub.whatsnew.shown.v1','v2.7.1');
localStorage.setItem('bluffclub.update.dismissed.v1','v2.7.1');
window.__BLUFF_QA__={skippedGlide:true, speed:1.6, dtMax:0.3, noCloudPush:true};
""".replace('THEME', theme)
PASS=[]; FAIL=[]
def check(name, cond, extra=''):
    print(('PASS ' if cond else 'FAIL ')+name+(' :: '+str(extra)[:300] if extra!='' else ''), flush=True)
    (PASS if cond else FAIL).append(name)
def pywait(pg, expr, timeout=35.0, every=0.1, arg=None):
    t0=time.time(); last=None
    while time.time()-t0<timeout:
        try:
            last=pg.evaluate(expr, arg) if arg is not None else pg.evaluate(expr)
            if last: return last
        except Exception as e: last='ERR '+str(e)[:100]
        time.sleep(every)
    return None
def click(pg, sel):
    return pg.evaluate("s => { const b=document.querySelector(s); if (b && !b.disabled) { b.click(); return true; } return false; }", sel)
def dbg(pg): return pg.evaluate("() => window.__bluff.getView().debug()")
def newtab(ctx, label, errs, theme='classic'):
    pg=ctx.new_page(); pg.set_default_timeout(25000)
    pg.on('pageerror', lambda e: (errs.append(f'[{label}] PAGEERR '+str(e)[:220]), print(' !!', label, 'PAGEERR', str(e)[:220], flush=True)))
    pg.on('console', lambda m: (errs.append(f'[{label}] CON '+m.text[:160]), print(' !!', label, 'CON', m.text[:160], flush=True)) if m.type=='error' else None)
    pg.add_init_script(seed(theme))
    return pg
def wait_mp_ready(pg, timeout=70):
    return pywait(pg, "(() => { const v=window.__bluff.getView(); if(!v||!v.debug) return false; const d=v.debug(); return d.screen==='buckshot-mp' && d.scene3d && d.scene3d.ready===true && d.state && d.state.phase==='play' && !d.spectating; })()", timeout)
def waitPlayer(pg, timeout=25.0):
    ok=pywait(pg, "(() => { const d=window.__bluff.getView().debug(); return d.phase==='player' && d.turn==='player' && !d.busy && !d.loading && !d.drawing; })()", timeout)
    return dbg(pg) if ok else None
def qa(pg, patch):
    pg.evaluate("(p) => { window.__bluff.getView().qaState(p); return true; }", patch); time.sleep(0.15)

with sync_playwright() as p:
    b=p.chromium.launch(executable_path=CHROME, args=['--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox','--disable-dev-shm-usage'], env=ENV)

    # ================= 1) MULTI → LOBBY → SOLO (scoreboard leak) =================
    print('== 1. MULTI → LOBBY → SOLO ==', flush=True)
    ctx=b.new_context(viewport={'width':1024,'height':768})
    errs=[]
    A=newtab(ctx,'HOST',errs); B=newtab(ctx,'GUEST',errs)
    A.goto(BASE+'?net=local#/multi', wait_until='domcontentloaded')
    pywait(A, "() => !!document.querySelector('.me-gtile')", 20); time.sleep(0.4)
    click(A, '[data-act="pick-game"][data-game="buckshot"]'); time.sleep(0.12)
    click(A, '[data-act="pick-max"][data-v="2"]'); time.sleep(0.12)
    click(A, '[data-act="pick-bots"][data-v="0"]'); time.sleep(0.12)
    click(A, '[data-act="pick-mode"][data-v="quick"]'); time.sleep(0.12)
    click(A, '[data-act="create"]')
    pywait(A, "() => !!document.querySelector('.room-wrap')", 20); time.sleep(0.4)
    code=A.evaluate("() => document.querySelector('#roomCodeText').innerText.trim()")
    B.goto(BASE+'?net=local#/multi', wait_until='domcontentloaded')
    pywait(B, "() => !!document.querySelector('#meCodeInput')", 20); time.sleep(0.3)
    B.fill('#meCodeInput', code); time.sleep(0.15); click(B, '[data-act="join"]')
    pywait(B, "() => !!document.querySelector('.room-wrap') && !!document.querySelector('[data-act=\"ready\"]')", 20); time.sleep(0.4)
    for _ in range(6):
        B.evaluate("() => { const b=document.querySelector('[data-act=\"ready\"]'); if (b && !b.innerText.includes('준비 완료')) b.click(); }")
        time.sleep(0.4)
        if pywait(A, "() => { const b=document.querySelector('[data-act=\"start\"]'); return !!(b && !b.disabled); }", 2): break
    click(A, '[data-act="start"]')
    okA=wait_mp_ready(A); okB=wait_mp_ready(B)
    check('multi 2P match started on both tabs', bool(okA) and bool(okB))
    # multi scene has the shared scoreboard visible
    sc_multi=A.evaluate("() => { const s=window.__BS_SCENES__.at(-1); return { hasScore: !!(s&&s.scoreWrap), vis: !!(s&&s.scoreWrap&&s.scoreWrap.visible), mode: s&&s.mode }; }")
    check('multi scene shows the shared scoreboard', sc_multi.get('hasScore') and sc_multi.get('vis') and sc_multi.get('mode')=='multi', sc_multi)
    # HOST leaves the table → lobby (in-app SPA navigation, same JS session)
    click(A, '[data-act="mp-leave"]')
    pywait(A, "() => !!document.querySelector('.modal-back .btn-crimson, .modal-back .btn-gold')", 5); time.sleep(0.25)
    A.evaluate("() => { const bs=[...document.querySelectorAll('.modal-back button')].filter(b=>/나가기/.test(b.innerText)); if (bs.length) bs[bs.length-1].click(); }")
    ok=pywait(A, "() => window.__bluff.getView() && window.__bluff.getView().name === 'lobby'", 14)
    check('host returns to lobby after leaving multi', bool(ok))
    time.sleep(0.8)
    # go solo via SPA route (instant play)
    A.evaluate("() => window.__bluff.go('#/buckshot?ante=250&diff=normal&speed=normal&instant=1')")
    ok=pywait(A, "() => { const v=window.__bluff.getView(); if (!v || v.name!=='buckshot') return false; const d=v.debug(); return d.scene3d && d.scene3d.ready && d.phase==='player' && !d.busy; }", 60)
    check('solo duel starts after multi→lobby (SPA)', bool(ok))
    time.sleep(1.0)
    sc=A.evaluate("""() => { const s=window.__BS_SCENES__.at(-1); const st=window.__bluff.getView().debug();
      return { mode: s&&s.mode, hasScore: !!(s&&s.scoreWrap), vis: !!(s&&s.scoreWrap&&s.scoreWrap.visible), hasDefib: !!(s&&s.defib),
               defibVis: !!(s&&s.defib&&s.defib.visible), seatFigs: (s&&s.seatFigures)?s.seatFigures.length:0,
               seated: s&&s.seatFigures?s.seatFigures.filter(f=>f.visible).length:0,
               waitTxt: document.body.innerText.includes('WAITING FOR PLAYERS'), scoreCalls: (s&&s._drawScoreCalls)||0,
               scenes: (window.__BS_SCENES__||[]).length }; }""")
    check('solo scene: no multi scoreboard object/visible (no WAITING FOR PLAYERS leak)', sc['mode']=='solo' and (not sc['hasScore'] or not sc['vis']) and not sc['waitTxt'], sc)
    check('solo scene: seat figures hidden · 3D defibrillator never built', sc['seated']==0 and not sc['hasDefib'], sc)
    A.screenshot(path=f'{OUT}/v271_mp_to_solo_clean.png')
    try: B.close()
    except Exception: pass
    # audio single-source after rapid multi→lobby→solo
    au=A.evaluate("""() => { const a=window.__bluff.audio; return { kind:a._bgmKind, active:a._bgmActiveKind, node:!!a._bgmNode, el:!!a._bgmAudioEl,
      fading:a._bgmFading?a._bgmFading.size:-1, amb:!!a._ambNode, ambWanted:!!a._ambWanted }; }""")
    # rapid switches: previous fading source is hard-stopped → never more than 1 fading + 1 active source
    A.evaluate("() => { const a=window.__bluff.audio; a.startHomeBgm(); a.startIngameBgm(); a.startHomeBgm(); a.startIngameBgm(); }")
    time.sleep(0.1)
    au2=A.evaluate("() => { const a=window.__bluff.audio; return { fading:a._bgmFading.size, node:!!a._bgmNode, el:!!a._bgmAudioEl, kind:a._bgmKind }; }")
    time.sleep(0.8)
    au3=A.evaluate("() => { const a=window.__bluff.audio; return { fading:a._bgmFading.size, node:!!a._bgmNode, el:!!a._bgmAudioEl, kind:a._bgmKind, active:a._bgmActiveKind }; }")
    check('audio: single-source BGM (≤1 fading + ≤1 live source on rapid switches)', au2['fading']<=1 and not (au2['node'] and au2['el']) and au3['fading']==0 and not (au3['node'] and au3['el']), {'rapid':au2,'settled':au3})
    # ================= 3) DEFIB REMOVAL (same solo page) =================
    print('== 3. DEFIB REMOVAL ==', flush=True)
    qa(A, {'hp':{'player':2,'dealer':4}, 'maxHp':4, 'shells':['L','L','L'], 'remaining':{'live':3,'blank':0}, 'comp':{'live':3,'blank':0},
            'items':{'magnifier':0,'drink':0,'cuffs':0,'saw':0,'charge':0,'invert':0,'phone':0,'steal':0}, 'ditems':{'magnifier':0,'drink':0,'cuffs':0,'saw':0,'charge':0,'invert':0,'phone':0,'steal':0},
            'phase':'player','turn':'player','busy':False,'tension':False,'sawed':False,'dsawed':False,'blackout':{'player':False,'dealer':False},'defibUsed':False})
    time.sleep(0.2)
    A.evaluate("() => { const fl=document.querySelector('#bs3dDefibFlash'); if (fl) fl.classList.remove('show'); }")
    A.evaluate("() => window.__bluff.getView().qaDealerTurn()")
    flash_seen=False; t0=time.time(); shot=False; defib_during=False
    while time.time()-t0<30.0:
        try:
            s=A.evaluate("() => { const fl=document.querySelector('#bs3dDefibFlash'); const sc=window.__BS_SCENES__.at(-1); const inf=sc.qaInfo(); return { flash: !!(fl&&fl.classList.contains('show')), defibPlays: inf.defibPlays||0, defibAnim: inf.defibAnim, defibPos: inf.defibPos }; }")
            if s['flash'] and not shot:
                shot=True; flash_seen=True
                A.screenshot(path=f'{OUT}/v271_hit_flash.png')
            if s['defibAnim']: defib_during=True
            if flash_seen and (s['defibPlays'] or 0)==0: break
        except Exception as e:
            pass
        time.sleep(0.08)
    d=waitPlayer(A, 30)
    check('surviving hit (HP>0): HP 2→1, player turn back', bool(d) and d['hp']['player']==1, d['hp'] if d else None)
    sfin=A.evaluate("() => { const sc=window.__BS_SCENES__.at(-1); const inf=sc.qaInfo(); return { defibPlays: inf.defibPlays||0, defibAnim: inf.defibAnim, defibPos: inf.defibPos }; }")
    check('surviving hit: white flash played · 3D defib never used (0 plays, no model)', flash_seen and (not defib_during) and sfin['defibPlays']==0 and not sfin['defibAnim'] and sfin['defibPos'] is None, sfin)
    # HP===0 death → NO flash, clean blackout → game over
    qa(A, {'hp':{'player':1,'dealer':4}, 'shells':['L','L','L'], 'remaining':{'live':3,'blank':0}, 'comp':{'live':3,'blank':0},
            'items':{'magnifier':0,'drink':0,'cuffs':0,'saw':0,'charge':0,'invert':0,'phone':0,'steal':0}, 'ditems':{'magnifier':0,'drink':0,'cuffs':0,'saw':0,'charge':0,'invert':0,'phone':0,'steal':0},
            'phase':'player','turn':'player','busy':False,'tension':False,'sawed':False,'dsawed':False})
    time.sleep(0.2)
    A.evaluate("() => { const fl=document.querySelector('#bs3dDefibFlash'); if (fl) fl.classList.remove('show'); }")
    A.evaluate("() => window.__bluff.getView().qaDealerTurn()")
    death_flash=False; t0=time.time(); over=False
    while time.time()-t0<35.0:
        try:
            s=A.evaluate("() => { const fl=document.querySelector('#bs3dDefibFlash'); const d=window.__bluff.getView().debug(); return { flash: !!(fl&&fl.classList.contains('show')), phase:d.phase, over:!!d.over }; }")
            if s['flash']: death_flash=True
            if s['phase']=='gameOver' or s['over']: over=True; break
        except Exception: pass
        time.sleep(0.04)
    check('HP===0 death: no white flash · clean blackout → game over', over and not death_flash, {'over':over,'flash':death_flash})
    check('no console/page errors (multi→solo + defib)', len(errs)==0, errs[:3])
    ctx.close()

    # ================= 2) HI-LOW RAZOR-SHARP CARDS =================
    print('== 2. HI-LOW SHARP CARDS ==', flush=True)
    for theme, shotname in [('classic','v271_hilo_sharp.png'), ('cyberpunk','v271_hilo_sharp_cyber.png')]:
        ctx=b.new_context(viewport={'width':1024,'height':768}, device_scale_factor=2)
        errs2=[]
        pg=newtab(ctx,'HILO-'+theme,errs2,theme)
        pg.goto(BASE+'?net=local#/lobby', wait_until='domcontentloaded')
        pywait(pg, "() => window.__bluff.getView() && window.__bluff.getView().name === 'lobby'", 15)
        pg.evaluate("() => window.__bluff.go('#/minigames?game=hilo')")
        ok=pywait(pg, "() => window.__bluff.getView() && window.__bluff.getView().name === 'minigames'", 10)
        time.sleep(1.0)
        pg.evaluate("() => { const b=document.querySelector('[data-act=\"hilo-start\"]'); if(b) b.click(); }")
        ok=pywait(pg, "() => { const d=window.__bluff.getView().debug(); return d.hilo && d.hilo.phase==='play' && d.hilo.cur && d.stage && d.stage.kind==='cards'; }", 15)
        check(f'[{theme}] hi-lo started', bool(ok))
        time.sleep(1.0)
        tex=pg.evaluate("() => window.__bluff.getView().debug().stage.tex")
        face=[x for x in tex['slots'] if x['texW']==512 and x['texH']==716]
        check(f'[{theme}] face card uses a 512×716 individual texture', len(face)>=1 and tex['liveSlotTextures']<=2, tex)
        push_seen=None
        # play 3 hands, confirm orientation rotY==0 + textures stay bounded (old disposed)
        live_hist=[]; rot_ok=True
        for step in range(3):
            h=dbg(pg)['hilo']
            if h['phase']!='play' or not h['cur']: break
            dirn='high' if h['cur']['r']<=7 else 'low'
            pg.evaluate("(d) => { const b=document.querySelector(`[data-act=\"hilo-${d}\"]`); if (b) b.click(); }", dirn)
            time.sleep(1.0)
            st=pg.evaluate("() => window.__bluff.getView().debug()")
            for c in st['hilo']['cards']:
                if c['slot']==0 and abs(c['rotY'])>0.01: rot_ok=False
            live_hist.append(st['stage']['tex']['liveSlotTextures'])
            if st['hilo']['phase']=='play' and st['hilo'].get('pushMsg'):
                push_seen = st['hilo']['pushMsg']
            if st['hilo']['phase']!='play':
                pg.evaluate("() => { const b=document.querySelector('[data-act=\"hilo-start\"]'); if (b && !b.disabled) b.click(); }")
                pywait(pg, "() => { const d=window.__bluff.getView().debug(); return d.hilo && d.hilo.phase==='play'; }", 5)
                time.sleep(0.8)
        check(f'[{theme}] cards upright (slot0 rotY 0) & live textures bounded (disposed)', rot_ok and all(x<=2 for x in live_hist) and max(live_hist)>=1, live_hist)
        pg.screenshot(path=f'{OUT}/{shotname}')
        check(f'[{theme}] no console/page errors', len(errs2)==0, errs2[:3])
        ctx.close()

    b.close()
print('PASS', len(PASS), 'FAIL', len(FAIL), FAIL)
