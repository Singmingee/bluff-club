// ─────────────────────────────────────────────────────────────────────────────
// DEBT PIT v2.2 — 100% original data definitions
// (standalone sub-game of the bluff-club site · localStorage prefix: debtPit_v1_)
// ─────────────────────────────────────────────────────────────────────────────

export const DP_VERSION = '2.3.0';
export const DP_LABEL = 'v2.3.0';
export const LS = {
  run: 'debtPit_v1_run',
  records: 'debtPit_v1_records',
  muted: 'debtPit_v1_muted',
  help: 'debtPit_v1_helpSeen',
  retro: 'debtPit_v1_retro',
  speed: 'debtPit_v1_speed',
};

// ── Symbols (5×3 grid) ───────────────────────────────────────────────────────
export const SYMBOLS = [
  { id: 'cherry', name: '체리', en: 'CHERRY', base: 2, weight: 1.3, color: '#ff4d5e' },
  { id: 'lemon', name: '레몬', en: 'LEMON', base: 2, weight: 1.3, color: '#ffe14d' },
  { id: 'clover', name: '클로버', en: 'CLOVER', base: 3, weight: 1.0, color: '#4be07a' },
  { id: 'bell', name: '종', en: 'BELL', base: 3, weight: 1.0, color: '#ffc24a' },
  { id: 'diamond', name: '다이아', en: 'DIAMOND', base: 5, weight: 0.8, color: '#6ee7ff' },
  { id: 'vault', name: '금고', en: 'VAULT', base: 5, weight: 0.8, color: '#d5dce8' },
  { id: 'seven', name: '7', en: 'SEVEN', base: 7, weight: 0.5, color: '#ff9a3d' },
];
export const CURSED = { id: 'six', name: '6', en: 'SIX', base: 0, weight: 0, color: '#ff2a3c' };
export const NINE = { id: 'nine', name: '9', en: 'NINE', base: 9, weight: 0, color: '#ffe9a3' };
export const SYMB = Object.fromEntries([...SYMBOLS, CURSED, NINE].map((s) => [s.id, s]));
export const SYMBOL_IDS = SYMBOLS.map((s) => s.id);

// ── Deadlines (target debt) ──────────────────────────────────────────────────
// 75 → 200 → 666 → 2,222 → 12,500 → 33,333 → 66,666 → 200,000 → 1,000,000 → exponential forever
export const DEADLINES = [75, 200, 666, 2222, 12500, 33333, 66666, 200000, 1000000];
export const ENDLESS_FROM = DEADLINES.length + 1; // 10+

export function deadlineDebt(idx) {
  if (idx <= DEADLINES.length) return DEADLINES[Math.max(0, idx - 1)];
  const ol = idx - DEADLINES.length; // 1 at D10
  const scale = Math.pow(ol, Math.max(0, ol - 3));
  const o2 = ol > 7 ? ol + (ol - 7) : ol;
  let v = 1e6 * Math.pow(6 * Math.pow(2, o2 - 1), o2) * scale;
  if (!isFinite(v) || v > 1e300) v = 1e300;
  return Math.round(v);
}

// lever (spin) cost — D1=1 coin · D2=2 · D3=4 · D4=6 · D5=8 · D6=20 …
export function spinCostFor(idx) {
  return Math.max(1, 2 * (idx - 1) * (1 + Math.floor((idx - 1) / 5)));
}
export const ROUNDS_PER_DEADLINE = 3;
export const SPINS_MOST = 7;
export const SPINS_FEWER = 3;
export const BASE_SLOTS = 5;
export const BASE_INTEREST = 7; // % — v2.3 원작 정렬 (7%)
export const CURSE_FROM = 3; // red 6 appears from deadline 3
export const CURSE_BASE = 1.5; // %
export const CURSE_CAP = 30; // %
export const SIX_DOUBLE = 6;   // % 고정 — 66 (더블 식스)
export const SIX_SINGLE = 7.5; // % 고정 — 6 (싱글 식스)
// v2.3 시작 상태 (원작 1:1): 코인 13 · 티켓 2 · D1 빚 75 (ATM 30 선입금 → 남은 빚 45)
export const START_COINS = 13;
export const START_TICKETS = 2;
export const START_ATM = 30;
// ATM 입금 단위 = 현재 빚의 5%
export const DEPOSIT_UNIT = 0.05;
// Death Countdown 구원 창 (ms)
export const COUNTDOWN_MS = 12000;
// D5~D8 클리어 시 서랍 열쇠 드롭 (데드라인 → 서랍 번호)
export const KEY_DROPS = { 5: 1, 6: 2, 7: 3, 8: 4 };
export const MAX_DEBT_SAFE = 1e300;

// v2.3(#41075): 초대형 수는 과학 표기 자동 전환 — 1.19E+013 (참조: ref 잭팟 프레임)
export function fmtBig(n) {
  const v = Number(n) || 0;
  if (Math.abs(v) < 1e9) return Math.round(v).toLocaleString('en-US');
  const exp = Math.floor(Math.log10(Math.abs(v)));
  const m = v / Math.pow(10, exp);
  return `${m.toFixed(4)}E+${String(exp).padStart(3, '0')}`;
}

// restock (coin reroll) base cost per deadline (1..9), D10+ = debt/20
export const RESTOCK_BASE = [3, 6, 20, 69, 300, 1000, 2000, 7000, 43000];
export function restockBaseFor(idx, debt) {
  if (idx <= RESTOCK_BASE.length) return RESTOCK_BASE[idx - 1];
  return Math.max(1, Math.floor(debt / 20));
}

// ── Patterns (5 cols × 3 rows) ───────────────────────────────────────────────
const ix = (r, c) => r * 5 + c;
const rowCells = (r, cs) => cs.map((c) => ix(r, c));
const colCells = (c) => [ix(0, c), ix(1, c), ix(2, c)];
const fromRC = (list) => list.map(([r, c]) => ix(r, c));

const LINE3 = [];
for (let r = 0; r < 3; r++) for (let c = 0; c <= 2; c++) LINE3.push(rowCells(r, [c, c + 1, c + 2]));
for (let c = 0; c < 5; c++) LINE3.push(colCells(c));
for (let c = 0; c <= 2; c++) LINE3.push(fromRC([[0, c], [1, c + 1], [2, c + 2]]));
for (let c = 2; c <= 4; c++) LINE3.push(fromRC([[0, c], [1, c - 1], [2, c - 2]]));

const LINE4 = [];
for (let r = 0; r < 3; r++) for (let c = 0; c <= 1; c++) LINE4.push(rowCells(r, [c, c + 1, c + 2, c + 3]));

const FULL5 = [rowCells(0, [0, 1, 2, 3, 4]), rowCells(1, [0, 1, 2, 3, 4]), rowCells(2, [0, 1, 2, 3, 4])];
const VEE = fromRC([[0, 2], [1, 1], [1, 3], [2, 0], [2, 4]]);
const PEAK = fromRC([[0, 0], [0, 4], [1, 1], [1, 3], [2, 2]]);
const XCROSS = fromRC([[0, 0], [0, 4], [1, 2], [2, 0], [2, 4]]);
const MTN = fromRC([[0, 2], [1, 1], [1, 3], [2, 0], [2, 1], [2, 2], [2, 3], [2, 4]]);
const VALLEY = fromRC([[0, 0], [0, 1], [0, 2], [0, 3], [0, 4], [1, 1], [1, 3], [2, 2]]);
const EYE = fromRC([[0, 1], [0, 2], [0, 3], [1, 0], [1, 1], [1, 3], [1, 4], [2, 1], [2, 2], [2, 3]]);
const ALL15 = Array.from({ length: 15 }, (_, i) => i);

