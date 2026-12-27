// BLUFF CLUB — app entry: topbar, hash router, shared context, cosmetics

import { state } from './core/state.js?v=3.5.6';
import { audio } from './core/audio.js?v=3.5.6';
import { fx } from './core/fx.js?v=3.5.6';
import { icon } from './core/icons.js?v=3.5.6';
import { $, esc, fmt, parseHash, animateNumber } from './core/util.js?v=3.5.6';
import { openRules, confirmDialog, toast, closeModal } from './core/ui.js?v=3.5.6';
import { setLeaderboardAdapter, getLeaderboardAdapter } from './core/leaderboard.js?v=3.5.6';
import { CLOUD_SYNC, DEFAULT_RTDB_BASE } from './core/storage.js?v=3.5.6';
import { mountLobby } from './views/lobby.js?v=3.5.6';
import { mountPlay } from './views/play.js?v=3.5.6';
import { mountRank } from './views/rank.js?v=3.5.6';
import { mountShop } from './views/shop.js?v=3.5.6';
import { mountRoulette } from './views/roulette.js?v=3.5.6';
import { mountMinigames } from './views/minigames.js?v=3.5.6';
import { mountBank } from './views/bank.js?v=3.5.6';
import { mountJackpot } from './views/jackpot.js?v=3.5.6';
import { mountCollection } from './views/collection.js?v=3.5.6';
import { openSettingsModal } from './views/settings.js?v=3.5.6';
import { openAuthModal, openAccountModal } from './views/auth.js?v=3.5.6';
import { openNicknameModal } from './views/nickname.js?v=3.5.6';
import { openProfileModal } from './views/profile.js?v=3.5.6';
import { avatarHTML } from './core/identity.js?v=3.5.6';
import { openAdminConsole } from './views/admin.js?v=3.5.6';
import { loadNotice } from './core/notice.js?v=3.5.6';
import { getDailyDeals, effectivePrice, msUntilKstMidnight, shopItem } from './core/shop.js?v=3.5.6';
import { fetchLeaderboard, submitLeaderboard, isRankedPlayer, resetCloudLeaderboardV21 } from './core/leaderboard.js?v=3.5.6';
import { mountBuckshot } from './games/buckshot.js?v=3.5.6';
import { Net } from './multi/net.js?v=3.5.6';
import { mountMultiLobby } from './multi/lobby.js?v=3.5.6';
import { mountMpBuckshot } from './multi/mp-buckshot.js?v=3.5.6';
import { openCreditsModal } from './game3d/credits.js?v=3.5.6';
import { stopHeartbeatTension } from './core/heartbeat-tense.js?v=3.5.6';
import { startUpdateWatch, showWhatsNew, shouldShowWhatsNew, checkForUpdate } from './core/update.js?v=3.5.6';
import { setSocialMe, guestUserId, syncDirectory, socialMe } from './core/social.js?v=3.5.6';
import { initPresence, refreshPresenceNow, updatePresenceBadges, presenceBadgeHTML, subscribePresence, setPresenceStatus } from './core/presence.js?v=3.5.6';
import { startSocialWatcher, bindDuelBanner, openFriendsModal } from './views/friends.js?v=3.5.6';
import { loadNotice as loadGlobalNotice, subscribeNotice as subscribeGlobalNotice, cachedNotice as cachedGlobalNotice } from './core/notice.js?v=3.5.6';
import { openMissionsModal } from './core/missions.js?v=3.5.6';
import { openCodeModal } from './views/codes.js?v=3.5.6';
import { openBugReportModal } from './views/bugreport.js?v=3.5.6';
import { todayChallenge } from './core/daily-challenge.js?v=3.5.6';
import { initPhoneUI, syncPhoneChrome } from './core/mobile.js?v=3.5.6';

// QA hook: tests may set window.__BLUFF_QA__.speed = 0.2 to shorten AI/reveal delays.
globalThis.__BLUFF_QA__ = globalThis.__BLUFF_QA__ || { speed: 1 };

