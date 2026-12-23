# BUCKSHOT ROULETTE v2.8 — MULTIPLAYER E2E (run twice: RUN=1 2P · RUN=2 4P [2 humans + 2 AI · full 3 rounds])
#  jammer skip · remote (3–4P only) · pill · phone ×4 cases (host/guest/steal/1-shell) · inverter ?? all seats
#  · hardcore reveal subtitle · reload motion/subtitle · round-transition briefcase · 4P R3 7/7 · 15 s offer picker
#  · defib model gone (0) · latency measurements (click→screen ms · host↔guest fire gap ms)
import os, sys, time, json, threading, http.server, socketserver, functools
from playwright.sync_api import sync_playwright
ROOT='/workspace/bluff-club'; PORT=int(os.environ.get('PORT','9023')); OUT=f'{ROOT}/screenshots/v28'; os.makedirs(OUT, exist_ok=True)
RUN=int(os.environ.get('RUN','1')); FAST=int(os.environ.get('FAST','0'))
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
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=CHROME, args=CHROME_ARGS, env=ENV)
    ctx=b.new_context(viewport={'width':1024,'height':768})
    errs=[]
    A=newtab(ctx,'HOST',errs); B=newtab(ctx,'GUEST',errs)
    nP, nBots, mode = (2,0,'quick') if RUN==1 else (4,2,'full')
    ok, code = make_room(ctx, A, B, nP, nBots, mode)
    check(f'RUN{RUN}: {nP}P room started (host+guest)', ok)
    pidA=A.evaluate("() => window.__bluff.net.getPid()"); pidB=B.evaluate("() => window.__bluff.net.getPid()")
    order=st(A)['order']; print('order', order, 'A', pidA, 'B', pidB, flush=True)
    if RUN==2: qa_host(A, {'botsFrozen': True})  # deterministic E2E with dealer-AI seats seated (their turns turn-order still counts)
    # scene loads new v2.8 models, no defib ever
    loaded=A.evaluate("() => { const sc=window.__BS_SCENES__.at(-1); return { loaded: (sc.loaded||[]).concat(sc.errors||[]), dbgLoaded: window.__bluff.getView().debug().scene3d.loaded || [], errors: sc.errors||[] }; }")
    allL=json.dumps(loaded)
    check('multi loads jammer.glb + remote.glb + pill_bottle.glb', all(x in allL for x in ['jammer.glb','remote.glb','pill_bottle.glb']), allL[:200])
    check('no defibrillator GLB loaded in multi (3D defib fully removed)', ('defibrillator' not in allL) and (loaded.get('errors')==[]), loaded.get('errors'))
    # ---- jammer ----
    print('-- jammer --', flush=True)
    qa_host(A, {'turn': pidA, 'shells':['L','B','L','B'], 'round':1, 'hp':{pidA:4, pidB:2}, 'maxHp':4, 'blackout':{pidA:False,pidB:False}, 'clearItems':True, 'revealUntil':0, 'giveTo':{pidA:['cuffs']}})
    wait_turn(A)
    time.sleep(0.4)
    btn=pywait(A, "() => { const b=document.querySelector('[data-act=\"mp-item\"][data-item=\"cuffs\"]'); return b ? {txt: b.getAttribute('title'), name: (b.querySelector('.bi-name')||{}).innerText} : null; }", 5)
    check('2P/4P: cuffs slot displays 재머 (JAMMER label + jammer icon)', bool(btn) and '재머' in (btn.get('name') or ''), btn)
    A.evaluate("() => { window.__bannerSeen=[]; const mo=new MutationObserver(()=>{ const el=document.querySelector('#mpItemBanner'); if (el && el.classList.contains('show') && el.textContent && window.__bannerSeen[window.__bannerSeen.length-1]!==el.textContent) window.__bannerSeen.push(el.textContent.replace(/\\s+/g,' ').trim()); }); mo.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['class']}); window.__moBan=mo; }")
    A.evaluate("() => window.__bluff.getView().qaSend({ type:'item', item:'cuffs', targetId: '%s' })" % pidB)
    okc=pywait(B, "() => { const s=window.__bluff.getView().debug().state; return !!(s && s.cuffSkip && s.cuffSkip[window.__bluff.getView().debug().pid]); }", 8)
    bsub=pywait(B, "() => { const el=document.querySelector('#mpBsSubtitle'); return el && el.classList.contains('show') && /재머/.test(el.textContent) ? el.textContent : null; }", 6)
    aban_seen=A.evaluate("() => { if (window.__moBan) window.__moBan.disconnect(); return window.__bannerSeen || []; }")
    aban = next((x for x in aban_seen if '재머' in x), None)
    check('jammer: target gets SKIP (cuffSkip) + both screens show 재머 banner/subtitle', bool(okc) and bool(bsub) and bool(aban), {'skip': bool(okc), 'subB': bsub, 'bannerA': aban or aban_seen[:3]})
    bskip=pywait(A, "() => { const lbl=document.querySelector('#mpBsSeatLabels'); return lbl && /SKIP/.test(lbl.textContent) ? lbl.textContent.replace(/\\s+/g,' ').trim() : null; }", 4)
    bskip2=B.evaluate("() => { const b=document.querySelector('.bs3d-seat.me .bs-cuffbadge, .bs3d-seatlabels'); return b ? b.textContent.replace(/\\s+/g,' ').trim() : null; }")
    check('jammer: SKIP badge on the scoreboard seat label (host view)', bool(bskip) and 'SKIP' in (bskip or ''), {'labels':bskip, 'guestView':bskip2})
    # turn passes host → guest(skipped) → back to host via a LIVE shot at guest (hp 2→1)
    A.evaluate("() => window.__bluff.getView().qaSend({ type:'shoot', target:'opp', targetId: '%s' })" % pidB)
    exp_next=order[(order.index(pidB)+1) % len(order)]
    back=pywait(A, "((en) => { const s=window.__bluff.getView().debug().state; return !!(s && s.phase==='play' && s.turn===en); })", 25, 0.1, arg=exp_next) if False else pywait(A, "(en) => { const s=window.__bluff.getView().debug().state; return !!(s && s.turn===en); }", 25, 0.1, arg=exp_next)
    time.sleep(0.3); sA=st(A)
    check('jammer: skipped player loses the turn — turn advances past them to the next seat (skip event logged)', bool(back) and any('재머' in l for l in (sA.get('log') or [])) and not sA['cuffSkip'].get(pidB), {'turn': sA.get('turn'), 'expected': exp_next, 'log': sA.get('log', [])[:3]})
    # ---- defib removal + HP>0 hit flash ----
    flashB=pywait(B, "() => !!document.querySelector('#mpBsDefibFlash.show')", 12)
    dbinfo=B.evaluate("() => { const sc=window.__BS_SCENES__.at(-1); const q=sc.qaInfo(); return { defibPlays:q.defibPlays, anim:q.defibAnim, pos:q.defibPos }; }")
    check('multi HP>0 surviving hit: blackout → white flash (no 3D defib, qaInfo 0)', bool(flashB) and dbinfo['defibPlays']==0 and dbinfo['anim'] is None and dbinfo['pos'] is None, dbinfo)
    if not FAST:
        # ---- RELOAD: shell rack reveal + subtitle + motion (shells now 3 left; force empty via qaHost) ----
        print('-- reload reveal --', flush=True)
        qa_host(A, {'turn': pidA, 'shells':['B'], 'hp':{pidA:4, pidB:2}, 'revealUntil':0})
        wait_turn(A)
        rvA0=(dbg(A).get('revealPlays') or 0); rvB0=(dbg(B).get('revealPlays') or 0)
        subSeen=[]; turns=0
        A.evaluate("() => window.__bluff.getView().qaSend({ type:'shoot', target:'self' })")
        tb=pywait(B, "() => { const el=document.querySelector('#mpBsSubtitle'); return el && el.classList.contains('show') && /실탄 \\d+발 · 공탄 \\d+발/.test(el.textContent) ? el.textContent : null; }", 25)
        ta=pywait(A, "() => { const el=document.querySelector('#mpBsSubtitle'); return el && el.classList.contains('show') && /실탄 \\d+발 · 공탄 \\d+발/.test(el.textContent) ? el.textContent : null; }", 6)
        time.sleep(0.9)
        try: B.screenshot(path=f'{OUT}/v28_mp_reload_reveal.png')
        except Exception: pass
        rvA1=(dbg(A).get('revealPlays') or 0); rvB1=(dbg(B).get('revealPlays') or 0)
        check('MP reload: SHELL RACK reveal plays on host & guest with subtitle "실탄 N발 · 공탄 N발"',
              bool(ta) and bool(tb) and rvA1>rvA0 and rvB1>rvB0, {'subA':ta,'subB':tb,'revA':[rvA0,rvA1],'revB':[rvB0,rvB1]})
        wait_play(A, 10); time.sleep(0.4)
        # ---- phone ×4 ----
        print('-- phone x4 --', flush=True)
        def phone_case(name, actor, shells, steal=False):
            qa_host(A, {'turn': pidA if actor=='host' else pidB, 'shells': shells, 'hp':{pidA:4, pidB:2}, 'maxHp':4, 'round':1, 'blackout':{pidA:False,pidB:False}, 'clearItems':True, 'revealUntil':0,
                        'giveTo': ({pidB:['steal'], pidA:['phone']} if steal else ({pidA:['phone']} if actor=='host' else {pidB:['phone']}))})
            tgt = A if actor=='host' else B
            other = B if actor=='host' else A
            wait_turn(tgt)
            time.sleep(0.4)
            other.evaluate("() => { window.__seen=[]; const mo=new MutationObserver(()=>{ const s=document.querySelector('#mpBsSubtitle'); if (s && s.classList.contains('show') && s.textContent && window.__seen[window.__seen.length-1]!==s.textContent) window.__seen.push(s.textContent); }); mo.observe(document.getElementById('mpBsStage'),{childList:true,subtree:true,attributes:true,attributeFilter:['class']}); window.__moSeen=mo; }")
            if steal:
                tgt.evaluate("([hid]) => window.__bluff.getView().qaSend({ type:'item', item:'steal', targetId: hid, stealKey:'phone' })", [pidA if actor!='host' else pidB])
            else:
                tgt.evaluate("() => window.__bluff.getView().qaSend({ type:'item', item:'phone' })")
            time.sleep(1.7)
            res=tgt.evaluate("() => { const d=window.__bluff.getView().debug(); const el=document.querySelector('#mpBsSubtitle'); return { pred: d.priv && d.priv.pred, sub: el ? el.textContent : '', show: el && el.classList.contains('show'), predHud: (document.querySelector('.bs-pred')||{}).innerText||'' }; }")
            oseen=other.evaluate("() => { if (window.__moSeen) window.__moSeen.disconnect(); return window.__seen || []; }")
            return res, oseen
        r1,o1 = phone_case('host direct', 'host', ['L','B','L','B'])
        check('phone 1/4 host direct: own pred result + subtitle', bool(r1['pred']) and ('예언폰' in r1['sub']) and bool(r1['predHud']), r1)
        check('phone 1/4 other seat sees "예언폰 사용" (no secret content)', any('예언폰' in x for x in o1) and not any(('실탄이다' in x or '공탄이다' in x) and x.startswith('승민 —') for x in o1), o1[:4])
        time.sleep(0.3)
        r2,o2 = phone_case('guest direct', 'guest', ['L','B','L','B'])
        check('phone 2/4 guest direct: own pred result + subtitle', bool(r2['pred']) and ('예언폰' in r2['sub']) and bool(r2['predHud']), r2)
        time.sleep(0.3)
        r3,o3 = phone_case('guest steal phone', 'guest', ['L','B','L','B'], steal=True)
        check('phone 3/4 guest STEALS phone from host: pred delivered to thief', bool(r3['pred']) and ('예언폰' in r3['sub']), r3)
        time.sleep(0.3)
        r4,o4 = phone_case('host 1 shell', 'host', ['L'])
        check('phone 4/4 host direct with 1 shell left: works (바로 다음 탄)', bool(r4['pred']) and r4['pred']['idx']==0 and ('바로 다음 탄' in r4['sub']), r4)
        time.sleep(0.3)
        # ---- inverter ?? for every seat ----
        print('-- inverter --', flush=True)
        qa_host(A, {'turn': pidB, 'shells':['L','B','L','B'], 'hp':{pidA:4, pidB:2}, 'maxHp':4, 'round':1, 'blackout':{pidA:False,pidB:False}, 'clearItems':True, 'revealUntil':0, 'inverted':False, 'giveTo':{pidB:['invert']}})
        wait_turn(B); time.sleep(0.4)
        B.evaluate("() => window.__bluff.getView().qaSend({ type:'item', item:'invert' })")
        okA=pywait(A, "() => { const s=window.__bluff.getView().debug().state; return !!(s && (s.inverted||s.shellsUnknown)); }", 8)
        okB=pywait(B, "() => { const s=window.__bluff.getView().debug().state; return !!(s && (s.inverted||s.shellsUnknown)); }", 4)
        time.sleep(0.5)
        hudA=A.evaluate("() => ({ comp: (document.querySelector('.bs-comp')||{}).innerText||'', status: (document.querySelector('#mp3dStatus')||{}).innerText||'', hide: (window.__BS_SCENES__.at(-1).state||{}).hideCounts })")
        hudB=B.evaluate("() => ({ comp: (document.querySelector('.bs-comp')||{}).innerText||'', status: (document.querySelector('#mp3dStatus')||{}).innerText||'', hide: (window.__BS_SCENES__.at(-1).state||{}).hideCounts })")
        check('inverter: state flags for all players (inverted + shellsUnknown)', bool(okA and okB), st(A).get('shellsUnknown'))
        check('inverter: HOST HUD + 3D scoreboard masked as ?? (hideCounts true)', ('LIVE ??' in hudA['comp'] and 'BLANK ??' in hudA['comp']) and '??' in hudA['status'] and hudA['hide'] is True, hudA)
        check('inverter: GUEST HUD + 3D scoreboard masked as ?? (hideCounts true)', ('LIVE ??' in hudB['comp'] and 'BLANK ??' in hudB['comp']) and '??' in hudB['status'] and hudB['hide'] is True, hudB)
        # reload clears the mask
        qa_host(A, {'turn': pidA, 'shells':['B'], 'hp':{pidA:4, pidB:2}, 'revealUntil':0})
        wait_turn(A)
        A.evaluate("() => window.__bluff.getView().qaSend({ type:'shoot', target:'self' })")
        okc=pywait(A, "() => { const s=window.__bluff.getView().debug().state; return !!(s && s.phase==='play' && !s.inverted && !s.shellsUnknown && (window.__BS_SCENES__.at(-1).state||{}).hideCounts === false); }", 25)
        check('inverter mask clears on reload for every seat (hideCounts false)', bool(okc))
        wait_play(A, 10); time.sleep(0.5)
        # ---- offer picker in MP (8-slot full) ----
        print('-- 8-slot offer --', flush=True)
        full8=['magnifier','drink','cuffs','saw','charge','invert','phone','steal']
        qa_host(A, {'turn': pidB, 'shells':['B'], 'hp':{pidA:4, pidB:2}, 'maxHp':4, 'round':1, 'clearItems':True, 'revealUntil':0, 'giveTo':{pidB: full8}})
        wait_turn(B); time.sleep(0.4)
        B.evaluate("() => window.__bluff.getView().qaSend({ type:'shoot', target:'self' })")
        of=pywait(B, "() => { const s=window.__bluff.getView().debug().state; return s && s.offers && s.offers[window.__bluff.getView().debug().pid] ? s.offers[window.__bluff.getView().debug().pid] : null; }", 25)
        check('MP offer: full 8-slot tray → incoming item offer with 15 s deadline', bool(of) and (of.get('deadline',0) - int(time.time()*1000) > 5000), of)
        ui=pywait(B, "() => !!document.querySelector('.bs-offer-card') ? document.querySelector('.bs-offer-card').innerText.replace(/\\s+/g,' ').slice(0,400) : null", 4)
        check('MP offer: guest picker overlay shows incoming item + 8 slots + 안 받기', bool(ui) and '안 받기' in ui and 'SLOT' in ui, ui)
        if ui:
            before=st(A)['slots'][pidB][:]
            ck=click(B, '.bs-offer-slot[data-slot="2"]')
            if not ck: print('   offer click failed: button disabled/absent', flush=True)
            done=pywait(A, "() => { const s=window.__bluff.getView().debug().state; return !s.offers || Object.keys(s.offers).length===0; }", 8)
            print('OFFERDBG', {'ck':ck,'done':bool(done),'Bopt':dbg(B).get('optimistic'),'Bpend':dbg(B).get('pending'),'Boffers':dbg(B).get('offers'),'Aoffers':(st(A).get('offers')),'Alog':(st(A).get('log') or [])[:2]}, flush=True)
            sA=st(A); ch=json.dumps(before)+'→'+json.dumps(sA['slots'][pidB])
            check('MP offer: choosing slot 2 replaces it with the incoming item (positions fixed) + offer cleared', bool(done) and sA['slots'][pidB][2]==of['key'] and sA['slots'][pidB][0]==before[0], ch)
        time.sleep(0.5); wait_play(A, 8)
        # ---- 4P: 3R 7/7 + remote + dir ----
    if RUN==2:
        print('-- 4P R3 7/7 + remote --', flush=True)
        qa_host(A, {'startRound': 3, 'revealUntil':0})
        okr=pywait(A, "() => { const s=window.__bluff.getView().debug().state; return !!(s && s.round===3 && s.maxHp===7 && (s.phase==='play')); }", 15)
        time.sleep(1.3)
        sA=st(A); sB=st(B)
        allhp7 = all(sA['hp'].get(i)==7 for i in sA['order']) and all(sA['maxHpBySeat'].get(i)==7 for i in sA['order'])
        allhp7b = all(sB['hp'].get(i)==7 for i in sB['order']) and all(sB['maxHpBySeat'].get(i)==7 for i in sB['order'])
        check('4P R3: every seat (host · guest · AI1 · AI2) = HP 7/7 (maxHpBySeat all 7)', bool(okr) and allhp7 and allhp7b, {'hpA':sA.get('hp'), 'maxA':sA.get('maxHpBySeat')})
        time.sleep(0.6)
        try: A.screenshot(path=f'{OUT}/v28_mp_4p_3r.png')
        except Exception: pass
        sc=pywait(A, "() => { const s=window.__BS_SCENES__.at(-1); const stt=s.state||{}; return (stt.seats && stt.seats.length===4 && stt.maxHp===7) ? { seats: stt.seats.map(x=>x.name), maxHp: stt.maxHp, mhs: stt.maxHpBySeat } : null; }", 5)
        check('4P scoreboard state: 4 seats (승민 + DEALER AI 1/2) with maxHp 7 (HP 7/7 columns)', bool(sc) and sc['maxHp']==7 and sum(1 for n in sc['seats'] if 'AI' in n)>=2, sc)
        # remote
        qa_host(A, {'turn': pidA, 'shells':['L','B','L','L'], 'hp':{i:7 for i in st(A)['order']}, 'maxHp':7, 'round':3, 'blackout':{i:False for i in st(A)['order']}, 'clearItems':True, 'revealUntil':0, 'giveTo':{pidA:['remote']}})
        wait_turn(A); time.sleep(0.4)
        A.evaluate("() => window.__bluff.getView().qaSend({ type:'item', item:'remote' })")
        flip=pywait(A, "() => { const s=window.__bluff.getView().debug().state; return s && s.dir===-1 ? s.dir : null; }", 8)
        flipB=pywait(B, "() => { const s=window.__bluff.getView().debug().state; return s && s.dir===-1 ? s.dir : null; }", 5)
        time.sleep(0.4)
        pillB=B.evaluate("() => { const p=document.querySelector('.mp-dirpill'); return p ? {txt:p.innerText, cls:p.className} : null; }")
        subR=pywait(A, "() => { const el=document.querySelector('#mpBsSubtitle'); return el && el.classList.contains('show') && /리모트/.test(el.textContent) ? el.textContent : null; }", 4)
        check('remote (4P): flips turn direction for everyone + HUD direction pill shows 반시계 + banner', bool(flip and flipB) and bool(pillB and 'rev' in pillB['cls'] and '반시계' in pillB['txt']) and bool(subR), {'pill':pillB,'sub':subR})
        # direction affects next turn: host shoots AI(0th next) with LIVE → next should be order[3]
        tgt=[i for i in st(A)['order'] if i!=pidA][0]
        A.evaluate("(t) => window.__bluff.getView().qaSend({ type:'shoot', target:'opp', targetId: t })", tgt)
        nxt=pywait(A, "() => { const d=window.__bluff.getView().debug(); const s=d.state; return (s && s.phase==='play' && s.turn!==d.pid) ? s.turn : null; }", 22)
        exp=st(A)['order'][(st(A)['order'].indexOf(pidA)-1) % len(st(A)['order'])]
        check('remote: next turn advances COUNTER-CLOCKWISE (order[-1] instead of order[+1])', nxt==exp, {'next': nxt, 'expected': exp, 'order': st(A)['order']})
        # ---- pill via steal? simple direct: host pill good/bad (stub crypto in host page) ----
        print('-- pill (MP) --', flush=True)
        qa_host(A, {'turn': pidA, 'shells':['L','B','L','B'], 'hp':{pidA:4, pidB:5}, 'maxHp':7, 'round':3, 'blackout':{pidA:False,pidB:False}, 'clearItems':True, 'revealUntil':0, 'giveTo':{pidA:['pill','pill']}})
        A.evaluate("() => { window.__grv = crypto.getRandomValues.bind(crypto); window.__FR = null; Object.defineProperty(crypto,'getRandomValues',{configurable:true, value:(b)=>{ if(window.__FR!==null){ b[0]=window.__FR; return b; } return window.__grv(b); }}); }")
        wait_turn(A)
        A.evaluate("() => { window.__FR = 0; }")
        A.evaluate("() => window.__bluff.getView().qaSend({ type:'item', item:'pill' })")
        p1=pywait(A, "() => { const s=window.__bluff.getView().debug().state; return s && s.hp[window.__bluff.getView().debug().pid]===6 ? s.hp[window.__bluff.getView().debug().pid] : null; }", 8)
        A.evaluate("() => { window.__FR = 1; }")
        A.evaluate("() => window.__bluff.getView().qaSend({ type:'item', item:'pill' })")
        p2=pywait(A, "() => { const s=window.__bluff.getView().debug().state; return s && s.hp[window.__bluff.getView().debug().pid]===5 ? s.hp[window.__bluff.getView().debug().pid] : null; }", 8)
        pb=pywait(B, "() => { const el=document.querySelector('#mpBsSubtitle'); return el && el.classList.contains('show') && /유효기간/.test(el.textContent) ? el.textContent : null; }", 4)
        check('pill (MP): +2 HP (4→6 capped by maxHp 7) and −1 HP (6→5) applied + subtitle on other seat', p1==6 and p2==5 and bool(pb), {'p1':p1,'p2':p2,'subB':pb})
        A.evaluate("() => { window.__FR = null; }")
    # ---- round transition briefcase ----
    print('-- round-win briefcase --', flush=True)
    try:
        A.evaluate("async () => { await window.__BS_SCENES__.at(-1)._ensureBriefcaseModel(); return true; }")
        B.evaluate("async () => { await window.__BS_SCENES__.at(-1)._ensureBriefcaseModel(); return true; }")
    except Exception as e: print('prewarm err', str(e)[:120], flush=True)
    for P_ in (A, B):
        P_.evaluate("""() => { const sc=window.__BS_SCENES__.at(-1); window.__bcStart=0; window.__bcOpen=0; window.__bcCancel=0;
          if (!sc.__bcWrapped) { sc.__bcWrapped=1; const o1=sc.startBriefcaseReveal.bind(sc); sc.startBriefcaseReveal=function(...a){ window.__bcStart++; return o1(...a); };
            const o2=sc.openBriefcase.bind(sc); sc.openBriefcase=function(){ const r=o2(); if (sc.caseReveal && sc.caseReveal.opened) window.__bcOpen++; return r; };
            const o3=sc.cancelBriefcase.bind(sc); sc.cancelBriefcase=function(){ window.__bcCancel++; return o3(); }; } }""")
    qa_host(A, {'turn': pidA, 'shells':['L','B'], 'hp':{i:(4 if i==pidA else 1) for i in st(A)['order']}, 'maxHp':4, 'round':1, 'blackout':{i:False for i in st(A)['order']}, 'revealUntil':0})
    wait_turn(A); time.sleep(0.3)
    A.evaluate("() => window.__bluff.getView().qaSend({ type:'shoot', target:'opp', targetId: '%s' })" % pidB)
    okr=pywait(A, "() => { const s=window.__bluff.getView().debug().state; return !!(s && s.phase==='round'); }", 25)
    if RUN==2:  # 4P full: host shot only kills guest (hp 1→0); others alive → not endRound. End the round explicitly:
        A.evaluate("() => window.__bluff.getView().qaHost({ endRound: true, winner: window.__bluff.net.getPid() })")
        okr=pywait(A, "() => { const s=window.__bluff.getView().debug().state; return !!(s && s.phase==='round'); }", 8)
    op=pywait(A, "() => window.__bcOpen >= 1 ? true : null", 12)
    try: A.screenshot(path=f'{OUT}/v28_mp_briefcase.png')
    except Exception: pass
    bc_gone=pywait(A, "() => { const sc=window.__BS_SCENES__.at(-1); return (!sc.caseReveal && window.__bcCancel>=1) ? true : null; }", 8)
    cnt=A.evaluate("() => ({ start: window.__bcStart, open: window.__bcOpen, cancel: window.__bcCancel })")
    cntB=B.evaluate("() => ({ start: window.__bcStart, open: window.__bcOpen, cancel: window.__bcCancel })")
    check('round win: cash briefcase reveal starts (closed → auto-open) then clears for the next round (host + guest)',
          bool(okr) and bool(op) and bool(bc_gone) and cnt['start']>=1 and cnt['open']>=1 and cntB['start']>=1 and cntB['open']>=1, {'okr':bool(okr),'A':cnt,'B':cntB})
    # ---- latency measurements (local transport) ----
    print('-- latency --', flush=True)
    if RUN==1:
        # quick mode: the round-win beat finishes the game → host hits [재대결] to start game 2 for latency checks
        again=pywait(A, "() => { const b=document.querySelector('[data-act=\"mp-again\"]'); return b && !b.disabled ? true : null; }", 10)
        if again: click(A, '[data-act="mp-again"]')
        wait_mp_ready(A, 20); wait_mp_ready(B, 20); time.sleep(0.8)
    else:
        time.sleep(0.8)
    try:
        # host: click confirm [사용] on magnifier → state rev reflected in DOM text (.bi-count change)
        qa_host(A, {'turn': pidA, 'shells':['L','B','L','B'], 'hp':{i:(4 if i==pidA else 2) for i in st(A)['order']}, 'maxHp':4, 'round':1 if RUN==1 else 3, 'blackout':{i:False for i in st(A)['order']}, 'revealUntil':0, 'clearItems':True, 'giveTo':{pidA:['magnifier']}})
        wait_turn(A); time.sleep(0.4)
        click(A, '[data-act="mp-item"][data-item="magnifier"]'); time.sleep(0.3)
        hms=A.evaluate("""() => new Promise((res) => { const hud=document.querySelector('#mpBsHud'); const t0=performance.now(); const mo=new MutationObserver(()=>{ const d=window.__bluff.getView().debug(); if (d.state && d.optimistic===null && d.state.items[d.pid].magnifier===0) { mo.disconnect(); res(Math.round(performance.now()-t0)); } }); mo.observe(hud,{childList:true,subtree:true,characterData:true,attributes:true}); const b=document.querySelector('#mpBsItemConfirm [data-act="mp-item-use"]'); if (b) b.click(); });""")
        time.sleep(0.6)
        G=pywait(A, "() => { const s=window.__bluff.getView().debug().state; return s && s.phase==='play' ? s.turn : null; }", 8)
        qa_host(A, {'turn': pidB, 'shells':['L','B','L','B'], 'hp':{i:(4 if i==pidB else 2) for i in st(A)['order']}, 'maxHp':4, 'round':1 if RUN==1 else 3, 'clearItems':True, 'revealUntil':0, 'giveTo':{pidB:['magnifier']}})
        wait_turn(B); time.sleep(0.4)
        click(B, '[data-act="mp-item"][data-item="magnifier"]'); time.sleep(0.3)
        gms=B.evaluate("""() => new Promise((res) => { const hud=document.querySelector('#mpBsHud'); const t0=performance.now(); const mo=new MutationObserver(()=>{ const d=window.__bluff.getView().debug(); if (d.state && d.optimistic===null && d.state.items[d.pid].magnifier===0) { mo.disconnect(); res(Math.round(performance.now()-t0)); } }); mo.observe(hud,{childList:true,subtree:true,characterData:true,attributes:true}); const b=document.querySelector('#mpBsItemConfirm [data-act="mp-item-use"]'); if (b) b.click(); });""")
        check('latency: host & guest click→confirmed-screen ms measured (local transport)', hms is not None and gms is not None, {'host_ms':hms,'guest_ms':gms})
        time.sleep(0.5)
        # fire sync gap: host shoots → compare scene._fireLog wall-clock epoch on both tabs
        qa_host(A, {'turn': pidA, 'shells':['L','B'], 'hp':{i:4 for i in st(A)['order']}, 'maxHp':4, 'round':1 if RUN==1 else 3, 'blackout':{i:False for i in st(A)['order']}, 'clearItems':True, 'revealUntil':0})
        wait_turn(A); time.sleep(0.4)
        A.evaluate("() => { window.__BS_SCENES__.at(-1)._fireLog = []; }"); B.evaluate("() => { window.__BS_SCENES__.at(-1)._fireLog = []; }")
        A.evaluate("() => window.__bluff.getView().qaSend({ type:'shoot', target:'self' })")
        fa=pywait(A, "() => { const f=window.__BS_SCENES__.at(-1)._fireLog; return f && f.length ? f[f.length-1].t : null; }", 15)
        fb=pywait(B, "() => { const f=window.__BS_SCENES__.at(-1)._fireLog; return f && f.length ? f[f.length-1].t : null; }", 15)
        gap=abs(fa-fb) if (fa and fb) else None
        check('latency: host↔guest synchronized fire wall-clock gap measured', gap is not None, {'host_fire':fa,'guest_fire':fb,'gap_ms':gap})
        print('LATENCY', json.dumps({'host_click_ms':hms,'guest_click_ms':gms,'fire_gap_ms':gap}), flush=True)
    except Exception as e:
        print('latency measurement failed:', str(e)[:200], flush=True)
    check(f'RUN{RUN}: no console/page errors in multi E2E', len(errs)==0, errs[:5])
    print('==', len(PASS), 'PASS', len(FAIL), 'FAIL', FAIL, flush=True)
    print('RESULT', 'PASS' if not FAIL else 'FAIL')
    b.close()
    sys.exit(0 if not FAIL else 1)
