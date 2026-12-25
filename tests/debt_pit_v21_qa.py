# DEBT PIT v2.1 — QA (1인칭 3D 독방 · 3D 결함 5건 완치 · BGM 3종 · 포스터 · 붉은 버튼 · 자동저장)
#   A) static: 20 GLB 예산 · WebP · createOscillator 0 · CC0 SFX 66 · BGM 3종 · v2.1.0 표기 · debtPit_v1_* 만 · bluffclub.* 0 · 루트 무변경
#   B) engine: v2.1.0 · deadline curve · 패턴/유물 코드경로 · continueEndless
#   C) bgm: home → ingame → escape 장면 전환 · 듀얼 audio 심리스 크로스페이드 루프 · 음소거 · 탭 hidden pause
#   D) home: 타이포그래피 메뉴 · 이어하기 요약 · 크레딧 20종(zosfas) · 큰 크레딧 문구 숨김 · 도감 20종
#   E) flow: 인트로 전화 → 3D 슬롯 CRT 7/3 선택 클릭 → 스핀 승리(LED/화면 플래시) → 붉은 버튼 유물 → 포스터/ATM 실시간 갱신
#           → 666 해골 · 서랍 접지 · 해치 샤프트 · 엔딩 무한 계속 → 자동저장/이어하기/덮어쓰기 확인 · 레트로 토글
#   F) viewport sweep 360×780 · 390×844 · 844×390 · 1024×768: 오버플로 0 · 자막/readout 겹침 0 · 에러 0
#   G) screenshots → screenshots/debt-pit-v21/
# Stages: DP_ONLY=static,engine,bgm,home,flow,vp,shots
import os, re, sys, time, json, threading, http.server, socketserver, functools, glob, hashlib, struct
sys.path.insert(0, '/workspace/.pylibs')
from playwright.sync_api import sync_playwright

ROOT = '/workspace/bluff-club'
DP = f'{ROOT}/debt-pit'
PORT = int(os.environ.get('PORT', '9472'))
OUT = f'{ROOT}/screenshots/debt-pit-v21'; os.makedirs(OUT, exist_ok=True)
RES = f'{ROOT}/tests/results'; os.makedirs(RES, exist_ok=True)
STAGES = [x.strip() for x in os.environ.get('DP_ONLY', 'static,engine,bgm,home,flow,flow2,vp,shots,shots_b,shots2').split(',') if x.strip()]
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

STATE_PATH = f'{RES}/debt_pit_v21_qa.json'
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
    print(f'[{time.time() - _T0:6.1f}s] ' + ('PASS ' if ok else 'FAIL ') + name + ((' — ' + str(detail)[:260]) if detail and not ok else ''), flush=True)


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
    path = f'{OUT}/{name}.png'
    for attempt in range(6):
        try: pg.evaluate('()=>{const r=window.__DP__ && window.__DP__.room && window.__DP__.room(); if(r) r.forceRender();}')
        except Exception: pass
        time.sleep(0.32)
        l0 = _lost(pg)
        try: pg.screenshot(path=path, timeout=90000)
        except Exception: time.sleep(0.8); continue
        after_l = _lost(pg)
        blank = False
        try:
            from PIL import Image, ImageStat
            im = Image.open(path).convert('L')
            w_, h_ = im.size
            st = ImageStat.Stat(im.crop((int(w_ * 0.2), int(h_ * 0.22), int(w_ * 0.8), int(h_ * 0.72))))
            side = ImageStat.Stat(im.crop((int(w_ * 0.02), int(h_ * 0.30), int(w_ * 0.14), int(h_ * 0.52))))
            blank = st.stddev[0] < 6.0 or side.mean[0] > 205
        except Exception: pass
        if after_l == l0 and not after_l[1] and not blank: return path
        # context dropped/restored or blank frame → wait until restored, then heal canvas textures once and retake
        pywait(pg, '()=>{const r=window.__DP__.room(); return !r.dbg().lostNow;}', 8, 0.15)
        time.sleep(0.9)
        try: pg.evaluate('()=>{const r=window.__DP__.room(); r.refreshTextures(); r.forceRender();}'); time.sleep(0.5)
        except Exception: pass
        try: pg.evaluate('()=>{const r=window.__DP__.room(); r.forceRender();}'); time.sleep(0.3)
        except Exception: pass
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


def wait_idle(pg, timeout=40):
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
LOSE_GRID = []
_L5 = ['cherry', 'lemon', 'bell', 'key', 'diamond']
for _r in range(5):
    for _c in range(5):
        LOSE_GRID.append(_L5[(_c + _r) % 5] if (_r % 2 == 0) else _L5[(_c * 2 + _r) % 5])

OVERFLOW = "() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth, over: document.documentElement.scrollWidth > window.innerWidth + 1 })"
RECT = "(sel) => { const e = document.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), right: Math.round(r.right), bottom: Math.round(r.bottom), vw: innerWidth, vh: innerHeight }; }"
INTERSECT = "([a, b]) => { const A = document.querySelector(a), B = document.querySelector(b); if (!A || !B) return null; const ra = A.getBoundingClientRect(), rb = B.getBoundingClientRect(); if (A.hidden || B.hidden) return { ow: 0, oh: 0, area: 0, hidden: true }; const w = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left); const h = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top); return { ow: Math.max(0, Math.round(w)), oh: Math.max(0, Math.round(h)), area: Math.max(0, w) * Math.max(0, h) }; }"

BUDGET = {
    'the_room.glb': 1.8, 'clover_pit_arcade.glb': 0.9, 'jennings_slot.glb': 0.6, 'hatch.glb': 0.4, 'solitary_door.glb': 0.7,
    'wooden_drawer.glb': 1.3, 'skull_salazar.glb': 1.3, 'roman_coins.glb': 0.9, 'sapphire_dice.glb': 1.7, 'horseshoe.glb': 0.5,
    'skeleton_key.glb': 0.5, 'fine_gold_bar.glb': 0.4, 'diamond.glb': 0.3, 'reception_bell.glb': 0.4, 'skull_lantern.glb': 1.7,
    'cthulhu_artifact.glb': 0.5, 'old_lock_and_key.glb': 0.6, 'vintage_telephone.glb': 1.5, 'dystopian_atm.glb': 1.5, 'gold_coin.glb': 0.5,
}
CREDITS_NEEDED = ['brewed-e', 'Klinepeter', 'BatOnDrugs', 'mvrc.art', 'Maxim Mavrichev', 'mkky', 'brtgames2019', 'ahmagh2e',
                  'jvitorsouzadesign', 'INGSOC1984', 'denis_cliofas', 'brendanwood872', 'mo7amed85', 'GetDeadEntertainment',
                  'Gektark', 'incg5764', 'KarolinaRenkiewicz', 'risteralline', 'drobluda', 'plaggy', 'congusbongus',
                  'zosfas', 'Clover Pit Arcade', 'CC BY 4.0']


