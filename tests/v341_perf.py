# BUCKSHOT ROULETTE v3.4.1 — performance probe (Before v3.4 / After v3.4.1)
# Stages (V341_STAGES comma list):
#   load       : initial lobby load (requests, bytes, DOMContentLoaded, first 3D frame, resource list)
#   lobby      : 4 room themes frame timing (basement/warehouse/bunker/wine_cellar)
#   solo       : solo 3D in-game frame timing (basement / warehouse)
#   jackpot    : #/jackpot idle + spinning frame timing
#   collection : #/collection idle + drag/rotate frame timing
#   shop       : #/shop titles 36 tab scroll frame timing at 360x780 / 390x844 / 1024x768
#   leak       : home → jackpot → collection → shop → solo → home ×3 (heap · WebGL contexts · DOM nodes · three memory)
# Quality forced via V341_QUALITY ('low' / 'high' ; empty = natural balanced on SwiftShader).
import os, sys, time, json, threading, http.server, socketserver, functools
from playwright.sync_api import sync_playwright

ROOT = os.environ.get('V341_ROOT', '/workspace/bluff-club')
PORT = int(os.environ.get('PORT', '9341'))
OUT = f'{ROOT}/screenshots/v341'; os.makedirs(OUT, exist_ok=True)
RES = f'{ROOT}/tests/results'; os.makedirs(RES, exist_ok=True)
TAG = os.environ.get('V341_TAG', 'before')
QUALITY = os.environ.get('V341_QUALITY', '')
STAGES = [x.strip() for x in os.environ.get('V341_STAGES', 'load,lobby,solo,jackpot,collection,shop,leak').split(',') if x.strip()]
FRAMES = int(os.environ.get('V341_FRAMES', '16'))
CYCLES = int(os.environ.get('V341_CYCLES', '3'))
CHROME = '/workspace/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell'
ENV = dict(os.environ); ENV['LD_LIBRARY_PATH'] = '/workspace/.local/chrome-deps/usr/lib/x86_64-linux-gnu:' + ENV.get('LD_LIBRARY_PATH', '')
CHROME_ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist',
               '--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info', '--disable-gpu-watchdog']

class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def handle(self):
        try: super().handle()
        except Exception: pass
socketserver.ThreadingTCPServer.allow_reuse_address = True
httpd = socketserver.ThreadingTCPServer(('127.0.0.1', PORT), functools.partial(Q, directory=ROOT))
threading.Thread(target=httpd.serve_forever, daemon=True).start()
BASE = f'http://127.0.0.1:{PORT}/'

GL_TRACK_JS = """
window.__V341_GL__ = { created: 0, lost: 0 };
try {
  const _gc = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...args) {
    const ctx = _gc.call(this, type, ...args);
    if (ctx && /webgl/i.test(String(type))) {
      window.__V341_GL__.created++;
      this.addEventListener('webglcontextlost', () => { window.__V341_GL__.lost++; });
    }
    return ctx;
  };
} catch (_) {}
window.__V341_T0__ = performance.now();
"""

def seed_js(settings=None, chips=777777, muted=True):
    owned = {'title': ['rookie', 'deadeye', 'jx_777', 'ch_volley', 'legend'], 'finish': ['gunmetal', 'gold'], 'crt': ['emerald'],
             'mask': ['gas_black', 'hannya'], 'gunmodel': ['base', 'tactical_pump'], 'cardskin': ['classic'], 'emote': ['basic'],
             'itemskin': ['pill_rx', 'saw_rusted'], 'theme': ['fluorescent', 'bloodmoon', 'warehouse', 'bunker', 'wine_cellar']}
    eq = {'title': 'deadeye', 'finish': 'gunmetal', 'crt': 'emerald', 'mask': 'gas_black', 'gunmodel': 'tactical_pump',
          'cardskin': 'classic', 'emote': 'basic', 'itemskin': {'saw': 'saw_rusted'}}
    shop = {'owned': owned, 'equipped': eq}
    st = {'autoOpenCrate': False, 'roomTheme': 'basement', 'lightMood': 'tungsten'}
    if settings: st.update(settings)
    jp = {'lastFree': None, 'tickets': {'spin': 1, 'skin': 1, 'discount': 1, 'minigame': 1}, 'lossStreak': 0, 'totalSpins': 0, 'bestWin': 0, 'lastResult': None}
    prof = {'nickname': '승민', 'username': 'Singmingee', 'chips': chips, 'bestChips': 9999, 'streak': 0, 'bestStreak': 0, 'lastDaily': None,
            'lastBailout': 0, 'muted': muted, 'wildOn': True, 'difficulty': 'normal', 'pace': 'normal', 'ante': 250, 'tableTier': 'normal',
            'diffCleared': {'easy': True, 'normal': True, 'hard': True}, 'history': [], 'stats': {}, 'lbMe': {'net': 0, 'wins': 0, 'played': 0},
            'bank': 0, 'bankLog': [], 'minigame': {'day': None, 'used': 0}, 'lastRoomPass': '',
            'dailyChallenge': {'lastDay': None, 'totalClears': 0, 'lastReward': 0}, 'shop': shop, 'settings': st, 'jackpot': jp, 'updatedAt': 123}
    acc = {'singmingee': {'norm': 'singmingee', 'username': 'Singmingee', 'salt': 'x', 'hash': 'y', 'createdAt': 1, 'updatedAt': 1, 'isAdmin': False, 'profile': prof}}
    forced = ("window.__BLUFF_QA__.quality = %s;" % json.dumps(QUALITY)) if QUALITY else ''
    return ("localStorage.clear();sessionStorage.clear();"
            "localStorage.setItem('bluffclub.accounts.v1',JSON.stringify(" + json.dumps(acc) + "));"
            "localStorage.setItem('bluffclub.session.v1',JSON.stringify({norm:'singmingee'}));"
            "localStorage.setItem('bluffclub.whatsnew.shown.v1','v3.4');"
            "localStorage.setItem('bluffclub.update.dismissed.v1','v3.4');"
            + GL_TRACK_JS +
            "window.__BLUFF_QA__={skippedGlide:true,speed:1,dtMax:0.3,noCloudPush:true};" + forced)

