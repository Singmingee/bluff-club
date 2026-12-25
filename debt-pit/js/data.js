// ─────────────────────────────────────────────────────────────────────────────
// DEBT PIT v2.2 — 100% original data definitions
// (standalone sub-game of the bluff-club site · localStorage prefix: debtPit_v1_)
// ─────────────────────────────────────────────────────────────────────────────

export const DP_VERSION = '2.2.0';
export const DP_LABEL = 'v2.2.0';
export const LS = {
  run: 'debtPit_v1_run',
  records: 'debtPit_v1_records',
  muted: 'debtPit_v1_muted',
  help: 'debtPit_v1_helpSeen',
  retro: 'debtPit_v1_retro',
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
export const BASE_INTEREST = 10; // %
export const CURSE_FROM = 3; // red 6 appears from deadline 3
export const CURSE_BASE = 1.5; // %
export const CURSE_CAP = 30; // %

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

// ── Charms (행운 유물) — 59 kinds, every one functional ─────────────────────
export const CHARMS = [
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
  { id: 'holey_wallet', name: '구멍 난 지갑', en: 'HOLEY WALLET', rarity: 'normal', price: 1, emoji: '👝', tags: ['이자', '배수'], desc: '보유 코인 15개마다 패턴 배수 +1' },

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
export const CHARM = Object.fromEntries(CHARMS.map((c) => [c.id, c]));
export const CHARM_IDS = CHARMS.map((c) => c.id);

// ── Secret phone calls (3-choice contracts) ────────────────────────────────
export const CALL_META = {
  normal: { title: '저당 전화', en: 'DEBT CALL', sub: '수화기 너머에서 누군가 계약을 속삭인다', tone: 'normal' },
  red: { title: '붉은 전화', en: 'RED CALL', sub: '끊으면 살아남는다. 받으면 부자가 된다 — 대신 무언가를 잃는다', tone: 'red' },
  white: { title: '백색 전화', en: 'WHITE CALL', sub: '세 번의 거절 끝에 찾아온 성역 — 666이 999로 뒤집히고 S형 2연(×0.5) 패턴이 열린다', tone: 'white' },
};

export const CALLS = {
  normal: [
    { id: 'n_ticket5', q: '"급전 좀 빌려줄 수 있어?"', desc: '티켓 +5', tag: '보상' },
    { id: 'n_spin1', q: '"매 라운드 스핀 하나만 더…"', desc: '이후 매 라운드 스핀 +1 (영구)', tag: '보상' },
    { id: 'n_slot1', q: '"내 물건 좀 버리지 마…"', desc: '유물 슬롯 +1', tag: '보상' },
    { id: 'n_fruit', q: '"과일 값이 오를 거야"', desc: '체리·레몬 기본값 +2 (영구)', tag: '성장' },
    { id: 'n_gem', q: '"보석이랑 금고가 좋은 투자야"', desc: '다이아·금고 기본값 +2 (영구)', tag: '성장' },
    { id: 'n_seven', q: '"오늘은 7이 올 거야"', desc: '7 기본값 +3 (영구)', tag: '성장' },
    { id: 'n_weight7', q: '"7 한 번만 더 보고 싶어"', desc: '7 등장 확률 +1 (영구)', tag: '확률' },
    { id: 'n_pattern1', q: '"패턴을 크게 잡아봐"', desc: '모든 패턴값 +1 (영구)', tag: '패턴' },
    { id: 'n_symmult1', q: '"행운은 곱해지는 거야"', desc: '심볼 배수 +1', tag: '배수' },
    { id: 'n_interest', q: '"이자가 불어나고 있어"', desc: '이자율 +4%p', tag: '이자' },
    { id: 'n_shield', q: '"그 붉은 놈은 내가 막아줄게"', desc: '저주 방어 충전 +1', tag: '저주방어' },
  ],
  red: [
    { id: 'r_coin2', q: '"코인을 두 배로 불려줄게"', desc: '보유 코인 ×2 · 티켓 0', tag: '도박', risk: true },
    { id: 'r_ticket2', q: '"티켓을 두 배로 줄게"', desc: '보유 티켓 ×2 · 코인 0', tag: '도박', risk: true },
    { id: 'r_curse', q: '"저주와 함께 부자가 되자"', desc: '저주 확률 ×2 · 패턴 배수 +3', tag: '저주', risk: true },
    { id: 'r_slot2', q: '"방을 좀 더 내어줘"', desc: '유물 슬롯 +2 · 이자율 -3%p', tag: '거래', risk: true },
    { id: 'r_debt', q: '"빚을 20% 깎아줄게"', desc: '다음 데드라인 빚 -20% · 티켓 절반', tag: '거래', risk: true },
    { id: 'r_sym3', q: '"운을 걸어봐"', desc: '심볼 배수 +3 · 저주 확률 +1%p', tag: '도박', risk: true },
  ],
  white: [
    { id: 'w_sym3', q: '"빛이 너를 감싸리라"', desc: '심볼 배수 +3', tag: '성역' },
    { id: 'w_retrigger', q: '"한 번 더, 다시 한 번"', desc: '모든 패턴 1회 추가 발동 (영구)', tag: '성역' },
    { id: 'w_pat1', q: '"질서가 배수가 되리라"', desc: '패턴 배수 +1', tag: '성역' },
    { id: 'w_slot1', q: '"방을 내어주마"', desc: '유물 슬롯 +1', tag: '성역' },
    { id: 'w_interest', q: '"복리가 성역의 축복이다"', desc: '이자율 +5%p', tag: '성역' },
  ],
};
export const CALL_BY_ID = Object.fromEntries(
  Object.entries(CALLS).flatMap(([tone, list]) => list.map((c) => [c.id, { ...c, tone }]))
);
