// DEBT PIT v2.4 engine suite — P0/P1 규칙 + 기억 카드 + 서랍/시체/엔딩 + 수정자 획득 경로
() => {
  const d = window.__DP__; const g = d.game; const DATA = d.data; const ENG = d.engine;
  const out = [];
  const rec = (name, ok, detail) => out.push({ name, ok: !!ok, detail: String(detail == null ? '' : (typeof detail === 'string' ? detail : JSON.stringify(detail))).slice(0, 260) });
  const rndSeq = (seed) => { let s = seed >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; };
  const overrideRand = (v) => { g._oldRand = g._oldRand || g.rand; g.rand = typeof v === 'function' ? v : () => v; };
  const restoreRand = () => { if (g._oldRand) { g.rand = g._oldRand; g._oldRand = null; } };
  const mkBlank = () => { const rng = rndSeq(4242); const A = DATA.SYMBOL_IDS; for (let t = 0; t < 5000; t++) { const gr = Array.from({ length: 15 }, () => A[Math.floor(rng() * A.length)]); if (ENG.findPatterns(gr, {}).length === 0) return gr; } return null; };
  const GHOST = (() => { const rng = rndSeq(777); for (let t = 0; t < 100000; t++) { const gr = Array.from({ length: 15 }, () => DATA.SYMBOL_IDS[Math.floor(rng() * 4)]); const h = ENG.findPatterns(gr, {}); if (h.length === 1 && h[0].id === 'line3') return gr; } return null; })();
  const fresh = (setup) => { restoreRand(); g.records.drawerKeys = [false, false, false, false]; g.records.pendingDrawers = [null, null, null, null]; g.records.cards = {}; g.records.hardUnlocked = false; g.newRun(); const r = g.run; r.introDone = true; r.phase = 'playing'; r.spinsLeft = 5; r.roundSpinIndex = 0; r.roundMode = 'most'; r.roundTickets = 1; if (typeof setup === 'function') setup(r); else if (setup) Object.assign(r, setup); return r; };
  const add = (r, id, trait) => { const def = DATA.CHARM[id]; r.charms.push({ id, charge: DATA.isButtonCharm(def) ? (def.charges || 1) : 0, trait: trait || null, uses: 0 }); g.applyCharmOnAcquire(id); };
  const spinOn = (r, grid, extra) => { r.phase = 'playing'; if (r.spinsLeft <= 0) r.spinsLeft = 1; g.force = Object.assign(grid ? { grid: grid.slice() } : {}, { six: 'none' }, extra || {}); return g.spin(); };
  const trigOf = (res, id) => (res.triggers || []).some((t) => t.charm === id);

  try {
    // ═══ P1 #7: X-CROSS 제거 · 11패턴 ═══
    rec('P1-7 X-CROSS 제거 — PATTERNS 에 x 없음', !DATA.PATTERNS.some((p) => p.id === 'x') && !DATA.PATTERN.x, DATA.PATTERNS.map((p) => p.id));
    { const gr = Array(15).fill('lemon'); const xc = [0, 4, 7, 10, 14]; // corners + center — 예전 X-CROSS
      const xgr = Array(15).fill('clover'); for (const i of xc) xgr[i] = 'cherry';
      // xgr: cherry 5칸이 X자만 만든다 → X-CROSS 는 히트 0 이어야 (line3 등 다른 패턴도 없게 검증)
      const h = ENG.findPatterns(xgr, {}); rec('P1-7 X자 배치 → X-CROSS 히트 없음', !h.some((x) => x.id === 'x'), h.map((x) => x.id + ':' + x.symbol)); }
    rec('v2.4 기본 패턴 = line3·line4·full5·vee·peak·mtn·valley·eye·jackpot (+숨김 s2)', DATA.BASE_PATTERN_IDS.length === 9 && DATA.BASE_PATTERN_IDS.every((i) => ['line3', 'line4', 'full5', 'vee', 'peak', 'mtn', 'valley', 'eye', 'jackpot'].includes(i)), DATA.BASE_PATTERN_IDS);

    // ═══ P1 #8: Luck → 무작위 N칸 ═══
    { const r = fresh(); overrideRand(0.37); const res = spinOn(r, null, { luck: 7, luckSym: 'clover' }); restoreRand();
      const cnt = res.grid.filter((s) => s === 'clover').length;
      rec('P1-8 Luck 7 → 클로버 7칸 (모양 강제 없음)', cnt === 7, [cnt, res.grid.join(',')]);
      const r2 = fresh(); overrideRand(0.11); const res2 = spinOn(r2, null, { luck: 10, luckSym: 'diamond' }); restoreRand();
      rec('P1-8 Luck 10 → 다이아 10칸 · EYE 확정 아님', res2.grid.filter((s) => s === 'diamond').length === 10 && !res2.hits.some((h) => h.id === 'eye' && h.cells.length !== 2), res2.grid.join(',')); }
    { const r = fresh(); overrideRand(0.5); const res = spinOn(r, null, { luck: 15, luckSym: 'seven' }); restoreRand();
      rec('Luck 15 → 잭팟 확정(전칸 같은 심볼)', res.hits.some((h) => h.id === 'jackpot') && res.grid.every((s) => s === 'seven'), res.hits.map((h) => h.id)); }

    // ═══ P1 #9: 전화 종류는 집는 순간 결정 ═══
    { const r = fresh({ deadlineIdx: 3, debt: 666, coins: 5000, atm: 0 });
      const out = g.clearDeadline(0);
      rec('P1-9 데드라인 클리어 → 전화는 울림만 (pendingCall null · ringing true)', out.ringing === true && r.pendingCall === null && r.ringing === true && r.phase === 'roundChoice' && r.deadlineIdx === 4, { ring: out.ringing, pc: r.pendingCall, ph: r.phase, dl: r.deadlineIdx });
      // 아직 안 집음 → 이 데드라인에서 666을 봤다면 붉은 전화
      r.phase = 'playing'; r.spinsLeft = 3; g.force = { six: 'triple' }; const sp = g.spin(); r.phase = 'roundChoice';
      const pk = g.pickUpCall();
      rec('P1-9 (a) D4 — 집기 전 이 데드라인 666 목격 → 붉은 전화', pk.ok && pk.tone === 'red' && r.phase === 'phone', pk.tone);
      rec('P1-9 (b) 붉은 전화 확인 — phase phone · 옵션 3개', r.callOptions.length === 3 && r.pendingCall === 'red' && r.callViewed === true, r.callOptions); }
    { const r = fresh({ deadlineIdx: 4, debt: 12500, coins: 99999 });
      g.clearDeadline(0);   // D5 로
      rec('P1-9 (c) D5 — 울림만 있고 종류 미정', r.ringing === true && r.pendingCall === null && r.deadlineIdx === 5 && r.deadlineHad666 === false, { ring: r.ringing, pc: r.pendingCall, dl: r.deadlineIdx });
      const pk = g.pickUpCall();
      rec('P1-9 (d) D5, 666 없음 → 일반 전화', pk.ok && pk.tone === 'normal', pk.tone);
      rec('P1-9 (e) 집어 들면 ringing 소거 · phase phone', r.ringing === false && r.phase === 'phone', [r.ringing, r.phase]); }
    { // 같은 데드라인 666 없고 전 데드라인 마지막 라운드에서 666 → 다음 데드라인 전화는 붉은
      const r = fresh({ deadlineIdx: 4, debt: 12500, coins: 99999 });
      r.phase = 'playing'; r.round = r.roundsTotal; r.spinsLeft = 1; g.force = { six: 'triple' }; g.spin(); g.endRound();   // 마지막 라운드 666 → deadlineEnd → clearDeadline?
      // endRound → deadlineEnd → clearDeadline → advanceDeadline(D5) + prepareCall(5)
      const pk = g.pickUpCall();
      rec('P1-9 (f) 직전 라운드 666 → 다음 데드라인 붉은 전화', pk.ok && pk.tone === 'red' && r.lastRoundHad666 === true, { tone: pk.tone, lr: r.lastRoundHad666, dl: r.deadlineIdx, ph: r.phase }); }

    // ═══ P1 #10: 성역 이후 전화 — 조건부(999/666/붉은 차례)만 백색 ═══
    { const r = fresh({ deadlineIdx: 4, debt: 12500, coins: 99999 }); r.sacredMode = true;
      g.clearDeadline(0);
      const pk = g.pickUpCall();
      rec('P1-10 (a) 성역 + 조건 없음(D5) → 일반 전화', pk.ok && pk.tone === 'normal', { tone: pk.tone, dl: r.deadlineIdx, h666: r.deadlineHad666, h999: r.deadlineHad999, l666: r.lastRoundHad666, l999: r.lastRoundHad999 }); }
    { const r = fresh({ deadlineIdx: 4, debt: 12500, coins: 99999 }); r.sacredMode = true;
      g.clearDeadline(0);   // D5
      r.phase = 'playing'; r.spinsLeft = 3; g.force = { six: 'triple' }; const sp = g.spin(); r.phase = 'roundChoice';
      const pk = g.pickUpCall();
      rec('P1-10 (b) 성역 + 999(666 자리) 목격 → 백색 전화', pk.ok && pk.tone === 'white' && sp.sacred999 === true, { tone: pk.tone, s999: sp.sacred999 }); }
    { const r = fresh({ deadlineIdx: 6, debt: 33333, coins: 999999 }); r.sacredMode = true;
      g.clearDeadline(0);  // D7 강제 붉은 차례
      const pk = g.pickUpCall();
      rec('P1-10 (c) 성역 + D7(붉은 차례) → 성스러운(백색) 전화', pk.ok && pk.tone === 'white', { tone: pk.tone, dl: r.deadlineIdx }); }
    { const r = fresh({ deadlineIdx: 6, debt: 33333, coins: 999999 }); r.redRejected = 3;
      g.clearDeadline(0);  // D7
      const pk = g.pickUpCall();
      rec('D3·D7 3회 거절 → 백색 전화(성역 진입)', pk.ok && pk.tone === 'white', pk.tone);
      r.phase = 'phone'; const chosen = g.chooseCall(r.callOptions[0]);
      rec('백색 전화 계약 → sacredMode true · phase roundChoice 유지(데드라인 유지)', r.sacredMode === true && r.phase === 'roundChoice' && r.deadlineIdx === 7, { sacred: r.sacredMode, ph: r.phase, dl: r.deadlineIdx }); }
    { const r = fresh({ deadlineIdx: 2, debt: 200, coins: 9999 }); add(r, 'pocket_notebook');
      g.clearDeadline(0); const pk = g.pickUpCall();
      rec('D3 강제 붉은 전화 + 낡은 수첩 → 선택지 4개', pk.tone === 'red' && r.callOptions.length === 4, { tone: pk.tone, n: r.callOptions.length }); }

    // ═══ P1 #11: 붉은 버튼 충전 — 발동 시 전부 소모 · 라운드 종료 +1 ═══
    { const r = fresh(); add(r, 'iron_knuckle'); r.charms[0].charge = 2; r.deadlineIdx = 3;
      const u = g.useButtonCharm(0);
      rec('P1-14 (a) 버튼 발동 시 충전 전부 소모 (2 → 0)', u.ok && r.charms[0].charge === 0, [u.ok, r.charms[0].charge]); }
    { const r = fresh({ round: 1, roundsTotal: 3, roundTickets: 1 }); add(r, 'drip_candle'); r.charms[0].charge = 0; r.phase = 'playing'; r.spinsLeft = 1; r.roundSpinIndex = 1;
      g.endRound();
      rec('P1-14 (b) 라운드 종료 시 버튼 유물 +1 충전 (chargeAll(99) 제거)', r.charms[0].charge === 1, r.charms[0].charge); }
    { const r = fresh(); add(r, 'snap_lemon'); rec('P1-14 (c) 사진 유물 요구 충전 4', DATA.CHARM.snap_lemon.charges === 4 && r.charms[0].charge === 4, [DATA.CHARM.snap_lemon.charges, r.charms[0].charge]); }
    { const r = fresh(); add(r, 'snap_seven'); add(r, 'snap_vault'); rec('P1-14 (d) 신규 사진 2종(금고·7) 충전 4', DATA.CHARM.snap_seven.charges === 4 && DATA.CHARM.snap_vault.charges === 4); }
    { const r = fresh(); add(r, 'drip_candle'); add(r, 'red_big_button'); r.charms[0].charge = 1;
      const u = g.useButtonCharm(0); rec('★16 빨간 대단추 — 버튼 유물 1회 더 발동 (Luck +4 ×2 = +8)', u.ok && r.pendingLuck === 8, [u.ok, r.pendingLuck, u.text]); }
    { const r = fresh(); add(r, 'sacred_heart'); add(r, 'drip_candle'); r.charms[1].charge = 2; overrideRand(0.1); const u = g.useButtonCharm(1); restoreRand();
      rec('149 성스러운 심장 — 50% 충전 미소모', u.ok && r.charms[1].charge === 2, [u.ok, r.charms[1].charge, u.text]); }

    // ═══ P1 #13: drip_pipe / main_valve — 패턴 수 기준 ═══
    { const r = fresh({ atm: 200, coins: 10 }); add(r, 'drip_pipe'); overrideRand(0.99);
      const h1 = ENG.findPatterns(GHOST, {}); const res = spinOn(r, GHOST); restoreRand();
      rec('P1-13 (a) drip_pipe — 1패턴(단일 라인)으론 발동 안 함', h1.length === 1 && !trigOf(res, 'drip_pipe'), h1.map((x) => x.id)); }
    { const r = fresh({ atm: 200, coins: 10 }); add(r, 'main_valve'); overrideRand(0.99);
      const res = spinOn(r, GHOST); restoreRand();
      rec('P1-13 (b) main_valve — 1패턴이면 발동 안 함', !trigOf(res, 'main_valve')); }
    { // 3~6패턴 그리드에서는 drip_pipe(7패턴 기준) 미발동
      const four = (() => { const rng = rndSeq(1234); for (let t = 0; t < 60000; t++) { const gr = Array.from({ length: 15 }, () => ['cherry', 'lemon', 'clover'][Math.floor(rng() * 3)]); const h = ENG.findPatterns(gr, {}); if (h.length >= 3 && h.length < 7) return gr; } return null; })();
      const r = fresh({ atm: 200, coins: 10 }); add(r, 'drip_pipe'); overrideRand(0.99);
      const res = spinOn(r, four, { luck: 0 }); restoreRand();
      rec('P1-13 (c) 3~6패턴 그리드 — drip_pipe 미발동 (7패턴 미만)', !!four && res.hits.length < 7 && !trigOf(res, 'drip_pipe'), res.hits.length); }

    // ═══ P1 #15: 성역에서 방어 유물 스킵 ═══
    { const r = fresh({ deadlineIdx: 3 }); r.sacredMode = true; add(r, 'cracked_cross'); overrideRand(0);
      const res = spinOn(r, mkBlank(), { curse: true }); restoreRand();
      rec('P1-15 (a) 성역 — 금 간 십자가 방어 건너뛰고 999', res.sacred999 === true && !res.negated && g.has('cracked_cross'), [res.sacred999, res.negated, g.has('cracked_cross')]); }
    { const r = fresh({ deadlineIdx: 3 }); r.sacredMode = true; r.curseShield = 2; overrideRand(0);
      const res = spinOn(r, mkBlank(), { curse: true }); restoreRand();
      rec('P1-15 (b) 성역 — 저주 방어막도 소모되지 않음', res.sacred999 === true && r.curseShield === 2, [res.sacred999, r.curseShield]); }

    // ═══ P1 #15: 기본 Luck 보너스 — 유물 Luck 기준 ═══
    { const r = fresh({ ilsOffset: 0, spinNum: 2, deadlineIdx: 1 }); overrideRand(0.5);
      const res = spinOn(r, mkBlank()); restoreRand();
      const ils = res.luckLog.find((l) => l.k === '자연 행운 ILS');
      rec('P1-15 (c) 자연 행운만 있을 때 Luck = ILS 값 그대로 (베이스 보너스 없음)', !!ils && res.luck === ils.v, { luck: res.luck, ils }); }
    { const r = fresh({ ilsOffset: 0 }); overrideRand(0.5); const res = spinOn(r, mkBlank(), { luck: 0 }); restoreRand(); r.spinsLeft = 3; r.phase = 'playing'; r.pendingLuck = 7; r.blankStreak = 0; r.ilsOffset = 0; overrideRand(0.5); const res2 = g.spin(); restoreRand();
      rec('P1-15 (d) 유물 Luck 7 + rand 0.5(≥1/6) → 7 그대로', res2.luck === 7 && !res2.spark, [res2.luck, res2.luckLog]); }
    { const r = fresh({ ilsOffset: 0 }); r.phase = 'playing'; r.spinsLeft = 3; r.pendingLuck = 7; r.blankStreak = 0; overrideRand(0.1); const res = g.spin(); restoreRand();
      rec('P1-15 (e) 유물 Luck 7 + rand 0.1(<1/6) → 베이스 보너스 +1 = 8', res.luck === 8 && !res.spark, [res.luck, res.spark]); }

    // ═══ P1 #15: 구원 성공 후 startRound 차단 ═══
    { const r = fresh({ roundsTotal: 3, round: 4, coins: 0, atm: 0, debt: 75 }); r.phase = 'roundChoice';
      const s = g.startRound('most'); rec('P1-15 (f) 라운드 초과(구원 후) startRound 차단', s.error === 'DEADLINE_END', s); }
    { const r = fresh(); add(r, 'rusty_anchor'); r.phase = 'countdown'; r.countdownUntil = Date.now() + 9000; r.round = 4; r.roundsTotal = 3;
      const u = g.useAnchorRescue(); rec('녹슨 닻 — 라운드 +2 (roundsLeft 2) 후 폐기', u.ok && r.roundsTotal === 5 && r.round === 4 && !g.has('rusty_anchor'), [r.round, r.roundsTotal]); }

    // ═══ P1 #15: 서랍 열쇠 런당 1개 제한 ═══
    { const r = fresh({ deadlineIdx: 5, debt: 33333, coins: 99999 });
      const o1 = g.clearDeadline(0);
      rec('서랍 열쇠 D5 → #1 열쇠 획득 · 영구 해금 (다음 데드라인 D6)', o1.key === 1 && g.records.drawerKeys[0] === true && r.keysEarned.length === 1 && r.deadlineIdx === 6, { key: o1.key, keys: g.records.drawerKeys, dl: r.deadlineIdx });
      r.debt = 66666; r.coins = 999999;
      const o2 = g.clearDeadline(0);
      rec('서랍 열쇠 런당 1개 — D6 클리어해도 추가 열쇠 없음', !o2.key && r.keysEarned.length === 1 && g.records.drawerKeys[1] === false, { key: o2.key, keys: g.records.drawerKeys }); }
    { const r2 = fresh({ deadlineIdx: 6, debt: 66666, coins: 999999 }); g.records.drawerKeys = [true, true, false, false]; const o2 = g.clearDeadline(0);
      rec('이미 열린 서랍 #2 는 다시 지급하지 않음 (열쇠 없음)', !o2.key && g.records.drawerKeys[1] === true, [o2.key, g.records.drawerKeys]);
      const r3 = fresh({ deadlineIdx: 6, debt: 66666, coins: 999999 }); g.records.drawerKeys = [true, false, false, false]; const o3 = g.clearDeadline(0);
      rec('이번 런 첫 열쇠는 D6 → 서랍 #2', o3.key === 2 && g.records.drawerKeys[1] === true, [o3.key, g.records.drawerKeys]); }

    // ═══ P1 #12: rt 명시 고정 ═══
    { const bad = DATA.GENERAL_CHARMS.filter((c) => !Number.isInteger(c.rt) || c.rt < 0 || c.rt > 6);
      rec('P1-12 상점 160종 전부 rt 명시(0..6 정수)', DATA.GENERAL_CHARMS.length === 160 && bad.length === 0, bad.slice(0, 5).map((c) => c.id));
      rec('P1-12 sticky_label rt 5 (전설 65%) · RT_FIXED 표 사용', DATA.CHARM.sticky_label.rt === 5 && DATA.rtFor({ rarity: 'legend', price: 5 }) === 5 && DATA.rtFor({ rarity: 'normal', price: 1 }) === 0, [DATA.CHARM.sticky_label.rt]);
      const dist = {}; for (const c of DATA.GENERAL_CHARMS) dist[c.rt] = (dist[c.rt] || 0) + 1;
      rec('P1-12 rt 분포 기록', dist[0] > 0 && dist[5] > 0, dist); }

    // ═══ P1 #16: r_debt 제거 ═══
    rec('P1-16 CALLS.red 8종 · r_debt 제거', DATA.CALLS.red.length === 8 && !DATA.CALLS.red.some((c) => c.id === 'r_debt') && !DATA.CALL_BY_ID.r_debt, DATA.CALLS.red.map((c) => c.id));

    // ═══ P0 #3: 슬롯 기본 7 · 상한 20 ═══
    { g.newRun(); rec('P0-3 유물 슬롯 기본 7 · 상한 33 (v2.4.1 1.1 패치)', g.run.slots === 7 && DATA.BASE_SLOTS === 7 && DATA.MAX_SLOTS === 33, g.run.slots);
      const r = fresh(); for (let k = 0; k < 20; k++) add(r, 'old_deed'); add(r, 'old_cabinet_key'); add(r, 'tin_shed');
      rec('슬롯 상한 33 클램프', r.slots === 33, r.slots);
      const r2 = fresh(); add(r2, 'red_big_button'); add(r2, 'town_mic'); rec('★16·★18 슬롯 -1 페널티 (7→6→5)', r2.slots === 5, r2.slots); }

    // ═══ P0 #4: 성역 유물 10종+ · S형 2연 천사의 손 ═══
    rec('P0-4 성역 유물 = 10종 이상 (원작 #146~#155 + 백색 초)', DATA.SACRED_CHARM_IDS.length === 11 && ['angel_hand', 'god_eye', 'holy_spirit', 'sacred_heart', 'halo_glow', 'blood', 'flesh', 'halo_ring', 'rib', 'wheel', 'white_candle'].every((id) => DATA.CHARM[id] && DATA.CHARM[id].kind === 'sacred'), DATA.SACRED_CHARM_IDS);
    { const r = fresh(); r.sacredMode = true; const res0 = spinOn(r, Array(15).fill('clover'), { six: 'none' });
      rec('P0-4 성역 진입만으론 S형 2연 미개방', !res0.hits.some((h) => h.id === 's2'), res0.hits.map((h) => h.id));
      add(r, 'angel_hand'); rec('천사의 손 — 버튼 유물(충전 1)', DATA.isButtonCharm(DATA.CHARM.angel_hand) && r.charms[0].charge === 1);
      const u1 = g.useButtonCharm(0); const s1 = r.s2Unlocked.length; r.charms[0].charge = 1;
      const u2 = g.useButtonCharm(0); r.charms[0].charge = 1; const u3 = g.useButtonCharm(0); r.charms[0].charge = 1;
      const u4 = g.useButtonCharm(0);
      rec('천사의 손 3회 → S형 2연 3종 영구 개방 · 4회째 MAX', u1.ok && u2.ok && u3.ok && s1 === 1 && r.s2Unlocked.length === 3 && u4.error === 'MAX', [r.s2Unlocked, u4]); }
    { // s2 판정: 큰 패턴에 덮이지 않은 인접 2연
      const gr = Array(15).fill('clover'); gr[6] = 'cherry'; gr[7] = 'cherry'; gr[12] = 'cherry'; gr[8] = 'cherry';
      // clover 전칸 → 잭팟 → s2 무용
      const hsJack = ENG.findPatterns(Array(15).fill('clover'), { s2: ['hs', 'vs', 'ds'] });
      rec('S형 2연 — 잭팟 안에선 무용', !hsJack.some((h) => h.id === 's2'), hsJack.filter((h) => h.id === 's2').length);
      const blank2 = mkBlank(); const pairs = DATA.S2_TYPES.hs; let found = null;
      for (const [a, b] of pairs) { const t = blank2.slice(); t[a] = 'seven'; t[b] = 'seven'; const h0 = ENG.findPatterns(t, {}); if (h0.length === 0) { found = { t, a, b }; break; } }
      if (found) { const hNo = ENG.findPatterns(found.t, {}); const hYes = ENG.findPatterns(found.t, { s2: ['hs'] });
        rec('S형 2연 — 개방한 종류만 · 큰 패턴 없으면 인접 2연 발동(×0.5)', hNo.length === 0 && hYes.some((h) => h.id === 's2' && h.val === 0.5), [hNo.length, hYes.length]); }
      else rec('S형 2연 — (테스트 그리드 생성 실패)', false); }

    // ═══ 성역 유물 효과 ═══
    { const r = fresh(); r.sacredMode = true; add(r, 'holy_spirit'); add(r, 'lucky_wire'); overrideRand(0.99);
      const res = spinOn(r, mkBlank(), { curse: true }); restoreRand();
      rec('148 성령 — 999 득점 시 장착 유물에 무작위 각인', res.sacred999 === true && r.charms.some((c) => c.trait), r.charms.map((c) => c.trait)); }
    { const r = fresh(); r.sacredMode = true; add(r, 'halo_ring'); overrideRand(0.99);
      const res = spinOn(r, mkBlank(), { curse: true }); restoreRand();
      rec('153 빛의 고리 — 999 득점 시 이번 라운드 패턴 재발동 +1', res.sacred999 === true && r.retrigRound === 1, r.retrigRound); }
    { const r = fresh(); r.sacredMode = true; add(r, 'rib'); overrideRand(0.99);
      const res = spinOn(r, mkBlank(), { curse: true }); restoreRand();
      rec('154 갈비뼈 — 999 득점 시 이번 라운드 패턴 배수 ×2', res.sacred999 === true && r.roundPatMul === 2, r.roundPatMul); }
    { const r = fresh(); r.sacredMode = true; add(r, 'wheel'); overrideRand(0.99);
      const res = spinOn(r, mkBlank(), { curse: true }); restoreRand();
      const pend = r.jackpotPending; r.spinsLeft = 3; r.phase = 'playing'; g.force = { six: 'none', luckSym: 'diamond' }; const res2 = g.spin();
      rec('155 수레바퀴 — 999 후 다음 스핀 잭팟 확정', res.sacred999 === true && pend === 1 && res2.hits.some((h) => h.id === 'jackpot') && r.jackpotPending === 0, [pend, res2.hits.map((h) => h.id)]); }
    { const r = fresh(); add(r, 'god_eye'); overrideRand(0.99);
      const eyeGrid = (() => { const ey = DATA.PATTERN.eye.placements[0]; const gr = Array(15).fill('cherry'); const oth = ['lemon', 'clover', 'bell', 'diamond', 'vault']; let k = 0; for (let i = 0; i < 15; i++) if (!ey.includes(i)) gr[i] = oth[k++]; return gr; })();
      const res1 = spinOn(r, eyeGrid); const e1 = r.eyeEarned; r.spinsLeft = 3; r.phase = 'playing'; const res2 = spinOn(r, eyeGrid); restoreRand();
      rec('147 신의 눈 — EYE 득점마다 이번 런 EYE 수익 전액 재획득', e1 > 0 && res2.bonus >= e1 && r.eyeEarned === e1 * 2, [e1, res2.bonus, r.eyeEarned]); }
    { const r = fresh(); add(r, 'halo_glow'); overrideRand(0.99);
      const one = (() => { const rng = rndSeq(31); for (let t = 0; t < 40000; t++) { const gr = Array.from({ length: 15 }, () => DATA.SYMBOL_IDS[Math.floor(rng() * 3)]); const h = ENG.findPatterns(gr, {}); if (h.length === 1 && h[0].id === 'line4') return gr; } return null; })();
      const res = spinOn(r, one); restoreRand();
      const h2 = ENG.findPatterns(res.grid, {});
      rec('150 후광 — 1패턴이면 인접 심볼 변환(패턴 증가)', trigOf(res, 'halo_glow') && res.hits.length > 1, [res.hits.length, h2.length]); }

    // ═══ P0 #1: 심볼 수정자 획득 경로 (유물 32종) ═══
    { const r = fresh(); add(r, 'gold_seven'); rec('수정자 유물 — 황금 7 → 7에 황금 +30%p', g.modChance('seven', 'golden') === 30 && g.modChance('lemon', 'golden') === 0, g.modTable().seven); }
    { const r = fresh(); add(r, 'finger_counter'); add(r, 'two_batteries'); add(r, 'crystal_ball');
      rec('수정자 유물 — 반복/축전/연쇄 부여', g.modChance('lemon', 'repetition') === 15 && g.modChance('clover', 'battery') === 6 && g.modChance('vault', 'chain') === 12, g.modTable()); }
    { const r = fresh(); add(r, 'tile_brick'); add(r, 'piece_tuba'); add(r, 'gold_clover');
      rec('수정자 유물 — 징표·권표·황금', g.modChance('lemon', 'token') === 20 && g.modChance('seven', 'ticket') === 20 && g.modChance('clover', 'golden') === 20); }
    { const r = fresh(); add(r, 'dealing_dealer');
      const base = g.modChance('cherry', 'token');
      // 7패턴 이상 발동 스핀 → dealerBonus +1
      const seven = (() => { const rng = rndSeq(99); for (let t = 0; t < 8000; t++) { const gr = Array.from({ length: 15 }, () => ['cherry', 'lemon'][Math.floor(rng() * 2)]); if (ENG.findPatterns(gr, {}).length >= 7) return gr; } return null; })();
      overrideRand(0.99); const res = seven ? spinOn(r, seven) : null; restoreRand();
      rec('111 속이는 딜러 — 7패턴 이상 발동마다 징표 +1%p (5→6)', base === 5 && !!res && res.hits.length >= 7 && g.modChance('cherry', 'token') === 6, [base, res && res.hits.length, g.modChance('cherry', 'token')]); }
    { const r = fresh(); add(r, 'greedy_king'); add(r, 'angry_boss');
      r.skippedTest = 1; g.clearDeadline(2);   // skipped 2 → king +4
      const r2 = g.run; // advanceDeadline reset? modBonus persists
      const k1 = r2.modBonus.king; const g1 = g.modChance('lemon', 'golden');
      g.refreshShop(true, { silent: true }); r2.tickets = 99; const off = r2.shopOffers.find((o) => !o.sold); let bought = false;
      if (off) { const b = g.buyCharm(r2.shopOffers.indexOf(off)); bought = !!b.ok; }
      rec('112 욕심쟁이 왕 — 조기 완료 스킵 2 → 황금 +4%p (3→7)', k1 === 2 && g1 === 7, [k1, g1]);
      rec('113 성난 자본가 — 유물 구매마다 권표 +1%p (5→6)', bought && r2.modBonus.boss === 1 && g.modChance('lemon', 'ticket') === 6, [bought, r2.modBonus.boss, g.modChance('lemon', 'ticket')]); }
    { const r = fresh(); add(r, 'private_tutor'); add(r, 'electrician'); add(r, 'fortune_teller');
      const c0 = g.modChance('lemon', 'repetition');
      for (let k = 0; k < 4; k++) { r.phase = 'playing'; r.spinsLeft = 1; r.round = 1; r.roundsTotal = 50; r.roundTickets = 1; r.blankStreak = 0; overrideRand(0.99); g.force = { grid: mkBlank(), six: 'none' }; g.spin(); r.spinsLeft = 1; g.endRound(); restoreRand(); }
      const has4 = [g.has('private_tutor'), g.has('electrician'), g.has('fortune_teller')]; const elec = g.modChance('clover', 'battery');
      r.phase = 'playing'; r.spinsLeft = 1; r.round = 1; r.roundsTotal = 50; r.roundTickets = 1; r.blankStreak = 0; overrideRand(0.99); g.force = { grid: mkBlank(), six: 'none' }; g.spin(); r.spinsLeft = 1; g.endRound(); restoreRand();
      rec('114~116 감소형 — 라운드 종료마다 -5/-1/-5%p · 0%면 폐기', c0 === 25 && has4[0] && has4[1] && has4[2] && elec === 1 && !g.has('private_tutor') && !g.has('electrician') && !g.has('fortune_teller'), [c0, has4, elec, [g.has('private_tutor'), g.has('electrician'), g.has('fortune_teller')]]); }
    { // 수정자 실제 발동: 황금 (100% 로 강제) → 기본값 성장
      const r = fresh(); g.run.symMod.lemon.golden = 100; overrideRand(0.99);
      const gr = (() => { const rng = rndSeq(55); for (let t = 0; t < 40000; t++) { const gg = Array.from({ length: 15 }, () => ['lemon', 'clover'][Math.floor(rng() * 2)]); const h = ENG.findPatterns(gg, {}); if (h.length === 1 && h[0].symbol === 'lemon') return gg; } return null; })();
      const res = spinOn(r, gr); restoreRand();
      rec('수정자 황금 발동 — 득점 심볼 기본값 성장 (레몬 2→4)', !!gr && res.mods.golden.includes('lemon') && r.symVal.lemon === 4, [r.symVal.lemon, res.mods]); }
    { // 권표 수정자: 심볼당 1회 (칸 수 아님)
      const r = fresh(); r.symMod.clover.ticket = 100; r.tickets = 10; overrideRand(0.99);
      const gr = (() => { const rng = rndSeq(56); for (let t = 0; t < 60000; t++) { const gg = Array.from({ length: 15 }, () => ['clover', 'lemon'][Math.floor(rng() * 2)]); const h = ENG.findPatterns(gg, {}); if (h.length === 1 && h[0].symbol === 'clover' && h[0].cells.length >= 4) return gg; } return null; })();
      const res = spinOn(r, gr); restoreRand();
      rec('수정자 권표 — 심볼 1개당 티켓 +1 (칸 수 아님)', !!gr && res.mods.ticket === 1 && r.tickets === 11, [res.mods.ticket, r.tickets]); }

    // ═══ P0 #6: 기억 카드 20종 · 하드 모드 ═══
    rec('P0-6 기억 카드 20종', DATA.MEMORY_CARDS.length === 20 && new Set(DATA.MEMORY_CARDS.map((c) => c.id)).size === 20);
    const withCard = (id, hard, setup) => { g.records.cards[id] = { owned: true }; if (hard) g.records.hardUnlocked = true; g.newRun(id, !!hard); const r = g.run; r.introDone = true; r.phase = 'roundChoice'; if (typeof setup === 'function') setup(r); return r; };
    { const r = withCard('M04'); rec('M04 꺼지지 않는 모니터 — 코인 27·티켓 5·라운드 1·최대 21스핀', r.coins === 27 && r.tickets === 5 && r.roundsTotal === 1 && g.startRound('most').spins === 21, [r.coins, r.tickets, r.roundsTotal, g.run.spinsLeft]); }
    { const r = withCard('M03'); const s = g.startRound('fewer'); rec('M03 멈춘 손가락 — 7라운드·라운드당 1스핀·스킵 티켓 +2', r.roundsTotal === 7 && s.ok && s.spins === 1 && s.tickets === 1, s); }
    { const r = withCard('M05'); const before = r.tickets; g.startRound('most'); const r0 = g.run; r0.round = 1; r0.roundsTotal = 50; r0.phase = 'playing'; r0.spinsLeft = 1; r0.roundTickets = 1; overrideRand(0.99); g.force = { grid: mkBlank(), six: 'none' }; g.spin(); g.endRound(); restoreRand();
      rec('M05 식은 손등 — 시작 티켓 12 · 라운드 종료 티켓 0', before === 12 && r.tickets === 12, [before, r.tickets]); }
    { const r = withCard('M06'); rec('M06 오래된 흉터 — 빚 50%(38) · ATM 15 · 코인 0', r.debt === 38 && r.atm === 15 && r.coins === 0, [r.debt, r.atm, r.coins]); }
    { const r = withCard('M08'); rec('M08 빛나는 망상 — 빚 2배(150)', r.debt === 150, r.debt); }
    { const r = withCard('M13'); const p = g.offerPrice(DATA.CHARM.lucky_wire, null); rec('M13 빼앗긴 자리 — 기본 슬롯 6 · 상점 -1T', r.slots === 6 && p === DATA.CHARM.lucky_wire.price - 1, [r.slots, p]); }
    { const r = withCard('M15'); const halved = DATA.SYMBOL_IDS.filter((s) => Math.abs(g.weights()[s] - DATA.SYMB[s].weight / 2) < 1e-6).length; rec('M15 낙제생 책상 — 무작위 2종 확률 반감', halved === 2, halved); }
    { const r = withCard('M02'); g.advanceDeadline(2); rec('M02 찢긴 쇼핑 목록 — 상점 3칸 · 데드라인 시작 무료 리롤 +2', r.shopOffers.length === 3 && r.freeRestocks >= 2, [r.shopOffers.length, r.freeRestocks]); }
    { const r = withCard('M18'); rec('M18 첫 설렘 — 시작 상점 비어 있음', r.shopOffers.length === 0, r.shopOffers.length);
      r.charms.push({ id: 'pocket_notebook', charge: 0, trait: null, uses: 0 }); g.clearDeadline(0); const r2 = g.run; r2.tickets = 99; const pk = g.pickUpCall();
      r2.callOptions = ['n_ticket5']; const before = r2.tickets; const ch = g.chooseCall('n_ticket5');
      rec('M18 첫 설렘 — 전화 능력 1회 더 발동 (티켓 +5 → +10)', pk.ok && ch.type === 'callChosen' && ch.times === 2 && r2.tickets === before + 10, [ch.times, before, r2.tickets, ch.applied && ch.applied.text]); }
    { const r = withCard('M19'); const allTrait = r.shopOffers.every((o) => { const c = DATA.CHARM[o.id]; return c.kind === 'instant' || c.kind === 'corpse' || !!o.trait; }); rec('M19 비싼 마음 — 시작 티켓 4 · 상점 전부 각인', r.tickets === 4 && allTrait, [r.tickets, r.shopOffers.map((o) => o.trait)]); }
    { const r = withCard('M17'); const banned = new Set(DATA.CARD_BANNED_CHARMS); const pool = g.shopPool().map((c) => c.id); rec('M17 잠긴 서랍 — 금지 8종 상점 풀 제외', pool.every((id) => !banned.has(id)) && pool.length < DATA.SHOP_CHARMS.length, pool.length); }
    { const r = withCard('M16'); r.deadlineIdx = 3; r.debt = 666; r.roundsTotal = 3; r.round = 3; r.phase = 'playing'; r.spinsLeft = 1; r.roundSaw666 = false; overrideRand(0.99); g.force = { grid: mkBlank() }; const res = g.spin(); restoreRand();
      rec('M16 찢어진 편지 — D3 마지막 라운드 마지막 스핀 666 보장', res.curseRolled === true && !!res.curse, [res.curseRolled, !!res.curse]); }
    { const r = withCard('M10'); r.deadlineIdx = 3; overrideRand(0.5); const c = g.curseChance(); restoreRand();
      rec('M10 재활 노트 — 666 확률 2배', Math.abs(c - 3) < 1e-6, c);
      const r3 = fresh(); r3.card = 'M10'; r3.deadlineIdx = 3; r3.roundEarned = 500; r3.coins = 1000; r3.phase = 'playing'; r3.spinsLeft = 3;
      g.force = { grid: mkBlank(), six: 'triple' }; g.spin(); const lost = r3.roundLost666;
      r3.phase = 'playing'; r3.spinsLeft = 3; g.force = { grid: Array(15).fill('clover'), six: 'none' }; const jp = g.spin();
      rec('M10 재활 노트 — 잭팟으로 666 손실 전액 회수', lost === 500 && jp.bonus >= 500 && r3.roundLost666 === 0 && jp.hits.some((h) => h.id === 'jackpot'), [lost, jp.bonus]); }
    { const r = withCard('M09'); r.deadlineIdx = 3; r.phase = 'playing'; r.roundMode = 'most'; overrideRand(0.5); const cMost = g.curseChance(); r.roundMode = 'fewer'; const cFew = g.curseChance(); restoreRand();
      rec('M09 첫 번째 선택 — Most 666 ×2 · Fewer ×0.5', Math.abs(cMost - 3) < 1e-6 && Math.abs(cFew - 0.75) < 1e-6, [cMost, cFew]); }
    { const r = withCard('M12'); r.atm = 1000; r.round = 1; r.roundsTotal = 3; r.phase = 'playing'; r.spinsLeft = 1; r.roundTickets = 1; overrideRand(0.99); g.force = { grid: mkBlank(), six: 'none' }; g.spin(); const eo = g.endRound();
      const coinAfterRound = r.coins; const invest0 = r.cardInvest;
      rec('M12 저축 통장 — 라운드 종료 이자 지급 안 함(현금 0)', eo.interest === 0 && r.interestRate === 7, [eo.interest]);
      r.phase = 'playing'; r.round = 99; r.roundsTotal = 99; r.phase = 'playing'; const out = g.endRound();
      rec('M12 저축 통장 — 데드라인 종료 시 이자 지급 + 다음 이자 +2%p', out.interest === 0 && r.cardInvest === invest0 + 2, [invest0, r.cardInvest]); }
    { // M12 실제 이자 지급은 clearDeadline 에서
      const r = withCard('M12'); r.atm = 1000; r.coins = 99999; r.deadlineIdx = 1; r.debt = 75; r.cardInvest = 4;
      const before = r.coins - 3 * DATA.spinCostFor(2);
      const o = g.clearDeadline(0);
      rec('M12 저축 통장 — 데드라인 종료 이자(7+4=11%) 지급', (() => { return (o.triggers || []).some((t) => /저축 통장/.test(t.text)) && r.cardInvest === 6; })(), o.triggers.filter((t) => /저축/.test(t.text)).map((t) => t.text)); }
    { // M07 · M11 · M14 데드라인 종료 훅
      const r = withCard('M07', false, (rr) => { for (const id of ['old_passbook', 'copper_piggy', 'lucky_wire', 'drip_candle', 'brass_bell', 'mini_crowbar']) g.run.charms.push({ id, charge: 0, trait: null, uses: 0 }); });
      r.coins = 9999; r.deadlineIdx = 1; r.debt = 75; r.round = 1; r.roundsTotal = 3;
      const n0 = r.charms.length; const o = g.clearDeadline(0);
      rec('M07 놀이터 표적 — 유물 6개 이상이면 1개 폐기 → 무료 리롤 +2', r.charms.length === n0 - 1 && r.freeRestocks >= 2, [n0, r.charms.length, r.freeRestocks]); }
    { const r = withCard('M11'); add(r, 'lucky_wire'); add(r, 'bent_pass'); g.records.drawerKeys = [true, false, false, false]; r.drawers[0].push({ id: 'drip_candle', charge: 0, trait: null, uses: 0 });
      r.coins = 9999; r.deadlineIdx = 1; r.debt = 75; g.advanceDeadline(2); const o = g.clearDeadline(0);
      rec('M11 칠판 낙서 — 장착 1개 [불길] + 서랍 1개 무작위 각인', r.charms.some((c) => c.trait === 'omen') && !!r.drawers[0][0].trait, [r.charms.map((c) => c.trait), r.drawers[0][0].trait]); }
    { const r = withCard('M20'); add(r, 'drip_candle'); r.charms[0].charge = 1; r.phase = 'playing'; r.spinsLeft = 5;
      const u = g.useButtonCharm(0); g.endRound(); r.phase = 'playing';
      rec('M20 마지막 주사 — 버튼 1회 더 발동(Luck +8) · 라운드 종료 충전 없음', u.ok && r.charms[0] && r.charms[0].charge === 0, [u.ok, r.charms[0] && r.charms[0].charge, u.text]); }
    { // 하드 모드 — 빚 +25% 누적 (D1 0%)
      g.records.hardUnlocked = true; g.newRun(null, true); const r = g.run;
      const d1 = r.debt; g.advanceDeadline(2); const d2 = r.debt; g.advanceDeadline(3); const d3 = r.debt;
      rec('하드 모드 — D1 0% · D2 +25%(250) · D3 +50%(999)', d1 === 75 && d2 === 250 && d3 === 999, [d1, d2, d3]);
      g.newRun(null, true); g.records.drawerKeys = [true, false, false, false]; g.run.drawers[0].push({ id: 'corpse_arm_l', charge: 0, trait: null, uses: 0 }); g.run.drawers[0] = []; g.applyCharmOnAcquire('corpse_arm_l'); g.run.charms.push({ id: 'corpse_arm_l', charge: 0, trait: null, uses: 0 });
      g.advanceDeadline(2); rec('시체 조각 — 장착 1개 빚 +5% (+하드 25% → 200×1.05×1.25=263)', g.run.debt === 263, g.run.debt); }

    // ═══ P0 #2: 서랍 4칸 · 시체 조각 5종 ═══
    { const r = fresh(); add(r, 'lucky_wire'); g.records.drawerKeys = [true, false, false, false];
      r.phase = 'playing'; const e1 = g.storeToDrawer(0, 0); r.phase = 'roundChoice';
      rec('서랍 — 라운드 중 보관 불가 (PLAYING)', e1.error === 'PLAYING', e1);
      const e2 = g.storeToDrawer(0, 1); rec('서랍 — 잠긴 칸 보관 불가 (LOCKED)', e2.error === 'LOCKED', e2);
      const s = g.storeToDrawer(0, 0); rec('서랍 #1 보관 성공 (장착 0 · 서랍 1)', s.ok && r.charms.length === 0 && r.drawers[0][0].id === 'lucky_wire', s);
      const f = (() => { g.applyInstantCharm('mini_crowbar', () => {}); r.charms.push({ id: 'drip_candle', charge: 0, trait: null, uses: 0 }); return g.storeToDrawer(0, 0); })();
      rec('서랍 — 가득 찬 칸에는 보관 불가 (FULL)', f.error === 'FULL', f);
      const t = g.takeFromDrawer(0); rec('서랍 — 꺼내기 성공', t.ok && r.charms.some((c) => c.id === 'lucky_wire') && r.drawers[0].length === 0, t);
      // 패시브 원복: old_passbook 보관 → 이자율 7
      const r2 = fresh(); add(r2, 'old_passbook'); g.records.drawerKeys = [true, false, false, false]; r2.phase = 'roundChoice';
      const rate0 = g.effInterestRate(); const st = g.storeToDrawer(0, 0); const rate1 = g.effInterestRate(); const tk = g.takeFromDrawer(0); const rate2 = g.effInterestRate();
      rec('서랍 — 패시브 유물이 보관 중엔 효과 정지(이자 12→7→12)', st.ok && tk.ok && rate0 === 12 && rate1 === 7 && rate2 === 12, [rate0, rate1, rate2, st, tk]); }
    { // 666 드롭
      const r = fresh({ deadlineIdx: 3 }); g.records.drawerKeys = [true, false, false, false]; overrideRand(0);
      const res = spinOn(r, mkBlank(), { curse: true }); restoreRand();
      rec('P0-2 666 → 빈 서랍에 시체 조각 생성', !!res.curse && r.drawers[0].length === 1 && DATA.CORPSE_LIMB_IDS.includes(r.drawers[0][0].id) && Object.keys(r.corpseFound).length === 1, [r.drawers[0].map((c) => c.id), Object.keys(r.corpseFound)]); }
    { const r = fresh({ deadlineIdx: 3 }); g.records.drawerKeys = [true, false, false, false]; r.drawers[0].push({ id: 'lucky_wire', charge: 0, trait: null, uses: 0 }); overrideRand(0);
      const res = spinOn(r, mkBlank(), { curse: true }); restoreRand();
      rec('666 → 빈 서랍 없으면 서랍 유물 1개가 시체 조각으로 치환', r.drawers[0].length === 1 && DATA.CORPSE_LIMB_IDS.includes(r.drawers[0][0].id), r.drawers[0].map((c) => c.id)); }
    { const r = fresh({ deadlineIdx: 3 }); overrideRand(0); const res = spinOn(r, mkBlank(), { curse: true }); restoreRand();
      rec('666 → 서랍 미해금이면 대기 큐(corpseQueue)', r.corpseQueue.length === 1 && r.drawers.every((x) => x.length === 0), r.corpseQueue); }
    { const r = fresh({ deadlineIdx: 4, debt: 12500, coins: 99999 }); r.drawers[0].push({ id: 'corpse_arm_l', charge: 0, trait: null, uses: 0 }); r.corpseFound.corpse_arm_l = true;
      g.records.drawerKeys = [true, false, false, false]; const o = g.clearDeadline(0);
      rec('서랍 속 시체 조각은 데드라인 종료 시 삭제', r.drawers[0].length === 0, r.drawers[0]); }
    { const r = fresh({ deadlineIdx: 2, debt: 200, coins: 0, atm: 0 }); g.records.drawerKeys = [true, true, false, false];
      r.charms.push({ id: 'skull', charge: 0, trait: null, uses: 0 }); g.applyCharmOnAcquire('skull'); r.charms.push({ id: 'corpse_arm_r', charge: 0, trait: null, uses: 0 }); g._markCorpseFound('corpse_arm_r'); g._markCorpseFound('skull');
      g.advanceDeadline(3);
      rec('해골 — 데드라인 시작 시 다른 시체 조각 수만큼 빈 서랍에 무료 유물', r.drawers[0].length === 1 && !!DATA.CHARM[r.drawers[0][0].id], r.drawers[0].map((c) => c.id)); }
    { const r = fresh(); r.charms.push({ id: 'corpse_arm_l', charge: 0, trait: null, uses: 0 }); g.applyCharmOnAcquire('corpse_arm_l');
      const s = g.sellCharm(0); rec('시체 조각 — 폐기 불가(UNSELLABLE)', s.error === 'UNSELLABLE', s);
      rec('시체 조각 5종 등록 (사지 4 + 해골)', DATA.CORPSE_IDS.length === 5 && DATA.CORPSE_CHARMS.every((c) => c.kind === 'corpse' && c.slot !== 0), DATA.CORPSE_IDS); }

    // ═══ P0 #5: 엔딩 2종 분기 + ENDLESS ═══
    { // D9 클리어는 더 이상 자동 엔딩 아님
      const r = fresh({ deadlineIdx: 9, debt: 1000000, coins: 9e6, atm: 0 }); g.records.drawerKeys = [true, true, true, true];
      const o = g.clearDeadline(0);
      rec('P0-5 D9 클리어 → 자동 엔딩 제거 · D10(ENDLESS)로 진행', r.phase === 'roundChoice' && r.deadlineIdx === 10 && !o.ending, { ph: r.phase, dl: r.deadlineIdx }); }
    { // 조건: 서랍 4 해금 + 시체 5 발견 → 3 데드라인 뒤(최소 D7)
      const r = fresh({ deadlineIdx: 4, debt: 12500, coins: 99999 }); g.records.drawerKeys = [true, true, true, true];
      for (const id of DATA.CORPSE_IDS) r.corpseFound[id] = true;
      const o = g.clearDeadline(0);   // D5 → keyOfferAt = max(8, 4+3)=8 (v2.4.1 A2)
      rec('P0-5 조건 완성(D4) → keyOfferAt = 8', r.keyOfferAt === 8 && !o.keyOffer, [r.keyOfferAt, o.keyOffer]);
      r.deadlineIdx = 8; r.debt = 200000; r.coins = 9999999;
      const o2 = g.clearDeadline(0);   // D8 클리어 → 제안
      rec('P0-5 D8 클리어 → 해골 열쇠 제안 (배드)', r.keyOffer === 'skeleton' && o2.keyOffer === 'skeleton', [r.keyOffer, o2.keyOffer]);
      const acc = g.acceptKey(); rec('열쇠 수락 → keyTaken · keyType skeleton', acc.ok && r.keyTaken && r.keyType === 'skeleton', acc);
      const fin = g.openDoorWithKey(); rec('문 열기 → 배드 엔딩 · badEndings +1', fin.type === 'ending' && fin.kind === 'bad' && r.phase === 'ending' && g.records.badEndings === 1, fin); }
    { const r = fresh({ deadlineIdx: 8, debt: 200000, coins: 9999999 }); g.records.drawerKeys = [true, true, true, true]; r.sacredMode = true;
      for (const id of DATA.CORPSE_IDS) { r.corpseFound[id] = true; add(r, id); } r.keyOfferAt = 8;   // v2.4.1 A4: 5종 '장착' 전제
      const o = g.clearDeadline(0);   // D8 → holy
      rec('P0-5 성역 상태 + 시체 5종 장착 → 신성한 열쇠 제안 (굿)', r.keyOffer === 'holy' && o.keyOffer === 'holy', r.keyOffer);
      g.acceptKey(); const fin = g.openDoorWithKey();
      rec('문 열기 → 굿 엔딩 · goodEndings +1 (벽 거대 숫자)', fin.kind === 'good' && g.records.goodEndings === 1, fin); }
    { // v2.4.1 A4: 성역이라도 시체 조각을 장착하지 않았으면 신성한 열쇠가 아니다
      const r = fresh({ deadlineIdx: 8, debt: 200000, coins: 9999999 }); g.records.drawerKeys = [true, true, true, true]; r.sacredMode = true;
      for (const id of DATA.CORPSE_IDS) r.corpseFound[id] = true; r.keyOfferAt = 8;
      const o = g.clearDeadline(0);
      rec('P0-5 성역이어도 시체 5종 미장착 → 해골 열쇠 (배드 조건)', r.keyOffer === 'skeleton' && o.keyOffer === 'skeleton' && g.canGoodEnding() === false, r.keyOffer); }
    { // 키를 안 받고 성역 진입 → 다음 데드라인 제안이 신성한 열쇠로 변신
      const r = fresh({ deadlineIdx: 8, debt: 200000, coins: 9999999 }); g.records.drawerKeys = [true, true, true, true];
      for (const id of DATA.CORPSE_IDS) { r.corpseFound[id] = true; add(r, id); } r.keyOfferAt = 8;
      const o1 = g.clearDeadline(0); const t1 = r.keyOffer; r.keyOffer = null;   // 받지 않음 · advanceDeadline 이후 r.deadlineIdx=9
      r.sacredMode = true; r.coins = 9999999; r.debt = 200000; const o2 = g.clearDeadline(0);
      rec('열쇠를 안 받고 성역 진입 → 다음 제안은 신성한 열쇠', t1 === 'skeleton' && o2.keyOffer === 'holy', [t1, o2.keyOffer]); }
    { // 카드로 엔딩 → 골든 + 하드 해금
      const r = withCard('M11'); g.records.drawerKeys = [true, true, true, true]; r.corpseFound = Object.fromEntries(DATA.CORPSE_IDS.map((id) => [id, true])); r.keyOfferAt = 7; r.deadlineIdx = 7; r.debt = 200000; r.coins = 99999999;
      g.clearDeadline(0); g.acceptKey(); const fin = g.openDoorWithKey();
      rec('카드로 엔딩 → 골든 홀로그래픽 · 하드 모드 해금', fin.type === 'ending' && g.records.cards.M11.golden === true && g.records.hardUnlocked === true, [g.records.cards.M11, g.records.hardUnlocked]); }
    { // ending 후 ENDLESS 계속
      const r = fresh({ deadlineIdx: 7, debt: 200000, coins: 99999999 }); g.records.drawerKeys = [true, true, true, true]; r.corpseFound = Object.fromEntries(DATA.CORPSE_IDS.map((id) => [id, true])); r.keyOfferAt = 7;
      g.clearDeadline(0); g.acceptKey(); g.openDoorWithKey(); const ph0 = r.phase;
      const ce = g.continueEndless();
      rec('P0-5 엔딩 후 ENDLESS 무한 모드 계속 (phase ending → roundChoice · D+1)', ph0 === 'ending' && ce.type === 'advanceCall' && r.phase === 'roundChoice' && r.deadlineIdx === 9, [ph0, ce.type, r.phase, r.deadlineIdx]); }

    // ═══ P0 #6: 메모리 팩 ═══
    { const r = fresh({ deadlineIdx: 2, debt: 200, coins: 500, atm: 0 }); r.phase = 'roundChoice';
      g.records.drawerKeys = [false, false, false, false];
      const c0 = g.canMemoryPack();
      g.records.drawerKeys = [true, true, false, false];
      const c1 = g.canMemoryPack();
      const r2 = g.claimMemoryPack();
      rec('P0-6 메모리 팩 — 서랍 #2 해금 전 불가 · 해금 후 조건 충족 시 수락', c0 === false && c1 === true && r2.ok !== false && r2.type === 'memoryPack' && g.records.packs === r2.packs && r2.packs === 1, [c0, c1, r2.packs, r2.cards, g.records.packs]);
      rec('메모리 팩 수락 → 다음 데드라인으로 넘어감 (D3)', r.deadlineIdx === 3, r.deadlineIdx);
      const owned = Object.keys(g.records.cards).length;
      rec('메모리 팩 → 새 기억 카드 1장 해금', owned === 1 || (r2.cards && r2.cards.length === 1), [owned, r2.cards]); }
    { const r = fresh({ deadlineIdx: 2, debt: 200, coins: 500, atm: 50 }); r.phase = 'roundChoice'; g.records.drawerKeys = [true, true, false, false];
      rec('메모리 팩 — 예치금이 있으면(보유 코인만으로 완납 불가) 불가', g.canMemoryPack() === false, g.canMemoryPack()); }
    { // 하드 모드 팩 ×2
      const r = fresh({ deadlineIdx: 2, debt: 200, coins: 500, atm: 0 }); g.records.hardUnlocked = true; r.hard = true; r.phase = 'roundChoice'; g.records.drawerKeys = [true, true, false, false];
      const r2 = g.claimMemoryPack(); rec('메모리 팩 — 하드 모드 2배 지급', r2.packs === 2, r2.packs); }

    // ═══ 나머지 ★·확장 유물 스팟 체크 (전수는 charm probe) ═══
    { const r = fresh({ deadlineIdx: 2, debt: 200, coins: 100 }); g.records.drawerKeys = [true, false, false, false];
      const l0 = r.charms.length; g.applyInstantCharm('crumpled_briefcase', () => {}); rec('★30 구겨진 서류가방 — 현재 빚의 30% 획득 (+60)', r.coins === 160, r.coins); }
    { const r = fresh({ deadlineIdx: 3, debt: 666, coins: 9999 }); add(r, 'torn_calendar'); const m0 = r.symMult; g.clearDeadline(1); rec('★31 찢어진 달력 — 스킵+1 만큼 심볼 배수 +1', r.symMult === m0 + 2, [m0, r.symMult]); }
    { const r = fresh(); add(r, 'collector_album'); add(r, 'lucky_wire', 'dream'); rec('★37 수집가의 앨범 — 각인 유물 1개당 패턴 배수 +1', g.patMultEff() === 2 + 1, g.patMultEff()); }
    { const r = fresh(); add(r, 'shopping_cart'); r.freeRestocks = 3; rec('★47 쇼핑 카트 — 무료 리롤 1개당 심볼 배수 +2', g.symMultEff() === 1 + 6, g.symMultEff()); }
    { const r = fresh(); add(r, 'shopping_cart'); g.clearDeadline(0); rec('★47 쇼핑 카트 — 매 데드라인 시작 무료 리롤 +1', r.freeRestocks === 1, r.freeRestocks); }
    { const r = fresh(); add(r, 'canned_sardine'); rec('통조림 정어리 — 재판매가 2배 (1T→2T)', g.sellValue(r.charms[0]) === 2, g.sellValue(r.charms[0])); }
    { const r = fresh(); add(r, 'recorded_voicemail'); r.phoneRerollTotal = 3; rec('녹음된 음성 메시지 — 전화 리롤 횟수만큼 심볼 배수 +1', g.symMultEff() === 1 + 3, g.symMultEff()); }
    { const r = fresh(); add(r, 'town_mic'); r.tickets = 99; r.phase = 'roundChoice'; g.prepareCall(2); r.deadlineIdx = 2; r.ringing = true; r.callForDeadline = 2;
      const pk = g.pickUpCall(); const ch = g.chooseCall(r.callOptions[0]);
      rec('★18 동네 방송 마이크 — 전화 능력 1회 더 발동 (times 2)', ch.type === 'callChosen' && ch.times === 2, [ch.times, ch.applied && ch.applied.text]); }
    { const r = fresh(); add(r, 'brass_lockring'); r.phase = 'playing'; r.spinsLeft = 5; const u = g.useButtonCharm(0);
      rec('★3 황동 자물쇠 고리 — 다음 스핀 무작위 확률 유물 전부 발동 시도 플래그', u.ok && r.autoTriggerNext === true && r.charms[0].charge === 0, [u.ok, r.autoTriggerNext, u.text]); }
    { const r = fresh(); add(r, 'brass_lockring'); add(r, 'dust_pepper'); r.phase = 'playing'; r.spinsLeft = 5; g.useButtonCharm(0); overrideRand(0.99);
      const res = g.spin(); restoreRand(); rec('황동 자물쇠 고리 — 다음 스핀 20% 후추통도 확정 발동', res.luckLog.some((l) => l.k === '후추통'), res.luckLog.map((l) => l.k)); }
    { const r = fresh(); add(r, 'drip_pipe'); rec('흡수된 기존 유물 설명 갱신 (cracked_mirror EYE +4)', DATA.CHARM.cracked_mirror.desc.includes('EYE') && DATA.CHARM.black_candle.desc.includes('+3%p'), [g.patVal ? 1 : 0]);
      add(r, 'cracked_mirror'); rec('금 간 거울 — EYE 패턴값 +4', r.patVal.eye === 12, r.patVal.eye); }
    { const r = fresh(); add(r, 'black_candle'); rec('87 검은 초 — 패턴 배수 +2 · 666 +3%p', r.curseChanceAdd === 3 && r.patMult === 3, [r.curseChanceAdd, r.patMult]); }
    { const r = fresh({ deadlineIdx: 3 }); add(r, 'goats_bell'); overrideRand(0); const res = spinOn(r, mkBlank(), { curse: true }); restoreRand();
      rec('93 염소 방울 — 6 목격 시 심볼 배수 ×2 (라운드)', r.roundSymMul === 2 && g.symMultEff() === 2, [r.roundSymMul, g.symMultEff()]); }
    { const r = fresh({ deadlineIdx: 3 }); add(r, 'ash_circle'); add(r, 'drip_candle'); overrideRand(0); spinOn(r, mkBlank(), { curse: true });
      const fr = r.fruitRetrig; restoreRand(); r.spinsLeft = 3; r.phase = 'playing'; overrideRand(0.99);
      const gr = (() => { const rng = rndSeq(88); for (let t = 0; t < 40000; t++) { const gg = Array.from({ length: 15 }, () => ['cherry', 'lemon'][Math.floor(rng() * 2)]); const h = ENG.findPatterns(gg, {}); if (h.length === 1 && h[0].symbol === 'cherry') return gg; } return null; })();
      const res = spinOn(r, gr); restoreRand();
      rec('95 재 뿌린 원 — 6 목격 후 이번 라운드 레몬·체리 패턴 1회 추가 발동', fr === 1 && res.hits.length === 2 && res.hits.some((h) => h.retrig), [fr, res.hits.length]); }
    { const r = fresh(); add(r, 'main_valve'); add(r, 'drip_pipe'); rec('8·7 터진 배관/메인 밸브 설명 = 패턴 수 기준', DATA.CHARM.drip_pipe.desc.includes('7패턴') && DATA.CHARM.main_valve.desc.includes('15패턴'), [DATA.CHARM.drip_pipe.desc]); }
  } catch (e) {
    rec('__exception', false, String(e && (e.stack || e)).slice(0, 240));
  } finally {
    restoreRand();
  }
  return out;
}
