# DEBT PIT v3.0.0 QA — 레버 브래킷 밀착(0mm 갭) · 전 화면 시각 결함 스윕(파리 점 제거·해골 랜턴·Key Box 확대·RARITY 재추첨률) · ♣/Φ 기호·색 전면 통일 · P2 마감(천사의 손·M16·M12·도감 문구)
import os, sys, time, json, base64, threading, http.server, socketserver, functools
sys.path.insert(0, '/workspace/.pylibs')
from playwright.sync_api import sync_playwright

ROOT = '/workspace/bluff-club'; DP = f'{ROOT}/debt-pit'; PORT = int(os.environ.get('PORT', '9495'))
OUT = f'{ROOT}/screenshots/debt-pit-v253'; os.makedirs(OUT, exist_ok=True)
RES = f'{ROOT}/tests/results/debt_pit_v253_qa.json'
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


def ck(name, cond, info=None):
    ok = bool(cond)
    results.append({'name': name, 'ok': ok, **({'info': str(info)[:500]} if info is not None else {})})
    print(f'[{time.time()-_T0:6.1f}s] ' + ('PASS ' if ok else 'FAIL ') + name + ((' | ' + str(info)[:300]) if (not ok and info is not None) else ''), flush=True)
    return ok


def wait_room(pg, timeout=120):
    t = time.time()
    while time.time() - t < timeout:
        try:
            if pg.evaluate("()=>{const d=window.__DP__; if(!d||!d.roomReady()||!d.room()) return false; const s=d.room().state(); return !!(s&&s.ready&&s.props&&s.lazy);}"):
                return True
        except Exception:
            pass
        time.sleep(0.2)
    return False


def shot(pg, path):
    for _ in range(3):
        try:
            pg.screenshot(path=path); return True
        except Exception:
            time.sleep(0.5)
    return False


