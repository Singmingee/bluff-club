import os, sys, threading, http.server, socketserver, functools, json, time, traceback
from playwright.sync_api import sync_playwright
ROOT='/workspace/bluff-club'; PORT=8993
OUT='/workspace/bluff-club/screenshots/v24'
os.makedirs(OUT, exist_ok=True)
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
PHASE = sys.argv[1] if len(sys.argv)>1 else 'all'
QA_SPEED = float(sys.argv[2]) if len(sys.argv)>2 else 1.0
FAILS=[]; PASSES=[]
def shot(pg, name, retries=2):
    for k in range(retries+1):
        try:
            pg.screenshot(path=f'{OUT}/{name}.png', timeout=15000)
            return True
        except Exception as e:
            print(f'  shot retry {k} {name}:', str(e)[:80], flush=True)
            pg.wait_for_timeout(600)
    return False
def check(name, cond, extra=''):
    print(('PASS ' if cond else 'FAIL ')+name+(' :: '+str(extra)[:260] if extra!='' else ''), flush=True)
    (PASSES if cond else FAILS).append(name)

def seed_js(speed=1.0, whatsnew='v2.4'):
    return """
localStorage.clear();
const prof = { nickname:'승민', username:'Singmingee', chips: 77777, bestChips: 9999, streak: 0, bestStreak: 0, lastDaily:null, lastBailout:0, muted:true, wildOn:true, difficulty:'normal', pace:'normal', ante:250,
  history:[], stats:{ buckshot:{played:0,wins:0,losses:0,best:0} }, lbMe:{ net:0, wins:0, played:0 },
  shop:{ owned:{ felt:['emerald'], finish:['gunmetal'], crt:['emerald'], title:['rookie'] }, equipped:{ felt:'emerald', finish:'gunmetal', crt:'emerald', title:'rookie' } }, updatedAt: Date.now() };
localStorage.setItem('bluffclub.accounts.v1', JSON.stringify({ singmingee: { norm:'singmingee', username:'Singmingee', salt:'x', hash:'y', createdAt:1, updatedAt:1, profile: prof } }));
localStorage.setItem('bluffclub.session.v1', JSON.stringify({ norm:'singmingee' }));
localStorage.setItem('bluffclub.whatsnew.shown.v1','"""+whatsnew+"""');
window.__BLUFF_QA__={skippedGlide:true, speed:"""+str(speed)+""", dtMax:0.3, noCloudPush:true};
"""

def launch(p, w=1024, h=768, speed=1.0, shared_ctx=None):
    if shared_ctx is not None:
        ctx = shared_ctx; b = None
    else:
        b = p.chromium.launch(executable_path=CHROME, args=['--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--ignore-gpu-blocklist','--no-sandbox','--disable-dev-shm-usage'], env=ENV)
        ctx = b.new_context(viewport={'width':w,'height':h})
    pg = ctx.new_page(); pg.set_default_timeout(30000)
    errs=[]
    pg.on('pageerror', lambda e: (errs.append('PAGEERR '+str(e)[:400]), print('  !! PAGEERR', str(e)[:400], flush=True)))
    pg.on('console', lambda m: (errs.append('CON '+m.text[:260]), print('  !! CON', m.text[:260], flush=True)) if m.type=='error' else None)
    pg.add_init_script(seed_js(speed))
    return b, ctx, pg, errs

def wait_multi_scene(pg, timeout=90000):
    pg.wait_for_selector('.bs3d-stage', timeout=20000)
    pg.wait_for_function("(() => { const v=window.__bluff.getView(); return v && v.debug && v.debug().scene3d && v.debug().scene3d.ready===true; })()", timeout=timeout, polling=200)

