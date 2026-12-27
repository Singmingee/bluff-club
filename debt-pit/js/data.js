// ─────────────────────────────────────────────────────────────────────────────
// DEBT PIT v2.4 — 100% original data definitions
// (standalone sub-game of the bluff-club site · localStorage prefix: debtPit_v1_)
//   v2.5.2: 원작 유물 32종 완전체 — 유물 208종(일반 192 + 성역 11 + 시체 5) · 서랍 4칸 · 기억 카드 20 · 하드 모드
//         · 심볼 수정자 6종 획득 경로 · 11패턴(X-CROSS 제거) · Luck 무작위 N칸 · 끝없는 전화
// ─────────────────────────────────────────────────────────────────────────────

export const DP_VERSION = '3.0.1';
export const DP_LABEL = 'v3.0.1';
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
export const BASE_SLOTS = 7;      // v2.4.1 (1.1 패치노트 B1): 기본 7칸 · 장착 유물 하드 캡 33 · -1 페널티 유물 3종
export const MAX_SLOTS = 33;
export const HARD_DEBT_STEP = 0.25; // 하드 모드: 데드라인마다 누적 +25% (D1 0%)
export const CORPSE_DEBT = 0.05;    // 장착 시체 조각 1개당 빚 +5%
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
const MTN = fromRC([[0, 2], [1, 1], [1, 3], [2, 0], [2, 1], [2, 2], [2, 3], [2, 4]]);
const VALLEY = fromRC([[0, 0], [0, 1], [0, 2], [0, 3], [0, 4], [1, 1], [1, 3], [2, 2]]);
const EYE = fromRC([[0, 1], [0, 2], [0, 3], [1, 0], [1, 1], [1, 3], [1, 4], [2, 1], [2, 2], [2, 3]]);
const ALL15 = Array.from({ length: 15 }, (_, i) => i);

// S형 2연 3종 — HOR-S(가로) · VER-S(세로) · DIAG-S(대각) ×0.5
//   v2.4 (원작 1:1): 성역 진입 시 상시 개방이 아니라 [천사의 손](angel_hand) 버튼으로 1종씩 영구 개방.
//   판정: 더 큰 패턴(잭팟 포함)에 덮이지 않은 모든 인접 2연.
export const S2_TYPES = {
  hs: (() => { const out = []; for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) out.push([r * 5 + c, r * 5 + c + 1]); return out; })(),
  vs: (() => { const out = []; for (let r = 0; r < 2; r++) for (let c = 0; c < 5; c++) out.push([r * 5 + c, (r + 1) * 5 + c]); return out; })(),
  ds: (() => { const out = []; for (let r = 0; r < 2; r++) for (let c = 0; c < 4; c++) { out.push([r * 5 + c, (r + 1) * 5 + c + 1]); out.push([r * 5 + c + 1, (r + 1) * 5 + c]); } return out; })(),
};
export const S2_IDS = ['hs', 'vs', 'ds'];
export const S2 = [...S2_TYPES.hs, ...S2_TYPES.vs, ...S2_TYPES.ds];
// 원작 기본 패턴 11종 (HOR · VER · DIAG ×1 / HOR-L ×2 / HOR-XL ×3 / ZIG ×4 / ZAG ×4 / ABOVE ×7 / BELOW ×7 / EYE ×8 / JACKPOT ×10)
//   — v2.4: 원작에 없는 X-CROSS(12번째 패턴) 제거.
export const PATTERNS = [
  { id: 'line3', name: 'LINE-3', kr: '라인 3', val: 1, placements: LINE3 },
  { id: 'line4', name: 'LINE-4', kr: '라인 4', val: 2, placements: LINE4 },
  { id: 'full5', name: 'FULL-5', kr: '풀라인', val: 3, placements: FULL5 },
  { id: 'vee', name: 'VEE', kr: 'V자', val: 4, placements: [VEE] },
  { id: 'peak', name: 'PEAK', kr: '역V', val: 4, placements: [PEAK] },
  { id: 'mtn', name: 'MTN', kr: '산', val: 7, placements: [MTN] },
  { id: 'valley', name: 'VALLEY', kr: '골', val: 7, placements: [VALLEY] },
  { id: 'eye', name: 'EYE', kr: '눈', val: 8, placements: [EYE] },
  { id: 'jackpot', name: 'JACKPOT', kr: '잭팟', val: 10, placements: [ALL15] },
  // S형 2연 (HOR-S · VER-S · DIAG-S · ×0.5) — [천사의 손] 버튼으로 개방된 종류만 발동 (hidden: 기본 패턴 목록 아님)
  { id: 's2', name: 'S형 2연', kr: '2연', val: 0.5, placements: S2, hidden: true },
];
export const PATTERN = Object.fromEntries(PATTERNS.map((p) => [p.id, p]));
export const PATTERN_IDS = PATTERNS.map((p) => p.id);
export const BASE_PATTERN_IDS = PATTERNS.filter((p) => !p.hidden).map((p) => p.id);

// ── Rarity ───────────────────────────────────────────────────────────────────
export const RARITY = {
  normal: { label: '일반', cls: 'r-normal', weight: 52, color: '#aab4c0' },
  advanced: { label: '고급', cls: 'r-advanced', weight: 28, color: '#5ee6a8' },
  rare: { label: '희귀', cls: 'r-rare', weight: 14, color: '#b48bff' },
  legend: { label: '전설', cls: 'r-legend', weight: 6, color: '#ffcc5c' },
};

