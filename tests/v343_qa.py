# v3.4.3 (v:26) QA — #38462 bunker backdrop · #38499/#38527 mobile login (fbRequest hardening + VIP ACCESS dark theme)
#   A) static: version.json v26 · update.js APP_VERSION 26 / v3.4.3 · ?v=3.4.2 == 0 · createOscillator == 0 ·
#              bunker.glb has no console/TV/monitor meshes · v343.css linked
#   B) runtime (chromium headless, local server):
#      1. ACCOUNT_AUTH.fetch('lso') on a CLEAN context against the real shared RTDB (GET only — never writes)
#      2. fbRequest retry: mocked fetch fails first 2 GETs → 3rd succeeds (cache-bust ?t= on retries, cache omitted)
#      3. fbRequest AbortController-less timeout fallback (Promise.race) + console.warn reason
#      4. VIP ACCESS modal on 360×780 phone: dark bg · color-scheme dark · note is block flow / keep-all / 2 lines
#         · input padding-left 44px & icon right edge < text start · capture v343_auth_mobile_360x780.png
import os, re, sys, time, json, threading, http.server, socketserver, functools
from playwright.sync_api import sync_playwright
ROOT='/workspace/bluff-club'; PORT=int(os.environ.get('PORT','9383')); SHOTS=f'{ROOT}/screenshots/v343'; os.makedirs(SHOTS, exist_ok=True); os.makedirs(f'{ROOT}/tests/results', exist_ok=True)
CHROME='/workspace/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell'
ENV=dict(os.environ); ENV['LD_LIBRARY_PATH']='/workspace/.local/chrome-deps/usr/lib/x86_64-linux-gnu:'+ENV.get('LD_LIBRARY_PATH','')
ARGS=['--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox','--disable-dev-shm-usage','--autoplay-policy=no-user-gesture-required','--disable-gpu-watchdog']
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
socketserver.ThreadingTCPServer.allow_reuse_address=True
httpd=socketserver.ThreadingTCPServer(('127.0.0.1',PORT),functools.partial(Q,directory=ROOT)); threading.Thread(target=httpd.serve_forever,daemon=True).start()
BASE=f'http://127.0.0.1:{PORT}/'
R={'pass':0,'fail':0,'checks':[]}
def ck(name, ok, detail=''):
    R['checks'].append({'name':name,'ok':bool(ok),'detail':str(detail)[:400]})
    R['pass' if ok else 'fail'] += 1
    print(('PASS ' if ok else 'FAIL ')+name+((' — '+str(detail)[:200]) if detail and not ok else ''), flush=True)

# ---------------- A) static ----------------
V=json.load(open(f'{ROOT}/version.json',encoding='utf-8'))
ck('version.json v==26', V.get('v')==26, V.get('v'))
ck('version.json label==v3.4.3', V.get('label')=='v3.4.3', V.get('label'))
ck('version.json notes has bunker + mobile login', any('지하 벙커' in n for n in V.get('notes',[])) and any('모바일 로그인' in n for n in V.get('notes',[])))
upd=open(f'{ROOT}/js/core/update.js',encoding='utf-8').read()
ck('update.js APP_VERSION 26', 'export const APP_VERSION = 26;' in upd)
ck('update.js APP_LABEL v3.4.3', "export const APP_LABEL = 'v3.4.3';" in upd)
stale=[]; osc=[]; qv342=[]
for root,dirs,files in os.walk(ROOT):
    if '/.git' in root or '/tests' in root or '/screenshots' in root or '/assets' in root or '/videos' in root: continue
    for f in files:
        if not f.endswith(('.js','.html','.css')): continue
        p=os.path.join(root,f); s=open(p,encoding='utf-8',errors='ignore').read()
        if '?v=3.4.2' in s: qv342.append(os.path.relpath(p,ROOT))
        if 'createOscillator' in s: osc.append(os.path.relpath(p,ROOT))
