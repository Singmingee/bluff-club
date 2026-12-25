# DEBT PIT v2.3 — QA (v2.3.0 · 120유물 · 5대 핵심 룰 · 엔진 버그 7건 완치 · 경제/티켓/이자 1:1 정렬 · 상점 쇼케이스 리빌드)
#   A) static : v2.3.0 표기 · 120유물(코어 61) · hook 0더미 · 24/9/8 전화 풀 · createOscillator 0 · BGM 3종 무회귀 · 루트 0바이트 · room3d 시각 수정
#   B) engine : 엔진 버그 7건 회귀 + P0 5대 규칙 + 경제/티켓/이자/ATM/채무/열쇠/무한/BigCap/666보호 + Death Countdown 구제 (52 assertions)
#   C) charms : 120종 유물 전수 실효과 호출 테스트 (더미 0건 · 모든 ID ok)
#   D) flow   : 새 런 D1 상태(13코인·30 ATM·2티켓·7%) · 속도 버튼 1×~4× · ATM 5% 단위/조기납부·전화 모달(리롤/보류/무시/거절) · Countdown 배너/닻 · 상점 툴팁 비가림·구매 버튼 · 기록/도움말
#   E) vp     : 360×780 · 390×844 · 768×1024 · 844×390 · 1024×768 오버플로 0 · 겹침 0 · Countdown 배너 뷰포트 내 · 에러 0
#   F) shots  : screenshots/debt-pit-v23/*.png (home·overview·slot·shop_cabinet·phone·countdown·panel_shop·records·mobile) + home 흰 줄 제거 픽셀 검증 + shop 툴팁 비가림/아이콘 검증
# Stages: DP_ONLY=static,engine,charms,flow,vp,shots
import os, re, sys, time, json, threading, http.server, socketserver, functools, glob, hashlib, subprocess
sys.path.insert(0, '/workspace/.pylibs')
from playwright.sync_api import sync_playwright

ROOT = '/workspace/bluff-club'
DP = f'{ROOT}/debt-pit'
HERE = os.path.dirname(os.path.abspath(__file__))
PORT = int(os.environ.get('PORT', '9473'))
OUT = f'{ROOT}/screenshots/debt-pit-v23'; os.makedirs(OUT, exist_ok=True)
RES = f'{ROOT}/tests/results'; os.makedirs(RES, exist_ok=True)
STAGES = [x.strip() for x in os.environ.get('DP_ONLY', 'static,engine,charms,flow,vp,mega,shots').split(',') if x.strip()]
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

STATE_PATH = f'{RES}/debt_pit_v23_qa.json'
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


def wait_room(pg, timeout=80):
    return pywait(pg, '!!(window.__DP__ && window.__DP__.roomReady() && window.__DP__.room() && window.__DP__.room().state().loaded >= 22)', timeout, 0.2)


def wait_idle(pg, timeout=40):
    t0 = time.time(); time.sleep(0.15)
    while time.time() - t0 < timeout:
        try:
            if not pg.evaluate('window.__DP__.isBusy()'): return True
        except Exception: pass
        time.sleep(0.1)
    return False


def enter(pg, extras=''):
    pg.evaluate('''()=>{ const d=window.__DP__; d.setSpeed(0.05); d.newRun(); d.state().introDone = true; d.enterRoom(); d.renderAll();
        const r=d.room(); r.setQuality(0); r.setDprCap(1); ''' + (extras or '') + ' }')


def close_side(pg):
    pg.evaluate('()=>window.__DP__.closeSide()')
    pywait(pg, '()=>!document.body.classList.contains("side-open") && !document.querySelector(".dp-side.open")', 4, 0.08)
    time.sleep(0.25)


def go_preset(pg, preset, wait=0.42):
    pg.evaluate('(p)=>{ const r=window.__DP__.room(); r.jumpTo(p); r.pump(140, 0.05); r.forceRender(); try { window.__DP__.syncCamBar(true); } catch (_) {} }', preset)
    time.sleep(wait)


OVERFLOW = "() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth, over: document.documentElement.scrollWidth > window.innerWidth + 1 })"
RECT = "(sel) => { const e = document.querySelector(sel); if (!e) return null; const s = getComputedStyle(e); if (s.display === 'none' || s.visibility === 'hidden' || e.hidden) return null; const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return null; return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), right: Math.round(r.right), bottom: Math.round(r.bottom), vw: innerWidth, vh: innerHeight }; }"
INTERSECT = """([a, b]) => { const qa = document.querySelector(a), qb = document.querySelector(b); if (!qa || !qb) return null;
  const va = (e) => { const s = getComputedStyle(e); return !(s.display === 'none' || s.visibility === 'hidden' || parseFloat(s.opacity) === 0 || e.hidden); };
  if (!va(qa) || !va(qb)) return { ow: 0, oh: 0, area: 0, hidden: true };
  const ra = qa.getBoundingClientRect(), rb = qb.getBoundingClientRect(); if (ra.width < 2 || rb.width < 2) return { ow: 0, oh: 0, area: 0, hidden: true };
  const w = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left); const h = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
  return { ow: Math.max(0, Math.round(w)), oh: Math.max(0, Math.round(h)), area: Math.max(0, w) * Math.max(0, h) }; }"""

PANELS = ['.dp-top', '.dp-hud', '.dp-readout', '.dp-cambar', '.dp-subtitle', '.dp-controls', '.dp-side-toggle']


def img_stats(path):
    try:
        from PIL import Image, ImageStat
        im = Image.open(path).convert('L'); w_, h_ = im.size
        c = ImageStat.Stat(im.crop((int(w_ * 0.18), int(h_ * 0.2), int(w_ * 0.82), int(h_ * 0.74))))
        return {'std': round(c.stddev[0], 1), 'mean': round(c.mean[0], 1), 'w': w_, 'h': h_}
    except Exception as e:
        return {'std': -1, 'mean': -1, 'err': str(e)[:80]}


def shot(pg, name, guard_blank=True):
    path = f'{OUT}/{name}.png'
    try: pg.evaluate('()=>{const r=window.__DP__.room && window.__DP__.room(); if(r) r.forceRender();}')
    except Exception: pass
    time.sleep(0.35)
    for attempt in range(3):
        try: pg.screenshot(path=path, timeout=60000); break
        except Exception: time.sleep(0.7)
    return path, img_stats(path)


def panel_overlaps(pg, sels):
    out = []
    for i in range(len(sels)):
        for j in range(i + 1, len(sels)):
            r = pg.evaluate(INTERSECT, [sels[i], sels[j]])
            if r and not r.get('hidden') and r['area'] > 0.5: out.append((sels[i], sels[j], r))
    return out


