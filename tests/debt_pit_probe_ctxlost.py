import os, sys, time, json, threading, http.server, socketserver, functools
sys.path.insert(0, '/workspace/.pylibs')
from playwright.sync_api import sync_playwright
ROOT='/workspace/bluff-club'; PORT=9595
CHROME='/workspace/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell'
ENV=dict(os.environ); ENV['LD_LIBRARY_PATH']='/workspace/.local/chrome-deps/usr/lib/x86_64-linux-gnu:'+ENV.get('LD_LIBRARY_PATH','')
ARGS=['--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox','--disable-dev-shm-usage','--autoplay-policy=no-user-gesture-required','--disable-gpu-watchdog','--enable-precise-memory-info']
MOB = len(sys.argv)>1 and sys.argv[1]=='mobile'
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
    ctx=b.new_context(viewport={'width':390,'height':844} if MOB else {'width':1024,'height':768}, device_scale_factor=2 if MOB else 1, is_mobile=MOB, has_touch=MOB)
    pg=ctx.new_page(); pg.set_default_timeout(60000)
    T0=time.time()
    pg.on('console', lambda m: print(f'[{time.time()-T0:6.2f}] {m.type}: {m.text[:260]}', flush=True) if any(k in m.text.lower() for k in ('webgl','context','lost','restor','oom','memory','error')) else None)
    pg.on('pageerror', lambda e: print(f'[{time.time()-T0:6.2f}] PAGEERR', str(e)[:300], flush=True))
    pg.on('crash', lambda _: print('PAGE CRASH', flush=True))
    pg.add_init_script("window.__ctxlost=0;window.addEventListener('webglcontextlost',e=>{window.__ctxlost++;console.log('CTXLOST_EVT t='+Math.round(performance.now())+' reason='+(e.statusMessage||''));},true);window.addEventListener('webglcontextrestored',()=>{console.log('CTXRESTORED t='+Math.round(performance.now()));},true);")
    pg.goto(URL, wait_until='domcontentloaded'); t=time.time()
    while time.time()-t<120 and not pg.evaluate("()=>{const d=window.__DP__; if(!d||!d.roomReady()||!d.room()) return false; const s=d.room().state(); return !!(s&&s.ready&&s.props&&s.lazy);}"):
        time.sleep(0.2)
    print('ready at', round(time.time()-T0,1), flush=True)
    pg.evaluate("()=>{ const d=window.__DP__; d.setSpeed(0.05); d.newRun(); d.state().introDone=true; d.enterRoom(); d.renderAll(); const r=d.room(); r.setAdaptive(false); r.setQuality(0); r.setDprCap(" + ('1.5' if MOB else '1') + "); d.state().coins=100000; d.renderAll(); d.updateRoomDisplays(); }")
    time.sleep(0.4)
    def st():
        return pg.evaluate("()=>{ const d=window.__DP__; const rp=d.room().dbgPerf(); return {ctx:window.__ctxlost, tex:rp.textures, geo:rp.geometries, fr:rp.frames, rn:rp.renders, sk:rp.idleSkips, lost:d.room().dbg ? d.room().state() && null : null, mem: performance.memory? Math.round(performance.memory.usedJSHeapSize/1048576):0}; }")
    READY="()=>{ const d=window.__DP__; if(!d) return false; const r=d.state(); return !d.isBusy() && d.animState()==='idle' && d.modalKind()===null && ((r.phase==='roundChoice') || (r.phase==='playing' && r.spinsLeft>0)); }"
    for i in range(15):
        s0=pg.evaluate("()=>{ const d=window.__DP__; const r=d.state(); return {ph:r.phase, n:r.spinNum}; }")
        if s0['ph']=='roundChoice':
            pg.evaluate("()=>{ const d=window.__DP__; const r=d.state(); if (r.coins<5000) r.coins+=100000; if(r.phase==='roundChoice'&&!d.isBusy()) d.startRound('most'); }")
            tt=time.time()
            while time.time()-tt<5 and not pg.evaluate("()=>window.__DP__.state().phase==='playing' && window.__DP__.state().spinsLeft>0"): time.sleep(0.03)
        pg.evaluate("()=>{ try { window.__DP__.doSpin(); } catch(e){} }")
        tt=time.time()
        while time.time()-tt<20 and not pg.evaluate(READY): time.sleep(0.03)
        s=st()
        print(i+1, 'spinNum', pg.evaluate("()=>window.__DP__.state().spinNum"), s, flush=True)
    b.close()