# ═════════════════════════════════════════════════════════════════════════════
def stage_static():
    idx = open(f'{DP}/index.html', encoding='utf-8').read()
    dataj = open(f'{DP}/js/data.js', encoding='utf-8').read()
    eng = open(f'{DP}/js/engine.js', encoding='utf-8').read()
    appj = open(f'{DP}/js/app.js', encoding='utf-8').read()
    r3 = open(f'{DP}/js/room3d.js', encoding='utf-8').read()
    css = open(f'{DP}/css/v253.css', encoding='utf-8').read()
    ck('static: DP_VERSION 3.0.0', "DP_VERSION = '3.0.0'" in dataj and "DP_LABEL = 'v3.0.0'" in dataj)
    ck('static: index ?v=3.0.0 캐시버스트 전체', idx.count('?v=3.0.0') >= 12 and '?v=2.5.2' not in idx)
    ck('static: import 쿼리 3.0.0', appj.count('?v=3.0.0') >= 8 and '?v=2.5.2' not in appj and '?v=2.5.2' not in r3)
    ck('static: v253.css 링크 + 규칙', 'css/v253.css?v=3.0.0' in idx and '.dp-tk' in css and '#59e07a' in css and '#ffd15c' in css)

    # 1) 레버 브래킷
    ck('lever: 캐비닛 옆면 상수 −0.132 + 백플레이트/암/거셋/볼트', 'LEVER_CAB_RX = -0.132' in r3 and 'backPlate' in r3 and 'const arm =' in r3 and 'gus1' in r3 and 'boltPts' in r3)
    ck('lever: 백플레이트가 옆면에 묻힘(틈 0) · 암이 요크까지', 'plateX0 = LEVER_CAB_RX + 0.006 - 0.046' in r3 and 'armX0 = LEVER_CAB_RX - 0.006' in r3 and 'leverBracketInfo' in r3)

    # 2) 파리 제거 · 랜턴 · Key Box · RARITY
    ck('sweep: 파리 스프라이트 제거 (생성 0 · flies = null)', 'new T.Sprite(' not in r3 and 'flies = null;' in r3)
    ck('sweep: 해골 랜턴 축소·상향·저조도', "scale: 0.030" in r3 and '(2.12 - lb.min.y)' in r3 and 'm.color.multiplyScalar(0.58)' in r3 and 'lantern: [1.14, 2.00, 1.30]' in r3)
    ck('sweep: Key Box 0.70×0.60 전광판 + 42px 조건 줄 (v3.0.0 확대)', 'designW: 256, designH: 226, canvasW: 768, canvasH: 678, w: 0.70, h: 0.60' in r3 and "Math.min(1, d.progress)" in r3 and 'W - 14, 42)' in r3)
    ck('sweep: Key Box 본체 0.60×0.70', 'new T.BoxGeometry(0.06, 0.60, 0.70)' in r3)
    ck('sweep: RARITY 포스터 재추첨률 소제목', "fillText('재추첨률'" in r3 and '상점 리롤 때 그 등급이 터질 확률' in r3 and 'designW: 200, designH: 300, canvasW: 400, canvasH: 600' in r3)

    # 3) 기호·색 통일 (3D 캔버스 + DOM)
    ck('glyph: 3D 공용 상수·클로버 페인터', "COIN_YELLOW = '#ffd15c', TICKET_GREEN = '#59e07a'" in r3 and 'function drawClover(g, cx, cy, s, col)' in r3)
    ck('glyph: 기한 보너스 = 노랑 Φ + 초록 ♣', "g.fillText('Φ', W - 72, 138)" in r3 and 'drawClover(g, W - 52, 204, 1.9)' in r3 and "g.fillStyle = '#ff3b30'; g.font = '900 30px" not in r3)
    ck('glyph: 티켓 박스 초록 ♣', 'drawClover(g, W - 52, 193, 1.9)' in r3)
    ck('glyph: 상점 LED ♣ + 리롤 Φ 노랑', 'drawClover(g, 18 + tkw + 35, 27, 2.2)' in r3 and 'CONST COIN' not in r3 and 'g.fillStyle = d.free > 0 ? \'#8dffb5\' : COIN_YELLOW' in r3)
    ck('glyph: ATM CRT 금액 뒤 Φ', "COIN_YELLOW; g.font = '900 42px" in r3 and '(${d.est}Φ)' in r3)
    ck('glyph: 가격표 공용 클로버 재사용', 'drawClover(g, cx, cy, 1, cloverCol)' in r3)
    ck('glyph: HUD 티켓 ✦ 제거 → ♣', '<i class="dp-ticket-sym" aria-hidden="true">♣</i>' in appj and 'aria-hidden="true">✦</i>' not in appj)
    ck('glyph: DOM tk() 헬퍼 + dp-tk', 'const tk = (n) => `<i class="dp-tk">${n}♣</i>`' in appj and appj.count('tk(') >= 10)
    tkSnippets = ["구매</span><b>${o.price === 0 ? '무료' : tk(o.price)}</b>", "tk(off.price)}</b>에 구매할까요?", "+${tk(d.ticket)}", "재배정 (-${tk(rerollCost)})", "폐기 +${tk(sv)}", "g.fillStyle = '#59e07a'; g.fillText('♣'"]
    ck('glyph: 구매 버튼 · 확인 모달 · 정산 · 재배정 · 폐기 · CRT ♣ tk()', all(x in appj for x in tkSnippets), [x[:24] for x in tkSnippets if x not in appj])
    ck('glyph: 구매: N♣ (dpBuyNow) · 툴팁 HTML', 'tk(off.price)}`}</span>' in appj and '<div class="dst-buy ${sold ? \'off\' : afford && !slotFull ? \'ok\' : \'no\'}">${priceTxt}</div>' in appj)
    ck('glyph: 담배·앞치마·M13·전화 desc T → ♣', '1♣로 시작해 살 때마다 +1♣' in dataj and '가격 -1♣' in dataj and '영구 -1♣' in dataj and '상점 유물 -2♣' in dataj)
    ck('glyph: engine 문구 T → ♣', "'상점 유물 -2♣ (다음 리롤까지)'" in eng and '(다음 가격 ${r.lighterPrice}♣)' in eng)
    ck('glyph: 남은 티켓 T 표기 0건 (슬롯 LED/툴팁)', 'setSlotLed(`+${out.ticket}♣`, \'green\')' in appj and "bonusTicket}♣`" not in appj and 'dp-tk">${fmtNum(r.tickets)}T' not in appj)
    ck('glyph: 채팅 잔여 ✦ 폴백 제거 (◆/★)', "esc(t.emoji || '◆')" in appj and "'보상': '★'" in appj and "c.emoji : '◆'" in appj)

    # 4) P2 마감
    ck('P2-13: 천사의 손 MAX 오류 제거', "return { error: 'MAX' }" not in eng and '2칸 패턴 3종 모두 개방됨 — 표시만' in eng)
    ck('P2-14: M16 자연 6 → 666 승격', '마지막 스핀 6 → 666 승격' in eng)
    ck('P2-15: M12 상한 상수 + 문구', 'const M12_MAX_BONUS = 16;' in eng and 'Math.min(M12_MAX_BONUS, r.cardInvest || 0)' in eng and '이 카드 보너스 최대 +16%p' in dataj)
    ck('collection: 208/197 숫자 차이 문구', '유물 도감 · 성역 포함' in appj and '성역 ${sacredN}종 제외' in appj and '이 목록 <b>${codexList.length}</b>종 + 성역 <b>${sacredN}</b>종' in appj)


