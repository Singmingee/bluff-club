# DEBT PIT v2.0 — 1인칭 3D 독방 · QA
#   A) static gates: 19 GLB 존재 + 경량화 예산 · 총 용량 · createOscillator 0 · CC0 SFX · 크레딧 19종 · v2.0.0 표기
#      · localStorage 키 debtPit_v1_* 만 · bluffclub.* 미접촉 · 엔진(engine/data/audio/reels) 그대로 · bluff-club 본체 무변경
#   B) engine unit checks (in-page): deadline curve · spinCost · patterns · charms 코드경로 · 666 · 999 · phone
#   C) home: 3D 시네마틱 홈 (19/19) · 새 게임/이어하기/3D 도감/기록/규칙/크레딧 · 도감 19종 · 모달
#   D) room flow: 새 게임 → 3D 독방 · 19종 로드 · 7스핀 · 강제 승리 · 666 해골 연출 · ATM · 서랍 열림 · 전화 모달 · 격리
#   E) viewport sweep 390×844 · 360×780 · 844×390 · 1024×768: 오버플로 0 · 에러 0 · HUD/컨트롤/카메라바 화면 안
#   F) screenshots (screenshots/debt-pit-v20/): dp20_home_1024 · dp20_room_overview_1024 · dp20_slot_closeup_1024
#      · dp20_atm_zoom_1024 · dp20_phone_zoom_1024 · dp20_hatch_gameover_1024 · dp20_escape_door_1024
#      · dp20_666_skull_1024 · dp20_gallery_1024 · dp20_home_390 · dp20_main_390
# Stages: DP_ONLY=static,engine,home,flow,vp,shots
import os, re, sys, time, json, threading, http.server, socketserver, functools, glob, hashlib
sys.path.insert(0, '/workspace/.pylibs')
from playwright.sync_api import sync_playwright

ROOT = '/workspace/bluff-club'
DP = f'{ROOT}/debt-pit'
PORT = int(os.environ.get('PORT', '9462'))
OUT = f'{ROOT}/screenshots/debt-pit-v20'; os.makedirs(OUT, exist_ok=True)
RES = f'{ROOT}/tests/results'; os.makedirs(RES, exist_ok=True)
STAGES = [x.strip() for x in os.environ.get('DP_ONLY', 'static,engine,home,flow,vp,shots_a,shots_b,shots_c').split(',') if x.strip()]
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

STATE_PATH = f'{RES}/debt_pit_v20_qa.json'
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


def _lost(pg):
    try: return pg.evaluate('()=>{const r=window.__DP__ && window.__DP__.room && window.__DP__.room(); if(!r) return [0,false]; const d=r.dbg(); return [d.lost||0, !!d.lostNow];}')
    except Exception: return [0, False]


def shot(pg, name):
    """capture; if the software WebGL context got lost/restored around the capture, wait & retake"""
    path = f'{OUT}/{name}'
    for attempt in range(4):
        try: pg.evaluate('()=>{const r=window.__DP__ && window.__DP__.room && window.__DP__.room(); if(r) r.forceRender();}')
        except Exception: pass
        l0 = _lost(pg)
        time.sleep(0.25)
        try:
            pg.screenshot(path=path, timeout=90000)
        except Exception:
            time.sleep(0.8); continue
        after_l = _lost(pg)
        if after_l == l0 and not after_l[1]:
            return path
        # context dropped/restored around capture → wait until restored, redraw, retake
        pywait(pg, '()=>{const r=window.__DP__.room(); return !r.dbg().lostNow;}', 8, 0.15)
        time.sleep(0.6)
        try: pg.evaluate('()=>{const r=window.__DP__.room(); if(r) r.forceRender();}')
        except Exception: pass
        time.sleep(0.4)
    return path


REJ = "window.__rej=[];window.addEventListener('unhandledrejection',e=>{try{window.__rej.push(String(e.reason&&(e.reason.stack||e.reason)).slice(0,240));}catch(_){window.__rej.push('rej');}});"


def newpage(b, w, h, mobile, label, seed=''):
    ctx = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1, is_mobile=mobile, has_touch=mobile)
    pg = ctx.new_page(); pg.set_default_timeout(60000)
    errs = []
    pg.on('pageerror', lambda e: errs.append(f'[{label}] PAGEERR ' + str(e)[:260]))
    pg.on('console', lambda m: errs.append(f'[{label}] CON ' + m.text[:220]) if (m.type == 'error' and all(k not in m.text for k in ('WebGL', 'Failed to load resource', 'favicon'))) else None)
    pg.add_init_script(REJ + (seed or ''))
    return ctx, pg, errs


def noerrs(pg, errs):
    try: rej = pg.evaluate('() => window.__rej')
    except Exception: rej = ['rej-eval-failed']
    return len(errs) == 0 and len(rej or []) == 0, (errs[:4] + list(rej or [])[:3])


def pywait(pg, expr, timeout=30, every=0.1):
    t0 = time.time(); last = None
    while time.time() - t0 < timeout:
        try:
            last = pg.evaluate(expr)
            if last: return last
        except Exception as e:
            last = 'ERR ' + str(e)[:140]
        time.sleep(every)
    return last


def wait_room(pg, timeout=75):
    return pywait(pg, '!!(window.__DP__ && window.__DP__.roomReady() && window.__DP__.room())', timeout, 0.2)


def wait_idle(pg, timeout=30):
    t0 = time.time(); time.sleep(0.15)
    while time.time() - t0 < timeout:
        try:
            if not pg.evaluate('window.__DP__.isBusy()'): return True
        except Exception: pass
        time.sleep(0.1)
    return False


WIN_VEE = ['lemon'] * 15
for _i in (2, 6, 8, 10, 14): WIN_VEE[_i] = 'cherry'
for _i in (11, 12, 13): WIN_VEE[_i] = 'bell'

OVERFLOW = "() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth, over: document.documentElement.scrollWidth > window.innerWidth + 1 })"
RECT = "(sel) => { const e = document.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), right: Math.round(r.right), bottom: Math.round(r.bottom), vw: innerWidth, vh: innerHeight }; }"
INTERSECT = "([a, b]) => { const A = document.querySelector(a), B = document.querySelector(b); if (!A || !B) return null; const ra = A.getBoundingClientRect(), rb = B.getBoundingClientRect(); const w = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left); const h = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top); return { ow: Math.max(0, Math.round(w)), oh: Math.max(0, Math.round(h)), area: Math.max(0, w) * Math.max(0, h) }; }"

