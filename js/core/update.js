// BLUFF CLUB v2.2 — version.json update banner + What's New archive (public notes only, no admin features)
// v2.2 #28375: NO full-screen auto popup on entry. A compact dismissible top banner announces a newer
// version ("새 업데이트가 있어요 (v2.2) · [새로고침]"), and the patch notes open only on demand (banner link / ? rules modal).
import { openModal } from './ui.js';
import { icon } from './icons.js';

export const APP_VERSION = 10;
export const APP_LABEL = 'v2.7';
export const WHATS_NEW = [
  '3D ATM 은행 추가 — 지하실 금고(BANK)에 칩을 안전 보관하고 입금/출금(빠른 금액 1만·5만·10만·전액 + 직접 입력 · 최근 20건 내역)할 수 있습니다. 금고 칩은 판돈·베팅과 분리되어 패배해도 그대로 보관됩니다',
  '멀티플레이 대폭 개선 — 다크 지하실 실시간 진행 바 로딩(방 연결 → 테이블 → 에셋 → 시작!), 촌스러운 빈 초록 화면 제거, 멀티에서 안 쓰는 솔로 전용 3D 모델 로딩 스킵 + 로비 대기 중 미리 로드, 발사 시각(fireAt) 동기화로 조준 홀드 중복 대기 제거 · 아이템 사용 후 엉뚱한 재장전 애니메이션 수정 · 턴 멈춤 자동 복구',
  '제세동기 연출 개편 — 생존 피격(HP > 0)마다 매번 암전 → 플레이어 정중앙 가슴 앞 제세동기 클로즈업 → 감전 부활, HP 0 사망 시에는 제세동기 없이 깔끔하게 패배/탈락. 멀티는 최후의 1인이 남을 때까지 진행(3라운드 모드 → 다음 라운드 자동, 빠른 모드는 즉시 종료)',
  '탄 개수 스포일러 차단 — 발사 조준 중에는 CRT·전광판·HUD 숫자가 격발 순간까지 변하지 않습니다 · 반전기 사용 시 해당 탄창은 LIVE ?? · BLANK ?? 로 숨김 · 하드코어(탄약 비표시) 멀티 방 옵션 추가',
  '성능·메모리 누수 전수 정리 — 발사·탄피·연기·스파크·아이템 소품을 반복해도 geometries/textures/scene children 수가 평탄하게 유지 · 배출 탄피/머즐 스프라이트 정리 최적화',
  '하이로우 카드 수정 — 연속 플레이 중 왼쪽 카드가 사라지거나 뒷면이 멈추던 버그 수정 · 패배 시 다음 카드를 먼저 완전히 공개하고 0.7초 실패 강조 후 연승 종료',
  '딜러 AI 개선 — 딜러가 내 뒤로 총을 순간이동시키던 가시성 버그 수정 · 자가 조준 플리커 제거 · 난이도별 실수 확률 곡선(쉬움 32% · 보통 20% · 어려움 9% · 하드코어 3.5%, 확정 실탄 자해 금지) · 수갑은 정확히 1회 추가 기회(최대 2연속 턴)만 부여',
  '반응 이모지 추가 — Simply Expressive 픽셀 표정 24종을 멀티 대기방·인게임 채팅/좌석 위에 톡 띄워 보낼 수 있습니다. 상점 EMOTE PACK에서 기본(무료) · 붉은 악마(45,000) · 창백한 해골(75,000) 팩을 해금하세요',
  '카드 스킨 고해상도 재제작 — 빈티지 양피지 · 로즈 누아르 · 다크 사이버 3종을 CC0 벡터 카드로 4096 아틀라스에 다시 렌더링하고 테마별 전용 뒷면을 새로 제작',
  '연출·오디오 다듬기 — 회복 충전음 짧고 부드럽게 + CRT 줌인 후 체력 충전 순서 · 멀티 회복은 허공 카메라 대신 전광판 좌석/HUD 애니메이션 · 전역 효과음 밸런스(총소리만 묵직하게) · 유니코드 이모티콘 전면 제거→SVG 아이콘 · 보급 상자 텍스트 안내 삭제 · 서약서 03 모드 버튼 고대비 · 엔딩 돈가방 닫힘/열림 정렬 수정 · 비로그인 시 닫기 없는 전체화면 로그인/회원가입 게이트',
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
    sub: 'BUCKSHOT ROULETTE v2.7 — 3D ATM 은행 · 멀티 동기화·로딩 개선 · 탄 개수 스포일러 차단 · 제세동기/수갑 규칙 · 반응 이모지 · 카드 스킨 재제작 · 이모티콘 제거',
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
