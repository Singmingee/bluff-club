// ─────────────────────────────────────────────────────────────────────────────
// DEBT PIT v2.4 — game engine (pure logic, no DOM)
//   v2.4 (공식 위키 1:1 완전체): 원작 11패턴(X-CROSS 제거) · Luck 무작위 N칸 · 전화 종류는 집는 순간 결정 ·
//         성역 유물 11종(원작 10 + 백색 초) & S형 2연 천사의 손 버튼 개방 · 붉은 버튼 충전(발동 시 전부 소모·라운드 +1) ·
//         서랍 4칸 · 시체 조각 5(666 드롭·빚 +5%·해골) · 기억 카드 20 + 메모리 팩 + 하드 모드(+25% 누적) ·
//         엔딩 배드/굿 분기 + ENDLESS · 심볼 수정자 6종 획득 경로(유물 32종) · 유물 176종(일반 160 + 성역 11 + 시체 5)
// ─────────────────────────────────────────────────────────────────────────────
import {
  SYMBOLS, SYMBOL_IDS, SYMB, PATTERNS, PATTERN, PATTERN_IDS, BASE_PATTERN_IDS, S2_TYPES, S2_IDS, CHARMS, CHARM, SHOP_CHARMS, GENERAL_CHARMS,
  CALLS, CALL_BY_ID, CALL_META, RARITY, LS,
  DEADLINES, ROUNDS_PER_DEADLINE, SPINS_MOST, SPINS_FEWER, BASE_SLOTS, MAX_SLOTS, HARD_DEBT_STEP, CORPSE_DEBT, BASE_INTEREST,
  CURSE_FROM, CURSE_BASE, CURSE_CAP, SIX_DOUBLE, SIX_SINGLE, START_COINS, START_TICKETS, START_ATM,
  DEPOSIT_UNIT, COUNTDOWN_MS, KEY_DROPS, MAX_DEBT_SAFE,
  REROLL_TIER_PCT, SHOP_REROLL_MAX, MODIFIERS, MODIFIER_IDS, TRAITS, TRAIT_IDS, TRAIT_CHANCE_PCT,
  CALL_GRADE_W, CALL_REROLL_MAX,
  MOD_GRANTS, MOD_SCALERS, MOD_SCALER_BY_CHARM, MEMORY_CARD, MEMORY_CARDS, CARD_GRADE_W, CARD_BANNED_CHARMS, TRAIT_FORCED_PCT,
  CORPSE_IDS, CORPSE_LIMB_IDS, SACRED_CHARM_IDS, ORIGINAL_SACRED_IDS, isButtonCharm,
  spinCostFor, deadlineDebt, restockBaseFor,
} from './data.js';

const M12_MAX_BONUS = 16;   // v2.5.3 (P2-15): M12 저축 통장 이자 보너스 누적 상한(+16%p)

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
// v2.5.1 (P0-1): 조기 납부·메모리 팩·보너스 박스 공통 — 남은 라운드 수(endRound가 r.round를 이미 +1 한 뒤이므로 +1 보정)
export function remainingRounds(r) {
  return r ? Math.max(0, r.roundsTotal - r.round + 1) : 0;
}

export function defaultRecords() {
  return {
    v: 3, bestDeadline: 0, bestSingleSpin: 0, bestAssets: 0, runs: 0, escapes: 0,
    endlessBest: 0, totalSpins: 0, totalCurse: 0, deaths: 0, keys: {}, drawerKeys: [false, false, false, false],
    charmsSeen: {}, traitsSeen: {}, corpseSeen: {}, cards: {}, hardUnlocked: false, goodEndings: 0, badEndings: 0,
    packs: 0, pendingDrawers: [null, null, null, null], updatedAt: 0,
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
    freeRestocks: 0, restockPaidCount: 0, shopOffers: [], shopDisc: 0, lighterPrice: 1,
    blankStreak: 0, scoreStreak: 0, spinNum: 0, ilsOffset: Math.floor(Math.random() * 5), olsNext: null,
    lastSpinBlank: false, smallStarPending: false, seedPending: false, ashPending: false, strayPending: false,
    lastRoundHad666: false, roundHas666: false, curseCount: 0,
    lastRoundHad999: false, roundHas999: false, deadlineHad666: false, deadlineHad999: false, roundSaw666: false,
    redRejected: 0, acceptedRed: false, sacredMode: false, whiteSeen: false,
    roundEarned: 0, totalEarned: 0, bestSpin: 0, maxAssets: START_COINS + START_ATM,
    giltBrushSymbols: [], clockUses: 0, triggersThisRound: 0, triggersThisSpin: 0,
    dustUses: 0, chiliUses: 0,
    pendingCall: null, callForDeadline: 0, callOptions: [], callHeld: false, callViewed: false, callHungUp: false, ringing: false, phoneRerollCount: 0, phoneRerollTotal: 0, phoneFreeUsed: false, callHistory: [], callUses: {},
    snapBonus, symMod, luckEventsDeadline: 0, rainUsedDeadline: false, brassUsedDeadline: false,
    tokenUsedRound: false, wobblyUsedRound: 0, pigeonUsedRound: false, thimbleUsedRound: false, dictUsedRound: false,
    diaryStep: 0, roundTopSym: {},
    // v2.4 신규 상태
    card: null, hard: false, drawers: [[], [], [], []], corpseFound: {}, corpseQueue: [],
    s2Unlocked: [], roundSymMul: 1, retrigRound: 0, fruitRetrig: 0, eyeEarned: 0, roundLost666: 0, jackpotPending: 0,
    modBonus: { dealer: 0, king: 0, boss: 0 }, modDecay: { tutor: 0, electric: 0, fortune: 0 },
    autoTriggerNext: false, lockringUses: 0, cardInvest: 0, packAccepted: 0,
    keyOffer: null, keyTaken: false, keyType: null, endingKind: null,
    countdownUntil: 0, keysEarned: [],
    introDone: undefined,
    alive: true,
    // v2.5.2 신규 원작 유물 32종 상태
    jackpotNextRound: 0, sixPending: 0, crossBonus: 0, crossDown: false,
    roundGemMul: 1, deadlineSymValMul: 1,
    pepperRotten: 0, pepperCrushed: 0, pepperGold: 0, paintYellowRound: 0, paintBlueRound: 0,
    noseStreak: 0, gemStreak: 0, nosePending: false, eyePending: false,
    charmResellBonus: 0, hourglassTurns: 0, fruitBasketRounds: 0, aceClubsAcc: 0, aceSpadesAcc: 0,
    jimbo: null, jimboSpinAdj: 0, jimboRounds: 0, blackPitSealed: null, vortexSealed: null, mawSealed: null, lastSkipped: 0,
  };
}

export function normalizeRun(saved) {
  const base = freshRun();
  if (!saved || typeof saved !== 'object') return base;
  const out = Object.assign(base, saved);
  out.symVal = Object.assign({}, base.symVal, saved.symVal || {});
  out.symWeightBonus = Object.assign({}, base.symWeightBonus, saved.symWeightBonus || {});
  out.patVal = Object.assign({}, base.patVal, saved.patVal || {});
  for (const k of Object.keys(base.patVal)) if (out.patVal[k] === undefined) out.patVal[k] = base.patVal[k];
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
  out.drawers = [0, 1, 2, 3].map((i) => {
    const d = Array.isArray(saved.drawers) ? saved.drawers[i] : [];
    return Array.isArray(d) ? d.filter((c) => c && CHARM[c.id]).map((c) => ({ id: c.id, charge: c.charge || 0, trait: c.trait || null, uses: c.uses || 0 })) : [];
  });
  if (!Array.isArray(out.s2Unlocked)) out.s2Unlocked = [];
  out.s2Unlocked = out.s2Unlocked.filter((x) => S2_IDS.includes(x));
  if (!out.corpseFound || typeof out.corpseFound !== 'object') out.corpseFound = {};
  if (!Array.isArray(out.corpseQueue)) out.corpseQueue = [];
  out.modBonus = Object.assign({ dealer: 0, king: 0, boss: 0 }, saved.modBonus || {});
  out.modDecay = Object.assign({ tutor: 0, electric: 0, fortune: 0 }, saved.modDecay || {});
  if (out.card && !MEMORY_CARD[out.card]) out.card = null;
  if (out.phase === 'countdown' && !out.countdownUntil) out.countdownUntil = Date.now() + COUNTDOWN_MS;
  // v2.5.1 (P0-3): 엔딩 열쇠 제안은 '시체 5종 장착 중'일 때만 — 장착이 깨진 세이브의 제안은 철회
  if (out.keyOfferAt && !out.keyTaken && !CORPSE_IDS.every((id) => out.charms.some((c) => c.id === id))) { out.keyOfferAt = 0; out.keyOffer = null; }
  return out;
}

// ── pattern detection (5×3) ────────────────────────────────────────────────
function isSubset(a, b) {
  for (let i = 0; i < a.length; i++) if (!b.includes(a[i])) return false;
  return true;
}

