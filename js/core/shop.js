// BLUFF CLUB — VIP SHOP catalog & cosmetic helpers (pure CSS previews, no external images)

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
    desc: '라이어스 다이스의 주사위와 러시안 룰렛 실린더를 바꿔요.',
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
