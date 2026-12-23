// BLUFF CLUB v2.2 — version.json update banner + What's New archive (public notes only, no admin features)
// v2.2 #28375: NO full-screen auto popup on entry. A compact dismissible top banner announces a newer
// version ("새 업데이트가 있어요 (v2.2) · [새로고침]"), and the patch notes open only on demand (banner link / ? rules modal).
import { openModal } from './ui.js';
import { icon } from './icons.js';

export const APP_VERSION = 14;
export const APP_LABEL = 'v2.9.1';
export const WHATS_NEW = [
  "새 돈가방: 하드서피스 저폴리 캐시 브리프케이스로 교체 — 뚜껑·바닥 완전 분리 경첩(닫힘 틈새 0mm 수평 ↔ 열림), 지하실 톤 다크 건메탈 외장 + 선명한 달러 지폐, 크레딧 갱신",
  "돈가방 연출 정리: 닫힘 상태에선 '터치하여 가방 열기'만, 열리면 하단 힌트바 완전 숨김 · DOUBLE OR NOTHING ×2 도전/패배 시 이전 돈가방이 남지 않음(패배 시 절대 미표시, 멀티는 라운드·매치 최후의 1인만)",
  "서약서 00 · TABLE TIER 고대비 재디자인 (GENERAL / VIP 50K / HIGH ROLLER 200K 선택·비선택 모두 또렷) + 티어별 난이도 연동: GENERAL 자유 · VIP 50K 어려움 고정 · HIGH ROLLER 200K 하드코어 고정(미해금 시 안내+잠금)",
  "멀티 관전자 배팅 패널이 뜨면 '실탄 N발 · 공탄 N발' 자막이 패널 위로 자동 회피",
  "멀티 실시간 채팅 UI 확대·정리: 채팅 버튼·패널·말풍선·입력창 크기 업, PC 1024×768·모바일 390×844 겹침 해소",
  "딜러 AI 상향: 어려움(HARD) 확률 계산·아이템 조합 최적화, 하드코어(HARDCORE) 의도적 실수 0% · 남은 탄 추적·킬각 쇠톱/수갑 연타·스틸칩 우선순위 (솔로·멀티 봇 공통)",
  "유효기간 지난 약 부작용(-1 HP) 피격 연출 통일: 딜러/상대 좌석은 총 맞은 듯 뒤로 넘어가고, 나는 화면 암전 → 백색 충격 플래시(HP 0이면 암전 → 패배/탈락)",
  "러시안 룰렛 리볼버 실린더 회전 복구: 전용 탄창 클립을 연속 체이닝해 실제 실린더가 도는 연출",
  "보급 상자 아이템 분배 사운드 싱크: 아이템이 실제로 슬롯에 착지하는 순간 가볍고 낮은 기계 착지음(실녹음 CC0 · 합성음 0건)으로 재생",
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
    sub: 'BUCKSHOT ROULETTE v2.9.1 — 새 돈가방 · 서약서 티어/난이도 연동 · 채팅·자막 UI · AI 상향 · 약 부작용 연출 · 실린더 회전 · 보급 상자 사운드 · 패배 시 돈가방 금지',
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