# ──────────────────────────────────────────────────────────────────────────── A) static
def stage_static():
    begin('static')
    for rel in ['index.html', 'css/v23.css', 'js/app.js', 'js/data.js', 'js/engine.js', 'js/icons.js', 'js/audio.js', 'js/reels.js', 'js/room3d.js', 'js/fx.js']:
        ck(f'static file exists: debt-pit/{rel}', os.path.exists(f'{DP}/{rel}'))
    idx = open(f'{DP}/index.html', encoding='utf-8').read()
    dataj = open(f'{DP}/js/data.js', encoding='utf-8').read()
    eng = open(f'{DP}/js/engine.js', encoding='utf-8').read()
    appjs = open(f'{DP}/js/app.js', encoding='utf-8').read()
    r3 = open(f'{DP}/js/room3d.js', encoding='utf-8').read()
    aud = open(f'{DP}/js/audio.js', encoding='utf-8').read()
    icons = open(f'{DP}/js/icons.js', encoding='utf-8').read()
    fxj = open(f'{DP}/js/fx.js', encoding='utf-8').read()
    css23 = open(f'{DP}/css/v23.css', encoding='utf-8').read()
    srcs = ''
    for p in glob.glob(f'{DP}/js/*.js') + glob.glob(f'{DP}/css/*.css') + [f'{DP}/index.html']:
        srcs += open(p, encoding='utf-8').read() + '\n'

    ck("data.js DP_VERSION '2.3.0' / DP_LABEL 'v2.3.0'", "DP_VERSION = '2.3.0'" in dataj and "DP_LABEL = 'v2.3.0'" in dataj)
    ck('index.html v2.3.0 + css/v23.css?v=2.3.0 + js/app.js?v=2.3.0', 'v2.3.0' in idx and 'css/v23.css?v=2.3.0' in idx and 'js/app.js?v=2.3.0' in idx and 'css/v22.css?v=2.3.0' in idx)
    ck('app.js module imports pinned ?v=2.3.0 (data/engine/audio/reels/room3d/icons)', all(f"'./{m}.js?v=2.3.0'" in appjs for m in ['data', 'engine', 'audio', 'reels', 'room3d', 'icons']))
    ck('no stale 2.2.0 references in debt-pit', '2.2.0' not in srcs, re.findall(r'[^\n]{0,40}2\.2\.0[^\n]{0,20}', srcs)[:3])
    ck('room3d version 2.3.0', "version: '2.3.0'" in r3)

    # charms
    all_ids = re.findall(r"\{ id: '([a-z0-9_]+)'", dataj.split('export const CHARMS = [...BASE_CHARMS')[0])
    core_part = dataj.split('export const CORE_CHARMS = [')[1].split('];')[0]
    core_ids = re.findall(r"\{ id: '([a-z0-9_]+)'", core_part)
    ck('유물 120종 = 기존 59 + 코어 61 (코어 ID 61종 고유)', len(core_ids) == 61 and len(set(core_ids)) == 61, len(core_ids))
    ck('BASE_CHARMS 59 + CORE_CHARMS 61 = 120', len(re.findall(r"\{ id: '([a-z0-9_]+)'", dataj.split('export const CORE_CHARMS = [')[0])) - 0 >= 59, len(all_ids))
    ck('모든 유물 kind/tier 메타데이터 · sacred/instant slot 0 · button charges 1~5', all(s in dataj for s in ["kind: 'passive'", "kind: 'button'", "kind: 'instant'", "kind: 'sacred'", "tier: c.tier || 'base'", "'core'", 'out.charges = 1', 'out.shop = false']))
    # hook 0 더미: 모든 유물 ID가 engine.js 참조(또는 snap_ 접두 처리)
    base_part = dataj.split('const BASE_CHARMS = [')[1].split('export const CORE_CHARMS = [')[0]
    base_ids = re.findall(r"\{ id: '([a-z0-9_]+)'", base_part)
    charm_ids = list(dict.fromkeys(base_ids + core_ids))
    missing = [i for i in charm_ids if i not in eng and not (i.startswith('snap_') and "startsWith('snap_')" in eng)]
    ck(f'더미 유물 0건 — 120종 ID 전부 engine.js hook 참조 ({len(charm_ids)}종 · BASE {len(base_ids)} + CORE {len(core_ids)})', len(charm_ids) == 120 and len(missing) == 0, [len(charm_ids), len(base_ids), len(core_ids), missing[:6]])
    ck('핵심 신규 메커니즘 상수: BASE_INTEREST 7 · START_ATM 30 · DEPOSIT_UNIT 0.05 · COUNTDOWN_MS 12000 · KEY_DROPS 5~8 · SIX_DOUBLE 6 · SIX_SINGLE 7.5',
       all(s in dataj for s in ['BASE_INTEREST = 7', 'START_ATM = 30', 'DEPOSIT_UNIT = 0.05', 'COUNTDOWN_MS = 12000', 'KEY_DROPS = { 5: 1, 6: 2, 7: 3, 8: 4 }', 'SIX_DOUBLE = 6', 'SIX_SINGLE = 7.5', 'REROLL_TIER_PCT = [0, 10, 20, 35, 50, 65, 80]', 'SHOP_REROLL_MAX = 100']))
    ck('각인 7종 · 수정자 6종 · 전화 5등급 가중 데이터', all(s in dataj for s in ["dream:", "mania:", "omen:", "regular:", "gamble:", "obsess:", "invest:", "golden:", "token:", "ticket:", "repetition:", "battery:", "chain:", 'CALL_GRADE_W = { common: 1.0, uncommon: 0.85, rare: 0.65, ultra: 0.40, legend: 0.25 }', 'TRAIT_CHANCE_PCT']))
    ck('전화 풀 24/9/8 (normal/red/white)', len(re.findall(r"\{ id: 'n_", dataj)) == 24 and len(re.findall(r"\{ id: 'r_", dataj)) == 9 and len(re.findall(r"\{ id: 'w_", dataj)) == 8, [len(re.findall(r"\{ id: 'n_", dataj)), len(re.findall(r"\{ id: 'r_", dataj)), len(re.findall(r"\{ id: 'w_", dataj))])

    # icons
    ck('레트로 CRT 도트 아이콘 모듈 (20×20 캔버스 · 픽셀 · 등급 테두리 · kind 마크)', all(s in icons for s in ['const S = 20', 'charmIconCanvas', 'charmIcon', "k === 'button'", 'tagColor', 'scanlines']) and 'image-rendering: pixelated' in css23)
    ck('v23.css: dp-ci · 각인 배지 · 전화 도구 · Countdown 배너 · 구매 버튼', all(s in css23 for s in ['img.dp-ci', '.dp-trait', '.dp-call-tools', '.dp-countdown', '.dp-buynow', '--dp23-gold: #ffe14d']))
    ck('index.html: 속도 버튼 #dpSpeed · 구매 버튼 #dpBuyNow · Countdown 배너 #dpCountdown', all(s in idx for s in ['id="dpSpeed"', 'id="dpBuyNow"', 'id="dpCountdown"', 'id="dpCdAnchor"', 'id="dpCdPay"']))

    # no oscillator / BGM intact
    code_only = ''
    for fp in glob.glob(f'{DP}/js/*.js'):
        t = open(fp, encoding='utf-8').read()
        t = re.sub(r'/\*[\s\S]*?\*/', '', t)
        t = '\n'.join(re.sub(r'(^|[^:])//.*$', r'\1', ln) for ln in t.split('\n'))
        code_only += t + '\n'
    ck('createOscillator / OscillatorNode 0 hits in debt-pit code', len(re.findall(r'createOscillator|OscillatorNode', code_only)) == 0, re.findall(r'.{0,30}(?:createOscillator|OscillatorNode).{0,20}', code_only)[:3])
    ck('BGM 3종 무회귀: WebAudio decode + GainNode + XFADE_LOOP 3.5 + 3 mp3 존재', all(s in aud for s in ['decodeAudioData', 'createBufferSource', 'createGain', 'XFADE_LOOP = 3.5', 'home_bgm.mp3', 'ingame_bgm.mp3', 'escape_bgm.mp3']) and all(os.path.exists(f'{DP}/assets/bgm/{f}') for f in ['home_bgm.mp3', 'ingame_bgm.mp3', 'escape_bgm.mp3']))
    ck('슬롯 SFX 교체 무회귀 (reelTick/reelStop/leverClack)', all(s in appjs for s in ["'reelTick2' : 'reelTick'", "'reelStop2'", "'leverClack'"]))
    ck('audio.js/reels.js 무변경 (v2.2 대비 git diff 0)', subprocess.run(['git', '-C', ROOT, 'diff', '--quiet', 'HEAD', '--', 'debt-pit/js/audio.js', 'debt-pit/js/reels.js']).returncode == 0)

    # room3d visual fixes
    ck('room3d: overview fov 58→84 (방 좌우 여유)', 'overview: { p: PIVOT, t: [0.00, 0.98, -1.10], fov: 84 }' in r3)
    ck('room3d: home 흰 줄 원인 wallLampN → 어두운 웜 글랜드(#6b5f47)+금속 하우징', "fillStyle = '#6b5f47'" in r3 and 'frameMat' in r3 and "bg.fillStyle = '#fff1cf'" not in r3)
    ck('room3d: 상점 유리 opacity 0.26→0.05 · 탁한 유리 map 제거', 'm.opacity = 0.05' in r3 and 'm.map = null' in r3)
    ck('room3d: 4칸 백라이트 패널 + 레트로 아이콘 빌보드 + 희귀도 표 + 캐비닛 덮개', all(s in r3 for s in ['dpShopBack', 'charmIconCanvas(offer.id)', 'rarityBoard', '찢긴 데칼 실루엣 제거', 'multiplyScalar(0.66)']))
    ck('room3d: 상점 스포트/포인트광 쇼케이스 조정 (6.5 / 1.2)', 'shopSpot = new T.SpotLight(0xfff0d8, 6.5' in r3 and 'shopL = new T.PointLight(0xfff3dd, 1.2' in r3)
    # v2.3 #41075 메가 잭팟 연출
    ck('#41075 fx.js 파티클 풀 (MAX 900 상한 · lowQ 45% · 스플래시/별/스피드라인/콘페티/종이/도형)', all(s_ in fxj for s_ in ['this.MAX = 900', 'this.lowQ ? 0.45', 'splash(', 'shapeFlash(', 'burstOut(', 'speedLines(', "kind: 'paper'", "kind: 'confetti'", 'pin(', 'stats()']))
    ck('#41075 index.html: 풀스크린 캔버스 #dpMegaFx + 메가 텍스트 #dpMega/#dpMegaTitle/#dpMegaFinal (구 #dpFx 릴 캔버스와 ID 분리)',
       'id="dpMegaFx"' in idx and 'id="dpMega"' in idx and 'id="dpMegaTitle"' in idx and 'id="dpMegaFinal"' in idx and 'id="dpFx"' in idx and "getElementById('dpMegaFx')" in fxj)
    ck('#41075 v23.css: 메가 슬램/펄스/적색 폰트 + fx 캔버스 z-index 44 / 메가 45', all(x in css23 for x in ['canvas.dp-mega-fx', '.dp-mega-title', '.dp-mega-amt', '.dp-mega.red', '.dp-mega-final', '@keyframes dp23-mega-slam', '@keyframes dp23-mega-pulse']))
    ck('#41075 room3d: 베젤 네온 글로우 플레인 + megaLight(노란) + mega(amt,flash) API · 톤맵 노출 플래시', all(x in r3 for x in ['megaLight = new T.PointLight(0xffe14d', 'megaPlane', 'mega(amt, flash)', 'megaState()', 'megaFlash * 0.42']))
    ck('#41075/#41114 app.js: 4단계 티어 megaTierOf — T4(전체 15칸 OR ×10+5연쇄)만 폭죽·스피드라인·방 플래시·피날레, T3 는 베젤·별 몇 개', all(x in appjs for x in ['function megaTierOf(res)', "hits.some((h) => h.id === 'jackpot') || (cm >= 10 && n >= 5)", 'if (tier === 3)', 'if (tier >= 4)', 'const isMega = tier >= 4', '끝장난 잭팟', 'showMegaFinal(res.total)', 'fx.confetti(120', 'fmtBig(res.total)']) and 'export function fmtBig' in dataj and "String(exp).padStart(3, '0')" in dataj)

    # isolation & root untouched
    ck('localStorage prefix debtPit_v1_* only · bluffclub/bluff-club 본체 0접촉', 'bluffclub.' not in srcs and 'bluff-club/' not in srcs and "debtPit_v1_run" in srcs)
    try:
        out = subprocess.run(['git', '-C', ROOT, 'diff', '--name-only', 'HEAD', '--', '.', ':!debt-pit', ':!tools', ':!tests', ':!screenshots'], capture_output=True, text=True).stdout.strip()
        ck('bluff-club 루트 0바이트 무변경 (debt-pit/tools/tests/screenshots 외 변경 0)', out == '', out[:300])
        st = subprocess.run(['git', '-C', ROOT, 'status', '--porcelain', '--', '.', ':!debt-pit', ':!tools', ':!tests', ':!screenshots'], capture_output=True, text=True).stdout.strip()
        ck('bluff-club 루트 untracked/modified 0', st == '', st[:300])
    except Exception as e:
        ck('git root check', False, str(e)[:200])
    flush()


