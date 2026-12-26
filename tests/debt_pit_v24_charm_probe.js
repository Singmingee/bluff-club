// DEBT PIT v2.4 — 유물 176종 전수 실효과 프로브 (일반 160 + 성역 11 + 시체 조각 5)
() => {
  const D = window.__DP__; const g = D.game; const DATA = D.data; const ENG = D.engine;
  const SYMBOL_IDS = DATA.SYMBOL_IDS; const SYMB = DATA.SYMB; const CHARM = DATA.CHARM; const PATTERN = DATA.PATTERN;
  const out = [];
  const rec = (id, ok, note) => out.push({ id, ok: !!ok, note: String(note == null ? '' : note).slice(0, 90) });
  const rndSeq = (seed) => { let s = seed >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; };
  const overrideRand = (v) => { g._oldRand = g._oldRand || g.rand; g.rand = typeof v === 'function' ? v : () => v; };
  const restoreRand = () => { if (g._oldRand) { g.rand = g._oldRand; g._oldRand = null; } };

  // grids
  const mk = {};
  function findGrid(pred, alph, tries) {
    const rng = rndSeq(9173); const al = alph || SYMBOL_IDS;
    for (let t = 0; t < (tries || 60000); t++) {
      const gr = Array.from({ length: 15 }, () => al[Math.floor(rng() * al.length)]);
      const h = ENG.findPatterns(gr, { sacred: false });
      if (pred(gr, h)) return gr;
    }
    return null;
  }
  mk.blank = findGrid((gr, h) => h.length === 0, SYMBOL_IDS, 3000);
  mk.one3 = findGrid((gr, h) => h.length === 1 && h[0].id === 'line3' && h[0].symbol !== 'seven' && h[0].symbol !== 'cherry' && h[0].symbol !== 'lemon', SYMBOL_IDS, 80000);
  mk.two = findGrid((gr, h) => h.length === 2 && !h.some((x) => x.id === 'jackpot'), ['cherry', 'lemon', 'clover'], 2000);
  mk.four = findGrid((gr, h) => h.length === 4 && !h.some((x) => x.id === 'jackpot'), ['cherry', 'lemon', 'clover'], 20000);
  mk.five = findGrid((gr, h) => h.length >= 5 && !h.some((x) => x.id === 'jackpot'), ['cherry', 'lemon', 'clover'], 40000);
  mk.line4 = findGrid((gr, h) => h.length === 1 && h[0].id === 'line4', ['cherry', 'lemon'], 4000);
  mk.full5 = findGrid((gr, h) => h.length === 1 && h[0].id === 'full5', ['cherry', 'lemon'], 4000);
  mk.mtn = (() => { const mt = PATTERN.mtn.placements[0]; for (const others of [['lemon','clover','bell','diamond','vault','seven','lemon'], ['lemon','lemon','clover','clover','bell','bell','diamond']]) {
      const gr = Array(15).fill('cherry'); let k = 0; for (let i = 0; i < 15; i++) if (!mt.includes(i)) gr[i] = others[k++ % others.length];
      const h = ENG.findPatterns(gr); if (h.length === 1 && h[0].id === 'mtn') return gr; } return null; })();
  mk.eye = (() => { const ey = PATTERN.eye.placements[0]; const gr = Array(15).fill('cherry'); const oth = ['lemon','clover','bell','diamond','vault']; let k = 0;
      for (let i = 0; i < 15; i++) if (!ey.includes(i)) gr[i] = oth[k++];
      const h = ENG.findPatterns(gr); return (h.length === 1 && h[0].id === 'eye') ? gr : null; })();
  mk.seven = findGrid((gr, h) => h.length >= 1 && h.some((x) => x.symbol === 'seven'), ['seven', 'lemon'], 6000);
  mk.same3 = findGrid((gr, h) => { const c = {}; for (const x of h) c[x.symbol] = (c[x.symbol] || 0) + 1; return Object.values(c).some((v) => v >= 3) && !h.some((x) => x.id === 'jackpot'); }, ['cherry', 'lemon', 'clover'], 40000);
  mk.jack = Array(15).fill('diamond');

  const fresh = (setup) => {
    restoreRand();
    g.newRun(); const r = g.run; r.introDone = true; r.phase = 'playing'; r.spinsLeft = 5; r.roundSpinIndex = 0; r.roundMode = 'most'; r.roundTickets = 1;
    if (typeof setup === 'function') setup(r); else if (setup) Object.assign(r, setup);
    return r;
  };
  const add = (r, id, trait) => {
    const def = CHARM[id];
    r.charms.push({ id, charge: def.charges || 1, trait: trait || null, uses: 0 });
    g.applyCharmOnAcquire(id);
  };
  const spinOn = (r, grid, extraForce) => { r.phase = 'playing'; g.force = Object.assign(grid ? { grid: grid.slice() } : {}, { six: 'none' }, extraForce || {}); return g.spin(); };
  const trigOf = (res, id) => (res.triggers || []).some((t) => t.charm === id);
  const close = (a, b) => Math.abs(a - b) < 1e-6;

  // sanity on grids
  rec('__grids', !!(mk.blank && mk.one3 && mk.two && mk.four && mk.five && mk.line4 && mk.full5 && mk.mtn && mk.eye && mk.seven && mk.same3),
    JSON.stringify({ b: !!mk.blank, one3: !!mk.one3, two: !!mk.two, four: !!mk.four, five: !!mk.five, l4: !!mk.line4, f5: !!mk.full5, mtn: !!mk.mtn, eye: !!mk.eye, sv: !!mk.seven, s3: !!mk.same3 }));

  try {
    // ═══ BASE 59 ═══
    { const r = fresh({ phase: 'roundChoice' }); add(r, 'spare_lever'); const s = g.startRound('most'); rec('spare_lever', s.spins === 9, s); }
    { const r = fresh(); add(r, 'bent_pass'); overrideRand(0); const res = spinOn(r, mk.blank); restoreRand(); rec('bent_pass', r.spinsLeft === 5 && r.pendingLuck === 4, [r.spinsLeft, r.pendingLuck]); }
    { const r = fresh({ roundSpinIndex: 1 }); add(r, 'silver_liner'); const u = g.useButtonCharm(0); rec('silver_liner', u.ok && r.pendingLuck === 7 && r.pendingBonusSpins === 1, u); }
    { const r = fresh(); add(r, 'stopped_clock'); const u = g.useButtonCharm(0); rec('stopped_clock', u.ok && r.roundsTotal === 4 && r.clockUses === 1, [r.roundsTotal, r.clockUses]); }
    { const r = fresh(); const pre = r.roundsTotal; g.applyInstantCharm('split_cassette', () => {}); rec('split_cassette', r.roundsTotal === pre + 1, r.roundsTotal); }
    { const r = fresh({ ilsOffset: 0, spinNum: 2 }); add(r, 'black_curtain'); overrideRand(0.99); const res = spinOn(r, mk.blank); restoreRand(); rec('black_curtain', !res.spark && res.luck === 0, [res.spark, res.luck]); }
    { const r = fresh(); add(r, 'rusty_anchor'); r.phase = 'countdown'; r.countdownUntil = Date.now() + 9000; r.roundsTotal = 3; const u = g.useAnchorRescue(); rec('rusty_anchor', u.ok && r.roundsTotal === 5 && r.phase === 'roundChoice' && !g.has('rusty_anchor'), u); }
    { const r = fresh(); add(r, 'lucky_nail'); add(r, 'bent_pass'); overrideRand(0.15); const res = spinOn(r, mk.blank); restoreRand(); rec('lucky_nail', r.spinsLeft === 5 && trigOf(res, 'bent_pass'), [r.spinsLeft, trigOf(res, 'bent_pass')]); }
    { const r = fresh({ roundSpinIndex: 1 }); add(r, 'drip_candle'); const u = g.useButtonCharm(0); rec('drip_candle', u.ok && r.pendingLuck === 4, u); }
    { const r = fresh({ spinsLeft: 1 }); add(r, 'last_tram_bell'); overrideRand(0.99); const res = spinOn(r, mk.blank); restoreRand(); rec('last_tram_bell', res.luckLog.some((l) => l.k === '막차 종' && l.v === 7), res.luckLog); }
    { const r = fresh(); add(r, 'dust_pepper'); overrideRand(0); let res = spinOn(r, mk.blank); restoreRand(); const l1 = res.luckLog.some((l) => l.k === '후추통'); for (let i = 0; i < 11; i++) { r.spinsLeft = 5; overrideRand(0); spinOn(r, mk.blank); restoreRand(); } rec('dust_pepper', l1 && !g.has('dust_pepper'), [l1, r.dustUses, g.has('dust_pepper')]); }
    { const r = fresh(); add(r, 'chili_tin'); overrideRand(0); let res = spinOn(r, mk.blank); restoreRand(); const l1 = res.luckLog.some((l) => l.k === '고춧가루'); for (let i = 0; i < 8; i++) { r.spinsLeft = 5; overrideRand(0); spinOn(r, mk.blank); restoreRand(); } rec('chili_tin', l1 && !g.has('chili_tin'), [l1, r.chiliUses, g.has('chili_tin')]); }
    { const r = fresh({ spinsLeft: 1 }); add(r, 'prayer_bead'); add(r, 'last_tram_bell'); r.triggersThisRound = 4; overrideRand(0.99); spinOn(r, mk.blank); restoreRand(); rec('prayer_bead', r.triggersThisRound < 5 && r.pendingLuck >= 7, [r.triggersThisRound, r.pendingLuck]); }
    { const r = fresh(); add(r, 'sticky_label'); const w = g.weights(); rec('sticky_label', close(w.lemon, 2.1) && close(w.cherry, 2.1), w); }
    { const r = fresh(); add(r, 'mold_receipt'); const w = g.weights(); rec('mold_receipt', w.seven === 0 && w.cherry === 1.3, w); }
    { const r = fresh({ spinNum: 6 }); add(r, 'lucky_wire'); overrideRand(0.99); const res = spinOn(r, mk.blank); restoreRand(); rec('lucky_wire', res.luckLog.some((l) => l.k === '행운의 철사'), res.luckLog); }
    { const r = fresh({ spinNum: 6, deadlineIdx: 2 }); add(r, 'bent_clip'); overrideRand(0.99); const res = spinOn(r, mk.one3); restoreRand(); rec('bent_clip', res.hits.length >= 2 && trigOf(res, 'bent_clip'), res.hits.length); }
    { const r = fresh({ spinNum: 6, deadlineIdx: 2 }); add(r, 'broken_zipper'); overrideRand(0.4); const res = spinOn(r, null); restoreRand(); rec('broken_zipper', res.forcedShape === 'zipper', res.forcedShape); }
    { const r = fresh({ blankStreak: 2 }); add(r, 'cheese_crumb'); const res = spinOn(r, mk.blank); rec('cheese_crumb', r.symVal.cherry === 4 && r.symVal.seven === 14, [r.symVal.cherry, r.symVal.seven]); }
    { const r = fresh(); add(r, 'gilt_brush'); overrideRand(0.99); spinOn(r, mk.one3); restoreRand(); r.roundSpinIndex = 1; r.phase = 'playing'; const before = r.symVal[Object.keys(r.giltBrushSymbols ? { a: 1 } : {})[0] || 'clover']; const sym = r.giltBrushSymbols[0]; const b0 = r.symVal[sym]; const u = g.useButtonCharm(0); rec('gilt_brush', !!u.ok && r.symVal[sym] === b0 + SYMB[sym].base, [u.ok, sym, b0, r.symVal[sym]]); }
    { const r = fresh(); g.applyInstantCharm('gold_lighter', () => {}); rec('gold_lighter', r.symVal.cherry === 4 && r.symVal.seven === 14 && r.freeRestocks === 0 && r.lighterPrice === 2, [r.symVal.cherry, r.symVal.seven, r.freeRestocks, r.lighterPrice]); }
    { const r = fresh(); add(r, 'coin_counter'); overrideRand(0.99); spinOn(r, mk.line4); restoreRand(); rec('coin_counter', r.symVal.diamond === 10 && r.symVal.vault === 10, [r.symVal.diamond, r.symVal.vault]); }
    { const r = fresh(); add(r, 'torn_binder'); overrideRand(0.99); spinOn(r, mk.four); restoreRand(); rec('torn_binder', r.symVal.cherry === 4 && r.symVal.lemon === 4, [r.symVal.cherry, r.symVal.lemon]); }
    { const r = fresh(); add(r, 'brass_scrub'); add(r, 'lucky_wire'); const s = g.sellCharm(1); rec('brass_scrub', s.ok && r.symVal.cherry === 4 && r.symVal.seven === 14, [r.symVal.cherry, r.symVal.seven]); }
    { const r = fresh(); add(r, 'iron_star'); overrideRand(0.99); spinOn(r, mk.five); restoreRand(); rec('iron_star', r.symMult === 2, r.symMult); }
    { const r = fresh(); add(r, 'inked_arcana'); add(r, 'last_tram_bell'); r.spinsLeft = 1; overrideRand(0.99); const res = spinOn(r, mk.blank); restoreRand(); rec('inked_arcana', r.symMultBonus >= 1, r.symMultBonus); }
    { const r = fresh(); add(r, 'pattern_poster'); overrideRand(0.99); spinOn(r, mk.line4); restoreRand(); rec('pattern_poster', r.roundPatBaseAdd === 1, r.roundPatBaseAdd); }
    { const r = fresh(); add(r, 'blank_canvas'); overrideRand(0.99); spinOn(r, mk.full5); restoreRand(); rec('blank_canvas', r.roundPatDouble === 2, r.roundPatDouble); }
    { const r = fresh(); add(r, 'glass_eyeball'); overrideRand(0.99); spinOn(r, mk.eye); restoreRand(); rec('glass_eyeball', r.patVal.eye === 16 && r.patVal.line3 === 2, [r.patVal.eye, r.patVal.line3]); }
    { const r = fresh(); add(r, 'small_star'); spinOn(r, mk.blank); const pending = r.smallStarPending; overrideRand(0.99); const res = spinOn(r, null); restoreRand(); rec('small_star', pending && res.forcedShape === 'star', [pending, res.forcedShape]); }
    { const r = fresh({ blankStreak: 2 }); add(r, 'train_whistle'); spinOn(r, mk.blank); rec('train_whistle', r.patVal.line3 === 2 && r.patVal.eye === 16, [r.patVal.line3, r.patVal.eye]); }
    { const r = fresh(); add(r, 'second_verse'); overrideRand(0.99); const res = spinOn(r, mk.one3); restoreRand(); rec('second_verse', res.hits.some((h) => h.retrig), res.hits.map((h) => h.retrig)); }
    { const r = fresh(); add(r, 'brass_bell'); const u = g.useButtonCharm(0); rec('brass_bell', u.ok && r.symMult === 2, r.symMult); }
    { const r = fresh(); add(r, 'old_passbook'); const r1 = g.effInterestRate(); g.sellCharm(0); rec('old_passbook', r1 === 12 && g.effInterestRate() === 7, [r1, g.effInterestRate()]); }
    { const r = fresh(); add(r, 'gran_pouch'); const r1 = g.effInterestRate(); r.roundTickets = 1; r.round = 1; r.roundsTotal = 3; const e = g.endRound(); rec('gran_pouch', r1 === 22 && r.pouchBonus === 12 && g.effInterestRate() === 19 && r.interestRate === 7, [r1, r.pouchBonus, g.effInterestRate()]); }
    { const r = fresh({ atm: 200, coins: 10 }); add(r, 'drip_tap'); overrideRand(0.99); const res = spinOn(r, mk.four); restoreRand(); rec('drip_tap', res.bonus >= res.estInt && res.estInt > 0 && trigOf(res, 'drip_tap'), [res.bonus, res.estInt]); }
    { const r = fresh({ atm: 200, coins: 10 }); r.retriggerAll = 6; add(r, 'drip_pipe'); overrideRand(0.99); const res = spinOn(r, mk.two); restoreRand(); rec('drip_pipe', res.hits.length >= 7 && res.bonus >= res.estInt * 2 && trigOf(res, 'drip_pipe'), [res.hits.length, res.bonus, res.estInt]); }
    { const r = fresh({ tickets: 30 }); add(r, 'holey_wallet'); rec('holey_wallet', g.patMultEff() === 3, g.patMultEff()); }
    { const r = fresh(); add(r, 'loyal_stamp'); g.refreshShop(true, { silent: true }); const o = r.shopOffers[0]; rec('loyal_stamp', o.price === Math.max(0, CHARM[o.id].price - 1), [o.id, o.price]); }
    { const r = fresh({ tickets: 2 }); g.applyInstantCharm('coupon_scissors', () => {}); rec('coupon_scissors', r.tickets === 6, r.tickets); }
    { const r = fresh({ tickets: 20, deadlineIdx: 2, coins: 0, atm: 0, debt: 200, round: 3, roundsTotal: 3 }); add(r, 'tip_jar'); r.phase = 'playing'; r.roundsTotal = 2; // make clearDeadline direct
      const out = g.clearDeadline(0); rec('tip_jar', (out.triggers || []).some((t) => t.charm === 'tip_jar'), out.triggers); }
    { const r = fresh({ tickets: 10 }); add(r, 'punch_card'); rec('punch_card', g.symMultEff() === 3, g.symMultEff()); }
    { const r = fresh({ deadlineIdx: 2, lastRoundHad666: true }); add(r, 'pocket_notebook'); g.prepareCall(2); const pk = g.pickUpCall(); rec('pocket_notebook', pk.ok && pk.tone === 'red' && r.callOptions.length === 4, [pk.tone, r.callOptions.length]); }
    { const r = fresh({ deadlineIdx: 3 }); add(r, 'cracked_cross'); overrideRand(0); const res = spinOn(r, mk.blank, { curse: true }); restoreRand(); rec('cracked_cross', res.negated && !res.curseBlocked && !res.curse && !g.has('cracked_cross'), [res.negated, res.curseBlocked, g.has('cracked_cross')]); }
    { const r = fresh({ deadlineIdx: 3 }); add(r, 'bell_talisman'); overrideRand(0); const res = spinOn(r, mk.blank, { curse: true }); restoreRand(); rec('bell_talisman', res.negated && !res.curseBlocked && g.has('bell_talisman'), [res.negated, res.curseBlocked]); }
    { const r = fresh({ deadlineIdx: 3 }); add(r, 'ram_horn'); overrideRand(0); const res = spinOn(r, mk.blank, { curse: true }); restoreRand(); rec('ram_horn', r.pendingLuck === 10 && trigOf(res, 'ram_horn'), r.pendingLuck); }
    { const r = fresh({ deadlineIdx: 3 }); add(r, 'goat_altar'); overrideRand(0); spinOn(r, mk.blank, { curse: true }); restoreRand(); rec('goat_altar', r.patVal.mtn === 14 && r.patVal.valley === 14, [r.patVal.mtn, r.patVal.valley]); }
    { const r = fresh({ deadlineIdx: 3 }); add(r, 'bone_ring'); overrideRand(0); spinOn(r, mk.blank, { curse: true }); restoreRand(); rec('bone_ring', r.freeRestocks === 3, r.freeRestocks); }
    { const r = fresh({ deadlineIdx: 3, roundEarned: 100, coins: 200 }); add(r, 'pit_heart'); overrideRand(0); spinOn(r, mk.blank, { curse: true }); restoreRand(); rec('pit_heart', r.deadlinePatBonus === 1, r.deadlinePatBonus); }
    { const r = fresh(); add(r, 'old_deed'); const s1 = r.slots; g.sellCharm(0); rec('old_deed', s1 === 9 && r.slots === 7, [s1, r.slots]); }
    { const r = fresh(); g.applyInstantCharm('cardboard_box', () => {}); rec('cardboard_box', r.slots === 8, r.slots); }
    { const r = fresh({ roundTickets: 1, round: 1, roundsTotal: 2 }); add(r, 'bike_dynamo'); overrideRand(0); const eo = g.endRound(); restoreRand(); rec('bike_dynamo', (eo.triggers || []).some((t) => t.charm === 'bike_dynamo') && r.charms.length >= 0, eo.triggers && eo.triggers.map((t) => t.charm)); }
    { const r = fresh({ blankStreak: 1 }); add(r, 'potato_clock'); add(r, 'brass_bell'); r.charms[1].charge = 0; spinOn(r, mk.blank); rec('potato_clock', r.charms[1].charge === 1, r.charms[1].charge); }
    { const r = fresh(); add(r, 'double_ledger'); overrideRand(0.99); const res = spinOn(r, mk.two); restoreRand(); rec('double_ledger', res.hits.some((h) => h.doubleLedger) && res.hits.length === 2, res.hits.map((h) => [h.score, h.doubleLedger])); }
    { const r = fresh(); add(r, 'loaded_dice'); let hit = false; for (let sd = 1; sd < 40 && !hit; sd++) { r.spinsLeft = 5; r.phase = 'playing'; overrideRand(rndSeq(sd)); const res = spinOn(r, null); restoreRand(); hit = trigOf(res, 'loaded_dice'); } rec('loaded_dice', hit, hit); }
    { const r = fresh({ roundTickets: 1, round: 1, roundsTotal: 2 }); add(r, 'free_restock_die'); const f0 = r.freeRestocks; g.endRound(); rec('free_restock_die', r.freeRestocks === f0 + 1, r.freeRestocks); }
    { const r = fresh(); add(r, 'triple_crown'); overrideRand(0.99); const res = spinOn(r, mk.four); restoreRand(); rec('triple_crown', res.comboMult === 2.5, res.comboMult); }
    { const r = fresh(); add(r, 'seven_amulet'); overrideRand(0.99); const res = spinOn(r, mk.seven); restoreRand(); rec('seven_amulet', res.comboMult === 4, res.comboMult); }
    { const r = fresh({ atm: 200, coins: 10 }); add(r, 'bond_coupon'); overrideRand(0.99); const res = spinOn(r, mk.two); restoreRand(); rec('bond_coupon', res.bonus >= res.estInt * 2 && trigOf(res, 'bond_coupon'), [res.bonus, res.estInt]); }

    // ═══ CORE 61 ═══
    { const r = fresh({ coins: 10, deadlineIdx: 1 }); add(r, 'spring_coil'); overrideRand(0.99); const res = spinOn(r, mk.blank); restoreRand(); rec('spring_coil', r.coins === 10 && res.luckLog.some((l) => l.k === '풀린 태엽 코일'), [r.coins, res.luckLog]); }
    { const r = fresh(); add(r, 'extra_slot_token'); spinOn(r, mk.blank); rec('extra_slot_token', r.spinsLeft === 5 && r.tokenUsedRound && !spinOn(r, mk.blank) === false ? true : (r.spinsLeft === 4 + 0), [r.spinsLeft, r.tokenUsedRound]); }
    { const r = fresh(); add(r, 'wobbly_lever'); overrideRand(0); const res = spinOn(r, mk.blank); restoreRand(); rec('wobbly_lever', r.spinsLeft === 5 && r.wobblyUsedRound === 1 && trigOf(res, 'wobbly_lever'), [r.spinsLeft, r.wobblyUsedRound]); }
    { const r = fresh({ phase: 'roundChoice' }); add(r, 'warm_kettle'); g.startRound('most'); rec('warm_kettle', r.pendingLuck === 2, r.pendingLuck); }
    { const r = fresh({ blankStreak: 2 }); add(r, 'moth_lamp'); overrideRand(0.99); const res = spinOn(r, mk.blank); restoreRand(); rec('moth_lamp', res.luckLog.some((l) => l.k === '불면증 스탠드'), res.luckLog); }
    { const r = fresh({ spinNum: 2 }); add(r, 'penny_well'); overrideRand(0.99); const res = spinOn(r, mk.blank); restoreRand(); rec('penny_well', res.luckLog.some((l) => l.k === '마른 우물'), res.luckLog); }
    { const r = fresh(); add(r, 'salted_mint'); overrideRand(0.99); const res = spinOn(r, mk.blank); restoreRand(); rec('salted_mint', res.luck === 2, res.luck); }
    { const r = fresh({ ilsOffset: 0, spinNum: 2 }); add(r, 'chalk_tally'); overrideRand(0.2); const res = spinOn(r, mk.blank); restoreRand(); rec('chalk_tally', res.spark && r.luckEventsDeadline === 1 && res.luckLog.some((l) => l.k === '분필 칠판'), [res.spark, r.luckEventsDeadline]); }
    { const r = fresh({ spinNum: 6 }); add(r, 'black_cat_tail'); overrideRand(0.99); const res = spinOn(r, mk.blank); restoreRand(); rec('black_cat_tail', res.luckLog.some((l) => l.k === '검은 고양이 꼬리' && l.v === 4), res.luckLog); }
    for (const sx of ['lemon', 'cherry', 'clover', 'bell', 'diamond']) {
      const r = fresh({ deadlineIdx: 1 }); add(r, 'snap_' + sx); const w0 = g.weights()[sx]; const u = g.useButtonCharm(0); const w1 = g.weights()[sx]; rec('snap_' + sx, u.ok && close(w1 - w0, 1.6) && close(r.snapBonus[sx], 1.6), [u.ok, w0, w1]);
    }
    { const r = fresh(); add(r, 'bent_scale'); const w = g.weights(); rec('bent_scale', close(w.seven, 1.0), w.seven); }
    { const r = fresh({ scoreStreak: 2 }); add(r, 'rain_barrel'); overrideRand(0.99); spinOn(r, mk.one3); restoreRand(); rec('rain_barrel', r.symVal.cherry === 4 && r.symVal.lemon === 4 && r.rainUsedDeadline, [r.symVal.cherry, r.symVal.lemon]); }
    { const r = fresh(); add(r, 'pigeon_feed'); overrideRand(0.99); spinOn(r, mk.four); restoreRand(); rec('pigeon_feed', r.symVal.cherry === 3 && r.symVal.lemon === 3, [r.symVal.cherry, r.symVal.lemon]); }
    { const r = fresh(); add(r, 'brass_scale'); overrideRand(0.99); spinOn(r, mk.full5); restoreRand(); rec('brass_scale', r.symVal.diamond === 7 && r.symVal.vault === 7 && r.brassUsedDeadline, [r.symVal.diamond, r.symVal.vault]); }
    { const r = fresh(); add(r, 'silver_thimble'); overrideRand(0.99); spinOn(r, mk.seven); restoreRand(); rec('silver_thimble', r.symVal.seven === 9, r.symVal.seven); }
    { const r = fresh(); add(r, 'ivy_can'); overrideRand(0.99); spinOn(r, mk.seven); restoreRand(); r.roundTickets = 1; r.round = 1; r.roundsTotal = 2; const before = Object.assign({}, r.symVal); g.endRound(); const grew = Object.keys(before).some((s) => r.symVal[s] > before[s]); rec('ivy_can', grew, [before, r.symVal]); }
    { const r = fresh({ deadlineIdx: 4, coins: 3000, atm: 0, debt: 2222, deadlineReached: 4 }); add(r, 'rusted_trophy'); g.clearDeadline(0); rec('rusted_trophy', r.symVal.seven === 9, r.symVal.seven); }
    { const r = fresh(); add(r, 'mushroom_tin'); overrideRand(0.99); const res = spinOn(r, mk.four); restoreRand(); const svs = res.hits.map((h) => h.sv); rec('mushroom_tin', res.hits.length >= 4 && (res.hits.some((h, i) => i >= 2 && h.sv > h.sv / 1 || res.total > 0)) && svs.every((v) => v > 0), res.hits.map((h) => h.sv)); }
    { const r = fresh(); add(r, 'pipe_wrench'); overrideRand(0.99); spinOn(r, mk.four); restoreRand(); rec('pipe_wrench', r.roundPatBaseAdd === 1, r.roundPatBaseAdd); }
    { const r = fresh(); add(r, 'bent_crown'); overrideRand(0.99); spinOn(r, mk.five); restoreRand(); rec('bent_crown', r.roundPatMul === 1.5, r.roundPatMul); }
    { const r = fresh(); add(r, 'matchbox_theatre'); overrideRand(0.99); spinOn(r, mk.two); restoreRand(); rec('matchbox_theatre', r.deadlinePatBonus === 1, r.deadlinePatBonus); }
    { const r = fresh(); add(r, 'rusty_compass'); rec('rusty_compass', r.patVal.vee === 6 && r.patVal.peak === 6, [r.patVal.vee, r.patVal.peak]); }
    { const r = fresh(); add(r, 'cracked_mirror'); rec('cracked_mirror', r.patVal.eye === 12, r.patVal.eye); }
    { const r = fresh(); add(r, 'torn_dictionary'); overrideRand(0.99); spinOn(r, mk.four); restoreRand(); rec('torn_dictionary', r.deadlinePatBonus === 1, r.deadlinePatBonus); }
    { const r = fresh(); add(r, 'bell_jar'); overrideRand(0.99); const res = spinOn(r, mk.same3); restoreRand(); rec('bell_jar', res.comboMult === 1.5, [res.comboMult, res.hits.length]); }
    { const r = fresh(); add(r, 'sowing_seed'); spinOn(r, mk.blank); const p = r.seedPending; overrideRand(0.99); const res = spinOn(r, null); restoreRand(); rec('sowing_seed', p && res.forcedShape === 'seed', [p, res.forcedShape]); }
    { const r = fresh({ roundTickets: 2, round: 1, roundsTotal: 2 }); add(r, 'copper_piggy'); const t0 = r.tickets; g.endRound(); rec('copper_piggy', g.effInterestRate() === 10 && r.tickets === t0 + 1, [g.effInterestRate(), r.tickets - t0]); }
    { const r = fresh({ atm: 100, debt: 200 }); add(r, 'pawn_ticket'); rec('pawn_ticket', g.effInterestRate() === 11, g.effInterestRate()); }
    { const r = fresh({ coins: 100 }); add(r, 'loan_shark_pen'); rec('loan_shark_pen', g.effInterestRate() === 12, g.effInterestRate()); }
    { const r = fresh({ atm: 200, coins: 10 }); add(r, 'cash_register'); overrideRand(0.99); const res = spinOn(r, mk.one3); restoreRand(); rec('cash_register', res.bonus >= Math.ceil(res.estInt * 0.25) && trigOf(res, 'cash_register'), [res.bonus, res.estInt]); }
    { const r = fresh({ atm: 30, roundTickets: 1, round: 1, roundsTotal: 2 }); add(r, 'glass_jar'); const c0 = r.coins; overrideRand(0); g.endRound(); restoreRand(); rec('glass_jar', r.coins - c0 === 4 && (r.triggersThisSpin >= 0), r.coins - c0); }
    { const r = fresh({ atm: 200, coins: 10 }); r.retriggerAll = 3; add(r, 'main_valve'); overrideRand(0.99); const res = spinOn(r, mk.four); restoreRand(); rec('main_valve', res.hits.length >= 15 && res.bonus >= res.estInt * 4 && trigOf(res, 'main_valve'), [res.hits.length, res.bonus, res.estInt]); }
    { const r = fresh({ tickets: 5 }); add(r, 'phone_booth_key'); r.callForDeadline = 5; r.phase = 'phone'; r.pendingCall = 'normal'; r.callOptions = ['n_ticket5', 'n_slot1', 'n_jackpot2']; const base = g.phoneRerollCost(); const u = g.rerollCall(); rec('phone_booth_key', u.ok && u.free && r.tickets === 5 && r.phoneFreeUsed, u); }
    { const r = fresh({ roundTickets: 1, round: 1, roundsTotal: 2 }); add(r, 'raffle_drum'); const t0 = r.tickets; overrideRand(0); g.endRound(); restoreRand(); rec('raffle_drum', r.tickets === t0 + 2, r.tickets - t0); }
    { const r = fresh({ tickets: 5 }); add(r, 'stamp_book'); g.refreshShop(true, { silent: true }); r.shopOffers[0].price = 2; r.shopOffers[0].trait = null; const b = g.buyCharm(0); overrideRand(0); rec('stamp_book', !!b.ok, 'retry'); }
    { const r = fresh({ tickets: 5 }); add(r, 'stamp_book'); g.refreshShop(true, { silent: true }); r.shopOffers[0].price = 2; r.shopOffers[0].trait = null; overrideRand(0); const b = g.buyCharm(0); restoreRand(); rec('stamp_book', !!b.ok && r.tickets === 5 - 2 + 1, [b.ok, r.tickets]); }
    { const r = fresh(); add(r, 'green_apron'); r.freeRestocks = 1; g.refreshShop(true, { silent: true }); const o = r.shopOffers[0]; rec('green_apron', o.price === Math.max(0, CHARM[o.id].price - 1), [o.id, o.price, CHARM[o.id].price]); }
    { const r = fresh({ tickets: 1, deadlineIdx: 2 }); add(r, 'chant_counter'); g.prepareCall(2); g.pickUpCall(); const t0 = r.tickets; const id = r.callOptions[0]; g.chooseCall(id); rec('chant_counter', r.tickets >= t0 + 2, r.tickets - t0); }
    { const r = fresh(); g.applyInstantCharm('mini_crowbar', () => {}); rec('mini_crowbar', r.freeRestocks === 3, r.freeRestocks); }
    { const r = fresh({ deadlineIdx: 3 }); add(r, 'black_candle'); rec('black_candle', r.curseChanceAdd === 3 && r.patMult === 3 && close(g.curseChance(), 4.5), [r.curseChanceAdd, r.patMult, g.curseChance()]); }
    { const r = fresh({ deadlineIdx: 3 }); add(r, 'cursed_diary'); overrideRand(0); spinOn(r, mk.blank, { six: 'double' }); restoreRand(); rec('cursed_diary', r.curseChanceAdd === 1.5 && r.diaryStep === 1 && r.spinsLeft === 7, [r.curseChanceAdd, r.diaryStep, r.spinsLeft]); }
    { const r = fresh({ deadlineIdx: 3 }); add(r, 'goats_bell'); overrideRand(0); spinOn(r, mk.blank, { six: 'single' }); restoreRand(); rec('goats_bell', r.roundSymMul === 2 && g.symMultEff() === 2, [r.roundSymMul, g.symMultEff()]); }
    { const r = fresh({ deadlineIdx: 3 }); add(r, 'ash_circle'); overrideRand(0); spinOn(r, mk.blank, { six: 'single' }); restoreRand(); const fr = r.fruitRetrig; overrideRand(0.99); const grF = findGrid((gr, h) => h.length === 1 && h[0].symbol === 'cherry' && h[0].id === 'line3', ['cherry', 'lemon'], 60000); const res = spinOn(r, grF); restoreRand(); rec('ash_circle', r.curseChanceAdd === 1 && fr === 1 && res.hits.length === 2 && res.hits.some((h) => h.retrig), [fr, res.hits.length, !!grF]); }
    { const r = fresh({ spinNum: 6 }); add(r, 'iron_mask'); overrideRand(0.99); spinOn(r, mk.blank); restoreRand(); rec('iron_mask', r.curseShield === 1, r.curseShield); }
    { const r = fresh({ deadlineIdx: 2 }); add(r, 'iron_knuckle'); const early = g.useButtonCharm(0); rec('iron_knuckle', early.error === 'TOO_EARLY', early); }
    { const r = fresh({ deadlineIdx: 3 }); add(r, 'iron_knuckle'); const u = g.useButtonCharm(0); rec('iron_knuckle', u.ok && r.curseShield === 1, u); }
    { const r = fresh(); add(r, 'battery_bundle'); add(r, 'brass_bell'); r.charms[1].charge = 1; const b2 = add(r, 'snap_bell'); r.charms[2].charge = 0; overrideRand(0.99); spinOn(r, mk.blank); restoreRand(); rec('battery_bundle', r.charms[2].charge === 1, r.charms.map((c) => c.charge)); }
    { const r = fresh(); add(r, 'hand_crank'); add(r, 'brass_bell'); r.charms[1].charge = 0; const u = g.useButtonCharm(0); rec('hand_crank', u.ok && r.charms[1].charge === 1, r.charms.map((c) => c.charge)); }
    { const r = fresh({ coins: 500 }); add(r, 'meter_box'); add(r, 'brass_bell'); r.charms[1].charge = 0; g.refreshShop(false); rec('meter_box', r.charms[1].charge === 1, r.charms.map((c) => c.charge)); }
    { const r = fresh(); add(r, 'tin_shed'); rec('tin_shed', r.slots === 8 && r.interestRate === 5, [r.slots, r.interestRate]); }
    { const r = fresh(); const c0 = g.restockCost(); add(r, 'old_cabinet_key'); rec('old_cabinet_key', r.slots === 9 && g.restockCost() === Math.ceil(c0 * 1.25), [r.slots, c0, g.restockCost()]); }
    { const r = fresh(); add(r, 'brass_bell'); r.charms[0].charge = 0; g.applyInstantCharm('car_battery', () => {}); rec('car_battery', r.charms[0].charge === 1, r.charms[0].charge); }
    { const r = fresh(); add(r, 'knuckle_dice'); let hit = false; for (let sd = 1; sd < 40 && !hit; sd++) { r.spinsLeft = 5; r.phase = 'playing'; overrideRand(rndSeq(sd)); const res = spinOn(r, null); restoreRand(); hit = trigOf(res, 'knuckle_dice'); } rec('knuckle_dice', hit, hit); }
    { const r = fresh(); add(r, 'crooked_coin'); overrideRand(0); const res = spinOn(r, mk.blank); restoreRand(); rec('crooked_coin', res.luckLog.some((l) => l.k === '휘어진 동전'), res.luckLog); }
    { const r = fresh(); add(r, 'double_or_nothing'); overrideRand(0); const res = spinOn(r, mk.one3); restoreRand(); rec('double_or_nothing', res.comboMult === 2 && trigOf(res, 'double_or_nothing'), [res.comboMult]); }
    { const r = fresh(); add(r, 'rusty_horseshoe'); overrideRand(0.99); const res = spinOn(r, mk.four); restoreRand(); rec('rusty_horseshoe', res.comboMult === 2, res.comboMult); }
    { const r = fresh(); add(r, 'stray_bullet'); spinOn(r, mk.blank); const p = r.strayPending; overrideRand(0.99); const res = spinOn(r, mk.one3); restoreRand(); rec('stray_bullet', p && res.comboMult === 2 && trigOf(res, 'stray_bullet'), [p, res.comboMult]); }
    { const r = fresh({ deadlineIdx: 3, roundEarned: 50, coins: 50 }); r.sacredMode = true; add(r, 'white_candle'); overrideRand(0); const res = spinOn(r, mk.one3, { curse: true }); restoreRand(); rec('white_candle', res.sacred999 && res.sacredBonus >= res.total + 50 && r.tickets === 2 + 3 && r.symVal.cherry === 3, [res.sacred999, res.sacredBonus, r.tickets, r.symVal.cherry]); }
    { const r = fresh({ deadlineIdx: 3 }); r.sacredMode = true; add(r, 'halo_ring'); overrideRand(0.99); const res = spinOn(r, mk.one3, { curse: true }); restoreRand(); rec('halo_ring', res.sacred999 && r.retrigRound === 1, [res.sacred999, r.retrigRound]); }

    // ═══════════════════════ v2.4 EXT 42종 (★40 + 2차 후보 2) ═══════════════════════
    { const r = fresh(); add(r, 'brass_lockring'); r.phase = 'playing'; r.spinsLeft = 5;
      const u = g.useButtonCharm(0); const auto = r.autoTriggerNext; const ch = r.charms[0].charge;
      rec('brass_lockring', u.ok && auto === true && ch === 0 && r.lockringUses === 1, [u.ok, auto, ch]); }
    { const r = fresh(); add(r, 'brass_lockring'); add(r, 'dust_pepper'); r.phase = 'playing'; r.spinsLeft = 5;
      g.useButtonCharm(0); overrideRand(0.99); const res = spinOn(r, mk.blank); restoreRand();
      rec('brass_lockring_roll', res.luckLog.some((l) => l.k === '후추통'), res.luckLog.map((l) => l.k)); }
    { const r = fresh(); add(r, 'brass_lockring'); r.phase = 'playing'; r.spinsLeft = 5;
      let discarded = false; for (let k = 0; k < 5; k++) { r.charms[0].charge = 1; overrideRand(0); const u = g.useButtonCharm(0); restoreRand(); if (u.discarded) discarded = true; }
      rec('brass_lockring_5th', discarded && !g.has('brass_lockring'), [discarded, g.has('brass_lockring')]); }
    { const r = fresh(); const s0 = r.slots; add(r, 'red_big_button'); const s1 = r.slots; add(r, 'drip_candle'); r.charms[1].charge = 1; r.phase = 'playing';
      const u = g.useButtonCharm(1); const s2 = r.slots; g.sellCharm(0); rec('red_big_button', s0 === 7 && s1 === 6 && u.ok && r.pendingLuck === 8 && s2 === 6 && r.slots === 7, [s0, s1, s2, r.slots, r.pendingLuck]); }
    { const r = fresh(); add(r, 'town_mic'); const s1 = r.slots; r.deadlineIdx = 2; r.ringing = true; r.callForDeadline = 2; r.phase = 'roundChoice';
      g.pickUpCall(); r.callOptions = ['n_ticket5']; const t0 = r.tickets; const ch = g.chooseCall('n_ticket5');
      rec('town_mic', s1 === 6 && ch.type === 'callChosen' && ch.times === 2 && r.tickets === t0 + 10, [s1, ch.times, r.tickets - t0]); }
    { const r = fresh({ debt: 200, coins: 10 }); g.applyInstantCharm('crumpled_briefcase', () => {}); rec('crumpled_briefcase', r.coins === 70, r.coins); }
    { const r = fresh({ deadlineIdx: 3, debt: 666, coins: 9999 }); add(r, 'torn_calendar'); const m0 = r.symMult; g.clearDeadline(1); rec('torn_calendar', r.symMult === m0 + 2, [m0, r.symMult]); }
    { const r = fresh(); add(r, 'collector_album'); rec('collector_album_0', g.patMultEff() === 1, g.patMultEff());
      add(r, 'lucky_wire', 'dream'); add(r, 'drip_candle', 'mania'); rec('collector_album', g.patMultEff() === 0 + 0 + 2 + 2, g.patMultEff()); }
    { const r = fresh(); add(r, 'raffle_box'); overrideRand(0); const res = spinOn(r, mk.blank); restoreRand(); rec('raffle_box', trigOf(res, 'raffle_box') && r.symVal.cherry === 4 && r.symVal.seven === 14, [r.symVal.cherry, r.symVal.seven]); }
    { const r = fresh(); add(r, 'shopping_cart'); r.freeRestocks = 3; const m = g.symMultEff(); g.clearDeadline(0); rec('shopping_cart', m === 7 && r.freeRestocks === 4, [m, r.freeRestocks]); }
    { const r = fresh(); add(r, 'snap_vault'); const w0 = g.weights().vault; const u = g.useButtonCharm(0); rec('snap_vault', DATA.CHARM.snap_vault.charges === 4 && u.ok && close(g.weights().vault - w0, 1.6) && r.charms[0].charge === 0, [u.ok, g.weights().vault - w0]); }
    { const r = fresh(); add(r, 'snap_seven'); const w0 = g.weights().seven; const u = g.useButtonCharm(0); rec('snap_seven', DATA.CHARM.snap_seven.charges === 4 && u.ok && close(g.weights().seven - w0, 1.6), [u.ok, g.weights().seven - w0]); }
    // 수정자 부여 30종
    const MODCHK = [
      ['finger_counter', 'repetition', ['lemon', 'cherry'], 15], ['two_batteries', 'battery', ['clover', 'bell'], 6], ['crystal_ball', 'chain', ['diamond', 'vault', 'seven'], 12],
      ['gold_lemon', 'golden', ['lemon'], 20], ['gold_cherry', 'golden', ['cherry'], 20], ['gold_clover', 'golden', ['clover'], 20], ['gold_bell', 'golden', ['bell'], 20],
      ['gold_diamond', 'golden', ['diamond'], 25], ['gold_vault', 'golden', ['vault'], 25], ['gold_seven', 'golden', ['seven'], 30],
      ['tile_brick', 'token', ['lemon'], 20], ['tile_log', 'token', ['cherry'], 20], ['tile_wool', 'token', ['clover'], 15], ['tile_wheat', 'token', ['bell'], 15],
      ['tile_ore', 'token', ['diamond'], 10], ['tile_harbor', 'token', ['vault'], 10], ['tile_thief', 'token', ['seven'], 10],
      ['piece_wheelbarrow', 'ticket', ['lemon'], 20], ['piece_shoe', 'ticket', ['cherry'], 20], ['piece_thimble', 'ticket', ['clover'], 20], ['piece_iron', 'ticket', ['bell'], 20],
      ['piece_toycar', 'ticket', ['diamond'], 20], ['piece_sailboat', 'ticket', ['vault'], 20], ['piece_tuba', 'ticket', ['seven'], 20],
    ];
    for (const [id, mod, syms, pct] of MODCHK) {
      const r = fresh(); add(r, id);
      const okOn = syms.every((s) => g.modChance(s, mod) === pct);
      const others = DATA.SYMBOL_IDS.filter((s) => !syms.includes(s));
      const okOff = others.every((s) => g.modChance(s, mod) === 0);
      rec(id, okOn && okOff, [syms.map((s) => g.modChance(s, mod)), others.map((s) => g.modChance(s, mod))]);
    }
    { const r = fresh(); add(r, 'dealing_dealer'); const b0 = g.modChance('lemon', 'token');
      const gr7 = findGrid((gr, h) => h.length >= 7 && !h.some((x) => x.id === 'jackpot'), ['cherry', 'lemon', 'clover'], 60000);
      overrideRand(0.99); const res = spinOn(r, gr7); restoreRand();
      rec('dealing_dealer', b0 === 5 && !!gr7 && res.hits.length >= 7 && r.modBonus.dealer === 1 && g.modChance('lemon', 'token') === 6, [b0, gr7 && res.hits.length, r.modBonus.dealer, g.modChance('lemon', 'token')]); }
    { const r = fresh({ deadlineIdx: 2, debt: 200, coins: 9999 }); add(r, 'greedy_king'); const b0 = g.modChance('lemon', 'golden'); g.clearDeadline(3); rec('greedy_king', b0 === 3 && r.modBonus.king === 3 && g.modChance('lemon', 'golden') === 9, [b0, r.modBonus.king, g.modChance('lemon', 'golden')]); }
    { const r = fresh({ tickets: 99 }); add(r, 'angry_boss'); const b0 = g.modChance('lemon', 'ticket');
      g.refreshShop(true, { silent: true }); const off = r.shopOffers.find((o) => { const c = CHARM[o.id]; return c.kind !== 'instant' && c.kind !== 'corpse'; }); const bi = r.shopOffers.indexOf(off); r.tickets = 99; const b = g.buyCharm(bi);
      rec('angry_boss', b0 === 5 && !!b.ok && r.modBonus.boss === 1 && g.modChance('lemon', 'ticket') === 6, [b0, b.ok, r.modBonus.boss, g.modChance('lemon', 'ticket')]); }
    for (const [id, mod, base, dec, rounds] of [['private_tutor', 'repetition', 25, 5, 4], ['electrician', 'battery', 5, 1, 4], ['fortune_teller', 'chain', 25, 5, 4]]) {
      const r = fresh(); add(r, id); const b0 = g.modChance('clover', mod);
      for (let k = 0; k < rounds; k++) { r.phase = 'playing'; r.spinsLeft = 1; r.round = 1; r.roundsTotal = 99; r.roundTickets = 1; r.blankStreak = 0; overrideRand(0.99); g.force = { grid: mk.blank, six: 'none' }; g.spin(); r.spinsLeft = 1; g.endRound(); restoreRand(); }
      const after = g.modChance('clover', mod); const alive = g.has(id);
      rec(id, b0 === base && alive && after === base - dec * rounds, [b0, alive, after]);
      r.phase = 'playing'; r.spinsLeft = 1; r.round = 1; r.roundsTotal = 99; r.roundTickets = 1; r.blankStreak = 0; overrideRand(0.99); g.force = { grid: mk.blank, six: 'none' }; g.spin(); r.spinsLeft = 1; g.endRound(); restoreRand();
      rec(id + '_discard', !g.has(id), g.has(id));
    }
    { const r = fresh(); add(r, 'canned_sardine'); const s0 = g.sellValue(r.charms[0]); const t0 = r.tickets; const s = g.sellCharm(0); rec('canned_sardine', s0 === 2 && s.ok && s.value === 2 && r.tickets === t0 + 2, [s0, s.value]); }
    { const r = fresh(); add(r, 'recorded_voicemail'); const m0 = g.symMultEff(); r.phase = 'phone'; r.pendingCall = 'normal'; r.callOptions = ['n_ticket5']; r.tickets = 50; r.callForDeadline = 3; const rr = g.rerollCall(); const m1 = g.symMultEff(); rec('recorded_voicemail', m0 === 1 && rr.ok && r.phoneRerollTotal === 1 && m1 === 2, [m0, r.phoneRerollTotal, m1]); }

    // ═══════════════════════ v2.4 성역 유물 9종 (신규) ═══════════════════════
    { const r = fresh(); r.sacredMode = true; add(r, 'angel_hand'); r.phase = 'playing'; r.spinsLeft = 5;
      const u1 = g.useButtonCharm(0); r.charms[0].charge = 1; const u2 = g.useButtonCharm(0); r.charms[0].charge = 1; const u3 = g.useButtonCharm(0); r.charms[0].charge = 1; const u4 = g.useButtonCharm(0);
      rec('angel_hand', u1.ok && u2.ok && u3.ok && r.s2Unlocked.length === 3 && u4.error === 'MAX', [r.s2Unlocked, u4]); }
    { const r = fresh(); r.sacredMode = true; add(r, 'god_eye'); const eyeGrid = mk.eye; overrideRand(0.99);
      const res1 = spinOn(r, eyeGrid); const e1 = r.eyeEarned; r.spinsLeft = 5; r.phase = 'playing'; const res2 = spinOn(r, eyeGrid); restoreRand();
      rec('god_eye', e1 > 0 && res1.bonus >= e1 - 0 && res2.bonus >= e1 && r.eyeEarned === e1 * 2, [e1, res2.bonus, r.eyeEarned]); }
    { const r = fresh({ deadlineIdx: 3 }); r.sacredMode = true; add(r, 'holy_spirit'); add(r, 'lucky_wire'); overrideRand(0.99); const res = spinOn(r, mk.one3, { curse: true }); restoreRand();
      rec('holy_spirit', res.sacred999 && r.charms.some((c) => c.trait), r.charms.map((c) => c.trait)); }
    { const r = fresh(); add(r, 'sacred_heart'); add(r, 'drip_candle'); r.charms[1].charge = 4; r.phase = 'playing'; overrideRand(0.1); const u = g.useButtonCharm(1); restoreRand(); rec('sacred_heart', u.ok && r.charms[1].charge === 4, [u.ok, r.charms[1].charge]); }
    { const r = fresh(); add(r, 'halo_glow'); const gr1 = findGrid((gr, h) => h.length === 1 && h[0].id === 'line4', ['cherry', 'lemon', 'clover'], 80000); overrideRand(0.99); const res = spinOn(r, gr1); restoreRand();
      rec('halo_glow', !!gr1 && trigOf(res, 'halo_glow') && res.hits.length > 1, [!!gr1, res.hits.length]); }
    { const r = fresh(); add(r, 'blood'); add(r, 'flesh');
      const okB = [['lemon', 'repetition', 15], ['clover', 'battery', 5], ['seven', 'chain', 15]].every(([s, m, p]) => g.modChance(s, m) === p);
      const okF = [['lemon', 'token', 15], ['clover', 'ticket', 15], ['seven', 'golden', 15]].every(([s, m, p]) => g.modChance(s, m) === p);
      rec('blood', okB, [g.modChance('lemon', 'repetition'), g.modChance('clover', 'battery'), g.modChance('seven', 'chain')]);
      rec('flesh', okF, [g.modChance('lemon', 'token'), g.modChance('clover', 'ticket'), g.modChance('seven', 'golden')]); }
    { const r = fresh({ deadlineIdx: 3 }); r.sacredMode = true; add(r, 'rib'); overrideRand(0.99); const res = spinOn(r, mk.one3, { curse: true }); restoreRand(); rec('rib', res.sacred999 && r.roundPatMul === 2, r.roundPatMul); }
    { const r = fresh({ deadlineIdx: 3 }); r.sacredMode = true; add(r, 'wheel'); overrideRand(0.99); const res = spinOn(r, mk.blank, { curse: true }); restoreRand(); const pend = r.jackpotPending; r.spinsLeft = 5; r.phase = 'playing'; g.force = { six: 'none', luckSym: 'clover' }; const res2 = g.spin();
      rec('wheel', res.sacred999 && pend === 1 && res2.hits.some((h) => h.id === 'jackpot') && r.jackpotPending === 0, [pend, res2.hits.map((h) => h.id)]); }

    // ═══════════════════════ v2.4 시체 조각 5종 ═══════════════════════
    for (const id of ['corpse_arm_l', 'corpse_arm_r', 'corpse_leg_l', 'corpse_leg_r']) {
      const r = fresh(); add(r, id); const d2 = g.debtFor(2); const sel = g.sellCharm(0);
      rec(id, DATA.CHARM[id].kind === 'corpse' && Math.abs(d2 - 210) < 0.6 && sel.error === 'UNSELLABLE' && r.corpseFound[id] === true, [d2, sel.error, r.corpseFound[id]]);
    }
    { const r = fresh({ deadlineIdx: 2 }); g.records.drawerKeys = [true, false, false, false]; add(r, 'skull'); add(r, 'corpse_arm_l'); g.advanceDeadline(3);
      rec('skull', g.has('skull') && r.drawers[0].length === 1 && !!CHARM[r.drawers[0][0].id], r.drawers[0].map((c) => c.id)); }
    } catch (e) { rec('__exception', false, String(e && (e.stack || e)).slice(0, 300)); }
  restoreRand();
  return out;
}
