// BLUFF CLUB v2.2 — version.json update banner + What's New archive (public notes only, no admin features)
// v2.2 #28375: NO full-screen auto popup on entry. A compact dismissible top banner announces a newer
// version ("새 업데이트가 있어요 (v2.2) · [새로고침]"), and the patch notes open only on demand (banner link / ? rules modal).
import { openModal } from './ui.js';
import { icon } from './icons.js';

export const APP_VERSION = 5;
export const APP_LABEL = 'v2.2';
export const WHATS_NEW = [
  '실시간 접속자 수: 로비와 멀티 헤더에 ● N명 접속 중, 방 안에는 N명 참가 중이 실시간으로 표시됩니다',
  '친구 시스템: 닉네임으로 친구 검색, 랭킹·멀티 방에서 + 친구 한 번, 받은 요청 수락/거절, 친구의 온라인 상태(로비 · 대기실 · 게임 중)가 초록 점으로 보입니다',
  '친구 대결 신청: 온라인 친구 옆 [대결 신청] 한 번 → 상대에게 초대 배너가 뜨고 [수락]을 누르면 1v1 사설 방이 열리며 둘 다 바로 3D 테이블로 입장합니다',
  '메인 로비에 버그 제보 버튼: 카테고리 · 내용 · 기기 정보와 함께 스크린샷을 첨부해 보내면 운영자가 확인합니다',
  '상점 대개편: 탁자 펠트 5종(클래식 에메랄드 · 블러드 버건디 · 옵시디언 블랙 · 브라스 빈티지 · 딥 네이비)',
  '샷건 스킨 4종(오리지널 건메탈 · 매트 블랙 택티컬 · 앤틱 골드 인그레이빙 · 녹슨 인더스트리얼) — 테이블 위 3D 샷건에 즉시 반영',
  'CRT 모니터 컬러 4종(형광 에메랄드 · 앰버 올드터미널 · 크림슨 알람 · 아이스 시안) + 신규 칭호 · 아바타 테두리 5종 추가, 오늘의 특가(20~35% OFF)와 자동 연동',
  '4인 멀티 원형 테이블: 아이템 칸을 크게 넓히고 아이템마다 한 칸 안에 딱 맞게 크기 · 위치를 맞췄습니다 (칸 넘침 0)',
  '딜러 손 자세 대개편: 기다릴 때는 손등이 위로 탁자 끝에 자연스럽게 얹고, 총을 들 때는 양손으로 개머리판과 펌프를 쥐는 자세로 바뀌었습니다',
  '1인칭 조준 연출: 샷건을 누르면 총이 화면 오른쪽 아래로 크게 올라오며 DEALER / YOU가 나타나고, 고르면 총을 겨눠 발사합니다 · 돋보기 사용 시 실제 실탄/공탄 탄피가 약실 옆에 잠깐 비춰집니다',
  '업데이트 안내 방식 변경: 접속할 때 전체 화면 팝업 대신 상단의 얇은 배너로 새 버전을 알리고, 패치노트는 ? 규칙 화면에서 언제든 볼 수 있습니다',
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
    sub: 'BUCKSHOT ROULETTE v2.2 — 접속자 · 친구 · 대결 · 상점 · 손자세 · 조준 연출',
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
