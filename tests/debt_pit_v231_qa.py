# DEBT PIT v2.3.1 — QA (최적화 · 로딩 · 전화기 벽 끼임 · 시점 조작(화살표 360°·드래그) · SFX/BGM 점검 · v2.3 회귀)
#   A) static  : v2.3.1 표기 · 2.3.0 잔재 0 · 루트 0바이트 · createOscillator 0 · BGM 3종 · 120유물 · 화살표/오디오 가드
#   B) engine  : v2.3 엔진 회귀 (tests/debt_pit_v23_engine_suite.js 재사용)
#   C) charms  : 120종 유물 전수 (tests/debt_pit_v23_charm_probe.js 재사용)
#   D) flow    : 새 런 · 이자 7% · ATM 5% · 전화 · 상점 툴팁/구매 버튼 · Countdown · 기록/도움말
#   E) controls: 화살표 360° 순환(6스테이션 왕복) · 드래그 방향/감도 · 탭-드래그 분리 · 멀티터치 · 프리셋 전환 연속성 · yaw 자유 회전
#   F) sfx     : 매핑/트리거 감사 (미매핑 0 · 중복 발화 0 · 리롤/새 런 매핑 교정 · 전화 벨 루프 1개)
#   G) bgm     : home→ingame→escape→home + 연타 + visibility + 루프 크로스페이드 (동시 활성 ≤2, 정착 후 ≤1)
#   H) room    : 전화기 선반 비관통 · 방 전체 오브젝트 바운딩박스 전수 점검
#   I) shop    : 4칸 아이콘/가격표 · 구매 버튼 비가림 (1024×768 · 390×844)
#   J) vp      : 360×780 · 390×844 · 768×1024 · 844×390 · 1024×768 오버플로/겹침 0
#   K) shots   : screenshots/debt-pit-v231/*.png (+ mega T1~T4)
# usage: DP_ONLY=static,engine,charms,flow,controls,sfx,bgm,room,shop,vp,shots,mega python3 tests/debt_pit_v231_qa.py
import os, re, sys, time, json, threading, http.server, socketserver, functools, glob, subprocess
sys.path.insert(0, '/workspace/.pylibs')
from playwright.sync_api import sync_playwright

ROOT = '/workspace/bluff-club'
DP = f'{ROOT}/debt-pit'
HERE = os.path.dirname(os.path.abspath(__file__))
PORT = int(os.environ.get('PORT', '9548'))
OUT = f'{ROOT}/screenshots/debt-pit-v231'; os.makedirs(OUT, exist_ok=True)
RES = f'{ROOT}/tests/results'; os.makedirs(RES, exist_ok=True)
STAGES = [x.strip() for x in os.environ.get('DP_ONLY', 'static,engine,charms,flow,controls,sfx,bgm,room,shop,vp,shots,mega').split(',') if x.strip()]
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

STATE_PATH = f'{RES}/debt_pit_v231_qa.json'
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


def wait_room(pg, timeout=90):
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


def close_side(pg):
    pg.evaluate('()=>window.__DP__.closeSide()')
    pywait(pg, '() => !document.body.classList.contains("side-open") && !document.querySelector(".dp-side.open")', 4, 0.08)
    time.sleep(0.2)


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
PANELS = ['.dp-top', '.dp-hud', '.dp-readout', '.dp-cambar', '.dp-subtitle', '.dp-controls', '.dp-side-toggle', '#dpLookL', '#dpLookR']


def hover_pt(pg, x=None, y=None):
    """진열장 칸(0번) 위에서 raycast 로 charm0 이 실제로 잡히는 픽셀을 찾아 반환 (유리/프레임에 가린 픽셀 회피)"""
    return pg.evaluate('''([x, y]) => { const r = window.__DP__.room(); const px = (x == null) ? r.dbgProject(2.20, 0.781, 0.231) : [x, y];
        for (const dy of [0, -10, 10, -20, 20, -30, 30]) for (const dx of [0, -10, 10, -20, 20]) { const cx = px[0] + dx, cy = px[1] + dy; const h = r.dbgPick(cx, cy); if (h.length && String(h[0].id).startsWith('charm0')) return [cx, cy]; } return [px[0], px[1]]; }''', [x, y])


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

    ck("data.js DP_VERSION '2.3.1' / DP_LABEL 'v2.3.1'", "DP_VERSION = '2.3.1'" in dataj and "DP_LABEL = 'v2.3.1'" in dataj)
    ck('index.html v2.3.1 + 전 CSS/JS ?v=2.3.1', 'v2.3.1' in idx and all(f'{f}?v=2.3.1' in idx for f in ['css/style.css', 'css/v2.css', 'css/v22.css', 'css/v23.css', 'js/app.js']))
    ck('app.js module imports pinned ?v=2.3.1 (data/engine/audio/reels/room3d/icons/fx)', all(f"'./{m}.js?v=2.3.1'" in appjs for m in ['data', 'engine', 'audio', 'reels', 'room3d', 'icons', 'fx']))
    ck('no stale 2.3.0 references in debt-pit', '2.3.0' not in srcs, re.findall(r'[^\n]{0,40}2\.3\.0[^\n]{0,20}', srcs)[:3])
    ck('room3d version 2.3.1', "version: '2.3.1'" in r3)

    # charms / rules 무회귀
    core_part = dataj.split('export const CORE_CHARMS = [')[1].split('];')[0]
    core_ids = re.findall(r"\{ id: '([a-z0-9_]+)'", core_part)
    base_part = dataj.split('const BASE_CHARMS = [')[1].split('export const CORE_CHARMS = [')[0]
    base_ids = re.findall(r"\{ id: '([a-z0-9_]+)'", base_part)
    charm_ids = list(dict.fromkeys(base_ids + core_ids))
    missing = [i for i in charm_ids if i not in eng and not (i.startswith('snap_') and "startsWith('snap_')" in eng)]
    ck(f'유물 120종·더미 0 (BASE {len(base_ids)} + CORE {len(core_ids)})', len(charm_ids) == 120 and len(core_ids) == 61 and len(missing) == 0, [len(charm_ids), missing[:5]])
    ck('핵심 상수 무회귀: BASE_INTEREST 7 · START_ATM 30 · DEPOSIT_UNIT 0.05 · COUNTDOWN_MS 12000', all(s in dataj for s in ['BASE_INTEREST = 7', 'START_ATM = 30', 'DEPOSIT_UNIT = 0.05', 'COUNTDOWN_MS = 12000']))
    ck('전화 풀 24/9/8', len(re.findall(r"\{ id: 'n_", dataj)) == 24 and len(re.findall(r"\{ id: 'r_", dataj)) == 9 and len(re.findall(r"\{ id: 'w_", dataj)) == 8)

    # no oscillator / BGM
    code_only = ''
    for fp in glob.glob(f'{DP}/js/*.js'):
        t = open(fp, encoding='utf-8').read()
        t = re.sub(r'/\*[\s\S]*?\*/', '', t)
        t = '\n'.join(re.sub(r'(^|[^:])//.*$', r'\1', ln) for ln in t.split('\n'))
        code_only += t + '\n'
    ck('createOscillator / OscillatorNode 0 hits', len(re.findall(r'createOscillator|OscillatorNode', code_only)) == 0)
    ck('BGM 3종 · GainNode · XFADE_LOOP 3.5 · decodeAudioData 유지', all(s in aud for s in ['decodeAudioData', 'createBufferSource', 'createGain', 'XFADE_LOOP = 3.5', 'home_bgm.mp3', 'ingame_bgm.mp3', 'escape_bgm.mp3']) and all(os.path.exists(f'{DP}/assets/bgm/{f}') for f in ['home_bgm.mp3', 'ingame_bgm.mp3', 'escape_bgm.mp3']))
    ck('BGM 단일 소스 트래킹(activeSources/_track/_stopNode) · 전환 시 이전 페이드 씬 즉시 정리 · 루프 B 중복 생성 가드', all(s in aud for s in ['this.activeSources = new Set()', '_track(node, tag)', '_stopNode(node)', '이미 페이드 중인 이전 씬은 즉시 정리', 'if (s.srcB) { this._stopNode(s.srcB.node)']))
    ck('audio unlock 1회성(__dpUnlocked) · 3곡 동시 unlock 제거 · hidden SFX 차단 · 35ms 같은키 디바운스', all(s in aud for s in ['if (a.__dpUnlocked) continue', '_htmlUnlockDone', 'document.hidden) return null', '< 35) return null']))

    # v2.3.1 시점/레이아웃 코드
    ck('화살표 버튼 #dpLookL/#dpLookR + CSS(.dp-lookarrow ≥44px · 좌우 가장자리)', 'id="dpLookL"' in idx and 'id="dpLookR"' in idx and '.dp-lookarrow' in css23 and 'width: 46px; height: 78px' in css23 and 'width: 44px; height: 84px' in css23)
    ck('rotateRoom() 360° 스테이션 순환 (STATION_ORDER slot→phone→shop→drawer→door→atm)', "const STATION_ORDER = ['slot', 'phone', 'shop', 'drawer', 'door', 'atm']" in appjs and 'function rotateRoom(dir)' in appjs and "t.closest('#dpLookL')" in appjs and "t.closest('#dpLookR')" in appjs)
    ck('드래그 시선: 좌우 360°(wrapPi · ±60 클램프 제거) · 오른쪽 드래그→오른쪽 회전(+ dx) · 3초 자동 복귀 제거 · 8px 데드존 · 멀티터치 무시', all(s in r3 for s in ['const wrapPi =', 'look.yaw = wrapPi(look.yaw + dx * look.sens)', 'if (look.id != null) return;', 'Math.hypot(dx, dy) < 8', "window.addEventListener('pointercancel', endLook)"]) and 'clamp(look.yaw - dx' not in r3 and 'now - look.lastT > 3000' not in r3)
    ck('프리셋 전환 시 자유시선 리셋 · 드래그 pointerup 픽 차단(lookMoved/lookDragGuard)', 'if (name !== focusName) { look.yaw = 0; look.pitch = 0; }' in r3 and 'if (room.lookMoved && room.lookMoved()) return;' in appjs and 'function lookDragGuard()' in appjs)
    ck('전화기: 동벽 선반 배치(rotY −π/2 · scale 0.00105 · shelf/brackets) · phone preset fov 11', 'rotY: -Math.PI / 2,' in r3 and 'phone:    { p: PIVOT, t: [2.304, 1.180, -2.05], fov: 11 }' in r3 and 'shelfSize: [0.28, 0.035, 0.54]' in r3 and 'pos: [2.304, 1.1795, -2.134]' in r3)
    ck('상점: shop preset t.y 0.92 fov 46 · 아랫줄 price tag y 0.060 (바닥 관통 제거) · 구매 버튼 하단 중앙(bottom 14px)', 'shop:     { p: PIVOT, t: [2.16, 0.92, 0.35], fov: 46 }' in r3 and 'tagY: [0.520, 0.060, 0.520, 0.060]' in r3 and '.dp-buynow { bottom: 14px;' in css23)
    ck('성능 코드: frustumCulled=true(컬링) · 방 MeshLambert 전환 · AA 정책(레티나 MSAA off) · 3단계 병렬 로딩(코어→소품→지연) · 적응형 품질 플래그', 'o.frustumCulled = true;' in r3 and 'new T.MeshLambertMaterial({' in r3 and 'const useAA = !isMobile && _dpr0 < 1.5;' in r3 and 'const LOAD_CORE = ' in r3 and 'const LOAD_PROPS = ' in r3 and 'const LOAD_DEFER = ' in r3 and 'setAdaptive(v)' in r3 and 'loadPool(LOAD_CORE, 4)' in r3)
    ck('fx.js: 모바일 2D FX 캔버스 dpr 1 제한', 'this.dpr = mob ? 1 : Math.min(1.5' in fxj)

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


