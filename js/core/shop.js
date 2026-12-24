// BLUFF CLUB v2.5 — VIP SHOP catalog: 3D-native Buckshot cosmetics.
//   title    : nickname titles + avatar frames (incl. 4 roulette-only limited titles, not purchasable)
//   crt      : CRT monitor phosphor colors
//   finish   : Remington 870 shotgun material/tint finishes (SHOTGUN FINISH)
//   mask     : 3D gas / oni / hannya masks (MASK SKIN) — applied to multiplayer + dealer figures
//   gunmodel : 3D shotgun models (SHOTGUN MODEL) — Box3-normalised to the base Remington 870
//   cardskin : 3D playing card deck themes (CARD SKIN) — Hi-Low minigame
// v2.5 #31687/#31698 price order: title < CRT < shotgun finish < new 3D masks / shotgun models.
// Daily deals (KST 00:00 rotation, 20~35% OFF) are derived automatically from every priced item below.

import { kstDay } from './util.js?v=3.5.1';

// v2.6 #33050: 3D skins first (SHOTGUN MODEL · MASK SKIN · CARD SKIN), TITLE & AVATAR FRAME moved to the very bottom
// v3.0: ITEM SKIN — 11 real 3D item skins (돋보기 · 쇠톱 · 예언폰 · 구급함 · 재머 · 음료 캔 · 수갑 · 스틸칩 · 약 · 반전기 · 리모트)
// v3.5.1 (#39067/#39084): AVATAR — 13 3D-rendered profile avatars sold by rarity tier (40,000 ~ 200,000 chips)
export const SHOP_CATS = ['itemskin', 'gunmodel', 'mask', 'cardskin', 'avatar', 'emote', 'finish', 'crt', 'theme', 'title'];
// v3.4.1 #38177/#38194 — basement room & lighting mood themes sold in the shop (THEME category).
// Free defaults: basement (room) & tungsten (mood) — always owned, never sold.
export const THEME_DEFAULTS = { room: 'basement', mood: 'tungsten' };
export const THEME_ROOM_IDS = ['basement', 'warehouse', 'bunker', 'wine_cellar'];
export const THEME_MOOD_IDS = ['tungsten', 'fluorescent', 'bloodmoon'];

export const RARITY = {
  common: { kr: '일반', en: 'COMMON', cls: 'r-common' },
  rare: { kr: '희귀', en: 'RARE', cls: 'r-rare' },
  epic: { kr: '초희귀', en: 'EPIC', cls: 'r-epic' },
  mythic: { kr: '신화', en: 'MYTHIC', cls: 'r-mythic' },
};

