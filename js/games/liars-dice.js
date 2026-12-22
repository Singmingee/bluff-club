// BLUFF CLUB — GAME 01: LIAR'S DICE (라이어스 다이스)
// 2–4 players, 5 dice each, Perudo-style bidding with optional wild ones, cup-flip reveal.

import { createScope, clamp, esc, fmt, signed, dieHTML, randInt, pick } from '../core/util.js';
import { icon } from '../core/icons.js';
import { RULES, toast } from '../core/ui.js';

const BOTS = [
  { name: 'DICE DEVIL', kr: '주사위 악마', mark: 'DD', aggr: 0.72, style: 'devil' },
  { name: 'BLUFF BARON', kr: '블러프 남작', mark: 'BB', aggr: 0.5, style: 'baron' },
  { name: 'LUCKY LOU', kr: '럭키 루', mark: 'LL', aggr: 0.24, style: 'lou' },
];
const SAY_THINK = ['흠…', '쉿…', '어디 보자'];
const SAY_BID = ['받아라!', '이 정도는 간다.', '흥, 자신 있어.', '올려볼까?', '눈을 보나?'];
const SAY_LIAR = ['거짓말!', '그건 아닌데?', '속이지 마라!', '도전이다!'];
const SAY_OPEN = ['내가 문다!', '판을 열지.', '시작한다!'];

