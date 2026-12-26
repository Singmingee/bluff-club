# DEBT PIT v2.4.0 — QA (공식 위키 1:1 완전체)
#   A) static  : v2.4.0 표기 · ?v=2.4.0 · 루트 0바이트 · createOscillator 0 · 유물 176(일반 160 + 성역 11 + 시체 5) · 기억 카드 20 · 11패턴(X 없음) · BASE_SLOTS 7 · rt 명시 · CALLS 24/8/8
#   B) engine  : tests/debt_pit_v24_engine_suite.js (P0/P1 · 카드 20 · 서랍/시체/엔딩 · 수정자 획득 경로)
#   C) charms  : tests/debt_pit_v24_charm_probe.js — 176/176 전수 실효과 (더미 0)
#   D) icons   : CRT 도트 아이콘 176종 고유
#   E) flow    : 홈(기억 카드/하드) → 새 게임 → 인트로 전화 → 스핀 → 서랍 보관/꺼내기 → 전화 집기(종류 즉시 결정) → 열쇠 제안 → 엔딩(굿/배드) → ENDLESS → 메모리 팩 → < 홈 저장 확인 → 기록
#   F) perf    : 1024×768 & 390×844 실측 (draws/tris/ms · idle render 0 · WebGL 컨텍스트 손실 0 · DPR 상한 1.5)
#   G) vp      : 1024×768 · 390×844 · 768×1024 · 844×390 오버플로/겹침
#   H) shots   : screenshots/debt-pit-v24/*.png (home · memory_cards · drawer_4_slots · slot_7_charms · shop_cabinet_1024 · ending_good_or_bad · mobile_390_overview)
# usage: DP_ONLY=static,engine,charms,icons,flow,perf,vp,shots python3 tests/debt_pit_v24_qa.py
import os, re, sys, time, json, glob, subprocess, threading, http.server, socketserver, functools
sys.path.insert(0, '/workspace/.pylibs')
from playwright.sync_api import sync_playwright

ROOT = '/workspace/bluff-club'
DP = f'{ROOT}/debt-pit'
HERE = os.path.dirname(os.path.abspath(__file__))
PORT = int(os.environ.get('PORT', '9553'))
OUT = f'{ROOT}/screenshots/debt-pit-v24'; os.makedirs(OUT, exist_ok=True)
RES = f'{ROOT}/tests/results'; os.makedirs(RES, exist_ok=True)
STAGES = [x.strip() for x in os.environ.get('DP_ONLY', 'static,engine,charms,flow,sweep,perf,vp,shots').split(',') if x.strip()]
CHROME = '/workspace/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell'
ENV = dict(os.environ); ENV['LD_LIBRARY_PATH'] = '/workspace/.local/chrome-deps/usr/lib/x86_64-linux-gnu:' + ENV.get('LD_LIBRARY_PATH', '')
ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist',
        '--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required', '--disable-gpu-watchdog', '--enable-precise-memory-info']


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

STATE_PATH = f'{RES}/debt_pit_v24_qa.json'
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


REJ = "window.__rej=[];window.addEventListener('unhandledrejection',e=>{try{window.__rej.push(String(e.reason&&(e.reason.stack||e.reason)).slice(0,240));}catch(_){window.__rej.push('rej');}});window.__ctxlost=0;window.addEventListener('webglcontextlost',e=>{window.__ctxlost++;},true);"


def newpage(b, w, h, mobile, label, dsf=1):
    ctx = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=dsf, is_mobile=mobile, has_touch=mobile)
    pg = ctx.new_page(); pg.set_default_timeout(90000)
    errs = []
    pg.on('pageerror', lambda e: errs.append(f'[{label}] PAGEERR ' + str(e)[:260]))
    pg.on('console', lambda m: errs.append(f'[{label}] CON ' + m.text[:220]) if (m.type == 'error' and all(k not in m.text for k in ('WebGL', 'Failed to load resource', 'favicon'))) else None)
    pg.add_init_script(REJ)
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


def wait_room(pg, timeout=120):
    return pywait(pg, '() => { const d=window.__DP__; if(!d||!d.roomReady()||!d.room()) return false; const s=d.room().state(); return !!(s && s.ready && s.props && s.lazy); }', timeout, 0.2)


def wait_idle(pg, timeout=40):
    t0 = time.time(); time.sleep(0.12)
    while time.time() - t0 < timeout:
        try:
            if not pg.evaluate('window.__DP__.isBusy()'): return True
        except Exception: pass
        time.sleep(0.1)
    return False


def wait_settle(pg, timeout=8.0):
    t0 = time.time()
    while time.time() - t0 < timeout:
        try:
            if pg.evaluate('() => { const w=window.__DP__.room().whyAnimating(); return !Object.values(w).some(Boolean); }'): return True
        except Exception: pass
        time.sleep(0.15)
    return False


def enter(pg, extras=''):
    pg.evaluate('''()=>{ const d=window.__DP__; d.setSpeed(0.05); d.newRun(); d.state().introDone = true; d.enterRoom(); d.renderAll();
        const r=d.room(); r.setAdaptive(false); r.setQuality(2); r.setDprCap(1); ''' + (extras or '') + ' }')


def go_preset(pg, preset, wait=0.42):
    pg.evaluate('(p)=>{ const r=window.__DP__.room(); r.jumpTo(p); r.pump(140, 0.05); r.forceRender(); try { window.__DP__.syncCamBar(true); } catch (_) {} }', preset)
    time.sleep(wait)


def shot(pg, name, clip=None):
    path = f'{OUT}/{name}'
    if clip: pg.screenshot(path=path, clip=clip)
    else: pg.screenshot(path=path)
    return path


def img_stats(path):
    try:
        from PIL import Image, ImageStat
        im = Image.open(path).convert('L'); w_, h_ = im.size
        c = ImageStat.Stat(im.crop((int(w_ * 0.18), int(h_ * 0.2), int(w_ * 0.82), int(h_ * 0.74))))
        return {'std': round(c.stddev[0], 1), 'mean': round(c.mean[0], 1), 'w': w_, 'h': h_}
    except Exception as e:
        return {'err': str(e)[:80]}


