# BUCKSHOT ROULETTE v3.5.3 — before/after performance & leak probe (quality-preserving pass, #39271)
# Stages (V353_STAGES comma list):
#   load    : initial lobby load at 1024×768 + 390×844 (DCL · DOMContentLoaded event · first 3D frame · hub ready · resources)
#   screens : per-screen rAF frame cadence (median/avg/p95) + renderer stats — lobby · shop · avatar(profile) · jackpot · collection · hi-lo · rr · solo · lobby
#   leak    : home → shop → avatar → jackpot → collection → hi-lo → solo → home ×3
#             (WebGL contexts created/lost/live · JS heap after GC · DOM nodes · rAF chains pending · window/document listeners · live three.js geometries/textures)
#   shots   : before/after composition captures → screenshots/v353/v353_<TAG>_solo_1024.png · v353_<TAG>_lobby_1024.png · v353_<TAG>_more_390.png
import os, sys, time, json, threading, http.server, socketserver, functools
sys.path.insert(0, '/workspace/.pylibs')
from playwright.sync_api import sync_playwright

ROOT = os.environ.get('V353_ROOT', '/workspace/bluff-club')
PORT = int(os.environ.get('PORT', '9353'))
OUT = f'{ROOT}/screenshots/v353'; os.makedirs(OUT, exist_ok=True)
RES = f'{ROOT}/tests/results'; os.makedirs(RES, exist_ok=True)
TAG = os.environ.get('V353_TAG', 'before')
STAGES = [x.strip() for x in os.environ.get('V353_STAGES', 'load,screens,leak,shots').split(',') if x.strip()]
FRAMES = int(os.environ.get('V353_FRAMES', '24'))
CYCLES = int(os.environ.get('V353_CYCLES', '3'))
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

PROBE_INIT = """
window.__V353_GL__ = { created: 0, lost: 0, live: 0, attached: 0 };
try {
  const _gc = HTMLCanvasElement.prototype.getContext;
  const seen = new WeakSet();
  window.__V353_GL_CANVASES__ = [];
  HTMLCanvasElement.prototype.getContext = function (type, ...args) {
    const ctx = _gc.call(this, type, ...args);
    if (ctx && /webgl/i.test(String(type)) && !seen.has(this)) {
      seen.add(this);
      window.__V353_GL__.created++; window.__V353_GL__.live++;
      window.__V353_GL_CANVASES__.push(this);
      try { this.addEventListener('webglcontextlost', () => { window.__V353_GL__.lost++; window.__V353_GL__.live--; }); } catch (_) {}
    }
    return ctx;
  };
} catch (_) {}
window.__V353_RAF__ = { pending: new Set() };
try {
  const _raf = window.requestAnimationFrame.bind(window), _caf = window.cancelAnimationFrame.bind(window);
  const idMap = new Map(); let tok = 0;
  window.requestAnimationFrame = function (cb) {
    const t = ++tok;
    const id = _raf((ts) => { window.__V353_RAF__.pending.delete(t); idMap.delete(id); cb(ts); });
    window.__V353_RAF__.pending.add(t); idMap.set(id, t); return id;
  };
  window.cancelAnimationFrame = function (id) {
    const t = idMap.get(id); if (t !== undefined) { window.__V353_RAF__.pending.delete(t); idMap.delete(id); }
    return _caf(id);
  };
} catch (_) {}
window.__V353_LS__ = { win: 0, doc: 0, added: 0, removed: 0 };
try {
  for (const pair of [[window, 'win'], [document, 'doc']]) {
    const target = pair[0], key = pair[1];
    const add = target.addEventListener.bind(target), rem = target.removeEventListener.bind(target);
    target.addEventListener = function (type, fn, opts) {
      const once = opts && typeof opts === 'object' && opts.once;
      if (!once) { window.__V353_LS__[key]++; window.__V353_LS__.added++; }
      return add(type, fn, opts);
    };
    target.removeEventListener = function (type, fn, opts) {
      window.__V353_LS__[key]--; window.__V353_LS__.removed++;
      return rem(type, fn, opts);
    };
  }
} catch (_) {}
window.__V353_DCL__ = null;
try { window.addEventListener('DOMContentLoaded', () => { window.__V353_DCL__ = Math.round(performance.now()); }, { once: true }); } catch (_) {}
"""