export function mountLiarsDice(root, ctx, query = {}) {
  const { state, audio, fx } = ctx;
  const scope = createScope();

  const G = {
    phase: 'setup', // setup | rolling | bid | reveal | roundEnd | gameOver
    settings: { players: 3, wild: state.wildOn, ante: 200 },
    players: [],
    pot: 0,
    totalDice: 0,
    starter: 0,
    turn: 0,
    currentBid: null,
    peek: false,
    bid: { count: 1, face: 2 },
    thinkingId: null,
    say: {},
    reveal: null,
    roundNo: 0,
    settled: false,
    over: null,
    busy: false,
  };

  const wild = () => !!G.settings.wild;
  const minFace = () => (wild() ? 2 : 1);
  const alivePlayers = () => G.players.filter((p) => p.alive);
  const nm = (p) => (p.human ? 'YOU' : p.name);

  // ================= SETUP =================

  function renderSetup() {
    G.phase = 'setup';
    const s = G.settings;
    const ante = s.ante;
    const potPreview = ante * s.players;
    const seg = (key, val, label, sub) =>
      `<button type="button" class="seg-btn ${String(s[key]) === String(val) ? 'active' : ''}" data-act="set" data-key="${key}" data-v="${val}"><b>${label}</b><small>${sub}</small></button>`;
    const poor = state.chips < ante;
    root.innerHTML = `
    <section class="game ld">
      ${gbarHTML()}
      <div class="setup-wrap felt">
        <div class="setup-card">
          <div class="setup-kicker">GAME SETUP · 게임 설정</div>
          <h2 class="setup-title en">LIAR'S <em>DICE</em></h2>
          <p class="setup-desc">5개의 주사위, 1개의 거짓말. 상대 입찰을 의심하고, 마지막까지 살아남아라.</p>
          <div class="setup-row">
            <span class="setup-label">참가 인원</span>
            <div class="seg">
              ${seg('players', 2, '2인', 'YOU vs AI 1')}
              ${seg('players', 3, '3인', 'YOU vs AI 2')}
              ${seg('players', 4, '4인', 'YOU vs AI 3')}
            </div>
          </div>
          <div class="setup-row">
            <span class="setup-label">1은 만능 눈</span>
            <div class="seg">
              ${seg('wild', 1, 'ON', '1이 어떤 눈으로도 인정')}
              ${seg('wild', 0, 'OFF', '1은 그냥 1눈')}
            </div>
          </div>
          <div class="setup-row">
            <span class="setup-label">판돈 (안티)</span>
            <div class="seg">
              ${seg('ante', 100, '100', '가볍게')}
              ${seg('ante', 200, '200', '기본')}
              ${seg('ante', 500, '500', '하이롤')}
            </div>
          </div>
          <div class="setup-foot">
            <span class="setup-pot">우승 상금 <b class="tabular">${fmt(potPreview)}</b> CHIPS <small>(내 판돈 ${fmt(ante)})</small></span>
            <div class="setup-btns">
              <button type="button" class="btn btn-ghost btn-lg" data-act="instant">${icon('bolt', 15)} INSTANT PLAY</button>
              <button type="button" class="btn btn-gold btn-lg" data-act="start" ${poor ? 'disabled' : ''}>START GAME ${icon('arrowRight', 15)}</button>
            </div>
          </div>
          ${poor ? `<p class="setup-warn">${icon('shield', 13)} 칩이 부족해요. 로비에서 일일 보너스(+2,500)를 받거나 구제 충전을 이용하세요.</p>` : ''}
        </div>
      </div>
    </section>`;
  }

  function gbarHTML() {
    return `<div class="gbar">
      <button class="btn btn-ghost btn-sm gbar-back" type="button" data-act="back">${icon('arrowLeft', 14)} <span>LOBBY</span></button>
      <div class="gbar-title"><span class="en">LIAR'S DICE</span><small>라이어스 다이스</small></div>
      <span class="gbar-chips">${icon('coin', 13)} <b class="tabular">${fmt(state.chips)}</b></span>
      <button class="icon-btn gbar-help" type="button" data-act="help" aria-label="게임 방법">${icon('help', 18)}</button>
    </div>`;
  }

  // ================= GAME START =================

  function startGame() {
    const s = G.settings;
    if (state.chips < s.ante) {
      toast('칩이 부족해요 — 일일 보너스를 받아가세요!', 'warn');
      renderSetup();
      return;
    }
    state.setWildOn(!!s.wild);
    state.take(s.ante);
    G.players = [
      { id: 0, human: true, name: state.nickname, kr: 'YOU', mark: 'YOU', aggr: 0.5, style: 'you', diceCount: 5, dice: [], alive: true },
      ...BOTS.slice(0, s.players - 1).map((b, i) => ({
        id: i + 1,
        human: false,
        name: b.name,
        kr: b.kr,
        mark: b.mark,
        aggr: b.aggr,
        style: b.style,
        diceCount: 5,
        dice: [],
        alive: true,
      })),
    ];
    G.pot = s.ante * s.players;
    G.starter = randInt(G.players.length);
    G.roundNo = 0;
    G.settled = false;
    G.over = null;
    G.reveal = null;
    G.currentBid = null;
    G.busy = false;
    startRound();
  }

  async function startRound() {
    if (!scope.alive) return;
    G.roundNo += 1;
    G.reveal = null;
    G.currentBid = null;
    G.say = {};
    G.thinkingId = null;
    G.peek = false;
    G.busy = true;
    G.phase = 'rolling';
    for (const p of G.players) {
      if (!p.alive) continue;
      p.dice = Array.from({ length: p.diceCount }, () => 1 + randInt(6));
    }
    G.totalDice = alivePlayers().reduce((a, p) => a + p.diceCount, 0);
    renderBoard();
    audio.diceShake(0.42);
    if (!(await scope.wait(460))) return;
    audio.cupSlam();
    if (!(await scope.wait(300))) return;
    G.busy = false;
    G.phase = 'bid';
    G.turn = nextAliveFrom(G.starter, false);
    beginTurn();
  }

  function nextAliveFrom(startId, includeStart = true) {
    const n = G.players.length;
    if (includeStart && G.players[startId % n].alive) return startId % n;
    for (let k = 1; k <= n; k++) {
      const idx = (startId + k) % n;
      if (G.players[idx].alive) return idx;
    }
    return startId % n;
  }

  function beginTurn() {
    const p = G.players[G.turn];
    if (!p || !p.alive) {
      advanceTurn();
      return;
    }
    if (p.human) {
      G.peek = true;
      G.thinkingId = null;
      G.bid = defaultBid();
      renderBoard();
      audio.heartbeat();
    } else {
      renderBoard();
      aiTurn(p);
    }
  }

  function advanceTurn() {
    G.say = {};
    G.turn = nextAliveFrom(G.turn, false);
    beginTurn();
  }

  // ================= BID LOGIC =================

  function normalizeBid() {
    const cur = G.currentBid;
    const mf = minFace();
    let count = clamp(G.bid.count, cur ? cur.count : 1, G.totalDice);
    let face = clamp(G.bid.face, mf, 6);
    if (cur && count === cur.count && face <= cur.face) {
      if (cur.face < 6) face = cur.face + 1;
      else if (count < G.totalDice) {
        count += 1;
        face = mf;
      }
    }
    G.bid = { count, face };
  }

  function defaultBid() {
    const cur = G.currentBid;
    const mf = minFace();
    if (!cur) return { count: Math.min(1, G.totalDice), face: mf };
    if (cur.face < 6) return { count: cur.count, face: cur.face + 1 };
    if (cur.count < G.totalDice) return { count: cur.count + 1, face: mf };
    return { count: cur.count, face: cur.face };
  }

  function isLegalBid(count, face) {
    const mf = minFace();
    if (count < 1 || count > G.totalDice) return false;
    if (face < mf || face > 6) return false;
    const cur = G.currentBid;
    if (!cur) return true;
    return count > cur.count || (count === cur.count && face > cur.face);
  }

  function faceBlocked(count, face) {
    const mf = minFace();
    if (face < mf) return true;
    const cur = G.currentBid;
    if (!cur) return false;
    return count < cur.count || (count === cur.count && face <= cur.face);
  }

  function minLegalRaise(bid) {
    if (!bid) return { count: 1, face: minFace() };
    if (bid.face < 6) return { count: bid.count, face: bid.face + 1 };
    if (bid.count < G.totalDice) return { count: bid.count + 1, face: minFace() };
    return null;
  }

  function humanBid() {
    if (G.phase !== 'bid' || G.turn !== 0 || G.busy) return;
    normalizeBid();
    if (!isLegalBid(G.bid.count, G.bid.face)) {
      audio.error();
      return;
    }
    G.currentBid = { count: G.bid.count, face: G.bid.face, playerId: 0 };
    G.say = {};
    audio.chip(0, 3);
    advanceTurn();
  }

  function humanLiar() {
    if (G.phase !== 'bid' || G.turn !== 0 || G.busy) return;
    if (!G.currentBid) return;
    G.say = {};
    doReveal(0);
  }

  function bumpCount(delta) {
    if (G.phase !== 'bid' || G.turn !== 0 || G.busy) return;
    const cur = G.currentBid;
    const minCount = cur ? cur.count : 1;
    G.bid.count = clamp(G.bid.count + delta, minCount, G.totalDice);
    normalizeBid();
    audio.tick();
    renderBoard();
  }

  function pickFace(f) {
    if (G.phase !== 'bid' || G.turn !== 0 || G.busy) return;
    if (faceBlocked(G.bid.count, f)) return;
    G.bid.face = f;
    audio.tick();
    renderBoard();
  }

  // ================= AI =================

  function aiDecide(p) {
    const w = wild();
    const n = p.dice.length;
    const T = G.totalDice;
    const mf = minFace();
    const pSingle = w ? 1 / 3 : 1 / 6;
    const matchOf = (face) => p.dice.reduce((a, d) => a + (d === face || (w && face !== 1 && d === 1) ? 1 : 0), 0);
    const exp = (face) => matchOf(face) + (T - n) * pSingle;
    const sd = Math.sqrt(Math.max(1e-6, (T - n) * pSingle * (1 - pSingle)));
    const aggr = p.aggr || 0.5;
    const bid = G.currentBid;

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
      let count = Math.round(exp(face) + (Math.random() - 0.42) * 0.8);
      count = clamp(count, 1, T);
      return { type: 'bid', count, face };
    }

    const z = (bid.count - exp(bid.face)) / sd;
    const canRaise = !(bid.count >= T && bid.face >= 6);
    const thresh = 1.5 - aggr * 0.6 + (Math.random() - 0.5) * 0.5;
    if (!canRaise || z > thresh) return { type: 'liar' };

    const cands = [];
    const maxCount = Math.min(T, bid.count + 2);
    for (let c = bid.count; c <= maxCount; c++) {
      for (let f = mf; f <= 6; f++) {
        if (c === bid.count && f <= bid.face) continue;
        const zc = (c - exp(f)) / sd;
        const limit = 0.65 + aggr * 0.55;
        if (zc <= limit) {
          cands.push({ count: c, face: f, score: zc + (c - bid.count > 1 ? 0.4 : 0) + Math.random() * 0.3 });
        }
      }
    }
    if (cands.length) {
      cands.sort((a, b) => a.score - b.score);
      const bold = Math.random() < 0.2 + aggr * 0.28;
      const idx = bold ? Math.min(cands.length - 1, 1 + randInt(Math.min(2, cands.length))) : 0;
      return { type: 'bid', count: cands[idx].count, face: cands[idx].face };
    }
    if (z > 0.55 + Math.random() * 0.4) return { type: 'liar' };
    const min = minLegalRaise(bid);
    return min ? { type: 'bid', count: min.count, face: min.face } : { type: 'liar' };
  }

  async function aiTurn(p) {
    if (!scope.alive || G.phase !== 'bid' || G.turn !== p.id) return;
    G.thinkingId = p.id;
    G.say[p.id] = pick(SAY_THINK);
    renderBoard();
    audio.thump();
    if (!(await scope.wait(680 + randInt(420)))) return;
    if (G.phase !== 'bid' || G.turn !== p.id || G.busy) return;
    const decision = aiDecide(p);
    G.thinkingId = null;
    if (decision.type === 'liar') {
      G.say[p.id] = pick(SAY_LIAR);
      renderBoard();
      audio.click();
      if (!(await scope.wait(280))) return;
      if (G.phase !== 'bid' || G.turn !== p.id) return;
      doReveal(p.id);
      return;
    }
    G.say[p.id] = pick(G.currentBid ? SAY_BID : SAY_OPEN);
    G.currentBid = { count: decision.count, face: decision.face, playerId: p.id };
    audio.chip(0, 2);
    renderBoard();
    if (!(await scope.wait(380))) return;
    if (G.phase !== 'bid' || G.turn !== p.id) return;
    advanceTurn();
  }

  // ================= REVEAL =================

  function countMatches(dice, face) {
    const w = wild();
    return dice.reduce((a, d) => a + (d === face || (w && face !== 1 && d === 1) ? 1 : 0), 0);
  }

  async function doReveal(challengerId) {
    if (G.phase !== 'bid' || !G.currentBid) return;
    const bid = Object.assign({}, G.currentBid);
    G.busy = true;
    G.phase = 'reveal';
    G.thinkingId = null;
    G.peek = false;
    G.say = {};
    const participants = alivePlayers();
    let actual = 0;
    for (const p of participants) actual += countMatches(p.dice, bid.face);
    const success = actual >= bid.count;
    const loserId = success ? challengerId : bid.playerId;
    G.reveal = { bid, challengerId, bidderId: bid.playerId, actual, success, loserId, matchCount: 0, done: false };

    audio.liarStab();
    fx.shake('sm');
    fx.flash('gold');
    renderRevealShell();

    if (!(await scope.wait(600))) return;

    for (const p of participants) {
      if (!p.alive) continue;
      const row = root.querySelector(`.rv-row[data-pid="${p.id}"]`);
      if (!row) continue;
      row.classList.add('show');
      audio.cupSlam();
      if (!(await scope.wait(170))) return;
      const diceWrap = row.querySelector('.rv-dice');
      for (const d of p.dice) {
        const isMatch = d === bid.face || (wild() && bid.face !== 1 && d === 1);
        const wrap = document.createElement('span');
        wrap.className = 'rv-die-wrap';
        wrap.innerHTML = dieHTML(d, 'rv-die' + (isMatch ? ' match' : '') + (wild() && d === 1 && bid.face !== 1 ? ' wild' : ''));
        if (diceWrap) diceWrap.appendChild(wrap);
        const r = wrap.getBoundingClientRect();
        if (isMatch) {
          G.reveal.matchCount += 1;
          const cntEl = root.querySelector('#rvMatchNum');
          if (cntEl) {
            cntEl.textContent = String(G.reveal.matchCount);
            cntEl.classList.remove('pop');
            void cntEl.offsetWidth;
            cntEl.classList.add('pop');
          }
          audio.diePop();
          audio.matchPing();
          fx.burst(r.left + r.width / 2, r.top + r.height / 2, { count: 7, colors: ['#ffe1a1', '#f2c46d', '#ffffff'], speed: [1, 4], gravity: 0.08, size: [1.5, 3.2] });
        } else {
          audio.diePop();
        }
        if (!(await scope.wait(150))) return;
      }
      if (!(await scope.wait(100))) return;
    }

    // settle round result
    const loser = G.players[loserId];
    loser.diceCount = Math.max(0, loser.diceCount - 1);
    if (loser.diceCount === 0) loser.alive = false;
    G.reveal.done = true;
    G.phase = 'roundEnd';
    G.busy = false;
    G.starter = loser.alive ? loser.id : nextAliveFrom(loser.id, false);
    audio.cupSlam();
    audio.heartbeat();
    fx.shake('sm');
    renderRevealResult();
  }

  function renderRevealShell() {
    const rv = G.reveal;
    const participants = alivePlayers();
    const rows = participants
      .map(
        (p) => `<div class="rv-row ${p.human ? 'me' : ''}" data-pid="${p.id}">
          <div class="rv-who"><span class="rv-name en">${esc(nm(p))}</span><small>${p.human ? 'YOU' : esc(p.kr || '')} · ${p.diceCount}개</small></div>
          <div class="rv-dice"></div>
        </div>`
      )
      .join('');
    root.innerHTML = `
    <section class="game ld">
      ${gbarHTML()}
      <div class="ld-wrap felt reveal-wrap">
        <div class="ld-reveal">
          <div class="ld-reveal-banner">
            <span class="rv-liar en">LIAR!</span>
            <span class="rv-sub">${esc(nm(G.players[rv.challengerId]))}의 도전 → 입찰 <b>${rv.bid.count} × ${rv.bid.face}눈</b>${wild() ? ' · 1 만능' : ''}</span>
          </div>
          <div class="rv-rows">${rows}</div>
          <div class="rv-counter">
            <span class="rv-c-label en">MATCH COUNT</span>
            <span class="rv-c-num"><b id="rvMatchNum" class="tabular">0</b><i>/ ${rv.bid.count}</i></span>
          </div>
          <div class="rv-result" id="rvResult"></div>
        </div>
      </div>
    </section>`;
  }

  function renderRevealResult() {
    const rv = G.reveal;
    if (!rv) return;
    const loser = G.players[rv.loserId];
    const box = root.querySelector('#rvResult');
    if (!box) return;
    const alive = alivePlayers().length;
    const over = !G.players[0].alive || alive === 1;
    box.innerHTML = `
      <div class="rv-verdict ${rv.success ? 'true' : 'false'}">
        <b class="en">${rv.success ? 'BID WAS TRUE!' : 'BLUFF CAUGHT!'}</b>
        <span>실제 ${rv.bid.face}눈 <b class="tabular">${rv.actual}개</b> · 입찰 <b class="tabular">${rv.bid.count}개</b> → ${rv.success ? '입찰 적중, 도전자 패' : '거짓말 탄로, 입찰자 패'}</span>
        <span class="rv-loser">${esc(nm(loser))} ${loser.alive ? `주사위 1개 상실 (남은 ${loser.diceCount}개)` : '주사위 0개 — OUT!'}</span>
      </div>
      <button class="btn btn-gold btn-lg rv-next" type="button" data-act="next-round">${over ? '최종 결과 보기' : '다음 라운드'} ${icon('arrowRight', 15)}</button>`;
  }

  function advanceAfterReveal() {
    if (!G.reveal || !G.reveal.done) return;
    const alive = alivePlayers().length;
    if (!G.players[0].alive || alive === 1) {
      endGame();
      return;
    }
    G.reveal = null;
    startRound();
  }

  function isFinishPending() {
    return !!(G.reveal && G.reveal.done && (!G.players[0].alive || alivePlayers().length === 1));
  }

  function endGame() {
    if (G.settled) return;
    G.settled = true;
    G.phase = 'gameOver';
    const human = G.players[0];
    const win = human.alive && alivePlayers().length === 1;
    const ante = G.settings.ante;
    let payout = 0;
    let net = 0;
    if (win) {
      payout = G.pot;
      state.payout(payout);
      net = payout - ante;
      state.recordRound({
        game: 'liars-dice',
        net,
        note: `${G.players.length}인전 우승! 순 ${signed(net)}`,
        win: true,
        extra: { best: G.players.length },
      });
    } else {
      net = -ante;
      state.recordRound({ game: 'liars-dice', net, note: '탈락 — 판돈 소멸', win: false });
    }
    G.over = { win, payout, net, ante };
    audio[win ? 'win' : 'lose']();
    if (win) {
      fx.confetti();
      fx.coinsFrom(fx.w / 2, fx.h / 2, '#chipPill', 20);
      fx.shake('sm');
    } else {
      fx.flash('red');
      fx.shake('lg');
    }
    renderOverlay();
  }

  function renderOverlay() {
    const o = G.over;
    const host = root.querySelector('.game');
    if (!host || !o) return;
    const old = host.querySelector('.over-back');
    if (old) old.remove();
    const div = document.createElement('div');
    div.className = 'over-back';
    div.innerHTML = `<div class="over-card ${o.win ? 'win' : 'lose'}">
      <div class="over-kicker en">${o.win ? 'LAST ONE STANDING' : 'ELIMINATED'}</div>
      <h2 class="over-title en">${o.win ? 'WINNER!' : 'GAME OVER'}</h2>
      <p class="over-sub">${o.win ? `${esc(state.nickname)} — 판돈 ${fmt(o.payout)} CHIPS 획득!` : '주사위를 모두 잃고 탈락했어요.'}</p>
      <div class="over-num tabular ${o.win ? 'pos' : 'neg'}">${signed(o.net)} CHIPS</div>
      <div class="over-btns">
        <button class="btn btn-gold btn-lg" type="button" data-act="rematch">${icon('bolt', 15)} 한 판 더</button>
        <button class="btn btn-ghost btn-lg" type="button" data-act="lobby">로비로</button>
      </div>
    </div>`;
    host.appendChild(div);
  }

  // ================= BOARD RENDER =================

  function hintText() {
    if (G.phase === 'rolling') return '주사위를 흔드는 중… 컵이 곧 내려옵니다!';
    if (G.phase === 'bid') {
      if (G.turn === 0) return '내 주사위를 확인하고, 앞 입찰보다 높게 부르거나 LIAR!를 외치세요!';
      const tp = G.players[G.turn];
      return `${tp ? nm(tp) : ''}가 입찰을 고민 중… 다음 선택을 예측해 보세요!`;
    }
    return RULES['liars-dice'].hint;
  }

  function oppHTML(p) {
    const active = G.phase === 'bid' && G.turn === p.id && p.alive;
    const say = G.say[p.id];
    return `<div class="ld-opp ${active ? 'active' : ''} ${!p.alive ? 'out' : ''} ${p.human ? 'human' : ''}" data-pid="${p.id}">
      <div class="opp-head">
        <span class="opp-av ${p.style || 'you'}">${esc(p.mark)}</span>
        <div class="opp-id"><b class="opp-name en">${esc(nm(p))}</b><small>${p.human ? 'YOU' : esc(p.kr || '')}</small></div>
        <span class="opp-dice-count tabular">${icon('dice', 12)} ×${p.diceCount}</span>
      </div>
      <div class="opp-cups">${Array.from({ length: p.diceCount }, () => '<span class="mini-cup"></span>').join('') || '<span class="opp-none">OUT</span>'}</div>
      ${active ? `<div class="opp-bubble thinking">생각 중<span class="dots"><i>.</i><i>.</i><i>.</i></span></div>` : say ? `<div class="opp-bubble say">${esc(say)}</div>` : ''}
      ${!p.alive ? '<span class="out-stamp en">OUT</span>' : ''}
    </div>`;
  }

  function selfHTML() {
    const p = G.players[0];
    const counts = {};
    p.dice.forEach((d) => (counts[d] = (counts[d] || 0) + 1));
    const parts = Object.keys(counts)
      .map(Number)
      .sort((a, b) => a - b)
      .map((f) => `${f}×${counts[f]}${wild() && f === 1 ? '(만능)' : ''}`);
    return `<div class="ld-self">
      <div class="self-head">
        <span class="self-tag en">YOU</span>
        <b class="self-name">${esc(state.nickname)}</b>
        <span class="self-left tabular">${icon('dice', 12)} ×${p.diceCount}</span>
      </div>
      <div class="cup-row">
        <div class="cup-area ${G.peek ? 'open' : ''}">
          <div class="cup-dice">${p.dice.length ? p.dice.map((d) => dieHTML(d, 'ld-die' + (wild() && d === 1 ? ' wild' : ''))).join('') : '<span class="empty-dice">—</span>'}</div>
          <div class="leather-cup" aria-hidden="true"><span class="cup-lid"></span><span class="cup-band"></span></div>
        </div>
        <button class="btn btn-ghost btn-sm peek-btn" type="button" data-act="peek" ${G.phase === 'bid' ? '' : 'disabled'}>${icon('eye', 14)} ${G.peek ? '컵 내리기' : '컵 들기 · 보기'}</button>
      </div>
      <div class="self-counts tabular">${p.dice.length ? esc(parts.join(' · ')) : ''}</div>
    </div>`;
  }

  function centerHTML() {
    const b = G.currentBid;
    const bidder = b ? G.players[b.playerId] : null;
    return `<div class="ld-center">
      <div class="ld-bidbox ${b ? 'has' : ''} ${G.phase === 'rolling' ? 'rolling' : ''}">
        <div class="bid-label en">CURRENT BID <span>현재 입찰</span></div>
        ${
          G.phase === 'rolling'
            ? `<div class="bid-rolling"><span class="roll-cup"></span>ROLLING…</div>`
            : b
            ? `<div class="bid-value">${dieHTML(b.face, 'bid-die')}<span class="bid-x">×</span><span class="bid-count tabular">${b.count}</span></div>
               <div class="bid-by">${esc(nm(bidder))}의 입찰 · 전체 주사위 ${G.totalDice}개${wild() ? ' · 1 만능' : ''}</div>`
            : `<div class="bid-value empty">—</div>
               <div class="bid-by">아직 입찰 없음 · 첫 입찰을 열어라! · 전체 ${G.totalDice}개${wild() ? ' · 1 만능' : ''}</div>`
        }
      </div>
    </div>`;
  }

  function actionsHTML() {
    if (G.phase !== 'bid') return '';
    const myTurn = G.turn === 0 && G.players[0].alive && !G.busy;
    if (!myTurn) {
      const tp = G.players[G.turn];
      return `<div class="ld-actions waiting"><span class="wait-dots"><i></i><i></i><i></i></span><span>${tp ? esc(nm(tp)) : ''} 차례…</span></div>`;
    }
    const mf = minFace();
    const faces = [];
    for (let f = mf; f <= 6; f++) faces.push(f);
    const legal = isLegalBid(G.bid.count, G.bid.face);
    const canLiar = !!G.currentBid;
    const minCount = G.currentBid ? G.currentBid.count : 1;
    return `<div class="ld-actions myturn">
      <div class="act-head">
        <span class="turn-chip">${icon('bolt', 12)} 내 차례</span>
        <span class="act-tip">${canLiar ? '입찰을 올리거나, 의심되면 LIAR!' : '첫 입찰을 열어 주세요'}</span>
      </div>
      <div class="bid-builder">
        <div class="bb-count">
          <button class="stp" type="button" data-act="cnt-" aria-label="개수 내리기" ${G.bid.count <= minCount ? 'disabled' : ''}>−</button>
          <div class="bb-num"><span class="tabular">${G.bid.count}</span><small>개</small></div>
          <button class="stp" type="button" data-act="cnt+" aria-label="개수 올리기" ${G.bid.count >= G.totalDice ? 'disabled' : ''}>+</button>
        </div>
        <div class="bb-faces">
          ${faces
            .map(
              (f) =>
                `<button type="button" class="face-btn ${G.bid.face === f ? 'sel' : ''}" data-act="face" data-face="${f}" aria-label="${f}눈 입찰" ${faceBlocked(G.bid.count, f) ? 'disabled' : ''}>${dieHTML(f, 'fd')}</button>`
            )
            .join('')}
        </div>
      </div>
      <div class="act-btns">
        <button class="btn btn-crimson btn-lg act-liar" type="button" data-act="liar" ${canLiar ? '' : 'disabled'}>LIAR! <small>거짓말!</small></button>
        <button class="btn btn-gold btn-lg act-bid" type="button" data-act="bid" ${legal ? '' : 'disabled'}>BID <small>${G.bid.count}× ${G.bid.face}눈</small></button>
      </div>
    </div>`;
  }

  function renderBoard() {
    if (!scope.alive) return;
    const opps = G.players.filter((p) => !p.human);
    root.innerHTML = `
    <section class="game ld">
      ${gbarHTML()}
      <div class="ld-wrap felt">
        <div class="ld-hint">${icon('help', 13)} <span>${esc(hintText())}</span></div>
        <div class="ld-opps ${opps.length === 1 ? 'one' : ''}">${opps.map(oppHTML).join('')}</div>
        ${centerHTML()}
        ${selfHTML()}
        ${actionsHTML()}
      </div>
    </section>`;
    if (G.over && G.phase === 'gameOver') renderOverlay();
  }

  // ================= EXIT =================

  async function onBack() {
    if (G.phase === 'setup' || G.phase === 'gameOver') {
      ctx.go('#/lobby');
      return;
    }
    if (isFinishPending()) {
      endGame();
      ctx.go('#/lobby');
      return;
    }
    const ok = await ctx.confirm({
      title: '게임 포기',
      html: `진행 중인 게임을 포기하면 판돈 <b>${fmt(G.settings.ante)} CHIPS</b>를 돌려받지 못해요.<br>정말 로비로 나갈까요?`,
      confirmLabel: '포기하고 나가기',
      cancelLabel: '계속하기',
      danger: true,
    });
    if (!ok || !scope.alive) return;
    if (!G.settled) {
      G.settled = true;
      state.recordRound({ game: 'liars-dice', net: -G.settings.ante, note: '중도 포기 — 판돈 소멸', win: false });
    }
    ctx.go('#/lobby');
  }

  // ================= EVENTS =================

  scope.on(root, 'click', (e) => {
    audio.unlock();
    const el = e.target.closest('[data-act]');
    if (!el) return;
    const act = el.getAttribute('data-act');
    if (el.disabled) return;

    if (act === 'back') {
      audio.click();
      onBack();
    } else if (act === 'help') {
      audio.click();
      ctx.openRules('liars-dice');
    } else if (act === 'set') {
      audio.click();
      const key = el.getAttribute('data-key');
      const raw = el.getAttribute('data-v');
      const v = key === 'wild' ? raw === '1' : Number(raw);
      G.settings[key] = v;
      renderSetup();
    } else if (act === 'start') {
      audio.click();
      startGame();
    } else if (act === 'instant') {
      audio.click();
      G.settings.players = 3;
      G.settings.wild = true;
      G.settings.ante = 200;
      startGame();
    } else if (act === 'peek') {
      if (G.phase !== 'bid') return;
      G.peek = !G.peek;
      const area = root.querySelector('.cup-area');
      if (area) area.classList.toggle('open', G.peek);
      const btn = root.querySelector('.peek-btn');
      if (btn) btn.innerHTML = `${icon('eye', 14)} ${G.peek ? '컵 내리기' : '컵 들기 · 보기'}`;
      audio.cardFlip();
    } else if (act === 'cnt-') {
      bumpCount(-1);
    } else if (act === 'cnt+') {
      bumpCount(1);
    } else if (act === 'face') {
      pickFace(Number(el.getAttribute('data-face')));
    } else if (act === 'bid') {
      humanBid();
    } else if (act === 'liar') {
      humanLiar();
    } else if (act === 'next-round') {
      audio.click();
      advanceAfterReveal();
    } else if (act === 'rematch') {
      audio.click();
      startGame();
    } else if (act === 'lobby') {
      audio.click();
      ctx.go('#/lobby');
    }
  });

  // ================= BOOT =================

  if (query.instant === '1') {
    G.settings.players = 3;
    G.settings.wild = true;
    G.settings.ante = 200;
    startGame();
  } else {
    renderSetup();
  }

  return {
    name: 'liars-dice',
    requestExit: onBack,
    destroy() {
      scope.destroy();
    },
    debug() {
      return {
        screen: 'liars-dice',
        phase: G.phase,
        chips: state.chips,
        players: G.players.map((p) => ({ id: p.id, human: !!p.human, dice: p.dice.slice(), diceCount: p.diceCount, alive: p.alive })),
        turn: G.turn,
        totalDice: G.totalDice,
        currentBid: G.currentBid ? Object.assign({}, G.currentBid) : null,
        bid: Object.assign({}, G.bid),
        peek: G.peek,
        roundNo: G.roundNo,
        over: G.over ? Object.assign({}, G.over) : null,
        reveal: G.reveal ? { success: G.reveal.success, done: G.reveal.done, loserId: G.reveal.loserId, actual: G.reveal.actual } : null,
        settings: Object.assign({}, G.settings),
      };
    },
  };
}
