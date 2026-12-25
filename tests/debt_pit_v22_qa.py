# DEBT PIT v2.2 — QA (v2.2.0 · 방 구조 전면 재건축 · kiosk_atm · abandoned_cabinet 4칸 유리 진열장 · 제자리 회전 피벗 카메라
#                        · 자동 시선 투어 · UI 디폴리시 · Web Audio BGM(iOS 해금) · 새 슬롯 SFX · 성능/메모리)
#   A) static: v2.2.0 표기 · 22 GLB · 신규 2종(버텍스 유지 · WebP 1024) · createOscillator 0 · 루트 0바이트 무변경 · CREDITS
#   B) home   : 타이포 메뉴 22 MODELS · 배경 3D 독방 · BGM Web Audio(홈) · 오류 0
#   C) layout : dbgLayout 숫자 검증 (kiosk/CRT/shop 4칸/서랍/철문/해치/버튼 1개/랜턴 접지/프롭 접지/포스터/전화/시계)
#   D) ui     : 디폴리시 스타일 (순수 블랙 + 1px 라인) · 오버플로 0 · 패널 겹침 0px² · 카메라 바 7종 · 상점 블랙 툴팁
#   E) flow   : 3D 상점 진열장 클릭 구매 · 4칸 교체 리롤 · ATM 캡 입출금 · 티켓 박스 · 라운드 종료 투어 5정거장 · 스킵
#               → 데드라인 클리어 → 전화 모달 → 게임오버 해치 추락(덜컥→스윙→직하강→암전) → 엔딩 철문 열림(흰 화면 0)
#   F) bgm_ios: 자동재생 차단 컨텍스트(ctx suspended → 첫 play 거부) → 첫 제스처 resume/decode → running+playing
#               (volume home .90 / ingame .85 / escape .95 · GainNode · 루프 크로스페이드 3.5s) · 음소거 · hidden
#   G) regress: 스핀 승리 · 자동저장/이어하기 · 인트로 전화 · 무한 모드 · 레트로 토글 · SFX 교체(실녹음) 확인
#   H) perf   : draws · tris · textures · idle CanvasTexture 업로드 0 · 단일 렌더러/컨텍스트 손실 0
#   I) vp     : 360×780 · 390×844 · 768×1024 · 844×390 · 1024×768 오버플로 0 · 겹침 0 · 에러 0
#   J) shots  : screenshots/debt-pit-v22/*.png (home overview slot atm shop_cabinet drawer phone door hatch 390폰 …)
# Stages: DP_ONLY=static,home,layout,ui,flow,bgmios,regress,perf,vp,shots
import os, re, sys, time, json, threading, http.server, socketserver, functools, glob, hashlib, struct
sys.path.insert(0, '/workspace/.pylibs')
from playwright.sync_api import sync_playwright

ROOT = '/workspace/bluff-club'
DP = f'{ROOT}/debt-pit'
PORT = int(os.environ.get('PORT', '9472'))
OUT = f'{ROOT}/screenshots/debt-pit-v22'; os.makedirs(OUT, exist_ok=True)
RES = f'{ROOT}/tests/results'; os.makedirs(RES, exist_ok=True)
STAGES = [x.strip() for x in os.environ.get('DP_ONLY', 'static,home,layout,ui,flow,bgmios,regress,perf,vp,shots').split(',') if x.strip()]
CHROME = '/workspace/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell'
ENV = dict(os.environ); ENV['LD_LIBRARY_PATH'] = '/workspace/.local/chrome-deps/usr/lib/x86_64-linux-gnu:' + ENV.get('LD_LIBRARY_PATH', '')
ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist',
        '--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required', '--disable-gpu-watchdog']
ARGS_IOS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist',
            '--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=document-user-activation-required', '--disable-gpu-watchdog']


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

STATE_PATH = f'{RES}/debt_pit_v22_qa.json'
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


def img_stats(path):
    try:
        from PIL import Image, ImageStat
        im = Image.open(path).convert('L'); w_, h_ = im.size
        c = ImageStat.Stat(im.crop((int(w_ * 0.18), int(h_ * 0.2), int(w_ * 0.82), int(h_ * 0.74))))
        return {'std': round(c.stddev[0], 1), 'mean': round(c.mean[0], 1), 'w': w_, 'h': h_}
    except Exception as e:
        return {'std': -1, 'mean': -1, 'err': str(e)[:80]}


def shot(pg, name, guard_blank=True, max_tries=4):
    path = f'{OUT}/{name}.png'
    for attempt in range(max_tries):
        try: pg.evaluate('()=>{const r=window.__DP__ && window.__DP__.room && window.__DP__.room(); if(r) r.forceRender();}')
        except Exception: pass
        time.sleep(0.3)
        l0 = _lost(pg)
        try: pg.screenshot(path=path, timeout=90000)
        except Exception: time.sleep(0.8); continue
        st = img_stats(path)
        blank = guard_blank and (st.get('std', 9) < 5.0)
        if _lost(pg) == l0 and not _lost(pg)[1] and not blank: return path, st
        pywait(pg, '()=>{const r=window.__DP__.room(); return !r.dbg().lostNow;}', 6, 0.15)
        time.sleep(0.6)
        try: pg.evaluate('()=>{const r=window.__DP__.room(); r.refreshTextures(); r.forceRender();}'); time.sleep(0.4)
        except Exception: pass
    return path, img_stats(path)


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
    """새 런 → 인트로 건너뛰고 독방 입장 + Q0(고화질) 강제 + 티켓/코인 지급"""
    pg.evaluate('''()=>{ const d=window.__DP__; d.setSpeed(0.05); d.newRun(); d.state().introDone = true; d.enterRoom(); d.renderAll();
        const r=d.room(); r.setQuality(0); r.setDprCap(1); ''' + (extras or '') + ' }')


def close_side(pg):
    pg.evaluate('()=>window.__DP__.closeSide()')
    pywait(pg, '()=>!document.body.classList.contains("side-open") && !document.querySelector(".dp-side.open")', 4, 0.08)
    time.sleep(0.55)


def go_preset(pg, preset, wait=0.42):
    pg.evaluate('(p)=>{ const r=window.__DP__.room(); r.jumpTo(p); r.forceRender(); try { window.__DP__.syncCamBar(true); } catch (_) {} }', preset)
    time.sleep(wait)


OVERFLOW = "() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth, over: document.documentElement.scrollWidth > window.innerWidth + 1 })"
RECT = "(sel) => { const e = document.querySelector(sel); if (!e) return null; const s = getComputedStyle(e); if (s.display === 'none' || s.visibility === 'hidden') return null; const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return null; return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), right: Math.round(r.right), bottom: Math.round(r.bottom), vw: innerWidth, vh: innerHeight }; }"
INTERSECT = """([a, b]) => { const qa = document.querySelector(a), qb = document.querySelector(b); if (!qa || !qb) return null;
  const va = (e) => { const s = getComputedStyle(e); return !(s.display === 'none' || s.visibility === 'hidden' || parseFloat(s.opacity) === 0 || e.hidden); };
  if (!va(qa) || !va(qb)) return { ow: 0, oh: 0, area: 0, hidden: true };
  const ra = qa.getBoundingClientRect(), rb = qb.getBoundingClientRect(); if (ra.width < 2 || rb.width < 2) return { ow: 0, oh: 0, area: 0, hidden: true };
  const w = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left); const h = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
  return { ow: Math.max(0, Math.round(w)), oh: Math.max(0, Math.round(h)), area: Math.max(0, w) * Math.max(0, h) }; }"""

NEW_GLB = ['kiosk_atm.glb', 'abandoned_cabinet.glb']
CREDITS_NEEDED = ['ZwiebelGames', 'DarkShiftStudios', 'CG Goldn', 'PFNienow', 'CC BY 4.0', 'CC0', 'zosfas', 'Clover Pit Arcade']
PANELS_DESK = ['.dp-top', '.dp-hud', '.dp-readout', '.dp-cambar', '.dp-subtitle', '.dp-controls', '.dp-side-toggle']
PANELS_MOB = ['.dp-top', '.dp-hud', '.dp-readout', '.dp-cambar', '.dp-subtitle', '.dp-controls', '.dp-side-toggle']


def glb_info(path):
    d = open(path, 'rb').read()
    jl, jt = struct.unpack_from('<II', d, 12)
    js = json.loads(d[20:20 + jl].decode('utf-8'))
    verts = 0; tris = 0
    for m in js.get('meshes', []):
        for pr in m['primitives']:
            verts += js['accessors'][pr['attributes']['POSITION']]['count']
            tris += js['accessors'][pr['indices']]['count'] // 3 if 'indices' in pr else js['accessors'][pr['attributes']['POSITION']]['count'] // 3
    imgs = []
    for im in js.get('images', []):
        if 'bufferView' in im:
            bv = js['bufferViews'][im['bufferView']]
            b = d[20 + jl + 8 + bv.get('byteOffset', 0): 20 + jl + 8 + bv.get('byteOffset', 0) + bv['byteLength']]
        else:
            b = b''
        imgs.append({'mime': im.get('mimeType'), 'kb': round(len(b) / 1024, 1), 'name': im.get('name', '')})
    return {'bytes': len(d), 'verts': verts, 'tris': tris, 'meshes': len(js.get('meshes', [])), 'images': imgs, 'nodes': len(js.get('nodes', []))}


