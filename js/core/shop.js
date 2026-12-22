// BLUFF CLUB v2.2 — VIP SHOP catalog: 3D-native Buckshot cosmetics only (zero ♠ card items).
//   felt   : table felt themes (3D table mat + 4P round turntable)
//   finish : Remington 870 shotgun material/tint finishes
//   crt    : CRT monitor phosphor colors (health bolts, LIVE/BLANK, round banner)
//   title  : nickname titles + avatar frames
// Daily deals (KST 00:00 rotation, 20~35% OFF) are derived automatically from every priced item below.

import { kstDay } from './util.js';

export const SHOP_CATS = ['felt', 'finish', 'crt', 'title'];

export const SHOP = {
  felt: {
    cat: 'felt',
    en: 'TABLE FELT THEME',
    kr: '테이블 펠트 테마',
    desc: '3D 테이블 매트와 4인용 원형 테이블의 펠트 색조를 바꿔요.',
    items: [
      { id: 'emerald', name: '클래식 에메랄드', en: 'CLASSIC EMERALD', price: 0 },
      { id: 'burgundy', name: '블러드 버건디', en: 'BLOOD BURGUNDY', price: 6000 },
      { id: 'obsidian', name: '옵시디언 블랙', en: 'OBSIDIAN BLACK', price: 14000 },
      { id: 'brass', name: '브라스 빈티지', en: 'BRASS VINTAGE', price: 26000 },
      { id: 'navy', name: '딥 네이비', en: 'DEEP NAVY', price: 44000 },
    ],
  },
  finish: {
    cat: 'finish',
    en: 'SHOTGUN FINISH',
    kr: '샷건 스킨',
    desc: '테이블 위 Remington 870 3D 샷건의 재질과 틴트를 바꿔요.',
    items: [
      { id: 'gunmetal', name: '오리지널 건메탈', en: 'ORIGINAL GUNMETAL', price: 0 },
      { id: 'matte', name: '매트 블랙 택티컬', en: 'MATTE BLACK TACTICAL', price: 7000 },
      { id: 'gold', name: '앤틱 골드 인그레이빙', en: 'ANTIQUE GOLD ENGRAVED', price: 20000 },
      { id: 'rust', name: '녹슨 인더스트리얼', en: 'RUSTED INDUSTRIAL', price: 38000 },
    ],
  },
  crt: {
    cat: 'crt',
    en: 'CRT MONITOR COLOR',
    kr: 'CRT 모니터 컬러',
    desc: 'CRT 모니터의 형광 인광 색을 바꿔요 — 체력 ⚡ · LIVE/BLANK · 라운드 배너까지.',
    items: [
      { id: 'emerald', name: '형광 에메랄드', en: 'PHOSPHOR EMERALD', price: 0 },
      { id: 'amber', name: '앰버 올드터미널', en: 'AMBER OLD TERMINAL', price: 5000 },
      { id: 'crimson', name: '크림슨 알람', en: 'CRIMSON ALARM', price: 15000 },
      { id: 'cyan', name: '아이스 시안', en: 'ICE CYAN', price: 28000 },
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
      { id: 'deadeye', name: '백발백중', en: 'DEADEYE', price: 10000 },
      { id: 'lastshot', name: '마지막 한 발', en: 'LAST SHOT', price: 16000 },
      { id: 'master', name: '블러프 마스터', en: 'BLUFF MASTER', price: 22000 },
      { id: 'undertaker', name: '밤의 장의사', en: 'NIGHT UNDERTAKER', price: 30000 },
      { id: 'allin', name: '올인의 화신', en: 'ALL-IN AVATAR', price: 50000 },
      { id: 'plague', name: '역병 의사', en: 'PLAGUE DOCTOR', price: 70000 },
      { id: 'midnight', name: '자정의 테이블', en: 'MIDNIGHT TABLE', price: 95000 },
      { id: 'legend', name: 'VIP 레전드', en: 'VIP LEGEND', price: 120000 },
    ],
  },
};

export function defaultShop() {
  return {
    owned: {
      felt: ['emerald'],
      finish: ['gunmetal'],
      crt: ['emerald'],
      title: ['rookie'],
    },
    equipped: {
      felt: 'emerald',
      finish: 'gunmetal',
      crt: 'emerald',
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
