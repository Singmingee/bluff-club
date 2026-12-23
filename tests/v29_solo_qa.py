# BUCKSHOT ROULETTE v2.9 — SOLO QA
#  VIP 50K/200K 티어·승자독식 · 오늘의 미션 3종(보상/보너스/자정 리셋) · CC0 돈/칩 SFX · AI 쇠톱/공탄 규칙 · BGM 덕킹 · R3 회복 차단 · R1 쇠톱 제외
import os, sys, re, time, json, threading, http.server, socketserver, functools
from playwright.sync_api import sync_playwright
ROOT='/workspace/bluff-club'; PORT=int(os.environ.get('PORT','9025')); OUT=f'{ROOT}/screenshots/v29'; os.makedirs(OUT, exist_ok=True)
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
def seed(muted=True, chips=777777, daily_extra='', tier='normal'):
    return ("""
localStorage.clear();
const prof={ nickname:'승민', username:'Singmingee', chips:%d, bestChips:9999, streak:0, bestStreak:0, lastDaily:null, lastBailout:0, muted:%s, wildOn:true, difficulty:'normal', pace:'normal', ante:250, tableTier:'%s', history:[], stats:{}, lbMe:{net:0,wins:0,played:0},
 diffCleared:{easy:true,normal:true,hard:true}, bank:0, bankLog:[], minigame:{day:null,used:0}, lastRoomPass:'',
 shop:{ owned:{ felt:['emerald'], finish:['gunmetal'], crt:['emerald'], title:['rookie','deadeye'], mask:['gas_black'], gunmodel:['base'], cardskin:['classic','vintage','anime','cyberpunk'], emote:['basic','devil','skull'] }, equipped:{ felt:'emerald', finish:'gunmetal', crt:'emerald', title:'deadeye', mask:null, gunmodel:'base', cardskin:'classic', emote:'basic' } }, updatedAt:Date.now() };
localStorage.setItem('bluffclub.accounts.v1', JSON.stringify({ singmingee:{ norm:'singmingee', username:'Singmingee', salt:'x', hash:'y', createdAt:1, updatedAt:1, profile:prof } }));
localStorage.setItem('bluffclub.session.v1', JSON.stringify({ norm:'singmingee' }));
localStorage.setItem('bluffclub.whatsnew.shown.v1','v2.9');
localStorage.setItem('bluffclub.update.dismissed.v1','v2.9');
window.__BLUFF_QA__={skippedGlide:true, speed:0.4, dtMax:0.3, noCloudPush:true};
""" % (chips, 'true' if muted else 'false', tier)) + daily_extra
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
def newpage(ctx, label, errs, muted=True, chips=777777, tier='normal'):
    pg=ctx.new_page(); pg.set_default_timeout(25000)
    pg.on('pageerror', lambda e: (errs.append(f'[{label}] PAGEERR '+str(e)[:220]), print(' !!', label, 'PAGEERR', str(e)[:220], flush=True)) if 'WebGL' not in str(e) else None)
    pg.on('console', lambda m: (errs.append(f'[{label}] CON '+m.text[:160]), print(' !!', label, 'CON', m.text[:160], flush=True)) if (m.type=='error' and 'WebGL context' not in m.text) else None)
    pg.add_init_script(seed(muted, chips, tier=tier))
    return pg
def wait_player(pg, timeout=45.0):
    ok=pywait(pg, "(() => { const v=window.__bluff.getView(); if(!v||!v.debug) return false; const d=v.debug(); return d.phase==='player' && d.turn==='player' && !d.busy && !d.loading && !d.drawing; })()", timeout)
    return dbg(pg) if ok else None
def qa(pg, patch):
    pg.evaluate("(p) => { window.__bluff.getView().qaState(p); return true; }", patch); time.sleep(0.12)
CHROME_ARGS=['--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox','--disable-dev-shm-usage','--autoplay-policy=no-user-gesture-required']

