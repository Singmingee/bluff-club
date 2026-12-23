# BUCKSHOT ROULETTE v2.8 — MULTIPLAYER E2E (run twice: RUN=1 2P · RUN=2 4P [2 humans + 2 AI · full 3 rounds])
#  jammer skip · remote (3–4P only) · pill · phone ×4 cases (host/guest/steal/1-shell) · inverter ?? all seats
#  · hardcore reveal subtitle · reload motion/subtitle · round-transition briefcase · 4P R3 7/7 · 15 s offer picker
#  · defib model gone (0) · latency measurements (click→screen ms · host↔guest fire gap ms)
import os, sys, time, json, threading, http.server, socketserver, functools
from playwright.sync_api import sync_playwright
ROOT='/workspace/bluff-club'; PORT=int(os.environ.get('PORT','9023')); OUT=f'{ROOT}/screenshots/v28'; os.makedirs(OUT, exist_ok=True)
RUN=2; FAST=0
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
def seed():
    return """
localStorage.clear();
const prof={ nickname:'승민', username:'Singmingee', chips:777777, bestChips:9999, streak:0, bestStreak:0, lastDaily:null, lastBailout:0, muted:true, wildOn:true, difficulty:'normal', pace:'normal', ante:250, history:[], stats:{}, lbMe:{net:0,wins:0,played:0},
 diffCleared:{easy:true,normal:true,hard:true}, bank:0, bankLog:[], minigame:{day:null,used:0}, lastRoomPass:'',
 shop:{ owned:{ felt:['emerald'], finish:['gunmetal'], crt:['emerald'], title:['rookie','deadeye'], mask:['gas_black'], gunmodel:['base'], cardskin:['classic','vintage','anime','cyberpunk'], emote:['basic','devil','skull'] }, equipped:{ felt:'emerald', finish:'gunmetal', crt:'emerald', title:'deadeye', mask:null, gunmodel:'base', cardskin:'classic', emote:'basic' } }, updatedAt:Date.now() };
localStorage.setItem('bluffclub.accounts.v1', JSON.stringify({ singmingee:{ norm:'singmingee', username:'Singmingee', salt:'x', hash:'y', createdAt:1, updatedAt:1, profile:prof } }));
localStorage.setItem('bluffclub.session.v1', JSON.stringify({ norm:'singmingee' }));
localStorage.setItem('bluffclub.whatsnew.shown.v1','v2.8');
localStorage.setItem('bluffclub.update.dismissed.v1','v2.8');
window.__BLUFF_QA__={skippedGlide:true, speed:1.6, dtMax:0.3, noCloudPush:true};
"""
PASS=[]; FAIL=[]
def check(name, cond, extra=''):
    print(('PASS ' if cond else 'FAIL ')+name+(' :: '+str(extra)[:360] if extra!='' else ''), flush=True)
    (PASS if cond else FAIL).append(name)
def pywait(pg, expr, timeout=35.0, every=0.1, arg=None):
    t0=time.time(); last=None
    while time.time()-t0<timeout:
        try:
            last=pg.evaluate(expr, arg) if arg is not None else pg.evaluate(expr)
            if last: return last
        except Exception as e: last='ERR '+str(e)[:120]
        time.sleep(every)
    return None
def click(pg, sel):
    return pg.evaluate("s => { const b=document.querySelector(s); if (b && !b.disabled) { b.click(); return true; } return false; }", sel)
def dbg(pg): return pg.evaluate("() => window.__bluff.getView().debug()")
def st(pg): return pg.evaluate("() => { const r=window.__bluff.net.getRoom(); return r ? r.state : null; }")
def newtab(ctx, label, errs):
    pg=ctx.new_page(); pg.set_default_timeout(25000)
    pg.on('pageerror', lambda e: (errs.append(f'[{label}] PAGEERR '+str(e)[:200]), print(' !!', label, 'PAGEERR', str(e)[:200], flush=True)))
    pg.on('console', lambda m: (errs.append(f'[{label}] CON '+m.text[:150]), print(' !!', label, 'CON', m.text[:150], flush=True)) if m.type=='error' else None)
    pg.add_init_script(seed())
    return pg
