# BUCKSHOT ROULETTE v3.2.3 — performance probe (before / after / low-tier)
# Measures, on the same SwiftShader harness:
#  · scene load ms (nav → scene ready → playable)
#  · idle frame ms (avg / median / p95 / worst) + time spent inside renderer.render vs JS loop
#  · renderer.info (draw calls · triangles · points · geometries · textures · programs)
#  · scene graph census (meshes · visible meshes · shadow casters · lights · materials · unique geometries)
#  · JS heap after forced GC (CDP)
#  · 3× enter/leave memory flatness (heap · geometries · textures)
# Writes tests/results/v323_perf_<TAG>.json and screenshots for visual before/after comparison.
import os, sys, time, json, threading, http.server, socketserver, functools
from playwright.sync_api import sync_playwright

ROOT = os.environ.get('V323_ROOT', '/workspace/bluff-club'); PORT = int(os.environ.get('PORT', '9263'))
OUT = f'{ROOT}/screenshots/v323'; os.makedirs(OUT, exist_ok=True)
RES = f'{ROOT}/tests/results'; os.makedirs(RES, exist_ok=True)
TAG = os.environ.get('V323_TAG', 'before')
QUALITY = os.environ.get('V323_QUALITY', '')          # '' = natural detection · 'low' / 'balanced' / 'high' forced
STAGES = [x.strip() for x in os.environ.get('V323_STAGES', 'solo1024,home1024,solo390').split(',') if x.strip()]
CHROME = '/workspace/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell'
ENV = dict(os.environ); ENV['LD_LIBRARY_PATH'] = '/workspace/.local/chrome-deps/usr/lib/x86_64-linux-gnu:' + ENV.get('LD_LIBRARY_PATH', '')

class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def handle(self):
        try: super().handle()
        except Exception: pass
socketserver.ThreadingTCPServer.allow_reuse_address = True
httpd = socketserver.ThreadingTCPServer(('127.0.0.1', PORT), functools.partial(Q, directory=ROOT))
threading.Thread(target=httpd.serve_forever, daemon=True).start()
BASE = f'http://127.0.0.1:{PORT}/'

ALL_SLOT_SKIN = {
    'magnifier': 'magnifier_vintage', 'saw': 'saw_rusted', 'phone': 'phone_nokia', 'charge': 'medkit_tactical',
    'jammer': 'jammer_radio', 'drink': 'drink_metal', 'cuffs': 'cuffs_police', 'steal': 'steal_syringe',
    'pill': 'pill_rx', 'invert': 'invert_switchboard', 'remote': 'remote_m57',
}

def seed_js(theme='classic', norm='singmingee', username='Singmingee', nickname='승민', chips=777777, muted=True):
    owned = {'title': ['rookie', 'deadeye'], 'finish': ['gunmetal'], 'crt': ['emerald'], 'mask': [], 'gunmodel': ['base'],
             'cardskin': ['classic', 'vintage', 'anime', 'cyberpunk'], 'emote': ['basic'], 'itemskin': list(ALL_SLOT_SKIN.values())}
    eq = {'title': 'deadeye', 'finish': 'gunmetal', 'crt': 'emerald', 'mask': None, 'gunmodel': 'base', 'cardskin': theme,
          'emote': 'basic', 'itemskin': dict(ALL_SLOT_SKIN)}
    shop = {'owned': owned, 'equipped': eq}
    forced = ''
    if QUALITY:
        forced = "window.__BLUFF_QA__.quality=%s;" % json.dumps(QUALITY)
    return ("""
localStorage.clear();
const prof={ nickname:%s, username:%s, chips:%d, bestChips:9999, streak:0, bestStreak:0, lastDaily:null, lastBailout:0, muted:%s, wildOn:true, difficulty:'normal', pace:'normal', ante:250, tableTier:'normal', history:[], stats:{}, lbMe:{net:0,wins:0,played:0},
 diffCleared:{easy:true,normal:true,hard:true}, bank:0, bankLog:[], minigame:{day:null,used:0}, lastRoomPass:'', dailyChallenge:{lastDay:null,totalClears:0,lastReward:0},
 shop:%s, updatedAt:Date.now() };
localStorage.setItem('bluffclub.accounts.v1', JSON.stringify({ [%s]:{ norm:%s, username:%s, salt:'x', hash:'y', createdAt:1, updatedAt:1, profile:prof } }));
localStorage.setItem('bluffclub.session.v1', JSON.stringify({ norm:%s }));
localStorage.setItem('bluffclub.whatsnew.shown.v1','v3.2.2');
localStorage.setItem('bluffclub.update.dismissed.v1','v3.2.2');
window.__BLUFF_QA__={skippedGlide:true, speed:1, dtMax:0.3, noCloudPush:true};
%s
""" % (json.dumps(nickname), json.dumps(username), chips, 'true' if muted else 'false', json.dumps(shop), json.dumps(norm), json.dumps(norm), json.dumps(username), json.dumps(norm), forced))

