// BLUFF CLUB v2.2 — version.json update banner + What's New archive (public notes only, no admin features)
// v2.2 #28375: NO full-screen auto popup on entry. A compact dismissible top banner announces a newer
// version ("새 업데이트가 있어요 (v2.2) · [새로고침]"), and the patch notes open only on demand (banner link / ? rules modal).
import { openModal } from './ui.js';
import { icon } from './icons.js';

export const APP_VERSION = 15;
export const APP_LABEL = 'v3.0';
export const WHATS_NEW = [
  "상점 ITEM SKIN 탭 출시 — 전 아이템 11종 실사 3D 스킨: 빈티지 골드 돋보기 · 녹슨 다크 쇠톱 · 노키아 2720 플립폰 · 택티컬 군용 구급함 · 사막색 전술 무전기(재머) · 브러시드 알루미늄 캔 · 영국 경찰 수갑 · 유리·스틸 주사기(스틸칩) · 주황 처방 약병 · 공업용 스위치보드(반전기) · M57 기폭 장치(리모트). 기본 아이템은 무료 유지, 구매·장착·해제 계정 영구 저장",
  "1인칭 아이템 실감형 사용 모션: 손 모델 없이 아이템 자체가 정밀 베지어 궤적 + 스파크 · 화면 점등 · 기울기 · 왕복으로 움직이고 모든 효과음은 실녹음(합성음 0건)",
  "11종 전부 '기본(Default) ↔ 스킨(Skinned)' 모션 차이를 눈으로 구분 — 골드 돋보기 호 궤적+림 플레어 · 다크 쇠톱 대각선 3회 톱질+진한 스파크 · 메탈 캔 흔들기+딥 틸트+탄피 회전 배출 · 노키아 스냅 상승+LCD 녹색 펄스+진동 · 택티컬 구급함 중앙 상승+에메랄드 글로우 · 경찰 수갑 회전 투척+락 스냅 · 유리 주사기 찌르기+붉은 섬광 · 스위치보드 직각 플립+전기 스파크 · 전술 무전기 LCD 깜빡임+잡음 파동 · M57 손잡이 스냅+반동 · 처방 약병 위아래 3회 흔들기+삼키기 틸트",
  "상점 각 아이템 스킨 카드 [모션 미리보기] — 3D 뷰어 모달에서 스킨 전용 1인칭 사용 모션을 바로 재생(↻ 다시 재생 버튼) · 기본 아이템은 구매 후에도 인게임에서 기본 모션 그대로 유지",
  "장착한 아이템 스킨은 솔로·멀티 인게임 테이블과 사용 모션에 실제 적용 (딜러/상대 좌석은 깔끔한 소품 리프트·펄스로 단순화)",
  "재머·수갑 연속 중복 사용 차단: 이미 다음 턴 SKIP 대기 중인 대상은 대상 선택에서 [SKIP 대기] 배지로 비활성 + '이미 다음 턴이 저지된 대상입니다' 안내, AI 봇도 재선택하지 않음",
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
    sub: 'BUCKSHOT ROULETTE v3.0 — 전 아이템 3D 스킨 11종 · 1인칭 사용 모션 · 모션 미리보기 · 재머 중복 사용 차단',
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
