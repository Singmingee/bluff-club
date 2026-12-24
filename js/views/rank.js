// BLUFF CLUB — RANK & RECORDS hub (#/rank): real-players leaderboard + full recent history.

import { icon } from '../core/icons.js?v=3.4.2';
import { esc, fmt, signed, timeHM, createScope } from '../core/util.js?v=3.4.2';
import { fetchLeaderboard, EMPTY_RANK_MSG } from '../core/leaderboard.js?v=3.4.2';
import { GAME_META } from '../core/state.js?v=3.4.2';
import { disposeHomeStage } from '../game3d/home.js?v=3.4.2';
import { addFriendById } from './friends.js?v=3.4.2';

const GAME_ICON = {
  'lucky-wheel': 'wheel',
  'hi-lo': 'cards',
  'indian-poker': 'spade',
  buckshot: 'shotgun',
  'russian-roulette': 'revolver',
  bonus: 'bolt',
  bailout: 'shield',
  admin: 'crown',
  shop: 'shop',
};

export function mountRank(root, ctx) {
  const { state, audio } = ctx;
  const scope = createScope();
  try {
    disposeHomeStage();
    audio.startAmbience();
    audio.startHomeBgm();
  } catch (_) {}
  let boardToken = 0;
  let board = { rows: [], total: 0, me: null };
  let boardLoaded = false;

  const ti = state.titleInfo();
  const initial = String(state.nickname || state.username || '?').slice(0, 1).toUpperCase();

  root.innerHTML = `
    <section class="rank screen-rank">
      <div class="gbar">
        <button class="btn btn-ghost btn-sm gbar-back" type="button" data-act="back">${icon('arrowLeft', 14)} <span>LOBBY</span></button>
        <div class="gbar-title"><span class="en">RANK · RECORDS</span><small>랭킹 · 전적 · 최근 기록</small></div>
        <span class="gbar-chips">${icon('coin', 13)} <b class="tabular">${fmt(state.chips)}</b></span>
      </div>

      <div class="rank-hero">
        <div class="rank-me">
          <span class="profile-av ring-${ti.id}">${esc(initial)}</span>
          <div class="rank-me-txt">
            <small class="en">MY PROFILE · 내 기록</small>
            <b>${esc(state.nickname)} ${state.isLoggedIn ? `<em class="lb-tag you">VIP</em>` : `<em class="lb-tag">GUEST</em>`}</b>
            <span class="title-chip title-${ti.id} sm">${esc(ti.text)}</span>
          </div>
        </div>
        <div class="rank-stats">
          <div class="rank-stat"><span>내 순위</span><b class="tabular" id="rankMyPos">—</b></div>
          <div class="rank-stat"><span>누적 손익</span><b class="tabular ${state.lbMe.net >= 0 ? 'pos' : 'neg'}">${signed(state.lbMe.net)}</b></div>
          <div class="rank-stat"><span>우승</span><b class="tabular">${state.lbMe.wins}승</b></div>
          <div class="rank-stat"><span>플레이</span><b class="tabular">${state.lbMe.played}판</b></div>
          <div class="rank-stat"><span>최고 연승</span><b class="tabular">${state.bestStreak}</b></div>
          <div class="rank-stat"><span>최고 칩</span><b class="tabular">${fmt(state.bestChips)}</b></div>
        </div>
      </div>
      ${!state.isLoggedIn ? `<p class="rank-guest-note">${icon('lock', 12)} 게스트로 플레이 중 — 로그인하면 내 기록이 계정에 저장되고 랭킹에 올라가요.</p>` : ''}

      <div class="rank-grid">
        <section class="panel lb-panel">
          <div class="panel-head">
            <h2 class="panel-title en">${icon('trophy', 14)} LEADERBOARD <span>랭킹</span></h2>
            <span class="panel-note">실제 플레이어만 · 순이익 기준</span>
          </div>
          <ol class="lb-list" id="rankLbList"><li class="lb-empty"><span>불러오는 중…</span></li></ol>
        </section>

        <section class="panel hist-panel">
          <div class="panel-head">
            <h2 class="panel-title en">${icon('clock', 14)} RECENT HISTORY <span>최근 기록</span></h2>
            <span class="panel-note" id="rankHistCount">최근 ${Math.min(40, state.history.length)}판</span>
          </div>
          <ul class="hist-list hist-full" id="rankHistList"></ul>
        </section>
      </div>
      <p class="lobby-foot">BUCKSHOT ROULETTE v2.2 · 100% 가상 칩 전용 — 실제 화폐·충전·환전·거래 없음</p>
    </section>`;

  const elLb = root.querySelector('#rankLbList');
  const elHist = root.querySelector('#rankHistList');
  const elPos = root.querySelector('#rankMyPos');
  const elHistCount = root.querySelector('#rankHistCount');
  const chipsEl = root.querySelector('.gbar-chips b');

  function historyRowHTML(h) {
    const meta = GAME_META[h.game] || { kr: h.game };
    const ic = GAME_ICON[h.game] || 'spade';
    const cls = h.delta > 0 ? 'pos' : h.delta < 0 ? 'neg' : 'zero';
    return `<li class="hist-row">
      <span class="hist-ic ${h.game}">${icon(ic, 13)}</span>
      <span class="hist-main"><b>${esc(meta.kr)}</b><small><b class="hist-nick">${esc(h.nick || state.nickname)}</b> · ${esc(h.note || '')} · ${timeHM(h.ts)}</small></span>
      <span class="hist-delta tabular ${cls}">${signed(h.delta)}</span>
    </li>`;
  }

  function renderHistory() {
    const rows = state.history.slice(0, 40);
    if (elHistCount) elHistCount.textContent = `최근 ${rows.length}판`;
    if (!rows.length) {
      elHist.innerHTML = `<li class="hist-empty">${icon('clock', 18)}<span>아직 플레이 기록이 없어요.<br><b>첫 판을 시작해 보세요!</b></span></li>`;
      return;
    }
    elHist.innerHTML = rows.map(historyRowHTML).join('');
  }

  function renderBoard() {
    if (!elLb) return;
    if (!boardLoaded) {
      elLb.innerHTML = `<li class="lb-empty"><span>불러오는 중…</span></li>`;
      return;
    }
    const tiNow = state.titleInfo();
    if (board.total <= 1) {
      const my = board.me || (state.isLoggedIn || state.lbMe.played ? { net: state.lbMe.net, wins: state.lbMe.wins, played: state.lbMe.played } : null);
      elLb.innerHTML = `<li class="lb-empty-vip">
          <span class="lb-empty-ic">${icon('trophy', 22)}</span>
          <div class="lb-empty-txt">
            <b>${esc(EMPTY_RANK_MSG)}</b>
            <small>${my ? `내 기록 · 순익 <b class="tabular ${my.net >= 0 ? 'pos' : 'neg'}">${signed(my.net)}</b> · ${my.wins}승 ${my.played}판${state.isLoggedIn ? '' : ' (게스트)'}` : '친구들이 플레이하면 여기에 실제 순위가 표시됩니다.'}</small>
          </div>
        </li>`;
      if (elPos) elPos.textContent = board.me ? '1위' : '—';
      return;
    }
    elLb.innerHTML = board.rows
      .map((r, i) => {
        const rank = i + 1;
        return `<li class="lb-row ${r.me ? 'me' : ''}">
          <span class="lb-rank tabular ${i < 3 ? 'top' : ''}">${rank}</span>
          <span class="lb-name"><span class="lb-name-txt">${esc(r.name)}</span>${r.me ? `<em class="lb-tag you">YOU</em><span class="title-chip title-${tiNow.id} sm">${esc(tiNow.text)}</span>` : ''}${!r.me && r.norm ? `<button type="button" class="lb-addfr" data-rank-addfr="${esc(r.norm)}" data-name="${esc(r.name)}" title="친구 추가"><i aria-hidden="true">+</i>친구</button>` : ''}</span>
          <span class="lb-meta tabular">${r.wins}승 · ${r.played}판</span>
          <span class="lb-net tabular ${r.net >= 0 ? 'pos' : 'neg'}">${signed(r.net)}</span>
        </li>`;
      })
      .join('');
    if (elPos) elPos.textContent = board.me ? board.rows.findIndex((r) => r.me) + 1 + '위' : '—';
  }

  async function refreshBoard() {
    const token = ++boardToken;
    const res = await fetchLeaderboard(state.leaderboardMe());
    if (token !== boardToken || !scope.alive) return;
    board = res;
    boardLoaded = true;
    renderBoard();
  }

  function refreshAll() {
    renderHistory();
    if (chipsEl) chipsEl.textContent = fmt(state.chips);
    refreshBoard();
  }

  scope.on(root, 'click', (e) => {
    audio.unlock();
    if (e.target.closest('[data-act="back"]')) {
      audio.click();
      ctx.go('#/lobby');
      return;
    }
    const fr = e.target.closest('[data-rank-addfr]');
    if (fr) {
      audio.click();
      addFriendById(fr.getAttribute('data-rank-addfr'), fr.getAttribute('data-name'), ctx);
    }
  });

  renderHistory();
  renderBoard();
  refreshBoard();
  const unsub = state.subscribe(() => refreshAll());
  scope.add(unsub);

  return {
    name: 'rank',
    destroy() {
      scope.destroy();
    },
    debug() {
      return { screen: 'rank', total: board.total, rows: board.rows.map((r) => ({ name: r.name, net: r.net, me: r.me })), history: state.history.length };
    },
  };
}