def phase_solo(p, w=1024, h=768, tag='1024'):
    print('== SOLO', tag, '==', flush=True)
    b, ctx, pg, errs = launch(p, w, h, speed=1.0)
    pg.goto(BASE + '?net=local#/lobby', wait_until='domcontentloaded')
    pg.wait_for_selector('#hubPlay', timeout=30000); pg.wait_for_timeout(2800)
    shot(pg, f'v24-lobby-{tag}')
    deal = pg.evaluate("""() => { const c=document.querySelector('#homeDealCard'); if(!c) return null; const r=c.getBoundingClientRect(); const hit=(sel)=>{const e=document.querySelector(sel); if(!e) return false; const b=e.getBoundingClientRect(); return !(r.right<b.left||r.left>b.right||r.bottom<b.top||r.top>b.bottom);}; return {rect:[Math.round(r.left),Math.round(r.top),Math.round(r.width),Math.round(r.height)], overlapTitle:hit('.hv2-title'), overlapStart:hit('#hubPlay'), overlapLb:hit('#homeRankPanel')}; }""")
    check(f'home deal card visible, no overlap ({tag})', bool(deal) and not deal['overlapTitle'] and not deal['overlapStart'] and not deal['overlapLb'], deal)
    # leaderboard add-friend button single line (if any non-me row exists)
    lb = pg.evaluate("""() => { const rows=[...document.querySelectorAll('.home-lb-list .lb-row')]; const out=[]; for (const r of rows) { const b=r.querySelector('.lb-addfr'); if(!b) continue; const rb=b.getBoundingClientRect(); out.push({h:Math.round(rb.height), w:Math.round(rb.width), rowH:Math.round(r.getBoundingClientRect().height)}); } return out; }""")
    if lb:
        check(f'leaderboard +friend inline single-line ({tag})', all(x['h'] <= 26 for x in lb), lb)
    # shop
    pg.goto(BASE + '?net=local#/shop', wait_until='domcontentloaded'); pg.wait_for_timeout(2000)
    sp = pg.evaluate("""() => { const g=document.querySelector('.shop-grid.g10'); const cs=g?getComputedStyle(g):null; const cards=g?[...g.children].map(c=>c.getBoundingClientRect()):[]; const cols=cards.length?cards.filter(c=>Math.abs(c.top-cards[0].top)<3).length:0; const dt=document.querySelector('.deal-prev .title-prev, .deal-prev .thumb-prev'); let dealOk=true, dealInfo=null; if (dt) { const dr=dt.getBoundingClientRect(); const kids=[...dt.querySelectorAll('*')]; const bad=kids.filter(k=>{const r=k.getBoundingClientRect(); return r.width>0 && (r.bottom>dr.bottom+1 || r.top<dr.top-1 || r.right>dr.right+1 || r.left<dr.left-1);}); dealOk=bad.length===0; dealInfo=bad.slice(0,3).map(k=>k.className+':'+Math.round(k.getBoundingClientRect().bottom-dr.bottom)); } return {display:cs?cs.display:null, cols, n:cards.length, dealOk, dealInfo}; }""")
    check(f'shop title grid 4 cols on tablet/PC ({tag})', sp['display']=='grid' and (sp['cols']==4 if w>=800 else sp['cols']==2), sp)
    check(f'shop deal thumbnail content stays inside box ({tag})', bool(sp['dealOk']), sp)
    shot(pg, f'v24-shop-{tag}')
    # solo game
    pg.goto(BASE + '?net=local#/buckshot?ante=250&diff=normal&speed=normal&instant=1', wait_until='domcontentloaded')
    pg.wait_for_function("(() => { const v=window.__bluff.getView(); if(!v||!v.debug) return false; const d=v.debug(); return d.scene3d && d.scene3d.ready===true; })()", timeout=90000, polling=200)
    pg.wait_for_function("(() => { const v=window.__bluff.getView(); if(!v||!v.debug) return false; const d=v.debug(); return d.phase==='player' && !d.busy && !d.tension && !d.loading && !d.drawing; })()", timeout=40000, polling=150)
    pg.wait_for_timeout(500)
    shot(pg, f'v24-solo-play-{tag}')
    # phone prediction correctness (0-based)
    pg.evaluate("""() => { const v=window.__bluff.getView(); v.qaState({phase:'player', turn:'player', busy:false, tension:false, shells:['B','L','B','L','B'], remaining:{live:2,blank:3}, items:{phone:1}, slots:['phone',null,null,null,null,null,null,null]}); }""")
    pg.wait_for_timeout(300)
    pg.evaluate("() => { const b=document.querySelector('[data-act=\"item\"][data-item=\"phone\"]'); if (b && !b.disabled) b.click(); }")
    pg.wait_for_timeout(250)
    pg.evaluate("() => { const b=document.querySelector('[data-act=\"item-use\"]'); if (b) b.click(); }")
    pg.wait_for_function("(() => { const d=window.__bluff.getView().debug(); return d.prediction || d.phase!=='player'; })()", timeout=12000, polling=120)
    pr = pg.evaluate("() => { const d=window.__bluff.getView().debug(); return {pred:d.prediction, shells:d.shells, sub: (document.querySelector('#bs3dSubtitle')||{}).textContent || ''}; }")
    ok_phone = bool(pr['pred']) and 0 <= pr['pred']['idx'] < len(pr['shells']) and pr['pred']['type'] == pr['shells'][pr['pred']['idx']]
    check(f'solo phone prediction matches real shell at 0-based offset ({tag})', ok_phone, pr)
    check(f'solo phone subtitle uses right-now wording ({tag})', ('바로 다음 탄' in pr['sub']) or ('지금부터' in pr['sub']) or ('남은 마지막 탄' in pr['sub']), pr['sub'])
    # wait back to player turn for pose screenshots
    try:
        pg.wait_for_function("(() => { const d=window.__bluff.getView().debug(); return d.phase==='player' && !d.busy && !d.tension; })()", timeout=15000, polling=150)
    except Exception: pass
    check(f'zero console/page errors (solo {tag})', len(errs)==0, errs[:3])
    b.close()


