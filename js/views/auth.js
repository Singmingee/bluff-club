// BLUFF CLUB — VIP login / sign-up / account modals

import { icon } from '../core/icons.js';
import { esc, fmt, signed } from '../core/util.js';
import { openModal, toast } from '../core/ui.js';

export function openAuthModal(ctx, opts = {}) {
  const { state, audio, fx } = ctx;
  let mode = opts.mode === 'signup' ? 'signup' : 'login';
  let busy = false;

  const html = `
    <div class="auth-vip">
      <div class="auth-tabs" role="tablist">
        <button type="button" class="auth-tab ${mode === 'login' ? 'active' : ''}" data-tab="login" role="tab">로그인</button>
        <button type="button" class="auth-tab ${mode === 'signup' ? 'active' : ''}" data-tab="signup" role="tab">회원가입</button>
      </div>
      <form class="auth-form" id="authForm" novalidate autocomplete="off">
        <label class="field-label" for="authUser">닉네임 (아이디)</label>
        <div class="field-ico">
          <span class="field-ic">${icon('user', 16)}</span>
          <input class="field-input" id="authUser" name="username" maxlength="16" placeholder="2~16자 · 한글/영문/숫자" autocomplete="username" spellcheck="false" autofocus>
        </div>
        <label class="field-label" for="authPin">비밀번호 (PIN)</label>
        <div class="field-ico">
          <span class="field-ic">${icon('lock', 16)}</span>
          <input class="field-input" id="authPin" name="pin" type="password" maxlength="32" placeholder="4자리 이상" autocomplete="current-password">
        </div>
        <p class="auth-err" id="authErr" role="alert" hidden></p>
        <p class="auth-note">${icon('shield', 13)} 비밀번호는 이 기기에 <b>SHA-256 해시</b>로만 저장되고, 원문은 어디에도 보관하지 않아요. 로그인 상태는 자동 유지됩니다.</p>
        <button class="btn btn-gold btn-block btn-lg" type="submit" id="authSubmit">로그인</button>
      </form>
      <div class="auth-or"><span>or</span></div>
      <button class="btn btn-ghost btn-block" type="button" id="authGuest">${icon('user', 15)} 게스트로 계속하기 <small>· 기록은 이 브라우저에만</small></button>
      <p class="auth-foot">${icon('crown', 12)} <b>Singmingee</b> 계정은 운영자(ADMIN)로 자동 인식됩니다.</p>
    </div>`;

  const modal = openModal({
    title: 'VIP ACCESS <span class="modal-kr">로그인 / 회원가입</span>',
    sub: '계정별로 칩·전적·연승이 저장되고, 다시 열어도 자동 로그인!',
    html,
    panelCls: 'modal-auth',
    dismissible: true,
  });
  if (!modal) return;
  const back = modal.back;
  const $b = (s) => back.querySelector(s);
  const q = (s) => back.querySelector(s);

  const tabs = back.querySelectorAll('.auth-tab');
  const form = q('#authForm');
  const userInp = q('#authUser');
  const pinInp = q('#authPin');
  const errEl = q('#authErr');
  const submitBtn = q('#authSubmit');

  function setMode(next) {
    mode = next;
    tabs.forEach((t) => t.classList.toggle('active', t.getAttribute('data-tab') === mode));
    submitBtn.textContent = mode === 'signup' ? '회원가입 하고 시작하기' : '로그인';
    pinInp.setAttribute('autocomplete', mode === 'signup' ? 'new-password' : 'current-password');
    pinInp.placeholder = mode === 'signup' ? '4자리 이상 (PIN)' : '비밀번호 (PIN)';
    errEl.hidden = true;
    errEl.textContent = '';
  }
  setMode(mode);

  tabs.forEach((t) =>
    t.addEventListener('click', () => {
      audio.click();
      setMode(t.getAttribute('data-tab'));
    })
  );

  function showErr(msg) {
    errEl.textContent = msg;
    errEl.hidden = false;
    const m = q('.modal');
    if (m) {
      m.classList.remove('auth-shake');
      void m.offsetWidth;
      m.classList.add('auth-shake');
    }
    audio.error();
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (busy) return;
    const username = userInp.value.trim();
    const pin = pinInp.value;
    if (!username) return showErr('닉네임을 입력해 주세요.');
    if (!pin) return showErr('비밀번호(PIN)를 입력해 주세요.');
    busy = true;
    submitBtn.disabled = true;
    const prevLabel = submitBtn.textContent;
    submitBtn.textContent = '확인 중…';
    try {
      const r = mode === 'signup' ? await state.signup(username, pin) : await state.login(username, pin);
      if (!r.ok) {
        busy = false;
        submitBtn.disabled = false;
        submitBtn.textContent = prevLabel;
        showErr(r.error || '문제가 발생했습니다.');
        return;
      }
      modal.close(true);
      audio.win();
      fx.coinsFrom(fx.w / 2, fx.h * 0.55, '#chipPill', 14);
      if (state.isAdmin) toast(`운영자 계정 ${r.username} 로그인 — ADMIN 권한 활성화`, 'gold', 2600);
      else toast(`${mode === 'signup' ? '가입 완료! ' : ''}환영합니다, ${r.username}님!`, 'gold');
      ctx.go('#/lobby');
    } catch (err) {
      busy = false;
      submitBtn.disabled = false;
      submitBtn.textContent = prevLabel;
      showErr('오류가 발생했습니다. 다시 시도해 주세요.');
    }
  });

  q('#authGuest').addEventListener('click', () => {
    audio.click();
    state.continueAsGuest();
    modal.close(true);
    toast('게스트 모드로 계속합니다.');
    ctx.go('#/lobby');
  });
}