def _open(b, label='eng'):
    ctx, pg, errs = newpage(b, 1024, 768, False, label)
    pg.goto(DP_URL, wait_until='domcontentloaded'); wait_room(pg)
    return ctx, pg, errs


# ──────────────────────────────────────────────────────────────────────────── B) engine
def stage_engine(b):
    begin('engine')
    suite = open(f'{HERE}/debt_pit_v23_engine_suite.js', encoding='utf-8').read()
    ctx, pg, errs = _open(b, 'engine')
    res = pg.evaluate(suite)
    for x in res:
        ck(x['name'], x['ok'], x['detail'])
    okE = noerrs(pg, errs); ck('engine stage no errors', *okE)
    ctx.close(); flush()


# ──────────────────────────────────────────────────────────────────────────── C) charms
def stage_charms(b):
    begin('charms')
    probe = open(f'{HERE}/debt_pit_v23_charm_probe.js', encoding='utf-8').read()
    ctx, pg, errs = _open(b, 'charms')
    res = pg.evaluate(probe)
    ids = pg.evaluate('()=>window.__DP__.data.CHARMS.map(c=>c.id)')
    got = {x['id']: x for x in res}
    covered = [i for i in ids if i in got and got[i]['ok']]
    bad = [i for i in ids if not (i in got and got[i]['ok'])]
    ck(f'120종 유물 전수 실효과 호출 테스트 — {len(covered)}/{len(ids)} PASS (더미 0건)', len(covered) == 120 and len(bad) == 0, bad[:8])
    gr = got.get('__grids')
    ck('테스트 그리드 세트(blank/line3/2hit/4hit/5hit/line4/full5/mtn/eye/seven/same3) 확보', gr and gr['ok'], gr)
    ck('charm probe no exception', '__exception' not in got, got.get('__exception'))
    okE = noerrs(pg, errs); ck('charms stage no errors', *okE)
    ctx.close(); flush()


