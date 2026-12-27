# DEBT PIT v3.0.1 QA — 4뷰포트 겹침 0 (사이드 패널 열림·가로 폰 자막·유물 버튼) · 390×844 SYMBOLS/PATTERNS 포스터 제목 가독성(서벽 배관 제거 + 카메라) · 1024 overview HUD 가림 제거 · 유휴 렌더 0 · 누수 0 · 오디오 · BUCKSHOT 서약서 대비
import os, sys, time, json, re, threading, http.server, socketserver, functools
sys.path.insert(0, '/workspace/.pylibs')
from playwright.sync_api import sync_playwright

ROOT = '/workspace/bluff-club'; DP = f'{ROOT}/debt-pit'; PORT = int(os.environ.get('PORT', '9491'))
OUT = f'{ROOT}/screenshots/polish-final'; os.makedirs(OUT, exist_ok=True)
RES = f'{ROOT}/tests/results/debt_pit_v301_qa.json'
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
BASEURL = f'http://127.0.0.1:{PORT}/debt-pit/'

results = []; errs = []; _T0 = time.time(); PG = [None]


def ck(name, cond, info=None):
    ok = bool(cond)
    results.append({'name': name, 'ok': ok, **({'info': str(info)[:800]} if info is not None else {})})
    print(f'[{time.time()-_T0:6.1f}s] ' + ('PASS ' if ok else 'FAIL ') + name + ((' | ' + str(info)[:360]) if (not ok and info is not None) else ''), flush=True)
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


def wait_room(pg, timeout=150):
    return wait_js(pg, "()=>{const d=window.__DP__; if(!d||!d.roomReady()||!d.room()) return false; const s=d.room().state(); return !!(s&&s.ready&&s.props&&s.lazy);}", timeout, 0.2)


def shot(pg, path):
    for _ in range(3):
        try:
            pg.screenshot(path=path); return True
        except Exception:
            time.sleep(0.4)
    return False


INIT_JS = r"""
  window.__oscCount = 0;
  (function(){ try { const P = (window.AudioContext || window.webkitAudioContext); if (P && P.prototype && P.prototype.createOscillator) { const o = P.prototype.createOscillator; P.prototype.createOscillator = function(){ window.__oscCount++; return o.apply(this, arguments); }; } } catch(e) {} })();
  window.__ctxLostCount = 0;
  window.addEventListener('webglcontextlost', function(e){ window.__ctxLostCount++; }, true);
"""