// v3.1 #36181 (IMG_1164): 홈 화면에 추가(PWA standalone) 감지 — html.is-standalone 이면 상단 상태바 안전 여백을 강제 적용
// (iPadOS standalone 에서 상태바 시계·배터리가 BUCKSHOT ROULETTE 로고 / 음소거 버튼을 가리던 문제).
try {
  const standaloneMQ = window.matchMedia ? window.matchMedia('(display-mode: standalone)') : null;
  const applyStandaloneClass = () => {
    const on = !!(navigator.standalone === true || (standaloneMQ && standaloneMQ.matches));
    document.documentElement.classList.toggle('is-standalone', on);
  };
  applyStandaloneClass();
  if (standaloneMQ && standaloneMQ.addEventListener) standaloneMQ.addEventListener('change', applyStandaloneClass);
  else if (standaloneMQ && standaloneMQ.addListener) standaloneMQ.addListener(applyStandaloneClass);
} catch (_) {}

// v2.0 pivot: ONLY the 3D Buckshot Roulette table remains. Old 4 game routes fall back to the lobby.
const GAME_MOUNTS = { buckshot: mountBuckshot };
const MP_MOUNTS = { buckshot: mountMpBuckshot };

let currentView = null;
let shownChips = 0;

function makeCtx() {
  return {
    state,
    audio,
    fx,
    go,
    openRules: (key) => openRules(key),
    confirm: confirmDialog,
    toast,
    openCredits: () => openCreditsModal(),
    openSettings: () => openSettingsModal(makeCtx()),
    rerender: () => renderRoute(),
  };
}

function go(hash) {
  const h = hash.startsWith('#') ? hash : '#' + hash;
  if (location.hash === h || (!location.hash && h === '#/lobby')) {
    renderRoute();
  } else {
    location.hash = h;
  }
}

// v2.7 #33474/#33485: 비로그인 상태에서는 로비/게임 화면 자체를 숨기고 닫기(×) 없는 전체화면 인증 게이트만 표시.
function authGateOpen() {
  return !!document.querySelector('.modal-back .auth-gate');
}
function applyAuthGate() {
  const gated = !state.isLoggedIn;
  document.body.classList.toggle('auth-gated', gated);
  if (!gated) {
    if (authGateOpen()) { try { closeModal(true); } catch (_) {} }
    return;
  }
  if (!authGateOpen()) {
    let hasAcc = true;
    try { hasAcc = Object.keys(JSON.parse(localStorage.getItem('bluffclub.accounts.v1') || '{}')).length > 0; } catch (_) {}
    openAuthModal(makeCtx(), { mode: hasAcc ? 'login' : 'signup', gate: true });
  }
}

