// BLUFF CLUB — shared UI: modals, toasts, how-to-play guide data & modal

import { icon } from './icons.js';
import { esc } from './util.js';

// ---------- How to play (crystal-clear, short cards per game) ----------
export const RULES = {
  'liars-dice': {
    en: "LIAR'S DICE",
    kr: '라이어스 다이스',
    accent: '#f2c46d',
    goal: '마지막까지 주사위를 가진 1명이 판돈을 독식!',
    steps: [
      { t: '주사위 굴리기', d: '모두 5개로 시작해요. 자기 주사위는 컵에 가려져 있고, 내 주사위는 [컵 들기]로 언제든 몰래 볼 수 있어요.' },
      { t: '입찰하기', d: '"테이블 위 전체 주사위 중 ○개가 ■눈!"이라고 부릅니다. 앞 입찰보다 개수를 늘리거나, 같은 개수면 더 높은 눈으로 불러야 해요.' },
      { t: 'LIAR! 도전', d: '"거짓말!" 같으면 LIAR!를 외치세요. 전원 주사위를 공개해서 실제 개수가 입찰 이상이면 도전자가, 미만이면 입찰자가 주사위 1개를 잃어요.' },
      { t: '승리 조건', d: '주사위를 1개씩 잃다가 0개가 되면 탈락! 내가 마지막까지 살아남으면 판돈 전액을 받아요.' },
    ],
    specials: [
      { b: '1은 만능 (ON)', d: '1 주사위는 어떤 눈으로도 인정돼요. 대신 입찰은 2~6눈만 가능. (설정에서 OFF 가능)' },
      { b: '컵 엿보기', d: '내 차례가 아니어도 내 주사위를 다시 볼 수 있어요. 다른 사람 주사위는 못 봐요.' },
      { b: '판돈', d: '게임 시작 때 판돈을 내고, 우승자가 나머지 전원의 판돈까지 가져갑니다.' },
    ],
    hint: '컵 들기로 내 주사위를 확인 → 더 높게 입찰하거나 LIAR!를 외치세요!',
  },
  'hi-lo': {
    en: 'HI-LO RUSH',
    kr: '하이로우 러시',
    accent: '#ffb057',
    goal: '배수를 키워 CASH OUT으로 정산하거나, 욕심내다 BUST!',
    steps: [
      { t: '베팅 & 딜', d: '베팅할 칩을 정하면 현재 카드 1장이 공개돼요. A(1)가 가장 낮고 K(13)이 가장 높아요.' },
      { t: '높음 / 낮음 선택', d: '다음 카드가 지금보다 높을지(HIGH) 낮을지(LOW) 고릅니다. 버튼에 실시간 확률 %가 표시돼요.' },
      { t: '적중하면 배수 상승', d: '맞히면 배수가 쭉 오릅니다! ×1.2 → ×2.4 → ×5.0 → ×12.0+ (남은 카드로 확률이 계산돼요).' },
      { t: '정산 or 버스트', d: '언제든 CASH OUT을 누르면 베팅×배수만큼 칩을 챙겨요. 틀리면 BUST — 베팅한 칩을 잃습니다.' },
    ],
    specials: [
      { b: '같은 숫자 = PUSH', d: '같은 숫자가 나오면 승패 없이 배수가 그대로 유지되고 다음 카드로 넘어가요.' },
      { b: '확률 0% 버튼 잠금', d: '높거나 낮을 카드가 남아있지 않으면 그 버튼은 잠겨서 실수로 누를 일이 없어요.' },
      { b: '덱 소진', d: '카드가 떨어지면 자동으로 CASH OUT 정산돼요.' },
    ],
    hint: '확률 %를 보고 HIGH 또는 LOW! 욕심은 여기서 끊고 CASH OUT!',
  },
  'indian-poker': {
    en: 'INDIAN POKER',
    kr: '인디언 포커',
    accent: '#e5484d',
    goal: '내 카드는 나만 모른다 — 상대 반응을 읽고 판돈을 챙겨라!',
    steps: [
      { t: '카드 배분', d: '1~10 숫자 카드(각 2장)를 1장씩 이마에 붙여요. 상대 카드는 크게 보이지만 내 카드는 "?"로 가려져요.' },
      { t: '베팅 라운드', d: '차례대로 CHECK(무료 통과) · BET/RAISE(칩 추가) · CALL(맞춤) · FOLD(포기)를 고릅니다. 모두가 같은 금액을 맞추면 쇼다운!' },
      { t: '쇼다운', d: '카드를 공개해 더 높은 숫자가 판돈 전액을 가져가요. 같으면 무승부 분배! 상대 수가 보이면 내 승률을 짐작할 수 있어요.' },
      { t: '폴드', d: 'FOLD하면 이번 판에 건 칩을 잃지만 추가 손실은 없어요. 단, 들고 있던 카드가 10이면 페널티! (오른쪽 참고)' },
    ],
    specials: [
      { b: '10 포기 페널티', d: '카드 10을 들고 FOLD하면 베팅 단위(기본 200)만큼 판돈에 추가로 내야 해요. 10은 절대 함부로 버리지 마세요!' },
      { b: '레이즈 3회 제한', d: '한 판에 베팅·레이즈는 최대 3번까지. 연속 레이즈로 무한정 올릴 수 없어요.' },
      { b: '베팅 단위', d: '안티와 베팅 금액은 판돈 설정에 따라 100 / 200 / 500으로 정해집니다.' },
    ],
    hint: '상대 카드가 낮으면 크게 베팅, 높으면 폴드! 10을 들고 폴드하면 페널티!',
  },
  'buckshot': {
    en: 'BUCKSHOT ROULETTE',
    kr: '벅샷 룰렛',
    accent: '#e5484d',
    goal: '도구를 써서 딜러 HP를 먼저 0으로 만들면 판돈 획득!',
    steps: [
      { t: '탄창 장전', d: '매 라운드 LIVE(실탄)·BLANK(공포탄) 개수가 공개되고 순서는 무작위. 탄이 떨어지면 자동 재장전돼요.' },
      { t: '쏠 대상 선택', d: '내 차례엔 [딜러 쏘기] 또는 [나 쏘기]를 고릅니다. LIVE에 맞으면 HP 1(톱 사용 시 2) 감소!' },
      { t: '공포탄이면?', d: '상대를 쐈는데 BLANK면 그냥 턴이 넘어가요. 나를 쐈는데 BLANK면 추가 턴! 한 번 더 쏠 수 있어요.' },
      { t: '승리 조건', d: '상대 HP를 0으로 만들면 판돈 획득. 내 HP가 먼저 0이 되면 패배예요.' },
    ],
    specials: [
      { b: '돋보기', d: '다음 탄이 LIVE인지 BLANK인지 확인해요. (탄 1발 소모 없음)' },
      { b: '맥주', d: '다음 탄을 발사하지 않고 배출! 어떤 탄이 나왔는지 보여주고 턴도 유지돼요.' },
      { b: '수갑', d: '딜러의 다음 턴을 한 번 건너뛰게 해요. 사실상 연속 턴!' },
      { b: '톱', d: '이번 발사 1발의 피해가 2배! 내가 나를 쏘면 나도 2 피해를 받으니 주의!' },
    ],
    hint: '공포탄이면 나를 쏘아 추가 턴! 도구로 다음 탄을 확인하고 딜러를 노리세요!',
  },
  'russian-roulette': {
    en: 'RUSSIAN ROULETTE',
    kr: '러시안 룰렛',
    accent: '#f2c46d',
    goal: '6연발 실린더에서 살아남아 배수를 키우고 CASH OUT!',
    steps: [
      { t: '실린더 설정', d: '6칸 중 LIVE(실탄)를 1~3개 고르고 베팅하세요. LIVE가 많을수록 위험하지만 배수 곡선이 훨씬 가파릅니다.' },
      { t: '스핀 & 방아쇠', d: '실린더가 회전한 뒤 [당기기]를 누릅니다. BLANK가 나오면 철컥—생존! 배수가 오르고 다음 탄으로 넘어가요.' },
      { t: 'CASH OUT 정산', d: '한 번이라도 생존했다면 언제든 정산 가능! 베팅×현재 배수만큼 칩을 챙겨요.' },
      { t: '실탄 발사', d: 'LIVE가 나오면 크림슨 플래시와 함께 BUST — 베팅한 칩과 배수를 모두 잃습니다.' },
    ],
    specials: [
      { b: '1 LIVE 곡선', d: '×1.18 → ×1.48 → ×1.98 → ×2.97 → ×5.94 (최대 5연속 생존)' },
      { b: '2 LIVE 곡선', d: '×1.48 → ×2.47 → ×4.95 → ×14.85 (최대 4연속 생존)' },
      { b: '3 LIVE 곡선', d: '×1.98 → ×4.95 → ×19.80 (최대 3연속 생존)' },
      { b: '확정 LIVE 안내', d: '남은 탄이 전부 LIVE면 [당기기]가 잠기고 CASH OUT만 열려요.' },
    ],
    hint: '한 발 생존할 때마다 배수 상승! 남은 탄이 전부 실탄이면 반드시 CASH OUT!',
  },
};

