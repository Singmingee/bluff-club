// BUCKSHOT ROULETTE v3.3 — 📱 phone-only UI shell
// -----------------------------------------------------------------------------
// A dedicated small-screen layer that leaves iPad (768×1024 / 1024×768) and desktop
// completely untouched:
//   · toggles html.is-phone / is-phone-portrait / is-phone-land  (matches css/mobile.css)
//   · mounts the fixed bottom thumb tab bar   홈 · 플레이 · 상점 · 미니게임 · 더보기
//   · mounts the "더보기" bottom sheet — every secondary screen (랭크 · 친구 · 은행 ATM ·
//     오늘의 미션 · 특수 룰 · 출석 룰렛 · 코드 입력 · 프로필 · 내 계정 · 버그 제보 ·
//     게임 방법 · 크레딧 · (해금 시) 관리자) stays one tap away
//   · injects the phone-only shop category pill bar (오늘의 특가 · SHOTGUN · MASK · …)
//   · hides the bottom nav automatically while the 3D table (solo / multi room / match) runs
//
// Phone breakpoints (same as the brief):
//   phone portrait : (max-width: 540px)
//   phone landscape: (max-height: 460px) and (orientation: landscape)

import { icon } from './icons.js?v=3.5.4';

const MQ_PORTRAIT = '(max-width: 540px)';
const MQ_LAND = '(max-height: 460px) and (orientation: landscape)';

const TABS = [
  { id: 'home', label: '홈', ic: 'logo', hash: '#/lobby' },
  { id: 'play', label: '플레이', ic: 'shotgun', hash: '#/play' },
  { id: 'shop', label: '상점', ic: 'shop', hash: '#/shop' },
  { id: 'minigames', label: '미니게임', ic: 'dice', hash: '#/minigames' },
  { id: 'more', label: '더보기', ic: 'sliders', act: 'more' },
];

const GAME_SCREENS = new Set(['buckshot']);
const MORE_ROUTES = new Set(['rank', 'bank', 'roulette', 'friends', 'multi', 'profile']);

let H = {};
let navEl = null;
let moreBack = null;
let moreOpen = false;
let inited = false;
let obs = null;
let scrollBound = false;
let syncQueued = false;

export function isPhoneUI() {
  return typeof document !== 'undefined' && document.documentElement.classList.contains('is-phone');
}

/** Re-evaluate the phone media queries and stamp the root classes. Safe to call any time. */
export function applyPhoneClasses() {
  let portrait = false;
  let land = false;
  try {
    portrait = window.matchMedia(MQ_PORTRAIT).matches;
    land = window.matchMedia(MQ_LAND).matches;
  } catch (_) {}
  const phone = portrait || land;
  const isLand = phone && window.innerWidth > window.innerHeight;
  const de = document.documentElement;
  de.classList.toggle('is-phone', phone);
  de.classList.toggle('is-phone-portrait', phone && !isLand);
  de.classList.toggle('is-phone-land', phone && isLand);
  return { phone, isLand };
}

