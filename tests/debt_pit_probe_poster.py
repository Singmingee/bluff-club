import os, sys, time, json, threading, http.server, socketserver, functools
sys.path.insert(0, '/workspace/.pylibs')
from playwright.sync_api import sync_playwright
ROOT='/workspace/bluff-club'; PORT=9596
CHROME='/workspace/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell'
ENV=dict(os.environ); ENV['LD_LIBRARY_PATH']='/workspace/.local/chrome-deps/usr/lib/x86_64-linux-gnu:'+ENV.get('LD_LIBRARY_PATH','')
ARGS=['--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox','--disable-dev-shm-usage','--autoplay-policy=no-user-gesture-required','--disable-gpu-watchdog']
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
    def handle(self):
        try: super().handle()
        except Exception: pass
socketserver.ThreadingTCPServer.allow_reuse_address=True
httpd=socketserver.ThreadingTCPServer(('127.0.0.1',PORT), functools.partial(Q, directory=ROOT))
threading.Thread(target=httpd.serve_forever, daemon=True).start()
URL=f'http://127.0.0.1:{PORT}/debt-pit/'
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=CHROME,args=ARGS,env=ENV)
    ctx=b.new_context(viewport={'width':1024,'height':768}); pg=ctx.new_page(); pg.set_default_timeout(60000)
    pg.goto(URL, wait_until='domcontentloaded'); t=time.time()
    while time.time()-t<120 and not pg.evaluate("()=>{const d=window.__DP__; if(!d||!d.roomReady()||!d.room()) return false; const s=d.room().state(); return !!(s&&s.ready&&s.props&&s.lazy);}"):
        time.sleep(0.2)
    pg.evaluate("()=>{ const d=window.__DP__; d.setSpeed(0.05); d.newRun(); d.state().introDone=true; d.enterRoom(); d.renderAll(); const r=d.room(); r.setAdaptive(false); r.setQuality(0); r.setDprCap(1); d.renderAll(); d.updateRoomDisplays(); }")
    time.sleep(0.5)
    print('poster', json.dumps(pg.evaluate("()=>window.__DP__.room().dbgPoster()"), ensure_ascii=False))
    print('proj L', pg.evaluate("()=>{ const r=window.__DP__.room(); return [r.dbgProject(-1.78,1.76,-2.955), r.dbgProject(1.30,1.80,-2.955), r.dbgProject(0,1.0,-2.975)]; }"))
    pg.evaluate("()=>{ const r=window.__DP__.room(); r.focus('overview'); r.jumpTo('overview'); r.pump(60,0.05); r.forceRender(); }")
    time.sleep(0.3)
    print('proj L2', pg.evaluate("()=>{ const r=window.__DP__.room(); return [r.dbgProject(-1.78,1.76,-2.955), r.dbgProject(1.30,1.80,-2.955), r.dbgProject(0,1.0,-2.975), r.dbgProject(-2.4,1.5,-1.0), r.dbgProject(2.4,1.5,-1.0)]; }"))
    print('state', pg.evaluate("()=>window.__DP__.room().state()"))
    pg.screenshot(path='/workspace/bluff-club/screenshots/debt-pit-v241/probe_overview_raw.png')
    # look straight north from pivot with wide view
    pg.evaluate("()=>{ const r=window.__DP__.room(); r.focus('overview'); r.jumpTo('overview'); }")
    b.close()
