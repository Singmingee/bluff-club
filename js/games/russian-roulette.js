// BLUFF CLUB — GAME 05: RUSSIAN ROULETTE (러시안 룰렛)
// Turn-by-turn survival elimination: 2–4 players pass the glowing 6-chamber brass cylinder.
// BLANK → survive, odds ratchet (1/6 → 1/5 → … → 1/2), pass to next survivor.
// LIVE → that player is eliminated; reload 1 LIVE for the remaining players.
// Optional 1× per turn RE-SPIN (실린더 다시 돌리기). Last player standing wins the whole POT.

import { createScope, esc, fmt, signed, shuffle, randInt } from '../core/util.js?v=3.2.3';
import { icon } from '../core/icons.js?v=3.2.3';
import { toast } from '../core/ui.js?v=3.2.3';

const CHAMBERS = 6;
const MIN_ANTE = 50;

const AI_POOL = [
  { name: 'CALM KIM', kr: '냉정한 김', mark: 'CK' },
  { name: 'BLUFF BARON', kr: '블러프 남작', mark: 'BB' },
  { name: 'ALL-IN ANNIE', kr: '올인 애니', mark: 'AA' },
  { name: 'LUCKY LOU', kr: '럭키 루', mark: 'LL' },
  { name: 'RUBY QUEEN', kr: '루비 퀸', mark: 'RQ' },
];

const ANTE_QUICK = [100, 250, 500, 1000];