export const SHOP = {
  // v3.0 ITEM SKIN (#35204/#35286): each base item stays free — one real CC BY 3D skin per item slot.
  // `slot` = in-game item slot key (multi cuffs slot = 재머 · solo cuffs slot = 수갑).
  itemskin: {
    cat: 'itemskin',
    en: 'ITEM SKIN',
    kr: '아이템 3D 스킨',
    desc: '테이블과 1인칭 사용 모션에 실제로 적용되는 11종 아이템 3D 스킨. 기본 아이템은 무료이며, 장착한 스킨은 전용 사용 모션과 함께 동작합니다. 카드의 [모션 미리보기]로 스킨 전용 사용 모션을 3D 뷰어에서 바로 재생해 보세요.',
    items: [
      { id: 'pill_rx', slot: 'pill', forItem: '유효기간 지난 약', name: '주황 처방 약병', en: 'PRESCRIPTION BOTTLE', price: 150000, rarity: 'common', file: 'items/skin_pill_prescription.glb' },
      { id: 'drink_metal', slot: 'drink', forItem: '음료 캔', name: '브러시드 알루미늄 캔', en: 'BRUSHED ALUMINUM CAN', price: 150000, rarity: 'common', file: 'items/skin_drink_metal_can.glb' },
      { id: 'magnifier_vintage', slot: 'magnifier', forItem: '돋보기', name: '빈티지 골드 돋보기', en: 'VINTAGE MAGNIFIER', price: 150000, rarity: 'rare', file: 'items/skin_magnifier_vintage.glb' },
      { id: 'cuffs_police', slot: 'cuffs', forItem: '수갑', name: '영국 경찰 수갑', en: 'POLICE HANDCUFFS', price: 150000, rarity: 'rare', file: 'items/skin_cuffs_police.glb' },
      { id: 'phone_nokia', slot: 'phone', forItem: '예언폰', name: '노키아 2720 플립폰', en: 'NOKIA 2720 FLIP', price: 150000, rarity: 'rare', file: 'items/skin_phone_nokia.glb' },
      { id: 'medkit_tactical', slot: 'charge', forItem: '구급함', name: '택티컬 군용 구급함', en: 'TACTICAL MEDKIT', price: 150000, rarity: 'rare', file: 'items/skin_medkit_tactical.glb' },
      { id: 'jammer_radio', slot: 'jammer', forItem: '재머', name: '사막색 전술 무전기', en: 'TACTICAL RADIO', price: 150000, rarity: 'rare', file: 'items/skin_jammer_tactical_radio.glb' },
      { id: 'invert_switchboard', slot: 'invert', forItem: '반전기', name: '공업용 스위치보드', en: 'INDUSTRIAL SWITCHBOARD', price: 150000, rarity: 'epic', file: 'items/skin_inverter_switchboard.glb' },
      { id: 'steal_syringe', slot: 'steal', forItem: '스틸칩', name: '유리·스틸 주사기', en: 'GLASS SYRINGE', price: 150000, rarity: 'epic', file: 'items/skin_adrenaline_syringe.glb' },
      { id: 'remote_m57', slot: 'remote', forItem: '리모트', name: 'M57 기폭 장치', en: 'M57 DETONATOR', price: 150000, rarity: 'epic', file: 'items/skin_remote_m57.glb' },
      { id: 'saw_rusted', slot: 'saw', forItem: '쇠톱', name: '녹슨 다크 쇠톱', en: 'RUSTED HACKSAW', price: 150000, rarity: 'mythic', file: 'items/skin_saw_rusted.glb' },
    ],
  },
  // v3.4.1 #38177/#38194: THEME — basement rooms (3) & lighting moods (2) unlocked by purchase
  theme: {
    cat: 'theme',
    en: 'BASEMENT THEME',
    kr: '지하실 · 조명 테마',
    desc: '지하실 공간 3종과 조명 무드 2종을 해금하는 테마 컬렉션. 기본 지하실 · 기본 텅스텐은 무료이며, 구매한 테마는 설정(SETTINGS)에서 즉시 전환됩니다.',
    items: [
      { id: 'fluorescent', kind: 'mood', name: '냉광 형광등', en: 'FLUORESCENT', price: 80000, rarity: 'rare', desc: '초록 공포' },
      { id: 'bloodmoon', kind: 'mood', name: '블러드 문', en: 'BLOOD MOON', price: 120000, rarity: 'epic', desc: '붉은 비상등' },
      { id: 'warehouse', kind: 'room', name: '버려진 창고', en: 'ABANDONED WAREHOUSE', price: 1000000, rarity: 'epic', desc: '깨진 창 · 매다는 등' },
      { id: 'bunker', kind: 'room', name: '지하 벙커', en: 'UNDERGROUND BUNKER', price: 1000000, rarity: 'mythic', desc: '콘크리트 · 지도 · 통신 장비' },
      { id: 'wine_cellar', kind: 'room', name: '와인 저장고', en: 'WINE CELLAR', price: 1000000, rarity: 'mythic', desc: '아치 천장 · 오크 선반' },
    ],
  },
  title: {
    cat: 'title',
    en: 'TITLE & AVATAR FRAME',
    kr: '칭호 · 아바타 테두리',
    desc: '헤더 · 랭킹 · 멀티 룸에서 닉네임 옆에 표시되는 칭호와 아바타 테두리. (룰렛 전용 한정 칭호는 상점 구매 불가)',
    items: [
      { id: 'rookie', name: '신입 도박사', en: 'ROOKIE', price: 0 },
      { id: 'heart', name: '강심장', en: 'IRON HEART', price: 20000 },
      { id: 'deadeye', name: '백발백중', en: 'DEADEYE', price: 25000 },
      { id: 'lastshot', name: '마지막 한 발', en: 'LAST SHOT', price: 30000 },
      { id: 'master', name: '블러프 마스터', en: 'BLUFF MASTER', price: 35000 },
      { id: 'undertaker', name: '밤의 장의사', en: 'NIGHT UNDERTAKER', price: 40000 },
      { id: 'allin', name: '올인의 화신', en: 'ALL-IN AVATAR', price: 45000 },
      { id: 'plague', name: '역병 의사', en: 'PLAGUE DOCTOR', price: 50000 },
      { id: 'midnight', name: '자정의 테이블', en: 'MIDNIGHT TABLE', price: 55000 },
      { id: 'legend', name: 'VIP 레전드', en: 'VIP LEGEND', price: 60000 },
      // v2.5 #31485: roulette-only limited titles (never purchasable)
      { id: 'fate_gambler', name: '운명의 도박사', en: 'FATE GAMBLER', price: 0, limited: true, rarity: 'mythic' },
      { id: 'cellar_ghost', name: '지하실의 유령', en: 'CELLAR GHOST', price: 0, limited: true, rarity: 'mythic' },
      { id: 'gold_hand', name: '황금 손', en: 'GOLDEN HAND', price: 0, limited: true, rarity: 'mythic' },
      { id: 'roulette_ruler', name: '룰렛 지배자', en: 'ROULETTE RULER', price: 0, limited: true, rarity: 'mythic' },
      // v3.2 #36281: daily special-rule challenge — 10 exclusive limited titles (first clear of the day)
      { id: 'ch_ripper', name: '톱날 학살자', en: 'RIPPER', price: 0, limited: true, limitedBy: 'challenge', rarity: 'mythic' },
      { id: 'ch_survivor', name: '극악 생존자', en: 'LIVE HELL SURVIVOR', price: 0, limited: true, limitedBy: 'challenge', rarity: 'mythic' },
      { id: 'ch_unbroken', name: '불굴의 생존자', en: 'UNBROKEN', price: 0, limited: true, limitedBy: 'challenge', rarity: 'mythic' },
      { id: 'ch_inverter', name: '반전의 달인', en: 'INVERT MASTER', price: 0, limited: true, limitedBy: 'challenge', rarity: 'mythic' },
      { id: 'ch_12sec', name: '12초의 사수', en: 'TWELVE-SECOND MARKSMAN', price: 0, limited: true, limitedBy: 'challenge', rarity: 'mythic' },
      { id: 'ch_pharmacist', name: '약사', en: 'PHARMACIST', price: 0, limited: true, limitedBy: 'challenge', rarity: 'mythic' },
      { id: 'ch_blind', name: '눈먼 저격수', en: 'BLIND SNIPER', price: 0, limited: true, limitedBy: 'challenge', rarity: 'mythic' },
      { id: 'ch_stealer', name: '스틸 마스터', en: 'STEAL MASTER', price: 0, limited: true, limitedBy: 'challenge', rarity: 'mythic' },
      { id: 'ch_brawler', name: '난투의 승자', en: 'BRAWL CHAMPION', price: 0, limited: true, limitedBy: 'challenge', rarity: 'mythic' },
      { id: 'ch_heavy', name: '고화력 사수', en: 'HEAVY GUNNER', price: 0, limited: true, limitedBy: 'challenge', rarity: 'mythic' },
      // v3.4 — daily special-rule challenge expansion (10 new rules → 20 total) · 10 new exclusive limited titles
      { id: 'ch_volley', name: '탄막의 지배자', en: 'BULLET HELL', price: 0, limited: true, limitedBy: 'challenge', rarity: 'mythic' },
      { id: 'ch_nocuffs', name: '맨손의 달인', en: 'BARE HANDS', price: 0, limited: true, limitedBy: 'challenge', rarity: 'mythic' },
      { id: 'ch_bigmag', name: '대탄창 사수', en: 'BIG MAG MARKSMAN', price: 0, limited: true, limitedBy: 'challenge', rarity: 'mythic' },
      { id: 'ch_onetool', name: '절약의 고수', en: 'ONE-TOOL PRO', price: 0, limited: true, limitedBy: 'challenge', rarity: 'mythic' },
      { id: 'ch_fury', name: '역전의 불꽃', en: 'DESPERATE FLAME', price: 0, limited: true, limitedBy: 'challenge', rarity: 'mythic' },
      { id: 'ch_blindone', name: '반쪽 눈의 저격수', en: 'HALF-BLIND SNIPER', price: 0, limited: true, limitedBy: 'challenge', rarity: 'mythic' },
      { id: 'ch_sawfest', name: '톱날 광란', en: 'SAW FESTIVAL', price: 0, limited: true, limitedBy: 'challenge', rarity: 'mythic' },
      { id: 'ch_nosteal', name: '강철 의지', en: 'IRON WILL', price: 0, limited: true, limitedBy: 'challenge', rarity: 'mythic' },
      { id: 'ch_drink2', name: '더블 드링크', en: 'DOUBLE DRINK', price: 0, limited: true, limitedBy: 'challenge', rarity: 'mythic' },
      { id: 'ch_crit', name: '크리티컬 마스터', en: 'CRITICAL MASTER', price: 0, limited: true, limitedBy: 'challenge', rarity: 'mythic' },
      // v3.4 — DAILY JACKPOT 777 limited titles (first-time only, never purchasable)
      { id: 'jx_777', name: '777의 주인', en: 'OWNER OF 777', price: 0, limited: true, limitedBy: 'jackpot', rarity: 'mythic' },
      { id: 'jx_hunter', name: '잭팟 사냥꾼', en: 'JACKPOT HUNTER', price: 0, limited: true, limitedBy: 'jackpot', rarity: 'mythic' },
    ],
  },
  crt: {
    cat: 'crt',
    en: 'CRT MONITOR COLOR',
    kr: 'CRT 모니터 컬러',
    desc: 'CRT 모니터의 형광 인광 색을 바꿔요 — 체력 게이지 · LIVE/BLANK · 라운드 배너까지.',
    items: [
      { id: 'emerald', name: '형광 에메랄드', en: 'PHOSPHOR EMERALD', price: 0 },
      { id: 'amber', name: '앰버 올드터미널', en: 'AMBER OLD TERMINAL', price: 25000 },
      { id: 'crimson', name: '크림슨 알람', en: 'CRIMSON ALARM', price: 45000 },
      { id: 'cyan', name: '아이스 시안', en: 'ICE CYAN', price: 80000 },
    ],
  },
  finish: {
    cat: 'finish',
    en: 'SHOTGUN FINISH',
    kr: '샷건 마감',
    desc: '테이블 위 Remington 870 3D 샷건의 재질과 틴트를 바꿔요.',
    items: [
      { id: 'gunmetal', name: '오리지널 건메탈', en: 'ORIGINAL GUNMETAL', price: 0 },
      { id: 'matte', name: '매트 블랙 택티컬', en: 'MATTE BLACK TACTICAL', price: 35000 },
      { id: 'gold', name: '앤틱 골드 인그레이빙', en: 'ANTIQUE GOLD ENGRAVED', price: 75000 },
      { id: 'rust', name: '녹슨 인더스트리얼', en: 'RUSTED INDUSTRIAL', price: 120000 },
    ],
  },
  mask: {
    cat: 'mask',
    en: 'MASK SKIN',
    kr: '가면 스킨',
    desc: '멀티플레이 아바타와 3D 테이블 딜러가 쓰는 실사 3D 가면. 출석 룰렛 잭팟으로도 해금됩니다.',
    items: [
      { id: 'gas_black', name: '방독면 — 블랙', en: 'GAS MASK BLACK', price: 65000, rarity: 'common', file: 'mask_gas_black.glb' },
      { id: 'gas_orange', name: '방독면 — 오렌지', en: 'GAS MASK ORANGE', price: 85000, rarity: 'common', file: 'mask_gas_orange.glb' },
      { id: 'gas_skull', name: '방독면 — 해골', en: 'GAS MASK SKULL', price: 130000, rarity: 'rare', file: 'mask_gas_skull.glb' },
      { id: 'gas_clown', name: '방독면 — 매드클라운', en: 'GAS MASK MADCLOWN', price: 150000, rarity: 'rare', file: 'mask_gas_clown.glb' },
      { id: 'oni_metallic', name: '메탈릭 오니', en: 'METALLIC ONI', price: 240000, rarity: 'rare', file: 'mask_oni_metallic.glb' },
      { id: 'oni_samurai', name: '사무라이 오니', en: 'SAMURAI ONI', price: 380000, rarity: 'epic', file: 'mask_oni_samurai.glb' },
      { id: 'hannya', name: '한냐 스컬 — 네온 뿔', en: 'HANNYA SKULL NEON', price: 1850000, rarity: 'mythic', file: 'mask_hannya.glb' },
    ],
  },
  gunmodel: {
    cat: 'gunmodel',
    en: 'SHOTGUN MODEL',
    kr: '샷건 모델',
    desc: '실사 3D 샷건 모델. 기본 Remington 870과 정확히 같은 길이·접지·총구 방향으로 자동 정규화됩니다.',
    items: [
      { id: 'base', name: '레밍턴 870 (기본)', en: 'REMINGTON 870', price: 0, rarity: 'common', file: 'shotgun.glb' },
      { id: 'tactical_pump', name: '택티컬 펌프액션', en: 'TACTICAL PUMP-ACTION', price: 340000, rarity: 'rare', file: 'skins/gun_tactical_pump.glb' },
      { id: 'benelli_m4', name: '베넬리 M4', en: 'BENELLI M4', price: 420000, rarity: 'rare', file: 'skins/gun_benelli_m4.glb' },
      { id: 'r870_police', name: 'R870 폴리스 매그넘', en: 'R870 POLICE MAGNUM', price: 560000, rarity: 'epic', file: 'skins/gun_r870_police.glb' },
      { id: 'winchester1887', name: '윈체스터 1887 각인 클래식', en: 'WINCHESTER 1887', price: 750000, rarity: 'mythic', file: 'skins/gun_winchester1887.glb' },
    ],
  },
  // v2.7 #33678 — Simply Expressive (CC0) reaction emote packs (멀티 반응 이모지)
  emote: {
    cat: 'emote',
    en: 'EMOTE PACK',
    kr: '반응 이모지 팩',
    desc: '멀티 대기방·인게임에서 좌석 위로 톡 띄우는 픽셀 반응 이모지. 기본 팩은 무료, 악마·해골 팩은 상점 해금.',
    items: [
      { id: 'basic', name: '기본 표정 팩', en: 'BASIC EMOTES · FREE', price: 0, rarity: 'common', pack: 'basic' },
      { id: 'devil', name: '붉은 악마 팩', en: 'RED DEVIL · MONSTER_01', price: 45000, rarity: 'rare', pack: 'monster_01' },
      { id: 'skull', name: '창백한 해골 팩', en: 'PALE SKULL · MONSTER_02', price: 75000, rarity: 'epic', pack: 'monster_02' },
    ],
  },
  // v3.5.1 (#39067/#39084): 3D PROFILE AVATARS — 13 rendered avatars (previously free) are unlocked in the shop by rarity.
  // 기본(닉네임 첫 글자) 아바타는 무료이며, 해금한 아바타는 프로필 꾸미기에서 장착합니다.
  avatar: {
    cat: 'avatar',
    en: 'AVATAR',
    kr: '아바타 스킨',
    desc: '프로필 사진으로 쓰는 3D 렌더 아바타 13종. 기본(닉네임 첫 글자)은 무료이며, 해금한 아바타는 프로필 꾸미기에서 바로 장착됩니다.',
    items: [
      { id: 'av_kitsune_02', name: '키츠네 02 · 은', en: 'KITSUNE 02', price: 40000, rarity: 'common', file: 'avatars/av_kitsune_02.webp' },
      { id: 'av_kitsune_03', name: '키츠네 03 · 청', en: 'KITSUNE 03', price: 40000, rarity: 'common', file: 'avatars/av_kitsune_03.webp' },
      { id: 'av_kitsune_04', name: '키츠네 04 · 적', en: 'KITSUNE 04', price: 40000, rarity: 'common', file: 'avatars/av_kitsune_04.webp' },
      { id: 'av_kitsune_05', name: '키츠네 05 · 백', en: 'KITSUNE 05', price: 40000, rarity: 'common', file: 'avatars/av_kitsune_05.webp' },
      { id: 'av_kitsune_01', name: '키츠네 01 · 금', en: 'KITSUNE 01', price: 80000, rarity: 'rare', file: 'avatars/av_kitsune_01.webp' },
      { id: 'av_kitsune_06', name: '키츠네 06 · 흑', en: 'KITSUNE 06', price: 80000, rarity: 'rare', file: 'avatars/av_kitsune_06.webp' },
      { id: 'av_kitsune_09', name: '키츠네 09 · 진홍', en: 'KITSUNE 09', price: 80000, rarity: 'rare', file: 'avatars/av_kitsune_09.webp' },
      { id: 'av_kitsune_10', name: '키츠네 10 · 설화', en: 'KITSUNE 10', price: 80000, rarity: 'rare', file: 'avatars/av_kitsune_10.webp' },
      { id: 'av_kitsune_07', name: '키츠네 07 · 호박', en: 'KITSUNE 07', price: 140000, rarity: 'epic', file: 'avatars/av_kitsune_07.webp' },
      { id: 'av_kitsune_08', name: '키츠네 08 · 자청', en: 'KITSUNE 08', price: 140000, rarity: 'epic', file: 'avatars/av_kitsune_08.webp' },
      { id: 'av_venetian_mask', name: '베네치안 마스크', en: 'VENETIAN MASK', price: 140000, rarity: 'epic', file: 'avatars/av_venetian_mask.webp' },
      { id: 'av_futuristic_helmet', name: '퓨처리스틱 헬멧', en: 'FUTURISTIC HELMET', price: 200000, rarity: 'mythic', file: 'avatars/av_futuristic_helmet.webp' },
      { id: 'av_mech_droid', name: '배틀 드로이드', en: 'BATTLE DROID', price: 200000, rarity: 'mythic', file: 'avatars/av_mech_droid.webp' },
    ],
  },
  cardskin: {
    cat: 'cardskin',
    en: 'CARD SKIN',
    kr: '트럼프 카드 스킨',
    desc: '하이로우 미니게임의 3D 트럼프 52장 덱 테마. 클래식은 무료 기본 지급, 나머지는 상점·룰렛 해금.',
    items: [
      { id: 'classic', name: '클래식', en: 'CLASSIC', price: 0, rarity: 'common', theme: 'simple' },
      { id: 'vintage', name: '빈티지 양피지', en: 'VINTAGE PARCHMENT', price: 60000, rarity: 'rare', theme: 'fantasy' },
      { id: 'anime', name: '애니', en: 'ANIME', price: 120000, rarity: 'epic', theme: 'anime' },
      { id: 'cyberpunk', name: '다크 사이버', en: 'DARK CYBER', price: 200000, rarity: 'epic', theme: 'cyberpunk' },
    ],
  },
};

