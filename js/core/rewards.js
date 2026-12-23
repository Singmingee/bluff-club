// BLUFF CLUB v2.5 — daily attendance roulette prize pool (#31270/#31463/#31485/#31496)
// and mini-game payout helpers (Hi-Low / Russian Roulette #31518).

import { SHOP, shopItem, RARITY } from './shop.js?v=3.2.2';

// 24 wheel segments. Weight = relative chance; normalised by `rouletteOdds()`.
// Chips: 3,000 ~ 60,000 · skins: common → rare → epic → mythic (0.1~0.5 %) · 4 roulette-only titles.
export const ROULETTE_SEGMENTS = [
  { id: 'c3000', type: 'chips', amount: 3000, short: '3,000', weight: 19 },
  { id: 'c5000', type: 'chips', amount: 5000, short: '5,000', weight: 17 },
  { id: 'c10000', type: 'chips', amount: 10000, short: '10,000', weight: 13 },
  { id: 'c20000', type: 'chips', amount: 20000, short: '20,000', weight: 9 },
  { id: 'c35000', type: 'chips', amount: 35000, short: '35,000', weight: 5.5 },
  { id: 'c60000', type: 'chips', amount: 60000, short: '60,000', weight: 3 },
  { id: 'crt_amber', type: 'item', cat: 'crt', itemId: 'amber', short: '앰버 CRT', weight: 3.0 },
  { id: 'crt_crimson', type: 'item', cat: 'crt', itemId: 'crimson', short: '크림슨 CRT', weight: 2.1 },
  { id: 'crt_cyan', type: 'item', cat: 'crt', itemId: 'cyan', short: '아이스 시안', weight: 1.2 },
  { id: 'finish_matte', type: 'item', cat: 'finish', itemId: 'matte', short: '매트 샷건', weight: 2.4 },
  { id: 'finish_gold', type: 'item', cat: 'finish', itemId: 'gold', short: '골드 샷건', weight: 1.3 },
  { id: 'finish_rust', type: 'item', cat: 'finish', itemId: 'rust', short: '녹슨 샷건', weight: 0.8 },
  { id: 'cardskin_vintage', type: 'item', cat: 'cardskin', itemId: 'vintage', short: '빈티지 카드', weight: 2.0 },
  { id: 'cardskin_anime', type: 'item', cat: 'cardskin', itemId: 'anime', short: '애니 카드', weight: 1.1 },
  { id: 'cardskin_cyberpunk', type: 'item', cat: 'cardskin', itemId: 'cyberpunk', short: '다크 사이버 카드', weight: 0.7 },
  { id: 'mask_gas_black', type: 'item', cat: 'mask', itemId: 'gas_black', short: '방독면 블랙', weight: 1.4 },
  { id: 'mask_gas_orange', type: 'item', cat: 'mask', itemId: 'gas_orange', short: '방독면 오렌지', weight: 1.0 },
  { id: 'mask_gas_skull', type: 'item', cat: 'mask', itemId: 'gas_skull', short: '방독면 해골', weight: 0.7 },
  { id: 'mask_gas_clown', type: 'item', cat: 'mask', itemId: 'gas_clown', short: '매드클라운', weight: 0.55 },
  { id: 'mask_oni_metallic', type: 'item', cat: 'mask', itemId: 'oni_metallic', short: '메탈릭 오니', weight: 0.42 },
  { id: 'gun_tactical', type: 'item', cat: 'gunmodel', itemId: 'tactical_pump', short: '택티컬 펌프', weight: 0.4 },
  { id: 'gun_benelli', type: 'item', cat: 'gunmodel', itemId: 'benelli_m4', short: '베넬리 M4', weight: 0.32 },
  { id: 'title_fate', type: 'item', cat: 'title', itemId: 'fate_gambler', short: '운명의 도박사', weight: 0.48, title: true },
  { id: 'title_ghost', type: 'item', cat: 'title', itemId: 'cellar_ghost', short: '지하실의 유령', weight: 0.4, title: true },
  { id: 'title_hand', type: 'item', cat: 'title', itemId: 'gold_hand', short: '황금 손', weight: 0.34, title: true },
  { id: 'title_ruler', type: 'item', cat: 'title', itemId: 'roulette_ruler', short: '룰렛 지배자', weight: 0.28, title: true },
  { id: 'gun_r870', type: 'item', cat: 'gunmodel', itemId: 'r870_police', short: 'R870 폴리스', weight: 0.26 },
  { id: 'mask_samurai', type: 'item', cat: 'mask', itemId: 'oni_samurai', short: '사무라이 오니', weight: 0.34 },
  { id: 'gun_winchester', type: 'item', cat: 'gunmodel', itemId: 'winchester1887', short: '윈체스터 1887', weight: 0.2 },
  { id: 'mask_hannya', type: 'item', cat: 'mask', itemId: 'hannya', short: '한냐 스컬', weight: 0.13 },
];

export const ROULETTE_TOTAL = ROULETTE_SEGMENTS.reduce((a, s) => a + s.weight, 0);