// adjacent 2-cell pairs — HOR-S (horizontal), VER-S (vertical), DIAG-S (diagonal), for the sacred S형 2연 pattern
export const S2 = (() => {
  const out = [];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) out.push([r * 5 + c, r * 5 + c + 1]);
  for (let r = 0; r < 2; r++) for (let c = 0; c < 5; c++) out.push([r * 5 + c, (r + 1) * 5 + c]);
  for (let r = 0; r < 2; r++) for (let c = 0; c < 4; c++) { out.push([r * 5 + c, (r + 1) * 5 + c + 1]); out.push([r * 5 + c + 1, (r + 1) * 5 + c]); }
  return out;
})();
export const PATTERNS = [
  { id: 'line3', name: 'LINE-3', kr: '라인 3', val: 1, placements: LINE3 },
  { id: 'line4', name: 'LINE-4', kr: '라인 4', val: 2, placements: LINE4 },
  { id: 'full5', name: 'FULL-5', kr: '풀라인', val: 3, placements: FULL5 },
  { id: 'vee', name: 'VEE', kr: 'V자', val: 4, placements: [VEE] },
  { id: 'peak', name: 'PEAK', kr: '역V', val: 4, placements: [PEAK] },
  { id: 'x', name: 'X-CROSS', kr: 'X자', val: 6, placements: [XCROSS] },
  { id: 'mtn', name: 'MTN', kr: '산', val: 7, placements: [MTN] },
  { id: 'valley', name: 'VALLEY', kr: '골', val: 7, placements: [VALLEY] },
  { id: 'eye', name: 'EYE', kr: '눈', val: 8, placements: [EYE] },
  { id: 'jackpot', name: 'JACKPOT', kr: '잭팟', val: 10, placements: [ALL15] },
  // S형 2연 (HOR-S · VER-S · DIAG-S · ×0.5) — 상위 패턴이 없는 심볼에만, 성역(백색 전화) 모드에서만 발동
  { id: 's2', name: 'S형 2연', kr: '2연', val: 0.5, placements: S2, sacredOnly: true },
];
export const PATTERN = Object.fromEntries(PATTERNS.map((p) => [p.id, p]));
export const PATTERN_IDS = PATTERNS.map((p) => p.id);

// luck shapes (for forcing `n Luck` matches)
export const LUCK_SHAPES = [
  { id: 'eye', cells: EYE },
  { id: 'mtn', cells: MTN },
  { id: 'valley', cells: VALLEY },
  { id: 'vee', cells: VEE },
  { id: 'peak', cells: PEAK },
  { id: 'x', cells: XCROSS },
  { id: 'full5', cells: FULL5[1] },
  { id: 'line4', cells: LINE4[2] },
  { id: 'line3', cells: LINE3[1] },
];

// ── Rarity ───────────────────────────────────────────────────────────────────
export const RARITY = {
  normal: { label: '일반', cls: 'r-normal', weight: 52, color: '#aab4c0' },
  advanced: { label: '고급', cls: 'r-advanced', weight: 28, color: '#5ee6a8' },
  rare: { label: '희귀', cls: 'r-rare', weight: 14, color: '#b48bff' },
  legend: { label: '전설', cls: 'r-legend', weight: 6, color: '#ffcc5c' },
};

// ── v2.3 상점 7단계 등급 reroll 모델 (원작 §2.8) ──────────────────────────────
// 상점에서 유물을 뽑은 뒤, 그 유물의 내부 등급 확률만큼 "다시 굴림" → 등급이 높을수록 등장이 희귀해진다.
// rt 0 Common(0%) · 1 Uncommon1(10%) · 2 Mildly Rare2(20%) · 3 Rare1(35%) · 4 Very Rare2(50%) · 5 Legendary1(65%) · 6 Ultra Legendary2(80%)
export const REROLL_TIER_PCT = [0, 10, 20, 35, 50, 65, 80];
export const SHOP_REROLL_MAX = 100;

// ── v2.3 심볼 수정자 6종 (원작 §3.4 E) ───────────────────────────────────────
export const MODIFIERS = {
  golden:     { name: '황금',  en: 'GOLDEN',     desc: '득점 시 그 심볼 기본값만큼 영구 성장' },
  token:      { name: '징표',  en: 'TOKEN',      desc: '득점 시 현재 이자의 절반 코인' },
  ticket:     { name: '권표',  en: 'TICKET',     desc: '심볼 1칸당 티켓 +1' },
  repetition: { name: '반복',  en: 'REPETITION', desc: '그 심볼 패턴 1회 재발동' },
  battery:    { name: '축전',  en: 'BATTERY',    desc: '버튼 유물 1개 +1 충전' },
  chain:      { name: '연쇄',  en: 'CHAIN',      desc: '그 패턴값 +패턴 기본값 영구' },
};
export const MODIFIER_IDS = Object.keys(MODIFIERS);

// ── v2.3 각인(Trait) 7종 (원작 §2.8 특성 · 오리지널 명칭) ─────────────────────
export const TRAITS = {
  dream:  { id: 'dream',  name: '큰 꿈',  en: 'BIG DREAM',  desc: '패턴 배수 +1',            price: 3,  pct: 1.0 },
  mania:  { id: 'mania',  name: '광기',   en: 'MANIA',      desc: '심볼 배수 +2',            price: 2,  pct: 1.5 },
  omen:   { id: 'omen',   name: '불길',   en: 'OMEN',       desc: '저주 확률 +0.6%p',        price: -1, pct: 1.5 },
  regular:{ id: 'regular',name: '단골',   en: 'REGULAR',    desc: '데드라인 종료 시 티켓 +3', price: 1,  pct: 2.0 },
  gamble: { id: 'gamble', name: '노름',   en: 'GAMBLE',     desc: '데드라인마다 무료 리롤 +1', price: 1, pct: 2.0 },
  obsess: { id: 'obsess', name: '집념',   en: 'OBSESSION',  desc: '마지막 패턴 1회 추가 발동', price: 3, pct: 1.0 },
  invest: { id: 'invest', name: '투자',   en: 'INVEST',     desc: '이자 +3%p',              price: 2,  pct: 1.5 },
};
export const TRAIT_IDS = Object.keys(TRAITS);
export const TRAIT_CHANCE_PCT = TRAIT_IDS.reduce((s, k) => s + TRAITS[k].pct, 0); // 10.5%
export const TRAIT_CHANCE_FORCED = 100; // 전화 "이번엔 운을 걸어볼까" 같이 전부 각인 부여

// 전화 선택지 등급 가중 (원작 §2.8: Common 1.0 / Uncommon 0.85 / Rare 0.65 / Ultra Rare 0.40 / Legendary 0.25)
export const CALL_GRADE_W = { common: 1.0, uncommon: 0.85, rare: 0.65, ultra: 0.40, legend: 0.25 };
export const CALL_REROLL_MAX = 1000;