# ── 레이아웃 감사: visible 위젯끼리 겹침 0 (사이드 패널 뒤는 '가려짐'으로 제외) ──
AUDIT_JS = r"""
(skipSub) => {
  const sels = { top:'.dp-top', hudtl:'.dp-hud-tl', hudtr:'.dp-hud-tr', readout:'.dp-readout', camber:'.dp-cambar', controls:'.dp-controls', sideToggle:'.dp-side-toggle', subtitle:'#dpSubtitle', charms:'.dp-charm-buttons', side:'.dp-side', lookL:'#dpLookL', lookR:'#dpLookR', buy:'.dp-buynow', reroll:'.dp-shop-reroll' };
  const rects = {};
  for (const [k, s] of Object.entries(sels)) {
    const e = document.querySelector(s); if (!e || e.hidden) continue;
    const cs = getComputedStyle(e); const r = e.getBoundingClientRect();
    if (cs.display === 'none' || cs.visibility === 'hidden' || r.width < 2 || r.height < 2) continue;
    if (parseFloat(cs.opacity) < 0.08) continue;
    rects[k] = { x:+r.left.toFixed(1), y:+r.top.toFixed(1), r:+r.right.toFixed(1), b:+r.bottom.toFixed(1), w:+r.width.toFixed(1), h:+r.height.toFixed(1) };
  }
  if (skipSub) delete rects.subtitle;
  const hit = (a, b) => (Math.min(a.r, b.r) - Math.max(a.x, b.x) > 0.5) && (Math.min(a.b, b.b) - Math.max(a.y, b.y) > 0.5);
  const sd = rects.side; const covered = [];
  if (sd) for (const k of Object.keys(rects)) if (k !== 'side' && hit(rects[k], sd)) covered.push(k);
  const overlaps = [];
  const ks = Object.keys(rects);
  for (let i = 0; i < ks.length; i++) for (let j = i + 1; j < ks.length; j++) {
    if (!hit(rects[ks[i]], rects[ks[j]])) continue;
    if (ks[i] === 'side' || ks[j] === 'side') continue;
    if (covered.includes(ks[i]) || covered.includes(ks[j])) continue;
    const ox = Math.min(rects[ks[i]].r, rects[ks[j]].r) - Math.max(rects[ks[i]].x, rects[ks[j]].x);
    const oy = Math.min(rects[ks[i]].b, rects[ks[j]].b) - Math.max(rects[ks[i]].y, rects[ks[j]].y);
    overlaps.push(`${ks[i]}x${ks[j]} ${Math.round(ox)}x${Math.round(oy)}`);
  }
  const out = [];
  for (const [k, r] of Object.entries(rects)) if (k !== 'side' && !covered.includes(k) && (r.x < -0.5 || r.r > innerWidth + 0.5 || r.y < -0.5 || r.b > innerHeight + 0.5)) out.push(`${k}[${r.x},${r.y},${r.r},${r.b}]`);
  // 폰트·터치·넘침 (v3.0.0 감사 규격 유지)
  const small = []; const tinyTap = []; const overflow = [];
  for (const e of document.querySelectorAll('.dp-game *')) {
    if (e.closest('[hidden]')) continue;
    const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden') continue;
    const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2) continue;
    if (e.children.length === 0 && (e.textContent || '').trim()) {
      const fs = parseFloat(cs.fontSize); const txt = (e.textContent || '').trim().slice(0, 20);
      if (fs < 10.95) small.push(`${fs.toFixed(1)}px "${txt}"`);
      if (!e.closest('.dp-modal, .dp-side')) { const r2 = r; if (r2.left < -1 || r2.right > innerWidth + 1 || r2.top < -1 || r2.bottom > innerHeight + 1) overflow.push(`"${txt}" [${Math.round(r2.left)},${Math.round(r2.top)},${Math.round(r2.right)},${Math.round(r2.bottom)}]`); }
    }
  }
  for (const b of document.querySelectorAll('.dp-game .dp-top button, .dp-cam, .dp-spin-btn, .dp-mini-btn, .dp-side-toggle, .dp-lookarrow, .dp-tab, .dp-buy, .dp-reroll')) {
    if (b.closest('[hidden]')) continue;
    const cs = getComputedStyle(b); if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.08) continue;
    const r = b.getBoundingClientRect(); if (r.width < 2 || r.height < 2) continue;
    const cov = sd && hit({ x:r.left, y:r.top, r:r.right, b:r.bottom }, sd); if (cov) continue;
    if (r.height < 39.5 || r.width < 39.5) tinyTap.push(`${(b.innerText || b.getAttribute('aria-label') || '').trim().slice(0, 8)} ${Math.round(r.width)}x${Math.round(r.height)}`);
  }
  return { rects, overlaps, outOfView: out, small: small.slice(0, 6), tinyTap: tinyTap.slice(0, 6), overflow: overflow.slice(0, 6), bodyCls: document.body.className };
}
"""