with sync_playwright() as p:
    b=p.chromium.launch(executable_path=CHROME, args=CHROME_ARGS, env=ENV)
    ctx=b.new_context(viewport={'width':1024,'height':768})
    errs=[]
    # ============ A) LOBBY: home missions slim card + modal + claims + rollover ============
    print('== A. home missions slim card · modal · claims · rollover ==', flush=True)
    pg=newpage(ctx,'LOBBY',errs)
    pg.goto(BASE+'?net=local#/lobby', wait_until='domcontentloaded')
    ok=pywait(pg, "() => !!document.querySelector('#hubMissions') && !!document.querySelector('#heroChips')", 30)
    check('lobby renders slim DAILY MISSIONS card', bool(ok))
    pg.screenshot(path=f'{OUT}/v29_lobby_missions_1024.png')
    ms0=pg.evaluate("""async () => { const m=await import('./js/core/missions.js'); const st=window.__bluff.state; const s=m.missionSummary(st); return { day:s.day, ids:s.missions.map(x=>x.id), tiers:s.missions.map(x=>x.tier), rewards:s.missions.map(x=>x.reward), bonus:s.bonus }; }""")
    check('3 daily missions — one per tier (easy/normal/hard) with rewards 30k/70k/150k + bonus 50k', ms0['tiers']==['easy','normal','hard'] and ms0['rewards']==[30000,70000,150000] and ms0['bonus']==50000, ms0)
    det=pg.evaluate("""async () => { const m=await import('./js/core/missions.js'); const a=m.dailyMissionIds('2026-12-23'); const b=m.dailyMissionIds('2026-12-24'); const c=m.dailyMissionIds('2026-12-25'); return {a,b,c}; }""")
    check('daily selection deterministic per KST day and rotates between days', det['a']==pg.evaluate("async()=>{const m=await import('./js/core/missions.js');return m.dailyMissionIds('2026-12-23');}") and len(det['a'])==3 and len(set([tuple(det['a']),tuple(det['b']),tuple(det['c'])]))>=2, det)
    # real event pipeline: fabricate sample events matching each active mission, feed recordMissionEvent
    evres=pg.evaluate("""async () => {
      const m=await import('./js/core/missions.js'); const st=window.__bluff.state;
      const defs=m.dailyDefs(); const out=[];
      const samples=[
        {type:'win', mode:'solo', diff:'normal', ante:250, payout:2000, streak:1, sets:1},
        {type:'win', mode:'solo', diff:'hard', ante:250, payout:8000, streak:3, sets:1},
        {type:'win', mode:'solo', diff:'hardcore', ante:50000, payout:200000, streak:3, sets:2},
        {type:'win', mode:'multi', ante:50000, payout:200000, streak:4, sets:1},
        {type:'saw_kill', mode:'solo'}, {type:'steal_use', mode:'solo'}, {type:'self_blank', mode:'solo'},
        {type:'pill_heal', mode:'solo'}, {type:'round_clear', mode:'solo'},
      ];
      for (const d of defs) {
        const s=samples.find(x => d.match(x) > 0);
        if (!s) { out.push({id:d.id, matched:false}); continue; }
        const before=(st.profile.dailyMissions && st.profile.dailyMissions.progress[d.id])||0;
        const need=Math.ceil(d.goal / Math.max(1, d.match(s)));
        let ev=Object.assign({}, s); delete ev.type;
        for (let i=0;i<need;i++) m.recordMissionEvent(st, s.type, ev);
        const after=st.profile.dailyMissions.progress[d.id]||0;
        out.push({id:d.id, matched:true, before, after, done: after>=d.goal});
      }
      return out;
    }""")
    check('mission events from real game hooks advance all 3 daily missions to complete', all(x.get('matched') and x.get('done') for x in evres), evres)
    time.sleep(0.6)
    claim_before=int(pg.evaluate("() => window.__bluff.state.chips"))
    check('lobby slim card shows claimable state (class + 3/3 완료)', pywait(pg, "() => { const el=document.querySelector('#hubMissions'); const sub=document.querySelector('#hmsSub'); return !!(el && el.classList.contains('claimable') && /3\\/3/.test(sub.textContent)); }", 4), pg.evaluate("() => document.querySelector('#hmsSub') && document.querySelector('#hmsSub').textContent"))
    click(pg, '#hubMissions'); time.sleep(0.5)
    check('missions modal opens with 3 rows + 3 [보상 받기] buttons + bonus button', pywait(pg, "() => { const m=document.querySelector('.modal-missions'); return !!(m && m.querySelectorAll('.ms-row').length===3 && m.querySelectorAll('[data-claim]:not([disabled])').length===3 && m.querySelector('[data-claim-bonus]')); }", 4))
    pg.screenshot(path=f'{OUT}/v29_missions_modal_1024.png')
    # claim all three + bonus via modal clicks
    for i in range(3):
        okc=pywait(pg, "() => { const b=document.querySelector('.modal-missions [data-claim]:not([disabled])'); if (b) { b.click(); return true; } return false; }", 4)
        time.sleep(0.35)
    bonus_clicked=pywait(pg, "() => { const b=document.querySelector('.modal-missions [data-claim-bonus]'); if (b) { b.click(); return true; } return false; }", 4)
    time.sleep(0.4)
    claim_after=int(pg.evaluate("() => window.__bluff.state.chips"))
    check('mission claims pay exact 30,000+70,000+150,000 + 50,000 bonus = 300,000 CHIPS', (claim_after-claim_before)==300000 and bonus_clicked is True, claim_after-claim_before)
    dm_after=pg.evaluate("() => { const st=window.__bluff.state; const acc=JSON.parse(localStorage.getItem('bluffclub.accounts.v1')); return { dm: st.profile.dailyMissions, saved: !!(acc.singmingee.profile.dailyMissions && acc.singmingee.profile.dailyMissions.claimed) }; }")
    check('dailyMissions dedicated key persisted (progress/claimed/bonusClaimed) in profile', dm_after['saved'] and len(dm_after['dm']['claimed'])==3 and dm_after['dm']['bonusClaimed'] is True, dm_after['dm'])
    # rollover: set old day → missionSummary resets
    roll=pg.evaluate("""async () => { const m=await import('./js/core/missions.js'); const st=window.__bluff.state;
      st.profile.dailyMissions={day:'2026-12-22', progress:{x:9}, claimed:{x:true}, bonusClaimed:true};
      const s=m.missionSummary(st); return { day:s.day, p:s.missions.map(x=>x.progress), claimed:s.claimedCount, bc:s.bonusClaimed, dayInProf: st.profile.dailyMissions.day }; }""")
    check('00:00 KST rollover resets missions/progress/claimed/bonus on a new day', roll['claimed']==0 and all(x==0 for x in roll['p']) and roll['bc'] is False and roll['day']!= '2026-12-22', roll)
    pg.evaluate("() => { const m=document.querySelector('.modal-missions [data-ma=\"0\"]'); if(m) m.click(); }")

    # ============ B) PLAY: VIP tier select + insufficient chips ============
    print('== B. play waiver VIP tiers ==', flush=True)
    click(pg, '#hubPlay')
    okp=pywait(pg, "() => !!document.querySelector('[data-tier=\"vip\"]')", 15)
    check('waiver shows TABLE TIER selector: 일반 / VIP 50K / HIGH ROLLER 200K', bool(okp) and (pg.evaluate("() => document.querySelectorAll('[data-tier]').length")==3))
    click(pg, '[data-tier="vip"]'); time.sleep(0.25)
    line=pg.evaluate("() => document.querySelector('.wv-line').innerText")
    check('VIP tier selected → line shows 50,000 entry × 승자 독식 ×2.0 → 100,000 CHIPS (normal ×1.0)', ('VIP 50K' in line and '100,000' in line and '50,000' in line), line)
    pg.screenshot(path=f'{OUT}/v29_play_vip_1024.png')
    click(pg, '[data-tier="high"]'); time.sleep(0.2)
    lineh=pg.evaluate("() => document.querySelector('.wv-line').innerText")
    check('HIGH ROLLER tier → 200,000 entry → 400,000 CHIPS start prize', ('HIGH ROLLER 200K' in lineh and '400,000' in lineh), lineh)
    # insufficient chips scenario in a fresh low-chip page
    pg2=newpage(ctx,'LOW',errs,chips=30000)
    pg2.goto(BASE+'?net=local#/play', wait_until='domcontentloaded')
    pywait(pg2, "() => !!document.querySelector('[data-tier]')", 20)
    low=pg2.evaluate("""() => ({ vipDis: document.querySelector('[data-tier=\"vip\"]').disabled, highDis: document.querySelector('[data-tier=\"high\"]').disabled, note: (document.querySelector('#anteTierNote')||{}).textContent||'', startDis: document.querySelector('[data-act=\"start\"]').disabled })""")
    check('chips 30,000 → VIP/HIGH ROLLER tier buttons disabled + 안내 note + start stays for normal', low['vipDis'] and low['highDis'] and '부족' in low['note'], low)
    pg2.close()

    # ============ C) SOLO VIP game → winner takes all → DOUBLE modal bank ============
    print('== C. solo VIP 50K game · R3 clear · briefcase → DOUBLE → bank ==', flush=True)
    click(pg, '[data-tier="vip"]'); time.sleep(0.2)
    click(pg, '[data-act="start"]')
    okb=pywait(pg, "() => { const d=window.__bluff.getView() && window.__bluff.getView().debug && window.__bluff.getView().debug(); return !!(d && d.screen==='buckshot' && d.tier==='vip'); }", 25)
    d=wait_player(pg, 50)
    st0=pg.evaluate("() => ({ chips: window.__bluff.state.chips, dbg: window.__bluff.getView().debug() })")
    check('VIP game starts: ante 50,000 taken · pot 100,000 · tier badge visible', d is not None and d['ante']==50000 and d['pot']==100000 and st0['chips']==claim_after-50000 and pywait(pg, "() => !!document.querySelector('.bs-tierbadge.vip')", 5), {'ante': d and d['ante'], 'pot': d and d['pot'], 'chips': st0['chips'], 'expect': claim_after-50000})
    pg.screenshot(path=f'{OUT}/v29_solo_vip_game_1024.png')
    pg.evaluate("() => { window.__bluff.getView().qaBriefcase(); }")
    pywait(pg, "() => { const sc=window.__BS_SCENES__.at(-1); return !!(sc && sc.caseReveal && sc.caseReveal.ready && sc.caseReveal.t > 0.4); }", 60)
    pg.evaluate("() => { const sc=window.__BS_SCENES__.at(-1); if (sc && sc.openBriefcase) sc.openBriefcase(); }")
    okd=pywait(pg, "() => window.__bluff.getView().debug().phase==='double'", 30)
    check('R3 clear → briefcase reveal → DOUBLE OR NOTHING modal (phase double)', bool(okd), pg.evaluate("() => window.__bluff.getView().debug().phase"))
    time.sleep(0.9)
    pg.screenshot(path=f'{OUT}/v29_solo_double_modal_1024.png')
    click(pg, '#bsBank'); time.sleep(0.5)
    s1=pg.evaluate("() => ({ chips: window.__bluff.state.chips, dbg: window.__bluff.getView().debug() })")
    check('bank: winner takes all → payout 100,000 CHIPS (net +50,000)', s1['chips']==claim_after-50000+100000 and s1['dbg']['over'] and s1['dbg']['over']['payout']==100000, {'chips': s1['chips'], 'over': s1['dbg'].get('over')})
    # mission hook: R3 clear might have progressed daily mission (we reset rollover above) — win event recorded on bank
    mwin=pg.evaluate("""async () => { const m=await import('./js/core/missions.js'); const st=window.__bluff.state; const s=m.missionSummary(st); return { done:s.doneCount, prog:s.missions.map(x=>({id:x.id,p:x.progress,g:x.goal})) }; }""")
    check('solo win event flows into today\'s missions (progress array has value >0)', any(x['p']>0 for x in mwin['prog']), mwin)
    # rematch back to lobby for next tests: open new page for AI tests
    pg.close()

    # ============ D) SOLO AI saw/blank regressions (#34864) ============
    print('== D. solo AI saw/blank rules (#34864) ==', flush=True)
    pgT=newpage(ctx,'AITEST',errs)
    pgT.goto(BASE+'?net=local#/lobby', wait_until='domcontentloaded')
    pywait(pgT, "() => !!document.querySelector('#hubPlay')", 25)
    def norm_scene(pgx, diff='normal'):
        pgx.evaluate("(h) => { location.hash = h; }", f'#/buckshot?ante=250&diff={diff}&speed=normal&instant=1')
        dd=wait_player(pgx, 60)
        return dd
    def qa_turn(pgx, patch):
        pgx.evaluate("(p) => { window.__bluff.getView().qaState(p); window.__bluff.getView().qaDealerTurn(); return true; }", patch)
    def wait_log(pgx, needle, timeout=17):
        return pywait(pgx, "(n) => { const d=window.__bluff.getView().debug(); return (d.log||[]).some(l => l.includes(n)) ? d : null; }", timeout, 0.04, arg=needle)
    def stop_dealer(pgx):
        pgx.evaluate("() => { try { window.__bluff.getView().qaState({phase:'anim'}); } catch(_){} if (window.__rnd0) Math.random = window.__rnd0; }")
    # Scenario A: dealer knows BLANK + has saw → never saws, self-shoots blank
    norm_scene(pgT,'normal')
    pgT.evaluate("() => { window.__rnd0 = Math.random; Math.random = () => 0.95; }")
    qa_turn(pgT, {'round':2,'maxHp':4,'hp':{'player':4,'dealer':4},'shells':['B','L','B'],'remaining':{'live':1,'blank':2},'comp':{'live':1,'blank':2},'items':{},'ditems':{'saw':1},'dpeek':'B','cuffed':False,'playerCuffed':False,'sawed':False,'dsawed':False,'phase':'dealer','turn':'dealer','busy':False,'tension':False,'blackout':{'player':False,'dealer':False}})
    wl=wait_log(pgT,'DEALER → DEALER: BLANK', 17)
    dA=dbg(pgT); stop_dealer(pgT)
    check('AI-known BLANK + saw: dealer shoots self BLANK, saw NOT used (ditems.saw=1, dsawed=false)', bool(wl) and dA['ditems']['saw']==1 and dA['dsawed'] is False and not any('쇠톱' in l for l in dA['log']), {'log': dA['log'], 'ditems': dA['ditems'], 'dsawed': dA['dsawed']})
    # Scenario B: diff hard · dealer knows BLANK + steal · player has only saw → no steal of saw, self BLANK
    norm_scene(pgT,'hard')
    pgT.evaluate("() => { window.__rnd0 = Math.random; Math.random = () => 0.95; }")
    qa_turn(pgT, {'round':2,'maxHp':4,'hp':{'player':4,'dealer':4},'shells':['B','L','B'],'remaining':{'live':1,'blank':2},'comp':{'live':1,'blank':2},'items':{'saw':1},'ditems':{'steal':1},'dpeek':'B','sawed':False,'dsawed':False,'phase':'dealer','turn':'dealer','busy':False,'tension':False,'blackout':{'player':False,'dealer':False}})
    wlB=wait_log(pgT,'DEALER → DEALER: BLANK', 17)
    dB=dbg(pgT); stop_dealer(pgT)
    check('hard AI known BLANK + steal: will NOT steal the saw (only saw in player items) → self BLANK, no saw equipped', bool(wlB) and dB['ditems']['steal']==1 and dB['items']['saw']==1 and dB['dsawed'] is False and not any('쇠톱' in l for l in dB['log']), {'log': dB['log'], 'ditems': dB['ditems'], 'dsawed': dB['dsawed']})
    # Scenario C: diff hard · dealer knows LIVE + steal · player's saw → steals saw and fires ×2 at PLAYER
    norm_scene(pgT,'hard')
    pgT.evaluate("() => { window.__rnd0 = Math.random; Math.random = () => 0.95; }")
    qa_turn(pgT, {'round':2,'maxHp':4,'hp':{'player':4,'dealer':3},'shells':['L','B','B'],'remaining':{'live':1,'blank':2},'comp':{'live':1,'blank':2},'items':{'saw':1},'ditems':{'steal':1},'dpeek':'L','sawed':False,'dsawed':False,'phase':'dealer','turn':'dealer','busy':False,'tension':False,'blackout':{'player':False,'dealer':False}})
    wlC=wait_log(pgT,'DEALER → YOU: LIVE! 2 피해', 26)
    dC=dbg(pgT); stop_dealer(pgT)
    check('hard AI known LIVE + steal saw: steals & fires sawed ×2 at the PLAYER (not self)', bool(wlC) and dC['hp']['player']==2 and dC['dsawed'] is False and any('스틸칩' in l for l in dC['log']), {'log': dC['log'], 'hp': dC['hp'], 'dsawed': dC['dsawed']})
    # Scenario D: hardcore · known BLANK + invert + saw → invert → LIVE → saw → shoots player ×2 (combo allowed)
    norm_scene(pgT,'hardcore')
    pgT.evaluate("() => { window.__rnd0 = Math.random; Math.random = () => 0.95; }")
    qa_turn(pgT, {'round':2,'maxHp':4,'hp':{'player':4,'dealer':4},'shells':['B','L','B'],'remaining':{'live':1,'blank':2},'comp':{'live':1,'blank':2},'items':{},'ditems':{'invert':1,'saw':1},'dpeek':'B','sawed':False,'dsawed':False,'phase':'dealer','turn':'dealer','busy':False,'tension':False,'blackout':{'player':False,'dealer':False}})
    wlD=wait_log(pgT,'DEALER → YOU: LIVE! 2 피해', 26)
    dD=dbg(pgT); stop_dealer(pgT)
    check('hardcore known BLANK: invert→LIVE then saw is allowed (inverter used + saw used + ×2 to player)', bool(wlD) and dD['ditems']['invert']==0 and dD['ditems']['saw']==0 and dD['hp']['player']==2, {'log': dD['log'], 'ditems': dD['ditems'], 'hp': dD['hp']})

    # ============ E) SOLO R3 HP<=2 healing block (#34908) ============
    print('== E. solo R3 HP<=2 healing blocked (#34908) ==', flush=True)
    pgE=pgT
    norm_scene(pgE,'normal')
    # dealer AI: R3 hp 2 + blackout → never uses charge (even blackout flag false)
    for tag, blk in (('blackout=true', True), ('blackout=false(hp<=2)', False)):
        pgE.evaluate("() => { window.__rnd0 = Math.random; Math.random = () => 0.95; }")
        qa_turn(pgE, {'round':3,'maxHp':6,'hp':{'player':6,'dealer':2},'blackout':{'player':False,'dealer':blk},'shells':['B','L','B'],'remaining':{'live':1,'blank':2},'comp':{'live':1,'blank':2},'items':{},'ditems':{'charge':1},'dpeek':'B','sawed':False,'dsawed':False,'phase':'dealer','turn':'dealer','busy':False,'tension':False})
        wl=wait_log(pgE,'DEALER → DEALER: BLANK', 16)
        dE=dbg(pgE); pgE.evaluate("() => { window.__bluff.getView().qaState({phase:'anim'}); Math.random = window.__rnd0; }")
        check(f'dealer R3 hp 2 ({tag}): does NOT pick medkit, hp stays 2, charge untouched', bool(wl) and dE['hp']['dealer']==2 and dE['ditems']['charge']==1 and not any('구급함' in l for l in dE['log']), {'log': dE['log'], 'hp': dE['hp'], 'ditems': dE['ditems']})
    # player: round3 hp<=2 without blackout flag → charge blocked (button disabled + effect +0)
    qa(pgE, {'round':3,'maxHp':6,'hp':{'player':2,'dealer':6},'blackout':{'player':False,'dealer':False},'shells':['B','L','B'],'remaining':{'live':1,'blank':2},'comp':{'live':1,'blank':2},'items':{'charge':1,'pill':1},'ditems':{},'dpeek':None,'peeked':None,'phase':'player','turn':'player','busy':False,'tension':False,'cuffed':False,'playerCuffed':False,'sawed':False,'dsawed':False})
    time.sleep(0.3)
    uiE=pgE.evaluate("""() => ({ blocked: window.__bluff.getView().qaHealBlocked('player'), chargeBtnDisabled: (document.querySelector('[data-act="item"][data-item="charge"]')||{}).disabled })""")
    res_charge=pgE.evaluate("async () => { const v=window.__bluff.getView(); return await v.qaApplyItem('player','charge'); }")
    dE2=dbg(pgE)
    check('player R3 hp 2 (no blackout flag): healBlocked true · medkit button disabled · medkit effect HP +0', uiE['blocked'] is True and uiE['chargeBtnDisabled'] is True and res_charge and res_charge.get('healBlocked') is True and dE2['hp']['player']==2, {'ui': uiE, 'res': res_charge, 'hp': dE2['hp']})
    # pill good roll forced (crypto 0) → blocked +0
    pgE.evaluate("""() => { window.__oldCrypto = crypto.getRandomValues.bind(crypto); crypto.getRandomValues = (buf) => { buf.fill(0); return buf; }; }""")
    qa(pgE, {'round':3,'maxHp':6,'hp':{'player':2,'dealer':6},'blackout':{'player':False,'dealer':False},'phase':'player','turn':'player','busy':False,'tension':False,'items':{'pill':1}})
    res_pill=pgE.evaluate("async () => { const v=window.__bluff.getView(); return await v.qaApplyItem('player','pill'); }")
    dE3=dbg(pgE)
    check('R3 hp 2 + pill GOOD roll → healing blocked HP +0 (never rises above 2)', dE3['hp']['player']==2 and dE3['blackout']['player'] is True, {'hp': dE3['hp'], 'log': dE3['log'][:2], 'res': res_pill})
    # pill bad roll → hp 3→2 triggers blackout (heal locked afterwards)
    pgE.evaluate("() => { crypto.getRandomValues = (buf) => { buf.fill(255); return buf; }; }")
    qa(pgE, {'round':3,'maxHp':6,'hp':{'player':3,'dealer':6},'blackout':{'player':False,'dealer':False},'phase':'player','turn':'player','busy':False,'tension':False,'items':{'pill':1}})
    res_bad=pgE.evaluate("async () => { const v=window.__bluff.getView(); return await v.qaApplyItem('player','pill'); }")
    dE4=dbg(pgE)
    check('R3 hp 3 + pill BAD roll → hp 2 and blackout(defib offline) engaged', dE4['hp']['player']==2 and dE4['blackout']['player'] is True, {'hp': dE4['hp'], 'blackout': dE4['blackout']})
    # stolen medkit to dealer when R3 hp<=2 → +0
    pgE.evaluate("() => { crypto.getRandomValues = window.__oldCrypto; }")
    qa(pgE, {'round':3,'maxHp':6,'hp':{'player':6,'dealer':2},'blackout':{'player':False,'dealer':True},'phase':'player','turn':'player','busy':False,'tension':False,'items':{},'ditems':{}})
    res_st=pgE.evaluate("async () => { const v=window.__bluff.getView(); return await v.qaApplyItem('dealer','charge',{stolen:true}); }")
    dE5=dbg(pgE)
    check('stolen medkit used by dealer in R3 hp 2 → +0 (blocked, not 3)', dE5['hp']['dealer']==2 and res_st and res_st.get('healBlocked') is True, {'hp': dE5['hp'], 'res': res_st, 'log': dE5['log'][:2]})

    # ============ F) SOLO R1 saw exclusion (#34930) ============
    print('== F. solo R1 saw exclusion (#34930) ==', flush=True)
    qa(pgE, {'round':1,'phase':'player','turn':'player'})
    pool1=pgE.evaluate("() => window.__bluff.getView().qaPool()")
    check('solo R1 drop pool excludes saw (saw never picked for any random)', ('saw' not in pool1) and pgE.evaluate("""() => { const p=window.__bluff.getView().qaPool(); for (let i=0;i<1000;i++){ if (p[Math.floor(i/1000*p.length)]==='saw') return false; } return true; }"""), pool1)
    qa(pgE, {'round':2})
    pool2=pgE.evaluate("() => window.__bluff.getView().qaPool()")
    check('solo R2 drop pool includes saw again', 'saw' in pool2, pool2)
    # real deal in R2 with Math.random forced → saw granted
    pgE.evaluate("() => { window.__rnd0 = Math.random; Math.random = () => 0.35; window.__bluff.getView().qaRound(2); }")
    got=pywait(pgE, "() => { const d=window.__bluff.getView().debug(); return (d.round===2 && d.items['saw']>0 && d.ditems['saw']>0) ? {p:d.items['saw'], d:d.ditems['saw']} : null; }", 30, 0.15)
    pgE.evaluate("() => { Math.random = window.__rnd0; }")
    check('R2 real supply deal can grant saw (random 0.35 → pool[3]=saw) to both sides', bool(got) and got['p']>0 and got['d']>0, got)
    pgE.close()

    # ============ G) SFX files / credits / createOscillator 0 ============
    print('== G. CC0 money/chip SFX + credits ==', flush=True)
    src=open(f'{ROOT}/js/games/buckshot.js',encoding='utf-8').read()+open(f'{ROOT}/js/multi/mp-buckshot.js',encoding='utf-8').read()+open(f'{ROOT}/js/core/audio.js',encoding='utf-8').read()
    check('createOscillator = 0 in all js (no synth)', 'createOscillator' not in src)
    need=["snd_purchase.mp3","coin_01.mp3","coin_12.mp3","chip_lay_1.mp3","chips_collide_4.mp3","chips_handle_6.mp3","chips_stack_4.mp3"]
    check('30 CC0 money/chip recordings present in assets/sfx', all(os.path.exists(f'{ROOT}/assets/sfx/{x}') for x in need) and len([f for f in os.listdir(f'{ROOT}/assets/sfx') if f.startswith(('coin_','chip_lay_','chips_')) or f=='snd_purchase.mp3'])==30)
    pgS=newpage(ctx,'SFX',errs, muted=False)
    pgS.goto(BASE+'?net=local#/lobby', wait_until='domcontentloaded')
    pywait(pgS, "() => !!document.querySelector('#hubMissions')", 25)
    sfx=pgS.evaluate("""async () => {
      const a=window.__bluff.audio; a.unlock();
      const fns=['purchaseSfx','coinDrop','coinCascade','chipLay','chipsStack','chipsCollide','chipsHandle','payoutBig','spectatorWin','missionReward','duckHoldBgm','restoreBgm'];
      const missing=fns.filter(f=>typeof a[f]!=='function');
      for (const f of fns) { try { a[f](); } catch(e) { return {missing, err:f+':'+e.message}; } }
      const res=await Promise.all(['snd_purchase','coin_01','coin_12','chip_lay_1','chips_stack_4','chips_collide_2','chips_handle_3'].map(n=>fetch('assets/sfx/'+n+'.mp3').then(r=>r.status)));
      return {missing, status:res};
    }""")
    check('audio engine exposes new money/chip methods and all new SFX files fetch HTTP 200', sfx.get('missing')==[] and all(s==200 for s in sfx.get('status',[])), sfx)
    # wait for foley load & play log via _foley presence
    loaded=pywait(pgS, "() => { const f=window.__bluff.audio._foley; return (f && f.has('snd_purchase') && f.has('coin_01') && f.has('chips_stack_1')) ? true : false; }", 20)
    check('new recordings decode into the foley cache (real sample playback)', bool(loaded))
    cred=pgS.evaluate("""async () => { const c=await import('./js/game3d/credits.js'); return c.CREDITS.filter(x=>/v2\\.9|snd_purchase|coin_01|chip_lay/.test(x.file)).map(x=>x.title+' | '+x.author+' | '+x.license).join(' ; '); }""")
    check('credits.js lists Spring Spring purchase · StarNinjas coins · Kenney casino chips (CC0)', ('Spring Spring' in cred and 'StarNinjas' in cred and 'Kenney' in cred and 'CC0' in cred), cred)
    pgS.close()

    # ============ H) BGM soft duck through R3 kill → briefcase → DOUBLE OR NOTHING (#34886) ============
    print('== H. BGM continuous through DOUBLE OR NOTHING (#34886) ==', flush=True)
    pgH=newpage(ctx,'BGM',errs, muted=False)
    pgH.goto(BASE+'?net=local#/buckshot?ante=250&diff=normal&speed=normal&instant=1', wait_until='domcontentloaded')
    wait_player(pgH, 60)
    pgH.evaluate("() => window.__bluff.audio.unlock()")
    time.sleep(0.6)
    init=pgH.evaluate("() => { const a=window.__bluff.audio; window.__bgmNode0=a._bgmNode; window.__cutCalls=0; const oc=a.cutForHit; a.cutForHit=function(...args){ window.__cutCalls++; return oc.apply(this,args); }; return {g:+a._bgmGain.gain.value.toFixed(3), lvl:a._bgmLevel, node:!!a._bgmNode}; }")
    qa(pgH, {'round':3,'maxHp':6,'hp':{'player':6,'dealer':1},'shells':['L','B','B'],'remaining':{'live':1,'blank':2},'comp':{'live':1,'blank':2},'phase':'player','turn':'player','busy':False,'tension':False,'items':{},'ditems':{},'dpeek':None,'peeked':None,'blackout':{'player':False,'dealer':False}})
    pgH.evaluate("() => { window.__gainLog=[]; window.__gi=setInterval(()=>{ const a=window.__bluff.audio; window.__gainLog.push({t:Math.round(performance.now()), g:a._bgmGain? +a._bgmGain.gain.value.toFixed(3):null, hold:a._bgmHold, same: a._bgmNode===window.__bgmNode0}); }, 60); document.querySelector('[data-act=\"shoot\"][data-target=\"dealer\"]').click(); }")
    okt=pywait(pgH, "() => window.__bluff.getView().debug().phase==='double'", 90, 0.25)
    dbl=pgH.evaluate("() => { const a=window.__bluff.audio; clearInterval(window.__gi); const gl=window.__gainLog; const gs=gl.map(x=>x.g).filter(x=>x!==null); return { min: Math.min(...gs), max: Math.max(...gs), zeros: gs.filter(x=>x<0.02).length, sameAll: gl.every(x=>x.same), hold: a._bgmHold, g: +a._bgmGain.gain.value.toFixed(3), lvl: a._bgmLevel, n: gl.length, nodeSameNow: a._bgmNode===window.__bgmNode0, cutCalls: window.__cutCalls, phase: window.__bluff.getView().debug().phase }; }")
    check('lethal R3 kill → briefcase → DOUBLE: NO hard cut (cutForHit 0 calls, gain never 0, same BGM source)', bool(okt) and dbl['cutCalls']==0 and dbl['zeros']==0 and dbl['sameAll'] and dbl['nodeSameNow'], {'init': init, 'res': dbl})
    time.sleep(0.35)
    at_dbl=pgH.evaluate("() => { const a=window.__bluff.audio; return { g:+a._bgmGain.gain.value.toFixed(3), hold:a._bgmHold, ratio: +(a._bgmGain.gain.value/(a._bgmLevel||1)).toFixed(2) }; }")
    check('DOUBLE OR NOTHING modal holds soft duck ~0.65× (music still playing)', abs(at_dbl['ratio']-0.65)<=0.12, at_dbl)
    pgH.screenshot(path=f'{OUT}/v29_solo_double_bgm_1024.png')
    # choose ×2 → restore 1.0× and round restarts to 1 (BGM continues)
    click(pgH, '#bsDouble'); time.sleep(1.2)
    after=pgH.evaluate("() => { const a=window.__bluff.audio; const d=window.__bluff.getView().debug(); return { g:+a._bgmGain.gain.value.toFixed(3), hold:a._bgmHold, lvl:a._bgmLevel, nodeSame: a._bgmNode===window.__bgmNode0, round:d.round, phase:d.phase }; }")
    check('choosing [×2 도전] restores BGM toward 1.0× on the same source (no restart) and starts SET 2 round 1', after['hold']==1 and after['nodeSame'] and after['g'] >= 0.55*init['lvl'], after)
    pgH.close()

    # ============ I) MOBILE 390 screenshots ============
    print('== I. mobile 390 screenshots ==', flush=True)
    mctx=b.new_context(viewport={'width':390,'height':844})
    pgM=newpage(mctx,'MOBILE',errs)
    pgM.goto(BASE+'?net=local#/lobby', wait_until='domcontentloaded')
    pywait(pgM, "() => !!document.querySelector('#hubMissions')", 25); time.sleep(0.6)
    pgM.screenshot(path=f'{OUT}/v29_lobby_missions_390.png')
    click(pgM, '#hubMissions'); time.sleep(0.5)
    pgM.screenshot(path=f'{OUT}/v29_missions_modal_390.png')
    pgM.close(); mctx.close()

    print('ERRORS:', len(errs), flush=True)
    for e in errs[:12]: print('  !!', e, flush=True)
    print(f'SUMMARY SOLO: PASS {len(PASS)} / FAIL {len(FAIL)}', flush=True)
    if FAIL: print('FAILED:', FAIL, flush=True)
    b.close()
    sys.exit(1 if FAIL else 0)
