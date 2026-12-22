// BLUFF CLUB — GAME 04: BUCKSHOT ROULETTE (벅샷 룰렛)
// Stylized 1v1 arcade bluff duel vs Dealer AI. LIVE/ BLANK shells, extra turn on blank self-shot,
// 4 tactical items: magnifier · beer · handcuffs · saw.

import { createScope, esc, fmt, signed, shuffle, randInt, pick } from '../core/util.js';
import { icon } from '../core/icons.js';
import { RULES } from '../core/ui.js';

const ITEMS = {
  magnifier: { name: '돋보기', en: 'MAGNIFIER', icon: 'magnifier' },
  beer: { name: '맥주', en: 'BEER', icon: 'beer' },
  cuffs: { name: '수갑', en: 'HANDCUFFS', icon: 'cuffs' },
  saw: { name: '톱', en: 'SAW', icon: 'saw' },
};
const ITEM_KEYS = ['magnifier', 'beer', 'cuffs', 'saw'];
const ANTE = 250;
const GUN_SVG = `
<svg class="gun-svg" viewBox="0 0 260 120" role="img" aria-label="샷건">
  <defs>
    <linearGradient id="gunGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#ffe6b0"/><stop offset="0.5" stop-color="#f2c46d"/><stop offset="1" stop-color="#9c6f2c"/>
    </linearGradient>
  </defs>
  <g fill="rgba(20,16,8,.72)" stroke="url(#gunGrad)" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round">
    <rect x="26" y="42" width="148" height="15" rx="3"/>
    <rect x="174" y="39" width="16" height="21" rx="3"/>
    <rect x="118" y="66" width="48" height="14" rx="5"/>
    <path d="M118 57 h62 v28 h-48 l-14 -12 z"/>
    <path d="M118 66 L64 80 L40 106 L66 112 L124 86 z"/>
    <path d="M128 86 q2 14 16 12"/>
  </g>
  <line x1="34" y1="38" x2="168" y2="38" stroke="#ffe6b0" stroke-width="1.6" opacity=".55"/>
  <circle cx="183" cy="49" r="3" fill="#ffe6b0" opacity=".8"/>
</svg>`;

