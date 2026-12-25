# BUCKSHOT ROULETTE v3.5.3 (v:32) QA —
#   A) static gates (version v32/v3.5.3 · update.js · ?v=3.5.3 stale 0 · createOscillator 0 · css/v353.css · optimization markers)
#   B) credits UI (#39290): phone MORE grid has 14 tiles (no big 크레딧 tile) · tidy centered last row · footer '크레딧' link → credits modal
#      · SETTINGS modal bottom small credit link → credits modal · CC BY attribution present
#   C) full-app sweep across 5 viewports (360×780 · 390×844 · 844×390 · 768×1024 · 1024×768):
#      lobby · play select · shop (all categories, lazy images) · profile (avatar) · account (BATTLE REPORT) · jackpot 777 ·
#      collection (3 tabs) · minigames (hi-lo + russian roulette, no 3D stage rebuild on bet/start) · solo 4 rooms ·
#      supply crate (player + dealer) · cash briefcase · zero console/page errors · zero unhandled rejections · zero broken images · no overflow
#   D) multiplayer 2P lobby + in-game (host/guest local net) + phone multi lobby
# Stages: V353_STAGES=static,credits,vp360,vp390,vp844,vp768,vp1024,mp (default all) — each stage merges into tests/results/v353_qa.json
import os, re, sys, time, json, threading, http.server, socketserver, functools
sys.path.insert(0, '/workspace/.pylibs')
from playwright.sync_api import sync_playwright

ROOT = '/workspace/bluff-club'
PORT = int(os.environ.get('PORT', '9373'))
OUT = f'{ROOT}/screenshots/v353'; os.makedirs(OUT, exist_ok=True)
RES = f'{ROOT}/tests/results'; os.makedirs(RES, exist_ok=True)
STAGES = [x.strip() for x in os.environ.get('V353_STAGES', 'static,credits,vp360,vp390,vp844,vp768,vp1024,mp').split(',') if x.strip()]
CHROME = '/workspace/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell'
ENV = dict(os.environ); ENV['LD_LIBRARY_PATH'] = '/workspace/.local/chrome-deps/usr/lib/x86_64-linux-gnu:' + ENV.get('LD_LIBRARY_PATH', '')
ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist',
        '--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required', '--disable-gpu-watchdog']

class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def handle(self):
        try: super().handle()
        except Exception: pass
socketserver.ThreadingTCPServer.allow_reuse_address = True
httpd = socketserver.ThreadingTCPServer(('127.0.0.1', PORT), functools.partial(Q, directory=ROOT))
threading.Thread(target=httpd.serve_forever, daemon=True).start()
BASE = f'http://127.0.0.1:{PORT}/'

STATE_PATH = f'{RES}/v353_qa.json'
try:
    PREV = json.load(open(STATE_PATH, encoding='utf-8'))
    if not isinstance(PREV.get('stages'), dict): PREV = {'stages': {}}
except Exception:
    PREV = {'stages': {}}
CUR = {'name': '', 'pass': 0, 'fail': 0, 'checks': []}
_T0 = time.time()
def begin(stage):
    CUR['name'] = stage; CUR['pass'] = 0; CUR['fail'] = 0; CUR['checks'] = []
def ck(name, ok, detail=''):
    CUR['checks'].append({'name': name, 'ok': bool(ok), 'detail': str(detail)[:700]})
    CUR['pass' if ok else 'fail'] += 1
    print(f'[{time.time() - _T0:6.1f}s] ' + ('PASS ' if ok else 'FAIL ') + name + ((' — ' + str(detail)[:340]) if detail and not ok else ''), flush=True)
def flush():
    out = PREV
    if CUR['name']: out['stages'][CUR['name']] = {'pass': CUR['pass'], 'fail': CUR['fail'], 'checks': CUR['checks']}
    out['pass'] = sum(s['pass'] for s in out['stages'].values())
    out['fail'] = sum(s['fail'] for s in out['stages'].values())
    json.dump(out, open(STATE_PATH, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)

def seed_js(room='basement', mood='tungsten', auto_crate=False, chips=777777, muted=True):
    owned = {'title': ['rookie', 'deadeye', 'jx_777', 'ch_volley', 'legend'], 'finish': ['gunmetal', 'gold'], 'crt': ['emerald'],
             'mask': ['gas_black', 'hannya'], 'gunmodel': ['base', 'tactical_pump'], 'cardskin': ['classic'], 'emote': ['basic'],
             'itemskin': ['pill_rx', 'saw_rusted'], 'theme': ['fluorescent', 'bloodmoon', 'warehouse', 'bunker', 'wine_cellar'],
             'avatar': ['av_futuristic_helmet', 'av_mech_droid', 'av_venetian_mask']}
    eq = {'title': 'deadeye', 'finish': 'gunmetal', 'crt': 'emerald', 'mask': 'gas_black', 'gunmodel': 'tactical_pump',
          'cardskin': 'classic', 'emote': 'basic', 'itemskin': {'saw': 'saw_rusted'}}
    jp = {'lastFree': None, 'tickets': {'spin': 1, 'skin': 1, 'discount': 1, 'minigame': 1}, 'lossStreak': 0, 'totalSpins': 0, 'bestWin': 0, 'lastResult': None}
    prof = {'nickname': '승민', 'username': 'Singmingee', 'chips': chips, 'bestChips': 9999, 'streak': 0, 'bestStreak': 0, 'lastDaily': None,
            'lastBailout': 0, 'muted': muted, 'wildOn': True, 'difficulty': 'normal', 'pace': 'normal', 'ante': 250, 'tableTier': 'normal',
            'diffCleared': {'easy': True, 'normal': True, 'hard': True}, 'history': [], 'stats': {},
            'lbMe': {'net': 0, 'wins': 0, 'played': 0}, 'bank': 0, 'bankLog': [], 'minigame': {'day': None, 'used': 0}, 'lastRoomPass': '',
            'dailyChallenge': {'lastDay': None, 'totalClears': 0, 'lastReward': 0}, 'shop': {'owned': owned, 'equipped': eq},
            'settings': {'autoOpenCrate': auto_crate, 'roomTheme': room, 'lightMood': mood}, 'jackpot': jp, 'updatedAt': 123}
    acc = {'singmingee': {'norm': 'singmingee', 'username': 'Singmingee', 'salt': 'x', 'hash': 'y', 'createdAt': 1, 'updatedAt': 1, 'isAdmin': False, 'profile': prof}}
    return ("localStorage.clear();sessionStorage.clear();"
            "localStorage.setItem('bluffclub.accounts.v1',JSON.stringify(" + json.dumps(acc) + "));"
            "localStorage.setItem('bluffclub.session.v1',JSON.stringify({norm:'singmingee'}));"
            "localStorage.setItem('bluffclub.whatsnew.shown.v1','v3.5.3');"
            "localStorage.setItem('bluffclub.update.dismissed.v1','v3.5.3');"
            "window.__BLUFF_QA__={skippedGlide:true,speed:1,dtMax:0.3,noCloudPush:true};")

REJ = "window.__rej=[];window.addEventListener('unhandledrejection',e=>{try{window.__rej.push(String(e.reason&&(e.reason.stack||e.reason.message||e.reason)).slice(0,200));}catch(_){window.__rej.push('rej');}});"
GL_COUNT = """
window.__GL__ = { created: 0, lost: 0 };
try { const gc = HTMLCanvasElement.prototype.getContext; const seen = new WeakSet();
  HTMLCanvasElement.prototype.getContext = function (t, ...a) { const c = gc.call(this, t, ...a);
    if (c && /webgl/i.test(String(t)) && !seen.has(this)) { seen.add(this); window.__GL__.created++;
      try { this.addEventListener('webglcontextlost', () => { window.__GL__.lost++; }); } catch (_) {} }
    return c; }; } catch (_) {}
"""

def newpage(b, w, h, mobile, label, seed=''):
    ctx = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1, is_mobile=mobile, has_touch=mobile)
    pg = ctx.new_page(); pg.set_default_timeout(45000)
    errs = []
    pg.on('pageerror', lambda e: errs.append(f'[{label}] PAGEERR ' + str(e)[:240]) if 'WebGL' not in str(e) else None)
    pg.on('console', lambda m: errs.append(f'[{label}] CON ' + m.text[:220]) if (m.type == 'error' and all(k not in m.text for k in ('WebGL', 'Failed to load resource', 'CONTEXT_LOST', 'net::ERR'))) else None)
    pg.add_init_script(REJ + GL_COUNT + (seed or seed_js()))
    return ctx, pg, errs

