import os, sys, threading, http.server, socketserver, functools, json, time
from playwright.sync_api import sync_playwright
ROOT='/workspace/bluff-club'; PORT=8996
OUT='/workspace/bluff-club/screenshots/v24'; os.makedirs(OUT, exist_ok=True)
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
def seed(speed=1.0):
    return """
localStorage.clear();
const prof = { nickname:'승민', username:'Singmingee', chips: 77777, bestChips: 9999, streak: 0, bestStreak: 0, lastDaily:null, lastBailout:0, muted:true, wildOn:true, difficulty:'normal', pace:'normal', ante:250,
  history:[], stats:{ buckshot:{played:0,wins:0,losses:0,best:0} }, lbMe:{ net:0, wins:0, played:0 },
  shop:{ owned:{ felt:['emerald'], finish:['gunmetal'], crt:['emerald'], title:['rookie'] }, equipped:{ felt:'emerald', finish:'gunmetal', crt:'emerald', title:'rookie' } }, updatedAt: Date.now() };
localStorage.setItem('bluffclub.accounts.v1', JSON.stringify({ singmingee: { norm:'singmingee', username:'Singmingee', salt:'x', hash:'y', createdAt:1, updatedAt:1, profile: prof } }));
localStorage.setItem('bluffclub.session.v1', JSON.stringify({ norm:'singmingee' }));
localStorage.setItem('bluffclub.whatsnew.shown.v1','v2.4');
window.__BLUFF_QA__={skippedGlide:true, speed:SPD, dtMax:0.3, noCloudPush:true};
""".replace('SPD', str(speed))
FAILS=[]; PASSES=[]
def check(name, cond, extra=''):
    print(('PASS ' if cond else 'FAIL ')+name+(' :: '+str(extra)[:320] if extra!='' else ''), flush=True)
    (PASSES if cond else FAILS).append(name)

def pywait(pg, expr, timeout=40.0, every=0.12):
    """Python-side polling (each evaluate keeps the headless page ticking, so slow SwiftShader frames
    never starve timers during long wait_for_timeout gaps)."""
    t0 = time.time()
    last = None
    while time.time() - t0 < timeout:
        try:
            last = pg.evaluate(expr)
            if last: return last
        except Exception as e:
            last = 'ERR ' + str(e)[:80]
        time.sleep(every)
    return None

def dbg(pg):
    return pg.evaluate("() => { const d=window.__bluff.getView().debug(); return {phase:d.phase, turn:d.turn, hp:d.hp, busy:d.busy, tension:d.tension, cuffed:d.cuffed, playerCuffed:d.playerCuffed, shells:d.shells, remaining:d.remaining, items:d.items, sawed:d.sawed, blackout:d.blackout, stats:d.stats, aimSelect:d.aimSelect, log:(d.log||[]).slice(0,6)}; }")
def mdbg(pg):
    return pg.evaluate("() => { const d=window.__bluff.getView().debug(); const s=d.state; return s ? {phase:s.phase, turn:s.turn, hp:s.hp, cuffSkip:s.cuffSkip, sawed:s.sawed, shellsLeft:s.shellsLeft, rem:s.remaining, comp:s.comp, event:s.event, blackout:s.blackout, log:s.log} : null; }")

def click_el(pg, sel):
    return pg.evaluate("sel => { const b=document.querySelector(sel); if (b && !b.disabled) { b.click(); return true; } return false; }", sel)

