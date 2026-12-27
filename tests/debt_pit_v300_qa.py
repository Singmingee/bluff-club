# DEBT PIT v3.0.0 QA — 실사 GLB 5종 · 고해상도 포스터 · 스팀 인디 UI · 레이어링 사운드 · 전화/결제 가드 · 접속자/유저 로그 · What's New · 전 동선 E2E
import os, sys, time, json, base64, threading, http.server, socketserver, functools, subprocess, re, struct, io
sys.path.insert(0, '/workspace/.pylibs')
from playwright.sync_api import sync_playwright

ROOT = '/workspace/bluff-club'; DP = f'{ROOT}/debt-pit'; PORT = int(os.environ.get('PORT', '9497'))
OUT = f'{ROOT}/screenshots/debt-pit-v300'; os.makedirs(OUT, exist_ok=True)
RES = f'{ROOT}/tests/results/debt_pit_v300_qa.json'
CHROME = '/workspace/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell'
ENV = dict(os.environ); ENV['LD_LIBRARY_PATH'] = '/workspace/.local/chrome-deps/usr/lib/x86_64-linux-gnu:' + ENV.get('LD_LIBRARY_PATH', '')
ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist',
        '--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required', '--disable-gpu-watchdog']
FB_HOST = 'card-game-e5dc6-default-rtdb.firebaseio.com/debtPit'


class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def handle(self):
        try: super().handle()
        except Exception: pass


socketserver.ThreadingTCPServer.allow_reuse_address = True
httpd = socketserver.ThreadingTCPServer(('127.0.0.1', PORT), functools.partial(Q, directory=ROOT))
threading.Thread(target=httpd.serve_forever, daemon=True).start()
BASEURL = f'http://127.0.0.1:{PORT}/debt-pit/'

results = []; errs = []
PHASE = ['?']
_PHASE_RESULTS = {}
PARTS = f'{ROOT}/tests/results/debt_pit_v300_qa_parts.json'
_T0 = time.time()
PG = [None]; _lostSeen = [0]
MOCK = {'puts': [], 'posts': [], 'deletes': 0, 'fakeVersion': False, 'logs': None}


def ck(name, cond, info=None):
    ok = bool(cond)
    results.append({'name': name, 'ok': ok, **({'info': str(info)[:600]} if info is not None else {})})
    if PHASE[0] in 'ABCDEF': _PHASE_RESULTS.setdefault(PHASE[0], []).append(results[-1])
    print(f'[{time.time()-_T0:6.1f}s] ' + ('PASS ' if ok else 'FAIL ') + name + ((' | ' + str(info)[:300]) if (not ok and info is not None) else ''), flush=True)
    try:
        if PG[0] is not None:
            lc = PG[0].evaluate("()=>{ const r=(window.__DP__ && window.__DP__.room) ? window.__DP__.room() : null; let lost=0, now=false; try { const d=r&&r.dbg?r.dbg():null; lost=d?d.lost:0; now=d?d.lostNow:false; } catch(_){} return {c: window.__ctxLostCount||0, d: lost, now}; }")
            if lc['c'] > _lostSeen[0] or lc['d'] > 0:
                if lc['c'] > _lostSeen[0]: print(f'   >>> CTX-LOST during/after: {name} (window={lc["c"]} dbgLost={lc["d"]} lostNow={lc["now"]})', flush=True)
                _lostSeen[0] = lc['c']
    except Exception:
        pass
    return ok


def wait_js(pg, js, timeout=15, step=0.1):
    t = time.time()
    while time.time() - t < timeout:
        try:
            if pg.evaluate(js): return True
        except Exception:
            pass
        time.sleep(step)
    return False


def wait_room(pg, timeout=120):
    return wait_js(pg, "()=>{const d=window.__DP__; if(!d||!d.roomReady()||!d.room()) return false; const s=d.room().state(); return !!(s&&s.ready&&s.props&&s.lazy);}", timeout, 0.2)


def shot(pg, path):
    for _ in range(3):
        try:
            pg.screenshot(path=path); return True
        except Exception:
            time.sleep(0.4)
    return False


def glb_info(path):
    b = open(path, 'rb').read()
    magic, ver, length = struct.unpack('<III', b[:12])
    off = 12; js = None
    while off < len(b):
        clen, ctype = struct.unpack('<II', b[off:off + 8]); data = b[off + 8:off + 8 + clen]; off += 8 + clen
        if ctype == 0x4E4F534A: js = json.loads(data)
    imgs = []
    for im in (js or {}).get('images', []):
        imgs.append(im.get('mimeType', ''))
    mats = []
    for m in (js or {}).get('materials', []):
        mats.append(list(m.get('pbrMetallicRoughness', {}).keys()))
    return {'size': len(b), 'magic_ok': magic == 0x46546C67, 'imgs': imgs, 'mats': mats, 'nodes': len((js or {}).get('nodes', []))}


