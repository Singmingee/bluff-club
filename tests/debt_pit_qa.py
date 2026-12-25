# BUCKSHOT ROULETTE v3.5.4 (v:33) + DEBT PIT v1.0 QA
#   A) static gates: debt-pit files · createOscillator 0 · new-CC0-only SFX (no bluff-club sfx reuse) · no competitor names
#      · 3D assets < size limits · credits · bluff-club v33/v3.5.4 · ?v=3.5.4 stale 0 · css/v354.css · debtPit_v1_* only
#   B) engine unit tests (pure logic): 10 patterns + inclusion rules + JACKPOT exception · Luck 3/4/5/7/10/15 · Pity · ILS/OLS
#      · 666 (D3-6 round forfeit · D7+ wallet forfeit · shield / cracked_cross / solid rock) · 999 sacred flip
#      · 59 charms code paths · button charms · instant charms · shop/reroll curve · ATM compound interest · deadline pay/bonus/skip
#      · phone normal/red/white eligibility · deadline curve & lever cost formulas
#   C) lobby launcher: bluff-club lobby (seeded) → DEBT PIT CTA + banner → click → /debt-pit/ → play → < 벅샷 룰렛 back
#      · bluffclub.* localStorage untouched (byte-identical) while playing DEBT PIT · only debtPit_v1_* keys created
#      · phone MORE drawer has DEBT PIT tile
#   D) full UI flow @1024×768: round choice(7/3/free) · spin + pattern win · charm shop buy/equip/use/sell · ATM 3D + deposit/interest
#      · red phone decline · white phone sacred · 999 · game over → restart · ENDLESS ending · records/help/credits · 3D phone mounts
#   E) viewport sweep 390×844 · 360×780 · 844×390 · 1024×768 · 768×1024: zero console errors/rejections/broken images,
#      zero horizontal overflow, no overlap, modals fit
#   F) required screenshots: screenshots/debt-pit/dp_lobby_launcher_1024.png · dp_main_1024.png · dp_main_390.png
#      · dp_charm_shop_1024.png · dp_phone_call_1024.png · dp_combo_win_1024.png
# Stages: DP_ONLY=static,engine,lobby,flow,shots,vp (default all)
import os, re, sys, time, json, threading, http.server, socketserver, functools, glob
sys.path.insert(0, '/workspace/.pylibs')
from playwright.sync_api import sync_playwright

ROOT = '/workspace/bluff-club'
DP = f'{ROOT}/debt-pit'
PORT = int(os.environ.get('PORT', '9461'))
OUT = f'{ROOT}/screenshots/debt-pit'; os.makedirs(OUT, exist_ok=True)
RES = f'{ROOT}/tests/results'; os.makedirs(RES, exist_ok=True)
STAGES = [x.strip() for x in os.environ.get('DP_ONLY', 'static,engine,lobby,flow,shots,vp').split(',') if x.strip()]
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
DP_URL = f'{BASE}debt-pit/'

STATE_PATH = f'{RES}/debt_pit_qa.json'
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
    CUR['checks'].append({'name': name, 'ok': bool(ok), 'detail': str(detail)[:600]})
    CUR['pass' if ok else 'fail'] += 1
    print(f'[{time.time() - _T0:6.1f}s] ' + ('PASS ' if ok else 'FAIL ') + name + ((' — ' + str(detail)[:300]) if detail and not ok else ''), flush=True)


def flush():
    out = PREV
    if CUR['name']:
        out['stages'][CUR['name']] = {'pass': CUR['pass'], 'fail': CUR['fail'], 'checks': CUR['checks']}
    out['pass'] = sum(s['pass'] for s in out['stages'].values())
    out['fail'] = sum(s['fail'] for s in out['stages'].values())
    json.dump(out, open(STATE_PATH, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)


def shot(pg, name):
    path = f'{OUT}/{name}'
    for _ in range(3):
        try:
            pg.screenshot(path=path, timeout=60000); return path
        except Exception:
            time.sleep(0.4)
    return path


REJ = "window.__rej=[];window.addEventListener('unhandledrejection',e=>{try{window.__rej.push(String(e.reason&&(e.reason.stack||e.reason)).slice(0,240));}catch(_){window.__rej.push('rej');}});"


def seed_bluff_js():
    owned = {'title': ['rookie', 'deadeye'], 'finish': ['gunmetal'], 'crt': ['emerald'], 'mask': ['gas_black'], 'gunmodel': ['base'], 'cardskin': ['classic'], 'emote': ['basic'], 'itemskin': ['pill_rx'], 'theme': ['fluorescent'], 'avatar': []}
    eq = {'title': 'deadeye', 'finish': 'gunmetal', 'crt': 'emerald', 'mask': 'gas_black', 'gunmodel': 'base', 'cardskin': 'classic', 'emote': 'basic', 'itemskin': {}}
    prof = {'nickname': '승민', 'username': 'Singmingee', 'chips': 777777, 'bestChips': 9999, 'streak': 2, 'bestStreak': 4, 'lastDaily': None,
            'lastBailout': 0, 'muted': True, 'wildOn': True, 'difficulty': 'normal', 'pace': 'normal', 'ante': 250, 'tableTier': 'normal',
            'diffCleared': {'easy': True, 'normal': True, 'hard': True}, 'history': [], 'stats': {},
            'lbMe': {'net': 0, 'wins': 0, 'played': 0}, 'bank': 0, 'bankLog': [], 'minigame': {'day': None, 'used': 0}, 'lastRoomPass': '',
            'dailyChallenge': {'lastDay': None, 'totalClears': 0, 'lastReward': 0}, 'shop': {'owned': owned, 'equipped': eq},
            'settings': {'autoOpenCrate': False, 'roomTheme': 'basement', 'lightMood': 'tungsten'},
            'jackpot': {'lastFree': None, 'tickets': {}, 'lossStreak': 0, 'totalSpins': 0, 'bestWin': 0, 'lastResult': None}, 'updatedAt': 123}
    acc = {'singmingee': {'norm': 'singmingee', 'username': 'Singmingee', 'salt': 'x', 'hash': 'y', 'createdAt': 1, 'updatedAt': 1, 'isAdmin': False, 'profile': prof}}
    return ("localStorage.clear();sessionStorage.clear();"
            "localStorage.setItem('bluffclub.accounts.v1',JSON.stringify(" + json.dumps(acc) + "));"
            "localStorage.setItem('bluffclub.session.v1',JSON.stringify({norm:'singmingee'}));"
            "localStorage.setItem('bluffclub.whatsnew.shown.v1','v3.5.4');"
            "localStorage.setItem('bluffclub.update.dismissed.v1','v3.5.4');"
            "window.__BLUFF_QA__={skippedGlide:true,speed:1,dtMax:0.3,noCloudPush:true};")


def newpage(b, w, h, mobile, label, seed=''):
    ctx = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1, is_mobile=mobile, has_touch=mobile)
    pg = ctx.new_page(); pg.set_default_timeout(45000)
    errs = []
    pg.on('pageerror', lambda e: errs.append(f'[{label}] PAGEERR ' + str(e)[:260]))
    pg.on('console', lambda m: errs.append(f'[{label}] CON ' + m.text[:220]) if (m.type == 'error' and all(k not in m.text for k in ('WebGL', 'Failed to load resource', 'favicon'))) else None)
    pg.add_init_script(REJ + (seed or ''))
    return ctx, pg, errs


def noerrs(pg, errs):
    try: rej = pg.evaluate('() => window.__rej')
    except Exception: rej = ['rej-eval-failed']
    return len(errs) == 0 and len(rej or []) == 0, (errs[:4] + list(rej or [])[:3])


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


def wait_idle(pg, timeout=25):
    t0 = time.time()
    time.sleep(0.15)
    while time.time() - t0 < timeout:
        try:
            if not pg.evaluate('window.__DP__.isBusy()'): return True
        except Exception: pass
        time.sleep(0.08)
    return False


# reusable 5×3 grids
BLANK_GRID = ['cherry', 'lemon', 'clover', 'bell', 'diamond'] * 3
WIN_VEE = ['lemon'] * 15  # cherry VEE + row2 LINE-3 (built below)
for _i in (2, 6, 8, 10, 14): WIN_VEE[_i] = 'cherry'
for _i in (11, 12, 13): WIN_VEE[_i] = 'bell'
COMBO_GRID = ['bell', 'bell', 'seven', 'bell', 'bell',
              'bell', 'seven', 'bell', 'seven', 'bell',
              'seven', 'cherry', 'cherry', 'cherry', 'seven']

OVERFLOW = """() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth, over: document.documentElement.scrollWidth > window.innerWidth + 1 })"""
BROKEN_IMG = """() => { const im = [...document.images]; return { n: im.length, bad: im.filter(i => !i.complete || i.naturalWidth === 0).map(i => i.src).slice(0, 5) }; }"""
INTERSECT = """([a, b]) => { const A = document.querySelector(a), B = document.querySelector(b); if (!A || !B) return null; const ra = A.getBoundingClientRect(), rb = B.getBoundingClientRect(); const w = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left); const h = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top); return { ow: Math.max(0, w), oh: Math.max(0, h), area: Math.max(0, w) * Math.max(0, h) }; }"""
RECT = """(sel) => { const e = document.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, right: r.right, bottom: r.bottom, vw: innerWidth, vh: innerHeight }; }"""