// ── v2.4 상점 7단계 등급 reroll 모델 (원작 §2.8) ──────────────────────────────
// 상점에서 유물을 뽑은 뒤, 그 유물의 내부 등급 확률만큼 "다시 굴림" → 등급이 높을수록 등장이 희귀해진다.
// rt 0 Common(0%) · 1 Uncommon(10%) · 2 Mildly Rare(20%) · 3 Rare(35%) · 4 Very Rare(50%) · 5 Legendary(65%) · 6 Ultra Legendary(80%)
export const REROLL_TIER_PCT = [0, 10, 20, 35, 50, 65, 80];
export const SHOP_REROLL_MAX = 100;
// v2.4 (P1 #12): rarity+price 자동 추정 제거 → 명시 고정 표. 각 유물에 rt 를 직접 지정(override)할 수도 있다.
export const RT_FIXED = {
  normal:   { 0: 1, 1: 0, 2: 1, 3: 1, 4: 2, 5: 2, 6: 2 },
  advanced: { 0: 1, 1: 1, 2: 2, 3: 2, 4: 3, 5: 3, 6: 4 },
  rare:     { 0: 2, 1: 2, 2: 3, 3: 3, 4: 4, 5: 4, 6: 5 },
  legend:   { 0: 4, 1: 4, 2: 5, 3: 5, 4: 5, 5: 5, 6: 6 },
};
export function rtFor(def) {
  if (Number.isFinite(def.rt)) return Math.max(0, Math.min(6, def.rt));
  const row = RT_FIXED[def.rarity] || RT_FIXED.normal;
  const p = Math.max(0, Math.min(6, Math.round(Number(def.price) || 0)));
  return row[p] !== undefined ? row[p] : 0;
}
// v2.5.1 (P1-1): 원작 Store 등급표 그대로 — 0=Common 0% · 1=10% · 2=20% · 3=35% · 4=50% · 5=65% · 6=80%
//   (원작 유물 대응이 확인된 유물만. 자체 오리지널은 rtFor() 추정 fallback 유지)
export const STORE_RT = {
  // ── 0% Common ──
  spare_lever: 0, bent_pass: 0, silver_liner: 0, lucky_nail: 0, drip_candle: 0, last_tram_bell: 0, dust_pepper: 0, chili_tin: 0,
  lucky_wire: 0, bent_clip: 0, broken_zipper: 0, gold_lighter: 0, coin_counter: 0, torn_binder: 0, pattern_poster: 0, small_star: 0, brass_bell: 0,
  old_passbook: 0, gran_pouch: 0, drip_tap: 0, holey_wallet: 0, coupon_scissors: 0, pocket_notebook: 0, cracked_cross: 0, bell_talisman: 0, bone_ring: 0,
  cardboard_box: 0, bike_dynamo: 0, loaded_dice: 0, moth_lamp: 0, snap_lemon: 0, snap_cherry: 0, mushroom_tin: 0, car_battery: 0,
  crumpled_briefcase: 0, raffle_box: 0, gold_diamond: 0, gold_vault: 0, gold_seven: 0, tile_brick: 0, tile_log: 0, piece_thimble: 0, piece_iron: 0,
  // ── 10% Uncommon ──
  second_verse: 1, old_deed: 1, ram_horn: 1, snap_clover: 1, snap_bell: 1, mini_crowbar: 1, torn_calendar: 1, tile_wool: 1, tile_wheat: 1,
  // ── 20% ──
  prayer_bead: 2, mold_receipt: 2, iron_star: 2, snap_diamond: 2, drip_pipe: 2, loyal_stamp: 2, tip_jar: 2, snap_vault: 2,
  tile_ore: 2, tile_harbor: 2, tile_thief: 2, gold_clover: 2, gold_bell: 2,
  // ── 35% ──
  rusty_anchor: 3, cheese_crumb: 3, gilt_brush: 3, inked_arcana: 3, glass_eyeball: 3, train_whistle: 3, potato_clock: 3, free_restock_die: 3,
  snap_seven: 3, shopping_cart: 3, recorded_voicemail: 3, gold_lemon: 3, gold_cherry: 3,
  dealing_dealer: 3, greedy_king: 3, angry_boss: 3, private_tutor: 3, electrician: 3, fortune_teller: 3,
  piece_wheelbarrow: 3, piece_shoe: 3, piece_toycar: 3, piece_sailboat: 3, piece_tuba: 3,
  // ── 50% ──
  two_batteries: 4,
  // ── 65% ──
  stopped_clock: 5, black_curtain: 5, sticky_label: 5, brass_scrub: 5, goat_altar: 5, red_big_button: 5, collector_album: 5, canned_sardine: 5,
  // ── 80% ──
  split_cassette: 6, meter_box: 6, town_mic: 6,
};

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
  { id: 'gold_lighter', name: '담배', en: 'CIGARETTES', rarity: 'normal', price: 1, emoji: '🔥', tags: ['성장', '즉발'], desc: '[즉발] 모든 심볼 기본값만큼 영구 성장 · 이 유물과 함께 상점 즉시 리롤. 해금 후 상점에 항상 등장 — 1♣로 시작해 살 때마다 +1♣ (데드라인 종료 시 1♣ 리셋)', type: 'instant' },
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
  { id: 'drip_pipe', name: '터진 배관', en: 'BURST PIPE', rarity: 'advanced', price: 2, emoji: '🔧', tags: ['이자', '패턴'], desc: '한 스핀 7패턴 이상 발동 시 현재 라운드 이자의 2배 보너스' },
  { id: 'holey_wallet', name: '구멍 난 지갑', en: 'HOLEY WALLET', rarity: 'normal', price: 1, emoji: '👝', tags: ['이자', '배수'], desc: '보유 티켓 15장마다 패턴 배수 +1' },

  // G. tickets · shop · phone
  { id: 'loyal_stamp', name: '단골 스탬프', en: 'LOYALTY STAMP', rarity: 'advanced', price: 2, emoji: '♣️', tags: ['상점'], desc: '상점 유물 가격 -1 티켓' },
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
// kind: passive / button / instant / consumable / curse / sacred · tier: 'core' (확장 40종은 v2.3.2+)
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
  { id: 'snap_lemon', name: '레몬 스냅사진', en: 'LEMON SNAP', rarity: 'normal', price: 2, emoji: '📸', tags: ['확률', '충전'], kind: 'button', charges: 4, desc: '[버튼] 이번 데드라인까지 레몬 확률 +2 · 충전 4' },
  { id: 'snap_cherry', name: '체리 스냅사진', en: 'CHERRY SNAP', rarity: 'normal', price: 2, emoji: '📷', tags: ['확률', '충전'], kind: 'button', charges: 4, desc: '[버튼] 이번 데드라인까지 체리 확률 +2 · 충전 4' },
  { id: 'snap_clover', name: '클로버 스냅사진', en: 'CLOVER SNAP', rarity: 'advanced', price: 3, emoji: '🖼️', tags: ['확률', '충전'], kind: 'button', charges: 4, desc: '[버튼] 이번 데드라인까지 클로버 확률 +2 · 충전 4' },
  { id: 'snap_bell', name: '종 스냅사진', en: 'BELL SNAP', rarity: 'advanced', price: 3, emoji: '🎞️', tags: ['확률', '충전'], kind: 'button', charges: 4, desc: '[버튼] 이번 데드라인까지 종 확률 +2 · 충전 4' },
  { id: 'snap_diamond', name: '다이아 스냅사진', en: 'DIAMOND SNAP', rarity: 'advanced', price: 4, emoji: '🗂️', tags: ['확률', '충전'], kind: 'button', charges: 4, desc: '[버튼] 이번 데드라인까지 다이아 확률 +2 · 충전 4' },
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
  { id: 'cracked_mirror', name: '금 간 거울', en: 'CRACKED MIRROR', rarity: 'advanced', price: 2, emoji: '🪞', tags: ['패턴'], kind: 'passive', desc: 'EYE 패턴값 +4 영구' },
  { id: 'torn_dictionary', name: '찢긴 사전', en: 'TORN DICTIONARY', rarity: 'rare', price: 4, emoji: '📕', tags: ['패턴'], kind: 'passive', desc: '4패턴 이상 득점 시 이번 데드라인 패턴 배수 +1 (라운드당 1회)' },
  { id: 'bell_jar', name: '종 항아리', en: 'BELL JAR', rarity: 'legend', price: 4, emoji: '🔔', tags: ['콤보', '폭발'], kind: 'passive', desc: '같은 심볼로 한 스핀 3패턴 이상 득점 시 최종 점수 ×1.5' },
  { id: 'sowing_seed', name: '씨 뿌리기', en: 'SOWING SEED', rarity: 'advanced', price: 2, emoji: '🌱', tags: ['패턴확정', '천장'], kind: 'passive', desc: '라운드 첫 스핀이 꽝이면 다음 스핀 LINE-4 확정' },

  // F. 이자 · 코인 (6)
  { id: 'copper_piggy', name: '구리 저금통', en: 'COPPER PIGGY', rarity: 'normal', price: 2, emoji: '🐖', tags: ['이자'], kind: 'passive', desc: '이자율 +3%p · 라운드 종료 티켓 -1 (최소 0)' },
  { id: 'pawn_ticket', name: '전당표', en: 'PAWN TICKET', rarity: 'advanced', price: 3, emoji: '🏷️', tags: ['이자'], kind: 'passive', desc: '입금액이 빚의 50% 이상일 때 이자율 +4%p' },
  { id: 'loan_shark_pen', name: '사채업자 펜', en: 'LOAN SHARK PEN', rarity: 'rare', price: 4, emoji: '🖊️', tags: ['이자'], kind: 'passive', desc: '보유 코인 100개 이상일 때 이자율 +5%p' },
  { id: 'cash_register', name: '낡은 금전등록기', en: 'OLD CASH REGISTER', rarity: 'advanced', price: 3, emoji: '🧾', tags: ['이자', '코인'], kind: 'passive', desc: '득점 스핀마다 현재 이자의 25%를 보너스 코인 (올림)' },
  { id: 'glass_jar', name: '유리 단지', en: 'GLASS JAR', rarity: 'rare', price: 3, emoji: '🫙', tags: ['이자'], kind: 'passive', desc: '이자 지급 시 10% 확률로 이자 2배' },
  { id: 'main_valve', name: '메인 밸브', en: 'MAIN VALVE', rarity: 'legend', price: 3, emoji: '🛞', tags: ['이자', '폭발'], kind: 'passive', desc: '한 스핀 15패턴 이상 발동 시 현재 이자 4배 보너스' },

  // G. 티켓 · 상점 · 전화 (6)
  { id: 'phone_booth_key', name: '공중전화 열쇠', en: 'PAYPHONE KEY', rarity: 'advanced', price: 3, emoji: '🔑', tags: ['전화'], kind: 'passive', desc: '전화 리롤 1회 무료 (데드라인당 1회)' },
  { id: 'raffle_drum', name: '추첨 드럼', en: 'RAFFLE DRUM', rarity: 'rare', price: 3, emoji: '🥁', tags: ['티켓'], kind: 'passive', desc: '라운드 종료 시 40% 확률로 티켓 +1' },
  { id: 'stamp_book', name: '우표 수집책', en: 'STAMP BOOK', rarity: 'advanced', price: 2, emoji: '📬', tags: ['상점', '티켓'], kind: 'passive', desc: '상점 구매 시 20% 확률로 티켓 1장 환급' },
  { id: 'green_apron', name: '초록 앞치마', en: 'GREEN APRON', rarity: 'rare', price: 3, emoji: '🥬', tags: ['상점'], kind: 'passive', desc: '무료 리롤을 1개 이상 보유한 동안 상점 유물 가격 -1♣' },
  { id: 'chant_counter', name: '염불 카운터', en: 'CHANT COUNTER', rarity: 'legend', price: 4, emoji: '📿', tags: ['전화', '티켓'], kind: 'passive', desc: '전화 계약을 선택할 때마다 티켓 +2' },
  { id: 'mini_crowbar', name: '작은 쇠지렛대', en: 'MINI CROWBAR', rarity: 'advanced', price: 2, emoji: '🪝', tags: ['상점', '즉발'], kind: 'instant', desc: '[즉발] 공간 0 · 무료 리롤 +3' },

  // H. 666 · 저주 (6)
  { id: 'black_candle', name: '검은 초', en: 'BLACK CANDLE', rarity: 'advanced', price: 2, emoji: '🕯️', tags: ['저주역이용', '배수'], kind: 'passive', desc: '저주 확률 +3%p · 패턴 배수 +2' },
  { id: 'cursed_diary', name: '저주받은 일기', en: 'CURSED DIARY', rarity: 'rare', price: 2, emoji: '📓', tags: ['저주역이용', '스핀'], kind: 'passive', desc: '저주 확률 +1.5%p · 6이 나오면 스핀 +3→+2→+1→+0 (라운드 리셋)' },
  { id: 'goats_bell', name: '염소 방울', en: 'GOAT BELL', rarity: 'advanced', price: 2, emoji: '🔔', tags: ['저주역이용', '패턴'], kind: 'passive', desc: '6이 나오면 이번 라운드까지 심볼 배수 ×2 (라운드마다 누적 · 라운드 리셋)' },
  { id: 'ash_circle', name: '재 뿌린 원', en: 'ASH CIRCLE', rarity: 'rare', price: 3, emoji: '⭕', tags: ['저주역이용', '재발동'], kind: 'passive', desc: '저주 확률 +1%p · 6이 나오면 이번 라운드까지 레몬·체리 패턴 1회 추가 발동' },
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
  { id: 'halo_ring', name: '빛의 고리', en: 'HALO RING', rarity: 'legend', price: 0, emoji: '💫', tags: ['성역'], kind: 'sacred', desc: '백색 전화 전용 — 999를 득점할 때마다 이번 라운드까지 모든 패턴 1회 추가 발동 누적' },
];