POSTER_JS = r"""
() => {
  const r = window.__DP__.room();
  const P = (y, z) => r.dbgProject(-1.4275, y, z);
  const Q = (y, z) => r.dbgProject(1.4275, y, z);
  const h1 = document.querySelector('.dp-hud-tl').getBoundingClientRect();
  const h2 = document.querySelector('.dp-hud-tr').getBoundingClientRect();
  const hit = (a, b) => (Math.min(a.r, b.r) - Math.max(a.x, b.x) > 0.5) && (Math.min(a.b, b.b) - Math.max(a.y, b.y) > 0.5);
  const boxOf = (pts) => ({ x: Math.min(...pts.map(p => p[0])), r: Math.max(...pts.map(p => p[0])), y: Math.min(...pts.map(p => p[1])), b: Math.max(...pts.map(p => p[1])) });
  const L = boxOf([P(1.95,-0.86), P(1.95,-1.62), P(1.85,-0.86), P(1.85,-1.62)]);
  const R = boxOf([Q(1.95,-0.86), Q(1.95,-1.62), Q(1.85,-0.86), Q(1.85,-1.62)]);
  const Hb = { x: h1.left, y: h1.top, r: h1.right, b: h1.bottom };
  const Hr = { x: h2.left, y: h2.top, r: h2.right, b: h2.bottom };
  // 제목 띠(월드 y 1.92)으로 광선 — 서벽 배관이 가리지 않으면 첫 히트는 posterL
  const c = r.dbg().cam; const rays = [-1.0, -1.08, -1.15, -1.22, -1.3, -1.5].map(z => ({ z, hit: (r.dbgRay(c, [-1.4275 - c[0], 1.92 - c[1], z - c[2]])[0] || {}).id }));
  return { vw: innerWidth, vh: innerHeight, fov: r.dbg().fov, L, R, hud: { x: h1.left, y: h1.top, r: h1.right, b: h1.bottom }, hudr: { x: h2.left, y: h2.top, r: h2.right, b: h2.bottom },
    L_hud: hit(L, Hb), R_hud: hit(R, Hr), R_hudL: hit(R, Hb), L_hudR: hit(L, Hr), rays };
}
"""