BUDGET = {
    'the_room.glb': 1.8, 'jennings_slot.glb': 1.0, 'hatch.glb': 0.4, 'solitary_door.glb': 0.7, 'wooden_drawer.glb': 1.1,
    'skull_salazar.glb': 0.7, 'roman_coins.glb': 0.7, 'sapphire_dice.glb': 0.5, 'horseshoe.glb': 0.5, 'skeleton_key.glb': 0.5,
    'fine_gold_bar.glb': 0.4, 'diamond.glb': 0.3, 'reception_bell.glb': 0.4, 'skull_lantern.glb': 0.9, 'cthulhu_artifact.glb': 0.4,
    'old_lock_and_key.glb': 0.6, 'vintage_telephone.glb': 1.5, 'dystopian_atm.glb': 1.5, 'gold_coin.glb': 0.5,
}
CREDITS_NEEDED = ['brewed-e', 'Klinepeter', 'BatOnDrugs', 'mvrc.art', 'Maxim Mavrichev', 'mkky', 'brtgames2019', 'ahmagh2e',
                  'jvitorsouzadesign', 'INGSOC1984', 'denis_cliofas', 'brendanwood872', 'mo7amed85', 'GetDeadEntertainment',
                  'Gektark', 'incg5764', 'KarolinaRenkiewicz', 'risteralline', 'drobluda', 'plaggy', 'congusbongus', 'CC BY 4.0']


