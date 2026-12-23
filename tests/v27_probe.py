import os, sys, time, json, threading, http.server, socketserver, functools
from playwright.sync_api import sync_playwright
ROOT='/workspace/bluff-club'; PORT=9017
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
 shop:{ owned:{ felt:['emerald'], finish:['gunmetal'], crt:['emerald'], title:['rookie','deadeye'], mask:['gas_black'], gunmodel:['base'], cardskin:['classic','vintage','anime','cyberpunk'], emote:['basic','devil','skull'] }, equipped:{ felt:'emerald', finish:'gunmetal', crt:'emerald', title:'deadeye', mask:null, gunmodel:'base', cardskin:'classic', emote:'basic' } }, bank:0, bankLog:[], updatedAt:Date.now() };
localStorage.setItem('bluffclub.accounts.v1', JSON.stringify({ singmingee:{ norm:'singmingee', username:'Singmingee', salt:'x', hash:'y', createdAt:1, updatedAt:1, profile:prof } }));
localStorage.setItem('bluffclub.session.v1', JSON.stringify({ norm:'singmingee' }));
localStorage.setItem('bluffclub.whatsnew.shown.v1','v2.7');
window.__BLUFF_QA__={skippedGlide:true, speed:1.2, dtMax:0.3, noCloudPush:true};
"""
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=CHROME, args=['--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox','--disable-dev-shm-usage'], env=ENV)
    ctx=b.new_context(viewport={'width':1024,'height':768})
    pg=ctx.new_page(); pg.set_default_timeout(20000)
    errs=[]
    pg.on('pageerror', lambda e: (errs.append('PAGEERR '+str(e)[:300]), print(' !! PAGEERR', str(e)[:300], flush=True)))
    pg.on('console', lambda m: (print(' !! CON', m.text[:250], flush=True), errs.append(m.text[:250])) if m.type=='error' else None)
    pg.add_init_script(SEED)
    pg.goto(BASE+'?net=local#/lobby', wait_until='domcontentloaded')
    time.sleep(2.5)
    print('lobby view:', pg.evaluate("() => { const v=window.__bluff.getView(); return v? v.name : null }"))
    print('lobby dbg:', pg.evaluate("() => JSON.stringify(window.__bluff.getView().debug())")[:300])
    # bank
    pg.evaluate("() => window.__bluff.go('#/bank')")
    time.sleep(2.5)
    print('bank view:', pg.evaluate("() => window.__bluff.getView().name"))
    print('bank dbg:', pg.evaluate("() => JSON.stringify(window.__bluff.getView().debug())")[:300])
    print('bank buttons:', pg.evaluate("() => document.querySelectorAll('[data-bank-quick]').length"))
    pg.screenshot(path='/workspace/bluff-club/screenshots/v27/_probe_bank.png')
    # shop
    pg.evaluate("() => window.__bluff.go('#/shop')")
    time.sleep(1.5)
    print('shop sections:', pg.evaluate("() => [...document.querySelectorAll('.shop-section')].map(s=>s.dataset.cat)"))
    # play
    pg.evaluate("() => window.__bluff.go('#/play')")
    time.sleep(1.5)
    pg.screenshot(path='/workspace/bluff-club/screenshots/v27/_probe_play.png')
    pg.evaluate("() => window.__bluff.go('#/minigames?game=hilo')")
    time.sleep(2)
    print('minigames:', pg.evaluate("() => window.__bluff.getView().name"))
    # solo
    pg.goto(BASE+'?net=local#/buckshot?ante=250&diff=normal&speed=normal&instant=1', wait_until='domcontentloaded')
    ok=False
    for _ in range(100):
        time.sleep(0.5)
        try:
            d=pg.evaluate("() => { const v=window.__bluff.getView(); if(!v||!v.debug) return null; const d=v.debug(); return {ready:d.scene3d&&d.scene3d.ready, phase:d.phase, busy:d.busy, loading:d.loading, drawing:d.drawing}; }")
            if d and d['ready'] and not d['busy'] and not d['loading'] and not d['drawing'] and d['phase'] in ('player','dealer'):
                ok=True; print('solo ready', d); break
        except Exception as e: pass
    print('solo ok:', ok)
    print('errors:', len(errs), errs[:6])
    b.close()