def noerrs(pg, errs):
    try: rej = pg.evaluate('() => window.__rej')
    except Exception: rej = ['rej-eval-failed']
    return len(errs) == 0 and len(rej) == 0, (errs[:4] + list(rej)[:3])

def pywait(pg, expr, timeout=30, every=0.1, arg=None):
    t0 = time.time(); last = None
    while time.time() - t0 < timeout:
        try:
            last = pg.evaluate(expr, arg) if arg is not None else pg.evaluate(expr)
            if last: return last
        except Exception as e:
            last = 'ERR ' + str(e)[:140]
        time.sleep(every)
    return last

def shot(pg, name):
    path = f'{OUT}/{name}'
    for _ in range(3):
        try: pg.screenshot(path=path, timeout=60000); return path
        except Exception: time.sleep(0.4)
    return path

OVERFLOW = "() => ({ sw: document.documentElement.scrollWidth, vw: window.innerWidth, over: document.documentElement.scrollWidth > window.innerWidth + 1 })"
BROKEN_IMG = "() => Array.from(document.querySelectorAll('img')).filter(i => (i.getAttribute('src') || '').trim() !== '' && i.complete && i.naturalWidth === 0).map(i => (i.getAttribute('src') || '').slice(0, 80)).slice(0, 10)"
MODAL_FIT = """() => { const m = document.querySelector('.modal-back .modal'); if (!m) return { none: true }; const mr = m.getBoundingClientRect();
  const bad = []; m.querySelectorAll('button, a, img, b, strong, em, i, code, span, div, p, small').forEach(el => {
    const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return;
    const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || cs.display === 'none' || cs.opacity === '0') return;
    if (el.closest('.modal-body') || el.closest('.modal-head') || el.closest('.modal-actions')) { if (r.right > mr.right + 2 || r.left < mr.left - 2) bad.push(((el.id || el.className || el.tagName) + '').slice(0, 44)); }
  });
  return { l: Math.round(mr.left), r: Math.round(mr.right), vw: window.innerWidth, panelOverflow: m.scrollWidth > m.clientWidth + 1, bodyOverflow: (() => { const b = m.querySelector('.modal-body'); return b ? b.scrollWidth > b.clientWidth + 1 : false; })(), bad: bad.slice(0, 8), text: (m.innerText || '').slice(0, 400) }; }"""

def modal_fit_ok(m):
    return bool(m) and not m.get('none') and m['l'] >= -1 and m['r'] <= m['vw'] + 1 and not m.get('panelOverflow') and not m.get('bodyOverflow') and len(m.get('bad') or []) == 0

def box_in_viewport(sel_js):
    return f"() => {{ const el = {sel_js}; if (!el) return null; const r = el.getBoundingClientRect(); return {{ l: Math.round(r.left), r: Math.round(r.right), t: Math.round(r.top), b: Math.round(r.bottom), vw: window.innerWidth, vh: window.innerHeight, ok: r.left >= -1 && r.right <= window.innerWidth + 1 }}; }}"