def stage_static():
    idx = open(f'{DP}/index.html', encoding='utf-8').read()
    dataj = open(f'{DP}/js/data.js', encoding='utf-8').read()
    appj = open(f'{DP}/js/app.js', encoding='utf-8').read()
    r3 = open(f'{DP}/js/room3d.js', encoding='utf-8').read()
    v301 = open(f'{DP}/css/v301.css', encoding='utf-8').read()
    vj = json.load(open(f'{DP}/version.json', encoding='utf-8'))
    root_idx = open(f'{ROOT}/index.html', encoding='utf-8').read()
    v356 = open(f'{ROOT}/css/v356.css', encoding='utf-8').read()
    rvj = json.load(open(f'{ROOT}/version.json', encoding='utf-8'))

    ck('static: DP_VERSION 3.0.1 · DP_LABEL v3.0.1', "DP_VERSION = '3.0.1'" in dataj and "DP_LABEL = 'v3.0.1'" in dataj)
    ck('static: index ?v=3.0.1 캐시버스트 전체 · v301.css 링크 (v300 뒤)', idx.count('?v=3.0.1') >= 16 and '?v=3.0.0' not in idx and 'css/v301.css?v=3.0.1' in idx and idx.index('v300.css') < idx.index('v301.css') and 'v3.0.1' in idx.split('<title>')[1][:140])
    ck('static: JS import 쿼리 3.0.1 · 잔여 ?v=3.0.0 없음', appj.count('?v=3.0.1') >= 9 and "reels.js?v=3.0.1" in r3 and "presence.js?v=3.0.1" in appj and '?v=3.0.0' not in appj and '?v=3.0.0' not in r3)
    ck('static: version.json — v 301 · label v3.0.1 · notes[0] v3.0.1 공개 문구(관리자 비노출)', vj.get('v') == 301 and vj.get('label') == 'v3.0.1' and vj['notes'][0].startswith('🔧 v3.0.1') and len(vj['notes']) == 13 and all(('관리자' not in n and 'admin' not in n.lower() and '유저 로그' not in n) for n in vj['notes']))
    ck('static: 서벽 배관 상승 (p3/p4 y 2.35 · h 0.50 → y 2.10~2.60, 포스터 top 1.98 위)', "new T.CylinderGeometry(0.038, 0.038, 0.50, 10)" in r3 and "p3.position.set(-ROOM.halfW + 0.02, 2.35, -1.20)" in r3 and "new T.CylinderGeometry(0.028, 0.028, 0.50, 10)" in r3 and "p4.position.set(-ROOM.halfW + 0.02, 2.35, -1.08)" in r3)
    ck('static: overview fov 104 · t.y 1.08 · overviewPortrait p z 0.45 · fov 120', "overview: { p: PIVOT, t: [0.00, 1.08, -1.66], fov: 104 }" in r3 and "overviewPortrait: { p: [0.00, 1.54, 0.45], t: [0.00, 1.00, -1.66], fov: 120 }" in r3)
    ck('static: v301.css — 사이드 열림 스택 · 가로 폰 자막 · 상단 바 여백 · 세로 폰 유물 버튼', all(s in v301 for s in ['.side-open .dp-readout { bottom: 66px', '.side-open .dp-subtitle { bottom: 120px', 'landscape) and (max-height: 340px)', 'body.dp-buy-on .dp-subtitle { opacity: 0 !important; }', '.dp-charm-buttons { bottom: 156px', '.side-open .dp-side { top: 50px !important']))
    ck('static: 가로 폰 overviewWide 프리셋 · effectivePreset(asp ≥ 1.65 · 높이 ≤ 520)', "overviewWide: { p: PIVOT, t: [-0.35, 1.08, -1.66], fov: 104 }" in r3 and "asp >= 1.65" in r3 and "window.innerHeight <= 520" in r3)
    ck('static: UPDATE_NOTES_FALLBACK[0] v3.0.1 · maybeAutoWhatsNew 는 version.json 먼저 대기(await checkUpdateBanner)', "🔧 v3.0.1 마감 패치" in appj and "async function maybeAutoWhatsNew()" in appj and "await checkUpdateBanner();" in appj)
    ck('static: audio createOscillator 0건 (debt-pit)', 'createOscillator(' not in appj and 'createOscillator(' not in open(f'{DP}/js/audio.js', encoding='utf-8').read())
    # BUCKSHOT 서약서 대비
    ck('static BUCKSHOT: v356.css 잠금 버튼·안내문 진한 대비 (버건디 #7a1c1c · 갈색 #5c3a00 · opacity 1)', all(s in v356 for s in ['opacity: 1; cursor: not-allowed', '.seg-btn.ante-locked small { color: #7a1c1c', '.wv-line-note.ante-cap.warn { color: #5c3a00; }', '.wv-line-note.ante-cap.warn b { color: #7a1c1c; }', '.seg-btn.ante-locked b { display: inline-flex; align-items: center; gap: 4px; color: #5c3a00; }']))
    ck('static BUCKSHOT: 루트 version.json v35 / v3.5.6 그대로 · v356.css 캐시 토큰만 갱신', rvj.get('v') == 35 and rvj.get('label') == 'v3.5.6' and 'css/v356.css?v=3.5.6&p=1' in root_idx and 'css/v355.css?v=3.5.6' in root_idx)


def mk(p, w, h, label):
    b = p.chromium.launch(executable_path=CHROME, args=ARGS, env=ENV, headless=True)
    ctx = b.new_context(viewport={'width': w, 'height': h})
    ctx.route('**/*firebaseio.com/**', lambda r: r.fulfill(status=200, content_type='application/json', body='null'))
    pg = ctx.new_page(); pg.set_default_timeout(15000); PG[0] = pg
    pg.add_init_script(INIT_JS + "\ntry{localStorage.setItem('dp.seenVersion','3.0.0');}catch(e){}")
    pg.on('console', lambda m: (errs.append(label + ':' + m.text[:220]) if m.type == 'error' else None))
    pg.on('pageerror', lambda e: errs.append(label + ':PAGEERR ' + str(e)[:220]))
    return b, ctx, pg


def enter(pg):
    pg.goto(BASEURL); wait_room(pg, 150)
    pg.evaluate("()=>{ const d=window.__DP__; d.newRun({}); const r=d.state(); r.introDone=true; d.enterRoom({resume:true}); }")
    wait_js(pg, "()=>{ const d=window.__DP__; const r=d.state(); return d.screen()==='room' && r.phase==='roundChoice' && d.modalKind()===null; }", 12)
    time.sleep(0.8)


