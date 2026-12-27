# BUCKSHOT ROULETTE v3.5.6 — perf probe (works on both the v3.5.5 baseline tree and the v3.5.6 tree)
#   python3 tests/v356_perf.py <root> <out.json> <label>
# Metrics: lobby DCL/load/first-3D-ready · solo table enter→player-turn latency · renderer calls/triangles ·
#          geometry/texture counts · rAF frame time (avg/median/p95) · repeated-round JS heap & GPU-resource leak.
import os, sys, time, json, threading, http.server, socketserver, functools
sys.path.insert(0, '/workspace/.pylibs')
from playwright.sync_api import sync_playwright

ROOT = sys.argv[1] if len(sys.argv) > 1 else '/workspace/bluff-club'
OUT = sys.argv[2] if len(sys.argv) > 2 else '/workspace/bluff-club/tests/results/v356_perf.json'
LABEL = sys.argv[3] if len(sys.argv) > 3 else 'run'
PORT = int(os.environ.get('PORT', '9401'))
CHROME = '/workspace/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell'
ENV = dict(os.environ); ENV['LD_LIBRARY_PATH'] = '/workspace/.local/chrome-deps/usr/lib/x86_64-linux-gnu:' + ENV.get('LD_LIBRARY_PATH', '')
ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist',
        '--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu-watchdog', '--enable-precise-memory-info', '--js-flags=--expose-gc']

class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
socketserver.ThreadingTCPServer.allow_reuse_address = True
httpd = socketserver.ThreadingTCPServer(('127.0.0.1', PORT), functools.partial(Q, directory=ROOT))
threading.Thread(target=httpd.serve_forever, daemon=True).start()
BASE = f'http://127.0.0.1:{PORT}/'

def seed_js(label):
    owned = {'title': ['rookie', 'deadeye'], 'finish': ['gunmetal'], 'crt': ['emerald'], 'mask': ['gas_black'], 'gunmodel': ['base'],
             'cardskin': ['classic'], 'emote': ['basic'], 'itemskin': [], 'theme': []}
    eq = {'title': 'deadeye', 'finish': 'gunmetal', 'crt': 'emerald', 'mask': 'gas_black', 'gunmodel': 'base', 'cardskin': 'classic', 'emote': 'basic', 'itemskin': {}}
    prof = {'nickname': '승민', 'username': 'Singmingee', 'chips': 777777, 'bestChips': 9999, 'streak': 0, 'bestStreak': 0, 'lastDaily': None,
            'lastBailout': 0, 'muted': True, 'wildOn': True, 'difficulty': 'normal', 'pace': 'normal', 'ante': 250, 'tableTier': 'normal',
            'diffCleared': {'easy': True, 'normal': True, 'hard': True}, 'history': [], 'stats': {},
            'lbMe': {'net': 0, 'wins': 0, 'played': 0}, 'bank': 0, 'bankLog': [], 'minigame': {'day': None, 'used': 0},
            'dailyChallenge': {'lastDay': None, 'totalClears': 0, 'lastReward': 0}, 'shop': {'owned': owned, 'equipped': eq},
            'settings': {'autoOpenCrate': True, 'roomTheme': 'basement', 'lightMood': 'tungsten', 'origMode': True},
            'jackpot': {'lastFree': None, 'tickets': {}, 'lossStreak': 0, 'totalSpins': 0, 'totalBet': 0, 'totalWin': 0},
            'combat': {'shots': 0, 'hits': 0, 'selfShots': 0, 'selfBlanks': 0, 'itemUses': {}}, 'updatedAt': 123}
    acc = {'singmingee': {'norm': 'singmingee', 'username': 'Singmingee', 'salt': 'x', 'hash': 'y', 'createdAt': 1, 'updatedAt': 1, 'isAdmin': False, 'profile': prof}}
    return ("localStorage.clear();sessionStorage.clear();"
            "localStorage.setItem('bluffclub.accounts.v1',JSON.stringify(" + json.dumps(acc) + "));"
            "localStorage.setItem('bluffclub.session.v1',JSON.stringify({norm:'singmingee'}));"
            "localStorage.setItem('bluffclub.whatsnew.shown.v1'," + json.dumps(label) + ");"
            "localStorage.setItem('bluffclub.update.dismissed.v1'," + json.dumps(label) + ");"
            "window.__BLUFF_QA__={skippedGlide:true,speed:0.08,dtMax:0.3,noCloudPush:true};"
            "try{window.__rej=[];window.addEventListener('unhandledrejection',e=>window.__rej.push(String(e.reason)));}catch(_){}")

def wait_js(pg, expr, timeout=60, every=0.1, arg=None):
    t0 = time.time()
    while time.time() - t0 < timeout:
        try:
            r = pg.evaluate(expr, arg) if arg is not None else pg.evaluate(expr)
            if r: return r
        except Exception:
            pass
        time.sleep(every)
    return None

