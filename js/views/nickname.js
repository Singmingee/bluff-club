// BLUFF CLUB — display nickname editor modal (header pill / lobby profile chip / account modal).

import { icon } from '../core/icons.js?v=3.4.1';
import { esc } from '../core/util.js?v=3.4.1';
import { openModal, toast } from '../core/ui.js?v=3.4.1';
import { validateNickname, cleanNickname, NICKNAME_MAX } from '../core/storage.js?v=3.4.1';
import { Net } from '../multi/net.js?v=3.4.1';

export const NICK_SUGGESTIONS = ['카드왕', '럭키가이', '블러퍼', '하이롤러', '올인장인', '스페이드'];

const NICK_ADJ = ['검은', '황금', '붉은', '느긋한', '냉정한', '행운의', '새벽의', '비밀의'];
const NICK_NOUN = ['스페이드', '다이아', '조커', '블러퍼', '카드왕', '하이롤러', '딜러킬러', '승부사'];

export function randomNickname() {
  for (let i = 0; i < 12; i++) {
    const a = NICK_ADJ[Math.floor(Math.random() * NICK_ADJ.length)];
    const b = NICK_NOUN[Math.floor(Math.random() * NICK_NOUN.length)];
    const n = (a + b).slice(0, NICKNAME_MAX);
    if (!validateNickname(n)) return n;
  }
  return '플레이어' + String(10 + Math.floor(Math.random() * 90));
}

export function openNicknameModal(ctx, opts = {}) {
  const { state, audio } = ctx;
  if (!state) return null;
  const initial = cleanNickname(state.nickname || '');
  const ti = state.titleInfo();
  const suggestions = NICK_SUGGESTIONS.slice(0, 5);

  const html = `
    <div class="nick-edit">
      <div class="nick-preview">
        <span class="nick-avatar ring-${ti.id}" id="nickPreviewAv">${esc(String(initial || '?').slice(0, 1).toUpperCase())}</span>
        <div class="nick-preview-txt">
          <small class="en">DISPLAY NICKNAME · 표시 닉네임</small>
          <b id="nickPreviewName">${esc(initial)}</b>
          <span class="title-chip title-${ti.id} sm">${esc(ti.text)}</span>
        </div>
      </div>
      <div class="nick-field-head">
        <label class="field-label" for="nickInput">닉네임 입력 <span class="nick-rule">2~12자 · 한글/영문/숫자</span></label>
        <span class="nick-count tabular" id="nickCount">${[...initial].length}/${NICKNAME_MAX}</span>
      </div>
      <div class="field-ico">
        <span class="field-ic">${icon('edit', 15)}</span>
        <input class="field-input" id="nickInput" data-autofocus maxlength="${NICKNAME_MAX}" value="${esc(initial)}" placeholder="2~12자 · 한글/영문/숫자" autocomplete="off" spellcheck="false">
      </div>
      <p class="nick-err" id="nickErr" role="alert" hidden></p>
      <div class="nick-suggest-row">
        <span class="nick-suggest-label">추천 닉네임 · 눌러서 바로 입력</span>
        <div class="nick-suggest-chips" id="nickSuggest">
          ${suggestions.map((n) => `<button type="button" class="nick-suggest" data-nick-pick="${esc(n)}">${esc(n)}</button>`).join('')}
          <button type="button" class="nick-suggest rand" id="nickRandom">${icon('dice', 12)} 랜덤</button>
        </div>
      </div>
      <p class="nick-foot">${icon('shield', 12)} 바꾼 닉네임은 헤더 · 로비 · 랭킹 · 최근 기록 · 멀티 방 좌석에 바로 반영되고 계정에 저장돼요.</p>
    </div>`;

  const modal = openModal({
    title: 'NICKNAME <span class="modal-kr">닉네임 변경</span>',
    sub: '랭킹과 기록, 멀티 방에 표시되는 이름입니다.',
    html,
    panelCls: 'modal-nick',
    dismissible: true,
    actions: [
      { label: '취소', cls: 'btn-ghost' },
      {
        label: '저장',
        cls: 'btn-gold',
        id: 'nickSave',
        onClick(close, back) {
          const inp = back.querySelector('#nickInput');
          const errEl = back.querySelector('#nickErr');
          const val = inp ? inp.value : '';
          const err = validateNickname(val);
          if (err) {
            if (errEl) {
              errEl.textContent = err;
              errEl.hidden = false;
            }
            const m = back.querySelector('.modal');
            if (m) {
              m.classList.remove('auth-shake');
              void m.offsetWidth;
              m.classList.add('auth-shake');
            }
            audio.error();
            if (inp) inp.focus();
            return false;
          }
          const res = state.setNickname(val);
          if (!res.ok) {
            if (errEl) {
              errEl.textContent = res.error || '닉네임을 저장하지 못했어요.';
              errEl.hidden = false;
            }
            audio.error();
            return false;
          }
          // Live-reflect in multiplayer room seats if we're currently in a room.
          try {
            Net.updateMyName(res.nickname);
          } catch (_) {}
          audio.chip();
          toast(`닉네임 저장: ${res.nickname}`, 'gold');
          return undefined;
        },
      },
    ],
  });
  if (!modal) return null;
  const back = modal.back;
  const inp = back.querySelector('#nickInput');
  const errEl = back.querySelector('#nickErr');
  const cntEl = back.querySelector('#nickCount');
  const pvName = back.querySelector('#nickPreviewName');
  const pvAv = back.querySelector('#nickPreviewAv');

  function refresh(showErr = false) {
    const val = inp.value;
    const len = [...val.trim()].length;
    if (cntEl) {
      cntEl.textContent = `${Math.min(len, NICKNAME_MAX)}/${NICKNAME_MAX}`;
      cntEl.classList.toggle('over', len > NICKNAME_MAX);
    }
    const trimmed = val.trim();
    const err = trimmed ? validateNickname(val) : null;
    if (pvName) pvName.textContent = trimmed || '—';
    if (pvAv) pvAv.textContent = String(trimmed || '?').slice(0, 1).toUpperCase();
    if (errEl) {
      if (err && (showErr || trimmed.length >= 1)) {
        errEl.textContent = err;
        errEl.hidden = false;
      } else if (!err || !trimmed) {
        errEl.hidden = true;
      }
    }
    return err;
  }

  inp.addEventListener('input', () => refresh(false));
  inp.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const btn = back.querySelector('#nickSave');
      if (btn) btn.click();
    }
  });
  back.addEventListener('click', (e) => {
    const pick = e.target.closest('[data-nick-pick]');
    if (pick) {
      audio.click();
      inp.value = pick.getAttribute('data-nick-pick');
      refresh(true);
      return;
    }
    if (e.target.closest('#nickRandom')) {
      audio.click();
      inp.value = randomNickname();
      refresh(true);
    }
  });
  setTimeout(() => {
    try {
      inp.focus({ preventScroll: true });
      inp.select();
    } catch (_) {}
  }, 40);
  return modal;
}
