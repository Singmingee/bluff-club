// BLUFF CLUB — Home lobby: clean minimal hub (hero balance bar + 4 big hub cards + live leaderboard).
// Hub routes: 대전 → #/play · 멀티플레이 → #/multi · 상점 → #/shop · 랭킹 · 기록 → #/rank

import { icon } from '../core/icons.js';
import { $, esc, fmt, signed, createScope, animateNumber } from '../core/util.js';
import { fetchLeaderboard, EMPTY_RANK_MSG } from '../core/leaderboard.js';
import { getDailyDeals, SHOP, SHOP_CATS } from '../core/shop.js';
import { loadNotice, subscribeNotice, cachedNotice } from '../core/notice.js';
import { openNicknameModal } from './nickname.js';

export function mountLobby(root, ctx) {
  const { state, audio, fx, toast } = ctx;
  const scope = createScope();
  const ti0 = state.titleInfo();
  const initial = String(state.nickname || '?').slice(0, 1).toUpperCase();
  const deals = getDailyDeals();
  const topDeal = deals.slice().sort((a, b) => b.percent - a.percent)[0];

  function shopOwnedCount() {
    const shop = state.profile.shop;
    let owned = 0;
    let total = 0;
    for (const cat of SHOP_CATS) {
      owned += shop.owned[cat] ? shop.owned[cat].length : 0;
      total += SHOP[cat].items.length;
    }
    return { owned, total };
  }
  const so = shopOwnedCount();

  root.innerHTML = `
    <section class="lobby home" data-screen="lobby">
      <div id="noticeBanner" class="notice-banner" hidden></div>

      <div class="hub-hero">
        <button class="home-profile" id="nickBtn" type="button" title="닉네임 변경 (1탭)" aria-label="닉네임 변경">
          <span class="profile-av ring-${ti0.id}" id="homeNickAv">${esc(initial)}</span>
          <span class="profile-txt">
            <small class="en">PLAYER · 내 프로필</small>
            <b id="nickLabel">${esc(state.nickname)}</b>
          </span>
          <span class="profile-edit">${icon('edit', 14)}</span>
        </button>

        <div class="hub-balance">
          <span class="wc-label">MY CHIPS · 내 칩</span>
          <span class="wc-num tabular" id="heroChips" data-val="0">0</span>
        </div>

        <div class="hub-meta">
          <span class="hub-streak" id="streakBox">${icon('flame', 14)} <b class="tabular" id="heroStreakNum">0</b><span class="en">STREAK</span></span>
          <button class="btn btn-gold hub-daily" id="dailyBtn" type="button"></button>
          <button class="btn btn-crimson btn-sm" id="bailoutBtn" type="button" hidden>${icon('shield', 13)} 구제 충전 +3,000</button>
        </div>
      </div>

      <div class="hub-grid">
        <button class="hub-card hub-play" id="hubPlay" data-hub="play" type="button" style="--accent:#f2c46d; --accent2:#2ed689;">
          <span class="hub-ic">${icon('gamepad', 30)}</span>
          <span class="hub-kicker en">PLAY · AI</span>
          <b class="hub-title">대전</b>
          <span class="hub-sub">5종 심리전 아케이드 — 골드 휠 · 하이로우 러시 · 인디언 포커 · 벅샷 룰렛 · 러시안 룰렛</span>
          <span class="hub-foot"><span class="hub-stat" id="hubPlayStat">0판 플레이</span><span class="hub-go">입장 ${icon('arrowRight', 13)}</span></span>
        </button>

        <button class="hub-card hub-multi" id="hubMulti" data-hub="multi" type="button" style="--accent:#6fb1ff; --accent2:#2ed689;">
          <span class="hub-ic">${icon('users', 30)}</span>
          <span class="hub-kicker en">MULTI · FRIEND ROOMS</span>
          <b class="hub-title">멀티플레이</b>
          <span class="hub-sub">4자리 코드 · 초대 링크 하나로 친구와 실시간 대결 (2~6인)</span>
          <span class="hub-foot"><span class="hub-stat">실시간 Firebase 동기화</span><span class="hub-go">방 만들기 ${icon('arrowRight', 13)}</span></span>
        </button>

        <button class="hub-card hub-shop" id="hubShop" data-hub="shop" type="button" style="--accent:#ff9b54; --accent2:#f2c46d;">
          ${topDeal ? `<span class="hub-deal-badge" id="hubDealBadge">${icon('sparkles', 11)} 특가 -${topDeal.percent}%</span>` : ''}
          <span class="hub-ic">${icon('shop', 30)}</span>
          <span class="hub-kicker en">VIP SHOP</span>
          <b class="hub-title">상점</b>
          <span class="hub-sub">테이블 펠트 · 카드 뒷면 · 주사위/실린더 스킨 · 칭호</span>
          <span class="hub-foot"><span class="hub-stat" id="hubShopStat">보유 ${so.owned}/${so.total}</span><span class="hub-go">구경하기 ${icon('arrowRight', 13)}</span></span>
        </button>

        <button class="hub-card hub-rank" id="hubRank" data-hub="rank" type="button" style="--accent:#2ed689; --accent2:#f2c46d;">
          <span class="hub-ic">${icon('trophy', 30)}</span>
          <span class="hub-kicker en">RANK · RECORDS</span>
          <b class="hub-title">랭킹 · 기록</b>
          <span class="hub-sub">실제 플레이어 순위와 최근 전적 — 순이익 기준</span>
          <span class="hub-foot"><span class="hub-stat" id="hubRankStat">내 순위 —</span><span class="hub-go">보기 ${icon('arrowRight', 13)}</span></span>
        </button>
      </div>

      <section class="panel home-rank" id="homeRankPanel" role="button" tabindex="0" aria-label="전체 랭킹과 최근 기록 보기">
        <div class="panel-head">
          <h2 class="panel-title en">${icon('trophy', 14)} LEADERBOARD <span>랭킹</span></h2>
          <button class="home-rank-more" id="homeRankMore" type="button">전체 랭킹 · 최근 기록 ${icon('arrowRight', 12)}</button>
        </div>
        <ol class="lb-list home-lb-list" id="lbList"><li class="lb-empty"><span>불러오는 중…</span></li></ol>
      </section>

      <p class="lobby-foot">BLUFF CLUB v1.1 · 100% 가상 칩 전용 — 실제 화폐·충전·환전·거래 없음</p>
    </section>`;

  const elChips = $('#heroChips', root);
  const elStreakNum = $('#heroStreakNum', root);
  const elDaily = $('#dailyBtn', root);
  const elBailout = $('#bailoutBtn', root);
  const elNick = $('#nickLabel', root);
  const elNickAv = $('#homeNickAv', root);
  const elLb = $('#lbList', root);
  const elNotice = $('#noticeBanner', root);
  const elPlayStat = $('#hubPlayStat', root);
  const elShopStat = $('#hubShopStat', root);
  const elRankStat = $('#hubRankStat', root);
  const elPanel = $('#homeRankPanel', root);

  let boardToken = 0;

  // ---------- notice banner (admin-written, read-only here) ----------
  function renderNotice(n) {
    if (!elNotice) return;
    if (n && n.text) {
      elNotice.hidden = false;
      elNotice.innerHTML = `${icon('megaphone', 15)}<span>${esc(n.text)}</span>`;
    } else {
      elNotice.hidden = true;
      elNotice.innerHTML = '';
    }
  }
  renderNotice(cachedNotice());
  loadNotice().then(renderNotice).catch(() => {});
  const offNotice = subscribeNotice(renderNotice);
  scope.add(offNotice);

  // ---------- leaderboard (real players only) ----------
  function renderBoard(res) {
    if (!elLb) return;
    const tiNow = state.titleInfo();
    if (elRankStat) {
      if (res.me) {
        const pos = res.rows.findIndex((r) => r.me) + 1;
        elRankStat.textContent = res.total >= 2 && pos >= 1 ? `내 순위 ${pos}위` : '친구 기록 없음';
      } else {
        elRankStat.textContent = '실제 플레이어 순위';
      }
    }
    if (res.total <= 1) {
      const net = state.lbMe.net;
      elLb.innerHTML = `<li class="lb-empty-vip compact">
          <span class="lb-empty-ic">${icon('trophy', 18)}</span>
          <div class="lb-empty-txt">
            <b>${esc(EMPTY_RANK_MSG)}</b>
            <small>내 기록 · 순익 <b class="tabular ${net >= 0 ? 'pos' : 'neg'}">${signed(net)}</b> · ${state.lbMe.wins}승 ${state.lbMe.played}판</small>
          </div>
        </li>`;
      return;
    }
    elLb.innerHTML = res.rows
      .slice(0, 5)
      .map((r, i) => `<li class="lb-row ${r.me ? 'me' : ''}">
          <span class="lb-rank tabular ${i < 3 ? 'top' : ''}">${i + 1}</span>
          <span class="lb-name">${esc(r.name)}${r.me ? `<em class="lb-tag you">YOU</em><span class="title-chip title-${tiNow.id} sm">${esc(tiNow.text)}</span>` : ''}</span>
          <span class="lb-meta tabular">${r.wins}승 · ${r.played}판</span>
          <span class="lb-net tabular ${r.net >= 0 ? 'pos' : 'neg'}">${signed(r.net)}</span>
        </li>`)
      .join('');
  }

  async function refreshBoard() {
    const token = ++boardToken;
    const res = await fetchLeaderboard(state.leaderboardMe());
    if (token !== boardToken || !scope.alive) return;
    renderBoard(res);
  }

  // ---------- wallet / profile ----------
  function updateWallet(anim = true) {
    const chips = state.chips;
    const prev = Number(elChips.dataset.val || chips);
    if (anim && prev !== chips) animateNumber(elChips, prev, chips, 520);
    else elChips.textContent = fmt(chips);
    elChips.dataset.val = String(chips);
    elStreakNum.textContent = String(state.streak);
    const sb = $('#streakBox', root);
    if (sb) sb.classList.toggle('hot', state.streak >= 2);
    const sbTitle = sb ? sb.querySelector('small') : null;
    if (sbTitle) sbTitle.textContent = `최고 ${state.bestStreak}`;
    if (sb) sb.title = `연속 승리 ${state.streak} · 최고 ${state.bestStreak}`;

    const av = state.dailyAvailable();
    elDaily.disabled = !av;
    elDaily.classList.toggle('btn-gold', av);
    elDaily.classList.toggle('btn-ghost', !av);
    elDaily.innerHTML = av ? `${icon('bolt', 13)} 일일 보너스 +2,500` : `${icon('check', 13)} 오늘 수령 완료`;
    elBailout.hidden = !(state.chips < 200);

    elNick.textContent = state.nickname;
    const ti = state.titleInfo();
    if (elNickAv) {
      elNickAv.textContent = String(state.nickname || '?').slice(0, 1).toUpperCase();
      elNickAv.className = `profile-av ring-${ti.id}`;
    }
    if (elPlayStat) elPlayStat.textContent = `${state.lbMe.played}판 · ${state.lbMe.wins}승`;
    const o = shopOwnedCount();
    if (elShopStat) elShopStat.textContent = `보유 ${o.owned}/${o.total}`;

    refreshBoard();
  }

  // ---------- events ----------
  function goHub(hub) {
    if (hub === 'play') ctx.go('#/play');
    else if (hub === 'multi') ctx.go('#/multi');
    else if (hub === 'shop') ctx.go('#/shop');
    else if (hub === 'rank') ctx.go('#/rank');
  }

  scope.on(root, 'click', async (e) => {
    audio.unlock();
    const hub = e.target.closest('[data-hub]');
    if (hub) {
      audio.click();
      goHub(hub.getAttribute('data-hub'));
      return;
    }
    if (e.target.closest('#homeRankMore') || e.target.closest('#homeRankPanel')) {
      audio.click();
      ctx.go('#/rank');
      return;
    }
    if (e.target.closest('#nickBtn')) {
      audio.click();
      openNicknameModal(ctx, { source: 'lobby' });
      return;
    }
    if (e.target.closest('#dailyBtn')) {
      if (state.claimDaily()) {
        audio.cashout();
        toast('일일 보너스 +2,500 CHIPS 수령!', 'gold');
        fx.coinsFrom(fx.w / 2, fx.h * 0.52, '#chipPill', 12);
        const r = elDaily.getBoundingClientRect();
        fx.burst(r.left + r.width / 2, r.top + r.height / 2, { count: 16, colors: ['#ffe1a1', '#f2c46d', '#ffffff'], speed: [2, 6] });
      }
      return;
    }
    if (e.target.closest('#bailoutBtn')) {
      if (state.claimBailout()) {
        audio.cashout();
        toast('파산 구제 충전 +3,000 CHIPS!', 'gold');
        fx.coinsFrom(fx.w / 2, fx.h * 0.52, '#chipPill', 12);
      }
    }
  });
  scope.on(root, 'keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target && e.target.id === 'homeRankPanel') {
      e.preventDefault();
      ctx.go('#/rank');
    }
  });

  updateWallet(false);
  const unsub = state.subscribe(() => updateWallet(true));
  scope.add(unsub);

  return {
    name: 'lobby',
    destroy() {
      scope.destroy();
    },
    debug() {
      return { screen: 'lobby', chips: state.chips, guest: !state.isLoggedIn, admin: state.isAdmin, nickname: state.nickname };
    },
  };
}
