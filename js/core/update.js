// BLUFF CLUB v2.2 — version.json update banner + What's New archive (public notes only, no admin features)
// v2.2 #28375: NO full-screen auto popup on entry. A compact dismissible top banner announces a newer
// version ("새 업데이트가 있어요 (v2.2) · [새로고침]"), and the patch notes open only on demand (banner link / ? rules modal).
import { openModal } from './ui.js';
import { icon } from './icons.js';

export const APP_VERSION = 9;
export const APP_LABEL = 'v2.6';
export const WHATS_NEW = [
  '돋보기 비공개 강화 — 딜러가 돋보기를 사용할 때 결과(실탄/공탄)가 플레이어 화면에 절대 노출되지 않습니다 (모션 + "현재 탄을 확인했다" 안내만) · 멀티에서도 상대의 돋보기 결과는 본인 화면에만 표시',
  '3D 출석 룰렛 강화 — 룰렛 휠 약실마다 보상 캡슐이 휠과 함께 돌다가 당첨 칸에서 멈추고, 그 칸의 캡슐이 톡 떠오르며(포인터 아래) 당첨 보상을 공개',
  '3D 트럼프 카드 화질 복구 — 4096 고해상도 아틀라스로 교체(클래식 덱은 CC0 벡터 카드로 재렌더) + 밉맵·비등방 필터링, 하이로우 카드·상점 CARD SKIN 썸네일이 선명해짐(4종 앞면+뒷면 재촬영 · A/J/Q/K 카드 누락 버그 수정)',
  '상점 개편 — SHOTGUN MODEL · MASK SKIN · CARD SKIN을 위쪽에 배치하고 TITLE & AVATAR FRAME을 맨 아래로 이동 · MASK SKIN 썸네일은 잘리지 않고 마스크 전체가 보임',
  '탁자 질감 복구 — 이중 격자·붉은 얼룩 없이 까슬한 웨더링 그레인/노이즈 + 무광(roughness 0.96) 매트 · SHELL RACK 8칸 아래 어두운 불투명 바닥 판 마감',
  '러시안 룰렛 직관 개편 — 6칸 약실 시각화(당긴 공탄 / 남은 약실 / 실탄 격발) · 다음 발 실탄 확률 % 표시 · 큰 내 차례/AI 차례 배지 · 한 줄 결과 배너 · 턴 히스토리 칩 · 승리 시 +N CHIPS 표시',
  '미니게임·룰렛 상단바 고정(sticky) — 스크롤해도 항상 보이고 버튼을 직관적인 "홈으로"로 변경',
  '딜러 발사 연출 순서 수정 — 총을 즉시 들고 겨눈 그 자세로 약 2.2초 조준 홀드(배경음 덕킹 + 심박) 후 격발',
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
    sub: 'BUCKSHOT ROULETTE v2.6 — 돋보기 비공개 · 룰렛 보상 캡슐 연출 · 카드 화질 복구 · 상점 개편 · 탁자 질감 · 러시안 룰렛 개편',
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
