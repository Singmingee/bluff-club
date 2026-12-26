import os, sys, time, json, threading, http.server, socketserver, functools
sys.path.insert(0, '/workspace/.pylibs')
from playwright.sync_api import sync_playwright
ROOT='/workspace/bluff-club'; PORT=9592
CHROME='/workspace/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell'
ENV=dict(os.environ); ENV['LD_LIBRARY_PATH']='/workspace/.local/chrome-deps/usr/lib/x86_64-linux-gnu:'+ENV.get('LD_LIBRARY_PATH','')
ARGS=['--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox','--disable-dev-shm-usage','--autoplay-policy=no-user-gesture-required','--disable-gpu-watchdog','--enable-precise-memory-info']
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
    ctx=b.new_context(viewport={'width':1024,'height':768})
    pg=ctx.new_page(); pg.set_default_timeout(60000)
    T0=time.time()
    pg.on('console', lambda m: print(f'[{time.time()-T0:6.2f}] CON {m.type}: {m.text[:200]}'))
    pg.on('pageerror', lambda e: print('PAGEERR', str(e)[:300]))
    pg.add_init_script("window.__ctxlost=0;window.addEventListener('webglcontextlost',e=>{window.__ctxlost++;console.log('CTXLOST_EVT t='+Math.round(performance.now()));},true);")
    pg.goto(URL, wait_until='domcontentloaded')
    t=time.time()
    while time.time()-t<120 and not pg.evaluate("()=>{const d=window.__DP__; if(!d||!d.roomReady()||!d.room()) return false; const s=d.room().state(); return !!(s&&s.ready&&s.props&&s.lazy);}"):
        time.sleep(0.2)
    print('room ready', round(time.time()-T0,1))
    pg.evaluate("()=>{ const d=window.__DP__; d.setSpeed(0.05); d.newRun(); d.state().introDone=true; d.enterRoom(); d.renderAll(); const r=d.room(); r.setAdaptive(false); r.setQuality(0); r.setDprCap(1); d.state().coins=500000; d.state().tickets=100; d.state().slots=20; d.renderAll(); d.updateRoomDisplays(); }")
    time.sleep(0.6)
    def info(tag):
        o=pg.evaluate("()=>{ const d=window.__DP__; const rp=d.room().dbgPerf(); const sp=d.room().dbgShop(); return {tex:rp.textures,geo:rp.geometries,prog:rp.programs,canvasTex:rp.canvasTex, cells:sp.cells.map(c=>({i:c.i,has:c.has,vis:c.vis,offer:c.offer})), ctxlost:window.__ctxlost }; }")
        print(tag, json.dumps(o, ensure_ascii=False)[:600])
    info('init')
    pg.evaluate("()=>window.__DP__.rerollShop()"); time.sleep(0.5); info('reroll1')
    pg.evaluate("()=>window.__DP__.rerollShop()"); time.sleep(0.5); info('reroll2')
    pg.evaluate("()=>window.__DP__.rerollShop()"); time.sleep(0.5); info('reroll3')
    pg.evaluate("()=>{ const d=window.__DP__; const r=d.state(); const i=r.shopOffers.findIndex(o=>!o.sold); d.buyOffer(i); }"); time.sleep(0.6); info('buy1')
    pg.evaluate("()=>{ const d=window.__DP__; const r=d.state(); const i=r.shopOffers.findIndex(o=>!o.sold); d.buyOffer(i); }"); time.sleep(0.6); info('buy2')
    time.sleep(1.0); info('settled')
    b.close()
