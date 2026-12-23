// BLUFF CLUB v2.5 — side mini-games hub (#31518/#31560): Hi-Low (3D cards, 4 themes) + Russian Roulette (Colt Python .357)
// Combined daily quota: 30 plays / day (00:00 KST reset) — shared across both games.

import { icon } from '../core/icons.js';
import { esc, fmt, createScope } from '../core/util.js';
import { toast, confirmDialog } from '../core/ui.js';
import { CardStage, RevolverStage } from '../game3d/mini3d.js';
import { disposeHomeStage } from '../game3d/home.js';
import { freshDeck, hiloMult, cardName, cardLabel, RANK_LABEL, SUIT_SYMBOL } from '../core/rewards.js';
import { cardThemeOf, SHOP } from '../core/shop.js';

const BETS = [500, 1000, 2500, 5000];

export function mountMinigames(root, ctx, query = {}) {
  const { state, audio, fx } = ctx;
  const scope = createScope();
  try { disposeHomeStage(); } catch (_) {}
  audio.startAmbience();
  audio.startHomeBgm();

  let tab = query.game === 'rr' ? 'rr' : 'hilo';
  let bet = 1000;
  let rrLive = 1;
  let cardStage = null;
  let revStage = null;

  const H = { phase: 'idle', deck: [], cur: null, streak: 0, pot: 0, busy: false, result: null };
  const R = { phase: 'idle', chambers: [], live: 1, turn: 'player', busy: false, fired: [], result: null };

  function quotaHTML() {
    const rem = state.minigameRemaining();
    return `<span class="mg-quota ${rem <= 3 ? 'low' : ''}" id="mgQuota">${icon('bolt', 12)} 남은 횟수 <b class="tabular">${rem}/30</b></span>`;
  }

  function render() {
    if (!scope.alive) return;
    const rem = state.minigameRemaining();
    root.innerHTML = `
    <section class="minigames screen-minigames" data-screen="minigames">
      <div class="gbar mg-bar sticky-bar">
        <button class="btn btn-ghost btn-sm gbar-back mg-home" type="button" data-act="back">${icon('arrowLeft', 14)} <span>홈으로</span></button>
        <div class="gbar-title"><span class="en">SIDE MINI-GAMES</span><small>하이로우 · 러시안 룰렛 — 합산 하루 30회 (00:00 KST 초기화)</small></div>
        <span class="gbar-chips">${icon('coin', 13)} <b class="tabular" id="mgChips">${fmt(state.chips)}</b></span>
        ${quotaHTML()}
      </div>
      <div class="mg-tabs">
        <button type="button" class="mg-tab ${tab === 'hilo' ? 'active' : ''}" data-tab="hilo">${icon('cards', 15)} 하이로우 <small class="en">HI-LOW</small></button>
        <button type="button" class="mg-tab ${tab === 'rr' ? 'active' : ''}" data-tab="rr">${icon('shotgun', 15)} 러시안 룰렛 <small class="en">RUSSIAN ROULETTE</small></button>
      </div>
      <div class="mg-body" id="mgBody"></div>
    </section>`;
    mountTabBody();
  }

  function mountTabBody() {
    const body = root.querySelector('#mgBody');
    if (!body) return;
    // dispose the other stage
    if (tab === 'hilo' && revStage) { try { revStage.destroy(); } catch (_) {} revStage = null; }
    if (tab === 'rr' && cardStage) { try { cardStage.destroy(); } catch (_) {} cardStage = null; }

    if (tab === 'hilo') {
      const theme = cardThemeOf(state.profile);
      body.innerHTML = `
        <div class="mg-stage" id="mgStage"></div>
        <div class="mg-panel" id="mgPanel">
          <div class="mg-panel-head">
            <span class="mg-kicker en">${icon('cards', 12)} HI-LOW · 연승 도박</span>
            <span class="mg-theme-tag en">CARD SKIN · ${esc((SHOP.cardskin.items.find((i) => i.theme === theme) || {}).name || 'CLASSIC')}</span>
          </div>
          <h2 class="mg-title en">HIGH <em>or</em> LOW</h2>
          <p class="mg-desc">다음 카드가 지금 카드보다 <b>높을지(HIGH)</b> / <b>낮을지(LOW)</b> 배팅하세요. 맞힐 때마다 연승 배수가 쭉쭉 오르고, 언제든 <b>[정산]</b>으로 챙길 수 있어요. (같은 숫자 = 패배)</p>
          <div class="mg-bet-row" id="mgBetRow">
            ${BETS.map((b) => `<button type="button" class="mg-bet ${bet === b ? 'active' : ''}" data-bet="${b}" ${H.phase !== 'idle' && H.phase !== 'over' ? 'disabled' : ''}>${fmt(b)}</button>`).join('')}
          </div>
          <div class="mg-status" id="mgStatus"></div>
          <div class="mg-actions" id="mgActions"></div>
        </div>`;
      const stageEl = body.querySelector('#mgStage');
      cardStage = new CardStage(stageEl, { theme });
      // re-show the live cards after a re-render
      if (H.cur && (H.phase === 'play' || H.phase === 'over')) {
        cardStage.showCard(cardName(H.cur), { flip: false, slot: 0 });
        if (H.phase === 'play') cardStage.showBack(1);
        if (H.phase === 'over' && H.lastNext) cardStage.showCard(cardName(H.lastNext), { flip: false, slot: 1 });
      }
      renderHiloPanel();
    } else {
      body.innerHTML = `
        <div class="mg-stage" id="mgStage"></div>
        <div class="mg-panel" id="mgPanel">
          <div class="mg-panel-head">
            <span class="mg-kicker en">${icon('shotgun', 12)} RUSSIAN ROULETTE · 6연발 리볼버</span>
          </div>
          <h2 class="mg-title en">RUSSIAN <em>ROULETTE</em></h2>
          <p class="mg-desc">6발 회전탄창에 <b>실탄 1~5발</b>을 넣고 AI와 번갈아 방아쇠를 당깁니다. 살아남으면 AI의 차례 — AI가 먼저 쓰러지면 <b>배팅금 ×2</b> 획득!</p>
          <div class="mg-live-row" id="rrLiveRow">
            ${[1, 2, 3, 4, 5].map((n) => `<button type="button" class="mg-bet ${rrLive === n ? 'active' : ''}" data-live="${n}" ${R.phase === 'play' ? 'disabled' : ''}>실탄 ${n}발</button>`).join('')}
          </div>
          <div class="mg-bet-row" id="mgBetRow">
            ${BETS.map((b) => `<button type="button" class="mg-bet ${bet === b ? 'active' : ''}" data-bet="${b}" ${R.phase === 'play' ? 'disabled' : ''}>${fmt(b)}</button>`).join('')}
          </div>
          <div class="mg-status" id="rrStatus"></div>
          <div class="mg-actions" id="rrActions"></div>
        </div>`;
      const stageEl = body.querySelector('#mgStage');
      revStage = new RevolverStage(stageEl);
      renderRrPanel();
    }
  }

  function renderHiloPanel() {
    const stEl = root.querySelector('#mgStatus');
    const acEl = root.querySelector('#mgActions');
    if (!stEl || !acEl) return;
    const rem = state.minigameRemaining();
    if (H.phase === 'idle' || H.phase === 'over') {
      stEl.innerHTML = H.result
        ? `<div class="mg-res ${H.result.win ? 'win' : 'lose'}"><b>${H.result.win ? `+${fmt(H.result.profit)} CHIPS` : `-${fmt(H.result.bet)} CHIPS`}</b><span>${esc(H.result.msg || '')}</span></div>`
        : `<div class="mg-hint">1판 시작 시 남은 횟수 1회 차감 · 현재 <b>${rem}/30</b></div>`;
      acEl.innerHTML = `<button type="button" class="btn btn-gold btn-lg" data-act="hilo-start" ${rem <= 0 || state.chips < bet ? 'disabled' : ''}>${rem <= 0 ? '오늘 횟수 소진' : state.chips < bet ? '칩 부족' : `${fmt(bet)} 배팅하고 시작 ▶`}</button>`;
      return;
    }
    const nextHint = H.cur ? `${cardLabel(H.cur)} (${RANK_LABEL[H.cur.r] || H.cur.r})` : '-';
    const m = H.streak > 0 ? hiloMult(H.streak) : hiloMult(1);
    stEl.innerHTML = `
      <div class="mg-stat-row">
        <span class="mg-stat"><small>현재 카드</small><b>${esc(nextHint)}</b></span>
        <span class="mg-stat"><small>연승</small><b class="tabular">${H.streak}연승</b></span>
        <span class="mg-stat"><small>배수</small><b class="tabular">×${m.toFixed(2)}</b></span>
        <span class="mg-stat"><small>정산 예정</small><b class="tabular">${fmt(Math.round(H.pot))}</b></span>
      </div>`;
    acEl.innerHTML = `
      <button type="button" class="btn btn-emerald btn-lg" data-act="hilo-high" ${H.busy ? 'disabled' : ''}>HIGH ▲ <small>더 높게</small></button>
      <button type="button" class="btn btn-crimson btn-lg" data-act="hilo-low" ${H.busy ? 'disabled' : ''}>LOW ▼ <small>더 낮게</small></button>
      <button type="button" class="btn btn-ghost" data-act="hilo-cash" ${H.busy || H.streak <= 0 ? 'disabled' : ''}>${icon('coin', 13)} 정산 <small>${fmt(Math.round(H.pot))}</small></button>`;
  }

  function renderRrPanel() {
    const stEl = root.querySelector('#rrStatus');
    const acEl = root.querySelector('#rrActions');
    if (!stEl || !acEl) return;
    const rem = state.minigameRemaining();
    const left = R.chambers.length;
    const liveLeft = R.chambers.filter((x) => x === 'L').length;
    const fired = R.fired || [];
    const pct = left > 0 ? Math.round((liveLeft / left) * 100) : 0;

    // 6-chamber visual: already-fired blanks / remaining unknown chambers / LIVE blast
    const chambersHTML = `<div class="mgrr-chambers" aria-label="6발 회전탄창">${Array.from({ length: 6 }, (_, i) => {
      if (i < fired.length) {
        const f = fired[i];
        const who = f.who === 'ai' ? 'AI' : '나';
        return f.kind === 'L'
          ? `<span class="mgrr-ch fired live" title="${i + 1}번째 · ${who} 실탄 격발"><i>✕</i><small>실탄</small></span>`
          : `<span class="mgrr-ch fired blank" title="${i + 1}번째 · ${who} 공탄"><i>✓</i><small>공탄</small></span>`;
      }
      return `<span class="mgrr-ch remain" title="아직 남은 약실"><i>?</i><small>남음</small></span>`;
    }).join('')}</div>`;

    const historyHTML = fired.length
      ? `<div class="mgrr-history" aria-label="턴 히스토리">${fired.map((f, i) => `<span class="mgrr-chip ${f.who} ${f.kind === 'L' ? 'live' : 'blank'}"><b>${i + 1}</b> ${f.who === 'ai' ? 'AI' : '나'} ${f.kind === 'L' ? '✕ 실탄' : '✓ 공탄'}</span>`).join('')}</div>`
      : '';

    const payout = fmt(bet * 2);
    const profit = fmt(bet);

    if (R.phase === 'idle' || R.phase === 'over') {
      const resultHTML = R.result
        ? `<div class="mg-res mgrr-res ${R.result.win ? 'win' : 'lose'}"><b>${R.result.win ? `+${profit} CHIPS` : `-${fmt(R.result.bet)} CHIPS`}</b><span>${esc(R.result.msg || '')}</span></div>`
        : `<div class="mg-hint">1판 시작 시 남은 횟수 1회 차감 · 현재 <b>${rem}/30</b></div>`;
      stEl.innerHTML = `${resultHTML}${R.result ? chambersHTML : ''}${historyHTML}
        <div class="mgrr-payout"><span>승리 시</span><b class="tabular">+${profit} CHIPS</b><small>배팅금 ${fmt(bet)} ×2 지급 · 실탄 ${rrLive}발 장전</small></div>`;
      acEl.innerHTML = `<button type="button" class="btn btn-gold btn-lg" data-act="rr-start" ${rem <= 0 || state.chips < bet ? 'disabled' : ''}>${rem <= 0 ? '오늘 횟수 소진' : state.chips < bet ? '칩 부족' : `${fmt(bet)} 배팅하고 시작 ▶`}</button>`;
      return;
    }

    // --- live round: big turn badge + one-line status banner + probability + history ---
    const isMine = R.turn === 'player';
    const last = fired.length ? fired[fired.length - 1] : null;
    let bannerText = `실탄 ${R.live}발 장전 — ${isMine ? '방아쇠를 당겨라!' : 'AI가 방아쇠를 당긴다…'}`;
    let bannerKind = 'idle';
    if (last) {
      if (last.kind === 'L') {
        bannerText = last.who === 'player' ? '방금: 나 — 실탄 격발! (패배)' : '방금: AI — 실탄 격발! (승리)';
        bannerKind = last.who === 'player' ? 'bad' : 'good';
      } else {
        bannerText = last.who === 'player' ? '방금: 나 — 공탄 찰칵! (생존)' : '방금: AI — 공탄 찰칵! (AI 생존)';
        bannerKind = last.who === 'player' ? 'good' : 'warn';
      }
    }
    stEl.innerHTML = `
      <div class="mgrr-top">
        <span class="mgrr-turn ${isMine ? 'mine' : 'ai'}">${isMine ? icon('user', 14) : icon('revolver', 14)} ${isMine ? '내 차례' : 'AI 차례'}</span>
        <span class="mgrr-banner ${bannerKind}">${bannerText}</span>
      </div>
      ${chambersHTML}
      <div class="mgrr-prob">
        <div class="mgrr-prob-main"><small>다음 발 실탄 확률</small><b class="tabular">${pct}<i>%</i></b></div>
        <div class="mgrr-prob-sub"><span>${left}/6 남음</span><span>실탄 <b>${liveLeft}발</b></span><span>공탄 <b>${left - liveLeft}발</b></span></div>
      </div>
      ${historyHTML}
      <div class="mgrr-payout"><span>승리 시</span><b class="tabular">+${profit} CHIPS</b><small>배팅금 ${fmt(bet)} ×2</small></div>`;
    acEl.innerHTML = `
      <button type="button" class="btn btn-crimson btn-lg mgrr-pull" data-act="rr-pull" ${R.busy || R.turn !== 'player' ? 'disabled' : ''}>${icon('shotgun', 14)} 방아쇠 당기기 <small>${R.turn === 'player' ? (R.busy ? '당기는 중…' : `실탄 확률 ${pct}% · 도박!`) : 'AI 차례 대기'}</small></button>`;
  }

  function refreshQuota() {
    const q = root.querySelector('#mgQuota');
    if (q) q.innerHTML = `${icon('bolt', 12)} 남은 횟수 <b class="tabular">${state.minigameRemaining()}/30</b>`;
  }

  // ---------------- Hi-Low logic ----------------
  async function hiloStart() {
    if (H.busy) return;
    if (state.minigameRemaining() <= 0) { toast('오늘 미니게임 횟수(30회)를 다 썼어요 — 내일 00:00 KST에 다시!', 'warn'); audio.error(); return; }
    if (state.chips < bet) { toast('칩이 부족해요!', 'warn'); audio.error(); return; }
    state.take(bet);
    state.consumeMinigame(1);
    H.deck = freshDeck();
    H.cur = H.deck.pop();
    H.streak = 0;
    H.pot = bet;
    H.lastNext = null;
    H.result = null;
    H.phase = 'play';
    H.busy = false;
    audio.cardShuffle();
    if (cardStage) {
      await cardStage.showCard(cardName(H.cur), { flip: true, slot: 0 });
      cardStage.showBack(1);
    }
    render();
    renderHiloPanel();
    refreshQuota();
  }

  async function hiloPick(dir) {
    if (H.phase !== 'play' || H.busy) return;
    H.busy = true;
    audio.cardFlip();
    const next = H.deck.pop();
    H.lastNext = next;
    if (cardStage) await cardStage.showCard(cardName(next), { flip: true, slot: 1 });
    const win = dir === 'high' ? next.r > H.cur.r : next.r < H.cur.r;
    if (win) {
      H.streak += 1;
      H.pot = bet * hiloMult(H.streak);
      H.cur = next;
      H.lastNext = null;
      audio.chip();
      fx.float(`×${hiloMult(H.streak).toFixed(2)} · ${H.streak}연승!`, fx.w / 2, fx.h * 0.36, { color: '#7fffb0', size: 26 });
      if (H.streak >= 10) {
        // max multiplier reached → auto bank
        H.busy = false;
        return hiloCash();
      }
      // keep going: move revealed card into slot 0, new back into slot 1
      if (cardStage) { cardStage._clear(); cardStage.showCard(cardName(H.cur), { flip: false, slot: 0 }); cardStage.showBack(1); }
      H.busy = false;
      H.phase = 'play';
      renderHiloPanel();
    } else {
      H.busy = false;
      H.phase = 'over';
      H.result = { win: false, profit: -bet, bet, msg: `${cardLabel(H.cur)} → ${cardLabel(next)} · 아쉽게 패배!` };
      audio.lose();
      fx.shake('sm');
      state.recordRound({ game: 'hi-lo', net: -bet, note: `하이로우 ${H.streak}연승 후 패배 · ${cardLabel(H.cur)}→${cardLabel(next)}`, win: false });
      render();
      renderHiloPanel();
      refreshQuota();
    }
  }

  function hiloCash() {
    if (H.phase !== 'play' || H.streak <= 0) return;
    const payout = Math.round(H.pot);
    state.payout(payout);
    const profit = payout - bet;
    state.recordRound({ game: 'hi-lo', net: profit, note: `하이로우 ${H.streak}연승 정산 ×${hiloMult(H.streak).toFixed(2)}`, win: true, extra: { best: hiloMult(H.streak) } });
    H.phase = 'over';
    H.result = { win: true, profit, bet, msg: `${H.streak}연승 · ×${hiloMult(H.streak).toFixed(2)} 정산 완료!` };
    audio.cashout();
    fx.burst(fx.w / 2, fx.h * 0.4, { count: 26, colors: ['#ffe1a1', '#f2c46d', '#7fffb0'], speed: [2, 7] });
    render();
    renderHiloPanel();
    refreshQuota();
  }

  // ---------------- Russian Roulette logic ----------------
  function rrStart() {
    if (R.phase === 'play') return;
    if (state.minigameRemaining() <= 0) { toast('오늘 미니게임 횟수(30회)를 다 썼어요 — 내일 00:00 KST에 다시!', 'warn'); audio.error(); return; }
    if (state.chips < bet) { toast('칩이 부족해요!', 'warn'); audio.error(); return; }
    state.take(bet);
    state.consumeMinigame(1);
    const arr = [...Array(rrLive).fill('L'), ...Array(6 - rrLive).fill('B')];
    for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; }
    R.chambers = arr;
    R.live = rrLive;
    R.turn = 'player';
    R.busy = false;
    R.fired = [];
    R.result = null;
    R.phase = 'play';
    if (revStage) revStage.spinCylinder();
    audio.mechRattle();
    render();
    renderRrPanel();
    refreshQuota();
  }

  async function rrPull() {
    if (R.phase !== 'play' || R.busy || R.turn !== 'player') return;
    R.busy = true;
    renderRrPanel();
    if (revStage) revStage.spinCylinder();
    audio.mechTick(1);
    if (!(await scope.wait(420))) return;
    const shot = R.chambers.pop();
    if (shot === 'L') {
      if (revStage) revStage.fire();
      audio.boom(false);
      try { audio.cutForHit(0.8, { heartbeat: false }); } catch (_) {}
      fx.flash('crimson-edge'); fx.shake('lg');
      R.fired.push({ who: 'player', kind: 'L' });
      R.phase = 'over'; R.busy = false;
      R.result = { win: false, profit: -bet, bet, msg: '실탄에 당했다… 배팅금 몰수' };
      audio.lose();
      state.recordRound({ game: 'russian-roulette', net: -bet, note: `러시안 룰렛 실탄 피격 · 실탄 ${rrLive}발`, win: false });
      render(); renderRrPanel(); refreshQuota();
      return;
    }
    audio.mechClick();
    R.fired.push({ who: 'player', kind: 'B' });
    R.busy = false;
    R.turn = 'ai';
    renderRrPanel();
    if (!(await scope.wait(780))) return;
    // AI turn
    R.busy = true;
    renderRrPanel();
    if (revStage) revStage.spinCylinder();
    audio.mechTick(0.9);
    if (!(await scope.wait(520))) return;
    const aiShot = R.chambers.pop();
    if (aiShot === 'L') {
      if (revStage) revStage.fire();
      audio.boom(false);
      fx.flash('gold'); fx.shake('sm');
      R.fired.push({ who: 'ai', kind: 'L' });
      R.phase = 'over'; R.busy = false;
      const payout = bet * 2;
      state.payout(payout);
      R.result = { win: true, profit: bet, bet, msg: 'AI가 먼저 실탄을 맞았다! 배팅금 ×2 지급' };
      audio.win(); audio.cashout();
      state.recordRound({ game: 'russian-roulette', net: bet, note: `러시안 룰렛 승리 ×2 · 실탄 ${rrLive}발`, win: true });
      fx.burst(fx.w / 2, fx.h * 0.4, { count: 26, colors: ['#ffe1a1', '#f2c46d', '#fff'], speed: [2, 7] });
      render(); renderRrPanel(); refreshQuota();
      return;
    }
    audio.mechClick();
    R.fired.push({ who: 'ai', kind: 'B' });
    R.busy = false;
    if (R.chambers.length <= 0) {
      // extremely rare: all chambers fired blank — treat as refund
      R.phase = 'over';
      state.payout(bet);
      R.result = { win: false, profit: 0, bet, msg: '6발 모두 공탄?! 배팅금 반환' };
      render(); renderRrPanel(); refreshQuota();
      return;
    }
    R.turn = 'player';
    renderRrPanel();
  }

  scope.on(root, 'click', (e) => {
    audio.unlock();
    const t = e.target.closest('[data-tab]');
    if (t) {
      audio.click();
      const next = t.getAttribute('data-tab');
      if (next !== tab) { tab = next; render(); }
      return;
    }
    const betBtn = e.target.closest('[data-bet]');
    if (betBtn && !betBtn.disabled) { audio.click(); bet = Number(betBtn.getAttribute('data-bet')); render(); return; }
    const liveBtn = e.target.closest('[data-live]');
    if (liveBtn && !liveBtn.disabled) { audio.click(); rrLive = Number(liveBtn.getAttribute('data-live')); render(); return; }
    const act = e.target.closest('[data-act]');
    if (!act || act.disabled) return;
    const a = act.getAttribute('data-act');
    if (a === 'back') { audio.click(); ctx.go('#/lobby'); return; }
    if (a === 'hilo-start') { audio.click(); hiloStart(); return; }
    if (a === 'hilo-high') { hiloPick('high'); return; }
    if (a === 'hilo-low') { hiloPick('low'); return; }
    if (a === 'hilo-cash') { audio.click(); hiloCash(); return; }
    if (a === 'rr-start') { audio.click(); rrStart(); return; }
    if (a === 'rr-pull') { rrPull(); return; }
  });

  render();

  return {
    name: 'minigames',
    destroy() {
      if (cardStage) { try { cardStage.destroy(); } catch (_) {} }
      if (revStage) { try { revStage.destroy(); } catch (_) {} }
      scope.destroy();
    },
    debug() {
      return {
        screen: 'minigames', tab, bet, rrLive,
        remaining: state.minigameRemaining(), chips: state.chips,
        hilo: { phase: H.phase, streak: H.streak, pot: H.pot, cur: H.cur, result: H.result, deck: (H.deck || []).length },
        rr: { phase: R.phase, turn: R.turn, chambers: (R.chambers || []).slice(), result: R.result, fired: (R.fired || []).slice() },
        stage: cardStage ? { kind: 'cards', ready: !!cardStage.ready, children: cardStage.holder.children.length, slots: cardStage.holder.children.map((c) => c.userData.slot), theme: cardStage.theme, meshCount: cardStage._cardMeshes ? cardStage._cardMeshes.size : -1 } : revStage ? { kind: 'revolver', ready: !!revStage.ready } : null,
      };
    },
  };
}
