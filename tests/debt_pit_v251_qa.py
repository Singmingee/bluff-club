# DEBT PIT v2.5.1 QA — 위키 P0 5건 + P1 13건 + 시각 결함 3건 + P2 연출(키박스/스파크/666/토이폰/디스크/엔딩/전화 대사) + 스샷 4뷰포트
import os, sys, time, json, base64, threading, http.server, socketserver, functools
sys.path.insert(0, '/workspace/.pylibs')
from playwright.sync_api import sync_playwright

ROOT = '/workspace/bluff-club'; DP = f'{ROOT}/debt-pit'; PORT = int(os.environ.get('PORT', '9461'))
OUT = '/workspace/tmp/dp253/v251_rerun'; os.makedirs(OUT, exist_ok=True)   # v2.5.3: 재통과 런 스샷은 임시 폴더로 (원본 debt-pit-v251 보존)
RES = f'{ROOT}/tests/results/debt_pit_v251_qa.json'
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
    print(f'[{time.time()-_T0:6.1f}s] ' + ('PASS ' if ok else 'FAIL ') + name + ((' | ' + str(info)[:240]) if (not ok and info is not None) else ''), flush=True)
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
    rl = open(f'{DP}/js/reels.js', encoding='utf-8').read()
    ck('static: DP_VERSION 2.5.3', "DP_VERSION = '2.5.3'" in dataj)
    ck('static: index ?v=2.5.3 캐시버스트 전체', idx.count('?v=2.5.3') >= 10 and '?v=2.5.2' not in idx and '?v=2.5.1' not in idx and '?v=2.5.0' not in idx)
    ck('static: v251.css 링크', 'css/v251.css?v=2.5.3' in idx)
    ck('visual1: GHOST_ZONES 6개 상자 + removedComps', 'GHOST_ZONES' in r3 and 'ghostCut' in r3 and r3.count('x0:') >= 6)
    ck('visual2: ATM CRT 이자 확대 + 문구 정정', '이자 ${d.rate}% 매 라운드 지급' in r3 and "fillText('예치금은 매 라운드 복리'" not in r3 and '900 41px "Galmuri11"' in r3 and '900 46px "Galmuri11"' in r3)
    ck('visual2: ATM CRT 1024 캔버스', 'canvasW: 1024, canvasH: 1024' in r3)
    ck('visual3: 가격표 단일 렌더(N+클로버)', 'v2.5.1 (시각 결함 3): 가격 이중 렌더 제거' in r3 and '클로버 아이콘' in r3 and 'd.price}T`' not in r3.split('function paintPriceTag')[1].split('function paintRerollLabel')[0])
    ck('visual3: 아래줄 가격표 y 0.778 · z 1.132', 'tagY: [1.005, 0.778, 1.005, 0.778]' in r3 and 'const tz = i % 2 === 0 ? 1.144 : 1.132' in r3)
    ck('visual3: 흰 삼각 파편 메시 제거 필터 + skull/goldbar 도트 전용', 'defaultMat' in r3.split('function buildCharmGroup')[1][:4000] and "if (mid === 'skull' || mid === 'goldbar')" in r3 and '0.115 * K' in r3)
    ck('P0-1: remainingRounds 헬퍼', 'export function remainingRounds' in eng and 'const skipped = remainingRounds(r)' in eng and 'remainingRounds(r) * (r.card === \'M03\' ? 2 : 4)' in appj)
    ck('P0-1: app ATM 안내 perTicket', 'const perTicket = r.card === \'M03\' ? 2 : 4;' in appj)
    ck('P0-2: 28종 금지 목록', all(k in dataj for k in ["'snap_lemon'", "'gold_seven'", "'piece_tuba'", "'tile_thief'"]) and "'dust_pepper'" not in dataj.split('CARD_BANNED_CHARMS')[1][:1200])
    ck('P0-4: canFree roundChoice 전용', "r.phase === 'roundChoice' && !busy && !r.freeSpinUsed && r.coins < cost" in appj)
    ck('P0-4: useFreeSpin roundChoice 전용', "if (!r || r.phase !== 'roundChoice') return { error: 'PHASE' };" in eng.split('useFreeSpin()')[1][:400])
    ck('P0-5: M03·M04 CRT 분기', 'isM03' in appj and "'1 SPIN'" in appj and 'const wantMax = isM04 ? 21 : SPINS_MOST' in appj)
    ck('P1-1: STORE_RT 유물별 rt', 'STORE_RT' in dataj and 'STORE_RT[out.id]' in dataj)
    ck('P1-2: decisionTone lastRound/round 기준', '!!r.lastRoundHad666 || !!r.roundHas666' in eng and 'deadlineHad666 || !!r.lastRoundHad666' not in eng)
    ck('P1-11: 사지 4종 장착 후 드롭 중단', '사지 4종을 모두 장착 중이라 시체 조각이 생기지 않는다' in eng)
    ck('P1-12: 999 시체 조각', "if (sacred999) this._spawnCorpsePiece(trig, '999');" in eng)
    ck('P1-13: 해골 각인 허용 + 사지 fallback', "pick.id === 'skull'" in eng and 'd.kind === \'corpse\' && c.id !== \'skull\'' in eng)
    ck('P2: 666 마퀴 (reels) + slowSix', 'setMarquee' in rl and 'slowSix' in rl and 'col.slow' in rl)
    ck('P2: 레버 스파크 + 알림음', 'luckSpark' in r3 and 'room.luckSpark()' in appj and "audio.play('ding2', { vol: 0.34, delay: 40, rate: 1.5 })" in appj)
    ck('P2: Key Box 동적 + 토이폰 + 디스크 + 벽 숫자 API', all(k in r3 for k in ['updateKeyBox', 'update666Disk', 'setToyPhoneVisible', 'setWallNumber', 'dispenseAtm']))
    ck('P2: 전화 랜덤 대사 5/3문장', 'CALL_PICKUP_LINES' in appj and 'CALL_REPICK_LINES' in appj and 'callLineFor(' in appj)
    ck('help: v2.5.1 규칙 8f 갱신', 'v2.5.1 정밀 규칙' in appj and '남은 라운드(이번 라운드 포함) ×4' in appj)
    ck('P2: 엔딩 컷신 굿/배드 분기', 'showEndingCut' in appj and 'dp-endcut' in open(f'{DP}/css/v251.css', encoding='utf-8').read())


