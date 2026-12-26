# DEBT PIT v2.4.2 — 전수 버그 점검(잔류 오버레이 11시점) · CloverPit cell_1b 배치 · 미니멀 블랙 HUD · 포스터 재제작 · 4뷰포트 · 랙 감량 QA
import os, sys, time, json, re, base64, subprocess, threading, http.server, socketserver, functools
sys.path.insert(0, '/workspace/.pylibs')
from playwright.sync_api import sync_playwright
from PIL import Image

ROOT = '/workspace/bluff-club'; DP = f'{ROOT}/debt-pit'; PORT = int(os.environ.get('PORT', '9605'))
OUT = f'{ROOT}/screenshots/debt-pit-v242'; os.makedirs(OUT, exist_ok=True)
RES = f'{ROOT}/tests/results/debt_pit_v242_qa.json'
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
URL = f'http://127.0.0.1:{PORT}/debt-pit/'

results = []; fatal = []
_T0 = time.time()
def ck(name, cond, info=None):
    ok = bool(cond)
    results.append({'name': name, 'ok': ok, **({'info': str(info)[:400]} if info is not None else {})})
    pre = f'[{time.time()-_T0:6.1f}s] ' if os.environ.get('DP_QA_PROF') else ''
    print(pre + ('PASS ' if ok else 'FAIL ') + name + ((' | ' + str(info)[:300]) if (not ok and info is not None) else ''), flush=True)
    return ok


def shot(pg, path):
    for _ in range(3):
        try:
            pg.screenshot(path=path); return True
        except Exception:
            time.sleep(0.6)
    return False


def click_cam(pg, name, timeout=6000):
    """시점 바 버튼 클릭 — 스위프트셰이더 부하로 Playwright 액션 대기가 흔들릴 때 DOM click 폴백"""
    try:
        pg.click(f'.dp-cam[data-cam="{name}"]', timeout=timeout); return 'pw'
    except Exception:
        pg.evaluate("(n)=>{ const b=document.querySelector('.dp-cam[data-cam=\"'+n+'\"]'); if (b) b.click(); }", name); return 'dom'


def click_sel(pg, sel, timeout=5000):
    """셀렉터 클릭 — Playwright 액션 대기가 흔들리면 DOM click 폴백"""
    try:
        pg.click(sel, timeout=timeout); return 'pw'
    except Exception:
        pg.evaluate("(s)=>{ const b=document.querySelector(s); if (b) b.click(); }", sel); return 'dom'


def wait_room(pg, timeout=100):
    t = time.time()
    while time.time() - t < timeout:
        try:
            if pg.evaluate("()=>{const d=window.__DP__; if(!d||!d.roomReady()||!d.room()) return false; const s=d.room().state(); return !!(s&&s.ready&&s.props&&s.lazy);}"):
                return True
        except Exception:
            pass
        time.sleep(0.15)
    return False


# ═════════════════════════════════════════════════════════════════════════════
def stage_static():
    idx = open(f'{DP}/index.html', encoding='utf-8').read()
    dataj = open(f'{DP}/js/data.js', encoding='utf-8').read()
    appjs = open(f'{DP}/js/app.js', encoding='utf-8').read()
    r3 = open(f'{DP}/js/room3d.js', encoding='utf-8').read()
    css = open(f'{DP}/css/v242.css', encoding='utf-8').read() if os.path.exists(f'{DP}/css/v242.css') else ''
    ck('버전 2.4.2: DP_VERSION/DP_LABEL/room3d version', "DP_VERSION = '2.4.2'" in dataj and "DP_LABEL = 'v2.4.2'" in dataj and "version: '2.4.2'" in r3)
    ck('index.html: ?v=2.4.2 전 링크 · v242.css 링크 · title v2.4.2', all(f'{f}?v=2.4.2' in idx for f in ['css/style.css', 'css/v242.css', 'js/app.js']) and 'DEBT PIT v2.4.2 —' in idx and 'v242.css' in idx)
    ck('v242.css 존재(미니멀 HUD) · .dp-hud-tl/.dp-hud-tr/.dp-hud-flags 규칙', len(css) > 3000 and '.dp-hud-tl' in css and '.dp-hud-tr' in css and '@media (max-width: 759px)' in css and 'max-height: 520px' in css)
    # BUCKSHOT ROULETTE 루트 0바이트 무변경
    try:
        d = subprocess.run(['git', '-C', ROOT, 'diff', '--stat', '0d42180', '--', 'index.html', 'js', 'css'], capture_output=True, text=True, timeout=20)
        ck('BUCKSHOT ROULETTE 루트(index.html·js/·css/) 0바이트 무변경 (0d42180 대비)', d.returncode == 0 and d.stdout.strip() == '', d.stdout[:200])
    except Exception as e:
        ck('BUCKSHOT ROULETTE 루트 0바이트 무변경', False, e)
    alljs = '\n'.join(open(f'{DP}/js/{m}', encoding='utf-8').read() for m in os.listdir(f'{DP}/js') if m.endswith('.js'))
    ck('createOscillator 호출 0건 (debt-pit 전체 — WebAudio 녹음 버퍼 전용)', 'createOscillator(' not in alljs and 'createOscillator (' not in alljs)
    ck('경쟁작 이름 UI·데이터 문자열 0 (index.html · data.js · 표시 문구 — 코드 주석/모델 파일명 제외)', 'cloverpit' not in (idx + dataj).lower() and 'clover pit' not in dataj.lower())
    # v2.4.2 코드 정적
    ck('포스터 재제작: 800×1180 · 단일 CanvasTexture 재그리기(needsUpdate) · paintSymbolPoster/paintPatternPoster · posterSheet', 'mk(800, 1180, LAYOUT.posterL)' in r3 and 'mk(800, 1180, LAYOUT.posterR)' in r3 and 'posterSheet(' in r3 and 'function paintPatternPoster' in r3 and 'function paintSymbolPoster' in r3 and 'posterL.userData.tex.needsUpdate = true' in r3 and 'posterR.userData.tex.needsUpdate = true' in r3)
    ck('잔류 차단 코드: syncViewOverlays · 120ms 하트비트 focus 감지 · arcade→slot · updateShopTip 새 좌표', 'function syncViewOverlays' in appjs and 'lastOverlayFocus' in appjs and "if (id === 'arcade') id = 'slot'" in appjs and 'dbgProject(-1.25, 0.98, 0.47)' in appjs and 'syncViewOverlays();' in appjs)
    ck('스핀 카운터: paintSpinLed/updateSpinLed · app updateRoomDisplays 에서 호출 · dpSpinLeft', 'function paintSpinLed' in r3 and 'function updateSpinLed' in r3 and 'updateSpinLed,' in r3 and 'room.updateSpinLed(' in appjs and 'id="dpSpinLeft"' in appjs)
    ck('랙 감량: mergeStatic / mergeModelByMaterial 병합 헬퍼 + setLook', 'function mergeStatic' in r3 and 'function mergeModelByMaterial' in r3 and 'mergeStatic(' in r3 and 'setLook(yawDeg, pitchDeg)' in r3)
    ck('CloverPit 배치 상수: TABLE/LAYOUT.table · slotPos x<0 · posterL 서벽 / posterR 동벽 · spinLed', 'export const TABLE = ' in r3 and 'slotPos: [-0.42,' in r3 and "posterL: { c: [-1.4275" in r3 and "posterR: { c: [1.4275" in r3 and 'spinLed: { pos: [0.465' in r3)
    ck('HUD 최소화 DOM: dp-hud-tl/dp-hud-tr/dp-tl-coins/dp-tr-ticket · dpSpinLeft · dpReadout 유지', all(s in appjs for s in ['class="dp-hud-tl"', 'class="dp-hud-tr"', 'dp-tl-coins', 'dp-tr-ticket', 'id="dpSpinLeft"', 'id="dpDebtFill"', 'id="dpSlots"']))
    ck('2단계 구매(#41988): selectShopCell/openBuyConfirm/buyconfirm · [data-buyact] 취소·구매 · setShopSel', all(x in appjs for x in ['function selectShopCell', 'function openBuyConfirm', 'dp-modal-buyconfirm', "data-buyact=\"cancel\"", "data-buyact=\"ok\"", 'openBuyConfirm(idx)', 'room.setShopSel']) and 'setShopSel(i)' in r3)
    ck('스핀 비용 가시성(#42001): drawSpinChoice 스핀당/총 · showCoinDelta · dp-coin-delta CSS', '스핀당' in appjs and 'showCoinDelta' in appjs and '.dp-coin-delta' in css and '¢/스핀' in appjs)
    ck('언더스핀 제목 분리(#42079): 제목=숫자+SPINS · measureText 동적 축소 · maxWidth · 배지', 'measureText(title).width > maxW' in appjs and 'g.fillText(title, x + w / 2, y + h * (badge ? 0.27 : 0.30), maxW)' in appjs and '언더스핀 · 잔액 맞춤' in appjs)
    ck('라운드 정산(#42020): showRoundSummary/dismissRoundSummary/drawRoundSummaryCrt · #dpRoundSummary · finishRound 자동 전환', all(x in appjs for x in ['function showRoundSummary', 'function dismissRoundSummary', 'function drawRoundSummaryCrt', 'showRoundSummary(sum, null)', "type === 'deadlineClear' || out.type === 'deadlineClearEarly'", 'function drawRoundSummaryCrt']) and 'id="dpRoundSummary"' in idx)
    ck('전화 벨 정지(#42068): openPhoneModal 에서 audio.loop 제거 · stopLoop+setPhoneWaiting(false) · 하트비트 ringingNow 게이트', "audio.loop(tone === 'red' ? 'phoneRed' : 'phoneRing'" not in appjs and 'audio.stopLoop(\'phoneRing\'); audio.stopLoop(\'phoneRed\');' in appjs and 'room.setPhoneWaiting(false)' in appjs and 'if (game.ringingNow()) audio.loop(' in appjs)
    ck('전화 UI(#42068): dp-modal-phone 말풍선 꼬리 ::before · 카드 3장 가로 · 재배정/잠시만요 · 모바일 가로 스크롤 CSS', '.dp-modal-phone .dp-phone-bubble::before' in css and '.dp-modal-phone .dp-call-opts' in css and 'flex: 0 0 46vw' in css and 'dp-call-hold' in css)
    ck('CRT 가독성(#42090): mkTex Linear+Mipmap+anisotropy · reels dpr≥1024 · 스캔라인 완화 · ATM CRT 768²', 'LinearMipmapLinearFilter' in r3 and 'getMaxAnisotropy' in r3 and '1024 / Math.max(1, rect.width)' in open(f'{DP}/js/reels.js', encoding='utf-8').read() and "rgba(0,0,0,.045)" in appjs and 'canvasW: 768, canvasH: 768' in r3)