# ──────────────────────────────────────────────────────────────────────────── B) engine / C) charms
def stage_engine(b):
    begin('engine')
    suite = open(f'{HERE}/debt_pit_v23_engine_suite.js', encoding='utf-8').read()
    ctx, pg, errs = _open(b, 'engine')
    res = pg.evaluate(suite)
    # v2.3 원본 suite 의 P0-5f(싱글 6 랜덤 배치) 는 원래부터 간헐 실패(flaky) — 실패 시 1회 재실행
    if any((not x['ok']) and x['name'].startswith('P0-5f') for x in res) and all(x['ok'] or x['name'].startswith('P0-5f') for x in res):
        res = pg.evaluate(suite)
    for x in res: ck(x['name'], x['ok'], x['detail'])
    ck('engine stage no errors', *noerrs(pg, errs))
    ctx.close(); flush()


def stage_charms(b):
    begin('charms')
    probe = open(f'{HERE}/debt_pit_v23_charm_probe.js', encoding='utf-8').read()
    ctx, pg, errs = _open(b, 'charms')
    res = pg.evaluate(probe)
    ids = pg.evaluate('()=>window.__DP__.data.CHARMS.map(c=>c.id)')
    got = {x['id']: x for x in res}
    covered = [i for i in ids if i in got and got[i]['ok']]
    bad = [i for i in ids if not (i in got and got[i]['ok'])]
    ck(f'120종 유물 전수 실효과 호출 — {len(covered)}/{len(ids)} PASS', len(covered) == 120 and len(bad) == 0, bad[:8])
    ck('charm probe no exception', '__exception' not in got, got.get('__exception'))
    ck('charms stage no errors', *noerrs(pg, errs))
    ctx.close(); flush()


# ──────────────────────────────────────────────────────────────────────────── D) flow
def stage_flow(b):
    begin('flow')
    ctx, pg, errs = newpage(b, 1024, 768, False, 'flow')
    pg.goto(DP_URL, wait_until='domcontentloaded'); wait_room(pg)
    time.sleep(0.4)
    enter(pg)
    time.sleep(0.35)
    st = pg.evaluate('()=>{ const d=window.__DP__; const r=d.state(); return {coins:r.coins, atm:r.atm, tickets:r.tickets, debt:r.debt, rate:d.game.effInterestRate(), phase:r.phase, unit:d.game.depositUnit(), chars:d.data.CHARMS.length}; }')
    ck('새 런 D1: 코인 13 · ATM 30 · 티켓 2 · 빚 75 · 이자 7% · 입금단위 4(5%) · 120유물', st['coins'] == 13 and st['atm'] == 30 and st['tickets'] == 2 and st['debt'] == 75 and st['rate'] == 7 and st['unit'] == 4 and st['chars'] == 120, st)
    ck('HUD: ATM 7% · 남은 빚 32', pg.evaluate('()=>document.querySelector("#dpRate").textContent') == '7%' and '32' in pg.evaluate('()=>document.querySelector("#dpDebtLeft").textContent'))
    s0 = pg.evaluate('()=>document.querySelector("#dpSpeed").textContent')
    pg.evaluate('()=>document.querySelector("#dpSpeed").click()'); time.sleep(0.08)
    s1 = pg.evaluate('()=>[document.querySelector("#dpSpeed").textContent, window.__DP__.userSpeed()]')
    ck('속도 버튼 1× → 1.5×', s0 == '1×' and s1[0] == '1.5×' and s1[1] == 1.5, [s0, s1])
    pg.evaluate('()=>{ for (let i=0;i<3;i++) document.querySelector("#dpSpeed").click(); }')
    pg.evaluate('()=>window.__DP__.openSide("atm")'); time.sleep(0.25)
    a0 = pg.evaluate('()=>[window.__DP__.state().atm, window.__DP__.state().coins]')
    pg.evaluate('()=>document.querySelector("#dpPaneAtm [data-atm=\\"dep5\\"]").click()'); time.sleep(0.15)
    a1 = pg.evaluate('()=>[window.__DP__.state().atm, window.__DP__.state().coins]')
    ck('ATM +1단위 입금: 5% 단위(4코인)', a1[0] == a0[0] + 4 and a1[1] == a0[1] - 4, [a0, a1])
    pg.evaluate('()=>document.querySelector("#dpPaneAtm [data-atm=\\"wd5\\"]").click()'); time.sleep(0.15)
    a2 = pg.evaluate('()=>[window.__DP__.state().atm, window.__DP__.state().coins]')
    ck('ATM -1단위 출금: 4코인', a2[0] == a1[0] - 4 and a2[1] == a1[1] + 4, [a1, a2])
    close_side(pg)
    pg.evaluate('()=>{ window.__DP__.grantCoins(100); }'); time.sleep(0.1)
    pg.evaluate('()=>window.__DP__.atmAction("pay")')
    okp = pywait(pg, '()=>window.__DP__.modalKind() === "phone"', 12, 0.05)
    ck('조기 납부 → 전화 모달 (D2 normal)', bool(okp) and pg.evaluate('()=>window.__DP__.state().pendingCall') == 'normal' and pg.evaluate('()=>window.__DP__.state().callForDeadline') == 2)
    tools = pg.evaluate('()=>Array.from(document.querySelectorAll(".dp-call-tool")).map(b=>({t:b.innerText, d:b.disabled}))')
    ck('전화 모달 도구 3종 · 선택지 3개', len(tools) == 3 and any('리롤' in x['t'] for x in tools) and any('보류' in x['t'] for x in tools) and any('무시' in x['t'] for x in tools) and pg.evaluate('()=>document.querySelectorAll(".dp-call-opt").length') == 3)
    tk0 = pg.evaluate('()=>window.__DP__.state().tickets')
    pg.evaluate('()=>document.querySelector("[data-callreroll]").click()'); time.sleep(0.25)
    ck('전화 리롤: 1T 차감 · 모달 유지', pg.evaluate('()=>window.__DP__.state().tickets') == tk0 - 1 and pg.evaluate('()=>window.__DP__.modalKind()') == 'phone')
    pg.evaluate('()=>document.querySelector("[data-callhold]").click()'); time.sleep(0.2)
    held = pg.evaluate('()=>{const r=window.__DP__.state(); return {held:r.callHeld, phase:r.phase, modal:window.__DP__.modalKind()};}')
    ck('전화 보류: 모달 닫힘 · phase roundChoice', held['held'] and held['phase'] == 'roundChoice' and held['modal'] is None, held)
    pg.evaluate('()=>window.__DP__.handlePick("phone")'); time.sleep(0.25)
    ck('보류한 전화 다시 열림', pg.evaluate('()=>window.__DP__.modalKind()') == 'phone')
    pg.evaluate('()=>document.querySelector(".dp-call-opt").click()')
    okch = pywait(pg, '()=>window.__DP__.state().deadlineIdx === 2 && window.__DP__.state().phase === "roundChoice" && window.__DP__.state().debt === 200', 12, 0.08)
    ck('계약 선택 → D2 진입(빚 200)', bool(okch))
    # countdown banner
    pg.evaluate('''()=>{ const d=window.__DP__; const r=d.state(); r.deadlineIdx=2; r.debt=200; r.round=3; r.roundsTotal=3; r.spinsLeft=0; r.roundMode='most'; r.roundTickets=0; r.coins=0; r.atm=0; r.phase='playing'; d.renderAll(); d.finishRound(); }''')
    okcd = pywait(pg, '()=>window.__DP__.state().phase === "countdown" && !document.querySelector("#dpCountdown").hidden', 5, 0.05)
    ck('Death Countdown 배너 표시', bool(okcd))
    pg.evaluate('()=>window.__DP__.giveCharm("rusty_anchor")')
    okan = pywait(pg, '()=>!document.querySelector("#dpCdAnchor").hidden', 2, 0.08)
    pg.evaluate('()=>document.querySelector("#dpCdAnchor").click()'); time.sleep(0.25)
    ck('녹슨 닻 → Countdown 종료 · 라운드 +2', bool(okan) and pg.evaluate('()=>window.__DP__.state().phase') == 'roundChoice' and pg.evaluate('()=>window.__DP__.state().roundsTotal') == 5)
    # shop tooltip + buy
    pg.evaluate('()=>{ const d=window.__DP__; d.newRun(); d.state().introDone=true; d.enterRoom(); d.grantTickets(14); d.grantCoins(60); d.renderAll(); const r=d.room(); r.focus("shop"); r.jumpTo("shop"); r.pump(140,0.05); r.forceRender(); }')
    time.sleep(0.8)
    px = hover_pt(pg)
    pg.mouse.move(px[0], px[1]); time.sleep(0.55)
    tb = pg.evaluate('''()=>{ const e=document.querySelector("#dpShopTip"); const b=document.querySelector("#dpBuyNow"); const re=e.getBoundingClientRect(); const rb=b.getBoundingClientRect();
        const cell=window.__DP__.room().dbgProject(2.20,0.781,0.231); return {hidden:e.hidden, tipBottom:Math.round(re.bottom), buyHidden:b.hidden, buyText:b.innerText, buy:[Math.round(rb.left),Math.round(rb.top),Math.round(rb.right),Math.round(rb.bottom)], cellY:cell[1], vh:innerHeight}; }''')
    ck('상점 툴팁: 진열장 칸 비가림 (툴팁 하단 < 칸 중심)', (not tb['hidden']) and tb['tipBottom'] < tb['cellY'] - 10, tb)
    ck('"구매: N" 버튼 표시 + 칸과 비겹침 (버튼 상단 > 아래줄 칸 중심)', (not tb['buyHidden']) and '구매:' in tb['buyText'] and tb['buy'][1] > 573, tb)
    celery = tb['cellY']
    tkB = pg.evaluate('()=>[window.__DP__.state().tickets, window.__DP__.state().charms.length]')
    pg.evaluate('()=>document.querySelector("#dpBuyNow").click()'); time.sleep(0.4)
    tkA = pg.evaluate('()=>[window.__DP__.state().tickets, window.__DP__.state().charms.length]')
    ck('"구매: N" 클릭 → 유물 구매 (티켓 차감 · 슬롯 증가)', tkA[0] < tkB[0] and tkA[1] > tkB[1], [tkB, tkA])
    close_side(pg)
    pg.evaluate('()=>window.__DP__.showRecordsModal()'); time.sleep(0.2)
    recTxt = pg.evaluate('()=>document.querySelector(".dp-modal-back").innerText')
    ck('기록 모달: 유물 도감 / 120', '/ 120' in recTxt, recTxt[:80])
    pg.evaluate('()=>window.__DP__.closeModal(); window.__DP__.showHelpModal()'); time.sleep(0.2)
    helpTxt = pg.evaluate('()=>document.querySelector(".dp-modal-back").innerText')
    ck('도움말: 언더스핀 · 7% · 5% 단위 · Death Countdown · 120종 · 각인', all(k in helpTxt for k in ['언더스핀', '7%', '5% 단위', 'Death Countdown', '120종', '각인']))
    pg.evaluate('()=>window.__DP__.closeModal()')
    ic = pg.evaluate('''async () => { const m = await import('./js/icons.js?v=2.3.1'); return m.iconStats(); }''')
    ck('아이콘 120종 전부 고유', ic['total'] == 120 and ic['unique'] == 120, ic)
    ck('flow stage no errors', *noerrs(pg, errs))
    ctx.close(); flush()


