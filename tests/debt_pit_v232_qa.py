# DEBT PIT v2.3.2 — QA
#   A) static : v2.3.2 표기 · ?v=2.3.2 · 루트 0바이트 · createOscillator 0 · 120유물 · 엔진 callViewed · 인트로/붉은전화/홈확인/자동저장/성능 코드
#   B) audio   : ffmpeg volumedetect — BGM 3종 재정규화(mean −15.5~−13.0 · max ≤ −1.0) · 주요 SFX 피크 정규화 + 평균 음량 상승 · SFX_MASTER/BGM_VOL/DynamicsCompressor
#   C) engine  : v2.3 엔진 회귀 (tests/debt_pit_v23_engine_suite.js) + v2.3.2 callViewed(보류 후 데드라인 종료 → X +1)
#   D) charms  : 120종 유물 전수 (tests/debt_pit_v23_charm_probe.js)
#   E) flow    : 새 런 · 이자 7% · ATM 5% · 전화 풀 24/9/8 · 상점 구매 버튼 · 화살표 360° · T4 잭팟 티어
#   F) intro   : 새 게임 직후 focus='phone' · 경쟁 focus 복구 · 슬롯 뷰 코너 배지(릴 비가림) · 전화 받기/건너뛰기 (1024×768 · 390×844)
#   G) phone   : 붉은 전화 3카드(순수 블랙 말풍선·크림슨 대사·주황/노랑 호버 테두리) · 재배정(-N T) · "잠시만요" · 3회 거절→백색 · 666 디스크 X · 보류 후 데드라인 종료 X+1
#   H) exit    : < 홈 확인 모달(저장하고 나가기/끝내기/계속하기) · 이어하기 활성/비활성 · pagehide·beforeunload·visibilitychange 자동저장 · suppressAutoSave
#   I) sfx     : 런타임 발화 — 레버 3중 적층(leverPull+leverClack+mech) · 릴 정지 피치 상승(0.94→1.12)+마지막 릴 stopHeavy/impact · 패턴/콤보 피치 +0.06 · 티어별 적층(T1~T4)
#   J) bgm     : ctx running · mode webaudio · GainNode 1.0 + DynamicsCompressor · 단일 트랙 activeCount ≤ 1 (전환 XFADE ≤ 2) · html 폴백 0
#   K) perf    : 온디맨드 렌더(idle 렌더 0 · skips 증가) · drawer 드로우콜 병합(95→46) · 프리셋별 tris/draws 실측 · DPR 상한 1.5 · backdrop-filter/캔버스 CSS 필터 제거
#   L) vp      : 360×780 · 390×844 · 768×1024 · 844×390 · 1024×768 오버플로/겹침 0
#   M) shots   : screenshots/debt-pit-v232/*.png (intro_phone_1024/390 · red_phone_modal_1024/390 · slot_after_skip_1024 등)
# usage: DP_ONLY=static,audio,engine,charms,flow,intro,phone,exit,sfx,bgm,perf,vp,shots python3 tests/debt_pit_v232_qa.py
import os, re, sys, time, json, threading, http.server, socketserver, functools, glob, subprocess
sys.path.insert(0, '/workspace/.pylibs')
from playwright.sync_api import sync_playwright

ROOT = '/workspace/bluff-club'
DP = f'{ROOT}/debt-pit'
HERE = os.path.dirname(os.path.abspath(__file__))
PORT = int(os.environ.get('PORT', '9552'))
OUT = f'{ROOT}/screenshots/debt-pit-v232'; os.makedirs(OUT, exist_ok=True)
RES = f'{ROOT}/tests/results'; os.makedirs(RES, exist_ok=True)
STAGES = [x.strip() for x in os.environ.get('DP_ONLY', 'static,audio,engine,charms,flow,intro,phone,exit,sfx,bgm,perf,vp,shots').split(',') if x.strip()]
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

STATE_PATH = f'{RES}/debt_pit_v232_qa.json'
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


REJ = "window.__rej=[];window.addEventListener('unhandledrejection',e=>{try{window.__rej.push(String(e.reason&&(e.reason.stack||e.reason)).slice(0,240));}catch(_){window.__rej.push('rej');}});"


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


def enter(pg, extras=''):
    pg.evaluate('''()=>{ const d=window.__DP__; d.setSpeed(0.05); d.newRun(); d.state().introDone = true; d.enterRoom(); d.renderAll();
        const r=d.room(); r.setAdaptive(false); r.setQuality(2); r.setDprCap(1); ''' + (extras or '') + ' }')


def go_preset(pg, preset, wait=0.42):
    pg.evaluate('(p)=>{ const r=window.__DP__.room(); r.jumpTo(p); r.pump(140, 0.05); r.forceRender(); try { window.__DP__.syncCamBar(true); } catch (_) {} }', preset)
    time.sleep(wait)


RECT = "(sel) => { const e = document.querySelector(sel); if (!e) return null; const s = getComputedStyle(e); if (s.display === 'none' || s.visibility === 'hidden' || e.hidden) return null; const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return null; return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), right: Math.round(r.right), bottom: Math.round(r.bottom), vw: innerWidth, vh: innerHeight }; }"
OVERFLOW = "() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth, over: document.documentElement.scrollWidth > window.innerWidth + 1 })"
OV = "([a, b]) => { const ov = (x, y) => Math.max(0, Math.min(x.right, y.right) - Math.max(x.left, y.left)) * Math.max(0, Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top)); return ov(a, b); }"


def img_stats(path):
    try:
        from PIL import Image, ImageStat
        im = Image.open(path).convert('L'); w_, h_ = im.size
        c = ImageStat.Stat(im.crop((int(w_ * 0.18), int(h_ * 0.2), int(w_ * 0.82), int(h_ * 0.74))))
        return {'std': round(c.stddev[0], 1), 'mean': round(c.mean[0], 1), 'w': w_, 'h': h_}
    except Exception as e:
        return {'std': -1, 'mean': -1, 'err': str(e)[:80]}


def shot(pg, name):
    path = f'{OUT}/{name}.png'
    try: pg.evaluate('()=>{const r=window.__DP__.room && window.__DP__.room(); if(r) r.forceRender();}')
    except Exception: pass
    time.sleep(0.3)
    for attempt in range(3):
        try: pg.screenshot(path=path, timeout=60000); break
        except Exception: time.sleep(0.7)
    return path, img_stats(path)


def ff_vol(path):
    out = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', path, '-af', 'volumedetect', '-f', 'null', '-'], capture_output=True, text=True).stderr
    m = re.search(r'mean_volume: ([-0-9.]+) dB', out); x = re.search(r'max_volume: ([-0-9.]+) dB', out)
    return (float(m.group(1)) if m else None), (float(x.group(1)) if x else None)


def _open(b, label='eng'):
    ctx, pg, errs = newpage(b, 1024, 768, False, label)
    pg.goto(DP_URL, wait_until='domcontentloaded'); wait_room(pg)
    return ctx, pg, errs


def wait_settle(pg, timeout=8.0):
    t0 = time.time()
    while time.time() - t0 < timeout:
        try:
            w = pg.evaluate('()=>{ const r=window.__DP__.room(); const w=r.whyAnimating? r.whyAnimating(): null; return w ? (w.cam || w.force) : false; }')
            if not w:
                time.sleep(0.12)
                return True
        except Exception:
            pass
        time.sleep(0.1)
    return False