// ═══ v2.4 확장 유물 42종 — 감사 문서 ★40(감수 문서 §8-4) + 2차 후보 2종(#35·#41) — 100% 오리지널 명칭 ═══
//   · 160종 일반/상점 유물 = 기존 118종 + 확장 42종
//   · 수정자 부여 32종(사진 2 + 토글 3 + 스케일링 3 + 황금 7 + 징표 7 + 권표 7 + 반복/축전/연쇄 3종 중 스케일링 3 포함)
const MOD_NAME = Object.fromEntries(Object.entries(MODIFIERS).map(([k, v]) => [k, v.name]));
const modGrant = (mod, syms, pct) => ({ mod, syms, pct });
const modCharm = (id, name, en, rarity, price, emoji, grants) => ({
  id, name, en, rarity, price, emoji, tags: ['수정자', MOD_NAME[grants[0].mod]], kind: 'passive',
  modGrants: grants,
  desc: grants.map((g) => `${g.syms.map((s) => SYMB[s].name).join('·')}에 ${MOD_NAME[g.mod]} 수정자 부여 확률 +${g.pct}%p`).join(' · '),
});
const ALL_SYMS = ['lemon', 'cherry', 'clover', 'bell', 'diamond', 'vault', 'seven'];
export const MOD_CHARM_DEFS = [
  // ★ 수정자 토글 3종 (스케일링)
  { id: 'dealing_dealer', name: '속이는 딜러', en: 'TRICKY DEALER', rarity: 'rare', price: 3, emoji: '🃏', tags: ['수정자', '징표'], kind: 'passive', modScale: 'dealer', desc: '모든 심볼에 징표 수정자 부여 확률 +5%p · 한 스핀 7패턴 이상 발동마다 +1%p (최대 15%)' },
  { id: 'greedy_king', name: '욕심쟁이 왕', en: 'GREEDY KING', rarity: 'rare', price: 3, emoji: '👑', tags: ['수정자', '황금'], kind: 'passive', modScale: 'king', desc: '모든 심볼에 황금 수정자 부여 확률 +3%p · 데드라인 조기 완료 시 건너뛴 라운드당 +2%p (최대 25%)' },
  { id: 'angry_boss', name: '성난 자본가', en: 'ANGRY CAPITALIST', rarity: 'rare', price: 3, emoji: '💰', tags: ['수정자', '권표'], kind: 'passive', modScale: 'boss', desc: '모든 심볼에 권표 수정자 부여 확률 +5%p · 유물 구매마다 +1%p (최대 25%)' },
  // ★ 강한 친화도 감소형 3종
  { id: 'private_tutor', name: '개인 교사', en: 'PRIVATE TUTOR', rarity: 'rare', price: 3, emoji: '🧑‍🏫', tags: ['수정자', '반복'], kind: 'passive', modScale: 'tutor', desc: '모든 심볼에 반복 수정자 +25%p · 라운드 종료마다 -5%p · 0%가 되면 폐기' },
  { id: 'electrician', name: '전기공', en: 'ELECTRICIAN', rarity: 'rare', price: 3, emoji: '🔌', tags: ['수정자', '축전'], kind: 'passive', modScale: 'electric', desc: '모든 심볼에 축전 수정자 +5%p · 라운드 종료마다 -1%p · 0%가 되면 폐기' },
  { id: 'fortune_teller', name: '점술가', en: 'FORTUNE TELLER', rarity: 'rare', price: 3, emoji: '🔮', tags: ['수정자', '연쇄'], kind: 'passive', modScale: 'fortune', desc: '모든 심볼에 연쇄 수정자 +25%p · 라운드 종료마다 -5%p · 0%가 되면 폐기' },
];