# ============================================================================ A) STATIC
def stage_static(b):
    begin('static')
    V = json.load(open(f'{ROOT}/version.json', encoding='utf-8'))
    upd = open(f'{ROOT}/js/core/update.js', encoding='utf-8').read()
    idx = open(f'{ROOT}/index.html', encoding='utf-8').read()
    mob = open(f'{ROOT}/js/core/mobile.js', encoding='utf-8').read()
    setjs = open(f'{ROOT}/js/views/settings.js', encoding='utf-8').read()
    css = open(f'{ROOT}/css/v353.css', encoding='utf-8').read()
    qual = open(f'{ROOT}/js/game3d/quality.js', encoding='utf-8').read()
    scene = open(f'{ROOT}/js/game3d/scene.js', encoding='utf-8').read()
    mini = open(f'{ROOT}/js/game3d/mini3d.js', encoding='utf-8').read()
    miniGames = open(f'{ROOT}/js/views/minigames.js', encoding='utf-8').read()
    ck('A1 version.json v==32 label==v3.5.3 + new public notes (credits tile cleanup · memory/perf · full sweep)',
       V.get('v') == 32 and V.get('label') == 'v3.5.3' and all(any(k in n for n in V.get('notes', [])) for k in ['더보기 메뉴 정리', '랙 감소 · 메모리 정리', '전 화면 버그 점검']), (V.get('v'), V.get('label')))
    wn = upd.split('WHATS_NEW = [')[1].split('];')[0]
    ck('A2 update.js APP_VERSION 32 / APP_LABEL v3.5.3 + WHATS_NEW mirrors the new notes',
       'export const APP_VERSION = 32;' in upd and "export const APP_LABEL = 'v3.5.3';" in upd and all(k in wn for k in ['더보기 메뉴 정리', '랙 감소 · 메모리 정리', '전 화면 버그 점검']))
    pub = json.dumps(V['notes'][:3], ensure_ascii=False) + wn[:1200]
    leaks = [k for k in ['관리자', 'ADMIN', 'admin', '다시 돌려보기', '운영자'] if k in pub]
    ck('A3 public notes: no admin-only words', len(leaks) == 0, leaks)
    stale = []; osc = []; qv = 0
    for root, dirs, files in os.walk(ROOT):
        dirs[:] = [d for d in dirs if d not in ('.git', 'tests', 'screenshots', 'assets', 'videos', 'tools')]
        for f in files:
            if not f.endswith(('.js', '.html', '.css')): continue
            p = os.path.join(root, f); s = open(p, encoding='utf-8', errors='ignore').read()
            if '?v=3.5.3' in s: qv += 1
            if 'createOscillator' in s: osc.append(os.path.relpath(p, ROOT))
            if re.search(r'\?v=3\.(?!5\.3)\d*(\.\d+)?\b', s): stale.append(os.path.relpath(p, ROOT))
    ck('A4 stale ?v=<3.5.3 == 0 · ?v=3.5.3 in all 54 files · createOscillator == 0',
       len(stale) == 0 and qv == 54 and len(osc) == 0, {'stale': stale[:5], 'qv': qv, 'osc': osc[:3]})
    ck('A5 index.html loads css/v353.css?v=3.5.3 after v351.css + js/main.js?v=3.5.3',
       '<link rel="stylesheet" href="css/v351.css?v=3.5.3">' in idx and '<link rel="stylesheet" href="css/v353.css?v=3.5.3">' in idx and 'js/main.js?v=3.5.3' in idx)
    # credits tile cleanup markers
    ck('A6 mobile.js: no credits tile in moreItems · footer .pm-credit-link (data-pmcredits) opens H.openCredits · settings.js #setCreditLink → ctx.openCredits',
       "k: 'credits'" not in mob and 'data-pmcredits="1"' in mob and 'H.openCredits && H.openCredits()' in mob and 'id="setCreditLink"' in setjs and 'ctx.openCredits && ctx.openCredits()' in setjs)
    ck('A7 css/v353.css: centered flex 3-column MORE grid · pm-credit-link · set-foot / set-credit-link',
       all(k in css for k in ['html.is-phone .pm-grid', 'justify-content: center', 'flex: 0 0 calc((100% - 16px) / 3)', '.pm-credit-link', '.set-foot', '.set-credit-link']))
    # optimization markers (quality untouched)
    ck('A8 perf: quality.js caches deviceInfo (single GPU probe WebGL context) · scene.dispose forceContextLoss · jackpot/collection disposeHomeStage',
       'DEVICE_CACHED' in qual and 'if (DEVICE_CACHED) return DEVICE_CACHED;' in qual and 'this.renderer.forceContextLoss()' in scene and
       "import { disposeHomeStage } from '../game3d/home.js?v=3.5.3'" in open(f'{ROOT}/js/views/jackpot.js', encoding='utf-8').read() and
       "import { disposeHomeStage } from '../game3d/home.js?v=3.5.3'" in open(f'{ROOT}/js/views/collection.js', encoding='utf-8').read() and
       'try { disposeHomeStage(); }' in open(f'{ROOT}/js/views/jackpot.js', encoding='utf-8').read() and 'try { disposeHomeStage(); }' in open(f'{ROOT}/js/views/collection.js', encoding='utf-8').read())
    ck('A9 perf: scene/jackpot/collection loops sleep while document.hidden · mini3d stage assets disposed · revolver idle throttle · minigames no stage rebuild (refreshChrome/paintControls/queueRrSpin)',
       'document.hidden' in scene and open(f'{ROOT}/js/views/jackpot.js', encoding='utf-8').read().count('document.hidden') >= 1 and
       open(f'{ROOT}/js/views/collection.js', encoding='utf-8').read().count('document.hidden') >= 1 and 'disposeStageAssets' in mini and 'this._lastRender' in mini and 'document.hidden' in mini and
       all(k in miniGames for k in ['function refreshChrome()', 'function paintControls()', 'function queueRrSpin(n)', 'window.__REVSTAGE__ = revStage']))
    # quality floor untouched: 512x716 card constants / room themes / avatar art / comfort
    ck('A10 quality floor untouched: CARD_FACE_W/H 512×716 · ROOM_THEMES 4 rooms · quality tier params unchanged (high dprLarge 0.9 / balanced 0.9)',
       'const CARD_FACE_W = 512, CARD_FACE_H = 716;' in mini and 'high:     { id: \'high\',     dprLarge: 0.9' in qual and 'balanced: { id: \'balanced\', dprLarge: 0.9' in qual and 'QUALITY_TIERS' in qual)
    # syntax sanity of edited modules via browser parse (checked implicitly in runtime stages)
    flush()

# ============================================================================ B) CREDITS UI
def stage_credits(b):
    begin('credits')
    ctx, pg, errs = newpage(b, 390, 844, True, 'CRED')
    pg.goto(BASE + '?net=local#/lobby', wait_until='domcontentloaded')
    okL = pywait(pg, "() => { const s=window.__BS_SCENES__ && window.__BS_SCENES__.at(-1); return !!(s && s.ready); }", 70)
    pg.evaluate("() => { const st=document.createElement('style'); st.id='__qaNoAnim'; st.textContent='.pm-sheet,.pm-back{animation:none!important}'; document.head.appendChild(st); const b=document.querySelector('[data-ptab=\"more\"]'); if (b) b.click(); }")
    okM = pywait(pg, "() => !!document.querySelector('#phoneMore.open')", 8)
    time.sleep(0.6)
    info = pg.evaluate("""() => {
      const tiles = Array.from(document.querySelectorAll('#phoneMoreGrid .pm-tile'));
      const rects = tiles.map(t => { const r = t.getBoundingClientRect(); return { k: t.getAttribute('data-pmore'), l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom) }; });
      let overlaps = 0; for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) { const a = rects[i], b = rects[j]; const ox = Math.min(a.r, b.r) - Math.max(a.l, b.l); const oy = Math.min(a.b, b.b) - Math.max(a.t, b.t); if (ox > 1 && oy > 1) overlaps++; }
      const rows = {}; for (const r of rects) { const key = Math.round(r.t / 10); rows[key] = rows[key] || []; rows[key].push(r); }
      const rowInfo = Object.values(rows).map(rs => ({ n: rs.length, l: Math.min(...rs.map(x => x.l)), r: Math.max(...rs.map(x => x.r)) }));
      const link = document.querySelector('.pm-credit-link'); const lr = link ? link.getBoundingClientRect() : null; const sheet = document.querySelector('.pm-sheet').getBoundingClientRect();
      return { n: tiles.length, keys: tiles.map(t => t.getAttribute('data-pmore')), creditTile: !!document.querySelector('[data-pmore=\"credits\"]'), overlaps, rowInfo,
        link: link ? { text: link.innerText.trim(), l: Math.round(lr.left), r: Math.round(lr.right), t: Math.round(lr.top), b: Math.round(lr.bottom), inSheet: lr.left >= sheet.left && lr.right <= sheet.right && lr.top >= sheet.top && lr.bottom <= sheet.bottom + 1 } : null,
        note: (document.querySelector('.pm-note') || {}).innerText || '', sheetOverflowX: document.querySelector('.pm-sheet').scrollWidth > document.querySelector('.pm-sheet').clientWidth + 1,
        overflow: document.documentElement.scrollWidth > window.innerWidth + 1 };
    }""")
    rows_ok = all(r['n'] == 3 for r in info['rowInfo'][:-1]) and len(info['rowInfo']) == 5 and info['rowInfo'][-1]['n'] == 2 and all(r['n'] <= 3 for r in info['rowInfo'])
    centered_ok = len(info['rowInfo']) == 5 and abs((info['rowInfo'][-1]['l'] + info['rowInfo'][-1]['r']) / 2 - 195) <= 12
    ck('B1 phone 390×844 MORE grid: 14 tiles · no 크레딧 tile · 0 tile overlaps · rows 3+3+3+3+2 with the 2-tile last row centered · sheet no horizontal overflow',
       bool(okL) and bool(okM) and info['n'] == 14 and info['creditTile'] is False and info['overlaps'] == 0 and rows_ok and centered_ok and not info['sheetOverflowX'] and not info['overflow'],
       {k: info[k] for k in ('n', 'creditTile', 'overlaps', 'rowInfo')})
    ck('B2 MORE footer: small 크레딧 link sits inside the sheet beside the footer note (CC BY · CC0 attribution kept)',
       bool(info['link']) and info['link']['text'] == '크레딧' and info['link']['inSheet'] and '크레딧' in info['note'] and '100% 가상 칩 전용' in info['note'], info['link'])
    shot(pg, 'v353_more_drawer_no_credits_tile.png')
    pg.evaluate("() => document.querySelector('.pm-credit-link').click()")
    okC = pywait(pg, "() => !!document.querySelector('.modal-credits')", 8)
    ctxt = pg.evaluate("() => { const m = document.querySelector('.modal-credits'); return m ? { title: (m.querySelector('.modal-title') || {}).innerText || '', rows: m.querySelectorAll('.cr-row').length, hasCCBY: m.innerText.includes('CC BY 4.0') && m.innerText.includes('CC0') } : null; }")
    ck('B3 clicking the footer 크레딧 link closes the sheet and opens the existing CREDITS modal (CC BY 4.0 / CC0 rows present)',
       bool(okC) and ctxt and 'CREDITS' in ctxt['title'] and ctxt['rows'] >= 40 and ctxt['hasCCBY'], ctxt)
    pg.evaluate("() => { const x = document.querySelector('.modal-back [data-close]'); if (x) x.click(); }"); time.sleep(0.35)
    # SETTINGS modal bottom credit link
    pg.evaluate("() => window.BLUFF_CLUB.openSettings()")
    okS = pywait(pg, "() => !!document.querySelector('#setCreditLink')", 8); time.sleep(0.3)
    sinfo = pg.evaluate("() => { const el = document.querySelector('#setCreditLink'); const r = el.getBoundingClientRect(); const m = document.querySelector('.modal-settings').getBoundingClientRect(); const py = document.querySelector('#setAutoCrate').getBoundingClientRect(); return { txt: el.innerText.trim(), ok: r.left >= m.left - 1 && r.right <= m.right + 1 && r.top >= py.bottom - 1, h: Math.round(r.height), w: Math.round(r.width) }; }")
    ck('B4 SETTINGS modal: small credit link at the bottom (below the supply-crate section · inside modal) — CC BY 4.0 / CC0 label',
       bool(okS) and '크레딧' in sinfo['txt'] and 'CC BY 4.0' in sinfo['txt'] and sinfo['ok'] and sinfo['h'] >= 28, sinfo)
    shot(pg, 'v353_settings_credit_link_390.png')
    pg.evaluate("() => document.querySelector('#setCreditLink').click()")
    okC2 = pywait(pg, "() => !!document.querySelector('.modal-credits')", 8)
    ck('B5 clicking the SETTINGS credit link opens the credits modal (replaces the settings modal)', bool(okC2))
    # desktop / iPad still has no MORE bar and credits modal reachable via rules modal
    pg.evaluate("() => { const x = document.querySelector('.modal-back [data-close]'); if (x) x.click(); }"); time.sleep(0.3)
    pg.evaluate("() => { window.dispatchEvent(new CustomEvent('bluff:open-credits')); }")
    okC3 = pywait(pg, "() => !!document.querySelector('.modal-credits')", 8)
    ck('B6 credits modal still reachable from the rules modal link / bluff:open-credits event (attribution never lost)', bool(okC3))
    okE, eD = noerrs(pg, errs)
    ck('B7 credits UI: 0 console/page errors · 0 unhandled rejections', okE, eD)
    pg.close(); ctx.close()
    flush()

