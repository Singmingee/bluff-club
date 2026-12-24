# v3.5 (v:29) QA — #38908 dealer supply crate · #38927 emote pack previews + iPad MORE leak · #38938 default reset ·
#                #38965 battle report · #39042 jackpot static-lever removal + skull reel redraw
#   A) static gates (version v29/v3.5 · update.js · ?v=3.5 stale 0 · createOscillator 0 · assets · glb lever check)
#   B) dealer supply crate runtime (1024×768, autoOpen OFF): lift L rises with the crate phase, auto-opens (−108° = 1.885 rad)
#      while the player crate is still sealed; tap → player lid opens → dealer items land on dealer slots → crates retreat.
#   C) autoOpen ON (1024×768) both crates open automatically (no toggle conflict) + phone 390×844 dealer crate capture.
#   D) shop EMOTE PACK previews (640×240 composite · naturalWidth>0 · 0 broken <img>) + iPad #phoneMore leak gone
#      (1024×768 · 768×1024) + phone MORE sheet still opens at 390×844.
#   E) shop [기본으로 되돌리기] for all 9 categories (itemskin 11 skins · theme · mask · single-equip) → Storage + CLOUD_SYNC push
#      spy · state persisted after reload.
#   F) battle report in MY VIP ACCOUNT (wins/losses/winrate · best streak · shotgun accuracy · self-blank rate · TOP 3 tools ·
#      all tool counts · jackpot spins/bet/won/net/ROI) + live accumulation + jackpotResolve stake + legacy profile zeros + reload.
#   G) JACKPOT 777: static lever triangles removed from slot_machine.glb (runtime world-space probe) · articulated lever still
#      pulls · skull cell redraw · screenshots (single lever 1024 · skull closeup).
import os, re, sys, time, json, threading, http.server, socketserver, functools
sys.path.insert(0, '/workspace/.pylibs')
from playwright.sync_api import sync_playwright

ROOT = '/workspace/bluff-club'
PORT = int(os.environ.get('PORT', '9407'))
OUT = f'{ROOT}/screenshots/v35'; os.makedirs(OUT, exist_ok=True)
CHROME = '/workspace/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell'
ENV = dict(os.environ); ENV['LD_LIBRARY_PATH'] = '/workspace/.local/chrome-deps/usr/lib/x86_64-linux-gnu:' + ENV.get('LD_LIBRARY_PATH', '')
ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist',
        '--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required', '--disable-gpu-watchdog']
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
socketserver.ThreadingTCPServer.allow_reuse_address = True
httpd = socketserver.ThreadingTCPServer(('127.0.0.1', PORT), functools.partial(Q, directory=ROOT))
threading.Thread(target=httpd.serve_forever, daemon=True).start()
BASE = f'http://127.0.0.1:{PORT}/'

R = {'pass': 0, 'fail': 0, 'checks': []}
def ck(name, ok, detail=''):
    R['checks'].append({'name': name, 'ok': bool(ok), 'detail': str(detail)[:600]})
    R['pass' if ok else 'fail'] += 1
    print(('PASS ' if ok else 'FAIL ') + name + ((' — ' + str(detail)[:320]) if detail and not ok else ''), flush=True)

def http_code(url):
    import urllib.request
    try:
        with urllib.request.urlopen(url, timeout=15) as r: return r.status
    except Exception as e: return str(e)[:60]

# ============================================================ A) static
V = json.load(open(f'{ROOT}/version.json', encoding='utf-8'))
upd = open(f'{ROOT}/js/core/update.js', encoding='utf-8').read()
idx = open(f'{ROOT}/index.html', encoding='utf-8').read()
css35 = open(f'{ROOT}/css/v35.css', encoding='utf-8').read()
mob = open(f'{ROOT}/css/mobile.css', encoding='utf-8').read()
mobjs = open(f'{ROOT}/js/core/mobile.js', encoding='utf-8').read()
shopjs = open(f'{ROOT}/js/views/shop.js', encoding='utf-8').read()
statejs = open(f'{ROOT}/js/core/state.js', encoding='utf-8').read()
storejs = open(f'{ROOT}/js/core/storage.js', encoding='utf-8').read()
scenejs = open(f'{ROOT}/js/game3d/scene.js', encoding='utf-8').read()
authjs = open(f'{ROOT}/js/views/auth.js', encoding='utf-8').read()
jpjs = open(f'{ROOT}/js/views/jackpot.js', encoding='utf-8').read()
buckjs = open(f'{ROOT}/js/games/buckshot.js', encoding='utf-8').read()
mpjs = open(f'{ROOT}/js/multi/mp-buckshot.js', encoding='utf-8').read()

ck('A1 version.json v==29 label==v3.5 + public notes (dealer crate · emote · MORE · reset · report · lever · skull)',
   V.get('v') == 29 and V.get('label') == 'v3.5' and all(any(k in n for n in V.get('notes', [])) for k in ['딜러 보급 상자', '이모지 팩 미리보기 복구', 'MORE 더보기', '기본으로 되돌리기', '전적 리포트', '레버 2개 겹침', '해골 심볼 리디자인']),
   (V.get('v'), V.get('label')))
ck('A2 update.js APP_VERSION 29 / APP_LABEL v3.5 + WHATS_NEW mirrors new notes',
   'export const APP_VERSION = 29;' in upd and "export const APP_LABEL = 'v3.5';" in upd and all(k in upd.split('WHATS_NEW = [')[1].split('];')[0] for k in ['딜러 보급 상자', '이모지 팩 미리보기 복구', '기본으로 되돌리기', '전적 리포트', '레버 2개 겹침', '해골 심볼 리디자인']))
pub = json.dumps(V, ensure_ascii=False) + upd.split('WHATS_NEW = [')[1].split('];')[0][:6000]
leaks = [k for k in ['다시 돌려보기', '관리자', 'ADMIN', 'admin'] if k in pub]
ck('A3 public notes: no admin-only feature words', len(leaks) == 0, leaks)
stale = []; osc = []; qv345 = []
for root, dirs, files in os.walk(ROOT):
    if any(x in root for x in ('/.git', '/tests', '/screenshots', '/assets', '/videos', '/tools')): continue
    for f in files:
        if not f.endswith(('.js', '.html', '.css')): continue
        p = os.path.join(root, f); s = open(p, encoding='utf-8', errors='ignore').read()
        if '?v=3.4.5' in s: qv345.append(os.path.relpath(p, ROOT))
        if 'createOscillator' in s: osc.append(os.path.relpath(p, ROOT))
        if re.search(r'\?v=3\.[0-4](\.\d+)?\b', s): stale.append(os.path.relpath(p, ROOT))
ck('A4 stale ?v=<3.5 == 0 · ?v=3.5 present everywhere (54 files)', len(qv345) == 0 and len(stale) == 0 and '?v=3.5' in idx and '?v=3.5' in shopjs and '?v=3.5' in scenejs, (qv345 + stale)[:5])
ck('A5 createOscillator == 0 (no synth)', len(osc) == 0, osc[:5])
ck('A6 index.html loads css/v35.css?v=3.5 + js/main.js?v=3.5', 'css/v35.css?v=3.5' in idx and 'js/main.js?v=3.5' in idx)

# emote preview assets
EMO = {}
for k in ['basic', 'devil', 'skull']:
    p = f'{ROOT}/assets/shop/emote-{k}.png'
    EMO[k] = os.path.getsize(p) if os.path.exists(p) else 0
ck('A7 emote preview composites exist (emote-basic/devil/skull.png · 640×240 · >12 KB)', all(v > 12000 for v in EMO.values()), EMO)
try:
    from PIL import Image
    dims = {k: Image.open(f'{ROOT}/assets/shop/emote-{k}.png').size for k in EMO}
except Exception:
    dims = {}
ck('A8 emote previews are 640×240 crisp composites served HTTP 200', all(d == (640, 240) for d in dims.values()) and all(http_code(BASE + f'assets/shop/emote-{k}.png') == 200 for k in EMO), dims)

