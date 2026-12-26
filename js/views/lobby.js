// BLUFF CLUB v2.0 — Home: living 3D basement backdrop + one focused 3D Buckshot Roulette table.
// Keeps accounts, nickname pill, chips/streak, daily bonus, bailout, real leaderboard, shop deals & credits.

import { icon } from '../core/icons.js?v=3.5.5';
import { $, esc, fmt, signed, createScope, animateNumber } from '../core/util.js?v=3.5.5';
import { fetchLeaderboard, EMPTY_RANK_MSG } from '../core/leaderboard.js?v=3.5.5';
import { getDailyDeals, SHOP, SHOP_CATS } from '../core/shop.js?v=3.5.5';
import { loadNotice, subscribeNotice, cachedNotice } from '../core/notice.js?v=3.5.5';
import { openProfileModal } from './profile.js?v=3.5.5';
import { avatarHTML } from '../core/identity.js?v=3.5.5';
import { mountHomeStage } from '../game3d/home.js?v=3.5.5';
import { presenceBadgeHTML, updatePresenceBadges, subscribePresence, setPresenceStatus, getOnline } from '../core/presence.js?v=3.5.5';
import { openFriendsModal, updateFriendBadges, refreshFriendsCache, setFriendsChangedHandler, addFriendById, getFriendsCache } from './friends.js?v=3.5.5';
import { openBugReportModal } from './bugreport.js?v=3.5.5';
import { openCodeModal } from './codes.js?v=3.5.5';
import { missionSummary, openMissionsModal } from '../core/missions.js?v=3.5.5';
import { todayChallenge, challengeClearedToday } from '../core/daily-challenge.js?v=3.5.5';
import { APP_LABEL } from '../core/update.js?v=3.5.5';

