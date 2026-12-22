// BLUFF CLUB — VIP SHOP catalog, daily deals (KST 00:00 rotation) & cosmetic helpers (pure CSS previews)

import { kstDay } from './util.js';

export const SHOP_CATS = ['felt', 'cardBack', 'dice', 'title'];

export const SHOP = {
  felt: {
    cat: 'felt',
    en: 'TABLE FELT THEME',
    kr: '테이블 펠트 테마',
    desc: '모든 게임 테이블의 펠트 레이아웃을 즉시 바꿔요.',
    items: [
      { id: 'emerald', name: '클래식 에메랄드', en: 'CLASSIC EMERALD', price: 0 },
      { id: 'obsidian', name: '옵시디언 골드', en: 'OBSIDIAN GOLD', price: 5000 },
      { id: 'crimson', name: '크림슨 벨벳', en: 'CRIMSON VELVET', price: 15000 },
      { id: 'sapphire', name: '로열 사파이어', en: 'ROYAL SAPPHIRE', price: 35000 },
    ],
  },
  cardBack: {
    cat: 'cardBack',
    en: 'CARD BACK DESIGN',
    kr: '카드 뒷면 디자인',
    desc: '하이로우 러시 등 카드 게임의 뒷면 패턴을 바꿔요.',
    items: [
      { id: 'gold', name: '골드 모노그램', en: 'GOLD MONOGRAM', price: 0 },
      { id: 'diamond', name: '블랙 다이아', en: 'BLACK DIAMOND', price: 4000 },
      { id: 'emerald', name: '에메랄드 라인', en: 'EMERALD LINE', price: 12000 },
      { id: 'crown', name: '크림슨 크라운', en: 'CRIMSON CROWN', price: 30000 },
    ],
  },
  dice: {
    cat: 'dice',
    en: 'DICE & CYLINDER SKIN',
    kr: '주사위 · 실린더 스킨',
    desc: '게임 테이블의 주사위와 러시안 룰렛 실린더를 바꿔요.',
    items: [
      { id: 'leather', name: '다크 레더', en: 'DARK LEATHER', price: 0 },
      { id: 'gold', name: '브러시드 골드', en: 'BRUSHED GOLD', price: 8000 },
      { id: 'chrome', name: '옵시디언 크롬', en: 'OBSIDIAN CHROME', price: 25000 },
    ],
  },
  title: {
    cat: 'title',
    en: 'TITLE & AVATAR FRAME',
    kr: '칭호 · 아바타 테두리',
    desc: '헤더 · 랭킹 · 멀티 룸에서 닉네임 옆에 표시되는 칭호와 아바타 테두리.',
    items: [
      { id: 'rookie', name: '신입 도박사', en: 'ROOKIE', price: 0 },
      { id: 'heart', name: '강심장', en: 'IRON HEART', price: 6000 },
      { id: 'master', name: '블러프 마스터', en: 'BLUFF MASTER', price: 18000 },
      { id: 'allin', name: '올인의 화신', en: 'ALL-IN AVATAR', price: 50000 },
      { id: 'legend', name: 'VIP 레전드', en: 'VIP LEGEND', price: 120000 },
    ],
  },
};

export function defaultShop() {
  return {
    owned: {
      felt: ['emerald'],
      cardBack: ['gold'],
      dice: ['leather'],
      title: ['rookie'],
    },
    equipped: {
      felt: 'emerald',
      cardBack: 'gold',
      dice: 'leather',
      title: 'rookie',
    },
  };
}

export function shopItem(cat, id) {
  const c = SHOP[cat];
  if (!c) return null;
  return c.items.find((i) => i.id === id) || null;
}

export function normalizeShop(saved) {
  const base = defaultShop();
  if (!saved || typeof saved !== 'object') return base;
  for (const cat of SHOP_CATS) {
    const owned = new Set(base.owned[cat]);
    if (saved.owned && Array.isArray(saved.owned[cat])) {
      for (const id of saved.owned[cat]) {
        if (shopItem(cat, id)) owned.add(id);
      }
    }
    base.owned[cat] = Array.from(owned);
    const eq = saved.equipped && saved.equipped[cat];
    if (eq && shopItem(cat, eq) && base.owned[cat].includes(eq)) base.equipped[cat] = eq;
  }
  return base;
}

export function titleIdOf(profile) {
  const id = profile && profile.shop && profile.shop.equipped && profile.shop.equipped.title;
  return shopItem('title', id) ? id : 'rookie';
}

export function titleTextOf(profile) {
  return shopItem('title', titleIdOf(profile)).name;
}

// ---------------- Daily Deals (오늘의 특가) — deterministic rotation at 00:00 KST ----------------

const DEAL_POOL = [];
for (const cat of SHOP_CATS) {
  for (const it of SHOP[cat].items) {
    if (it.price > 0) DEAL_POOL.push({ cat, id: it.id, original: it.price });
  }
}

function hashStr(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function rngFrom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function getDailyDeals(dayKey = kstDay()) {
  const rnd = rngFrom(hashStr('bluffclub-deal|' + dayKey));
  const count = 1 + Math.floor(rnd() * 2); // 1 or 2 deals per day
  const pool = DEAL_POOL.slice();
  const deals = [];
  for (let n = 0; n < count && pool.length; n++) {
    const idx = Math.floor(rnd() * pool.length);
    const pick = pool.splice(idx, 1)[0];
    const pct = 20 + Math.floor(rnd() * 16); // 20% ~ 35%
    const sale = Math.max(100, Math.round((pick.original * (100 - pct)) / 100 / 100) * 100);
    deals.push({ cat: pick.cat, id: pick.id, original: pick.original, percent: pct, price: sale, dayKey });
  }
  return deals;
}

export function dealFor(cat, id, dayKey = kstDay()) {
  const d = getDailyDeals(dayKey).find((x) => x.cat === cat && x.id === id);
  return d || null;
}

// Effective price today (applies the daily deal discount when active).
export function effectivePrice(cat, id, dayKey = kstDay()) {
  const item = shopItem(cat, id);
  if (!item) return 0;
  const deal = item.price > 0 ? dealFor(cat, id, dayKey) : null;
  return deal ? deal.price : Math.max(0, Number(item.price) || 0);
}

// Milliseconds until the next 00:00 KST (daily deal rotation).
export function msUntilKstMidnight(now = Date.now()) {
  const KST = 9 * 3600 * 1000;
  const dayMs = 24 * 3600 * 1000;
  const kstNow = now + KST;
  const nextMidnightKst = (Math.floor(kstNow / dayMs) + 1) * dayMs;
  return Math.max(0, nextMidnightKst - kstNow);
}

export function fmtCountdown(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return [h, m, s].map((v) => String(v).padStart(2, '0')).join(':');
}