export const EXT_CHARMS = [
  // ★ 다용도 핵심 8종
  { id: 'brass_lockring', name: '황동 자물쇠 고리', en: 'BRASS LOCKRING', rarity: 'legend', price: 4, emoji: '🔐', tags: ['행운', '충전'], kind: 'button', charges: 1, desc: '[버튼] 다음 스핀에 "무작위 확률 발동" 유물 전부 발동 시도 · 한 라운드 5회 이상 사용 시 10% 폐기 · 충전 전부 소모 · 라운드 종료 +1 충전' },
  { id: 'red_big_button', name: '빨간 대단추', en: 'BIG RED BUTTON', rarity: 'legend', price: 4, emoji: '🔴', tags: ['충전', '슬롯'], kind: 'passive', slotAdj: -1, desc: '붉은 버튼 유물이 1회 더 발동 · 유물 슬롯 -1' },
  { id: 'town_mic', name: '동네 방송 마이크', en: 'TOWN MICROPHONE', rarity: 'legend', price: 7, emoji: '🎙️', tags: ['전화', '슬롯'], kind: 'passive', slotAdj: -1, desc: '전화에서 고른 능력이 1회 더 발동 · 유물 슬롯 -1' },
  { id: 'crumpled_briefcase', name: '구겨진 서류가방', en: 'CRUMPLED BRIEFCASE', rarity: 'normal', price: 2, emoji: '💼', tags: ['코인', '즉발'], kind: 'instant', desc: '[즉발] 슬롯 0 · 현재 빚의 30% 획득' },
  { id: 'torn_calendar', name: '찢어진 벽걸이 달력', en: 'TORN WALL CALENDAR', rarity: 'rare', price: 3, emoji: '📅', tags: ['데드라인', '배수'], kind: 'passive', desc: '데드라인 종료 시 그 데드라인에서 건너뛴 라운드 수 +1 만큼 심볼 배수 +1' },
  { id: 'collector_album', name: '수집가의 앨범', en: "COLLECTOR'S ALBUM", rarity: 'legend', price: 3, emoji: '📔', tags: ['각인', '배수'], kind: 'passive', desc: '장착 중인 각인(특성) 유물 1개당 패턴 배수 +1' },
  { id: 'raffle_box', name: '참가 상자', en: 'RAFFLE BOX', rarity: 'normal', price: 2, emoji: '🎁', tags: ['성장', '도박'], kind: 'passive', desc: '[무작위 25%] 이번 스핀이 꽝일 때만: 모든 심볼이 기본값만큼 영구 성장' },
  { id: 'shopping_cart', name: '밀어 온 쇼핑 카트', en: 'PUSHED SHOPPING CART', rarity: 'rare', price: 3, emoji: '🛒', tags: ['상점', '배수'], kind: 'passive', desc: '보유 무료 리롤 1개당 심볼 배수 +2 · 매 데드라인 시작 시 무료 리롤 +1' },
  // ★ 사진 2종 (충전 4)
  { id: 'snap_vault', name: '금고 그림', en: 'VAULT PICTURE', rarity: 'advanced', price: 4, emoji: '🖼️', tags: ['확률', '충전'], kind: 'button', charges: 4, desc: '[버튼] 이번 데드라인까지 금고 확률 +2 · 충전 4' },
  { id: 'snap_seven', name: '일곱 그림', en: 'SEVEN PICTURE', rarity: 'rare', price: 4, emoji: '🖼️', tags: ['확률', '충전'], kind: 'button', charges: 4, desc: '[버튼] 이번 데드라인까지 7 확률 +2 · 충전 4' },
  // ★ 2차 후보 2종
  { id: 'canned_sardine', name: '통조림 정어리', en: 'CANNED SARDINES', rarity: 'legend', price: 1, emoji: '🐟', tags: ['상점', '티켓'], kind: 'passive', desc: '이 유물의 재판매가 2배' },
  { id: 'recorded_voicemail', name: '녹음된 음성 메시지', en: 'RECORDED VOICEMAIL', rarity: 'rare', price: 2, emoji: '📼', tags: ['전화', '배수'], kind: 'passive', desc: '이번 런에서 전화 리롤을 한 횟수만큼 심볼 배수 +1' },
  // ★ 수정자 부여 30종 (황금 7 · 칭표 7 · 권표 7 + 반복/축전/연쇄 3 + 추가 사진 2)
  modCharm('gold_lemon', '황금 레몬', 'GOLDEN LEMON', 'rare', 3, '🍋', [modGrant('golden', ['lemon'], 20)]),
  modCharm('gold_cherry', '황금 체리', 'GOLDEN CHERRY', 'rare', 3, '🍒', [modGrant('golden', ['cherry'], 20)]),
  modCharm('gold_clover', '황금 클로버', 'GOLDEN CLOVER', 'advanced', 3, '🍀', [modGrant('golden', ['clover'], 20)]),
  modCharm('gold_bell', '황금 종', 'GOLDEN BELL', 'advanced', 3, '🔔', [modGrant('golden', ['bell'], 20)]),
  modCharm('gold_diamond', '황금 다이아', 'GOLDEN DIAMOND', 'normal', 2, '💎', [modGrant('golden', ['diamond'], 25)]),
  modCharm('gold_vault', '황금 금고', 'GOLDEN VAULT', 'normal', 2, '🗄️', [modGrant('golden', ['vault'], 25)]),
  modCharm('gold_seven', '황금 7', 'GOLDEN SEVEN', 'normal', 1, '7️⃣', [modGrant('golden', ['seven'], 30)]),
  modCharm('tile_brick', '벽돌', 'BRICK', 'normal', 1, '🧱', [modGrant('token', ['lemon'], 20)]),
  modCharm('tile_log', '통나무', 'LOG', 'normal', 1, '🪵', [modGrant('token', ['cherry'], 20)]),
  modCharm('tile_wool', '양털', 'WOOL', 'advanced', 2, '🐑', [modGrant('token', ['clover'], 15)]),
  modCharm('tile_wheat', '밀 이삭', 'WHEAT', 'advanced', 2, '🌾', [modGrant('token', ['bell'], 15)]),
  modCharm('tile_ore', '광석', 'ORE', 'advanced', 2, '⛏️', [modGrant('token', ['diamond'], 10)]),
  modCharm('tile_harbor', '항구', 'HARBOR', 'advanced', 2, '⚓', [modGrant('token', ['vault'], 10)]),
  modCharm('tile_thief', '도둑', 'THIEF', 'advanced', 2, '🥷', [modGrant('token', ['seven'], 10)]),
  modCharm('piece_wheelbarrow', '외바퀴 손수레', 'WHEELBARROW', 'rare', 4, '🛺', [modGrant('ticket', ['lemon'], 20)]),
  modCharm('piece_shoe', '구두', 'SHOE', 'rare', 4, '👞', [modGrant('ticket', ['cherry'], 20)]),
  modCharm('piece_thimble', '골무', 'THIMBLE', 'normal', 2, '🪡', [modGrant('ticket', ['clover'], 20)]),
  modCharm('piece_iron', '다리미', 'IRON', 'normal', 2, '🧲', [modGrant('ticket', ['bell'], 20)]),
  modCharm('piece_toycar', '장난감 자동차', 'TOY CAR', 'rare', 3, '🚗', [modGrant('ticket', ['diamond'], 20)]),
  modCharm('piece_sailboat', '돛단배', 'SAILBOAT', 'rare', 3, '🛥️', [modGrant('ticket', ['vault'], 20)]),
  modCharm('piece_tuba', '튜바 모자', 'TUBA HAT', 'rare', 3, '🎺', [modGrant('ticket', ['seven'], 20)]),
  modCharm('finger_counter', '손가락 카운터', 'FINGER COUNTER', 'advanced', 3, '🖐️', [modGrant('repetition', ['lemon', 'cherry'], 15)]),
  modCharm('two_batteries', '건전지 두 알', 'TWO BATTERIES', 'rare', 3, '🔋', [modGrant('battery', ['clover', 'bell'], 6)]),
  modCharm('crystal_ball', '수정 구슬', 'CRYSTAL BALL', 'advanced', 3, '🔮', [modGrant('chain', ['diamond', 'vault', 'seven'], 12)]),
  ...MOD_CHARM_DEFS,
];