def stage_engine(pg):
    js = r"""
    () => {
      const D = window.__DP__.data, E = window.__DP__.engine;
      const out = [];
      const push = (name, ok, info) => out.push([name, !!ok, info === undefined ? null : String(info).slice(0, 300)]);
      const mk = (mod) => { const rec = E.defaultRecords(); if (mod) mod(rec); return new E.Game(rec); };

      // ── P0-1 remainingRounds ──
      try {
        push('P0-1: remainingRounds 계산', E.remainingRounds({ roundsTotal: 3, round: 1 }) === 3 && E.remainingRounds({ roundsTotal: 3, round: 2 }) === 2 && E.remainingRounds({ roundsTotal: 3, round: 4 }) === 0, JSON.stringify([E.remainingRounds({ roundsTotal: 3, round: 1 }), E.remainingRounds({ roundsTotal: 3, round: 2 })]));
        // D7 1라운드 시작: 보너스 티켓 = 3×4 = 12 (IMG_8848)
        const g = mk(); g.newRun(); const r = g.run;
        g.advanceDeadline(7); r.round = 1; // D7
        push('P0-1: IMG_8848 D7 보너스 티켓 12', E.remainingRounds(r) * 4 === 12, E.remainingRounds(r) * 4);
        // D3 2라운드(IMG_8851): 2라운드 남음 → 8티켓
        g.advanceDeadline(3); r.round = 2;
        push('P0-1: IMG_8851 D3 보너스 티켓 8', E.remainingRounds(r) * 4 === 8, E.remainingRounds(r) * 4);
        // 조기 납부: D3 round 2 → skipped 2 → 8티켓
        const g2 = mk(); g2.newRun(); const r2 = g2.run; g2.advanceDeadline(3); r2.round = 2; r2.coins = r2.debt + 50; r2.atm = 0; const t0 = r2.tickets;
        const out1 = g2.payDebtNow();
        push('P0-1: payDebtNow skipped=2 → 티켓 +8', out1.skipped === 2 && out1.ticketsBonus === 8 && r2.tickets === t0 + 8, JSON.stringify({ skipped: out1.skipped, bonus: out1.ticketsBonus }));
        // M03: skipped 2 → +2×2 = 4
        const g3 = mk((rec) => { rec.cards = { M03: { owned: true, golden: false, rainbow: false } }; }); g3.newRun('M03'); const r3 = g3.run; r3.deadlineIdx = 2; r3.round = 5; r3.roundsTotal = 7; r3.coins = r3.debt + 10; r3.atm = 0; const t3 = r3.tickets;
        const out3 = g3.payDebtNow();
        push('P0-1: M03 Fixation ×2 (7라운드 중 round 5 → skipped 3 → +6)', out3.skipped === 3 && out3.ticketsBonus === 6 && r3.tickets === t3 + 6, JSON.stringify({ skipped: out3.skipped, bonus: out3.ticketsBonus }));
        // claimMemoryPack skipped도 +1 보정
        const g4 = mk((rec) => { rec.drawerKeys = [false, true, false, false]; }); g4.newRun(); const r4 = g4.run; r4.deadlineIdx = 2; r4.round = 1; r4.coins = r4.debt * 2; r4.atm = 0; const t4 = r4.tickets;
        const out4 = g4.claimMemoryPack();
        push('P0-1: claimMemoryPack skipped=3 → +12', out4 && out4.skipped === 3 && out4.ticketsBonus === 12, out4 && JSON.stringify({ skipped: out4.skipped, bonus: out4.ticketsBonus }));
      } catch (e) { push('P0-1 EXC', false, e.message); }

      // ── P0-2 M17 금지 목록 ──
      try {
        const B = D.CARD_BANNED_CHARMS;
        push('P0-2: 금지 목록 29종(v2.5.2 사진 앨범 포함)', B.length === 29 && B.every((id) => D.CHARM[id]) && new Set(B).size === 29 && B.includes('photo_book'), B.length + ' / missing=' + B.filter((id) => !D.CHARM[id]).join(','));
        const g = mk((rec) => { rec.cards = { M17: { owned: true, golden: false, rainbow: false } }; }); g.newRun('M17');
        const poolIds = new Set(g.shopPool().map((c) => c.id));
        push('P0-2: M17 상점 풀에 금지 28종 0', B.every((id) => !poolIds.has(id)) && poolIds.size > 100, 'pool=' + poolIds.size);
        let bad = 0; for (let i = 0; i < 60; i++) { g.refreshShop(true, { silent: true }); for (const o of g.run.shopOffers) if (B.includes(o.id)) bad++; }
        push('P0-2: M17 60회 리롤 금지 유물 0회', bad === 0, bad);
        push('P0-2: M17 설명 갱신', D.MEMORY_CARD.M17.desc.includes('29종') && D.MEMORY_CARD.M17.desc.includes('사진 앨범'), D.MEMORY_CARD.M17.desc);
      } catch (e) { push('P0-2 EXC', false, e.message); }

      // ── P0-3 엔딩 열쇠 장착 조건 ──
      try {
        const C = D.CORPSE_IDS;
        const recBase = (rec) => { rec.drawerKeys = [true, true, true, true]; };
        // (a) 발견 이력만 있고 장착 없음 → 제안 없음
        const gA = mk((rec) => { recBase(rec); rec.corpseSeen = {}; }); gA.newRun(); const rA = gA.run;
        C.forEach((id) => { rA.corpseFound[id] = true; });
        rA.deadlineIdx = 8; rA.round = 3; rA.coins = rA.debt * 2; rA.atm = 0;
        gA.payDebtNow();
        push('P0-3: 미장착(발견 이력만) → 열쇠 제안 없음', !rA.keyOfferAt, rA.keyOfferAt);
        // (b) 5종 장착 → 제안
        const gB = mk((rec) => { recBase(rec); }); gB.newRun(); const rB = gB.run;
        C.forEach((id) => rB.charms.push({ id, charge: 0, trait: null, uses: 0 }));
        rB.deadlineIdx = 8; rB.round = 3; rB.coins = rB.debt * 2; rB.atm = 0;
        gB.payDebtNow();
        const atB = rB.keyOfferAt;
        rB.deadlineIdx = rB.keyOfferAt; rB.debt = gB.debtFor(rB.deadlineIdx); rB.round = rB.roundsTotal; rB.coins = rB.debt * 2; rB.atm = 0;
        gB.payDebtNow();
        push('P0-3: 5종 장착 + D8 클리어 → D11 열쇠 제안 = 해골 열쇠', atB === 11 && rB.keyOffer === 'skeleton', JSON.stringify({ at: atB, offer: rB.keyOffer }));
        // (c) 성역 + 5종 장착 → 신성한 열쇠
        const gC = mk((rec) => { recBase(rec); }); gC.newRun(); const rC = gC.run;
        C.forEach((id) => rC.charms.push({ id, charge: 0, trait: null, uses: 0 }));
        rC.sacredMode = true; rC.deadlineIdx = 8; rC.round = 3; rC.coins = rC.debt * 2; rC.atm = 0;
        gC.payDebtNow();
        rC.deadlineIdx = rC.keyOfferAt; rC.debt = gC.debtFor(rC.deadlineIdx); rC.round = rC.roundsTotal; rC.coins = rC.debt * 2; rC.atm = 0;
        gC.payDebtNow();
        push('P0-3: 성역 + 5종 장착 → 신성한 열쇠 제안', rC.keyOffer === 'holy', rC.keyOffer);
        // (c2) 제안 대기 중 시체 하나가 장착에서 빠지면 keyOfferAt 철회·제안 취소 (normalizeRun)
        const broke = JSON.parse(JSON.stringify(rC)); broke.keyOffer = null; broke.keyTaken = false; broke.keyOfferAt = 11; broke.charms = broke.charms.filter((c) => c.id !== 'skull');
        const nb = E.normalizeRun(broke);
        push('P0-3: 장착 해제 시 keyOfferAt 철회(재장착 전 제안 없음)', nb.keyOfferAt === 0, nb.keyOfferAt);
        // (d) 세이브 마이그레이션
        const saved = JSON.parse(JSON.stringify(rC)); saved.keyOffer = null; saved.keyTaken = false; saved.keyOfferAt = 9; saved.charms = saved.charms.filter((c) => c.id !== 'skull');
        const norm = E.normalizeRun ? E.normalizeRun(saved) : null;
        push('P0-3: 장착 깨진 세이브 keyOfferAt 철회', norm && norm.keyOfferAt === 0, norm && norm.keyOfferAt);
      } catch (e) { push('P0-3 EXC', false, e.message); }

      // ── P0-4 무료 스핀 라운드 중 차단 ──
      try {
        const g = mk(); g.newRun(); const r = g.run;
        r.coins = 0; r.spinsLeft = 3; r.phase = 'playing';
        const res = g.useFreeSpin();
        push('P0-4: playing 중 useFreeSpin 차단', res.error === 'PHASE' && r.spinsLeft === 3 && !r.freeSpinUsed, JSON.stringify(res));
        r.phase = 'roundChoice'; r.coins = 0; r.spinsLeft = 0; r.freeSpinUsed = false;
        const res2 = g.startRound('free');
        push('P0-4: roundChoice 0코인 → 무료 1스핀 시작', res2.ok && res2.free === true && res2.spins === 1 && res2.tickets === 1, JSON.stringify(res2));
      } catch (e) { push('P0-4 EXC', false, e.message); }

      // ── P0-5 M04 21스핀 / M03 1스핀 Most ──
      try {
        const g4 = mk((rec) => { rec.cards = { M04: { owned: true, golden: false, rainbow: false } }; }); g4.newRun('M04'); const r4 = g4.run;
        const s4 = g4.startRound('most');
        push('P0-5: M04 most → 21스핀 · 티켓 3', s4.ok && s4.base === 21 && s4.spins === 21 && s4.tickets === 3 && s4.upfront === 21 * D.spinCostFor(1), JSON.stringify({ base: s4.base, spins: s4.spins, tickets: s4.tickets, upfront: s4.upfront }));
        const g3 = mk((rec) => { rec.cards = { M03: { owned: true, golden: false, rainbow: false } }; }); g3.newRun('M03'); const r3 = g3.run;
        const s3 = g3.startRound('fewer');
        push('P0-5: M03 fewer 눌러도 1스핀·Most 강제', s3.ok && s3.base === 1 && s3.spins === 1 && s3.mode === 'most' && s3.tickets === 1, JSON.stringify({ base: s3.base, mode: s3.mode, tickets: s3.tickets }));
      } catch (e) { push('P0-5 EXC', false, e.message); }

      // ── P1-1 rt 유물별 ──
      try {
        const C = D.CHARM;
        const expect = { black_curtain: 5, gran_pouch: 0, old_passbook: 0, bike_dynamo: 0, small_star: 0, lucky_nail: 0, moth_lamp: 0, ram_horn: 1, meter_box: 6, town_mic: 6, split_cassette: 6, sticky_label: 5, red_big_button: 5, canned_sardine: 5 };
        const bad = Object.entries(expect).filter(([id, v]) => C[id].rt !== v).map(([id, v]) => id + ':' + C[id].rt + '≠' + v);
        push('P1-1: 원작 Store 등급 rt 매핑', bad.length === 0 && Object.keys(D.STORE_RT).length >= 50, 'mapped=' + Object.keys(D.STORE_RT).length + ' bad=' + bad.join(','));
      } catch (e) { push('P1-1 EXC', false, e.message); }

      // ── P1-2 붉은/백색 전화 판정 ──
      try {
        const g = mk(); g.newRun(); const r = g.run; r.deadlineIdx = 4;
        r.deadlineHad666 = true; r.lastRoundHad666 = false; r.roundHas666 = false; r.lastRoundHad999 = false; r.roundHas999 = false;
        push('P1-2: 이번 데드라인 666 이력만 → 일반 전화', g.decisionTone() === 'normal', g.decisionTone());
        r.lastRoundHad666 = true;
        push('P1-2: 직전 라운드 666 → 붉은 전화', g.decisionTone() === 'red', g.decisionTone());
        r.lastRoundHad666 = false; r.roundHas666 = true;
        push('P1-2: 진행 중 라운드 666 → 붉은 전화', g.decisionTone() === 'red', g.decisionTone());
        r.roundHas666 = false; r.sacredMode = true; r.lastRoundHad999 = true; r.deadlineHad999 = false;
        push('P1-2: 성역 + 직전 999 → 백색 전화', g.decisionTone() === 'white', g.decisionTone());
        r.lastRoundHad999 = false; r.deadlineHad999 = true;
        push('P1-2: 성역 + 데드라인 999 이력만 → 일반', g.decisionTone() === 'normal', g.decisionTone());
      } catch (e) { push('P1-2 EXC', false, e.message); }

      // ── P1-3 M10 roundLost666 라운드 리셋 ──
      try {
        const g = mk((rec) => { rec.cards = { M10: { owned: true, golden: false, rainbow: false } }; }); g.newRun('M10'); const r = g.run;
        r.deadlineIdx = 7; r.phase = 'playing'; r.spinsLeft = 2; r.roundEarned = 0; r.roundLost666 = 500; r.coins = 10;
        g.endRound();
        push('P1-3: endRound에서 roundLost666 리셋', r.roundLost666 === 0, r.roundLost666);
      } catch (e) { push('P1-3 EXC', false, e.message); }

      // ── P1-4 M09 free = Most ×2 ──
      try {
        const g = mk((rec) => { rec.cards = { M09: { owned: true, golden: false, rainbow: false } }; }); g.newRun('M09'); const r = g.run;
        r.deadlineIdx = 3; r.phase = 'playing';
        r.roundMode = 'most'; const cMost = g.curseChance();
        r.roundMode = 'free'; const cFree = g.curseChance();
        r.roundMode = 'fewer'; const cFew = g.curseChance();
        push('P1-4: M09 free = most ×2, fewer ÷2', cMost === 3 && cFree === 3 && cFew === 0.75, JSON.stringify({ cMost, cFree, cFew }));
      } catch (e) { push('P1-4 EXC', false, e.message); }

      // ── P1-5 붉은 전화 무시 스트라이크 ──
      try {
        const g = mk(); g.newRun(); const r = g.run; r.deadlineIdx = 3; r.pendingCall = 'red'; r.callOptions = ['r_ticket2']; r.phase = 'phone'; r.callViewed = true;
        const s1 = g.skipCall();
        push('P1-5: 본 붉은 전화 무시 → redRejected +1', s1.redRejected === 1 && r.redRejected === 1, JSON.stringify(s1));
        r.pendingCall = 'red'; r.phase = 'phone'; r.callViewed = false;
        const s2 = g.skipCall();
        push('P1-5: 안 본 붉은 전화 스킵 → 스트라이크 없음', s2.redRejected === null && r.redRejected === 1, JSON.stringify(s2));
        r.redRejected = 2; r.acceptedRed = false; r.deadlineIdx = 4; r.roundHas666 = true;
        r.pendingCall = 'red'; r.phase = 'phone'; r.callViewed = true;
        g.skipCall();
        push('P1-5: 3회째 무시 → 다음 붉은 전화는 백색(성역)', r.redRejected === 3 && g.decisionTone() === 'white', r.redRejected + ' / ' + g.decisionTone());
      } catch (e) { push('P1-5 EXC', false, e.message); }

      // ── P1-6 Traits 해금 게이트 ──
      try {
        const g = mk(); g.newRun(); const r = g.run;
        push('P1-6: 첫 런 D1 → traitsUnlocked false', g.traitsUnlocked() === false);
        let anyTrait = 0;
        for (let i = 0; i < 40; i++) { g.refreshShop(true, { silent: true }); for (const o of r.shopOffers) if (o.trait) anyTrait++; }
        push('P1-6: 첫 런 D1 상점 40회 리롤 → 각인 0', anyTrait === 0, anyTrait);
        let pt = 0; for (let i = 0; i < 300; i++) if (g.pickTrait()) pt++;
        push('P1-6: pickTrait() 미해금 시 null', pt === 0, pt);
        r.deadlineIdx = 2;
        push('P1-6: D2 도달 → traitsUnlocked true', g.traitsUnlocked() === true);
        // 서랍 0이면 Devious 불가
        let dev = 0; for (let i = 0; i < 400; i++) if (g.pickTraitForced() === 'omen') dev++;
        push('P1-6: 서랍 0 → Devious(omen) 무작위 0', dev === 0, dev);
        g.records.drawerKeys[0] = true;
        let dev2 = 0; for (let i = 0; i < 400; i++) if (g.pickTraitForced() === 'omen') dev2++;
        let anyT = 0; for (let i = 0; i < 40; i++) { g.refreshShop(true, { silent: true }); for (const o of r.shopOffers) if (o.trait) anyT++; }
        push('P1-6: 서랍 1 해금 → Devious 가능 + 상점 각인 등장', dev2 > 0 && anyT > 0, JSON.stringify({ dev2, anyT }));
      } catch (e) { push('P1-6 EXC', false, e.message); }

      // ── P1-7 Help! 10종 풀 ──
      try {
        const g = mk(); g.newRun(); const r = g.run;
        const got = {};
        for (let i = 0; i < 60; i++) { const res = g.applyCall('w_help'); const last = r.charms[r.charms.length - 1]; got[last.id] = (got[last.id] || 0) + 1; }
        const ids = Object.keys(got);
        push('P1-7: Help! 풀 = 원작 10종 · white_candle 0', !got.white_candle && ids.length === 10 && ids.every((id) => D.ORIGINAL_SACRED_IDS.includes(id)), JSON.stringify(got));
      } catch (e) { push('P1-7 EXC', false, e.message); }

      // ── P1-8 하드 모드 골든 카드 전용 ──
      try {
        const recG = (rec) => { rec.hardUnlocked = true; rec.cards = { M02: { owned: true, golden: true, rainbow: false }, M03: { owned: true, golden: false, rainbow: false } }; };
        const g = mk(recG); g.newRun('M02', true);
        push('P1-8: 골든 카드 + 하드 → run.hard true', g.run.hard === true);
        const g2 = mk(recG); g2.newRun('M03', true);
        push('P1-8: 비골든 카드 + 하드 → run.hard false', g2.run.hard === false);
        const g3 = mk(recG); g3.newRun(null, true);
        push('P1-8: 카드 없음 + 하드 → run.hard false', g3.run.hard === false);
      } catch (e) { push('P1-8 EXC', false, e.message); }

      // ── P1-9 메모리 팩 1.3 규칙 ──
      try {
        const g = mk((rec) => { rec.drawerKeys = [false, true, false, false]; rec.cards = { M01: { owned: true, golden: false, rainbow: false } }; }); g.newRun(); const r = g.run;
        r.deadlineIdx = 2; r.round = 1; r.coins = r.debt + 10; r.atm = 0;
        push('P1-9: 비홀로 카드만 보유 → 팩 가능', g.canMemoryPack() === true);
        r.atm = 0; r.coins = r.debt + 10; r.atm = 5;   // 예치금 있어도 총 자산으로 가능
        push('P1-9: 예치금 있어도 코인+예치 ≥ 빚 → 가능', g.canMemoryPack() === true);
        // 중복: M01(비홀로 보유)이 다시 나올 수 있다
        const at0 = g.records.cards.M01.at;
        let dup = 0, holoOut = 0; const seen = {}; for (let i = 0; i < 600; i++) { const c = g._drawMemoryCard(); seen[c] = (seen[c] || 0) + 1; if (c === 'M01') dup++; const rc = g.records.cards[c]; if (rc && (rc.golden || rc.rainbow)) holoOut++; }
        push('P1-9: 비홀로 풀 20종(보유 M01 포함) · 중복 출현 · 홀로 0', g._packNotHolo().length === 20 && g._packNotHolo().some((c) => c.id === 'M01') && dup > 0 && holoOut === 0 && g.records.cards.M01.at === at0, JSON.stringify({ n: g._packNotHolo().length, dup, holoOut }).slice(0, 200));
        // 전 카드 골든 → 불가
        const g2 = mk((rec) => { rec.drawerKeys = [false, true, false, false]; for (const c of D.MEMORY_CARDS) rec.cards[c.id] = { owned: true, golden: true, rainbow: false }; }); g2.newRun(); const r2 = g2.run;
        r2.coins = r2.debt + 10; r2.atm = 0;
        push('P1-9: 전 카드 홀로 → 팩 불가', g2.canMemoryPack() === false);
      } catch (e) { push('P1-9 EXC', false, e.message); }

      // ── P1-10 상점 중복 허용 ──
      try {
        const g = mk(); g.newRun(); const r = g.run;
        r.charms.push({ id: 'spare_lever', charge: 0, trait: null, uses: 0 });
        r.drawers[0].push({ id: 'bent_pass', charge: 0, trait: null, uses: 0 });
        const ids = new Set(g.shopPool().map((c) => c.id));
        push('P1-10: 보유 유물도 상점 풀에 재등장', ids.has('spare_lever') && ids.has('bent_pass'), JSON.stringify([ids.has('spare_lever'), ids.has('bent_pass')]));
        let dupOffered = 0; for (let i = 0; i < 200; i++) { g.refreshShop(true, { silent: true }); for (const o of r.shopOffers) if (o.id === 'spare_lever') dupOffered++; }
        push('P1-10: 200회 리롤에 보유 유물 등장', dupOffered > 0, dupOffered);
      } catch (e) { push('P1-10 EXC', false, e.message); }

      // ── P1-11 사지 4종 장착 후 중복 드롭 차단 ──
      try {
        const g = mk((rec) => { rec.drawerKeys = [true, true, true, true]; }); g.newRun(); const r = g.run;
        D.CORPSE_LIMB_IDS.forEach((id) => r.charms.push({ id, charge: 0, trait: null, uses: 0 }));
        const before = JSON.stringify(r.drawers);
        g._spawnCorpsePiece(() => {});
        push('P1-11: 사지 4종 장착 중 → 서랍 변화 없음', JSON.stringify(r.drawers) === before);
        r.corpseQueue = ['corpse_arm_l', 'corpse_leg_r']; g._flushCorpseQueue(() => {});
        push('P1-11: 대기열 중복 사지 폐기', r.corpseQueue.length === 0 && r.drawers.every((d) => d.length === 0));
      } catch (e) { push('P1-11 EXC', false, e.message); }

      // ── P1-12 성역 999 시체 조각 ──
      try {
        const g = mk((rec) => { rec.drawerKeys = [true, true, true, true]; }); g.newRun(); const r = g.run;
        r.deadlineIdx = 3; r.sacredMode = true; r.phase = 'playing'; r.spinsLeft = 1; r.roundSpinIndex = 0; r.spinNum = 5;
        g.force = { curse: true };
        const res = g.spin();
        const got = r.drawers.flat().filter((c) => D.CHARM[c.id] && D.CHARM[c.id].kind === 'corpse');
        push('P1-12: 성역 999 → 시체 조각 드롭', res.sacred999 === true && got.length === 1 && r.curseCount === 0, JSON.stringify({ sacred999: res.sacred999, limbs: got.map((c) => c.id), curse: r.curseCount }));
      } catch (e) { push('P1-12 EXC', false, e.message); }

      // ── P1-13 해골 상점 각인 + 사지 전화 각인 fallback ──
      try {
        const g = mk((rec) => { rec.drawerKeys = [true, false, false, false]; rec.cards = { M19: { owned: true, golden: false, rainbow: false } }; }); g.newRun('M19'); const r = g.run;
        let skullTraited = 0, skullSeen = 0;
        for (let i = 0; i < 400 && skullSeen < 6; i++) {
          g.refreshShop(true, { silent: true, forced: true });
          for (const o of r.shopOffers) if (o.id === 'skull') { skullSeen++; if (o.trait) skullTraited++; }
        }
        push('P1-13: 상점 해골에 각인이 붙는다', skullTraited > 0, skullSeen + ' / ' + skullTraited);
        // 장착 유물 전부 각인 상태 → 전화 각인은 사지(해골 제외)에
        const g2 = mk(); g2.newRun(); const r2 = g2.run;
        r2.charms.push({ id: 'corpse_arm_l', charge: 0, trait: null, uses: 0 });
        r2.charms.push({ id: 'spare_lever', charge: 0, trait: 'dream', uses: 0 });
        r2.charms.push({ id: 'skull', charge: 0, trait: null, uses: 0 });
        const cid = g2.grantTraitRandom('mania');
        push('P1-13: 각인 가능 유물 없음 → 사지(해골 제외)에 각인', cid === 'corpse_arm_l', cid);
      } catch (e) { push('P1-13 EXC', false, e.message); }

      // ── P1-14 ATM 안내 + dispenseAtm ──
      try {
        push('P1-14: dispenseAtm API 존재', typeof window.__DP__.room().dispenseAtm === 'function');
      } catch (e) { push('P1-14 EXC', false, e.message); }

      // ── P1-15 전화 리롤 비용 증분 ──
      try {
        const g = mk(); g.newRun(); const r = g.run; r.deadlineIdx = 4; r.callForDeadline = 4; r.phoneRerollCount = 0; r.tickets = 100;
        const c0 = g.phoneRerollCost();
        r.pendingCall = 'normal'; r.callOptions = g.drawCallOptions('normal'); r.phase = 'phone';
        const rr = g.rerollCall(); const c1 = g.phoneRerollCost(); const cnt = r.phoneRerollCount;
        g.prepareCall(4); const c2 = g.phoneRerollCost();
        push('P1-15: 리롤 비용 max(1,D-1)+n · 데드라인 종료 초기화', c0 === 3 && rr.ok === true && c1 === 4 && cnt === 1 && c2 === 3, JSON.stringify({ c0, c1, c2, cnt, ok: rr.ok }));
      } catch (e) { push('P1-15 EXC', false, e.message); }

      // ── P1-16 서랍: 라운드 중 차단 + 런 종료 → 다음 런 D1 시체 조각 ──
      try {
        const g = mk((rec) => { rec.drawerKeys = [true, false, false, false]; }); g.newRun(); const r = g.run;
        r.charms.push({ id: 'spare_lever', charge: 0, trait: null, uses: 0 });
        r.phase = 'playing'; r.spinsLeft = 2;
        const a = g.storeToDrawer(0, 0);
        push('P1-16: playing 중 서랍 보관 차단', a.error === 'PLAYING', JSON.stringify(a));
        r.phase = 'roundChoice'; const b = g.storeToDrawer(0, 0);
        push('P1-16: roundChoice 서랍 보관 성공', b.ok === true && r.drawers[0].length === 1, JSON.stringify(b));
        g.finishEnding('bad');
        g.newRun(); const r2 = g.run;
        const dr = r2.drawers[0][0];
        push('P1-16: 런 종료 → 다음 런 D1 서랍 유물이 시체 조각으로 변환', !!dr && D.CHARM[dr.id] && D.CHARM[dr.id].kind === 'corpse', JSON.stringify(dr));
      } catch (e) { push('P1-16 EXC', false, e.message); }

      // ── P1-17 endRound spinCostPaid 반환 ──
      try {
        const g = mk(); g.newRun(); const r = g.run; r.coins = 100;
        const s = g.startRound('most');
        g.spin(); const eo = g.endRound();
        push('P1-17: endRound spinCostPaid 리셋 전 값 반환', eo.spinCostPaid === s.upfront && s.upfront === 7 && eo.spinCostFull === 7, JSON.stringify({ paid: eo.spinCostPaid, full: eo.spinCostFull, up: s.upfront }));
      } catch (e) { push('P1-17 EXC', false, e.message); }

      // ── P2-14(보너스) / 기타 회귀: 기본 시작값 ──
      try {
        const g = mk(); g.newRun(); const r = g.run;
        push('regress: 시작값 13/2/30/75', r.coins === 13 && r.tickets === 2 && r.atm === 30 && r.debt === 75, JSON.stringify([r.coins, r.tickets, r.atm, r.debt]));
      } catch (e) { push('regress EXC', false, e.message); }
      return out;
    }
    """
    res = pg.evaluate(js)
    for name, ok, info in res:
        ck(name, ok, info)