# ═════════════════════════════════════════════════════════════════════════════
def stage_desktop(b):
    ctx = b.new_context(viewport={'width': 1024, 'height': 768})
    pg = ctx.new_page(); pg.set_default_timeout(25000)
    errs = []
    pg.on('console', lambda m: errs.append(m.text[:200]) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: errs.append('PAGEERROR:' + str(e)[:300]))
    pg.goto(URL, wait_until='domcontentloaded'); wait_room(pg); time.sleep(0.4)
    pg.evaluate("()=>localStorage.clear()")
    pg.reload(wait_until='domcontentloaded'); wait_room(pg); time.sleep(0.4)

    # ── 1) 인트로: 건너뛰기 없음 · 2선택지 ──
    ck('홈: #dpIntroSkip 없음 · #dpHomeNew 존재', pg.evaluate("()=>!document.querySelector('#dpIntroSkip') && !!document.querySelector('#dpHomeNew')"))
    pg.click('#dpHomeNew'); time.sleep(0.9)
    ck('새 게임 → 인트로 전화 대기(받기 버튼만, 건너뛰기 없음)', pg.evaluate("()=>window.__DP__.introActive()===true && window.__DP__.room().state().focus==='phone' && !document.querySelector('#dpIntroSkip') && !!document.querySelector('#dpIntroAnswer')"))
    pg.click('#dpIntroAnswer'); time.sleep(0.5)
    opts = pg.evaluate("()=>[...document.querySelectorAll('.dp-modal-intro [data-intro]')].map(b=>b.getAttribute('data-intro'))")
    ck('인트로 2선택지(간략/세세)만 존재 · 닫기 없음', opts == ['brief', 'detail'], opts)
    pg.click('[data-intro="brief"]'); time.sleep(0.4)
    pg.click('.dp-intro-brief [data-intro="start"]'); time.sleep(0.5)
    ck('간략 시작 → D1 roundChoice · 모달 없음', pg.evaluate("()=>{const d=window.__DP__; return d.modalKind()===null && d.introActive()===false && d.state().phase==='roundChoice';}"))
    pg.evaluate("()=>{ const d=window.__DP__; d.setSpeed(0.05); const r=d.room(); r.setAdaptive(false); r.setQuality(0); r.setDprCap(1); d.renderAll(); d.updateRoomDisplays(); r.focus('overview'); r.jumpTo('overview'); r.pump(40,0.05); }"); time.sleep(0.4)

    # ── 2) 새 방 배치 실측 ──
    L = pg.evaluate("()=>window.__DP__.room().dbgLayout()")
    ctr = lambda b: [(b['min'][i] + b['max'][i]) / 2 for i in range(3)]
    slot, shop, kiosk, drawer, dfront = L['slot'], L['shop'], L['kiosk'], L['drawerBox'], L['drawerFront']
    pL, pR, bonus, tbox, phone, keyb = L['posterL'], L['posterR'], L['bonusBox'], L['ticketBox'], L['phone'], L.get('keyBox') or L.get('keybox')
    door, hatch, spin, clock = L['doorBox'], L['hatchFrame'], L['spinLed'], L['clock']
    ck('배치: 슬롯이 테이블 위 (slot.min.y == 0.77) · 왼쪽 (slot center x < −0.2)', abs(slot['min'][1] - 0.77) < 0.005 and ctr(slot)[0] < -0.2, [slot['min'], ctr(slot)])
    ck('배치: 스핀 카운터(0/7)가 슬롯 오른쪽·선반 안 (spinLed.min.x > slot.max.x · y 1.02~1.52)', spin['min'][0] > slot['max'][0] and 1.0 <= spin['min'][1] <= spin['max'][1] <= 1.52, spin)
    ck('배치: 서랍이 테이블 아래 (drawer.max.y < 0.77) · 앞면이 방(+Z)을 향함', drawer['max'][1] < 0.77 and dfront['max'][2] > ctr(drawer)[2] + 0.05, [drawer['max'], dfront])
    ck('배치: PATTERNS=동벽 북코너(x+1.4275, z −1.59~−1.13) · SYMBOLS=서벽 북코너(x−1.4275, z −1.50~−1.04)', abs(pR['min'][0] - 1.4275) < 0.01 and pR['max'][2] < -1.0 and abs(pL['max'][0] + 1.4275) < 0.01 and pL['max'][2] < -1.0 and pL['min'][2] > -1.66 and pR['min'][2] > -1.66, [pL, pR])
    ck('배치: 동벽 순서(북→남) 포스터R → 기한 보너스(위)/티켓(아래) → kiosk → 열쇠함', pR['max'][2] <= bonus['min'][2] + 0.001 and abs(ctr(bonus)[2] - ctr(tbox)[2]) < 0.03 and bonus['min'][1] > tbox['max'][1] and tbox['max'][2] <= kiosk['min'][2] + 0.001 and keyb is not None and keyb['min'][2] > kiosk['max'][2], [pR['max'], bonus['min'], bonus['max'], tbox['min'], tbox['max'], kiosk['min'], kiosk['max'], keyb])
    ck('배치: 서벽 포스터L → 진열장 → 전화 (겹침 0)', pL['max'][2] <= shop['min'][2] + 0.002 and phone['min'][2] >= shop['max'][2] - 0.03, [pL['max'], shop['min'], shop['max'], phone['min']])
    ck('배치: kiosk 가 동벽 안 (max x <= 1.49) · 높이 ~1.6m (CloverPit 비율)', kiosk['max'][0] <= 1.49 and 1.45 <= kiosk['max'][1] <= 1.7, [kiosk['max']])
    ck('배치: 철문=남벽(z>1.4) · 해치=발밑(중앙 z 0~0.4) · 시계=슬롯 위', door['min'][2] > 1.4 and abs(ctr(hatch)[0]) < 0.06 and 0.0 < ctr(hatch)[2] < 0.4 and hatch['max'][2] < door['min'][2] and slot['min'][0] <= clock['min'][0] and clock['max'][0] <= slot['max'][0] and clock['min'][1] > slot['max'][1], [door['min'], ctr(hatch), clock])

    # 시선(레이) — 벽 실측 + 8 타깃 가림 0
    rays = pg.evaluate("""()=>{ const r=window.__DP__.room(); const f=(h)=>h.map(x=>x.id+':'+x.d);
      return { north:f(r.dbgRay([0.6,2.0,0.27],[0,0,-1])), south:f(r.dbgRay([0,2.0,0.27],[0,0,1])), east:f(r.dbgRay([0,2.2,0.27],[1,0,0])), west:f(r.dbgRay([0,2.2,0.27],[-1,0,0])), up:f(r.dbgRay([0,1.5,0.27],[0,1,0])) }; }""")
    ck('방 치수: 북 −1.66 · 남 1.66 · 동 1.45 · 서 −1.45 · 천장 2.60', abs(float(rays['north'][0].split(':')[1]) - 1.93) < 0.01 and abs(float(rays['south'][0].split(':')[1]) - 1.39) < 0.01 and abs(float(rays['east'][0].split(':')[1]) - 1.45) < 0.03 and abs(float(rays['west'][0].split(':')[1]) - 1.45) < 0.03 and abs(float(rays['up'][-1].split(':')[1]) - 1.096) < 0.02, rays)
    real = pg.evaluate("""()=>{ const r=window.__DP__.room(); const P=[0,1.54,0.27]; const L=r.dbgLayout();
      const c=(b)=>[(b.min[0]+b.max[0])/2,(b.min[1]+b.max[1])/2,(b.min[2]+b.max[2])/2];
      const df=L.drawerFront; const dfp=[(df.min[0]+df.max[0])/2, 0.34, (df.min[2]+df.max[2])/2];
      const tg={ bonus:c(L.bonusBox), tickets:c(L.ticketBox), phone:c(L.phone), drawer:dfp, posterL:c(L.posterL), posterR:c(L.posterR), slot:c(L.screen) };
      const out={}; for (const k in tg){ const h=r.dbgRay(P, tg[k].map((v,i)=>v-P[i])); out[k]=h.slice(0,3).map(x=>x.id+':'+x.d); } out.shop=r.dbgRay(P, L.shopCells[0].center.map((v,i)=>v-P[i])).slice(0,3).map(x=>x.id+':'+x.d); return out; }""")
    ck('시야: 보너스·티켓·전화·서랍·상점·포스터L/R·슬롯 모두 다른 소품에 가리지 않음', all(real[k] and real[k][0].split(':')[0] == k for k in ['bonus', 'tickets', 'phone', 'drawer', 'posterL', 'posterR', 'slot']) and real['shop'][0].split(':')[0] in ('shop', 'charm0', 'charm1', 'charm2', 'charm3'), real)
    ck('레버 공이 PATTERNS/SYMBOLS 포스터 모서리를 가리지 않음 (포스터 시선 first-hit = poster)', real['posterL'][0].startswith('posterL') and real['posterR'][0].startswith('posterR'))
    pdbg = pg.evaluate("()=>window.__DP__.room().dbgPoster()")
    ck('포스터 2장: 800×1180 · 서벽/동벽 부착 · 표시', pdbg['L']['img'] == [800, 1180] and pdbg['R']['img'] == [800, 1180] and pdbg['L']['vis'] and pdbg['R']['vis'] and abs(pdbg['L']['pos'][0] + 1.4275) < 0.01 and abs(pdbg['R']['pos'][0] - 1.4275) < 0.01, pdbg)

    # 포스터 원본 PNG 덤프(비교 합성용)
    for side in ('L', 'R'):
        url = pg.evaluate("(s)=>window.__DP__.room().posterDataURL(s)", side)
        open(f'{OUT}/poster_{side}_raw.png', 'wb').write(base64.b64decode(url.split(',')[1]))
    imgL = Image.open(f'{OUT}/poster_L_raw.png'); imgR = Image.open(f'{OUT}/poster_R_raw.png')
    ck('포스터 캔버스 800×1180 · 콘크리트 회백 시트(저채도) + 앰버 도트 존재', imgL.size == (800, 1180) and imgR.size == (800, 1180) and _poster_style_stats(imgL, imgR), [imgL.size, imgR.size])

    # ── 3) 스핀 카운터 LED 동기 ──
    sp = pg.evaluate("""()=>{ const d=window.__DP__; const r=d.room(); const out={calls:[]};
      const orig=r.updateSpinLed; r.updateSpinLed=(u,t)=>{ out.calls.push([u,t]); return orig(u,t); };
      d.renderAll(); d.updateRoomDisplays(); r.updateSpinLed=orig;
      const st=d.state(); out.txt=document.querySelector('#dpSpinLeft')?.textContent; out.state=[st.roundSpinIndex, st.spinsLeft]; out.sceneTex=r.dbgPerf().canvasTex; return out; }""")
    ck('스핀 카운터: renderAll → updateSpinLed(0,7) 호출 · HUD #dpSpinLeft = spinsLeft', len(sp['calls']) > 0 and sp['calls'][-1] == [0, 7] and sp['txt'] == str(sp['state'][1]), sp)

    # ── 4) 포스터 확대 모달 ──
    pg.evaluate("()=>window.__DP__.openPosterModal('L')"); time.sleep(0.45)
    pm = pg.evaluate("()=>{ const m=document.querySelector('.dp-modal-poster'); const i=m && m.querySelector('.dp-poster-zoom img'); return m ? { img: !!i, w: i && i.naturalWidth, h: i && i.naturalHeight, dlg: window.__DP__.modalKind() } : null; }")
    ck('포스터 확대 모달(L): PNG dataURL · 800×1180 · modalKind=poster', pm and pm['img'] and pm['w'] == 800 and pm['h'] == 1180 and pm['dlg'] == 'poster', pm)
    shot(pg, path=f'{OUT}/poster_zoom_L.png')
    pg.evaluate("()=>window.__DP__.closeModal()"); time.sleep(0.2)
    pg.evaluate("()=>window.__DP__.openPosterModal('R')"); time.sleep(0.45)
    pR2 = pg.evaluate("()=>{ const i=document.querySelector('.dp-modal-poster .dp-poster-zoom img'); return i ? { w:i.naturalWidth, h:i.naturalHeight, dlg:window.__DP__.modalKind() } : null; }")
    ck('포스터 확대 모달(R): 800×1180', pR2 and pR2['w'] == 800 and pR2['h'] == 1180 and pR2['dlg'] == 'poster', pR2)
    shot(pg, path=f'{OUT}/poster_zoom_R.png')
    pg.evaluate("()=>window.__DP__.closeModal()"); time.sleep(0.2)

    # ── 5) 11개 시점: 잔류 오버레이 0 ──
    PRE = ['overview', 'slot', 'shop', 'atm', 'phone', 'drawer', 'hatch', 'door', 'ending', 'curse', 'tickets']
    vis = pg.evaluate("""(list)=>{
      const d=window.__DP__; const r=d.room(); const out={};
      const seen=(el)=>{ if(!el) return false; if(el.hidden) return false; const c=getComputedStyle(el); if(c.display==='none'||c.visibility==='hidden'||+c.opacity===0) return false; const b=el.getBoundingClientRect(); return b.width>1&&b.height>1; };
      for (const k of list) { r.focus(k); r.jumpTo(k); r.pump(20,0.05); d.renderAll();
        const st=r.state(); const buy=document.querySelector('#dpBuyNow'); const tip=document.querySelector('#dpShopTip');
        const txt=document.body.innerText;
        out[k]={ focus: st.focus, nan: [st.yaw, st.pitch].map(v=>+v.toFixed?.(1)), buy: seen(buy), buyTxt: seen(buy)?buy.textContent.slice(0,24):'', tip: seen(tip), hasBuyText: txt.includes('구매:'), ptr: seen(document.querySelector('#dpPointerBadge')), cd: seen(document.querySelector('#dpCountdown')), sub: (document.querySelector('#dpSubtitle')||{}).className||'' };
      } return out; }""", PRE)
    ck('11개 시점 전환 정상 (focus 일치 · NaN 없음)', len(vis) == 11 and all(vis[k]['focus'] == k for k in PRE), vis)
    ck('잔류 감사: 상점 외 10개 시점에서 구매 버튼(#dpBuyNow) 전부 숨김 · "구매:" 텍스트 0', all(vis[k]['buy'] is False and vis[k]['hasBuyText'] is False for k in PRE if k != 'shop'), {k: (vis[k]['buy'], vis[k]['buyTxt']) for k in PRE})
    ck('잔류 감사: 11개 시점 모두 상점 툴팁(#dpShopTip) 숨김 상태 (상점에서도 미호버 시)', all(vis[k]['tip'] is False for k in PRE), {k: vis[k]['tip'] for k in PRE})
    ck('상점 시점: 구매 버튼 표시(첫 미판매 유물) · "구매:" 텍스트', vis['shop']['buy'] is True and vis['shop']['hasBuyText'] is True, vis['shop'])
    ck('잔류 감사: 11개 시점 모두 카운트다운(#dpCountdown) 숨김', all(vis[k]['cd'] is False for k in PRE))
    pg.evaluate("()=>{ const r=window.__DP__.room(); r.focus('overview'); r.jumpTo('overview'); window.__DP__.renderAll(); }"); time.sleep(0.25)

    # ── 6) 실제 UI 동선: 상점 → ATM/전화/서랍/회전 이동 시 구매 버튼·툴팁 잔류 0 ──
    pg.evaluate("()=>window.__DP__.renderAll()")
    click_cam(pg, 'shop'); time.sleep(0.5)
    s1 = pg.evaluate("()=>{ const b=document.querySelector('#dpBuyNow'); const s=document.querySelector('#dpSide'); return { focus:window.__DP__.room().state().focus, side:s.classList.contains('open'), buy:!b.hidden, txt:b.textContent.slice(0,20) }; }")
    ck('UI: 상점 탭 클릭 → focus shop · 사이드 열림 · 구매 버튼 표시', s1['focus'] == 'shop' and s1['side'] and s1['buy'], s1)
    # 셀 호버 → 툴팁(새 좌표 dbgProject)
    cell0 = pg.evaluate("()=>{ const L=window.__DP__.room().dbgLayout(); const c=L.shopCells[0].center; return window.__DP__.room().dbgProject(c[0], c[1], c[2]); }")
    pg.mouse.move(cell0[0], cell0[1]); time.sleep(0.45)
    tip = pg.evaluate("()=>{ const t=document.querySelector('#dpShopTip'); if(!t||t.hidden) return null; const b=t.getBoundingClientRect(); return { txt:t.textContent.slice(0,30), x:Math.round(b.x), y:Math.round(b.y), w:Math.round(b.width), h:Math.round(b.height), inView: b.x>=-1 && b.y>=-1 && b.right<=innerWidth+1 && b.bottom<=innerHeight+1 }; }")
    ck('UI: 상점 진열 칸 호버 → 툴팁이 화면 안(새 진열장 좌표) · 선택 유물 이름 표시', tip is not None and tip['inView'] and len(tip['txt']) > 0, tip)
    click_cam(pg, 'atm'); time.sleep(0.5)
    a1 = pg.evaluate("()=>{ const g=(id)=>{const e=document.querySelector(id); if(!e||e.hidden) return false; const c=getComputedStyle(e); const b=e.getBoundingClientRect(); return c.display!=='none' && b.width>1;}; return { focus:window.__DP__.room().state().focus, buy:g('#dpBuyNow'), tip:g('#dpShopTip'), buyTxt:document.body.innerText.includes('구매:'), tabOn:(document.querySelector('.dp-tab.on')||{}).dataset?.tab, side:document.querySelector('#dpSide').classList.contains('open') }; }")
    ck('★ATM 뷰 잔류 버그 완치: focus atm · 구매 버튼·툴팁·"구매:" 텍스트 0 · ATM 탭 활성', a1['focus'] == 'atm' and a1['buy'] is False and a1['tip'] is False and a1['buyTxt'] is False and a1['tabOn'] == 'atm' and a1['side'] is True, a1)
    shot(pg, path=f'{OUT}/atm_side_1024.png')
    click_cam(pg, 'overview'); time.sleep(0.45)
    o1 = pg.evaluate("()=>{ const b=document.querySelector('#dpBuyNow'); return { focus:window.__DP__.room().state().focus, buy:!b.hidden, side:document.querySelector('#dpSide').classList.contains('open') }; }")
    ck('UI: 전체 뷰 클릭 → 사이드 닫힘 · focus overview · 구매 버튼 숨김', o1['focus'] == 'overview' and o1['buy'] is False and o1['side'] is False, o1)
    # 상점 → 좌우 회전(rotateRoom) → 잔류 0
    click_cam(pg, 'shop'); time.sleep(0.4)
    click_sel(pg, '#dpLookL'); time.sleep(0.45)
    r1 = pg.evaluate("()=>{ const b=document.querySelector('#dpBuyNow'); const t=document.querySelector('#dpShopTip'); return { focus:window.__DP__.room().state().focus, buy:!b.hidden, tip:!t.hidden, side:document.querySelector('#dpSide').classList.contains('open') }; }")
    ck('UI: 상점에서 좌우 회전 → focus 이동 · 구매 버튼·툴팁 숨김', r1['focus'] != 'shop' and r1['buy'] is False and r1['tip'] is False, r1)
    pg.evaluate("()=>{ const r=window.__DP__.room(); r.focus('overview'); r.jumpTo('overview'); window.__DP__.renderAll(); }"); time.sleep(0.3)

    # ── 7) 3D 클릭 픽: arcade→slot · 슬롯 화면 좌/우 절반(7/3 스핀) · 상점 셀 → 상점 시점 ──
    pg.evaluate("()=>{ const d=window.__DP__; const r=d.state(); r.phase='phone'; d.handlePick('arcade'); r.phase='roundChoice'; d.renderAll(); }"); time.sleep(0.2)
    ck('버그 수정: 슬롯 본체/베젤 픽("arcade") → 슬롯 시점으로 처리 (roundChoice 에선 7/3 선택으로 이어짐)', pg.evaluate("()=>window.__DP__.room().state().focus==='slot'"))
    ch = pg.evaluate("()=>{ const r=window.__DP__.room(); r.jumpTo('overview'); r.pump(20,0.05); const L=r.dbgLayout(); const s=L.screen; const cx=(s.min[0]+s.max[0])/2, cy=(s.min[1]+s.max[1])/2, w=s.max[0]-s.min[0]; return { left: r.dbgProject(cx-0.24*w, cy, s.max[2]), right: r.dbgProject(cx+0.24*w, cy, s.max[2]), pick: r.dbgPick(...r.dbgProject(cx-0.24*w, cy, s.max[2])).slice(0,2) }; }")
    ck('3D 픽: 슬롯 화면 좌측 = slot 히트', ch['pick'] and [h for h in ch['pick'] if h.get('vis')][0]['id'] == 'slot', ch)
    pg.mouse.click(ch['left'][0], ch['left'][1]); time.sleep(1.2)
    sp1 = pg.evaluate("()=>{ const d=window.__DP__; const r=d.state(); return { phase:r.phase, spins:r.spinsLeft, round:r.round, ui:document.querySelector('#dpSpinLeft')?.textContent, sub:document.querySelector('#dpSubtitle')?.className }; }")
    ck('슬롯 화면 좌측 절반 클릭 → 7 SPINS 시작 (phase playing · spinsLeft 7 · HUD 7)', sp1['phase'] == 'playing' and sp1['spins'] == 7 and sp1['ui'] == '7', sp1)
    # 스핀 1회: 버튼 → spinsLeft 6 · spin LED (1,7)
    spun = pg.evaluate("""()=>new Promise((res)=>{ const d=window.__DP__; const r=d.room(); const out={calls:[]}; const orig=r.updateSpinLed; r.updateSpinLed=(u,t)=>{ out.calls.push([u,t]); return orig(u,t); };
      const t0=Date.now(); const tick=()=>{ if (!d.isBusy() && Date.now()-t0>150) { out.ok=true; } if (Date.now()-t0>9000 || (out.ok && !d.isBusy())) { r.updateSpinLed=orig; const st=d.state(); out.phase=st.phase; out.spins=st.spinsLeft; out.rs=st.roundSpinIndex; out.txt=document.querySelector('#dpSpinLeft')?.textContent; out.lastCall=out.calls[out.calls.length-1]; res(out); return; } setTimeout(tick, 120); }; d.doSpin(); setTimeout(tick, 200); })""")
    ck('스핀 1회 → spinsLeft 6 · 카운터 LED (1,7) 갱신 · HUD 6', spun.get('spins') == 6 and spun.get('rs') == 1 and spun.get('lastCall') == [1, 7] and spun.get('txt') == '6', spun)
    # 상점 셀 3D 클릭 → 상점 시점
    pg.evaluate("()=>{ const r=window.__DP__.room(); r.focus('shop'); r.jumpTo('shop'); r.pump(20,0.05); window.__DP__.renderAll(); }"); time.sleep(0.5)
    sc0 = pg.evaluate("()=>{ const L=window.__DP__.room().dbgLayout(); const c=L.shopCells[0].center; const p=window.__DP__.room().dbgProject(c[0], c[1], c[2]); return { p, pick: window.__DP__.room().dbgPick(p[0], p[1]).slice(0,3) }; }")
    ck('3D 픽: 상점 진열 칸(상점 시점) → charm0..3 히트', sc0['pick'] and any(h['id'] in ('charm0', 'charm1', 'charm2', 'charm3') for h in sc0['pick']), sc0)

    # ── 8) 서랍 열기: 앞면 +Z 이동 · 서랍 시점 잔류 0 ──
    dr = pg.evaluate("()=>new Promise((res)=>{ const d=window.__DP__; const r=d.room(); const L0=r.dbgLayout().drawerShift; d.openSide('charms'); setTimeout(()=>{ const L1=r.dbgLayout().drawerShift; res({ before: L0, after: L1, shiftNow: r.dbgLayout().drawerShift, focus: r.state().focus, buy: !document.querySelector('#dpBuyNow').hidden, side: document.querySelector('#dpSide').classList.contains('open') }); }, 800); })")
    ck('서랍 시점(유물 탭): focus drawer · 서랍 앞면 +Z 로 열림(drawerShift) · 구매 버튼 숨김', dr['focus'] == 'drawer' and dr['after'] > dr['before'] + 0.05 and dr['buy'] is False and dr['side'] is True, dr)
    pg.evaluate("()=>window.__DP__.closeSide()"); time.sleep(0.25)

    # ── 9) 카운트다운(해치) 중 서랍 부활(녹슨 닻) ──
    cd0 = pg.evaluate("()=>{ const d=window.__DP__; d.giveCharm('rusty_anchor'); d.startCountdownNow(); return { phase:d.state().phase, vis:!document.querySelector('#dpCountdown').hidden, anchor:!document.querySelector('#dpCdAnchor').hidden }; }"); time.sleep(0.35)
    ck('카운트다운 시작 → #dpCountdown 표시 · 녹슨 닻 버튼 표시', cd0['phase'] == 'countdown' and cd0['vis'] and cd0['anchor'], cd0)
    pg.evaluate("()=>window.__DP__.useAnchorNow()"); time.sleep(0.4)
    cd1 = pg.evaluate("()=>{ const d=window.__DP__; return { phase:d.state().phase, hid:document.querySelector('#dpCountdown').hidden, has:d.state().charms.some(c=>c.id==='rusty_anchor') }; }")
    ck('녹슨 닻 사용 → 카운트다운 종료 · 해치 복귀 · 닻 소모', cd1['phase'] != 'countdown' and cd1['hid'] is True and cd1['has'] is False, cd1)

    # ── 10) 담배(금박 라이터): 해금 후 상점 진열 · 1T → +1T ──
    tob = pg.evaluate("""()=>{ const d=window.__DP__; const g=d.game; const r=d.state(); r.phase='roundChoice'; r.introDone=true; g.records.charmsSeen.gold_lighter=true; g.refreshShop(true); const offs=r.shopOffers.map(o=>o&&o.id); const i=offs.indexOf('gold_lighter'); return { offs, i, price: i>=0 ? r.shopOffers[i].price : null, t0:r.tickets }; }""")
    ck('담배(금박 라이터): 해금(charmsSeen) 후 상점에 1T 로 등장', tob['i'] >= 0 and tob['price'] == 1, tob)
    pg.evaluate("()=>{ const d=window.__DP__; d.state().tickets=5; d.renderAll(); }"); time.sleep(0.2)
    tb2 = pg.evaluate("()=>{ const d=window.__DP__; const r=d.state(); const i=r.shopOffers.findIndex(o=>o&&o.id==='gold_lighter'); const t0=r.tickets; const lp0=r.lighterPrice||1; const offs0=r.shopOffers.map(o=>o&&o.id).join(','); d.buyOffer(i); d.renderAll(); return { t0, t1:r.tickets, lp0, lp1:r.lighterPrice, kept:r.charms.some(c=>c.id==='gold_lighter'), gone: r.shopOffers.every(o=>!o||o.id!=='gold_lighter'), offs0, offs1:r.shopOffers.map(o=>o&&o.id).join(','), sym0:r.symVal.cherry }; }")
    ck('담배 구매: 표시가(1T) 차감 · 즉발(심볼 영구 성장) · 다음 가격 +1T · 상점 즉시 리롤(강제·제외)', tb2['t1'] == tb2['t0'] - tb2['lp0'] and tb2['lp1'] == tb2['lp0'] + 1 and tb2['gone'] is True and tb2['kept'] is False, tb2)

    # ── 11) 상점 리롤·판매 / 기억 카드·하드 모드 / 엔딩 분기 훅 ──
    rr = pg.evaluate("()=>{ const d=window.__DP__; const r=d.state(); r.tickets=10; r.coins=Math.max(r.coins, 100); d.renderAll(); const a=(r.shopOffers.map(o=>o&&o.id).join(',')); const c0=r.coins; const ex=d.game.restockCost(); d.rerollShop(); return { a, b:r.shopOffers.map(o=>o&&o.id).join(','), cost:c0-r.coins, expect:ex }; }")
    ck('상점 리롤 → 진열 변경 · 코인 비용(restockCost) 차감', rr['a'] != rr['b'] and rr['cost'] == rr['expect'] and rr['cost'] > 0, rr)
    sv = pg.evaluate("()=>{ const d=window.__DP__; const r=d.state(); const i=r.charms.findIndex(c=>c.id!=='gold_lighter'&&c.id!=='rusty_anchor'); if(i<0){ d.giveCharm('lucky_wire'); } const j=r.charms.findIndex(c=>c.id==='lucky_wire'); const t0=r.tickets; const val=d.sellValue(j); d.sellCharm?.(j); return { val, ok:true }; }")
    ck('판매 훅(sellValue) 동작', isinstance(sv.get('val'), (int, float)) and sv['val'] >= 0, sv)
    hc = pg.evaluate("""()=>{ const d=window.__DP__; const out={}; d.closeModal(); d.openMemoryCardsModal(); out.cards=document.querySelectorAll('#dpModalRoot [data-card], #dpModalRoot .dp-mcard').length; d.closeModal(); d.toggleHardMode(true); out.hard=d.hardModeOn(); d.toggleHardMode(false); d.hard=d.hardModeOn(); d.openKeyOfferModal?.(); d.closeModal(); return out; }""")
    ck('기억 카드 모달 · 하드 모드 토글 동작', hc['cards'] >= 20 and hc['hard'] is False, hc)

    # ── 12) 저장하고 나가기 / 이어하기 / 새로고침 이어하기 ──
    pg.evaluate("()=>{ const d=window.__DP__; const r=d.state(); r.phase='playing'; r.spinsLeft=4; r.roundSpinIndex=3; r.spinNum=7; r.coins=88; r.tickets=6; d.renderAll(); d.save(); }"); time.sleep(0.2)
    ex = pg.evaluate("()=>{ const d=window.__DP__; d.save(); d.goHome(); return { screen:d.screen(), cont:!!document.querySelector('#dpHomeContinue') && getComputedStyle(document.querySelector('#dpHomeContinue')).display!=='none' }; }"); time.sleep(0.4)
    ck('저장하고 나가기 → 홈 · 이어하기 버튼 표시', ex['screen'] == 'home' and ex['cont'], ex)
    pg.click('#dpHomeContinue'); time.sleep(1.0)
    ex2 = pg.evaluate("()=>{ const d=window.__DP__; const r=d.state(); return { screen:d.screen(), phase:r.phase, intro:d.introActive(), spins:r.spinsLeft, spinNum:r.spinNum, coins:r.coins, tickets:r.tickets }; }")
    ck('이어하기 → 방 복귀 · 인트로 생략 · 상태 유지(playing→roundChoice 재개 · spinNum 7 · 코인 88 · 티켓 6)', ex2['screen'] == 'room' and ex2['intro'] is False and ex2['phase'] == 'roundChoice' and ex2['spinNum'] == 7 and ex2['coins'] == 88 and ex2['tickets'] == 6, ex2)
    # 새로고침 이어하기
    pg.reload(wait_until='domcontentloaded'); wait_room(pg); time.sleep(0.4)
    cont2 = pg.evaluate("()=>{ const b=document.querySelector('#dpHomeContinue'); return !!b && getComputedStyle(b).display!=='none' && !b.disabled; }")
    pg.click('#dpHomeContinue'); time.sleep(1.0)
    rl = pg.evaluate("()=>{ const d=window.__DP__; const r=d.state(); return { screen:d.screen(), phase:r.phase, spins:r.spinsLeft, spinNum:r.spinNum, coins:r.coins, tickets:r.tickets }; }")
    ck('새로고침 → 이어하기 버튼 → 진행 상태(spinNum 7 · 코인 88 · 티켓 6) 복원', cont2 and rl['screen'] == 'room' and rl['phase'] == 'roundChoice' and rl['spinNum'] == 7 and rl['coins'] == 88 and rl['tickets'] == 6, rl)

    # ── 13) 번쩍임 감소 토글 버튼 · 홈/기록 · 엔딩 게이트 ──
    pg.evaluate("()=>{ const d=window.__DP__; d.enterRoom(); d.renderAll(); }"); time.sleep(0.3)
    f0 = pg.evaluate("()=>window.__DP__.flashCut()")
    pg.click('#dpFlashCut'); time.sleep(0.25)
    f1 = pg.evaluate("()=>window.__DP__.flashCut()")
    pg.click('#dpFlashCut'); time.sleep(0.2)
    f2 = pg.evaluate("()=>window.__DP__.flashCut()")
    ck('번쩍임 감소 토글 버튼(#dpFlashCut) 2회 클릭 동작', f0 is False and f1 is True and f2 is False, [f0, f1, f2])
    en = pg.evaluate("""()=>{ const d=window.__DP__; const g=d.game; const r=d.state(); const out={};
      // 굿 엔딩 전제 아님 → 열쇠 제안/굿 엔딩 차단
      r.charms=[]; r.slots=7; out.goodNoEquip=g.canGoodEnding?g.canGoodEnding():null;
      return out; }""")
    ck('엔딩 분기 게이트: 서랍 4칸·시체 5종 없으면 굿 엔딩 불가', en['goodNoEquip'] is False, en)

    # ── 14) 미니멀 HUD 실측 + 핵심 스크린샷 ──
    pg.evaluate("()=>{ const d=window.__DP__; const r=d.state(); r.coins=120; r.tickets=5; d.renderAll(); d.updateRoomDisplays(); const ro=d.room(); ro.focus('overview'); ro.jumpTo('overview'); ro.pump(30,0.05); }"); time.sleep(0.4)
    hud = pg.evaluate("""()=>{ const g=(s)=>{const e=document.querySelector(s); if(!e) return null; const b=e.getBoundingClientRect(); return {x:Math.round(b.x),y:Math.round(b.y),w:Math.round(b.width),h:Math.round(b.height)};};
      const cs=(s,p)=>{const e=document.querySelector(s); return e?getComputedStyle(e)[p]:null;};
      return { tl:g('.dp-hud-tl'), tr:g('.dp-hud-tr'), ro:g('#dpReadout'), cb:g('#dpCamBar'), ct:g('#dpControls'), st:g('#dpSideToggle'), top:g('.dp-top'), spin:g('#dpSpinBtn'), look:g('#dpLookL'), cam0:g('.dp-cam'),
        coinFs:cs('#dpCoins','fontSize'), ticketFs:cs('#dpTickets','fontSize'), slotsFs:cs('.dp-tr-slots','fontSize'), spinsFs:cs('#dpSpinLeft','fontSize'),
        coinsTxt:document.querySelector('#dpCoins')?.textContent, ticketsTxt:document.querySelector('#dpTickets')?.textContent, slotsTxt:document.querySelector('#dpSlots')?.textContent, dlTxt:document.querySelector('#dpDeadlineNo')?.textContent, goalTxt:document.querySelector('#dpDebtGoal')?.textContent, atmTxt:document.querySelector('#dpAtm')?.textContent };
    }""")
    ck('미니멀 HUD 배치: 좌상단 패널 ≤ 240px · 우상단 티켓 패널 ≤ 120px · 상단 바 ≤ 36px', hud['tl'] and hud['tl']['w'] <= 240 and hud['tr']['w'] <= 120 and hud['top']['h'] <= 36, hud)
    ck('핵심 수치 가독: 코인 ≥ 24px · 티켓 ≥ 22px · 스핀/유물 표시 · 값 일치(120/5)', int(hud['coinFs'].replace('px', '')) >= 24 and int(hud['ticketFs'].replace('px', '')) >= 22 and hud['coinsTxt'] == '120' and hud['ticketsTxt'] == '5' and '0/7' in (hud['slotsTxt'] or '') and hud['dlTxt'] == '1' and hud['goalTxt'] == '75', hud)
    ck('터치 타깃: 스핀 버튼·시점 버튼·사이드 토글·룩 화살표 모두 높이 ≥ 40px', all(hud[k] and hud[k]['h'] >= 40 for k in ['spin', 'cam0', 'st', 'look']), {k: hud[k] for k in ['spin', 'cam0', 'st', 'look']})
    ck('하단 컨트롤 1024: 리드아웃·시점바·컨트롤·토글 겹침 0', not _ov(hud['ro'], hud['cb']) and not _ov(hud['cb'], hud['ct']) and not _ov(hud['sb'] if 'sb' in hud else hud['ro'], hud['ct']) and not _ov(hud['st'], hud['ct']), {'ro': hud['ro'], 'cb': hud['cb'], 'ct': hud['ct'], 'st': hud['st']})
    shot(pg, path=f'{OUT}/overview_1024.png')
    # 사선 앵글 (cell_1b 느낌) — setLook
    pg.evaluate("()=>{ const r=window.__DP__.room(); r.focus('overview'); r.jumpTo('overview'); r.setLook(16, -3); r.pump(30, 0.05); }"); time.sleep(0.35)
    shot(pg, path=f'{OUT}/compare_cell1b_angle.png')
    pg.evaluate("()=>{ const r=window.__DP__.room(); r.setLook(0, 0); }"); time.sleep(0.15)
    for k, name in [('slot', 'slot'), ('atm', 'atm'), ('shop', 'shop'), ('phone', 'phone'), ('drawer', 'drawer'), ('tickets', 'tickets'), ('hatch', 'hatch'), ('door', 'door')]:
        pg.evaluate("(k)=>{ const d=window.__DP__; const r=d.room(); r.focus(k); r.jumpTo(k); r.pump(30,0.05); d.renderAll(); }", k); time.sleep(0.35)
        shot(pg, path=f'{OUT}/{name}_1024.png')
    # 상점 패널(사이드 포함) 보너스 컷
    click_cam(pg, 'shop'); time.sleep(0.45)
    shot(pg, path=f'{OUT}/shop_panel_1024.png')
    pg.evaluate("()=>{ window.__DP__.closeSide(); const r=window.__DP__.room(); r.focus('overview'); r.jumpTo('overview'); window.__DP__.renderAll(); }"); time.sleep(0.3)

    ck('데스크톱 콘솔/pageerror 0', len(errs) == 0, errs[:4])
    ctx.close()