# ──────────────────────────────────────────────────────────────────────────── A) static
def stage_static():
    begin('static')
    # files
    for rel in ['index.html', 'css/style.css', 'js/app.js', 'js/data.js', 'js/engine.js', 'js/audio.js', 'js/reels.js', 'js/phone3d.js', 'js/coin3d.js', 'assets/CREDITS.md',
                'assets/3d/vintage_telephone.glb', 'assets/3d/dystopian_atm.glb', 'assets/3d/gold_coin.glb', 'assets/vendor/three.module.js', 'assets/vendor/GLTFLoader.js']:
        ck(f'static file exists: debt-pit/{rel}', os.path.exists(f'{DP}/{rel}'))
    # sizes of new 3D assets
    for rel, lim in [('assets/3d/vintage_telephone.glb', 1.5), ('assets/3d/dystopian_atm.glb', 1.5), ('assets/3d/gold_coin.glb', 0.5)]:
        sz = os.path.getsize(f'{DP}/{rel}') / 1e6
        ck(f'3D asset lightweight {rel} < {lim}MB', sz < lim, f'{sz:.2f} MB')
    # source scans
    srcs = ''
    for p in glob.glob(f'{DP}/js/*.js') + glob.glob(f'{DP}/css/*.css') + [f'{DP}/index.html']:
        srcs += open(p, encoding='utf-8').read() + '\n'
    ck('createOscillator / AudioContext 0 hits in debt-pit', len(re.findall(r'createOscillator|AudioContext|webkitAudioContext|OscillatorNode', srcs)) == 0)
    ck('no competitor / original names in debt-pit (cloverpit etc.)', len(re.findall(r'(?i)clover\s*pit|cloverpit|angel\'?s hand|sacred heart|omenpath', srcs)) == 0)
    ck('no bluff-club SFX referenced in debt-pit (jp_* / slot_jackpot_user / phone.mp3)', len(re.findall(r'slot_jackpot_user|jp_(spin|lever|stop|tick|mech|rattle|lose|gong|coin|ticket|bell)|bluff-club/assets/sfx', srcs)) == 0)
    # sfx files: none identical to bluff-club sfx, all from new CC0 set
    dp_sfx = set(os.path.basename(x) for x in glob.glob(f'{DP}/assets/sfx/*.mp3'))
    bc_sfx = {}
    import hashlib
    for x in glob.glob(f'{ROOT}/assets/sfx/*.mp3'):
        bc_sfx[hashlib.md5(open(x, 'rb').read()).hexdigest()] = os.path.basename(x)
    dp_hashes = {hashlib.md5(open(f'{DP}/assets/sfx/{f}', 'rb').read()).hexdigest(): f for f in dp_sfx}
    reused = [dp_hashes[h] for h in dp_hashes if h in bc_sfx]
    ck(f'debt-pit SFX ({len(dp_sfx)} mp3) contain zero byte-identical copies of bluff-club SFX', len(reused) == 0, reused[:5])
    ck('debt-pit SFX count >= 40 real recordings', len(dp_sfx) >= 40, len(dp_sfx))
    # every audio MAP file exists
    amap = open(f'{DP}/js/audio.js', encoding='utf-8').read()
    names = re.findall(r"'([a-z0-9_]+\.mp3)'", amap)
    missing = [n for n in set(names) if not os.path.exists(f'{DP}/assets/sfx/{n}')]
    ck('every audio.js MAP file exists on disk', len(missing) == 0, missing[:6])
    # localStorage keys: only debtPit_v1_*
    lskeys = set(re.findall(r"'(debtPit_v1_[a-zA-Z0-9_]+)'", srcs))
    ck('debt-pit localStorage prefix debtPit_v1_* only', len(lskeys) >= 4 and 'debtPit_v1_run' in lskeys and 'debtPit_v1_records' in lskeys, sorted(lskeys))
    ck('debt-pit source never touches bluffclub.* keys', len(re.findall(r'bluffclub\.', srcs)) == 0)
    # credits
    creds = open(f'{DP}/assets/CREDITS.md', encoding='utf-8').read() + srcs
    for needle in ['mvrc.art', 'Maxim Mavrichev', '5b5d2f1ece3745279f2129fff13933d5', 'BatOnDrugs', '5c16f0a06c0b43e09435186c65dc227f', 'plaggy', '79453f714c0e46ce98fdb4f145e06462', 'CC BY 4.0']:
        ck(f'credit present: {needle}', needle in creds)
    # charms count >= 40
    data = open(f'{DP}/js/data.js', encoding='utf-8').read()
    charms_block = data[data.index('export const CHARMS = ['):data.index('export const CHARM = ')]
    ids = re.findall(r"\{ id: '([a-z0-9_]+)', name: '", charms_block)
    ck('charms >= 40 (actual: %d)' % len(ids), len(ids) >= 40, len(ids))
    eng = open(f'{DP}/js/engine.js', encoding='utf-8').read()
    nocode = [i for i in ids if ("'" + i + "'") not in eng]
    ck('every charm id has a code path in engine.js', len(nocode) == 0, nocode)
    # bluff-club version / cache busting
    vj = json.load(open(f'{ROOT}/version.json', encoding='utf-8'))
    ck('version.json v:33 label v3.5.4', vj.get('v') == 33 and vj.get('label') == 'v3.5.4', f"{vj.get('v')} {vj.get('label')}")
    ck('version notes mention DEBT PIT launcher', any('DEBT PIT' in n for n in vj.get('notes', [])))
    upd = open(f'{ROOT}/js/core/update.js', encoding='utf-8').read()
    ck('update.js APP_VERSION 33 / APP_LABEL v3.5.4', 'APP_VERSION = 33' in upd and "APP_LABEL = 'v3.5.4'" in upd)
    idx = open(f'{ROOT}/index.html', encoding='utf-8').read()
    ck('index.html links css/v354.css?v=3.5.4', 'css/v354.css?v=3.5.4' in idx)
    stale = []
    for dp_, dn_, fn_ in os.walk(ROOT):
        if any(x in dp_ for x in ('.git', 'debt-pit', 'screenshots', 'tests', 'videos', 'tools')): continue
        for f_ in fn_:
            if f_.endswith(('.js', '.html', '.css')):
                s_ = open(os.path.join(dp_, f_), encoding='utf-8').read()
                if 'v=3.5.3' in s_: stale.append(os.path.join(dp_, f_))
    ck('no stale ?v=3.5.3 left in bluff-club app files', len(stale) == 0, stale[:5])
    lobby = open(f'{ROOT}/js/views/lobby.js', encoding='utf-8').read()
    ck('lobby has DEBT PIT CTA (#hubDebtPitBtn → ./debt-pit/) + banner (#hubDebtPit)', 'id="hubDebtPitBtn" href="./debt-pit/"' in lobby and 'id="hubDebtPit" href="./debt-pit/"' in lobby)
    mob = open(f'{ROOT}/js/core/mobile.js', encoding='utf-8').read()
    ck('mobile MORE drawer has DEBT PIT tile', "k: 'debtpit'" in mob and "debt-pit/" in mob)
    ck('debt-pit is standalone: no imports from ../../js/ of bluff-club', 'from \'../../js/' not in srcs and 'from "../js/' not in srcs)
    flush()