def new_page(ctx, label, errs, w=1024, h=768):
    pg = ctx.new_page(); pg.set_default_timeout(45000)
    pg.on('pageerror', lambda e: (errs.append(f'[{label}] PAGEERR ' + str(e)[:240]), print(' !!', label, 'PAGEERR', str(e)[:240], flush=True)) if 'WebGL' not in str(e) else None)
    pg.on('console', lambda m: (errs.append(f'[{label}] CON ' + m.text[:180]), print(' !!', label, 'CON', m.text[:180], flush=True)) if (m.type == 'error' and 'WebGL context' not in m.text and 'Failed to load resource' not in m.text) else None)
    return pg

def pywait(pg, expr, timeout=90.0, every=0.1, arg=None):
    t0 = time.time(); last = None
    while time.time() - t0 < timeout:
        try:
            last = pg.evaluate(expr, arg) if arg is not None else pg.evaluate(expr)
            if last: return last
        except Exception as e:
            last = 'ERR ' + str(e)[:140]
        time.sleep(every)
    return last

def gc_cdp(cdp):
    try: cdp.send('HeapProfiler.collectGarbage')
    except Exception: pass

# ---------------- page-side probes ----------------
PROBE_JS = """(mode) => {
  let r = null, s = null, extra = {};
  if (mode === 'scene') { s = window.__BS_SCENES__ && window.__BS_SCENES__.at(-1); r = s && s.renderer; }
  else if (mode === 'jackpot') { s = window.__JP_SCENE__; r = s && s.renderer; }
  else if (mode === 'collection') { s = window.__COL_SCENE__; r = s && s.renderer; }
  if (!r || !s || !s.scene) return null;
  const info = r.info;
  let meshes = 0, visMeshes = 0, lights = 0, mats = new Set(), geos = new Set(), texs = new Set(), tris = 0;
  s.scene.traverse(o => {
    if (o.isLight) lights++;
    if (o.isMesh) {
      meshes++; if (o.visible) visMeshes++;
      if (o.geometry) { geos.add(o.geometry); if (o.geometry.index) tris += o.geometry.index.count / 3; else if (o.geometry.attributes && o.geometry.attributes.position) tris += o.geometry.attributes.position.count / 3; }
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of ms) if (m) { mats.add(m); for (const k of ['map','emissiveMap','normalMap','roughnessMap','metalnessMap','aoMap','alphaMap','bumpMap','specularMap']) if (m[k]) texs.add(m[k]); }
    }
  });
  return {
    mode: s.mode || mode, profile: (window.__BLUFF_PERF__ && window.__BLUFF_PERF__.profile) || null,
    dpr: +r.getPixelRatio().toFixed(2), canvas: [r.domElement.width, r.domElement.height],
    calls: info.render.calls, triangles: info.render.triangles,
    geometries: info.memory.geometries, textures: info.memory.textures, programs: info.programs ? info.programs.length : null,
    census: { meshes, visMeshes, lights, mats: mats.size, geos: geos.size, texs: texs.size, sceneTris: Math.round(tris) },
    room: (s.qaInfo ? (function(){ try { return s.qaInfo().room; } catch(_) { return null; } })() : null),
    heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(2) : null,
  };
}"""

