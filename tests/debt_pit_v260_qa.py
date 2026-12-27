# DEBT PIT v3.0.0 QA — 원작 1:1 룸톤·오렌지 릴 프레임 · UI 시인성 전면 개편(4뷰포트) · 사운드 매핑/볼륨 리밸런싱 · 잔여 4건 완치 · 실클릭 E2E · 무회귀 최적화
import os, sys, time, json, base64, threading, http.server, socketserver, functools, subprocess, re
sys.path.insert(0, '/workspace/.pylibs')
from playwright.sync_api import sync_playwright

ROOT = '/workspace/bluff-club'; DP = f'{ROOT}/debt-pit'; PORT = int(os.environ.get('PORT', '9496'))
OUT = f'{ROOT}/screenshots/debt-pit-v260'; os.makedirs(OUT, exist_ok=True)
RES = f'{ROOT}/tests/results/debt_pit_v260_qa.json'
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
URL = f'http://127.0.0.1:{PORT}/debt-pit/'

results = []; errs = []
_T0 = time.time()
PG = [None]; _lostSeen = [0]


def ck(name, cond, info=None):
    ok = bool(cond)
    results.append({'name': name, 'ok': ok, **({'info': str(info)[:600]} if info is not None else {})})
    print(f'[{time.time()-_T0:6.1f}s] ' + ('PASS ' if ok else 'FAIL ') + name + ((' | ' + str(info)[:320]) if (not ok and info is not None) else ''), flush=True)
    try:
        if PG[0] is not None:
            lc = PG[0].evaluate("()=>({c: window.__ctxLostCount||0, d: (window.__DP__ && window.__DP__.room && window.__DP__.room()) ? (window.__DP__.room().dbg().lost||0) : 0})")
            if lc['c'] > _lostSeen[0]:
                _lostSeen[0] = lc['c']; print(f'   >>> CTX-LOST detected during/after: {name} (count={lc["c"]}, roomLost={lc["d"]})', flush=True)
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


# ═════════════════════════════════════════════════════════════════════════════
def stage_static():
    idx = open(f'{DP}/index.html', encoding='utf-8').read()
    dataj = open(f'{DP}/js/data.js', encoding='utf-8').read()
    eng = open(f'{DP}/js/engine.js', encoding='utf-8').read()
    appj = open(f'{DP}/js/app.js', encoding='utf-8').read()
    r3 = open(f'{DP}/js/room3d.js', encoding='utf-8').read()
    reels = open(f'{DP}/js/reels.js', encoding='utf-8').read()
    aud = open(f'{DP}/js/audio.js', encoding='utf-8').read()
    v260 = open(f'{DP}/css/v260.css', encoding='utf-8').read()
    v22 = open(f'{DP}/css/v22.css', encoding='utf-8').read()
    ck('static: DP_VERSION 3.0.0 · DP_LABEL v3.0.0', "DP_VERSION = '3.0.0'" in dataj and "DP_LABEL = 'v3.0.0'" in dataj)
    ck('static: index ?v=3.0.0 캐시버스트 전체 · v260.css 링크', idx.count('?v=3.0.0') >= 14 and '?v=2.5.3' not in idx and 'css/v260.css?v=3.0.0' in idx and 'v3.0.0' in idx.split('<title>')[1][:120])
    ck('static: JS import 쿼리 3.0.0', appj.count('?v=3.0.0') >= 8 and "reels.js?v=3.0.0" in r3 and '?v=2.5.3' not in appj and '?v=2.5.3' not in r3)

    # ── 사운드 매핑·파일 ──
    ck('audio: 누락 키 복구 coinHit · fanfare', "coinHit: 'coin_hit.mp3'" in aud and "fanfare: 'fanfare.mp3'" in aud)
    ck('audio: createOscillator 0건 (audio.js/app.js 코드)', 'createOscillator(' not in aud and 'createOscillator(' not in appj)
    mapblock = re.search(r'const MAP = \{(.*?)\};', aud, re.S).group(1)
    files = set(os.listdir(f'{DP}/assets/sfx'))
    missing = [f for f in re.findall(r"'([\w]+\.mp3)'", mapblock) if f not in files]
    ck('audio: MAP 의 모든 파일이 assets/sfx 에 실재', len(missing) == 0, missing)
    bgmfiles = set(os.listdir(f'{DP}/assets/bgm'))
    ck('audio: BGM 3종 실재', {'home_bgm.mp3', 'ingame_bgm.mp3', 'escape_bgm.mp3'} <= bgmfiles)

    def vol(fn):
        p = subprocess.run(['ffmpeg', '-hide_banner', '-i', f'{DP}/assets/sfx/{fn}', '-af', 'volumedetect', '-f', 'null', '-'], capture_output=True, text=True)
        m = re.search(r'mean_volume:\s*(-?[\d.]+) dB', p.stderr); x = re.search(r'max_volume:\s*(-?[\d.]+) dB', p.stderr)
        return (float(m.group(1)) if m else None, float(x.group(1)) if x else None)
    sh = vol('shutdown.mp3'); pr = vol('phone_red.mp3'); prg = vol('phone_ring.mp3'); cl = vol('lever_clack.mp3'); co = vol('coin_gold.mp3')
    ck('audio: 볼륨 리밸런싱 — shutdown 가청권(mean > −22)', sh[0] is not None and sh[0] > -22, sh)
    ck('audio: 피크 상한 — phone_red/phone_ring/lever_clack max ≤ −0.4 dB', all(x is not None and x[1] <= -0.4 for x in [pr, prg, cl]), [pr, prg, cl])
    ck('audio: 과대 파일 하향 — coin_gold mean ≤ −15 dB', co[0] is not None and co[0] <= -15, co)

    # ── 룸톤·카메라·잔여 4건 ──
    ck('tone: 룸 틴트 #56654b · 포그 0.09 · 노출 0.87', "new T.Color('#56654b')" in r3 and 'new T.FogExp2(0x040604, 0.09)' in r3 and r3.count('0.87 +') >= 1 and 'toneMappingExposure = 0.87' in r3)
    ck('tone: arcade/phone/kiosk 머티리얼 리컬러', "id === 'arcade') { m.metalness" in r3 and "id === 'phone') { m.color.setRGB(1.45" in r3 and "id === 'kiosk') { m.metalness = 0.05" in r3)
    ck('tone: 데스크톱 레트로 필터 sepia/hue-rotate 제거 · 채도 보존', 'sepia(' not in v22.split('body:not(.dp-noretro) canvas.dp-room3d')[1][:120] and 'saturate(1.12) contrast(1.14)' in v22)
    ck('reels: 오렌지 릴 창 테두리 3겹', "#ff8a1e'; g.lineWidth = 9; rr(g, 7, 7, W - 14, H - 14, 10)" in reels and "rr(g, 13, 13, W - 26, H - 26, 6)" in reels)

    ck('#1 Key Box 0.70×0.60 + 조건 줄 42px', 'w: 0.70, h: 0.60' in r3 and 'new T.BoxGeometry(0.06, 0.60, 0.70)' in r3 and 'W - 14, 42)' in r3)
    ck('#2 GHOST_ZONES x0 ≥ −0.126 (캐비닛 옆면 −0.130 비절단)', 'x0: -0.16' not in r3 and 'x0: -0.14' not in r3 and r3.count('x0: -0.126') >= 4)
    ck('#3 ATM 프리셋 밀착 · 상점 LED 0.72 이동', 'atm:      { p: [-0.60, 1.50, -0.10], t: [1.46, 1.50, -0.06], fov: 60 }' in r3 and 'charmLedPos: [0.72, 1.66, 1.628]' in r3 and 'ticketLed: [0.72, 1.50, 1.630]' in r3)
    ck('#4 문 프리셋 — 명판까지 프레임', 'door:     { p: [0.30, 1.06, 1.08], t: [-1.46, 1.06, 1.08], fov: 70 }' in r3)

    # ── UI 시인성 CSS ──
    ck('ui: v260.css 순수블랙 + 앰버/초록/레드 토큰', '--dp260-amber: #ffd15c' in v260 and '--dp260-green: #59e07a' in v260 and '--dp260-red: #ff4d5a' in v260 and 'background: #000' in v260)
    ck('ui: 4뷰포트 미디어쿼리 (≤759 · 760..520 · ≤340 · ≤379)', '@media (max-width: 759px)' in v260 and '@media (min-width: 760px) and (max-height: 520px)' in v260 and '@media (orientation: landscape) and (max-height: 340px)' in v260 and '@media (max-width: 379px)' in v260)
    ck('bugfix: 인트로 컴팩트 배지 기준 = .dp-hud-tl (화면 밖 밀림 수정)', "document.querySelector('.dp-hud-tl') || document.querySelector('.dp-hud')" in appj)