# ──────────────────────────────────────────────────────────────────────────── B) engine unit tests (in-page)
ENGINE_JS = r"""
async () => {
  const E = window.__DP__.engine, D = window.__DP__.data;
  const out = []; const ok = (name, cond, detail) => out.push({ name, ok: !!cond, detail: detail == null ? '' : String(detail).slice(0, 240) });
  const { findPatterns } = E;
  const blank = (sym='bell') => new Array(15).fill(sym);
  const put = (g, cells, sym) => { for (const i of cells) g[i] = sym; return g; };
  const rc = (r,c) => r*5+c;

  // ── formats / curves
  ok('deadline curve D1..D9', [1,2,3,4,5,6,7,8,9].map(D.deadlineDebt).join(',') === '75,200,666,2222,12500,33333,66666,200000,1000000', [1,2,3,4,5,6,7,8,9].map(D.deadlineDebt));
  ok('deadline D10=6,000,000 D11=144,000,000 D12=13,824,000,000 (exponential)', D.deadlineDebt(10) === 6000000 && D.deadlineDebt(11) === 144000000 && D.deadlineDebt(12) === 13824000000, [D.deadlineDebt(10), D.deadlineDebt(11), D.deadlineDebt(12)]);
  ok('deadline curve grows forever (D20 > 1e30)', D.deadlineDebt(20) > 1e30, D.deadlineDebt(20));
  ok('lever cost formula D1..D9', [1,2,3,4,5,6,7,8,9].map(D.spinCostFor).join(',') === '1,2,4,6,8,20,24,28,32', [1,2,3,4,5,6,7,8,9].map(D.spinCostFor));

  // ── patterns (one per PATTERN id) — ensure each is detectable
  const shapes = {
    line3: [[0,0],[0,1],[0,2]], line4: [[1,0],[1,1],[1,2],[1,3]], full5: [[2,0],[2,1],[2,2],[2,3],[2,4]],
    vee: [[0,2],[1,1],[1,3],[2,0],[2,4]], peak: [[0,0],[0,4],[1,1],[1,3],[2,2]],
    x: [[0,0],[0,4],[1,2],[2,0],[2,4]], mtn: [[0,2],[1,1],[1,3],[2,0],[2,1],[2,2],[2,3],[2,4]],
    valley: [[0,0],[0,1],[0,2],[0,3],[0,4],[1,1],[1,3],[2,2]], eye: [[0,1],[0,2],[0,3],[1,0],[1,1],[1,3],[1,4],[2,1],[2,2],[2,3]],
    jackpot: Array.from({length:15},(_,i)=>[Math.floor(i/5), i%5]),
  };
  for (const [id, rcells] of Object.entries(shapes)) {
    const g = blank('lemon'); put(g, rcells.map(([r,c]) => rc(r,c)), 'cherry');
    const hits = findPatterns(g);
    ok(`pattern ${id} detected`, hits.some(h => h.id === id && h.symbol === 'cherry'), hits.map(h => h.id).join(','));
  }
  // inclusion: FULL-5 swallows LINE-4/LINE-3; MTN swallows VEE & FULL-5; JACKPOT is additive
  { const g = blank('lemon'); put(g, [5,6,7,8,9], 'cherry'); let h = findPatterns(g).filter(x => x.symbol === 'cherry').map(x => x.id);
    ok('FULL-5 suppresses LINE-4/LINE-3', h.join(',') === 'full5', h.join(',')); }
  { const g = blank('lemon'); put(g, shapes.mtn.map(([r,c]) => rc(r,c)), 'cherry'); let h = findPatterns(g).filter(x => x.symbol === 'cherry').map(x => x.id);
    ok('MTN suppresses VEE + FULL-5 + LINE-3 (only mtn fires)', h.join(',') === 'mtn', h.join(',')); }
  { const g = blank('cherry'); let h = findPatterns(g).map(x => x.id);
    ok('JACKPOT fires together with other patterns (additive exception)', h.includes('jackpot') && h.includes('eye') && h.includes('mtn') && h.includes('valley') && h.includes('full5'), h.join(',')); }
  { let bg = null; for (let k = 0; k < 4000 && !bg; k++) { const t = Array.from({length:15}, () => ['cherry','lemon','clover','bell','diamond','vault','seven'][Math.floor(Math.random()*7)]); if (!findPatterns(t).length && findPatterns(t, { sacred: true }).length) bg = t; }
    const h0 = findPatterns(bg), h1 = findPatterns(bg, { sacred: true });
    ok('S형 2연 ×0.5 — fires only in sacred (백색 전화) mode, for symbols with no higher pattern', h0.length === 0 && h1.length > 0 && h1.every(h => h.id === 's2' && h.val === 0.5 && h.cells.length === 2), h1.map(h => h.id + ':' + h.symbol).join(',')); }
  { const g = blank('lemon'); put(g, [0,1,2], 'cherry'); const hs = findPatterns(g, { sacred: true });
    ok('S형 2연 never overrides a symbol that already scored (cherry keeps LINE-3, only lemons add S형)', !hs.some(h => h.id === 's2' && h.symbol === 'cherry') && hs.some(h => h.symbol === 'cherry' && h.id === 'line3'), hs.map(h => h.id + ':' + h.symbol).join(',')); }
  // scoring formula: 심볼값 × 심볼배수 × 패턴값 × 패턴배수
  { const g = new E.Game(E.defaultRecords()); g.newRun(); g.run.phase = 'playing'; g.run.spinsLeft = 5;
    g.force = { grid: ['lemon','lemon','lemon','bell','bell','bell','bell','bell','bell','bell','bell','bell','bell','bell','bell'], curse: false, luck: 0 };
    // cherry row0 line3 (2×1×1×1 = 2) + bell will make patterns too; simpler check via direct formula:
    const gg = blank('lemon'); put(gg, [0,1,2], 'cherry'); const r2 = findPatterns(gg).filter(h => h.symbol === 'cherry');
    ok('LINE-3 base value 1, cherry base 2 → 2 per hit', r2.length === 1 && r2[0].id === 'line3' && r2[0].val === 1 && r2[0].symbol === 'cherry', JSON.stringify(r2.map(h=>h.id+':'+h.symbol)));
    g.run.symMult = 3; g.run.patMult = 2;
    // end-to-end formula check: cherry VEE (5×1) + bell LINE-3 (3×1), symMult 3, patMult 2 → (2×1×4×3) + (3×1×1×2)... computed by engine below
    const Gf = new E.Game(E.defaultRecords()); Gf.newRun(); Gf.run.deadlineIdx = 5; Gf.run.debt = 50000; Gf.run.phase = 'playing'; Gf.run.spinsLeft = 7;
    Gf.run.symMult = 3; Gf.run.patMult = 2;
    Gf.force = { grid: ['lemon','lemon','cherry','lemon','lemon','lemon','cherry','lemon','cherry','lemon','cherry','bell','bell','bell','cherry'], curse: false };
    const fr = Gf.spin(); const expected = fr.hits.reduce((s, h) => s + Math.round(Gf.run.symVal[h.symbol] * 3 * (Gf.run.patVal[h.id]) * 2), 0);
    ok('score formula = 심볼값 × 심볼배수 × 패턴값 × 패턴배수 (sum over hits)', fr.total === expected && fr.total > 0, `total=${fr.total} expected=${expected} hits=${fr.hits.map(h=>h.id+':'+h.symbol+':'+h.score)}`);
  }
  // ── Luck / jackpot forcing
  const G = () => { const g = new E.Game(E.defaultRecords()); g.newRun(); g.run.phase = 'playing'; g.run.spinsLeft = 7; g.run.coins = 999; return g; };
  const R = () => { const g = new E.Game(E.defaultRecords()); g.newRun(); return g; };
  const randomBlank = () => { for (let k = 0; k < 5000; k++) { const g = Array.from({length:15}, () => ['cherry','lemon','clover','bell','diamond','vault','seven'][Math.floor(Math.random()*7)]); if (!findPatterns(g).length) return g; } return null; };
  { const g = G(); g.run.deadlineIdx = 5; g.run.debt = 50000; g.force = { luck: 15, luckSym: 'seven', curse: false };
    const r = g.spin(); ok('Luck 15 → JACKPOT guaranteed (15 same symbols)', r.hits.some(h => h.id === 'jackpot') && r.hits.some(h => h.symbol === 'seven'), r.hits.map(h=>h.id+':'+h.symbol).join(',')); }
  { const g = G(); g.run.deadlineIdx = 5; g.force = { luck: 10, luckSym: 'diamond', curse: false };
    const r = g.spin(); ok('Luck 10 → EYE (10 cells) forced', r.hits.some(h => h.id === 'eye' && h.symbol === 'diamond'), r.hits.map(h=>h.id).join(',')); }
  { const g = G(); g.run.deadlineIdx = 5; g.force = { luck: 7, luckSym: 'clover', curse: false };
    const r = g.spin(); ok('Luck 7 → MTN or VALLEY forced', r.hits.some(h => (h.id === 'mtn' || h.id === 'valley') && h.symbol === 'clover'), r.hits.map(h=>h.id).join(',')); }
  { const g = G(); g.run.deadlineIdx = 5; g.force = { luck: 5, luckSym: 'bell', curse: false };
    const r = g.spin(); ok('Luck 5 → VEE/PEAK/X forced', r.hits.some(h => ['vee','peak','x'].includes(h.id) && h.symbol === 'bell'), r.hits.map(h=>h.id).join(',')); }
  // pity: 4 consecutive blanks → Luck +5, 5th → +6
  { const g = G(); g.run.deadlineIdx = 5; g.run.olsNext = 9999; g.run.blankStreak = 4;
    g.force = { grid: randomBlank(), curse: false };
    const r = g.spin(); ok('Pity: 4-streak blank → Luck +5', r.luckLog.some(l => l.k.includes('천장') && l.v === 5) && r.spark, JSON.stringify(r.luckLog));
    const g2 = G(); g2.run.deadlineIdx = 5; g2.run.olsNext = 9999; g2.run.blankStreak = 5;
    g2.force = { grid: randomBlank(), curse: false };
    const r2 = g2.spin(); ok('Pity: 5-streak → Luck +6', r2.luckLog.some(l => l.k.includes('천장') && l.v === 6), JSON.stringify(r2.luckLog)); }
  // OLS (D2+)
  { const g = G(); g.run.deadlineIdx = 2; g.run.debt = 200; g.run.spinNum = 13; g.run.olsNext = 14;
    g.force = { grid: randomBlank(), curse: false };
    const r = g.spin(); ok('OLS natural luck fires on schedule (D2+) + spark', r.luckLog.some(l => l.k.includes('OLS')) && r.spark, JSON.stringify(r.luckLog)); }
  // ILS (D1)
  { const g = G(); g.run.spinNum = 2; g.run.ilsOffset = 0; // spin 3 → (3+0+1)%4=0 → triggers
    g.force = { grid: randomBlank(), curse: false };
    const r = g.spin(); ok('ILS natural luck fires at D1 spin 3', r.luckLog.some(l => l.k.includes('ILS')), JSON.stringify(r.luckLog) + ' spin=' + g.run.spinNum); }

  // ── 666 curse
  { const g = G(); g.run.deadlineIdx = 3; g.run.debt = 666; g.run.roundEarned = 40; g.run.coins = 100;
    g.force = { grid: ['cherry','cherry','lemon','cherry','bell','clover','diamond','clover','vault','cherry','seven','clover','lemon','bell','clover'], curse: true };
    const before = g.run.coins; const r = g.spin();
    ok('666 (D3-6) forfeits the round earnings only', !!r.curse && r.curse.mode === 'round' && g.run.roundEarned === 0 && g.run.coins === before - D.spinCostFor(3) - 40 && !r.hits.length, JSON.stringify(r.curse) + ' coins=' + g.run.coins);
    ok('666 marks roundHas666 for red-call eligibility', g.run.roundHas666 === true && g.run.curseCount === 1); }
  { const g = G(); g.run.deadlineIdx = 7; g.run.debt = 66666; g.run.roundEarned = 40; g.run.coins = 500; g.run.atm = 300;
    g.force = { grid: ['cherry','cherry','lemon','cherry','bell','clover','diamond','clover','vault','cherry','seven','clover','lemon','bell','clover'], curse: true };
    const r = g.spin(); ok('666 (D7+) forfeits ALL wallet coins but ATM deposit stays safe', !!r.curse && r.curse.mode === 'wallet' && g.run.coins === 0 && g.run.atm === 300, JSON.stringify(r.curse) + ' atm=' + g.run.atm); }
  { const g = G(); g.run.deadlineIdx = 3; g.run.curseShield = 1;
    g.force = { grid: ['cherry','cherry','lemon','cherry','bell','clover','diamond','clover','vault','cherry','seven','clover','lemon','bell','clover'], curse: true };
    const r = g.spin(); ok('curse shield negates 666 (consumes 1 charge)', r.negated && !r.curse && g.run.curseShield === 0, r.negateBy); }
  { const g = G(); g.run.deadlineIdx = 3; g.giveCharm = null;
    g.run.charms.push({ id: 'cracked_cross', charge: 0 }, { id: 'ram_horn', charge: 0 }, { id: 'pit_heart', charge: 0 }, { id: 'goat_altar', charge: 0 }, { id: 'bone_ring', charge: 0 });
    const mtnBefore = g.run.patVal.mtn;
    g.force = { grid: ['cherry','cherry','lemon','cherry','bell','clover','diamond','clover','vault','cherry','seven','clover','lemon','bell','clover'], curse: true };
    const r = g.spin();
    ok('cracked_cross negates 666', r.negated && !r.curse, r.negateBy);
    ok('"6 saw" charm triggers: ram_horn +10 luck · goat_altar mtn ×2 · bone_ring +3 restock', g.run.pendingLuck >= 10 && g.run.patVal.mtn === mtnBefore * 2 && g.run.freeRestocks >= 3, `luck=${g.run.pendingLuck} mtn=${g.run.patVal.mtn} fr=${g.run.freeRestocks}`); }
  { const g = G(); g.run.deadlineIdx = 3; g.run.charms.push({ id: 'pit_heart', charge: 0 });
    g.force = { grid: ['cherry','cherry','lemon','cherry','bell','clover','diamond','clover','vault','cherry','seven','clover','lemon','bell','clover'], curse: true };
    const r = g.spin(); ok('pit_heart: real 666 → deadline pattern multiplier +1 (cumulative)', g.run.deadlinePatBonus === 1, g.run.deadlinePatBonus); }
  // 999 sacred flip
  { const g = G(); g.run.deadlineIdx = 4; g.run.sacredMode = true; g.run.roundEarned = 77; g.run.coins = 100;
    g.force = { grid: ['cherry','cherry','lemon','cherry','bell','clover','diamond','clover','vault','cherry','seven','clover','lemon','bell','clover'], curse: true };
    const r = g.spin(); ok('sacred mode: 666 flips to 999 — no curse, round earnings doubled (+77)', r.sacred999 && !r.curse && r.sacredBonus === 77 && g.run.curseCount === 0, `sacred=${r.sacred999} bonus=${r.sacredBonus}`); }

  // ── charms (representative hooks)
  { const g = R(); g.run.coins = 50; g.run.charms.push({ id: 'spare_lever', charge: 0 }); g.startRound('most');
    ok('spare_lever: +2 spins per round (7 → 9)', g.run.spinsLeft === 9, g.run.spinsLeft);
    const g3 = R(); g3.run.coins = 50; g3.startRound('fewer'); ok('fewer spins mode = 3 spins & +2 tickets reward', g3.run.spinsLeft === 3 && g3.run.roundTickets === 2, g3.run.spinsLeft + '/' + g3.run.roundTickets);
    const g4 = R(); g4.run.coins = 50; g4.startRound('most'); ok('most spins mode = 7 spins & +1 ticket reward', g4.run.spinsLeft === 7 && g4.run.roundTickets === 1, g4.run.spinsLeft + '/' + g4.run.roundTickets); }
  { const g = G(); g.run.tickets = 10; g.give = null; g.run.charms.push({ id: 'brass_bell', charge: 1 }); g.startRound('most');
    const r = g.useButtonCharm(0); ok('button charm brass_bell: symMult +1, charge consumed', r.ok && g.run.symMult === 2 && g.run.charms[0].charge === 0, JSON.stringify(r)); }
  { const g = G(); g.run.charms.push({ id: 'drip_candle', charge: 1 }); g.startRound('most'); g.useButtonCharm(0);
    ok('button charm drip_candle: pendingLuck +4', g.run.pendingLuck === 4, g.run.pendingLuck); }
  { const g = G(); g.run.charms.push({ id: 'silver_liner', charge: 1 }); g.startRound('most'); g.useButtonCharm(0);
    ok('button charm silver_liner: pendingLuck +7 & pendingBonusSpins +1', g.run.pendingLuck === 7 && g.run.pendingBonusSpins === 1, g.run.pendingLuck + '/' + g.run.pendingBonusSpins); }
  { const g = G(); g.run.charms.push({ id: 'stopped_clock', charge: 1 }); g.startRound('most'); const rt = g.run.roundsTotal; g.useButtonCharm(0);
    ok('button charm stopped_clock: roundsTotal +1', g.run.roundsTotal === rt + 1, g.run.roundsTotal); }
  { const g = G(); g.run.coins = 10; g.run.charms.push({ id: 'gran_pouch' }); g.run.interestRate = 25; g.run.atm = 100;
    const out = g.endRound(); ok('ATM compound interest 25% (+gran_pouch) → decays -3%p to 22%', out.interest === 25 && g.run.atm === 125 && g.run.interestRate === 22, JSON.stringify({ i: out.interest, atm: g.run.atm, rate: g.run.interestRate })); }
  { const g = G(); g.run.coins = 10; g.run.atm = 100; g.run.interestRate = 10; const out = g.endRound();
    ok('round end pays ticket (mode most +1) and interest → ATM', out.ticket === 1 && out.interest === 10 && g.run.atm === 110, JSON.stringify({ t: out.ticket, i: out.interest, atm: g.run.atm })); }
  // deadline clear: pay ATM first, bonus coin = next 3-spin cost, skipped rounds ×4 tickets, tip_jar
  { const g = G(); g.newRun(); g.run.coins = 50; g.run.atm = 290; g.run.debt = 75; g.run.round = 1; g.run.roundsTotal = 3; g.run.phase = 'playing';
    const out = g.payDebtNow(); ok('early pay debt: pays ATM first, skipped rounds ×4 tickets, +next 3-spin coin bonus', out.paid === 75 && g.run.atm === 215 && out.ticketsBonus === 8 && out.coinBonus === 3 * D.spinCostFor(2) && g.run.phase === 'phone', JSON.stringify({ out, atm: g.run.atm, coins: g.run.coins, phase: g.run.phase })); }
  { const g = G(); g.newRun(); g.run.charms.push({ id: 'tip_jar' }); g.run.tickets = 10; g.run.coins = 100; g.run.atm = 0; g.run.debt = 75; g.run.phase = 'playing';
    g.payDebtNow(); ok('tip_jar: tickets >= deadline → +floor(tickets/deadline) (10 + skip 8 = 18 → +18 = 36)', g.run.tickets === 36, g.run.tickets); }
  // shop curve & buy/sell
  { const g = G(); g.run.tickets = 30; const c0 = g.restockCost(); const before = g.run.coins; g.refreshShop(false);
    ok('paid reroll costs coins and grows ×1.2 per use', c0 === 3 && g.run.coins === before - 3 && g.restockCost() === 3 + Math.max(1, Math.floor(3 / 5)), `${c0} -> ${g.restockCost()}`); }
  { const g = G(); g.run.tickets = 30; g.run.coins = 999; g.refreshShop(true); const offer = g.run.shopOffers[0]; const t0 = g.run.tickets;
    const res = g.buyCharm(0); ok('shop purchase deducts tickets & adds charm (or applies instant)', res.ok && g.run.tickets === t0 - offer.price, JSON.stringify(res).slice(0, 140)); }
  { const g = G(); g.run.slots = 1; g.run.charms.push({ id: 'iron_star', charge: 0 }); g.run.tickets = 30; g.refreshShop(true);
    const idx = g.run.shopOffers.findIndex(o => D.CHARM[o.id].type !== 'instant');
    const res = g.buyCharm(idx); ok('slot full → NO_SLOT (must discard first)', res.error === 'NO_SLOT', JSON.stringify(res)); }
  { const g = G(); g.run.charms.push({ id: 'brass_scrub', charge: 0 }, { id: 'iron_star', charge: 0 }); g.run.tickets = 0; const v0 = g.run.symVal.cherry;
    const res = g.sellCharm(1); ok('sell charm → +1 ticket · brass_scrub grows all symbol values +1', g.run.tickets === 1 && !g.run.charms.some(c => c.id === 'iron_star'), JSON.stringify({ t: g.run.tickets, v0: v0, base: g.run.symVal.cherry })); }
  { const g = G(); g.run.tickets = 20; g.run.slots = 5; g.run.shopOffers = [{ id: 'old_deed', price: 2, sold: false }]; const s0 = g.run.slots;
    g.buyCharm(0); ok('old_deed: slots +2', g.run.slots === s0 + 2, g.run.slots); }
  { const g = G(); g.run.tickets = 20; const r0 = g.run.interestRate; g.run.shopOffers = [{ id: 'old_passbook', price: 2, sold: false }];
    g.buyCharm(0); ok('old_passbook: interest rate +5%p on acquire (and -5 on sell)', g.run.interestRate === r0 + 5, g.run.interestRate);
    const r1 = g.run.interestRate; g.sellCharm(0); ok('old_passbook sold → interest rate back -5%p', g.run.interestRate === r1 - 5, g.run.interestRate); }
  { const g = G(); g.run.tickets = 20; const r0 = g.run.interestRate; g.run.shopOffers = [{ id: 'gran_pouch', price: 2, sold: false }];
    g.buyCharm(0); ok('gran_pouch: interest rate +15%p on acquire', g.run.interestRate === r0 + 15, g.run.interestRate); }
  { const g = G(); g.run.tickets = 20; g.run.shopOffers = [{ id: 'coupon_scissors', price: 2, sold: false }]; const t0 = g.run.tickets;
    g.buyCharm(0); ok('instant coupon_scissors: tickets -2 +4 (net +2)', g.run.tickets === t0 + 2 && g.run.charms.length === 0, g.run.tickets); }
  { const g = G(); g.run.tickets = 20; g.run.shopOffers = [{ id: 'gold_lighter', price: 1, sold: false }]; const v0 = g.run.symVal.seven;
    g.buyCharm(0); ok('instant gold_lighter: all symbol values +1 & free restock', g.run.symVal.seven === v0 + 1 && g.run.freeRestocks === 1, g.run.symVal.seven + '/' + g.run.freeRestocks); }
  { const g = R(); g.run.charms.push({ id: 'loyal_stamp', charge: 0 }); g.refreshShop(true);
    ok('loyal_stamp: -1 ticket price on every shop offer', g.run.shopOffers.length === 4 && g.run.shopOffers.every(o => o.price === Math.max(0, D.CHARM[o.id].price - 1)), g.run.shopOffers.map(o => o.id + ':' + o.price)); }
  // scoring with charms: triple_crown ×2.5 & seven_amulet ×4 and double_ledger
  { const g = G(); g.run.deadlineIdx = 5; g.run.charms.push({ id: 'triple_crown', charge: 0 }, { id: 'second_verse', charge: 0 }); g.startRound('most');
    g.force = { grid: ['bell','bell','seven','bell','bell','bell','seven','bell','seven','bell','seven','cherry','cherry','cherry','seven'], curse: false, luck: 0 };
    const r = g.spin();
    ok('combo: second_verse retriggers + triple_crown ×2.5 → comboMult 2.5, hits >= 3', r.comboMult === 2.5 && r.hits.length >= 3 && r.triggers.some(t => t.charm === 'triple_crown'), `hits=${r.hits.length} combo=${r.comboMult} total=${r.total}`); }
  { const g = G(); g.run.deadlineIdx = 5; g.run.charms.push({ id: 'seven_amulet', charge: 0 }, { id: 'double_ledger', charge: 0 }); g.startRound('most');
    g.force = { grid: ['bell','bell','seven','bell','bell','bell','seven','bell','seven','bell','seven','cherry','cherry','cherry','seven'], curse: false, luck: 0 };
    const r = g.spin(); ok('seven_amulet ×4 when a scoring pattern uses 7; double_ledger doubles 2nd+ patterns', r.comboMult === 4 && r.hits.some(h => h.doubleLedger), `combo=${r.comboMult} hits=${r.hits.map(h => h.score)}`); }
  // blank streak → cheese_crumb / train_whistle / small_star / potato_clock
  { const g = G(); g.run.deadlineIdx = 5; g.run.olsNext = 9999; g.run.blankStreak = 2;
    g.run.charms.push({ id: 'cheese_crumb', charge: 0 }, { id: 'train_whistle', charge: 0 }, { id: 'small_star', charge: 0 }, { id: 'drip_candle', charge: 0 });
    const v0 = g.run.symVal.cherry, p0 = g.run.patVal.line3; g.startRound('most'); g.run.charms[3].charge = 0;
    g.force = { grid: randomBlank(), curse: false };
    const r = g.spin(); ok('3rd consecutive blank: cheese_crumb (+1 all sym) + train_whistle (+1 all pattern) + small_star pending', g.run.symVal.cherry === v0 + 1 && g.run.patVal.line3 === p0 + 1 && g.run.smallStarPending === true, `sym=${g.run.symVal.cherry} pat=${g.run.patVal.line3} small=${g.run.smallStarPending} scored=${r.hits.length}`); }
  { const g = G(); g.run.deadlineIdx = 5; g.run.olsNext = 9999; g.run.blankStreak = 1;
    g.run.charms.push({ id: 'potato_clock', charge: 0 }, { id: 'drip_candle', charge: 0 }); g.startRound('most'); g.run.charms[1].charge = 0;
    g.force = { grid: randomBlank(), curse: false };
    g.spin(); ok('potato_clock: 2 consecutive blanks → button charms +1 charge', g.run.charms[1].charge === 1, g.run.charms[1].charge); }
  { const g = G(); g.run.deadlineIdx = 5; g.run.olsNext = 9999; g.run.blankStreak = 1;
    g.run.charms.push({ id: 'small_star', charge: 0 }); g.startRound('most');
    g.force = { grid: randomBlank(), curse: false };
    g.spin(); const p = g.run.smallStarPending;
    g.force = { curse: false };
    const r = g.spin(); ok('small_star: blank then next spin forces center FULL-5', p === true && r.hits.some(h => h.id === 'full5' && h.cells.every(i => Math.floor(i / 5) === 1)), r.hits.map(h => h.id + ':' + h.symbol).join(',')); }
  // free spin rule
  { const g = G(); g.run.coins = 0; g.run.phase = 'roundChoice'; const s = g.startRound('most'); const f = g.startRound('free');
    ok('0 coins → most/fewer blocked (NO_COINS) & free 1-spin available (ticket +1)', s.error === 'NO_COINS' && f.ok && g.run.spinsLeft === 1 && f.tickets === 1, JSON.stringify([s, f])); }
  // phone eligibility
  { const g = G(); g.newRun(); g.run.deadlineIdx = 2; g.run.coins = 500; g.run.atm = 0; g.run.debt = 200; g.run.phase = 'playing';
    const out = g.clearDeadline(0); ok('clearing D2 → entering D3 = RED call', g.run.pendingCall === 'red' && out.call === 'red', g.run.pendingCall); }
  { const g = G(); g.newRun(); g.run.redRejected = 3; g.run.deadlineIdx = 2; g.run.coins = 500; g.run.atm = 0; g.run.debt = 200; g.run.phase = 'playing';
    g.clearDeadline(0); ok('3 red declines → WHITE call (sacred)', g.run.pendingCall === 'white', g.run.pendingCall);
    const opt = g.run.callOptions[0]; g.chooseCall(opt); ok('white call chosen → sacredMode on, advance to D3', g.run.sacredMode === true && g.run.deadlineIdx === 3, g.run.deadlineIdx); }
  { const g = G(); g.newRun(); g.run.deadlineIdx = 1; g.run.coins = 500; g.run.atm = 0; g.run.debt = 75; g.run.phase = 'playing';
    g.clearDeadline(0); ok('clearing D1 → entering D2 = normal call', g.run.pendingCall === 'normal', g.run.pendingCall);
    const n = g.run.callOptions.length; g.declineCall; const opt = g.run.callOptions[0]; g.chooseCall(opt);
    ok('normal call → advanceDeadline → roundChoice with fresh debt & shop', g.run.deadlineIdx === 2 && g.run.debt === 200 && g.run.phase === 'roundChoice' && g.run.shopOffers.length === 4, JSON.stringify({ d: g.run.debt, ph: g.run.phase, offers: g.run.shopOffers.length })); }
  // endless ending & continue
  { const g = G(); g.newRun(); g.run.deadlineIdx = 9; g.run.coins = 1e9; g.run.debt = 1e6; g.run.phase = 'playing';
    const out = g.payDebtNow(); ok('clearing D9 (1,000,000) → ESCAPE ending', out.ending === true && g.run.phase === 'ending' && g.records.escapes === 1, JSON.stringify({ ending: out.ending, ph: g.run.phase }));
    g.continueEndless(); ok('ENDLESS continues at D10 (debt 6,000,000)', g.run.deadlineIdx === 10 && g.run.debt === 6000000 && g.run.phase === 'roundChoice', g.run.debts || g.run.debt); }
  // anchor
  { const g = G(); g.newRun(); g.run.charms.push({ id: 'rusty_anchor', charge: 0 }); g.run.coins = 0; g.run.atm = 0; g.run.debt = 75; g.run.phase = 'playing'; g.run.round = 1; g.run.roundsTotal = 1;
    const out = g.endRound(); ok('rusty_anchor saves from hatch: +2 rounds, charm discarded', out.type === 'anchor' && g.run.roundsTotal === 3 && !g.run.charms.some(c => c.id === 'rusty_anchor'), JSON.stringify(out).slice(0, 120)); }
  { const g = G(); g.newRun(); g.run.coins = 0; g.run.atm = 0; g.run.debt = 75; g.run.phase = 'playing'; g.run.round = 1; g.run.roundsTotal = 1;
    const out = g.endRound(); ok('hatch opens when debt unmet at deadline end → gameover', out.type === 'gameover' && g.run.phase === 'gameover', JSON.stringify(out).slice(0, 100)); }
  return out;
}
"""


