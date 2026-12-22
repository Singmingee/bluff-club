import os, sys, threading, http.server, socketserver, functools, json, time
from playwright.sync_api import sync_playwright
ROOT='/workspace/bluff-club'; PORT=8992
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
SPEED = float(sys.argv[1]) if len(sys.argv)>1 else 1.0
TAG = sys.argv[2] if len(sys.argv)>2 else '4p'
MAXP = sys.argv[3] if len(sys.argv)>3 else '4'
SEED = """
localStorage.clear();
const prof = { nickname:'승민', chips: 7777, bestChips: 9999, streak: 0, bestStreak: 0, lastDaily:null, lastBailout:0, muted:true, wildOn:true, difficulty:'normal', pace:'normal', ante:250,
  history:[], stats:{ buckshot:{played:0,wins:0,losses:0,best:0} }, lbMe:{ net:0, wins:0, played:0 },
  shop:{ owned:{ felt:['emerald'], finish:['gunmetal'], crt:['emerald'], title:['rookie'] }, equipped:{ felt:'emerald', finish:'gunmetal', crt:'emerald', title:'rookie' } }, updatedAt: Date.now() };
localStorage.setItem('bluffclub.accounts.v1', JSON.stringify({ singmingee: { norm:'singmingee', username:'Singmingee', salt:'x', hash:'y', createdAt:1, updatedAt:1, profile: prof } }));
localStorage.setItem('bluffclub.session.v1', JSON.stringify({ norm:'singmingee' }));
localStorage.setItem('bluffclub.whatsnew.shown.v1','v2.4');
window.__BLUFF_QA__={skippedGlide:true, speed:SPEED, dtMax:0.3, noCloudPush:true};
""".replace('SPEED', str(SPEED))
def note(*a): print(*a, flush=True)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, args=['--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--ignore-gpu-blocklist','--no-sandbox','--disable-dev-shm-usage'], env=ENV)
    ctx = b.new_context(viewport={'width':1024,'height':768})
    pg = ctx.new_page(); pg.set_default_timeout(30000)
    errs=[]
    pg.on('pageerror', lambda e: (errs.append('PAGEERR '+str(e)[:500]), print('!! PAGEERR', str(e)[:500], flush=True)))
    pg.on('console', lambda m: (errs.append('CON '+m.text[:300]), print('!! CON', m.text[:300], flush=True)) if m.type=='error' else None)
    pg.add_init_script(SEED)
    pg.goto(BASE + '?net=local#/multi', wait_until='domcontentloaded')
    pg.wait_for_selector('.me-gtile', timeout=15000); pg.wait_for_timeout(400)
    pg.click('[data-act="pick-game"][data-game="buckshot"]'); pg.wait_for_timeout(200)
    pg.click(f'[data-act="pick-max"][data-v="{MAXP}"]'); pg.wait_for_timeout(150)
    pg.click('[data-act="pick-bots"][data-v="1"]'); pg.wait_for_timeout(150)
    pg.click('[data-act="create"]'); pg.wait_for_selector('.room-wrap', timeout=15000); pg.wait_for_timeout(400)
    pg.evaluate("() => document.querySelector('[data-act=\"start\"]').click()")
    pg.wait_for_selector('.bs3d-stage', timeout=20000)
    pg.wait_for_function("(() => { const v=window.__bluff.getView(); return v && v.debug && v.debug().scene3d && v.debug().scene3d.ready===true; })()", timeout=90000, polling=200)
    note('scene ready')
    # capture an AI aim beat or my turn; wait for blackout/flash to finish before the clean shot
    if MAXP != '2':
        try:
            pg.wait_for_function("(() => { const v=window.__bluff.getView(); if(!v||!v.debug) return false; const d=v.debug(); const st=d.state; const bo=document.querySelector('#mpBsBlackout'); const blk = bo && bo.classList.contains('show'); return !blk && ((st && st.event && st.event.kind==='aim') || (st && st.phase==='play' && st.turn===d.pid)); })()", timeout=60000, polling=80)
            d0 = pg.evaluate("() => { const d=window.__bluff.getView().debug(); return {turn:d.state&&d.state.turn, pid:d.pid, ev:d.state&&d.state.event&&d.state.event.kind}; }")
            if d0.get('ev') == 'aim' and d0.get('turn') != d0.get('pid'):
                pg.wait_for_timeout(250)
                pg.screenshot(path=f'{OUT}/v24-multi-{TAG}-aim-1024.png')
                note('aim screenshot taken')
        except Exception as e:
            note('aim capture skipped:', str(e)[:90])
    try:
        pg.wait_for_function("(() => { const v=window.__bluff.getView(); if(!v||!v.debug) return false; const d=v.debug(); const st=d.state; const bo=document.querySelector('#mpBsBlackout'); const blk = bo && bo.classList.contains('show'); return !blk && st && st.phase==='play' && st.turn===d.pid && !d.pending; })()", timeout=90000, polling=120)
        note('my turn reached (clean)')
    except Exception as e:
        note('my turn wait failed:', str(e)[:100])
    pg.wait_for_timeout(900)
    vis = pg.evaluate("() => { const e=document.elementFromPoint(512, 420); const bo=document.querySelector('#mpBsBlackout'); return {top:e?e.className+'#'+e.id:null, blackoutShow: bo?bo.classList.contains('show'):null, sub: (document.querySelector('#mpBsSubtitle')||{}).textContent}; }")
    note('VIS:', json.dumps(vis, ensure_ascii=False))
    state = pg.evaluate("""() => { const v=window.__bluff.getView(); const d=v.debug(); const s=window.__BS_SCENES__.at(-1); const st=d.state||{};
      return {phase:d.phase, statePhase:st.phase, round:st.round, maxHp:st.maxHp, turn:st.turn, pid:d.pid, order:st.order, hp:st.hp, comp:st.comp, rem:st.remaining, slots:st.slots, event:st.event,
        seats:s&&s.seats&&s.seats.length, roundTable:!!(s&&s.roundTable&&s.roundTable.visible), scoreVis:!!(s&&s.scoreWrap&&s.scoreWrap.visible),
        gunPos:s&&s.gunPivot?[+s.gunPivot.position.x.toFixed(2),+s.gunPivot.position.y.toFixed(2),+s.gunPivot.position.z.toFixed(2)]:null,
        gunScale:s&&s.gunPivot?s.gunPivot.scale.x:null, reveal:!!(s&&s.reveal&&s.reveal.active), drawCalls:s&&s.renderer?s.renderer.info.render.calls:null, tris:s&&s.renderer?s.renderer.info.render.triangles:null,
        statusText:(document.querySelector('#mp3dStatus')||{}).innerText, chatFab:!!document.querySelector('.mpchat-game .mpchat-fab') }; }""")
    note('STATE:', json.dumps(state, ensure_ascii=False))
    dbg2 = pg.evaluate("""() => { const s=window.__BS_SCENES__.at(-1); const c=s.camera; return {cam:c.position.toArray(), camPos:s.camPos.toArray(), camBase:s.camBase.toArray(), camLook:s.camLook.toArray(), fov:c.fov, mode:s.mode, aimSelect:s.aimSelect, revealActive:!!(s.reveal&&s.reveal.active), gunRev:s.gunPivot.rotation.toArray().slice(0,3), stateAim:s.state&&s.state.aim, activeSeat:s.state&&s.state.activeSeatId, seats:s.seats, gunVis:s.gunPivot.visible, tableVis:s.roundTable&&s.roundTable.visible, scorePos:s.scoreWrap&&s.scoreWrap.position.toArray(), scoreVis:s.scoreWrap&&s.scoreWrap.visible, canvas:[s.renderer.domElement.width,s.renderer.domElement.height], css:[s.renderer.domElement.clientWidth,s.renderer.domElement.clientHeight], clear:s.renderer.getClearColor(new (s.camera.position.constructor)()).toArray ? null : null}; }""")
    note('DBG2:', json.dumps(dbg2, ensure_ascii=False)[:900])
    pg.screenshot(path=f'{OUT}/v24-multi-{TAG}-myturn-1024.png')
    note('ERRORS:', errs[:6])
    b.close()
print('DONE')
