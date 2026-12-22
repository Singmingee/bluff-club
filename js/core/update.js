// BLUFF CLUB v2.2 — version.json update banner + What's New archive (public notes only, no admin features)
// v2.2 #28375: NO full-screen auto popup on entry. A compact dismissible top banner announces a newer
// version ("새 업데이트가 있어요 (v2.2) · [새로고침]"), and the patch notes open only on demand (banner link / ? rules modal).
import { openModal } from './ui.js';
import { icon } from './icons.js';

export const APP_VERSION = 7;
export const APP_LABEL = 'v2.4';
export const WHATS_NEW = [
  '멀티 실시간 채팅 — 대기방과 게임 중 채팅 버튼으로 접고 펼치는 슬림한 다크 패널(안 읽은 메시지 배지 · 닉네임·시간 · 빠른 칩 ㅋㅋ / 실탄이냐 / 살려줘 / GG · 도배 방지 쿨다운)',
  '멀티 돋보기 수정 — 내 차례에 돋보기를 쓰면 지금 탄이 실탄인지 공탄인지 내 화면에만 크게 공개되고(3D 탄피 클로즈업 + 자막), 우측 상단에 돋보기 결과 배지가 계속 표시됩니다. 다른 사람에게는 보이지 않습니다',
  '멀티 3D 연출 복구 — 재장전 탄 공개(원탁 위 빨강·파랑 탄피 줄), 샷건 조준·발사 반동·머즐 플래시, 탄피 배출, 수갑·쇠톱·음료·구급함·반전기·예언폰·스틸칩 사용 연출이 모두 재생됩니다',
  '실탄·공탄 개수 상시 표시 — 대형 전광판과 우측 상단 상태 바에 LIVE N발(빨강) · BLANK M발(파랑)이 항상 크게 표시되고, 재장전 때는 모두에게 「실탄 N발 · 공탄 M발」 자막이 뜹니다',
  '멀티 3라운드 — R1 2 HP·도구 2 → R2 4 HP·도구 3 → R3 6 HP·도구 4, R3에서 HP 2 이하면 제세동기 영구 정지(회복 불가) · 라운드 전환 I · II · ☠ 연출 · 마지막 라운드 클리어 후 전원 동의 DOUBLE OR NOTHING ×2. 방을 만들 때 ⚡ 빠른 대전(1라운드) / 🔥 풀 게임(3라운드) 선택',
  '멀티 조작감 개선 — 탭 즉시 클릭음·하이라이트·반응이 오도록 지연을 줄이고, 아이템·샷건·조준 히트박스를 넓혔습니다. AI 차례도 시작·아이템 사용·조준·발사 사이에 여유를 주어 또렷하게 보입니다',
  '멀티 원탁 대개편 — 깨져 있던 원탁 상판을 깔끔한 다크 그린 펠트 + 원형 격자선으로 교체하고, 원탁 중앙 받침대 위에 샷건을 또렷하게 올렸습니다. 대형 전광판은 약 2배로 키워 순수 다크 스크린 + 고대비 네온 그린/화이트 글씨로 새로 만들었습니다',
  '딜러 조준 자세 & 자기 조준 — 딜러가 플레이어를 겨누는 자세와 자기 턱 밑으로 겨누는 자세를 새로 잡았고, 내가 나를 쏠 때는 총구가 화면 정면 중앙으로 바짝 다가와 느린 심장 박동과 함께 0.55초 뒤 발사됩니다',
  '피격·부활 연출 & BGM 페이드 — 실탄에 맞으면 화면이 부드럽게 암전되며 BGM이 0.35초에 걸쳐 잦아들고 → 심장 박동 → 제세동기 전기 충격 섬광 → 1.1초에 걸쳐 다시 스며듭니다. 승리 시 색종이를 없애고 차분한 모노스페이스 SURVIVED / +CHIP 결과 화면으로 바꿨습니다',
  '도구 8칸 고정 슬롯 — 아이템을 써도 다른 아이템이 밀리지 않고, 새 아이템은 비어 있는 칸에만 들어옵니다(솔로·멀티 공통)',
  '예언폰 정정 — 지금 남은 탄 기준으로 「바로 다음 탄… 실탄이다.」 / 「지금부터 3번째 탄… 공탄이다.」처럼 정확한 위치를 알려줍니다. 재장전 탄 공개도 흰 칸 안에 반듯하게 눕습니다',
  '상점·홈 정리 & iPad 최적화 — 상점 칭호·아바타 프레임 카드를 4열(모바일 2열) 그리드로 정리, 홈 오른쪽에 오늘의 특가 미니 카드(보러 가기 · 닫기)를 띄우고, 불필요한 렌더링·조명·블러를 줄여 iPad 프레임을 부드럽게 만들었습니다',
  '업데이트 알림 개선 — 새 버전이 있을 때만 화면 위쪽의 얇은 안내 바가 한 번 뜨며, 닫으면 같은 버전은 다시 뜨지 않습니다. 새로고침을 누르면 캐시를 비우고 새 버전으로 바로 이동합니다',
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
    sub: 'BUCKSHOT ROULETTE v2.4 — 멀티 채팅 · 3라운드 · 원탁·전광판 대개편 · 연출·조작감',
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