# slot_machine.glb static lever removal (python GLB check)
glb_ok = False; glb_detail = ''
try:
    from pygltflib import GLTF2
    import numpy as np
    g = GLTF2().load(f'{ROOT}/assets/3d/slot_machine.glb')
    blob = g.binary_blob()
    prim = g.meshes[0].primitives[0]
    ia = g.accessors[prim.indices]; ibv = g.bufferViews[ia.bufferView]
    off = (ibv.byteOffset or 0) + (ia.byteOffset or 0)
    dt = {5121: np.uint8, 5123: np.uint16, 5125: np.uint32}[ia.componentType]
    arr = np.frombuffer(blob, dtype=dt, count=ia.count, offset=off).reshape(-1, 3)
    degen = int(((arr[:, 0] == arr[:, 1]) & (arr[:, 1] == arr[:, 2])).sum())
    live = len(arr) - degen
    glb_ok = degen == 166 and live == 1394 and len(arr) == 1560
    glb_detail = {'triangles': int(len(arr)), 'removed_lever_degenerate': degen, 'live': live}
except Exception as e:
    glb_detail = 'ERR ' + str(e)[:120]
ck('A9 slot_machine.glb: static brown lever 166 triangles removed (degenerate) · 1394 live triangles remain', glb_ok, glb_detail)

# code markers
ck('A10 scene.js: dealer lift L rides the crate phase + auto-open (−108°) timing + qaInfo crate', '_dealerCrateLidE' in scenejs and 'dealerOpenT' in scenejs and 'const up = this.mode !== \'home\' && (revealActive || crateLiftOn);' in scenejs and 'out.crate = {' in scenejs and 'crateOwnsL' in scenejs)
ck('A11 state.js: resetCategoryDefault + recordCombat + statsReport + jackpot totalBet/totalWin (stake)',
   'resetCategoryDefault(cat)' in statejs and 'recordCombat(ev = {})' in statejs and 'statsReport()' in statejs and 'totalBet' in statejs and 'stake = null' in statejs)
ck('A12 storage.js: combat + jackpot totalBet/totalWin defaults & normalization (missing → 0)',
   'combat: { shots: 0, hits: 0, selfShots: 0, selfBlanks: 0, itemUses: {} }' in storejs and 'totalBet: 0, totalWin: 0' in storejs and 'out.combat = {' in storejs and 'itemUses: cleanUses' in storejs)
ck('A13 shop view: emote composite src + reset button per category (데이터 data-act=reset-default)', 'assets/shop/emote-${esc(item.id)}.png?v=3.5' in shopjs and 'reset-default' in shopjs and '기본으로 되돌리기' in shopjs and '기본 장착 중' in shopjs)
ck('A14 css: v35.css (reset btn · acct-report 다크골드) + mobile.css html:not(.is-phone) phone chrome hard guard + mobile.js display none',
   '.shop-reset-btn' in css35 and '.acct-report' in css35 and 'html:not(.is-phone) #phoneMore' in mob and "moreBack.style.display = phone ? '' : 'none'" in mobjs)
ck('A15 combat hooks: solo shot (resolveShot) + item (applyItemEffect/useSteal) · multi playEvent shot + item · jackpot stake',
   'state.recordCombat({' in buckjs and "state.recordCombat({ item: 'steal' })" in buckjs and 'state.recordCombat({' in mpjs and 'ITEM_EV_MAP' in mpjs and 'stake: paid' in jpjs)
ck('A16 account modal renders #acctReport (BATTLE REPORT · TOP 3 · JACKPOT 777) with statsReport()', 'id="acctReport"' in authjs and 'state.statsReport()' in authjs and '가장 많이 쓴 도구' in authjs and '잭팟 통계' in authjs)
ck('A17 jackpot.js skull redraw: angular cranium/cheekbone path + abyss glow + cracks (v3.5 #39042)',
   '#39042' in jpjs and 'zygomatic spike' in jpjs and 'abyss ember' in jpjs and 'inverted-triangle nasal bone' in jpjs)

# ============================================================ helpers
DEFAULT_OWNED = {'title': ['rookie', 'deadeye', 'legend'], 'finish': ['gunmetal', 'gold'], 'crt': ['emerald', 'amber'], 'mask': ['gas_black'], 'gunmodel': ['base', 'tactical_pump'], 'cardskin': ['classic', 'vintage'], 'emote': ['basic', 'devil'], 'itemskin': ['pill_rx', 'saw_rusted'], 'theme': ['fluorescent', 'warehouse']}
DEFAULT_EQ = {'title': 'deadeye', 'finish': 'gold', 'crt': 'amber', 'mask': 'gas_black', 'gunmodel': 'tactical_pump', 'cardskin': 'vintage', 'emote': 'devil', 'itemskin': {'saw': 'saw_rusted', 'pill': 'pill_rx'}}

def seed_js(auto=False, owned=None, eq=None, settings=None, stats=None, combat=None, jackpot=None, chips=9276050, keep_stats=True, extra='', speed=1, room='basement', mood='tungsten'):
    st = {'autoOpenCrate': auto, 'roomTheme': room, 'lightMood': mood}
    if settings: st.update(settings)
    jp0 = {'lastFree': None, 'tickets': {'spin': 1, 'skin': 0, 'discount': 1, 'minigame': 1}, 'lossStreak': 0, 'totalSpins': 23, 'totalBet': 130000, 'totalWin': 185000, 'bestWin': 100000, 'lastResult': None}
    if jackpot: jp0.update(jackpot)
    prof = {'nickname': '승민', 'username': 'Singmingee', 'chips': chips, 'bestChips': 1000000000, 'streak': 3, 'bestStreak': 7, 'lastDaily': None, 'lastBailout': 0, 'muted': True, 'wildOn': True,
            'difficulty': 'normal', 'pace': 'normal', 'ante': 250, 'tableTier': 'normal', 'diffCleared': {'easy': True, 'normal': True, 'hard': True}, 'history': [],
            'stats': stats if stats is not None else {'buckshot': {'played': 41, 'wins': 24, 'losses': 17, 'best': 3}, 'hi-lo': {'played': 9, 'wins': 5, 'losses': 4, 'best': 2}, 'jackpot': {'played': 10, 'wins': 3, 'losses': 7, 'best': 50000}},
            'lbMe': {'net': 120000, 'wins': 24, 'played': 41}, 'bank': 0, 'bankLog': [], 'minigame': {'day': None, 'used': 0}, 'dailyChallenge': {'lastDay': None, 'totalClears': 0, 'lastReward': 0},
            'shop': {'owned': owned if owned is not None else DEFAULT_OWNED, 'equipped': eq if eq is not None else DEFAULT_EQ},
            'settings': st, 'jackpot': jp0,
            'combat': combat if combat is not None else {'shots': 86, 'hits': 41, 'selfShots': 19, 'selfBlanks': 13, 'itemUses': {'magnifier': 14, 'saw': 9, 'drink': 6, 'cuffs': 4, 'phone': 2, 'steal': 1, 'pill': 1}},
            'updatedAt': 123}
    acc = {'singmingee': {'norm': 'singmingee', 'username': 'Singmingee', 'salt': 'x', 'hash': 'y', 'createdAt': 1, 'updatedAt': 1, 'isAdmin': False, 'profile': prof}}
    mig = "localStorage.setItem('bluffclub.migration.statsResetV21','1');" if keep_stats else ''
    return ("(function(){ if(!localStorage.getItem('bluffclub.accounts.v1')){ localStorage.clear();sessionStorage.clear();localStorage.setItem('bluffclub.accounts.v1',JSON.stringify(" + json.dumps(acc) + "));"
            "localStorage.setItem('bluffclub.session.v1',JSON.stringify({norm:'singmingee'}));localStorage.setItem('bluffclub.whatsnew.shown.v1','v3.5');localStorage.setItem('bluffclub.update.dismissed.v1','v3.5');" + mig + "}"
            "window.__BLUFF_QA__={skippedGlide:true,speed:" + str(speed) + ",dtMax:0.3,noCloudPush:true};" + extra + "})()")