SAMPLE_JS = """([n, mode]) => new Promise((res) => {
  let s = null, r = null;
  if (mode === 'scene') { s = window.__BS_SCENES__ && window.__BS_SCENES__.at(-1); r = s && s.renderer; }
  else if (mode === 'jackpot') { s = window.__JP_SCENE__; r = s && s.renderer; }
  else if (mode === 'collection') { s = window.__COL_SCENE__; r = s && s.renderer; }
  if (r && !r.__v341w) {
    const orig = r.render.bind(r);
    r.__v341Ms = 0; r.__v341N = 0;
    r.render = function (a, b) { const t0 = performance.now(); const out = orig(a, b); r.__v341Ms += performance.now() - t0; r.__v341N++; return out; };
    r.__v341w = true;
  }
  const arr = [], rms = [], calls = [];
  let last = performance.now(), cnt = 0;
  if (r) { r.__v341Ms = 0; r.__v341N = 0; }
  const tick = () => {
    const now = performance.now();
    if (cnt > 0) arr.push(+(now - last).toFixed(1));
    last = now;
    if (r && r.__v341N > 0) { rms.push(+(r.__v341Ms / r.__v341N).toFixed(1)); r.__v341Ms = 0; r.__v341N = 0; calls.push(r.info.render.calls); }
    cnt++;
    if (cnt < n) requestAnimationFrame(tick);
    else {
      const sorted = arr.slice().sort((a, b) => a - b);
      const m = (q) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))] || 0;
      const avg = sorted.length ? +(sorted.reduce((a, b) => a + b, 0) / sorted.length).toFixed(1) : 0;
      const rAvg = rms.length ? +(rms.reduce((a, b) => a + b, 0) / rms.length).toFixed(1) : null;
      const cs = calls.length ? Math.max(...calls) : null;
      res({ n: sorted.length, avg, median: +m(0.5).toFixed(1), p95: +m(0.95).toFixed(1), worst: sorted[sorted.length - 1] || 0,
            renderAvg: rAvg, callsMax: cs });
    }
  };
  requestAnimationFrame(tick);
})"""

DRAG_SAMPLE_JS = """(n) => new Promise((res) => {
  const host = document.querySelector('#colCanvasHost') || document.querySelector('.col-canvas-host') || document.querySelector('.col-stage');
  if (!host) { res(null); return; }
  let x = 200;
  const down = new PointerEvent('pointerdown', { clientX: x, clientY: 200, bubbles: true, pointerId: 1 });
  host.dispatchEvent(down);
  const arr = []; let last = performance.now(), cnt = 0;
  const tick = () => {
    const now = performance.now();
    if (cnt > 0) arr.push(+(now - last).toFixed(1));
    last = now;
    x += 7;
    window.dispatchEvent(new PointerEvent('pointermove', { clientX: x, clientY: 200, bubbles: true, pointerId: 1 }));
    cnt++;
    if (cnt < n) requestAnimationFrame(tick);
    else {
      window.dispatchEvent(new PointerEvent('pointerup', { clientX: x, clientY: 200, bubbles: true, pointerId: 1 }));
      const sorted = arr.slice().sort((a, b) => a - b);
      const m = (q) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))] || 0;
      const avg = sorted.length ? +(sorted.reduce((a, b) => a + b, 0) / sorted.length).toFixed(1) : 0;
      res({ n: sorted.length, avg, median: +m(0.5).toFixed(1), p95: +m(0.95).toFixed(1), worst: sorted[sorted.length - 1] || 0 });
    }
  };
  requestAnimationFrame(tick);
})"""

SCROLL_SAMPLE_JS = """(n) => new Promise((res) => {
  const sc = document.scrollingElement || document.documentElement;
  const max = Math.max(0, sc.scrollHeight - window.innerHeight);
  let dir = 1, pos = 0;
  if (max < 20) { res({ n: 0, note: 'no-scroll', scrollHeight: sc.scrollHeight }); return; }
  const arr = []; let last = performance.now(), cnt = 0;
  const tick = () => {
    const now = performance.now();
    if (cnt > 0) arr.push(+(now - last).toFixed(1));
    last = now;
    pos += dir * Math.max(24, Math.round(max / 30));
    if (pos >= max) { pos = max; dir = -1; }
    if (pos <= 0) { pos = 0; dir = 1; }
    sc.scrollTop = pos; window.scrollTo(0, pos);
    cnt++;
    if (cnt < n) requestAnimationFrame(tick);
    else {
      const sorted = arr.slice().sort((a, b) => a - b);
      const m = (q) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))] || 0;
      const avg = sorted.length ? +(sorted.reduce((a, b) => a + b, 0) / sorted.length).toFixed(1) : 0;
      res({ n: sorted.length, avg, median: +m(0.5).toFixed(1), p95: +m(0.95).toFixed(1), worst: sorted[sorted.length - 1] || 0, scrollHeight: sc.scrollHeight });
    }
  };
  requestAnimationFrame(tick);
})"""