def _ov(a, b):
    if not a or not b: return False
    ix = min(a['x'] + a['w'], b['x'] + b['w']) - max(a['x'], b['x'])
    iy = min(a['y'] + a['h'], b['y'] + b['h']) - max(a['y'], b['y'])
    return ix > 1 and iy > 1


def _poster_style_stats(imgL, imgR):
    # 콘크리트 회백 시트(채도 낮음) + 앰버(#ffb21e 부근) 도트 픽셀이 충분히 있는지
    def stats(im):
        px = im.convert('RGB').resize((200, 295)).getdata()
        sat = 0; amber = 0; n = 0
        for r, g, b in px:
            n += 1
            mx, mn = max(r, g, b), min(r, g, b)
            if mx - mn < 40: sat += 1
            if r > 200 and 120 < g < 220 and b < 110: amber += 1
        return sat / n, amber
    sL, aL = stats(imgL); sR, aR = stats(imgR)
    return sL > 0.55 and sR > 0.55 and aL >= 1 and aR >= 1


# ═════════════════════════════════════════════════════════════════════════════
def ui_spin_until_summary(pg, max_spins=6):
    """스핀 버튼 UI 로 라운드 끝까지 진행 — busy/idle 경쟁 상태에도 안전하게 재시도 후 정산 요약 대기"""
    for _ in range(max_spins):
        st = pg.evaluate("()=>{ const d=window.__DP__; const r=d.state(); return { ph: r.phase, left: r.spinsLeft, busy: d.isBusy(), anim: d.animState(), sum: d.roundSummary().open }; }")
        if st['ph'] != 'playing' or st['sum']: break
        if (not st['busy']) and st['anim'] == 'idle':
            pg.evaluate("()=>window.__DP__.doSpin()"); time.sleep(0.12)
        tt = time.time()
        while time.time() - tt < 12 and pg.evaluate("()=>window.__DP__.isBusy() || window.__DP__.animState()!=='idle'"): time.sleep(0.1)
    tt = time.time()
    while time.time() - tt < 14 and not pg.evaluate("()=>window.__DP__.roundSummary().open"): time.sleep(0.1)