function renderRoute() {
  if (!state.isLoggedIn) {
    if (currentView) { try { currentView.destroy(); } catch (e) {} currentView = null; }
    const sc = $('#screen');
    if (sc) sc.innerHTML = '';
    window.__bluff.currentView = null;
    applyAuthGate();
    return;
  }
  const { path, query } = parseHash();
  if (currentView) {
    try {
      currentView.destroy();
    } catch (e) {
      console.error(e);
    }
    currentView = null;
  }
  const screen = $('#screen');
  if (!screen) return;
  screen.innerHTML = '';
  try {
    window.scrollTo(0, 0);
  } catch (_) {}
  document.body.dataset.screen = path;
  const ctx = makeCtx();
  // v2.2 live presence status per screen (로비 / 대기실 / 게임 중)
  try {
    if (path === 'multi') setPresenceStatus('room', '');
    else if (path === 'buckshot') setPresenceStatus('playing', '');
    else setPresenceStatus('lobby', '');
  } catch (_) {}

  if (path === 'multi') {
    currentView = mountMultiLobby(screen, ctx, query);
  } else if (path === 'shop') {
    currentView = mountShop(screen, ctx);
  } else if (path === 'roulette') {
    currentView = mountRoulette(screen, ctx);
  } else if (path === 'minigames') {
    currentView = mountMinigames(screen, ctx, query);
  } else if (path === 'bank') {
    currentView = mountBank(screen, ctx);
  } else if (path === 'jackpot') {
    currentView = mountJackpot(screen, ctx);
  } else if (path === 'collection') {
    currentView = mountCollection(screen, ctx);
  } else if (path === 'hilo' || path === 'rr') {
    currentView = mountMinigames(screen, ctx, Object.assign({}, query, { game: path }));
  } else if (path === 'profile') {
    currentView = mountLobby(screen, ctx);
    setTimeout(() => { try { openProfileModal(makeCtx()); } catch (_) {} }, 60);
  } else if (path === 'play') {
    currentView = mountPlay(screen, ctx, query);
  } else if (path === 'rank') {
    currentView = mountRank(screen, ctx);
  } else if (GAME_MOUNTS[path]) {
    const roomCode = query.room ? String(query.room).trim().toUpperCase() : '';
    if (roomCode) {
      const active = Net.getRoom();
      if (active && Net.getCode() === roomCode && active.status === 'playing' && active.game === path) {
        currentView = (MP_MOUNTS[path] || GAME_MOUNTS[path])(screen, ctx, { code: roomCode, query });
      } else {
        // Not connected yet (e.g., page reload mid-room): join through the room flow first.
        location.hash = '#/multi?room=' + encodeURIComponent(roomCode);
        return;
      }
    } else {
      currentView = GAME_MOUNTS[path](screen, ctx, query);
    }
  } else {
    currentView = mountLobby(screen, ctx);
  }
  window.__bluff.currentView = currentView;
  try { renderGlobalNotice(cachedGlobalNotice()); } catch (_) {}
  try { syncPhoneChrome(); } catch (_) {}
  // v3.5.6 — 홈 진입 시 WHAT'S NEW 1회 자동 노출 (이전 버전 표시 기록과 다를 때만) + 진입 시 업데이트 확인
  try { maybeAutoWhatsNew(path); } catch (_) {}
  try { checkForUpdate(); } catch (_) {}
}

// v3.5.6 — 버전이 바뀐 뒤 홈에 처음 들어올 때 What's New 모달을 정확히 1회 자동 노출 (닫으면 shown 키 저장 → 재노출 0)
function maybeAutoWhatsNew(path) {
  if (!state.isLoggedIn) return;
  if (path && path !== 'lobby') return;
  if (document.querySelector('.modal-back')) return;
  if (!shouldShowWhatsNew()) return;
  setTimeout(() => {
    try {
      if (!state.isLoggedIn || !shouldShowWhatsNew()) return;
      if (document.querySelector('.modal-back')) return;
      const p = (parseHash().path || 'lobby');
      if (p !== 'lobby') return;
      showWhatsNew();
    } catch (_) {}
  }, 420);
}

function applyCosmetics() {
  const shop = state.profile.shop;
  if (!shop) return;
  document.body.dataset.felt = shop.equipped.felt || 'emerald';
  document.body.dataset.finish = shop.equipped.finish || 'gunmetal';
  document.body.dataset.crt = shop.equipped.crt || 'emerald';
  document.body.dataset.title = shop.equipped.title || 'rookie';
  document.body.dataset.gunmodel = shop.equipped.gunmodel || 'base';
  const maskIt = shop.equipped.mask ? shopItem('mask', shop.equipped.mask) : null;
  document.body.dataset.mask = maskIt ? maskIt.file : '';
  // v3.0 ITEM SKIN — equipped 3D item skins map { slot: skinId } as JSON (scene swaps item templates live)
  document.body.dataset.itemskins = JSON.stringify(shop.equipped.itemskin || {});
  // v3.4 — basement room theme (4) × lighting mood (3) → live notify every active 3D scene
  document.body.dataset.room = state.roomTheme;
  document.body.dataset.mood = state.lightMood;
  try { (window.__BS_SCENES__ || []).forEach((sc) => { if (sc && sc._applyCosmetics) sc._applyCosmetics(); }); } catch (_) {}
  const tc = $('#titleChip');
  if (tc) {
    const t = state.titleInfo();
    tc.className = `title-chip top-title title-${t.id}`;
    tc.textContent = t.text;
  }
}