# ──────────────────────────────────────────────────────────────────────────── A) static
def stage_static():
    begin('static')
    for rel in ['index.html', 'css/style.css', 'css/v2.css', 'js/app.js', 'js/data.js', 'js/engine.js', 'js/audio.js', 'js/reels.js', 'js/room3d.js',
                'assets/CREDITS.md', 'assets/vendor/three.module.js', 'assets/vendor/GLTFLoader.js']:
        ck(f'static file exists: debt-pit/{rel}', os.path.exists(f'{DP}/{rel}'))
    total = 0.0
    for f, lim in BUDGET.items():
        p = f'{DP}/assets/3d/{f}'
        ok = os.path.exists(p)
        sz = (os.path.getsize(p) / 1e6) if ok else 99
        total += sz if ok else 0
        ck(f'GLB {f} < {lim}MB', ok and sz < lim, f'{sz:.2f} MB')
    ck('20 exclusive GLB present in debt-pit/assets/3d', len(glob.glob(f'{DP}/assets/3d/*.glb')) == 20, len(glob.glob(f'{DP}/assets/3d/*.glb')))
    ck(f'20 GLB total size light (< 10.5MB) — {total:.2f}MB', total < 10.5, round(total, 2))
    bad = []; mimetypes = set(); tri = {}
    for p in sorted(glob.glob(f'{DP}/assets/3d/*.glb')):
        d = open(p, 'rb').read()
        magic, ver, length = struct.unpack_from('<III', d, 0)
        if magic != 0x46546C67 or length != len(d): bad.append(os.path.basename(p) + ':magic')
        jl, jt = struct.unpack_from('<II', d, 12)
        js = json.loads(d[20:20 + jl].decode('utf-8'))
        for im in js.get('images', []): mimetypes.add(im.get('mimeType'))
        t = 0
        for m in js.get('meshes', []):
            for pr in m['primitives']:
                t += js['accessors'][pr['indices']]['count'] // 3 if 'indices' in pr else js['accessors'][pr['attributes']['POSITION']]['count'] // 3
        tri[os.path.basename(p)] = t
    ck('every GLB is valid glTF 2.0 binary', len(bad) == 0, bad[:4])
    ck('every embedded texture is image/webp', mimetypes == {'image/webp'}, sorted(mimetypes))
    ck('arcade cabinet GLB light (tris < 6000)', tri.get('clover_pit_arcade.glb', 9e9) < 6000, tri.get('clover_pit_arcade.glb'))
    ck('skull/lantern/dice decimation kept reasonable (< 40k tris)', max(tri.get('skull_salazar.glb', 0), tri.get('skull_lantern.glb', 0), tri.get('sapphire_dice.glb', 0)) < 40000, (tri.get('skull_salazar.glb'), tri.get('skull_lantern.glb'), tri.get('sapphire_dice.glb')))

    srcs = ''
    for p in glob.glob(f'{DP}/js/*.js') + glob.glob(f'{DP}/css/*.css') + [f'{DP}/index.html']:
        srcs += open(p, encoding='utf-8').read() + '\n'
    ck('createOscillator / AudioContext 0 hits in debt-pit', len(re.findall(r'createOscillator|AudioContext|webkitAudioContext|OscillatorNode', srcs)) == 0)
    idx = open(f'{DP}/index.html', encoding='utf-8').read()
    appjs = open(f'{DP}/js/app.js', encoding='utf-8').read()
    r3 = open(f'{DP}/js/room3d.js', encoding='utf-8').read()
    dataj = open(f'{DP}/js/data.js', encoding='utf-8').read()
    aud = open(f'{DP}/js/audio.js', encoding='utf-8').read()
    ck('no competitor name in index.html / visible menu text', 'clover' not in idx.lower())
    ck('Clover Pit Arcade only as CC BY credit/asset title (room3d GALLERY + CREDITS)', r3.count('Clover Pit Arcade') >= 1 and 'zosfas' in r3 and 'Clover Pit Arcade' in open(f'{DP}/assets/CREDITS.md', encoding='utf-8').read())
    ck('no bluff-club SFX referenced in debt-pit', len(re.findall(r'slot_jackpot_user|jp_(spin|lever|stop|tick|mech|rattle|lose|gong|coin|ticket|bell)|bluff-club/assets/sfx', srcs)) == 0)
    dp_sfx = set(os.path.basename(x) for x in glob.glob(f'{DP}/assets/sfx/*.mp3'))
    bc = {}
    for x in glob.glob(f'{ROOT}/assets/sfx/*.mp3'):
        bc[hashlib.md5(open(x, 'rb').read()).hexdigest()] = os.path.basename(x)
    dp_h = {hashlib.md5(open(f'{DP}/assets/sfx/{f}', 'rb').read()).hexdigest(): f for f in dp_sfx}
    reused = [dp_h[h] for h in dp_h if h in bc]
    ck(f'debt-pit SFX ({len(dp_sfx)} mp3) zero byte-identical to bluff-club SFX', len(reused) == 0, reused[:5])
    ck('debt-pit SFX >= 60 real CC0 recordings', len(dp_sfx) >= 60, len(dp_sfx))
    names = [n for n in re.findall(r"'([a-z0-9_]+\.mp3)'", aud) if not n.endswith('_bgm.mp3')]
    missing = [n for n in set(names) if not os.path.exists(f'{DP}/assets/sfx/{n}')]
    ck('every audio.js MAP file exists on disk', len(missing) == 0, missing[:6])
    # BGM files
    for f, lo, hi in [('home_bgm.mp3', 0.9, 1.3), ('ingame_bgm.mp3', 0.75, 1.1), ('escape_bgm.mp3', 0.9, 1.3)]:
        p = f'{DP}/assets/bgm/{f}'
        ok = os.path.exists(p) and lo <= os.path.getsize(p) / 1e6 <= hi
        ck(f'BGM {f} exists & size {lo}~{hi}MB', ok, round(os.path.getsize(p) / 1e6, 2) if os.path.exists(p) else 'missing')
    ck('audio.js dual-<audio> seamless crossfade loop (XFADE_LOOP 3.5s · XFADE_SCENE 1.5s)', 'XFADE_LOOP = 3.5' in aud and 'XFADE_SCENE = 1.5' in aud and 'new Audio(BGM_BASE' in aud and 'loop = false' in aud)
    ck('audio.js BGM 3 scenes + visibility pause + mute', all(k in aud for k in ['home_bgm.mp3', 'ingame_bgm.mp3', 'escape_bgm.mp3', 'setHidden(', 'setMuted(']))
    ck("app.js never loops 'amb' anymore (BGM replaces room drone)", "audio.loop('amb'" not in appjs and "stopLoop('amb')" not in appjs)
    ck('app.js BGM wired: bgm.play(home/ingame/escape) + visibilitychange + setHidden', all(k in appjs for k in ["bgm.play('home')", "bgm.play('escape')", "bgm.setHidden(document.hidden)"]))
    lskeys = set(re.findall(r"'(debtPit_v1_[a-zA-Z0-9_]+)'", srcs))
    ck('localStorage prefix debtPit_v1_* only', 'debtPit_v1_run' in lskeys and 'debtPit_v1_records' in lskeys and 'debtPit_v1_retro' in lskeys, sorted(lskeys))
    ck('debt-pit source never touches bluffclub.* keys', len(re.findall(r'bluffclub\.', srcs)) == 0)
    ck('debt-pit standalone: no imports from bluff-club app js', "from '../../js/" not in srcs and 'from "../js/' not in srcs)
    creds = open(f'{DP}/assets/CREDITS.md', encoding='utf-8').read() + appjs + srcs
    missc = [n for n in CREDITS_NEEDED if n not in creds]
    ck('credits: all 20 Sketchfab authors (incl. zosfas) + CC BY 4.0 + BGM section present', len(missc) == 0 and 'BGM' in open(f'{DP}/assets/CREDITS.md', encoding='utf-8').read(), missc)
    ck('app.js CREDIT_URL has 20+ sketchfab sources', len(re.findall(r'https://sketchfab\.com/3d-models/', appjs)) >= 20, len(re.findall(r'https://sketchfab\.com/3d-models/', appjs)))
    ck('room3d.js loads all 20 exclusive GLB files', all(f in r3 for f in BUDGET.keys()))
    ck('room3d.js single WebGLRenderer + forceContextLoss dispose', r3.count('new T.WebGLRenderer') == 1 and 'forceContextLoss' in r3)
    ck('room3d.js adaptive low-power quality path (softGpu / applyQuality)', 'softGpu' in r3 and 'applyQuality' in r3 and 'WEBGL_debug_renderer_info' in r3)
    ck('room3d.js v2.1: posters + ATM CRT + LED + red button + hatch shaft + arcade', all(s in r3 for s in ['updatePosters', 'updateAtm', 'drawLed', 'pressButton', 'dbgHatch', 'hatchShaft', 'redButtonDome', 'clover_pit_arcade.glb']))
    ck('room3d.js retro displays: NearestFilter + low-res canvases + scanline finish', 'T.NearestFilter' in r3 and 'retroFinish' in r3 and 'generateMipmaps = false' in r3)
    ck('reels.js overlay hook for 3D slot screen (7/3 choice · win flash)', 'this.overlay' in open(f'{DP}/js/reels.js', encoding='utf-8').read() and 'overlay = (g, W, H)' in appjs)
    ck('retro filter CSS + toggle (dp-retro-fx · dp-noretro)', 'dp-retro-fx' in open(f'{DP}/css/v2.css', encoding='utf-8').read() and 'dp-noretro' in open(f'{DP}/css/v2.css', encoding='utf-8').read() and 'toggleRetro' in appjs and 'id="dpRetro"' in idx)
    ck('big credit line removed from help/records modals (#40502)', 'dp-help-credit' not in appjs and '실사 3D 19종' not in appjs and '3D 실사 모델 19종' not in appjs)
    # version
    ck("data.js DP_VERSION '2.1.0' / DP_LABEL 'v2.1.0'", "DP_VERSION = '2.1.0'" in dataj and "DP_LABEL = 'v2.1.0'" in dataj)
    ck('index.html title/brand v2.1.0 + v2.css + ?v=2.1.0', 'v2.1.0' in idx and 'css/v2.css?v=2.1.0' in idx and 'js/app.js?v=2.1.0' in idx)
    ck('app.js module imports pinned ?v=2.1.0 (data/engine/audio/reels/room3d)', all(f"'./{m}.js?v=2.1.0'" in appjs for m in ['data', 'engine', 'audio', 'reels', 'room3d']))
    ck('index.html markup: typography menu · slot hit overlay · intro answer/skip · retro toggle', all(s in idx for s in ['dp-menu', 'dp-mitem', 'dpSlotHit', 'dpIntroAnswer', 'dpIntroSkip', 'id="dpRetro"']))
    ck('home: 벅샷 룰렛 link + 크레딧 미니 링크 + 20 MODELS', 'id="dpHomeBack" href="../"' in idx and 'id="dpHomeCredits"' in idx and '20 MODELS' in idx)
    charms_block = dataj[dataj.index('export const CHARMS = ['):dataj.index('export const CHARM = ')]
    ids = re.findall(r"\{ id: '([a-z0-9_]+)', name: '", charms_block)
    eng = open(f'{DP}/js/engine.js', encoding='utf-8').read()
    nocode = [i for i in ids if ("'" + i + "'") not in eng]
    ck('charms >= 40 and every charm id has code path in engine.js', len(ids) >= 40 and len(nocode) == 0, (len(ids), nocode[:4]))
    ck('engine.js v1.0 logic intact (findPatterns/startRound/endRound/payDebtNow/chooseCall/continueEndless)', all(s in eng for s in ['export function findPatterns', 'startRound(', 'endRound(', 'payDebtNow(', 'chooseCall(', 'continueEndless(']))
    # bluff-club root untouched
    vj = json.load(open(f'{ROOT}/version.json', encoding='utf-8'))
    ck('bluff-club root version.json unchanged (v:33 v3.5.4)', vj.get('v') == 33 and vj.get('label') == 'v3.5.4', f"{vj.get('v')} {vj.get('label')}")
    upd = open(f'{ROOT}/js/core/update.js', encoding='utf-8').read()
    ck('bluff-club update.js APP_VERSION 33 / v3.5.4 untouched', 'APP_VERSION = 33' in upd and "APP_LABEL = 'v3.5.4'" in upd)
    rvine = open(f'{ROOT}/index.html', encoding='utf-8').read()
    ck('bluff-club index.html still links css/v354.css?v=3.5.4', 'css/v354.css?v=3.5.4' in rvine)
    flush()