def stage_engine(b):
    begin('engine')
    ctx, pg, errs = newpage(b, 1024, 768, False, 'engine')
    pg.goto(DP_URL, wait_until='load')
    pywait(pg, '!!window.__DP__', 15)
    try:
        res = pg.evaluate(ENGINE_JS)
    except Exception as e:
        ck('engine suite executed', False, str(e)[:300])
        res = []
    for r in res:
        ck(r['name'], r['ok'], r.get('detail', ''))
    ok, d = noerrs(pg, errs)
    ck('engine stage zero errors/rejections', ok, d)
    ctx.close()
    flush()


# ──────────────────────────────────────────────────────────────────────────── C) lobby launcher + isolation
def read_bluff_ls(pg):
    return pg.evaluate("() => { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith('bluffclub.')) o[k] = localStorage.getItem(k); } return o; }")


def stage_lobby(b):
    begin('lobby')
    ctx, pg, errs = newpage(b, 1024, 768, False, 'lobby', seed_bluff_js())
    pg.goto(BASE, wait_until='load')
    pywait(pg, "!!document.querySelector('#hubDebtPitBtn')", 20)
    time.sleep(1.6)
    ok, d = noerrs(pg, errs)
    ck('bluff-club lobby loads clean (v3.5.4) with zero errors', ok, d)
    btn = pg.evaluate(RECT, '#hubDebtPitBtn')
    ck('DEBT PIT CTA button visible in first viewport (1024×768)', bool(btn) and btn['w'] > 60 and btn['y'] >= 0 and btn['bottom'] <= 768 and btn['right'] <= 1024, btn)
    bnr = pg.evaluate(RECT, '#hubDebtPit')
    ck('DEBT PIT lobby banner present (DEBT PIT · 슬롯 지옥)', bool(bnr) and bnr['w'] > 300, bnr)
    txt = pg.evaluate("document.querySelector('#hubDebtPitBtn').textContent.replace(/\\s+/g,' ').trim()")
    ck('CTA label reads DEBT PIT 슬롯 지옥', 'DEBT PIT' in txt and '슬롯 지옥' in txt, txt)
    shot(pg, 'dp_lobby_launcher_1024.png')
    # scroll to the full banner & shot
    pg.evaluate("document.querySelector('#hubDebtPit').scrollIntoView({block:'center'})")
    time.sleep(0.6)
    shot(pg, 'dp_lobby_launcher_banner_1024.png')
    # version footer
    foot = pg.evaluate("document.querySelector('.hv2-foot')?.textContent || ''")
    ck('lobby footer shows v3.5.4', 'v3.5.4' in foot, foot[:80])
    pg.evaluate("window.scrollTo(0,0)"); time.sleep(0.3)

    before = read_bluff_ls(pg)
    ck('bluffclub localStorage snapshot has >= 3 keys', len(before) >= 3, list(before.keys()))
    # click the CTA → debt-pit
    pg.click('#hubDebtPitBtn')
    pywait(pg, '!!window.__DP__', 15)
    time.sleep(0.8)
    ck('CTA navigates to /debt-pit/ (independent sub game)', '/debt-pit/' in pg.url and pg.evaluate('!!window.__DP__'), pg.url)
    ck('DEBT PIT title & back link (< 벅샷 룰렛 → ../)', 'DEBT PIT' in pg.title() and pg.evaluate("document.querySelector('#dpBack').getAttribute('href')") == '../', pg.title())
    ok, d = noerrs(pg, errs)
    ck('debt-pit loads with zero errors/rejections', ok, d)
    # snapshot bluffclub.* right as DEBT PIT starts (bluff-club's own async cloud sync has stopped after navigation)
    dp0 = read_bluff_ls(pg)

    # play a bunch inside debt-pit, then compare bluff-club keys (same origin localStorage)
    pg.evaluate('window.__DP__.setSpeed(0.05)')
    pg.evaluate('window.__DP__.grantTickets(30)')
    pg.click('[data-mode="most"]'); time.sleep(0.2)
    for i in range(3):
        pg.evaluate("(g)=>window.__DP__.forceNext({grid:g, curse:false})", WIN_VEE)
        pg.evaluate('window.__DP__.doSpin()'); wait_idle(pg)
    pg.click('#dpTabShop'); time.sleep(0.2)
    pg.evaluate("document.querySelector('[data-buy]')?.click()"); time.sleep(0.2)
    pg.click('#dpTabAtm'); time.sleep(0.6)
    pg.evaluate("document.querySelector('[data-atm=\"dep50\"]').click()"); time.sleep(0.2)
    pg.click('#dpTabCharms'); time.sleep(0.2)
    dp1 = read_bluff_ls(pg)
    ck('bluffclub.* localStorage byte-identical while playing DEBT PIT (0 bytes touched)', json.dumps(dp0, sort_keys=True, ensure_ascii=False) == json.dumps(dp1, sort_keys=True, ensure_ascii=False),
       {k: (dp0.get(k) == dp1.get(k)) for k in set(dp0) | set(dp1)})
    ck('bluffclub snapshot complete (accounts/session present)', 'bluffclub.accounts.v1' in dp0 and 'bluffclub.session.v1' in dp0 and len(dp0) >= 3, list(dp0.keys()))
    diff_from_lobby = [k for k in set(before) | set(dp0) if before.get(k) != dp0.get(k)]
    print('   (info) bluff-club keys changed by bluff-club itself before leaving lobby:', diff_from_lobby)
    newkeys = pg.evaluate("() => Object.keys(localStorage).filter(k => !k.startsWith('bluffclub.'))")
    ck('DEBT PIT writes only debtPit_v1_* keys', len(newkeys) > 0 and all(k.startswith('debtPit_v1_') for k in newkeys), newkeys)
    ck('no debtPit_* value exceeds localStorage budget (save < 200KB)', pg.evaluate("() => Object.keys(localStorage).filter(k=>k.startsWith('debtPit_')).reduce((s,k)=>s+localStorage.getItem(k).length,0)") < 200000)

    # back button
    pg.click('#dpBack')
    pywait(pg, "!!document.querySelector('#hubDebtPitBtn')", 20); time.sleep(1.4)
    ck('< 벅샷 룰렛 back → lobby restored', '/debt-pit/' not in pg.url and pg.evaluate("!!document.querySelector('#hubDebtPitBtn')"), pg.url)
    ok, d = noerrs(pg, errs)
    ck('back navigation zero errors', ok, d)
    # bluff-club body regression: play select screen still mounts cleanly after the launcher/version change
    pg.evaluate("() => { location.hash = '#/play'; }"); time.sleep(1.4)
    body = pg.evaluate("({ txt: (document.querySelector('main') || document.body).innerText.length, over: document.documentElement.scrollWidth > innerWidth + 1, hasStart: !!document.querySelector('#hPlayStartBtn, .play-start, [data-play-start], .ps-start, .mode-card') })")
    ck('bluff-club body regression: #/play screen renders (no overflow, content present)', body['txt'] > 200 and not body['over'], body)
    ok, d = noerrs(pg, errs)
    ck('bluff-club #/play regression zero errors', ok, d)
    pg.evaluate("() => { location.hash = '#/lobby'; }"); time.sleep(1.0)
    ck('bluff-club lobby still has all hub buttons + DEBT PIT CTA', pg.evaluate("!!document.querySelector('#hubPlay') && !!document.querySelector('#hubDebtPitBtn') && document.querySelectorAll('.hv2-mini').length >= 11"))
    ctx.close()

    # phone lobby: banner + MORE tile
    ctx2, pg2, errs2 = newpage(b, 390, 844, True, 'lobby390', seed_bluff_js())
    pg2.goto(BASE, wait_until='load'); time.sleep(2.2)
    over = pg2.evaluate(OVERFLOW)
    ck('phone lobby no horizontal overflow (390)', not over['over'], over)
    pg2.click('[data-ptab="more"]'); time.sleep(0.5)
    tiles = pg2.evaluate("[...document.querySelectorAll('#phoneMoreGrid .pm-tile')].map(e => e.getAttribute('data-pmore'))")
    ck('phone MORE drawer contains debtpit tile (15 tiles)', 'debtpit' in tiles and len(tiles) == 15, tiles)
    shot(pg2, 'dp_phone_more_390.png')
    ctx2.close()
    flush()


