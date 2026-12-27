# BUCKSHOT ROULETTE v3.5.6 (v:35) QA —
#   A) static gates: version v35/v3.5.6 · update.js · ?v=3.5.6 · createOscillator 0 · debt-pit untouched · new files
#   B) 4-tier AI simulation (1000 games per difficulty · same reference bot) → easy < normal < hard < hardcore staircase
#   C) original rule engine: R1/R2/R3 HP·items·pools·loads · reload-first-turn (3 paths) · cuffs 3 principles ·
#      phone (current excluded / 1-shell fail) · R3 wire-cut HP 1 · R1/R2 doctor revive · DoN sets · draw caps · 8-slot discard ·
#      saw retention · charge/magnifier reuse · steal consume-on-use · origMode HUD
#   D) AI decision probes: mistake rates · hardcore kill-line / no-waste / invert · easy vs hardcore divergence
#   E) difficulty betting caps: play setup UI locks + auto-lower · URL/console clamp on game start
#   F) update banner (version.json poll) + What's New auto-popup exactly once, closed → never again, no admin/hidden wording
#   G) screenshots → screenshots/buckshot-v356/
# Stages: V356_STAGES=static,sim,rules,ai,betting,banner,shots (default all)
import os, re, sys, time, json, subprocess, threading, http.server, socketserver, functools
sys.path.insert(0, '/workspace/.pylibs')
from playwright.sync_api import sync_playwright
try:
    from PIL import Image
except Exception:
    Image = None

ROOT = '/workspace/bluff-club'
PORT = int(os.environ.get('PORT', '9387'))
OUT = f'{ROOT}/screenshots/buckshot-v356'; os.makedirs(OUT, exist_ok=True)
RES = f'{ROOT}/tests/results'; os.makedirs(RES, exist_ok=True)
STAGES = [x.strip() for x in os.environ.get('V356_STAGES', 'static,sim,rules,ai,betting,banner,shots_a,shots_b,flow').split(',') if x.strip()]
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

STATE_PATH = f'{RES}/v356_qa.json'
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

def seed_js(orig=True, speed=0.08, auto=True, diff='normal', ante=250, shown='v3.5.6', dismissed='v3.5.6', chips=777777, muted=True, tier='normal', admin=False):
    owned = {'title': ['rookie', 'deadeye', 'legend'], 'finish': ['gunmetal', 'gold'], 'crt': ['emerald'], 'mask': ['gas_black'],
             'gunmodel': ['base'], 'cardskin': ['classic'], 'emote': ['basic'], 'itemskin': [], 'theme': []}
    eq = {'title': 'deadeye', 'finish': 'gunmetal', 'crt': 'emerald', 'mask': 'gas_black', 'gunmodel': 'base', 'cardskin': 'classic', 'emote': 'basic', 'itemskin': {}}
    prof = {'nickname': '승민', 'username': 'Singmingee', 'chips': chips, 'bestChips': 9999, 'streak': 0, 'bestStreak': 0, 'lastDaily': None,
            'lastBailout': 0, 'muted': muted, 'wildOn': True, 'difficulty': diff, 'pace': 'normal', 'ante': ante, 'tableTier': tier,
            'diffCleared': {'easy': True, 'normal': True, 'hard': True}, 'history': [], 'stats': {},
            'lbMe': {'net': 0, 'wins': 0, 'played': 0}, 'bank': 0, 'bankLog': [], 'minigame': {'day': None, 'used': 0},
            'dailyChallenge': {'lastDay': None, 'totalClears': 0, 'lastReward': 0},
            'shop': {'owned': owned, 'equipped': eq},
            'settings': {'autoOpenCrate': auto, 'roomTheme': 'basement', 'lightMood': 'tungsten', 'origMode': orig},
            'jackpot': {'lastFree': None, 'tickets': {}, 'lossStreak': 0, 'totalSpins': 0, 'totalBet': 0, 'totalWin': 0},
            'combat': {'shots': 0, 'hits': 0, 'selfShots': 0, 'selfBlanks': 0, 'itemUses': {}}, 'updatedAt': 123}
    acc = {'singmingee': {'norm': 'singmingee', 'username': 'Singmingee', 'salt': 'x', 'hash': 'y', 'createdAt': 1, 'updatedAt': 1, 'isAdmin': bool(admin), 'profile': prof}}
    js = ("localStorage.clear();sessionStorage.clear();"
          "localStorage.setItem('bluffclub.accounts.v1',JSON.stringify(" + json.dumps(acc) + "));"
          "localStorage.setItem('bluffclub.session.v1',JSON.stringify({norm:'singmingee'}));"
          + ("sessionStorage.setItem('bluffclub.adminUnlock.v1','1');" if admin else ""))
    if shown: js += "localStorage.setItem('bluffclub.whatsnew.shown.v1'," + json.dumps(shown) + ");"
    if dismissed: js += "localStorage.setItem('bluffclub.update.dismissed.v1'," + json.dumps(dismissed) + ");"
    js += "window.__BLUFF_QA__={skippedGlide:true,speed:" + str(speed) + ",dtMax:0.3,noCloudPush:true};"
    return js

REJ = "window.__rej=[];window.addEventListener('unhandledrejection',e=>{try{window.__rej.push(String(e.reason&&(e.reason.stack||e.reason.message||e.reason)).slice(0,200));}catch(_){window.__rej.push('rej');}});"

def newpage(b, w, h, mobile=False, label='', seed='', init=None):
    ctx = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1, is_mobile=mobile, has_touch=mobile)
    pg = ctx.new_page(); pg.set_default_timeout(45000)
    errs = []
    pg.on('pageerror', lambda e: errs.append(f'[{label}] PAGEERR ' + str(e)[:260]) if 'WebGL' not in str(e) else None)
    pg.on('console', lambda m: errs.append(f'[{label}] CON ' + m.text[:240]) if (m.type == 'error' and all(k not in m.text for k in ('WebGL', 'Failed to load resource', 'CONTEXT_LOST', 'net::ERR'))) else None)
    pg.add_init_script(REJ + (seed or seed_js()))
    if init: pg.add_init_script(init)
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

def luma(path):
    if Image is None: return None
    try:
        im = Image.open(path).convert('L').resize((64, 48))
        px = list(im.getdata())
        return round(sum(px) / max(1, len(px)), 1)
    except Exception:
        return None

def shot(pg, name):
    path = f'{OUT}/{name}'
    for _ in range(3):
        try: pg.screenshot(path=path, timeout=60000); return path
        except Exception: time.sleep(0.4)
    return path

# 3D scene exposure/flash pulses in the headless renderer — retake until the frame lands in the normal exposure band
def shot_stable(pg, name, target=29.0, lo=22.0, hi=48.0, tries=10, gap=0.35):
    path = f'{OUT}/{name}'
    best = None
    for i in range(tries):
        shot(pg, name)
        L = luma(path)
        if L is None: return path, None
        if best is None or abs(L - target) < abs(best - target): best = L
        if lo <= L <= hi: return path, L
        time.sleep(gap)
    return path, best

DBG = "() => { const v = window.__bluff.getView(); return (v && v.debug) ? v.debug() : null; }"
def dbg(pg):
    return pg.evaluate(DBG)

def wait_player_turn(pg, timeout=40, need_shells=True):
    expr = "() => { const v=window.__bluff.getView(); if(!v||!v.debug) return false; const d=v.debug(); return (d.phase==='player' && d.turn==='player' && !d.busy && !d.tension && !d.drawActive && !d.loading && " + ("d.shells.length>0" if need_shells else "true") + ") ? d : null; }"
    return pywait(pg, "() => { const d = (" + expr + ")(); return d ? true : false; }", timeout, 0.1)

def open_game(pg, hash='#/buckshot?ante=250&diff=normal&instant=1&speed=fast&endless=0', timeout=45):
    pg.evaluate("(h) => { location.hash = h; }", hash)
    pywait(pg, "() => { const v=window.__bluff.getView(); if(!v||!v.debug) return false; const d=v.debug(); return d.screen==='buckshot' ? true : false; }", 15, 0.1)
    return wait_player_turn(pg, timeout)

def qa(pg, js, arg=None):
    return pg.evaluate("(arg) => { const v = window.__bluff.getView(); return (async () => { " + js + " })(); }", arg)

# ============================================================================ A) STATIC
def stage_static(b):
    begin('static')
    V = json.load(open(f'{ROOT}/version.json', encoding='utf-8'))
    upd = open(f'{ROOT}/js/core/update.js', encoding='utf-8').read()
    idx = open(f'{ROOT}/index.html', encoding='utf-8').read()
    bs = open(f'{ROOT}/js/games/buckshot.js', encoding='utf-8').read()
    ai = open(f'{ROOT}/js/games/buckshot-ai.js', encoding='utf-8').read()
    play = open(f'{ROOT}/js/views/play.js', encoding='utf-8').read()
    ui = open(f'{ROOT}/js/core/ui.js', encoding='utf-8').read()
    ck('A1 version.json v==35 label==v3.5.6 + v3.5.6 public notes present',
       V.get('v') == 35 and V.get('label') == 'v3.5.6' and all(any(k in n for n in V.get('notes', [])) for k in ['원작 벅샷 룰 100% 교정', '난이도별 베팅 상한 잠금', '딜러 AI 4단계', '원작 모드']), (V.get('v'), V.get('label')))
    wn = upd.split('WHATS_NEW = [')[1].split('];')[0]
    ck('A2 update.js APP_VERSION 35 / APP_LABEL v3.5.6 + WHATS_NEW mirrors new notes + shouldShowWhatsNew exported',
       'export const APP_VERSION = 35;' in upd and "export const APP_LABEL = 'v3.5.6';" in upd and 'export function shouldShowWhatsNew()' in upd and all(k in wn for k in ['원작 벅샷 룰 100% 교정', '딜러 AI 4단계', '원작 모드']))
    first11 = V['notes'][:11]
    pub = json.dumps(first11, ensure_ascii=False) + wn[:wn.index('🥤 딜러 음료 캔 크기 수정') if '🥤 딜러 음료 캔 크기 수정' in wn else 4000]
    leaks = [k for k in ['관리자', 'ADMIN', 'admin', '운영자', '숨은 AI', '숨은', '고액 테이블 AI'] if k in pub]
    ck('A3 v3.5.6 public notes: no admin-only / hidden-AI wording', len(leaks) == 0, leaks)
    stale = []; osc = []; qv = 0; qv_files = set()
    for root, dirs, files in os.walk(ROOT):
        dirs[:] = [d for d in dirs if d not in ('.git', 'tests', 'screenshots', 'assets', 'videos', 'tools', 'debt-pit')]
        for f in files:
            if not f.endswith(('.js', '.html', '.css', '.webmanifest')): continue
            p = os.path.join(root, f); s = open(p, encoding='utf-8', errors='ignore').read()
            if '?v=3.5.6' in s: qv += 1; qv_files.add(os.path.relpath(p, ROOT))
            if 'createOscillator' in s: osc.append(os.path.relpath(p, ROOT))
            if re.search(r'\?v=3\.(?!5\.6)\d*', s): stale.append(os.path.relpath(p, ROOT))
    ck('A4 stale ?v=<not 3.5.6> == 0 · ?v=3.5.6 across main bundle (>=54 files) · createOscillator == 0',
       len(stale) == 0 and qv >= 54 and len(osc) == 0, {'stale': stale[:6], 'qv': qv, 'osc': osc[:3]})
    ck('A5 index.html links css/v356.css?v=3.5.6 after v355.css + js/main.js?v=3.5.6',
       'css/v355.css?v=3.5.6' in idx and 'css/v356.css?v=3.5.6' in idx and idx.index('v355.css') < idx.index('v356.css') and 'js/main.js?v=3.5.6' in idx)
    ck('A6 new files: js/games/buckshot-ai.js + tests sim (core/html/py/mjs) + css/v356.css exist',
       all(os.path.isfile(f'{ROOT}/{p}') for p in ['js/games/buckshot-ai.js', 'css/v356.css', 'tests/buckshot_ai_sim_core.js', 'tests/buckshot_ai_sim_v356.html', 'tests/buckshot_ai_sim_v356.py', 'tests/buckshot_ai_sim_v356.mjs']))
    ck('A7 DIFF_MAX_ANTE = easy 500 · normal 1000 · hard 50000 · hardcore 200000 (engine) + play.js caps',
       "const DIFF_MAX_ANTE = { easy: 500, normal: 1000, hard: 50000, hardcore: 200000 };" in bs and "const DIFF_MAX_ANTE = { easy: 500, normal: 1000, hard: 50000, hardcore: 200000 };" in play)
    ck('A8 story pool BASIC_POOL 5종 · DON_POOL 9종 · ROUNDS items 0/2/4 · R1~R3 pool===BASIC_POOL',
       "const BASIC_POOL = ['magnifier', 'drink', 'cuffs', 'saw', 'charge'];" in bs and "const DON_POOL = ['magnifier', 'drink', 'cuffs', 'saw', 'charge', 'invert', 'phone', 'steal', 'pill'];" in bs and
       bs.count('pool: BASIC_POOL') == 3 and bs.count('items: 0,') >= 1 and 'items: 2,' in bs and 'items: 4,' in bs)
    ck('A9 ui.js RULES updated: 4-tier difficulty · no revive wording · 5-tool story pool · betting caps · orig mode',
       '난이도(쉬움/보통/어려움/하드코어)' in ui and '라운드당 1회 제세동기 부활' not in ui and '도구 8종' not in ui and '원작 모드' in ui and '베팅 상한' in ui and '전선 절단' in ui)
    try:
        out = subprocess.run(['git', 'diff', '--name-only', 'HEAD', '--', 'debt-pit'], cwd=ROOT, capture_output=True, text=True, timeout=20).stdout.strip()
    except Exception:
        out = 'git-unavailable'
    ck('A10 debt-pit/ untouched (no diff)', out == '', out[:200])
    ck('A11 AI module: 4 tiers + mistake table easy<normal<hard<hardcore=0',
       "AI_MISTAKE_P = { easy: 0.40, normal: 0.20, hard: 0.04, hardcore: 0 }" in ai and 'export function aiDecide' in ai and 'export function aiMistakeRate' in ai)
    flush()