// ═══ v2.5.2 원작 잔여 유물 32종 — 100% 오리지널 명칭 · 실제 engine hook 바인딩 (160 → 192 일반/상점) ═══
//   원작 Lucky Charms 2차 후보 48종 중 남은 32종(#9·26·27·28·33·36·39·40·44·66·69·70·71·72·76·77·78·79·80·83·84·85·90·94·97·98·99·100·139·141·142·145)
export const V252_CHARMS = [
  // #9 One Trick Pony
  { id: 'hand_jackpot_doll', name: '손바닥 잭팟 인형', en: 'PALM JACKPOT DOLL', rarity: 'rare', price: 2, emoji: '🪆', tags: ['잭팟', '라운드'], kind: 'passive', desc: '획득하면 다음 라운드 첫 스핀 잭팟 1회를 확정 예약하고 이 유물은 폐기된다' },
  // #26 Number 1 — 노란 심볼(레몬·종·금고·7)
  { id: 'yellow_paint', name: '노란 물감 통', en: 'YELLOW PAINT CAN', rarity: 'rare', price: 3, emoji: '🎨', tags: ['버튼', '패턴', '충전'], kind: 'button', charges: 1, desc: '[버튼] 이번 라운드까지 노란 심볼(레몬·종·금고·7) 패턴 1회 추가 발동 · 충전 전부 소모 · 라운드 종료 +1 충전' },
  // #27 Number 2 — 노랗지 않은 심볼(체리·클로버·다이아)
  { id: 'blue_paint', name: '파란 물감 통', en: 'BLUE PAINT CAN', rarity: 'rare', price: 3, emoji: '🖌️', tags: ['버튼', '패턴', '충전'], kind: 'button', charges: 1, desc: '[버튼] 이번 라운드까지 노랗지 않은 심볼(체리·클로버·다이아) 패턴 1회 추가 발동 · 충전 전부 소모 · 라운드 종료 +1 충전' },
  // #28 Pain Killers
  { id: 'painkiller_bottle', name: '진통제 병', en: 'PAINKILLER BOTTLE', rarity: 'rare', price: 3, emoji: '💊', tags: ['패턴', '변환'], kind: 'passive', desc: '한 스핀에 패턴이 1개만 나오면 그 패턴의 심볼들을 가장 값비싼 심볼로 변환한다' },
  // #33 Fortune Cookie
  { id: 'fortune_cookie_foil', name: '은박 포춘 쿠키', en: 'FOIL FORTUNE COOKIE', rarity: 'normal', price: 1, emoji: '🥠', tags: ['상점', '즉발'], kind: 'instant', desc: '[즉발] 슬롯 0 · 상점을 Luck(행운) 관련 유물로 리롤 — 부족하면 일반 유물로 채움' },
  // #36 Broken Calculator
  { id: 'broken_calculator', name: '깨진 계산기', en: 'BROKEN CALCULATOR', rarity: 'advanced', price: 3, emoji: '🧮', tags: ['무작위', '재발동'], kind: 'passive', desc: '[무작위 35%] 이번 스핀 패턴이 1회 추가 발동' },
  // #39 Nose
  { id: 'wrinkled_nose', name: '찡그린 코', en: 'WRINKLED NOSE', rarity: 'advanced', price: 3, emoji: '👃', tags: ['패턴확정', '천장'], kind: 'passive', desc: '5칸 이상 패턴 없이 3스핀 연속이면 다음 스핀 「천상(산)」 또는 「지상(골)」 패턴 확정' },
  // #40 Eye Jar
  { id: 'eyeball_jar', name: '눈알 유리병', en: 'EYEBALL JAR', rarity: 'rare', price: 2, emoji: '🫙', tags: ['패턴확정', '콤보'], kind: 'passive', desc: '다이아·금고·7로 3스핀 연속 득점하면 다음 스핀 EYE 패턴 확정' },
  // #44 Dark Lotus
  { id: 'black_lotus', name: '검은 연꽃', en: 'BLACK LOTUS', rarity: 'legend', price: 3, emoji: '🪷', tags: ['배수', '성장'], kind: 'passive', desc: '심볼 배수 +X — X = 테이블 위 모든 유물의 재판매가 총합' },
  // #66 CloverField
  { id: 'fertilizer_sack', name: '비료 자루', en: 'FERTILIZER SACK', rarity: 'advanced', price: 3, emoji: '🌱', tags: ['상점', '성장'], kind: 'passive', desc: '라운드 종료마다 테이블 위 모든 유물의 재판매가 +1' },
  // #69 Very Big Mushroom
  { id: 'huge_mushroom', name: '거대 버섯', en: 'HUGE MUSHROOM', rarity: 'legend', price: 3, emoji: '🍄', tags: ['성장', '폭발'], kind: 'passive', desc: '한 스핀에 15패턴 이상 발동 시 이번 데드라인까지 모든 심볼값 ×2' },
  // #70 Abyssu
  { id: 'black_pit', name: '검은 구덩이', en: 'BLACK PIT', rarity: 'rare', price: 3, emoji: '🕳️', tags: ['상점', '폐기'], kind: 'passive', desc: '슬롯 0 유물을 구매하면 그 발동을 봉인(동시 1개) · 이 유물을 폐기하면 봉인 해제 후 즉시 재발동' },
  // #71 Vorago
  { id: 'vortex', name: '소용돌이', en: 'VORTEX', rarity: 'rare', price: 4, emoji: '🌀', tags: ['폐기', '부활'], kind: 'passive', desc: '테이블에서 폐기된 유물을 봉인(동시 1개) · 이 유물을 폐기하면 그 유물을 되살려 즉시 장착' },
  // #72 Barathrum
  { id: 'underground_maw', name: '지하 아가리', en: 'UNDERGROUND MAW', rarity: 'rare', price: 6, emoji: '👄', tags: ['전화', '봉인'], kind: 'passive', desc: '전화에서 고른 능력을 봉인(동시 1개) · 이 유물을 폐기하면 봉인 해제 후 1회 재발동' },
  // #76 Hourglass
  { id: 'hourglass', name: '모래시계', en: 'HOURGLASS', rarity: 'rare', price: 3, emoji: '⏳', tags: ['성장', '슬롯'], kind: 'passive', slotAdj: -1, desc: '심볼 배수 +0 · 패턴 배수 +0 — 데드라인 종료마다 둘을 번갈아 +1 영구 성장 · 유물 슬롯 -1' },
  // #77 Fruit Basket
  { id: 'fruit_basket', name: '과일 바구니', en: 'FRUIT BASKET', rarity: 'rare', price: 4, emoji: '🧺', tags: ['패턴', '재발동'], kind: 'passive', desc: '과일(레몬·체리) 패턴 1회 추가 발동 · 10라운드 후 폐기' },
  // #78 7 Sins Stone
  { id: 'seven_sins_stone', name: '일곱 악마 조약돌', en: 'SEVEN SINS STONE', rarity: 'legend', price: 2, emoji: '🪨', tags: ['황금', '변환'], kind: 'passive', desc: '한 스핀에 7이 7개 보이면 전부 황금 7로 변환 (득점 시 7 기본값만큼 영구 성장)' },
  // #79 Necklace
  { id: 'pearl_necklace', name: '진주 목걸이', en: 'PEARL NECKLACE', rarity: 'rare', price: 1, emoji: '📿', tags: ['재발동', '폭발'], kind: 'passive', desc: '다이아 또는 금고 단독 1패턴이면 2회 추가 발동 · 마지막 발동은 코인 2배' },
  // #80 CloverBell
  { id: 'clover_bell', name: '클로버 풍경 종', en: 'CLOVER BELL', rarity: 'rare', price: 1, emoji: '🔔', tags: ['상점', '콤보'], kind: 'passive', desc: '한 스핀에 클로버·종을 동시에 득점하면 상점 무료 리롤 +3' },
  // #83 Rotten Pepper
  { id: 'rotten_pepper', name: '썩은 후추', en: 'ROTTEN PEPPER', rarity: 'rare', price: 2, emoji: '🌶️', tags: ['무작위', '행운'], kind: 'passive', desc: '[무작위 10%] 이번 스핀 Luck +누적 보너스(0부터) · 한 스핀 3패턴 이상마다 보너스 +3 누적 (데드라인까지)' },
  // #84 Bell Pepper
  { id: 'crushed_pepper', name: '빻은 후추', en: 'CRUSHED PEPPER', rarity: 'rare', price: 3, emoji: '🧂', tags: ['무작위', '행운'], kind: 'passive', desc: '[무작위 10%] 이번 스핀 Luck +누적 보너스(0부터) · 이번 데드라인 상점/전화 리롤 1회당 보너스 +2 누적 (데드라인까지)' },
  // #85 Golden Pepper
  { id: 'gold_pepper', name: '금박 후추', en: 'GOLD-DUST PEPPER', rarity: 'rare', price: 2, emoji: '✨', tags: ['무작위', '행운'], kind: 'passive', desc: '[무작위 15%] 이번 스핀 Luck +누적 보너스(0부터) · 지난 데드라인에서 건너뛴 라운드당 보너스 +4 누적 (데드라인까지)' },
  // #90 Cross
  { id: 'flip_cross', name: '뒤집히는 십자가', en: 'FLIP CROSS', rarity: 'legend', price: 4, emoji: '✝️', tags: ['버튼', '패턴', '저주역이용'], kind: 'button', charges: 1, desc: '[버튼] 십자가 뒤집기 — 앞면이 될 때마다 패턴 배수 +1 영구 성장 · 뒷면인 동안 666 확률 +3%p · 충전 전부 소모 · 라운드 종료 +1 충전' },
  // #94 Possessed Cell Phone
  { id: 'possessed_phone', name: '씌인 휴대폰', en: 'POSSESSED PHONE', rarity: 'rare', price: 1, emoji: '📱', tags: ['버튼', '저주', '충전'], kind: 'button', charges: 1, desc: '[버튼] D3부터 다음 스핀 666 확정 적립 (적립 가능) · 충전 전부 소모 · 라운드 종료 +1 충전' },
  // #97 Crystal Skull
  { id: 'crystal_skull', name: '수정 해골', en: 'CRYSTAL SKULL', rarity: 'rare', price: 1, emoji: '💀', tags: ['저주역이용', '성장'], kind: 'passive', desc: '666을 볼 때마다 이번 라운드까지 다이아·금고·7 값 ×3' },
  // #98 Evil Deal
  { id: 'evil_deal', name: '악마의 계약서', en: "DEVIL'S CONTRACT", rarity: 'rare', price: 50, emoji: '📜', tags: ['저주역이용', '배수'], kind: 'passive', desc: '666 확률 ×2 ↔ 심볼 배수·패턴 배수·이자·티켓 보상 ×2 · 매 데드라인 시작 무료 리롤 +2 · 가격 50♣' },
  // #99 Chastity Belt
  { id: 'chastity_belt', name: '굳은 서약 띠', en: 'RIGID VOW BELT', rarity: 'rare', price: 3, emoji: '⛓️', tags: ['전화', '배수'], kind: 'passive', desc: '붉은 전화에서 능력을 고르지 않은 횟수만큼 패턴 배수 +1 (최대 +3)' },
  // #100 Photo Book
  { id: 'photo_book', name: '사진 앨범', en: 'PHOTO ALBUM', rarity: 'normal', price: 1, emoji: '📷', tags: ['상점', '즉발', '확률'], kind: 'instant', desc: '[즉발] 슬롯 0 · 상점을 심볼 사진 유물로 리롤 — 부족하면 일반 유물로 채움' },
  // #139 Ace of Clubs
  { id: 'ace_clubs', name: '클로버 카드', en: 'ACE OF CLUBS', rarity: 'normal', price: 3, emoji: '🃏', tags: ['상점', '성장'], kind: 'passive', desc: '상점에서 티켓 3장을 쓸 때마다 클로버·종 값이 기본값만큼 영구 성장' },
  // #141 Ace of Spades
  { id: 'ace_spades', name: '스페이드 카드', en: 'ACE OF SPADES', rarity: 'normal', price: 3, emoji: '♠️', tags: ['성장', '7주기'], kind: 'passive', desc: '라운드에서 유물이 7회 발동할 때마다 7 값이 기본값만큼 영구 성장' },
  // #142 Jimbo
  { id: 'jimbo_doll', name: '수상한 꼬마 인형', en: 'SUSPICIOUS LITTLE DOLL', rarity: 'rare', price: 5, emoji: '🎎', tags: ['도박', '무작위'], kind: 'passive', desc: '획득 시 무작위 단점 1개 + 장점 2개가 정해진다 — 666 확률·스핀 수·재발동·이자·배수·티켓·확률·무료 리롤 등' },
  // #145 D20
  { id: 'd20', name: '이십면체 주사위', en: 'TWENTY-SIDED DIE', rarity: 'rare', price: 5, emoji: '🎲', tags: ['서랍', '도박'], kind: 'passive', desc: '라운드 종료마다 모든 서랍 속 유물을 새 무작위 유물로 교체' },
];

