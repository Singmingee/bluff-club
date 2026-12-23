// BLUFF CLUB v2.2 — version.json update banner + What's New archive (public notes only, no admin features)
// v2.2 #28375: NO full-screen auto popup on entry. A compact dismissible top banner announces a newer
// version ("새 업데이트가 있어요 (v2.2) · [새로고침]"), and the patch notes open only on demand (banner link / ? rules modal).
import { openModal } from './ui.js?v=3.2.1';
import { icon } from './icons.js?v=3.2.1';

export const APP_VERSION = 18;
export const APP_LABEL = 'v3.2.1';
export const WHATS_NEW = [
  "CARD SKIN 4종 원본 일러스트 그대로 교체 — 코드로 그린 그림을 완전히 버리고, 내려받은 트럼프 덱(52장)의 실제 그림을 카드 한 장씩 그대로 잘라 넣었습니다. 다크 사이버(사이보그 J·Q·K) · 빈티지 양피지(고딕 인물) · 애니(캐릭터) · 클래식(로얄) 앞면 208장을 512×716으로 추출하고, 아틀라스에 상하 뒤집혀 저장돼 있던 인물·스페이드 무늬를 바로 세워 정방향(좌우반전 0건)으로 맞췄습니다. 카드 뒷면은 고해상도 CC0 신작 4종 — 클래식(네이비 로제트) · 빈티지(크림슨 로제트) · 애니/다크 사이버(블랙 루비 크리스탈 고딕)로 교체해 상점 CARD SKIN 썸네일과 하이로우 인게임에 바로 적용했습니다",
  "캐시 새로고침 수정 — 아이패드에서 새로고침해도 예전 화면(이전 카드 스킨 등)이 계속 뜨던 문제를 고쳤습니다. 내부 모듈과 카드 이미지 주소에 버전을 붙여 새로고침 즉시 최신 버전으로 열립니다",
  "SHELL RACK 펠트 음각 복구 + 공탄 정렬 — 아이패드에서 SHELL RACK 글씨와 8칸 프레임이 회색 패치에 가려지던 문제를 고쳤습니다. 이제 펠트 위에 선명하게 보이고, 공탄이 실탄과 나란히 똑바로 섭니다",
  "보급 상자 열기 전에는 아이템 잠금 — '상자를 눌러 열기' 대기 중이거나 상자를 여는·아이템을 나눠 주는 동안에는 테이블 위 아이템을 누르거나 가리킬 수 없고, 상자 열기 탭만 동작합니다",
];

function shownKey() {
  return 'bluffclub.whatsnew.shown.v1';
}

export function showWhatsNew() {
  try {
    localStorage.setItem(shownKey(), APP_LABEL);
  } catch (_) {}
  const rows = WHATS_NEW.map((n, i) => `<li class="wn-item"><span class="wn-num en tabular">${String(i + 1).padStart(2, '0')}</span><span>${n}</span></li>`).join('');
  openModal({
    title: `WHAT'S NEW <span class="modal-kr">${APP_LABEL} 업데이트</span>`,
    sub: 'BUCKSHOT ROULETTE v3.2.1 — CARD SKIN 4종 원본 일러스트 교체 · 캐시 새로고침 수정 · SHELL RACK 복구 · 상자 열기 중 아이템 잠금',
    html: `<div class="wn-card">
      <div class="wn-hero"><b class="en">BUCKSHOT ROULETTE 3D</b><span>마지막 한 발이 당신의 차례입니다.</span></div>
      <ol class="wn-list">${rows}</ol>
      <p class="wn-foot">BUCKSHOT ROULETTE ${APP_LABEL} · 100% 가상 칩 전용 — 실제 화폐·결제·환전 없음</p>
    </div>`,
    panelCls: 'modal-whatsnew',
    actions: [{ label: '테이블 입장', cls: 'btn-gold' }],
  });
  return true;
}

let shownBannerVersion = '';

function dismissBanner(label) {
  const bar = document.getElementById('updateBanner');
  if (bar) bar.remove();
  // v2.4 #31062: once dismissed, this version's banner never comes back (no endless re-appearing)
  if (label) { try { localStorage.setItem('bluffclub.update.dismissed.v1', String(label)); } catch (_) {} }
}

// Clear every cache / service worker and hard-navigate with a fresh ?v= query so the new build loads at once.
function reloadIntoNewVersion(label) {
  const num = String(label || '').replace(/^v/i, '') || String(APP_VERSION + 1);
  const url = location.pathname + '?v=' + encodeURIComponent(num) + '&t=' + Date.now() + (location.hash || '');
  const go = () => { try { location.replace(url); } catch (_) { try { location.reload(); } catch (_) {} } };
  const jobs = [];
  try {
    if ('caches' in window && caches && caches.keys) {
      jobs.push(caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k).catch(() => false)))).catch(() => {}));
    }
  } catch (_) {}
  try {
    if (navigator.serviceWorker && navigator.serviceWorker.getRegistrations) {
      jobs.push(navigator.serviceWorker.getRegistrations().then((rs) => Promise.all(rs.map((r) => (r.update ? r.update().catch(() => {}) : Promise.resolve()).then(() => r.unregister().catch(() => false))))).catch(() => {}));
    }
  } catch (_) {}
  Promise.race([Promise.all(jobs), new Promise((r) => setTimeout(r, 400))]).then(go, go);
}

// v2.4 #31062: slim NON-BLOCKING top bar ONLY — never a full-screen modal/popup on update detection.
export function showUpdateBanner(label) {
  if (document.getElementById('updateBanner')) return;
  const lab = String(label || 'v' + APP_VERSION);
  const bar = document.createElement('div');
  bar.id = 'updateBanner';
  bar.className = 'update-banner slim';
  bar.setAttribute('role', 'status');
  bar.innerHTML = `<span class="ub-ic">${icon('refresh', 13)}</span><span class="ub-txt">새 업데이트가 있습니다 <b class="en">(${lab})</b></span><button type="button" class="btn btn-gold btn-sm" id="updateReload">새로고침</button><button type="button" class="ub-x" id="updateDismiss" aria-label="닫기">${icon('close', 12)}</button>`;
  document.body.appendChild(bar);
  const btn = bar.querySelector('#updateReload');
  if (btn) btn.addEventListener('click', () => reloadIntoNewVersion(lab));
  const x = bar.querySelector('#updateDismiss');
  if (x) x.addEventListener('click', () => dismissBanner(lab));
}

export async function checkForUpdate() {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 4500);
    let data = null;
    try {
      const res = await fetch('version.json?t=' + Date.now(), { cache: 'no-store', signal: ctrl.signal });
      if (res.ok) data = await res.json();
    } finally {
      clearTimeout(timer);
    }
    // STRICTLY newer server version only — a fresh load of the latest build never triggers anything
    if (!data || !(Number(data.v) > APP_VERSION)) return null;
    const lab = String(data.label || 'v' + data.v);
    let dismissed = '';
    try { dismissed = localStorage.getItem('bluffclub.update.dismissed.v1') || ''; } catch (_) {}
    if (dismissed === lab) return null;
    if (document.getElementById('updateBanner')) return data;
    if (lab !== shownBannerVersion) {
      shownBannerVersion = lab;
      showUpdateBanner(lab);
    }
    return data;
  } catch (_) {
    return null;
  }
}

export function startUpdateWatch() {
  // first check is delayed so it never flashes on top of the fresh-load screen
  setTimeout(() => checkForUpdate(), 2500);
  setInterval(checkForUpdate, 60000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') checkForUpdate();
  });
}