export function defaultShop() {
  return {
    owned: {
      title: ['rookie'],
      crt: ['emerald'],
      finish: ['gunmetal'],
      mask: [],
      gunmodel: ['base'],
      cardskin: ['classic'],
      avatar: [],
      emote: ['basic'],
      itemskin: [],
      theme: [],
    },
    equipped: {
      title: 'rookie',
      crt: 'emerald',
      finish: 'gunmetal',
      mask: null,
      gunmodel: 'base',
      cardskin: 'classic',
      emote: 'basic',
      itemskin: {}, // v3.0: { [slot]: skinId } — one equipped 3D skin per item slot
    },
  };
}

export function shopItem(cat, id) {
  const c = SHOP[cat];
  if (!c) return null;
  return c.items.find((i) => i.id === id) || null;
}

export function isLimitedItem(item) {
  return !!(item && item.limited);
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
    if (cat === 'itemskin') {
      const eq = {};
      const srcEq = saved.equipped && saved.equipped[cat] && typeof saved.equipped[cat] === 'object' ? saved.equipped[cat] : {};
      for (const id of base.owned.itemskin) {
        const it = shopItem('itemskin', id);
        if (it && srcEq[it.slot] === id) eq[it.slot] = id;
      }
      base.equipped.itemskin = eq;
      continue;
    }
    // v3.4.1: theme has TWO slots (room + mood) stored in profile.settings → no single equipped[cat] value
    if (cat === 'theme') continue;
    // v3.5.1: avatar equip state lives in profile.avatar ({ type:'3d', id }) — not in shop.equipped
    if (cat === 'avatar') continue;
    const eq = saved.equipped && saved.equipped[cat];
    if (cat === 'mask') {
      base.equipped[cat] = eq && shopItem(cat, eq) && base.owned[cat].includes(eq) ? eq : null;
    } else if (eq && shopItem(cat, eq) && base.owned[cat].includes(eq)) {
      base.equipped[cat] = eq;
    }
  }
  return base;
}

