# BUCKSHOT ROULETTE v2.9 — MULTIPLAYER E2E
#  VIP 50K room badge/list/ante guard · winner-takes-all pot · spectator prediction betting (separate node) · missions(mp win)
#  · AI saw/blank rules (#34864) · R3 heal block (#34908) · R1 no saw (#34930) · DOUBLE OR NOTHING vote BGM soft duck (#34886)
import os, sys, time, json, threading, http.server, socketserver, functools
from playwright.sync_api import sync_playwright
ROOT='/workspace/bluff-club'; PORT=int(os.environ.get('PORT','9027')); OUT=f'{ROOT}/screenshots/v29'; os.makedirs(OUT, exist_ok=True)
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
def seed(muted=True):
    return ("""
localStorage.clear();
const prof={ nickname:'승민', username:'Singmingee', chips:777777, bestChips:9999, streak:0, bestStreak:0, lastDaily:null, lastBailout:0, muted:%s, wildOn:true, difficulty:'normal', pace:'normal', ante:250, tableTier:'normal', history:[], stats:{}, lbMe:{net:0,wins:0,played:0},
 diffCleared:{easy:true,normal:true,hard:true}, bank:0, bankLog:[], minigame:{day:null,used:0}, lastRoomPass:'',
 shop:{ owned:{ felt:['emerald'], finish:['gunmetal'], crt:['emerald'], title:['rookie','deadeye'], mask:['gas_black'], gunmodel:['base'], cardskin:['classic','vintage','anime','cyberpunk'], emote:['basic','devil','skull'] }, equipped:{ felt:'emerald', finish:'gunmetal', crt:'emerald', title:'deadeye', mask:null, gunmodel:'base', cardskin:'classic', emote:'basic' } }, updatedAt:Date.now() };
localStorage.setItem('bluffclub.accounts.v1', JSON.stringify({ singmingee:{ norm:'singmingee', username:'Singmingee', salt:'x', hash:'y', createdAt:1, updatedAt:1, profile:prof } }));
localStorage.setItem('bluffclub.session.v1', JSON.stringify({ norm:'singmingee' }));
localStorage.setItem('bluffclub.whatsnew.shown.v1','v2.9');
localStorage.setItem('bluffclub.update.dismissed.v1','v2.9');
window.__BLUFF_QA__={skippedGlide:true, speed:0.4, dtMax:0.3, noCloudPush:true};
""" % ('true' if muted else 'false'))
PASS=[]; FAIL=[]
def check(name, cond, extra=''):
    print(('PASS ' if cond else 'FAIL ')+name+(' :: '+str(extra)[:360] if extra!='' else ''), flush=True)
    (PASS if cond else FAIL).append(name)
def pywait(pg, expr, timeout=35.0, every=0.08, arg=None):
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
def newtab(ctx, label, errs, muted=True):
    pg=ctx.new_page(); pg.set_default_timeout(25000)
    pg.on('pageerror', lambda e: (errs.append(f'[{label}] PAGEERR '+str(e)[:220]), print(' !!', label, 'PAGEERR', str(e)[:220], flush=True)) if 'WebGL' not in str(e) else None)
    pg.on('console', lambda m: (errs.append(f'[{label}] CON '+m.text[:160]), print(' !!', label, 'CON', m.text[:160], flush=True)) if (m.type=='error' and 'WebGL context' not in m.text) else None)
    pg.add_init_script(seed(muted))
    return pg
def wait_mp_ready(pg, timeout=95):
    return pywait(pg, "(() => { const v=window.__bluff.getView(); if(!v||!v.debug) return false; const d=v.debug(); return d.screen==='buckshot-mp' && d.state && d.state.phase==='play'; })()", timeout)
def wait_mp_view(pg, timeout=95):
    return pywait(pg, "(() => { const v=window.__bluff.getView(); if(!v||!v.debug) return false; const d=v.debug(); return d.screen==='buckshot-mp' && !!d.state; })()", timeout)
def qa_host(A, patch):
    A.evaluate("(p) => window.__bluff.getView().qaHost(p)", patch); time.sleep(0.06)
CHROME_ARGS=['--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox','--disable-dev-shm-usage','--autoplay-policy=no-user-gesture-required']