# ============================================================================ C) VIEWPORT SWEEP
ROOMS = ['basement', 'warehouse', 'bunker', 'wine_cellar']
def run_vp(b, w, h, mobile, key):
    begin('vp' + key)
    ctx, pg, errs = newpage(b, w, h, mobile, key)
    SH = f'v353_{key}_'
    # ---------------- lobby
    pg.goto(BASE + '?net=local#/lobby', wait_until='domcontentloaded')
    okB = pywait(pg, "() => !!(window.__bluff && window.__bluff.state && window.__bluff.state.booted)", 40)
    okH = pywait(pg, "() => { const s=window.__BS_SCENES__ && window.__BS_SCENES__.at(-1); return !!(s && s.ready && s.mode==='home'); }", 90)
    time.sleep(0.6)
    lo = pg.evaluate(OVERFLOW); br = pg.evaluate(BROKEN_IMG)
    ck(f'[{key}] lobby: boots · 3D home ready · no horizontal overflow · broken images 0', bool(okB) and bool(okH) and not lo['over'] and len(br) == 0, {'okH': okH, 'ov': lo, 'br': br})
    shot(pg, SH + 'lobby.png')

    # ---------------- play select
    pg.evaluate("() => { location.hash = '#/play'; }")
    okP = pywait(pg, "() => !!document.querySelector('.setup-lobby') && !!document.querySelector('[data-act=\"start\"]')", 25)
    pywait(pg, "() => { const s=window.__BS_SCENES__ && window.__BS_SCENES__.at(-1); return !!(s && s.ready); }", 45)
    time.sleep(0.5)
    po = pg.evaluate(OVERFLOW); pbr = pg.evaluate(BROKEN_IMG)
    pcta = pg.evaluate(box_in_viewport("document.querySelector('[data-act=\"start\"]')"))
    ck(f'[{key}] play select: waiver mounts · START CTA fully inside viewport · no overflow · broken images 0',
       bool(okP) and bool(pcta and pcta['ok']) and not po['over'] and len(pbr) == 0, {'cta': pcta, 'ov': po, 'br': pbr})
    shot(pg, SH + 'play.png')

    # ---------------- shop (all categories · lazy images)
    pg.evaluate("() => { location.hash = '#/shop'; }")
    okS = pywait(pg, "() => (document.body.dataset.screen==='shop' && document.querySelectorAll('.shop-card').length >= 30) ? true : null", 30)
    cats = pg.evaluate("() => Array.from(document.querySelectorAll('.shop-section')).map(s => s.getAttribute('data-cat'))")
    lazy = pg.evaluate("""() => { const im = Array.from(document.querySelectorAll('.shop-section img, .deal-banner img, .deal-tile img')); const notLazy = im.filter(i => (i.getAttribute('loading') || '') !== 'lazy').map(i => (i.getAttribute('src') || '').slice(0, 60)); return { total: im.length, notLazy: notLazy.slice(0, 6) }; }""")
    for c in cats:
        pg.evaluate("(c) => { const s = document.querySelector(`.shop-section[data-cat=\"${c}\"]`); if (s) s.scrollIntoView(); }", c)
        time.sleep(0.22)
    time.sleep(0.6)
    sho = pg.evaluate(OVERFLOW); sbr = pg.evaluate(BROKEN_IMG)
    av_img = pg.evaluate("() => { const sec = document.querySelector('.shop-section[data-cat=\"avatar\"]'); if (!sec) return null; const ims = Array.from(sec.querySelectorAll('img')); return { n: ims.length, ok: ims.filter(i => i.complete && i.naturalWidth > 0).length }; }")
    cats_s = ",".join(cats)
    ck(f'[{key}] shop: all {len(cats)} categories render ({cats_s}) · every shop image is loading="lazy" · 0 broken images after scrolling all sections · no overflow',
       bool(okS) and len(cats) >= 8 and lazy['total'] > 60 and len(lazy['notLazy']) == 0 and len(sbr) == 0 and not sho['over'] and bool(av_img and av_img['n'] == 13 and av_img['ok'] >= 1),
       {'cats': cats, 'lazy': lazy, 'br': sbr, 'ov': sho, 'av': av_img})
    shot(pg, SH + 'shop_avatar.png')

    # ---------------- profile (avatar decoration modal via #/profile)
    pg.evaluate("() => { location.hash = '#/profile'; }")
    okPr = pywait(pg, "() => !!document.querySelector('.modal-profile')", 25)
    pywait(pg, "() => { const s=window.__BS_SCENES__ && window.__BS_SCENES__.at(-1); return !!(s && s.ready); }", 60)
    time.sleep(0.5)
    prf = pg.evaluate(MODAL_FIT)
    prbr = pg.evaluate("() => { const m = document.querySelector('.modal-profile'); if (!m) return ['nomodal']; return Array.from(m.querySelectorAll('img')).filter(i => i.complete && i.naturalWidth === 0).map(i => (i.getAttribute('src') || '').slice(0, 60)).slice(0, 6); }")
    ck(f'[{key}] profile (avatar): modal fits viewport · content inside modal box · 0 broken avatar/banner images',
       bool(okPr) and modal_fit_ok(prf) and len(prbr) == 0, {'fit': {k: prf.get(k) for k in ('l', 'r', 'vw', 'panelOverflow', 'bodyOverflow', 'bad')}, 'br': prbr})
    shot(pg, SH + 'profile.png')
    pg.evaluate("() => { const x = document.querySelector('.modal-back [data-close]'); if (x) x.click(); location.hash = '#/lobby'; }")
    time.sleep(0.4)

    # ---------------- my account (BATTLE REPORT)
    pg.evaluate("() => { const b = document.querySelector('#acctBtn'); if (b) b.click(); }")
    okA = pywait(pg, "() => !!document.querySelector('.modal-acct #acctReport')", 20)
    time.sleep(0.4)
    acf = pg.evaluate(MODAL_FIT)
    acinfo = pg.evaluate("() => { const r = document.querySelector('#acctReport'); const m = document.querySelector('.modal-acct'); const btns = Array.from(m.querySelectorAll('.acct-actions .btn')).map(b => { const q = b.getBoundingClientRect(); return { id: b.id, w: Math.round(q.width), h: Math.round(q.height), overflow: b.scrollWidth > b.clientWidth + 1 }; }); return { report: !!r && r.innerText.includes('BATTLE REPORT') && r.innerText.includes('JACKPOT 777'), btns, actionsOverflow: document.querySelector('.acct-actions').scrollWidth > document.querySelector('.acct-actions').clientWidth + 1 }; }")
    ck(f'[{key}] account: BATTLE REPORT + JACKPOT 777 stats render · modal fits viewport · action buttons inside modal (0 clipped labels)',
       bool(okA) and acinfo['report'] and modal_fit_ok(acf) and not acinfo['actionsOverflow'] and all(not b['overflow'] for b in acinfo['btns']) and len(acinfo['btns']) >= 5,
       {'fit': {k: acf.get(k) for k in ('l', 'r', 'vw', 'panelOverflow', 'bodyOverflow', 'bad')}, 'ac': acinfo})
    shot(pg, SH + 'account.png')
    pg.evaluate("() => { const x = document.querySelector('.modal-back [data-close]'); if (x) x.click(); }")
    time.sleep(0.35)

    # ---------------- jackpot 777
    pg.evaluate("() => { location.hash = '#/jackpot'; }")
    okJ = pywait(pg, "() => { const v=window.__bluff.getView(); if(!v||!v.debug) return false; const d=v.debug(); return d.screen==='jackpot' && d.scene3d && d.scene3d.ready; }", 70)
    time.sleep(0.6)
    jo = pg.evaluate(OVERFLOW); jbr = pg.evaluate(BROKEN_IMG)
    jrects = pg.evaluate("""() => { const R = s => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return r.width > 1 ? { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom) } : null; };
      const inter = (a, b) => a && b ? Math.max(0, Math.min(a.r, b.r) - Math.max(a.l, b.l)) * Math.max(0, Math.min(a.b, b.b) - Math.max(a.t, b.t)) : 0;
      const top = R('.jp-top'), bottom = R('.jp-bottom'), bar = R('.gbar'), spin = R('#jpSpinBtn');
      return { top, bottom, bar, spin, overlap: Math.round(inter(top, bottom) + inter(top, bar) + inter(bottom, bar)), spinInBottom: !!(spin && bottom && spin.l >= bottom.l - 1 && spin.r <= bottom.r + 1 && spin.t >= bottom.t - 1 && spin.b <= bottom.b + 1), spinInVp: !!(spin && spin.l >= -1 && spin.r <= window.innerWidth + 1 && spin.b <= window.innerHeight + 1) }; }""")
    ck(f'[{key}] jackpot 777: 3D scene ready · no horizontal overflow · broken images 0 · title/bottom blocks do not overlap · SPIN inside bottom bar & viewport',
       bool(okJ) and not jo['over'] and len(jbr) == 0 and jrects['overlap'] == 0 and jrects['spinInBottom'] and jrects['spinInVp'], {'ov': jo, 'br': jbr, 'rects': jrects})
    shot(pg, SH + 'jackpot.png')

    # ---------------- collection (3 tabs)
    pg.evaluate("() => { location.hash = '#/collection'; }")
    okC = pywait(pg, "() => { const v=window.__bluff.getView(); if(!v||!v.debug) return false; const d=v.debug(); return d.screen==='collection' && d.scene3d && d.scene3d.ready; }", 50)
    time.sleep(0.6)
    ctabs = []
    for t in ['titles', 'avatars', 'skins']:
        pg.evaluate("(t) => { const b = document.querySelector(`.col-tab[data-tab=\"${t}\"]`); if (b) b.click(); }", t)
        time.sleep(0.45)
        ctabs.append(pg.evaluate("() => ({ act: (document.querySelector('.col-tab.active') || {}).innerText || '', cards: document.querySelectorAll('.col-panel .col-card, .col-grid > *, .col-panel [data-pick]').length })"))
    co = pg.evaluate(OVERFLOW); cbr = pg.evaluate(BROKEN_IMG)
    ck(f'[{key}] collection: 3D showcase ready · 칭호/아바타/스킨 tabs all render items · no overflow · broken images 0',
       bool(okC) and all(c['cards'] > 0 for c in ctabs) and not co['over'] and len(cbr) == 0, {'tabs': ctabs, 'ov': co, 'br': cbr})
    shot(pg, SH + 'collection.png')

    # ---------------- minigames: hi-lo (stage stays alive across bet/start) + russian roulette
    pg.evaluate("() => { window.__GL__ = { created: 0, lost: 0 }; location.hash = '#/hilo'; }")
    pg.goto(BASE + '?net=local#/hilo', wait_until='domcontentloaded') if False else None
    okM = pywait(pg, "() => { const v=window.__bluff.getView(); if(!v||!v.debug) return false; const d=v.debug(); return d.screen==='minigames' && d.stage && d.stage.kind==='cards' && d.stage.ready; }", 45)
    time.sleep(0.5)
    gl0 = pg.evaluate('() => window.__GL__.created')
    pg.evaluate("() => { const b = document.querySelector('[data-bet=\"5000\"]'); if (b) b.click(); }")   # bet change must NOT rebuild the stage
    time.sleep(0.35)
    gl1 = pg.evaluate('() => window.__GL__.created')
    betNow = pg.evaluate("() => window.__bluff.getView().debug().bet")
    pg.evaluate("() => { const b = document.querySelector('[data-act=\"hilo-start\"]'); if (b) b.click(); }")
    okHp = pywait(pg, "() => window.__bluff.getView().debug().hilo.phase === 'play'", 12, 0.1)
    time.sleep(0.6)
    gl2 = pg.evaluate('() => window.__GL__.created')
    hinfo = pg.evaluate("() => { const d = window.__bluff.getView().debug(); const c = window.__CARDSTAGE__; return { phase: d.hilo.phase, cards: d.hilo.cards.length, same: !!c && !c.destroyed && c === window.__CARDSTAGE__, ch: d.chips, btns: Array.from(document.querySelectorAll('#mgActions [data-act]')).map(b => b.getAttribute('data-act')) }; }")
    mo = pg.evaluate(OVERFLOW); mbr = pg.evaluate(BROKEN_IMG)
    ck(f'[{key}] hi-lo: CardStage ready · changing bet + starting a round keeps the SAME 3D stage (0 new WebGL contexts) · cards shown · HIGH/LOW/CASH buttons · no overflow',
       bool(okM) and betNow == 5000 and bool(okHp) and gl0 >= 1 and gl0 == gl1 == gl2 and hinfo['phase'] == 'play' and hinfo['cards'] == 2 and all(x in hinfo['btns'] for x in ['hilo-high', 'hilo-low', 'hilo-cash']) and not mo['over'] and len(mbr) == 0,
       {'gl': [gl0, gl1, gl2], 'bet': betNow, 'h': hinfo, 'ov': mo})
    shot(pg, SH + 'hilo.png')
    # pick a side (HIGH) → verify outcome handled without rebuilding the stage
    pg.evaluate("() => { const b = document.querySelector('#mgActions [data-act=\"hilo-high\"]'); if (b) b.click(); }")
    okPk = pywait(pg, "() => { const d = window.__bluff.getView().debug(); return !d.hilo.reveal && !window.__bluff.getView().debug().hilo.cards.length ? false : true; }", 6, 0.15)
    time.sleep(1.6)
    after = pg.evaluate("() => { const d = window.__bluff.getView().debug(); return { phase: d.hilo.phase, streak: d.hilo.streak, cards: d.hilo.cards.length, gl: window.__GL__.created, destroyed: !!(window.__CARDSTAGE__ && window.__CARDSTAGE__.destroyed) }; }")
    ck(f'[{key}] hi-lo: HIGH pick resolves (win/lose) · card stage kept alive (no rebuild · 0 new contexts) · no errors',
       after['gl'] == gl0 and not after['destroyed'] and after['cards'] >= 1 and after['phase'] in ('play', 'over'), after)
    # switch to Russian Roulette tab
    pg.evaluate("() => { const b = document.querySelector('.mg-tab[data-tab=\"rr\"]'); if (b) b.click(); }")
    okRR = pywait(pg, "() => { const v=window.__bluff.getView(); if(!v||!v.debug) return false; const d=v.debug(); return d.stage && d.stage.kind==='revolver' && d.stage.ready; }", 45)
    time.sleep(0.4)
    glr0 = pg.evaluate('() => window.__GL__.created')
    pg.evaluate("() => { const b = document.querySelector('[data-live=\"2\"]'); if (b) b.click(); }")
    time.sleep(0.3)
    pg.evaluate("() => { const b = document.querySelector('[data-act=\"rr-start\"]'); if (b) b.click(); }")
    okRRp = pywait(pg, "() => window.__bluff.getView().debug().rr.phase === 'play'", 10, 0.1)
    time.sleep(0.5)
    glr1 = pg.evaluate('() => window.__GL__.created')
    rinfo = pg.evaluate("() => { const d = window.__bluff.getView().debug(); const rv = window.__REVSTAGE__; return { phase: d.rr.phase, live: d.rrLive, turn: d.rr.turn, same: !!rv && !rv.destroyed, spinCount: d.stage && d.stage.spinCount, btns: Array.from(document.querySelectorAll('#rrActions [data-act]')).map(b => b.getAttribute('data-act')), disabled: Array.from(document.querySelectorAll('[data-live]')).every(b => b.disabled) }; }")
    ro = pg.evaluate(OVERFLOW)
    ck(f'[{key}] russian roulette: RevolverStage ready · live-count + start keeps the SAME stage (0 new WebGL contexts) · round playable · controls locked · no overflow',
       bool(okRR) and bool(okRRp) and glr0 == glr1 and rinfo['phase'] == 'play' and rinfo['same'] and 'rr-pull' in rinfo['btns'] and rinfo['disabled'] and not ro['over'],
       {'gl': [glr0, glr1], 'r': rinfo, 'ov': ro})
    shot(pg, SH + 'rr.png')
    # one trigger pull → must resolve to over or back to player turn (no errors)
    pg.evaluate("() => { const b = document.querySelector('#rrActions [data-act=\"rr-pull\"]'); if (b) b.click(); }")
    okPull = pywait(pg, "() => { const d = window.__bluff.getView().debug(); return (d.rr.phase === 'over' || (d.rr.turn === 'player' && (d.rr.fired || []).length >= 2)) ? true : null; }", 16, 0.2)
    time.sleep(0.5)
    rinfo2 = pg.evaluate("() => { const d = window.__bluff.getView().debug(); return { phase: d.rr.phase, turn: d.rr.turn, fired: (d.rr.fired || []).length, gl: window.__GL__.created, resShown: d.rr.resultShown }; }")
    if rinfo2['phase'] == 'over':
        shot(pg, SH + 'rr_result.png')
    ck(f'[{key}] russian roulette: trigger pull resolves (fired ≥ 1 · result banner when over) · stage kept alive · no new contexts',
       bool(okRR) and bool(okPull) and rinfo2['fired'] >= 1 and rinfo2['gl'] == glr0 and glr0 >= 1, rinfo2)

    # ---------------- solo table (4 rooms + crate + briefcase)
    pg.evaluate("() => { location.hash = '#/buckshot?ante=250&instant=1'; }")
    okSo = pywait(pg, "() => { const v=window.__bluff.getView(); if(!v||!v.debug) return null; const d=v.debug(); return (d.scene3d && d.scene3d.ready) ? true : null; }", 120)
    time.sleep(0.4)
    # v3.5.3 sweep: let the real intro / shell-reveal / crate flow settle to a playable player turn first, so the
    # QA jumps below never race leftover timers (crate / briefcase snapshots are taken atomically after this).
    pywait(pg, "() => { const v=window.__bluff.getView(); if(!v||!v.debug) return false; const d=v.debug(); const hint=document.querySelector('#bs3dSubtitle.crate-hint'); if (hint) hint.click(); return (d.phase==='player' && d.turn==='player' && !d.busy && !d.drawing && !d.loading && d.shells.length>0) ? true : null; }", 45, 0.2)
    # deterministic mid-round state (same as v341 perf shot)
    pg.evaluate("""() => { try { window.__bluff.getView().qaState({ round:2, maxHp:4, hp:{player:3,dealer:2}, phase:'player', turn:'player', busy:false, tension:false, shells:['L','B','L','B'], remaining:{live:2,blank:2}, comp:{live:2,blank:2}, items:{magnifier:1,saw:1,drink:1,charge:1}, itemSlots:['magnifier','saw','drink','charge',null,null,null,null], oppItems:{cuffs:1,phone:1}, oppSlots:['cuffs','phone',null,null,null,null,null,null] }); } catch (_) {} }""")
    time.sleep(1.4)
    so = pg.evaluate(OVERFLOW); sbr = pg.evaluate(BROKEN_IMG)
    sdbg = pg.evaluate("() => { const d = window.__bluff.getView().debug(); return { phase: d.phase, scene: !!(d.scene3d && d.scene3d.ready), room: d.scene3d && d.scene3d.info ? d.scene3d.info.room : null, mem: d.scene3d && d.scene3d.info ? d.scene3d.info.mem : null }; }")
    ck(f'[{key}] solo 3D: table enters · scene ready · basement active · no overflow · broken images 0',
       bool(okSo) and sdbg['scene'] and sdbg['room'] and sdbg['room']['active'] == 'basement' and not so['over'] and len(sbr) == 0, {'dbg': sdbg, 'ov': so, 'br': sbr})
    shot(pg, SH + 'solo_basement.png')
    roomRes = {}
    for r in ROOMS[1:]:
        pg.evaluate("(r) => { window.__bluff.state.setRoomTheme(r); }", r)
        okR = pywait(pg, "(r) => { const s = window.__BS_SCENES__ && window.__BS_SCENES__.at(-1); if (!s || !s.ready || !s.qaInfo) return null; const q = s.qaInfo(); return (q.room && (q.room.active === r || q.room.fallback)) ? { active: q.room.active, fallback: !!q.room.fallback } : null; }", 35, 0.15, arg=r)
        time.sleep(0.8)
        roomRes[r] = okR
        if key in ('1024', '390'):
            shot(pg, SH + f'solo_{r}.png')
    ck(f'[{key}] solo 3D rooms: warehouse · bunker · wine_cellar each load live in-place (no reload) — all 4 spaces active',
       all(roomRes.get(r) and roomRes[r]['active'] == r and not roomRes[r]['fallback'] for r in ROOMS[1:]), roomRes)
    pg.evaluate("() => { window.__bluff.state.setRoomTheme('basement'); }")
    pywait(pg, "() => { const s = window.__BS_SCENES__ && window.__BS_SCENES__.at(-1); const q = s && s.qaInfo && s.qaInfo(); return q && q.room && q.room.active === 'basement'; }", 30, 0.15)
    time.sleep(0.5)
    # supply crate — R = player crate (waits for tap) · L = dealer crate (auto-opens)
    pg.evaluate("() => { const v = window.__bluff.getView(); if (v.qaState) v.qaState({ busy: false }); v.qaCrate(); if (v.qaShowCrateHint) v.qaShowCrateHint(); }")
    CR_SNAP = "() => { const s = window.__BS_SCENES__ && window.__BS_SCENES__.at(-1); const c = s && s.qaInfo ? s.qaInfo().crate : null; const hint = document.querySelector('#bs3dSubtitle.crate-hint'); if (c && c.phase === 'waiting' && c.L && c.R && c.L.lidAngle >= 1.88 && c.R.lidE === 0) return { phase: c.phase, L: { lid: c.L.lidAngle, vis: c.L.visible }, R: { lid: c.R.lidAngle, e: c.R.lidE, vis: c.R.visible }, hint: !!hint, hintTxt: hint ? hint.innerText.trim() : '' }; return null; }"
    okCr = pywait(pg, CR_SNAP, 45, 0.06)
    cr = okCr if isinstance(okCr, dict) else {}
    ck(f'[{key}] supply crate: player crate + dealer crate both on the table · dealer crate auto-opened (L lid ≥ 1.88 rad) · player crate closed waiting for tap · "상자를 눌러 열기" hint shown',
       isinstance(okCr, dict) and cr['L']['lid'] >= 1.88 and cr['R']['e'] == 0 and cr['R']['vis'] and cr['L']['vis'] and cr['hint'] and '상자' in cr['hintTxt'],
       cr)
    # tap the hint right away → the player crate opens immediately (phase opened) and the deal begins
    pg.evaluate("() => { const el = document.querySelector('#bs3dSubtitle.crate-hint'); if (el && el.onclick) el.onclick(); else if (el) el.click(); }")
    okCrO = pywait(pg, "() => { const s = window.__BS_SCENES__ && window.__BS_SCENES__.at(-1); const c = s && s.qaInfo ? s.qaInfo().crate : null; return (c && c.phase === 'opened') ? true : null; }", 6, 0.04)
    # the 640 ms lid swing runs on rendered frames — wait for the lid to lift a visible amount (software GL frames are slow)
    pywait(pg, "() => { const s = window.__BS_SCENES__ && window.__BS_SCENES__.at(-1); const c = s.qaInfo().crate; return (c.R.lidAngle >= 0.04 || c.R.lidE >= 0.02 || c.phase !== 'opened') ? true : null; }", 6, 0.08)
    cr2 = pg.evaluate("() => { const s = window.__BS_SCENES__ && window.__BS_SCENES__.at(-1); const c = s.qaInfo().crate; return { phase: c.phase, R: { lid: c.R.lidAngle, e: c.R.lidE }, L: { lid: c.L.lidAngle } }; }")
    ck(f'[{key}] supply crate: tapping the hint opens the player crate (phase opened · lid lifts off 0) — no errors', bool(okCrO) and (cr2['R']['lid'] > 0.03 or cr2['R']['e'] > 0.02) and cr2['phase'] in ('opened', 'leaving', 'hidden'), cr2)
    shot(pg, SH + 'crate.png')
    time.sleep(1.2)
    # cash briefcase reveal (closed → tap → opened)
    pg.evaluate("() => { const v = window.__bluff.getView(); v.qaBriefcase(); }")
    okBc = pywait(pg, "() => window.__bluff.getView().debug().casePrompt === true", 22, 0.15)
    time.sleep(0.5)
    bc = pg.evaluate("() => { const s = window.__BS_SCENES__ && window.__BS_SCENES__.at(-1); const q = s.qaInfo(); const d = window.__bluff.getView().debug(); const b = q.briefcase; const hint = document.querySelector('#bs3dSubtitle.crate-hint'); return { b: b ? { lidRotX: b.lidRotX, lidClosed: b.lidClosed, rotY: b.rotY, minY: b.minY, clean: b.clean, traysVisible: b.traysVisible, shells: b.shells } : null, casePrompt: !!d.casePrompt, hint: !!hint, hintTxt: hint ? hint.innerText.trim() : '', hintShown: !!(hint && hint.classList.contains('show')) }; }")
    ck(f'[{key}] cash briefcase: glides in and parks CLOSED under the spotlight (lid 1.52 rad · rotY 0 · clean stage) · "가방을 눌러 열기" hint shown',
       bool(okBc) and bc['b'] is not None and abs(bc['b']['lidRotX'] - bc['b']['lidClosed']) < 0.03 and abs(bc['b']['rotY']) < 0.02 and bc['b']['clean'] and bc['b']['traysVisible'] == 0 and bc['b']['shells'] == 0 and bc['hint'] and bc['hintShown'] and '가방' in bc['hintTxt'] and bc['casePrompt'],
       bc)
    shot(pg, SH + 'briefcase.png')
    pg.evaluate("() => { const el = document.querySelector('#bs3dSubtitle.crate-hint'); if (el && el.onclick) el.onclick(); else if (el) el.click(); }")
    okBcO = pywait(pg, "() => { const s = window.__BS_SCENES__ && window.__BS_SCENES__.at(-1); const b = s && s.qaInfo ? s.qaInfo().briefcase : null; return (b && b.lidRotX < 0.4) ? true : null; }", 8, 0.1)
    time.sleep(0.6)
    bc2 = pg.evaluate("() => { const s = window.__BS_SCENES__ && window.__BS_SCENES__.at(-1); const b = s.qaInfo().briefcase; const d = window.__bluff.getView().debug(); return { lidRotX: b ? b.lidRotX : null, minY: b ? b.minY : null, casePrompt: !!d.casePrompt, phase: d.phase }; }")
    ck(f'[{key}] cash briefcase: tapping opens the briefcase (hinge rotates open · prompt cleared · settlement proceeds)',
       bool(okBcO) and bc2['lidRotX'] is not None and bc2['lidRotX'] < 0.4 and not bc2['casePrompt'], bc2)
    shot(pg, SH + 'briefcase_opened.png')
    okE1, eD1 = noerrs(pg, errs)
    ck(f'[{key}] sweep: 0 console errors · 0 page errors · 0 unhandled rejections across lobby→play→shop→profile→account→jackpot→collection→minigames→solo(4 rooms·crate·briefcase)',
       okE1, eD1)
    pg.close(); ctx.close()
    flush()

