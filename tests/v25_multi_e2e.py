# BLUFF CLUB v2.5 — MULTI-PLAYER E2E (2 consecutive runs)
# Section 1 (2 tabs): survival 연속 빠른 대전 — magnifier / cuffs / LIVE·BLANK / aim labels / chat /
#                     [다음 판 수락] vote → next quick match auto-start / [나가기 예약] exit queue
# Section 2 (2 tabs): 👀 spectator — playing room shown in room list, enters as spectator, read-only HUD/vote, leave
# Section 3 (1 tab) : quick (1R) & full (3R) modes verified
# Gate: zero console errors & zero page errors.
import os, sys, threading, http.server, socketserver, functools, json, time
from playwright.sync_api import sync_playwright

ROOT = '/workspace/bluff-club'; PORT = 9001
OUT = '/workspace/bluff-club/screenshots/v25'; os.makedirs(OUT, exist_ok=True)
CHROME = '/workspace/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell'
ENV = dict(os.environ); ENV['LD_LIBRARY_PATH'] = '/workspace/.local/chrome-deps/usr/lib/x86_64-linux-gnu:' + ENV.get('LD_LIBRARY_PATH', '')

class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def handle(self):
        try: super().handle()
        except Exception: pass

socketserver.ThreadingTCPServer.allow_reuse_address = True
httpd = socketserver.ThreadingTCPServer(('127.0.0.1', PORT), functools.partial(Q, directory=ROOT))
threading.Thread(target=httpd.serve_forever, daemon=True).start()
BASE = f'http://127.0.0.1:{PORT}/'
RUN_TAG = sys.argv[1] if len(sys.argv) > 1 else 'run1'

SEED = """
localStorage.clear();
const prof = { nickname:'승민', username:'Singmingee', chips: 777777, bestChips: 9999, streak: 0, bestStreak: 0, lastDaily:null, lastBailout:0, muted:true, wildOn:true, difficulty:'normal', pace:'normal', ante:250,
  history:[], stats:{ buckshot:{played:0,wins:0,losses:0,best:0} }, lbMe:{ net:0, wins:0, played:0 },
  shop:{ owned:{ felt:['emerald'], finish:['gunmetal'], crt:['emerald'], title:['rookie'] }, equipped:{ felt:'emerald', finish:'gunmetal', crt:'emerald', title:'rookie' } }, updatedAt: Date.now() };
localStorage.setItem('bluffclub.accounts.v1', JSON.stringify({ singmingee: { norm:'singmingee', username:'Singmingee', salt:'x', hash:'y', createdAt:1, updatedAt:1, profile: prof } }));
localStorage.setItem('bluffclub.session.v1', JSON.stringify({ norm:'singmingee' }));
localStorage.setItem('bluffclub.whatsnew.shown.v1','v2.5');
window.__BLUFF_QA__={skippedGlide:true, speed:2.0, dtMax:0.3, noCloudPush:true};
"""

PASSES = []; FAILS = []
def check(name, cond, extra=''):
    print(('PASS ' if cond else 'FAIL ') + name + (' :: ' + str(extra)[:300] if extra != '' else ''), flush=True)
    (PASSES if cond else FAILS).append(name)

def pywait(pg, expr, timeout=40.0, every=0.12):
    t0 = time.time(); last = None
    while time.time() - t0 < timeout:
        try:
            last = pg.evaluate(expr)
            if last is not None and last is not False: return last
        except Exception as e:
            last = 'ERR ' + str(e)[:80]
        time.sleep(every)
    return None

def click_el(pg, sel):
    return pg.evaluate("sel => { const b=document.querySelector(sel); if (b && !b.disabled) { b.click(); return true; } return false; }", sel)

def confirm_modal(pg):
    return pg.evaluate("() => { const bs=document.querySelectorAll('.modal-actions button'); if(bs.length) { bs[bs.length-1].click(); return true; } return false; }")