def stage_engine(pg):
    js = r"""
    () => {
      const D = window.__DP__.data, E = window.__DP__.engine;
      const out = [];
      const push = (name, ok, info) => out.push([name, !!ok, info === undefined ? null : String(info).slice(0, 320)]);
      const mk = (mod) => { const rec = E.defaultRecords(); if (mod) mod(rec); return new E.Game(rec); };
      const blank = () => new Array(15).fill('lemon');
      try {
        // P2-13 천사의 손 4회차+
        const g = mk(); g.newRun(); const r = g.run;
        r.charms.push({ id: 'angel_hand', charge: 1, trait: null, uses: 0 });
        r.phase = 'playing'; r.spinsLeft = 5; r.s2Unlocked = [];
        const u1 = g.useButtonCharm(0); r.charms[0].charge = 1; const u2 = g.useButtonCharm(0); r.charms[0].charge = 1; const u3 = g.useButtonCharm(0);
        r.charms[0].charge = 1; const u4 = g.useButtonCharm(0);
        push('P2-13 천사의 손: 3종 해금 후 4회차도 발동(오류 없음)·충전 소모·효과 없음',
          u1.ok && u2.ok && u3.ok && r.s2Unlocked.length === 3 && u4.ok === true && !u4.error && /표시만/.test(u4.text || '') && r.charms[0].charge === 0 && r.s2Unlocked.length === 3,
          JSON.stringify({ u4, n: r.s2Unlocked.length, charge: r.charms[0].charge }));
      } catch (e) { push('P2-13 EXC', false, e.message); }

      try {
        // P2-14 M16: 마지막 스핀 자연 싱글 6 → 666 승격
        const g = mk((rec) => { rec.cards = { M16: { owned: true, golden: false, rainbow: false } }; }); g.newRun('M16'); const r = g.run;
        r.deadlineIdx = 3; r.debt = 666; r.roundsTotal = 3; r.round = 3; r.phase = 'playing'; r.spinsLeft = 1; r.roundSaw666 = false;
        g.rand = () => 0.09;               // 6% < 0.09 < 13.5% → 자연 싱글 6 (666 아님)
        g.force = { grid: blank() };
        const res = g.spin();
        push('P2-14 M16: 마지막 스핀 자연 6 → 666 승격 보장', res.curseRolled === true && res.sixType === 'triple' && !!res.curse && r.roundSaw666 === true && res.triggers.some((t) => /6 → 666 승격/.test(t.text)),
          JSON.stringify({ cr: res.curseRolled, st: res.sixType, curse: !!res.curse, trig: res.triggers.map((t) => t.text).filter((t) => /찢어진/.test(t)) }));
        // 보장 엣지 아님(마지막 라운드가 아니면) → 승격 없음
        const g2 = mk((rec) => { rec.cards = { M16: { owned: true, golden: false, rainbow: false } }; }); g2.newRun('M16'); const r2 = g2.run;
        r2.deadlineIdx = 3; r2.debt = 666; r2.roundsTotal = 3; r2.round = 2; r2.phase = 'playing'; r2.spinsLeft = 1; r2.roundSaw666 = false;
        g2.rand = () => 0.09; g2.force = { grid: blank() };
        const res2 = g2.spin();
        push('P2-14 M16: 마지막 라운드가 아니면 승격 안 함', res2.sixType === 'single' && !res2.curseRolled, JSON.stringify({ st: res2.sixType, cr: res2.curseRolled }));
        // 기존 보장(자연 6 없음) 유지
        const g3 = mk((rec) => { rec.cards = { M16: { owned: true, golden: false, rainbow: false } }; }); g3.newRun('M16'); const r3 = g3.run;
        r3.deadlineIdx = 3; r3.debt = 666; r3.roundsTotal = 3; r3.round = 3; r3.phase = 'playing'; r3.spinsLeft = 1; r3.roundSaw666 = false;
        g3.rand = () => 0.99; g3.force = { grid: blank() };
        const res3 = g3.spin();
        push('P2-14 M16: 자연 6 없으면 기존 666 보장 유지', res3.curseRolled === true && res3.sixType === 'triple' && !!res3.curse, JSON.stringify({ cr: res3.curseRolled, st: res3.sixType }));
      } catch (e) { push('P2-14 EXC', false, e.message); }

      try {
        // P2-15 M12: 이 카드 보너스 상한 +16%p (기본 7 + 16 = 23%)
        const g = mk((rec) => { rec.cards = { M12: { owned: true, golden: false, rainbow: false } }; }); g.newRun('M12'); const r = g.run;
        r.interestRate = D.BASE_INTEREST;
        r.cardInvest = 0;
        const base0 = g.effInterestRate();
        r.cardInvest = 30;
        const capped = g.effInterestRate();
        r.cardInvest = 16;
        push('P2-15 M12: 보너스 상한 +16%p · 기본 7% → 최대 23%', base0 === 7 && capped === 23 && Math.min(16, 30) === 16, JSON.stringify({ base0, capped, base: D.BASE_INTEREST }));
        // 데드라인 종료마다 +2 (상한에서 더 안 오름)
        r.deadlineIdx = 1; r.debt = 75; r.atm = 1000; r.coins = 100; r.round = 1; r.roundsTotal = 3; r.phase = 'roundChoice';
        r.cardInvest = 16;
        g.clearDeadline();
        push('P2-15 M12: 상한 도달 후 데드라인 종료에도 cardInvest 16 유지', r.cardInvest === 16, r.cardInvest);
        push('P2-15 M12: 설명에 상한 명시', /최대 \+16%p/.test(D.MEMORY_CARD.M12.desc) && /\+2%p/.test(D.MEMORY_CARD.M12.desc), D.MEMORY_CARD.M12.desc);
      } catch (e) { push('P2-15 EXC', false, e.message); }

      try {
        // 회귀: 텍스트 ♣ (담배 설명·M13·전화 n_shopdisc2)
        push('회귀: desc T→♣ (담배·앞치마·M13·n_shopdisc2)', /1♣로 시작해 살 때마다 \+1♣/.test(D.CHARM.gold_lighter.desc) && /-1♣/.test(D.CHARM.green_apron.desc) && /-1♣/.test(D.MEMORY_CARD.M13.desc) && /-2♣/.test(D.CALL_BY_ID.n_shopdisc2.desc), D.CHARM.gold_lighter.desc);
      } catch (e) { push('회귀 텍스트 EXC', false, e.message); }

      return out;
    }
    """
    res = pg.evaluate(js)
    for name, ok, info in res:
        ck(name, ok, info)


