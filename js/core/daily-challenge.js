// BLUFF CLUB v3.2 #36281/#36300/#36311/#36322 — DAILY SPECIAL RULE CHALLENGE (10 rotations, 00:00 KST)
// One normal 3-round solo game per day with a special rule + its proportional counter-balance (never one-sided).
// First clear of the day: big chip reward (+80,000 ~ +120,000; HEAVY MAG +30%) + an exclusive limited title.
// Replays are always allowed, but the reward + title are granted once per day (00:00 KST reset).

import { kstDay, fmt } from './util.js?v=3.4.3';

export const DAILY_CHALLENGES = [
  {
    id: 'top_dmg_x3', no: 1, name: '톱 데미지 ×3', en: 'TRIPLE DAMAGE',
    rule: '실탄 피해 ×3 — 한 발에 HP 3 감소',
    counter: '시작·최대 HP ×2 (최소 +3) + 구급상자 확률 ↑',
    reward: 120000, titleId: 'ch_ripper', titleName: '톱날 학살자',
  },
  {
    id: 'live_hell', no: 2, name: '실탄 극악', en: 'LIVE HELL',
    rule: '탄창 대부분이 실탄 — 1발 1 HP',
    counter: '시작 HP +2 + 돋보기·음료 캔·반전기 확률 ↑',
    reward: 110000, titleId: 'ch_survivor', titleName: '극악 생존자',
  },
  {
    id: 'no_heal', no: 3, name: '무회복 서바이벌', en: 'NO HEAL',
    rule: '회복 아이템 없음 — 구급함·약 미등장',
    counter: '시작 HP +3 + 수갑·재머·돋보기 비중 ↑',
    reward: 120000, titleId: 'ch_unbroken', titleName: '불굴의 생존자',
  },
  {
    id: 'invert_x2', no: 4, name: '반전기 2배', en: 'INVERTER ×2',
    rule: '반전기 보급량 2배 — 매 보급 2개씩',
    counter: '매 라운드 예언폰 또는 돋보기 1개 보장',
    reward: 90000, titleId: 'ch_inverter', titleName: '반전의 달인',
  },
  {
    id: 'time_12s', no: 5, name: '1턴 12초 타임어택', en: '12s TIME ATTACK',
    rule: '내 턴 12초 제한 — 초과 시 턴 넘김',
    counter: '아이템 사용 시 +4초 연장 + 연출 중 타이머 정지',
    reward: 100000, titleId: 'ch_12sec', titleName: '12초의 사수',
  },
  {
    id: 'pill_allin', no: 6, name: '올-인 약병 (약 ×2)', en: 'ALL-IN PILL',
    rule: '유효기간 지난 약 비중 ×2 — 부작용 −1 HP',
    counter: '매 라운드 구급함 1개 보장 + 시작 HP +2',
    reward: 90000, titleId: 'ch_pharmacist', titleName: '약사',
  },
  {
    id: 'blind_mag', no: 7, name: '블라인드 탄창 (탄 수 ??)', en: 'BLIND MAG',
    rule: 'LIVE/BLANK 탄 수가 ??로 가려짐',
    counter: '매 보급 돋보기 1개·예언폰 1개 보장',
    reward: 100000, titleId: 'ch_blind', titleName: '눈먼 저격수',
  },
  {
    id: 'steal_party', no: 8, name: '스틸 파티 (스틸칩 ×2)', en: 'STEAL PARTY',
    rule: '스틸칩 비중 ×2 — 상대 도구를 빼앗아 즉시 사용',
    counter: '매 보급 아이템 수 +1 + 8칸 초과 교체 보장',
    reward: 90000, titleId: 'ch_stealer', titleName: '스틸 마스터',
  },
  {
    id: 'cuff_brawl', no: 9, name: '수갑/재머 난투', en: 'CUFF BRAWL',
    rule: '수갑·재머 비중 ↑ — 턴 저지 아이템 대량',
    counter: '양쪽 모두 시작 HP +2 + 연속 중복 저지 차단',
    reward: 100000, titleId: 'ch_brawler', titleName: '난투의 승자',
  },
  {
    id: 'heavy_mag', no: 10, name: '고화력 탄창 (최대 8발 장전)', en: 'HEAVY MAG',
    rule: '매 탄창 최대 8발 풀 장전 — 긴 승부',
    counter: '매 재장전 보급 +1 + 클리어 보상 칩 +30%',
    reward: 104000, baseReward: 80000, rewardBoost: 1.3, titleId: 'ch_heavy', titleName: '고화력 사수',
  },
  // ---------------- v3.4 — 10 NEW rules (total 20 · 20-day KST rotation) · every rule has a fair counter-balance ----------------
  {
    id: 'live_flood', no: 11, name: '실탄 폭주 (+1 실탄)', en: 'LIVE FLOOD',
    rule: '매 탄창 실탄 +1 — 화력이 넘친다',
    counter: '재장전 도구 +1 & 시작 HP +1',
    reward: 90000, titleId: 'ch_volley', titleName: '탄막의 지배자',
  },
  {
    id: 'no_cuffs', no: 12, name: '전원 수갑 금지', en: 'NO CUFFS',
    rule: '수갑·재머 등장 없음 — 턴 저지 봉쇄',
    counter: '턴당 추가 칩 1.2× (클리어 보상 +20%)',
    reward: 96000, baseReward: 80000, rewardBoost: 1.2, titleId: 'ch_nocuffs', titleName: '맨손의 달인',
  },
  {
    id: 'mega_mag10', no: 13, name: '최대 10발 대탄창', en: 'MEGA MAG 10',
    rule: '매 탄창 최대 10발 장전 — 장기전',
    counter: '시작·최대 HP +2',
    reward: 100000, titleId: 'ch_bigmag', titleName: '대탄창 사수',
  },
  {
    id: 'one_tool_turn', no: 14, name: '도구 1턴 1개 제한', en: 'ONE TOOL / TURN',
    rule: '한 턴에 도구 1개만 사용 가능',
    counter: '클리어 보상 1.4×',
    reward: 112000, baseReward: 80000, rewardBoost: 1.4, titleId: 'ch_onetool', titleName: '절약의 고수',
  },
  {
    id: 'low_hp_fury', no: 15, name: '저체력 광폭화', en: 'LOW-HP FURY',
    rule: 'HP 2 이하일 때 실탄 피해 ×2 (양쪽 공통)',
    counter: '매 보급마다 구급함 +1 지급',
    reward: 95000, titleId: 'ch_fury', titleName: '역전의 불꽃',
  },
  {
    id: 'blind_one', no: 16, name: '블라인드 1발', en: 'BLIND ONE',
    rule: '공개 후 매 탄창 첫 1발은 LIVE/BLANK 수가 ??로 가려짐',
    counter: '클리어 보상 1.5×',
    reward: 120000, baseReward: 80000, rewardBoost: 1.5, titleId: 'ch_blindone', titleName: '반쪽 눈의 저격수',
  },
  {
    id: 'saw_festival', no: 17, name: '쇠톱 대축제', en: 'SAW FESTIVAL',
    rule: '모든 실탄 피해 ×2 상시',
    counter: '전 좌석 시작·최대 HP +3',
    reward: 95000, titleId: 'ch_sawfest', titleName: '톱날 광란',
  },
  {
    id: 'no_steal', no: 18, name: '스틸 금지령', en: 'NO STEAL',
    rule: '스틸칩 등장 없음 — 도구 강탈 봉쇄',
    counter: '보급 상자 희귀도 상승 (쇠톱·구급함·반전기·예언폰 확률 ↑)',
    reward: 90000, titleId: 'ch_nosteal', titleName: '강철 의지',
  },
  {
    id: 'double_drink', no: 19, name: '더블 드링크 (캔 2개)', en: 'DOUBLE DRINK',
    rule: '매 보급마다 음료 캔 2개 지급',
    counter: '모든 탄창 실탄 +1',
    reward: 92000, titleId: 'ch_drink2', titleName: '더블 드링크',
  },
  {
    id: 'crit_reversal', no: 20, name: '역전 크리티컬', en: 'CRITICAL REVERSAL',
    rule: 'HP 1일 때 실탄 피해 ×2',
    counter: '클리어 보상 1.6×',
    reward: 128000, baseReward: 80000, rewardBoost: 1.6, titleId: 'ch_crit', titleName: '크리티컬 마스터',
  },
];