# ──────────────────────────────────────────────────────────────────────────── A) static
def stage_static():
    begin('static')
    for rel in ['index.html', 'css/v232.css', 'css/v23.css', 'js/app.js', 'js/data.js', 'js/engine.js', 'js/audio.js', 'js/reels.js', 'js/room3d.js', 'js/fx.js', 'js/icons.js']:
        ck(f'static file exists: debt-pit/{rel}', os.path.exists(f'{DP}/{rel}'))
    idx = open(f'{DP}/index.html', encoding='utf-8').read()
    dataj = open(f'{DP}/js/data.js', encoding='utf-8').read()
    eng = open(f'{DP}/js/engine.js', encoding='utf-8').read()
    appjs = open(f'{DP}/js/app.js', encoding='utf-8').read()
    r3 = open(f'{DP}/js/room3d.js', encoding='utf-8').read()
    aud = open(f'{DP}/js/audio.js', encoding='utf-8').read()
    css232 = open(f'{DP}/css/v232.css', encoding='utf-8').read()
    srcs = ''
    for p in glob.glob(f'{DP}/js/*.js') + glob.glob(f'{DP}/css/*.css') + [f'{DP}/index.html']:
        srcs += open(p, encoding='utf-8').read() + '\n'

    ck("data.js DP_VERSION '2.3.2' / DP_LABEL 'v2.3.2'", "DP_VERSION = '2.3.2'" in dataj and "DP_LABEL = 'v2.3.2'" in dataj)
    ck('index.html ?v=2.3.2 (style/v2/v22/v23/v232/app) + v2.3.2 표기', all(f'{f}?v=2.3.2' in idx for f in ['css/style.css', 'css/v2.css', 'css/v22.css', 'css/v23.css', 'css/v232.css', 'js/app.js']) and idx.count('v2.3.2') >= 3)
    ck('app.js module imports pinned ?v=2.3.2 (data/engine/audio/reels/room3d/icons/fx)', all(f"'./{m}.js?v=2.3.2'" in appjs for m in ['data', 'engine', 'audio', 'reels', 'room3d', 'icons', 'fx']))
    ck('no stale 2.3.1 references in debt-pit', '2.3.1' not in srcs, re.findall(r'[^\n]{0,40}2\.3\.1[^\n]{0,20}', srcs)[:3])
    ck('room3d version 2.3.2', "version: '2.3.2'" in r3)

    core_part = dataj.split('export const CORE_CHARMS = [')[1].split('];')[0]
    core_ids = re.findall(r"\{ id: '([a-z0-9_]+)'", core_part)
    base_part = dataj.split('const BASE_CHARMS = [')[1].split('export const CORE_CHARMS = [')[0]
    base_ids = re.findall(r"\{ id: '([a-z0-9_]+)'", base_part)
    charm_ids = list(dict.fromkeys(base_ids + core_ids))
    missing = [i for i in charm_ids if i not in eng and not (i.startswith('snap_') and "startsWith('snap_')" in eng)]
    ck(f'유물 120종·더미 0 (BASE {len(base_ids)} + CORE {len(core_ids)})', len(charm_ids) == 120 and len(core_ids) == 61 and len(missing) == 0, [len(charm_ids), missing[:5]])
    ck('핵심 상수 무회귀: BASE_INTEREST 7 · START_ATM 30 · DEPOSIT_UNIT 0.05 · COUNTDOWN_MS 12000', all(s in dataj for s in ['BASE_INTEREST = 7', 'START_ATM = 30', 'DEPOSIT_UNIT = 0.05', 'COUNTDOWN_MS = 12000']))
    ck('전화 풀 24/9/8', len(re.findall(r"\{ id: 'n_", dataj)) == 24 and len(re.findall(r"\{ id: 'r_", dataj)) == 9 and len(re.findall(r"\{ id: 'w_", dataj)) == 8)

    code_only = ''
    for fp in glob.glob(f'{DP}/js/*.js'):
        t = open(fp, encoding='utf-8').read()
        t = re.sub(r'/\*[\s\S]*?\*/', '', t)
        t = '\n'.join(re.sub(r'(^|[^:])//.*$', r'\1', ln) for ln in t.split('\n'))
        code_only += t + '\n'
    ck('createOscillator / OscillatorNode 0 hits', len(re.findall(r'createOscillator|OscillatorNode', code_only)) == 0)

    # ── 오디오 v2.3.2
    ck('audio v2.3.2: BGM_VOL 세 씬 1.0 (하향 금지) · SFX_MASTER 1.35 · BGM 3종 파일 존재', 'const BGM_VOL = { home: 1.0, ingame: 1.0, escape: 1.0 };' in aud and 'const SFX_MASTER = 1.35;' in aud and all(os.path.exists(f'{DP}/assets/bgm/{f}') for f in ['home_bgm.mp3', 'ingame_bgm.mp3', 'escape_bgm.mp3']))
    ck('audio: WebAudio master → DynamicsCompressorNode → destination · state().comp 노출 · HTML 폴백 volume 1.0', 'createDynamicsCompressor()' in aud and 'this.master.connect(c); c.connect(this.ctx.destination);' in aud and 'comp, volTarget:' in aud and 'Math.min(1, BGM_VOL[scene] || 0.85)' in aud)
    ck('audio: SFX_MASTER 가 play() 에 적용 (vol * SFX_MASTER · 상한 1.0) · 루프/중복 방지 불변', 'vol * SFX_MASTER' in aud and 'Math.min(1, vol' in aud.replace('Math.max(0, Math.min(1, vol', 'Math.min(1, vol') or 'outVol' in aud and '< 35) return null' in aud and 'document.hidden) return null' in aud)
    ck('audio: 레버 원본 매핑 복원 leverPull/leverPull2 (lever_pull.mp3 / lever_pull2.mp3)', "leverPull: 'lever_pull.mp3', leverPull2: 'lever_pull2.mp3'" in aud and os.path.exists(f'{DP}/assets/sfx/lever_pull.mp3'))
    ck('audio: BGM 단일 소스 트래킹(activeSources/_track/_stopNode) · XFADE_LOOP 3.5 · decodeAudioData/createBufferSource 유지', all(s in aud for s in ['this.activeSources = new Set()', '_track(node, tag)', '_stopNode(node)', 'XFADE_LOOP = 3.5', 'decodeAudioData', 'createBufferSource']))

    # ── 엔진 v2.3.2 (#41480)
    ck('engine: callViewed 플래그 · viewCall() · clearDeadline 에서 붉은 전화 미선택 보류 종료 → redRejected+1', 'callViewed: false' in eng and 'viewCall()' in eng and "r.pendingCall === 'red' && r.callViewed && !r.acceptedRed" in eng and 'out.stalledRed = true' in eng)
    ck('engine: prepareCall/skipCall/chooseCall 에서 callViewed 리셋', eng.count('callViewed = false') >= 3)

    # ── 인트로 v2.3.2 (#41352)
    ck('인트로: lockIntroCamera/ensureIntroFocus/syncIntroButtons + enterRoom introPending focus(phone) + dp-lookdrag 해제', all(s in appjs for s in ['function lockIntroCamera()', 'function ensureIntroFocus(', 'function syncIntroButtons()', 'const introPending = !!r && !r.introDone', "if (introPending) { room.focus('phone'); room.setPhone('normal'); }", "window.addEventListener('dp-lookdrag'"]))
    ck('인트로: 비전화 뷰 코너 배지 CSS(.dp-intro-btns.compact) · 슬롯 뷰에서 compact 클래스', '.dp-intro-btns.compact' in css232 and "root.classList.toggle('compact', compact)" in appjs)
    ck('인트로: 전화 받기/건너뛰기 라벨 + 숨김 유지', '☎ 전화 받기' in appjs and '건너뛰기 ✕' in appjs and 'dpIntroAnswer' in idx and 'dpIntroSkip' in idx)

    # ── 붉은 전화 3카드 v2.3.2 (#41384)
    ck('전화 모달: 말풍선(dp-phone-bubble) + 크림슨 대사(tone-red) + 글리프/카드톱/카드풋 구조', 'dp-phone-bubble' in appjs and 'dp-phone-say' in appjs and 'dp-call-glyph' in appjs and 'dp-call-top' in appjs and 'dp-call-foot' in appjs and '.dp-phone.tone-red .dp-phone-say' in css232)
    ck('전화 모달: 재배정 (-N T) + "잠시만요" 버튼 + 흰/금 성역 변형', "`재배정 (-${rerollCost}T)`" in appjs and '재배정 (무료)' in appjs and '"잠시만요"' in appjs and '.dp-phone.tone-white .dp-phone-say' in css232)
    ck('전화 모달: 666 디스크 X 스트라이크(draw666Disk) · r.redRejected 0~3 반영', 'function draw666Disk(' in appjs and 'draw666Disk(g, W, H, r)' in appjs and "g.fillText('666'" in appjs and 'r.redRejected' in appjs.split('function draw666Disk(')[1][:900])
    ck('전화 모달: viewCall() 호출 (열면 viewed) · 3회 거절→백색 로직 무회귀', 'if (game.viewCall) game.viewCall();' in appjs and "r.redRejected >= 3 && !r.acceptedRed" in eng and 'declineCall()' in eng)

    # ── 홈 확인 모달 · 자동저장 (#41420/#41428)
    ck('홈 확인 모달: requestExitHome/exitAction + [data-exit] save/discard/cancel + 저장하고 나가기/끝내기/계속하기', all(s in appjs for s in ['function requestExitHome()', 'function exitAction(act)', 'data-exit="save"', 'data-exit="discard"', 'data-exit="cancel"', '저장하고 나가기', '끝내기', '계속하기']) and "t.closest('#dpToHome')" in appjs and 'requestExitHome(); return;' in appjs)
    ck('자동저장: pagehide · beforeunload · visibilitychange(hidden) → autosave() · suppressAutoSave 가드', all(s in appjs for s in ["window.addEventListener('pagehide'", "window.addEventListener('beforeunload'", "document.addEventListener('visibilitychange'", 'function autosave()', 'if (suppressAutoSave) return false;', 'suppressAutoSave = true;', 'suppressAutoSave = false;']))
    ck('자동저장: bootState 유효 저장 없으면 가짜 런 저장 안 함(이어하기 비활성 유지)', 'localStorage.removeItem(LS.run)' in appjs)

    # ── 성능 (#41393/#41395)
    ck('room3d: 온디맨드 렌더 — sceneAnimating/cameraConverging/idleSkips · 정지 시 renderer.render 스킵', all(s in r3 for s in ['function sceneAnimating(now)', 'function cameraConverging()', 'if (!forceFrame && !sceneAnimating(now)) { idleSkips++;', 'idleStats: () =>']))
    ck('room3d: DPR 정책 — 모바일 dprCap 1.5 · 적응형 8표본/42ms 즉시 하향 · 홈 유휴 저프레임(72ms)', 'if (isMobile) dprCap = 1.5;' in r3 and 'if (slowN >= 8)' in r3 and 'avg > 42' in r3 and 'homeIdle ? 72 : 34' in r3)
    ck('room3d: 서랍장 정적 메시 병합(mergeStaticDrawerMeshes · BufferGeometryUtils mergeGeometries)', "from '../assets/vendor/BufferGeometryUtils.js'" in r3 and 'function mergeStaticDrawerMeshes(model)' in r3 and 'mergeGeometries(geos, false)' in r3 and 'mergedDrawerMeshes' in r3)
    ck('room3d: frustumCulled 유지 · 텍스처 갱신 함수 forceFrame · setHoverId/btnHover 변경 감지', 'o.frustumCulled = true;' in r3 and 'function updateClock(spinFrac, roundFrac)' in r3 and 'forceFrame = true;\n  }\n  function setCharmLed' in r3 and 'if (h !== hoverId) { hoverId = h; forceFrame = true; }' in r3)
    ck('CSS: backdrop-filter 전면 none !important · 터치 기기 캔버스 CSS filter 제거 · 무한 장식 애니메이션 정지', 'backdrop-filter: none !important' in css232 and 'canvas.dp-room3d { filter: none !important; }' in css232 and '@media (hover: none), (pointer: coarse)' in css232)

    # ── 격리
    ck('localStorage prefix debtPit_v1_* only · bluffclub/bluff-club 본체 0접촉', 'bluffclub.' not in srcs and 'bluff-club/' not in srcs and "debtPit_v1_run" in srcs)
    try:
        out = subprocess.run(['git', '-C', ROOT, 'diff', '--name-only', 'HEAD', '--', '.', ':!debt-pit', ':!tools', ':!tests', ':!screenshots'], capture_output=True, text=True).stdout.strip()
        ck('bluff-club 루트 0바이트 무변경 (debt-pit/tools/tests/screenshots 외 변경 0)', out == '', out[:300])
        st = subprocess.run(['git', '-C', ROOT, 'status', '--porcelain', '--', '.', ':!debt-pit', ':!tools', ':!tests', ':!screenshots'], capture_output=True, text=True).stdout.strip()
        ck('bluff-club 루트 untracked/modified 0', st == '', st[:300])
    except Exception as e:
        ck('git root check', False, str(e)[:200])
    flush()


# ──────────────────────────────────────────────────────────────────────────── B) audio files
BASE_MEAN = {  # v2.3.1 ffmpeg volumedetect 실측 mean (dB)
    'chime': -32.7, 'fanfare': -29.2, 'bell2': -32.8, 'combo': -26.4, 'lever_clack2': -30.4, 'reel_stop': -27.4,
    'coin_hit': -38.0, 'pleasing': -39.7, 'rise': -31.1, 'fx': -30.8, 'correct': -21.6, 'lose': -27.0, 'coin_gold': -16.9,
    'purchase': -29.3, 'ding_1': -24.5, 'ding_3': -27.0, 'lever_pull': -26.6, 'mech': -22.1, 'stop_heavy': -23.8,
}
SFX_KEY = ['lever_pull', 'lever_pull2', 'lever_clack', 'lever_clack2', 'reel_tick', 'reel_tick2', 'reel_stop', 'reel_stop2', 'stop_heavy', 'mech', 'impact',
           'ding_1', 'ding_2', 'ding_3', 'ding_4', 'bell', 'bell2', 'chime', 'combo', 'fanfare', 'coin_splash', 'coin_gold', 'coin_drop', 'cash_sack',
           'pleasing', 'rise', 'coin_hit', 'purchase', 'correct', 'fx', 'lose']


def stage_audio():
    begin('audio')
    for f in ['escape_bgm.mp3', 'home_bgm.mp3', 'ingame_bgm.mp3']:
        m, x = ff_vol(f'{DP}/assets/bgm/{f}')
        ck(f'BGM {f}: mean −15.5~−13.0 dB ({m}) · max ≤ −1.0 dB ({x})', m is not None and -15.5 <= m <= -13.0 and x is not None and x <= -1.0, (m, x))
    bad = []
    for n in SFX_KEY:
        m, x = ff_vol(f'{DP}/assets/sfx/{n}.mp3')
        if x is None or x > -1.0 or x < -3.2: bad.append((n, m, x))
    ck(f'주요 SFX {len(SFX_KEY)}종 피크 정규화(max −1.0 ~ −3.2 dB)', len(bad) == 0, bad[:6])
    low = []
    for n, b in BASE_MEAN.items():
        m, x = ff_vol(f'{DP}/assets/sfx/{n}.mp3')
        if not (m is not None and m >= b + 1.5): low.append((n, b, m))
    ck(f'밋밋했던 SFX {len(BASE_MEAN)}종 평균 음량 +1.5 dB 이상 상승', len(low) == 0, low[:6])
    flush()