def seed_js(settings=None, chips=777777, muted=True):
    owned = {'title': ['rookie', 'deadeye', 'jx_777', 'ch_volley', 'legend'], 'finish': ['gunmetal', 'gold'], 'crt': ['emerald'],
             'mask': ['gas_black', 'hannya'], 'gunmodel': ['base', 'tactical_pump'], 'cardskin': ['classic'], 'emote': ['basic'],
             'itemskin': ['pill_rx', 'saw_rusted'], 'theme': ['fluorescent', 'bloodmoon', 'warehouse', 'bunker', 'wine_cellar'],
             'avatar': ['av_futuristic_helmet', 'av_mech_droid', 'av_venetian_mask']}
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
    return ("localStorage.clear();sessionStorage.clear();"
            "localStorage.setItem('bluffclub.accounts.v1',JSON.stringify(" + json.dumps(acc) + "));"
            "localStorage.setItem('bluffclub.session.v1',JSON.stringify({norm:'singmingee'}));"
            "localStorage.setItem('bluffclub.whatsnew.shown.v1','v3.5.3');"
            "localStorage.setItem('bluffclub.update.dismissed.v1','v3.5.3');"
            + PROBE_INIT +
            "window.__BLUFF_QA__={skippedGlide:true,speed:1,dtMax:0.3,noCloudPush:true};")

def new_page(ctx, label, errs):
    pg = ctx.new_page(); pg.set_default_timeout(45000)
    pg.on('pageerror', lambda e: (errs.append(f'[{label}] PAGEERR ' + str(e)[:240]), print(' !!', label, 'PAGEERR', str(e)[:240], flush=True)) if 'WebGL' not in str(e) else None)
    pg.on('console', lambda m: (errs.append(f'[{label}] CON ' + m.text[:180]), print(' !!', label, 'CON', m.text[:180], flush=True)) if (m.type == 'error' and 'WebGL context' not in m.text and 'Failed to load resource' not in m.text and 'net::ERR' not in m.text) else None)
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

SNAP_JS = """() => {
  const info = (s) => (s && s.renderer && s.renderer.info) ? { geos: s.renderer.info.memory.geometries, texs: s.renderer.info.memory.textures, calls: s.renderer.info.render.calls, tris: s.renderer.info.render.triangles } : null;
  const bs = (window.__BS_SCENES__ || []).map(s => Object.assign({ mode: s.mode || null, ready: !!s.ready, paused: !!s._paused, destroyed: !!s.destroyed }, info(s) || {}));
  const jpS = window.__JP_SCENE__ && !window.__JP_SCENE__.destroyed ? window.__JP_SCENE__ : null;
  const colS = window.__COL_SCENE__ && !window.__COL_SCENE__.destroyed ? window.__COL_SCENE__ : null;
  const cs = window.__CARDSTAGE__ && !window.__CARDSTAGE__.destroyed ? window.__CARDSTAGE__ : null;
  const rs = window.__REVSTAGE__ && !window.__REVSTAGE__.destroyed ? window.__REVSTAGE__ : null;
  const jp = jpS ? Object.assign({ ready: !!jpS.ready }, info(jpS)) : null;
  const col = colS ? Object.assign({ ready: !!colS.ready }, info(colS)) : null;
  const card = cs ? Object.assign({ ready: !!cs.ready }, info(cs)) : null;
  const rev = rs ? Object.assign({ ready: !!rs.ready }, info(rs)) : null;
  let geos = 0, texs = 0;
  for (const x of [jp, col, card, rev]) if (x) { geos += x.geos || 0; texs += x.texs || 0; }
  for (const x of bs) { geos += x.geos || 0; texs += x.texs || 0; }
  const gl = window.__V353_GL__;
  let attached = 0; try { attached = (window.__V353_GL_CANVASES__ || []).filter(c => c.isConnected).length; } catch (_) {}
  return {
    heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(2) : null,
    gl: { created: gl.created, lost: gl.lost, live: gl.live, attached },
    raf: window.__V353_RAF__.pending.size,
    ls: { win: window.__V353_LS__.win, doc: window.__V353_LS__.doc, added: window.__V353_LS__.added, removed: window.__V353_LS__.removed },
    dom: document.getElementsByTagName('*').length,
    canvases: document.querySelectorAll('canvas').length,
    bsScenes: bs, jp, col, card, rev, geos, texs,
  };
}"""