export const CHALLENGE_TITLES = DAILY_CHALLENGES.reduce((m, c) => { m[c.id] = { id: c.titleId, name: c.titleName }; return m; }, {});

// 00:00 KST rotation: deterministic daily index (cycles through all 10 in order).
export function dailyChallengeIndex(dayKey = kstDay()) {
  const ms = Date.parse(`${dayKey}T00:00:00+09:00`);
  const dayNum = Math.floor((Number.isFinite(ms) ? ms : Date.now()) / 86400000);
  return ((dayNum % DAILY_CHALLENGES.length) + DAILY_CHALLENGES.length) % DAILY_CHALLENGES.length;
}

export function todayChallenge(now = Date.now()) {
  const dayKey = kstDay(now);
  const idx = dailyChallengeIndex(dayKey);
  const c = DAILY_CHALLENGES[idx];
  return Object.assign({}, c, { index: idx, dayKey });
}

export function challengeById(id) {
  return DAILY_CHALLENGES.find((c) => c.id === id) || null;
}

export function challengeRewardText(c) {
  return `+${fmt(c.reward)} CHIPS`;
}

// ---------------- engine modifiers (solo) ----------------

// HP scale per challenge (both sides symmetric).
export function challengeHp(baseHp, id) {
  switch (id) {
    case 'top_dmg_x3': return Math.max(baseHp * 2, baseHp + 3);
    case 'live_hell': case 'pill_allin': case 'cuff_brawl': return baseHp + 2;
    case 'no_heal': return baseHp + 3;
    case 'live_flood': return baseHp + 1;
    case 'mega_mag10': return baseHp + 2;
    case 'saw_festival': return baseHp + 3;
    default: return baseHp;
  }
}