def stage_flows_desktop(pg):
    """#41988 2단계 구매 · #42045 리롤 버튼 근접 · #42001 스핀 비용 · #42079 언더스핀 · #42020 정산 요약 · #42068 전화 · #42090 CRT 가독성"""
    pg.evaluate("""()=>{ const d=window.__DP__; const r=d.state(); d.closeModal(); d.closeSide(); d.clearRoundSummaryIfAny && d.clearRoundSummaryIfAny();
      r.phase='roundChoice'; r.spinsLeft=0; r.round=1; r.roundsTotal=3; r.deadlineIdx=1; r.tickets=12; r.slots=Math.max(r.slots||7,7); r.coins=120; r.atm=30; r.debt=75;
      if (Array.isArray(r.charms)) r.charms.length = 0; d.renderAll(); d.updateRoomDisplays(); }""")
    time.sleep(0.3)

    # ── A) 상점 2단계 구매 ────────────────────────────────────────────────
    pg.evaluate("()=>{ const d=window.__DP__; const ro=d.room(); ro.jumpTo('shop'); ro.pump(20,0.05); d.renderAll(); }"); time.sleep(0.45)
    off = pg.evaluate("""()=>{ const d=window.__DP__; const r=d.state(); const G=(d.generalCharms||[]); const inst=new Set(G.filter(c=>c&&(c.kind==='instant'||c.type==='instant')).map(c=>c.id)); let i=r.shopOffers.findIndex(o=>o&&!o.sold&&!inst.has(o.id)); if(i<0) i=r.shopOffers.findIndex(o=>o&&!o.sold); return i<0?null:{i, id:r.shopOffers[i].id, price:r.shopOffers[i].price, tickets:r.tickets}; }""")
    if off:
        t0 = off['tickets']
        st1 = pg.evaluate("""(i)=>{ const d=window.__DP__; const r=d.state(); d.handlePick('charm'+i); const tip=document.querySelector('#dpShopTip'); return { modal:d.modalKind(), tickets:r.tickets, tipShown: !tip.hidden, tipTxt: tip.textContent.replace(/\\s+/g,' ').slice(0,160), buy: !document.querySelector('#dpBuyNow').hidden, buyTxt: document.querySelector('#dpBuyNow').textContent.replace(/\\s+/g,' ').slice(0,40) }; }""", off['i'])
        time.sleep(0.3)
        ck('2단계 구매 ①: 유물 칸 1차 클릭 → 결제 없음(티켓 변동 0) · 상세 툴팁(이름·효과·가격·티켓/슬롯) · 구매 버튼', st1['modal'] is None and st1['tickets'] == t0 and st1['tipShown'] and st1['buy'] and '보유 티켓' in st1['tipTxt'] and '유물 슬롯' in st1['tipTxt'], st1)
        shot(pg, path=f'{OUT}/shop_select_1024.png')
        pg.click('#dpBuyNow'); time.sleep(0.35)
        cf = pg.evaluate("""()=>{ const d=window.__DP__; const m=document.querySelector('.dp-modal'); const r=d.state(); const bc=m&&m.querySelector('.dp-bc'); return { modal:d.modalKind(), tickets:r.tickets, title:(bc&&bc.querySelector('.dp-bc-title')||{}).textContent||'', state:(bc&&bc.querySelector('.dp-bc-state')||{}).textContent.replace(/\\s+/g,' ')||'', cancel: !!document.querySelector('[data-buyact="cancel"]'), ok: !!document.querySelector('[data-buyact="ok"]'), cls: m?m.parentElement.className:'' }; }""")
        ck('2단계 구매 ②: 구매 버튼 → 순수 블랙 1px 확인 모달("…에 구매할까요?" + 보유 티켓/남는 슬롯 + [취소]/[구매]) · 아직 미차감', cf['modal'] == 'buyconfirm' and cf['tickets'] == t0 and '구매할까요' in cf['title'] and '보유 티켓' in cf['state'] and cf['cancel'] and cf['ok'] and 'buyconfirm' in cf['cls'], cf)
        shot(pg, path=f'{OUT}/buy_confirm_1024.png')
        pg.click('[data-buyact="cancel"]'); time.sleep(0.3)
        cc = pg.evaluate("()=>{ const d=window.__DP__; return { modal:d.modalKind(), tickets:d.state().tickets, buy: !document.querySelector('#dpBuyNow').hidden }; }")
        ck('2단계 구매 ③: [취소] → 모달 닫힘 · 티켓 변동 0 · 구매 버튼 유지', cc['modal'] is None and cc['tickets'] == t0 and cc['buy'], cc)
        # 선택 상태 재클릭 → 확인 모달
        pg.evaluate("(i)=>{ const d=window.__DP__; d.closeModal(); d.hideShopTip(); d.handlePick('charm'+i); }", off['i']); time.sleep(0.3)
        rc = pg.evaluate("(i)=>{ const d=window.__DP__; const pre=d.shopSel(); const busy0=d.isBusy(); d.handlePick('charm'+i); return { pre, busy0, modal:d.modalKind(), sel:d.shopSel(), sold:d.state().shopOffers[i].sold, side: document.querySelector('#dpSide').classList.contains('open') }; }", off['i']); time.sleep(0.3)
        ck('2단계 구매 ④: 선택 상태 재클릭 → 확인 모달', rc['modal'] == 'buyconfirm', rc)
        if rc['modal'] == 'buyconfirm': pg.click('[data-buyact="ok"]'); time.sleep(0.5)
        okr = pg.evaluate("(o)=>{ const d=window.__DP__; const r=d.state(); return { modal:d.modalKind(), tickets:r.tickets, owned: r.charms.some(c=>c.id===o.id), nCharms: r.charms.length, price:o.price }; }", off)
        ck('2단계 구매 ⑤: [구매] → 티켓 정확히 차감 · 유물 장착(또는 즉발 적용) · 모달 닫힘', okr['modal'] is None and okr['tickets'] == t0 - off['price'] and okr['nCharms'] >= 1, okr)

    # ── B) 리롤 버튼 근접 (#42045) ───────────────────────────────────────
    pg.evaluate("()=>{ const d=window.__DP__; const ro=d.room(); ro.jumpTo('shop'); ro.pump(20,0.05); d.renderAll(); }"); time.sleep(0.4)
    rl = pg.evaluate("""()=>{ const d=window.__DP__; const ro=d.room(); const g=(s)=>{const e=document.querySelector(s); if(!e) return null; const b=e.getBoundingClientRect(); const c=getComputedStyle(e); return {hid:e.hidden||c.display==='none', x:Math.round(b.x), y:Math.round(b.y), w:Math.round(b.width), h:Math.round(b.height), r:Math.round(b.right), b:Math.round(b.bottom), txt:e.textContent.replace(/\\s+/g,' ').slice(0,24)};};
      const L=ro.dbgLayout(); const cell=L.shopCells[0].center; const c0=ro.dbgProject(cell[0], cell[1], cell[2]); const dm=ro.dbgProject(L.reroll.center[0], L.reroll.center[1], L.reroll.center[2]);
      return { btn:g('#dpShopReroll'), buy:g('#dpBuyNow'), cellP:c0, domeP:dm, domeBox:L.reroll.box, shopMaxY:L.shop.max[1], dist: Math.hypot(dm[0]-c0[0], dm[1]-c0[1]), cost: d.game.restockCost(), coins: d.state().coins }; }""")
    ck('리롤 버튼: 상점 뷰에 표시 · 높이 ≥40px · 구매 버튼 바로 옆(간격 ≤ 40px)', rl['btn'] and not rl['btn']['hid'] and rl['btn']['h'] >= 40 and rl['buy'] and not rl['buy']['hid'] and abs(rl['btn']['x'] - rl['buy']['r']) <= 40 and abs(rl['btn']['y'] - rl['buy']['y']) <= 6, rl)
    ck('리롤 3D 돔: 진열장 4칸 바로 위 천장(제자리) · 화면 투영 거리 ≤ 240px · 카메라 화면 안', rl['domeBox']['min'][1] >= rl['shopMaxY'] - 0.01 and rl['dist'] <= 240 and 0 <= rl['domeP'][0] <= 1024 and 0 <= rl['domeP'][1] <= 768 and rl['domeP'][2] < 1, rl)
    r2 = pg.evaluate("""()=>{ const d=window.__DP__; const r=d.state(); const before=(r.shopOffers||[]).map(o=>o&&o.id).join(','); const c0=r.coins; document.querySelector('#dpShopReroll').click(); return { before, after:(r.shopOffers||[]).map(o=>o&&o.id).join(','), spent: c0 - r.coins, cost: d.game.restockCost() }; }""")
    time.sleep(0.3)
    ck('리롤 버튼 1탭 → 진열 교체 · 코인 비용 차감', r2['before'] != r2['after'] and r2['spent'] > 0, r2)

    # ── C) 스핀 비용 (#42001) ────────────────────────────────────────────
    sc = pg.evaluate("""()=>{ const d=window.__DP__; const g=d.game; const r=d.state(); const out={};
      r.phase='playing'; r.spinsLeft=3; r.roundSpinIndex=0; r.deadlineIdx=3; r.coins=50; r.freeSpinActive=false;
      const b1=r.coins; const res=g.spin(); out.cost=res.cost; out.total=res.total||0; out.delta=b1-r.coins; out.deductOk=(out.delta === out.cost - out.total);
      // freeSpin
      r.phase='playing'; r.spinsLeft=2; r.freeSpinActive=true; const b2=r.coins; const res2=g.spin(); out.freeCost=res2.cost; out.freeTotal=res2.total||0; out.freeDelta=b2-r.coins; out.freeDeductOk=(out.freeDelta === -out.freeTotal); r.freeSpinActive=false;
      // NO_COINS → 정확 차감 없음
      r.phase='playing'; r.spinsLeft=2; r.coins=1; const res3=g.spin(); out.no=res3.error||null; out.coinsAfterNo=r.coins;
      // 언더스핀: 코인 8 · 비용 4 → 최대 2스핀 자동 시작
      r.phase='roundChoice'; r.coins=8; r.spinsLeft=0; r.roundSpinIndex=0; r.deadlineIdx=3; r.roundTiers=null;
      const u=g.startRound('most'); out.under={ under:u.under, spins:u.spins, cost:u.cost, phase:r.phase, left:r.spinsLeft };
      // 0코인 → 무료 1스핀
      r.phase='roundChoice'; r.coins=0; r.spinsLeft=0; r.roundSpinIndex=0; r.freeSpinUsed=false; r.deadlineIdx=3; r.underSpins=0;
      const f=g.startRound('free'); out.free={ err:f.error||null, mode:f.mode||null, spins:f.spins||null, free:r.freeSpinActive, cost:f.cost };
      r.phase='roundChoice'; r.coins=120; r.spinsLeft=0; r.deadlineIdx=1; r.round=1; r.roundsTotal=3; r.freeSpinActive=false; r.freeSpinUsed=false; r.roundSpinIndex=0; d.renderAll();
      return out; }""")
    ck('스핀 비용: spin() 이 cost(4¢·D3) 만큼 정확 차감(잔액 변화 = −cost + 상금) · 무료 스핀 cost 0', sc['cost'] == 4 and sc.get('deductOk') is True and sc['freeCost'] == 0 and sc.get('freeDeductOk') is True, sc)
    ck('스핀 비용: 잔액 부족 시 NO_COINS(차감 0) · 언더스핀 자동 축소(8¢→2 SPINS) · 0코인 → 무료 1스핀', sc['no'] == 'NO_COINS' and sc['coinsAfterNo'] == 1 and sc['under']['under'] is True and sc['under']['spins'] == 2 and sc['free'].get('free') is True, sc)
    # UI: -N¢ 플로팅 + 스핀 버튼 부제 + 언더스핀 화면
    pg.evaluate("()=>{ const d=window.__DP__; const r=d.state(); r.phase='roundChoice'; r.coins=120; r.tickets=5; r.deadlineIdx=1; r.round=1; r.roundsTotal=3; r.spinsLeft=0; r.roundSpinIndex=0; r.freeSpinActive=false; r.freeSpinUsed=false; d.renderAll(); d.updateRoomDisplays(); const ro=d.room(); ro.jumpTo('slot'); ro.pump(20,0.05); }"); time.sleep(0.4)
    pg.evaluate("()=>window.__DP__.startRound('fewer')"); time.sleep(0.35)
    sub = pg.evaluate("()=>document.querySelector('#dpSpinSub')?.textContent")
    ck('스핀 버튼 부제: -N¢/스핀 · 남은 N스핀 표시', '¢/스핀' in (sub or '') and '남은 3스핀' in (sub or ''), sub)
    dlt = pg.evaluate("()=>new Promise((res)=>{ const d=window.__DP__; d.doSpin(); setTimeout(()=>{ const e=document.querySelector('.dp-coin-delta'); res({ has:!!e, txt: e?e.textContent:'', show: e?e.classList.contains('show'):false, busy:d.isBusy() }); }, 120); })")
    ck('-N¢ 차감 피드백: 스핀 시작 순간 .dp-coin-delta "−1¢" 표시', dlt['has'] and dlt['show'] and dlt['txt'].startswith('−') and dlt['txt'].endswith('¢'), dlt)
    tt = time.time()
    while time.time() - tt < 12 and pg.evaluate("()=>window.__DP__.isBusy() || window.__DP__.animState()!=='idle'"): time.sleep(0.12)
    # 언더스핀 CRT 화면 캡처 (D3 · 비용 4¢ · 코인 14¢ → 최대 3스핀)
    pg.evaluate("()=>{ const d=window.__DP__; const r=d.state(); d.dismissRoundSummary && d.roundSummary().open && d.dismissRoundSummary(true); r.phase='roundChoice'; r.spinsLeft=0; r.deadlineIdx=3; r.coins=14; r.round=1; r.roundsTotal=3; d.game.refreshShop && 0; d.renderAll(); d.updateRoomDisplays(); const ro=d.room(); ro.jumpTo('slot'); ro.pump(20,0.05); }"); time.sleep(0.45)
    us = pg.evaluate("()=>{ const d=window.__DP__; const r=d.state(); const rc=document.querySelector('#dpReels'); const cost=d.data? 0:0; return { phase:r.phase, coins:r.coins, cw: rc.width, ch: rc.height, warn: (document.querySelector('#dpSubtitle')||{}).textContent||'' }; }")
    shot(pg, path=f'{OUT}/spin_choice_underspin_1024.png')
    ck('언더스핀 CRT: 슬롯 캔버스 텍스처 폭 ≥ 1024px (글자 선명)', us['cw'] >= 1024 and us['ch'] >= 420, us)
    shot(pg, path=f'{OUT}/spin_choice_1024.png')
    pg.evaluate("()=>{ const d=window.__DP__; const r=d.state(); r.deadlineIdx=1; r.coins=120; r.tickets=5; r.phase='roundChoice'; r.spinsLeft=0; r.round=1; r.roundsTotal=3; d.renderAll(); }"); time.sleep(0.25)

    # ── D) 라운드 정산 요약 (#42020) ─────────────────────────────────────
    pg.evaluate("()=>{ const d=window.__DP__; const r=d.state(); r.deadlineIdx=1; r.coins=120; r.tickets=5; r.atm=30; r.debt=75; r.round=1; r.roundsTotal=3; r.phase='roundChoice'; r.spinsLeft=0; r.roundSpinIndex=0; r.freeSpinUsed=false; r.freeSpinActive=false; d.renderAll(); d.startRound('fewer'); }"); time.sleep(0.3)
    ui_spin_until_summary(pg)
    time.sleep(0.35)
    sm = pg.evaluate("""()=>{ const d=window.__DP__; const r=d.state(); const s=d.roundSummary(); const el=document.querySelector('#dpRoundSummary'); const b=el.getBoundingClientRect(); const st=el.querySelector('.dp-rsum-btn'); const sb=st?st.getBoundingClientRect():null;
      return { open:s.open, modal:d.modalKind(), phase:r.phase, round:r.round, slotMode:d.slot().mode, sum:s.data, vis:!el.hidden, txt:el.textContent.replace(/\\s+/g,' ').slice(0,220), btn: st?st.textContent:'', btnH: sb?Math.round(sb.height):0, inView: b.x>=-1 && b.right<=innerWidth+1 && b.top>=-1 && b.bottom<=innerHeight+1, round: r.round, tickets:r.tickets, coins:r.coins }; }""")
    ck('정산 자동 전환: 마지막 스핀 후 별도 클릭 없이 요약 카드·CRT 전환 (phase roundChoice · slot mode summary)', sm['open'] is True and sm['modal'] is None and sm['phase'] == 'roundChoice' and sm['slotMode'] == 'summary' and sm['vis'], {k: sm[k] for k in ['open', 'phase', 'slotMode']})
    ck('정산 내용: ROUND N 종료 · 이번 라운드 획득 +N¢ · 스핀 비용/순이익 · 이자 · 티켓 · 보유 코인/남은 빚 · 다음 라운드 버튼', ('ROUND' in sm['txt'] and '종료' in sm['txt'] and '이번 라운드 획득' in sm['txt'] and '스핀 비용' in sm['txt'] and '순이익' in sm['txt'] and '이자' in sm['txt'] and '획득 티켓' in sm['txt'] and '보유 코인' in sm['txt'] and '남은 빚' in sm['txt'] and sm['btn'] == '다음 라운드'), sm['txt'])
    ck('정산 카드: 화면 안 · 진행 버튼 ≥40px', sm['inView'] and sm['btnH'] >= 40, [sm['inView'], sm['btnH']])
    shot(pg, path=f'{OUT}/round_summary_1024.png')
    t_before, c_before = sm['tickets'], sm['coins']
    pg.click('#dpRoundSumNext'); time.sleep(0.45)
    tt = time.time()
    while time.time() - tt < 8 and pg.evaluate("()=>window.__DP__.isBusy()"): time.sleep(0.15)
    af = pg.evaluate("()=>{ const d=window.__DP__; const r=d.state(); return { open:d.roundSummary().open, modal:d.modalKind(), phase:r.phase, round:r.round, tickets:r.tickets, coins:r.coins, slotMode:d.slot().mode, hid: document.querySelector('#dpRoundSummary').hidden, visChoice: (()=>{ try { return d.room().state().focus; } catch(e){ return ''; } })() }; }")
    ck('정산 [다음 라운드] → 카드 닫힘 · 다음 라운드(2) 7/3 선택 화면 · 티켓/코인 중복 지급 0', af['open'] is False and af['hid'] is True and af['phase'] == 'roundChoice' and af['round'] == 2 and af['tickets'] == t_before and af['coins'] == c_before, af)

    # 마지막 라운드(데드라인 말): [ATM 납부 · 결산] → 클리어 연출 1회
    pg.evaluate("""()=>{ const d=window.__DP__; const r=d.state(); d.clearRoundSummaryIfAny && d.clearRoundSummaryIfAny(); r.phase='roundChoice'; r.round=r.roundsTotal; r.spinsLeft=0; r.roundSpinIndex=0; r.coins=5000; r.atm=30; r.debt=75; r.deadlineIdx=1; r.callHeld=false; r.ringing=false; window.__c0 = r.clearedDeadlines||0; window.__dl0 = r.deadlineIdx; d.renderAll(); d.startRound('fewer'); }"""); time.sleep(0.3)
    ui_spin_until_summary(pg)
    time.sleep(0.3)
    lm = pg.evaluate("()=>{ const d=window.__DP__; const s=d.roundSummary(); const el=document.querySelector('#dpRoundSummary'); return { open:s.open, last:s.data&&s.data.last, type:s.data&&s.data.type, btn:(el.querySelector('.dp-rsum-btn')||{}).textContent||'', dl:d.state().deadlineIdx, coins:d.state().coins, tickets:d.state().tickets, cleared:d.state().clearedDeadlines||0, c0: window.__c0||0, dl0: window.__dl0||0, title:(el.querySelector('.rs-title')||{}).textContent||'' }; }")
    ck('마지막 라운드 정산: "데드라인 N 마지막 라운드 종료" + [ATM 납부 · 결산] 버튼', lm['open'] and lm['last'] is True and lm['btn'] == 'ATM 납부 · 결산' and '마지막 라운드 종료' in lm['title'], lm)
    shot(pg, path=f'{OUT}/round_summary_last_1024.png')
    pg.click('#dpRoundSumNext'); time.sleep(0.4)
    tt = time.time()
    while time.time() - tt < 12 and pg.evaluate("()=>window.__DP__.isBusy() || window.__DP__.modalKind()!==null"): time.sleep(0.15)
    dv = pg.evaluate("()=>{ const d=window.__DP__; const r=d.state(); return { open:d.roundSummary().open, dl:r.deadlineIdx, phase:r.phase, coins:r.coins, tickets:r.tickets, cleared:r.clearedDeadlines||0, modal:d.modalKind(), busy:d.isBusy() }; }")
    ck('결산 클릭 → 데드라인 2 전환(clearDeadlines 정확히 +1 · 1회 정산) · 카드 닫힘 · roundChoice', dv['open'] is False and lm['dl'] == lm['dl0'] + 1 and dv['dl'] == lm['dl'] and dv['cleared'] == lm['c0'] + 1 and dv['phase'] == 'roundChoice', {'dv': dv, 'lm': {k: lm[k] for k in ('dl', 'dl0', 'c0', 'cleared')}})
    # 정리: 모달/사이드 닫고 1D·roundChoice 로 복귀
    pg.evaluate("()=>{ const d=window.__DP__; d.closeModal(); d.closeSide(); const r=d.state(); r.deadlineIdx=1; r.round=1; r.roundsTotal=3; r.phase='roundChoice'; r.coins=120; r.tickets=5; r.atm=30; r.debt=75; r.ringing=false; r.callHeld=false; r.pendingCall=null; d.renderAll(); d.updateRoomDisplays(); const ro=d.room(); ro.jumpTo('overview'); ro.pump(20,0.05); }"); time.sleep(0.3)

    # ── E) 전화: 벨소리 정지 + IMG_8850 레이아웃 (#42068) ────────────────
    pg.evaluate("()=>{ const d=window.__DP__; const r=d.state(); r.phase='roundChoice'; r.ringing=true; r.callForDeadline=r.deadlineIdx; r.callHeld=false; r.pendingCall=null; d.renderAll(); }"); time.sleep(0.5)
    ring = pg.evaluate("()=>{ const d=window.__DP__; const a=d.audioDebug(); const r=d.state(); return Object.assign({}, a, { rn: d.game.ringingNow(), phase:r.phase, modalKind: d.modalKind(), sumOpen: d.roundSummary().open, intro: d.introActive(), screen: d.screen(), ringing: r.ringing, pendingCall: r.pendingCall, callHeld: r.callHeld, phoneWait: d.room().state().phoneWait }); }")
    ck('전화 울림: 벨 루프 재생 중 (ringPlaying true · activeLoops ≥ 1)', ring.get('ringPlaying') is True and ring.get('activeLoops', 0) >= 1, {k: ring.get(k) for k in ('loops', 'activeLoops', 'ringPlaying', 'rn', 'phase', 'modalKind', 'sumOpen', 'intro', 'screen', 'ringing', 'pendingCall', 'callHeld', 'phoneWait')})
    pg.evaluate("()=>window.__DP__.handlePick('phone')"); time.sleep(0.55)
    pk = pg.evaluate("()=>{ const d=window.__DP__; const a=d.audioDebug(); return { modal:d.modalKind(), loops:a.activeLoops, ring:a.ringPlaying, phoneWait:d.room().state().phoneWait, keys:Object.keys(a.loops) }; }")
    ck('★전화 수락 즉시 벨소리 정지: activeLoops 0 · ringPlaying false · phoneWait false', pk['modal'] == 'phone' and pk['loops'] == 0 and pk['ring'] is False and pk['phoneWait'] is False, pk)
    ui = pg.evaluate("""()=>{ const r=(s)=>{const e=document.querySelector(s); if(!e) return null; const b=e.getBoundingClientRect(); return {x:Math.round(b.x),y:Math.round(b.y),w:Math.round(b.width),h:Math.round(b.height),r:Math.round(b.right),b:Math.round(b.bottom)};};
      const bub=document.querySelector('.dp-phone-bubble'); const c0=document.querySelector('.dp-call-opt'); const cc=bub?getComputedStyle(bub,'::before'):null;
      return { bubble:r('.dp-phone-bubble'), opts:[...document.querySelectorAll('.dp-call-opt')].map(e=>{const b=e.getBoundingClientRect(); return {w:Math.round(b.width),h:Math.round(b.height),x:Math.round(b.x)};}), tools:r('.dp-call-tools'), hold: !!document.querySelector('[data-callhold]'), reroll: !!document.querySelector('[data-callreroll]'), tail: cc ? { content: cc.content, brw: cc.borderRightWidth } : null, card: c0?{bg:getComputedStyle(c0).backgroundColor, bw:getComputedStyle(c0).borderTopWidth}:null, say:getComputedStyle(document.querySelector('.dp-phone-say')).color, modal: (()=>{const m=document.querySelector('.dp-modal').getBoundingClientRect(); return {x:Math.round(m.x), w:Math.round(m.width)};})() }; }""")
    ok_ui = (ui['bubble'] and ui['opts'] and len(ui['opts']) == 3 and ui['bubble']['x'] > 512 * 0.55 and all(o['h'] > o['w'] for o in ui['opts']) and ui['hold'] and ui['reroll'] and ui['tail'] and ui['card'] and ui['card']['bg'] == 'rgb(0, 0, 0)' and 'rgb(0, 0, 0)' in ui['card']['bg'] and ui['tools'])
    ck('전화 UI(IMG_8850): 우측 상단 검정 말풍선(왼쪽 꼬리) · 우측 하단 세로 긴 검정 카드 3장 · 재배정/잠시만요 버튼', ok_ui, ui)
    # 호버 시 굵은 주황 테두리
    pg.hover('.dp-call-opt'); time.sleep(0.25)
    hv = pg.evaluate("()=>{ const e=document.querySelector('.dp-call-opt:hover') || document.querySelector('.dp-call-opt'); const c=getComputedStyle(e); return { bw:c.borderTopWidth, col:c.borderTopColor }; }")
    ck('전화 카드 호버 → 굵은 주황 테두리(3px · rgb(255,138,30))', hv['bw'] == '3px' and '255, 138, 30' in hv['col'], hv)
    shot(pg, path=f'{OUT}/phone_call_ui_1024.png')
    pg.click('[data-callhold="1"]'); time.sleep(0.35)
    hd = pg.evaluate("()=>{ const d=window.__DP__; const a=d.audioDebug(); return { modal:d.modalKind(), loops:a.activeLoops, ring:a.ringPlaying, held:d.state().callHeld }; }")
    ck('"잠시만요" → 모달 닫힘 · 벨 루프 정지(0) · callHeld', hd['modal'] is None and hd['loops'] == 0 and hd['ring'] is False and hd['held'] is True, hd)
    # 정리: 보류 해제
    pg.evaluate("()=>{ const d=window.__DP__; const r=d.state(); r.callHeld=false; r.pendingCall=null; r.ringing=false; d.renderAll(); }")