REJ = "window.__rej=[];window.addEventListener('unhandledrejection',e=>{try{window.__rej.push(String(e.reason&&(e.reason.stack||e.reason.message||e.reason)).slice(0,200));}catch(_){window.__rej.push('rej');}});"

def pywait(pg, expr, timeout=25, every=0.1):
    t0 = time.time(); last = None
    while time.time() - t0 < timeout:
        try:
            last = pg.evaluate(expr)
            if last: return last
        except Exception as e:
            last = 'ERR ' + str(e)[:140]
        time.sleep(every)
    return last

def shot(pg, name):
    path = name if str(name).startswith('/') else f'{OUT}/{name}'
    for _ in range(4):
        try:
            pg.screenshot(path=path, timeout=60000); return path
        except Exception:
            time.sleep(0.5)
    return path

def shot_until_bright(pg, name, min_mean=12, tries=4):
    """Software-WebGL frames take 1–4 s; a screenshot right after a state change can still be the previous composited frame.
    Retake until the captured frame is actually the lit table view."""
    p = None
    for _ in range(tries):
        time.sleep(1.3)
        p = shot(pg, name)
        try:
            from PIL import Image
            import numpy as np
            im = Image.open(p).convert('RGB').resize((64, 48))
            if np.asarray(im).astype(float).mean() >= min_mean: return p
        except Exception:
            return p
    return p

def newpage(b, w, h, seed, mobile=False, label='pg'):
    ctx = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1, is_mobile=mobile, has_touch=mobile)
    pg = ctx.new_page(); pg.set_default_timeout(45000)
    errs = []
    pg.on('pageerror', lambda e: errs.append(f'[{label}] PAGEERR ' + str(e)[:240]) if 'WebGL' not in str(e) else None)
    pg.on('console', lambda m: errs.append(f'[{label}] CON ' + m.text[:200]) if (m.type == 'error' and all(k not in m.text for k in ('WebGL', 'Failed to load resource', 'CONTEXT_LOST', 'net::ERR'))) else None)
    pg.add_init_script(REJ + seed)
    return ctx, pg, errs