// Live shell damage multiplier.
export function challengeDamage(baseDmg, id) {
  return id === 'top_dmg_x3' ? baseDmg * 3 : baseDmg;
}

// Extra supply items per reload (+1 for STEAL PARTY / HEAVY MAG / LIVE FLOOD).
export function challengeItemBonus(id) {
  return (id === 'steal_party' || id === 'heavy_mag' || id === 'live_flood') ? 1 : 0;
}

// Extra live shells added to every magazine (LIVE FLOOD / DOUBLE DRINK counter-balance).
export function challengeLiveBonus(id) {
  return (id === 'live_flood' || id === 'double_drink') ? 1 : 0;
}

// Per-turn extra chip multiplier (NO CUFFS counter-balance → turn 1.2×).
export function challengeTurnChipMult(id) {
  return id === 'no_cuffs' ? 1.2 : 1;
}

// Pool filter (NO HEAL removes medkit + expired medicine; NO CUFFS removes cuffs/jammer; NO STEAL removes steal chip).
export function challengePool(basePool, id) {
  if (id === 'no_heal') return basePool.filter((k) => k !== 'charge' && k !== 'pill');
  if (id === 'no_cuffs') return basePool.filter((k) => k !== 'cuffs' && k !== 'jammer');
  if (id === 'no_steal') return basePool.filter((k) => k !== 'steal');
  return basePool.slice();
}

// Weighted item draw — each challenge's "chance ↑" counter-balance.
const ITEM_WEIGHT_BOOST = {
  top_dmg_x3: { charge: 3 },
  live_hell: { magnifier: 3, drink: 3, invert: 3 },
  no_heal: { cuffs: 3, magnifier: 3, steal: 2, phone: 2 },
  invert_x2: { invert: 2 },
  time_12s: {},
  pill_allin: { pill: 3 },
  blind_mag: { magnifier: 2, phone: 2 },
  steal_party: { steal: 4 },
  cuff_brawl: { cuffs: 4 },
  heavy_mag: {},
  // v3.4
  live_flood: { drink: 2, magnifier: 2 },
  no_cuffs: { saw: 2, invert: 2, phone: 2 },
  mega_mag10: { drink: 2, invert: 2 },
  one_tool_turn: { saw: 2, charge: 2, invert: 2 },
  low_hp_fury: { charge: 2 },
  blind_one: { magnifier: 2, phone: 2 },
  saw_festival: { charge: 2, drink: 2 },
  no_steal: { saw: 2, charge: 2, invert: 2, phone: 2 },
  double_drink: {},
  crit_reversal: { magnifier: 2, drink: 2, invert: 2 },
};

export function itemWeightFor(id, key) {
  const w = ITEM_WEIGHT_BOOST[id];
  if (!w) return 1;
  return Math.max(1, Number(w[key]) || 1);
}

// Weighted pick from a pool (pool = array of item keys). Uses Math.random by default; QA may pass rng.
export function pickChallengeItem(pool, id, rng = Math.random) {
  if (!pool || !pool.length) return null;
  const ws = pool.map((k) => itemWeightFor(id, k));
  const total = ws.reduce((a, b) => a + b, 0);
  let r = rng() * total;
  for (let i = 0; i < pool.length; i++) {
    r -= ws[i];
    if (r < 0) return pool[i];
  }
  return pool[pool.length - 1];
}