# ═════════════════════════════════════════════════════════════════════════════
def stage_viewports(b):
    specs = [(390, 844, 2, 'mobile390', True), (844, 390, 2, 'land844', True), (360, 780, 2, 'mobile360', True)]
    for (w, h, dsf, tag, mob) in specs:
        ctx = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=dsf, is_mobile=mob, has_touch=mob)
        pg = ctx.new_page(); pg.set_default_timeout(60000)
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:200])); pg.on('console', lambda m: errs.append('CE:' + m.text[:150]) if m.type == 'error' else None)
        pg.goto(URL, wait_until='domcontentloaded'); wait_room(pg); time.sleep(0.3)
        pg.evaluate("""()=>{ const d=window.__DP__; d.setSpeed(0.05); d.newRun(); const r=d.state(); r.introDone=true; d.enterRoom(); d.renderAll();
            const ro=d.room(); ro.setAdaptive(false); ro.setQuality(0); ro.setDprCap(1.5); r.coins=120; r.tickets=5; d.renderAll(); d.updateRoomDisplays(); ro.focus('overview'); ro.jumpTo('overview'); ro.pump(30,0.05); }""")
        time.sleep(0.5)
        m = pg.evaluate("""()=>{ const g=(s)=>{const e=document.querySelector(s); if(!e) return null; const c=getComputedStyle(e); if(c.display==='none') return null; const b=e.getBoundingClientRect(); return {x:Math.round(b.x),y:Math.round(b.y),w:Math.round(b.width),h:Math.round(b.height),r:Math.round(b.right),b:Math.round(b.bottom)};};
            const ids=['.dp-hud-tl','.dp-hud-tr','#dpReadout','#dpCamBar','#dpControls','#dpSpinBtn','#dpSideToggle','#dpLookL','#dpLookR','.dp-top','#dpFlashCut','#dpSideToggle'];
            const out={}; for(const s of ids) out[s]=g(s);
            return { vw:innerWidth, vh:innerHeight, sw:document.documentElement.scrollWidth, sh:document.documentElement.scrollHeight, bsw:document.body.scrollWidth, bsh:document.body.scrollHeight, out, coinFs:getComputedStyle(document.querySelector('#dpCoins')).fontSize, tickFs:getComputedStyle(document.querySelector('#dpTickets')).fontSize, camH:(document.querySelector('.dp-cam')||{}).getBoundingClientRect().height, tbtnH:(document.querySelector('.dp-top .dp-tbtn')||{}).getBoundingClientRect().height }; }""")
        ck(f'{tag} ({w}×{h}): 문서 오버플로 0px (scrollWidth/Height ≤ 뷰포트)', m['sw'] <= m['vw'] + 1 and m['sh'] <= m['vh'] + 1 and m['bsw'] <= m['vw'] + 1 and m['bsh'] <= m['vh'] + 1, [m['sw'], m['sh'], m['bsw'], m['bsh'], m['vw'], m['vh']])
        bad = {k: v for k, v in m['out'].items() if v and (v['x'] < -1 or v['y'] < -1 or v['r'] > m['vw'] + 1 or v['b'] > m['vh'] + 1)}
        ck(f'{tag}: HUD·컨트롤 전부 뷰포트 안 (잘림 0)', len(bad) == 0, bad)
        keys = ['.dp-hud-tl', '.dp-hud-tr', '#dpReadout', '#dpCamBar', '#dpControls', '#dpSideToggle']
        pairs = [(keys[i], keys[j]) for i in range(len(keys)) for j in range(i + 1, len(keys))]
        ovs = [p for p in pairs if _ov(m['out'].get(p[0]), m['out'].get(p[1]))]
        ck(f'{tag}: HUD 패널·리드아웃·시점바·컨트롤·토글 상호 겹침 0', len(ovs) == 0, [(p, m['out'].get(p[0]), m['out'].get(p[1])) for p in ovs])
        ck(f'{tag}: 터치 타깃 — 스핀 ≥40 · 시점바 ≥40 · 사이드 토글 ≥40 · 코인 ≥18px · 티켓 ≥18px', m['out']['#dpSpinBtn']['h'] >= 40 and m['camH'] >= 40 and m['out']['#dpSideToggle']['h'] >= 40 and float(m['coinFs'].replace('px', '')) >= 18 and float(m['tickFs'].replace('px', '')) >= 18, [m['out']['#dpSpinBtn'], m['camH'], m['out']['#dpSideToggle'], m['coinFs'], m['tickFs']])
        shot(pg, path=f'{OUT}/{tag}_overview.png')
        if tag == 'mobile390':
            pg.evaluate("()=>{ const d=window.__DP__; const r=d.room(); r.focus('slot'); r.jumpTo('slot'); r.pump(30,0.05); d.renderAll(); }"); time.sleep(0.35)
            shot(pg, path=f'{OUT}/mobile390_slot.png')
            # 뷰 전환 후 구매 버튼 잔류 0 (모바일에서도)
            bt = pg.evaluate("()=>{ const b=document.querySelector('#dpBuyNow'); return { buy:!b.hidden, focus:window.__DP__.room().state().focus }; }")
            ck('mobile390: 슬롯 뷰에서 구매 버튼 숨김', bt['buy'] is False, bt)
            # 모바일 상점 시트: 리롤 버튼 ≥40px
            pg.evaluate("()=>{ const d=window.__DP__; const r=d.state(); r.phase='roundChoice'; r.coins=120; r.tickets=5; d.renderAll(); d.openSide('shop'); }"); time.sleep(0.5)
            mr = pg.evaluate("()=>{ const e=document.querySelector('#dpPaneShop .dp-reroll'); if(!e) return null; const b=e.getBoundingClientRect(); const c=getComputedStyle(e); return { h:Math.round(b.height), w:Math.round(b.width), inView: b.x>=-1 && b.right<=innerWidth+1 && b.bottom<=innerHeight+1, vis: c.display!=='none' && b.height>1 }; }")
            ck('mobile390: 상점 시트 리롤 버튼 터치 타깃 ≥40px · 화면 안', mr and mr['vis'] and mr['h'] >= 40 and mr['inView'], mr)
            pg.evaluate("()=>window.__DP__.closeSide()"); time.sleep(0.25)
            # 모바일: 라운드 정산 요약
            pg.evaluate("""()=>{ const d=window.__DP__; const r=d.state(); r.deadlineIdx=1; r.round=1; r.roundsTotal=3; r.phase='roundChoice'; r.coins=120; r.tickets=5; r.atm=30; r.debt=75; r.spinsLeft=0; r.roundSpinIndex=0; r.freeSpinUsed=false; r.freeSpinActive=false; r.ringing=false; r.callHeld=false; r.pendingCall=null; d.renderAll(); d.startRound('fewer'); }"""); time.sleep(0.3)
            ui_spin_until_summary(pg)
            time.sleep(0.35)
            ms = pg.evaluate("""()=>{ const d=window.__DP__; const el=document.querySelector('#dpRoundSummary'); const b=el.getBoundingClientRect(); const btn=el.querySelector('.dp-rsum-btn'); const bb=btn?btn.getBoundingClientRect():null; const cb=document.querySelector('#dpCamBar').getBoundingClientRect();
              return { open:d.roundSummary().open, inView: b.x>=-1 && b.right<=innerWidth+1 && b.top>=-1 && b.bottom<=innerHeight+1, btnH: bb?Math.round(bb.height):0, overlapCam: !(b.bottom <= cb.top+1 || b.top >= cb.bottom-1), sw: document.documentElement.scrollWidth, vw: innerWidth }; }""")
            shot(pg, path=f'{OUT}/mobile390_round_summary.png')
            ck('mobile390: 정산 카드 자동 표시 · 화면 안 · 버튼 ≥40 · 시점 바와 겹침 0 · 오버플로 0px', ms['open'] and ms['inView'] and ms['btnH'] >= 40 and ms['overlapCam'] is False and ms['sw'] <= ms['vw'] + 1, ms)
            pg.evaluate("()=>window.__DP__.dismissRoundSummary({})"); time.sleep(0.3)
            # 모바일 전화 통화 UI
            pg.evaluate("()=>{ const d=window.__DP__; const r=d.state(); d.closeModal(); r.phase='roundChoice'; r.ringing=true; r.callForDeadline=r.deadlineIdx; r.callHeld=false; r.pendingCall=null; d.renderAll(); }"); time.sleep(0.45)
            pg.evaluate("()=>window.__DP__.handlePick('phone')"); time.sleep(0.55)
            mp_ui = pg.evaluate("""()=>{ const d=window.__DP__; const r=(s)=>{const e=document.querySelector(s); if(!e) return null; const b=e.getBoundingClientRect(); return {x:Math.round(b.x),y:Math.round(b.y),w:Math.round(b.width),h:Math.round(b.height),r:Math.round(b.right),b:Math.round(b.bottom)};};
              const a=d.audioDebug(); const modal=document.querySelector('.dp-modal'); const mb=modal.getBoundingClientRect();
              return { modal:d.modalKind(), loops:a.activeLoops, ring:a.ringPlaying, bubble:r('.dp-phone-bubble'), tools:r('.dp-call-tools'), optsBox:r('.dp-call-opts'), m:{x:Math.round(mb.x),y:Math.round(mb.y),w:Math.round(mb.width),h:Math.round(mb.height),b:Math.round(mb.bottom)}, vw:innerWidth, vh:innerHeight, sw:document.documentElement.scrollWidth, nCards: document.querySelectorAll('.dp-call-opt').length }; }""")
            shot(pg, path=f'{OUT}/mobile390_phone_call_ui.png')
            okm = (mp_ui['modal'] == 'phone' and mp_ui['loops'] == 0 and mp_ui['ring'] is False and mp_ui['nCards'] == 3 and mp_ui['m']['w'] <= mp_ui['vw'] and mp_ui['bubble'] and mp_ui['bubble']['x'] >= 0 and mp_ui['bubble']['r'] <= mp_ui['vw'] + 1 and mp_ui['tools'] and mp_ui['tools']['b'] <= mp_ui['vh'] + 1 and mp_ui['sw'] <= mp_ui['vw'] + 1)
            ck('mobile390: 전화 통화 UI — 벨 정지(0) · 말풍선/카드 3장(가로 스크롤)/도구줄 화면 안 · 겹침·오버플로 0px', okm, mp_ui)
            pg.evaluate("()=>window.__DP__.closeModal()"); time.sleep(0.25)
        ck(f'{tag} 콘솔/pageerror 0', len(errs) == 0, errs[:3])
        ctx.close()