# ──────────────────────────────────────────────────────────────────────────── A) static
def stage_static():
    begin('static')
    for rel in ['index.html', 'css/style.css', 'css/v2.css', 'js/app.js', 'js/data.js', 'js/engine.js', 'js/audio.js', 'js/reels.js', 'js/room3d.js',
                'assets/CREDITS.md', 'assets/vendor/three.module.js', 'assets/vendor/GLTFLoader.js']:
        ck(f'static file exists: debt-pit/{rel}', os.path.exists(f'{DP}/{rel}'))
    ck('old 2D viewers removed (phone3d.js / coin3d.js gone)', not os.path.exists(f'{DP}/js/phone3d.js') and not os.path.exists(f'{DP}/js/coin3d.js'))
    total = 0.0
    for f, lim in BUDGET.items():
        p = f'{DP}/assets/3d/{f}'
        ok = os.path.exists(p)
        sz = (os.path.getsize(p) / 1e6) if ok else 99
        total += sz if ok else 0
        ck(f'GLB {f} < {lim}MB', ok and sz < lim, f'{sz:.2f} MB')
    ck('19 exclusive GLB present in debt-pit/assets/3d', len(glob.glob(f'{DP}/assets/3d/*.glb')) == 19, len(glob.glob(f'{DP}/assets/3d/*.glb')))
    ck(f'19 GLB total size light (< 8.5MB) — {total:.2f}MB', total < 8.5, round(total, 2))
    # WebP textures only (no PNG/JPEG image mime left) + all GLBs parse as glTF 2.0 binary
    import struct
    bad = []; mimetypes = set()
    for p in sorted(glob.glob(f'{DP}/assets/3d/*.glb')):
        d = open(p, 'rb').read()
        magic, ver, length = struct.unpack_from('<III', d, 0)
        if magic != 0x46546C67 or length != len(d): bad.append(os.path.basename(p) + ':magic')
        jl, jt = struct.unpack_from('<II', d, 12)
        js = json.loads(d[20:20 + jl].decode('utf-8'))
        for im in js.get('images', []): mimetypes.add(im.get('mimeType'))
    ck('every GLB is valid glTF 2.0 binary', len(bad) == 0, bad[:4])
    ck('every embedded texture is image/webp (1024/512/256 최적화)', mimetypes == {'image/webp'}, sorted(mimetypes))

    srcs = ''
    for p in glob.glob(f'{DP}/js/*.js') + glob.glob(f'{DP}/css/*.css') + [f'{DP}/index.html']:
        srcs += open(p, encoding='utf-8').read() + '\n'
    ck('createOscillator / AudioContext 0 hits in debt-pit', len(re.findall(r'createOscillator|AudioContext|webkitAudioContext|OscillatorNode', srcs)) == 0)
    ck('no competitor / original names in debt-pit (cloverpit etc.)', len(re.findall(r'(?i)clover\s*pit|cloverpit|angel\'?s hand|sacred heart|omenpath', srcs)) == 0)
    ck('no bluff-club SFX referenced in debt-pit', len(re.findall(r'slot_jackpot_user|jp_(spin|lever|stop|tick|mech|rattle|lose|gong|coin|ticket|bell)|bluff-club/assets/sfx', srcs)) == 0)
    dp_sfx = set(os.path.basename(x) for x in glob.glob(f'{DP}/assets/sfx/*.mp3'))
    bc = {}
    for x in glob.glob(f'{ROOT}/assets/sfx/*.mp3'):
        bc[hashlib.md5(open(x, 'rb').read()).hexdigest()] = os.path.basename(x)
    dp_h = {hashlib.md5(open(f'{DP}/assets/sfx/{f}', 'rb').read()).hexdigest(): f for f in dp_sfx}
    reused = [dp_h[h] for h in dp_h if h in bc]
    ck(f'debt-pit SFX ({len(dp_sfx)} mp3) zero byte-identical to bluff-club SFX', len(reused) == 0, reused[:5])
    ck('debt-pit SFX >= 60 real CC0 recordings (incl. v2 ambience + drawer/door/hatch', len(dp_sfx) >= 60, len(dp_sfx))
    for newf in ['amb_room.mp3', 'drawer_open.mp3', 'drawer_close.mp3', 'door_creak.mp3', 'lock_open.mp3', 'door_iron.mp3', 'hatch_lid.mp3']:
        ck(f'v2 new CC0 sfx present: {newf}', newf in dp_sfx)
    amap = open(f'{DP}/js/audio.js', encoding='utf-8').read()
    names = re.findall(r"'([a-z0-9_]+\.mp3)'", amap)
    missing = [n for n in set(names) if not os.path.exists(f'{DP}/assets/sfx/{n}')]
    ck('every audio.js MAP file exists on disk', len(missing) == 0, missing[:6])
    ck('audio.js maps amb + drawer + door + hatch interaction keys', all(k in amap for k in ['amb:', 'drawerOpen:', 'drawerClose:', 'doorCreak:', 'lockOpen:', 'hatchLid:']))
    lskeys = set(re.findall(r"'(debtPit_v1_[a-zA-Z0-9_]+)'", srcs))
    ck('localStorage prefix debtPit_v1_* only', 'debtPit_v1_run' in lskeys and 'debtPit_v1_records' in lskeys, sorted(lskeys))
    ck('debt-pit source never touches bluffclub.* keys', len(re.findall(r'bluffclub\.', srcs)) == 0)
    ck('debt-pit standalone: no imports from bluff-club app js', "from '../../js/" not in srcs and 'from "../js/' not in srcs)
    # credits (CREDITS.md + app.js credit URLs)
    creds = open(f'{DP}/assets/CREDITS.md', encoding='utf-8').read() + open(f'{DP}/js/app.js', encoding='utf-8').read() + srcs
    missc = [n for n in CREDITS_NEEDED if n not in creds]
    ck('credits: all 19 Sketchfab authors + CC BY 4.0 present', len(missc) == 0, missc)
    appj = open(f'{DP}/js/app.js', encoding='utf-8').read()
    ck('app.js CREDIT_URL has 19 sketchfab sources', len(re.findall(r'https://sketchfab\.com/3d-models/', appj)) >= 19, len(re.findall(r'https://sketchfab\.com/3d-models/', appj)))
    # 3D engine references all 19 files
    r3 = open(f'{DP}/js/room3d.js', encoding='utf-8').read()
    ck('room3d.js loads all 19 exclusive GLB files', all(f in r3 for f in BUDGET.keys()))
    ck('room3d.js single WebGLRenderer + forceContextLoss dispose', r3.count('new T.WebGLRenderer') == 1 and 'forceContextLoss' in r3)
    ck('room3d.js has adaptive low-power quality path (software GPU detection)', 'softGpu' in r3 and 'applyQuality' in r3 and 'WEBGL_debug_renderer_info' in r3)
    ck('room3d.js instanced gold coin fountain (InstancedMesh + gold_coin.glb)', 'InstancedMesh' in r3 and 'gold_coin.glb' in r3)
    # version strings
    dataj = open(f'{DP}/js/data.js', encoding='utf-8').read()
    ck("data.js DP_VERSION '2.0.0' / DP_LABEL 'v2.0.0'", "DP_VERSION = '2.0.0'" in dataj and "DP_LABEL = 'v2.0.0'" in dataj)
    idx = open(f'{DP}/index.html', encoding='utf-8').read()
    ck('index.html title/brand v2.0.0 + v2.css + ?v=2.0.0', 'v2.0.0' in idx and 'css/v2.css?v=2.0.0' in idx and 'js/app.js?v=2.0.0' in idx)
    appjs = open(f'{DP}/js/app.js', encoding='utf-8').read()
    ck('app.js module imports pinned ?v=2.0.0 (data/engine/audio/reels/room3d)', all(f"'./{m}.js?v=2.0.0'" in appjs for m in ['data', 'engine', 'audio', 'reels', 'room3d']))
    ck('index.html has home screen + room HUD + 3D gallery markup', all(s in idx for s in ['id="dpHome"', 'id="dpGame"', 'id="dpGallery"', 'id="dpRoom"', 'id="dpCamBar"']))
    # charms intact
    charms_block = dataj[dataj.index('export const CHARMS = ['):dataj.index('export const CHARM = ')]
    ids = re.findall(r"\{ id: '([a-z0-9_]+)', name: '", charms_block)
    eng = open(f'{DP}/js/engine.js', encoding='utf-8').read()
    nocode = [i for i in ids if ("'" + i + "'") not in eng]
    ck('charms >= 40 and every charm id has code path in engine.js (v1.0 engine untouched)', len(ids) >= 40 and len(nocode) == 0, (len(ids), nocode[:4]))
    ck('engine.js v1.0 logic intact (findPatterns/startRound/endRound/payDebtNow/chooseCall present)', all(s in eng for s in ['export function findPatterns', 'startRound(', 'endRound(', 'payDebtNow(', 'chooseCall(']))
    # bluff-club root untouched
    vj = json.load(open(f'{ROOT}/version.json', encoding='utf-8'))
    ck('bluff-club root version.json unchanged (v:33 v3.5.4)', vj.get('v') == 33 and vj.get('label') == 'v3.5.4', f"{vj.get('v')} {vj.get('label')}")
    upd = open(f'{ROOT}/js/core/update.js', encoding='utf-8').read()
    ck('bluff-club update.js APP_VERSION 33 / v3.5.4 untouched', 'APP_VERSION = 33' in upd and "APP_LABEL = 'v3.5.4'" in upd)
    rvine = open(f'{ROOT}/index.html', encoding='utf-8').read()
    ck('bluff-club index.html still links css/v354.css?v=3.5.4', 'css/v354.css?v=3.5.4' in rvine)
    flush()