function renderAcctBtn() {
  const btn = $('#acctBtn');
  if (!btn) return;
  const t = state.titleInfo();
  if (state.isLoggedIn) {
    const admin = state.isAdmin;
    btn.className = 'acct-btn logged' + (admin ? ' admin' : '');
    btn.innerHTML = `<span class="acct-ring ring-${t.id}">${icon(admin ? 'crown' : 'user', 14)}</span><span class="acct-name">${esc(state.username)}</span>${admin ? '<em class="admin-chip">ADMIN</em>' : ''}`;
    btn.setAttribute('aria-label', `내 계정: ${state.username}${admin ? ' (관리자)' : ''}`);
    btn.title = admin ? '내 계정 · 운영자(ADMIN)' : '내 계정';
  } else {
    btn.className = 'acct-btn guest';
    btn.innerHTML = `<span class="acct-ring ring-${t.id}">${icon('user', 14)}</span><span class="acct-name">로그인</span>`;
    btn.setAttribute('aria-label', '로그인 / 회원가입');
    btn.title = '로그인 / 회원가입';
  }
}

function renderAdminEntry() {
  const muteBtn = $('#muteBtn');
  let btn = $('#adminBtn');
  if (state.isAdmin) {
    if (!btn && muteBtn) {
      btn = document.createElement('button');
      btn.type = 'button';
      btn.id = 'adminBtn';
      btn.className = 'btn btn-sm admin-top-btn';
      btn.title = '관리자 콘솔 열기';
      btn.setAttribute('aria-label', '관리자 콘솔 열기');
      btn.innerHTML = `${icon('crown', 13)} <span class="en">ADMIN</span>`;
      muteBtn.parentNode.insertBefore(btn, muteBtn);
      btn.addEventListener('click', () => {
        audio.unlock();
        audio.click();
        openAdminConsole(makeCtx());
      });
    }
  } else if (btn) {
    btn.remove();
  }
}

function refreshTopbar(animate = true) {
  const el = $('#chipNum');
  if (!el) return;
  const target = state.chips;
  if (animate && shownChips !== target) {
    animateNumber(el, shownChips, target, 480);
    const pill = $('#chipPill');
    if (pill) {
      pill.classList.remove('bump');
      void pill.offsetWidth;
      pill.classList.add('bump');
    }
  } else {
    el.textContent = fmt(target);
  }
  shownChips = target;
  const sn = $('#streakNum');
  if (sn) sn.textContent = String(state.streak);
  const sp = $('#streakPill');
  if (sp) sp.classList.toggle('hot', state.streak >= 2);
  const mb = $('#muteBtn');
  if (mb) {
    mb.innerHTML = icon(state.muted ? 'soundOff' : 'soundOn', 18);
    mb.setAttribute('aria-pressed', String(state.muted));
    mb.classList.toggle('muted', state.muted);
    mb.title = state.muted ? '효과음 켜기' : '효과음 끄기';
  }
  applyCosmetics();
  renderAcctBtn();
  renderAdminEntry();
  const np = $('#nickPillText');
  if (np) np.textContent = state.nickname;
  const ta = $('#topAvatar');
  if (ta) ta.innerHTML = avatarHTML(state.profile, { cls: 'av-sm' });
  const npl = $('#nickPill');
  if (npl) {
    npl.title = `닉네임 변경 · 현재: ${state.nickname}`;
    npl.setAttribute('aria-label', `닉네임 변경 (현재 ${state.nickname})`);
  }
}