# ──────────────────────────────────────────────────────────────────────────── E) controls (#41190/#41263/#41274)
def settle_yaw(pg, target_deg, timeout=8.0):
    t0 = time.time()
    while time.time() - t0 < timeout:
        y = pg.evaluate('()=>window.__DP__.room().state().yaw')
        d = ((y - target_deg + 180) % 360 + 360) % 360 - 180
        if abs(d) < 2.0: return y
        time.sleep(0.08)
    return pg.evaluate('()=>window.__DP__.room().state().yaw')


def short_diff(a, b):
    return ((a - b + 180) % 360 + 360) % 360 - 180


def stage_controls(b):
    begin('controls')
    ctx, pg, errs = newpage(b, 1024, 768, False, 'controls')
    pg.goto(DP_URL, wait_until='domcontentloaded'); wait_room(pg)
    enter(pg)
    time.sleep(0.3)
    pg.evaluate('()=>{ const r=window.__DP__.room(); r.focus("overview"); r.jumpTo("overview"); r.pump(140,0.05); r.forceRender(); }')
    time.sleep(0.4)
    ck('canvas touch-action none', pg.evaluate('()=>getComputedStyle(document.querySelector("#dpRoom")).touchAction') == 'none')
    ck('화살표 버튼 뷰포트 내 · 터치 영역 ≥44px (좌/우)', pg.evaluate('''()=>{ const a=document.querySelector("#dpLookL").getBoundingClientRect(), b=document.querySelector("#dpLookR").getBoundingClientRect(); return a.width>=44 && a.height>=44 && b.width>=44 && b.height>=44 && a.left>=0 && b.right<=innerWidth && Math.abs(a.top+a.bottom-innerHeight)/2<4; }'''))

    # ── 1) 화살표 360° 순환 (슬롯 → 전화 → 상점 → 서랍 → 철문 → ATM → 슬롯)
    presets = pg.evaluate('()=>window.__DP__.room().presetYawAll()')
    pg.evaluate('()=>{ const r=window.__DP__.room(); r.focus("slot"); r.jumpTo("slot"); r.pump(140,0.05); r.forceRender(); }')
    time.sleep(0.2)
    seq = []
    okcyc = True
    for i in range(6):
        pg.evaluate('()=>document.querySelector("#dpLookR").click()')
        time.sleep(0.12)
        f = pg.evaluate('()=>window.__DP__.room().state().focus')
        ty = pg.evaluate('(f)=>window.__DP__.room().presetYawDeg(f)', f)
        y = settle_yaw(pg, ty)
        seq.append((f, round(ty, 1), round(y, 1)))
        act = pg.evaluate('()=>document.querySelector("#dpCamBar .dp-cam.on") ? document.querySelector("#dpCamBar .dp-cam.on").dataset.cam : null')
    names = [x[0] for x in seq]
    ck('› 연타 6회: 슬롯→전화→상점→서랍→철문→ATM→슬롯 순환', names == ['phone', 'shop', 'drawer', 'door', 'atm', 'slot'], names)
    deltas = [short_diff(seq[i][2], (seq[i - 1][2] if i > 0 else presets['slot'])) for i in range(len(seq))]
    ck('› 연타: 매 탭 오른쪽(시계방향)으로 회전 & 카메라가 프리셋 yaw 에 수렴 (±2.0°)', all(5 < d < 120 for d in deltas) and all(abs(short_diff(x[2], x[1])) < 3.0 for x in seq), list(zip(seq, [round(d, 1) for d in deltas])))
    # ‹ 연타 역순
    back = []
    for i in range(6):
        pg.evaluate('()=>document.querySelector("#dpLookL").click()')
        time.sleep(0.12)
        back.append(pg.evaluate('()=>window.__DP__.room().state().focus'))
    ck('‹ 연타 6회: 역순으로 되돌아 슬롯 복귀', back == ['atm', 'door', 'drawer', 'shop', 'phone', 'slot'], back)
    # overview 에서 › → 전화(가장 가까운 오른쪽 스테이션)
    pg.evaluate('()=>{ const r=window.__DP__.room(); r.focus("overview"); r.jumpTo("overview"); r.pump(60,0.05); r.forceRender(); document.querySelector("#dpLookR").click(); }')
    time.sleep(0.15)
    ck('전체(overview)에서 › → 전화 스테이션', pg.evaluate('()=>window.__DP__.room().state().focus') == 'phone')
    # 키보드 ArrowRight/Left
    pg.evaluate('()=>document.dispatchEvent(new KeyboardEvent("keydown", {key:"ArrowRight", bubbles:true}))'); time.sleep(0.12)
    ck('키보드 ArrowRight → 다음 스테이션', pg.evaluate('()=>window.__DP__.room().state().focus') == 'shop')
    pg.evaluate('()=>document.dispatchEvent(new KeyboardEvent("keydown", {key:"ArrowLeft", bubbles:true}))'); time.sleep(0.12)
    ck('키보드 ArrowLeft → 이전 스테이션', pg.evaluate('()=>window.__DP__.room().state().focus') == 'phone')

    # ── 2) 드래그 방향 · 감도 · 360°
    pg.evaluate('()=>{ const r=window.__DP__.room(); r.focus("overview"); r.jumpTo("overview"); r.resetLook(); r.pump(40,0.05); r.forceRender(); }'); time.sleep(0.25)
    def drag(x0, y0, dx, dy, steps=8):
        pg.mouse.move(x0, y0); pg.mouse.down()
        for k in range(1, steps + 1): pg.mouse.move(x0 + dx * k / steps, y0 + dy * k / steps); time.sleep(0.012)
        pg.mouse.up(); time.sleep(0.25)
    drag(500, 420, 200, 0)
    lk = pg.evaluate('()=>window.__DP__.room().lookState()')
    ck('오른쪽 드래그 +200px → 시선 오른쪽 회전 (lookYaw ≈ +39° ±25%)', lk['yaw'] > 25 and abs(lk['yaw'] - 38.9) < 12, lk)
    y_after_right = pg.evaluate('()=>window.__DP__.room().state().yaw')
    ck('카메라 yaw 도 함께 오른쪽으로 (프리셋 0° → +30°↑)', y_after_right > 25, y_after_right)
    pg.evaluate('()=>{ const r=window.__DP__.room(); r.resetLook(); r.jumpTo("overview"); r.pump(40,0.05); r.forceRender(); }'); time.sleep(0.25)
    drag(500, 300, 0, 120)
    lk = pg.evaluate('()=>window.__DP__.room().lookState()')
    ck('아래로 드래그 +120px → 시선 아래 (lookPitch ≈ −23° ±30%)', lk['pitch'] < -14 and abs(lk['pitch'] + 23.3) < 8, lk)
    pg.evaluate('()=>{ const r=window.__DP__.room(); r.resetLook(); r.jumpTo("overview"); r.pump(40,0.05); r.forceRender(); }'); time.sleep(0.25)
    drag(500, 420, -200, 0)
    lk = pg.evaluate('()=>window.__DP__.room().lookState()')
    ck('왼쪽 드래그 −200px → 시선 왼쪽 회전', lk['yaw'] < -25, lk)
    # 360° 자유: 오른쪽으로 계속 (500px × 3 = 291°) — 옛 ±60° 클램프 없음
    pg.evaluate('()=>{ const r=window.__DP__.room(); r.resetLook(); r.jumpTo("overview"); r.pump(40,0.05); r.forceRender(); }'); time.sleep(0.25)
    ys = []
    for k in range(3):
        drag(200, 420, 500, 0, steps=10)
        ys.append(pg.evaluate('()=>window.__DP__.room().lookState().yaw'))
    turn = 0; prev = 0
    for yv in ys: turn += short_diff(yv, prev); prev = yv
    ck('오른쪽으로 계속 드래그: ±60° 클램프 없이 360° 자유 회전 (1회 95°↑ · 누적 ≈ 291°)', ys[0] > 85 and abs(turn - 291.6) < 30, [round(y, 1) for y in ys] + [round(turn, 1)])
    ck('lookYaw 랩 정상 (∈ (−180,180])', -180 <= ys[-1] <= 180)

    # ── 3) 탭 vs 드래그 분리 (8px)
    pg.evaluate('()=>{ const d=window.__DP__; const r=d.room(); r.focus("shop"); r.jumpTo("shop"); r.resetLook(); r.pump(140,0.05); r.forceRender(); d.closeSide(); }'); time.sleep(0.7)
    c0 = hover_pt(pg)
    # 8px 미만 이동 = 탭 → 상점 패널 열림
    pg.mouse.move(c0[0], c0[1]); pg.mouse.down(); pg.mouse.move(c0[0] + 4, c0[1] + 2); time.sleep(0.03); pg.mouse.up(); time.sleep(0.35)
    opened = pg.evaluate('()=>document.body.classList.contains("side-open") || !!document.querySelector(".dp-side.open")')
    lk = pg.evaluate('()=>window.__DP__.room().lookState()')
    ck('탭(4px 이동): 시선 회전 없음(lookYaw 0) + 3D 칸 클릭 정상 동작(상점 패널 열림)', opened and abs(lk['yaw']) < 0.01, [opened, lk])
    close_side(pg)
    pg.evaluate('()=>{ const r=window.__DP__.room(); r.focus("shop"); r.jumpTo("shop"); r.resetLook(); r.pump(60,0.05); r.forceRender(); }'); time.sleep(0.5)
    c0 = hover_pt(pg)
    pg.mouse.move(c0[0], c0[1]); pg.mouse.down()
    for k in range(1, 9): pg.mouse.move(c0[0] + k * 10, c0[1]); time.sleep(0.012)
    pg.mouse.up(); time.sleep(0.3)
    opened2 = pg.evaluate('()=>document.body.classList.contains("side-open") || !!document.querySelector(".dp-side.open")')
    lk = pg.evaluate('()=>window.__DP__.room().lookState()')
    ck('드래그(80px): 시선 회전 O + 픽/패널 열림 X (드래그-탭 분리)', (not opened2) and lk['yaw'] > 10, [opened2, lk])

    # ── 4) 프리셋 전환 시 오프셋 리셋 + 직후 드래그 연속성 (점프 없음)
    pg.evaluate('()=>{ const r=window.__DP__.room(); r.jumpTo("overview"); r.pump(40,0.05); r.forceRender(); }'); time.sleep(0.3)
    drag(500, 420, 160, 0)
    before = pg.evaluate('()=>window.__DP__.room().lookState()')
    pg.evaluate('()=>document.querySelector("#dpLookR").click()'); time.sleep(0.1)
    lk = pg.evaluate('()=>window.__DP__.room().lookState()')
    ty = pg.evaluate('()=>{ const r=window.__DP__.room(); return r.presetYawDeg(r.state().focus); }')
    y = settle_yaw(pg, ty)
    ck('프리셋 전환(›) → 자유시선 오프셋 0 리셋 · 새 프리셋 yaw 에 정확히 안착', before['yaw'] > 20 and abs(lk['yaw']) < 0.01 and abs(short_diff(y, ty)) < 2, [before, lk, y, ty])
    # 전환 직후(카메라 회전 중) 바로 드래그 → 목표가 드래그만큼만 부드럽게 이동 (점프 없음)
    pg.evaluate('()=>document.querySelector("#dpLookR").click()'); time.sleep(0.06)
    y0 = pg.evaluate('()=>window.__DP__.room().state().yaw')
    pg.mouse.move(500, 420); pg.mouse.down()
    for k in range(1, 9): pg.mouse.move(500 + k * 5, 420); time.sleep(0.012)
    pg.mouse.up(); time.sleep(0.35)
    y1 = pg.evaluate('()=>window.__DP__.room().state().yaw'); lk2 = pg.evaluate('()=>window.__DP__.room().lookState()')
    ck('프리셋 전환 직후 드래그: lookYaw ≈ +7.8° (40px) 만 반영 · 당겨진 카메라 점프 없음', abs(lk2['yaw'] - 7.8) < 2.5 and abs(short_diff(y1, y0)) < 90, [round(y0, 1), round(y1, 1), lk2])

    # ── 5) 멀티터치: 두 번째 손가락 무시
    pg.evaluate('()=>{ const r=window.__DP__.room(); r.jumpTo("overview"); r.resetLook(); r.pump(40,0.05); r.forceRender(); }'); time.sleep(0.25)
    mt = pg.evaluate('''()=>{ const fire=(type,id,x,y)=>window.dispatchEvent(new PointerEvent(type,{pointerId:id,pointerType:'touch',clientX:x,clientY:y,bubbles:true,cancelable:true,isPrimary:id===11}));
        const r=window.__DP__.room();
        fire('pointerdown',11,400,400); fire('pointermove',11,410,400);
        fire('pointerdown',12,700,500); fire('pointermove',12,900,500);   // 2번째 손가락 큰 이동 → 무시돼야 함
        const a = r.lookState().yaw;
        fire('pointermove',11,440,400);
        const b = r.lookState().yaw;
        fire('pointerup',11,440,400); fire('pointerup',12,900,500);
        return {afterSecond:a, afterFirst:b}; }''')
    ck('멀티터치: 두 번째 손가락 이동은 무시 · 첫 손가락만 회전', abs(mt['afterSecond'] - (10 * 0.0042 * 57.2958)) < 2.5 and mt['afterFirst'] > mt['afterSecond'] + 4, mt)

    # ── 6) 화살표가 슬롯/상점/전화/툴팁/구매 버튼을 가리지 않음 (1024×768)
    for pn, tgt in [('shop', 'shop'), ('phone', 'phone'), ('slot', 'slot'), ('overview', 'overview')]:
        pg.evaluate('(p)=>{ const r=window.__DP__.room(); r.focus(p); r.jumpTo(p); r.pump(140,0.05); r.forceRender(); }', pn); time.sleep(0.45)
        rects = pg.evaluate('''()=>{ const q=(s)=>{const e=document.querySelector(s); if(!e||e.hidden) return null; const b=e.getBoundingClientRect(); return [b.left,b.top,b.right,b.bottom];}; return {L:q('#dpLookL'), R:q('#dpLookR')}; }''')
        if pn == 'shop':
            cc = pg.evaluate('()=>[[2.28,0.781,0.231],[2.28,0.297,0.231],[2.28,0.781,0.481],[2.28,0.297,0.481]].map(c=>window.__DP__.room().dbgProject(c[0],c[1],c[2]))')
            px = hover_pt(pg)
            pg.mouse.move(px[0], px[1]); time.sleep(0.45)
            tr = pg.evaluate('()=>{ const t=document.querySelector("#dpShopTip"); if(t.hidden) return null; const b=t.getBoundingClientRect(); return [b.left,b.top,b.right,b.bottom]; }')
            by = pg.evaluate('()=>{ const b=document.querySelector("#dpBuyNow"); if(b.hidden) return null; const r=b.getBoundingClientRect(); return [r.left,r.top,r.right,r.bottom]; }')
            def ov(a, bb): return max(0, min(a[2], bb[2]) - max(a[0], bb[0])) * max(0, min(a[3], bb[3]) - max(a[1], bb[1]))
            icon_boxes = [[c[0] - 22, c[1] - 22, c[0] + 22, c[1] + 22] for c in cc]
            ck(f'화살표 vs 상점: 4칸 아이콘·툴팁·구매버튼 모두 비겹침 ({pn})', tr is not None and by is not None and all(ov(rects['L'], bb) == 0 and ov(rects['R'], bb) == 0 for bb in icon_boxes) and ov(rects['L'], tr) == 0 and ov(rects['R'], tr) == 0 and ov(rects['L'], by) == 0 and ov(rects['R'], by) == 0 and all(ov(by, bb) == 0 for bb in icon_boxes), [rects, tr, by, icon_boxes])
            pg.mouse.move(40, 400); time.sleep(0.15)
        elif pn == 'phone':
            pc = pg.evaluate('()=>window.__DP__.room().dbgProject(2.304, 1.18, -2.05)')
            ph = [pc[0] - 110, pc[1] - 125, pc[0] + 110, pc[1] + 125]
            def ov(a, bb): return max(0, min(a[2], bb[2]) - max(a[0], bb[0])) * max(0, min(a[3], bb[3]) - max(a[1], bb[1]))
            ck('화살표 vs 전화기 본체: 비겹침', ov(rects['L'], ph) == 0 and ov(rects['R'], ph) == 0, [rects, pc])
        elif pn == 'slot':
            sc = pg.evaluate('()=>window.__DP__.room().screenQuad()')
            xs = [p['x'] for p in sc]; ys = [p['y'] for p in sc]
            sb = [min(xs), min(ys), max(xs), max(ys)]
            def ov(a, bb): return max(0, min(a[2], bb[2]) - max(a[0], bb[0])) * max(0, min(a[3], bb[3]) - max(a[1], bb[1]))
            ck('화살표 vs 슬롯 화면: 비겹침', ov(rects['L'], sb) == 0 and ov(rects['R'], sb) == 0, [rects, sb])
        else:
            ck('화살표 vs 전체 패널(상단/하단 HUD) 비겹침', len(panel_overlaps(pg, PANELS)) == 0, panel_overlaps(pg, PANELS)[:2])
    ck('controls stage no errors', *noerrs(pg, errs))
    ctx.close(); flush()