export function rouletteOdds() {
  return ROULETTE_SEGMENTS.map((s, i) => ({ index: i, id: s.id, type: s.type, short: s.short, pct: (s.weight / ROULETTE_TOTAL) * 100 }));
}

export const DUP_CHIPS = { common: 20000, rare: 40000, epic: 80000, mythic: 150000 };
export const ALL_OWNED_CHIPS = 60000;

function ownedSet(state, cat) {
  const shop = state.profile.shop;
  return new Set((shop && shop.owned && shop.owned[cat]) || []);
}

// All purchasable/roulette skins (masks, gun models, card skins, finishes, CRT, limited titles)
export function allSkinsOwned(state) {
  for (const cat of ['crt', 'finish', 'mask', 'gunmodel', 'cardskin']) {
    const owned = ownedSet(state, cat);
    for (const it of SHOP[cat].items) if (!owned.has(it.id)) return false;
  }
  const titles = ownedSet(state, 'title');
  for (const it of SHOP.title.items) if (it.limited && !titles.has(it.id)) return false;
  return true;
}

// Weighted roll. Streak (consecutive attendance days) gives a small jackpot weight bonus (capped +20%).
export function rollRoulette(state, rng = Math.random) {
  const streak = Number(state.rouletteStreak ? state.rouletteStreak() : 0) || 0;
  const bonus = streak >= 2 ? Math.min(1.2, 1 + 0.03 * (streak - 1)) : 1;
  const weights = ROULETTE_SEGMENTS.map((s) => {
    const hi = s.type === 'item' || (s.type === 'chips' && s.amount >= 35000);
    return hi ? s.weight * bonus : s.weight;
  });
  const total = weights.reduce((a, b) => a + b, 0);
  let r = rng() * total;
  let idx = 0;
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i];
    if (r <= 0) { idx = i; break; }
  }
  const seg = ROULETTE_SEGMENTS[idx];
  return { segIndex: idx, prize: resolvePrize(state, seg) };
}

export function resolvePrize(state, seg) {
  if (seg.type === 'chips') return { type: 'chips', amount: seg.amount, name: `${seg.amount.toLocaleString()} CHIPS`, short: seg.short, segId: seg.id };
  const item = shopItem(seg.cat, seg.itemId);
  if (!item) return { type: 'chips', amount: 5000, name: '5,000 CHIPS', short: '5,000', segId: seg.id };
  const owned = ownedSet(state, seg.cat).has(seg.itemId);
  const rarity = item.rarity || (seg.cat === 'title' ? 'mythic' : 'common');
  if (allSkinsOwned(state)) {
    return { type: 'chips', amount: ALL_OWNED_CHIPS, name: `${ALL_OWNED_CHIPS.toLocaleString()} CHIPS (전 스킨 보유 보너스)`, short: '60,000', segId: seg.id, substitute: true };
  }
  if (owned) {
    const amt = DUP_CHIPS[rarity] || 20000;
    return { type: 'chips', amount: amt, name: `${item.name} 중복 → ${amt.toLocaleString()} CHIPS`, short: `${amt.toLocaleString()}`, segId: seg.id, substitute: true };
  }
  return {
    type: 'item', cat: seg.cat, itemId: seg.itemId,
    name: item.name, short: seg.short, segId: seg.id,
    rarity, limited: !!item.limited, title: seg.cat === 'title',
    rarityKr: (RARITY[rarity] || RARITY.common).kr,
  };
}

// ---------------- Hi-Low (High-Low) ----------------
export const HILO_MULTS = [1.9, 2.25, 2.65, 3.1, 3.7, 4.4, 5.3, 6.4, 7.8, 10.0];
export function hiloMult(streak) {
  return HILO_MULTS[Math.min(HILO_MULTS.length - 1, Math.max(0, streak - 1))];
}

// ---------------- Russian Roulette ----------------
export function rrOdds(chambersLeft, liveLeft) {
  if (chambersLeft <= 0) return 0;
  return liveLeft / chambersLeft;
}

// 52-card deck helpers for Hi-Low (rank 1..13, suit 0..3)
export function freshDeck(rng = Math.random) {
  const cards = [];
  for (let r = 1; r <= 13; r++) for (let s = 0; s < 4; s++) cards.push({ r, s });
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
}
export const RANK_LABEL = { 1: 'A', 11: 'J', 12: 'Q', 13: 'K' };
export const SUIT_LABEL = ['clubs', 'diamonds', 'hearts', 'spades'];
export const SUIT_SYMBOL = ['♣', '♦', '♥', '♠'];
export function cardLabel(c) {
  return `${RANK_LABEL[c.r] || c.r}${SUIT_SYMBOL[c.s]}`;
}
// v2.6 #33061: GLB card meshes are named ace_of_* / jack_of_* / queen_of_* / king_of_* (not A_of_*) —
// before, face cards (A/J/Q/K) matched no mesh and Hi-Low showed an empty table for them.
const RANK_GLB = { 1: 'ace', 11: 'jack', 12: 'queen', 13: 'king' };
export function cardName(c) {
  return `${RANK_GLB[c.r] || c.r}_of_${SUIT_LABEL[c.s]}`;
}