SAMPLE_JS = """([n, mode]) => new Promise((res) => {
  let s = null, r = null;
  if (mode === 'scene') { s = window.__BS_SCENES__ && window.__BS_SCENES__.at(-1); r = s && s.renderer; }
  else if (mode === 'jackpot') { s = window.__JP_SCENE__; r = s && s.renderer; }
  else if (mode === 'collection') { s = window.__COL_SCENE__; r = s && s.renderer; }
  else if (mode === 'card') { s = window.__CARDSTAGE__; r = s && s.renderer; }
  else if (mode === 'revolver') { s = window.__REVSTAGE__; r = s && s.renderer; }
  if (r && !r.__v353w) {
    const orig = r.render.bind(r);
    r.__v353Ms = 0; r.__v353N = 0;
    r.render = function (a, b) { const t0 = performance.now(); const out = orig(a, b); r.__v353Ms += performance.now() - t0; r.__v353N++; return out; };
    r.__v353w = true;
  }
  const arr = [], rms = [], calls = [];
  let last = performance.now(), cnt = 0;
  if (r) { r.__v353Ms = 0; r.__v353N = 0; }
  const tick = () => {
    const now = performance.now();
    if (cnt > 0) arr.push(+(now - last).toFixed(1));
    last = now;
    if (r && r.__v353N > 0) { rms.push(+(r.__v353Ms / r.__v353N).toFixed(1)); r.__v353Ms = 0; r.__v353N = 0; calls.push(r.info.render.calls); }
    cnt++;
    if (cnt < n) requestAnimationFrame(tick);
    else {
      const sorted = arr.slice().sort((a, b) => a - b);
      const m = (q) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))] || 0;
      const avg = sorted.length ? +(sorted.reduce((a, b) => a + b, 0) / sorted.length).toFixed(1) : 0;
      const rAvg = rms.length ? +(rms.reduce((a, b) => a + b, 0) / rms.length).toFixed(1) : null;
      res({ n: sorted.length, avg, median: +m(0.5).toFixed(1), p95: +m(0.95).toFixed(1), worst: sorted[sorted.length - 1] || 0, renderAvg: rAvg, callsMax: calls.length ? Math.max(...calls) : null, framesRendered: rms.length });
    }
  };
  requestAnimationFrame(tick);
})"""

RES_JS = """() => {
  const e = performance.getEntriesByType('resource');
  let bytes = 0; const byExt = {};
  for (const x of e) {
    const sz = x.decodedBodySize || x.transferSize || 0; bytes += sz;
    let p = ''; try { p = new URL(x.name).pathname; } catch (_) { p = x.name; }
    const ext = (p.match(/\\.(glb|webp|png|jpg|svg|mp3|woff2|js|css|json)(\\?|$)/i) || [,'other'])[1].toLowerCase();
    byExt[ext] = byExt[ext] || { n: 0, bytes: 0 }; byExt[ext].n++; byExt[ext].bytes += sz;
  }
  const nav = performance.getEntriesByType('navigation')[0] || {};
  return { n: e.length, MB: +(bytes / 1048576).toFixed(2), byExt,
           dcl: nav.domContentLoadedEventEnd ? Math.round(nav.domContentLoadedEventEnd) : null,
           dclEvent: window.__V353_DCL__ || null,
           load: nav.loadEventEnd ? Math.round(nav.loadEventEnd) : null };
}"""

