// ─────────────────────────────────────────────────────────────────────────────
// DEBT PIT v1.0 — game engine (pure logic, no DOM)
// ─────────────────────────────────────────────────────────────────────────────
import {
  SYMBOLS, SYMBOL_IDS, SYMB, PATTERNS, PATTERN, PATTERN_IDS, LUCK_SHAPES, CHARMS, CHARM,
  CALLS, CALL_BY_ID, CALL_META, RARITY, LS,
  DEADLINES, ROUNDS_PER_DEADLINE, SPINS_MOST, SPINS_FEWER, BASE_SLOTS, BASE_INTEREST,
  CURSE_FROM, CURSE_BASE, CURSE_CAP, spinCostFor, deadlineDebt, restockBaseFor,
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
    v: 1, bestDeadline: 0, bestSingleSpin: 0, bestAssets: 0, runs: 0, escapes: 0,
    endlessBest: 0, totalSpins: 0, totalCurse: 0, charmsSeen: {}, updatedAt: 0,
  };
}

export function normalizeRun(saved) {
  const base = freshRun();
  if (!saved || typeof saved !== 'object') return base;
  const out = Object.assign(base, saved);
  out.symVal = Object.assign({}, base.symVal, saved.symVal || {});
  out.symWeightBonus = Object.assign({}, base.symWeightBonus, saved.symWeightBonus || {});
  out.patVal = Object.assign({}, base.patVal, saved.patVal || {});
  if (!Array.isArray(out.charms)) out.charms = [];
  if (!Array.isArray(out.shopOffers)) out.shopOffers = [];
  if (!Array.isArray(out.callOptions)) out.callOptions = [];
  if (!Array.isArray(out.giltBrushSymbols)) out.giltBrushSymbols = [];
  return out;
}