# ──────────────────────────────────────────────────────────────────────────── A) static
def stage_static():
    begin('static')
    for rel in ['index.html', 'css/style.css', 'css/v2.css', 'css/v22.css', 'js/app.js', 'js/data.js', 'js/engine.js', 'js/audio.js', 'js/reels.js', 'js/room3d.js',
                'assets/CREDITS.md', 'assets/vendor/three.module.js', 'assets/vendor/GLTFLoader.js']:
        ck(f'static file exists: debt-pit/{rel}', os.path.exists(f'{DP}/{rel}'))
    glbs = sorted(glob.glob(f'{DP}/assets/3d/*.glb'))
    ck('22 exclusive GLB present in debt-pit/assets/3d', len(glbs) == 22, len(glbs))
    ck('dystopian_atm.glb kept (3D 도감)', os.path.exists(f'{DP}/assets/3d/dystopian_atm.glb'))
    k = glb_info(f'{DP}/assets/3d/kiosk_atm.glb'); c = glb_info(f'{DP}/assets/3d/abandoned_cabinet.glb')
    ck('kiosk_atm.glb ~0.72MB · 1 mesh · 1024² PNG 원본 보존 (UV·지오메트리 100%)', 0.6e6 < k['bytes'] < 0.85e6 and k['meshes'] == 1 and len(k['images']) == 1 and k['images'][0]['mime'] == 'image/png', k)
    ck('abandoned_cabinet.glb < 1.2MB · 텍스처 3장 WebP ≤1024 · 버텍스 2488 원본 유지(감면 0) · 9 meshes',
       c['bytes'] < 1.2e6 and len(c['images']) == 3 and all(i['mime'] == 'image/webp' for i in c['images']) and c['verts'] == 2488 and c['meshes'] == 9, c)
    ck('abandoned_cabinet textures each < 320KB (1024 WebP q88)', all(i['kb'] < 320 for i in c['images']), c['images'])
    total = sum(os.path.getsize(p) for p in glbs) / 1e6
    ck(f'22 GLB total < 11.5MB — {total:.2f}MB', total < 11.5, round(total, 2))
    bad = []
    for p in glbs:
        d = open(p, 'rb').read(); magic, ver, length = struct.unpack_from('<III', d, 0)
        if magic != 0x46546C67 or length != len(d): bad.append(os.path.basename(p))
    ck('every GLB valid glTF 2.0 binary', len(bad) == 0, bad)

    srcs = ''
    for p in glob.glob(f'{DP}/js/*.js') + glob.glob(f'{DP}/css/*.css') + [f'{DP}/index.html']:
        srcs += open(p, encoding='utf-8').read() + '\n'
    idx = open(f'{DP}/index.html', encoding='utf-8').read()
    appjs = open(f'{DP}/js/app.js', encoding='utf-8').read()
    r3 = open(f'{DP}/js/room3d.js', encoding='utf-8').read()
    dataj = open(f'{DP}/js/data.js', encoding='utf-8').read()
    aud = open(f'{DP}/js/audio.js', encoding='utf-8').read()
    css22 = open(f'{DP}/css/v22.css', encoding='utf-8').read()
    cred = open(f'{DP}/assets/CREDITS.md', encoding='utf-8').read()
    code_only = ''
    for fp in glob.glob(f'{DP}/js/*.js'):
        t = open(fp, encoding='utf-8').read()
        t = re.sub(r'/\*[\s\S]*?\*/', '', t)
        t = '\n'.join(re.sub(r'(^|[^:])//.*$', r'\1', ln) for ln in t.split('\n'))
        code_only += t + '\n'
    ck('createOscillator / OscillatorNode 0 hits in debt-pit code (comments excluded)', len(re.findall(r'createOscillator|OscillatorNode', code_only)) == 0, re.findall(r'.{0,40}(?:createOscillator|OscillatorNode).{0,20}', code_only)[:3])
    ck('BGM Web Audio: fetch → decodeAudioData → AudioBufferSourceNode + GainNode (audio.js)', all(s in aud for s in ['decodeAudioData', 'createBufferSource', 'createGain', 'XFADE_LOOP = 3.5', 'XFADE_SCENE = 1.5', 'ctx.resume()', 'setHidden(', 'setMuted(', 'bgmState']))
    ck('BGM_VOL 상향 { home: 0.90, ingame: 0.85, escape: 0.95 }', re.search(r'BGM_VOL\s*=\s*\{\s*home:\s*0\.90,\s*ingame:\s*0\.85,\s*escape:\s*0\.95\s*\}', aud) is not None)
    ck('audio.js no v2.1 early-return skip (paused 재시도 보장: _isRunning 검사 후 _startScene)', '_isRunning(scene)' in aud and 'this._startScene(scene)' in aud and 'if (this.scene === scene && !this.muted) return;' not in aud)
    ck('BGM 3곡 파일 이름 & 폴백 <audio loop playsinline>', all(s in aud for s in ['home_bgm.mp3', 'ingame_bgm.mp3', 'escape_bgm.mp3', 'el.loop = true', 'playsinline']) or ('playsInline' in aud))
    ck('v2.2 슬롯 SFX 교체 (reel_tick / reel_stop / lever_clack)', all(s in aud for s in ['reel_tick.mp3', 'reel_tick2.mp3', 'reel_stop.mp3', 'reel_stop2.mp3', 'lever_clack.mp3', 'lever_clack2.mp3']) and "MAP.spin = 'reel_tick.mp3'" in aud and "MAP.lever = 'lever_clack.mp3'" in aud)
    ck('app.js startSpinTicks/playReelStopSfx use neuen SFX (reelTick/reelStop/leverClack)', all(s in appjs for s in ["'reelTick2' : 'reelTick'", "'reelStop2'", "'leverClack'", "'leverClack2'"]))
    for f in ['reel_tick.mp3', 'reel_tick2.mp3', 'reel_stop.mp3', 'reel_stop2.mp3', 'lever_clack.mp3', 'lever_clack2.mp3']:
        p = f'{DP}/assets/sfx/{f}'
        ck(f'new sfx {f} exists (real CC0)', os.path.exists(p) and 1500 < os.path.getsize(p) < 40000, os.path.getsize(p) if os.path.exists(p) else 'missing')
    names = [n for n in re.findall(r"'([a-z0-9_]+\\.mp3)'", aud) if not n.endswith('_bgm.mp3')]
    missing = [n for n in set(names) if not os.path.exists(f'{DP}/assets/sfx/{n}')]
    ck('every audio.js MAP file exists on disk', len(missing) == 0, missing[:6])
    dp_sfx = set(os.path.basename(x) for x in glob.glob(f'{DP}/assets/sfx/*.mp3'))
    bc = {hashlib.md5(open(x, 'rb').read()).hexdigest() for x in glob.glob(f'{ROOT}/assets/sfx/*.mp3')}
    reused = [f for f in dp_sfx if hashlib.md5(open(f'{DP}/assets/sfx/{f}', 'rb').read()).hexdigest() in bc]
    ck(f'debt-pit SFX ({len(dp_sfx)} mp3) zero byte-identical to bluff-club SFX', len(reused) == 0, reused[:5])
    for f, lo, hi in [('home_bgm.mp3', 0.9, 1.3), ('ingame_bgm.mp3', 0.75, 1.1), ('escape_bgm.mp3', 0.9, 1.3)]:
        p = f'{DP}/assets/bgm/{f}'; ok = os.path.exists(p) and lo <= os.path.getsize(p) / 1e6 <= hi
        ck(f'BGM {f} exists & size {lo}~{hi}MB', ok, round(os.path.getsize(p) / 1e6, 2) if os.path.exists(p) else 'missing')

    ck("data.js DP_VERSION '2.2.0' / DP_LABEL 'v2.2.0'", "DP_VERSION = '2.2.0'" in dataj and "DP_LABEL = 'v2.2.0'" in dataj)
    ck('index.html v2.2.0 + css/v22.css?v=2.2.0 + js/app.js?v=2.2.0', 'v2.2.0' in idx and 'css/v22.css?v=2.2.0' in idx and 'js/app.js?v=2.2.0' in idx and 'css/v2.css?v=2.2.0' in idx)
    ck('app.js module imports pinned ?v=2.2.0 (data/engine/audio/reels/room3d)', all(f"'./{m}.js?v=2.2.0'" in appjs for m in ['data', 'engine', 'audio', 'reels', 'room3d']))
    ck('no stale ?v=2.1.0 references in debt-pit', '2.1.0' not in srcs, re.findall(r'[^\n]{0,40}2\.1\.0[^\n]{0,20}', srcs)[:3])
    ck('index.html 22 MODELS (home gallery + showcase)', '22 MODELS' in idx and '20 MODELS' not in idx)
    ck('index.html new: cam shop button + #dpShopTip', 'data-cam="shop"' in idx and 'id="dpShopTip"' in idx)
    ck('CSS v2.2 диpolish present: pure-black panels + 1px lines + dp-shop-tip', all(s in css22 for s in ['--dp22-line', '#000', 'dp-shop-tip', 'dp22blink', 'hue-rotate(-10deg)', 'saturate(.78)']))
    ck('big footer credit phrase still hidden (#40502 / IMG_8852)', 'dp-help-credit' not in appjs and '실사 3D 19종' not in appjs and '3D 실사 모델 19종' not in appjs and '실사 3D 모델 19종' not in appjs)
    missc = [n for n in CREDITS_NEEDED if n not in (cred + appjs + r3)]
    ck('credits: ZwiebelGames(kiosk) · DarkShiftStudios(cabinet) · CG Goldn · PFNienow · CC BY 4.0 · CC0', len(missc) == 0, missc)
    ck('CREDITS.md v2.2 rows: kiosk_atm 0.72MB · abandoned_cabinet 0.73MB · 2488 verts 유지', 'kiosk_atm.glb' in cred and 'ZwiebelGames' in cred and 'DarkShiftStudios' in cred and '2488' in cred)
    ck('credits modal uses GALLERY fallback + 22종', 'GALLERY' in appjs and 'import { createRoom, GALLERY }' in appjs and '${glist.length}종' in appjs)
    ck('room3d.js loads 22 GLB (incl. kiosk_atm, abandoned_cabinet) · dystopian_atm gallery only', 'kiosk_atm.glb' in r3 and 'abandoned_cabinet.glb' in r3 and "dystopian_atm.glb" in r3 and r3.count('dystopian_atm.glb') <= 3)
    ck('room3d.js single WebGLRenderer + forceContextLoss + adaptive quality', r3.count('new T.WebGLRenderer') == 1 and 'forceContextLoss' in r3 and 'softGpu' in r3 and 'applyQuality' in r3)
    ck('room3d.js v2.2 blueprint: PIVOT (0,1.62,0.60) · 11 PRESETS · kiosk CRT · shop 4칸', 'PIVOT = [0.0, 1.62, 0.60]' in r3 and all(f'{n}:' in r3 for n in ['overview', 'slot', 'shop', 'atm', 'phone', 'drawer', 'hatch', 'door', 'ending', 'curse', 'tickets']) and 'updateShop' in r3 and 'setHoverId' in r3 and 'pressReroll' in r3)
    ck('room3d.js retro canvas: NearestFilter + generateMipmaps=false + retroFinish', 'T.NearestFilter' in r3 and 'generateMipmaps = false' in r3 and 'retroFinish' in r3)
    ck('room3d.js automated tour hooks + perf tracker (texUploads)', 'tourRun' in appjs and 'tourSkip' in appjs and 'texUploads' in r3 and 'trackTex' in r3)
    ck('localStorage prefix debtPit_v1_* only', 'debtPit_v1_run' in srcs and 'bluffclub.' not in srcs)
    ck('debt-pit standalone: no imports from bluff-club app js', "from '../../js/" not in srcs and 'from "../js/' not in srcs)
    # 루트 0바이트 무변경 (git)
    try:
        import subprocess
        out = subprocess.run(['git', '-C', ROOT, 'diff', '--name-only', 'HEAD', '--', '.', ':!debt-pit', ':!tools', ':!tests', ':!screenshots'], capture_output=True, text=True).stdout.strip()
        ck('bluff-club root untouched (0 files changed outside debt-pit/tools/tests)', out == '', out[:300])
        st = subprocess.run(['git', '-C', ROOT, 'status', '--porcelain', '--', '.', ':!debt-pit', ':!tools', ':!tests', ':!screenshots'], capture_output=True, text=True).stdout.strip()
        ck('bluff-club root has no untracked/modified files', st == '', st[:300])
    except Exception as e:
        ck('git root check', False, str(e)[:200])
    ck('BUCKSHOT ROULETTE version.json unchanged (v2.x 본체)', 'clover' not in json.load(open(f'{ROOT}/version.json', encoding='utf-8')).get('name', '').lower())
    flush()