# ──────────────────────────────────────────────────────────────────────────── B) engine in-page
ENGINE_JS = r"""
async () => {
  const D = window.__DP__.data, E = window.__DP__.engine;
  const out = []; const ok = (name, cond, detail) => out.push({ name, ok: !!cond, detail: detail == null ? '' : String(detail).slice(0, 240) });
  ok('v2.1.0 label', window.__DP__.version === '2.1.0' && window.__DP__.label === 'v2.1.0', window.__DP__.version);
  ok('deadline curve D1..D9', [1,2,3,4,5,6,7,8,9].map(D.deadlineDebt).join(',') === '75,200,666,2222,12500,33333,66666,200000,1000000', [1,2,3,4,5,6,7,8,9].map(D.deadlineDebt));
  ok('11 patterns defined', D.PATTERNS.length === 11, D.PATTERNS.length);
  ok('20 gallery models (incl. arcade cabinet)', window.__DP__.room().gallery.length === 20, window.__DP__.room().gallery.length);
  ok('arcade cabinet listed as GALLERY entry with CC BY author zosfas', window.__DP__.room().gallery.some(g => g.id === 'arcade' && /Clover Pit Arcade/.test(g.en) && g.by === 'zosfas'));
  return out;
}
"""


def stage_engine(b):
    begin('engine')
    ctx, pg, errs = newpage(b, 1024, 768, False, 'engine')
    pg.goto(DP_URL); wait_room(pg); time.sleep(0.8)
    res = pg.evaluate(ENGINE_JS)
    for r in res: ck('engine: ' + r['name'], r['ok'], r['detail'])
    ok, e = noerrs(pg, errs); ck('engine page: console errors 0', ok, e)
    ctx.close(); flush()


# ──────────────────────────────────────────────────────────────────────────── C) bgm
def stage_bgm(b):
    begin('bgm')
    ctx, pg, errs = newpage(b, 1024, 768, False, 'bgm')
    pg.goto(DP_URL); wait_room(pg); time.sleep(1.4)
    st = pg.evaluate('window.__DP__.bgmState()')
    ck('BGM: home scene playing on home screen', st['scene'] == 'home' and st['playing'][0] and st['volumes'][0] > 0.01, st)
    # enter room → ingame
    pg.evaluate('()=>{ window.__DP__.newRun(); window.__DP__.enterRoom(); window.__DP__.finishIntro(true); }'); time.sleep(1.6)
    st2 = pg.evaluate('window.__DP__.bgmState()')
    ck('BGM: ingame scene after entering room', st2['scene'] == 'ingame' and any(st2['playing']), st2)
    # simulated seek near end → next pass pre-starts 3.5s early (seamless crossfade)
    # (정적 서버는 Range 요청이 없어 seek 이 0으로 리셋되므로, 현재 트랙의 duration/currentTime 을 끝 3.2초 전으로 가상 오버라이드)
    pg.evaluate("""()=>{ const b = window.__DP__.bgm; const s = b.slots['ingame']; const cur = s.a[s.cur]; Object.defineProperty(cur, 'duration', { configurable: true, get: () => 60 }); Object.defineProperty(cur, 'currentTime', { configurable: true, get: () => 56.8 }); }""")
    time.sleep(1.2)
    st3 = pg.evaluate('window.__DP__.bgmState()')
    ck('BGM: dual-audio seamless crossfade starts ~3.5s before end (looping + both passes playing)', st3['looping'] and st3['playing'][0] and st3['playing'][1], st3)
    time.sleep(3.2)
    st4 = pg.evaluate('window.__DP__.bgmState()')
    ck('BGM: after crossfade one pass continues (no gap: still playing, looping reset)', any(st4['playing']) and not st4['looping'], st4)
    ck('BGM: crossfade volumes moved through overlap (nxt > 0 mid-fade)', st3['volumes'][1] > 0 and st3['volumes'][0] < 0.4, st3['volumes'])
    # ending → escape bgm
    pg.evaluate('()=>{ const r = window.__DP__.room(); r.escape(); window.__DP__.openEndingModal(); }'); time.sleep(1.1)
    st5 = pg.evaluate('window.__DP__.bgmState()')
    ck('BGM: escape scene on ending', st5['scene'] == 'escape' and any(st5['playing']), st5)
    pg.evaluate('()=>window.__DP__.closeModal()')
    # mute
    pg.evaluate('()=>document.querySelector("#dpMute").click()'); time.sleep(0.4)
    st6 = pg.evaluate('window.__DP__.bgmState()')
    ck('BGM: mute toggle pauses BGM (muted)', st6['muted'] and not any(st6['playing']), st6)
    pg.evaluate('()=>document.querySelector("#dpMute").click()'); time.sleep(0.5)
    st7 = pg.evaluate('window.__DP__.bgmState()')
    ck('BGM: unmute resumes current scene', (not st7['muted']) and any(st7['playing']), st7)
    # hidden tab → pause, visible → resume
    pg.evaluate("()=>{ Object.defineProperty(document,'hidden',{configurable:true,get:()=>true}); document.dispatchEvent(new Event('visibilitychange')); }"); time.sleep(0.4)
    st8 = pg.evaluate('window.__DP__.bgmState()')
    ck('BGM: tab hidden → immediate pause', st8['hidden'] and not any(st8['playing']), st8)
    pg.evaluate("()=>{ Object.defineProperty(document,'hidden',{configurable:true,get:()=>false}); document.dispatchEvent(new Event('visibilitychange')); }"); time.sleep(0.6)
    st9 = pg.evaluate('window.__DP__.bgmState()')
    ck('BGM: tab visible → resumes', (not st9['hidden']) and any(st9['playing']), st9)
    ok, e = noerrs(pg, errs); ck('bgm page: console errors 0', ok, e)
    ctx.close(); flush()