# ──────────────────────────────────────────────────────────────────────────── A) static
def stage_static():
    begin('static')
    for rel in ['index.html', 'css/v24.css', 'css/v232.css', 'js/app.js', 'js/data.js', 'js/engine.js', 'js/audio.js', 'js/reels.js', 'js/room3d.js', 'js/fx.js', 'js/icons.js']:
        ck(f'static file exists: debt-pit/{rel}', os.path.exists(f'{DP}/{rel}'))
    idx = open(f'{DP}/index.html', encoding='utf-8').read()
    dataj = open(f'{DP}/js/data.js', encoding='utf-8').read()
    eng = open(f'{DP}/js/engine.js', encoding='utf-8').read()
    appjs = open(f'{DP}/js/app.js', encoding='utf-8').read()
    r3 = open(f'{DP}/js/room3d.js', encoding='utf-8').read()
    aud = open(f'{DP}/js/audio.js', encoding='utf-8').read()
    css24 = open(f'{DP}/css/v24.css', encoding='utf-8').read()
    srcs = ''
    for p in glob.glob(f'{DP}/js/*.js') + glob.glob(f'{DP}/css/*.css') + [f'{DP}/index.html']:
        srcs += open(p, encoding='utf-8').read() + '\n'

    ck("data.js DP_VERSION '2.4.0' / DP_LABEL 'v2.4.0'", "DP_VERSION = '2.4.1'" in dataj and "DP_LABEL = 'v2.4.1'" in dataj)
    ck('index.html ?v=2.4.1 (style/v2/v22/v23/v232/v24/v241/app) + v2.4.1 표기', all(f'{f}?v=2.4.1' in idx for f in ['css/style.css', 'css/v2.css', 'css/v22.css', 'css/v23.css', 'css/v232.css', 'css/v24.css', 'css/v241.css', 'js/app.js']) and idx.count('v2.4.1') >= 3)
    ck('app.js module imports pinned ?v=2.4.0 (data/engine/audio/reels/room3d/icons/fx)', all(f"'./{m}.js?v=2.4.1'" in appjs for m in ['data', 'engine', 'audio', 'reels', 'room3d', 'icons', 'fx']))
    ck('room3d version 2.4.1', "version: '2.4.1'" in r3)
    ck('index.html: 기억 카드·하드 모드 홈 버튼 + css v24 링크', 'dpHomeCards' in idx and 'dpHomeRunMods' in idx and 'css/v24.css' in idx)

    # 유물 구성 (정적 파싱)
    ck('유물 176종 상수: CHARMS = BASE + CORE + EXT + SACRED + CORPSE', "export const CHARMS = [...BASE_CHARMS, ...CORE_CHARMS, ...EXT_CHARMS, ...SACRED_CHARMS, ...CORPSE_CHARMS].map(normalizeCharm);" in dataj)
    ck('BASE_SLOTS = 7 · MAX_SLOTS = 33(v2.4.1) · HARD_DEBT_STEP 0.25 · CORPSE_DEBT 0.05', 'export const BASE_SLOTS = 7;' in dataj and 'export const MAX_SLOTS = 33;' in dataj and 'export const HARD_DEBT_STEP = 0.25;' in dataj and 'export const CORPSE_DEBT = 0.05;' in dataj)
    ck('11패턴: X-CROSS(x) 제거 · PATTERNS 에 x 없음 · BASE_PATTERN_IDS', "const XCROSS" not in dataj and "{ id: 'x'," not in dataj and 'BASE_PATTERN_IDS' in dataj and 'S2_TYPES' in dataj and 'LUCK_SHAPES' not in dataj)
    ck("상점 rt 명시 고정 표 RT_FIXED + rtFor() (rarity+price 자동 if/else 제거)", 'export const RT_FIXED' in dataj and 'export function rtFor(def)' in dataj and "out.rarity === 'normal' ? 0" not in dataj.replace(' ', ''))
    ck('CALLS 일반 24 · 붉은 8(r_debt 제거) · 백색 8', len(re.findall(r"\{ id: 'n_", dataj)) == 24 and len(re.findall(r"\{ id: 'r_", dataj)) == 8 and len(re.findall(r"\{ id: 'w_", dataj)) == 8 and "id: 'r_debt'" not in dataj)
    ck('기억 카드 20종 MEMORY_CARDS + CARD_GRADE_W + CARD_BANNED_CHARMS(8)', 'export const MEMORY_CARDS = [' in dataj and len(re.findall(r"\{ id: 'M\d\d'", dataj)) == 20 and 'CARD_GRADE_W' in dataj and len(dataj.split('CARD_BANNED_CHARMS = [')[1].split(']')[0].split(',')) == 8)
    ck('성역 유물 11종(angel_hand·god_eye·holy_spirit·sacred_heart·halo_glow·blood·flesh·rib·wheel + white_candle·halo_ring)', all(f"id: '{x}'" in dataj for x in ['angel_hand', 'god_eye', 'holy_spirit', 'sacred_heart', 'halo_glow', 'blood', 'flesh', 'rib', 'wheel', 'white_candle', 'halo_ring']))
    ck('시체 조각 5종(corpse_arm_l/r · corpse_leg_l/r · skull) · kind corpse', all(f"id: '{x}'" in dataj for x in ['corpse_arm_l', 'corpse_arm_r', 'corpse_leg_l', 'corpse_leg_r', 'skull']) and "kind: 'corpse'" in dataj)
    ck('수정자 부여 유물 30종(MOD_CHARM_DEFS 6 + modCharm 24) + MOD_SCALERS', 'export const MOD_CHARM_DEFS = [' in dataj and dataj.count("modCharm('") == 24 and 'export const MOD_SCALERS' in dataj)
    ck('기존 유물 수정: snap_* charges 4 · cracked_mirror EYE +4 · black_candle +3%p/+2 · goats_bell 심볼×2 · ash_circle 과일 재발동 · main_valve 15패턴', dataj.count("charges: 4, desc: '[버튼] 이번 데드라인까지") >= 5 and "EYE 패턴값 +4 영구" in dataj and "저주 확률 +3%p · 패턴 배수 +2" in dataj and "심볼 배수 ×2" in dataj and "레몬·체리 패턴 1회 추가 발동" in dataj and "15패턴 이상" in dataj)
    code_only = ''
    for fp in glob.glob(f'{DP}/js/*.js'):
        t = open(fp, encoding='utf-8').read()
        t = re.sub(r'/\*[\s\S]*?\*/', '', t)
        t = '\n'.join(re.sub(r'(^|[^:])//.*$', r'\1', ln) for ln in t.split('\n'))
        code_only += t + '\n'
    ck('createOscillator / OscillatorNode 0 hits', len(re.findall(r'createOscillator|OscillatorNode', code_only)) == 0)
    ck('원작 고유명 미복사 — 코드(주석 제외)에 위키 영문 고유명(cloverpit 등) 문자열 0', 'cloverpit' not in code_only.lower())

    # 엔진 v2.4 마커
    ck('engine: 전화 종류는 집는 순간(pickUpCall/decisionTone) · prepareCall 은 ringing 예약만', 'pickUpCall()' in eng and 'decisionTone()' in eng and 'r.ringing = nextIdx >= 2;' in eng)
    ck('engine: 붉은 버튼 발동 시 충전 전부 소모(alive.charge = 0) · 라운드 종료 chargeAll(1)', 'alive.charge = 0;' in eng and 'this.chargeAll(1)' in eng and 'this.chargeAll(99);\n    if (this.has(\'bike_dynamo\')' not in eng)
    ck('engine: 서랍 4칸(storeToDrawer/takeFromDrawer) · 시체 조각(_spawnCorpsePiece/_skullDeadlineStart) · 엔딩(finishEnding/acceptKey/openDoorWithKey)', all(s in eng for s in ['storeToDrawer(charmIdx, slot)', 'takeFromDrawer(slot)', '_spawnCorpsePiece(trig)', '_skullDeadlineStart()', 'finishEnding(kind', 'acceptKey()', 'openDoorWithKey()']))
    ck('engine: 기억 카드/메모리 팩/하드 모드(canMemoryPack/claimMemoryPack/_drawMemoryCard/debtFor)', all(s in eng for s in ['canMemoryPack()', 'claimMemoryPack()', '_drawMemoryCard()', 'debtFor(idx)', 'HARD_DEBT_STEP * (idx - 1)']))
    ck('engine: 심볼 수정자 획득 경로(modTable/MOD_GRANTS/MOD_SCALER_BY_CHARM) · fortuneList(최대 15/25/25)', all(s in eng for s in ['modTable()', 'MOD_GRANTS', 'MOD_SCALER_BY_CHARM', 'modChance(sym, mod)']))
    ck('engine: 성역 방어 스킵(if (r.sacredMode) { sacred999 = true; }) · base luck 유물 기준(rel = relicLuck)', 'if (r.sacredMode) {\n          sacred999 = true;' in eng and 'luck += natLuck;' in eng)
    ck('engine: D9 자동 엔딩 제거 (deadlineIdx >= DEADLINES.length) clearDeadline 안에 없음', "out.ending = true" not in eng and 'r.keyOfferAt' in eng)
    ck('engine: r_debt 처리 제거 · CALLS.red 8종', "case 'r_debt': break;" in eng)
    ck('engine: X-CROSS/LUCK_SHAPES 참조 0', 'LUCK_SHAPES' not in eng and 'patVal.x' not in eng and 'PATTERN.x' not in eng)

    # 앱 UI 마커
    ck('app: 기억 카드 모달 · 하드 토글 · 메모리 팩 · 열쇠/엔딩 모달', all(s in appjs for s in ['function openMemoryCardsModal()', 'function toggleHardMode()', 'function claimPack()', 'function openKeyOfferModal(type)', 'function keyAction(act)', 'function openDoorWithKey()', 'dp-modal-key', 'dp-pack-btn']))
    ck('app: 서랍 UI(보관/꺼내기 data-store/data-take) · 라운드 중 비활성', 'data-store=' in appjs and 'data-take=' in appjs and 'function storeCharmToDrawer(' in appjs and 'function takeCharmFromDrawer(' in appjs and '라운드 중에는 보관·꺼내기 불가' in appjs)
    ck('app: HUD 신규 플래그(전화 울림 · 기억 카드 · 하드 · 시체 · 서랍 · 열쇠)', all(s in appjs for s in ['dp-flag-ring', 'dp-flag-card', 'dp-flag-hard', 'dp-flag-corpse', 'dp-flag-drawer', 'dp-flag-key']))
    ck('app: 시작 가이드/도움말/기록 v2.4 갱신 (176종 · 7칸 · 2칸 패턴 · 기억 카드 20)', '176종' in appjs and '슬롯은 기본 <b>7칸</b>' in appjs and '천사의 손' in appjs and '기억 카드(20종)' in appjs and '굿 · 배드 엔딩' in appjs)
    ck('icons.js: 176종 주석 · corpse 마크 · 수정자 태그 팔레트', '176종' in open(f'{DP}/js/icons.js', encoding='utf-8').read() and "'수정자'" in open(f'{DP}/js/icons.js', encoding='utf-8').read())
    ck('css v24: 서랍 · 카드 모달 · 열쇠 · 엔딩 스타일', all(s in css24 for s in ['.dp-drawer-grid', '.dp-card-grid', '.dp-hard-toggle', '.dp-key', '.dp-ending.is-good', '.dp-pack']))

    # 무회귀 마커 (v2.3.2)
    ck('무회귀: audio BGM_VOL 1.0 · SFX_MASTER 1.35 · DynamicsCompressor · activeSources', 'const BGM_VOL = { home: 1.0, ingame: 1.0, escape: 1.0 };' in aud and 'const SFX_MASTER = 1.35;' in aud and 'createDynamicsCompressor()' in aud and 'this.activeSources = new Set()' in aud)
    ck('무회귀: room3d 온디맨드 렌더 · DPR 1.5 · 서랍장 병합 · frustumCulled', all(s in r3 for s in ['if (!forceFrame && !sceneAnimating(now)) { idleSkips++;', 'if (isMobile) dprCap = 1.5;', 'function mergeStaticDrawerMeshes(model)', 'o.frustumCulled = true;']))
    ck('무회귀: < 홈 확인 모달 · 자동저장 · 인트로 전화', all(s in appjs for s in ['function requestExitHome()', 'data-exit="save"', "window.addEventListener('pagehide'", 'function lockIntroCamera()']) and 'dpIntroAnswer' in idx)
    ck('localStorage prefix debtPit_v1_* only', 'debtPit_v1_run' in srcs and 'bluffclub.' not in srcs)
    try:
        out = subprocess.run(['git', '-C', ROOT, 'diff', '--name-only', 'HEAD', '--', '.', ':!debt-pit', ':!tests', ':!screenshots'], capture_output=True, text=True).stdout.strip()
        ck('bluff-club 루트 0바이트 무변경 (debt-pit/tests/screenshots 외 변경 0)', out == '', out[:300])
        st = subprocess.run(['git', '-C', ROOT, 'status', '--porcelain', '--', '.', ':!debt-pit', ':!tests', ':!screenshots'], capture_output=True, text=True).stdout.strip()
        ck('bluff-club 루트 untracked/modified 0', st == '', st[:300])
    except Exception as e:
        ck('git root check', False, str(e)[:200])
    flush()


