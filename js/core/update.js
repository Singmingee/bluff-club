// BLUFF CLUB v2.2 — version.json update banner + What's New archive (public notes only, no admin features)
// v2.2 #28375: NO full-screen auto popup on entry. A compact dismissible top banner announces a newer
// version ("새 업데이트가 있어요 (v2.2) · [새로고침]"), and the patch notes open only on demand (banner link / ? rules modal).
import { openModal } from './ui.js';
import { icon } from './icons.js';

export const APP_VERSION = 6;
export const APP_LABEL = 'v2.3';
export const WHATS_NEW = [
  '움직이는 원작형 테이블 — 3D 테이블을 통째로 교체했습니다. 재장전 · 아이템 지급 때마다 양쪽 테이블 상판이 기계음과 함께 내려갔다 올라오고, 좌우 SUPPLY 홈의 보급 상자가 엘리베이터처럼 쓱 올라왔다가 다시 내려갑니다',
  '테이블 안에 내장된 브라운관 모니터 — 테이블에 붙어 있는 모니터에 DEALER / YOU ⚡ HP, LIVE / BLANK 탄 수, 라운드 전환 「I · II · ☠」 화면이 직접 표시됩니다',
  '딜러 3D 대개편 — 사진이 아니라 진짜 3D 입체 딜러가 스포트라이트 사이 어둠 속에 크게 떠오릅니다. 평소에는 차분한 미소, 실탄을 처음 맞는 순간 턱이 찢어진 분노한 얼굴로 바로 바뀝니다. 같은 화풍의 3D 손이 탁자 끝에서 아이템 잡기 · 총 잡기 · 장전 · 조준 · 수갑 자세를 취합니다',
  '제세동기 부활 연출 — 쓰러지면 화면이 암전되고 사운드가 끊긴 뒤 제세동기가 진입해 심장 박동 → 전기 충격 → 백색 섬광과 함께 다시 일어납니다 (라운드마다 1회)',
  'R3 전선 절단 — HP가 2칸 이하가 되면 제세동기가 OFFLINE되며 「더 이상의 제세동기는 없다. 더 이상의 회복도 없다.」 자막이 흐릅니다. 이후 회복 불가, 사망하면 그대로 영구 게임오버입니다',
  '승리 정산 연출 — R3를 깨면 어둠 속 붉은 두 불빛과 함께 서류가방이 미끄러져 들어와 열리고, DOUBLE OR NOTHING(×2 도전 / 정산)을 고릅니다. 정산하면 발사 수 · 배출 탄피 · 사망 횟수 · 회복 사용 · 최종 획득 칩을 영수증으로 보여줍니다',
  '멀티 2~4인 대형 전광판 — 테이블 뒤에 큰 3관 녹슨 CRT 전광판을 달았습니다. 모든 참가자의 닉네임 · ⚡ HP · LIVE / BLANK 탄 수가 한눈에 보이고, 4인 원형 테이블도 테이블과 같은 녹슨 철판 톤으로 맞췄습니다',
  '상점 실물 3D 썸네일 — 샷건 스킨 4종과 CRT 컬러 4종의 그림을 실제 3D 스튜디오에서 렌더한 썸네일로 교체했습니다. 테이블 펠트 테마는 종료합니다',
  '첫 방문 로그인 / 회원가입 — 게스트 로그인을 없앴습니다. 처음 방문하면 로그인 / 회원가입 창이 자동으로 열리고, 한 번 로그인하면 다시 묻지 않습니다 (랭킹 · 친구 · 코드 · 접속자 · 칩 저장이 계정 하나로 관리됩니다)',
  '로비 테이블 위에 배상책임 동의서와 번호패드가 올라가 있고, 플레이를 시작하면 자연스럽게 사라집니다',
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
    sub: 'BUCKSHOT ROULETTE v2.3 — 움직이는 테이블 · 3D 딜러 · 제세동기 · 정산 · 멀티 전광판',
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

function dismissBanner() {
  const bar = document.getElementById('updateBanner');
  if (bar) bar.remove();
}

export function showUpdateBanner(label) {
  if (document.getElementById('updateBanner')) return;
  const lab = String(label || 'v' + APP_VERSION);
  const bar = document.createElement('div');
  bar.id = 'updateBanner';
  bar.className = 'update-banner';
  bar.innerHTML = `${icon('refresh', 13)} <span class="ub-txt">새 업데이트가 있어요 <b class="en">(${lab})</b> · <button type="button" class="ub-link" id="updateNotes">패치노트</button></span><button type="button" class="btn btn-gold btn-sm" id="updateReload">새로고침</button><button type="button" class="ub-x" id="updateDismiss" aria-label="닫기">${icon('close', 12)}</button>`;
  document.body.appendChild(bar);
  const btn = bar.querySelector('#updateReload');
  if (btn) {
    btn.addEventListener('click', () => {
      try {
        location.href = location.pathname + '?v=' + encodeURIComponent(lab.replace(/^v/i, '')) + location.hash;
      } catch (_) {
        location.reload();
      }
    });
  }
  const notes = bar.querySelector('#updateNotes');
  if (notes) notes.addEventListener('click', () => showWhatsNew());
  const x = bar.querySelector('#updateDismiss');
  if (x) x.addEventListener('click', dismissBanner);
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
    if (!data || !(Number(data.v) > APP_VERSION)) return null;
    const lab = String(data.label || 'v' + data.v);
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
  checkForUpdate();
  setInterval(checkForUpdate, 60000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') checkForUpdate();
  });
}
