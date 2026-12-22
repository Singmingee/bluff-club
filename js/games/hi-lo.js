// BLUFF CLUB — GAME 02: HI-LO RUSH (하이로우 러시)
// Solo ladder: bet → HIGH/LOW → multiplier climbs ×1.2 → ×2.4 → ×5.0 → ×12.0+ → CASH OUT anytime.

import { createScope, clamp, esc, fmt, signed, shuffle } from '../core/util.js';
import { icon } from '../core/icons.js';
import { RULES, toast } from '../core/ui.js';
import { makeDeck, rankLabel, cardHTML } from '../core/cards.js';

const BASE_MULT = [1.2, 2.4, 5.0, 12.0];

export function multAt(correctCount) {
  const n = Math.max(1, correctCount | 0);
  if (n <= BASE_MULT.length) return BASE_MULT[n - 1];
  let m = BASE_MULT[BASE_MULT.length - 1];
  for (let k = BASE_MULT.length; k < n; k++) {
    m = Math.round(m * 1.5 * 10) / 10;
  }
  return m;
}

export function mountHiLo(root, ctx, query = {}) {
  const { state, audio, fx } = ctx;
  const scope = createScope();

  const H = {
    phase: 'setup', // setup | play | flip | bust | cashed
    bet: 250,
    deck: [],
    current: null,
    hist: [],
    correct: 0,
    ties: 0,
    busy: false,
    settled: false,
    over: null,
    notice: null,
    flipCard: null,
    flipDir: null,
    lastOverlay: null,
  };

  const MIN_BET = 50;

  function bestMult() {
    const s = state.stats['hi-lo'];
    return s && s.best ? s.best : 0;
  }

  function gbarHTML() {
    return `<div class="gbar">
      <button class="btn btn-ghost btn-sm gbar-back" type="button" data-act="back">${icon('arrowLeft', 14)} <span>LOBBY</span></button>
      <div class="gbar-title"><span class="en">HI-LO RUSH</span><small>하이로우 러시</small></div>
      <span class="gbar-chips">${icon('coin', 13)} <b class="tabular">${fmt(state.chips)}</b></span>
      <button class="icon-btn gbar-help" type="button" data-act="help" aria-label="게임 방법">${icon('help', 18)}</button>
    </div>`;
  }

  // ---------------- SETUP ----------------

  function renderSetup() {
    H.phase = 'setup';
    const chips = state.chips;
    let bet = clamp(Number(H.bet) || 250, MIN_BET, Math.max(MIN_BET, chips));
    H.bet = bet;
    const quick = [100, 250, 500, 1000, 2500].filter((v) => v <= chips || v === 100);
    const poor = chips < MIN_BET;
    root.innerHTML = `
    <section class="game hl">
      ${gbarHTML()}
      <div class="setup-wrap felt">
        <div class="setup-card">
          <div class="setup-kicker">GAME SETUP · 게임 설정</div>
          <h2 class="setup-title en">HI-LO <em>RUSH</em></h2>
          <p class="setup-desc">다음 카드가 높을까, 낮을까? 적중할 때마다 배수가 폭발합니다. 언제든 CASH OUT!</p>
          <div class="setup-row">
            <span class="setup-label">베팅 칩</span>
            <div class="hl-betpick">
              <div class="seg hl-quick">
                ${quick.map((v) => `<button type="button" class="seg-btn ${v === bet ? 'active' : ''}" data-act="quickbet" data-v="${v}"><b class="tabular">${fmt(v)}</b></button>`).join('')}
              </div>
              <div class="hl-betstep">
                <button type="button" class="stp" data-act="betstep" data-d="-100" aria-label="100 내리기">−</button>
                <input class="field-input hl-betin tabular" id="hlBetInput" type="number" inputmode="numeric" min="${MIN_BET}" max="${Math.max(MIN_BET, chips)}" step="50" value="${bet}" aria-label="베팅 칩">
                <button type="button" class="stp" data-act="betstep" data-d="100" aria-label="100 올리기">+</button>
              </div>
            </div>
          </div>
          <div class="hl-ladder">
            <div class="hl-ladder-title">MULTIPLIER CURVE · 배수 곡선</div>
            <div class="hl-ladder-row">
              ${[1, 2, 3, 4, 5, 6, 7].map((i) => `<span class="hl-step ${i <= 4 ? 'hot' : ''} ${i === 1 ? 'first' : ''}">×${multAt(i)}</span>`).join('<i>→</i>')}
              <i>…</i>
            </div>
          </div>
          <div class="setup-foot">
            <span class="setup-pot">최고 기록 <b class="tabular">${bestMult() > 0 ? '×' + bestMult() : '×—'}</b> · 첫 적중 배당 <b class="tabular" id="hlFirstPay">${fmt(Math.floor(bet * 1.2))}</b></span>
            <div class="setup-btns">
              <button type="button" class="btn btn-ghost btn-lg" data-act="instant" ${poor ? 'disabled' : ''}>${icon('bolt', 15)} INSTANT PLAY · 250</button>
              <button type="button" class="btn btn-gold btn-lg" data-act="start" ${poor ? 'disabled' : ''}>DEAL CARDS ${icon('arrowRight', 15)}</button>
            </div>
          </div>
          ${poor ? `<p class="setup-warn">${icon('shield', 13)} 칩이 부족해요(최소 ${MIN_BET}). 로비에서 일일 보너스를 받아가세요.</p>` : ''}
        </div>
      </div>
    </section>`;
    const input = root.querySelector('#hlBetInput');
    if (input) {
      input.addEventListener('change', () => setBet(input.value));
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          setBet(input.value);
          startRound();
        }
      });
    }
  }

  function setBet(v) {
    const chips = state.chips;
    const b = clamp(Math.round((Number(v) || 250) / 50) * 50, MIN_BET, Math.max(MIN_BET, chips));
    H.bet = b;
    const inp = root.querySelector('#hlBetInput');
    if (inp) inp.value = String(b);
    const pay = root.querySelector('#hlFirstPay');
    if (pay) pay.textContent = fmt(Math.floor(b * 1.2));
    root.querySelectorAll('[data-act="quickbet"]').forEach((el) => el.classList.toggle('active', Number(el.getAttribute('data-v')) === b));
  }

  // ---------------- ROUND ----------------

  function startRound(betOverride) {
    const chips = state.chips;
    if (betOverride !== undefined) H.bet = Number(betOverride);
    H.bet = clamp(Math.round(H.bet || 250), MIN_BET, Math.max(MIN_BET, chips));
    if (chips < MIN_BET) {
      toast('칩이 부족해요 — 일일 보너스를 받아가세요!', 'warn');
      renderSetup();
      return;
    }
    if (H.bet > chips) H.bet = Math.max(MIN_BET, Math.floor(chips));
    state.take(H.bet);
    H.deck = shuffle(makeDeck());
    H.current = H.deck.pop();
    H.hist = [];
    H.correct = 0;
    H.ties = 0;
    H.busy = false;
    H.settled = false;
    H.over = null;
    H.notice = null;
    H.flipCard = null;
    H.flipDir = null;
    H.lastOverlay = null;
    H.phase = 'play';
    audio.cardDeal();
    audio.cardFlip();
    renderStage();
  }

  function probs() {
    if (!H.current) return { hi: 0, lo: 0, ties: 0, higher: 0, lower: 0, total: 0 };
    let higher = 0;
    let lower = 0;
    let ties = 0;
    for (const c of H.deck) {
      if (c.r > H.current.r) higher++;
      else if (c.r < H.current.r) lower++;
      else ties++;
    }
    const denom = higher + lower;
    return {
      higher,
      lower,
      ties,
      total: H.deck.length,
      hi: denom ? higher / denom : 0,
      lo: denom ? lower / denom : 0,
    };
  }

  async function guess(dir) {
    if (H.phase !== 'play' || H.busy || !H.current) return;
    if (H.deck.length === 0) return;
    H.busy = true;
    H.phase = 'flip';
    H.notice = null;
    const prev = H.current;
    const nextCard = H.deck.pop();
    H.flipCard = nextCard;
    H.flipDir = dir;
    renderStage();
    audio.cardFlip();
    fx.shake('sm');
    if (!(await scope.wait(240))) return;
    audio.tick();
    if (!(await scope.wait(300))) return;

    const isPush = nextCard.r === prev.r;
    const correct = dir === 'high' ? nextCard.r > prev.r : nextCard.r < prev.r;
    H.hist.push(prev);
    H.current = nextCard;
    H.flipCard = null;
    H.flipDir = null;

    if (isPush) {
      H.ties += 1;
      H.phase = 'play';
      H.busy = false;
      H.notice = { type: 'push', text: `PUSH — 같은 숫자 ${rankLabel(nextCard.r)} · 배수 유지` };
      audio.thump();
      renderStage();
      if (H.deck.length === 0 && H.correct >= 1) await cashOutFlow(true);
      return;
    }

    if (correct) {
      H.correct += 1;
      const mult = multAt(H.correct);
      H.phase = 'play';
      H.busy = false;
      H.notice = { type: 'win', text: `${dir === 'high' ? 'HIGH' : 'LOW'} 적중! ×${mult} 달성` };
      audio.chip(0, 3);
      audio.matchPing();
      const slot = root.querySelector('.hl-card-slot');
      if (slot) {
        const c = fx.centerOf(slot);
        fx.burst(c.x, c.y, { count: 22, colors: ['#ffe1a1', '#f2c46d', '#ffffff', '#ff9b54'], speed: [2, 8] });
        fx.float(`×${mult}`, c.x, c.y - 20, { size: 30 });
      }
      fx.shake('sm');
      renderStage();
      if (H.deck.length === 0) await cashOutFlow(true);
      return;
    }

    // BUST
    H.phase = 'bust';
    H.busy = false;
    doBust(nextCard, dir);
  }

  function doBust(nextCard, dir) {
    const slot = root.querySelector('.hl-card-slot');
    const rect = slot ? slot.getBoundingClientRect() : null;
    fx.shatter(rect, ['#fffdf6', '#e5484d', '#f2c46d', '#2a2f3b', '#f5f1e8']);
    fx.flash('red');
    fx.shake('lg');
    fx.hitstop(90);
    audio.boom();
    audio.lose();
    if (rect) fx.float('BUST!', rect.left + rect.width / 2, rect.top + rect.height / 2, { color: '#ff7b7f', size: 34 });
    H.settled = true;
    state.recordRound({ game: 'hi-lo', net: -H.bet, note: `BUST · ${H.correct}연승 뒤 실패`, win: false });
    H.over = {
      kind: 'bust',
      payout: 0,
      net: -H.bet,
      bet: H.bet,
      mult: H.correct >= 1 ? multAt(H.correct) : 0,
      correct: H.correct,
      nextCard,
      dir,
    };
    renderStage();
  }

  async function cashOutFlow(auto = false) {
    if (H.phase !== 'play' || H.correct < 1) return;
    H.busy = true;
    const mult = multAt(H.correct);
    const payout = Math.floor(H.bet * mult);
    H.settled = true;
    state.payout(payout);
    const net = payout - H.bet;
    state.recordRound({
      game: 'hi-lo',
      net,
      note: `${H.correct}연승 ×${mult} 정산${auto ? ' (덱 소진)' : ''}`,
      win: true,
      extra: { best: mult },
    });
    H.over = { kind: 'cash', payout, net, bet: H.bet, mult, correct: H.correct, auto };
    H.phase = 'cashed';
    H.busy = false;
    audio.cashout();
    fx.confetti(['#f2c46d', '#ffe1a1', '#ffffff', '#ff9b54']);
    fx.coinsFrom(fx.w / 2, fx.h * 0.46, '#chipPill', 18);
    if (auto) toast('덱 소진 — 자동 CASH OUT 정산!', 'gold');
    renderStage();
  }

  // ---------------- RENDER ----------------

  function hintText() {
    if (H.phase === 'play') {
      return H.correct >= 1
        ? '배수를 키우려면 HIGH/LOW, 지금 끊으려면 CASH OUT!'
        : '다음 카드가 높을지(HIGH) 낮을지(LOW) 고르세요. 같은 숫자는 PUSH!';
    }
    if (H.phase === 'flip') return '카드를 뒤집는 중…';
    return RULES['hi-lo'].hint;
  }

  function renderStage() {
    if (!scope.alive) return;
    const p = probs();
    const cur = H.current;
    const correct = H.correct;
    const currMult = correct >= 1 ? multAt(correct) : null;
    const nextMult = multAt(correct + 1);
    const pot = currMult ? Math.floor(H.bet * currMult) : 0;
    const nextPot = Math.floor(H.bet * nextMult);
    const playing = H.phase === 'play' && !H.busy;
    const showFlip = H.phase === 'flip' && H.flipCard;
    const cardToShow = showFlip ? H.flipCard : cur;
    const hiPct = Math.round(p.hi * 100);
    const loPct = Math.round(p.lo * 100);
    const hiDisabled = !playing || p.higher === 0;
    const loDisabled = !playing || p.lower === 0;
    const hist = H.hist.slice(-7);
    const busyCls = H.busy ? 'busy' : '';

    root.innerHTML = `
    <section class="game hl">
      ${gbarHTML()}
      <div class="hl-stage felt ${busyCls}">
        <div class="hl-hint">${icon('help', 13)} <span>${esc(hintText())}</span></div>
        <div class="hl-stats">
          <span class="hl-stat"><small>BET · 베팅</small><b class="tabular">${fmt(H.bet)}</b></span>
          <span class="hl-stat"><small>CARDS LEFT</small><b class="tabular">${H.deck.length}</b></span>
          <span class="hl-stat"><small>STREAK</small><b class="tabular">${correct}</b></span>
          <span class="hl-stat gold"><small>BEST</small><b class="tabular">${bestMult() > 0 ? '×' + bestMult() : '×—'}</b></span>
        </div>

        <div class="hl-history" aria-label="지난 카드">
          ${hist.length ? hist.map((c) => `<span class="hl-mini ${c.s === 'h' || c.s === 'd' ? 'red' : 'black'}"><b>${rankLabel(c.r)}</b><i>${c.s === 'h' ? '♥' : c.s === 'd' ? '♦' : c.s === 's' ? '♠' : '♣'}</i></span>`).join('') : '<span class="hl-hist-empty">지난 카드가 여기에 쌓입니다</span>'}
        </div>

        <div class="hl-center">
          <div class="hl-card-slot">
            ${cardToShow ? cardHTML(cardToShow, { flip: !!showFlip, cls: 'hl-current' + (showFlip ? ' flip-anim' : '') + (H.phase === 'bust' ? ' busted' : '') }) : ''}
            ${H.notice ? `<div class="hl-notice ${H.notice.type}">${esc(H.notice.text)}</div>` : ''}
          </div>
          <div class="hl-multbox ${currMult ? 'locked' : ''}">
            <span class="hl-mult-label en">${currMult ? 'LOCKED MULTIPLIER · 잠긴 배수' : 'NEXT MULTIPLIER · 다음 배수'}</span>
            <span class="hl-mult-num tabular">×${currMult || nextMult}</span>
            <span class="hl-pot tabular">${currMult ? `CASH OUT → ${fmt(pot)} CHIPS` : `적중 시 ${fmt(nextPot)} CHIPS`}</span>
            <span class="hl-nextline">다음 적중 배수 <b class="tabular">×${nextMult}</b> → <b class="tabular">${fmt(nextPot)}</b> CHIPS</span>
          </div>
        </div>

        <div class="hl-actions">
          <button type="button" class="hl-guess high" data-act="guess" data-dir="high" ${hiDisabled ? 'disabled' : ''}>
            <span class="hg-en en">HIGH</span>
            <span class="hg-kr">높음</span>
            <span class="hg-pct tabular">${hiPct}%</span>
            <span class="hg-sub tabular">${p.higher}장 남음 · 적중 시 ×${nextMult}</span>
          </button>
          <button type="button" class="hl-guess low" data-act="guess" data-dir="low" ${loDisabled ? 'disabled' : ''}>
            <span class="hg-en en">LOW</span>
            <span class="hg-kr">낮음</span>
            <span class="hg-pct tabular">${loPct}%</span>
            <span class="hg-sub tabular">${p.lower}장 남음 · 적중 시 ×${nextMult}</span>
          </button>
        </div>

        <div class="hl-cashrow">
          <button type="button" class="btn btn-gold btn-lg hl-cash" data-act="cash" ${playing && correct >= 1 ? '' : 'disabled'}>
            CASH OUT <small>${correct >= 1 ? `${fmt(pot)} CHIPS 정산` : '첫 적중 후 열립니다'}</small>
          </button>
        </div>

        ${renderOverlay()}
      </div>
    </section>`;
  }

  function renderOverlay() {
    if (!H.over) return '';
    const o = H.over;
    const canReplay = state.chips >= MIN_BET;
    if (o.kind === 'bust') {
      const guessLabel = o.dir === 'high' ? 'HIGH' : 'LOW';
      const dirLabel = o.dir === 'high' ? '높음' : '낮음';
      return `<div class="hl-over bust">
        <div class="over-card lose">
          <div class="over-kicker en">BUST!</div>
          <h2 class="over-title en">SHATTERED</h2>
          <p class="over-sub">다음 카드는 <b>${rankLabel(o.nextCard.r)}</b> — ${esc(dirLabel)}(${guessLabel}) 예측 실패${o.correct > 0 ? ` · ${o.correct}연승에서 멈춤` : ''}</p>
          <div class="over-num tabular neg">${signed(o.net)} CHIPS</div>
          <div class="over-btns">
            <button type="button" class="btn btn-gold btn-lg" data-act="replay" ${canReplay ? '' : 'disabled'}>${icon('bolt', 15)} 같은 베팅 ${fmt(o.bet)} 재도전</button>
            <button type="button" class="btn btn-ghost" data-act="changebet">베팅 변경</button>
            <button type="button" class="btn btn-ghost" data-act="lobby">로비로</button>
          </div>
        </div>
      </div>`;
    }
    return `<div class="hl-over cash">
      <div class="over-card win">
        <div class="over-kicker en">CASHED OUT!</div>
        <h2 class="over-title en">×${o.mult} BANKED</h2>
        <p class="over-sub">${o.correct}연승 · 베팅 ${fmt(o.bet)} × ${o.mult} = <b>${fmt(o.payout)} CHIPS</b></p>
        <div class="over-num tabular pos">${signed(o.net)} CHIPS</div>
        <div class="over-btns">
          <button type="button" class="btn btn-gold btn-lg" data-act="replay" ${canReplay ? '' : 'disabled'}>${icon('bolt', 15)} ${fmt(o.bet)}으로 다음 판</button>
          <button type="button" class="btn btn-ghost" data-act="changebet">베팅 변경</button>
          <button type="button" class="btn btn-ghost" data-act="lobby">로비로</button>
        </div>
      </div>
    </div>`;
  }

  // ---------------- EXIT ----------------

  async function onBack() {
    if (H.phase === 'setup' || H.phase === 'bust' || H.phase === 'cashed') {
      ctx.go('#/lobby');
      return;
    }
    const spent = Math.max(0, H.bet);
    const ok = await ctx.confirm({
      title: '라운드 포기',
      html: `진행 중인 라운드를 포기하면 베팅 <b>${fmt(spent)} CHIPS</b>를 돌려받지 못해요.<br>정말 로비로 나갈까요?`,
      confirmLabel: '포기하고 나가기',
      cancelLabel: '계속하기',
      danger: true,
    });
    if (!ok || !scope.alive) return;
    if (!H.settled) {
      H.settled = true;
      state.recordRound({ game: 'hi-lo', net: -spent, note: '중도 포기 — 베팅 소멸', win: false });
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
      ctx.openRules('hi-lo');
    } else if (act === 'quickbet') {
      audio.click();
      setBet(Number(el.getAttribute('data-v')));
    } else if (act === 'betstep') {
      audio.click();
      setBet((Number(root.querySelector('#hlBetInput')?.value) || H.bet) + Number(el.getAttribute('data-d')));
    } else if (act === 'start' || act === 'instant') {
      audio.click();
      if (act === 'instant') {
        const b = Math.min(250, state.chips);
        if (b >= MIN_BET) startRound(Math.floor(b / 50) * 50);
      } else {
        startRound();
      }
    } else if (act === 'guess') {
      guess(el.getAttribute('data-dir'));
    } else if (act === 'cash') {
      if (H.phase === 'play' && H.correct >= 1) cashOutFlow(false);
    } else if (act === 'replay') {
      audio.click();
      if (state.chips >= MIN_BET) startRound(H.bet);
    } else if (act === 'changebet') {
      audio.click();
      H.over = null;
      H.phase = 'setup';
      renderSetup();
    } else if (act === 'lobby') {
      audio.click();
      ctx.go('#/lobby');
    }
  });

  // ---------------- BOOT ----------------

  if (query.instant === '1') {
    const b = Math.min(250, state.chips);
    if (b >= MIN_BET) startRound(Math.floor(b / 50) * 50);
    else renderSetup();
  } else {
    renderSetup();
  }

  return {
    name: 'hi-lo',
    requestExit: onBack,
    destroy() {
      scope.destroy();
    },
    debug() {
      const p = probs();
      return {
        screen: 'hi-lo',
        phase: H.phase,
        chips: state.chips,
        bet: H.bet,
        correct: H.correct,
        mult: H.correct >= 1 ? multAt(H.correct) : 0,
        nextMult: multAt(H.correct + 1),
        pot: H.correct >= 1 ? Math.floor(H.bet * multAt(H.correct)) : 0,
        current: H.current ? Object.assign({}, H.current) : null,
        flipCard: H.flipCard ? Object.assign({}, H.flipCard) : null,
        higher: p.higher,
        lower: p.lower,
        ties: p.ties,
        deckLeft: H.deck.length,
        over: H.over ? { kind: H.over.kind, net: H.over.net, payout: H.over.payout, mult: H.over.mult } : null,
      };
    },
  };
}