def phase_poses(p):
    print('== SOLO POSES / REVEAL 1024 ==', flush=True)
    b, ctx, pg, errs = launch(p, 1024, 768, speed=1.0)
    pg.goto(BASE + '?net=local#/buckshot?ante=250&diff=normal&speed=normal&instant=1', wait_until='domcontentloaded')
    pg.wait_for_function("(() => { const v=window.__bluff.getView(); if(!v||!v.debug) return false; const d=v.debug(); return d.scene3d && d.scene3d.ready===true; })()", timeout=90000, polling=200)
    pg.wait_for_function("(() => { const v=window.__bluff.getView(); if(!v||!v.debug) return false; const d=v.debug(); return d.phase==='player' && !d.busy && !d.tension && !d.loading && !d.drawing; })()", timeout=40000, polling=150)
    pg.wait_for_timeout(600)
    shot(pg, 'v24-solo-play-1024')
    pg.evaluate("() => { const s=window.__BS_SCENES__.at(-1); s.setAim('self'); }")
    pg.wait_for_timeout(900)
    shot(pg, 'v24-player-selfaim-1024')
    pg.evaluate("() => { const s=window.__BS_SCENES__.at(-1); s.setAim(null); }")
    pg.wait_for_timeout(300)
    pg.evaluate("() => { const v=window.__bluff.getView(); v.qaDealerPose('calm','aimplayer'); }")
    pg.wait_for_timeout(700); shot(pg, 'v24-dealer-aimplayer-seated')
    pg.evaluate("() => { const v=window.__bluff.getView(); v.qaDealerPose('calm','aimself'); }")
    pg.wait_for_timeout(700); shot(pg, 'v24-dealer-aimself-seated')
    pg.evaluate("() => { const v=window.__bluff.getView(); v.qaDealerPose('calm','idle'); }")
    pg.evaluate("() => { window.__BLUFF_QA__.speed = 1; const v=window.__bluff.getView(); v.qaRound(1); }")
    try:
        pg.wait_for_function("(() => { const s=window.__BS_SCENES__.at(-1); return s && s.reveal && s.reveal.active && s.reveal.loaded >= Math.min(4, s.reveal.n); })()", timeout=20000, polling=100)
        pg.wait_for_timeout(150)
        shot(pg, 'v24-reveal-1024')
    except Exception as e:
        print('  reveal capture:', str(e)[:90], flush=True)
    check('zero console/page errors (poses)', len(errs)==0, errs[:3])
    b.close()

