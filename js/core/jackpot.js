// BLUFF CLUB v3.4 — DAILY JACKPOT 777 (3-reel slot) core: symbols, weighted reels, 12-tier paytable, EV.
//  · free spin 1/day (00:00 KST reset) · extra spins cost 10,000 chips (or a free-spin ticket)
//  · 7·7·7 ≈ 0.25% · full paid-spin expected return ≈ 64% (6,398 chips per 10,000)
//  · 5 consecutive losses → ceiling bonus: 1 free-spin ticket

export const SPIN_COST = 10000;
export const LOSS_CEILING = 5;

export const SYMBOLS = [
  { id: 'seven', kr: '7', en: 'SEVEN' },
  { id: 'diamond', kr: '다이아', en: 'DIAMOND' },
  { id: 'skull', kr: '해골', en: 'SKULL' },
  { id: 'bar', kr: 'BAR', en: 'BAR' },
  { id: 'shell', kr: '탄피', en: 'SHELL' },
  { id: 'chip', kr: '칩', en: 'CHIP' },
];
export const SYMBOL_IDS = SYMBOLS.map((s) => s.id);
// weighted reel (identical on all 3 reels, total 2048)
export const REEL_WEIGHTS = [278, 267, 300, 338, 402, 463];
export const WEIGHT_TOTAL = REEL_WEIGHTS.reduce((a, b) => a + b, 0);

export const PAYTABLE = [
  { id: 'triple_seven', kind: 'triple', sym: 'seven', combo: '7 · 7 · 7', en: 'MEGA JACKPOT', kr: '메가 잭팟', chips: 1200000 * 0 + 300000, bonus: 'title:jx_777', bonusText: '한정 칭호 ‘777의 주인’ (최초 1회)', level: 5 },
  { id: 'triple_diamond', kind: 'triple', sym: 'diamond', combo: '다이아 · 다이아 · 다이아', en: 'DIAMOND VAULT', kr: '다이아 볼트', chips: 200000, bonus: 'skin', bonusText: '미보유 랜덤 스킨 교환권 1장 (전부 보유 시 150,000 칩)', level: 4 },
  { id: 'triple_skull', kind: 'triple', sym: 'skull', combo: '해골 · 해골 · 해골', en: 'CURSED TRIPLE', kr: '저주받은 트리플', chips: 120000, bonus: 'title:jx_hunter', bonusText: '한정 칭호 ‘잭팟 사냥꾼’ (최초 1회)', level: 4 },
  { id: 'triple_bar', kind: 'triple', sym: 'bar', combo: 'BAR · BAR · BAR', en: 'GOLD BAR', kr: '골드 바', chips: 75000, bonus: 'ticket:spin:2', bonusText: '무료 스핀 티켓 2장', level: 4 },
  { id: 'triple_shell', kind: 'triple', sym: 'shell', combo: '탄피 · 탄피 · 탄피', en: 'LIVE SHELLS', kr: '라이브 셸', chips: 40000, bonus: 'ticket:discount:1', bonusText: '상점 10% 할인 쿠폰 1장', level: 3 },
  { id: 'triple_chip', kind: 'triple', sym: 'chip', combo: '칩 · 칩 · 칩', en: 'STACKED CHIPS', kr: '스택 칩', chips: 25000, bonus: 'ticket:spin:1', bonusText: '무료 스핀 티켓 1장', level: 3 },
  { id: 'pair_seven', kind: 'pair', sym: 'seven', combo: '7 · 7 · *', en: 'DOUBLE 7', kr: '더블 세븐', chips: 18000, bonus: 'ticket:spin:1', bonusText: '무료 스핀 티켓 1장', level: 2 },
  { id: 'pair_diamond', kind: 'pair', sym: 'diamond', combo: '다이아 · 다이아 · *', en: 'DIAMOND PAIR', kr: '다이아 페어', chips: 15000, bonus: 'ticket:minigame:1', bonusText: '미니게임 무료 패스 1장', level: 2 },
  { id: 'pair_skull', kind: 'pair', sym: 'skull', combo: '해골 · 해골 · *', en: 'SKULL PAIR', kr: '해골 페어', chips: 12000, level: 1 },
  { id: 'pair_bar', kind: 'pair', sym: 'bar', combo: 'BAR · BAR · *', en: 'BAR PAIR', kr: 'BAR 페어', chips: 10000, level: 1 },
  { id: 'pair_shell', kind: 'pair', sym: 'shell', combo: '탄피 · 탄피 · *', en: 'SHELL PAIR', kr: '탄피 페어', chips: 6000, level: 1 },
  { id: 'pair_chip', kind: 'pair', sym: 'chip', combo: '칩 · 칩 · *', en: 'CHIP PAIR', kr: '칩 페어', chips: 4000, level: 1 },
  { id: 'loss', kind: 'loss', sym: null, combo: '서로 다른 3개', en: 'NO MATCH', kr: '꽝', chips: 0, bonus: 'ceiling', bonusText: '5연속 꽝 → 무료 스핀 티켓 1장', level: 0 },
];