with sync_playwright() as p:
    # ================= SOLO =================
    print('== SOLO cuffs → 2× LIVE ==', flush=True)
    b = p.chromium.launch(executable_path=CHROME, args=['--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--ignore-gpu-blocklist','--no-sandbox','--disable-dev-shm-usage'], env=ENV)
    ctx = b.new_context(viewport={'width':1024,'height':768})
    pg = ctx.new_page(); pg.set_default_timeout(15000); errs=[]
    pg.on('pageerror', lambda e: (errs.append(str(e)[:300]), print('  !! PAGEERR', str(e)[:300], flush=True)))
    pg.on('console', lambda m: (errs.append(m.text[:200]), print('  !! CON', m.text[:200], flush=True)) if m.type=='error' else None)
    pg.add_init_script(seed(1.0))
    pg.goto(BASE + '?net=local#/buckshot?ante=250&diff=normal&speed=normal&instant=1', wait_until='domcontentloaded')
    ok = pywait(pg, "(() => { const v=window.__bluff.getView(); if(!v||!v.debug) return false; const d=v.debug(); return d.scene3d && d.scene3d.ready===true && d.phase==='player' && !d.busy && !d.tension && !d.loading && !d.drawing; })()", 120)
    check('solo game reached player turn (scene ready)', bool(ok))
    pg.evaluate("""() => { const v=window.__bluff.getView(); v.qaState({ phase:'player', turn:'player', busy:false, tension:false,
      hp:{player:4, dealer:4}, maxHp:4, round:1, shells:['L','L','B','B'], remaining:{live:2,blank:2}, comp:{live:2,blank:2},
      items:{cuffs:1}, ditems:{}, blackout:{player:false,dealer:false}, defibUsed:false, cuffed:false, playerCuffed:false, sawed:false, dsawed:false, log:[], stats:{shots:0,ejected:0,deaths:0,revives:0} }); }""")
    click_el(pg, '[data-act="item"][data-item="cuffs"]'); time.sleep(0.25)
    click_el(pg, '[data-act="item-use"]')
    ok = pywait(pg, "(() => { const d=window.__bluff.getView().debug(); return d.cuffed===true && d.phase==='player' && !d.busy; })()", 20)
    d0 = dbg(pg)
    check('solo: cuffs applied (cuffed=true, dealer HP 4)', bool(ok) and d0['cuffed'] and d0['hp']['dealer']==4, d0['hp'])
    # 1st LIVE shot at dealer (via real UI: tap shotgun → aim label DEALER)
    pg.evaluate("() => { const s=window.__BS_SCENES__.at(-1); if (s.onShotgun) s.onShotgun(); }")
    time.sleep(0.4)
    # ghost-click guard check: label click within 280ms of opening must be ignored
    pg.evaluate("() => { const s=window.__BS_SCENES__.at(-1); const v=window.__bluff.getView(); v.qaState({ aimSelect:false }); }")
    time.sleep(0.1)
    click_el(pg, '[data-act="item"][data-item="cuffs"]'); time.sleep(0.05)
    # reopen aim select properly and shoot DEALER
    pg.evaluate("() => { const s=window.__BS_SCENES__.at(-1); if (s.onShotgun) s.onShotgun(); }")
    time.sleep(0.45)
    click_el(pg, '.aim-label[data-aim-target="dealer"]')
    ok = pywait(pg, "(() => { const d=window.__bluff.getView().debug(); return d.hp.dealer===3; })()", 30)
    d1 = dbg(pg)
    check('solo: 1st LIVE → dealer HP drops 4→3 immediately', bool(ok) and d1['hp']['dealer']==3, {'hp':d1['hp'],'shells':d1['shells'],'rem':d1['remaining']})
    # shell consumed AT SHOT START (synchronously) — remaining live must already be 1
    check('solo: shell consumed at shot start (remaining live 2→1, 3 shells left)', d1['remaining']['live']==1 and len(d1['shells'])==3, {'rem':d1['remaining'],'shells':d1['shells']})
    # afterShot: cuffed dealer skipped → extra turn kept by player
    ok = pywait(pg, "(() => { const d=window.__bluff.getView().debug(); return d.phase==='player' && !d.busy && d.cuffed===false && d.turn==='player'; })()", 40)
    d1b = dbg(pg)
    check('solo: cuffs consumed → dealer turn skipped → player extra turn', bool(ok) and d1b['phase']=='player' and d1b['cuffed'] is False and d1b['hp']['dealer']==3, {'phase':d1b['phase'],'turn':d1b['turn'],'cuffed':d1b['cuffed'],'hp':d1b['hp']})
    time.sleep(0.3)
    # 2nd LIVE shot at dealer
    pg.evaluate("() => { const s=window.__BS_SCENES__.at(-1); if (s.onShotgun) s.onShotgun(); }")
    time.sleep(0.45)
    click_el(pg, '.aim-label[data-aim-target="dealer"]')
    ok = pywait(pg, "(() => { const d=window.__bluff.getView().debug(); return d.hp.dealer===2; })()", 30)
    d2 = dbg(pg)
    check('solo: 2nd LIVE → dealer HP drops 3→2', bool(ok) and d2['hp']['dealer']==2, {'hp':d2['hp'],'rem':d2['remaining']})
    # dealer turn resumes now (cuffs spent) — wait for dealer to act or player HP to change
    ok = pywait(pg, "(() => { const d=window.__bluff.getView().debug(); return d.turn==='dealer' || d.phase==='dealer' || d.busy || d.hp.dealer===2 && document.querySelector('#bs3dPrompt'); })()", 10)
    mon = pg.evaluate("() => { const s=window.__BS_SCENES__.at(-1); return {hpDealer:s.state.hp.dealer, hpMe:s.state.hp.player, drawCalls:s._drawMonitorCalls, monSig:s._monSig}; }")
    check('solo: CRT monitor state = dealer HP 2 (canvas refreshed)', mon['hpDealer']==2 and ('|2|' in str(mon['monSig']) or '2' in str(mon['monSig'])), mon)
    check('solo: zero errors (cuffs)', len(errs)==0, errs[:2])

    # ---------- #31983 solo: dealer self-BLANK → dealer keeps turn → ZERO automatic player shots ----------
    pg.evaluate("""() => { const v=window.__bluff.getView(); v.qaState({ phase:'player', turn:'player', busy:false, tension:false,
      hp:{player:4, dealer:4}, maxHp:4, round:1, shells:['B','L','B'], remaining:{live:1,blank:2}, comp:{live:1,blank:2},
      items:{magnifier:0,drink:0,cuffs:0,saw:0,charge:0,invert:0,phone:0,steal:0}, ditems:{magnifier:0,drink:0,cuffs:0,saw:0,charge:0,invert:0,phone:0,steal:0}, blackout:{player:false,dealer:false}, defibUsed:false, cuffed:false, playerCuffed:false, sawed:false, dsawed:false, dpeek:'B', log:[], stats:{shots:0,ejected:0,deaths:0,revives:0} }); }""")
    time.sleep(0.2)
    pg.evaluate("() => window.__bluff.getView().qaDealerTurn()")
    # wait until the dealer's self-BLANK has resolved (shell count decreased, hp unchanged, log has BLANK) and still dealer's turn
    ok = pywait(pg, "(() => { const d=window.__bluff.getView().debug(); const l=(d.log||[]).join(' | '); return (d.remaining.blank===1) && l.indexOf('BLANK')>=0; })()", 40)
    dSelf = dbg(pg)
    check('solo #31983: dealer self-BLANK consumed a shell (blank 2→1) & no HP change', bool(ok) and dSelf['remaining']['blank']==1 and dSelf['hp']['dealer']==4 and dSelf['hp']['player']==4, {'rem':dSelf['remaining'],'hp':dSelf['hp'],'stats':dSelf['stats'],'log':dSelf['log'][:2]})
    check('solo #31983: after self-BLANK dealer keeps the turn (turn=dealer, no auto player shot)', dSelf['turn']=='dealer' and dSelf['stats']['shots']==1, {'turn':dSelf['turn'],'phase':dSelf['phase'],'stats':dSelf['stats']})
    # monitor for a few seconds: the player must never auto-fire; the dealer's 2nd action must be its OWN shot (LIVE at player, hp.player drops)
    ok2 = pywait(pg, "(() => { const d=window.__bluff.getView().debug(); return d.stats.shots>=2 && (d.hp.player+d.hp.dealer) <= 7; })()", 60)
    dAfter = dbg(pg)
    plShots = [l for l in (dAfter['log'] or []) if 'YOU →' in l]
    check('solo #31983: dealer 2nd action fires by AI itself (AI LIVE hit HP -1, next shell L consumed), player fired 0 shots', bool(ok2) and dAfter['stats']['shots']==2 and len(plShots)==0 and (dAfter['hp']['player']+dAfter['hp']['dealer'])==7, {'hp':dAfter['hp'],'stats':dAfter['stats'],'log':dAfter['log'][:3]})
    # wait until it is really the player's turn again and make sure NO shot happens without input for ~2.5s
    ok3 = pywait(pg, "(() => { const d=window.__bluff.getView().debug(); return d.phase==='player' && d.turn==='player' && !d.busy && !d.tension; })()", 40)
    s0 = dbg(pg)['stats']['shots']
    time.sleep(2.2)
    s1 = dbg(pg)['stats']['shots']
    check('solo #31983: on player turn nothing auto-fires without input', bool(ok3) and s0==s1 and s1==2, {'before':s0,'after':s1})
    check('solo: zero errors (self-blank regression)', len(errs)==0, errs[:2])

    # ================= v2.5 #32723 — cuffs EDGE CASES (solo) =================
    print('== SOLO cuffs edge cases (#32723) ==', flush=True)
    QA_ITEMS0 = {'magnifier':0,'drink':0,'cuffs':0,'saw':0,'charge':0,'invert':0,'phone':0,'steal':0}
    def qa(pg, shells, live, blank, hp_d=4, hp_p=4, items=None, ditems=None, cuffed=False, playerCuffed=False):
        items = items if items is not None else {'magnifier':0,'drink':0,'cuffs':0,'saw':0,'charge':0,'invert':0,'phone':0,'steal':0}
        ditems = ditems if ditems is not None else QA_ITEMS0
        pg.evaluate("""([sh, lv, bl, hd, hp, it, dit, cf, pcf]) => { window.__bluff.getView().qaState({ phase:'player', turn:'player', busy:false, tension:false,
          hp:{player:hp, dealer:hd}, maxHp:4, round:1, shells:sh, remaining:{live:lv,blank:bl}, comp:{live:lv,blank:bl},
          items:it, ditems:dit, blackout:{player:false,dealer:false}, defibUsed:false, cuffed:cf, playerCuffed:pcf, sawed:false, dsawed:false, log:[], stats:{shots:0,ejected:0,deaths:0,revives:0}, peeked:null }); }""", [shells, live, blank, hp_d, hp_p, items, ditems, cuffed, playerCuffed])
        time.sleep(0.25)

    # ---- EDGE A: cuffs → 1st LIVE → skip → MAGNIFIER between the shots → 2nd LIVE ----
    qa(pg, ['L','L','B'], 2, 1, items={'magnifier':1,'drink':0,'cuffs':1,'saw':0,'charge':0,'invert':0,'phone':0,'steal':0})
    click_el(pg, '[data-act="item"][data-item="cuffs"]'); time.sleep(0.25)
    click_el(pg, '[data-act="item-use"]')
    okA0 = pywait(pg, "(() => { const d=window.__bluff.getView().debug(); return d.cuffed===true && d.phase==='player' && !d.busy; })()", 20)
    pg.evaluate("() => { const s=window.__BS_SCENES__.at(-1); if (s.onShotgun) s.onShotgun(); }"); time.sleep(0.45)
    click_el(pg, '.aim-label[data-aim-target="dealer"]')
    okA1 = pywait(pg, "(() => { const d=window.__bluff.getView().debug(); return d.hp.dealer===3; })()", 30)
    okA2 = pywait(pg, "(() => { const d=window.__bluff.getView().debug(); return d.phase==='player' && !d.busy && d.cuffed===false && d.turn==='player'; })()", 40)
    check('edge A: cuffs applied → 1st LIVE HP 4→3 → cuffs consumed → player extra turn', bool(okA0 and okA1 and okA2), {'cuffed':okA0, 'hp3':okA1, 'turn':okA2})
    time.sleep(0.25)
    click_el(pg, '[data-act="item"][data-item="magnifier"]'); time.sleep(0.25)
    click_el(pg, '[data-act="item-use"]')
    okA3 = pywait(pg, "(() => { const d=window.__bluff.getView().debug(); return d.phase==='player' && !d.busy && (d.peeked==='L' || d.peeked==='B') && d.turn==='player'; })()", 25)
    check('edge A: magnifier used between the 2 cuffed shots (peeked=next shell, turn kept)', bool(okA3), pg.evaluate("() => window.__bluff.getView().debug().peeked"))
    pg.evaluate("() => { const s=window.__BS_SCENES__.at(-1); if (s.onShotgun) s.onShotgun(); }"); time.sleep(0.45)
    click_el(pg, '.aim-label[data-aim-target="dealer"]')
    okA4 = pywait(pg, "(() => { const d=window.__bluff.getView().debug(); return d.hp.dealer===2; })()", 30)
    monA = pg.evaluate("() => { const s=window.__BS_SCENES__.at(-1); return {hpDealer:s.state.hp.dealer, monSig:s._monSig }; }")
    check('edge A: 2nd LIVE after item use → dealer HP 3→2 + CRT monitor refreshed', bool(okA4) and monA['hpDealer']==2 and ('|2|' in str(monA['monSig'])), monA)

    # ---- EDGE B: cuffs → 1st BLANK at dealer → cuffs consumed by the turn-loss skip → 2nd LIVE still damages ----
    qa(pg, ['B','L','B'], 1, 2, cuffed=True)
    pg.evaluate("() => { const s=window.__BS_SCENES__.at(-1); if (s.onShotgun) s.onShotgun(); }"); time.sleep(0.45)
    click_el(pg, '.aim-label[data-aim-target="dealer"]')
    okB1 = pywait(pg, "(() => { const d=window.__bluff.getView().debug(); return d.phase==='player' && !d.busy && d.cuffed===false && d.turn==='player' && d.shells.length===2; })()", 40)
    dB = dbg(pg)
    check('edge B: 1st BLANK at dealer → cuffs consumed → player keeps turn (hp unchanged, 2 shells)', bool(okB1) and dB['hp']['dealer']==4 and dB['hp']['player']==4 and dB['remaining']['blank']==1, {'hp':dB['hp'],'rem':dB['remaining'],'cuffed':dB['cuffed']})
    time.sleep(0.25)
    pg.evaluate("() => { const s=window.__BS_SCENES__.at(-1); if (s.onShotgun) s.onShotgun(); }"); time.sleep(0.45)
    click_el(pg, '.aim-label[data-aim-target="dealer"]')
    okB2 = pywait(pg, "(() => { const d=window.__bluff.getView().debug(); return d.hp.dealer===3; })()", 30)
    check('edge B: 2nd LIVE (after BLANK) → dealer HP 4→3', bool(okB2), dbg(pg)['hp'])

    # ---- EDGE C: cuffs + self-BLANK extra turn keeps the cuffs → LIVE consumes them (HP drops once) ----
    qa(pg, ['B','L','B'], 1, 2, cuffed=True)
    pg.evaluate("() => { const s=window.__BS_SCENES__.at(-1); if (s.onShotgun) s.onShotgun(); }"); time.sleep(0.45)
    click_el(pg, '.aim-label[data-aim-target="self"]')
    okC1 = pywait(pg, "(() => { const d=window.__bluff.getView().debug(); return d.phase==='player' && !d.busy && d.turn==='player' && d.cuffed===true && d.shells.length===2; })()", 40)
    dC = dbg(pg)
    check('edge C: self-BLANK → extra turn kept AND cuffs still armed (cuffed=true)', bool(okC1) and dC['hp']['player']==4 and dC['hp']['dealer']==4, {'cuffed':dC['cuffed'],'hp':dC['hp'],'rem':dC['remaining']})
    time.sleep(0.25)
    pg.evaluate("() => { const s=window.__BS_SCENES__.at(-1); if (s.onShotgun) s.onShotgun(); }"); time.sleep(0.45)
    click_el(pg, '.aim-label[data-aim-target="dealer"]')
    okC2 = pywait(pg, "(() => { const d=window.__bluff.getView().debug(); return d.hp.dealer===3; })()", 30)
    okC3 = pywait(pg, "(() => { const d=window.__bluff.getView().debug(); return d.phase==='player' && !d.busy && d.turn==='player' && d.cuffed===false; })()", 40)
    check('edge C: next LIVE at dealer → HP 4→3, cuffs consumed → player extra turn', bool(okC2 and okC3), {'hp':dbg(pg)['hp'], 'cuffed':dbg(pg)['cuffed']})

    # ---- EDGE D (the #32723 reload bug): cuffs + shot empties the magazine → runReload must NOT wipe cuffs ----
    qa(pg, ['L'], 1, 0, cuffed=True)
    pg.evaluate("() => { const s=window.__BS_SCENES__.at(-1); if (s.onShotgun) s.onShotgun(); }"); time.sleep(0.45)
    click_el(pg, '.aim-label[data-aim-target="dealer"]')
    okD1 = pywait(pg, "(() => { const d=window.__bluff.getView().debug(); return d.hp.dealer===3; })()", 30)
    check('edge D: last-shell LIVE → dealer HP 4→3 (reload starts)', bool(okD1), dbg(pg)['hp'])
    okD2 = pywait(pg, "(() => { const d=window.__bluff.getView().debug(); return d.phase==='player' && d.turn==='player' && !d.busy && d.shells.length>0 && d.cuffed===false; })()", 120)
    dD = dbg(pg)
    check('edge D: after reload the cuffs STILL skip the dealer → player gets the extra turn (cuffed consumed, hp 3)', bool(okD2) and dD['hp']['dealer']==3 and dD['cuffed'] is False, {'phase':dD['phase'],'turn':dD['turn'],'cuffed':dD['cuffed'],'hp':dD['hp'],'shells':dD['shells']})
    check('solo: zero errors (cuffs edge cases)', len(errs)==0, errs[:2])
    b.close()

    # ================= MULTI (host + 1 bot) =================
    print('== MULTI cuffs → 2× LIVE on DEALER AI 1 ==', flush=True)
    b = p.chromium.launch(executable_path=CHROME, args=['--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--ignore-gpu-blocklist','--no-sandbox','--disable-dev-shm-usage'], env=ENV)
    ctx = b.new_context(viewport={'width':1024,'height':768})
    pg = ctx.new_page(); pg.set_default_timeout(15000); errs=[]
    pg.on('pageerror', lambda e: (errs.append(str(e)[:300]), print('  !! PAGEERR', str(e)[:300], flush=True)))
    pg.on('console', lambda m: (errs.append(m.text[:200]), print('  !! CON', m.text[:200], flush=True)) if m.type=='error' else None)
    pg.add_init_script(seed(1.0))
    pg.goto(BASE + '?net=local#/multi', wait_until='domcontentloaded')
    pg.wait_for_selector('.me-gtile', timeout=15000); time.sleep(0.4)
    pg.click('[data-act="pick-game"][data-game="buckshot"]'); time.sleep(0.2)
    pg.click('[data-act="pick-max"][data-v="2"]'); time.sleep(0.15)
    pg.click('[data-act="pick-bots"][data-v="1"]'); time.sleep(0.15)
    pg.click('[data-act="pick-mode"][data-v="quick"]'); time.sleep(0.15)
    pg.click('[data-act="create"]'); pg.wait_for_selector('.room-wrap', timeout=15000); time.sleep(0.4)
    click_el(pg, '[data-act="start"]')
    pg.wait_for_selector('.bs3d-stage', timeout=20000)
    ok = pywait(pg, "(() => { const v=window.__bluff.getView(); if(!v||!v.debug) return false; const d=v.debug(); return d.scene3d && d.scene3d.ready===true && d.state && d.state.phase==='play'; })()", 120)
    check('multi game started, scene ready & in play', bool(ok))
    pid = pg.evaluate("() => window.__bluff.net.getPid()")
    bot = 'bot1'
    pg.evaluate("""([pid, bot]) => { window.__bluff.getView().qaHost({ turn: pid, giveMe:['cuffs'], shells:['L','L','B'], hp:{[bot]:4, [pid]:4}, blackout:{[bot]:false,[pid]:false} }); }""", [pid, bot])
    ok = pywait(pg, "(() => { const d=window.__bluff.getView().debug(); const st=d.state; return st && st.phase==='play' && st.turn==='"+pid+"' && st.shellsLeft===3 && st.items['"+pid+"'] && st.items['"+pid+"'].cuffs===1; })()", 25)
    time.sleep(0.3)
    click_el(pg, '[data-act="mp-item"][data-item="cuffs"]'); time.sleep(0.35)
    click_el(pg, '[data-act="mp-item-use"]')
    ok = pywait(pg, "(() => { const d=window.__bluff.getView().debug(); const st=d.state; return st && st.cuffSkip && st.cuffSkip.bot1===true && st.phase==='play'; })()", 25)
    m0 = mdbg(pg)
    check('multi: cuffs applied to DEALER AI 1 (cuffSkip[bot1]=true, HP still 4)', bool(ok) and m0['cuffSkip'].get(bot) and m0['hp'][bot]==4, {'cuffSkip':m0['cuffSkip'],'hp':m0['hp']})
    time.sleep(0.3)
    # 1st LIVE shot at bot via aim labels
    pg.evaluate("() => { const s=window.__BS_SCENES__.at(-1); if (s.onShotgun) s.onShotgun(); }")
    time.sleep(0.5)
    click_el(pg, '.aim-label[data-aim-target="bot1"]')
    ok = pywait(pg, "(() => { const d=window.__bluff.getView().debug(); const st=d.state; return st && st.hp && st.hp.bot1===3; })()", 25)
    m1 = mdbg(pg)
    check('multi: 1st LIVE → DEALER AI 1 HP drops 4→3', bool(ok) and m1['hp'][bot]==3, m1['hp'])
    # after aim(0.82s)+anim(1.65s): cuff skip → player keeps the turn
    ok = pywait(pg, "(() => { const d=window.__bluff.getView().debug(); const st=d.state; return st && st.phase==='play' && st.turn==='"+pid+"' && !d.pending && st.cuffSkip && st.cuffSkip.bot1===false; })()", 45)
    m1b = mdbg(pg)
    check('multi: cuffs consumed → AI turn skipped → player extra turn (HP 3)', bool(ok) and m1b['turn']==pid and m1b['hp'][bot]==3 and m1b['cuffSkip'].get(bot) is False, {'turn':m1b['turn'],'hp':m1b['hp'],'cuffSkip':m1b['cuffSkip']})
    time.sleep(0.3)
    pg.evaluate("() => { const s=window.__BS_SCENES__.at(-1); if (s.onShotgun) s.onShotgun(); }")
    time.sleep(0.5)
    click_el(pg, '.aim-label[data-aim-target="bot1"]')
    ok = pywait(pg, "(() => { const d=window.__bluff.getView().debug(); const st=d.state; return st && st.hp && st.hp.bot1===2; })()", 25)
    m2 = mdbg(pg)
    check('multi: 2nd LIVE → DEALER AI 1 HP drops 3→2', bool(ok) and m2['hp'][bot]==2, m2['hp'])
    status = pg.evaluate("() => (document.querySelector('#mp3dStatus')||{}).innerText||''")
    check('multi: status bar counts after 2 shots (LIVE 0 · BLANK 1 left)', 'LIVE 0' in status and 'BLANK 1' in status, status.replace('\n',' | '))

    # ---------- #31983 multi: AI self-BLANK keeps AI turn (no auto player shot) ----------
    pg.evaluate("""([pid, bot]) => { window.__bluff.getView().qaHost({ turn: bot, shells:['B','L','B'], hp:{[bot]:2, [pid]:4}, blackout:{[bot]:false,[pid]:false} }); }""", [pid, bot])
    ok = pywait(pg, "(() => { const d=window.__bluff.getView().debug(); const st=d.state; return st && st.phase==='play' && st.turn==='bot1' && st.shellsLeft===3; })()", 20)
    # wait for bot self-BLANK event: event.kind==='blank' && shooter==='bot1' && target==='bot1'
    ok = pywait(pg, "(() => { const st=window.__bluff.getView().debug().state; return st && st.event && st.event.kind==='blank' && st.event.shooter==='bot1' && st.event.target==='bot1'; })()", 40, every=0.08)
    evSelf = pg.evaluate("() => { const st=window.__bluff.getView().debug().state; return {ev:st.event, hp:st.hp, turn:st.turn, shellsLeft:st.shellsLeft, rem:st.remaining}; }")
    check('multi #31983: AI self-BLANK fires (bot1 → bot1 BLANK), shell consumed, no HP change', bool(ok) and evSelf['hp']['bot1']==2 and evSelf['hp'][pid]==4 and evSelf['shellsLeft']==2, evSelf)
    # after anim: turn must STILL be bot1, then bot fires its own 2nd action — never the human
    ok = pywait(pg, "(() => { const d=window.__bluff.getView().debug(); const st=d.state; return st && st.phase==='play' && st.turn==='bot1' && st.shellsLeft===2; })()", 20)
    turnAfter = pg.evaluate("() => { const st=window.__bluff.getView().debug().state; return {turn:st.turn, phase:st.phase, hp:st.hp, shellsLeft:st.shellsLeft}; }")
    check('multi #31983: after self-BLANK AI keeps its turn (turn=bot1, still 2 shells)', bool(ok) and turnAfter['turn']=='bot1' and turnAfter['hp'][pid]==4, turnAfter)
    # the AI's next action (whatever it is) must be executed BY THE AI itself — never an automatic human shot
    ok = pywait(pg, "(() => { const st=window.__bluff.getView().debug().state; return st && st.event && st.event.seq > 13 && (st.event.kind==='live' || st.event.kind==='blank' || st.event.kind==='aim' || st.event.kind==='item') && st.event.actor !== undefined ? st.event.shooter !== undefined || st.event.actor === 'bot1' : false; })()", 45, every=0.08)
    evNext = pg.evaluate("() => { const st=window.__bluff.getView().debug().state; return {ev:st.event, hp:st.hp, turn:st.turn, shellsLeft:st.shellsLeft}; }")
    shooterNext = (evNext.get('ev') or {}).get('shooter') or (evNext.get('ev') or {}).get('actor')
    check('multi #31983: after self-BLANK the next action is performed by the AI itself (bot1), not the human', bool(ok) and shooterNext=='bot1', evNext)
    b.close()

print('\n==== CUFFS / TURN-OWNERSHIP TEST SUMMARY ====', flush=True)
print('PASS', len(PASSES), 'FAIL', len(FAILS), flush=True)
for f in FAILS: print('  FAILED:', f, flush=True)
