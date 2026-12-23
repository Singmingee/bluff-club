// BLUFF CLUB v2.2 — version.json update banner + What's New archive (public notes only, no admin features)
// v2.2 #28375: NO full-screen auto popup on entry. A compact dismissible top banner announces a newer
// version ("새 업데이트가 있어요 (v2.2) · [새로고침]"), and the patch notes open only on demand (banner link / ? rules modal).
import { openModal } from './ui.js';
import { icon } from './icons.js';

export const APP_VERSION = 8;
export const APP_LABEL = 'v2.5';
export const WHATS_NEW = [
  '프로필 꾸미기 — 상단바 닉네임 탭: 프로필 사진(기기 업로드 128×128 자동 압축 또는 CC0 해골 아바타 10종) · 한줄 상태 메시지 · 소유 칭호/아바타 테두리 장착. 상단바·랭킹·접속 중 목록·멀티·채팅에 실시간 반영',
  '상점 v2.5 — 실사 3D 가면 7종(방독면 4 · 메탈릭/사무라이 오니 · 한냐 스컬) · 3D 샷건 모델 4종(택티컬 펌프 · 베넬리 M4 · R870 폴리스 · 윈체스터 1887) · 트럼프 카드 스킨 3종 추가, 전 품목 가격 재밸런싱(칭호<CRT<샷건 마감<3D 가면/샷건)',
  '3D 일일 출석 룰렛 — 하루 1회 무료 스핀(00:00 KST 초기화). 3,000~60,000 칩 + 전 스킨 잭팟(1회 1종 · 초희귀 0.1~0.5%) + 룰렛 전용 한정 칭호 4종(운명의 도박사 · 지하실의 유령 · 황금 손 · 룰렛 지배자) · 스핀 모션을 실제 경과 시간 기반 연속 quint 감속 이징으로 개선(끊김 제거) · 파티클/컨페티/과한 글로우 없이 절제된 당첨 결과 카드(칩 액수·스킨 이름/썸네일·한정 칭호·등급 배지)',
  '사이드 미니게임 2종 — 하이로우(3D 트럼프 52장 · 4테마) & 러시안 룰렛(콜트 파이썬 .357 실사 3D + 내장 모션). 두 게임 합산 하루 30회 제한(00:00 KST)',
  '서약서 입장 — PRE-GAME WAIVER에서 난이도 배수·하드코어 해금·ENDLESS 모드 선택 후 [GAME START] → SIGNED · 닉네임 도장과 함께 테이블 입장 (v2.4 서명 흐름 복구)',
  '승리 돈가방 정산 시퀀스 — 어둠 속 쌍둥이 스포트라이트 → 닫힌 돈가방 클로즈업 → [클릭하여 열기] → 걸쇠 찰칵 실녹음과 함께 뚜껑이 열리며 100달러 다발 공개 → 상금 정산 · 지폐 다발을 실제 $100 지폐 텍스처(공공도메인 스캔)와 연초록 톤으로 교체하고 과노출 스포트라이트 조정',
  '난이도 개편 — 쉬움×0.8 · 보통×1.0 · 어려움×1.5 · 하드코어×2.5(3단계 올클리어 시 해금) + 무한 모드 ENDLESS(클리어마다 상금 ×1.5 · 최고 연속 스테이지 기록)',
  '솔로 테이블 정리 — 이중 격자·붉은 얼룩 제거된 클린 매트, 책상 상판 고정(가라앉음 제거), SHELL RACK 덮개 판 제거 + 8칸 평평한 정렬, 배출 탄피 탁자 안쪽 고정, 회복 시 CRT 모니터 줌인+⚡ 초록 점등, 제세동기 정면 부활',
  '딜러 연출 — 아이템 8종 사용 모션(0.9~1.2초 여유 템포), 조준 시 1.3~1.7초 숨 죽인 정적, 하드코어/무한 모드 추가',
  '멀티플레이 3종 모드 — 일반(3R)은 R1 3 HP·도구 2 → R2 5 HP·도구 3 → R3 7 HP·도구 4 · 빠른 대전(1R, 2 HP) · 연속 빠른 대전(최후 1인 → 전원 [다음 판 수락] 시 자동 다음 판) + [나가기 예약] + 👀 관전 모드(4인 초과·진행 중 방) · AI 공정 타깃(플레이어 쏠림 제거) · 조준 홀드 2.2~2.5초 · 타깃 좌석 총구 방향 수정',
  '오디오 전면 교체 — 합성 오실레이터 0건, 전부 CC0 실녹음으로 교체(룰렛/라쳇/카드/충전/제세동기/걸쇠/열쇠)',
  '라운드 전환 연출 — 라운드 클리어 → 왼쪽 CRT(멀티는 대형 전광판) 줌인 → I · II · ☠ + ○○○ 점등 → 테이블 복귀 후 ROUND II START · 2라운드 시작 자막',
  '전투 감각 보강 — 수갑 2연속 턴에서 탄창이 비며 재장전되어도 수갑이 풀리지 않아 2번째 실탄이 정상 피해 · 난이도별 딜러 AI 재조정(쉬움도 확정 실탄은 절대 자해하지 않음) · SHELL RACK 덮개 판 완전 제거',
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
    sub: 'BUCKSHOT ROULETTE v2.5 — 프로필 꾸미기 · 3D 출석 룰렛 · 미니게임 2종 · 실사 3D 스킨 · 난이도/무한 모드',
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