let modalState = null; // { back, onClose, prevFocus }

export function closeModal(result) {
  if (!modalState) return;
  const m = modalState;
  modalState = null;
  try {
    document.removeEventListener('keydown', m.onKey);
  } catch (_) {}
  m.back.remove();
  try {
    if (m.prevFocus && m.prevFocus.focus) m.prevFocus.focus();
  } catch (_) {}
  if (typeof m.onClose === 'function') {
    try { m.onClose(result); } catch (_) {}
  }
}

export function openModal(opts = {}) {
  const root = document.getElementById('modalRoot');
  if (!root) return null;
  if (modalState) closeModal(undefined);

  const { title = '', sub = '', html = '', actions = [], dismissible = true, panelCls = '', onClose = null, onMount = null } = opts;
  const back = document.createElement('div');
  back.className = 'modal-back';
  back.setAttribute('data-back', '1');
  const actionsHTML = actions
    .map((a, i) => `<button type="button" class="btn ${a.cls || 'btn-ghost'} ${a.full ? 'btn-block' : ''}" data-ma="${i}" ${a.id ? `id="${a.id}"` : ''}>${a.label}</button>`)
    .join('');
  back.innerHTML = `
    <div class="modal ${panelCls}" role="dialog" aria-modal="true" aria-label="${esc((title || '').replace(/<[^>]*>/g, ''))}">
      ${dismissible ? `<button type="button" class="modal-x" data-close="1" aria-label="닫기">${icon('close', 16)}</button>` : ''}
      ${title ? `<div class="modal-head"><h2 class="modal-title">${title}</h2>${sub ? `<p class="modal-sub">${sub}</p>` : ''}</div>` : ''}
      <div class="modal-body">${html}</div>
      ${actions.length ? `<div class="modal-actions">${actionsHTML}</div>` : ''}
    </div>`;
  root.appendChild(back);

  const onKey = (e) => {
    if (e.key === 'Escape' && dismissible) {
      e.stopPropagation();
      closeModal(false);
    }
  };
  document.addEventListener('keydown', onKey);

  const prevFocus = document.activeElement;
  modalState = { back, onKey, onClose, prevFocus };

  back.addEventListener('click', (e) => {
    if (e.target.closest('[data-close]')) {
      closeModal(false);
      return;
    }
    if (e.target === back && dismissible) {
      closeModal(false);
      return;
    }
    const btn = e.target.closest('[data-ma]');
    if (btn) {
      const idx = Number(btn.getAttribute('data-ma'));
      const action = actions[idx];
      if (!action) return;
      if (action.onClick) {
        const res = action.onClick(closeModal, back, btn);
        if (res === false) return; // caller keeps modal open
      }
      if (action.close !== false) closeModal(true);
    }
  });

  if (typeof onMount === 'function') {
    try { onMount(back, closeModal); } catch (_) {}
  }
  // focus first input or primary action
  setTimeout(() => {
    try {
      const f = back.querySelector('[data-autofocus], input:not([type=hidden]), .modal-actions .btn');
      if (f && typeof f.focus === 'function') f.focus({ preventScroll: true });
    } catch (_) {}
  }, 30);
  return { back, close: closeModal };
}