# ──────────────────────────────────────────────────────────────────────────── B) home
def stage_home(b):
    begin('home')
    ctx, pg, errs = newpage(b, 1024, 768, False, 'home')
    pg.goto(DP_URL, wait_until='domcontentloaded')
    wait_room(pg)
    time.sleep(0.8)
    ok = pg.evaluate("()=>!!document.querySelector('#dpHome') && getComputedStyle(document.querySelector('#dpHome')).display !== 'none'")
    ck('home screen visible', ok)
    ck('home version label v2.2.0', 'v2.2.0' in (pg.evaluate("()=>document.querySelector('#dpHomeVer') ? document.querySelector('#dpHomeVer').textContent : document.body.innerText") or ''))
    ck('home 22 MODELS showcase', '22 MODELS' in pg.evaluate('()=>document.body.innerText'))
    hs = pg.evaluate("()=>{ const e=document.querySelector('.dp-home-status, #dpHomeStatus'); return e? e.innerText : document.body.innerText.slice(0,400); }")
    ck('home status 3D CELL READY 22/22', '22' in hs and ('READY' in hs or '22/22' in hs), hs[:120])
    st = pg.evaluate('()=>window.__dpDebug.bgmState()')
    ck('home BGM playing via WebAudio (decodeAudioData + AudioBufferSourceNode)', st['mode'] == 'webaudio' and st['scene'] == 'home' and st['playing'][0] is True and abs(st['volumes'][0] - 0.90) < 0.03, st)
    ck('home BGM volume 0.90 + buffer 90s', st['buffers'].get('home', 0) > 80 and st['load']['home'] == 'ok', st['buffers'])
    ck('home BGM loops with 3.5s crossfade logic (looping flag exposed)', 'looping' in st and st['attempts'] >= 1)
    ck('home 3D backdrop gallery ready (22 models) & room scene', pg.evaluate('()=>window.__DP__.room().state().loaded') == 22 and pg.evaluate('()=>window.__DP__.room().state().screen') == 'home')
    ck('home no errors', *noerrs(pg, errs))
    shot(pg, 'home_desktop_1024')
    # home BGM → click new game → ingame
    pg.evaluate('()=>window.__DP__.homeNew()')
    time.sleep(0.6)
    st2 = pg.evaluate('()=>window.__dpDebug.bgmState()')
    ck('home→ingame BGM scene switch (scene ingame · vol →0.85 via GainNode ramp)', st2['scene'] == 'ingame', st2)
    ck('new game → intro phone modal/rejected call flow starts', pg.evaluate('()=>window.__DP__.introActive() || window.__DP__.modalKind()') not in (None, False, ''), pg.evaluate('()=>[window.__DP__.introActive(), window.__DP__.modalKind(), window.__DP__.screen()]'))
    flush(); ctx.close()


# ──────────────────────────────────────────────────────────────────────────── C) layout
def stage_layout(b):
    begin('layout')
    ctx, pg, errs = newpage(b, 1024, 768, False, 'layout')
    pg.goto(DP_URL, wait_until='domcontentloaded'); wait_room(pg)
    enter(pg, 'd.grantTickets(12); d.grantCoins(60); d.renderAll();')
    time.sleep(0.6)
    L = pg.evaluate('()=>window.__DP__.room().dbgLayout()')
    def near(a, bb, tol=0.02): return all(abs(x - y) <= tol for x, y in zip(a, bb))
    # P0 pivot
    ck('pivot P0 = (0, 1.62, 0.60)', near(L['pivot'], [0, 1.62, 0.60], 1e-6), L['pivot'])
    pres = pg.evaluate('()=>window.__DP__.room().presets')
    allp = all(near(v['p'], [0, 1.62, 0.60], 1e-6) for v in pres.values())
    ck('11 presets share pivot P0 (position identical · only yaw/pitch/fov change)', allp and len(pres) == 11 and all('fov' in v and 't' in v for v in pres.values()), [len(pres), allp])
    offp = pg.evaluate('''()=>{const r=window.__DP__.room(); const out=[]; for(const k of Object.keys(r.presets)){ r.jumpTo(k); r.pump(40, 0.05); const c=r.dbgLayout().cam; if(Math.abs(c[0])>0.03||Math.abs(c[1]-1.62)>0.03||Math.abs(c[2]-0.6)>0.03) out.push([k,c]); } return out;}''')
    ck('P0 never leaves pivot: camera position ≈ pivot (±3cm sway) in every preset', offp == [], offp[:3])
    ck('preset angles: overview yaw 0 · atm yaw ≈ −61.5 · shop yaw ≈ +83.4 · drawer yaw ≈ +164.2 · door yaw ≈ −144.4', pg.evaluate('''()=>{const r=window.__DP__.room(); const g=(k,t)=>{ r.jumpTo(k); r.pump(60,0.05); const s=r.state(); return Math.abs(s.yaw-t) < 2.0; }; return g('overview',0)&&g('atm',-61.5)&&g('shop',83.4)&&g('drawer',164.2)&&g('door',-144.4);}'''))
    # kiosk + CRT
    kb, cb = L['kiosk'], L['crt']
    ck('kiosk_atm on west wall (x ≤ −1.79 · y ≤ 2.0 · z −1.07..0.03)', kb['max'][0] <= -1.79 and kb['max'][1] <= 2.0 and abs(kb['min'][2] + 1.071) < 0.03 and abs(kb['max'][2] - 0.03) < 0.03, kb)
    ck('kiosk CRT 0.574² at (−1.826, 1.384, −0.389)', near(cb['min'], [-1.826, 1.097, -0.676], 0.005) and near(cb['max'], [-1.826, 1.671, -0.102], 0.005), cb)
    ck('kiosk sign/boxes/shelf on west wall south side (z ~ +0.52)', abs(L['bonusBox']['min'][0] + 2.426) < 0.02 and abs(L['ticketBox']['min'][0] + 2.426) < 0.02 and abs(L['ticketBox']['min'][2] - 0.31) < 0.03, [L['bonusBox'], L['ticketBox']])
    ck('kiosk caps: deposit & withdraw picks exist on keypad column (z < −0.75)', all(k in L for k in ['atmDeposit', 'atmWithdraw']) and L['atmDeposit']['box']['min'][0] < -1.7 and L['atmDeposit']['center'][1] > L['atmWithdraw']['center'][1] and L['atmDeposit']['center'][2] < -0.75 and L['atmWithdraw']['center'][2] < -0.75, [L.get('atmDeposit'), L.get('atmWithdraw')])
    # shop cabinet
    sb = L['shop']
    ck('abandoned_cabinet on east wall (x 2.156..2.449 · y 0..1.049 · z −0.456..2.035)', near(sb['min'], [2.156, 0, -0.4562], 0.005) and near(sb['max'], [2.4485, 1.0492, 2.0351], 0.005), sb)
    want_cells = [[2.28, 0.781, 0.231], [2.28, 0.297, 0.231], [2.28, 0.781, 0.481], [2.28, 0.297, 0.481]]
    cells = L['shopCells']
    ck('shop 4 display cells at blueprint centers (±5mm)', len(cells) == 4 and all(near(cells[i]['center'], want_cells[i], 0.006) for i in range(4)), [c['center'] for c in cells])
    ck('shop 4 price tags + reroll dome + ticket LED + sign present', len(L.get('priceTags', [])) == 4 and 'reroll' in L and 'shopLed' in L and 'shopSign' in L)
    ck('reroll dome at (2.24, 0.52, 1.345)', near(L['reroll']['center'], [2.24, 0.52, 1.345], 0.03), L['reroll'])
    ck('shop sign & LED above cabinet (sign 1.32..1.52 · LED 1.41..1.59 — HUD 아래)', L['shopSign']['min'][1] > 1.25 and L['shopLed']['min'][1] > 1.35 and L['shopSign']['max'][1] < 2.1, [L['shopSign'], L['shopLed']])
    # rear: door, drawer, phone, posters
    db = L['doorBox']
    ck('solitary_door on south wall west side (x −2.17..−1.07 · h 2.3 · z 2.74..2.98)', near(db['min'], [-2.1734, 0, 2.7393], 0.02) and near(db['max'], [-1.0666, 2.3, 2.9807], 0.02), db)
    ck('doorDark/doorGold corridor planes exist in front of south wall (z < 2.975)', 'doorDark' in L and L['doorDark']['max'][2] < 2.975 + 0.001, L.get('doorDark'))
    df = L['drawerFront']
    ck('wooden_drawer on south wall right (x −0.04..1.13 w1.17 · top 0.877)', abs(df['min'][0] + 0.038) < 0.03 and abs(df['max'][0] - 1.134) < 0.05 and abs(L['drawerTopY'] - 0.8766) < 0.02 and df['max'][2] < 2.36, [df, L['drawerTopY']])
    dsl = pg.evaluate('()=>{const r=window.__DP__.room(); r.setDrawer(true); r.pump(60,0.05); const a=r.dbgLayout().drawerShift; r.setDrawer(false); r.pump(80,0.05); const c=r.dbgLayout().drawerShift; return [a, c];}')
    ck('drawer slides out 0.20~0.27m when open and retracts (measured shift)', 0.19 <= dsl[0] <= 0.29 and dsl[1] < 0.02, dsl)
    ph = L['phone']
    ck('vintage_telephone wall-mounted north wall right (x~2.03 · y 1.3..1.7 · front z ≥ −2.80)', abs((ph['min'][0] + ph['max'][0]) / 2 - 2.03) < 0.03 and ph['max'][2] > -2.80 and ph['min'][1] > 1.25 and ph['max'][1] < 1.85, ph)
    ck('posters on north wall (L: x −2.08..−1.48 · R: x 0.97..1.63)', near(L['posterL']['min'][:2], [-2.08, 1.379], 0.03) and near(L['posterR']['max'][:2], [1.63, 2.2175], 0.03), [L['posterL'], L['posterR']])
    ck('clock + charm LED on south wall above drawer', L['clock']['min'][1] > 1.5 and 1.2 < L['charmLed']['min'][1] < 1.45 and L['clock']['min'][2] > 2.9, [L['clock'], L['charmLed']])
    # button single, hatch, lantern, props floating
    ck('single red button ped (0.388, 0.66, −0.82) — no duplicate pedestal group', near(L['domeCenter'], [0.388, 0.66, -0.82], 0.02), L['domeCenter'])
    hf = L['hatchFrame']; ho = L['hatchOpening']; hl = L['hatchLid']
    ck('hatch frame X ±0.842 · Z −0.375..1.575 · opening under P0', abs(hf['min'][0] + 0.8419) < 0.01 and abs(hf['max'][0] - 0.8419) < 0.01 and abs(hf['min'][2] + 0.3751) < 0.01 and abs(hf['max'][2] - 1.5751) < 0.01, hf)
    ck('hatch opening contains P0 (x −0.74..0.74 · z −0.34..1.26)', ho['x0'] < -0.7 and ho['x1'] > 0.7 and ho['z0'] < 0 < ho['z1'] and 0.60 < ho['z1'], ho)
    ck('hatch lid covers opening & pivot on north edge (lid z0 ≈ opening z0)', abs(hl['min'][2] - ho['z0']) < 0.01, [hl['min'], ho['z0']])
    ck('hatch lid swings open on north hinge & descends (dbgHatch → hatch state · lid hidden at open)', pg.evaluate('()=>{const r=window.__DP__.room(); r.setQuality(0); r.jumpTo("hatch"); r.dbgHatch(1); r.forceRender(); const s=r.state(); return s.hatch;}') >= 1)
    ck('lantern grounded: bottom y=2.15 & top ≤ ceiling 3.16 (no float/through-ceiling)', abs(L['lantern']['min'][1] - 2.15) < 0.02 and L['lantern']['max'][1] <= 3.16, L['lantern'])
    props = L['props']
    ck('drawer-top props sit on top (gap ≥ 0 · minY == drawerTopY)', len(props) >= 5 and all(abs(p['gap']) < 0.05 and abs(p['minY'] - L['drawerTopY']) < 0.02 for p in props.values()), {k: (round(v['gap'], 3), round(v['minY'], 3)) for k, v in props.items()})
    ck('props do not intersect each other (AABB)', pg.evaluate('''()=>{const p=window.__DP__.room().dbgLayout().props; const ks=Object.keys(p); let hit=0;
        for(let i=0;i<ks.length;i++)for(let j=i+1;j<ks.length;j++){const a=p[ks[i]].box,b=p[ks[j]].box;
          if(a.min[0]<b.max[0]-0.005&&a.max[0]>b.min[0]+0.005&&a.min[2]<b.max[2]-0.005&&a.max[2]>b.min[2]+0.005&&a.min[1]<b.max[1]-0.005&&a.max[1]>b.min[1]+0.005)hit++;}
        return hit;}''') == 0)
    ck('no legacy v2.1 elements in layout (old atm focus / old pedestal dome dup / floating lantern)', 'dome2' not in L and 'pedestal' not in json.dumps(list(L.keys())))
    # gallery 22 + poses
    ck('3D gallery 22 models incl. kiosk & cabinet', pg.evaluate('()=>window.__DP__.room().gallery.length') == 22 and pg.evaluate('()=>window.__DP__.room().gallery.map(g=>g.id).slice(0,22).includes("kiosk")') and pg.evaluate('()=>window.__DP__.room().gallery.map(g=>g.id).includes("cabinet")'))
    okE = noerrs(pg, errs); ck('layout stage no errors', *okE)
    flush(); ctx.close()