# ──────────────────────────────────────────────────────────────────────────── D) home
def stage_home(b):
    begin('home')
    ctx, pg, errs = newpage(b, 1024, 768, False, 'home')
    pg.goto(DP_URL); wait_room(pg); time.sleep(1.6)
    ck('home screen is first screen', pg.evaluate('window.__DP__.screen()') == 'home')
    ck('home: 3D room loaded 20/20', pg.evaluate('window.__DP__.room().loaded().length') == 20, pg.evaluate('window.__DP__.room().loaded().length'))
    ck('home: status text shows 20/20', '20/20' in (pg.evaluate("()=>document.querySelector('#dpHomeStatus').textContent") or ''))
    ck('home: typography menu items (새 게임/이어하기/3D 도감/기록/규칙/벅샷 룰렛)', all(pg.evaluate(f"()=>!!document.querySelector('{s}')") for s in ['#dpHomeNew', '#dpHomeContinue', '#dpHomeGallery', '#dpHomeRecords', '#dpHomeHelp', '#dpHomeBack']))
    ck('home: continue disabled without save + sub NO SAVE', pg.evaluate("()=>document.querySelector('#dpHomeContinue').disabled") and pg.evaluate("()=>document.querySelector('#dpHomeContinueSub').textContent") == 'NO SAVE')
    ck('home: version badge DEBT PIT · v2.1.0', 'v2.1.0' in pg.evaluate("()=>document.querySelector('.dp-home-ver').textContent"))
    ck('home: no boxy home buttons (.dp-hbtn removed) + tiny credit link', pg.evaluate("()=>!document.querySelector('.dp-hbtn') && !!document.querySelector('#dpHomeCredits')"))
    ck('home: 벅샷 룰렛 link href ../', pg.evaluate("()=>document.querySelector('#dpHomeBack').getAttribute('href')") == '../')
    # credits modal
    pg.evaluate("()=>document.querySelector('#dpHomeCredits').click()"); time.sleep(0.5)
    mtxt = pg.evaluate("()=>document.querySelector('#dpModalRoot').innerText || ''")
    ck('credits modal: 20종 header + Clover Pit Arcade / zosfas + BGM 3종 + v2.1.0', all(s in mtxt for s in ['20종', 'Clover Pit Arcade', 'zosfas', 'BGM 3종', 'v2.1.0']))
    ck('credits modal: sketchfab links >= 20 rows', pg.evaluate("()=>document.querySelectorAll('#dpModalRoot a[href*=sketchfab]').length") >= 20, pg.evaluate("()=>document.querySelectorAll('#dpModalRoot a[href*=sketchfab]').length"))
    pg.evaluate("()=>window.__DP__.closeModal()"); time.sleep(0.2)
    # help modal: big credit line hidden
    pg.evaluate("()=>window.__DP__.showHelpModal()"); time.sleep(0.4)
    htxt = pg.evaluate("()=>document.querySelector('#dpModalRoot').innerText || ''")
    ck('help modal: big "실사 3D 19종 … 전체 크레딧 보기" line removed', ('실사 3D' not in htxt) and ('전체 크레딧 보기' not in htxt) and pg.evaluate("()=>!document.querySelector('.dp-help-credit')"))
    pg.evaluate("()=>window.__DP__.closeModal()"); time.sleep(0.2)
    # gallery
    pg.evaluate("()=>window.__DP__.showGallery()"); time.sleep(1.2)
    ck('gallery: 20 model chips listed', pg.evaluate("()=>document.querySelectorAll('#dpGalList button').length") == 20, pg.evaluate("()=>document.querySelectorAll('#dpGalList button').length"))
    ck('gallery: 아케이드 슬롯 캐비닛 entry present', '아케이드 슬롯 캐비닛' in pg.evaluate("()=>document.querySelector('#dpGalList').innerText"))
    pg.evaluate("()=>document.querySelector('#dpGalBack').click()"); time.sleep(0.5)
    ck('gallery back → home', pg.evaluate('window.__DP__.screen()') == 'home')
    ok, e = noerrs(pg, errs); ck('home page: console errors 0', ok, e)
    ctx.close(); flush()