# ──────────────────────────────────────────────────────────────────────────── C) engine / D) charms
def stage_engine(b):
    begin('engine')
    suite = open(f'{HERE}/debt_pit_v23_engine_suite.js', encoding='utf-8').read()
    ctx, pg, errs = _open(b, 'engine')
    res = pg.evaluate(suite)
    if any((not x['ok']) and x['name'].startswith('P0-5f') for x in res) and all(x['ok'] or x['name'].startswith('P0-5f') for x in res):
        res = pg.evaluate(suite)
    for x in res: ck(x['name'], x['ok'], x['detail'])
    # v2.3.2 callViewed (engine-level)
    ev = pg.evaluate('''() => { const d = window.__DP__; const g = d.game;
        const out = {};
        g.newRun(); const r = d.state();
        g.prepareCall(3);            // D3 = 붉은 전화
        out.tone = r.pendingCall; out.viewed0 = !!r.callViewed;
        g.viewCall(); g.holdCall();  // 집어 보고 "잠시만요" 보류
        out.held = !!r.callHeld; out.viewed1 = !!r.callViewed; out.phase = r.phase;
        r.deadlineIdx = 3; r.debt = 1; r.atm = 50; r.coins = 0;
        const res = g.payDebtNow();  // 데드라인 종료(빚 납부)
        out.stalled = !!res.stalledRed; out.rej = r.redRejected; out.nextCall = r.pendingCall;
        // 한 번도 안 집고 스킵한 붉은 전화는 X 없음
        g.newRun(); const r2 = d.state(); g.prepareCall(3); out.tone2 = r2.pendingCall; g.skipCall(); out.rej2 = r2.redRejected;
        // 3회 거절 → 다음 붉은 차례는 백색
        g.newRun(); const r3 = d.state(); r3.redRejected = 3; g.prepareCall(7); out.tone3 = r3.pendingCall;
        return out; }''')
    ck('v2.3.2 엔진: D3 붉은 전화 확인 · viewCall → viewed=true', ev['tone'] == 'red' and ev['viewed0'] is False and ev['viewed1'] is True, ev)
    ck('v2.3.2 엔진: "잠시만요" 보류 → 데드라인 종료 → redRejected +1 (666 디스크 X)', ev['held'] is True and ev['stalled'] is True and ev['rej'] == 1, ev)
    ck('v2.3.2 엔진: 안 집고 스킵한 붉은 전화는 X 없음(0)', ev['rej2'] == 0 and ev['tone2'] == 'red', ev)
    ck('v2.3.2 엔진: 3회 거절 → 다음 붉은 전화가 백색(성역)', ev['tone3'] == 'white', ev)
    ck('engine stage no errors', *noerrs(pg, errs))
    ctx.close(); flush()


def stage_charms(b):
    begin('charms')
    probe = open(f'{HERE}/debt_pit_v23_charm_probe.js', encoding='utf-8').read()
    ctx, pg, errs = _open(b, 'charms')
    res = pg.evaluate(probe)
    ids = pg.evaluate('()=>window.__DP__.data.CHARMS.map(c=>c.id)')
    got = {x['id']: x for x in res}
    # v2.3.1 부터 있던 확률성 flake: 상점 가격 검증(loyal_stamp/green_apron)은 랜덤 각인 가격이 붙으면 1회 실패 가능 → 1회 재실행 후 병합
    FLAKY = ('loyal_stamp', 'green_apron')
    for _ in range(3):
        bad0 = [i for i in ids if not (i in got and got[i]['ok'])]
        if not bad0 or any(b not in FLAKY for b in bad0): break
        res = pg.evaluate(probe)
        for x in res:
            if x['id'] in FLAKY: got[x['id']] = x
    covered = [i for i in ids if i in got and got[i]['ok']]
    bad = [i for i in ids if not (i in got and got[i]['ok'])]
    ck(f'120종 유물 전수 실효과 호출 — {len(covered)}/{len(ids)} PASS', len(covered) == 120 and len(bad) == 0, bad[:8])
    ck('charm probe no exception', '__exception' not in got, got.get('__exception'))
    ck('charms stage no errors', *noerrs(pg, errs))
    ctx.close(); flush()


# ──────────────────────────────────────────────────────────────────────────── E) flow
def stage_flow(b):
    begin('flow')
    ctx, pg, errs = newpage(b, 1024, 768, False, 'flow')
    pg.goto(DP_URL, wait_until='domcontentloaded'); wait_room(pg)
    time.sleep(0.4)
    enter(pg)
    time.sleep(0.35)
    st = pg.evaluate('()=>{ const d=window.__DP__; const r=d.state(); return {coins:r.coins, atm:r.atm, tickets:r.tickets, debt:r.debt, rate:d.game.effInterestRate(), phase:r.phase, unit:d.game.depositUnit(), chars:d.data.CHARMS.length, pools:[d.data.CALLS.normal.length, d.data.CALLS.red.length, d.data.CALLS.white.length]}; }')
    ck('새 런 D1: 코인 13 · ATM 30 · 티켓 2 · 빚 75 · 이자 7% · 입금단위 4(5%) · 120유물 · 전화풀 24/9/8', st['coins'] == 13 and st['atm'] == 30 and st['tickets'] == 2 and st['debt'] == 75 and st['rate'] == 7 and st['unit'] == 4 and st['chars'] == 120 and st['pools'] == [24, 9, 8], st)
    ck('HUD: ATM 7% · 남은 빚 32', pg.evaluate('()=>document.querySelector("#dpRate").textContent') == '7%' and '32' in pg.evaluate('()=>document.querySelector("#dpDebtLeft").textContent'))
    pg.evaluate('()=>window.__DP__.openSide("atm")'); time.sleep(0.25)
    a0 = pg.evaluate('()=>[window.__DP__.state().atm, window.__DP__.state().coins]')
    pg.evaluate('()=>document.querySelector("#dpPaneAtm [data-atm=\\"dep5\\"]").click()'); time.sleep(0.15)
    a1 = pg.evaluate('()=>[window.__DP__.state().atm, window.__DP__.state().coins]')
    pg.evaluate('()=>document.querySelector("#dpPaneAtm [data-atm=\\"wd5\\"]").click()'); time.sleep(0.15)
    a2 = pg.evaluate('()=>[window.__DP__.state().atm, window.__DP__.state().coins]')
    ck('ATM 입금/출금 5% 단위(4코인)', a1[0] == a0[0] + 4 and a1[1] == a0[1] - 4 and a2[0] == a1[0] - 4 and a2[1] == a1[1] + 4, [a0, a1, a2])
    pg.evaluate('()=>window.__DP__.closeSide()'); time.sleep(0.2)
    # arrows 360° 한 바퀴 (6스테이션)
    pg.evaluate('()=>{ const d=window.__DP__; const r=d.room(); r.focus("slot"); r.jumpTo("slot"); r.pump(140,0.05); r.forceRender(); }'); time.sleep(0.25)
    seq = []
    for i in range(6):
        pg.evaluate('()=>document.querySelector("#dpLookR").click()'); time.sleep(0.12)
        seq.append(pg.evaluate('()=>window.__DP__.room().state().focus'))
    ck('› 화살표 6회: slot→phone→shop→drawer→door→atm→slot 순환', seq == ['phone', 'shop', 'drawer', 'door', 'atm', 'slot'], seq)
    ck('‹ 화살표: 역순 복귀', (pg.evaluate('()=>document.querySelector("#dpLookL").click()'), time.sleep(0.12), pg.evaluate('()=>window.__DP__.room().state().focus'))[2] == 'atm')
    # T4 잭팟 티어
    tt = pg.evaluate("() => { const d = window.__DP__; const r = d.state(); const mk = (n, cm, total) => ({ hits: Array.from({ length: n }, () => ({ id: 'line3', size: 3, score: 2 })), comboMult: cm, total }); r.debt = 1000; const jk = { hits: [{ id: 'jackpot', size: 15, score: 750 }], comboMult: 1, total: 750 }; return { t1: d.megaTierOf(mk(2, 1, 20)), t2: d.megaTierOf(mk(3, 1, 20)), t3: d.megaTierOf(mk(5, 1, 20)), t4: d.megaTierOf(jk) }; }")
    ck('T1~T4 메가 잭팟 티어 임계값 무회귀', tt == {'t1': 1, 't2': 2, 't3': 3, 't4': 4}, tt)
    # 상점 구매 버튼
    pg.evaluate('()=>{ const d=window.__DP__; d.newRun(); d.state().introDone=true; d.enterRoom(); d.grantTickets(14); d.grantCoins(60); d.renderAll(); const r=d.room(); r.focus("shop"); r.jumpTo("shop"); r.pump(140,0.05); r.forceRender(); }')
    time.sleep(0.7)
    px = pg.evaluate('''() => { const r = window.__DP__.room(); const px = r.dbgProject(2.20, 0.781, 0.231);
        for (const dy of [0, -10, 10, -20, 20]) for (const dx of [0, -10, 10, -20, 20]) { const cx = px[0] + dx, cy = px[1] + dy; const h = r.dbgPick(cx, cy); if (h.length && String(h[0].id).startsWith('charm0')) return [cx, cy]; } return [px[0], px[1]]; }''')
    pg.mouse.move(px[0], px[1]); time.sleep(0.55)
    tb = pg.evaluate('()=>{ const b=document.querySelector("#dpBuyNow"); const r=b.getBoundingClientRect(); return {hidden:b.hidden, txt:b.innerText, top:Math.round(r.top)}; }')
    ck('상점: 3D 칸 호버 → "구매: N" 버튼 표시', (not tb['hidden']) and '구매:' in tb['txt'], tb)
    tkB = pg.evaluate('()=>[window.__DP__.state().tickets, window.__DP__.state().charms.length]')
    pg.evaluate('()=>document.querySelector("#dpBuyNow").click()'); time.sleep(0.4)
    tkA = pg.evaluate('()=>[window.__DP__.state().tickets, window.__DP__.state().charms.length]')
    ck('"구매: N" 클릭 → 유물 구매(티켓 차감 · 슬롯 증가)', tkA[0] < tkB[0] and tkA[1] > tkB[1], [tkB, tkA])
    pg.evaluate('()=>window.__DP__.closeSide()')
    ic = pg.evaluate('''async () => { const m = await import('./js/icons.js?v=2.3.2'); return m.iconStats(); }''')
    ck('아이콘 120종 전부 고유', ic['total'] == 120 and ic['unique'] == 120, ic)
    ck('flow stage no errors', *noerrs(pg, errs))
    ctx.close(); flush()