RES_JS = """() => {
  const e = performance.getEntriesByType('resource');
  let bytes = 0; const items = []; const byExt = {};
  for (const x of e) {
    const sz = x.decodedBodySize || x.transferSize || 0; bytes += sz;
    let p = ''; try { p = new URL(x.name).pathname; } catch (_) { p = x.name; }
    const ext = (p.match(/\\.(glb|webp|png|jpg|svg|mp3|woff2|js|css|json)(\\?|$)/i) || [,'other'])[1].toLowerCase();
    byExt[ext] = byExt[ext] || { n: 0, bytes: 0 }; byExt[ext].n++; byExt[ext].bytes += sz;
    items.push({ p, kb: Math.round(sz / 1024) });
  }
  const nav = performance.getEntriesByType('navigation')[0] || {};
  return { n: e.length, MB: +(bytes / 1048576).toFixed(2), byExt, big: items.filter(x => x.kb >= 100).sort((a, b) => b.kb - a.kb).slice(0, 40),
           titles: items.filter(x => /assets\\/titles\\//.test(x.p)).length, titlesKB: items.filter(x => /assets\\/titles\\//.test(x.p)).reduce((a, b) => a + b.kb, 0),
           dcl: nav.domContentLoadedEventEnd ? Math.round(nav.domContentLoadedEventEnd) : null, load: nav.loadEventEnd ? Math.round(nav.loadEventEnd) : null };
}"""

def fmt_fr(fr):
    if not fr: return None
    return {k: fr.get(k) for k in ('n', 'avg', 'median', 'p95', 'worst', 'renderAvg', 'callsMax') if k in fr}

# ---------------- stages ----------------
def stage_load(b):
    print('== load: initial lobby ==', flush=True)
    ctx = b.new_context(viewport={'width': 1024, 'height': 768}, device_scale_factor=1)
    errs = []; pg = new_page(ctx, 'load', errs)
    pg.add_init_script(seed_js())
    pg.add_init_script("window.addEventListener('DOMContentLoaded', () => { window.__V341_DCL__ = performance.now(); });")
    t0 = time.time()
    pg.goto(BASE + '?net=local#/lobby', wait_until='domcontentloaded')
    t_dcl = time.time() - t0
    rdy = pywait(pg, "() => { const s=window.__BS_SCENES__ && window.__BS_SCENES__.at(-1); return (s && s.ready && s.mode==='home') ? true : null; }", 90, 0.08)
    t_ready = time.time() - t0
    first = None
    if rdy:
        first = pg.evaluate("() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(Math.round(performance.now())))))")
    t_hub = pywait(pg, "() => (document.body.dataset.screen==='lobby' && !!document.querySelector('#hubPlay')) ? performance.now() : null", 20, 0.05)
    time.sleep(0.8)
    res = pg.evaluate(RES_JS)
    rec = {'tag': TAG, 'quality': QUALITY or 'balanced', 't_dcl_s': round(t_dcl, 2), 't_hub_s': round(t_hub / 1000, 2) if isinstance(t_hub, (int, float)) else None,
           't_scene_ready_s': round(t_ready, 2), 'first_frame_ms': first, 'resources': res, 'errors': errs[:5]}
    print('  ->', json.dumps({k: rec[k] for k in ('t_dcl_s', 't_hub_s', 't_scene_ready_s', 'first_frame_ms')}, ensure_ascii=False),
          'res n=', res['n'], 'MB=', res['MB'], 'dcl=', res['dcl'], 'titles=', res['titles'], flush=True)
    print('   byExt', json.dumps(res['byExt']), flush=True)
    pg.close(); ctx.close()
    return rec