// v3.0 ITEM SKIN helpers — equipped 3D skin per item slot (local player's shop)
// v3.4.1 THEME helpers — free defaults (basement/tungsten) are always owned; paid ids need shop.owned.theme
const THEME_FREE_IDS = ['basement', 'tungsten'];
export function themeItemKind(id) {
  if (THEME_MOOD_IDS.includes(id)) return 'mood';
  if (THEME_ROOM_IDS.includes(id)) return 'room';
  return null;
}
export function themeOwnedByShop(shop, id) {
  if (THEME_FREE_IDS.includes(id)) return true;
  const it = shopItem('theme', id);
  if (!it) return false;
  const owned = shop && shop.owned && shop.owned.theme;
  return Array.isArray(owned) && owned.includes(id);
}
export function themeEquippedId(profile, id, stateRef) {
  const it = shopItem('theme', id);
  if (!it) return false;
  const st = stateRef || (profile && profile.settings) || {};
  return it.kind === 'mood' ? (st.lightMood || 'tungsten') === id : (st.roomTheme || 'basement') === id;
}

export function itemskinSlotOf(id) {
  const it = typeof id === 'string' ? shopItem('itemskin', id) : null;
  return it ? it.slot : null;
}
export function itemskinEquipped(shop, slot) {
  const map = shop && shop.equipped && shop.equipped.itemskin;
  const id = map && slot ? map[slot] : null;
  return id && shopItem('itemskin', id) ? id : null;
}
export function itemskinEquippedId(shop, id) {
  const it = shopItem('itemskin', id);
  return !!(it && itemskinEquipped(shop, it.slot) === id);
}