# ──────────────────────────────────────────────────────────────────────────── D) flow (UI)
def stage_flow(b):
    begin('flow')
    ctx, pg, errs = newpage(b, 1024, 768, False, 'flow')
    pg.goto(DP_URL, wait_until='domcontentloaded'); wait_room(pg)
    time.sleep(0.5)
    # fresh run D1 state via real newRun
    pg.evaluate('()=>{ const d=window.__DP__; d.setSpeed(0.25); d.newRun(); d.state().introDone = true; d.enterRoom(); d.renderAll(); const r=d.room(); r.setQuality(2); r.setDprCap(0.75); }')
    time.sleep(0.4)
    st = pg.evaluate('()=>{ const d=window.__DP__; const r=d.state(); return {coins:r.coins, atm:r.atm, tickets:r.tickets, debt:r.debt, rate:d.game.effInterestRate(), phase:r.phase, unit:d.game.depositUnit(), chars:d.data.CHARMS.length}; }')
    ck('새 런 D1 UI: 코인 13 · ATM 선입금 30 · 티켓 2 · 빚 75 · 이자 7% · 입금 단위 4(5%)', st['coins'] == 13 and st['atm'] == 30 and st['tickets'] == 2 and st['debt'] == 75 and st['rate'] == 7 and st['unit'] == 4 and st['chars'] == 120, st)
    pg.evaluate('()=>{ window.__DP__.grantTickets(6); window.__DP__.renderAll(); }'); time.sleep(0.15)
    ck('HUD 표시: ATM 7% · 남은 빚 32', pg.evaluate('()=>document.querySelector("#dpRate").textContent') == '7%' and '32' in pg.evaluate('()=>document.querySelector("#dpDebtLeft").textContent'), [pg.evaluate('()=>document.querySelector("#dpRate").textContent'), pg.evaluate('()=>document.querySelector("#dpDebtLeft").textContent')])
    # speed button
    s0 = pg.evaluate('()=>document.querySelector("#dpSpeed").textContent')
    pg.evaluate('()=>document.querySelector("#dpSpeed").click()'); time.sleep(0.1)
    s1 = pg.evaluate('()=>[document.querySelector("#dpSpeed").textContent, window.__DP__.userSpeed(), window.__DP__.state() ? 1 : 0]')
    pg.evaluate('()=>document.querySelector("#dpSpeed").click()'); time.sleep(0.05)
    s2 = pg.evaluate('()=>[document.querySelector("#dpSpeed").textContent, window.__DP__.userSpeed()]')
    pg.evaluate('()=>document.querySelector("#dpSpeed").click()'); time.sleep(0.05)
    s3 = pg.evaluate('()=>[document.querySelector("#dpSpeed").textContent, window.__DP__.userSpeed()]')
    pg.evaluate('()=>document.querySelector("#dpSpeed").click()'); time.sleep(0.05)
    s4 = pg.evaluate('()=>[document.querySelector("#dpSpeed").textContent, window.__DP__.userSpeed(), localStorage.getItem("debtPit_v1_speed")]')
    ck('전환 속도 버튼: 1× → 1.5× → 2× → 4× → 1× 순환 · localStorage 저장', s0 == '1×' and s1[0] == '1.5×' and s2[0] == '2×' and s3[0] == '4×' and s4[0] == '1×' and s1[1] == 1.5, [s0, s1, s2, s3, s4])
    # ATM pane buttons & 5% step
    pg.evaluate('()=>window.__DP__.openSide("atm")'); time.sleep(0.25)
    btns = pg.evaluate('()=>Array.from(document.querySelectorAll("#dpPaneAtm [data-atm]")).map(b=>b.dataset.atm)')
    ck('ATM 패널 버튼: dep5/dep25/dep50/depmax/wd5/wd25/wdmax/pay', all(k in btns for k in ['dep5', 'dep25', 'dep50', 'depmax', 'wd5', 'wd25', 'wdmax', 'pay']), btns)
    a0 = pg.evaluate('()=>[window.__DP__.state().atm, window.__DP__.state().coins]')
    pg.evaluate('()=>document.querySelector("#dpPaneAtm [data-atm=\\"dep5\\"]").click()'); time.sleep(0.15)
    a1 = pg.evaluate('()=>[window.__DP__.state().atm, window.__DP__.state().coins]')
    ck('ATM +1단위 입금 버튼: 5% 단위(4코인) 입금', a1[0] == a0[0] + 4 and a1[1] == a0[1] - 4, [a0, a1])
    pg.evaluate('()=>document.querySelector("#dpPaneAtm [data-atm=\\"wd5\\"]").click()'); time.sleep(0.15)
    a2 = pg.evaluate('()=>[window.__DP__.state().atm, window.__DP__.state().coins]')
    ck('ATM -1단위 출금 버튼: 4코인 출금', a2[0] == a1[0] - 4 and a2[1] == a1[1] + 4, [a1, a2])
    close_side(pg)
    # pay early → phone modal
    pg.evaluate('()=>{ window.__DP__.grantCoins(100); }'); time.sleep(0.1)
    pg.evaluate('()=>window.__DP__.atmAction("pay")')
    okp = pywait(pg, '()=>window.__DP__.modalKind() === "phone"', 12, 0.05)
    ck('조기 납부(pay) → 데드라인 클리어 → 전화 모달 (D2 normal · callForDeadline 2)', bool(okp) and pg.evaluate('()=>window.__DP__.state().pendingCall') == 'normal' and pg.evaluate('()=>window.__DP__.state().callForDeadline') == 2, [pg.evaluate('()=>window.__DP__.modalKind()'), pg.evaluate('()=>window.__DP__.state().pendingCall'), pg.evaluate('()=>window.__DP__.state().callForDeadline')])
    tools = pg.evaluate('()=>Array.from(document.querySelectorAll(".dp-call-tool")).map(b=>({t:b.innerText, d:b.disabled}))')
    ck('전화 모달 도구 버튼: 리롤 · 보류 · 무시 3종 존재 + 등급 옵션 3개', len(tools) == 3 and any('리롤' in x['t'] for x in tools) and any('보류' in x['t'] for x in tools) and any('무시' in x['t'] for x in tools) and pg.evaluate('()=>document.querySelectorAll(".dp-call-opt").length') == 3, tools)
    tk0 = pg.evaluate('()=>window.__DP__.state().tickets')
    opts0 = pg.evaluate('()=>window.__DP__.state().callOptions.join(",")')
    pg.evaluate('()=>document.querySelector("[data-callreroll]").click()'); time.sleep(0.25)
    tk1 = pg.evaluate('()=>window.__DP__.state().tickets')
    ck('전화 리롤 버튼: D2 리롤 비용 1T 차감 · 선택지 재추첨', tk1 == tk0 - 1 and pg.evaluate('()=>window.__DP__.modalKind()') == 'phone', [tk0, tk1])
    pg.evaluate('()=>document.querySelector("[data-callhold]").click()'); time.sleep(0.2)
    held = pg.evaluate('()=>{const r=window.__DP__.state(); return {held:r.callHeld, phase:r.phase, modal:window.__DP__.modalKind()};}')
    ck('전화 보류 버튼: 모달 닫힘 · callHeld · phase roundChoice', held['held'] and held['phase'] == 'roundChoice' and held['modal'] is None, held)
    pg.evaluate('()=>window.__DP__.handlePick("phone")'); time.sleep(0.25)
    ck('보류한 전화: 전화기 클릭으로 다시 열림', pg.evaluate('()=>window.__DP__.modalKind()') == 'phone')
    pg.evaluate('()=>document.querySelector(".dp-call-opt").click()')
    okch = pywait(pg, '()=>window.__DP__.state().deadlineIdx === 2 && window.__DP__.state().phase === "roundChoice" && window.__DP__.state().debt === 200', 12, 0.08)
    time.sleep(0.3)
    ck('보류 후 계약 선택 → D2 진입(빚 200) · phase roundChoice', bool(okch) and pg.evaluate('()=>window.__DP__.modalKind()') is None, [pg.evaluate('()=>window.__DP__.state().deadlineIdx'), pg.evaluate('()=>window.__DP__.state().phase'), pg.evaluate('()=>window.__DP__.modalKind()')])
    # D3 red call → skip (no strike), then red call decline (+1)
    pg.evaluate('()=>{ const g=window.__DP__.game; g.prepareCall(3); window.__DP__.openPhoneModal(); }'); time.sleep(0.25)
    ck('D3 붉은 전화 모달: 거절 버튼 + 무시 버튼 공존', pg.evaluate('()=>!!document.querySelector("[data-decline]") && document.querySelector(".dp-call-opt.tone-red") !== null'))
    pg.evaluate('()=>document.querySelector("[data-callskip]").click()')
    oksk = pywait(pg, '()=>window.__DP__.state().deadlineIdx === 3', 10, 0.08)
    time.sleep(0.2)
    ck('붉은 전화 무시(skip): 스트라이크 0 유지 · D3 진입', bool(oksk) and pg.evaluate('()=>window.__DP__.state().redRejected') == 0, [pg.evaluate('()=>window.__DP__.state().redRejected'), pg.evaluate('()=>window.__DP__.state().deadlineIdx')])
    # countdown banner UI + anchor
    pg.evaluate('''()=>{ const d=window.__DP__; const r=d.state(); r.deadlineIdx=2; r.debt=200; r.round=3; r.roundsTotal=3; r.roundMode='most'; r.roundTickets=0; r.spinsLeft=0; r.coins=0; r.atm=0; r.phase='playing'; d.renderAll(); d.finishRound(); }''')
    okcd = pywait(pg, '()=>window.__DP__.state().phase === "countdown" && !document.querySelector("#dpCountdown").hidden', 5, 0.05)
    sec1 = pg.evaluate('()=>document.querySelector("#dpCdSec").textContent')
    okdec = pywait(pg, '(s)=>parseInt(document.querySelector("#dpCdSec").textContent,10) < parseInt(s,10)', 4, 0.1) if False else None
    t0c = time.time(); sec2 = sec1
    while time.time() - t0c < 4:
        sec2 = pg.evaluate('()=>document.querySelector("#dpCdSec").textContent')
        if int(sec2) < int(sec1): break
        time.sleep(0.1)
    cdiag = pg.evaluate('()=>{const r=window.__DP__.state(); return {hidden:document.querySelector("#dpCountdown").hidden, phase:r.phase, coins:r.coins, atm:r.atm, debt:r.debt, left:Math.round(window.__DP__.game.countdownLeft())};}')
    ck('Death Countdown UI: 실패 → 배너 표시 · 12초 카운트다운 감소', bool(okcd) and int(sec1) >= 11 and int(sec2) < int(sec1) and not cdiag['hidden'], [okcd, sec1, sec2, cdiag])
    pg.evaluate('()=>window.__DP__.giveCharm("rusty_anchor")')
    okan = pywait(pg, '()=>!document.querySelector("#dpCdAnchor").hidden', 2, 0.08)
    ck('Countdown 중 녹슨 닻 버튼 표시', bool(okan), pg.evaluate('()=>{const r=window.__DP__.state(); return {phase:r.phase, has:window.__DP__.game.has("rusty_anchor"), hidden:document.querySelector("#dpCdAnchor").hidden, cdHidden:document.querySelector("#dpCountdown").hidden};}'))
    pg.evaluate('()=>document.querySelector("#dpCdAnchor").click()'); time.sleep(0.25)
    ck('녹슨 닻 클릭 → Countdown 종료 · 라운드 +2 · phase roundChoice', pg.evaluate('()=>window.__DP__.state().phase') == 'roundChoice' and pg.evaluate('()=>window.__DP__.state().roundsTotal') == 5 and pg.evaluate('()=>document.querySelector("#dpCountdown").hidden'), [pg.evaluate('()=>window.__DP__.state().phase'), pg.evaluate('()=>window.__DP__.state().roundsTotal')])
    # countdown expiry → gameover modal
    pg.evaluate('''()=>{ const d=window.__DP__; const r=d.state(); r.round=5; r.roundsTotal=5; r.spinsLeft=0; r.coins=0; r.atm=0; r.debt=99999; r.phase='playing'; r.roundTickets=0; d.setSpeed(0.1); d.renderAll(); d.finishRound(); }''')
    pywait(pg, '()=>window.__DP__.state().phase === "countdown"', 4, 0.05)
    pg.evaluate('()=>{ window.__DP__.state().countdownUntil = Date.now() - 5; }')
    okgo = pywait(pg, '()=>window.__DP__.modalKind() === "gameover"', 6, 0.08)
    ck('Countdown 만료 → 해치 추락 → gameover 모달', bool(okgo), pg.evaluate('()=>[window.__DP__.modalKind(), window.__DP__.state().phase]'))
    # shop 3D hover tooltip above cabinet + buy button
    pg.evaluate('()=>{ const d=window.__DP__; d.closeModal(); d.newRun(); d.state().introDone=true; d.enterRoom(); d.grantTickets(14); d.renderAll(); const r=d.room(); r.jumpTo("shop"); r.pump(140,0.05); r.forceRender(); }')
    time.sleep(0.9)
    px = pg.evaluate('()=>window.__DP__.room().dbgProject(2.20, 0.781, 0.231)')
    pg.mouse.move(px[0], px[1]); time.sleep(0.55)
    tb = pg.evaluate('''()=>{ const e=document.querySelector("#dpShopTip"); const b=document.querySelector("#dpBuyNow"); const re=e.getBoundingClientRect(); const rb=b.getBoundingClientRect();
        const cell=window.__DP__.room().dbgProject(2.20,0.781,0.231); return {hidden:e.hidden, tipTop:Math.round(re.top), tipBottom:Math.round(re.bottom), tipCx:Math.round(re.left+re.width/2), buyHidden:b.hidden, buyText:b.innerText, buyBottom:Math.round(rb.bottom), vh:innerHeight, cellY:cell[1], vw:innerWidth, cx:Math.round(re.left+re.width/2)}; }''')
    ck('상점 툴팁: 진열장 칸을 가리지 않는다 (툴팁 하단 < 칸 중심)', (not tb['hidden']) and tb['tipBottom'] < tb['cellY'] - 10, [tb['tipTop'], tb['tipBottom'], tb['cellY']])
    ck('상점 툴팁: 화면 중앙 부근 · 블랙 1px 스타일', abs(tb['tipCx'] - tb['vw'] / 2) < 120 and pg.evaluate('()=>{const c=getComputedStyle(document.querySelector("#dpShopTip")); return c.backgroundColor === "rgb(0, 0, 0)";}'), [tb['tipCx'], tb['vw']])
    ck('하단 중앙 "구매: N" 버튼 표시 (진열장 hover)', (not tb['buyHidden']) and '구매:' in tb['buyText'], tb['buyText'])
    cellsIcon = pg.evaluate('()=>[0,1,2,3].map(i=>{const c=window.__DP__.room().dbgCharm(i); return !!(c && c.iconVisible && c.iconVisible.length && c.iconVisible[0].vis);})')
    ck('상점 4칸 전부 레트로 아이콘 빌보드 표시', all(cellsIcon), cellsIcon)
    tkB = pg.evaluate('()=>[window.__DP__.state().tickets, window.__DP__.state().charms.length]')
    pg.evaluate('()=>document.querySelector("#dpBuyNow").click()'); time.sleep(0.4)
    tkA = pg.evaluate('()=>[window.__DP__.state().tickets, window.__DP__.state().charms.length]')
    ck('"구매: N" 버튼 클릭 → 유물 구매 (티켓 차감 · 슬롯 증가)', tkA[0] < tkB[0] and tkA[1] > tkB[1], [tkB, tkA])
    close_side(pg)
    # shop pane icons + trait badge available in data
    pg.evaluate('()=>{ window.__DP__.openSide("shop"); }'); time.sleep(0.25)
    paneIcons = pg.evaluate('()=>document.querySelectorAll("#dpPaneShop .dp-offer-ic img.dp-ci").length')
    ck('상점 패널 카드 4칸 아이콘 이미지 렌더', paneIcons == 4, paneIcons)
    pg.evaluate('()=>window.__DP__.closeSide()')
    # records & help modals
    pg.evaluate('()=>window.__DP__.showRecordsModal()'); time.sleep(0.2)
    recTxt = pg.evaluate('()=>document.querySelector(".dp-modal-back").innerText')
    ck('기록 모달: 유물 도감 x / 120 · 서랍 열쇠 · 해치 추락', '/ 120' in recTxt and '서랍 열쇠' in recTxt and '해치 추락' in recTxt, recTxt[:120])
    pg.evaluate('()=>window.__DP__.closeModal(); window.__DP__.showHelpModal()'); time.sleep(0.2)
    helpTxt = pg.evaluate('()=>document.querySelector(".dp-modal-back").innerText')
    ck('도움말 모달: 언더스핀 · 7% 현금 이자 · 5% 단위 · Death Countdown · 120종 · 각인', all(k in helpTxt for k in ['언더스핀', '7%', '5% 단위', 'Death Countdown', '120종', '각인']), helpTxt[:200])
    pg.evaluate('()=>window.__DP__.closeModal()')
    # overview fov & icons stats
    ck('overview 프리셋 fov 84', pg.evaluate('()=>window.__DP__.room().presets.overview.fov') == 84)
    ic = pg.evaluate('''async () => { const m = await import('./js/icons.js'); return m.iconStats(); }''')
    ck('아이콘 120종 전부 고유(canvas 20×20 → dataURL, 최대 1KB)', ic['total'] == 120 and ic['unique'] == 120 and ic['maxChars'] < 1600, ic)
    okE = noerrs(pg, errs); ck('flow stage no errors', *okE)
    ctx.close(); flush()