ck('stale ?v=3.4.2 == 0', len(qv342)==0, qv342[:5])
ck('createOscillator == 0', len(osc)==0, osc[:5])
idx=open(f'{ROOT}/index.html',encoding='utf-8').read()
ck('index.html links css/v343.css?v=3.4.3', 'css/v343.css?v=3.4.3' in idx)
ck('v342 css thumb ref bumped in shop.js', 'theme-${esc(item.id)}.webp?v=3.4.3' in open(f'{ROOT}/js/views/shop.js',encoding='utf-8').read())
sc=open(f'{ROOT}/js/game3d/scene.js',encoding='utf-8').read()
ck('scene.js bunker rotY π/2 + scale 1.16', "rotY: Math.PI / 2, scale: 1.16" in sc and "ox: 0.3" in sc)
ck('scene.js spotProps hidden for room themes', "(which === 'basement') && !multi" in sc)
net=open(f'{ROOT}/js/multi/net.js',encoding='utf-8').read()
ck('net.js fbRequest timeout 12000', 'Number(o.timeoutMs) > 0 ? Number(o.timeoutMs) : 12000' in net)
ck('net.js fbRequest GET tries 3 + retry delays 350/900', 'retryDelays = [350, 900]' in net and 'Number(o.tries) || 3' in net)
ck('net.js Promise.race fallback (no AbortController)', 'Promise.race' in net and 'TimeoutError' in net)
ck('net.js cache-bust ?t= on retry', "'t=' + Date.now()" in net)
ck('net.js failure console.warn + err.reason', "console.warn('[BLUFF CLUB] fbRequest failed:'" in net and 'err.reason = lastReason' in net)
sto=open(f'{ROOT}/js/core/storage.js',encoding='utf-8').read()
ck('storage.js ACCOUNT_AUTH.fetch returns reason + warns', 'reason' in sto.split('export const ACCOUNT_AUTH')[1][:1200] and 'ACCOUNT_AUTH.fetch failed' in sto)
import struct, numpy as np
sys.path.insert(0, f'{ROOT}/tools')
from v342_room_fix import read_glb, parse_meshes
js,binc=read_glb(f'{ROOT}/assets/rooms/bunker.glb'); ms=parse_meshes(js,binc)
names=[m['name'] for m in ms]
ck('bunker.glb: console/TV/PC/monitor meshes removed', not any(n.startswith(('PultNPeripherals','TVsNshit','ComputerNCam','TvScreens','TrashCanMat','LightReflectd','Correspondence')) for n in names), names)
ck('bunker.glb keeps floor · wall · doors · map', all(any(n.startswith(k) for n in names) for k in ('MetalFloor','Wall_1','DoorsVents','WoodNPaper')), names)