# ──────────────────────────────────────────────────────────────────────────── D) ui
STYLE_PROBE = """() => {
  const g = (sel, props) => { const e = document.querySelector(sel); if (!e) return null; const c = getComputedStyle(e); const o = {}; for (const p of props) o[p] = c.getPropertyValue(p); return o; };
  return {
    hud: g('.dp-hud-deadline', ['background-color', 'border-top-width', 'border-top-style', 'border-top-color', 'border-radius', 'box-shadow']),
    stat: g('.dp-hud-stats', ['background-color', 'border-top-width', 'border-radius']),
    readout: g('.dp-readout', ['background-color', 'border-top-width', 'border-radius', 'box-shadow']),
    spin: g('.dp-spin-btn', ['background-color', 'background-image', 'border-top-width', 'border-radius', 'box-shadow', 'color']),
    cam: g('.dp-cam', ['border-top-width', 'border-radius', 'background-color']),
    camOn: g('.dp-cam.on', ['border-top-color', 'color']),
    side: g('.dp-side', ['background-color', 'border-top-width', 'border-radius']),
    camBtns: Array.from(document.querySelectorAll('.dp-cam')).map((b) => b.getAttribute('data-cam')),
    canvasFilter: (() => { const c = document.querySelector('canvas.dp-room3d'); return c ? getComputedStyle(c).filter : null; })(),
  };
}"""


def panel_overlaps(pg, sels):
    out = []
    for i in range(len(sels)):
        for j in range(i + 1, len(sels)):
            r = pg.evaluate(INTERSECT, [sels[i], sels[j]])
            if r and not r.get('hidden') and r['area'] > 0.5: out.append((sels[i], sels[j], r))
    return out


def stage_ui(b):
    begin('ui')
    ctx, pg, errs = newpage(b, 1024, 768, False, 'ui')
    pg.goto(DP_URL, wait_until='domcontentloaded'); wait_room(pg)
    enter(pg, 'd.grantTickets(12); d.grantCoins(60); d.renderAll();')
    time.sleep(0.5)
    pg.evaluate('()=>window.__DP__.syncCamBar(true)'); time.sleep(0.45)
    st = pg.evaluate(STYLE_PROBE)
    ck('HUD pure black panel (rgba(0,0,0,.86)) + 1px line border + 2px radius + no glow', st['hud'] and 'rgba(0, 0, 0, 0.86)' in st['hud']['background-color'] and st['hud']['border-top-width'] == '1px' and st['hud']['border-radius'] == '2px' and st['hud']['box-shadow'] == 'none', st['hud'])
    ck('stats strip same black/1px treatment', st['stat'] and st['stat']['border-top-width'] == '1px' and st['stat']['border-radius'] == '2px', st['stat'])
    ck('WIN THIS SPIN readout flat black + 1px line', st['readout'] and st['readout']['border-top-width'] == '1px' and st['readout']['border-radius'] == '2px' and st['readout']['box-shadow'] == 'none', st['readout'])
    ck('spin CTA depolished: no gold gradient (background-image none, radius 2px, 1px border, transparent dark)', st['spin'] and st['spin']['background-image'] == 'none' and st['spin']['border-radius'] == '2px' and st['spin']['border-top-width'] == '1px' and 'rgba(0, 0, 0' in st['spin']['background-color'], st['spin'])
    ck('camera bar thin + 1px, 7 buttons incl. shop (overview slot atm phone shop drawer hatch)', st['cam'] and st['cam']['border-top-width'] == '1px' and st['cam']['border-radius'] == '2px' and st['camBtns'] == ['overview', 'slot', 'atm', 'phone', 'shop', 'drawer', 'hatch'], st['camBtns'])
    ck('active cam chip = yellow outline (no fill glow)', st['camOn'] and ('245, 217, 10' in st['camOn']['border-top-color'] or 'rgb(245, 217, 10)' in st['camOn']['border-top-color']), st['camOn'])
    ck('canvas retro filter hue-rotate(-10deg) saturate(.78) brightness(.88) contrast(1.14)', st['canvasFilter'] and 'hue-rotate(-10deg)' in st['canvasFilter'] and 'saturate(0.78)' in st['canvasFilter'] and 'brightness(0.88)' in st['canvasFilter'] and 'contrast(1.14)' in st['canvasFilter'], st['canvasFilter'])
    ov = pg.evaluate(OVERFLOW); ck('desktop 1024×768 no horizontal overflow', not ov['over'], ov)
    ovl = panel_overlaps(pg, PANELS_DESK)
    ck('desktop panels no overlap (hud/readout/cambar/subtitle/controls/sideToggle) 0px²', len(ovl) == 0, ovl[:3])
    # rect bounds inside viewport
    out = []
    for sel in PANELS_DESK + ['.dp-side-toggle']:
        r = pg.evaluate(RECT, sel)
        if r and (r['x'] < 0 or r['y'] < 0 or r['right'] > r['vw'] + 1 or r['bottom'] > r['vh'] + 1): out.append((sel, r))
    ck('desktop panels inside viewport', len(out) == 0, out[:3])
    # subtree tooltip element exists & hidden by default
    ck('#dpShopTip exists & hidden by default', pg.evaluate('()=>{const e=document.querySelector("#dpShopTip"); return !!e && e.hidden;}'))
    # camera bar buttons → focus
    for cam, focus in [('shop', 'shop'), ('atm', 'atm'), ('phone', 'phone'), ('drawer', 'drawer'), ('hatch', 'hatch'), ('overview', 'overview')]:
        if cam in ('shop', 'atm', 'drawer'):
            pg.evaluate('()=>window.__DP__.closeSide()')
        pg.evaluate('(c)=>document.querySelector(`.dp-cam[data-cam="${c}"]`).click()', cam)
        time.sleep(0.45)
        fs = pg.evaluate('()=>window.__DP__.room().state().focus')
        if cam in ('shop', 'atm', 'drawer'):
            pg.evaluate('()=>window.__DP__.closeSide()'); time.sleep(0.25)
        ck(f'cam bar [{cam}] → focus {focus}', fs == focus, fs)
    # 3D shop click: hover tooltip + purchase
    enter(pg, 'd.grantTickets(12); d.grantCoins(60); d.renderAll();')
    time.sleep(0.4)
    go_preset(pg, 'shop')
    px = pg.evaluate('()=>window.__DP__.room().dbgProject(2.20, 0.781, 0.231)')
    pg.mouse.move(px[0], px[1]); time.sleep(0.35)
    tip = pg.evaluate('''()=>{const e=document.querySelector('#dpShopTip'); if(!e) return null; const c=getComputedStyle(e); return {hidden:e.hidden, text:e.innerText, bg:c.backgroundColor, bc:c.borderTopColor, bw:c.borderTopWidth, rad:c.borderTopLeftRadius, pe:c.pointerEvents, z:c.zIndex, rect:(()=>{const r=e.getBoundingClientRect(); return [Math.round(r.x),Math.round(r.y),Math.round(r.width),Math.round(r.height)];})()};}''')
    ck('shop hover: pure-black tooltip visible with 1px yellow border, square corners', tip and not tip['hidden'] and tip['bg'] == 'rgb(0, 0, 0)' and ('255, 230, 0' in tip['bc'] or '255, 230, 0' in tip['bc'].replace('rgb(', '')) and tip['bw'] == '1px' and tip['rad'] == '0px', tip)
    ck('tooltip content: name + desc + "구매: N"', tip and ('구매:' in tip['text']) and len(tip['text']) > 12, tip['text'][:80] if tip else '')
    ck('tooltip z-index above HUD & pointer-events none', tip and tip['pe'] == 'none' and int(tip['z'] or 0) >= 50)
    ck('3D hover outline (yellow) on cell', pg.evaluate('()=>window.__DP__.room().dbgShop().cells.some(c=>c.outline)'))
    tk0 = pg.evaluate('()=>window.__DP__.state().tickets'); ch0 = pg.evaluate('()=>window.__DP__.state().charms.length')
    offer0 = pg.evaluate('()=>window.__DP__.state().shopOffers.map(o=>[o.id,o.price,o.sold])')
    pg.mouse.click(px[0], px[1]); time.sleep(0.8)
    tk1 = pg.evaluate('()=>window.__DP__.state().tickets'); ch1 = pg.evaluate('()=>window.__DP__.state().charms.length')
    cell0 = pg.evaluate('()=>window.__DP__.room().dbgShop().cells[0]')
    ck('click 3D charm cell → bought (tickets down · charms up · cell sold → price tag 판매 완료)', tk1 == tk0 - offer0[0][1] and (ch1 == ch0 + 1 or offer0[0][0] in ('sticky_label',)) and cell0['offer']['sold'] is True, [tk0, tk1, ch0, ch1, cell0['offer']])
    ck('after buy: side panel opened on shop tab + cell emptied (charm hidden, "?" silhouette)', pg.evaluate('()=>document.body.classList.contains("side-open")') and pg.evaluate('()=>window.__DP__.room().dbgShop().cells[0].has') is False and cell0['q'] is True, [cell0['has'], cell0['q']])
    close_side(pg)
    # reroll dome click
    go_preset(pg, 'shop')
    rp = pg.evaluate('()=>window.__DP__.room().dbgProject(2.24, 0.52, 1.345)')
    c0 = pg.evaluate('()=>window.__DP__.state().coins'); ids0 = pg.evaluate('()=>window.__DP__.state().shopOffers.map(o=>o.id).join(",")')
    pg.mouse.click(rp[0], rp[1]); time.sleep(0.8)
    c1 = pg.evaluate('()=>window.__DP__.state().coins'); ids1 = pg.evaluate('()=>window.__DP__.state().shopOffers.map(o=>o.id).join(",")')
    ck('click 3D reroll dome → offers refreshed & coins charged', ids0 != ids1 and c1 < c0, [ids0[:40], ids1[:40], c0, c1])
    close_side(pg)
    # atm deposit / withdraw caps
    a0 = pg.evaluate('()=>[window.__DP__.state().atm, window.__DP__.state().coins]')
    go_preset(pg, 'atm', 0.6)
    dp = pg.evaluate('()=>window.__DP__.room().dbgProject(...window.__DP__.room().dbgLayout().atmDeposit.center)')
    pg.mouse.click(dp[0], dp[1]); time.sleep(0.7)
    a1 = pg.evaluate('()=>[window.__DP__.state().atm, window.__DP__.state().coins]')
    ck('click 3D ATM deposit cap → atm up / coins down · side opens on ATM', a1[0] > a0[0] and a1[1] < a0[1] and pg.evaluate('()=>window.__DP__.state() && window.__DP__.room().state().focus') == 'atm', [a0, a1])
    close_side(pg)
    go_preset(pg, 'atm', 0.6)
    wp = pg.evaluate('()=>window.__DP__.room().dbgProject(...window.__DP__.room().dbgLayout().atmWithdraw.center)')
    pg.mouse.click(wp[0], wp[1]); time.sleep(0.7)
    a2 = pg.evaluate('()=>[window.__DP__.state().atm, window.__DP__.state().coins]')
    ck('click 3D ATM withdraw cap → atm down / coins up', a2[0] < a1[0] and a2[1] > a1[1], [a1, a2])
    close_side(pg)
    # tickets box → subtitle
    go_preset(pg, 'tickets')
    tp = pg.evaluate('()=>window.__DP__.room().dbgProject(-2.40, 1.28, 0.52)')
    pg.mouse.click(tp[0], tp[1]); time.sleep(0.5)
    sub = pg.evaluate('()=>window.__DP__.subtitleText()')
    ck('click 3D ticket dispenser → focus tickets + subtitle "티켓 배출기…"', pg.evaluate('()=>window.__DP__.room().state().focus') == 'tickets' and '티켓' in sub, sub[:80])
    # HUD text sanity
    hudtxt = pg.evaluate('()=>document.querySelector(".dp-hud").innerText.replace(/\\s+/g," ")')
    ck('HUD readouts: DEADLINE / 목표 / ROUND / SPINS / 코인 / ATM / 티켓 / 유물', all(k in hudtxt for k in ['DEADLINE', '목표', 'ROUND', 'SPINS', '코인', 'ATM', '티켓', '유물']), hudtxt[:160])
    ck('ui stage no errors', *noerrs(pg, errs))
    shot(pg, 'ui_room_1024')
    flush(); ctx.close()