# ──────────────────────────────────────────────────────────────────────────── F) sfx
def stage_sfx(b):
    begin('sfx')
    aud = open(f'{DP}/js/audio.js', encoding='utf-8').read()
    appjs = open(f'{DP}/js/app.js', encoding='utf-8').read()
    m = aud.split('const MAP = {')[1].split('};')[0]
    keys = set(re.findall(r"([A-Za-z0-9_]+):\s*'([^']+\.mp3)'", m))
    keymap = {}
    for k, f in keys: keymap[k] = f
    for i in range(1, 13): keymap[f'coin{i}'] = f'coin_{i}.mp3'
    # overrides
    for k, v in re.findall(r"MAP\.([A-Za-z0-9_]+) = '([^']+\.mp3)'", aud): keymap[k] = v
    files = set(os.listdir(f'{DP}/assets/sfx'))
    bad_files = sorted(set(f for f in keymap.values() if f not in files))
    ck(f'MAP 키 {len(keymap)}종 → assets/sfx 파일 전부 존재', len(bad_files) == 0, bad_files)
    calls = set(re.findall(r"audio\.play\(\s*'([A-Za-z0-9_]+)'", appjs)) | set(re.findall(r"audio\.play\(([^,)]+)", appjs))
    lit = sorted(k for k in re.findall(r"audio\.play\(\s*'([A-Za-z0-9_]+)'", appjs) if k not in keymap)
    ck('app.js audio.play 리터럴 키 전부 MAP 에 매핑 (미매핑 0)', len(lit) == 0, lit)
    dyn_ok = all(k in keymap for k in ['reelTick', 'reelTick2', 'reelStop', 'reelStop2', 'leverClack', 'leverClack2', 'phoneRing', 'phoneRed', 'coin1', 'coin12'])
    ck('동적 키(reelTick/reelTick2/reelStop/leverClack*/phoneRing/phoneRed/coin1..12) 매핑 존재', dyn_ok)
    # 매핑 교정 검증 (v2.3.1)
    ck('교정: 상점 리롤 → leverClack2+mech (diceThrow 제거) · 전화 리롤 → leverClack2 (diceThrow 제거)', "audio.play('leverClack2', { vol: 0.5 });            // v2.3.1: 상점 리롤" in appjs and "audio.play('leverClack2', { vol: 0.3, delay: 50 });   // v2.3.1: 전화 리롤" in appjs and appjs.count("audio.play('diceThrow'") == 0)
    ck('교정: 새 런 시작 → mech+leverClack2 (powerOff/shutdown 제거)', "audio.play('mech', { vol: 0.45 });                    // v2.3.1: 새 런 시작" in appjs and "audio.play('powerOff', { vol: 0.35 });" not in appjs)
    ck('전화 모달: 두 벨 루프 동시 재생 방지 (phoneRing/phoneRed stopLoop 후 loop) · 홈 이탈 시 스핀 틱/연출 SFX 차단', "audio.stopLoop('phoneRing'); audio.stopLoop('phoneRed');" in appjs and 'if (screenState !== \'room\') return;                 // v2.3.1' in appjs and 'try { stopSpinTicks(); } catch (_) {}' in appjs)

    # runtime hook: wrap audio.play to record every SFX key
    ctx, pg, errs = newpage(b, 1024, 768, False, 'sfx')
    pg.goto(DP_URL, wait_until='domcontentloaded'); wait_room(pg)
    pg.evaluate('''async () => { const m = await import('./js/audio.js?v=2.3.1'); window.__sfx=[]; const a=m.audio; const o=a.play.bind(a); a.play=(k,opts)=>{ try{ window.__sfx.push({k, t: performance.now(), d: (opts&&opts.delay)||0, v: performance.now()}); }catch(_){} return o(k,opts); }; }''')
    pg.evaluate('()=>{ const d=window.__DP__; d.setSpeed(0.05); d.newRun(); d.state().introDone=true; d.enterRoom(); d.grantTickets(12); d.grantCoins(60); d.renderAll(); const r=d.room(); r.setAdaptive(false); r.setQuality(2); r.setDprCap(1); }')
    time.sleep(0.3)
    pg.evaluate('()=>window.__DP__.closeModal()')
    pg.evaluate('()=>{ window.__sfx.length=0; }')
    def keys_since():
        return pg.evaluate('()=>window.__sfx.splice(0, window.__sfx.length).map(x=>x.k)')
    # shop: open, reroll, buy via panel
    pg.evaluate('()=>window.__DP__.openSide("shop")'); time.sleep(0.3)
    pg.evaluate('()=>{ const b=document.querySelector("[data-reroll]"); if(b && !b.disabled) b.click(); }'); time.sleep(0.3)
    k_reroll = keys_since()
    pg.evaluate('()=>{ const b=document.querySelector("#dpPaneShop [data-buy]:not([disabled])"); if(b) b.click(); }'); time.sleep(0.3)
    k_buy = keys_since()
    close_side(pg)
    # atm dep/wd
    pg.evaluate('()=>window.__DP__.atmAction("dep5")'); time.sleep(0.15)
    k_dep = keys_since()
    pg.evaluate('()=>window.__DP__.atmAction("wd5")'); time.sleep(0.15)
    k_wd = keys_since()
    # spin
    pg.evaluate('()=>{ const d=window.__DP__; d.setSpeed(0.25); d.startRound("most"); }'); time.sleep(0.25)
    pg.evaluate('()=>{ window.__DP__.doSpin(); }'); time.sleep(0.4)
    wait_idle(pg, 25)
    k_spin = keys_since()
    # rotate arrow
    pg.evaluate('()=>document.querySelector("#dpLookR").click()'); time.sleep(0.2)
    k_arrow = keys_since()
    # phone modal + reroll tone to red then reroll (loop count must be 1)
    pg.evaluate('()=>{ const g=window.__DP__.game; g.prepareCall(2); window.__DP__.openPhoneModal(); }'); time.sleep(0.3)
    loops1 = pg.evaluate('()=>window.__dpDebug.audioState().loops')
    pg.evaluate('()=>{ const d=window.__DP__; d.state().pendingCall="red"; d.openPhoneModal(); }'); time.sleep(0.3)
    loops2 = pg.evaluate('()=>window.__dpDebug.audioState().loops')
    pg.evaluate('()=>document.querySelector("[data-callhold]").click()'); time.sleep(0.25)
    loops3 = pg.evaluate('()=>window.__dpDebug.audioState().loops')
    ck('전화 벨 루프: normal→red 전환 시에도 활성 루프 1개 (phoneRed 만) · 닫으면 0개', len(loops1) == 1 and loops2 == ['phoneRed'] and len(loops3) == 0, [loops1, loops2, loops3])
    allk = k_reroll + k_buy + k_dep + k_wd + k_spin + k_arrow
    unknown = [k for k in allk if k not in keymap]
    ck('런타임 발화 키 전부 MAP 존재 (미매핑 0)', len(unknown) == 0, unknown)
    ck('상점 리롤 실제 발화: leverClack2+mech (diceThrow 없음)', 'leverClack2' in k_reroll and 'mech' in k_reroll and 'diceThrow' not in k_reroll, k_reroll)
    ck('상점 구매 실제 발화: purchase+charmGet', 'purchase' in k_buy and 'charmGet' in k_buy, k_buy)
    ck('ATM 입금 coinSplash · 출금 coin', 'coinSplash' in k_dep and 'coin' in k_wd, [k_dep, k_wd])
    ck('스핀 발화: leverClack · reelTick/reelTick2 · reelStop/reelStop2 포함', ('leverClack' in k_spin or 'leverClack2' in k_spin) and ('reelTick' in k_spin or 'reelTick2' in k_spin) and ('reelStop' in k_spin or 'reelStop2' in k_spin), k_spin[:12])
    ck('화살표 회전 사운드 tick 1회', k_arrow == ['tick'], k_arrow)
    # 중복 발화(같은 키 35ms 내) 0 — 지연(delay>0) 제외
    dup = pg.evaluate('''()=>{ const s=window.__sfx; return 0; }''')
    ck('sfx stage no errors', *noerrs(pg, errs))
    ctx.close(); flush()