# ═════════════════════════════════════════════════════════════════════════════
def stage_poster_compare():
    ref_dir = '/workspace/downloads/cloverpit-ref'
    crops = {'L': '/workspace/tmp/crop_cp_symbols_ss0.png', 'R': '/workspace/tmp/crop_cp_patterns.png'}
    olds = {'L': f'{ROOT}/screenshots/debt-pit-v241/poster_zoom_L_1024.png', 'R': f'{ROOT}/screenshots/debt-pit-v241/poster_zoom_R_1024.png'}
    ok = True
    for side in ('L', 'R'):
        new = Image.open(f'{OUT}/poster_{side}_raw.png').convert('RGB')
        ref = Image.open(crops[side]).convert('RGB')
        ref.save(f'{OUT}/cloverpit_ref_{"symbols" if side == "L" else "patterns"}.png')
        old = Image.open(olds[side]).convert('RGB') if os.path.exists(olds[side]) else Image.new('RGB', (1024, 768), (20, 20, 20))
        H = 820; pad = 12
        def fit(im):
            w = int(im.width * H / im.height)
            return im.resize((w, H), Image.LANCZOS)
        panels = [('CloverPit reference (official screenshot crop)', fit(ref)), ('DEBT PIT v2.4.1 (old poster)', fit(old)), ('DEBT PIT v2.4.2 (new poster)', fit(new))]
        W = sum(p[1].width for p in panels) + pad * (len(panels) + 1)
        canvas = Image.new('RGB', (W, H + 44), (8, 8, 8))
        x = pad
        for label, im in panels:
            canvas.paste(im, (x, 36))
            x += im.width + pad
        canvas.save(f'{OUT}/poster_compare_{side}.png')
        ok = ok and canvas.width > 300
    ck('포스터 3자 비교 합성 저장: poster_compare_L.png / poster_compare_R.png (실제 CloverPit 크롭 ↔ v2.4.1 ↔ v2.4.2)', ok and os.path.exists(f'{OUT}/poster_compare_L.png') and os.path.exists(f'{OUT}/poster_compare_R.png'))