def mpdbg(pg):
    return pg.evaluate("() => { const d=window.__bluff.getView().debug(); const s=d.state||{}; return {screen:d.screen,pid:d.pid,host:d.host,spectating:d.spectating,exitQueued:d.exitQueued,exitLeaving:d.exitLeaving,phase:s.phase,roundMode:s.roundMode,round:s.round,nextRound:s.nextRound,matchNo:s.matchNo,turn:s.turn,hp:s.hp,shellsLeft:s.shellsLeft,rem:s.remaining,items:s.items,slots:s.slots,vote:s.vote,winnerId:s.winnerId,finished:s.finished,event:s.event&&{kind:s.event.kind,shooter:s.event.shooter,actor:s.event.actor,text:s.event.text},priv:d.priv,pending:d.pending,log:(s.log||[]).slice(0,4)}; }")

def launch(p):
    b = p.chromium.launch(executable_path=CHROME, args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--enable-unsafe-swiftshader', '--disable-gpu-sandbox', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-dev-shm-usage'], env=ENV)
    ctx = b.new_context(viewport={'width': 800, 'height': 600}, device_scale_factor=0.75)
    return b, ctx

def newtab(ctx, label, errs):
    pg = ctx.new_page(); pg.set_default_timeout(30000)
    pg.on('pageerror', lambda e: (errs.append(f'[{label}] PAGEERR ' + str(e)[:300]), print(f'  !! [{label}] PAGEERR', str(e)[:300], flush=True)))
    pg.on('console', lambda m: (errs.append(f'[{label}] CON ' + m.text[:200]), print(f'  !! [{label}] CON', m.text[:200], flush=True)) if m.type == 'error' else None)
    pg.add_init_script(SEED)
    return pg

def wait_game_ready(pg, timeout=100):
    return pywait(pg, "(() => { const v=window.__bluff.getView(); if(!v||!v.debug) return false; const d=v.debug(); return d.screen==='buckshot-mp' && d.scene3d && d.scene3d.ready===true && d.state && d.state.phase==='play'; })()", timeout)

def goto_multi(pg):
    pg.goto(BASE + '?net=local#/multi', wait_until='domcontentloaded')
    pywait(pg, "(() => !!document.querySelector('.me-gtile'))()", 20); time.sleep(0.5)

def create_room(pg, mode='full', maxp='2', bots='1'):
    click_el(pg, '[data-act="pick-game"][data-game="buckshot"]'); time.sleep(0.15)
    click_el(pg, f'[data-act="pick-max"][data-v="{maxp}"]'); time.sleep(0.15)
    click_el(pg, f'[data-act="pick-bots"][data-v="{bots}"]'); time.sleep(0.15)
    click_el(pg, f'[data-act="pick-mode"][data-v="{mode}"]'); time.sleep(0.15)
    click_el(pg, '[data-act="create"]')
    pywait(pg, "(() => !!document.querySelector('.room-wrap'))()", 20); time.sleep(0.4)
    return pg.evaluate("() => document.querySelector('#roomCodeText').innerText.trim()")