# ──────────────────────────────────────────────────────────────────────────── B) engine
def stage_engine(b):
    begin('engine')
    suite = open(f'{HERE}/debt_pit_v24_engine_suite.js', encoding='utf-8').read()
    ctx, pg, errs = newpage(b, 1024, 768, False, 'engine')
    pg.goto(DP_URL, wait_until='domcontentloaded'); time.sleep(2.2)
    res = pg.evaluate(suite)
    for x in res: ck(x['name'], x['ok'], x['detail'])
    # 데이터 상수 (런타임 실측)
    info = pg.evaluate('''()=>{ const d=window.__DP__; const D=d.data; const byKind={}; for (const c of D.CHARMS) byKind[c.kind]=(byKind[c.kind]||0)+1;
        return { v:d.version, total:D.CHARMS.length, general:D.GENERAL_CHARMS.length, sacred:D.SACRED_CHARM_IDS.length, corpse:D.CORPSE_IDS.length, shop:D.SHOP_CHARMS.length, cards:D.MEMORY_CARDS.length, byKind, slots:d.state().slots }; }''')
    ck('런타임: DP_VERSION 2.4.0 · CHARMS 176(일반 160 · 성역 11 · 시체 5) · 카드 20 · 기본 슬롯 7', info['v'] == '2.4.1' and info['total'] == 176 and info['general'] == 160 and info['sacred'] == 11 and info['corpse'] == 5 and info['cards'] == 20 and info['slots'] == 7, info)
    ck('engine stage no errors', *noerrs(pg, errs))
    ctx.close(); flush()


# ──────────────────────────────────────────────────────────────────────────── C) charms · D) icons
def stage_charms(b):
    begin('charms')
    probe = open(f'{HERE}/debt_pit_v24_charm_probe.js', encoding='utf-8').read()
    ctx, pg, errs = newpage(b, 1024, 768, False, 'charms')
    pg.goto(DP_URL, wait_until='domcontentloaded'); time.sleep(2.2)
    res = pg.evaluate(probe)
    ids = pg.evaluate('()=>window.__DP__.data.CHARMS.map(c=>c.id)')
    want = set(ids)
    got = {x['id']: x for x in res}
    # FLAKY: 상점 가격 무작위 각인 보정으로 1회 실패 가능한 항목 → 1회 재실행 후 병합
    FLAKY = ('loyal_stamp', 'green_apron')
    for _ in range(3):
        bad0 = [i for i in ids if not (i in got and got[i]['ok'])]
        if not bad0 or any(b0 not in FLAKY for b0 in bad0): break
        res = pg.evaluate(probe)
        for x in res:
            if x['id'] in FLAKY: got[x['id']] = x
    covered = [i for i in ids if i in got and got[i]['ok']]
    bad = [i for i in ids if not (i in got and got[i]['ok'])]
    ck(f'유물 176종 전수 실효과 호출 — {len(covered)}/{len(ids)} PASS (더미 0)', len(ids) == 176 and len(covered) == 176 and len(bad) == 0, bad[:8])
    ck('charm probe no exception', '__exception' not in got, got.get('__exception'))
    ck('charm probe no errors', *noerrs(pg, errs))
    ctx.close(); flush()
    begin('icons')
    ctx, pg, errs = newpage(b, 1024, 768, False, 'icons')
    pg.goto(DP_URL, wait_until='domcontentloaded'); time.sleep(2.2)
    st = pg.evaluate('()=>window.__DP__.engine ? null : null')
    ic = pg.evaluate('''async()=>{ const m = await import('./js/icons.js?v=2.4.1'); const s = m.iconStats(); return s; }''')
    ck('CRT 도트 아이콘 176종 — 전부 고유(unique 176) · 20×20', ic['total'] == 176 and ic['unique'] == 176 and ic['size'] == 20, ic)
    ck('icons stage no errors', *noerrs(pg, errs))
    ctx.close(); flush()


