// BLUFF CLUB v2.5 — side mini-games hub (#31518/#31560): Hi-Low (3D cards, 4 themes) + Russian Roulette (Colt Python .357)
// Combined daily quota: 30 plays / day (00:00 KST reset) — shared across both games.

import { icon } from '../core/icons.js?v=3.5.3';
import { esc, fmt, createScope } from '../core/util.js?v=3.5.3';
import { toast, confirmDialog } from '../core/ui.js?v=3.5.3';
import { CardStage, RevolverStage } from '../game3d/mini3d.js?v=3.5.3';
import { disposeHomeStage } from '../game3d/home.js?v=3.5.3';
import { freshDeck, hiloMult, cardName, cardLabel, RANK_LABEL, SUIT_SYMBOL } from '../core/rewards.js?v=3.5.3';
import { cardThemeOf, SHOP } from '../core/shop.js?v=3.5.3';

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

  const H = { phase: 'idle', deck: [], cur: null, streak: 0, pot: 0, busy: false, result: null, reveal: null };
  const R = { phase: 'idle', chambers: [], live: 1, turn: 'player', busy: false, fired: [], result: null, shotNo: 0, resultShown: false };
  // v2.7 #33908: administrator account (Singingee) plays the side mini-games WITHOUT the 30/day cap (never advertised publicly).
  const mgUnlimited = () => !!state.isAdmin;
  const mgRemaining = () => (mgUnlimited() ? Infinity : state.minigameRemaining());
  const mgRemTxt = () => (mgUnlimited() ? '∞' : String(mgRemaining()));

  function quotaHTML() {
    const rem = mgRemaining();
    return `<span class="mg-quota ${rem <= 3 ? 'low' : ''}" id="mgQuota">${icon('bolt', 12)} 남은 횟수 <b class="tabular">${mgUnlimited() ? '∞' : rem + '/30'}</b></span>`;
  }

  function render() {
    if (!scope.alive) return;
    const rem = mgRemaining();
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
      <div id="rrResultHost" class="rr-result-host"></div>
    </section>`;
    mountTabBody();
    renderRrResultOverlay();
  }

  function mountTabBody() {
    const body = root.querySelector('#mgBody');
    if (!body) return;
    // v2.7.1 #34374: destroy the CURRENT stage too before rebuilding (render() is called on tab switch) —
    // otherwise every re-render leaked a WebGL context + its 512×716 card textures.
    if (cardStage) { try { cardStage.destroy(); } catch (_) {} cardStage = null; try { if (window.__CARDSTAGE__) delete window.__CARDSTAGE__; } catch (_) {} }
    if (revStage) { try { revStage.destroy(); } catch (_) {} revStage = null; try { if (window.__REVSTAGE__) delete window.__REVSTAGE__; } catch (_) {} }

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
          <p class="mg-desc">다음 카드가 지금 카드보다 <b>높을지(HIGH)</b> / <b>낮을지(LOW)</b> 배팅하세요. 맞힐 때마다 연승 배수가 쭉쭉 오르고, 언제든 <b>[정산]</b>으로 챙길 수 있어요. (같은 숫자 = 무승부 · 다시 선택)</p>
          <div class="mg-bet-row" id="mgBetRow">
            ${BETS.map((b) => `<button type="button" class="mg-bet ${bet === b ? 'active' : ''}" data-bet="${b}" ${H.phase !== 'idle' && H.phase !== 'over' ? 'disabled' : ''}>${fmt(b)}</button>`).join('')}
          </div>
          <div class="mg-status" id="mgStatus"></div>
          <div class="mg-actions" id="mgActions"></div>
        </div>`;
      const stageEl = body.querySelector('#mgStage');
      cardStage = new CardStage(stageEl, { theme });
      try { window.__CARDSTAGE__ = cardStage; } catch (_) {}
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
      try { window.__REVSTAGE__ = revStage; } catch (_) {}
      const hb = document.createElement('div');
      hb.id = 'rrHoldBanner'; hb.className = 'rr-hold-banner'; hb.textContent = '숨을 죽여라…';
      stageEl.appendChild(hb);
      renderRrPanel();
    }
  }

  // v3.5.3 (#39271): state-only updates — bet/live/phase changes used to call render() which destroyed and rebuilt the
  // whole WebGL stage (a fresh context · cards/revolver reload) on every click. Keep the stage alive and repaint UI only.
  function refreshChrome() {
    const c = root.querySelector('#mgChips'); if (c) c.textContent = fmt(state.chips);
    const q = root.querySelector('#mgQuota');
    if (q) { const rem = mgRemaining(); q.classList.toggle('low', rem <= 3); q.innerHTML = `${icon('bolt', 12)} 남은 횟수 <b class="tabular">${mgUnlimited() ? '∞' : rem + '/30'}</b>`; }
  }
  function paintControls() {
    const hiloIdle = H.phase === 'idle' || H.phase === 'over';
    root.querySelectorAll('[data-bet]').forEach((b) => {
      b.classList.toggle('active', Number(b.getAttribute('data-bet')) === bet);
      b.disabled = tab === 'hilo' ? !hiloIdle : R.phase === 'play';
    });
    root.querySelectorAll('[data-live]').forEach((b) => {
      b.classList.toggle('active', Number(b.getAttribute('data-live')) === rrLive);
      b.disabled = R.phase === 'play';
    });
  }
  function queueRrSpin(n) {
    const rv = revStage;
    if (!rv || rv.destroyed) return;
    const go = () => {
      if (!scope.alive || revStage !== rv || rv.destroyed) return;
      if (rv.ready) { try { rv.spinCylinder(n); } catch (_) {} }
      else setTimeout(go, 60);
    };
    setTimeout(go, 60);
  }

  function renderHiloPanel() {
    const stEl = root.querySelector('#mgStatus');
    const acEl = root.querySelector('#mgActions');
    if (!stEl || !acEl) return;
    const rem = mgRemaining();
    if (H.phase === 'idle' || H.phase === 'over') {
      stEl.innerHTML = H.result
        ? `<div class="mg-res ${H.result.win ? 'win' : 'lose'}"><b>${H.result.win ? `+${fmt(H.result.profit)} CHIPS` : `-${fmt(H.result.bet)} CHIPS`}</b><span>${esc(H.result.msg || '')}</span></div>`
        : `<div class="mg-hint">1판 시작 시 남은 횟수 1회 차감 · 현재 <b>${mgUnlimited() ? '∞' : rem + '/30'}</b></div>`;
      acEl.innerHTML = `<button type="button" class="btn btn-gold btn-lg" data-act="hilo-start" ${rem <= 0 || state.chips < bet ? 'disabled' : ''}>${rem <= 0 ? '오늘 횟수 소진' : state.chips < bet ? '칩 부족' : `${fmt(bet)} 배팅하고 시작 ${icon('arrowRight', 14)}`}</button>`;
      return;
    }
    if (H.reveal) {
      // mismatch highlight hold — losing card is fully revealed on the table before the streak ends
      const rv = H.reveal;
      stEl.innerHTML = `<div class="mg-res reveal-lose hl-mismatch-row"><b>${esc(cardLabel(rv.from))} → ${esc(cardLabel(rv.to))}</b><span class="hl-mismatch-tag">${esc(rv.dirKr)} 실패</span><span>카드 공개 — 연승 종료</span></div>`;
      acEl.innerHTML = `<button type="button" class="btn btn-emerald btn-lg" disabled>HIGH <small>더 높게</small></button><button type="button" class="btn btn-crimson btn-lg" disabled>LOW <small>더 낮게</small></button>`;
      return;
    }
    const nextHint = H.cur ? `${cardLabel(H.cur)} (${RANK_LABEL[H.cur.r] || H.cur.r})` : '-';
    const m = H.streak > 0 ? hiloMult(H.streak) : hiloMult(1);
    // v2.7.1 #34503: same-rank tie = PUSH / 무승부 — streak, pot & bet stay untouched
    const pushHTML = H.pushMsg ? `<div class="mg-res hl-push-row"><b>DRAW · 무승부</b><span>${esc(H.pushMsg)}</span></div>` : '';
    stEl.innerHTML = `${pushHTML}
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
    const rem = mgRemaining();
    const left = R.chambers.length;
    const liveLeft = R.chambers.filter((x) => x === 'L').length;
    const fired = R.fired || [];
    const pct = left > 0 ? Math.round((liveLeft / left) * 100) : 0;
    if (revStage) { revStage.setDanger(R.phase === 'play' && left > 0 ? liveLeft / left : 0); if (R.phase !== 'play') revStage.zoomOut(); }

    // 6-chamber visual: already-fired blanks / remaining unknown chambers / LIVE blast
    const chambersHTML = `<div class="mgrr-chambers" aria-label="6발 회전탄창">${Array.from({ length: 6 }, (_, i) => {
      if (i < fired.length) {
        const f = fired[i];
        const who = f.who === 'ai' ? '상대' : '나';
        return f.kind === 'L'
          ? `<span class="mgrr-ch fired live" title="${i + 1}번째 · ${who} 실탄 격발"><i>${icon('close', 12)}</i><small>실탄</small></span>`
          : `<span class="mgrr-ch fired blank" title="${i + 1}번째 · ${who} 공탄"><i>${icon('check', 12)}</i><small>공탄</small></span>`;
      }
      return `<span class="mgrr-ch remain" title="아직 남은 약실"><i>?</i><small>남음</small></span>`;
    }).join('')}</div>`;

    const historyHTML = fired.length
      ? `<div class="mgrr-history" aria-label="턴 히스토리">${fired.map((f, i) => `<span class="mgrr-chip ${f.who} ${f.kind === 'L' ? 'live' : 'blank'}"><b>${i + 1}</b> ${f.who === 'ai' ? '상대' : '나'} ${f.kind === 'L' ? '실탄' : '공탄'}</span>`).join('')}</div>`
      : '';

    const payout = fmt(bet * 2);
    const profit = fmt(bet);

    if (R.phase === 'idle' || R.phase === 'over') {
      const resultHTML = R.result
        ? `<div class="mg-res mgrr-res ${R.result.win ? 'win' : 'lose'}"><b>${R.result.win ? `+${profit} CHIPS` : `-${fmt(R.result.bet)} CHIPS`}</b><span>${esc(R.result.msg || '')}</span></div>`
        : `<div class="mg-hint">1판 시작 시 남은 횟수 1회 차감 · 현재 <b>${mgUnlimited() ? '∞' : rem + '/30'}</b></div>`;
      stEl.innerHTML = `${resultHTML}${R.result ? chambersHTML : ''}${historyHTML}
        <div class="mgrr-payout"><span>승리 시</span><b class="tabular">+${profit} CHIPS</b><small>배팅금 ${fmt(bet)} ×2 지급 · 실탄 ${rrLive}발 장전</small></div>`;
      acEl.innerHTML = `<button type="button" class="btn btn-gold btn-lg" data-act="rr-start" ${rem <= 0 || state.chips < bet ? 'disabled' : ''}>${rem <= 0 ? '오늘 횟수 소진' : state.chips < bet ? '칩 부족' : `${fmt(bet)} 배팅하고 시작 ${icon('arrowRight', 14)}`}</button>`;
      return;
    }

    // --- live round: big turn badge + one-line status banner + probability + history ---
    const isMine = R.turn === 'player';
    const last = fired.length ? fired[fired.length - 1] : null;
    let bannerText = `실탄 ${R.live}발 장전 — ${isMine ? '방아쇠를 당겨라!' : '상대가 방아쇠를 당긴다…'}`;
    let bannerKind = 'idle';
    if (last) {
      if (last.kind === 'L') {
        bannerText = last.who === 'player' ? '방금: 나 — 실탄 격발! (패배)' : '방금: 상대 — 실탄 격발! (승리)';
        bannerKind = last.who === 'player' ? 'bad' : 'good';
      } else {
        bannerText = last.who === 'player' ? '방금: 나 — 공탄 찰칵! (생존)' : '방금: 상대 — 공탄 찰칵! (상대 생존)';
        bannerKind = last.who === 'player' ? 'good' : 'warn';
      }
    }
    stEl.innerHTML = `
      <div class="mgrr-top">
        <span class="mgrr-turn ${isMine ? 'mine' : 'ai'}">${isMine ? icon('user', 14) : icon('revolver', 14)} ${isMine ? '내 차례' : '상대 차례'}</span>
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
      <button type="button" class="btn btn-crimson btn-lg mgrr-pull" data-act="rr-pull" ${R.busy || R.turn !== 'player' ? 'disabled' : ''}>${icon('shotgun', 14)} 방아쇠 당기기 <small>${R.turn === 'player' ? (R.busy ? '당기는 중…' : `실탄 확률 ${pct}% · 도박!`) : '상대 차례 대기'}</small></button>`;
  }

  // v3.1 #35727: full-view high-contrast VICTORY · 승리 / DEFEAT · 패배 result screen (0.35 s after the gunshot SFX)
  function rrResultHTML() {
    const o = R.result;
    const canAgain = mgRemaining() > 0 && state.chips >= (Number(o.bet) || bet);
    const summary = o.win
      ? `상대가 방아쇠 ${o.shotNo}번째에 실탄 — 최후 생존 · 배팅금 ×2 획득`
      : `방아쇠 ${o.shotNo}번째 칸에 실탄 — 배팅금 ${fmt(o.bet)} CHIPS 몰수`;
    return `<div class="rr-over rr-result ${o.win ? 'win' : 'lose'}" id="rrResult" role="alertdialog" aria-live="assertive">
      ${o.win ? '' : '<div class="rr-defeat-vignette" aria-hidden="true"></div>'}
      <div class="rr-res-inner">
        <div class="rr-res-kicker en">RUSSIAN ROULETTE · ${o.win ? 'LAST ONE STANDING' : 'ELIMINATED'}</div>
        <h2 class="rr-res-banner en" id="rrResultBanner">${o.win ? 'VICTORY <em>· 승리</em>' : 'DEFEAT <em>· 패배</em>'}</h2>
        <div class="rr-res-delta tabular ${o.win ? 'pos' : 'neg'}" id="rrResultDelta">${o.win ? `+${fmt(o.profit)} 칩` : `−${fmt(o.bet)} 칩`}</div>
        <p class="rr-res-summary" id="rrResultSummary">${summary}</p>
        <div class="rr-res-btns">
          <button type="button" class="btn btn-gold btn-lg rr-res-again" data-act="rr-again" ${canAgain ? '' : 'disabled'}>${icon('refresh', 16)} 다시 하기</button>
          <button type="button" class="btn btn-ghost btn-lg rr-res-home" data-act="rr-home">${icon('door', 16)} 홈으로</button>
        </div>
        ${canAgain ? '' : `<p class="rr-res-note">${mgRemaining() <= 0 ? '오늘 미니게임 횟수를 다 썼어요 — 내일 00:00 KST에 다시!' : '칩이 부족해요.'}</p>`}
      </div>
    </div>`;
  }
  function renderRrResultOverlay() {
    const host = root.querySelector('#rrResultHost');
    if (!host) return;
    if (tab !== 'rr' || !R.resultShown || !R.result || R.result.draw || R.phase !== 'over') { host.innerHTML = ''; return; }
    host.innerHTML = rrResultHTML();
  }
  function rrRevealResult() {
    const res = R.result;
    if (!res || res.draw) return;
    const resShot = R.shotNo;
    // v3.1 #35727: after the gunshot / trigger SFX → short 0.35 s breath → big VICTORY / DEFEAT banner
    setTimeout(() => {
      if (!scope.alive || R.phase !== 'over' || R.result !== res || R.shotNo !== resShot) return;
      R.resultShown = true;
      renderRrResultOverlay();
    }, Math.max(12, Math.round(350 * ((globalThis.__BLUFF_QA__ && typeof globalThis.__BLUFF_QA__.speed === 'number') ? Math.max(0.01, globalThis.__BLUFF_QA__.speed) : 1))));
  }

  function refreshQuota() {
    const q = root.querySelector('#mgQuota');
    if (q) q.innerHTML = `${icon('bolt', 12)} 남은 횟수 <b class="tabular">${mgUnlimited() ? '∞' : state.minigameRemaining() + '/30'}</b>`;
  }

  // v2.8: floating reward text must stay INSIDE the card stage (never overlap the right-side description panel)
  function stageFloat(text, color = '#7fffb0', size = 26) {
    const host = root.querySelector('#mgStage') || root.querySelector('.mg-stage');
    if (!host) { fx.float(text, fx.w / 2, fx.h * 0.36, { color, size }); return; }
    const el = document.createElement('div');
    el.className = 'mg-stage-float';
    el.textContent = text;
    el.style.color = color;
    el.style.fontSize = `clamp(17px, ${size}px, 7vw)`;
    host.appendChild(el);
    const kill = () => { try { el.remove(); } catch (_) {} };
    el.addEventListener('animationend', kill, { once: true });
    setTimeout(kill, 1500);
  }

  // ---------------- Hi-Low logic ----------------
  async function hiloStart() {
    if (H.busy) return;
    if (!mgUnlimited() && state.minigameRemaining() <= 0) { toast('오늘 미니게임 횟수(30회)를 다 썼어요 — 내일 00:00 KST에 다시!', 'warn'); audio.error(); return; }
    if (state.chips < bet) { toast('칩이 부족해요!', 'warn'); audio.error(); return; }
    state.take(bet);
    if (!mgUnlimited()) state.consumeMinigame(1);
    H.deck = freshDeck();
    H.cur = H.deck.pop();
    H.streak = 0;
    H.pot = bet;
    H.lastNext = null;
    H.result = null;
    H.reveal = null;
    H.pushMsg = null;
    H.phase = 'play';
    H.busy = false;
    audio.cardShuffle();
    if (cardStage) {
      await cardStage.showCard(cardName(H.cur), { flip: true, slot: 0 });
      cardStage.showBack(1);
    }
    if (!scope.alive) return;
    paintControls();
    renderHiloPanel();
    refreshChrome();
  }

  async function hiloPick(dir) {
    if (H.phase !== 'play' || H.busy) return;
    H.busy = true;
    H.pushMsg = null;
    audio.cardFlip();
    let next;
    if (H.forceNext) { next = H.forceNext; H.forceNext = null; } // QA-only deterministic next card (tie/push test)
    else next = H.deck.pop();
    H.lastNext = next;
    // v2.7 #33452: keep slot 0 visible — only slot 1 is replaced (two-card layout stays readable every hand)
    if (cardStage) await cardStage.showCard(cardName(next), { flip: true, slot: 1 });
    const tie = next.r === H.cur.r;
    if (tie) {
      // v2.7.1 #34503: same rank = DRAW / 무승부 (PUSH) — no loss: streak, pot and bet stay, pick again.
      const msg = `${cardLabel(H.cur)} → ${cardLabel(next)} · 무승부 — 다시 선택`;
      H.cur = next;
      H.lastNext = null;
      H.pushMsg = msg;
      if (cardStage) { cardStage.showCard(cardName(H.cur), { flip: false, slot: 0 }); cardStage.showBack(1); }
      audio.matchPing();
      stageFloat('DRAW · 무승부 — 다시 선택', '#ffd65c', 24);
      H.busy = false;
      H.phase = 'play';
      renderHiloPanel();
      return;
    }
    const win = dir === 'high' ? next.r > H.cur.r : next.r < H.cur.r;
    if (win) {
      H.streak += 1;
      H.pot = bet * hiloMult(H.streak);
      H.cur = next;
      H.lastNext = null;
      audio.chip();
      stageFloat(`×${hiloMult(H.streak).toFixed(2)} · ${H.streak}연승!`, '#7fffb0', 26);
      if (H.streak >= 10) {
        // max multiplier reached → auto bank
        H.busy = false;
        return hiloCash();
      }
      // keep going: move revealed card into slot 0, new back into slot 1
      if (cardStage) { cardStage.showCard(cardName(H.cur), { flip: false, slot: 0 }); cardStage.showBack(1); } // v2.7: replace slot 0 only — keep the other card visible
      H.busy = false;
      H.phase = 'play';
      renderHiloPanel();
    } else {
      // v2.7 #33502 / #33452: REVEAL THE LOSING CARD FIRST (~0.7 s mismatch highlight) → then end streak.
      const dirKr = dir === 'high' ? 'HIGH' : 'LOW';
      H.reveal = { dir, dirKr, from: H.cur, to: next, bet, msg: `${cardLabel(H.cur)} → ${cardLabel(next)} · ${dirKr} 실패` };
      try { cardStage.container.classList.add('mismatch'); } catch (_) {}
      audio.lose();
      renderHiloPanel();
      await new Promise((r) => setTimeout(r, 720));
      if (!scope.alive) return;
      try { cardStage.container.classList.remove('mismatch'); } catch (_) {}
      H.reveal = null;
      H.busy = false;
      H.phase = 'over';
      H.result = { win: false, profit: -bet, bet, msg: `${cardLabel(H.cur)} → ${cardLabel(next)} · ${dirKr} 실패` };
      fx.shake('sm');
      state.recordRound({ game: 'hi-lo', net: -bet, note: `하이로우 ${H.streak}연승 후 패배 · ${cardLabel(H.cur)}→${cardLabel(next)} · ${dirKr} 실패`, win: false });
      paintControls();
      renderHiloPanel();
      refreshChrome();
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
    paintControls();
    renderHiloPanel();
    refreshChrome();
  }

  // ---------------- Russian Roulette logic ----------------
  function rrStart() {
    if (R.phase === 'play') return;
    if (!mgUnlimited() && state.minigameRemaining() <= 0) { toast('오늘 미니게임 횟수(30회)를 다 썼어요 — 내일 00:00 KST에 다시!', 'warn'); audio.error(); return; }
    if (state.chips < bet) { toast('칩이 부족해요!', 'warn'); audio.error(); return; }
    state.take(bet);
    if (!mgUnlimited()) state.consumeMinigame(1);
    const arr = [...Array(rrLive).fill('L'), ...Array(6 - rrLive).fill('B')];
    for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; }
    R.chambers = arr;
    R.live = rrLive;
    R.turn = 'player';
    R.busy = false;
    R.fired = [];
    R.result = null;
    R.shotNo = 0;
    R.resultShown = false;
    R.phase = 'play';
    audio.mechRattle();
    queueRrSpin(3); // 3 chambers (180°) — spins the live revolver stage (no stage rebuild)
    paintControls();
    renderRrPanel();
    refreshChrome();
  }

  function rrBanner(on, text) {
    const el = root.querySelector('#rrHoldBanner');
    if (!el) return;
    if (text) el.textContent = text;
    el.classList.toggle('show', !!on);
  }
  function rrShotFlash() {
    try {
      const d = document.createElement('div');
      d.className = 'rr-shot-flash show';
      document.body.appendChild(d);
      setTimeout(() => { try { d.remove(); } catch (_) {} }, 600);
    } catch (_) {}
  }

  // v2.7 #33886: cinematic trigger pull — ① zoom to the cylinder + ② hammer cock & building heartbeat + ③ 1.3 s dead silence → ④ blast/click
  async function rrPull() {
    if (R.phase !== 'play' || R.busy || R.turn !== 'player') return;
    R.busy = true;
    renderRrPanel();
    if (revStage) { revStage.zoomIn(); revStage.cockHammer(); revStage.spinCylinder(1); }
    audio.mechTick(1);
    try { audio.shellClick && audio.shellClick(); } catch (_) {}
    rrBanner(true, '숨을 죽여라…');
    setTimeout(() => { if (scope.alive && R.phase === 'play') { try { audio.heartbeatSfx('fast'); } catch (_) {} } }, 330);
    setTimeout(() => { if (scope.alive && R.phase === 'play') { try { audio.heartbeatSfx('fast'); } catch (_) {} } }, 830);
    if (!(await scope.wait(1320))) return;
    rrBanner(false);
    if (R.phase !== 'play' || R.turn !== 'player' || !R.busy) return;
    const shot = R.chambers.pop();
    R.shotNo += 1;
    if (shot === 'L') {
      if (revStage) { revStage.fire(); revStage.blastPulse(); }
      audio.boom(false);
      try { audio.cutForHit(0.8, { heartbeat: false }); } catch (_) {}
      fx.flash('crimson-edge'); fx.shake('lg');
      rrShotFlash();
      R.fired.push({ who: 'player', kind: 'L' });
      R.phase = 'over'; R.busy = false;
      R.result = { win: false, profit: -bet, bet, shotNo: R.shotNo, msg: `방아쇠 ${R.shotNo}번째 칸에 실탄 — 배팅금 ${fmt(bet)} 몰수` };
      audio.lose();
      state.recordRound({ game: 'russian-roulette', net: -bet, note: `러시안 룰렛 실탄 피격 · 방아쇠 ${R.shotNo}번째 · 실탄 ${rrLive}발`, win: false });
      paintControls(); renderRrPanel(); refreshChrome();
      rrRevealResult();
      return;
    }
    // BLANK: sharp '찰칵' + hammer snaps back + short relieved pulse
    audio.dryFire();
    if (revStage) revStage.releaseHammer();
    fx.flash('gold');
    R.fired.push({ who: 'player', kind: 'B' });
    R.busy = false;
    R.turn = 'ai';
    renderRrPanel();
    if (!(await scope.wait(820))) return;
    // ---- 상대 차례 (same tension beat) ----
    R.busy = true;
    renderRrPanel();
    if (revStage) { revStage.zoomIn(); revStage.cockHammer(); revStage.spinCylinder(1); }
    audio.mechTick(0.9);
    try { audio.shellClick && audio.shellClick(); } catch (_) {}
    rrBanner(true, '상대가 방아쇠를 당긴다…');
    setTimeout(() => { if (scope.alive && R.phase === 'play') { try { audio.heartbeatSfx('fast'); } catch (_) {} } }, 340);
    setTimeout(() => { if (scope.alive && R.phase === 'play') { try { audio.heartbeatSfx('fast'); } catch (_) {} } }, 860);
    if (!(await scope.wait(1360))) return;
    rrBanner(false);
    if (R.phase !== 'play' || !R.busy) return;
    const aiShot = R.chambers.pop();
    R.shotNo += 1;
    if (aiShot === 'L') {
      if (revStage) { revStage.fire(); revStage.blastPulse(); }
      audio.boom(false);
      fx.flash('crimson-edge'); fx.shake('lg');
      rrShotFlash();
      R.fired.push({ who: 'ai', kind: 'L' });
      R.phase = 'over'; R.busy = false;
      const payout = bet * 2;
      state.payout(payout);
      R.result = { win: true, profit: bet, bet, shotNo: R.shotNo, msg: `상대가 방아쇠 ${R.shotNo}번째에 실탄 — 배팅금 ×2 지급` };
      audio.win(); audio.cashout();
      state.recordRound({ game: 'russian-roulette', net: bet, note: `러시안 룰렛 승리 ×2 · 방아쇠 ${R.shotNo}번째 · 실탄 ${rrLive}발`, win: true });
      fx.burst(fx.w / 2, fx.h * 0.4, { count: 26, colors: ['#ffe1a1', '#f2c46d', '#fff'], speed: [2, 7] });
      paintControls(); renderRrPanel(); refreshChrome();
      rrRevealResult();
      return;
    }
    audio.dryFire();
    if (revStage) revStage.releaseHammer();
    fx.flash('gold');
    R.fired.push({ who: 'ai', kind: 'B' });
    R.busy = false;
    if (R.chambers.length <= 0) {
      // extremely rare: all chambers fired blank — treat as refund (draw, no VICTORY/DEFEAT banner)
      R.phase = 'over';
      state.payout(bet);
      R.result = { win: false, draw: true, profit: 0, bet, shotNo: R.shotNo, msg: '6발 모두 공탄?! 배팅금 반환' };
      paintControls(); renderRrPanel(); refreshChrome();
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
    if (betBtn && !betBtn.disabled) { audio.click(); bet = Number(betBtn.getAttribute('data-bet')); paintControls(); renderHiloPanel(); renderRrPanel(); return; }
    const liveBtn = e.target.closest('[data-live]');
    if (liveBtn && !liveBtn.disabled) { audio.click(); rrLive = Number(liveBtn.getAttribute('data-live')); paintControls(); renderRrPanel(); return; }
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
    if (a === 'rr-again') {
      audio.click();
      R.resultShown = false;
      renderRrResultOverlay();
      rrStart();
      return;
    }
    if (a === 'rr-home') { audio.click(); ctx.go('#/lobby'); return; }
  });

  render();

  return {
    name: 'minigames',
    destroy() {
      if (cardStage) { try { cardStage.destroy(); } catch (_) {} }
      if (revStage) { try { revStage.destroy(); } catch (_) {} }
      try { if (window.__CARDSTAGE__) delete window.__CARDSTAGE__; if (window.__REVSTAGE__) delete window.__REVSTAGE__; } catch (_) {}
      scope.destroy();
    },
    debug() {
      return {
        screen: 'minigames', tab, bet, rrLive,
        remaining: mgRemaining(), unlimited: mgUnlimited(), chips: state.chips,
        hilo: { phase: H.phase, streak: H.streak, pot: H.pot, cur: H.cur, next: H.lastNext, result: H.result, reveal: H.reveal, pushMsg: H.pushMsg || null, lastNext: H.lastNext, deck: (H.deck || []).length, cards: cardStage && cardStage.slotInfo ? cardStage.slotInfo() : [] },
        rr: { phase: R.phase, turn: R.turn, chambers: (R.chambers || []).slice(), result: R.result, resultShown: !!R.resultShown, shotNo: R.shotNo, fired: (R.fired || []).slice() },
        stage: cardStage ? { kind: 'cards', ready: !!cardStage.ready, children: cardStage.holder.children.length, slots: cardStage.holder.children.map((c) => c.userData.slot), theme: cardStage.theme, meshCount: cardStage._cardMeshes ? cardStage._cardMeshes.size : -1, tex: cardStage.slotTexInfo ? cardStage.slotTexInfo() : null } : revStage ? { kind: 'revolver', ready: !!revStage.ready, cylAngle: revStage.cylAngleDeg ? +revStage.cylAngleDeg().toFixed(1) : 0, spinCount: revStage.spinCount || 0, cylPending: (revStage._cylQueue || []).length } : null,
      };
    },
    // QA-only: force the next drawn card (deterministic same-rank tie/PUSH regression)
    qaHiloForceNext(card) { H.forceNext = card || null; return true; },
    // v3.1 QA-only: deterministic Russian Roulette state (chambers are drawn from the END via pop())
    qaRrState(patch = {}) {
      if (tab !== 'rr') { tab = 'rr'; render(); }
      if (R.phase !== 'play') rrStart();
      if (R.phase !== 'play') return false;
      if (Array.isArray(patch.chambers)) R.chambers = patch.chambers.slice();
      if (patch.shotNo !== undefined) R.shotNo = Number(patch.shotNo) || 0;
      if (patch.turn) R.turn = patch.turn;
      R.busy = false; R.result = null; R.resultShown = false; R.fired = [];
      if (patch.bet) bet = Number(patch.bet) || bet;
      renderRrPanel(); renderRrResultOverlay();
      return true;
    },
    qaRrDismiss() { R.resultShown = false; renderRrResultOverlay(); return true; },
  };
}