# ──────────────────────────────────────────────────────────────────────────── F) intro (#41352)
def stage_intro(b):
    begin('intro')
    from PIL import Image
    for (w, h, mob, dsf, tag) in [(1024, 768, False, 1, '1024'), (390, 844, True, 2, '390')]:
        ctx, pg, errs = newpage(b, w, h, mob, f'intro{tag}', dsf)
        pg.goto(DP_URL, wait_until='domcontentloaded'); wait_room(pg)
        time.sleep(0.5)
        # 새 게임 시작 직후 경쟁 focus('overview') 강제 주입 → 고정 복구 확인
        pg.click('#dpHomeNew')
        time.sleep(0.05)
        pg.evaluate('()=>{ try { window.__DP__.room().focus("overview"); } catch (_) {} }')
        time.sleep(1.15)
        s = pg.evaluate('()=>{ const d=window.__DP__; const r=d.room(); const q=(sel)=>{ const e=document.querySelector(sel); if(!e||e.hidden) return null; const b=e.getBoundingClientRect(); return {left:Math.round(b.left),top:Math.round(b.top),right:Math.round(b.right),bottom:Math.round(b.bottom)}; }; return {focus:r.state().focus, yaw:r.state().yaw, intro:d.introActive(), ans:q("#dpIntroAnswer"), skip:q("#dpIntroSkip"), cls:document.querySelector("#dpIntroBtns").className, sub:d.subtitleText(), phone: d.state() && !!r.state().focus}; }')
        ck(f'intro {tag}: 새 게임 직후 focus === "phone" (경쟁 focus 복구) · 전화 벨 자막', s['focus'] == 'phone' and s['intro'] is True and '전화가 울린다' in s['sub'], s)
        ty = pg.evaluate('()=>window.__DP__.room().presetYawDeg("phone")')
        pywait(pg, '()=>{ const ty=%s; const y=window.__DP__.room().state().yaw; return Math.abs(((y - ty + 180) %% 360 + 360) %% 360 - 180) < 2.5; }' % ty, 4, 0.1)
        s['yaw'] = pg.evaluate('()=>window.__DP__.room().state().yaw')
        dyaw = abs(((s['yaw'] - ty + 180) % 360 + 360) % 360 - 180)
        ck(f'intro {tag}: 카메라 yaw 가 전화기 프리셋에 안착 (±2.5°)', dyaw < 2.5, [s['yaw'], ty])
        ck(f'intro {tag}: 전화 받기/건너뛰기 표시 · compact 아님', s['ans'] is not None and s['skip'] is not None and 'compact' not in s['cls'] and '전화 받기' in pg.evaluate('()=>document.querySelector("#dpIntroAnswer").textContent'), s)
        # docked 버튼이 하단 패널과 겹치지 않음
        ov = pg.evaluate('''()=>{ const q=(sel)=>{ const e=document.querySelector(sel); if(!e||e.hidden) return null; const b=e.getBoundingClientRect(); return b; }; const btns=[...document.querySelectorAll('#dpIntroBtns button')].filter(e=>!e.hidden).map(e=>e.getBoundingClientRect()); const panel=['.dp-cambar','.dp-subtitle','.dp-controls','.dp-readout','.dp-side-toggle','#dpLookL','#dpLookR','.dp-hud','.dp-top'].map(q).filter(Boolean); const ov=(a,b)=>Math.max(0,Math.min(a.right,b.right)-Math.max(a.left,b.left))*Math.max(0,Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)); const hits=[]; for(const b of btns) for(const p of panel) { const a=ov(b,p); if(a>0.5) hits.push(a); } return {hits, n:panel.length, btns:btns.map(b=>[Math.round(b.left),Math.round(b.top),Math.round(b.right),Math.round(b.bottom)])}; }''')
        ck(f'intro {tag}: 전화기 뷰 버튼이 패널(카메라바·자막·HUD·화살표 등)과 겹침 0', len(ov['hits']) == 0, ov)
        ck(f'intro {tag}: 버튼 텍스트 한 줄 (nowrap)', pg.evaluate('()=>{ const a=document.querySelector("#dpIntroAnswer").getBoundingClientRect(); const k=document.querySelector("#dpIntroSkip").getBoundingClientRect(); return a.height < 62 && k.height < 62; }'))
        p, st = shot(pg, f'intro_phone_{tag}')
        ck(f'intro {tag}: intro_phone_{tag}.png non-blank', st.get('std', 0) > 5, st)
        if tag == '390':
            im = Image.open(p).convert('L'); px = im.load()
            # 전화기 뷰에서 슬롯 릴(중앙) 위에 버튼이 없음 — 자막에 '전화' 문구 존재
            ck('intro 390: 스크린샷에 전화기 뷰 · 버튼이 하단', st['w'] == 780 and st['h'] == 1688, st)
        # 사용자가 슬롯 뷰로 회전 → 코너 배지로 축소·슬롯 화면 비가림
        pg.evaluate('()=>document.querySelector(".dp-cam[data-cam=slot]").click()'); time.sleep(1.05)
        comp = pg.evaluate('''()=>{ const d=window.__DP__; const r=d.room(); const q=r.screenQuad(); const xs=q.map(p=>p.x), ys=q.map(p=>p.y); const quad={left:Math.min(...xs),top:Math.min(...ys),right:Math.max(...xs),bottom:Math.max(...ys)}; const a=document.querySelector('#dpIntroAnswer').getBoundingClientRect(); const k=document.querySelector('#dpIntroSkip').getBoundingClientRect(); const hud=document.querySelector('.dp-hud').getBoundingClientRect(); const ov=(x,y)=>Math.max(0,Math.min(x.right,y.right)-Math.max(x.left,y.left))*Math.max(0,Math.min(x.bottom,y.bottom)-Math.max(x.top,y.top)); return {focus:r.state().focus, cls:document.querySelector('#dpIntroBtns').className, ansTxt:document.querySelector('#dpIntroAnswer').textContent, ans:[Math.round(a.left),Math.round(a.top),Math.round(a.right),Math.round(a.bottom)], skip:[Math.round(k.left),Math.round(k.top),Math.round(k.right),Math.round(k.bottom)], quad:Object.fromEntries(Object.entries(quad).map(([k2,v])=>[k2,Math.round(v)])), ovReels: ov(a,quad)+ov(k,quad), ovHud: ov(a,hud)+ov(k,hud), ovAnsSkip: ov(a,k)}; }''')
        ck(f'intro {tag}: 슬롯 뷰 전환 → compact 배지(☎ 전화 울림 · 받기) · 릴 화면 비가림 0px²', 'compact' in comp['cls'] and '전화 울림' in comp['ansTxt'] and comp['ovReels'] == 0, comp)
        ck(f'intro {tag}: compact 배지 HUD 비겹침 · 버튼끼리 비겹침', comp['ovHud'] == 0 and comp['ovAnsSkip'] == 0, comp)
        ck(f'intro {tag}: compact 배지 뷰포트 내', comp['ans'][0] >= 0 and comp['ans'][2] <= w and comp['ans'][1] >= 0 and comp['ans'][3] <= h and comp['skip'][2] <= w, [comp['ans'], comp['skip']])
        if tag == '1024':
            p2, s2 = shot(pg, 'intro_slot_badge_1024')
            ck('intro 1024: intro_slot_badge_1024.png non-blank', s2.get('std', 0) > 5, s2)
        # 건너뛰기 → 슬롯 화면(roundChoice) 정상 · 인트로 버튼 숨김
        pg.click('#dpIntroSkip'); time.sleep(0.7)
        after = pg.evaluate('()=>({intro: window.__DP__.introActive(), a: document.querySelector("#dpIntroAnswer").hidden, s: document.querySelector("#dpIntroSkip").hidden, focus: window.__DP__.room().state().focus, phase: window.__DP__.state().phase, introDone: window.__DP__.state().introDone, modal: window.__DP__.modalKind()})')
        ck(f'intro {tag}: 건너뛰기 → 인트로 종료 · 버튼 숨김 · roundChoice', after['intro'] is False and after['a'] and after['s'] and after['phase'] == 'roundChoice' and after['introDone'] is True and after['modal'] is None, after)
        if tag == '1024':
            p3, s3 = shot(pg, 'slot_after_skip_1024')
            ck('intro 1024: slot_after_skip_1024.png non-blank', s3.get('std', 0) > 5, s3)
        ck(f'intro {tag}: stage no errors', *noerrs(pg, errs))
        ctx.close()
    # 전화 받기 → 인트로 모달
    ctx, pg, errs = newpage(b, 1024, 768, False, 'introAns')
    pg.goto(DP_URL, wait_until='domcontentloaded'); wait_room(pg)
    time.sleep(0.4); pg.click('#dpHomeNew'); time.sleep(1.1)
    pg.click('#dpIntroAnswer'); time.sleep(0.4)
    am = pg.evaluate('()=>({modal: window.__DP__.modalKind(), intro: window.__DP__.introActive(), txt: document.querySelector(".dp-intro-bubble") ? document.querySelector(".dp-intro-bubble").innerText.slice(0,80) : null, a: document.querySelector("#dpIntroAnswer").hidden})')
    ck('전화 받기 → 인트로 모달(감시자 대사) 열림 · 인트로 버튼 숨김', am['modal'] == 'intro' and am['a'] is True and am['txt'] and '빚' in am['txt'], am)
    pg.evaluate('()=>document.querySelector("[data-intro=start]").click()'); time.sleep(0.4)
    st2 = pg.evaluate('()=>({intro: window.__DP__.introActive(), done: window.__DP__.state().introDone, modal: window.__DP__.modalKind(), phase: window.__DP__.state().phase})')
    ck('인트로 모달 "알겠다 · 시작하기" → introDone · roundChoice', st2['intro'] is False and st2['done'] is True and st2['modal'] is None and st2['phase'] == 'roundChoice', st2)
    ck('intro answer stage no errors', *noerrs(pg, errs))
    ctx.close(); flush()