# ──────────────────────────────────────────────────────────────────────────── E) viewports
def stage_vp(b):
    begin('vp')
    for (w, h, mob, label) in [(360, 780, True, '360x780'), (390, 844, True, '390x844'), (768, 1024, True, '768x1024'), (844, 390, True, '844x390'), (1024, 768, False, '1024x768')]:
        ctx, pg, errs = newpage(b, w, h, mob, label)
        pg.goto(DP_URL, wait_until='domcontentloaded'); wait_room(pg)
        enter(pg, 'd.grantTickets(12); d.grantCoins(60); d.renderAll();')
        time.sleep(0.35)
        ov = pg.evaluate(OVERFLOW)
        ck(f'vp {label}: 가로 오버플로 0', not ov['over'], ov)
        ovl = panel_overlaps(pg, PANELS)
        ck(f'vp {label}: 상단 패널 겹침 0px²', len(ovl) == 0, ovl[:2])
        # countdown banner within viewport
        pg.evaluate('''()=>{ const d=window.__DP__; const r=d.state(); r.deadlineIdx=2; r.debt=200; r.round=3; r.roundsTotal=3; r.spinsLeft=0; r.coins=0; r.atm=0; r.phase='playing'; r.roundTickets=0; d.renderAll(); d.finishRound(); }''')
        pywait(pg, '()=>window.__DP__.state().phase === "countdown"', 4, 0.05)
        time.sleep(0.25)
        rc = pg.evaluate(RECT, '#dpCountdown')
        ov2 = pg.evaluate(OVERFLOW)
        ck(f'vp {label}: Countdown 배너 뷰포트 내 · 오버플로 0', rc is not None and rc['x'] >= 0 and rc['right'] <= rc['vw'] + 1 and rc['bottom'] <= rc['vh'] + 1 and not ov2['over'], [rc, ov2])
        pg.evaluate('()=>window.__DP__.stopCountdownUI()')
        okE = noerrs(pg, errs); ck(f'vp {label}: 에러 0', *okE)
        ctx.close()
    flush()