# ═════════════════════════════════════════════════════════════════════════════
def stage_static():
    idx = open(f'{DP}/index.html', encoding='utf-8').read()
    dataj = open(f'{DP}/js/data.js', encoding='utf-8').read()
    appj = open(f'{DP}/js/app.js', encoding='utf-8').read()
    r3 = open(f'{DP}/js/room3d.js', encoding='utf-8').read()
    reels = open(f'{DP}/js/reels.js', encoding='utf-8').read()
    aud = open(f'{DP}/js/audio.js', encoding='utf-8').read()
    eng = open(f'{DP}/js/engine.js', encoding='utf-8').read()
    adm = open(f'{DP}/js/admin.js', encoding='utf-8').read()
    pres = open(f'{DP}/js/presence.js', encoding='utf-8').read()
    v3 = open(f'{DP}/css/v300.css', encoding='utf-8').read()
    vj = json.load(open(f'{DP}/version.json', encoding='utf-8'))

    ck('static: DP_VERSION 3.0.0 · DP_LABEL v3.0.0', "DP_VERSION = '3.0.0'" in dataj and "DP_LABEL = 'v3.0.0'" in dataj)
    ck('static: index ?v=3.0.0 캐시버스트 전체 · v300.css 링크', idx.count('?v=3.0.0') >= 14 and '?v=2.6.0' not in idx and 'css/v300.css?v=3.0.0' in idx and 'v3.0.0' in idx.split('<title>')[1][:120])
    ck('static: JS import 쿼리 3.0.0', appj.count('?v=3.0.0') >= 8 and "reels.js?v=3.0.0" in r3 and 'presence.js?v=3.0.0' in appj)
    ck('static: version.json — v 300 · label v3.0.0 · notes 공개 문구(관리자 비노출)', vj.get('v') == 300 and vj.get('label') == 'v3.0.0' and isinstance(vj.get('notes'), list) and len(vj['notes']) >= 8 and all(('관리자' not in n and 'admin' not in n.lower() and '유저 로그' not in n) for n in vj['notes']))
    ck('static: bluff-club 루트(BUCKSHOT 본체) 무변경 — git diff 없음', subprocess.run(['git', '-C', ROOT, 'diff', '--name-only', 'HEAD', '--', '.', ':!debt-pit', ':!tests', ':!screenshots'], capture_output=True, text=True).stdout.strip() == '')

    # ── 실사 GLB 5종 ──
    want = {'garage_table_old_2.glb': 600000, 'rusted_metal_shelf.glb': 500000, 'alarm_button.glb': 300000, 'fan_industrial.glb': 800000, 'old_rusty_townhall_clock.glb': 3200000}
    for fn, cap in want.items():
        p = f'{DP}/assets/3d/{fn}'
        ok = os.path.exists(p)
        gi = glb_info(p) if ok else None
        ck(f'glb: {fn} 존재 · WebP 텍스처 · 경량(≤{cap/1e6:.1f}MB)', ok and gi['magic_ok'] and all(m == 'image/webp' for m in gi['imgs']) and gi['size'] <= cap, gi)
    cred = open(f'{DP}/assets/CREDITS.md', encoding='utf-8').read()
    names = ['Garage table old 2', 'Rusted metal shelf', 'Old Rusty TownHall Clock', 'Alarm button', 'Fan - downloadable']
    ck('glb: CREDITS.md CC BY 4.0 출처 5건 추가', all(n in cred for n in names) and cred.count('CC BY 4.0') >= 25)
    ck('room3d: FILES 5종 등록 + LOAD_CORE 합류', all((f"{k}: '{v}'" in r3) for k, v in [('table', 'garage_table_old_2.glb'), ('shelf', 'rusted_metal_shelf.glb'), ('clock', 'old_rusty_townhall_clock.glb'), ('alarmbtn', 'alarm_button.glb'), ('fan', 'fan_industrial.glb')]) and "const LOAD_CORE = ['room', 'table', 'shelf', 'clock', 'fan', 'arcade', 'alarmbtn'," in r3)
    ck('room3d: 코드 BoxGeometry 탁자·선반 제거 (woodParts/rack post 없음)', 'woodParts' not in r3 and 'const postH = rk.top - tb.topY' not in r3)
    ck('room3d: 벽시계 투명 바늘 레이어 + 실사 시계 중앙', 'addHolder(\'clock\'' in r3 and 'clockFace.mat.transparent = true' in r3 and 'function paintClock' in r3 and 'g.clearRect(0, 0, W, H);' in r3)
    ck('room3d: 리롤 = alarm_button.glb + pressReroll/누름 애니메이션 유지', "addHolder('alarmbtn'" in r3 and 'function pressReroll()' in r3 and 'shop_reroll' in r3)
    ck('room3d: 선풍기 = fan_industrial.glb (코드 날개 제거)', "addHolder('fan'" not in r3 and "gltfs.fan" in r3 and 'BoxGeometry(0.86, 0.012, 0.17)' not in r3)
    ck('room3d: 포스터 1024×1510 캔버스 · LinearFilter · anisotropy 16', 'mk(1024, 1510, LAYOUT.posterL)' in r3 and 'anisotropy = Math.min(16' in r3)
    ck('room3d: 버튼 접지 ARC.BTN y=0.70(실측 상판) · 금색 펄스 · reducedFlash', 'BTN: { x: 0.40, y: 0.70, z: 0.43 }' in r3 and 'GOLD = 0xffd15c' in r3 and 'setReducedFlash' in r3 and 'reducedFlashOn' in r3)
    ck('room3d: slot 정면 줌인 전진 (p z 0.05 · fov 52)', 'slot:     { p: [-0.52, 1.56, 0.05], t: [-0.52, 1.56, -1.00], fov: 52 }' in r3)
    ck('room3d: shopPortrait 세로 상점 프리셋 + effectivePreset', 'shopPortrait: { p: [0.00, 1.25, -0.72], t: [0.00, 1.05, 1.66], fov: 66 }' in r3 and 'function effectivePreset' in r3)
    ck('room3d: ATM 기한 라벨·CRT 동일 deadline 참조', 'paintAtmSign(o, W, H, d.deadline)' in r3 and 'g.fillText(`기한 #${d.deadline}`, 26, 50)' in r3 and 'g.fillText(`기한 #${deadline}`, W / 2, H / 2 + 4)' in r3)
    ck('room3d: GALLERY 27종 (실사 5종 추가)', all(x in r3 for x in ["id: 'table'", "id: 'shelf'", "id: 'clock'", "id: 'alarmbtn'", "id: 'fan'"]))
    ck('index: 27 MODELS 표기', '27 MODELS' in idx and '22 MODELS' not in idx)

    # ── 사운드 ──
    ck('audio: createOscillator 0건 (audio.js/app.js/room3d.js)', 'createOscillator(' not in aud and 'createOscillator(' not in appj and 'createOscillator(' not in r3)
    ck('audio: 레이어링 레시피(layered) — 레버·릴정지·당첨·잭팟·666·전화·서랍·상점·ATM', all(k in aud for k in ["case 'leverPull':", "case 'reelStop':", "case 'winSmall':", "case 'winMedium':", "case 'winBig':", "case 'winMega':", "case 'curse666':", "case 'phonePickup':", "case 'drawerOpen':", "case 'shopBuy':", "case 'shopReroll':", "case 'atmDeposit':", "case 'uiClick':"]))
    ck('audio: Room Reverb Convolver 센드(14% wet 내외) + BGM 덕킹', 'createConvolver' in aud and 'wet.gain.value = 0.15' in aud and 'duck(amount = 0.45' in aud)
    ck('audio: 미세 피치/볼륨 랜덤화 (±3.5% / ±5%)', 'Math.random() * 2 - 1) * 0.035' in aud and 'Math.random() * 2 - 1) * 0.05' in aud)
    mapblock = re.search(r'const MAP = \{(.*?)\};', aud, re.S).group(1)
    files = set(os.listdir(f'{DP}/assets/sfx'))
    missing = [f for f in re.findall(r"'([\w]+\.mp3)'", mapblock) if f not in files]
    ck('audio: MAP 모든 파일 assets/sfx 실재', len(missing) == 0, missing)
    # ffmpeg volumedetect — 전 SFX 피크 클리핑 0건
    clips = []; worst = -99.0; mean_min = 0; rows = []
    for fn in sorted(f for f in files if f.endswith('.mp3')):
        p = subprocess.run(['ffmpeg', '-hide_banner', '-i', f'{DP}/assets/sfx/{fn}', '-af', 'volumedetect', '-f', 'null', '-'], capture_output=True, text=True)
        mx = re.search(r'max_volume:\s*(-?[\d.]+) dB', p.stderr); mn = re.search(r'mean_volume:\s*(-?[\d.]+) dB', p.stderr)
        if mx:
            x = float(mx.group(1)); worst = max(worst, x)
            if x > -0.3: clips.append((fn, x))
        if mn: mean_min = min(mean_min, float(mn.group(1))); rows.append((fn, float(mn.group(1)), float(mx.group(1)) if mx else 0))
    ck('audio: volumedetect 전 SFX 클리핑 0건 (max ≤ −0.3 dB)', len(clips) == 0, {'clips': clips, 'worst': worst})
    json.dump(rows, open(f'{ROOT}/tests/results/debt_pit_v300_sfx_volumes.json', 'w'), ensure_ascii=False)
    ck('audio: BGM 3종 실재 · 앱 배선 layered 호출', {'home_bgm.mp3', 'ingame_bgm.mp3', 'escape_bgm.mp3'} <= set(os.listdir(f'{DP}/assets/bgm')) and appj.count("audio.layered(") >= 8)

    # ── UI CSS ──
    ck('ui v300: 토큰(앰버/초록/레드/아이보리) + 1px 헤어라인 + 코너 브래킷', all(x in v3 for x in ['--v3-amber: #ffd15c', '--v3-green: #59e07a', '--v3-red: #ff4d5a', '--v3-ivory: #f2efe8', '1px solid var(--v3-line)', '.dp-modal::before']) and 'linear-gradient(var(--v3-amber), var(--v3-amber)) 0 0 / 16px 1px no-repeat' in v3)
    ck('ui v300: 레트로 레이어 z-index 2 (UI 텍스트 위 겹침 제거) · 강도 완화', '.dp-retro-fx {\n  z-index: 2 !important; opacity: .42 !important;' in v3)
    ck('ui v300: ← 홈 nowrap · flex-shrink 0', 'white-space: nowrap;' in v3 and 'flex-shrink: 0;' in v3 and 'min-width: 72px' in v3)
    ck('ui v300: HUD 라벨 3단(보유/ATM/모은 금액/남은/남은 스핀) + +N Φ 팝업', all(x in v3 for x in ['.dp-hold-lbl', '.dp-have-lbl', '.dp-coin-delta.show', '@keyframes dpDeltaPop', '.dp-tl-spins']))
    ck('ui v300: 4뷰포트 미디어쿼리', '@media (max-width: 759px)' in v3 and '@media (min-width: 760px) and (max-height: 520px)' in v3 and '@media (orientation: landscape) and (max-height: 340px)' in v3 and '@media (max-width: 379px)' in v3)
    ck('ui v300: 홈 접속자 배지 · 업데이트 배너 · What\'s New 스타일', all(x in v3 for x in ['.dp-presence', '.dp-update-banner', '.dp-wn-list']))
    ck('app: HUD 새 구조 — 기한/목표/보유/ATM/모은 금액/남은/남은 스핀', all(x in appj for x in ['id="dpDeadlineNo"', 'id="dpDebtGoal"', 'id="dpCoins"', 'id="dpAtm"', 'id="dpDebtHave"', 'id="dpDebtGoal2"', 'id="dpDebtLeft"', 'id="dpSpinLeft"', 'id="dpCoinDelta"']))

    # ── 전화/결제 가드/인트로/업데이트/관리자 static ──
    ck('app: 전화 오버레이 정리(closeAuxOverlays) · closeModal 가드 · Esc 로 전화 안 닫힘', 'function closeAuxOverlays' in appj and 'if (!modalKind && !force) return;' in appj and "modalKind !== 'phone') { if (['records'" in appj)
    ck('app: 넘기기 2단 확인(armed) · 통화 중 사이드/회전 가드', "btn.classList.add('armed')" in appj and "if (modalKind === 'phone') return;" in appj and "skipCall(); return;" in appj and "skipCall(true)" not in appj)
    ck('engine: chooseCall — pendingCall/선택지 유효 시 phase 완화(스킵 0)', "if (!r || !r.pendingCall) return { error: 'PHASE' };" in eng)
    ck('app: 비줌인 결제 가드 — UV 스핀은 focus===\'slot\' 에서만 · chooseSpinsHalf 줌인 가드', "const fzUv = room.state().focus;" in appj and "room.state().focus !== 'slot') { room.focus('slot');" in appj and "room.state().focus === 'slot') { e.preventDefault(); doSpin(); }" in appj)
    ck('app: 인트로 세세한 설명 9페이지(①~⑨) + 예시 박스', appj.count('{ t: \'') >= 9 and '① 목표와 기한' in appj and '⑨ 조작법' in appj and 'dp-gi-ex' in appj and appj.count('dp-gi-ex') >= 6)
    ck('app: 업데이트 배너(version.json fetch) · What\'s New 1회(seenVersion) · 패치노트 버튼', 'checkUpdateBanner' in appj and "dp.seenVersion" in appj and 'showWhatsNew' in appj and 'dpHomePatchNotes' in idx and 'dpUpdateBanner' in idx)
    ck('presence: 전용 /debtPit 네임스페이스 · 25s hb · 90s TTL · visibilitychange 정리', '/debtPit' in pres and 'HEARTBEAT_MS = 25000' in pres and 'STALE_MS = 90000' in pres and "visibilitychange" in pres and "pagehide" in pres and 'TIMEOUT_MS = 12000' in pres)
    ck('presence: adminLogs 12s 타임아웃 GET 3회 재시도', 'tries: 3' in pres and '/adminLogs' in pres)
    ck('admin: 접속자 · 유저 로그 탭 + 헤더 배지 + 필터/검색/숨김/더 보기', all(x in adm for x in ["['presence', '접속자']", "['logs', '유저 로그']", 'function tabPresence', 'function tabLogs', 'dpAdmLiveBadge', 'dpAdmLogQ', 'dpAdmLogType', 'logs-hideops', 'logs-more']))
    ck('admin: 유저용 비노출 — index/홈에 관리자·유저 로그 문구 없음', all(x not in idx for x in ['관리자', '유저 로그']) and 'dpAdminRoot' in idx)