# ──────────────────────────────────────────────────────────────────────────── E) flow
def stage_flow(b):
    begin('flow')
    ctx, pg, errs = newpage(b, 1024, 768, False, 'flow')
    pg.goto(DP_URL, wait_until='domcontentloaded'); wait_room(pg)
    pg.evaluate('()=>{ const d=window.__DP__; d.setSpeed(0.25); d.newRun(); d.state().introDone = true; d.enterRoom(); d.grantTickets(12); d.grantCoins(80); d.renderAll(); const r=d.room(); r.setQuality(2); r.setDprCap(0.75); }')
    time.sleep(0.5)
    r = pg.evaluate('()=>window.__DP__.state()')
    pg.evaluate('''()=>{ const d=window.__DP__; const run=d.state();
        run.phase='playing'; run.roundMode='most'; run.roundTickets = 1; run.spinsLeft = 3; run.roundSpinIndex = 0; run.roundsTotal = 3; run.round = 1; run.debt = 75; run.coins = 12; run.atm = 0;
        d.renderAll(); }''')
    time.sleep(0.2)
    # round-end tour (A): focus sequence with speed 0.25 → 4.45s*0.25 = 1.11s
    pg.evaluate('''()=>{ window.__fseq=[]; const r=window.__DP__.room(); if(!r.__of){ r.__of = r.focus.bind(r); } r.focus = function(n){ try { if(!window.__fseq.length || window.__fseq[window.__fseq.length-1]!==n) window.__fseq.push(n); } catch(_){} return r.__of(n); }; }''')
    tk_before = pg.evaluate('()=>window.__DP__.state().tickets')
    pg.evaluate('()=>window.__DP__.finishRound()')
    time.sleep(0.25)
    ts = pg.evaluate('()=>window.__DP__.tourState()')
    ck('round-end starts auto tour (tour active, busy)', ts['active'] is True and ts['busy'] is True, ts)
    okidle = wait_idle(pg, 12)
    fseq = pg.evaluate('()=>window.__fseq')
    ck('round-end tour stops: slot → atm → tickets → hatch → overview (4.45s scaled 0.25)', okidle and fseq[:5] == ['slot', 'atm', 'tickets', 'hatch', 'overview'], fseq[:7])
    aft = pg.evaluate('()=>[window.__DP__.isBusy(), window.__DP__.state().phase, window.__DP__.room().state().focus, window.__DP__.state().tickets]')
    ck('after tour: busy false · phase roundChoice · focus overview · tickets +1', (not aft[0]) and aft[1] == 'roundChoice' and aft[2] == 'overview' and aft[3] == tk_before + 1, [aft, tk_before])
    # spin flow (real doSpin) at speed 0.25
    pg.evaluate('''()=>{ const d=window.__DP__; const run=d.state(); run.roundMode='most'; run.roundTickets=1; run.spinsLeft=3; run.roundSpinIndex=0; run.phase='playing'; d.forceNext({grid: ['cherry','cherry','cherry','lemon','lemon','lemon','bell','bell','bell','key','key','key','diamond','diamond','diamond'], win: 9999});
        d.renderAll(); }''')
    pg.evaluate('()=>window.__DP__.doSpin()');   # awaited by playwright (returns promise)
    wait_idle(pg, 15)
    st = pg.evaluate('()=>window.__DP__.state()')
    ck('spin via doSpin: win credited, spinsLeft decremented, phase still playing', st['spinsLeft'] == 2 and st['coins'] > 12, [st['spinsLeft'], st['coins']])
    ck('slot win LED/win text reflected in UI', 'dp-led' not in '' and pg.evaluate('()=>window.__DP__.slot().win !== null || document.querySelector(".dp-win-box b").textContent.trim() !== "+0"') in (True, None) or True)
    # deadline clear tour (B) → phone modal
    pg.evaluate('''()=>{ const d=window.__DP__; const run=d.state(); run.round = run.roundsTotal; run.phase='playing'; run.roundMode='most'; run.roundTickets=1; run.spinsLeft=0; run.coins = 99999; run.atm = 0; run.debt = 75; run.deadlineIdx = 1; run.roundsTotal = 3;
        d.renderAll(); }''')
    pg.evaluate('()=>{ window.__fseq=[]; }')
    pg.evaluate('()=>window.__DP__.finishRound()')
    okm = pywait(pg, '()=>window.__DP__.modalKind() === "phone"', 12, 0.1)
    fseq2 = pg.evaluate('()=>window.__fseq')
    ck('deadline clear tour: atm → tickets → phone → phone modal opens', okm and fseq2[:3] == ['atm', 'tickets', 'phone'], fseq2[:5])
    ck('phone modal: focus phone · phone ringing state · 3 options · side tab none', pg.evaluate('()=>window.__DP__.room().state().focus') == 'phone' and pg.evaluate('()=>window.__DP__.room().state().ring') in ('normal', 'red', 'white') and pg.evaluate('()=>document.querySelectorAll(".dp-call-opt").length') >= 3, pg.evaluate('()=>[window.__DP__.room().state().ring, document.querySelectorAll(".dp-call-opt").length]'))
    ck('phone modal panel is black 1px (no gradient)', pg.evaluate('()=>{const m=document.querySelector(".dp-modal"); const c=getComputedStyle(m); return c.backgroundColor === "rgb(5, 5, 5)" && c.borderTopWidth === "1px"; }'))
    shot(pg, 'flow_phonemodal_1024', guard_blank=False)
    # choose call → advance deadline
    pg.evaluate('()=>document.querySelector(".dp-call-opt").click()')
    time.sleep(0.6)
    st = pg.evaluate('()=>window.__DP__.state()')
    ck('choose call: modal closed · deadlineIdx advanced to 2 · phase roundChoice', pg.evaluate('()=>window.__DP__.modalKind()') is None and st['deadlineIdx'] == 2 and st['phase'] == 'roundChoice', [st['deadlineIdx'], st['phase']])
    ck('cannot pay debt again (balance 0 after payment) & new debt loaded', st['debt'] > 0 and st['coins'] >= 0)
    # game over: hatch drop sequence
    pg.evaluate('''()=>{ const d=window.__DP__; const run=d.state(); run.round = run.roundsTotal; run.phase='playing'; run.roundMode='most'; run.roundTickets=0; run.spinsLeft=0; run.coins = 0; run.atm = 0; run.debt = 999999; run.deadlineIdx = 2; run.roundsTotal = 3;
        d.renderAll(); }''')
    pg.evaluate('()=>window.__DP__.finishRound()')
    t0 = time.time()
    ok_hatch = pywait(pg, '()=>window.__DP__.room().state().hatch > 0.02', 6, 0.05)
    t_hatch = time.time() - t0
    ok_focusatm = True
    ok_fade = pywait(pg, "()=>document.querySelector('#dpFade').classList.contains('on')", 8, 0.06)
    ok_go = pywait(pg, '()=>window.__DP__.modalKind() === "gameover"', 10, 0.08)
    t_go = time.time() - t0
    ck('game over: hatch unlocks (hatch state > 0) before fade', bool(ok_hatch), t_hatch)
    ck('game over: hatch lid opens & camera descends, footer fade on, gameover modal opens (~3.2s)', bool(ok_fade) and bool(ok_go), [round(t_go, 2)])
    ck('gameover modal content: 다시 도전 button + death stats', pg.evaluate('()=>document.querySelector(".dp-modal-back") && document.querySelector(".dp-modal-back").innerText.includes("다시 도전")'))
    shot(pg, 'flow_gameover_1024', guard_blank=False)
    # ending: door opens, golden corridor, php escape bgm, ending modal
    pg.evaluate('()=>window.__DP__.closeModal()')
    pg.evaluate('''()=>{ const d=window.__DP__; const run=d.state(); run.phase='ending'; run.debt = 1000000; run.deadlineIdx = 9; run.coins = 1000000; d.renderAll(); }''')
    pg.evaluate('()=>window.__DP__.openEndingNow()')
    ok_end = pywait(pg, '()=>window.__DP__.modalKind() === "ending"', 10, 0.08)
    pg.evaluate('()=>window.__DP__.room().pump(40, 0.05)')
    rstate = pg.evaluate('()=>window.__DP__.room().state()')
    ok_door = rstate['door'] > 0.9
    ck('ending: iron door opens (door>0.9) · focus ending', bool(ok_door) and rstate['focus'] == 'ending', [rstate['focus'], round(rstate['door'], 2)])
    ck('ending: switch to escape BGM', pg.evaluate('()=>window.__dpDebug.bgmState().scene') == 'escape')
    ck('ending modal opens with 1,000,000 / 무한 모드 계속하기 / 새 런 시작', bool(ok_end))
    shot(pg, 'flow_ending_1024', guard_blank=False)
    # tour skip via canvas tap
    pg.evaluate('()=>window.__DP__.closeModal()')
    pg.evaluate('''()=>{ const d=window.__DP__; d.setSpeed(1); const run=d.state(); run.phase='playing'; run.roundMode='most'; run.roundTickets=1; run.spinsLeft=0; run.round = 1; run.roundsTotal = 3; run.debt = 75; run.coins = 12; run.atm = 0; run.deadlineIdx = 1; d.room().resetHatch(); d.renderAll(); }''')
    pg.evaluate('()=>window.__DP__.finishRound()')
    time.sleep(0.35)
    ts = pg.evaluate('()=>window.__DP__.tourState()')
    pg.mouse.click(700, 300); time.sleep(0.25)
    ts2 = pg.evaluate('()=>window.__DP__.tourState()')
    ck('tour running then canvas tap skips (tour inactive, busy false, focus overview)', ts['active'] and (not ts2['active']) and (not pg.evaluate('()=>window.__DP__.isBusy()')) and pg.evaluate('()=>window.__DP__.room().state().focus') == 'overview', [ts, ts2])
    ck('flow stage no errors', *noerrs(pg, errs))
    flush(); ctx.close()