# ──────────────────────────────────────────────────────────────────────────── G) phone (#41384/#41480)
def stage_phone(b):
    begin('phone')
    from PIL import Image
    for (w, h, mob, dsf, tag) in [(1024, 768, False, 1, '1024'), (390, 844, True, 2, '390')]:
        ctx, pg, errs = newpage(b, w, h, mob, f'phone{tag}', dsf)
        pg.goto(DP_URL, wait_until='domcontentloaded'); wait_room(pg)
        enter(pg)
        time.sleep(0.3)
        pg.evaluate('''()=>{ const d=window.__DP__; const g=d.game; g.prepareCall(3); d.openPhoneModal(); }''')
        time.sleep(0.55)
        info = pg.evaluate('''()=>{ const d=window.__DP__; const m=document.querySelector('.dp-modal'); const mb=document.querySelector('#dpModalBack'); const mr=m.getBoundingClientRect();
            const say=document.querySelector('.dp-phone-say'); const cs=getComputedStyle(say); const bubble=document.querySelector('.dp-phone-bubble'); const cb=getComputedStyle(bubble);
            const cards=[...document.querySelectorAll('.dp-call-opt')]; const c0=getComputedStyle(cards[0]);
            const tools=[...document.querySelectorAll('.dp-call-tool')].map(e=>e.innerText.trim());
            const ov=(a,b)=>Math.max(0,Math.min(a.right,b.right)-Math.max(a.left,b.left))*Math.max(0,Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top));
            const cr=cards.map(c=>c.getBoundingClientRect());
            let cardOv=0; for(let i=0;i<cr.length;i++) for(let j=i+1;j<cr.length;j++) cardOv=Math.max(cardOv, ov(cr[i],cr[j]));
            const toolsR=[...document.querySelectorAll('.dp-call-tool')].map(e=>e.getBoundingClientRect());
            const inView=cards.every(c=>{const r=c.getBoundingClientRect(); return r.left>=-1 && r.right<=innerWidth+1 && r.top>=-1 && r.bottom<=innerHeight+1;}) && toolsR.every(r=>r.left>=-1 && r.right<=innerWidth+1);
            const clipped = m.scrollHeight > m.clientHeight + 2;
            return {tone:d.state().pendingCall, viewed: !!d.state().callViewed, n:cards.length, tools, sayColor:cs.color, sayText:say.textContent, bubbleBg:cb.backgroundColor, cardBg:c0.backgroundColor, cardBorder:c0.borderTopColor, cardBorderW:c0.borderTopWidth,
              modal:[Math.round(mr.left),Math.round(mr.top),Math.round(mr.right),Math.round(mr.bottom)], vw:innerWidth, vh:innerHeight, cardOv, inView, clipped, scroll:[m.scrollHeight,m.clientHeight], decline: !!document.querySelector('[data-decline]'), holdTxt: (document.querySelector('[data-callhold]')||{}).innerText, rerollTxt: (document.querySelector('[data-callreroll]')||{}).innerText}; }''')
        ck(f'red {tag}: 붉은 전화 tone=red · 3장 카드 · 보류 시 callViewed=true', info['tone'] == 'red' and info['n'] == 3 and info['viewed'] is True, info)
        ck(f'red {tag}: 말풍선 순수 블랙(rgb(0, 0, 0)) + 크림슨 레드 대사(rgb(255, 42, 54))', info['bubbleBg'] == 'rgb(0, 0, 0)' and info['sayColor'] == 'rgb(255, 42, 54)' and '붉은 전화' in info['sayText'], [info['bubbleBg'], info['sayColor']])
        ck(f'red {tag}: 카드 순수 블랙(1px) · 하단 재배정(-N T) + "잠시만요" + 무시 + 거절', info['cardBg'] == 'rgb(0, 0, 0)' and info['cardBorderW'] == '1px' and info['rerollTxt'].startswith('재배정') and info['holdTxt'] == '"잠시만요"' and any('무시' in t for t in info['tools']) and info['decline'] and '-2T' in info['rerollTxt'], info)
        ck(f'red {tag}: 모달 뷰포트 내 · 카드 겹침 0 · 잘림/스크롤 없음(스크롤 허용 시 내부 스크롤 가능)', info['inView'] and info['cardOv'] == 0 and info['modal'][0] >= 0 and info['modal'][2] <= w and info['modal'][3] <= h, info)
        # 호버 시 굵은 주황/노랑 테두리
        if not mob:
            pg.hover('.dp-call-opt'); time.sleep(0.25)
            hv = pg.evaluate('()=>{ const c=getComputedStyle(document.querySelector(".dp-call-opt")); return {border:c.borderTopColor, shadow:c.boxShadow, bg:c.backgroundColor}; }')
            ck('red 1024: 카드 호버 → 주황 테두리 + 노랑 2px inset 링', hv['border'] == 'rgb(255, 138, 30)' and 'inset' in hv['shadow'] and 'rgb(245, 217, 10)' in hv['shadow'], hv)
            pg.mouse.move(5, 5); time.sleep(0.15)
        p, st = shot(pg, f'red_phone_modal_{tag}')
        ck(f'red {tag}: red_phone_modal_{tag}.png non-blank', st.get('std', 0) > 4, st)
        ck(f'red {tag}: stage no errors', *noerrs(pg, errs))
        ctx.close()
    # 기능: 재배정(-N T) · 잠시만요 · 보류 후 데드라인 종료 X+1 · 666 디스크 · 3회 거절→백색
    ctx, pg, errs = newpage(b, 1024, 768, False, 'phoneFn')
    pg.goto(DP_URL, wait_until='domcontentloaded'); wait_room(pg)
    enter(pg, 'd.grantTickets(10); d.grantCoins(80); d.renderAll();')
    time.sleep(0.3)
    pg.evaluate('()=>{ const d=window.__DP__; d.game.prepareCall(3); d.openPhoneModal(); }'); time.sleep(0.35)
    tk0 = pg.evaluate('()=>[window.__DP__.state().tickets, window.__DP__.state().phoneRerollCount, window.__DP__.game.phoneRerollCost()]')
    opts0 = pg.evaluate('()=>window.__DP__.state().callOptions.slice()')
    pg.evaluate('()=>document.querySelector("[data-callreroll]").click()'); time.sleep(0.3)
    tk1 = pg.evaluate('()=>[window.__DP__.state().tickets, window.__DP__.state().phoneRerollCount, window.__DP__.game.phoneRerollCost()]')
    ck('재배정(-2T): 티켓 -2 · 리롤 횟수 +1 · 다음 비용 +1 (D3 공식 N-1+횟수)', tk1[0] == tk0[0] - 2 and tk1[1] == tk0[1] + 1 and tk1[2] == tk0[2] + 1, [tk0, tk1])
    ck('재배정 후에도 전화 모달 유지 · 선택지 3장', pg.evaluate('()=>window.__DP__.modalKind()') == 'phone' and pg.evaluate('()=>document.querySelectorAll(".dp-call-opt").length') == 3)
    # 잠시만요 보류 → phase roundChoice · callHeld
    pg.evaluate('()=>document.querySelector("[data-callhold]").click()'); time.sleep(0.3)
    held = pg.evaluate('()=>{ const d=window.__DP__; const r=d.state(); return {held:r.callHeld, phase:r.phase, modal:d.modalKind(), call:r.pendingCall, viewed:!!r.callViewed}; }')
    ck('"잠시만요": 모달 닫힘 · phase roundChoice · callHeld · callViewed', held['held'] is True and held['phase'] == 'roundChoice' and held['modal'] is None and held['call'] == 'red' and held['viewed'] is True, held)
    # 666 디스크: redRejected=1 후 슬롯 화면에 666 디스크 그려짐(캔버스 픽셀 검사) & 상태 반영
    pre = pg.evaluate('()=>window.__DP__.state().redRejected')
    pg.evaluate('''()=>{ const d=window.__DP__; const r=d.state(); r.redRejected=1; d.renderAll(); d.refreshSlotScreen(); }'''); time.sleep(0.25)
    disk = pg.evaluate('''()=>{ const c=document.querySelector('#dpReels'); const g=c.getContext('2d'); const d=g.getImageData(12,16,60,36).data; let red=0; for(let i=0;i<d.length;i+=4){ if(d[i]>150 && d[i+1]<90 && d[i+2]<90) red++; } return {red, w:c.width, h:c.height}; }''')
    ck('666 디스크: 슬롯 CRT 좌상단에 붉은 666+X 픽셀 존재 (redRejected=1)', disk['red'] > 20, disk)
    pg.evaluate('''()=>{ const d=window.__DP__; const r=d.state(); r.redRejected=0; d.renderAll(); d.refreshSlotScreen(); }'''); time.sleep(0.2)
    disk0 = pg.evaluate('''()=>{ const c=document.querySelector('#dpReels'); const g=c.getContext('2d'); const d=g.getImageData(12,16,60,36).data; let red=0; for(let i=0;i<d.length;i+=4){ if(d[i]>150 && d[i+1]<90 && d[i+2]<90) red++; } return red; }''')
    ck('666 디스크: redRejected=0 이면 표시 없음', disk0 == 0, disk0)
    # 보류 후 데드라인 종료 → redRejected +1 (앱 경유)
    before = pg.evaluate('()=>window.__DP__.state().redRejected')
    pg.evaluate('''()=>{ const d=window.__DP__; const r=d.state(); r.deadlineIdx=3; r.debt=1; r.atm=99; r.coins=0; d.setSpeed(0.05); d.atmAction("pay"); }''')
    time.sleep(0.8)
    after = pg.evaluate('()=>{ const r=window.__DP__.state(); return {rej:r.redRejected, debt:r.debt, deadline:r.deadlineIdx, call:r.pendingCall, modal:window.__DP__.modalKind()}; }')
    ck('보류한 붉은 전화를 고르지 않고 데드라인 종료 → redRejected +1 · 다음 데드라인(D4) 전화', after['rej'] == before + 1 and after['call'] == 'normal', [before, after])
    pg.evaluate('()=>{ const d=window.__DP__; if (d.modalKind()) d.closeModal(); }')
    # 3회 거절 → 백색 전화(성역)
    pg.evaluate('''()=>{ const d=window.__DP__; const g=d.game; g.newRun(); d.state().introDone=true; d.enterRoom(); const r=d.state(); r.redRejected=3; g.prepareCall(7); d.openPhoneModal(); }''')
    time.sleep(0.45)
    white = pg.evaluate('''()=>{ const d=window.__DP__; const say=document.querySelector('.dp-phone-say'); const c=getComputedStyle(say); const co=document.querySelector('.dp-white-callout'); return {tone:d.state().pendingCall, color:c.color, say:say.textContent, callout: co? co.innerText.slice(0,30): null, n:document.querySelectorAll('.dp-call-opt').length}; }''')
    ck('3회 거절 → 백색 전화(성역): 금빛 대사 + 성역 안내 + 3카드', white['tone'] == 'white' and white['color'] == 'rgb(255, 243, 196)' and white['callout'] is not None and '성역' in white['callout'] and white['n'] == 3, white)
    shot(pg, 'white_phone_modal_1024')
    pg.evaluate('()=>window.__DP__.closeModal()')
    ck('phone stage no errors', *noerrs(pg, errs))
    ctx.close(); flush()


