// BLUFF CLUB v2.2 — version.json update banner + What's New archive (public notes only, no admin features)
// v2.2 #28375: NO full-screen auto popup on entry. A compact dismissible top banner announces a newer
// version ("새 업데이트가 있어요 (v2.2) · [새로고침]"), and the patch notes open only on demand (banner link / ? rules modal).
import { openModal } from './ui.js';
import { icon } from './icons.js';

export const APP_VERSION = 13;
export const APP_LABEL = 'v2.9';
export const WHATS_NEW = [
  'VIP 하이롤러 고액 테이블 — 일반 / VIP 50,000 / HIGH ROLLER 200,000 입장료 티어가 솔로·멀티 공통으로 열립니다 (승자 독식 ×2.0 × 난이도 · 멀티는 판돈 합산 풀 독식). 방 목록과 대기실에 VIP 50K · HIGH ROLLER 200K 배지가 표시되고, 보유 칩이 부족하면 입장 버튼이 잠깁니다',
  '오늘의 미션 3종 — 매일 00:00 KST 자동 갱신, 쉬움 30,000 · 보통 70,000 · 하드코어·도전 150,000 CHIPS (3개 모두 완료하면 보너스 +50,000). 홈의 슬림 DAILY MISSIONS 카드에서 바로 [보상 받기]로 수령합니다',
  '고음질 실녹음 CC0 돈·칩 정산 SFX — 구매·정산 레지스터(snd_purchase) · 실녹음 동전 12종 · 카지노 칩 쌓기·충돌·배팅·핸들링 19종을 ffmpeg 라우드니스 정규화해 탑재했습니다 (합성음 0건 유지)',
  '멀티 관전자 승부 예측 배팅 — 탈락했거나 관전으로 입장했을 때 생존자가 2인 이상이면 최후의 1인에게 1회 배팅 (1,000 / 5,000 / 10,000 CHIPS · 생존자 수와 체력 비례 배당 ×1.8~×2.5). 적중 시 배당과 카지노 칩·동전 SFX, 별도 spectatorBets 노드로 본 게임 동기화와 완전히 분리',
  '딜러·AI 쇠톱 논리 수정 — 돋보기로 공탄(BLANK)을 확인한 탄에는 쇠톱을 절대 쓰지 않고, 자기 자신을 쏠 때도 쇠톱을 쓰지 않습니다 (스틸칩으로 쇠톱을 훔쳐도 공탄·미확인 탄에는 사용 금지)',
  'DOUBLE OR NOTHING 팝업에서도 BGM이 끊기지 않습니다 — 하드 정지 대신 부드러운 0.65× 볼륨 덕킹으로 유지하고 [×2 도전]·[정산하기] 선택 시 1.0×로 자연스럽게 복귀합니다',
  '마지막 라운드(R3) 회복 완전 차단 — HP 2 이하(제세동기 오프라인)에서는 구급함·유효기간 지난 약의 회복(+2)까지 전부 +0으로 막히고 AI도 구급함을 고르지 않습니다 (솔로·멀티 전 좌석 · 스틸 포함)',
  '1라운드 쇠톱 등장 제외 — 피가 2칸뿐인 1라운드 보급 상자 드랍 풀에서 쇠톱을 뺐습니다 (2라운드부터 등장 · 솔로·멀티 공통)',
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
    sub: 'BUCKSHOT ROULETTE v2.9 — VIP·HIGH ROLLER 테이블 · 오늘의 미션 · 관전자 예측 배팅 · 돈/칩 실녹음 SFX · AI 쇠톱 수정 · BGM 유지 · R3 회복 차단 · R1 쇠톱 제외',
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