CRATE_JS = "() => { const s = window.__BS_SCENES__ && window.__BS_SCENES__.at(-1); return s && s.qaInfo ? s.qaInfo().crate : null; }"
CRATE_CALL = '(' + CRATE_JS + ')()'

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, args=ARGS, env=ENV)

    # ======================================================== B) dealer supply crate (1024×768 · autoOpen OFF)
    # QA speed 2.4 → every scope.wait() beat (lid 640 ms, deal 300 ms/item, 390 ms flip) stretches ×2.4 so the slow
    # software-WebGL frames stay inside each state long enough to sample & screenshot deterministically.
    ctx, pg, errs = newpage(b, 1024, 768, seed_js(auto=False, speed=2.4), False, 'CRATE-T')
    pg.goto(BASE + '?net=local#/buckshot?ante=250&instant=1', wait_until='domcontentloaded')
    # sampler: log dealer crate timeline from inside the page (setInterval so it keeps sampling between slow SW-rendered frames)
    pg.evaluate("""() => {
      window.__crLog = []; window.__crRec = true;
      const tick = () => {
        if (!window.__crRec) return;
        const s = window.__BS_SCENES__ && window.__BS_SCENES__.at(-1);
        if (s && s.qaInfo) {
          const c = s.qaInfo().crate;
          let d = null; try { d = window.__bluff.getView().debug(); } catch (_) {}
          const last = window.__crLog[window.__crLog.length - 1];
          const sig = c.phase + '|' + (c.R ? c.R.t + ',' + c.R.lidE + ',' + c.R.lidAngle : '') + '|' + (c.L ? c.L.t + ',' + c.L.lidE + ',' + c.L.lidAngle : '') + '|' + (d ? d.drawing + ',' + d.drawShown + ',' + d.phase : '');
          if (!last || last.sig !== sig) window.__crLog.push({ sig, phase: c.phase, R: c.R, L: c.L, drawing: d ? !!d.drawing : null, drawShown: d ? d.drawShown : null, gamePhase: d ? d.phase : null });
        }
      };
      window.__crTimer = setInterval(tick, 80);
    }""")
    ready = pywait(pg, "() => { const s = window.__BS_SCENES__ && window.__BS_SCENES__.at(-1); return !!(s && s.qaInfo && s.mode && s.qaInfo().mem); }", 90, 0.2)
    mem0 = pg.evaluate("() => { const s = window.__BS_SCENES__.at(-1); return s.qaInfo().mem; }")
    waiting = pywait(pg, "() => { const c = " + CRATE_CALL + "; return (c && c.phase === 'waiting') ? c : null; }", 90, 0.1)
    ck('B1 solo supply crate arrives: phase waiting · lift R (YOU) & lift L (DEALER) both risen · both are the shared soviet ammo crate',
       bool(waiting) and waiting['R']['t'] >= 0.99 and waiting['L']['t'] >= 0.99 and waiting['R']['isAmmo'] and waiting['L']['isAmmo'] and waiting['L']['visible'], waiting)
    ck('B2 autoOpen OFF: player crate stays sealed (R.lidE == 0) while parked waiting for the tap', bool(waiting) and waiting['R']['lidE'] == 0 and waiting['R']['lidAngle'] < 0.02, waiting and waiting['R'])
    # dealer crate must open on its own — wait until its lid reaches full swing while phase is still waiting
    openL = pywait(pg, "() => { const c = " + CRATE_CALL + "; return (c && c.phase === 'waiting' && c.L.lidE >= 1 && c.L.lidAngle >= 1.88) ? c : null; }", 20, 0.05)
    ck('B3 dealer crate AUTO-OPENS with no click (−108° rear-hinge lid ≈ 1.885 rad) while the player crate is still sealed',
       bool(openL) and abs(openL['L']['lidAngle'] - 1.885) <= 0.01 and openL['R']['lidE'] == 0 and openL['L']['lidE'] >= 1, openL and {'L': openL['L'], 'R': openL['R']})
    # v3.5 (#38908): crate-phase camera frames BOTH crates (near YOU + far DEALER) inside the viewport → project both to NDC
    proj = pg.evaluate("""() => { const s = window.__BS_SCENES__.at(-1); const cam = s.camera; const V = cam.position.constructor; const p = (x, y, z) => { const v = new V(x, y, z); v.project(cam); return { x: +v.x.toFixed(2), y: +v.y.toFixed(2) }; }; return { near: p(0, 0.16, 1.31), far: p(0, 0.16, -1.31), fov: +cam.fov.toFixed(1) }; }""")
    ck('B3b crate-phase camera frames BOTH supply crates on screen (near YOU + far DEALER projected inside the viewport)',
       abs(proj['near']['x']) <= 0.9 and abs(proj['near']['y']) <= 0.9 and abs(proj['far']['x']) <= 0.9 and abs(proj['far']['y']) <= 0.9, proj)
    # tap the crate hint immediately (before the 9 s waitCrateOpened fallback could auto-open it) → player crate opens → dealing
    pg.evaluate("() => { const el=document.querySelector('#bs3dSubtitle.crate-hint'); if(el) el.click(); }")
    openR = pywait(pg, "() => { const c = " + CRATE_CALL + "; return (c && c.phase === 'opened' && c.R.lidAngle >= 1.88) ? c : null; }", 15, 0.05)
    # (screenshot B4 is captured from a clean re-run of the crate phase after the main flow — see below)
    # memo: dealer crate reuses the SAME cloned geometry/materials/textures as the player crate (0 extra GPU upload)
    shared = pg.evaluate("""() => {
      const s = window.__BS_SCENES__.at(-1);
      const ids = (lift) => { const g = new Set(), m = new Set(), t = new Set(); if (!lift || !lift.box) return { g: [], m: [], t: [] }; lift.box.traverse(o => { if (!o.isMesh || !o.geometry) return; g.add(o.geometry.uuid); const mats = Array.isArray(o.material) ? o.material : [o.material]; mats.forEach(mm => { if (mm) { m.add(mm.uuid); if (mm.map) t.add(mm.map.uuid); } }); }); return { g: [...g], m: [...m], t: [...t] }; };
      const R = ids(s.lifts.R), L = ids(s.lifts.L);
      const same = (a, b) => a.length === b.length && a.every(x => b.includes(x));
      return { rG: R.g.length, lG: L.g.length, rM: R.m.length, lM: L.m.length, rT: R.t.length, lT: L.t.length, shareG: same(R.g, L.g), shareM: same(R.m, L.m), shareT: same(R.t, L.t), mem: s.qaInfo().mem };
    }""")
    ck('B5 low/any profile: dealer crate reuses the shared ammo-crate geometry / materials / textures (identical UUID sets → 0 extra GPU memory)',
       shared['shareG'] and shared['shareM'] and shared['shareT'] and shared['lG'] > 0 and shared['lT'] > 0, shared)
    # (B6a is asserted from the sampler log below — the lid angle is posed one frame after lidE hits 1)
    done = pywait(pg, "() => { const d = window.__bluff.getView().debug(); return (d.drawing === false && d.phase === 'player') ? d : null; }", 40, 0.1)
    depl = (done or {}).get('dealerSlots') or []
    ditems = (done or {}).get('ditems') or {}
    dcount = sum(1 for x in depl if x)
    dsum = sum(int(v or 0) for v in ditems.values())
    ck('B7 dealer received its round items from the dealer crate → dealer slots filled (≥1) · ditems tally matches slots (no clipping/lost item)',
       bool(done) and dcount >= 1 and dcount == dsum and all((x is None) or x in ditems for x in depl), {'dealerSlots': depl, 'ditems': ditems})
    endst = pywait(pg, "() => { const c = " + CRATE_CALL + "; return (c && c.phase === 'hidden' && c.L.t < 0.05) ? c : null; }", 25, 0.1)
    ck('B8 after dealing: both crates retreat (phase hidden · lifts sunk t<0.05 · lids reset to closed)', bool(endst) and endst['L']['t'] < 0.05 and endst['L']['lidAngle'] < 0.05 and endst['R']['t'] < 0.05 and endst['R']['lidAngle'] < 0.05, endst)
    log = pg.evaluate("() => { window.__crRec = false; clearInterval(window.__crTimer); return window.__crLog; }")
    seq = [(r['phase'], r['L'] and r['L']['lidE'], r['R'] and r['R']['lidE']) for r in log]
    saw_waiting_L_open = any(ph == 'waiting' and (le or 0) >= 1 and (re_ or 0) == 0 for ph, le, re_ in seq)
    saw_open_both = any(ph == 'opened' and (le or 0) >= 1 and (re_ or 0) >= 1 for ph, le, re_ in seq)
    dealing_ok = [r for r in log if r.get('drawing') and (r.get('drawShown') or 0) >= 1 and r['phase'] == 'opened' and r['L'] and r['L']['lidAngle'] >= 1.88]
    r_open_log = [r for r in log if r['R'] and r['R']['lidAngle'] >= 1.88 and r['L'] and r['L']['lidAngle'] >= 1.88]
    openR_ok = bool(openR) and abs(openR['R']['lidAngle'] - 1.885) <= 0.01 and openR['L']['lidAngle'] >= 1.88
    ck('B6a tap opens the player crate: lid swings to −108° (1.885 rad) · dealer crate lid stays wide open (−108°)',
       openR_ok or len(r_open_log) >= 1, {'poll': openR and {'R': openR['R']['lidAngle'], 'L': openR['L']['lidAngle']}, 'logStates': len(r_open_log), 'firstLog': (r_open_log[0] if r_open_log else None) and {'phase': r_open_log[0]['phase'], 'R': r_open_log[0]['R']['lidAngle'], 'L': r_open_log[0]['L']['lidAngle']}})
    ck('B6b dealing starts from the opened crates (drawing · drawShown ≥ 1) while the dealer crate lid is wide open (−108°)',
       len(dealing_ok) >= 1, {'dealingStates': len(dealing_ok), 'first': (dealing_ok[0] if dealing_ok else None) and {k: dealing_ok[0].get(k) for k in ('phase', 'drawing', 'drawShown', 'gamePhase')}})
    ck('B9 timeline: L opens during phase waiting while R stays sealed (click-free) · during opened both lids = 1 · timeline recorded without errors', saw_waiting_L_open and saw_open_both and len(seq) >= 4, {'n': len(seq), 'waitL': saw_waiting_L_open, 'openBoth': saw_open_both})
    # deterministic screenshot: re-run the crate phase via the QA hook (waiting: dealer crate wide open · player crate sealed + hint) →
    # wait for a FRESH software-WebGL frame, freeze it, capture, resume.
    pg.evaluate("() => { const v = window.__bluff.getView(); v.qaCrate(); if (v.qaShowCrateHint) v.qaShowCrateHint(); }")
    shotSt = pywait(pg, "() => { const c = " + CRATE_CALL + "; return (c && c.phase === 'waiting' && c.L.lidAngle >= 1.88 && c.R.lidE == 0) ? true : null; }", 30, 0.1)
    # no timeout is pending in this QA-hook crate phase → the waiting state is stable; let ≥2 real SW frames get presented
    f0 = pg.evaluate("() => window.__BS_SCENES__.at(-1).renderer.info.render.frame")
    pywait(pg, "() => { const s = window.__BS_SCENES__.at(-1); return (s.renderer.info.render.frame > " + str(f0 + 1) + ") ? true : null; }", 20, 0.1)
    shot_until_bright(pg, 'v35_dealer_crate_open_1024.png')
    ck('B4 screenshot v35_dealer_crate_open_1024.png (dealer crate wide open + player crate sealed · hint visible)',
       bool(shotSt) and os.path.getsize(f'{OUT}/v35_dealer_crate_open_1024.png') > 40000)
    ck('B10 crate runtime (tablet): no page/console errors · no unhandled rejections', len(errs) == 0 and pg.evaluate("() => window.__rej.length") == 0, (errs + pg.evaluate("() => window.__rej"))[:3])
    pg.close(); ctx.close()

    # ======================================================== C) autoOpen ON + phone 390×844
    ctx, pg, errs = newpage(b, 1024, 768, seed_js(auto=True, speed=2.4), False, 'CRATE-ON')
    pg.goto(BASE + '?net=local#/buckshot?ante=250&instant=1', wait_until='domcontentloaded')
    openedAuto = pywait(pg, "() => { const c = " + CRATE_CALL + "; return (c && c.phase === 'opened' && c.R.lidAngle >= 1.88 && c.L.lidAngle >= 1.88) ? c : null; }", 90, 0.1)
    ck('C1 autoOpen ON: both the player crate and the dealer crate open automatically (−108° each) — toggle has no conflict',
       bool(openedAuto) and openedAuto['R']['lidAngle'] >= 1.88 and openedAuto['L']['lidAngle'] >= 1.88, openedAuto)
    doneA = pywait(pg, "() => { const d = window.__bluff.getView().debug(); return (d.drawing === false && d.phase === 'player') ? d : null; }", 40, 0.1)
    ck('C2 autoOpen ON: dealer items delivered to dealer slots · player items delivered (both sides get items)', bool(doneA) and sum(1 for x in (doneA.get('dealerSlots') or []) if x) >= 1 and sum(1 for x in (doneA.get('itemSlots') or []) if x) >= 1, doneA and {'dealerSlots': doneA['dealerSlots'], 'itemSlots': doneA['itemSlots']})
    ck('C3 autoOpen ON (tablet): no errors', len(errs) == 0 and pg.evaluate("() => window.__rej.length") == 0, (errs + pg.evaluate("() => window.__rej"))[:3])
    pg.close(); ctx.close()

    ctx, pg, errs = newpage(b, 390, 844, seed_js(auto=False, speed=2.4), True, 'CRATE-P')
    pg.goto(BASE + '?net=local#/buckshot?ante=250&instant=1', wait_until='domcontentloaded')
    openPh = pywait(pg, "() => { const c = " + CRATE_CALL + "; return (c && c.phase === 'waiting' && c.L.lidE >= 1 && c.L.lidAngle >= 1.88) ? c : null; }", 100, 0.1)
    ck('C4 phone 390×844: dealer crate rises & auto-opens while the player crate waits for the tap', bool(openPh) and abs(openPh['L']['lidAngle'] - 1.885) <= 0.01 and openPh['R']['lidE'] == 0, openPh and {'L': openPh['L'], 'R': openPh['R']})
    # finish the real flow (tap → open → deal → retire) then capture a clean frozen waiting frame for the phone screenshot
    pg.evaluate("() => { const el=document.querySelector('#bs3dSubtitle.crate-hint'); if(el) el.click(); }")
    pywait(pg, "() => { const c = " + CRATE_CALL + "; return (c && c.phase === 'hidden' && c.L.t < 0.05) ? true : null; }", 30, 0.1)
    pg.evaluate("() => { const v = window.__bluff.getView(); v.qaCrate(); if (v.qaShowCrateHint) v.qaShowCrateHint(); }")
    shotStP = pywait(pg, "() => { const c = " + CRATE_CALL + "; return (c && c.phase === 'waiting' && c.L.lidAngle >= 1.88 && c.R.lidE == 0) ? true : null; }", 30, 0.1)
    f0 = pg.evaluate("() => window.__BS_SCENES__.at(-1).renderer.info.render.frame")
    pywait(pg, "() => { const s = window.__BS_SCENES__.at(-1); return (s.renderer.info.render.frame > " + str(f0 + 1) + ") ? true : null; }", 20, 0.1)
    shot_until_bright(pg, 'v35_dealer_crate_open_390.png', min_mean=10)
    ck('C5 screenshot v35_dealer_crate_open_390.png (phone dealer crate wide open + player crate sealed)',
       bool(shotStP) and os.path.getsize(f'{OUT}/v35_dealer_crate_open_390.png') > 20000)
    ck('C6 phone crate: no errors', len(errs) == 0 and pg.evaluate("() => window.__rej.length") == 0, (errs + pg.evaluate("() => window.__rej"))[:3])
    pg.close(); ctx.close()

    # ======================================================== D) shop EMOTE previews + MORE leak
    ctx, pg, errs = newpage(b, 1024, 768, seed_js(), False, 'SHOP-T')
    pg.goto(BASE + '?net=local#/shop', wait_until='domcontentloaded')
    pywait(pg, "() => !!document.querySelector('.shop .shop-section[data-cat=\"emote\"]')", 30, 0.1)
    time.sleep(0.8)
    # lazy images: scroll through the shop so every <img> loads, then check all of them
    pg.evaluate("""async () => { const step = 600; for (let y = 0; y < document.documentElement.scrollHeight; y += step) { window.scrollTo(0, y); await new Promise(r => setTimeout(r, 120)); } }""")
    time.sleep(0.8)
    pg.evaluate("() => document.querySelector('.shop-section[data-cat=\"emote\"]').scrollIntoView({ block: 'center' })")
    time.sleep(1.0)
    em = pg.evaluate("""() => {
      const sec = document.querySelector('.shop-section[data-cat="emote"]');
      const imgs = Array.from(sec.querySelectorAll('img'));
      const all = Array.from(document.querySelectorAll('.shop img'));
      const broken = all.filter(i => i.complete && i.naturalWidth === 0).map(i => i.getAttribute('src'));
      return { n: imgs.length, imgs: imgs.map(i => ({ src: i.getAttribute('src'), nw: i.naturalWidth, nh: i.naturalHeight, complete: i.complete, w: Math.round(i.getBoundingClientRect().width), h: Math.round(i.getBoundingClientRect().height) })),
               broken, total: all.length, oldPack: !!sec.querySelector('.emote-pack-prev') };
    }""")
    ck('D1 EMOTE PACK: 3 card previews are the new 640×240 composites (naturalWidth 640 · complete · rendered wide)',
       em['n'] == 3 and all(i['nw'] == 640 and i['nh'] == 240 and i['complete'] and i['w'] > 140 for i in em['imgs']) and em['oldPack'] is False, em['imgs'])
    ck('D2 shop: zero broken <img> across the whole page (complete && naturalWidth == 0 → 0)', len(em['broken']) == 0, {'broken': em['broken'], 'total': em['total']})
    leak = pg.evaluate("""() => { const m = document.querySelector('#phoneMore'); const nav = document.querySelector('#phoneNav'); const cs = m ? getComputedStyle(m) : null; const r = m ? m.getBoundingClientRect() : null; return { html: document.documentElement.className, more: cs ? cs.display : null, vis: cs ? cs.visibility : null, mh: r ? r.height : null, nav: nav ? getComputedStyle(nav).display : null, docH: document.documentElement.scrollHeight, vw: innerWidth, sw: document.documentElement.scrollWidth }; }""")
    ck('D3 iPad 1024×768 shop: phone MORE drawer hidden (display none · height 0) · #phoneNav hidden · no html.is-phone · no horizontal overflow',
       leak['html'] == '' and leak['more'] == 'none' and leak['nav'] == 'none' and (leak['mh'] or 0) == 0 and leak['sw'] <= leak['vw'] + 1, leak)
    pg.evaluate("() => window.scrollTo(0, document.documentElement.scrollHeight)")
    time.sleep(0.5)
    bottom = pg.evaluate("""() => { const m = document.querySelector('#phoneMore'); const r = m.getBoundingClientRect(); return { h: r.height, y: r.top, vh: innerHeight, moreTextVisible: !!(r.height > 0 && r.top < innerHeight) }; }""")
    ck('D4 shop bottom (after scrolling to the end): no stray "MORE 더보기 · 모든 메뉴" bar anywhere in the viewport', bottom['moreTextVisible'] is False, bottom)
    pg.evaluate("() => document.querySelector('.shop-section[data-cat=\"emote\"]').scrollIntoView({ block: 'center' })")
    time.sleep(0.8)
    shot(pg, 'v35_shop_emote_pack_ipad_1024.png')
    ck('D5 screenshot v35_shop_emote_pack_ipad_1024.png', os.path.getsize(f'{OUT}/v35_shop_emote_pack_ipad_1024.png') > 40000)
    ck('D6 shop tablet: no errors', len(errs) == 0 and pg.evaluate("() => window.__rej.length") == 0, (errs + pg.evaluate("() => window.__rej"))[:3])
    pg.close(); ctx.close()

    # iPad portrait 768×1024 — also non-phone
    ctx, pg, errs = newpage(b, 768, 1024, seed_js(), False, 'SHOP-IPADP')
    pg.goto(BASE + '?net=local#/shop', wait_until='domcontentloaded')
    pywait(pg, "() => !!document.querySelector('.shop .shop-section[data-cat=\"emote\"]')", 30, 0.1)
    time.sleep(0.6)
    ip = pg.evaluate("""() => { const m = document.querySelector('#phoneMore'); const cs = getComputedStyle(m); const r = m.getBoundingClientRect(); return { html: document.documentElement.className, more: cs.display, mh: r.height, sw: document.documentElement.scrollWidth, vw: innerWidth }; }""")
    ck('D7 iPad portrait 768×1024: html has no is-phone · MORE drawer display none · height 0 · no overflow', ip['html'] == '' and ip['more'] == 'none' and (ip['mh'] or 0) == 0 and ip['sw'] <= ip['vw'] + 1, ip)
    pg.close(); ctx.close()

    # phone 390 — phone chrome still works (nav visible, 더보기 opens the sheet)
    ctx, pg, errs = newpage(b, 390, 844, seed_js(), True, 'SHOP-P')
    pg.goto(BASE + '?net=local#/shop', wait_until='domcontentloaded')
    pywait(pg, "() => !!document.querySelector('.shop .shop-section[data-cat=\"emote\"]')", 30, 0.1)
    time.sleep(0.8)
    ph = pg.evaluate("""() => { const nav = document.querySelector('#phoneNav'); const m = document.querySelector('#phoneMore'); return { html: document.documentElement.className, nav: getComputedStyle(nav).display, moreBefore: getComputedStyle(m).display, isPhone: window.__bluff.mobile ? true : true }; }""")
    pg.evaluate("() => { const b = document.querySelector('[data-ptab=\"more\"]'); if (b) b.click(); }")
    time.sleep(0.5)
    ph2 = pg.evaluate("""() => { const m = document.querySelector('#phoneMore'); const r = m.getBoundingClientRect(); return { more: getComputedStyle(m).display, open: m.classList.contains('open'), h: Math.round(r.height), head: (m.querySelector('.pm-head') || {}).innerText || '' }; }""")
    ck('D8 phone 390×844: html.is-phone · bottom nav visible · tapping 더보기 opens the MORE sheet (phone UI intact)',
       'is-phone' in ph['html'] and ph['nav'] != 'none' and ph['moreBefore'] == 'none' and ph2['open'] and ph2['more'] == 'flex' and ph2['h'] > 100 and 'MORE' in ph2['head'], {'before': ph, 'after': ph2})
    ck('D9 shop phone: no errors', len(errs) == 0 and pg.evaluate("() => window.__rej.length") == 0, (errs + pg.evaluate("() => window.__rej"))[:3])
    pg.close(); ctx.close()

    # ======================================================== E) default reset for all categories
    ctx, pg, errs = newpage(b, 1024, 768, seed_js(room='warehouse', mood='fluorescent'), False, 'RESET-T')
    pg.goto(BASE + '?net=local#/shop', wait_until='domcontentloaded')
    pywait(pg, "() => !!document.querySelector('.shop .shop-section[data-cat=\"itemskin\"]')", 30, 0.1)
    time.sleep(0.8)
    # spy on Storage.saveProfile + CLOUD_SYNC.schedulePush (same module singletons)
    pg.evaluate("""async () => {
      window.__sync = { save: 0, push: 0 };
      const st = await import('./js/core/storage.js?v=3.5');
      const _sp = st.Storage.saveProfile.bind(st.Storage);
      st.Storage.saveProfile = function(...a){ window.__sync.save += 1; return _sp(...a); };
      const _push = st.CLOUD_SYNC.schedulePush.bind(st.CLOUD_SYNC);
      st.CLOUD_SYNC.schedulePush = function(...a){ window.__sync.push += 1; return _push(...a); };
    }""")
    r0 = pg.evaluate("""() => Array.from(document.querySelectorAll('.shop-reset-btn')).map(b => ({ cat: b.getAttribute('data-cat'), txt: b.innerText.trim(), dis: b.disabled }))""")
    ck('E1 every shop category (9/9 · incl. ITEM SKIN · THEME · MASK · TITLE & FRAME) has a one-click [기본으로 되돌리기] while non-default',
       len(r0) == 9 and all((not x['dis']) and '기본으로 되돌리기' in x['txt'] for x in r0) and sorted(x['cat'] for x in r0) == sorted(['itemskin', 'gunmodel', 'mask', 'cardskin', 'emote', 'finish', 'crt', 'theme', 'title']), r0)
    pg.evaluate("() => document.querySelector('.shop-section[data-cat=\"itemskin\"]').scrollIntoView({ block: 'start' })")
    time.sleep(0.6)
    # click ITEM SKIN reset first (the brief's priority)
    pg.evaluate("() => document.querySelector('.shop-reset-btn[data-cat=\"itemskin\"]').click()")
    time.sleep(0.8)
    st1 = pg.evaluate("""() => { const s = window.__bluff.state; const btn = document.querySelector('.shop-reset-btn[data-cat="itemskin"]'); const cards = Array.from(document.querySelectorAll('.shop-section[data-cat="itemskin"] .shop-card')).filter(c => c.classList.contains('equipped')).length; return { eq: JSON.parse(JSON.stringify(s.profile.shop.equipped.itemskin)), btn: { txt: btn.innerText.trim(), dis: btn.disabled }, equippedCards: cards, toast: (document.querySelector('.toast') || {}).innerText || '', sync: window.__sync }; }""")
    ck('E2 ITEM SKIN [기본으로 되돌리기] → all slot skins unequipped (기본 아이템) · button flips to disabled [기본 장착 중] · 0 equipped cards · Storage.saveProfile + CLOUD_SYNC.schedulePush fired',
       st1['eq'] == {} and st1['btn']['dis'] is True and '기본 장착 중' in st1['btn']['txt'] and st1['equippedCards'] == 0 and st1['sync']['save'] >= 1 and st1['sync']['push'] >= 1, st1)
    pg.evaluate("""() => { const sec = document.querySelector('.shop-section[data-cat="itemskin"]'); if (sec) window.scrollTo(0, Math.max(0, sec.getBoundingClientRect().top + window.scrollY - 70)); }""")
    time.sleep(0.5)
    shot(pg, 'v35_shop_itemskin_reset_default.png')
    ck('E3 screenshot v35_shop_itemskin_reset_default.png', os.path.getsize(f'{OUT}/v35_shop_itemskin_reset_default.png') > 40000)
    # reset the remaining 8 categories by clicking each button
    rest = pg.evaluate("""() => { const out = {}; for (const cat of ['gunmodel', 'mask', 'cardskin', 'emote', 'finish', 'crt', 'theme', 'title']) { const b = document.querySelector('.shop-reset-btn[data-cat="' + cat + '"]'); if (b && !b.disabled) b.click(); const nb = document.querySelector('.shop-reset-btn[data-cat="' + cat + '"]'); out[cat] = nb ? { txt: nb.innerText.trim(), dis: nb.disabled } : null; } return out; }""")
    time.sleep(0.8)
    st2 = pg.evaluate("""() => { const s = window.__bluff.state; const sh = s.profile.shop; return { equipped: JSON.parse(JSON.stringify(sh.equipped)), room: s.roomTheme, mood: s.lightMood, settings: JSON.parse(JSON.stringify(s.profile.settings)), sync: window.__sync, updatedAt: s.profile.updatedAt }; }""")
    okdef = (st2['equipped']['gunmodel'] == 'base' and st2['equipped']['cardskin'] == 'classic' and st2['equipped']['emote'] == 'basic' and st2['equipped']['finish'] == 'gunmetal' and st2['equipped']['crt'] == 'emerald' and st2['equipped']['title'] == 'rookie' and st2['equipped']['mask'] is None and st2['room'] == 'basement' and st2['mood'] == 'tungsten')
    ck('E4 remaining categories reset to their free defaults: SHOTGUN MODEL base · CARD classic · EMOTE basic · FINISH gunmetal · CRT emerald · TITLE rookie · MASK removed · THEME basement + tungsten',
       okdef and all(v['dis'] and '기본 장착 중' in v['txt'] for v in rest.values()), {'equipped': st2['equipped'], 'room': st2['room'], 'mood': st2['mood'], 'rest': rest})
    ck('E5 reset writes through Storage (updatedAt bumped · saveProfile/schedulePush counters increased) → cloud sync queued',
       st2['sync']['save'] >= 9 and st2['sync']['push'] >= 9 and st2['updatedAt'] > 123, st2['sync'])
    # persisted across reload (localStorage round-trip)
    pg.reload(wait_until='domcontentloaded')
    pywait(pg, "() => !!(window.__bluff && window.__bluff.state && window.__bluff.state.booted)", 30, 0.1)
    pg.evaluate("() => { location.hash = '#/shop'; }")
    time.sleep(1.2)
    st3 = pg.evaluate("""() => { const s = window.__bluff.state; const sh = s.profile.shop; return { equipped: JSON.parse(JSON.stringify(sh.equipped)), room: s.roomTheme, mood: s.lightMood, btns: Array.from(document.querySelectorAll('.shop-reset-btn')).map(b => ({ c: b.getAttribute('data-cat'), d: b.disabled })) }; }""")
    ck('E6 after reload: all defaults persisted (equipped defaults + basement/tungsten) · every reset button shows disabled 기본 장착 중',
       st3['equipped']['gunmodel'] == 'base' and st3['equipped']['cardskin'] == 'classic' and st3['equipped']['emote'] == 'basic' and st3['equipped']['finish'] == 'gunmetal' and st3['equipped']['crt'] == 'emerald' and st3['equipped']['title'] == 'rookie' and st3['equipped']['mask'] is None and st3['equipped']['itemskin'] == {} and st3['room'] == 'basement' and st3['mood'] == 'tungsten' and len(st3['btns']) == 9 and all(x['d'] for x in st3['btns']), st3)
    ck('E7 reset flow: no errors', len(errs) == 0 and pg.evaluate("() => window.__rej.length") == 0, (errs + pg.evaluate("() => window.__rej"))[:3])
    pg.close(); ctx.close()

    # ======================================================== F) battle report
    ctx, pg, errs = newpage(b, 1024, 768, seed_js(), False, 'STATS-T')
    pg.goto(BASE + '?net=local#/lobby', wait_until='domcontentloaded')
    pywait(pg, "() => !!(window.__bluff && window.__bluff.state && window.__bluff.state.booted)", 30, 0.1)
    time.sleep(0.6)
    pg.evaluate("() => { document.querySelector('#acctBtn').click(); }")
    rp = pywait(pg, "() => { const r = document.querySelector('#acctReport'); return r ? { text: r.innerText.replace(/\\n+/g, ' | '), h: Math.round(r.getBoundingClientRect().height), w: Math.round(r.getBoundingClientRect().width) } : null; }", 15, 0.1)
    rep = (rp or {}).get('text', '')
    ck('F1 MY VIP ACCOUNT opens with the dark-gold BATTLE REPORT section (#acctReport · 전적 리포트)',
       bool(rp) and 'BATTLE REPORT' in rep and '전적 리포트' in rep and rp['h'] > 200, rp and {'h': rp['h'], 'w': rp['w']})
    ck('F2 cumulative W/L/winrate + best streak across games (buckshot 24-17 + hi-lo 5-4 → 29승 21패 · 승률 58% · 50판 · 잭팟 제외) · 최고 7연승',
       '29승' in rep and '21패' in rep and '승률 58%' in rep and '50판' in rep and '7연승' in rep, rep[:260])
    ck('F3 shotgun accuracy 47.7% (41 / 86발) · self-blank success 68.4% (13 / 19회)',
       '샷건 명중률 | 47.7%' in rep and '41 / 86발' in rep and '자공탄 성공률 | 68.4%' in rep and '13 / 19회' in rep, rep[:420])
    ck('F4 most-used tools TOP 3 in order (1 돋보기 14회 · 2 쇠톱 9회 · 3 음료 캔 6회) + every remaining tool count (수갑·재머 ×4 · 예언폰 ×2 · 유효기간 지난 약 ×1 · 스틸칩 ×1)',
       all(k in rep for k in ['TOP 3', '돋보기', '14회', '쇠톱', '9회', '음료 캔', '6회', '수갑 · 재머', '×4', '예언폰', '×2', '유효기간 지난 약', '×1', '스틸칩', '×1'])
       and rep.index('돋보기') < rep.index('쇠톱') < rep.index('음료 캔'), rep[:650])
    ck('F5 JACKPOT 777 stats: 총 스핀 23회 · 총 투입 130,000 · 총 회수 185,000 · 순수익 +55,000 · 회수율 142.3%',
       all(k in rep for k in ['JACKPOT 777', '잭팟 통계', '23회', '130,000', '185,000', '+55,000', '142.3%']), rep[-280:])
    ov = pg.evaluate("""() => { const r = document.querySelector('#acctReport').getBoundingClientRect(); const m = document.querySelector('.modal').getBoundingClientRect(); return { inside: r.left >= m.left - 1 && r.right <= m.right + 1, sw: document.documentElement.scrollWidth, vw: innerWidth, mBot: Math.round(m.bottom), vh: innerHeight }; }""")
    ck('F6 battle report fits inside the modal · modal fits the 1024×768 viewport · no horizontal overflow', ov['inside'] and ov['sw'] <= ov['vw'] + 1 and ov['mBot'] <= ov['vh'] + 1, ov)
    pg.evaluate("() => { const b = document.querySelector('.modal-body'); if (b) b.scrollTop = 150; }")
    time.sleep(0.5)
    shot(pg, 'v35_stats_report_1024.png')
    ck('F7 screenshot v35_stats_report_1024.png', os.path.getsize(f'{OUT}/v35_stats_report_1024.png') > 40000)
    # live accumulation
    acc1 = pg.evaluate("""() => { const s = window.__bluff.state; const b = s.statsReport(); s.recordCombat({ shots: 1, hits: 1, selfShots: 1, selfBlanks: 1, item: 'saw' }); const a = s.statsReport(); return { b: { shots: b.shots, hits: b.hits, selfShots: b.selfShots, selfBlanks: b.selfBlanks, saw: (b.items.find(x => x.key === 'saw') || {}).count }, a: { shots: a.shots, hits: a.hits, selfShots: a.selfShots, selfBlanks: a.selfBlanks, saw: (a.items.find(x => x.key === 'saw') || {}).count } }; }""")
    ck('F8 recordCombat accumulates live (shots+1 · hits+1 · selfShots+1 · selfBlanks+1 · saw 9→10)',
       acc1['a']['shots'] == acc1['b']['shots'] + 1 and acc1['a']['hits'] == acc1['b']['hits'] + 1 and acc1['a']['selfShots'] == acc1['b']['selfShots'] + 1 and acc1['a']['selfBlanks'] == acc1['b']['selfBlanks'] + 1 and acc1['a']['saw'] == acc1['b']['saw'] + 1, acc1)
    # jackpotResolve stake accounting (paid spin 10,000 = stake only, chips delta = win − bet(0))
    jp1 = pg.evaluate("""() => { const s = window.__bluff.state; const c0 = s.chips; const j0 = JSON.parse(JSON.stringify(s.jackpotState)); s.jackpotResolve({ bet: 0, stake: 10000, win: 0, note: 'qa' }); const j1 = JSON.parse(JSON.stringify(s.jackpotState)); const c1 = s.chips; s.jackpotResolve({ bet: 0, stake: 0, win: 50000, note: 'qa' }); const j2 = JSON.parse(JSON.stringify(s.jackpotState)); const c2 = s.chips; return { j0: { spins: j0.totalSpins, bet: j0.totalBet, win: j0.totalWin }, j1: { spins: j1.totalSpins, bet: j1.totalBet, win: j1.totalWin }, j2: { spins: j2.totalSpins, bet: j2.totalBet, win: j2.totalWin }, c0, c1, c2 }; }""")
    ck('F9 jackpotResolve stake: paid spin adds totalBet +10,000 (chips untouched on a loss) · free/ticket stake 0 → bet unchanged · win adds totalWin +50,000 (+chips) · totalSpins +1 each',
       jp1['j1']['bet'] == jp1['j0']['bet'] + 10000 and jp1['j1']['win'] == jp1['j0']['win'] and jp1['j1']['spins'] == jp1['j0']['spins'] + 1 and jp1['c1'] == jp1['c0']
       and jp1['j2']['bet'] == jp1['j1']['bet'] and jp1['j2']['win'] == jp1['j1']['win'] + 50000 and jp1['j2']['spins'] == jp1['j1']['spins'] + 1 and jp1['c2'] == jp1['c1'] + 50000, jp1)
    # legacy profile (no combat / no totalBet/totalWin) → zeros safely, no throw
    leg = pg.evaluate("""() => { const s = window.__bluff.state; const bk = JSON.parse(JSON.stringify(s.profile.combat)); const bk2 = JSON.parse(JSON.stringify(s.jackpotState)); delete s.profile.combat; delete s.profile.jackpot.totalBet; delete s.profile.jackpot.totalWin; const r = s.statsReport(); const out = { shots: r.shots, hits: r.hits, accuracy: r.accuracy, selfRate: r.selfRate, items: r.items.length, jp: r.jackpot, wins: r.wins, losses: r.losses }; s.profile.combat = bk; s.jackpotState.totalBet = bk2.totalBet; s.jackpotState.totalWin = bk2.totalWin; return out; }""")
    ck('F10 legacy profile (missing combat + 잭팟 totalBet/totalWin): report starts safely from 0 (no throw) · W/L still from stats',
       leg['shots'] == 0 and leg['hits'] == 0 and leg['accuracy'] == 0 and leg['selfRate'] == 0 and leg['items'] == 0 and leg['jp']['bet'] == 0 and leg['jp']['won'] == 0 and leg['jp']['net'] == 0 and leg['jp']['roi'] == 0 and leg['wins'] == 29 and leg['losses'] == 21, leg)
    # persistence: reload keeps the new combat + jackpot totals (Storage / CLOUD_SYNC)
    pg.reload(wait_until='domcontentloaded')
    pywait(pg, "() => !!(window.__bluff && window.__bluff.state && window.__bluff.state.booted)", 30, 0.1)
    time.sleep(0.4)
    pers = pg.evaluate("() => { const r = window.__bluff.state.statsReport(); return { shots: r.shots, hits: r.hits, saw: (r.items.find(x => x.key === 'saw') || {}).count, jp: r.jackpot }; }")
    ck('F11 after reload: combat shot/saw counters and 잭팟 totals persisted (Storage round-trip · schedulePush on every save)',
       pers['shots'] == 87 and pers['hits'] == 42 and pers['saw'] == 10 and pers['jp']['spins'] == 25 and pers['jp']['bet'] == 140000 and pers['jp']['won'] == 235000, pers)
    ck('F12 battle report: no errors', len(errs) == 0 and pg.evaluate("() => window.__rej.length") == 0, (errs + pg.evaluate("() => window.__rej"))[:3])
    pg.close(); ctx.close()

    # ======================================================== G) JACKPOT 777 single lever + skull redraw
    ctx, pg, errs = newpage(b, 1024, 768, seed_js(), False, 'JP')
    pg.goto(BASE + '?net=local#/jackpot', wait_until='domcontentloaded')
    okJP = pywait(pg, "() => { const v = window.__bluff.getView(); if (!v || !v.debug) return false; const d = v.debug(); return d.screen === 'jackpot' && d.scene3d && d.scene3d.ready; }", 70, 0.2)
    time.sleep(1.0)
    lever = pg.evaluate("""() => {
      const s = window.__JP_SCENE__; if (!s || !s.machine) return null;
      const THREEv = s.machine.matrixWorld ? 1 : 1;
      let live = 0, inLever = 0, minX = 99, maxX = -99, maxY = -99;
      const v0 = s.machine.position.clone(), v1 = s.machine.position.clone(), v2 = s.machine.position.clone();
      s.machine.updateMatrixWorld(true);
      s.machine.traverse((o) => {
        if (!o.isMesh || !o.geometry || !o.geometry.index) return;
        const pos = o.geometry.attributes.position; const idx = o.geometry.index; const m = o.matrixWorld;
        for (let i = 0; i < idx.count; i += 3) {
          const a = idx.getX(i), b = idx.getX(i + 1), c = idx.getX(i + 2);
          if (a === b && b === c) continue; // degenerate removed lever triangles
          v0.fromBufferAttribute(pos, a).applyMatrix4(m);
          v1.fromBufferAttribute(pos, b).applyMatrix4(m);
          v2.fromBufferAttribute(pos, c).applyMatrix4(m);
          const cx = (v0.x + v1.x + v2.x) / 3, cy = (v0.y + v1.y + v2.y) / 3, cz = (v0.z + v1.z + v2.z) / 3;
          live += 1;
          if (cx > maxX) maxX = cx; if (cy > maxY) maxY = cy;
          if (cx > 0.60 && cy > 1.00) inLever += 1; // old static brown lever arm zone (removed)
        }
      });
      return { live, inLever, maxX: +maxX.toFixed(3), maxY: +maxY.toFixed(3) };
    }""")
    ck('G1 slot_machine.glb runtime: 1394 live triangles · ZERO triangles in the old static lever zone (x>0.60 & y>1.00 · machine right edge maxX ≤ 0.58) → only ONE lever remains',
       bool(lever) and lever['live'] == 1394 and lever['inLever'] == 0 and lever['maxX'] <= 0.585, lever)
    shot(pg, 'v35_jackpot_single_lever_1024.png')
    ck('G2 screenshot v35_jackpot_single_lever_1024.png', os.path.getsize(f'{OUT}/v35_jackpot_single_lever_1024.png') > 40000)
    # articulated steel lever animation regression: pull → angle rises → springs back to 0
    pg.evaluate("() => { window.__JP_SCENE__.pullLever(); }")
    la = pywait(pg, "() => { const s = window.__JP_SCENE__; return (s && Math.abs(s.leverAngle) > 0.15) ? +Math.abs(s.leverAngle).toFixed(3) : null; }", 15, 0.05)
    back = pywait(pg, "() => { const s = window.__JP_SCENE__; return (s && !s.leverAnim && Math.abs(s.leverAngle) < 0.01) ? true : null; }", 20, 0.1)
    ck('G3 articulated steel lever still pulls and springs back (max angle > 0.15 rad → settles at 0)',
       bool(la) and bool(back), {'peak': la, 'back': back})
    # skull closeup: reel 1 = 7, reel 2 = diamond, reel 3 = skull (same camera as the v3.4.5 closeup)
    pg.evaluate("""() => { for (const sel of ['#jpResult', '.jp-top', '.jp-bonus', '.jp-bottom', '.gbar', '#topbar']) document.querySelectorAll(sel).forEach(e => { e.style.display = 'none'; }); }""")
    pg.evaluate("""() => {
      const s = window.__JP_SCENE__; if (!s) return false;
      const ang = (k) => (2 * Math.PI * (k + 0.5)) / 6;
      s.reels.forEach((r, i) => { r.spin = null; r.settle = null; r.group.rotation.x = ang(i); });
      s.winFlash = 0; s.bulbFlash = 0; s.shakeT = 0;
      s.camY = 1.488; s.camDist = 1.42;
      s.camera.position.set(0, s.camY, s.camDist);
      s.camera.lookAt(-0.112, 1.488, 0.56);
      s.camera.updateProjectionMatrix();
      return true;
    }""")
    time.sleep(1.2)
    shot(pg, 'v35_jackpot_skull_closeup.png')
    ck('G4 screenshot v35_jackpot_skull_closeup.png', os.path.getsize(f'{OUT}/v35_jackpot_skull_closeup.png') > 40000)
    tex = pg.evaluate("() => { const s = window.__JP_SCENE__; const t = s && s.reelTex; return t && t.image ? { w: t.image.width, h: t.image.height } : null; }")
    ck('G5 reel texture still 3072×512 (6×512 cells · skull redraw at the same resolution)', bool(tex) and tex['w'] == 3072 and tex['h'] == 512, tex)
    ck('G6 jackpot: no errors', len(errs) == 0 and pg.evaluate("() => window.__rej.length") == 0, (errs + pg.evaluate("() => window.__rej"))[:3])
    pg.close(); ctx.close()

    b.close()

print(f"\n==== v3.5 QA: {R['pass']} PASS / {R['fail']} FAIL ====", flush=True)
json.dump(R, open(f'{ROOT}/tests/results/v35_qa.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
sys.exit(1 if R['fail'] else 0)
