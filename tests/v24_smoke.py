import os, sys, threading, http.server, socketserver, functools, json, time
from playwright.sync_api import sync_playwright
ROOT='/workspace/bluff-club'; PORT=8991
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
SEED = """
localStorage.clear();
const prof = { nickname:'승민', chips: 7777, bestChips: 9999, streak: 0, bestStreak: 0, lastDaily:null, lastBailout:0, muted:true, wildOn:true, difficulty:'normal', pace:'normal', ante:250,
  history:[], stats:{ buckshot:{played:0,wins:0,losses:0,best:0} }, lbMe:{ net:0, wins:0, played:0 },
  shop:{ owned:{ felt:['emerald'], finish:['gunmetal'], crt:['emerald'], title:['rookie'] }, equipped:{ felt:'emerald', finish:'gunmetal', crt:'emerald', title:'rookie' } }, updatedAt: Date.now() };
localStorage.setItem('bluffclub.accounts.v1', JSON.stringify({ singmingee: { norm:'singmingee', username:'Singmingee', salt:'x', hash:'y', createdAt:1, updatedAt:1, profile: prof } }));
localStorage.setItem('bluffclub.session.v1', JSON.stringify({ norm:'singmingee' }));
localStorage.setItem('bluffclub.whatsnew.shown.v1','v2.4');
window.__BLUFF_QA__={skippedGlide:true, speed:0.35, dtMax:0.3, noCloudPush:true};
"""
def launch(p, w=1024, h=768):
    b = p.chromium.launch(executable_path=CHROME, args=['--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--ignore-gpu-blocklist','--no-sandbox','--disable-dev-shm-usage'], env=ENV)
    ctx = b.new_context(viewport={'width':w,'height':h})
    pg = ctx.new_page(); pg.set_default_timeout(30000)
    errs=[]
    pg.on('pageerror', lambda e: (errs.append('PAGEERR '+str(e)[:500]), print('!! PAGEERR', str(e)[:500], flush=True)))
    pg.on('console', lambda m: (errs.append('CON '+m.text[:300]), print('!! CON', m.text[:300], flush=True)) if m.type=='error' else None)
    pg.add_init_script(SEED)
    return b, ctx, pg, errs

def note(*a): print(*a, flush=True)

with sync_playwright() as p:
    b, ctx, pg, errs = launch(p)
    # ---- lobby ----
    pg.goto(BASE + '?net=local#/lobby', wait_until='domcontentloaded')
    pg.wait_for_selector('#hubPlay', timeout=30000); pg.wait_for_timeout(2600)
    pg.screenshot(path=f'{OUT}/smoke-lobby-1024.png')
    deal = pg.evaluate("""() => { const c=document.querySelector('#homeDealCard'); if(!c) return null; const r=c.getBoundingClientRect(); const hit=(sel)=>{const e=document.querySelector(sel); if(!e) return false; const b=e.getBoundingClientRect(); return !(r.right<b.left||r.left>b.right||r.bottom<b.top||r.top>b.bottom);}; return {rect:[Math.round(r.left),Math.round(r.top),Math.round(r.width),Math.round(r.height)], overlapTitle:hit('.hv2-title'), overlapStart:hit('#hubPlay'), overlapLb:hit('#homeRankPanel'), text:c.innerText.replace(/\\n/g,' | ')}; }""")
    note('deal card:', deal)
    # ---- shop ----
    pg.goto(BASE + '?net=local#/shop', wait_until='domcontentloaded'); pg.wait_for_timeout(1800)
    sp = pg.evaluate("""() => { const g=document.querySelector('.shop-grid.g10'); if(!g) return null; const cs=getComputedStyle(g); const cards=[...g.children].map(c=>c.getBoundingClientRect()); const firstTop=cards[0].top; const cols=cards.filter(c=>Math.abs(c.top-firstTop)<3).length; return {display:cs.display, cols, cardW:Math.round(cards[0].width), n:cards.length}; }""")
    note('shop g10 grid:', sp)
    pg.screenshot(path=f'{OUT}/smoke-shop-1024.png')
    # ---- multi entry ----
    pg.goto(BASE + '?net=local#/multi', wait_until='domcontentloaded')
    pg.wait_for_selector('.me-gtile', timeout=15000); pg.wait_for_timeout(500)
    pg.click('[data-act="pick-game"][data-game="buckshot"]'); pg.wait_for_timeout(200)
    pg.click('[data-act="pick-max"][data-v="4"]'); pg.wait_for_timeout(150)
    pg.click('[data-act="pick-bots"][data-v="1"]'); pg.wait_for_timeout(150)
    pg.click('[data-act="pick-mode"][data-v="full"]'); pg.wait_for_timeout(150)
    pg.screenshot(path=f'{OUT}/smoke-multi-entry-1024.png')
    pg.click('[data-act="create"]'); pg.wait_for_selector('.room-wrap', timeout=15000); pg.wait_for_timeout(500)
    pg.screenshot(path=f'{OUT}/smoke-multi-room-1024.png')
    cfg = pg.evaluate("() => window.__bluff.net.getRoom().config")
    note('room config:', cfg)
    # open room chat
    pg.click('.mpchat-fab'); pg.wait_for_timeout(300)
    pg.fill('.mpchat-input', '안녕하세요 테스트'); pg.wait_for_timeout(100)
    pg.click('.mpchat-send'); pg.wait_for_timeout(500)
    chatlog = pg.evaluate("() => document.querySelector('.mpchat-log') ? document.querySelector('.mpchat-log').innerText : ''")
    note('chat log after send:', chatlog.replace('\n',' | '))
    pg.screenshot(path=f'{OUT}/smoke-multi-room-chat-1024.png')
    # start
    ok_start = pg.evaluate("() => { const e=document.querySelector('[data-act=\"start\"]'); if(!e) return false; e.click(); return true; }")
    note('start clicked:', ok_start)
    pg.wait_for_selector('.bs3d-stage', timeout=20000)
    pg.wait_for_function("(() => { const v=window.__bluff.getView(); return v && v.debug && v.debug().scene3d && v.debug().scene3d.ready===true; })()", timeout=90000, polling=200)
    note('scene ready')
    pg.wait_for_timeout(6000)
    pg.screenshot(path=f'{OUT}/smoke-multi-4p-1024.png')
    d = pg.evaluate("() => { const v=window.__bluff.getView().debug(); const s=window.__BS_SCENES__.at(-1); return {phase:d.phase, statePhase:d.state&&d.state.phase, round:d.state&&d.state.round, maxHp:d.state&&d.state.maxHp, turn:d.state&&d.state.turn, order:d.state&&d.state.order, hp:d.state&&d.state.hp, comp:d.state&&d.state.comp, rem:d.state&&d.state.remaining, seats:s&&s.seats&&s.seats.length, roundTableVisible: s && s.roundTable && s.roundTable.visible, scoreVis: s && s.scoreWrap && s.scoreWrap.visible, gunPos: s && s.gunPivot ? [s.gunPivot.position.x, s.gunPivot.position.y, s.gunPivot.position.z] : null, reveal: s && s.reveal ? true : false, err: document.querySelector('.bs3d-fallback.show') ? true : false}; }")
    note('state after 6s:', json.dumps(d, ensure_ascii=False))
    note('ERRORS:', errs[:8])
    b.close()
print('SMOKE DONE')