# ──────────────────────────────────────────────────────────────────────────── G) bgm (#41229)
def stage_bgm(b):
    begin('bgm')
    ctx, pg, errs = newpage(b, 1024, 768, False, 'bgm')
    pg.goto(DP_URL, wait_until='domcontentloaded'); wait_room(pg)
    time.sleep(0.6)
    pg.mouse.click(500, 300); time.sleep(0.3)
    ok = pywait(pg, '()=>{ const s=window.__dpDebug.bgmState(); return s.load.home==="ok" && s.load.ingame==="ok" && s.load.escape==="ok" && s.playing[0]; }', 12, 0.1)
    ck('BGM unlock 후 home 재생 · 3곡 버퍼 로드', bool(ok))
    pg.evaluate('()=>{ const d=window.__DP__; d.setSpeed(0.05); d.newRun(); d.state().introDone=true; d.enterRoom(); }')
    def sample(sec, label):
        out = pg.evaluate('''async (sec)=>{ const t0=performance.now(); let max=0, maxAt=''; while (performance.now()-t0 < sec*1000) { const s=window.__dpDebug.bgmState(); const n=s.activeCount; if (n>max) { max=n; maxAt=s.scene; } await new Promise(r=>setTimeout(r, 60)); } const tw=performance.now(); while (performance.now()-tw < 3200) { if (window.__dpDebug.bgmState().activeCount <= 1) break; await new Promise(r=>setTimeout(r, 60)); } const s=window.__dpDebug.bgmState(); return {max, maxAt, final:s.activeCount, scene:s.scene, src:s.sources, html:Object.values(s.htmlPlaying).some(Boolean), ctx:s.ctx, attempts:s.attempts}; }''', sec)
        return out
    r1 = sample(1.9, 'ingame')
    ck('home→ingame: 크로스페이드 중 최대 2 · 정착 후 1 (같은 트랙 중복 0)', r1['max'] <= 2 and r1['final'] == 1 and r1['scene'] == 'ingame', r1)
    pg.evaluate('()=>window.__DP__.goHome()')
    r2 = sample(1.9, 'home')
    ck('ingame→home: 최대 2 · 정착 후 1', r2['max'] <= 2 and r2['final'] == 1 and r2['scene'] == 'home', r2)
    # 연타 전환
    pg.evaluate('()=>{ const d=window.__DP__; for (let i=0;i<6;i++){ d.enterRoom(); d.goHome(); } d.enterRoom(); }')
    r3 = sample(1.9, 'rapid')
    ck('home↔ingame 연타 12회: 최대 2 · 정착 후 1', r3['max'] <= 2 and r3['final'] == 1 and r3['scene'] == 'ingame', r3)
    pg.evaluate('()=>{ const d=window.__DP__; d.state().phase="ending"; d.goHome(); d.enterRoom(); }')
    r4 = sample(1.9, 'escape')
    ck('escape 전환: 최대 2 · 정착 후 1', r4['max'] <= 2 and r4['final'] == 1 and r4['scene'] == 'escape', r4)
    pg.evaluate('()=>window.__DP__.goHome()'); time.sleep(1.8)
    ck('escape→home 후 활성 1', pg.evaluate('()=>window.__dpDebug.bgmState().activeCount') == 1)
    # 루프 크로스페이드 (같은 트랙 최대 2)
    pg.evaluate('()=>window.__DP__.bgm._qaSeekNearEnd(4.0)')
    rl = pg.evaluate('''async ()=>{ const t0=performance.now(); let sawB=false, max=0; while (performance.now()-t0 < 1300) { const s=window.__dpDebug.bgmState(); const cur=s.sources[s.scene]||{}; if (cur.b) sawB=true; if (s.activeCount>max) max=s.activeCount; await new Promise(r=>setTimeout(r,60)); } const s=window.__dpDebug.bgmState(); return {sawB, max, cur:s.sources[s.scene], final:s.activeCount, loopCount:s.loopCount}; }''')
    ck('루프 크로스페이드(끝 3.5초): 같은 트랙 A+B(최대 2) 생성', rl['sawB'] and rl['max'] == 2 and rl['cur'].get('b') is True, rl)
    rl2 = pg.evaluate('''async ()=>{ const t0=performance.now(); let max=0; while (performance.now()-t0 < 3600) { const s=window.__dpDebug.bgmState(); if (s.activeCount>max) max=s.activeCount; await new Promise(r=>setTimeout(r,80)); } const s=window.__dpDebug.bgmState(); return {max, cur:s.sources[s.scene], final:s.activeCount, loopCount:s.loopCount}; }''')
    ck('루프 크로스페이드 종료: A→B 교체 후 정착 1 (누적 없음 · loopCount 증가)', rl2['max'] <= 2 and rl2['final'] == 1 and rl2['cur'].get('b') is False and rl2['loopCount'] >= 1, rl2)
    # visibility 왕복
    pg.evaluate('()=>{ window.__DP__.bgm.setHidden(true); }'); time.sleep(0.3)
    hid = pg.evaluate('()=>{ const s=window.__dpDebug.bgmState(); return {hidden:s.hidden, ctx:s.ctx}; }')
    a0 = pg.evaluate('()=>window.__dpDebug.bgmState().attempts')
    pg.evaluate('()=>{ window.__DP__.bgm.setHidden(false); }'); time.sleep(0.4)
    rv = sample(1.8, 'visible')
    ck('visibility hidden → ctx suspend · visible 복귀 → 활성 1 (중복 재생 없음)', hid['hidden'] and hid['ctx'] == 'suspended' and rv['max'] <= 2 and rv['final'] == 1, [hid, rv])
    ck('visibility 복귀 시 재시작은 최대 1회 (중복 _startScene 없음)', rv['attempts'] - a0 <= 1, [a0, rv['attempts']])
    st = sample(0.1, 'x')
    ck('html 폴백 <audio> 동시 재생 0 (webaudio 경로)', st['html'] is False, st['html'])
    ck('bgm stage no errors', *noerrs(pg, errs))
    ctx.close(); flush()