def stage_lobby(b):
    out = {}
    for room in ['basement', 'warehouse', 'bunker', 'wine_cellar']:
        print(f'== lobby room {room} (q={QUALITY or "natural"}) ==', flush=True)
        ctx = b.new_context(viewport={'width': 1024, 'height': 768}, device_scale_factor=1)
        errs = []; pg = new_page(ctx, 'lobby_' + room, errs)
        pg.add_init_script(seed_js(settings={'roomTheme': room, 'lightMood': 'tungsten'}))
        t0 = time.time()
        pg.goto(BASE + '?net=local#/lobby', wait_until='domcontentloaded')
        rdy = pywait(pg, "() => { const s=window.__BS_SCENES__ && window.__BS_SCENES__.at(-1); return (s && s.ready && s.mode==='home') ? true : null; }", 90, 0.1)
        t_ready = time.time() - t0
        if not rdy:
            print('  !! home scene not ready', flush=True); pg.close(); ctx.close(); out[room] = {'error': 'not-ready', 'errors': errs[:5]}; continue
        if room != 'basement':
            pywait(pg, "(r) => { const s=window.__BS_SCENES__.at(-1); const q=s.qaInfo(); return (q.room && (q.room.active===r || q.room.fallback)) ? true : null; }", 30, 0.1, arg=room)
        time.sleep(0.9)
        info = pg.evaluate(PROBE_JS, 'scene')
        fr = pg.evaluate(SAMPLE_JS, [FRAMES, 'scene'])
        res = pg.evaluate(RES_JS)
        rec = {'t_ready_s': round(t_ready, 2), 'info': info, 'frame': fr, 'res': {'n': res['n'], 'MB': res['MB']}, 'errors': errs[:5]}
        print('  ->', json.dumps({'ready_s': rec['t_ready_s'], 'room': info and info.get('room'), 'dpr': info and info['dpr'], 'profile': info and info['profile'],
                                  'calls': info and info['calls'], 'tris': info and info['triangles'], 'geos': info and info['geometries'], 'texs': info and info['textures'],
                                  'frame': fmt_fr(fr), 'resMB': res['MB'], 'resN': res['n']}, ensure_ascii=False), flush=True)
        try: pg.screenshot(path=f'{OUT}/v341_{TAG}_lobby_{room}.png', timeout=45000)
        except Exception: pass
        pg.close(); ctx.close()
        out[room] = rec
    return out

def measure_solo_room(b, room):
    print(f'== solo {room} (q={QUALITY or "natural"}) ==', flush=True)
    ctx = b.new_context(viewport={'width': 1024, 'height': 768}, device_scale_factor=1)
    errs = []; pg = new_page(ctx, 'solo_' + room, errs)
    pg.add_init_script(seed_js(settings={'roomTheme': room, 'lightMood': 'tungsten'}))
    t0 = time.time()
    pg.goto(BASE + '?net=local#/buckshot?ante=250&instant=1', wait_until='domcontentloaded')
    rdy = pywait(pg, "() => { const v=window.__bluff.getView(); if(!v||!v.debug) return null; const d=v.debug(); return (d.scene3d && d.scene3d.ready) ? true : null; }", 120, 0.1)
    t_ready = time.time() - t0
    if not rdy:
        print('  !! solo scene not ready', flush=True); pg.close(); ctx.close(); return {'error': 'not-ready', 'errors': errs[:5]}
    if room != 'basement':
        pywait(pg, "(r) => { const s=window.__BS_SCENES__ && window.__BS_SCENES__.at(-1); if (!s || !s.qaInfo) return null; const q=s.qaInfo(); return (q.room && (q.room.active===r || q.room.fallback)) ? true : null; }", 25, 0.1, arg=room)
    # finish supply crate intro → playable player phase
    for _ in range(120):
        d = pg.evaluate("() => { const d=window.__bluff.getView().debug(); const el=document.querySelector('#bs3dSubtitle'); return { phase:d.phase, turn:d.turn, busy:d.busy, drawing:d.drawing, loading:d.loading, shells:d.shells.length, hint:!!(el && el.classList.contains('show') && el.classList.contains('crate-hint')) }; }")
        if d['hint']: pg.evaluate("() => { const el=document.querySelector('#bs3dSubtitle.crate-hint'); if (el) el.click(); }")
        if d['phase'] == 'player' and d['turn'] == 'player' and not d['busy'] and not d['drawing'] and not d['loading'] and d['shells'] > 0: break
        time.sleep(0.2)
    t_play = time.time() - t0
    try:
        pg.evaluate("() => window.__bluff.getView().qaState({ round:2, maxHp:4, hp:{player:3,dealer:2}, phase:'player', turn:'player', busy:false, tension:false, shells:['L','B','L','B'], remaining:{live:2,blank:2}, comp:{live:2,blank:2}, items:{magnifier:1,saw:1,drink:1,charge:1}, itemSlots:['magnifier','saw','drink','charge',null,null,null,null], oppItems:{cuffs:1,phone:1}, oppSlots:['cuffs','phone',null,null,null,null,null,null] })")
    except Exception as e:
        print('  qaState err', str(e)[:120], flush=True)
    time.sleep(1.0)
    info = pg.evaluate(PROBE_JS, 'scene')
    fr = pg.evaluate(SAMPLE_JS, [FRAMES, 'scene'])
    res = pg.evaluate(RES_JS)
    rec = {'t_ready_s': round(t_ready, 2), 't_playable_s': round(t_play, 2), 'info': info, 'frame': fr, 'res': {'n': res['n'], 'MB': res['MB']}, 'errors': errs[:5]}
    print('  ->', json.dumps({'ready_s': rec['t_ready_s'], 'playable_s': rec['t_playable_s'], 'room': info and info.get('room'), 'dpr': info and info['dpr'], 'profile': info and info['profile'],
                              'calls': info and info['calls'], 'tris': info and info['triangles'], 'geos': info and info['geometries'], 'texs': info and info['textures'],
                              'frame': fmt_fr(fr), 'resMB': res['MB']}, ensure_ascii=False), flush=True)
    try: pg.screenshot(path=f'{OUT}/v341_{TAG}_solo_{room}.png', timeout=60000)
    except Exception: pass
    pg.close(); ctx.close()
    return rec