export function mountLobby(root, ctx) {
  const { state, audio, fx, toast } = ctx;
  const scope = createScope();
  try {
    audio.startAmbience();
    audio.startHomeBgm();
  } catch (_) {}
  setPresenceStatus('lobby', '');
  const ti0 = state.titleInfo();
  const initial = String(state.nickname || '?').slice(0, 1).toUpperCase();
  const deals = getDailyDeals();
  const topDeal = deals.slice().sort((a, b) => b.percent - a.percent)[0];
  // v3.2 #36281: today's special-rule challenge (00:00 KST rotation) — badge + entry on the home lobby
  const dch = todayChallenge();
  const dchDone = challengeClearedToday(state);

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
  // v2.4 #31095 (오늘의 특가 floating mini card): today's discounted shop item tucked into the open corner —
  // never covers the title / 시작하기 / LEADERBOARD. Dismissible for the current session.
  const dealItem = topDeal ? ((SHOP[topDeal.cat] && SHOP[topDeal.cat].items) || []).find((it) => it.id === topDeal.id) || null : null;
  const dealHidden = !!topDeal && sessionStorage.getItem('bluffclub.homedeal.hidden.v1') === topDeal.dayKey;
  function dealCardHTML() {
    if (!topDeal || !dealItem || dealHidden) return '';
    const cat = topDeal.cat;
    let prev = '';
    if (cat === 'finish' || cat === 'crt' || cat === 'mask' || cat === 'gunmodel' || cat === 'cardskin') prev = `<img src="assets/shop/${cat}-${esc(topDeal.id)}.png" alt="${esc(dealItem.name)}" loading="lazy" draggable="false">`;
    else if (cat === 'title') prev = `<span class="avatar-demo ring-${esc(topDeal.id)}">${icon('crown', 18)}</span>`;
    else prev = `<span class="felt-dot felt-${esc(topDeal.id)}"></span>`;
    return `<aside class="home-deal-card" id="homeDealCard" aria-label="오늘의 특가">
      <div class="hd-top"><span class="hd-k">오늘의 특가</span><button type="button" class="hd-x" id="homeDealX" aria-label="오늘의 특가 숨기기">${icon('close', 12)}</button></div>
      <div class="hd-prev">${prev}</div>
      <div class="hd-name">${esc(dealItem.name)}</div>
      <div class="hd-row"><span class="hd-disc">-${Number(topDeal.percent) || 0}%</span><span class="hd-old tabular">${fmt(topDeal.original)}</span><span class="hd-now tabular">${fmt(topDeal.price)}</span></div>
      <button type="button" class="hd-go" id="homeDealGo">보러 가기 ${icon('arrowRight', 11)}</button>
    </aside>`;
  }

  root.innerHTML = `
    <section class="lobby home home-v2" data-screen="lobby">
      <div id="homeStageRoot" class="home-stage-root"></div>
      <div class="home-shade"></div>
      ${dealCardHTML()}
      <div class="home-content">
        <div id="noticeBanner" class="notice-banner" hidden></div>

        <header class="hv2-hero">
          <div class="hv2-kicker"><span class="hv2-dot"></span> LIVE TABLE FEED · BASEMENT 01 · 100% VIRTUAL CHIPS <span class="hv2-live">${presenceBadgeHTML('lobbyPresence')}</span></div>
          <h1 class="hv2-title">BUCKSHOT <em>ROULETTE</em></h1>
          <p class="hv2-sub">벅샷 룰렛 3D <span>— 마지막 한 발이 당신의 차례입니다.</span></p>
          <div class="hv2-cta">
            <button class="btn btn-gold btn-xl hv2-start" id="hubPlay" data-hub="play" type="button">
              <span class="en">시작하기</span><small>ENTER THE TABLE</small> ${icon('arrowRight', 17)}
            </button>
            <a class="btn hv2-mini hv2-debtpit-btn" id="hubDebtPitBtn" href="./debt-pit/" aria-label="DEBT PIT · 슬롯 지옥 — 새 독립 게임 시작">
              <b class="en">DEBT PIT</b><small>슬롯 지옥</small><i class="hdp-new-dot">NEW</i>
            </a>
            <button class="btn btn-ghost hv2-multi" id="hubMulti" data-hub="multi" type="button">${icon('users', 15)} 멀티 2~4인</button>
            <button class="btn btn-ghost hv2-mini" id="hubFriends" type="button">${icon('users', 15)} 친구 <span class="friend-req-badge" data-friend-req-badge></span></button>
            <button class="btn btn-ghost hv2-mini" id="hubCode" type="button">${icon('gift', 15)} 코드 입력</button>
            <button class="btn btn-ghost hv2-mini" id="hubShop" data-hub="shop" type="button">${icon('shop', 15)} 상점${topDeal ? `<i class="hv2-deal">-${topDeal.percent}%</i>` : ''}</button>
            <button class="btn btn-ghost hv2-mini" id="hubRank" data-hub="rank" type="button">${icon('trophy', 15)} 랭킹</button>
            <button class="btn btn-ghost hv2-mini hv2-roulette" id="hubRoulette" type="button">${icon('sparkles', 15)} 출석 룰렛${state.rouletteAvailable() ? '<i class="hv2-dot-new"></i>' : ''}</button>
            <button class="btn btn-ghost hv2-mini hv2-jackpot" id="hubJackpot" type="button">${icon('bolt', 15)} 잭팟 777${state.jackpotFreeAvailable() ? '<i class="hv2-dot-new"></i>' : ''}</button>
            <button class="btn btn-ghost hv2-mini hv2-collection" id="hubCollection" type="button">${icon('trophy', 15)} 도감 · 진열장</button>
            <button class="btn btn-ghost hv2-mini" id="hubSettings" type="button">${icon('sliders', 15)} 설정</button>
            <button class="btn btn-ghost hv2-mini" id="hubMinigames" type="button">${icon('dice', 15)} 미니게임 <b class="mini-quota tabular">${state.minigameRemaining()}/30</b></button>
            <button class="btn btn-ghost hv2-mini hv2-bank" id="hubBank" type="button">${icon('bank', 15)} 은행 ATM <b class="mini-quota tabular" id="hubBankBal">${fmt(state.bank)}</b></button>
          </div>
        </header>

        <div class="hv2-strip">
          <button class="home-profile hv2-profile" id="nickBtn" type="button" title="프로필 꾸미기" aria-label="프로필 꾸미기">
            <span id="homeNickAv">${avatarHTML(state.profile, { cls: 'av-md' })}</span>
            <span class="profile-txt"><small class="en">PLAYER · 서약자</small><b id="nickLabel">${esc(state.nickname)}</b><span class="prof-status" id="homeStatusLabel">${esc(state.status || '')}</span></span>
            <span class="profile-edit">${icon('edit', 13)}</span>
          </button>
          <div class="hv2-wallet">
            <span class="wc-label en">MY CHIPS</span>
            <b class="wc-num tabular" id="heroChips" data-val="0">0</b>
          </div>
          <span class="hub-streak hv2-streak" id="streakBox">${icon('flame', 13)} <b class="tabular" id="heroStreakNum">0</b><span class="en">STREAK</span></span>
          <button class="btn btn-gold btn-sm hub-daily" id="dailyBtn" type="button"></button>
          <button class="btn btn-crimson btn-sm" id="bailoutBtn" type="button" hidden>${icon('shield', 13)} 구제 충전 +3,000</button>
        </div>

        <button type="button" class="home-missions-slim" id="hubMissions" aria-label="오늘의 미션 보기">
          <span class="hms-ic">${icon('target', 15)}</span>
          <span class="hms-txt"><b class="en">DAILY MISSIONS</b><small id="hmsSub">오늘의 미션 3종 · 0/3 완료</small></span>
          <span class="hms-go" id="hmsGo">오늘의 미션 ${icon('arrowRight', 12)}</span>
          <i class="hms-dot" aria-hidden="true"></i>
        </button>

        <button type="button" class="home-challenge-slim ${dchDone ? 'done' : ''}" id="hubChallenge" aria-label="오늘의 일일 챌린지 도전">
          <span class="hcs-ic">${icon('sparkles', 15)}</span>
          <span class="hcs-txt">
            <b class="en">DAILY CHALLENGE · #${dch.no} ${esc(dch.name)} <i class="hcs-tag ${dchDone ? 'done' : 'new'}">${dchDone ? '오늘 보상 수령 완료' : `첫 클리어 +${fmt(dch.reward)} CHIPS`}</i></b>
            <small class="hcs-rule"><i>룰</i> ${esc(dch.rule)}</small>
            <small class="hcs-counter"><i>대응 보정</i> ${esc(dch.counter)}</small>
          </span>
          <span class="hcs-go" id="hcsGo">${dchDone ? '재도전' : '도전하기'} ${icon('arrowRight', 12)}</span>
        </button>

        <a class="home-debtpit" id="hubDebtPit" href="./debt-pit/" aria-label="DEBT PIT · 슬롯 지옥 — 새 독립 서브 게임 시작">
          <span class="hdp-slot" aria-hidden="true"><i>7</i><i>6</i><i>7</i></span>
          <span class="hdp-txt">
            <b class="en">NEW SIDE GAME · SLOT HELL <i class="hdp-new">v1.0</i></b>
            <strong>DEBT PIT <em>· 슬롯 지옥</em></strong>
            <small>빚 75코인에서 시작하는 5×3 슬롯 로그라이트 — 이자 ATM · 행운 유물 59종 · 비밀 전화로 1억을 탈출하라</small>
          </span>
          <span class="hdp-go">입장 <i aria-hidden="true">→</i></span>
        </a>

        <div class="hv2-cards">
          <div class="hv2-info">
            <span class="hv2-info-ic">${icon('shotgun', 20)}</span>
            <div><b>3라운드 상승</b><small>R1 HP 2 · 도구 2 → R2 HP 4 · 도구 3 → R3 HP 6 · 도구 4 + 제세동기 오프라인</small></div>
          </div>
          <div class="hv2-info">
            <span class="hv2-info-ic">${icon('saw', 20)}</span>
            <div><b>도구 8종 · 3D 트레이</b><small>돋보기 · 음료 캔 · 수갑 · 쇠톱 · 구급함 · 반전기 · 예언폰 · 스틸칩</small></div>
          </div>
          <div class="hv2-info">
            <span class="hv2-info-ic">${icon('users', 20)}</span>
            <div><b>2~4인 서바이벌 멀티</b><small>마지막 생존자가 판돈 독식 — 초대 코드 하나로 친구와 실시간</small></div>
          </div>
        </div>

        <section class="panel home-rank hv2-rank" id="homeRankPanel" role="button" tabindex="0" aria-label="전체 랭킹과 최근 기록 보기">
          <div class="panel-head">
            <h2 class="panel-title en">${icon('trophy', 14)} LEADERBOARD <span>실제 플레이어 랭킹</span></h2>
            <button class="home-rank-more" id="homeRankMore" type="button">전체 랭킹 · 최근 기록 ${icon('arrowRight', 12)}</button>
          </div>
          <ol class="lb-list home-lb-list" id="lbList"><li class="lb-empty"><span>불러오는 중…</span></li></ol>
        </section>

        <footer class="lobby-foot hv2-foot">
          <span>BUCKSHOT ROULETTE ${esc(APP_LABEL)} · 100% 가상 칩 전용 — 실제 화폐·충전·환전·거래 없음</span>
          <button type="button" class="lobby-bug-btn" id="bugReportBtn">${icon('chat', 12)} 버그 제보</button>
        </footer>
      </div>
    </section>`;

  const stage = mountHomeStage(root.querySelector('#homeStageRoot'));

  const elChips = $('#heroChips', root);
  const elStreakNum = $('#heroStreakNum', root);
  const elDaily = $('#dailyBtn', root);
  const elBailout = $('#bailoutBtn', root);
  const elNick = $('#nickLabel', root);
  const elNickAv = $('#homeNickAv', root);
  const elLb = $('#lbList', root);
  const elNotice = $('#noticeBanner', root);
  const elRankStat = $('#hubRankStat', root);
  const elPlayStat = $('#hubPlayStat', root);
  const elShopStat = $('#hubShopStat', root);

  let boardToken = 0;

  function renderNotice(n) {
    if (!elNotice) return;
    if (n && (n.text || n.maintenance)) {
      elNotice.hidden = false;
      elNotice.classList.toggle('maint', !!n.maintenance);
      elNotice.innerHTML = `${icon(n.maintenance ? 'shield' : 'megaphone', 15)}<span>${n.maintenance ? '<b class="en">MAINTENANCE</b> · 점검 중' + (n.text ? ' — ' + esc(n.text) : '') : esc(n.text)}</span>`;
    } else {
      elNotice.hidden = true;
      elNotice.innerHTML = '';
    }
  }
  renderNotice(cachedNotice());
  loadNotice().then(renderNotice).catch(() => {});
  const offNotice = subscribeNotice(renderNotice);
  scope.add(offNotice);

  function renderBoard(res) {
    if (!elLb) return;
    const tiNow = state.titleInfo();
    if (elRankStat) {
      if (res.me) {
        const pos = res.rows.findIndex((r) => r.me) + 1;
        elRankStat.textContent = res.total >= 2 && pos >= 1 ? `내 순위 ${pos}위` : '실제 플레이어 순위';
      } else elRankStat.textContent = '실제 플레이어 순위';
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
          <span class="lb-name">${r.me ? avatarHTML(state.profile, { cls: 'av-xs' }) : ''}<span class="lb-name-txt">${esc(r.name)}</span>${r.me ? `<em class="lb-tag you">YOU</em><span class="title-chip title-${tiNow.id} sm">${esc(tiNow.text)}</span>` : ''}${!r.me && r.norm ? `<button type="button" class="lb-addfr" data-act="add-friend" data-id="${esc(r.norm)}" data-name="${esc(r.name)}" title="친구 추가"><i aria-hidden="true">+</i>친구</button>` : ''}</span>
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

  function updateWallet(anim = true) {
    const chips = state.chips;
    const prev = Number(elChips.dataset.val || chips);
    if (anim && prev !== chips) animateNumber(elChips, prev, chips, 520);
    else elChips.textContent = fmt(chips);
    elChips.dataset.val = String(chips);
    elStreakNum.textContent = String(state.streak);
    const sb = $('#streakBox', root);
    if (sb) {
      sb.classList.toggle('hot', state.streak >= 2);
      sb.title = `연속 승리 ${state.streak} · 최고 ${state.bestStreak}`;
    }

    const av = state.dailyAvailable();
    elDaily.disabled = !av;
    elDaily.classList.toggle('btn-gold', av);
    elDaily.classList.toggle('btn-ghost', !av);
    elDaily.innerHTML = av ? `${icon('bolt', 13)} 일일 보너스 +2,500` : `${icon('check', 13)} 오늘 수령 완료`;
    elBailout.hidden = !(state.chips < 200);

    elNick.textContent = state.nickname;
    const ti = state.titleInfo();
    if (elNickAv) elNickAv.innerHTML = avatarHTML(state.profile, { cls: 'av-md' });
    const hsl = $('#homeStatusLabel', root); if (hsl) hsl.textContent = state.status || '';
    const rb = $('#hubRoulette', root); if (rb) rb.classList.toggle('ready', state.rouletteAvailable());
    const mq = root.querySelector('.mini-quota'); if (mq) mq.textContent = `${state.minigameRemaining()}/30`;
    const hb = $('#hubBankBal', root); if (hb) hb.textContent = fmt(state.bank);
    // v2.9 #34796: 오늘의 미션 슬림 카드 — 완료·수령 가능 상태 반영
    const hms = $('#hubMissions', root);
    if (hms) {
      const ms = missionSummary(state);
      const claimable = ms.claimable > 0 || ms.bonusClaimable;
      hms.classList.toggle('claimable', claimable);
      hms.classList.toggle('doneall', ms.claimedCount >= 3 && (ms.bonusClaimed || ms.bonusClaimable));
      const sub = $('#hmsSub', root);
      if (sub) sub.textContent = `오늘의 미션 3종 · ${ms.doneCount}/3 완료${ms.claimable ? ` · 수령 가능 ${ms.claimable}` : ms.bonusClaimable ? ' · 3/3 보너스!' : ''}`;
      const go = $('#hmsGo', root);
      if (go) go.innerHTML = claimable ? `${icon('gift', 12)} 보상 받기` : `오늘의 미션 ${icon('arrowRight', 12)}`;
    }
    if (elPlayStat) elPlayStat.textContent = `${state.lbMe.played}판 · ${state.lbMe.wins}승`;
    const o = shopOwnedCount();
    if (elShopStat) elShopStat.textContent = `보유 ${o.owned}/${o.total}`;
    refreshBoard();
  }

  function goWithGlide(hash) {
    if (hash === '#/play' || hash.startsWith('#/play?')) {
      audio.startAmbience();
      stage.glide(() => {
        if (scope.alive) ctx.go(hash);
      }, 0.95);
    } else {
      ctx.go(hash);
    }
  }

  scope.on(root, 'click', async (e) => {
    audio.unlock();
    const hub = e.target.closest('[data-hub]');
    if (hub) {
      audio.click();
      goWithGlide(hub.getAttribute('data-hub') === 'play' ? '#/play' : `#/${hub.getAttribute('data-hub')}`);
      return;
    }
    if (e.target.closest('#homeDealX')) {
      try { sessionStorage.setItem('bluffclub.homedeal.hidden.v1', topDeal ? topDeal.dayKey : '1'); } catch (_) {}
      const card = $('#homeDealCard', root);
      if (card) card.remove();
      try { audio.click(); } catch (_) {}
      return;
    }
    if (e.target.closest('#homeDealGo')) {
      try { audio.click(); } catch (_) {}
      goWithGlide('#/shop');
      return;
    }
    if (e.target.closest('#homeRankMore') || e.target.closest('#homeRankPanel') || e.target.closest('#hubRank')) {
      audio.click();
      ctx.go('#/rank');
      return;
    }
    if (e.target.closest('#openCredits')) {
      audio.click();
      if (typeof ctx.openCredits === 'function') ctx.openCredits();
      return;
    }
    if (e.target.closest('#hubFriends')) {
      audio.click();
      openFriendsModal(ctx);
      return;
    }
    if (e.target.closest('#bugReportBtn')) {
      audio.click();
      openBugReportModal(ctx);
      return;
    }
    if (e.target.closest('#hubCode')) {
      audio.click();
      openCodeModal(ctx);
      return;
    }
    const addFr = e.target.closest('[data-act="add-friend"]');
    if (addFr) {
      audio.click();
      addFriendById(addFr.getAttribute('data-id'), addFr.getAttribute('data-name'), ctx);
      return;
    }
    if (e.target.closest('#nickBtn')) {
      audio.click();
      openProfileModal(ctx);
      return;
    }
    if (e.target.closest('#hubChallenge')) {
      audio.click();
      goWithGlide('#/play?challenge=1');
      return;
    }
    if (e.target.closest('#hubRoulette')) {
      audio.click();
      goWithGlide('#/roulette');
      return;
    }
    if (e.target.closest('#hubJackpot')) {
      audio.click();
      goWithGlide('#/jackpot');
      return;
    }
    if (e.target.closest('#hubCollection')) {
      audio.click();
      goWithGlide('#/collection');
      return;
    }
    if (e.target.closest('#hubSettings')) {
      audio.click();
      if (ctx.openSettings) ctx.openSettings();
      return;
    }
    if (e.target.closest('#hubMinigames')) {
      audio.click();
      goWithGlide('#/minigames');
      return;
    }
    if (e.target.closest('#hubBank')) {
      audio.click();
      goWithGlide('#/bank');
      return;
    }
    if (e.target.closest('#hubMissions')) {
      audio.click();
      openMissionsModal(ctx);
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
  // live presence badge + friend request badge
  try { updatePresenceBadges(root); } catch (_) {}
  updateFriendBadges();
  refreshFriendsCache().then(() => updateFriendBadges()).catch(() => {});
  const offPresence = subscribePresence(() => { try { updatePresenceBadges(root); } catch (_) {} });
  scope.add(offPresence);
  setFriendsChangedHandler(() => { try { updateFriendBadges(); } catch (_) {} });
  scope.add(() => setFriendsChangedHandler(null));

  return {
    name: 'lobby',
    destroy() {
      stage.destroy();
      scope.destroy();
    },
    debug() {
      return { screen: 'lobby', chips: state.chips, guest: !state.isLoggedIn, admin: state.isAdmin, nickname: state.nickname, scene3d: stage.scene ? { ready: stage.scene.ready, loaded: stage.scene.loaded, errors: stage.scene.errors } : null };
    },
  };
}
