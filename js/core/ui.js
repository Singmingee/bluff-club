// BLUFF CLUB — shared UI: modals, toasts, how-to-play guide data & modal

import { icon } from './icons.js?v=3.5.6';
import { esc } from './util.js?v=3.5.6';

// ---------- How to play (crystal-clear, short cards per game) ----------
export const RULES = {
  'lucky-wheel': {
    en: 'LUCKY WHEEL',
    kr: '골드 휠',
    accent: '#f2c46d',
    goal: '황동 휠이 멈출 때 — 틱… 틱… … 딱! 멈춘 칸의 배당(×)만큼 즉시 칩 획득!',
    steps: [
      { t: '위험도 선택', d: '안전(LOW · 최대 ×2) · 보통(MED · 최대 ×10) · 극한(HIGH · 최대 ×50) 중 하나를 고릅니다. 판이 뾰족할수록 대박 칸이 커져요.' },
      { t: '베팅 & SPIN', d: '100 · 500 · 1K · 5K · 올인 · ×2 · ½ 버튼으로 베팅하고 [SPIN!]을 누르면 휠이 폭발적으로 돌기 시작합니다.' },
      { t: '틱… 틱… … 딱!', d: '황동 페그를 지날 때마다 포인터가 튕기며 클릭 소리가 점점 느려집니다. 멈춘 칸의 ×배당 × 베팅액이 즉시 지급!' },
      { t: '×50 잭팟', d: '극한(HIGH) 휠에는 ×50 골드 잭팟 칸이 숨어 있습니다! 5배 이상 적중 시 골드 폭죽과 팡파레가 터집니다.' },
    ],
    specials: [
      { b: '×0 · ×0.5 · ×1', d: '×0은 꽝, ×0.5는 절반 반환, ×1은 본전 반환입니다. (×1은 손익 0)' },
      { b: '아깝다! 니어미스', d: '꽝 칸에 멈췄는데 바로 옆 칸이 고배당이면 니어미스 연출이 터집니다.' },
      { b: '최근 8판 기록', d: '최근 8번의 스핀 결과가 휠 아래 알약(pill)으로 쌓여 흐름을 보여줍니다.' },
    ],
    hint: '위험도를 고르고 베팅 후 SPIN! 틱… 틱… 멈춘 칸의 배당 ×만큼 즉시 지급!',
  },
  'hi-lo': {
    en: 'HI-LO RUSH',
    kr: '하이로우 러시',
    accent: '#ffb057',
    goal: '공개 카드를 보고 다음 카드가 높을지/낮을지/같을지 베팅 — 맞히면 즉시 배당금!',
    steps: [
      { t: '베팅 금액 선택', d: '100 · 500 · 1,000 · 5,000 · 올인 · ×2 · ½ 버튼으로 이번 판 베팅액을 정합니다.' },
      { t: '공개 카드 확인', d: 'A(1)~K(13) 중 한 장이 열려 있어요. 다음 카드가 더 높을지(HIGH), 낮을지(LOW), 같을지(SAME) 고르세요.' },
      { t: '공정 배당 확인', d: '남은 덱의 실제 확률로 계산된 배당 배수(×)가 버튼마다 표시됩니다. 버튼을 누르면 바로 뒤집고 정산!' },
      { t: '승리금 즉시 지급', d: '맞히면 베팅 × 배당이 즉시 칩으로 들어오고, 틀리면 베팅액만 잃어요. 판정에 쓴 카드가 새로운 공개 카드가 됩니다.' },
    ],
    specials: [
      { b: 'SAME 보너스', d: '같은 숫자가 나오면 확률이 낮은 만큼 배당이 큽니다 (예: ×11.8).' },
      { b: '연승 스트릭', d: '연속 정답이 이어지면 승리 스트릭이 올라가고, 기록 스트립에 최근 8판이 쌓입니다.' },
      { b: '덱 소진', d: '덱이 떨어지면 자동으로 새 덱을 셔플해 계속 진행됩니다.' },
    ],
    hint: '배당 배수와 확률 %를 보고 HIGH / LOW / SAME! 맞히면 바로 칩이 들어옵니다.',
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
    goal: '3D 1인칭 테이블에서 원작 룰 그대로 3라운드를 돌파하고 더블 오어 낫싱 — 정산하거나 ×2 세트에 도전!',
    steps: [
      { t: '서약서 서명 → 테이블 입장', d: '테이블 등급(일반 · VIP 50K · HIGH ROLLER 200K) · 판돈 · 난이도(쉬움/보통/어려움/하드코어) · 템포를 고르고 서명하면 3D 테이블로 입장합니다. 난이도마다 베팅 상한이 있습니다 — 쉬움 500 · 보통 1,000 · 어려움 VIP 50K · 하드코어 HIGH ROLLER 200K.' },
      { t: 'ROUND 1 · 웜업 (HP 2 vs 2)', d: '도구 없이 시작합니다. 탄창은 1L/2B → 3L/2B → 3L/2B → 3L/3B → 5L/2B(반복). 매 탄창은 플레이어가 먼저 쏩니다. 자신에게 공탄이면 추가 턴! R1·R2에서 쓰러지면 의사가 되살려 그 라운드를 다시 도전합니다.' },
      { t: 'ROUND 2 · 보급 상자 (HP 4 vs 4)', d: '재장전마다 기본 5종(돋보기 · 음료 캔 · 구급함 · 쇠톱 · 수갑) 중 도구 2개씩(최대 8칸). 칸이 가득 차면 새 도구는 받지 못합니다. 탄창은 1L/1B → 2L/2B → 3L/2B → 3L/3B → 5L/2B(반복).' },
      { t: 'ROUND 3 · 파이널 (HP 6 = 정상 4 + 흐릿 2)', d: '탄창마다 도구 4개. HP가 2 이하가 되는 타격을 받으면 제세동기 전선이 잘려 HP가 1로 고정됩니다 — 이후 회복 불가, 다음 타격은 즉사. 이 라운드에서 쓰러지면 진짜 패배입니다.' },
      { t: 'DOUBLE OR NOTHING', d: 'ROUND 3 클리어 후 [×2 계속 도전] 또는 [지금 정산하기]. 도전하면 3스테이지 세트가 새로 시작됩니다 — 스테이지마다 HP 2~4 랜덤 · 도구 2~5개 · 9종 풀 · 랜덤 탄창. STAGE 3의 도구는 다음 세트로 승계되며, 쓰러지면 상금 전액 소멸!' },
    ],
    specials: [
      { b: '직접 3D 클릭', d: '샷건을 클릭해 대상을 지목하고, 테이블 위 3D 도구를 직접 클릭/탭해 사용하세요. 마우스를 올리면 하단에 픽셀 툴팁이 뜹니다.' },
      { b: '스토리 도구 5종 (최대 8칸)', d: '돋보기(현재 탄 확인 · 재사용 가능) · 음료 캔(현재 탄 배출 · 쇠톱 유지) · 구급함(+1 HP · 만HP·전선 절단 후에도 사용 가능) · 쇠톱(다음 사격 ×2 · 중첩 불가) · 수갑(상대 턴 1회 스킵).' },
      { b: 'DOUBLE OR NOTHING 전용 4종', d: '반전기(현재 약실 1발 실탄↔공탄) · 예언폰(현재 약실을 제외한 다음 탄 1발 예언 · 1발 남으면 빈손) · 스틸칩(사용 즉시 소모 · 10초 안에 상대 도구 1개를 훔쳐 즉시 사용) · 유효기간 지난 약(50% +2 HP / 50% −1 HP).' },
      { b: '수갑 3원칙', d: '① 공탄 자해 추가 턴은 수갑 스킵을 소모하지 않음 ② 한 번 스킵된 상대는 실제 턴을 치기 전까지 다시 수갑을 걸 수 없음 ③ 새 탄창을 장전하면 수갑은 전부 해제.' },
      { b: '원작 모드 (설정)', d: '기본 ON — 원작처럼 남은 LIVE/BLANK 수와 탄피 카운터를 숨기고 R3 탄 수는 알려 주지 않습니다. 설정에서 OFF로 바꾸면 편의 잔탄 카운터가 표시됩니다.' },
      { b: '2~4인 멀티 서바이벌', d: '2인은 정사각형 테이블, 3~4인은 원형 턴테이블! 마지막 생존자가 판돈을 독식하고, 전원 동의 시 ×2 계속 도전이 시작됩니다. 멀티는 재머 · 리모트 도구를 쓰며 약은 등장하지 않습니다.' },
      { b: '판돈 · 난이도별 베팅 상한', d: '일반 테이블 판돈 100/250/500/1,000 CHIPS(+ VIP 50,000 · HIGH ROLLER 200,000). 난이도가 낮으면 상한이 잠깁니다: 쉬움 500 · 보통 1,000 · 어려움 VIP 50K · 하드코어 HIGH ROLLER 200K. 난이도를 낮추면 선택 판돈은 상한 이하로 자동 조정됩니다.' },
    ],
    hint: '샷건을 클릭해 조준, 3D 도구를 직접 탭해 사용! 매 탄창 플레이어 선공 · R3 전선 절단 주의 · R3 클리어 후 ×2 세트 도전 또는 정산!',
  },
  'russian-roulette': {
    en: 'RUSSIAN ROULETTE',
    kr: '러시안 룰렛',
    accent: '#f2c46d',
    goal: '테이블을 돌아가며 방아쇠를 당긴다 — 마지막까지 살아남은 1명이 판돈 독식!',
    steps: [
      { t: '참가자 & 판돈', d: '나 + AI 1~3명(총 2~4인). 모든 참가자가 판돈(안티)을 걸고 팟을 만듭니다.' },
      { t: '실린더 6칸 · LIVE 1발', d: '6연발 황동 실린더에 실탄 1발이 무작위로 장전됩니다. 내 차례가 되면 방아쇠를 당기거나, 1회 한정으로 실린더를 다시 돌릴 수 있어요.' },
      { t: 'BLANK — 철컥!', d: '빈칸이면 생존! 남은 칸이 줄며 확률이 1/6 → 1/5 → 1/4 → 1/3 → 1/2로 치솟고, 실린더가 다음 생존자에게 넘어갑니다.' },
      { t: 'LIVE — 탕!', d: '실탄이 나오면 그 참가자는 탈락! 살아남은 인원이 2명 이상이면 실린더를 새로 장전해 계속 진행합니다.' },
    ],
    specials: [
      { b: '실린더 다시 돌리기', d: '한 턴에 1번만 가능한 도박 — 남은 칸 확률을 초기화(1/6)하고 다시 돌립니다. 이미 안전하다고 느낄 때는 아끼세요.' },
      { b: '확률 표시', d: '남은 칸과 현재 실탄 확률(예: 1/4)이 실린더 옆에 항상 표시됩니다.' },
      { b: '최후의 생존자', d: '마지막까지 살아남은 1명이 팟 전액을 가져갑니다. (최대 4인 서바이벌)' },
    ],
    hint: '내 차례엔 방아쇠를 당기거나 1회 한정 [실린더 다시 돌리기]! 마지막 생존자가 팟을 독식!',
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
      <div class="rules-whatsnew">
        <button type="button" class="btn btn-ghost btn-sm" id="rulesWhatsNewLink">v2.2 업데이트 내역 보기</button>
      </div>
      <div class="rules-credits">
        <button type="button" class="rules-credit-link" id="rulesCreditLink">3D 에셋 · 효과음 크레딧 (CC BY 4.0 / CC0)</button>
        <span>사용된 모든 3D 모델·사운드의 출처와 라이선스 표기</span>
      </div>
    </div>`;
  openModal({
    title: `<span class="modal-en">${esc(r.en)}</span> <span class="modal-kr">${esc(r.kr)}</span>`,
    sub: 'HOW TO PLAY · 게임 방법',
    html,
    panelCls: `modal-rules modal-${key}`,
    actions: [{ label: '이해했어요! 시작하기', cls: 'btn-gold', onClick() {} }],
  });
  const cl = document.getElementById('rulesCreditLink');
  if (cl) cl.onclick = () => { closeModal(); try { window.dispatchEvent(new CustomEvent('bluff:open-credits')); } catch (_) {} };
  const wl = document.getElementById('rulesWhatsNewLink');
  if (wl) wl.onclick = () => { closeModal(); try { window.dispatchEvent(new CustomEvent('bluff:open-whatsnew')); } catch (_) {} };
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

let toastEl = null;
let toastTimer = null;
let toastOutTimer = null;
// Single crisp toast slot — never stacks duplicates.
export function toast(msg, kind = '', ms = 2200) {
  const root = document.getElementById('toastRoot');
  if (!root) return;
  if (toastTimer) clearTimeout(toastTimer);
  if (toastOutTimer) clearTimeout(toastOutTimer);
  if (toastEl && toastEl.isConnected) toastEl.remove();
  while (root.firstChild) root.firstChild.remove();
  const el = document.createElement('div');
  el.className = 'toast ' + kind;
  el.textContent = msg;
  root.appendChild(el);
  toastEl = el;
  toastTimer = setTimeout(() => {
    toastTimer = null;
    el.classList.add('out');
    toastOutTimer = setTimeout(() => {
      if (el.isConnected) el.remove();
      if (toastEl === el) toastEl = null;
      toastOutTimer = null;
    }, 320);
  }, ms);
}