def stage_solo(b):
    return {r: measure_solo_room(b, r) for r in ['basement', 'warehouse']}

def stage_jackpot(b):
    print(f'== jackpot (q={QUALITY or "natural"}) ==', flush=True)
    ctx = b.new_context(viewport={'width': 1024, 'height': 768}, device_scale_factor=1)
    errs = []; pg = new_page(ctx, 'jackpot', errs)
    pg.add_init_script(seed_js())
    pg.goto(BASE + '?net=local#/lobby', wait_until='domcontentloaded')
    pywait(pg, "() => (document.body.dataset.screen==='lobby' && !!document.querySelector('#hubPlay')) ? true : null", 25, 0.08)
    pg.evaluate("() => { location.hash = '#/jackpot'; }")
    ok = pywait(pg, "() => { const v=window.__bluff.getView(); if(!v||!v.debug) return false; const d=v.debug(); return d.screen==='jackpot' && d.scene3d && d.scene3d.ready; }", 60, 0.1)
    if not ok:
        print('  !! jackpot not ready', flush=True); pg.close(); ctx.close(); return {'error': 'not-ready', 'errors': errs[:5]}
    time.sleep(0.8)
    info_i = pg.evaluate(PROBE_JS, 'jackpot')
    fr_idle = pg.evaluate(SAMPLE_JS, [FRAMES, 'jackpot'])
    res = pg.evaluate(RES_JS)
    # spin (pair: 7 · 7 · BAR → suspense long spin ~2.45s)
    pg.evaluate("() => { window.__bluff.getView().qaSpin(['seven','seven','bar']); }")
    fr_spin = pg.evaluate(SAMPLE_JS, [FRAMES, 'jackpot'])
    try: pg.screenshot(path=f'{OUT}/v341_{TAG}_jackpot_spin.png', timeout=45000)
    except Exception: pass
    pywait(pg, "() => { const d=window.__bluff.getView().debug(); return d.busy===false ? true : null; }", 30, 0.15)
    info_s = pg.evaluate(PROBE_JS, 'jackpot')
    rec = {'info_idle': info_i, 'frame_idle': fr_idle, 'frame_spin': fr_spin, 'info_after': info_s,
           'res': {'n': res['n'], 'MB': res['MB']}, 'titles': res['titles'], 'errors': errs[:5]}
    print('  ->', json.dumps({'dpr': info_i and info_i['dpr'], 'profile': info_i and info_i['profile'], 'calls': info_i and info_i['calls'], 'tris': info_i and info_i['triangles'],
                              'geos': info_i and info_i['geometries'], 'texs': info_i and info_i['textures'],
                              'idle': fmt_fr(fr_idle), 'spin': fmt_fr(fr_spin), 'resMB': res['MB'], 'titles': res['titles']}, ensure_ascii=False), flush=True)
    pg.close(); ctx.close()
    return rec