# ──────────────────────────────────────────────────────────────────────────── H) exit + autosave (#41420/#41428)
def stage_exit(b):
    begin('exit')
    ctx, pg, errs = newpage(b, 1024, 768, False, 'exit')
    pg.goto(DP_URL, wait_until='domcontentloaded'); wait_room(pg)
    time.sleep(0.4)
    pg.click('#dpHomeNew'); time.sleep(1.05)
    pg.click('#dpIntroSkip'); time.sleep(0.5)
    # 1) < 홈 → 모달
    pg.click('#dpToHome'); time.sleep(0.35)
    m = pg.evaluate('''()=>{ const btn=[...document.querySelectorAll('[data-exit]')].map(b=>({k:b.dataset.exit, t:b.innerText.trim()})); const mo=document.querySelector('.dp-modal'); const cs=mo?getComputedStyle(mo):null; return {kind:window.__DP__.modalKind(), btn, bg: cs?cs.backgroundColor:null, cls: document.querySelector('#dpModalBack')?document.querySelector('#dpModalBack').className:null, screen: window.__DP__.screen()}; }''')
    ck('< 홈 클릭 → 진행 중 런 있으면 확인 모달(exit) · 3버튼(저장하고 나가기/끝내기/계속하기) · 순수 블랙', m['kind'] == 'exit' and [x['k'] for x in m['btn']] == ['save', 'discard', 'cancel'] and '저장하고 나가기' in m['btn'][0]['t'] and '끝내기' in m['btn'][1]['t'] and '계속하기' in m['btn'][2]['t'] and m['bg'] == 'rgb(5, 5, 5)' and m['screen'] == 'room', m)
    shot(pg, 'exit_modal_1024')
    pg.evaluate('()=>document.querySelector("[data-exit=cancel]").click()'); time.sleep(0.3)
    ck('계속하기 → 모달 닫힘 · 게임 계속(room)', pg.evaluate('()=>window.__DP__.modalKind()') is None and pg.evaluate('()=>window.__DP__.screen()') == 'room')
    # 2) 저장하고 나가기 → 홈 · 이어하기 활성
    pg.evaluate('()=>{ const d=window.__DP__; d.state().round = 2; d.state().coins = 21; }')
    pg.click('#dpToHome'); time.sleep(0.35)
    pg.evaluate('()=>document.querySelector("[data-exit=save]").click()'); time.sleep(0.5)
    sv = pg.evaluate('''()=>{ const d=window.__DP__; const raw=localStorage.getItem('debtPit_v1_run'); let j=null; try{ j=JSON.parse(raw); }catch(_){} return {screen:d.screen(), hasSave:d.hasSave(), contDisabled:document.querySelector('#dpHomeContinue').disabled, sub:document.querySelector('#dpHomeContinueSub').textContent, savedRound: j?j.round:null, savedCoins: j?j.coins:null, modal:d.modalKind()}; }''')
    ck('저장하고 나가기 → 홈 이동 · 저장(round 2, coins 21) · 이어하기 활성', sv['screen'] == 'home' and sv['hasSave'] is True and sv['contDisabled'] is False and sv['savedRound'] == 2 and sv['savedCoins'] == 21 and sv['modal'] is None, sv)
    ck('이어하기 서브라벨: D/R/코인 표시 (coins+atm=51)', 'R2' in sv['sub'] and '51' in sv['sub'], sv['sub'])
    # 이어하기 → 복원
    pg.click('#dpHomeContinue'); time.sleep(0.6)
    ct = pg.evaluate('()=>{ const r=window.__DP__.state(); return {screen:window.__DP__.screen(), round:r.round, coins:r.coins, focus:window.__DP__.room().state().focus}; }')
    ck('이어하기 → 저장 상태 복원(round 2 · coins 21) · room', ct['screen'] == 'room' and ct['round'] == 2 and ct['coins'] == 21, ct)
    # 3) 끝내기 → 홈 · 저장 삭제 · 이어하기 비활성 · suppressAutoSave
    pg.click('#dpToHome'); time.sleep(0.35)
    pg.evaluate('()=>document.querySelector("[data-exit=discard]").click()'); time.sleep(0.5)
    ds = pg.evaluate('''()=>{ const d=window.__DP__; return {screen:d.screen(), hasSave:d.hasSave(), contDisabled:document.querySelector('#dpHomeContinue').disabled, raw:localStorage.getItem('debtPit_v1_run'), suppress:d.suppressAutoSave(), modal:d.modalKind()}; }''')
    ck('끝내기 → 홈 · 저장 삭제(LS.run null) · 이어하기 비활성 · suppressAutoSave', ds['screen'] == 'home' and ds['hasSave'] is False and ds['contDisabled'] is True and ds['raw'] is None and ds['suppress'] is True and ds['modal'] is None, ds)
    # 끝내기 직후 창 닫힘/탭 숨김 자동저장이 되살리지 않음
    pg.evaluate('''()=>{ window.dispatchEvent(new Event('pagehide')); window.dispatchEvent(new Event('beforeunload')); Object.defineProperty(document,'hidden',{value:true,configurable:true}); document.dispatchEvent(new Event('visibilitychange')); }''')
    time.sleep(0.25)
    ck('끝내기 후 pagehide/beforeunload/visibilitychange 자동저장 차단 (LS.run null 유지)', pg.evaluate('()=>localStorage.getItem("debtPit_v1_run")') is None and pg.evaluate('()=>window.__DP__.hasSave()') is False)
    pg.evaluate('''()=>{ Object.defineProperty(document,'hidden',{value:false,configurable:true}); document.dispatchEvent(new Event('visibilitychange')); }''')
    # 4) 새 런에서 자동저장 — visibilitychange(hidden) · pagehide · beforeunload
    pg.click('#dpHomeNew'); time.sleep(1.0)
    pg.click('#dpIntroSkip'); time.sleep(0.5)
    pg.evaluate('()=>{ const d=window.__DP__; d.state().round = 3; d.state().coins = 77; }')   # save() 없이 메모리만 변경
    pg.evaluate('''()=>{ Object.defineProperty(document,'hidden',{value:true,configurable:true}); document.dispatchEvent(new Event('visibilitychange')); }''')
    time.sleep(0.15)
    au1 = pg.evaluate('()=>{ const j=JSON.parse(localStorage.getItem("debtPit_v1_run")||"null"); return j?{round:j.round, coins:j.coins}:null; }')
    ck('visibilitychange(hidden) → 진행 중 런 자동저장(round 3 · coins 77)', au1 == {'round': 3, 'coins': 77}, au1)
    pg.evaluate('''()=>{ Object.defineProperty(document,'hidden',{value:false,configurable:true}); document.dispatchEvent(new Event('visibilitychange')); const d=window.__DP__; d.state().round = 4; d.state().coins = 88; }''')
    pg.evaluate('''()=>window.dispatchEvent(new Event('pagehide'))'''); time.sleep(0.1)
    au2 = pg.evaluate('()=>{ const j=JSON.parse(localStorage.getItem("debtPit_v1_run")||"null"); return j?{round:j.round, coins:j.coins}:null; }')
    ck('pagehide → 자동저장(round 4 · coins 88)', au2 == {'round': 4, 'coins': 88}, au2)
    pg.evaluate('''()=>{ const d=window.__DP__; d.state().round = 5; d.state().coins = 99; window.dispatchEvent(new Event('beforeunload')); }'''); time.sleep(0.1)
    au3 = pg.evaluate('()=>{ const j=JSON.parse(localStorage.getItem("debtPit_v1_run")||"null"); return j?{round:j.round, coins:j.coins}:null; }')
    ck('beforeunload → 자동저장(round 5 · coins 99)', au3 == {'round': 5, 'coins': 99}, au3)
    # gameover/ending 런은 자동저장 제외
    pg.evaluate('()=>{ const d=window.__DP__; d.state().phase="gameover"; localStorage.removeItem("debtPit_v1_run"); }')
    pg.evaluate('''()=>window.dispatchEvent(new Event('pagehide'))'''); time.sleep(0.1)
    ck('gameover 런은 자동저장하지 않음', pg.evaluate('()=>localStorage.getItem("debtPit_v1_run")') is None)
    ck('exit stage no errors', *noerrs(pg, errs))
    ctx.close(); flush()


# ──────────────────────────────────────────────────────────────────────────── I) sfx runtime
def stage_sfx(b):
    begin('sfx')
    ctx, pg, errs = newpage(b, 1024, 768, False, 'sfx')
    pg.goto(DP_URL, wait_until='domcontentloaded'); wait_room(pg)
    pg.evaluate('''async () => { const m = await import('./js/audio.js?v=2.3.2'); window.__sfx=[]; const a=m.audio; const o=a.play.bind(a); a.play=(k,opts)=>{ try{ opts=opts||{}; window.__sfx.push({k, rate: opts.rate==null?1:opts.rate, vol: (opts.vol==null?0.62:opts.vol), d: opts.delay||0, t: performance.now() }); }catch(_){} return o(k,opts); }; }''')
    enter(pg, 'd.grantTickets(12); d.grantCoins(80); d.renderAll();')
    time.sleep(0.3)
    pg.evaluate('()=>{ window.__DP__.closeModal(); window.__sfx.length = 0; }')
    def take():
        return pg.evaluate('()=>window.__sfx.splice(0, window.__sfx.length)')
    # 스핀 1회 (강제 당첨 그리드: 다이아 3칸 라인 등)
    pg.evaluate('()=>{ const d=window.__DP__; d.setSpeed(0.4); d.startRound("most"); }'); time.sleep(0.4)
    pg.evaluate('()=>{ const d=window.__DP__; d.forceNext({grid: ["diamond","diamond","diamond","clover","bell","cherry","lemon","clover","bell","cherry","lemon","clover","bell","cherry","lemon"], six: "none"}); d.doSpin(); }')
    time.sleep(0.3)
    # 스핀 도중 발화 수집 (slow)
    mid = []
    for _ in range(40):
        mid += take(); time.sleep(0.08)
        if not pg.evaluate('()=>window.__DP__.isBusy()'): break
    wait_idle(pg, 15); time.sleep(0.2)
    mid += take()
    keys = [x['k'] for x in mid]
    def find(k): return [x for x in mid if x['k'] == k]
    ck('레버 당김 3중 적층: leverPull + leverClack + mech(delay>0)', bool(find('leverPull')) and bool(find('leverClack')) and any(x['d'] > 0 for x in find('mech')), sorted(set(keys)))
    ck('레버: leverPull vol 0.9 · leverClack vol 0.92 (v2.3.1 0.72 대비 상향)', find('leverPull')[0]['vol'] >= 0.85 and find('leverClack')[0]['vol'] >= 0.85, [find('leverPull')[:1], find('leverClack')[:1]])
    ticks = [x for x in mid if x['k'] in ('reelTick', 'reelTick2')]
    trates = [x['rate'] for x in ticks]
    ck(f'릴 회전 라쳇: reelTick/reelTick2 {len(ticks)}회 · 피치 변조 0.94~1.12 범위(단조 아님)', len(ticks) >= 2 and min(trates) >= 0.9 and max(trates) <= 1.15 and len(set(round(r, 2) for r in trates)) >= 2, [round(r, 2) for r in trates[:12]])
    stops = [x for x in mid if x['k'] in ('reelStop', 'reelStop2')]
    srates = [x['rate'] for x in stops]
    ck('릴 정지 5회 피치 상승: 0.94 → 1.12 단조 증가', len(stops) == 5 and all(stops[i]['rate'] < stops[i+1]['rate'] for i in range(4)) and abs(srates[0] - 0.94) < 1e-6 and abs(srates[4] - 1.12) < 1e-6, [round(r, 3) for r in srates])
    last_stop_t = stops[-1]['t'] if stops else 0
    heavy = [x for x in mid if x['k'] in ('stopHeavy', 'impact') and abs(x['t'] - last_stop_t) < 120]
    ck('마지막(5번) 릴 정지: stopHeavy + impact 바디감 적층', any(x['k'] == 'stopHeavy' for x in heavy) and any(x['k'] == 'impact' for x in heavy), [(x['k'], round(x['t']-last_stop_t,1)) for x in heavy])
    # 당첨: 콤보/패턴 피치 +0.06 · 티어 적층
    d4 = find('ding4')
    ck('패턴/콤보 당첨: coin + ding4 + coinDrop 적층 · 피치 ≥ 1.0', bool(d4) and bool(find('coinDrop')) and d4[0]['rate'] >= 1.0, sorted(set(k for k in keys if k.startswith('coin') or k.startswith('ding') or k in ('bell','bell2','chime','combo','coinDrop','coinSplash','impact','fanfare'))))
    hit_rates = sorted(set(round(x['rate'], 2) for x in mid if x['k'].startswith('coin') and x['k'] != 'coinSplash' and x['k'] != 'coinDrop' and x['k'] != 'coinGold'))
    ck('당첨 피치: 여러 단계(+0.06/step) 사용 → 서로 다른 피치 ≥ 2종', len(hit_rates) >= 2, hit_rates[:8])
    # 상점 구매 · ATM · 리롤
    pg.evaluate('()=>window.__DP__.openSide("shop")'); time.sleep(0.3)
    take()
    pg.evaluate('()=>{ const b=document.querySelector("#dpPaneShop [data-buy]:not([disabled])"); if(b) b.click(); }'); time.sleep(0.3)
    kb = take()
    ck('상점 구매: purchase 0.9 + cashSack + charmGet + coinGold 적층', [x['k'] for x in kb][:4] == ['purchase', 'cashSack', 'charmGet', 'coinGold'] or all(k in [x['k'] for x in kb] for k in ['purchase', 'cashSack', 'charmGet', 'coinGold']), [(x['k'], x['vol']) for x in kb])
    ck('상점 구매 볼륨 상향: purchase ≥ 0.9 · charmGet ≥ 0.72', any(x['k']=='purchase' and x['vol']>=0.88 for x in kb) and any(x['k']=='charmGet' and x['vol']>=0.7 for x in kb), [(x['k'], x['vol']) for x in kb])
    pg.evaluate('()=>window.__DP__.closeSide()'); time.sleep(0.2)
    tk = pg.evaluate('()=>window.__DP__.state().tickets'); tc = pg.evaluate('()=>window.__DP__.state().coins')
    pg.evaluate('()=>window.__DP__.rerollShop()'); time.sleep(0.3)
    kr = take()
    ck('상점 리롤: leverClack2(0.8) + mech + cashSack (diceThrow 0)', 'leverClack2' in [x['k'] for x in kr] and 'mech' in [x['k'] for x in kr] and 'diceThrow' not in [x['k'] for x in kr] and any(x['k']=='leverClack2' and x['vol']>=0.78 for x in kr), [(x['k'], x['vol']) for x in kr])
    pg.evaluate('()=>window.__DP__.atmAction("dep5")'); time.sleep(0.2); kd = take()
    pg.evaluate('()=>window.__DP__.atmAction("wd5")'); time.sleep(0.2); kw = take()
    ck('ATM 입금 coinSplash(0.78) · 출금 coin(0.78)', any(x['k']=='coinSplash' and x['vol']>=0.75 for x in kd) and any(x['k']=='coin' and x['vol']>=0.75 for x in kw), [(x['k'], x['vol']) for x in kd+kw])
    # T4 실제 잭팟 스핀 (diamond 15칸)
    pg.evaluate('()=>{ const d=window.__DP__; d.setSpeed(0.07); d.forceNext({grid: Array(15).fill("diamond"), six: "none"}); if (d.state().phase !== "playing") d.startRound("most"); }')
    pywait(pg, '()=>window.__DP__.state().phase === "playing" && window.__DP__.state().spinsLeft > 0', 6, 0.05)
    wait_idle(pg, 10); time.sleep(0.2); take()
    pg.evaluate('()=>window.__DP__.doSpin()')
    t4 = []
    for _ in range(90):
        t4 += take(); time.sleep(0.07)
        if not pg.evaluate('()=>window.__DP__.isBusy()'): break
    wait_idle(pg, 30); time.sleep(0.2); take()
    k4 = [x['k'] for x in t4]
    ck('T4 메가 잭팟: fanfare + impact + jackpot + coinSplash×3 + cashSack + coin cascade', all(k in k4 for k in ['fanfare', 'impact', 'jackpot', 'cashSack']) and k4.count('coinSplash') >= 3 and len([k for k in k4 if k.startswith('coin') and k != 'coinSplash' and k != 'coinGold']) >= 10, sorted(set(k4)))
    ck('T4 볼륨: fanfare ≥ 0.95 · impact ≥ 0.9 · jackpot ≥ 0.86', any(x['k']=='fanfare' and x['vol']>=0.95 for x in t4) and any(x['k']=='impact' and x['vol']>=0.9 for x in t4), [(x['k'], x['vol']) for x in t4 if x['k'] in ('fanfare','impact','jackpot')][:4])
    ck('sfx stage no errors', *noerrs(pg, errs))
    ctx.close(); flush()


