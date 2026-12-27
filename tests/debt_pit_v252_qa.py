# DEBT PIT v2.5.2 QA — 원작 유물 32종 완전체(208종) + 아이콘 208/208 + M17 29종 + ATM 프레이밍 + Key Box 진행도 + ♣ 기호 + 최종 스윕
import os, sys, time, json, threading, http.server, socketserver, functools
sys.path.insert(0, '/workspace/.pylibs')
from playwright.sync_api import sync_playwright

ROOT = '/workspace/bluff-club'; DP = f'{ROOT}/debt-pit'; PORT = int(os.environ.get('PORT', '9473'))
OUT = '/workspace/tmp/dp253/v252_rerun'; os.makedirs(OUT, exist_ok=True)   # v3.0.0: 재통과 런 스샷은 임시 폴더로 (원본 debt-pit-v252 보존)
RES = f'{ROOT}/tests/results/debt_pit_v252_qa.json'
CHROME = '/workspace/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell'
ENV = dict(os.environ); ENV['LD_LIBRARY_PATH'] = '/workspace/.local/chrome-deps/usr/lib/x86_64-linux-gnu:' + ENV.get('LD_LIBRARY_PATH', '')
ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist',
        '--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required', '--disable-gpu-watchdog']

NEW32 = ['hand_jackpot_doll', 'yellow_paint', 'blue_paint', 'painkiller_bottle', 'fortune_cookie_foil', 'broken_calculator', 'wrinkled_nose',
         'eyeball_jar', 'black_lotus', 'fertilizer_sack', 'huge_mushroom', 'black_pit', 'vortex', 'underground_maw', 'hourglass', 'fruit_basket',
         'seven_sins_stone', 'pearl_necklace', 'clover_bell', 'rotten_pepper', 'crushed_pepper', 'gold_pepper', 'flip_cross', 'possessed_phone',
         'crystal_skull', 'evil_deal', 'chastity_belt', 'photo_book', 'ace_clubs', 'ace_spades', 'jimbo_doll', 'd20']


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
    ck('static: DP_VERSION 3.0.0', "DP_VERSION = '3.0.0'" in dataj)
    ck('static: index ?v=3.0.0 캐시버스트 전체', idx.count('?v=3.0.0') >= 10 and '?v=2.5.2' not in idx)
    ck('static: v3.0.0 import 쿼리', appj.count('?v=3.0.0') >= 8 and '?v=2.5.2' not in appj and '?v=2.5.2' not in r3)
    ck('static: 208종 표기 (index/app/credits)', '208종 유물' in idx and '208종 유물' in appj and '일반 192' in appj)
    ck('static: V252_CHARMS 32종 정의', 'export const V252_CHARMS' in dataj and all(f"id: '{i}'" in dataj for i in NEW32))
    ck('static: 신규 32종 전부 engine 훅 존재', all(k in eng for k in [
        'hand_jackpot_doll', 'yellow_paint', 'blue_paint', 'painkiller_bottle', 'fortune_cookie_foil', 'broken_calculator', 'wrinkled_nose', 'eyeball_jar',
        'black_lotus', 'fertilizer_sack', 'huge_mushroom', 'black_pit', 'vortex', 'underground_maw', 'hourglass', 'fruit_basket', 'seven_sins_stone',
        'pearl_necklace', 'clover_bell', 'rotten_pepper', 'crushed_pepper', 'gold_pepper', 'flip_cross', 'possessed_phone', 'crystal_skull', 'evil_deal',
        'chastity_belt', 'photo_book', 'ace_clubs', 'ace_spades', 'jimbo_doll', 'd20']))
    ck('static: M17 금지 29종(photo_book 포함)', "'photo_book'," in dataj.split('CARD_BANNED_CHARMS')[1][:1500] and '29종' in dataj.split('CARD_BANNED_CHARMS')[0][-1200:])
    ck('static: ATM 프리셋 v3.0.0 + 박스 간격', 'atm:      { p: [-0.60, 1.50, -0.10], t: [1.46, 1.50, -0.06], fov: 60 }' in r3 and 'bonusSize: [0.30, 0.352], ticketSize: [0.30, 0.30]' in r3 and 'keyBox: [1.435, 1.44, 0.90]' in r3)
    ck('static: Key Box 진행도 paintKeyBox', 'd.progress' in r3.split('function paintKeyBox')[1][:3000] and 'd.sub' in r3.split('function paintKeyBox')[1][:3000])
    ck('static: 구매 ♣ 기호 통일', "구매: ${off.price === 0 ? '무료' : tk(off.price)}" in appj and "o.price + 'T'" not in appj and "off.price + 'T'" not in appj)