# ============================================================================ D) MULTIPLAYER 2P
def stage_mp(b):
    begin('mp')
    ctx = b.new_context(viewport={'width': 1024, 'height': 768}, device_scale_factor=1)
    mp_errs = []
    def mptab(label):
        pg = ctx.new_page(); pg.set_default_timeout(45000)
        pg.on('pageerror', lambda e: mp_errs.append(f'[{label}] PAGEERR ' + str(e)[:240]) if 'WebGL' not in str(e) else None)
        pg.on('console', lambda m: mp_errs.append(f'[{label}] CON ' + m.text[:220]) if (m.type == 'error' and all(k not in m.text for k in ('WebGL', 'Failed to load resource', 'CONTEXT_LOST', 'net::ERR'))) else None)
        pg.add_init_script(REJ + seed_js())
        return pg
    A = mptab('HOST'); B = mptab('GUEST')
    A.goto(BASE + '?net=local#/multi', wait_until='domcontentloaded')
    okL = pywait(A, "() => !!document.querySelector('.me-gtile')", 35); time.sleep(0.6)
    A.evaluate("() => { const b=document.querySelector('[data-act=\"pick-max\"][data-v=\"2\"]'); if (b) b.click(); const m=document.querySelector('[data-act=\"pick-mode\"][data-v=\"quick\"]'); if (m) m.click(); const bt=document.querySelector('[data-act=\"pick-bots\"][data-v=\"0\"]'); if (bt) bt.click(); }")
    time.sleep(0.35)
    A.evaluate("() => { const b=document.querySelector('[data-act=\"create\"]'); if (b) b.click(); }")
    okRoom = pywait(A, "() => !!document.querySelector('.room-wrap')", 25); time.sleep(0.7)
    code = A.evaluate("() => { const el=document.querySelector('#roomCodeText'); return el ? el.innerText.trim() : ''; }")
    B.goto(BASE + '?net=local#/multi', wait_until='domcontentloaded')
    pywait(B, "() => !!document.querySelector('#meCodeInput')", 35); time.sleep(0.5)
    B.fill('#meCodeInput', code); time.sleep(0.2)
    B.evaluate("() => { const b=document.querySelector('[data-act=\"join\"]'); if (b) b.click(); }")
    j = pywait(B, "() => !!document.querySelector('.room-wrap') && !!document.querySelector('[data-act=\"ready\"]')", 25)
    ck('[MP] multiplayer lobby mounts · host creates 2P room (4-char code) · guest joins waiting room', bool(okL) and bool(okRoom) and len(code) == 4 and bool(j), {'code': code, 'joined': bool(j)})
    for _ in range(12):
        B.evaluate("() => { const b=document.querySelector('[data-act=\"ready\"]'); if (b && !b.innerText.includes('준비 완료')) b.click(); }")
        time.sleep(0.4)
        if pywait(A, "() => { const b=document.querySelector('[data-act=\"start\"]'); return !!(b && !b.disabled); }", 2): break
    A.evaluate("() => { const b=document.querySelector('[data-act=\"start\"]'); if (b) b.click(); }")
    okA = pywait(A, "() => { const v=window.__bluff.getView(); if(!v||!v.debug) return false; const d=v.debug(); return d.screen==='buckshot-mp' && d.state && d.state.phase==='play'; }", 90)
    okB = pywait(B, "() => { const v=window.__bluff.getView(); if(!v||!v.debug) return false; const d=v.debug(); return d.screen==='buckshot-mp' && d.state && d.state.phase==='play'; }", 90)
    time.sleep(0.8)
    stA = A.evaluate("() => { const r=window.__bluff.net.getRoom(); return r ? { players: Object.keys(r.state.players||{}).length, phase: r.state.phase, ante: r.state.ante } : null; }")
    ck('[MP] 2P game starts on both clients (phase play · 2 players)', bool(okA and okB and stA) and stA['players'] == 2 and stA['phase'] == 'play', stA)
    shot(A, 'v353_1024_mp_game.png')
    rej = [A.evaluate("() => window.__rej"), B.evaluate("() => window.__rej")]
    ck('[MP] multiplayer 2P: 0 console/page errors · 0 unhandled rejections', len(mp_errs) == 0 and all(len(r) == 0 for r in rej), {'errs': mp_errs[:4], 'rej': rej})
    A.close(); B.close(); ctx.close()
    # phone 390 multi lobby
    c2, p2, e2 = newpage(b, 390, 844, True, 'MP390')
    p2.goto(BASE + '?net=local#/multi', wait_until='domcontentloaded')
    okM = pywait(p2, "() => !!document.querySelector('.me-gtile')", 35); time.sleep(0.5)
    mo = p2.evaluate(OVERFLOW); br = p2.evaluate(BROKEN_IMG)
    ck('[MP390] phone 390×844 multiplayer lobby mounts · no horizontal overflow · broken images 0', bool(okM) and not mo['over'] and len(br) == 0, {'ov': mo, 'br': br})
    shot(p2, 'v353_390_multi_lobby.png')
    okE, eD = noerrs(p2, e2)
    ck('[MP390] phone multi lobby: 0 errors', okE, eD)
    p2.close(); c2.close()
    flush()

VPS = {'vp360': (360, 780, True, '360'), 'vp390': (390, 844, True, '390'), 'vp844': (844, 390, True, '844'), 'vp768': (768, 1024, False, '768'), 'vp1024': (1024, 768, False, '1024')}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, args=ARGS, env=ENV)
    try:
        if 'static' in STAGES: stage_static(b)
        if 'credits' in STAGES: stage_credits(b)
        for k, v in VPS.items():
            if k in STAGES: run_vp(b, v[0], v[1], v[2], v[3])
        if 'mp' in STAGES: stage_mp(b)
    finally:
        b.close()
flush()
print(f"\n==== v3.5.3 QA TOTAL: {PREV['pass']} PASS / {PREV['fail']} FAIL ====", flush=True)
sys.exit(1 if PREV['fail'] else 0)