// v2.4 (원작 1:1): 기본 9종(LINE-3·4·FULL-5·V/역V·산·골·EYE·JACKPOT) + S형 2연 3종(HOR-S/VER-S/DIAG-S ×0.5)
//   · S형 2연은 opts.s2 에 담긴 종류만 · "더 큰 패턴에 안 덮인 모든 인접 2연" (잭팟 안에선 무용)
export function findPatterns(grid, opts) {
  const s2types = (opts && Array.isArray(opts.s2)) ? opts.s2.filter((t) => S2_TYPES[t]) : [];
  const hits = [];
  for (const s of SYMBOL_IDS) {
    const matched = [];
    for (const p of PATTERNS) {
      if (p.hidden) continue;
      for (const cells of p.placements) {
        let ok = true;
        for (let k = 0; k < cells.length; k++) if (grid[cells[k]] !== s) { ok = false; break; }
        if (ok) matched.push({ id: p.id, symbol: s, cells: cells.slice(), val: p.val });
      }
    }
    if (!matched.length) continue;
    const nonJp = matched.filter((m) => m.id !== 'jackpot');
    const filtered = nonJp.filter((a) => !nonJp.some((b) => b !== a && b.val > a.val && isSubset(a.cells, b.cells)));
    for (const h of filtered) hits.push(h);
    const jp = matched.find((m) => m.id === 'jackpot');
    if (jp) hits.push(jp);
  }
  if (s2types.length) {
    for (const s of SYMBOL_IDS) {
      const owned = hits.filter((h) => h.symbol === s);
      for (const t of s2types) {
        for (const pair of S2_TYPES[t]) {
          if (grid[pair[0]] !== s || grid[pair[1]] !== s) continue;
          if (owned.some((h) => h.cells.includes(pair[0]) && h.cells.includes(pair[1]))) continue; // 더 큰 패턴에 덮임(잭팟 포함)
          hits.push({ id: 's2', symbol: s, cells: pair.slice(), val: PATTERN.s2.val, s2: t });
        }
      }
    }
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

// v2.4 (P1 #8): Luck N → 모양 강제 없이 무작위 N칸을 같은 심볼로 (원작 1:1)
function pickLuckCells(luck, rand) {
  const n = Math.min(15, Math.max(0, Math.floor(luck)));
  if (n <= 0) return { cells: [], exact: 0 };
  if (n >= 15) return { cells: Array.from({ length: 15 }, (_, i) => i), exact: 15 };
  const pool = Array.from({ length: 15 }, (_, i) => i);
  const cells = [];
  for (let k = 0; k < n; k++) cells.push(pool.splice(Math.floor(rand() * pool.length), 1)[0]);
  return { cells, exact: n };
}

// ── Game ─────────────────────────────────────────────────────────────────────
export class Game {
  constructor(records) {
    this.records = records || defaultRecords();
    const dr = defaultRecords();
    for (const k of Object.keys(dr)) if (this.records[k] === undefined) this.records[k] = dr[k];
    if (!this.records.charmsSeen) this.records.charmsSeen = {};
    if (!this.records.traitsSeen) this.records.traitsSeen = {};
    if (!this.records.corpseSeen) this.records.corpseSeen = {};
    if (!this.records.cards || typeof this.records.cards !== 'object') this.records.cards = {};
    if (!Array.isArray(this.records.drawerKeys)) this.records.drawerKeys = [false, false, false, false];
    if (!Array.isArray(this.records.pendingDrawers)) this.records.pendingDrawers = [null, null, null, null];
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
    if (r.card === 'M12') rate += Math.min(M12_MAX_BONUS, r.cardInvest || 0);   // v2.5.3: 이 카드 보너스 상한 +16%p (기본 7% + 16% = 최대 23%)
    if (this.has('pawn_ticket') && r.atm >= r.debt * 0.5) rate += 4;
    if (this.has('loan_shark_pen') && r.coins >= 100) rate += 5;
    if (this.has('jimbo_doll') && r.jimbo && Array.isArray(r.jimbo.ups) && r.jimbo.ups.includes('interest5')) rate += 5;   // v2.5.2
    if (this.has('evil_deal')) rate *= 2;   // v2.5.2 악마의 계약서 — 이자 ×2
    return Math.max(0, rate);
  }
  interestEstimate() { const r = this.run; return r ? Math.floor(r.atm * this.effInterestRate() / 100) : 0; }

  symMultEff() {
    const r = this.run;
    let v = (r.symMult || 0)
      + (this.has('punch_card') ? Math.floor(r.tickets / 5) : 0)
      + this.traitCount('mania') * 2
      + (r.symMultBonus || 0)
      + (this.has('shopping_cart') ? 2 * (r.freeRestocks || 0) : 0)
      + (this.has('recorded_voicemail') ? (r.phoneRerollTotal || 0) : 0);
    if (this.has('black_lotus')) v += r.charms.reduce((s, c) => s + this.sellValue(c), 0);   // v2.5.2 검은 연꽃 — 재판매가 총합
    if (this.has('jimbo_doll') && r.jimbo && Array.isArray(r.jimbo.ups) && r.jimbo.ups.includes('sym5')) v += 5;   // v2.5.2
    if (r.roundSymMul && r.roundSymMul !== 1) v *= r.roundSymMul;
    if (this.has('evil_deal')) v *= 2;   // v2.5.2 악마의 계약서 — 심볼 배수 ×2
    return v;
  }
  patMultEff() {
    const r = this.run;
    const traitCharms = r.charms.filter((c) => c.trait && TRAITS[c.trait]).length;
    let v = (r.patMult || 0) + (r.deadlinePatBonus || 0) + this.traitCount('dream')
      + (this.has('holey_wallet') ? Math.floor(r.tickets / 15) : 0)
      + (this.has('collector_album') ? traitCharms : 0);
    // v2.5.2 신규 유물
    if (this.has('flip_cross')) v += (r.crossBonus || 0);
    if (this.has('chastity_belt')) v += Math.min(3, r.redRejected || 0);
    if (this.has('jimbo_doll') && r.jimbo && Array.isArray(r.jimbo.ups) && r.jimbo.ups.includes('pat3')) v += 3;
    if (this.has('evil_deal')) v *= 2;
    return v;
  }
  curseChance() {
    const r = this.run; if (!r || r.deadlineIdx < CURSE_FROM) return 0;
    let mult = r.curseChanceMult || 1;
    if (r.card === 'M10') mult *= 2;
    if (this.has('evil_deal')) mult *= 2;   // v2.5.2 악마의 계약서 — 666 확률 ×2
    if (r.card === 'M09' && r.phase === 'playing') {
      // v2.5.1 (P1-4): 무료 1스핀은 'Most Spins 선택'으로 취급 → 666 ×2
      if (r.roundMode === 'fewer') mult *= 0.5; else if (r.roundMode === 'most' || r.roundMode === 'under' || r.roundMode === 'free') mult *= 2;
    }
    let add = r.curseChanceAdd + this.traitCount('omen') * 0.6;
    if (this.has('flip_cross') && r.crossDown) add += 3;                       // v2.5.2 뒤집히는 십자가(뒷면)
    if (this.has('jimbo_doll') && r.jimbo) {                                    // v2.5.2 수상한 꼬마 인형 단점
      if (r.jimbo.down === 'curse15') add += 1.5; else if (r.jimbo.down === 'curse30') add += 3.0;
    }
    return Math.min(CURSE_CAP, CURSE_BASE * mult + add);
  }

  // v2.4.1 (공식 교차검증 A1): 빚 = 기본 → 기억 카드 → 하드(+25%/데드라인 누적, D1 0%) → 시체 조각(+5%/개) → 유물
  equippedCorpseCount() { const r = this.run; return r ? r.charms.filter((c) => CHARM[c.id] && CHARM[c.id].kind === 'corpse').length : 0; }
  debtFor(idx) {
    const r = this.run;
    let v = deadlineDebt(idx);
    if (r) {
      if (r.card === 'M08') v *= 2;                                  // 1) 기억 카드
      if (r.card === 'M06') v *= 0.5;
      if (r.hard) v *= (1 + HARD_DEBT_STEP * (idx - 1));             // 2) 하드 모드 (+25% 누적)
      v *= (1 + CORPSE_DEBT * this.equippedCorpseCount());           // 3) 시체 조각 (+5%/개)
    }
    return Math.max(1, Math.round(v));
  }
  // v2.4.1 (A4): 굿 엔딩 전제 — 서랍 4칸 모두 해금 + 시체 조각 5종 모두 장착
  canGoodEnding() {
    const r = this.run; if (!r) return false;
    const allDrawers = !!(this.records.drawerKeys && this.records.drawerKeys.every(Boolean));
    const allCorpsesEquipped = CORPSE_IDS.every((id) => r.charms.some((c) => c.id === id));
    return allDrawers && allCorpsesEquipped;
  }

  // v2.4: 심볼 수정자 부여 확률표 — QA setMod(r.symMod) + 유물(MOD_GRANTS) + 스케일링/감소형(MOD_SCALERS)
  modTable() {
    const r = this.run; const t = {};
    for (const s of SYMBOL_IDS) { t[s] = {}; for (const m of MODIFIER_IDS) t[s][m] = (r.symMod && r.symMod[s] && r.symMod[s][m]) || 0; }
    for (const c of r.charms) {
      const grants = MOD_GRANTS[c.id];
      if (grants) for (const g of grants) for (const s of g.syms) t[s][g.mod] = (t[s][g.mod] || 0) + g.pct;
      const sc = MOD_SCALER_BY_CHARM[c.id];
      if (sc) {
        let pct;
        if (sc.bonusKey) pct = Math.min(sc.cap, sc.base + sc.step * ((r.modBonus && r.modBonus[sc.bonusKey]) || 0));
        else pct = Math.max(0, sc.base - ((r.modDecay && r.modDecay[sc.key]) || 0));
        if (pct > 0) for (const s of SYMBOL_IDS) t[s][sc.mod] = (t[s][sc.mod] || 0) + pct;
      }
    }
    return t;
  }
  modChance(sym, mod) { const t = this.modTable(); return (t[sym] && t[sym][mod]) || 0; }

  _applyCardStart() {
    const r = this.run;
    if (!r || !r.card) return;
    switch (r.card) {
      case 'M03': r.roundsTotal = 7; break;
      case 'M04': r.roundsTotal = 1; r.coins = 27; r.tickets = 5; break;
      case 'M05': r.tickets = 12; break;
      case 'M06': r.atm = 15; r.coins = 0; break;
      case 'M13': r.slots = Math.max(1, BASE_SLOTS - 1); break;
      case 'M15': {
        const pool = SYMBOL_IDS.slice();
        for (let k = 0; k < 2 && pool.length; k++) {
          const sym = pool.splice(Math.floor(this.rand() * pool.length), 1)[0];
          this.halveWeight(sym);
        }
        break;
      }
      case 'M19': r.tickets = 4; break;
      default: break;
    }
  }

  _restorePendingDrawers() {
    const r = this.run;
    const pend = this.records.pendingDrawers;
    if (Array.isArray(pend)) {
      for (let i = 0; i < 4; i++) {
        if (!pend[i]) continue;
        if (this.records.drawerKeys[i] && r.drawers[i] && !r.drawers[i].length) {
          // 이전 런 서랍 물품 → 새 런 시작 시 시체 조각으로 등장
          const limb = CORPSE_LIMB_IDS[Math.floor(this.rand() * CORPSE_LIMB_IDS.length)];
          r.drawers[i].push({ id: limb, charge: 0, trait: null, uses: 0 });
          r.corpseFound[limb] = true; this.records.corpseSeen[limb] = true;
        }
      }
    }
    this.records.pendingDrawers = [null, null, null, null];
  }

  _archiveDrawers() {
    const r = this.run; if (!r) return;
    this.records.pendingDrawers = [0, 1, 2, 3].map((i) => (r.drawers[i] && r.drawers[i][0]) ? r.drawers[i][0].id : null);
  }

  _markCorpseFound(id) {
    const r = this.run; if (!r || !CHARM[id] || CHARM[id].kind !== 'corpse') return;
    r.corpseFound[id] = true; this.records.corpseSeen[id] = true;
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
    const cand = r.charms.filter((c) => { const d = CHARM[c.id]; return d && isButtonCharm(d) && (c.charge || 0) < (d.charges || 1) && c.id !== excludeId; });
    if (!cand.length) return null;
    const pick = cand[Math.floor(this.rand() * cand.length)];
    pick.charge = Math.min(CHARM[pick.id].charges || 1, (pick.charge || 0) + n);
    return pick.id;
  }

  // v2.4: 장착/해제 시 반영되는 패시브 스탯 (판매·서랍 보관·폐기 공용)
  _equipPassives(id, trig) {
    const r = this.run; if (!r) return;
    const t = trig || (() => {});
    const addSlot = (n) => { r.slots = Math.max(0, Math.min(MAX_SLOTS, r.slots + n)); };
    if (id === 'old_deed') { addSlot(2); t('old_deed', '유물 슬롯 +2'); }
    else if (id === 'old_passbook') { r.interestRate += 5; t('old_passbook', '이자율 +5%p'); }
    else if (id === 'gran_pouch') { r.pouchBonus = 15; t('gran_pouch', '이자율(자체 보너스) +15%p'); }
    else if (id === 'copper_piggy') { r.interestRate += 3; t('copper_piggy', '이자율 +3%p'); }
    else if (id === 'tin_shed') { addSlot(1); r.interestRate -= 2; t('tin_shed', '슬롯 +1 · 이자율 -2%p'); }
    else if (id === 'old_cabinet_key') { addSlot(2); t('old_cabinet_key', '유물 슬롯 +2 · 리롤 비용 +25%'); }
    else if (id === 'red_big_button') { addSlot(-1); t('red_big_button', '붉은 버튼 1회 더 발동 · 슬롯 -1'); }
    else if (id === 'town_mic') { addSlot(-1); t('town_mic', '전화 능력 1회 더 발동 · 슬롯 -1'); }
    else if (id === 'rusty_compass') { r.patVal.vee += 2; r.patVal.peak += 2; t('rusty_compass', 'V자·역V자 패턴값 +2 영구'); }
    else if (id === 'cracked_mirror') { r.patVal.eye += 4; t('cracked_mirror', 'EYE 패턴값 +4 영구'); }
    else if (id === 'black_candle') { r.curseChanceAdd += 3; r.patMult += 2; t('black_candle', '저주 확률 +3%p · 패턴 배수 +2'); }
    else if (id === 'cursed_diary') { r.curseChanceAdd += 1.5; t('cursed_diary', '저주 확률 +1.5%p'); }
    else if (id === 'ash_circle') { r.curseChanceAdd += 1; t('ash_circle', '저주 확률 +1%p'); }
    else if (id === 'private_tutor' || id === 'electrician' || id === 'fortune_teller') {
      const key = MOD_SCALER_BY_CHARM[id].key; if (r.modDecay) r.modDecay[key] = 0;
    }
    // v2.5.2 신규 32종
    else if (id === 'hourglass') { addSlot(-1); t('hourglass', '유물 슬롯 -1 · 데드라인 종료마다 심볼/패턴 배수 번갈아 +1'); }
    else if (id === 'jimbo_doll' && !r.jimbo) { this._rollJimbo(); t('jimbo_doll', `무작위 효과 확정 — ${this.jimboText(r.jimbo)}`); }
    else if (id === 'hand_jackpot_doll') {
      r.jackpotNextRound = (r.jackpotNextRound || 0) + 1;
      t('hand_jackpot_doll', '다음 라운드 첫 스핀 잭팟 1회 확정 예약 · 이 유물은 폐기된다');
      const i2 = r.charms.findIndex((x) => x.id === 'hand_jackpot_doll');
      if (i2 >= 0) r.charms.splice(i2, 1);
    }
  }

  // v2.5.2 수상한 꼬마 인형(Jimbo) — 단점 1 + 장점 2 무작위
  _rollJimbo() {
    const r = this.run;
    const downs = ['curse15', 'curse30', 'spins-2', 'spins-3', 'discard3', 'discard5'];
    const ups = ['retrig', 'interest5', 'sym5', 'pat3', 'ticket3', 'luck5', 'spins2', 'w_lemon', 'w_cherry', 'w_clover', 'w_bell', 'w_diamond', 'w_vault', 'w_seven', 'restock2'];
    const down = downs[Math.floor(this.rand() * downs.length)];
    const chosen = [];
    while (chosen.length < 2) { const u = ups[Math.floor(this.rand() * ups.length)]; if (!chosen.includes(u)) chosen.push(u); }
    r.jimbo = { down, ups: chosen };
    r.jimboRounds = 0;
    if (down === 'spins-2') r.jimboSpinAdj = (r.jimboSpinAdj || 0) - 2;
    if (down === 'spins-3') r.jimboSpinAdj = (r.jimboSpinAdj || 0) - 3;
    for (const u of chosen) {
      if (u === 'spins2') r.jimboSpinAdj = (r.jimboSpinAdj || 0) + 2;
      if (u.startsWith('w_')) { const sym = u.slice(2); r.symWeightBonus[sym] = (r.symWeightBonus[sym] || 0) + 1.6; }
    }
    return r.jimbo;
  }
  jimboText(j) {
    if (!j) return '';
    const dname = { curse15: '666 확률 +1.5%p', curse30: '666 확률 +3%p', 'spins-2': '라운드 스핀 -2', 'spins-3': '라운드 스핀 -3', discard3: '3라운드 후 폐기', discard5: '5라운드 후 폐기' };
    const uname = { retrig: '모든 패턴 1회 추가 발동', interest5: '이자 +5%p', sym5: '심볼 배수 +5', pat3: '패턴 배수 +3', ticket3: '데드라인 종료 티켓 +3', luck5: '라운드 첫 스핀 Luck +5', spins2: '라운드 스핀 +2', restock2: '데드라인 시작 무료 리롤 +2', w_lemon: '레몬 확률 +2', w_cherry: '체리 확률 +2', w_clover: '클로버 확률 +2', w_bell: '종 확률 +2', w_diamond: '다이아 확률 +2', w_vault: '금고 확률 +2', w_seven: '7 확률 +2' };
    return `단점[${dname[j.down] || j.down}] · 장점[${(j.ups || []).map((u) => uname[u] || u).join(' / ')}]`;
  }

  _unequipPassives(id) {
    const r = this.run; if (!r) return;
    const addSlot = (n) => { r.slots = Math.max(0, Math.min(MAX_SLOTS, r.slots + n)); };
    if (id === 'old_passbook') r.interestRate -= 5;
    else if (id === 'old_deed') addSlot(-2);
    else if (id === 'gran_pouch') r.pouchBonus = 0;
    else if (id === 'copper_piggy') r.interestRate -= 3;
    else if (id === 'tin_shed') { addSlot(-1); r.interestRate += 2; }
    else if (id === 'old_cabinet_key') addSlot(-2);
    else if (id === 'red_big_button') addSlot(1);
    else if (id === 'town_mic') addSlot(1);
    else if (id === 'rusty_compass') { r.patVal.vee -= 2; r.patVal.peak -= 2; }
    else if (id === 'cracked_mirror') { r.patVal.eye -= 4; }
    else if (id === 'black_candle') { r.curseChanceAdd -= 3; r.patMult -= 2; }
    else if (id === 'cursed_diary') r.curseChanceAdd -= 1.5;
    else if (id === 'ash_circle') r.curseChanceAdd -= 1;
    else if (id === 'hourglass') addSlot(1);   // v2.5.2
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
    const snap = { id, charge: r.charms[i].charge || 0, trait: r.charms[i].trait || null, uses: r.charms[i].uses || 0 };
    this._unequipPassives(id);
    r.charms.splice(i, 1);
    if (id === 'gran_pouch') r.pouchBonus = 0;
    this._onDiscard(id, snap, trig);   // v2.5.2 — 소용돌이/검은 구덩이/지하 아가리/꼬마 인형
    this._brassScrub(trig);
    return true;
  }

  // v2.5.2: 폐기 후처리 — 봉인 유물의 부활/재발동 · 소용돌이의 봉인 저장
  _onDiscard(id, snap, trig) {
    const r = this.run; if (!r) return;
    const t = trig || (() => {});
    if (id === 'black_pit' && r.blackPitSealed) {
      const sealed = r.blackPitSealed; r.blackPitSealed = null;
      t('black_pit', `검은 구덩이 폐기 · 봉인 해제 — ${CHARM[sealed] ? CHARM[sealed].name : sealed} 즉시 발동`);
      this.applyInstantCharm(sealed, t);
    } else if (id === 'vortex' && r.vortexSealed) {
      const sv = r.vortexSealed; r.vortexSealed = null;
      if (CHARM[sv.id]) {
        r.charms.push({ id: sv.id, charge: sv.charge || 0, trait: sv.trait || null, uses: sv.uses || 0 });
        this.applyCharmOnAcquire(sv.id, t);
        t('vortex', `소용돌이 폐기 · ${CHARM[sv.id].name} 되살아나 즉시 장착`);
      }
    } else if (id === 'underground_maw' && r.mawSealed) {
      const ab = r.mawSealed; r.mawSealed = null;
      t('underground_maw', '지하 아가리 폐기 · 봉인 해제 — 전화 능력 1회 재발동');
      this.applyCall(ab, 1);
    } else if (id !== 'vortex' && id !== 'black_pit' && id !== 'underground_maw' && this.has('vortex') && snap) {
      r.vortexSealed = { id: snap.id, trait: snap.trait || null, charge: snap.charge || 0, uses: snap.uses || 0 };
      t('vortex', `소용돌이 · ${CHARM[snap.id] ? CHARM[snap.id].name : snap.id} 봉인 (소용돌이 폐기 시 부활)`);
    }
    if (id === 'jimbo_doll' && r.jimbo) {
      let adj = 0;
      if (r.jimbo.down === 'spins-2') adj -= 2; else if (r.jimbo.down === 'spins-3') adj -= 3;
      for (const u of r.jimbo.ups || []) {
        if (u === 'spins2') adj += 2;
        if (u.startsWith('w_')) { const sym = u.slice(2); r.symWeightBonus[sym] = (r.symWeightBonus[sym] || 0) - 1.6; }
      }
      r.jimboSpinAdj = (r.jimboSpinAdj || 0) - adj;
      r.jimbo = null;
    }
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

  // v2.4: 새 런 — 기억 카드 + 하드 모드 선택(records.cards / hardUnlocked)
  newRun(cardId = null, hard = false) {
    if (this.run && this.run.phase !== 'gameover' && this.run.phase !== 'ending') this._archiveDrawers();
    this.run = freshRun();
    this.force = null;
    const r = this.run;
    r.card = (cardId && MEMORY_CARD[cardId] && this.records.cards && this.records.cards[cardId]) ? cardId : null;
    // v2.5.1 (P1-8): 하드 모드는 골든(또는 레인보우) 홀로그래픽 기억 카드에서만 접근 가능
    const cardRec0 = r.card && this.records.cards ? this.records.cards[r.card] : null;
    r.hard = !!hard && !!this.records.hardUnlocked && !!(cardRec0 && (cardRec0.golden || cardRec0.rainbow));
    this.records.runs = (this.records.runs || 0) + 1;
    this.records.bestDeadline = Math.max(this.records.bestDeadline || 0, 1);
    this._applyCardStart();
    this._restorePendingDrawers();
    r.debt = this.debtFor(1);
    this.refreshShop(true, { silent: true });
    if (r.card === 'M18') r.shopOffers = [];
    return r;
  }

  loadRun(saved) {
    this.run = normalizeRun(saved);
    if (!this.run.shopOffers.length && !(this.run.card === 'M18')) this.refreshShop(true, { silent: true });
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

  // ── round start (v2.4: 기억 카드 · 언더스핀 · 구원 후 재오픈 차단) ───────────
  startRound(mode) {
    const r = this.run;
    if (!r || r.phase !== 'roundChoice') return { error: 'PHASE' };
    if (r.round > r.roundsTotal) return { error: 'DEADLINE_END' };   // v2.4: 구원 성공 후엔 납부만 가능
    const cost = spinCostFor(r.deadlineIdx);
    let base; let tickets; let free = false; let m = mode; let under = false;
    if (m === 'free') {
      if (r.coins >= cost) return { error: 'NOT_NEEDED' };
      base = 1; tickets = 1; free = true;
    } else {
      if (r.coins < cost) return { error: 'NO_COINS', cost };
      const want = r.card === 'M04' ? 21 : (m === 'fewer' ? SPINS_FEWER : SPINS_MOST);
      m = m === 'fewer' ? 'fewer' : 'most';
      if (r.card === 'M03') { base = 1; tickets = 1; m = 'most'; }
      else if (r.coins < cost * want) {
        base = Math.min(want, Math.floor(r.coins / cost));
        under = true; m = 'under'; tickets = 1;
      } else {
        base = want; tickets = m === 'fewer' ? 2 : 1;
        if (r.card === 'M04') tickets += 2;
      }
    }
    let spins = base + (this.has('spare_lever') ? 2 : 0) + (r.contractSpins || 0);
    if (r.jimboSpinAdj) spins = Math.max(1, spins + r.jimboSpinAdj);   // v2.5.2 수상한 꼬마 인형 — 스핀 수 보정 (최소 1)
    // v2.5.0 (#42389, CloverPit 공식): 레버 비용은 라운드 시작 순간 '한 번에' 선불 결제 — spin() 은 코인을 차감하지 않는다.
    //   spring_coil(풀린 태엽 코일): 첫 스핀 1회분을 선불에서 미리 할인(환급)한다.
    const springSave = (!free && base > 0 && this.has('spring_coil')) ? cost : 0;
    const upfront = free ? 0 : Math.max(0, base * cost - springSave);
    r.coins -= upfront;
    r.roundSpinCostPaid = upfront; r.roundCostFull = free ? 0 : base * cost;
    r.roundMode = m; r.roundTickets = tickets; r.freeSpinActive = free; r.freeSpinUsed = free;
    r.spinsLeft = spins; r.roundSpinIndex = 0; r.underSpins = under ? base : 0; r.phase = 'playing';
    // round-scoped resets
    r.tokenUsedRound = false; r.wobblyUsedRound = 0; r.pigeonUsedRound = false; r.thimbleUsedRound = false; r.dictUsedRound = false;
    r.diaryStep = 0; r.roundTopSym = {}; r.roundPatBaseAdd = 0; r.roundPatMul = 1;
    r.roundSymMul = 1; r.retrigRound = 0; r.fruitRetrig = 0; r.roundHas999 = false; r.roundSaw666 = false; r.lockringUses = 0; r.roundLost666 = 0;
    r.roundGemMul = 1; r.paintYellowRound = 0; r.paintBlueRound = 0;   // v2.5.2 라운드 한정 상태
    if (r.jackpotNextRound > 0) { r.jackpotPending = (r.jackpotPending || 0) + r.jackpotNextRound; r.jackpotNextRound = 0; }   // 손바닥 잭팟 인형
    if (this.has('warm_kettle')) { r.pendingLuck += 2; }
    return { ok: true, spins, mode: m, tickets, cost, under, free, base, upfront, springSave };
  }

  useFreeSpin() {
    // v2.5.1 (P0-4): 무료 1스핀은 라운드 시작 선택(roundChoice) 전용 — playing 중 추가 지급 금지.
    //   roundChoice에서의 무료 스핀은 startRound('free')로 이미 처리되며, 이 함수는 그 별칭이다.
    const r = this.run;
    if (!r || r.phase !== 'roundChoice') return { error: 'PHASE' };
    return this.startRound('free');
  }

  // ── spin ───────────────────────────────────────────────────────────────────
  spin() {
    const r = this.run;
    if (!r || r.phase !== 'playing') return { error: 'PHASE' };
    if (r.spinsLeft <= 0) return { error: 'NO_SPINS' };
    const isFree = !!r.freeSpinActive;
    const spinIdx = r.roundSpinIndex + 1;
    const cost = 0;   // v2.5.0 (#42389): 레버 비용은 라운드 시작 시 선불 결제 완료 — 스핀 자체는 0Φ

    const f = this.force || {};
    this.force = null;
    const rand = () => this.rand();
    const triggers = [];
    const trig = (charmId, text) => {
      r.triggersThisSpin += 1;
      const c = charmId ? CHARM[charmId] : null;
      triggers.push({ charm: charmId, name: c ? c.name : '', emoji: c ? c.emoji : (text && text.includes('자연 행운') ? '⚡' : '◆'), text });
    };

    r.triggersThisSpin = 0;
    if (isFree) r.freeSpinActive = false;   // v2.5.0: 선불 결제라 코인 차감 없음
    r.spinsLeft -= 1;
    r.roundSpinIndex += 1;
    r.spinNum += 1;
    const spinNum = r.spinNum;
    const randMul = this.has('lucky_nail') ? 2 : 1;

    // ── 1) Luck ──────────────────────────────────────────────────────────────
    let luck = 0;            // 유물 Luck (베이스 Luck 보너스 기준 — v2.4 P1 #15)
    let natLuck = 0;         // 자연 행운(ILS·OLS·천장) — 베이스 보너스 대상 아님
    const luckLog = [];
    let spark = false;
    const autoTrig = !!r.autoTriggerNext; r.autoTriggerNext = false;   // v2.4: 황동 자물쇠 고리 — 다음 스핀 무작위 확률 유물 전부 발동 시도
    const rchance = (p) => autoTrig || rand() < p * randMul;
    if (r.pendingLuck !== 0) { luck += r.pendingLuck; luckLog.push({ k: '저장된 Luck', v: r.pendingLuck }); r.pendingLuck = 0; }
    if (this.has('spring_coil') && spinIdx === 1) { luck += 3; luckLog.push({ k: '풀린 태엽 코일', v: 3 }); trig('spring_coil', '라운드 첫 스핀 비용 0 · Luck +3'); }
    if (this.has('last_tram_bell') && r.spinsLeft === 0) { luck += 7; luckLog.push({ k: '막차 종', v: 7 }); trig('last_tram_bell', '라운드 마지막 스핀 Luck +7'); }
    if (this.has('lucky_wire') && spinNum % 7 === 0) { luck += 7; luckLog.push({ k: '행운의 철사', v: 7 }); trig('lucky_wire', '7스핀 주기 · Luck +7'); }
    if (this.has('black_cat_tail') && spinNum % 7 === 0) { luck += 4; luckLog.push({ k: '검은 고양이 꼬리', v: 4 }); trig('black_cat_tail', '7스핀 주기 · Luck +4'); }
    if (this.has('penny_well') && spinNum % 3 === 0) { luck += 5; luckLog.push({ k: '마른 우물', v: 5 }); trig('penny_well', '3의 배수 스핀 · Luck +5'); }
    if (this.has('moth_lamp') && r.blankStreak >= 2) {
      const v = 5 + 2 * (r.blankStreak - 2); luck += v; luckLog.push({ k: '불면증 스탠드', v }); trig('moth_lamp', `꽝 ${r.blankStreak}연속 · Luck +${v}`);
    }
    if (this.has('dust_pepper') && rchance(0.20)) {
      luck += 5; luckLog.push({ k: '후추통', v: 5 }); r.dustUses += 1; trig('dust_pepper', 'Luck +5');
      if (r.dustUses >= 12) this.discardCharm('dust_pepper', trig);
    }
    if (this.has('chili_tin') && rchance(0.15)) {
      luck += 7; luckLog.push({ k: '고춧가루', v: 7 }); r.chiliUses += 1; trig('chili_tin', 'Luck +7');
      if (r.chiliUses >= 9) this.discardCharm('chili_tin', trig);
    }
    // v2.5.2 후추 3종 — [무작위] 이번 스핀 Luck +누적 보너스 (데드라인까지 누적)
    if (this.has('rotten_pepper') && rchance(0.10)) {
      const v = r.pepperRotten || 0; luck += v; luckLog.push({ k: '썩은 후추', v }); trig('rotten_pepper', `썩은 후추 · Luck +${v}`);
    }
    if (this.has('crushed_pepper') && rchance(0.10)) {
      const v = r.pepperCrushed || 0; luck += v; luckLog.push({ k: '빻은 후추', v }); trig('crushed_pepper', `빻은 후추 · Luck +${v}`);
    }
    if (this.has('gold_pepper') && rchance(0.15)) {
      const v = r.pepperGold || 0; luck += v; luckLog.push({ k: '금박 후추', v }); trig('gold_pepper', `금박 후추 · Luck +${v}`);
    }
    if (this.has('jimbo_doll') && r.jimbo && Array.isArray(r.jimbo.ups) && r.jimbo.ups.includes('luck5') && spinIdx === 1) {
      luck += 5; luckLog.push({ k: '수상한 꼬마 인형', v: 5 }); trig('jimbo_doll', '수상한 꼬마 인형 · 라운드 첫 스핀 Luck +5');
    }
    if (this.has('crooked_coin') && rchance(0.15)) {
      const v = (1 + Math.floor(rand() * 5)) * (rand() < 0.5 ? 1 : -1);
      luck += v; luckLog.push({ k: '휘어진 동전', v }); trig('crooked_coin', `휘어진 동전 · Luck ${v >= 0 ? '+' : ''}${v}`);
    }

    if (!this.has('black_curtain')) {
      if (r.deadlineIdx === 1) {
        const mod = 4 + Math.floor(spinNum / 6);
        if (spinNum !== 1 && (spinNum + r.ilsOffset + 1) % mod === 0) {
          const tbl = [4, 5, 6, 6, 7, 8];
          const v = tbl[Math.floor(rand() * tbl.length)];
          natLuck += v; luckLog.push({ k: '자연 행운 ILS', v }); spark = true;
          trig(null, `자연 행운 ILS · Luck +${v}`);
        }
      } else {
        if (r.olsNext === null) r.olsNext = spinNum + 1 + Math.floor(rand() * 5);
        if (spinNum >= r.olsNext) {
          let v = 0;
          if (spinNum % 7 === 0) v += 7 + Math.floor(rand() * 3);
          if (spinNum % 3 === 0) v += 5 + Math.floor(rand() * 3);
          if (v === 0) v = 3 + Math.floor(rand() * 3);
          natLuck += v; luckLog.push({ k: '자연 행운 OLS', v }); spark = true;
          trig(null, `자연 행운 OLS · Luck +${v}`);
          r.olsNext = spinNum + 4 + (r.deadlineIdx - 1) + (rand() < 0.5 ? 1 : 0);
        }
      }
      if (r.blankStreak >= 4) {
        const v = 5 + (r.blankStreak - 4);
        natLuck += v; luckLog.push({ k: '천장(연속 꽝)', v }); spark = true;
        trig(null, `천장 발동 · Luck +${v}`);
      }
    }
    if (spark) {
      r.luckEventsDeadline = (r.luckEventsDeadline || 0) + 1;
      if (this.has('chalk_tally') && r.luckEventsDeadline > 0) {
        luck += r.luckEventsDeadline; luckLog.push({ k: '분필 칠판', v: r.luckEventsDeadline }); trig('chalk_tally', `분필 칠판 · Luck +${r.luckEventsDeadline}`);
      }
    }
    // base luck bonus — v2.4 (P1 #15): 유물 Luck(베이스)만 기준 · 스파크 없음
    if (luck >= 1 && luck <= 4) { if (rand() < 0.5) luck += rand() < 0.5 ? 1 : 2; }
    else if (luck >= 5 && luck <= 6) { if (rand() < 0.25) luck += 1; }
    else if (luck === 7) { if (rand() < 1 / 6) luck += 1; }
    luck += natLuck;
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
      let lockedFull = false;
      if (r.jackpotPending > 0) {
        // v2.4 수레바퀴(성역) — 누적된 다음 스핀 잭팟 확정
        const sym = f.luckSym || pickSym();
        for (let i = 0; i < 15; i++) grid[i] = sym;
        r.jackpotPending -= 1; forcedShape = 'wheel'; lockedFull = true;
        trig('wheel', `수레바퀴 · 잭팟 확정 · ${SYMB[sym].name}`);
      } else if (this.has('broken_zipper') && spinNum % 7 === 0) {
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
      } else if (r.nosePending && this.has('wrinkled_nose')) {
        const sym = f.luckSym || pickSym();
        const useAbove = rand() < 0.5;
        const pl = (useAbove ? PATTERN.mtn : PATTERN.valley).placements[0];
        for (const i of pl) grid[i] = sym;
        forcedShape = 'nose';
        trig('wrinkled_nose', `찡그린 코 · ${useAbove ? '천상(산)' : '지상(골)'} 패턴 확정 · ${SYMB[sym].name}`);
        r.nosePending = false;
      } else if (r.eyePending && this.has('eyeball_jar')) {
        const sym = f.luckSym || pickSym();
        for (const i of PATTERN.eye.placements[0]) grid[i] = sym;
        forcedShape = 'eyeball';
        trig('eyeball_jar', `눈알 유리병 · EYE 패턴 확정 · ${SYMB[sym].name}`);
        r.eyePending = false;
      }
      if (luck > 0 && !lockedFull) {
        // v2.4: 무작위 N칸 배치 — 모양 강제 제거 · 확정 패턴 칸은 덮지 않는다
        const lsym = f.luckSym || pickSym();
        const n = Math.min(15, Math.floor(luck));
        if (n >= 15 && grid.every((c) => !c)) {
          for (let i = 0; i < 15; i++) grid[i] = lsym;
        } else {
          const free = [];
          for (let i = 0; i < 15; i++) if (!grid[i]) free.push(i);
          let need = Math.min(n, free.length);
          while (need > 0 && free.length) {
            const idx = free.splice(Math.floor(rand() * free.length), 1)[0];
            grid[idx] = lsym; need -= 1;
          }
        }
      }
      for (let i = 0; i < 15; i++) if (!grid[i]) grid[i] = pickSym();
    }

    // loaded dice — reroll cells not part of any pattern
    if (!f.grid && this.has('loaded_dice') && rchance(0.30)) {
      const pre = findPatterns(grid);
      const inPat = new Set();
      for (const h of pre) for (const c of h.cells) inPat.add(c);
      let changed = 0;
      for (let i = 0; i < 15; i++) if (!inPat.has(i)) { grid[i] = pickSym(); changed += 1; }
      if (changed) trig('loaded_dice', '패턴 밖 심볼 재롤');
    }
    // knuckle dice — reroll 3 random cells outside patterns
    if (!f.grid && this.has('knuckle_dice') && rchance(0.30)) {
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
    // v2.5.2 씌인 휴대폰 — 적립된 다음 스핀 666 확정
    if (r.sixPending > 0 && canSix && f.six === undefined && (f.curse === undefined || f.curse === true)) {
      curseRolled = true; doubleSix = false; singleSix = false;
      r.sixPending -= 1;
      trig('possessed_phone', `씌인 휴대폰 · 666 확정 발동 (남은 적립 ${r.sixPending})`);
    }
    // v2.4 찢어진 편지(M16): D3+ 매 데드라인 마지막 라운드에 666 최소 1개 보장
    // v2.5.3 (P2-14): 마지막 스핀에 자연 6(더블/싱글)이 떠서 보장이 빠지던 엣지 수정 — 그 6을 666으로 승격
    if (r.card === 'M16' && r.deadlineIdx >= CURSE_FROM && r.round === r.roundsTotal && !r.roundSaw666 && r.spinsLeft === 0
      && !r.sacredMode && !curseRolled && f.curse === undefined && f.six === undefined) {
      if (doubleSix || singleSix) { doubleSix = false; singleSix = false; curseRolled = true; trig(null, '찢어진 편지 · 마지막 스핀 6 → 666 승격'); }
      else { curseRolled = true; trig(null, '찢어진 편지 · 마지막 라운드 666 보장'); }
    }

    let curse = null; let curseCells = null; let sacred999 = false; let negated = false; let negateBy = null; let saw6 = false;
    let sixType = null; let sixCells = [];
    if (curseRolled || doubleSix || singleSix) {
      saw6 = true; sixType = curseRolled ? 'triple' : (doubleSix ? 'double' : 'single');
      if (curseRolled) {
        // v2.4 (P1 #15 · §2.23): 성역에서는 666 방어 유물을 건너뛰고 바로 999
        if (r.sacredMode) {
          sacred999 = true;
        } else {
          if (r.curseShield > 0) { r.curseShield -= 1; negated = true; negateBy = '저주 방어막'; }
          else if (this.has('cracked_cross')) {
            negated = true; negateBy = '금 간 십자가'; trig('cracked_cross', '666 저주 방어 — 일반 심볼로 변환');
            if (rchance(0.5)) this.discardCharm('cracked_cross', trig);
          } else if (this.has('bell_talisman') && rchance(0.35)) {
            negated = true; negateBy = '방울 부적'; trig('bell_talisman', '666 저주 방어 — 일반 심볼로 변환');
          }
        }
        const pl = PATTERN.line3.placements[Math.floor(rand() * PATTERN.line3.placements.length)];
        sixCells = pl.slice();
        if (negated || sacred999) {
          // v2.3 bugfix #7: 방어/성역은 6을 일반 심볼(또는 9)로 치환 — 스핀 득점 자체는 계속된다
          const roll = sacred999 ? 'nine' : pickSym();
          for (const i of pl) grid[i] = roll;
          if (sacred999) { curseCells = pl.slice(); r.roundHas999 = true; r.deadlineHad999 = true; }
        } else {
          r.curseCount += 1; r.roundHas666 = true; r.deadlineHad666 = true; r.roundSaw666 = true;
          for (const i of pl) grid[i] = 'six';
          curseCells = pl.slice();
          let forfeited = 0; let mode = 'round';
          if (r.deadlineIdx <= 6) {
            mode = 'round'; forfeited = r.roundEarned;
            r.coins = Math.max(0, r.coins - forfeited); r.roundEarned = 0;
          } else {
            mode = 'wallet'; forfeited = r.coins; r.coins = 0;
          }
          r.roundLost666 = (r.roundLost666 || 0) + forfeited;
          curse = { mode, forfeited, cells: curseCells, chance: curseChance };
          if (this.has('pit_heart')) { r.deadlinePatBonus += 1; trig('pit_heart', '666 목격 · 이번 데드라인 패턴 배수 +1 누적'); }
          trig(null, mode === 'round' ? `666 — 이번 라운드 수익 ${fmtNum(forfeited)} 몰수` : `666 — 보유 코인 ${fmtNum(forfeited)} 전액 몰수`);
          // v2.4 (P0 #2): 666 → 서랍에 시체 조각 1개 생성 (빈 서랍 없으면 서랍 유물 1개를 시체 조각으로 치환)
          this._spawnCorpsePiece(trig);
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
      // v2.4 (#93): 666 볼 때마다 이번 라운드까지 심볼 배수 ×2
      if (this.has('goats_bell')) { r.roundSymMul = (r.roundSymMul || 1) * 2; trig('goats_bell', '6 목격 · 이번 라운드까지 심볼 배수 ×2'); }
      // v2.4 (#95): 666 볼 때마다 이번 라운드까지 레몬·체리 패턴 1회 추가 발동
      if (this.has('ash_circle')) { r.fruitRetrig = (r.fruitRetrig || 0) + 1; trig('ash_circle', '6 목격 · 이번 라운드까지 레몬·체리 패턴 1회 추가 발동'); }
      // v2.5.2 수정 해골 — 666을 볼 때마다 이번 라운드까지 다이아·금고·7 값 ×3
      if (curseRolled && this.has('crystal_skull')) { r.roundGemMul = (r.roundGemMul || 1) * 3; trig('crystal_skull', `666 목격 · 이번 라운드까지 다이아·금고·7 값 ×3 (현재 ×${r.roundGemMul})`); }
    }
    const curseBlocked = !!curse;
    // v2.5.1 (P1-12): 성역 999도 '666을 굴린 것'으로 취급 — 시체 조각 드롭
    if (sacred999) this._spawnCorpsePiece(trig, '999');

    // symbol modifiers (per-tile chance) — v2.4: 유물 32종이 부여한 확률표 + QA setMod(r.symMod)
    const gridMods = new Array(15).fill(null);
    let anyMod = false;
    const modCh = this.modTable();
    for (let i = 0; i < 15; i++) {
      const s = grid[i];
      const ch = modCh[s];
      if (!ch) continue;
      let m = null;
      for (const mid of MODIFIER_IDS) {
        if (ch[mid] > 0 && rand() * 100 < ch[mid]) { m = m || {}; m[mid] = true; anyMod = true; }
      }
      gridMods[i] = m;
    }
    // v2.5.2 일곱 악마 조약돌 — 한 스핀에 7이 7개 보이면 전부 황금 7로 변환
    if (this.has('seven_sins_stone')) {
      const sevens = [];
      for (let i = 0; i < 15; i++) if (grid[i] === 'seven') sevens.push(i);
      if (sevens.length >= 7) {
        for (const i of sevens) { gridMods[i] = gridMods[i] || {}; gridMods[i].golden = true; }
        anyMod = true;
        trig('seven_sins_stone', `7이 ${sevens.length}개 · 전부 황금 7로 변환`);
      }
    }

    // ── 4) Hits & retriggers ─────────────────────────────────────────────────
    let hits = curseBlocked ? [] : findPatterns(grid, { s2: r.s2Unlocked || [] });
    // v2.4 후광(성역 유물): 한 스핀에 패턴 1개만 나오면 인접 심볼이 그 패턴의 심볼로 변환
    if (!curseBlocked && hits.length === 1 && this.has('halo_glow')) {
      const h0 = hits[0];
      const nb = new Set();
      for (const c of h0.cells) {
        const rr = Math.floor(c / 5), cc = c % 5;
        for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
          if (!dr && !dc) continue;
          const nr = rr + dr, nc = cc + dc;
          if (nr < 0 || nr > 2 || nc < 0 || nc > 4) continue;
          const ni = nr * 5 + nc;
          if (!h0.cells.includes(ni)) nb.add(ni);
        }
      }
      let changed = 0;
      for (const ni of nb) if (grid[ni] !== h0.symbol) { grid[ni] = h0.symbol; changed += 1; }
      if (changed) {
        trig('halo_glow', `한 스핀 1패턴 · 인접 ${changed}칸 ${SYMB[h0.symbol].name} 변환`);
        hits = findPatterns(grid, { s2: r.s2Unlocked || [] });
      }
    }
    // v2.5.2 진통제 병 — 한 스핀에 패턴이 1개만 나오면 그 심볼들을 가장 값비싼 심볼로 변환
    if (!curseBlocked && hits.length === 1 && this.has('painkiller_bottle') && hits[0].id !== 'jackpot') {
      const h0 = hits[0];
      let best = SYMBOL_IDS[0];
      for (const sid of SYMBOL_IDS) if ((r.symVal[sid] || 0) > (r.symVal[best] || 0)) best = sid;
      if (best !== h0.symbol) {
        for (const c of h0.cells) grid[c] = best;
        trig('painkiller_bottle', `단독 패턴 변환 · ${SYMB[h0.symbol].name} → ${SYMB[best].name}`);
        hits = findPatterns(grid, { s2: r.s2Unlocked || [] });
      }
    }
    const rawHitN = hits.length;
    if (!curseBlocked && hits.length) {
      const origHits = hits.filter((h) => !h.retrig);
      // v2.5.2 신규 재발동 — 깨진 계산기 · 과일 바구니 · 물감 통 2종
      if (this.has('broken_calculator') && rchance(0.35)) {
        for (const h of origHits) hits.push({ ...h, retrig: true });
        trig('broken_calculator', '깨진 계산기 · 이번 스핀 패턴 1회 추가 발동');
      }
      if (this.has('fruit_basket')) {
        const fh = origHits.filter((h) => h.symbol === 'cherry' || h.symbol === 'lemon');
        if (fh.length) { for (const h of fh) hits.push({ ...h, retrig: true }); trig('fruit_basket', '과일 바구니 · 과일 패턴 1회 추가 발동'); }
      }
      if ((r.paintYellowRound || 0) > 0) {
        const YS = ['lemon', 'bell', 'vault', 'seven'];
        const yh = origHits.filter((h) => YS.includes(h.symbol));
        if (yh.length) for (let k = 0; k < r.paintYellowRound; k++) for (const h of yh) hits.push({ ...h, retrig: true });
      }
      if ((r.paintBlueRound || 0) > 0) {
        const BS = ['cherry', 'clover', 'diamond'];
        const bh = origHits.filter((h) => BS.includes(h.symbol));
        if (bh.length) for (let k = 0; k < r.paintBlueRound; k++) for (const h of bh) hits.push({ ...h, retrig: true });
      }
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
      // v2.4 ash_circle: 이번 라운드까지 레몬·체리 패턴 1회 추가 발동
      if ((r.fruitRetrig || 0) > 0) {
        const fruitBase = hits.filter((h) => h.symbol === 'cherry' || h.symbol === 'lemon');
        for (let k = 0; k < r.fruitRetrig; k++) for (const h of fruitBase) hits.push({ ...h, retrig: true, fruitRetrig: true });
      }
      if (r.retriggerAll > 0) {
        const base = hits.slice();
        for (let k = 0; k < r.retriggerAll; k++) for (const h of base) hits.push({ ...h, retrig: true });
      }
      // v2.4 빛의 고리(성역 유물): 999 때마다 이번 라운드 패턴 재발동 +1 누적
      if ((r.retrigRound || 0) > 0) {
        const base = hits.slice();
        for (let k = 0; k < r.retrigRound; k++) for (const h of base) hits.push({ ...h, retrig: true });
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
      const dlm = r.deadlineSymValMul || 1;   // v2.5.2 거대 버섯
      let raw = hits.map((h) => {
        const pv = ((r.patVal[h.id] * (1 + (r.roundPatBaseAdd || 0))) + r.roundPatAdd) * r.roundPatDouble * (r.roundPatMul || 1);
        const gemMul = (r.roundGemMul && (h.symbol === 'diamond' || h.symbol === 'vault' || h.symbol === 'seven')) ? r.roundGemMul : 1;   // v2.5.2 수정 해골
        const sv = r.symVal[h.symbol] * symMultEff * dlm * gemMul;
        return { ...h, pv, sv, size: h.cells.length, base: Math.max(0, Math.round(sv * pv * patMultEff)) };
      });
      raw.sort((a, b) => b.base - a.base);
      if (this.has('mushroom_tin')) {
        raw = raw.map((h, i) => {
          if (i >= 2) {
            const addBase = SYMB[h.symbol].base * (i - 1);
            const gemMul2 = (r.roundGemMul && (h.symbol === 'diamond' || h.symbol === 'vault' || h.symbol === 'seven')) ? r.roundGemMul : 1;
            const sv2 = (r.symVal[h.symbol] + addBase) * symMultEff * dlm * gemMul2;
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
            if (m.ticket && !seenSym.has('k_' + h.symbol)) { seenSym.add('k_' + h.symbol); r.tickets += 1; modSummary.ticket += 1; }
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
      // 수상한 꼬마 인형 장점 — 모든 패턴 1회 추가 발동
      if (this.has('jimbo_doll') && r.jimbo && Array.isArray(r.jimbo.ups) && r.jimbo.ups.includes('retrig') && hitList.length) {
        const base = hitList.slice();
        for (const h of base) hitList.push({ ...h, retrig: true });
        trig('jimbo_doll', '수상한 꼬마 인형 · 모든 패턴 1회 추가 발동');
      }
      // v2.5.2 진주 목걸이 — 다이아/금고 단독 1패턴이면 2회 추가 발동, 마지막은 2배
      if (this.has('pearl_necklace') && rawHitN === 1 && hitList.length) {
        const h0 = hitList[0];
        if (h0.symbol === 'diamond' || h0.symbol === 'vault') {
          hitList.push({ ...h0, retrig: true });
          hitList.push({ ...h0, retrig: true, score: h0.score * 2, pearlDouble: true });
          trig('pearl_necklace', `진주 목걸이 · ${SYMB[h0.symbol].name} 단독 1패턴 — 2회 추가 발동 · 마지막 2배`);
        }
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
      // v2.4 재활 노트(M10): 잭팟이 터질 때마다 이번 라운드 666으로 잃은 코인 전액 회수
      if (r.card === 'M10' && (r.roundLost666 || 0) > 0 && hitList.some((h) => h.id === 'jackpot')) {
        bonus += r.roundLost666; trig(null, `재활 노트 · 잭팟! 666으로 잃은 코인 ${fmtNum(r.roundLost666)} 회수`); r.roundLost666 = 0;
      }
      // v2.4 신의 눈(성역 유물): EYE 득점 시마다 이번 런에서 EYE로 번 코인 전액 재획득
      if (this.has('god_eye')) {
        const eyeNow = hitList.filter((h) => h.id === 'eye').reduce((s, h) => s + h.score, 0);
        if (eyeNow > 0) { r.eyeEarned = (r.eyeEarned || 0) + eyeNow; bonus += r.eyeEarned; trig('god_eye', `신의 눈 · EYE 누적 ${fmtNum(r.eyeEarned)} 재획득`); }
      }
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
      if (this.has('drip_pipe') && nHits >= 7 && estInt > 0) { bonus += estInt * 2; trig('drip_pipe', `한 스핀 ${nHits}패턴 이상 · 이자 ×2 보너스 +${fmtNum(estInt * 2)}`); }
      if (this.has('bond_coupon') && estInt > 0) { bonus += estInt * nHits; trig('bond_coupon', `이자 채권 · +${fmtNum(estInt * nHits)}`); }
      if (this.has('cash_register') && estInt > 0) { const add = Math.ceil(estInt * 0.25); bonus += add; trig('cash_register', `낡은 금전등록기 · +${fmtNum(add)}`); }
      if (this.has('main_valve') && nHits >= 15 && estInt > 0) { bonus += estInt * 4; trig('main_valve', `한 스핀 ${nHits}패턴 이상 · 이자 4배 보너스 +${fmtNum(estInt * 4)}`); }
      if (this.has('dealing_dealer') && nHits >= 7) { r.modBonus.dealer = Math.min(10, (r.modBonus.dealer || 0) + 1); trig('dealing_dealer', `한 스핀 7패턴 이상 · 징표 확률 +1%p (최대 15%)`); }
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
      // v2.5.2 신규 득점 트리거
      if (this.has('clover_bell') && hitList.some((h) => h.symbol === 'clover') && hitList.some((h) => h.symbol === 'bell')) {
        r.freeRestocks = (r.freeRestocks || 0) + 3; trig('clover_bell', '클로버·종 동시 득점 · 상점 무료 리롤 +3');
      }
      if (this.has('huge_mushroom') && nHits >= 15) {
        r.deadlineSymValMul = (r.deadlineSymValMul || 1) * 2; trig('huge_mushroom', '한 스핀 15패턴 이상 · 이번 데드라인까지 모든 심볼값 ×2');
      }
      if (this.has('rotten_pepper') && nHits >= 3) {
        r.pepperRotten = (r.pepperRotten || 0) + 3; trig('rotten_pepper', `3패턴 이상 · 썩은 후추 보너스 +3 누적 (현재 +${r.pepperRotten})`);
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
      if (this.has('raffle_box') && rchance(0.25)) { for (const s of SYMBOLS) r.symVal[s.id] += s.base; trig('raffle_box', '꽝 · 참가 상자 25% — 모든 심볼 기본값만큼 영구 성장'); }
      if (this.has('extra_slot_token') && !r.tokenUsedRound) {
        r.tokenUsedRound = true; r.spinsLeft += 1; trig('extra_slot_token', '꽝 · 라운드 1회 스핀 +1');
      }
    }

    // v2.5.2 찡그린 코 · 눈알 유리병 — 연속 스핀 추적
    if (!curseBlocked) {
      const bigPat = hitList.some((h) => h.size >= 5);
      if (bigPat) r.noseStreak = 0;
      else {
        r.noseStreak = (r.noseStreak || 0) + 1;
        if (r.noseStreak >= 3 && this.has('wrinkled_nose') && !r.nosePending) {
          r.noseStreak = 0; r.nosePending = true;
          trig('wrinkled_nose', '5칸 이상 패턴 없이 3스핀 연속 · 다음 스핀 천상/지상 확정');
        }
      }
      const gemHit = hitList.some((h) => h.symbol === 'diamond' || h.symbol === 'vault' || h.symbol === 'seven');
      if (scored && gemHit) {
        r.gemStreak = (r.gemStreak || 0) + 1;
        if (r.gemStreak >= 3 && this.has('eyeball_jar') && !r.eyePending) {
          r.gemStreak = 0; r.eyePending = true;
          trig('eyeball_jar', '다이아·금고·7 3스핀 연속 득점 · 다음 스핀 EYE 확정');
        }
      } else if (!scored) r.gemStreak = 0;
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
      // v2.4 성역 유물 4종 — 999 득점 트리거
      if (this.has('holy_spirit')) {
        let n = 0;
        for (const c of r.charms) {
          const d = CHARM[c.id]; if (!d || c.trait || d.kind === 'instant' || d.kind === 'sacred' || d.kind === 'corpse') continue;
          const t = this.pickTrait() || this.randomTraitId();
          c.trait = t; this.records.traitsSeen[t] = true; n += 1;
        }
        if (n) trig('holy_spirit', `성령 · 999 득점 — 유물 ${n}개 무작위 각인`);
      }
      if (this.has('halo_ring')) { r.retrigRound = (r.retrigRound || 0) + 1; trig('halo_ring', '빛의 고리 · 999 득점 — 이번 라운드 패턴 재발동 +1'); }
      if (this.has('rib')) { r.roundPatMul = (r.roundPatMul || 1) * 2; trig('rib', '갈비뼈 · 999 득점 — 이번 라운드까지 패턴 배수 ×2'); }
      if (this.has('wheel')) { r.jackpotPending = (r.jackpotPending || 0) + 1; trig('wheel', `수레바퀴 · 999 득점 — 다음 스핀 잭팟 확정 (×${r.jackpotPending})`); }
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
    // v2.5.2 스페이드 카드 — 라운드에서 유물 7회 발동마다 7 값 기본값만큼 영구 성장
    if (this.has('ace_spades') && r.triggersThisSpin > 0) {
      r.aceSpadesAcc = (r.aceSpadesAcc || 0) + r.triggersThisSpin;
      while (r.aceSpadesAcc >= 7) {
        r.aceSpadesAcc -= 7; r.symVal.seven += SYMB.seven.base;
        trig('ace_spades', `유물 7회 발동 · 7 기본값만큼(+${SYMB.seven.base}) 영구 성장`);
      }
    }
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
      triggers.push({ charm: charmId, name: c ? c.name : '', emoji: c ? c.emoji : '◆', text });
    };
    const paidOut = r.roundSpinCostPaid || 0, fullOut = r.roundCostFull || 0;   // v2.5.1 (P2-15): 리셋 전 값 반환
    let ticket = Math.max(0, r.roundTickets || (r.roundMode === 'fewer' ? 2 : 1));
    if (r.card === 'M05') ticket = 0;
    if (this.has('copper_piggy')) { ticket = Math.max(0, ticket - 1); trig('copper_piggy', '구리 저금통 · 완료 티켓 -1'); }
    if (this.has('evil_deal')) { ticket *= 2; trig('evil_deal', `악마의 계약서 · 완료 티켓 ×2 (+${ticket})`); }   // v2.5.2
    r.tickets += ticket;
    // v2.3: 이자 7% — ATM 이 '현금'으로 지급 (자동 복리 금지 → 다시 입금해야 복리)
    const rate = this.effInterestRate();
    let interest = Math.floor(r.atm * rate / 100);
    if (interest > 0 && this.has('glass_jar') && this.rand() < 0.10 * (this.has('lucky_nail') ? 2 : 1)) {
      interest *= 2; trig('glass_jar', '유리 단지 · 이자 2배!');
    }
    if (r.card === 'M12') {
      // v2.4 저축 통장: 이자 코인은 데드라인 종료 시에만 지급
      interest = 0;
      trig(null, `저축 통장 · 이자 ${rate}% — 데드라인 종료 시 지급`);
    }
    if (interest > 0) { r.coins += interest; trig(null, `ATM 이자 ${rate}% 지급 (현금) +${fmtNum(interest)}`); }
    if (this.has('gran_pouch')) {
      r.pouchBonus = Math.max(0, (r.pouchBonus || 0) - 3);
      if (r.pouchBonus <= 0) { this.discardCharm('gran_pouch', trig); trig('gran_pouch', '할머니 돈주머니 · 보너스 소진으로 폐기'); }
      else trig('gran_pouch', `할머니 돈주머니 · 이자 보너스 -3%p (남은 +${r.pouchBonus}%p)`);
    }
    // v2.4 (P1 #14): 붉은 버튼 유물은 발동 시 충전 전부 소모 · 라운드 종료 시 +1 충전 (마지막 주사 카드면 충전 없음)
    if (r.card !== 'M20') this.chargeAll(1);
    // v2.4 감소형 수정자 유물 (개인 교사·전기공·점술가) — 라운드 종료마다 확률 하락 · 0%면 폐기
    for (const key of ['tutor', 'electric', 'fortune']) {
      const sc = MOD_SCALERS[key];
      if (this.has(sc.charm)) {
        r.modDecay[key] = (r.modDecay[key] || 0) + sc.decay;
        const left = Math.max(0, sc.base - r.modDecay[key]);
        trig(sc.charm, `라운드 종료 · 수정자 확률 -${sc.decay}%p (남은 ${left}%p)`);
        if (left <= 0) { this.discardCharm(sc.charm, trig); trig(sc.charm, `${CHARM[sc.charm].name} · 확률 소진으로 폐기`); }
      }
    }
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

    // v2.5.2 신규 라운드 종료 훅
    if (this.has('fertilizer_sack')) {
      r.charmResellBonus = (r.charmResellBonus || 0) + 1;
      trig('fertilizer_sack', `라운드 종료 · 테이블 유물 재판매가 +1 (현재 +${r.charmResellBonus})`);
    }
    if (this.has('fruit_basket')) {
      r.fruitBasketRounds = (r.fruitBasketRounds || 0) + 1;
      if (r.fruitBasketRounds >= 10) { this.discardCharm('fruit_basket', trig); trig('fruit_basket', '과일 바구니 · 10라운드 경과로 폐기'); }
    }
    if (this.has('jimbo_doll') && r.jimbo) {
      r.jimboRounds = (r.jimboRounds || 0) + 1;
      const lim = r.jimbo.down === 'discard3' ? 3 : r.jimbo.down === 'discard5' ? 5 : 0;
      if (lim && r.jimboRounds >= lim) { this.discardCharm('jimbo_doll', trig); trig('jimbo_doll', `수상한 꼬마 인형 · ${lim}라운드 경과로 폐기`); }
    }
    if (this.has('d20')) {
      let n = 0;
      const pool = this.shopPool();
      for (let i = 0; i < 4; i++) {
        const ch = r.drawers[i] && r.drawers[i][0];
        if (!ch) continue;
        const pick = this._rollOffer(pool);
        r.drawers[i][0] = { id: pick.id, charge: isButtonCharm(pick) ? (pick.charges || 1) : 0, trait: null, uses: 0 };
        n += 1;
      }
      if (n) trig('d20', `이십면체 주사위 · 서랍 유물 ${n}개를 새 무작위 유물로 교체`);
    }

    // round-scoped reset
    r.lastRoundHad666 = r.roundHas666; r.roundHas666 = false;
    r.lastRoundHad999 = r.roundHas999; r.roundHas999 = false;
    r.roundLost666 = 0;   // v2.5.1 (P1-3): M10 회수는 '같은 라운드' 안에서만
    r.roundSymMul = 1; r.retrigRound = 0; r.fruitRetrig = 0; r.roundSaw666 = false;
    r.roundGemMul = 1; r.paintYellowRound = 0; r.paintBlueRound = 0;   // v2.5.2 라운드 한정
    r.roundEarned = 0; r.roundPatAdd = 0; r.roundPatBaseAdd = 0; r.roundPatDouble = 1; r.roundPatMul = 1;
    r.giltBrushSymbols = []; r.roundSpinIndex = 0; r.roundTopSym = {};
    r.roundMode = null; r.roundTickets = 0; r.freeSpinActive = false; r.spinsLeft = 0; r.roundSpinCostPaid = 0; r.roundCostFull = 0;
    r.tokenUsedRound = false; r.wobblyUsedRound = 0; r.pigeonUsedRound = false; r.thimbleUsedRound = false; r.dictUsedRound = false; r.diaryStep = 0;
    r.round += 1;

    const out = { type: 'roundEnd', ticket, interest, triggers, round: r.round, spinCostPaid: paidOut, spinCostFull: fullOut };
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
      this._archiveDrawers();
      this.syncRecords();
      return { type: 'gameover' };
    }
    return { type: 'waiting', left: Math.max(0, r.countdownUntil - Date.now()) };
  }

  clearDeadline(skipped = 0, triggers = []) {
    const r = this.run;
    const trig = (charmId, text) => {
      const c = charmId ? CHARM[charmId] : null;
      triggers.push({ charm: charmId, name: c ? c.name : '', emoji: c ? c.emoji : '◆', text });
    };
    const paid = r.debt;
    // v2.3 납부 차감 순서: ATM 예치금 → 보유 코인. 초과분(거스름)은 그대로 유지.
    const payAtm = Math.min(r.atm, r.debt);
    r.atm -= payAtm;
    const remAfterAtm = r.debt - payAtm;
    const payCoins = Math.min(r.coins, remAfterAtm);
    r.coins -= payCoins;
    let ticketsBonus = 0;
    if (skipped > 0) {
      ticketsBonus = skipped * (r.card === 'M03' ? 2 : 4);
      if (this.has('evil_deal')) ticketsBonus *= 2;   // v2.5.2 악마의 계약서 — 데드라인 티켓 보상 ×2
      r.tickets += ticketsBonus;
    }
    if (this.has('jimbo_doll') && r.jimbo && Array.isArray(r.jimbo.ups) && r.jimbo.ups.includes('ticket3')) {
      r.tickets += 3; trig('jimbo_doll', '수상한 꼬마 인형 · 데드라인 종료 티켓 +3');
    }
    // v2.5.2 모래시계 — 데드라인 종료마다 심볼/패턴 배수를 번갈아 +1
    if (this.has('hourglass')) {
      r.hourglassTurns = (r.hourglassTurns || 0) + 1;
      if (r.hourglassTurns % 2 === 1) { r.symMult += 1; trig('hourglass', `모래시계 · 심볼 배수 +1 영구 (현재 +${r.symMult})`); }
      else { r.patMult += 1; trig('hourglass', `모래시계 · 패턴 배수 +1 영구 (현재 +${r.patMult})`); }
    }
    r.lastSkipped = skipped;   // v2.5.2 금박 후추 — 다음 데드라인 보너스 계산용
    // 각인 [단골] — 데드라인 종료 시 티켓 +3 (보유 유물 1개당)
    const regularN = this.traitCount('regular');
    if (regularN > 0) { r.tickets += 3 * regularN; trig(null, `[단골] 각인 ×${regularN} · 티켓 +${3 * regularN}`); }
    if (this.has('tip_jar') && r.tickets >= r.deadlineIdx) {
      const add = Math.floor(r.tickets / r.deadlineIdx);
      r.tickets += add; trig('tip_jar', `티켓 +${add}`);
    }
    // v2.4 저축 통장(M12): 데드라인 종료 시에만 이자 지급 + 다음 이자 +2%p (최대 16%)
    if (r.card === 'M12') {
      const rate12 = this.effInterestRate();
      const intr = Math.floor(r.atm * rate12 / 100);
      if (intr > 0) { r.coins += intr; trig(null, `저축 통장 · 데드라인 종료 이자 ${rate12}% +${fmtNum(intr)}`); }
      r.cardInvest = Math.min(M12_MAX_BONUS, (r.cardInvest || 0) + 2);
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
    // v2.4 찢어진 벽걸이 달력(#31): 건너뛴 라운드 수 + 1 만큼 심볼 배수 +1
    if (this.has('torn_calendar')) {
      const add = skipped + 1; r.symMult += add;
      trig('torn_calendar', `건너뛴 라운드 ${skipped} + 1 · 심볼 배수 +${add} (영구)`);
    }
    // v2.4 욕심쟁이 왕: 데드라인 조기 완료 시 건너뛴 라운드당 +2%p (최대 25%)
    if (this.has('greedy_king') && skipped > 0) {
      r.modBonus.king = Math.min(22, (r.modBonus.king || 0) + skipped);
      trig('greedy_king', `조기 완료 · 황금 확률 +${2 * skipped}%p (최대 25%)`);
    }
    // v2.4 (P0 #2 · P1 #15): D5~D8 클리어 → 서랍 열쇠 드롭 · 런당 1개 제한 · 이미 열린 서랍이면 지급 안 함
    let key = null;
    if (KEY_DROPS[r.deadlineIdx]) {
      const k = KEY_DROPS[r.deadlineIdx];
      if (!Array.isArray(r.keysEarned)) r.keysEarned = [];
      if (!Array.isArray(this.records.drawerKeys)) this.records.drawerKeys = [false, false, false, false];
      if (r.keysEarned.length === 0 && !this.records.drawerKeys[k - 1]) {
        key = k;
        r.keysEarned.push(key);
        this.records.drawerKeys[key - 1] = true;
        this.records.keys[key] = (this.records.keys[key] || 0) + 1;
        trig(null, `서랍 #${key} 열쇠 획득 — D${r.deadlineIdx} 클리어 (런당 열쇠 1개 제한)`);
        this._flushCorpseQueue(trig);
      } else if (r.keysEarned.length > 0) {
        trig(null, '서랍 열쇠 없음 — 이번 런에서 이미 열쇠 1개를 받았다 (런당 1개)');
      }
    }
    // v2.4 서랍 속 시체 조각은 데드라인 종료 시 삭제
    for (let i = 0; i < 4; i++) {
      if (!r.drawers[i]) continue;
      if (r.drawers[i].some((c) => CHARM[c.id] && CHARM[c.id].kind === 'corpse')) {
        r.drawers[i] = r.drawers[i].filter((c) => !(CHARM[c.id] && CHARM[c.id].kind === 'corpse'));
        trig(null, `서랍 #${i + 1} 속 시체 조각 삭제 (데드라인 종료)`);
      }
    }
    // v2.4 기억 카드 데드라인 종료 훅
    if (r.card === 'M07' && r.charms.length >= 6) {
      const pick = r.charms[Math.floor(this.rand() * r.charms.length)];
      if (pick && CHARM[pick.id] && CHARM[pick.id].sellable !== false) {
        const nm = CHARM[pick.id].name;
        this.discardCharm(pick.id, trig); r.freeRestocks += 2;
        trig(null, `놀이터 표적 · ${nm} 폐기 → 무료 리롤 +2`);
      }
    }
    if (r.card === 'M11') {
      const cands = r.charms.filter((c) => { const d = CHARM[c.id]; return d && !c.trait && d.kind !== 'instant' && d.kind !== 'sacred' && d.kind !== 'corpse'; });
      if (cands.length) { const c = cands[Math.floor(this.rand() * cands.length)]; c.trait = 'omen'; this.records.traitsSeen.omen = true; trig(null, `칠판 낙서 · ${CHARM[c.id].name}에 [불길] 각인`); }
      const dCh = []; for (let i = 0; i < 4; i++) if (r.drawers[i] && r.drawers[i][0]) dCh.push(r.drawers[i][0]);
      const dc = dCh.filter((c) => { const d = CHARM[c.id]; return d && !c.trait && d.kind !== 'instant' && d.kind !== 'sacred' && d.kind !== 'corpse'; });
      if (dc.length) { const c = dc[Math.floor(this.rand() * dc.length)]; const t = this.pickTrait() || this.randomTraitId(); c.trait = t; this.records.traitsSeen[t] = true; trig(null, `칠판 낙서 · 서랍의 ${CHARM[c.id].name}에 [${TRAITS[t].name}] 각인`); }
    }
    if (r.card === 'M14') {
      const dCh = []; for (let i = 0; i < 4; i++) if (r.drawers[i] && r.drawers[i][0]) dCh.push(r.drawers[i][0]);
      if (dCh.length) {
        if (this.rand() < 0.5) {
          let n = 0; for (let i = 0; i < 4; i++) if (r.drawers[i] && r.drawers[i][0] && CHARM[r.drawers[i][0].id].sellable !== false) { r.drawers[i] = []; n += 1; }
          trig(null, `동전 던지기 · 앞면 — 서랍 유물 ${n}개 전부 폐기`);
        } else {
          let n = 0;
          for (const c of dCh) { const d = CHARM[c.id]; if (c.trait || d.kind === 'instant' || d.kind === 'sacred' || d.kind === 'corpse') continue; const t = this.pickTrait() || this.randomTraitId(); c.trait = t; this.records.traitsSeen[t] = true; n += 1; }
          trig(null, `동전 던지기 · 뒷면 — 서랍 유물 ${n}개 전부 무작위 각인`);
        }
      }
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
    // v2.4.1 (A2): 엔딩 열쇠 제안 시점 = max(8, 시체 5종 완성 데드라인 + 3) — 구버전 D7 조기 제시 제거
    //   · (A4) 신성한 열쇠(굿 엔딩)는 성역 상태 + 서랍 4칸 해금 + 시체 조각 5종 '장착'을 모두 만족해야 한다 · D9 자동 엔딩 제거
    const allDrawers = this.records.drawerKeys.every(Boolean);
    // v2.5.1 (P0-3): 시체 조각은 '발견 이력'이 아니라 5종을 현재 전부 장착 중일 때만 조건 충족
    const allCorpsesEquipped = CORPSE_IDS.every((id) => r.charms.some((c) => c.id === id));
    if (!r.keyOfferAt && allDrawers && allCorpsesEquipped) {
      r.keyOfferAt = Math.max(8, r.deadlineIdx + 3);
      trig(null, `봉인된 문이 들썩인다 — D${r.keyOfferAt} 데드라인 이후 열쇠가 제안된다 (서랍 4 · 시체 조각 5종 장착)`);
    }
    if (r.keyOfferAt && !r.keyTaken && r.deadlineIdx >= r.keyOfferAt) {
      const goodOk = !!r.sacredMode && allDrawers && allCorpsesEquipped;
      r.keyOffer = goodOk ? 'holy' : 'skeleton';
      out.keyOffer = r.keyOffer;
      trig(null, r.keyOffer === 'holy' ? '성역 상태 — 신성한 열쇠가 제안된다 (굿 엔딩)' : '해골 열쇠가 제안된다 (배드 엔딩)');
    }
    // v2.4: 데드라인 전환은 여기서 완료 (다음 데드라인부터 플레이 가능) · 전화는 '울림'만 예약 — 종류는 집는 순간 결정
    this.advanceDeadline(nextIdx);
    this.prepareCall(nextIdx);
    out.call = r.pendingCall;
    out.ringing = !!r.ringing;
    return out;
  }

  payDebtNow() {
    const r = this.run;
    if (!r || !['playing', 'roundChoice', 'countdown'].includes(r.phase)) return { error: 'PHASE' };
    if (r.coins + r.atm < r.debt) return { error: 'SHORT' };
    const skipped = remainingRounds(r);   // v2.5.1 (P0-1)
    const out = this.clearDeadline(skipped);
    out.type = 'deadlineClearEarly';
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

  // v2.4 (P1 #9): 데드라인 전환 시엔 '울림 예약'만 — 전화 종류(red/white/normal)는 집어 드는 순간(pickUpCall) 결정
  prepareCall(nextIdx) {
    const r = this.run;
    r.callForDeadline = nextIdx;
    r.phoneRerollCount = 0; r.phoneFreeUsed = false; r.callHeld = false; r.callViewed = false; r.callHungUp = false;
    r.pendingCall = null; r.callOptions = [];
    r.ringing = nextIdx >= 2;
    return null;
  }

  ringingNow() { const r = this.run; return !!r && !!r.ringing && !r.pendingCall && r.phase !== 'phone'; }
  canPickUpCall() {
    const r = this.run; if (!r) return false;
    if (r.pendingCall || r.callHeld) return true;
    return this.ringingNow() && r.callForDeadline === r.deadlineIdx;
  }
  // 집는 순간의 전화 종류 — D3·D7 강제 붉은 / 이 데드라인·직전 라운드에 666·999 목격 / 성역이면 조건부 성스러운 전화
  decisionTone() {
    const r = this.run;
    const D = r.deadlineIdx;
    // v2.5.1 (P1-2): 전화를 집기 직전 '마지막으로 플레이한/진행 중 라운드'만 본다 (데드라인 전체 X)
    const redCond = D === 3 || D === 7 || !!r.lastRoundHad666 || !!r.roundHas666 || !!r.lastRoundHad999 || !!r.roundHas999;
    if (r.sacredMode) return redCond ? 'white' : 'normal';
    if (redCond) return (r.redRejected >= 3 && !r.acceptedRed) ? 'white' : 'red';
    return 'normal';
  }
  pickUpCall() {
    const r = this.run;
    if (!r) return { error: 'PHASE' };
    if (r.pendingCall) { r.callViewed = true; r.phase = 'phone'; return { ok: true, tone: r.pendingCall, already: true, options: r.callOptions.slice() }; }
    if (!(r.ringing && r.callForDeadline === r.deadlineIdx)) return { error: 'NO_RING' };
    const tone = this.decisionTone();
    r.pendingCall = tone;
    r.callOptions = this.drawCallOptions(tone);
    r.ringing = false; r.callViewed = true; r.phase = 'phone';
    return { ok: true, tone, options: r.callOptions.slice() };
  }

  phoneRerollCost() {
    const r = this.run;
    const D = r.callForDeadline || r.deadlineIdx;
    return Math.max(1, D - 1) + (r.phoneRerollCount || 0);
  }

  rerollCall() {
    const r = this.run;
    if (!r || !r.pendingCall || !(r.phase === 'phone' || r.callHeld)) return { error: 'PHASE' };
    const cost = this.phoneRerollCost();
    let free = false;
    if (this.has('phone_booth_key') && !r.phoneFreeUsed) { r.phoneFreeUsed = true; free = true; }
    else {
      if (r.tickets < cost) return { error: 'NO_TICKETS', cost };
      r.tickets -= cost;
    }
    r.phoneRerollCount = (r.phoneRerollCount || 0) + 1;
    r.phoneRerollTotal = (r.phoneRerollTotal || 0) + 1;   // v2.4 녹음된 음성 메시지: 이번 런 전화 리롤 누적
    r.callOptions = this.drawCallOptions(r.pendingCall);
    // v2.4.1 (E7): 전화 리롤도 Restock 범위에 포함 (계량기 등)
    const triggers = [];
    this._fireRestock('phone', (cid, tx) => triggers.push({ charm: cid, name: CHARM[cid].name, emoji: CHARM[cid].emoji, text: tx }));
    return { ok: true, free, cost: free ? 0 : cost, options: r.callOptions.slice(), triggers };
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
    if (!r || !(r.phase === 'phone' || r.callHeld) || !r.pendingCall) return { error: 'PHASE' };
    const tone = r.pendingCall;
    // v2.5.1 (P1-5): 붉은 전화를 '보고' 무시해도 거절(X) 1개 적립
    let redRejected = null;
    if (tone === 'red' && r.callViewed && !r.acceptedRed) {
      r.redRejected = Math.min(3, (r.redRejected || 0) + 1);
      redRejected = r.redRejected;
    }
    r.pendingCall = null; r.callOptions = []; r.callHeld = false; r.callViewed = false; r.phase = 'roundChoice';
    return { type: 'callSkipped', tone, redRejected, deadlineIdx: r.deadlineIdx };
  }

  chooseCall(id) {
    const r = this.run;
    // v3.0.0: 통화 모달이 떠 있고 pendingCall·선택지가 살아 있으면 phase 가 잠깐 바뀌어 있어도 계약이 스킵되지 않게 허용
    if (!r || !r.pendingCall) return { error: 'PHASE' };
    if (!r.callOptions.includes(id)) return { error: 'BAD_OPTION' };
    const tone = r.pendingCall;
    // v2.4 (#18 동네 방송 마이크 · M18 첫 설렘): 전화에서 고른 능력이 1회 더 발동
    const times = 1 + (this.has('town_mic') ? 1 : 0) + (r.card === 'M18' ? 1 : 0);
    let applied;
    // v2.5.2 지하 아가리 — 전화에서 고른 능력 1개 봉인 · 폐기 시 해제 후 1회 재발동
    if (this.has('underground_maw') && !r.mawSealed) {
      r.mawSealed = id;
      const cd = CALL_BY_ID[id];
      applied = { id, text: `지하 아가리 · 전화 능력 "${cd ? cd.desc : id}" 봉인 (이 유물 폐기 시 해제·재발동)` };
    } else {
      applied = this.applyCall(id, times);
    }
    if (tone === 'red') r.acceptedRed = true;
    if (tone === 'white') { r.sacredMode = true; r.whiteSeen = true; }
    if (this.has('chant_counter')) { r.tickets += 2; applied.text += ' · 염불 카운터 티켓 +2'; }
    r.pendingCall = null; r.callOptions = []; r.callHeld = false; r.callViewed = false; r.phase = 'roundChoice';
    return { type: 'callChosen', tone, applied, times, deadlineIdx: r.deadlineIdx };
  }

  declineCall() {
    const r = this.run;
    if (!r || r.pendingCall !== 'red' || !(r.phase === 'phone' || r.callHeld)) return { error: 'PHASE' };
    r.redRejected = Math.min(3, (r.redRejected || 0) + 1);
    r.callHungUp = true;   // v2.5.1 (P2-7): 끊은 뒤 재수령 대사 분기
    r.pendingCall = null; r.callOptions = []; r.callHeld = false; r.callViewed = false; r.phase = 'roundChoice';
    return { type: 'callDeclined', redRejected: r.redRejected, deadlineIdx: r.deadlineIdx };
  }

  // ── traits helpers ─────────────────────────────────────────────────────────
  // v2.5.1 (P1-6): Traits 해금 — 3런 완료 OR 서랍 1개 해금 OR Deadline #1 이후. 서랍 0이면 Devious(불길) 무작위 불가.
  traitsUnlocked() {
    const rec = this.records || {};
    const completed = (rec.deaths || 0) + (rec.escapes || 0);
    const anyDrawer = Array.isArray(rec.drawerKeys) && rec.drawerKeys.some(Boolean);
    const pastD1 = !!(this.run && this.run.deadlineIdx > 1);
    return completed >= 3 || (rec.runs || 0) >= 3 || anyDrawer || pastD1;
  }
  anyDrawerUnlocked() { return Array.isArray(this.records.drawerKeys) && this.records.drawerKeys.some(Boolean); }
  pickTrait() {
    if (!this.traitsUnlocked()) return null;
    const deviousOk = this.anyDrawerUnlocked();
    const ids = TRAIT_IDS.filter((id) => deviousOk || id !== 'omen');
    const tot = ids.reduce((s, id) => s + TRAITS[id].pct, 0);
    const roll = this.rand() * 100;
    if (roll >= tot) return null;
    let acc = 0;
    for (const id of ids) { acc += TRAITS[id].pct; if (roll < acc) return id; }
    return null;
  }
  randomTraitId() { return this.pickTraitForced(); }

  // v2.4.1: 강제 각인 확률표 (비싼 마음 카드 M19) — 9.5/14.3/14.3/19/19/9.5/14.3 (v2.5.1: 서랍 0이면 불길 제외 후 재정규화)
  pickTraitForced() {
    const deviousOk = this.anyDrawerUnlocked();
    const ids = TRAIT_IDS.filter((id) => deviousOk || id !== 'omen');
    const tot = ids.reduce((s, id) => s + (TRAIT_FORCED_PCT[id] || 0), 0) || 1;
    const roll = this.rand() * tot;
    let acc = 0;
    for (const id of ids) { acc += (TRAIT_FORCED_PCT[id] || 0); if (roll < acc) return id; }
    return ids[0];
  }

  grantTraitRandom(traitId) {
    const r = this.run;
    if (!TRAITS[traitId]) return null;
    let pool = r.charms.filter((c) => { const d = CHARM[c.id]; return d && !c.trait && d.kind !== 'instant' && d.kind !== 'sacred' && d.kind !== 'curse' && d.kind !== 'corpse'; });
    // v2.5.1 (P1-13): 각인 가능한 유물이 하나도 없으면 전화 각인은 사지(해골 제외)에 붙는다
    if (!pool.length) pool = r.charms.filter((c) => { const d = CHARM[c.id]; return d && !c.trait && d.kind === 'corpse' && c.id !== 'skull'; });
    if (!pool.length) return null;
    const pick = pool[Math.floor(this.rand() * pool.length)];
    pick.trait = traitId;
    this.records.traitsSeen[traitId] = true;
    return pick.id;
  }

  halveWeight(sym) {
    const r = this.run;
    const cur = SYMB[sym].weight + (r.symWeightBonus[sym] || 0);
    r.symWeightBonus[sym] = cur / 2 - SYMB[sym].weight;
  }

  _applyCallOnce(id) {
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
        text = '상점 유물 -2♣ (다음 리롤까지)'; break;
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
          if (!o.trait) { const t = this.pickTrait() || this.randomTraitId(); o.trait = t; o.price = Math.max(0, o.price + TRAITS[t].price); n += 1; }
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
      case 'r_debt': break;   // v2.4: 비원작 자체 붉은 전화 항목 제거 (CALLS.red 에서 삭제됨)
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
          if (!o.trait) { const t = this.pickTrait() || this.randomTraitId(); o.trait = t; o.price = Math.max(0, o.price + TRAITS[t].price); n += 1; }
        }
        let freed = 0;
        for (const o of r.shopOffers || []) { if (!o.sold) { o.price = 0; freed = 1; break; } }
        text = `상점 ${n}칸 무작위 각인${freed ? ' · 1개 무료' : ''}`; break;
      }
      case 'w_retrigger':
        if (!r.callUses.w_retrigger) { r.retriggerAll += 1; r.callUses.w_retrigger = 1; text = '모든 패턴 1회 영구 추가 발동'; }
        else text = '이미 받은 영구 재발동 (효과 없음)'; break;
      case 'w_help': {
        // v2.5.1 (P1-7): 원작 성역 유물 10종(#146~#155) 풀 — 자체 오리지널 white_candle 제외 · 미보유 우선 추첨
        const pool10 = ORIGINAL_SACRED_IDS;
        const cands = pool10.filter((cid) => !this.has(cid));
        const pool = cands.length ? cands : pool10;
        const pickId = pool[Math.floor(this.rand() * pool.length)];
        r.charms.push({ id: pickId, charge: isButtonCharm(CHARM[pickId]) ? 1 : 0, trait: null, uses: 0 });
        this.applyCharmOnAcquire(pickId);
        r.coins = Math.floor(r.coins / 2);
        text = `성역 유물 ${CHARM[pickId].name} 장착 · 보유 코인 절반`; break;
      }
      case 'w_small2': for (const pid of symsSmall) r.patVal[pid] *= 2; text = '3칸 이하 패턴값 2배'; break;
      case 'w_big2': for (const pid of symsBig) r.patVal[pid] *= 2; text = '4칸 이상 패턴값 2배'; break;
      default: text = '';
    }
    return { id, text };
  }

  // v2.4: 전화 능력 적용 — times 회 발동 (동네 방송 마이크 · 첫 설렘)
  applyCall(id, times = 1) {
    const r = this.run;
    const n = Math.max(1, Math.floor(times) || 1);
    const texts = [];
    for (let k = 0; k < n; k++) {
      const res = this._applyCallOnce(id);
      if (res && res.text) texts.push(res.text);
    }
    if (!Array.isArray(r.callHistory)) r.callHistory = [];
    r.callHistory.push(id);
    r.callUses[id] = (r.callUses[id] || 0) + 1;
    this.trackAssets();
    return { id, text: texts.join(' · ') };
  }

  advanceDeadline(targetIdx = null) {
    const r = this.run;
    const next = targetIdx != null ? targetIdx : r.deadlineIdx + 1;
    r.deadlineIdx = next;
    r.deadlineReached = Math.max(r.deadlineReached || 1, next);
    r.debt = this.debtFor(next);
    r.debtMod = 1;
    r.round = 1; r.roundsTotal = r.card === 'M03' ? 7 : (r.card === 'M04' ? 1 : ROUNDS_PER_DEADLINE);
    r.roundMode = null; r.roundTickets = 0; r.spinsLeft = 0; r.freeSpinActive = false; r.freeSpinUsed = false; r.roundSpinIndex = 0;
    r.roundPatAdd = 0; r.roundPatBaseAdd = 0; r.roundPatDouble = 1; r.roundPatMul = 1; r.roundEarned = 0; r.deadlinePatBonus = 0;
    r.roundSymMul = 1; r.retrigRound = 0; r.fruitRetrig = 0; r.roundHas999 = false; r.roundSaw666 = false; r.roundLost666 = 0;
    r.restockPaidCount = 0; r.giltBrushSymbols = [];
    r.deadlineHad666 = false; r.deadlineHad999 = false; r.roundHas666 = false; r.roundHas999 = false;
    r.phoneRerollCount = 0; r.phoneFreeUsed = false; r.callHeld = false; r.callViewed = false; r.callHungUp = false; r.pendingCall = null; r.callOptions = []; r.ringing = false;
    r.clockUses = 0; r.snapBonus = Object.fromEntries(SYMBOL_IDS.map((id) => [id, 0]));
    r.luckEventsDeadline = 0; r.rainUsedDeadline = false; r.brassUsedDeadline = false;
    // v2.5.2 데드라인 리셋 — 후추 보너스 · 버섯/수정 해골 배수 · 연속 패턴 상태 · 물감 통
    r.deadlineSymValMul = 1; r.roundGemMul = 1; r.paintYellowRound = 0; r.paintBlueRound = 0;
    r.pepperRotten = 0; r.pepperCrushed = 0; r.pepperGold = 4 * (r.lastSkipped || 0); r.lastSkipped = 0;
    r.nosePending = false; r.eyePending = false; r.noseStreak = 0; r.gemStreak = 0;
    r.tokenUsedRound = false; r.wobblyUsedRound = 0; r.pigeonUsedRound = false; r.thimbleUsedRound = false; r.dictUsedRound = false; r.diaryStep = 0; r.lockringUses = 0;
    r.roundTopSym = {}; r.seedPending = false; r.ashPending = false; r.strayPending = false; r.smallStarPending = false;
    r.shopDisc = 0; r.underSpins = 0;
    r.phase = 'roundChoice';
    r.lighterPrice = 1;          // v2.4.1 (1.3 규칙): 담배(금박 라이터) 상점 가격 — 데드라인 종료 시 1T 로 리셋
    // 각인 [노름] — 데드라인마다 무료 리롤 +1
    const gambleN = this.traitCount('gamble');
    if (gambleN > 0) r.freeRestocks = (r.freeRestocks || 0) + gambleN;
    // v2.4 기억 카드 · 유물 데드라인 시작 훅
    if (r.card === 'M02') { r.freeRestocks = (r.freeRestocks || 0) + 2; }
    if (this.has('shopping_cart')) { r.freeRestocks = (r.freeRestocks || 0) + 1; }
    if (this.has('evil_deal')) r.freeRestocks = (r.freeRestocks || 0) + 2;   // v2.5.2 악마의 계약서
    if (this.has('jimbo_doll') && r.jimbo && Array.isArray(r.jimbo.ups) && r.jimbo.ups.includes('restock2')) r.freeRestocks = (r.freeRestocks || 0) + 2;   // v2.5.2
    // v2.4 해골: 매 데드라인 시작 시 장착된 다른 시체 조각 수만큼 빈 서랍에 무료 유물 생성
    this._skullDeadlineStart();
    if (next >= 2 && r.olsNext === null) r.olsNext = r.spinNum + 1 + Math.floor(this.rand() * 5);
    this.records.bestDeadline = Math.max(this.records.bestDeadline || 0, next);
    this.records.endlessBest = Math.max(this.records.endlessBest || 0, next > DEADLINES.length ? next : 0);
    this.refreshShop(true, { silent: true });
    if (r.card === 'M18') r.shopOffers = [];     // 첫 설렘: 매 데드라인 시작 시 상점 진열 비어 있음
    return { type: 'advance', deadlineIdx: next, debt: r.debt };
  }

  continueEndless() {
    const r = this.run;
    if (!r || r.phase !== 'ending') return { error: 'PHASE' };
    r.phase = 'roundChoice'; r.keyTaken = false; r.keyOfferAt = 0; r.endingKind = null;
    const res = this.advanceDeadline(r.deadlineIdx + 1);
    this.prepareCall(r.deadlineIdx);
    return Object.assign(res, { type: 'advanceCall', call: r.pendingCall, ringing: !!r.ringing });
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
    if (r.card === 'M13') price -= 1;                 // v2.4 빼앗긴 자리: 상점 영구 -1T
    price -= (r.shopDisc || 0);
    return Math.max(0, price);
  }

  // v2.5.1 (P1-10): 상점 풀 — 원작처럼 보유 여부와 무관하게 중복 등장 허용. M17 금지 목록 · opts.excludeId만 제외
  shopPool(excludeId = null) {
    const r = this.run;
    const banned = new Set(r.card === 'M17' ? CARD_BANNED_CHARMS : []);
    return SHOP_CHARMS.filter((c) => !banned.has(c.id) && c.id !== excludeId);
  }
  // v2.4.1 (E7 · 1.3 규칙): Restock 발동 범위 — 상점 리롤·전화 리롤 포함, 강제 리롤(담배 등)은 제외
  _fireRestock(source, trig) {
    const r = this.run; if (!r) return;
    if (!this.has('meter_box')) return;
    const target = this.chargeRandomButton(1);
    if (target && trig) trig('meter_box', `${source === 'phone' ? '전화' : '상점'} 리롤 · ${CHARM[target].name} 충전 +1`);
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
    const pool = this.shopPool(opts.excludeId || null);
    const slots = r.card === 'M02' ? 3 : 4;
    const offers = [];
    // v2.4.1 (1.3 규칙): 담배(금박 라이터) — 한 번이라도 해금(charmsSeen)되면 상점에 100% 등장 · 가격 r.lighterPrice(1T 시작, 살 때마다 +1T)
    const lighterUnlocked = !!(this.records.charmsSeen && this.records.charmsSeen.gold_lighter);
    if (lighterUnlocked && opts.excludeId !== 'gold_lighter') {
      const li = pool.findIndex((c) => c.id === 'gold_lighter');
      if (li >= 0) { pool.splice(li, 1); offers.push({ id: 'gold_lighter', price: Math.max(0, r.lighterPrice || 1), sold: false, trait: null, fixed: true }); }
    }
    while (offers.length < slots && pool.length) {
      const pick = this._rollOffer(pool);
      pool.splice(pool.indexOf(pick), 1);
      let trait = null;
      // v2.5.1 (P1-6 · P1-13): Traits 해금 전엔 각인 없음 · 해골은 각인 가능(사지·해골 중 상점 등장은 해골뿐)
      const canTrait = pick.kind !== 'instant' && pick.kind !== 'sacred' && (pick.kind !== 'corpse' || pick.id === 'skull');
      if (canTrait && this.traitsUnlocked()) {
        trait = r.card === 'M19' ? this.pickTraitForced() : this.pickTrait();
      }
      offers.push({ id: pick.id, price: this.offerPrice(pick, trait), sold: false, trait });
    }
    r.shopOffers = offers;
    r.shopDisc = 0;
    if (!opts.silent) r.pepperCrushed = (r.pepperCrushed || 0) + 2;   // v2.5.2 빻은 후추 — 이번 데드라인 리롤 1회당 보너스 +2
    if (!opts.silent && !opts.forced) {
      this._fireRestock('shop', opts.trig);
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
      // v2.5.2 검은 구덩이 — 슬롯 0 유물 구매 시 발동을 봉인(동시 1개) · 폐기 시 해제 후 즉시 발동
      if (this.has('black_pit') && !r.blackPitSealed) {
        r.blackPitSealed = off.id;
        trig('black_pit', `검은 구덩이 · ${c.name} 발동 봉인 (폐기 시 해제·발동)`);
      } else {
        this.applyInstantCharm(off.id, trig);
      }
    } else {
      r.charms.push({ id: off.id, charge: isButtonCharm(c) ? 1 : 0, trait: off.trait || null, uses: 0 });
      if (off.trait) this.records.traitsSeen[off.trait] = true;
      this.applyCharmOnAcquire(off.id, trig);
    }
    // v2.5.2 클로버 카드 — 상점에서 티켓 3장 쓸 때마다 클로버·종 기본값만큼 영구 성장
    if (this.has('ace_clubs')) {
      r.aceClubsAcc = (r.aceClubsAcc || 0) + price;
      while (r.aceClubsAcc >= 3) {
        r.aceClubsAcc -= 3;
        r.symVal.clover += SYMB.clover.base; r.symVal.bell += SYMB.bell.base;
        trig('ace_clubs', `상점 티켓 3장 사용 · 클로버·종 기본값만큼(+${SYMB.clover.base}) 영구 성장`);
      }
    }
    this._markCorpseFound(off.id);
    // v2.4 성난 자본가: 유물 구매마다 권표 확률 +1%p (최대 25%)
    if (this.has('angry_boss')) { r.modBonus.boss = Math.min(20, (r.modBonus.boss || 0) + 1); trig('angry_boss', '유물 구매 · 권표 확률 +1%p (최대 25%)'); }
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
    this._equipPassives(id, trig);
    this._markCorpseFound(id);
  }

  applyInstantCharm(id, trig) {
    const r = this.run;
    if (id === 'split_cassette') { r.roundsTotal += 1; trig('split_cassette', '이번 데드라인 라운드 +1'); }
    else if (id === 'gold_lighter') {
      // v2.4.1 (1.3 규칙): 전 심볼 기본값만큼 영구 성장 → 이 유물과 함께 상점 즉시 리롤(강제 리롤 · Restock 발동 제외)
      for (const s of SYMBOLS) r.symVal[s.id] += s.base;
      r.lighterPrice = Math.min(99, (r.lighterPrice || 1) + 1);
      this.refreshShop(true, { silent: true, forced: true, excludeId: 'gold_lighter' });
      trig('gold_lighter', `모든 심볼 기본값만큼 영구 성장 · 상점 즉시 리롤 (다음 가격 ${r.lighterPrice}♣)`);
    } else if (id === 'coupon_scissors') { r.tickets += 4; trig('coupon_scissors', '티켓 +4'); }
    else if (id === 'cardboard_box') { r.slots = Math.min(MAX_SLOTS, r.slots + 1); trig('cardboard_box', '유물 슬롯 +1'); }
    else if (id === 'mini_crowbar') { r.freeRestocks += 3; trig('mini_crowbar', '무료 리롤 +3'); }
    else if (id === 'car_battery') { this.chargeAll(99); trig('car_battery', '버튼 유물 전부 충전 회복'); }
    else if (id === 'crumpled_briefcase') {
      const gain = Math.floor(r.debt * 0.3);
      r.coins += gain; this.trackAssets(); trig('crumpled_briefcase', `현재 빚의 30% 획득 +${fmtNum(gain)}`);
    }
    // v2.5.2 은박 포춘 쿠키 — Luck(행운) 관련 유물로 상점 리롤 · 부족분 일반
    else if (id === 'fortune_cookie_foil') {
      this._restockFrom((c) => c.id !== 'gold_lighter' && c.id !== 'fortune_cookie_foil' && ((c.tags || []).includes('행운') || /Luck/i.test(c.desc || '')), '은박 포춘 쿠키 · Luck 관련 유물', trig);
    }
    // v2.5.2 사진 앨범 — 심볼 사진 유물(snap_*)로 상점 리롤 · 부족분 일반
    else if (id === 'photo_book') {
      this._restockFrom((c) => c.id.startsWith('snap_'), '사진 앨범 · 심볼 사진 유물', trig);
    }
  }

  // v2.5.2 특정 계열 유물로 상점을 즉시 리롤 (부족한 칸은 일반 상점 풀로 채움)
  _restockFrom(filter, label, trig) {
    const r = this.run;
    const slots = r.card === 'M02' ? 3 : 4;
    const offers = [];
    const primary = SHOP_CHARMS.filter((c) => filter(c));
    const p1 = primary.slice();
    while (offers.length < slots && p1.length) {
      const pick = p1.splice(Math.floor(this.rand() * p1.length), 1)[0];
      offers.push({ id: pick.id, price: this.offerPrice(pick, null), sold: false, trait: null });
    }
    if (offers.length < slots) {
      const used = new Set([...primary.map((c) => c.id), 'gold_lighter']);
      const p2 = this.shopPool().filter((c) => !used.has(c.id));
      while (offers.length < slots && p2.length) {
        const pick = this._rollOffer(p2); p2.splice(p2.indexOf(pick), 1);
        offers.push({ id: pick.id, price: this.offerPrice(pick, null), sold: false, trait: null });
      }
    }
    r.shopOffers = offers; r.shopDisc = 0;
    if (trig) trig(null, `${label} ${offers.length}칸 리롤`);
  }

  sellValue(ch) {
    if (!ch) return 0;
    const def = CHARM[ch.id];
    if (!def) return 0;
    let v = def.price;
    if (ch.trait && TRAITS[ch.trait]) v += TRAITS[ch.trait].price;
    if (ch.id === 'canned_sardine') v *= 2;    // v2.4 통조림 정어리: 이 유물의 재판매가 2배
    if (this.run && this.run.charmResellBonus) v += this.run.charmResellBonus;   // v2.5.2 비료 자루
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
    const snap = { id, charge: ch.charge || 0, trait: ch.trait || null, uses: ch.uses || 0 };
    r.charms.splice(idx, 1);
    this._unequipPassives(id);
    r.tickets += value;   // v2.3: 판매가 = 재판매가 (기본가 + 각인 보정), +1T 고정 아님
    const triggers = [{ charm: id, name: def.name, emoji: def.emoji, text: `재판매 · 티켓 +${value}` }];
    const trigF = (cid, tx) => triggers.push({ charm: cid, name: CHARM[cid].name, emoji: CHARM[cid].emoji, text: tx });
    this._onDiscard(id, snap, trigF);   // v2.5.2
    if (id !== 'brass_scrub') this._brassScrub(trigF);
    return { ok: true, id, value, triggers };
  }

  // ── v2.4: 서랍 4칸 (라운드 중에는 접근 불가 · 열린 서랍만 · 1칸에 1개) ───────────
  drawerUnlocked(i) { return !!(this.records.drawerKeys && this.records.drawerKeys[i]); }
  drawerUnlockedCount() { return [0, 1, 2, 3].filter((i) => this.drawerUnlocked(i)).length; }

  storeToDrawer(charmIdx, slot) {
    const r = this.run;
    if (!r) return { error: 'PHASE' };
    if (r.phase === 'playing') return { error: 'PLAYING' };
    if (!this.drawerUnlocked(slot)) return { error: 'LOCKED' };
    if ((r.drawers[slot] || []).length) return { error: 'FULL' };
    const ch = r.charms[charmIdx];
    if (!ch) return { error: 'NONE' };
    const def = CHARM[ch.id];
    if (def && def.kind === 'corpse') return { error: 'CORPSE' };
    r.charms.splice(charmIdx, 1);
    this._unequipPassives(ch.id);
    r.drawers[slot].push(ch);
    return { ok: true, id: ch.id, slot };
  }

  takeFromDrawer(slot) {
    const r = this.run;
    if (!r) return { error: 'PHASE' };
    if (r.phase === 'playing') return { error: 'PLAYING' };
    if (!this.drawerUnlocked(slot)) return { error: 'LOCKED' };
    const ch = r.drawers[slot] && r.drawers[slot][0];
    if (!ch) return { error: 'EMPTY' };
    const def = CHARM[ch.id];
    const kind = def ? def.kind : 'passive';
    if (kind !== 'instant' && r.charms.length >= r.slots) return { error: 'NO_SLOT' };
    r.drawers[slot].shift();
    r.charms.push(ch);
    this._equipPassives(ch.id);
    if (def && def.kind === 'corpse') this._markCorpseFound(ch.id);
    return { ok: true, id: ch.id, slot };
  }

  // ── v2.4: 시체 조각 — 666 드롭(빈 서랍 → 없으면 서랍 유물 1개 치환 · 서랍 미해금이면 대기) ──
  _spawnCorpsePiece(trig, label = '666') {
    const r = this.run;
    // v2.4.1 (C10): 666 드롭은 사지 4종만 (해골은 상점 전용) · 아직 장착하지 않은 사지 중에서 고른다
    // v2.5.1 (P1-11): 사지 4종을 이미 다 장착했으면 중복 사지 드롭 중단 (원작: all four pieces have yet to be equipped)
    const missing = CORPSE_LIMB_IDS.filter((id) => !r.charms.some((c) => c.id === id));
    if (!missing.length) {
      if (trig) trig(null, `${label} — 사지 4종을 모두 장착 중이라 시체 조각이 생기지 않는다`);
      return;
    }
    const limbPool = missing;
    const limb = limbPool[Math.floor(this.rand() * limbPool.length)];
    const piece = () => ({ id: limb, charge: 0, trait: null, uses: 0 });
    const empty = [0, 1, 2, 3].filter((i) => this.drawerUnlocked(i) && !(r.drawers[i] && r.drawers[i].length));
    if (empty.length) {
      const slot = empty[Math.floor(this.rand() * empty.length)];
      r.drawers[slot].push(piece());
      if (trig) trig(null, `${label} — 서랍 #${slot + 1}에 ${CHARM[limb].name} 생성`);
    } else {
      const filled = [0, 1, 2, 3].filter((i) => this.drawerUnlocked(i) && r.drawers[i] && r.drawers[i].length);
      if (filled.length) {
        const slot = filled[Math.floor(this.rand() * filled.length)];
        const old = r.drawers[slot][0].id;
        r.drawers[slot][0] = piece();
        if (trig) trig(null, `${label} — 서랍 #${slot + 1}의 ${CHARM[old] ? CHARM[old].name : '유물'}이(가) ${CHARM[limb].name}(으)로 치환`);
      } else {
        (r.corpseQueue = r.corpseQueue || []).push(limb);
        if (trig) trig(null, `${label} — ${CHARM[limb].name} 대기 (열린 서랍 없음 · 서랍 해금 시 배치)`);
      }
    }
    this._markCorpseFound(limb);
  }

  _flushCorpseQueue(trig) {
    const r = this.run;
    if (!r || !Array.isArray(r.corpseQueue) || !r.corpseQueue.length) return;
    while (r.corpseQueue.length) {
      const limb = r.corpseQueue[0];
      // v2.5.1 (P1-11): 이미 장착된 사지는 대기열에서 폐기
      if (r.charms.some((c) => c.id === limb)) { r.corpseQueue.shift(); continue; }
      const empty = [0, 1, 2, 3].filter((i) => this.drawerUnlocked(i) && r.drawers[i] && !r.drawers[i].length);
      if (!empty.length) break;
      r.corpseQueue.shift();
      const slot = empty[0];
      r.drawers[slot].push({ id: limb, charge: 0, trait: null, uses: 0 });
      if (trig) trig(null, `대기하던 ${CHARM[limb].name} → 서랍 #${slot + 1}`);
    }
  }

  // 해골: 매 데드라인 시작 시 장착된 다른 시체 조각 수만큼 빈 서랍에 무료 유물 생성
  _skullDeadlineStart() {
    const r = this.run;
    if (!r || !this.has('skull') || r.deadlineIdx < 2) return;
    const others = r.charms.filter((c) => CHARM[c.id] && CHARM[c.id].kind === 'corpse' && c.id !== 'skull').length;
    if (others <= 0) return;
    const pool = this.shopPool().filter((c) => c.kind !== 'corpse' && c.id !== 'gold_lighter');
    if (!pool.length) return;
    let made = 0;
    for (let k = 0; k < others; k++) {
      const empty = [0, 1, 2, 3].filter((i) => this.drawerUnlocked(i) && r.drawers[i] && !r.drawers[i].length);
      if (!empty.length) break;
      const pick = this._rollOffer(pool);
      pool.splice(pool.indexOf(pick), 1);
      const slot = empty[0];
      r.drawers[slot].push({ id: pick.id, charge: isButtonCharm(pick) ? (pick.charges || 1) : 0, trait: null, uses: 0 });
      made += 1;
    }
    if (made) r.lastSkullSpawn = made;
  }

  // ── v2.4: 기억 카드 / 메모리 팩 / 하드 모드 / 엔딩 ──────────────────────────
  // v2.5.1 (P1-9 · Steam 1.3): 메모리 팩은 '아직 홀로(골든/레인보우)가 아닌 카드'만 출현(이미 보유한 비홀로 카드 중복 가능) · 전 카드 홀로면 중단
  //   · 빚 완납 가능 판정은 총 자산(코인+예치) — 예치금이 있어도 수락 가능
  _packNotHolo() {
    const rec = this.records;
    return MEMORY_CARDS.filter((c) => { const x = rec.cards && rec.cards[c.id]; return !(x && (x.golden || x.rainbow)); });
  }
  canMemoryPack() {
    const r = this.run; if (!r) return false;
    if (!(this.records.drawerKeys && this.records.drawerKeys[1])) return false;   // 서랍 #2 해금 후부터
    if (r.phase !== 'roundChoice') return false;
    if (r.round > r.roundsTotal) return false;
    if (!this._packNotHolo().length) return false;   // 모든 카드가 홀로 → 더 이상 팩 없음
    if (r.coins + r.atm < r.debt) return false;      // 코인+예치으로 이번 빚을 완납 가능해야
    return true;
  }

  _drawMemoryCard() {
    const notHolo = this._packNotHolo();
    if (!notHolo.length) return null;
    const first = notHolo[Math.floor(this.rand() * notHolo.length)];
    let pick = first;
    for (let attempt = 0; attempt < 100; attempt++) {
      const cand = notHolo[Math.floor(this.rand() * notHolo.length)];
      if (this.rand() < (CARD_GRADE_W[cand.grade] || 0)) { pick = cand; break; }   // v2.5.1: 등급 가중치 방향 정정 — common(1.0) 가장 잘 나오고 epic(0.5)이 가장 드물다 (이전 >= 는 common 불가)
    }
    // 이미 보유한 비홀로 카드가 다시 나오면 기록은 그대로 유지하고 팩 수만 증가
    if (!this.records.cards[pick.id]) this.records.cards[pick.id] = { owned: true, golden: false, rainbow: false, at: Date.now() };
    this.records.packs = (this.records.packs || 0) + 1;
    return pick.id;
  }

  claimMemoryPack() {
    const r = this.run;
    if (!this.canMemoryPack()) return { error: 'UNAVAILABLE' };
    r.packAccepted = (r.packAccepted || 0) + 1;
    const n = r.packAccepted * (r.hard ? 2 : 1);
    const gained = [];
    for (let k = 0; k < n; k++) { const c = this._drawMemoryCard(); if (c) gained.push(c); }
    const skipped = remainingRounds(r);   // v2.5.1 (P0-1)
    const out = this.clearDeadline(skipped);
    out.type = 'memoryPack'; out.packs = n; out.cards = gained;
    return out;
  }

  // 엔딩 — 해골 열쇠 → 배드 / 신성한 열쇠 → 굿 · 굿 엔딩 후 벽의 거대 숫자 +1 (records.goodEndings)
  acceptKey() {
    const r = this.run;
    if (!r || !r.keyOffer || r.keyTaken) return { error: 'NONE' };
    r.keyType = r.keyOffer; r.keyOffer = null; r.keyTaken = true;
    return { ok: true, keyType: r.keyType };
  }

  openDoorWithKey() {
    const r = this.run;
    if (!r || !r.keyTaken) return { error: 'NO_KEY' };
    // v2.4.1 (A4): 신성한 열쇠여도 서랍 4칸 + 시체 조각 5종 '장착'을 모두 갖추지 못했으면 굿 엔딩이 아니다
    const good = r.keyType === 'holy' && this.canGoodEnding();
    return this.finishEnding(good ? 'good' : 'bad');
  }

  finishEnding(kind = 'bad') {
    const r = this.run;
    if (!r) return { error: 'PHASE' };
    r.phase = 'ending'; r.endingKind = kind;
    if (kind === 'good') this.records.goodEndings = (this.records.goodEndings || 0) + 1;
    else this.records.badEndings = (this.records.badEndings || 0) + 1;
    this.records.escapes = (this.records.escapes || 0) + 1;
    // 카드로 엔딩 → 골든 홀로그래픽 + 하드 모드 해금 / 하드로 엔딩 → 레인보우
    if (r.card && MEMORY_CARD[r.card]) {
      const rec = this.records.cards[r.card] || (this.records.cards[r.card] = { owned: true });
      rec.golden = true;
      this.records.hardUnlocked = true;
      if (r.hard) rec.rainbow = true;
    }
    this._archiveDrawers();
    this.syncRecords();
    return { type: 'ending', kind, card: r.card, hard: !!r.hard };
  }

  // ── v2.4 붉은 버튼: 발동 시 '충전 전부 소모' · 라운드 종료 +1 충전 · 마이크/대단추/주사 = 1회 더 발동 ──
  _buttonEffect(ch) {
    const r = this.run;
    if (ch.id === 'silver_liner') { r.pendingLuck += 7; r.pendingBonusSpins += 1; return { text: '다음 스핀 Luck +7 · 그 뒤 스핀 +1' }; }
    if (ch.id === 'drip_candle') { r.pendingLuck += 4; return { text: '다음 스핀 Luck +4' }; }
    if (ch.id === 'brass_bell') { r.symMult += 1; return { text: '심볼 배수 +1 (영구)' }; }
    if (ch.id === 'stopped_clock') {
      r.roundsTotal += 1; r.clockUses = (r.clockUses || 0) + 1;
      let text = '이번 데드라인 라운드 +1'; let discarded = false;
      if (r.clockUses >= 5) { this.discardCharm('stopped_clock'); discarded = true; text += ' · 이번 데드라인 5회 사용으로 폐기'; }
      return { text, discarded };
    }
    if (ch.id === 'gilt_brush') {
      if (!r.giltBrushSymbols.length) return { error: 'NO_TARGET' };
      for (const s of r.giltBrushSymbols) r.symVal[s] += SYMB[s].base;
      return { text: `이번 라운드 득점 심볼(${r.giltBrushSymbols.map((s) => SYMB[s].name).join('·')}) 기본값만큼 영구 성장` };
    }
    if (ch.id.startsWith('snap_')) {
      const sym = ch.id.slice(5);
      if (SYMB[sym] && r.snapBonus[sym] !== undefined) { r.snapBonus[sym] += 1.6; return { text: `${SYMB[sym].name} 확률 +2 (이번 데드라인)` }; }
      return { error: 'UNKNOWN' };
    }
    if (ch.id === 'iron_knuckle') {
      if (r.deadlineIdx < 3) return { error: 'TOO_EARLY' };
      r.curseShield += 1; return { text: `666 차단 1회 부여 (방어막 ${r.curseShield})` };
    }
    if (ch.id === 'hand_crank') {
      const target = this.chargeRandomButton(1, 'hand_crank');
      return { text: target ? `${CHARM[target].name} 충전 +1` : '다른 버튼 유물이 없다' };
    }
    if (ch.id === 'angel_hand') {
      // v2.4 (P0 #4): S형 2연 3종(HOR-S/VER-S/DIAG-S)을 1종씩 영구 개방 (최대 3종)
      // v2.5.3 (P2-13): 3종 해금 후 4회차+ 발동은 MAX 오류로 막지 않고 — 효과 없이 발동 연출만 (충전 소모·버튼 연출 유지)
      const left = S2_IDS.filter((t) => !(r.s2Unlocked || []).includes(t));
      if (!left.length) return { text: '2칸 패턴 3종 모두 개방됨 — 표시만 (추가 효과 없음)' };
      const pick = left[Math.floor(this.rand() * left.length)];
      r.s2Unlocked = (r.s2Unlocked || []).concat(pick);
      const nm = pick === 'hs' ? 'HOR-S 가로 2연' : pick === 'vs' ? 'VER-S 세로 2연' : 'DIAG-S 대각 2연';
      return { text: `2칸 패턴 ${nm} 영구 개방 (${r.s2Unlocked.length}/3)` };
    }
    // v2.5.2 신규 버튼 유물 4종
    if (ch.id === 'yellow_paint') {
      r.paintYellowRound = (r.paintYellowRound || 0) + 1;
      return { text: '이번 라운드까지 노란 심볼(레몬·종·금고·7) 패턴 1회 추가 발동' };
    }
    if (ch.id === 'blue_paint') {
      r.paintBlueRound = (r.paintBlueRound || 0) + 1;
      return { text: '이번 라운드까지 노랗지 않은 심볼(체리·클로버·다이아) 패턴 1회 추가 발동' };
    }
    if (ch.id === 'flip_cross') {
      if (r.crossDown) {
        r.crossDown = false; r.crossBonus = (r.crossBonus || 0) + 1;
        return { text: `십자가 앞면 — 패턴 배수 +1 영구 성장 (현재 +${r.crossBonus})` };
      }
      r.crossDown = true;
      return { text: '십자가 뒷면 — 뒤집힌 동안 666 확률 +3%p' };
    }
    if (ch.id === 'possessed_phone') {
      if (r.deadlineIdx < 3) return { error: 'TOO_EARLY' };
      r.sixPending = (r.sixPending || 0) + 1;
      return { text: `다음 스핀 666 확정 적립 (적립 ${r.sixPending})` };
    }
    if (ch.id === 'brass_lockring') {
      r.autoTriggerNext = true; r.lockringUses = (r.lockringUses || 0) + 1;
      let text = '다음 스핀 · 무작위 확률 유물 전부 발동 시도'; let discarded = false;
      if (r.lockringUses >= 5 && this.rand() < 0.10) { this.discardCharm('brass_lockring'); discarded = true; text += ' · 10% 폐기 발생'; }
      return { text, discarded };
    }
    return { error: 'UNKNOWN' };
  }

  useButtonCharm(idx) {
    const r = this.run;
    if (!r || r.phase !== 'playing') return { error: 'PHASE' };
    const ch = r.charms[idx];
    if (!ch) return { error: 'NONE' };
    const def = CHARM[ch.id];
    if (!isButtonCharm(def)) return { error: 'NOT_BUTTON' };
    const need = Math.max(1, r.chargeCost || 1);
    if ((ch.charge || 0) < need) return { error: 'NO_CHARGE' };
    const times = 1 + (this.has('red_big_button') ? 1 : 0) + (r.card === 'M20' ? 1 : 0);
    const texts = []; let discarded = false;
    for (let t = 0; t < times; t++) {
      const eff = this._buttonEffect(ch);
      if (eff.error) { if (t === 0) return eff; break; }
      texts.push(eff.text);
      if (eff.discarded) { discarded = true; break; }
    }
    // v2.4 (P1 #14): 발동 시 충전 전부 소모 (성스러운 심장 50% 미소모)
    const alive = r.charms.find((c) => c === ch) || r.charms.find((c) => c.id === ch.id) || null;
    if (alive) {
      const keep = this.has('sacred_heart') && this.rand() < 0.5 * (this.has('lucky_nail') ? 2 : 1);
      if (keep) texts.push('성스러운 심장 · 충전 미소모!');
      else alive.charge = 0;
    }
    return { ok: true, id: ch.id, name: def.name, emoji: def.emoji, text: texts.join(' · '), discarded };
  }
}
