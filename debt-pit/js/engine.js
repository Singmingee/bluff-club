// ─────────────────────────────────────────────────────────────────────────────
// DEBT PIT v2.3 — game engine (pure logic, no DOM)
//   v2.3: 원작 청사진 §1·§2·§7 정렬 — 언더스핀 · D1 ATM 30 선입금 · 이자 7% 현금 지급 ·
//         Death Countdown · 기본값 성장 공식 · 전화 리롤/보류/무시 + 풀 24/9/8 ·
//         심볼 수정자 6종 · 각인 7종 · 66/6 판정 · 66종 신규 유물(총 120종) · 상점 7단계 reroll
// ─────────────────────────────────────────────────────────────────────────────
import {
  SYMBOLS, SYMBOL_IDS, SYMB, PATTERNS, PATTERN, PATTERN_IDS, LUCK_SHAPES, CHARMS, CHARM, SHOP_CHARMS,
  CALLS, CALL_BY_ID, CALL_META, RARITY, LS,
  DEADLINES, ROUNDS_PER_DEADLINE, SPINS_MOST, SPINS_FEWER, BASE_SLOTS, BASE_INTEREST,
  CURSE_FROM, CURSE_BASE, CURSE_CAP, SIX_DOUBLE, SIX_SINGLE, START_COINS, START_TICKETS, START_ATM,
  DEPOSIT_UNIT, COUNTDOWN_MS, KEY_DROPS, MAX_DEBT_SAFE,
  REROLL_TIER_PCT, SHOP_REROLL_MAX, MODIFIERS, MODIFIER_IDS, TRAITS, TRAIT_IDS, TRAIT_CHANCE_PCT,
  CALL_GRADE_W, CALL_REROLL_MAX,
  spinCostFor, deadlineDebt, restockBaseFor,
} from './data.js';