def set_side(pg, on, tab=None):
    pg.evaluate("""(st)=>{ if (st.on) { if (!document.body.classList.contains('side-open')) document.getElementById('dpSideToggle').click(); if (st.tab) { const tb=document.querySelector('#dpTabs .dp-tab[data-tab="'+st.tab+'"]'); if (tb) tb.click(); } } else { if (document.body.classList.contains('side-open')) document.getElementById('dpSideX').click(); } }""", {'on': on, 'tab': tab})
    time.sleep(0.65)


def set_sub(pg, text):
    pg.evaluate("""(txt)=>{ if (document.body.classList.contains('dp-buy-on')) return; const s=document.getElementById('dpSubtitle'); s.textContent=txt; s.className='dp-subtitle show tone-gold'; }""", text)
    time.sleep(0.45)


def set_charms(pg):
    pg.evaluate("""()=>{ const cb=document.getElementById('dpCharmButtons'); if (cb && !cb.children.length) cb.innerHTML='<button class="dp-cbtn">🍀 행운의 클로버</button><button class="dp-cbtn">🪙 동전 주머니</button>'; }""")


def audit_states(pg, label, names):
    """names: list of (state_name, focus, side(bool|None), tab, sub_text|None, charms)"""
    for (nm, focus, side, tab, sub, ch) in names:
        if side is not None: set_side(pg, side, tab)
        if ch: set_charms(pg)
        pg.evaluate("(f)=>{ window.__DP__.room().focus(f); try { window.__DP__.updateBuyNow(); } catch(_){} }", focus)
        time.sleep(0.55)
        pg.evaluate("()=>{ try { window.__DP__.updateBuyNow(); } catch(_){} }")
        if sub: set_sub(pg, sub)
        r = pg.evaluate(AUDIT_JS, False)
        ck(f'audit[{label}:{nm}]: 위젯 겹침 0', len(r['overlaps']) == 0, r['overlaps'])
        ck(f'audit[{label}:{nm}]: 화면 밖 넘침 0', len(r['outOfView']) == 0, r['outOfView'])
        if nm == 'overview_closed':
            ck(f'audit[{label}]: 터치 타겟 ≥40px', len(r['tinyTap']) == 0, r['tinyTap'])
            ck(f'audit[{label}]: 화면 본문 최소 11px', len(r['small']) == 0, r['small'])