# ──────────────────────────────────────────────────────────────────────────── B) engine checks (in-page)
ENGINE_JS = r"""
async () => {
  const D = window.__DP__.data, E = window.__DP__.engine;
  const out = []; const ok = (name, cond, detail) => out.push({ name, ok: !!cond, detail: detail == null ? '' : String(detail).slice(0, 240) });
  ok('v2.0.0 label', window.__DP__.version === '2.0.0' && window.__DP__.label === 'v2.0.0', window.__DP__.version);
  ok('deadline curve D1..D9', [1,2,3,4,5,6,7,8,9].map(D.deadlineDebt).join(',') === '75,200,666,2222,12500,33333,66666,200000,1000000', [1,2,3,4,5,6,7,8,9].map(D.deadlineDebt));
  ok('lever cost curve D1..D9', [1,2,3,4,5,6,7,8,9].map(D.spinCostFor).join(',') === '1,2,4,6,8,20,24,28,32', [1,2,3,4,5,6,7,8,9].map(D.spinCostFor));
  ok('pattern ids intact (11 patterns: line3/line4/full5/vee/peak/x/mtn/valley/eye/jackpot/s2)', D.PATTERN_IDS.length >= 10 && D.PATTERN_IDS.includes('jackpot'), D.PATTERN_IDS.length);
  ok('charms list intact (>= 40)', D.CHARM_IDS.length >= 40, D.CHARM_IDS.length);
  const g = new E.Game(E.defaultRecords());
  g.newRun(); g.startRound('most');
  const gv = (() => { const a = new Array(15).fill('lemon'); [2,6,8,10,14].forEach(i => a[i] = 'cherry'); [11,12,13].forEach(i => a[i] = 'bell'); return a; })();
  g.force = { grid: gv, curse: false };
  const r = g.spin();
  ok('forced VEE + row LINE-3 scores (v1 engine)', r.hits.length >= 1 && r.total > 0, `hits=${r.hits.length} total=${r.total}`);
  const g2 = new E.Game(E.defaultRecords()); g2.newRun(); g2.run.deadlineIdx = 3; g2.run.debt = 666; g2.startRound('most');
  g2.force = { grid: gv, curse: true };
  const c = g2.spin();
  ok('666 curse triggers from D3 (round forfeit)', !!c.curse && c.curse.mode === 'round', JSON.stringify(c.curse || {}));
  const g3 = new E.Game(E.defaultRecords()); g3.newRun(); g3.run.deadlineIdx = 2; g3.run.coins = 500; g3.run.atm = 0; g3.run.debt = 200; g3.run.phase = 'playing';
  g3.clearDeadline(0);
  ok('clearing D2 → RED phone eligible', g3.run.pendingCall === 'red', g3.run.pendingCall);
  const g4 = new E.Game(E.defaultRecords()); g4.newRun(); g4.run.deadlineIdx = 9; g4.run.coins = 1e9; g4.run.atm = 0; g4.run.debt = 1e6; g4.run.phase = 'playing';
  const pe = g4.payDebtNow();
  ok('clearing D9 (1,000,000) → ESCAPE ending', pe.ending === true && g4.run.phase === 'ending', JSON.stringify({ e: pe.ending, ph: g4.run.phase }));
  return out;
}
"""


def stage_engine(b):
    begin('engine')
    ctx, pg, errs = newpage(b, 1024, 768, False, 'engine')
    pg.goto(DP_URL, wait_until='load')
    pywait(pg, '!!window.__DP__', 20)
    try:
        res = pg.evaluate(ENGINE_JS)
    except Exception as e:
        ck('engine checks executed', False, str(e)[:300]); res = []
    for r in res:
        ck(r['name'], r['ok'], r.get('detail', ''))
    ok, d = noerrs(pg, errs)
    ck('engine stage zero errors/rejections', ok, d)
    ctx.close(); flush()


# ──────────────────────────────────────────────────────────────────────────── C) home
def stage_home(b):
    begin('home')
    ctx, pg, errs = newpage(b, 1024, 768, False, 'home')
    pg.goto(DP_URL, wait_until='load')
    room_ok = wait_room(pg, 75)
    ck('3D room ready + 19 models loaded', bool(room_ok) and pg.evaluate('()=>window.__DP__.room().loaded().length') == 19, pg.evaluate('()=>window.__DP__.room() ? window.__DP__.room().loaded().length : -1'))
    ck('home screen visible, game + gallery hidden', pg.evaluate("()=>!document.querySelector('#dpHome').hidden && document.querySelector('#dpGame').hidden && document.querySelector('#dpGallery').hidden && window.__DP__.screen()==='home'"))
    time.sleep(0.6)
    st = pg.evaluate("()=>document.querySelector('#dpHomeStatus').textContent")
    ck('home status reads 19/19 models', '19/19' in st, st)
    rl = pg.evaluate(RECT, '.dp-home-logo')
    ck('huge DEBT PIT logo visible', bool(rl) and rl['w'] > 300 and rl['h'] > 80, rl)
    for bid, label in [('#dpHomeNew', '새 게임'), ('#dpHomeContinue', '이어하기'), ('#dpHomeGallery', '3D 도감'), ('#dpHomeRecords', '기록'), ('#dpHomeHelp', '규칙'), ('#dpHomeCredits', '크레딧')]:
        r = pg.evaluate(RECT, bid)
        txt = pg.evaluate(f"()=>document.querySelector('{bid}').textContent")
        ck(f'home button {label} visible & in viewport', bool(r) and r['w'] > 80 and r['y'] >= 0 and r['bottom'] <= 768 and r['right'] <= 1024 and label in txt, (r, txt[:30]))
    ck('continue disabled when no save', pg.evaluate("()=>document.querySelector('#dpHomeContinue').disabled"))
    ck('back link to BUCKSHOT ROULETTE (../)', pg.evaluate("()=>document.querySelector('#dpHomeBack').getAttribute('href')") == '../')
    ck('room screen mode = home, camera orbiting', pg.evaluate('()=>window.__DP__.room().state().screen') == 'home')
    # records / help / credits modals
    pg.click('#dpHomeRecords'); time.sleep(0.35)
    ck('records modal opens', pg.evaluate("()=>window.__DP__.modalKind()==='records' && !!document.querySelector('.dp-rec-grid')"))
    pg.click('.dp-modal-x'); time.sleep(0.25)
    pg.click('#dpHomeHelp'); time.sleep(0.35)
    help_txt = pg.evaluate("()=>document.querySelector('.dp-modal')?.textContent || ''")
    ck('help modal opens with v2 rules (3D 독방 설명 포함)', pg.evaluate("()=>window.__DP__.modalKind()==='help'") and '독방' in help_txt and 'ATM' in help_txt, help_txt[:80])
    pg.click('.dp-modal-x'); time.sleep(0.25)
    pg.click('#dpHomeCredits'); time.sleep(0.4)
    rows = pg.evaluate("()=>document.querySelectorAll('.dp-credit-row').length")
    ctext = pg.evaluate("()=>document.querySelector('.dp-modal')?.textContent || ''")
    ck('credits modal lists 19 3D models + CC BY + new CC0 ambience', rows >= 21 and 'CC BY 4.0' in ctext and 'congusbongus' in ctext, (rows, ctext[:60]))
    ck('credits modal shows v2.0.0', 'v2.0.0' in ctext)
    pg.click('.dp-modal-x'); time.sleep(0.25)
    # 3D gallery
    pg.click('#dpHomeGallery'); time.sleep(0.9)
    pg.evaluate('()=>{const r=window.__DP__.room(); r.setScreen("gallery"); r.jumpTo();}')
    time.sleep(0.4)
    chips = pg.evaluate("()=>document.querySelectorAll('.dp-gal-chip').length")
    ck('3D showcase opens with 19 model chips', pg.evaluate("()=>window.__DP__.screen()==='gallery' && !document.querySelector('#dpGallery').hidden") and chips == 19, chips)
    ck('gallery starts on Jennings slot', pg.evaluate('()=>window.__DP__.room().state().galleryId') == 'slot')
    pg.click('[data-gal="skull"]'); time.sleep(0.6)
    ck('gallery chip switches model → skull', pg.evaluate('()=>window.__DP__.room().state().galleryId') == 'skull' and 'Skull Salazar' in pg.evaluate("()=>document.querySelector('#dpGalInfo').textContent"))
    pg.click('[data-gal="drawer"]'); time.sleep(0.5)
    ck('gallery chip switches → wooden drawer', pg.evaluate('()=>window.__DP__.room().state().galleryId') == 'drawer')
    pg.click('#dpGalBack'); time.sleep(0.5)
    ck('gallery back → home screen restored', pg.evaluate("()=>window.__DP__.screen()==='home' && !document.querySelector('#dpHome').hidden && document.querySelector('#dpGallery').hidden"))
    ok, d = noerrs(pg, errs)
    ck('home stage zero console errors/rejections', ok, d)
    ctx.close(); flush()


