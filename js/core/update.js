// BLUFF CLUB v2.0 — version.json update banner + What's New popup (public notes only, no admin features)
import { openModal } from './ui.js';
import { icon } from './icons.js';

export const APP_VERSION = 3;
export const APP_LABEL = 'v2.0.1';
export const WHATS_NEW = [
  '핫픽스: 숨겨진 보급 상자·빈 격자 칸이 툴팁·탭을 가로채던 문제 수정 — 보이지 않는 3D 오브젝트는 더 이상 조준/터치를 받지 않습니다.',
  '핫픽스: 3D 샷건을 탭/클릭해 조준(DEALER / YOU)을 열고 바로 발사할 수 있도록 수정 — 샷건 히트 영역 확대, 턴마다 황금 링 하이라이트.',
  '핫픽스: iPad Safari에서도 홈·인게임 BGM이 또렷하게 들리도록 재생 잠금 해제와 볼륨 밸런스를 조정했습니다 (지하실 바람 앰비언스는 낮춤).',
  'BLUFF CLUB이 단 하나의 3D 1인칭 「벅샷 룰렛」 테이블에 100% 집중합니다.',
  '실제 3D 지하 테이블 — 에메랄드 전술 격자 매트 · CRT 체력 모니터 · 어둡고 으스스한 딜러 실루엣 · 11종 3D 모델(GLB)',
  '홈·설정 화면이 살아 움직이는 3D 지하실 피드로 바뀌었습니다. 시작하면 좌석으로 카메라가 미끄러지듯 들어갑니다.',
  'R1 HP 2 → R2 HP 4·도구 2 → R3 HP 5·도구 4+블랙아웃, 그리고 DOUBLE OR NOTHING(×2 무한 도전 / 정산)',
  '도구 8종 리뉴얼: 돋보기 · 음료 캔 · 수갑 · 쇠톱 · 구급함(+1 HP) · 반전기 · 예언폰 · 스틸칩',
  '3D 테이블 위 아이템을 직접 탭해서 사용하고, 마우스를 올리면 픽셀 툴팁으로 효과를 확인합니다.',
  '멀티플레이가 2~4인 서바이벌로 진화 — 자기 차례에 생존자 누구든(또는 자신) 지목해 쏘고, 마지막 생존자가 판돈 전액 독점!',
  'AI 난이도(쉬움 / 보통 / 어려움) · 게임 속도(느리게 1.55× / 보통 1.0× / 빠르게 0.65×) 설정 로비 추가',
  'CC0 폴리 효과음(샷건 장전·격발·탄피·탄피 낙하·음료 캔·수갑·쇠톱·예언폰·스틸칩·지하실 앰비언스)로 몰입감 강화',
  '새 테마: 웨더드 브래스 · CRT 그린 · 빈티지 서약서(waiver) UI · Oswald / IBM Plex Mono / 갈무리11 픽셀 폰트',
  '상점 코스메틱 리뉴얼: 테이블 매트 틴트 · 샷건 피니시 · 탄피 림 액센트 · 칭호 / 오늘의 특가 유지',
];

function shownKey() {
  return 'bluffclub.whatsnew.shown.v1';
}

export function showWhatsNew(force = false) {
  let last = '';
  try {
    last = localStorage.getItem(shownKey()) || '';
  } catch (_) {}
  if (!force && last === APP_LABEL) return false;
  try {
    localStorage.setItem(shownKey(), APP_LABEL);
  } catch (_) {}
  const rows = WHATS_NEW.map((n, i) => `<li class="wn-item"><span class="wn-num en tabular">${String(i + 1).padStart(2, '0')}</span><span>${n}</span></li>`).join('');
  openModal({
    title: `WHAT'S NEW <span class="modal-kr">${APP_LABEL} 업데이트</span>`,
    sub: '새로운 3D 테이블 · 버전 2.0.1 핫픽스 패치노트',
    html: `<div class="wn-card">
      <div class="wn-hero"><b class="en">BUCKSHOT ROULETTE 3D</b><span>마지막 한 발이 당신의 차례입니다.</span></div>
      <ol class="wn-list">${rows}</ol>
      <p class="wn-foot">BLUFF CLUB ${APP_LABEL} · 100% 가상 칩 전용 — 실제 화폐·결제·환전 없음</p>
    </div>`,
    panelCls: 'modal-whatsnew',
    actions: [{ label: '테이블 입장', cls: 'btn-gold' }],
  });
  return true;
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
    if (document.getElementById('updateBanner')) return data;
    const bar = document.createElement('div');
    bar.id = 'updateBanner';
    bar.className = 'update-banner';
    bar.innerHTML = `${icon('refresh', 14)} <span>새 업데이트가 있어요! <b class="en">${String(data.label || 'v' + data.v).toUpperCase()}</b></span><button type="button" class="btn btn-gold btn-sm" id="updateReload">새로고침</button>`;
    document.body.appendChild(bar);
    const btn = bar.querySelector('#updateReload');
    if (btn) {
      btn.addEventListener('click', () => {
        try {
          location.href = location.pathname + '?v=' + encodeURIComponent(data.v) + location.hash;
        } catch (_) {
          location.reload();
        }
      });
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