// Guaranteed items for a supply deal (applies to BOTH sides symmetrically).
//   reloadInRound: 0 on the first reload of the round, 1+ on later reloads.
//   rerollInvert: pick between phone / magnifier (INVERTER ×2 round-start guarantee).
export function challengeGuaranteed(id, reloadInRound, rng = Math.random) {
  const out = [];
  if (id === 'invert_x2' && reloadInRound === 0) out.push(rng() < 0.5 ? 'phone' : 'magnifier');
  if (id === 'pill_allin' && reloadInRound === 0) out.push('charge');
  if (id === 'blind_mag') { out.push('magnifier'); out.push('phone'); }
  if (id === 'low_hp_fury') out.push('charge'); // 회복약 +1 보급
  if (id === 'double_drink') out.push('drink'); // 더블 드링크: 캔 2개(복사 배수) 지급
  return out;
}

// Supply copy multiplier for a dealt item (INVERTER ×2 → each inverter pick grants 2 · DOUBLE DRINK → 2 cans).
export function challengeItemCopies(id, key) {
  if (id === 'invert_x2' && key === 'invert') return 2;
  if (id === 'double_drink' && key === 'drink') return 2;
  return 1;
}

// Custom load tables for challenges that reshape the magazine.
const CHALLENGE_LOADS = {
  live_hell: {
    1: [[3, 1], [2, 1], [3, 2], [4, 1]],
    2: [[4, 1], [4, 2], [5, 1], [3, 2]],
    3: [[5, 2], [5, 3], [6, 2], [4, 2], [6, 1]],
  },
  heavy_mag: {
    1: [[3, 2], [2, 3], [4, 2], [2, 4], [3, 3]],
    2: [[4, 3], [3, 4], [4, 4], [5, 3], [3, 5]],
    3: [[4, 4], [5, 3], [3, 5], [5, 2], [4, 3]],
  },
  // v3.4 — MEGA MAG 10: up to 10 shells per magazine (5L5B ~ 8L2B)
  mega_mag10: {
    1: [[5, 5], [6, 4], [4, 6], [7, 3], [5, 4]],
    2: [[6, 4], [5, 5], [7, 3], [4, 6], [6, 3], [8, 2]],
    3: [[6, 4], [5, 5], [7, 3], [8, 2], [4, 6], [6, 3], [5, 4]],
  },
};

export function challengeLoads(id, round) {
  const t = CHALLENGE_LOADS[id];
  if (!t) return null;
  return t[Math.max(1, Math.min(3, Number(round) || 1))] || null;
}

// ---------------- daily clear claim (first clear per KST day) ----------------
export function challengeClearedToday(state, dayKey = kstDay()) {
  const dc = state && state.profile && state.profile.dailyChallenge;
  return !!(dc && dc.lastDay === dayKey);
}

export function claimDailyChallengeClear(state, dayKey = kstDay(), chOverride = null) {
  const c = todayChallenge();
  const challenge = (chOverride && chOverride.id && challengeById(chOverride.id)) ? (challengeById(chOverride.id).dayKey ? challengeById(chOverride.id) : Object.assign({}, challengeById(chOverride.id), { dayKey })) : (challengeById(c.id) ? c : todayChallenge());
  if (!state || !state.profile) return { first: false };
  const dc = state.profile.dailyChallenge || (state.profile.dailyChallenge = { lastDay: null, totalClears: 0, lastReward: 0 });
  if (dc.lastDay === dayKey) {
    dc.totalClears = (Number(dc.totalClears) || 0) + 1;
    state.save();
    state.emit();
    return { first: false, challenge };
  }
  dc.lastDay = dayKey;
  dc.totalClears = (Number(dc.totalClears) || 0) + 1;
  dc.lastReward = challenge.reward;
  dc.lastTitle = challenge.titleId;
  state.grant(challenge.reward, 'challenge', `일일 챌린지 첫 클리어 · ${challenge.name} (+${fmt(challenge.reward)} CHIPS)`);
  let titleNew = false;
  try { titleNew = state.grantItem('title', challenge.titleId, `일일 챌린지 한정 칭호 · ${challenge.titleName}`); } catch (_) {}
  state.save();
  state.emit();
  return { first: true, chips: challenge.reward, title: { id: challenge.titleId, name: challenge.titleName, newly: !!titleNew }, challenge };
}