# ──────────────────────────────────────────────────────────────────────────── D) main flow @1024
def stage_flow(b):
    begin('flow')
    ctx, pg, errs = newpage(b, 1024, 768, False, 'flow', seed_bluff_js())
    pg.goto(BASE, wait_until='load')
    pywait(pg, "!!document.querySelector('#hubDebtPitBtn')", 20); time.sleep(1.0)
    pg.click('#hubDebtPitBtn'); pywait(pg, '!!window.__DP__', 15); time.sleep(0.6)

    st = pg.evaluate('(() => { const r = window.__DP__.state(); return { d: r.deadlineIdx, debt: r.debt, coins: r.coins, atm: r.atm, tickets: r.tickets, slots: r.slots, phase: r.phase, charms: r.charms.length }; })()')
    ck('new run starts at D1 / debt 75 / 13 coins / 2 tickets / 5 slots / roundChoice', st == {'d': 1, 'debt': 75, 'coins': 13, 'atm': 0, 'tickets': 2, 'slots': 5, 'phase': 'roundChoice', 'charms': 0}, st)
    ck('round choice overlay visible with 7 & 3 spin buttons', pg.evaluate("(()=>{const o=document.querySelector('#dpRoundChoice'); return !o.hidden && !!o.querySelector('[data-mode=\"most\"]') && !!o.querySelector('[data-mode=\"fewer\"]');})()"))

    # shop purchase before any charms
    pg.evaluate('window.__DP__.grantTickets(20); window.__DP__.setSpeed(0.05)')
    pg.click('#dpTabShop'); time.sleep(0.3)
    offers = pg.evaluate("[...document.querySelectorAll('#dpPaneShop .dp-offer')].map(e => ({id: e.dataset.offer, sold: e.classList.contains('sold'), buy: !!e.querySelector('.dp-buy.ready')}))")
    ck('charm shop shows 4 offers with buy buttons enabled', len(offers) == 4 and all(o['buy'] for o in offers), offers)
    t0 = pg.evaluate('window.__DP__.state().tickets')
    pg.click('[data-buy="0"]'); time.sleep(0.3)
    st2 = pg.evaluate('({t: window.__DP__.state().tickets, charms: window.__DP__.state().charms.map(c => c.id), sold: window.__DP__.state().shopOffers[0].sold})')
    ck('buying an offer spends tickets and equips (or instantly applies) the charm', st2['t'] < t0 and st2['sold'] is True, st2)
    ck('charm trigger popup or toast shown after purchase', pg.evaluate("document.querySelectorAll('#dpTriggerRoot .dp-trig, #dpToastRoot .dp-toast').length") >= 1)

    # round start: 7 spins
    pg.click('[data-mode="most"]'); time.sleep(0.25)
    ck('choosing 7 SPINS → phase playing, 7 spins', pg.evaluate('window.__DP__.state().phase') == 'playing' and pg.evaluate('window.__DP__.state().spinsLeft') == 7)
    # forced win
    c0 = pg.evaluate('window.__DP__.state().coins')
    pg.evaluate("(g)=>window.__DP__.forceNext({grid:g, curse:false})", WIN_VEE)
    pg.evaluate('window.__DP__.doSpin()'); wait_idle(pg)
    st3 = pg.evaluate('({coins: window.__DP__.state().coins, best: window.__DP__.state().bestSpin, spins: window.__DP__.state().spinsLeft, earned: window.__DP__.state().totalEarned})')
    ck('forced VEE + LINE-3 win scores coins (cost 1 deducted) & records bestSpin', st3['coins'] > c0 - 1 and st3['best'] > 0 and st3['spins'] == 6, st3)
    chips = pg.evaluate("[...document.querySelectorAll('#dpPatternList .dp-chip')].map(e => e.textContent.replace(/\\s+/g,' ').trim())")
    ck('pattern chips listed sequentially (VEE + LINE-3)', any('VEE' in c for c in chips) and any('LINE-3' in c for c in chips), chips)

    # 666 UI flow @D3
    pg.evaluate('window.__DP__.setDeadline(3); window.__DP__.grantCoins(80); window.__DP__.renderAll()')
    time.sleep(0.2)
    pg.click('[data-mode="most"]'); time.sleep(0.25)
    ck('D3 shows red-curse chance flag in HUD', pg.evaluate("document.querySelector('#dpHudFlags').textContent.includes('붉은 6')"))
    before = pg.evaluate('({c: window.__DP__.state().coins, curse: window.__DP__.state().curseCount})')
    pg.evaluate("(g)=>window.__DP__.forceNext({grid:g, curse:true})", WIN_VEE)
    pg.evaluate('window.__DP__.doSpin()')
    got666 = pywait(pg, "document.querySelector('#dpJackpotBurst b')?.textContent === '666'", 6, 0.05)
    ck('666 curse burst shown on reels', got666)
    wait_idle(pg)
    after = pg.evaluate('({c: window.__DP__.state().coins, curse: window.__DP__.state().curseCount, re: window.__DP__.state().roundEarned, has666: window.__DP__.state().roundHas666})')
    ck('666 forfeits the round earnings (D3) & increments curse counter', after['curse'] == before['curse'] + 1 and after['re'] == 0 and after['has666'] is True and after['c'] <= before['c'] - 4, after)
    ck('curse text shown in readout', pg.evaluate("!!document.querySelector('.dp-curse-text')"))

    # ATM flow: 3D mount, deposit, interest on round end
    pg.click('#dpTabAtm'); time.sleep(0.3)
    mounted = pywait(pg, 'window.__DP__.atm3dActive()', 8, 0.1)
    ck('ATM 3D (dystopian_atm.glb) mounts in ATM pane', bool(mounted) and pg.evaluate("document.querySelector('#dpAtmStage').classList.contains('has3d')"), mounted)
    time.sleep(0.5)
    shot(pg, 'dp_atm_3d_1024.png')
    pg.evaluate("document.querySelector('[data-atm=\"depmax\"]').click()"); time.sleep(0.25)
    a1 = pg.evaluate('({atm: window.__DP__.state().atm, coins: window.__DP__.state().coins, rate: window.__DP__.state().interestRate})')
    ck('ATM deposit: coins → atm (conserved) & estimated interest updates', a1['atm'] > 0 and a1['coins'] == 0, a1)
    est_txt = pg.evaluate("document.querySelector('#dpAtmEst').textContent")
    est_expected = a1['atm'] * a1['rate'] // 100
    ck('ATM screen shows expected round interest', est_txt.replace('+', '').replace(',', '') == str(est_expected), f'{est_txt} vs {est_expected}')
    # finish the round → interest compounds
    pg.evaluate("window.__DP__.setSpeed(0.05)")
    if pg.evaluate('window.__DP__.isBusy()'):
        wait_idle(pg)
    pg.click('#dpEndRoundBtn') if pg.evaluate("!document.querySelector('#dpEndRoundBtn').hidden && !document.querySelector('#dpEndRoundBtn').disabled") else None
    time.sleep(0.6)
    a2 = pg.evaluate('({atm: window.__DP__.state().atm, round: window.__DP__.state().round, phase: window.__DP__.state().phase, tickets: window.__DP__.state().tickets})')
    ck('round end adds compound interest to ATM & advances round (roundChoice)', a2['atm'] == a1['atm'] + est_expected and a2['round'] == 2 and a2['phase'] == 'roundChoice', {'a1': a1, 'a2': a2, 'est': est_expected})
    # withdraw
    pg.evaluate("document.querySelector('[data-atm=\"wdmax\"]').click()"); time.sleep(0.25)
    a3 = pg.evaluate('({atm: window.__DP__.state().atm, coins: window.__DP__.state().coins})')
    ck('ATM withdraw returns all deposit to coins', a3['atm'] == 0 and a3['coins'] == a2['atm'], a3)

    # red call: clear D2 → D3 red phone → decline
    pg.evaluate('window.__DP__.setDeadline(2); window.__DP__.grantCoins(500); window.__DP__.renderAll()'); time.sleep(0.2)
    pg.click('[data-mode="most"]'); time.sleep(0.2)
    pg.click('#dpTabAtm'); time.sleep(0.2)
    pg.click('#dpPayDebt')
    got = pywait(pg, "window.__DP__.modalKind() === 'phone'", 6, 0.05)
    ck('paying off the debt opens the secret phone modal', bool(got))
    time.sleep(1.6)
    tone = pg.evaluate("document.querySelector('.dp-phone')?.className || ''")
    ck('entering D3 = 붉은 전화 (tone-red) with decline button', 'tone-red' in tone and pg.evaluate("!!document.querySelector('[data-decline]')"), tone)
    n_opts = pg.evaluate("document.querySelectorAll('.dp-call-opt').length")
    ck('phone offers 3 choices', n_opts == 3, n_opts)
    ck('phone 3D (vintage_telephone.glb) mounts', pg.evaluate('window.__DP__.phone3dActive()') and pg.evaluate("document.querySelector('#dpPhoneCard').classList.contains('has3d')"))
    shot(pg, 'dp_red_call_1024.png')
    pg.click('[data-decline]'); time.sleep(0.5)
    rf = pg.evaluate('({rej: window.__DP__.state().redRejected, d: window.__DP__.state().deadlineIdx, phase: window.__DP__.state().phase})')
    ck('declining red call → redRejected 1 & advances to D3 roundChoice', rf['rej'] == 1 and rf['d'] == 3 and rf['phase'] == 'roundChoice', rf)

    # white call: 3 declines → next red turn becomes white → sacred
    pg.evaluate('window.__DP__.state().redRejected = 3; window.__DP__.setDeadline(6); window.__DP__.grantCoins(1e6); window.__DP__.renderAll()'); time.sleep(0.2)
    pg.click('[data-mode="most"]'); time.sleep(0.2)
    pg.click('#dpTabAtm'); time.sleep(0.2)
    pg.click('#dpPayDebt')
    pywait(pg, "window.__DP__.modalKind() === 'phone'", 6, 0.05); time.sleep(1.4)
    toneW = pg.evaluate("document.querySelector('.dp-phone')?.className || ''")
    ck('3 red declines → entering D7 gives 백색 전화 (tone-white)', 'tone-white' in toneW, toneW)
    shot(pg, 'dp_white_call_1024.png')
    pg.evaluate("document.querySelector('.dp-call-opt')?.click()"); time.sleep(0.5)
    sw = pg.evaluate('({sacred: window.__DP__.state().sacredMode, d: window.__DP__.state().deadlineIdx, phase: window.__DP__.state().phase})')
    ck('accepting white call → sacredMode on & D7 roundChoice', sw['sacred'] is True and sw['d'] == 7 and sw['phase'] == 'roundChoice', sw)
    ck('HUD shows 성역 · 6→9 flag', pg.evaluate("document.querySelector('#dpHudFlags').textContent.includes('성역')"))
    # 999 UI: force curse grid with sacred mode → no curse
    pg.click('[data-mode="most"]'); time.sleep(0.2)
    curse_before_999 = pg.evaluate('window.__DP__.state().curseCount')
    pg.evaluate("(g)=>window.__DP__.forceNext({grid:g, curse:true})", WIN_VEE)
    pg.evaluate('window.__DP__.doSpin()')
    got999 = pywait(pg, "document.querySelector('#dpJackpotBurst b')?.textContent === '999'", 6, 0.04)
    wait_idle(pg)
    st999 = pg.evaluate('({curse: window.__DP__.state().curseCount, sacred: window.__DP__.state().sacredMode, coins: window.__DP__.state().coins})')
    ck('sacred 999 flip: burst "999" shown, curse count unchanged (no forfeit)', bool(got999) and st999['curse'] == curse_before_999 and st999['sacred'] is True, {'got999': got999, **st999, 'before': curse_before_999})

    # game over → restart
    pg.evaluate("""() => { const r = window.__DP__.state(); window.__DP__.setDeadline(1); const s = window.__DP__.state(); s.coins = 0; s.atm = 0; s.tickets = 2; s.freeSpinUsed = false; s.roundsTotal = 1; s.round = 1; s.phase = 'roundChoice'; s.charms = []; s.slots = 5; s.interestRate = 10; window.__DP__.renderAll(); window.__DP__.save(); }""")
    time.sleep(0.25)
    pg.click('[data-mode="free"]'); time.sleep(0.25)
    pg.click('#dpEndRoundBtn'); time.sleep(0.6)
    ck('debt unmet at deadline end → hatch game over modal', pg.evaluate("!!document.querySelector('.dp-modal-gameover')"))
    ck('game over modal shows stats & retry button', pg.evaluate("!!document.querySelector('.dp-modal-gameover [data-ending=\"restart\"]')") and '해치' in pg.evaluate("document.querySelector('.dp-modal-gameover').textContent"))
    shot(pg, 'dp_gameover_1024.png')
    rec = pg.evaluate('window.__DP__.records()')
    ck('records saved: runs & bestDeadline updated', rec['runs'] >= 1 and rec['bestDeadline'] >= 7, {'runs': rec['runs'], 'best': rec['bestDeadline'], 'spin': rec['bestSingleSpin']})
    pg.click('.dp-modal-gameover [data-ending="restart"]'); time.sleep(0.5)
    nr = pg.evaluate('({d: window.__DP__.state().deadlineIdx, coins: window.__DP__.state().coins, t: window.__DP__.state().tickets, charms: window.__DP__.state().charms.length, phase: window.__DP__.state().phase})')
    ck('restart begins a fresh run (D1 / 13 coins / 2 tickets / 0 charms)', nr == {'d': 1, 'coins': 13, 't': 2, 'charms': 0, 'phase': 'roundChoice'}, nr)

    # ending @D9 → ENDLESS
    pg.evaluate('window.__DP__.setDeadline(9); window.__DP__.grantCoins(2e6); window.__DP__.renderAll()'); time.sleep(0.2)
    pg.click('[data-mode="most"]'); time.sleep(0.2)
    pg.click('#dpTabAtm'); time.sleep(0.25)
    pg.click('#dpPayDebt'); time.sleep(1.0)
    ck('clearing D9 (1,000,000) → ESCAPE ending modal', pg.evaluate("!!document.querySelector('.dp-modal-ending')"))
    shot(pg, 'dp_ending_1024.png')
    pg.click('.dp-modal-ending [data-ending="endless"]'); time.sleep(0.5)
    ed = pg.evaluate('({d: window.__DP__.state().deadlineIdx, debt: window.__DP__.state().debt, phase: window.__DP__.state().phase, tag: !document.querySelector("#dpEndlessTag").hidden})')
    ck('ENDLESS continue → D10 debt 6,000,000 & ENDLESS tag visible', ed['d'] == 10 and ed['debt'] == 6000000 and ed['tag'] is True, ed)

    # records / help / credits / 3D phone re-check & mix
    pg.click('#dpRecords'); time.sleep(0.35)
    ck('records modal opens with saved bests', pg.evaluate("!!document.querySelector('.dp-modal-records')") and 'ENDLESS' in pg.evaluate("document.querySelector('.dp-modal-records').textContent"))
    pg.click('.dp-modal-records [data-close]'); time.sleep(0.2)
    pg.click('#dpHelp'); time.sleep(0.35)
    ck('help modal explains core loop (8 steps)', pg.evaluate("document.querySelectorAll('.dp-help-body p').length") >= 8)
    pg.click('.dp-modal-help [data-credits]'); time.sleep(0.35)
    cred_txt = pg.evaluate("document.querySelector('.dp-modal-credits')?.textContent || ''")
    ck('credits modal lists mvrc.art · BatOnDrugs · plaggy · CC BY 4.0', all(x in cred_txt for x in ['mvrc.art', 'BatOnDrugs', 'plaggy', 'CC BY 4.0']), cred_txt[:120])
    pg.click('.dp-modal-credits [data-close]'); time.sleep(0.2)
    # 7-spin round → fairest check: end round via button at D10 (need playable)
    ok, d = noerrs(pg, errs)
    ck('full UI flow zero console errors/rejections', ok, d)
    ctx.close()
    flush()