CHROME_ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist',
               '--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info']

def pywait(pg, expr, timeout=60.0, every=0.08, arg=None):
    t0 = time.time(); last = None
    while time.time() - t0 < timeout:
        try:
            last = pg.evaluate(expr, arg) if arg is not None else pg.evaluate(expr)
            if last: return last
        except Exception as e:
            last = 'ERR ' + str(e)[:140]
        time.sleep(every)
    return None

def newpage(ctx, label, errs, w=1024, h=768):
    pg = ctx.new_page(); pg.set_default_timeout(30000)
    pg.set_viewport_size({'width': w, 'height': h})
    pg.on('pageerror', lambda e: (errs.append(f'[{label}] PAGEERR ' + str(e)[:240]), print(' !!', label, 'PAGEERR', str(e)[:240], flush=True)) if 'WebGL' not in str(e) else None)
    pg.on('console', lambda m: (errs.append(f'[{label}] CON ' + m.text[:180]), print(' !!', label, 'CON', m.text[:180], flush=True)) if (m.type == 'error' and 'WebGL context' not in m.text and 'Failed to load resource' not in m.text) else None)
    pg.add_init_script(seed_js())
    return pg

# page-side probe: renderer.info + scene census + profile + heap
PROBE_JS = """() => {
  const s = window.__BS_SCENES__ && window.__BS_SCENES__.at(-1);
  if (!s || !s.renderer || !s.scene) return null;
  const r = s.renderer, info = r.info;
  let meshes = 0, visMeshes = 0, casters = 0, lights = 0, lightTypes = {}, mats = new Set(), geos = new Set(), texs = new Set(), sprites = 0, skinned = 0, tris = 0;
  s.scene.traverse(o => {
    if (o.isLight) { lights++; lightTypes[o.type] = (lightTypes[o.type] || 0) + 1; }
    if (o.isSprite) sprites++;
    if (o.isSkinnedMesh) skinned++;
    if (o.isMesh) {
      meshes++; if (o.visible) visMeshes++;
      if (o.castShadow) casters++;
      if (o.geometry) { geos.add(o.geometry); if (o.geometry.index) tris += o.geometry.index.count / 3; else if (o.geometry.attributes.position) tris += o.geometry.attributes.position.count / 3; }
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of ms) if (m) { mats.add(m); for (const k of ['map','emissiveMap','normalMap','roughnessMap','metalnessMap','aoMap','alphaMap','bumpMap','specularMap']) if (m[k]) texs.add(m[k]); }
    }
  });
  const profile = (typeof s.qualityProfile === 'string') ? s.qualityProfile : (s._quality ? s._quality.id : (window.__BLUFF_PERF__ ? window.__BLUFF_PERF__.profile : null));
  return {
    mode: s.mode, profile,
    dpr: +r.getPixelRatio().toFixed(2), canvasW: r.domElement.width, canvasH: r.domElement.height, drawingBuffer: [r.getContext().drawingBufferWidth, r.getContext().drawingBufferHeight],
    calls: info.render.calls, triangles: info.render.triangles, points: info.render.points, lines: info.render.lines,
    geometries: info.memory.geometries, textures: info.memory.textures, programs: info.programs ? info.programs.length : null,
    census: { meshes, visMeshes, casters, lights, lightTypes, mats: mats.size, geos: geos.size, texs: texs.size, sprites, skinned, sceneTris: Math.round(tris) },
    heapMB: (performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(2) : null),
    res: (() => { const e = performance.getEntriesByType('resource'); let bytes = 0; for (const x of e) bytes += (x.decodedBodySize || x.transferSize || 0); return { n: e.length, MB: +(bytes / 1048576).toFixed(1) }; })(),
  };
}"""