export function mountRussianRoulette(root, ctx, query = {}) {
  const { state, audio, fx } = ctx;
  const scope = createScope();

  const R = {
    phase: 'setup', // setup | turn | ai | aim | reveal | gameOver
    settings: { players: 3, ante: 250 },
    ante: 250,
    pot: 0,
    players: [],
    turn: 0,
    chambers: [],
    cylDisplay: 0,
    spinning: false,
    respinLeft: 0,
    busy: false,
    reveal: null,
    log: [],
    notice: null,
    settled: false,
    over: null,
    roundNo: 0,
  };

  const alivePlayers = () => R.players.filter((p) => p.alive);
  const cur = () => R.players[R.turn] || null;

  function liveLeft() {
    return R.chambers.filter(Boolean).length;
  }
  function odds() {
    const total = R.chambers.length;
    const live = liveLeft();
    const p = total ? live / total : 0;
    return { live, total, p, pct: Math.round(p * 100), label: total ? `${live}/${total}` : '—' };
  }

  function gbarHTML() {
    return `<div class="gbar">
      <button class="btn btn-ghost btn-sm gbar-back" type="button" data-act="back">${icon('arrowLeft', 14)} <span>LOBBY</span></button>
      <div class="gbar-title"><span class="en">RUSSIAN ROULETTE</span><small>러시안 룰렛</small></div>
      <span class="gbar-chips">${icon('coin', 13)} <b class="tabular">${fmt(state.chips)}</b></span>
      <button class="icon-btn gbar-help" type="button" data-act="help" aria-label="게임 방법">${icon('help', 18)}</button>
    </div>`;
  }

  // ---------------- SETUP ----------------

  function renderSetup() {
    R.phase = 'setup';
    const s = R.settings;
    const chips = state.chips;
    const ante = Math.max(MIN_ANTE, Math.min(Math.floor(chips / 50) * 50 || MIN_ANTE, Math.round((Number(s.ante) || 250) / 50) * 50));
    s.ante = ante;
    const poor = chips < MIN_ANTE;
    const potPreview = ante * s.players;
    root.innerHTML = `
    <section class="game rr">
      ${gbarHTML()}
      <div class="setup-wrap felt">
        <div class="setup-card">
          <div class="setup-kicker">GAME SETUP · 게임 설정</div>
          <h2 class="setup-title en">RUSSIAN <em>ROULETTE</em></h2>
          <p class="setup-desc">플레이어들이 <b>돌아가며 방아쇠를 당기는</b> 서바이벌! BLANK면 생존해 실린더를 넘기고, LIVE가 나오면 탈락. 마지막 생존자가 <b>팟 전액</b>을 차지합니다.</p>
          <div class="setup-row">
            <span class="setup-label">참가 인원 (나 + AI)</span>
            <div class="seg three">
              ${[2, 3, 4].map((n) => `<button type="button" class="seg-btn ${s.players === n ? 'active' : ''}" data-act="setplayers" data-v="${n}"><b>${n}인</b><small>나 + AI ${n - 1}명</small></button>`).join('')}
            </div>
          </div>
          <div class="setup-row">
            <span class="setup-label">1인 판돈 (전원 팟에 적립)</span>
            <div class="hl-betpick">
              <div class="seg hl-quick">
                ${ANTE_QUICK.map((v) => `<button type="button" class="seg-btn ${v === ante ? 'active' : ''}" data-act="quickbet" data-v="${v}" ${chips < v && v !== ante ? 'disabled' : ''}><b class="tabular">${fmt(v)}</b></button>`).join('')}
              </div>
              <div class="hl-betstep">
                <button type="button" class="stp" data-act="betstep" data-d="-50" aria-label="50 내리기">−</button>
                <input class="field-input hl-betin tabular" id="rrAnteInput" type="number" inputmode="numeric" min="${MIN_ANTE}" step="50" value="${ante}" aria-label="1인 판돈">
                <button type="button" class="stp" data-act="betstep" data-d="50" aria-label="50 올리기">+</button>
              </div>
            </div>
          </div>
          <div class="rr-curvepreview">
            <span class="rr-cp-label en">SURVIVAL RULES · 서바이벌 규칙</span>
            <div class="rr-cp-row">
              <span class="rr-cp">6칸 중 LIVE 1발</span><i>→</i>
              <span class="rr-cp">BLANK 생존 · 1/6 → 1/5 → … → 1/2</span><i>→</i>
              <span class="rr-cp">LIVE 탈락 · 재장전</span><i>→</i>
              <span class="rr-cp first">마지막 생존자 팟 독식</span>
            </div>
          </div>
          <div class="setup-foot">
            <span class="setup-pot">내 판돈 <b class="tabular">${fmt(ante)}</b> → 총 팟 <b class="tabular">${fmt(potPreview)}</b> CHIPS <small>(${s.players}인)</small></span>
            <div class="setup-btns">
              <button type="button" class="btn btn-ghost btn-lg" data-act="instant" ${poor ? 'disabled' : ''}>${icon('bolt', 15)} INSTANT PLAY · 3인</button>
              <button type="button" class="btn btn-gold btn-lg" data-act="start" ${poor ? 'disabled' : ''}>SPIN & PLAY ${icon('arrowRight', 15)}</button>
            </div>
          </div>
          ${poor ? `<p class="setup-warn">${icon('shield', 13)} 칩이 부족해요(최소 ${MIN_ANTE}). 로비에서 일일 보너스를 받아가세요.</p>` : ''}
        </div>
      </div>
    </section>`;
    const input = root.querySelector('#rrAnteInput');
    if (input) {
      input.addEventListener('change', () => {
        R.settings.ante = clampAnte(input.value);
        renderSetup();
      });
    }
  }

  function clampAnte(v) {
    const chips = state.chips;
    const maxA = Math.max(MIN_ANTE, Math.floor(chips / 50) * 50);
    const n = Math.round((Number(v) || 250) / 50) * 50;
    return Math.max(MIN_ANTE, Math.min(maxA, n));
  }

  // ---------------- GAME FLOW ----------------

  function resetCylinder() {
    R.chambers = shuffle([true, ...Array(CHAMBERS - 1).fill(false)]);
    R.cylDisplay = Math.round(Math.random() * 360);
  }

  function startGame(anteOverride, playersOverride) {
    const chips = state.chips;
    if (playersOverride) R.settings.players = playersOverride;
    if (anteOverride) R.settings.ante = anteOverride;
    const n = Math.max(2, Math.min(4, Number(R.settings.players) || 3));
    R.settings.players = n;
    R.ante = clampAnte(R.settings.ante);
    if (R.ante < MIN_ANTE || chips < R.ante) {
      toast(`칩이 부족해요 — 최소 판돈 ${MIN_ANTE} CHIPS`, 'warn');
      renderSetup();
      return;
    }
    state.take(R.ante);
    R.pot = R.ante * n;
    R.roundNo = 1;
    R.settled = false;
    R.over = null;
    R.reveal = null;
    R.log = [];
    R.notice = null;
    R.busy = false;
    const bots = shuffle(AI_POOL).slice(0, n - 1);
    R.players = [{ id: 0, name: state.nickname, kr: 'YOU', mark: 'YOU', human: true, alive: true }].concat(
      bots.map((b, i) => ({ id: i + 1, name: b.name, kr: b.kr, mark: b.mark, human: false, alive: true }))
    );
    R.turn = 0;
    resetCylinder();
    R.respinLeft = 1;
    R.phase = 'turn';
    renderArena();
    audio.cardDeal();
    audio.shellClick();
  }

  function beginTurn() {
    if (!scope.alive || R.phase === 'gameOver') return;
    const alive = alivePlayers();
    if (alive.length <= 1) {
      endGame(alive[0] || null);
      return;
    }
    let guard = 0;
    while ((!R.players[R.turn] || !R.players[R.turn].alive) && guard++ < 12) {
      R.turn = (R.turn + 1) % R.players.length;
    }
    R.respinLeft = 1;
    R.busy = false;
    R.reveal = null;
    const p = cur();
    if (!p) return;
    if (p.human) {
      R.phase = 'turn';
      R.notice = null;
      renderArena();
      audio.tick();
    } else {
      R.phase = 'ai';
      R.notice = { type: 'note', text: `${p.name} 차례 — 실린더를 넘겨받았습니다…` };
      renderArena();
      audio.thump();
      scheduleAI();
    }
  }

  async function scheduleAI() {
    if (!(await scope.wait(780 + randInt(320)))) return;
    if (R.phase !== 'ai' || !scope.alive) return;
    const p = cur();
    if (!p || p.human || !p.alive) return;
    const o = odds();
    // Smart AI: re-spin once when the live odds get dangerous (≥ 50%).
    if (R.respinLeft > 0 && o.p >= 0.5 && o.total > 1) {
      await doRespin(true);
      if (!(await scope.wait(620))) return;
      if (R.phase !== 'ai' || !scope.alive) return;
    }
    resolvePull();
  }

  async function doRespin(isAI) {
    if (R.respinLeft <= 0 || R.busy) return;
    const actor = cur();
    if (!actor || !actor.alive) return;
    R.respinLeft = 0;
    R.busy = true;
    R.phase = 'aim';
    R.spinning = true;
    resetCylinder();
    R.notice = { type: 'note', text: `${actor.human ? '실린더 다시 돌리기!' : actor.name + '가 실린더를 다시 돌립니다!'} — 확률 1/6으로 초기화` };
    renderArena();
    audio.tick();
    audio.shellClick();
    fx.float('RE-SPIN · 1/6', fx.w / 2, fx.h * 0.3, { color: '#ffe1a1', size: 24 });
    R.log.unshift(`${actor.human ? 'YOU' : actor.name}: 실린더 RE-SPIN → 1/6`);
    if (!(await scope.wait(680))) return;
    R.spinning = false;
    R.busy = false;
    if (!scope.alive) return;
    if (isAI) {
      R.phase = 'ai';
      renderArena();
    } else {
      R.phase = 'turn';
      renderArena();
    }
  }

  async function resolvePull() {
    if ((R.phase !== 'turn' && R.phase !== 'ai') || R.busy) return;
    if (!R.chambers.length) resetCylinder();
    const actor = cur();
    if (!actor || !actor.alive) return;
    R.busy = true;
    R.phase = 'aim';
    R.notice = { type: 'note', text: `${actor.human ? '방아쇠를 당긴다…' : actor.name + '가 방아쇠를 당긴다…'}` };
    renderArena();
    audio.tick();
    audio.thump();
    if (!(await scope.wait(400))) return;
    audio.tick();
    if (!(await scope.wait(300))) return;

    const live = !!R.chambers.shift();
    R.reveal = { pid: actor.id, live };
    R.phase = 'reveal';
    if (live) {
      actor.alive = false;
      audio.boom();
      fx.flash('red');
      fx.shake('lg');
      fx.hitstop(90);
      fx.float('탕!', fx.w / 2, fx.h * 0.34, { color: '#ff7b7f', size: 44 });
      R.notice = { type: 'danger', text: `${actor.human ? '나' : actor.name} 탈락! LIVE 실탄이 발사됐다 — 탕!` };
      R.log.unshift(`${actor.human ? 'YOU' : actor.name}: LIVE — 탈락!`);
    } else {
      audio.shellClick();
      fx.flash('gold');
      fx.float('철컥! 생존', fx.w / 2, fx.h * 0.34, { color: '#ffe1a1', size: 30 });
      R.notice = { type: 'win', text: `${actor.human ? '나' : actor.name} 생존! — 철컥, 실린더를 다음 사람에게 넘깁니다.` };
      R.log.unshift(`${actor.human ? 'YOU' : actor.name}: BLANK — 생존 (${R.chambers.length}칸 남음)`);
    }
    renderArena();
    if (!(await scope.wait(live ? 950 : 700))) return;
    R.reveal = null;
    if (live) {
      const alive = alivePlayers();
      if (actor.human) {
        endGame(null, { humanOut: true });
        return;
      }
      if (alive.length <= 1) {
        endGame(alive[0] || null);
        return;
      }
      resetCylinder();
      R.notice = { type: 'note', text: '실린더 재장전 — LIVE 1발. 다음 생존자에게!' };
    } else if (R.chambers.length === 0) {
      resetCylinder();
    }
    R.turn = (R.turn + 1) % R.players.length;
    R.busy = false;
    beginTurn();
  }

  function endGame(winner, opts = {}) {
    if (R.settled) return;
    R.settled = true;
    R.phase = 'gameOver';
    R.busy = false;
    R.reveal = null;
    const pot = R.pot;
    const ante = R.ante;
    const win = !!winner && winner.human;
    let payout = 0;
    let net;
    if (win) {
      payout = pot;
      net = pot - ante;
      state.payout(payout);
      state.recordRound({ game: 'russian-roulette', net, note: `최후의 생존자! 팟 ${fmt(pot)} CHIPS 획득`, win: true });
      audio.win();
      fx.confetti(['#f2c46d', '#ffe1a1', '#e5484d', '#2ed689', '#ffffff']);
      fx.coinsFrom(fx.w / 2, fx.h / 2, '#chipPill', 16);
      fx.shake('sm');
    } else {
      net = -ante;
      state.recordRound({
        game: 'russian-roulette',
        net,
        note: opts.humanOut ? '탈락 — 실탄에 맞아 판돈 소멸' : `${winner ? winner.name : '상대'} 승리 — 판돈 소멸`,
        win: false,
      });
      audio.lose();
      fx.flash('red');
      fx.shake('lg');
    }
    R.over = {
      win,
      payout,
      net,
      ante,
      pot,
      winner: winner ? winner.name : null,
      humanOut: !!opts.humanOut,
      players: R.players.map((p) => ({ name: p.human ? state.nickname : p.name, human: !!p.human, alive: !!p.alive })),
    };
    renderArena();
  }

  // ---------------- RENDER ----------------

  function hintText() {
    if (R.phase === 'aim') return '방아쇠를 당기는 중…';
    if (R.phase === 'reveal') return R.reveal && R.reveal.live ? '탕! LIVE 실탄!' : '철컥 — BLANK 생존!';
    if (R.phase === 'ai') return `${cur() && !cur().human ? cur().name : '상대'} 차례… 실린더가 넘어갑니다.`;
    if (R.phase === 'turn') return '내 차례! 방아쇠를 당기거나, 1턴 1회 [실린더 다시 돌리기]로 확률을 초기화하세요.';
    return '마지막까지 살아남은 1명이 팟 전독!';
  }

  function chamberHTML() {
    const spentCount = CHAMBERS - R.chambers.length; // includes the just-fired chamber during reveal
    let out = '';
    for (let i = 0; i < CHAMBERS; i++) {
      const cls = ['rr-chamber'];
      if (i < spentCount) {
        cls.push('spent');
        const isLast = i === spentCount - 1;
        if (isLast && R.reveal) {
          cls.push('reveal');
          cls.push(R.reveal.live ? 'live' : 'blank');
          if (R.reveal.live) cls.push('bust-live');
        } else {
          cls.push('blank');
        }
      }
      out += `<div class="${cls.join(' ')}" style="--i:${i}" data-i="${i}"><i class="rr-shell"><b></b></i></div>`;
    }
    return out;
  }

  function renderOverlay() {
    if (R.phase !== 'gameOver' || !R.over) return '';
    const o = R.over;
    const canReplay = state.chips >= R.ante;
    const survivors = o.players.filter((p) => p.alive && !p.human).map((p) => p.name);
    return `<div class="rr-over ${o.win ? 'cash' : 'bust'}">
      <div class="over-card ${o.win ? 'win' : 'lose'}">
        <div class="over-kicker en">${o.win ? 'LAST ONE STANDING!' : 'ELIMINATED'}</div>
        <h2 class="over-title en">${o.win ? 'POT SECURED!' : '탕 — 탈락!'}</h2>
        <p class="over-sub">${o.win ? `최후의 생존자! 팟 ${fmt(o.pot)} CHIPS 획득` : o.humanOut ? (survivors.length ? `실탄에 맞아 탈락 — ${esc(survivors.join(', '))} 생존` : '실탄에 맞아 탈락했습니다.') : `${esc(o.winner || '상대')} 우승 — 팟 ${fmt(o.pot)} CHIPS`}</p>
        <div class="over-num tabular ${o.win ? 'pos' : 'neg'}">${signed(o.net)} CHIPS</div>
        <div class="over-btns">
          <button type="button" class="btn btn-gold btn-lg" data-act="rematch" ${canReplay ? '' : 'disabled'}>${icon('bolt', 15)} 같은 조건으로 한 판 더</button>
          <button type="button" class="btn btn-ghost" data-act="changeante">조건 변경</button>
          <button type="button" class="btn btn-ghost" data-act="lobby">로비로</button>
        </div>
      </div>
    </div>`;
  }

  function renderArena() {
    if (!scope.alive) return;
    if (R.phase === 'setup') {
      renderSetup();
      return;
    }
    const o = odds();
    const activeTurn = R.phase === 'turn' || R.phase === 'ai' || R.phase === 'aim' || R.phase === 'reveal';
    const curP = cur();
    const isMyTurn = R.phase === 'turn' && !R.busy;
    const canRespin = isMyTurn && R.respinLeft > 0;
    const cylCls = `rr-cyl ${R.spinning ? 'spinning' : ''} ${R.phase === 'aim' ? 'pulling' : ''} ${R.phase === 'reveal' ? 'reveal' : ''}`;

    root.innerHTML = `
    <section class="game rr rr2">
      ${gbarHTML()}
      <div class="rr-stage felt phase-${R.phase}">
        <div class="rr-hint">${icon('help', 13)} <span>${esc(hintText())}</span></div>

        <div class="rr-stats">
          <span class="rr-stat gold"><small>POT · 팟</small><b class="tabular" id="rrPot">${fmt(R.pot)}</b></span>
          <span class="rr-stat"><small>ANTE · 판돈</small><b class="tabular">${fmt(R.ante)}</b></span>
          <span class="rr-stat"><small>ALIVE · 생존</small><b class="tabular">${alivePlayers().length} / ${R.players.length}</b></span>
          <span class="rr-stat"><small>CHAMBER · 남은 칸</small><b class="tabular">${R.chambers.length} / 6</b></span>
        </div>

        <div class="rr-seats" id="rrSeats">
          ${R.players
            .map((p, i) => {
              const isTurn = activeTurn && i === R.turn && p.alive;
              return `<div class="rr-seat ${p.alive ? '' : 'dead'} ${isTurn ? 'active' : ''} ${p.human ? 'me' : ''}" data-pid="${p.id}">
                <span class="rr-seat-av">${esc(p.human ? String(state.nickname || 'YOU').slice(0, 1).toUpperCase() : p.mark)}</span>
                <div class="rr-seat-txt">
                  <b>${esc(p.human ? state.nickname : p.name)}</b>
                  <small>${p.human ? 'YOU' : esc(p.kr || 'AI')}</small>
                </div>
                <span class="rr-seat-state">${p.alive ? (isTurn ? (R.phase === 'turn' ? '내 차례' : '차례') : '생존') : '탈락'}</span>
              </div>`;
            })
            .join('')}
        </div>

        <div class="rr-center">
          <div class="rr-cyl-side">
            <div class="rr-pointer" aria-hidden="true"></div>
            <div class="${cylCls}" style="transform: rotate(${R.cylDisplay}deg)">
              <div class="rr-cyl-core"><span class="en">BLUFF</span></div>
              ${chamberHTML()}
            </div>
          </div>
          <div class="rr-info">
            <div class="rr-multbox locked">
              <span class="rr-mlabel en">LIVE ODDS · 실탄 확률</span>
              <span class="rr-mnum tabular" id="rrOddsLabel">${o.label}</span>
              <span class="rr-pot tabular">${o.pct}% · 남은 실탄 <b class="live">${o.live}</b> / ${o.total}칸</span>
            </div>
            <div class="rr-chambers-info">
              <span class="rr-ci live">LIVE ${o.live}</span>
              <span class="rr-ci blank">BLANK ${o.total - o.live}</span>
              <span class="rr-ci note">${R.phase === 'turn' ? '내 차례!' : R.phase === 'ai' ? `${curP ? esc(curP.name) : ''} 차례` : R.phase === 'aim' || R.phase === 'reveal' ? '발사!' : '종료'}</span>
              <span class="rr-ci ${R.respinLeft > 0 ? 'note' : 'used'}">RE-SPIN ${R.respinLeft}회</span>
            </div>
            ${R.notice ? `<div class="rr-notice ${R.notice.type}">${esc(R.notice.text)}</div>` : ''}
          </div>
        </div>

        <div class="rr-actions">
          <button type="button" class="btn btn-crimson btn-lg rr-pullbtn" data-act="pull" ${isMyTurn ? '' : 'disabled'}>
            ${icon('revolver', 18)} PULL TRIGGER <small>방아쇠 당기기${isMyTurn ? ` · LIVE 확률 ${o.pct}%` : ''}</small>
          </button>
          <button type="button" class="btn btn-ghost btn-lg rr-respin" data-act="respin" ${canRespin ? '' : 'disabled'}>
            ${icon('refresh', 18)} RE-SPIN <small>실린더 다시 돌리기 (남은 횟수 ${R.respinLeft})</small>
          </button>
        </div>

        <div class="rr2-log">${R.log.slice(0, 2).map((l, i) => `<span class="rr2-logline ${i === 0 ? 'fresh' : ''}">${esc(l)}</span>`).join('')}</div>
        ${renderOverlay()}
      </div>
    </section>`;
  }

  // ---------------- EXIT ----------------

  async function onBack() {
    if (R.phase === 'setup' || R.phase === 'gameOver') {
      ctx.go('#/lobby');
      return;
    }
    const ok = await ctx.confirm({
      title: '게임 포기',
      html: `진행 중인 러시안 룰렛을 포기하면 판돈 <b>${fmt(R.ante)} CHIPS</b>를 돌려받지 못해요.<br>정말 로비로 나갈까요?`,
      confirmLabel: '포기하고 나가기',
      cancelLabel: '계속하기',
      danger: true,
    });
    if (!ok || !scope.alive) return;
    if (!R.settled) {
      R.settled = true;
      state.recordRound({ game: 'russian-roulette', net: -R.ante, note: '중도 포기 — 판돈 소멸', win: false });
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
      ctx.openRules('russian-roulette');
    } else if (act === 'setplayers') {
      audio.click();
      R.settings.players = Number(el.getAttribute('data-v')) || 3;
      renderSetup();
    } else if (act === 'quickbet') {
      audio.click();
      R.settings.ante = clampAnte(el.getAttribute('data-v'));
      renderSetup();
    } else if (act === 'betstep') {
      audio.click();
      const inp = root.querySelector('#rrAnteInput');
      R.settings.ante = clampAnte((Number(inp ? inp.value : R.settings.ante) || 250) + Number(el.getAttribute('data-d')));
      renderSetup();
    } else if (act === 'start') {
      audio.click();
      startGame();
    } else if (act === 'instant') {
      audio.click();
      startGame(Math.min(250, Math.max(MIN_ANTE, Math.floor(state.chips / 50) * 50)), 3);
    } else if (act === 'pull') {
      resolvePull();
    } else if (act === 'respin') {
      doRespin(false);
    } else if (act === 'rematch') {
      audio.click();
      if (state.chips >= R.ante) startGame();
      else renderSetup();
    } else if (act === 'changeante') {
      audio.click();
      renderSetup();
    } else if (act === 'lobby') {
      audio.click();
      ctx.go('#/lobby');
    }
  });

  // ---------------- BOOT ----------------

  if (query.instant === '1') {
    startGame(Math.min(250, Math.max(MIN_ANTE, Math.floor(state.chips / 50) * 50)), 3);
  } else {
    renderSetup();
  }

  return {
    name: 'russian-roulette',
    requestExit: onBack,
    destroy() {
      scope.destroy();
    },
    debug() {
      const o = odds();
      return {
        screen: 'russian-roulette',
        phase: R.phase,
        chips: state.chips,
        ante: R.ante,
        pot: R.pot,
        turn: R.turn,
        turnHuman: !!(cur() && cur().human),
        me: { alive: !!(R.players[0] && R.players[0].alive) },
        players: R.players.map((p) => ({ id: p.id, name: p.name, human: !!p.human, alive: !!p.alive })),
        alive: alivePlayers().length,
        chambers: R.chambers.slice(),
        remaining: R.chambers.length,
        odds: { live: o.live, total: o.total, pct: o.pct, label: o.label },
        respinLeft: R.respinLeft,
        busy: R.busy,
        reveal: R.reveal ? Object.assign({}, R.reveal) : null,
        over: R.over ? Object.assign({}, R.over) : null,
      };
    },
  };
}