def stage_engine(pg):
    js = r"""
    () => {
      const D = window.__DP__.data, E = window.__DP__.engine;
      const out = [];
      const push = (name, ok, info) => out.push([name, !!ok, info === undefined ? null : String(info).slice(0, 320)]);
      const mk = (mod) => { const rec = E.defaultRecords(); if (mod) mod(rec); return new E.Game(rec); };
      const give = (g, id, trait = null) => {
        const c = D.CHARM[id]; if (!c) throw new Error('no charm ' + id);
        const kind = c.kind || 'passive';
        if (kind === 'instant') g.applyInstantCharm(id, () => {});
        else { g.run.charms.push({ id, charge: (c.kind === 'button' ? (c.charges || 1) : 0), trait: trait || null, uses: 0 }); g.applyCharmOnAcquire(id, () => {}); }
      };
      const line3 = ['lemon', 'lemon', 'lemon', 'vault', 'diamond', 'diamond', 'diamond', 'clover', 'vault', 'clover', 'diamond', 'clover', 'clover', 'diamond', 'vault'];   // 정확히 레몬 LINE-3 하나만
      const cherry3 = ['cherry', 'cherry', 'cherry', 'lemon', 'clover', 'vault', 'lemon', 'diamond', 'lemon', 'diamond', 'lemon', 'clover', 'diamond', 'clover', 'clover'];   // 정확히 체리 LINE-3 하나만
      const diamond3 = ['diamond', 'diamond', 'diamond', 'vault', 'vault', 'clover', 'lemon', 'cherry', 'vault', 'clover', 'cherry', 'clover', 'clover', 'cherry', 'lemon'];   // 정확히 다이아 LINE-3 하나만
      const all = (s) => new Array(15).fill(s);
      const play = (g, grid, extra) => { g.force = Object.assign({ grid, six: 'none' }, extra || {}); return g.spin(); };
      const beginPlay = (g, spins = 10) => { const r = g.run; r.phase = 'playing'; r.spinsLeft = spins; r.roundSpinIndex = 0; r.roundsTotal = Math.max(r.roundsTotal, 3); r.round = 1; return r; };

      // ── 목록/도감/아이콘/rt ──
      try {
        push('목록: CHARMS 208 · SHOP 193(192+해골) · 금지 29', D.CHARMS.length === 208 && D.SHOP_CHARMS.length === 193 && D.CARD_BANNED_CHARMS.length === 29 && new Set(D.CARD_BANNED_CHARMS).size === 29, JSON.stringify([D.CHARMS.length, D.SHOP_CHARMS.length, D.CARD_BANNED_CHARMS.length]));
        const missing = __NEW32__.filter((id) => !D.CHARM[id]);
        push('목록: 신규 32종 id 전부 존재', missing.length === 0, missing.join(','));
        const badRt = __NEW32__.filter((id) => !(Number.isInteger(D.CHARM[id].rt) && D.CHARM[id].rt >= 0 && D.CHARM[id].rt <= 6));
        push('목록: 신규 32종 상점 7단계 rt (0..6)', badRt.length === 0, badRt.join(','));
        const rts = __NEW32__.map((id) => D.CHARM[id].rt);
        push('목록: 신규 rt 분포 다양(≥4단계)', new Set(rts).size >= 4, JSON.stringify(rts));
        const inPool = __NEW32__.filter((id) => !D.SHOP_CHARMS.some((c) => c.id === id));
        push('목록: 신규 32종 전부 상점 풀 포함', inPool.length === 0, inPool.join(','));
      } catch (e) { push('목록 EXC', false, e.message); }

      // ── M17 29종 ──
      try {
        const B = D.CARD_BANNED_CHARMS;
        const g = mk((rec) => { rec.cards = { M17: { owned: true, golden: false, rainbow: false } }; }); g.newRun('M17');
        const poolIds = new Set(g.shopPool().map((c) => c.id));
        let bad = 0; for (let i = 0; i < 80; i++) { g.refreshShop(true, { silent: true }); for (const o of g.run.shopOffers) if (B.includes(o.id)) bad++; }
        push('M17: 금지 29종 상점 풀 제외 + 80회 리롤 0회 (photo_book 포함)', B.length === 29 && B.includes('photo_book') && B.every((id) => !poolIds.has(id)) && bad === 0, 'bad=' + bad);
        push('M17: desc 29종 갱신', D.MEMORY_CARD.M17.desc.includes('29종') && D.MEMORY_CARD.M17.desc.includes('사진 앨범'), D.MEMORY_CARD.M17.desc);
      } catch (e) { push('M17 EXC', false, e.message); }

      // ── 1. hand_jackpot_doll ──
      try {
        const g = mk(); g.newRun(); const r = g.run; r.coins = 100; r.tickets = 10;
        give(g, 'hand_jackpot_doll');
        const gone = !r.charms.some((c) => c.id === 'hand_jackpot_doll') && r.jackpotNextRound === 1;
        const sr = g.startRound('most');
        const pend = r.jackpotPending === 1;
        const res = play(g, null, { luckSym: 'lemon' });
        const jack = res.hits.some((h) => h.id === 'jackpot') && res.forcedShape === 'wheel';
        push('#9 손바닥 잭팟 인형 — 예약 후 폐기 → 다음 라운드 잭팟 확정', gone && pend && jack && sr.ok, JSON.stringify({ gone, pend, jack, up: sr.upfront }));
      } catch (e) { push('#9 hand_jackpot_doll EXC', false, e.message); }

      // ── 2/3. yellow_paint / blue_paint ──
      try {
        const g = mk(); g.newRun(); const r = beginPlay(g); give(g, 'yellow_paint');
        const idx = r.charms.findIndex((c) => c.id === 'yellow_paint');
        const u = g.useButtonCharm(idx);
        const res = play(g, line3);   // lemon(line3) = 노란 심볼
        const res2 = play(g, cherry3); // cherry = 노랗지 않음 → 추가 발동 없음
        push('#26 노란 물감 통 — 노란 심볼 패턴 1회 추가 발동 (레몬 O · 체리 X)', u.ok !== false && u.text && r.paintYellowRound === 1 && res.hits.length === 2 && res.total === 4 && res2.hits.length === 1 && res2.total === 2 && r.charms[idx].charge === 0, JSON.stringify({ u, h1: res.hits.length, t1: res.total, h2: res2.hits.length, t2: res2.total, charge: r.charms[idx].charge }));

        const g2 = mk(); g2.newRun(); const r2 = beginPlay(g2); give(g2, 'blue_paint');
        const idx2 = r2.charms.findIndex((c) => c.id === 'blue_paint');
        const u2 = g2.useButtonCharm(idx2);
        const b1 = play(g2, cherry3);   // cherry = 노랗지 않은 심볼
        const b2 = play(g2, line3);     // lemon = 노란 심볼 → 추가 발동 없음
        push('#27 파란 물감 통 — 노랗지 않은 심볼 패턴 1회 추가 발동 (체리 O · 레몬 X)', u2.ok !== false && r2.paintBlueRound === 1 && b1.hits.length === 2 && b1.total === 4 && b2.hits.length === 1 && b2.total === 2, JSON.stringify({ u2, h1: b1.hits.length, t1: b1.total, h2: b2.hits.length, t2: b2.total }));
      } catch (e) { push('#26/27 물감 통 EXC', false, e.message); }

      // ── 4. painkiller_bottle ──
      try {
        const g = mk(); g.newRun(); const r = beginPlay(g); give(g, 'painkiller_bottle');
        const res = play(g, cherry3);
        push('#28 진통제 병 — 단독 1패턴 심볼을 가장 값비싼 심볼(7)로 변환', res.hits.length === 1 && res.hits[0].symbol === 'seven' && res.hits[0].kr === '라인 3' && res.total === 7 && res.triggers.some((t) => t.charm === 'painkiller_bottle'), JSON.stringify({ hits: res.hits.map((h) => [h.id, h.symbol, h.score]), total: res.total }));
      } catch (e) { push('#28 painkiller_bottle EXC', false, e.message); }

      // ── 5. fortune_cookie_foil ──
      try {
        const g = mk(); g.newRun(); const r = g.run; give(g, 'fortune_cookie_foil');
        const offs = r.shopOffers;
        const isLuck = (id) => { const c = D.CHARM[id]; return ((c.tags || []).includes('행운') || /Luck/i.test(c.desc || '')) && id !== 'fortune_cookie_foil' && id !== 'gold_lighter'; };
        push('#33 은박 포춘 쿠키 — 상점을 Luck 관련 유물로 리롤(4칸)', offs.length === 4 && offs.every((o) => isLuck(o.id)), JSON.stringify(offs.map((o) => o.id)));
      } catch (e) { push('#33 fortune_cookie_foil EXC', false, e.message); }

      // ── 6. broken_calculator ──
      try {
        const g = mk(); g.newRun(); const r = beginPlay(g, 999); give(g, 'broken_calculator');
        let dbl = 0; const N = 300;
        for (let i = 0; i < N; i++) { r.phase = 'playing'; r.spinsLeft = 5; const res = play(g, cherry3); if (res.hits.length === 2) dbl++; }
        const pct = dbl / N;
        push('#36 깨진 계산기 — 무작위 35% 이번 스핀 패턴 1회 추가 발동', pct > 0.22 && pct < 0.48, pct.toFixed(3));
      } catch (e) { push('#36 broken_calculator EXC', false, e.message); }

      // ── 7. wrinkled_nose ──
      try {
        const g = mk(); g.newRun(); const r = beginPlay(g, 20); give(g, 'wrinkled_nose');
        play(g, line3); play(g, line3); const mid = r.noseStreak;
        play(g, line3);
        const pend = r.nosePending === true;
        const res = play(g, null, { luckSym: 'clover' });
        const forced = res.hits.some((h) => h.id === 'mtn' || h.id === 'valley') && (res.forcedShape === 'nose');
        push('#39 찡그린 코 — 5칸 이상 패턴 없이 3스핀 연속 → 다음 스핀 천상/지상 확정', mid === 2 && pend && forced, JSON.stringify({ mid, pend, forced, hits: res.hits.map((h) => h.id) }));
      } catch (e) { push('#39 wrinkled_nose EXC', false, e.message); }

      // ── 8. eyeball_jar ──
      try {
        const g = mk(); g.newRun(); const r = beginPlay(g, 20); give(g, 'eyeball_jar');
        play(g, diamond3); play(g, diamond3); const s2 = r.gemStreak;
        play(g, diamond3);
        const pend = r.eyePending === true;
        const res = play(g, null, { luckSym: 'bell' });
        const forced = res.hits.some((h) => h.id === 'eye') && res.forcedShape === 'eyeball';
        push('#40 눈알 유리병 — 다이아·금고·7 3스핀 연속 득점 → 다음 스핀 EYE 확정', s2 === 2 && pend && forced, JSON.stringify({ s2, pend, forced, hits: res.hits.map((h) => h.id) }));
      } catch (e) { push('#40 eyeball_jar EXC', false, e.message); }

      // ── 9. black_lotus ──
      try {
        const g = mk(); g.newRun(); const r = g.run;
        give(g, 'spare_lever');
        const before = g.symMultEff();
        give(g, 'black_lotus');
        const after = g.symMultEff();
        // 검은 연꽃(3) + 예비 레버(4) = +7 → before(1) + 7 = 8
        push('#44 검은 연꽃 — 심볼 배수 +X (X = 테이블 유물 재판매가 총합)', before === 1 && after === 8, JSON.stringify({ before, after }));
      } catch (e) { push('#44 black_lotus EXC', false, e.message); }

      // ── 10. fertilizer_sack ──
      try {
        const g = mk(); g.newRun(); const r = beginPlay(g, 5); r.roundsTotal = 20; give(g, 'spare_lever'); give(g, 'fertilizer_sack');
        const sv0 = g.sellValue(r.charms.find((c) => c.id === 'spare_lever'));
        g.endRound(); r.phase = 'playing'; r.spinsLeft = 1; g.endRound();
        const sv1 = g.sellValue(r.charms.find((c) => c.id === 'spare_lever'));
        push('#66 비료 자루 — 라운드 종료마다 재판매가 +1', sv0 === 4 && r.charmResellBonus === 2 && sv1 === 6, JSON.stringify({ sv0, sv1, bonus: r.charmResellBonus }));
      } catch (e) { push('#66 fertilizer_sack EXC', false, e.message); }

      // ── 11. huge_mushroom ──
      try {
        const g = mk(); g.newRun(); const r = beginPlay(g, 5); give(g, 'huge_mushroom'); give(g, 'second_verse');
        r.retriggerAll = 2;   // 4 base (full5×3 + jackpot) × (1 + 2 retrig + 1 second_verse) = 16 ≥ 15
        const res = play(g, all('lemon'));
        const set = r.deadlineSymValMul === 2 && res.triggers.some((t) => t.charm === 'huge_mushroom');
        const res2 = play(g, line3);
        const doubled = res2.hits.length >= 1 && res2.hits.every((h) => h.sv === 4) && res2.total === res2.hits.length * 4;   // lemon 2 × dlm 2 = 4 (retriggerAll 2 유지)
        const g2 = mk(); g2.newRun(); const r2 = g2.run; r2.deadlineSymValMul = 2; g2.advanceDeadline(2);
        push('#69 거대 버섯 — 한 스핀 15패턴 이상 → 이번 데드라인까지 모든 심볼값 ×2', res.hits.length >= 15 && set && doubled && r2.deadlineSymValMul === 1, JSON.stringify({ n: res.hits.length, set, doubled, sv: res2.hits[0] && res2.hits[0].sv }));
      } catch (e) { push('#69 huge_mushroom EXC', false, e.message); }

      // ── 12. black_pit ──
      try {
        const g = mk(); g.newRun(); const r = g.run; r.tickets = 10; r.phase = 'roundChoice';
        give(g, 'black_pit');
        r.shopOffers = [{ id: 'coupon_scissors', price: 1, sold: false, trait: null }, { id: 'coupon_scissors', price: 1, sold: false, trait: null }];
        g.buyCharm(0);
        const sealed = r.blackPitSealed === 'coupon_scissors' && r.tickets === 9;
        g.buyCharm(1);   // 이미 1개 봉인 중 → 두 번째는 즉시 발동
        const second = r.blackPitSealed === 'coupon_scissors' && r.tickets === 12;
        g.discardCharm('black_pit', () => {});
        const released = r.blackPitSealed === null && r.tickets === 16 && !g.has('black_pit');
        push('#70 검은 구덩이 — 슬롯 0 구매 봉인(동시 1) · 폐기 시 해제+즉시 발동', sealed && second && released, JSON.stringify({ sealed, second, released, t: r.tickets }));
      } catch (e) { push('#70 black_pit EXC', false, e.message); }

      // ── 13. vortex ──
      try {
        const g = mk(); g.newRun(); const r = g.run;
        give(g, 'vortex'); give(g, 'spare_lever');
        const sv = g.sellValue(r.charms.find((c) => c.id === 'spare_lever'));
        g.discardCharm('spare_lever', () => {});
        const sealed = r.vortexSealed && r.vortexSealed.id === 'spare_lever' && !g.has('spare_lever');
        g.discardCharm('vortex', () => {});
        const back = g.has('spare_lever') && r.vortexSealed === null && !g.has('vortex');
        push('#71 소용돌이 — 폐기 유물 봉인 · 소용돌이 폐기 시 되살려 즉시 장착', sealed && back && sv === 4, JSON.stringify({ sealed, back, sv }));
      } catch (e) { push('#71 vortex EXC', false, e.message); }

      // ── 14. underground_maw ──
      try {
        const g = mk(); g.newRun(); const r = g.run; give(g, 'underground_maw');
        r.deadlineIdx = 2; r.phase = 'phone'; r.pendingCall = 'normal'; r.callOptions = ['n_ticket5']; r.tickets = 0;
        const cc = g.chooseCall('n_ticket5');
        const sealed = r.mawSealed === 'n_ticket5' && r.tickets === 0 && cc.type === 'callChosen';
        g.discardCharm('underground_maw', () => {});
        const fired = r.mawSealed === null && r.tickets === 5;
        push('#72 지하 아가리 — 전화 능력 봉인 · 폐기 시 해제+1회 재발동', sealed && fired, JSON.stringify({ sealed, fired, t: r.tickets }));
      } catch (e) { push('#72 underground_maw EXC', false, e.message); }

      // ── 15. hourglass ──
      try {
        const g = mk(); g.newRun(); const r = g.run;
        const s0 = r.slots; give(g, 'hourglass'); const s1 = r.slots;
        const sm0 = r.symMult, pm0 = r.patMult;
        r.phase = 'roundChoice'; r.roundsTotal = 3; r.round = 1; r.coins = r.debt + 50; r.atm = 0; g.payDebtNow();
        const a1 = r.symMult === sm0 + 1 && r.patMult === pm0;
        r.roundsTotal = 3; r.round = 1; r.coins = r.debt + 50; r.atm = 0; g.payDebtNow();
        const a2 = r.symMult === sm0 + 1 && r.patMult === pm0 + 1;
        g.discardCharm('hourglass', () => {});
        push('#76 모래시계 — 슬롯 -1 · 데드라인 종료마다 심볼/패턴 배수 번갈아 +1', s0 === 7 && s1 === 6 && a1 && a2 && r.slots === 7, JSON.stringify({ s0, s1, a1, a2, slots: r.slots }));
      } catch (e) { push('#76 hourglass EXC', false, e.message); }

      // ── 16. fruit_basket ──
      try {
        const g = mk(); g.newRun(); const r = beginPlay(g, 10); r.roundsTotal = 20; give(g, 'fruit_basket');
        const res = play(g, cherry3);
        const retrig = res.hits.length === 2 && res.triggers.some((t) => t.charm === 'fruit_basket');
        let rounds = 0;
        for (let i = 0; i < 10; i++) { r.phase = 'playing'; r.spinsLeft = 1; g.endRound(); rounds++; if (!g.has('fruit_basket')) break; }
        push('#77 과일 바구니 — 과일 패턴 1회 추가 발동 · 10라운드 후 폐기', retrig && rounds === 10 && !g.has('fruit_basket'), JSON.stringify({ retrig, rounds, has: g.has('fruit_basket') }));
      } catch (e) { push('#77 fruit_basket EXC', false, e.message); }

      // ── 17. seven_sins_stone ──
      try {
        const g = mk(); g.newRun(); const r = beginPlay(g, 10); give(g, 'seven_sins_stone');
        const grid = ['seven', 'seven', 'seven', 'seven', 'seven', 'seven', 'seven', 'cherry', 'clover', 'cherry', 'clover', 'cherry', 'clover', 'cherry', 'clover'];
        const res = play(g, grid);
        push('#78 일곱 악마 조약돌 — 7이 7개 → 전부 황금 7 변환(기본값 성장)', res.mods.golden.includes('seven') && r.symVal.seven === 14 && res.triggers.some((t) => t.charm === 'seven_sins_stone'), JSON.stringify({ golden: res.mods.golden, seven: r.symVal.seven }));
      } catch (e) { push('#78 seven_sins_stone EXC', false, e.message); }

      // ── 18. pearl_necklace ──
      try {
        const g = mk(); g.newRun(); const r = beginPlay(g, 10); give(g, 'pearl_necklace');
        const res = play(g, diamond3);
        const scores = res.hits.map((h) => h.score);
        push('#79 진주 목걸이 — 다이아/금고 단독 1패턴 2회 추가 발동 · 마지막 2배', res.hits.length === 3 && scores[0] === 5 && scores[1] === 5 && scores[2] === 10 && res.total === 20, JSON.stringify({ scores, total: res.total }));
      } catch (e) { push('#79 pearl_necklace EXC', false, e.message); }

      // ── 19. clover_bell ──
      try {
        const g = mk(); g.newRun(); const r = beginPlay(g, 10); give(g, 'clover_bell');
        const fr0 = r.freeRestocks || 0;
        const grid = ['clover', 'clover', 'clover', 'vault', 'vault', 'clover', 'vault', 'vault', 'clover', 'diamond', 'cherry', 'cherry', 'bell', 'bell', 'bell'];   // 클로버 LINE-3 + 종 LINE-3
        const res = play(g, grid);
        push('#80 클로버 풍경 종 — 클로버·종 동시 득점 → 무료 리롤 +3', res.hits.some((h) => h.symbol === 'clover') && res.hits.some((h) => h.symbol === 'bell') && (r.freeRestocks || 0) === fr0 + 3 && res.triggers.some((t) => t.charm === 'clover_bell'), JSON.stringify({ hits: res.hits.map((h) => [h.id, h.symbol]), fr: r.freeRestocks }));
      } catch (e) { push('#80 clover_bell EXC', false, e.message); }

      // ── 20. rotten_pepper ──
      try {
        const g = mk(); g.newRun(); const r = beginPlay(g, 999); r.deadlineIdx = 3; give(g, 'rotten_pepper');
        r.phase = 'playing'; r.spinsLeft = 5; const resA = play(g, all('lemon'));
        const acc = r.pepperRotten === 3;
        let trigV = null;
        for (let i = 0; i < 80 && trigV === null; i++) { r.phase = 'playing'; r.spinsLeft = 5; const res = play(g, all('lemon')); const ll = (res.luckLog || []).find((x) => x.k === '썩은 후추'); if (ll) trigV = ll.v; }
        push('#83 썩은 후추 — 3패턴 이상마다 +3 누적 · 10% 발동 Luck +누적', acc && resA.hits.length >= 3 && trigV !== null && trigV >= 9, JSON.stringify({ acc, trigV, hits: resA.hits.length }));
      } catch (e) { push('#83 rotten_pepper EXC', false, e.message); }

      // ── 21. crushed_pepper ──
      try {
        const g = mk(); g.newRun(); const r = beginPlay(g, 999); r.deadlineIdx = 3; r.coins = 10000; give(g, 'crushed_pepper');
        for (let i = 0; i < 5; i++) g.refreshShop(true, { silent: false });
        const acc = r.pepperCrushed === 10;
        let trigV = null;
        for (let i = 0; i < 100 && trigV === null; i++) { r.phase = 'playing'; r.spinsLeft = 5; const res = play(g, all('lemon')); const ll = (res.luckLog || []).find((x) => x.k === '빻은 후추'); if (ll) trigV = ll.v; }
        push('#84 빻은 후추 — 리롤 1회당 +2 누적 · 10% 발동 Luck +누적', acc && trigV === 10, JSON.stringify({ acc, trigV }));
      } catch (e) { push('#84 crushed_pepper EXC', false, e.message); }

      // ── 22. gold_pepper ──
      try {
        const g = mk(); g.newRun(); const r = beginPlay(g, 999); give(g, 'gold_pepper');
        r.deadlineIdx = 2; r.lastSkipped = 2; g.advanceDeadline(3); r.phase = 'playing'; r.spinsLeft = 5; r.deadlineIdx = 3;
        const val = r.pepperGold;
        let trigV = null;
        for (let i = 0; i < 80 && trigV === null; i++) { r.phase = 'playing'; r.spinsLeft = 5; const res = play(g, all('lemon')); const ll = (res.luckLog || []).find((x) => x.k === '금박 후추'); if (ll) trigV = ll.v; }
        push('#85 금박 후추 — 지난 데드라인 스킵 라운드당 +4 누적 · 15% 발동 Luck +누적', val === 8 && trigV === 8, JSON.stringify({ val, trigV }));
      } catch (e) { push('#85 gold_pepper EXC', false, e.message); }

      // ── 23. flip_cross ──
      try {
        const g = mk(); g.newRun(); const r = beginPlay(g, 10); r.deadlineIdx = 3; give(g, 'flip_cross');
        const pm0 = g.patMultEff(); const c0 = g.curseChance();
        const idx = r.charms.findIndex((c) => c.id === 'flip_cross');
        const u1 = g.useButtonCharm(idx);   // 앞면 → 뒷면
        const down = r.crossDown === true && g.curseChance() === c0 + 3;
        r.charms[idx].charge = 1;
        const u2 = g.useButtonCharm(idx);   // 뒷면 → 앞면 (+1)
        const up = r.crossDown === false && r.crossBonus === 1 && g.patMultEff() === pm0 + 1;
        r.charms[idx].charge = 1;
        const u3 = g.useButtonCharm(idx);   // 다시 뒷면
        r.charms[idx].charge = 1;
        const u4 = g.useButtonCharm(idx);   // 다시 앞면 (+1)
        push('#90 뒤집히는 십자가 — 뒷면 666 +3%p · 앞면 패턴 배수 +1 성장', u1.ok !== false && down && u2.ok !== false && up && u3.ok !== false && u4.ok !== false && r.crossBonus === 2, JSON.stringify({ down, up, bonus: r.crossBonus, c0, c1: g.curseChance() }));
      } catch (e) { push('#90 flip_cross EXC', false, e.message); }

      // ── 24. possessed_phone ──
      try {
        const g = mk(); g.newRun(); const r = beginPlay(g, 10); r.deadlineIdx = 2; give(g, 'possessed_phone');
        const idx = r.charms.findIndex((c) => c.id === 'possessed_phone');
        const early = g.useButtonCharm(idx);
        r.deadlineIdx = 3;
        const u = g.useButtonCharm(idx);
        const pend = r.sixPending === 1;
        r.phase = 'playing'; r.spinsLeft = 3; g.force = { grid: all('lemon') };
        const res = g.spin();
        push('#94 씌인 휴대폰 — D3부터 다음 스핀 666 확정 적립', early.error === 'TOO_EARLY' && u.ok !== false && pend && res.curseRolled === true && !!res.curse && r.sixPending === 0 && res.triggers.some((t) => t.charm === 'possessed_phone'), JSON.stringify({ early, u, pend, cr: res.curseRolled, curse: !!res.curse, sp: r.sixPending }));
      } catch (e) { push('#94 possessed_phone EXC', false, e.message); }

      // ── 25. crystal_skull ──
      try {
        const g = mk(); g.newRun(); const r = beginPlay(g, 10); r.deadlineIdx = 3; give(g, 'crystal_skull');
        r.phase = 'playing'; r.spinsLeft = 5;
        const res1 = play(g, all('lemon'), { curse: true });
        const mul = r.roundGemMul === 3;
        r.phase = 'playing'; r.spinsLeft = 5;
        const res2 = play(g, diamond3);
        push('#97 수정 해골 — 666 목격 → 이번 라운드까지 다이아·금고·7 값 ×3', mul && res1.curseRolled && res2.hits.length === 1 && res2.hits[0].sv === 15 && res2.total === 15, JSON.stringify({ mul, sv: res2.hits[0] && res2.hits[0].sv, total: res2.total }));
      } catch (e) { push('#97 crystal_skull EXC', false, e.message); }

      // ── 26. evil_deal ──
      try {
        const g = mk(); g.newRun(); const r = g.run; r.deadlineIdx = 3; r.debt = g.debtFor(3);
        const sm0 = g.symMultEff(), pm0 = g.patMultEff(), ir0 = g.effInterestRate(), cc0 = g.curseChance();
        give(g, 'evil_deal');
        const dbl = g.symMultEff() === sm0 * 2 && g.patMultEff() === pm0 * 2 && g.effInterestRate() === ir0 * 2 && g.curseChance() === cc0 * 2;
        const fr0 = r.freeRestocks || 0; g.advanceDeadline(4);
        const fr = r.freeRestocks === fr0 + 2;
        // 라운드 완료 티켓 ×2
        r.phase = 'playing'; r.round = 1; r.roundsTotal = 5; r.roundTickets = 1; const t0 = r.tickets; r.phase = 'playing'; g.endRound();
        const rt = r.tickets === t0 + 2;
        // 데드라인 조기 납부 보너스 ×2 (남은 라운드 4 × 4 × 2 = 32)
        r.round = 1; r.roundsTotal = 5; r.coins = r.debt + 100; r.atm = 0; const t1 = r.tickets; const out = g.payDebtNow();
        const dt = out.skipped === 5 && out.ticketsBonus === 40 && r.tickets === t1 + 40;
        push('#98 악마의 계약서 — 666 ×2 ↔ 배수·이자·티켓 ×2 · 무료 리롤 +2', dbl && fr && rt && dt && D.CHARM.evil_deal.price === 50, JSON.stringify({ dbl, fr, rt, dt, skipped: out.skipped, bonus: out.ticketsBonus }));
      } catch (e) { push('#98 evil_deal EXC', false, e.message); }

      // ── 27. chastity_belt ──
      try {
        const g = mk(); g.newRun(); const r = g.run; give(g, 'chastity_belt');
        r.redRejected = 0; const p0 = g.patMultEff();
        r.redRejected = 2; const p2 = g.patMultEff();
        r.redRejected = 3; const p3 = g.patMultEff();
        push('#99 굳은 서약 띠 — 붉은 전화 미선택 횟수만큼 패턴 배수 +1 (최대 +3)', p0 === 1 && p2 === 3 && p3 === 4, JSON.stringify({ p0, p2, p3 }));
      } catch (e) { push('#99 chastity_belt EXC', false, e.message); }

      // ── 28. photo_book ──
      try {
        const g = mk(); g.newRun(); const r = g.run; give(g, 'photo_book');
        const offs = r.shopOffers;
        push('#100 사진 앨범 — 상점을 심볼 사진(snap_*) 유물로 리롤(4칸)', offs.length === 4 && offs.every((o) => o.id.startsWith('snap_')) && new Set(offs.map((o) => o.id)).size === 4, JSON.stringify(offs.map((o) => o.id)));
      } catch (e) { push('#100 photo_book EXC', false, e.message); }

      // ── 29. ace_clubs ──
      try {
        const g = mk(); g.newRun(); const r = g.run; r.phase = 'roundChoice'; r.tickets = 10; give(g, 'ace_clubs');
        r.shopOffers = [{ id: 'spare_lever', price: 2, sold: false, trait: null }, { id: 'spare_lever', price: 2, sold: false, trait: null }, { id: 'spare_lever', price: 1, sold: false, trait: null }];
        g.buyCharm(0); const a = r.symVal.clover === 3;
        g.buyCharm(1); const b = r.symVal.clover === 6 && r.symVal.bell === 6 && r.aceClubsAcc === 1;
        g.buyCharm(2); const c = r.symVal.clover === 6 && r.aceClubsAcc === 2;
        push('#139 클로버 카드 — 상점에서 티켓 3장 쓸 때마다 클로버·종 기본값만큼 성장', a && b && c, JSON.stringify({ a, b, c, clover: r.symVal.clover, bell: r.symVal.bell, acc: r.aceClubsAcc }));
      } catch (e) { push('#139 ace_clubs EXC', false, e.message); }

      // ── 30. ace_spades ──
      try {
        const g = mk(); g.newRun(); const r = beginPlay(g, 10); give(g, 'ace_spades'); give(g, 'last_tram_bell');
        r.aceSpadesAcc = 6; r.spinsLeft = 1;
        const res = play(g, cherry3);
        push('#141 스페이드 카드 — 라운드 유물 7회 발동마다 7 기본값만큼(+7) 성장', r.symVal.seven === 14 && r.aceSpadesAcc === 0 && res.triggers.some((t) => t.charm === 'ace_spades'), JSON.stringify({ seven: r.symVal.seven, acc: r.aceSpadesAcc, trig: r.triggersThisSpin }));
      } catch (e) { push('#141 ace_spades EXC', false, e.message); }

      // ── 31. jimbo_doll ──
      try {
        const g = mk(); g.newRun(); const r = beginPlay(g, 10); give(g, 'jimbo_doll');
        const j = r.jimbo;
        const okShape = !!j && typeof j.down === 'string' && Array.isArray(j.ups) && j.ups.length === 2 && j.ups[0] !== j.ups[1] && g.jimboText(j).length > 10;
        // 여러 번 굴려 다양성 확인
        const downs = new Set(), upsSeen = new Set();
        for (let i = 0; i < 40; i++) { const gg = mk(); gg.newRun(); give(gg, 'jimbo_doll'); const jj = gg.run.jimbo; downs.add(jj.down); jj.ups.forEach((u) => upsSeen.add(u)); }
        const adjOk = (() => { const gg = mk(); gg.newRun(); const rr = beginPlay(gg, 10); give(gg, 'jimbo_doll'); const jj = rr.jimbo; rr.phase = 'roundChoice'; rr.coins = 100; const sr = gg.startRound('most'); const expect = Math.max(1, 7 + (rr.jimboSpinAdj || 0)); return sr.spins === expect; })();
        ggDiscard: {
          const w0 = r.symWeightBonus.lemon || 0;
          const adj0 = r.jimboSpinAdj || 0;
          g.discardCharm('jimbo_doll', () => {});
        }
        const cleared = r.jimbo === null && r.jimboSpinAdj === 0 && Math.abs((r.symWeightBonus.lemon || 0) - 0) < 1e-9;
        push('#142 수상한 꼬마 인형 — 단점 1 + 장점 2 무작위 · 스핀 수 보정 · 폐기 시 원복', okShape && downs.size >= 4 && upsSeen.size >= 6 && adjOk && cleared, JSON.stringify({ down: j && j.down, ups: j && j.ups, dn: downs.size, un: upsSeen.size, adjOk, cleared }));
      } catch (e) { push('#142 jimbo_doll EXC', false, e.message); }

      // ── 32. d20 ──
      try {
        const g = mk((rec) => { rec.drawerKeys = [true, true, false, false]; }); g.newRun(); const r = beginPlay(g, 10); r.roundsTotal = 5; give(g, 'd20');
        r.drawers[0][0] = { id: 'spare_lever', charge: 0, trait: null, uses: 0 };
        r.drawers[1][0] = { id: 'bent_pass', charge: 0, trait: null, uses: 0 };
        g.endRound();
        const d0 = r.drawers[0][0], d1 = r.drawers[1][0];
        push('#145 이십면체 주사위 — 라운드 종료마다 서랍 유물을 새 무작위 유물로 교체', !!D.CHARM[d0.id] && !!D.CHARM[d1.id] && (d0.id !== 'spare_lever' || d1.id !== 'bent_pass'), JSON.stringify({ d0: d0.id, d1: d1.id }));
      } catch (e) { push('#145 d20 EXC', false, e.message); }

      // ── 기존 P0/P1 회귀 (핵심만) ──
      try {
        const g = mk(); g.newRun(); const r = g.run;
        push('regress: 시작값 13/2/30/75', r.coins === 13 && r.tickets === 2 && r.atm === 30 && r.debt === 75, JSON.stringify([r.coins, r.tickets, r.atm, r.debt]));
        push('regress: remainingRounds D7 R1=3', E.remainingRounds({ roundsTotal: 3, round: 1 }) === 3 && E.remainingRounds({ roundsTotal: 3, round: 4 }) === 0);
        // P0-4
        r.coins = 0; r.spinsLeft = 3; r.phase = 'playing'; const fr1 = g.useFreeSpin();
        push('regress P0-4: playing 중 useFreeSpin 차단', fr1.error === 'PHASE');
        // P0-5
        const g4 = mk((rec) => { rec.cards = { M04: { owned: true, golden: false, rainbow: false } }; }); g4.newRun('M04'); const s4 = g4.startRound('most');
        push('regress P0-5: M04 21스핀', s4.ok && s4.base === 21 && s4.spins === 21 && s4.tickets === 3);
        // P1-2 decisionTone
        const gd = mk(); gd.newRun(); const rd = gd.run; rd.deadlineIdx = 4; rd.deadlineHad666 = true; rd.lastRoundHad666 = false; rd.roundHas666 = false; rd.lastRoundHad999 = false; rd.roundHas999 = false;
        const n1 = gd.decisionTone() === 'normal'; rd.lastRoundHad666 = true; const n2 = gd.decisionTone() === 'red';
        push('regress P1-2: 붉은 전화 직전 라운드 기준', n1 && n2, n1 + '/' + n2);
        // P1-5 skipCall
        const gs = mk(); gs.newRun(); const rs = gs.run; rs.deadlineIdx = 3; rs.pendingCall = 'red'; rs.callOptions = ['r_ticket2']; rs.phase = 'phone'; rs.callViewed = true;
        const sk = gs.skipCall(); push('regress P1-5: 본 붉은 전화 무시 redRejected +1', sk.redRejected === 1 && rs.redRejected === 1);
        // P1-7 Help! 10종
        const gh = mk(); gh.newRun(); const rh = gh.run; const got = {};
        for (let i = 0; i < 60; i++) { gh.applyCall('w_help'); const last = rh.charms[rh.charms.length - 1]; got[last.id] = (got[last.id] || 0) + 1; }
        push('regress P1-7: Help! 원작 10종 · white_candle 0', !got.white_candle && Object.keys(got).length === 10 && Object.keys(got).every((id) => D.ORIGINAL_SACRED_IDS.includes(id)));
        // P1-13 해골 각인
        const gk = mk((rec) => { rec.drawerKeys = [true, false, false, false]; rec.cards = { M19: { owned: true, golden: false, rainbow: false } }; }); gk.newRun('M19'); const rk = gk.run;
        let st = 0, ss = 0; for (let i = 0; i < 300 && ss < 5; i++) { gk.refreshShop(true, { silent: true, forced: true }); for (const o of rk.shopOffers) if (o.id === 'skull') { ss++; if (o.trait) st++; } }
        push('regress P1-13: 상점 해골 각인 가능', st > 0, ss + '/' + st);
        // P0-3 key offer
        const gc = mk((rec) => { rec.drawerKeys = [true, true, true, true]; }); gc.newRun(); const rc = gc.run;
        D.CORPSE_IDS.forEach((id) => rc.charms.push({ id, charge: 0, trait: null, uses: 0 }));
        rc.deadlineIdx = 8; rc.round = 3; rc.coins = rc.debt * 2; rc.atm = 0; gc.payDebtNow();
        push('regress P0-3: 시체 5종 장착 → keyOfferAt = max(8, D+3)', rc.keyOfferAt === 11, rc.keyOfferAt);
      } catch (e) { push('regress EXC', false, e.message); }
      return out;
    }
    """.replace('__NEW32__', json.dumps(NEW32))
    res = pg.evaluate(js)
    for name, ok, info in res:
        ck(name, ok, info)