export function openAccountModal(ctx) {
  const { state, audio, fx } = ctx;
  const me = state.lbMe;
  const initial = (state.username || state.nickname || '?').slice(0, 1).toUpperCase();
  const html = `
    <div class="acct-card ${state.isAdmin ? 'admin' : ''}">
      <div class="acct-avatar">${esc(initial)}</div>
      <div class="acct-info">
        <div class="acct-name">${esc(state.username || '')} ${state.isAdmin ? `<span class="admin-flag">${icon('crown', 11)} ADMIN</span>` : `<span class="lb-tag you">VIP</span>`}</div>
        <div class="acct-sub">보유 칩 <b class="tabular gold">${fmt(state.chips)}</b> · 최고 <b class="tabular">${fmt(state.bestChips)}</b></div>
      </div>
    </div>
    <div class="acct-stats">
      <div class="acct-stat"><span>누적 손익</span><b class="tabular ${me.net >= 0 ? 'pos' : 'neg'}">${signed(me.net)}</b></div>
      <div class="acct-stat"><span>우승</span><b class="tabular">${me.wins}회</b></div>
      <div class="acct-stat"><span>플레이</span><b class="tabular">${me.played}판</b></div>
      <div class="acct-stat"><span>최고 연승</span><b class="tabular">${state.bestStreak}</b></div>
    </div>
    ${state.isAdmin ? `<p class="acct-admin-note">${icon('shield', 13)} 운영자 권한이 활성화되어 로비에 <b>OPERATOR PANEL</b>이 표시됩니다.</p>` : `<p class="acct-admin-note subtle">${icon('lock', 12)} 로그인 상태는 이 브라우저에 저장되어, 다시 열어도 자동 로그인됩니다.</p>`}
    <div class="acct-actions">
      <button class="btn btn-ghost" type="button" id="acctSwitch">${icon('user', 14)} 다른 계정으로 로그인</button>
      <button class="btn btn-crimson" type="button" id="acctLogout">${icon('logout', 14)} 로그아웃</button>
    </div>`;

  const modal = openModal({
    title: 'MY VIP ACCOUNT <span class="modal-kr">내 계정</span>',
    html,
    panelCls: 'modal-acct',
    dismissible: true,
  });
  if (!modal) return;
  const back = modal.back;

  back.querySelector('#acctLogout').addEventListener('click', () => {
    audio.click();
    state.logout();
    modal.close(true);
    toast('로그아웃했습니다. 게스트 모드로 전환됩니다.');
    ctx.go('#/lobby');
  });
  back.querySelector('#acctSwitch').addEventListener('click', () => {
    audio.click();
    modal.close(true);
    openAuthModal(ctx, { mode: 'login' });
  });
}
