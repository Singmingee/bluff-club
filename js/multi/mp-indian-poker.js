// BLUFF CLUB — MULTI game: INDIAN POKER (friend room, host-authoritative)
// Host deals the forehead cards and sends each human only the cards they may see (everyone else's).

import { Net } from './net.js?v=3.2.1';
import { createScope, esc, fmt, signed, clamp, randInt, shuffle } from '../core/util.js?v=3.2.1';
import { icon } from '../core/icons.js?v=3.2.1';
import { RULES, toast } from '../core/ui.js?v=3.2.1';
import { indianCardFaceHTML } from '../core/cards.js?v=3.2.1';
import { mpHeaderHTML, settleOnce, leaveMp } from './common.js?v=3.2.1';

const BOTS = [
  { name: 'BLUFF BARON', titleId: 'master', aggr: 0.72 },
  { name: 'CALM KIM', titleId: 'rookie', aggr: 0.3 },
  { name: 'ALL-IN ANNIE', titleId: 'allin', aggr: 0.85 },
];
const MAX_RAISES = 3;

export function mountMpIndianPoker(root, ctx, opts = {}) {
  const { state, audio, fx } = ctx;
  const scope = createScope();
  const pid = Net.getPid();
  const code = opts.code || Net.getCode();
  const startRoom = Net.getRoom() || {};
  const ante = Number(startRoom.ante) || 200;
  const maxPlayers = clamp(Number(startRoom.maxPlayers) || 3, 2, 4);
  const fillBots = !!startRoom.fillBots;

  let lastSig = '';
  let lastPrivSig = '';
  let pending = false;
  let inTick = false;
  let lastPhase = '';
  let lastRoundKey = '';

  const host = {
    on: false,
    hostPid: null,
    gameNo: 1,
    roundNo: 0,
    order: [],
    players: {},
    hands: {},
    dealerIdx: 0,
    turn: 0,
    pending: [],
    currentBet: 0,
    raises: 0,
    pot: 0,
    log: [],
    showdown: null,
    botToken: 0,
    nextToken: 0,
    current: null,
    rev: 0,
  };

  // ================= HOST ENGINE =================

  function publish(extra = {}) {
    host.rev += 1;
    const st = Object.assign(
      {
        gameNo: host.gameNo,
        roundNo: host.roundNo,
        phase: 'bet',
        order: host.order.slice(),
        players: JSON.parse(JSON.stringify(host.players)),
        ante,
        unit: ante,
        pot: host.pot,
        currentBet: host.currentBet,
        raises: host.raises,
        maxRaises: MAX_RAISES,
        turn: host.turn,
        pending: host.pending.slice(),
        log: host.log.slice(0, 4),
        showdown: host.showdown ? JSON.parse(JSON.stringify(host.showdown)) : null,
        rev: host.rev,
      },
      extra
    );
    host.current = st;
    Net.hostSetState(st);
  }

  function hostInit(room) {
    if (host.on) return;
    host.on = true;
    host.hostPid = room.hostId;
    host.gameNo = 1;
    host.roundNo = 0;
    const humans = (room.order || Object.keys(room.players || {})).filter((id) => room.players[id]).map((id) => room.players[id]);
    const list = humans.map((p) => ({ id: p.pid, name: p.name, titleId: p.titleId || 'rookie', titleText: p.titleText || '', isBot: false, committed: 0, folded: false }));
    if (fillBots) {
      let bi = 0;
      for (let i = list.length; i < maxPlayers; i++) {
        const b = BOTS[bi % BOTS.length];
        bi += 1;
        list.push({ id: 'bot' + i, name: b.name, titleId: b.titleId, titleText: '', isBot: true, aggr: b.aggr, committed: 0, folded: false });
      }
    }
    host.order = list.map((p) => p.id);
    host.players = {};
    for (const p of list) host.players[p.id] = Object.assign({ folded: false, committed: 0 }, p);
    host.dealerIdx = 0;
    hostStartHand();
  }

  function hostStartHand() {
    host.nextToken += 1;
    host.botToken += 1;
    host.roundNo += 1;
    const deck = shuffle([1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10]);
    host.hands = {};
    for (const id of host.order) host.hands[id] = deck.pop();
    for (const id of host.order) {
      if (host.players[id].isBot) continue;
      const others = {};
      for (const oid of host.order) if (oid !== id) others[oid] = host.hands[oid];
      Net.hostSetPrivate(id, { others, roundNo: host.roundNo, gameNo: host.gameNo });
    }
    for (const id of host.order) {
      const p = host.players[id];
      p.committed = ante;
      p.folded = false;
    }
    host.pot = ante * host.order.length;
    host.currentBet = ante;
    host.raises = 0;
    host.pending = host.order.slice();
    const n = host.order.length;
    host.dealerIdx = (host.dealerIdx + 1) % n;
    host.turn = host.order[(host.dealerIdx + 1) % n];
    host.log = [`${n}인 판 시작 · 안티 ${fmt(ante)}씩`];
    host.showdown = null;
    publish({ phase: 'bet', turn: host.turn, pending: host.pending.slice(), showdown: null });
    if (host.players[host.turn] && host.players[host.turn].isBot) scheduleBot();
  }

  function activeOthers(actorId) {
    return host.order.filter((id) => id !== actorId && !host.players[id].folded);
  }

  function nextPendingAfter(actorId) {
    const n = host.order.length;
    const idx0 = host.order.indexOf(actorId);
    for (let k = 1; k <= n; k++) {
      const idx = (idx0 + k) % n;
      const id = host.order[idx];
      if (host.pending.includes(id) && !host.players[id].folded) return id;
    }
    return host.pending[0] || host.order[0];
  }

  function finishRound(showdown) {
    host.showdown = showdown;
    host.phase = 'roundEnd';
    publish({ phase: 'roundEnd', turn: null, showdown: JSON.parse(JSON.stringify(showdown)) });
  }

  function hostShowdown() {
    host.botToken += 1;
    const active = host.order.filter((id) => !host.players[id].folded);
    const best = Math.max(...active.map((id) => host.hands[id]));
    const winners = active.filter((id) => host.hands[id] === best);
    const shares = {};
    const each = Math.floor(host.pot / winners.length);
    let rem = host.pot - each * winners.length;
    winners.forEach((id) => {
      shares[id] = each + (rem > 0 ? 1 : 0);
      if (rem > 0) rem -= 1;
    });
    const cards = {};
    for (const id of host.order) cards[id] = host.hands[id];
    const showdown = { reason: 'showdown', cards, winners, shares, foldReveal: null };
    host.showdown = showdown;
    publish({ phase: 'showdown', turn: null, showdown: JSON.parse(JSON.stringify(showdown)) });
    const token = ++host.nextToken;
    scope.wait(2400).then((ok) => {
      if (!ok || token !== host.nextToken || host.phase === 'roundEnd') return;
      if (!host.current || host.current.phase !== 'showdown' || host.current.roundNo !== host.roundNo) return;
      finishRound(showdown);
    });
  }

  function endByFold(winnerId) {
    host.botToken += 1;
    const cards = {};
    for (const id of host.order) cards[id] = host.hands[id];
    const shares = {};
    shares[winnerId] = host.pot;
    finishRound({ reason: 'fold', cards, winners: [winnerId], shares, foldReveal: host._foldReveal || null });
  }

  function advance(actorId) {
    const active = host.order.filter((id) => !host.players[id].folded);
    if (active.length === 1) {
      endByFold(active[0]);
      return;
    }
    if (host.pending.length === 0) {
      hostShowdown();
      return;
    }
    host.turn = nextPendingAfter(actorId);
    publish({ phase: 'bet', turn: host.turn, pending: host.pending.slice() });
    if (host.players[host.turn] && host.players[host.turn].isBot) scheduleBot();
  }

  function hostHandleAction(actorId, action) {
    if (!action || !host.current) return;
    const st = host.current;
    if (st.phase === 'roundEnd') {
      if (actorId !== host.hostPid) return;
      if (action.type === 'next') {
        hostStartHand();
      } else if (action.type === 'toLobby') {
        Net.hostPatch({ status: 'lobby', state: null, actions: {} });
      }
      return;
    }
    if (st.phase !== 'bet' || st.turn !== actorId) return;
    const p = host.players[actorId];
    if (!p || p.folded) return;
    const toCall = host.currentBet - p.committed;
    const canRaise = host.raises < MAX_RAISES;

    if (action.type === 'fold') {
      p.folded = true;
      host.pending = host.pending.filter((id) => id !== actorId);
      let penalty = 0;
      if (host.hands[actorId] === 10) {
        penalty = ante;
        p.committed += penalty;
        host.pot += penalty;
      }
      host._foldReveal = { pid: actorId, card: host.hands[actorId], penalty };
      host.log.unshift(penalty ? `${p.name} 10을 들고 FOLD! 페널티 +${fmt(penalty)}` : `${p.name} FOLD`);
      advance(actorId);
      return;
    }
    if (action.type === 'check') {
      if (toCall !== 0) return;
      host.pending = host.pending.filter((id) => id !== actorId);
      host.log.unshift(`${p.name} CHECK`);
    } else if (action.type === 'call') {
      if (toCall <= 0) return;
      p.committed += toCall;
      host.pot += toCall;
      host.pending = host.pending.filter((id) => id !== actorId);
      host.log.unshift(`${p.name} CALL ${fmt(toCall)}`);
    } else if (action.type === 'bet') {
      if (toCall !== 0 || !canRaise) return;
      p.committed += ante;
      host.pot += ante;
      host.currentBet = p.committed;
      host.raises += 1;
      host.pending = activeOthers(actorId);
      host.log.unshift(`${p.name} BET ${fmt(ante)} → ${fmt(host.currentBet)}`);
    } else if (action.type === 'raise') {
      if (toCall <= 0 || !canRaise) return;
      p.committed += toCall + ante;
      host.pot += toCall + ante;
      host.currentBet = p.committed;
      host.raises += 1;
      host.pending = activeOthers(actorId);
      host.log.unshift(`${p.name} RAISE → ${fmt(host.currentBet)}`);
    } else {
      return;
    }
    advance(actorId);
  }

  function scheduleBot() {
    const botId = host.turn;
    if (!botId || !host.players[botId] || !host.players[botId].isBot) return;
    const token = ++host.botToken;
    scope.wait(800 + randInt(360)).then((ok) => {
      if (!ok || token !== host.botToken) return;
      const st = host.current;
      if (!st || st.phase !== 'bet' || st.turn !== botId) return;
      hostHandleAction(botId, botDecide(botId));
    });
  }

  function botDecide(botId) {
    const p = host.players[botId];
    const othersActive = host.order.filter((o) => o !== botId && !host.players[o].folded);
    const maxOther = Math.max(...othersActive.map((o) => host.hands[o]));
    const seen = {};
    for (let r = 1; r <= 10; r++) seen[r] = 2;
    for (const o of host.order) {
      if (o !== botId) seen[host.hands[o]] = Math.max(0, seen[host.hands[o]] - 1);
    }
    const unseenN = 20 - (host.order.length - 1);
    let better = 0;
    for (let r = maxOther + 1; r <= 10; r++) better += seen[r];
    const tie = seen[maxOther] || 0;
    const pWin = (better + 0.5 * tie) / Math.max(1, unseenN);
    const toCall = host.currentBet - p.committed;
    const canRaise = host.raises < MAX_RAISES;
    const aggr = p.aggr || 0.5;
    const potOdds = toCall > 0 ? toCall / (host.pot + toCall) : 0;
    const noise = Math.random();
    if (toCall > 0) {
      if (pWin < potOdds + 0.04 - aggr * 0.03 || pWin < 0.12 + noise * 0.04) {
        if (canRaise && pWin > 0.18 && noise < 0.04 + aggr * 0.05) return { type: 'raise' };
        return { type: 'fold' };
      }
      if (canRaise && pWin > 0.62 && Math.random() < 0.4 + aggr * 0.35) return { type: 'raise' };
      return { type: 'call' };
    }
    if (pWin > 0.66 && canRaise && Math.random() < 0.55 + aggr * 0.3) return { type: 'bet' };
    if (pWin > 0.5 && canRaise && Math.random() < 0.25) return { type: 'bet' };
    if (pWin < 0.4 && canRaise && Math.random() < 0.07 + aggr * 0.1) return { type: 'bet' };
    return { type: 'check' };
  }

  function hostOnRoom(room) {
    if (!room || room.status !== 'playing') return;
    if (!host.on) {
      hostInit(room);
      return;
    }
    const acts = room.actions || {};
    for (const id of Object.keys(acts)) {
      const a = acts[id];
      if (!a || !a.action) continue;
      const seq = Number(a.seq) || 0;
      if ((host.lastSeq[id] || 0) >= seq) continue;
      host.lastSeq[id] = seq;
      hostHandleAction(id, a.action);
    }
  }
  host.lastSeq = {};

  function submitLocal(action) {
    if (Net.isHost()) hostHandleAction(pid, action);
    else Net.sendAction(action);
  }

  // ================= CLIENT VIEW =================

  function settleRound(st) {
    if (!st.showdown) return;
    const key = `${code}.indian.${st.gameNo}.${st.roundNo}`;
    settleOnce(key, () => {
      const me = st.players[pid];
      const invested = me ? me.committed : 0;
      const share = (st.showdown.shares && st.showdown.shares[pid]) || 0;
      if (invested > 0) state.take(Math.min(invested, state.chips));
      if (share > 0) state.payout(share);
      const net = share - invested;
      const won = share > 0;
      const nm = (id) => (st.players[id] ? st.players[id].name : id);
      let note;
      if (st.showdown.reason === 'fold') note = won ? `멀티 폴드 승리! +${fmt(share)}` : `멀티 FOLD — ${fmt(invested)} 잃음`;
      else note = won ? `멀티 쇼다운 승리! +${fmt(share)}` : `멀티 쇼다운 패배 — ${fmt(invested)} 잃음`;
      state.recordRound({ game: 'indian-poker', net, note, win: won, extra: { best: net > 0 ? net : 0 } });
      if (won) {
        audio.win();
        fx.confetti();
        fx.coinsFrom(fx.w / 2, fx.h / 2, '#chipPill', 14);
      } else {
        audio.lose();
      }
    });
  }

  function myOthers(st) {
    const pv = Net.getPriv();
    if (!pv || pv.roundNo !== st.roundNo || pv.gameNo !== st.gameNo) return null;
    return pv.others || null;
  }

  function cardHTML(rank, cls = '') {
    if (rank === null || rank === undefined || rank === '?') {
      return `<div class="ip-rankcard hidden ${cls}"><span class="ip-q en">?</span></div>`;
    }
    return `<div class="ip-rankcard ${rank === 10 ? 'ten' : ''} ${cls}">${indianCardFaceHTML(rank)}</div>`;
  }

  function render() {
    if (!scope.alive) return;
    const room = Net.getRoom();
    const st = room && room.state;
    if (!st) {
      root.innerHTML = `<section class="game mp mp-ip">${mpHeaderHTML('INDIAN POKER', '인디언 포커', code)}<div class="mp-wrap felt"><div class="mp-loading">게임을 준비하는 중…</div></div></section>`;
      return;
    }
    const iAmHost = Net.isHost();
    const me = st.players[pid];
    const others = myOthers(st);
    const sd = st.showdown;
    const revealed = !!sd;
    const oppIds = st.order.filter((id) => id !== pid && st.players[id]);
    const isMyTurn = st.phase === 'bet' && st.turn === pid && me && !me.folded;
    const nm = (id) => (st.players[id] ? st.players[id].name : id);
    const turnName = st.turn ? nm(st.turn) : '';

    let hint;
    if (st.phase === 'showdown') hint = 'SHOWDOWN! 카드를 뒤집는 중…';
    else if (st.phase === 'roundEnd') hint = iAmHost ? '결과 확인! [다음 판]을 누르거나 잠시 후 자동 시작됩니다.' : '방장이 다음 판을 시작하길 기다리는 중…';
    else if (isMyTurn) hint = '상대 카드를 보고 베팅하세요! 10을 들고 FOLD하면 페널티!';
    else hint = `${turnName} 차례… 상대 반응을 읽어 보세요!`;

    const oppsHTML = oppIds
      .map((id) => {
        const p = st.players[id];
        let rank = null;
        if (sd && sd.cards) rank = sd.cards[id];
        else if (others && others[id] !== undefined) rank = others[id];
        const activeTurn = st.phase === 'bet' && st.turn === id && !p.folded;
        const showFold = p.folded;
        return `<div class="ip-opp ${activeTurn ? 'active' : ''} ${showFold ? 'folded' : ''}" data-pid="${id}">
          <div class="ip-opp-cardwrap">
            ${rank !== null && rank !== undefined ? cardHTML(rank) : `<div class="ip-rankcard hidden"><span class="ip-rank-num">?</span><span class="ip-rank-sub en">SYNC</span></div>`}
            ${showFold ? '<span class="fold-stamp en">FOLD</span>' : ''}
          </div>
          <div class="ip-opp-meta">
            <b class="opp-name en">${esc(p.name)}${p.isBot ? '<em class="lb-tag ai">AI</em>' : ''}</b>
            <small>${p.titleText ? `<span class="title-chip title-${p.titleId || 'rookie'}">${esc(p.titleText)}</span>` : ''}${icon('coin', 11)} <span class="tabular">${fmt(p.committed)}</span></small>
          </div>
          ${activeTurn ? '<div class="ip-think">생각 중<i>.</i><i>.</i><i>.</i></div>' : ''}
        </div>`;
      })
      .join('');

    // my card
    let myRank = null;
    let myRevealed = false;
    if (sd && sd.cards) {
      myRank = sd.cards[pid];
      myRevealed = true;
    }
    if (sd && sd.foldReveal && sd.foldReveal.pid === pid) {
      myRank = sd.foldReveal.card;
      myRevealed = true;
    }
    const flipped = myRevealed && st.phase !== 'showdown' ? true : myRevealed; // showdown phase also flips via CSS class
    const selfCard = `<div class="ip-selfcard ${myRevealed ? 'flipped' : ''} ${me && me.folded ? 'folded' : ''}">
      <div class="ip-flip-in">
        <div class="ip-face back"><span class="ip-q en">?</span><small>MY CARD</small></div>
        <div class="ip-face front">${cardHTML(myRank === null ? '?' : myRank)}</div>
      </div>
      ${me && me.folded ? '<span class="fold-stamp en">FOLD</span>' : ''}
    </div>`;

    // actions
    let actionsHTML = '';
    if (st.phase === 'bet' && isMyTurn) {
      const toCall = st.currentBet - me.committed;
      const canRaise = st.raises < MAX_RAISES;
      const btns = [];
      btns.push(`<button type="button" class="btn btn-crimson ip-fold" data-act="mp-fold" ${pending ? 'disabled' : ''}>FOLD <small>포기</small></button>`);
      if (toCall === 0) {
        btns.push(`<button type="button" class="btn btn-dark ip-check" data-act="mp-check" ${pending ? 'disabled' : ''}>CHECK <small>무료 통과</small></button>`);
        btns.push(`<button type="button" class="btn btn-gold ip-bet" data-act="mp-bet" ${pending || !canRaise ? 'disabled' : ''}>BET <small>${fmt(ante)}${!canRaise ? ' · 한도' : ''}</small></button>`);
      } else {
        btns.push(`<button type="button" class="btn btn-gold ip-call" data-act="mp-call" ${pending ? 'disabled' : ''}>CALL <small>${fmt(toCall)}</small></button>`);
        btns.push(`<button type="button" class="btn btn-crimson ip-raise" data-act="mp-raise" ${pending || !canRaise ? 'disabled' : ''}>RAISE <small>+${fmt(ante)} (${fmt(toCall + ante)})${!canRaise ? ' · 한도' : ''}</small></button>`);
      }
      actionsHTML = `<div class="ip-actions myturn"><div class="act-head"><span class="turn-chip">${icon('bolt', 12)} 내 차례</span><span class="act-tip">${toCall > 0 ? `콜 금액 ${fmt(toCall)} · 레이즈 ${st.raises}/${MAX_RAISES}` : `체크 또는 베팅! · 레이즈 ${st.raises}/${MAX_RAISES}`}</span></div><div class="act-btns three">${btns.join('')}</div></div>`;
    } else if (st.phase === 'bet') {
      actionsHTML = `<div class="ip-actions waiting"><div class="ip-waitmsg"><span class="wait-dots"><i></i><i></i><i></i></span> ${me && me.folded ? 'FOLD — 이번 판 관전 중…' : `${esc(turnName)} 차례…`}</div></div>`;
    }

    let resultHTML = '';
    if (sd) {
      const share = (sd.shares && sd.shares[pid]) || 0;
      const invested = me ? me.committed : 0;
      const net = share - invested;
      const won = share > 0;
      const winners = sd.winners.map((id) => nm(id)).join(' · ');
      const cardsTxt = st.order.map((id) => `${nm(id)} ${sd.cards ? sd.cards[id] : '?'}`).join('  /  ');
      const canNext = st.phase === 'roundEnd';
      resultHTML = `<div class="ip-result mp-result ${won ? 'win' : 'lose'} ${canNext ? 'ready' : 'pending'}">
        <div class="ip-result-main">
          <b class="en">${sd.reason === 'fold' ? 'FOLD WIN' : won ? 'SHOWDOWN WIN' : 'SHOWDOWN'}</b>
          <span class="ip-result-line">${esc(winners)} 승리${sd.reason === 'fold' ? ' — 모두 폴드!' : ` — ${esc(cardsTxt)}`}</span>
          <span class="ip-result-net tabular ${net >= 0 ? 'pos' : 'neg'}">${won ? `+${fmt(share)} POT · ` : ''}${signed(net)} CHIPS</span>
        </div>
        ${canNext ? `<div class="ip-result-btns">
          ${iAmHost ? `<button type="button" class="btn btn-gold" data-act="mp-next">다음 판 ${icon('arrowRight', 14)}</button><button type="button" class="btn btn-ghost btn-sm" data-act="mp-to-lobby">방으로</button>` : '<span class="mp-waitnote inline">방장이 다음 판을 시작하길 기다리는 중…</span>'}
        </div>` : ''}
      </div>`;
    }

    const pots = `<div class="ip-potbar">
      <div class="ip-pot"><small>POT · 판돈</small><b class="tabular">${fmt(st.pot)}</b></div>
      <div class="ip-potmid">
        <span class="ip-betinfo">현재 베팅 <b class="tabular">${fmt(st.currentBet)}</b> · 레이즈 <b class="tabular">${st.raises}/${MAX_RAISES}</b> · 단위 ${fmt(ante)}</span>
        <span class="ip-turnpill ${st.phase === 'bet' && st.turn === pid ? 'me' : ''}">${st.phase === 'bet' ? (st.turn === pid ? 'YOUR TURN · 내 차례!' : `${turnName} 차례`) : st.phase === 'showdown' ? 'SHOWDOWN!' : 'ROUND OVER'}</span>
      </div>
      <div class="ip-log">${(st.log || []).slice(0, 2).map((l) => `<span class="ip-logline">${esc(l)}</span>`).join('')}</div>
    </div>`;

    root.innerHTML = `
    <section class="game mp mp-ip">
      ${mpHeaderHTML('INDIAN POKER', '인디언 포커', code)}
      <div class="mp-wrap felt ip-table phase-${st.phase}">
        <div class="mp-hint">${icon('help', 13)} <span>${esc(hint)}</span><span class="mp-seat-chips">${icon('coin', 11)} POT ${fmt(st.pot)}</span></div>
        <div class="ip-opps n${oppIds.length}">${oppsHTML}</div>
        ${pots}
        <div class="ip-self">
          <div class="ip-selfcard-wrap">${selfCard}<span class="ip-self-hint en">MY CARD · 나만 모름</span></div>
          <div class="ip-selfinfo">
            <span class="self-tag en">YOU</span><b class="self-name">${esc(state.nickname)}</b>
            <span class="ip-committed tabular">${icon('coin', 12)} ${fmt(me ? me.committed : 0)} ${me && me.folded ? '· FOLDED' : ''}</span>
            ${isMyTurn ? '<span class="ip-yourmove">지금 베팅하세요!</span>' : ''}
          </div>
        </div>
        ${actionsHTML}
        ${resultHTML}
      </div>
    </section>`;
  }

  // ================= ROOM EVENTS =================

  function onRoom(room) {
    if (!scope.alive) return;
    if (!room) {
      toast('방이 닫혔어요.', 'warn');
      ctx.go('#/lobby');
      return;
    }
    if (room.status !== 'playing') {
      ctx.go('#/multi?room=' + code);
      return;
    }
    if (inTick) return;
    inTick = true;
    try {
      if (Net.isHost()) hostOnRoom(room);
    } finally {
      inTick = false;
    }
    const st = room.state;
    const priv = Net.getPriv();
    const sig = JSON.stringify(st || null) + '|' + JSON.stringify(priv || null);
    if (sig === lastSig) return;
    lastSig = sig;
    pending = false;
    if (st) {
      if (st.showdown && (st.phase === 'roundEnd' || st.phase === 'showdown')) settleRound(st);
      if (st.phase !== lastPhase) {
        if (st.phase === 'showdown') audio.heartbeat();
        else if (st.phase === 'roundEnd') audio.cardFlip();
        lastPhase = st.phase;
      }
    }
    render();
  }

  // ================= EVENTS =================

  scope.on(root, 'click', (e) => {
    audio.unlock();
    const el = e.target.closest('[data-act]');
    if (!el || el.disabled) return;
    const act = el.getAttribute('data-act');
    const room = Net.getRoom();
    const st = room && room.state;

    if (act === 'mp-help') {
      audio.click();
      ctx.openRules('indian-poker');
      return;
    }
    if (act === 'mp-leave') {
      audio.click();
      leaveMp(ctx, '인디언 포커');
      return;
    }
    if (!st) return;

    const send = (type) => {
      audio.chip(0, type === 'fold' ? 1 : 2);
      if (!Net.isHost()) pending = true;
      submitLocal({ type });
      if (!Net.isHost()) render();
    };
    if (act === 'mp-fold') send('fold');
    else if (act === 'mp-check') send('check');
    else if (act === 'mp-call') send('call');
    else if (act === 'mp-bet') send('bet');
    else if (act === 'mp-raise') send('raise');
    else if (act === 'mp-next') {
      if (!Net.isHost()) return;
      audio.click();
      submitLocal({ type: 'next' });
    } else if (act === 'mp-to-lobby') {
      if (!Net.isHost()) return;
      audio.click();
      submitLocal({ type: 'toLobby' });
    }
  });

  const unsub = Net.subscribe(onRoom);
  scope.add(unsub);
  onRoom(Net.getRoom());
  if (!Net.getRoom()) ctx.go('#/lobby');

  return {
    name: 'indian-poker-mp',
    destroy() {
      scope.destroy();
    },
    debug() {
      const room = Net.getRoom();
      return {
        screen: 'indian-poker-mp',
        pid,
        host: Net.isHost(),
        transport: Net.transport(),
        code,
        chips: state.chips,
        phase: room && room.state ? room.state.phase : null,
        state: room ? room.state : null,
        priv: Net.getPriv(),
        pending,
      };
    },
  };
}
