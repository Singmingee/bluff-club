// BLUFF CLUB — VIP SHOP view (#/shop): spend virtual chips on persistent cosmetics
// + TODAY'S DEAL (오늘의 특가): deterministic daily rotation at 00:00 KST with 20~35% OFF + HH:MM:SS countdown.

import { icon } from '../core/icons.js?v=3.5.1';
import { esc, fmt, createScope, animateNumber, kstDay, parseHash } from '../core/util.js?v=3.5.1';
import { toast } from '../core/ui.js?v=3.5.1';
import { SHOP, SHOP_CATS, shopItem, getDailyDeals, effectivePrice, msUntilKstMidnight, fmtCountdown, RARITY, itemskinEquippedId, itemskinEquipped, titleBannerUrl, titleLimitedLabel, titleLimitedTagEn, themeEquippedId, avatarEquippedId } from '../core/shop.js?v=3.5.1';
import { disposeHomeStage } from '../game3d/home.js?v=3.5.1';
import { openCodeModal } from './codes.js?v=3.5.1';
import { openItemPreview, SLOT_KR } from '../game3d/item-viewer.js?v=3.5.1';

export function mountShop(root, ctx) {
  const { state, audio, fx } = ctx;
  const scope = createScope();
  try {
    disposeHomeStage();
    audio.startAmbience();
    audio.startHomeBgm();
  } catch (_) {}
  let lastChips = state.chips;
  let lastDay = kstDay();
  let countdownTimer = null;
  let useCoupon = false; // v3.4 JACKPOT 777 상점 10% 할인 쿠폰 토글

  function previewHTML(cat, item) {
    // real rendered 3D studio PNG thumbnails (v2.3 + v2.5 skins)
    if (cat === 'finish') {
      return `<div class="shop-prev thumb-prev"><img class="shop-thumb" src="assets/shop/finish-${esc(item.id)}.png" alt="${esc(item.name)} 3D 스튜디오 렌더" loading="lazy" draggable="false"></div>`;
    }
    if (cat === 'crt') {
      return `<div class="shop-prev thumb-prev"><img class="shop-thumb" src="assets/shop/crt-${esc(item.id)}.png" alt="${esc(item.name)} CRT 3D 스튜디오 렌더" loading="lazy" draggable="false"></div>`;
    }
    if (cat === 'emote') {
      // v3.5 (#38927): one crisp composite preview per pack (assets/shop/emote-<id>.png · 640×240, built from the
      // real CC0 emotes). The old five 16×16 inline sprites collapsed into broken-image alt text on iPad Safari.
      return `<div class="shop-prev thumb-prev emote-prev"><img class="shop-thumb emote-thumb" src="assets/shop/emote-${esc(item.id)}.png?v=3.5.1" alt="${esc(item.name)} 이모지 미리보기" loading="lazy" decoding="async" draggable="false"></div>`;
    }
    if (cat === 'avatar') {
      // v3.5.1 (#39067): 512×512 3D-rendered avatar artwork itself (real CC BY renders)
      return `<div class="shop-prev thumb-prev avatar-prev"><img class="shop-thumb avatar-thumb" src="assets/avatars/${esc(item.id)}.webp?v=3.5.1.1" alt="${esc(item.name)} 3D 아바타" loading="lazy" decoding="async" draggable="false"></div>`;
    }
    if (cat === 'mask' || cat === 'gunmodel' || cat === 'cardskin' || cat === 'itemskin') {
      return `<div class="shop-prev thumb-prev"><img class="shop-thumb" src="assets/shop/${cat}-${esc(item.id)}.png?v=3.5.1" alt="${esc(item.name)} 3D 스튜디오 렌더" loading="lazy" draggable="false"></div>
      ${cat === 'itemskin' ? `<button type="button" class="itemskin-motion-btn" data-act="motion-preview" data-cat="itemskin" data-id="${esc(item.id)}">▶ 모션 미리보기</button>` : ''}`;
    }
    if (cat === 'title') {
      // v3.4 — real CC0 banner background (512px horror / 1024px nebula WebP) per title
      // v3.4.1 perf: <img loading="lazy" decoding="async"> instead of CSS background-image → only banners near the viewport load
      return `<div class="shop-prev title-prev title-banner-prev"><span class="title-banner"><img class="tb-img" src="${esc(titleBannerUrl(item.id))}" alt="" loading="lazy" decoding="async" draggable="false"><b>${esc(item.name)}</b><small class="en">${esc(item.en || '')}</small></span></div>`;
    }
    if (cat === 'theme') {
      // v3.4.1 #38177: real in-scene captures (v3.4 room screenshots cropped → WebP)
      return `<div class="shop-prev thumb-prev"><img class="shop-thumb" src="assets/shop/theme-${esc(item.id)}.webp?v=3.5.1" alt="${esc(item.name)} 실제 지하실 화면" loading="lazy" decoding="async" draggable="false"></div>`;
    }
    return `<div class="shop-prev title-prev"><span class="avatar-demo ring-${item.id}">${icon('crown', 16)}</span><span class="title-chip title-${item.id}">${esc(item.name)}</span></div>`;
  }

  function isEquipped(cat, item) {
    const shop = state.profile.shop;
    if (cat === 'itemskin') return itemskinEquippedId(shop, item.id);
    // v3.4.1 THEME: equipped = live roomTheme / lightMood (validated)
    if (cat === 'theme') return themeEquippedId(state.profile, item.id, { roomTheme: state.roomTheme, lightMood: state.lightMood });
    // v3.5.1 AVATAR: equipped = profile.avatar { type:'3d', id }
    if (cat === 'avatar') return avatarEquippedId(state.profile) === item.id;
    return shop.equipped[cat] === item.id;
  }

  // v3.5 (#38938): what "기본(default)" means per category — every category can return to it in one click.
  const DEFAULT_EQUIPPED = { title: 'rookie', crt: 'emerald', finish: 'gunmetal', gunmodel: 'base', cardskin: 'classic', emote: 'basic' };
  function isDefaultEquipped(cat) {
    const shop = state.profile.shop;
    if (cat === 'itemskin') {
      const map = (shop.equipped && shop.equipped.itemskin) || {};
      return !Object.keys(map).some((slot) => itemskinEquipped(shop, slot));
    }
    if (cat === 'theme') return state.roomTheme === 'basement' && state.lightMood === 'tungsten';
    if (cat === 'mask') return !shop.equipped.mask;
    // v3.5.1 AVATAR: default = 기본(닉네임 첫 글자) / 업로드 / 해골 — no 3D avatar equipped
    if (cat === 'avatar') return !(state.profile.avatar && state.profile.avatar.type === '3d');
    return shop.equipped[cat] === DEFAULT_EQUIPPED[cat];
  }
  function resetBtnHTML(cat) {
    const isDef = isDefaultEquipped(cat);
    return `<button type="button" class="shop-reset-btn ${isDef ? 'is-default' : 'can-reset'}" data-act="reset-default" data-cat="${cat}" ${isDef ? 'disabled' : ''} title="${isDef ? '기본 아이템 · 스킨 / 테마 장착 중' : '이 카테고리를 기본 상태로 되돌립니다'}">${icon(isDef ? 'check' : 'refresh', 12)} <span>${isDef ? '기본 장착 중' : '기본으로 되돌리기'}</span></button>`;
  }

  function actionBtnHTML(cat, item, price) {
    const shop = state.profile.shop;
    const owned = shop.owned[cat].includes(item.id);
    const equipped = isEquipped(cat, item);
    const poor = state.chips < price;
    if (equipped) {
      const off = (cat === 'mask' || cat === 'itemskin')
        ? `<button type="button" class="btn btn-ghost btn-sm shop-btn" data-act="unequip" data-cat="${cat}" data-id="${esc(item.id)}" ${cat === 'itemskin' ? `data-slot="${esc(item.slot)}"` : ''}>해제</button>`
        : '';
      return `<span class="shop-btn-row"><button type="button" class="btn btn-ghost btn-sm shop-btn" disabled>${icon('check', 13)} 장착중</button>${off}</span>`;
    }
    if (owned) return `<button type="button" class="btn btn-gold btn-sm shop-btn" data-act="equip" data-cat="${cat}" data-id="${item.id}">장착하기</button>`;
    if (item.limited) return `<button type="button" class="btn btn-ghost btn-sm shop-btn" disabled>${icon('sparkles', 12)} ${cat === 'title' ? esc(titleLimitedLabel(item).replace(' 전용', '')) : (item.limitedBy === 'challenge' ? '챌린지 전용' : item.limitedBy === 'jackpot' ? '잭팟 777 전용' : '룰렛 전용')}</button>`;
    return `<button type="button" class="btn btn-gold btn-sm shop-btn" data-act="buy" data-cat="${cat}" data-id="${item.id}" ${poor ? 'disabled' : ''}>${poor ? '칩 부족' : '구매하기'} <small class="tabular">${fmt(price)}</small></button>`;
  }

  function cardHTML(cat, item, deals) {
    const shop = state.profile.shop;
    const owned = shop.owned[cat].includes(item.id);
    const equipped = isEquipped(cat, item);
    const deal = item.price > 0 ? deals.find((d) => d.cat === cat && d.id === item.id) : null;
    const price = deal ? deal.price : item.price;
    const poor = state.chips < price;
    // v3.3 (#37772): ITEM SKIN 11종은 희귀도 배지(일반·희귀·초희귀·신화) 미표시 — 모두 동일 가격대
    const rar = (item.rarity && cat !== 'itemskin') ? RARITY[item.rarity] : null;
    // v3.3 (#37772): 좌상단 배지들은 한 줄 플로우 컨테이너에 담아 절대 서로 겹치지 않게 한다
    const tlTags = `${deal ? `<span class="shop-deal-tag en">-${deal.percent}%</span>` : ''}${rar ? `<span class="shop-rar ${rar.cls} en">${rar.kr}</span>` : ''}${item.limited ? `<span class="shop-limit-tag en">${item.limitedBy === 'challenge' ? 'CHALLENGE ONLY' : item.limitedBy === 'jackpot' ? esc(titleLimitedTagEn(item)) : 'ROULETTE ONLY'}</span>` : ''}`;
    return `<article class="shop-card ${equipped ? 'equipped' : ''} ${owned ? 'owned' : ''} ${deal ? 'on-deal' : ''} ${rar ? rar.cls : ''} ${item.limited ? 'limited' : ''}" data-card="${cat}:${item.id}">
      <div class="shop-prev-wrap">${previewHTML(cat, item)}${tlTags ? `<span class="shop-tags">${tlTags}</span>` : ''}${equipped ? '<span class="shop-tag-br shop-eq-tag en">EQUIPPED</span>' : owned ? '<span class="shop-tag-br shop-own-tag en">OWNED</span>' : ''}</div>
      <div class="shop-card-txt">
        <b class="shop-name">${esc(item.name)}</b>
        <small class="shop-en en">${cat === 'itemskin' ? `${esc(item.forItem || SLOT_KR[item.slot] || '')} · ` : ''}${esc(item.en)}</small>
      </div>
      <div class="shop-card-foot">
        ${owned
          ? '<span class="shop-price owned">소유 중</span>'
          : item.limited
            ? `<span class="shop-price limited">${cat === 'title' ? esc(titleLimitedLabel(item)) : (item.limitedBy === 'challenge' ? '일일 챌린지 전용' : item.limitedBy === 'jackpot' ? '잭팟 777 전용' : '출석 룰렛 전용')}</span>`
          : deal
            ? `<span class="shop-price deal ${poor ? 'poor' : ''}"><s class="tabular">${fmt(item.price)}</s> <b class="tabular">${fmt(price)}</b></span>`
            : `<span class="shop-price ${poor ? 'poor' : ''}">${icon('coin', 12)} <b class="tabular">${fmt(price)}</b></span>`}
        ${actionBtnHTML(cat, item, price)}
      </div>
    </article>`;
  }

  function dealTileHTML(d) {
    const cat = SHOP[d.cat];
    const item = shopItem(d.cat, d.id);
    if (!item) return '';
    const price = effectivePrice(d.cat, d.id);
    return `<article class="deal-tile" data-deal="${d.cat}:${d.id}">
      <span class="deal-pct en">-${d.percent}%</span>
      <div class="deal-prev">${previewHTML(d.cat, item)}</div>
      <div class="deal-info">
        <small class="deal-cat en">${esc(cat.kr)}</small>
        <b class="deal-name">${esc(item.name)}</b>
        <div class="deal-prices">
          <s class="deal-old tabular">${fmt(d.original)}</s>
          <span class="deal-now tabular">${icon('coin', 12)} ${fmt(price)}</span>
        </div>
      </div>
      <div class="deal-act">${actionBtnHTML(d.cat, item, price)}</div>
    </article>`;
  }

  function dealBannerHTML(deals) {
    if (!deals.length) return '';
    return `<section class="deal-banner" id="dealBanner">
      <div class="deal-head">
        <div class="deal-head-l">
          <span class="deal-kicker en">${icon('sparkles', 12)} TODAY'S DEAL · 오늘의 특가</span>
          <h2 class="deal-title">오늘만 이 가격! <small>매일 00:00 KST 갱신 · 20~35% OFF</small></h2>
        </div>
        <div class="deal-timer" title="특가 종료까지 남은 시간 (KST 기준)">
          <span class="deal-timer-label en">ENDS IN</span>
          <b class="tabular" id="dealCountdown">${fmtCountdown(msUntilKstMidnight())}</b>
        </div>
      </div>
      <div class="deal-grid">${deals.map(dealTileHTML).join('')}</div>
    </section>`;
  }

  function sectionsHTML(deals) {
    return SHOP_CATS.map((cat) => {
      const c = SHOP[cat];
      return `<section class="shop-section" data-cat="${cat}">
        <div class="shop-sec-head">
          <div><h2 class="shop-sec-title en">${esc(c.en)} <span>${esc(c.kr)}</span></h2><p class="shop-sec-desc">${esc(c.desc)}</p></div>
          <div class="shop-sec-meta">
            <span class="shop-sec-count tabular">${state.profile.shop.owned[cat].length}/${c.items.length} 보유</span>
            ${resetBtnHTML(cat)}
          </div>
        </div>
        <div class="shop-grid g${c.items.length}">${c.items.map((it) => cardHTML(cat, it, deals)).join('')}</div>
      </section>`;
    }).join('');
  }

  function headerHTML() {
    return `<div class="gbar">
      <button class="btn btn-ghost btn-sm gbar-back" type="button" data-act="back">${icon('arrowLeft', 14)} <span>LOBBY</span></button>
      <div class="gbar-title"><span class="en">VIP SHOP</span><small>상점 · 가상 칩으로 꾸미기</small></div>
      <button class="btn btn-ghost btn-sm gbar-code" type="button" data-act="code">${icon('gift', 13)} 코드 입력</button>
      <span class="gbar-chips">${icon('coin', 13)} <b class="tabular" id="shopChips">${fmt(state.chips)}</b></span>
    </div>`;
  }

  function render() {
    if (!scope.alive) return;
    const deals = getDailyDeals();
    const prev = lastChips;
    lastChips = state.chips;
    root.innerHTML = `
    <section class="shop screen-shop">
      ${headerHTML()}
      <div class="shop-hero">
        <div class="shop-hero-txt">
          <div class="hero-kicker">${icon('crown', 12)} VIP COSMETICS · 100% VIRTUAL CHIPS</div>
          <h1 class="shop-h1 en">SHOP <em>상점</em></h1>
          <p class="shop-hsub">게임에서 번 가상 칩으로 칭호 · CRT 컬러 · 샷건 마감 · 3D 가면 · 3D 샷건 모델 · 트럼프 카드 스킨 · 3D 아바타 · 아이템 3D 스킨을 사서 즉시 장착하세요. 구매한 아이템은 계정에 영구 저장됩니다.</p>
        </div>
        <div class="shop-hero-chips">
          <span class="wc-label">MY CHIPS · 내 칩</span>
          <span class="wc-num tabular" id="shopHeroChips">${fmt(state.chips)}</span>
        </div>
      </div>
      ${dealBannerHTML(deals)}
      ${(() => {
        const n = state.jackpotTicket('discount');
        if (n <= 0) return '';
        return `<label class="shop-coupon ${useCoupon ? 'on' : ''}"><input type="checkbox" id="shopCouponChk" ${useCoupon ? 'checked' : ''}><span>${icon('gift', 13)} 잭팟 777 상점 10% 할인 쿠폰 사용 <b class="tabular">×${n}</b> <small>다음 구매 1건에 자동 적용 · 100 단위 반올림</small></span></label>`;
      })()}
      <div class="shop-body">${sectionsHTML(deals)}</div>
      <p class="lobby-foot">구매한 코스메틱은 이 계정에 저장되며, 3D 테이블 · 랭킹 · 헤더 · 멀티 룸에 바로 반영됩니다 · 100% 가상 칩 전용</p>
    </section>`;
    const el = root.querySelector('#shopHeroChips');
    if (el && prev !== state.chips) animateNumber(el, prev, state.chips, 480);
  }

  function tickCountdown() {
    const nowDay = kstDay();
    if (nowDay !== lastDay) {
      lastDay = nowDay;
      render(); // midnight KST → rotate today's deals
    }
    const el = root.querySelector('#dealCountdown');
    if (el) el.textContent = fmtCountdown(msUntilKstMidnight());
  }
  countdownTimer = setInterval(tickCountdown, 1000);
  scope.add(() => clearInterval(countdownTimer));

  scope.on(root, 'change', (e) => {
    if (e.target && e.target.id === 'shopCouponChk') { useCoupon = !!e.target.checked; }
  });

  scope.on(root, 'click', (e) => {
    audio.unlock();
    const el = e.target.closest('[data-act]');
    if (!el || el.disabled) return;
    const act = el.getAttribute('data-act');
    if (act === 'back') {
      audio.click();
      ctx.go('#/lobby');
      return;
    }
    if (act === 'code') {
      audio.click();
      openCodeModal(ctx);
      return;
    }
    const cat = el.getAttribute('data-cat');
    const id = el.getAttribute('data-id');
    const item = shopItem(cat, id);
    if (act === 'motion-preview') {
      audio.click();
      if (item) openItemPreview(ctx, item);
      return;
    }
    if (act === 'reset-default') {
      const ok = state.resetCategoryDefault(cat);
      if (!ok) return;
      audio.chip();
      audio.matchPing();
      const r = el.getBoundingClientRect();
      fx.burst(r.left + r.width / 2, r.top + r.height / 2, { count: 12, colors: ['#ffe1a1', '#f2c46d', '#ffffff'], speed: [1.5, 4.5] });
      toast(`${cat === 'itemskin' ? '아이템 스킨을 모두 기본 아이템으로 되돌렸습니다.' : cat === 'theme' ? '지하실 · 조명을 기본(기본 지하실 · 기본 텅스텐)으로 되돌렸습니다.' : cat === 'avatar' ? '아바타를 기본(닉네임 첫 글자)으로 되돌렸습니다.' : `${SHOP[cat].kr}을(를) 기본으로 되돌렸습니다.`}`, 'gold', 2200);
      return;
    }
    if (!item) return;
    if (act === 'buy') {
      const before = state.chips;
      const price = effectivePrice(cat, id);
      const withCoupon = useCoupon && state.jackpotTicket('discount') > 0 && price > 0;
      const ok = state.buyItem(cat, id, withCoupon ? { useCoupon: true } : {});
      if (!ok) {
        audio.error();
        toast('칩이 부족해요! 게임에서 더 벌어오세요.', 'warn');
        return;
      }
      if (withCoupon) { useCoupon = false; toast('10% 할인 쿠폰 적용 완료!', 'gold', 1800); }
      audio.cashout();
      // v2.9 #34796: real CC0 purchase/coin/chip settlement SFX
      try { audio.purchaseSfx(); audio.coinCascade(3, 0.12); audio.chipsStack(); } catch (_) {}
      const r = el.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      fx.burst(cx, cy, { count: 22, colors: ['#ffe1a1', '#f2c46d', '#ffffff'], speed: [2, 7] });
      fx.float(`-${fmt(before - state.chips)}`, cx, cy - 14, { color: '#ff9b54', size: 20 });
      fx.coinsFrom(cx, cy, '#chipPill', 8);
      const deal = item.price > 0 ? getDailyDeals().find((d) => d.cat === cat && d.id === id) : null;
      toast(`${deal ? `특가 -${deal.percent}% · ` : ''}구매 완료 — ${item.name} (${fmt(price)} CHIPS)! 이제 [장착하기]로 적용하세요.`, 'gold', 2600);
    } else if (act === 'equip') {
      const ok = state.equipItem(cat, id);
      if (!ok) return;
      audio.chip();
      audio.matchPing();
      const r = el.getBoundingClientRect();
      fx.burst(r.left + r.width / 2, r.top + r.height / 2, { count: 14, colors: ['#ffe1a1', '#f2c46d', '#ffffff'], speed: [1.5, 5] });
      toast(`${item.name} 장착 완료!${cat === 'itemskin' ? ' 테이블과 사용 모션에 바로 적용됩니다.' : cat === 'theme' ? ' 지하실 · 조명 테마에 바로 적용됩니다.' : cat === 'avatar' ? ' 프로필 사진에 바로 적용됩니다.' : ''}`, 'gold');
    } else if (act === 'unequip') {
      const slot = el.getAttribute('data-slot');
      const ok = state.equipItem(cat, null, slot);
      if (!ok) return;
      audio.chip();
      toast(`${cat === 'itemskin' ? `${item ? item.name + ' ' : ''}아이템 스킨` : '가면'} 해제 완료!`, 'gold');
    }
  });

  render();
  // v3.5.1: #/shop?cat=avatar (프로필 사진 잠금 안내 → 상점 바로가기) scrolls straight to that category
  try {
    const { query } = parseHash();
    if (query && query.cat && SHOP[query.cat]) {
      setTimeout(() => {
        if (!scope.alive) return;
        const sec = root.querySelector(`.shop-section[data-cat="${query.cat}"]`);
        if (sec) { sec.scrollIntoView({ block: 'start' }); sec.classList.add('sec-focus'); }
      }, 80);
    }
  } catch (_) {}
  const unsub = state.subscribe(() => render());
  scope.add(unsub);

  return {
    name: 'shop',
    destroy() {
      scope.destroy();
    },
    debug() {
      return { screen: 'shop', chips: state.chips, deals: getDailyDeals(), shop: JSON.parse(JSON.stringify(state.profile.shop)) };
    },
  };
}