// ── number formatting ───────────────────────────────────────────────────────
export function fmtNum(n) {
  if (n === null || n === undefined) return '0';
  const v = Number(n);
  if (!isFinite(v)) return '∞';
  const a = Math.abs(v);
  if (a >= 1e15) {
    const e = Math.floor(Math.log10(a));
    const m = v / Math.pow(10, e);
    return `${m.toFixed(2)}e${e}`;
  }
  const s = String(Math.round(v));
  return s.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

export function defaultRecords() {
  return {
    v: 2, bestDeadline: 0, bestSingleSpin: 0, bestAssets: 0, runs: 0, escapes: 0,
    endlessBest: 0, totalSpins: 0, totalCurse: 0, deaths: 0, keys: {}, drawerKeys: [false, false, false, false],
    charmsSeen: {}, traitsSeen: {}, updatedAt: 0,
  };
}

function freshRun() {
  const symVal = {};
  for (const s of SYMBOLS) symVal[s.id] = s.base;
  const symWeightBonus = {};
  for (const s of SYMBOLS) symWeightBonus[s.id] = 0;
  const patVal = {};
  for (const p of PATTERNS) patVal[p.id] = p.val;
  const snapBonus = {};
  for (const s of SYMBOLS) snapBonus[s.id] = 0;
  const symMod = {};
  for (const s of SYMBOLS) symMod[s.id] = { golden: 0, token: 0, ticket: 0, repetition: 0, battery: 0, chain: 0 };
  return {
    v: 1, createdAt: Date.now(),
    deadlineIdx: 1, deadlineReached: 1, debt: deadlineDebt(1), debtMod: 1, clearedDeadlines: 0,
    round: 1, roundsTotal: ROUNDS_PER_DEADLINE, phase: 'roundChoice',
    roundMode: null, roundTickets: 0, spinsLeft: 0, freeSpinUsed: false, freeSpinActive: false, roundSpinIndex: 0, underSpins: 0,
    coins: START_COINS, atm: START_ATM, tickets: START_TICKETS, interestRate: BASE_INTEREST, pouchBonus: 0,
    charms: [], slots: BASE_SLOTS,
    symVal, symWeightBonus, symMult: 1, symMultBonus: 0,
    patVal, patMult: 1, roundPatAdd: 0, roundPatBaseAdd: 0, roundPatDouble: 1, roundPatMul: 1, deadlinePatBonus: 0,
    contractSpins: 0, pendingLuck: 0, pendingBonusSpins: 0, jackpotMult: 1,
    retriggerAll: 0, curseChanceMult: 1, curseChanceAdd: 0, curseShield: 0, chargeCost: 1,
    freeRestocks: 0, restockPaidCount: 0, shopOffers: [], shopDisc: 0,
    blankStreak: 0, scoreStreak: 0, spinNum: 0, ilsOffset: Math.floor(Math.random() * 5), olsNext: null,
    lastSpinBlank: false, smallStarPending: false, seedPending: false, ashPending: false, strayPending: false,
    lastRoundHad666: false, roundHas666: false, curseCount: 0,
    redRejected: 0, acceptedRed: false, sacredMode: false, whiteSeen: false,
    roundEarned: 0, totalEarned: 0, bestSpin: 0, maxAssets: START_COINS + START_ATM,
    giltBrushSymbols: [], clockUses: 0, triggersThisRound: 0, triggersThisSpin: 0,
    dustUses: 0, chiliUses: 0,
    pendingCall: null, callForDeadline: 0, callOptions: [], callHeld: false, callViewed: false, phoneRerollCount: 0, phoneFreeUsed: false, callHistory: [], callUses: {},
    snapBonus, symMod, luckEventsDeadline: 0, rainUsedDeadline: false, brassUsedDeadline: false,
    tokenUsedRound: false, wobblyUsedRound: 0, pigeonUsedRound: false, thimbleUsedRound: false, dictUsedRound: false,
    diaryStep: 0, roundTopSym: {},
    countdownUntil: 0, keysEarned: [],
    introDone: undefined,
    alive: true,
  };
}

export function normalizeRun(saved) {
  const base = freshRun();
  if (!saved || typeof saved !== 'object') return base;
  const out = Object.assign(base, saved);
  out.symVal = Object.assign({}, base.symVal, saved.symVal || {});
  out.symWeightBonus = Object.assign({}, base.symWeightBonus, saved.symWeightBonus || {});
  out.patVal = Object.assign({}, base.patVal, saved.patVal || {});
  out.snapBonus = Object.assign({}, base.snapBonus, saved.snapBonus || {});
  out.symMod = Object.assign({}, base.symMod);
  for (const s of SYMBOL_IDS) out.symMod[s] = Object.assign({ golden: 0, token: 0, ticket: 0, repetition: 0, battery: 0, chain: 0 }, (saved.symMod && saved.symMod[s]) || {});
  if (!Array.isArray(out.charms)) out.charms = [];
  out.charms = out.charms.filter((c) => c && CHARM[c.id]).map((c) => ({ id: c.id, charge: c.charge || 0, trait: c.trait || null, uses: c.uses || 0 }));
  if (!Array.isArray(out.shopOffers)) out.shopOffers = [];
  out.shopOffers = out.shopOffers.filter((o) => o && CHARM[o.id]);
  if (!Array.isArray(out.callOptions)) out.callOptions = [];
  out.callOptions = out.callOptions.filter((id) => CALL_BY_ID[id]);
  if (!Array.isArray(out.giltBrushSymbols)) out.giltBrushSymbols = [];
  if (!Array.isArray(out.callHistory)) out.callHistory = [];
  if (!Array.isArray(out.keysEarned)) out.keysEarned = [];
  if (!out.callUses || typeof out.callUses !== 'object') out.callUses = {};
  if (!out.roundTopSym || typeof out.roundTopSym !== 'object') out.roundTopSym = {};
  if (out.phase === 'countdown' && !out.countdownUntil) out.countdownUntil = Date.now() + COUNTDOWN_MS;
  return out;
}

// ── pattern detection (5×3) ────────────────────────────────────────────────
function isSubset(a, b) {
  for (let i = 0; i < a.length; i++) if (!b.includes(a[i])) return false;
  return true;
}

export function findPatterns(grid, opts) {
  const sacred = !!(opts && opts.sacred);
  const hits = [];
  for (const s of SYMBOL_IDS) {
    const matched = [];
    for (const p of PATTERNS) {
      if (p.sacredOnly) continue;
      for (const cells of p.placements) {
        let ok = true;
        for (let k = 0; k < cells.length; k++) if (grid[cells[k]] !== s) { ok = false; break; }
        if (ok) matched.push({ id: p.id, symbol: s, cells: cells.slice(), val: p.val });
      }
    }
    if (!matched.length) {
      if (sacred) {
        for (const cells of PATTERN.s2.placements) {
          if (grid[cells[0]] === s && grid[cells[1]] === s) {
            hits.push({ id: 's2', symbol: s, cells: cells.slice(), val: PATTERN.s2.val });
            break;
          }
        }
      }
      continue;
    }
    const nonJp = matched.filter((m) => m.id !== 'jackpot');
    const filtered = nonJp.filter((a) => !nonJp.some((b) => b !== a && b.val > a.val && isSubset(a.cells, b.cells)));
    for (const h of filtered) hits.push(h);
    const jp = matched.find((m) => m.id === 'jackpot');
    if (jp) hits.push(jp);
  }
  return hits;
}

function weightedPick(weights, rand, exclude) {
  let total = 0;
  for (const id of SYMBOL_IDS) { if (id === exclude) continue; total += Math.max(0, weights[id]); }
  if (total <= 0) return SYMBOL_IDS[0];
  let roll = rand() * total;
  for (const id of SYMBOL_IDS) {
    if (id === exclude) continue;
    roll -= Math.max(0, weights[id]);
    if (roll <= 0) return id;
  }
  return SYMBOL_IDS[0];
}

function pickLuckCells(luck, rand) {
  if (luck >= 15) return { cells: Array.from({ length: 15 }, (_, i) => i), exact: 15 };
  let shape = null;
  if (luck >= 10) shape = LUCK_SHAPES[0]; // EYE (10)
  else if (luck >= 7) shape = LUCK_SHAPES[1 + Math.floor(rand() * 2)]; // MTN / VALLEY (7)
  else if (luck >= 5) shape = LUCK_SHAPES[3 + Math.floor(rand() * 3)]; // VEE / PEAK / X (5)
  else if (luck >= 4) shape = LUCK_SHAPES[7]; // LINE-4
  else if (luck >= 3) {
    const pl = PATTERN.line3.placements;
    return { cells: pl[Math.floor(rand() * pl.length)].slice(), exact: 3 };
  }
  if (!shape) return { cells: [], exact: 0 };
  return { cells: shape.cells.slice(), exact: shape.cells.length };
}

// ── Game ─────────────────────────────────────────────────────────────────────
export class Game {
  constructor(records) {
    this.records = records || defaultRecords();
    const dr = defaultRecords();
    for (const k of Object.keys(dr)) if (this.records[k] === undefined) this.records[k] = dr[k];
    if (!this.records.charmsSeen) this.records.charmsSeen = {};
    if (!this.records.traitsSeen) this.records.traitsSeen = {};
    if (!Array.isArray(this.records.drawerKeys)) this.records.drawerKeys = [false, false, false, false];
    this.run = null;
    this.force = null; // QA / debug override, never saved
  }

  rand() { return Math.random(); }

  has(id) { return !!this.run && this.run.charms.some((c) => c.id === id); }
  charm(id) { return this.run ? this.run.charms.find((c) => c.id === id) : null; }
  traitCount(id) { return this.run ? this.run.charms.filter((c) => c.trait === id).length : 0; }

  // ── derived stats ─────────────────────────────────────────────────────────
  effInterestRate() {
    const r = this.run; if (!r) return 0;
    let rate = r.interestRate + (this.has('gran_pouch') ? (r.pouchBonus || 0) : 0) + this.traitCount('invest') * 3;
    if (this.has('pawn_ticket') && r.atm >= r.debt * 0.5) rate += 4;
    if (this.has('loan_shark_pen') && r.coins >= 100) rate += 5;
    return Math.max(0, rate);
  }
  interestEstimate() { const r = this.run; return r ? Math.floor(r.atm * this.effInterestRate() / 100) : 0; }

  symMultEff() {
    const r = this.run;
    return (r.symMult || 0)
      + (this.has('punch_card') ? Math.floor(r.tickets / 5) : 0)
      + this.traitCount('mania') * 2
      + (r.symMultBonus || 0);
  }
  patMultEff() {
    const r = this.run;
    return (r.patMult || 0) + (r.deadlinePatBonus || 0) + this.traitCount('dream')
      + (this.has('holey_wallet') ? Math.floor(r.tickets / 15) : 0);
  }
  curseChance() {
    const r = this.run; if (!r || r.deadlineIdx < CURSE_FROM) return 0;
    return Math.min(CURSE_CAP, CURSE_BASE * r.curseChanceMult + r.curseChanceAdd + this.traitCount('omen') * 0.6);
  }

  chargeAll(n) {
    const r = this.run; if (!r) return;
    for (const c of r.charms) {
      const def = CHARM[c.id];
      if (def && (def.kind === 'button' || def.type === 'button')) c.charge = Math.min(def.charges || 1, (c.charge || 0) + n);
    }
  }
  chargeRandomButton(n = 1, excludeId = null) {
    const r = this.run; if (!r) return null;
    const cand = r.charms.filter((c) => { const d = CHARM[c.id]; return d && (d.kind === 'button') && (c.charge || 0) < (d.charges || 1) && c.id !== excludeId; });
    if (!cand.length) return null;
    const pick = cand[Math.floor(this.rand() * cand.length)];
    pick.charge = Math.min(CHARM[pick.id].charges || 1, (pick.charge || 0) + n);
    return pick.id;
  }

  _brassScrub(trig) {
    const r = this.run;
    if (this.has('brass_scrub')) {
      for (const s of SYMBOLS) r.symVal[s.id] += s.base;
      if (trig) trig('brass_scrub', '폐기 보상 · 모든 심볼 기본값만큼 영구 성장');
    }
  }

  discardCharm(id, trig) {
    const r = this.run;
    if (!r) return false;
    const i = r.charms.findIndex((c) => c.id === id);
    if (i < 0) return false;
    r.charms.splice(i, 1);
    if (id === 'gran_pouch') r.pouchBonus = 0;
    this._brassScrub(trig);
    return true;
  }

  syncRecords() {
    const r = this.run; if (!r) return;
    const rec = this.records;
    rec.bestDeadline = Math.max(rec.bestDeadline || 0, r.deadlineReached || 1);
    rec.bestSingleSpin = Math.max(rec.bestSingleSpin || 0, r.bestSpin || 0);
    rec.bestAssets = Math.max(rec.bestAssets || 0, r.coins + r.atm, r.maxAssets || 0);
    rec.endlessBest = Math.max(rec.endlessBest || 0, r.deadlineIdx > DEADLINES.length ? r.deadlineIdx : 0);
    rec.totalCurse = r.curseCount || 0;
    rec.updatedAt = Date.now();
  }

  trackAssets() {
    const r = this.run; if (!r) return;
    r.maxAssets = Math.max(r.maxAssets || 0, r.coins + r.atm);
    this.records.bestAssets = Math.max(this.records.bestAssets || 0, r.coins + r.atm);
  }

  newRun() {
    this.run = freshRun();
    this.force = null;
    this.records.runs = (this.records.runs || 0) + 1;
    this.records.bestDeadline = Math.max(this.records.bestDeadline || 0, 1);
    this.refreshShop(true, { silent: true });
    return this.run;
  }

  loadRun(saved) {
    this.run = normalizeRun(saved);
    if (!this.run.shopOffers.length) this.refreshShop(true, { silent: true });
    return this.run;
  }

  // ── weights ────────────────────────────────────────────────────────────────
  weights() {
    const r = this.run;
    const w = {};
    for (const s of SYMBOLS) w[s.id] = Math.max(0, s.weight + (r.symWeightBonus[s.id] || 0) + (r.snapBonus[s.id] || 0));
    // sticky label: highest-probability symbol(s) +1 (= weight +0.8)
    if (this.has('sticky_label')) {
      let mw = -1, ids = [];
      for (const s of SYMBOLS) {
        if (w[s.id] > mw + 1e-9) { mw = w[s.id]; ids = [s.id]; }
        else if (Math.abs(w[s.id] - mw) < 1e-9) ids.push(s.id);
      }
      for (const id of ids) w[id] += 0.8;
    }
    // moldy receipt: most valuable symbol(s) can never appear
    if (this.has('mold_receipt')) {
      let mv = -1;
      for (const s of SYMBOLS) mv = Math.max(mv, r.symVal[s.id]);
      for (const s of SYMBOLS) if (r.symVal[s.id] >= mv) w[s.id] = 0;
    }
    // bent scale: least likely symbol(s) ×2
    if (this.has('bent_scale')) {
      let mn = Infinity;
      for (const s of SYMBOLS) if (w[s.id] > 0) mn = Math.min(mn, w[s.id]);
      if (isFinite(mn)) for (const s of SYMBOLS) if (Math.abs(w[s.id] - mn) < 1e-9) w[s.id] *= 2;
    }
    return w;
  }

  // ── round start (v2.3: under-spin) ─────────────────────────────────────────
  startRound(mode) {
    const r = this.run;
    if (!r || r.phase !== 'roundChoice') return { error: 'PHASE' };
    const cost = spinCostFor(r.deadlineIdx);
    let base; let tickets; let free = false; let m = mode; let under = false;
    if (m === 'free') {
      if (r.coins >= cost) return { error: 'NOT_NEEDED' };
      base = 1; tickets = 1; free = true;
    } else {
      if (r.coins < cost) return { error: 'NO_COINS', cost };
      const want = m === 'fewer' ? SPINS_FEWER : SPINS_MOST;
      m = m === 'fewer' ? 'fewer' : 'most';
      if (r.coins < cost * want) {
        base = Math.min(want, Math.floor(r.coins / cost));
        under = true; m = 'under'; tickets = 1;
      } else {
        base = want; tickets = m === 'fewer' ? 2 : 1;
      }
    }
    const spins = base + (this.has('spare_lever') ? 2 : 0) + (r.contractSpins || 0);
    r.roundMode = m; r.roundTickets = tickets; r.freeSpinActive = free; r.freeSpinUsed = free;
    r.spinsLeft = spins; r.roundSpinIndex = 0; r.underSpins = under ? base : 0; r.phase = 'playing';
    // round-scoped resets
    r.tokenUsedRound = false; r.wobblyUsedRound = 0; r.pigeonUsedRound = false; r.thimbleUsedRound = false; r.dictUsedRound = false;
    r.diaryStep = 0; r.roundTopSym = {}; r.roundPatBaseAdd = 0; r.roundPatMul = 1;
    if (this.has('warm_kettle')) { r.pendingLuck += 2; }
    return { ok: true, spins, mode: m, tickets, cost, under, free };
  }

  useFreeSpin() {
    const r = this.run;
    if (!r || r.phase !== 'playing') return { error: 'PHASE' };
    const cost = spinCostFor(r.deadlineIdx);
    if (r.freeSpinUsed) return { error: 'USED' };
    if (r.coins >= cost) return { error: 'NOT_NEEDED' };
    // v2.3 bugfix #1: 남은 스핀을 1개로 덮어쓰지 않고 '무료 1스핀'을 더한다
    r.freeSpinUsed = true; r.freeSpinActive = true; r.spinsLeft += 1;
    r.roundTickets = Math.max(r.roundTickets || 0, 1);
    return { ok: true };
  }

  // ── spin ───────────────────────────────────────────────────────────────────
  spin() {
    const r = this.run;
    if (!r || r.phase !== 'playing') return { error: 'PHASE' };
    if (r.spinsLeft <= 0) return { error: 'NO_SPINS' };
    const isFree = !!r.freeSpinActive;
    const spinIdx = r.roundSpinIndex + 1;
    let cost = isFree ? 0 : spinCostFor(r.deadlineIdx);
    if (!isFree && this.has('spring_coil') && spinIdx === 1) cost = 0;
    if (!isFree && cost > 0 && r.coins < cost) return { error: 'NO_COINS', cost };

    const f = this.force || {};
    this.force = null;
    const rand = () => this.rand();
    const triggers = [];
    const trig = (charmId, text) => {
      r.triggersThisSpin += 1;
      const c = charmId ? CHARM[charmId] : null;
      triggers.push({ charm: charmId, name: c ? c.name : '', emoji: c ? c.emoji : (text && text.includes('자연 행운') ? '⚡' : '✦'), text });
    };

    r.triggersThisSpin = 0;
    if (isFree) r.freeSpinActive = false; else r.coins -= cost;
    r.spinsLeft -= 1;
    r.roundSpinIndex += 1;
    r.spinNum += 1;
    const spinNum = r.spinNum;
    const randMul = this.has('lucky_nail') ? 2 : 1;

    // ── 1) Luck ──────────────────────────────────────────────────────────────
    let luck = 0;
    const luckLog = [];
    let spark = false;
    if (r.pendingLuck !== 0) { luck += r.pendingLuck; luckLog.push({ k: '저장된 Luck', v: r.pendingLuck }); r.pendingLuck = 0; }
    if (this.has('spring_coil') && spinIdx === 1) { luck += 3; luckLog.push({ k: '풀린 태엽 코일', v: 3 }); trig('spring_coil', '라운드 첫 스핀 비용 0 · Luck +3'); }
    if (this.has('last_tram_bell') && r.spinsLeft === 0) { luck += 7; luckLog.push({ k: '막차 종', v: 7 }); trig('last_tram_bell', '라운드 마지막 스핀 Luck +7'); }
    if (this.has('lucky_wire') && spinNum % 7 === 0) { luck += 7; luckLog.push({ k: '행운의 철사', v: 7 }); trig('lucky_wire', '7스핀 주기 · Luck +7'); }
    if (this.has('black_cat_tail') && spinNum % 7 === 0) { luck += 4; luckLog.push({ k: '검은 고양이 꼬리', v: 4 }); trig('black_cat_tail', '7스핀 주기 · Luck +4'); }
    if (this.has('penny_well') && spinNum % 3 === 0) { luck += 5; luckLog.push({ k: '마른 우물', v: 5 }); trig('penny_well', '3의 배수 스핀 · Luck +5'); }
    if (this.has('moth_lamp') && r.blankStreak >= 2) {
      const v = 5 + 2 * (r.blankStreak - 2); luck += v; luckLog.push({ k: '불면증 스탠드', v }); trig('moth_lamp', `꽝 ${r.blankStreak}연속 · Luck +${v}`);
    }
    if (this.has('dust_pepper') && rand() < 0.20 * randMul) {
      luck += 5; luckLog.push({ k: '후추통', v: 5 }); r.dustUses += 1; trig('dust_pepper', 'Luck +5');
      if (r.dustUses >= 12) this.discardCharm('dust_pepper', trig);
    }
    if (this.has('chili_tin') && rand() < 0.15 * randMul) {
      luck += 7; luckLog.push({ k: '고춧가루', v: 7 }); r.chiliUses += 1; trig('chili_tin', 'Luck +7');
      if (r.chiliUses >= 9) this.discardCharm('chili_tin', trig);
    }
    if (this.has('crooked_coin') && rand() < 0.15 * randMul) {
      const v = (1 + Math.floor(rand() * 5)) * (rand() < 0.5 ? 1 : -1);
      luck += v; luckLog.push({ k: '휘어진 동전', v }); trig('crooked_coin', `휘어진 동전 · Luck ${v >= 0 ? '+' : ''}${v}`);
    }

    if (!this.has('black_curtain')) {
      if (r.deadlineIdx === 1) {
        const mod = 4 + Math.floor(spinNum / 6);
        if (spinNum !== 1 && (spinNum + r.ilsOffset + 1) % mod === 0) {
          const tbl = [4, 5, 6, 6, 7, 8];
          const v = tbl[Math.floor(rand() * tbl.length)];
          luck += v; luckLog.push({ k: '자연 행운 ILS', v }); spark = true;
          trig(null, `자연 행운 ILS · Luck +${v}`);
        }
      } else {
        if (r.olsNext === null) r.olsNext = spinNum + 1 + Math.floor(rand() * 5);
        if (spinNum >= r.olsNext) {
          let v = 0;
          if (spinNum % 7 === 0) v += 7 + Math.floor(rand() * 3);
          if (spinNum % 3 === 0) v += 5 + Math.floor(rand() * 3);
          if (v === 0) v = 3 + Math.floor(rand() * 3);
          luck += v; luckLog.push({ k: '자연 행운 OLS', v }); spark = true;
          trig(null, `자연 행운 OLS · Luck +${v}`);
          r.olsNext = spinNum + 4 + (r.deadlineIdx - 1) + (rand() < 0.5 ? 1 : 0);
        }
      }
      if (r.blankStreak >= 4) {
        const v = 5 + (r.blankStreak - 4);
        luck += v; luckLog.push({ k: '천장(연속 꽝)', v }); spark = true;
        trig(null, `천장 발동 · Luck +${v}`);
      }
    }
    if (spark) {
      r.luckEventsDeadline = (r.luckEventsDeadline || 0) + 1;
      if (this.has('chalk_tally') && r.luckEventsDeadline > 0) {
        luck += r.luckEventsDeadline; luckLog.push({ k: '분필 칠판', v: r.luckEventsDeadline }); trig('chalk_tally', `분필 칠판 · Luck +${r.luckEventsDeadline}`);
      }
    }
    // small base luck bonus 1..7
    if (luck >= 1 && luck <= 4) { if (rand() < 0.5) luck += rand() < 0.5 ? 1 : 2; }
    else if (luck >= 5 && luck <= 6) { if (rand() < 0.25) luck += 1; }
    else if (luck === 7) { if (rand() < 1 / 6) luck += 1; }
    if (this.has('salted_mint') && luck < 2) { luck = 2; luckLog.push({ k: '짠 박하사탕', v: 2 }); }
    if (f.luck !== undefined) luck = f.luck;

    // ── 2) Grid ──────────────────────────────────────────────────────────────
    const weights = this.weights();
    const pickSym = () => weightedPick(weights, rand);
    const grid = new Array(15).fill(null);
    let forcedShape = null;

    if (Array.isArray(f.grid) && f.grid.length === 15) {
      for (let i = 0; i < 15; i++) grid[i] = f.grid[i];
    } else {
      if (this.has('broken_zipper') && spinNum % 7 === 0) {
        const sym = f.luckSym || pickSym();
        const useV = rand() < 0.5;
        const cells = useV ? PATTERN.vee.placements[0] : PATTERN.peak.placements[0];
        for (const i of cells) grid[i] = sym;
        forcedShape = 'zipper';
        trig('broken_zipper', `${SYMB[sym].name} ${useV ? 'V자' : '역V자'} 확정`);
      } else if (r.smallStarPending && this.has('small_star')) {
        const sym = f.luckSym || pickSym();
        for (const i of PATTERN.full5.placements[1]) grid[i] = sym;
        forcedShape = 'star';
        trig('small_star', `중앙 가로 FULL-5 확정 · ${SYMB[sym].name}`);
        r.smallStarPending = false;
      } else if (r.seedPending && this.has('sowing_seed')) {
        const sym = f.luckSym || pickSym();
        const pl = PATTERN.line4.placements[Math.floor(rand() * PATTERN.line4.placements.length)];
        for (const i of pl) grid[i] = sym;
        forcedShape = 'seed';
        trig('sowing_seed', `씨 뿌리기 · LINE-4 확정 · ${SYMB[sym].name}`);
        r.seedPending = false;
      }
      if (luck > 0) {
        const lsym = f.luckSym || pickSym();
        if (luck >= 15) {
          for (let i = 0; i < 15; i++) grid[i] = lsym;
        } else {
          const pl = pickLuckCells(luck, rand);
          for (const i of pl.cells) grid[i] = lsym;
          let extra = luck - pl.cells.length;
          if (extra > 0) {
            const free = [];
            for (let i = 0; i < 15; i++) if (!pl.cells.includes(i)) free.push(i);
            while (extra > 0 && free.length) {
              const k = Math.floor(rand() * free.length);
              const idx = free.splice(k, 1)[0];
              grid[idx] = lsym; extra -= 1;
            }
          }
        }
      }
      for (let i = 0; i < 15; i++) if (!grid[i]) grid[i] = pickSym();
    }

    // loaded dice — reroll cells not part of any pattern
    if (!f.grid && this.has('loaded_dice') && rand() < 0.30 * randMul) {
      const pre = findPatterns(grid);
      const inPat = new Set();
      for (const h of pre) for (const c of h.cells) inPat.add(c);
      let changed = 0;
      for (let i = 0; i < 15; i++) if (!inPat.has(i)) { grid[i] = pickSym(); changed += 1; }
      if (changed) trig('loaded_dice', '패턴 밖 심볼 재롤');
    }
    // knuckle dice — reroll 3 random cells outside patterns
    if (!f.grid && this.has('knuckle_dice') && rand() < 0.30 * randMul) {
      const pre = findPatterns(grid);
      const inPat = new Set();
      for (const h of pre) for (const c of h.cells) inPat.add(c);
      const free = [];
      for (let i = 0; i < 15; i++) if (!inPat.has(i)) free.push(i);
      let changed = 0;
      for (let k = 0; k < 3 && free.length; k++) {
        const j = Math.floor(rand() * free.length);
        const idx = free.splice(j, 1)[0];
        grid[idx] = pickSym(); changed += 1;
      }
      if (changed) trig('knuckle_dice', '패턴 밖 심볼 3칸 재롤');
    }

    // ── 3) Curse & 6 (triple → double 6% → single 7.5%) — after everything, ignores Luck ──
    const curseChance = this.curseChance();
    const canSix = r.deadlineIdx >= CURSE_FROM;
    let curseRolled = canSix && curseChance > 0 && rand() < curseChance / 100;
    let doubleSix = false; let singleSix = false;
    if (!curseRolled && canSix && curseChance > 0 && !f.curse && f.six === undefined) {
      const r2 = rand();
      if (r2 < SIX_DOUBLE / 100) doubleSix = true;
      else if (r2 < (SIX_DOUBLE + SIX_SINGLE) / 100) singleSix = true;
    }
    if (f.curse === true) curseRolled = true;
    if (f.curse === false) curseRolled = false;
    if (f.six === 'double') doubleSix = true;
    if (f.six === 'single') singleSix = true;
    if (f.six === 'triple') { curseRolled = true; doubleSix = false; singleSix = false; }
    if (f.six === 'none' && f.curse === undefined) { curseRolled = false; doubleSix = false; singleSix = false; }

    let curse = null; let curseCells = null; let sacred999 = false; let negated = false; let negateBy = null; let saw6 = false;
    let sixType = null; let sixCells = [];
    if (curseRolled || doubleSix || singleSix) {
      saw6 = true; sixType = curseRolled ? 'triple' : (doubleSix ? 'double' : 'single');
      if (curseRolled) {
        if (r.curseShield > 0) { r.curseShield -= 1; negated = true; negateBy = '저주 방어막'; }
        else if (this.has('cracked_cross')) {
          negated = true; negateBy = '금 간 십자가'; trig('cracked_cross', '666 저주 방어 — 일반 심볼로 변환');
          if (rand() < 0.5 * randMul) this.discardCharm('cracked_cross', trig);
        } else if (this.has('bell_talisman') && rand() < 0.35 * randMul) {
          negated = true; negateBy = '방울 부적'; trig('bell_talisman', '666 저주 방어 — 일반 심볼로 변환');
        }
        if (!negated && r.sacredMode) sacred999 = true;
        const pl = PATTERN.line3.placements[Math.floor(rand() * PATTERN.line3.placements.length)];
        sixCells = pl.slice();
        if (negated || sacred999) {
          // v2.3 bugfix #7: 방어/성역은 6을 일반 심볼(또는 9)로 치환 — 스핀 득점 자체는 계속된다
          const roll = sacred999 ? 'nine' : pickSym();
          for (const i of pl) grid[i] = roll;
          if (sacred999) curseCells = pl.slice();
        } else {
          r.curseCount += 1; r.roundHas666 = true;
          for (const i of pl) grid[i] = 'six';
          curseCells = pl.slice();
          let forfeited = 0; let mode = 'round';
          if (r.deadlineIdx <= 6) {
            mode = 'round'; forfeited = r.roundEarned;
            r.coins = Math.max(0, r.coins - forfeited); r.roundEarned = 0;
          } else {
            mode = 'wallet'; forfeited = r.coins; r.coins = 0;
          }
          curse = { mode, forfeited, cells: curseCells, chance: curseChance };
          if (this.has('pit_heart')) { r.deadlinePatBonus += 1; trig('pit_heart', '666 목격 · 이번 데드라인 패턴 배수 +1 누적'); }
          trig(null, mode === 'round' ? `666 — 이번 라운드 수익 ${fmtNum(forfeited)} 몰수` : `666 — 보유 코인 ${fmtNum(forfeited)} 전액 몰수`);
        }
      } else if (doubleSix) {
        // 66 — 6 두 칸 배치 (저주 아님)
        const pl = PATTERN.line3.placements[Math.floor(rand() * PATTERN.line3.placements.length)];
        sixCells = [pl[0], pl[1]];
        for (const i of sixCells) grid[i] = 'six';
        trig(null, '66 — 붉은 6 두 칸 등장');
      } else {
        const c = Math.floor(rand() * 15);
        sixCells = [c];
        grid[c] = 'six';
        if (rand() < 0.5) trig(null, '6 — 붉은 6 한 칸 등장');
      }
      // "6이 나오면" triggers (even if blocked / flipped / 66 / 6)
      if (this.has('ram_horn')) { r.pendingLuck += 10; trig('ram_horn', '6 목격 · 다음 스핀 Luck +10'); }
      if (this.has('goat_altar')) { r.patVal.mtn *= 2; r.patVal.valley *= 2; trig('goat_altar', '6 목격 · 산·골 패턴값 영구 ×2'); }
      if (this.has('bone_ring')) { r.freeRestocks += 3; trig('bone_ring', '6 목격 · 상점 무료 리롤 +3'); }
      if (this.has('cursed_diary')) {
        const bonus = Math.max(0, 3 - (r.diaryStep || 0));
        r.diaryStep = (r.diaryStep || 0) + 1;
        if (bonus > 0) { r.spinsLeft += bonus; trig('cursed_diary', `6 목격 · 스핀 +${bonus}`); }
      }
      if (this.has('goats_bell')) { r.roundPatAdd += 2; trig('goats_bell', '6 목격 · 이번 라운드 모든 패턴값 +2'); }
      if (this.has('ash_circle')) { r.ashPending = true; trig('ash_circle', '6 목격 · 다음 스핀 첫 패턴 1회 추가 발동'); }
    }
    const curseBlocked = !!curse;

    // symbol modifiers (per-tile chance, base 0 unless granted)
    const gridMods = new Array(15).fill(null);
    let anyMod = false;
    for (let i = 0; i < 15; i++) {
      const s = grid[i];
      const ch = r.symMod && r.symMod[s];
      if (!ch) continue;
      let m = null;
      for (const mid of MODIFIER_IDS) {
        if (ch[mid] > 0 && rand() * 100 < ch[mid]) { m = m || {}; m[mid] = true; anyMod = true; }
      }
      gridMods[i] = m;
    }

    // ── 4) Hits & retriggers ─────────────────────────────────────────────────
    let hits = curseBlocked ? [] : findPatterns(grid, { sacred: r.sacredMode });
    if (!curseBlocked && hits.length) {
      if (this.has('second_verse') && r.roundSpinIndex === 1) {
        const base = hits.slice();
        for (const h of base) hits.push({ ...h, retrig: true });
        trig('second_verse', '라운드 첫 스핀 · 모든 패턴 1회 추가 발동');
      }
      if (this.has('bent_clip') && spinNum % 7 === 0) {
        const pick = hits[Math.floor(rand() * hits.length)];
        hits.push({ ...pick, retrig: true });
        trig('bent_clip', `${PATTERN[pick.id].name} 1회 추가 발동`);
      }
      if (r.ashPending) {
        hits.push({ ...hits[0], retrig: true }); r.ashPending = false;
        trig('ash_circle', `${PATTERN[hits[0].id].name} 1회 추가 발동`);
      }
      if (r.retriggerAll > 0) {
        const base = hits.slice();
        for (let k = 0; k < r.retriggerAll; k++) for (const h of base) hits.push({ ...h, retrig: true });
      }
    }

    // ── 5) Scoring ───────────────────────────────────────────────────────────
    let total = 0; let hitList = []; let comboMult = 1; let bonus = 0; let scored = false;
    let symMultEff = 0; let patMultEff = 0; let estInt = 0;
    let sacredBonus = 0; const modSummary = { golden: [], token: 0, ticket: 0, repetition: [], battery: 0, chain: [] };

    if (!curseBlocked && hits.length > 0) {
      const rate = this.effInterestRate();
      estInt = Math.floor(r.atm * rate / 100);
      symMultEff = this.symMultEff();
      patMultEff = this.patMultEff();
      let raw = hits.map((h) => {
        const pv = ((r.patVal[h.id] * (1 + (r.roundPatBaseAdd || 0))) + r.roundPatAdd) * r.roundPatDouble * (r.roundPatMul || 1);
        const sv = r.symVal[h.symbol] * symMultEff;
        return { ...h, pv, sv, size: h.cells.length, base: Math.max(0, Math.round(sv * pv * patMultEff)) };
      });
      raw.sort((a, b) => b.base - a.base);
      if (this.has('mushroom_tin')) {
        raw = raw.map((h, i) => {
          if (i >= 2) {
            const addBase = SYMB[h.symbol].base * (i - 1);
            const sv2 = (r.symVal[h.symbol] + addBase) * symMultEff;
            return { ...h, sv: sv2, base: Math.max(0, Math.round(sv2 * h.pv * patMultEff)), mushroom: true };
          }
          return h;
        });
        raw.sort((a, b) => b.base - a.base);
      }
      if (r.jackpotMult > 1) raw = raw.map((h) => h.id === 'jackpot' ? { ...h, base: Math.floor(h.base * r.jackpotMult), sv: h.sv * r.jackpotMult } : h);
      // double_ledger: rank by descending base (2nd onward ×2) — then reveal ASCENDING (small → large) per blueprint §7.3 #32
      hitList = raw.map((h, i) => {
        let mult = 1;
        if (this.has('double_ledger') && i >= 1) mult *= 2;
        return { ...h, score: Math.round(h.base * mult), doubleLedger: mult > 1 };
      });
      hitList.sort((a, b) => a.score - b.score || a.base - b.base);

      // symbol modifier effects on scored symbols
      if (anyMod) {
        const seenSym = new Set(); const seenHit = new Set();
        const baseLen = hitList.length;   // 재발동으로 늘어난 항목은 다시 순회하지 않는다 (무한 증식 방지)
        for (let hi = 0; hi < baseLen; hi++) {
          const h = hitList[hi];
          for (const c of h.cells) {
            const m = gridMods[c]; if (!m) continue;
            if (m.golden && !seenSym.has(h.symbol)) { seenSym.add(h.symbol); r.symVal[h.symbol] += SYMB[h.symbol].base; modSummary.golden.push(h.symbol); }
            if (m.token && !seenSym.has('t_' + h.symbol)) { seenSym.add('t_' + h.symbol); const add = Math.floor(estInt / 2); if (add > 0) { bonus += add; modSummary.token += 1; } }
            if (m.ticket) { r.tickets += 1; modSummary.ticket += 1; }
            if (m.repetition && !seenHit.has(hi)) { seenHit.add(hi); hitList.push({ ...h, retrig: true, modRetrig: true }); modSummary.repetition.push(h.symbol); }
            if (m.battery) { if (this.chargeRandomButton(1)) modSummary.battery += 1; }
            if (m.chain && !seenSym.has('c_' + h.symbol)) { seenSym.add('c_' + h.symbol); r.patVal[h.id] += PATTERN[h.id].val; modSummary.chain.push(h.id); }
          }
        }
        if (modSummary.golden.length) trig(null, `황금 수정자 · ${modSummary.golden.map((s) => SYMB[s].name).join('·')} 기본값 성장`);
        if (modSummary.token) trig(null, `징표 수정자 · 이자 절반 보너스 +${fmtNum(modSummary.token * Math.floor(estInt / 2))}`);
        if (modSummary.ticket) trig(null, `권표 수정자 · 티켓 +${modSummary.ticket}`);
        if (modSummary.repetition.length) trig(null, `반복 수정자 · ${modSummary.repetition.length}패턴 재발동`);
        if (modSummary.battery) trig(null, `축전 수정자 · 버튼 충전 +${modSummary.battery}`);
        if (modSummary.chain.length) trig(null, `연쇄 수정자 · ${modSummary.chain.map((p) => PATTERN[p].name).join('·')} 패턴값 성장`);
      }

      // obsess trait: last (most valuable) pattern retriggers once per trait
      const obsessN = this.traitCount('obsess');
      if (obsessN > 0 && hitList.length) {
        const last = hitList[hitList.length - 1];
        for (let k = 0; k < obsessN; k++) hitList.push({ ...last, retrig: true, traitRetrig: true });
        trig(null, `[집념] 각인 · ${PATTERN[last.id].name} 1회 추가 발동`);
      }

      total = hitList.reduce((s, h) => s + h.score, 0);
      if (this.has('triple_crown') && hitList.length >= 3) { comboMult *= 2.5; trig('triple_crown', '한 스핀 3패턴 이상 · 최종 점수 ×2.5'); }
      if (this.has('seven_amulet') && hitList.some((h) => h.symbol === 'seven')) { comboMult *= 4; trig('seven_amulet', '7 포함 · 최종 점수 ×4'); }
      if (this.has('bell_jar')) {
        const cnt = {};
        for (const h of hitList) cnt[h.symbol] = (cnt[h.symbol] || 0) + 1;
        if (Object.values(cnt).some((v) => v >= 3)) { comboMult *= 1.5; trig('bell_jar', '같은 심볼 3패턴 이상 · 최종 점수 ×1.5'); }
      }
      if (this.has('rusty_horseshoe') && hitList.length >= 4) { comboMult *= 2; trig('rusty_horseshoe', '한 스핀 4패턴 이상 · 최종 점수 ×2'); }
      if (this.has('stray_bullet') && r.strayPending) { comboMult *= 2; trig('stray_bullet', '꽝 직후 득점 · 최종 점수 ×2'); }
      if (this.has('double_or_nothing')) {
        const d = rand();
        if (d < 0.10) { comboMult *= 2; trig('double_or_nothing', '두 배! · 최종 점수 ×2'); }
        else if (d < 0.20) { comboMult = 0; trig('double_or_nothing', '빚! · 이번 스핀 점수 0'); }
      }
      total = Math.floor(total * comboMult);
      scored = total > 0;
    }

    if (scored) {
      r.roundEarned += total; r.coins += total; r.totalEarned += total;
      if (total > r.bestSpin) r.bestSpin = total;
      r.strayPending = false;
      const maxSize = Math.max(...hitList.map((h) => h.size));
      const nHits = hitList.length;
      // v2.3: "기본값만큼 성장" 공식 (심볼 2/2/3/3/5/5/7 · 패턴 1~10)
      if (this.has('coin_counter') && maxSize >= 4) {
        r.symVal.diamond += SYMB.diamond.base; r.symVal.vault += SYMB.vault.base;
        trig('coin_counter', '4칸 이상 패턴 · 다이아·금고 기본값만큼(+5) 영구 성장');
      }
      if (this.has('torn_binder') && nHits >= 3) {
        r.symVal.cherry += SYMB.cherry.base; r.symVal.lemon += SYMB.lemon.base;
        trig('torn_binder', '3패턴 이상 · 체리·레몬 기본값만큼(+2) 영구 성장');
      }
      if (this.has('pattern_poster') && maxSize >= 4) { r.roundPatBaseAdd += 1; trig('pattern_poster', '4칸 이상 패턴 · 이번 라운드 모든 패턴값 +각자 기본값'); }
      if (this.has('blank_canvas') && maxSize >= 5) { r.roundPatDouble *= 2; trig('blank_canvas', '5칸 이상 패턴 · 이번 라운드 모든 패턴값 ×2'); }
      if (this.has('glass_eyeball') && nHits === 1 && hitList[0].id === 'eye') {
        for (const id of PATTERN_IDS) r.patVal[id] *= 2;
        trig('glass_eyeball', 'EYE 단독 · 모든 패턴값 영구 ×2');
      }
      if (this.has('iron_star') && nHits >= 5) { r.symMult += 1; trig('iron_star', '5패턴 이상 · 심볼 배수 +1 추가(영구)'); }
      if (this.has('drip_tap') && nHits >= 3 && estInt > 0) { bonus += estInt; trig('drip_tap', `3패턴 이상 · 이자 보너스 +${fmtNum(estInt)}`); }
      if (this.has('drip_pipe') && maxSize >= 7 && estInt > 0) { bonus += estInt * 2; trig('drip_pipe', `7칸 이상 패턴 · 이자 ×2 보너스 +${fmtNum(estInt * 2)}`); }
      if (this.has('bond_coupon') && estInt > 0) { bonus += estInt * nHits; trig('bond_coupon', `이자 채권 · +${fmtNum(estInt * nHits)}`); }
      if (this.has('cash_register') && estInt > 0) { const add = Math.ceil(estInt * 0.25); bonus += add; trig('cash_register', `낡은 금전등록기 · +${fmtNum(add)}`); }
      if (this.has('main_valve') && maxSize >= 10 && estInt > 0) { bonus += estInt * 4; trig('main_valve', `메인 밸브 · 이자 4배 보너스 +${fmtNum(estInt * 4)}`); }
      // v2.3 신규 성장/패턴 훅
      r.scoreStreak = (r.scoreStreak || 0) + 1;
      if (this.has('rain_barrel') && r.scoreStreak >= 3 && !r.rainUsedDeadline) {
        r.symVal.cherry += SYMB.cherry.base; r.symVal.lemon += SYMB.lemon.base; r.rainUsedDeadline = true;
        trig('rain_barrel', '득점 3연속 · 체리·레몬 기본값 +2 영구');
      }
      if (this.has('pigeon_feed') && nHits >= 3 && !r.pigeonUsedRound) {
        r.symVal.cherry += 1; r.symVal.lemon += 1; r.pigeonUsedRound = true;
        trig('pigeon_feed', '3패턴 이상 · 체리·레몬 기본값 +1 영구');
      }
      if (this.has('brass_scale') && maxSize >= 5 && !r.brassUsedDeadline) {
        r.symVal.diamond += 2; r.symVal.vault += 2; r.brassUsedDeadline = true;
        trig('brass_scale', '5칸 이상 패턴 · 다이아·금고 기본값 +2 영구');
      }
      if (this.has('silver_thimble') && hitList.some((h) => h.symbol === 'seven') && !r.thimbleUsedRound) {
        r.symVal.seven += 2; r.thimbleUsedRound = true;
        trig('silver_thimble', '7 포함 · 7 기본값 +2 영구');
      }
      if (this.has('pipe_wrench') && nHits >= 3) { r.roundPatBaseAdd += 1; trig('pipe_wrench', '3패턴 이상 · 이번 라운드 모든 패턴값 +각자 기본값'); }
      if (this.has('bent_crown') && nHits >= 5) { r.roundPatMul *= 1.5; trig('bent_crown', '5패턴 이상 · 이번 라운드 모든 패턴값 ×1.5'); }
      if (this.has('matchbox_theatre') && nHits >= 2) { r.deadlinePatBonus += 1; trig('matchbox_theatre', '2패턴 이상 · 이번 데드라인 패턴 배수 +1'); }
      if (this.has('torn_dictionary') && nHits >= 4 && !r.dictUsedRound) { r.deadlinePatBonus += 1; r.dictUsedRound = true; trig('torn_dictionary', '4패턴 이상 · 이번 데드라인 패턴 배수 +1'); }
      for (const h of hitList) {
        if (!r.giltBrushSymbols.includes(h.symbol)) r.giltBrushSymbols.push(h.symbol);
        r.roundTopSym[h.symbol] = (r.roundTopSym[h.symbol] || 0) + h.score;
      }
      r.blankStreak = 0; r.lastSpinBlank = false; r.smallStarPending = false;
    } else if (!curseBlocked) {
      r.blankStreak += 1; r.lastSpinBlank = true; r.scoreStreak = 0;
      if (this.has('stray_bullet')) r.strayPending = true;
      if (r.blankStreak === 3 && this.has('cheese_crumb')) {
        for (const s of SYMBOLS) r.symVal[s.id] += s.base;
        trig('cheese_crumb', '꽝 3연속 · 모든 심볼 기본값만큼 영구 성장');
      }
      if (r.blankStreak === 3 && this.has('train_whistle')) {
        for (const p of PATTERNS) r.patVal[p.id] += p.val;
        trig('train_whistle', '꽝 3연속 · 모든 패턴값 기본값만큼 영구 성장');
      }
      if (r.blankStreak > 0 && r.blankStreak % 2 === 0 && this.has('potato_clock')) {
        this.chargeAll(1); trig('potato_clock', '꽝 2연속 · 버튼 유물 전부 +1 충전');
      }
      if (this.has('small_star')) r.smallStarPending = true;
      if (this.has('sowing_seed') && r.roundSpinIndex === 1) r.seedPending = true;
      if (this.has('extra_slot_token') && !r.tokenUsedRound) {
        r.tokenUsedRound = true; r.spinsLeft += 1; trig('extra_slot_token', '꽝 · 라운드 1회 스핀 +1');
      }
    }

    // v2.3: 999 2배 — 득점 뒤(이번 스핀 몫 포함) 라운드 누적 전체를 한 번 더 지급 (bugfix #6)
    if (sacred999) {
      sacredBonus = r.roundEarned;
      r.roundEarned += sacredBonus; r.coins += sacredBonus; r.totalEarned += sacredBonus;
      trig(null, `999 성역 변환 · 이번 라운드 수익 2배 (+${fmtNum(sacredBonus)})`);
      if (this.has('white_candle')) {
        r.tickets += 3; for (const s of SYMBOLS) r.symVal[s.id] += 1;
        trig('white_candle', '백색 초 · 티켓 +3 · 모든 심볼 기본값 +1 영구');
      }
    }

    if (bonus > 0) { r.coins += bonus; r.roundEarned += bonus; r.totalEarned += bonus; }
    if (this.has('bent_pass') && rand() < 0.10 * randMul) {
      r.spinsLeft += 1; r.pendingLuck += 4;
      trig('bent_pass', '스핀 +1 · 다음 스핀 Luck +4');
    }
    if (this.has('wobbly_lever') && (r.wobblyUsedRound || 0) < 2 && rand() < 0.12 * randMul) {
      r.wobblyUsedRound = (r.wobblyUsedRound || 0) + 1; r.spinsLeft += 1;
      trig('wobbly_lever', '흔들리는 레버 · 스핀 +1');
    }
    if (r.pendingBonusSpins > 0) {
      r.spinsLeft += r.pendingBonusSpins;
      trig(null, `예약된 스핀 +${r.pendingBonusSpins}`);
      r.pendingBonusSpins = 0;
    }
    if (this.has('iron_mask') && spinNum % 7 === 0) { r.curseShield += 1; trig('iron_mask', '무쇠 가면 · 7스핀마다 저주 방어막 +1'); }
    if (this.has('battery_bundle')) {
      const r2 = this.run;
      for (const c of r2.charms.slice()) {
        const d = CHARM[c.id];
        if (d && d.kind === 'button' && (c.charge || 0) >= (d.charges || 1)) this.chargeRandomButton(1, null);
      }
    }

    // inked arcana — +1 symbol multiplier per charm trigger this spin, resets to 0 on a quiet spin
    if (this.has('inked_arcana')) {
      if (r.triggersThisSpin > 0) {
        r.symMultBonus += r.triggersThisSpin;
        trig('inked_arcana', `발동 ${r.triggersThisSpin}회 · 심볼 배수 +${r.triggersThisSpin} 누적`);
      } else r.symMultBonus = 0;
    }
    r.triggersThisRound += r.triggersThisSpin;
    if (this.has('prayer_bead')) {
      while (r.triggersThisRound >= 5) {
        r.triggersThisRound -= 5; r.pendingLuck += 7;
        trig('prayer_bead', '유물 5회 발동 · Luck +7');
      }
    }

    this.trackAssets();
    const rec = this.records;
    rec.totalSpins = (rec.totalSpins || 0) + 1;
    rec.bestSingleSpin = Math.max(rec.bestSingleSpin || 0, r.bestSpin || 0);
    rec.bestAssets = Math.max(rec.bestAssets || 0, r.coins + r.atm, r.maxAssets || 0);
    rec.totalCurse = r.curseCount || 0;
    rec.updatedAt = Date.now();

    return {
      grid: grid.slice(),
      luck, luckLog, spark,
      hits: hitList.map((h) => ({
        id: h.id, name: PATTERN[h.id].name, kr: PATTERN[h.id].kr, symbol: h.symbol,
        cells: h.cells.slice(), score: h.score, pv: h.pv, sv: h.sv, size: h.size,
        retrig: !!h.retrig, doubleLedger: !!h.doubleLedger,
      })),
      total, comboMult, bonus, symMultEff, patMultEff, estInt, sacredBonus,
      curse, curseCells, sacred999, negated, negateBy, saw6, curseRolled, sixType, sixCells,
      triggers, blank: !scored && !curseBlocked, curseBlocked, forcedShape,
      spinsLeft: r.spinsLeft, spinNum, isFree, cost, mods: modSummary,
    };
  }

  // ── round end ──────────────────────────────────────────────────────────────
  endRound() {
    const r = this.run;
    if (!r || r.phase !== 'playing') return { error: 'PHASE' };
    const triggers = [];
    const trig = (charmId, text) => {
      const c = charmId ? CHARM[charmId] : null;
      triggers.push({ charm: charmId, name: c ? c.name : '', emoji: c ? c.emoji : '✦', text });
    };
    let ticket = Math.max(0, r.roundTickets || (r.roundMode === 'fewer' ? 2 : 1));
    if (this.has('copper_piggy')) { ticket = Math.max(0, ticket - 1); trig('copper_piggy', '구리 저금통 · 완료 티켓 -1'); }
    r.tickets += ticket;
    // v2.3: 이자 7% — ATM 이 '현금'으로 지급 (자동 복리 금지 → 다시 입금해야 복리)
    const rate = this.effInterestRate();
    let interest = Math.floor(r.atm * rate / 100);
    if (interest > 0 && this.has('glass_jar') && this.rand() < 0.10 * (this.has('lucky_nail') ? 2 : 1)) {
      interest *= 2; trig('glass_jar', '유리 단지 · 이자 2배!');
    }
    if (interest > 0) { r.coins += interest; trig(null, `ATM 이자 ${rate}% 지급 (현금) +${fmtNum(interest)}`); }
    if (this.has('gran_pouch')) {
      r.pouchBonus = Math.max(0, (r.pouchBonus || 0) - 3);
      if (r.pouchBonus <= 0) { this.discardCharm('gran_pouch', trig); trig('gran_pouch', '할머니 돈주머니 · 보너스 소진으로 폐기'); }
      else trig('gran_pouch', `할머니 돈주머니 · 이자 보너스 -3%p (남은 +${r.pouchBonus}%p)`);
    }
    this.chargeAll(99);
    if (this.has('bike_dynamo') && this.rand() < 0.40 * (this.has('lucky_nail') ? 2 : 1)) {
      this.chargeAll(1); trig('bike_dynamo', '버튼 유물 전부 +1 충전');
    }
    if (this.has('free_restock_die')) { r.freeRestocks += 1; trig('free_restock_die', '상점 무료 리롤 +1'); }
    if (this.has('raffle_drum') && this.rand() < 0.40 * (this.has('lucky_nail') ? 2 : 1)) {
      r.tickets += 1; trig('raffle_drum', '추첨 드럼 · 티켓 +1');
    }
    if (this.has('ivy_can')) {
      const ks = Object.keys(r.roundTopSym || {});
      if (ks.length) {
        let top = ks[0]; for (const k of ks) if (r.roundTopSym[k] > r.roundTopSym[top]) top = k;
        if (SYMB[top] && SYMB[top].base !== undefined) { r.symVal[top] += 1; trig('ivy_can', `담쟁이 물조리개 · ${SYMB[top].name} 기본값 +1 영구`); }
      }
    }

    // round-scoped reset
    r.lastRoundHad666 = r.roundHas666; r.roundHas666 = false;
    r.roundEarned = 0; r.roundPatAdd = 0; r.roundPatBaseAdd = 0; r.roundPatDouble = 1; r.roundPatMul = 1;
    r.giltBrushSymbols = []; r.roundSpinIndex = 0; r.roundTopSym = {};
    r.roundMode = null; r.roundTickets = 0; r.freeSpinActive = false; r.spinsLeft = 0;
    r.tokenUsedRound = false; r.wobblyUsedRound = 0; r.pigeonUsedRound = false; r.thimbleUsedRound = false; r.dictUsedRound = false; r.diaryStep = 0;
    r.round += 1;

    const out = { type: 'roundEnd', ticket, interest, triggers, round: r.round };
    if (r.round > r.roundsTotal) {
      const d = this.deadlineEnd(triggers);
      return Object.assign(out, d);
    }
    r.phase = 'roundChoice';
    return out;
  }

  deadlineEnd(triggers) {
    const r = this.run;
    if (r.coins + r.atm >= r.debt) {
      return Object.assign({ type: 'deadlineClear' }, this.clearDeadline(0, triggers));
    }
    // v2.3: Death Countdown 구원 창 (닻·상점 리롤·전화·ATM 긴급 납부)
    r.phase = 'countdown';
    r.countdownUntil = Date.now() + COUNTDOWN_MS;
    return { type: 'countdown', countdownUntil: r.countdownUntil, triggers };
  }

  countdownLeft() { const r = this.run; return r && r.phase === 'countdown' ? Math.max(0, r.countdownUntil - Date.now()) : 0; }

  // 의도적 구원(녹슨 닻): 카운트다운 중 사용 → 라운드 +2
  useAnchorRescue() {
    const r = this.run;
    if (!r || r.phase !== 'countdown') return { error: 'PHASE' };
    if (!this.has('rusty_anchor')) return { error: 'NONE' };
    const triggers = [];
    this.discardCharm('rusty_anchor');
    r.roundsTotal += 2; r.round = r.roundsTotal - 1; r.phase = 'roundChoice';
    triggers.push({ charm: 'rusty_anchor', name: '녹슨 닻', emoji: '⚓', text: '해치를 붙잡았다 · 라운드 +2 후 폐기' });
    return { ok: true, roundsTotal: r.roundsTotal, round: r.round, triggers };
  }

  // 카운트다운 진행 확인 — 시간 종료면 gameover, 빚 납부 가능해졌으면 구원 완료(roundChoice)
  tickCountdown() {
    const r = this.run;
    if (!r || r.phase !== 'countdown') return null;
    if (r.coins + r.atm >= r.debt) { r.phase = 'roundChoice'; return { type: 'rescued' }; }
    if (Date.now() >= r.countdownUntil) {
      r.phase = 'gameover'; r.alive = false;
      this.records.deaths = (this.records.deaths || 0) + 1;
      this.syncRecords();
      return { type: 'gameover' };
    }
    return { type: 'waiting', left: Math.max(0, r.countdownUntil - Date.now()) };
  }

  clearDeadline(skipped = 0, triggers = []) {
    const r = this.run;
    const trig = (charmId, text) => {
      const c = charmId ? CHARM[charmId] : null;
      triggers.push({ charm: charmId, name: c ? c.name : '', emoji: c ? c.emoji : '✦', text });
    };
    const paid = r.debt;
    // v2.3 납부 차감 순서: ATM 예치금 → 보유 코인. 초과분(거스름)은 그대로 유지.
    const payAtm = Math.min(r.atm, r.debt);
    r.atm -= payAtm;
    const remAfterAtm = r.debt - payAtm;
    const payCoins = Math.min(r.coins, remAfterAtm);
    r.coins -= payCoins;
    let ticketsBonus = 0;
    if (skipped > 0) { ticketsBonus = skipped * 4; r.tickets += ticketsBonus; }
    // 각인 [단골] — 데드라인 종료 시 티켓 +3 (보유 유물 1개당)
    const regularN = this.traitCount('regular');
    if (regularN > 0) { r.tickets += 3 * regularN; trig(null, `[단골] 각인 ×${regularN} · 티켓 +${3 * regularN}`); }
    if (this.has('tip_jar') && r.tickets >= r.deadlineIdx) {
      const add = Math.floor(r.tickets / r.deadlineIdx);
      r.tickets += add; trig('tip_jar', `티켓 +${add}`);
    }
    const nextIdx = r.deadlineIdx + 1;
    const coinBonus = 3 * spinCostFor(nextIdx);
    r.coins += coinBonus;
    // 녹슨 트로피 — 가장 값비싼 심볼 기본값 ×1.2
    if (this.has('rusted_trophy')) {
      let top = SYMBOLS[0].id;
      for (const s of SYMBOLS) if (r.symVal[s.id] > r.symVal[top]) top = s.id;
      r.symVal[top] = Math.ceil(r.symVal[top] * 1.2);
      trig('rusted_trophy', `녹슨 트로피 · ${SYMB[top].name} 기본값 ×1.2 (${r.symVal[top]})`);
    }
    // v2.3: D5~D8 클리어 → 서랍 열쇠 드롭
    let key = null;
    if (KEY_DROPS[r.deadlineIdx]) {
      key = KEY_DROPS[r.deadlineIdx];
      if (!Array.isArray(r.keysEarned)) r.keysEarned = [];
      if (!r.keysEarned.includes(key)) r.keysEarned.push(key);
      if (!Array.isArray(this.records.drawerKeys)) this.records.drawerKeys = [false, false, false, false];
      this.records.drawerKeys[key - 1] = true;
      this.records.keys[key] = (this.records.keys[key] || 0) + 1;
      trig(null, `서랍 #${key} 열쇠 획득 — D${r.deadlineIdx} 클리어 (런당 열쇠 1개)`);
    }
    r.clearedDeadlines = (r.clearedDeadlines || 0) + 1;
    this.records.bestDeadline = Math.max(this.records.bestDeadline || 0, r.deadlineIdx);
    this.trackAssets();
    const out = { type: 'deadlineClear', paid, paidAtm: payAtm, paidCoins: payCoins, skipped, ticketsBonus, coinBonus, key, triggers };
    // v2.3.2 (#41480 · cloverpit.wiki.gg The_Telephone): 붉은 전화를 집어 보고("잠시만요" 보류 포함) 아무것도 고르지 않은 채
    // 데드라인이 끝나면 거절 1회 → 666 디스크에 X 1개. 한 번도 집지 않고 넘기면 X 없음.
    if (r.pendingCall === 'red' && r.callViewed && !r.acceptedRed) {
      r.redRejected = Math.min(3, (r.redRejected || 0) + 1);
      out.stalledRed = true; out.redRejected = r.redRejected;
      trig(null, `붉은 전화 미선택 종료 — 666 디스크 X ${r.redRejected}/3`);
    }
    if (r.deadlineIdx >= DEADLINES.length) {
      r.phase = 'ending';
      this.records.escapes = (this.records.escapes || 0) + 1;
      this.syncRecords();
      out.ending = true;
      return out;
    }
    this.prepareCall(nextIdx);
    out.call = r.pendingCall;
    return out;
  }

  payDebtNow() {
    const r = this.run;
    if (!r || !['playing', 'roundChoice', 'countdown'].includes(r.phase)) return { error: 'PHASE' };
    if (r.coins + r.atm < r.debt) return { error: 'SHORT' };
    const skipped = Math.max(0, r.roundsTotal - r.round);
    const out = this.clearDeadline(skipped);
    out.type = 'deadlineClearEarly';
    if (r.phase === 'phone' && !this.run.callOptions.length) out.call = r.pendingCall;
    return out;
  }

  // ── phone calls (v2.3: 리롤·보류·무시 · 등급 가중 1/0.85/0.65/0.40/0.25) ──────
  drawCallOptions(tone) {
    const pool = CALLS[tone].slice();
    const n = Math.min(pool.length, 3 + (this.has('pocket_notebook') ? 1 : 0));
    const picked = [];
    while (picked.length < n && pool.length) {
      let total = 0;
      for (const c of pool) total += (CALL_GRADE_W[c.grade] || 1);
      let roll = this.rand() * total;
      let idx = 0;
      for (let i = 0; i < pool.length; i++) {
        roll -= (CALL_GRADE_W[pool[i].grade] || 1);
        if (roll <= 0) { idx = i; break; }
        idx = i;
      }
      picked.push(pool.splice(idx, 1)[0]);
    }
    return picked.map((c) => c.id);
  }

  prepareCall(nextIdx) {
    const r = this.run;
    r.callForDeadline = nextIdx;
    r.phoneRerollCount = 0; r.phoneFreeUsed = false; r.callHeld = false; r.callViewed = false;
    const redTurn = nextIdx === 3 || nextIdx === 7 || !!r.lastRoundHad666;
    let tone = 'normal';
    if (r.sacredMode) tone = 'white';                       // v2.3 bugfix #4: 성역 이후 전화는 계속 백색 풀
    else if (redTurn) tone = (r.redRejected >= 3 && !r.acceptedRed) ? 'white' : 'red';
    r.pendingCall = tone;
    r.callOptions = this.drawCallOptions(tone);
    r.phase = 'phone';
    return tone;
  }

  phoneRerollCost() {
    const r = this.run;
    const D = r.callForDeadline || r.deadlineIdx;
    return Math.max(1, D - 1) + (r.phoneRerollCount || 0);
  }

  rerollCall() {
    const r = this.run;
    if (!r || r.phase !== 'phone' || !r.pendingCall) return { error: 'PHASE' };
    const cost = this.phoneRerollCost();
    let free = false;
    if (this.has('phone_booth_key') && !r.phoneFreeUsed) { r.phoneFreeUsed = true; free = true; }
    else {
      if (r.tickets < cost) return { error: 'NO_TICKETS', cost };
      r.tickets -= cost;
    }
    r.phoneRerollCount = (r.phoneRerollCount || 0) + 1;
    r.callOptions = this.drawCallOptions(r.pendingCall);
    return { ok: true, free, cost: free ? 0 : cost, options: r.callOptions.slice() };
  }

  holdCall() {
    const r = this.run;
    if (!r || r.phase !== 'phone' || !r.pendingCall) return { error: 'PHASE' };
    r.callHeld = true; r.phase = 'roundChoice';
    return { ok: true, tone: r.pendingCall };
  }

  // v2.3.2 (#41480): 전화를 집어 들었다(=모달을 열어 보았다) 표시 — 보류 후 데드라인 종료 시 X 적립 판정용
  viewCall() {
    const r = this.run;
    if (!r || !r.pendingCall) return false;
    r.callViewed = true;
    return true;
  }

  skipCall() {
    const r = this.run;
    if (!r || r.phase !== 'phone' || !r.pendingCall) return { error: 'PHASE' };
    const tone = r.pendingCall;
    r.pendingCall = null; r.callOptions = []; r.callHeld = false; r.callViewed = false;
    const adv = this.advanceDeadline();
    return Object.assign({}, adv, { type: 'callSkipped', tone });
  }

  chooseCall(id) {
    const r = this.run;
    if (!r || !(r.phase === 'phone' || (r.callHeld && r.pendingCall))) return { error: 'PHASE' };
    if (!r.callOptions.includes(id)) return { error: 'BAD_OPTION' };
    const tone = r.pendingCall;
    const applied = this.applyCall(id);
    if (tone === 'red') r.acceptedRed = true;
    if (tone === 'white') { r.sacredMode = true; r.whiteSeen = true; }
    if (this.has('chant_counter')) { r.tickets += 2; applied.text += ' · 염불 카운터 티켓 +2'; }
    r.pendingCall = null; r.callOptions = []; r.callHeld = false; r.callViewed = false;
    const adv = this.advanceDeadline();
    return Object.assign({}, adv, { type: 'callChosen', tone, applied });
  }

  declineCall() {
    const r = this.run;
    if (!r || r.phase !== 'phone' || r.pendingCall !== 'red') return { error: 'PHASE' };
    r.redRejected += 1;
    r.pendingCall = null; r.callOptions = [];
    const adv = this.advanceDeadline();
    return Object.assign({}, adv, { type: 'callDeclined', redRejected: r.redRejected });
  }

  // ── traits helpers ─────────────────────────────────────────────────────────
  pickTrait() {
    const roll = this.rand() * 100;
    if (roll >= TRAIT_CHANCE_PCT) return null;
    let acc = 0;
    for (const id of TRAIT_IDS) { acc += TRAITS[id].pct; if (roll < acc) return id; }
    return null;
  }

  grantTraitRandom(traitId) {
    const r = this.run;
    if (!TRAITS[traitId]) return null;
    const cand = r.charms.filter((c) => { const d = CHARM[c.id]; return d && !c.trait && d.kind !== 'instant' && d.kind !== 'sacred' && d.kind !== 'curse'; });
    if (!cand.length) return null;
    const pick = cand[Math.floor(this.rand() * cand.length)];
    pick.trait = traitId;
    this.records.traitsSeen[traitId] = true;
    return pick.id;
  }

  halveWeight(sym) {
    const r = this.run;
    const cur = SYMB[sym].weight + (r.symWeightBonus[sym] || 0);
    r.symWeightBonus[sym] = cur / 2 - SYMB[sym].weight;
  }

  applyCall(id) {
    const r = this.run;
    let text = '';
    const symsSmall = PATTERNS.filter((p) => p.placements[0].length <= 3).map((p) => p.id);
    const symsBig = PATTERNS.filter((p) => p.placements[0].length >= 4).map((p) => p.id);
    switch (id) {
      case 'n_slot1': if ((r.callUses.n_slot1 || 0) < 1) { r.slots += 1; text = '유물 슬롯 +1'; } else text = '이미 받은 슬롯 (효과 없음)'; break;
      case 'n_jackpot2': r.jackpotMult *= 2; text = '잭팟 값 2배 (영구)'; break;
      case 'n_ticket5': r.tickets += 5; text = '티켓 +5'; break;
      case 'n_shopdisc2':
        r.shopDisc = 2;
        for (const o of r.shopOffers || []) if (!o.sold) o.price = Math.max(0, o.price - 2);
        text = '상점 유물 -2T (다음 리롤까지)'; break;
      case 'n_recharge': this.chargeAll(99); text = '버튼 유물 전부 충전 회복'; break;
      case 'n_trait_regular': { const cid = this.grantTraitRandom('regular'); text = cid ? `[단골] 각인 → ${CHARM[cid].name}` : '각인할 유물 없음'; break; }
      case 'n_trait_mania': { const cid = this.grantTraitRandom('mania'); text = cid ? `[광기] 각인 → ${CHARM[cid].name}` : '각인할 유물 없음'; break; }
      case 'n_trait_dream': { const cid = this.grantTraitRandom('dream'); text = cid ? `[큰 꿈] 각인 → ${CHARM[cid].name}` : '각인할 유물 없음'; break; }
      case 'n_trait_obsess': { const cid = this.grantTraitRandom('obsess'); text = cid ? `[집념] 각인 → ${CHARM[cid].name}` : '각인할 유물 없음'; break; }
      case 'n_trait_gamble': { const cid = this.grantTraitRandom('gamble'); text = cid ? `[노름] 각인 → ${CHARM[cid].name}` : '각인할 유물 없음'; break; }
      case 'n_trait_invest': { const cid = this.grantTraitRandom('invest'); text = cid ? `[투자] 각인 → ${CHARM[cid].name}` : '각인할 유물 없음'; break; }
      case 'n_w_lemon': r.symWeightBonus.lemon += 0.8; text = '레몬 등장 확률 +1 (영구)'; break;
      case 'n_w_cherry': r.symWeightBonus.cherry += 0.8; text = '체리 등장 확률 +1 (영구)'; break;
      case 'n_w_clover': r.symWeightBonus.clover += 0.8; text = '클로버 등장 확률 +1 (영구)'; break;
      case 'n_w_bell': r.symWeightBonus.bell += 0.8; text = '종 등장 확률 +1 (영구)'; break;
      case 'n_w_diamond': r.symWeightBonus.diamond += 0.8; text = '다이아 등장 확률 +1 (영구)'; break;
      case 'n_w_vault': r.symWeightBonus.vault += 0.8; text = '금고 등장 확률 +1 (영구)'; break;
      case 'n_w_seven': r.symWeightBonus.seven += 0.8; text = '7 등장 확률 +1 (영구)'; break;
      case 'n_v_fruit': r.symVal.cherry *= 2; r.symVal.lemon *= 2; text = '체리·레몬 값 2배'; break;
      case 'n_v_mid': r.symVal.clover *= 2; r.symVal.bell *= 2; text = '클로버·종 값 2배'; break;
      case 'n_v_gem': r.symVal.diamond *= 2; r.symVal.vault *= 2; text = '다이아·금고 값 2배'; break;
      case 'n_v_seven': r.symVal.seven *= 3; text = '7 값 3배'; break;
      case 'n_pat_small': for (const pid of symsSmall) r.patVal[pid] += PATTERN[pid].val; text = '3칸 이하 패턴값 +각자 기본값'; break;
      case 'n_pat_big': for (const pid of symsBig) r.patVal[pid] += PATTERN[pid].val; text = '4칸 이상 패턴값 +각자 기본값'; break;
      case 'r_shop_trait': {
        let n = 0;
        for (const o of r.shopOffers || []) {
          if (o.sold) continue;
          const d = CHARM[o.id];
          if (!d || d.kind === 'instant' || d.kind === 'sacred' || d.kind === 'curse') continue;
          if (!o.trait) { const t = this.pickTrait() || TRAIT_IDS[Math.floor(this.rand() * TRAIT_IDS.length)]; o.trait = t; o.price = Math.max(0, o.price + TRAITS[t].price); n += 1; }
        }
        const cid = this.grantTraitRandom('omen');
        text = `상점 ${n}칸 무작위 각인${cid ? ` · 아무 유물 [불길] 각인 → ${CHARM[cid].name}` : ''}`; break;
      }
      case 'r_ticket2': r.tickets *= 2; r.coins = 0; text = '보유 티켓 ×2 · 코인 0'; break;
      case 'r_shopfree': {
        let n = 0;
        for (const o of r.shopOffers || []) { if (!o.sold && n < 2) { o.price = 0; n += 1; } }
        r.tickets = 0; text = `상점 유물 ${n}개 무료 · 티켓 0`; break;
      }
      case 'r_headache': {
        const prev = (r.callHistory || []).slice();
        let n = 0;
        for (const pid of prev) { if (pid === 'r_headache') continue; this.applyCall(pid); n += 1; }
        const cid = this.grantTraitRandom('omen');
        text = `이전 전화 능력 ${n}개 재발동${cid ? ` · [불길] 각인 → ${CHARM[cid].name}` : ''}`; break;
      }
      case 'r_coin2': r.coins *= 2; r.tickets = 0; text = '보유 코인 ×2 · 티켓 0'; break;
      case 'r_halffruit': this.halveWeight('cherry'); this.halveWeight('lemon'); { const cid = this.grantTraitRandom('omen'); text = `체리·레몬 확률 반감${cid ? ` · [불길] 각인 → ${CHARM[cid].name}` : ''}`; } break;
      case 'r_halfmid': this.halveWeight('clover'); this.halveWeight('bell'); text = '클로버·종 확률 반감'; break;
      case 'r_halfprem': this.halveWeight('diamond'); this.halveWeight('vault'); this.halveWeight('seven'); text = '다이아·금고·7 확률 반감'; break;
      case 'r_debt': r.debtMod = 0.8; r.tickets = Math.floor(r.tickets / 2); text = '다음 데드라인 빚 -20% · 티켓 절반'; break;
      case 'w_sym3': r.symMult += 3; text = '심볼 배수 +3'; break;
      case 'w_pat1': r.patMult += 1; text = '패턴 배수 +1'; break;
      case 'w_charge1':
        if ((r.callUses.w_charge1 || 0) < 2) { r.chargeCost = Math.max(1, (r.chargeCost || 1) - 1); r.callUses.w_charge1 = (r.callUses.w_charge1 || 0) + 1; text = `버튼 충전 요구 -1 (현재 ${r.chargeCost})`; }
        else text = '충전 요구 최소치 도달 (효과 없음)'; break;
      case 'w_heal': {
        let n = 0;
        for (const o of r.shopOffers || []) {
          if (o.sold) continue;
          const d = CHARM[o.id];
          if (!d || d.kind === 'instant' || d.kind === 'sacred' || d.kind === 'curse') continue;
          if (!o.trait) { const t = this.pickTrait() || TRAIT_IDS[Math.floor(this.rand() * TRAIT_IDS.length)]; o.trait = t; o.price = Math.max(0, o.price + TRAITS[t].price); n += 1; }
        }
        let freed = 0;
        for (const o of r.shopOffers || []) { if (!o.sold) { o.price = 0; freed = 1; break; } }
        text = `상점 ${n}칸 무작위 각인${freed ? ' · 1개 무료' : ''}`; break;
      }
      case 'w_retrigger':
        if (!r.callUses.w_retrigger) { r.retriggerAll += 1; r.callUses.w_retrigger = 1; text = '모든 패턴 1회 영구 추가 발동'; }
        else text = '이미 받은 영구 재발동 (효과 없음)'; break;
      case 'w_help': {
        const cands = ['white_candle', 'halo_ring'].filter((cid) => !this.has(cid));
        const pickId = cands.length ? cands[Math.floor(this.rand() * cands.length)] : 'white_candle';
        r.charms.push({ id: pickId, charge: 0, trait: null, uses: 0 });
        this.applyCharmOnAcquire(pickId);
        r.coins = Math.floor(r.coins / 2);
        text = `성역 유물 ${CHARM[pickId].name} 장착 · 보유 코인 절반`; break;
      }
      case 'w_small2': for (const pid of symsSmall) r.patVal[pid] *= 2; text = '3칸 이하 패턴값 2배'; break;
      case 'w_big2': for (const pid of symsBig) r.patVal[pid] *= 2; text = '4칸 이상 패턴값 2배'; break;
      default: text = '';
    }
    if (!Array.isArray(r.callHistory)) r.callHistory = [];
    if (id !== 'r_headache' || true) { r.callHistory.push(id); r.callUses[id] = (r.callUses[id] || 0) + 1; }
    this.trackAssets();
    return { id, text };
  }

  advanceDeadline(targetIdx = null) {
    const r = this.run;
    const next = targetIdx != null ? targetIdx : r.deadlineIdx + 1;
    r.deadlineIdx = next;
    r.deadlineReached = Math.max(r.deadlineReached || 1, next);
    r.debt = Math.max(1, Math.round(deadlineDebt(next) * (r.debtMod || 1)));
    r.debtMod = 1;
    r.round = 1; r.roundsTotal = ROUNDS_PER_DEADLINE;
    r.roundMode = null; r.roundTickets = 0; r.spinsLeft = 0; r.freeSpinActive = false; r.freeSpinUsed = false; r.roundSpinIndex = 0;
    r.roundPatAdd = 0; r.roundPatBaseAdd = 0; r.roundPatDouble = 1; r.roundPatMul = 1; r.roundEarned = 0; r.deadlinePatBonus = 0;
    r.restockPaidCount = 0; r.giltBrushSymbols = [];
    r.lastRoundHad666 = false; r.roundHas666 = false;
    r.phoneRerollCount = 0; r.phoneFreeUsed = false; r.callHeld = false; r.pendingCall = null; r.callOptions = [];
    r.clockUses = 0; r.snapBonus = Object.fromEntries(SYMBOL_IDS.map((id) => [id, 0]));
    r.luckEventsDeadline = 0; r.rainUsedDeadline = false; r.brassUsedDeadline = false;
    r.tokenUsedRound = false; r.wobblyUsedRound = 0; r.pigeonUsedRound = false; r.thimbleUsedRound = false; r.dictUsedRound = false; r.diaryStep = 0;
    r.roundTopSym = {}; r.seedPending = false; r.ashPending = false; r.strayPending = false; r.smallStarPending = false;
    r.shopDisc = 0; r.underSpins = 0;
    r.phase = 'roundChoice';
    // 각인 [노름] — 데드라인마다 무료 리롤 +1
    const gambleN = this.traitCount('gamble');
    if (gambleN > 0) r.freeRestocks = (r.freeRestocks || 0) + gambleN;
    if (next >= 2 && r.olsNext === null) r.olsNext = r.spinNum + 1 + Math.floor(this.rand() * 5);
    this.records.bestDeadline = Math.max(this.records.bestDeadline || 0, next);
    this.records.endlessBest = Math.max(this.records.endlessBest || 0, next > DEADLINES.length ? next : 0);
    this.refreshShop(true, { silent: true });
    return { type: 'advance', deadlineIdx: next, debt: r.debt };
  }

  continueEndless() {
    const r = this.run;
    if (!r || r.phase !== 'ending') return { error: 'PHASE' };
    const res = this.advanceDeadline(r.deadlineIdx + 1);
    const tone = this.prepareCall(r.deadlineIdx);   // v2.3 bugfix #5: D10 전화 누락 수정
    return Object.assign(res, { type: 'advanceCall', call: tone });
  }

  // ── banks (v2.3: 입금은 빚의 5% 단위 · 예치금은 빚을 넘을 수 없다) ─────────
  depositUnit() { const r = this.run; return r ? Math.max(1, Math.ceil(r.debt * DEPOSIT_UNIT)) : 1; }
  maxDeposit() { const r = this.run; return r ? Math.max(0, Math.min(r.coins, r.debt - r.atm)) : 0; }

  deposit(amount) {
    const r = this.run;
    if (!r) return 0;
    const room = Math.max(0, r.debt - r.atm);          // 입금액은 현재 빚을 넘길 수 없다
    const a = Math.max(0, Math.min(Math.floor(Number(amount) || 0), r.coins, room));
    if (!a) return 0;
    r.coins -= a; r.atm += a; this.trackAssets();
    return a;
  }
  depositStep() { return this.deposit(this.depositUnit()); }
  depositPct(p) { const r = this.run; return this.deposit(Math.max(1, Math.floor(this.depositUnit() * p))); }

  withdraw(amount) {
    const r = this.run;
    if (!r) return 0;
    const a = Math.max(0, Math.min(Math.floor(Number(amount) || 0), r.atm));
    if (!a) return 0;
    r.atm -= a; r.coins += a; this.trackAssets();
    return a;
  }
  withdrawStep() { return this.withdraw(this.depositUnit()); }
  withdrawPct(p) { const r = this.run; return this.withdraw(Math.ceil(r.atm * p)); }
  withdrawMax() { const r = this.run; return this.withdraw(r.atm); }

  // ── shop ───────────────────────────────────────────────────────────────────
  restockCost() {
    const r = this.run;
    let c = restockBaseFor(r.deadlineIdx, r.debt);
    if (this.has('old_cabinet_key')) c = Math.ceil(c * 1.25);
    for (let i = 0; i < (r.restockPaidCount || 0); i++) c += Math.max(1, Math.floor(c / 5));
    return c;
  }

  _rollOffer(pool) {
    // 7단계 reroll 모델: 균등 추첨 → rt 등급 reroll 확률만큼 다시 굴림 (최대 100회, 실패 시 첫 결과 유지)
    const first = pool[Math.floor(this.rand() * pool.length)];
    let cand = first;
    for (let attempt = 0; attempt < SHOP_REROLL_MAX; attempt++) {
      cand = pool[Math.floor(this.rand() * pool.length)];
      const p = REROLL_TIER_PCT[cand.rt] / 100;
      if (this.rand() >= p) return cand;
    }
    return first;
  }

  offerPrice(def, traitId) {
    const r = this.run;
    let price = def.price + (traitId && TRAITS[traitId] ? TRAITS[traitId].price : 0);
    if (this.has('loyal_stamp')) price -= 1;
    if (this.has('green_apron') && (r.freeRestocks || 0) > 0) price -= 1;
    price -= (r.shopDisc || 0);
    return Math.max(0, price);
  }

  refreshShop(free = false, opts = {}) {
    const r = this.run;
    if (!free) {
      if (r.freeRestocks > 0) r.freeRestocks -= 1;
      else {
        const cost = this.restockCost();
        if (r.coins < cost) return { error: 'NO_COINS', cost };
        r.coins -= cost; r.restockPaidCount = (r.restockPaidCount || 0) + 1;
      }
    }
    const owned = new Set(r.charms.map((c) => c.id));
    const pool = SHOP_CHARMS.filter((c) => !owned.has(c.id));
    const offers = [];
    while (offers.length < 4 && pool.length) {
      const pick = this._rollOffer(pool);
      pool.splice(pool.indexOf(pick), 1);
      let trait = null;
      if (pick.kind !== 'instant' && pick.kind !== 'sacred' && pick.kind !== 'curse') trait = this.pickTrait();
      offers.push({ id: pick.id, price: this.offerPrice(pick, trait), sold: false, trait });
    }
    r.shopOffers = offers;
    r.shopDisc = 0;
    if (!opts.silent) {
      // Restock 훅: 계량기 — 상점 리롤마다 무작위 버튼 유물 1개 +1 충전
      if (this.has('meter_box')) { if (this.chargeRandomButton(1)) opts.trig?.('meter_box', '상점 리롤 · 버튼 유물 +1 충전'); }
    }
    return { ok: true, offers };
  }

  buyCharm(idx) {
    const r = this.run;
    const off = r && r.shopOffers ? r.shopOffers[idx] : null;
    if (!off || off.sold) return { error: 'SOLD' };
    if (r.tickets < off.price) return { error: 'NO_TICKETS', price: off.price };
    const c = CHARM[off.id];
    if (!c) return { error: 'BAD_OFFER' };
    const kind = c.kind || 'passive';
    if (kind !== 'instant' && r.charms.length >= r.slots) return { error: 'NO_SLOT' };
    const price = off.price;
    r.tickets -= price;
    off.sold = true;
    const triggers = [];
    const trig = (charmId, text) => triggers.push({ charm: charmId, name: CHARM[charmId].name, emoji: CHARM[charmId].emoji, text });
    if (kind === 'instant') {
      this.applyInstantCharm(off.id, trig);
    } else {
      r.charms.push({ id: off.id, charge: kind === 'button' ? 1 : 0, trait: off.trait || null, uses: 0 });
      if (off.trait) this.records.traitsSeen[off.trait] = true;
      this.applyCharmOnAcquire(off.id, trig);
    }
    if (this.has('stamp_book') && this.rand() < 0.20 * (this.has('lucky_nail') ? 2 : 1)) {
      r.tickets += 1; trig('stamp_book', '우표 수집책 · 티켓 1장 환급');
    }
    this.records.charmsSeen[off.id] = true;
    return { ok: true, id: off.id, charm: c, price, triggers, trait: off.trait || null };
  }

  // passive bonuses that apply the moment a charm is equipped
  applyCharmOnAcquire(id, trig) {
    const r = this.run;
    if (!r) return;
    const t = trig || (() => {});
    if (id === 'old_deed') { r.slots += 2; t('old_deed', '유물 슬롯 +2'); }
    else if (id === 'old_passbook') { r.interestRate += 5; t('old_passbook', '이자율 +5%p'); }
    else if (id === 'gran_pouch') { r.pouchBonus = 15; t('gran_pouch', '이자율(자체 보너스) +15%p'); }
    else if (id === 'copper_piggy') { r.interestRate += 3; t('copper_piggy', '이자율 +3%p'); }
    else if (id === 'tin_shed') { r.slots += 1; r.interestRate -= 2; t('tin_shed', '슬롯 +1 · 이자율 -2%p'); }
    else if (id === 'old_cabinet_key') { r.slots += 2; t('old_cabinet_key', '유물 슬롯 +2 · 리롤 비용 +25%'); }
    else if (id === 'rusty_compass') { r.patVal.vee += 2; r.patVal.peak += 2; t('rusty_compass', 'V자·역V자 패턴값 +2 영구'); }
    else if (id === 'cracked_mirror') { r.patVal.x += 3; t('cracked_mirror', 'X자 패턴값 +3 영구'); }
    else if (id === 'black_candle') { r.curseChanceAdd += 1; r.patMult += 1; t('black_candle', '저주 확률 +1%p · 패턴 배수 +1'); }
    else if (id === 'cursed_diary') { r.curseChanceAdd += 1.5; t('cursed_diary', '저주 확률 +1.5%p'); }
    else if (id === 'ash_circle') { r.curseChanceAdd += 1; t('ash_circle', '저주 확률 +1%p'); }
    else if (id === 'halo_ring') { if (r.sacredMode) { r.retriggerAll += 1; t('halo_ring', '빛의 고리 · 모든 패턴 1회 추가 발동'); } }
  }

  applyInstantCharm(id, trig) {
    const r = this.run;
    if (id === 'split_cassette') { r.roundsTotal += 1; trig('split_cassette', '이번 데드라인 라운드 +1'); }
    else if (id === 'gold_lighter') {
      for (const s of SYMBOLS) r.symVal[s.id] += s.base;
      r.freeRestocks += 1;
      trig('gold_lighter', '모든 심볼 기본값만큼 영구 성장 · 상점 무료 리롤');
    } else if (id === 'coupon_scissors') { r.tickets += 4; trig('coupon_scissors', '티켓 +4'); }
    else if (id === 'cardboard_box') { r.slots += 1; trig('cardboard_box', '유물 슬롯 +1'); }
    else if (id === 'mini_crowbar') { r.freeRestocks += 3; trig('mini_crowbar', '무료 리롤 +3'); }
    else if (id === 'car_battery') { this.chargeAll(99); trig('car_battery', '버튼 유물 전부 충전 회복'); }
  }

  sellValue(ch) {
    if (!ch) return 0;
    const def = CHARM[ch.id];
    if (!def) return 0;
    let v = def.price;
    if (ch.trait && TRAITS[ch.trait]) v += TRAITS[ch.trait].price;
    return Math.max(0, v);
  }

  sellCharm(idx) {
    const r = this.run;
    const ch = r && r.charms[idx];
    if (!ch) return { error: 'NONE' };
    const id = ch.id;
    const def = CHARM[id];
    if (def && def.sellable === false) return { error: 'UNSELLABLE' };
    const value = this.sellValue(ch);
    r.charms.splice(idx, 1);
    // v2.3 bugfix #2: 장착 시 적용했던 패시브를 판매 시 전부 원복
    if (id === 'old_passbook') r.interestRate -= 5;
    else if (id === 'old_deed') r.slots = Math.max(0, r.slots - 2);
    else if (id === 'gran_pouch') r.pouchBonus = 0;
    else if (id === 'copper_piggy') r.interestRate -= 3;
    else if (id === 'tin_shed') { r.slots = Math.max(0, r.slots - 1); r.interestRate += 2; }
    else if (id === 'old_cabinet_key') r.slots = Math.max(0, r.slots - 2);
    r.tickets += value;   // v2.3: 판매가 = 재판매가 (기본가 + 각인 보정), +1T 고정 아님
    const triggers = [{ charm: id, name: def.name, emoji: def.emoji, text: `재판매 · 티켓 +${value}` }];
    if (id !== 'brass_scrub') this._brassScrub((cid, tx) => triggers.push({ charm: cid, name: CHARM[cid].name, emoji: CHARM[cid].emoji, text: tx }));
    return { ok: true, id, value, triggers };
  }

  useButtonCharm(idx) {
    const r = this.run;
    if (!r || r.phase !== 'playing') return { error: 'PHASE' };
    const ch = r.charms[idx];
    if (!ch) return { error: 'NONE' };
    const def = CHARM[ch.id];
    if (!def || (def.kind !== 'button' && def.type !== 'button')) return { error: 'NOT_BUTTON' };
    const need = Math.max(1, r.chargeCost || 1);
    if ((ch.charge || 0) < need) return { error: 'NO_CHARGE' };
    let text = '';
    let discarded = false;
    if (ch.id === 'silver_liner') { r.pendingLuck += 7; r.pendingBonusSpins += 1; text = '다음 스핀 Luck +7 · 그 뒤 스핀 +1'; }
    else if (ch.id === 'drip_candle') { r.pendingLuck += 4; text = '다음 스핀 Luck +4'; }
    else if (ch.id === 'brass_bell') { r.symMult += 1; text = '심볼 배수 +1 (영구)'; }
    else if (ch.id === 'stopped_clock') {
      r.roundsTotal += 1; r.clockUses = (r.clockUses || 0) + 1; text = '이번 데드라인 라운드 +1';
      if (r.clockUses >= 5) { this.discardCharm('stopped_clock'); discarded = true; text += ' · 이번 데드라인 5회 사용으로 폐기'; }
    } else if (ch.id === 'gilt_brush') {
      if (!r.giltBrushSymbols.length) return { error: 'NO_TARGET' };
      for (const s of r.giltBrushSymbols) r.symVal[s] += SYMB[s].base;
      text = `이번 라운드 득점 심볼(${r.giltBrushSymbols.map((s) => SYMB[s].name).join('·')}) 기본값만큼 영구 성장`;
    } else if (ch.id.startsWith('snap_')) {
      const sym = ch.id.slice(5);
      if (SYMB[sym] && r.snapBonus[sym] !== undefined) { r.snapBonus[sym] += 1.6; text = `${SYMB[sym].name} 확률 +2 (이번 데드라인)`; }
    } else if (ch.id === 'iron_knuckle') {
      if (r.deadlineIdx < 3) return { error: 'TOO_EARLY' };
      r.curseShield += 1; text = `666 차단 1회 부여 (방어막 ${r.curseShield})`;
    } else if (ch.id === 'hand_crank') {
      const target = this.chargeRandomButton(1, 'hand_crank');
      text = target ? `${CHARM[target].name} 충전 +1` : '다른 버튼 유물이 없다';
    } else return { error: 'UNKNOWN' };
    ch.charge = Math.max(0, (ch.charge || 0) - need);
    return { ok: true, id: ch.id, name: def.name, emoji: def.emoji, text, discarded };
  }
}