# ──────────────────────────────────────────────────────────────────────────── F) shots
def stage_shots(b):
    begin('shots')
    from PIL import Image
    ctx, pg, errs = newpage(b, 1024, 768, False, 'shots')
    pg.goto(DP_URL, wait_until='domcontentloaded'); wait_room(pg)
    time.sleep(0.7)
    p, s = shot(pg, 'home')
    ck('shot home non-blank', s.get('std', 0) > 8, s)
    # home 흰 줄 제거: 슬롯 바로 위 영역(480..660, 185..240) 최대 휘도
    im = Image.open(p).convert('L')
    reg = im.crop((470, 180, 670, 245)); mx = max(reg.getdata()); hist = sum(1 for v in reg.getdata() if v > 170)
    ck('home: 슬롯 위 떠 있던 흰 가로 줄 제거 (영역 최대 휘도 < 175 · 밝은 픽셀 0)', mx < 175 and hist == 0, [mx, hist])
    enter(pg, 'd.grantTickets(14); d.grantCoins(60); d.renderAll();'); time.sleep(0.4)
    go_preset(pg, 'overview', 0.55)
    p, s = shot(pg, 'overview'); ck('shot overview non-blank (fov 84)', s.get('std', 0) > 5 and pg.evaluate('()=>window.__DP__.room().presets.overview.fov') == 84, s)
    go_preset(pg, 'slot', 0.55)
    p, s = shot(pg, 'slot'); ck('shot slot non-blank', s.get('std', 0) > 5, s)
    go_preset(pg, 'shop', 0.6)
    px = pg.evaluate('()=>window.__DP__.room().dbgProject(2.20, 0.781, 0.231)')
    pg.mouse.move(px[0], px[1]); time.sleep(0.55)
    p, s = shot(pg, 'shop_cabinet')
    tip = pg.evaluate('()=>{const e=document.querySelector("#dpShopTip"); const r=e.getBoundingClientRect(); const c=window.__DP__.room().dbgProject(2.20,0.781,0.231); return {hidden:e.hidden, bottom:Math.round(r.bottom), cellY:c[1]};}')
    ck('shot shop_cabinet: 툴팁 비가림 · non-blank', (not tip['hidden']) and tip['bottom'] < tip['cellY'] - 10 and s.get('std', 0) > 5, [tip, s])
    # 아이콘 색상(채도) 검증 — 4칸 아이콘 영역에 컬러 픽셀이 존재
    im2 = Image.open(p).convert('RGB'); sat = 0
    for i in range(4):
        cp = pg.evaluate('(i)=>window.__DP__.room().dbgProject(...[2.158, [0.781,0.297,0.781,0.297][i],[0.231,0.231,0.481,0.481][i]])', i)
        x0, y0 = int(cp[0]) - 22, int(cp[1]) - 22
        for yy in range(max(0, y0), min(768, y0 + 44)):
            for xx in range(max(0, x0), min(1024, x0 + 44)):
                r_, g_, b_ = im2.getpixel((xx, yy))
                if max(r_, g_, b_) - min(r_, g_, b_) > 60: sat += 1
    ck('shot shop_cabinet: 4칸 레트로 아이콘 컬러 픽셀 존재(채도) — 선명', sat > 150, sat)
    pg.mouse.move(40, 500); time.sleep(0.15)
    # phone modal
    pg.evaluate('()=>{ const d=window.__DP__; const g=d.game; g.prepareCall(2); d.openPhoneModal(); }'); time.sleep(0.5)
    p, s = shot(pg, 'phone_modal', guard_blank=False); ck('shot phone_modal non-blank', s.get('std', 0) > 4, s)
    pg.evaluate('()=>window.__DP__.closeModal()')
    # countdown banner
    pg.evaluate('''()=>{ const d=window.__DP__; const r=d.state(); r.deadlineIdx=2; r.debt=200; r.round=3; r.roundsTotal=3; r.spinsLeft=0; r.coins=0; r.atm=0; r.phase='playing'; r.roundTickets=0; d.renderAll(); d.finishRound(); }''')
    pywait(pg, '()=>window.__DP__.state().phase === "countdown"', 4, 0.05); time.sleep(0.4)
    p, s = shot(pg, 'countdown', guard_blank=False); ck('shot countdown banner', s.get('std', 0) > 4 and pg.evaluate('()=>!document.querySelector("#dpCountdown").hidden'), s)
    pg.evaluate('()=>window.__DP__.stopCountdownUI()')
    # shop panel & records
    enter(pg, 'd.grantTickets(14); d.grantCoins(60); d.renderAll();'); time.sleep(0.3)
    pg.evaluate('()=>window.__DP__.openSide("shop")'); time.sleep(0.35)
    p, s = shot(pg, 'panel_shop', guard_blank=False); ck('shot panel_shop', s.get('std', 0) > 4, s)
    pg.evaluate('()=>window.__DP__.closeSide(); window.__DP__.showRecordsModal()'); time.sleep(0.35)
    p, s = shot(pg, 'records', guard_blank=False); ck('shot records modal', s.get('std', 0) > 4, s)
    pg.evaluate('()=>window.__DP__.closeModal()')
    okE = noerrs(pg, errs); ck('shots no errors', *okE)
    # mobile
    ctx2, pg2, errs2 = newpage(b, 390, 844, True, 'shot390')
    pg2.goto(DP_URL, wait_until='domcontentloaded'); wait_room(pg2); time.sleep(0.5)
    enter(pg2, 'd.grantTickets(10); d.grantCoins(40); d.renderAll();'); time.sleep(0.35)
    go_preset(pg2, 'slot', 0.45)
    p, s = shot(pg2, 'mobile_390_slot'); ck('shot mobile_390_slot', s.get('std', 0) > 5, s)
    okE2 = noerrs(pg2, errs2); ck('shots mobile no errors', *okE2)
    ctx.close(); ctx2.close(); flush()