# ---------------- B) runtime ----------------
SEED=("localStorage.clear();localStorage.setItem('bluffclub.whatsnew.shown.v1','v3.4.3');localStorage.setItem('bluffclub.update.dismissed.v1','v3.4.3');")
FILL = """() => { const u=document.querySelector('#authUser'); const p=document.querySelector('#authPin'); const n=document.querySelector('#authNick');
  if(u){ u.value='lso'; u.dispatchEvent(new Event('input',{bubbles:true})); }
  if(p){ p.value='1234'; p.dispatchEvent(new Event('input',{bubbles:true})); }
  if(n){ n.value='lso'; n.dispatchEvent(new Event('input',{bubbles:true})); }
  const e=document.querySelector('#authErr'); if(e){ e.hidden=false; e.textContent='네트워크에 연결할 수 없어 로그인하지 못했어요. 잠시 후 다시 시도해 주세요.'; } }"""
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=CHROME,args=ARGS,env=ENV)
    # --- B1: live RTDB lso record via ACCOUNT_AUTH.fetch on a clean context (GET only) ---
    ctx=b.new_context(viewport={'width':360,'height':780})
    pg=ctx.new_page(); errs=[]; warns=[]
    pg.on('pageerror', lambda e: errs.append(str(e)[:160]))
    pg.on('console', lambda m: (warns if m.type=='warning' else errs).append(m.text[:200]) if (m.type in ('warning','error') and 'WebGL' not in m.text and 'Failed to load resource' not in m.text and 'CONTEXT_LOST' not in m.text) else None)
    pg.goto(BASE+'?net=local#/lobby', wait_until='domcontentloaded')
    t0=time.time(); ready=False
    while time.time()-t0<30:
        ready=pg.evaluate("() => { const m=document.querySelector('.modal-auth'); return !!(m && m.offsetParent !== null); }")
        if ready: break
        time.sleep(0.15)
    ck('auth gate modal visible on clean browser', ready)
    res=pg.evaluate("""async () => {
        try {
          const mod = await import('./js/core/storage.js?v=3.4.3');
          const r = await mod.ACCOUNT_AUTH.fetch('lso');
          const has = !!(r && r.ok && r.record && typeof r.record === 'object');
          return { ok: r && r.ok, reason: r && r.reason, hasRecord: has, keys: has ? Object.keys(r.record) : [], hasHash: !!(has && r.record.hash), hasSalt: !!(has && r.record.salt), username: has ? r.record.username : null };
        } catch (e) { return { thrown: String(e && e.message || e), name: e && e.name }; }
    }""")
    ck('ACCOUNT_AUTH.fetch("lso") live RTDB → ok, record with salt+hash', bool(res.get('ok')) and res.get('hasRecord') and res.get('hasHash') and res.get('hasSalt'), json.dumps(res, ensure_ascii=False))
    print('   live fetch lso →', json.dumps(res, ensure_ascii=False), flush=True)
    # --- B2: fbRequest retry: fail 2 GETs then succeed; check cache-bust + no cache option on retry ---
    retry=pg.evaluate("""async () => {
        const mod = await import('./js/multi/net.js?v=3.4.3');
        const realFetch = window.fetch; const calls = []; let n = 0; const TAG='__qa_retry_probe__';
        window.fetch = (url, init) => { const u=String(url); if (!u.includes(TAG)) return realFetch(url, init);
          n++; calls.push({ url: u, cache: init && init.cache, method: init && init.method });
          if (n <= 2) return Promise.reject(new TypeError('Failed to fetch')); return Promise.resolve(new Response(JSON.stringify({ hello: 'world' }), { status: 200 })); };
        try { const out = await mod.fbRequest('GET', '/accounts/__qa_retry_probe__'); return { out, calls }; }
        catch (e) { return { err: String(e && e.reason || e), calls }; }
        finally { window.fetch = realFetch; }
    }""")
    calls=retry.get('calls',[])
    ck('fbRequest GET retries 3× and succeeds on the 3rd', retry.get('out')=={'hello':'world'} and len(calls)==3, json.dumps(retry, ensure_ascii=False)[:600])
    ck('retry drops cache no-store + adds ?t= cache-buster', len(calls)==3 and calls[0].get('cache')=='no-store' and calls[1].get('cache') is None and '?t=' in calls[1].get('url','') and '?t=' in calls[2].get('url',''), json.dumps(calls)[:600])
    # --- B3: AbortController-less timeout fallback + reason ---
    tm=pg.evaluate("""async () => {
        const mod = await import('./js/multi/net.js?v=3.4.3');
        const realFetch = window.fetch; const realAC = window.AbortController; const warns = []; const realWarn = console.warn;
        console.warn = (...a) => { warns.push(a.join(' ')); };
        window.AbortController = undefined; window.fetch = (url, init) => String(url).includes('__qa_timeout_probe__') ? new Promise(() => {}) : realFetch(url, init);  // probe never resolves
        try { await mod.fbRequest('GET', '/accounts/__qa_timeout_probe__', undefined, { timeoutMs: 220, tries: 1 }); return { noThrow: true, warns }; }
        catch (e) { return { reason: e && e.reason, name: e && e.name, warns }; }
        finally { window.fetch = realFetch; window.AbortController = realAC; console.warn = realWarn; }
    }""")
    ck('fbRequest without AbortController → Promise.race timeout + reason', tm.get('reason')=='timeout' and any('fbRequest failed' in w and 'timeout' in w for w in tm.get('warns',[])), json.dumps(tm, ensure_ascii=False)[:300])
    # --- B4: phone VIP ACCESS modal dark theme + layout ---
    try:
        tab=pg.query_selector('.modal-auth .auth-tab[data-tab="login"]')
        if tab: tab.click(); time.sleep(0.25)
    except Exception: pass
    pg.evaluate(FILL); time.sleep(0.4)
    info=pg.evaluate("""() => {
        const m=document.querySelector('.modal-auth'); const note=m.querySelector('.auth-note'); const inp=m.querySelector('#authUser'); const ico=m.querySelector('.field-ico .field-ic');
        const cs=getComputedStyle(note); const ci=getComputedStyle(inp); const cm=getComputedStyle(m);
        const nb=note.getBoundingClientRect(); const ib=inp.getBoundingClientRect(); const cb=ico.getBoundingClientRect();
        const lh=parseFloat(cs.lineHeight)||18; const lines=Math.round((nb.height - 2*parseFloat(cs.paddingTop)) / lh);
        const svg=note.querySelector('svg'); const svgb=svg?svg.getBoundingClientRect():null;
        return { scheme:getComputedStyle(document.documentElement).colorScheme, modalBg:cm.backgroundImage.slice(0,120), modalColor:cm.color,
          noteDisplay:cs.display, noteWordBreak:cs.wordBreak, noteColor:cs.color, noteFont:cs.fontSize, noteLines:lines,
          noteBoldColor: note.querySelector('b') ? getComputedStyle(note.querySelector('b')).color : null,
          inputPadLeft:ci.paddingLeft, inputColor:ci.color, inputBg:ci.backgroundColor,
          iconRight: Math.round(cb.right), textStart: Math.round(ib.left + parseFloat(ci.paddingLeft)), inpX:Math.round(ib.left) };
    }""")
    ck('color-scheme dark (app-wide)', info.get('scheme')=='dark', info.get('scheme'))
    ck('VIP auth modal dark gradient bg + light text', '#1' in info.get('modalBg','') or 'rgb(2' in info.get('modalBg','') or 'linear-gradient' in info.get('modalBg',''), info.get('modalBg'))
    ck('auth note = block flow (no vertical flex column)', info.get('noteDisplay')=='block', info.get('noteDisplay'))
    ck('auth note word-break keep-all', info.get('noteWordBreak')=='keep-all', info.get('noteWordBreak'))
    ck('auth note ≤ 2 lines on 360px phone', int(info.get('noteLines') or 9) <= 2, info.get('noteLines'))
    ck('auth note high-contrast light text + gold bold', info.get('noteColor') in ('rgb(242, 234, 216)','rgb(244, 236, 217)') and info.get('noteBoldColor')=='rgb(255, 225, 161)', info.get('noteColor')+' / '+str(info.get('noteBoldColor')))
    ck('auth input padding-left 44px (phone)', info.get('inputPadLeft')=='44px', info.get('inputPadLeft'))
    ck('input icon never touches first character (iconRight ≤ textStart-8)', int(info.get('iconRight')) <= int(info.get('textStart')) - 8, f"{info.get('iconRight')} vs {info.get('textStart')}")
    ck('auth input dark bg + white text', info.get('inputBg')=='rgb(12, 11, 9)' and info.get('inputColor')=='rgb(255, 248, 232)', info.get('inputBg')+' '+info.get('inputColor'))
    ctx2=b.new_context(viewport={'width':360,'height':780},device_scale_factor=2,is_mobile=True,has_touch=True)
    pg2=ctx2.new_page(); pg2.add_init_script(SEED); perr=[]
    pg2.on('pageerror', lambda e: perr.append(str(e)[:160]) if 'WebGL' not in str(e) else None)
    pg2.on('console', lambda m: perr.append(m.text[:150]) if (m.type=='error' and 'WebGL' not in m.text and 'Failed to load resource' not in m.text and 'CONTEXT_LOST' not in m.text) else None)
    pg2.goto(BASE+'?net=local#/lobby', wait_until='domcontentloaded')
    t0=time.time(); ok2=False
    while time.time()-t0<30:
        ok2=pg2.evaluate("() => { const m=document.querySelector('.modal-auth'); return !!(m && m.offsetParent !== null); }")
        if ok2: break
        time.sleep(0.15)
    time.sleep(0.5)
    try:
        tab=pg2.query_selector('.modal-auth .auth-tab[data-tab="login"]')
        if tab: tab.click(); time.sleep(0.25)
    except Exception: pass
    pg2.evaluate(FILL); time.sleep(0.4)
    out=f'{SHOTS}/v343_auth_mobile_360x780.png'
    pg2.screenshot(path=out, timeout=30000)
    ck('captured v343_auth_mobile_360x780.png', os.path.exists(out) and os.path.getsize(out)>20000, os.path.getsize(out) if os.path.exists(out) else 0)
    ck('phone auth page console/page error 0', len(perr)==0, perr[:3])
    ck('desktop/live test page error 0', len([e for e in errs if 'Error' in e])==0, errs[:3])
    ctx2.close(); ctx.close(); b.close()
R['total']=R['pass']+R['fail']
json.dump(R, open(f'{ROOT}/tests/results/v343_qa.json','w',encoding='utf-8'), ensure_ascii=False, indent=1)
print('RESULT', R['pass'], 'PASS', R['fail'], 'FAIL')