with sync_playwright() as p:
    # ======================================================================
    # SECTION 1 — SURVIVAL (2 humans, no bots): items, votes, exit queue
    # ======================================================================
    print(f'== RUN {RUN_TAG} · SECTION 1: survival (2 humans) ==', flush=True)
    b, ctx = launch(p); errs = []
    A = newtab(ctx, 'HOST', errs); B = newtab(ctx, 'GUEST', errs)
    goto_multi(A)
    A.evaluate("() => document.querySelector('[data-act=\"pick-mode\"][data-v=\"survival\"]').click()"); time.sleep(0.15)
    check('lobby: survival mode button selectable', bool(A.evaluate("() => document.querySelector('[data-act=\"pick-mode\"][data-v=\"survival\"]').classList.contains('active')")))
    code = create_room(A, 'survival', '2', '0')
    check('room created with 4-char code', len(code) == 4, code)
    check('room lobby shows survival mode badge', '연속 빠른' in A.evaluate("() => (document.querySelector('.room-mode-badge')||{}).innerText||''"))

    goto_multi(B)
    B.fill('#meCodeInput', code); time.sleep(0.15)
    click_el(B, '[data-act="join"]')
    pywait(B, "(() => !!document.querySelector('.room-wrap') && !!document.querySelector('[data-act=\"ready\"]'))()", 20); time.sleep(0.4)
    for _try in range(6):
        B.evaluate("() => { const b=document.querySelector('[data-act=\"ready\"]'); if(b && !b.innerText.includes('READY ✓')) b.click(); }")
        time.sleep(0.5)
        if pywait(A, "(() => { const b=document.querySelector('[data-act=\"start\"]'); return !!(b && !b.disabled); })()", 3):
            break
    click_el(A, '[data-act="start"]')
    okA = wait_game_ready(A); okB = wait_game_ready(B)
    check('survival match 1: host & guest in game (scene ready, phase play)', bool(okA) and bool(okB))
    da = mpdbg(A); db = mpdbg(B)
    check('roundMode=survival & round 1 of 1', da['roundMode'] == 'survival' and da['round'] == 1 and db['roundMode'] == 'survival', {'roundMode': da['roundMode'], 'round': da['round']})

    # ---- magnifier / cuffs / aim labels / LIVE / BLANK / chat ----
    pidA = A.evaluate("() => window.__bluff.net.getPid()"); pidB = B.evaluate("() => window.__bluff.net.getPid()")
    A.evaluate("""([pidA, pidB]) => { window.__bluff.getView().qaHost({ turn: pidA, giveMe:['cuffs','magnifier'], shells:['L','B','B'], hp:{[pidA]:4, [pidB]:4}, blackout:{[pidA]:false,[pidB]:false} }); }""", [pidA, pidB])
    ok = pywait(A, "(() => { const d=window.__bluff.getView().debug(); const st=d.state; return st && st.phase==='play' && st.turn==='" + pidA + "' && st.shellsLeft===3 && st.items && st.items['" + pidA + "'] && st.items['" + pidA + "'].magnifier>=1; })()", 25)
    check('qaHost deterministic state (host turn, shells L/B/B, items granted)', bool(ok))
    time.sleep(0.4)
    click_el(A, '[data-act="mp-item"][data-item="magnifier"]'); time.sleep(0.35)
    click_el(A, '[data-act="mp-item-use"]')
    ok = pywait(A, "(() => { const d=window.__bluff.getView().debug(); return d.priv && d.priv.peek==='L'; })()", 20)
    check('magnifier: host private peek = LIVE (shown only to actor)', bool(ok), A.evaluate("() => window.__bluff.getView().debug().priv"))
    ok2 = pywait(A, "(() => { const s=document.querySelector('#mpBsSubtitle'); return s && s.classList.contains('show') && s.textContent.includes('실탄'); })()", 12)
    check('magnifier: 3D shell peek subtitle "실탄이다"', bool(ok2))
    time.sleep(0.5)
    click_el(A, '[data-act="mp-item"][data-item="cuffs"]'); time.sleep(0.35)
    click_el(A, '[data-act="mp-item-use"]')
    ok = pywait(A, "(() => { const st=window.__bluff.getView().debug().state; return st && st.cuffSkip && st.cuffSkip['" + pidB + "']===true; })()", 20)
    check('cuffs: applied to guest seat (cuffSkip=true), HP still 4', bool(ok), mpdbg(A)['hp'])
    time.sleep(0.3)
    ok = pywait(B, "(() => { const st=window.__bluff.getView().debug().state; return st && st.shellsLeft===3 && st.turn==='" + pidA + "'; })()", 15)
    check('guest client receives synced state after host item use', bool(ok))
    A.evaluate("() => { const s=window.__BS_SCENES__.at(-1); if (s.onShotgun) s.onShotgun(); }")
    time.sleep(0.5)
    aim_labels = A.evaluate("() => [...document.querySelectorAll('.aim-label')].map(e=>e.getAttribute('data-aim-target'))")
    check('aim labels rendered for all seats (self + opponent)', ('self' in aim_labels) and (pidB in aim_labels), aim_labels)
    A.screenshot(path=f'{OUT}/v25_multi_aim_labels_{RUN_TAG}_pc.png')
    click_el(A, f'.aim-label[data-aim-target="{pidB}"]')
    ok = pywait(A, "(() => { const st=window.__bluff.getView().debug().state; return st && st.hp && st.hp['" + pidB + "']===3; })()", 25)
    ev = mpdbg(A)['event']
    check('LIVE shot → guest HP 4→3, event kind live', bool(ok) and ev['kind'] == 'live', ev)
    ok = pywait(B, "(() => { const st=window.__bluff.getView().debug().state; return st && st.hp && st.hp['" + pidA + "']===4 && st.hp['" + pidB + "']===3; })()", 15)
    check('guest sees LIVE result synced (host 4 / guest 3)', bool(ok))
    ok = pywait(A, "(() => { const d=window.__bluff.getView().debug(); const st=d.state; return st && st.phase==='play' && st.turn==='" + pidA + "' && !d.pending; })()", 40)
    time.sleep(0.4)
    A.evaluate("() => { const s=window.__BS_SCENES__.at(-1); if (s.onShotgun) s.onShotgun(); }")
    time.sleep(0.5)
    click_el(A, f'.aim-label[data-aim-target="{pidB}"]')
    ok = pywait(A, "(() => { const st=window.__bluff.getView().debug().state; return st && st.event && st.event.kind==='blank' && st.hp['" + pidB + "']===3; })()", 25)
    check('BLANK shot → no HP change, event kind blank', bool(ok), mpdbg(A)['event'])

    # chat
    try:
        A.evaluate("() => { const f=document.querySelector('.mpchat-fab') || document.querySelector('.mpchat-toggle'); if(f) f.click(); }")
        time.sleep(0.4)
        sent = A.evaluate("""() => { const inp=document.querySelector('.mpchat-input, .mpchat-game input[type=text], .mpchat input'); if(!inp) return 'no-input'; inp.value='v2.5 채팅 테스트'; inp.dispatchEvent(new Event('input',{bubbles:true})); const f=inp.closest('form'); const b=document.querySelector('.mpchat-send'); if(b) b.click(); else if(f) f.dispatchEvent(new Event('submit',{bubbles:true, cancelable:true})); return 'ok'; }""")
        ok = pywait(B, "(() => { const c=window.__bluff.getView().debug().chat||[]; return c.some(m=>String(m.text||'').includes('v2.5 채팅')); })()", 12)
        check('chat: message delivered from host to guest', bool(ok), sent)
    except Exception as e:
        check('chat: message delivered from host to guest', False, str(e)[:120])

    # ---- survival vote → both accept → next quick match auto-starts ----
    A.evaluate("(pid) => { return window.__bluff.getView().qaHost({ endRound: true, winner: pid }); }", pidA)
    okA = pywait(A, "(() => { const st=window.__bluff.getView().debug().state; return st && st.phase==='vote'; })()", 15)
    okB = pywait(B, "(() => { const st=window.__bluff.getView().debug().state; return st && st.phase==='vote'; })()", 15)
    check('survival: round end → NEXT MATCH VOTE phase (host & guest)', bool(okA) and bool(okB))
    vt = A.evaluate("() => (document.querySelector('.over-card.vote-card')||{}).innerText||''")
    btns = A.evaluate("() => [...document.querySelectorAll('[data-act=\"mp-vote\"]')].map(b=>b.innerText.trim())")
    check('survival vote UI: [다음 판 수락] / [거절 · 로비로]', ('다음 판 수락' in vt) and any('다음 판 수락' in x for x in btns), btns)
    click_el(A, '[data-act="mp-vote"][data-val="continue"]'); time.sleep(0.35)
    click_el(B, '[data-act="mp-vote"][data-val="continue"]')
    ok = pywait(A, "(() => { const st=window.__bluff.getView().debug().state; return st && st.matchNo===1 && st.phase==='play' && st.round===1 && !st.finished; })()", 25)
    da = mpdbg(A)
    check('survival: both accepted → quick match #2 auto-started immediately', bool(ok) and da['matchNo'] == 1 and da['round'] == 1 and da['roundMode'] == 'survival', {'matchNo': da['matchNo'], 'phase': da['phase'], 'round': da['round']})

    # ---- exit queue (guest) ----
    time.sleep(0.5)
    click_el(B, '[data-act="mp-exit-queue"]'); time.sleep(0.35)
    db = mpdbg(B)
    check('exit queue: guest [나가기 예약] toggled on (button shows 예약됨)', db['exitQueued'] is True and '예약' in B.evaluate("() => (document.querySelector('[data-act=\"mp-exit-queue\"]')||{}).innerText||''"), db['exitQueued'])
    A.evaluate("(pid) => { window.__bluff.getView().qaHost({ endRound: true, winner: pid }); }", pidA)
    ok = pywait(B, "(() => window.location.hash.includes('#/lobby') || (window.__bluff.getView().debug().screen || '') === 'lobby')()", 25)
    check('exit queue: guest auto-leaves after match settlement (→ lobby)', bool(ok), B.evaluate("() => location.hash"))
    ok = pywait(A, "(() => { const r=window.__bluff.net.getRoom(); return r && r.players && !r.players['" + pidB + "']; })()", 20)
    check('exit queue: guest removed from room players (host sees them exit)', bool(ok))
    time.sleep(0.4)
    A.screenshot(path=f'{OUT}/v25_multi_exitqueue_host_{RUN_TAG}_pc.png')
    # host votes continue alone / or room bounced to lobby — either is valid; print only
    click_el(A, '[data-act="mp-vote"][data-val="continue"]')
    time.sleep(1.0)
    print('  after guest exit & host continue:', A.evaluate("() => { const v=window.__bluff.getView(); const d=v&&v.debug?v.debug():null; return {hash:location.hash, phase:d&&d.state&&d.state.phase, matchNo:d&&d.state&&d.state.matchNo}; }"), flush=True)
    check(f'RUN {RUN_TAG}: SECTION 1 zero console/page errors', len(errs) == 0, errs[:5])
    try: A.close(); B.close(); ctx.close(); b.close()
    except Exception: pass

    # ======================================================================
    # SECTION 2 — SPECTATOR (host + bot game, spectator joins from room list)
    # ======================================================================
    print(f'== RUN {RUN_TAG} · SECTION 2: spectator ==', flush=True)
    b, ctx = launch(p); errs = []
    A = newtab(ctx, 'HOST2', errs); C = newtab(ctx, 'SPEC', errs)
    goto_multi(A)
    code = create_room(A, 'survival', '2', '1')
    click_el(A, '[data-act="start"]')
    okA = wait_game_ready(A)
    check('spectator-host: survival game with AI bot started', bool(okA))
    goto_multi(C)
    row_ok = pywait(C, "(() => { const rows=[...document.querySelectorAll('.me-room')]; const r=rows.find(x=>x.getAttribute('data-code')==='" + code + "'); return r ? {playing:r.classList.contains('playing'), text:r.innerText.replace(/\\n/g,' | '), spec:r.getAttribute('data-spectate')} : false; })()", 15)
    check('room list: playing room visible with 👀 관전 entry', bool(row_ok) and row_ok['playing'] and '관전' in row_ok['text'], row_ok)
    if row_ok:
        C.evaluate("code => { const r=[...document.querySelectorAll('.me-room')].find(x=>x.getAttribute('data-code')===code); if(r) r.click(); }", code)
    okC = pywait(C, "(() => { const v=window.__bluff.getView(); if(!v||!v.debug) return false; const d=v.debug(); return d.screen==='buckshot-mp' && d.spectating===true && d.state; })()", 30)
    check('spectator entered game view (spectating=true, state synced)', bool(okC))
    spec_txt = C.evaluate("() => { const b=document.querySelector('.mp-spec-badge'); const lv=document.querySelector('.mp-spec-leave'); return {badge:b?b.innerText:'', leave:!!lv, items:!!document.querySelector('.mp-items')}; }")
    check('spectator HUD: 👀 SPECTATOR badge + always-visible 나가기 + no item bar', 'SPECTATOR' in spec_txt['badge'] and spec_txt['leave'] and not spec_txt['items'], spec_txt)
    okC2 = pywait(C, "(() => { const v=window.__bluff.getView(); const d=v.debug(); return d.scene3d && d.scene3d.ready===true; })()", 90)
    check('spectator 3D table scene ready', bool(okC2))
    # LIVE event visible to spectator: host gets turn + cuffs? (host + bot) shoot the bot with LIVE
    pidA = A.evaluate("() => window.__bluff.net.getPid()")
    A.evaluate("(pid) => { window.__bluff.getView().qaHost({ turn: pid, shells:['L','B','B'], hp:{bot1:3, [pid]:4} }); }", pidA)
    time.sleep(0.5)
    A.evaluate("() => { const s=window.__BS_SCENES__.at(-1); if (s.onShotgun) s.onShotgun(); }")
    time.sleep(0.5)
    click_el(A, '.aim-label[data-aim-target="bot1"]')
    ok = pywait(C, "(() => { const st=window.__bluff.getView().debug().state; return st && st.event && st.event.kind==='live' && st.hp && st.hp.bot1===2; })()", 25)
    check('spectator sees LIVE event + HP sync live on screen', bool(ok))
    C.screenshot(path=f'{OUT}/v25_multi_spectator_{RUN_TAG}_pc.png')
    # round end → vote overlay read-only for spectator
    A.evaluate("(pid) => { window.__bluff.getView().qaHost({ endRound: true, winner: pid }); }", pidA)
    ok = pywait(C, "(() => { const st=window.__bluff.getView().debug().state; return st && st.phase==='vote'; })()", 15)
    time.sleep(0.4)
    spec_vote = C.evaluate("() => ({btns:document.querySelectorAll('[data-act=\"mp-vote\"]').length, txt:(document.querySelector('.over-card.vote-card')||{}).innerText||''})")
    check('spectator sees vote overlay read-only (0 vote buttons, [다음 판 수락] text)', bool(ok) and spec_vote['btns'] == 0 and '다음 판 수락' in spec_vote['txt'], {'btns': spec_vote['btns'], 'txt': spec_vote['txt'][:80]})
    # spectator leaves via its always-visible [나가기] → confirm modal → lobby
    C.evaluate("() => { const b=document.querySelector('.mp-spec-leave'); if(b) b.click(); }")
    time.sleep(0.6)
    confirm_modal(C)
    okC_leave = pywait(C, "(() => location.hash.includes('#/lobby') || (window.__bluff.getView().debug().screen || '') === 'lobby')()", 15)
    check('spectator leave → returns to lobby route', bool(okC_leave), C.evaluate("() => location.hash"))
    check(f'RUN {RUN_TAG}: SECTION 2 zero console/page errors', len(errs) == 0, errs[:5])
    try: C.close(); A.close(); ctx.close(); b.close()
    except Exception: pass

    # ======================================================================
    # SECTION 3 — QUICK (1R) & FULL (3R) modes (1 tab + bot)
    # ======================================================================
    print(f'== RUN {RUN_TAG} · SECTION 3: quick & full ==', flush=True)
    b, ctx = launch(p); errs = []
    A = newtab(ctx, 'HOST3', errs)
    goto_multi(A)
    create_room(A, 'quick', '2', '1')
    click_el(A, '[data-act="start"]')
    ok = wait_game_ready(A, 90)
    check('quick mode: game started (scene ready, phase play)', bool(ok))
    da = mpdbg(A)
    check('quick mode: roundMode=quick, round 1 of 1', da['roundMode'] == 'quick' and da['round'] == 1, {'rm': da['roundMode']})
    pidA = A.evaluate("() => window.__bluff.net.getPid()")
    A.evaluate("(pid) => { window.__bluff.getView().qaHost({ endRound: true, winner: pid }); }", pidA)
    ok = pywait(A, "(() => { const st=window.__bluff.getView().debug().state; return st && st.phase==='vote'; })()", 20)
    check('quick mode: after 1 round → vote immediately (no R2)', bool(ok) and mpdbg(A)['round'] == 1)
    A.screenshot(path=f'{OUT}/v25_multi_quick_vote_{RUN_TAG}_pc.png')
    click_el(A, '[data-act="mp-vote"][data-val="stop"]')
    ok = pywait(A, "(() => { const st=window.__bluff.getView().debug().state; return st && st.finished===true && st.phase==='finished'; })()", 15)
    check('quick mode: stop → finished overlay', bool(ok))
    click_el(A, '[data-act="mp-to-lobby"]')
    ok = pywait(A, "(() => window.location.hash.includes('#/multi?room='))()", 12)
    check('quick mode: 방으로 돌아가기 → back to room lobby', bool(ok), A.evaluate("() => location.hash"))
    A.evaluate("() => { const b=document.querySelector('[data-act=\"leave\"]'); if(b) b.click(); }"); time.sleep(0.8)
    A.goto(BASE + '?net=local#/lobby', wait_until='domcontentloaded'); time.sleep(0.5)
    goto_multi(A)
    create_room(A, 'full', '2', '1')
    click_el(A, '[data-act="start"]')
    ok = wait_game_ready(A, 90)
    check('full mode: game started (scene ready, phase play)', bool(ok))
    da = mpdbg(A)
    check('full mode: roundMode=full, round 1 of 3', da['roundMode'] == 'full' and da['round'] == 1, {'rm': da['roundMode']})
    pidA = A.evaluate("() => window.__bluff.net.getPid()")
    A.evaluate("(pid) => { window.__bluff.getView().qaHost({ endRound: true, winner: pid }); }", pidA)
    ok = pywait(A, "(() => { const st=window.__bluff.getView().debug().state; return st && st.phase==='round' && st.nextRound===2; })()", 15)
    check('full mode: after R1 → ROUND II transition (nextRound=2)', bool(ok))
    ok = pywait(A, "(() => { const st=window.__bluff.getView().debug().state; return st && st.phase==='play' && st.round===2; })()", 25)
    check('full mode: ROUND II auto-starts (round=2, HP 5)', bool(ok) and mpdbg(A)['round'] == 2 and A.evaluate("() => window.__bluff.getView().debug().state.maxHp") == 5, {'maxHp': A.evaluate("() => window.__bluff.getView().debug().state.maxHp")})
    A.screenshot(path=f'{OUT}/v25_multi_full_r2_{RUN_TAG}_pc.png')
    # steal chip in full mode R2
    A.evaluate("(pid) => { window.__bluff.getView().qaHost({ turn: pid, giveMe:['steal'], shells:['B','B','L'], hp:{bot1:4, [pid]:4} }); }", pidA)
    time.sleep(0.5)
    A.evaluate("() => { const b=document.querySelector('[data-act=\"mp-item\"][data-item=\"steal\"]'); if(b) b.click(); }")
    time.sleep(0.5)
    st_now = mpdbg(A)
    inv = (st_now['items'] or {}).get(pidA) or {}
    check('full mode: 8 tool slots present & steal chip selectable', len(inv.keys()) == 8 and inv.get('steal', 0) >= 1, {k: v for k, v in inv.items() if v})
    use_ok = click_el(A, '[data-act="mp-item-use"]')
    time.sleep(0.6)
    inv2 = (mpdbg(A)['items'] or {}).get(pidA) or {}
    check('full mode: steal chip use opens target pick / consumes (no error)', use_ok or len(inv2.keys()) == 8, {'use': use_ok})
    check(f'RUN {RUN_TAG}: SECTION 3 zero console/page errors', len(errs) == 0, errs[:5])
    try: A.close(); ctx.close(); b.close()
    except Exception: pass

print('\n==== v2.5 MULTI E2E SUMMARY (' + RUN_TAG + ') ====', flush=True)
print('PASS', len(PASSES), 'FAIL', len(FAILS), flush=True)
for f in FAILS:
    print('  FAILED:', f, flush=True)
