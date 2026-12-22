// BLUFF CLUB — GAME 04: BUCKSHOT ROULETTE (벅샷 룰렛)
// Authentic 3-round escalating tactical shotgun duel vs Dealer AI (clean, minor-safe prop names):
//   R1: HP 2 · no items · simple loads (1L/2B → 2L/2B)
//   R2: HP 4 · 2 random items per reload · trickier loads
//   R3: HP 5 · 4 random items per reload · last 1–2 HP = BLACKOUT (wire cutoff: healing blocked)
//   Clear R3 → DOUBLE OR NOTHING: bank the pot or double it (endless sets).
// 8-item kit: 돋보기 · 음료 캔 · 수갑 · 쇠톱 · 충전팩 · 반전기 · 예언폰 · 스틸칩 (max 8 slots each side).

import { createScope, esc, fmt, signed, shuffle, randInt, pick } from '../core/util.js';
import { icon } from '../core/icons.js';
import { RULES } from '../core/ui.js';

const ITEMS = {
  magnifier: { name: '돋보기', en: 'MAGNIFIER', icon: 'magnifier', short: '이번 탄 확인' },
  drink: { name: '음료 캔', en: 'DRINK CAN', icon: 'can', short: '이번 탄 배출' },
  cuffs: { name: '수갑', en: 'CUFFS', icon: 'cuffs', short: '상대 턴 1회 스킵' },
  saw: { name: '쇠톱', en: 'HANDSAW', icon: 'saw', short: '데미지 ×2' },
  charge: { name: '충전팩', en: 'CHARGE PACK', icon: 'pulse', short: '+1 HP 회복' },
  invert: { name: '반전기', en: 'INVERTER', icon: 'swap', short: '이번 탄 실탄↔공탄' },
  phone: { name: '예언폰', en: 'ORACLE PHONE', icon: 'phone', short: '미래 탄 순서 예언' },
  steal: { name: '스틸칩', en: 'STEAL CHIP', icon: 'chip', short: '상대 도구 훔치기' },
};
const ITEM_KEYS = Object.keys(ITEMS);
const MAX_SLOTS = 8;
const ANTE = 250;

const ROUNDS = [
  {
    round: 1,
    hp: 2,
    items: 0,
    pool: [],
    loads: [[1, 2], [2, 1], [1, 3], [2, 2], [3, 1]],
    tag: 'ROUND 1 · WARM-UP',
    rule: 'HP 2 vs 2 · 도구 없음 · 회복 없는 순수 확률 웜업',
    loadsTxt: '1L/2B · 2L/1B · 1L/3B · 2L/2B · 3L/1B',
  },
  {
    round: 2,
    hp: 4,
    items: 2,
    pool: ['magnifier', 'drink', 'cuffs', 'saw', 'charge', 'invert', 'phone', 'steal'],
    loads: [[2, 2], [3, 2], [2, 3], [3, 3], [4, 2], [2, 4], [4, 1]],
    tag: 'ROUND 2 · TACTICAL',
    rule: 'HP 4 vs 4 · 재장전마다 도구 2개씩 (최대 8칸)',
    loadsTxt: '2L/2B · 3L/2B · 2L/3B · 3L/3B · 4L/2B · 2L/4B · 4L/1B',
  },
  {
    round: 3,
    hp: 5,
    items: 4,
    pool: ['magnifier', 'drink', 'cuffs', 'saw', 'charge', 'invert', 'phone', 'steal'],
    loads: [[3, 2], [3, 3], [4, 2], [4, 3], [3, 4], [4, 4], [5, 2], [5, 3], [3, 5]],
    tag: 'ROUND 3 · FINAL',
    rule: 'HP 5 vs 5 · 재장전마다 도구 4개 · HP 1~2칸 블랙아웃(회복 불가)',
    loadsTxt: '3L/2B · 3L/3B · 4L/2B · 4L/3B · 3L/4B · 4L/4B · 5L/2B · 5L/3B · 3L/5B',
  },
];

const DEALER_TAUNTS = {
  hitPlayer: ['간이 꾨 큰데?', '어우, 아프겠다!', '이번엔 못 피해!'],
  hitDealer: ['크윽… 제법인데?', '어우, 살았다…', '한 번 더 기회를 줬네'],
  blankSelf: ['생각보다 운이 좋네', '뭐, 한 판 더 돌려주지'],
  item: ['이 도구… 쓸모가 있긴 하네', '도구는 제대로 써야지'],
  blackout: ['블랙아웃… 이제 끝을 보자!'],
  roundClear: ['여기까지인가… 다음은 다르다'],
};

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

function zeroItems() {
  return { magnifier: 0, drink: 0, cuffs: 0, saw: 0, charge: 0, invert: 0, phone: 0, steal: 0 };
}
function totalItems(inv) {
  return ITEM_KEYS.reduce((a, k) => a + (inv[k] || 0), 0);
}
function shellName(s) {
  return s === 'L' ? 'LIVE(실탄)' : 'BLANK(공포탄)';
}

// Unbiased Fisher–Yates using crypto.getRandomValues when available.
function randBelow(n) {
  if (n <= 1) return 0;
  try {
    if (globalThis.crypto && typeof crypto.getRandomValues === 'function') {
      const limit = Math.floor(0x100000000 / n) * n;
      const buf = new Uint32Array(1);
      let x;
      do {
        crypto.getRandomValues(buf);
        x = buf[0];
      } while (x >= limit);
      return x % n;
    }
  } catch (_) {}
  return Math.floor(Math.random() * n);
}

function secureShuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = randBelow(i + 1);
    const t = a[i];
    a[i] = a[j];
    a[j] = t;
  }
  return a;
}