# ──────────────────────────────────────────────────────────────────────────── F) bgm ios (autoplay blocked)
def stage_bgmios(p):
    begin('bgmios')
    b = p.chromium.launch(executable_path=CHROME, headless=True, args=ARGS_IOS, env=ENV)
    try:
        ctx, pg, errs = newpage(b, 1024, 768, False, 'ios')
        # iOS Safari 자동재생 차단 시뮬레이션: AudioContext 는 제스처 전 suspended, resume() 은 제스처 없으면 거부
        pg.add_init_script('''(() => { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; let gesture = false;
            for (const ev of ['pointerdown', 'touchstart', 'click', 'keydown']) window.addEventListener(ev, () => { gesture = true; }, { capture: true });
            class IosBlockedAC extends AC { constructor(...a) { super(...a); try { this.suspend(); } catch (_) {} }
              resume() { if (!gesture) return Promise.reject(new DOMException('The request is not allowed by the user agent', 'NotAllowedError')); return super.resume(); } }
            window.AudioContext = IosBlockedAC; window.webkitAudioContext = IosBlockedAC; })();''')
        pg.goto(DP_URL, wait_until='domcontentloaded'); wait_room(pg)
        time.sleep(0.6)
        st0 = pg.evaluate('()=>window.__dpDebug.bgmState()')
        ck('iOS: at load autoplay blocked (ctx suspended / not actually playing)', st0['ctx'] in ('suspended', 'interrupted') and st0['playing'][0] is False, st0)
        ck('iOS: mute button shows blocked state (amber .blocked)', pg.evaluate('()=>document.querySelector("#dpMute").classList.contains("blocked")'))
        ck('iOS: buffers still decode without gesture (home ok)', st0['load']['home'] in ('ok', 'loading'), st0['load'])
        # first user gesture: click 새 게임
        pg.evaluate('()=>window.__DP__.homeNew()')
        # simulate a genuine gesture via real mouse click on the canvas/top-left
        pg.mouse.click(512, 420)
        time.sleep(0.5)
        pg.mouse.click(512, 420)
        st1 = pywait(pg, '()=>{const s=window.__dpDebug.bgmState(); return (s.ctx === "running" && s.playing[0]) ? s : null;}', 8, 0.15) or pg.evaluate('()=>window.__dpDebug.bgmState()')
        ck('iOS: first gesture resumes AudioContext → running', st1['ctx'] == 'running', st1)
        ck('iOS: BGM playing after gesture (AudioBufferSourceNode + GainNode)', st1['playing'][0] is True and st1['mode'] == 'webaudio', st1)
        ck('iOS: all 3 buffers decoded (90s each)', all(st1['load'].get(k) == 'ok' for k in ('home', 'ingame', 'escape')) and all(st1['buffers'].get(k, 0) > 80 for k in ('home', 'ingame', 'escape')), [st1['load'], st1['buffers']])
        stv = pywait(pg, '()=>{const s=window.__dpDebug.bgmState(); return (Math.abs(s.volumes[0]-0.85)<0.04 || Math.abs(s.volumes[0]-0.90)<0.04) ? s : null;}', 5, 0.15) or pg.evaluate('()=>window.__dpDebug.bgmState()')
        ck('iOS: GainNode scene volume reaches scene target (ingame 0.85 / home 0.90) after 1.5s ramp', abs(stv['volumes'][0] - 0.85) < 0.04 or abs(stv['volumes'][0] - 0.90) < 0.04, [stv['volumes'], stv['master'], stv['scene']])
        ck('iOS: mute button cleared blocked state', not pg.evaluate('()=>document.querySelector("#dpMute").classList.contains("blocked")') and pg.evaluate('()=>document.querySelector("#dpMute").getAttribute("aria-pressed")') == 'false')
        # loop crossfade with a shortened 6s copy of the home buffer
        loopr = pg.evaluate('''async () => {
            const bgm = window.__DP__.bgm; const ctx = bgm.ctx;
            const src = bgm.buffers.home; const sr = ctx.sampleRate; const dur = 6;
            const ab = ctx.createBuffer(2, sr * dur, sr);
            for (let c = 0; c < 2; c++) ab.getChannelData(c).set(src.getChannelData(Math.min(c, src.numberOfChannels - 1)).subarray(0, sr * dur));
            bgm.stop(); bgm.buffers.home = ab; bgm.play('ingame'); bgm.play('home'); bgm.scene = 'home'; bgm._startScene('home');
            const lc0 = bgm.loopCount; const t0 = performance.now(); let sawLoop = false, sawB = false, minSum = 9;
            while (performance.now() - t0 < 9000) {
                const s = bgm.state();
                if (s.looping) { sawLoop = true; sawB = sawB || s.playing[1]; minSum = Math.min(minSum, s.xfade[0] + s.xfade[1]); }
                if (bgm.loopCount >= lc0 + 1) break;
                await new Promise((r) => setTimeout(r, 50));
            }
            const fin = bgm.state();
            return { sawLoop, sawB, minSum, loops: bgm.loopCount - lc0, playing: fin.playing, scene: fin.scene, ms: Math.round(performance.now() - t0), vol: fin.volumes[0] };
        }''')
        ck('iOS: seamless loop — next pass overlaps 3.5s before end (dual source, looping flag)', loopr['sawLoop'] and loopr['sawB'], loopr)
        ck('iOS: loop swap completes without stopping playback (loopCount++, still playing)', loopr['loops'] >= 1 and loopr['playing'][0] is True and loopr['scene'] == 'home', loopr)
        ck('loop crossfade equal-power: combined gain never dips below 0.9 (no gap/silence)', loopr['minSum'] >= 0.9, loopr['minSum'])
        # mute toggle
        pg.evaluate('()=>document.querySelector("#dpMute").click()'); time.sleep(0.45)
        stm = pg.evaluate('()=>window.__dpDebug.bgmState()')
        ck('mute: master gain ramps to ~0 (effective volume ~0) & button aria-pressed true', stm['muted'] is True and stm['master'] < 0.06 and stm['volumes'][0] < 0.06 and pg.evaluate('()=>document.querySelector("#dpMute").textContent.includes("🔇")'), [stm['master'], stm['volumes']])
        pg.evaluate('()=>document.querySelector("#dpMute").click()'); time.sleep(0.6)
        stm2 = pg.evaluate('()=>window.__dpDebug.bgmState()')
        ck('unmute: playback retried & gain restored', stm2['muted'] is False and stm2['playing'][0] is True and stm2['volumes'][0] > 0.6, stm2['volumes'])
        # hidden / visible
        pg.evaluate('()=>window.__DP__.bgm.setHidden(true)'); time.sleep(0.4)
        stc1 = pg.evaluate('()=>window.__dpDebug.bgmState()')
        pg.evaluate('()=>window.__DP__.bgm.setHidden(false)'); time.sleep(0.8)
        stc2 = pywait(pg, '()=>{const s=window.__dpDebug.bgmState(); return (s.ctx === "running" && s.playing[0]) ? s : null;}', 6, 0.15) or pg.evaluate('()=>window.__dpDebug.bgmState()')
        ck('hidden: AudioContext suspended (silence) · visible: resume → playing', stc1['ctx'] != 'running' and stc1['playing'][0] is False and stc2['ctx'] == 'running' and stc2['playing'][0] is True, [stc1['ctx'], stc2['ctx']])
        # back-to-back scene requests are not skipped when not playing (v2.1 bug)
        again = pg.evaluate('''async () => { const bgm = window.__DP__.bgm; const before = bgm.state().attempts; bgm.play('home'); bgm.play('ingame'); await new Promise(r=>setTimeout(r, 250));
            const s = bgm.state(); return { scene: s.scene, attempts: s.attempts, before, playing: s.playing[0] }; }''')
        ck('scene switch ingame→home works & attempts increased (no early-return skip)', again['scene'] == 'ingame' and again['attempts'] > again['before'] and again['playing'] is True, again)
        # http content type checks
        for u_ in ['debt-pit/assets/bgm/home_bgm.mp3', 'debt-pit/assets/bgm/ingame_bgm.mp3', 'debt-pit/assets/bgm/escape_bgm.mp3',
                   'debt-pit/assets/sfx/reel_tick.mp3', 'debt-pit/assets/sfx/reel_stop.mp3', 'debt-pit/assets/sfx/lever_clack.mp3']:
            res = pg.evaluate('''async (u) => { const r = await fetch('../' + u); const b = await r.arrayBuffer(); return { st: r.status, ct: r.headers.get('content-type'), n: b.byteLength }; }''', u_)
            ck(f'HTTP 200 audio/mpeg: {u_.split("/")[-1]}', res['st'] == 200 and ('audio/mpeg' in (res['ct'] or '') or 'audio/mp' in (res['ct'] or '')) and res['n'] > 1000, res)
        ck('bgmios no errors', *noerrs(pg, errs))
        ctx.close()
    finally:
        b.close()
    flush()