def stage_collection(b):
    print(f'== collection (q={QUALITY or "natural"}) ==', flush=True)
    ctx = b.new_context(viewport={'width': 1024, 'height': 768}, device_scale_factor=1)
    errs = []; pg = new_page(ctx, 'collection', errs)
    pg.add_init_script(seed_js())
    pg.goto(BASE + '?net=local#/lobby', wait_until='domcontentloaded')
    pywait(pg, "() => (document.body.dataset.screen==='lobby' && !!document.querySelector('#hubPlay')) ? true : null", 25, 0.08)
    pg.evaluate("() => { location.hash = '#/collection'; }")
    ok = pywait(pg, "() => { const v=window.__bluff.getView(); if(!v||!v.debug) return false; const d=v.debug(); return d.screen==='collection' && d.scene3d && d.scene3d.ready; }", 45, 0.1)
    if not ok:
        print('  !! collection not ready', flush=True); pg.close(); ctx.close(); return {'error': 'not-ready', 'errors': errs[:5]}
    # wait for initial showcase model (mask gas_black) to be loaded on pedestal
    pywait(pg, "() => { const v=window.__bluff.getView(); const d=v.debug(); return d.scene3d && d.scene3d.current === true ? true : null; }", 30, 0.1)
    time.sleep(0.8)
    info_i = pg.evaluate(PROBE_JS, 'collection')
    fr_idle = pg.evaluate(SAMPLE_JS, [FRAMES, 'collection'])
    fr_drag = pg.evaluate(DRAG_SAMPLE_JS, FRAMES)
    res = pg.evaluate(RES_JS)
    try: pg.screenshot(path=f'{OUT}/v341_{TAG}_collection.png', timeout=45000)
    except Exception: pass
    rec = {'info': info_i, 'frame_idle': fr_idle, 'frame_drag': fr_drag, 'res': {'n': res['n'], 'MB': res['MB'], 'titles': res['titles'], 'titlesKB': res['titlesKB']},
           'errors': errs[:5]}
    print('  ->', json.dumps({'dpr': info_i and info_i['dpr'], 'profile': info_i and info_i['profile'], 'calls': info_i and info_i['calls'], 'tris': info_i and info_i['triangles'],
                              'geos': info_i and info_i['geometries'], 'texs': info_i and info_i['textures'],
                              'idle': fmt_fr(fr_idle), 'drag': fmt_fr(fr_drag), 'resMB': res['MB'], 'titles': res['titles'], 'titlesKB': res['titlesKB']}, ensure_ascii=False), flush=True)
    pg.close(); ctx.close()
    return rec

def stage_shop(b):
    out = {}
    for (w, h) in [(360, 780), (390, 844), (1024, 768)]:
        key = f'{w}x{h}'
        print(f'== shop titles 36 @ {key} ==', flush=True)
        ctx = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1, is_mobile=w <= 540, has_touch=w <= 540)
        errs = []; pg = new_page(ctx, 'shop_' + key, errs)
        pg.add_init_script(seed_js())
        pg.goto(BASE + '?net=local#/lobby', wait_until='domcontentloaded')
        pywait(pg, "() => (document.body.dataset.screen==='lobby' && !!document.querySelector('#hubPlay')) ? true : null", 25, 0.08)
        pg.evaluate("() => { location.hash = '#/shop'; }")
        ok = pywait(pg, "() => (document.body.dataset.screen==='shop' && document.querySelectorAll('.shop-card').length >= 30) ? true : null", 30, 0.1)
        if not ok: print('  !! shop not ready', flush=True); pg.close(); ctx.close(); out[key] = {'error': 'not-ready'}; continue
        time.sleep(1.0)
        res = pg.evaluate(RES_JS)
        dom = pg.evaluate("() => ({ nodes: document.getElementsByTagName('*').length, cards: document.querySelectorAll('.shop-card').length, imgs: document.querySelectorAll('.shop-card img').length, bgTitles: document.querySelectorAll('.title-banner').length })")
        fr = pg.evaluate(SCROLL_SAMPLE_JS, 24)
        try: pg.screenshot(path=f'{OUT}/v341_{TAG}_shop_titles_{key}.png', timeout=45000)
        except Exception: pass
        rec = {'res': {'n': res['n'], 'MB': res['MB'], 'titles': res['titles'], 'titlesKB': res['titlesKB']}, 'dom': dom, 'frame_scroll': fr, 'errors': errs[:5]}
        print('  ->', json.dumps({'resN': res['n'], 'resMB': res['MB'], 'titles': res['titles'], 'titlesKB': res['titlesKB'], 'dom': dom, 'scroll': fmt_fr(fr)}, ensure_ascii=False), flush=True)
        pg.close(); ctx.close()
        out[key] = rec
    return out

def snap(pg, cdp):
    gc_cdp(cdp); time.sleep(0.2)
    return pg.evaluate("() => ({ heapMB: performance.memory ? +(performance.memory.usedJSHeapSize/1048576).toFixed(2) : null, gl: window.__V341_GL__, canvases: document.querySelectorAll('canvas').length, bsCanvas: document.querySelectorAll('canvas.bs3d-canvas, canvas.jp-canvas, canvas.col-canvas, canvas.home-stage-canvas').length, scenes: (window.__BS_SCENES__||[]).length, dom: document.getElementsByTagName('*').length, jp: !!window.__JP_SCENE__, col: !!window.__COL_SCENE__ })")