export function openRules(key) {
  const r = RULES[key];
  if (!r) return;
  const steps = r.steps
    .map(
      (s, i) => `
      <li class="rule-step">
        <span class="rule-num tabular">${String(i + 1).padStart(2, '0')}</span>
        <div class="rule-txt"><b>${esc(s.t)}</b><p>${esc(s.d)}</p></div>
      </li>`
    )
    .join('');
  const specials = r.specials
    .map(
      (s) => `<div class="rule-special"><b><span class="rule-dot"></span>${esc(s.b)}</b><p>${esc(s.d)}</p></div>`
    )
    .join('');
  const html = `
    <div class="rules-card" style="--accent:${r.accent}">
      <div class="rules-goal"><span class="rg-label">GOAL · 승리 조건</span><b>${esc(r.goal)}</b></div>
      <ol class="rule-steps">${steps}</ol>
      <div class="rules-special-title">SPECIAL · 꼭 알아둘 규칙</div>
      <div class="rule-specials">${specials}</div>
      <p class="rules-foot">모든 칩은 100% 가상 칩! 부담 없이 즐기세요.</p>
    </div>`;
  openModal({
    title: `<span class="modal-en">${esc(r.en)}</span> <span class="modal-kr">${esc(r.kr)}</span>`,
    sub: 'HOW TO PLAY · 게임 방법',
    html,
    panelCls: `modal-rules modal-${key}`,
    actions: [{ label: '이해했어요! 시작하기', cls: 'btn-gold', onClick() {} }],
  });
}

export function confirmDialog({ title = '확인', html = '', confirmLabel = '확인', cancelLabel = '취소', danger = false } = {}) {
  return new Promise((resolve) => {
    let settled = false;
    openModal({
      title,
      html: `<p class="confirm-text">${html}</p>`,
      actions: [
        { label: cancelLabel, cls: 'btn-ghost', onClick() { settled = true; resolve(false); } },
        { label: confirmLabel, cls: danger ? 'btn-crimson' : 'btn-gold', onClick() { settled = true; resolve(true); } },
      ],
      onClose() {
        if (!settled) resolve(false);
      },
    });
  });
}

export function toast(msg, kind = '', ms = 2200) {
  const root = document.getElementById('toastRoot');
  if (!root) return;
  const el = document.createElement('div');
  el.className = 'toast ' + kind;
  el.textContent = msg;
  root.appendChild(el);
  while (root.children.length > 3) root.firstChild.remove();
  setTimeout(() => {
    el.classList.add('out');
    setTimeout(() => el.remove(), 320);
  }, ms);
}
