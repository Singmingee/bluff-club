# DEBT PIT v2.4 performance probe (before/after)
#   usage: python3 tests/debt_pit_v24_perf.py <tag>   → tests/results/debt_pit_v24_perf_<tag>.json
import os, sys, time, json, threading, http.server, socketserver, functools
sys.path.insert(0, '/workspace/.pylibs')
from playwright.sync_api import sync_playwright

ROOT = os.environ.get('DP_ROOT', '/workspace/bluff-club')
PORT = int(os.environ.get('PORT', '9588'))
RES = f'{ROOT}/tests/results'; os.makedirs(RES, exist_ok=True)
TAG = sys.argv[1] if len(sys.argv) > 1 else 'run'
CHROME = '/workspace/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell'
ENV = dict(os.environ); ENV['LD_LIBRARY_PATH'] = '/workspace/.local/chrome-deps/usr/lib/x86_64-linux-gnu:' + ENV.get('LD_LIBRARY_PATH', '')
ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist',
        '--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required', '--disable-gpu-watchdog',
        '--enable-precise-memory-info', '--js-flags=--expose-gc']


class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def handle(self):
        try: super().handle()
        except Exception: pass


socketserver.ThreadingTCPServer.allow_reuse_address = True
httpd = socketserver.ThreadingTCPServer(('127.0.0.1', PORT), functools.partial(Q, directory=ROOT))
threading.Thread(target=httpd.serve_forever, daemon=True).start()
URL = f'http://127.0.0.1:{PORT}/debt-pit/'


def wait_room(pg, timeout=120):
    t0 = time.time()
    while time.time() - t0 < timeout:
        try:
            if pg.evaluate('() => { const d=window.__DP__; if(!d||!d.roomReady()||!d.room()) return false; const s=d.room().state(); return !!(s && s.ready && s.props && s.lazy); }'):
                return True
        except Exception: pass
        time.sleep(0.2)
    return False


def wait_settle(pg, timeout=8.0):
    t0 = time.time()
    while time.time() - t0 < timeout:
        try:
            if pg.evaluate('() => { const w=window.__DP__.room().whyAnimating(); return !Object.values(w).some(Boolean); }'):
                return True
        except Exception: pass
        time.sleep(0.15)
    return False


def run_view(b, w, h, mobile, label, dsf=1):
    ctx = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=dsf, is_mobile=mobile, has_touch=mobile)
    pg = ctx.new_page(); pg.set_default_timeout(90000)
    lost = []
    pg.on('console', lambda m: lost.append(m.text[:120]) if ('context lost' in m.text.lower() or 'CONTEXT_LOST' in m.text) else None)
    pg.add_init_script("window.__ctxlost=0; window.addEventListener('webglcontextlost', e=>{window.__ctxlost++;}, true);")
    pg.goto(URL, wait_until='domcontentloaded'); wait_room(pg)
    pg.evaluate('''()=>{ const d=window.__DP__; d.setSpeed(0.05); d.newRun(); d.state().introDone=true; d.enterRoom(); d.renderAll();
        const r0=d.room(); r0.setAdaptive(false); r0.setQuality(0); r0.setDprCap(2); d.state().shopOffers=[]; d.renderAll(); d.updateRoomDisplays(); }''')
    time.sleep(0.5)
    out = {'label': label, 'vp': [w, h], 'mobile': mobile, 'presets': {}}
    for pre in ['overview', 'slot', 'drawer', 'shop', 'phone', 'atm', 'hatch']:
        pg.evaluate('(p)=>{ const r=window.__DP__.room(); r.focus(p); r.jumpTo(p); r.pump(140,0.05); r.forceRender(); }', pre)
        time.sleep(0.35)
        out['presets'][pre] = pg.evaluate('()=>{ const p=window.__DP__.room().dbgPerf(); return {draws:p.draws, tris:p.tris, ms:+p.msAvg.toFixed(2), textures:p.textures, geometries:p.geometries, programs:p.programs, dpr:p.dpr, q:p.q}; }')
    pg.evaluate('()=>{ const r=window.__DP__.room(); r.focus("overview"); r.jumpTo("overview"); r.pump(60,0.05); r.forceRender(); }')
    wait_settle(pg)
    a = pg.evaluate('()=>window.__DP__.room().idleStats()'); time.sleep(2.0); b2 = pg.evaluate('()=>window.__DP__.room().idleStats()')
    out['idle_2s'] = {'renders': b2['renders'] - a['renders'], 'skips': b2['skips'] - a['skips']}
    mem = pg.evaluate('''()=>{ const m=performance.memory?{used:performance.memory.usedJSHeapSize, total:performance.memory.totalJSHeapSize}:null; const p=window.__DP__.room().dbgPerf(); return { mem:m, textures:p.textures, geometries:p.geometries, programs:p.programs, ctxlost: window.__ctxlost }; }''')
    out['memory'] = mem
    # active spin frame cost: 6 consecutive spins (forced grid via forceNext) with speed 1 to sample real animation cost
    pg.evaluate('()=>{ const d=window.__DP__; d.setSpeed(1); d.state().phase="roundChoice"; d.state().coins=99999; d.state().round=1; d.state().roundsTotal=3; d.startRound("most"); }')
    time.sleep(0.2)
    pg.evaluate('()=>{ const d=window.__DP__; d.state().coins=99999; d.state().tickets=99; d.state().charms=[]; d.renderAll(); }')
    for i in range(3):
        try:
            pg.evaluate('(i)=>{ const d=window.__DP__; if(d.state().spinsLeft<=0){ d.state().spinsLeft=3; d.state().phase="playing"; } d.doSpin(); }', i)
        except Exception: pass
        time.sleep(1.6)
    time.sleep(0.6)
    out['spin'] = pg.evaluate('()=>{ const p=window.__DP__.room().dbgPerf(); return {ms:+p.msAvg.toFixed(2), msMax:+p.msMax.toFixed(2), draws:p.draws, tris:p.tris}; }')
    out['ctx'] = pg.evaluate('()=>({ lost: window.__ctxlost, lostLogs: 0 })'); out['ctx']['lostLogs'] = len(lost)
    out['dpversion'] = pg.evaluate('()=>window.__DP__.version')
    ctx.close()
    return out


def main():
    res = {'tag': TAG, 'views': []}
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=CHROME, args=ARGS, env=ENV)
        res['views'].append(run_view(b, 1024, 768, False, 'ipad_1024x768', 1))
        res['views'].append(run_view(b, 390, 844, True, 'mobile_390x844', 2))
        b.close()
    json.dump(res, open(f'{RES}/debt_pit_v24_perf_{TAG}.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print(json.dumps(res, ensure_ascii=False))


if __name__ == '__main__':
    main()