export function mountBuckshot(root, ctx, query = {}) {
  const { state, audio, fx } = ctx;
  const scope = createScope();

  const B = {
    phase: 'setup', // setup | intro | reload | draw | player | dealer | anim | intermission | double | gameOver
    ante: ANTE,
    round: 1,
    setIndex: 0,
    maxHp: 2,
    hp: { player: 2, dealer: 2 },
    pot: ANTE * 2,
    shells: [],
    comp: { live: 0, blank: 0 },
    remaining: { live: 0, blank: 0 },
    peeked: null, // player knows current shell
    dpeek: null, // dealer knows current shell (private)
    prediction: null, // { idx, type } player's phone prediction (1-based)
    dpredict: null, // dealer's phone prediction
    cuffed: false, // dealer's next turn skipped (player used cuffs)
    playerCuffed: false, // player's next turn skipped (dealer used cuffs)
    sawed: false,
    dsawed: false,
    items: zeroItems(),
    ditems: zeroItems(),
    blackout: { player: false, dealer: false }, // R3 last 1–2 HP → healing blocked
    turn: 'player',
    busy: false,
    dealerThink: false,
    log: [],
    lastEvent: null,
    evSeq: 0,
    aim: null,
    tension: false,
    settled: false,
    over: null,
    reloadNo: 0,
    roundReloadIdx: 0,
    lastLoadKey: '',
    // animation / fx state
    loading: null, // { live, blank } during shell-load drama
    drawQueue: [],
    drawShown: 0,
    drawActive: false,
    lastDraw: null, // { who, key, seq }
    flash: null, // { who, key } item-use highlight
    hitPulse: null, // { who, dmg, saw }
    healPulse: null, // { who }
    intro: null, // { round, cfg }
    intermission: null, // { cleared, next, setIndex }
    liveFlash: null,
    taunt: null,
  };

  const otherOf = (w) => (w === 'player' ? 'dealer' : 'player');
  const whoEn = (w) => (w === 'player' ? 'YOU' : 'DEALER');
  const whoKr = (w) => (w === 'player' ? '나' : '딜러');
  const invOf = (w) => (w === 'player' ? B.items : B.ditems);
  const odds = () => {
    const live = B.remaining.live;
    const blank = B.remaining.blank;
    const total = live + blank;
    return { live, blank, total, p: total ? live / total : 0 };
  };

  function say(text) {
    if (text) B.taunt = text;
  }

  function gbarHTML() {
    return `<div class="gbar">
      <button class="btn btn-ghost btn-sm gbar-back" type="button" data-act="back">${icon('arrowLeft', 14)} <span>LOBBY</span></button>
      <div class="gbar-title"><span class="en">BUCKSHOT ROULETTE</span><small>벅샷 룰렛 · 3라운드</small></div>
      <span class="gbar-chips">${icon('coin', 13)} <b class="tabular">${fmt(state.chips)}</b></span>
      <button class="icon-btn gbar-help" type="button" data-act="help" aria-label="게임 방법">${icon('help', 18)}</button>
    </div>`;
  }

  // ---------------- SETUP ----------------

  function renderSetup() {
    B.phase = 'setup';
    const poor = state.chips < ANTE;
    root.innerHTML = `
    <section class="game bs">
      ${gbarHTML()}
      <div class="setup-wrap felt">
        <div class="setup-card bs-setup">
          <div class="setup-kicker">GAME SETUP · 게임 설정</div>
          <h2 class="setup-title en">BUCKSHOT <em>ROULETTE</em></h2>
          <p class="setup-desc">3개 라운드 에스컬레이션 대결! 탄창 구성은 공개, 순서는 무작위. <b>공포탄으로 나를 쏘면 추가 턴</b> — 도구 8종을 털어 딜러를 무너뜨리고 <b>더블 오어 낫싱</b>으로 상금을 키우세요.</p>
          <div class="bs-round-preview">
            ${ROUNDS.map((r) => `<div class="bs-rp r${r.round}">
              <b class="en">${r.tag}</b>
              <span>${esc(r.rule)}</span>
              <small>탄창 ${esc(r.loadsTxt)}</small>
            </div>`).join('')}
          </div>
          <div class="bs-setup-items">
            ${ITEM_KEYS.map((k) => `<span class="bs-setup-item">${icon(ITEMS[k].icon, 16)}<b>${ITEMS[k].name}</b><small>${ITEMS[k].short}</small></span>`).join('')}
          </div>
          <div class="setup-foot">
            <span class="setup-pot">시작 상금 <b class="tabular">${fmt(ANTE * 2)}</b> CHIPS <small>(내 판돈 ${fmt(ANTE)} · 더블 오어 낫싱 ×2)</small></span>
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

  // ---------------- GAME START / ROUND FLOW ----------------

  function startGame() {
    if (state.chips < ANTE) {
      renderSetup();
      return;
    }
    state.take(ANTE);
    B.setIndex = 0;
    B.pot = ANTE * 2;
    B.settled = false;
    B.over = null;
    B.log = [];
    B.lastEvent = null;
    B.evSeq = 0;
    B.aim = null;
    B.tension = false;
    B.busy = false;
    B.dealerThink = false;
    B.reloadNo = 0;
    B.flash = null;
    B.hitPulse = null;
    B.healPulse = null;
    B.drawQueue = [];
    B.drawActive = false;
    B.loading = null;
    B.intermission = null;
    B.intro = null;
    B.taunt = null;
    B.phase = 'intro';
    startRound(1);
  }

  async function startRound(n) {
    const cfg = ROUNDS[Math.max(0, Math.min(2, n - 1))];
    B.round = n;
    B.maxHp = cfg.hp;
    B.hp = { player: cfg.hp, dealer: cfg.hp };
    B.items = zeroItems();
    B.ditems = zeroItems();
    B.blackout = { player: false, dealer: false };
    B.cuffed = false;
    B.playerCuffed = false;
    B.sawed = false;
    B.dsawed = false;
    B.peeked = null;
    B.dpeek = null;
    B.prediction = null;
    B.dpredict = null;
    B.roundReloadIdx = 0;
    B.lastLoadKey = '';
    B.busy = true;
    B.aim = null;
    B.tension = false;
    B.dealerThink = false;
    B.taunt = null;
    B.intro = { round: n, cfg };
    B.phase = 'intro';
    renderArena();
    audio.cupSlam();
    if (n === 3) fx.flash('red');
    if (!(await scope.wait(n === 1 ? 900 : 1150))) return;
    B.intro = null;
    const ok = await runReload(true);
    if (ok) beginTurn('player');
  }

  function nextLoadForRound() {
    const cfg = ROUNDS[B.round - 1];
    // Wide pool per round; never repeat the exact same (live, blank) pair back-to-back.
    const varied = cfg.loads.filter((l) => l.join(',') !== B.lastLoadKey);
    const src = varied.length ? varied : cfg.loads;
    const load = src[randBelow(src.length)];
    B.roundReloadIdx += 1;
    B.lastLoadKey = load.join(',');
    return load;
  }

  async function runReload(firstOfRound = false) {
    B.phase = 'reload';
    B.busy = true;
    B.peeked = null;
    B.dpeek = null;
    B.prediction = null;
    B.dpredict = null;
    B.sawed = false;
    B.dsawed = false;
    B.cuffed = false;
    B.playerCuffed = false;
    B.dealerThink = false;
    B.aim = null;
    B.tension = false;
    B.flash = null;
    B.drawActive = false;
    const [live, blank] = nextLoadForRound();
    B.comp = { live, blank };
    B.shells = secureShuffle([...Array(live).fill('L'), ...Array(blank).fill('B')]);
    B.remaining = { live, blank };
    B.reloadNo += 1;
    B.log.unshift(`탄창 장전: LIVE ${live} · BLANK ${blank} (ROUND ${B.round})`);

    // 1) Shell-load drama: live/blank shells visibly load & flash before being shuffled hidden.
    B.loading = { live, blank };
    renderArena();
    audio.cardDeal();
    audio.shellClick();
    if (!(await scope.wait(260 + (live + blank) * 75))) return false;
    B.loading = null;
    renderArena();
    if (!(await scope.wait(160))) return false;

    // 2) Item box draw sequence (R2/R3): one-by-one pop out of the glowing supply crate.
    const cfg = ROUNDS[B.round - 1];
    if (cfg.items > 0) {
      const queue = [];
      const sim = { player: Object.assign({}, B.items), dealer: Object.assign({}, B.ditems) };
      for (let i = 0; i < cfg.items; i++) {
        for (const side of ['player', 'dealer']) {
          if (totalItems(sim[side]) >= MAX_SLOTS) continue;
          const key = pick(cfg.pool);
          sim[side][key] += 1;
          queue.push({ who: side, key });
        }
      }
      if (queue.length) {
        B.phase = 'draw';
        B.drawQueue = queue;
        B.drawShown = 0;
        B.drawActive = true;
        B.lastDraw = null;
        renderArena();
        audio.thump();
        if (!(await scope.wait(230))) return false;
        for (let i = 0; i < queue.length; i++) {
          const it = queue[i];
          if (it.who === 'player') B.items[it.key] += 1;
          else B.ditems[it.key] += 1;
          B.drawShown = i + 1;
          B.lastDraw = { who: it.who, key: it.key, seq: ++B.evSeq };
          renderArena();
          audio.chip();
          audio.cardFlip();
          fx.float(`${it.who === 'player' ? 'YOU' : 'DEALER'} +${ITEMS[it.key].name}`, fx.w / 2, fx.h * 0.42, { color: it.who === 'player' ? '#ffe1a1' : '#ffb38a', size: 20 });
          if (!(await scope.wait(200))) return false;
        }
        B.drawActive = false;
        B.lastDraw = null;
        B.log.unshift(`아이템 상자 지급: ${queue.map((q) => `${q.who === 'player' ? '나' : '딜러'} ${ITEMS[q.key].name}`).join(' · ')}`);
        renderArena();
        if (!(await scope.wait(160))) return false;
      }
    }
    B.busy = false;
    return true;
  }

  function beginTurn(who) {
    if (!scope.alive || ['gameOver', 'intermission', 'double', 'intro', 'setup'].includes(B.phase)) return;
    if (B.hp.player <= 0 || B.hp.dealer <= 0) return;
    B.turn = who;
    B.busy = false;
    B.aim = null;
    B.tension = false;
    if (who === 'player') {
      if (B.playerCuffed) {
        B.playerCuffed = false;
        B.log.unshift('수갑! 내 턴을 건너뜁니다.');
        B.lastEvent = { kind: 'skip', seq: ++B.evSeq, who: 'player' };
        B.phase = 'anim';
        renderArena();
        fx.float('내 턴 스킵 — 수갑!', fx.w / 2, fx.h * 0.3, { color: '#9cccff', size: 24 });
        audio.skip();
        scope.wait(760).then((ok) => {
          if (ok && B.phase === 'anim') beginTurn('dealer');
        });
        return;
      }
      B.phase = 'player';
      B.dealerThink = false;
      renderArena();
      audio.tick();
    } else {
      if (B.cuffed) {
        B.cuffed = false;
        B.log.unshift('수갑! 딜러의 턴을 건너뜁니다.');
        B.lastEvent = { kind: 'skip', seq: ++B.evSeq, who: 'dealer' };
        B.phase = 'anim';
        renderArena();
        fx.float('DEALER TURN SKIPPED!', fx.w / 2, fx.h * 0.3, { color: '#ffe1a1', size: 24 });
        audio.skip();
        scope.wait(760).then((ok) => {
          if (ok && B.phase === 'anim') beginTurn('player');
        });
        return;
      }
      B.phase = 'dealer';
      B.dealerThink = true;
      renderArena();
      scheduleDealer();
    }
  }

  function checkBlackout(who) {
    if (B.round !== 3) return;
    if (B.hp[who] > 0 && B.hp[who] <= 2 && !B.blackout[who]) {
      B.blackout[who] = true;
      B.log.unshift(`블랙아웃! ${whoKr(who)} HP ${B.hp[who]} — 와이어 컷오프로 충전팩 회복 불가!`);
      fx.float(`BLACKOUT · ${whoEn(who)} 와이어 컷오프`, fx.w / 2, fx.h * 0.26, { color: '#ff7b7f', size: 24 });
      audio.thump();
      if (who === 'dealer') say(pick(DEALER_TAUNTS.blackout));
    }
  }

  // ---------------- ITEM EFFECTS (shared by player, dealer & steal) ----------------

  function afterShellShift() {
    // advance phone predictions when the front shell is removed
    if (B.prediction) {
      B.prediction.idx -= 1;
      if (B.prediction.idx <= 0) B.prediction = null;
      else if (B.prediction.idx === 1) {
        B.peeked = B.prediction.type;
        B.prediction = null;
      }
    }
    if (B.dpredict) {
      B.dpredict.idx -= 1;
      if (B.dpredict.idx <= 0) B.dpredict = null;
      else if (B.dpredict.idx === 1) {
        B.dpeek = B.dpredict.type;
        B.dpredict = null;
      }
    }
  }

  async function applyItemEffect(who, key, opts = {}) {
    const inv = invOf(who);
    if (inv[key] > 0) inv[key] -= 1;
    const label = who === 'player' ? '' : '딜러가 ';
    const isP = who === 'player';
    B.flash = { who, key, seq: ++B.evSeq };

    if (key === 'magnifier') {
      if (isP) {
        B.peeked = B.shells[0];
        B.log.unshift(`돋보기: 다음 탄은 ${shellName(B.peeked)}!`);
        fx.float(`PEEK · ${shellName(B.peeked)}`, fx.w / 2, fx.h * 0.36, { color: '#ffe1a1', size: 22 });
      } else {
        B.dpeek = B.shells[0];
        B.log.unshift('딜러가 돋보기를 사용했습니다.');
      }
      audio.peek();
      renderArena();
      if (!(await scope.wait(520))) return { ejectedLast: false };
    } else if (key === 'drink') {
      const ej = B.shells.shift();
      B.remaining[ej === 'L' ? 'live' : 'blank'] -= 1;
      B.peeked = null;
      B.dpeek = null;
      afterShellShift();
      B.log.unshift(isP ? `음료 캔: ${shellName(ej)} 1발을 배출했습니다!` : '딜러가 음료 캔으로 탄 1발을 배출했습니다.');
      B.lastEvent = { kind: 'eject', seq: ++B.evSeq, shell: ej };
      audio.beer();
      renderArena();
      fx.float(ej === 'L' ? 'EJECT · LIVE' : 'EJECT · BLANK', fx.w / 2, fx.h * 0.45, { color: ej === 'L' ? '#ff7b7f' : '#7cc0ff', size: 22 });
      if (!(await scope.wait(480))) return { ejectedLast: false };
      clearFlash();
      return { ejectedLast: B.shells.length === 0 };
    } else if (key === 'cuffs') {
      if (isP) {
        B.cuffed = true;
        B.log.unshift('수갑: 딜러의 다음 턴을 건너뜁니다!');
        fx.float('CUFFED!', fx.w / 2, fx.h * 0.28, { color: '#9cccff', size: 24 });
      } else {
        B.playerCuffed = true;
        B.log.unshift('딜러가 수갑을 사용했습니다 — 내 다음 턴을 건너뜁니다!');
        fx.float('YOU CUFFED!', fx.w / 2, fx.h * 0.28, { color: '#9cccff', size: 24 });
      }
      audio.cuff();
      renderArena();
      if (!(await scope.wait(520))) return { ejectedLast: false };
    } else if (key === 'saw') {
      if (isP) {
        B.sawed = true;
        B.log.unshift('쇠톱: 다음 발사 피해가 2배!');
        fx.float('SAW ×2 DAMAGE', fx.w / 2, fx.h * 0.6, { color: '#ff9b54', size: 24 });
      } else {
        B.dsawed = true;
        B.log.unshift('딜러가 쇠톱을 사용했습니다 — 다음 발사 피해 2배!');
        fx.float('DEALER SAW ×2', fx.w / 2, fx.h * 0.6, { color: '#ff9b54', size: 24 });
      }
      audio.saw();
      renderArena();
      if (!(await scope.wait(500))) return { ejectedLast: false };
    } else if (key === 'charge') {
      const before = B.hp[who];
      B.hp[who] = Math.min(B.maxHp, B.hp[who] + 1);
      B.healPulse = { who, seq: ++B.evSeq };
      B.log.unshift(isP ? `충전팩: HP +1 회복 (${B.hp[who]}/${B.maxHp})` : `딜러가 충전팩으로 HP +1 회복 (${B.hp.dealer}/${B.maxHp})`);
      audio.matchPing();
      renderArena();
      const row = root.querySelector(`.bs-who-row[data-who="${who}"]`);
      const c = row ? fx.centerOf(row) : { x: fx.w / 2, y: fx.h / 2 };
      fx.burst(c.x, c.y, { count: 20, colors: ['#2ed689', '#8ff5c4', '#ffffff'], speed: [1.5, 5], gravity: 0.08 });
      fx.float(`+${B.hp[who] - before} HP`, c.x, c.y - 8, { color: '#8ff5c4', size: 28 });
      if (!(await scope.wait(580))) return { ejectedLast: false };
      B.healPulse = null;
    } else if (key === 'invert') {
      if (B.shells.length) {
        const old = B.shells[0];
        const neu = old === 'L' ? 'B' : 'L';
        B.shells[0] = neu;
        if (old === 'L') { B.remaining.live -= 1; B.remaining.blank += 1; }
        else { B.remaining.blank -= 1; B.remaining.live += 1; }
        if (B.peeked) B.peeked = B.peeked === 'L' ? 'B' : 'L';
        if (B.dpeek) B.dpeek = B.dpeek === 'L' ? 'B' : 'L';
        if (B.prediction && B.prediction.idx === 1) B.prediction.type = B.prediction.type === 'L' ? 'B' : 'L';
        if (B.dpredict && B.dpredict.idx === 1) B.dpredict.type = B.dpredict.type === 'L' ? 'B' : 'L';
        B.log.unshift(isP ? `반전기: 이번 탄이 ${shellName(neu)}(으)로 반전!` : '딜러가 반전기를 사용했습니다 — 탄 종류가 뒤바뀌었습니다.');
        fx.float('INVERT · LIVE ↔ BLANK', fx.w / 2, fx.h * 0.4, { color: isP ? '#ffe1a1' : '#ffb38a', size: 24 });
      }
      audio.cardFlip();
      renderArena();
      if (!(await scope.wait(560))) return { ejectedLast: false };
    } else if (key === 'phone') {
      const len = B.shells.length;
      const idx = len > 1 ? 1 + randInt(len - 1) : 1; // future shell (1-based)
      const type = B.shells[idx - 1];
      if (isP) {
        B.prediction = { idx, type };
        B.log.unshift(`예언폰: ${idx}번째 탄은 ${shellName(type)}!`);
        fx.float(`예언 · ${idx}번째 = ${type === 'L' ? 'LIVE' : 'BLANK'}`, fx.w / 2, fx.h * 0.36, { color: '#ffe1a1', size: 24 });
      } else {
        B.dpredict = { idx, type };
        B.log.unshift('딜러가 예언폰을 사용했습니다.');
      }
      audio.spin();
      renderArena();
      if (!(await scope.wait(620))) return { ejectedLast: false };
    } else if (key === 'steal') {
      // handled by caller (pick victim item); here just log
      renderArena();
      await scope.wait(200);
    }
    clearFlash();
    return { ejectedLast: false };
  }

  function clearFlash() {
    B.flash = null;
    renderArena();
  }

  function stealableKeys(inv) {
    return ITEM_KEYS.filter((k) => k !== 'steal' && inv[k] > 0);
  }

  async function useSteal(who) {
    const victim = otherOf(who);
    const vinv = invOf(victim);
    const inv = invOf(who);
    if (inv.steal <= 0) return false;
    const keys = stealableKeys(vinv);
    if (!keys.length) return false;
    const stolen = pick(keys);
    inv.steal -= 1;
    vinv[stolen] -= 1;
    B.log.unshift(`${who === 'player' ? '스틸칩' : '딜러 스틸칩'}: ${victim === 'player' ? '내' : '딜러'} ${ITEMS[stolen].name}을(를) 훔쳐 즉시 사용!`);
    fx.float(`STEAL · ${ITEMS[stolen].name}`, fx.w / 2, fx.h * 0.34, { color: '#ffe1a1', size: 26 });
    audio.chipCascade();
    renderArena();
    if (!(await scope.wait(360))) return false;
    const res = await applyItemEffect(who, stolen, { stolen: true });
    return res;
  }

  // ---------------- PLAYER ACTIONS ----------------

  function canUseItem(key) {
    if (B.phase !== 'player' || B.busy || B.shells.length === 0) return false;
    if (B.items[key] <= 0) return false;
    if (key === 'magnifier' && B.peeked) return false;
    if (key === 'cuffs' && B.cuffed) return false;
    if (key === 'saw' && B.sawed) return false;
    if (key === 'charge') {
      if (B.hp.player >= B.maxHp) return false;
      if (B.blackout.player) return false;
    }
    if (key === 'steal' && stealableKeys(B.ditems).length === 0) return false;
    return true;
  }

  function itemDisableReason(key) {
    if (B.items[key] <= 0) return '보유 도구 없음';
    if (key === 'magnifier' && B.peeked) return '이미 이번 탄을 확인함';
    if (key === 'cuffs' && B.cuffed) return '딜러가 이미 수갑에 묶임';
    if (key === 'saw' && B.sawed) return '이미 쇠톱 장착됨';
    if (key === 'charge') {
      if (B.blackout.player) return '블랙아웃 · 와이어 컷오프로 회복 불가';
      if (B.hp.player >= B.maxHp) return 'HP가 이미 가득 참';
    }
    if (key === 'steal' && stealableKeys(B.ditems).length === 0) return '훔칠 상대 도구 없음';
    return '';
  }

  async function usePlayerItem(key) {
    if (!canUseItem(key)) return;
    audio.click();
    if (key === 'steal') {
      B.busy = true;
      const res = await useSteal('player');
      B.busy = false;
      if (!scope.alive) return;
      if (res && res.ejectedLast && B.hp.player > 0 && B.hp.dealer > 0) {
        const ok = await runReload(false);
        if (ok) beginTurn('player');
      } else renderArena();
      return;
    }
    B.busy = true;
    const res = await applyItemEffect('player', key);
    B.busy = false;
    if (!scope.alive) return;
    if (res && res.ejectedLast && B.hp.player > 0 && B.hp.dealer > 0) {
      const ok = await runReload(false);
      if (ok) beginTurn('player');
    } else renderArena();
  }

  function playerShoot(target) {
    if (B.phase !== 'player' || B.busy || B.shells.length === 0) return;
    resolveShot('player', target);
  }

  // ---------------- DEALER AI ----------------

  async function scheduleDealer() {
    if (!(await scope.wait(700 + randInt(260)))) return;
    if (B.phase !== 'dealer' || !B.dealerThink) return;
    B.dealerThink = false;
    dealerStep();
  }

  async function dealerStep() {
    if (!scope.alive || B.phase !== 'dealer' || B.hp.player <= 0 || B.hp.dealer <= 0) return;
    const o = odds();
    const d = B.ditems;
    const known = B.dpeek;
    const canHeal = d.charge > 0 && B.hp.dealer < B.maxHp && !(B.round === 3 && B.hp.dealer <= 2);
    // 1) Heal first when hurt and not blocked by R3 blackout
    if (canHeal) return dealerUseItem('charge');
    // 2) Magnifier when unknown & both shell types remain
    if (d.magnifier > 0 && !known && o.live > 0 && o.blank > 0) return dealerUseItem('magnifier');
    // 3) Steal when player has juicy items (heal/peek/saw/cuffs/drink/invert/phone)
    if (d.steal > 0 && stealableKeys(B.items).length > 0 && (B.hp.dealer < B.maxHp || Math.random() < 0.75)) return dealerUseItem('steal');
    // 4) Saw when about to shoot a known/certain LIVE at player
    if (d.saw > 0 && !B.dsawed && (known === 'L' || (!known && o.total > 0 && o.live === o.total))) return dealerUseItem('saw');
    // 5) Cuffs before taking a shot (skip player's next turn)
    if (d.cuffs > 0 && !B.playerCuffed && B.hp.player > 0) return dealerUseItem('cuffs');
    // 6) Drink when known BLANK to eject it and shift odds (keeps turn)
    if (d.drink > 0 && known === 'B') return dealerUseItem('drink');
    // 7) Invert when known BLANK (turn it into LIVE for the player? no — invert current: if blank→live dealer shoots player; if live→blank dealer shoots self for extra turn? Smart: known B → invert → L → shoot player!)
    if (d.invert > 0 && known === 'B') return dealerUseItem('invert');
    // 8) Ora
    // cle phone when unknown & future shells exist
    if (d.phone > 0 && !known && o.total > 1 && !B.dpredict) return dealerUseItem('phone');

    // Decide target
    let target;
    const p = o.p;
    if (known === 'L') target = 'player';
    else if (known === 'B') target = 'dealer';
    else if (o.live === 0) target = 'dealer';
    else if (o.blank === 0) target = 'player';
    else {
      target = p >= 0.5 ? 'player' : 'dealer';
      if (B.hp.player === 1 && p >= 0.34) target = 'player';
      if (Math.random() < 0.06) target = target === 'player' ? 'dealer' : 'player';
    }
    resolveShot('dealer', target);
  }

  async function dealerUseItem(key) {
    if (B.phase !== 'dealer') return;
    if (B.ditems[key] <= 0) return;
    audio.click();
    if (Math.random() < 0.5) say(pick(DEALER_TAUNTS.item));
    if (key === 'steal') {
      const res = await useSteal('dealer');
      if (!scope.alive || B.phase !== 'dealer') return;
      if (res && res.ejectedLast && B.hp.player > 0 && B.hp.dealer > 0) {
        const ok = await runReload(false);
        if (!ok || B.phase !== 'dealer') {
          if (ok) beginTurn('dealer');
          return;
        }
      }
      if (B.phase !== 'dealer') return;
      B.dealerThink = true;
      renderArena();
      scheduleDealer();
      return;
    }
    const res = await applyItemEffect('dealer', key);
    if (!scope.alive) return;
    if (res && res.ejectedLast && B.hp.player > 0 && B.hp.dealer > 0) {
      const ok = await runReload(false);
      if (!ok) return;
      B.phase = 'dealer';
      B.dealerThink = true;
      renderArena();
      scheduleDealer();
      return;
    }
    if (B.phase !== 'dealer' || B.hp.player <= 0 || B.hp.dealer <= 0) return;
    B.dealerThink = true;
    renderArena();
    scheduleDealer();
  }

  // ---------------- SHOT RESOLUTION ----------------

  async function resolveShot(shooter, target) {
    if (B.phase === 'anim' || B.phase === 'gameOver' || B.shells.length === 0) return;
    B.busy = true;
    B.dealerThink = false;
    B.aim = target;
    B.phase = 'anim';
    B.tension = true;
    renderArena();
    audio.tick();
    audio.thump();
    if (!(await scope.wait(250))) return;
    audio.tick();
    if (!(await scope.wait(340))) return;
    B.tension = false;

    const shell = B.shells.shift();
    B.remaining[shell === 'L' ? 'live' : 'blank'] -= 1;
    const dmg = (shooter === 'player' ? B.sawed : B.dsawed) ? 2 : 1;
    if (shooter === 'player') B.sawed = false;
    else B.dsawed = false;
    B.peeked = null;
    B.dpeek = null;
    afterShellShift();

    if (shell === 'L') {
      B.hp[target] = Math.max(0, B.hp[target] - dmg);
      B.hitPulse = { who: target, dmg, saw: dmg >= 2, seq: ++B.evSeq };
      B.lastEvent = { kind: 'live', seq: ++B.evSeq, shooter, target, dmg };
      if (target === 'player') say(pick(DEALER_TAUNTS.hitPlayer));
      else say(pick(DEALER_TAUNTS.hitDealer));
      B.log.unshift(`${whoEn(shooter)} → ${whoEn(target)}: LIVE! ${dmg} 피해`);
      const row = root.querySelector(`.bs-who-row[data-who="${target}"]`);
      const c = row ? fx.centerOf(row) : { x: fx.w / 2, y: fx.h / 2 };

      // HP-loss impact FX
      audio.boom();
      if (target === 'player') {
        fx.flash('crimson-edge');
      } else {
        fx.flash('gold');
      }
      fx.shake('lg');
      if (dmg >= 2) {
        fx.flash('white');
        setTimeout(() => {
          try { if (scope.alive) fx.shake('lg'); } catch (_) {}
        }, 150);
      }
      fx.hitstop(dmg >= 2 ? 110 : 80);
      fx.burst(c.x, c.y, {
        count: dmg >= 2 ? 42 : 28,
        colors: target === 'player' ? ['#e5484d', '#ff7b7f', '#ffffff'] : ['#ff7b7f', '#f2c46d', '#ffe1a1', '#ffffff'],
        speed: [2, dmg >= 2 ? 12 : 9],
        gravity: 0.25,
      });
      fx.float(`-${dmg}${dmg >= 2 ? '!' : ''}`, c.x, c.y - 12, { color: target === 'player' ? '#ff7b7f' : '#ffd27a', size: dmg >= 2 ? 40 : 32 });
      fx.shatter((root.querySelector('.bs-gun') || {}).getBoundingClientRect ? root.querySelector('.bs-gun').getBoundingClientRect() : null, ['#f2c46d', '#ffe1a1', '#e5484d']);
      renderArena();
      if (!(await scope.wait(820))) return;
      B.hitPulse = null;
      if (B.hp[target] <= 0) {
        if (target === 'dealer') onDealerDown();
        else endGameLose();
        return;
      }
      checkBlackout(target);
      renderArena();
      if (!(await scope.wait(240))) return;
      await afterShot(shooter, target, shell);
    } else {
      B.lastEvent = { kind: 'blank', seq: ++B.evSeq, shooter, target };
      B.log.unshift(`${whoEn(shooter)} → ${whoEn(target)}: BLANK! 철컥`);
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
        if (shooter === 'dealer') say(pick(DEALER_TAUNTS.blankSelf));
      }
      renderArena();
      if (!(await scope.wait(520))) return;
      await afterShot(shooter, target, shell);
    }
  }

  async function afterShot(shooter, target, shell) {
    if (!scope.alive || ['gameOver', 'intermission', 'double', 'intro'].includes(B.phase)) return;
    let nextTurn = target === shooter && shell === 'B' ? shooter : otherOf(shooter);

    if (B.shells.length === 0) {
      const ok = await runReload(false);
      if (!ok) return;
      if (['gameOver', 'intermission', 'double', 'intro'].includes(B.phase)) return;
    }

    if (nextTurn === 'dealer' && B.cuffed) {
      B.cuffed = false;
      B.log.unshift('수갑! 딜러의 턴을 건너뜁니다.');
      B.lastEvent = { kind: 'skip', seq: ++B.evSeq, who: 'dealer' };
      audio.skip();
      B.phase = 'anim';
      B.turn = 'dealer';
      renderArena();
      fx.float('DEALER TURN SKIPPED!', fx.w / 2, fx.h * 0.3, { color: '#ffe1a1', size: 24 });
      if (!(await scope.wait(720))) return;
      nextTurn = 'player';
    } else if (nextTurn === 'player' && B.playerCuffed) {
      B.playerCuffed = false;
      B.log.unshift('수갑! 내 턴을 건너뜁니다.');
      B.lastEvent = { kind: 'skip', seq: ++B.evSeq, who: 'player' };
      audio.skip();
      B.phase = 'anim';
      B.turn = 'player';
      renderArena();
      fx.float('내 턴 스킵 — 수갑!', fx.w / 2, fx.h * 0.3, { color: '#9cccff', size: 24 });
      if (!(await scope.wait(720))) return;
      nextTurn = 'dealer';
    }
    beginTurn(nextTurn);
  }

  // ---------------- ROUND / SET END ----------------

  function onDealerDown() {
    B.busy = false;
    B.aim = null;
    B.tension = false;
    if (B.round < 3) {
      // dramatic automatic intermission
      B.phase = 'intermission';
      B.intermission = { cleared: B.round, next: B.round + 1, setIndex: B.setIndex };
      say(pick(DEALER_TAUNTS.roundClear));
      renderArena();
      audio.cashout();
      fx.flash('gold');
      fx.confetti(['#f2c46d', '#ffe1a1', '#ffffff']);
      scope.wait(1750).then((ok) => {
        if (!ok || !scope.alive || B.phase !== 'intermission') return;
        B.intermission = null;
        startRound(B.round + 1);
      });
    } else {
      // Cleared Round 3 → DOUBLE OR NOTHING
      B.phase = 'double';
      renderArena();
      audio.win();
      fx.confetti(['#f2c46d', '#ffe1a1', '#e5484d', '#2ed689', '#ffffff']);
      fx.coinsFrom(fx.w / 2, fx.h * 0.55, '#chipPill', 12);
      fx.shake('sm');
    }
  }

  function bankPot() {
    if (B.settled) return;
    B.settled = true;
    B.phase = 'gameOver';
    B.busy = false;
    B.over = null;
    const pot = B.pot;
    const net = pot - ANTE;
    state.payout(pot);
    state.recordRound({
      game: 'buckshot',
      net,
      note: `ROUND 3 클리어! 상금 ${fmt(pot)} CHIPS 정산 (SET ${B.setIndex + 1})`,
      win: true,
    });
    audio.win();
    fx.confetti(['#f2c46d', '#ffe1a1', '#6fb1ff', '#ffffff']);
    fx.coinsFrom(fx.w / 2, fx.h / 2, '#chipPill', 18);
    fx.shake('sm');
    B.over = { win: true, payout: pot, net, ante: ANTE, pot, sets: B.setIndex + 1, banked: true, rounds: 3 };
    renderArena();
  }

  function doubleDown() {
    if (B.phase !== 'double') return;
    audio.cashout();
    B.pot = B.pot * 2;
    B.setIndex += 1;
    B.log.unshift(`DOUBLE OR NOTHING! 상금 ×2 → ${fmt(B.pot)} CHIPS (SET ${B.setIndex + 1})`);
    fx.flash('gold');
    fx.float(`2× → ${fmt(B.pot)} CHIPS`, fx.w / 2, fx.h * 0.34, { color: '#ffe1a1', size: 32 });
    renderArena();
    startRound(1);
  }

  function endGameLose() {
    if (B.settled) return;
    B.settled = true;
    B.phase = 'gameOver';
    B.busy = false;
    B.dealerThink = false;
    B.aim = null;
    B.tension = false;
    B.hitPulse = null;
    const net = -ANTE;
    state.recordRound({
      game: 'buckshot',
      net,
      note: B.setIndex > 0 ? `더블 오어 낫싱 실패 — 상금 ${fmt(B.pot)} 소멸` : '딜러에게 격파당함',
      win: false,
    });
    audio.lose();
    fx.flash('crimson-edge');
    fx.shake('lg');
    B.over = { win: false, payout: 0, net, ante: ANTE, pot: B.pot, sets: B.setIndex, banked: false, rounds: B.round - 1 };
    renderArena();
  }

  // ---------------- RENDER HELPERS ----------------

  function hintText() {
    if (B.phase === 'intro' && B.intro) return `ROUND ${B.intro.round} 시작 — ${B.intro.cfg.rule}`;
    if (B.phase === 'reload') return B.loading ? '탄창에 탄을 장전하는 중…' : '재장전 중… 탄창 구성을 확인하세요!';
    if (B.phase === 'draw') return '아이템 상자를 여는 중… 새 도구가 하나씩 도착합니다!';
    if (B.phase === 'player') return B.tension ? '조준… 방아쇠를 당긴다!' : '딜러를 쏘거나 나를 쏘세요. 공포탄으로 나를 쏘면 추가 턴!';
    if (B.phase === 'dealer') return B.dealerThink ? '딜러가 생각 중…' : '딜러가 도구를 사용합니다…';
    if (B.phase === 'anim') return B.aim === 'player' && B.tension ? '내 조준선… 장전된 탄을 발사!' : B.tension ? '딜러의 총구가 나를 향한다…' : '발사!';
    if (B.phase === 'intermission') return '라운드 클리어! 다음 라운드 준비 중…';
    if (B.phase === 'double') return 'DOUBLE OR NOTHING — 상금을 정산하거나 2배 도전!';
    return 'ROUND 1 → 2 → 3 · 더블 오어 낫싱!';
  }

  function hpCells(who) {
    let out = '';
    const lostCount = B.hitPulse && B.hitPulse.who === who ? B.hitPulse.dmg : 0;
    const startLost = B.hp[who];
    for (let i = 0; i < B.maxHp; i++) {
      const on = i < B.hp[who];
      const justLost = !on && i >= startLost && i < startLost + lostCount;
      out += `<span class="hp-cell ${on ? 'on' : 'off'}${justLost ? ' lost' : ''}${B.healPulse && B.healPulse.who === who && on ? ' healed' : ''}">${icon('heart', 13)}</span>`;
    }
    return out;
  }

  function capsuleHTML(type, extraCls = '', delay = 0) {
    return `<span class="capsule ${type === 'L' ? 'live' : type === 'B' ? 'blank' : 'unknown'} ${extraCls}" style="--ld:${delay}"><i></i>${type ? '' : '<b>?</b>'}</span>`;
  }

  function itemBtn(k) {
    const it = ITEMS[k];
    const count = B.items[k];
    const active = (k === 'magnifier' && !!B.peeked) || (k === 'cuffs' && B.cuffed) || (k === 'saw' && B.sawed);
    const enabled = canUseItem(k) && !B.tension;
    const reason = itemDisableReason(k);
    const pop = B.lastDraw && B.lastDraw.who === 'player' && B.lastDraw.key === k ? ' pop' : '';
    const fl = B.flash && B.flash.who === 'player' && B.flash.key === k ? ' flash' : '';
    return `<button type="button" class="bs-item ${active ? 'active' : ''}${pop}${fl}" data-act="item" data-item="${k}" ${enabled ? '' : 'disabled'} aria-label="${it.name}" title="${it.name} · ${it.short}${reason ? ' — ' + reason : ''}">
      <span class="bi-ic">${icon(it.icon, 17)}</span>
      <span class="bi-name">${it.name}</span>
      <span class="bi-count tabular">×${count}</span>
    </button>`;
  }

  function dealerTrayHTML() {
    const owned = ITEM_KEYS.filter((k) => B.ditems[k] > 0);
    if (!owned.length) {
      return `<div class="bs-tray dealer-tray empty" id="dealerTray"><span class="bs-tray-label en">DEALER ITEMS</span><span class="bs-tray-empty">보유 도구 없음</span></div>`;
    }
    return `<div class="bs-tray dealer-tray" id="dealerTray">
      <span class="bs-tray-label en">DEALER ITEMS · 딜러 도구</span>
      <div class="bs-tray-items">
        ${owned
          .map((k) => {
            const pop = B.lastDraw && B.lastDraw.who === 'dealer' && B.lastDraw.key === k ? ' pop' : '';
            const fl = B.flash && B.flash.who === 'dealer' && B.flash.key === k ? ' flash' : '';
            return `<span class="bs-dealer-item${pop}${fl}" data-ditem="${k}" title="${ITEMS[k].name} · ${ITEMS[k].short}">${icon(ITEMS[k].icon, 13)}<b>${ITEMS[k].name}</b><i class="tabular">×${B.ditems[k]}</i></span>`;
          })
          .join('')}
      </div>
    </div>`;
  }

  function roundBarHTML() {
    const cfg = ROUNDS[B.round - 1];
    return `<div class="bs-roundbar">
      <div class="bs-roundpips" aria-label="ROUND ${B.round} / 3">
        ${[1, 2, 3].map((r) => `<span class="bs-rpip r${r} ${r < B.round ? 'done' : ''} ${r === B.round ? 'cur' : ''}">${r}</span>`).join('<i></i>')}
        <b class="bs-roundtxt">ROUND ${B.round}/3${B.setIndex > 0 ? ` · SET ${B.setIndex + 1} ×2` : ''}</b>
      </div>
      <span class="bs-roundrule">${esc(cfg.rule)}</span>
      <span class="bs-potbox">${icon('trophy', 13)} <small class="en">POT</small> <b class="tabular" id="bsPot">${fmt(B.pot)}</b> <small>CHIPS</small></span>
    </div>`;
  }

  function chamberAreaHTML() {
    const loading = B.loading;
    if (loading) {
      const total = loading.live + loading.blank;
      const seqTypes = [...Array(loading.live).fill('L'), ...Array(loading.blank).fill('B')];
      return `<div class="bs-nextwrap">
          <span class="bs-next-label en">LOADING CHAMBERS · 탄창 장전</span>
          <div class="bs-next loading-tag"><b class="bs-next-txt">LIVE ${loading.live} · BLANK ${loading.blank} 장전 중…</b></div>
        </div>
        <div class="bs-tube">
          <span class="bs-tube-label en">SHELLS · ${total}발</span>
          <div class="bs-caps bs-loadcaps">${seqTypes.map((t, i) => capsuleHTML(t, 'load-in', i)).join('')}</div>
        </div>
        <div class="bs-comp">이번 탄창 <b class="live">LIVE ${loading.live}</b> · <b class="blank">BLANK ${loading.blank}</b> — 셔플해서 숨깁니다!</div>`;
    }
    const liveCaps = Array.from({ length: B.remaining.live }, () => capsuleHTML('L')).join('');
    const blankCaps = Array.from({ length: B.remaining.blank }, () => capsuleHTML('B')).join('');
    const peekType = B.peeked;
    const predHTML = B.prediction ? `<span class="bs-pred">${icon('phone', 11)} 예언 ${B.prediction.idx}번째 = <b>${B.prediction.type === 'L' ? 'LIVE' : 'BLANK'}</b></span>` : '';
    return `<div class="bs-nextwrap">
        <span class="bs-next-label en">NEXT CHAMBER · 다음 탄</span>
        <div class="bs-next ${peekType === 'L' ? 'live' : peekType === 'B' ? 'blank' : ''}${peekType ? ' peek-glow' : ''}">
          ${capsuleHTML(peekType)}
          <b class="bs-next-txt">${peekType === 'L' ? 'LIVE · 실탄!' : peekType === 'B' ? 'BLANK · 공포탄!' : '? · 미확인'}</b>
        </div>
        ${predHTML}
      </div>
      <div class="bs-tube">
        <span class="bs-tube-label en">SHELLS LEFT · 남은 탄 ${B.shells.length}</span>
        <div class="bs-caps">${liveCaps}${blankCaps}</div>
      </div>
      <div class="bs-comp">이번 탄창 <b class="live">LIVE ${B.comp.live}</b> · <b class="blank">BLANK ${B.comp.blank}</b> · 남은 <b class="live">LIVE ${B.remaining.live}</b> / <b class="blank">BLANK ${B.remaining.blank}</b></div>`;
  }

  function renderOverlay() {
    if (B.phase === 'intro' && B.intro) {
      const c = B.intro.cfg;
      return `<div class="bs-over intro">
        <div class="bs-over-card r${B.intro.round}">
          <div class="bs-over-kicker en">${c.tag}</div>
          <h2 class="bs-over-title en">ROUND ${B.intro.round}</h2>
          <p class="bs-over-sub">${esc(c.rule)}</p>
          <div class="bs-over-pills">
            <span class="bs-ovp">${icon('heart', 13)} HP ${c.hp} vs ${c.hp}</span>
            <span class="bs-ovp">${icon('gift', 13)} 도구 ${c.items ? `${c.items}개 / 재장전` : '없음'}</span>
            <span class="bs-ovp">${icon('shotgun', 13)} ${esc(c.loadsTxt)}</span>
            ${B.intro.round === 3 ? `<span class="bs-ovp danger">${icon('shield', 13)} 블랙아웃 · 회복 차단</span>` : ''}
          </div>
          <div class="bs-over-auto"><i></i></div>
        </div>
      </div>`;
    }
    if (B.phase === 'intermission' && B.intermission) {
      const nx = ROUNDS[B.intermission.next - 1];
      return `<div class="bs-over intermission">
        <div class="bs-over-card win">
          <div class="bs-over-kicker en">ROUND ${B.intermission.cleared} CLEAR!</div>
          <h2 class="bs-over-title en">ROUND ${B.intermission.cleared} 돌파!</h2>
          <p class="bs-over-sub">딜러 HP 0 — 다음 라운드로 자동 진행합니다…</p>
          <div class="bs-over-next">
            <b class="en">NEXT · ${nx.tag}</b>
            <span>${esc(nx.rule)}</span>
            <small>탄창 ${esc(nx.loadsTxt)}</small>
          </div>
          <div class="bs-over-auto"><i></i></div>
        </div>
      </div>`;
    }
    if (B.phase === 'double') {
      return `<div class="bs-over double-or-nothing">
        <div class="bs-over-card win don">
          <div class="bs-over-kicker en">ROUND 3 CLEAR · SET ${B.setIndex + 1} ${B.setIndex > 0 ? '×2 CHAIN' : ''}</div>
          <h2 class="bs-over-title en">DOUBLE OR NOTHING</h2>
          <p class="bs-over-sub">지금까지의 상금 — 위험한 최종 라운드를 ROUND 1부터 다시 통과하면 ×2!</p>
          <div class="bs-potbig"><small class="en">CURRENT PRIZE POT</small><b class="tabular" id="bsDoublePot">${fmt(B.pot)}</b><span>CHIPS</span></div>
          <div class="bs-double-btns">
            <button type="button" class="btn btn-gold btn-lg" data-act="bank" id="bsBank">${icon('check', 15)} 정산하고 나가기 <small>+${fmt(B.pot)} CHIPS</small></button>
            <button type="button" class="btn btn-crimson btn-lg" data-act="double" id="bsDouble">${icon('bolt', 15)} 2배 도전! <small>ENDLESS · 상금 ${fmt(B.pot * 2)} CHIPS · 지면 전액 소멸</small></button>
          </div>
        </div>
      </div>`;
    }
    if (B.phase === 'gameOver' && B.over) {
      const o = B.over;
      return `<div class="bs-over gameover">
        <div class="bs-over-card ${o.win ? 'win' : 'lose'}">
          <div class="bs-over-kicker en">${o.win ? 'BANKED · POT SECURED' : o.sets > 0 ? 'DOUBLE OR NOTHING FAILED' : 'YOU ARE OUT'}</div>
          <h2 class="bs-over-title en">${o.win ? 'PRIZE BANKED!' : 'GAME OVER'}</h2>
          <p class="bs-over-sub">${o.win ? `${o.sets > 1 ? `SET ${o.sets} 클리어! ` : ''}상금 ${fmt(o.payout)} CHIPS 획득` : o.sets > 0 ? `더블 오어 낫싱 실패 — 상금 ${fmt(o.pot)} CHIPS 소멸` : `ROUND ${o.rounds + 1}에서 딜러에게 격파당했어요.`}</p>
          <div class="bs-over-num tabular ${o.win ? 'pos' : 'neg'}">${signed(o.net)} CHIPS</div>
          <div class="bs-over-btns">
            <button type="button" class="btn btn-gold btn-lg" data-act="rematch">${icon('bolt', 15)} 한 판 더!</button>
            <button type="button" class="btn btn-ghost btn-lg" data-act="lobby">로비로</button>
          </div>
        </div>
      </div>`;
    }
    return '';
  }

  function renderArena() {
    if (!scope.alive) return;
    if (B.phase === 'setup') {
      renderSetup();
      return;
    }
    const canShoot = B.phase === 'player' && !B.busy && !B.tension && B.shells.length > 0;
    const logs = B.log.slice(0, 2).map((l, i) => `<span class="bs-logline ${i === 0 ? 'fresh' : ''}">${esc(l)}</span>`).join('');
    const aimCls = B.aim === 'dealer' ? 'aim-dealer' : B.aim === 'player' ? 'aim-self' : '';
    const hitClass = (who) => (B.hitPulse && B.hitPulse.who === who ? (B.hitPulse.saw ? ' hit-flash saw-hit' : ' hit-flash') : '');
    const healClass = (who) => (B.healPulse && B.healPulse.who === who ? ' heal-flash' : '');
    const blackoutCls = `${B.blackout.player ? ' blackout-player' : ''}${B.blackout.dealer ? ' blackout-dealer' : ''}`;
    const crateHTML = B.drawActive
      ? `<div class="bs-crate" id="bsCrate">
          <span class="bs-crate-ic">${icon('gift', 16)}</span>
          <span class="bs-crate-txt"><b class="en">SUPPLY CRATE</b><small>아이템 개봉 중… ${B.drawShown} / ${B.drawQueue.length}</small></span>
          <span class="bs-crate-last">${B.lastDraw ? `${icon(ITEMS[B.lastDraw.key].icon, 14)} <b>${esc(ITEMS[B.lastDraw.key].name)}</b> → ${B.lastDraw.who === 'player' ? '내 도구함' : '딜러 도구함'}` : '…'}</span>
        </div>`
      : '';
    const liveFlashCls = B.lastEvent && B.lastEvent.kind === 'live' && B.hitPulse ? ' live-hit' : '';

    root.innerHTML = `
    <section class="game bs">
      ${gbarHTML()}
      <div class="bs-arena felt phase-${B.phase} ${aimCls} ${B.tension ? 'tension' : ''} ${B.sawed || B.dsawed ? 'saw-armed' : ''}${blackoutCls}${liveFlashCls}">
        ${roundBarHTML()}
        <div class="bs-hint">${icon('help', 13)} <span>${esc(hintText())}</span></div>

        <div class="bs-who-row bs-dealer-row ${B.turn === 'dealer' && !['gameOver', 'intermission', 'double'].includes(B.phase) ? 'active' : ''}${hitClass('dealer')}${healClass('dealer')}${B.blackout.dealer ? ' blackout' : ''}" data-who="dealer">
          <div class="bs-who">
            <span class="bs-avatar dealer en">D</span>
            <div class="bs-who-txt"><b class="en">DEALER</b><small>차가운 딜러${B.cuffed ? ' · CUFFED' : ''}${B.dsawed ? ' · SAW ×2' : ''}</small></div>
          </div>
          <div class="bs-hp" data-who="dealer">${hpCells('dealer')}</div>
          ${B.taunt ? `<span class="bs-taunt">“${esc(B.taunt)}”</span>` : ''}
          ${B.phase === 'dealer' && B.dealerThink ? '<span class="bs-think">THINKING<i>.</i><i>.</i><i>.</i></span>' : ''}
          ${B.cuffed ? `<span class="bs-cuffbadge">${icon('cuffs', 13)} 수갑</span>` : ''}
          ${B.blackout.dealer ? `<span class="bs-blackout-badge">${icon('shield', 12)} BLACKOUT</span>` : ''}
        </div>
        ${dealerTrayHTML()}

        <div class="bs-mid">
          <div class="bs-gun ${aimCls}">
            ${GUN_SVG}
          </div>
          <div class="bs-chamber">
            ${chamberAreaHTML()}
          </div>
        </div>

        ${crateHTML}

        <div class="bs-who-row bs-player-row ${B.turn === 'player' && !['gameOver', 'intermission', 'double'].includes(B.phase) ? 'active' : ''}${hitClass('player')}${healClass('player')}${B.blackout.player ? ' blackout' : ''}" data-who="player">
          <div class="bs-who">
            <span class="bs-avatar player en">YOU</span>
            <div class="bs-who-txt"><b class="en">${esc(state.nickname)}</b><small>YOU${B.sawed ? ' · SAW ×2' : ''}${B.playerCuffed ? ' · CUFFED' : ''}</small></div>
          </div>
          <div class="bs-hp" data-who="player">${hpCells('player')}</div>
          ${B.sawed ? `<span class="bs-sawbadge">${icon('saw', 13)} ×2 피해</span>` : ''}
          ${B.playerCuffed ? `<span class="bs-cuffbadge">${icon('cuffs', 13)} 수갑</span>` : ''}
          ${B.blackout.player ? `<span class="bs-blackout-badge">${icon('shield', 12)} BLACKOUT</span>` : ''}
        </div>

        <div class="bs-items">${ITEM_KEYS.map(itemBtn).join('')}</div>

        <div class="bs-actions">
          <button type="button" class="btn btn-crimson btn-lg bs-shoot bs-shoot-dealer" data-act="shoot" data-target="dealer" ${canShoot ? '' : 'disabled'}>
            <span class="en">SHOOT DEALER</span><small>딜러 쏘기 · 다음 탄 LIVE 확률 ${Math.round(odds().p * 100)}%</small>
          </button>
          <button type="button" class="btn btn-dark btn-lg bs-shoot bs-shoot-self" data-act="shoot" data-target="self" ${canShoot ? '' : 'disabled'}>
            <span class="en">SHOOT SELF</span><small>나 쏘기 · 공포탄이면 추가 턴!</small>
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
      html: `진행 중인 듀얼을 포기하면 판돈 <b>${fmt(ANTE)} CHIPS</b>${B.setIndex > 0 ? '와 상금' : ''}을 돌려받지 못해요.<br>정말 로비로 나갈까요?`,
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
    } else if (act === 'start' || act === 'instant') {
      audio.click();
      startGame();
    } else if (act === 'item') {
      usePlayerItem(el.getAttribute('data-item'));
    } else if (act === 'shoot') {
      const t = el.getAttribute('data-target');
      playerShoot(t === 'self' ? 'player' : 'dealer');
    } else if (act === 'bank') {
      audio.click();
      bankPot();
    } else if (act === 'double') {
      doubleDown();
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

  if (query.instant === '1') startGame();
  else renderSetup();

  return {
    name: 'buckshot',
    requestExit: onBack,
    destroy() {
      scope.destroy();
    },
    debug() {
      const o = odds();
      return {
        screen: 'buckshot',
        phase: B.phase,
        chips: state.chips,
        ante: ANTE,
        round: B.round,
        setIndex: B.setIndex,
        pot: B.pot,
        hp: Object.assign({}, B.hp),
        maxHp: B.maxHp,
        shells: B.shells.slice(),
        remaining: Object.assign({}, B.remaining),
        comp: Object.assign({}, B.comp),
        items: Object.assign({}, B.items),
        ditems: Object.assign({}, B.ditems),
        blackout: Object.assign({}, B.blackout),
        turn: B.turn,
        peeked: B.peeked,
        cuffed: B.cuffed,
        playerCuffed: B.playerCuffed,
        sawed: B.sawed,
        dsawed: B.dsawed,
        prediction: B.prediction ? Object.assign({}, B.prediction) : null,
        busy: B.busy,
        tension: B.tension,
        loading: !!B.loading,
        drawing: !!B.drawActive,
        drawShown: B.drawShown,
        drawTotal: B.drawQueue.length,
        reloadNo: B.reloadNo,
        odds: { live: o.live, blank: o.blank, p: o.p },
        over: B.over ? Object.assign({}, B.over) : null,
      };
    },
  };
}
