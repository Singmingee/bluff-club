# DEBT PIT v2.4.2 — 전/후 성능 실측 (v2.4.1 baseline ↔ v2.4.2 after 동일 스크립트)
#   usage: DP_ROOT=<repo> python3 tests/debt_pit_v242_perf.py <tag>
#     → tests/results/debt_pit_v242_perf_<tag>.json  (로컬 서버는 각 repo 루트 기준 /debt-pit/)
import os, sys, time, json, threading, http.server, socketserver, functools
sys.path.insert(0, '/workspace/.pylibs')
from playwright.sync_api import sync_playwright

ROOT = os.environ.get('DP_ROOT', '/workspace/bluff-club')
OUTROOT = '/workspace/bluff-club'
PORT = int(os.environ.get('PORT', '9612'))
TAG = sys.argv[1] if len(sys.argv) > 1 else 'run'
CHROME = '/workspace/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell'
ENV = dict(os.environ); ENV['LD_LIBRARY_PATH'] = '/workspace/.local/chrome-deps/usr/lib/x86_64-linux-gnu:' + ENV.get('LD_LIBRARY_PATH', '')
ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist',
        '--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required', '--disable-gpu-watchdog', '--enable-precise-memory-info']


class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def handle(self):
        try: super().handle()
        except Exception: pass


socketserver.ThreadingTCPServer.allow_reuse_address = True
httpd = socketserver.ThreadingTCPServer(('127.0.0.1', PORT), functools.partial(Q, directory=ROOT))
threading.Thread(target=httpd.serve_forever, daemon=True).start()
URL = f'http://127.0.0.1:{PORT}/debt-pit/'


def run(b, w, h, mobile, dsf, label):
    ctx = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=dsf, is_mobile=mobile, has_touch=mobile)
    pg = ctx.new_page(); pg.set_default_timeout(90000)
    errs = []
    pg.on('pageerror', lambda e: errs.append('PE:' + str(e)[:200]))
    t_nav = time.time()
    pg.goto(URL, wait_until='domcontentloaded')
    while time.time() - t_nav < 90:
        try:
            if pg.evaluate("()=>{const d=window.__DP__; if(!d||!d.roomReady()||!d.room()) return false; const s=d.room().state(); return !!(s&&s.ready&&s.props&&s.lazy);}"):
                break
        except Exception:
            pass
        time.sleep(0.05)
    out = {'label': label, 'vp': [w, h], 'navMs': round((time.time() - t_nav) * 1000), 'errs': errs}
    pg.evaluate('''() => { const d=window.__DP__; d.setSpeed(0.05); d.newRun(); d.state().introDone=true; d.enterRoom(); d.renderAll();
        const r=d.room(); r.setAdaptive(false); r.setQuality(0); r.setDprCap(''' + ('1.5' if mobile else '1') + ''');
        d.state().coins=120; d.state().tickets=5; d.renderAll(); d.updateRoomDisplays(); }''')
    time.sleep(0.5)
    out['marks'] = pg.evaluate("()=>window.__DP__.room().marks()")
    m = out['marks']
    out['load'] = {'t0': m.get('t0'), 'core': m.get('coreLoaded', 0) - m.get('t0', 0), 'built': m.get('built', 0) - m.get('t0', 0),
                   'firstFrame': m.get('firstRoomFrame', 0) - m.get('t0', 0), 'props': m.get('propsLoaded', 0) - m.get('t0', 0), 'lazy': m.get('lazyLoaded', 0) - m.get('t0', 0)}
    presets = pg.evaluate("()=>Object.keys(window.__DP__.room().presets)")
    views = {}
    for p in presets:
        v = pg.evaluate("""(p)=>{ const d=window.__DP__; const r=d.room(); r.focus(p); r.jumpTo(p); const q=r.dbgPerf(); return { draws:q.draws, tris:q.tris, falls:0 }; }""", p)
        views[p] = v
    out['views'] = views
    # overview 유휴 스킵 (2초)
    pg.evaluate("()=>{ const r=window.__DP__.room(); r.focus('overview'); r.jumpTo('overview'); }")
    time.sleep(0.8)
    a = pg.evaluate("()=>{ const s=window.__DP__.room().idleStats(); return [s.renders, s.skips]; }")
    time.sleep(2.0)
    b2 = pg.evaluate("()=>{ const s=window.__DP__.room().idleStats(); return [s.renders, s.skips]; }")
    out['idle2s'] = {'renders': b2[0] - a[0], 'skips': b2[1] - a[1]}
    pg.evaluate("()=>{ const r=window.__DP__.room(); r.jumpTo('overview'); }")
    q = pg.evaluate("()=>{ const q=window.__DP__.room().dbgPerf(); return { geo:q.geometries, tex:q.textures, canvasTex:q.canvasTex, prog:q.programs, draws:q.draws, tris:q.tris, mergedDrawer:q.mergedDrawerMeshes }; }")
    out['mem'] = q
    out['heapMB'] = pg.evaluate("()=> performance.memory ? +(performance.memory.usedJSHeapSize/1048576).toFixed(2) : null")
    out['dom'] = pg.evaluate("()=>document.querySelectorAll('*').length")
    out['notes'] = pg.evaluate("()=> Object.keys(window.__DP__.room()).includes('dbgMeshes') ? 'v242' : 'v241'")
    ctx.close()
    return out


def main():
    res = {'tag': TAG, 'root': ROOT, 'views': []}
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=CHROME, args=ARGS, env=ENV)
        res['views'].append(run(b, 1024, 768, False, 1, 'desktop_1024x768'))
        res['views'].append(run(b, 390, 844, True, 2, 'mobile_390x844'))
        b.close()
    os.makedirs(f'{OUTROOT}/tests/results', exist_ok=True)
    json.dump(res, open(f'{OUTROOT}/tests/results/debt_pit_v242_perf_{TAG}.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    for v in res['views']:
        print('===', v['label'], 'nav', v['navMs'], 'ms load', v['load'], 'idle2s', v['idle2s'], 'mem', v['mem'], 'heap', v['heapMB'], 'dom', v['dom'], v['notes'], 'errs', v['errs'][:2])
        for k, x in v['views'].items():
            print(f"   {k:9s} draws={x['draws']:3d} tris={x['tris']:7d}")


if __name__ == '__main__':
    main()
