// BLUFF CLUB — MULTI turn-based survival battles: HI-LO LIVE and RUSSIAN ROULETTE LIVE
// Host-authoritative: host owns the secret deck / cylinder; clients see public counts + events.

import { Net } from './net.js?v=3.4.4';
import { state } from '../core/state.js?v=3.4.4';
import { createScope, esc, fmt, signed, clamp, randInt, shuffle } from '../core/util.js?v=3.4.4';
import { icon } from '../core/icons.js?v=3.4.4';
import { RULES } from '../core/ui.js?v=3.4.4';
import { mpHeaderHTML, ensureAnte, settleOnce, leaveMp } from './common.js?v=3.4.4';
import { makeDeck, rankLabel, cardHTML } from '../core/cards.js?v=3.4.4';

function badges(st, pid, extra = '') {
  return st.order
    .map((id) => {
      const p = st.players[id] || { name: id };
      const alive = st.alive[id] !== false;
      const active = st.phase === 'play' && st.turn === id && alive;
      return `<div class="mp-player ${active ? 'active' : ''} ${id === pid ? 'me' : ''} ${alive ? '' : 'out'}" data-pid="${id}">
        <span class="mp-av ring-${p.titleId || 'rookie'}">${esc(String(p.name || '?').slice(0, 2).toUpperCase())}</span>
        <span class="mp-pid"><b class="en">${esc(p.name || '')}</b>${id === pid ? '<em class="lb-tag you">YOU</em>' : ''}${p.isBot ? '<em class="lb-tag ai">AI</em>' : ''}</span>
        <span class="mp-pl-extra tabular">${alive ? extra(id) : '<b class="out-tag">OUT</b>'}</span>
        ${active ? '<span class="mp-pl-turn en">TURN</span>' : ''}
      </div>`;
    })
    .join('');
}

function settleGame(state, audio, fx, { code, game, st, ante, pid }) {
  settleOnce(`${code}.${game}.${st.gameNo}`, () => {
    const won = st.winnerId === pid;
    if (won) {
      state.payout(st.pot);
      const gameKr = game === 'hi-lo' ? '하이로우 라이브' : '러시안 룰렛 라이브';
      state.recordRound({ game, net: st.pot - ante, note: `멀티 ${gameKr} 우승! 순 ${signed(st.pot - ante)}`, win: true });
      audio.win();
      fx.confetti();
      fx.coinsFrom(fx.w / 2, fx.h / 2, '#chipPill', 16);
    } else {
      state.recordRound({ game, net: -ante, note: '멀티 서바이벌 탈락', win: false });
      audio.lose();
    }
  });
}

function overHTML(st, pid, iAmHost, label) {
  const won = st.winnerId === pid;
  const wName = st.players[st.winnerId] ? st.players[st.winnerId].name : '?';
  return `<div class="over-back">
    <div class="over-card ${won ? 'win' : 'lose'}">
      <div class="over-kicker en">MULTI · ${label}</div>
      <h2 class="over-title en">${won ? 'LAST ONE STANDING!' : 'ELIMINATED'}</h2>
      <p class="over-sub">${won ? `${esc(state.nickname)} — 멀티 판돈 ${fmt(st.pot)} CHIPS 획득!` : `${esc(wName)} 우승 — 판돈 ${fmt(st.pot)} CHIPS`}</p>
      <div class="over-num tabular ${won ? 'pos' : 'neg'}">${signed(won ? st.pot - st.ante : -st.ante)} CHIPS</div>
      <div class="over-btns">
        ${iAmHost ? `<button type="button" class="btn btn-gold btn-lg" data-act="mp-again">${icon('bolt', 15)} 한 판 더</button><button type="button" class="btn btn-ghost" data-act="mp-to-lobby">방으로 돌아가기</button>` : `<button type="button" class="btn btn-ghost btn-lg" data-act="mp-leave">${icon('logout', 14)} 방 나가기</button>`}
      </div>
      ${!iAmHost ? '<p class="mp-waitnote">방장이 [한 판 더]를 누르면 새 게임이 시작됩니다.</p>' : ''}
    </div>
  </div>`;
}

// ============================================================================
// HI-LO LIVE
// ============================================================================