def wait_mp_ready(pg, timeout=70):
    return pywait(pg, "(() => { const v=window.__bluff.getView(); if(!v||!v.debug) return false; const d=v.debug(); return d.screen==='buckshot-mp' && d.scene3d && d.scene3d.ready===true && d.state && d.state.phase==='play' && !d.spectating; })()", timeout)
def make_room(ctx, A, B, maxP, bots, mode='quick', hardcore=False):
    A.goto(BASE+'?net=local#/multi', wait_until='domcontentloaded')
    pywait(A, "() => !!document.querySelector('.me-gtile')", 20); time.sleep(0.4)
    click(A, '[data-act="pick-game"][data-game="buckshot"]'); time.sleep(0.12)
    click(A, f'[data-act="pick-max"][data-v="{maxP}"]'); time.sleep(0.12)
    click(A, f'[data-act="pick-bots"][data-v="{bots}"]'); time.sleep(0.12)
    click(A, f'[data-act="pick-mode"][data-v="{mode}"]'); time.sleep(0.12)
    if hardcore: click(A, '[data-act="pick-hardcore"]'); time.sleep(0.1)
    click(A, '[data-act="create"]')
    pywait(A, "() => !!document.querySelector('.room-wrap')", 20); time.sleep(0.4)
    code=A.evaluate("() => document.querySelector('#roomCodeText').innerText.trim()")
    B.goto(BASE+'?net=local#/multi', wait_until='domcontentloaded')
    pywait(B, "() => !!document.querySelector('#meCodeInput')", 20); time.sleep(0.3)
    B.fill('#meCodeInput', code); time.sleep(0.15); click(B, '[data-act="join"]')
    pywait(B, "() => !!document.querySelector('.room-wrap') && !!document.querySelector('[data-act=\"ready\"]')", 20); time.sleep(0.4)
    for _ in range(8):
        B.evaluate("() => { const b=document.querySelector('[data-act=\"ready\"]'); if (b && !b.innerText.includes('준비 완료')) b.click(); }")
        time.sleep(0.4)
        if pywait(A, "() => { const b=document.querySelector('[data-act=\"start\"]'); return !!(b && !b.disabled); }", 2): break
    click(A, '[data-act="start"]')
    okA=wait_mp_ready(A); okB=wait_mp_ready(B)
    return bool(okA and okB), code

def qa_host(A, patch):
    A.evaluate("(p) => window.__bluff.getView().qaHost(p)", patch); time.sleep(0.05)

def wait_turn(pg, timeout=14):
    return pywait(pg, "() => { const d=window.__bluff.getView().debug(); const s=d.state; return !!(s && s.phase==='play' && s.turn===d.pid && !d.pending && !d.optimistic); }", timeout)

def wait_play(pg, timeout=14):
    return pywait(pg, "() => { const d=window.__bluff.getView().debug(); const s=d.state; return !!(s && s.phase==='play'); }", timeout)

CHROME_ARGS=['--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox','--disable-dev-shm-usage']

