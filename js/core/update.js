// BLUFF CLUB v2.2 — version.json update banner + What's New archive (public notes only, no admin features)
// v2.2 #28375: NO full-screen auto popup on entry. A compact dismissible top banner announces a newer
// version ("새 업데이트가 있어요 (v2.2) · [새로고침]"), and the patch notes open only on demand (banner link / ? rules modal).
import { openModal } from './ui.js';
import { icon } from './icons.js';

export const APP_VERSION = 16;
export const APP_LABEL = 'v3.1';
export const WHATS_NEW = [
  "러시안 룰렛 승/패 결과 화면 개편 — 라운드 종료 0.35초 뒤 화면 중앙 대형 고대비 배너 VICTORY · 승리(초록·골드) / DEFEAT · 패배(크림슨 레드 + 충격 비네트), 획득·잃은 칩(+N / −N 칩)과 결과 1줄 요약(실탄 몇 번째 칸이었는지), [다시 하기] / [홈으로]",
  "CRT ROUND III START 해골 아이콘 교체 — I · II 와 같은 날카로운 인광체 모노크롬 실루엣(각진 두개골 · 사선 눈구멍 · 이빨 균열)으로 점등/비점등 모두 선명하게",
  "유효기간 지난 약 부작용 −1 HP 피격 시 총소리 제거 — 딜러/상대가 뒤로 넘어질 때 전기·둔탁한 충돌 CC0 실녹음만 재생(솔로·멀티 공통)",
  "보급 상자 등장 연출 개편 — 맞은편 어둠 속에서 상단 핀 조명 아래로 스르륵 전진(ease-out)해 탁자 정중앙 앞에 안착, 하단 자막 '상자를 눌러 열기' 표시 후 클릭 즉시 뚜껑이 열리며 아이템이 좌/우로 비행(솔로·멀티 공통)",
  "공업용 스위치보드 스킨 방향 수정 — 모션 미리보기·1인칭 사용 모션·인게임 테이블 모두 게이지 2개와 스위치 4개가 있는 앞면이 정면을 향하도록 180° 보정",
  "아이템 사용 렉 최적화 — 장착 아이템 스킨 모델과 Kenney 스파크/플레어 스프라이트를 씬 준비 시점에 미리 불러오고 GPU 웜업, 모델별 사용 홀더 캐시 재사용으로 첫 사용 순간 멈춤 제거",
  "회복 연출 순서 교정 — 정면 카메라에서 구급함/유효기간 지난 약 1인칭 회복 모션이 먼저 끝난 뒤 왼쪽 MasterView CRT로 줌인 → HP 충전 점등 + 회복 효과음 → 정면 카메라로 부드럽게 복귀",
  "승리 돈가방 아웃트로 BGM 탑재 — Corrupt Data Stream (Tsorthan Grove) / Pyro (cinameng) 두 곡(CC0) 중 50/50 랜덤: 라운드 3 클리어·승리 돈가방 연출 시작 시 인게임 BGM이 부드럽게 페이드아웃되고 선택된 곡이 서서히 페이드인되어 가방 열기~정산까지 이어지며, 홈으로/다시 하기/더 하기 등 화면 전환 시 부드럽게 페이드아웃 후 완전 정지(솔로·멀티)",
  "홈 화면에 추가(PWA standalone) 실행 시 상단 상태바가 BUCKSHOT ROULETTE 로고·음소거 버튼을 가리던 겹침 수정 — 상태표시줄 스타일 black 적용 + standalone 감지 시 상단 안전 여백 max(env(safe-area-inset-top), 24px) 및 좌우 safe-area 강제 적용",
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
    sub: 'BUCKSHOT ROULETTE v3.1 — 러시안 룰렛 승패 배너 · CRT 해골 · 보급 상자 전진 · 아이템 렉 최적화 · 승리 랜덤 BGM',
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