def run():
    out = {'label': LABEL, 'root': ROOT}
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=CHROME, env=ENV, args=ARGS)
        ctx = b.new_context(viewport={'width': 1180, 'height': 860}, device_scale_factor=1)
        pg = ctx.new_page(); pg.set_default_timeout(60000)
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
        pg.add_init_script(seed_js(LABEL))
        # ---------- lobby load ----------
        t0 = time.time()
        pg.goto(BASE + '?net=local#/lobby', wait_until='domcontentloaded')
        dcl = pg.evaluate("() => ({ dcl: Math.round(performance.timing.domContentLoadedEventEnd - performance.timing.navigationStart), load: Math.round(performance.timing.loadEventEnd - performance.timing.navigationStart) })")
        home_ready = wait_js(pg, "() => { const s = window.__BS_SCENES__ && window.__BS_SCENES__.at(-1); return !!(s && (s.ready || s.sceneReady)); }", 45, 0.05)
        t_home = round(time.time() - t0, 2)
        out['lobby'] = {'dclMs': dcl.get('dcl'), 'loadMs': dcl.get('load'), 'first3dReadySec': t_home, 'ready': bool(home_ready)}
        # ---------- enter solo table (instant) → first player turn ----------
        t1 = time.time()
        pg.evaluate("() => { window.__BLUFF_QA__.speed = 0.08; location.hash = '#/buckshot?ante=250&diff=normal&instant=1&speed=fast&endless=0'; }")
        ok = wait_js(pg, "() => { const v = window.__bluff.getView(); if (!v || !v.debug) return false; const d = v.debug(); return (d.screen==='buckshot' && d.phase==='player' && !d.busy && !d.drawing && !d.loading && d.shells.length>0) ? true : false; }", 60, 0.05)
        t_enter = round(time.time() - t1, 2)
        wait_js(pg, "() => { const d = window.__bluff.getView().debug(); return !!(d.scene3d && d.scene3d.ready); }", 30, 0.1)
        time.sleep(0.5)
        stats = pg.evaluate("""() => { const s = window.__BS_SCENES__ && window.__BS_SCENES__.at(-1); const r = s && s.renderer; const i = r && r.info ? r.info : null;
            const qa = s && s.qaInfo ? s.qaInfo() : {};
            const gl = r && r.getContext ? r.getContext() : null;
            return { calls: i ? i.render.calls : null, triangles: i ? i.render.triangles : null, geometries: i ? i.memory.geometries : null, textures: i ? i.memory.textures : null,
                     heap: (performance.memory ? performance.memory.usedJSHeapSize : null), programs: i && i.programs ? i.programs.length : null, mem: qa.mem || null }; }""")
        out['solo'] = {'enterToPlayerTurnSec': t_enter, 'ready': bool(ok), 'scene': stats}
        # ---------- rAF frame time (60 frames) ----------
        ft = pg.evaluate("""() => new Promise((res) => { const ds = []; let last = performance.now(); let n = 0;
            function tick(t) { ds.push(t - last); last = t; n++; if (n >= 70) { ds.shift(); ds.sort((a, b) => a - b); const sum = ds.reduce((a, b) => a + b, 0);
              res({ avg: +(sum / ds.length).toFixed(2), median: +ds[Math.floor(ds.length / 2)].toFixed(2), p95: +ds[Math.floor(ds.length * 0.95)].toFixed(2), n: ds.length }); return; }
              requestAnimationFrame(tick); } requestAnimationFrame(tick); })""")
        out['frameMs'] = ft
        # ---------- repeated rounds: GPU resource + JS heap leak ----------
        cycles = []
        for cyc in range(3):
            for rnd in (1, 2, 3):
                pg.evaluate("(n) => { window.__bluff.getView().qaRound(n); }", rnd)
                wait_js(pg, "(n) => { const d = window.__bluff.getView().debug(); return (d.round===n && d.phase==='player' && !d.busy && !d.drawing && !d.loading && d.shells.length>0) ? true : false; }", 45, 0.1, rnd)
            time.sleep(0.3)
            m = pg.evaluate("""() => { try { if (window.gc) window.gc(); } catch (_) {}
                const s = window.__BS_SCENES__ && window.__BS_SCENES__.at(-1); const i = s && s.renderer && s.renderer.info ? s.renderer.info : null;
                return { geometries: i ? i.memory.geometries : null, textures: i ? i.memory.textures : null, calls: i ? i.render.calls : null, triangles: i ? i.render.triangles : null,
                         heap: (performance.memory ? performance.memory.usedJSHeapSize : null), scenes: (window.__BS_SCENES__ || []).length }; }""")
            cycles.append(m)
        out['rounds'] = cycles
        leak = {}
        if cycles and cycles[0].get('geometries') is not None:
            leak = {'geometriesDelta': cycles[-1]['geometries'] - cycles[0]['geometries'], 'texturesDelta': cycles[-1]['textures'] - cycles[0]['textures'],
                    'heapDeltaMB': round((cycles[-1]['heap'] - cycles[0]['heap']) / 1048576, 2) if cycles[-1].get('heap') is not None else None}
        out['leak'] = leak
        out['pageErrors'] = errs[:5]
        ctx.close(); b.close()
    out['time'] = time.strftime('%Y-%m-%d %H:%M:%S')
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    json.dump(out, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print(json.dumps(out, ensure_ascii=False, indent=1))

if __name__ == '__main__':
    run()