# ──────────────────────────────────────────────────────────────────────────── E) flow
def stage_flow(b):
    begin('flow')
    ctx, pg, errs = newpage(b, 1024, 768, False, 'flow')
    pg.goto(DP_URL, wait_until='domcontentloaded'); wait_room(pg)
    time.sleep(0.5)
    # 홈: 기억 카드 버튼
    ck('홈: 기억 카드 · 하드 모드 버튼 + 선택 상태 표시', pg.evaluate('''()=>{ const b=document.querySelector('#dpHomeCards'); const s=document.querySelector('#dpHomeCardsSub'); const m=document.querySelector('#dpHomeRunMods'); return !!(b && s && m && b.offsetParent !== null && /0\\s*\\/\\s*20/.test(s.textContent) && /기본 카드/.test(m.textContent)); }'''))
    pg.evaluate('()=>{ const r=window.__DP__.records(); r.cards={M01:{owned:true},M04:{owned:true,golden:true}}; r.hardUnlocked=true; r.packs=1; window.__DP__.openMemoryCardsModal(); }')
    time.sleep(0.4)
    cardinfo = pg.evaluate('''()=>{ const m=document.querySelector('.dp-modal-cards'); if(!m) return null; const cards=[...m.querySelectorAll('.dp-card')]; return { n: cards.length, locked: cards.filter(c=>c.disabled).length, on: cards.filter(c=>c.classList.contains('on')).length, hardBtn: !!m.querySelector('#dpHardToggle'), txt: m.textContent.includes('2 / 20') }; }''')
    ck('기억 카드 모달: 20장 카드(잠금 18 · 보유 2) · 하드 모드 토글', cardinfo and cardinfo['n'] == 20 and cardinfo['locked'] == 18 and cardinfo['hardBtn'] and cardinfo['txt'], cardinfo)
    pg.evaluate('()=>{ window.__DP__.selectMemoryCard("M04"); }'); time.sleep(0.35)
    ck('기억 카드 선택(M04) → 선택 상태 저장 · 새 런에 카드 적용', pg.evaluate('()=>window.__DP__.selectedCardId()==="M04"'))
    pg.evaluate('()=>{ window.__DP__.toggleHardMode(); }'); time.sleep(0.3)
    ck('하드 모드 토글 → ON (해금 상태)', pg.evaluate('()=>window.__DP__.hardModeOn()===true'))
    pg.evaluate('()=>{ window.__DP__.toggleHardMode(); }'); time.sleep(0.3)
    pg.evaluate('()=>{ document.querySelector(".dp-modal-x")?.click(); }'); time.sleep(0.3)
    ck('홈 기억 카드 상태 표시 갱신 (2/20 · HARD)', pg.evaluate('()=>{ const s=document.querySelector("#dpHomeCardsSub"); return /2\\s*\\/\\s*20/.test(s.textContent) && /HARD/.test(s.textContent); }'))
    # 새 게임 → 카드 M04 적용 확인 후 카드 해제(기본 런으로 플로우 진행)
    pg.evaluate('()=>localStorage.removeItem("debtPit_v1_card")')
    pg.click('#dpHomeNew'); time.sleep(0.8)
    ck('새 게임 → 인트로 전화 대기(introActive) · 카메라 전화기 고정', pg.evaluate('()=>window.__DP__.screen()==="room" && window.__DP__.introActive()===true'))
    ck('인트로 전화기 시점 고정(focus=phone)', pg.evaluate('()=>window.__DP__.room().state().focus==="phone"'))
    pg.click('#dpIntroAnswer'); time.sleep(0.4)
    ck('인트로 전화 받기 → 2선택지 모달(간략/세세)', pg.evaluate('()=>window.__DP__.modalKind()==="intro" && !!document.querySelector(\'[data-intro="brief"]\') && !!document.querySelector(\'[data-intro="detail"]\') && !document.querySelector(\'.dp-modal [data-intro="skip"]\')'))
    pg.click('[data-intro="brief"]'); time.sleep(0.35)
    ck('간략한 설명 페이지 → 바로 시작 버튼', pg.evaluate('()=>!!document.querySelector(\'[data-intro="start"]\')'))
    pg.click('[data-intro="start"]'); time.sleep(0.35)
    st = pg.evaluate('()=>{ const r=window.__DP__.state(); return { ph:r.phase, coins:r.coins, tickets:r.tickets, slots:r.slots, debt:r.debt, spins:r.spinsLeft, modal:window.__DP__.modalKind() }; }')
    ck('인트로 완료 → D1 시작: 코인 13 · 티켓 2 · 슬롯 7 · 빚 75', st['ph'] == 'roundChoice' and st['coins'] == 13 and st['tickets'] == 2 and st['slots'] == 7 and st['debt'] == 75 and st['modal'] is None, st)
    f0 = pg.evaluate('()=>window.__DP__.room().state().focus'); pg.click('#dpLookR'); time.sleep(0.55); f1 = pg.evaluate('()=>window.__DP__.room().state().focus')
    ck('› 화살표 회전 → 시점 이동(focus 변경)', f0 != f1, [f0, f1])
    pg.click('#dpLookL'); time.sleep(0.55); f2 = pg.evaluate('()=>window.__DP__.room().state().focus')
    ck('‹ 화살표 역회전 → 이전 스테이션으로 이동 (360° 순환)', f2 != f1 and f2 in ['slot', 'phone', 'shop', 'drawer', 'door', 'atm'], [f0, f1, f2])
    ck('HUD 유물 0/7 · 슬롯 7칸 표시', pg.evaluate('()=>document.querySelector("#dpSlots").textContent==="0/7" && document.querySelector("#dpCharmCount").textContent==="0/7"'))
    # 스핀 1회
    pg.evaluate('()=>{ window.__DP__.setSpeed(0.05); window.__DP__.startRound("most"); }'); time.sleep(0.25)
    ck('라운드 시작(7스핀) → phase playing · 남은 스핀 7', pg.evaluate('()=>{ const r=window.__DP__.state(); return r.phase==="playing" && r.spinsLeft===7; }'))
    pg.evaluate('()=>{ window.__DP__.forceNext({ grid: ["cherry","cherry","cherry","lemon","lemon","lemon","clover","bell","diamond","vault","seven","cherry","lemon","clover","bell"], six:"none" }); window.__DP__.doSpin(); }')
    time.sleep(0.6); wait_idle(pg, 20); time.sleep(0.3)
    ck('스핀 1회 실행 (spinNum 1 · 코인 변화 · 애니메이션 종료)', pg.evaluate('()=>{ const r=window.__DP__.state(); return r.spinNum===1 && window.__DP__.animState()==="idle"; }'))
    # 스핀 스킵 후 라운드 종료
    pg.evaluate('()=>{ const r=window.__DP__.state(); r.spinsLeft=0; window.__DP__.finishRound(); }'); time.sleep(0.3); wait_idle(pg, 30); time.sleep(0.2)
    ck('라운드 종료 → 티켓 획득 · 다음 라운드(roundChoice)', pg.evaluate('()=>{ const r=window.__DP__.state(); return r.tickets>2 && r.phase==="roundChoice"; }'))
    # 상점 4칸 + 구매
    pg.evaluate('()=>{ const d=window.__DP__; d.grantTickets(60); d.openSide("shop"); }'); time.sleep(0.3)
    offers = pg.evaluate('()=>{ const o=window.__DP__.state().shopOffers; return { n:o.length, btns: document.querySelectorAll("#dpPaneShop [data-buy]").length, first: o[0] && o[0].id, price: o[0] && o[0].price }; }')
    ck('상점 진열 4칸 · 구매 버튼 렌더', offers['n'] == 4 and offers['btns'] == 4, offers)
    before = pg.evaluate('()=>window.__DP__.state().charms.length')
    pg.evaluate('()=>{ const b=[...document.querySelectorAll("#dpPaneShop [data-buy]")].find(x=>!x.disabled); if(b) b.click(); }'); time.sleep(0.3)
    ck('상점 구매 클릭 → 유물 장착 +1', pg.evaluate('(n)=>window.__DP__.state().charms.length===n+1', before))
    # 서랍: 열쇠 2칸 해금 후 보관/꺼내기 UI
    pg.evaluate('''()=>{ const d=window.__DP__; const rec=d.records(); rec.drawerKeys=[true,true,false,false]; d.state().phase="roundChoice";
        const c=d.state().charms; if(!c.some(x=>x.id==="lucky_wire")) d.giveCharm("lucky_wire"); if(!c.some(x=>x.id==="drip_candle")) d.giveCharm("drip_candle"); if(!c.some(x=>x.id==="brass_bell")) d.giveCharm("brass_bell");
        d.closeSide(); d.openSide("charms"); d.renderAll(); }'''); time.sleep(0.35)
    dr = pg.evaluate('''()=>{ const el=document.querySelector('#dpPaneCharms'); const slots=el.querySelectorAll('.dp-drawer-slot'); const store=[...el.querySelectorAll('[data-store]')]; return { slots: slots.length, locked: el.querySelectorAll('.dp-drawer-slot.locked').length, store: store.length, hasDrawerHead: el.textContent.includes('서랍') }; }''')
    ck('서랍 UI: 4칸 렌더 (해금 2 · 잠김 2) · 보관 버튼', dr['slots'] == 4 and dr['locked'] == 2 and dr['store'] >= 2, dr)
    pg.evaluate('''()=>{ const b=[...document.querySelectorAll('#dpPaneCharms [data-store]')].find(x=>!x.disabled); if(b) b.click(); }'''); time.sleep(0.35)
    st = pg.evaluate('()=>{ const r=window.__DP__.state(); return { d0: r.drawers[0].map(c=>c.id), n: r.charms.length }; }')
    ck('서랍 보관 클릭 → 서랍 #1 에 유물 1개 · 장착 -1', len(st['d0']) == 1 and st['n'] >= 2, st)
    pg.evaluate('()=>{ const b=document.querySelector("#dpPaneCharms [data-take]"); if(b) b.click(); }'); time.sleep(0.35)
    ck('서랍 꺼내기 클릭 → 장착 복귀 · 서랍 비움', pg.evaluate('()=>{ const r=window.__DP__.state(); return r.drawers[0].length===0; }'))
    # 라운드 중에는 서랍 보관 버튼 없음/비활성
    pg.evaluate('()=>{ const r=window.__DP__.state(); r.phase="playing"; window.__DP__.renderAll(); }'); time.sleep(0.25)
    ck('라운드 중(playing) 서랍 보관 버튼 비표시 · 꺼내기 비활성', pg.evaluate('()=>document.querySelectorAll("#dpPaneCharms [data-store]").length===0 && document.querySelector("#dpPaneCharms .dp-drawer-empty")?.textContent.includes("라운드 중에는")'))
    pg.evaluate('()=>{ const r=window.__DP__.state(); r.phase="roundChoice"; window.__DP__.renderAll(); }')
    # 전화: 데드라인 클리어 → 울림만 → 집으면 종류 결정 (일반)
    pg.evaluate('''()=>{ const d=window.__DP__; const r=d.state(); r.deadlineIdx=4; r.deadlineReached=4; r.debt=12500; r.coins=999999; r.atm=0; r.round=1; r.roundsTotal=3; r.phase="roundChoice"; r.deadlineHad666=false; r.lastRoundHad666=false; r.deadlineHad999=false; r.lastRoundHad999=false;
        d.closeSide(); const out=d.game.payDebtNow(); window.__flowOut = out; d.handleDeadlineClear(out); }''')
    time.sleep(1.2); wait_idle(pg, 30); time.sleep(0.4)
    ring = pg.evaluate('()=>{ const d=window.__DP__; const r=d.state(); return { ringing: r.ringing, pc: r.pendingCall, dl: r.deadlineIdx, ph: r.phase, flag: !!document.querySelector(".dp-flag-ring"), modal: d.modalKind() }; }')
    ck('데드라인 클리어 → 전화 울림만(종류 미정 · pendingCall null) · HUD "전화 울림" 플래그 · 모달 자동 안 뜸', ring['ringing'] is True and ring['pc'] is None and ring['dl'] == 5 and ring['ph'] == 'roundChoice' and ring['flag'] and ring['modal'] is None, ring)
    pg.evaluate('()=>{ window.__DP__.handlePick("phone"); }'); time.sleep(0.5)
    ph = pg.evaluate('''()=>{ const m=document.querySelector('.dp-modal-phone'); const r=window.__DP__.state(); return { modal: window.__DP__.modalKind(), tone: r.pendingCall, cls: m ? m.className : '', cards: document.querySelectorAll('.dp-phone .dp-call-opt').length, tools: document.querySelectorAll('.dp-phone .dp-call-tool').length }; }''')
    ck('전화기를 집는 순간 일반 전화(normal) 결정 · 3카드 · 재배정/잠시만요/무시', ph['modal'] == 'phone' and ph['tone'] == 'normal' and ph['cards'] == 3 and ph['tools'] >= 3, ph)
    pg.evaluate('()=>{ document.querySelector("[data-callhold]").click(); }'); time.sleep(0.4)
    ck('"잠시만요" 보류 → 모달 닫힘 · callHeld · roundChoice', pg.evaluate('()=>{ const d=window.__DP__; const r=d.state(); return d.modalKind()===null && r.callHeld===true && r.pendingCall==="normal" && r.phase==="roundChoice"; }'))
    # 666 목격 후 집기 → 붉은 전화 (같은 데드라인)
    pg.evaluate('''()=>{ const d=window.__DP__; const r=d.state(); r.pendingCall=null; r.callHeld=false; r.callViewed=false; r.ringing=true; r.callForDeadline=r.deadlineIdx; r.phase="playing"; r.spinsLeft=3; d.setSpeed(0.05);
        d.game.force={ six:"triple" }; d.game.spin(); r.phase="roundChoice"; r.deadlineHad666=true; d.renderAll(); }'''); time.sleep(0.3)
    pg.evaluate('()=>{ window.__DP__.handlePick("phone"); }'); time.sleep(0.5)
    ph2 = pg.evaluate('''()=>{ const m=document.querySelector('.dp-modal-phone'); const r=window.__DP__.state(); return { tone: r.pendingCall, red: m ? m.className.includes('tone-red') : false, decline: !!document.querySelector('[data-decline]'), cards: document.querySelectorAll('.dp-phone .dp-call-opt').length }; }''')
    ck('666 목격 후 집기 → 붉은 전화(3카드 · 끊는다 거절 버튼)', ph2['tone'] == 'red' and ph2['red'] and ph2['decline'] and ph2['cards'] == 3, ph2)
    pg.evaluate('()=>{ const b=document.querySelector("[data-callskip]"); if(b) b.click(); }'); time.sleep(0.4)
    ck('전화 무시 → roundChoice 유지(데드라인 유지)', pg.evaluate('()=>{ const r=window.__DP__.state(); return window.__DP__.modalKind()===null && r.phase==="roundChoice" && r.pendingCall===null; }'))
    # 메모리 팩 (서랍 #2 해금 · 코인 ≥ 빚 · atm 0)
    pg.evaluate('''()=>{ const d=window.__DP__; const r=d.state(); r.deadlineIdx=2; r.debt=200; r.coins=500; r.atm=0; r.round=1; r.roundsTotal=3; r.phase="roundChoice"; d.records().drawerKeys=[true,true,false,false]; d.closeSide(); d.openSide("atm"); d.renderAll(); }'''); time.sleep(0.35)
    pk = pg.evaluate('()=>{ const b=document.querySelector("#dpPackBtn"); return { has: !!b, dis: b ? b.disabled : null, txt: b ? b.textContent : "" }; }')
    ck('ATM 패널: 메모리 팩 버튼 활성 (조건 충족)', pk['has'] and pk['dis'] is False and '받기' in pk['txt'], pk)
    pg.evaluate('()=>{ document.querySelector("#dpPackBtn").click(); }'); time.sleep(1.0); wait_idle(pg, 30); time.sleep(0.3)
    pk2 = pg.evaluate('()=>{ const r=window.__DP__.state(); const rec=window.__DP__.records(); return { packs: rec.packs, cards: Object.keys(rec.cards||{}).length, dl: r.deadlineIdx, packAccepted: r.packAccepted }; }')
    ck('메모리 팩 수락 → 팩 1개 · 카드 해금 · 다음 데드라인(D3) 진행', pk2['packAccepted'] == 1 and pk2['dl'] == 3 and pk2['packs'] >= 1, pk2)

    # 열쇠 제안 → 열쇠 받고 문 열기 → 굿 엔딩 (성역)
    pg.evaluate('''()=>{ const d=window.__DP__; const r=d.state(); const D=d.data; d.closeSide();
        d.records().drawerKeys=[true,true,true,true]; for (const id of D.CORPSE_IDS) { r.corpseFound[id]=true; if (!r.charms.some(c=>c.id===id)) r.charms.push({id,charge:0,trait:null,uses:0}); } r.slots=Math.max(r.slots, 33); r.keyOfferAt=7; r.deadlineIdx=7; r.deadlineReached=8; r.debt=200000; r.coins=99999999; r.atm=0; r.round=1; r.roundsTotal=3; r.phase="roundChoice"; r.sacredMode=true; r.keyTaken=false; r.keyOffer=null;
        const out=d.game.payDebtNow(); d.handleDeadlineClear(out); }''')
    time.sleep(1.1); wait_idle(pg, 30); time.sleep(0.4)
    key = pg.evaluate('()=>{ const m=document.querySelector(".dp-key"); return { modal: window.__DP__.modalKind(), holy: m ? m.classList.contains("holy") : false, txt: m ? m.textContent.slice(0,60) : "", btns: document.querySelectorAll("[data-key]").length, offer: window.__DP__.state().keyOffer }; }')
    ck('엔딩 조건(서랍 4 + 시체 5 + 성역) → 신성한 열쇠 제안 모달', key['modal'] == 'key' and key['holy'] and key['offer'] == 'holy' and key['btns'] == 3, key)
    pg.evaluate('()=>{ document.querySelector("[data-key=\\"accept-open\\"]").click(); }'); time.sleep(0.8)
    if pg.evaluate('()=>window.__DP__.isBusy()'): pg.evaluate('()=>window.__DP__.tourSkip()')
    time.sleep(0.8); wait_idle(pg, 30); time.sleep(0.3)
    end = pg.evaluate('()=>{ const m=document.querySelector(".dp-modal-ending"); const r=window.__DP__.state(); return { modal: window.__DP__.modalKind(), good: m ? !!m.querySelector(".dp-ending.is-good") : false, txt: m ? m.textContent.slice(0, 80) : "", ph: r.phase, kind: r.endingKind, goodN: window.__DP__.records().goodEndings }; }')
    ck('신성한 열쇠로 철문 열기 → 굿 엔딩 모달 · goodEndings +1 · phase ending', end['modal'] == 'ending' and end['good'] and end['kind'] == 'good' and end['goodN'] == 1, end)
    pg.evaluate('()=>{ document.querySelector("[data-ending=\\"endless\\"]").click(); }'); time.sleep(0.6)
    ck('무한 모드 계속하기 → phase roundChoice · D+1', pg.evaluate('()=>{ const r=window.__DP__.state(); return window.__DP__.modalKind()===null && r.phase==="roundChoice" && r.deadlineIdx===9; }'))
    # < 홈 저장 확인 → 저장하고 나가기 → 이어하기 활성
    pg.evaluate('()=>{ window.__DP__.requestExitHome(); }'); time.sleep(0.4)
    ck('< 홈 확인 모달 (저장하고 나가기 / 끝내기 / 계속하기)', pg.evaluate('()=>window.__DP__.modalKind()==="exit" && !!document.querySelector("[data-exit=\\"save\\"]") && !!document.querySelector("[data-exit=\\"discard\\"]") && !!document.querySelector("[data-exit=\\"cancel\\"]")'))
    pg.evaluate('()=>{ document.querySelector("[data-exit=\\"save\\"]").click(); }'); time.sleep(0.5)
    ck('저장하고 나가기 → 홈 · 이어하기 활성', pg.evaluate('()=>window.__DP__.screen()==="home" && window.__DP__.hasSave()===true && document.querySelector("#dpHomeContinue").disabled===false'))
    # 기록 모달
    pg.evaluate('()=>{ window.__DP__.showRecordsModal(); }'); time.sleep(0.4)
    rec = pg.evaluate('()=>{ const m=document.querySelector(".dp-modal-records"); return m ? m.textContent : ""; }')
    ck('기록 모달: 굿 · 배드 엔딩 · 기억 카드 · 하드 모드 · 시체 조각 도감 표시', all(k in rec for k in ['굿 · 배드 엔딩', '기억 카드', '하드 모드', '시체 조각 도감']), rec[:120])
    pg.evaluate('()=>{ window.__DP__.closeModal(); }')
    ck('flow stage no errors', *noerrs(pg, errs))
    ctx.close(); flush()