# page-side frame sampler: N rAF intervals, plus how much of each frame renderer.render() itself took (wrap once)
SAMPLE_JS = """(n) => new Promise((res) => {
  const s = window.__BS_SCENES__ && window.__BS_SCENES__.at(-1);
  if (!s || !s.renderer) { res(null); return; }
  const r = s.renderer;
  if (!r.__perfWrapped) {
    const orig = r.render.bind(r);
    r.__perfRenderMs = 0; r.__perfRenderN = 0;
    r.render = function (a, b) { const t0 = performance.now(); const out = orig(a, b); r.__perfRenderMs += performance.now() - t0; r.__perfRenderN++; return out; };
    r.__perfWrapped = true;
  }
  if (s && s._loop && !s.__perfLoopWrapped) {
    const origLoop = s._loop.bind(s);
    s.__perfLoopMs = 0; s.__perfLoopN = 0;
    s._loop = function () { const t0 = performance.now(); const out = origLoop(); s.__perfLoopMs += performance.now() - t0; s.__perfLoopN++; return out; };
    s.__perfLoopWrapped = true;
  }
  const arr = []; const rms = []; const lms = []; const calls = []; let last = performance.now(); let cnt = 0;
  r.__perfRenderMs = 0; r.__perfRenderN = 0; if (s) { s.__perfLoopMs = 0; s.__perfLoopN = 0; }
  const tick = () => {
    const now = performance.now();
    arr.push(+(now - last).toFixed(1)); last = now;
    if (r.__perfRenderN > 0) { rms.push(+(r.__perfRenderMs / r.__perfRenderN).toFixed(1)); r.__perfRenderMs = 0; r.__perfRenderN = 0; }
    if (s && s.__perfLoopN > 0) { lms.push(+(s.__perfLoopMs / s.__perfLoopN).toFixed(1)); s.__perfLoopMs = 0; s.__perfLoopN = 0; }
    if (r.info && r.info.render) calls.push(r.info.render.calls);
    cnt++;
    if (cnt < n) requestAnimationFrame(tick);
    else {
      const sorted = arr.slice(1).sort((a, b) => a - b);
      const m = (q) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))] || 0;
      const avg = +(sorted.reduce((a, b) => a + b, 0) / Math.max(1, sorted.length)).toFixed(1);
      const rAvg = rms.length ? +(rms.slice(1).reduce((a, b) => a + b, 0) / Math.max(1, rms.length - 1)).toFixed(1) : null;
      const lAvg = lms.length ? +(lms.slice(1).reduce((a, b) => a + b, 0) / Math.max(1, lms.length - 1)).toFixed(1) : null;
      const cs = calls.slice(1); const cAvg = cs.length ? +(cs.reduce((a, b) => a + b, 0) / cs.length).toFixed(1) : null; const cMax = cs.length ? Math.max(...cs) : null;
      res({ n: sorted.length, avg, median: +m(0.5).toFixed(1), p95: +m(0.95).toFixed(1), worst: sorted[sorted.length - 1] || 0,
            renderAvg: rAvg, loopJsAvg: lAvg, callsAvg: cAvg, callsMax: cMax, frames: sorted.slice(0, 24) });
    }
  };
  requestAnimationFrame(tick);
})"""

def gc_cdp(cdp):
    try: cdp.send('HeapProfiler.collectGarbage')
    except Exception: pass