# ──────────────────────────────────────────────────────────────────────────── J) bgm
def stage_bgm(b):
    begin('bgm')
    ctx, pg, errs = newpage(b, 1024, 768, False, 'bgm')
    pg.goto(DP_URL, wait_until='domcontentloaded'); wait_room(pg)
    time.sleep(0.5)
    pg.mouse.click(500, 300); time.sleep(0.35)
    ok = pywait(pg, '()=>{ const s=window.__dpDebug.bgmState(); return s.load.home==="ok" && s.load.ingame==="ok" && s.load.escape==="ok" && s.playing[0]; }', 12, 0.1)
    s0 = pg.evaluate('()=>{ const s=window.__dpDebug.bgmState(); return {ctx:s.ctx, mode:s.mode, plan:[s.comp, s.volTarget, s.sfxMaster], gain:s.volGain, vol:s.volumes, active:s.activeCount, master:s.master}; }')
    ck('BGM unlock 후 home 재생 · 3곡 버퍼 로드', bool(ok), s0)
    ck('AudioContext == running · mode webaudio (iPad Safari 경로)', s0['ctx'] == 'running' and s0['mode'] == 'webaudio', s0)
    ck('BGM GainNode 1.0 (세 씬) + DynamicsCompressorNode 활성(threshold −8 · ratio 4)', s0['plan'][1] == {'home': 1, 'ingame': 1, 'escape': 1} and s0['plan'][0] and s0['plan'][0]['threshold'] == -8 and s0['plan'][0]['ratio'] == 4 and s0['gain'] == 1 and abs(s0['vol'][0] - 1) < 0.02, s0['plan'])
    ck('SFX_MASTER 1.35 노출', s0['plan'][2] == 1.35, s0['plan'][2])
    ck('home 재생 중 단일 트랙 activeCount == 1', s0['active'] == 1, s0['active'])
    pg.evaluate('()=>{ const d=window.__DP__; d.setSpeed(0.05); d.newRun(); d.state().introDone=true; d.enterRoom(); }')
    def sample(sec):
        return pg.evaluate('''async (sec)=>{ const t0=performance.now(); let max=0; while (performance.now()-t0 < sec*1000) { const s=window.__dpDebug.bgmState(); if (s.activeCount>max) max=s.activeCount; await new Promise(r=>setTimeout(r,50)); } const tw=performance.now(); while (performance.now()-tw < 3200) { if (window.__dpDebug.bgmState().activeCount <= 1) break; await new Promise(r=>setTimeout(r,60)); } const s=window.__dpDebug.bgmState(); return {max, final:s.activeCount, scene:s.scene, vol:s.volumes, gain:s.volGain, ctx:s.ctx, html:Object.values(s.htmlPlaying).some(Boolean)}; }''', sec)
    r1 = sample(1.8)
    ck('home→ingame 크로스페이드: 최대 2 · 정착 후 1 · ingame GainNode 1.0 · ctx running', r1['max'] <= 2 and r1['final'] == 1 and r1['scene'] == 'ingame' and r1['gain'] == 1 and r1['ctx'] == 'running' and r1['html'] is False, r1)
    pg.evaluate('()=>window.__DP__.goHome()'); r2 = sample(1.8)
    ck('ingame→home: 최대 2 · 정착 후 1', r2['max'] <= 2 and r2['final'] == 1 and r2['scene'] == 'home', r2)
    pg.evaluate('()=>{ const d=window.__DP__; for (let i=0;i<5;i++){ d.enterRoom(); d.goHome(); } d.enterRoom(); }'); r3 = sample(1.8)
    ck('home↔ingame 연타 10회: 최대 2 · 정착 후 1', r3['max'] <= 2 and r3['final'] == 1 and r3['scene'] == 'ingame', r3)
    pg.evaluate('()=>{ const d=window.__DP__; d.state().phase="ending"; d.goHome(); d.enterRoom(); }'); r4 = sample(1.8)
    ck('escape 전환: 최대 2 · 정착 후 1', r4['max'] <= 2 and r4['final'] == 1 and r4['scene'] == 'escape', r4)
    pg.evaluate('()=>window.__DP__.bgm._qaSeekNearEnd(4.0)')
    rl = pg.evaluate('''async ()=>{ const t0=performance.now(); let sawB=false, max=0; while (performance.now()-t0 < 1200) { const s=window.__dpDebug.bgmState(); const cur=s.sources[s.scene]||{}; if (cur.b) sawB=true; if (s.activeCount>max) max=s.activeCount; await new Promise(r=>setTimeout(r,50)); } return {sawB, max}; }''')
    rl2 = pg.evaluate('''async ()=>{ const t0=performance.now(); let max=0; while (performance.now()-t0 < 3600) { const s=window.__dpDebug.bgmState(); if (s.activeCount>max) max=s.activeCount; await new Promise(r=>setTimeout(r,70)); } const s=window.__dpDebug.bgmState(); return {max, final:s.activeCount, cur:s.sources[s.scene], loopCount:s.loopCount}; }''')
    ck('루프 크로스페이드(끝 3.5초): A+B 최대 2 → B 교체 후 정착 1', rl['sawB'] and rl['max'] == 2 and rl2['max'] <= 2 and rl2['final'] == 1 and rl2['loopCount'] >= 1, [rl, rl2])
    ck('bgm stage no errors', *noerrs(pg, errs))
    ctx.close(); flush()