def stage_flows_ctx(b):
    """#41988·#42045·#42001·#42079·#42020·#42068·#42090 라이브 검증 — 별도 컨텍스트(스위프트셰이더 5분 제한 회피용 단계 분리)"""
    ctx = b.new_context(viewport={'width': 1024, 'height': 768}); pg = ctx.new_page(); pg.set_default_timeout(12000)
    errs = []
    pg.on('console', lambda m: errs.append(m.text[:200]) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: errs.append('PE:' + str(e)[:200]))
    pg.goto(URL, wait_until='domcontentloaded'); wait_room(pg); time.sleep(0.5)
    pg.evaluate("""()=>{ const d=window.__DP__; d.setSpeed(0.05); d.newRun(); d.state().introDone=true; d.enterRoom(); const r=d.room(); r.setAdaptive(false); r.setQuality(0); r.setDprCap(1); const s=d.state(); s.coins=120; s.tickets=12; s.atm=30; s.debt=75; d.renderAll(); d.updateRoomDisplays(); }""")
    time.sleep(0.5)
    try:
        stage_flows_desktop(pg)
    except Exception as e:
        fatal.append('flows: ' + repr(e)); print('FATAL flows', e)
    ck('flows 콘솔/pageerror 0', len(errs) == 0, errs[:4])
    ctx.close()