export function titleIdOf(profile) {
  const id = profile && profile.shop && profile.shop.equipped && profile.shop.equipped.title;
  return shopItem('title', id) ? id : 'rookie';
}

export function titleTextOf(profile) {
  return shopItem('title', titleIdOf(profile)).name;
}

// v3.4 — real CC0 banner background per title (WebP, 512px horror textures / 1024px nebula textures)
export function titleBannerUrl(id) {
  const it = shopItem('title', id);
  return it && it.id ? `assets/titles/${it.id}.webp` : 'assets/titles/rookie.webp';
}
export function titleLimitedLabel(item) {
  if (!item || !item.limited) return '';
  if (item.limitedBy === 'challenge') return '일일 챌린지 전용';
  if (item.limitedBy === 'jackpot') return '잭팟 777 전용';
  return '출석 룰렛 전용';
}
export function titleLimitedTagEn(item) {
  if (!item || !item.limited) return '';
  if (item.limitedBy === 'challenge') return 'CHALLENGE ONLY';
  if (item.limitedBy === 'jackpot') return 'JACKPOT 777 ONLY';
  return 'ROULETTE ONLY';
}

export function maskIdOf(profile) {
  const id = profile && profile.shop && profile.shop.equipped && profile.shop.equipped.mask;
  return id && shopItem('mask', id) ? id : null;
}