// ── Charms (행운 유물) — 59 kinds, every one functional ─────────────────────
const BASE_CHARMS = [
  // A. spin economy
  { id: 'spare_lever', name: '태엽 예비 레버', en: 'WOUND SPARE LEVER', rarity: 'normal', price: 4, emoji: '⚙️', tags: ['스핀'], desc: '라운드당 스핀 +2' },
  { id: 'bent_pass', name: '구겨진 무료권', en: 'CRUMPLED FREE PASS', rarity: 'normal', price: 1, emoji: '🎫', tags: ['스핀', '행운'], desc: '매 스핀 10% 확률로 이번 스핀 뒤 스핀 +1 · 다음 스핀 Luck +4' },
  { id: 'silver_liner', name: '은빛 성냥갑', en: 'SILVER MATCHBOX', rarity: 'normal', price: 1, emoji: '🪔', tags: ['스핀', '행운', '충전'], desc: '[버튼] 다음 스핀 Luck +7 · 그 스핀 뒤 스핀 +1', type: 'button' },
  { id: 'stopped_clock', name: '멈춘 괘종시계', en: 'STOPPED CLOCK', rarity: 'legend', price: 5, emoji: '🕰️', tags: ['라운드', '충전'], desc: '[버튼] 이번 데드라인 라운드 +1 (5회 발동 후 폐기)', type: 'button' },
  { id: 'split_cassette', name: '갈라진 카세트', en: 'SPLIT CASSETTE', rarity: 'legend', price: 5, emoji: '📼', tags: ['라운드', '즉발'], desc: '[즉발] 이번 데드라인 라운드 +1', type: 'instant' },
  { id: 'black_curtain', name: '정전 커튼', en: 'BLACKOUT CURTAIN', rarity: 'legend', price: 1, emoji: '🪟', tags: ['역발상'], desc: '자연 행운(ILS·OLS·천장) 0 — 유물 Luck은 그대로' },
  { id: 'rusty_anchor', name: '녹슨 닻', en: 'RUSTY ANCHOR', rarity: 'rare', price: 2, emoji: '⚓', tags: ['생존'], desc: '해치가 열리려 할 때 라운드 +2 후 폐기' },

  // B. luck
  { id: 'lucky_nail', name: '굽은 못', en: 'BENT NAIL', rarity: 'normal', price: 3, emoji: '📌', tags: ['행운'], desc: '무작위 확률 발동 유물의 확률 2배' },
  { id: 'drip_candle', name: '촛농 방울', en: 'DRIP CANDLE', rarity: 'normal', price: 1, emoji: '🕯️', tags: ['행운', '충전'], desc: '[버튼] 다음 스핀 Luck +4', type: 'button' },
  { id: 'last_tram_bell', name: '막차 종', en: 'LAST TRAM BELL', rarity: 'normal', price: 3, emoji: '🛎️', tags: ['행운'], desc: '라운드 마지막 스핀 Luck +7' },
  { id: 'dust_pepper', name: '먼지 낀 후추통', en: 'DUSTY PEPPER', rarity: 'normal', price: 1, emoji: '🧂', tags: ['행운'], desc: '매 스핀 20% 확률로 Luck +5 (12회 발동 후 폐기)' },
  { id: 'chili_tin', name: '고춧가루 통', en: 'CHILI TIN', rarity: 'normal', price: 2, emoji: '🌶️', tags: ['행운'], desc: '매 스핀 15% 확률로 Luck +7 (9회 발동 후 폐기)' },
  { id: 'prayer_bead', name: '염주 한 알', en: 'SINGLE PRAYER BEAD', rarity: 'advanced', price: 3, emoji: '📿', tags: ['행운'], desc: '라운드 중 유물이 5회 발동할 때마다 Luck +7' },

  // C. probability
  { id: 'sticky_label', name: '찐득한 스티커', en: 'STICKY LABEL', rarity: 'legend', price: 5, emoji: '🏷️', tags: ['확률'], desc: '가장 확률 높은 심볼의 확률 +1 (동률 모두)' },
  { id: 'mold_receipt', name: '곰팡이 영수증', en: 'MOLDY RECEIPT', rarity: 'advanced', price: 1, emoji: '🧾', tags: ['확률'], desc: '가장 값비싼 심볼의 확률 0%' },
  { id: 'lucky_wire', name: '행운의 철사', en: 'LUCKY WIRE', rarity: 'normal', price: 1, emoji: '🧵', tags: ['행운', '7주기'], desc: '매 7스핀마다 Luck +7' },
  { id: 'bent_clip', name: '휘어진 클립', en: 'BENT PAPERCLIP', rarity: 'normal', price: 1, emoji: '📎', tags: ['재발동', '7주기'], desc: '매 7스핀마다 패턴 1회 추가 발동' },
  { id: 'broken_zipper', name: '고장 난 지퍼', en: 'BROKEN ZIPPER', rarity: 'normal', price: 1, emoji: '🧷', tags: ['패턴확정', '7주기'], desc: '매 7스핀마다 V·역V 패턴 확정' },

  // D. symbol growth
  { id: 'cheese_crumb', name: '쥐의 치즈', en: "RAT'S CHEESE", rarity: 'advanced', price: 3, emoji: '🧀', tags: ['성장', '천장'], desc: '꽝 3연속 시 모든 심볼 기본값 +1 영구' },
  { id: 'gilt_brush', name: '금가루 붓', en: 'GILT BRUSH', rarity: 'rare', price: 3, emoji: '🖌️', tags: ['성장', '충전'], desc: '[버튼] 이번 라운드 득점 심볼 기본값 +1 영구', type: 'button' },
  { id: 'gold_lighter', name: '금박 라이터', en: 'GILT LIGHTER', rarity: 'normal', price: 1, emoji: '🔥', tags: ['성장', '즉발'], desc: '[즉발] 모든 심볼 기본값 +1 영구 · 상점 무료 리롤', type: 'instant' },
  { id: 'coin_counter', name: '동전 세는 손', en: 'COIN COUNTING HAND', rarity: 'rare', price: 3, emoji: '🪙', tags: ['성장'], desc: '4칸 이상 패턴 득점 시 다이아·금고 기본값 +1 영구' },
  { id: 'torn_binder', name: '찢어진 앨범', en: 'TORN BINDER', rarity: 'advanced', price: 3, emoji: '📒', tags: ['성장'], desc: '한 스핀 3패턴 이상 시 체리·레몬 기본값 +1 영구' },
  { id: 'brass_scrub', name: '황동 수세미', en: 'BRASS SCRUBBER', rarity: 'legend', price: 5, emoji: '🧽', tags: ['성장', '폐기'], desc: '다른 유물을 폐기할 때마다 모든 심볼 기본값 +1 영구' },

  // E. pattern multipliers
  { id: 'iron_star', name: '녹슨 오각 별', en: 'RUSTY FIVE-POINT STAR', rarity: 'advanced', price: 3, emoji: '⭐', tags: ['배수'], desc: '심볼 배수 +1 · 한 스핀 5패턴 이상 시 +1 추가(영구)' },
  { id: 'inked_arcana', name: '잉크 묻은 카드', en: 'INKED ARCANA', rarity: 'rare', price: 2, emoji: '🃏', tags: ['배수'], desc: '스핀 중 다른 유물이 발동할 때마다 심볼 배수 +1 (없으면 0으로 리셋)' },
  { id: 'pattern_poster', name: '낡은 포스터', en: 'FADED POSTER', rarity: 'normal', price: 1, emoji: '🖼️', tags: ['패턴'], desc: '4칸 이상 패턴 득점 시 이번 라운드 모든 패턴값 +1' },
  { id: 'blank_canvas', name: '빈 캔버스', en: 'BLANK CANVAS', rarity: 'rare', price: 2, emoji: '🎨', tags: ['패턴'], desc: '5칸 이상 패턴 득점 시 이번 라운드 모든 패턴값 ×2' },
  { id: 'glass_eyeball', name: '유리 의안', en: 'GLASS EYEBALL', rarity: 'rare', price: 2, emoji: '👁️', tags: ['패턴', '눈'], desc: 'EYE 패턴만 단독으로 나오면 모든 패턴값 영구 ×2' },
  { id: 'small_star', name: '작은 별', en: 'TINY STAR', rarity: 'normal', price: 3, emoji: '🌟', tags: ['패턴확정'], desc: '직전 스핀이 꽝이면 다음 스핀 중앙 가로 FULL-5 확정' },
  { id: 'train_whistle', name: '기차 경적', en: 'TRAIN WHISTLE', rarity: 'rare', price: 2, emoji: '🚂', tags: ['패턴', '천장'], desc: '꽝 3연속 시 모든 패턴값 +1 영구' },
  { id: 'second_verse', name: '두 번째 절', en: 'SECOND VERSE', rarity: 'advanced', price: 2, emoji: '🔁', tags: ['재발동'], desc: '라운드 첫 스핀에서 모든 패턴 1회 추가 발동' },
  { id: 'brass_bell', name: '놋쇠 방울', en: 'BRASS BELL', rarity: 'normal', price: 2, emoji: '🛎️', tags: ['배수', '충전'], desc: '[버튼] 심볼 배수 +1 영구', type: 'button' },

  // F. interest
  { id: 'old_passbook', name: '낡은 통장', en: 'OLD PASSBOOK', rarity: 'normal', price: 2, emoji: '📘', tags: ['이자'], desc: '이자율 +5%p' },
  { id: 'gran_pouch', name: '할머니 돈주머니', en: "GRANDMA'S POUCH", rarity: 'normal', price: 2, emoji: '👛', tags: ['이자'], desc: '이자율 +15%p · 라운드마다 -3%p (0 이하가 되면 폐기)' },
  { id: 'drip_tap', name: '새는 수도꼭지', en: 'DRIPPING TAP', rarity: 'normal', price: 1, emoji: '🚰', tags: ['이자', '패턴'], desc: '3패턴 이상 득점 시 현재 라운드 이자만큼 보너스 코인' },
  { id: 'drip_pipe', name: '터진 배관', en: 'BURST PIPE', rarity: 'advanced', price: 2, emoji: '🔧', tags: ['이자', '패턴'], desc: '7칸 이상 패턴 득점 시 현재 라운드 이자의 2배 보너스' },
  { id: 'holey_wallet', name: '구멍 난 지갑', en: 'HOLEY WALLET', rarity: 'normal', price: 1, emoji: '👝', tags: ['이자', '배수'], desc: '보유 티켓 15장마다 패턴 배수 +1' },

  // G. tickets · shop · phone
  { id: 'loyal_stamp', name: '단골 스탬프', en: 'LOYALTY STAMP', rarity: 'advanced', price: 2, emoji: '🎟️', tags: ['상점'], desc: '상점 유물 가격 -1 티켓' },
  { id: 'coupon_scissors', name: '쿠폰 가위', en: 'COUPON SCISSORS', rarity: 'normal', price: 2, emoji: '✂️', tags: ['티켓', '즉발'], desc: '[즉발] 티켓 +4', type: 'instant' },
  { id: 'tip_jar', name: '팁 항아리', en: 'TIP JAR', rarity: 'advanced', price: 2, emoji: '🫙', tags: ['티켓'], desc: '데드라인 종료 시 보유 티켓이 데드라인 수 이상이면 티켓 +⌊티켓÷데드라인⌋' },
  { id: 'punch_card', name: '10칸 펀치카드', en: 'PUNCH CARD', rarity: 'rare', price: 1, emoji: '🎫', tags: ['티켓', '배수'], desc: '보유 티켓 5개마다 심볼 배수 +1' },
  { id: 'pocket_notebook', name: '낡은 수첩', en: 'POCKET NOTEBOOK', rarity: 'normal', price: 2, emoji: '📓', tags: ['전화'], desc: '전화 선택지 +1' },

  // H. curse (red 6)
  { id: 'cracked_cross', name: '금 간 십자가', en: 'CRACKED CROSS', rarity: 'normal', price: 1, emoji: '✝️', tags: ['저주방어'], desc: '666 저주를 무효화 (50% 확률로 폐기)' },
  { id: 'bell_talisman', name: '방울 부적', en: 'BELL TALISMAN', rarity: 'normal', price: 1, emoji: '🧿', tags: ['저주방어'], desc: '35% 확률로 666 저주 무효화' },
  { id: 'ram_horn', name: '숫양 뿔', en: 'RAM HORN', rarity: 'advanced', price: 2, emoji: '🐏', tags: ['저주역이용', '행운'], desc: '6이 나오면 다음 스핀 Luck +10' },
  { id: 'goat_altar', name: '염소 제단', en: 'GOAT ALTAR', rarity: 'legend', price: 3, emoji: '🐐', tags: ['저주역이용', '패턴'], desc: '666이 나올 때마다 산·골 패턴값 영구 ×2' },
  { id: 'bone_ring', name: '뼈 방울', en: 'BONE RATTLE', rarity: 'normal', price: 1, emoji: '🦴', tags: ['저주역이용', '상점'], desc: '6이 나올 때마다 상점 무료 리롤 +3' },
  { id: 'pit_heart', name: '구덩이의 심장', en: 'HEART OF THE PIT', rarity: 'legend', price: 6, emoji: '🫀', tags: ['저주역이용', '배수'], desc: '666이 나올 때마다 이번 데드라인 동안 패턴 배수 +1 누적' },

  // I. slots · charge
  { id: 'old_deed', name: '낡은 등기권', en: 'OLD PROPERTY DEED', rarity: 'advanced', price: 2, emoji: '📜', tags: ['슬롯'], desc: '유물 슬롯 +2' },
  { id: 'cardboard_box', name: '종이 상자', en: 'CARDBOARD BOX', rarity: 'normal', price: 2, emoji: '📦', tags: ['슬롯', '즉발'], desc: '[즉발] 유물 슬롯 +1', type: 'instant' },
  { id: 'bike_dynamo', name: '자전거 발전기', en: 'BIKE DYNAMO', rarity: 'normal', price: 2, emoji: '🚲', tags: ['충전'], desc: '라운드 종료 시 40% 확률로 버튼 유물 전부 +1 충전' },
  { id: 'potato_clock', name: '감자 시계', en: 'POTATO CLOCK', rarity: 'rare', price: 1, emoji: '🥔', tags: ['충전', '천장'], desc: '꽝 2연속마다 버튼 유물 전부 +1 충전' },

  // J. combo · gamble
  { id: 'double_ledger', name: '이중 장부', en: 'DOUBLE LEDGER', rarity: 'legend', price: 5, emoji: '📗', tags: ['콤보', '패턴'], desc: '그 스핀의 두 번째 패턴부터 모든 패턴값 ×2' },
  { id: 'loaded_dice', name: '속임수 주사위', en: 'LOADED DIE', rarity: 'normal', price: 2, emoji: '🎲', tags: ['도박', '재롤'], desc: '30% 확률로 패턴 밖 심볼 전부 재롤' },
  { id: 'free_restock_die', name: '무료 리롤 주사위', en: 'FREE RESTOCK DIE', rarity: 'rare', price: 2, emoji: '🔄', tags: ['상점'], desc: '라운드 종료 시 상점 무료 리롤 +1' },
  { id: 'triple_crown', name: '세 겹 왕관', en: 'TRIPLE CROWN', rarity: 'legend', price: 5, emoji: '👑', tags: ['콤보', '폭발'], desc: '한 스핀에 3패턴 이상 당첨 시 최종 점수 ×2.5' },
  { id: 'seven_amulet', name: '행운의 7 부적', en: 'SEVEN AMULET', rarity: 'rare', price: 3, emoji: '🪬', tags: ['콤보', '폭발'], desc: '7이 득점 패턴에 포함되면 최종 점수 ×4' },
  { id: 'bond_coupon', name: '이자 채권', en: 'INTEREST BOND', rarity: 'advanced', price: 3, emoji: '💵', tags: ['콤보', '이자'], desc: '득점 스핀마다 현재 라운드 이자 × 득점 패턴 수만큼 보너스 코인' },
];
// ═══ v2.3 코어 신규 유물 61종 — 100% 오리지널 이름/문구 · 실제 engine hook 1:1 바인딩 (59 → 120종) ═══
// kind: passive / button / instant / consumable / curse / sacred · tier: 'core' (확장 40종은 v2.3.1+)
export const CORE_CHARMS = [
  // A. 스핀 · 라운드 · 생존 (3)
  { id: 'spring_coil', name: '풀린 태엽 코일', en: 'SLACK SPRING COIL', rarity: 'advanced', price: 3, emoji: '🌀', tags: ['스핀', '행운'], kind: 'passive', desc: '라운드 첫 스핀은 코인 비용 0 · 그 스핀 Luck +3' },
  { id: 'extra_slot_token', name: '한 번 더 토큰', en: 'ONE MORE TOKEN', rarity: 'normal', price: 2, emoji: '🪙', tags: ['스핀', '천장'], kind: 'passive', desc: '라운드당 1회, 스핀이 꽝이면 스핀 +1' },
  { id: 'wobbly_lever', name: '흔들리는 레버', en: 'WOBBLY LEVER', rarity: 'advanced', price: 2, emoji: '🎚️', tags: ['스핀'], kind: 'passive', desc: '매 스핀 12% 확률로 스핀 +1 (라운드 최대 2회)' },

  // B. Luck · 천장 · 자연행운 (6)
  { id: 'warm_kettle', name: '따뜻한 주전자', en: 'WARM KETTLE', rarity: 'normal', price: 2, emoji: '🫖', tags: ['행운'], kind: 'passive', desc: '라운드 시작 시 Luck +2' },
  { id: 'moth_lamp', name: '불면증 스탠드', en: 'MOTH LAMP', rarity: 'advanced', price: 2, emoji: '💡', tags: ['행운', '천장'], kind: 'passive', desc: '꽝 2연속 후 다음 스핀 Luck +5, 연속 꽝마다 +2 추가' },
  { id: 'penny_well', name: '마른 우물', en: 'DRY WELL', rarity: 'advanced', price: 3, emoji: '🕳️', tags: ['행운'], kind: 'passive', desc: '3의 배수 스핀마다 Luck +5' },
  { id: 'salted_mint', name: '짠 박하사탕', en: 'SALTED MINT', rarity: 'rare', price: 2, emoji: '🍬', tags: ['행운'], kind: 'passive', desc: '매 스핀 최소 Luck 2 보장' },
  { id: 'chalk_tally', name: '분필 칠판', en: 'CHALK TALLY', rarity: 'rare', price: 3, emoji: '🧮', tags: ['행운'], kind: 'passive', desc: '이번 데드라인 Luck 보정이 1회 발생할 때마다 이번 스핀 Luck +1 누적 (데드라인 리셋)' },
  { id: 'black_cat_tail', name: '검은 고양이 꼬리', en: 'BLACK CAT TAIL', rarity: 'advanced', price: 3, emoji: '🐈‍⬛', tags: ['행운', '7주기'], kind: 'passive', desc: '7의 배수 스핀에서 Luck +4 추가' },

  // C. 심볼 확률 · 스냅사진 (6)
  { id: 'snap_lemon', name: '레몬 스냅사진', en: 'LEMON SNAP', rarity: 'normal', price: 2, emoji: '📸', tags: ['확률', '충전'], kind: 'button', charges: 1, desc: '[버튼] 이번 데드라인까지 레몬 확률 +2' },
  { id: 'snap_cherry', name: '체리 스냅사진', en: 'CHERRY SNAP', rarity: 'normal', price: 2, emoji: '📷', tags: ['확률', '충전'], kind: 'button', charges: 1, desc: '[버튼] 이번 데드라인까지 체리 확률 +2' },
  { id: 'snap_clover', name: '클로버 스냅사진', en: 'CLOVER SNAP', rarity: 'advanced', price: 3, emoji: '🖼️', tags: ['확률', '충전'], kind: 'button', charges: 1, desc: '[버튼] 이번 데드라인까지 클로버 확률 +2' },
  { id: 'snap_bell', name: '종 스냅사진', en: 'BELL SNAP', rarity: 'advanced', price: 3, emoji: '🎞️', tags: ['확률', '충전'], kind: 'button', charges: 1, desc: '[버튼] 이번 데드라인까지 종 확률 +2' },
  { id: 'snap_diamond', name: '다이아 스냅사진', en: 'DIAMOND SNAP', rarity: 'advanced', price: 4, emoji: '🗂️', tags: ['확률', '충전'], kind: 'button', charges: 1, desc: '[버튼] 이번 데드라인까지 다이아 확률 +2' },
  { id: 'bent_scale', name: '비뚤어진 저울', en: 'BENT SCALE', rarity: 'advanced', price: 2, emoji: '⚖️', tags: ['확률'], kind: 'passive', desc: '가장 낮은 확률의 심볼 확률 2배 (동률 시 전부)' },

  // D. 심볼 가치 성장 (7)
  { id: 'rain_barrel', name: '빗물 통', en: 'RAIN BARREL', rarity: 'normal', price: 2, emoji: '🪣', tags: ['성장'], kind: 'passive', desc: '득점 3연속 달성 시 체리·레몬 기본값 +2 영구 (데드라인당 1회)' },
  { id: 'pigeon_feed', name: '비둘기 모이', en: 'PIGEON FEED', rarity: 'normal', price: 2, emoji: '🌾', tags: ['성장'], kind: 'passive', desc: '3패턴 이상 득점 시 체리·레몬 기본값 +1 영구 (라운드당 1회)' },
  { id: 'brass_scale', name: '황동 저울', en: 'BRASS SCALE', rarity: 'advanced', price: 3, emoji: '🪙', tags: ['성장'], kind: 'passive', desc: '5칸 이상 패턴 득점 시 다이아·금고 기본값 +2 영구 (데드라인당 1회)' },
  { id: 'silver_thimble', name: '은제 골무', en: 'SILVER THIMBLE', rarity: 'advanced', price: 3, emoji: '🪡', tags: ['성장'], kind: 'passive', desc: '득점 패턴에 7이 포함되면 7 기본값 +2 영구 (라운드당 1회)' },
  { id: 'ivy_can', name: '담쟁이 물조리개', en: 'IVY WATERING CAN', rarity: 'rare', price: 3, emoji: '🪴', tags: ['성장', '라운드'], kind: 'passive', desc: '라운드 종료마다 이번 라운드 최다 득점 심볼의 기본값 +1 영구' },
  { id: 'rusted_trophy', name: '녹슨 트로피', en: 'RUSTED TROPHY', rarity: 'legend', price: 4, emoji: '🏆', tags: ['성장', '데드라인'], kind: 'passive', desc: '데드라인 클리어 시 가장 값비싼 심볼 기본값 ×1.2 (올림)' },
  { id: 'mushroom_tin', name: '통조림 버섯', en: 'CANNED MUSHROOM', rarity: 'normal', price: 2, emoji: '🍄', tags: ['성장', '패턴'], kind: 'passive', desc: '스핀 중 3번째 패턴부터 패턴 1개당 모든 심볼값을 각자의 기본값만큼 상승 (스핀 한정)' },

  // E. 패턴 배수 · 패턴값 · 패턴 확정 (8)
  { id: 'pipe_wrench', name: '배관 렌치', en: 'PIPE WRENCH', rarity: 'advanced', price: 3, emoji: '🔧', tags: ['패턴'], kind: 'passive', desc: '3패턴 이상 득점 시 이번 라운드 모든 패턴값을 각자의 기본값만큼 +' },
  { id: 'bent_crown', name: '찌그러진 왕관', en: 'BENT CROWN', rarity: 'rare', price: 3, emoji: '👑', tags: ['패턴'], kind: 'passive', desc: '5패턴 이상 득점 시 이번 라운드 모든 패턴값 ×1.5' },
  { id: 'matchbox_theatre', name: '성냥갑 극장', en: 'MATCHBOX THEATRE', rarity: 'advanced', price: 2, emoji: '🎭', tags: ['패턴'], kind: 'passive', desc: '2패턴 이상 득점 시 이번 데드라인 패턴 배수 +1 누적' },
  { id: 'rusty_compass', name: '녹슨 나침반', en: 'RUSTY COMPASS', rarity: 'normal', price: 2, emoji: '🧭', tags: ['패턴'], kind: 'passive', desc: 'V자·역V자 패턴값 +2 영구' },
  { id: 'cracked_mirror', name: '금 간 거울', en: 'CRACKED MIRROR', rarity: 'advanced', price: 2, emoji: '🪞', tags: ['패턴'], kind: 'passive', desc: 'X자 패턴값 +3 영구' },
  { id: 'torn_dictionary', name: '찢긴 사전', en: 'TORN DICTIONARY', rarity: 'rare', price: 4, emoji: '📕', tags: ['패턴'], kind: 'passive', desc: '4패턴 이상 득점 시 이번 데드라인 패턴 배수 +1 (라운드당 1회)' },
  { id: 'bell_jar', name: '종 항아리', en: 'BELL JAR', rarity: 'legend', price: 4, emoji: '🔔', tags: ['콤보', '폭발'], kind: 'passive', desc: '같은 심볼로 한 스핀 3패턴 이상 득점 시 최종 점수 ×1.5' },
  { id: 'sowing_seed', name: '씨 뿌리기', en: 'SOWING SEED', rarity: 'advanced', price: 2, emoji: '🌱', tags: ['패턴확정', '천장'], kind: 'passive', desc: '라운드 첫 스핀이 꽝이면 다음 스핀 LINE-4 확정' },

  // F. 이자 · 코인 (6)
  { id: 'copper_piggy', name: '구리 저금통', en: 'COPPER PIGGY', rarity: 'normal', price: 2, emoji: '🐖', tags: ['이자'], kind: 'passive', desc: '이자율 +3%p · 라운드 종료 티켓 -1 (최소 0)' },
  { id: 'pawn_ticket', name: '전당표', en: 'PAWN TICKET', rarity: 'advanced', price: 3, emoji: '🏷️', tags: ['이자'], kind: 'passive', desc: '입금액이 빚의 50% 이상일 때 이자율 +4%p' },
  { id: 'loan_shark_pen', name: '사채업자 펜', en: 'LOAN SHARK PEN', rarity: 'rare', price: 4, emoji: '🖊️', tags: ['이자'], kind: 'passive', desc: '보유 코인 100개 이상일 때 이자율 +5%p' },
  { id: 'cash_register', name: '낡은 금전등록기', en: 'OLD CASH REGISTER', rarity: 'advanced', price: 3, emoji: '🧾', tags: ['이자', '코인'], kind: 'passive', desc: '득점 스핀마다 현재 이자의 25%를 보너스 코인 (올림)' },
  { id: 'glass_jar', name: '유리 단지', en: 'GLASS JAR', rarity: 'rare', price: 3, emoji: '🫙', tags: ['이자'], kind: 'passive', desc: '이자 지급 시 10% 확률로 이자 2배' },
  { id: 'main_valve', name: '메인 밸브', en: 'MAIN VALVE', rarity: 'legend', price: 3, emoji: '🛞', tags: ['이자', '폭발'], kind: 'passive', desc: '10칸 이상 패턴(EYE·잭팟) 득점 시 현재 이자 4배 보너스' },

  // G. 티켓 · 상점 · 전화 (6)
  { id: 'phone_booth_key', name: '공중전화 열쇠', en: 'PAYPHONE KEY', rarity: 'advanced', price: 3, emoji: '🔑', tags: ['전화'], kind: 'passive', desc: '전화 리롤 1회 무료 (데드라인당 1회)' },
  { id: 'raffle_drum', name: '추첨 드럼', en: 'RAFFLE DRUM', rarity: 'rare', price: 3, emoji: '🥁', tags: ['티켓'], kind: 'passive', desc: '라운드 종료 시 40% 확률로 티켓 +1' },
  { id: 'stamp_book', name: '우표 수집책', en: 'STAMP BOOK', rarity: 'advanced', price: 2, emoji: '📬', tags: ['상점', '티켓'], kind: 'passive', desc: '상점 구매 시 20% 확률로 티켓 1장 환급' },
  { id: 'green_apron', name: '초록 앞치마', en: 'GREEN APRON', rarity: 'rare', price: 3, emoji: '🥬', tags: ['상점'], kind: 'passive', desc: '무료 리롤을 1개 이상 보유한 동안 상점 유물 가격 -1T' },
  { id: 'chant_counter', name: '염불 카운터', en: 'CHANT COUNTER', rarity: 'legend', price: 4, emoji: '📿', tags: ['전화', '티켓'], kind: 'passive', desc: '전화 계약을 선택할 때마다 티켓 +2' },
  { id: 'mini_crowbar', name: '작은 쇠지렛대', en: 'MINI CROWBAR', rarity: 'advanced', price: 2, emoji: '🪝', tags: ['상점', '즉발'], kind: 'instant', desc: '[즉발] 공간 0 · 무료 리롤 +3' },

  // H. 666 · 저주 (6)
  { id: 'black_candle', name: '검은 초', en: 'BLACK CANDLE', rarity: 'advanced', price: 2, emoji: '🕯️', tags: ['저주역이용', '배수'], kind: 'passive', desc: '저주 확률 +1%p · 패턴 배수 +1' },
  { id: 'cursed_diary', name: '저주받은 일기', en: 'CURSED DIARY', rarity: 'rare', price: 2, emoji: '📓', tags: ['저주역이용', '스핀'], kind: 'passive', desc: '저주 확률 +1.5%p · 6이 나오면 스핀 +3→+2→+1→+0 (라운드 리셋)' },
  { id: 'goats_bell', name: '염소 방울', en: 'GOAT BELL', rarity: 'advanced', price: 2, emoji: '🔔', tags: ['저주역이용', '패턴'], kind: 'passive', desc: '6이 나오면 이번 라운드 모든 패턴값 +2 (라운드 리셋)' },
  { id: 'ash_circle', name: '재 뿌린 원', en: 'ASH CIRCLE', rarity: 'rare', price: 3, emoji: '⭕', tags: ['저주역이용', '재발동'], kind: 'passive', desc: '저주 확률 +1%p · 6이 나오면 다음 스핀 첫 패턴 1회 추가 발동' },
  { id: 'iron_mask', name: '무쇠 가면', en: 'IRON MASK', rarity: 'advanced', price: 3, emoji: '🤿', tags: ['저주방어'], kind: 'passive', desc: '666 저주 방어막 +1 (7스핀마다 재충전)' },
  { id: 'iron_knuckle', name: '무쇠 너클', en: 'IRON KNUCKLE', rarity: 'rare', price: 3, emoji: '🥊', tags: ['저주방어', '충전'], kind: 'button', charges: 2, desc: '[버튼] 3번째 데드라인부터 666 차단 1회 부여 (누적)' },

  // I. 슬롯 · 충전 · 구조 (6)
  { id: 'battery_bundle', name: '건전지 묶음', en: 'BATTERY BUNDLE', rarity: 'advanced', price: 4, emoji: '🔋', tags: ['충전'], kind: 'passive', desc: '스핀 후 완충된 버튼 유물 1개당 다른 버튼 유물 1개 +1 충전' },
  { id: 'hand_crank', name: '손 발전기', en: 'HAND CRANK', rarity: 'normal', price: 2, emoji: '🔌', tags: ['충전'], kind: 'button', charges: 2, desc: '[버튼] 다른 버튼 유물 1개 +1 충전 (라운드 종료 시 자체 +1 충전)' },
  { id: 'meter_box', name: '계량기', en: 'METER BOX', rarity: 'legend', price: 4, emoji: '📟', tags: ['충전', '상점'], kind: 'passive', desc: '상점 리롤마다 무작위 버튼 유물 1개 +1 충전' },
  { id: 'tin_shed', name: '양철 창고', en: 'TIN SHED', rarity: 'advanced', price: 3, emoji: '🏚️', tags: ['슬롯', '이자'], kind: 'passive', desc: '유물 슬롯 +1 · 이자율 -2%p' },
  { id: 'old_cabinet_key', name: '낡은 캐비닛 열쇠', en: 'CABINET KEY', rarity: 'rare', price: 3, emoji: '🗝️', tags: ['슬롯', '상점'], kind: 'passive', desc: '유물 슬롯 +2 · 상점 리롤 비용 +25%' },
  { id: 'car_battery', name: '폐차 배터리', en: 'JUNKYARD BATTERY', rarity: 'normal', price: 2, emoji: '🔋', tags: ['충전', '즉발'], kind: 'instant', desc: '[즉발] 공간 0 · 버튼 유물 전부 충전 회복' },

  // J. 콤보 · 도박 (5)
  { id: 'knuckle_dice', name: '너클 주사위', en: 'KNUCKLE DICE', rarity: 'normal', price: 2, emoji: '🎲', tags: ['도박', '재롤'], kind: 'passive', desc: '30% 확률로 패턴 밖 심볼 중 3칸 재롤' },
  { id: 'crooked_coin', name: '휘어진 동전', en: 'CROOKED COIN', rarity: 'advanced', price: 2, emoji: '🪙', tags: ['도박', '행운'], kind: 'passive', desc: '매 스핀 15% 확률로 Luck ±1~5 무작위' },
  { id: 'double_or_nothing', name: '두 배 아니면 빚', en: 'DOUBLE OR NOTHING', rarity: 'rare', price: 3, emoji: '💸', tags: ['도박', '폭발'], kind: 'passive', desc: '득점 스핀마다 10% 확률로 최종 점수 ×2 · 10% 확률로 0' },
  { id: 'rusty_horseshoe', name: '녹슨 편자', en: 'RUSTY HORSESHOE', rarity: 'legend', price: 4, emoji: '🧲', tags: ['콤보', '폭발'], kind: 'passive', desc: '한 스핀 4패턴 이상 득점 시 최종 점수 ×2' },
  { id: 'stray_bullet', name: '빗나간 탄환', en: 'STRAY BULLET', rarity: 'rare', price: 3, emoji: '🔫', tags: ['콤보', '천장'], kind: 'passive', desc: '꽝 스핀 직후 다음 스핀에서 득점 시 최종 점수 ×2' },

  // L. 성역 · 서약 (2) — 백색 전화 "도와줘!" 로만 등장
  { id: 'white_candle', name: '백색 초', en: 'WHITE CANDLE', rarity: 'legend', price: 0, emoji: '🕯️', tags: ['성역'], kind: 'sacred', desc: '백색 전화 전용 — 성역에서 999 발동 시 티켓 +3 · 모든 심볼 기본값 +1 영구' },
  { id: 'halo_ring', name: '빛의 고리', en: 'HALO RING', rarity: 'legend', price: 0, emoji: '💫', tags: ['성역'], kind: 'sacred', desc: '백색 전화 전용 — 성역에서 모든 패턴 1회 추가 발동 (영구)' },
];