function initTopbar() {
  const mark = $('#brandMark');
  if (mark) mark.innerHTML = icon('logo', 22);
  const ci = $('#chipPillIc');
  if (ci) ci.innerHTML = icon('coin', 15);
  const si = $('#streakPillIc');
  if (si) si.innerHTML = icon('flame', 13);

  const muteBtn = $('#muteBtn');

  // title chip (equipped VIP title, live beside nickname in header)
  const titleChip = document.createElement('span');
  titleChip.id = 'titleChip';
  titleChip.className = 'title-chip top-title title-rookie';
  titleChip.title = '내 칭호 · 상점에서 변경';
  muteBtn.parentNode.insertBefore(titleChip, muteBtn);

  // shop button
  const shopBtn = document.createElement('button');
  shopBtn.type = 'button';
  shopBtn.id = 'shopBtnTop';
  shopBtn.className = 'icon-btn top-shop';
  shopBtn.innerHTML = icon('shop', 18);
  shopBtn.title = 'VIP 상점';
  shopBtn.setAttribute('aria-label', 'VIP 상점 열기');
  muteBtn.parentNode.insertBefore(shopBtn, titleChip);

  // account button
  const acctBtn = document.createElement('button');
  acctBtn.type = 'button';
  acctBtn.id = 'acctBtn';
  acctBtn.className = 'acct-btn guest';
  muteBtn.parentNode.insertBefore(acctBtn, muteBtn);

  // nickname pill (1-tap edit · always visible in header, desktop & compact mobile)
  const nickPill = document.createElement('button');
  nickPill.type = 'button';
  nickPill.id = 'nickPill';
  nickPill.className = 'pill nick-pill';
  nickPill.title = '닉네임 변경 (1탭)';
  nickPill.setAttribute('aria-label', '닉네임 변경');
  nickPill.innerHTML = `<span class="top-av" id="topAvatar"></span><span class="nick-pill-name" id="nickPillText">${esc(state.nickname)}</span>${icon('edit', 13)}`;
  acctBtn.parentNode.insertBefore(nickPill, acctBtn);
  nickPill.addEventListener('click', () => {
    audio.unlock();
    audio.click();
    openProfileModal(makeCtx());
  });

  $('#brandBtn').addEventListener('click', () => {
    audio.unlock();
    audio.click();
    if (currentView && typeof currentView.requestExit === 'function') {
      currentView.requestExit();
      return;
    }
    go('#/lobby');
  });
  $('#chipPill').addEventListener('click', () => {
    audio.unlock();
    audio.chip();
    go('#/lobby');
  });
  muteBtn.addEventListener('click', () => {
    audio.unlock();
    const muted = state.toggleMute();
    audio.setMuted(muted);
    if (!muted) audio.click();
    refreshTopbar(false);
    toast(muted ? '효과음 OFF — 조용히 즐겨요' : '효과음 ON — 사운드 부활!', muted ? '' : 'gold', 1400);
  });
  shopBtn.addEventListener('click', () => {
    audio.unlock();
    audio.click();
    go('#/shop');
  });
  titleChip.addEventListener('click', () => {
    audio.unlock();
    audio.click();
    go('#/shop');
  });
  acctBtn.addEventListener('click', () => {
    audio.unlock();
    audio.click();
    const ctx = makeCtx();
    if (state.isLoggedIn) openAccountModal(ctx);
    else openAuthModal(ctx, { mode: 'login' });
  });

  const unlockOnce = () => {
    audio.unlock();
    document.removeEventListener('pointerdown', unlockOnce, true);
  };
  document.addEventListener('pointerdown', unlockOnce, true);

  // Delegated global button click SFX (#25737): every button/tab/pill/card tap gets a crisp
  // VIP tick (brighter chime on primary CTAs). Skips heavy-SFX actions & buttons whose own
  // handler already called audio.click() (tracked in AudioEngine.uiClick).
  document.addEventListener(
    'click',
    (e) => {
      const el = e.target && e.target.closest ? e.target.closest('button, [role="button"], a, .hub-card, .gcard, .shop-card, .title-chip-btn, .home-profile') : null;
      if (!el || el.disabled) return;
      if (el.matches('[data-sfx="off"]')) return;
      if (el.closest('[data-act="pull"], [data-act="shoot"], [data-act="item"], [data-act="respin"], [data-act="bank"], [data-act="double"], [data-act="spin"], [data-act="buy"]')) return;
      const primary = !!el.closest('.btn-gold, .btn-crimson, .btn-emerald, .lw-spin, [data-play], [data-instant], [data-hub], .hub-go, .gcard-play, .bs-shoot');
      audio.unlock();
      audio.uiClick(primary);
    },
    false
  );
}