def fmt_fr(fr):
    if not fr: return None
    return {k: fr.get(k) for k in ('n', 'avg', 'median', 'p95', 'worst', 'renderAvg', 'callsMax', 'framesRendered') if k in fr}

# ---------------- navigation helpers (deterministic waits) ----------------
def wait_home(pg, t=90):
    return pywait(pg, "() => { const s=window.__BS_SCENES__ && window.__BS_SCENES__.at(-1); return (s && s.ready && s.mode==='home') ? true : null; }", t, 0.1)
def wait_shop(pg, t=30):
    return pywait(pg, "() => (document.body.dataset.screen==='shop' && document.querySelectorAll('.shop-card').length >= 30) ? true : null", t, 0.1)
def wait_profile(pg, t=25):
    return pywait(pg, "() => !!document.querySelector('.modal-profile') ? true : null", t, 0.1)
def wait_jackpot(pg, t=70):
    return pywait(pg, "() => { const v=window.__bluff.getView(); if(!v||!v.debug) return false; const d=v.debug(); return d.screen==='jackpot' && d.scene3d && d.scene3d.ready; }", t, 0.1)
def wait_collection(pg, t=50):
    return pywait(pg, "() => { const v=window.__bluff.getView(); if(!v||!v.debug) return false; const d=v.debug(); return d.screen==='collection' && d.scene3d && d.scene3d.ready; }", t, 0.1)
def wait_hilo(pg, t=45):
    return pywait(pg, "() => { const v=window.__bluff.getView(); if(!v||!v.debug) return false; const d=v.debug(); return d.screen==='minigames' && d.stage && d.stage.kind==='cards' && d.stage.ready; }", t, 0.1)
def wait_rr(pg, t=45):
    return pywait(pg, "() => { const v=window.__bluff.getView(); if(!v||!v.debug) return false; const d=v.debug(); return d.screen==='minigames' && d.stage && d.stage.kind==='revolver' && d.stage.ready; }", t, 0.1)
def wait_solo(pg, t=120):
    return pywait(pg, "() => { const v=window.__bluff.getView(); if(!v||!v.debug) return null; const d=v.debug(); return (d.scene3d && d.scene3d.ready) ? true : null; }", t, 0.1)

# ---------------- stages ----------------
def stage_load(b):
    out = {}
    for (w, h, mob, key) in [(1024, 768, False, '1024x768'), (390, 844, True, '390x844')]:
        print(f'== load {key} ==', flush=True)
        ctx = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1, is_mobile=mob, has_touch=mob)
        errs = []; pg = new_page(ctx, 'load_' + key, errs)
        pg.add_init_script(seed_js())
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
        rec = {'t_dcl_s': round(t_dcl, 2), 't_dcl_event_ms': res.get('dclEvent'), 't_hub_s': round(t_hub / 1000, 2) if isinstance(t_hub, (int, float)) else None,
               't_scene_ready_s': round(t_ready, 2), 'first_frame_ms': first, 'resources': res, 'errors': errs[:5]}
        print('  ->', json.dumps({k: rec[k] for k in ('t_dcl_s', 't_dcl_event_ms', 't_hub_s', 't_scene_ready_s', 'first_frame_ms')}, ensure_ascii=False),
              'res n=', res['n'], 'MB=', res['MB'], 'dcl=', res['dcl'], flush=True)
        print('   byExt', json.dumps(res['byExt']), flush=True)
        pg.close(); ctx.close()
        out[key] = rec
    return out

def solo_qa_state(pg):
    try:
        pg.evaluate("() => window.__bluff.getView().qaState({ round:2, maxHp:4, hp:{player:3,dealer:2}, phase:'player', turn:'player', busy:false, tension:false, shells:['L','B','L','B'], remaining:{live:2,blank:2}, comp:{live:2,blank:2}, items:{magnifier:1,saw:1,drink:1,charge:1}, itemSlots:['magnifier','saw','drink','charge',null,null,null,null], oppItems:{cuffs:1,phone:1}, oppSlots:['cuffs','phone',null,null,null,null,null,null] })")
    except Exception as e:
        print('  qaState err', str(e)[:120], flush=True)