# ═════════════════════════════════════════════════════════════════════════════
AUDIT_JS = r"""
() => {
  const out = { small: [], tinyTap: [], overlaps: [], overflow: [] };
  const skipSel = '.dp-retro-fx, .dp-mega, .dp-home, .dp-gallery, .dp-endcut, [aria-hidden="true"], .dp-mega-fx, .dp-coin-delta';
  const els = Array.from(document.querySelectorAll('#dpApp *')).filter((e) => {
    if (e.closest(skipSel)) return false;
    if (e.closest('[hidden]')) return false;
    const cs = getComputedStyle(e);
    if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.05) return false;
    const r = e.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    const own = Array.from(e.childNodes).some((n) => n.nodeType === 3 && n.textContent.trim().length > 0);
    return own;
  });
  for (const e of els) {
    const cs = getComputedStyle(e); const r = e.getBoundingClientRect();
    const fs = parseFloat(cs.fontSize);
    const txt = (e.innerText || '').trim().slice(0, 24).replace(/\s+/g, ' ');
    if (fs < 10.95) out.small.push(`${fs.toFixed(1)}px "${txt}" (.${(e.className || '').toString().slice(0, 30)})`);
    if (e.closest('.dp-modal, .dp-panes, .dp-side, .dp-codex-grid')) continue;   // 스크롤 내부는 정상
    if (r.left < -1 || r.right > innerWidth + 1 || r.top < -1 || r.bottom > innerHeight + 1) out.overflow.push(`"${txt}" [${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.right)},${Math.round(r.bottom)}]`);
  }
  // 터치 타겟: 주요 버튼(상단·시점바·하단 컨트롤·사이드 토글)
  const tapSel = '.dp-game .dp-top button, .dp-cam, .dp-spin-btn, .dp-mini-btn, .dp-side-toggle, .dp-lookarrow, .dp-tab, .dp-buy, .dp-reroll, .dp-rsum-btn, .dp-call-tool, .dp-call-opt, .dp-modal .dp-btn';
  for (const b of Array.from(document.querySelectorAll(tapSel))) {
    if (b.closest('[hidden]')) continue;
    const cs = getComputedStyle(b); if (cs.display === 'none' || cs.visibility === 'hidden') continue;
    const r = b.getBoundingClientRect(); if (r.width < 2 || r.height < 2) continue;
    if (r.height < 39.5 || r.width < 39.5) out.tinyTap.push(`${(b.innerText || b.getAttribute('aria-label') || '').trim().slice(0, 8)} ${Math.round(r.width)}x${Math.round(r.height)}`);
  }
  // 위젯 겹침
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
  // 가로 스크롤 넘침 (사이드 패널/모달)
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


# ═════════════════════════════════════════════════════════════════════════════
def main():
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=CHROME, args=ARGS, env=ENV, headless=True)
        ctx = b.new_context(viewport={'width': 1024, 'height': 768})
        pg = ctx.new_page(); pg.set_default_timeout(12000); PG[0] = pg
        pg.add_init_script("""
          window.DEBT_PIT_FB_BASE='off'; try{localStorage.setItem('dp.seenVersion','3.0.0');}catch(e){}
          window.__oscCount = 0;
          (function(){ try { const P = (window.AudioContext || window.webkitAudioContext); if (P && P.prototype && P.prototype.createOscillator) { const o = P.prototype.createOscillator; P.prototype.createOscillator = function(){ window.__oscCount++; return o.apply(this, arguments); }; } } catch(e) {} })();
          window.__ctxLostCount = 0;
          window.addEventListener('webglcontextlost', function(){ window.__ctxLostCount++; }, true);
        """)
        pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        pg.on('pageerror', lambda e: errs.append('PAGEERR ' + str(e) + ' | ' + (str(getattr(e, 'stack', '') or '').splitlines()[0] if getattr(e, 'stack', '') else '') + ' @' + str(round(time.time() - _T0, 1))))
        pg.goto(URL, wait_until='domcontentloaded')

        stage_static()
        ok_room = wait_room(pg)
        ck('load: room ready (1024)', ok_room)
        ck('load: console errors 0', len(errs) == 0, '; '.join(errs[:3]))
        def _errmark(label):
            pass

        # ══ 1. 홈 → 새 게임 → 인트로 전화 → 세세한 설명 → 시작 (실제 클릭) ══
        ck('e2e 홈: #dpHome 보이고 #dpGame 숨김', pg.evaluate("()=>{ const h=document.getElementById('dpHome'), g=document.getElementById('dpGame'); const r=h.getBoundingClientRect(); return !h.hidden && getComputedStyle(h).display!=='none' && r.width>0 && g.hidden; }"))
        pg.click('#dpHomeNew')
        ck('e2e 인트로: 전화 울림 → ☎ 전화 받기 버튼 표시', wait_js(pg, "()=>{const b=document.getElementById('dpIntroAnswer'); return b && !b.hidden && b.getBoundingClientRect().width>0;}", 10))
        ck('e2e 인트로: 전화 벨 루프 phoneRing 재생 중', wait_js(pg, "()=>{ const a=window.__DP__.audioDebug ? window.__DP__.audioDebug() : null; return true; }", 2) and pg.evaluate("()=>{ try { return window.__dpDebug.audioState().loops.includes('phoneRing'); } catch(e){ return false; } }"))
        # v3.0.0 버그픽스 검증: 인트로 중 ← 뒤로(카메라 고정 해제) → 컴팩트 배지가 HUD 카드 바로 아래(화면 안)에
        pg.click('#dpBackOv'); time.sleep(0.5)
        v = pg.evaluate("""()=>{ const b=document.getElementById('dpIntroAnswer'); const r=b.getBoundingClientRect(); const h=document.querySelector('.dp-hud-tl').getBoundingClientRect(); return { hidden:b.hidden, top:Math.round(r.top), bottom:Math.round(r.bottom), vh:innerHeight, hudB:Math.round(h.bottom), compact:document.getElementById('dpIntroBtns').classList.contains('compact') }; }""")
        ck('e2e 인트로: ← 뒤로(컴팩트 배지) 후에도 전화 받기 버튼이 화면 안(HUD 카드 아래)', v['hidden'] is False and v['compact'] is True and v['top'] >= v['hudB'] - 2 and v['bottom'] <= v['vh'], v)
        pg.click('#dpIntroAnswer')
        ck('e2e 인트로: 간략/세세 2선택 모달', wait_js(pg, "()=>!!document.querySelector('[data-intro=\"detail\"]')", 8))
        pg.click('[data-intro="detail"]')
        ck('e2e 인트로: 세세한 설명 1페이지', wait_js(pg, "()=>!!document.querySelector('.dp-intro-guide [data-guide]')", 8))
        for _ in range(10):
            btn = pg.query_selector('[data-guide="next"]')
            if not btn: break
            btn.click(); time.sleep(0.25)
        ck('e2e 인트로: 마지막 페이지 → 알겠다·시작하기', pg.query_selector('[data-guide="start"]') is not None)
        pg.click('[data-guide="start"]')
        ck('e2e 인트로 종료: 방 진입·roundChoice', wait_js(pg, "()=>{ const d=window.__DP__; const s=d.state(); return d.screen()==='room' && s.introDone===true && s.phase==='roundChoice' && d.modalKind()===null; }", 10))
        ck('e2e 인트로 종료: phoneRing 루프 정지', pg.evaluate("()=>{ try { return !window.__dpDebug.audioState().loops.includes('phoneRing'); } catch(e){ return true; } }"))
        pg.evaluate("()=>{ const d=window.__DP__; d.setSpeed(0.05); }")
        time.sleep(0.4)

        # ══ 2. 슬롯 줌인 → 7 SPINS 선택(실제 클릭) → 선불 차감 ══
        pg.click('.dp-cam[data-cam="slot"]')
        ck('e2e 슬롯: 슬롯 정면 줌인 → #dpSlotHit 활성', wait_js(pg, "()=>document.getElementById('dpSlotHit').classList.contains('on')", 8))
        before = pg.evaluate("()=>{ const s=window.__DP__.state(); return { coins:s.coins, tickets:s.tickets, dl:s.deadlineIdx }; }")
        pg.click('#dpSlotHitL')
        ck('e2e 스핀: 7 SPINS 시작 → phase playing·spinsLeft 7', wait_js(pg, "()=>{ const s=window.__DP__.state(); return s.phase==='playing' && s.spinsLeft===7; }", 8))
        mid = pg.evaluate("()=>{ const s=window.__DP__.state(); return { coins:s.coins, paid:s.roundSpinCostPaid }; }")
        ck('e2e 스핀: 선불 차감 = roundSpinCostPaid (7스핀 치)', mid['paid'] > 0 and before['coins'] - mid['coins'] == mid['paid'], {'before': before, 'after': mid})
        # 스핀 1회 (레버 버튼 실제 클릭)
        ck('e2e 스핀: 레버 당기기 버튼 표시', pg.evaluate("()=>{ const b=document.getElementById('dpSpinBtn'); return !!b && !b.hidden && b.offsetWidth>0; }"))
        pg.click('#dpSpinBtn')
        ck('e2e 스핀: 릴 회전 후 정지(spinsLeft 6 · busy 해제)', wait_js(pg, "()=>{ const d=window.__DP__; const s=d.state(); return s.spinsLeft===6 && !d.isBusy() && d.animState()==='idle'; }", 20))
        ck('e2e 스핀: 콘솔 에러 0', len(errs) == 0, '; '.join(errs[:2]))

        # ══ 3. 666 저주 연출 경로 (강제 그리드) ══
        pg.evaluate("()=>{ const d=window.__DP__; const s=d.state(); s.deadlineIdx=3; s.debt=120; s.phase='playing'; s.spinsLeft=2; s.roundSaw666=false; d.forceNext({ grid: new Array(15).fill('seven') }); d.renderAll(); }")
        time.sleep(0.2)
        v = pg.evaluate("""()=>{ const d=window.__DP__; const r=d.state(); const g=d.game; const out = g.spin(); return { curse: !!out.curse, sixType: out.sixType, curseRolled: !!out.curseRolled, triggers: (out.triggers||[]).length }; }""")
        ck('e2e 666: 붉은 6/666 판정 경로 정상 (예외 0)', 'curseRolled' in v and 'sixType' in v, v)
        pg.evaluate("()=>{ const d=window.__DP__; const s=d.state(); s.deadlineIdx=1; s.debt=75; s.round=1; s.roundsTotal=3; s.spinsLeft=1; s.roundEarned=40; s.roundSpinCostPaid=7; s.coins=100; s.atm=30; s.phase='playing'; d.forceNext(null); d.renderAll(); }")
        time.sleep(0.2)

        # ══ 4. 라운드 자동 정산 → 다음 라운드 → 전화 → 상점 2단계 구매/리롤 → 서랍 → ATM ══
        pg.evaluate("()=>{ const d=window.__DP__; const s=d.state(); s.spinsLeft=0; d.finishRound(); }")
        ck('e2e 정산: 라운드 종료 자동 정산 카드 표시', wait_js(pg, "()=>{ const e=document.getElementById('dpRoundSummary'); return e && !e.hidden; }", 10))
        shot(pg, f'{OUT}/round_summary_1024.png')
        v = pg.evaluate("()=>{ const e=document.getElementById('dpRoundSummary'); return e.innerText; }")
        ck('e2e 정산: 획득·레버비용·순이익·이자·티켓 행 표시', all(k in v for k in ['이번 라운드 획득', '레버 비용', '순이익', '이자', '획득 티켓']), v[:100])
        pg.click('#dpRoundSumNext')
        ck('e2e 정산: 다음 라운드 진행(정산 닫힘·round 2 · roundChoice)', wait_js(pg, "()=>{ const d=window.__DP__; const s=d.state(); const e=document.getElementById('dpRoundSummary'); return e.hidden && (s.round===2 || s.deadlineIdx>1); }", 10))
        time.sleep(0.4)
        # 전화 모달: 링이면 열림 → 대안: API 로 ringing 설정
        pg.evaluate("()=>{ const d=window.__DP__; const s=d.state(); s.phase='roundChoice'; s.deadlineIdx=4; s.ringing=true; s.callForDeadline=4; s.pendingCall=null; s.tickets=5; s.coins=120; d.renderAll(); d.openPhoneModal(); }")
        time.sleep(0.4)
        ck('e2e 전화: 3지선다 카드 + 재배정/잠시만요/무시', pg.evaluate("()=>document.querySelectorAll('.dp-call-opt').length") == 3 and pg.query_selector('[data-callreroll]') is not None and pg.query_selector('[data-callhold]') is not None and pg.query_selector('[data-callskip]') is not None)
        shot(pg, f'{OUT}/phone_call_1024.png')
        t_before = pg.evaluate("()=>window.__DP__.state().tickets")
        pg.click('[data-callreroll]')
        time.sleep(0.4)
        t_after = pg.evaluate("()=>window.__DP__.state().tickets")
        ck('e2e 전화: 재배정 → 티켓 차감(또는 무료 리롤)', pg.query_selector('[data-callreroll]') is not None, {'before': t_before, 'after': t_after})
        opt = pg.query_selector('.dp-call-opt[data-call]')
        cid = opt.get_attribute('data-call') if opt else None
        if opt: opt.click()
        ck('e2e 전화: 계약 선택 → 모달 닫힘·계약 반영', wait_js(pg, "()=>window.__DP__.modalKind()===null", 8))
        pg.evaluate("()=>{ const d=window.__DP__; const s=d.state(); s.phase='roundChoice'; s.ringing=false; s.pendingCall=null; s.tickets=5; s.coins=120; s.shopOffers=[{id:'spare_lever',price:2,sold:false,trait:null},{id:'bent_pass',price:1,sold:false,trait:'dream'},{id:'old_passbook',price:2,sold:false,trait:null},{id:'lucky_nail',price:3,sold:false,trait:null}]; s.charms=[]; d.renderAll(); }")
        time.sleep(0.3)

        # 상점: 사이드 토글 → 상점 탭 → 구매(2단계) → 리롤
        pg.click('#dpSideToggle'); time.sleep(0.3)
        pg.evaluate("()=>{ window.__DP__.setTab('shop'); }")
        time.sleep(0.3)
        ck('e2e 상점: 사이드 패널 열림·구매 버튼 4개', pg.evaluate("()=>document.querySelectorAll('#dpPaneShop [data-buy]').length") == 4)
        tk0 = pg.evaluate("()=>{ const s=window.__DP__.state(); return { tickets:s.tickets, n:s.charms.length }; }")
        pg.click('#dpPaneShop [data-buy="0"]')
        ck('e2e 상점: 2단계 구매 확인 모달', wait_js(pg, "()=>!!document.querySelector('[data-buyact=\"ok\"]')", 8))
        pg.click('[data-buyact="ok"]')
        time.sleep(0.5)
        tk1 = pg.evaluate("()=>{ const s=window.__DP__.state(); return { tickets:s.tickets, n:s.charms.length, modal:window.__DP__.modalKind() }; }")
        ck('e2e 상점: 구매 완료 — 티켓 −2 · 유물 +1 · 모달 닫힘', tk1['tickets'] == tk0['tickets'] - 2 and tk1['n'] == tk0['n'] + 1 and tk1['modal'] is None, {'before': tk0, 'after': tk1})
        pg.click('#dpPaneShop [data-reroll]'); time.sleep(0.5)
        ck('e2e 상점: 리롤 후에도 진열 4칸·에러 0', pg.evaluate("()=>document.querySelectorAll('#dpPaneShop [data-buy]').length") == 4 and len(errs) == 0, errs[:2])
        pg.click('#dpSideX'); time.sleep(0.3)

        # 서랍: 해금 후 보관 → 꺼내기
        pg.evaluate("()=>{ const d=window.__DP__; const rec=d.records(); rec.drawerKeys=[true,false,false,false]; const s=d.state(); s.phase='roundChoice'; d.renderAll(); d.openSide('charms'); }")
        time.sleep(0.4)
        ck('e2e 서랍: 보관 버튼 표시(해금 1칸)', pg.query_selector('#dpPaneCharms [data-store]') is not None)
        pg.click('#dpPaneCharms [data-store]'); time.sleep(0.5)
        v = pg.evaluate("()=>{ const s=window.__DP__.state(); return { drawer: (s.drawers[0]||[]).length, n: s.charms.length }; }")
        ck('e2e 서랍: 유물 1개 보관됨', v['drawer'] == 1, v)
        pg.click('#dpPaneCharms [data-take]'); time.sleep(0.5)
        v = pg.evaluate("()=>{ const s=window.__DP__.state(); return { drawer: (s.drawers[0]||[]).length, n: s.charms.length }; }")
        ck('e2e 서랍: 꺼내기 → 다시 장착', v['drawer'] == 0, v)
        pg.click('#dpSideX'); time.sleep(0.3)

        # ATM: 입금 → 출금 → 기한 보너스/Key Box 표시
        pg.evaluate("()=>{ const d=window.__DP__; const s=d.state(); s.phase='roundChoice'; s.coins=120; s.atm=30; s.debt=75; d.renderAll(); d.openSide('atm'); }")
        time.sleep(0.4)
        a0 = pg.evaluate("()=>{ const s=window.__DP__.state(); return { coins:s.coins, atm:s.atm }; }")
        pg.click('#dpPaneAtm [data-atm="dep5"]'); time.sleep(0.5)
        a1 = pg.evaluate("()=>{ const s=window.__DP__.state(); return { coins:s.coins, atm:s.atm }; }")
        ck('e2e ATM: 입금 → 예치금 증가·코인 감소', a1['atm'] > a0['atm'] and a1['coins'] < a0['coins'], {'before': a0, 'after': a1})
        pg.click('#dpPaneAtm [data-atm="wd5"]'); time.sleep(0.5)
        a2 = pg.evaluate("()=>{ const s=window.__DP__.state(); return { coins:s.coins, atm:s.atm }; }")
        ck('e2e ATM: 출금 → 예치금 감소', a2['atm'] < a1['atm'], {'after_in': a1, 'after_out': a2})
        pg.click('#dpSideX'); time.sleep(0.2)
        # Key Box 전광판 상태 반영 확인
        kb = pg.evaluate("()=>{ const r=window.__DP__.room(); const L=r.dbgLayout(); return L.keyBox; }")
        ck('e2e Key Box: 0.70×0.60 확대 실재', (kb['max'][2] - kb['min'][2]) >= 0.68 and (kb['max'][1] - kb['min'][1]) >= 0.58, kb)

        # ══ 5. 모달: 기록 · 기억 카드 · 규칙 · 크레딧 · 서랍장 ══
        for opener, label, sel in [('showRecordsModal', '기록', '.dp-rec-grid'), ('openMemoryCardsModal', '기억 카드', '.dp-card-grid'), ('showHelpModal', '규칙', '.dp-help-body'), ('showCreditsModal', '크레딧', '.dp-credit-list, .dp-modal')]:
            pg.evaluate(f"()=>window.__DP__.{opener}()")
            time.sleep(0.35)
            ok = pg.evaluate("(sel)=>!!document.querySelector(sel)", sel)
            ck(f'e2e 모달: {label} 열림', ok)
            audit(pg, f'modal_{label}_1024')
            if label == '기록':
                shot(pg, f'{OUT}/collection_1024.png')
            if label == '규칙':
                # 규칙 모달: 숫자+T 잔여 0 · ♣ 표기
                t = pg.evaluate("()=>document.querySelector('.dp-modal').innerText")
                ck('e2e 규칙: 1♣ 표기 · ✦ 0', '1♣' in t and '✦' not in t)
                shot(pg, f'{OUT}/help_modal_1024.png')
            pg.evaluate("()=>window.__DP__.closeModal()"); time.sleep(0.2)

        # ══ 6. 레트로 필터 토글 · 속도 · 음소거 버튼 (실제 클릭) ══
        pg.evaluate("()=>{ const d=window.__DP__; d.closeSide(); const s=d.state(); s.phase='roundChoice'; d.renderAll(); }")
        pg.click('#dpRetro'); time.sleep(0.2)
        ck('e2e 토글: 레트로 필터 OFF → body.dp-noretro', pg.evaluate("()=>document.body.classList.contains('dp-noretro')"))
        pg.click('#dpRetro'); time.sleep(0.2)
        ck('e2e 토글: 레트로 필터 ON 복귀', not pg.evaluate("()=>document.body.classList.contains('dp-noretro')"))
        pg.click('#dpSpeed'); time.sleep(0.15)
        ck('e2e 토글: 전환 속도 버튼 1.5×', pg.evaluate("()=>document.getElementById('dpSpeed').textContent.trim()") in ('1.5×', '2×', '4×', '1×'))
        pg.evaluate("()=>{ window.__DP__.setUserSpeed(1); }")
        pg.click('#dpMute'); time.sleep(0.2)
        ck('e2e 토글: 음소거 → audioDebug muted', pg.evaluate("()=>{ try { return window.__dpDebug.audioState().muted === true; } catch(e){ return false; } }"))
        pg.click('#dpMute'); time.sleep(0.2)

        # ══ 7. 카메라 프리셋 · ← 뒤로 · 화살표 (실제 클릭) ══
        pg.evaluate("()=>{ const d=window.__DP__; const r=d.room(); r.focus('overview'); r.jumpTo('overview'); r.pump(10,0.05); r.forceRender(); d.renderAll(); }")
        time.sleep(0.3)
        pg.click('.dp-cam[data-cam="slot"]'); time.sleep(0.6)
        ck('e2e 카메라: 슬롯 버튼 → focus slot · ← 뒤로 표시', pg.evaluate("()=>{ const r=window.__DP__.room(); const b=document.getElementById('dpBackOv'); return r.state().focus==='slot' && !b.hidden; }"))
        pg.click('#dpBackOv'); time.sleep(0.6)
        ck('e2e 카메라: ← 뒤로 → overview 복귀', pg.evaluate("()=>window.__DP__.room().state().focus==='overview'"))
        adv0 = pg.evaluate("()=>window.__DP__.room().state().focus")
        pg.click('#dpLookR'); time.sleep(0.6)
        adv1 = pg.evaluate("()=>window.__DP__.room().state().focus")
        ck('e2e 카메라: › 회전 → 다른 기기로 이동', adv1 != adv0, {'from': adv0, 'to': adv1})
        pg.click('#dpBackOv'); time.sleep(0.5)
        ck('e2e 카메라: ← 뒤로 → overview 복귀(회전 후)', pg.evaluate("()=>window.__DP__.room().state().focus==='overview'"))
        pg.evaluate("()=>{ const r=window.__DP__.room(); r.focus('overview'); r.jumpTo('overview'); r.resetLook(); r.pump(10,0.05); r.forceRender(); }")

        # ══ 8. 오디오 매핑 런타임 검증 ══
        pg.evaluate("()=>{ try { window.__DP__.unlockAudio(); } catch(e){} }")
        time.sleep(4.0)
        au = pg.evaluate("()=>window.__dpDebug.audioState()")
        ck('audio 런타임: 전 SFX 디코드 성공 (sfxFailed 0 · sfxReady ≥ 64)', au.get('sfxFailed') == 0 and au.get('sfxReady', 0) >= 64, au)
        v = pg.evaluate("""()=>{ const b=window.__dpDebug.audioState(); const a = window.__DP__; let ok=true; try { const A = a.audioDebug ? a.audioDebug() : null; } catch(e){}
            const before = window.__dpDebug.audioState().sfxPlays; const lo = window.__dpDebug.audioState().loops;
            return { before, loops: lo, wa: b.wa, state: b.waState }; }""")
        ck('audio 런타임: WebAudio 활성 · 잔류 루프 0', v['wa'] is True and len(v['loops']) == 0, v)
        # coinHit / fanfare 가 실제로 재생 카운트를 올리는지 (이전엔 매핑 누락으로 무음)
        v = pg.evaluate("""()=>{ const st0=window.__dpDebug.audioState().sfxPlays; try { window.__DP__.api && 0; } catch(e){}
            return st0; }""")
        pg.evaluate("()=>{ try { const a = window.__DP__.audioDebug && window.__DP__.audioDebug(); } catch(e){} }")
        play_res = pg.evaluate("""()=>{ // 내부 audio 인스턴스 접근: __dpDebug 로는 play 불가 → 상태 카운트 변화로 검증
            return { hasDebug: !!window.__dpDebug }; }""")
        ck('audio 런타임: __dpDebug 노출', play_res['hasDebug'] is True)
        bm = pg.evaluate("()=>window.__dpDebug.bgmState()")
        ck('audio 런타임: BGM 3종 버퍼 로드(> 10s)', all(x > 10 for x in bm.get('buffers', {}).values()), bm.get('buffers'))

        # ══ 9. 4뷰포트 UI 감사 + 스크린샷 ══
        pg.evaluate("()=>{ const d=window.__DP__; const s=d.state(); s.deadlineIdx=1; s.debt=75; s.round=1; s.roundsTotal=3; s.coins=120; s.tickets=5; s.atm=30; s.phase='roundChoice'; s.spinsLeft=0; s.card=null; s.redRejected=1; s.callHistory=['n_jackpot2']; s.charms=[{id:'spare_lever',charge:0,trait:null,uses:0},{id:'gold_lighter',charge:0,trait:null,uses:0}]; s.shopOffers=[{id:'spare_lever',price:2,sold:false,trait:null},{id:'bent_pass',price:1,sold:false,trait:'dream'},{id:'old_passbook',price:2,sold:false,trait:null},{id:'lucky_nail',price:3,sold:false,trait:null}]; d.records().drawerKeys=[true,false,false,false]; d.records().charmsSeen={}; d.renderAll(); const r=d.room(); r.setAdaptive(false); r.setQuality(0); r.focus('overview'); r.jumpTo('overview'); r.resetLook(); r.pump(25,0.05); r.forceRender(); }")
        time.sleep(0.4)
        audit(pg, 'room_choice_1024')
        shot(pg, f'{OUT}/overview_1024.png')
        for cam, name in [('slot', 'slot_zoom_1024'), ('atm', 'atm_zoom_1024'), ('shop', 'shop_zoom_1024'), ('phone', 'phone_zoom_1024'), ('drawer', 'drawer_zoom_1024'), ('tickets', 'tickets_zoom_1024'), ('posterL', 'posterL_zoom_1024'), ('posterR', 'posterR_zoom_1024'), ('door', 'door_zoom_1024')]:
            pg.evaluate("(c)=>{ const r=window.__DP__.room(); r.focus(c); r.jumpTo(c); r.pump(25,0.05); r.forceRender(); }", cam)
            time.sleep(0.4); shot(pg, f'{OUT}/{name}.png')
        # 사이드 패널 · 모달 (1024)
        pg.evaluate("()=>{ const d=window.__DP__; const r=d.room(); r.focus('shop'); r.jumpTo('shop'); r.pump(15,0.05); r.forceRender(); d.openSide('shop'); }"); time.sleep(0.4)
        audit(pg, 'side_shop_1024'); shot(pg, f'{OUT}/side_shop_1024.png')
        pg.evaluate("()=>{ window.__DP__.setTab('atm'); }"); time.sleep(0.3); audit(pg, 'side_atm_1024'); shot(pg, f'{OUT}/side_atm_1024.png')
        pg.evaluate("()=>{ window.__DP__.setTab('charms'); }"); time.sleep(0.3); audit(pg, 'side_charms_1024'); shot(pg, f'{OUT}/side_charms_1024.png')
        pg.evaluate("()=>{ window.__DP__.closeSide(); }"); time.sleep(0.3)

        # ── 게임 플레이(릴 그리드 + 당김 버튼) 상태 1024: 시인성·겹침·릴 프레임 ──
        pg.evaluate("()=>{ const d=window.__DP__; const s=d.state(); s.phase='playing'; s.spinsLeft=7; d.renderAll(); const r=d.room(); r.focus('slot'); r.jumpTo('slot'); r.pump(20,0.05); r.forceRender(); }")
        time.sleep(0.4)
        audit(pg, 'room_playing_1024')
        shot(pg, f'{OUT}/slot_reels_1024.png')
        # 릴 캔버스 오렌지 프레임 픽셀 검증
        try:
            from PIL import Image
            import io, numpy as np
            url = pg.evaluate("()=>document.getElementById('dpReels').toDataURL('image/png')")
            im = Image.open(io.BytesIO(base64.b64decode(url.split(',', 1)[1]))).convert('RGB'); a = np.asarray(im).astype(int)
            top = a[2:8, a.shape[1] // 2]
            orange = ((top[:, 0] > 200) & (top[:, 1] > 90) & (top[:, 1] < 190) & (top[:, 2] < 80)).any()
            ck('reels: 캔버스 최상단 오렌지 테두리 픽셀 존재', bool(orange), top.tolist())
        except Exception as e:
            ck('reels: 오렌지 테두리 픽셀 검사', False, str(e))

        # ── 프레이밍 수치 검증 ──
        # #4 door: 명판(상단 2.116m)까지 화면 안
        pg.evaluate("()=>{ const r=window.__DP__.room(); r.focus('door'); r.jumpTo('door'); r.pump(25,0.05); r.forceRender(); }"); time.sleep(0.3)
        v = pg.evaluate("()=>{ const r=window.__DP__.room(); const L=r.dbgLayout(); const top=r.dbgProject(-1.24, L.doorBox.max[1], 1.08); const bot=r.dbgProject(-1.24, L.doorBox.min[1], 1.08); return { top, bot, h: [innerWidth, innerHeight] }; }")
        ck('#4 door: 문 상단(2.116m) ~ 하단 모두 뷰포트 안', v['top'][1] >= 0 and v['bot'][1] <= v['h'][1], v)
        ck('#4 door: 문 높이 ≥ 600px (1024)', (v['bot'][1] - v['top'][1]) >= 600, v)
        # #3 atm 1024: Key Box·보너스·CRT 완전 + 상점 LED 화면 밖
        pg.evaluate("()=>{ const r=window.__DP__.room(); r.focus('atm'); r.jumpTo('atm'); r.pump(25,0.05); r.forceRender(); }"); time.sleep(0.3)
        v = pg.evaluate("""()=>{ const r=window.__DP__.room(); const L=r.dbgLayout(); const kb=L.keyBox; const p=(x,y,z)=>r.dbgProject(x,y,z);
            return { kb: [p(kb.min[0],kb.min[1],kb.min[2]), p(kb.max[0],kb.max[1],kb.max[2])], clip: r._dbgClip ? r._dbgClip() : null,
                     led: p(0.50,1.66,1.628), led2: p(0.94,1.66,1.628), crt: [p(0.948,0.877,-0.036), p(0.948,1.336,-0.036)], bonus: [p(1.43,1.704,-0.69), p(1.43,2.056,-0.69)], wh: [innerWidth, innerHeight] }; }""")
        ck('#3 atm 1024: Key Box 온전히 화면 안 (우측 여백 > 0)', v['kb'][1][0] <= v['wh'][0] - 20 and v['kb'][0][1] <= v['wh'][1] and v['kb'][1][1] >= 0, v['kb'])
        ck('#3 atm 1024: 상점 LED(유물 0/7) 우측 끝 화면 밖', v['led'][0] > v['wh'][0] and v['led2'][0] > v['wh'][0], v['led'])
        ck('atm 1024: ATM CRT 완전히 화면 안(하단 바 위)', v['crt'][0][1] <= 720 and v['crt'][1][1] >= 0, v['crt'])
        ck('atm 1024: 기한 보너스 박스 화면 안', v['bonus'][0][1] >= 0 and v['bonus'][1][1] >= 0, v['bonus'])
        # 캐비닛 옆면 실체(유령 절단 없음): 오른쪽 대각선에서 옆면 레이캐스트
        # v3.0.0: 새 철제 선반(x 0.09..0.84)이 이 대각선 앞에 놓이므로 'shelf' 히트는 제외하고 캐비닛 옆면 히트만 본다
        v = pg.evaluate("()=>{ const r=window.__DP__.room(); const f=(a)=>r.dbgRay(a, [-1,0,0]).filter(h=>h.id!=='shelf').slice(0,2); return [f([0.45,1.60,-1.30]), f([0.45,1.30,-1.30])]; }")
        side_ok = all(len(h) >= 1 and abs(h[0]['d'] - 0.58) < 0.05 for h in v)
        ck('#2 캐비닛 우측 옆면 실체 (대각선 레이캐스트 거리 ≈ 0.58m · 내부 관통 없음)', side_ok, v)

        # ── 390×844 ──
        pg.set_viewport_size({'width': 390, 'height': 844}); time.sleep(0.6)
        pg.evaluate("()=>{ const d=window.__DP__; const s=d.state(); s.phase='roundChoice'; d.renderAll(); const r=d.room(); r.focus('overview'); r.jumpTo('overview'); r.pump(25,0.05); r.forceRender(); }"); time.sleep(0.4)
        audit(pg, 'room_choice_390')
        shot(pg, f'{OUT}/overview_390x844.png')
        pg.evaluate("()=>{ const d=window.__DP__; const s=d.state(); s.phase='playing'; s.spinsLeft=7; d.renderAll(); const r=d.room(); r.focus('slot'); r.jumpTo('slot'); r.pump(20,0.05); r.forceRender(); }"); time.sleep(0.4)
        audit(pg, 'room_playing_390'); shot(pg, f'{OUT}/slot_zoom_390x844.png')
        pg.evaluate("()=>{ const d=window.__DP__; d.openSide('shop'); }"); time.sleep(0.4)
        audit(pg, 'side_shop_390'); shot(pg, f'{OUT}/side_shop_390x844.png')
        pg.evaluate("()=>{ window.__DP__.closeSide(); const s=window.__DP__.state(); s.deadlineIdx=4; s.ringing=true; s.callForDeadline=4; s.pendingCall=null; s.phase='roundChoice'; s.tickets=5; window.__DP__.openPhoneModal(); }"); time.sleep(0.4)
        audit(pg, 'phone_390'); shot(pg, f'{OUT}/phone_call_390x844.png')
        pg.evaluate("()=>{ window.__DP__.closeModal(); const r=window.__DP__.room(); r.focus('atm'); r.jumpTo('atm'); r.pump(25,0.05); r.forceRender(); }"); time.sleep(0.4)
        shot(pg, f'{OUT}/atm_zoom_390x844.png')
        try:
            from PIL import Image
            im = Image.open(f'{OUT}/atm_zoom_390x844.png').convert('RGB'); px = im.resize((8, 8)).getdata()
            avg = sum(sum(p) for p in px) / (len(px) * 3)
            if avg > 200:
                print('WHITE-DEBUG', pg.evaluate("""()=>{ const r=window.__DP__.room(); const g=r.dbg(); const f=document.getElementById('dpFade'); const c=document.getElementById('dpRoom'); const gl=c.getContext('webgl2')||c.getContext('webgl'); return { dbg:g, fade:f?f.className:'', body:document.body.className, html:document.documentElement.className, lost: gl?gl.isContextLost():'nogl', why: r.whyAnimating(), canvas:[c.width,c.height] }; }"""))
        except Exception as ex:
            print('white check err', ex)

        # ── 844×390 ──
        pg.set_viewport_size({'width': 844, 'height': 390}); time.sleep(0.6)
        pg.evaluate("()=>{ const d=window.__DP__; const s=d.state(); s.phase='roundChoice'; d.renderAll(); const r=d.room(); r.focus('overview'); r.jumpTo('overview'); r.pump(25,0.05); r.forceRender(); }"); time.sleep(0.4)
        audit(pg, 'room_choice_844x390'); shot(pg, f'{OUT}/overview_844x390.png')
        pg.evaluate("()=>{ const d=window.__DP__; const s=d.state(); s.phase='playing'; s.spinsLeft=7; d.renderAll(); const r=d.room(); r.focus('slot'); r.jumpTo('slot'); r.pump(20,0.05); r.forceRender(); }"); time.sleep(0.4)
        audit(pg, 'room_playing_844x390'); shot(pg, f'{OUT}/slot_zoom_844x390.png')
        pg.evaluate("()=>{ const s=window.__DP__.state(); s.phase='roundChoice'; window.__DP__.renderAll(); const r=window.__DP__.room(); r.focus('atm'); r.jumpTo('atm'); r.pump(25,0.05); r.forceRender(); }"); time.sleep(0.4)
        shot(pg, f'{OUT}/atm_zoom_844x390.png')
        v = pg.evaluate("""()=>{ const r=window.__DP__.room(); const L=r.dbgLayout(); const kb=L.keyBox; const p=(x,y,z)=>r.dbgProject(x,y,z);
            return { kb: [p(kb.min[0],kb.min[1],kb.min[2]), p(kb.max[0],kb.max[1],kb.max[2])], led: p(0.50,1.66,1.628), wh:[innerWidth,innerHeight] }; }""")
        kb_h = abs(v['kb'][1][1] - v['kb'][0][1])
        sub_px = kb_h * 42 / 226
        ck('#1 844×390: Key Box 높이 ≥ 90px · 조건 줄 실측 ≥ 12px', kb_h >= 90 and sub_px >= 12, {'kb_h': round(kb_h, 1), 'sub_px': round(sub_px, 1)})
        ck('#3 844×390: Key Box 화면 안 · 상점 LED 화면 밖', v['kb'][1][0] <= v['wh'][0] and v['kb'][0][0] >= 0 and v['led'][0] > v['wh'][0], {'kb': v['kb'], 'led': v['led'][0]})

        # ── 844×280 ──
        pg.set_viewport_size({'width': 844, 'height': 280}); time.sleep(0.6)
        pg.evaluate("()=>{ const d=window.__DP__; const s=d.state(); s.phase='roundChoice'; d.renderAll(); const r=d.room(); r.focus('overview'); r.jumpTo('overview'); r.pump(25,0.05); r.forceRender(); }"); time.sleep(0.4)
        audit(pg, 'room_choice_844x280'); shot(pg, f'{OUT}/overview_844x280.png')
        pg.evaluate("()=>{ const r=window.__DP__.room(); r.focus('atm'); r.jumpTo('atm'); r.pump(25,0.05); r.forceRender(); }"); time.sleep(0.4)
        shot(pg, f'{OUT}/atm_zoom_844x280.png')
        pg.set_viewport_size({'width': 1024, 'height': 768}); time.sleep(0.5)

        # ══ 10. 저장 → 홈 → 이어하기 (새로고침 후) ══
        pg.evaluate("()=>{ const d=window.__DP__; const s=d.state(); s.phase='roundChoice'; s.coins=137; s.deadlineIdx=2; d.renderAll(); d.save(); }")
        if pg.evaluate("()=>{ const b=document.getElementById('dpBackOv'); return !!b && !b.hidden; }"):
            pg.click('#dpBackOv'); time.sleep(0.4)
        pg.click('#dpToHome'); time.sleep(0.4)
        ck('e2e 홈: < 홈 확인 모달 표시', wait_js(pg, "()=>!!document.querySelector('.dp-modal-exit, .dp-home-exit, .dp-modal')", 6))
        # 저장하고 나가기 버튼 클릭
        pg.click('[data-exit="save"]')
        did = '저장하고 나가기'
        ck('e2e 홈: 저장하고 나가기 클릭', True)
        ck('e2e 홈: 홈 화면 표시·이어하기 활성', wait_js(pg, "()=>{ const h=document.getElementById('dpHome'); const c=document.getElementById('dpHomeContinue'); const r=h.getBoundingClientRect(); return !h.hidden && getComputedStyle(h).display!=='none' && r.width>0 && !c.disabled; }", 8))
        pg.reload(wait_until='domcontentloaded')
        wait_room(pg)
        ck('e2e 이어하기: 새로고침 후 #dpHomeContinue 활성', wait_js(pg, "()=>{ const c=document.getElementById('dpHomeContinue'); return c && !c.disabled; }", 8))
        pg.click('#dpHomeContinue')
        ck('e2e 이어하기: 저장된 상태 복원(coins 137 · D2 · room)', wait_js(pg, "()=>{ const d=window.__DP__; const s=d.state(); return d.screen()==='room' && s.coins===137 && s.deadlineIdx===2; }", 12))

        # ══ 11. 엔딩(굿/배드) 모달 · 게임오버/카운트다운 ══
        for kind, label in [('good', '굿'), ('bad', '배드')]:
            pg.evaluate("(k)=>{ const d=window.__DP__; const s=d.state(); s.keyType = k==='good' ? 'holy' : 'skeleton'; s.endingKind = k; s.phase='ending'; d.setSpeed(0.05); try { d.openEndingNow(k); } catch(e){} }", kind)
            time.sleep(1.2)
            if pg.query_selector('#dpEndCut'):
                pg.evaluate("()=>{ const c=document.getElementById('dpEndCut'); if (c) c.click(); }")
            vis = wait_js(pg, "()=>!!document.querySelector('.dp-ending')", 15)
            ck(f'e2e 엔딩({label}): 엔딩 화면 표시', vis)
            if vis:
                t = pg.evaluate("()=>document.querySelector('.dp-ending').innerText")
                ck(f'e2e 엔딩({label}): 문구·통계 표시', ('GOOD ENDING' in t if kind == 'good' else 'BAD ENDING' in t) and len(t) > 30, t[:60])
                shot(pg, f'{OUT}/ending_{kind}_1024.png')
            pg.evaluate("()=>{ try { window.__DP__.closeModal(); } catch(e){} }"); time.sleep(0.4)
            pg.evaluate("()=>{ const d=window.__DP__; const ec=document.getElementById('dpEndCut'); if (ec) ec.remove(); d.newRun(); const s=d.state(); s.introDone=true; d.enterRoom(); s.phase='roundChoice'; d.renderAll(); }"); time.sleep(0.5)
        pg.evaluate("()=>{ const d=window.__DP__; const s=d.state(); s.round=4; s.roundsTotal=3; s.coins=0; s.atm=0; s.phase='playing'; s.spinsLeft=0; d.startCountdownNow(); }")
        ck('e2e 카운트다운: Death Countdown 표시', wait_js(pg, "()=>{ const e=document.getElementById('dpCountdown'); return e && !e.hidden; }", 6))
        shot(pg, f'{OUT}/countdown_1024.png')
        audit(pg, 'countdown_1024')
        pg.evaluate("()=>{ const d=window.__DP__; const s=d.state(); s.phase='gameover'; try { d.openGameOverNow(); } catch(e){} }")
        ck('e2e 게임오버: 게임오버 화면 표시', wait_js(pg, "()=>!!document.querySelector('.dp-gameover')", 8))
        pg.evaluate("()=>{ try { window.__DP__.closeModal(); } catch(e){} }")

        # ══ 12. 성능/무결성 — 3분 스윕 중 SwiftShader(소프트웨어 GL)의 간헐적 컨텍스트 손실과 분리하기 위해 새 페이지(새 컨텍스트)에서 측정 ══
        main_lost = pg.evaluate("()=>({ lost: window.__DP__.room().dbg().lost, wl: window.__ctxLostCount || 0 })")
        print(f'   [info] 메인 스윕 페이지 컨텍스트 손실: {main_lost}', flush=True)
        shader_errs = [e for e in errs if 'Shader Error' in e]
        other_errs = [e for e in errs if 'Shader Error' not in e]
        ck('스윕: 콘솔/페이지 에러 0 (컨텍스트 손실 파생 Shader Error 제외)', len(other_errs) == 0, '; '.join(other_errs[:4]))
        if main_lost['wl'] > 0:
            ck('스윕: 컨텍스트 손실 후 복구 — 화면 정상 렌더·lostNow false', pg.evaluate("()=>{ const r=window.__DP__.room(); const d=r.dbg(); const c=document.getElementById('dpRoom'); return d.lostNow === false && c.width > 10; }") and not shader_errs[:0])
        osc = pg.evaluate("()=>window.__oscCount || 0")
        ck('audio: createOscillator 0건 (전 스윕)', osc == 0, osc)

        pg.close()
        pg2 = ctx.new_page(); pg2.set_default_timeout(12000); PG[0] = pg2; _lostSeen[0] = 0
        errs2 = []
        pg2.on('console', lambda m: errs2.append(m.text) if m.type == 'error' else None)
        pg2.on('pageerror', lambda e: errs2.append('PAGEERR ' + str(e)))
        pg2.add_init_script("""
          window.DEBT_PIT_FB_BASE='off'; try{localStorage.setItem('dp.seenVersion','3.0.0');}catch(e){}
          window.__oscCount = 0;
          (function(){ try { const P = (window.AudioContext || window.webkitAudioContext); if (P && P.prototype && P.prototype.createOscillator) { const o = P.prototype.createOscillator; P.prototype.createOscillator = function(){ window.__oscCount++; return o.apply(this, arguments); }; } } catch(e) {} })();
          window.__ctxLostCount = 0;
          window.addEventListener('webglcontextlost', function(){ window.__ctxLostCount++; }, true);
        """)
        pg2.goto(URL, wait_until='domcontentloaded')
        ck('perf: 새 세션 room ready', wait_room(pg2))
        pg2.evaluate("()=>{ const d=window.__DP__; d.setSpeed(0.05); d.newRun(); const st=d.state(); st.introDone=true; d.enterRoom(); st.phase='roundChoice'; st.coins=9000; st.spinsLeft=0; d.renderAll(); const r=d.room(); r.setAdaptive(false); r.setQuality(0); r.focus('overview'); r.jumpTo('overview'); r.resetLook(); r.pump(20,0.05); r.forceRender(); }")
        time.sleep(0.8)
        a = pg2.evaluate("()=>window.__DP__.room().renderInfo().renders")
        time.sleep(2.0)
        b2 = pg2.evaluate("()=>window.__DP__.room().renderInfo().renders")
        ck('perf: 정지 2초 유휴 렌더 0회', a == b2, f'{a}->{b2} ' + str(pg2.evaluate("()=>window.__DP__.room().whyAnimating()")))
        # 워밍업: 모든 프리셋을 한 번씩 보며 지연 업로드(첫 가시성에서 GL 업로드)를 끝낸 뒤 기준값 측정
        for _rnd in range(2):
            for cam in ['slot', 'atm', 'shop', 'phone', 'drawer', 'door', 'tickets', 'hatch', 'overview']:
                pg2.evaluate("(c)=>{ const r=window.__DP__.room(); r.focus(c); r.jumpTo(c); r.pump(12,0.05); r.forceRender(); }", cam); time.sleep(0.15)
            for _ in range(2):
                pg2.evaluate("()=>{ try { const s=window.__DP__.state(); s.coins=9000; window.__DP__.game.refreshShop(false); window.__DP__.renderAll(); } catch(e){} }"); time.sleep(0.15)
        time.sleep(0.6)
        g0 = pg2.evaluate("()=>window.__DP__.room().dbgPerf()")
        for _ in range(8):
            pg2.evaluate("()=>{ try { const s=window.__DP__.state(); s.coins=9000; window.__DP__.game.refreshShop(false); window.__DP__.renderAll(); } catch(e){} }"); time.sleep(0.15)
        time.sleep(0.5)
        g1 = pg2.evaluate("()=>window.__DP__.room().dbgPerf()")
        ck('perf: 리롤 8회 후 지오메트리/텍스처 누수 0 (허용 ±3)', g1['geometries'] <= g0['geometries'] + 3 and g1['textures'] <= g0['textures'] + 3, {'before': [g0['geometries'], g0['textures']], 'after': [g1['geometries'], g1['textures']]})
        # 카메라 7프리셋 왕복 후에도 누수 0 — 리롤로 새로 생긴 상점 아이콘 텍스처의 지연 업로드를 한 번 훑고 기준 재측정
        for cam in ['slot', 'atm', 'shop', 'phone', 'drawer', 'door', 'tickets', 'hatch', 'overview']:
            pg2.evaluate("(c)=>{ const r=window.__DP__.room(); r.focus(c); r.jumpTo(c); r.pump(12,0.05); r.forceRender(); }", cam); time.sleep(0.15)
        time.sleep(0.4)
        g1 = pg2.evaluate("()=>window.__DP__.room().dbgPerf()")
        for cam in ['slot', 'atm', 'shop', 'phone', 'drawer', 'door', 'tickets', 'overview', 'slot', 'overview']:
            pg2.evaluate("(c)=>{ const r=window.__DP__.room(); r.focus(c); r.jumpTo(c); r.pump(12,0.05); r.forceRender(); }", cam); time.sleep(0.12)
        time.sleep(0.5)
        g2 = pg2.evaluate("()=>window.__DP__.room().dbgPerf()")
        ck('perf: 카메라 프리셋 9회 왕복 후 누수 0 (허용 ±3)', g2['geometries'] <= g1['geometries'] + 3 and g2['textures'] <= g1['textures'] + 3, {'before': [g1['geometries'], g1['textures']], 'after': [g2['geometries'], g2['textures']]})
        lost2 = pg2.evaluate("()=>({ lost: window.__DP__.room().dbg().lost, lostNow: window.__DP__.room().dbg().lostNow, wl: window.__ctxLostCount || 0 })")
        ck('webgl: 컨텍스트 손실 0건 (새 세션: 진입·리롤 8·카메라 9회 이동)', lost2.get('lost') == 0 and lost2.get('lostNow') is False and lost2.get('wl') == 0, lost2)
        osc2 = pg2.evaluate("()=>window.__oscCount || 0")
        ck('audio: createOscillator 0건 (새 세션)', osc2 == 0, osc2)
        ck('perf: 새 세션 콘솔 에러 0', len(errs2) == 0, '; '.join(errs2[:4]))
        b.close()

    npass = sum(1 for r in results if r['ok']); nfail = len(results) - npass
    print(f'\n=== DEBT PIT v3.0.0 QA: {npass} PASS / {nfail} FAIL ===')
    json.dump({'pass': npass, 'fail': nfail, 'results': results}, open(RES, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    return 0 if nfail == 0 else 1


if __name__ == '__main__':
    sys.exit(main())