# ═════════════════════════════════════════════════════════════════════════════
def main():
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=CHROME, args=ARGS, env=ENV, headless=True)
        ctx = b.new_context(viewport={'width': 1024, 'height': 768})
        pg = ctx.new_page(); pg.set_default_timeout(60000)
        pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        pg.on('pageerror', lambda e: errs.append('PAGEERR ' + str(e)))
        pg.goto(URL, wait_until='domcontentloaded')

        stage_static()
        ok_room = wait_room(pg)
        ck('room ready (1024)', ok_room)
        ck('load console errors 0', len(errs) == 0, '; '.join(errs[:3]))

        # enter room with seeded run
        pg.evaluate("""()=>{ const d=window.__DP__; d.setSpeed(0.05); d.newRun(); const st=d.state(); st.introDone=true; d.enterRoom(); st.coins=120; st.tickets=5; st.phase='roundChoice'; st.spinsLeft=0; d.renderAll(); const r=d.room(); r.setAdaptive(false); r.setQuality(0); }""")
        time.sleep(0.4)
        stage_engine(pg)

        # ── UI checks ──
        # P0-4: playing 중 #dpFreeSpinBtn 숨김
        v = pg.evaluate("""()=>{ const d=window.__DP__; const st=d.state(); st.phase='playing'; st.spinsLeft=2; st.coins=0; st.roundMode='most'; d.renderAll(); const fb=document.querySelector('#dpFreeSpinBtn'); return { hidden: fb ? fb.hidden : null }; }""")
        ck('P0-4: playing 중 무료 스핀 버튼 숨김', v.get('hidden') is True, v)

        # P0-5: 선택 오버레이 라벨 (M04 21 SPINS · M03 1 SPIN)
        v = pg.evaluate("""()=>{ const d=window.__DP__; const st=d.state(); d.closeModal(); st.phase='roundChoice'; st.spinsLeft=0; st.card='M04'; d.setSlotMode('choice'); d.room().focus('slot'); d.room().jumpTo('slot'); d.updateSlotHitOverlay(); const L=document.querySelector('#dpSlotHitL'), R=document.querySelector('#dpSlotHitR'); const a={L:L?L.textContent.trim():'', R:R?R.textContent.trim():'', on:document.querySelector('#dpSlotHit').className}; st.card='M03'; d.updateSlotHitOverlay(); a.L3=L?L.textContent.trim():''; a.R3vis=R?R.style.visibility:''; st.card=null; d.updateSlotHitOverlay(); d.setSlotMode('reels'); return a; }""")
        ck('P0-5: 선택 오버레이 라벨 M04=21/M03=1(단일)', '21' in v.get('L', '') and '1 SPIN' == v.get('L3', '') and v.get('R3vis') == 'hidden', v)

        # P0-1: ATM pane text (D3 · round 2 → 티켓 +8)
        v = pg.evaluate("""()=>{ const d=window.__DP__; const st=d.state(); st.deadlineIdx=3; st.round=2; st.roundsTotal=3; st.debt=666; d.renderAll(); const el=document.querySelector('#dpPaySmall'); return el ? el.textContent : ''; }""")
        ck('P0-1: ATM 패널 조기 납부预览 D3 R2 → +8티켓', '티켓 +8' in v and '남은 라운드 2' in v, v)

        # P1-8: hard toggle state (app)
        v = pg.evaluate("""()=>{ const d=window.__DP__; const rec=d.records(); rec.hardUnlocked = true; rec.cards = Object.assign({}, rec.cards, { M09: { owned: true, golden: true, rainbow: false }, M10: { owned: true, golden: false, rainbow: false } });
            const out = {}; out.allowedGold = (()=>{ try { localStorage.setItem('debtPit_v1_card','M09'); return d.__hardAllowed ? d.__hardAllowed('M09') : null; } catch(e) { return null; } })();
            d.selectMemoryCard('M10'); try { localStorage.setItem('debtPit_v1_hard','1'); } catch(e) {}
            out.hardOnWithNonGold = d.hardModeOn();
            d.selectMemoryCard('M09'); try { localStorage.setItem('debtPit_v1_hard','1'); } catch(e) {}
            out.hardOnWithGold = d.hardModeOn();
            return out; }""")
        ck('P1-8: 앱 하드 토글 골든 카드 전용', v.get('hardOnWithNonGold') is False and v.get('hardOnWithGold') is True, v)
        pg.evaluate("()=>{ const d=window.__DP__; d.closeModal(); try { localStorage.setItem('debtPit_v1_hard','0'); localStorage.removeItem('debtPit_v1_card'); } catch(e){} d.state().card=null; d.renderAll(); }")

        # P2: toyphone modal + keybox/toys/disks exist; wall number
        v = pg.evaluate("""()=>{ const d=window.__DP__; const st=d.state(); st.card=null; st.phase='roundChoice'; st.callHistory=['n_jackpot2','r_ticket2']; d.renderAll();
            const r=d.room(); r.setToyPhoneVisible(true); const toy=r.dbgNear(-0.60,1.90,-1.22,0.12).filter(m=>m.visEff).length;
            const disk=r.dbgNear(-0.84,1.985,-1.20,0.08).filter(m=>m.visEff).length;
            r.update666Disk({ n: 2, sacred: false, red: false });
            r.setWallNumber(2); const wall=r.dbgNear(1.02,2.06,-1.642,0.12).filter(m=>m.visEff).length;
            r.focus('slot'); r.jumpTo('slot'); d.handlePick('toyphone'); const mk=d.modalKind(); const toyHtml=(document.querySelector('.dp-toy-list')||{}).innerText||''; d.closeModal();
            return { toy, disk, wall, mk, toyLines: toyHtml.split('\\n').filter(Boolean).length, hasFirst: toyHtml.includes('잭팟') }; }""")
        ck('P2: 토이폰 3D 노출 + 이력 모달', v.get('toy', 0) > 0 and v.get('mk') == 'toyphone' and v.get('hasFirst') is True, v)
        ck('P2: 666 디스크 3D + 벽 거대 숫자', v.get('disk', 0) > 0 and v.get('wall', 0) > 0, v)
        pg.evaluate("()=>{ const d=window.__DP__; d.closeModal(); d.state().callHistory=[]; d.room().setWallNumber(0); d.room().setToyPhoneVisible(false); d.room().update666Disk({n:0,sacred:false,red:false}); d.renderAll(); }")

        # P2: phone random line (tone + line)
        v = pg.evaluate("""()=>{ const d=window.__DP__; const st=d.state(); st.deadlineIdx=4; st.ringing=true; st.callForDeadline=4; st.pendingCall=null; st.phase='roundChoice'; d.openPhoneModal(); const el=document.querySelector('.dp-phone-line'); const txt=el?el.textContent:''; const tone=el?el.className:''; d.closeModal(); return {txt, tone}; }""")
        ck('P2: 전화 모달 랜덤 픽업 대사 + 톤', len(v.get('txt', '')) > 4 and 'dp-phone-line' in v.get('tone', ''), v)

        # P2: ending cutscene good/bad & wall number
        v = pg.evaluate("""()=>{ const d=window.__DP__; const st=d.state(); st.phase='ending'; st.endingKind='good'; d.openEndingNow('good'); return true; }""")
        time.sleep(2.6)
        v = pg.evaluate("""()=>{ const c=document.getElementById('dpEndCut'); const info={ exists: !!c, cls: c?c.className:'', credits: !!document.querySelector('.dp-endcut-credits') }; const b=document.getElementById('dpEndCut'); if (b) b.click(); return info; }""")
        ck('P2: 굿 엔딩 컷신(일출+크레딧 롤)', v.get('exists') and 'is-good' in v.get('cls', '') and v.get('credits'), v)
        # close ending modal and restore roundChoice
        pg.evaluate("""()=>{ const d=window.__DP__; d.closeModal(); const st=d.state(); st.phase='roundChoice'; st.endingKind=null; st.deadlineIdx=1; st.debt=75; st.round=1; st.roundsTotal=3; d.renderAll(); }""")
        time.sleep(0.3)
        v = pg.evaluate("""()=>{ const d=window.__DP__; const st=d.state(); st.deadlineIdx=1; st.debt=75; st.round=1; st.roundsTotal=3; st.phase='ending'; st.endingKind='bad'; d.openEndingNow('bad'); return true; }""")
        time.sleep(2.6)
        v = pg.evaluate("""()=>{ const c=document.getElementById('dpEndCut'); const info={ exists: !!c, cls: c?c.className:'', caption: !!(c && c.querySelector('.dp-endcut-caption')) }; const b=document.getElementById('dpEndCut'); if (b) b.click(); return info; }""")
        ck('P2: 배드 엔딩 컷신(콘크리트 기둥+엘리베이터 슬롯)', v.get('exists') and 'is-bad' in v.get('cls', '') and v.get('caption'), v)
        pg.evaluate("""()=>{ const d=window.__DP__; d.closeModal(); const st=d.state(); st.phase='roundChoice'; st.endingKind=null; st.deadlineIdx=1; st.debt=75; st.round=1; st.roundsTotal=3; st.coins=120; st.tickets=5; d.renderAll(); }""")

        # P2: lever spark + dispenseAtm no error
        v = pg.evaluate("""()=>{ const d=window.__DP__; const r=d.room(); try { r.luckSpark(); r.dispenseAtm(123); r.forceRender(); return { ok: true }; } catch(e) { return { ok: false, err: String(e) }; } }""")
        ck('P2: 레버 스파크 + ATM 배출 이펙트 실행', v.get('ok') is True, v)
        time.sleep(0.7)

        # P2: marquee
        v = pg.evaluate("""()=>{ const d=window.__DP__; const st=d.state(); st.deadlineIdx=3; st.debt=666; st.roundsTotal=3; st.round=2; d.updateRoomDisplays(); return { mq: d.reels && d.reels.marquee }; }""")
        ck('P2: 릴 상단 666 마퀴 세팅(D3)', '666 ◆' in (v.get('mq') or ''), v)

        # ── Screenshots (1024) ──
        pg.evaluate("""()=>{ const d=window.__DP__; const st=d.state(); st.deadlineIdx=1; st.debt=75; st.round=1; st.roundsTotal=3; st.coins=120; st.tickets=5; st.phase='roundChoice'; st.card=null; st.redRejected=1; st.callHistory=[]; d.renderAll();
            const r=d.room(); r.focus('overview'); r.jumpTo('overview'); r.pump(25,0.05); r.forceRender(); }""")
        time.sleep(0.5); shot(pg, f'{OUT}/overview_1024.png')
        for cam, name in [('slot', 'slot_zoom_1024'), ('shop', 'shop_zoom_1024'), ('atm', 'atm_zoom_1024'), ('tickets', 'keybox_atm_1024'), ('phone', 'phone_zoom_1024')]:
            pg.evaluate("(c)=>{ const r=window.__DP__.room(); r.focus(c); r.jumpTo(c); r.pump(25,0.05); r.forceRender(); }", cam)
            time.sleep(0.45); shot(pg, f'{OUT}/{name}.png')
        # toy phone + 666 disk 3D shot at slot
        pg.evaluate("""()=>{ const d=window.__DP__; const st=d.state(); st.callHistory=['n_jackpot2']; st.redRejected=2; d.renderAll(); const r=d.room(); r.setToyPhoneVisible(true); r.update666Disk({ n: 2, sacred: false, red: false }); r.focus('slot'); r.jumpTo('slot'); r.pump(25,0.05); r.forceRender(); }""")
        time.sleep(0.45); shot(pg, f'{OUT}/toy_phone_1024.png')
        # 666 disk strip (camera lo.ok at slot)
        # wall number shot (overview with goodEndings=2)
        pg.evaluate("""()=>{ const d=window.__DP__; const r=d.room(); r.setToyPhoneVisible(false); r.update666Disk({n:0,sacred:false,red:false}); const st=d.state(); st.callHistory=[]; st.redRejected=0; r.setWallNumber(2); r.focus('overview'); r.jumpTo('overview'); r.pump(25,0.05); r.forceRender(); }""")
        time.sleep(0.45); shot(pg, f'{OUT}/wall_number_overview_1024.png')
        pg.evaluate("()=>{ const r=window.__DP__.room(); r.setWallNumber(0); r.forceRender(); }")

        # performance: idle 2s render delta 0
        pg.evaluate("()=>{ const r=window.__DP__.room(); r.focus('overview'); r.jumpTo('overview'); r.pump(20,0.05); r.forceRender(); }")
        time.sleep(0.6)
        a = pg.evaluate("()=>window.__DP__.room().renderInfo().renders")
        time.sleep(2.0)
        b2 = pg.evaluate("()=>window.__DP__.room().renderInfo().renders")
        ck('perf: 정지 2초 렌더 0회', a == b2, f'{a}->{b2}')

        # ── 390×844 ──
        pg.set_viewport_size({'width': 390, 'height': 844}); time.sleep(0.7)
        pg.evaluate("()=>{ const d=window.__DP__; const r=d.room(); r.setAdaptive(false); r.setQuality(0); r.focus('overview'); r.jumpTo('overview'); r.pump(25,0.05); r.forceRender(); }")
        time.sleep(0.5); shot(pg, f'{OUT}/overview_390x844.png')
        pg.evaluate("()=>{ const r=window.__DP__.room(); r.focus('slot'); r.jumpTo('slot'); r.pump(25,0.05); r.forceRender(); }")
        time.sleep(0.45); shot(pg, f'{OUT}/slot_zoom_390x844.png')

        # ── 844×390 ──
        pg.set_viewport_size({'width': 844, 'height': 390}); time.sleep(0.7)
        pg.evaluate("()=>{ const d=window.__DP__; const r=d.room(); r.setAdaptive(false); r.setQuality(0); r.focus('slot'); r.jumpTo('slot'); r.pump(25,0.05); r.forceRender(); }")
        time.sleep(0.45); shot(pg, f'{OUT}/slot_zoom_844x390.png')
        pg.evaluate("()=>{ const r=window.__DP__.room(); r.focus('shop'); r.jumpTo('shop'); r.pump(25,0.05); r.forceRender(); }")
        time.sleep(0.45); shot(pg, f'{OUT}/shop_zoom_844x390.png')
        pg.evaluate("()=>{ const r=window.__DP__.room(); r.focus('overview'); r.jumpTo('overview'); r.pump(25,0.05); r.forceRender(); }")
        time.sleep(0.45); shot(pg, f'{OUT}/overview_844x390.png')

        # console errors final
        ck('전체 콘솔 에러 0', len(errs) == 0, '; '.join(errs[:3]))
        b.close()

    npass = sum(1 for r in results if r['ok']); nfail = len(results) - npass
    print(f'\n=== DEBT PIT v2.5.1 QA: {npass} PASS / {nfail} FAIL ===')
    json.dump({'pass': npass, 'fail': nfail, 'results': results}, open(RES, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    return 0 if nfail == 0 else 1


if __name__ == '__main__':
    sys.exit(main())