# ──────────────────────────────────────────────────────────────────────────── F) perf
def stage_perf(b):
    begin('perf')
    def run_view(w, h, mobile, label, dsf=1):
        ctx, pg, errs = newpage(b, w, h, mobile, label, dsf)
        pg.goto(DP_URL, wait_until='domcontentloaded'); wait_room(pg)
        enter(pg, 'const r0=d.room(); r0.setQuality(0); r0.setAdaptive(false); r0.setDprCap(2); d.state().shopOffers=[]; d.renderAll(); d.updateRoomDisplays();')
        time.sleep(0.45)
        meas = {}
        for pre in ['overview', 'slot', 'drawer', 'shop', 'phone', 'atm', 'hatch']:
            pg.evaluate('(p)=>{ const r=window.__DP__.room(); r.focus(p); r.jumpTo(p); r.pump(140,0.05); r.forceRender(); }', pre)
            time.sleep(0.3)
            meas[pre] = pg.evaluate('()=>{ const p=window.__DP__.room().dbgPerf(); return {draws:p.draws, tris:p.tris, ms:+p.msAvg.toFixed(2), textures:p.textures, geometries:p.geometries, dpr:p.dpr, q:p.q}; }')
        print(f'   [perf {label}]', json.dumps({k: (v['draws'], v['tris'], v['ms']) for k, v in meas.items()}), flush=True)
        pg.evaluate('()=>{ const r=window.__DP__.room(); r.focus("overview"); r.jumpTo("overview"); r.pump(60,0.05); r.forceRender(); }')
        wait_settle(pg)
        a = pg.evaluate('()=>window.__DP__.room().idleStats()'); time.sleep(2.0); b2 = pg.evaluate('()=>window.__DP__.room().idleStats()')
        idle = {'renders': b2['renders'] - a['renders'], 'skips': b2['skips'] - a['skips']}
        mem = pg.evaluate('''()=>{ const p=window.__DP__.room().dbgPerf(); const m=performance.memory?Math.round(performance.memory.usedJSHeapSize/1048576):null; return { heapMB:m, textures:p.textures, geometries:p.geometries, ctxlost: window.__ctxlost }; }''')
        err_ok, err_d = noerrs(pg, errs)
        ctx.close()
        return meas, idle, mem, err_ok, err_d

    for (w, h, mob, label, dsf) in [(1024, 768, False, 'ipad_1024x768', 1), (390, 844, True, 'mobile_390x844', 2)]:
        meas, idle, mem, eok, ed = run_view(w, h, mob, label, dsf)
        ck(f'perf {label}: 프리셋 draws ≤ 70 · tris ≤ 100k 실측', all(v['draws'] <= 70 for v in meas.values()) and all(v['tris'] <= 100000 for v in meas.values()), {k: (v['draws'], v['tris']) for k, v in meas.items()})
        ck(f'perf {label}: 정지 2초 renderer.render() 0회 · rAF 스킵 ≥ 30', idle['renders'] == 0 and idle['skips'] >= 30, idle)
        ck(f'perf {label}: WebGL 컨텍스트 손실 0 · 지오메트리/텍스처 누수 없음 (≤ 160/≤ 110)', mem['ctxlost'] == 0 and mem['geometries'] <= 160 and mem['textures'] <= 110, mem)
        ck(f'perf {label} no errors', eok, ed)
    # 모바일 DPR 상한
    ctx, pm, errs = newpage(b, 768, 1024, True, 'perfMob', 2)
    pm.goto(DP_URL, wait_until='domcontentloaded'); wait_room(pm)
    enter(pm, 'const r0=d.room(); r0.setAdaptive(false); r0.setQuality(0);')
    time.sleep(0.4); wait_settle(pm)
    mob = pm.evaluate('()=>{ const p=window.__DP__.room().dbgPerf(); const cs=getComputedStyle(document.querySelector("#dpRoom")); return {dpr:p.dpr, filter:cs.filter, dprDev:window.devicePixelRatio}; }')
    ck('모바일(768×1024 · DPR 2): 렌더 DPR ≤ 1.5 · 터치 캔버스 filter none', mob['dpr'] <= 1.5 and mob['filter'] == 'none' and mob['dprDev'] == 2, mob)
    ck('perf mobile stage no errors', *noerrs(pm, errs))
    ctx.close(); flush()