function freshRun() {
  const symVal = {};
  for (const s of SYMBOLS) symVal[s.id] = s.base;
  const symWeightBonus = {};
  for (const s of SYMBOLS) symWeightBonus[s.id] = 0;
  const patVal = {};
  for (const p of PATTERNS) patVal[p.id] = p.val;
  return {
    v: 1, createdAt: Date.now(),
    deadlineIdx: 1, deadlineReached: 1, debt: deadlineDebt(1), debtMod: 1, clearedDeadlines: 0,
    round: 1, roundsTotal: ROUNDS_PER_DEADLINE, phase: 'roundChoice',
    roundMode: null, roundTickets: 0, spinsLeft: 0, freeSpinUsed: false, freeSpinActive: false, roundSpinIndex: 0,
    coins: 13, atm: 0, tickets: 2, interestRate: BASE_INTEREST,
    charms: [], slots: BASE_SLOTS,
    symVal, symWeightBonus, symMult: 1, symMultBonus: 0,
    patVal, patMult: 1, roundPatAdd: 0, roundPatDouble: 1, deadlinePatBonus: 0,
    contractSpins: 0, pendingLuck: 0, pendingBonusSpins: 0,
    retriggerAll: 0, curseChanceMult: 1, curseChanceAdd: 0, curseShield: 0,
    freeRestocks: 0, restockPaidCount: 0, shopOffers: [],
    blankStreak: 0, spinNum: 0, ilsOffset: Math.floor(Math.random() * 5), olsNext: null,
    lastSpinBlank: false, smallStarPending: false,
    lastRoundHad666: false, roundHas666: false, curseCount: 0,
    redRejected: 0, acceptedRed: false, sacredMode: false, whiteSeen: false,
    roundEarned: 0, totalEarned: 0, bestSpin: 0, maxAssets: 13,
    giltBrushSymbols: [], clockUses: 0, triggersThisRound: 0, triggersThisSpin: 0,
    dustUses: 0, chiliUses: 0,
    pendingCall: null, callForDeadline: 0, callOptions: [],
    alive: true,
  };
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
      // 성역 모드: 상위 패턴이 없는 심볼에 한해 S형 2연 (가로 → 세로 → 대각, ×0.5) 이 붙는다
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
    // a smaller pattern swallowed by a bigger pattern of the same symbol does not fire (JACKPOT is the exception)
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
    if (!this.records.charmsSeen) this.records.charmsSeen = {};
    this.run = null;
    this.force = null; // QA / debug override, never saved
  }

  rand() { return Math.random(); }

  has(id) { return !!this.run && this.run.charms.some((c) => c.id === id); }
  charm(id) { return this.run ? this.run.charms.find((c) => c.id === id) : null; }

  chargeAll(n) {
    if (!this.run) return;
    for (const c of this.run.charms) {
      if (CHARM[c.id] && CHARM[c.id].type === 'button') c.charge = Math.min(1, (c.charge || 0) + n);
    }
  }

  discardCharm(id) {
    const r = this.run;
    if (!r) return false;
    const i = r.charms.findIndex((c) => c.id === id);
    if (i < 0) return false;
    r.charms.splice(i, 1);
    if (id !== 'brass_scrub' && this.has('brass_scrub')) {
      for (const s of SYMBOL_IDS) r.symVal[s] += 1;
    }
    return true;
  }

  syncRecords() {
    const r = this.run;
    if (!r) return;
    const rec = this.records;
    rec.bestDeadline = Math.max(rec.bestDeadline || 0, r.deadlineReached || 1);
    rec.bestSingleSpin = Math.max(rec.bestSingleSpin || 0, r.bestSpin || 0);
    rec.bestAssets = Math.max(rec.bestAssets || 0, r.coins + r.atm, r.maxAssets || 0);
    rec.endlessBest = Math.max(rec.endlessBest || 0, r.deadlineIdx > DEADLINES.length ? r.deadlineIdx : 0);
    rec.totalCurse = r.curseCount || 0;
    rec.updatedAt = Date.now();
  }

  trackAssets() {
    const r = this.run;
    if (!r) return;
    r.maxAssets = Math.max(r.maxAssets || 0, r.coins + r.atm);
    this.records.bestAssets = Math.max(this.records.bestAssets || 0, r.coins + r.atm);
  }

  newRun() {
    this.run = freshRun();
    this.force = null;
    this.records.runs = (this.records.runs || 0) + 1;
    this.records.bestDeadline = Math.max(this.records.bestDeadline || 0, 1);
    this.refreshShop(true);
    return this.run;
  }

  loadRun(saved) {
    this.run = normalizeRun(saved);
    if (!this.run.shopOffers.length) this.refreshShop(true);
    return this.run;
  }

  // ── weights ────────────────────────────────────────────────────────────────
  weights() {
    const r = this.run;
    const w = {};
    for (const s of SYMBOLS) w[s.id] = s.weight + (r.symWeightBonus[s.id] || 0);
    // sticky label: highest-probability symbol(s) +1 (= weight +0.8)
    if (this.has('sticky_label')) {
      let mw = -1;
      let ids = [];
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
    return w;
  }

  // ── round start ────────────────────────────────────────────────────────────
  startRound(mode) {
    const r = this.run;
    if (!r || r.phase !== 'roundChoice') return { error: 'PHASE' };
    const cost = spinCostFor(r.deadlineIdx);
    let base; let tickets; let free = false; let m = mode;
    if (m === 'free') {
      if (r.coins >= cost) return { error: 'NOT_NEEDED' };
      base = 1; tickets = 1; free = true;
    } else if (m === 'fewer') {
      if (r.coins < cost) return { error: 'NO_COINS', cost };
      base = SPINS_FEWER; tickets = 2;
    } else {
      if (r.coins < cost) return { error: 'NO_COINS', cost };
      m = 'most'; base = SPINS_MOST; tickets = 1;
    }
    const spins = base + (this.has('spare_lever') ? 2 : 0) + (r.contractSpins || 0);
    r.roundMode = m; r.roundTickets = tickets; r.freeSpinActive = free; r.freeSpinUsed = free;
    r.spinsLeft = spins; r.roundSpinIndex = 0; r.phase = 'playing';
    return { ok: true, spins, mode: m, tickets, cost };
  }

  useFreeSpin() {
    const r = this.run;
    if (!r || r.phase !== 'playing') return { error: 'PHASE' };
    const cost = spinCostFor(r.deadlineIdx);
    if (r.freeSpinUsed) return { error: 'USED' };
    if (r.coins >= cost) return { error: 'NOT_NEEDED' };
    r.freeSpinUsed = true; r.freeSpinActive = true; r.spinsLeft = 1;
    r.roundTickets = Math.max(r.roundTickets || 0, 1);
    return { ok: true };
  }

  // ── spin ───────────────────────────────────────────────────────────────────
  spin() {
    const r = this.run;
    if (!r || r.phase !== 'playing') return { error: 'PHASE' };
    if (r.spinsLeft <= 0) return { error: 'NO_SPINS' };
    const isFree = !!r.freeSpinActive;
    const cost = isFree ? 0 : spinCostFor(r.deadlineIdx);
    if (!isFree && r.coins < cost) return { error: 'NO_COINS', cost };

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
    if (r.pendingLuck > 0) { luck += r.pendingLuck; luckLog.push({ k: '저장된 Luck', v: r.pendingLuck }); r.pendingLuck = 0; }
    if (this.has('last_tram_bell') && r.spinsLeft === 0) { luck += 7; luckLog.push({ k: '막차 종', v: 7 }); trig('last_tram_bell', '라운드 마지막 스핀 Luck +7'); }
    if (this.has('lucky_wire') && spinNum % 7 === 0) { luck += 7; luckLog.push({ k: '행운의 철사', v: 7 }); trig('lucky_wire', '7스핀 주기 · Luck +7'); }
    if (this.has('dust_pepper') && rand() < 0.20 * randMul) {
      luck += 5; luckLog.push({ k: '후추통', v: 5 }); r.dustUses += 1; trig('dust_pepper', 'Luck +5');
      if (r.dustUses >= 12) this.discardCharm('dust_pepper');
    }
    if (this.has('chili_tin') && rand() < 0.15 * randMul) {
      luck += 7; luckLog.push({ k: '고춧가루', v: 7 }); r.chiliUses += 1; trig('chili_tin', 'Luck +7');
      if (r.chiliUses >= 9) this.discardCharm('chili_tin');
    }

    if (!this.has('black_curtain')) {
      if (r.deadlineIdx === 1) {
        // ILS — initial luck spins (deadline 1 only)
        const mod = 4 + Math.floor(spinNum / 6);
        if (spinNum !== 1 && (spinNum + r.ilsOffset + 1) % mod === 0) {
          const v = 4 + Math.floor(rand() * 5);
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
      // Pity — 4 consecutive blanks → +5, then +6, +7 …
      if (r.blankStreak >= 4) {
        const v = 5 + (r.blankStreak - 4);
        luck += v; luckLog.push({ k: '천장(연속 꽝)', v }); spark = true;
        trig(null, `천장 발동 · Luck +${v}`);
      }
    }
    // small base luck bonus 1..7
    if (luck >= 1 && luck <= 4) { if (rand() < 0.5) luck += rand() < 0.5 ? 1 : 2; }
    else if (luck >= 5 && luck <= 6) { if (rand() < 0.25) luck += 1; }
    else if (luck === 7) { if (rand() < 1 / 6) luck += 1; }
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

    // ── 3) Curse (red 6) — rolled after everything, ignores Luck ──────────────
    let curseChance = 0;
    if (r.deadlineIdx >= CURSE_FROM) curseChance = Math.min(CURSE_CAP, CURSE_BASE * r.curseChanceMult + r.curseChanceAdd);
    let curseRolled = curseChance > 0 && rand() < curseChance / 100;
    if (f.curse === true) curseRolled = true;
    if (f.curse === false) curseRolled = false;

    let curse = null; let curseCells = null; let sacred999 = false; let negated = false; let negateBy = null; let saw6 = false;
    if (curseRolled) {
      saw6 = true;
      if (r.curseShield > 0) { r.curseShield -= 1; negated = true; negateBy = '저주 방어막'; }
      else if (this.has('cracked_cross')) {
        negated = true; negateBy = '금 간 십자가'; trig('cracked_cross', '666 저주 무효화');
        if (rand() < 0.5) this.discardCharm('cracked_cross');
      } else if (this.has('bell_talisman') && rand() < 0.35 * randMul) {
        negated = true; negateBy = '방울 부적'; trig('bell_talisman', '666 저주 무효화');
      }
      if (!negated && r.sacredMode) sacred999 = true;
      if (!negated && !sacred999) {
        r.curseCount += 1; r.roundHas666 = true;
        const pl = PATTERN.line3.placements[Math.floor(rand() * PATTERN.line3.placements.length)];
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
      // "6이 나오면" triggers (even if blocked / flipped)
      if (this.has('ram_horn')) { r.pendingLuck += 10; trig('ram_horn', '6 목격 · 다음 스핀 Luck +10'); }
      if (this.has('goat_altar')) { r.patVal.mtn *= 2; r.patVal.valley *= 2; trig('goat_altar', '6 목격 · 산·골 패턴값 영구 ×2'); }
      if (this.has('bone_ring')) { r.freeRestocks += 3; trig('bone_ring', '6 목격 · 상점 무료 리롤 +3'); }
    }
    const curseBlocked = !!curse;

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
      if (r.retriggerAll > 0) {
        const base = hits.slice();
        for (let k = 0; k < r.retriggerAll; k++) for (const h of base) hits.push({ ...h, retrig: true });
      }
    }

    // ── 5) Scoring ───────────────────────────────────────────────────────────
    let total = 0; let hitList = []; let comboMult = 1; let bonus = 0; let scored = false;
    let symMultEff = 0; let patMultEff = 0; let estInt = 0;
    let sacredBonus = 0;

    if (scored !== true && sacred999) {
      // 999 flip: double everything earned this round so far
      sacredBonus = r.roundEarned;
      r.roundEarned += sacredBonus; r.coins += sacredBonus; r.totalEarned += sacredBonus;
      trig(null, `999 성역 변환 · 이번 라운드 수익 2배 (+${fmtNum(sacredBonus)})`);
    }

    if (!curseBlocked && hits.length > 0) {
      estInt = Math.floor(r.atm * Math.max(0, r.interestRate) / 100);
      symMultEff = r.symMult
        + (this.has('punch_card') ? Math.floor(r.tickets / 5) : 0)
        + (this.has('holey_wallet') ? Math.floor(r.coins / 15) : 0)
        + (r.symMultBonus || 0);
      patMultEff = r.patMult + (this.has('pit_heart') ? r.deadlinePatBonus : 0);
      const raw = hits.map((h) => {
        const pv = (r.patVal[h.id] + r.roundPatAdd) * r.roundPatDouble;
        const sv = r.symVal[h.symbol] * symMultEff;
        return { ...h, pv, sv, size: h.cells.length, base: Math.max(0, Math.round(sv * pv * patMultEff)) };
      });
      raw.sort((a, b) => b.base - a.base);
      hitList = raw.map((h, i) => {
        let mult = 1;
        if (this.has('double_ledger') && i >= 1) mult *= 2;
        return { ...h, score: Math.round(h.base * mult), doubleLedger: mult > 1 };
      });
      total = hitList.reduce((s, h) => s + h.score, 0);
      if (this.has('triple_crown') && hitList.length >= 3) { comboMult *= 2.5; trig('triple_crown', '한 스핀 3패턴 이상 · 최종 점수 ×2.5'); }
      if (this.has('seven_amulet') && hitList.some((h) => h.symbol === 'seven')) { comboMult *= 4; trig('seven_amulet', '7 포함 · 최종 점수 ×4'); }
      total = Math.floor(total * comboMult);
      scored = total > 0;
    }

    if (scored) {
      r.roundEarned += total; r.coins += total; r.totalEarned += total;
      if (total > r.bestSpin) r.bestSpin = total;
      const maxSize = Math.max(...hitList.map((h) => h.size));
      const nHits = hitList.length;
      if (this.has('coin_counter') && maxSize >= 4) { r.symVal.diamond += 1; r.symVal.vault += 1; trig('coin_counter', '4칸 이상 패턴 · 다이아·금고 기본값 +1 영구'); }
      if (this.has('torn_binder') && nHits >= 3) { r.symVal.cherry += 1; r.symVal.lemon += 1; trig('torn_binder', '3패턴 이상 · 체리·레몬 기본값 +1 영구'); }
      if (this.has('pattern_poster') && maxSize >= 4) { r.roundPatAdd += 1; trig('pattern_poster', '4칸 이상 패턴 · 이번 라운드 모든 패턴값 +1'); }
      if (this.has('blank_canvas') && maxSize >= 5) { r.roundPatDouble *= 2; trig('blank_canvas', '5칸 이상 패턴 · 이번 라운드 모든 패턴값 ×2'); }
      if (this.has('glass_eyeball') && nHits === 1 && hitList[0].id === 'eye') {
        for (const id of PATTERN_IDS) r.patVal[id] *= 2;
        trig('glass_eyeball', 'EYE 단독 · 모든 패턴값 영구 ×2');
      }
      if (this.has('iron_star') && nHits >= 5) { r.symMult += 1; trig('iron_star', '5패턴 이상 · 심볼 배수 +1 추가(영구)'); }
      if (this.has('drip_tap') && nHits >= 3 && estInt > 0) { bonus += estInt; trig('drip_tap', `3패턴 이상 · 이자 보너스 +${fmtNum(estInt)}`); }
      if (this.has('drip_pipe') && maxSize >= 7 && estInt > 0) { bonus += estInt * 2; trig('drip_pipe', `7칸 이상 패턴 · 이자 ×2 보너스 +${fmtNum(estInt * 2)}`); }
      if (this.has('bond_coupon') && estInt > 0) { bonus += estInt * nHits; trig('bond_coupon', `이자 채권 · +${fmtNum(estInt * nHits)}`); }
      for (const h of hitList) if (!r.giltBrushSymbols.includes(h.symbol)) r.giltBrushSymbols.push(h.symbol);
      r.blankStreak = 0; r.lastSpinBlank = false; r.smallStarPending = false;
    } else if (!curseBlocked) {
      r.blankStreak += 1; r.lastSpinBlank = true;
      if (r.blankStreak === 3 && this.has('cheese_crumb')) {
        for (const s of SYMBOL_IDS) r.symVal[s] += 1;
        trig('cheese_crumb', '꽝 3연속 · 모든 심볼 기본값 +1 영구');
      }
      if (r.blankStreak === 3 && this.has('train_whistle')) {
        for (const id of PATTERN_IDS) r.patVal[id] += 1;
        trig('train_whistle', '꽝 3연속 · 모든 패턴값 +1 영구');
      }
      if (r.blankStreak > 0 && r.blankStreak % 2 === 0 && this.has('potato_clock')) {
        this.chargeAll(1); trig('potato_clock', '꽝 2연속 · 버튼 유물 전부 +1 충전');
      }
      if (this.has('small_star')) r.smallStarPending = true;
    }

    if (bonus > 0) { r.coins += bonus; r.roundEarned += bonus; r.totalEarned += bonus; }
    if (this.has('bent_pass') && rand() < 0.10 * randMul) {
      r.spinsLeft += 1; r.pendingLuck += 4;
      trig('bent_pass', '스핀 +1 · 다음 스핀 Luck +4');
    }
    if (r.pendingBonusSpins > 0) {
      r.spinsLeft += r.pendingBonusSpins;
      trig(null, `예약된 스핀 +${r.pendingBonusSpins}`);
      r.pendingBonusSpins = 0;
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
      curse, curseCells, sacred999, negated, negateBy, saw6, curseRolled,
      triggers, blank: !scored && !curseBlocked, curseBlocked, forcedShape,
      spinsLeft: r.spinsLeft, spinNum, isFree,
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
    const ticket = Math.max(0, r.roundTickets || (r.roundMode === 'fewer' ? 2 : 1));
    r.tickets += ticket;
    const rate = Math.max(0, r.interestRate);
    const interest = Math.floor(r.atm * rate / 100);
    r.atm += interest;
    if (this.has('gran_pouch')) {
      r.interestRate -= 3;
      if (r.interestRate <= 0) { this.discardCharm('gran_pouch'); trig('gran_pouch', '이자율 -3%p · 0 이하가 되어 폐기'); }
      else trig('gran_pouch', '이자율 -3%p');
    }
    this.chargeAll(99);
    if (this.has('bike_dynamo') && this.rand() < 0.40 * (this.has('lucky_nail') ? 2 : 1)) {
      this.chargeAll(1); trig('bike_dynamo', '버튼 유물 전부 +1 충전');
    }
    if (this.has('free_restock_die')) { r.freeRestocks += 1; trig('free_restock_die', '상점 무료 리롤 +1'); }

    // round-scoped reset
    r.lastRoundHad666 = r.roundHas666; r.roundHas666 = false;
    r.roundEarned = 0; r.roundPatAdd = 0; r.roundPatDouble = 1; r.giltBrushSymbols = []; r.roundSpinIndex = 0;
    r.roundMode = null; r.roundTickets = 0; r.freeSpinActive = false; r.spinsLeft = 0;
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
    if (this.has('rusty_anchor')) {
      this.discardCharm('rusty_anchor');
      r.roundsTotal += 2;
      r.round = r.roundsTotal - 1;
      r.phase = 'roundChoice';
      triggers.push({ charm: 'rusty_anchor', name: '녹슨 닻', emoji: '⚓', text: '해치를 붙잡았다 · 라운드 +2 후 폐기' });
      return { type: 'anchor', roundsTotal: r.roundsTotal, triggers };
    }
    r.phase = 'gameover';
    r.alive = false;
    this.syncRecords();
    return { type: 'gameover', triggers };
  }

  clearDeadline(skipped = 0, triggers = []) {
    const r = this.run;
    const trig = (charmId, text) => {
      const c = charmId ? CHARM[charmId] : null;
      triggers.push({ charm: charmId, name: c ? c.name : '', emoji: c ? c.emoji : '✦', text });
    };
    const paid = r.debt;
    const payAtm = Math.min(r.atm, r.debt);
    r.atm -= payAtm;
    const rem = r.debt - payAtm;
    r.coins = Math.max(0, r.coins - rem);
    let ticketsBonus = 0;
    if (skipped > 0) { ticketsBonus = skipped * 4; r.tickets += ticketsBonus; }
    if (this.has('tip_jar') && r.tickets >= r.deadlineIdx) {
      const add = Math.floor(r.tickets / r.deadlineIdx);
      r.tickets += add; trig('tip_jar', `티켓 +${add}`);
    }
    const nextIdx = r.deadlineIdx + 1;
    const coinBonus = 3 * spinCostFor(nextIdx);
    r.coins += coinBonus;
    r.clearedDeadlines = (r.clearedDeadlines || 0) + 1;
    this.records.bestDeadline = Math.max(this.records.bestDeadline || 0, r.deadlineIdx);
    this.trackAssets();
    const out = { type: 'deadlineClear', paid, skipped, ticketsBonus, coinBonus, triggers };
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
    if (!r || r.phase !== 'playing') return { error: 'PHASE' };
    if (r.coins + r.atm < r.debt) return { error: 'SHORT' };
    const skipped = Math.max(0, r.roundsTotal - r.round);
    const out = this.clearDeadline(skipped);
    out.type = 'deadlineClearEarly';
    return out;
  }

  // ── phone calls ────────────────────────────────────────────────────────────
  prepareCall(nextIdx) {
    const r = this.run;
    const redTurn = nextIdx === 3 || nextIdx === 7 || !!r.lastRoundHad666;
    let tone = 'normal';
    if (redTurn) tone = (r.redRejected >= 3 && !r.acceptedRed && !r.whiteSeen) ? 'white' : 'red';
    r.pendingCall = tone;
    r.callForDeadline = nextIdx;
    const pool = CALLS[tone].slice();
    const n = tone === 'red' ? 3 : Math.min(pool.length, 3 + (this.has('pocket_notebook') ? 1 : 0));
    const picked = [];
    while (picked.length < n && pool.length) picked.push(pool.splice(Math.floor(this.rand() * pool.length), 1)[0]);
    r.callOptions = picked.map((c) => c.id);
    r.phase = 'phone';
    return tone;
  }

  chooseCall(id) {
    const r = this.run;
    if (!r || r.phase !== 'phone') return { error: 'PHASE' };
    if (!r.callOptions.includes(id)) return { error: 'BAD_OPTION' };
    const tone = r.pendingCall;
    const applied = this.applyCall(id);
    if (tone === 'red') r.acceptedRed = true;
    if (tone === 'white') { r.sacredMode = true; r.whiteSeen = true; }
    r.pendingCall = null; r.callOptions = [];
    const adv = this.advanceDeadline();
    return Object.assign({ type: 'callChosen', tone, applied }, adv);
  }

  declineCall() {
    const r = this.run;
    if (!r || r.phase !== 'phone' || r.pendingCall !== 'red') return { error: 'PHASE' };
    r.redRejected += 1;
    r.pendingCall = null; r.callOptions = [];
    const adv = this.advanceDeadline();
    return Object.assign({ type: 'callDeclined', redRejected: r.redRejected }, adv);
  }

  applyCall(id) {
    const r = this.run;
    let text = '';
    switch (id) {
      case 'n_ticket5': r.tickets += 5; text = '티켓 +5'; break;
      case 'n_spin1': r.contractSpins += 1; text = '매 라운드 스핀 +1 (영구)'; break;
      case 'n_slot1': r.slots += 1; text = '유물 슬롯 +1'; break;
      case 'n_fruit': r.symVal.cherry += 2; r.symVal.lemon += 2; text = '체리·레몬 기본값 +2'; break;
      case 'n_gem': r.symVal.diamond += 2; r.symVal.vault += 2; text = '다이아·금고 기본값 +2'; break;
      case 'n_seven': r.symVal.seven += 3; text = '7 기본값 +3'; break;
      case 'n_weight7': r.symWeightBonus.seven += 0.8; text = '7 등장 확률 +1'; break;
      case 'n_pattern1': for (const pid of PATTERN_IDS) r.patVal[pid] += 1; text = '모든 패턴값 +1'; break;
      case 'n_symmult1': r.symMult += 1; text = '심볼 배수 +1'; break;
      case 'n_interest': r.interestRate += 4; text = '이자율 +4%p'; break;
      case 'n_shield': r.curseShield += 1; text = '저주 방어 충전 +1'; break;
      case 'r_coin2': r.coins *= 2; r.tickets = 0; text = '보유 코인 ×2 · 티켓 0'; break;
      case 'r_ticket2': r.tickets *= 2; r.coins = 0; text = '보유 티켓 ×2 · 코인 0'; break;
      case 'r_curse': r.curseChanceMult *= 2; r.patMult += 3; text = '저주 확률 ×2 · 패턴 배수 +3'; break;
      case 'r_slot2': r.slots += 2; r.interestRate -= 3; text = '유물 슬롯 +2 · 이자율 -3%p'; break;
      case 'r_debt': r.debtMod = 0.8; r.tickets = Math.floor(r.tickets / 2); text = '다음 데드라인 빚 -20% · 티켓 절반'; break;
      case 'r_sym3': r.symMult += 3; r.curseChanceAdd += 1; text = '심볼 배수 +3 · 저주 확률 +1%p'; break;
      case 'w_sym3': r.symMult += 3; text = '심볼 배수 +3'; break;
      case 'w_retrigger': r.retriggerAll += 1; text = '모든 패턴 1회 추가 발동 (영구)'; break;
      case 'w_pat1': r.patMult += 1; text = '패턴 배수 +1'; break;
      case 'w_slot1': r.slots += 1; text = '유물 슬롯 +1'; break;
      case 'w_interest': r.interestRate += 5; text = '이자율 +5%p'; break;
      default: text = '';
    }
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
    r.roundPatAdd = 0; r.roundPatDouble = 1; r.roundEarned = 0; r.deadlinePatBonus = 0; r.restockPaidCount = 0; r.giltBrushSymbols = [];
    r.lastRoundHad666 = false; r.roundHas666 = false;
    r.phase = 'roundChoice';
    if (next >= 2 && r.olsNext === null) r.olsNext = r.spinNum + 1 + Math.floor(this.rand() * 5);
    this.records.bestDeadline = Math.max(this.records.bestDeadline || 0, next);
    this.records.endlessBest = Math.max(this.records.endlessBest || 0, next > DEADLINES.length ? next : 0);
    this.refreshShop(true);
    return { type: 'advance', deadlineIdx: next, debt: r.debt };
  }

  continueEndless() {
    const r = this.run;
    if (!r || r.phase !== 'ending') return { error: 'PHASE' };
    return this.advanceDeadline(r.deadlineIdx + 1);
  }

  // ── banks ──────────────────────────────────────────────────────────────────
  deposit(amount) {
    const r = this.run;
    if (!r) return 0;
    const a = Math.max(0, Math.min(Math.floor(Number(amount) || 0), r.coins));
    if (!a) return 0;
    r.coins -= a; r.atm += a; this.trackAssets();
    return a;
  }

  withdraw(amount) {
    const r = this.run;
    if (!r) return 0;
    const a = Math.max(0, Math.min(Math.floor(Number(amount) || 0), r.atm));
    if (!a) return 0;
    r.atm -= a; r.coins += a;
    return a;
  }

  depositPct(p) { const r = this.run; return this.deposit(Math.floor((r ? r.coins : 0) * p)); }
  withdrawPct(p) { const r = this.run; return this.withdraw(Math.floor((r ? r.atm : 0) * p)); }

  // ── shop ───────────────────────────────────────────────────────────────────
  restockCost() {
    const r = this.run;
    let c = restockBaseFor(r.deadlineIdx, r.debt);
    for (let i = 0; i < (r.restockPaidCount || 0); i++) c += Math.max(1, Math.floor(c / 5));
    return c;
  }

  refreshShop(free = false) {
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
    const pool = CHARMS.filter((c) => !owned.has(c.id));
    const offers = [];
    while (offers.length < 4 && pool.length) {
      const total = pool.reduce((s, c) => s + RARITY[c.rarity].weight, 0);
      let roll = this.rand() * total;
      let pick = pool[0];
      for (const c of pool) { roll -= RARITY[c.rarity].weight; if (roll <= 0) { pick = c; break; } }
      pool.splice(pool.indexOf(pick), 1);
      const price = Math.max(0, pick.price - (this.has('loyal_stamp') ? 1 : 0));
      offers.push({ id: pick.id, price, sold: false });
    }
    r.shopOffers = offers;
    return { ok: true, offers };
  }

  buyCharm(idx) {
    const r = this.run;
    const off = r && r.shopOffers ? r.shopOffers[idx] : null;
    if (!off || off.sold) return { error: 'SOLD' };
    if (r.tickets < off.price) return { error: 'NO_TICKETS', price: off.price };
    const c = CHARM[off.id];
    if (!c) return { error: 'BAD_OFFER' };
    if (c.type !== 'instant' && r.charms.length >= r.slots) return { error: 'NO_SLOT' };
    const price = off.price;
    r.tickets -= price;
    off.sold = true;
    const triggers = [];
    const trig = (charmId, text) => triggers.push({ charm: charmId, name: CHARM[charmId].name, emoji: CHARM[charmId].emoji, text });
    if (c.type === 'instant') {
      this.applyInstantCharm(off.id, trig);
    } else {
      r.charms.push({ id: off.id, charge: c.type === 'button' ? 1 : 0 });
      this.applyCharmOnAcquire(off.id, trig);
    }
    this.records.charmsSeen[off.id] = true;
    return { ok: true, id: off.id, charm: c, price, triggers };
  }

  // passive bonuses that apply the moment a charm is equipped
  applyCharmOnAcquire(id, trig) {
    const r = this.run;
    if (!r) return;
    const t = trig || (() => {});
    if (id === 'old_deed') { r.slots += 2; t('old_deed', '유물 슬롯 +2'); }
    else if (id === 'old_passbook') { r.interestRate += 5; t('old_passbook', '이자율 +5%p'); }
    else if (id === 'gran_pouch') { r.interestRate += 15; t('gran_pouch', '이자율 +15%p'); }
  }

  applyInstantCharm(id, trig) {
    const r = this.run;
    if (id === 'split_cassette') { r.roundsTotal += 1; trig('split_cassette', '이번 데드라인 라운드 +1'); }
    else if (id === 'gold_lighter') {
      for (const s of SYMBOL_IDS) r.symVal[s] += 1;
      r.freeRestocks += 1;
      trig('gold_lighter', '모든 심볼 기본값 +1 영구 · 상점 무료 리롤');
    } else if (id === 'coupon_scissors') { r.tickets += 4; trig('coupon_scissors', '티켓 +4'); }
    else if (id === 'cardboard_box') { r.slots += 1; trig('cardboard_box', '유물 슬롯 +1'); }
  }

  sellCharm(idx) {
    const r = this.run;
    const ch = r && r.charms[idx];
    if (!ch) return { error: 'NONE' };
    const id = ch.id;
    r.charms.splice(idx, 1);
    r.tickets += 1;
    if (id === 'old_passbook') r.interestRate -= 5;
    const triggers = [{ charm: id, name: CHARM[id].name, emoji: CHARM[id].emoji, text: '폐기 · 티켓 +1' }];
    if (id !== 'brass_scrub' && this.has('brass_scrub')) {
      for (const s of SYMBOL_IDS) r.symVal[s] += 1;
      triggers.push({ charm: 'brass_scrub', name: '황동 수세미', emoji: '🧽', text: '폐기 보상 · 모든 심볼 기본값 +1 영구' });
    }
    return { ok: true, id, triggers };
  }

  useButtonCharm(idx) {
    const r = this.run;
    if (!r || r.phase !== 'playing') return { error: 'PHASE' };
    const ch = r.charms[idx];
    if (!ch) return { error: 'NONE' };
    const def = CHARM[ch.id];
    if (!def || def.type !== 'button') return { error: 'NOT_BUTTON' };
    if ((ch.charge || 0) <= 0) return { error: 'NO_CHARGE' };
    let text = '';
    let discarded = false;
    if (ch.id === 'silver_liner') { r.pendingLuck += 7; r.pendingBonusSpins += 1; text = '다음 스핀 Luck +7 · 그 뒤 스핀 +1'; }
    else if (ch.id === 'drip_candle') { r.pendingLuck += 4; text = '다음 스핀 Luck +4'; }
    else if (ch.id === 'brass_bell') { r.symMult += 1; text = '심볼 배수 +1 (영구)'; }
    else if (ch.id === 'stopped_clock') {
      r.roundsTotal += 1; r.clockUses = (r.clockUses || 0) + 1; text = '이번 데드라인 라운드 +1';
      if (r.clockUses >= 5) { this.discardCharm('stopped_clock'); discarded = true; text += ' · 5회 사용으로 폐기'; }
    } else if (ch.id === 'gilt_brush') {
      if (!r.giltBrushSymbols.length) return { error: 'NO_TARGET' };
      for (const s of r.giltBrushSymbols) r.symVal[s] += 1;
      text = `이번 라운드 득점 심볼(${r.giltBrushSymbols.map((s) => SYMB[s].name).join('·')}) 기본값 +1 영구`;
    } else return { error: 'UNKNOWN' };
    ch.charge = Math.max(0, (ch.charge || 0) - 1);
    return { ok: true, id: ch.id, name: def.name, emoji: def.emoji, text, discarded };
  }
}