def measure_solo(b, name, w, h, do_shot=True, nav_hash='?net=local#/buckshot?ante=250&instant=1'):
    print(f'== {name} solo {w}x{h} ==', flush=True)
    ctx = b.new_context(viewport={'width': w, 'height': h})
    cdp = ctx.new_cdp_session(ctx.new_page()) if False else None
    errs = []
    pg = newpage(ctx, name, errs, w, h)
    cdp = ctx.new_cdp_session(pg)
    pg.add_init_script("window.__t_nav = performance.now(); window.addEventListener('load', () => { window.__t_load = performance.now(); });")
    t0 = time.time()
    pg.goto(BASE + nav_hash, wait_until='domcontentloaded')
    rdy = pywait(pg, "() => { const v=window.__bluff.getView(); if(!v||!v.debug) return null; const d=v.debug(); return (d.scene3d && d.scene3d.ready) ? true : null; }", 120, 0.1)
    t_ready = time.time() - t0
    if not rdy:
        print(' !! scene not ready', flush=True); pg.close(); ctx.close(); return None
    # finish the first supply so the table lands in quiet play phase
    for _ in range(160):
        d = pg.evaluate("() => { const d=window.__bluff.getView().debug(); const el=document.querySelector('#bs3dSubtitle'); return { phase:d.phase, turn:d.turn, busy:d.busy, drawing:d.drawing, loading:d.loading, shells:d.shells.length, hint:!!(el && el.classList.contains('show') && el.classList.contains('crate-hint')) }; }")
        if d['hint']: pg.evaluate("() => { const el=document.querySelector('#bs3dSubtitle.crate-hint'); if (el) el.click(); }")
        if d['phase'] == 'player' and d['turn'] == 'player' and not d['busy'] and not d['drawing'] and not d['loading'] and d['shells'] > 0: break
        time.sleep(0.15)
    t_playable = time.time() - t0
    # deterministic rich table for the identical before/after screenshot (same state as v3.1/v3.2 shots)
    pg.evaluate("() => window.__bluff.getView().qaState({ round:2, maxHp:4, hp:{player:3,dealer:2}, phase:'player', turn:'player', busy:false, tension:false, shells:['L','B','L','B'], remaining:{live:2,blank:2}, comp:{live:2,blank:2}, items:{magnifier:1,saw:1,drink:1,charge:1}, itemSlots:['magnifier','saw','drink','charge',null,null,null,null], oppItems:{cuffs:1,phone:1}, oppSlots:['cuffs','phone',null,null,null,null,null,null] })")
    time.sleep(1.2)
    gc_cdp(cdp); time.sleep(0.25)
    info = pg.evaluate(PROBE_JS)
    # idle frame sample
    fr = pg.evaluate(SAMPLE_JS, int(os.environ.get('V323_FRAMES', '14')))
    gc_cdp(cdp); time.sleep(0.2)
    info2 = pg.evaluate(PROBE_JS)
    rec = {'tag': TAG, 'stage': name, 'viewport': [w, h], 't_scene_ready_s': round(t_ready, 2), 't_playable_s': round(t_playable, 2),
           'info': info, 'info_after': info2, 'frames': fr, 'errors': errs[:5]}
    if do_shot:
        nm = name if not QUALITY else ('low_tier' if name == 'solo' else f'{name}_low_tier')
        path = f'{OUT}/v323_{TAG}_{nm}.png'
        try: pg.screenshot(path=path, timeout=60000)
        except Exception as e: print(' shot err', e, flush=True)
        rec['shot'] = path
    print('  ->', json.dumps({'ready_s': rec['t_scene_ready_s'], 'playable_s': rec['t_playable_s'],
          'dpr': info['dpr'], 'profile': info['profile'], 'calls': info['calls'], 'tris': info['triangles'], 'geos': info['geometries'], 'texs': info['textures'], 'progs': info['programs'],
          'census': info['census'], 'heapMB': info['heapMB'], 'res': info['res'],
          'frame': fr and {k: fr[k] for k in ('avg', 'median', 'p95', 'worst', 'renderAvg', 'loopJsAvg', 'callsAvg', 'callsMax')}}, ensure_ascii=False), flush=True)
    pg.close(); ctx.close()
    return rec

def measure_home(b, name, w, h):
    print(f'== {name} home {w}x{h} ==', flush=True)
    ctx = b.new_context(viewport={'width': w, 'height': h}); errs = []
    pg = newpage(ctx, name, errs, w, h); cdp = ctx.new_cdp_session(pg)
    t0 = time.time()
    pg.goto(BASE + '?net=local#/lobby', wait_until='domcontentloaded')
    rdy = pywait(pg, "() => { const s=window.__BS_SCENES__.at(-1); return (s && s.ready && s.mode==='home') ? true : null; }", 120, 0.1)
    t_ready = time.time() - t0
    if not rdy: print(' !! home scene not ready', flush=True); pg.close(); ctx.close(); return None
    time.sleep(1.0)
    gc_cdp(cdp); time.sleep(0.2)
    info = pg.evaluate(PROBE_JS)
    fr = pg.evaluate(SAMPLE_JS, int(os.environ.get('V323_FRAMES', '14')))
    rec = {'tag': TAG, 'stage': name, 'viewport': [w, h], 't_scene_ready_s': round(t_ready, 2), 'info': info, 'frames': fr, 'errors': errs[:5]}
    path = f'{OUT}/v323_{TAG}_{name}.png'
    try: pg.screenshot(path=path, timeout=60000); rec['shot'] = path
    except Exception as e: print(' shot err', e, flush=True)
    print('  ->', json.dumps({'ready_s': rec['t_scene_ready_s'], 'dpr': info['dpr'], 'profile': info['profile'], 'calls': info['calls'], 'tris': info['triangles'],
          'geos': info['geometries'], 'texs': info['textures'], 'heapMB': info['heapMB'], 'frame': fr and {k: fr[k] for k in ('avg', 'median', 'p95', 'worst', 'renderAvg', 'loopJsAvg', 'callsAvg', 'callsMax')}}, ensure_ascii=False), flush=True)
    pg.close(); ctx.close()
    return rec

