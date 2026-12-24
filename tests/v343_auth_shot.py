# v3.4.3 #38499/#38527 — VIP ACCESS login modal capture (phone 360×780 + desktop 1024×768)
import os, sys, time, json, threading, http.server, socketserver, functools
from playwright.sync_api import sync_playwright
ROOT='/workspace/bluff-club'; PORT=int(os.environ.get('PORT','9382')); OUT=os.environ.get('OUT', f'{ROOT}/tests/tmp/auth'); os.makedirs(OUT, exist_ok=True)
CHROME='/workspace/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell'
ENV=dict(os.environ); ENV['LD_LIBRARY_PATH']='/workspace/.local/chrome-deps/usr/lib/x86_64-linux-gnu:'+ENV.get('LD_LIBRARY_PATH','')
ARGS=['--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox','--disable-dev-shm-usage','--autoplay-policy=no-user-gesture-required','--disable-gpu-watchdog']
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
socketserver.ThreadingTCPServer.allow_reuse_address=True
httpd=socketserver.ThreadingTCPServer(('127.0.0.1',PORT),functools.partial(Q,directory=ROOT)); threading.Thread(target=httpd.serve_forever,daemon=True).start()
BASE=f'http://127.0.0.1:{PORT}/'
SEED = ("localStorage.clear();localStorage.setItem('bluffclub.whatsnew.shown.v1','v3.4.3');localStorage.setItem('bluffclub.update.dismissed.v1','v3.4.3');"
        "window.__BLUFF_QA__={skippedGlide:true,speed:1,dtMax:0.3,noCloudPush:true};")
FILL = """() => { const u=document.querySelector('#authUser'); const p=document.querySelector('#authPin'); const n=document.querySelector('#authNick');
  if(u){ u.value='lso'; u.dispatchEvent(new Event('input',{bubbles:true})); }
  if(p){ p.value='1234'; p.dispatchEvent(new Event('input',{bubbles:true})); }
  if(n){ n.value='lso'; n.dispatchEvent(new Event('input',{bubbles:true})); }
  const e=document.querySelector('#authErr'); if(e){ e.hidden=false; e.textContent='네트워크에 연결할 수 없어 로그인하지 못했어요. 잠시 후 다시 시도해 주세요.'; }
}"""
def wait(pg, e, t=30, every=0.12):
    t0=time.time(); last=None
    while time.time()-t0<t:
        try:
            last=pg.evaluate(e)
            if last: return last
        except Exception as ex: last='ERR '+str(ex)[:100]
        time.sleep(every)
    return last
jobs = [('phone', 360, 780, 2, True), ('desktop', 1024, 768, 1, False)]
if os.environ.get('ONLY'): jobs=[j for j in jobs if j[0]==os.environ['ONLY']]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=CHROME,args=ARGS,env=ENV)
    for tag,W,H,dpr,mob in jobs:
        ctx=b.new_context(viewport={'width':W,'height':H},device_scale_factor=dpr,is_mobile=mob,has_touch=mob)
        pg=ctx.new_page(); pg.set_default_timeout(30000); errs=[]
        pg.on('pageerror', lambda e: errs.append(str(e)[:160]) if 'WebGL' not in str(e) else None)
        pg.on('console', lambda m: errs.append(m.text[:150]) if (m.type=='error' and 'WebGL context' not in m.text and 'Failed to load resource' not in m.text and 'CONTEXT_LOST' not in m.text) else None)
        pg.add_init_script(SEED)
        pg.goto(BASE+'?net=local#/lobby', wait_until='domcontentloaded')
        ok=wait(pg, "() => { const m=document.querySelector('.modal-auth'); return m && m.offsetParent !== null ? true : null; }", 25)
        time.sleep(0.6)
        # show the LOGIN tab (same state as IMG_8837: lso + network error), then fill the fields
        try:
            tab=pg.query_selector('.modal-auth .auth-tab[data-tab="login"]')
            if tab: tab.click(); time.sleep(0.25)
        except Exception: pass
        pg.evaluate(FILL); time.sleep(0.4)
        name=f'v343_auth_{"mobile_360x780" if tag=="phone" else "desktop_1024x768"}.png'
        path=os.environ.get('SAVE') and f'{os.environ["SAVE"]}/{name}' or f'{OUT}/{name}'
        pg.screenshot(path=path, timeout=30000)
        info=pg.evaluate("""() => { const m=document.querySelector('.modal-auth'); const q=(s)=>m&&m.querySelector(s); const r=(e)=>{ if(!e) return null; const b=e.getBoundingClientRect(); const c=getComputedStyle(e); return {x:Math.round(b.x),y:Math.round(b.y),w:Math.round(b.width),h:Math.round(b.height),color:c.color,bg:c.backgroundColor,pl:c.paddingLeft,fs:c.fontSize}; };
          return { modal:r(m), note:r(q('.auth-note')), noteHTML:q('.auth-note')?q('.auth-note').innerHTML.slice(0,80):null, inp:r(q('#authUser')), ico:r(q('.field-ico .field-ic')), scheme:getComputedStyle(document.documentElement).colorScheme, isPhone:document.documentElement.classList.contains('is-phone') }; }""")
        print(tag, 'ok=', bool(ok), 'path=', path, 'errs=', errs[:3]); print(json.dumps(info, ensure_ascii=False))
        pg.close(); ctx.close()
    b.close()
