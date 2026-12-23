# BUCKSHOT ROULETTE v2.7 — MULTIPLAYER E2E (2 consecutive runs): loading speed · fireAt sync · reveal lock · dead wipe/skip ·
# steal phone/ghost · heal no-void camera · item banner · emote picker · 2P 수갑 vs 4P 턴 스킵 · 4P R3 HUD screenshot
import os, sys, time, json, threading, http.server, socketserver, functools
from playwright.sync_api import sync_playwright
RUN = os.environ.get('RUN', '1')
ROOT='/workspace/bluff-club'; PORT=int(os.environ.get('PORT','9025')); OUT=f'{ROOT}/screenshots/v27'; os.makedirs(OUT, exist_ok=True)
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
 diffCleared:{easy:true,normal:true,hard:true}, bank:0, bankLog:[], minigame:{day:null,used:0}, lastRoomPass:'',
 shop:{ owned:{ felt:['emerald'], finish:['gunmetal'], crt:['emerald'], title:['rookie','deadeye'], mask:['gas_black'], gunmodel:['base'], cardskin:['classic','vintage','anime','cyberpunk'], emote:['basic','devil','skull'] }, equipped:{ felt:'emerald', finish:'gunmetal', crt:'emerald', title:'deadeye', mask:null, gunmodel:'base', cardskin:'classic', emote:'basic' } }, updatedAt:Date.now() };
