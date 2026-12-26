import os, sys, time, json, threading, http.server, socketserver, functools
sys.path.insert(0, '/workspace/.pylibs')
from playwright.sync_api import sync_playwright
ROOT='/workspace/bluff-club'; PORT=9597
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
    out = pg.evaluate("""()=>{
      const r=window.__DP__.room();
      const rays = {
        north_hi: [[0,1.5,0.6],[0,0,-1]], north_mid: [[1.5,1.5,0.6],[0,0,-1]], north_top: [[0,2.6,0.6],[0,0,-1]],
        south: [[0,1.5,0.6],[0,0,1]], south_lo: [[0,0.5,0.6],[0,0,1]],
        east: [[0,1.5,0.6],[1,0,0]], east_lo: [[0,0.5,0.6],[1,0,0]],
        west: [[0,1.5,0.6],[-1,0,0]], west_lo: [[0,0.5,0.6],[-1,0,0]],
        up: [[0,1.5,0.6],[0,1,0]], down: [[0,1.5,0.6],[0,-1,0]],
        north_posterL: [[-1.78,1.76,0.6],[0,0,-1]], north_posterR: [[1.30,1.80,0.6],[0,0,-1]],
        east_sign: [[0,1.42,0.355],[1,0,0]],
      };
      const res = {};
      for (const k in rays) res[k] = r.dbgRay(rays[k][0], rays[k][1]);
      return res;
    }""")
    for k,v in out.items():
        print(k, json.dumps(v)[:300])
    b.close()