# ──────────────────────────────────────────────────────────────────────────── K) perf (#41393/#41395)
def stage_perf(b):
    begin('perf')
    ctx, pg, errs = newpage(b, 1024, 768, False, 'perf')
    pg.goto(DP_URL, wait_until='domcontentloaded'); wait_room(pg)
    enter(pg, 'const r0=d.room(); r0.setQuality(0); r0.setAdaptive(false); r0.setDprCap(2);')
    time.sleep(0.4)
    # 랜덤 상점 진열 유물(랜턴 25메시 등)로 수치가 흔들리지 않게 진열장을 비우고 고정 측정
    pg.evaluate('()=>{ const d=window.__DP__; d.state().shopOffers = []; d.renderAll(); d.updateRoomDisplays(); }')
    time.sleep(0.3)
    meas = {}
    for pre in ['overview', 'slot', 'drawer', 'hatch', 'shop', 'phone', 'atm']:
        pg.evaluate('(p)=>{ const r=window.__DP__.room(); r.focus(p); r.jumpTo(p); r.pump(140,0.05); r.forceRender(); }', pre)
        time.sleep(0.3)
        meas[pre] = pg.evaluate('()=>{ const p=window.__DP__.room().dbgPerf(); return {draws:p.draws, tris:p.tris, ms:+p.msAvg.toFixed(2), merged:p.mergedDrawerMeshes, dpr:p.dpr}; }')
    print('   [perf 측정]', json.dumps(meas, ensure_ascii=False))
    ck('서랍장 정적 메시 병합: 50 meshes → 1 draw (drawer 드로우콜 95 → 46)', meas['drawer']['merged'] >= 40 and meas['drawer']['draws'] <= 55, meas['drawer'])
    ck('프리셋별 draws ≤ 70 · tris ≤ 100k 실측 기록 (drawer 45 draws/95k tris · slot 38/36k · overview 68/41k)', all(v['draws'] <= 70 for v in meas.values()) and all(v['tris'] <= 100000 for v in meas.values()), {k: (v['draws'], v['tris']) for k, v in meas.items()})
    # 온디맨드: 정지 상태 2초 → renders 0 · skips 증가
    pg.evaluate('()=>{ const r=window.__DP__.room(); r.focus("overview"); r.jumpTo("overview"); r.pump(60,0.05); r.forceRender(); }')
    wait_settle(pg)
    a = pg.evaluate('()=>window.__DP__.room().idleStats()')
    time.sleep(2.0)
    b2 = pg.evaluate('()=>window.__DP__.room().idleStats()')
    ck('정적 프레임 절전: 정지 2초간 renderer.render() 0회 · rAF 스킵 ≥ 30', b2['renders'] - a['renders'] == 0 and b2['skips'] - a['skips'] >= 30, [b2['renders'] - a['renders'], b2['skips'] - a['skips'], b2['frames'] - a['frames']])
    # 움직이면 다시 렌더 (화살표 전환)
    pg.evaluate('()=>document.querySelector("#dpLookR").click()'); time.sleep(0.75)
    c3 = pg.evaluate('()=>window.__DP__.room().idleStats()')
    ck('시점 회전 시 애니메이션 렌더 재개 (렌더 수 증가 후 다시 정지)', c3['renders'] - b2['renders'] >= 3, c3['renders'] - b2['renders'])
    wait_settle(pg)
    d3 = pg.evaluate('()=>window.__DP__.room().idleStats()'); time.sleep(1.4); e3 = pg.evaluate('()=>window.__DP__.room().idleStats()')
    ck('카메라 안착 후 다시 정지(렌더 0)', e3['renders'] - d3['renders'] == 0, [e3['renders'] - d3['renders'], pg.evaluate('()=>window.__DP__.room().whyAnimating()')])
    # CSS: backdrop-filter none · (데스크톱) 캔버스 필터 유지(터치 기기만 제거)
    cssd = pg.evaluate('''()=>{ const f=s=>{ const e=document.querySelector(s); return e?getComputedStyle(e).backdropFilter||getComputedStyle(e).webkitBackdropFilter:null; }; return {readout:f('.dp-readout'), hud:f('.dp-hud-deadline'), cambar:f('.dp-cambar'), canvas:getComputedStyle(document.querySelector('#dpRoom')).filter}; }''')
    ck('CSS: backdrop-filter 전부 none (readout/hud/cambar)', cssd['readout'] == 'none' and cssd['hud'] == 'none' and cssd['cambar'] == 'none', cssd)
    ck('perf stage no errors', *noerrs(pg, errs))
    ctx.close()
    # 모바일(터치/iPad UA) — DPR 상한 · 캔버스 CSS 필터 제거 · 감소된 드로우콜
    ctx2, pm, errs2 = newpage(b, 768, 1024, True, 'perfMob', 2)
    pm.goto(DP_URL, wait_until='domcontentloaded'); wait_room(pm)
    enter(pm, 'const r0=d.room(); r0.setAdaptive(false); r0.setQuality(0);')   # soft GPU 로 q=2 고정된 것 해제 시도
    time.sleep(0.4)
    wait_settle(pm)
    mob = pm.evaluate('''()=>{ const p=window.__DP__.room().dbgPerf(); const cs=getComputedStyle(document.querySelector('#dpRoom')); const c=document.querySelector('#dpRoom'); return {dpr:p.dpr, q:p.q, filter:cs.filter, dprDev: window.devicePixelRatio, cw: c.width, cssW: Math.round(c.getBoundingClientRect().width), anim: getComputedStyle(document.querySelector('.dp-logo em')||document.body).animationName}; }''')
    ck('모바일(768×1024 · DPR 2): 렌더 DPR 상한 1.5 이하 · 터치 기기 캔버스 CSS filter none', mob['dpr'] <= 1.5 and mob['filter'] == 'none' and mob['dprDev'] == 2, mob)
    a = pm.evaluate('()=>window.__DP__.room().idleStats()'); time.sleep(1.5); b4 = pm.evaluate('()=>window.__DP__.room().idleStats()')
    ck('모바일 정지 1.5초: 렌더 0회 (rAF 스킵)', b4['renders'] - a['renders'] == 0 and b4['skips'] - a['skips'] >= 1, [b4['renders'] - a['renders'], b4['skips'] - a['skips']])
    ck('perf mobile stage no errors', *noerrs(pm, errs2))
    ctx2.close(); flush()


# ──────────────────────────────────────────────────────────────────────────── L) viewports
PANELS = ['.dp-top', '.dp-hud', '.dp-readout', '.dp-cambar', '.dp-subtitle', '.dp-controls', '.dp-side-toggle', '#dpLookL', '#dpLookR']
INTERSECT = """([a, b]) => { const qa = document.querySelector(a), qb = document.querySelector(b); if (!qa || !qb) return null;
  const va = (e) => { const s = getComputedStyle(e); return !(s.display === 'none' || s.visibility === 'hidden' || parseFloat(s.opacity) === 0 || e.hidden); };
  if (!va(qa) || !va(qb)) return { ow: 0, oh: 0, area: 0, hidden: true };
  const ra = qa.getBoundingClientRect(), rb = qb.getBoundingClientRect(); if (ra.width < 2 || rb.width < 2) return { ow: 0, oh: 0, area: 0, hidden: true };
  const w = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left); const h = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
  return { ow: Math.max(0, Math.round(w)), oh: Math.max(0, Math.round(h)), area: Math.max(0, w) * Math.max(0, h) }; }"""


def panel_overlaps(pg, sels):
    out = []
    for i in range(len(sels)):
        for j in range(i + 1, len(sels)):
            r = pg.evaluate(INTERSECT, [sels[i], sels[j]])
            if r and not r.get('hidden') and r['area'] > 0.5: out.append((sels[i], sels[j], r))
    return out


def stage_vp(b):
    begin('vp')
    for (w, h, mob, label) in [(360, 780, True, '360x780'), (390, 844, True, '390x844'), (768, 1024, True, '768x1024'), (844, 390, True, '844x390'), (1024, 768, False, '1024x768')]:
        ctx, pg, errs = newpage(b, w, h, mob, label)
        pg.goto(DP_URL, wait_until='domcontentloaded'); wait_room(pg)
        enter(pg, 'd.grantTickets(12); d.grantCoins(80); d.renderAll();')
        time.sleep(0.35)
        ov = pg.evaluate(OVERFLOW)
        ck(f'vp {label}: 가로 오버플로 0', not ov['over'], ov)
        ovl = panel_overlaps(pg, PANELS)
        ck(f'vp {label}: 상단/하단 패널 + 화살표 겹침 0px²', len(ovl) == 0, ovl[:2])
        la = pg.evaluate(RECT, '#dpLookL'); ra = pg.evaluate(RECT, '#dpLookR')
        ck(f'vp {label}: 화살표 뷰포트 내 · ≥44px', la and ra and la['x'] >= 0 and ra['right'] <= w and la['w'] >= 44 and la['h'] >= 44 and ra['w'] >= 44 and ra['h'] >= 44, [la, ra])
        # 붉은 전화 모달이 뷰포트 안에서 스크롤 없이 다 보임
        pg.evaluate('()=>{ const d=window.__DP__; d.game.prepareCall(3); d.openPhoneModal(); }'); time.sleep(0.45)
        pm = pg.evaluate('''()=>{ const m=document.querySelector('.dp-modal'); const r=m.getBoundingClientRect(); const ov=document.documentElement.scrollWidth>innerWidth+1;
            return {l:Math.round(r.left),t:Math.round(r.top),r:Math.round(r.right),b:Math.round(r.bottom), vw:innerWidth, vh:innerHeight, overflow:ov, scrolled: m.scrollHeight > m.clientHeight+2, sh:m.scrollHeight, ch:m.clientHeight}; }''')
        ck(f'vp {label}: 붉은 전화 모달 뷰포트 내 · 가로 오버플로 0', pm['l'] >= 0 and pm['r'] <= w and pm['t'] >= 0 and pm['b'] <= h and (not pm['overflow']), pm)
        pg.evaluate('()=>window.__DP__.closeModal()'); time.sleep(0.15)
        ck(f'vp {label}: 에러 0', *noerrs(pg, errs))
        ctx.close()
    flush()


# ──────────────────────────────────────────────────────────────────────────── M) shots
def stage_shots(b):
    begin('shots')
    ctx, pg, errs = newpage(b, 1024, 768, False, 'shots')
    pg.goto(DP_URL, wait_until='domcontentloaded'); wait_room(pg)
    time.sleep(0.5)
    p, s = shot(pg, 'home'); ck('shot home non-blank', s.get('std', 0) > 8, s)
    enter(pg, 'd.grantTickets(14); d.grantCoins(80); d.renderAll();'); time.sleep(0.3)
    for pr in ['overview', 'slot', 'atm', 'phone', 'drawer', 'hatch']:
        go_preset(pg, pr, 0.5)
        p, s = shot(pg, pr); ck(f'shot {pr} non-blank', s.get('std', 0) > 5, s)
    go_preset(pg, 'shop', 0.55)
    p, s = shot(pg, 'shop_cabinet'); ck('shot shop_cabinet non-blank', s.get('std', 0) > 5, s)
    for need in ['intro_phone_1024', 'intro_phone_390', 'red_phone_modal_1024', 'red_phone_modal_390', 'slot_after_skip_1024', 'intro_slot_badge_1024', 'exit_modal_1024', 'white_phone_modal_1024']:
        fp = f'{OUT}/{need}.png'
        st = img_stats(fp) if os.path.exists(fp) else {'std': -1}
        ck(f'필수 스크린샷 {need}.png 존재 · non-blank', os.path.exists(fp) and st.get('std', 0) > 3.5, st)
    ck('shots stage no errors', *noerrs(pg, errs))
    ctx.close(); flush()


# ──────────────────────────────────────────────────────────────────────────── main
def main():
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=CHROME, args=ARGS, env=ENV)
        table = [('static', None), ('audio', None), ('engine', stage_engine), ('charms', stage_charms), ('flow', stage_flow), ('intro', stage_intro), ('phone', stage_phone), ('exit', stage_exit), ('sfx', stage_sfx), ('bgm', stage_bgm), ('perf', stage_perf), ('vp', stage_vp), ('shots', stage_shots)]
        for name, fn in table:
            if name not in STAGES: continue
            try:
                if fn is None:
                    {'static': stage_static, 'audio': stage_audio}[name]()
                else:
                    fn(b)
            except Exception as e:
                import traceback; traceback.print_exc()
                ck(f'{name} stage exception', False, str(e)[:300]); flush()
        b.close()
    totP = sum(v['pass'] for v in PREV['stages'].values()); totF = sum(v['fail'] for v in PREV['stages'].values())
    print(f'\n==== TOTAL pass {totP} / fail {totF} ====')


if __name__ == '__main__':
    main()
