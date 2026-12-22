// BLUFF CLUB — Home lobby view

import { icon } from '../core/icons.js';
import { $, esc, fmt, signed, timeHM, createScope, animateNumber } from '../core/util.js';
import { fetchLeaderboard } from '../core/leaderboard.js';
import { GAME_META, START_CHIPS } from '../core/state.js';
import { GAMES } from '../games-config.js';
import { openModal, toast, confirmDialog } from '../core/ui.js';
import { openAuthModal } from './auth.js';

const GAME_ICON = {
  'liars-dice': 'dice',
  'hi-lo': 'cards',
  'indian-poker': 'spade',
  'buckshot': 'shotgun',
  'russian-roulette': 'revolver',
  bonus: 'bolt',
  bailout: 'shield',
  admin: 'crown',
  shop: 'shop',
};

export function mountLobby(root, ctx) {
  const { state, audio, fx } = ctx;
  const scope = createScope();

  const cardsHTML = GAMES.map(
    (g, i) => `
    <article class="gcard" data-game="${g.id}" style="--accent:${g.accent}; --accent2:${g.accent2};">
      <div class="gcard-top">
        <span class="gcard-idx en tabular">${g.no}</span>
        <span class="gcard-emblem">${icon(g.icon, 28)}</span>
      </div>
      <div class="gcard-txt">
        <h3 class="gcard-en en">${esc(g.en)}</h3>
        <div class="gcard-kr">${esc(g.kr)} <span>· ${esc(g.tag)}</span></div>
        <p class="gcard-desc">${esc(g.desc)}</p>
      </div>
      <div class="gcard-record tabular" data-record="${g.id}"></div>
      <div class="gcard-cta">
        <button class="btn btn-gold btn-sm gcard-play" type="button" data-play="${g.id}">PLAY ${icon('arrowRight', 13)}</button>
        <button class="btn btn-ghost btn-sm gcard-instant" type="button" data-instant="${g.id}" title="바로 시작 (기본 설정)" aria-label="${g.kr} 바로 시작">${icon('bolt', 13)}<span>바로</span></button>
      </div>
    </article>`
  ).join('');

  root.innerHTML = `
    <section class="lobby" data-screen="lobby">
      <div class="hero">
        <div class="hero-main">
          <div class="hero-kicker">${icon('spade', 11)} VIP MIND-GAME LOUNGE · 100% VIRTUAL CHIPS</div>
          <h1 class="hero-title en">BLUFF <em>CLUB</em></h1>
          <p class="hero-tag">읽고, 속이고, 챙겨라. <b>5종 심리전 아케이드.</b></p>
        </div>
        <div class="hero-wallet">
          <div class="wallet-left">
            <span class="wc-label">MY CHIPS · 내 칩</span>
            <span class="wc-num tabular" id="heroChips" data-val="0">0</span>
            <span class="wc-sub" id="heroStreak">연속 승리 0 · 최고 0</span>
          </div>
          <div class="wallet-actions">
            <div class="wa-row">
              <button class="btn btn-gold btn-sm" id="dailyBtn" type="button"></button>
              <button class="btn btn-ghost btn-sm" id="shopBtn" type="button">${icon('shop', 13)} SHOP <small>상점</small></button>
              <button class="btn btn-ghost btn-sm" id="multiBtn" type="button">${icon('users', 13)} MULTI <small>친구 방</small></button>
            </div>
            <div class="wa-row">
              <button class="btn btn-ghost btn-sm" id="nickBtn" type="button" title="닉네임 변경">${icon('edit', 13)} <span id="nickLabel">${esc(state.nickname)}</span></button>
              <button class="title-chip-btn" id="titleBtn" type="button" title="칭호 · 상점에서 변경">${icon('crown', 11)} <span id="titleChipHero" class="title-chip title-rookie">신입 도박사</span></button>
              <button class="btn btn-crimson btn-sm" id="bailoutBtn" type="button" hidden>${icon('shield', 13)} 구제 충전 +3,000</button>
            </div>
          </div>
        </div>
      </div>

      <div class="games-grid" id="gamesGrid">${cardsHTML}</div>

      <div class="lobby-lower">
        <section class="panel lb-panel">
          <div class="panel-head">
            <h2 class="panel-title en">${icon('trophy', 14)} LEADERBOARD <span>랭킹</span></h2>
            <span class="panel-note">순이익 기준 · HOUSE AI + 나</span>
          </div>
          <ol class="lb-list" id="lbList"></ol>
        </section>
        <section class="panel hist-panel">
          <div class="panel-head">
            <h2 class="panel-title en">${icon('clock', 14)} RECENT HISTORY <span>최근 기록</span></h2>
            <span class="panel-note">최근 5판</span>
          </div>
          <ul class="hist-list" id="histList"></ul>
        </section>
      </div>

      <div id="adminSlot"></div>

      <p class="lobby-foot">BLUFF CLUB v1.0 · 100% 가상 칩 전용 — 실제 화폐·충전·환전·거래 없음 · 친구들과 마음껏 즐기세요.</p>
    </section>`;

  const elChips = $('#heroChips', root);
  const elStreak = $('#heroStreak', root);
  const elDaily = $('#dailyBtn', root);
  const elBailout = $('#bailoutBtn', root);
  const elNick = $('#nickLabel', root);
  const elLb = $('#lbList', root);
  const elHist = $('#histList', root);
  const elAdmin = $('#adminSlot', root);

  let boardToken = 0;

  function renderHistory() {
    const rows = state.history.slice(0, 5);
    if (!rows.length) {
      elHist.innerHTML = `<li class="hist-empty">${icon('clock', 18)}<span>아직 플레이 기록이 없어요.<br><b>첫 판을 시작해 보세요!</b></span></li>`;
      return;
    }
    elHist.innerHTML = rows
      .map((h) => {
        const meta = GAME_META[h.game] || { kr: h.game };
        const ic = GAME_ICON[h.game] || 'spade';
        const cls = h.delta > 0 ? 'pos' : h.delta < 0 ? 'neg' : 'zero';
        return `<li class="hist-row">
          <span class="hist-ic ${h.game}">${icon(ic, 13)}</span>
          <span class="hist-main"><b>${esc(meta.kr)}</b><small>${esc(h.note || '')} · ${timeHM(h.ts)}</small></span>
          <span class="hist-delta tabular ${cls}">${signed(h.delta)}</span>
        </li>`;
      })
      .join('');
  }

  async function refreshBoard() {
    const token = ++boardToken;
    const me = { nickname: state.nickname, net: state.lbMe.net, wins: state.lbMe.wins };
    const rows = await fetchLeaderboard(me);
    if (token !== boardToken || !scope.alive) return;
    elLb.innerHTML = rows
      .map((r, i) => {
        const ti = state.titleInfo();
        return `<li class="lb-row ${r.me ? 'me' : ''}">
          <span class="lb-rank tabular ${i < 3 ? 'top' : ''}">${i + 1}</span>
          <span class="lb-name">${esc(r.name)}${r.me ? `<em class="lb-tag you">YOU</em><span class="title-chip title-${ti.id} sm">${esc(ti.text)}</span>` : ''}${r.bot ? '<em class="lb-tag">HOUSE</em>' : ''}</span>
          <span class="lb-meta tabular">${r.wins}승</span>
          <span class="lb-net tabular ${r.net >= 0 ? 'pos' : 'neg'}">${signed(r.net)}</span>
        </li>`;
      })
      .join('');
  }

  function renderAdmin() {
    if (!state.isAdmin) {
      elAdmin.innerHTML = '';
      return;
    }
    elAdmin.innerHTML = `
      <section class="panel admin-panel" id="adminPanel">
        <div class="panel-head">
          <h2 class="panel-title en">${icon('crown', 14)} OPERATOR PANEL <span>운영자 전용</span></h2>
          <span class="admin-flag">${icon('crown', 11)} ADMIN · ${esc(state.username || '')}</span>
        </div>
        <div class="admin-row">
          <span class="admin-note">${icon('lock', 12)} 이 패널은 <b>Singmingee</b> 계정에만 보입니다 · 가입 계정 ${state.accountCount()}개 · 내 칩 <b class="tabular">${fmt(state.chips)}</b></span>
          <div class="admin-btns">
            <button class="btn btn-ghost btn-sm" type="button" data-admin="1000">+1,000</button>
            <button class="btn btn-ghost btn-sm" type="button" data-admin="10000">+10,000</button>
            <button class="btn btn-gold btn-sm" type="button" data-admin="100000">+100,000</button>
          </div>
        </div>
      </section>`;
  }

  function updateWallet(anim = true) {
    const chips = state.chips;
    const prev = Number(elChips.dataset.val || chips);
    if (anim && prev !== chips) animateNumber(elChips, prev, chips, 520);
    else elChips.textContent = fmt(chips);
    elChips.dataset.val = String(chips);
    elStreak.textContent = `연속 승리 ${state.streak} · 최고 ${state.bestStreak}`;

    const av = state.dailyAvailable();
    elDaily.disabled = !av;
    elDaily.classList.toggle('btn-gold', av);
    elDaily.classList.toggle('btn-ghost', !av);
    elDaily.innerHTML = av ? `${icon('bolt', 13)} 일일 보너스 +2,500` : `${icon('check', 13)} 오늘 수령 완료 · 내일 또!`;
    elBailout.hidden = !(state.chips < 200);
    elNick.textContent = state.nickname;
    const tcHero = root.querySelector('#titleChipHero');
    if (tcHero) {
      const ti = state.titleInfo();
      tcHero.className = `title-chip title-${ti.id}`;
      tcHero.textContent = ti.text;
    }

    for (const g of GAMES) {
      const el = root.querySelector(`[data-record="${g.id}"]`);
      if (el) el.textContent = g.record(state.stats[g.id]);
    }
    renderAdmin();
    renderHistory();
    refreshBoard();
  }

  // ---------- events ----------
  scope.on(root, 'click', async (e) => {
    audio.unlock();
    const instant = e.target.closest('[data-instant]');
    if (instant) {
      e.stopPropagation();
      const id = instant.getAttribute('data-instant');
      audio.click();
      ctx.go(`#/${id}?instant=1`);
      return;
    }
    const play = e.target.closest('[data-play]');
    if (play) {
      audio.click();
      ctx.go(`#/${play.getAttribute('data-play')}`);
      return;
    }
    const card = e.target.closest('.gcard[data-game]');
    if (card) {
      audio.click();
      ctx.go(`#/${card.getAttribute('data-game')}`);
      return;
    }
    if (e.target.closest('#dailyBtn')) {
      if (state.claimDaily()) {
        audio.cashout();
        toast('일일 보너스 +2,500 CHIPS 수령!', 'gold');
        fx.coinsFrom(fx.w / 2, fx.h * 0.55, '#chipPill', 16);
        const r = elDaily.getBoundingClientRect();
        fx.burst(r.left + r.width / 2, r.top + r.height / 2, { count: 18, colors: ['#ffe1a1', '#f2c46d', '#ffffff'], speed: [2, 7] });
      }
      return;
    }
    if (e.target.closest('#bailoutBtn')) {
      if (state.claimBailout()) {
        audio.cashout();
        toast('파산 구제 충전 +3,000 CHIPS!', 'gold');
        fx.coinsFrom(fx.w / 2, fx.h * 0.55, '#chipPill', 16);
      }
      return;
    }
    if (e.target.closest('#nickBtn')) {
      audio.click();
      openNickModal();
      return;
    }
    if (e.target.closest('#shopBtn') || e.target.closest('#titleBtn')) {
      audio.click();
      ctx.go('#/shop');
      return;
    }
    if (e.target.closest('#multiBtn')) {
      audio.click();
      ctx.go('#/multi');
      return;
    }
    const adminBtn = e.target.closest('[data-admin]');
    if (adminBtn) {
      if (!state.isAdmin) return;
      const amt = Number(adminBtn.getAttribute('data-admin')) || 0;
      state.adminGrant(amt);
      audio.cashout();
      toast(`운영자 충전 +${fmt(amt)} CHIPS`, 'gold');
      fx.coinsFrom(fx.w / 2, fx.h * 0.5, '#chipPill', 14);
    }
  });

  function openNickModal() {
    openModal({
      title: 'NICKNAME <span class="modal-kr">닉네임</span>',
      sub: '랭킹과 기록에 표시되는 이름입니다.',
      html: `<div class="field-wrap"><label class="field-label" for="nickInput">닉네임 (최대 12자)</label>
             <input class="field-input" id="nickInput" data-autofocus maxlength="12" value="${esc(state.nickname)}" autocomplete="off" spellcheck="false"></div>`,
      actions: [
        { label: '취소', cls: 'btn-ghost' },
        {
          label: '저장',
          cls: 'btn-gold',
          id: 'nickSave',
          onClick(close, back) {
            const v = back.querySelector('#nickInput').value;
            if (!v.trim()) {
              toast('닉네임을 입력해 주세요.', 'warn');
              return false;
            }
            state.setNickname(v);
            audio.chip();
            toast(`닉네임 저장: ${state.nickname}`, 'gold');
          },
        },
      ],
    });
    const inp = document.getElementById('nickInput');
    if (inp) {
      inp.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          const btn = document.getElementById('nickSave');
          if (btn) btn.click();
        }
      });
      setTimeout(() => { try { inp.select(); } catch (_) {} }, 40);
    }
  }

  // ---------- boot ----------
  updateWallet(false);
  const unsub = state.subscribe(() => updateWallet(true));
  scope.add(unsub);

  return {
    name: 'lobby',
    destroy() {
      scope.destroy();
    },
    debug() {
      return { screen: 'lobby', chips: state.chips, guest: !state.isLoggedIn, admin: state.isAdmin };
    },
  };
}