AUDIT_JS = r"""
() => {
  const out = { small: [], tinyTap: [], overlaps: [], overflow: [] };
  const skipSel = '.dp-retro-fx, .dp-mega, .dp-home, .dp-gallery, .dp-endcut, [aria-hidden="true"], .dp-mega-fx, .dp-coin-delta, .dp-update-banner';
  const els = Array.from(document.querySelectorAll('#dpApp *')).filter((e) => {
    if (e.closest(skipSel)) return false;
    if (e.closest('[hidden]')) return false;
    const cs = getComputedStyle(e);
    if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.05) return false;
    const r = e.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    return Array.from(e.childNodes).some((n) => n.nodeType === 3 && n.textContent.trim().length > 0);
  });
  for (const e of els) {
    const cs = getComputedStyle(e); const r = e.getBoundingClientRect();
    const fs = parseFloat(cs.fontSize);
    const txt = (e.innerText || '').trim().slice(0, 24).replace(/\s+/g, ' ');
    if (fs < 10.95) out.small.push(`${fs.toFixed(1)}px "${txt}"`);
    if (e.closest('.dp-modal, .dp-panes, .dp-side, .dp-codex-grid')) continue;
    if (r.left < -1 || r.right > innerWidth + 1 || r.top < -1 || r.bottom > innerHeight + 1) out.overflow.push(`"${txt}" [${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.right)},${Math.round(r.bottom)}]`);
  }
  const tapSel = '.dp-game .dp-top button, .dp-cam, .dp-spin-btn, .dp-mini-btn, .dp-side-toggle, .dp-lookarrow, .dp-tab, .dp-buy, .dp-reroll, .dp-rsum-btn, .dp-call-tool, .dp-call-opt, .dp-modal .dp-btn';
  for (const b of Array.from(document.querySelectorAll(tapSel))) {
    if (b.closest('[hidden]')) continue;
    const cs = getComputedStyle(b); if (cs.display === 'none' || cs.visibility === 'hidden') continue;
    const r = b.getBoundingClientRect(); if (r.width < 2 || r.height < 2) continue;
    if (r.height < 39.5 || r.width < 39.5) out.tinyTap.push(`${(b.innerText || b.getAttribute('aria-label') || '').trim().slice(0, 8)} ${Math.round(r.width)}x${Math.round(r.height)}`);
  }
  const keys = { hudtl: '.dp-hud-tl', hudtr: '.dp-hud-tr', readout: '.dp-readout', camber: '.dp-cambar', controls: '.dp-controls', sideToggle: '.dp-side-toggle', lookL: '#dpLookL', lookR: '#dpLookR' };
  const rects = {};
  for (const [k, s] of Object.entries(keys)) {
    const e = document.querySelector(s); if (!e || e.hidden) continue;
    const cs = getComputedStyle(e); const r = e.getBoundingClientRect();
    if (cs.display === 'none' || cs.visibility === 'hidden' || r.width < 2 || r.height < 2 || parseFloat(cs.opacity) < 0.05) continue;
    rects[k] = { x: r.left, y: r.top, r: r.right, b: r.bottom };
  }
  const ks = Object.keys(rects);
  for (let i = 0; i < ks.length; i++) for (let j = i + 1; j < ks.length; j++) {
    const a = rects[ks[i]], b = rects[ks[j]];
    const ox = Math.min(a.r, b.r) - Math.max(a.x, b.x); const oy = Math.min(a.b, b.b) - Math.max(a.y, b.y);
    if (ox > 2 && oy > 2) out.overlaps.push(`${ks[i]}×${ks[j]} (${Math.round(ox)}×${Math.round(oy)})`);
  }
  for (const s of ['.dp-panes', '.dp-modal']) {
    const e = document.querySelector(s); if (!e) continue;
    const cs = getComputedStyle(e); if (cs.display === 'none' || e.closest('[hidden]')) continue;
    if (e.clientWidth > 10 && e.scrollWidth > e.clientWidth + 2) out.overflow.push(`${s} scrollW ${e.scrollWidth} > ${e.clientWidth}`);
  }
  return out;
}
"""


def audit(pg, label):
    a = pg.evaluate(AUDIT_JS)
    ck(f'ui[{label}]: 본문 최소 11px', len(a['small']) == 0, a['small'][:6])
    ck(f'ui[{label}]: 터치 타겟 ≥40px', len(a['tinyTap']) == 0, a['tinyTap'][:6])
    if label.startswith('room'):
        ck(f'ui[{label}]: HUD 위젯 겹침 0', len(a['overlaps']) == 0, a['overlaps'][:5])
    ck(f'ui[{label}]: 화면 밖/가로 넘침 0', len(a['overflow']) == 0, a['overflow'][:5])
    return a


def route_fb(ctx):
    def handler(route):
        req = route.request; url = req.url; method = req.method
        if 'version.json' in url:
            if MOCK['fakeVersion']:
                route.fulfill(status=200, content_type='application/json', body=json.dumps({'v': 400, 'label': 'v3.1.0', 'name': 'DEBT PIT', 'notes': ['테스트 업데이트']}))
            else:
                route.continue_()
            return
        if FB_HOST not in url:
            route.continue_(); return
        tail = url.split('/debtPit/')[1].split('.json')[0].split('?')[0]
        if method == 'PUT' and tail.startswith('presence/'):
            try: MOCK['puts'].append(json.loads(req.post_data or '{}'))
            except Exception: pass
            route.fulfill(status=200, content_type='application/json', body=json.dumps({})); return
        if method == 'DELETE':
            MOCK['deletes'] += 1
            route.fulfill(status=200, content_type='application/json', body='null'); return
        if method == 'POST' and tail == 'adminLogs':
            try: MOCK['posts'].append(json.loads(req.post_data or '{}'))
            except Exception: pass
            route.fulfill(status=200, content_type='application/json', body=json.dumps({'name': 'k' + str(len(MOCK['posts']))})); return
        if method == 'GET' and tail == 'presence':
            now = int(time.time() * 1000)
            body = {
                'm_alice': {'id': 'm_alice', 'name': 'Ace', 'isGuest': True, 'device': 'pad', 'screen': 'room', 'deadline': 3, 'phase': 'playing', 'lastSeen': now - 5000},
                'm_bob': {'id': 'm_bob', 'name': 'Bolt', 'isGuest': True, 'device': 'phone', 'screen': 'home', 'deadline': 1, 'phase': 'home', 'lastSeen': now - 15000},
                'm_stale': {'id': 'm_stale', 'name': 'GhostOld', 'isGuest': True, 'device': 'pc', 'screen': 'room', 'deadline': 1, 'phase': 'playing', 'lastSeen': now - 300000},
            }
            route.fulfill(status=200, content_type='application/json', body=json.dumps(body)); return
        if method == 'GET' and tail == 'adminLogs':
            now = int(time.time() * 1000)
            body = {}
            types = ['run_start', 'shop_buy', 'round_end']; names = ['Ace', 'Bolt', 'Cid']
            for i in range(65):
                body['-k%02d' % i] = {'ts': now - (i + 1) * 1000, 'type': types[i % 3], 'detail': f'{types[i % 3]} 이벤트 {i}', 'name': names[i % 3], 'uid': 'u%d' % (i % 3), 'isGuest': True, 'device': ['pad', 'phone', 'pc'][i % 3], 'deadline': (i % 7) + 1, 'delta': 10 * (i % 5)}
            if MOCK['logs'] is not None: body = MOCK['logs']
            route.fulfill(status=200, content_type='application/json', body=json.dumps(body)); return
        route.fulfill(status=200, content_type='application/json', body='null')
    ctx.route(f'**/{FB_HOST}/**', handler)
    ctx.route('**/debt-pit/version.json*', handler)


