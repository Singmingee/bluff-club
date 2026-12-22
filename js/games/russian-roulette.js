// BLUFF CLUB — GAME 05: RUSSIAN ROULETTE (러시안 룰렛)
// Classic 6-chamber revolver. Pick 1–3 LIVE chambers, bet, spin, pull.
// Survive blanks to climb ×1.18 → ×1.48 → ×1.98 → ×2.97 → ×5.94 (1 LIVE) or steeper curves; CASH OUT anytime.

import { createScope, clamp, esc, fmt, signed, shuffle, randInt } from '../core/util.js';
import { icon } from '../core/icons.js';
import { RULES, toast } from '../core/ui.js';

const CHAMBERS = 6;
const MIN_BET = 50;

// Fair cumulative survival odds × 0.99, floored to 2 decimals:
// 1 LIVE → [1.18, 1.48, 1.98, 2.97, 5.94]
// 2 LIVE → [1.48, 2.47, 4.95, 14.85]
// 3 LIVE → [1.98, 4.95, 19.80]
export function rrCurve(lives) {
  const blanks = CHAMBERS - lives;
  const out = [];
  let fair = 1;
  for (let k = 0; k < blanks; k++) {
    fair *= (CHAMBERS - k) / (blanks - k);
    out.push(Math.floor(fair * 0.99 * 100) / 100);
  }
  return out;
}

const RISK_LABEL = {
  1: { name: '1 LIVE', sub: '클래식 · 5번 기회', tag: 'RELAXED' },
  2: { name: '2 LIVE', sub: '스릴 · 4번 기회', tag: 'SPICY' },
  3: { name: '3 LIVE', sub: '하드코어 · 3번 기회', tag: 'HARDCORE' },
};