def main():
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=CHROME, args=ARGS, env=ENV, headless=True)
        ctx = b.new_context(viewport={'width': 1024, 'height': 768})
        pg = ctx.new_page(); pg.set_default_timeout(60000)
        pg.add_init_script("""
          window.DEBT_PIT_FB_BASE='off'; try{localStorage.setItem('dp.seenVersion','3.0.0');}catch(e){}
          window.__oscCount = 0;
          (function(){ try { const P = (window.AudioContext || window.webkitAudioContext); if (P && P.prototype && P.prototype.createOscillator) { const o = P.prototype.createOscillator; P.prototype.createOscillator = function(){ window.__oscCount++; return o.apply(this, arguments); }; } } catch(e) {} })();
          window.__ctxLostCount = 0;
          window.addEventListener('webglcontextlost', function(){ window.__ctxLostCount++; }, true);
        """)
        pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        pg.on('pageerror', lambda e: errs.append('PAGEERR ' + str(e)))
        pg.goto(URL, wait_until='domcontentloaded')

        stage_static()
        ok_room = wait_room(pg)
        ck('room ready (1024)', ok_room)
        ck('load console errors 0', len(errs) == 0, '; '.join(errs[:3]))

        pg.evaluate("""()=>{ const d=window.__DP__; d.setSpeed(0.05); d.newRun(); const st=d.state(); st.introDone=true; d.enterRoom(); st.coins=120; st.tickets=5; st.phase='roundChoice'; st.spinsLeft=0; d.renderAll(); const r=d.room(); r.setAdaptive(false); r.setQuality(0); }""")
        time.sleep(0.4)
        stage_engine(pg)

        # ── 레버 브래킷 기하 검증 ──
        v = pg.evaluate("""()=>{ const d=window.__DP__; const r=d.room(); const g=r.dbg(); const L=r.dbgLayout();
            return { bracket: g.leverBracket, arcadeBox: L.arcadeBox, lever: g.lever, leverState: r.leverState(),
                     near: r.dbgNear(-0.08, 1.085, -1.30, 0.09).map(o => ({ min: o.min, max: o.max, mat: o.mat })) }; }""")
        br = v.get('bracket') or {}
        cab = (v.get('arcadeBox') or {}).get('max', [0])[0]
        plate = br.get('plate', [0, 0]); arm = br.get('arm', [0, 0])
        ck('lever: 백플레이트가 캐비닛 옆면을 파고듦 (갭 0 · ≤6mm 돌출)', cab is not None and abs(cab + 0.130) < 0.004 and plate[0] < cab < plate[1] and 0 < plate[1] - cab <= 0.008, {'cab': cab, 'plate': plate})
        ck('lever: 수평 암이 플레이트 안쪽~요크 안쪽까지 연결', arm[0] < plate[1] - 0.005 and arm[1] > -0.045 and arm[1] < 0.01, arm)
        hasPlate = any(abs(o['min'][0] + 0.172) < 0.004 and abs(o['max'][0] + 0.126) < 0.004 for o in v.get('near', []))
        hasArm = any(abs(o['min'][0] + 0.138) < 0.004 and abs(o['max'][0] + 0.008) < 0.004 for o in v.get('near', []))
        hasYoke = any(abs(o['min'][0] + 0.043) < 0.004 and abs(o['max'][0] - 0.051) < 0.004 for o in v.get('near', []))
        ck('lever: 씬에 플레이트·암·요크 3겹 실재 (틈 구간 없음)', hasPlate and hasArm and hasYoke, {'plate': hasPlate, 'arm': hasArm, 'yoke': hasYoke})
        ck('lever: 기존 관절 상태 유지 (idle 24.1° · pull +55°)', v.get('leverState', {}).get('idle') == 24.1 and v.get('leverState', {}).get('pull') == 55, v.get('leverState'))

        # ── 랜턴 · Key Box · 글리프 상태 ──
        v = pg.evaluate("""()=>{ const d=window.__DP__; const r=d.room(); const L=r.dbgLayout(); const st=d.state();
            st.deadlineIdx=1; st.debt=75; st.round=1; st.roundsTotal=3; st.coins=120; st.tickets=5; st.phase='roundChoice'; d.renderAll();
            const r2 = d.room(); r2.updateKeyBox; return { lantern: L.lantern, keyBox: L.keyBox }; }""")
        lan = v['lantern']; kb = v['keyBox']
        ck('lantern: 축소(폭 ≤0.32) · 상향(하단 ≥2.05) · 시야 부담 감소', (lan['max'][0] - lan['min'][0]) <= 0.32 and lan['min'][1] >= 2.05, lan)
        ck('keyBox: 전광판 0.52×0.46 (이전 0.30×0.33)', (kb['max'][2] - kb['min'][2]) >= 0.49 and (kb['max'][1] - kb['min'][1]) >= 0.44, kb)

        # HUD 기호·색
        v = pg.evaluate("""()=>{ const d=window.__DP__; const sym=document.querySelector('#dpHud .dp-ticket-sym'); const cs=sym?getComputedStyle(sym):null;
            const coin=document.querySelector('#dpHud .dp-coin-sym'); const cc=coin?getComputedStyle(coin):null;
            return { sym: sym?sym.textContent.trim():'', symColor: cs?cs.color:'', coin: coin?coin.textContent.trim():'', coinColor: cc?cc.color:'', hud: document.querySelector('#dpHud')?document.querySelector('#dpHud').innerText:'' }; }""")
        ck('HUD: 티켓 ♣ 초록 · 코인 Φ 노랑', v.get('sym') == '♣' and v.get('coin') == 'Φ' and v.get('symColor') == 'rgb(89, 224, 122)' and v.get('coinColor') == 'rgb(255, 209, 92)', v)
        ck('HUD: ✦ 흔적 0', '✦' not in (v.get('hud') or ''), v.get('hud', '')[:80])

        # ── UI: 상점 툴팁/구매 버튼/사이드바 ──
        pg.evaluate("""()=>{ const d=window.__DP__; const st=d.state(); st.deadlineIdx=1; st.debt=75; st.round=1; st.roundsTotal=3; st.coins=120; st.tickets=5; st.phase='roundChoice'; st.shopOffers=[{id:'spare_lever',price:2,sold:false,trait:null},{id:'bent_pass',price:1,sold:false,trait:'dream'},{id:'old_passbook',price:2,sold:false,trait:null},{id:'lucky_nail',price:3,sold:false,trait:null}]; d.renderAll();
            const r=d.room(); r.focus('shop'); r.jumpTo('shop'); r.pump(20,0.05); r.forceRender(); d.selectShopCell(0); }""")
        time.sleep(0.5)
        v = pg.evaluate("""()=>{ const d=window.__DP__; const tip=document.querySelector('#dpShopTip'); const buy=document.querySelector('#dpBuyNow');
            const tkt=tip?tip.querySelector('.dp-tk'):null; const btk=buy?buy.querySelector('.dp-tk'):null;
            return { tip: tip?tip.innerText:'', tipTk: tkt?tkt.textContent:'', tipColor: tkt?getComputedStyle(tkt).color:'', buy: buy?buy.innerText:'', buyColor: btk?getComputedStyle(btk).color:'' }; }""")
        ck('툴팁: 보유 티켓 5♣ → 3♣ 초록(dk-tk)', '5♣' in v.get('tip', '') and '3♣' in v.get('tip', '') and v.get('tipColor') == 'rgb(126, 232, 154)', v.get('tipColor'))
        ck('툴팁: 구매: 2♣ 초록', '구매: 2♣' in v.get('tip', '') and v.get('tipColor') == 'rgb(126, 232, 154)', v.get('tip', '')[-40:])
        ck('구매 버튼: 구매: 2♣ 초록', v.get('buy', '').replace('\n', ' ').startswith('구매: 2♣') and v.get('buyColor') == 'rgb(126, 232, 154)', v.get('buy'))
        shot(pg, f'{OUT}/shop_zoom_1024.png')
        pg.evaluate("()=>{ const d=window.__DP__; d.openBuyConfirm(0); }")
        time.sleep(0.4)
        v = pg.evaluate("""()=>{ const m=document.querySelector('.dp-modal'); const t=m?m.innerText:''; const tk=m?m.querySelectorAll('.dp-tk'):[]; return { t, n: tk.length, c: tk.length?getComputedStyle(tk[0]).color:'' }; }""")
        ck('구매 확인 모달: 2♣ · 보유 5♣ → 3♣ 초록', '2♣에 구매할까요' in v.get('t', '') and v.get('n') >= 3 and v.get('c') == 'rgb(126, 232, 154)', v)
        shot(pg, f'{OUT}/buy_confirm_1024.png')
        pg.evaluate("()=>{ const d=window.__DP__; d.closeModal(); d.hideShopTip(); }")

        # 상점 LED 캔버스 (3D) — 초록 ♣ 픽셀 존재 · 겹침 0 (티켓 텍스트 끝 < 클로버 시작)
        led = pg.evaluate("""()=>{ const u=window.__DP__.room().dbgShop().led.url; return u; }""")
        try:
            from PIL import Image
            import io, numpy as np
            im = Image.open(io.BytesIO(base64.b64decode(led.split(',', 1)[1]))).convert('RGB')
            a = np.asarray(im).astype(int)
            orange = (a[:, :, 0] > 150) & (a[:, :, 1] > 100) & (a[:, :, 2] < 90)
            green = (a[:, :, 1] > 150) & (a[:, :, 0] < 140) & (a[:, :, 2] < 170)
            ocols = np.where(orange.any(axis=0))[0]; gcols = np.where(green.any(axis=0))[0]
            # 왼쪽 '티켓' 조각의 끝 (첫 오렌지 세그먼트) 과 초록 시작 비교
            seg_end = int(ocols[0]);
            for c in ocols[1:]:
                if c - seg_end > 6: break
                seg_end = int(c)
            gstart = int(gcols.min())
            ck('3D 상점 LED: 초록 ♣ 존재 + 티켓 글자와 겹침 0 (간격 ≥ 12px)', len(gcols) > 20 and gstart >= seg_end + 12, {'textEnd': seg_end, 'cloverStart': gstart})
        except Exception as e:
            ck('3D 상점 LED 픽셀 검사', False, str(e))

        # ── 도감 모달 문구 ──
        pg.evaluate("""()=>{ const d=window.__DP__; const rec=d.records(); const D=d.data; rec.charmsSeen={}; for (const c of D.CHARMS) rec.charmsSeen[c.id]=true; for (const c of D.MEMORY_CARDS) if(!rec.cards[c.id]) rec.cards[c.id]={owned:true,golden:false,rainbow:false}; rec.escapes=Math.max(1, rec.escapes||0); const st=d.state(); st.phase='roundChoice'; d.renderAll(); d.showRecordsModal(); }""")
        time.sleep(0.5)
        v = pg.evaluate("""()=>{ const m=document.querySelector('.dp-modal'); const t=m?m.innerText:''; return t; }""")
        ck('도감: 상단 유물 도감(성역 포함) 208/208 표기', '유물 도감 · 성역 포함' in v and '208 / 208' in v)
        ck('도감: 하단 실루엣 성역 11종 제외 + 197 = 208 − 11 설명', '유물 도감 실루엣 · 성역 11종 제외' in v and '수집 197 / 197' in v and '위 유물 도감 208 = 이 목록 197종 + 성역 11종(목록에서 숨김)' in v)
        ck('도감: 잔여 T·✦ 기호 0', '✦' not in v and ' 1T' not in v and ' -1T' not in v)
        shot(pg, f'{OUT}/collection_1024.png')
        pg.evaluate("()=>{ const d=window.__DP__; d.closeModal(); }")

        # ── 전화 모달: 재배정 ♣ 초록 ──
        pg.evaluate("""()=>{ const d=window.__DP__; const st=d.state(); st.deadlineIdx=4; st.ringing=true; st.callForDeadline=4; st.pendingCall=null; st.phase='roundChoice'; st.tickets=5; d.openPhoneModal(); }""")
        time.sleep(0.4)
        v = pg.evaluate("""()=>{ const b=document.querySelector('[data-callreroll]'); const tk=b?b.querySelector('.dp-tk'):null; return { txt: b?b.innerText:'', color: tk?getComputedStyle(tk).color:'' }; }""")
        ck('전화 모달: 재배정 (-N♣) 초록', '재배정 (-' in v.get('txt', '') and '♣)' in v.get('txt', '') and v.get('color') == 'rgb(126, 232, 154)', v)
        shot(pg, f'{OUT}/phone_modal_1024.png')
        pg.evaluate("()=>{ const d=window.__DP__; d.closeModal(); }")

        # ── 정산 카드: +N♣ 초록 ──
        pg.evaluate("""()=>{ const d=window.__DP__; const st=d.state(); st.deadlineIdx=1; st.debt=75; st.round=1; st.roundsTotal=3; st.roundTickets=1; st.roundEarned=40; st.roundSpinCostPaid=7; st.phase='playing'; st.spinsLeft=0; st.coins=100; st.atm=30; d.finishRound(); }""")
        time.sleep(0.8)
        v = pg.evaluate("""()=>{ const el=document.querySelector('#dpRoundSummary'); const t=el?el.innerText:''; const tk=el?el.querySelector('.dp-tk'):null; return { t, n: el?el.querySelectorAll('.dp-tk').length:0, c: tk?getComputedStyle(tk).color:'' }; }""")
        ck('정산 카드: 획득 티켓 +N♣ 초록', ('+' in v.get('t', '') and '♣' in v.get('t', '') and v.get('n') >= 1 and v.get('c') == 'rgb(126, 232, 154)'), v)
        shot(pg, f'{OUT}/round_summary_1024.png')
        pg.evaluate("()=>{ const d=window.__DP__; d.dismissRoundSummary(true); }")
        time.sleep(0.3)

        # ── 규칙 모달: T 표기 0 ──
        pg.evaluate("()=>{ const d=window.__DP__; d.showHelpModal(); }")
        time.sleep(0.4)
        v = pg.evaluate("""()=>{ const m=document.querySelector('.dp-modal'); const t=m?m.innerText:''; return { t, bad: (t.match(/\\d\\s?T\\b/g)||[]).slice(0,5) }; }""")
        ck('규칙 모달: 1♣ 표기 · 숫자+T 잔여 0', '1♣로 시작해' in v.get('t', '') and len(v.get('bad', [])) == 0, v.get('bad'))
        pg.evaluate("()=>{ const d=window.__DP__; d.closeModal(); }")

        # ── 전 화면 스샷: 1024 ──
        pg.evaluate("""()=>{ const d=window.__DP__; const st=d.state(); st.deadlineIdx=1; st.debt=75; st.round=1; st.roundsTotal=3; st.coins=120; st.tickets=5; st.atm=30; st.phase='roundChoice'; st.spinsLeft=0; st.card=null; st.redRejected=1; st.callHistory=['n_jackpot2']; d.records().drawerKeys=[false,false,false,false]; d.renderAll();
            const r=d.room(); r.setAdaptive(false); r.setQuality(0); r.focus('overview'); r.jumpTo('overview'); r.pump(25,0.05); r.forceRender(); }""")
        time.sleep(0.5); shot(pg, f'{OUT}/overview_1024.png')
        for cam, name in [('slot', 'slot_zoom_1024'), ('atm', 'atm_zoom_1024'), ('shop', 'shop_zoom_1024'), ('phone', 'phone_zoom_1024'), ('drawer', 'drawer_zoom_1024'), ('tickets', 'tickets_zoom_1024'), ('posterL', 'posterL_zoom_1024'), ('posterR', 'posterR_zoom_1024'), ('door', 'door_zoom_1024')]:
            pg.evaluate("(c)=>{ const r=window.__DP__.room(); r.focus(c); r.jumpTo(c); r.pump(25,0.05); r.forceRender(); }", cam)
            time.sleep(0.4); shot(pg, f'{OUT}/{name}.png')

        # ── 레버 클로즈업 + 당김 스샷 ──
        pg.evaluate("""()=>{ const r=window.__DP__.room(); Object.assign(r.presets, {
            leverClose: { p: [-0.25, 1.46, -0.02], t: [-0.08, 1.46, -1.30], fov: 50 },
            leverFront: { p: [-0.25, 1.32, -0.05], t: [-0.10, 1.32, -1.30], fov: 45 } });
          r.focus('leverClose'); r.jumpTo('leverClose'); r.pump(25,0.05); r.forceRender(); }""")
        time.sleep(0.4); shot(pg, f'{OUT}/slot_lever_closeup_1024.png')
        # 실제 당김 애니메이션(실시간 rAF)이 idle 대비 +55°까지 가는지 관측
        v = pg.evaluate("""async ()=>{ const r=window.__DP__.room(); r.focus('leverFront'); r.jumpTo('leverFront'); r.pump(25, 0.05); r.forceRender();
            r.leverPull(); const t0=performance.now(); let best=0, maxAbs=0;
            while (performance.now()-t0 < 1600) { await new Promise(res=>requestAnimationFrame(res)); const s=r.leverState(); if (s.delta>best) best=s.delta; if (s.abs>maxAbs) maxAbs=s.abs; }
            return { best, maxAbs }; }""")
        ck('레버 당김 애니메이션: 실 rAF 로 idle 대비 당김(> 20°)·상한 55° 이내', v.get('best', 0) > 20 and v.get('best', 0) <= 55.05 and v.get('maxAbs', 0) <= 79.2, v)
        # 스샷용: 당김 최대(+55°) 자세로 고정해 캡처
        v = pg.evaluate("()=>{ const r=window.__DP__.room(); const p=r.leverPose(55); r.pump(1,0.01); r.forceRender(); return p; }")
        time.sleep(0.2); shot(pg, f'{OUT}/lever_pull_1024.png')
        ck('레버 당김 자세 고정(+55°) · idle 24.1° + 55° = 79.1°', abs(v.get('delta', 0) - 55) < 0.2 and abs(v.get('abs', 0) - 79.1) < 0.3, v)
        pg.evaluate("()=>{ const r=window.__DP__.room(); r.leverPose(0); r.forceRender(); }")
        time.sleep(0.3)
        pg.evaluate("()=>{ const r=window.__DP__.room(); r.focus('overview'); r.jumpTo('overview'); r.pump(30, 0.05); r.forceRender(); }")
        time.sleep(0.3)

        # ── 390×844 ──
        pg.set_viewport_size({'width': 390, 'height': 844}); time.sleep(0.7)
        pg.evaluate("()=>{ const d=window.__DP__; const st=d.state(); st.phase='roundChoice'; d.renderAll(); const r=d.room(); r.setAdaptive(false); r.setQuality(0); r.focus('overview'); r.jumpTo('overview'); r.pump(25,0.05); r.forceRender(); }")
        time.sleep(0.5); shot(pg, f'{OUT}/overview_390x844.png')
        pg.evaluate("()=>{ const r=window.__DP__.room(); r.focus('atm'); r.jumpTo('atm'); r.pump(25,0.05); r.forceRender(); }")
        time.sleep(0.45); shot(pg, f'{OUT}/atm_zoom_390x844.png')
        pg.evaluate("()=>{ const r=window.__DP__.room(); r.focus('shop'); r.jumpTo('shop'); r.pump(25,0.05); r.forceRender(); }")
        time.sleep(0.45); shot(pg, f'{OUT}/shop_zoom_390x844.png')

        # ── 844×390 ──
        pg.set_viewport_size({'width': 844, 'height': 390}); time.sleep(0.7)
        pg.evaluate("()=>{ const d=window.__DP__; const r=d.room(); r.setAdaptive(false); r.setQuality(0); r.focus('slot'); r.jumpTo('slot'); r.pump(25,0.05); r.forceRender(); }")
        time.sleep(0.45); shot(pg, f'{OUT}/slot_zoom_844x390.png')
        pg.evaluate("()=>{ const r=window.__DP__.room(); r.focus('atm'); r.jumpTo('atm'); r.pump(25,0.05); r.forceRender(); }")
        time.sleep(0.45); shot(pg, f'{OUT}/atm_zoom_844x390.png')

        # ── 성능/무결성 ──
        pg.set_viewport_size({'width': 1024, 'height': 768}); time.sleep(0.6)
        pg.evaluate("()=>{ const d=window.__DP__; const r=d.room(); r.setAdaptive(false); r.setQuality(0); r.focus('overview'); r.jumpTo('overview'); r.pump(20,0.05); r.forceRender(); }")
        time.sleep(0.6)
        a = pg.evaluate("()=>window.__DP__.room().renderInfo().renders")
        time.sleep(2.0)
        b2 = pg.evaluate("()=>window.__DP__.room().renderInfo().renders")
        ck('perf: 정지 2초 유휴 렌더 0회', a == b2, f'{a}->{b2}')
        pg.evaluate("()=>{ const d=window.__DP__; try { d.unlockAudio(); } catch(e) {} try { window.__DP__.bgm && window.__DP__.bgm.play && window.__DP__.bgm.play('home'); } catch(e) {} }")
        time.sleep(0.6)
        osc = pg.evaluate("()=>window.__oscCount || 0")
        ck('audio: createOscillator 0건', osc == 0, osc)
        lost = pg.evaluate("()=>({ lost: window.__DP__.room().dbg().lost, lostNow: window.__DP__.room().dbg().lostNow, wl: window.__ctxLostCount || 0 })")
        ck('webgl: 컨텍스트 손실 0건', lost.get('lost') == 0 and lost.get('lostNow') is False and lost.get('wl') == 0, lost)
        ck('전체 콘솔 에러 0', len(errs) == 0, '; '.join(errs[:3]))
        b.close()

    npass = sum(1 for r in results if r['ok']); nfail = len(results) - npass
    print(f'\n=== DEBT PIT v3.0.0 QA: {npass} PASS / {nfail} FAIL ===')
    json.dump({'pass': npass, 'fail': nfail, 'results': results}, open(RES, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    return 0 if nfail == 0 else 1


if __name__ == '__main__':
    sys.exit(main())
