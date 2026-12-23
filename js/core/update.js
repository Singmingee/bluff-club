// BLUFF CLUB v2.2 — version.json update banner + What's New archive (public notes only, no admin features)
// v2.2 #28375: NO full-screen auto popup on entry. A compact dismissible top banner announces a newer
// version ("새 업데이트가 있어요 (v2.2) · [새로고침]"), and the patch notes open only on demand (banner link / ? rules modal).
import { openModal } from './ui.js';
import { icon } from './icons.js';

export const APP_VERSION = 17;
export const APP_LABEL = 'v3.2';
export const WHATS_NEW = [
  "SHELL RACK 개편 — 초록 펠트를 덮던 검은 바닥판을 없애고 펠트와 이어지는 투명 음각 8칸 프레임 + SHELL RACK 각인만 남겼습니다. 빨간 실탄·파란 공탄 8발 모두 각 칸의 3D 월드 중심에 정확히 정중앙 정렬됩니다",
  "HP 1 심장박동 서스펜스 — 솔로·멀티에서 내 HP가 1이 되면 저음 심장박동 루프(OpenGameArt CC0 실녹음)와 화면 가장자리의 아주 미세한 붉은 비네트 맥박이 서서히 켜집니다. 상대도 HP 1이면 더 빠른 박동, HP 2 이상 회복·라운드/게임 종료·화면 이탈 시 부드럽게 페이드아웃 후 완전 정지",
  "일일 특수 룰 챌린지 10종 — 매일 00:00 KST 회전하는 본게임 1판(톱 데미지 ×3 · 실탄 극악 · 무회복 서바이벌 · 반전기 2배 · 1턴 12초 타임어택 · 올-인 약병 · 블라인드 탄창 · 스틸 파티 · 수갑/재머 난투 · 고화력 탄창). 10종 모두 룰과 대응 보정을 1줄씩 함께 표시, 홈 로비 배지와 시작 카드에서 진입. 당일 첫 클리어 시 +80,000~+120,000 칩(고화력은 +30%)과 전용 한정 칭호 10종 지급(하루 1회, 재도전 가능)",
  "ITEM SKIN 11종 가격 통일 — 45,000~280,000 칩으로 달랐던 11종 아이템 3D 스킨을 전 품목 150,000 칩으로 통일(상점·오늘의 특가 자동 반영)",
  "CARD SKIN 4종 앞·뒷면 고해상도 재현 — 다크 사이버(올블랙 + ♠보라·♣시안·♦오렌지·♥네온레드) · 빈티지 양피지(탄 누런 양피지 + 앤티크 고딕) · 애니(화이트/연보라 + 벚꽃 엠블럼) · 클래식(전통 화이트 덱 + 네이비 패턴). 52장 + 뒷면 모두 512×716 개별 텍스처로 정방향 재현(좌우반전 0건), 상점 썸네일과 하이로우 인게임에 즉시 적용",
  "보급 상자·돈가방 등장 연출 원위치 — 보급 상자는 다시 탁자 표면 SUPPLY · YOU 구획에서 엘리베이터처럼 스르륵 솟아오른 뒤 하단 '상자를 눌러 열기' 자막과 함께 클릭하면 열립니다. 돈가방은 딜러 뒤 어둠 속에서 핀 조명과 함께 스르륵 전진해 탁자 앞에 멈춘 뒤 '가방을 눌러 열기' 자막과 클릭으로 열립니다(솔로·멀티)",
  "마지막 라운드 HP OFFLINE 효과음 — HP 2 이하로 제세동기가 영구 차단되는 정확한 순간, 무거운 차단기 스위치 소리와 기계 전원이 꺼지며 낮게 죽어가는 실녹음(OpenGameArt CC0)이 이어집니다(솔로·멀티, 플레이어당 1회)",
  "승리 돈가방 BGM 단독 재생 — Corrupt Data Stream(CC0) 한 곡만 사용하고, 앞부분을 19초 신스 드롭 지점부터 잘라 0.4초 페이드인으로 즉시 시작합니다. 인게임 BGM은 완전히 정지해 두 곡이 겹치지 않습니다",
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
    sub: 'BUCKSHOT ROULETTE v3.2 — SHELL RACK · HP 1 심장박동 · 일일 특별 룰 10종 · 카드 스킨 4종 HD · 보급 상자/돈가방 연출',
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