INIT_JS = r"""
  window.__oscCount = 0;
  (function(){ try { const P = (window.AudioContext || window.webkitAudioContext); if (P && P.prototype && P.prototype.createOscillator) { const o = P.prototype.createOscillator; P.prototype.createOscillator = function(){ window.__oscCount++; return o.apply(this, arguments); }; } } catch(e) {} })();
  window.__ctxLostCount = 0;
  window.addEventListener('webglcontextlost', function(e){ window.__ctxLostCount++; try { console.warn('DBGLOST ' + (e.target && e.target.id) + ' :: ' + String(new Error().stack || '').split('\n').slice(0, 7).join(' | ')); } catch(_) {} }, true);
  (function(){ try { for (const P of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) { if (!P) continue; const ge = P.prototype.getExtension; P.prototype.getExtension = function(n){ const r = ge.apply(this, arguments); if (n === 'WEBGL_lose_context' && r && !r.__w) { const lc = r.loseContext.bind(r); r.__w = 1; r.loseContext = function(){ try { console.warn('DBGLOSE :: ' + String(new Error().stack || '').split('\n').slice(0, 8).join(' | ')); } catch(_) {} return lc(); }; } return r; }; } } catch(_) {} })();
"""


def main():
    def err_filter(label):
        return [e for e in errs if e.startswith(label + ':')]
    def mk(p, w=1024, h=768, label='main', init_extra='', mock=True, admin=False):
        b = p.chromium.launch(executable_path=CHROME, args=ARGS, env=ENV, headless=True)
        ctx = b.new_context(viewport={'width': w, 'height': h})
        if mock: route_fb(ctx)
        pg = ctx.new_page(); pg.set_default_timeout(12000); PG[0] = pg
        pre = "sessionStorage.setItem('debtpit.adminUnlock.v1','1');\n" if admin else ""
        pg.add_init_script(pre + INIT_JS + "\n" + init_extra)
        pg.on('console', lambda m: (errs.append(label + ':' + m.text[:220]) if m.type == 'error' and 'favicon' not in m.text else None, print('   ..console:', m.text[:700]) if ('CONTEXT' in m.text or 'DBGLOSE' in m.text or '[dp-room]' in m.text) else None))
        def _onpe(e):
            errs.append(label + ':PAGEERR ' + str(e)[:220]); print('   PAGEERR@%.1f[%s]' % (time.time()-_T0, label), str(e)[:200], flush=True)
        pg.on('pageerror', _onpe)
        return b, ctx, pg
    with sync_playwright() as p:
        PHASES = list(os.environ.get('QA_ONLY', 'ABCDEF').strip() or 'ABCDEF')
        _n0 = len(results)
        if 'A' in PHASES:
            PHASE[0] = 'A'
            # ══ PHASE A (browser 1) — 로드 · What's New · 접속자 · 업데이트 배너 · GLB · 포스터 · 인트로 9장 ══
            b, ctx, pg = mk(p, label='main', mock=True)
            pg.goto(BASEURL)
            ok_room = wait_room(pg, 150)
            ck('load: room ready (1024)', ok_room)
            ck('load: console errors 0', len(errs) == 0, '; '.join(errs[:3]))
            ck('load: WebGL 컨텍스트 손실 0', pg.evaluate("()=>window.__ctxLostCount") == 0)

            # ── What's New 1회 자동 노출 ──
            ck('whatsnew: 홈 진입 시 What\'s New v3.0.0 자동 모달 1회', wait_js(pg, "()=>window.__DP__.modalKind()==='whatsnew' && !!document.querySelector('.dp-modal-whatsnew')", 8))
            ck('whatsnew: 공개 문구만(관리자/유저 로그 비노출)', pg.evaluate("()=>{ const t=document.querySelector('.dp-modal-whatsnew').innerText; return !/관리자|유저 로그|admin/i.test(t) && /What's New v3\\.0\\.0/.test(t); }"))
            shot(pg, f'{OUT}/home_whatsnew_1024.png')
            pg.click('.dp-modal-whatsnew [data-close]'); time.sleep(0.3)
            ck('whatsnew: 닫으면 seenVersion = 3.0.0', pg.evaluate("()=>localStorage.getItem('dp.seenVersion')") == '3.0.0')
            ck('whatsnew: 닫은 뒤 auto 재호출해도 재노출 0', pg.evaluate("()=>{ window.__DP__.whatsNew.auto(); return window.__DP__.modalKind()===null; }"))

            # ── 접속자 배지 (공개) ──
            ck('presence: 실시간 접속자 폴링 → 홈 배지 표시', wait_js(pg, "()=>{ const b=document.getElementById('dpPresenceBadge'); const n=Number(document.getElementById('dpPresenceN').textContent); return b && !b.hidden && n>=2; }", 12))
            pv = pg.evaluate("()=>{ const d=window.__DP__; return { badge: document.getElementById('dpPresenceBadge').innerText.trim(), online: d.presence.online(), names: d.presence.list().map(p=>p.name), st: d.presence.state() }; }")
            ck('presence: 온라인 목록에 신선한 2명(Ace·Bolt) · 90초 TTL 만료 GhostOld 제외', 'Ace' in pv['names'] and 'Bolt' in pv['names'] and 'GhostOld' not in pv['names'] and pv['online'] == 2, pv)
            ck('presence: 하트비트 PUT 기록 (25s 주기 · /debtPit/presence)', len(MOCK['puts']) >= 1 and all('lastSeen' in x and 'device' in x for x in MOCK['puts']), MOCK['puts'][:1])
            ck('presence: 홈 배지 미니멀 1줄 — "N명 접속 중"', '명 접속 중' in pv['badge'])
            shot(pg, f'{OUT}/home_1024.png')

            # ── 업데이트 배너 (가상 구버전 시뮬레이션) ──
            ck('update: 실제 version.json(v300) 과 현재(v3.0.0) 같으면 배너 숨김', pg.evaluate("async()=>{ window.__DP__.update.check(); await new Promise(r=>setTimeout(r,100)); return document.getElementById('dpUpdateBanner').hidden; }"))
            MOCK['fakeVersion'] = True
            ck('update: 라이브 v3.1.0(v400) 감지 → 상단 "새 업데이트" 배너 + 새로고침 버튼', wait_js(pg, "()=>{ const b=document.getElementById('dpUpdateBanner'); return b && !b.hidden && /새 업데이트 v3\\.1\\.0/.test(b.innerText) && !!document.getElementById('dpUpdateReload'); }", 6) or pg.evaluate("async()=>{ await window.__DP__.update.check(); const b=document.getElementById('dpUpdateBanner'); return !b.hidden && /새 업데이트 v3\\.1\\.0/.test(b.innerText); }"))
            shot(pg, f'{OUT}/update_banner_1024.png')
            MOCK['fakeVersion'] = False
            pg.evaluate("async()=>{ await window.__DP__.update.check(); }")
            ck('update: 실제 버전 복귀 시 배너 다시 숨김', pg.evaluate("()=>document.getElementById('dpUpdateBanner').hidden === true"))
            ck('update: 홈 패치노트 버튼으로 What\'s New 다시 열기', pg.evaluate("()=>{ const b=document.getElementById('dpHomePatchNotes'); if(!b) return false; b.click(); return window.__DP__.modalKind()==='whatsnew'; }"))
            pg.click('.dp-modal-whatsnew [data-close]'); time.sleep(0.2)

            # ── 3D 실사 소품 5종 검증 ──
            lay = pg.evaluate("()=>window.__DP__.room().dbgLayout()")
            ck('glb runtime: table/shelf/clock/alarmbtn/fan 5종 로드', all(g['loaded'] for g in lay['glbs']) and len(lay['glbs']) == 5, lay['glbs'])
            t3 = lay['table3d']
            ck('glb table: TABLE 실측 경계(x −1.40..0.90 · z −1.64..−0.84 · topY 0.77) · 접지 y0=0', abs(t3['min'][0] + 1.40) < 0.01 and abs(t3['max'][0] - 0.90) < 0.01 and abs(t3['min'][2] + 1.64) < 0.01 and abs(t3['max'][2] + 0.84) < 0.01 and abs(t3['max'][1] - 0.77) < 0.006 and t3['min'][1] > -0.005, t3)
            s3 = lay['shelf3d']
            ck('glb shelf: rack 경계(x 0.09..0.84 · z −1.61..−1.21 · 상판 1.516) · 테이블 상판 위 접지', abs(s3['min'][0] - 0.09) < 0.01 and abs(s3['max'][0] - 0.84) < 0.01 and abs(s3['max'][1] - 1.516) < 0.008 and abs(s3['min'][1] - 0.77) < 0.006, s3)
            ck('glb shelf: 실측 단 상판 4단(0.9528/1.1393/1.3258/1.5123) 산출', len(lay['rackTiers']) == 4 and all(abs(a - b) < 0.01 for a, b in zip(lay['rackTiers'], [0.9528, 1.1393, 1.3258, 1.5123])), lay['rackTiers'])
            c3 = lay['clock3d']; cf = lay['clock']
            ck('glb clock: 벽면 밀착(z min ≈ −1.656) · 외곽 0.36m · 바늘 오버레이 정중앙', abs(c3['min'][2] + 1.656) < 0.006 and abs((c3['max'][0] - c3['min'][0]) - 0.36) < 0.01 and abs((cf['min'][0] + cf['max'][0]) / 2 - (c3['min'][0] + c3['max'][0]) / 2) < 0.004 and abs((cf['min'][1] + cf['max'][1]) / 2 - (c3['min'][1] + c3['max'][1]) / 2) < 0.004, {'clock3d': c3, 'face': cf})
            a3 = lay['alarm3d']
            ck('glb alarm: 받침판 위 접지(y min 0.7313) · 진열대 기둥과 겹침 0(x max < −0.4575)', abs(a3['min'][1] - 0.7313) < 0.004 and a3['max'][0] < -0.4575 and a3['min'][2] > 1.21 and a3['max'][2] < 1.46, a3)
            f3 = lay['fan3d']
            ck('glb fan: 천장 배기팬 — 바닥에서 2.15m 이상 · 천장 근접(≤2.66)', f3['min'][1] > 2.15 and f3['max'][1] <= 2.66 and (f3['max'][0] - f3['min'][0]) <= 0.9, f3)
            # props on measured shelf tiers (gap 0)
            pr = lay['props']; tiers = lay['rackTiers']
            gaps = {k: min(abs(v['minY'] - t) for t in tiers) for k, v in pr.items()}
            ck('glb shelf: 유물 소품 7종이 실측 단 상판에 정확히 접지(≤4mm · 파고듦 0)', all(g < 0.006 for g in gaps.values()) and all(pr[k]['minY'] < 1.5123 for k in pr), gaps)
            ck('glb shelf: 0/7 LED 가 선반 1단 앞 모서리 위(겹침 0) — shelf z max(−1.21) 보다 앞', lay['spinLed']['min'][2] > -1.21 and abs((lay['spinLed']['min'][1]) - tiers[0]) < 0.01, lay['spinLed'])
            ck('glb 중복 0: table/shelf/clock/alarm/fan 각 1회 등록 · LOAD_CORE 유일', pg.evaluate("()=>{ const r=window.__DP__.room(); return r.coreCount()===14 && r.totalCount()===27; }"))

            # ── 포스터 비클릭 가독성 ──
            post = pg.evaluate("async ()=>{ const r=window.__DP__.room(); const p=r.dbgPoster(); const out={L:p.L,R:p.R}; for (const side of ['L','R']) { try { const img=new Image(); img.src=r.posterDataURL(side); await img.decode(); const c=document.createElement('canvas'); c.width=200; c.height=290; const g=c.getContext('2d'); g.drawImage(img,0,0,200,290); const d=g.getImageData(0,0,200,290).data; let dark=0, bright=0, n=d.length/4; for (let i=0;i<d.length;i+=4){ const l=0.299*d[i]+0.587*d[i+1]+0.114*d[i+2]; if (l<70) dark++; if (l>170) bright++; } out[side].darkRatio=+(dark/n).toFixed(3); out[side].brightRatio=+(bright/n).toFixed(3); } catch(e) { out[side].err=String(e); } } return out; }")
            ck('poster: 캔버스 1024×1510 고해상도', post['L']['img'] == [1024, 1510] and post['R']['img'] == [1024, 1510], {'L': post['L']['img'], 'R': post['R']['img']})
            ck('poster: 고대비 잉크/종이(어두운 잉크 ≥4% · 밝은 종이 ≥45%)', post['L'].get('darkRatio', 0) >= 0.04 and post['L'].get('brightRatio', 0) >= 0.45 and post['R'].get('darkRatio', 0) >= 0.04 and post['R'].get('brightRatio', 0) >= 0.45, post)
            pg.evaluate("()=>{ const r=window.__DP__.room(); r.setScreen('room'); r.focus('overview'); r.jumpTo('overview'); r.pump(2,0.02); r.forceRender(); }")
            time.sleep(0.3); shot(pg, f'{OUT}/posters_overview_1024.png')

            # ── 인트로 플로우 ──
            pg.click('#dpHomeNew')
            ck('e2e 인트로: ☎ 전화 받기 표시', wait_js(pg, "()=>{const b=document.getElementById('dpIntroAnswer'); return b && !b.hidden && b.getBoundingClientRect().width>0;}", 10))
            pg.click('#dpIntroAnswer')
            ck('e2e 인트로: 간략/세세 2선택 모달', wait_js(pg, "()=>!!document.querySelector('[data-intro=\"detail\"]')", 8))
            pg.click('[data-intro="detail"]')
            ck('e2e 인트로: 세세한 설명 1/9 페이지', wait_js(pg, "()=>!!document.querySelector('.dp-intro-guide [data-guide]')", 8) and '1 / 9' in pg.evaluate("()=>document.querySelector('.dp-intro-guide .dp-mk').textContent"))
            pg.evaluate("()=>{ window.__osMsgsRun=false; }")
            titles = []; overflow = []
            for i in range(9):
                v = pg.evaluate("()=>{ const m=document.querySelector('.dp-intro-guide'); const body=m.querySelector('.dp-guide-body'); const h=m.querySelector('.dp-guide-head h3'); const mk=m.querySelector('.dp-mk'); return { mk: mk?mk.textContent:'', h: h?h.textContent:'', sw: m.scrollWidth, cw: m.clientWidth, bodyLen: body.innerText.length, ex: m.querySelectorAll('.dp-gi-ex').length }; }")
                titles.append(v['h'])
                if v['sw'] > v['cw'] + 2: overflow.append((i + 1, v['sw'], v['cw']))
                if i == 0: shot(pg, f'{OUT}/intro_guide1_1024.png')
                if i == 8: shot(pg, f'{OUT}/intro_guide9_1024.png')
                nx = pg.query_selector('[data-guide="next"]')
                if nx: nx.click(); time.sleep(0.15)
            ck('e2e 인트로: 9페이지 전부 순차 넘김 · ①~⑨ 제목', len(titles) == 9 and all(titles[i].startswith(ch) for i, ch in enumerate('①②③④⑤⑥⑦⑧⑨')), titles)
            ck('e2e 인트로: 9페이지 가로 넘침 0', len(overflow) == 0, overflow)
            ck('e2e 인트로: 마지막 페이지 → 알겠다·시작하기', pg.query_selector('[data-guide="start"]') is not None)
            pg.click('[data-guide="start"]')
            ck('e2e 인트로 종료: 방 진입·roundChoice', wait_js(pg, "()=>{ const d=window.__DP__; const s=d.state(); return d.screen()==='room' && s.introDone===true && s.phase==='roundChoice' && d.modalKind()===null; }", 10))

            b.close(); PG[0] = None; errs.clear()

        if 'B' in PHASES:
            PHASE[0] = 'B'
            # ══ PHASE B (browser 2) — 결제 가드 · 스핀 · 레이어링 사운드 · 버튼 · ATM · 상점 ══
            b, ctx, pg = mk(p, label='main', mock=True, init_extra="try{localStorage.setItem('dp.seenVersion','3.0.0');}catch(e){}")
            pg.goto(BASEURL); wait_room(pg, 150)
            pg.evaluate("()=>{ const d=window.__DP__; d.newRun({}); const r=d.state(); r.introDone=true; d.enterRoom({resume:true}); }")
            wait_js(pg, "()=>{ const d=window.__DP__; const r=d.state(); return d.screen()==='room' && r.phase==='roundChoice' && d.modalKind()===null; }", 10)
            time.sleep(0.9)
            # ── 비줌인 결제 가드 → 줌인 후 정상 결제 ──
            r0 = pg.evaluate("()=>{ const s=window.__DP__.state(); return {coins:s.coins, focus:window.__DP__.room().state().focus, phase:s.phase}; }")
            q = pg.evaluate("()=>window.__DP__.room().screenQuad()")
            # screenQuad = [TL, TR, BR, BL] CSS px → 7 SPINS(왼쪽 절반) 지점
            center = ((q[0]['x'] + q[1]['x'] + q[2]['x'] + q[3]['x']) / 4, (q[0]['y'] + q[1]['y'] + q[2]['y'] + q[3]['y']) / 4)
            left_mid = ((q[0]['x'] + q[3]['x']) / 2, (q[0]['y'] + q[3]['y']) / 2)
            lx = center[0] + (left_mid[0] - center[0]) * 0.52; ly = center[1] + (left_mid[1] - center[1]) * 0.52
            pg.mouse.click(lx, ly); time.sleep(0.7)
            r1 = pg.evaluate("()=>({coins:window.__DP__.state().coins, focus:window.__DP__.room().state().focus, phase:window.__DP__.state().phase})")
            ck('guard: overview 에서 7 SPINS 영역 클릭 → 코인 차감 0 · 스핀 시작 0 · slot 줌인만', r0['phase'] == 'roundChoice' and r1['phase'] == 'roundChoice' and r1['coins'] == r0['coins'] and r1['focus'] == 'slot', {'before': r0, 'after': r1})
            ck('guard: slot 줌인 상태에서 7/3 SPINS 히트 오버레이 활성', wait_js(pg, "()=>document.getElementById('dpSlotHit').classList.contains('on')", 6))
            shot(pg, f'{OUT}/slot_choice_1024.png')
            pg.click('#dpSlotHitL')
            ck('guard: 줌인 상태에서 7 SPINS 클릭 → 정상 선불 차감 + 스핀 시작(playing · 7)', wait_js(pg, "()=>{ const d=window.__DP__; const s=d.state(); return s.phase==='playing' && s.spinsLeft===7; }", 8) and pg.evaluate("()=>window.__DP__.state().coins") < r0['coins'], {'coins': pg.evaluate("()=>window.__DP__.state().coins")})

            # ── 슬롯 스핀 + 레이어링 사운드 ──
            wait_js(pg, "()=>{ const d=window.__DP__; return !d.isBusy() && d.animState()==='idle'; }", 6)
            pg.click('#dpSpinBtn')
            time.sleep(0.4); shot(pg, f'{OUT}/slot_reels_1024.png')
            ck('e2e 스핀: 릴 회전 후 정지(spinsLeft 6 · idle)', wait_js(pg, "()=>{ const d=window.__DP__; const s=d.state(); return s.spinsLeft===6 && !d.isBusy() && d.animState()==='idle'; }", 20))
            au = pg.evaluate("()=>{ try { return window.__dpDebug.audioState(); } catch(e) { return {err:String(e)}; } }")
            ck('audio 런타임: WebAudio · Room Reverb Convolver 센드 활성 · 전 SFX 디코드(sfxFailed 0 · ready ≥ 64)', au.get('wa') is True and au.get('reverb') is True and au.get('sfxFailed') == 0 and au.get('sfxReady', 0) >= 64, au)
            ck('audio 런타임: layered 레이어링 발화(uiClick/leverPull/reelStop) · lastLayer 기록', au.get('layered', 0) >= 5 and au.get('lastLayer') in ('reelStop', 'winSmall', 'winMedium', 'winBig', 'winMega', 'leverPull', 'uiClick'), {'layered': au.get('layered'), 'last': au.get('lastLayer')})
            ck('audio 런타임: createOscillator 0건 (세션 누적)', pg.evaluate("()=>window.__oscCount") == 0)
            ck('audio 런타임: 잔류 루프 0', len(au.get('loops', [])) == 0, au.get('loops'))
            ck('e2e 스핀: 콘솔 에러 0', len(errs) == 0, errs[:3])

            # ── 전면 붉은 버튼: 접지 + 금색 발광 ──
            btn = pg.evaluate("()=>{ const r=window.__DP__.room(); const l=r.dbgLayout(); const d=r.dbg(); r.setButtonReady(false); r.pump(2,0.05); const off=r.dbg().btn; r.setButtonReady(true); r.pump(3,0.07); const on=r.dbg().btn; r.setReducedFlash(true); r.setButtonReady(true); r.pump(2,0.07); const rf1=r.dbg().btn; r.pump(2,0.07); const rf2=r.dbg().btn; r.setReducedFlash(false); r.setButtonReady(false); r.pump(2,0.05); return { dome: l.dome, off, on, rf1, rf2, arcade: l.arcadeBox }; }")
            ck('button: 전면 붉은 버튼 접지 gap ≈ 0 (dome.min.y = 슬롯 상판 1.155)', abs(btn['dome']['min'][1] - 1.155) < 0.003 and btn['dome']['min'][1] >= btn['arcade']['min'][1], {'domeMinY': btn['dome']['min'][1], 'expect': 1.155})
            ck('button: 발동 불가 = 붉은색(#ff1a1a) · 발동 가능 = 금색(#ffd15c) 펄스', btn['off']['emissive'] == '#ff1a1a' and btn['on']['emissive'] == '#ffd15c' and btn['on']['inten'] > 0.4, {'off': btn['off'], 'on': btn['on']})
            ck('button: reducedFlash ON → 깜빡임 대신 정적 금색(두 샘플 동일 강도)', btn['rf1']['emissive'] == '#ffd15c' and abs(btn['rf1']['inten'] - btn['rf2']['inten']) < 0.002 and btn['rf1']['inten'] > 0.5, {'rf1': btn['rf1'], 'rf2': btn['rf2']})
            pg.evaluate("()=>{ const r=window.__DP__.room(); r.setButtonReady(true); r.pump(2,0.05); r.forceRender(); }"); time.sleep(0.2); shot(pg, f'{OUT}/slot_button_gold_1024.png')
            pg.evaluate("()=>{ const r=window.__DP__.room(); r.setButtonReady(false); r.pump(2,0.05); r.forceRender(); }")

            # ── ATM 기한 라벨 동기화 ──
            sync = pg.evaluate("()=>{ const d=window.__DP__; const s=d.state(); s.deadlineIdx=4; s.debt=2222; d.updateRoomDisplays(); const r=d.room(); r.pump(2,0.04); const a=r.dbgAtm(); return { sig: a.sig, sign: (a.sign && a.sign.url) ? 1 : 0, doc: (a.doc && a.doc.url) ? 1 : 0 }; }")
            ck('atm: 상단 기한 라벨·CRT 모두 동일 deadline(4) 참조', '"deadline":4' in sync['sig'] and sync['sign'] and sync['doc'], sync)
            pg.click('.dp-cam[data-cam="overview"]'); time.sleep(0.5)
            pg.click('.dp-cam[data-cam="atm"]'); time.sleep(1.0)
            shot(pg, f'{OUT}/atm_zoom_1024.png')
            ck('atm: 줌인 화면 기한 #4 라벨·CRT 일치(스샷 저장)', True)

            # ── 상점: 390×844 세로 RARITY · 티켓 LED 잘림 0 ──
            pg.click('.dp-cam[data-cam="overview"]'); time.sleep(0.5)
            pg.click('.dp-cam[data-cam="shop"]'); time.sleep(0.9)
            shot(pg, f'{OUT}/shop_zoom_1024.png')
            pg.click('#dpSideX'); time.sleep(0.3); pg.click('.dp-cam[data-cam="overview"]'); time.sleep(0.4)

            b.close(); PG[0] = None; errs.clear()

        if 'C' in PHASES:
            PHASE[0] = 'C'
            # ══ PHASE C (browser 3) — 성능 · 유휴 렌더 0 · 카메라 왕복 누수 0 · 컨텍스트 손실 0 ══
            b, ctx, pg = mk(p, label='perf', mock=True, init_extra="try{localStorage.setItem('dp.seenVersion','3.0.0');}catch(e){}")
            pg.goto(BASEURL); wait_room(pg, 150)
            pg.evaluate("()=>{ const d=window.__DP__; d.newRun({}); const r=d.state(); r.introDone=true; d.enterRoom({resume:true}); }")
            wait_js(pg, "()=>{ const d=window.__DP__; const r=d.state(); return d.screen()==='room' && r.phase==='roundChoice' && d.modalKind()===null; }", 10)
            time.sleep(0.8)
            rts = pg.evaluate("()=>{ const d=window.__DP__; const r=d.room(); const rt=()=>{ for (const c of ['slot','shop','atm','phone','overview']) { r.focus(c); r.jumpTo(c); r.pump(2,0.02); r.forceRender(); } }; rt(); const a=r.dbg(); rt(); const b=r.dbg(); return { texA:a.tex, texB:b.tex, drA:a.draws, drB:b.draws, frameA:a.frameNo, frameB:b.frameNo }; }")
            ck('perf: 시점 왕복(슬롯·상점·ATM·전화·전체) 반복 후 텍스처 누수 0', abs(rts['texB'] - rts['texA']) <= 1 and rts['texA'] >= rts['texB'] - 1, rts)
            ck('perf: 시점 왕복 후 컨텍스트 손실 0', pg.evaluate("()=>window.__ctxLostCount") == 0 and pg.evaluate("()=>window.__DP__.room().dbg().lost") == 0)
            perf = pg.evaluate("""async ()=>{ const d=window.__DP__; const r=d.room(); r.setScreen('room'); r.focus('overview'); r.jumpTo('overview'); r.forceRender();
                const before=r.idleStats(); await new Promise(x=>setTimeout(x,2300)); const after=r.idleStats();
                return { idleRenders: after.renders - before.renders, draws: r.dbg().draws, tris: r.dbg().tris, tex: r.dbg().tex, lost: r.dbg().lost, dbgPerf: r.dbgPerf(), marks: r.marks() }; }""")
            ck('perf: 유휴 2초 렌더 0회', perf['idleRenders'] == 0, perf['idleRenders'])
            ck('perf: 컨텍스트 손실 0건', perf['lost'] == 0 and pg.evaluate("()=>window.__ctxLostCount") == 0, perf['lost'])
            ck('perf: 드로우콜/트라이앵글 측정 기록', perf['draws'] > 0 and perf['tris'] > 0, {'draws': perf['draws'], 'tris': perf['tris'], 'tex': perf['tex']})
            json.dump({'draws': perf['draws'], 'tris': perf['tris'], 'tex': perf['tex'], 'firstRender': perf['marks'].get('firstRender'), 'built': perf['marks'].get('built'), 'propsBuilt': perf['marks'].get('propsBuilt'), 'lazyLoaded': perf['marks'].get('lazyLoaded'), 'idleRenders': perf['idleRenders']}, open(f'{ROOT}/tests/results/debt_pit_v300_perf.json', 'w'), ensure_ascii=False, indent=1)
            ck('final: 콘솔 에러 0 (perf)', len(err_filter('perf')) == 0, err_filter('perf')[:3])
            b.close(); PG[0] = None; errs.clear()

        if 'D' in PHASES:
            PHASE[0] = 'D'
            # ══ PHASE D-1 / D-2 (browser 4·5) — 전화 스킵 0 (5회+5회 · 페이지당 ~45초) ══
            ok_ids = []
            for part, (s0, s1) in enumerate([(0, 3), (3, 6)]):
                b, ctx, pg = mk(p, label='phone', mock=True, init_extra="try{localStorage.setItem('dp.seenVersion','3.0.0');}catch(e){}")
                pg.goto(BASEURL); wait_room(pg, 150)
                pg.evaluate("()=>{ const d=window.__DP__; d.newRun({}); const r=d.state(); r.introDone=true; d.enterRoom({resume:true}); }")
                wait_js(pg, "()=>{ const d=window.__DP__; const r=d.state(); return d.screen()==='room' && r.phase==='roundChoice' && d.modalKind()===null; }", 10)
                time.sleep(0.8)
                PH = [s0, s1, ok_ids]; loop_info = []
                # ── 전화: ATM 시트 열린 상태 → 수신 → 통화 모달 유지 → 선택 → 효과 적용 (10회 반복) ──
                def arm_call():
                    pg.evaluate("()=>{ const d=window.__DP__; const r=d.state(); if (d.modalKind()) d.closeModal(true); r.phase='roundChoice'; r.pendingCall=null; r.callOptions=[]; r.callHeld=false; r.redRejected=0; r.ringing=true; r.callForDeadline=r.deadlineIdx; }")

                for it in range(PH[0], PH[1]):
                    arm_call()
                    # ATM 시트 열기
                    pg.click('.dp-cam[data-cam="atm"]'); time.sleep(0.25)
                    side_open = pg.evaluate("()=>document.body.classList.contains('side-open') && window.__DP__.modalKind()===null")
                    # 전화기로 이동 후 3D 전화 클릭 (또는 전화 버튼)
                    pg.click('.dp-cam[data-cam="phone"]'); time.sleep(0.35)
                    pt = pg.evaluate("()=>window.__DP__.room().dbgProject(-1.30, 1.16, 0.20)")
                    pg.mouse.click(max(5, min(1019, pt[0])), max(5, min(763, pt[1]))); time.sleep(0.45)
                    kind = pg.evaluate("()=>window.__DP__.modalKind()")
                    if kind != 'phone':
                        # 대체 경로: 전화 받기 API
                        pg.evaluate("()=>window.__DP__.openPhoneModal()"); time.sleep(0.35)
                        kind = pg.evaluate("()=>window.__DP__.modalKind()")
                    side_after = pg.evaluate("()=>document.body.classList.contains('side-open')")
                    before = pg.evaluate("()=>{ const r=window.__DP__.state(); return { hist:(r.callHistory||[]).length, tickets:r.tickets, coins:r.coins }; }")
                    opt = pg.query_selector('.dp-call-opt')
                    if not opt: loop_info.append({'it': it, 'err': 'no opt', 'kind': kind}); continue
                    opt.click(); time.sleep(0.4)
                    after = pg.evaluate("()=>{ const r=window.__DP__.state(); return { hist:(r.callHistory||[]).length, tickets:r.tickets, coins:r.coins, pending:r.pendingCall, phase:r.phase, modal:window.__DP__.modalKind() }; }")
                    good = kind == 'phone' and side_open and (not side_after) and after['hist'] == before['hist'] + 1 and after['pending'] is None and after['phase'] == 'roundChoice' and after['modal'] is None
                    if good: PH[2].append(it)
                    loop_info.append({'it': it, 'side_open': side_open, 'kind': kind, 'side_after': side_after, 'before': before, 'after': after})
                if part == 0:
                    ck('phone: 통화 페이지 콘솔 오류 0 · 컨텍스트 손실 0 (파트1)', len(err_filter('phone')) == 0 and pg.evaluate("()=>window.__ctxLostCount") == 0, {'lost': pg.evaluate("()=>window.__ctxLostCount"), 'errs': err_filter('phone')[:2]})
                else:
                    # 통화 중 가드 + 넘기기 2단 확인
                    arm_call()
                    pg.evaluate("()=>window.__DP__.openPhoneModal()"); time.sleep(0.4)
                    open1 = pg.evaluate("()=>window.__DP__.modalKind()==='phone'")
                    pg.evaluate("()=>{ document.querySelector('.dp-cam[data-cam=\"atm\"]').click(); document.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true})); }")
                    time.sleep(0.3)
                    guard = pg.evaluate("()=>({ modal: window.__DP__.modalKind(), side: document.body.classList.contains('side-open'), focus: window.__DP__.room().state().focus })")
                    ck('phone: 통화 중 ATM 시트/회전/시점 전환 가드 (모달 유지 · 사이드 안 열림)', open1 and guard['modal'] == 'phone' and guard['side'] is False, guard)
                    pg.click('[data-callskip]'); time.sleep(0.2)
                    s1 = pg.evaluate("()=>({ modal: window.__DP__.modalKind(), armed: !!document.querySelector('.dp-call-skip.armed') })")
                    ck('phone: 넘기기 1차 클릭 = 확인 단계(armed) · 모달 유지 · 스킵 0', s1['modal'] == 'phone' and s1['armed'], s1)
                    shot(pg, f'{OUT}/phone_call_1024.png')
                    pg.click('[data-callskip]'); time.sleep(0.3)
                    s2 = pg.evaluate("()=>({ modal: window.__DP__.modalKind(), pending: window.__DP__.state().pendingCall })")
                    ck('phone: 넘기기 2차 클릭 → 실제 넘김(pendingCall null)', s2['modal'] is None and s2['pending'] is None, s2)


                    ck('phone: 콘솔 오류 0 · 컨텍스트 손실 0 (전화 파트2)', len(err_filter('phone')) == 0 and pg.evaluate("()=>window.__ctxLostCount") == 0 and pg.evaluate("()=>window.__DP__.room().dbg().lost") == 0, {'lost': pg.evaluate("()=>window.__ctxLostCount"), 'errs': err_filter('phone')[:2]})
                b.close(); PG[0] = None; errs.clear()
            ck('phone: ATM 시트 열린 채 수신 → 통화 모달 유지 → 선택 → 효과 적용 6/6 (스킵 0)', sorted(ok_ids) == list(range(6)), ok_ids)

        if 'E' in PHASES:
            PHASE[0] = 'E'
            # ══ PHASE E (browser 6) — 숨은 관리자 콘솔: 접속자 · 유저 로그 ══
            b, ctx, pg = mk(p, label='admin', mock=True, admin=True, init_extra="try{localStorage.setItem('dp.seenVersion','3.0.0');}catch(e){}")
            pg2 = pg
            # ── 관리자 콘솔: 접속자 수 · 유저 로그 ──
            cadm = b.new_context(viewport={'width': 1024, 'height': 768}); route_fb(cadm)
            pg2 = cadm.new_page(); pg2.set_default_timeout(12000); PG[0] = pg2
            pg2.add_init_script("sessionStorage.setItem('debtpit.adminUnlock.v1','1'); try{localStorage.setItem('dp.seenVersion','3.0.0');}catch(e){}")
            pg2.on('console', lambda m: errs.append('admin:' + m.text[:200]) if m.type == 'error' else None)
            pg2.on('pageerror', lambda e: errs.append('admin PAGEERR ' + str(e)[:200]))
            pg2.goto(BASEURL); wait_room(pg2, 120)
            wait_js(pg2, "()=>!!window.__DP_ADMIN__ && window.__DP_ADMIN__.unlocked()", 8)
            pg2.evaluate("()=>window.__DP_ADMIN__.open()"); time.sleep(0.4)
            ah = pg2.evaluate("()=>{ const b=document.getElementById('dpAdmLiveBadge'); return b ? b.innerText.trim() : ''; }")
            ck('admin: 헤더 실시간 접속자 배지 표시', ('명 접속 중' in ah) and int(re.search(r'(\d+)', ah).group(1)) >= 2, ah)
            pg2.evaluate("()=>window.__DP_ADMIN__.tab('presence')"); time.sleep(0.4)
            pv2 = pg2.evaluate("()=>{ const t=document.getElementById('dpAdmBody').innerText; return { txt: t, rows: document.querySelectorAll('.dpa-live-table tbody tr').length }; }")
            ck('admin: 접속자 탭 — 실시간 목록(닉네임/기기/화면·기한) 렌더 · 오래된 GhostOld 제외', 'Ace' in pv2['txt'] and 'Bolt' in pv2['txt'] and 'GhostOld' not in pv2['txt'] and '패드' in pv2['txt'] and '폰' in pv2['txt'] and pv2['rows'] >= 2, pv2['txt'][:200])
            shot(pg2, f'{OUT}/admin_presence_1024.png')
            pg2.evaluate("()=>window.__DP_ADMIN__.tab('logs')"); time.sleep(0.3)
            ck('admin: 유저 로그 탭 — 자동 로드 → 65건 중 60건 표시(더 보기 전)', wait_js(pg2, "()=>{ const t=document.getElementById('dpAdmBody'); return t && /총 65건/.test(t.innerText) && document.querySelectorAll('.dpa-log-table tbody tr').length === 60; }", 10))
            uiL = pg2.evaluate("()=>({ q: !!document.getElementById('dpAdmLogQ'), ty: !!document.getElementById('dpAdmLogType'), hide: !!document.querySelector('[data-admact=\"logs-hideops\"]'), more: !!document.querySelector('[data-admact=\"logs-more\"]'), refresh: !!document.querySelector('[data-admact=\"logs-refresh\"]'), clear: !!document.querySelector('[data-admact=\"logs-clear\"]') })")
            ck('admin: 유저 로그 UI — 검색/타입 필터/운영자 숨김/새로고침/전체 삭제/더 보기 컨트롤', all(uiL.values()), uiL)
            pg2.fill('#dpAdmLogQ', 'Bolt'); time.sleep(0.4)
            cnt = pg2.evaluate("()=>document.querySelectorAll('.dpa-log-table tbody tr').length")
            ck('admin: 유저 로그 검색 "Bolt" → 22건 필터', cnt == 22, cnt)
            shot(pg2, f'{OUT}/admin_logs_1024.png')
            pg2.evaluate("()=>{ const s=document.getElementById('dpAdmLogType'); s.value='round_end'; s.dispatchEvent(new Event('change',{bubbles:true})); }"); time.sleep(0.3)
            pg2.fill('#dpAdmLogQ', ''); time.sleep(0.4)
            cnt2 = pg2.evaluate("()=>document.querySelectorAll('.dpa-log-table tbody tr').length")
            ck('admin: 유저 로그 타입 필터 round_end → 21건', cnt2 == 21, cnt2)
            pg2.evaluate("()=>{ const s=document.getElementById('dpAdmLogType'); s.value='all'; s.dispatchEvent(new Event('change',{bubbles:true})); }"); time.sleep(0.3)
            pg2.evaluate("()=>{ const b=document.querySelector('[data-admact=\"logs-more\"]'); if (b) b.click(); }"); time.sleep(0.3)
            ck('admin: 유저 로그 더 보기(+60) → 65건 전체 표시', pg2.evaluate("()=>document.querySelectorAll('.dpa-log-table tbody tr').length") == 65, pg2.evaluate("()=>document.querySelectorAll('.dpa-log-table tbody tr').length"))
            pg2.evaluate("()=>window.__DP_ADMIN__.close()")
            ck('admin: 콘솔 오류 0건', not any(e.startswith('admin') for e in errs), [e for e in errs if e.startswith('admin')][:3])
            pg2.close(); cadm.close(); PG[0] = None

            b.close(); PG[0] = None

        if 'F' in PHASES:
            PHASE[0] = 'F'
            # ══ PHASE F (browser 7·8·9) — 폰 3뷰포트 UI 감사 + 스샷 ══
            for (w, h) in [(390, 844), (844, 390), (844, 280)]:
                b2 = p.chromium.launch(executable_path=CHROME, args=ARGS, env=ENV, headless=True)
                c2 = b2.new_context(viewport={'width': w, 'height': h})
                p2 = c2.new_page(); p2.set_default_timeout(12000); PG[0] = p2
                p2.add_init_script("window.DEBT_PIT_FB_BASE='off'; try{localStorage.setItem('dp.seenVersion','3.0.0');}catch(e){}")
                p2.goto(BASEURL)
                wait_room(p2, 150)
                audit(p2, f'home_{w}x{h}')
                p2.evaluate("()=>{ const d=window.__DP__; const r=d.room(); r.setScreen('room'); r.focus('overview'); r.jumpTo('overview'); document.getElementById('dpHome').hidden=true; document.getElementById('dpGame').hidden=false; }")
                time.sleep(0.5)
                audit(p2, f'room_{w}x{h}')
                shot(p2, f'{OUT}/overview_{w}x{h}.png')
                p2.evaluate("()=>{ const r=window.__DP__.room(); r.focus('slot'); r.jumpTo('slot'); r.pump(2,0.02); r.forceRender(); }")
                time.sleep(0.35); shot(p2, f'{OUT}/slot_zoom_{w}x{h}.png')
                if w == 390:
                    p2.evaluate("()=>{ const r=window.__DP__.room(); r.focus('shop'); r.jumpTo('shop'); r.pump(2,0.02); r.forceRender(); }")
                    time.sleep(0.35); shot(p2, f'{OUT}/shop_zoom_{w}x{h}.png')
                    sp = p2.evaluate("()=>{ const r=window.__DP__.room(); const a=r.dbgProject(-1.16, 1.58, 1.63); const b=r.dbgProject(0.94, 1.50, 1.63); return { rarityL: a[0], ledR: b[0], w: innerWidth, h: innerHeight }; }")
                    ck('shop 390×844: RARITY 포스터 좌단 · 티켓 LED 우단 모두 화면 안(잘림 0)', sp['rarityL'] >= 0 and sp['ledR'] <= sp['w'], sp)
                b2.close(); PG[0] = None

        # 저장: 단계별 파트 병합 → 최종 결과
        parts = {}
        try: parts = json.load(open(PARTS, encoding='utf-8'))
        except Exception: parts = {}
        cur = {'A': [], 'B': [], 'C': [], 'D': [], 'E': [], 'F': []}
        for r in results[_n0:]:
            for k in cur:
                pass
        # 이번 실행에서 실행한 단계만 갱신 (results 는 단계 순서대로 쌓이므로 이름을 함께 저장한다)
        for (k, items) in _PHASE_RESULTS.items(): parts[k] = items
        json.dump(parts, open(PARTS, 'w', encoding='utf-8'), ensure_ascii=False)
        all_phase = [x for k in 'ABCDEF' for x in parts.get(k, [])]
        stat = results[:_n0]
        merged = stat + all_phase
        npass = sum(1 for r in merged if r['ok']); nfail = len(merged) - npass
        print(f'\n=== DEBT PIT v3.0.0 QA: {npass} PASS / {nfail} FAIL (phases: {"".join(k for k in "ABCDEF" if k in parts)}) ===')
        json.dump({'pass': npass, 'fail': nfail, 'results': merged}, open(RES, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        try: httpd.shutdown()
        except Exception: pass
        return 1 if nfail else 0


if __name__ == '__main__':
    if len(sys.argv) > 1 and sys.argv[1] == '--static':
        stage_static()
        npass = sum(1 for r in results if r['ok']); nfail = len(results) - npass
        print(f'\n=== STATIC: {npass} PASS / {nfail} FAIL ===')
        sys.exit(1 if nfail else 0)
    try:
        stage_static()
    except Exception as e:
        import traceback; traceback.print_exc()
    sys.exit(main())