export function maskFileOf(profile) {
  const id = maskIdOf(profile);
  return id ? shopItem('mask', id).file : null;
}

export function gunModelIdOf(profile) {
  const id = profile && profile.shop && profile.shop.equipped && profile.shop.equipped.gunmodel;
  return id && shopItem('gunmodel', id) ? id : 'base';
}

export function cardThemeOf(profile) {
  const id = profile && profile.shop && profile.shop.equipped && profile.shop.equipped.cardskin;
  const it = id && shopItem('cardskin', id);
  return it ? it.theme : 'simple';
}

// v3.5.1 AVATAR helpers — 3D profile avatars unlocked in the shop (profile.avatar = equip state)
export function avatarItem(id) {
  return SHOP.avatar.items.find((i) => i.id === id) || null;
}
export function avatarOwnedByShop(shop, id) {
  return !!(shop && shop.owned && Array.isArray(shop.owned.avatar) && shop.owned.avatar.includes(id));
}
export function avatarPriceOf(id) {
  const it = avatarItem(id);
  return it ? Number(it.price) || 0 : 0;
}
export function avatarEquippedId(profile) {
  const av = profile && profile.avatar;
  return av && av.type === '3d' && avatarItem(av.id) ? av.id : null;
}

// ---------------- Daily Deals (오늘의 특가) — deterministic rotation at 00:00 KST ----------------

const DEAL_POOL = [];
for (const cat of SHOP_CATS) {
  for (const it of SHOP[cat].items) {
    if (it.price > 0 && !it.limited) DEAL_POOL.push({ cat, id: it.id, original: it.price });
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
  const rnd = rngFrom(hashStr('bluffclub-deal-v25|' + dayKey));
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

// Milliseconds until the next 00:00 KST (daily rotation).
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
