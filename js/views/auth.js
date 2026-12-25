// BLUFF CLUB — VIP login / sign-up / guest modals + account modal
// Sign-up / Login / Guest all accept a display nickname (2~12자 · 한글/영문/숫자 · trim/guard).

import { icon } from '../core/icons.js?v=3.5.2';
import { esc, fmt, signed } from '../core/util.js?v=3.5.2';
import { openModal, toast } from '../core/ui.js?v=3.5.2';
import { Storage, validateNickname, cleanNickname, NICKNAME_MAX } from '../core/storage.js?v=3.5.2';
import { NICK_SUGGESTIONS, randomNickname, openNicknameModal } from './nickname.js?v=3.5.2';
import { createRecoveryCode, restoreAccountByCode } from '../core/social.js?v=3.5.2';

function autoNickFromUser(username) {
  return String(username || '').replace(/[^가-힣a-zA-Z0-9]/g, '').slice(0, NICKNAME_MAX);
}

export function openAuthModal(ctx, opts = {}) {
  const { state, audio, fx } = ctx;
  const gate = !!opts.gate; // v2.7 #33474/#33485: 전체화면 닫기 불가 로그인/회원가입 게이트
  let mode = opts.mode === 'signup' ? 'signup' : 'login';
  let busy = false;
  let nickTouched = false;

  const presets = NICK_SUGGESTIONS.slice(0, 4);

  const html = `
    <div class="auth-vip">
      <div class="auth-tabs" role="tablist">
        <button type="button" class="auth-tab ${mode === 'login' ? 'active' : ''}" data-tab="login" role="tab">로그인</button>
        <button type="button" class="auth-tab ${mode === 'signup' ? 'active' : ''}" data-tab="signup" role="tab">회원가입</button>
      </div>
      <form class="auth-form" id="authForm" novalidate autocomplete="off">
        <label class="field-label" for="authUser">아이디 (로그인 ID)</label>
        <div class="field-ico">
          <span class="field-ic">${icon('user', 16)}</span>
          <input class="field-input" id="authUser" name="username" maxlength="16" placeholder="2~16자 · 한글/영문/숫자/_/." autocomplete="username" spellcheck="false" autofocus>
        </div>
        <label class="field-label" for="authPin">비밀번호 (PIN)</label>
        <div class="field-ico">
          <span class="field-ic">${icon('lock', 16)}</span>
          <input class="field-input" id="authPin" name="pin" type="password" maxlength="32" placeholder="4자리 이상" autocomplete="current-password">
        </div>

        <div class="auth-nick" id="authNickBlock">
          <div class="auth-nick-head">
            <label class="field-label" for="authNick" id="authNickLabel">표시 닉네임 <span class="auth-nick-req" id="authNickReq">필수</span></label>
            <span class="auth-nick-count tabular" id="authNickCount">0/${NICKNAME_MAX}</span>
          </div>
          <div class="field-ico">
            <span class="field-ic">${icon('edit', 15)}</span>
            <input class="field-input" id="authNick" name="nickname" maxlength="${NICKNAME_MAX}" placeholder="2~12자 · 한글/영문/숫자" autocomplete="off" spellcheck="false">
          </div>
          <div class="auth-nick-chips" id="authNickChips">
            ${presets.map((n) => `<button type="button" class="nick-suggest" data-nick-pick="${esc(n)}">${esc(n)}</button>`).join('')}
            <button type="button" class="nick-suggest rand" id="authNickRandom">${icon('dice', 12)} 랜덤</button>
          </div>
          <p class="auth-nick-hint" id="authNickHint"></p>
        </div>

        <p class="auth-err" id="authErr" role="alert" hidden></p>
        <p class="auth-note">${icon('shield', 13)} 비밀번호는 <b>SHA-256 해시</b>로만 저장돼요. 다른 기기에서도 같은 아이디·비밀번호로 로그인됩니다.</p>
        <button class="btn btn-gold btn-block btn-lg" type="submit" id="authSubmit">로그인</button>
      </form>
      <p class="auth-account-only">${icon('shield', 12)} v2.3 — 게스트 로그인은 종료되었습니다. 랭킹 · 친구 · 코드 · 실시간 접속자 · 칩 저장이 모두 이 계정에 영구 저장됩니다.</p>
      <button class="auth-recover-link" type="button" id="authRecoverToggle">${icon('shield', 12)} 다른 기기로 옮겼나요? 계정 복구 코드로 로그인</button>
      <div class="auth-recover" id="authRecoverBlock" hidden>
        <label class="field-label" for="authRecoverCode">계정 복구 코드</label>
        <div class="field-ico">
          <span class="field-ic">${icon('shield', 15)}</span>
          <input class="field-input en tabular" id="authRecoverCode" maxlength="20" placeholder="BC-XXXX-XXXX-XXXX" autocomplete="off" spellcheck="false">
        </div>
        <label class="field-label" for="authRecoverPin">새 비밀번호 (PIN) · 이 기기에서 사용할 PIN</label>
        <div class="field-ico">
          <span class="field-ic">${icon('lock', 15)}</span>
          <input class="field-input" id="authRecoverPin" type="password" maxlength="32" placeholder="4자리 이상">
        </div>
        <button class="btn btn-gold btn-block" type="button" id="authRecoverGo">${icon('check', 14)} 이 계정 복구하기</button>
      </div>
    </div>`;

  const modal = openModal({
    title: 'VIP ACCESS <span class="modal-kr">로그인 / 회원가입</span>',
    sub: '계정별로 칩·전적·연승이 저장되고, 다시 열어도 자동 로그인!',
    html,
    panelCls: 'modal-auth' + (gate ? ' auth-gate' : ''),
    dismissible: !gate,
  });
  if (!modal) return;
  const back = modal.back;
  const q = (s) => back.querySelector(s);

  const tabs = back.querySelectorAll('.auth-tab');
  const form = q('#authForm');
  const userInp = q('#authUser');
  const pinInp = q('#authPin');
  const nickInp = q('#authNick');
  const nickCount = q('#authNickCount');
  const nickReq = q('#authNickReq');
  const nickLabel = q('#authNickLabel');
  const nickHint = q('#authNickHint');
  const errEl = q('#authErr');
  const submitBtn = q('#authSubmit');

  function setNickValue(v, { touched = false } = {}) {
    nickInp.value = v;
    if (touched) nickTouched = true;
    updateNickUI();
  }

  function updateNickUI() {
    const raw = nickInp.value;
    const trimmed = raw.trim();
    const len = [...trimmed].length;
    if (nickCount) {
      nickCount.textContent = `${Math.min(len, NICKNAME_MAX)}/${NICKNAME_MAX}`;
      nickCount.classList.toggle('over', len > NICKNAME_MAX);
    }
    const err = trimmed ? validateNickname(raw) : null;
    if (nickHint) {
      if (err) {
        nickHint.textContent = err;
        nickHint.classList.add('invalid');
      } else {
        nickHint.classList.remove('invalid');
        nickHint.textContent =
          mode === 'signup'
            ? '랭킹 · 게임 · 멀티 방에서 이 이름으로 표시돼요. (2~12자)'
            : '로그인 후 이 닉네임으로 변경 · 비워두면 저장된 닉네임 그대로!';
      }
    }
  }

  function prefillNickFromContext() {
    if (nickTouched) return;
    if (mode === 'signup') {
      const auto = autoNickFromUser(userInp.value);
      setNickValue(auto, { touched: false });
    } else {
      const acc = userInp.value.trim() ? Storage.getAccount(userInp.value) : null;
      const saved = acc && acc.profile && acc.profile.nickname ? acc.profile.nickname : '';
      setNickValue(saved, { touched: false });
    }
  }

  function setMode(next) {
    mode = next;
    tabs.forEach((t) => t.classList.toggle('active', t.getAttribute('data-tab') === mode));
    submitBtn.textContent = mode === 'signup' ? '회원가입 하고 시작하기' : '로그인';
    pinInp.setAttribute('autocomplete', mode === 'signup' ? 'new-password' : 'current-password');
    pinInp.placeholder = mode === 'signup' ? '4자리 이상 (PIN)' : '비밀번호 (PIN)';
    if (nickLabel) {
      nickLabel.innerHTML = mode === 'signup' ? '표시 닉네임 <span class="auth-nick-req" id="authNickReq">필수</span>' : '표시 닉네임 <span class="auth-nick-req opt" id="authNickReq">변경 · 선택</span>';
    }
    if (nickReq) nickReq.classList.toggle('opt', mode !== 'signup');
    errEl.hidden = true;
    errEl.textContent = '';
    prefillNickFromContext();
    updateNickUI();
  }
  setMode(mode);
  updateNickUI();

  tabs.forEach((t) =>
    t.addEventListener('click', () => {
      audio.click();
      setMode(t.getAttribute('data-tab'));
    })
  );

  userInp.addEventListener('input', () => {
    if (nickTouched) return;
    prefillNickFromContext();
  });
  nickInp.addEventListener('input', () => {
    nickTouched = true;
    updateNickUI();
  });

  back.addEventListener('click', (e) => {
    const pick = e.target.closest('[data-nick-pick]');
    if (pick) {
      audio.click();
      setNickValue(pick.getAttribute('data-nick-pick'), { touched: true });
      return;
    }
    if (e.target.closest('#authNickRandom')) {
      audio.click();
      setNickValue(randomNickname(), { touched: true });
    }
  });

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
    const nickRaw = nickInp.value.trim();
    if (!username) return showErr('아이디를 입력해 주세요.');
    if (!pin) return showErr('비밀번호(PIN)를 입력해 주세요.');
    if (mode === 'signup') {
      if (!nickRaw) return showErr('표시 닉네임을 입력해 주세요.');
      const errN = validateNickname(nickRaw);
      if (errN) {
        updateNickUI();
        return showErr(errN);
      }
    } else if (nickRaw) {
      const errN = validateNickname(nickRaw);
      if (errN) {
        updateNickUI();
        return showErr(errN);
      }
    }
    busy = true;
    submitBtn.disabled = true;
    const prevLabel = submitBtn.textContent;
    submitBtn.textContent = '확인 중…';
    try {
      const r = mode === 'signup' ? await state.signup(username, pin, nickRaw) : await state.login(username, pin, nickRaw || undefined);
      if (!r.ok) {
        busy = false;
        submitBtn.disabled = false;
        submitBtn.textContent = prevLabel;
        showErr(r.error || '문제가 발생했습니다.');
        return;
      }
      modal.close(true);
      audio.win();
      if (gate && typeof opts.onAuthed === 'function') { try { opts.onAuthed(); } catch (_) {} }
      fx.coinsFrom(fx.w / 2, fx.h * 0.55, '#chipPill', 12);
      if (state.isAdmin) toast(`관리자 계정 ${r.username} 로그인 — ADMIN 권한 활성화`, 'gold', 2600);
      else toast(`${mode === 'signup' ? '가입 완료! ' : ''}환영합니다, ${state.nickname}님!`, 'gold');
      ctx.go('#/lobby');
    } catch (err) {
      busy = false;
      submitBtn.disabled = false;
      submitBtn.textContent = prevLabel;
      showErr('오류가 발생했습니다. 다시 시도해 주세요.');
    }
  });

  // v2.2 account recovery code (#28459) — restore the cloud account on a new browser with a fresh PIN
  const recToggle = q('#authRecoverToggle');
  if (recToggle) {
    recToggle.addEventListener('click', () => {
      audio.click();
      const blk = q('#authRecoverBlock');
      if (blk) blk.hidden = !blk.hidden;
    });
  }
  const recGo = q('#authRecoverGo');
  if (recGo) {
    recGo.addEventListener('click', async () => {
      if (busy) return;
      const code = String((q('#authRecoverCode') || {}).value || '').trim();
      const pin = String((q('#authRecoverPin') || {}).value || '');
      if (!code) return showErr('복구 코드를 입력해 주세요.');
      if (pin.length < 4) return showErr('새 PIN을 4자리 이상으로 정해 주세요.');
      busy = true;
      recGo.disabled = true;
      recGo.textContent = '복구 중…';
      const r = await restoreAccountByCode(code, pin);
      busy = false;
      recGo.disabled = false;
      recGo.textContent = '이 계정 복구하기';
      if (!r.ok) return showErr(r.error || '계정 복구에 실패했어요.');
      try { state.save(); state._switch(r.identity); } catch (_) {}
      modal.close(true);
      audio.win();
      if (gate && typeof opts.onAuthed === 'function') { try { opts.onAuthed(); } catch (_) {} }
      toast(`계정 복구 완료 — ${r.nickname}님, 환영합니다!`, 'gold', 2600);
      ctx.go('#/lobby');
    });
  }

  // Prefill for the initially active tab once username is known (none yet) — keep hints fresh.
  updateNickUI();
}