export const TIER_BY_ID = PAYTABLE.reduce((m, t) => { m[t.id] = t; return m; }, {});
const TRIPLE = PAYTABLE.filter((t) => t.kind === 'triple').reduce((m, t) => { m[t.sym] = t; return m; }, {});
const PAIR = PAYTABLE.filter((t) => t.kind === 'pair').reduce((m, t) => { m[t.sym] = t; return m; }, {});
export const LOSS_TIER = TIER_BY_ID.loss;

/** Pick one symbol index from the weighted reel using rng() ∈ [0,1). */
export function pickSymbolIndex(rng = Math.random) {
  let r = rng() * WEIGHT_TOTAL;
  for (let i = 0; i < REEL_WEIGHTS.length; i++) {
    r -= REEL_WEIGHTS[i];
    if (r < 0) return i;
  }
  return REEL_WEIGHTS.length - 1;
}

/** Spin 3 reels → array of symbol ids ['seven','bar',...] */
export function spinReels(rng = Math.random) {
  return [pickSymbolIndex(rng), pickSymbolIndex(rng), pickSymbolIndex(rng)].map((i) => SYMBOL_IDS[i]);
}

/** Evaluate 3 reel symbol ids → paytable tier (never null). */
export function evaluateReels(reels) {
  if (!reels || reels.length !== 3) return LOSS_TIER;
  const [a, b, c] = reels;
  if (a === b && b === c) return TRIPLE[a] || LOSS_TIER;
  if (a === b) return PAIR[a] || LOSS_TIER;
  if (a === c) return PAIR[a] || LOSS_TIER;
  if (b === c) return PAIR[b] || LOSS_TIER;
  return LOSS_TIER;
}

/** Exact probability (0..1) of every tier from the reel weights. */
export function tierProbability(tier) {
  const S = SYMBOL_IDS.length;
  const p = REEL_WEIGHTS.map((w) => w / WEIGHT_TOTAL);
  if (tier.kind === 'loss') {
    let win = 0;
    for (let i = 0; i < S; i++) win += p[i] ** 3 + 3 * p[i] ** 2 * (1 - p[i]);
    return Math.max(0, 1 - win);
  }
  const i = SYMBOL_IDS.indexOf(tier.sym);
  if (i < 0) return 0;
  return tier.kind === 'triple' ? p[i] ** 3 : 3 * p[i] ** 2 * (1 - p[i]);
}

export function paytableWithOdds() {
  return PAYTABLE.map((t) => {
    const prob = tierProbability(t);
    return Object.assign({}, t, { prob, probPct: prob * 100 });
  });
}

export function fmtProb(p) {
  if (p <= 0) return '0%';
  const pct = p * 100;
  if (pct >= 1) return `${pct.toFixed(1)}%`;
  if (pct >= 0.1) return `${pct.toFixed(2)}%`;
  return `${pct.toFixed(3)}%`;
}

/** Expected chip return of one 10,000-chip paid spin (≈ 6,398 → 64%). */
export function expectedReturn() {
  let ev = 0;
  for (const t of PAYTABLE) ev += tierProbability(t) * (t.chips || 0);
  return ev;
}

export function evPercent() {
  return (expectedReturn() / SPIN_COST) * 100;
}

/** Apply a tier's bonus to state (tickets / limited titles). Returns { ticketKind, ticketN, title, titleNew, skin } */
export function applyTierBonus(state, tier) {
  const out = { ticketKind: null, ticketN: 0, title: null, titleNew: false, skin: false };
  if (!tier || !tier.bonus) return out;
  if (tier.bonus === 'skin') {
    state.addJackpotTicket('skin', 1);
    out.skin = true;
    return out;
  }
  if (tier.bonus.startsWith('ticket:')) {
    const [, kind, nRaw] = tier.bonus.split(':');
    const n = Math.max(1, Number(nRaw) || 1);
    state.addJackpotTicket(kind, n);
    out.ticketKind = kind; out.ticketN = n;
    return out;
  }
  if (tier.bonus.startsWith('title:')) {
    const id = tier.bonus.split(':')[1];
    try {
      const isNew = state.grantItem('title', id, `JACKPOT 777 한정 칭호 · ${tier.kr}`);
      out.title = id; out.titleNew = !!isNew;
    } catch (_) {}
    return out;
  }
  return out;
}