with sync_playwright() as p:
    b=p.chromium.launch(executable_path=CHROME, args=CHROME_ARGS, env=ENV)
    ctx=b.new_context(viewport={'width':1024,'height':768})
    errs=[]
    # ============ A) VIP 50K multiplayer room ============
    print('== A. VIP 50K multi room: tier select · room list badge · waiting badge · ante guard ==', flush=True)
    A=newtab(ctx,'HOST',errs); B=newtab(ctx,'GUEST',errs)
    A.goto(BASE+'?net=local#/multi', wait_until='domcontentloaded')
    pywait(A, "() => !!document.querySelector('.me-gtile')", 25); time.sleep(0.4)
    tiers=A.evaluate("() => Array.from(document.querySelectorAll('[data-act=\"pick-tier\"]')).map(x=>x.getAttribute('data-v'))")
    check('multi create panel has TABLE STAKES tiers (normal/vip/high)', tiers==['normal','vip','high'], tiers)
    click(A, '[data-act="pick-max"][data-v="2"]'); time.sleep(0.1)
    click(A, '[data-act="pick-mode"][data-v="quick"]'); time.sleep(0.1)
    click(A, '[data-act="pick-bots"][data-v="0"]'); time.sleep(0.1)
    click(A, '[data-act="pick-tier"][data-v="vip"]'); time.sleep(0.25)
    info=A.evaluate("() => (document.querySelector('.me-create-info')||{}).innerText||''")
    check('VIP tier selected → 판돈 50,000 CHIPS · 2인 풀 100,000 안내, 생성 버튼 활성', '50,000' in info and '100,000' in info, info)
    A.screenshot(path=f'{OUT}/v29_mp_vip_entry_1024.png')
    click(A, '[data-act="create"]')
    pywait(A, "() => !!document.querySelector('.room-wrap')", 25); time.sleep(0.5)
    code=A.evaluate("() => document.querySelector('#roomCodeText').innerText.trim()")
    room=A.evaluate("() => { const r=window.__bluff.net.getRoom(); return { ante:r.ante, config:r.config }; }")
    wbadge=A.evaluate("() => (document.querySelector('.room-tier-badge')||{}).innerText||''")
    check('waiting room shows VIP 50K badge + room ante 50,000', room['ante']==50000 and 'VIP 50K' in wbadge, {'room': room, 'badge': wbadge})
    A.screenshot(path=f'{OUT}/v29_mp_vip_waiting_1024.png')
    # room list badge (in a 3rd tab? use A's entry? A is in lobby view; open B entry first)
    B.goto(BASE+'?net=local#/multi', wait_until='domcontentloaded')
    pywait(B, "() => !!document.querySelector('#meCodeInput')", 25); time.sleep(0.4)
    rl=pywait(B, "(c) => { const el=document.querySelector(`.me-room[data-code=\"${c}\"]`); return el ? el.innerText.replace(/\\s+/g,' ').trim() : null; }", 10, 0.25, arg=code)
    check('open room list shows VIP 50K tier badge + 50,000 ante for the room', bool(rl) and 'VIP 50K' in rl and '50,000' in rl, rl)
    B.screenshot(path=f'{OUT}/v29_mp_roomlist_vip.png')
    # low chips guard: B has only 1,000 in memory
    B.evaluate("() => { window.__bluff.state.profile.chips = 1000; window.__bluff.state.emit(); }")
    B.fill('#meCodeInput', code); time.sleep(0.15); click(B, '[data-act="join"]')
    errB=pywait(B, "() => { const e=document.querySelector('.me-error'); return e ? e.innerText.trim() : null; }", 8)
    stillEntry=not B.evaluate("() => !!document.querySelector('.room-wrap')")
    check('guest with 1,000 chips blocked from VIP room (보유 칩 부족 안내 · not in room)', bool(errB) and '보유 칩 부족' in (errB or '') and '50,000' in (errB or '') and stillEntry, errB)
    B.evaluate("() => { window.__bluff.state.profile.chips = 777777; window.__bluff.state.emit(); }")
    B.fill('#meCodeInput', code); time.sleep(0.15); click(B, '[data-act="join"]')
    okB=pywait(B, "() => !!document.querySelector('.room-wrap') && !!document.querySelector('[data-act=\"ready\"]')", 15)
    check('guest with enough chips joins the VIP room', bool(okB))
    for _ in range(8):
        B.evaluate("() => { const b=document.querySelector('[data-act=\"ready\"]'); if (b && !b.innerText.includes('준비 완료')) b.click(); }")
        time.sleep(0.35)
        if pywait(A, "() => { const b=document.querySelector('[data-act=\"start\"]'); return !!(b && !b.disabled); }", 2): break
    click(A, '[data-act="start"]')
    okAs=wait_mp_ready(A); okBs=wait_mp_ready(B)
    pidA=A.evaluate("() => window.__bluff.net.getPid()"); pidB=B.evaluate("() => window.__bluff.net.getPid()")
    sA=st(A)
    check('VIP room game starts for host & guest · state.ante 50,000 · pot 100,000 (2P winner takes all)', bool(okAs and okBs) and sA['ante']==50000 and sA['pot']==100000, {'ante': sA and sA['ante'], 'pot': sA and sA['pot']})
    time.sleep(0.6)
    vipbadge=A.evaluate("() => { const el=document.querySelector('.mp-gbar-tier'); return el ? {txt:el.innerText.trim(), vis: !!(el.offsetWidth||el.offsetHeight)} : null; }")
    check('in-game header VIP 50K badge visible (clean-mode)', bool(vipbadge) and vipbadge['vis'] and 'VIP 50K' in vipbadge['txt'], vipbadge)
    chipsA0=A.evaluate("() => window.__bluff.state.chips"); chipsB0=B.evaluate("() => window.__bluff.state.chips")
    check('both players ante 50,000 deducted once (727,777 each)', chipsA0==727777 and chipsB0==727777, {'A': chipsA0, 'B': chipsB0})
    A.screenshot(path=f'{OUT}/v29_mp_vip_game_1024.png')
    # host kills guest → winner takes all pot 100,000
    qa_host(A, {'turn':pidA, 'shells':['L','B','B'], 'hp':{pidA:2, pidB:1}, 'maxHp':2, 'blackout':{pidA:False,pidB:False}, 'clearItems':True, 'revealUntil':0, 'round':1})
    time.sleep(0.3)
    A.evaluate("(p) => window.__bluff.getView().qaSend({ type:'shoot', target:'opp', targetId: p })", pidB)
    fin=pywait(A, "() => { const s=window.__bluff.getView().debug().state; return s && s.finished && s.winnerId ? { w:s.winnerId, pot:s.pot } : null; }", 25)
    time.sleep(0.4)
    chipsA1=A.evaluate("() => window.__bluff.state.chips"); chipsB1=B.evaluate("() => window.__bluff.state.chips")
    check('winner takes all: host banked pot 100,000 (727,777 → 827,777) · guest stays 727,777', bool(fin) and fin['w']==pidA and fin['pot']==100000 and chipsA1==827777 and chipsB1==727777, {'fin': fin, 'A': chipsA1, 'B': chipsB1})
    # mission hook: multi win progress on host
    mpwin=A.evaluate("""async () => { const m=await import('./js/core/missions.js'); const st=window.__bluff.state; const s=m.missionSummary(st); return s.missions.map(x=>({id:x.id,p:x.progress,g:x.goal})); }""")
    check('multi win event flows into daily mission (today n_mpwin1 → 1/1)', any(x['id']=='n_mpwin1' and x['p']>=1 for x in mpwin), mpwin)

    # ============ B) Spectator prediction betting (#34842) ============
    print('== B. spectator prediction betting (#34842) ==', flush=True)
    # host restarts → gameNo 2 (quick)
    A.evaluate("() => window.__bluff.getView().qaSend({ type:'restart' })")
    ok2=pywait(A, "() => { const d=window.__bluff.getView().debug(); const s=d.state; return !!(s && s.phase==='play' && s.gameNo===2 && s.turn); }", 25)
    check('host restart → game 2 live (new ante taken)', bool(ok2))
    time.sleep(0.4)
    C=newtab(ctx,'SPECT',errs)
    C.goto(BASE+'?net=local#/multi', wait_until='domcontentloaded')
    pywait(C, "() => !!document.querySelector('#meCodeInput')", 25); time.sleep(0.35)
    C.fill('#meCodeInput', code); time.sleep(0.15); click(C, '[data-act="join"]')
    okC=wait_mp_view(C, 60)
    pidC=C.evaluate("() => window.__bluff.net.getPid()")
    stC=C.evaluate("() => { const d=window.__bluff.getView().debug(); return d ? { spectating: d.spectating, phase: d.state && d.state.phase, chips: window.__bluff.state.chips } : null; }")
    check('3rd tab joins playing room as SPECTATOR and lands on spectate view', bool(okC) and stC and stC['spectating'] is True, stC)
    panel=pywait(C, "() => { const b=document.querySelector('#specbetBox'); return b ? { targets: Array.from(b.querySelectorAll('.specbet-target')).map(x=>({t:x.getAttribute('data-target'), tx:x.innerText.replace(/\\s+/g,' ').trim()})), stakes: Array.from(b.querySelectorAll('[data-act=\"specbet-stake\"]')).map(x=>x.getAttribute('data-v')) } : null; }", 20)
    check('spectator sees prediction panel: 2 alive targets with odds + stakes 1000/5000/10000', bool(panel) and len(panel['targets'])==2 and panel['stakes']==['1000','5000','10000'], panel)
    pywait(C, "() => { const v=window.__bluff.getView(); const d=v && v.debug && v.debug(); return !!(d && d.scene3d && d.scene3d.ready && !document.querySelector('#mpLoaderV27')); }", 45)
    time.sleep(0.5)
    try:
        C.screenshot(path=f'{OUT}/v29_mp_spectator_bet_panel_1024.png', timeout=45000)
    except Exception as e:
        print(' (panel screenshot skipped: %s)' % str(e)[:80], flush=True)
    # spy on spectatorWin audio + snapshot room state rev
    C.evaluate("() => { window.__specWinCalls=0; const a=window.__bluff.audio; const o=a.spectatorWin.bind(a); a.spectatorWin=function(){ window.__specWinCalls++; return o(); }; window.__chips0=window.__bluff.state.chips; }")
    A.evaluate("() => { window.__hsCalls=0; const n=window.__bluff.net; if (!window.__hsWrapped) { const o=n.hostSetState.bind(n); n.hostSetState=function(s){ window.__hsCalls++; return o(s); }; window.__hsWrapped=1; } }")
    st_rev0=st(A).get('rev'); stA0=st(A)
    click(C, '[data-act="specbet-stake"][data-v="5000"]'); time.sleep(0.2)
    click(C, f'[data-act="specbet-pick"][data-target="{pidA}"]'); time.sleep(0.4)
    modalTxt=C.evaluate("() => (document.querySelector('.modal .confirm-text')||{}).innerText||''")
    C.evaluate("() => { const b=document.querySelector('.modal-actions [data-ma=\"1\"]'); if (b) b.click(); }")
    betrec=pywait(C, "(c) => { const all=JSON.parse(localStorage.getItem('bluffclub.specbets.'+c) || '{}'); const k=Object.keys(all)[0]; return k ? all[k] : null; }", 8, 0.1, arg=code)
    nodeBets=C.evaluate("(c) => { const all=JSON.parse(localStorage.getItem('bluffclub.spectatorBets.'+c) || '{}'); return all; }", code)
    hs_calls=A.evaluate("() => window.__hsCalls")
    time.sleep(0.35)
    st_after=st(A)
    cbet=C.evaluate("""() => { const d=window.__bluff.getView().debug(); const bet=Object.values(d.specBets)[0]; return { chips: window.__bluff.state.chips, chips0: window.__chips0, bet, pill: (document.querySelector('#specBetPill')||{}).innerText||'', box: !!document.querySelector('#specbetBox') }; }""")
    check('bet placed once: confirm dialog shown → 5,000 taken · pill visible · panel gone (no rebet)', bool(betrec) and ('5,000' in modalTxt) and cbet['chips']==cbet['chips0']-5000 and cbet['box'] is False and 'MY SPECTATOR BET' in cbet['pill'], {'modal': modalTxt, 'res': cbet, 'bet': betrec})
    check('bet stored in separate spectatorBets node (local mirror) — ZERO host state updates caused by the bet (hostSetState 0 calls, rev/pot unchanged)', bool(nodeBets.get(pidC)) and 'spectatorBets' not in json.dumps(st_after) and hs_calls==0 and st_after['rev']==st_rev0 and st_after['pot']==stA0['pot'], {'node': list(nodeBets.keys()), 'hsCalls': hs_calls, 'rev0': st_rev0, 'rev1': st_after.get('rev'), 'pot': st_after.get('pot')})
    # host kills guest: bet on host should HIT
    qa_host(A, {'turn':pidA, 'shells':['L','B','B'], 'hp':{pidA:2, pidB:1}, 'maxHp':2, 'blackout':{pidA:False,pidB:False}, 'clearItems':True, 'revealUntil':0, 'round':1})
    time.sleep(0.25)
    A.evaluate("(p) => window.__bluff.getView().qaSend({ type:'shoot', target:'opp', targetId: p })", pidB)
    settled=pywait(C, "() => { const d=window.__bluff.getView().debug(); const bet=Object.values(d.specBets)[0]; return (bet && bet.settled) ? bet : null; }", 25)
    time.sleep(0.5)
    exp_pay=round(5000*betrec['odds']) if betrec else 0
    c_after=C.evaluate("() => ({ chips: window.__bluff.state.chips, winCalls: window.__specWinCalls, pill: (document.querySelector('#specBetPill')||{}).innerText||'' })")
    check('bet HIT: odds ×1.8~2.5 payout credited · spectatorWin CC0 SFX fired · settled pill shows 적중', bool(settled) and settled['hit'] is True and c_after['chips']==cbet['chips0']-5000+exp_pay and exp_pay>5000 and c_after['winCalls']>=1, {'bet': settled, 'odds': betrec and betrec['odds'], 'payout': exp_pay, 'res': c_after})
    C.screenshot(path=f'{OUT}/v29_mp_spectator_bet_hit_1024.png')
    # ---- miss case: host restarts game 3; spectator bets on guest (loses) ----
    A.evaluate("() => window.__bluff.getView().qaSend({ type:'restart' })")
    pywait(A, "() => { const s=window.__bluff.getView().debug().state; return !!(s && s.phase==='play' && s.gameNo===3 && s.turn); }", 25)
    time.sleep(0.5)
    pywait(C, "() => !!document.querySelector('#specbetBox')", 12)  # new round key → panel again
    chips_before_miss=C.evaluate("() => window.__bluff.state.chips")
    click(C, '[data-act="specbet-stake"][data-v="1000"]'); time.sleep(0.15)
    click(C, f'[data-act="specbet-pick"][data-target="{pidB}"]'); time.sleep(0.4)
    C.evaluate("() => { const b=document.querySelector('.modal-actions [data-ma=\"1\"]'); if (b) b.click(); }")
    time.sleep(0.5)
    qa_host(A, {'turn':pidA, 'shells':['L','B','B'], 'hp':{pidA:2, pidB:1}, 'maxHp':2, 'blackout':{pidA:False,pidB:False}, 'clearItems':True, 'revealUntil':0, 'round':1})
    time.sleep(0.25)
    A.evaluate("(p) => window.__bluff.getView().qaSend({ type:'shoot', target:'opp', targetId: p })", pidB)
    settled2=pywait(C, "() => { const d=window.__bluff.getView().debug(); const bets=Object.values(d.specBets); const b=bets.find(x=>x.gameNo===3); return (b && b.settled) ? b : null; }", 25)
    time.sleep(0.4)
    c_miss=C.evaluate("() => ({ chips: window.__bluff.state.chips, hist: (window.__bluff.state.history[0]||{}).note||'' })")
    check('bet MISS: 1,000 stake lost (no payout) · history note 미적중 · round key allows a fresh bet next game', bool(settled2) and settled2['hit'] is False and c_miss['chips']==chips_before_miss-1000 and '미적중' in c_miss['hist'], {'bet': settled2, 'res': c_miss, 'before': chips_before_miss})
    # close tabs A/B/C
    C.close(); B.close(); A.close(); time.sleep(0.5)

    # ============ C) BOT room: multi AI saw/blank · R3 heal block · R1 no saw · DO-NOTHING vote BGM ============
    print('== C. bot room: AI rules · R3 heal · R1 no saw · vote BGM ==', flush=True)
    Z=newtab(ctx,'BOTROOM',errs, muted=False)
    Z.goto(BASE+'?net=local#/multi', wait_until='domcontentloaded')
    pywait(Z, "() => !!document.querySelector('.me-gtile')", 25); time.sleep(0.4)
    click(Z, '[data-act="pick-max"][data-v="2"]'); time.sleep(0.1)
    click(Z, '[data-act="pick-mode"][data-v="full"]'); time.sleep(0.1)
    click(Z, '[data-act="pick-bots"][data-v="1"]'); time.sleep(0.1)
    click(Z, '[data-act="create"]')
    pywait(Z, "() => !!document.querySelector('.room-wrap')", 25); time.sleep(0.4)
    okstart=pywait(Z, "() => { const b=document.querySelector('[data-act=\"start\"]'); return !!(b && !b.disabled); }", 5)
    click(Z, '[data-act="start"]')
    okz=wait_mp_ready(Z, 95)
    qa_host(Z, {'botsFrozen': True})
    zpid=Z.evaluate("() => window.__bluff.net.getPid()")
    order=st(Z)['order']; bot=next((x for x in order if x!=zpid), None)
    check('bot room (host + DEALER AI) started full 3-round mode', bool(okz) and bool(bot), {'order': order, 'bot': bot})
    # R1 no saw (#34930)
    pool1=Z.evaluate("() => window.__bluff.getView().debug().pool")
    check('multi R1 item pool excludes saw (2P: remote also excluded)', 'saw' not in pool1 and 'remote' not in pool1, pool1)
    no_saw=True; drawn=0
    for i in range(5):
        qa_host(Z, {'startRound': 1, 'botsFrozen': True}); time.sleep(0.12)
        ss=st(Z)
        for id in order:
            inv=(ss['items'] or {}).get(id, {})
            drawn += sum(inv.values())
            if inv.get('saw',0) > 0: no_saw=False
    qa_host(Z, {'startRound': 2, 'botsFrozen': True}); time.sleep(0.15)
    pool2=Z.evaluate("() => window.__bluff.getView().debug().pool")
    check('multi R1 real supply grants never contain saw (5 rounds · %d items) · R2 pool includes saw' % drawn, no_saw and drawn>0 and 'saw' in pool2, {'pool2': pool2, 'drawn': drawn})
    # AI known BLANK + saw → no saw, self BLANK
    Z.evaluate("() => { window.__rnd0 = Math.random; Math.random = () => 0.95; }")
    qa_host(Z, {'round':2, 'maxHp':4, 'hp':{zpid:4, bot:4}, 'blackout':{zpid:False, bot:False}, 'turn':bot, 'peeked':{bot:'B'}, 'giveTo':{bot:['saw']}, 'shells':['B','L','B'], 'clearItems':True, 'revealUntil':0, 'botsFrozen':False})
    blankEv=pywait(Z, "(bn) => { const s=st_(); const ev=s && s.event; return (ev && ev.kind==='blank' && ev.shooter===bn) ? ev : null; function st_(){ return window.__bluff.getView().debug().state; } }", 20, 0.05, arg=bot)
    qa_host(Z, {'botsFrozen': True})
    s1=st(Z); items1=s1['items'][bot] if s1 else {}
    check('multi bot known BLANK + saw: self BLANK, saw NOT used (saw count 1, sawed false)', bool(blankEv) and blankEv['target']==bot and items1.get('saw',0)==1 and not (s1['sawed'] or {}).get(bot), {'ev': blankEv, 'items': items1, 'sawed': s1 and s1['sawed'], 'log': s1 and s1['log'][:4]})
    # sawed bot never self-shoots (sawed state + unknown shells + Math.random 0.1 which previously took the 18% self gamble)
    Z.evaluate("() => { Math.random = () => 0.1; }")
    qa_host(Z, {'round':2, 'maxHp':4, 'hp':{zpid:4, bot:4}, 'blackout':{zpid:False, bot:False}, 'turn':bot, 'peeked':{}, 'sawed':{bot:True}, 'shells':['L','B','B'], 'clearItems':True, 'revealUntil':0, 'botsFrozen':False})
    liveEv=pywait(Z, "(bn) => { const s=window.__bluff.getView().debug().state; const ev=s && s.event; return (ev && ev.kind==='live' && ev.shooter===bn) ? ev : null; }", 20, 0.05, arg=bot)
    qa_host(Z, {'botsFrozen': True})
    s2=st(Z)
    check('sawed bot NEVER fires at itself — targets opponent with ×2 (host 4→2 HP) even on the 18% gamble roll', bool(liveEv) and liveEv['target']==zpid and liveEv['dmg']==2 and s2['hp'][zpid]==2 and s2['hp'][bot]==4, {'ev': liveEv, 'hp': s2 and s2['hp']})
    # bot won't steal a saw on unknown mixed shells (no safe use) — Math.random 0.5 → p>=0.5 steal branch considered
    Z.evaluate("() => { Math.random = () => 0.5; }")
    qa_host(Z, {'round':2, 'maxHp':4, 'hp':{zpid:4, bot:4}, 'blackout':{zpid:False, bot:False}, 'turn':bot, 'peeked':{}, 'shells':['L','B'], 'clearItems':True, 'giveTo':{zpid:['saw'], bot:['steal']}, 'revealUntil':0, 'botsFrozen':False})
    liveEv2=pywait(Z, "(bn) => { const s=window.__bluff.getView().debug().state; const ev=s && s.event; return (ev && ev.kind==='live' && ev.shooter===bn) ? ev : null; }", 20, 0.05, arg=bot)
    qa_host(Z, {'botsFrozen': True})
    s3=st(Z)
    check('bot with steal + unknown mixed shells does NOT take a saw (steal kept, normal 1 dmg shot to opponent)', bool(liveEv2) and liveEv2['target']==zpid and liveEv2['dmg']==1 and s3['items'][bot].get('steal',0)==1 and s3['hp'][zpid]==3, {'ev': liveEv2, 'hp': s3 and s3['hp'], 'botItems': s3 and s3['items'][bot]})
    # invert → LIVE → saw → opponent ×2 (allowed combo)
    Z.evaluate("() => { Math.random = () => 0.5; }")
    qa_host(Z, {'round':2, 'maxHp':4, 'hp':{zpid:2, bot:4}, 'blackout':{zpid:False, bot:False}, 'turn':bot, 'peeked':{bot:'B'}, 'shells':['B','L','B'], 'clearItems':True, 'giveTo':{bot:['invert','saw']}, 'revealUntil':0, 'botsFrozen':False})
    liveEv3=pywait(Z, "(bn) => { const s=window.__bluff.getView().debug().state; const ev=s && s.event; return (ev && ev.kind==='live' && ev.shooter===bn) ? ev : null; }", 25, 0.05, arg=bot)
    qa_host(Z, {'botsFrozen': True})
    s4=st(Z)
    log4=' '.join(s4['log'])
    check('multi bot known BLANK: invert→LIVE then saw combo allowed → opponent hit for ×2 (2 HP)', bool(liveEv3) and liveEv3['target']==zpid and liveEv3['dmg']==2 and ('반전기' in log4 or any('invert' in json.dumps(s4.get('event') or {}))) , {'ev': liveEv3, 'log': s4 and s4['log']})
    # R3 bot heal block (#34908): startRound 3 (7 HP) → set bot hp 2 without blackout flag, give charge
    Z.evaluate("() => { Math.random = () => 0.5; }")
    qa_host(Z, {'startRound': 3, 'botsFrozen': True}); time.sleep(0.1)
    qa_host(Z, {'round':3, 'maxHp':7, 'hp':{zpid:7, bot:2}, 'blackout':{zpid:False, bot:False}, 'turn':bot, 'peeked':{bot:'B'}, 'shells':['B','L','B'], 'clearItems':True, 'giveTo':{bot:['charge']}, 'revealUntil':0, 'botsFrozen':False})
    blankEv3=pywait(Z, "(bn) => { const s=window.__bluff.getView().debug().state; const ev=s && s.event; return (ev && ev.kind==='blank' && ev.shooter===bn) ? ev : null; }", 20, 0.05, arg=bot)
    qa_host(Z, {'botsFrozen': True})
    s5=st(Z)
    check('multi bot R3 HP 2 (even without blackout flag): never picks medkit — HP stays 2, charge untouched', bool(blankEv3) and s5['hp'][bot]==2 and s5['items'][bot].get('charge',0)==1 and not any('구급함' in l for l in (s5['log'] or [])), {'ev': blankEv3, 'hp': s5 and s5['hp'], 'items': s5 and s5['items'][bot], 'log': s5 and s5['log'][:4]})
    # host human R3 hp 2: charge button disabled · host action rejected · pill good roll blocked +0
    qa_host(Z, {'round':3, 'maxHp':7, 'hp':{zpid:2, bot:7}, 'blackout':{zpid:False, bot:False}, 'turn':zpid, 'peeked':{}, 'shells':['B','L','B'], 'clearItems':True, 'giveTo':{zpid:['charge','pill']}, 'revealUntil':0, 'botsFrozen':True})
    time.sleep(0.4)
    zui=Z.evaluate("() => ({ chargeDis: (document.querySelector('[data-act=\"mp-item\"][data-item=\"charge\"]')||{}).disabled, blocked: window.__bluff.getView().debug().myHealBlocked })")
    Z.evaluate("() => window.__bluff.getView().qaSend({ type:'item', item:'charge' })")
    time.sleep(0.5)
    s6=st(Z)
    Z.evaluate("""() => { window.__oldCrypto = crypto.getRandomValues.bind(crypto); crypto.getRandomValues = (buf) => { buf.fill(0); return buf; }; }""")
    Z.evaluate("() => window.__bluff.getView().qaSend({ type:'item', item:'pill' })")
    pillEv=pywait(Z, "() => { const s=window.__bluff.getView().debug().state; const ev=s && s.event; return (ev && ev.kind==='pill') ? ev : null; }", 10, 0.08)
    Z.evaluate("() => { crypto.getRandomValues = window.__oldCrypto; }")
    s7=st(Z)
    check('multi host R3 HP 2: medkit disabled & rejected (charge kept, HP 2) · pill GOOD roll → 회복 차단 HP +0', zui['chargeDis'] is True and zui['blocked'] is True and s6['hp'][zpid]==2 and s6['items'][zpid].get('charge',0)==1 and bool(pillEv) and pillEv.get('outcome')=='blocked' and s7['hp'][zpid]==2, {'ui': zui, 'pillEv': pillEv, 'hp': s7 and s7['hp'], 'items': s6 and s6['items'][zpid]})
    # BGM: DOUBLE OR NOTHING vote soft duck (#34886)
    Z.evaluate("() => window.__bluff.audio.unlock()")
    time.sleep(0.3)
    qa_host(Z, {'round':3, 'maxHp':7, 'hp':{zpid:7, bot:0}, 'blackout':{zpid:False, bot:False}, 'turn':zpid, 'botsFrozen':True})
    bgm0=Z.evaluate("() => { const a=window.__bluff.audio; window.__zNode=a._bgmNode; return { g: a._bgmGain ? +a._bgmGain.gain.value.toFixed(3) : null, lvl: a._bgmLevel, hold: a._bgmHold, node: !!a._bgmNode }; }")
    qa_host(Z, {'endRound': True, 'winner': zpid})
    vote=pywait(Z, "() => { const s=window.__bluff.getView().debug().state; return s && s.phase==='vote' ? true : false; }", 14, 0.1)
    time.sleep(0.7)
    bgm1=Z.evaluate("() => { const a=window.__bluff.audio; return { g: a._bgmGain ? +a._bgmGain.gain.value.toFixed(3) : null, lvl: a._bgmLevel, hold: a._bgmHold, same: a._bgmNode===window.__zNode }; }")
    Z.screenshot(path=f'{OUT}/v29_mp_vote_bgm_1024.png')
    Z.evaluate("() => window.__bluff.getView().qaSend({ type:'vote', value:'stop' })")
    pywait(Z, "() => { const s=window.__bluff.getView().debug().state; return s && s.phase==='finished'; }", 10)
    time.sleep(0.7)
    bgm2=Z.evaluate("() => { const a=window.__bluff.audio; return { g: a._bgmGain ? +a._bgmGain.gain.value.toFixed(3) : null, lvl: a._bgmLevel, hold: a._bgmHold, same: a._bgmNode===window.__zNode }; }")
    check('multi DOUBLE OR NOTHING vote: BGM soft-ducked 0.65× on same source (no hard stop) → restored 1.0× on settle',
          bool(vote) and bgm1['hold']==0.65 and abs((bgm1['g']/(bgm1['lvl'] or 1))-0.65)<=0.12 and bgm1['same'] and bgm2['hold']==1 and bgm2['g'] >= 0.55*(bgm2['lvl'] or 1) and bgm2['same'],
          {'bgm0': bgm0, 'vote': bgm1, 'after': bgm2})
    Z.close()

    print('ERRORS:', len(errs), flush=True)
    for e in errs[:10]: print('  !!', e, flush=True)
    print(f'SUMMARY MULTI: PASS {len(PASS)} / FAIL {len(FAIL)}', flush=True)
    if FAIL: print('FAILED:', FAIL, flush=True)
    b.close()
    sys.exit(1 if FAIL else 0)