export function openAccountModal(ctx) {
  const { state, audio, fx } = ctx;
  const me = state.lbMe;
  const initial = (state.username || state.nickname || '?').slice(0, 1).toUpperCase();
  // v3.5 (#38965): 다크 골드 전적 리포트 — 누적 승/패/승률 · 최고 연승 · 샷건 명중/자공탄 성공률 · 도구 TOP 3 · 잭팟 777 통계
  const rep = state.statsReport();
  const TOOL_KR = { magnifier: '돋보기', drink: '음료 캔', cuffs: '수갑 · 재머', saw: '쇠톱', charge: '구급함', invert: '반전기', phone: '예언폰', steal: '스틸칩', pill: '유효기간 지난 약', remote: '리모트' };
  const TOOL_EN = { magnifier: 'MAGNIFIER', drink: 'DRINK CAN', cuffs: 'CUFFS · JAMMER', saw: 'HANDSAW', charge: 'MEDKIT', invert: 'INVERTER', phone: 'ORACLE PHONE', steal: 'STEAL CHIP', pill: 'MEDICINE', remote: 'REMOTE' };
  const toolName = (k) => TOOL_KR[k] || k;
  const top3 = rep.items.slice(0, 3);
  const maxUse = top3.length ? Math.max(1, top3[0].count) : 1;
  const restTools = rep.items.slice(3);
  const top3HTML = top3.length
    ? `<div class="acct-rep-top">${top3.map((it, i) => `<div class="acct-rep-rank r${i + 1}" data-tool="${esc(it.key)}">
        <i class="rep-no en tabular">${i + 1}</i>
        <span class="rep-tool"><b>${esc(toolName(it.key))}</b><small class="en">${esc(TOOL_EN[it.key] || it.key)}</small></span>
        <b class="rep-cnt tabular">${fmt(it.count)}회</b>
        <span class="rep-bar"><i style="width:${Math.max(8, Math.round((it.count / maxUse) * 100))}%"></i></span>
      </div>`).join('')}</div>`
    : `<p class="acct-rep-empty">아직 도구 사용 기록이 없습니다 — 한 판 플레이하면 여기에 쌓입니다.</p>`;
  const restHTML = restTools.length
    ? `<div class="acct-rep-rest">${restTools.map((it) => `<span class="rep-chip" data-tool="${esc(it.key)}"><b>${esc(toolName(it.key))}</b><i class="tabular">×${fmt(it.count)}</i></span>`).join('')}</div>`
    : '';
  const jp = rep.jackpot;
  const html = `
    <div class="acct-card ${state.isAdmin ? 'admin' : ''}">
      <div class="acct-avatar">${esc(initial)}</div>
      <div class="acct-info">
        <div class="acct-name">${esc(state.username || '')} ${state.isAdmin ? `<span class="admin-flag">${icon('crown', 11)} ADMIN</span>` : `<span class="lb-tag you">VIP</span>`}</div>
        <div class="acct-sub">표시 닉네임 <b class="gold" id="acctNickName">${esc(state.nickname)}</b> · 보유 칩 <b class="tabular gold">${fmt(state.chips)}</b> · 최고 <b class="tabular">${fmt(state.bestChips)}</b></div>
      </div>
    </div>
    <div class="acct-stats">
      <div class="acct-stat"><span>누적 손익</span><b class="tabular ${me.net >= 0 ? 'pos' : 'neg'}">${signed(me.net)}</b></div>
      <div class="acct-stat"><span>우승</span><b class="tabular">${me.wins}회</b></div>
      <div class="acct-stat"><span>플레이</span><b class="tabular">${me.played}판</b></div>
      <div class="acct-stat"><span>최고 연승</span><b class="tabular">${state.bestStreak}</b></div>
    </div>
    <section class="acct-report" id="acctReport" aria-label="전적 리포트">
      <div class="acct-rep-head"><b class="en">BATTLE REPORT</b><span>전적 리포트</span><small>누적 기록 · 자동 동기화</small></div>
      <div class="acct-rep-grid">
        <div class="acct-rep-cell"><span>누적 전적</span><b class="tabular"><em class="win">${rep.wins}승</em> <em class="loss">${rep.losses}패</em></b><small>승률 <strong class="tabular">${rep.winRate}%</strong> · ${fmt(rep.played)}판</small></div>
        <div class="acct-rep-cell"><span>최고 연승</span><b class="tabular">${rep.bestStreak}연승</b><small>현재 ${state.streak}연승</small></div>
        <div class="acct-rep-cell"><span>샷건 명중률</span><b class="tabular">${rep.accuracy}%</b><small class="tabular">${fmt(rep.hits)} / ${fmt(rep.shots)}발</small></div>
        <div class="acct-rep-cell"><span>자공탄 성공률</span><b class="tabular">${rep.selfRate}%</b><small class="tabular">${fmt(rep.selfBlanks)} / ${fmt(rep.selfShots)}회</small></div>
      </div>
      <div class="acct-rep-block">
        <div class="acct-rep-sub"><b>TOP 3</b><span>가장 많이 쓴 도구</span><small class="tabular">${rep.items.length}종 기록</small></div>
        ${top3HTML}
        ${restHTML}
      </div>
      <div class="acct-rep-block jp">
        <div class="acct-rep-sub"><b>JACKPOT 777</b><span>잭팟 통계</span><small>투입 · 회수 칩 기준</small></div>
        <div class="acct-rep-jp">
          <div class="acct-jp-cell"><span>총 스핀</span><b class="tabular">${fmt(jp.spins)}회</b></div>
          <div class="acct-jp-cell"><span>총 투입 칩</span><b class="tabular">${fmt(jp.bet)}</b></div>
          <div class="acct-jp-cell"><span>총 회수 칩</span><b class="tabular">${fmt(jp.won)}</b></div>
          <div class="acct-jp-cell net ${jp.net >= 0 ? 'pos' : 'neg'}"><span>순수익 · 회수율</span><b class="tabular">${signed(jp.net)} <em>${jp.roi}%</em></b></div>
        </div>
      </div>
    </section>
    ${state.isAdminAccount ? (state.isAdmin ? `
    <div class="acct-admin-lock" id="acctAdminBox">
      <span class="admin-flag">${icon('shield', 12)} 관리자 잠금 해제됨</span>
      <button class="btn btn-ghost btn-sm" type="button" id="acctAdminLock">${icon('lock', 12)} 관리자 잠금</button>
    </div>` : `
    <form class="acct-admin-form" id="acctAdminForm" autocomplete="off">
      <label for="acctAdminCode">${icon('lock', 12)} 관리자 코드</label>
      <input type="password" id="acctAdminCode" name="acctAdminCode" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="120" placeholder="관리자 코드">
      <button class="btn btn-ghost btn-sm" type="submit" id="acctAdminGo">확인</button>
      <span class="acct-admin-msg" id="acctAdminMsg" role="status"></span>
    </form>`) : ''}
    ${state.isAdmin ? `<p class="acct-admin-note">${icon('shield', 13)} 관리자 권한 활성화 — 헤더의 <b>ADMIN</b> 버튼에서 관리자 콘솔을 열 수 있습니다.</p>` : `<p class="acct-admin-note subtle">${icon('lock', 12)} 로그인 상태는 이 브라우저에 저장되어, 다시 열어도 자동 로그인됩니다.</p>`}
    <div class="acct-actions">
      <button class="btn btn-ghost" type="button" id="acctNickBtn">${icon('edit', 14)} 닉네임 변경</button>
      <button class="btn btn-ghost" type="button" id="acctSettingsBtn">${icon('sliders', 14)} 지하실 · 조명 · 자동 열기 설정</button>
      <button class="btn btn-ghost" type="button" id="acctRecoverBtn">${icon('shield', 14)} 복구 코드 발급</button>
      <button class="btn btn-ghost" type="button" id="acctSwitch">${icon('user', 14)} 다른 계정으로 로그인</button>
      <button class="btn btn-crimson" type="button" id="acctLogout">${icon('logout', 14)} 로그아웃</button>
    </div>
    <div class="acct-recover" id="acctRecoverBox" hidden></div>`;

  const modal = openModal({
    title: 'MY VIP ACCOUNT <span class="modal-kr">내 계정</span>',
    html,
    panelCls: 'modal-acct',
    dismissible: true,
  });
  if (!modal) return;
  const back = modal.back;

  back.querySelector('#acctNickBtn').addEventListener('click', () => {
    audio.click();
    modal.close(true);
    openNicknameModal(ctx, { source: 'account' });
  });
  // v3.4 — settings entry (room theme 4 · light mood 3 · supply crate auto-open)
  const acctSetBtn = back.querySelector('#acctSettingsBtn');
  if (acctSetBtn) acctSetBtn.addEventListener('click', () => {
    audio.click();
    modal.close(true);
    if (ctx.openSettings) ctx.openSettings();
    else import('./settings.js?v=3.5.2').then((m) => { try { m.openSettingsModal(ctx); } catch (_) {} }).catch(() => {});
  });
  back.querySelector('#acctLogout').addEventListener('click', () => {
    audio.click();
    state.logout();
    modal.close(true);
    toast('로그아웃했습니다. 다시 로그인해 주세요.');
    ctx.go('#/lobby');
    setTimeout(() => { try { openAuthModal(ctx, { mode: 'login' }); } catch (_) {} }, 250);
  });
  back.querySelector('#acctSwitch').addEventListener('click', () => {
    audio.click();
    modal.close(true);
    openAuthModal(ctx, { mode: 'login' });
  });
  // v3.2 #36211/#36220: operator code unlock (SHA-256 verified — plaintext never stored in source)
  const adminForm = back.querySelector('#acctAdminForm');
  if (adminForm) {
    const inp = back.querySelector('#acctAdminCode');
    const msg = back.querySelector('#acctAdminMsg');
    adminForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const code = inp ? String(inp.value || '') : '';
      if (!code.trim()) { if (msg) msg.textContent = '관리자 코드를 입력해 주세요.'; return; }
      if (msg) msg.textContent = '확인 중…';
      const ok = await state.unlockAdmin(code);
      if (ok) {
        try { audio.win(); } catch (_) {}
        toast('관리자 잠금 해제됨', 'gold', 2000);
        modal.close(true);
        openAccountModal(ctx);
      } else {
        if (msg) msg.textContent = '관리자 코드가 올바르지 않습니다.';
        if (inp) { inp.value = ''; try { inp.focus(); } catch (_) {} }
        try { audio.error(); } catch (_) {}
      }
    });
  }
  const adminLockBtn = back.querySelector('#acctAdminLock');
  if (adminLockBtn) {
    adminLockBtn.addEventListener('click', () => {
      audio.click();
      state.lockAdmin();
      toast('관리자 잠금 완료 — 관리자 기능이 숨겨졌습니다.', 'info', 1800);
      modal.close(true);
      openAccountModal(ctx);
    });
  }
  const recBtn = back.querySelector('#acctRecoverBtn');
  if (recBtn) {
    recBtn.addEventListener('click', async () => {
      audio.click();
      const box = back.querySelector('#acctRecoverBox');
      if (!box) return;
      box.hidden = false;
      box.innerHTML = `<span class="wait-dots"><i></i><i></i><i></i></span> 복구 코드 발급 중…`;
      const r = await createRecoveryCode({ norm: state.norm, username: state.username });
      if (!r.ok) {
        box.innerHTML = `<p class="auth-err">${esc(r.error || '복구 코드를 만들지 못했어요.')}</p>`;
        return;
      }
      box.innerHTML = `<div class="acct-recover-title">${icon('shield', 13)} 내 계정 복구 코드 <small>· 다른 기기의 로그인 화면에서 ‘계정 복구 코드로 로그인’에 입력하세요</small></div>
        <div class="acct-recover-code en tabular" id="acctRecoverCode">${esc(r.code)}</div>
        <button class="btn btn-ghost btn-sm" type="button" id="acctRecoverCopy">${icon('copy', 13)} 코드 복사</button>
        <p class="acct-admin-note subtle">${icon('lock', 12)} 이 코드는 1회용 비밀번호 대신 새 PIN을 정해 계정을 되살립니다 — 남에게 보여 주지 마세요.</p>`;
      const cp = box.querySelector('#acctRecoverCopy');
      if (cp) cp.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(r.code);
          toast('복구 코드가 복사됐어요!', 'gold');
        } catch (_) {
          toast('길게 눌러 복사해 주세요: ' + r.code);
        }
      });
    });
  }
}