# ──────────────────────────────────────────────────────────────────────────── E) flow
def stage_flow(b):
    begin('flow')
    ctx, pg, errs = newpage(b, 1024, 768, False, 'flow')
    pg.goto(DP_URL); wait_room(pg); time.sleep(1.2)

    # 1) new game → intro phone
    pg.evaluate("()=>document.querySelector('#dpHomeNew').click()"); time.sleep(0.9)
    ck('new game → intro active (phone ringing)', pg.evaluate('window.__DP__.introActive()') is True)
    ck('intro: subtitle asks to answer the phone', '전화' in (pg.evaluate('window.__DP__.subtitleText()') or ''), pg.evaluate('window.__DP__.subtitleText()'))
    ck('intro: phone ring loop active (room state ring=normal)', pg.evaluate('window.__DP__.room().state().ring') == 'normal')
    ck('intro: [전화 받기] + [건너뛰기] buttons visible', pg.evaluate("()=>!document.querySelector('#dpIntroAnswer').hidden && !document.querySelector('#dpIntroSkip').hidden"))
    ck('intro: 7/3 choice hidden during intro (phase roundChoice blocked)', pg.evaluate('window.__DP__.slot().mode') == 'reels')
    # answer phone via button
    pg.evaluate("()=>document.querySelector('#dpIntroAnswer').click()"); time.sleep(0.6)
    ck('intro: answer → modal intro with 3 monitor lines', pg.evaluate('window.__DP__.modalKind()') == 'intro' and pg.evaluate("()=>document.querySelectorAll('.dp-intro-bubble p').length") == 3)
    pywait(pg, "()=>Array.from(document.querySelectorAll('.dp-intro-bubble p')).length===3 && Array.from(document.querySelectorAll('.dp-intro-bubble p')).every(e=>getComputedStyle(e).opacity==='1')", 25, 0.3)
    ck('intro: all 3 lines revealed (opacity 1)', pg.evaluate("()=>Array.from(document.querySelectorAll('.dp-intro-bubble p')).every(e=>getComputedStyle(e).opacity==='1')"), pg.evaluate("()=>Array.from(document.querySelectorAll('.dp-intro-bubble p')).map(e=>getComputedStyle(e).opacity)"))
    ck('intro: line 3 mentions 1,000,000 & 철문', '1,000,000' in pg.evaluate("()=>document.querySelectorAll('.dp-intro-bubble p')[2].textContent"))
    ck('intro: ring stopped after answering', pg.evaluate('window.__DP__.room().state().ring') is None)
    pg.evaluate("()=>document.querySelector('[data-intro=\"start\"]').click()"); time.sleep(0.7)
    ck('intro finish → phase roundChoice & intro off', pg.evaluate('window.__DP__.introActive()') is False and pg.evaluate('window.__DP__.state().phase') == 'roundChoice')
    ck('round choice moved onto 3D slot CRT screen (mode=choice, DOM overlay hidden)', pg.evaluate('window.__DP__.slot().mode') == 'choice' and pg.evaluate("()=>document.querySelector('#dpRoundChoice').hidden"))
    ck('intro saved (introDone) in debtPit_v1_run', json.loads(pg.evaluate("()=>localStorage.getItem('debtPit_v1_run')") or '{}').get('introDone') is True)

    # 2) choice via real click on left half of the 3D screen quad
    pg.evaluate("()=>{ const r=window.__DP__.room(); r.focus('slot'); r.jumpTo('slot'); window.__DP__.refreshSlotScreen(); window.__DP__.updateSlotHitOverlay(); }"); time.sleep(0.9)
    q = pg.evaluate('window.__DP__.room().screenQuad()')
    cx = (q[0]['x'] + q[1]['x'] + q[2]['x'] + q[3]['x']) / 4; cy = (q[0]['y'] + q[1]['y'] + q[2]['y'] + q[3]['y']) / 4
    lx = (q[0]['x'] + q[3]['x']) / 2; w0 = ((q[1]['x'] - q[0]['x']) + (q[2]['x'] - q[3]['x'])) / 2
    h0 = ((q[3]['y'] - q[0]['y']) + (q[2]['y'] - q[1]['y'])) / 2
    quad_ok = w0 > 240
    ck('3D slot screen quad is large enough to read (width>240px)', quad_ok, round(w0, 1))
    ck('slot hit overlay positioned over the 3D screen', pg.evaluate("()=>{const e=document.querySelector('#dpSlotHit'); return e.classList.contains('on') && Math.abs(parseInt(e.style.width)-" + str(int(w0)) + ")<14 && Math.abs(parseInt(e.style.height)-" + str(int(h0)) + ")<14;}"), pg.evaluate("()=>{const e=document.querySelector('#dpSlotHit'); return [e.className, e.style.left, e.style.top, e.style.width, e.style.height];}"))
    coins0 = pg.evaluate('window.__DP__.state().coins')
    FX = lx + w0 * 0.25; FY = cy
    pg.mouse.click(FX, FY); time.sleep(0.9)
    ck('click left half of CRT screen → 7 SPINS chosen, phase playing', pg.evaluate('window.__DP__.state().phase') == 'playing' and pg.evaluate('window.__DP__.state().spinsLeft') == 7, (pg.evaluate('window.__DP__.state().phase'), pg.evaluate('window.__DP__.state().spinsLeft')))
    ck('7 SPINS round mode set (most · roundTickets 1)', pg.evaluate('window.__DP__.state().roundMode') == 'most' and pg.evaluate('window.__DP__.state().roundTickets') == 1)
    ck('round start keeps overview camera (not forced into slot)', pg.evaluate('window.__DP__.room().state().focus') == 'overview', pg.evaluate('window.__DP__.room().state().focus'))

    # 3) forced win spin
    pg.evaluate('window.__DP__.setSpeed(0.5)')
    pg.evaluate('(g)=>window.__DP__.forceNext({grid:g, curse:false})', WIN_VEE)
    pg.evaluate('()=>window.__DP__.doSpin()'); time.sleep(0.4)
    ck('spin → camera zooms to slot view', pg.evaluate('window.__DP__.room().state().focus') == 'slot')
    win_seen = None
    t0 = time.time()
    while time.time() - t0 < 40:
        s = pg.evaluate('window.__DP__.slot()')
        if s.get('win') and s['win'].get('text'):
            win_seen = s['win']['text']; break
        time.sleep(0.15)
    ck('3D screen shows live win flash text', win_seen is not None and '+' in str(win_seen), win_seen)
    ledv = pg.evaluate('window.__DP__.slot().led') or ''
    ck('top LED marquee updated with win amount (>0)', re.match(r'^\+\d', ledv) is not None and int(re.sub(r'[^0-9]', '', ledv) or 0) > 0, ledv)
    wait_idle(pg); time.sleep(0.5)
    st = pg.evaluate('window.__DP__.state()')
    ck('win spin paid out (coins rose vs after-cost)', st['coins'] > coins0, (coins0, st['coins']))
    ck('spin left = 6 & record totalSpins counted', st['spinsLeft'] == 6 and pg.evaluate('window.__DP__.records().totalSpins') >= 1, (st['spinsLeft'], pg.evaluate('window.__DP__.records().totalSpins')))
    sv = json.loads(pg.evaluate("()=>localStorage.getItem('debtPit_v1_run')") or '{}')
    ck('autosave after spin (debtPit_v1_run has phase playing + spinsLeft 6 + same coins)', sv.get('phase') == 'playing' and sv.get('spinsLeft') == 6 and sv.get('coins') == st['coins'], (sv.get('phase'), sv.get('spinsLeft'), sv.get('coins'), st['coins']))

    # 4) red button — charm button press
    pg.evaluate("()=>window.__DP__.giveCharm('silver_liner')"); time.sleep(0.4)
    ck('button charm charged → 3D red button glows (btnReady)', pg.evaluate('window.__DP__.room().state().btnReady') is True)
    dl = pg.evaluate('window.__DP__.room().dbgLayout()')
    dc = pg.evaluate('(p)=>window.__DP__.room().dbgProject(p[0],p[1],p[2])', dl['domeCenter'])
    over_canvas = pg.evaluate('(p)=>{const e=document.elementFromPoint(p[0],p[1]); return e && (e.id==="dpRoom" || e.closest("#dpSlotHit")!==null);}', dc[:2])
    before = pg.evaluate('window.__DP__.state().pendingLuck')
    if over_canvas:
        pg.mouse.click(dc[0], dc[1]); time.sleep(0.5)
        how = 'mouse-click@%d,%d' % (dc[0], dc[1])
    else:
        pg.evaluate("()=>window.__DP__.handlePick('slotbtn')"); time.sleep(0.5)
        how = 'handlePick (dome under HUD at %d,%d)' % (dc[0], dc[1])
    ch = pg.evaluate('()=>window.__DP__.state().charms.map(c=>[c.id,c.charge])')
    ck(f'red button press fires charged [버튼] charm ({how})', pg.evaluate('window.__DP__.state().pendingLuck') == before + 7 and ch and ch[-1][1] == 0, (before, pg.evaluate('window.__DP__.state().pendingLuck'), ch))
    ck('red button press announces result in subtitle', '발동' in (pg.evaluate('window.__DP__.subtitleText()') or ''), pg.evaluate('window.__DP__.subtitleText()'))
    ck('button glow off after discharge', pg.evaluate('window.__DP__.room().state().btnReady') is False)
    pg.evaluate("()=>window.__DP__.handlePick('slotbtn')"); time.sleep(0.3)
    ck('red button with no charged charm → toast guidance (no crash)', '유물' in (pg.evaluate("()=>document.querySelector('#dpToastRoot').innerText") or ''))

    # 5) live displays — posters + ATM CRT
    a1 = pg.evaluate('window.__DP__.room().dbgAtm().sig')
    ck('ATM CRT canvas painted with live data (rounds/debt/atm/rate/est)', bool(a1) and 'roundsLeft' in a1 and 'debt' in a1, a1[:80])
    ck('ATM CRT · sign · 기한 보너스 · 티켓 박스 canvases exist with bitmap content', pg.evaluate('()=>{const d=window.__DP__.room().dbgAtm(); return [d.doc.w,d.sign.w].join(",")}') == '420,340', pg.evaluate('()=>{const d=window.__DP__.room().dbgAtm(); return [d.doc.w,d.sign.w]}'))
    pin = pg.evaluate('window.__DP__.room().dbgPoster()')
    ck('wall posters (symbol table L / 11-pattern table R) mounted & textured 400px low-res', pin['L']['mapok'] and pin['R']['mapok'] and pin['L']['img'][0] == 400 and pin['R']['img'][0] == 400, (pin['L']['img'], pin['R']['img']))
    pg.evaluate('()=>window.__DP__.grantTickets(3)'); time.sleep(0.4)
    a2 = pg.evaluate('window.__DP__.room().dbgAtm().sig')
    ck('ATM CRT / 티켓 박스 repaint live when tickets change (실시간 갱신)', a2 != a1 and 'tickets' in a2, (a1[-40:], a2[-40:]))
    pg.evaluate('()=>window.__DP__.grantTickets(-3)'); time.sleep(0.3)
    sig_post = pg.evaluate('()=>{const r=window.__DP__.room(); return [r.updatePosters({symbols:[{id:"cherry",name:"체리",color:"#e33",unit:12,prob:15.2}],patterns:[{id:"vee",name:"VEE",kr:"브이",mult:1,locked:false}],deadline:1,cursePct:0}), r.dbgPoster().L.mapok];}')
    ck('poster canvases repaint on data change (updatePosters returns true)', sig_post[0] is True and sig_post[1] is True, sig_post)
    pg.evaluate('()=>window.__DP__.updateRoomDisplays()'); time.sleep(0.3)

    ok, e = noerrs(pg, errs); ck('flow page: console errors 0', ok, e)
    ctx.close(); flush()