def run_desk(p):
    # ══ 1024×768 ══
    b, ctx, pg = mk(p, 1024, 768, 'desk')
    pg.goto(BASEURL); wait_room(pg, 150)
    ck('desk: What\'s New v3.0.1 자동 1회 노출', wait_js(pg, "()=>window.__DP__.modalKind()==='whatsnew' && !!document.querySelector('.dp-modal-whatsnew')", 8))
    wn = pg.evaluate("()=>document.querySelector('.dp-modal-whatsnew').innerText")
    ck('desk: What\'s New 에 v3.0.1 첫 항목 · 관리자 문구 0', "What's New v3.0.1" in wn and 'v3.0.1 마감 패치' in wn and not re.search(r'관리자|admin|유저 로그', wn, re.I), wn[:120])
    shot(pg, f'{OUT}/whatsnew_v301_1024.png')
    pg.click('.dp-modal-whatsnew [data-close]'); time.sleep(0.3)
    ck('desk: seenVersion = 3.0.1', pg.evaluate("()=>localStorage.getItem('dp.seenVersion')") == '3.0.1')
    ck('desk: 로드 콘솔 오류 0 · 컨텍스트 손실 0', len(errs) == 0 and pg.evaluate("()=>window.__ctxLostCount") == 0, errs[:2])
    enter(pg)
    pg.evaluate("()=>{ const r=window.__DP__.room(); r.focus('overview'); }"); time.sleep(0.6)

    # 1024 overview 포스터 제목: 화면 안 + HUD 비겹침
    pj = pg.evaluate(POSTER_JS)
    ck('desk overview: SYMBOLS·PATTERNS 제목 4꼭짓점 모두 화면 안 (margin ≥ 8)', pj['L']['x'] >= 8 and pj['R']['r'] <= 1016 and pj['L']['y'] >= 0 and pj['R']['b'] <= 768, {'L': pj['L'], 'R': pj['R']})
    ck('desk overview: 좌상단 HUD·우상단 HUD 가 포스터 제목을 가리지 않음', not pj['L_hud'] and not pj['R_hud'] and not pj['R_hudL'] and not pj['L_hudR'], pj)
    ck('desk overview: 제목 띠 광선 첫 히트가 모두 posterL (서벽 배관 가림 0)', all(x['hit'] == 'posterL' for x in pj['rays']), pj['rays'])
    shot(pg, f'{OUT}/overview_1024.png')

    SUB = '+2 레몬 LINE-3'
    LONG = '한 번에 7Φ 선불 결제 · 7 SPINS — 슬롯머신을 눌러 레버를 당겨라 (남은 스핀 6)'
    audit_states(pg, '1024', [
        ('overview_closed', 'overview', False, None, SUB, False),
        ('overview_open', 'overview', True, None, SUB, False),
        ('atm_open', 'atm', True, 'atm', SUB, False),
        ('slot_closed', 'slot', False, None, SUB, False),
        ('slot_open', 'slot', True, None, SUB, False),
        ('shop_closed', 'shop', False, None, None, False),
        ('shop_tab_open', 'shop', True, 'shop', None, False),
        ('slot_charms', 'slot', False, None, SUB, True),
        ('drawer_open_long', 'drawer', True, None, LONG, False),
    ])
    # 상점 구매·리롤 버튼 ↔ 시점 바 간격
    set_side(pg, False); pg.evaluate("()=>window.__DP__.room().focus('shop')"); time.sleep(0.6)
    gap = pg.evaluate("()=>{ const c=document.querySelector('.dp-cambar').getBoundingClientRect(), b=document.querySelector('#dpBuyNow').getBoundingClientRect(), r=document.querySelector('#dpShopReroll').getBoundingClientRect(); return { buy: +(c.top-b.bottom).toFixed(1), reroll: +(c.top-r.bottom).toFixed(1), buyHidden: document.getElementById('dpBuyNow').hidden }; }")
    ck('desk shop: 구매·리롤 버튼이 시점 바와 겹치지 않음 (gap ≥ 2px)', (gap['buyHidden'] or gap['buy'] >= 2) and gap['reroll'] >= 2, gap)
    shot(pg, f'{OUT}/shop_zoom_1024.png')

    # ── 실제 스핀 → +2 레몬 LINE-3 리드아웃 → ATM 줌(사이드 열림) 스크린샷 ──
    pg.evaluate("()=>{ window.__DP__.room().focus('slot'); }"); time.sleep(0.8)
    if pg.query_selector('#dpSlotHitL'): pg.click('#dpSlotHitL')
    wait_js(pg, "()=>{ const d=window.__DP__; return !d.isBusy() && d.animState()==='idle' && d.state().phase==='playing'; }", 12)
    time.sleep(0.4)
    # v3.0.1 스샷 재현: 첫 열 LEMON LINE-3 강제 → 리드아웃 '+2 레몬 LINE-3' (v3.0.0 스샷과 같은 상황)
    pg.evaluate("()=>{ const g=['lemon','lemon','lemon','cherry','clover','bell','diamond','vault','seven','cherry','clover','bell','diamond','vault','seven']; window.__DP__.forceNext({ grid: g, curse: false, six: 'none', luck: 0 }); }")
    pg.click('#dpSpinBtn')
    wait_js(pg, "()=>{ const d=window.__DP__; return !d.isBusy() && d.animState()==='idle' && d.state().spinsLeft===6; }", 20)
    time.sleep(0.4)
    rd = pg.evaluate("()=>({ win: document.getElementById('dpWinAmount').innerText, pats: document.getElementById('dpPatternList').innerText.replace(/\\n/g,' '), amt: window.__DP__.state().coins })")
    ck('e2e 스핀: WIN THIS SPIN·패턴 리드아웃 갱신 (스핀 후 idle)', rd['amt'] >= 0 and len(rd['pats']) > 0, rd)
    au = pg.evaluate("()=>{ try { return window.__dpDebug.audioState(); } catch(e) { return {err:String(e)}; } }")
    ck('audio 런타임: WebAudio · Reverb · sfxFailed 0 · layered ≥ 3 · oscillator 0 · 잔류 루프 0', au.get('wa') is True and au.get('reverb') is True and au.get('sfxFailed') == 0 and au.get('layered', 0) >= 3 and pg.evaluate("()=>window.__oscCount") == 0 and len(au.get('loops', [])) == 0, {k: au.get(k) for k in ('wa', 'reverb', 'sfxFailed', 'layered', 'loops')})
    pg.click('.dp-cam[data-cam="overview"]'); time.sleep(0.5)
    pg.click('.dp-cam[data-cam="atm"]'); time.sleep(1.0)
    m = pg.evaluate("""()=>{ const c=document.querySelector('.dp-cambar').getBoundingClientRect(), r=document.querySelector('.dp-readout').getBoundingClientRect(), s=document.querySelector('#dpSubtitle'); const sr=s.getBoundingClientRect(); const so=parseFloat(getComputedStyle(s).opacity); return { sideOpen: document.body.classList.contains('side-open'), focus: window.__DP__.room().state().focus, readout:[r.left,r.top,r.right,r.bottom], camber:[c.left,c.top,c.right,c.bottom], sub:[sr.left,sr.top,sr.right,sr.bottom], subOp:so, gap: +(c.top-r.bottom).toFixed(1), subGap: +(r.top-(so>0.05?sr.bottom:r.top)).toFixed(1), readoutTxt: document.getElementById('dpPatternList').innerText.replace(/\\n/g,' ').slice(0,40) }; }""")
    ck('atm zoom(1024·사이드 열림): 리드아웃 ↔ 시점 탭바 겹침 0 (gap ≥ 2px)', m['sideOpen'] and m['focus'] == 'atm' and m['gap'] >= 2, m)
    ck('atm zoom(1024·사이드 열림): 자막 ↔ 리드아웃 겹침 0', m['subOp'] <= 0.05 or m['subGap'] >= 2, m)
    shot(pg, f'{OUT}/atm_zoom_1024.png')

    ck('desk: 콘솔 오류 0 (메인 동선)', len(errs) == 0, errs[:3])
    b.close(); errs.clear()

    # ══ 성능 (별도 신선한 페이지 — v3.0.0 QA 와 동일 조건): 유휴 렌더 0 · 시점 왕복 누수 0 ══
    b, ctx, pg = mk(p, 1024, 768, 'perf')
    enter(pg)
    ck('perf: 로드 콘솔 오류 0 · 컨텍스트 손실 0 (신선한 페이지)', len(errs) == 0 and pg.evaluate("()=>window.__ctxLostCount") == 0, errs[:3])
    rts = pg.evaluate("()=>{ const d=window.__DP__; const r=d.room(); const rt=()=>{ for (const c of ['slot','shop','atm','phone','overview']) { r.focus(c); r.jumpTo(c); r.pump(2,0.02); r.forceRender(); } }; rt(); const a=r.dbg(); rt(); const b=r.dbg(); return { texA:a.tex, texB:b.tex, drawA:a.draws, drawB:b.draws }; }")
    ck('perf: 시점 왕복 반복 후 텍스처 누수 0', abs(rts['texB'] - rts['texA']) <= 1, rts)
    perf = pg.evaluate("""async ()=>{ const d=window.__DP__; const r=d.room(); r.setScreen('room'); r.focus('overview'); r.jumpTo('overview'); r.forceRender(); const before=r.idleStats(); await new Promise(x=>setTimeout(x,2300)); const after=r.idleStats(); return { idleRenders: after.renders - before.renders, draws: r.dbg().draws, tris: r.dbg().tris, lost: r.dbg().lost }; }""")
    ck('perf: 유휴 2.3초 렌더 0회 · 컨텍스트 손실 0', perf['idleRenders'] == 0 and perf['lost'] == 0 and pg.evaluate("()=>window.__ctxLostCount") == 0, perf)
    ck('perf: 콘솔 오류 0', len(errs) == 0, errs[:3])
    json.dump({'perf': perf}, open(f'{ROOT}/tests/results/debt_pit_v301_perf.json', 'w'), ensure_ascii=False, indent=1)
    b.close(); errs.clear()