def phase_multi(p):
    print('== MULTI 2-TAB LOCAL ==', flush=True)
    b = p.chromium.launch(executable_path=CHROME, args=['--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--ignore-gpu-blocklist','--no-sandbox','--disable-dev-shm-usage'], env=ENV)
    ctx = b.new_context(viewport={'width':1024,'height':768})
    pgA = ctx.new_page(); pgA.set_default_timeout(30000); errsA=[]
    pgA.on('pageerror', lambda e: (errsA.append('PAGEERR '+str(e)[:400]), print('  !! A PAGEERR', str(e)[:400], flush=True)))
    pgA.on('console', lambda m: (errsA.append('CON '+m.text[:260]), print('  !! A CON', m.text[:260], flush=True)) if m.type=='error' else None)
    pgA.add_init_script(seed_js(QA_SPEED))
    pgB = ctx.new_page(); pgB.set_default_timeout(30000); errsB=[]
    pgB.on('pageerror', lambda e: (errsB.append('PAGEERR '+str(e)[:400]), print('  !! B PAGEERR', str(e)[:400], flush=True)))
    pgB.on('console', lambda m: (errsB.append('CON '+m.text[:260]), print('  !! B CON', m.text[:260], flush=True)) if m.type=='error' else None)
    pgB.add_init_script(seed_js(QA_SPEED))
    pgA.goto(BASE + '?net=local#/multi', wait_until='domcontentloaded')
    pgA.wait_for_selector('.me-gtile', timeout=15000); pgA.wait_for_timeout(400)
    pgA.click('[data-act="pick-game"][data-game="buckshot"]'); pgA.wait_for_timeout(200)
    pgA.click('[data-act="pick-max"][data-v="2"]'); pgA.wait_for_timeout(150)
    pgA.click('[data-act="pick-bots"][data-v="0"]'); pgA.wait_for_timeout(150)
    mode_btns = pgA.evaluate("() => [...document.querySelectorAll('[data-act=\"pick-mode\"]')].map(e => e.getAttribute('data-v') + ':' + e.textContent.trim().slice(0,14))")
    check('multi mode selector offers full(3R) + quick(1R)', len(mode_btns)==2, mode_btns)
    pgA.click('[data-act="pick-mode"][data-v="full"]'); pgA.wait_for_timeout(120)
    pgA.click('[data-act="create"]'); pgA.wait_for_selector('.room-wrap', timeout=15000); pgA.wait_for_timeout(400)
    code = pgA.locator('#roomCodeText').text_content().strip()
    link = pgA.locator('#inviteLinkInput').input_value()
    cfg = pgA.evaluate("() => window.__bluff.net.getRoom().config")
    check('room config mode=full synced', cfg.get('mode')=='full', cfg)
    badge = pgA.evaluate("() => { const e=document.querySelector('.room-mode-badge'); return e?e.textContent.trim():null; }")
    check('waiting lobby shows mode badge', bool(badge) and ('3R' in badge or '풀' in badge), badge)
    pgB.goto(link + '&net=local', wait_until='domcontentloaded')
    pgB.wait_for_selector('.room-wrap', timeout=15000); pgB.wait_for_timeout(500)
    pgA.wait_for_function("(() => { const r=window.__bluff.net.getRoom(); return r && Object.keys(r.players||{}).length===2; })()", timeout=12000)
    # ---- waiting-room chat ----
    pgA.click('.mpchat-lobby .mpchat-fab'); pgA.wait_for_timeout(250)
    pgA.fill('.mpchat-lobby .mpchat-input', '안녕 B!'); pgA.wait_for_timeout(80)
    pgA.click('.mpchat-lobby .mpchat-send'); pgA.wait_for_timeout(450)
    bUnread = pgB.evaluate("() => { const b=document.querySelector('.mpchat-lobby .mpchat-badge'); return {show:b?b.classList.contains('show'):false, txt:b?b.textContent:''}; }")
    check('waiting-room chat: guest unread badge shows on new message', bUnread['show'] and bUnread['txt']=='1', bUnread)
    pgB.click('.mpchat-lobby .mpchat-fab'); pgB.wait_for_timeout(300)
    bLog = pgB.evaluate("() => document.querySelector('.mpchat-lobby .mpchat-log').innerText")
    check('waiting-room chat: guest receives host message (name + time + text)', ('안녕 B!' in bLog) and ('승민' in bLog) and (':' in bLog), bLog.replace('\n',' | ')[:120])
    pgB.click('.mpchat-lobby .mpchat-chip[data-text="ㅋㅋ"]'); pgB.wait_for_timeout(450)
    aLog = pgA.evaluate("() => document.querySelector('.mpchat-lobby .mpchat-log').innerText")
    check('waiting-room chat: quick chip (ㅋㅋ) delivered to host', 'ㅋㅋ' in aLog, aLog.replace('\n',' | ')[:120])
    shot(pgA, 'v24-multi-room-chat-1024')
    # ---- start ----
    pgB.evaluate("() => { const e=document.querySelector('[data-act=\"ready\"]'); if(e) e.click(); }")
    pgA.wait_for_function("(() => { const r=window.__bluff.net.getRoom(); if(!r) return false; return Object.values(r.players||{}).filter(p=>!p.isHost).every(p=>p.ready); })()", timeout=8000)
    pgA.wait_for_timeout(200)
    pgA.evaluate("() => { const e=document.querySelector('[data-act=\"start\"]'); if(e && !e.disabled) e.click(); }")
    wait_multi_scene(pgA); wait_multi_scene(pgB)
    pidA = pgA.evaluate("() => window.__bluff.net.getPid()")
    pidB = pgB.evaluate("() => window.__bluff.net.getPid()")
    # force host turn + magnifier for A, deterministic shells
    pgA.evaluate("pid => window.__bluff.getView().qaHost({turn: pid, giveMe:['magnifier'], shells:['L','B'], hp:{[pid]:2} })", pidA)
    pgA.wait_for_function("pid => { const d=window.__bluff.getView().debug(); return d.state && d.state.phase==='play' && d.state.turn===pid && d.state.shellsLeft===2; }", arg=pidA, timeout=12000, polling=100)
    pgB.wait_for_function("pid => { const d=window.__bluff.getView().debug(); return d.state && d.state.phase==='play' && d.state.turn===pid && !document.querySelector('#mpBsBlackout.show'); }", arg=pidA, timeout=20000, polling=120)
    pgA.wait_for_timeout(500)
    # status bar always-visible LIVE/BLANK on both tabs
    stA = pgA.evaluate("() => (document.querySelector('#mp3dStatus')||{}).innerText||''")
    stB = pgB.evaluate("() => (document.querySelector('#mp3dStatus')||{}).innerText||''")
    check('live/blank counts visible to host status bar', ('LIVE 1' in stA) and ('BLANK 1' in stA), stA.replace('\n',' '))
    check('live/blank counts visible to guest status bar', ('LIVE 1' in stB) and ('BLANK 1' in stB), stB.replace('\n',' '))
    # in-game chat: B sends via fab, A sees unread
    pgB.click('.mpchat-game .mpchat-fab'); pgB.wait_for_timeout(250)
    pgB.fill('.mpchat-game .mpchat-input', '실탄이냐'); pgB.wait_for_timeout(80)
    pgB.click('.mpchat-game .mpchat-send'); pgB.wait_for_timeout(500)
    aUnread = pgA.evaluate("() => { const b=document.querySelector('.mpchat-game .mpchat-badge'); return {show:b?b.classList.contains('show'):false, txt:b?b.textContent:''}; }")
    check('in-game chat: host unread badge appears', aUnread['show'] and aUnread['txt']=='1', aUnread)
    shot(pgB, 'v24-multi-ingame-chat-B-1024')
    pgA.click('.mpchat-game .mpchat-fab'); pgA.wait_for_timeout(300)
    shot(pgA, 'v24-multi-ingame-chat-A-1024')
    pgA.click('.mpchat-game .mpchat-x'); pgA.wait_for_timeout(200)
    # ---- MAGNIFIER (#30208) ----
    pgA.evaluate("() => { const b=document.querySelector('[data-act=\"mp-item\"][data-item=\"magnifier\"]'); if (b && !b.disabled) b.click(); }")
    pgA.wait_for_timeout(300)
    pgA.evaluate("() => { const b=document.querySelector('[data-act=\"mp-item-use\"]'); if (b && !b.disabled) b.click(); }")
    try:
        pgA.wait_for_function("() => { const d=window.__bluff.getView().debug(); return d.priv && d.priv.peek==='L'; }", timeout=8000, polling=100)
    except Exception as e:
        print('  magnifier host peek wait:', str(e)[:80], flush=True)
    pgA.wait_for_timeout(700)
    mgA = pgA.evaluate("() => { const d=window.__bluff.getView().debug(); return {peek:d.priv&&d.priv.peek, sub:(document.querySelector('#mpBsSubtitle')||{}).textContent||'', status:(document.querySelector('#mp3dStatus')||{}).innerText||'', peekShell:!!(window.__BS_SCENES__.at(-1).peekAnim)}; }")
    mgB = pgB.evaluate("() => { const d=window.__bluff.getView().debug(); return {peek:d.priv&&d.priv.peek, sub:(document.querySelector('#mpBsSubtitle')||{}).textContent||'', status:(document.querySelector('#mp3dStatus')||{}).innerText||''}; }")
    check('magnifier: host privately sees 실탄 (peek=L, subtitle, badge)', mgA['peek']=='L' and '돋보기' in mgA['sub'] and '실탄' in mgA['sub'] and 'LIVE 실탄' in mgA['status'], mgA)
    check('magnifier: guest does NOT see the private peek', mgB['peek'] is None and '돋보기' not in mgB['sub'] and '실탄' not in mgB['status'].replace('\n',' ').replace('LIVE 1',''), mgB)
    shot(pgA, 'v24-multi-magnifier-A-1024')
    shot(pgB, 'v24-multi-magnifier-B-1024')
    # ---- AIM + SHOOT (multi 3D aim) ----
    pgA.evaluate("() => { window.__bluff.getView().qaHost({ shells:['L','B'] }); }") if False else None
    pgA.evaluate("() => { const s=window.__BS_SCENES__.at(-1); if (s.onShotgun) s.onShotgun(); }")
    pgA.wait_for_timeout(400)
    pgA.evaluate("""pidB => { const b=document.querySelector('.aim-label[data-aim-target="'+pidB+'"]'); if (b) b.click(); }""", pidB)
    try:
        pgB.wait_for_function("() => { const d=window.__bluff.getView().debug(); return d.state && d.state.event && d.state.event.kind==='aim'; }", timeout=4000, polling=60)
        pgB.wait_for_timeout(300)
        aimB = pgB.evaluate("() => { const d=window.__bluff.getView().debug(); const s=window.__BS_SCENES__.at(-1); return {sub:(document.querySelector('#mpBsSubtitle')||{}).textContent||'', aim:s.state&&s.state.aim, gunRot:s.gunPivot.rotation.toArray().slice(0,3).map(v=>+Number(v).toFixed(2)), gunPos:s.gunPivot.position.toArray().map(v=>+Number(v).toFixed(2))}; }")
        check('multi aim beat: guest sees aim subtitle & shotgun turned to target seat', '조준' in aimB['sub'] and aimB['aim']==pidB and aimB['gunPos'][1] > 0.3, aimB)
        shot(pgB, 'v24-multi-aim-B-1024')
        shot(pgA, 'v24-multi-aim-A-1024')
    except Exception as e:
        check('multi aim beat: guest sees aim event', False, str(e)[:120])
    try:
        pgA.wait_for_function("() => { const d=window.__bluff.getView().debug(); return d.state && d.state.event && (d.state.event.kind==='live'||d.state.event.kind==='blank'); }", timeout=8000, polling=100)
        evA = pgA.evaluate("() => window.__bluff.getView().debug().state.event")
        check('shot resolves after aim beat (live/blank event)', evA['kind'] in ('live','blank'), evA)
    except Exception as e:
        check('shot resolves after aim beat', False, str(e)[:120])
    # ---- ROUND PROGRESSION (#30338) ----
    pgA.wait_for_function("() => { const d=window.__bluff.getView().debug(); return d.state && d.state.phase==='play'; }", timeout=20000, polling=150)
    pgA.evaluate("() => window.__bluff.getView().qaHost({ endRound: true })")
    try:
        pgA.wait_for_function("() => { const d=window.__bluff.getView().debug(); return d.state && d.state.phase==='round'; }", timeout=5000, polling=80)
        pgA.wait_for_timeout(700)
        shot(pgA, 'v24-multi-round2-banner-A-1024')
        pgB.wait_for_function("() => { const d=window.__bluff.getView().debug(); return d.state && d.state.round===2 && d.state.phase==='play'; }", timeout=9000, polling=100)
        r2 = pgB.evaluate("() => { const s=window.__bluff.getView().debug().state; return {round:s.round, maxHp:s.maxHp, items:s.items, slots:s.slots, comp:s.comp}; }")
        anyItems = r2['items'][pidB] or r2['items'][pidA]
        check('round transition → R2: maxHp 4, 3 items dealt into fixed slots', r2['round']==2 and r2['maxHp']==4 and sum(r2['items'][pidA].values())==3 and sum(r2['items'][pidB].values())==3, r2)
    except Exception as e:
        check('round transition → R2', False, str(e)[:140])
    try:
        pgA.wait_for_function("() => { const d=window.__bluff.getView().debug(); return d.state && d.state.round===2 && d.state.phase==='play'; }", timeout=9000, polling=100)
        pgA.evaluate("() => window.__bluff.getView().qaHost({ endRound: true })")
        pgA.wait_for_function("() => { const d=window.__bluff.getView().debug(); return d.state && d.state.round===3 && d.state.phase==='play'; }", timeout=9000, polling=100)
        r3 = pgA.evaluate("() => { const s=window.__bluff.getView().debug().state; return {round:s.round, maxHp:s.maxHp, items:s.items, comp:s.comp}; }")
        check('round transition → R3: maxHp 6, 4 items', r3['round']==3 and r3['maxHp']==6 and sum(r3['items'][pidA].values())==4, r3)
        pgA.evaluate("() => window.__bluff.getView().qaHost({ endRound: true })")
        pgA.wait_for_function("() => { const d=window.__bluff.getView().debug(); return d.state && d.state.phase==='vote'; }", timeout=6000, polling=100)
        pgA.wait_for_timeout(400)
        shot(pgA, 'v24-multi-double-or-nothing-1024')
        v = pgA.evaluate("() => { const s=window.__bluff.getView().debug().state; return {phase:s.phase, vote:Object.keys(s.vote||{}), title:(document.querySelector('.over-title')||{}).textContent||''}; }")
        check('after R3 → DOUBLE OR NOTHING unanimous vote', v['phase']=='vote' and 'DOUBLE OR NOTHING' in v['title'], v)
    except Exception as e:
        check('round transition → R3 / vote', False, str(e)[:140])
    check('zero console/page errors (multi 2-tab)', len(errsA)==0 and len(errsB)==0, (errsA[:2], errsB[:2]))
    b.close()