# ──────────────────────────────────────────────────────────────────────────── E2) flow2 (round end · free spin · home · ending)
def stage_flow2(b):
    begin('flow2')
    ctx, pg, errs = newpage(b, 1024, 768, False, 'flow2')
    pg.goto(DP_URL); wait_room(pg); time.sleep(1.2)
    pg.evaluate("()=>{ window.__DP__.newRun(); window.__DP__.enterRoom(); window.__DP__.finishIntro(true); }"); time.sleep(0.8)
    pg.evaluate("()=>{ const r=window.__DP__.room(); r.focus('slot'); r.jumpTo('slot'); window.__DP__.refreshSlotScreen(); window.__DP__.updateSlotHitOverlay(); }"); time.sleep(0.7)
    q = pg.evaluate('window.__DP__.room().screenQuad()')
    cx = (q[0]['x'] + q[1]['x'] + q[2]['x'] + q[3]['x']) / 4; cy = (q[0]['y'] + q[1]['y'] + q[2]['y'] + q[3]['y']) / 4
    lx = (q[0]['x'] + q[3]['x']) / 2; w0 = ((q[1]['x'] - q[0]['x']) + (q[2]['x'] - q[3]['x'])) / 2
    FX = lx + w0 * 0.25
    pg.evaluate('()=>window.__DP__.setSpeed(0.7)')
    pg.mouse.click(FX, cy); time.sleep(0.9)
    ck('[flow2] click left half of CRT screen → 7 SPINS start', pg.evaluate('window.__DP__.state().phase') == 'playing' and pg.evaluate('window.__DP__.state().spinsLeft') == 7, (pg.evaluate('window.__DP__.state().phase'), pg.evaluate('window.__DP__.state().spinsLeft')))

    # 6) round end → ticket dispenser, overview camera, autosave
    pg.evaluate('()=>{ window.__DP__.state().spinsLeft = 1; }')
    pg.evaluate('(g)=>window.__DP__.forceNext({grid:g, curse:false})', LOSE_GRID)
    tk0 = pg.evaluate('window.__DP__.state().tickets')
    pg.evaluate('()=>window.__DP__.doSpin()')
    t0 = time.time()
    while time.time() - t0 < 45:
        if not pg.evaluate('window.__DP__.isBusy()'): break
        time.sleep(0.2)
    time.sleep(0.9)
    st2 = pg.evaluate('window.__DP__.state()')
    ck('lose spin → round end → phase roundChoice, next round', st2['phase'] == 'roundChoice' and st2['round'] == 2, (st2['phase'], st2['round']))
    ck('round end grants completion ticket (+1)', st2['tickets'] == tk0 + 1, (tk0, st2['tickets']))
    ck('round end returns camera to overview', pg.evaluate('window.__DP__.room().state().focus') == 'overview', pg.evaluate('window.__DP__.room().state().focus'))
    ck('round end LED shows ticket gain', 'T' in (pg.evaluate('window.__DP__.slot().led') or ''), pg.evaluate('window.__DP__.slot().led'))
    sv2 = json.loads(pg.evaluate("()=>localStorage.getItem('debtPit_v1_run')") or '{}')
    ck('autosave after round end (round 2, phase roundChoice)', sv2.get('phase') == 'roundChoice' and sv2.get('round') == 2, (sv2.get('phase'), sv2.get('round')))

    # 7) free spin when coins < cost
    pg.evaluate('()=>{ window.__DP__.state().coins = 0; window.__DP__.renderAll(); }'); time.sleep(0.4)
    ck('0 coins in roundChoice: spin button disabled · CRT screen offers 무료 1 SPIN (mode=choice)', pg.evaluate("()=>document.querySelector('#dpSpinBtn').disabled") and pg.evaluate('window.__DP__.slot().mode') == 'choice')
    ck('DOM free-spin button no longer used (choice on 3D screen)', pg.evaluate("()=>document.querySelector('#dpFreeSpinBtn').hidden"))
    pg.evaluate("()=>{ const r=window.__DP__.room(); r.focus('slot'); r.jumpTo('slot'); window.__DP__.refreshSlotScreen(); window.__DP__.updateSlotHitOverlay(); }"); time.sleep(0.8)
    q = pg.evaluate('window.__DP__.room().screenQuad()')
    cx = (q[0]['x'] + q[1]['x'] + q[2]['x'] + q[3]['x']) / 4; cy = (q[0]['y'] + q[1]['y'] + q[2]['y'] + q[3]['y']) / 4
    lx = (q[0]['x'] + q[3]['x']) / 2; w0 = ((q[1]['x'] - q[0]['x']) + (q[2]['x'] - q[3]['x'])) / 2
    FX = lx + w0 * 0.25
    pg.mouse.click(FX, cy); time.sleep(0.9)   # click CRT screen → free spin start
    ck('click CRT screen with 0 coins → free spin starts', pg.evaluate('window.__DP__.state().phase') == 'playing' and pg.evaluate('window.__DP__.state().spinsLeft') == 1, (pg.evaluate('window.__DP__.state().phase'), pg.evaluate('window.__DP__.state().spinsLeft')))
    # finish this free spin → round 3
    pg.evaluate('(g)=>window.__DP__.forceNext({grid:g, curse:false})', LOSE_GRID)
    pg.evaluate('()=>window.__DP__.doSpin()')
    t0 = time.time()
    while time.time() - t0 < 45:
        if not pg.evaluate('window.__DP__.isBusy()'): break
        time.sleep(0.2)
    time.sleep(0.8)
    ck('free spin round ends → round 3 roundChoice', pg.evaluate('window.__DP__.state().round') == 3 and pg.evaluate('window.__DP__.state().phase') == 'roundChoice')

    # 8) home → continue summary → overwrite confirm
    pg.evaluate("()=>document.querySelector('#dpToHome').click()"); time.sleep(1.0)
    ck('to home → screen home, BGM back to home scene', pg.evaluate('window.__DP__.screen()') == 'home' and pg.evaluate('window.__DP__.bgmState()').get('scene') == 'home')
    sub = pg.evaluate("()=>document.querySelector('#dpHomeContinueSub').textContent")
    ck('continue button summary "D1 · R3 · N 코인"', re.match(r'^D1 · R3 · [\d,]+ 코인$', sub or '') is not None and pg.evaluate("()=>!document.querySelector('#dpHomeContinue').disabled"), sub)
    # reload page → save must restore (이어하기 after refresh)
    pg.reload(); wait_room(pg); time.sleep(1.4)
    sub_r = pg.evaluate("()=>document.querySelector('#dpHomeContinueSub').textContent")
    ck('after reload: continue enabled with saved summary (D1 · R3)', pg.evaluate("()=>!document.querySelector('#dpHomeContinue').disabled") and re.match(r'^D1 · R3 · [\d,]+ 코인$', sub_r or '') is not None, sub_r)
    pg.evaluate("()=>document.querySelector('#dpHomeContinue').click()"); time.sleep(1.2)
    ck('after reload: continue resumes round 3 at roundChoice (no intro)', pg.evaluate('window.__DP__.screen()') == 'room' and pg.evaluate('window.__DP__.state().round') == 3 and pg.evaluate('window.__DP__.state().phase') == 'roundChoice' and pg.evaluate('window.__DP__.introActive()') is False, (pg.evaluate('window.__DP__.screen()'), pg.evaluate('window.__DP__.state().round'), pg.evaluate('window.__DP__.state().phase')))
    pg.evaluate("()=>document.querySelector('#dpToHome').click()"); time.sleep(0.9)
    pg.evaluate("()=>document.querySelector('#dpHomeNew').click()"); time.sleep(0.5)
    ck('saved run + new game → overwrite confirm modal', pg.evaluate('window.__DP__.modalKind()') == 'confirm' and '덮어' in (pg.evaluate("()=>document.querySelector('#dpModalRoot').innerText") or ''))
    pg.evaluate("()=>document.querySelector('[data-confirm=cancel]').click()"); time.sleep(0.4)
    ck('confirm cancel keeps save & stays on home', pg.evaluate('window.__DP__.modalKind()') is None and pg.evaluate('window.__DP__.state().round') == 3 and pg.evaluate('window.__DP__.screen()') == 'home')
    pg.evaluate("()=>document.querySelector('#dpHomeContinue').click()"); time.sleep(1.0)
    ck('continue resumes into room at roundChoice (not intro again)', pg.evaluate('window.__DP__.screen()') == 'room' and pg.evaluate('window.__DP__.state().phase') == 'roundChoice' and pg.evaluate('window.__DP__.introActive()') is False)

    # 9) ending → endless continue
    pg.evaluate('()=>{ window.__DP__.state().phase = "ending"; window.__DP__.save(); const r = window.__DP__.room(); r.escape(); r.jumpTo("ending"); window.__DP__.openEndingModal(); }'); time.sleep(1.2)
    ck('ending: escape BGM playing', pg.evaluate('window.__DP__.bgmState()').get('scene') == 'escape')
    em = pg.evaluate("()=>document.querySelector('#dpModalRoot').innerText || ''")
    ck('ending modal has "무한 모드 계속하기 (D2+)" button', '무한 모드 계속하기 (D2+)' in em, em[:120].replace('\n', ' '))
    d0 = pg.evaluate('window.__DP__.state().deadlineIdx')
    pg.evaluate("()=>document.querySelector('[data-ending=endless]').click()"); time.sleep(1.5)
    st3 = pg.evaluate('window.__DP__.state()')
    ck('endless continue → deadlineIdx+1, phase roundChoice, door closed, ingame BGM', st3['deadlineIdx'] == d0 + 1 and st3['phase'] == 'roundChoice' and pg.evaluate('window.__DP__.room().state().door') < 0.05 and pg.evaluate('window.__DP__.bgmState()').get('scene') == 'ingame', (st3['deadlineIdx'], st3['phase'], pg.evaluate('window.__DP__.room().state().door')))
    ck('endless run saved (debtPit_v1_run deadlineIdx=2)', json.loads(pg.evaluate("()=>localStorage.getItem('debtPit_v1_run')") or '{}').get('deadlineIdx') == d0 + 1)

    # 10) retro toggle
    r0 = pg.evaluate('window.__DP__.retro()')
    pg.evaluate("()=>document.querySelector('#dpRetro').click()"); time.sleep(0.3)
    r1 = pg.evaluate('window.__DP__.retro()')
    ck('retro filter toggle off → body.dp-noretro', r1 is (not r0) and pg.evaluate("()=>document.body.classList.contains('dp-noretro')") == (not r1))
    pg.evaluate("()=>document.querySelector('#dpRetro').click()"); time.sleep(0.2)
    ck('retro filter toggle back on', pg.evaluate('window.__DP__.retro()') == r0)

    ok, e = noerrs(pg, errs); ck('flow2 page: console errors 0', ok, e)
    ctx.close(); flush()