function normalizeCharm(c) {
  const kind = c.kind || c.type || 'passive';
  const out = Object.assign({}, c, { kind, tier: c.tier || 'base' });
  out.type = kind === 'button' ? 'button' : (kind === 'instant' ? 'instant' : (c.type || kind));
  if (kind === 'button' && !out.charges) out.charges = 1;
  if (kind === 'sacred') { out.sellable = false; out.shop = false; }
  if (kind === 'curse') { out.sellable = false; }
  if (!out.slot) out.slot = (kind === 'instant' || kind === 'sacred') ? 0 : 1;
  // 상점 7단계 reroll 등급 (rt) — 등급·가격으로 배정
  if (out.rt === undefined) {
    if (out.rarity === 'normal') out.rt = out.price >= 4 ? 1 : 0;
    else if (out.rarity === 'advanced') out.rt = out.price >= 4 ? 2 : 1;
    else if (out.rarity === 'rare') out.rt = out.price >= 4 ? 4 : 3;
    else out.rt = out.price >= 5 ? 6 : 5;
  }
  return out;
}

export const CHARMS = [...BASE_CHARMS, ...CORE_CHARMS].map(normalizeCharm);
export const CHARM = Object.fromEntries(CHARMS.map((c) => [c.id, c]));
export const CHARM_IDS = CHARMS.map((c) => c.id);
export const CORE_CHARM_IDS = CORE_CHARMS.map((c) => c.id);
export const SHOP_CHARMS = CHARMS.filter((c) => c.kind !== 'sacred' && c.kind !== 'curse');

