// BLUFF CLUB — VIP SHOP view (#/shop): spend virtual chips on persistent cosmetics

import { icon } from '../core/icons.js';
import { esc, fmt, createScope, dieHTML, animateNumber } from '../core/util.js';
import { toast } from '../core/ui.js';
import { SHOP, SHOP_CATS, shopItem } from '../core/shop.js';

export function mountShop(root, ctx) {
  const { state, audio, fx } = ctx;
  const scope = createScope();
  let lastChips = state.chips;

  function previewHTML(cat, item) {
    if (cat === 'felt') {
      return `<div class="shop-prev felt-prev fp-${item.id}"><span class="fp-chip"></span><span class="fp-card"></span><span class="fp-spot"></span></div>`;
    }
    if (cat === 'cardBack') {
      return `<div class="shop-prev"><div class="pcard cbv-${item.id}" style="--cw:58px"><div class="pcv pcard-back"><div class="pcb-frame"><span class="pcb-suit">♠</span></div></div></div></div>`;
    }
    if (cat === 'dice') {
      return `<div class="shop-prev dv-${item.id}">${dieHTML(5, 'shop-die')}<span class="shop-cyl-mini"><i></i><i></i><i></i><i></i></span></div>`;
    }
    return `<div class="shop-prev title-prev"><span class="avatar-demo ring-${item.id}">${icon('crown', 16)}</span><span class="title-chip title-${item.id}">${esc(item.name)}</span></div>`;
  }

  function cardHTML(cat, item) {
    const shop = state.profile.shop;
    const owned = shop.owned[cat].includes(item.id);
    const equipped = shop.equipped[cat] === item.id;
    const poor = state.chips < item.price;
    let btn;
    if (equipped) {
      btn = `<button type="button" class="btn btn-ghost btn-sm shop-btn" disabled>${icon('check', 13)} 장착중</button>`;
    } else if (owned) {
      btn = `<button type="button" class="btn btn-gold btn-sm shop-btn" data-act="equip" data-cat="${cat}" data-id="${item.id}">장착하기</button>`;
    } else {
      btn = `<button type="button" class="btn btn-gold btn-sm shop-btn" data-act="buy" data-cat="${cat}" data-id="${item.id}" ${poor ? 'disabled' : ''}>${poor ? '칩 부족' : '구매하기'} <small class="tabular">${fmt(item.price)}</small></button>`;
    }
    return `<article class="shop-card ${equipped ? 'equipped' : ''} ${owned ? 'owned' : ''}" data-card="${cat}:${item.id}">
      <div class="shop-prev-wrap">${previewHTML(cat, item)}${equipped ? '<span class="shop-eq-tag en">EQUIPPED</span>' : owned ? '<span class="shop-own-tag en">OWNED</span>' : ''}</div>
      <div class="shop-card-txt">
        <b class="shop-name">${esc(item.name)}</b>
        <small class="shop-en en">${esc(item.en)}</small>
      </div>
      <div class="shop-card-foot">
        ${owned ? '<span class="shop-price owned">소유 중</span>' : `<span class="shop-price ${poor ? 'poor' : ''}">${icon('coin', 12)} <b class="tabular">${fmt(item.price)}</b></span>`}
        ${btn}
      </div>
    </article>`;
  }

  function sectionsHTML() {
    return SHOP_CATS.map((cat) => {
      const c = SHOP[cat];
      return `<section class="shop-section" data-cat="${cat}">
        <div class="shop-sec-head">
          <div><h2 class="shop-sec-title en">${esc(c.en)} <span>${esc(c.kr)}</span></h2><p class="shop-sec-desc">${esc(c.desc)}</p></div>
          <span class="shop-sec-count tabular">${state.profile.shop.owned[cat].length}/${c.items.length} 보유</span>
        </div>
        <div class="shop-grid g${c.items.length}">${c.items.map((it) => cardHTML(cat, it)).join('')}</div>
      </section>`;
    }).join('');
  }

  function headerHTML() {
    return `<div class="gbar">
      <button class="btn btn-ghost btn-sm gbar-back" type="button" data-act="back">${icon('arrowLeft', 14)} <span>LOBBY</span></button>
      <div class="gbar-title"><span class="en">VIP SHOP</span><small>상점 · 가상 칩으로 꾸미기</small></div>
      <span class="gbar-chips">${icon('coin', 13)} <b class="tabular" id="shopChips">${fmt(state.chips)}</b></span>
    </div>`;
  }

  function render() {
    if (!scope.alive) return;
    const prev = lastChips;
    lastChips = state.chips;
    root.innerHTML = `
    <section class="shop screen-shop">
      ${headerHTML()}
      <div class="shop-hero">
        <div class="shop-hero-txt">
          <div class="hero-kicker">${icon('crown', 12)} VIP COSMETICS · 100% VIRTUAL CHIPS</div>
          <h1 class="shop-h1 en">SHOP <em>상점</em></h1>
          <p class="shop-hsub">게임에서 번 가상 칩으로 펠트 · 카드 뒷면 · 주사위/실린더 스킨 · 칭호를 사서 즉시 장착하세요. 구매한 아이템은 계정에 영구 저장됩니다.</p>
        </div>
        <div class="shop-hero-chips">
          <span class="wc-label">MY CHIPS · 내 칩</span>
          <span class="wc-num tabular" id="shopHeroChips">${fmt(state.chips)}</span>
        </div>
      </div>
      <div class="shop-body">${sectionsHTML()}</div>
      <p class="lobby-foot">구매한 코스메틱은 이 계정에 저장되며, 랭킹 · 헤더 · 멀티 룸에 바로 반영됩니다 · 100% 가상 칩 전용</p>
    </section>`;
    const el = root.querySelector('#shopHeroChips');
    if (el && prev !== state.chips) animateNumber(el, prev, state.chips, 480);
  }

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
    const cat = el.getAttribute('data-cat');
    const id = el.getAttribute('data-id');
    const item = shopItem(cat, id);
    if (!item) return;
    if (act === 'buy') {
      const before = state.chips;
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
      fx.burst(cx, cy, { count: 26, colors: ['#ffe1a1', '#f2c46d', '#ffffff'], speed: [2, 8] });
      fx.float(`-${fmt(before - state.chips)}`, cx, cy - 14, { color: '#ff9b54', size: 20 });
      fx.coinsFrom(cx, cy, '#chipPill', 10);
      toast(`구매 완료 — ${item.name}! 이제 [장착하기]로 적용하세요.`, 'gold', 2600);
    } else if (act === 'equip') {
      const ok = state.equipItem(cat, id);
      if (!ok) return;
      audio.chip();
      audio.matchPing();
      const r = el.getBoundingClientRect();
      fx.burst(r.left + r.width / 2, r.top + r.height / 2, { count: 16, colors: ['#ffe1a1', '#f2c46d', '#ffffff'], speed: [1.5, 5] });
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
      return { screen: 'shop', chips: state.chips, shop: JSON.parse(JSON.stringify(state.profile.shop)) };
    },
  };
}