# ──────────────────────────────────────────────────────────────────────────── F) viewport sweep
def stage_vp(b):
    begin('vp')
    for (w, h, mob, label) in [(360, 780, True, '360x780'), (390, 844, True, '390x844'), (844, 390, True, '844x390'), (1024, 768, False, '1024x768')]:
        ctx, pg, errs = newpage(b, w, h, mob, label)
        pg.goto(DP_URL); wait_room(pg); time.sleep(1.3)
        ov = pg.evaluate(OVERFLOW)
        ck(f'[{label}] home: no horizontal overflow', not ov['over'], ov)
        logo = pg.evaluate(RECT, '.dp-home-logo')
        ck(f'[{label}] home logo fits in viewport width', logo and logo['right'] <= w + 1 and logo['w'] > 60, logo)
        pg.evaluate('()=>{ window.__DP__.newRun(); window.__DP__.enterRoom(); window.__DP__.finishIntro(true); }'); time.sleep(0.8)
        pg.evaluate("()=>window.__DP__.subtitle('테스트 자막 — 겹침 0px 확인용 문장입니다', {tone:'gold', hold: 60000})"); time.sleep(0.45)
        ov2 = pg.evaluate(OVERFLOW)
        ck(f'[{label}] room: no horizontal overflow', not ov2['over'], ov2)
        sub = pg.evaluate(RECT, '#dpSubtitle')
        ct = pg.evaluate(RECT, '#dpControls')
        cb = pg.evaluate(RECT, '#dpCamBar')
        hud = pg.evaluate(RECT, '#dpHud')
        ck(f'[{label}] subtitle visible & inside viewport', sub and sub['x'] >= -1 and sub['right'] <= w + 1 and sub['y'] >= 0 and sub['h'] > 10, sub)
        isr = pg.evaluate(INTERSECT, ['#dpSubtitle', '#dpReadout'])
        ck(f'[{label}] subtitle vs readout overlap 0px (#40439)', isr and isr['area'] == 0, isr)
        isc = pg.evaluate(INTERSECT, ['#dpSubtitle', '#dpControls'])
        ck(f'[{label}] subtitle vs controls overlap 0px', isc and isc['area'] == 0, isc)
        icb = pg.evaluate(INTERSECT, ['#dpControls', '#dpReadout'])
        ck(f'[{label}] controls vs readout overlap 0px', icb and icb['area'] == 0, icb)
        icbr = pg.evaluate(INTERSECT, ['#dpReadout', '#dpCamBar'])
        ck(f'[{label}] readout vs cam bar overlap 0px', icbr and icbr['area'] == 0, icbr)
        ck(f'[{label}] HUD inside viewport', hud and hud['x'] >= -1 and hud['right'] <= w + 1 and hud['bottom'] <= h, hud)
        ck(f'[{label}] controls bottom inside viewport', ct and ct['bottom'] <= h + 1 and ct['x'] >= -1 and ct['right'] <= w + 1, ct)
        ck(f'[{label}] cam bar inside viewport', cb and cb['x'] >= -1 and cb['right'] <= w + 1 and cb['bottom'] <= h, cb)
        ok, e = noerrs(pg, errs); ck(f'[{label}] console errors 0', ok, e)
        ctx.close()
    flush()


# ──────────────────────────────────────────────────────────────────────────── G) screenshots
def stage_shots(b):
    begin('shots')
    ctx, pg, errs = newpage(b, 1024, 768, False, 'shots')
    pg.goto(DP_URL); wait_room(pg); time.sleep(1.8)
    shot(pg, 'dp21_home_1024')
    ck('shot dp21_home_1024 exists', os.path.exists(f'{OUT}/dp21_home_1024.png'))
    # intro
    pg.evaluate("()=>document.querySelector('#dpHomeNew').click()"); time.sleep(0.8)
    shot(pg, 'dp21_intro_1024')
    pg.evaluate("()=>document.querySelector('#dpIntroAnswer').click()"); time.sleep(0.6)
    pywait(pg, "()=>Array.from(document.querySelectorAll('.dp-intro-bubble p')).length===3 && Array.from(document.querySelectorAll('.dp-intro-bubble p')).every(e=>getComputedStyle(e).opacity==='1')", 25, 0.3)
    shot(pg, 'dp21_intro_modal_1024')
    pg.evaluate("()=>document.querySelector('[data-intro=start]').click()"); time.sleep(1.2)
    # overview (choice live on the 3D screen)
    pg.evaluate("()=>{ const r=window.__DP__.room(); r.focus('overview'); r.jumpTo('overview'); window.__DP__.refreshSlotScreen(); window.__DP__.updateSlotHitOverlay(); }"); time.sleep(0.9)
    shot(pg, 'dp21_room_overview_1024')
    # slot closeup choice
    pg.evaluate("()=>{ const r=window.__DP__.room(); r.focus('slot'); r.jumpTo('slot'); window.__DP__.refreshSlotScreen(); window.__DP__.updateSlotHitOverlay(); }"); time.sleep(0.9)
    shot(pg, 'dp21_slot_closeup_1024')
    # start spin → win flash
    pg.evaluate('()=>window.__DP__.setSpeed(0.6)')
    pg.evaluate('()=>window.__DP__.chooseSpinsHalf(0.25)'); time.sleep(0.6)
    shot(pg, 'dp21_round_start_1024')
    pg.evaluate('(g)=>window.__DP__.forceNext({grid:g, curse:false})', WIN_VEE)
    pg.evaluate('()=>window.__DP__.doSpin()')
    t0 = time.time()
    while time.time() - t0 < 45:
        try:
            if not pg.evaluate('window.__DP__.isBusy()'): break
        except Exception: pass
        time.sleep(0.2)
    wait_idle(pg); time.sleep(0.5)
    won = pg.evaluate('window.__DP__.state().bestSpin')
    pg.evaluate("()=>{ const r=window.__DP__.room(); r.focus('slot'); r.jumpTo('slot'); window.__DP__.setSlotWin('+' + window.__DP__.state().bestSpin, 'gold', 30000); window.__DP__.setSlotLed('+' + window.__DP__.state().bestSpin, 'gold'); window.__DP__.refreshSlotScreen(); }"); time.sleep(0.9)
    try:
        import base64 as _b64
        url = pg.evaluate("()=>document.querySelector('#dpReels').toDataURL()")
        open('/workspace/dp21-work/reels_qa_win.png', 'wb').write(_b64.b64decode(url.split(',')[1]))
        info = pg.evaluate("()=>{const r=window.__DP__.reels; const sp=r.sprites.cherry; return {keys:Object.keys(r.sprites).length, size:r.spriteSize, w:r.w, h:r.h, cw:r.cw, rh:r.rh, dpr:r.dpr, spw:sp&&sp.width, spd:sp&&sp.toDataURL().length, grid:r.grid.slice(0,6), hl:r.hl?Array.from(r.hl.cells):null, hlDim: r.hl&&r.hl.dim, c0: r.columns[0] && {spinning: r.columns[0].spinning}};}")
        print('REELS_INFO', info, flush=True)
        if info.get('spd'):
            open('/workspace/dp21-work/sprite_qa_win.png', 'wb').write(_b64.b64decode(pg.evaluate("()=>window.__DP__.reels.sprites.cherry.toDataURL()").split(',')[1]))
    except Exception as e: print('REELS_INFO_ERR', e, flush=True)
    shot(pg, 'dp21_slot_win_1024')
    ck('shot dp21_slot_win_1024 exists', os.path.exists(f'{OUT}/dp21_slot_win_1024.png'))
    shot(pg, 'dp21_slot_after_1024')
    ok, e = noerrs(pg, errs); ck('shots(1024): console errors 0', ok, e)
    ctx.close(); flush()