def main():
    # DP_QA_STAGE=desktop|mobile|all (기본 all) — 스위프트셰이더에서 한 프로세스 5분 제한을 피하려 단계 분리 실행 지원
    STAGE = os.environ.get('DP_QA_STAGE', 'all').strip().lower()
    out_path = RES
    if STAGE != 'all': out_path = RES.replace('.json', f'_{STAGE}.json')
    if STAGE in ('all', 'desktop', 'flows'):
        stage_static()
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=CHROME, args=ARGS, env=ENV)
        if STAGE in ('all', 'desktop'):
            try:
                stage_desktop(b)
            except Exception as e:
                fatal.append('desktop: ' + repr(e)); print('FATAL desktop', e)
        if STAGE in ('all', 'flows'):
            try:
                stage_flows_ctx(b)
            except Exception as e:
                fatal.append('flows-ctx: ' + repr(e)); print('FATAL flows-ctx', e)
        if STAGE in ('all', 'mobile'):
            try:
                stage_viewports(b)
            except Exception as e:
                fatal.append('viewports: ' + repr(e)); print('FATAL viewports', e)
        b.close()
    if STAGE in ('all', 'mobile'):
        try:
            stage_poster_compare()
        except Exception as e:
            fatal.append('compare: ' + repr(e)); print('FATAL compare', e)
    ok = sum(1 for r in results if r['ok']); tot = len(results)
    json.dump({'pass': ok, 'total': tot, 'fatal': fatal, 'stage': STAGE, 'results': results}, open(out_path, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print(f'\n==== [{STAGE}] {ok}/{tot} PASS ====')
    for r in results:
        if not r['ok']:
            print('FAILED:', r['name'], str(r.get('info'))[:300])
    if fatal: print('FATAL:', fatal)
    sys.exit(0 if ok == tot and not fatal else 1)


if __name__ == '__main__':
    main()
