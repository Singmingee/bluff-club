// BLUFF CLUB v2.0 — version.json update banner + What's New popup (public notes only, no admin features)
import { openModal } from './ui.js';
import { icon } from './icons.js';

export const APP_VERSION = 4;
export const APP_LABEL = 'v2.1';
export const WHATS_NEW = [
  '샷건이 진짜 Remington 870 3D 모델로 바뀌고, 가운데 원 안에 여유롭게 놓입니다 — SUPPLY 칸·뒷선 침범 0%',
  '에메랄드 매트의 흰 격자선(2×2 트레이 · SHELL RACK · SUPPLY · 센터 원)을 전용 오버레이로 고정 — 어떤 순간에도 선이 사라지지 않습니다',
  '양옆 무대 스포트라이트 2기 · 왼쪽 빈티지 하이파이 스택 추가 (CC BY 4.0 크레딧 등록)',
  '탄창을 장전할 때마다 실탄(빨강)·공탄(파랑) 탄피가 오른쪽 SHELL RACK 8칸에 나란히 서고, 「실탄 N발 · 공탄 M발」 자막 뒤 하나씩 약실로 들어가며 「찰칵!」 펌프로 마무리되는 탄피 공개 연출',
  '보급 상자가 탁자 해치에서 스르륵 올라와 뚜껑을 열고 도구를 나눠 준 뒤 다시 수납됩니다 — 이제 R1부터 도구 2개, R2 3개, R3 4개!',
  'R1 HP 2 → R2 HP 4 → R3 HP 6! R3에서 HP가 2칸 이하가 되면 그 플레이어의 HP ⚡ 칸에만 붉은 OFFLINE 표시가 깜빡입니다 — LIVE / BLANK 카운터는 어떤 순간에도 가려지지 않습니다',
  'R3 제세동기 부활 연출: 암전 → 심장 박동(느림→빠름) → 하얀 전기 충격 → “일어나. 밤은 아직 일러.” (라운드당 1회)',
  '딜러 연기: 돋보기로 엿보며 “흥미롭군...”, 쇠톱으로 총신을 자르고, 샷건을 들어 겨누고 수평 펌프 액션 — 실탄에 맞으면 탁자 아래로 쓰러지고, 살아 있으면 천천히 다시 일어납니다',
  '발사 VFX 업그레이드: 민티한 무지개/도트 제거 — 진짜 CC0 탄화 섬광 스프라이트 + 자욱한 회색 연기, 피격/회복은 CRT의 ⚡ 볼트만 깔끔하게 점멸',
  '도구 8종 + 제세동기 전용 CC0 실사 효과음(돋보기 클릭·캔 따기·수갑 철컹·쇠톱 쓱싹·충전팩 치지직·스위치 딸깍·예언폰 비프·칩 소리·심박+전기 충격)',
  '실수 방지 2단계 도구 사용: 3D 아이템을 한 번 누르면 이름·설명과 [사용] 버튼이 뜨고, [사용]을 눌러야 발동됩니다',
  '스틸칩으로 훔칠 상대 도구를 직접 선택 — 상대 아이템 위에 황금 링이 켜지고, 누르면 그 아이템을 즉시 훔쳐 사용합니다',
  '3~4인 멀티: 내 자리 낮은 눈높이 1인칭 시점 · 머리 위 닉네임과 ▶ 턴 표시 · 아이템 칸 바깥 압축 ⚡ HP 패널 · 하단 한 줄 턴 안내 · 💬 빠른 채팅(ㅋㅋ/ㄷㄷ/가자!/제발)',
  '자신에게 겨누면 총구가 얼굴 앞으로 다가오며 미세하게 떨리고 심박이 빨라지는 서스펜스 연출 · 전체 템포를 더 느긋하고 묵직하게',
  'CRT 모니터 HP ⚡ 볼트와 LIVE/BLANK 카운터를 훨씬 크고 밝게 · 상점의 ♠ 카드 미리보기 제거(3D 벅샷 미리보기) · 방 목록에 새로 만든 방이 즉시 보이도록 수정',
  '실제 CC0 총성(gunfire.mp3)을 깔끔하게 재생 — 어색한 합성 폭음 제거, 공탄은 경쾌한 실사 「찰칵!」만 · 다른 탭/앱으로 전환하면 BGM·효과음이 즉시 멈추고 돌아오면 이어집니다',
  'v2.1 시작과 함께 모든 계정의 누적 손익 · 승패 기록을 한 번만 깔끔하게 초기화했습니다 (아이디·닉네임·칩·보유 상점 아이템은 그대로 유지)',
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
    sub: 'BUCKSHOT ROULETTE v2.1 — 실사 샷건 · 스포트라이트 · VFX · 멀티 1인칭 대개편',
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