export function mountRussianRoulette(root, ctx, query = {}) {
  const { state, audio, fx } = ctx;
  const scope = createScope();

  const R = {
    phase: 'setup', // setup | spin | ready | pull | bust | cashed
    settings: { lives: 1, bet: 250 },
    bet: 250,
    lives: 1,
    chamber: [],
    survived: 0,
    cylDisplay: 0,
    busy: false,
    settled: false,
    over: null,
    notice: null,
    sawBustIdx: -1,
  };

  function bestMult() {
    const s = state.stats['russian-roulette'];
    return s && s.best ? s.best : 0;
  }
  const curveNow = () => rrCurve(R.lives);
  const multNow = () => (R.survived >= 1 ? curveNow()[R.survived - 1] : 0);
  const potNow = () => Math.floor(R.bet * multNow());
  const blanksTotal = () => CHAMBERS - R.lives;
  const canPull = () => R.phase === 'ready' && !R.busy && R.survived < blanksTotal();
  const canCash = () => R.phase === 'ready' && !R.busy && R.survived >= 1;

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
    let bet = clamp(Number(s.bet) || 250, MIN_BET, Math.max(MIN_BET, state.chips));
    s.bet = bet;
    const chips = state.chips;
    const quick = [100, 250, 500, 1000, 2500].filter((v) => v <= chips || v === 100);
    const poor = chips < MIN_BET;
    const curve = rrCurve(s.lives);
    root.innerHTML = `
    <section class="game rr">
      ${gbarHTML()}
      <div class="setup-wrap felt">
        <div class="setup-card">
          <div class="setup-kicker">GAME SETUP · 게임 설정</div>
          <h2 class="setup-title en">RUSSIAN <em>ROULETTE</em></h2>
          <p class="setup-desc">6칸 실린더, LIVE 1~3개. 실린더를 돌리고 방아쇠를 당겨라. 철컥—살아남으면 배수가 오른다!</p>
          <div class="setup-row">
            <span class="setup-label">LIVE 탄 수 (위험도)</span>
            <div class="seg three">
              ${[1, 2, 3].map((l) => `<button type="button" class="seg-btn ${s.lives === l ? 'active' : ''}" data-act="setlives" data-v="${l}"><b class="live">${RISK_LABEL[l].name}</b><small>${RISK_LABEL[l].sub}</small></button>`).join('')}
            </div>
          </div>
          <div class="rr-curvepreview">
            <span class="rr-cp-label en">MULTIPLIER CURVE · ${RISK_LABEL[s.lives].tag}</span>
            <div class="rr-cp-row">${curve.map((m, i) => `<span class="rr-cp ${i === 0 ? 'first' : ''}">×${m}</span>`).join('<i>→</i>')}</div>
          </div>
          <div class="setup-row">
            <span class="setup-label">베팅 칩</span>
            <div class="hl-betpick">
              <div class="seg hl-quick">
                ${quick.map((v) => `<button type="button" class="seg-btn ${v === bet ? 'active' : ''}" data-act="quickbet" data-v="${v}"><b class="tabular">${fmt(v)}</b></button>`).join('')}
              </div>
              <div class="hl-betstep">
                <button type="button" class="stp" data-act="betstep" data-d="-100" aria-label="100 내리기">−</button>
                <input class="field-input hl-betin tabular" id="rrBetInput" type="number" inputmode="numeric" min="${MIN_BET}" max="${Math.max(MIN_BET, chips)}" step="50" value="${bet}" aria-label="베팅 칩">
                <button type="button" class="stp" data-act="betstep" data-d="100" aria-label="100 올리기">+</button>
              </div>
            </div>
          </div>
          <div class="setup-foot">
            <span class="setup-pot">첫 생존 배당 <b class="tabular">${fmt(Math.floor(bet * curve[0]))}</b> CHIPS · 최고 배수 <b class="tabular">${bestMult() > 0 ? '×' + bestMult() : '×—'}</b></span>
            <div class="setup-btns">
              <button type="button" class="btn btn-ghost btn-lg" data-act="instant" ${poor ? 'disabled' : ''}>${icon('bolt', 15)} INSTANT PLAY · 250</button>
              <button type="button" class="btn btn-gold btn-lg" data-act="start" ${poor ? 'disabled' : ''}>SPIN & PLAY ${icon('arrowRight', 15)}</button>
            </div>
          </div>
          ${poor ? `<p class="setup-warn">${icon('shield', 13)} 칩이 부족해요(최소 ${MIN_BET}). 로비에서 일일 보너스를 받아가세요.</p>` : ''}
        </div>
      </div>
    </section>`;
    const input = root.querySelector('#rrBetInput');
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
    R.settings.bet = b;
    const inp = root.querySelector('#rrBetInput');
    if (inp) inp.value = String(b);
    root.querySelectorAll('[data-act="quickbet"]').forEach((el) => el.classList.toggle('active', Number(el.getAttribute('data-v')) === b));
  }

  // ---------------- ROUND ----------------

  function startRound(betOverride) {
    const chips = state.chips;
    if (betOverride !== undefined) R.settings.bet = Number(betOverride);
    if (chips < MIN_BET) {
      toast('칩이 부족해요 — 일일 보너스를 받아가세요!', 'warn');
      renderSetup();
      return;
    }
    let bet = clamp(Math.round(R.settings.bet || 250), MIN_BET, Math.max(MIN_BET, chips));
    if (bet > chips) bet = Math.max(MIN_BET, Math.floor(chips));
    R.bet = bet;
    R.lives = R.settings.lives;
    state.take(bet);
    const arr = [...Array(R.lives).fill('L'), ...Array(CHAMBERS - R.lives).fill('B')];
    R.chamber = shuffle(arr);
    R.survived = 0;
    R.busy = false;
    R.settled = false;
    R.over = null;
    R.notice = null;
    R.phase = 'spin';
    R.cylDisplay = 0;
    renderStage();
    runSpin();
  }

  async function runSpin() {
    const el = root.querySelector('.rr-cyl');
    audio.spin();
    if (el) {
      // animate: spin 4 extra turns and settle back aligned
      el.classList.add('spinning');
      void el.offsetWidth;
      el.style.transform = 'rotate(-1440deg)';
    }
    fx.shake('sm');
    if (!(await scope.wait(1280))) return;
    R.cylDisplay = 0;
    R.phase = 'ready';
    R.busy = false;
    audio.thump();
    renderStage();
  }

  async function pull() {
    if (!canPull()) return;
    R.busy = true;
    R.phase = 'pull';
    R.notice = null;
    renderStage();
    audio.tick();
    if (!(await scope.wait(300))) return;
    audio.tick();
    if (!(await scope.wait(380))) return;

    const idx = R.survived;
    const shell = R.chamber[idx];
    const cyl = root.querySelector('.rr-cyl');

    if (shell === 'L') {
      R.phase = 'bust';
      R.busy = false;
      R.sawBustIdx = idx;
      audio.boom();
      fx.flash('red');
      fx.shake('lg');
      fx.hitstop(100);
      if (cyl) {
        const c = fx.centerOf(cyl);
        fx.burst(c.x, c.y, { count: 46, colors: ['#e5484d', '#ff7b7f', '#ffe1a1', '#ffffff'], speed: [3, 12], gravity: 0.28 });
        fx.float('BANG!', c.x, c.y - 20, { color: '#ff7b7f', size: 38 });
      }
      audio.lose();
      R.settled = true;
      state.recordRound({ game: 'russian-roulette', net: -R.bet, note: `실탄 발사! ${R.survived}연속 생존 뒤 BUST`, win: false });
      R.over = { kind: 'bust', net: -R.bet, bet: R.bet, pulls: R.survived, mult: multNow() || 0, lives: R.lives };
      renderStage();
      return;
    }

    // BLANK — survived!
    R.survived += 1;
    const mult = curveNow()[R.survived - 1];
    const from = R.cylDisplay;
    const to = -(R.survived * 60);
    R.cylDisplay = from; // will animate to `to` after render
    R.phase = 'ready';
    R.busy = false;
    R.notice = R.survived >= blanksTotal()
      ? { type: 'danger', text: '철컥— 생존! 남은 탄은 전부 LIVE — 꼭 CASH OUT 하세요!' }
      : { type: 'win', text: `철컥— 생존! ×${mult} 달성` };
    renderStage();
    audio.shellClick();
    fx.flash('gold');
    const el2 = root.querySelector('.rr-cyl');
    if (el2) {
      el2.classList.add('stepping');
      void el2.offsetWidth;
      el2.style.transform = `rotate(${to}deg)`;
      const c = fx.centerOf(el2);
      fx.burst(c.x, c.y - 40, { count: 16, colors: ['#ffe1a1', '#f2c46d', '#7cc0ff', '#ffffff'], speed: [2, 6], gravity: 0.1 });
      fx.float(`×${mult}`, c.x, c.y - 30, { size: 30 });
    }
    R.cylDisplay = to;
    audio.matchPing();
    audio.chip(0, 2);
    if (R.survived >= blanksTotal()) audio.heartbeat();
  }

  function cashOut() {
    if (!canCash()) return;
    const mult = multNow();
    const payout = Math.floor(R.bet * mult);
    R.settled = true;
    state.payout(payout);
    const net = payout - R.bet;
    state.recordRound({
      game: 'russian-roulette',
      net,
      note: `${R.survived}연속 생존 ×${mult} 정산`,
      win: true,
      extra: { best: mult },
    });
    R.over = { kind: 'cash', payout, net, mult, pulls: R.survived, bet: R.bet, lives: R.lives };
    R.phase = 'cashed';
    R.busy = false;
    audio.cashout();
    fx.confetti(['#f2c46d', '#ffe1a1', '#e5484d', '#ffffff']);
    fx.coinsFrom(fx.w / 2, fx.h * 0.46, '#chipPill', 18);
    renderStage();
  }

  // ---------------- RENDER ----------------

  function hintText() {
    if (R.phase === 'spin') return '실린더 회전 중… 다음 탄이 어느 칸에 있을지 모릅니다!';
    if (R.phase === 'ready') {
      if (R.survived >= blanksTotal()) return '남은 탄이 전부 LIVE! 반드시 CASH OUT 으로 정산하세요!';
      if (R.survived >= 1) return '배수를 챙기려면 CASH OUT, 더 갈 거면 PULL TRIGGER!';
      return '방아쇠를 당겨 BLANK가 나오면 생존! LIVE가 나오면 BUST!';
    }
    if (R.phase === 'pull') return '방아쇠 압력… 두근 두근…';
    return RULES['russian-roulette'].hint;
  }

  function chamberHTML() {
    let out = '';
    for (let i = 0; i < CHAMBERS; i++) {
      const type = R.chamber[i];
      const spent = i < R.survived;
      const bustLive = R.phase === 'bust' && i === R.sawBustIdx;
      const reveal = R.phase === 'bust' || R.phase === 'cashed';
      const cls = ['rr-chamber'];
      if (type === 'L') cls.push('live');
      else cls.push('blank');
      if (spent) cls.push('spent');
      if (bustLive) cls.push('bust-live');
      if (reveal) cls.push('reveal');
      out += `<div class="${cls.join(' ')}" style="--i:${i}" data-i="${i}"><i class="rr-shell"><b></b></i></div>`;
    }
    return out;
  }

  function renderOverlay() {
    if (!R.over) return '';
    const o = R.over;
    const canReplay = state.chips >= MIN_BET;
    if (o.kind === 'bust') {
      return `<div class="rr-over bust">
        <div class="over-card lose">
          <div class="over-kicker en">LIVE ROUND FIRED</div>
          <h2 class="over-title en">BANG! BUST</h2>
          <p class="over-sub">${o.pulls > 0 ? `${o.pulls}연속 생존에서 실탄 발사…` : '첫 탄이 바로 LIVE였습니다…'} 베팅과 배수를 모두 잃었어요.</p>
          <div class="over-num tabular neg">${signed(o.net)} CHIPS</div>
          <div class="over-btns">
            <button type="button" class="btn btn-gold btn-lg" data-act="replay" ${canReplay ? '' : 'disabled'}>${icon('bolt', 15)} 같은 베팅 ${fmt(o.bet)} 재도전</button>
            <button type="button" class="btn btn-ghost" data-act="changebet">베팅 변경</button>
            <button type="button" class="btn btn-ghost" data-act="lobby">로비로</button>
          </div>
        </div>
      </div>`;
    }
    return `<div class="rr-over cash">
      <div class="over-card win">
        <div class="over-kicker en">CASHED OUT!</div>
        <h2 class="over-title en">×${o.mult} SURVIVED</h2>
        <p class="over-sub">${o.pulls}연속 생존 · 베팅 ${fmt(o.bet)} × ${o.mult} = <b>${fmt(o.payout)} CHIPS</b></p>
        <div class="over-num tabular pos">${signed(o.net)} CHIPS</div>
        <div class="over-btns">
          <button type="button" class="btn btn-gold btn-lg" data-act="replay" ${canReplay ? '' : 'disabled'}>${icon('bolt', 15)} ${fmt(o.bet)}으로 다음 판</button>
          <button type="button" class="btn btn-ghost" data-act="changebet">베팅 변경</button>
          <button type="button" class="btn btn-ghost" data-act="lobby">로비로</button>
        </div>
      </div>
    </div>`;
  }

  function renderStage() {
    if (!scope.alive) return;
    if (R.phase === 'setup') {
      renderSetup();
      return;
    }
    const curve = curveNow();
    const survived = R.survived;
    const mult = multNow();
    const nextMult = survived < curve.length ? curve[survived] : null;
    const pot = potNow();
    const blanksLeft = blanksTotal() - survived;
    const pulling = R.phase === 'pull';
    const spin = R.phase === 'spin';
    const reveal = R.phase === 'bust' || R.phase === 'cashed';
    const cylCls = `rr-cyl ${spin ? 'spinning' : ''} ${pulling ? 'pulling' : ''} ${reveal ? 'reveal' : ''}`;
    const pullReason = survived >= blanksTotal() ? ' · LIVE 확정' : survived === 0 ? ' · 첫 탄 도전!' : ` · ×${nextMult} 도전`;

    root.innerHTML = `
    <section class="game rr">
      ${gbarHTML()}
      <div class="rr-stage felt phase-${R.phase}">
        <div class="rr-hint">${icon('help', 13)} <span>${esc(hintText())}</span></div>
        <div class="rr-stats">
          <span class="rr-stat"><small>LIVE</small><b class="tabular live">${R.lives} / 6</b></span>
          <span class="rr-stat"><small>BET</small><b class="tabular">${fmt(R.bet)}</b></span>
          <span class="rr-stat"><small>PULLS SURVIVED</small><b class="tabular">${survived}</b></span>
          <span class="rr-stat gold"><small>BEST</small><b class="tabular">${bestMult() > 0 ? '×' + bestMult() : '×—'}</b></span>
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
            <div class="rr-multbox ${mult ? 'locked' : ''}">
              <span class="rr-mlabel en">${mult ? 'LOCKED MULTIPLIER · 잠긴 배수' : 'NEXT MULTIPLIER · 다음 배수'}</span>
              <span class="rr-mnum tabular">×${mult || curve[0]}</span>
              <span class="rr-pot tabular">${mult ? `CASH OUT → ${fmt(pot)} CHIPS` : `생존 시 ${fmt(Math.floor(R.bet * curve[0]))} CHIPS`}</span>
            </div>
            <div class="rr-curve" aria-label="배수 곡선">
              ${curve.map((m, i) => `<span class="rr-cstep ${i < survived ? 'done' : ''} ${i === survived && R.phase !== 'bust' && R.phase !== 'cashed' ? 'next' : ''}"><small>${i + 1}</small>×${m}</span>`).join('')}
            </div>
            <div class="rr-chambers-info">
              <span class="rr-ci live">LIVE ${R.lives}</span>
              <span class="rr-ci blank">BLANK ${blanksLeft}</span>
              <span class="rr-ci note">${blanksLeft === 0 ? '남은 탄 전부 실탄!' : `남은 BLANK ${blanksLeft}발`}</span>
            </div>
            ${R.notice ? `<div class="rr-notice ${R.notice.type}">${esc(R.notice.text)}</div>` : ''}
          </div>
        </div>

        <div class="rr-actions">
          <button type="button" class="btn btn-crimson btn-lg rr-pullbtn" data-act="pull" ${canPull() ? '' : 'disabled'}>
            ${icon('revolver', 18)} PULL TRIGGER <small>방아쇠 당기기${pullReason}</small>
          </button>
          <button type="button" class="btn btn-gold btn-lg rr-cash ${canCash() ? 'pulse' : ''}" data-act="cash" ${canCash() ? '' : 'disabled'}>
            CASH OUT <small>${survived >= 1 ? `${fmt(pot)} CHIPS 정산` : '첫 생존 후 열립니다'}</small>
          </button>
        </div>

        ${renderOverlay()}
      </div>
    </section>`;
  }

  // ---------------- EXIT ----------------

  async function onBack() {
    if (R.phase === 'setup' || R.phase === 'bust' || R.phase === 'cashed') {
      ctx.go('#/lobby');
      return;
    }
    const ok = await ctx.confirm({
      title: '라운드 포기',
      html: `진행 중인 라운드를 포기하면 베팅 <b>${fmt(R.bet)} CHIPS</b>를 돌려받지 못해요.<br>정말 로비로 나갈까요?`,
      confirmLabel: '포기하고 나가기',
      cancelLabel: '계속하기',
      danger: true,
    });
    if (!ok || !scope.alive) return;
    if (!R.settled) {
      R.settled = true;
      state.recordRound({ game: 'russian-roulette', net: -R.bet, note: '중도 포기 — 베팅 소멸', win: false });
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
    } else if (act === 'setlives') {
      audio.click();
      R.settings.lives = Number(el.getAttribute('data-v'));
      renderSetup();
    } else if (act === 'quickbet') {
      audio.click();
      setBet(Number(el.getAttribute('data-v')));
    } else if (act === 'betstep') {
      audio.click();
      setBet((Number(root.querySelector('#rrBetInput')?.value) || R.settings.bet) + Number(el.getAttribute('data-d')));
    } else if (act === 'start' || act === 'instant') {
      audio.click();
      if (act === 'instant') {
        R.settings.lives = 1;
        const b = Math.min(250, state.chips);
        if (b >= MIN_BET) startRound(Math.floor(b / 50) * 50);
      } else {
        startRound();
      }
    } else if (act === 'pull') {
      pull();
    } else if (act === 'cash') {
      cashOut();
    } else if (act === 'replay') {
      audio.click();
      if (state.chips >= MIN_BET) startRound(R.bet);
    } else if (act === 'changebet') {
      audio.click();
      R.over = null;
      R.phase = 'setup';
      renderSetup();
    } else if (act === 'lobby') {
      audio.click();
      ctx.go('#/lobby');
    }
  });

  // ---------------- BOOT ----------------

  if (query.instant === '1') {
    R.settings.lives = 1;
    const b = Math.min(250, state.chips);
    if (b >= MIN_BET) startRound(Math.floor(b / 50) * 50);
    else renderSetup();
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
      return {
        screen: 'russian-roulette',
        phase: R.phase,
        chips: state.chips,
        lives: R.lives,
        bet: R.bet,
        survived: R.survived,
        mult: multNow(),
        pot: potNow(),
        curve: curveNow(),
        chamber: R.chamber.slice(),
        next: R.chamber[R.survived] || null,
        over: R.over ? { kind: R.over.kind, net: R.over.net, payout: R.over.payout, mult: R.over.mult } : null,
        settings: Object.assign({}, R.settings),
      };
    },
  };
}