function boot() {
  // v3.4.2 #38373: cloud profile sync + shared account auth are ON by default (custom URL only overrides the RTDB host)
  CLOUD_SYNC.configure(window.BLUFF_CLUB_FIREBASE_URL || DEFAULT_RTDB_BASE);

  // URL params: ?room=ABCD (invite link) and ?net=local (force BroadcastChannel transport)
  try {
    const sp = new URLSearchParams(location.search);
    const netParam = sp.get('net');
    if (netParam === 'local' || netParam === 'firebase') {
      Net.configure({ transport: netParam });
      globalThis.__BLUFF_QA__.net = netParam;
    }
    const roomParam = sp.get('room');
    if (roomParam && /^[A-Za-z0-9]{4}$/.test(roomParam.trim())) {
      location.hash = '#/multi?room=' + encodeURIComponent(roomParam.trim().toUpperCase());
    }
  } catch (_) {}

  state.boot();
  try { loadGlobalNotice(true); } catch (_) {}
  if (state.statsResetV21) {
    // v2.1 #28182: the local one-time stats reset just ran → also clear the cloud leaderboard's stale profit/loss.
    try { resetCloudLeaderboardV21().catch(() => {}); } catch (_) {}
  }
  audio.setMuted(state.muted);
  fx.init();
  initTopbar();
  loadNotice().catch(() => {});
  shownChips = state.chips;
  // v2.2: bind social identity + live presence + duel invite watcher
  syncSocialIdentity();
  initPresence();
  startSocialWatcher(makeCtx());
  bindDuelBanner(makeCtx());
  refreshTopbar(false);
  state.subscribe(() => {
    refreshTopbar(true);
    syncSocialIdentity();
    const wasGated = document.body.classList.contains('auth-gated');
    applyAuthGate();
    if (wasGated && state.isLoggedIn) renderRoute();
    if (!state.isLoggedIn) renderRoute();
  });
  subscribePresence(() => {
    try { updatePresenceBadges(document); } catch (_) {}
    try { renderGlobalNotice(cachedGlobalNotice()); } catch (_) {}
  });
  subscribeGlobalNotice((n) => { try { renderGlobalNotice(n); } catch (_) {} });
  // v3.4.4 #38572/#38581: chips · skins · theme · stats sync across browsers and tabs —
  // ① one pull right after boot, ② re-pull 5 s after the tab becomes visible again (debounced).
  try { state.pullCloudProfile().catch(() => {}); } catch (_) {}
  let cloudPullTimer = null;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || !state.isLoggedIn) return;
    clearTimeout(cloudPullTimer);
    cloudPullTimer = setTimeout(() => {
      cloudPullTimer = null;
      try { state.pullCloudProfile().catch(() => {}); } catch (_) {}
    }, 5000);
  });
  window.addEventListener('hashchange', renderRoute);
  if (!location.hash) {
    try {
      history.replaceState(null, '', location.pathname + location.search + '#/lobby');
    } catch (_) {}
  }
  // v3.3 📱 phone-only UI shell: bottom thumb tab bar + "더보기" sheet (iPad/PC unaffected)
  try {
    initPhoneUI({
      go,
      state: () => state,
      audio,
      challenge: () => todayChallenge(),
      openFriends: () => openFriendsModal(makeCtx()),
      openMissions: () => openMissionsModal(makeCtx()),
      openCode: () => openCodeModal(makeCtx()),
      openProfile: () => openProfileModal(makeCtx()),
      openAccount: () => openAccountModal(makeCtx()),
      openBugReport: () => openBugReportModal(makeCtx()),
      openRules: () => openRules('buckshot'),
      openCredits: () => openCreditsModal(),
      openAdmin: () => openAdminConsole(makeCtx()),
      openSettings: () => openSettingsModal(makeCtx()),
    });
  } catch (e) { console.error(e); }
  renderRoute();
  try { syncPhoneChrome(); } catch (_) {}
  startUpdateWatch();
  // v2.2 #28375: NO automatic full-screen What's New popup — the compact top banner announces a new
  // version instead, and the patch notes live behind the banner link / ? rules modal.
  // v2.3 (#29327/#29346): first visit (no logged-in session) → auto-open the obsidian + gold 로그인 / 회원가입
  // modal (NO guest login any more). A persisted session never sees it again.
  // v2.7 #33474/#33485: full-screen unclosable 로그인 / 회원가입 gate — no guest mode, no close button.
  applyAuthGate();
}