def stage_leak(b):
    print('== leak roundtrip ×%d ==' % CYCLES, flush=True)
    ctx = b.new_context(viewport={'width': 1024, 'height': 768}, device_scale_factor=1)
    errs = []; pg = new_page(ctx, 'leak', errs); cdp = ctx.new_cdp_session(pg)
    pg.add_init_script(seed_js())
    pg.goto(BASE + '?net=local#/lobby', wait_until='domcontentloaded')
    pywait(pg, "() => { const s=window.__BS_SCENES__ && window.__BS_SCENES__.at(-1); return (s && s.ready && s.mode==='home') ? true : null; }", 90, 0.1)
    time.sleep(0.5)
    steps = []; cycles = []
    t_start = time.time()
    def home():
        pg.evaluate("() => { location.hash = '#/lobby'; }")
        pywait(pg, "() => { const s=window.__BS_SCENES__ && window.__BS_SCENES__.at(-1); return (s && s.ready && s.mode==='home') ? true : null; }", 90, 0.1)
        time.sleep(0.4)
    for k in range(CYCLES):
        row = {'cycle': k + 1}
        # → jackpot
        pg.evaluate("() => { location.hash = '#/jackpot'; }")
        pywait(pg, "() => { const v=window.__bluff.getView(); if(!v||!v.debug) return false; const d=v.debug(); return d.screen==='jackpot' && d.scene3d && d.scene3d.ready; }", 60, 0.1)
        time.sleep(0.4); row['jackpot'] = snap(pg, cdp)
        # → collection
        pg.evaluate("() => { location.hash = '#/collection'; }")
        pywait(pg, "() => { const v=window.__bluff.getView(); if(!v||!v.debug) return false; const d=v.debug(); return d.screen==='collection' && d.scene3d && d.scene3d.ready; }", 45, 0.1)
        time.sleep(0.5); row['collection'] = snap(pg, cdp)
        # → shop
        pg.evaluate("() => { location.hash = '#/shop'; }")
        pywait(pg, "() => (document.body.dataset.screen==='shop' && document.querySelectorAll('.shop-card').length >= 30) ? true : null", 20, 0.1)
        time.sleep(0.4); row['shop'] = snap(pg, cdp)
        # → solo
        pg.evaluate("() => { location.hash = '#/buckshot?ante=250&instant=1'; }")
        pywait(pg, "() => { const v=window.__bluff.getView(); if(!v||!v.debug) return null; const d=v.debug(); return (d.scene3d && d.scene3d.ready) ? true : null; }", 90, 0.12)
        time.sleep(0.3); row['solo'] = snap(pg, cdp)
        # check three memory of solo scene too
        row['soloInfo'] = pg.evaluate("() => { const s=window.__BS_SCENES__ && window.__BS_SCENES__.at(-1); if(!s||!s.renderer) return null; return { geos: s.renderer.info.memory.geometries, texs: s.renderer.info.memory.textures }; }")
        # → home
        home()
        row['home'] = snap(pg, cdp)
        row['t_s'] = round(time.time() - t_start, 1)
        cycles.append(row)
        print('  cycle', k + 1, json.dumps({'jackpot': row['jackpot'], 'collection': row['collection'], 'shop': row['shop'], 'solo': row['solo'], 'soloInfo': row['soloInfo'], 'home': row['home'], 't_s': row['t_s']}, ensure_ascii=False), flush=True)
    pg.close(); ctx.close()
    return {'cycles': cycles, 'errors': errs[:8]}

ALL = {'tag': TAG, 'quality': QUALITY or 'balanced', 'stages': {}}
suffix = ('_' + QUALITY) if QUALITY else ''
path = f'{RES}/v341_perf_{TAG}{suffix}.json'

def flush_results():
    prev = {}
    try: prev = json.load(open(path, encoding='utf-8'))
    except Exception: pass
    if prev.get('tag') == TAG:
        cur = dict(prev); cur.setdefault('stages', {}).update(ALL['stages']); cur['quality'] = ALL['quality']; cur['tag'] = TAG
        out = cur
    else:
        out = ALL
    json.dump(out, open(path, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('WROTE', path, flush=True)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, args=CHROME_ARGS, env=ENV)
    try:
        for stg, fn in [('load', stage_load), ('lobby', stage_lobby), ('solo', stage_solo), ('jackpot', stage_jackpot), ('collection', stage_collection), ('shop', stage_shop), ('leak', stage_leak)]:
            if stg in STAGES:
                try:
                    ALL['stages'][stg] = fn(b)
                except Exception:
                    import traceback; traceback.print_exc()
                flush_results()
    finally:
        b.close()

flush_results()
