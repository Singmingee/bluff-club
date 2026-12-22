// BLUFF CLUB — MULTI game: LIAR'S DICE (friend room, host-authoritative)
// Host rolls dice and writes each human's own dice to their private slot; everyone else only sees counts.

import { Net } from './net.js';
import { createScope, esc, fmt, signed, dieHTML, clamp, randInt, pick } from '../core/util.js';
import { icon } from '../core/icons.js';
import { RULES, toast } from '../core/ui.js';
import { mpHeaderHTML, ensureAnte, settleOnce, leaveMp } from './common.js';

const BOTS = [
  { name: 'DICE DEVIL', titleId: 'heart', aggr: 0.72 },
  { name: 'BLUFF BARON', titleId: 'master', aggr: 0.5 },
  { name: 'LUCKY LOU', titleId: 'rookie', aggr: 0.24 },
  { name: 'ALL-IN ANNIE', titleId: 'allin', aggr: 0.8 },
];
const SAY = {
  bid: ['받아라!', '이 정도는 간다.', '흥, 자신 있어.', '올려볼까?'],
  liar: ['거짓말!', '그건 아닌데?', '도전이다!'],
};

export function mountMpLiarsDice(root, ctx, opts = {}) {
  const { state, audio, fx } = ctx;
  const scope = createScope();
  const pid = Net.getPid();
  const code = opts.code || Net.getCode();
  const startRoom = Net.getRoom() || {};
  const ante = Number(startRoom.ante) || 200;
  const wild = !startRoom.config || startRoom.config.wild !== false;
  const maxPlayers = clamp(Number(startRoom.maxPlayers) || 4, 2, 4);
  const fillBots = !!startRoom.fillBots;

  let lastSig = '';
  let lastPrivSig = '';
  let pending = false;
  let uiBid = { count: 1, face: wild ? 2 : 1 };
  let inTick = false;
  let myHintSay = '';

  const host = {
    on: false,
    ready: false,
    gameNo: 1,
    roundNo: 0,
    order: [],
    players: {},
    dice: {},
    lastSeq: {},
    starter: 0,
    turn: null,
    bid: null,
    reveal: null,
    totalDice: 0,
    current: null,
    botToken: 0,
    revealToken: 0,
    nextToken: 0,
    rev: 0,
  };

  // ================= HOST ENGINE =================

  const humansCount = () => host.order.filter((id) => host.players[id] && !host.players[id].isBot).length;

  function nextAlive(fromId, include = false) {
    const n = host.order.length;
    const idx = Math.max(0, host.order.indexOf(fromId));
    if (include && host.players[fromId] && host.players[fromId].alive) return fromId;
    for (let k = 1; k <= n; k++) {
      const id = host.order[(idx + k) % n];
      if (host.players[id] && host.players[id].alive) return id;
    }
    return fromId;
  }

  function publish(extra = {}) {
    host.rev += 1;
    const st = Object.assign(
      {
        gameNo: host.gameNo,
        roundNo: host.roundNo,
        phase: 'bid',
        wild,
        ante,
        pot: ante * humansCount(),
        totalDice: host.totalDice,
        order: host.order.slice(),
        players: JSON.parse(JSON.stringify(host.players)),
        turn: host.turn,
        starter: host.starter,
        bid: host.bid ? Object.assign({}, host.bid) : null,
        reveal: host.reveal ? JSON.parse(JSON.stringify(host.reveal)) : null,
        finished: false,
        winnerId: null,
        rev: host.rev,
        say: myHintSay,
      },
      extra
    );
    host.current = st;
    Net.hostSetState(st);
  }

  function hostInit(room) {
    if (host.on) return;
    host.on = true;
    host.gameNo = 1;
    host.roundNo = 0;
    const humans = (room.order || Object.keys(room.players || {})).filter((id) => room.players[id]).map((id) => room.players[id]);
    const list = humans.map((p) => ({
      id: p.pid,
      name: p.name,
      titleId: p.titleId || 'rookie',
      titleText: p.titleText || '',
      isBot: false,
      diceCount: 5,
      alive: true,
    }));
    if (fillBots) {
      let bi = 0;
      for (let i = list.length; i < maxPlayers; i++) {
        const b = BOTS[bi % BOTS.length];
        bi += 1;
        list.push({ id: 'bot' + i, name: b.name, titleId: b.titleId, titleText: '', isBot: true, aggr: b.aggr, diceCount: 5, alive: true });
      }
    }
    host.order = list.map((p) => p.id);
    host.players = {};
    for (const p of list) host.players[p.id] = Object.assign({}, p);
    host.dice = {};
    host.lastSeq = {};
    host.starter = host.order[randInt(host.order.length)];
    hostStartRound();
  }

  function hostStartRound() {
    host.roundNo += 1;
    host.bid = null;
    host.reveal = null;
    for (const id of host.order) {
      const p = host.players[id];
      if (!p || !p.alive) continue;
      host.dice[id] = Array.from({ length: p.diceCount }, () => 1 + randInt(6));
    }
    for (const id of host.order) {
      if (host.players[id] && !host.players[id].isBot) Net.hostSetPrivate(id, { dice: (host.dice[id] || []).slice(), roundNo: host.roundNo, gameNo: host.gameNo });
    }
    host.totalDice = host.order.filter((id) => host.players[id] && host.players[id].alive).reduce((a, id) => a + host.players[id].diceCount, 0);
    host.turn = host.roundNo === 1 ? host.starter : nextAlive(host.starter);
    host.starter = host.turn;
    publish({ phase: 'bid', turn: host.turn, bid: null, reveal: null, finished: false, winnerId: null });
    if (host.players[host.turn] && host.players[host.turn].isBot) scheduleBot();
  }

  function scheduleBot() {
    const botId = host.turn;
    if (!botId || !host.players[botId] || !host.players[botId].isBot) return;
    const token = ++host.botToken;
    scope.wait(800 + randInt(320)).then((ok) => {
      if (!ok || token !== host.botToken) return;
      const st = host.current;
      if (!st || st.phase !== 'bid' || st.turn !== botId) return;
      hostHandleAction(botId, botDecide(botId));
    });
  }

  function botDecide(botId) {
    const p = host.players[botId];
    const dice = host.dice[botId] || [];
    const st = host.current;
    const n = dice.length;
    const T = st.totalDice;
    const mf = wild ? 2 : 1;
    const pSingle = wild ? 1 / 3 : 1 / 6;
    const matchOf = (face) => dice.reduce((a, d) => a + (d === face || (wild && face !== 1 && d === 1) ? 1 : 0), 0);
    const exp = (face) => matchOf(face) + (T - n) * pSingle;
    const sd = Math.sqrt(Math.max(1e-6, (T - n) * pSingle * (1 - pSingle)));
    const aggr = p.aggr || 0.5;
    const bid = st.bid;
    if (!bid) {
      let bestF = mf;
      let bestM = -1;
      for (let f = mf; f <= 6; f++) {
        const m = matchOf(f) + Math.random() * 0.3;
        if (m > bestM) {
          bestM = m;
          bestF = f;
        }
      }
      const bluff = Math.random() < 0.16 + aggr * 0.14;
      const face = bluff ? mf + randInt(7 - mf) : bestF;
      const count = clamp(Math.round(exp(face) + (Math.random() - 0.42) * 0.8), 1, T);
      return { type: 'bid', count, face };
    }
    const z = (bid.count - exp(bid.face)) / sd;
    const canRaise = !(bid.count >= T && bid.face >= 6);
    const thresh = 1.5 - aggr * 0.6 + (Math.random() - 0.5) * 0.5;
    if (!canRaise || z > thresh) return { type: 'liar' };
    const cands = [];
    for (let c = bid.count; c <= Math.min(T, bid.count + 2); c++) {
      for (let f = mf; f <= 6; f++) {
        if (c === bid.count && f <= bid.face) continue;
        const zc = (c - exp(f)) / sd;
        if (zc <= 0.65 + aggr * 0.55) cands.push({ count: c, face: f, score: zc + (c - bid.count > 1 ? 0.4 : 0) + Math.random() * 0.3 });
      }
    }
    if (cands.length) {
      cands.sort((a, b) => a.score - b.score);
      const idx = Math.random() < 0.2 + aggr * 0.28 ? Math.min(cands.length - 1, 1 + randInt(Math.min(2, cands.length))) : 0;
      return { type: 'bid', count: cands[idx].count, face: cands[idx].face };
    }
    if (z > 0.55 + Math.random() * 0.4) return { type: 'liar' };
    if (bid.face < 6) return { type: 'bid', count: bid.count, face: bid.face + 1 };
    if (bid.count < T) return { type: 'bid', count: bid.count + 1, face: mf };
    return { type: 'liar' };
  }

  function hostHandleAction(actorId, action) {
    if (!action || !host.current) return;
    const st = host.current;
    if (st.finished) {
      if (actorId !== host.hostPid) return;
      if (action.type === 'restart') {
        hostRestart();
      } else if (action.type === 'toLobby') {
        Net.hostPatch({ status: 'lobby', state: null, actions: {} });
      }
      return;
    }
    if (st.phase === 'roundEnd') {
      if (actorId === host.hostPid && action.type === 'next') {
        host.nextToken += 1;
        hostStartRound();
      }
      return;
    }
    if (st.phase !== 'bid' || st.turn !== actorId) return;
    const actor = host.players[actorId];
    if (!actor || !actor.alive) return;
    if (action.type === 'liar') {
      if (!st.bid) return;
      hostReveal(actorId);
      return;
    }
    if (action.type === 'bid') {
      const c = Math.floor(Number(action.count));
      const f = Math.floor(Number(action.face));
      const mf = wild ? 2 : 1;
      if (!Number.isFinite(c) || !Number.isFinite(f)) return;
      if (c < 1 || c > st.totalDice || f < mf || f > 6) return;
      if (st.bid && !(c > st.bid.count || (c === st.bid.count && f > st.bid.face))) return;
      host.bid = { count: c, face: f, playerId: actorId, name: actor.name };
      host.turn = nextAlive(actorId);
      myHintSay = actorId === host.hostPid ? '' : '';
      publish({ bid: Object.assign({}, host.bid), turn: host.turn });
      if (host.players[host.turn] && host.players[host.turn].isBot) scheduleBot();
    }
  }

  function hostReveal(challengerId) {
    const st = host.current;
    const bid = st.bid;
    if (!bid) return;
    host.botToken += 1;
    const aliveIds = host.order.filter((id) => host.players[id].alive);
    let actual = 0;
    const dice = {};
    for (const id of aliveIds) {
      const d = (host.dice[id] || []).slice();
      dice[id] = d;
      actual += d.filter((x) => x === bid.face || (wild && bid.face !== 1 && x === 1)).length;
    }
    const success = actual >= bid.count;
    const loserId = success ? challengerId : bid.playerId;
    host.reveal = { bid: Object.assign({}, bid), challengerId, bidderId: bid.playerId, actual, success, loserId, dice, done: false };
    host.bid = bid;
    publish({ phase: 'reveal', turn: null, reveal: JSON.parse(JSON.stringify(host.reveal)) });

    const token = ++host.revealToken;
    scope.wait(2800).then((ok) => {
      if (!ok || token !== host.revealToken) return;
      const loser = host.players[loserId];
      if (!loser) return;
      loser.diceCount = Math.max(0, loser.diceCount - 1);
      if (loser.diceCount === 0) loser.alive = false;
      host.starter = nextAlive(loserId, false);
      host.reveal = Object.assign({}, host.reveal, { done: true });
      if (loser.diceCount === 0) Net.hostSetPrivate(loserId, null);
      const alive = host.order.filter((id) => host.players[id].alive);
      if (alive.length <= 1) {
        publish({ phase: 'finished', reveal: JSON.parse(JSON.stringify(host.reveal)), turn: null, finished: true, winnerId: alive[0] || null });
        return;
      }
      publish({ phase: 'roundEnd', reveal: JSON.parse(JSON.stringify(host.reveal)), turn: null, starter: host.starter });
      const t2 = ++host.nextToken;
      scope.wait(6500).then((ok2) => {
        if (!ok2 || t2 !== host.nextToken) return;
        if (host.current && host.current.phase === 'roundEnd') hostStartRound();
      });
    });
  }

  function hostRestart() {
    host.nextToken += 1;
    host.revealToken += 1;
    host.botToken += 1;
    host.gameNo += 1;
    host.roundNo = 0;
    host.bid = null;
    host.reveal = null;
    host.dice = {};
    host.lastSeq = {};
    for (const id of host.order) {
      const p = host.players[id];
      if (!p) continue;
      p.alive = true;
      p.diceCount = 5;
    }
    host.starter = host.order[randInt(host.order.length)];
    hostStartRound();
  }

  function hostOnRoom(room) {
    if (!room || room.status !== 'playing') return;
    if (!host.on) {
      host.hostPid = room.hostId;
      hostInit(room);
      return;
    }
    // handle humans who left mid-game → eliminated
    for (const id of host.order) {
      const p = host.players[id];
      if (p && !p.isBot && !room.players[id] && p.alive) {
        p.alive = false;
        p.diceCount = 0;
        host.dice[id] = [];
        if (host.current && !host.current.finished && host.current.phase !== 'reveal' && host.current.phase !== 'finished') {
          if (host.current.phase === 'bid') {
            if (host.turn === id) {
              host.turn = nextAlive(id);
              publish({ turn: host.turn, players: JSON.parse(JSON.stringify(host.players)) });
              if (host.players[host.turn] && host.players[host.turn].isBot) scheduleBot();
            } else {
              publish({ players: JSON.parse(JSON.stringify(host.players)) });
            }
          }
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

  // host's own UI action path
  function submitLocal(action) {
    if (Net.isHost()) hostHandleAction(pid, action);
    else Net.sendAction(action);
  }

  // ================= CLIENT VIEW =================

  function finishedSettle(st) {
    settleOnce(`${code}.liars-dice.${st.gameNo}`, () => {
      const won = st.winnerId === pid;
      if (won) {
        state.payout(st.pot);
        const net = st.pot - ante;
        state.recordRound({ game: 'liars-dice', net, note: `멀티 ${st.order.filter((id) => !String(id).startsWith('bot')).length}인전 우승! 순 ${signed(net)}`, win: true, extra: { best: st.order.length } });
        audio.win();
        fx.confetti();
        fx.coinsFrom(fx.w / 2, fx.h / 2, '#chipPill', 16);
      } else {
        state.recordRound({ game: 'liars-dice', net: -ante, note: '멀티 라이어스 다이스 패배', win: false });
        audio.lose();
      }
    });
  }

  function resetUiBidToMin(st) {
    const mf = wild ? 2 : 1;
    const cur = st.bid;
    if (!cur) {
      uiBid = { count: Math.min(1, st.totalDice), face: mf };
    } else if (cur.face < 6) {
      uiBid = { count: cur.count, face: cur.face + 1 };
    } else if (cur.count < st.totalDice) {
      uiBid = { count: cur.count + 1, face: mf };
    } else {
      uiBid = { count: cur.count, face: cur.face };
    }
  }

  function normalizeUiBid(st) {
    const mf = wild ? 2 : 1;
    const cur = st.bid;
    let c = clamp(uiBid.count, cur ? cur.count : 1, st.totalDice);
    let f = clamp(uiBid.face, mf, 6);
    if (cur && c === cur.count && f <= cur.face) {
      if (cur.face < 6) f = cur.face + 1;
      else if (c < st.totalDice) {
        c += 1;
        f = mf;
      }
    }
    uiBid = { count: c, face: f };
  }

  function myPriv(st) {
    const pv = Net.getPriv();
    if (!pv || !st) return [];
    if (pv.gameNo !== undefined && pv.gameNo !== st.gameNo) return [];
    if (pv.roundNo !== undefined && pv.roundNo !== st.roundNo) return [];
    return Array.isArray(pv.dice) ? pv.dice : [];
  }

  function playerBadge(p, isMe) {
    const title = p.titleText || '';
    return `<span class="mp-av ring-${p.titleId || 'rookie'}">${esc(String(p.name || '?').slice(0, 2).toUpperCase())}</span>
      <span class="mp-pid"><b class="en">${esc(p.name || '')}</b>${isMe ? '<em class="lb-tag you">YOU</em>' : ''}${p.isBot ? '<em class="lb-tag ai">AI</em>' : ''}${title ? `<span class="title-chip title-${p.titleId || 'rookie'}">${esc(title)}</span>` : ''}</span>`;
  }

  function render() {
    if (!scope.alive) return;
    const room = Net.getRoom();
    const st = room && room.state;
    if (!st) {
      root.innerHTML = `<section class="game mp mp-ld">${mpHeaderHTML("LIAR'S DICE", '라이어스 다이스', code, ctx)}<div class="mp-wrap felt"><div class="mp-loading">게임을 준비하는 중…</div></div></section>`;
      return;
    }
    const me = st.players[pid];
    const myDice = myPriv(st);
    const iAmHost = Net.isHost();
    const isMyTurn = st.phase === 'bid' && st.turn === pid;
    const reveal = st.reveal;
    const over = st.finished;
    const opps = st.order.filter((id) => id !== pid && st.players[id]);
    const names = (id) => (st.players[id] ? st.players[id].name : id);
    const alive = st.order.filter((id) => st.players[id] && st.players[id].alive);

    let hint;
    if (over) hint = '게임 종료!';
    else if (st.phase === 'reveal') hint = '전원 주사위 공개 중… 입찰이 맞았는지 확인하세요!';
    else if (st.phase === 'roundEnd') hint = iAmHost ? '결과 확인! [다음 라운드]를 누르거나 잠시 후 자동 시작됩니다.' : '방장이 다음 라운드를 시작하길 기다리는 중…';
    else if (isMyTurn) hint = '내 주사위를 확인하고, 더 높게 입찰하거나 LIAR!를 외치세요!';
    else hint = `${names(st.turn)} 차례… 상대 입찰을 예측해 보세요!`;

    let bodyHTML = '';
    if (over) {
      const won = st.winnerId === pid;
      const wName = names(st.winnerId) || '?';
      bodyHTML = `<div class="over-back mp-over">
        <div class="over-card ${won ? 'win' : 'lose'}">
          <div class="over-kicker en">MULTI · GAME OVER</div>
          <h2 class="over-title en">${won ? 'WINNER!' : 'ELIMINATED'}</h2>
          <p class="over-sub">${won ? `${esc(state.nickname)} — 멀티 판돈 ${fmt(st.pot)} CHIPS 획득!` : `${esc(wName)} 우승 — 판돈 ${fmt(st.pot)} CHIPS`}</p>
          <div class="over-num tabular ${won ? 'pos' : 'neg'}">${signed(won ? st.pot - ante : -ante)} CHIPS</div>
          <div class="over-btns">
            ${iAmHost ? `<button type="button" class="btn btn-gold btn-lg" data-act="mp-again">${icon('bolt', 15)} 한 판 더</button><button type="button" class="btn btn-ghost" data-act="mp-to-lobby">방으로 돌아가기</button>` : `<button type="button" class="btn btn-ghost btn-lg" data-act="mp-leave">${icon('logout', 14)} 방 나가기</button>`}
          </div>
          ${!iAmHost ? '<p class="mp-waitnote">방장이 [한 판 더]를 누르면 새 게임이 시작됩니다.</p>' : ''}
        </div>
      </div>`;
      renderShell(hint, '', bodyHTML);
      return;
    }

    if (reveal) {
      let matchTotal = 0;
      const rows = alive
        .map((id) => {
          const p = st.players[id];
          const dice = (reveal.dice && reveal.dice[id]) || [];
          const spans = dice
            .map((d, i) => {
              const isMatch = d === reveal.bid.face || (wild && reveal.bid.face !== 1 && d === 1);
              const wrap = `<span class="mp-die ${isMatch ? 'match' : ''} ${wild && d === 1 && reveal.bid.face !== 1 ? 'wild' : ''}" style="animation-delay:${(matchTotal + i) * 55}ms">${dieHTML(d, 'rv-die')}</span>`;
              return wrap;
            })
            .join('');
          const matches = dice.filter((d) => d === reveal.bid.face || (wild && reveal.bid.face !== 1 && d === 1)).length;
          matchTotal += matches;
          const isLoser = reveal.done && reveal.loserId === id;
          const isOut = reveal.done && isLoser && st.players[id].diceCount === 0;
          return `<div class="mp-rv-row ${id === pid ? 'me' : ''} ${isLoser ? 'loser' : ''} ${isOut ? 'out' : ''}">
            <div class="mp-rv-who">${playerBadge(p, id === pid)}<span class="mp-rv-count tabular">${matches} / ${reveal.bid.count}</span></div>
            <div class="mp-rv-dice">${spans}</div>
          </div>`;
        })
        .join('');
      const finalCount = reveal.dice ? Object.values(reveal.dice).flat().filter((d) => d === reveal.bid.face || (wild && reveal.bid.face !== 1 && d === 1)).length : 0;
      const verdict = reveal.done
        ? `<div class="mp-rv-verdict ${reveal.success ? 'true' : 'false'}">
            <b class="en">${reveal.success ? 'BID WAS TRUE!' : 'BLUFF CAUGHT!'}</b>
            <span>실제 ${reveal.bid.face}눈 <b class="tabular">${reveal.actual}개</b> · 입찰 <b class="tabular">${reveal.bid.count}개</b> → ${reveal.success ? '입찰 적중! 도전자 패' : '거짓말 탄로! 입찰자 패'}</span>
            <span class="rv-loser">${esc(names(reveal.loserId))} ${st.players[reveal.loserId].alive ? `주사위 1개 상실 (남은 ${st.players[reveal.loserId].diceCount}개)` : '주사위 0개 — OUT!'}</span>
          </div>
          ${st.phase === 'roundEnd' && iAmHost ? `<button type="button" class="btn btn-gold btn-lg rv-next" data-act="mp-next">다음 라운드 ${icon('arrowRight', 15)}</button>` : ''}`
        : `<div class="mp-rv-loading"><span class="wait-dots"><i></i><i></i><i></i></span> 주사위 공개 중…</div>`;
      bodyHTML = `<div class="mp-reveal">
        <div class="mp-rv-banner"><span class="rv-liar en">LIAR!</span><span class="rv-sub">${esc(names(reveal.challengerId))}의 도전 → 입찰 <b>${reveal.bid.count} × ${reveal.bid.face}눈</b>${wild ? ' · 1 만능' : ''} · <i>총 매치 <b id="mpMatchTotal" class="tabular">${finalCount}</b></i></span></div>
        <div class="mp-rv-rows">${rows}</div>
        <div class="mp-rv-result" id="mpRvResult">${verdict}</div>
      </div>`;
      renderShell(hint, '', bodyHTML);
      return;
    }

    // playing: opponents + center + self + actions
    const oppsHTML = opps
      .map((id) => {
        const p = st.players[id];
        const active = st.phase === 'bid' && st.turn === id;
        return `<div class="mp-opp ${active ? 'active' : ''} ${!p.alive ? 'out' : ''}" data-pid="${id}">
          <div class="mp-opp-head">${playerBadge(p, false)}<span class="mp-opp-count tabular">${icon('dice', 12)} ×${p.diceCount}</span></div>
          <div class="mp-opp-cups">${Array.from({ length: p.diceCount }, () => '<span class="mini-cup"></span>').join('') || '<span class="opp-none">OUT</span>'}</div>
          ${active ? '<div class="opp-bubble thinking">생각 중<span class="dots"><i>.</i><i>.</i><i>.</i></span></div>' : ''}
          ${!p.alive ? '<span class="out-stamp en">OUT</span>' : ''}
        </div>`;
      })
      .join('');

    const b = st.bid;
    const bidHTML = b
      ? `<div class="ld-bidbox has"><div class="bid-label en">CURRENT BID <span>현재 입찰</span></div>
          <div class="bid-value">${dieHTML(b.face, 'bid-die')}<span class="bid-x">×</span><span class="bid-count tabular">${b.count}</span></div>
          <div class="bid-by">${esc(b.name || names(b.playerId))}의 입찰 · 전체 주사위 ${st.totalDice}개${wild ? ' · 1 만능' : ''}</div></div>`
      : `<div class="ld-bidbox"><div class="bid-label en">CURRENT BID <span>현재 입찰</span></div>
          <div class="bid-value empty">—</div><div class="bid-by">아직 입찰 없음 · 첫 입찰을 열어라! · 전체 ${st.totalDice}개${wild ? ' · 1 만능' : ''}</div></div>`;

    const counts = {};
    myDice.forEach((d) => (counts[d] = (counts[d] || 0) + 1));
    const parts = Object.keys(counts)
      .map(Number)
      .sort((x, y) => x - y)
      .map((f) => `${f}×${counts[f]}${wild && f === 1 ? '(만능)' : ''}`);

    const selfHTML = `<div class="ld-self mp-self">
      <div class="self-head"><span class="self-tag en">YOU</span><b class="self-name">${esc(state.nickname)}</b><span class="self-left tabular">${icon('dice', 12)} ×${me ? me.diceCount : 0}</span><div class="self-counts tabular">${myDice.length ? esc(parts.join(' · ')) : ''}</div></div>
      <div class="cup-row open">
        <div class="cup-area open"><div class="cup-dice">${myDice.length ? myDice.map((d) => dieHTML(d, 'ld-die' + (wild && d === 1 ? ' wild' : ''))).join('') : '<span class="empty-dice">—</span>'}</div></div>
        ${myDice.length ? '' : '<span class="mp-priv-note">이번 라운드 내 주사위가 아직 도착하지 않았습니다…</span>'}
      </div>
    </div>`;

    normalizeUiBid(st);
    const mf = wild ? 2 : 1;
    const faces = [];
    for (let f = mf; f <= 6; f++) faces.push(f);
    const legal = !b || uiBid.count > b.count || (uiBid.count === b.count && uiBid.face > b.face);
    const faceBlocked = (f) => (b ? uiBid.count < b.count || (uiBid.count === b.count && f <= b.face) : false);

    let actionsHTML = '';
    if (st.phase === 'bid' && isMyTurn) {
      actionsHTML = `<div class="ld-actions myturn mp-actions">
        <div class="act-head"><span class="turn-chip">${icon('bolt', 12)} 내 차례</span><span class="act-tip">${b ? '입찰을 올리거나, 의심되면 LIAR!' : '첫 입찰을 열어 주세요'}</span></div>
        <div class="bid-builder">
          <div class="bb-count">
            <button class="stp" type="button" data-act="mp-cnt-" aria-label="개수 내리기" ${uiBid.count <= (b ? b.count : 1) ? 'disabled' : ''}>−</button>
            <div class="bb-num"><span class="tabular">${uiBid.count}</span><small>개</small></div>
            <button class="stp" type="button" data-act="mp-cnt+" aria-label="개수 올리기" ${uiBid.count >= st.totalDice ? 'disabled' : ''}>+</button>
          </div>
          <div class="bb-faces">${faces.map((f) => `<button type="button" class="face-btn ${uiBid.face === f ? 'sel' : ''}" data-act="mp-face" data-face="${f}" ${faceBlocked(f) ? 'disabled' : ''}>${dieHTML(f, 'fd')}</button>`).join('')}</div>
        </div>
        <div class="act-btns">
          <button class="btn btn-crimson btn-lg act-liar" type="button" data-act="mp-liar" ${b && !pending ? '' : 'disabled'}>LIAR! <small>거짓말!</small></button>
          <button class="btn btn-gold btn-lg act-bid" type="button" data-act="mp-bid" ${legal && !pending ? '' : 'disabled'}>BID <small>${uiBid.count}× ${uiBid.face}눈</small></button>
        </div>
      </div>`;
    } else {
      actionsHTML = `<div class="ld-actions waiting mp-actions"><span class="wait-dots"><i></i><i></i><i></i></span><span>${st.turn ? `${esc(names(st.turn))} 차례…` : '…'}</span></div>`;
    }

    bodyHTML = `
      <div class="mp-opps ${opps.length === 1 ? 'one' : ''}">${oppsHTML}</div>
      <div class="mp-center ld-center">${bidHTML}</div>
      ${selfHTML}
      ${actionsHTML}`;
    renderShell(hint, '', bodyHTML);
  }

  function renderShell(hint, extraClass, bodyHTML) {
    const room = Net.getRoom();
    root.innerHTML = `
    <section class="game mp mp-ld">
      ${mpHeaderHTML("LIAR'S DICE", '라이어스 다이스', code, ctx)}
      <div class="mp-wrap felt ${extraClass || ''}">
        <div class="mp-hint">${icon('help', 13)} <span>${esc(hint)}</span><span class="mp-seat-chips">${icon('coin', 11)} POT ${fmt(room && room.state ? room.state.pot : ante)}</span></div>
        ${bodyHTML}
        ${extraClass === 'over' ? '' : ''}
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
      ensureAnte(code, st.gameNo, st.ante || ante);
      if (st.finished) finishedSettle(st);
      if (st.phase === 'bid' && st.turn === pid && !prevMyTurn) resetUiBidToMin(st);
      prevMyTurn = st.phase === 'bid' && st.turn === pid;
    }
    render();
  }
  let prevMyTurn = false;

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
      ctx.openRules('liars-dice');
      return;
    }
    if (act === 'mp-leave') {
      audio.click();
      leaveMp(ctx, '라이어스 다이스');
      return;
    }
    if (!st) return;

    if (act === 'mp-cnt-') {
      const cur = st.bid;
      uiBid.count = clamp(uiBid.count - 1, cur ? cur.count : 1, st.totalDice);
      normalizeUiBid(st);
      audio.tick();
      render();
    } else if (act === 'mp-cnt+') {
      uiBid.count = clamp(uiBid.count + 1, st.bid ? st.bid.count : 1, st.totalDice);
      normalizeUiBid(st);
      audio.tick();
      render();
    } else if (act === 'mp-face') {
      uiBid.face = Number(el.getAttribute('data-face'));
      audio.tick();
      render();
    } else if (act === 'mp-bid') {
      if (pending) return;
      normalizeUiBid(st);
      const cur = st.bid;
      const legal = !cur || uiBid.count > cur.count || (uiBid.count === cur.count && uiBid.face > cur.face);
      if (!legal) return;
      audio.chip(0, 2);
      if (!Net.isHost()) pending = true;
      submitLocal({ type: 'bid', count: uiBid.count, face: uiBid.face });
      if (!Net.isHost()) render();
    } else if (act === 'mp-liar') {
      if (pending || !st.bid) return;
      audio.liarStab();
      fx.flash('gold');
      if (!Net.isHost()) pending = true;
      submitLocal({ type: 'liar' });
      if (!Net.isHost()) render();
    } else if (act === 'mp-next') {
      if (!Net.isHost()) return;
      audio.click();
      submitLocal({ type: 'next' });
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

  // reveal sound cues on signature change
  let lastPhase = '';
  function cuePhase() {
    const room = Net.getRoom();
    const st = room && room.state;
    if (!st) return;
    if (st.phase !== lastPhase) {
      if (st.phase === 'reveal') audio.liarStab();
      else if (st.phase === 'roundEnd') audio.cupSlam();
      else if (st.phase === 'finished') audio.thump();
      lastPhase = st.phase;
    }
  }
  const unsubCue = Net.subscribe(() => cuePhase());
  scope.add(unsubCue);

  const unsub = Net.subscribe(onRoom);
  scope.add(() => {
    unsub();
  });

  // boot
  onRoom(Net.getRoom());
  if (!Net.getRoom()) {
    ctx.go('#/lobby');
  }

  return {
    name: 'liars-dice-mp',
    destroy() {
      scope.destroy();
    },
    debug() {
      const room = Net.getRoom();
      return {
        screen: 'liars-dice-mp',
        pid,
        host: Net.isHost(),
        transport: Net.transport(),
        code,
        chips: state.chips,
        phase: room && room.state ? room.state.phase : null,
        state: room ? room.state : null,
        priv: Net.getPriv(),
        pending,
        uiBid: Object.assign({}, uiBid),
      };
    },
  };
}