// ═══ v2.4 성역 유물 8종 추가 (원작 #146~#155 완성 · 기존 white_candle·halo_ring 포함 10종) ═══
//   [전화 "도와줘!" 전용 · 가격 0 · 오리지널 명칭]
export const SACRED_CHARMS = [
  { id: 'angel_hand', name: '천사의 손', en: "ANGEL'S HAND", rarity: 'legend', price: 0, emoji: '🤲', tags: ['성역', '패턴', '충전'], kind: 'sacred', type: 'button', charges: 1, desc: '백색 전화 전용 — [버튼] 이번 라운드까지 2칸 패턴(HOR-S/VER-S/DIAG-S) 중 무작위 1종을 패턴 목록에 영구 추가 (최대 3종) · 충전 전부 소모 · 라운드 종료 +1 충전' },
  { id: 'god_eye', name: '신의 눈', en: "GOD'S EYE", rarity: 'legend', price: 0, emoji: '👁️', tags: ['성역', '패턴'], kind: 'sacred', desc: '백색 전화 전용 — EYE 패턴을 득점할 때마다 이번 런에서 EYE로 번 코인 전액을 다시 획득' },
  { id: 'holy_spirit', name: '성령', en: 'HOLY SPIRIT', rarity: 'legend', price: 0, emoji: '🕊️', tags: ['성역', '각인'], kind: 'sacred', desc: '백색 전화 전용 — 999를 득점할 때마다 테이블 위 모든 유물에 무작위 각인 부여' },
  { id: 'sacred_heart', name: '성스러운 심장', en: 'SACRED HEART', rarity: 'legend', price: 0, emoji: '❤️‍🔥', tags: ['성역', '충전'], kind: 'sacred', desc: '백색 전화 전용 — 붉은 버튼 사용 시 50% 확률로 충전 미소모' },
  { id: 'halo_glow', name: '후광', en: 'HALO GLOW', rarity: 'legend', price: 0, emoji: '😇', tags: ['성역', '패턴'], kind: 'sacred', desc: '백색 전화 전용 — 한 스핀에 패턴 1개만 나오면 인접 심볼이 그 패턴의 심볼로 변환' },
  { id: 'blood', name: '피', en: 'BLOOD', rarity: 'legend', price: 0, emoji: '🩸', tags: ['성역', '수정자'], kind: 'sacred', modGrants: [modGrant('repetition', ['lemon', 'cherry'], 15), modGrant('battery', ['clover', 'bell'], 5), modGrant('chain', ['diamond', 'vault', 'seven'], 15)], desc: '백색 전화 전용 — 레몬·체리 반복 +15%p · 클로버·종 축전 +5%p · 다이아·금고·7 연쇄 +15%p' },
  { id: 'flesh', name: '몸', en: 'FLESH', rarity: 'legend', price: 0, emoji: '🧍', tags: ['성역', '수정자'], kind: 'sacred', modGrants: [modGrant('token', ['lemon', 'cherry'], 15), modGrant('ticket', ['clover', 'bell'], 15), modGrant('golden', ['diamond', 'vault', 'seven'], 15)], desc: '백색 전화 전용 — 레몬·체리 징표 +15%p · 클로버·종 권표 +15%p · 다이아·금고·7 황금 +15%p' },
  { id: 'rib', name: '갈비뼈', en: 'RIBCAGE', rarity: 'legend', price: 0, emoji: '🦴', tags: ['성역', '배수'], kind: 'sacred', desc: '백색 전화 전용 — 999를 득점할 때마다 이번 라운드까지 패턴 배수 ×2' },
  { id: 'wheel', name: '수레바퀴', en: 'WHEEL', rarity: 'legend', price: 0, emoji: '☸️', tags: ['성역', '잭팟'], kind: 'sacred', desc: '백색 전화 전용 — 999를 득점할 때마다 다음 스핀 잭팟 확정 (적립 가능)' },
];