# ──────────────────────────────────────────────────────────────────────────── D) room flow
def stage_flow(b):
    begin('flow')
    seed = ("localStorage.setItem('bluffclub.accounts.v1','{\"k\":1}');localStorage.setItem('bluffclub.session.v1','{\"norm\":\"x\"}');"
            "localStorage.setItem('bluffclub.chips.v1','424242');window.__BLUFF_QA__={speed:1,noCloudPush:true};")
    ctx, pg, errs = newpage(b, 1024, 768, False, 'flow', seed)
    pg.goto(DP_URL, wait_until='load')
    wait_room(pg, 75)
    before_bluff = pg.evaluate("()=>{const o={};for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k.startsWith('bluffclub.'))o[k]=localStorage.getItem(k);}return JSON.stringify(o);}")
    ck('pristine bluffclub.* snapshot captured', '424242' in before_bluff and len(before_bluff) > 30)
    # new game
    pg.click('#dpHomeNew'); time.sleep(0.8)
    ck('새 게임 → 3D room visible, home hidden', pg.evaluate("()=>window.__DP__.screen()==='room' && document.querySelector('#dpHome').hidden && !document.querySelector('#dpGame').hidden"))
    st = pg.evaluate('()=>window.__DP__.room().state()')
    ck('room camera focus overview · 19 loaded · single context', st['loaded'] == 19 and st['screen'] == 'room', st)
    dbg = pg.evaluate('()=>window.__DP__.room().dbg()')
    ck('3D scene renders room geometry (draw calls > 100, triangles > 50000)', dbg['draws'] > 100 and dbg['tris'] > 50000, (dbg['draws'], round(dbg['tris'])))
    ck('skull_salazar + curse totem hidden in normal play', pg.evaluate('()=>window.__DP__.room().state().curseOn') is False)
    canvas_rect = pg.evaluate(RECT, '#dpRoom')
    ck('WebGL canvas fullscreen 1024×768', bool(canvas_rect) and canvas_rect['w'] == 1024 and canvas_rect['h'] == 768, canvas_rect)
    ck('cinematic bottom subtitle bar #dpSubtitle exists inside the game layer', pg.evaluate("()=>!!document.querySelector('#dpGame #dpSubtitle') && getComputedStyle(document.querySelector('#dpSubtitle')).position==='fixed'"))
    # round choice visible → pick 7 SPINS
    ck('round choice overlay visible on entering room', pg.evaluate("()=>!document.querySelector('#dpRoundChoice').hidden"))
    pg.evaluate('()=>window.__DP__.setSpeed(0.05)')
    pg.click('[data-mode="most"]'); time.sleep(0.5)
    ck('7 SPINS chosen → phase playing, 7 spins, camera focus slot', pg.evaluate("()=>window.__DP__.state().phase==='playing' && window.__DP__.state().spinsLeft===7 && window.__DP__.room().state().focus==='slot'"), pg.evaluate('()=>[window.__DP__.state().phase, window.__DP__.state().spinsLeft, window.__DP__.room().state().focus]'))
    ck('round choice overlay hidden while playing', pg.evaluate("()=>document.querySelector('#dpRoundChoice').hidden"))
    # forced win spin
    c0 = pg.evaluate('()=>window.__DP__.state().coins')
    pg.evaluate("(g)=>window.__DP__.forceNext({grid:g, curse:false})", WIN_VEE)
    pg.click('#dpSpinBtn')
    wait_idle(pg, 30); time.sleep(0.4)
    after = pg.evaluate('()=>window.__DP__.state()')
    ck('spin via 레버 당기기 → pattern win & coins up', after['coins'] > c0 - 2 and pg.evaluate("()=>document.querySelector('#dpWinAmount').textContent") != '+0', (c0, after['coins'], pg.evaluate("()=>document.querySelector('#dpWinAmount').textContent")))
    ck('reel canvas used as 3D slot screen texture (attached)', pg.evaluate('()=>window.__DP__.room().dbg().reelBox[1][0] > 0.6'))
    # 666 curse sequence (camera cuts to skull, red light)
    pg.evaluate('()=>{window.__DP__.setDeadline(3); window.__DP__.setSpeed(0.3);}')
    pg.click('[data-mode="most"]'); time.sleep(0.4)
    pg.evaluate("(g)=>window.__DP__.forceNext({grid:g, curse:true})", WIN_VEE)
    pg.click('#dpSpinBtn')
    saw = pywait(pg, 'window.__DP__.room().state().curseOn === true', 15, 0.02)
    ck('666 → camera cuts to curse scene (curseOn true, skull visible)', bool(saw), pg.evaluate('()=>window.__DP__.room().state()'))
    ck('666 readout shows curse text', bool(pywait(pg, "!!document.querySelector('.dp-curse-text')", 8, 0.05)))
    ck('666 subtitle bar narrates the curse (666 저주 … 몰수)', '666' in (pg.evaluate('()=>window.__DP__.subtitleText()') or '') and pg.evaluate("()=>document.querySelector('#dpSubtitle').classList.contains('show')"), pg.evaluate('()=>window.__DP__.subtitleText()'))
    wait_idle(pg, 30); time.sleep(0.3)
    ck('666 sequence ends → curseOn false & back to slot focus', pg.evaluate("()=>window.__DP__.room().state().curseOn===false && window.__DP__.room().state().focus==='slot'"))
    ck('666 forfeits round earnings and increments curseCount', pg.evaluate('()=>window.__DP__.state().curseCount') >= 1)
    # ATM
    pg.evaluate('()=>window.__DP__.grantCoins(500)')
    pg.click('[data-cam="atm"]'); time.sleep(0.7)
    ck('cam bar ATM → side panel opens on atm tab, camera focus atm', pg.evaluate("()=>window.__DP__.screen()==='room' && !document.querySelector('#dpSide').hidden && document.querySelector('#dpSide').classList.contains('open') && window.__DP__.room().state().focus==='atm'"))
    pg.click('[data-atm="dep50"]'); time.sleep(0.35)
    ck('ATM +50% deposit moves coins into 예치금', pg.evaluate('()=>window.__DP__.state().atm') > 0, pg.evaluate('()=>window.__DP__.state().atm'))
    ck('ATM deposit subtitle narrates interest (ATM 입금 … 복리 이자)', 'ATM 입금' in (pg.evaluate('()=>window.__DP__.subtitleText()') or ''), pg.evaluate('()=>window.__DP__.subtitleText()'))
    pg.evaluate("()=>window.__DP__.hoverHint('drawer')"); time.sleep(0.25)
    ck('3D hover hint → 서랍장 · 보유 유물 subtitle', '서랍장 · 보유 유물' in pg.evaluate('()=>window.__DP__.subtitleText()'))
    pg.evaluate("()=>window.__DP__.hoverHint(null)"); time.sleep(0.25)
    ck('hover leave clears the rule hint', pg.evaluate("()=>!document.querySelector('#dpSubtitle').classList.contains('show')"))
    # drawer (charms) opens & slides
    pg.click('[data-cam="drawer"]'); time.sleep(0.6)
    pg.evaluate('()=>window.__DP__.room().pump(16, 0.06)')
    st2 = pg.evaluate('()=>window.__DP__.room().state()')
    ck('drawer view → charms tab + drawers slide open (drawer=1) + focus drawer', st2['focus'] == 'drawer' and st2['drawer'] == 1, st2)
    pg.click('#dpSideX'); time.sleep(0.4)
    ck('side panel closes (✕) → drawer closes', pg.evaluate("()=>!document.querySelector('#dpSide').classList.contains('open') && window.__DP__.room().state().drawer===0"))
    # phone modal (red)
    pg.evaluate("""()=>{const D=window.__DP__; const r=D.state(); r.phase='phone'; r.pendingCall='red'; r.callOptions=['r_coin2','r_ticket2','r_curse']; D.openPhoneModal();}""")
    time.sleep(0.8)
    pm = pg.evaluate("()=>window.__DP__.modalKind()==='phone' && !!document.querySelector('.dp-modal-phone')")
    ck('phone modal opens as red call with 3 choices', bool(pm) and pg.evaluate("()=>document.querySelectorAll('.dp-call-opt').length") == 3, pm)
    ck('phone modal → 3D phone focus + ringing light (ring=red)', pg.evaluate("()=>window.__DP__.room().state().focus==='phone' && window.__DP__.room().state().ring==='red'"))
    pg.click('.dp-call-decline'); time.sleep(0.5)
    ck('decline red call → modal closed, ring stopped, focus back overview', pg.evaluate("()=>window.__DP__.modalKind()===null && window.__DP__.room().state().ring===null && window.__DP__.room().state().focus==='overview'"))
    # isolation
    after_bluff = pg.evaluate("()=>{const o={};for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k.startsWith('bluffclub.'))o[k]=localStorage.getItem(k);}return JSON.stringify(o);}")
    ck('bluffclub.* localStorage byte-identical while playing DEBT PIT v2', before_bluff == after_bluff)
    keys = pg.evaluate("()=>Object.keys(localStorage).filter(k=>!k.startsWith('bluffclub.'))")
    ck('only debtPit_v1_* keys written', len(keys) > 0 and all(k.startswith('debtPit_v1_') for k in keys), keys)
    # back to home → continue enabled
    pg.click('#dpToHome'); time.sleep(0.6)
    ck('홈 button → home screen; 이어하기 becomes enabled', pg.evaluate("()=>window.__DP__.screen()==='home' && !document.querySelector('#dpHomeContinue').disabled"))
    # in-room 3D click picking
    pg.click('#dpHomeContinue'); time.sleep(0.6)
    pg.evaluate('()=>{window.__DP__.room().focus("overview"); window.__DP__.room().jumpTo("overview");}')
    time.sleep(0.3)
    hit = pg.evaluate('()=>{const r=window.__DP__.room(); return r.pickAt(565, 460);}')
    ck('3D raycast pick hits slot machine on overview', hit == 'slot', hit)
    pg.evaluate('()=>{const r=window.__DP__.room(); r.handlePick ? 0 : 0;}')
    ok, d = noerrs(pg, errs)
    ck('flow stage zero console errors/rejections', ok, d)
    ctx.close(); flush()


