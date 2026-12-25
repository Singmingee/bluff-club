// BLUFF CLUB — GAME 02: HI-LO RUSH (하이로우 러시)
// Pure single-round HIGH / LOW / SAME card betting: every flip pays immediately.
// Live honest probability % + exact payout multiplier on each button; bet selector right above.

import { createScope, clamp, esc, fmt, signed, shuffle } from '../core/util.js?v=3.5.4';
import { icon } from '../core/icons.js?v=3.5.4';
import { toast } from '../core/ui.js?v=3.5.4';
import { makeDeck, rankLabel, cardHTML } from '../core/cards.js?v=3.5.4';

const MIN_BET = 100;
const EDGE = 0.96;

export function hiLoMult(p) {
  if (!(p > 0)) return 0;
  return Math.max(1.01, Math.floor((EDGE / p) * 100) / 100);
}

function cardLabel(c) {
  return `${rankLabel(c.r)}${({ s: '♠', h: '♥', d: '♦', c: '♣' })[c.s] || ''}`;
}

export function mountHiLo(root, ctx, query = {}) {
  const { state, audio, fx } = ctx;
  const scope = createScope();

  const H = {
    phase: 'setup', // setup | play | flip
    bet: 500,
    deck: [],
    current: null,
    hist: [], // last 8 results newest first
    winStreak: 0,
    loseStreak: 0,
    sessionNet: 0,
    sessionRounds: 0,
    busy: false,
    flipCard: null,
    flipDir: null,
    lastResult: null,
    notice: null,
  };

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
    const poor = chips < MIN_BET;
    if (H.bet > chips) H.bet = Math.max(MIN_BET, Math.min(5000, Math.floor(chips / 100) * 100 || MIN_BET));
    const quick = [100, 500, 1000, 5000];
    root.innerHTML = `
    <section class="game hl">
      ${gbarHTML()}
      <div class="setup-wrap felt">
        <div class="setup-card">
          <div class="setup-kicker">GAME SETUP · 게임 설정</div>
          <h2 class="setup-title en">HI-LO <em>RUSH</em></h2>
          <p class="setup-desc">공개 카드를 보고 다음 카드가 <b>높을지(HIGH) · 낮을지(LOW) · 같을지(SAME)</b> 베팅! 맞히면 즉시 배당금이 칩으로 들어옵니다.</p>
          <div class="setup-row">
            <span class="setup-label">시작 베팅</span>
            <div class="seg hl-quick">
              ${quick.map((v) => `<button type="button" class="seg-btn ${v === H.bet ? 'active' : ''}" data-act="quickbet" data-v="${v}"><b class="tabular">${fmt(v)}</b></button>`).join('')}
            </div>
          </div>
          <div class="hl-setup-info">
            <span class="hl-setup-chip">${icon('cards', 14)} <b>HIGH / LOW / SAME</b> 3선택</span>
            <span class="hl-setup-chip">${icon('dice', 14)} 공정 확률 배당 <b>최대 ×30+</b></span>
            <span class="hl-setup-chip">${icon('bolt', 14)} 적중 즉시 지급</span>
          </div>
          <div class="setup-foot">
            <span class="setup-pot">내 칩 <b class="tabular">${fmt(chips)}</b> · 최고 배수 기록 <b class="tabular">${bestMult() > 0 ? '×' + bestMult() : '×—'}</b></span>
            <div class="setup-btns">
              <button type="button" class="btn btn-ghost btn-lg" data-act="instant" ${poor ? 'disabled' : ''}>${icon('bolt', 15)} INSTANT PLAY</button>
              <button type="button" class="btn btn-gold btn-lg" data-act="start" ${poor ? 'disabled' : ''}>START BETTING ${icon('arrowRight', 15)}</button>
            </div>
          </div>
          ${poor ? `<p class="setup-warn">${icon('shield', 13)} 칩이 부족해요(최소 ${MIN_BET}). 로비에서 일일 보너스를 받아가세요.</p>` : ''}
        </div>
      </div>
    </section>`;
  }

  // ---------------- ROUND ----------------

  function startGame(betOverride) {
    const chips = state.chips;
    if (betOverride !== undefined) H.bet = betOverride;
    if (chips < MIN_BET) {
      toast('칩이 부족해요 — 일일 보너스를 받아가세요!', 'warn');
      renderSetup();
      return;
    }
    H.bet = clamp(Math.round((Number(H.bet) || 500) / 100) * 100, MIN_BET, chips);
    H.deck = shuffle(makeDeck());
    H.current = H.deck.pop();
    H.hist = [];
    H.winStreak = 0;
    H.loseStreak = 0;
    H.sessionNet = 0;
    H.sessionRounds = 0;
    H.busy = false;
    H.flipCard = null;
    H.flipDir = null;
    H.lastResult = null;
    H.notice = null;
    H.phase = 'play';
    audio.cardDeal();
    audio.cardFlip();
    renderStage();
  }

  function probs() {
    if (!H.current || !H.deck.length) return { higher: 0, lower: 0, ties: 0, total: 0, pHi: 0, pLo: 0, pSame: 0 };
    let higher = 0;
    let lower = 0;
    let ties = 0;
    for (const c of H.deck) {
      if (c.r > H.current.r) higher++;
      else if (c.r < H.current.r) lower++;
      else ties++;
    }
    const total = H.deck.length;
    const pHi = total ? higher / total : 0;
    const pLo = total ? lower / total : 0;
    const pSame = total ? ties / total : 0;
    return { higher, lower, ties, total, pHi, pLo, pSame };
  }

  function setBet(next, silent = false) {
    const chips = state.chips;
    const maxBet = Math.max(MIN_BET, chips);
    let b = Math.round(Number(next) || 0);
    if (b <= 0) b = MIN_BET;
    b = clamp(Math.round(b / 100) * 100 || MIN_BET, MIN_BET, maxBet);
    H.bet = b;
    if (!silent) audio.chip();
    if (H.phase === 'play') renderStage();
  }

  function adjustBet(kind) {
    if (H.phase !== 'play' || H.busy) return;
    const chips = state.chips;
    if (kind === 'allin') setBet(Math.max(MIN_BET, chips));
    else if (kind === 'dbl') setBet(Math.min(Math.max(MIN_BET, chips), H.bet * 2));
    else if (kind === 'half') setBet(Math.max(MIN_BET, Math.floor(H.bet / 2 / 100) * 100));
    else setBet(Number(kind));
  }

  async function pick(dir) {
    if (H.phase !== 'play' || H.busy || !H.current) return;
    const chips = state.chips;
    if (chips < MIN_BET) {
      toast('칩이 부족해요 — 일일 보너스를 받아가세요!', 'warn');
      renderStage();
      return;
    }
    if (H.bet > chips) H.bet = Math.max(MIN_BET, Math.floor(chips / 100) * 100);
    if (H.deck.length === 0) H.deck = shuffle(makeDeck());
    const p = probs();
    const prob = dir === 'high' ? p.pHi : dir === 'low' ? p.pLo : p.pSame;
    const mult = hiLoMult(prob);
    if (mult <= 0) return;

    H.busy = true;
    H.phase = 'flip';
    H.notice = null;
    H.lastResult = null;
    const prev = H.current;
    const bet = H.bet;
    const next = H.deck.pop();
    H.flipCard = next;
    H.flipDir = dir;
    state.take(bet);
    renderStage();
    audio.cardFlip();
    fx.shake('sm');
    if (!(await scope.wait(230))) return;
    audio.tick();
    if (!(await scope.wait(300))) return;

    const win = dir === 'high' ? next.r > prev.r : dir === 'low' ? next.r < prev.r : next.r === prev.r;
    const payout = win ? Math.floor(bet * mult) : 0;
    const net = win ? payout - bet : -bet;
    if (win) {
      state.payout(payout);
      H.winStreak += 1;
      H.loseStreak = 0;
      audio.win();
      audio.cashout();
      fx.flash('gold');
      fx.confetti(['#ffe1a1', '#f2c46d', '#ffffff']);
      fx.coinsFrom(fx.w / 2, fx.h * 0.48, '#chipPill', 10);
      fx.float(`+${fmt(net)}`, fx.w / 2, fx.h * 0.42, { color: '#7ff0b8', size: 30 });
    } else {
      H.winStreak = 0;
      H.loseStreak += 1;
      audio.lose();
      fx.flash('red');
      fx.shake('sm');
      fx.float(`-${fmt(bet)}`, fx.w / 2, fx.h * 0.42, { color: '#ff7b7f', size: 28 });
    }
    H.sessionNet += net;
    H.sessionRounds += 1;
    const dirKr = dir === 'high' ? 'HIGH' : dir === 'low' ? 'LOW' : 'SAME';
    const note = `${dirKr} · ${cardLabel(prev)} → ${cardLabel(next)} ${win ? `적중 ×${mult}` : '빗나감'}`;
    state.recordRound({ game: 'hi-lo', net, note, win, extra: { best: mult } });

    H.lastResult = { win, dir, mult, bet, payout, net, from: prev, to: next, prob };
    H.hist.unshift({ card: next, win, dir, mult, net });
    if (H.hist.length > 8) H.hist.length = 8;
    H.current = next;
    H.flipCard = null;
    H.flipDir = null;
    H.busy = false;
    H.phase = 'play';
    if (H.bet > state.chips) H.bet = Math.max(MIN_BET, Math.floor(state.chips / 100) * 100 || MIN_BET);
    renderStage();
  }

  // ---------------- RENDER ----------------

  function renderHistHTML() {
    if (!H.hist.length) {
      return `<span class="hl2-hist-empty">${icon('clock', 12)} 최근 결과가 여기에 쌓입니다 (최근 8판)</span>`;
    }
    return H.hist
      .map((h) => {
        const dirSym = h.dir === 'high' ? '▲' : h.dir === 'low' ? '▼' : '=';
        return `<span class="hl2-hitem ${h.win ? 'win' : 'lose'}" title="${h.dir.toUpperCase()} ×${h.mult} · ${signed(h.net)}">
          <b class="hl2-hcard">${esc(cardLabel(h.card))}</b>
          <small>${dirSym} ${h.win ? 'W' : 'L'}</small>
        </span>`;
      })
      .join('');
  }

  function guessBtnHTML(dir, labelEn, labelKr, count, p, cls, bet) {
    const mult = hiLoMult(p);
    const pct = Math.round(p * 100);
    const payout = mult > 0 ? Math.floor(bet * mult) : 0;
    const disabled = H.phase !== 'play' || H.busy || count <= 0 || state.chips < H.bet;
    return `<button type="button" class="hl-guess ${cls}" data-act="guess" data-dir="${dir}" ${disabled ? 'disabled' : ''}>
      <span class="hg-head"><b class="hg-en">${labelEn}</b><small class="hg-kr">${labelKr}</small><span class="hg-pct tabular">${pct}%</span></span>
      <span class="hg-mid"><span class="hg-mult tabular">${mult > 0 ? '×' + mult : '×—'}</span><small>${count}장 남음</small></span>
      <span class="hg-sub tabular">${payout > 0 ? `적중 시 ${fmt(payout)} CHIPS 반환` : '남은 카드 없음'}</span>
    </button>`;
  }

  function renderStage() {
    if (!scope.alive) return;
    if (H.phase === 'setup') {
      renderSetup();
      return;
    }
    const chips = state.chips;
    const p = probs();
    const bet = H.bet;
    const flipping = H.phase === 'flip';
    const cardToShow = flipping && H.flipCard ? H.flipCard : H.current;
    const cardHTMLOut = cardToShow
      ? flipping
        ? cardHTML(cardToShow, { flip: true, cls: 'hl-current flip-anim' })
        : cardHTML(cardToShow, { cls: 'hl-current' })
      : '';
    const streakTxt = H.winStreak > 0 ? `${H.winStreak}연승` : H.loseStreak > 0 ? `${H.loseStreak}연패` : '—';
    let noticeHTML = `<span class="hl2-idle">${icon('bolt', 12)} HIGH / LOW / SAME — 버튼을 누르면 즉시 승부!</span>`;
    let noticeCls = 'idle';
    if (flipping) {
      noticeHTML = `<span>${icon('cards', 12)} 카드를 뒤집는 중…</span>`;
      noticeCls = 'idle';
    } else if (H.lastResult) {
      const r = H.lastResult;
      noticeCls = r.win ? 'win' : 'lose';
      noticeHTML = r.win
        ? `<b>${r.dir.toUpperCase()} 적중! ×${r.mult}</b> <span class="tabular">+${fmt(r.net)} CHIPS</span>`
        : `<b>${r.dir.toUpperCase()} 빗나감</b> <span class="tabular">-${fmt(r.bet)} CHIPS</span>`;
    } else if (chips < H.bet) {
      noticeHTML = `<span>${icon('shield', 12)} 베팅 ${fmt(H.bet)} CHIPS — 칩이 부족해요. 올인·½ 로 조절하세요.</span>`;
      noticeCls = 'lose';
    }

    const betBtns = [100, 500, 1000, 5000]
      .map((v) => `<button type="button" class="hl2-bbtn tabular ${bet === v ? 'active' : ''}" data-act="setbet" data-v="${v}" ${chips < v && bet !== v ? 'disabled' : ''}>${fmt(v)}</button>`)
      .join('');

    root.innerHTML = `
    <section class="game hl hl2 ${flipping ? 'is-flipping' : ''}">
      ${gbarHTML()}
      <div class="hl-wrap felt">
        <div class="hl2-hint">${icon('help', 13)} <span>공개 카드를 보고 HIGH / LOW / SAME 베팅! 맞히면 즉시 배당금 · 틀리면 베팅액만 잃어요.</span></div>

        <div class="hl2-stats">
          <div class="hl2-stat"><small>BET · 베팅</small><b class="tabular">${fmt(bet)}</b></div>
          <div class="hl2-stat"><small>STREAK · 연속</small><b class="tabular ${H.winStreak > 0 ? 'pos' : H.loseStreak > 0 ? 'neg' : ''}">${streakTxt}</b></div>
          <div class="hl2-stat"><small>BEST · 최고 배수</small><b class="tabular">${bestMult() > 0 ? '×' + bestMult() : '×—'}</b></div>
          <div class="hl2-stat"><small>SESSION · 손익</small><b class="tabular ${H.sessionNet > 0 ? 'pos' : H.sessionNet < 0 ? 'neg' : ''}">${signed(H.sessionNet)}</b></div>
        </div>

        <div class="hl2-hist">${renderHistHTML()}</div>

        <div class="hl2-center">
          <div class="hl-card-slot hl2-card">${cardHTMLOut}</div>
          <div class="hl2-result ${noticeCls}">${noticeHTML}</div>
        </div>

        <div class="hl2-betbar">
          <span class="hl2-betlabel en">BET · 베팅 금액</span>
          <div class="hl2-betbtns">
            ${betBtns}
            <button type="button" class="hl2-bbtn special ${bet === chips && chips > 0 ? 'active' : ''}" data-act="allin" ${chips < MIN_BET ? 'disabled' : ''}>올인</button>
            <button type="button" class="hl2-bbtn special" data-act="dbl" ${chips < MIN_BET ? 'disabled' : ''}>×2</button>
            <button type="button" class="hl2-bbtn special" data-act="half" ${chips < MIN_BET ? 'disabled' : ''}>½</button>
          </div>
          <div class="hl2-betnow"><span class="en">BET</span> ${icon('coin', 13)} <b class="tabular">${fmt(bet)}</b> <small>CHIPS</small></div>
        </div>

        <div class="hl2-actions">
          ${guessBtnHTML('high', 'HIGH', '높음', p.higher, p.pHi, 'hl-high', bet)}
          ${guessBtnHTML('low', 'LOW', '낮음', p.lower, p.pLo, 'hl-low', bet)}
          ${guessBtnHTML('same', 'SAME', '같음', p.ties, p.pSame, 'hl-same', bet)}
        </div>
      </div>
    </section>`;
  }

  // ---------------- EVENTS ----------------

  scope.on(root, 'click', (e) => {
    audio.unlock();
    const el = e.target.closest('[data-act]');
    if (!el || el.disabled) return;
    const act = el.getAttribute('data-act');
    if (act === 'back') {
      audio.click();
      if (H.phase === 'setup') ctx.go('#/lobby');
      else onBack();
    } else if (act === 'help') {
      audio.click();
      ctx.openRules('hi-lo');
    } else if (act === 'start') {
      audio.click();
      startGame();
    } else if (act === 'instant') {
      audio.click();
      startGame(500);
    } else if (act === 'quickbet') {
      audio.click();
      H.bet = Number(el.getAttribute('data-v')) || 500;
      renderSetup();
    } else if (act === 'setbet') {
      adjustBet(el.getAttribute('data-v'));
    } else if (act === 'allin') {
      adjustBet('allin');
    } else if (act === 'dbl') {
      adjustBet('dbl');
    } else if (act === 'half') {
      adjustBet('half');
    } else if (act === 'guess') {
      pick(el.getAttribute('data-dir'));
    }
  });

  async function onBack() {
    if (H.phase === 'setup' || H.busy) {
      if (!H.busy) ctx.go('#/lobby');
      return;
    }
    const ok = await ctx.confirm({
      title: '게임 나가기',
      html: '진행 중인 베팅 게임을 나가면 이번 세션 기록만 사라집니다. (칩은 이미 정산됨)<br>로비로 나갈까요?',
      confirmLabel: '나가기',
      cancelLabel: '계속하기',
    });
    if (ok && scope.alive) ctx.go('#/lobby');
  }

  // ---------------- BOOT ----------------

  if (query.instant === '1') startGame(500);
  else renderSetup();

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
        current: H.current ? { r: H.current.r, s: H.current.s } : null,
        higher: p.higher,
        lower: p.lower,
        ties: p.ties,
        total: p.total,
        pHi: p.pHi,
        pLo: p.pLo,
        pSame: p.pSame,
        multHi: hiLoMult(p.pHi),
        multLo: hiLoMult(p.pLo),
        multSame: hiLoMult(p.pSame),
        winStreak: H.winStreak,
        loseStreak: H.loseStreak,
        sessionNet: H.sessionNet,
        hist: H.hist.length,
        lastResult: H.lastResult ? { win: H.lastResult.win, mult: H.lastResult.mult, net: H.lastResult.net, dir: H.lastResult.dir } : null,
      };
    },
  };
}