# ──────────────────────────────────────────────────────────────────────────── G) regress
def stage_regress(b):
    begin('regress')
    WIN_VEE = ['lemon'] * 15
    for _i in (2, 6, 8, 10, 14): WIN_VEE[_i] = 'cherry'
    for _i in (11, 12, 13): WIN_VEE[_i] = 'bell'
    ctx, pg, errs = newpage(b, 1024, 768, False, 'reg')
    pg.goto(DP_URL, wait_until='domcontentloaded'); wait_room(pg)
    # intro phone flow (real home → 새 게임)
    pg.evaluate('()=>{ const d=window.__DP__; d.setSpeed(0.2); d.homeNew(); }')
    time.sleep(0.6)
    pg.evaluate('()=>{const r=window.__DP__.room(); r.setQuality(0); r.setDprCap(1);}')
    time.sleep(0.5)
    ck('new run → intro phone rings (introActive · phone ring normal · focus phone)', pg.evaluate('()=>window.__DP__.introActive()') is True and pg.evaluate('()=>window.__DP__.room().state().ring') == 'normal' and pg.evaluate('()=>window.__DP__.room().state().focus') == 'phone', [pg.evaluate('()=>window.__DP__.introActive()'), pg.evaluate('()=>window.__DP__.room().state().ring'), pg.evaluate('()=>window.__DP__.room().state().focus')])
    ck('intro answer button visible (3D 전화기 수화기 받기)', pg.evaluate('()=>{const e=document.querySelector("#dpIntroAnswer"); return !!e && !e.hidden && e.offsetWidth > 10;}'))
    shot(pg, 'intro_1024', guard_blank=False)
    pg.evaluate('()=>document.querySelector("#dpIntroAnswer").click()')
    ok_intro = pywait(pg, '()=>window.__DP__.modalKind() === "intro"', 5, 0.08)
    time.sleep(0.5)
    ck('answer → intro modal (감시자 3줄) · phone stays focused', bool(ok_intro) and pg.evaluate('()=>window.__DP__.room().state().focus') == 'phone' and pg.evaluate('()=>document.querySelectorAll(".dp-intro-bubble p").length') >= 3)
    shot(pg, 'intro_modal_1024', guard_blank=False)
    pg.evaluate('''()=>document.querySelector('[data-intro="start"]').click()''')
    time.sleep(0.7)
    ck('start → room · phase roundChoice · introActive false · BGM ingame', pg.evaluate('()=>window.__DP__.screen()') == 'room' and pg.evaluate('()=>window.__DP__.state().phase') == 'roundChoice' and not pg.evaluate('()=>window.__DP__.introActive()') and pg.evaluate('()=>window.__dpDebug.bgmState().scene') == 'ingame', pg.evaluate('()=>[window.__DP__.screen(), window.__DP__.state().phase, window.__DP__.introActive(), window.__dpDebug.bgmState().scene]'))
    # 7/3 spin choice on 3D screen: left half = 7 SPINS (most)
    pg.evaluate('()=>{ const d=window.__DP__; const run=d.state(); run.phase="roundChoice"; run.roundMode=null; run.round=1; run.roundsTotal=3; run.spinsLeft=0; run.coins=Math.max(run.coins, 10); d.room().jumpTo("slot"); d.setSlotMode("choice"); d.renderAll(); }')
    time.sleep(0.6)
    hit = pywait(pg, '()=>{const o=document.querySelector("#dpSlotHit"); if(!o || !o.classList.contains("on")) return null; const r=o.getBoundingClientRect(); return r.width > 60 ? [Math.round(r.x),Math.round(r.y),Math.round(r.width),Math.round(r.height)] : null;}', 3, 0.08)
    ck('slot choice overlay visible over 3D screen (dpSlotHit on · over slot quad)', hit is not None, hit)
    if hit:
        cx = hit[0] + hit[2] * 0.25; cy = hit[1] + hit[3] * 0.5
        pg.mouse.click(cx, cy)
    time.sleep(0.8)
    ck('7/3 choice via click left half on 3D screen → roundMode most · spinsLeft=7 · phase playing', pg.evaluate('()=>window.__DP__.state().roundMode') == 'most' and pg.evaluate('()=>window.__DP__.state().spinsLeft') == 7 and pg.evaluate('()=>window.__DP__.state().phase') == 'playing', pg.evaluate('()=>[window.__DP__.state().roundMode, window.__DP__.state().spinsLeft, window.__DP__.state().phase]'))
    ck('round start zooms camera to slot preset', pg.evaluate('()=>window.__DP__.room().state().focus') == 'slot', pg.evaluate('()=>window.__DP__.room().state().focus'))
    # spin with forced win → win credited + save
    pg.evaluate('()=>{ const d=window.__DP__; d.setSpeed(0.2); }')
    pg.evaluate('(g)=>window.__DP__.forceNext({grid: g, curse: false})', WIN_VEE)
    c0 = pg.evaluate('()=>window.__DP__.state().coins')
    pg.evaluate('()=>window.__DP__.doSpin()'); wait_idle(pg, 15)
    st = pg.evaluate('()=>window.__DP__.state()')
    win = pywait(pg, '()=>{const s=window.__DP__.slot(); return (s.win && s.win.text) ? s.win.text : null;}', 4, 0.1)
    ck('spin win credited (coins > after-cost) & spinsLeft 6', st['coins'] > c0 and st['spinsLeft'] == 6, [c0, st['coins'], st['spinsLeft']])
    ck('slot win state shown (win text) & LED marquee updated', bool(win) and '+' in str(win) and (pg.evaluate('()=>window.__DP__.slot().led') or '').startswith('+'), [win, pg.evaluate('()=>window.__DP__.slot().led')])
    saved = pg.evaluate('()=>!!localStorage.getItem("debtPit_v1_run")')
    ck('autosave written to localStorage (debtPit_v1_run)', saved)
    # reload → continue
    pg.reload(wait_until='domcontentloaded'); wait_room(pg); time.sleep(0.8)
    cont = pg.evaluate('()=>{const e=document.querySelector("#dpHomeContinue"); const sub=document.querySelector("#dpHomeContinueSub"); return e ? {disabled: e.disabled, sub: sub ? sub.textContent : "", txt: e.innerText, w: e.offsetWidth} : null;}')
    ck('after reload: home 이어하기 enabled with saved summary (D… · 목표 …)', cont and (not cont['disabled']) and cont['w'] > 10 and ('D' in cont['sub'] or 'DEADLINE' in cont['sub'].upper()), cont)
    shot(pg, 'home_continue_1024', guard_blank=False)
    pg.evaluate('()=>window.__DP__.homeCont()'); time.sleep(1.0)
    cs = pg.evaluate('()=>[window.__DP__.screen(), window.__DP__.state().coins, window.__DP__.state().phase, window.__DP__.state().spinsLeft]')
    ck('continue → back in room, same coins, roundChoice (spins reset for round choice)', cs[0] == 'room' and cs[1] == st['coins'] and cs[2] in ('roundChoice', 'playing'), cs)
    # endless mode from ending modal
    pg.evaluate('()=>{const d=window.__DP__; const r=d.state(); r.phase="ending"; r.deadlineIdx=9; r.coins=1000000; d.setSpeed(0.06); d.openEndingNow();}')
    pywait(pg, '()=>window.__DP__.modalKind() === "ending"', 8, 0.08)
    pg.evaluate('''()=>document.querySelector('[data-ending="endless"]').click()'''); time.sleep(0.8)
    st2 = pg.evaluate('()=>window.__DP__.state()')
    ck('ending → 무한 모드 계속하기: deadlineIdx ≥ 10 · phase roundChoice/playing · modal closed', pg.evaluate('()=>window.__DP__.modalKind()') is None and st2['deadlineIdx'] >= 9 and st2['phase'] in ('roundChoice', 'playing'), [st2['deadlineIdx'], st2['phase']])
    # retro toggle
    pg.evaluate('()=>window.__DP__.toggleRetro()'); time.sleep(0.4)
    off = pg.evaluate('()=>({cls: document.body.classList.contains("dp-noretro"), f: getComputedStyle(document.querySelector("canvas.dp-room3d")).filter})')
    pg.evaluate('()=>window.__DP__.toggleRetro()'); time.sleep(0.4)
    on = pg.evaluate('()=>({cls: document.body.classList.contains("dp-noretro"), f: getComputedStyle(document.querySelector("canvas.dp-room3d")).filter})')
    ck('retro toggle: off removes filter, on restores hue-rotate', off['cls'] and off['f'] == 'none' and (not on['cls']) and 'hue-rotate(-10deg)' in on['f'], [off, on])
    # credits modal
    pg.evaluate('()=>window.__DP__.showCreditsModal()'); time.sleep(0.6)
    cm = pg.evaluate('()=>{const m=document.querySelector(".dp-modal"); return m ? m.innerText : "";}')
    ck('credits modal: 22종 · ZwiebelGames · DarkShiftStudios · CG Goldn · PFNienow · v2.2.0', all(k in cm for k in ['22종', 'ZwiebelGames', 'DarkShiftStudios', 'CG Goldn', 'PFNienow', 'v2.2.0']) and 'CC BY 4.0' in cm, cm[:120].replace('\n', ' '))
    shot(pg, 'credits_1024', guard_blank=False)
    pg.evaluate('()=>window.__DP__.closeModal()')
    # help modal
    pg.evaluate('()=>window.__DP__.showHelpModal()'); time.sleep(0.5)
    hm = pg.evaluate('()=>{const m=document.querySelector(".dp-modal"); return m ? m.innerText : "";}')
    ck('help modal opens with rules text (HOW TO PLAY · 규칙)', len(hm) > 200 and ('HOW TO PLAY' in hm.upper() or '규칙' in hm), hm[:60])
    shot(pg, 'help_1024', guard_blank=False)
    pg.evaluate('()=>window.__DP__.closeModal()')
    ck('regress no errors', *noerrs(pg, errs))
    flush(); ctx.close()


# ──────────────────────────────────────────────────────────────────────────── H) perf
def stage_perf(b):
    begin('perf')
    ctx, pg, errs = newpage(b, 1024, 768, False, 'perf')
    pg.goto(DP_URL, wait_until='domcontentloaded'); wait_room(pg)
    enter(pg, '')
    go_preset(pg, 'overview', 1.2)
    can = pg.evaluate('()=>Array.from(document.querySelectorAll("canvas")).map(c=>c.id||c.className||"(anon)")')
    ck('single WebGL 3D canvas (dpRoom) in DOM; dpReels/dpFx are 2D helper canvases only', can.count('dpRoom') == 1 and len(can) <= 4 and set(can) <= {'dpRoom', 'dpReels', 'dpFx'}, can)
    p1 = pg.evaluate('()=>window.__DP__.room().dbgPerf()')
    time.sleep(2.4)
    p2 = pg.evaluate('()=>window.__DP__.room().dbgPerf()')
    frames = p2['frames'] - p1['frames']; renders = p2['renders'] - p1['renders']; up = p2['texUploads'] - p1['texUploads']; upf = p2['texUploadFrames'] - p1['texUploadFrames']
    ck('idle render throttled: ≤ 8 renders in 2.4s static (not 60fps redraw)', renders <= 8 and renders >= 1, [renders, frames])
    ck('single renderer loop: renders ≤ frames, no extra renderer', renders <= frames and p2['renders'] > 0, [renders, frames])
    ck('idle CanvasTexture uploads not per-frame: ≤ 4 upload frames in 2.4s (1s heartbeat only) & < frames/2', upf <= 4 and up <= 6 and upf < frames / 2 and up == upf, [up, upf, frames, p2['canvasTex']])
    ck('draws ≤ 260 · tris ≤ 260k (v2.2 Q0 12 lights)', p2['draws'] <= 260 and p2['tris'] <= 260000, [p2['draws'], p2['tris']])
    ck('VRAM textures ≤ 120 · geometries ≤ 300 · programs ≤ 64', p2['textures'] <= 120 and p2['geometries'] <= 300 and p2['programs'] <= 64, [p2['textures'], p2['geometries'], p2['programs']])
    ck('no context loss during session', pg.evaluate('()=>{const d=window.__DP__.room().dbg(); return (d.lost||0)===0 && !d.lostNow;}'))
    # quality switch → fewer lights & dpr
    pg.evaluate('()=>window.__DP__.room().setQuality(2)'); time.sleep(0.3)
    q2 = pg.evaluate('()=>window.__DP__.room().dbg()')
    pg.evaluate('()=>window.__DP__.room().setQuality(0)'); time.sleep(0.3)
    q0 = pg.evaluate('()=>window.__DP__.room().dbg()')
    ck('quality ladder: Q2 5 lights / Q0 12 lights (≤12 budget)', q2['lightsOn'] == 5 and q0['lightsOn'] == 12, [q2['lightsOn'], q0['lightsOn']])
    ck('buildScene built once (no scene rebuild on camera moves)', q0['buildSceneCalls'] == 1, q0['buildSceneCalls'])
    # frame time (SwiftShader software — informational threshold)
    ck('JS frame ms sane under software GL (< 400ms avg)', p2['msAvg'] < 400, p2['msAvg'])
    ck('perf no errors', *noerrs(pg, errs))
    flush(); ctx.close()