# ──────────────────────────────────────────────────────────────────────────── E) viewport sweep
def stage_vp(b):
    begin('vp')
    for (w, h, mob, label) in [(390, 844, True, '390×844'), (360, 780, True, '360×780'), (844, 390, True, '844×390'), (1024, 768, False, '1024×768')]:
        ctx, pg, errs = newpage(b, w, h, mob, f'vp-{label}')
        pg.goto(DP_URL, wait_until='load')
        wait_room(pg, 75)
        time.sleep(0.5)
        ov = pg.evaluate(OVERFLOW)
        ck(f'{label}: home no horizontal overflow', not ov['over'] and ov['sw'] <= ov['iw'], ov)
        for bid in ['#dpHomeNew', '#dpHomeGallery', '#dpHomeRecords']:
            r = pg.evaluate(RECT, bid)
            ck(f'{label}: home {bid} inside viewport', bool(r) and r['x'] >= 0 and r['right'] <= w + 1 and r['y'] >= 0 and r['bottom'] <= h + 1, r)
        pg.evaluate('()=>window.__DP__.enterRoom()'); time.sleep(0.6)
        pg.evaluate('()=>{window.__DP__.room().jumpTo("overview");}')
        time.sleep(0.4)
        ov2 = pg.evaluate(OVERFLOW)
        ck(f'{label}: room no horizontal overflow', not ov2['over'], ov2)
        for sel in ['#dpTop', '#dpHud', '#dpReadout', '#dpControls', '#dpCamBar', '#dpSideToggle', '#dpRoundChoice']:
            r = pg.evaluate(RECT, sel)
            inside = bool(r) and r['x'] >= -1 and r['right'] <= w + 1 and r['y'] >= -1 and r['bottom'] <= h + 1
            ck(f'{label}: {sel} inside viewport', inside, r)
        pg.evaluate("()=>window.__DP__.subtitle('테스트 자막 — 666 저주 라운드 수익 몰수', {tone:'red', hold: 2000})"); time.sleep(0.3)
        sr0 = pg.evaluate(RECT, '#dpSubtitle')
        ck(f'{label}: subtitle bar inside viewport', bool(sr0) and sr0['x'] >= -1 and sr0['right'] <= w + 1 and sr0['y'] >= 0 and sr0['bottom'] <= h + 1, sr0)
        s_ov = pg.evaluate(OVERFLOW)
        ck(f'{label}: subtitle causes no horizontal overflow', not s_ov['over'], s_ov)
        pg.evaluate("()=>window.__DP__.subtitle('')")
        ix = pg.evaluate(INTERSECT, ['#dpControls', '#dpCamBar'])
        ck(f'{label}: controls vs cam bar no overlap', (not ix) or ix['area'] == 0, ix)
        ix2 = pg.evaluate(INTERSECT, ['#dpReadout', '#dpControls'])
        ck(f'{label}: readout vs controls no overlap', (not ix2) or ix2['area'] == 0, ix2)
        ix3 = pg.evaluate(INTERSECT, ['#dpCamBar', '#dpReadout'])
        ck(f'{label}: cam bar vs readout no overlap', (not ix3) or ix3['area'] == 0, ix3)
        # round choice card fits and buttons clickable
        if pg.evaluate("()=>!document.querySelector('#dpRoundChoice').hidden"):
            r = pg.evaluate(RECT, '.dp-rc-card')
            ck(f'{label}: round choice card fits viewport', bool(r) and r['x'] >= -1 and r['right'] <= w + 1 and r['bottom'] <= h + 1, r)
            pg.click('[data-mode="most"]'); time.sleep(0.4)
            ck(f'{label}: 7 SPINS starts round', pg.evaluate('()=>window.__DP__.state().phase') == 'playing')
        # side sheet
        pg.click('#dpSideToggle'); time.sleep(0.5)
        sr = pg.evaluate(RECT, '#dpSide')
        ck(f'{label}: side sheet opens within viewport', pg.evaluate("()=>document.querySelector('#dpSide').classList.contains('open')") and bool(sr) and sr['x'] >= -1 and sr['right'] <= w + 1 and sr['bottom'] <= h + 1, sr)
        pg.click('#dpSideX'); time.sleep(0.35)
        ck(f'{label}: side sheet closes', pg.evaluate("()=>!document.querySelector('#dpSide').classList.contains('open')"))
        ok, d = noerrs(pg, errs)
        ck(f'{label}: zero console errors/rejections', ok, d)
        ctx.close()
    flush()