def stage_screens(b):
    out = {}
    ctx = b.new_context(viewport={'width': 1024, 'height': 768}, device_scale_factor=1)
    errs = []; pg = new_page(ctx, 'screens', errs)
    pg.add_init_script(seed_js())
    pg.goto(BASE + '?net=local#/lobby', wait_until='domcontentloaded')
    wait_home(pg); time.sleep(0.8)

    def sample(name, mode):
        fr = pg.evaluate(SAMPLE_JS, [FRAMES, mode])
        snap = pg.evaluate(SNAP_JS)
        rec = {'frame': fmt_fr(fr), 'gl': snap['gl'], 'raf': snap['raf'], 'geos': snap['geos'], 'texs': snap['texs'], 'heapMB': snap['heapMB']}
        sc = snap['bsScenes'][-1] if snap['bsScenes'] else None
        if mode == 'scene' and sc: rec['calls'] = sc.get('calls'); rec['tris'] = sc.get('tris')
        print(f'  [{name}] ' + json.dumps(rec, ensure_ascii=False), flush=True)
        out[name] = rec

    sample('lobby', 'scene')
    pg.evaluate("() => { location.hash = '#/shop'; }"); wait_shop(pg); time.sleep(0.5); sample('shop', 'none')
    pg.evaluate("() => { location.hash = '#/profile'; }"); wait_profile(pg); wait_home(pg); time.sleep(0.6); sample('avatar', 'scene')
    pg.evaluate("() => { const x=document.querySelector('.modal-back [data-close]'); if (x) x.click(); location.hash = '#/jackpot'; }"); wait_jackpot(pg); time.sleep(0.6); sample('jackpot', 'jackpot')
    pg.evaluate("() => { location.hash = '#/collection'; }"); wait_collection(pg); time.sleep(0.8); sample('collection', 'collection')
    pg.evaluate("() => { location.hash = '#/hilo'; }"); wait_hilo(pg); time.sleep(0.5); sample('hilo', 'card')
    pg.evaluate("() => { const b=document.querySelector('.mg-tab[data-tab=\\\"rr\\\"]'); if (b) b.click(); }"); wait_rr(pg); time.sleep(0.5); sample('rr', 'revolver')
    pg.evaluate("() => { location.hash = '#/buckshot?ante=250&instant=1'; }"); wait_solo(pg); time.sleep(0.4); solo_qa_state(pg); time.sleep(1.0); sample('solo', 'scene')
    pg.evaluate("() => { location.hash = '#/lobby'; }"); wait_home(pg); time.sleep(0.6); sample('lobby2', 'scene')
    out['_errors'] = errs[:8]
    pg.close(); ctx.close()
    return out

def stage_leak(b):
    print(f'== leak roundtrip ×{CYCLES}: home → shop → avatar → jackpot → collection → hi-lo → solo → home ==', flush=True)
    ctx = b.new_context(viewport={'width': 1024, 'height': 768}, device_scale_factor=1)
    errs = []; pg = new_page(ctx, 'leak', errs); cdp = ctx.new_cdp_session(pg)
    pg.add_init_script(seed_js())
    pg.goto(BASE + '?net=local#/lobby', wait_until='domcontentloaded')
    wait_home(pg); time.sleep(0.4)

    def snap():
        gc_cdp(cdp); time.sleep(0.12)
        return pg.evaluate(SNAP_JS)

    cycles = []
    t_start = time.time()
    for k in range(CYCLES):
        row = {'cycle': k + 1}
        row['home_start'] = snap()
        pg.evaluate("() => { location.hash = '#/shop'; }"); wait_shop(pg); time.sleep(0.35); row['shop'] = snap()
        pg.evaluate("() => { location.hash = '#/profile'; }"); wait_profile(pg); wait_home(pg); time.sleep(0.35); row['avatar'] = snap()
        pg.evaluate("() => { const x=document.querySelector('.modal-back [data-close]'); if (x) x.click(); location.hash = '#/jackpot'; }"); wait_jackpot(pg); time.sleep(0.35); row['jackpot'] = snap()
        pg.evaluate("() => { location.hash = '#/collection'; }"); wait_collection(pg); time.sleep(0.45); row['collection'] = snap()
        pg.evaluate("() => { location.hash = '#/hilo'; }"); wait_hilo(pg); time.sleep(0.35); row['hilo'] = snap()
        pg.evaluate("() => { location.hash = '#/buckshot?ante=250&instant=1'; }"); wait_solo(pg); time.sleep(0.3); row['solo'] = snap()
        pg.evaluate("() => { location.hash = '#/lobby'; }"); wait_home(pg); time.sleep(0.45); row['home'] = snap()
        row['t_s'] = round(time.time() - t_start, 1)
        cycles.append(row)
        h = row['home']
        print('  cycle', k + 1, json.dumps({'heapMB': h['heapMB'], 'gl': h['gl'], 'raf': h['raf'], 'ls': h['ls'], 'dom': h['dom'], 'geos': h['geos'], 'texs': h['texs'], 't_s': row['t_s']}, ensure_ascii=False), flush=True)
    pg.close(); ctx.close()
    return {'cycles': cycles, 'errors': errs[:8]}