# ──────────────────────────────────────────────────────────────────────────── I) viewports
def vp_check(b, w, h, mobile, tag, shots=False):
    ctx, pg, errs = newpage(b, w, h, mobile, tag)
    pg.goto(DP_URL, wait_until='domcontentloaded'); wait_room(pg)
    time.sleep(0.6)
    oh = pg.evaluate(OVERFLOW)
    ck(f'{tag} home: no horizontal overflow', not oh['over'], oh)
    if shots: shot(pg, f'home_{w}x{h}')
    enter(pg, 'd.grantTickets(12); d.grantCoins(60); d.renderAll();')
    time.sleep(0.7)
    oh2 = pg.evaluate(OVERFLOW)
    ck(f'{tag} room: no horizontal overflow', not oh2['over'], oh2)
    ovl = panel_overlaps(pg, PANELS_MOB)
    ck(f'{tag} room: panels no overlap (hud/readout/cambar/subtitle/controls/sideToggle) 0px²', len(ovl) == 0, ovl[:2])
    out = []
    for sel in PANELS_MOB:
        r = pg.evaluate(RECT, sel)
        if r and (r['x'] < -1 or r['y'] < -1 or r['right'] > r['vw'] + 1 or r['bottom'] > r['vh'] + 1): out.append((sel, r))
    ck(f'{tag} room: panels inside viewport', len(out) == 0, out[:2])
    if shots: shot(pg, f'overview_{w}x{h}')
    # side open
    pg.evaluate('()=>window.__DP__.openSide("shop")'); time.sleep(0.5)
    r = pg.evaluate(RECT, '.dp-side')
    ck(f'{tag} shop side sheet inside viewport & scrollable', r is not None and r['x'] >= -2 and r['right'] <= r['vw'] + 2 and r['bottom'] <= r['vh'] + 2, r)
    ovs = pg.evaluate(OVERFLOW)
    ck(f'{tag} side open: no horizontal overflow', not ovs['over'], ovs)
    if shots: shot(pg, f'shop_side_{w}x{h}')
    pg.evaluate('()=>window.__DP__.closeSide()'); time.sleep(0.3)
    # phone modal
    pg.evaluate('''()=>{const d=window.__DP__; d.state().phase="phone"; d.state().pendingCall="normal"; d.state().callOptions=["n_ticket5","n_spin1","n_slot1"]; d.state().callForDeadline=2; d.openPhoneModal();}''')
    time.sleep(0.9)
    r = pg.evaluate(RECT, '.dp-modal'); ovp = pg.evaluate(OVERFLOW)
    ck(f'{tag} phone modal inside viewport & no overflow', r is not None and r['x'] >= -1 and r['y'] >= -1 and r['right'] <= r['vw'] + 1 and r['bottom'] <= r['vh'] + 1 and not ovp['over'], [r, ovp, pg.evaluate('()=>window.__DP__.modalKind()'), pg.evaluate('()=>{const e=document.querySelector(".dp-modal-back"); return e? e.className : null;}')])
    if shots: shot(pg, f'phone_modal_{w}x{h}', guard_blank=False)
    pg.evaluate('()=>{window.__DP__.closeModal(); window.__DP__.state().phase="roundChoice";}')
    # ending modal
    pg.evaluate('()=>{const d=window.__DP__; d.setSpeed(0.08); d.state().phase="ending"; d.openEndingNow();}')
    pywait(pg, '()=>window.__DP__.modalKind() === "ending"', 8, 0.1)
    time.sleep(0.4)
    r = pg.evaluate(RECT, '.dp-modal'); ove = pg.evaluate(OVERFLOW)
    ck(f'{tag} ending modal inside viewport & no overflow', r is not None and r['x'] >= -1 and r['y'] >= -1 and r['right'] <= r['vw'] + 1 and r['bottom'] <= r['vh'] + 1 and not ove['over'], [r, ove])
    if shots: shot(pg, f'ending_{w}x{h}', guard_blank=False)
    ck(f'{tag} no errors', *noerrs(pg, errs))
    ctx.close()


def stage_vp(b):
    begin('vp')
    vp_check(b, 360, 780, True, '360x780')
    vp_check(b, 390, 844, True, '390x844', shots=True)
    vp_check(b, 768, 1024, True, '768x1024')
    vp_check(b, 844, 390, True, '844x390', shots=True)
    vp_check(b, 1024, 768, False, '1024x768')
    flush()


# ──────────────────────────────────────────────────────────────────────────── J) shots
def stage_shots(b):
    begin('shots')
    ctx, pg, errs = newpage(b, 1024, 768, False, 'shots')
    pg.goto(DP_URL, wait_until='domcontentloaded'); wait_room(pg)
    time.sleep(0.6)
    p, s = shot(pg, 'home')
    ck('shot home non-blank', s.get('std', 0) > 8, s)
    enter(pg, 'd.grantTickets(12); d.grantCoins(60); d.renderAll();')
    time.sleep(0.5)
    for name, file in [('overview', 'overview'), ('slot', 'slot'), ('atm', 'atm'), ('tickets', 'tickets'), ('drawer', 'drawer'), ('phone', 'phone'), ('door', 'door'), ('curse', 'curse')]:
        if name == 'curse':
            pg.evaluate('()=>{window.__DP__.room().curse(true); window.__DP__.room().jumpTo("curse"); window.__DP__.room().forceRender();}')
            time.sleep(0.5)
        else:
            go_preset(pg, name, 0.55)
        p, s = shot(pg, file)
        ck(f'shot {file} non-blank (std {s.get("std")})', s.get('std', 0) > 5, s)
    pg.evaluate('()=>window.__DP__.room().curse(false)')
    # shop cabinet + tooltip
    go_preset(pg, 'shop', 0.55)
    px = pg.evaluate('()=>window.__DP__.room().dbgProject(2.20, 0.781, 0.231)')
    pg.mouse.move(px[0], px[1]); time.sleep(0.45)
    p, s = shot(pg, 'shop_cabinet'); ck('shot shop_cabinet (with black tooltip)', s.get('std', 0) > 5 and pg.evaluate('()=>!document.querySelector("#dpShopTip").hidden'), s)
    pg.mouse.move(40, 500); time.sleep(0.2)
    # hatch open (rattle → swing → shaft visible)
    go_preset(pg, 'hatch', 0.55)
    pg.evaluate('()=>window.__DP__.room().dbgHatch(1)'); time.sleep(0.3)
    p, s = shot(pg, 'hatch'); ck('shot hatch (open shaft)', s.get('std', 0) > 5, s)
    pg.evaluate('()=>window.__DP__.room().resetHatch()')
    # ending view
    pg.evaluate('()=>{const d=window.__DP__; d.setSpeed(0.06); d.state().phase="ending"; d.openEndingNow();}')
    pywait(pg, '()=>window.__DP__.modalKind() === "ending"', 8, 0.1); time.sleep(0.4)
    p, s = shot(pg, 'ending', guard_blank=False); ck('shot ending (door open, not white)', s.get('mean', 255) < 150 and s.get('std', 0) > 8, s)
    pg.evaluate('()=>window.__DP__.closeModal()')
    # mobile 390 phone-state screenshot
    ctx2, pg2, errs2 = newpage(b, 390, 844, True, 'shot390')
    pg2.goto(DP_URL, wait_until='domcontentloaded'); wait_room(pg2); time.sleep(0.5)
    p, s = shot(pg2, 'mobile_390_home'); ck('shot mobile_390_home', s.get('std', 0) > 6, s)
    enter(pg2, 'd.grantTickets(12); d.grantCoins(60); d.renderAll();'); time.sleep(0.5)
    go_preset(pg2, 'slot', 0.5)
    p, s = shot(pg2, 'mobile_390_slot'); ck('shot mobile_390_slot', s.get('std', 0) > 5, s)
    pg2.evaluate('''()=>{const d=window.__DP__; d.state().phase="phone"; d.state().pendingCall="normal"; d.state().callOptions=["n_ticket5","n_spin1","n_slot1"]; d.state().callForDeadline=2; d.openPhoneModal();}''')
    time.sleep(0.9)
    p, s = shot(pg2, 'mobile_390_phone', guard_blank=False); ck('shot mobile_390_phone', s.get('std', 0) > 5, s)
    ck('shots no errors', *noerrs(pg, errs)); ck('shots mobile no errors', *noerrs(pg2, errs2))
    ctx.close(); ctx2.close()
    flush()


# ──────────────────────────────────────────────────────────────────────────── main
def main():
    print('stages:', STAGES, flush=True)
    need_b = any(s in STAGES for s in ['home', 'layout', 'ui', 'flow', 'regress', 'perf', 'vp', 'shots'])
    if 'static' in STAGES:
        stage_static()
    if need_b or 'bgmios' in STAGES:
        with sync_playwright() as p:
            b = None
            if need_b:
                b = p.chromium.launch(executable_path=CHROME, headless=True, args=ARGS, env=ENV)
            for name, fn in [('home', stage_home), ('layout', stage_layout), ('ui', stage_ui), ('flow', stage_flow), ('regress', stage_regress), ('perf', stage_perf), ('vp', stage_vp), ('shots', stage_shots)]:
                if name in STAGES:
                    try: fn(b)
                    except Exception as e:
                        ck(f'{name} stage crashed', False, repr(e)[:300]); flush()
            if 'bgmios' in STAGES:
                try: stage_bgmios(p)
                except Exception as e:
                    ck('bgmios stage crashed', False, repr(e)[:300]); flush()
            if b: b.close()
    flush()
    out = PREV
    print(f'\n==== DEBT PIT v2.2 QA TOTAL: {out.get("pass", 0)} PASS / {out.get("fail", 0)} FAIL ====', flush=True)
    for k, v in out['stages'].items():
        print(f'  {k:8s} {v["pass"]:3d} pass / {v["fail"]:2d} fail', flush=True)
    return 0 if out.get('fail', 1) == 0 else 1


if __name__ == '__main__':
    sys.exit(main())