def measure_cycles(b, name):
    """enter solo → dispose → lobby ×3: heap & GPU counters after forced GC (leak flatness)."""
    print(f'== {name} 3× enter/leave leak ==', flush=True)
    ctx = b.new_context(viewport={'width': 1024, 'height': 768}); errs = []
    pg = newpage(ctx, name, errs); cdp = ctx.new_cdp_session(pg)
    pg.goto(BASE + '?net=local#/lobby', wait_until='domcontentloaded')
    pywait(pg, "() => { const s=window.__BS_SCENES__.at(-1); return (s && s.ready && s.mode==='home') ? true : null; }", 120, 0.1)
    time.sleep(0.8)
    out = []; t_start = time.time()
    for k in range(int(os.environ.get('V323_CYCLES', '3'))):
        pg.evaluate("() => { location.hash = '#/buckshot?ante=250&instant=1'; }")
        time.sleep(0.25)
        pywait(pg, "() => { const v=window.__bluff.getView(); if(!v||!v.debug) return null; const d=v.debug(); return (d.scene3d && d.scene3d.ready && d.scene3d.mode==='solo') ? true : null; }", 120, 0.12)
        time.sleep(1.6)
        gc_cdp(cdp); time.sleep(0.25)
        a = pg.evaluate(PROBE_JS)
        # leave the 3D match to a light DOM-only screen (shop) → solo scene disposed; fast enough for 3 cycles under SwiftShader
        pg.evaluate("() => { location.hash = '#/shop'; }")
        pywait(pg, "() => (window.__BS_SCENES__ || []).length === 0 ? true : null", 15, 0.08)
        time.sleep(1.2)
        gc_cdp(cdp); time.sleep(0.25)
        h = pg.evaluate("() => ({ heapMB: performance.memory ? +(performance.memory.usedJSHeapSize/1048576).toFixed(2) : null, scenes: (window.__BS_SCENES__||[]).length, canvases: document.querySelectorAll('canvas.bs3d-canvas').length })")
        out.append({'cycle': k + 1, 'solo': {'heapMB': a['heapMB'], 'geos': a['geometries'], 'texs': a['textures'], 'calls': a['calls'], 'programs': a['programs']}, 'afterLeave': h, 't_s': round(time.time() - t_start, 1)})
        print('  cycle', k + 1, json.dumps(out[-1]), flush=True)
        try: json.dump({'tag': TAG, 'stage': name, 'cycles': out, 'errors': errs[:5]}, open(f'{RES}/v323_perf_{TAG}_cycles.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        except Exception: pass
    pg.close(); ctx.close()
    return {'tag': TAG, 'stage': name, 'cycles': out, 'errors': errs[:5]}

ALL = {'tag': TAG, 'quality_env': QUALITY, 'stages': {}}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, args=CHROME_ARGS, env=ENV)
    for st in STAGES:
        if st == 'solo1024':
            ALL['stages'][st] = measure_solo(b, 'solo', 1024, 768, do_shot=True)
        elif st == 'solo390':
            ALL['stages'][st] = measure_solo(b, 'solo390', 390, 844, do_shot=True)
        elif st == 'solo360':
            ALL['stages'][st] = measure_solo(b, 'solo360', 360, 780, do_shot=False)
        elif st == 'solo844x390':
            ALL['stages'][st] = measure_solo(b, 'solo844x390', 844, 390, do_shot=False)
        elif st == 'home1024':
            ALL['stages'][st] = measure_home(b, 'home', 1024, 768)
        elif st == 'home390':
            ALL['stages'][st] = measure_home(b, 'home390', 390, 844)
        elif st == 'cycles':
            ALL['stages'][st] = measure_cycles(b, 'cycles')
    b.close()

suffix = ('_' + QUALITY) if QUALITY else ''
path = f'{RES}/v323_perf_{TAG}{suffix}.json'
prev = {}
try: prev = json.load(open(path, encoding='utf-8'))
except Exception: pass
if prev.get('tag') == TAG:
    prev.setdefault('stages', {}).update(ALL['stages'])
    ALL = prev
json.dump(ALL, open(path, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('WROTE', path, flush=True)