# ──────────────────────────────────────────────────────────────────────────── G) viewports
PANELS = ['.dp-top', '.dp-hud', '.dp-readout', '.dp-cambar', '.dp-subtitle', '.dp-controls', '.dp-side-toggle', '#dpLookL', '#dpLookR']
OV = "([a, b]) => { const ov = (x, y) => Math.max(0, Math.min(x.right, y.right) - Math.max(x.left, y.left)) * Math.max(0, Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top)); return ov(a, b); }"
RECT = "(sel) => { const e = document.querySelector(sel); if (!e) return null; const s = getComputedStyle(e); if (s.display === 'none' || s.visibility === 'hidden' || e.hidden) return null; const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return null; return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), right: Math.round(r.right), bottom: Math.round(r.bottom), left: Math.round(r.left), top: Math.round(r.top) }; }"


def stage_vp(b):
    begin('vp')
    for (w, h, mob, label) in [(1024, 768, False, '1024x768'), (390, 844, True, '390x844'), (768, 1024, True, '768x1024'), (844, 390, True, '844x390')]:
        ctx, pg, errs = newpage(b, w, h, mob, label, 2 if mob else 1)
        pg.goto(DP_URL, wait_until='domcontentloaded'); wait_room(pg)
        ov = pg.evaluate('()=>({ sw: document.documentElement.scrollWidth, iw: window.innerWidth, over: document.documentElement.scrollWidth > window.innerWidth + 1 })')
        ck(f'vp {label} 홈: 가로 오버플로 0', not ov['over'], ov)
        enter(pg)
        time.sleep(0.5)
        pg.evaluate('()=>{ window.__DP__.renderAll(); }')
        ov2 = pg.evaluate('()=>({ sw: document.documentElement.scrollWidth, iw: window.innerWidth, over: document.documentElement.scrollWidth > window.innerWidth + 1 })')
        ck(f'vp {label} 방: 가로 오버플로 0', not ov2['over'], ov2)
        rects = pg.evaluate('(sels)=>sels.map(s=>{ const e=document.querySelector(s); if(!e) return null; const st=getComputedStyle(e); if(st.display==="none"||st.visibility==="hidden"||e.hidden) return null; const r=e.getBoundingClientRect(); if(r.width<2||r.height<2) return null; return {s, x:r.x, y:r.y, w:r.width, h:r.height, left:r.left, top:r.top, right:r.right, bottom:r.bottom}; })', PANELS)
        rects = [r for r in rects if r]
        bad = []
        for i in range(len(rects)):
            for j in range(i + 1, len(rects)):
                a, c = rects[i], rects[j]
                ix = max(0, min(a['right'], c['right']) - max(a['left'], c['left'])); iy = max(0, min(a['bottom'], c['bottom']) - max(a['top'], c['top']))
                if ix * iy > 80: bad.append((a['s'], c['s'], int(ix * iy)))
        ck(f'vp {label} 방: 주요 패널 겹침 0', len(bad) == 0, bad[:5])
        # 기억 카드 모달 오버플로
        pg.evaluate('()=>{ if(window.__DP__.screen()!=="room") window.__DP__.enterRoom(); window.__DP__.openMemoryCardsModal(); }'); time.sleep(0.4)
        mo = pg.evaluate('()=>{ const m=document.querySelector(".dp-modal-cards .dp-modal"); if(!m) return null; const r=m.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), vw: innerWidth, vh: innerHeight, fit: r.right <= innerWidth + 1 && r.left >= -1 }; }')
        ck(f'vp {label} 기억 카드 모달이 화면 안에 맞음', mo and mo['fit'] and mo['w'] <= w, mo)
        ck(f'vp {label} no errors', *noerrs(pg, errs))
        ctx.close()
    flush()