function syncSocialIdentity() {
  try {
    const ti = state.titleInfo();
    const id = state.isLoggedIn && state.norm ? state.norm : guestUserId();
    const before = socialMe();
    const p = state.profile;
    const me = setSocialMe({
      id, name: state.nickname, isGuest: !state.isLoggedIn, titleId: ti.id, titleText: ti.text,
      statusMsg: p.status || '',
      avatarType: p.avatar ? p.avatar.type : '',
      avatarId: p.avatar && (p.avatar.type === 'skull' || p.avatar.type === '3d') ? p.avatar.id : '',
      avatarImg: p.avatar && p.avatar.type === 'upload' ? (p.avatarImg || '') : '',
    });
    if (before.id && (before.id !== me.id || before.name !== me.name || before.titleId !== me.titleId || before.avatarType !== me.avatarType || before.avatarId !== me.avatarId || before.avatarImg !== me.avatarImg || before.statusMsg !== me.statusMsg)) refreshPresenceNow();
  } catch (e) { console.error(e); }
}

// Global top strip: maintenance mode (all screens) / notice outside lobby.
function renderGlobalNotice(n) {
  const host = document.getElementById('app');
  if (!host) return;
  let bar = document.getElementById('globalNotice');
  if (!bar) {
    bar = document.createElement('div');
    bar.id = 'globalNotice';
    bar.className = 'global-notice';
    const screen = document.getElementById('screen');
    if (screen) screen.parentNode.insertBefore(bar, screen);
    else host.appendChild(bar);
  }
  const path = (parseHash().path || 'lobby');
  const has = !!(n && (n.text || n.maintenance));
  if (!has || (!n.maintenance && path === 'lobby')) {
    bar.hidden = true;
    bar.innerHTML = '';
    return;
  }
  bar.hidden = false;
  bar.classList.toggle('maint', !!n.maintenance);
  bar.innerHTML = n.maintenance
    ? `${icon('shield', 14)}<span><b class="en">MAINTENANCE</b> · 점검 중${n.text ? ' — ' + esc(n.text) : ''}</span>`
    : `${icon('megaphone', 14)}<span>${esc(n.text)}</span>`;
}

// public hooks (debug, leaderboard adapter, cloud sync, multiplayer net)
window.BLUFF_CLUB = {
  setLeaderboardAdapter,
  getLeaderboardAdapter,
  setCloudUrl: (url) => CLOUD_SYNC.configure(url),
  cloudSync: CLOUD_SYNC,
  net: Net,
  state,
  go,
  shop: { getDailyDeals, effectivePrice, msUntilKstMidnight },
  leaderboard: { fetchLeaderboard, submitLeaderboard, isRankedPlayer },
  openCredits: openCreditsModal,
  openSettings: () => openSettingsModal(makeCtx()),
  showWhatsNew: (force = true) => showWhatsNew(force),
};
window.__bluff = {
  state,
  audio,
  fx,
  net: Net,
  go,
  rerender: () => renderRoute(),
  getView: () => currentView,
  qa: globalThis.__BLUFF_QA__,
};

try { window.addEventListener('bluff:open-credits', () => openCreditsModal()); } catch (_) {}
try { window.addEventListener('bluff:open-whatsnew', () => { try { showWhatsNew(); } catch (_) {} }); } catch (_) {}
// v3.1 #36147: ANY route change fades the victory outro BGM out and fully stops it before the next screen's BGM.
try { window.addEventListener('hashchange', () => { try { audio.stopVictoryBgm(0.6); } catch (_) {} try { stopHeartbeatTension(); } catch (_) {} }); } catch (_) {}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