def main():
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=CHROME, args=ARGS, env=ENV, headless=True)
        ctx = b.new_context(viewport={'width': 1024, 'height': 768})
        pg = ctx.new_page(); pg.set_default_timeout(60000)
        # createOscillator 카운터 + WebGL 컨텍스트 손실 카운터 (init script)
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

        # 아이콘 208/208 (동적 import)
        ic = pg.evaluate("async()=>{ try { const m = await import('./js/icons.js?v=3.0.0'); return m.iconStats(); } catch(e) { return { err: String(e) }; } }")
        ck('아이콘: 208종 전부 고유 도트 아이콘 (208/208)', ic.get('total') == 208 and ic.get('unique') == 208, ic)

        pg.evaluate("""()=>{ const d=window.__DP__; d.setSpeed(0.05); d.newRun(); const st=d.state(); st.introDone=true; d.enterRoom(); st.coins=120; st.tickets=5; st.phase='roundChoice'; st.spinsLeft=0; d.renderAll(); const r=d.room(); r.setAdaptive(false); r.setQuality(0); }""")
        time.sleep(0.4)
        stage_engine(pg)

        # ── UI: Key Box 진행도 (모든 데드라인) ──
        v = pg.evaluate("""()=>{ const d=window.__DP__; const st=d.state(); const rec=d.records(); rec.drawerKeys=[false,false,false,false]; st.deadlineIdx=1; st.debt=75; st.round=1; st.roundsTotal=3; st.keyOffer=null; st.keyTaken=false; d.renderAll();
            const r=d.room(); r.focus('atm'); r.jumpTo('atm'); r.pump(25,0.05); r.forceRender();
            const box=r.dbgLayout().keyBox; const c=document.querySelector('#dpCamBar'); return { box }; }""")
        ck('UI: Key Box 3D 박스 존재', v.get('box') and v['box'].get('min') and v['box']['min'][0] > 1.3, v)
        v = pg.evaluate("""()=>{ const d=window.__DP__; const st=d.state(); const out={};
            st.deadlineIdx=1; st.debt=75; d.updateRoomDisplays(); out.d1 = d.room()._kb ? d.room()._kb : null;
            return out; }""")
        # keyBoxState는 내부 함수지만 __DP__를 통해 간접 검증: 토스트/렌더 문자열 대신 room.updateKeyBox 호출 여부 확인용으로 상태 스냅샷은 dbgNear/screenshot로 확인한다.
        # 대신 데드라인별 페인트 스크린샷을 저장해 시각 검증.
        for dk, name in [(1, 'keybox_d1'), (4, 'keybox_d4')]:
            pg.evaluate("(dk)=>{ const d=window.__DP__; const st=d.state(); st.deadlineIdx=dk; st.debt=(dk===1?75:2222); st.round=1; st.roundsTotal=3; d.updateRoomDisplays(); const r=d.room(); r.focus('tickets'); r.jumpTo('tickets'); r.pump(25,0.05); r.forceRender(); }", dk)
            time.sleep(0.3)
            shot(pg, f'{OUT}/keybox_d{dk}_1024.png')

        # ── UI: 구매 버튼 ♣ 기호 ──
        v = pg.evaluate("""()=>{ const d=window.__DP__; const st=d.state(); st.deadlineIdx=1; st.debt=75; st.round=1; st.roundsTotal=3; st.coins=120; st.tickets=5; st.phase='roundChoice'; st.shopOffers=[{id:'spare_lever',price:2,sold:false,trait:null},{id:'bent_pass',price:1,sold:false,trait:null},{id:'old_passbook',price:2,sold:false,trait:null},{id:'lucky_nail',price:3,sold:false,trait:null}]; d.renderAll();
            const r=d.room(); r.focus('shop'); r.jumpTo('shop'); r.pump(25,0.05); r.forceRender();
            d.selectShopCell(0); const el=document.querySelector('#dpBuyNow'); return { txt: el ? el.textContent : '', shopPane: document.querySelector('#dpOffer') ? '' : (document.querySelector('#dpPaneShop')||{}).innerText||'' }; }""")
        ck('UI: 상점 구매 버튼 ♣ 표기 (구매: 2♣)', '구매: 2♣' in v.get('txt', '') and 'T' not in v.get('txt', ''), v.get('txt'))
        pg.evaluate("()=>{ const d=window.__DP__; d.hideShopTip(); d.closeSide && d.closeSide(); }")

        # ── UI: 완료율/도감 208 ──
        v = pg.evaluate("""()=>{ const d=window.__DP__; const rec=d.records(); const D=d.data; rec.charmsSeen = {}; for (const c of D.CHARMS) rec.charmsSeen[c.id]=true; for (const c of D.MEMORY_CARDS) if(!rec.cards[c.id]) rec.cards[c.id]={owned:true,golden:false,rainbow:false}; rec.escapes=Math.max(1, rec.escapes||0);
            const cs=d.completionStats(); return { cs, pctText: (document.getElementById('dpHomeCompletion')||{}).textContent||'' }; }""")
        ck('UI: 완료율 208종 반영 (charmTotal 208 · 100%)', v['cs']['charmTotal'] == 208 and v['cs']['pct'] == 100 and v['cs']['charmSeen'] == 208, v['cs'])

        # ── 스크린샷 (1024) ──
        pg.evaluate("""()=>{ const d=window.__DP__; const st=d.state(); st.deadlineIdx=1; st.debt=75; st.round=1; st.roundsTotal=3; st.coins=120; st.tickets=5; st.phase='roundChoice'; st.card=null; st.redRejected=1; st.callHistory=[]; d.records().drawerKeys=[false,false,false,false]; d.renderAll();
            const r=d.room(); r.focus('overview'); r.jumpTo('overview'); r.pump(25,0.05); r.forceRender(); }""")
        time.sleep(0.5); shot(pg, f'{OUT}/overview_1024.png')
        for cam, name in [('slot', 'slot_zoom_1024'), ('shop', 'shop_zoom_1024'), ('atm', 'atm_zoom_1024')]:
            pg.evaluate("(c)=>{ const r=window.__DP__.room(); r.focus(c); r.jumpTo(c); r.pump(25,0.05); r.forceRender(); }", cam)
            time.sleep(0.45); shot(pg, f'{OUT}/{name}.png')
        # shop tip with ♣ (buy button state)
        pg.evaluate("""()=>{ const d=window.__DP__; const r=d.room(); r.focus('shop'); r.jumpTo('shop'); d.selectShopCell(0); r.pump(25,0.05); r.forceRender(); }""")
        time.sleep(0.4); shot(pg, f'{OUT}/shop_zoom_buy_1024.png')
        pg.evaluate("()=>{ const d=window.__DP__; d.hideShopTip(); }")

        # 도감 모달 (208/208)
        pg.evaluate("""()=>{ const d=window.__DP__; const st=d.state(); st.deadlineIdx=1; st.debt=75; st.phase='roundChoice'; d.renderAll(); d.showRecordsModal(); }""")
        time.sleep(0.5)
        shot(pg, f'{OUT}/collection_208_1024.png')
        v = pg.evaluate("()=>{ const m=document.querySelector('.dp-modal'); const t=m?m.innerText:''; return { has208: t.includes('208 / 208'), hasComp: /100%/.test(t), len: t.length }; }")
        ck('UI: 기록 모달 유물 도감 208/208 · 완료율 100%', v.get('has208') is True and v.get('hasComp') is True, v)
        pg.evaluate("()=>{ const d=window.__DP__; d.closeModal(); }")

        # ── 390×844 ──
        pg.set_viewport_size({'width': 390, 'height': 844}); time.sleep(0.7)
        pg.evaluate("()=>{ const d=window.__DP__; const st=d.state(); st.phase='roundChoice'; d.renderAll(); const r=d.room(); r.setAdaptive(false); r.setQuality(0); r.focus('overview'); r.jumpTo('overview'); r.pump(25,0.05); r.forceRender(); }")
        time.sleep(0.5); shot(pg, f'{OUT}/overview_390x844.png')
        pg.evaluate("()=>{ const r=window.__DP__.room(); r.focus('atm'); r.jumpTo('atm'); r.pump(25,0.05); r.forceRender(); }")
        time.sleep(0.45); shot(pg, f'{OUT}/atm_zoom_390x844.png')

        # ── 844×390 ──
        pg.set_viewport_size({'width': 844, 'height': 390}); time.sleep(0.7)
        pg.evaluate("()=>{ const d=window.__DP__; const r=d.room(); r.setAdaptive(false); r.setQuality(0); r.focus('atm'); r.jumpTo('atm'); r.pump(25,0.05); r.forceRender(); }")
        time.sleep(0.45); shot(pg, f'{OUT}/atm_zoom_844x390.png')

        # ── 성능/무결성 ──
        pg.set_viewport_size({'width': 1024, 'height': 768}); time.sleep(0.6)
        pg.evaluate("()=>{ const d=window.__DP__; const r=d.room(); r.setAdaptive(false); r.setQuality(0); r.focus('overview'); r.jumpTo('overview'); r.pump(20,0.05); r.forceRender(); }")
        time.sleep(0.6)
        a = pg.evaluate("()=>window.__DP__.room().renderInfo().renders")
        time.sleep(2.0)
        b2 = pg.evaluate("()=>window.__DP__.room().renderInfo().renders")
        ck('perf: 정지 2초 유휴 렌더 0회', a == b2, f'{a}->{b2}')
        # 오디오 언락 + 사운드 재생 후 createOscillator 0
        pg.evaluate("()=>{ const d=window.__DP__; try { d.unlockAudio(); } catch(e) {} try { window.__DP__.bgm && window.__DP__.bgm.play && window.__DP__.bgm.play('home'); } catch(e) {} }")
        time.sleep(0.6)
        osc = pg.evaluate("()=>window.__oscCount || 0")
        ck('audio: createOscillator 0건', osc == 0, osc)
        lost = pg.evaluate("()=>({ lost: window.__DP__.room().dbg().lost, lostNow: window.__DP__.room().dbg().lostNow, wl: window.__ctxLostCount || 0 })")
        ck('webgl: 컨텍스트 손실 0건', lost.get('lost') == 0 and lost.get('lostNow') is False and lost.get('wl') == 0, lost)
        ck('전체 콘솔 에러 0', len(errs) == 0, '; '.join(errs[:3]))
        b.close()

    npass = sum(1 for r in results if r['ok']); nfail = len(results) - npass
    print(f'\n=== DEBT PIT v2.5.2 QA: {npass} PASS / {nfail} FAIL ===')
    json.dump({'pass': npass, 'fail': nfail, 'results': results}, open(RES, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    return 0 if nfail == 0 else 1


if __name__ == '__main__':
    sys.exit(main())