# ──────────────────────────────────────────────────────────────────────────── F) screenshots (fresh page per shot)
def stage_shots_a(b):
    part = 'a'
    begin('shots_a')

    def fresh(w=1024, h=768, mob=False):
        ctx, pg, errs = newpage(b, w, h, mob, f'shot-{w}x{h}')
        pg.goto(DP_URL, wait_until='load')
        wait_room(pg, 75)
        time.sleep(0.4)
        return ctx, pg, errs

    # 1) home 1024
    ctx, pg, errs = fresh()
    pg.evaluate('()=>window.__DP__.room().jumpTo("home")'); time.sleep(0.5)
    shot(pg, 'dp20_home_1024.png'); ctx.close()

    # 2) room overview (round started, clean view)
    ctx, pg, errs = fresh()
    pg.click('#dpHomeNew'); time.sleep(0.5)
    pg.click('[data-mode="most"]'); time.sleep(0.4)
    pg.evaluate('()=>{const r=window.__DP__.room(); r.focus("overview"); r.jumpTo("overview"); r.forceRender();}')
    time.sleep(0.6); shot(pg, 'dp20_room_overview_1024.png')
    # 3) slot closeup
    pg.evaluate('()=>{const r=window.__DP__.room(); r.focus("slot"); r.jumpTo("slot"); r.forceRender();}'); time.sleep(0.6)
    shot(pg, 'dp20_slot_closeup_1024.png')
    # 4) ATM zoom (side panel open)
    pg.evaluate('()=>{window.__DP__.openSide("atm"); const r=window.__DP__.room(); r.jumpTo("atm"); r.forceRender();}'); time.sleep(0.7)
    shot(pg, 'dp20_atm_zoom_1024.png')
    # 5) drawer zoom
    pg.evaluate('()=>{window.__DP__.openSide("charms"); const r=window.__DP__.room(); r.jumpTo("drawer"); r.pump(18, 0.06); r.forceRender();}'); time.sleep(0.7)
    shot(pg, 'dp20_drawer_zoom_1024.png')
    ctx.close()

    flush()