CHROME_ARGS=['--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox','--disable-dev-shm-usage']
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=CHROME, args=CHROME_ARGS, env=ENV)
    ctx=b.new_context(viewport={'width':1024,'height':768})
    errs=[]
    A=newtab(ctx,'HOST',errs); B=newtab(ctx,'GUEST',errs)
    ok, code = make_room(ctx, A, B, 4, 2, 'full')
    check('RUN2-B: 4P room started (host+guest+AI1+AI2)', ok)
    pidA=A.evaluate("() => window.__bluff.net.getPid()"); pidB=B.evaluate("() => window.__bluff.net.getPid()")
    order=st(A)['order']; print('order', order, flush=True)
    qa_host(A, {'botsFrozen': True})
    qa_host(A, {'startRound': 3, 'revealUntil':0})
    okr=pywait(A, "() => { const s=window.__bluff.getView().debug().state; return !!(s && s.round===3 && s.maxHp===7 && s.phase==='play'); }", 20)
    time.sleep(0.6)
    sA=st(A)
    check('RUN2-B: 4P R3 hp/maxHp 7 for all 4 seats', bool(okr) and all(sA['hp'].get(i)==7 for i in order) and all(sA['maxHpBySeat'].get(i)==7 for i in order), {'hp':sA.get('hp'),'max':sA.get('maxHpBySeat')})
    try: A.screenshot(path=f'{OUT}/v28_mp_4p_3r.png')
    except Exception: pass
    print('-- pill (MP 4P) --', flush=True)
    qa_host(A, {'turn': pidA, 'shells':['L','B','L','B'], 'hp':{pidA:4, pidB:5}, 'maxHp':7, 'round':3, 'blackout':{pidA:False,pidB:False}, 'clearItems':True, 'revealUntil':0, 'giveTo':{pidA:['pill','pill']}})
    A.evaluate("() => { window.__grv = crypto.getRandomValues.bind(crypto); window.__FR = null; Object.defineProperty(crypto,'getRandomValues',{configurable:true, value:(b)=>{ if(window.__FR!==null){ b[0]=window.__FR; return b; } return window.__grv(b); }}); }")
    wait_turn(A); time.sleep(0.4)
    A.evaluate("() => { window.__FR = 0; }")
    A.evaluate("() => window.__bluff.getView().qaSend({ type:'item', item:'pill' })")
    p1=pywait(A, "() => { const s=window.__bluff.getView().debug().state; return s && s.hp[window.__bluff.getView().debug().pid]===6 ? s.hp[window.__bluff.getView().debug().pid] : null; }", 10)
    A.evaluate("() => { window.__FR = 1; }")
    time.sleep(0.4)
    A.evaluate("() => window.__bluff.getView().qaSend({ type:'item', item:'pill' })")
    p2=pywait(A, "() => { const s=window.__bluff.getView().debug().state; return s && s.hp[window.__bluff.getView().debug().pid]===5 ? s.hp[window.__bluff.getView().debug().pid] : null; }", 10)
    pb=pywait(B, "() => { const el=document.querySelector('#mpBsSubtitle'); return el && el.classList.contains('show') && /유효기간/.test(el.textContent) ? el.textContent : null; }", 6)
    check('RUN2-B: pill (MP 4P): +2 HP (4→6) cap at maxHp 7 and −1 HP (6→5) + subtitle on the other seat', p1==6 and p2==5 and bool(pb), {'p1':p1,'p2':p2,'subB':pb})
    A.evaluate("() => { window.__FR = null; }")
    # lethal pill on the guest: HP 1 + bad roll → eliminated immediately (no flash, no revive)
    time.sleep(0.4)
    qa_host(A, {'turn': pidB, 'shells':['L','B','L','B'], 'hp':{pidB:1}, 'maxHp':7, 'round':3, 'blackout':{pidA:False,pidB:False}, 'clearItems':True, 'revealUntil':0, 'giveTo':{pidB:['pill']}})
    A.evaluate("() => { window.__FR = 1; }")  # the pill roll happens on the HOST — force a bad roll there
    wait_turn(B); time.sleep(0.3)
    B.evaluate("() => window.__bluff.getView().qaSend({ type:'item', item:'pill' })")
    dead=pywait(A, "() => { const s=window.__bluff.getView().debug().state; return s && s.hp[window.__bluff.net.getPid()==null?null:'%s']===0 ? true : (s && s.hp['%s']===0 ? true : null); }" % (pidB, pidB), 10)
    bdead=pywait(B, "() => { const d=window.__bluff.getView().debug(); return (d.state && d.state.hp[d.pid]===0) ? true : null; }", 5)
    fl=pywait(B, "() => !!document.querySelector('#mpBsDefibFlash.show')", 1.2)
    check('RUN2-B: pill lethal (HP 1 + bad roll) → guest eliminated instantly, no flash/revive', bool(dead) and bool(bdead) and not fl, {'dead':bool(dead),'flash':bool(fl)})
    # round-win briefcase beat (final round in full 4P)
    print('-- 4P round-win briefcase --', flush=True)
    try:
        A.evaluate("async () => { await window.__BS_SCENES__.at(-1)._ensureBriefcaseModel(); return true; }")
        B.evaluate("async () => { await window.__BS_SCENES__.at(-1)._ensureBriefcaseModel(); return true; }")
    except Exception as e: print('prewarm err', str(e)[:100], flush=True)
    for P_ in (A, B):
        P_.evaluate("""() => { const sc=window.__BS_SCENES__.at(-1); window.__bcStart=0; window.__bcOpen=0; window.__bcCancel=0;
          if (!sc.__bcWrapped) { sc.__bcWrapped=1; const o1=sc.startBriefcaseReveal.bind(sc); sc.startBriefcaseReveal=function(...a){ window.__bcStart++; return o1(...a); };
            const o2=sc.openBriefcase.bind(sc); sc.openBriefcase=function(){ const r=o2(); if (sc.caseReveal && sc.caseReveal.opened) window.__bcOpen++; return r; };
            const o3=sc.cancelBriefcase.bind(sc); sc.cancelBriefcase=function(){ window.__bcCancel++; return o3(); }; } }""")
    A.evaluate("() => window.__bluff.getView().qaHost({ endRound: true, winner: window.__bluff.net.getPid(), revealUntil: 0 })")
    okr=pywait(A, "() => { const s=window.__bluff.getView().debug().state; return !!(s && s.phase==='round'); }", 8)
    op=pywait(A, "() => window.__bcOpen >= 1 ? true : null", 12)
    try: A.screenshot(path=f'{OUT}/v28_mp_briefcase.png')
    except Exception: pass
    bc_gone=pywait(A, "() => { const sc=window.__BS_SCENES__.at(-1); return (!sc.caseReveal && window.__bcCancel>=1) ? true : null; }", 14)
    cnt=A.evaluate("() => ({ start: window.__bcStart, open: window.__bcOpen, cancel: window.__bcCancel })")
    cntB=B.evaluate("() => ({ start: window.__bcStart, open: window.__bcOpen, cancel: window.__bcCancel })")
    check('RUN2-B: 4P final-round briefcase beat (start → auto-open → clear) on host + guest', bool(okr) and bool(op) and bool(bc_gone) and cnt['start']>=1 and cnt['open']>=1 and cntB['start']>=1 and cntB['open']>=1, {'okr':bool(okr),'op':bool(op),'gone':bool(bc_gone),'A':cnt,'B':cntB})
    # latency (4P)
    print('-- latency (4P) --', flush=True)
    time.sleep(0.8)
    qa_host(A, {'turn': pidA, 'shells':['L','B','L','B'], 'hp':{i:(4 if i==pidA else 2) for i in order}, 'maxHp':4, 'round':1, 'blackout':{i:False for i in order}, 'clearItems':True, 'revealUntil':0, 'giveTo':{pidA:['magnifier']}})
    wait_turn(A); time.sleep(0.4)
    click(A, '[data-act="mp-item"][data-item="magnifier"]'); time.sleep(0.3)
    hms=A.evaluate("""() => new Promise((res) => { const hud=document.querySelector('#mpBsHud'); const t0=performance.now(); const mo=new MutationObserver(()=>{ const d=window.__bluff.getView().debug(); if (d.state && d.optimistic===null && d.state.items[d.pid].magnifier===0) { mo.disconnect(); res(Math.round(performance.now()-t0)); } }); mo.observe(hud,{childList:true,subtree:true,characterData:true,attributes:true}); const b=document.querySelector('#mpBsItemConfirm [data-act="mp-item-use"]'); if (b) b.click(); });""")
    check('RUN2-B: host click→confirmed-screen ms (4P)', hms is not None, {'host_ms':hms})
    print('LATENCY', json.dumps({'run2_host_click_ms':hms}), flush=True)
    check('RUN2-B: no console/page errors', len(errs)==0, errs[:4])
    print('==', len(PASS), 'PASS', len(FAIL), 'FAIL', FAIL, flush=True)
    print('RESULT', 'PASS' if not FAIL else 'FAIL')
    b.close()
    sys.exit(0 if not FAIL else 1)