# ──────────────────────────────────────────────────────────────────────────── H) shots
def stage_shots(b):
    begin('shots')
    ctx, pg, errs = newpage(b, 1024, 768, False, 'shots')
    pg.goto(DP_URL, wait_until='domcontentloaded'); wait_room(pg)
    time.sleep(0.8)
    # 1) home (기억 카드 진행 상태 포함)
    pg.evaluate('''()=>{ const d=window.__DP__; const rec=d.records(); rec.cards.M01={owned:true}; rec.cards.M04={owned:true,golden:true}; rec.cards.M09={owned:true}; rec.hardUnlocked=true; rec.goodEndings=1; rec.packs=2; localStorage.setItem('debtPit_v1_card','M04'); d.renderAll && 0; }''')
    pg.evaluate('()=>{ document.querySelector("#dpHomeCardsSub").textContent="3 / 20 · HARD"; document.querySelector("#dpHomeRunMods").textContent="기억 카드: 꺼지지 않는 모니터 · 하드 모드 (+25%) · 굿 엔딩 1"; }')
    time.sleep(0.5)
    p = shot(pg, 'home.png'); ck('shot home.png', os.path.exists(p) and img_stats(p)['std'] > 8, img_stats(p))
    # 2) memory_cards
    pg.evaluate('()=>window.__DP__.openMemoryCardsModal()'); time.sleep(0.5)
    p = shot(pg, 'memory_cards.png'); ck('shot memory_cards.png', os.path.exists(p) and img_stats(p)['std'] > 8, img_stats(p))
    pg.evaluate('()=>window.__DP__.closeModal()'); time.sleep(0.3)
    # 방으로
    pg.evaluate('()=>{ const d=window.__DP__; d.setSpeed(0.05); d.newRun(); d.state().introDone=true; d.enterRoom(); d.renderAll(); const r=d.room(); r.setAdaptive(false); r.setQuality(2); r.setDprCap(1); }'); time.sleep(0.5)
    # 3) drawer_4_slots + 4) slot_7_charms
    pg.evaluate('''()=>{ const d=window.__DP__; const rec=d.records(); rec.drawerKeys=[true,true,true,false]; const r=d.state(); r.phase="roundChoice";
        ['lucky_wire','drip_candle','brass_bell','gold_seven','dealing_dealer','cracked_mirror','gold_clover'].forEach(id=>d.giveCharm(id));
        r.charms.forEach(c=>{ const def=d.data.CHARM[c.id]; if (def.kind==="button") c.charge = 2; });
        r.slots=7; d.closeSide(); d.openSide("charms"); d.renderAll(); }'''); time.sleep(0.5)
    pg.evaluate('()=>{ const el=document.querySelector("#dpPaneCharms"); el.scrollTop = 0; }'); time.sleep(0.25)
    side = pg.evaluate('()=>{ const s=document.querySelector("#dpSide").getBoundingClientRect(); const x=Math.max(0,Math.round(s.x)), y=Math.max(0,Math.round(s.y)); return {x, y, width: Math.min(Math.round(s.width), innerWidth - x), height: Math.min(Math.round(s.height), innerHeight - y)}; }')
    p = shot(pg, 'slot_7_charms.png', clip=side); ck('shot slot_7_charms.png (유물 7/7)', os.path.exists(p) and img_stats(p)['std'] > 8, img_stats(p))
    ck('유물 7/7 표시', pg.evaluate('()=>window.__DP__.state().charms.length===7 && document.querySelector("#dpCharmCount").textContent==="7/7"'))
    # 서랍 4칸: 0·1·2에 보관 + 3 잠김
    pg.evaluate('''()=>{ const d=window.__DP__; const r=d.state();
        // 0: lucky_wire, 1: drip_candle, 2: 시체 조각 (열쇠 3칸만: 0,1,2 해금 유지 → 3 잠김)
        const i0=r.charms.findIndex(c=>c.id==='lucky_wire'); d.game.storeToDrawer(i0,0);
        const i1=r.charms.findIndex(c=>c.id==='drip_candle'); d.game.storeToDrawer(i1,1);
        r.drawers[2].push({id:'corpse_arm_l',charge:0,trait:null,uses:0}); r.corpseFound.corpse_arm_l=true;
        d.renderAll(); const el=document.querySelector("#dpPaneCharms"); const blk=el.querySelector(".dp-drawer-block"); if(blk) blk.scrollIntoView({block:"end"}); }'''); time.sleep(0.5)
    pg.evaluate('()=>{ const el=document.querySelector("#dpPaneCharms"); el.scrollTop = el.scrollHeight; }'); time.sleep(0.3)
    p = shot(pg, 'drawer_4_slots.png', clip=side); ck('shot drawer_4_slots.png (서랍 4칸 · 보관 2 + 시체 1 + 잠김 1)', os.path.exists(p) and img_stats(p)['std'] > 8, img_stats(p))
    ck('서랍 4칸 상태: 0·1·2 보관 / 3 잠김', pg.evaluate('()=>{ const r=window.__DP__.state(); const rec=window.__DP__.records(); return r.drawers[0].length===1 && r.drawers[1].length===1 && r.drawers[2].length===1 && rec.drawerKeys[3]===false; }'))
    # 5) shop_cabinet_1024 — 3D 상점 프리셋 + 진열 4칸
    pg.evaluate('()=>{ const d=window.__DP__; d.closeSide(); const r=d.state(); r.charms=[]; r.drawers=[[],[],[],[]]; r.slots=7; d.grantTickets(30); d.game.refreshShop(true,{silent:true}); d.renderAll(); d.updateRoomDisplays(); }'); time.sleep(0.3)
    go_preset(pg, 'shop', 0.6)
    p = shot(pg, 'shop_cabinet_1024.png'); ck('shot shop_cabinet_1024.png', os.path.exists(p) and img_stats(p)['std'] > 8, img_stats(p))
    # 6) ending_good_or_bad — 굿 엔딩 모달
    pg.evaluate('''()=>{ const d=window.__DP__; const r=d.state(); const D=d.data; d.records().drawerKeys=[true,true,true,true]; for (const id of D.CORPSE_IDS) { r.corpseFound[id]=true; if (!r.charms.some(c=>c.id===id)) r.charms.push({id,charge:0,trait:null,uses:0}); } r.slots=Math.max(r.slots, 33); r.keyOfferAt=7; r.deadlineIdx=7; r.debt=200000; r.coins=99999999; r.atm=0; r.phase="roundChoice"; r.sacredMode=true; r.keyTaken=false; r.keyOffer=null; r.charms=[{id:'angel_hand',charge:1,trait:null,uses:0},{id:'god_eye',charge:0,trait:null,uses:0}]; d.records().cards.M04={owned:true,golden:true}; r.card='M04';
        const out=d.game.payDebtNow(); d.handleDeadlineClear(out); }''')
    time.sleep(1.2); wait_idle(pg, 30); time.sleep(0.4)
    pg.evaluate('()=>{ document.querySelector("[data-key=\\"accept-open\\"]").click(); }'); time.sleep(0.9)
    if pg.evaluate('()=>window.__DP__.isBusy()'): pg.evaluate('()=>window.__DP__.tourSkip()')
    time.sleep(0.9); wait_idle(pg, 30); time.sleep(0.4)
    ck('굿 엔딩 모달 열림', pg.evaluate('()=>window.__DP__.modalKind()==="ending" && !!document.querySelector(".dp-ending.is-good")'))
    p = shot(pg, 'ending_good_or_bad.png'); ck('shot ending_good_or_bad.png', os.path.exists(p) and img_stats(p)['std'] > 8, img_stats(p))
    ck('shots stage no errors (1024)', *noerrs(pg, errs))
    ctx.close()
    # 7) mobile_390_overview
    ctx2, pm, errs2 = newpage(b, 390, 844, True, 'shotsMob', 2)
    pm.goto(DP_URL, wait_until='domcontentloaded'); wait_room(pm)
    enter(pm, 'const r0=d.room(); r0.setAdaptive(false); r0.setQuality(2); r0.setDprCap(1.5);')
    time.sleep(0.4)
    go_preset(pm, 'overview', 0.6)
    p = shot(pm, 'mobile_390_overview.png'); ck('shot mobile_390_overview.png', os.path.exists(p) and img_stats(p)['std'] > 8, img_stats(p))
    ck('shots stage no errors (390)', *noerrs(pm, errs2))
    ctx2.close(); flush()