// ── 전화 계약 풀 (일반 24 · 붉은 9 · 백색 8) — 100% 오리지널 문구 ──────────────
export const CALL_META = {
  normal: { title: '저당 전화', en: 'DEBT CALL', sub: '수화기 너머에서 누군가 계약을 속삭인다', tone: 'normal' },
  red: { title: '붉은 전화', en: 'RED CALL', sub: '끊으면 살아남는다. 받으면 부자가 된다 — 대신 무언가를 잃는다', tone: 'red' },
  white: { title: '백색 전화', en: 'WHITE CALL', sub: '세 번의 거절 끝에 찾아온 성역 — 666이 999로 뒤집히고 S형 2연(×0.5) 패턴이 열린다', tone: 'white' },
};

export const CALLS = {
  normal: [
    { id: 'n_slot1', grade: 'uncommon', q: '"내 물건 좀 버리지 마…"', desc: '유물 슬롯 +1 (런당 1회)', tag: '보상' },
    { id: 'n_jackpot2', grade: 'common', q: '"지금 멈추면 안 돼, 잭팟 앞이야!"', desc: '잭팟 값 2배 (영구)', tag: '폭발' },
    { id: 'n_ticket5', grade: 'common', q: '"만 원만… 아니, 티켓 다섯 장만!"', desc: '티켓 +5', tag: '보상' },
    { id: 'n_shopdisc2', grade: 'common', q: '"뭐 좀 먹고 싶어"', desc: '다음 상점 리롤까지 상점 유물 -2T', tag: '상점' },
    { id: 'n_recharge', grade: 'common', q: '"에너지 드링크 한 박스만!"', desc: '버튼 유물 전부 충전 회복', tag: '충전' },
    { id: 'n_trait_regular', grade: 'rare', q: '"이번엔 단골 쪽에 걸어볼까"', desc: '무작위 유물 1개에 [단골] 각인 (데드라인 종료 티켓 +3)', tag: '각인' },
    { id: 'n_trait_mania', grade: 'ultra', q: '"이번엔 광기에 걸어볼까"', desc: '무작위 유물 1개에 [광기] 각인 (심볼 배수 +2)', tag: '각인' },
    { id: 'n_trait_dream', grade: 'legend', q: '"이번엔 큰 꿈에 걸어볼까"', desc: '무작위 유물 1개에 [큰 꿈] 각인 (패턴 배수 +1)', tag: '각인' },
    { id: 'n_trait_obsess', grade: 'legend', q: '"계속 하다 보면 맞겠지"', desc: '무작위 유물 1개에 [집념] 각인 (마지막 패턴 1회 추가 발동)', tag: '각인' },
    { id: 'n_trait_gamble', grade: 'rare', q: '"이거 꽤 재밌는데"', desc: '무작위 유물 1개에 [노름] 각인 (데드라인마다 무료 리롤 +1)', tag: '각인' },
    { id: 'n_trait_invest', grade: 'ultra', q: '"분명 값이 오를 거야"', desc: '무작위 유물 1개에 [투자] 각인 (이자 +3%p)', tag: '각인' },
    { id: 'n_w_lemon', grade: 'common', q: '"레몬이 많은 날이야"', desc: '레몬 등장 확률 +1 (영구)', tag: '확률' },
    { id: 'n_w_cherry', grade: 'common', q: '"체리도 좀 넣어 줘"', desc: '체리 등장 확률 +1 (영구)', tag: '확률' },
    { id: 'n_w_clover', grade: 'uncommon', q: '"오늘은 클로버가 땡겨"', desc: '클로버 등장 확률 +1 (영구)', tag: '확률' },
    { id: 'n_w_bell', grade: 'uncommon', q: '"종소리가 듣고 싶어"', desc: '종 등장 확률 +1 (영구)', tag: '확률' },
    { id: 'n_w_diamond', grade: 'rare', q: '"다이아몬드는 영원하니까"', desc: '다이아 등장 확률 +1 (영구)', tag: '확률' },
    { id: 'n_w_vault', grade: 'rare', q: '"금고는 비어 있는 게 없지"', desc: '금고 등장 확률 +1 (영구)', tag: '확률' },
    { id: 'n_w_seven', grade: 'ultra', q: '"난 아무에게도 해를 끼치지 않았어"', desc: '7 등장 확률 +1 (영구)', tag: '확률' },
    { id: 'n_v_fruit', grade: 'common', q: '"비타민이 필요해"', desc: '체리·레몬 값 2배 (현재 값 기준)', tag: '성장' },
    { id: 'n_v_mid', grade: 'common', q: '"운이 좀 트이네"', desc: '클로버·종 값 2배 (현재 값 기준)', tag: '성장' },
    { id: 'n_v_gem', grade: 'uncommon', q: '"귀금속이 안전한 투자지"', desc: '다이아·금고 값 2배 (현재 값 기준)', tag: '성장' },
    { id: 'n_v_seven', grade: 'uncommon', q: '"다 걸어 버릴 거야"', desc: '7 값 3배 (현재 값 기준)', tag: '성장' },
    { id: 'n_pat_small', grade: 'uncommon', q: '"작은 조각도 잘 맞아"', desc: '3칸 이하 패턴값 +각자 기본값 (영구)', tag: '패턴' },
    { id: 'n_pat_big', grade: 'uncommon', q: '"큰 그림을 그려 봐"', desc: '4칸 이상 패턴값 +각자 기본값 (영구)', tag: '패턴' },
  ],
  red: [
    { id: 'r_shop_trait', grade: 'ultra', q: '"번쩍이는 건 다 갖고 싶지?"', desc: '상점 유물 전부 무작위 각인 + 아무 유물 하나에 [불길] 각인', tag: '각인', risk: true },
    { id: 'r_ticket2', grade: 'common', q: '"티켓을 두 배로 줄게"', desc: '보유 티켓 ×2 · 코인 0', tag: '도박', risk: true },
    { id: 'r_shopfree', grade: 'common', q: '"값은 신경 쓰지 마"', desc: '상점 유물 2개 무료 · 티켓 0', tag: '도박', risk: true },
    { id: 'r_headache', grade: 'ultra', q: '"머리가 깨질 것 같아…"', desc: '이전 전화 능력 전부 재발동 + 아무 유물 하나에 [불길] 각인', tag: '재발동', risk: true },
    { id: 'r_coin2', grade: 'common', q: '"돈을 두 배로 불려줄게"', desc: '보유 코인 ×2 · 티켓 0', tag: '도박', risk: true },
    { id: 'r_halffruit', grade: 'ultra', q: '"여기엔 먹을 게 곰팡이뿐이야"', desc: '체리·레몬 확률 반감 (영구) + 아무 유물 하나에 [불길] 각인', tag: '저주', risk: true },
    { id: 'r_halfmid', grade: 'rare', q: '"오늘이 며칠이지?"', desc: '클로버·종 확률 반감 (영구)', tag: '저주', risk: true },
    { id: 'r_halfprem', grade: 'uncommon', q: '"난 이미 전부 다 걸었어"', desc: '다이아·금고·7 확률 반감 (영구)', tag: '저주', risk: true },
    { id: 'r_debt', grade: 'uncommon', q: '"빚을 20% 깎아줄게"', desc: '다음 데드라인 빚 -20% · 티켓 절반', tag: '거래', risk: true },
  ],
  white: [
    { id: 'w_sym3', grade: 'common', q: '"머릿속을 정리하고 있어"', desc: '심볼 배수 +3', tag: '성역' },
    { id: 'w_pat1', grade: 'common', q: '"내 행동에도 규칙이 보여"', desc: '패턴 배수 +1', tag: '성역' },
    { id: 'w_charge1', grade: 'rare', q: '"요즘 기운이 넘쳐"', desc: '버튼 유물 충전 요구 -1 (영구 · 최소 1 · 최대 2회)', tag: '성역' },
    { id: 'w_heal', grade: 'uncommon', q: '"나를 좀 고쳐야 해"', desc: '상점 유물 전부 무작위 각인 + 1개 무료', tag: '성역' },
    { id: 'w_retrigger', grade: 'legend', q: '"난 한결같았어"', desc: '모든 패턴 1회 영구 추가 발동 (최대 1회)', tag: '성역' },
    { id: 'w_help', grade: 'legend', q: '"도와줘!"', desc: '성역 유물 1개 장착 후 보유 코인 절반', tag: '성역' },
    { id: 'w_small2', grade: 'uncommon', q: '"작은 것부터 다뤄 보자"', desc: '3칸 이하 패턴값 2배', tag: '성역' },
    { id: 'w_big2', grade: 'uncommon', q: '"내 삶의 주도권을 되찾을래"', desc: '4칸 이상 패턴값 2배', tag: '성역' },
  ],
};
export const CALL_BY_ID = Object.fromEntries(
  Object.entries(CALLS).flatMap(([tone, list]) => list.map((c) => [c.id, { ...c, tone }]))
);