def stage_shots(b):
    print('== shots ==', flush=True)
    out = {}
    # 1024×768 lobby + solo (same composition for before/after)
    ctx = b.new_context(viewport={'width': 1024, 'height': 768}, device_scale_factor=1)
    errs = []; pg = new_page(ctx, 'shots1024', errs)
    pg.add_init_script(seed_js())
    pg.goto(BASE + '?net=local#/lobby', wait_until='domcontentloaded')
    wait_home(pg); time.sleep(1.0)
    p1 = f'{OUT}/v353_{TAG}_lobby_1024.png'; pg.screenshot(path=p1, timeout=60000); out['lobby_1024'] = p1
    pg.evaluate("() => { location.hash = '#/buckshot?ante=250&instant=1'; }"); wait_solo(pg); time.sleep(0.4); solo_qa_state(pg); time.sleep(1.2)
    p2 = f'{OUT}/v353_{TAG}_solo_1024.png'; pg.screenshot(path=p2, timeout=60000); out['solo_1024'] = p2
    out['errs1024'] = errs[:5]
    pg.close(); ctx.close()
    # 390×844 phone MORE drawer
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=1, is_mobile=True, has_touch=True)
    errs = []; pg = new_page(ctx, 'shots390', errs)
    pg.add_init_script(seed_js())
    pg.goto(BASE + '?net=local#/lobby', wait_until='domcontentloaded')
    wait_home(pg); time.sleep(0.8)
    pg.evaluate("() => { const b=document.querySelector('[data-ptab=\\\"more\\\"]'); if (b) b.click(); }")
    pywait(pg, "() => !!document.querySelector('#phoneMore.open') ? true : null", 8, 0.1); time.sleep(0.5)
    p3 = f'{OUT}/v353_{TAG}_more_390.png'; pg.screenshot(path=p3, timeout=60000); out['more_390'] = p3
    out['errs390'] = errs[:5]
    pg.close(); ctx.close()
    return out

ALL = {'tag': TAG, 'stages': {}}
path = f'{RES}/v353_perf_{TAG}.json'

def flush_results():
    prev = {}
    try: prev = json.load(open(path, encoding='utf-8'))
    except Exception: pass
    if prev.get('tag') == TAG:
        cur = dict(prev); cur.setdefault('stages', {}).update(ALL['stages'])
        out = cur
    else:
        out = ALL
    json.dump(out, open(path, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('WROTE', path, flush=True)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, args=CHROME_ARGS, env=ENV)
    try:
        for stg, fn in [('load', stage_load), ('screens', stage_screens), ('leak', stage_leak), ('shots', stage_shots)]:
            if stg in STAGES:
                try:
                    ALL['stages'][stg] = fn(b)
                except Exception:
                    import traceback; traceback.print_exc()
                flush_results()
    finally:
        b.close()
flush_results()