export function mountBuckshot(root, ctx, query = {}) {
  const { state, audio, fx } = ctx;
  const scope = createScope();

  const B = {
    phase: 'setup', // setup | reload | player | dealer | anim | gameOver
    settings: { hp: 3 },
    ante: ANTE,
    maxHp: 3,
    hp: { player: 3, dealer: 3 },
    shells: [],
    comp: { live: 0, blank: 0 },
    remaining: { live: 0, blank: 0 },
    peeked: null,
    cuffed: false,
    sawed: false,
    items: { magnifier: 0, beer: 0, cuffs: 0, saw: 0 },
    turn: 'player',
    busy: false,
    dealerThink: false,
    log: [],
    lastEvent: null,
    evSeq: 0,
    aim: null,
    clampFlash: null,
    settled: false,
    over: null,
    reloadNo: 0,
  };

  const whoLabel = (w) => (w === 'player' ? 'YOU' : 'DEALER');
  const targetLabel = (t) => (t === 'player' ? 'YOU' : 'DEALER');

  function gbarHTML() {
    return `<div class="gbar">
      <button class="btn btn-ghost btn-sm gbar-back" type="button" data-act="back">${icon('arrowLeft', 14)} <span>LOBBY</span></button>
      <div class="gbar-title"><span class="en">BUCKSHOT ROULETTE</span><small>벅샷 룰렛</small></div>
      <span class="gbar-chips">${icon('coin', 13)} <b class="tabular">${fmt(state.chips)}</b></span>
      <button class="icon-btn gbar-help" type="button" data-act="help" aria-label="게임 방법">${icon('help', 18)}</button>
    </div>`;
  }

  // ---------------- SETUP ----------------

  function renderSetup() {
    B.phase = 'setup';
    const hp = B.settings.hp;
    const poor = state.chips < ANTE;
    root.innerHTML = `
    <section class="game bs">
      ${gbarHTML()}
      <div class="setup-wrap felt">
        <div class="setup-card">
          <div class="setup-kicker">GAME SETUP · 게임 설정</div>
          <h2 class="setup-title en">BUCKSHOT <em>ROULETTE</em></h2>
          <p class="setup-desc">탄창 구성은 공개, 순서는 무작위. 공포탄이면 한 턴 더! 도구 4종으로 딜러를 무너뜨려라.</p>
          <div class="setup-row">
            <span class="setup-label">체력 (HP)</span>
            <div class="seg">
              <button type="button" class="seg-btn ${hp === 3 ? 'active' : ''}" data-act="set" data-key="hp" data-v="3"><b>3 HP</b><small>스탠다드</small></button>
              <button type="button" class="seg-btn ${hp === 4 ? 'active' : ''}" data-act="set" data-key="hp" data-v="4"><b>4 HP</b><small>롱 듀얼</small></button>
            </div>
          </div>
          <div class="bs-setup-items">
            ${ITEM_KEYS.map((k) => `<span class="bs-setup-item">${icon(ITEMS[k].icon, 16)}<b>${ITEMS[k].name}</b><small>${RULES.buckshot.specials.find((s) => s.b.includes(ITEMS[k].name))?.d || ''}</small></span>`).join('')}
          </div>
          <div class="setup-foot">
            <span class="setup-pot">승리 상금 <b class="tabular">${fmt(ANTE * 2)}</b> CHIPS <small>(내 판돈 ${fmt(ANTE)})</small></span>
            <div class="setup-btns">
              <button type="button" class="btn btn-ghost btn-lg" data-act="instant">${icon('bolt', 15)} INSTANT PLAY</button>
              <button type="button" class="btn btn-gold btn-lg" data-act="start" ${poor ? 'disabled' : ''}>START DUEL ${icon('arrowRight', 15)}</button>
            </div>
          </div>
          ${poor ? `<p class="setup-warn">${icon('shield', 13)} 칩이 부족해요. 로비에서 일일 보너스를 받아가세요.</p>` : ''}
        </div>
      </div>
    </section>`;
  }

  // ---------------- GAME FLOW ----------------

  function startGame() {
    if (state.chips < ANTE) {
      renderSetup();
      return;
    }
    state.take(ANTE);
    B.maxHp = B.settings.hp;
    B.hp = { player: B.maxHp, dealer: B.maxHp };
    B.items = { magnifier: 0, beer: 0, cuffs: 0, saw: 0 };
    B.settled = false;
    B.over = null;
    B.log = [];
    B.lastEvent = null;
    B.evSeq = 0;
    B.aim = null;
    B.dealerThink = false;
    B.busy = false;
    B.reloadNo = 0;
    B.turn = 'player';
    runReload(true).then((ok) => {
      if (ok) beginTurn('player');
    });
  }

  function grantItems(n) {
    const count = () => ITEM_KEYS.reduce((a, k) => a + B.items[k], 0);
    const gained = [];
    for (let i = 0; i < n; i++) {
      if (count() >= 4) break;
      const k = pick(ITEM_KEYS);
      if (count() >= 4) break;
      B.items[k] += 1;
      gained.push(ITEMS[k].name);
    }
    return gained;
  }

  async function runReload(first = false) {
    B.phase = 'reload';
    B.busy = true;
    B.peeked = null;
    B.sawed = false;
    B.cuffed = false;
    B.dealerThink = false;
    B.aim = null;
    const total = 4 + randInt(3); // 4..6
    const maxLive = Math.min(3, total - 2);
    const live = 1 + randInt(Math.max(1, maxLive));
    const blank = total - live;
    B.comp = { live, blank };
    B.shells = shuffle([...Array(live).fill('L'), ...Array(blank).fill('B')]);
    B.remaining = { live, blank };
    B.reloadNo += 1;
    const gained = grantItems(2);
    B.log.unshift(`${first ? '탄창 장전' : '재장전'}: LIVE ${live} · BLANK ${blank}${gained.length ? ` · 도구 획득: ${gained.join(', ')}` : ''}`);
    renderArena();
    audio.cupSlam();
    audio.cardDeal();
    if (!(await scope.wait(1100))) return false;
    B.busy = false;
    return true;
  }

  function beginTurn(who) {
    if (!scope.alive || B.phase === 'gameOver') return;
    B.turn = who;
    B.busy = false;
    B.aim = null;
    if (who === 'player') {
      B.phase = 'player';
      B.dealerThink = false;
      renderArena();
      audio.tick();
    } else {
      B.phase = 'dealer';
      B.dealerThink = true;
      renderArena();
      scheduleDealer();
    }
  }

  async function scheduleDealer() {
    audio.thump();
    if (!(await scope.wait(820 + randInt(360)))) return;
    if (B.phase !== 'dealer' || !B.dealerThink) return;
    B.dealerThink = false;
    const target = dealerDecide();
    resolveShot('dealer', target);
  }

  function dealerDecide() {
    const live = B.remaining.live;
    const blank = B.remaining.blank;
    const total = live + blank;
    if (live === 0) return 'dealer'; // all blank → shoot self for extra turn
    if (blank === 0) return 'player';
    if (B.hp.player === 1) return 'player';
    let target = live / total >= 0.5 ? 'player' : 'dealer';
    if (Math.random() < 0.08) target = target === 'player' ? 'dealer' : 'player';
    return target;
  }

  function useItem(key) {
    if (B.phase !== 'player' || B.busy) return;
    if (!B.items[key] || B.shells.length === 0) return;
    if (key === 'magnifier') {
      if (B.peeked) return;
      B.items.magnifier -= 1;
      B.peeked = B.shells[0];
      audio.peek();
      B.log.unshift(`돋보기: 다음 탄은 ${B.peeked === 'L' ? 'LIVE(실탄)' : 'BLANK(공포탄)'}!`);
      const nextEl = root.querySelector('.bs-next');
      if (nextEl) fx.burst(fx.centerOf(nextEl).x, fx.centerOf(nextEl).y, { count: 10, colors: ['#ffe1a1', '#f2c46d'], speed: [1, 4], gravity: 0.05 });
      renderArena();
    } else if (key === 'beer') {
      B.items.beer -= 1;
      const ej = B.shells.shift();
      B.remaining[ej === 'L' ? 'live' : 'blank'] -= 1;
      B.peeked = null;
      audio.beer();
      B.log.unshift(`맥주: ${ej === 'L' ? 'LIVE(실탄)' : 'BLANK(공포탄)'} 1발을 빼냈습니다!`);
      B.lastEvent = { kind: 'eject', seq: ++B.evSeq, shell: ej };
      renderArena();
      fx.float(ej === 'L' ? 'EJECT · LIVE' : 'EJECT · BLANK', fx.w / 2, fx.h * 0.45, { color: ej === 'L' ? '#ff7b7f' : '#7cc0ff', size: 22 });
      if (B.shells.length === 0 && B.hp.player > 0 && B.hp.dealer > 0) {
        runReload(false).then((ok) => {
          if (ok) beginTurn('player');
        });
      }
    } else if (key === 'cuffs') {
      if (B.cuffed) return;
      B.items.cuffs -= 1;
      B.cuffed = true;
      audio.cuff();
      B.log.unshift('수갑: 딜러의 다음 턴을 건너뜁니다!');
      renderArena();
      fx.float('CUFFED!', fx.w / 2, fx.h * 0.28, { color: '#ffe1a1', size: 24 });
    } else if (key === 'saw') {
      if (B.sawed) return;
      B.items.saw -= 1;
      B.sawed = true;
      audio.saw();
      B.log.unshift('톱: 다음 발사 피해가 2배!');
      renderArena();
      fx.float('SAW ×2 DAMAGE', fx.w / 2, fx.h * 0.6, { color: '#ff9b54', size: 24 });
    }
  }

  function playerShoot(target) {
    if (B.phase !== 'player' || B.busy || B.shells.length === 0) return;
    resolveShot('player', target);
  }

  async function resolveShot(shooter, target) {
    if (B.phase === 'anim' || B.phase === 'gameOver' || B.shells.length === 0) return;
    B.busy = true;
    B.dealerThink = false;
    const shell = B.shells.shift();
    B.remaining[shell === 'L' ? 'live' : 'blank'] -= 1;
    const dmg = B.sawed ? 2 : 1;
    B.sawed = false;
    B.peeked = null;
    B.aim = target;
    B.phase = 'anim';
    renderArena();
    audio.tick();
    if (!(await scope.wait(190))) return;
    audio.tick();
    if (!(await scope.wait(430))) return;

    if (shell === 'L') {
      B.hp[target] = Math.max(0, B.hp[target] - dmg);
      B.lastEvent = { kind: 'live', seq: ++B.evSeq, shooter, target, dmg };
      B.log.unshift(`${whoLabel(shooter)} → ${targetLabel(target)}: LIVE! ${dmg} 피해`);
      const hpEl = root.querySelector(`.bs-hp[data-who="${target}"]`);
      const c = hpEl ? fx.centerOf(hpEl) : { x: fx.w / 2, y: fx.h / 2 };
      audio.boom();
      fx.flash('red');
      fx.shake('lg');
      fx.hitstop(90);
      fx.burst(c.x, c.y, { count: 30, colors: ['#e5484d', '#ff7b7f', '#ffe1a1', '#ffffff'], speed: [2, 10], gravity: 0.25 });
      fx.shatter((root.querySelector('.bs-gun') || hpEl || {}).getBoundingClientRect ? root.querySelector('.bs-gun').getBoundingClientRect() : null, ['#f2c46d', '#ffe1a1', '#e5484d']);
      fx.float(`BOOM! -${dmg} HP`, c.x, c.y - 10, { color: '#ff7b7f', size: 28 });
      renderArena();
      if (!(await scope.wait(780))) return;
      if (B.hp.player <= 0 || B.hp.dealer <= 0) {
        endGame();
        return;
      }
      await afterShot(shooter, target, shell);
    } else {
      B.lastEvent = { kind: 'blank', seq: ++B.evSeq, shooter, target };
      B.log.unshift(`${whoLabel(shooter)} → ${targetLabel(target)}: BLANK! 철컥`);
      audio.shellClick();
      fx.flash('gold');
      const gunEl = root.querySelector('.bs-gun');
      if (gunEl) {
        const c = fx.centerOf(gunEl);
        fx.burst(c.x, c.y, { count: 8, colors: ['#7cc0ff', '#ffffff'], speed: [1, 4], gravity: 0.05, size: [1.5, 3] });
        fx.float('CLICK · BLANK', c.x, c.y - 10, { color: '#7cc0ff', size: 22 });
      }
      if (target === shooter) {
        fx.float('EXTRA TURN!', fx.w / 2, fx.h * 0.62, { color: '#ffe1a1', size: 22 });
        audio.matchPing();
      }
      renderArena();
      if (!(await scope.wait(520))) return;
      await afterShot(shooter, target, shell);
    }
  }

  function otherOf(who) {
    return who === 'player' ? 'dealer' : 'player';
  }

  async function afterShot(shooter, target, shell) {
    if (B.phase === 'gameOver' || !scope.alive) return;
    let nextTurn;
    if (target === shooter && shell === 'B') nextTurn = shooter; // extra turn
    else nextTurn = otherOf(shooter);

    if (B.shells.length === 0) {
      const ok = await runReload(false);
      if (!ok) return;
    }
    if (B.phase === 'gameOver') return;

    if (nextTurn === 'dealer' && B.cuffed) {
      B.cuffed = false;
      B.log.unshift('수갑! 딜러의 턴을 건너뜁니다.');
      B.lastEvent = { kind: 'skip', seq: ++B.evSeq };
      audio.skip();
      B.phase = 'anim';
      B.turn = 'dealer';
      renderArena();
      fx.float('DEALER TURN SKIPPED!', fx.w / 2, fx.h * 0.3, { color: '#ffe1a1', size: 24 });
      if (!(await scope.wait(720))) return;
      nextTurn = 'player';
    }
    beginTurn(nextTurn);
  }

  function endGame() {
    if (B.settled) return;
    B.settled = true;
    B.phase = 'gameOver';
    B.busy = false;
    B.dealerThink = false;
    B.aim = null;
    const win = B.hp.dealer <= 0 && B.hp.player > 0;
    const pot = ANTE * 2;
    let payout = 0;
    let net;
    if (win) {
      payout = pot;
      state.payout(payout);
      net = pot - ANTE;
      state.recordRound({ game: 'buckshot', net, note: `딜러 격파! 순 ${signed(net)}`, win: true });
      audio.win();
      fx.confetti(['#f2c46d', '#ffe1a1', '#6fb1ff', '#ffffff']);
      fx.coinsFrom(fx.w / 2, fx.h / 2, '#chipPill', 18);
      fx.shake('sm');
    } else {
      net = -ANTE;
      state.recordRound({ game: 'buckshot', net, note: '딜러에게 격파당함', win: false });
      audio.lose();
      fx.flash('red');
      fx.shake('lg');
    }
    B.over = { win, payout, net, ante: ANTE };
    renderArena();
  }

  // ---------------- RENDER ----------------

  function hintText() {
    if (B.phase === 'reload') return '재장전 중… 이번 탄창의 LIVE / BLANK 개수를 확인하세요!';
    if (B.phase === 'player') return '딜러를 쏘거나 나를 쏘세요. 공포탄으로 나를 쏘면 한 턴 더!';
    if (B.phase === 'dealer') return '딜러가 생각 중… 다음 탄이 뭘지 예측해 보세요!';
    if (B.phase === 'anim') return '발사!';
    return RULES.buckshot.hint;
  }

  function hpCells(who) {
    let out = '';
    for (let i = 0; i < B.maxHp; i++) {
      out += `<span class="hp-cell ${i < B.hp[who] ? 'on' : 'off'}">${icon('heart', 13)}</span>`;
    }
    return out;
  }

  function capsuleHTML(type) {
    // type: 'L' | 'B' | null (unknown)
    return `<span class="capsule ${type === 'L' ? 'live' : type === 'B' ? 'blank' : 'unknown'}"><i></i>${type ? '' : '<b>?</b>'}</span>`;
  }

  function itemBtn(k) {
    const it = ITEMS[k];
    const count = B.items[k];
    const active = (k === 'magnifier' && !!B.peeked) || (k === 'cuffs' && B.cuffed) || (k === 'saw' && B.sawed);
    const disabled =
      B.phase !== 'player' ||
      B.busy ||
      count <= 0 ||
      B.shells.length === 0 ||
      (k === 'magnifier' && !!B.peeked) ||
      (k === 'cuffs' && B.cuffed) ||
      (k === 'saw' && B.sawed);
    return `<button type="button" class="bs-item ${active ? 'active' : ''}" data-act="item" data-item="${k}" ${disabled ? 'disabled' : ''} aria-label="${it.name}" title="${it.name}">
      <span class="bi-ic">${icon(it.icon, 18)}</span>
      <span class="bi-name">${it.name}</span>
      <span class="bi-count tabular">×${count}</span>
    </button>`;
  }

  function renderOverlay() {
    if (B.phase !== 'gameOver' || !B.over) return '';
    const o = B.over;
    return `<div class="over-back">
      <div class="over-card ${o.win ? 'win' : 'lose'}">
        <div class="over-kicker en">${o.win ? 'DEALER DOWN' : 'YOU ARE OUT'}</div>
        <h2 class="over-title en">${o.win ? 'DUEL WON!' : 'GAME OVER'}</h2>
        <p class="over-sub">${o.win ? `딜러 격파! 상금 ${fmt(o.payout)} CHIPS 획득` : '딜러의 탄에 HP를 모두 잃었어요.'}</p>
        <div class="over-num tabular ${o.win ? 'pos' : 'neg'}">${signed(o.net)} CHIPS</div>
        <div class="over-btns">
          <button type="button" class="btn btn-gold btn-lg" data-act="rematch">${icon('bolt', 15)} 재대결</button>
          <button type="button" class="btn btn-ghost btn-lg" data-act="lobby">로비로</button>
        </div>
      </div>
    </div>`;
  }

  function renderArena() {
    if (!scope.alive) return;
    if (B.phase === 'setup') {
      renderSetup();
      return;
    }
    const canShoot = B.phase === 'player' && !B.busy && B.shells.length > 0;
    const liveCaps = Array.from({ length: B.remaining.live }, () => capsuleHTML('L')).join('');
    const blankCaps = Array.from({ length: B.remaining.blank }, () => capsuleHTML('B')).join('');
    const aimCls = B.aim === 'dealer' ? 'aim-dealer' : B.aim === 'player' ? 'aim-self' : '';
    const logs = B.log.slice(0, 2).map((l, i) => `<span class="bs-logline ${i === 0 ? 'fresh' : ''}">${esc(l)}</span>`).join('');
    const peekType = B.peeked;

    root.innerHTML = `
    <section class="game bs">
      ${gbarHTML()}
      <div class="bs-arena felt phase-${B.phase} ${aimCls}">
        <div class="bs-hint">${icon('help', 13)} <span>${esc(hintText())}</span></div>

        <div class="bs-dealer-row bs-who-row ${B.turn === 'dealer' && B.phase !== 'gameOver' ? 'active' : ''}">
          <div class="bs-who">
            <span class="bs-avatar dealer en">D</span>
            <div class="bs-who-txt"><b class="en">DEALER</b><small>차가운 딜러${B.cuffed ? ' · CUFFED' : ''}</small></div>
          </div>
          <div class="bs-hp" data-who="dealer">${hpCells('dealer')}</div>
          ${B.phase === 'dealer' ? '<span class="bs-think">THINKING<i>.</i><i>.</i><i>.</i></span>' : ''}
          ${B.cuffed ? `<span class="bs-cuffbadge">${icon('cuffs', 13)} 수갑</span>` : ''}
        </div>

        <div class="bs-mid">
          <div class="bs-gun ${aimCls}">
            ${GUN_SVG}
          </div>
          <div class="bs-chamber">
            <div class="bs-nextwrap">
              <span class="bs-next-label en">NEXT CHAMBER · 다음 탄</span>
              <div class="bs-next ${peekType === 'L' ? 'live' : peekType === 'B' ? 'blank' : ''}">
                ${capsuleHTML(peekType)}
                <b class="bs-next-txt">${peekType === 'L' ? 'LIVE · 실탄!' : peekType === 'B' ? 'BLANK · 공포탄!' : '? · 미확인'}</b>
              </div>
            </div>
            <div class="bs-tube">
              <span class="bs-tube-label en">SHELLS LEFT · 남은 탄 ${B.shells.length}</span>
              <div class="bs-caps">${liveCaps}${blankCaps}</div>
            </div>
            <div class="bs-comp">이번 탄창 <b class="live">LIVE ${B.comp.live}</b> · <b class="blank">BLANK ${B.comp.blank}</b> · 남은 <b class="live">LIVE ${B.remaining.live}</b> / <b class="blank">BLANK ${B.remaining.blank}</b></div>
          </div>
        </div>

        <div class="bs-player-row bs-who-row ${B.turn === 'player' && B.phase !== 'gameOver' ? 'active' : ''}">
          <div class="bs-who">
            <span class="bs-avatar player en">YOU</span>
            <div class="bs-who-txt"><b class="en">${esc(state.nickname)}</b><small>YOU${B.sawed ? ' · SAW ×2' : ''}</small></div>
          </div>
          <div class="bs-hp" data-who="player">${hpCells('player')}</div>
          ${B.sawed ? `<span class="bs-sawbadge">${icon('saw', 13)} ×2 피해</span>` : ''}
        </div>

        <div class="bs-items">${ITEM_KEYS.map(itemBtn).join('')}</div>

        <div class="bs-actions">
          <button type="button" class="btn btn-crimson btn-lg bs-shoot bs-shoot-dealer" data-act="shoot" data-target="dealer" ${canShoot ? '' : 'disabled'}>
            <span class="en">SHOOT DEALER</span><small>딜러 쏘기</small>
          </button>
          <button type="button" class="btn btn-dark btn-lg bs-shoot bs-shoot-self" data-act="shoot" data-target="self" ${canShoot ? '' : 'disabled'}>
            <span class="en">SHOOT SELF</span><small>나 쏘기 · 공포탄이면 한 턴 더!</small>
          </button>
        </div>

        <div class="bs-log">${logs}</div>
        ${renderOverlay()}
      </div>
    </section>`;
  }

  // ---------------- EXIT ----------------

  async function onBack() {
    if (B.phase === 'setup' || B.phase === 'gameOver') {
      ctx.go('#/lobby');
      return;
    }
    const ok = await ctx.confirm({
      title: '듀얼 포기',
      html: `진행 중인 듀얼을 포기하면 판돈 <b>${fmt(ANTE)} CHIPS</b>를 돌려받지 못해요.<br>정말 로비로 나갈까요?`,
      confirmLabel: '포기하고 나가기',
      cancelLabel: '계속하기',
      danger: true,
    });
    if (!ok || !scope.alive) return;
    if (!B.settled) {
      B.settled = true;
      state.recordRound({ game: 'buckshot', net: -ANTE, note: '중도 포기 — 판돈 소멸', win: false });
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
      ctx.openRules('buckshot');
    } else if (act === 'set') {
      audio.click();
      const key = el.getAttribute('data-key');
      B.settings[key] = Number(el.getAttribute('data-v'));
      renderSetup();
    } else if (act === 'start') {
      audio.click();
      startGame();
    } else if (act === 'instant') {
      audio.click();
      B.settings.hp = 3;
      startGame();
    } else if (act === 'item') {
      useItem(el.getAttribute('data-item'));
    } else if (act === 'shoot') {
      const t = el.getAttribute('data-target');
      playerShoot(t === 'self' ? 'player' : 'dealer');
    } else if (act === 'rematch') {
      audio.click();
      if (state.chips >= ANTE) startGame();
      else renderSetup();
    } else if (act === 'lobby') {
      audio.click();
      ctx.go('#/lobby');
    }
  });

  // ---------------- BOOT ----------------

  if (query.instant === '1') {
    B.settings.hp = 3;
    startGame();
  } else {
    renderSetup();
  }

  return {
    name: 'buckshot',
    requestExit: onBack,
    destroy() {
      scope.destroy();
    },
    debug() {
      return {
        screen: 'buckshot',
        phase: B.phase,
        chips: state.chips,
        hp: Object.assign({}, B.hp),
        maxHp: B.maxHp,
        shells: B.shells.slice(),
        remaining: Object.assign({}, B.remaining),
        comp: Object.assign({}, B.comp),
        items: Object.assign({}, B.items),
        turn: B.turn,
        peeked: B.peeked,
        cuffed: B.cuffed,
        sawed: B.sawed,
        over: B.over ? Object.assign({}, B.over) : null,
      };
    },
  };
}