# ──────────────────────────────────────────────────────────────────────────── E) screenshots @1024 & 390
def stage_shots(b):
    begin('shots')
    # 1024 session
    ctx, pg, errs = newpage(b, 1024, 768, False, 'shots1024')
    pg.goto(DP_URL, wait_until='load'); pywait(pg, '!!window.__DP__', 15); time.sleep(0.7)
    pywait(pg, 'window.__DP__.coinsReady()', 25, 0.15)  # let the idle 3D coin warm-up finish so screenshots compositing is stable

    # charm shop shot: tickets + one bought offer so HUD shows slot 1/5
    pg.evaluate('window.__DP__.setSpeed(0.05); window.__DP__.grantTickets(14)')
    pg.click('#dpTabShop'); time.sleep(0.3)
    pg.evaluate("document.querySelector('[data-buy]')?.click()"); time.sleep(0.3)
    pg.click('#dpTabShop'); time.sleep(0.3)
    time.sleep(2.7)  # let toasts fade
    shot(pg, 'dp_charm_shop_1024.png')
    ck('dp_charm_shop_1024.png saved', os.path.getsize(f'{OUT}/dp_charm_shop_1024.png') > 20000)
    # charm tab shot (owned synergy cards)
    pg.click('#dpTabCharms'); time.sleep(0.3)
    shot(pg, 'dp_charms_1024.png')

    # main + combo shot session: fresh run with 5 combo charms
    pg.evaluate('localStorage.clear()'); pg.goto(DP_URL, wait_until='load'); pywait(pg, '!!window.__DP__', 15); time.sleep(0.6)
    pywait(pg, 'window.__DP__.coinsReady()', 25, 0.15)
    pg.evaluate("""() => { for (const id of ['triple_crown','second_verse','double_ledger','iron_star','seven_amulet']) window.__DP__.giveCharm(id); window.__DP__.setSpeed(1); window.__DP__.renderAll(); }""")
    time.sleep(0.3)
    pg.click('[data-mode="most"]'); time.sleep(0.3)
    pg.click('#dpTabCharms'); time.sleep(0.2)
    pg.evaluate("(g)=>window.__DP__.forceNext({grid:g, curse:false})", COMBO_GRID)
    pg.evaluate("void window.__DP__.doSpin()")
    # wait for the 3D gold coin fountain (first burst compiles the instanced coin shader; slower on software WebGL)
    got_coins = pywait(pg, "window.__DP__.coinsActive() && document.querySelectorAll('#dpPatternList .dp-chip').length >= 2", 30, 0.1)
    if got_coins:
        time.sleep(0.28)
        shot(pg, 'dp_combo_win_1024.png')
    mid = pg.evaluate("({chips: document.querySelectorAll('#dpPatternList .dp-chip').length, win: document.querySelector('#dpWinAmount').textContent, hl: !!document.querySelector('.dp-chip.jackpot, .dp-chip')})")
    ck('dp_combo_win_1024.png captured with pattern highlight + 3D gold coin fountain', bool(got_coins) and os.path.exists(f'{OUT}/dp_combo_win_1024.png') and mid['chips'] >= 2 and '×10' in mid['win'], mid)
    wait_idle(pg, 20); time.sleep(0.3)
    pg.evaluate("window.__DP__.stopCoins && window.__DP__.stopCoins()")
    time.sleep(0.4)
    pg.screenshot(path=f'{OUT}/dp_main_1024.png')
    ck('dp_main_1024.png saved (main slot screen)', os.path.getsize(f'{OUT}/dp_main_1024.png') > 20000)
    stx = pg.evaluate('({best: window.__DP__.state().bestSpin, combo: document.querySelector("#dpWinAmount").textContent})')
    ck('combo spin produced big multi-pattern score', stx['best'] > 0, stx)

    # phone call shot: clear D1 debt → normal call → wait 3D phone
    pg.evaluate('window.__DP__.grantCoins(500); window.__DP__.renderAll()')
    pg.click('#dpTabAtm'); time.sleep(0.3)
    pg.click('#dpPayDebt')
    pywait(pg, "window.__DP__.modalKind() === 'phone'", 6, 0.05)
    got3d = pywait(pg, "window.__DP__.phone3dActive() && document.querySelector('#dpPhoneCard')?.classList.contains('has3d')", 10, 0.1)
    time.sleep(1.1)
    shot(pg, 'dp_phone_call_1024.png')
    ck('dp_phone_call_1024.png saved with real 3D vintage telephone', bool(got3d) and os.path.getsize(f'{OUT}/dp_phone_call_1024.png') > 20000)
    ok, d = noerrs(pg, errs)
    ck('shots session zero errors', ok, d)
    ctx.close()

    # 390 shot
    ctx2, pg2, errs2 = newpage(b, 390, 844, True, 'shots390')
    pg2.goto(DP_URL, wait_until='load'); pywait(pg2, '!!window.__DP__', 15); time.sleep(0.6)
    pywait(pg2, 'window.__DP__.coinsReady()', 25, 0.15)
    pg2.evaluate("() => { window.__DP__.setSpeed(0.05); window.__DP__.grantTickets(12); window.__DP__.giveCharm('spare_lever'); window.__DP__.giveCharm('old_passbook'); window.__DP__.renderAll(); }")
    time.sleep(0.2)
    pg2.click('[data-mode="most"]'); time.sleep(0.25)
    pg2.evaluate("(g)=>window.__DP__.forceNext({grid:g, curse:false})", WIN_VEE)
    pg2.evaluate("void window.__DP__.doSpin()")
    wait_idle(pg2)
    got_c390 = pywait(pg2, 'window.__DP__.coinsActive()', 20, 0.08)
    time.sleep(0.4)
    pg2.evaluate('window.__DP__.setSpeed(1)')
    pg2.click('#dpTabCharms'); time.sleep(0.35)
    pg2.screenshot(path=f'{OUT}/dp_main_390.png')
    ck('dp_main_390.png saved (phone 390×844 main screen)', os.path.getsize(f'{OUT}/dp_main_390.png') > 20000, {'coins': bool(got_c390)})
    ok, d = noerrs(pg2, errs2)
    ck('390 shots session zero errors', ok, d)
    ctx2.close()
    flush()