def stage_shots_b(b):
    begin('shots_b')
    ctx, errs = None, None
    ctx, pg, errs = newpage(b, 1024, 768, False, 'shots-b')
    pg.goto(DP_URL); wait_room(pg); time.sleep(1.3)
    pg.evaluate('window.__DP__.setSpeed(1)')
    pg.evaluate("()=>{ window.__DP__.newRun(); window.__DP__.enterRoom(); window.__DP__.finishIntro(true); window.__DP__.grantTickets(2); window.__DP__.grantCoins(40); }"); time.sleep(0.9)
    # phone zoom
    pg.evaluate("()=>{ window.__DP__.closeSide(); window.__DP__.room().setPhone('normal'); window.__DP__.room().jumpTo('phone'); }"); time.sleep(1.1)
    shot(pg, 'dp21_phone_zoom_1024')
    pg.evaluate("()=>window.__DP__.room().setPhone(null)")
    # drawer zoom
    pg.evaluate("()=>{ window.__DP__.openSide('charms'); window.__DP__.room().jumpTo('drawer'); }"); time.sleep(1.0)
    shot(pg, 'dp21_drawer_zoom_1024')
    # atm zoom
    pg.evaluate("()=>{ window.__DP__.openSide('atm'); window.__DP__.room().jumpTo('atm'); }"); time.sleep(1.0)
    shot(pg, 'dp21_atm_zoom_1024')
    # shop
    pg.evaluate("()=>{ window.__DP__.openSide('shop'); const r=window.__DP__.room(); r.focus('overview'); r.jumpTo('overview'); }"); time.sleep(1.0)
    shot(pg, 'dp21_shop_1024')
    pg.evaluate("()=>window.__DP__.closeSide()")
    # 666 skull
    pg.evaluate("()=>{ window.__DP__.hoverHint(null); window.__DP__.closeSide(); const r=window.__DP__.room(); r.focus('slot'); window.__DP__.setSlotMode('reels'); r.curse(true); r.jumpTo('curse'); window.__DP__.setSlotWin('666!','red',9000); window.__DP__.setSlotLed('666!','red'); window.__DP__.subtitle('666 저주 — 이번 라운드 수익 몰수! ATM 예치금은 안전', {tone:'red', hold:9000}); }"); time.sleep(1.5)
    shot(pg, 'dp21_666_skull_1024')
    pg.evaluate("()=>{ window.__DP__.room().curse(false); window.__DP__.setSlotMode('choice'); window.__DP__.setSlotLed('+0','gold'); window.__DP__.refreshSlotScreen(); }"); time.sleep(0.4)
    # hatch gameover
    pg.evaluate("()=>{ const r=window.__DP__.room(); r.dbgHatch(1); r.jumpTo('hatch'); window.__DP__.subtitle('마감 실패 — 목표 75 미달, 해치가 열렸다!', {tone:'red', hold:9000}); }"); time.sleep(1.7)
    shot(pg, 'dp21_hatch_gameover_1024')
    pg.evaluate("()=>{ window.__DP__.room().resetHatch(); window.__DP__.room().focus('overview'); window.__DP__.room().jumpTo('overview'); }"); time.sleep(0.4)
    # escape door
    pg.evaluate("()=>{ window.__DP__.hoverHint(null); const r=window.__DP__.room(); r.escape(); r.jumpTo('ending'); window.__DP__.subtitle('탈출 — 1,000,000 상환 완료! 독방 철문이 열렸다', {tone:'gold', hold:12000}); window.__DP__.refreshSlotScreen(); }"); time.sleep(2.1)
    shot(pg, 'dp21_escape_door_1024')
    ck('shot dp21_escape_door_1024 exists', os.path.exists(f'{OUT}/dp21_escape_door_1024.png'))
    # ending modal (with endless button)
    pg.evaluate("()=>window.__DP__.openEndingModal()"); time.sleep(1.0)
    shot(pg, 'dp21_ending_modal_1024')
    pg.evaluate("()=>window.__DP__.closeModal()")
    ok, e = noerrs(pg, errs); ck('shots(1024): console errors 0', ok, e)
    ctx.close()
    ctx.close(); flush()


def stage_shots2(b):
    begin('shots2')
    # gallery
    ctx, pg, errs = newpage(b, 1024, 768, False, 'shots-gal')
    pg.goto(DP_URL); wait_room(pg); time.sleep(1.4)
    pg.evaluate("()=>window.__DP__.showGallery()"); time.sleep(0.8)
    pg.evaluate("()=>window.__DP__.setGalleryItem('arcade')"); time.sleep(1.1)
    shot(pg, 'dp21_gallery_arcade_1024')
    pg.evaluate("()=>window.__DP__.setGalleryItem('skull')"); time.sleep(1.0)
    shot(pg, 'dp21_gallery_skull_1024')
    pg.evaluate("()=>window.__DP__.setGalleryItem('lantern')"); time.sleep(1.0)
    shot(pg, 'dp21_gallery_lantern_1024')
    ctx.close()
    # mobile 390
    ctx, pg, errs = newpage(b, 390, 844, True, 'shots-390')
    pg.goto(DP_URL); wait_room(pg); time.sleep(1.8)
    shot(pg, 'dp21_home_390')
    pg.evaluate("()=>{ window.__DP__.newRun(); window.__DP__.enterRoom(); window.__DP__.finishIntro(true); }"); time.sleep(0.9)
    pg.evaluate("()=>{ const r=window.__DP__.room(); r.focus('overview'); r.jumpTo('overview'); window.__DP__.refreshSlotScreen(); window.__DP__.subtitle('DEADLINE 1 — 빚 75 코인을 모아라', {tone:'gold', hold: 60000}); }"); time.sleep(0.7)
    shot(pg, 'dp21_main_390')
    pg.evaluate("()=>{ window.__DP__.closeSide(); window.__DP__.room().setPhone('normal'); window.__DP__.room().jumpTo('phone'); }"); time.sleep(1.0)
    shot(pg, 'dp21_phone_390')
    ok, e = noerrs(pg, errs); ck('shots(390): console errors 0', ok, e)
    ctx.close()

def main():
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=CHROME, args=ARGS, env=ENV)
        try:
            if 'static' in STAGES: stage_static()
            if 'engine' in STAGES: stage_engine(b)
            if 'bgm' in STAGES: stage_bgm(b)
            if 'home' in STAGES: stage_home(b)
            if 'flow' in STAGES: stage_flow(b)
            if 'flow2' in STAGES: stage_flow2(b)
            if 'vp' in STAGES: stage_vp(b)
            if 'shots' in STAGES: stage_shots(b)
            if 'shots_b' in STAGES: stage_shots_b(b)
            if 'shots2' in STAGES: stage_shots2(b)
        finally:
            b.close()
    flush()
    print(f"\n=== DEBT PIT v2.1 QA: {PREV['pass']} PASS / {PREV['fail']} FAIL ===", flush=True)
    sys.exit(0 if PREV['fail'] == 0 else 1)


if __name__ == '__main__':
    main()