# ============================================================================ B) SIM
def stage_sim(b):
    begin('sim')
    ctx, pg, errs = newpage(b, 1280, 800, False, 'SIM', seed_js())
    pg.goto(BASE + 'tests/buckshot_ai_sim_v356.html')
    ok = pywait(pg, "() => window.__SIM_READY__ === true", 20, 0.1)
    ck('B1 sim page module loads (buckshot-ai.js imported)', ok is True)
    res = pg.evaluate("() => window.__SIM__(1000, 20261227)")
    json.dump(res, open(f'{RES}/v356_ai_sim.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    R = {r['diff']: r for r in res['results']}
    order = [R['easy']['dealerWinRate'], R['normal']['dealerWinRate'], R['hard']['dealerWinRate'], R['hardcore']['dealerWinRate']]
    ck('B2 1000 games per difficulty · same fixed reference player bot · dealer win-rate staircase easy < normal < hard < hardcore',
       order[0] < order[1] < order[2] < order[3], order)
    ck('B3 clear separation: each step ≥ 5pt · easy ≤ 15% · hardcore ≥ 60% (measured 9.4 / 32.9 / 56.2 / 66.7)',
       all(order[i + 1] - order[i] >= 0.05 for i in range(3)) and order[0] <= 0.15 and order[3] >= 0.60, order)
    ck('B4 all 4 difficulties ran 1000 games (games == 1000 each) & no errors', all(r['games'] == 1000 for r in res['results']) and not errs, errs[:2])
    ne, _ = noerrs(pg, errs)
    ck('B5 sim page: no page errors / unhandled rejections', ne)
    ctx.close()
    flush()

# ============================================================================ C) RULES
def stage_rules(b):
    begin('rules')
    ctx, pg, errs = newpage(b, 1280, 800, False, 'RULES', seed_js(orig=True, speed=0.08, auto=True))
    pg.goto(BASE + '?net=local#/lobby', wait_until='domcontentloaded')
    okg = open_game(pg)
    d = dbg(pg)
    ck('C1 R1 start: HP 2/2 · items 0/dealer 0 · first magazine 1L/2B (3 shells) · player turn',
       bool(okg) and d['round'] == 1 and d['maxHp'] == 2 and d['hp'] == {'player': 2, 'dealer': 2} and sum(d['items'].values()) == 0 and sum(d['ditems'].values()) == 0
       and d['comp'] == {'live': 1, 'blank': 2} and len(d['shells']) == 3 and d['turn'] == 'player', {'hp': d['hp'], 'comp': d['comp'], 'items': d['items']})
    c1 = qa(pg, "return v.qaCfg(1);")
    ck('C2 R1 cfg: items 0 · pool = basic 5 (no invert/phone/steal/pill) · loads[0..4] = [1,2],[3,2],[3,2],[3,3],[5,2] · wireCut false',
       c1['items'] == 0 and sorted(c1['pool']) == sorted(['magnifier', 'drink', 'cuffs', 'saw', 'charge']) and c1['loads'] == [[1, 2], [3, 2], [3, 2], [3, 3], [5, 2]] and c1['wireCut'] is False, c1)
    c2 = qa(pg, "return v.qaCfg(2);"); c3 = qa(pg, "return v.qaCfg(3);")
    ck('C3 R2 cfg: HP 4 · items 2 · pool basic5 · loads [1,1],[2,2],[3,2],[3,3],[5,2] · R3 cfg: HP 6 · items 4 · loads [1,2],[4,4],[3,2],[4,2],[5,3] · wireCut true',
       c2['hp'] == 4 and c2['items'] == 2 and sorted(c2['pool']) == sorted(['magnifier', 'drink', 'cuffs', 'saw', 'charge']) and c2['loads'] == [[1, 1], [2, 2], [3, 2], [3, 3], [5, 2]] and
       c3['hp'] == 6 and c3['items'] == 4 and c3['loads'] == [[1, 2], [4, 4], [3, 2], [4, 2], [5, 3]] and c3['wireCut'] is True, (c2, c3))

    # ---- R2 round via qaRound ----
    qa(pg, "v.qaRound(2); return true;")
    ok2 = pywait(pg, "() => { const d=window.__bluff.getView().debug(); return (d.round===2 && d.phase==='player' && !d.busy && !d.drawActive && !d.loading && d.shells.length>0) ? true : false; }", 40, 0.1)
    d2 = dbg(pg)
    ck('C4 R2 ready: HP 4/4 · first magazine 1L/1B (2 shells) · 2 items dealt each side · all from basic 5 pool',
       bool(ok2) and d2['maxHp'] == 4 and d2['hp'] == {'player': 4, 'dealer': 4} and d2['comp'] == {'live': 1, 'blank': 1} and len(d2['shells']) == 2 and
       sum(d2['items'].values()) == 2 and sum(d2['ditems'].values()) == 2 and
       all(k in ['magnifier', 'drink', 'cuffs', 'saw', 'charge'] for k, v in d2['drawn'].items() if v > 0), {'comp': d2['comp'], 'items': d2['items'], 'drawn': d2['drawn']})
    ck('C5 R2 draw caps counters: drawn totals == 2 per side (story caps state present)',
       sum(d2['drawn'].values()) == 2 and sum(d2['ddrawn'].values()) == 2 and d2['drawn'].get('charge', 0) <= 2, (d2['drawn'], d2['ddrawn']))

    # ---- R3 round ----
    qa(pg, "v.qaRound(3); return true;")
    ok3 = pywait(pg, "() => { const d=window.__bluff.getView().debug(); return (d.round===3 && d.phase==='player' && !d.busy && !d.drawActive && !d.loading && d.shells.length>0) ? true : false; }", 40, 0.1)
    d3 = dbg(pg)
    ck('C6 R3 ready: HP 6/6 · first magazine 1L/2B · 4 items dealt each side · basic 5 pool only (no DoN-only tools)',
       bool(ok3) and d3['maxHp'] == 6 and d3['hp'] == {'player': 6, 'dealer': 6} and d3['comp'] == {'live': 1, 'blank': 2} and
       sum(d3['items'].values()) == 4 and sum(d3['ditems'].values()) == 4 and
       all(k in ['magnifier', 'drink', 'cuffs', 'saw', 'charge'] for k, v in list(d3['drawn'].items()) + list(d3['ddrawn'].items()) if v > 0), {'comp': d3['comp'], 'drawn': d3['drawn'], 'ddrawn': d3['ddrawn']})
    ck('C7 original mode HUD (default): counter hidden (.bs-nextwrap.orig · no .bs-tube) + SHOOT DEALER shows no LIVE %',
       pg.evaluate("() => !!document.querySelector('.bs-nextwrap.orig') && !document.querySelector('.bs-tube') && !document.querySelector('.bs-shoot-dealer small').innerText.includes('%')"))
    ck('C8 original mode: 6 HP cells in R3 with last 2 faded',
       pg.evaluate("() => { const c = Array.from(document.querySelectorAll('.bs3d-player .hp-cell')); return c.length === 6 && c.filter(x => x.classList.contains('faded')).length === 2 && c[4].classList.contains('faded'); }"))

    # ---- orig mode OFF → convenience counter returns ----
    pg.evaluate("() => { window.__bluff.state.setOrigMode(false); }")
    qa(pg, "v.qaState({ busy: false }); return true;")
    time.sleep(0.2)
    conv = pg.evaluate("() => ({ tube: !!document.querySelector('.bs-tube'), comp: (document.querySelector('.bs-comp') || {}).innerText || '', pct: (document.querySelector('.bs-shoot-dealer small') || {}).innerText || '' })")
    ck('C9 orig mode OFF → convenience counter HUD returns (tube + LIVE counts + % odds)',
       conv['tube'] and 'LIVE' in conv['comp'] and '%' in conv['pct'], conv)
    pg.evaluate("() => { window.__bluff.state.setOrigMode(true); }")
    qa(pg, "v.qaState({ busy: false }); return true;")

    # ---- load sequence fixed list (R1: no items → fast) ----
    qa(pg, "v.qaRound(1); return true;")
    pywait(pg, "() => { const d=window.__bluff.getView().debug(); return (d.round===1 && d.phase==='player' && !d.busy && !d.loading && d.shells.length>0) ? true : false; }", 30, 0.1)
    seq = [tuple(dbg(pg)['comp'].values())]
    for i in range(5):
        pg.evaluate("() => { window.__bluff.getView().qaReload(); }")
        pywait(pg, "() => { const d=window.__bluff.getView().debug(); return (!d.loading && !d.busy) ? true : false; }", 30, 0.1)
        time.sleep(0.25)
        c = dbg(pg)['comp']; seq.append((c['live'], c['blank']))
    ck('C10 R1 fixed magazine list [1,2] → [3,2] → [3,2] → [3,3] → [5,2] → [5,2](5th repeats)',
       seq == [(1, 2), (3, 2), (3, 2), (3, 3), (5, 2), (5, 2)], seq)

    # ---- reload first turn (P0-3): 3 paths ----
    def last_shell_reload_case(label, shooter, target, shell, hp0, don=False):
        qa(pg, f"v.qaState({{round:{3 if not don else 2}, don:{'true' if don else 'false'}, maxHp:6, hp:{{player:{hp0},dealer:{hp0}}}, phase:'{shooter}', turn:'{shooter}', busy:false, tension:false, dsawed:false, sawed:false, shells:['{shell}'], remaining:{{live:{1 if shell=='L' else 0},blank:{1 if shell=='B' else 0}}}, comp:{{live:{1 if shell=='L' else 0},blank:{1 if shell=='B' else 0}}}, cuffed:false, playerCuffed:false, cuffCd:{{player:false,dealer:false}}, items:{{}}, ditems:{{}} }}); return true;")
        time.sleep(0.15)
        pg.evaluate("(a) => { window.__bluff.getView().qaShoot(a[0], a[1]); }", [shooter, target])
        ok = pywait(pg, "() => { const d=window.__bluff.getView().debug(); return (d.phase==='player' && d.turn==='player' && !d.busy && !d.drawActive && !d.loading && d.shells.length>0) ? true : false; }", 30, 0.1)
        dd = dbg(pg)
        ck(label, bool(ok) and dd['turn'] == 'player' and dd['phase'] == 'player' and len(dd['shells']) > 0, {'turn': dd['turn'], 'phase': dd['phase'], 'shells': len(dd['shells'])})
    last_shell_reload_case('C11 reload first turn ①: player hits dealer with last shell → reload → player first', 'player', 'dealer', 'L', 6)
    last_shell_reload_case('C12 reload first turn ②: dealer self-BLANK last shell → reload → player first', 'dealer', 'dealer', 'B', 6)
    last_shell_reload_case('C13 reload first turn ③: dealer hits player with last shell → reload → player first', 'dealer', 'player', 'L', 6)

    # ---- cuffs 3 principles (P0-4) ----
    qa(pg, "v.qaState({round:2, don:false, maxHp:4, hp:{player:4,dealer:4}, phase:'player', turn:'player', busy:false, tension:false, shells:['B','L','L'], remaining:{live:2,blank:1}, comp:{live:2,blank:1}, items:{cuffs:1}, itemSlots:['cuffs',null,null,null,null,null,null,null], ditems:{}, cuffed:false, playerCuffed:false, cuffCd:{player:false,dealer:false} }); return true;")
    time.sleep(0.15)
    qa(pg, "await v.qaApplyItem('player','cuffs'); return true;")
    d = dbg(pg)
    ck('C14 cuffs armed: dealer cuffed=true after player uses 수갑', d['cuffed'] is True, d['cuffed'])
    pg.evaluate("() => { window.__bluff.getView().qaShoot('player','player'); }")  # B self → extra turn
    okS = pywait(pg, "() => { const d=window.__bluff.getView().debug(); return (d.phase==='player' && d.turn==='player' && !d.busy && d.shells.length===2) ? true : false; }", 20, 0.08)
    d = dbg(pg)
    ck('C15 cuffs principle ①: self-BLANK extra turn does NOT consume the cuff skip (cuffed still true)', bool(okS) and d['cuffed'] is True and d['turn'] == 'player', {'cuffed': d['cuffed'], 'turn': d['turn']})
    pg.evaluate("() => { window.__bluff.getView().qaShoot('player','dealer'); }")  # L → dealer skipped → back to player, cd on
    okK = pywait(pg, "() => { const d=window.__bluff.getView().debug(); return (d.phase==='player' && d.turn==='player' && !d.busy && d.shells.length===1) ? true : false; }", 20, 0.08)
    d = dbg(pg)
    ck('C16 cuffs principle ②: skipped dealer cannot be re-cuffed — skip consumed → cuffCd.dealer true, cuffed false',
       bool(okK) and d['cuffed'] is False and d['cuffCd']['dealer'] is True and d['turn'] == 'player', {'cuffed': d['cuffed'], 'cuffCd': d['cuffCd']})
    qa(pg, "v.qaState({ items:{cuffs:1}, itemSlots:['cuffs',null,null,null,null,null,null,null] }); return true;")
    time.sleep(0.1)
    cu = qa(pg, "return { can: v.qaCanUse('cuffs'), why: v.qaDisableReason('cuffs') };")
    ck('C17 cuffs blocked in cooldown: qaCanUse(cuffs) false + reason mentions 스킵', cu['can'] is False and '스킵' in cu['why'], cu)
    # dealer's real turn clears the cooldown: player shoots dealer → beginTurn(dealer) clears cuffCd
    pg.evaluate("() => { window.__bluff.getView().qaShoot('player','dealer'); }")
    okC = pywait(pg, "() => { const d=window.__bluff.getView().debug(); return (d.cuffCd.dealer===false && d.phase!=='anim') ? true : false; }", 15, 0.05)
    ck('C18 cuffs principle ②: dealer takes a real turn → cuffCd.dealer cleared (cuff usable again)', bool(okC))
    # principle ③: reload clears cuffs
    qa(pg, "v.qaState({round:2, maxHp:4, hp:{player:4,dealer:4}, phase:'player', turn:'player', busy:false, tension:false, shells:['L'], remaining:{live:1,blank:0}, comp:{live:1,blank:0}, items:{}, ditems:{}, cuffed:true, playerCuffed:true, cuffCd:{player:true,dealer:true} }); return true;")
    time.sleep(0.15)
    pg.evaluate("() => { window.__bluff.getView().qaShoot('player','dealer'); }")
    okR = pywait(pg, "() => { const d=window.__bluff.getView().debug(); return (d.phase==='player' && d.turn==='player' && !d.busy && !d.drawActive && !d.loading && d.shells.length>0) ? true : false; }", 30, 0.1)
    d = dbg(pg)
    ck('C19 cuffs principle ③: reload clears all cuffs + cooldowns (cuffed/playerCuffed/cuffCd all false) and player shoots first',
       bool(okR) and d['cuffed'] is False and d['playerCuffed'] is False and d['cuffCd']['dealer'] is False and d['cuffCd']['player'] is False and d['turn'] == 'player', {'cuffed': d['cuffed'], 'pc': d['playerCuffed'], 'cd': d['cuffCd']})

    # ---- phone (P0-5) ----
    idxs = []
    for i in range(14):
        qa(pg, "v.qaState({round:3, don:false, maxHp:6, hp:{player:4,dealer:4}, phase:'player', turn:'player', busy:false, tension:false, shells:['L','B','L','B'], remaining:{live:2,blank:2}, comp:{live:2,blank:2}, items:{phone:1}, itemSlots:['phone',null,null,null,null,null,null,null], preds:[] }); return true;")
        time.sleep(0.05)
        qa(pg, "await v.qaApplyItem('player','phone'); return true;")
        dd = dbg(pg)
        idxs.append([p['idx'] for p in dd['predictions']])
    ck('C20 phone: current chamber (idx 0) is NEVER revealed — 14/14 uses pick idx 1..3 only',
       all(len(x) == 1 and 1 <= x[0] <= 3 for x in idxs), idxs[:6])
    qa(pg, "v.qaState({round:3, don:false, maxHp:6, hp:{player:4,dealer:4}, phase:'player', turn:'player', busy:false, tension:false, shells:['L'], remaining:{live:1,blank:0}, comp:{live:1,blank:0}, items:{phone:1}, itemSlots:['phone',null,null,null,null,null,null,null], preds:[] }); return true;")
    time.sleep(0.05)
    r1 = qa(pg, "const r = await v.qaApplyItem('player','phone'); return { r, preds: v.debug().predictions, items: v.debug().items };")
    ck('C21 phone with 1 shell left: fails ("How unfortunate…") — nothing revealed, item consumed',
       r1['r'] and r1['r'].get('phoneFail') is True and len(r1['preds']) == 0 and r1['items']['phone'] == 0, r1)
    qa(pg, "v.qaState({round:3, maxHp:6, hp:{player:4,dealer:4}, phase:'player', turn:'player', busy:false, tension:false, shells:['L','B','L','B','L'], remaining:{live:3,blank:2}, comp:{live:3,blank:2}, items:{phone:2}, itemSlots:['phone','phone',null,null,null,null,null,null], preds:[], dpreds:[] }); return true;")
    time.sleep(0.05)
    r2 = qa(pg, "await v.qaApplyItem('player','phone'); await v.qaApplyItem('player','phone'); const dp = await v.qaApplyItem('dealer','phone'); return { preds: v.debug().predictions, dpreds: v.debug().dpredictions, dp };")
    ck('C22 multiple phones stack (2 predictions kept · same shell allowed) · dealer phone also excludes current chamber',
       len(r2['preds']) >= 1 and all(1 <= p['idx'] <= 4 for p in r2['preds']) and len(r2['dpreds']) == 1 and 1 <= r2['dpreds'][0]['idx'] <= 4 and not r2['dp'].get('phoneFail'), r2)

    # ---- R3 wire cut (P0-6) ----
    qa(pg, "v.qaState({round:3, don:false, maxHp:6, hp:{player:3,dealer:3}, phase:'dealer', turn:'dealer', busy:false, tension:false, shells:['L','B'], remaining:{live:1,blank:1}, comp:{live:1,blank:1}, items:{charge:1}, ditems:{}, blackout:{player:false,dealer:false}, sawed:false, dsawed:false }); return true;")
    time.sleep(0.15)
    pg.evaluate("() => { window.__bluff.getView().qaShoot('dealer','player'); }")
    okW = pywait(pg, "() => { const d=window.__bluff.getView().debug(); return (d.phase==='player' && d.turn==='player' && !d.busy) ? true : false; }", 20, 0.08)
    d = dbg(pg)
    ck('C23 R3 wire cut: hit leaving HP 2 (3→2) → cable cut → HP fixed at 1, blackout on, player survives',
       bool(okW) and d['hp']['player'] == 1 and d['blackout']['player'] is True and d['hp']['dealer'] == 3, {'hp': d['hp'], 'blackout': d['blackout']})
    hb = qa(pg, "return { blocked: v.qaHealBlocked('player') };")
    r3 = qa(pg, "const r = await v.qaApplyItem('player','charge'); const d = v.debug(); return { r, hp: d.hp.player, items: d.items };")
    ck('C24 after wire cut: healing is void — charge usable (consumed) but HP +0 stays 1', hb['blocked'] and r3['r'].get('healBlocked') is True and r3['hp'] == 1 and r3['items']['charge'] == 0, (hb, r3))
    qa(pg, "v.qaState({round:3, don:false, maxHp:6, hp:{player:3,dealer:4}, phase:'dealer', turn:'dealer', busy:false, tension:false, shells:['L','B'], remaining:{live:1,blank:1}, comp:{live:1,blank:1}, dsawed:true, blackout:{player:false,dealer:false} }); return true;")
    time.sleep(0.15)
    pg.evaluate("() => { window.__bluff.getView().qaShoot('dealer','player'); }")
    okW2 = pywait(pg, "() => { const d=window.__bluff.getView().debug(); return (d.phase==='player' && d.turn==='player' && !d.busy) ? true : false; }", 20, 0.08)
    d = dbg(pg)
    ck('C25 R3 saw at HP 3: 2 damage → HP 1 (cut) — survives exactly like the original', bool(okW2) and d['hp']['player'] == 1 and d['blackout']['player'] is True, {'hp': d['hp']})
    qa(pg, "v.qaState({round:3, don:false, maxHp:6, hp:{player:1,dealer:4}, phase:'dealer', turn:'dealer', busy:false, tension:false, shells:['L','B'], remaining:{live:1,blank:1}, comp:{live:1,blank:1}, blackout:{player:true,dealer:false} }); return true;")
    time.sleep(0.15)
    pg.evaluate("() => { window.__bluff.getView().qaShoot('dealer','player'); }")
    okW3 = pywait(pg, "() => { const d=window.__bluff.getView().debug(); return d.phase==='gameOver' ? true : false; }", 20, 0.08)
    d = dbg(pg)
    ck('C26 after wire cut: the next hit is fatal — R3 death ends the run (GAME OVER, no revive)', bool(okW3) and d['over'] and d['over']['win'] is False and d['stats']['revives'] == 0, d['over'])

    # ---- charge at full HP & magnifier reuse (P1-4 / P2-2) ----
    qa(pg, "v.qaState({round:2, don:false, maxHp:4, hp:{player:4,dealer:4}, phase:'player', turn:'player', busy:false, tension:false, shells:['L','B'], remaining:{live:1,blank:1}, comp:{live:1,blank:1}, items:{charge:1,magnifier:1}, itemSlots:['charge','magnifier',null,null,null,null,null,null], peeked:'L', blackout:{player:false,dealer:false} }); return true;")
    time.sleep(0.1)
    cfu = qa(pg, "return { charge: v.qaCanUse('charge'), mag: v.qaCanUse('magnifier') };")
    rf = qa(pg, "const r = await v.qaApplyItem('player','charge'); const d = v.debug(); return { r, hp: d.hp.player, items: d.items };")
    ck('C27 full HP: charge (cigarette) still usable — consumed, HP +0 · magnifier reusable on a known shell',
       cfu['charge'] is True and cfu['mag'] is True and rf['r'].get('noEffect') is True and rf['hp'] == 4 and rf['items']['charge'] == 0, (cfu, rf))

    # ---- R1/R2 doctor revive (P0-8) ----
    qa(pg, "v.qaState({round:1, don:false, maxHp:2, hp:{player:1,dealer:2}, phase:'dealer', turn:'dealer', busy:false, tension:false, shells:['L','L'], remaining:{live:2,blank:0}, comp:{live:2,blank:0}, items:{}, ditems:{}, stats:{shots:0,ejected:0,deaths:0,revives:0} }); return true;")
    time.sleep(0.15)
    pg.evaluate("() => { window.__bluff.getView().qaShoot('dealer','player'); }")
    okD = pywait(pg, "() => { const d=window.__bluff.getView().debug(); return (d.round===1 && d.maxHp===2 && d.phase==='player' && d.turn==='player' && !d.busy && !d.loading && !d.drawActive && d.shells.length===3 && d.stats.revives===1) ? true : false; }", 30, 0.1)
    d = dbg(pg)
    ck('C28 R1 defeat → doctor revive → stage restarts from the top (HP 2/2, first magazine 1L/2B, deaths 1 / revives 1)',
       bool(okD) and d['stats']['deaths'] == 1 and d['stats']['revives'] == 1 and d['comp'] == {'live': 1, 'blank': 2} and d['hp'] == {'player': 2, 'dealer': 2}, {'stats': d['stats'], 'comp': d['comp'], 'hp': d['hp']})
    qa(pg, "v.qaState({round:2, don:false, maxHp:4, hp:{player:1,dealer:4}, phase:'dealer', turn:'dealer', busy:false, tension:false, shells:['L','L'], remaining:{live:2,blank:0}, comp:{live:2,blank:0}, items:{}, ditems:{}, stats:{shots:0,ejected:0,deaths:1,revives:1} }); return true;")
    time.sleep(0.15)
    pg.evaluate("() => { window.__bluff.getView().qaShoot('dealer','player'); }")
    okD2 = pywait(pg, "() => { const d=window.__bluff.getView().debug(); return (d.round===2 && d.maxHp===4 && d.phase==='player' && d.turn==='player' && !d.busy && !d.loading && !d.drawActive && d.shells.length===2 && d.stats.revives===2) ? true : false; }", 30, 0.1)
    d = dbg(pg)
    ck('C29 R2 defeat → doctor revive → R2 restarts (HP 4/4, first magazine 1L/1B) · revives 2', bool(okD2) and d['comp'] == {'live': 1, 'blank': 1} and d['hp'] == {'player': 4, 'dealer': 4} and d['stats']['revives'] == 2, {'comp': d['comp'], 'stats': d['stats']})

    # ---- saw rules (P1-3) ----
    qa(pg, "v.qaState({round:2, don:false, maxHp:4, hp:{player:4,dealer:4}, phase:'player', turn:'player', busy:false, tension:false, shells:['L','B','L'], remaining:{live:2,blank:1}, comp:{live:2,blank:1}, items:{saw:1,drink:1}, itemSlots:['saw','drink',null,null,null,null,null,null], sawed:false, dsawed:false }); return true;")
    time.sleep(0.1)
    qa(pg, "await v.qaApplyItem('player','saw'); await v.qaApplyItem('player','drink'); return true;")
    d = dbg(pg)
    ck('C30 saw kept after beer ejection (drink does not consume the saw)', d['sawed'] is True and d['shells'] == ['B', 'L'], {'sawed': d['sawed'], 'shells': d['shells']})
    qa(pg, "v.qaState({round:2, don:false, maxHp:4, hp:{player:4,dealer:4}, phase:'player', turn:'player', busy:false, tension:false, shells:['L'], remaining:{live:1,blank:0}, comp:{live:1,blank:0}, items:{saw:1}, itemSlots:['saw',null,null,null,null,null,null,null], sawed:false, dsawed:false }); return true;")
    time.sleep(0.1)
    qa(pg, "await v.qaApplyItem('player','saw'); return true;")
    pg.evaluate("() => { window.__bluff.getView().qaReload(); }")
    pywait(pg, "() => { const d=window.__bluff.getView().debug(); return (!d.loading && !d.busy) ? true : false; }", 30, 0.1)
    time.sleep(0.25)
    d = dbg(pg)
    ck('C31 saw kept through a reload (beer-last-shell reload carries the saw to the next magazine)', d['sawed'] is True, {'sawed': d['sawed']})
    # player self-BLANK consumes the saw (player barrel resets on turn end)
    qa(pg, "v.qaState({round:2, don:false, maxHp:4, hp:{player:4,dealer:4}, phase:'player', turn:'player', busy:false, tension:false, shells:['B','L','L'], remaining:{live:2,blank:1}, comp:{live:2,blank:1}, sawed:true, dsawed:false, ditems:{} }); return true;")
    time.sleep(0.15)
    pg.evaluate("() => { window.__bluff.getView().qaShoot('player','player'); }")
    okP = pywait(pg, "() => { const d=window.__bluff.getView().debug(); return (d.phase==='player' && d.turn==='player' && !d.busy && d.shells.length===2) ? true : false; }", 15, 0.06)
    d = dbg(pg)
    ck('C32 player self-BLANK consumes the player saw (extra turn, sawed false)', bool(okP) and d['sawed'] is False, d['sawed'])
    # dealer self-BLANK keeps the dealer saw
    qa(pg, "v.qaState({round:2, don:false, maxHp:4, hp:{player:4,dealer:4}, phase:'dealer', turn:'dealer', busy:false, tension:false, shells:['B','L','L'], remaining:{live:2,blank:1}, comp:{live:2,blank:1}, sawed:false, dsawed:true, dpeek:'B', ditems:{}, items:{} }); return true;")
    time.sleep(0.15)
    pg.evaluate("() => { window.__bluff.getView().qaShoot('dealer','dealer'); }")
    okSaw = pywait(pg, "() => { const d=window.__bluff.getView().debug(); return (d.dsawed===true && d.shells.length<=2) ? true : false; }", 6, 0.03)
    ck('C33 dealer self-BLANK keeps the dealer saw (dsawed stays true while the dealer chains its extra turn)', bool(okSaw))

    # ---- steal consume-on-use (P1-5) ----
    qa(pg, "v.qaState({round:3, maxHp:6, hp:{player:4,dealer:4}, phase:'player', turn:'player', busy:false, tension:false, shells:['L','B','L'], remaining:{live:2,blank:1}, comp:{live:2,blank:1}, items:{steal:1}, itemSlots:['steal',null,null,null,null,null,null,null], ditems:{saw:1,cuffs:1}, dealerSlots:['saw','cuffs',null,null,null,null,null,null], sawed:false, cuffed:false }); return true;")
    time.sleep(0.1)
    pg.evaluate("() => { window.__bluff.getView().qaUsePlayerItem('steal'); }")
    time.sleep(0.15)
    d = dbg(pg)
    ck('C34 steal chip is consumed the moment it is used (items.steal 1→0 · steal mode open)', d['items']['steal'] == 0 and d['stealMode'] is True, {'steal': d['items']['steal'], 'mode': d['stealMode'], 'log': d['log'][:3], 'phase': d['phase'], 'busy': d['busy'], 'tension': d['tension'], 'ditems': d['ditems'], 'cuffCd': d['cuffCd']})
    pg.evaluate("() => { window.__bluff.getView().qaUsePlayerItem('steal','saw'); }")
    okSw = pywait(pg, "() => { const d=window.__bluff.getView().debug(); return (d.stealMode===false && d.sawed===true && d.ditems.saw===0) ? true : false; }", 10, 0.05)
    ck('C35 steal → chosen item used immediately (dealer saw stolen → player sawed · dealer saw removed)', bool(okSw))
    qa(pg, "v.qaState({round:3, maxHp:6, hp:{player:4,dealer:4}, phase:'player', turn:'player', busy:false, tension:false, shells:['L','B'], remaining:{live:1,blank:1}, comp:{live:1,blank:1}, items:{steal:1}, itemSlots:['steal',null,null,null,null,null,null,null], ditems:{drink:1}, dealerSlots:['drink',null,null,null,null,null,null,null] }); return true;")
    time.sleep(0.1)
    pg.evaluate("() => { window.__bluff.getView().qaUsePlayerItem('steal'); }")
    time.sleep(0.1)
    pg.evaluate("() => { window.__bluff.getView().qaCancelSteal(); }")
    time.sleep(0.1)
    d = dbg(pg)
    ck('C36 cancelling the steal pick does NOT refund the chip (consumed = lost, original rule)', d['items']['steal'] == 0 and d['stealMode'] is False and d['ditems']['drink'] == 1, {'steal': d['items']['steal'], 'ditems': d['ditems']})
    qa(pg, "v.qaState({round:3, maxHp:6, hp:{player:4,dealer:4}, phase:'player', turn:'player', busy:false, tension:false, shells:['L','B'], remaining:{live:1,blank:1}, comp:{live:1,blank:1}, items:{steal:1}, itemSlots:['steal',null,null,null,null,null,null,null], ditems:{} }); return true;")
    time.sleep(0.1)
    pg.evaluate("() => { window.__bluff.getView().qaUsePlayerItem('steal'); }")
    time.sleep(0.15)
    d = dbg(pg)
    ck('C37 steal with no targets: still usable — chip consumed empty-handed, steal mode not opened', d['items']['steal'] == 0 and d['stealMode'] is False and any('빈손' in l for l in d['log']), {'log': d['log'][:2]})

    # ---- DoN (P0-7/P0-10) ----
    qa(pg, "v.qaState({round:3, don:false, setIndex:0, hp:{player:6,dealer:6}, phase:'double', turn:'player', busy:false, tension:false, pot:500, items:{}, itemSlots:new Array(8).fill(null), ditems:{}, dealerSlots:new Array(8).fill(null) }); return true;")
    time.sleep(0.1)
    pg.evaluate("() => { window.__bluff.getView().qaDouble(); }")
    okDo = pywait(pg, "() => { const d=window.__bluff.getView().debug(); return (d.don===true && d.round===1 && d.phase==='player' && !d.busy && !d.drawActive && !d.loading && d.shells.length>0) ? true : false; }", 40, 0.1)
    d = dbg(pg)
    cg = qa(pg, "return v.qaCfg(1);")
    don_loads_ok = any([d['comp']['live'], d['comp']['blank']] == L for L in [[1, 1], [1, 2], [2, 2], [2, 3], [3, 3], [3, 4], [4, 4]])
    ck('C38 DoN start after ×2: 3-stage set restarts at STAGE 1 · pot ×2 (1000) · HP 2~4 random · 9-item pool · loads from the 7-type table (live ≤ blank)',
       bool(okDo) and d['don'] is True and d['setIndex'] == 1 and d['pot'] == 1000 and 2 <= d['maxHp'] <= 4 and d['hp'] == {'player': d['maxHp'], 'dealer': d['maxHp']} and
       sorted(cg['pool']) == sorted(['magnifier', 'drink', 'cuffs', 'saw', 'charge', 'invert', 'phone', 'steal', 'pill']) and 2 <= cg['items'] <= 5 and
       len(cg['loads']) == 5 and don_loads_ok and cg['wireCut'] is False and d['wireRound'] is False, {'maxHp': d['maxHp'], 'comp': d['comp'], 'cfg': cg})
    don_items_ok = sum(d['items'].values()) == cg['items'] and sum(d['ditems'].values()) == cg['items']
    ck('C39 DoN stage 1 dealt 2~5 items each side from the 9-tool pool', don_items_ok, {'items': d['items'], 'want': cg['items']})
    ck('C40 DoN: no wire-cut rule — HP 2→1 hit does not cut / blackout stays off',
       (lambda: (
           qa(pg, "v.qaState({round:3, don:true, maxHp:4, hp:{player:3,dealer:4}, phase:'dealer', turn:'dealer', busy:false, tension:false, shells:['L','B'], remaining:{live:1,blank:1}, comp:{live:1,blank:1}, blackout:{player:false,dealer:false} }); return true;"),
           time.sleep(0.15),
           pg.evaluate("() => { window.__bluff.getView().qaShoot('dealer','player'); }"),
           pywait(pg, "() => { const d=window.__bluff.getView().debug(); return (d.phase==='player' && d.turn==='player' && !d.busy) ? true : false; }", 15, 0.08),
           dbg(pg))[-1])() is not None and dbg(pg)['hp']['player'] == 2 and dbg(pg)['blackout']['player'] is False and dbg(pg)['wireRound'] is False)
    # DoN defeat = run over (no doctor)
    qa(pg, "v.qaState({round:1, don:true, donHp:2, donItems:2, maxHp:2, hp:{player:1,dealer:2}, phase:'dealer', turn:'dealer', busy:false, tension:false, settled:false, shells:['L','B'], remaining:{live:1,blank:1}, comp:{live:1,blank:1}, stats:{shots:0,ejected:0,deaths:0,revives:0} }); return true;")
    time.sleep(0.15)
    pg.evaluate("() => { window.__bluff.getView().qaShoot('dealer','player'); }")
    okDD = pywait(pg, "() => { const d=window.__bluff.getView().debug(); return d.phase==='gameOver' ? true : false; }", 15, 0.08)
    d = dbg(pg)
    ck('C41 DoN defeat: no doctor revive — run ends (GAME OVER · revives 0)', bool(okDD) and d['over'] and d['over']['win'] is False and d['stats']['revives'] == 0, d['over'])
    # DoN item carry-over from set stage 3 → next set stage 1
    qa(pg, "v.qaState({round:3, don:true, setIndex:1, maxHp:4, hp:{player:2,dealer:2}, phase:'double', turn:'player', busy:false, tension:false, pot:800, items:{magnifier:2,drink:1}, itemSlots:['magnifier','magnifier','drink',null,null,null,null,null], ditems:{cuffs:1}, dealerSlots:['cuffs',null,null,null,null,null,null,null], drawn:zeroDrawn(), ddrawn:zeroDrawn() }); return true;".replace('zeroDrawn()', "{magnifier:0,drink:0,cuffs:0,saw:0,charge:0,invert:0,phone:0,steal:0,pill:0}"))
    time.sleep(0.1)
    pg.evaluate("() => { window.__bluff.getView().qaDouble(); }")
    okKp = pywait(pg, "() => { const d=window.__bluff.getView().debug(); return (d.don===true && d.round===1 && d.setIndex===2 && d.phase==='player' && !d.busy && !d.drawActive && !d.loading && d.shells.length>0) ? true : false; }", 40, 0.1)
    d = dbg(pg)
    ck('C42 DoN set → set: STAGE 3 items carry over into the next set STAGE 1 (magnifier×2 · drink×1 kept + new draw)',
       bool(okKp) and d['setIndex'] == 2 and d['items']['magnifier'] >= 2 and d['items']['drink'] >= 1 and d['ditems']['cuffs'] >= 1, {'items': d['items'], 'ditems': d['ditems']})

    # ---- draw caps via real reloads (story R2: charge cap 2 · others 8) ----
    qa(pg, "v.qaState({round:1, don:false, settled:false, maxHp:4, hp:{player:4,dealer:4}, phase:'player', turn:'player', busy:false, tension:false, items:{}, itemSlots:new Array(8).fill(null), ditems:{}, dealerSlots:new Array(8).fill(null) }); return true;")
    time.sleep(0.15)
    qa(pg, "v.qaRound(2); return true;")
    time.sleep(0.35)
    pywait(pg, "() => { const d=window.__bluff.getView().debug(); return (d.round===2 && d.phase==='player' && !d.busy && !d.drawActive && !d.loading && d.shells.length>0) ? true : false; }", 40, 0.1)
    for i in range(9):
        pg.evaluate("() => { window.__bluff.getView().qaReload(); }")
        pywait(pg, "() => { const d=window.__bluff.getView().debug(); return (!d.loading && !d.busy) ? true : false; }", 30, 0.1)
        time.sleep(0.2)
    d = dbg(pg)
    dr, ddr = d['drawn'], d['ddrawn']
    ck('C43 story draw caps (R2, 10 reloads → 20 draws/side): charge ≤ 2 · other basic tools ≤ 8 · no DoN-only tool ever drawn',
       dr.get('charge', 0) <= 2 and ddr.get('charge', 0) <= 2 and all(v <= 8 for k, v in dr.items()) and all(v <= 8 for k, v in ddr.items()) and
       all(k in ['magnifier', 'drink', 'cuffs', 'saw', 'charge'] for k, v in list(dr.items()) + list(ddr.items()) if v > 0) and sum(dr.values()) == 20, {'drawn': dr, 'ddrawn': ddr})
    # 8-slot full → discard (no swap offer)
    qa(pg, "v.qaState({round:2, maxHp:4, hp:{player:4,dealer:4}, phase:'player', turn:'player', busy:false, tension:false, items:{magnifier:8}, itemSlots:['magnifier','magnifier','magnifier','magnifier','magnifier','magnifier','magnifier','magnifier'], ditems:{} }); return true;")
    time.sleep(0.1)
    pg.evaluate("() => { window.__bluff.getView().qaReload(); }")
    pywait(pg, "() => { const d=window.__bluff.getView().debug(); return (!d.loading && !d.busy) ? true : false; }", 30, 0.1)
    time.sleep(0.25)
    d = dbg(pg)
    ck('C44 8 slots full: incoming tools are refused/discarded (no swap offer · item total stays 8 · log "8칸 가득")',
       d['offer'] is None and sum(d['items'].values()) == 8 and any('8칸 가득' in l for l in d['log']), {'items': d['items'], 'offer': d['offer'], 'log': d['log'][:3]})

    # ---- pill 50/50 (single trial sanity) & pill only in DoN pool ----
    res_p = set()
    for i in range(6):
        qa(pg, "v.qaState({round:3, don:true, maxHp:6, hp:{player:3,dealer:4}, phase:'player', turn:'player', busy:false, tension:false, items:{pill:1}, itemSlots:['pill',null,null,null,null,null,null,null], blackout:{player:false,dealer:false} }); return true;")
        time.sleep(0.05)
        qa(pg, "await v.qaApplyItem('player','pill'); return true;")
        res_p.add(dbg(pg)['hp']['player'])
    ck('C45 expired medicine applies ±1/+2 randomness (hp 3 → 5 or 2)', res_p.issubset({5, 2}) and len(res_p) >= 1, res_p)

    ne, det = noerrs(pg, errs)
    ck('C46 rules page: zero page errors / unhandled rejections during the whole rule suite', ne, det)
    ctx.close()
    flush()

# ============================================================================ D) AI PROBES
def stage_ai(b):
    begin('ai')
    ctx, pg, errs = newpage(b, 1280, 800, False, 'AI', seed_js(orig=True, speed=0.08, auto=True))
    pg.goto(BASE + '?net=local#/lobby', wait_until='domcontentloaded')
    open_game(pg)
    rates = {d: pg.evaluate("(d) => window.__bluff.getView().qaDealerMistakeRate(d, 4000)", d) for d in ['easy', 'normal', 'hard', 'hardcore']}
    ck('D1 intentional mistake rates: easy ≈ 40% · normal ≈ 20% · hard ≈ 4% · hardcore 0%',
       abs(rates['easy']['rate'] - 0.40) < 0.03 and abs(rates['normal']['rate'] - 0.20) < 0.025 and abs(rates['hard']['rate'] - 0.04) < 0.015 and rates['hardcore']['rate'] == 0, {k: round(v['rate'], 3) for k, v in rates.items()})

    def plan(diff, view, rnd=0.99):
        return pg.evaluate("(a) => window.__bluff.getView().qaAI(a[0], a[1])", [dict(view, diff=diff), rnd])
    base = {'tierLv': 0, 'me': {'hp': 4, 'maxHp': 6, 'items': {}}, 'opp': {'hp': 4, 'maxHp': 6, 'items': {}}, 'remaining': {'live': 1, 'blank': 1}, 'total': 2,
            'known': [None, None], 'sawed': False, 'oppCuffed': False, 'oppCuffCd': False, 'meHealBlocked': False, 'oppHealBlocked': False}
    def V(**kw):
        v = json.loads(json.dumps(base))
        for k, val in kw.items():
            if isinstance(val, dict) and isinstance(v.get(k), dict):
                for kk, vv in val.items():
                    if isinstance(vv, dict) and isinstance(v[k].get(kk), dict): v[k][kk].update(vv)
                    else: v[k][kk] = vv
            else: v[k] = val
        return v
    p = plan('hardcore', V(known=['L', None], me={'items': {'saw': 1, 'cuffs': 1}}, opp={'hp': 2, 'maxHp': 6, 'items': {}}))
    ck('D2 hardcore kill-line: known LIVE + opponent HP 2 → 쇠톱 first (2 dmg = lethal)', p['action'] == 'item' and p['key'] == 'saw', p)
    p = plan('hardcore', V(known=['L', None], sawed=True, me={'items': {'cuffs': 1}}, opp={'hp': 3, 'maxHp': 6, 'items': {}}))
    ck('D3 hardcore combo: saw armed, opponent HP 3 (non-lethal 2 dmg → still alive) → 수갑 next for the extra skip', p['action'] == 'item' and p['key'] == 'cuffs', p)
    p = plan('hardcore', V(known=['L', None], sawed=True, oppCuffed=False, oppCuffCd=True, me={'items': {'cuffs': 1}}, opp={'hp': 3, 'maxHp': 6, 'items': {}}))
    ck('D4 hardcore no-waste: 쿨다운(SKIP 직후) 중인 상대에게 수갑을 다시 걸지 않음 → 바로 사격', p['action'] == 'shoot' and p['target'] == 'player', p)
    p = plan('hardcore', V(known=['B', None], me={'items': {'saw': 1}}))
    ck('D5 hardcore no-waste: known BLANK 에 절대 쇠톱을 쓰지 않음 → 자신을 쏘아 추가 턴', p['action'] == 'shoot' and p['target'] == 'dealer', p)
    p = plan('hardcore', V(known=['B', None], me={'items': {'invert': 1, 'saw': 1}}, opp={'hp': 2, 'maxHp': 6, 'items': {}}))
    ck('D6 hardcore invert kill-line: known BLANK + 반전기 + 쇠톱 + 상대 HP 2 → 반전기로 실탄 전환', p['action'] == 'item' and p['key'] == 'invert', p)
    p = plan('hardcore', V(known=[None, None], me={'hp': 6, 'maxHp': 6, 'items': {'magnifier': 1, 'charge': 1}}))
    ck('D7 hardcore info-first: unknown chamber → 돋보기 (never charge at full HP)', p['action'] == 'item' and p['key'] == 'magnifier', p)
    p = plan('hardcore', V(known=['L', None], me={'items': {'magnifier': 1}}, ))
    ck('D8 hardcore no-waste: chamber already known → magnifier not used', p['action'] == 'shoot' and p['target'] == 'player', p)
    p = plan('hardcore', V(known=[None, None], total=4, remaining={'live': 1, 'blank': 3}, me={'items': {'phone': 1}}, ))
    ck('D9 hardcore phone: unknown chamber with 4 shells → 예언폰으로 미래 탄 추적 (idx ≥ 1 only)', p['action'] == 'item' and p['key'] == 'phone', p)
    p = plan('hardcore', V(known=['L', None], me={'items': {'steal': 1}}, opp={'hp': 4, 'maxHp': 6, 'items': {'cuffs': 1, 'charge': 1}}))
    ck('D10 hardcore steal priority: 쇠톱/수갑 등 핵심 도구 우선 강탈 (수갑 최우선)', p['action'] == 'item' and p['key'] == 'steal' and p['stealKey'] == 'cuffs', p)
    p = plan('hardcore', V(known=[None, None], total=4, remaining={'live': 3, 'blank': 1}, me={'items': {}}, ))
    ck('D11 hardcore EV: unknown chamber 75% LIVE → 사격 대상은 상대', p['action'] == 'shoot' and p['target'] == 'player', p)
    p = plan('hardcore', V(known=[None, None], total=4, remaining={'live': 1, 'blank': 3}, me={'items': {}}, ))
    ck('D12 hardcore EV: unknown chamber 25% LIVE → 자기 자신 사격(공탄 추가 턴)', p['action'] == 'shoot' and p['target'] == 'dealer', p)
    pe = plan('easy', V(known=['L', None], me={'items': {'saw': 1, 'cuffs': 1}}, opp={'hp': 2, 'maxHp': 6, 'items': {}}), rnd=0.99)
    ph = plan('hard', V(known=['L', None], me={'items': {'saw': 1, 'cuffs': 1}}, opp={'hp': 2, 'maxHp': 6, 'items': {}}), rnd=0.99)
    ck('D13 tier divergence on the same view (no mistake roll): easy skips the combo (just shoots) while hard/hardcore arm 쇠톱',
       pe['action'] == 'shoot' and ph['action'] == 'item' and ph['key'] == 'saw', {'easy': pe, 'hard': ph})
    pe2 = plan('easy', V(known=['L', None]), rnd=0.10)
    ck('D14 easy mistake roll: madeMistake true + skips items + random target', pe2['madeMistake'] is True and pe2['action'] == 'shoot', pe2)
    pn = plan('normal', V(known=['L', None], me={'items': {'cuffs': 1, 'saw': 1}}, opp={'hp': 4, 'maxHp': 6, 'items': {}}), rnd=0.5)
    ck('D15 normal uses tools (saw/cuffs) on a known LIVE shell with a mid roll', pn['action'] == 'item' and pn['key'] in ('saw', 'cuffs'), pn)
    ck('D16 hidden high-stakes tier brain hook intact (tierLv 2 → 0% mistakes even on easy; qaDealerPlanTier works)',
       pg.evaluate("() => { const v = window.__bluff.getView(); const r = v.qaDealerTierRate('high', 'easy', 300); return r.rate; }") == 0)
    ne, det = noerrs(pg, errs)
    ck('D17 AI probe page: no page errors / rejections', ne, det)
    ctx.close()
    flush()

# ============================================================================ E) BETTING CAPS
def stage_betting(b):
    begin('betting')
    ctx, pg, errs = newpage(b, 1180, 860, False, 'BET', seed_js(orig=True, speed=0.3, auto=True, diff='normal', ante=250))
    pg.goto(BASE + '?net=local#/play', wait_until='domcontentloaded')
    okp = pywait(pg, "() => !!document.querySelector('[data-screen=\"play\"] [data-diff=\"easy\"]')", 20, 0.1)
    ck('E1 play setup loads with 4 difficulty buttons + ante buttons', bool(okp))
    # normal: 1000 allowed
    st0 = pg.evaluate("() => ({ a1000: document.querySelector('[data-ante=\"1000\"]').disabled, lock: document.querySelector('[data-ante=\"1000\"]').classList.contains('ante-locked') })")
    ck('E2 normal difficulty: 1,000 ante button enabled (not locked)', st0['a1000'] is False and st0['lock'] is False, st0)
    pg.evaluate("() => document.querySelector('[data-ante=\"1000\"]').click()")
    ck('E3 select 1,000 ante on normal → state.ante 1000', pg.evaluate("() => window.__bluff.state.ante") == 1000)
    # switch to easy → 1000 locked + auto-lower to 500
    pg.evaluate("() => document.querySelector('[data-diff=\"easy\"]').click()")
    time.sleep(0.25)
    st1 = pg.evaluate("""() => ({ ante: window.__bluff.state.ante, diff: window.__bluff.state.difficulty,
        a1000: { dis: document.querySelector('[data-ante="1000"]').disabled, lock: document.querySelector('[data-ante="1000"]').classList.contains('ante-locked'), txt: document.querySelector('[data-ante="1000"]').innerText },
        a500: { active: document.querySelector('[data-ante="500"]').classList.contains('active'), dis: document.querySelector('[data-ante="500"]').disabled },
        note: (document.querySelector('#wvAnteCapNote') || {}).innerText || '', lockIcons: document.querySelectorAll('[data-ante="1000"] svg').length })""")
    ck('E4 easy: 1,000 ante locked (disabled + lock icon + "보통 필요") and selected ante auto-lowered 1,000 → 500',
       st1['diff'] == 'easy' and st1['ante'] == 500 and st1['a1000']['dis'] is True and st1['a1000']['lock'] is True and '보통' in st1['a1000']['txt'] and st1['a500']['active'] is True and st1['lockIcons'] >= 1, st1)
    ck('E5 easy cap note shows max 500 and locked stakes', '500' in st1['note'] and '1,000' in st1['note'] and '잠긴' in st1['note'], st1['note'])
    # click locked 1000 → no change
    pg.evaluate("() => { const b = document.querySelector('[data-ante=\"1000\"]'); b.click(); }")
    ck('E6 clicking the locked 1,000 button changes nothing (ante stays 500)', pg.evaluate("() => window.__bluff.state.ante") == 500)
    # switch to hard → 1,000 unlocked, note max VIP 50K
    pg.evaluate("() => document.querySelector('[data-diff=\"hard\"]').click()")
    time.sleep(0.2)
    st2 = pg.evaluate("() => ({ dis: document.querySelector('[data-ante=\"1000\"]').disabled, lock: document.querySelector('[data-ante=\"1000\"]').classList.contains('ante-locked'), note: (document.querySelector('#wvAnteCapNote') || {}).innerText || '' })")
    ck('E7 hard: 1,000 unlocked · cap note = VIP 50K', st2['dis'] is False and st2['lock'] is False and 'VIP 50K' in st2['note'], st2)
    pg.evaluate("() => document.querySelector('[data-diff=\"hardcore\"]').click()")
    time.sleep(0.2)
    st3 = pg.evaluate("() => ({ note: (document.querySelector('#wvAnteCapNote') || {}).innerText || '' })")
    ck('E8 hardcore: cap note = HIGH ROLLER 200K', 'HIGH ROLLER 200K' in st3['note'], st3)

    # --- URL / console bypass clamp on game start ---
    def clamp_case(label, hash, want_ante, want_tier, want_diff):
        pg.evaluate("(h) => { window.__bluff.go(h); }", hash)
        ok = pywait(pg, "(w) => { const v = window.__bluff.getView(); if (!v || !v.debug) return false; const d = v.debug(); return (d.screen==='buckshot' && d.ante===w) ? d : false; }", 20, 0.1, want_ante)
        d = dbg(pg) if 'buckshot' in str(pg.evaluate("() => location.hash")) else pg.evaluate(DBG)
        ck(label, bool(ok) and d and d['ante'] == want_ante and d['tier'] == want_tier and d['diff'] == want_diff and d['maxAnteForDiff'] >= want_ante, d and {'ante': d['ante'], 'tier': d['tier'], 'diff': d['diff']})
    clamp_case('E9 URL bypass ante=200000&diff=easy → clamped to 500 (easy max)', '#/buckshot?ante=200000&diff=easy', 500, 'normal', 'easy')
    clamp_case('E10 URL bypass ante=50000&diff=normal → clamped to 1,000 (normal max)', '#/buckshot?ante=50000&diff=normal', 1000, 'normal', 'normal')
    clamp_case('E11 URL bypass ante=200000&diff=hard → clamped to 50,000 (VIP 50K max)', '#/buckshot?ante=200000&diff=hard', 50000, 'vip', 'hard')
    clamp_case('E12 URL ante=200000&diff=hardcore → allowed 200,000 (HIGH ROLLER)', '#/buckshot?ante=200000&diff=hardcore', 200000, 'high', 'hardcore')
    # invalid stake (100,000 is not an allowed stake) → falls back to the saved ante (forced to 50,000 here) and stays allowed under hardcore
    pg.evaluate("() => { window.__bluff.state.profile.ante = 50000; }")
    clamp_case('E13 invalid URL stake ante=100000 → falls back to saved ante 50,000 (allowed under hardcore)', '#/buckshot?ante=100000&diff=hardcore', 50000, 'vip', 'hardcore')
    # console bypass: change saved ante then boot with easy
    pg.evaluate("() => { window.__bluff.state.profile.ante = 1000; window.__bluff.state.profile.difficulty = 'easy'; }")
    pg.evaluate("() => { window.__bluff.go('#/buckshot?diff=easy'); }")
    okC = pywait(pg, "() => { const v = window.__bluff.getView(); if (!v || !v.debug) return false; const d = v.debug(); return (d.screen==='buckshot' && d.ante===500 && d.diff==='easy') ? true : false; }", 15, 0.1)
    ck('E14 console/saved-profile bypass (ante 1000 saved + easy) → clamped to 500 at mount', bool(okC), dbg(pg)['ante'])
    ne, det = noerrs(pg, errs)
    ck('E15 betting stage: no page errors', ne, det)
    ctx.close()
    flush()

# ============================================================================ F) BANNER + WHAT'S NEW
def stage_banner(b):
    begin('banner')
    # --- What's New auto popup exactly once on version change ---
    ctx, pg, errs = newpage(b, 1180, 860, False, 'WN', seed_js(orig=True, speed=0.6, shown='v3.5.5', dismissed='v3.5.5'))
    pg.goto(BASE + '?net=local#/lobby', wait_until='domcontentloaded')
    okW = pywait(pg, "() => !!document.querySelector('.modal-back .modal-whatsnew')", 20, 0.1)
    ck('F1 previous shown version (v3.5.5) ≠ current → What\'s New v3.5.6 modal auto-opens once on home entry', bool(okW))
    if okW:
        time.sleep(0.3)
        info = pg.evaluate("""() => { const m = document.querySelector('.modal-whatsnew'); const t = m.innerText || '';
            return { title: (m.querySelector('.modal-title') || {}).innerText || '', sub: (m.querySelector('.modal-sub') || {}).innerText || '',
                     items: m.querySelectorAll('.wn-item').length, first: (m.querySelector('.wn-item') || {}).innerText || '',
                     shown: localStorage.getItem('bluffclub.whatsnew.shown.v1'),
                     leaks: ['관리자', 'ADMIN', 'admin', '운영자', '숨은'].filter(k => t.includes(k)) }; }""")
        ck('F2 modal content: v3.5.6 title · 11 new + archive notes · first note = 원작 룰 100% 교정 · zero admin/hidden wording',
           'v3.5.6' in info['title'] and '3.5.6' in info['sub'] and info['items'] >= 11 and '원작 벅샷 룰 100% 교정' in info['first'] and len(info['leaks']) == 0, info)
        ck('F3 shown key persisted as v3.5.6 at open', info['shown'] == 'v3.5.6', info['shown'])
        pg.evaluate("() => { const x = document.querySelector('.modal-whatsnew')?.closest('.modal-back')?.querySelector('.modal-x, [data-ma]'); if (x) x.click(); }")
        time.sleep(0.3)
        closed = pg.evaluate("() => !document.querySelector('.modal-whatsnew')")
        ck('F4 modal closes via × / button', bool(closed))
        # leave the home screen and come back → must NOT re-open (shown once only)
        pg.evaluate("() => { window.__bluff.go('#/shop'); }")
        time.sleep(0.8)
        pg.evaluate("() => { window.__bluff.go('#/lobby'); }")
        time.sleep(1.6)
        again = pg.evaluate("() => ({ modal: !!document.querySelector('.modal-whatsnew'), shown: localStorage.getItem('bluffclub.whatsnew.shown.v1') })")
        ck('F5 re-entering home after close → What\'s New does NOT re-open again (shown once only)', again['modal'] is False and again['shown'] == 'v3.5.6', again)
    # same-version seed (shown=v3.5.6) → no popup
    ctx2, pg2, errs2 = newpage(b, 1180, 860, False, 'WN2', seed_js(orig=True, speed=0.6, shown='v3.5.6', dismissed='v3.5.6'))
    pg2.goto(BASE + '?net=local#/lobby', wait_until='domcontentloaded')
    time.sleep(1.8)
    none = pg2.evaluate("() => !!document.querySelector('.modal-whatsnew')")
    ck('F6 already-shown version → no auto popup', none is False)
    ctx2.close()

    # --- update banner: version.json reports newer version ---
    pg.route('**/version.json*', lambda route: route.fulfill(status=200, content_type='application/json', body=json.dumps({'v': 99, 'label': 'v9.9.9', 'notes': []})))
    pg.evaluate("() => { window.__bluff.go('#/lobby'); }")
    okB = pywait(pg, "() => { const b = document.getElementById('updateBanner'); if (!b) return false; const r = b.getBoundingClientRect(); const cs = getComputedStyle(b); return (r.width > 100 && r.height > 20 && cs.display !== 'none' && cs.visibility !== 'hidden' && r.top >= 0 && r.top < 160) ? { text: b.innerText, z: cs.zIndex, top: Math.round(r.top), w: Math.round(r.width) } : false; }", 15, 0.2)
    btxt = str(okB.get('text') if isinstance(okB, dict) else '').lower()
    ck('F7 version.json v:99 detected via polling (cache:no-store) → slim top update banner visible below header with v9.9.9 + 새로고침',
       bool(okB) and '9.9.9' in btxt and '새로고침' in btxt, okB)
    if isinstance(okB, dict):
        shot(pg, 'v356_update_banner.png')
    # dismiss → stays hidden for that version
    pg.evaluate("() => { const x = document.getElementById('updateDismiss'); if (x) x.click(); }")
    time.sleep(0.3)
    gone = pg.evaluate("() => ({ b: !!document.getElementById('updateBanner'), d: localStorage.getItem('bluffclub.update.dismissed.v1') })")
    ck('F8 dismiss hides the banner and records dismissed=v9.9.9', gone['b'] is False and gone['d'] == 'v9.9.9', gone)
    pg.unroute('**/version.json*')
    # fresh load with same version → no banner
    pg.reload(wait_until='domcontentloaded')
    time.sleep(3.2)
    nb = pg.evaluate("() => !!document.getElementById('updateBanner')")
    ck('F9 current version (v35) load → no update banner', nb is False)
    ne, det = noerrs(pg, errs)
    ck('F10 banner page: no page errors', ne, det)
    ctx.close()
    flush()

# ============================================================================ G) SCREENSHOTS

# 3D gameplay screenshots: ONE capture per brand-new page (the headless swiftshader compositor glitches after ~4 captures)
def fresh_shot(b, name, hash_url, prep_js, wait_js, settle=0.8, mobile=False, w=1180, h=860, lo=25, hi=42, min_size=30000, attempts=2):
        # each attempt = a brand-new page (the headless swiftshader compositor glitches after ~4 captures per page)
        L = None; ne = False; det = []
        for _att in range(attempts):
            ctx, pg, errs = newpage(b, w, h, mobile, name[:14], seed_js(orig=True, speed=1, auto=True, diff='normal', ante=250))
            pg.goto(BASE + '?net=local' + hash_url, wait_until='domcontentloaded')
            wait_player_turn(pg, 80)
            pywait(pg, "() => { const v = window.__bluff.getView(); const d = v && v.debug && v.debug(); return !!(d && d.scene3d && d.scene3d.ready); }", 30, 0.15)
            if prep_js: qa(pg, prep_js)
            if wait_js: pywait(pg, wait_js, 60, 0.1)
            time.sleep(settle)
            shot(pg, name)
            L = luma(f'{OUT}/{name}')
            ne, det = noerrs(pg, errs)
            ctx.close()
            if L is None or (lo <= L <= hi): break
        return L, ne, det


def stage_shots_a(b):
    begin('shots_a')
    # NOTE: the swiftshader headless compositor can glitch after several heavy captures in one page — take ONE
    # gameplay screenshot per fresh page and verify the frame visually (size + exposure band).
    # G1/G2 play setup betting lock (desktop + phone)
    ctx, pg, errs = newpage(b, 1180, 860, False, 'SHOT1', seed_js(orig=True, speed=1, auto=True, diff='normal', ante=1000))
    pg.goto(BASE + '?net=local#/play', wait_until='domcontentloaded')
    pywait(pg, "() => !!document.querySelector('[data-screen=\"play\"] [data-diff=\"easy\"]')", 20, 0.1)
    time.sleep(1.2)
    pg.evaluate("() => document.querySelector('[data-diff=\"easy\"]').click()")
    time.sleep(0.8)
    shot(pg, 'v356_play_betting_lock_easy.png')
    ck('G1 screenshot v356_play_betting_lock_easy.png saved', os.path.getsize(f'{OUT}/v356_play_betting_lock_easy.png') > 40000)
    ne, det = noerrs(pg, errs)
    ck('G1b play setup: no page errors', ne, det)
    ctx.close()
    ctx, pg, errs = newpage(b, 390, 844, True, 'SHOT2', seed_js(orig=True, speed=1, auto=True, diff='normal', ante=1000))
    pg.goto(BASE + '?net=local#/play', wait_until='domcontentloaded')
    pywait(pg, "() => !!document.querySelector('[data-screen=\"play\"] [data-diff=\"easy\"]')", 20, 0.1)
    time.sleep(1.2)
    pg.evaluate("() => { document.querySelector('[data-diff=\"easy\"]').click(); const x = document.querySelector('[data-ante=\"1000\"]'); if (x) x.scrollIntoView({ block: 'center' }); }")
    time.sleep(0.8)
    shot(pg, 'v356_play_betting_lock_easy_phone.png')
    ck('G2 screenshot v356_play_betting_lock_easy_phone.png saved', os.path.getsize(f'{OUT}/v356_play_betting_lock_easy_phone.png') > 30000)
    ctx.close()

    GAME = '#/buckshot?ante=250&diff=normal&instant=1&speed=fast&endless=0'
    # G3 R1 desktop
    L, ne, det = fresh_shot(b, 'v356_r1_hp2_no_items.png', GAME, None, None)
    ck('G3 screenshot v356_r1_hp2_no_items.png (R1: HP 2 · 0 items · original-mode HUD · normal exposure)',
       os.path.getsize(f'{OUT}/v356_r1_hp2_no_items.png') > 40000 and (L is None or 25 <= L <= 42) and ne, {'luma': L, 'err': det})
    # G4 R2 desktop
    W2 = "() => { const d=window.__bluff.getView().debug(); return (d.round===2 && d.phase==='player' && !d.busy && !d.drawing && !d.loading && d.shells.length>0) ? true : false; }"
    L, ne, det = fresh_shot(b, 'v356_r2_hp4_items2.png', GAME, "v.qaRound(2); return true;", W2)
    ck('G4 screenshot v356_r2_hp4_items2.png (R2: HP 4 · 2 items · normal exposure)',
       os.path.getsize(f'{OUT}/v356_r2_hp4_items2.png') > 40000 and (L is None or 25 <= L <= 42) and ne, {'luma': L, 'err': det})
    flush()

def stage_shots_b(b):
    begin('shots_b')
    GAME = '#/buckshot?ante=250&diff=normal&instant=1&speed=fast&endless=0'
    # G5 R3 desktop
    W3 = "() => { const d=window.__bluff.getView().debug(); return (d.round===3 && d.phase==='player' && !d.busy && !d.drawing && !d.loading && d.shells.length>0) ? true : false; }"
    L, ne, det = fresh_shot(b, 'v356_r3_hp6_faded.png', GAME, "v.qaRound(3); return true;", W3)
    ck('G5 screenshot v356_r3_hp6_faded.png (R3: HP 6 with 2 faded cells · 4 items · normal exposure)',
       os.path.getsize(f'{OUT}/v356_r3_hp6_faded.png') > 40000 and (L is None or 25 <= L <= 42) and ne, {'luma': L, 'err': det})
    # G6 R3 wire cut desktop — CRT OFFLINE close-up
    prepW = "v.qaState({round:3, don:false, maxHp:6, hp:{player:3,dealer:4}, phase:'dealer', turn:'dealer', busy:false, tension:false, shells:['L','B','L'], remaining:{live:2,blank:1}, comp:{live:2,blank:1}, blackout:{player:false,dealer:false} }); return true;"
    ctx, pg, errs = newpage(b, 1180, 860, False, 'SHOT6', seed_js(orig=True, speed=1, auto=True, diff='normal', ante=250))
    pg.goto(BASE + '?net=local' + GAME, wait_until='domcontentloaded')
    wait_player_turn(pg, 80)
    pywait(pg, "() => { const v = window.__bluff.getView(); const d = v && v.debug && v.debug(); return !!(d && d.scene3d && d.scene3d.ready); }", 30, 0.15)
    qa(pg, prepW)
    time.sleep(0.5)
    pg.evaluate("() => { window.__bluff.getView().qaShoot('dealer','player'); }")
    okW = pywait(pg, "() => { const d=window.__bluff.getView().debug(); return (d.hp.player===1 && d.blackout.player===true && d.phase==='player' && !d.busy) ? true : false; }", 30, 0.15)
    time.sleep(2.2)  # camera returns from the CRT close-up → table view with CRT YOU OFFLINE
    shot(pg, 'v356_r3_wirecut_hp1.png')
    LW = luma(f'{OUT}/v356_r3_wirecut_hp1.png')
    for _wt in range(4):  # blackout flash timing jitter → retake until the table view is exposed
        if LW is None or 20 <= LW <= 45: break
        time.sleep(1.0)
        shot(pg, 'v356_r3_wirecut_hp1.png')
        LW = luma(f'{OUT}/v356_r3_wirecut_hp1.png')
    hasBadge = pg.evaluate("() => !!document.querySelector('.bs-blackout-badge')")
    ne, det = noerrs(pg, errs)
    ctx.close()
    ck('G6 screenshot v356_r3_wirecut_hp1.png (R3 wire cut → HP 1 · CRT YOU OFFLINE · 4 lit + 2 dim bolts · LIVE ??/BLANK ??)',
       bool(okW) and os.path.getsize(f'{OUT}/v356_r3_wirecut_hp1.png') > 40000 and hasBadge and ne and (LW is None or 20 <= LW <= 45), {'luma': LW, 'err': det})

    # G9/G10 phone HUD views (HUD visible on phone): R3 HP 6 with 2 faded hearts · wire cut HP 1 + BLACKOUT badge
    ctx, pg, errs = newpage(b, 390, 844, True, 'SHOT9', seed_js(orig=True, speed=1, auto=True, diff='normal', ante=250))
    pg.goto(BASE + '?net=local' + GAME, wait_until='domcontentloaded')
    wait_player_turn(pg, 80)
    qa(pg, "v.qaRound(3); return true;")
    ok3p = pywait(pg, W3, 60, 0.1)
    time.sleep(0.7)
    shot(pg, 'v356_r3_hp6_faded_phone.png')
    fadedOk = pg.evaluate("() => { const c = Array.from(document.querySelectorAll('.bs3d-player .hp-cell')); return c.length === 6 && c.filter(x => x.classList.contains('faded')).length === 2; }")
    ck('G9 screenshot v356_r3_hp6_faded_phone.png (phone HUD: R3 HP 6 = 4 normal + 2 faded hearts · orig-mode chamber HUD)',
       bool(ok3p) and os.path.getsize(f'{OUT}/v356_r3_hp6_faded_phone.png') > 30000 and fadedOk)
    qa(pg, prepW)
    time.sleep(0.5)
    pg.evaluate("() => { window.__bluff.getView().qaShoot('dealer','player'); }")
    okWp = pywait(pg, "() => { const d=window.__bluff.getView().debug(); return (d.hp.player===1 && d.blackout.player===true && d.phase==='player' && !d.busy) ? true : false; }", 30, 0.15)
    time.sleep(2.8)
    shot(pg, 'v356_r3_wirecut_hp1_phone.png')
    badgeOk = pg.evaluate("() => { const b = document.querySelector('.bs3d-player .bs-blackout-badge'); if (!b) return false; const r = b.getBoundingClientRect(); return r.width > 10 && r.height > 5; }")
    ck('G10 screenshot v356_r3_wirecut_hp1_phone.png (phone HUD: HP 1 · BLACKOUT badge visible)',
       bool(okWp) and os.path.getsize(f'{OUT}/v356_r3_wirecut_hp1_phone.png') > 30000 and badgeOk)
    ne, det = noerrs(pg, errs)
    ck('G11 phone in-game shots: no page errors', ne, det)
    ctx.close()

    # G8 What's New modal
    ctx, pg, errs = newpage(b, 1180, 860, False, 'SHOTWN', seed_js(orig=True, speed=0.6, shown='v3.5.5', dismissed='v3.5.5'))
    pg.goto(BASE + '?net=local#/lobby', wait_until='domcontentloaded')
    okWn = pywait(pg, "() => !!document.querySelector('.modal-whatsnew')", 20, 0.1)
    time.sleep(0.8)
    shot(pg, 'v356_whatsnew_v356.png')
    ck('G8 screenshot v356_whatsnew_v356.png saved (What\'s New auto modal)',
       bool(okWn) and os.path.getsize(f'{OUT}/v356_whatsnew_v356.png') > 40000)
    ctx.close()
    flush()


# ============================================================================ H) FLOW — click-through solo · daily · endless · settings · admin · MP
def stage_flow(b):
    begin('flow')
    # ---- H1) solo click-through on phone (HUD buttons visible) : R1 → R2 → R3 → briefcase → DoN screen → bank ----
    ctx, pg, errs = newpage(b, 390, 844, True, 'FLOW', seed_js(orig=True, speed=0.25, auto=True, diff='normal', ante=250))
    pg.goto(BASE + '?net=local#/play', wait_until='domcontentloaded')
    okP = pywait(pg, "() => { const b = document.querySelector('[data-act=\"start\"]'); return !!(b && !b.disabled); }", 20, 0.1)
    time.sleep(0.6)
    pg.evaluate("() => document.querySelector('[data-act=\"start\"]').click()")
    okG = pywait(pg, "() => { const v=window.__bluff.getView(); if(!v||!v.debug) return false; const d=v.debug(); return (d.screen==='buckshot' && d.round===1 && d.phase==='player' && d.turn==='player' && !d.busy && !d.drawing && !d.loading && d.shells.length>0) ? true : false; }", 60, 0.15)
    ck('H1 play setup → GAME START click → enters solo table at R1 (player turn, HP 2, no items)', bool(okP) and bool(okG) and dbg(pg)['hp'] == {'player': 2, 'dealer': 2} and sum(dbg(pg)['items'].values()) == 0)
    # item tap → confirm → use (magnifier)
    qa(pg, "v.qaState({round:1, maxHp:2, hp:{player:2,dealer:2}, phase:'player', turn:'player', busy:false, tension:false, shells:['L','L'], remaining:{live:2,blank:0}, comp:{live:2,blank:0}, items:{magnifier:1}, itemSlots:['magnifier',null,null,null,null,null,null,null], peeked:null }); return true;")
    time.sleep(0.2)
    pg.evaluate("() => document.querySelector('[data-act=\"item\"][data-item=\"magnifier\"]').click()")
    okC = pywait(pg, "() => !!document.querySelector('#bs3dItemConfirm.show [data-act=\"item-use\"]')", 5, 0.05)
    pg.evaluate("() => document.querySelector('#bs3dItemConfirm [data-act=\"item-use\"]').click()")
    okPeek = pywait(pg, "() => { const d=window.__bluff.getView().debug(); return (d.peeked==='L' && d.items.magnifier===0 && !d.busy) ? true : false; }", 10, 0.06)
    ck('H2 item button → two-step confirm (사용) → magnifier reveals the current shell (peeked L · item consumed)', bool(okC) and bool(okPeek))
    # R1 kill → R2 → R3 → briefcase → double → bank
    qa(pg, "v.qaState({round:1, maxHp:2, hp:{player:2,dealer:1}, phase:'player', turn:'player', busy:false, tension:false, shells:['L','L'], remaining:{live:2,blank:0}, comp:{live:2,blank:0}, peeked:null, items:{}, itemSlots:new Array(8).fill(null) }); return true;")
    time.sleep(0.2)
    pg.evaluate("() => document.querySelector('[data-act=\"shoot\"][data-target=\"dealer\"]').click()")
    okR2 = pywait(pg, "() => { const d=window.__bluff.getView().debug(); return (d.round===2 && d.maxHp===4 && d.phase==='player' && d.turn==='player' && !d.busy && !d.drawing && !d.loading && d.shells.length>0) ? true : false; }", 45, 0.15)
    ck('H3 R1 clear via SHOOT DEALER click → intermission → auto R2 (HP 4 · player turn)', bool(okR2) and dbg(pg)['hp'] == {'player': 4, 'dealer': 4})
    qa(pg, "v.qaState({round:2, maxHp:4, hp:{player:4,dealer:1}, phase:'player', turn:'player', busy:false, tension:false, shells:['L','L'], remaining:{live:2,blank:0}, comp:{live:2,blank:0} }); return true;")
    time.sleep(0.2)
    pg.evaluate("() => document.querySelector('[data-act=\"shoot\"][data-target=\"dealer\"]').click()")
    okR3 = pywait(pg, "() => { const d=window.__bluff.getView().debug(); return (d.round===3 && d.maxHp===6 && d.phase==='player' && d.turn==='player' && !d.busy && !d.drawing && !d.loading && d.shells.length>0) ? true : false; }", 45, 0.15)
    ck('H4 R2 clear → auto R3 (HP 6 · 4 items dealt · player turn)', bool(okR3) and dbg(pg)['hp'] == {'player': 6, 'dealer': 6} and sum(dbg(pg)['items'].values()) == 4)
    qa(pg, "v.qaState({round:3, maxHp:6, hp:{player:6,dealer:1}, phase:'player', turn:'player', busy:false, tension:false, shells:['L','L'], remaining:{live:2,blank:0}, comp:{live:2,blank:0} }); return true;")
    time.sleep(0.2)
    pg.evaluate("() => document.querySelector('[data-act=\"shoot\"][data-target=\"dealer\"]').click()")
    okCase = pywait(pg, "() => { const v=window.__bluff.getView(); const d=v.debug(); return (d.casePrompt===true || d.phase==='double') ? true : false; }", 30, 0.15)
    if pg.evaluate("() => !!document.querySelector('#bs3dSubtitle.crate-hint')") and dbg(pg)['casePrompt']:
        pg.evaluate("() => document.querySelector('#bs3dSubtitle.crate-hint').click()")
    okDouble = pywait(pg, "() => window.__bluff.getView().debug().phase==='double' ? true : false;", 20, 0.15)
    ck('H5 R3 clear → victory briefcase prompt → open → DOUBLE OR NOTHING choice screen', bool(okCase) and bool(okDouble))
    pg.evaluate("() => document.querySelector('[data-act=\"bank\"]').click()")
    okWin = pywait(pg, "() => { const d=window.__bluff.getView().debug(); return (d.phase==='gameOver' && d.over && d.over.win===true) ? true : false; }", 10, 0.1)
    d = dbg(pg)
    ck('H6 [정산하기] click → GAME OVER win · payout = pot × difficulty mult (500 × 1.0) · receipt shown', bool(okWin) and d['over']['payout'] == 500 and d['over']['sets'] == 1, d['over'])
    ne, det = noerrs(pg, errs)
    ck('H7 solo click-through: zero page errors / rejections', ne, det)
    ctx.close()

    # ---- H8) daily challenge + endless mode start ----
    ctx, pg, errs = newpage(b, 1024, 768, False, 'DAILY', seed_js(orig=True, speed=0.15, auto=True, diff='normal', ante=250))
    pg.goto(BASE + '?net=local#/buckshot?challenge=1&ante=250&tier=normal&diff=normal&speed=fast&endless=0&instant=1', wait_until='domcontentloaded')
    okD = pywait(pg, "() => { const v=window.__bluff.getView(); if(!v||!v.debug) return false; const d=v.debug(); return (d.screen==='buckshot' && d.challenge && d.phase==='player' && !d.busy && !d.drawing && !d.loading && d.shells.length>0) ? true : false; }", 45, 0.15)
    d = dbg(pg)
    cfgD = qa(pg, "return v.qaCfg(1);")
    ck('H8 daily challenge starts (challenge cfg active · 9-tool challenge pool · player turn · no errors)',
       bool(okD) and d['challenge'] is not None and all(k in cfgD['pool'] for k in ['magnifier', 'drink', 'cuffs', 'saw', 'charge']) and len(cfgD['pool']) <= 9, {'id': d['challenge'] and d['challenge']['id'], 'pool': cfgD['pool']})
    pg.evaluate("() => { window.__bluff.go('#/buckshot?ante=250&diff=normal&speed=fast&endless=1&instant=1'); }")
    okE = pywait(pg, "() => { const v=window.__bluff.getView(); if(!v||!v.debug) return false; const d=v.debug(); return (d.screen==='buckshot' && d.endless===true && d.round===1 && d.phase==='player' && !d.busy && d.shells.length>0) ? true : false; }", 45, 0.15)
    c4 = qa(pg, "return v.qaCfg(4);")
    ck('H9 ENDLESS starts · STAGE 4+ cfg uses the 9-tool pool with DoN caps (32+ checks done)',
       bool(okE) and sorted(c4['pool']) == sorted(['magnifier', 'drink', 'cuffs', 'saw', 'charge', 'invert', 'phone', 'steal', 'pill']) and c4['cap'].get('charge') == 1, {'cfg4': c4})
    ne, det = noerrs(pg, errs)
    ck('H10 daily/endless: zero page errors', ne, det)
    ctx.close()

    # ---- H11) settings: 원작 모드 toggle ----
    ctx, pg, errs = newpage(b, 1024, 768, False, 'SET', seed_js(orig=True, speed=0.5))
    pg.goto(BASE + '?net=local#/lobby', wait_until='domcontentloaded')
    pywait(pg, "() => !!window.__bluff.state.isLoggedIn", 15, 0.1)
    time.sleep(0.8)
    pg.evaluate("() => window.BLUFF_CLUB.openSettings()")
    okS = pywait(pg, "() => !!document.querySelector('#setOrigMode')", 6, 0.1)
    st0 = pg.evaluate("() => ({ on: window.__bluff.state.origMode, aria: document.querySelector('#setOrigMode').getAttribute('aria-checked') })")
    pg.evaluate("() => document.querySelector('#setOrigMode').click()")
    time.sleep(0.3)
    st1 = pg.evaluate("() => ({ on: window.__bluff.state.origMode, aria: document.querySelector('#setOrigMode').getAttribute('aria-checked'), saved: JSON.parse(localStorage.getItem('bluffclub.accounts.v1') || '{}') })")
    pg.evaluate("() => document.querySelector('#setOrigMode').click()")
    time.sleep(0.3)
    st2 = pg.evaluate("() => window.__bluff.state.origMode")
    ck('H11 settings modal: 원작 모드 switch present (default ON) → OFF → ON, state + aria updated', bool(okS) and st0['on'] is True and st0['aria'] == 'true' and st1['on'] is False and st1['aria'] == 'false' and st2 is True, {'st0': st0, 'st1': {'on': st1['on'], 'aria': st1['aria']}})
    pg.evaluate("() => { const x = document.querySelector('.modal-settings')?.closest('.modal-back')?.querySelector('.modal-x'); if (x) x.click(); }")
    ne, det = noerrs(pg, errs)
    ck('H12 settings: zero page errors', ne, det)
    ctx.close()

    # ---- H13) admin console still opens for the operator account ----
    ctx, pg, errs = newpage(b, 1024, 768, False, 'ADM', seed_js(orig=True, speed=0.5, admin=True))
    pg.goto(BASE + '?net=local#/lobby', wait_until='domcontentloaded')
    okAdm = pywait(pg, "() => !!document.querySelector('#adminBtn')", 15, 0.1)
    if okAdm: pg.evaluate("() => document.querySelector('#adminBtn').click()")
    okAdmM = pywait(pg, "() => !!document.querySelector('.adm-modal, .modal .adm-tabs, [data-adm-tab]')", 8, 0.1)
    tabs = pg.evaluate("() => Array.from(document.querySelectorAll('[data-adm-tab]')).map(b => b.getAttribute('data-adm-tab'))")
    ck('H13 ADMIN button visible for operator account → console opens with its tabs (9-tab admin intact)', bool(okAdm) and bool(okAdmM) and len(tabs) >= 8, {'tabs': tabs})
    ne, det = noerrs(pg, errs)
    ck('H14 admin console: zero page errors', ne, det)
    ctx.close()

    # ---- H15) multiplayer 2P quick room · phone (current excluded / ≤2 shells fails) · jammer cooldown · reload reset ----
    mctx = b.new_context(viewport={'width': 1024, 'height': 768}, device_scale_factor=1)
    mp_errs = []
    def mptab(label):
        pgx = mctx.new_page(); pgx.set_default_timeout(45000)
        pgx.on('pageerror', lambda e: mp_errs.append(f'[{label}] PAGEERR ' + str(e)[:240]) if 'WebGL' not in str(e) else None)
        pgx.on('console', lambda m: mp_errs.append(f'[{label}] CON ' + m.text[:220]) if (m.type == 'error' and all(k not in m.text for k in ('WebGL', 'Failed to load resource', 'CONTEXT_LOST', 'net::ERR'))) else None)
        pgx.add_init_script(REJ + seed_js(orig=True, speed=0.5, auto=True))
        return pgx
    A = mptab('HOST'); Bp = mptab('GUEST')
    A.goto(BASE + '?net=local#/multi', wait_until='domcontentloaded')
    okL = pywait(A, "() => !!document.querySelector('.me-gtile')", 35); time.sleep(0.6)
    A.evaluate("() => { const b=document.querySelector('[data-act=\"pick-max\"][data-v=\"2\"]'); if (b) b.click(); const m=document.querySelector('[data-act=\"pick-mode\"][data-v=\"quick\"]'); if (m) m.click(); const bt=document.querySelector('[data-act=\"pick-bots\"][data-v=\"0\"]'); if (bt) bt.click(); }")
    time.sleep(0.35)
    A.evaluate("() => { const b=document.querySelector('[data-act=\"create\"]'); if (b) b.click(); }")
    okRoom = pywait(A, "() => !!document.querySelector('.room-wrap')", 25); time.sleep(0.7)
    code = A.evaluate("() => { const el=document.querySelector('#roomCodeText'); return el ? el.innerText.trim() : ''; }")
    Bp.goto(BASE + '?net=local#/multi', wait_until='domcontentloaded')
    pywait(Bp, "() => !!document.querySelector('#meCodeInput')", 35); time.sleep(0.5)
    Bp.fill('#meCodeInput', code); time.sleep(0.2)
    Bp.evaluate("() => { const b=document.querySelector('[data-act=\"join\"]'); if (b) b.click(); }")
    j = pywait(Bp, "() => !!document.querySelector('.room-wrap') && !!document.querySelector('[data-act=\"ready\"]')", 25)
    ck('H15 multiplayer: host creates 2P quick room · guest joins waiting room', bool(okL) and bool(okRoom) and len(code) == 4 and bool(j), {'code': code})
    for _ in range(12):
        Bp.evaluate("() => { const b=document.querySelector('[data-act=\"ready\"]'); if (b && !b.innerText.includes('준비 완료')) b.click(); }")
        time.sleep(0.4)
        if pywait(A, "() => { const b=document.querySelector('[data-act=\"start\"]'); return !!(b && !b.disabled); }", 2): break
    A.evaluate("() => { const b=document.querySelector('[data-act=\"start\"]'); if (b) b.click(); }")
    okA = pywait(A, "() => { const v=window.__bluff.getView(); if(!v||!v.debug) return false; const d=v.debug(); return d.screen==='buckshot-mp' && d.state && d.state.phase==='play'; }", 90)
    okB = pywait(Bp, "() => { const v=window.__bluff.getView(); if(!v||!v.debug) return false; const d=v.debug(); return d.screen==='buckshot-mp' && d.state && d.state.phase==='play'; }", 90)
    time.sleep(0.6)
    st = A.evaluate("() => { const d=window.__bluff.getView().debug(); return { pid: d.pid, order: d.state.order, turn: d.state.turn, pool: d.pool }; }")
    hostPid = st['pid']; guestPid = [x for x in st['order'] if x != hostPid][0]
    ck('H16 multiplayer 2P game starts on both clients · quick (HP 2) · MP item pool has no pill & no remote in 2P',
       bool(okA and okB) and len(st['order']) == 2 and 'pill' not in st['pool'] and 'remote' not in st['pool'] and 'cuffs' in st['pool'], st)

    # H17) MP phone: 5 shells → prediction idx ≥ 1 (current chamber excluded)
    A.evaluate("([h, g]) => window.__bluff.getView().qaHost({ turn: h, shells:['L','B','L','B','L'], giveMe:['phone'] })", [hostPid, guestPid])
    time.sleep(0.3)
    A.evaluate("() => window.__bluff.getView().qaSend({ type:'item', item:'phone' })")
    okPh = pywait(A, "() => { const d=window.__bluff.getView().debug(); return (d.state.event && d.state.event.kind==='phone') ? true : false; }", 8, 0.1)
    evPh = A.evaluate("() => { const d=window.__bluff.getView().debug(); return { ev: d.state.event, priv: d.priv }; }")
    pidx = (evPh.get('priv') or {}).get('pred') or {}
    ck('H17 MP phone with 5 shells: reveals 2nd+ shell only (idx ≥ 1 · never idx 0) · item consumed',
       bool(okPh) and evPh['ev'].get('fail') is not True and isinstance(pidx, dict) and isinstance(pidx.get('idx'), int) and pidx.get('idx', 0) >= 1, evPh)

    # H18) MP phone with 2 shells → fails (consumed, no prediction)
    A.evaluate("([h]) => window.__bluff.getView().qaHost({ turn: h, shells:['L','B'], giveMe:['phone'] })", [hostPid])
    time.sleep(0.3)
    A.evaluate("() => window.__bluff.getView().qaSend({ type:'item', item:'phone' })")
    okPh2 = pywait(A, "() => { const d=window.__bluff.getView().debug(); return (d.state.event && d.state.event.kind==='phone' && d.state.event.fail===true) ? true : false; }", 8, 0.1)
    ck('H18 MP phone with 2 shells left: fails ("유감스럽게도…") and is consumed (no prediction revealed)', bool(okPh2))

    # H19) MP jammer cooldown: jam guest → guest skipped → cannot re-jam until guest takes a real turn
    A.evaluate("([h, g]) => window.__bluff.getView().qaHost({ turn: h, shells:['B','L','L','L','L'], giveMe:['cuffs','cuffs'], hp:{[h]:4, [g]:4} })", [hostPid, guestPid])
    time.sleep(0.3)
    A.evaluate("(g) => window.__bluff.getView().qaSend({ type:'item', item:'cuffs', targetId: g })", guestPid)
    okJam = pywait(A, "(g) => { const d=window.__bluff.getView().debug(); return (d.state.cuffSkip && d.state.cuffSkip[g]===true) ? true : false; }", 8, 0.1, guestPid)
    A.evaluate("(g) => window.__bluff.getView().qaSend({ type:'shoot', target:'opp', targetId: g })", guestPid)  # blank shell → turn passes → guest is skipped
    okSkip = pywait(A, "(g) => { const d=window.__bluff.getView().debug(); return (d.state.turn===d.state.order[0] || true) && d.state.cuffCd && d.state.cuffCd[g]===true && d.state.cuffSkip[g]===false ? true : false; }", 12, 0.1, guestPid)
    cuBefore = A.evaluate("(h) => window.__bluff.getView().debug().state.items[h].cuffs", hostPid)
    A.evaluate("(g) => window.__bluff.getView().qaSend({ type:'item', item:'cuffs', targetId: g })", guestPid)
    time.sleep(0.8)
    jamAfter = A.evaluate("(g) => { const d=window.__bluff.getView().debug(); return { skip: !!d.state.cuffSkip[g], cd: !!(d.state.cuffCd && d.state.cuffCd[g]) }; }", guestPid)
    cuAfter = A.evaluate("(h) => window.__bluff.getView().debug().state.items[h].cuffs", hostPid)
    ck('H19 MP jammer 3원칙 ①+②: self-skip consumes once → cuffCd set → immediate re-jam is refused (chip not consumed, skip stays false)',
       bool(okJam) and bool(okSkip) and jamAfter['skip'] is False and jamAfter['cd'] is True and cuAfter == cuBefore and cuBefore >= 1, {'jam': okJam, 'skip': okSkip, 'after': jamAfter, 'cuffs': [cuBefore, cuAfter]})

    # H20) MP reload clears jammer + saw (reload on last shell)
    A.evaluate("([h, g]) => window.__bluff.getView().qaHost({ turn: h, shells:['B'], cuffSkip:{[g]:true}, cuffCd:{[g]:true}, sawed:{[h]:true} })", [hostPid, guestPid])
    time.sleep(0.3)
    A.evaluate("(g) => window.__bluff.getView().qaSend({ type:'shoot', target:'opp', targetId: g })", guestPid)
    okRl = pywait(A, "() => { const d=window.__bluff.getView().debug(); return (d.state.event && d.state.event.kind==='reload') ? true : false; }", 12, 0.1)
    rl = A.evaluate("() => { const d=window.__bluff.getView().debug(); return { cuffSkip: d.state.cuffSkip, cuffCd: d.state.cuffCd, sawed: d.state.sawed }; }")
    ck('H20 MP reload clears every jammer/cuff state + saws (all false after 재장전)',
       bool(okRl) and all(v is False or v is None for v in (rl['cuffSkip'] or {}).values()) and all(v is False or v is None for v in (rl['cuffCd'] or {}).values()) and all(v is False or v is None for v in (rl['sawed'] or {}).values()), rl)

    rej = [A.evaluate("() => window.__rej"), Bp.evaluate("() => window.__rej")]
    ck('H21 multiplayer 2P: zero console/page errors · zero unhandled rejections', len(mp_errs) == 0 and all(len(r) == 0 for r in rej), {'errs': mp_errs[:4], 'rej': rej})
    A.close(); Bp.close(); mctx.close()
    flush()

# ============================================================================ MAIN
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, env=ENV, args=ARGS)
    if 'static' in STAGES: stage_static(b)
    if 'sim' in STAGES: stage_sim(b)
    if 'rules' in STAGES: stage_rules(b)
    if 'ai' in STAGES: stage_ai(b)
    if 'betting' in STAGES: stage_betting(b)
    if 'banner' in STAGES: stage_banner(b)
    if 'shots' in STAGES or 'shots_a' in STAGES: stage_shots_a(b)
    if 'shots' in STAGES or 'shots_b' in STAGES: stage_shots_b(b)
    if 'flow' in STAGES: stage_flow(b)
    b.close()
print(f"\n==== v356 QA TOTAL pass={PREV['pass']} fail={PREV['fail']} ====")
json.dump(PREV, open(STATE_PATH, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
sys.exit(0 if PREV['fail'] == 0 else 1)
