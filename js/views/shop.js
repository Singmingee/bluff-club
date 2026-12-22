// BLUFF CLUB — VIP SHOP view (#/shop): spend virtual chips on persistent cosmetics
// + TODAY'S DEAL (오늘의 특가): deterministic daily rotation at 00:00 KST with 20~35% OFF + HH:MM:SS countdown.

import { icon } from '../core/icons.js';
import { esc, fmt, createScope, animateNumber, kstDay } from '../core/util.js';
import { toast } from '../core/ui.js';
import { SHOP, SHOP_CATS, shopItem, getDailyDeals, effectivePrice, msUntilKstMidnight, fmtCountdown } from '../core/shop.js';
import { disposeHomeStage } from '../game3d/home.js';
import { openCodeModal } from './codes.js';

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

  function previewHTML(cat, item) {
    if (cat === 'felt') {
      // v2.1: remove the old ♠ playing-card / poker-chip art — show a clean 3D buckshot grid-mat + shotgun + 12-gauge shell preview
      return `<div class="shop-prev felt-prev fp-${item.id}">
        <span class="fp-mat3d"><i class="fp-grid3d"></i></span>
        <span class="fp-gun3d"><i></i><b></b><u></u></span>
        <span class="fp-shell3d"><i></i></span>
        <span class="fp-spot"></span>
      </div>`;
    }
    if (cat === 'finish') {
      return `<div class="shop-prev finish-prev fin-${item.id}"><span class="fin-gun"><i></i><b></b></span><span class="fin-spark"></span></div>`;
    }
    if (cat === 'crt') {
      // v2.2: CRT monitor phosphor color preview (no obsolete shell/spade art)
      return `<div class="shop-prev crt-prev crt-${item.id}">
        <span class="crt-mon"><i class="crt-screen"><b class="crt-bolt"></b><b class="crt-bolt second"></b><u class="crt-bar"></u></i><em class="crt-neck"></em><span class="crt-base"></span></span>
        <span class="crt-glow"></span>
      </div>`;
    }
    return `<div class="shop-prev title-prev"><span class="avatar-demo ring-${item.id}">${icon('crown', 16)}</span><span class="title-chip title-${item.id}">${esc(item.name)}</span></div>`;
  }

  function actionBtnHTML(cat, item, price) {
    const shop = state.profile.shop;
    const owned = shop.owned[cat].includes(item.id);
    const equipped = shop.equipped[cat] === item.id;
    const poor = state.chips < price;
    if (equipped) return `<button type="button" class="btn btn-ghost btn-sm shop-btn" disabled>${icon('check', 13)} 장착중</button>`;
    if (owned) return `<button type="button" class="btn btn-gold btn-sm shop-btn" data-act="equip" data-cat="${cat}" data-id="${item.id}">장착하기</button>`;
    return `<button type="button" class="btn btn-gold btn-sm shop-btn" data-act="buy" data-cat="${cat}" data-id="${item.id}" ${poor ? 'disabled' : ''}>${poor ? '칩 부족' : '구매하기'} <small class="tabular">${fmt(price)}</small></button>`;
  }

  function cardHTML(cat, item, deals) {
    const shop = state.profile.shop;
    const owned = shop.owned[cat].includes(item.id);
    const equipped = shop.equipped[cat] === item.id;
    const deal = item.price > 0 ? deals.find((d) => d.cat === cat && d.id === item.id) : null;
    const price = deal ? deal.price : item.price;
    const poor = state.chips < price;
    return `<article class="shop-card ${equipped ? 'equipped' : ''} ${owned ? 'owned' : ''} ${deal ? 'on-deal' : ''}" data-card="${cat}:${item.id}">
      <div class="shop-prev-wrap">${previewHTML(cat, item)}${deal ? `<span class="shop-deal-tag en">-${deal.percent}%</span>` : ''}${equipped ? '<span class="shop-eq-tag en">EQUIPPED</span>' : owned ? '<span class="shop-own-tag en">OWNED</span>' : ''}</div>
      <div class="shop-card-txt">
        <b class="shop-name">${esc(item.name)}</b>
        <small class="shop-en en">${esc(item.en)}</small>
      </div>
      <div class="shop-card-foot">
        ${owned
          ? '<span class="shop-price owned">소유 중</span>'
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
          <span class="shop-sec-count tabular">${state.profile.shop.owned[cat].length}/${c.items.length} 보유</span>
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
          <p class="shop-hsub">게임에서 번 가상 칩으로 탁자 펠트 테마 · 샷건 스킨 · CRT 모니터 컬러 · 칭호·테두리를 사서 즉시 장착하세요. 구매한 아이템은 계정에 영구 저장됩니다.</p>
        </div>
        <div class="shop-hero-chips">
          <span class="wc-label">MY CHIPS · 내 칩</span>
          <span class="wc-num tabular" id="shopHeroChips">${fmt(state.chips)}</span>
        </div>
      </div>
      ${dealBannerHTML(deals)}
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
    if (!item) return;
    if (act === 'buy') {
      const before = state.chips;
      const price = effectivePrice(cat, id);
      const ok = state.buyItem(cat, id);
      if (!ok) {
        audio.error();
        toast('칩이 부족해요! 게임에서 더 벌어오세요.', 'warn');
        return;
      }
      audio.cashout();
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
      toast(`${item.name} 장착 완료!`, 'gold');
    }
  });

  render();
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