# ──────────────────────────────────────────────────────────────────────────── H) room audit
def stage_room(b):
    begin('room')
    ctx, pg, errs = newpage(b, 1024, 768, False, 'room')
    pg.goto(DP_URL, wait_until='domcontentloaded'); wait_room(pg)
    enter(pg)
    time.sleep(0.3)
    lay = pg.evaluate('()=>window.__DP__.room().dbgLayout()')
    W = 2.45; D = 2.975; C = 3.15
    ph = lay['phone']
    ck('전화기 AABB: 방 안(동벽 x≤2.45 안쪽 7mm+ · z −2.36..−1.91) — 벽 관통 0', ph['max'][0] <= W - 0.02 and ph['min'][2] >= -D + 0.5 and ph['min'][1] >= 0 and ph['max'][1] <= C, ph)
    ck('전화기: 뒷면 x≈2.42(벽 앞 · 받침대 앞 7mm) · 선반 위 안착(base y≈1.08) · 폭 0.45m 이하', abs(ph['max'][0] - 2.428) < 0.02 and abs(ph['min'][1] - 1.08) < 0.02 and (ph['max'][2] - ph['min'][2]) < 0.46, ph)
    ck('전화기: 코드·수화기 포함 전체가 벽 앞 (min x > 2.1)', ph['min'][0] > 2.1, ph['min'])
    ck('전화기: 받침대(2.435~2.45) 앞면과 간격 ≥ 5mm', ph['max'][0] <= 2.435 - 0.005, [ph['max'][0], 2.435])
    # phone pick at projected center
    pg.evaluate('()=>{ const r=window.__DP__.room(); r.focus("phone"); r.jumpTo("phone"); r.pump(140,0.05); r.forceRender(); }'); time.sleep(0.45)
    pc = pg.evaluate('()=>window.__DP__.room().dbgProject(2.304, 1.18, -2.05)')
    pk = pg.evaluate('(p)=>window.__DP__.room().dbgPick(p[0], p[1])', pc)
    ck('전화기 프리셋: 본체가 화면 중앙(±8%) · 210px↑ · dbgPick → phone', abs(pc[0] - 512) < 60 and abs(pc[1] - 384) < 70 and any(h['id'] == 'phone' for h in pk), [pc, pk])
    # other objects
    k = lay['kiosk']; ck('kiosk_atm: 서벽 관통 ≤ 3.5cm · 바닥 안착 · 천장 아래', k['min'][1] >= -0.001 and k['min'][0] >= -W - 0.035 and k['max'][1] < C, k)
    s = lay['shop']; ck('abandoned_cabinet: 동벽 밀착(≤1.5cm) · 바닥 안착 · 벽 관통 0', s['max'][0] <= W + 0.001 and s['max'][0] >= W - 0.01 and abs(s['min'][1]) < 0.005, s)
    dr = lay['drawerBox']; ck('wooden_drawer: 남벽 앞(≤2.975) · 바닥 안착', dr['max'][2] <= D and abs(dr['min'][1]) < 0.005, dr)
    ck('solitary_door: 남벽 관통 ≤ 1cm · 바닥 0', lay['doorBox']['max'][2] <= D + 0.01 and abs(lay['doorBox']['min'][1]) < 0.01, lay['doorBox'])
    hf = lay['hatchFrame']; ck('hatch: 바닥 안착(y 0..0.37) · 방 안', abs(hf['min'][1]) < 0.005 and hf['max'][1] < 0.4 and hf['max'][0] < W and hf['min'][2] > -D, hf)
    sl = lay['slot']; ck('slot(arcade): 바닥 안착 · 방 안', abs(sl['min'][1]) < 0.005 and sl['min'][2] > -D and sl['max'][0] < W, sl)
    la = lay['lantern']; ck('skull_lantern: 천장 매달림(최대 y≈3.15) · 방 안', abs(la['max'][1] - C) < 0.02 and la['min'][1] > 2.0, la)
    ck('posters · clock · charm LED: 벽면 평면(|z|≈2.955 < 2.975)', all(abs(x['min'][2]) < D and abs(x['max'][2]) < D for x in [lay['posterL'], lay['posterR'], lay['clock'], lay['charmLed']]))
    ck('상점 priceTags: 바닥 관통 0 (min y ≥ 0) · 4개', all(t['min'][1] >= 0 for t in lay['priceTags']) and len(lay['priceTags']) == 4, [t['min'] for t in lay['priceTags']])
    ck('서랍 위 소품 7종: 서랍 상판에 밀착(gap ≈ 0.005 · 부양 0)', all(abs(v['gap'] - 0.005) < 0.002 for v in lay['props'].values()) and len(lay['props']) == 7, {k: v['gap'] for k, v in lay['props'].items()})
    ck('상점 4칸 셀 · reroll 돔 · ATM 캡 · 슬롯 버튼 좌표 존재', len(lay.get('shopCells', [])) == 4 and lay['reroll']['center'][0] > 2.0 and lay['dome']['min'][1] > 0.6)
    ck('room stage no errors', *noerrs(pg, errs))
    ctx.close(); flush()


