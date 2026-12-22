// BLUFF CLUB — GAME 03: INDIAN POKER (인디언 포커)
// 1v1 or 3-player. You see everyone's forehead card except your own. CHECK / BET / RAISE / CALL / FOLD.
// Folding a 10 costs a penalty (one bet unit added to the pot).

import { createScope, clamp, esc, fmt, signed, shuffle, randInt, pick } from '../core/util.js';
import { icon } from '../core/icons.js';
import { RULES, toast } from '../core/ui.js';

const BOTS = [
  { name: 'BLUFF BARON', kr: '블러프 남작', mark: 'BB', aggr: 0.72, style: 'baron' },
  { name: 'CALM KIM', kr: '냉정한 김', mark: 'CK', aggr: 0.3, style: 'kim' },
  { name: 'ALL-IN ANNIE', kr: '올인 애니', mark: 'AA', aggr: 0.85, style: 'annie' },
];
const MAX_RAISES = 3;

export function mountIndianPoker(root, ctx, query = {}) {
  const { state, audio, fx } = ctx;
  const scope = createScope();

  const P = {
    phase: 'setup', // setup | bet | showdown | roundEnd
    settings: { players: 2, ante: 200 },
    players: [],
    pot: 0,
    currentBet: 0,
    raises: 0,
    unit: 200,
    turn: 0,
    pending: [],
    dealer: 0,
    roundNo: 0,
    log: [],
    thinkingId: null,
    foldReveal: null,
    result: null,
    settled: false,
    roundCost: 0,
  };

  const nm = (p) => (p.human ? 'YOU' : p.name);

  function gbarHTML() {
    return `<div class="gbar">
      <button class="btn btn-ghost btn-sm gbar-back" type="button" data-act="back">${icon('arrowLeft', 14)} <span>LOBBY</span></button>
      <div class="gbar-title"><span class="en">INDIAN POKER</span><small>인디언 포커</small></div>
      <span class="gbar-chips">${icon('coin', 13)} <b class="tabular">${fmt(state.chips)}</b></span>
      <button class="icon-btn gbar-help" type="button" data-act="help" aria-label="게임 방법">${icon('help', 18)}</button>
    </div>`;
  }

  // ---------------- SETUP ----------------

  function renderSetup() {
    P.phase = 'setup';
    const s = P.settings;
    const unit = s.ante;
    const seg = (key, val, label, sub) =>
      `<button type="button" class="seg-btn ${String(s[key]) === String(val) ? 'active' : ''}" data-act="set" data-key="${key}" data-v="${val}"><b>${label}</b><small>${sub}</small></button>`;
    const poor = state.chips < s.ante;
    root.innerHTML = `
    <section class="game ip">
      ${gbarHTML()}
      <div class="setup-wrap felt">
        <div class="setup-card">
          <div class="setup-kicker">GAME SETUP · 게임 설정</div>
          <h2 class="setup-title en">INDIAN <em>POKER</em></h2>
          <p class="setup-desc">상대 카드는 보이는데 내 카드만 안 보인다? 눈치와 베팅으로 판돈을 챙겨라!</p>
          <div class="setup-row">
            <span class="setup-label">참가 인원</span>
            <div class="seg">
              ${seg('players', 2, '1 vs 1', 'YOU vs AI 1')}
              ${seg('players', 3, '3인전', 'YOU vs AI 2')}
            </div>
          </div>
          <div class="setup-row">
            <span class="setup-label">안티 · 베팅 단위</span>
            <div class="seg">
              ${seg('ante', 100, '100', '가볍게')}
              ${seg('ante', 200, '200', '기본')}
              ${seg('ante', 500, '500', '하이롤')}
            </div>
          </div>
          <div class="setup-foot">
            <span class="setup-pot">첫 판돈 <b class="tabular">${fmt(unit * s.players)}</b> CHIPS <small>(안티 ${fmt(unit)} × ${s.players})</small></span>
            <div class="setup-btns">
              <button type="button" class="btn btn-ghost btn-lg" data-act="instant">${icon('bolt', 15)} INSTANT PLAY</button>
              <button type="button" class="btn btn-gold btn-lg" data-act="start" ${poor ? 'disabled' : ''}>START GAME ${icon('arrowRight', 15)}</button>
            </div>
          </div>
          ${poor ? `<p class="setup-warn">${icon('shield', 13)} 칩이 부족해요. 로비에서 일일 보너스를 받아가세요.</p>` : ''}
        </div>
      </div>
    </section>`;
  }

  // ---------------- HAND FLOW ----------------

  function buildPlayers() {
    const n = P.settings.players;
    P.players = [
      { id: 0, human: true, name: state.nickname, kr: 'YOU', mark: 'YOU', aggr: 0.5, style: 'you', card: 0, committed: 0, folded: false },
      ...BOTS.slice(0, n - 1).map((b, i) => ({
        id: i + 1,
        human: false,
        name: b.name,
        kr: b.kr,
        mark: b.mark,
        aggr: b.aggr,
        style: b.style,
        card: 0,
        committed: 0,
        folded: false,
      })),
    ];
  }

  function startHand() {
    const ante = P.settings.ante;
    if (!P.players.length) buildPlayers();
    if (state.chips < ante) {
      toast('칩이 부족해요 — 일일 보너스를 받아가세요!', 'warn');
      renderSetup();
      return;
    }
    P.unit = ante;
    P.roundNo += 1;
    state.take(ante);
    P.roundCost = ante;

    // 20-card deck: ranks 1..10, two copies each
    const deck = shuffle([1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10]);
    for (const p of P.players) {
      p.card = deck.pop();
      p.committed = ante;
      p.folded = false;
    }
    P.pot = ante * P.players.length;
    P.currentBet = ante;
    P.raises = 0;
    P.pending = P.players.map((p) => p.id);
    P.turn = (P.dealer + 1) % P.players.length;
    P.log = [`${P.players.length}인 판 시작 · 안티 ${fmt(ante)}씩`];
    P.thinkingId = null;
    P.foldReveal = null;
    P.result = null;
    P.settled = false;
    P.phase = 'bet';
    audio.cardDeal();
    audio.chip(0, 3);
    renderAll();
    if (P.turn !== 0) scheduleAI(P.turn);
    else audio.heartbeat();
  }

  function activeOthers(actorId) {
    return P.players.filter((p) => p.id !== actorId && !p.folded).map((p) => p.id);
  }

  function nextPendingAfter(actorId) {
    const n = P.players.length;
    for (let k = 1; k <= n; k++) {
      const idx = (actorId + k) % n;
      if (P.pending.includes(idx) && !P.players[idx].folded) return idx;
    }
    return P.pending[0];
  }

  function pay(p, amount) {
    const amt = Math.max(0, Math.round(amount));
    if (amt <= 0) return;
    if (p.human) {
      const actual = Math.min(amt, state.chips);
      state.take(actual);
      p.committed += actual;
      P.pot += actual;
      P.roundCost += actual;
    } else {
      p.committed += amt;
      P.pot += amt;
    }
  }

  function applyAction(actorId, action) {
    if (P.phase !== 'bet' || P.turn !== actorId) return;
    const p = P.players[actorId];
    if (!p || p.folded) return;
    const toCall = P.currentBet - p.committed;
    const canRaise = P.raises < MAX_RAISES;

    if (action === 'fold') {
      p.folded = true;
      P.pending = P.pending.filter((id) => id !== actorId);
      audio.cardFlip();
      let penalty = 0;
      if (p.card === 10) {
        penalty = P.unit;
        pay(p, penalty);
        audio.error();
        fx.shake('sm');
        fx.flash('red');
      }
      P.foldReveal = { pid: p.id, card: p.card, penalty };
      P.log.unshift(p.card === 10 ? `${nm(p)} 10을 들고 FOLD! 페널티 +${fmt(penalty)}` : `${nm(p)} FOLD (카드 ${p.card})`);
      P.thinkingId = null;
      renderAll();
      const active = P.players.filter((x) => !x.folded);
      if (active.length === 1) {
        endByFold(active[0].id);
      } else if (P.pending.length === 0) {
        startShowdown();
      } else {
        P.turn = nextPendingAfter(actorId);
        renderAll();
        if (P.turn !== 0) scheduleAI(P.turn);
      }
      return;
    }

    if (action === 'check') {
      if (toCall !== 0) return;
      P.pending = P.pending.filter((id) => id !== actorId);
      P.log.unshift(`${nm(p)} CHECK`);
      audio.tick();
    } else if (action === 'call') {
      if (toCall <= 0) return;
      pay(p, toCall);
      P.pending = P.pending.filter((id) => id !== actorId);
      P.log.unshift(`${nm(p)} CALL ${fmt(toCall)}`);
      audio.chip(0, 2);
    } else if (action === 'bet') {
      if (toCall !== 0 || !canRaise) return;
      pay(p, P.unit);
      P.currentBet = p.committed;
      P.raises += 1;
      P.pending = activeOthers(actorId);
      P.log.unshift(`${nm(p)} BET ${fmt(P.unit)} → ${fmt(P.currentBet)}`);
      audio.chip(0, 3);
    } else if (action === 'raise') {
      if (toCall <= 0 || !canRaise) return;
      pay(p, toCall + P.unit);
      P.currentBet = p.committed;
      P.raises += 1;
      P.pending = activeOthers(actorId);
      P.log.unshift(`${nm(p)} RAISE → ${fmt(P.currentBet)}`);
      audio.chip(0, 4);
      fx.shake('sm');
    } else {
      return;
    }

    P.thinkingId = null;
    renderAll();

    const active = P.players.filter((x) => !x.folded);
    if (active.length === 1) {
      endByFold(active[0].id);
      return;
    }
    if (P.pending.length === 0) {
      startShowdown();
      return;
    }
    P.turn = nextPendingAfter(actorId);
    renderAll();
    if (P.turn !== 0) scheduleAI(P.turn);
    else audio.thump();
  }

  function endByFold(winnerId) {
    const winner = P.players[winnerId];
    const shares = {};
    shares[winnerId] = P.pot;
    P.result = {
      reason: 'fold',
      winners: [winnerId],
      shares,
      cards: P.players.map((p) => p.card),
      folded: P.players.map((p) => p.folded),
      foldReveal: P.foldReveal,
    };
    settleResult();
  }

  function startShowdown() {
    P.phase = 'showdown';
    P.thinkingId = null;
    renderAll();
    audio.heartbeat();
    setTimeout(() => {
      if (!scope.alive || P.phase !== 'showdown') return;
      audio.heartbeat();
    }, 450);

    (async () => {
      if (!(await scope.wait(520))) return;
      if (P.phase !== 'showdown') return;
      // flip human card (if still in the hand)
      const human = P.players[0];
      const el = root.querySelector('.ip-selfcard');
      if (el) el.classList.add('flipped');
      audio.cardFlip();
      const rect = el ? el.getBoundingClientRect() : null;
      if (rect) fx.burst(rect.left + rect.width / 2, rect.top + rect.height / 2, { count: 16, colors: ['#ffe1a1', '#e5484d', '#ffffff'], speed: [1.5, 6] });
      if (!(await scope.wait(620))) return;
      if (P.phase !== 'showdown') return;

      const active = P.players.filter((p) => !p.folded);
      const best = Math.max(...active.map((p) => p.card));
      const winners = active.filter((p) => p.card === best).map((p) => p.id);
      const shares = {};
      const each = Math.floor(P.pot / winners.length);
      let rem = P.pot - each * winners.length;
      winners.forEach((id) => {
        shares[id] = each + (rem > 0 ? 1 : 0);
        if (rem > 0) rem -= 1;
      });
      P.result = {
        reason: 'showdown',
        winners,
        shares,
        cards: P.players.map((p) => p.card),
        folded: P.players.map((p) => p.folded),
      };
      settleResult();
    })();
  }

  function settleResult() {
    if (P.settled || !P.result) return;
    P.settled = true;
    const human = P.players[0];
    const share = P.result.shares[0] || 0;
    const invested = human.committed;
    if (share > 0) state.payout(share);
    const net = share - invested;
    const won = share > 0;
    const r = P.result;
    let note;
    if (r.reason === 'fold') {
      if (r.winners[0] === 0) note = `모두 폴드! 판돈 ${fmt(share)} 획득`;
      else note = `FOLD — ${fmt(invested)} 잃음${r.foldReveal && r.foldReveal.pid === 0 && r.foldReveal.penalty ? ' (10 페널티 포함)' : ''}`;
    } else {
      const myCard = r.cards[0];
      const bestOther = Math.max(...r.cards.filter((_, i) => i !== 0));
      if (won) note = `SHOWDOWN 승리! ${myCard} > ${bestOther} · 순 ${signed(net)}`;
      else note = `SHOWDOWN 패배 · ${myCard} < ${bestOther} · 순 ${signed(net)}`;
    }
    state.recordRound({
      game: 'indian-poker',
      net,
      note,
      win: won,
      extra: { best: net > 0 ? net : 0 },
    });
    if (won) {
      audio.win();
      fx.confetti(['#f2c46d', '#ffe1a1', '#e5484d', '#ffffff']);
      fx.coinsFrom(fx.w / 2, fx.h * 0.5, '#chipPill', 16);
      fx.shake('sm');
    } else {
      audio.lose();
      fx.flash('red');
      fx.shake('sm');
    }
    P.phase = 'roundEnd';
    renderAll();
  }

  // ---------------- AI ----------------

  function aiDecide(p) {
    const othersActive = P.players.filter((o) => o.id !== p.id && !o.folded);
    const maxOther = Math.max(...othersActive.map((o) => o.card));
    const visible = P.players.filter((o) => o.id !== p.id).map((o) => o.card);
    const seenCount = {};
    for (let r = 1; r <= 10; r++) seenCount[r] = 2;
    visible.forEach((r) => (seenCount[r] = Math.max(0, seenCount[r] - 1)));
    const unseenN = 20 - visible.length;
    let better = 0;
    for (let r = maxOther + 1; r <= 10; r++) better += seenCount[r];
    const tie = seenCount[maxOther] || 0;
    const pWin = (better + 0.5 * tie) / Math.max(1, unseenN);
    const toCall = P.currentBet - p.committed;
    const canRaise = P.raises < MAX_RAISES;
    const aggr = p.aggr || 0.5;
    const potOdds = toCall > 0 ? toCall / (P.pot + toCall) : 0;
    const noise = Math.random();

    if (toCall > 0) {
      // facing a bet
      if (pWin < potOdds + 0.04 - aggr * 0.03 || pWin < 0.12 + noise * 0.04) {
        // occasional bluff-raise
        if (canRaise && pWin > 0.18 && noise < 0.04 + aggr * 0.05) return 'raise';
        return 'fold';
      }
      if (canRaise && pWin > 0.62 && Math.random() < 0.4 + aggr * 0.35) return 'raise';
      return 'call';
    }
    // no bet to call
    if (pWin > 0.66 && canRaise && Math.random() < 0.55 + aggr * 0.3) return 'bet';
    if (pWin > 0.5 && canRaise && Math.random() < 0.25) return 'bet';
    if (pWin < 0.4 && canRaise && Math.random() < 0.07 + aggr * 0.1) return 'bet';
    return 'check';
  }

  function scheduleAI(id) {
    P.thinkingId = id;
    renderAll();
    audio.thump();
    scope.wait(780 + randInt(420)).then((ok) => {
      if (!ok || !scope.alive) return;
      if (P.phase !== 'bet' || P.turn !== id) return;
      const p = P.players[id];
      if (!p || p.folded) return;
      const act = aiDecide(p);
      applyAction(id, act);
    });
  }

  // ---------------- HUMAN ACTION ----------------

  function humanAct(action) {
    if (P.phase !== 'bet' || P.turn !== 0 || P.players[0].folded) return;
    const p = P.players[0];
    const toCall = P.currentBet - p.committed;
    if (action === 'fold') {
      applyAction(0, 'fold');
    } else if (action === 'check') {
      if (toCall !== 0) return;
      applyAction(0, 'check');
    } else if (action === 'call') {
      if (toCall <= 0 || state.chips < toCall) return;
      applyAction(0, 'call');
    } else if (action === 'bet') {
      if (toCall !== 0 || P.raises >= MAX_RAISES || state.chips < P.unit) return;
      applyAction(0, 'bet');
    } else if (action === 'raise') {
      if (toCall <= 0 || P.raises >= MAX_RAISES || state.chips < toCall + P.unit) return;
      applyAction(0, 'raise');
    }
  }

  // ---------------- RENDER ----------------

  function oppHTML(p) {
    const activeTurn = P.phase === 'bet' && P.turn === p.id && !p.folded;
    return `<div class="ip-opp ${activeTurn ? 'active' : ''} ${p.folded ? 'folded' : ''}" data-pid="${p.id}">
      <div class="ip-opp-cardwrap">
        <div class="ip-rankcard ${p.card === 10 ? 'ten' : ''}">
          <span class="ip-rank-num tabular">${p.card}</span>
          <span class="ip-rank-sub en">${p.card === 10 ? 'CROWN' : 'CARD'}</span>
        </div>
        ${p.folded ? '<span class="fold-stamp en">FOLD</span>' : ''}
      </div>
      <div class="ip-opp-meta">
        <b class="opp-name en">${esc(p.human ? state.nickname : p.name)}</b>
        <small>${p.human ? 'YOU' : esc(p.kr)} · ${icon('coin', 11)} <span class="tabular">${fmt(p.committed)}</span></small>
      </div>
      ${activeTurn ? `<div class="ip-think">생각 중<i>.</i><i>.</i><i>.</i></div>` : ''}
    </div>`;
  }

  function selfCardHTML() {
    const human = P.players[0];
    const revealed = human.folded || (P.phase === 'roundEnd' && P.result) || P.foldReveal && P.foldReveal.pid === 0;
    const flipped = P.phase === 'showdown' || revealed;
    const cardInner = `<div class="ip-rankcard ${human.card === 10 ? 'ten' : ''}">
        <span class="ip-rank-num tabular">${human.card}</span>
        <span class="ip-rank-sub en">${human.card === 10 ? 'CROWN' : 'CARD'}</span>
      </div>`;
    return `<div class="ip-selfcard ${flipped ? 'flipped' : ''} ${human.folded ? 'folded' : ''}" aria-label="내 카드">
      <div class="ip-flip-in">
        <div class="ip-face back"><span class="ip-q en">?</span><small>MY CARD</small></div>
        <div class="ip-face front">${cardInner}</div>
      </div>
      ${human.folded ? '<span class="fold-stamp en">FOLD</span>' : ''}
    </div>`;
  }

  function actionsHTML() {
    if (P.phase === 'showdown') {
      return `<div class="ip-actions waiting"><div class="ip-waitmsg"><span class="wait-dots"><i></i><i></i><i></i></span> SHOWDOWN — 카드를 뒤집는 중…</div></div>`;
    }
    if (P.phase !== 'bet') return '';
    const me = P.players[0];
    const myTurn = P.turn === 0 && !me.folded;
    if (!myTurn) {
      const tp = P.players[P.turn];
      return `<div class="ip-actions waiting"><div class="ip-waitmsg"><span class="wait-dots"><i></i><i></i><i></i></span> ${tp ? esc(nm(tp)) : ''} 차례… 내 카드를 못 보니 상대 반응을 읽어라!</div></div>`;
    }
    const toCall = P.currentBet - me.committed;
    const canRaise = P.raises < MAX_RAISES;
    const chips = state.chips;
    const callCost = Math.max(0, toCall);
    const raiseCost = toCall + P.unit;
    const betDisabled = !canRaise || chips < P.unit;
    const raiseDisabled = !canRaise || chips < raiseCost;
    const callDisabled = chips < callCost;
    const btn = [];
    btn.push(`<button type="button" class="btn btn-crimson ip-fold" data-act="fold">FOLD <small>포기</small></button>`);
    if (toCall === 0) {
      btn.push(`<button type="button" class="btn btn-dark ip-check" data-act="check">CHECK <small>무료 통과</small></button>`);
      btn.push(`<button type="button" class="btn btn-gold ip-bet" data-act="bet" ${betDisabled ? 'disabled' : ''}>${P.raises >= MAX_RAISES ? 'BET' : 'BET'} <small>${fmt(P.unit)}${!canRaise ? ' · 레이즈 한도' : ''}</small></button>`);
    } else {
      btn.push(`<button type="button" class="btn btn-gold ip-call" data-act="call" ${callDisabled ? 'disabled' : ''}>CALL <small>${fmt(callCost)}${callDisabled ? ' · 칩 부족' : ''}</small></button>`);
      btn.push(`<button type="button" class="btn btn-crimson ip-raise" data-act="raise" ${raiseDisabled ? 'disabled' : ''}>RAISE <small>+${fmt(P.unit)} (${fmt(raiseCost)})${!canRaise ? ' · 한도' : ''}</small></button>`);
    }
    return `<div class="ip-actions myturn"><div class="act-head"><span class="turn-chip">${icon('bolt', 12)} 내 차례</span><span class="act-tip">${toCall > 0 ? `콜 금액 ${fmt(callCost)} · 레이즈 ${P.raises}/${MAX_RAISES}` : `체크하거나 베팅! · 레이즈 ${P.raises}/${MAX_RAISES}`}</span></div><div class="act-btns three">${btn.join('')}</div></div>`;
  }

  function resultHTML() {
    if (P.phase !== 'roundEnd' || !P.result) return '';
    const r = P.result;
    const share = r.shares[0] || 0;
    const net = share - P.players[0].committed;
    const won = share > 0;
    const names = r.winners.map((id) => nm(P.players[id])).join(' · ');
    const cardsTxt = P.players.map((p, i) => `${nm(p)} ${r.cards[i]}`).join('  /  ');
    let line;
    if (r.reason === 'fold') line = `${names} 승리 — 모두 폴드! (${cardsTxt})`;
    else line = `${names} 승리 — ${cardsTxt}`;
    const canNext = state.chips >= P.settings.ante;
    return `<div class="ip-result ${won ? 'win' : 'lose'}">
      <div class="ip-result-main">
        <b class="en">${r.reason === 'fold' ? 'FOLD WIN' : won ? 'SHOWDOWN WIN' : 'SHOWDOWN LOSE'}</b>
        <span class="ip-result-line">${esc(line)}</span>
        <span class="ip-result-net tabular ${net >= 0 ? 'pos' : 'neg'}">${won ? `+${fmt(share)} POT · ` : ''}${signed(net)} CHIPS</span>
      </div>
      <div class="ip-result-btns">
        <button type="button" class="btn btn-gold" data-act="next-hand" ${canNext ? '' : 'disabled'}>다음 판 ${icon('arrowRight', 14)}</button>
        <button type="button" class="btn btn-ghost btn-sm" data-act="lobby">로비로</button>
      </div>
    </div>`;
  }

  function hintText() {
    if (P.phase === 'bet') {
      if (P.turn === 0) return '상대 카드를 보고 베팅을 정하세요! 10을 들고 FOLD하면 페널티!';
      return '상대가 고민 중… 카드가 높은지 낮은지로 상대의 패를 짐작해 보세요!';
    }
    if (P.phase === 'showdown') return '쇼다운! 더 높은 숫자가 판돈을 가져갑니다!';
    return RULES['indian-poker'].hint;
  }

  function renderAll() {
    if (!scope.alive) return;
    if (P.phase === 'setup') {
      renderSetup();
      return;
    }
    const opponents = P.players.filter((p) => !p.human);
    const me = P.players[0];
    const turnLabel =
      P.phase === 'bet'
        ? P.turn === 0
          ? 'YOUR TURN · 내 차례!'
          : `${nm(P.players[P.turn])} 차례`
        : P.phase === 'showdown'
        ? 'SHOWDOWN!'
        : 'ROUND OVER';
    const logHTML = P.log.slice(0, 2).map((l) => `<span class="ip-logline">${esc(l)}</span>`).join('');

    root.innerHTML = `
    <section class="game ip">
      ${gbarHTML()}
      <div class="ip-table felt phase-${P.phase}">
        <div class="ip-hint">${icon('help', 13)} <span>${esc(hintText())}</span></div>
        <div class="ip-opps n${opponents.length}">${opponents.map(oppHTML).join('')}</div>
        <div class="ip-potbar">
          <div class="ip-pot"><small>POT · 판돈</small><b class="tabular">${fmt(P.pot)}</b></div>
          <div class="ip-potmid">
            <span class="ip-betinfo">현재 베팅 <b class="tabular">${fmt(P.currentBet)}</b> · 레이즈 <b class="tabular">${P.raises}/${MAX_RAISES}</b> · 단위 ${fmt(P.unit)}</span>
            <span class="ip-turnpill ${P.phase === 'bet' && P.turn === 0 ? 'me' : ''}">${esc(turnLabel)}</span>
          </div>
          <div class="ip-log">${logHTML}</div>
        </div>
        <div class="ip-self">
          <div class="ip-selfcard-wrap">
            ${selfCardHTML()}
            <span class="ip-self-hint en">MY CARD · 나만 모름</span>
          </div>
          <div class="ip-selfinfo">
            <span class="self-tag en">YOU</span>
            <b class="self-name">${esc(state.nickname)}</b>
            <span class="ip-committed tabular">${icon('coin', 12)} ${fmt(me.committed)} ${me.folded ? '· FOLDED' : ''}</span>
            ${P.phase === 'bet' && P.turn === 0 && !me.folded ? '<span class="ip-yourmove">지금 베팅하세요!</span>' : ''}
          </div>
        </div>
        ${actionsHTML()}
        ${resultHTML()}
      </div>
    </section>`;
  }

  // ---------------- EXIT ----------------

  async function onBack() {
    if (P.phase === 'setup' || P.phase === 'roundEnd') {
      ctx.go('#/lobby');
      return;
    }
    const sunk = P.players[0] ? P.players[0].committed : 0;
    const ok = await ctx.confirm({
      title: '판 포기',
      html: `진행 중인 판을 포기하면 지금까지 건 칩 <b>${fmt(sunk)} CHIPS</b>를 돌려받지 못해요.<br>정말 로비로 나갈까요?`,
      confirmLabel: '포기하고 나가기',
      cancelLabel: '계속하기',
      danger: true,
    });
    if (!ok || !scope.alive) return;
    if (!P.settled && P.players[0]) {
      P.settled = true;
      state.recordRound({ game: 'indian-poker', net: -P.players[0].committed, note: '중도 포기 — 베팅 소멸', win: false });
    }
    ctx.go('#/lobby');
  }

  // ---------------- EVENTS ----------------

  scope.on(root, 'click', (e) => {
    audio.unlock();
    const el = e.target.closest('[data-act]');
    if (!el || el.disabled) return;
    const act = el.getAttribute('data-act');
    if (act === 'back') {
      audio.click();
      onBack();
    } else if (act === 'help') {
      audio.click();
      ctx.openRules('indian-poker');
    } else if (act === 'set') {
      audio.click();
      const key = el.getAttribute('data-key');
      const raw = el.getAttribute('data-v');
      P.settings[key] = Number(raw);
      renderSetup();
    } else if (act === 'start') {
      audio.click();
      buildPlayers();
      startHand();
    } else if (act === 'instant') {
      audio.click();
      P.settings.players = 2;
      P.settings.ante = 200;
      buildPlayers();
      startHand();
    } else if (act === 'fold' || act === 'check' || act === 'call' || act === 'bet' || act === 'raise') {
      humanAct(act);
    } else if (act === 'next-hand') {
      audio.click();
      P.dealer = (P.dealer + 1) % P.players.length;
      startHand();
    } else if (act === 'lobby') {
      audio.click();
      ctx.go('#/lobby');
    }
  });

  // ---------------- BOOT ----------------

  if (query.instant === '1') {
    P.settings.players = 2;
    P.settings.ante = 200;
    buildPlayers();
    startHand();
  } else {
    renderSetup();
  }

  return {
    name: 'indian-poker',
    requestExit: onBack,
    destroy() {
      scope.destroy();
    },
    debug() {
      return {
        screen: 'indian-poker',
        phase: P.phase,
        chips: state.chips,
        turn: P.turn,
        pending: P.pending.slice(),
        currentBet: P.currentBet,
        pot: P.pot,
        raises: P.raises,
        roundCost: P.roundCost,
        players: P.players.map((p) => ({ id: p.id, human: !!p.human, card: p.card, committed: p.committed, folded: p.folded })),
        result: P.result ? { reason: P.result.reason, winners: P.result.winners, shares: P.result.shares, cards: P.result.cards } : null,
        settings: Object.assign({}, P.settings),
      };
    },
  };
}