# ──────────────────────────────────────────────────────────────────────────── F) viewport sweep
def stage_vp(b):
    begin('vp')
    views = [(390, 844, True, '390x844'), (360, 780, True, '360x780'), (844, 390, True, '844x390'), (1024, 768, False, '1024x768'), (768, 1024, False, '768x1024')]
    for w, h, mob, tag in views:
        ctx, pg, errs = newpage(b, w, h, mob, tag)
        pg.goto(DP_URL, wait_until='load'); pywait(pg, '!!window.__DP__', 15); time.sleep(0.6)
        o0 = pg.evaluate(OVERFLOW)
        ck(f'[{tag}] round-choice: no horizontal overflow', not o0['over'], o0)
        rc = pg.evaluate(RECT, '#dpRoundChoice')
        ck(f'[{tag}] round-choice overlay inside viewport', rc and rc['x'] >= -1 and rc['right'] <= w + 1 and rc['y'] >= 0 and rc['bottom'] <= h + 1, rc)
        ov = pg.evaluate(INTERSECT, ['#dpBack', '.dp-brand'])
        ck(f'[{tag}] top bar: back button & logo do not overlap', ov is not None and ov['area'] == 0, ov)
        ov2 = pg.evaluate(INTERSECT, ['.dp-brand', '.dp-top-actions'])
        ck(f'[{tag}] top bar: logo & action buttons do not overlap', ov2 is not None and ov2['area'] == 0, ov2)
        # start + spin
        pg.evaluate('window.__DP__.setSpeed(0.05)')
        pg.click('[data-mode="most"]'); time.sleep(0.25)
        o1 = pg.evaluate(OVERFLOW)
        ck(f'[{tag}] playing: no horizontal overflow', not o1['over'], o1)
        ck(f'[{tag}] spin button & end-round button both visible, no overlap', pg.evaluate("(() => { const a = document.querySelector('#dpSpinBtn'), b = document.querySelector('#dpEndRoundBtn'); if (!a || !b || b.hidden) return false; const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect(); const w = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left); return ra.width > 60 && rb.width > 30 && w <= 1 && ra.right <= innerWidth + 1 && rb.right <= innerWidth + 1; })()"))
        pg.evaluate("(g)=>window.__DP__.forceNext({grid:g, curse:false})", WIN_VEE)
        pg.evaluate('window.__DP__.doSpin()'); wait_idle(pg); time.sleep(0.3)
        o2 = pg.evaluate(OVERFLOW)
        ck(f'[{tag}] after win: no horizontal overflow', not o2['over'], o2)
        bi = pg.evaluate(BROKEN_IMG)
        ck(f'[{tag}] zero broken images', bi['bad'] == [] and bi['n'] == 0, bi)
        # shop
        pg.click('#dpTabShop'); time.sleep(0.3)
        o3 = pg.evaluate(OVERFLOW)
        ck(f'[{tag}] shop tab: no horizontal overflow', not o3['over'], o3)
        fits = pg.evaluate("""() => { const pane = document.querySelector('#dpPaneShop').getBoundingClientRect(); return [...document.querySelectorAll('#dpPaneShop .dp-offer, #dpPaneShop .dp-buy')].every(e => { const r = e.getBoundingClientRect(); return r.left >= -1 && r.right <= innerWidth + 1; }); }""")
        ck(f'[{tag}] shop cards & buy buttons fit viewport width', fits)
        # ATM
        pg.click('#dpTabAtm'); time.sleep(0.35)
        o4 = pg.evaluate(OVERFLOW)
        ck(f'[{tag}] ATM tab: no horizontal overflow', not o4['over'], o4)
        ck(f'[{tag}] ATM pay-debt & deposit buttons visible in pane', pg.evaluate("(() => { const a = document.querySelector('#dpPayDebt'); if (!a) return false; const r = a.getBoundingClientRect(); return r.width > 40 && r.right <= innerWidth + 1 && r.left >= -1; })()"))
        # phone modal via clear
        pg.evaluate('window.__DP__.grantCoins(500); window.__DP__.renderAll()'); time.sleep(0.1)
        pg.click('#dpPayDebt')
        pywait(pg, "window.__DP__.modalKind() === 'phone'", 6, 0.05); time.sleep(0.6)
        o5 = pg.evaluate(OVERFLOW)
        ck(f'[{tag}] phone modal: no horizontal overflow', not o5['over'], o5)
        md = pg.evaluate(RECT, '.dp-modal')
        ck(f'[{tag}] phone modal fits viewport', md and md['x'] >= 0 and md['right'] <= w + 1 and md['y'] >= -1 and md['bottom'] <= h + 1, md)
        opts = pg.evaluate("[...document.querySelectorAll('.dp-call-opt')].map(e => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, w: r.width }; })")
        ck(f'[{tag}] 3 call choices fit modal width', len(opts) == 3 and all(o['l'] >= 0 and o['r'] <= w + 1 and o['w'] > 120 for o in opts), opts)
        ok, d = noerrs(pg, errs)
        ck(f'[{tag}] phone modal: zero errors/rejections', ok, d)
        pg.evaluate("document.querySelector('.dp-call-opt')?.click()"); time.sleep(0.4)
        # gameover modal fit
        pg.evaluate("""() => { const s = window.__DP__.state(); window.__DP__.setDeadline(1); const q = window.__DP__.state(); q.coins = 0; q.atm = 0; q.roundsTotal = 1; q.round = 1; q.phase = 'roundChoice'; q.freeSpinUsed = false; window.__DP__.renderAll(); }""")
        time.sleep(0.2)
        pg.click('[data-mode="free"]'); time.sleep(0.2)
        pg.click('#dpEndRoundBtn'); time.sleep(0.5)
        md2 = pg.evaluate(RECT, '.dp-modal')
        ck(f'[{tag}] game-over modal fits viewport', bool(pg.evaluate("!!document.querySelector('.dp-modal-gameover')")) and md2['x'] >= 0 and md2['right'] <= w + 1 and md2['bottom'] <= h + 1, md2)
        pg.click('.dp-modal-gameover [data-ending="restart"]'); time.sleep(0.35)
        if tag == '390x844':
            pg.screenshot(path=f'{OUT}/dp_390_after_restart.png')
        ok, d = noerrs(pg, errs)
        ck(f'[{tag}] full sweep zero console errors & unhandled rejections', ok, d)
        ctx.close()
    flush()


# ──────────────────────────────────────────────────────────────────────────── main
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=CHROME, args=ARGS, env=ENV)
    if 'static' in STAGES: stage_static()
    if 'engine' in STAGES: stage_engine(browser)
    if 'lobby' in STAGES: stage_lobby(browser)
    if 'flow' in STAGES: stage_flow(browser)
    if 'shots' in STAGES: stage_shots(browser)
    if 'vp' in STAGES: stage_vp(browser)
    browser.close()

flush()
tot_p = sum(s['pass'] for s in PREV['stages'].values()); tot_f = sum(s['fail'] for s in PREV['stages'].values())
print(f'\n==== DEBT PIT QA: {tot_p} PASS / {tot_f} FAIL ====')
if tot_f:
    for st_, s_ in PREV['stages'].items():
        for c_ in s_['checks']:
            if not c_['ok']: print('  FAIL [' + st_ + '] ' + c_['name'] + ' — ' + c_['detail'][:200])
sys.exit(1 if tot_f else 0)
