() => {
  const D = window.__DP__; const g = D.game; const DATA = D.data; const ENG = D.engine;
  const CHARM = DATA.CHARM; const out = [];
  const ck = (name, ok, detail) => out.push({ name, ok: !!ok, detail: detail === undefined ? '' : (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 160) });
  const reset = (setup) => { g.newRun(); const r = g.run; r.introDone = true; if (setup) Object.assign(r, setup); return r; };
  const add = (r, id, trait) => { const d = CHARM[id]; r.charms.push({ id, charge: d.charges || 1, trait: trait || null, uses: 0 }); g.applyCharmOnAcquire(id); return r.charms[r.charms.length - 1]; };
  const close = (a, b) => Math.abs(a - b) < 1e-6;
  const blankGrid = (() => { for (let t = 0; t < 5000; t++) { const gr = Array.from({ length: 15 }, (_, i) => DATA.SYMBOL_IDS[(i * 3 + t) % 7]); if (ENG.findPatterns(gr).length === 0) return gr; } return Array(15).fill('cherry'); })();
  const one3 = ['clover', 'clover', 'clover', 'bell', 'diamond', 'vault', 'seven', 'lemon', 'cherry', 'bell', 'diamond', 'vault', 'seven', 'lemon', 'cherry'];
  const two = ['cherry', 'cherry', 'cherry', 'lemon', 'lemon', 'clover', 'clover', 'clover', 'lemon', 'lemon', 'bell', 'diamond', 'vault', 'seven', 'diamond'];

  // ═══ 1) 엔진 버그 7건 회귀 ═══
  {
    const r = reset({ phase: 'playing', spinsLeft: 3, coins: 0, roundTickets: 1 });
    const u = g.useFreeSpin();
    ck('BUG1 useFreeSpin: 남은 스핀(3)에 무료 1스핀을 더한다 (1로 덮어쓰지 않음)', u.ok && r.spinsLeft === 4 && r.freeSpinUsed && r.freeSpinActive, [r.spinsLeft, r.freeSpinUsed]);
  }
  {
    const r = reset(); add(r, 'old_deed'); add(r, 'gran_pouch'); add(r, 'old_passbook');
    const s0 = r.slots, i0 = r.interestRate, p0 = r.pouchBonus;
    g.sellCharm(0); g.sellCharm(0); g.sellCharm(0);
    ck('BUG2 sellCharm: old_deed(+2 슬롯)·gran_pouch(+15%)·old_passbook(+5%) 전부 원복', r.slots === s0 - 2 && r.interestRate === i0 - 5 && r.pouchBonus === 0 && r.charms.length === 0, [s0, r.slots, i0, r.interestRate, p0, r.pouchBonus]);
  }
  {
    const r = reset({ deadlineIdx: 1 }); add(r, 'stopped_clock');
    for (let i = 0; i < 4; i++) { r.charms[0].charge = 1; r.phase = 'playing'; g.useButtonCharm(0); }
    const kept = g.has('stopped_clock') && r.clockUses === 4;
    g.advanceDeadline(2);
    const resetOk = r.clockUses === 0 && g.has('stopped_clock');
    r.phase = 'playing'; r.charms[0].charge = 1; for (let i = 0; i < 4; i++) { r.charms[0].charge = 1; g.useButtonCharm(0); }
    const still = g.has('stopped_clock');
    r.charms[0].charge = 1; g.useButtonCharm(0);
    ck('BUG3 stopped_clock: 데드라인마다 사용 횟수 리셋 · 한 데드라인 5회째에 폐기', kept && resetOk && still && !g.has('stopped_clock'), [kept, resetOk, still, g.has('stopped_clock')]);
  }
  {
    const r = reset({ deadlineIdx: 2, redRejected: 3, acceptedRed: false });
    const t = g.prepareCall(2); // normal at D2
    r.pendingCall = 'white'; r.callOptions = ['w_sym3', 'w_pat1', 'w_retrigger'];
    r.phase = 'phone'; const ch = g.chooseCall('w_sym3');
    const sacred = r.sacredMode && r.whiteSeen;
    const t7 = g.prepareCall(7);
    const t3 = g.prepareCall(3);
    ck('BUG4 성역 진입 후 D7·D3(붉은 전화 차례)에도 백색 전화가 온다', sacred && t7 === 'white' && t3 === 'white', [sacred, t7, t3]);
  }
  {
    const r = reset({ deadlineIdx: 9, coins: 9999999, atm: 0, debt: 1000000, round: 3, roundsTotal: 3, phase: 'playing', roundTickets: 1 });
    const e = g.endRound(); // clear D9 → ending
    const ending = r.phase === 'ending';
    const res = g.continueEndless();
    ck('BUG5 continueEndless: D10 진입 시 prepareCall 실행 (phase phone · pendingCall 존재)', ending && r.phase === 'phone' && !!r.pendingCall && r.deadlineIdx === 10 && !!res.call, [ending, r.phase, r.pendingCall, r.deadlineIdx]);
  }
  {
    const r = reset({ deadlineIdx: 3, sacredMode: true, atm: 30, interestRate: 7, roundEarned: 50, coins: 10, phase: 'playing', spinsLeft: 5 });
    g.force = { grid: one3.slice(), curse: true };
    const res = g.spin();
    const expectBonus = r.roundEarned; // 이미 2배 반영된 값
    ck('BUG6 999 2배는 이번 스핀 득점까지 포함한 라운드 누적 전체를 다시 지급', res.sacred999 && res.sacredBonus === 50 + res.total && r.roundEarned === (50 + res.total) * 2, [res.sacred999, res.sacredBonus, res.total, r.roundEarned]);
  }
  {
    const r = reset({ deadlineIdx: 3, coins: 100, atm: 30, phase: 'playing', spinsLeft: 5 });
    add(r, 'cracked_cross');
    g.rand = (() => { let n = 0; return () => { n++; return 0.9; }; })();
    g.force = { grid: blankGrid.slice(), curse: true };
    const res = g.spin();
    delete g.rand;
    ck('BUG7 666 방어: 스핀 무효화(hits=[]) 대신 6을 일반 심볼로 치환하고 득점 계속', res.negated && !res.curseBlocked && !res.curse && r.coins >= 100 && !res.curse, [res.negated, res.curseBlocked, r.coins]);
  }

  // ═══ 2) P0 핵심 규칙 5대 ═══
  {
    const r = reset({ deadlineIdx: 2, coins: 9, atm: 0, phase: 'roundChoice' });
    const s = g.startRound('most');
    ck('P0-1a 언더스핀: D2 스핀가 2 · 코인 9 → floor(9/2)=4스핀 · 티켓 +1', s.ok && s.mode === 'under' && s.spins === 4 && s.tickets === 1 && s.under, s);
    const r2 = reset({ deadlineIdx: 1, coins: 2, atm: 0, phase: 'roundChoice' });
    const s2 = g.startRound('most');
    ck('P0-1b 언더스핀: D1 코인 2(3스핀 불가) → 2스핀', s2.ok && s2.spins === 2 && s2.mode === 'under', s2);
    const r3 = reset({ deadlineIdx: 1, coins: 0, atm: 0, phase: 'roundChoice' });
    const s3 = g.startRound('free');
    ck('P0-1c 0코인 → 무료 1스핀 · 티켓 +1', s3.ok && s3.spins === 1 && s3.tickets === 1 && s3.free, s3);
  }
  {
    const r = reset();
    ck('P0-2a 시작 상태: 코인 13 · 티켓 2 · D1 빚 75 · ATM 30 선입금 · 이자 7%', r.coins === 13 && r.tickets === 2 && r.debt === 75 && r.atm === 30 && g.effInterestRate() === 7 && close(DATA.BASE_INTEREST, 7), [r.coins, r.tickets, r.debt, r.atm, g.effInterestRate()]);
    const r2 = reset({ phase: 'playing', spinsLeft: 1, roundTickets: 1, round: 1, roundsTotal: 2 });
    const c0 = r2.coins, a0 = r2.atm;
    g.endRound();
    ck('P0-2b 라운드 종료 이자: floor(30×7%)=2 를 현금(coins)으로 지급 · atm 불변(자동 복리 금지)', r2.atm === a0 && r2.coins === c0 + 2, [a0, r2.atm, r2.coins - c0]);
    const r3 = reset({ atm: 100, phase: 'playing', spinsLeft: 1, roundTickets: 1, round: 1, roundsTotal: 2 });
    g.endRound();
    ck('P0-2c 이자 7% floor 검산: 예치 100 → +7 현금', r3.coins === 13 + 7 && r3.atm === 100, [r3.coins, r3.atm]);
  }
  {
    const r = reset({ phase: 'playing', spinsLeft: 5, deadlineIdx: 2 });
    add(r, 'cheese_crumb'); add(r, 'train_whistle');
    r.blankStreak = 2; g.force = { grid: blankGrid.slice(), six: 'none' }; g.spin();
    const symOk = r.symVal.cherry === 4 && r.symVal.lemon === 4 && r.symVal.clover === 6 && r.symVal.bell === 6 && r.symVal.diamond === 10 && r.symVal.vault === 10 && r.symVal.seven === 14;
    const patOk = r.patVal.line3 === 2 && r.patVal.line4 === 4 && r.patVal.full5 === 6 && r.patVal.vex === undefined && r.patVal.vee === 8 && r.patVal.mtn === 14 && r.patVal.eye === 16 && r.patVal.jackpot === 20;
    ck('P0-3 기본값 성장: 꽝 3연속 → 심볼 +base(2/2/3/3/5/5/7) · 패턴 +base(1/2/3/4/7/8/10)', symOk && patOk, [r.symVal, r.patVal]);
    const r2 = reset(); g.applyInstantCharm('gold_lighter', () => {});
    ck('P0-3b 즉발 성장(gold_lighter)도 기본값만큼(+base)', r2.symVal.seven === 14 && r2.symVal.diamond === 10 && r2.symVal.clover === 6, r2.symVal);
    const r3 = reset({ phase: 'playing', spinsLeft: 5 }); add(r3, 'pattern_poster'); g.force = { grid: ['cherry', 'cherry', 'cherry', 'cherry', 'lemon', 'clover', 'bell', 'diamond', 'vault', 'seven', 'lemon', 'clover', 'bell', 'diamond', 'vault'], six: 'none' }; g.spin();
    ck('P0-3c Stain(pattern_poster): 4칸 이상 패턴 → 라운드 패턴값 +각자 기본값 (roundPatBaseAdd)', r3.roundPatBaseAdd >= 1, r3.roundPatBaseAdd);
    const r4 = reset({ tickets: 30 }); add(r4, 'holey_wallet');
    ck('P0-3d holey_wallet: 보유 티켓 15장마다 패턴 배수 +1 (원작 정렬)', g.patMultEff() === 1 + 2, g.patMultEff());
  }
  {
    const r = reset({ deadlineIdx: 2, tickets: 10 });
    const tone = g.prepareCall(2);
    const n0 = r.callOptions.length;
    const cost1 = g.phoneRerollCost();
    const rr1 = g.rerollCall();
    const cost2 = g.phoneRerollCost();
    const rr2 = g.rerollCall();
    ck('P0-4a 전화 리롤: 비용 max(1,D−1)=1T → +1씩 증가(2T) · 선택지 재추첨', tone === 'normal' && n0 === 3 && cost1 === 1 && cost2 === 2 && rr1.ok && rr2.ok && r.tickets === 10 - 1 - 2, [tone, n0, cost1, cost2, r.tickets]);
    const h = g.holdCall();
    const held = h.ok && r.callHeld && r.phase === 'roundChoice' && r.callOptions.length === 3;
    const pickId = r.callOptions[0]; const ch = g.chooseCall(pickId);
    ck('P0-4b 보류(잠시 후): phase roundChoice 유지 · 보류 상태에서 나중에 계약 선택 가능', held && ch.type === 'callChosen' && r.deadlineIdx === 3, [held, ch.type, r.deadlineIdx]);
    // D3 red: skip 은 스트라이크 없음, decline 은 +1
    const r2 = reset({ deadlineIdx: 2, tickets: 10 }); g.prepareCall(3);
    const redTone = r2.pendingCall;
    const sk = g.skipCall();
    const afterSkip = r2.redRejected;
    const r3 = reset({ deadlineIdx: 2, tickets: 10 }); g.prepareCall(3);
    const dc = g.declineCall();
    ck('P0-4c 무시(skip): 붉은 전화 스트라이크 없음 / 거절(decline): 스트라이크 +1', redTone === 'red' && sk.type === 'callSkipped' && afterSkip === 0 && dc.type === 'callDeclined' && r3.redRejected === 1, [redTone, sk.type, afterSkip, dc.type, r3.redRejected]);
    ck('P0-4d 전화 풀 24/9/8 · 선택지 등급 가중 5단(1/0.85/0.65/0.40/0.25)', DATA.CALLS.normal.length === 24 && DATA.CALLS.red.length === 9 && DATA.CALLS.white.length === 8 && close(DATA.CALL_GRADE_W.common, 1) && close(DATA.CALL_GRADE_W.uncommon, 0.85) && close(DATA.CALL_GRADE_W.rare, 0.65) && close(DATA.CALL_GRADE_W.ultra, 0.40) && close(DATA.CALL_GRADE_W.legend, 0.25), [DATA.CALLS.normal.length, DATA.CALLS.red.length, DATA.CALLS.white.length]);
  }
  {
    // modifiers 6
    const r = reset({ deadlineIdx: 2, atm: 200, coins: 50, phase: 'playing', spinsLeft: 5, tickets: 1 });
    add(r, 'brass_bell'); r.charms[0].charge = 0;
    const grid = ['diamond', 'diamond', 'diamond', 'lemon', 'clover', 'bell', 'vault', 'seven', 'lemon', 'clover', 'bell', 'vault', 'seven', 'lemon', 'clover'];
    for (const m of DATA.MODIFIER_IDS) r.symMod.diamond[m] = 100;
    const d0 = r.symVal.diamond, p0 = r.patVal.line3;
    g.force = { grid: grid.slice(), six: 'none' };
    const res = g.spin();
    ck('P0-5a 심볼 수정자 6종: golden 성장·token 이자 절반·ticket 티켓·repetition 재발동·battery 충전·chain 패턴값 성장', r.symVal.diamond === d0 + 5 && res.bonus >= Math.floor(res.estInt / 2) && r.tickets >= 2 && res.hits.some((h) => h.retrig) && r.charms[0].charge === 1 && r.patVal.line3 === p0 + 1 && DATA.MODIFIER_IDS.length === 6, [r.symVal.diamond - d0, res.bonus, res.estInt, r.tickets, r.charms[0].charge, r.patVal.line3 - p0]);
  }
  {
    // traits 7
    ck('P0-5b 각인 7종 데이터: 확률 합 10.5% · 가격 보정 +3/+2/−1/+1/+1/+3/+2', DATA.TRAIT_IDS.length === 7 && close(DATA.TRAIT_CHANCE_PCT, 10.5) && DATA.TRAITS.dream.price === 3 && DATA.TRAITS.mania.price === 2 && DATA.TRAITS.omen.price === -1 && DATA.TRAITS.regular.price === 1 && DATA.TRAITS.gamble.price === 1 && DATA.TRAITS.obsess.price === 3 && DATA.TRAITS.invest.price === 2, [DATA.TRAIT_IDS.length, DATA.TRAIT_CHANCE_PCT]);
    const r = reset({ deadlineIdx: 3, tickets: 20, atm: 100, coins: 5, phase: 'playing', spinsLeft: 5, roundTickets: 1, round: 1, roundsTotal: 2 });
    add(r, 'lucky_wire', 'mania'); add(r, 'bent_clip', 'dream'); add(r, 'spare_lever', 'invest'); add(r, 'punch_card', 'regular');
    const sm = g.symMultEff(), pm = g.patMultEff(), ir = g.effInterestRate(), cc = g.curseChance();
    const r2 = reset(); add(r2, 'drip_candle', 'omen'); add(r2, 'drip_candle', 'gamble'); r2.deadlineIdx = 3;
    const cc2 = g.curseChance();
    g.advanceDeadline(4);
    const fr = r2.freeRestocks;
    const obs = reset({ phase: 'playing', spinsLeft: 5 }); add(obs, 'spare_lever', 'obsess');
    g.force = { grid: two.slice(), six: 'none' }; const ores = g.spin();
    ck('P0-5c 각인 효과: 광기 심볼+2 · 큰 꿈 패턴+1 · 투자 이자+3%p · 불길 저주+0.6%p · 노름 무료리롤+1 · 집념 마지막 패턴 재발동', sm === 1 + 2 + Math.floor(r.tickets / 5) && pm === 1 + 1 && ir === 7 + 3 && close(cc, 1.5) && close(cc2, 1.5 + 0.6) && fr === 1 && ores.hits.some((h) => h.retrig), [sm, pm, ir, cc, cc2, fr, ores.hits.map((h) => h.retrig)]);
  }
  {
    // speed + ascending reveal
    const u1 = D.setUserSpeed(1), u2 = D.setUserSpeed(2), u4 = D.setUserSpeed(4);
    D.setSpeed(1);
    const ratio = close(u2.speed, u1.speed / 2) && close(u4.speed, u1.speed / 4);
    D.setUserSpeed(1); D.setSpeed(0.05);
    ck('P0-5d 전환 속도 1×/1.5×/2×/4× — 속도 배수가 시간 스케일에 반비례 적용', ratio && u1.userSpeed === 1 && u2.userSpeed === 2 && u4.userSpeed === 4, [u1, u2, u4]);
    const r = reset({ phase: 'playing', spinsLeft: 5, deadlineIdx: 2 });
    g.force = { grid: two.slice(), six: 'none' }; const res = g.spin();
    const wantN = ENG.findPatterns(two).length; const asc = res.hits.length === wantN && wantN === 2 && res.hits[0].score < res.hits[1].score;
    ck('P0-5e 패턴 공개 순서: 작은 값 → 가장 큰 값 (오름차순)', asc, [res.hits.map((h) => h.score), wantN]);
  }
  {
    // 66 / 6
    const r = reset({ deadlineIdx: 3, phase: 'playing', spinsLeft: 5, coins: 50, atm: 30 });
    g.force = { grid: blankGrid.slice(), six: 'double' }; const d = g.spin();
    const dbl = d.saw6 && d.sixType === 'double' && d.sixCells.length === 2 && d.curse === null && !d.curseBlocked && d.grid.filter((x) => x === 'six').length === 2;
    const r2 = reset({ deadlineIdx: 3, phase: 'playing', spinsLeft: 5, coins: 50, atm: 30 });
    g.force = { grid: blankGrid.slice(), six: 'single' }; const s = g.spin();
    const sgl = s.sixType === 'single' && s.sixCells.length === 1 && s.curse === null && s.grid.filter((x) => x === 'six').length === 1;
    const r3 = reset({ deadlineIdx: 3, phase: 'playing', spinsLeft: 5, coins: 50, atm: 30 });
    g.force = { grid: blankGrid.slice(), curse: true }; const t = g.spin();
    ck('P0-5f 66(6%)·6(7.5%)·666 판정 — 더블/싱글 6은 저주 아님(6칸만 배치), 트리플만 666 저주', dbl && sgl && t.curse !== null && DATA.SIX_DOUBLE === 6 && DATA.SIX_SINGLE === 7.5, [dbl, sgl, !!t.curse]);
  }

  // ═══ 3) 경제·티켓·이자·채무 수식 1:1 (스티어링 #41003/#41014) ═══
  {
    const wantDebt = [75, 200, 666, 2222, 12500, 33333, 66666, 200000, 1000000, 6e6, 1.44e8, 1.3824e10, 2.12337e13, 2.03843e17, 1.08208e22, 2.95604e27, 1.55945e39, 2.50275e53, 1.19301e70, 1.65848e89];
    const rel = (i, v) => { const w = wantDebt[i - 1]; return Math.abs(DATA.deadlineDebt(i) - w) / w < 0.002; };
    const bad = []; for (let i = 1; i <= 20; i++) if (!rel(i, DATA.deadlineDebt(i))) bad.push([i, DATA.deadlineDebt(i), wantDebt[i - 1]]);
    ck('경제: D1~D20 빚 표 청사진 §1.3 1:1 일치', bad.length === 0, bad.slice(0, 3));
  }
  {
    const wantCost = [1, 2, 4, 6, 8, 20, 24, 28, 32, 36, 60, 66, 72, 78, 84, 120, 128, 136, 144, 152];
    const bad = []; for (let i = 1; i <= 20; i++) if (DATA.spinCostFor(i) !== wantCost[i - 1]) bad.push([i, DATA.spinCostFor(i)]);
    ck('경제: 스핀 비용 공식 D1~D20 일치 (max(1, 2(D−1)(1+⌊(D−1)/5⌋)))', bad.length === 0, bad.slice(0, 3));
  }
  {
    const wantR = [3, 6, 20, 69, 300, 1000, 2000, 7000, 43000];
    const bad = []; for (let i = 1; i <= 9; i++) if (DATA.restockBaseFor(i, DATA.deadlineDebt(i)) !== wantR[i - 1]) bad.push([i, DATA.restockBaseFor(i, DATA.deadlineDebt(i))]);
    const d10 = DATA.restockBaseFor(10, DATA.deadlineDebt(10));
    ck('경제: 상점 리롤 기본표 D1~9 일치 · D10+ = floor(빚/20) = 300,000', bad.length === 0 && d10 === 300000, [bad.slice(0, 3), d10]);
    ck('경제: 상점 리롤 증가 = +max(1, floor(cur/5)) (×1.2) · 데드라인 리셋', DATA.restockBaseFor(5, 12500) === 300, DATA.restockBaseFor(5, 12500));
  }
  {
    const r = reset({ deadlineIdx: 1, coins: 100, atm: 0, phase: 'roundChoice' });
    const c1 = g.restockCost(); g.refreshShop(false); const c2 = g.restockCost();
    ck('경제: D1 리롤 3코인 → 4코인 (+max(1,floor(3/5))=+1)', c1 === 3 && c2 === 4 && r.restockPaidCount === 1, [c1, c2]);
    g.advanceDeadline(2);
    ck('경제: 데드라인 변경 시 리롤 기본값 리셋 (D2=6코인)', g.restockCost() === 6, g.restockCost());
  }
  {
    const r = reset({ deadlineIdx: 1, coins: 13, atm: 0, phase: 'roundChoice' });
    const a = g.startRound('most'); const b = reset({ deadlineIdx: 1, coins: 13, atm: 0, phase: 'roundChoice' }); const s3 = g.startRound('fewer'); const cost = DATA.spinCostFor(1);
    ck('티켓: 7스핀 완료 +1 / 3스핀 완료 +2 (원작 비율) · Fewer 스핀 손실 4×스핀가 = 4코인', a.tickets === 1 && s3.tickets === 2 && (a.spins - s3.spins) === 4 && (a.spins - s3.spins) * cost === 4, [a.tickets, s3.tickets, a.spins, s3.spins]);
  }
  {
    const r = reset({ deadlineIdx: 1, coins: 100, atm: 0, debt: 75, round: 1, roundsTotal: 3, phase: 'playing', roundTickets: 1 });
    const t0 = r.tickets, c0 = r.coins;
    const out = g.payDebtNow();
    ck('조기 납부: 남은 라운드 2개 × 4티켓 = +8 (스킵 보너스) · 다음 데드라인 3스핀 값 코인 보너스 = 3×2 = 6', out.ok !== false && out.type === 'deadlineClearEarly' && out.skipped === 2 && out.ticketsBonus === 8 && out.coinBonus === 6 && r.tickets === t0 + 8 && r.coins === c0 - 75 + 6 && out.paidAtm === 0 && out.paidCoins === 75 && r.atm === 0, [out.skipped, out.ticketsBonus, out.coinBonus, r.tickets - t0, r.coins]);
  }
  {
    const r = reset({ deadlineIdx: 1, coins: 50, atm: 30, debt: 75, round: 1, roundsTotal: 3, phase: 'playing' });
    const out = g.payDebtNow();
    ck('납부 차감 순서: ATM 예치금 30 → 보유 코인 45 · 초과분(잔돈 5) 유지', out.paidAtm === 30 && out.paidCoins === 45 && r.atm === 0 && r.coins === 5 + 6, [out.paidAtm, out.paidCoins, r.coins, r.atm]);
  }
  {
    const r = reset({ deadlineIdx: 2, coins: 500, atm: 30, debt: 200, round: 1, roundsTotal: 3, phase: 'playing' });
    const out = g.payDebtNow();
    ck('납부: 예치금이 빚을 넘지 못하면 모자란 만큼만 코인 차감 · 나머지 코인 그대로 (과납 없음)', out.paidAtm === 30 && out.paidCoins === 170 && r.coins === 500 - 170 + 3 * DATA.spinCostFor(3), [out.paidAtm, out.paidCoins, r.coins]);
  }
  {
    const r = reset({ deadlineIdx: 1, coins: 500, atm: 70, debt: 75, phase: 'playing' });
    const moved = g.deposit(500);
    const unit = g.depositUnit();
    ck('ATM 입금: 빚의 5% 단위(ceil(75×0.05)=4) · 예치금은 현재 빚(75)을 넘을 수 없다', unit === 4 && moved === 5 && r.atm === 75 && r.coins === 495, [unit, moved, r.atm, r.coins]);
    const r2 = reset({ deadlineIdx: 1, coins: 100, atm: 30, debt: 75, phase: 'playing' });
    const m2 = g.depositStep();
    ck('ATM 입금 버튼 단위: 1클릭 = 5% 단위(4코인) 입금', m2 === 4 && r2.atm === 34, [m2, r2.atm]);
  }
  {
    // D5~D8 keys
    const keys = [];
    for (const d of [4, 5, 6, 7, 8]) {
      const r = reset({ deadlineIdx: d, coins: 9e12, atm: 0, debt: DATA.deadlineDebt(d), round: 3, roundsTotal: 3, phase: 'playing', roundTickets: 1, deadlineReached: d });
      const out = g.endRound();
      keys.push(out.key === undefined ? null : out.key);
    }
    ck('서랍 열쇠 드롭: D5→#1 · D6→#2 · D7→#3 · D8→#4 (D4·D9는 열쇠 없음)', keys[0] === null && keys[1] === 1 && keys[2] === 2 && keys[3] === 3 && keys[4] === 4 && DATA.KEY_DROPS[5] === 1 && DATA.KEY_DROPS[8] === 4, keys);
  }
  {
    const d100 = DATA.deadlineDebt(100), d500 = DATA.deadlineDebt(500), d1000 = DATA.deadlineDebt(1000), d27 = DATA.deadlineDebt(27), d28 = DATA.deadlineDebt(28);
    ck('D10+ 무한 채무 공식: D100·D500·D1000 유한(BigInt 포화 방어 cap 1e300, NaN/Infinity 없음)', isFinite(d100) && d100 > 0 && d500 === 1e300 && d1000 === 1e300 && isFinite(d27) && d28 === 1e300 && DATA.MAX_DEBT_SAFE === 1e300, [d100, d500, d1000]);
  }
  {
    // 666 atm protection D7+
    const r = reset({ deadlineIdx: 7, coins: 500, atm: 120, phase: 'playing', spinsLeft: 5 });
    g.force = { grid: blankGrid.slice(), curse: true }; const res = g.spin();
    ck('666(D7+): 보유 코인 전액 몰수 · ATM 예치금 120은 보호', res.curse && res.curse.mode === 'wallet' && r.coins === 0 && r.atm === 120, [res.curse && res.curse.mode, r.coins, r.atm]);
    const r2 = reset({ deadlineIdx: 4, roundEarned: 80, coins: 200, atm: 50, phase: 'playing', spinsLeft: 5, roundHas666: false });
    g.force = { grid: blankGrid.slice(), curse: true }; const res2 = g.spin();
    ck('666(D3~6): 이번 라운드 수익만 몰수 · 이전 코인/ATM은 안전', res2.curse && res2.curse.mode === 'round' && r2.roundEarned === 0 && r2.coins === 200 - 6 - 80 && r2.atm === 50, [res2.curse && res2.curse.mode, r2.coins, r2.atm]);
  }
  // ═══ 4) Death Countdown → 긴급 상환 구제 ═══
  {
    const r = reset({ deadlineIdx: 2, coins: 0, atm: 0, debt: 200, round: 3, roundsTotal: 3, phase: 'playing', roundTickets: 0 });
    const t0 = Date.now();
    const out = g.endRound();
    ck('Death Countdown: 라운드 소진 + 빚 미달 → 즉시 gameover 대신 phase=countdown(12초 창)', out.type === 'countdown' && r.phase === 'countdown' && r.countdownUntil - t0 >= 11900 && r.countdownUntil - t0 <= 12100 && DATA.COUNTDOWN_MS === 12000, [out.type, r.phase, r.countdownUntil - t0]);
    const t1 = g.tickCountdown();
    add(r, 'rusty_anchor');
    const u = g.useAnchorRescue();
    ck('Countdown 구제①: 녹슨 닻 사용 → 라운드 +2 후 폐기 · phase roundChoice 복귀', t1 && t1.type === 'waiting' && u.ok && r.roundsTotal === 5 && r.round === 4 && r.phase === 'roundChoice' && !g.has('rusty_anchor'), [t1 && t1.type, u.ok, r.roundsTotal, r.round]);
  }
  {
    const r = reset({ deadlineIdx: 2, coins: 150, atm: 30, debt: 200, round: 3, roundsTotal: 3, phase: 'playing', roundTickets: 0 });
    // 실패 상태 강제: 라운드 소진 시점엔 coins+atm<debt 여야 하므로 coins 0 으로 진입 후 구제 코인 지급
    r.coins = 0; r.atm = 0; r.debt = 200; const out = g.endRound();
    // 카운트다운 중 전화/상점으로 코인 확보(구제) 시나리오: coins+atm >= debt
    r.coins = 200; const t = g.tickCountdown();
    const rescued = out.type === 'countdown' && t && t.type === 'rescued' && r.phase === 'roundChoice';
    const pay = g.payDebtNow();
    ck('Countdown 구제②: 창 안에 보유+예치 ≥ 빚 달성 → 해치 닫힘(roundChoice) → ATM 납부 가능', rescued && pay.type === 'deadlineClearEarly' && r.phase === 'phone' && r.deadlineIdx === 2 && !!r.pendingCall, [out.type, t && t.type, pay.type, r.phase, r.deadlineIdx]);
  }
  {
    const r = reset({ deadlineIdx: 2, coins: 0, atm: 0, debt: 200, round: 3, roundsTotal: 3, phase: 'playing', roundTickets: 0 });
    g.endRound();
    r.countdownUntil = Date.now() - 1;
    const t = g.tickCountdown();
    ck('Countdown 만료: 시간 종료 → phase gameover · alive false · deaths +1', t && t.type === 'gameover' && r.phase === 'gameover' && r.alive === false, [t && t.type, r.phase]);
  }
  // ═══ 5) 상점 7단계 등급 reroll · 판매가 · 유물 120종 ═══
  {
    ck('상점 7단계 reroll: [0,10,20,35,50,65,80]% · 최대 100회 재추첨 · sacred/curse 상점 제외', JSON.stringify(DATA.REROLL_TIER_PCT) === '[0,10,20,35,50,65,80]' && DATA.SHOP_REROLL_MAX === 100 && DATA.SHOP_CHARMS.every((c) => c.kind !== 'sacred' && c.kind !== 'curse'), DATA.REROLL_TIER_PCT);
    const tiers = {}; for (const c of DATA.SHOP_CHARMS) tiers[c.rt] = (tiers[c.rt] || 0) + 1;
    ck('상점 120종 rt 등급 분포: 7개 등급 모두 사용 · common(0%)이 최다', Object.keys(tiers).length === 7 && tiers[0] > tiers[6], tiers);
    const r = reset({ tickets: 5 }); add(r, 'lucky_wire');
    const r3 = reset({ tickets: 5 }); add(r3, 'drip_candle', 'dream'); add(r3, 'drip_candle');
    const sv = g.sellValue(r3.charms[0]), sv0 = g.sellValue(r3.charms[1]);
    const t0 = r3.tickets; const s = g.sellCharm(0);
    ck('유물 판매가 = 재판매가(기본가 + 각인 보정) — +1T 고정 아님', sv === CHARM.drip_candle.price + 3 && sv0 === CHARM.drip_candle.price && s.ok && s.value === sv && r3.tickets === t0 + sv, [sv, sv0, s.value, r3.tickets - t0]);
    ck('유물 120종 (기존 59 + 코어 61) · kind/charges/tier 메타데이터', DATA.CHARMS.length === 120 && DATA.CORE_CHARM_IDS.length === 61 && DATA.CHARMS.every((c) => c.kind && c.tier && (c.kind !== 'button' || (c.charges >= 1 && c.charges <= 5))), [DATA.CHARMS.length, DATA.CORE_CHARM_IDS.length]);
  }
  ck('상점 무료 리롤은 비용 증가 없음 (restockPaidCount 불변)', (() => { const r = reset({ phase: 'roundChoice', freeRestocks: 2, coins: 0 }); g.refreshShop(false); return r.freeRestocks === 1 && r.restockPaidCount === 0; })());
  return out;
}