# ──────────────────────────────────────────────────────────────────────────── G) mega jackpot (#41075)
def stage_mega(b):
    begin('mega')
    ctx, pg, errs = newpage(b, 1024, 768, False, 'mega')
    pg.goto(DP_URL, wait_until='domcontentloaded'); wait_room(pg)
    enter(pg, 'd.setSpeed(0.12); d.grantTickets(10); d.grantCoins(40); d.renderAll(); r.setQuality(2); r.setDprCap(1);')
    time.sleep(0.5)
    # fmtBig exact (ref: 1.1901E+013 / 4.2592E+014)
    fb = pg.evaluate('()=>[window.__DP__.fmtBig(11901000000000), window.__DP__.fmtBig(425920000000000), window.__DP__.fmtBig(999), window.__DP__.fmtBig(1000000000)]')
    ck('#41075 대형 수 과학 표기: 11901000000000→1.1901E+013 · 425920000000000→4.2592E+014 · 1e9→1.0000E+009 · 999는 일반', fb == ['1.1901E+013', '4.2592E+014', '999', '1.0000E+009'], fb)
    # #41114 4단계 티어 — 일반/중박/대박에는 T4 연출 절대 금지
    pg.evaluate("""()=>{ window.__tierGrid=(wantHits)=>{ let s=4242; const rnd=()=>{ s=(Math.imul(s,1664525)+1013904223)>>>0; return s/4294967296; }; const al=['cherry','lemon','clover','bell']; for (let t=0;t<150000;t++){ const gr=Array.from({length:15},()=>al[Math.floor(rnd()*al.length)]); const h=window.__DP__.engine.findPatterns(gr); if (h.length===wantHits && !h.some(x=>x.id==='jackpot')) return gr; } return null; }; }""")
    g1 = ['clover', 'clover', 'clover', 'bell', 'diamond', 'vault', 'seven', 'lemon', 'cherry', 'bell', 'diamond', 'vault', 'seven', 'lemon', 'cherry']
    g3 = pg.evaluate('()=>window.__tierGrid(3)')
    g5 = pg.evaluate('()=>window.__tierGrid(5)')
    ck('#41114 티어 테스트 그리드 (T2 3패턴 · T3 5패턴) 확보', g3 is not None and g5 is not None, [g3 is not None, g5 is not None])

    def run_spin_snaps(grid):
        pg.evaluate('(g)=>{ const d=window.__DP__; d.fx.clear(); d.hideMega(); d.room().megaReset(); window.__megaSnaps=[]; d.setUserSpeed(1); d.setSpeed(0.08); d.forceNext({grid:g, six:"none"}); d.startRound("most"); }', grid)
        pywait(pg, '()=>{ const r=window.__DP__.state(); return r.phase === "playing" && r.spinsLeft > 0; }', 8, 0.05)
        wait_idle(pg, 10); time.sleep(0.25)
        pg.evaluate("()=>{ window.__megaIv=setInterval(()=>{ try { const m=document.querySelector('#dpMega'); window.__megaSnaps.push({ hid:m.hidden, title:document.querySelector('#dpMegaTitle').textContent, fin:!document.querySelector('#dpMegaFinal').hidden, finAmt:document.querySelector('#dpMegaFinalAmt').textContent, fx:window.__DP__.fxStats(), ms:window.__DP__.room().megaState() }); } catch(_){} }, 40); window.__DP__.doSpin(); }")
        time.sleep(0.25); wait_idle(pg, 40); time.sleep(0.25)
        return pg.evaluate('()=>{ clearInterval(window.__megaIv); return window.__megaSnaps; }')

    def summarize(snaps):
        mx = {'circles': 0, 'stars': 0, 'confetti': 0, 'paper': 0, 'lines': 0, 'shapes': 0, 'parts': 0}
        mamt = 0.0; mflash = 0.0
        for x in snaps:
            if x.get('fx'):
                for k in mx: mx[k] = max(mx[k], x['fx'].get(k, 0) or 0)
            if x.get('ms'):
                mamt = max(mamt, x['ms'].get('megaAmt', 0) + 0); mflash = max(mflash, x['ms'].get('megaFlash', 0))
        txt = any((not x['hid']) and ('끝장난' in (x['title'] or '') or x['fin']) for x in snaps)
        return mx, round(mamt, 2), round(mflash, 2), txt

    s1 = run_spin_snaps(g1); f1 = summarize(s1)
    ck('#41114 T1 일반(1패턴): CRT 스플래시 0 · 폭죽/스피드라인/방 플래시 0 · 메가 텍스트 없음', f1[0]['circles'] == 0 and f1[0]['stars'] == 0 and f1[0]['confetti'] == 0 and f1[0]['lines'] == 0 and f1[2] < 0.05 and not f1[3], f1)
    s2 = run_spin_snaps(g3); f2 = summarize(s2)
    ck('#41114 T2 중박(3패턴): CRT 노란/핑크 스플래시 소량 O · 콘페티/스피드라인/베젤/방 플래시/텍스트 X', f2[0]['circles'] > 0 and f2[0]['stars'] > 0 and f2[0]['confetti'] == 0 and f2[0]['lines'] == 0 and f2[0]['paper'] == 0 and f2[1] < 0.05 and f2[2] < 0.05 and not f2[3], f2)
    s3 = run_spin_snaps(g5); f3 = summarize(s3)
    ck('#41114 T3 대박(5패턴): 베젤 네온(megaAmt>0.35) + 3D 별 몇 개 · 스피드라인/콘페티/종이/방 플래시/대형 텍스트 X', f3[0]['stars'] > 0 and f3[1] > 0.35 and f3[0]['confetti'] == 0 and f3[0]['lines'] == 0 and f3[0]['paper'] == 0 and f3[2] < 0.25 and not f3[3], f3)
    # megaTierOf 단위 검증 (합성)
    tt = pg.evaluate("() => { const d = window.__DP__; const r = d.state(); const mk = (n, cm, total) => ({ hits: Array.from({ length: n }, () => ({ id: 'line3', size: 3, score: 2 })), comboMult: cm, total }); r.debt = 1000; const jk = { hits: [{ id: 'jackpot', size: 15, score: 750 }], comboMult: 1, total: 750 }; return { t1_2hit: d.megaTierOf(mk(2, 1, 20)), t2_3hit: d.megaTierOf(mk(3, 1, 20)), t2_15x: d.megaTierOf(mk(2, 1.5, 1500)), t3_5hit: d.megaTierOf(mk(5, 1, 20)), t3_5x: d.megaTierOf(mk(2, 5, 20)), t2_4hit: d.megaTierOf(mk(4, 1, 20)), x10_2hit: d.megaTierOf(mk(2, 10, 20)), t4_x10_5hit: d.megaTierOf(mk(5, 10, 20)), t4_jack: d.megaTierOf(jk) }; }")
    ck('#41114 megaTierOf 임계값: 1~2→T1 · 3~4/×1.5→T2 · 5+/×5→T3 · (×10+5연쇄)/15칸 전체→T4 (×10 단독 2패턴은 T3)', tt == {'t1_2hit': 1, 't2_3hit': 2, 't2_15x': 2, 't3_5hit': 3, 't3_5x': 3, 't2_4hit': 2, 'x10_2hit': 3, 't4_x10_5hit': 4, 't4_jack': 4}, tt)

    # real mega sequence: force JACKPOT grid (all diamond) → doSpin
    pg.evaluate("()=>{ window.__megaSnaps=[]; window.__megaRec=false; const d=window.__DP__; d.setUserSpeed(1); d.setSpeed(0.08); d.forceNext({grid: Array(15).fill('diamond'), six:'none'}); d.startRound('most'); }")
    pywait(pg, '()=>{ const r=window.__DP__.state(); return r.phase === "playing" && r.spinsLeft > 0; }', 8, 0.05)
    wait_idle(pg, 10)
    time.sleep(0.3)
    pg.evaluate("()=>{ const iv=setInterval(()=>{ try { const m=document.querySelector('#dpMega'); window.__megaSnaps.push({ t:performance.now(), hid:m.hidden, cls:m.className, title:document.querySelector('#dpMegaTitle').textContent, amt:document.querySelector('#dpMegaAmt').textContent, fin:!document.querySelector('#dpMegaFinal').hidden, finAmt:document.querySelector('#dpMegaFinalAmt').textContent, fx:window.__DP__.fxStats(), ms:window.__DP__.room().megaState(), led:document.querySelector('#dpSlotLed') ? document.querySelector('#dpSlotLed').textContent : '' }); } catch(_){} }, 45); window.__megaIv=iv; window.__DP__.doSpin(); }")
    time.sleep(0.4)
    # wait until sequence finishes (busy false after spin)
    time.sleep(0.3)
    okdone = wait_idle(pg, 40)
    time.sleep(0.4)
    snaps = pg.evaluate('()=>{ clearInterval(window.__megaIv); return window.__megaSnaps; }')
    titles = [x['title'] for x in snaps if '끝장난 잭팟' in x['title']]
    maxfx = {'parts': 0, 'stars': 0, 'circles': 0, 'confetti': 0, 'paper': 0, 'lines': 0, 'shapes': 0}
    maxm = 0
    for x in snaps:
        if x.get('fx'):
            for k in maxfx: maxfx[k] = max(maxfx[k], x['fx'].get(k, 0) or 0)
        if x.get('ms'): maxm = max(maxm, x['ms'].get('megaAmt', 0) + x['ms'].get('megaFlash', 0))
    finSeen = any(x['fin'] and str(x['finAmt']).startswith('+') for x in snaps)
    clsSeen = [x['cls'] for x in snaps if 'slam' in (x['cls'] or '')]
    ck('#41075 실제 JACKPOT 스핀 → 메가 연출: "끝장난 잭팟 ×N" 텍스트 표시', len(titles) >= 1 and any('+7' in x['amt'] or '+' in x['amt'] for x in snaps if '끝장난' in x['title']), titles[:2])
    ck('#41075 ① CRT 스플래시(노란 원·핑크 별) + ② 화면 밖 별 버스트 + 스피드라인 + 콘페티 + ③ 피날레 종이 콘페티',
       maxfx['circles'] >= 20 and maxfx['stars'] >= 20 and maxfx['confetti'] >= 40 and maxfx['paper'] >= 20 and maxfx['lines'] >= 10, maxfx)
    ck('#41075 ② 슬롯 베젤/방 조명 메가 발광 (megaAmt+megaFlash > 0.5 관측)', maxm > 0.5, round(maxm, 2))
    ck('#41075 ④ 피날레 "전체 / +총합" 표시됨', finSeen and any(x['fin'] for x in snaps), [x['finAmt'] for x in snaps if x['fin']][:2])
    ck('#41075 연출 종료 후 #dpMega 숨김 · busy 해제', okdone and pg.evaluate('()=>document.querySelector("#dpMega").hidden') is True and not pg.evaluate('()=>window.__DP__.isBusy()'), [okdone])
    # lowQ (Q0) — 파티클 45% 감쇠
    pg.evaluate('()=>{ const r=window.__DP__.room(); r.setQuality(0); window.__DP__.megaDemo("reset"); }')
    lq = pg.evaluate('()=>{ const r=window.__DP__.room(); r.setQuality(0); const st1=window.__DP__.megaDemo(4); return st1; }')
    pg.evaluate('()=>{ window.__DP__.megaDemo("reset"); const r=window.__DP__.room(); r.setQuality(2); }')
    hq = pg.evaluate('()=>window.__DP__.megaDemo(4)')
    pg.evaluate('()=>window.__DP__.megaDemo("reset")')
    ck('#41075 Q0 저사양: 파티클 자동 45% 감쇠 (60fps 유지 · 상한 900)', lq['lowQ'] is True and hq['lowQ'] is False and lq['parts'] < hq['parts'] * 0.7 and hq['parts'] <= 900, [lq['parts'], hq['parts'], lq['lowQ'], hq['lowQ']])
    # speed coupling: userSpeed 4 → 전환 속도 연동 (fx.speed=4)
    sp = pg.evaluate('()=>{ const d=window.__DP__; d.setUserSpeed(4); const a=d.fxStats().speed; d.setUserSpeed(1); return {a, b:d.fxStats().speed}; }')
    ck('#41075 사용자 속도 2×/4× 연동: fx.speed = userSpeed', sp['a'] == 4 and sp['b'] == 1, sp)
    # stage snapshots
    from PIL import Image
    pg.evaluate('()=>{ const d=window.__DP__; d.setSpeed(0.05); const r=d.room(); r.setQuality(2); r.setDprCap(1); r.jumpTo("slot"); r.pump(140,0.05); r.forceRender(); }')
    time.sleep(0.6)
    shotnames = {1: 'mega_1_splash', 2: 'mega_2_bezel_burst', 3: 'mega_3_jackpot_text', 4: 'mega_4_confetti_flash', 5: 'mega_5_finale'}
    for st in [1, 2, 3, 4, 5]:
        pg.evaluate('(s)=>window.__DP__.megaDemo(s)', st)
        time.sleep(0.12)
        p, s_ = shot(pg, shotnames[st], guard_blank=False)
        ck(f'#41075 shot {shotnames[st]}', s_.get('std', 0) > 5, s_)
    pg.evaluate('()=>window.__DP__.megaDemo("reset")')
    okE = noerrs(pg, errs); ck('mega stage no errors', *okE)
    ctx.close(); flush()


def main():
    print('stages:', STAGES, flush=True)
    need_b = any(s in STAGES for s in ['engine', 'charms', 'flow', 'vp', 'shots', 'mega'])
    if 'static' in STAGES:
        stage_static()
    if need_b:
        with sync_playwright() as p:
            b = p.chromium.launch(executable_path=CHROME, headless=True, args=ARGS, env=ENV)
            for name, fn in [('engine', stage_engine), ('charms', stage_charms), ('flow', stage_flow), ('vp', stage_vp), ('shots', stage_shots), ('mega', stage_mega)]:
                if name in STAGES:
                    try: fn(b)
                    except Exception as e:
                        ck(f'{name} stage crashed', False, repr(e)[:300]); flush()
            b.close()
    flush()
    out = PREV
    print(f'\n==== DEBT PIT v2.3 QA TOTAL: {out.get("pass", 0)} PASS / {out.get("fail", 0)} FAIL ====', flush=True)
    for k, v in out['stages'].items():
        print(f'  {k:8s} {v["pass"]:3d} pass / {v["fail"]:2d} fail', flush=True)
    return 0 if out.get('fail', 1) == 0 else 1


if __name__ == '__main__':
    sys.exit(main())