def run_phones(p):
    # ══ 폰 3뷰포트 ══
    SUB = '+2 레몬 LINE-3'; LONG = '한 번에 7Φ 선불 결제 · 7 SPINS — 슬롯머신을 눌러 레버를 당겨라 (남은 스핀 6)'
    for (w, h) in [(390, 844), (844, 390), (844, 280)]:
        lab = f'{w}x{h}'
        b, ctx, pg = mk(p, w, h, lab)
        enter(pg)
        pg.evaluate("()=>{ const r=window.__DP__.room(); r.focus('overview'); }"); time.sleep(0.7)
        pj = pg.evaluate(POSTER_JS)
        ck(f'{lab} overview: SYMBOLS·PATTERNS 포스터 제목 4꼭짓점 모두 화면 안 (margin ≥ 8)', pj['L']['x'] >= 8 and pj['R']['r'] <= w - 8 and pj['L']['y'] >= 0 and pj['R']['b'] <= h, {'L': pj['L'], 'R': pj['R']})
        ck(f'{lab} overview: 좌상단 HUD 가 포스터 제목을 가리지 않음', not pj['L_hud'] and not pj['R_hud'] and not pj['R_hudL'] and not pj['L_hudR'], {'hud': pj['hud'], 'hudr': pj['hudr']})
        ck(f'{lab} overview: 제목 띠 광선 첫 히트가 모두 posterL (서벽 배관 가림 0)', all(x['hit'] == 'posterL' for x in pj['rays']), pj['rays'])
        shot(pg, f'{OUT}/overview_{lab}.png')
        if w == 390:
            shot(pg, f'{OUT}/overview_390x844.png')
        audit_states(pg, lab, [
            ('overview_closed', 'overview', False, None, SUB, False),
            ('overview_open', 'overview', True, None, SUB, False),
            ('slot_closed', 'slot', False, None, SUB, False),
            ('slot_charms', 'slot', False, None, SUB, True),
            ('overview_charms_long', 'overview', False, None, LONG, True),
            ('shop_closed', 'shop', False, None, None, False),
            ('shop_tab_open', 'shop', True, 'shop', None, False),
            ('drawer_open_long', 'drawer', True, None, LONG, False),
        ])
        if w == 390:
            pg.evaluate("()=>{ const r=window.__DP__.room(); if (document.getElementById('dpSideX')) document.getElementById('dpSideX').click(); r.focus('slot'); }"); time.sleep(0.6)
            shot(pg, f'{OUT}/slot_zoom_390x844.png')
        ck(f'{lab}: 콘솔 오류 0 · 컨텍스트 손실 0', len(errs) == 0 and pg.evaluate("()=>window.__ctxLostCount") == 0, errs[:3])
        b.close(); errs.clear()


def main():
    PART = os.environ.get('QA_PART', 'both')
    with sync_playwright() as p:
        if PART in ('both', 'desk'): run_desk(p)
        if PART in ('both', 'phones'): run_phones(p)
    merged = results
    if PART == 'phones':
        try:
            prev = json.load(open(RES, encoding='utf-8')).get('results', [])
            merged = [r for r in prev if r['name'].startswith('static') or not any(r['name'].startswith(k) for k in ('390x844', '844x390', '844x280'))] + results
        except Exception:
            merged = results
    npass = sum(1 for r in merged if r['ok']); nfail = len(merged) - npass
    print(f'\n=== DEBT PIT v3.0.1 QA [{PART}]: {npass} PASS / {nfail} FAIL ===')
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
    try: stage_static()
    except Exception:
        import traceback; traceback.print_exc()
    sys.exit(main())