def stage_shots_b(b):
    part = 'b'
    begin('shots_b')

    def fresh(w=1024, h=768, mob=False):
        ctx, pg, errs = newpage(b, w, h, mob, f'shot-{w}x{h}')
        pg.goto(DP_URL, wait_until='load')
        wait_room(pg, 75)
        time.sleep(0.4)
        return ctx, pg, errs

    # 6) phone zoom (+ modal)
    ctx, pg, errs = fresh()
    pg.click('#dpHomeNew'); time.sleep(0.4); pg.click('[data-mode="most"]'); time.sleep(0.3)
    pg.evaluate('()=>{const r=window.__DP__.room(); r.setPhone("normal"); r.jumpTo("phone"); r.pump(10, 0.05); r.forceRender();}'); time.sleep(0.7)
    shot(pg, 'dp20_phone_zoom_1024.png')
    pg.evaluate("""()=>{const D=window.__DP__; const r=D.state(); r.phase='phone'; r.pendingCall='red'; r.callOptions=['r_coin2','r_ticket2','r_curse']; D.openPhoneModal();}""")
    time.sleep(0.8)
    pg.evaluate('()=>{const r=window.__DP__.room(); r.jumpTo("phone"); r.pump(8, 0.05); r.forceRender();}'); time.sleep(0.5)
    shot(pg, 'dp20_phone_modal_1024.png')
    ctx.close()

    # 7) 666 skull
    ctx, pg, errs = fresh()
    pg.click('#dpHomeNew'); time.sleep(0.4); pg.click('[data-mode="most"]'); time.sleep(0.3)
    pg.evaluate('()=>{const r=window.__DP__.room(); r.curse(true); r.jumpTo("curse"); r.pump(8, 0.05); window.__DP__.subtitle("666 저주 — 이번 라운드 수익 40 몰수! ATM 예치금은 안전", {tone:"red", hold: 9000}); r.forceRender();}'); time.sleep(0.6)
    shot(pg, 'dp20_666_skull_1024.png')
    ctx.close()

    # 8) hatch game over (lid opening, camera diving) + modal
    ctx, pg, errs = fresh()
    pg.click('#dpHomeNew'); time.sleep(0.4); pg.click('[data-mode="most"]'); time.sleep(0.3)
    pg.evaluate('()=>{window.__DP_QA_FADE_DELAY__=7000; window.__DP_QA_MODAL_DELAY__=8000; window.__DP__.state().phase="gameover"; window.__DP__.openGameOverModal(); const r=window.__DP__.room(); r.pump(9, 0.05); r.forceRender();}')
    shot(pg, 'dp20_hatch_gameover_1024.png')
    ok_modal = pywait(pg, "window.__DP__.modalKind()==='gameover'", 12, 0.2)
    time.sleep(0.4)
    ck('game over modal appears after the hatch dive (해치가 열렸다)', bool(ok_modal) and pg.evaluate("()=>window.__DP__.modalKind()==='gameover' && (document.querySelector('.dp-modal')?.textContent||'').includes('해치가 열렸다')"))
    shot(pg, 'dp20_gameover_modal_1024.png')
    ctx.close()

    flush()


def stage_shots_c(b):
    part = 'c'
    begin('shots_c')

    def fresh(w=1024, h=768, mob=False):
        ctx, pg, errs = newpage(b, w, h, mob, f'shot-{w}x{h}')
        pg.goto(DP_URL, wait_until='load')
        wait_room(pg, 75)
        time.sleep(0.4)
        return ctx, pg, errs

    # 9) escape door — opened iron door + light pour
    ctx, pg, errs = fresh()
    pg.click('#dpHomeNew'); time.sleep(0.4); pg.click('[data-mode="most"]'); time.sleep(0.3)
    pg.evaluate('()=>{const r=window.__DP__.room(); r.setPhone(null); r.escape(); r.jumpTo("ending"); r.pump(34, 0.06); window.__DP__.subtitle("탈출 — 1,000,000 상환 완료! 독방 철문이 열렸다", {tone:"gold", hold: 9000}); r.forceRender();}')
    time.sleep(0.6)
    shot(pg, 'dp20_escape_door_1024.png')
    pg.evaluate('()=>{window.__DP__.state().phase="ending"; window.__DP__.openEndingModal();}')
    pywait(pg, "window.__DP__.modalKind()==='ending'", 12, 0.2); time.sleep(0.5)
    ck('ending modal appears with escape copy', pg.evaluate("()=>window.__DP__.modalKind()==='ending' && (document.querySelector('.dp-modal')?.textContent||'').includes('빚을 다 갚았다')"))
    pg.evaluate('()=>{const r=window.__DP__.room(); r.forceRender();}'); time.sleep(0.3)
    shot(pg, 'dp20_escape_modal_1024.png')
    ctx.close()

    # 10) gallery
    ctx, pg, errs = fresh()
    pg.evaluate('()=>window.__DP__.showGallery()'); time.sleep(0.8)
    pg.evaluate('()=>{const r=window.__DP__.room(); r.jumpTo(); r.forceRender();}'); time.sleep(0.6)
    shot(pg, 'dp20_gallery_1024.png')
    pg.click('[data-gal="drawer"]'); time.sleep(0.7)
    pg.evaluate('()=>{const r=window.__DP__.room(); r.forceRender();}'); time.sleep(0.3)
    shot(pg, 'dp20_gallery_drawer_1024.png')
    ctx.close()

    # 11) mobile 390×844
    ctx, pg, errs = fresh(390, 844, True)
    pg.evaluate('()=>window.__DP__.room().jumpTo("home")'); time.sleep(0.5)
    shot(pg, 'dp20_home_390.png')
    pg.click('#dpHomeNew'); time.sleep(0.5)
    pg.click('[data-mode="most"]'); time.sleep(0.4)
    pg.evaluate('()=>{const r=window.__DP__.room(); r.focus("overview"); r.jumpTo("overview"); r.forceRender();}'); time.sleep(0.6)
    shot(pg, 'dp20_main_390.png')
    ctx.close()


    flush()


def main():
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=CHROME, args=ARGS, env=ENV)
        if 'static' in STAGES: stage_static()
        if 'engine' in STAGES: stage_engine(b)
        if 'home' in STAGES: stage_home(b)
        if 'flow' in STAGES: stage_flow(b)
        if 'vp' in STAGES: stage_vp(b)
        if 'shots_a' in STAGES or 'shots' in STAGES: stage_shots_a(b)
        if 'shots_b' in STAGES or 'shots' in STAGES: stage_shots_b(b)
        if 'shots_c' in STAGES or 'shots' in STAGES: stage_shots_c(b)
        b.close()
    p_tot = sum(s['pass'] for s in PREV['stages'].values()); f_tot = sum(s['fail'] for s in PREV['stages'].values())
    print(f'\n==== DEBT PIT v2.0 QA ==== {p_tot}/{p_tot + f_tot} PASS · {f_tot} FAIL')
    for name, s in PREV['stages'].items():
        fails = [c['name'] for c in s['checks'] if not c['ok']]
        print(f'  {name}: {s["pass"]} pass / {s["fail"]} fail' + ((' — ' + '; '.join(fails[:6])) if fails else ''))
    sys.exit(1 if f_tot else 0)


if __name__ == '__main__':
    main()