function routePath() {
  try {
    const h = String(location.hash || '').replace(/^#\/?/, '');
    return (h.split('?')[0] || 'lobby').toLowerCase();
  } catch (_) {
    return 'lobby';
  }
}

/* ------------------------------------------------------------------ bottom nav */

function buildNav() {
  navEl = document.createElement('nav');
  navEl.id = 'phoneNav';
  navEl.className = 'phone-nav';
  navEl.setAttribute('aria-label', '하단 이동 메뉴');
  navEl.innerHTML = TABS.map(
    (t) =>
      `<button type="button" class="pnav-item" data-ptab="${t.id}" ${t.act ? 'aria-haspopup="dialog"' : ''}>` +
      `<span class="pnav-ic">${icon(t.ic, 21)}</span><span class="pnav-lb">${t.label}</span></button>`
  ).join('');
  navEl.addEventListener('click', (e) => {
    const b = e.target.closest('[data-ptab]');
    if (!b) return;
    const t = TABS.find((x) => x.id === b.getAttribute('data-ptab'));
    if (!t) return;
    try { H.audio && H.audio.unlock && H.audio.unlock(); H.audio && H.audio.click && H.audio.click(); } catch (_) {}
    if (t.act === 'more') {
      toggleMore();
      return;
    }
    if (t.hash) H.go && H.go(t.hash);
  });
  document.body.appendChild(navEl);
}

/* ------------------------------------------------------------------ more sheet */

function moreItems() {
  const st = (H.state && H.state()) || null;
  let ch = null;
  try { ch = H.challenge ? H.challenge() : null; } catch (_) {}
  const items = [
    { k: 'rank', ic: 'trophy', label: '랭크', sub: '전체 순위', fn: () => H.go('#/rank') },
    { k: 'friends', ic: 'users', label: '친구', sub: '친구 · 대결', fn: () => H.openFriends() },
    { k: 'bank', ic: 'bank', label: '은행 ATM', sub: '입금 · 출금', fn: () => H.go('#/bank') },
    { k: 'missions', ic: 'target', label: '오늘의 미션', sub: '3종 미션', fn: () => H.openMissions() },
    { k: 'challenge', ic: 'sparkles', label: '특수 룰', sub: ch ? `#${ch.no} ${ch.name}` : '오늘의 챌린지', fn: () => H.go('#/play?challenge=1') },
    { k: 'roulette', ic: 'wheel', label: '출석 룰렛', sub: '매일 1회', fn: () => H.go('#/roulette') },
    { k: 'jackpot', ic: 'bolt', label: '잭팟 777', sub: '매일 무료 스핀 · 3릴', fn: () => H.go('#/jackpot') },
    // v3.5.4: DEBT PIT launcher tile (standalone slot roguelite sub-game at ./debt-pit/)
    { k: 'debtpit', ic: 'bolt', label: 'DEBT PIT', sub: '슬롯 지옥 · 새 게임', cls: 'is-debtpit', fn: () => { location.href = './debt-pit/'; } },
    { k: 'collection', ic: 'trophy', label: '도감 · 진열장', sub: '3D 전리품 아카이브', fn: () => H.go('#/collection') },
    { k: 'settings', ic: 'sliders', label: '설정', sub: '지하실 4공간 · 조명 3무드 · 자동 열기', fn: () => H.openSettings() },
    { k: 'code', ic: 'gift', label: '코드 입력', sub: '쿠폰 · 선물', fn: () => H.openCode() },
    { k: 'profile', ic: 'edit', label: '프로필', sub: '아바타 · 칭호', fn: () => H.openProfile() },
    { k: 'account', ic: 'user', label: '내 계정', sub: st ? String(st.username || '') : '', fn: () => H.openAccount() },
    { k: 'bug', ic: 'chat', label: '버그 제보', sub: '제보함', fn: () => H.openBugReport() },
    { k: 'rules', ic: 'help', label: '게임 방법', sub: '규칙 · 도움말', fn: () => H.openRules() },
    // v3.5.3 (#39290): the big 크레딧 (CC BY · CC0) tile was removed from the MORE grid — the attribution link now lives
    // quietly in the drawer footer (and in SETTINGS) so the CC BY credit stays one tap away.
  ];
  if (st && st.isAdmin) items.push({ k: 'admin', ic: 'crown', label: '관리자', sub: 'ADMIN 콘솔', cls: 'is-admin', fn: () => H.openAdmin() });
  return items;
}

function paintMore() {
  const grid = moreBack && moreBack.querySelector('#phoneMoreGrid');
  if (!grid) return;
  grid.innerHTML = moreItems()
    .map(
      (it) =>
        `<button type="button" class="pm-tile ${it.cls || ''}" data-pmore="${it.k}">` +
        `<span class="pm-ic">${icon(it.ic, 22)}</span><b>${it.label}</b><em>${it.sub || ''}</em></button>`
    )
    .join('');
}

function buildMore() {
  moreBack = document.createElement('div');
  moreBack.id = 'phoneMore';
  moreBack.className = 'pm-back';
  moreBack.setAttribute('aria-hidden', 'true');
  moreBack.innerHTML =
    `<div class="pm-sheet" role="dialog" aria-modal="true" aria-label="더보기">` +
    `<span class="pm-grab" aria-hidden="true"></span>` +
    `<div class="pm-head"><b class="en">MORE</b><span>더보기 · 모든 메뉴</span>` +
    `<button type="button" class="pm-x" data-pmclose="1" aria-label="닫기">${icon('close', 18)}</button></div>` +
    `<div class="pm-grid" id="phoneMoreGrid"></div>` +
    `<p class="pm-note">3D 테이블 게임 중에는 이 메뉴가 자동으로 숨겨집니다 · 100% 가상 칩 전용 · <button type="button" class="pm-credit-link" data-pmcredits="1" aria-label="3D 에셋 · 효과음 크레딧 (CC BY · CC0)">크레딧</button></p>` +
    `</div>`;
  moreBack.addEventListener('click', (e) => {
    if (e.target.closest('[data-pmclose]') || e.target === moreBack) {
      closeMore();
      return;
    }
    if (e.target.closest('[data-pmcredits]')) {
      try { H.audio && H.audio.click && H.audio.click(); } catch (_) {}
      closeMore(true);
      setTimeout(() => { try { H.openCredits && H.openCredits(); } catch (err) { console.error(err); } }, 40);
      return;
    }
    const tile = e.target.closest('[data-pmore]');
    if (!tile) return;
    const it = moreItems().find((x) => x.k === tile.getAttribute('data-pmore'));
    if (!it) return;
    try { H.audio && H.audio.click && H.audio.click(); } catch (_) {}
    closeMore(true);
    setTimeout(() => { try { it.fn(); } catch (err) { console.error(err); } }, 40);
  });
  document.body.appendChild(moreBack);
}

export function openMore() {
  if (!moreBack) return;
  paintMore();
  moreOpen = true;
  moreBack.classList.add('open');
  moreBack.setAttribute('aria-hidden', 'false');
  document.body.classList.add('phone-more-open');
  syncTabs();
}

export function closeMore(keepActive = false) {
  if (!moreBack) return;
  moreOpen = false;
  moreBack.classList.remove('open');
  moreBack.setAttribute('aria-hidden', 'true');
  document.body.classList.remove('phone-more-open');
  if (!keepActive) syncTabs();
}

function toggleMore() {
  if (moreOpen) closeMore();
  else openMore();
}

/* ------------------------------------------------------------------ shop category pill bar */

function syncShopTabs(phone, path) {
  const shop = document.querySelector('#screen .shop.screen-shop');
  if (!shop) return;
  const body = shop.querySelector('.shop-body');
  let tabs = shop.querySelector('#phoneShopTabs');
  if (!phone || path !== 'shop' || !body) {
    if (tabs) tabs.remove();
    return;
  }
  if (tabs) return;
  const defs = [];
  const deal = shop.querySelector('#dealBanner');
  if (deal) defs.push({ key: 'deal', label: '오늘의 특가', el: deal });
  body.querySelectorAll('.shop-section[data-cat]').forEach((sec) => {
    const t = sec.querySelector('.shop-sec-title');
    let label = sec.getAttribute('data-cat') || '';
    if (t) {
      const en = (t.childNodes[0] && t.childNodes[0].textContent) || '';
      const kr = (t.querySelector('span') || {}).textContent || '';
      label = (en.trim() || kr.trim() || label);
      if (en.trim() && kr.trim()) label = `${en.trim()}`;
    }
    defs.push({ key: sec.getAttribute('data-cat') || label, label, el: sec });
  });
  if (!defs.length) return;
  tabs = document.createElement('div');
  tabs.id = 'phoneShopTabs';
  tabs.className = 'phone-shop-tabs';
  tabs.setAttribute('role', 'tablist');
  tabs.setAttribute('aria-label', '상점 카테고리');
  tabs.innerHTML = defs
    .map((d, i) => `<button type="button" class="pst ${i === 0 ? 'active' : ''}" data-pst="${i}" role="tab">${icon(i === 0 ? 'sparkles' : 'shop', 13)}<span>${d.label}</span></button>`)
    .join('');
  tabs.addEventListener('click', (e) => {
    const b = e.target.closest('[data-pst]');
    if (!b) return;
    const d = defs[Number(b.getAttribute('data-pst'))];
    if (!d || !d.el) return;
    try { H.audio && H.audio.click && H.audio.click(); } catch (_) {}
    const top = d.el.getBoundingClientRect().top + window.scrollY - (tabs.offsetHeight + 60);
    window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
    tabs.querySelectorAll('.pst').forEach((x) => x.classList.remove('active'));
    b.classList.add('active');
    try { b.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' }); } catch (_) {}
  });
  shop.insertBefore(tabs, body);
  updateShopTabActive(tabs, defs);
}

function updateShopTabActive(tabs, defs) {
  if (!tabs || !defs || !defs.length) return;
  const y = window.scrollY + 140;
  let cur = 0;
  for (let i = 0; i < defs.length; i++) {
    const r = defs[i].el.getBoundingClientRect();
    const top = r.top + window.scrollY;
    if (top <= y) cur = i;
  }
  const btns = tabs.querySelectorAll('.pst');
  btns.forEach((b, i) => b.classList.toggle('active', i === cur));
}

function onScreenScroll() {
  const tabs = document.querySelector('#phoneShopTabs');
  if (!tabs) return;
  const shop = tabs.closest('.shop');
  if (!shop) return;
  const defs = [];
  const deal = shop.querySelector('#dealBanner');
  if (deal) defs.push({ el: deal });
  shop.querySelectorAll('.shop-body .shop-section[data-cat]').forEach((sec) => defs.push({ el: sec }));
  updateShopTabActive(tabs, defs);
}

/* ------------------------------------------------------------------ chrome sync */

function syncTabs() {
  if (!navEl) return;
  const path = routePath();
  let active = 'more';
  if (path === 'lobby' || path === '' || path === 'index.html') active = 'home';
  else if (path === 'play' || path === 'buckshot') active = 'play';
  else if (path === 'shop') active = 'shop';
  else if (path === 'minigames' || path === 'hilo' || path === 'rr') active = 'minigames';
  else if (MORE_ROUTES.has(path)) active = 'more';
  navEl.querySelectorAll('[data-ptab]').forEach((b) => {
    const id = b.getAttribute('data-ptab');
    const on = id === active || (id === 'more' && moreOpen);
    b.classList.toggle('active', on);
    if (on) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
}

export function syncPhoneChrome() {
  const { phone } = applyPhoneClasses();
  const path = routePath();
  const inRoom = !!document.querySelector('#screen .room-wrap');
  const isGame = GAME_SCREENS.has(path) || inRoom;
  const navOn = phone && !isGame;
  document.body.classList.toggle('phone-nav-on', navOn);
  document.body.classList.toggle('phone-in-game', phone && isGame);
  if (navEl) navEl.hidden = !navOn;
  // v3.5 (#38927): the MORE drawer DOM exists on every device — keep it display:none (and hidden) whenever this is not
  // the phone UI, so iPad / desktop never shows the stray "MORE 더보기 · 모든 메뉴" bar at the bottom of a page.
  if (moreBack) {
    moreBack.hidden = !phone;
    try { moreBack.style.display = phone ? '' : 'none'; } catch (_) {}
    moreBack.setAttribute('aria-hidden', phone && moreOpen ? 'false' : 'true');
  }
  if (!phone && moreOpen) closeMore();
  if (phone) syncShopTabs(phone, path);
  syncTabs();
}

function queueSync() {
  if (syncQueued) return;
  syncQueued = true;
  const run = () => {
    syncQueued = false;
    try { syncPhoneChrome(); } catch (e) { console.error(e); }
  };
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(run);
  else setTimeout(run, 16);
}

/**
 * Mount the phone shell once. `handlers` wires the shell to the app router & modals:
 * { go, state, audio, challenge, openFriends, openMissions, openCode, openProfile,
 *   openAccount, openBugReport, openRules, openCredits, openAdmin }
 */
export function initPhoneUI(handlers = {}) {
  H = handlers || {};
  if (inited) return;
  inited = true;
  applyPhoneClasses();
  buildNav();
  buildMore();
  const screen = document.getElementById('screen');
  try {
    obs = new MutationObserver(() => queueSync());
    if (screen) obs.observe(screen, { childList: true, subtree: true });
  } catch (_) {}
  window.addEventListener('hashchange', () => { try { closeMore(); } catch (_) {} queueSync(); });
  window.addEventListener('resize', queueSync);
  window.addEventListener('orientationchange', () => setTimeout(queueSync, 80));
  try {
    window.matchMedia(MQ_PORTRAIT).addEventListener('change', queueSync);
    window.matchMedia(MQ_LAND).addEventListener('change', queueSync);
  } catch (_) {}
  if (!scrollBound) {
    scrollBound = true;
    window.addEventListener('scroll', onScreenScroll, { passive: true });
  }
  syncPhoneChrome();
}