def phase_admin(p):
    print('== ADMIN reports TAB ==', flush=True)
    b, ctx, pg, errs = launch(p, 1024, 768, speed=1.0)
    pg.goto(BASE + '?net=local#/admin', wait_until='domcontentloaded')
    pg.wait_for_timeout(2500)
    ok = pg.evaluate("() => !!document.querySelector('.adm-tabs')")
    if not ok:
        print('  admin console not reachable in local mode:', pg.evaluate("() => location.hash"), flush=True)
        check('admin reports tab clickable without timeout', False, 'admin console not opened')
        b.close(); return
    try:
        pg.click('[data-adm-tab="reports"]', timeout=8000)
        pg.wait_for_timeout(500)
        st = pg.evaluate("() => ({active: !!document.querySelector('.adm-pane[data-adm-pane=\"reports\"].active'), tabActive: !!document.querySelector('.adm-tab[data-adm-tab=\"reports\"].active'), badgeW: Math.round((document.querySelector('.adm-tab-badge')||{getBoundingClientRect:()=>({width:0})}).getBoundingClientRect().width), color: getComputedStyle(document.querySelector('.adm-tab.active')||document.body).color})")
        check('admin reports tab click works (no timeout) & pane active', st['active'] and st['tabActive'], st)
        shot(pg, 'v24-admin-reports-1024')
    except Exception as e:
        check('admin reports tab clickable without timeout', False, str(e)[:140])
    check('zero console/page errors (admin)', len(errs)==0, errs[:2])
    b.close()

def sum(d):
    try: return sum(int(v) for v in d.values())
    except Exception: return -1

with sync_playwright() as p:
    try:
        if PHASE in ('all','solo','solo1024'): phase_solo(p, 1024, 768, '1024')
        if PHASE in ('all','solo','solo390'): phase_solo(p, 390, 844, '390')
        if PHASE in ('all','multi'): phase_multi(p)
        if PHASE in ('all','poses'): phase_poses(p)
        if PHASE in ('all','admin'): phase_admin(p)
    except Exception as e:
        print('PHASE EXCEPTION', str(e)[:300], flush=True); traceback.print_exc()
        FAILS.append('exception:'+PHASE)
print('\n==== SUMMARY ====', flush=True)
print('PASS', len(PASSES), 'FAIL', len(FAILS), flush=True)
for f in FAILS: print('  FAILED:', f, flush=True)