// ═══ v2.4 시체 조각 5종 — 슬롯 1 · 폐기 불가 · 빚 +5% · 해골은 상점 등장 ═══
const CORPSE_DESC = '시체 조각 — 슬롯 1 · 폐기 불가 · 빚 +5% · 데드라인 종료 시 서랍에 있으면 삭제';
export const CORPSE_CHARMS = [
  { id: 'corpse_arm_l', name: '시체 조각 · 왼팔', en: 'CADAVER · LEFT ARM', rarity: 'legend', price: 0, emoji: '🦴', tags: ['시체'], kind: 'corpse', desc: CORPSE_DESC },
  { id: 'corpse_arm_r', name: '시체 조각 · 오른팔', en: 'CADAVER · RIGHT ARM', rarity: 'legend', price: 0, emoji: '🦴', tags: ['시체'], kind: 'corpse', desc: CORPSE_DESC },
  { id: 'corpse_leg_l', name: '시체 조각 · 왼다리', en: 'CADAVER · LEFT LEG', rarity: 'legend', price: 0, emoji: '🦴', tags: ['시체'], kind: 'corpse', desc: CORPSE_DESC },
  { id: 'corpse_leg_r', name: '시체 조각 · 오른다리', en: 'CADAVER · RIGHT LEG', rarity: 'legend', price: 0, emoji: '🦴', tags: ['시체'], kind: 'corpse', desc: CORPSE_DESC },
  { id: 'skull', name: '해골', en: 'SKULL', rarity: 'normal', price: 1, emoji: '💀', tags: ['시체', '상점'], kind: 'corpse', shop: true, desc: '해골 — 슬롯 1 · 폐기 불가 · 빚 +5% · 매 데드라인 시작 시 장착된 다른 시체 조각 수만큼 빈 서랍에 무료 유물 생성' },
];
export const CORPSE_IDS = CORPSE_CHARMS.map((c) => c.id);
export const CORPSE_LIMB_IDS = CORPSE_CHARMS.filter((c) => c.id !== 'skull').map((c) => c.id);

// 수정자 부여 유물 메타데이터 (engine 모듈 사용)
export const MOD_GRANTS = {};
export const MOD_SCALERS = {
  dealer:   { charm: 'dealing_dealer', mod: 'token',      base: 5,  cap: 15, bonusKey: 'dealer', step: 1 },
  king:     { charm: 'greedy_king',    mod: 'golden',     base: 3,  cap: 25, bonusKey: 'king',   step: 2 },
  boss:     { charm: 'angry_boss',     mod: 'ticket',     base: 5,  cap: 25, bonusKey: 'boss',   step: 1 },
  tutor:    { charm: 'private_tutor',  mod: 'repetition', base: 25, cap: 25, decay: 5 },
  electric: { charm: 'electrician',    mod: 'battery',    base: 5,  cap: 5,  decay: 1 },
  fortune:  { charm: 'fortune_teller', mod: 'chain',      base: 25, cap: 25, decay: 5 },
};
for (const c of [...EXT_CHARMS, ...SACRED_CHARMS]) if (Array.isArray(c.modGrants)) MOD_GRANTS[c.id] = c.modGrants;
export const MOD_SCALER_BY_CHARM = Object.fromEntries(Object.entries(MOD_SCALERS).map(([k, v]) => [v.charm, { key: k, ...v }]));

