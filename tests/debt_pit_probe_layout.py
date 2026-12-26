import os, sys, time, json, threading, http.server, socketserver, functools
sys.path.insert(0, '/workspace/.pylibs')
from playwright.sync_api import sync_playwright
ROOT='/workspace/bluff-club'; PORT=9593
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
    L=pg.evaluate("()=>window.__DP__.room().dbgLayout()")
    for k,v in L.items():
        if isinstance(v,dict) and 'min' in v and 'max' in v:
            mn,mx=v['min'],v['max']
            print(f"{k:14s} min={mn} max={mx} size={[round(mx[i]-mn[i],2) for i in range(3)]}")
        elif k in ('shopCells','priceTags','doorDark','posterL','posterR','clock','charmLed','screen'):
            print(k, json.dumps(v)[:400])
    b.close()