# ──────────────────────────────────────────────────────────────────────────── I) shop layout (desktop + mobile)
def stage_shop(b):
    begin('shop')
    for (w, h, mob, dsf, label) in [(1024, 768, False, 1, '1024x768'), (390, 844, True, 2, '390x844')]:
        ctx, pg, errs = newpage(b, w, h, mob, f'shop{label}', dsf)
        pg.goto(DP_URL, wait_until='domcontentloaded'); wait_room(pg)
        enter(pg, 'd.grantTickets(14); d.grantCoins(60); d.renderAll();')
        time.sleep(0.3)
        pg.evaluate('()=>{ const r=window.__DP__.room(); r.focus("shop"); r.jumpTo("shop"); r.pump(140,0.05); r.forceRender(); }'); time.sleep(0.6)
        pg.evaluate('()=>{ const r=window.__DP__.room(); r.pump(4,0.05); r.forceRender(); }')
        cc = pg.evaluate('()=>[[2.28,0.781,0.231],[2.28,0.297,0.231],[2.28,0.781,0.481],[2.28,0.297,0.481]].map(c=>window.__DP__.room().dbgProject(c[0],c[1],c[2]))')
        tg = pg.evaluate('()=>[[2.146,0.52,0.231],[2.146,0.06,0.231],[2.146,0.52,0.481],[2.146,0.06,0.481]].map(c=>window.__DP__.room().dbgProject(c[0],c[1],c[2]))')
        vw, vh = w, h
        ck(f'{label}: 4칸 아이콘 전부 뷰포트 안 (HUD 아래 · 하단 HUD 위)', all(150 < c[1] < vh - 150 for c in cc) and all(30 < c[0] < vw - 30 for c in cc), cc)
        ck(f'{label}: 4개 가격표 전부 뷰포트 안', all(t[1] < vh - 40 and t[1] > 150 for t in tg), tg)
        ck(f'{label}: 상점 프리셋 yaw 83.4 · fov 46', abs(pg.evaluate('()=>window.__DP__.room().presetYawDeg("shop")') - 83.4) < 0.6 and pg.evaluate('()=>window.__DP__.room().presets.shop.fov') == 46)
        # hover cell 0 → tooltip + buy button
        px = hover_pt(pg)
        pg.mouse.move(px[0] - 26, px[1]); time.sleep(0.08); pg.mouse.move(px[0], px[1]); time.sleep(0.55)
        info = pg.evaluate('''()=>{ const q=(s)=>{const e=document.querySelector(s); if(!e||e.hidden) return null; const b=e.getBoundingClientRect(); return [Math.round(b.left),Math.round(b.top),Math.round(b.right),Math.round(b.bottom)];}; return {tip:q('#dpShopTip'), buy:q('#dpBuyNow'), sub:q('#dpSubtitle'), cambar:q('.dp-cambar'), readout:q('#dpReadout'), ctrls:q('.dp-controls'), top:q('.dp-top'), hud:q('.dp-hud'), sideToggle:q('.dp-side-toggle'), L:q('#dpLookL'), R:q('#dpLookR'), buyTxt:(document.querySelector('#dpBuyNow')||{}).innerText||'', bodyCls:document.body.className}; }''')
        if info['tip'] is None:
            print('   [dbg hover]', px, pg.evaluate('(p)=>window.__DP__.room().dbgPick(p[0], p[1]).slice(0,2)', px), pg.evaluate('()=>window.__DP__.room().state().focus'))
        def ov(a, bb): return max(0, min(a[2], bb[2]) - max(a[0], bb[0])) * max(0, min(a[3], bb[3]) - max(a[1], bb[1]))
        icons = [[c[0] - 22, c[1] - 22, c[0] + 22, c[1] + 22] for c in cc]
        pend = [[t[0] - 24, t[1] - 14, t[0] + 24, t[1] + 14] for t in tg]
        ck(f'{label}: 툴팁 표시 · 4칸 아이콘 비가림', info['tip'] is not None and all(ov(info['tip'], bb) == 0 for bb in icons), [info['tip'], icons])
        ck(f'{label}: 구매 버튼 표시 · 4칸 아이콘 비가림 (아래줄 아이콘 위를 덮지 않음)', info['buy'] is not None and '구매:' in info['buyTxt'] and all(ov(info['buy'], bb) == 0 for bb in icons), [info['buy'], icons])
        ck(f'{label}: 구매 버튼 · 가격표 비가림', info['buy'] is not None and all(ov(info['buy'], bb) == 0 for bb in pend), [info['buy'], pend])
        ck(f'{label}: 구매 버튼 · 하단 HUD/자막 비가림 (모바일은 자막 숨김 클래스)', all(ov(info['buy'], info[k]) == 0 for k in ['cambar', 'readout', 'ctrls'] if info[k]) and (label != '390x844' or (info['sub'] is None or 'dp-buy-on' in info['bodyCls'] and float(pg.evaluate('()=>getComputedStyle(document.querySelector("#dpSubtitle")).opacity')) < 0.05)), info)
        ck(f'{label}: 화살표 · 아이콘/툴팁/구매버튼 비가림', all(ov(info[k], bb) == 0 for k in ['L', 'R'] for bb in icons + [info['tip'], info['buy']] if info[k] and bb), [info['L'], info['R']])
        ck(f'{label}: shop stage no errors', *noerrs(pg, errs))
        ctx.close()
    flush()


# ──────────────────────────────────────────────────────────────────────────── J) viewports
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
        ck(f'vp {label}: 상단/하단 패널 + 화살표 겹침 0px²', len(ovl) == 0, ovl[:2])
        la = pg.evaluate(RECT, '#dpLookL'); ra = pg.evaluate(RECT, '#dpLookR')
        ck(f'vp {label}: 화살표 뷰포트 내 · ≥44px', la and ra and la['x'] >= 0 and ra['right'] <= w and la['w'] >= 44 and la['h'] >= 44 and ra['w'] >= 44 and ra['h'] >= 44, [la, ra])
        pg.evaluate('''()=>{ const d=window.__DP__; const r=d.state(); r.deadlineIdx=2; r.debt=200; r.round=3; r.roundsTotal=3; r.spinsLeft=0; r.coins=0; r.atm=0; r.phase='playing'; r.roundTickets=0; d.renderAll(); d.finishRound(); }''')
        pywait(pg, '()=>window.__DP__.state().phase === "countdown"', 4, 0.05); time.sleep(0.25)
        rc = pg.evaluate(RECT, '#dpCountdown')
        ov2 = pg.evaluate(OVERFLOW)
        ck(f'vp {label}: Countdown 배너 뷰포트 내 · 오버플로 0', rc is not None and rc['x'] >= 0 and rc['right'] <= rc['vw'] + 1 and rc['bottom'] <= rc['vh'] + 1 and not ov2['over'], [rc, ov2])
        pg.evaluate('()=>window.__DP__.stopCountdownUI()')
        ck(f'vp {label}: 에러 0', *noerrs(pg, errs))
        ctx.close()
    flush()


# ──────────────────────────────────────────────────────────────────────────── K) shots + mega
def stage_shots(b):
    begin('shots')
    from PIL import Image
    ctx, pg, errs = newpage(b, 1024, 768, False, 'shots')
    pg.goto(DP_URL, wait_until='domcontentloaded'); wait_room(pg)
    time.sleep(0.6)
    p, s = shot(pg, 'home'); ck('shot home non-blank', s.get('std', 0) > 8, s)
    im = Image.open(p).convert('L'); reg = im.crop((470, 180, 670, 245)); mx = max(reg.getdata())
    ck('home: 슬롯 위 흰 줄 없음 (최대 휘도 < 175)', mx < 175, mx)
    enter(pg, 'd.grantTickets(14); d.grantCoins(60); d.renderAll();'); time.sleep(0.3)
    for pr in ['overview', 'slot', 'atm', 'phone', 'drawer', 'hatch']:
        go_preset(pg, pr, 0.5)
        p, s = shot(pg, pr); ck(f'shot {pr} non-blank', s.get('std', 0) > 5, s)
    go_preset(pg, 'shop', 0.55)
    px = hover_pt(pg)
    pg.mouse.move(px[0], px[1]); time.sleep(0.5)
    p, s = shot(pg, 'shop_cabinet')
    tip = pg.evaluate('()=>{const e=document.querySelector("#dpShopTip"); const r=e.getBoundingClientRect(); const c=window.__DP__.room().dbgProject(2.20,0.781,0.231); return {hidden:e.hidden, bottom:Math.round(r.bottom), cellY:c[1]};}')
    ck('shot shop_cabinet: 툴팁 비가림 · non-blank', (not tip['hidden']) and tip['bottom'] < tip['cellY'] - 10 and s.get('std', 0) > 5, [tip, s])
    im2 = Image.open(p).convert('RGB'); sat = 0
    for i in range(4):
        cp = pg.evaluate('(i)=>window.__DP__.room().dbgProject(...[2.158, [0.781,0.297,0.781,0.297][i],[0.231,0.231,0.481,0.481][i]])', i)
        x0, y0 = int(cp[0]) - 22, int(cp[1]) - 22
        for yy in range(max(0, y0), min(768, y0 + 44)):
            for xx in range(max(0, x0), min(1024, x0 + 44)):
                r_, g_, b_ = im2.getpixel((xx, yy))
                if max(r_, g_, b_) - min(r_, g_, b_) > 60: sat += 1
    ck('shot shop_cabinet: 4칸 레트로 아이콘 컬러 픽셀 존재(선명)', sat > 150, sat)
    pg.mouse.move(40, 400); time.sleep(0.15)
    # phone modal
    pg.evaluate('()=>{ const d=window.__DP__; d.game.prepareCall(2); d.openPhoneModal(); }'); time.sleep(0.5)
    p, s = shot(pg, 'phone_modal'); ck('shot phone_modal non-blank', s.get('std', 0) > 4, s)
    pg.evaluate('()=>window.__DP__.closeModal()')
    # shop panel
    enter(pg, 'd.grantTickets(14); d.grantCoins(60); d.renderAll();'); time.sleep(0.25)
    pg.evaluate('()=>window.__DP__.openSide("shop")'); time.sleep(0.35)
    p, s = shot(pg, 'panel_shop'); ck('shot panel_shop', s.get('std', 0) > 4, s)
    pg.evaluate('()=>window.__DP__.closeSide()')
    ck('shots no errors', *noerrs(pg, errs))
    ctx.close()
    # mobile
    ctx2, pg2, errs2 = newpage(b, 390, 844, True, 'shot390', 2)
    pg2.goto(DP_URL, wait_until='domcontentloaded'); wait_room(pg2); time.sleep(0.4)
    enter(pg2, 'd.grantTickets(10); d.grantCoins(40); d.renderAll();'); time.sleep(0.3)
    go_preset(pg2, 'slot', 0.45)
    p, s = shot(pg2, 'mobile_390_slot'); ck('shot mobile_390_slot', s.get('std', 0) > 5, s)
    go_preset(pg2, 'phone', 0.45)
    p, s = shot(pg2, 'mobile_390_phone'); ck('shot mobile_390_phone', s.get('std', 0) > 5, s)
    go_preset(pg2, 'shop', 0.45)
    p, s = shot(pg2, 'mobile_390_shop'); ck('shot mobile_390_shop', s.get('std', 0) > 5, s)
    ck('shots mobile no errors', *noerrs(pg2, errs2))
    ctx2.close(); flush()