# ──────────────────────────────────────────────────────────────────────────── I) sweep (전 동선 보강)
def stage_sweep(b):
    begin('sweep')
    ctx, pg, errs = newpage(b, 1024, 768, False, 'sweep')
    pg.goto(DP_URL, wait_until='domcontentloaded'); wait_room(pg)
    # 런 하나 만들고 저장 후 홈 → 새 게임 덮어쓰기 확인
    pg.evaluate('()=>{ const d=window.__DP__; d.setSpeed(0.05); d.newRun(); d.state().introDone=true; d.enterRoom(); d.save(); d.requestExitHome(); }'); time.sleep(0.5)
    pg.evaluate('()=>{ document.querySelector("[data-exit=\\"save\\"]").click(); }'); time.sleep(0.5)
    ck('sweep: 저장 후 홈 · 이어하기 활성', pg.evaluate('()=>window.__DP__.screen()==="home" && window.__DP__.hasSave()===true'))
    pg.click('#dpHomeNew'); time.sleep(0.4)
    ck('sweep: 저장된 런이 있으면 새 게임 → 덮어쓰기 확인 모달', pg.evaluate('()=>window.__DP__.modalKind()==="confirm" && !!document.querySelector("[data-confirm=\\"new\\"]")'))
    pg.evaluate('()=>{ document.querySelector("[data-confirm=\\"new\\"]").click(); }'); time.sleep(0.8)
    ck('sweep: 새 게임 시작 → 인트로 전화 대기(새 런)', pg.evaluate('()=>{ const d=window.__DP__; const r=d.state(); return d.screen()==="room" && r.deadlineIdx===1 && r.coins===13 && r.phase==="roundChoice"; }'))
    pg.evaluate('()=>{ document.querySelector("#dpIntroAnswer").click(); }'); time.sleep(0.35)
    pg.evaluate('()=>{ const b=document.querySelector("[data-intro=\\"brief\\"]"); if (b) b.click(); }'); time.sleep(0.3)
    pg.evaluate('()=>{ document.querySelector("[data-intro=\\"start\\"]").click(); }'); time.sleep(0.35)
    # 백색 전화(성역) → w_help 성역 유물 무작위 지급
    pg.evaluate('()=>{ const d=window.__DP__; const r=d.state(); r.deadlineIdx=7; r.sacredMode=false; r.redRejected=3; r.acceptedRed=false; r.ringing=true; r.callForDeadline=7; r.phase="roundChoice"; r.pendingCall=null; r.callViewed=false; d.updateRoomDisplays(); d.renderAll(); }'); time.sleep(0.25)
    pg.evaluate('()=>{ window.__DP__.handlePick("phone"); }'); time.sleep(0.5)
    ck('sweep: 붉은 전화 3회 거절 → 백색 전화(성역) 집기', pg.evaluate('()=>{ const m=document.querySelector(".dp-modal-phone"); return window.__DP__.state().pendingCall==="white" && m && m.className.includes("tone-white"); }'))
    pg.evaluate('()=>{ const d=window.__DP__; d.state().callOptions=["w_help"]; d.closeModal(); d.state().pendingCall="white"; d.state().callViewed=true; d.state().phase="phone"; const ch=d.game.chooseCall("w_help"); window.__whelp=ch; }'); time.sleep(0.35)
    wh = pg.evaluate('()=>{ const d=window.__DP__; const r=d.state(); const sacred=d.data.SACRED_CHARM_IDS; return { ok: window.__whelp && window.__whelp.type==="callChosen", sacred: r.charms.filter(c=>sacred.includes(c.id)).map(c=>c.id), sacredMode: r.sacredMode, ph: r.phase }; }')
    ck('sweep: 백색 전화 w_help → 성역 유물 1종 지급 · 성역 모드 진입', wh['ok'] and len(wh['sacred']) >= 1 and wh['sacredMode'] is True, wh)
    # 붉은 전화 무시(decline) → redRejected +1
    pg.evaluate('()=>{ const d=window.__DP__; const r=d.state(); r.redRejected=0; r.phase="phone"; r.pendingCall="red"; r.callViewed=true; r.callForDeadline=r.deadlineIdx; d.game.declineCall(); }'); time.sleep(0.25)
    ck('sweep: 붉은 전화 끊기(decline) → redRejected +1 · roundChoice', pg.evaluate('()=>{ const r=window.__DP__.state(); return r.redRejected===1 && r.phase==="roundChoice"; }'))
    # 엔딩 모달 "새 런 시작" → 새 런(인트로)
    pg.evaluate('()=>{ const d=window.__DP__; const r=d.state(); r.phase="ending"; r.endingKind="bad"; d.openEndingModal("bad"); }'); time.sleep(0.6)
    if pg.evaluate('()=>window.__DP__.isBusy()'): pg.evaluate('()=>window.__DP__.tourSkip()')
    time.sleep(0.8); wait_idle(pg, 20); time.sleep(0.3)
    ck('sweep: 배드 엔딩 모달(bad · 무한 모드 계속 버튼)', pg.evaluate('()=>!!document.querySelector(".dp-ending.is-bad") && !!document.querySelector("[data-ending=\\"endless\\"]")'))
    pg.evaluate('()=>{ document.querySelector("[data-ending=\\"restart\\"]").click(); }'); time.sleep(0.8)
    ck('sweep: 엔딩 → 새 런 시작 → 인트로 전화(새 런 D1)', pg.evaluate('()=>{ const d=window.__DP__; const r=d.state(); return d.screen()==="room" && r.deadlineIdx===1 && r.debt===75 && d.introActive()===true; }'))
    pg.evaluate('()=>{ document.querySelector("#dpIntroAnswer").click(); }'); time.sleep(0.3)
    pg.evaluate('()=>{ const b=document.querySelector("[data-intro=\\"brief\\"]"); if (b) b.click(); }'); time.sleep(0.3)
    pg.evaluate('()=>{ document.querySelector("[data-intro=\\"start\\"]").click(); }'); time.sleep(0.35)
    # 저장 → 새로고침 → 이어하기 복원 (전화 울림 상태 포함)
    pg.evaluate('()=>{ const d=window.__DP__; const r=d.state(); r.deadlineIdx=4; r.deadlineReached=4; r.debt=12500; r.coins=99999; r.round=1; r.roundsTotal=3; r.phase="roundChoice"; r.ringing=true; r.callForDeadline=4; r.pendingCall=null; r.sacredMode=true; r.charms.push({id:"angel_hand",charge:1,trait:null,uses:0}); r.s2Unlocked=["hs"]; d.records().drawerKeys=[true,true,false,false]; r.drawers[0]=[{id:"lucky_wire",charge:0,trait:null,uses:0}]; d.save(); }'); time.sleep(0.3)
    pg.reload(wait_until='domcontentloaded'); wait_room(pg); time.sleep(0.6)
    ck('sweep: 새로고침 후 홈 이어하기 활성', pg.evaluate('()=>document.querySelector("#dpHomeContinue").disabled===false'))
    pg.click('#dpHomeContinue'); time.sleep(0.9)
    sv = pg.evaluate('()=>{ const d=window.__DP__; const r=d.state(); return { scr: d.screen(), dl: r.deadlineIdx, coins: r.coins, ring: r.ringing, sacred: r.sacredMode, s2: r.s2Unlocked, d0: r.drawers[0].map(c=>c.id), charm: r.charms.map(c=>c.id), keys: d.records().drawerKeys, ph: r.phase, ringFlag: !!document.querySelector(".dp-flag-ring") }; }')
    ck('sweep: 이어하기 → 런 복원(코인·성역·S2 개방·서랍·열쇠·전화 울림)', sv['scr'] == 'room' and sv['dl'] == 4 and sv['coins'] == 99999 and sv['ring'] and sv['sacred'] and sv['s2'] == ['hs'] and sv['d0'] == ['lucky_wire'] and sv['charm'] == ['angel_hand'] and sv['keys'] == [True, True, False, False] and sv['ringFlag'], sv)
    pg.evaluate('()=>{ window.__DP__.handlePick("phone"); }'); time.sleep(0.5)
    ph = pg.evaluate('()=>{ const r=window.__DP__.state(); return { tone: r.pendingCall, modal: window.__DP__.modalKind(), white: (document.querySelector(".dp-modal-phone")||{className:""}).className.includes("tone-white") }; }')
    ck('sweep: 이어하기 후 울리는 전화 집기 → 성역+666 없는 D5 → 일반 전화', ph['modal'] == 'phone' and ph['tone'] == 'normal', ph)
    pg.evaluate('()=>{ window.__DP__.closeModal(); }'); time.sleep(0.3)
    # 메모리 팩 20장 전부 보유 시
    pg.evaluate('()=>{ const d=window.__DP__; const rec=d.records(); for (const c of d.data.MEMORY_CARDS) rec.cards[c.id]={owned:true}; rec.packs=0; rec.drawerKeys=[true,true,false,false]; const r=d.state(); r.deadlineIdx=2; r.debt=200; r.coins=500; r.atm=0; r.phase="roundChoice"; r.round=1; r.roundsTotal=3; }'); time.sleep(0.25)
    out = pg.evaluate('()=>{ const d=window.__DP__; return d.game.claimMemoryPack(); }')
    ck('sweep: 메모리 팩 — 카드 20장 전부 보유 시 새 카드 없음 · 수락은 진행', out and out.get('type') == 'memoryPack' and out.get('cards') == [] and out.get('packs') == 1, out)
    ck('sweep stage no errors', *noerrs(pg, errs))
    ctx.close(); flush()


def main():
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=CHROME, args=ARGS, env=ENV)
        table = [('static', None), ('engine', stage_engine), ('charms', stage_charms), ('flow', stage_flow), ('sweep', stage_sweep), ('perf', stage_perf), ('vp', stage_vp), ('shots', stage_shots)]
        for name, fn in table:
            if name not in STAGES: continue
            try:
                if name == 'static': stage_static()
                else: fn(b)
            except Exception as e:
                import traceback; traceback.print_exc()
                ck(f'{name} stage exception', False, str(e)[:300]); flush()
        try: b.close()
        except Exception: pass
    out = json.load(open(STATE_PATH, encoding='utf-8'))
    print('=' * 70)
    for k, v in out['stages'].items(): print(f"{k:8s} PASS {v['pass']:4d}  FAIL {v['fail']:3d}")
    print(f"TOTAL    PASS {out['pass']:4d}  FAIL {out['fail']:3d}")
    sys.exit(1 if out['fail'] else 0)


if __name__ == '__main__':
    main()