// ═══ v2.4 기억 카드 20종 — 새 런 시작 시 1장 선택 · 런 전체 지속 (오리지널 명칭) ═══
export const MEMORY_CARDS = [
  { id: 'M01', name: '얼룩진 기억', en: 'STAINED MEMORY', grade: 'common', desc: '효과 없음 — 기본 카드' },
  { id: 'M02', name: '찢긴 쇼핑 목록', en: 'TORN SHOPPING LIST', grade: 'uncommon', desc: '상점 진열 3칸(보통 4칸) · 매 데드라인 시작 무료 리롤 +2' },
  { id: 'M03', name: '멈춘 손가락', en: 'STOPPED FINGER', grade: 'rare', desc: '데드라인 7라운드 · 라운드당 1스핀 · 조기 완료 티켓은 건너뛴 라운드당 +2' },
  { id: 'M04', name: '꺼지지 않는 모니터', en: 'MONITOR NEVER OFF', grade: 'epic', desc: '데드라인 1라운드 · 라운드 최대 21스핀 · 시작 코인 27 · 티켓 5 · 라운드 완료 티켓 +2' },
  { id: 'M05', name: '식은 손등', en: 'COLD HAND', grade: 'uncommon', desc: '시작 티켓 12 · 라운드 종료 티켓 0' },
  { id: 'M06', name: '오래된 흉터', en: 'OLD SCAR', grade: 'rare', desc: '빚 50% 경감 · 시작 예치금 15 · 보유 코인 0' },
  { id: 'M07', name: '놀이터 표적', en: 'PLAYGROUND TARGET', grade: 'uncommon', desc: '데드라인 종료 시 장착 유물 6개 이상이면 무작위 1개 폐기 → 무료 리롤 +2' },
  { id: 'M08', name: '빛나는 망상', en: 'SHINING DELUSION', grade: 'rare', desc: '빚 2배' },
  { id: 'M09', name: '첫 번째 선택', en: 'FIRST CHOICE', grade: 'rare', desc: 'Most Spins 라운드는 666 확률 2배 · Fewer Spins 라운드는 666 확률 절반' },
  { id: 'M10', name: '재활 노트', en: 'REHAB NOTE', grade: 'epic', desc: '666 확률 2배 · 잭팟이 터질 때마다 이번 라운드 666으로 잃은 코인 전액 회수' },
  { id: 'M11', name: '칠판 낙서', en: 'BLACKBOARD DOODLE', grade: 'rare', desc: '데드라인 종료 시 무작위 장착 유물 1개에 [불길] 각인 → 서랍 속 무작위 유물 1개에 무작위 각인' },
  { id: 'M12', name: '저축 통장', en: 'SAVINGS BOOK', grade: 'uncommon', desc: '데드라인 종료마다 이자 +2%p 누적 (이 카드 보너스 최대 +16%p) · 이자 코인은 데드라인 종료 시에만 지급' },
  { id: 'M13', name: '빼앗긴 자리', en: 'TAKEN SEAT', grade: 'common', desc: '기본 유물 슬롯 6 · 상점 유물 영구 -1♣' },
  { id: 'M14', name: '동전 던지기', en: 'COIN FLIP', grade: 'rare', desc: '데드라인 종료 시 50%: 서랍 유물 전부 폐기 / 50%: 서랍 유물 전부 무작위 각인' },
  { id: 'M15', name: '낙제생 책상', en: 'FAILED DESK', grade: 'common', desc: '시작 시 무작위 심볼 2종 확률 반감 (영구)' },
  { id: 'M16', name: '찢어진 편지', en: 'TORN LETTER', grade: 'epic', desc: 'D3부터 매 데드라인 마지막 라운드에 666 최소 1개 보장' },
  { id: 'M17', name: '잠긴 서랍', en: 'LOCKED DRAWER', grade: 'common', desc: '단일 심볼 전용 유물 29종(스냅사진 7 · 황금 7 · 독점 7 · 카탄 7 · 사진 앨범 1) 영구 등장 금지' },
  { id: 'M18', name: '첫 설렘', en: 'FIRST FLUTTER', grade: 'uncommon', desc: '전화 능력 1회 더 발동 · 매 데드라인 시작 시 상점 진열 비어 있음' },
  { id: 'M19', name: '비싼 마음', en: 'EXPENSIVE HEART', grade: 'rare', desc: '상점 유물 전부 무작위 각인(강제 확률표) · 시작 티켓 4' },
  { id: 'M20', name: '마지막 주사', en: 'LAST INJECTION', grade: 'epic', desc: '버튼 유물 1회 더 발동 · 라운드 종료 충전 없음' },
];
export const MEMORY_CARD = Object.fromEntries(MEMORY_CARDS.map((c) => [c.id, c]));
export const CARD_GRADE_W = { common: 1.0, uncommon: 0.85, rare: 0.65, epic: 0.5 };
export const CARD_BANNED_CHARMS = [
  // M17 잠긴 서랍 — 원작 Repressed_Emotions: 단일 심볼에만 작용하는 유물 전부 (29종 — v2.5.2 사진 앨범 추가)
  // 심볼 사진 7
  'snap_lemon', 'snap_cherry', 'snap_clover', 'snap_bell', 'snap_diamond', 'snap_vault', 'snap_seven',
  // 황금 심볼 7
  'gold_lemon', 'gold_cherry', 'gold_clover', 'gold_bell', 'gold_diamond', 'gold_vault', 'gold_seven',
  // 독점(Monopoly) 7
  'piece_wheelbarrow', 'piece_shoe', 'piece_thimble', 'piece_iron', 'piece_toycar', 'piece_sailboat', 'piece_tuba',
  // 카탄(Catan) 7
  'tile_brick', 'tile_log', 'tile_wool', 'tile_wheat', 'tile_ore', 'tile_harbor', 'tile_thief',
  // 사진 앨범 (원작 #100 Photo Book — 단일 심볼 사진 7종으로 상점을 리롤하는 슬롯 0 유물)
  'photo_book',
];
// 강제 각인 확률표 (비싼 마음 카드) — 9.5 / 14.3 / 14.3 / 19 / 19 / 9.5 / 14.3 (v2.4.1 A3: Obsessive 9.5% 로 통일)
export const TRAIT_FORCED_PCT = { dream: 9.5, mania: 14.3, omen: 14.3, regular: 19, gamble: 19, obsess: 9.5, invest: 14.3 };

export function normalizeCharm(c) {
  const kind = c.kind || c.type || 'passive';
  const out = Object.assign({}, c, { kind, tier: c.tier || 'base' });
  out.type = kind === 'button' ? 'button' : (kind === 'instant' ? 'instant' : (c.type || kind));
  if (kind === 'button' && !out.charges) out.charges = 1;
  if (kind === 'sacred') { out.sellable = false; out.shop = false; }
  if (kind === 'curse') { out.sellable = false; }
  if (kind === 'corpse') { out.sellable = false; if (out.shop !== true) out.shop = false; }
  if (!out.slot && out.slot !== 0) out.slot = (kind === 'instant' || kind === 'sacred') ? 0 : 1;
  if (out.slotAdj) out.slotAdj = out.slotAdj;
  // v2.5.1 (P1-1): 원작 Store 7단계 등급표(cloverpit.wiki.gg/wiki/Store) 유물별 rt 매핑. 미매핑 오리지널 유물만 rarity/price 추정 fallback.
  if (out.rt === undefined) out.rt = (STORE_RT[out.id] !== undefined) ? STORE_RT[out.id] : rtFor(out);
  return out;
}

export function isButtonCharm(def) { return !!def && (def.kind === 'button' || def.type === 'button'); }

export const CHARMS = [...BASE_CHARMS, ...CORE_CHARMS, ...EXT_CHARMS, ...V252_CHARMS, ...SACRED_CHARMS, ...CORPSE_CHARMS].map(normalizeCharm);
export const CHARM = Object.fromEntries(CHARMS.map((c) => [c.id, c]));
export const CHARM_IDS = CHARMS.map((c) => c.id);
export const CORE_CHARM_IDS = CORE_CHARMS.map((c) => c.id);
export const EXT_CHARM_IDS = EXT_CHARMS.map((c) => c.id);
export const SACRED_CHARM_IDS = CHARMS.filter((c) => c.kind === 'sacred').map((c) => c.id);
// v2.5.1 (P1-7): 원작 성역 유물 10종(#146~#155) — 자체 오리지널 white_candle 제외. 전화 “Help!” 풀은 이 10종만.
export const ORIGINAL_SACRED_IDS = ['angel_hand', 'god_eye', 'holy_spirit', 'sacred_heart', 'halo_glow', 'blood', 'flesh', 'rib', 'wheel', 'halo_ring'];
export const GENERAL_CHARMS = CHARMS.filter((c) => c.kind !== 'sacred' && c.kind !== 'corpse' && c.kind !== 'curse');
export const SHOP_CHARMS = CHARMS.filter((c) => (c.kind !== 'sacred' && c.kind !== 'curse' && c.kind !== 'corpse') || (c.kind === 'corpse' && c.shop === true));

// ── 전화 계약 풀 (일반 24 · 붉은 9 · 백색 8) — 100% 오리지널 문구 ──────────────
export const CALL_META = {
  normal: { title: '저당 전화', en: 'DEBT CALL', sub: '수화기 너머에서 누군가 계약을 속삭인다', tone: 'normal' },
  red: { title: '붉은 전화', en: 'RED CALL', sub: '끊으면 살아남는다. 받으면 부자가 된다 — 대신 무언가를 잃는다', tone: 'red' },
  white: { title: '백색 전화', en: 'WHITE CALL', sub: '세 번의 거절 끝에 찾아온 성역 — 666이 999로 뒤집히고, 성역 유물로 2칸 패턴이 열린다', tone: 'white' },
};

export const CALLS = {
  normal: [
    { id: 'n_slot1', grade: 'uncommon', q: '"내 물건 좀 버리지 마…"', desc: '유물 슬롯 +1 (런당 1회)', tag: '보상' },
    { id: 'n_jackpot2', grade: 'common', q: '"지금 멈추면 안 돼, 잭팟 앞이야!"', desc: '잭팟 값 2배 (영구)', tag: '폭발' },
    { id: 'n_ticket5', grade: 'common', q: '"만 원만… 아니, 티켓 다섯 장만!"', desc: '티켓 +5', tag: '보상' },
    { id: 'n_shopdisc2', grade: 'common', q: '"뭐 좀 먹고 싶어"', desc: '다음 상점 리롤까지 상점 유물 -2♣', tag: '상점' },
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