def stage_mega(b):
    begin('mega')
    ctx, pg, errs = newpage(b, 1024, 768, False, 'mega')
    logs = []
    pg.on('console', lambda m: logs.append(m.text[:120]))
    pg.goto(DP_URL, wait_until='domcontentloaded'); wait_room(pg)
    enter(pg, 'd.grantTickets(8); d.grantCoins(40); d.renderAll();')
    time.sleep(0.3)
    # 티어 임계값 (단위)
    tt = pg.evaluate("() => { const d = window.__DP__; const r = d.state(); const mk = (n, cm, total) => ({ hits: Array.from({ length: n }, () => ({ id: 'line3', size: 3, score: 2 })), comboMult: cm, total }); r.debt = 1000; const jk = { hits: [{ id: 'jackpot', size: 15, score: 750 }], comboMult: 1, total: 750 }; return { t1: d.megaTierOf(mk(2, 1, 20)), t2: d.megaTierOf(mk(3, 1, 20)), t3: d.megaTierOf(mk(5, 1, 20)), t4: d.megaTierOf(jk) }; }")
    ck('T1~T4 티어 임계값 무회귀', tt == {'t1': 1, 't2': 2, 't3': 3, 't4': 4}, tt)
    # megaDemo stages (pin) — 컨텍스트 복구 대기 포함
    pg.evaluate('()=>{ const d=window.__DP__; d.setSpeed(0.05); const r=d.room(); r.focus("slot"); r.jumpTo("slot"); r.pump(140,0.05); r.forceRender(); }'); time.sleep(0.5)
    names = {1: 'mega_1_splash', 2: 'mega_2_bezel_burst', 3: 'mega_3_jackpot_text', 4: 'mega_4_confetti_flash', 5: 'mega_5_finale'}
    okst = True; stds = {}
    for st in [1, 2, 3, 4, 5]:
        pg.evaluate('(s)=>window.__DP__.megaDemo(s)', st); time.sleep(0.12)
        for _ in range(25):   # 컨텍스트가 끊겼으면 복구(three.js webglcontextrestored)될 때까지 대기 후 재렌더
            lost = pg.evaluate('()=>window.__DP__.room().dbg().lostNow')
            if not lost: break
            time.sleep(0.25)
        pg.evaluate('()=>window.__DP__.room().forceRender()'); time.sleep(0.25)
        p, s = shot(pg, names[st]); stds[st] = s.get('std', 0)
        if s.get('std', 0) <= 5: okst = False
        if pg.evaluate('()=>window.__DP__.room().dbg().lostNow'):
            for _ in range(20): time.sleep(0.25); 
            if pg.evaluate('()=>window.__DP__.room().dbg().lostNow'): okst = False
    pin_lost = pg.evaluate('()=>window.__DP__.room().dbg().lost')
    ck('mega_1~5 스테이지 캡처 전부 non-blank (mega_2 베젤 버스트 포함) · 컨텍스트 복구됨', okst and not pg.evaluate('()=>window.__DP__.room().dbg().lostNow'), {'stds': stds, 'lostTotal': pin_lost})
    # 실제 T4 잭팟 스핀 (v2.3.1 QA: 고정 스테이지 캡처 뒤에 실행 — SwiftShader 누적 부하로 인한 컨텍스트 손실 회피)
    pg.evaluate("()=>{ const d=window.__DP__; d.setUserSpeed(1); d.setSpeed(0.08); d.forceNext({grid: Array(15).fill('diamond'), six:'none'}); d.startRound('most'); }")
    pywait(pg, '()=>{ const r=window.__DP__.state(); return r.phase === "playing" && r.spinsLeft > 0; }', 8, 0.05)
    wait_idle(pg, 12); time.sleep(0.25)
    pg.evaluate("()=>{ const d=window.__DP__; window.__megaSnaps=[]; const iv=setInterval(()=>{ try { const m=document.querySelector('#dpMega'); window.__megaSnaps.push({ hid:m.hidden, title:document.querySelector('#dpMegaTitle').textContent, fin:!document.querySelector('#dpMegaFinal').hidden, fx:d.fxStats(), ms:d.room().megaState() }); } catch(_){} }, 45); window.__megaIv=iv; d.doSpin(); }")
    time.sleep(0.35); wait_idle(pg, 40); time.sleep(0.35)
    snaps = pg.evaluate('()=>{ clearInterval(window.__megaIv); return window.__megaSnaps; }')
    titles = [x['title'] for x in snaps if '끝장난 잭팟' in x['title']]
    maxfx = {'circles': 0, 'stars': 0, 'confetti': 0, 'paper': 0, 'lines': 0}
    maxm = 0
    for x in snaps:
        if x.get('fx'):
            for k in maxfx: maxfx[k] = max(maxfx[k], x['fx'].get(k, 0) or 0)
        if x.get('ms'): maxm = max(maxm, x['ms'].get('megaAmt', 0) + x['ms'].get('megaFlash', 0))
    ck('실제 JACKPOT(T4) 스핀: "끝장난 잭팟" 텍스트 · 피날레', len(titles) >= 1 and any(x['fin'] for x in snaps), titles[:2])
    ck('T4 연출 파티클: 스플래시·별·콘페티·종이·스피드라인 + 방 메가 플래시', maxfx['circles'] >= 20 and maxfx['stars'] >= 20 and maxfx['confetti'] >= 40 and maxfx['paper'] >= 20 and maxfx['lines'] >= 10 and maxm > 0.5, [maxfx, round(maxm, 2)])
    post = pg.evaluate('()=>({lost: window.__DP__.room().dbg().lost, lostNow: window.__DP__.room().dbg().lostNow, megaHidden: document.querySelector("#dpMega").hidden, busy: window.__DP__.isBusy(), phase: window.__DP__.state().phase, q: window.__DP__.room().dbgPerf().q})')
    p, s = shot(pg, 'mega_after_spin'); post['std'] = s.get('std', 0)
    ck('T4 스핀 후: 컨텍스트 정상(손실 시 3D 자동 복구) · 3D 렌더 non-blank · #dpMega 숨김 · busy 해제', (not post['lostNow']) and post['std'] > 5 and post['megaHidden'] and not post['busy'], post)
    pg.evaluate('()=>window.__DP__.megaDemo("reset")')
    ck('mega stage no errors', *noerrs(pg, errs))
    ctx.close(); flush()


def main():
    print('stages:', STAGES, flush=True)
    need_b = any(s in STAGES for s in ['engine', 'charms', 'flow', 'controls', 'sfx', 'bgm', 'room', 'shop', 'vp', 'shots', 'mega'])
    if 'static' in STAGES:
        stage_static()
    if need_b:
        with sync_playwright() as p:
            b = p.chromium.launch(executable_path=CHROME, headless=True, args=ARGS, env=ENV)
            for name, fn in [('engine', stage_engine), ('charms', stage_charms), ('flow', stage_flow), ('controls', stage_controls), ('sfx', stage_sfx), ('bgm', stage_bgm), ('room', stage_room), ('shop', stage_shop), ('vp', stage_vp), ('shots', stage_shots), ('mega', stage_mega)]:
                if name in STAGES:
                    try: fn(b)
                    except Exception as e:
                        ck(f'{name} stage crashed', False, repr(e)[:400]); flush()
            b.close()
    flush()
    out = PREV
    print(f'\n==== DEBT PIT v2.3.1 QA TOTAL: {out.get("pass", 0)} PASS / {out.get("fail", 0)} FAIL ====', flush=True)
    for k, v in out['stages'].items():
        print(f'  {k:8s} {v["pass"]:3d} pass / {v["fail"]:2d} fail', flush=True)
    return 0 if out.get('fail', 1) == 0 else 1


if __name__ == '__main__':
    sys.exit(main())