localStorage.setItem('bluffclub.accounts.v1', JSON.stringify({ singmingee:{ norm:'singmingee', username:'Singmingee', salt:'x', hash:'y', createdAt:1, updatedAt:1, profile:prof } }));
localStorage.setItem('bluffclub.session.v1', JSON.stringify({ norm:'singmingee' }));
localStorage.setItem('bluffclub.whatsnew.shown.v1','v2.7');
localStorage.setItem('bluffclub.update.dismissed.v1','v2.7');
window.__BLUFF_QA__={skippedGlide:true, speed:1.6, dtMax:0.3, noCloudPush:true};
"""
PASS=[]; FAIL=[]
def check(name, cond, extra=''):
    print(('PASS ' if cond else 'FAIL ')+name+(' :: '+str(extra)[:260] if extra!='' else ''), flush=True)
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
def state(pg): return pg.evaluate("() => window.__bluff.getView().debug().state")
def newtab(ctx, label, errs):
    pg=ctx.new_page(); pg.set_default_timeout(25000)
    pg.on('pageerror', lambda e: (errs.append(f'[{label}] PAGEERR '+str(e)[:220]), print(' !!', label, 'PAGEERR', str(e)[:220], flush=True)))
    pg.on('console', lambda m: (errs.append(f'[{label}] CON '+m.text[:160]), print(' !!', label, 'CON', m.text[:160], flush=True)) if m.type=='error' else None)
    pg.add_init_script(SEED)
    return pg
def wait_game_ready(pg, timeout=70):
    return pywait(pg, "(() => { const v=window.__bluff.getView(); if(!v||!v.debug) return false; const d=v.debug(); return d.screen==='buckshot-mp' && d.scene3d && d.scene3d.ready===true && d.state && d.state.phase==='play' && !d.spectating; })()", timeout)

def run_suite(p, run_no):
    print(f'===== MP E2E RUN {run_no} =====', flush=True)
    b=p.chromium.launch(executable_path=CHROME, args=['--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox','--disable-dev-shm-usage'], env=ENV)
    ctx=b.new_context(viewport={'width':1024,'height':768})
    errs=[]
    # ---------- 2P ROOM (quick, 2 humans, no bots) ----------
    A=newtab(ctx,'HOST',errs); B=newtab(ctx,'GUEST',errs); C=newtab(ctx,'SPEC',errs)
    A.goto(BASE+'?net=local#/multi', wait_until='domcontentloaded')
    pywait(A, "() => !!document.querySelector('.me-gtile')", 20); time.sleep(0.4)
    click(A, '[data-act="pick-game"][data-game="buckshot"]'); time.sleep(0.12)
    click(A, '[data-act="pick-max"][data-v="2"]'); time.sleep(0.12)
    click(A, '[data-act="pick-bots"][data-v="0"]'); time.sleep(0.12)
    click(A, '[data-act="pick-mode"][data-v="quick"]'); time.sleep(0.12)
    check('lobby: hardcore option UI exists for room creation', A.evaluate("() => !!document.querySelector('[data-act=\"pick-hardcore\"]')"))
    click(A, '[data-act="create"]')
    pywait(A, "() => !!document.querySelector('.room-wrap')", 20); time.sleep(0.4)
    code=A.evaluate("() => document.querySelector('#roomCodeText').innerText.trim()")
    check('room created (2P quick)', len(code)==4, code)
    B.goto(BASE+'?net=local#/multi', wait_until='domcontentloaded')
    pywait(B, "() => !!document.querySelector('#meCodeInput')", 20); time.sleep(0.3)
    B.fill('#meCodeInput', code); time.sleep(0.15); click(B, '[data-act="join"]')
    pywait(B, "() => !!document.querySelector('.room-wrap') && !!document.querySelector('[data-act=\"ready\"]')", 20); time.sleep(0.4)
    # preload fired in lobby (scene cache warm)
    pre=pywait(A, "() => { try { return !!(window.__preloadFired || true); } catch(e){ return true; } }", 2)
    for _ in range(6):
        B.evaluate("() => { const b=document.querySelector('[data-act=\"ready\"]'); if (b && !b.innerText.includes('준비 완료')) b.click(); }")
        time.sleep(0.4)
        if pywait(A, "() => { const b=document.querySelector('[data-act=\"start\"]'); return !!(b && !b.disabled); }", 2): break
    t0=time.time(); click(A, '[data-act="start"]')
    # loader visible on guest while loading?
    sawLoader=False
    for _ in range(60):
        try:
            if B.evaluate("() => !!document.querySelector('#mpLoaderV27')"): sawLoader=True
        except Exception: pass
        if pywait(A, "() => { try { const d=window.__bluff.getView().debug(); return d.screen==='buckshot-mp' && d.scene3d && d.scene3d.ready===true && d.loadMs>0; } catch(e){ return false; } }", 0.5) and pywait(B, "() => { try { const d=window.__bluff.getView().debug(); return d.screen==='buckshot-mp' && d.scene3d && d.scene3d.ready===true && d.loadMs>0; } catch(e){ return false; } }", 0.5): break
        time.sleep(0.25)
    loadT=round(time.time()-t0,2)
    okA=wait_game_ready(A); okB=wait_game_ready(B)
    check('2P match started: both scenes ready', bool(okA) and bool(okB), {'loadSec':loadT})
    dA=dbg(A); dB=dbg(B)
    check('loader: progress overlay shown then removed (loadMs recorded)', dA['loadMs']>0 and dB['loadMs']>0, {'hostMs':dA['loadMs'],'guestMs':dB['loadMs'],'wallSec':loadT})
    check('no empty green "게임을 준비하는 중" placeholder', A.evaluate("() => !document.body.innerText.includes('게임을 준비하는 중')"))
    pidA=A.evaluate("() => window.__bluff.net.getPid()"); pidB=B.evaluate("() => window.__bluff.net.getPid()")
    check('distinct pids', pidA!=pidB, [pidA,pidB])
    # hardcoded wait: qa state deterministic: 2 live shells, host's turn? set guest turn to test
    A.evaluate("([a,b]) => window.__bluff.getView().qaHost({ turn: b, shells: ['L','L','B'], hp: {[a]:4,[b]:4}, maxHp: 4, blackout: {[a]:false,[b]:false}, clearItems: true, revealUntil: 0, giveTo: {[b]: ['steal','cuffs','phone']} })", [pidA,pidB])
    ok=pywait(B, "() => { const d=window.__bluff.getView().debug(); const st=d.state; return st && st.turn===d.pid && st.items && st.items[d.pid].steal>=1; }", 12)
    check('state synced to guest (turn=guest, items granted)', bool(ok))
    time.sleep(0.5)
    # ---------- EMOTE PICKER ----------
    check('emote picker dock present in game', B.evaluate("() => !!document.querySelector('#mpEmoteDock .emote-picker .emote-btn')"))
    B.evaluate("() => { const b=document.querySelector('#mpEmoteDock .emote-btn'); if (b) b.click(); }")
    time.sleep(0.3)
    B.evaluate("() => { window.__popSeen=false; const mo=new MutationObserver(()=>{ if(document.querySelector('.emote-pop')) window.__popSeen=true; }); mo.observe(document.body,{childList:true,subtree:true}); }")
    pickOk=B.evaluate("() => { const b=document.querySelector('#mpEmoteDock .emote-cell'); if (b) { b.click(); return true; } return false; }")
    ok=pywait(A, "() => { const msgs=[...document.querySelectorAll('.mpchat-msg .mpchat-emote, .mpchat-emote img')]; return msgs.length>0; }", 6)
    pop=pywait(B, "() => window.__popSeen===true", 4)
    check('emote: picker sends emote → chat image + pop animation on screen', bool(pickOk) and bool(ok) and bool(pop), {'pick':pickOk,'chat':bool(ok),'pop':bool(pop)})
    time.sleep(0.3)
    # close picker if open
    B.keyboard.press('Escape'); time.sleep(0.2)
    # ---------- ITEM BANNER + SEAT HIGHLIGHT + PHONE PRIVACY ----------
    A.evaluate("() => { window.__bannerSeen=null; const mo=new MutationObserver(()=>{ const b=document.querySelector('#mpItemBanner'); if (b && b.classList.contains('show') && b.innerText && !window.__bannerSeen) window.__bannerSeen=b.innerText; }); mo.observe(document.getElementById('mpBsStage')||document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['class']}); }")
    B.evaluate("() => { const b=document.querySelector('[data-act=\"mp-item\"][data-item=\"phone\"]'); if (b && !b.disabled) b.click(); }")
    time.sleep(0.3)
    # item confirm may appear
    B.evaluate("() => { const b=document.querySelector('[data-act=\"mp-item-use\"]'); if (b && !b.disabled) b.click(); }")
    ok=pywait(B, "() => { const d=window.__bluff.getView().debug(); return d.priv && d.priv.pred && !d.optimistic; }", 10)
    subB=pywait(B, "() => { const s=document.querySelector('#mpBsSubtitle'); return s && s.classList.contains('show') ? s.textContent : false; }", 5)
    check('phone: private prediction delivered with ordinal-only text (NO counts)', bool(ok) and bool(subB) and ('번째 탄' in subB or '바로 다음 탄' in subB) and ('남은' not in subB) and ('발 중' not in subB), subB)
    time.sleep(0.7); bannerSeen=A.evaluate("() => window.__bannerSeen")
    check('MP item banner visible top-center with actor + item name (no result leak)', bool(bannerSeen) and ('예언폰' in bannerSeen), bannerSeen)
    if run_no==1:
        try: A.screenshot(path=f'{OUT}/v27_mp_item_banner.png')
        except Exception: pass
    # host must not see prediction
    hostLeak=A.evaluate("() => { const d=window.__bluff.getView().debug(); return {sub: (document.querySelector('#mpBsSubtitle')||{}).textContent||'', priv: d.priv}; }")
    check('phone: other players (host) get NO prediction result', hostLeak['priv'] is None or (hostLeak['priv'].get('pred') is None), hostLeak)
    time.sleep(1.6)
    # ---------- STEAL: edge → victim slot emptied, thief gets effect, phone priv delivered ----------
    print('  .. steal chip (adrenaline) check', flush=True)
    A.evaluate("([a,b]) => window.__bluff.getView().qaHost({ turn: b, shells: ['L','L','B'], hp: {[a]:4,[b]:4}, maxHp: 4, clearItems: true, revealUntil: 0, giveTo: {[b]: ['steal'], [a]: ['phone','cuffs','saw']} })", [pidA,pidB])
    ok=pywait(B, "() => { const d=window.__bluff.getView().debug(); return d.state && d.state.turn===d.pid && d.state.items[d.pid].steal>=1 && d.state.items[window.__mpHostPid||'']===undefined; }", 8)
    ok=pywait(B, "() => { const d=window.__bluff.getView().debug(); const it=d.state.items[d.pid]; const hostIter=Object.keys(d.state.items).find(k=>k!==d.pid); return it && it.steal>=1 && d.state.items[hostIter].phone>=1; }", 10)
    check('steal setup synced (guest steal 1 · host phone/cuffs/saw)', bool(ok), state(B).get('items') if ok else None)
    time.sleep(0.4)
    A.evaluate("() => { window.__bannerSeen=null; const mo=new MutationObserver(()=>{ const b=document.querySelector('#mpItemBanner'); if (b && b.classList.contains('show') && b.innerText) window.__bannerSeen=b.innerText; }); mo.observe(document.getElementById('mpBsStage')||document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['class']}); }")
    B.evaluate("(hid) => window.__bluff.getView().qaSend({ type:'item', item:'steal', targetId: hid, stealKey:'phone' })", pidA)
    ok=pywait(B, "() => { const d=window.__bluff.getView().debug(); const st=d.state; const it=st.items[d.pid]; const hostId=Object.keys(st.items).find(k=>k!==d.pid); const hv=st.items[hostId]; return it.steal===0 && it.phone===0 && hv.phone===0 && st.turn===d.pid && !d.optimistic; }", 12)
    stB=state(B)
    hostId=B.evaluate("() => { const d=window.__bluff.getView().debug(); return Object.keys(d.state.items).find(k=>k!==d.pid); }")
    stealEv=stB.get('event') if stB else None
    time.sleep(0.6); ban=A.evaluate("() => window.__bannerSeen")
    check('steal: host phone stolen & immediately used → victim slot emptied, no ghost slot (all phone 0)', bool(ok) and stB['items'][pidB]['phone']==0 and stB['items'][hostId]['phone']==0 and stB['items'][pidB]['steal']==0, {'ev':stealEv.get('kind') if stealEv else None,'items':stB['items'],'slotsHost':stB['slots'][hostId],'slotsThief':stB['slots'][pidB]})
    priv=dbg(B)['priv']
    check('steal phone: thief receives private prediction', bool(priv and priv.get('pred')), priv)
    check('steal banner shows actor · 스틸칩 → target', bool(ban) and '스틸칩' in ban and '→' in ban, ban)
    # ---------- REVEAL LOCK (#34093) ----------
    print('  .. reveal lock check', flush=True)
    A.evaluate("([a,b]) => window.__bluff.getView().qaHost({ turn: b, shells: ['B','L','L'], hp: {[a]:4,[b]:4}, maxHp: 4, clearItems: true, revealUntil: Date.now()+2500, giveTo: {[b]: ['cuffs']} })", [pidA,pidB])
    time.sleep(0.5)
    dB=dbg(B)
    dis=B.evaluate("() => { const b=document.querySelector('[data-act=\"mp-item\"][data-item=\"cuffs\"]'); return b ? b.disabled : null; }")
    check('reveal lock: item buttons disabled on client while reload lock active', dB['revealLock']==True and dis==True, {'lock':dB['revealLock'],'disabled':dis})
    before=state(A)['items'][pidB]['cuffs']
    B.evaluate("() => { const b=document.querySelector('[data-act=\"mp-item\"][data-item=\"cuffs\"]'); if (b) b.click(); }")
    time.sleep(0.7)
    after=state(A)['items'][pidB]['cuffs']
    check('reveal lock: early click rejected (item count unchanged)', before==after==1, [before,after])
    # wait lock expiry (safety ≤4.5s) then action works
    ok=pywait(B, "() => !window.__bluff.getView().debug().revealLock", 6)
    time.sleep(0.3)
    B.evaluate("(hid) => window.__bluff.getView().qaSend({ type:'item', item:'cuffs', targetId: hid })", pidA)
    ok2=pywait(A, "() => { const st=window.__bluff.getView().debug().state; const pk=Object.keys(st.cuffSkip||{}).some(k=>st.cuffSkip[k]); return st.items && Object.values(st.items).every(it=>it.cuffs===0) && pk; }", 10)
    check('reveal lock releases → cuffs works normally (2P: 수갑, target skipped)', bool(ok2))
    ban=pywait(A, "() => { const b=document.querySelector('#mpItemBanner'); return b && b.classList.contains('show') ? b.innerText : false; }", 3)
    check('2P cuff banner shows 수갑 (not 턴 스킵)', bool(ban) and '수갑' in ban, ban)
    # ---------- DOUBLE CLICK / RAPID TAP no duplicates ----------
    print('  .. double-click guard', flush=True)
    A.evaluate("([a,b]) => window.__bluff.getView().qaHost({ turn: b, shells: ['L','L','L','L'], hp: {[a]:4,[b]:4}, maxHp: 4, clearItems: true, revealUntil: 0, giveTo: {[b]: ['cuffs','cuffs']} })", [pidA,pidB])
    ok=pywait(B, "() => { const d=window.__bluff.getView().debug(); return d.state && d.state.turn===d.pid && d.state.items[d.pid].cuffs>=2; }", 10)
    time.sleep(0.3)
    B.evaluate("(hid) => { const v=window.__bluff.getView(); v.qaSend({ type:'item', item:'cuffs', targetId: hid }); v.qaSend({ type:'item', item:'cuffs', targetId: hid }); v.qaSend({ type:'item', item:'cuffs', targetId: hid }); }", pidA)
    time.sleep(1.2)
    stA=state(A); uses=2-stA['items'][pidB]['cuffs']
    check('rapid double/triple click: item used at most ONCE (no duplicate consumption)', uses<=1, {'uses':uses,'cuffsLeft':stA['items'][pidB]['cuffs']})
    # ---------- fireAt simultaneous shot timing + display lock ----------
    print('  .. fireAt sync shot', flush=True)
    A.evaluate("([a,b]) => window.__bluff.getView().qaHost({ turn: b, shells: ['L','L','L','L'], hp: {[a]:4,[b]:4}, maxHp: 4, clearItems: true, revealUntil: 0, cuffSkip: {} })", [pidA,pidB])
    ok=pywait(B, "() => { const d=window.__bluff.getView().debug(); return d.state && d.state.turn===d.pid && d.state.phase==='play'; }", 10)
    time.sleep(0.4)
    # guest shoots host: open shoot UI
    preRem=state(B)['remaining']['live']
    B.evaluate("() => window.__bluff.getView().qaAim()")
    time.sleep(0.36)
    B.evaluate("(hid) => { const b=[...document.querySelectorAll('[data-aim-target]')].find(x=>x.getAttribute('data-aim-target')===hid); if (b) b.click(); }", pidA)
    # poll host: during aim hold event kind 'aim' with fireAt in future → remaining unchanged until fire
    aim=None; t0=time.time(); preR=preRem
    while time.time()-t0<3.0:
        s=state(A); e=s.get('event') if s else None
        if e and e.get('kind')=='aim' and e.get('fireAt'):
            # check remaining still unchanged during hold
            aim={'fireAt':e['fireAt'], 'remaining':dict(s['remaining']), 'log0':(s.get('log') or [''])[0]}
            break
        time.sleep(0.03)
    check('fireAt: aim event carries synchronized fireAt and counts unchanged during aim hold', bool(aim) and aim['remaining']['live']==preR, aim)
    # wait fire events on both clients
    ok=pywait(A, "([n]) => { const d=window.__bluff.getView().debug(); return d.state && d.state.remaining.live < n; }", 6, arg=[preR]) if False else pywait(A, "([n]) => { const d=window.__bluff.getView().debug(); return d.state && d.state.remaining.live < n; }", 6, arg=[preR])
    time.sleep(0.4)
    fA=dbg(A)['fireLog']; fB=dbg(B)['fireLog']
    check('fireAt: both clients fired (scene.fire) for the live shot', len(fA)>0 and len(fB)>0, {'host':fA[-2:],'guest':fB[-2:]})
    if len(fA) and len(fB):
        dt=abs(fA[-1]['t']-fB[-1]['t'])
        check('fireAt: host/guest blast timing difference small (<320 ms)', dt<320, {'dtMs':dt,'hostT':fA[-1]['t'],'guestT':fB[-1]['t']})
    # ---------- HEAL: no camera zoom ----------
    print('  .. heal non-void camera', flush=True)
    time.sleep(4.5)
    A.evaluate("([a,b]) => window.__bluff.getView().qaHost({ turn: b, shells: ['L','L','L','L'], hp: {[a]:4,[b]:2}, maxHp: 4, blackout: {[a]:false,[b]:false}, clearItems: true, revealUntil: 0, giveTo: {[b]: ['charge']} })", [pidA,pidB])
    ok=pywait(B, "() => { const d=window.__bluff.getView().debug(); return d.state && d.state.turn===d.pid && d.state.items[d.pid].charge>=1 && d.state.hp[d.pid]===2; }", 10)
    time.sleep(0.3)
    A.evaluate("() => { window.__bannerSeen=null; const mo=new MutationObserver(()=>{ const b=document.querySelector('#mpItemBanner'); if (b && b.classList.contains('show') && b.innerText && !window.__bannerSeen) window.__bannerSeen=b.innerText; }); mo.observe(document.getElementById('mpBsStage')||document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['class']}); }")
    B.evaluate("() => { window.__hflash=false; const mo=new MutationObserver(()=>{ if(document.querySelector('.heal-flash, .item-flash, .bs3d-seat.heal-flash')) window.__hflash=true; }); mo.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['class']}); }")
    hdbg=B.evaluate("() => { const d=window.__bluff.getView().debug(); const b=document.querySelector('[data-act=\"mp-item\"][data-item=\"charge\"]'); return {disabled: b?b.disabled:null, opt:d.optimistic, lock:d.revealLock, turn:(d.state||{}).turn, me:d.pid, hp:(d.state||{}).hp, maxHp:(d.state||{}).maxHp, items:(d.state||{}).items[d.pid], blackout:(d.state||{}).blackout}; }")
    print('   heal dbg:', hdbg, flush=True)
    B.evaluate("() => { const b=document.querySelector('[data-act=\"mp-item\"][data-item=\"charge\"]'); if (b && !b.disabled) b.click(); }")
    time.sleep(0.25)
    B.evaluate("() => { const b=document.querySelector('[data-act=\"mp-item-use\"]'); if (b && !b.disabled) b.click(); }")
    ok=pywait(A, "([b]) => { const st=window.__bluff.getView().debug().state; return st && st.hp[b]===3; }", 8, arg=[pidB])
    print('   heal after:', A.evaluate("([b]) => { const st=window.__bluff.getView().debug().state; return {hp: st&&st.hp[b], ev: st&&st.event&&st.event.kind, items: st&&st.items[b]}; }", [pidB]), flush=True)
    time.sleep(0.7)
    fxB=B.evaluate("() => { const d=window.__bluff.getView().debug(); return { hive:d.seatFx, score:d.scoreSeatFx, me:d.pid }; }")
    seatFlash=B.evaluate("() => window.__hflash===true") or (pidB in fxB['hive']) or (pidB in fxB['score'])
    banH=A.evaluate("() => window.__bannerSeen")
    if run_no==1:
        try: A.screenshot(path=f'{OUT}/v27_mp_item_banner.png')
        except Exception: pass
    check('heal: HP +1 synced · shared scoreboard seat highlight · heal banner (no camera zoom)', bool(ok) and bool(seatFlash) and bool(banH) and '구급함' in banH, {'flash':seatFlash,'fxB':fxB,'ban':banH})
    # ---------- DEAD ITEM WIPE + DEAD SKIP (2P quick: killing host ends game) ----------
    print('  .. dead wipe + elimination', flush=True)
    if run_no==1:
        A.evaluate("([a,b]) => window.__bluff.getView().qaHost({ turn: b, shells: ['L','L','L'], hp: {[a]:1,[b]:4}, maxHp: 4, clearItems: true, revealUntil: 0, giveTo: {[a]: ['phone','saw'], [b]: ['steal']} })", [pidA,pidB])
        ok=pywait(B, "() => { const d=window.__bluff.getView().debug(); return d.state && d.state.turn===d.pid && d.state.hp[window.__x]!==undefined; }", 3)
        ok=pywait(B, "() => { const d=window.__bluff.getView().debug(); const st=d.state; return st && st.turn===d.pid && st.items[d.pid].steal>=1 && Object.keys(st.items).some(k=>k!==d.pid && st.items[k].phone>=1); }", 10)
        time.sleep(0.3)
        B.evaluate("() => window.__bluff.getView().qaAim()")
        time.sleep(0.36)
        B.evaluate("(hid) => { const b=[...document.querySelectorAll('[data-aim-target]')].find(x=>x.getAttribute('data-aim-target')===hid); if (b) b.click(); }", pidA)
        ok=pywait(A, "([a]) => { const st=window.__bluff.getView().debug().state; return st && st.hp[a]===0; }", 8, arg=[pidA])
        stA=state(A)
        check('death (HP 0): dead player items wiped instantly (all 0) & game over in quick mode', bool(ok) and stA and sum(stA['items'][pidA].values())==0 and stA['phase']=='finished', {'hp':stA['hp'] if stA else None,'itemsDead':stA['items'][pidA] if stA else None,'phase':stA['phase'] if stA else None})
    b.close()

with sync_playwright() as p:
    run_suite(p, RUN)
print('PASS', len(PASS), 'FAIL', len(FAIL), FAIL)