export function mountMpHiLoLive(root, ctx, opts = {}) {
  const { state, audio, fx } = ctx;
  const scope = createScope();
  const pid = Net.getPid();
  const code = opts.code || Net.getCode();
  const startRoom = Net.getRoom() || {};
  const ante = Number(startRoom.ante) || 100;

  let lastSig = '';
  let pending = false;
  let inTick = false;
  let lastEv = 0;

  const host = { on: false, gameNo: 1, order: [], players: {}, alive: {}, streak: {}, deck: [], seen: [], current: null, turn: null, evSeq: 0, finished: false, winnerId: null, rev: 0, lastSeq: {}, currentSt: null };
  const otherAlive = (fromId) => {
    const idx = host.order.indexOf(fromId);
    for (let k = 1; k <= host.order.length; k++) {
      const id = host.order[(idx + k) % host.order.length];
      if (host.alive[id]) return id;
    }
    return null;
  };

  function publish(extra = {}) {
    host.rev += 1;
    const st = Object.assign(
      {
        gameNo: host.gameNo,
        phase: 'play',
        order: host.order.slice(),
        players: JSON.parse(JSON.stringify(host.players)),
        ante,
        pot: ante * host.order.length,
        alive: Object.assign({}, host.alive),
        streak: Object.assign({}, host.streak),
        turn: host.turn,
        currentCard: host.current,
        seen: host.seen.slice(),
        deckLeft: host.deck.length,
        event: host.event || null,
        finished: !!host.finished,
        winnerId: host.winnerId || null,
        rev: host.rev,
      },
      extra
    );
    host.currentSt = st;
    Net.hostSetState(st);
  }

  function hostSetup(first) {
    if (!first) host.gameNo += 1;
    host.deck = shuffle(makeDeck());
    host.current = host.deck.pop();
    host.seen = [host.current];
    host.alive = {};
    host.streak = {};
    for (const id of host.order) {
      host.alive[id] = true;
      host.streak[id] = 0;
    }
    host.finished = false;
    host.winnerId = null;
    host.turn = host.order[randInt(host.order.length)];
    host.event = { seq: ++host.evSeq, kind: 'start', text: '첫 카드 공개! 높음/낮음을 고르세요.' };
    publish({ phase: 'play', turn: host.turn });
  }

  function hostInit(room) {
    if (host.on) return;
    host.on = true;
    host.gameNo = 1;
    const humans = (room.order || Object.keys(room.players || {})).filter((id) => room.players[id]).map((id) => room.players[id]);
    host.order = humans.map((p) => p.pid);
    host.players = {};
    for (const p of humans) host.players[p.pid] = { id: p.pid, name: p.name, titleId: p.titleId || 'rookie', titleText: p.titleText || '', isBot: false };
    hostSetup(true);
  }

  function hostHandleAction(actorId, action) {
    if (!action || !host.currentSt) return;
    const st = host.currentSt;
    if (st.finished) {
      if (actorId === Net.getRoom().hostId) {
        if (action.type === 'restart') hostSetup(false);
        else if (action.type === 'toLobby') Net.hostPatch({ status: 'lobby', state: null, actions: {} });
      }
      return;
    }
    if (st.phase !== 'play' || host.turn !== actorId || !host.alive[actorId]) return;
    if (action.type !== 'guess' || (action.dir !== 'high' && action.dir !== 'low')) return;
    if (host.deck.length === 0) {
      host.deck = shuffle(makeDeck());
      host.seen = [host.current];
    }
    const prev = host.current;
    const next = host.deck.pop();
    host.seen.push(next);
    host.current = next;
    let ev;
    if (next.r === prev.r) {
      ev = { seq: ++host.evSeq, kind: 'push', pid: actorId, card: next, text: `PUSH! 같은 숫자 ${rankLabel(next.r)} — 턴 유지` };
    } else {
      const correct = action.dir === 'high' ? next.r > prev.r : next.r < prev.r;
      if (correct) {
        host.streak[actorId] += 1;
        ev = { seq: ++host.evSeq, kind: 'hit', pid: actorId, card: next, dir: action.dir, text: `${host.players[actorId].name} ${action.dir === 'high' ? 'HIGH' : 'LOW'} 적중! (${rankLabel(prev.r)} → ${rankLabel(next.r)})` };
        host.turn = otherAlive(actorId);
      } else {
        host.alive[actorId] = false;
        ev = { seq: ++host.evSeq, kind: 'miss', pid: actorId, out: true, card: next, dir: action.dir, text: `${host.players[actorId].name} 실패! ${rankLabel(prev.r)} → ${rankLabel(next.r)} — 탈락` };
        const aliveIds = host.order.filter((id) => host.alive[id]);
        if (aliveIds.length <= 1) {
          host.finished = true;
          host.winnerId = aliveIds[0] || null;
          host.event = ev;
          publish({ phase: 'finished', finished: true, winnerId: host.winnerId, turn: null, event: ev });
          return;
        }
        host.turn = otherAlive(actorId);
      }
    }
    host.event = ev;
    publish({ phase: 'play', turn: host.turn, event: ev });
  }

  function hostOnRoom(room) {
    if (!room || room.status !== 'playing') return;
    if (!host.on) {
      hostInit(room);
      return;
    }
    // players who left → eliminated
    for (const id of host.order) {
      if (host.alive[id] && !room.players[id]) {
        host.alive[id] = false;
        const aliveIds = host.order.filter((x) => host.alive[x]);
        if (host.currentSt && !host.currentSt.finished) {
          if (aliveIds.length <= 1) {
            host.finished = true;
            host.winnerId = aliveIds[0] || null;
            publish({ phase: 'finished', finished: true, winnerId: host.winnerId, turn: null, event: { seq: ++host.evSeq, kind: 'miss', pid: id, text: `${host.players[id].name} 퇴장 — 탈락` } });
          } else if (host.turn === id) {
            host.turn = otherAlive(id);
            publish({ turn: host.turn, alive: Object.assign({}, host.alive) });
          } else publish({ alive: Object.assign({}, host.alive) });
        }
      }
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

  function submitLocal(action) {
    if (Net.isHost()) hostHandleAction(pid, action);
    else Net.sendAction(action);
  }

  function probsFor(st) {
    if (!st || !st.currentCard) return { hi: 0, lo: 0, higher: 0, lower: 0 };
    const seenCount = {};
    for (let r = 1; r <= 13; r++) seenCount[r] = 0;
    for (const c of st.seen || []) seenCount[c.r] = (seenCount[c.r] || 0) + 1;
    let higher = 0;
    let lower = 0;
    for (let r = 1; r <= 13; r++) {
      const left = 4 - (seenCount[r] || 0);
      if (r > st.currentCard.r) higher += left;
      else if (r < st.currentCard.r) lower += left;
    }
    const denom = higher + lower;
    return { higher, lower, hi: denom ? higher / denom : 0, lo: denom ? lower / denom : 0 };
  }

  function playEvent(st) {
    const ev = st.event;
    if (!ev || ev.seq === lastEv) return;
    lastEv = ev.seq;
    if (ev.kind === 'hit') {
      audio.matchPing();
      audio.chip(0, 2);
      fx.burst(fx.w / 2, fx.h * 0.42, { count: 16, colors: ['#ffe1a1', '#f2c46d', '#ff9b54', '#ffffff'], speed: [2, 6] });
    } else if (ev.kind === 'miss') {
      audio.boom();
      audio.lose();
      fx.flash('red');
      fx.shake('lg');
    } else if (ev.kind === 'push') {
      audio.thump();
    } else if (ev.kind === 'start') {
      audio.cardFlip();
    }
  }

  function render() {
    if (!scope.alive) return;
    const room = Net.getRoom();
    const st = room && room.state;
    if (!st) {
      root.innerHTML = `<section class="game mp mp-hl">${mpHeaderHTML('HI-LO LIVE', '하이로우 라이브', code)}<div class="mp-wrap felt"><div class="mp-loading">게임을 준비하는 중…</div></div></section>`;
      return;
    }
    const iAmHost = Net.isHost();
    const me = st.players[pid];
    const myTurn = st.phase === 'play' && st.turn === pid && st.alive[pid] && !st.finished;
    const cur = st.currentCard;
    const p = probsFor(st);
    const ev = st.event;
    const hist = (st.seen || []).slice(-8, -1);
    let hint;
    if (st.finished) hint = '게임 종료!';
    else if (myTurn) hint = `다음 카드가 ${rankLabel(cur.r)}보다 높을까요, 낮을까요? 고르세요!`;
    else hint = `${esc(st.players[st.turn] ? st.players[st.turn].name : '?')}의 차례… 다음 카드를 예측해 보세요!`;
    const hiDisabled = !myTurn || pending || p.higher === 0;
    const loDisabled = !myTurn || pending || p.lower === 0;
    const histHTML = hist.length
      ? hist.map((c) => `<span class="hl-mini ${c.s === 'h' || c.s === 'd' ? 'red' : 'black'}"><b>${rankLabel(c.r)}</b><i>${c.s === 'h' ? '♥' : c.s === 'd' ? '♦' : c.s === 's' ? '♠' : '♣'}</i></span>`).join('')
      : '<span class="hl-hist-empty">지난 카드가 여기에 쌓입니다</span>';

    root.innerHTML = `
    <section class="game mp mp-hl">
      ${mpHeaderHTML('HI-LO LIVE', '하이로우 라이브', code)}
      <div class="mp-wrap felt hl-live-wrap">
        <div class="mp-hint">${icon('help', 13)} <span>${esc(hint)}</span><span class="mp-seat-chips">${icon('coin', 11)} POT ${fmt(st.pot)}</span></div>
        <div class="mp-players">${badges(st, pid, (id) => 'WIN ' + (st.streak[id] || 0))}</div>
        <div class="hl-history">${histHTML}</div>
        <div class="hl-center">
          <div class="hl-card-slot">${cur ? cardHTML(cur, { cls: 'hl-current' }) : ''}</div>
          <div class="hl-multbox locked">
            <span class="hl-mult-label en">CURRENT CARD · 현재 카드</span>
            <span class="hl-mult-num tabular">${cur ? rankLabel(cur.r) : '—'}</span>
            <span class="hl-pot tabular">남은 카드 ${st.deckLeft}장 · ${ev ? esc(ev.text) : ''}</span>
          </div>
        </div>
        <div class="hl-actions">
          <button type="button" class="hl-guess high" data-act="mp-guess" data-dir="high" ${hiDisabled ? 'disabled' : ''}>
            <span class="hg-en en">HIGH</span><span class="hg-kr">높음</span><span class="hg-pct tabular">${Math.round(p.hi * 100)}%</span><span class="hg-sub tabular">${p.higher}장 남음</span>
          </button>
          <button type="button" class="hl-guess low" data-act="mp-guess" data-dir="low" ${loDisabled ? 'disabled' : ''}>
            <span class="hg-en en">LOW</span><span class="hg-kr">낮음</span><span class="hg-pct tabular">${Math.round(p.lo * 100)}%</span><span class="hg-sub tabular">${p.lower}장 남음</span>
          </button>
        </div>
        <div class="mp-turnline">${st.finished ? '게임 종료' : myTurn ? '내 차례! HIGH 또는 LOW를 고르세요.' : `${esc(st.players[st.turn] ? st.players[st.turn].name : '')} 차례…`}</div>
        ${st.finished ? overHTML(st, pid, iAmHost, 'SURVIVAL OVER') : ''}
      </div>
    </section>`;
    playEvent(st);
  }

  function onRoom(room) {
    if (!scope.alive) return;
    if (!room) {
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
    const sig = JSON.stringify(st || null);
    if (sig === lastSig) return;
    lastSig = sig;
    pending = false;
    if (st) {
      ensureAnte(code, st.gameNo, st.ante || ante);
      if (st.finished) settleGame(state, audio, fx, { code, game: 'hi-lo', st, ante: st.ante || ante, pid });
    }
    render();
  }

  scope.on(root, 'click', (e) => {
    audio.unlock();
    const el = e.target.closest('[data-act]');
    if (!el || el.disabled) return;
    const act = el.getAttribute('data-act');
    if (act === 'mp-help') {
      audio.click();
      ctx.openRules('hi-lo');
      return;
    }
    if (act === 'mp-leave') {
      audio.click();
      leaveMp(ctx, '하이로우 라이브');
      return;
    }
    if (act === 'mp-guess') {
      if (pending) return;
      if (!Net.isHost()) pending = true;
      submitLocal({ type: 'guess', dir: el.getAttribute('data-dir') });
      if (!Net.isHost()) render();
    } else if (act === 'mp-again') {
      if (!Net.isHost()) return;
      audio.click();
      submitLocal({ type: 'restart' });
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
    name: 'hi-lo-mp',
    destroy() {
      scope.destroy();
    },
    debug() {
      const room = Net.getRoom();
      return { screen: 'hi-lo-mp', pid, host: Net.isHost(), transport: Net.transport(), code, chips: state.chips, state: room ? room.state : null, pending };
    },
  };
}

// ============================================================================
// RUSSIAN ROULETTE LIVE
// ============================================================================

export function mountMpRussianLive(root, ctx, opts = {}) {
  const { state, audio, fx } = ctx;
  const scope = createScope();
  const pid = Net.getPid();
  const code = opts.code || Net.getCode();
  const startRoom = Net.getRoom() || {};
  const ante = Number(startRoom.ante) || 100;
  const lives = clamp(Number(startRoom.config && startRoom.config.lives) || 1, 1, 3);

  let lastSig = '';
  let pending = false;
  let inTick = false;
  let lastEv = 0;

  const host = { on: false, gameNo: 1, order: [], players: {}, alive: {}, streak: {}, cyl: [], cylCount: { live: 0, blank: 0 }, turn: null, evSeq: 0, finished: false, winnerId: null, rev: 0, lastSeq: {}, currentSt: null };

  function respin() {
    host.cyl = shuffle([...Array(lives).fill('L'), ...Array(6 - lives).fill('B')]);
    host.cylCount = { live: lives, blank: 6 - lives };
  }
  const nextAliveId = (fromId) => {
    const idx = host.order.indexOf(fromId);
    for (let k = 1; k <= host.order.length; k++) {
      const id = host.order[(idx + k) % host.order.length];
      if (host.alive[id]) return id;
    }
    return null;
  };

  function publish(extra = {}) {
    host.rev += 1;
    const st = Object.assign(
      {
        gameNo: host.gameNo,
        phase: 'play',
        order: host.order.slice(),
        players: JSON.parse(JSON.stringify(host.players)),
        ante,
        pot: ante * host.order.length,
        lives,
        alive: Object.assign({}, host.alive),
        streak: Object.assign({}, host.streak),
        turn: host.turn,
        cyl: Object.assign({}, host.cylCount),
        event: host.event || null,
        finished: !!host.finished,
        winnerId: host.winnerId || null,
        rev: host.rev,
      },
      extra
    );
    host.currentSt = st;
    Net.hostSetState(st);
  }

  function hostSetup(first) {
    if (!first) host.gameNo += 1;
    host.alive = {};
    host.streak = {};
    for (const id of host.order) {
      host.alive[id] = true;
      host.streak[id] = 0;
    }
    respin();
    host.finished = false;
    host.winnerId = null;
    host.turn = host.order[randInt(host.order.length)];
    host.event = { seq: ++host.evSeq, kind: 'spin', text: `새 실린더 장전! LIVE ${lives} / BLANK ${6 - lives}` };
    publish({ phase: 'play', turn: host.turn });
  }

  function hostInit(room) {
    if (host.on) return;
    host.on = true;
    host.gameNo = 1;
    const humans = (room.order || Object.keys(room.players || {})).filter((id) => room.players[id]).map((id) => room.players[id]);
    host.order = humans.map((p) => p.pid);
    host.players = {};
    for (const p of humans) host.players[p.pid] = { id: p.pid, name: p.name, titleId: p.titleId || 'rookie', titleText: p.titleText || '', isBot: false };
    hostSetup(true);
  }

  function hostHandleAction(actorId, action) {
    if (!action || !host.currentSt) return;
    const st = host.currentSt;
    if (st.finished) {
      if (actorId === Net.getRoom().hostId) {
        if (action.type === 'restart') hostSetup(false);
        else if (action.type === 'toLobby') Net.hostPatch({ status: 'lobby', state: null, actions: {} });
      }
      return;
    }
    if (st.phase !== 'play' || host.turn !== actorId || !host.alive[actorId]) return;
    if (action.type !== 'pull') return;
    const shell = host.cyl.shift();
    host.cylCount[shell === 'L' ? 'live' : 'blank'] -= 1;
    let ev;
    if (shell === 'B') {
      host.streak[actorId] += 1;
      ev = { seq: ++host.evSeq, kind: 'blank', pid: actorId, text: `${host.players[actorId].name} 철컥— 생존! (${host.streak[actorId]}연속)` };
      if (host.cyl.length === 0) {
        respin();
        ev = { seq: ++host.evSeq, kind: 'blank', pid: actorId, respin: true, text: `${host.players[actorId].name} 철컥— 생존! 실린더 재회전 (LIVE ${lives} / BLANK ${6 - lives})` };
      }
      host.turn = nextAliveId(actorId);
    } else {
      host.alive[actorId] = false;
      host.streak[actorId] = 0;
      ev = { seq: ++host.evSeq, kind: 'live', pid: actorId, out: true, text: `BANG! ${host.players[actorId].name} 실탄 발사 — 탈락` };
      const aliveIds = host.order.filter((id) => host.alive[id]);
      if (aliveIds.length <= 1) {
        host.finished = true;
        host.winnerId = aliveIds[0] || null;
        host.event = ev;
        publish({ phase: 'finished', finished: true, winnerId: host.winnerId, turn: null, event: ev, cyl: Object.assign({}, host.cylCount) });
        return;
      }
      respin();
      host.turn = nextAliveId(actorId);
      ev = { seq: ++host.evSeq, kind: 'live', pid: actorId, out: true, respin: true, text: `BANG! ${host.players[actorId].name} 탈락 — 실린더 재회전 (LIVE ${lives} / BLANK ${6 - lives})` };
    }
    host.event = ev;
    publish({ phase: 'play', turn: host.turn, event: ev, cyl: Object.assign({}, host.cylCount) });
  }

  function hostOnRoom(room) {
    if (!room || room.status !== 'playing') return;
    if (!host.on) {
      hostInit(room);
      return;
    }
    for (const id of host.order) {
      if (host.alive[id] && !room.players[id]) {
        host.alive[id] = false;
        const aliveIds = host.order.filter((x) => host.alive[x]);
        if (host.currentSt && !host.currentSt.finished) {
          if (aliveIds.length <= 1) {
            host.finished = true;
            host.winnerId = aliveIds[0] || null;
            publish({ phase: 'finished', finished: true, winnerId: host.winnerId, turn: null, event: { seq: ++host.evSeq, kind: 'live', pid: id, text: `${host.players[id].name} 퇴장 — 탈락` } });
          } else if (host.turn === id) {
            host.turn = nextAliveId(id);
            publish({ turn: host.turn, alive: Object.assign({}, host.alive) });
          } else publish({ alive: Object.assign({}, host.alive) });
        }
      }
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

  function submitLocal(action) {
    if (Net.isHost()) hostHandleAction(pid, action);
    else Net.sendAction(action);
  }

  function playEvent(st) {
    const ev = st.event;
    if (!ev || ev.seq === lastEv) return;
    lastEv = ev.seq;
    if (ev.kind === 'live') {
      audio.boom();
      fx.flash('red');
      fx.shake('lg');
      fx.hitstop(90);
    } else if (ev.kind === 'blank') {
      audio.shellClick();
      fx.flash('gold');
      audio.matchPing();
    } else if (ev.kind === 'spin') {
      audio.spin();
    }
  }

  function render() {
    if (!scope.alive) return;
    const room = Net.getRoom();
    const st = room && room.state;
    if (!st) {
      root.innerHTML = `<section class="game mp mp-rr">${mpHeaderHTML('RUSSIAN ROULETTE LIVE', '러시안 룰렛 라이브', code)}<div class="mp-wrap felt"><div class="mp-loading">게임을 준비하는 중…</div></div></section>`;
      return;
    }
    const iAmHost = Net.isHost();
    const myTurn = st.phase === 'play' && st.turn === pid && st.alive[pid] && !st.finished;
    const ev = st.event;
    const pLive = st.cyl.live + st.cyl.blank > 0 ? Math.round((st.cyl.live / (st.cyl.live + st.cyl.blank)) * 100) : 0;
    let hint;
    if (st.finished) hint = '게임 종료!';
    else if (myTurn) hint = `방아쇠를 당겨라! 다음 탄이 LIVE일 확률 ${pLive}% · BLANK면 생존!`;
    else hint = `${esc(st.players[st.turn] ? st.players[st.turn].name : '?')}의 차례… 실린더를 주목하세요!`;
    const blanks = Array.from({ length: Math.max(0, st.cyl.blank) }, () => '<span class="capsule blank"><i></i></span>').join('');
    const livesCaps = Array.from({ length: Math.max(0, st.cyl.live) }, () => '<span class="capsule live"><i></i></span>').join('');

    root.innerHTML = `
    <section class="game mp mp-rr">
      ${mpHeaderHTML('RUSSIAN ROULETTE LIVE', '러시안 룰렛 라이브', code)}
      <div class="mp-wrap felt rr-live-wrap">
        <div class="mp-hint">${icon('help', 13)} <span>${esc(hint)}</span><span class="mp-seat-chips">${icon('coin', 11)} POT ${fmt(st.pot)}</span></div>
        <div class="mp-players">${badges(st, pid, (id) => 'WIN ' + (st.streak[id] || 0))}</div>
        <div class="rr-live-center">
          <div class="rr-mini-cyl ${ev && ev.kind === 'spin' ? 'spin' : ''} ${myTurn ? 'hot' : ''}">
            <div class="rmc-core en">LIVE ${lives}</div>
            <i style="--i:0"></i><i style="--i:1"></i><i style="--i:2"></i><i style="--i:3"></i><i style="--i:4"></i><i style="--i:5"></i>
          </div>
          <div class="rr-live-info">
            <div class="rr-multbox locked">
              <span class="rr-mlabel en">CYLINDER · 남은 탄</span>
              <span class="rr-mnum tabular">LIVE ${st.cyl.live} <small>/</small> ${pLive}%</span>
              <span class="rr-pot tabular">${ev ? esc(ev.text) : ''}</span>
            </div>
            <div class="bs-caps rr-live-caps">${livesCaps}${blanks}</div>
          </div>
        </div>
        <div class="rr-actions">
          <button type="button" class="btn btn-crimson btn-lg rr-pullbtn" data-act="mp-pull" ${myTurn && !pending ? '' : 'disabled'}>
            ${icon('revolver', 18)} PULL TRIGGER <small>방아쇠 당기기 · LIVE 확률 ${pLive}%</small>
          </button>
        </div>
        <div class="mp-turnline">${st.finished ? '게임 종료' : myTurn ? '내 차례! 방아쇠를 당길 수 있어요.' : `${esc(st.players[st.turn] ? st.players[st.turn].name : '')} 차례…`}</div>
        ${st.finished ? overHTML(st, pid, iAmHost, 'ROULETTE OVER') : ''}
      </div>
    </section>`;
    playEvent(st);
  }

  function onRoom(room) {
    if (!scope.alive) return;
    if (!room) {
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
    const sig = JSON.stringify(st || null);
    if (sig === lastSig) return;
    lastSig = sig;
    pending = false;
    if (st) {
      ensureAnte(code, st.gameNo, st.ante || ante);
      if (st.finished) settleGame(state, audio, fx, { code, game: 'russian-roulette', st, ante: st.ante || ante, pid });
    }
    render();
  }

  scope.on(root, 'click', (e) => {
    audio.unlock();
    const el = e.target.closest('[data-act]');
    if (!el || el.disabled) return;
    const act = el.getAttribute('data-act');
    if (act === 'mp-help') {
      audio.click();
      ctx.openRules('russian-roulette');
      return;
    }
    if (act === 'mp-leave') {
      audio.click();
      leaveMp(ctx, '러시안 룰렛 라이브');
      return;
    }
    if (act === 'mp-pull') {
      if (pending) return;
      if (!Net.isHost()) pending = true;
      audio.tick();
      submitLocal({ type: 'pull' });
      if (!Net.isHost()) render();
    } else if (act === 'mp-again') {
      if (!Net.isHost()) return;
      audio.click();
      submitLocal({ type: 'restart' });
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
    name: 'russian-roulette-mp',
    destroy() {
      scope.destroy();
    },
    debug() {
      const room = Net.getRoom();
      return { screen: 'russian-roulette-mp', pid, host: Net.isHost(), transport: Net.transport(), code, chips: state.chips, state: room ? room.state : null, pending };
    },
  };
}
