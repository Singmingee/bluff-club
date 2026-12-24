// BLUFF CLUB — GAME 04: BUCKSHOT ROULETTE (벅샷 룰렛)
// Authentic 3-round escalating tactical shotgun duel vs Dealer AI (clean, minor-safe prop names):
//   R1: HP 2 · 2 random items per reload · simple loads (1L/2B → 3L/1B)
//   R2: HP 4 · 3 random items per reload · trickier loads
//   R3: HP 6 · 4 random items per reload · once HP ≤ 2 = permanent BLACKOUT (defib OFFLINE · healing blocked)
//       + one defibrillator revive: blackout → heartbeat slow/fast → electric zap → "일어나. 밤은 아직 일러."
//   Clear R3 → DOUBLE OR NOTHING: bank the pot or double it (endless sets).
// 8-item kit: 돋보기 · 음료 캔 · 수갑 · 쇠톱 · 충전팩 · 반전기 · 예언폰 · 스틸칩 (max 8 slots each side).

import { createScope, esc, fmt, signed, shuffle, randInt, pick, clamp, pace, kstDay } from '../core/util.js?v=3.5.1';
import { icon } from '../core/icons.js?v=3.5.1';
import { RULES, toast } from '../core/ui.js?v=3.5.1';
import { BuckshotScene, PROP_TIPS } from '../game3d/scene.js?v=3.5.1';
import { playItemMotionSfx } from '../game3d/item-motion.js?v=3.5.1';
import { disposeHomeStage } from '../game3d/home.js?v=3.5.1';
import { logEvent } from '../core/social.js?v=3.5.1';
import { recordMissionEvent } from '../core/missions.js?v=3.5.1';
import { setHeartbeatTension, stopHeartbeatTension } from '../core/heartbeat-tense.js?v=3.5.1';
import { todayChallenge, challengeById, challengeHp, challengeDamage, challengeItemBonus, challengePool, challengeLoads, pickChallengeItem, challengeGuaranteed, challengeItemCopies, claimDailyChallengeClear, challengeLiveBonus, challengeTurnChipMult } from '../core/daily-challenge.js?v=3.5.1';

// v2.9 #34796: VIP High Roller tables — entry stake 50,000 / 200,000 (winner takes all ×2.0 × difficulty)
const ANTE_ALLOWED = [100, 250, 500, 1000, 50000, 200000];
const tierOfAnte = (a) => (a >= 200000 ? 'high' : a >= 50000 ? 'vip' : 'normal');
const TIER_LABEL = { normal: '', vip: 'VIP 50K', high: 'HIGH ROLLER 200K' };

const ITEMS = {
  magnifier: { name: '돋보기', en: 'MAGNIFIER', icon: 'magnifier', short: '이번 탄 확인' },
  drink: { name: '음료 캔', en: 'DRINK CAN', icon: 'can', short: '이번 탄 배출' },
  cuffs: { name: '수갑', en: 'CUFFS', icon: 'cuffs', short: '상대 턴 1회 스킵' },
  saw: { name: '쇠톱', en: 'HANDSAW', icon: 'saw', short: '데미지 ×2' },
  charge: { name: '구급함', en: 'MEDKIT', icon: 'pulse', short: '+1 HP 회복' },
  invert: { name: '반전기', en: 'INVERTER', icon: 'swap', short: '이번 탄 실탄↔공탄' },
  phone: { name: '예언폰', en: 'ORACLE PHONE', icon: 'phone', short: '미래 탄 순서 예언' },
  steal: { name: '스틸칩', en: 'STEAL CHIP', icon: 'chip', short: '상대 도구 훔치기' },
  pill: { name: '유효기간 지난 약', en: 'EXPIRED MEDICINE', icon: 'pill', short: '50% +2 HP · 50% −1 HP' },
};
const ITEM_KEYS = Object.keys(ITEMS);
const MAX_SLOTS = 8;
const DEFAULT_ANTE = 250;

// v2.5 #31746: difficulty reward multipliers + ENDLESS stage scaling
const DIFF_MULT = { easy: 0.8, normal: 1.0, hard: 1.5, hardcore: 2.5 };
const DIFF_KR = { easy: '쉬움', normal: '보통', hard: '어려움', hardcore: '하드코어' };
const ENDLESS_LOADS = [[4, 4], [5, 3], [3, 5], [5, 4], [4, 5], [6, 3], [3, 6], [5, 5]];
function endlessCfg(n) {
  const hp = Math.min(14, 6 + (n - 3));
  return {
    round: n,
    hp,
    items: 4,
    pool: ['magnifier', 'drink', 'cuffs', 'saw', 'charge', 'invert', 'phone', 'steal', 'pill'],
    loads: ENDLESS_LOADS,
    tag: `ENDLESS · STAGE ${n}`,
    rule: `무한 모드 STAGE ${n} · HP ${hp} vs ${hp} · 도구 4개 · 클리어마다 상금 ×1.5`,
    loadsTxt: '4L/4B · 5L/3B · 3L/5B · 6L/3B …',
  };
}

const ROUNDS = [
  {
    round: 1,
    hp: 2,
    items: 2,
    pool: ['magnifier', 'drink', 'cuffs', 'charge', 'invert', 'phone', 'steal', 'pill'],
    loads: [[1, 2], [2, 1], [1, 3], [2, 2], [3, 1]],
    tag: 'ROUND 1 · WARM-UP',
    rule: 'HP 2 vs 2 · 재장전마다 도구 2개 · 쇠톱은 R2부터',
    loadsTxt: '1L/2B · 2L/1B · 1L/3B · 2L/2B · 3L/1B',
  },
  {
    round: 2,
    hp: 4,
    items: 3,
    pool: ['magnifier', 'drink', 'cuffs', 'saw', 'charge', 'invert', 'phone', 'steal', 'pill'],
    loads: [[2, 2], [3, 2], [2, 3], [3, 3], [4, 2], [2, 4], [4, 1]],
    tag: 'ROUND 2 · TACTICAL',
    rule: 'HP 4 vs 4 · 재장전마다 도구 3개 (최대 8칸)',
    loadsTxt: '2L/2B · 3L/2B · 2L/3B · 3L/3B · 4L/2B · 2L/4B · 4L/1B',
  },
  {
    round: 3,
    hp: 6,
    items: 4,
    pool: ['magnifier', 'drink', 'cuffs', 'saw', 'charge', 'invert', 'phone', 'steal', 'pill'],
    loads: [[3, 2], [3, 3], [4, 2], [4, 3], [3, 4], [4, 4], [5, 2], [5, 3], [3, 5]],
    tag: 'ROUND 3 · FINAL',
    rule: 'HP 6 vs 6 · 재장전마다 도구 4개 · HP 2칸 이하면 제세동기 오프라인(회복 불가)',
    loadsTxt: '3L/2B · 3L/3B · 4L/2B · 4L/3B · 3L/4B · 4L/4B · 5L/2B · 5L/3B · 3L/5B',
  },
];

// v2.2 #28684: cold, restrained, eerie dealer lines — short deadpan statements ending with '.', no teasing '!'
const DEALER_TAUNTS = {
  hitPlayer: ['예상대로다.', '잘못된 선택이었다.', '다음은 너다.'],
  hitDealer: ['운이 좋군.', '방심하지 마라.', '한 번 더 기회를 줬다.'],
  blankSelf: ['운이 좋군.', '규칙은 하나다.'],
  item: ['규칙은 하나다.', '어디 써 보아라.', '시간은 없다.'],
  blackout: ['여기서 끝낸다.'],
  roundClear: ['여기까지다. 다음은 다르다.'],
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
  return { magnifier: 0, drink: 0, cuffs: 0, saw: 0, charge: 0, invert: 0, phone: 0, steal: 0, pill: 0 };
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

  // v3.2 #36281: daily special-rule challenge (query challenge=1 → today's rotation; challenge=<id> → that rule)
  const qChRaw = query.challenge === '1' ? todayChallenge() : (query.challenge ? (challengeById(query.challenge) || todayChallenge()) : null);
  const qCh = qChRaw ? Object.assign({}, qChRaw, { dayKey: qChRaw.dayKey || kstDay() }) : null;
  const qAnte = Number(query.ante);
  const initialAnte = ANTE_ALLOWED.includes(qAnte) ? qAnte : state.ante || DEFAULT_ANTE;
  const B = {
    daily: qCh, // { id, no, name, rule, counter, reward, titleId, titleName, dayKey } | null
    challengeReward: null,
    turnTimer: null,
    phase: 'setup', // setup | intro | reload | draw | player | dealer | anim | intermission | double | gameOver
    ante: initialAnte,
    tier: tierOfAnte(initialAnte),
    diff: qCh ? 'normal' : (() => {
      let d = ['easy', 'normal', 'hard', 'hardcore'].includes(query.diff) ? query.diff : state.difficulty || 'normal';
      if (d === 'hardcore' && !state.hardcoreUnlocked()) d = 'normal';
      return d;
    })(),
    endless: qCh ? false : (query.endless === '1' ? true : query.endless === '0' ? false : !!state.endless),
    mult: 1,
    casePrompt: false,
    scene: null,
    sceneReady: false,
    sceneFallback: false,
    tipTimer: null,
    lastTip: null,
    aimSelect: false,
    subTimer: null,
    round: 1,
    setIndex: 0,
    maxHp: 2,
    hp: { player: 2, dealer: 2 },
    pot: initialAnte * 2,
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
    // v2.4 #31034: fixed 8-slot item trays — each item keeps its exact square until used (no left-shifting / overlap)
    itemSlots: new Array(8).fill(null),
    dealerSlots: new Array(8).fill(null),
    offer: null,        // v2.8 #34292: full 8-slot tray → pending incoming-item swap offer
    offerResolve: null,
    blackout: { player: false, dealer: false }, // R3 ≤2 HP → defib OFFLINE, healing permanently blocked
    defibUsed: false,
    inverted: false, // v2.7 #33607: inverter used in this magazine → LIVE/BLANK counts masked as ?? until next reload
    display: null, // v2.7 #33800: locked display snapshot (counts / hp) during aim hold — released exactly at the blast
    selectedItem: null, // two-step item activation (tap 1 preview → [사용])
    stealMode: false, // 스틸칩 target-pick state
    toolsThisTurn: 0, // v3.4 daily rule ONE TOOL / TURN counter
    turn: 'player',
    busy: false,
    dealerThink: false,
    log: [],
    lastEvent: null,
    evSeq: 0,
    shotSeq: 0, // v2.4 #31953/#31983: stale-async guard — every resolveShot/beginTurn bumps this
    aimOpenedAt: 0, // ghost-click guard: aim labels ignore clicks within 280 ms of opening
    aim: null,
    aimBy: null, // v2.7 #33840: who is aiming — only a PLAYER shot may pose the first-person gun
    tension: false,
    settled: false,
    over: null,
    reloadNo: 0,
    // v2.3: receipt stats — 발사 수 · 배출 탄피 · 사망 횟수 · 회복 사용
    stats: { shots: 0, ejected: 0, deaths: 0, revives: 0 },
    victoryHold: false,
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

  B.mult = DIFF_MULT[B.diff] || 1;
  const getRoundCfg = (n) => {
    const base = (B.endless && n > 3 ? endlessCfg(n) : ROUNDS[Math.max(0, Math.min(2, n - 1))]);
    if (!B.daily) return base;
    const id = B.daily.id;
    return Object.assign({}, base, {
      hp: challengeHp(base.hp, id),
      items: base.items + challengeItemBonus(id),
      pool: challengePool(base.pool, id),
      loads: challengeLoads(id, n) || base.loads,
      tag: `DAILY · ${B.daily.name}`,
      rule: `${B.daily.name} — ${B.daily.rule} / ${B.daily.counter}`,
    });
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
  // v2.7 #33800: whatever is on screen uses the locked snapshot until the blast, then the real state
  const dispRemaining = () => (B.display ? B.display.remaining : B.remaining);
  const dispHp = (who) => (B.display ? B.display.hp[who] : B.hp[who]);
  const dispShellsLeft = () => (B.display ? B.display.shellsLeft : B.shells.length);
  const dispOdds = () => {
    const r = dispRemaining();
    const total = r.live + r.blank;
    return { live: r.live, blank: r.blank, total, p: total ? r.live / total : 0 };
  };
  // v2.7 #33607/#33618: inverter used this magazine OR hardcore difficulty → LIVE/BLANK counts masked (??)
  const dailyIs = (id) => !!(B.daily && B.daily.id === id);
  // v3.4 daily rule BLIND ONE — first shell of every magazine hides the LIVE/BLANK counts
  const blindFirst = () => dailyIs('blind_one') && B.shells.length > 0 && B.shells.length === ((B.comp && B.comp.live) || 0) + ((B.comp && B.comp.blank) || 0);
  const countsMasked = () => !!B.inverted || B.diff === 'hardcore' || dailyIs('blind_mag') || blindFirst();
  // v2.9 #34908: R3(final round, incl. ENDLESS stage ≥3) HP ≤ 2 or blackout (wiresCut) → ALL healing is blocked (HP +0)
  const healBlocked = (who) => B.round >= 3 && ((B.hp[who] || 0) <= 2 || !!B.blackout[who]);
  const maskCountsText = (t) => (countsMasked() ? String(t).replace(/LIVE\s*\d+/g, 'LIVE ??').replace(/BLANK\s*\d+/g, 'BLANK ??') : t);

  function say(text) {
    if (text) B.taunt = text;
  }

  function gbarHTML() {
    return `<div class="gbar">
      <button class="btn btn-ghost btn-sm gbar-back" type="button" data-act="back">${icon('arrowLeft', 14)} <span>LOBBY</span></button>
      <div class="gbar-title"><span class="en">BUCKSHOT ROULETTE</span><small>${B.daily ? `DAILY CHALLENGE · ${esc(B.daily.name)}` : '벅샷 룰렛 · 3라운드'}</small></div>
      ${B.daily ? `<span class="bs-daily-chip en" title="${esc(B.daily.rule)} / ${esc(B.daily.counter)}">${icon('sparkles', 11)} DAILY #${B.daily.no}</span>` : ''}
      ${B.tier !== 'normal' ? `<span class="bs-tierbadge ${esc(B.tier)} bs-gbar-tier" title="VIP 고액 테이블 — 승자 독식 ×2.0 × 난이도">${icon('crown', 12)} ${esc(TIER_LABEL[B.tier])}</span>` : ''}
      <span class="gbar-chips">${icon('coin', 13)} <b class="tabular">${fmt(state.chips)}</b></span>
      <button class="icon-btn gbar-help" type="button" data-act="help" aria-label="게임 방법">${icon('help', 18)}</button>
    </div>`;
  }

  // ---------------- SETUP ----------------

  function renderSetup() {
    B.phase = 'setup';
    const poor = state.chips < B.ante;
    root.innerHTML = `
    <section class="game bs">
      ${gbarHTML()}
      <div class="setup-wrap felt">
        <div class="setup-card bs-setup">
          <div class="setup-kicker">GAME SETUP · 게임 설정</div>
          <h2 class="setup-title en">BUCKSHOT <em>ROULETTE</em></h2>
          ${B.daily ? `<div class="bs-daily-setup">
            <div class="bds-kicker en">${icon('sparkles', 12)} DAILY CHALLENGE · #${B.daily.no} · ${esc(B.daily.dayKey)}</div>
            <b class="bds-name">${esc(B.daily.name)}</b>
            <p class="bds-rule">${esc(B.daily.rule)}</p>
            <p class="bds-counter">${icon('shield', 12)} 대응 보정 — ${esc(B.daily.counter)}</p>
            <p class="bds-reward">${icon('trophy', 12)} 당일 첫 클리어 <b>+${fmt(B.daily.reward)} CHIPS</b>${B.daily.rewardBoost ? ` (+${Math.round((B.daily.rewardBoost - 1) * 100)}%)` : ''} + 한정 칭호 ‘${esc(B.daily.titleName)}’</p>
          </div>` : ''}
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
            <span class="setup-pot">${B.tier !== 'normal' ? `<span class="bs-tierbadge ${esc(B.tier)}">${icon('crown', 12)} ${esc(TIER_LABEL[B.tier])}</span> ` : ''}시작 상금 <b class="tabular">${fmt(B.ante * 2)}</b> CHIPS <small>(내 판돈 ${fmt(B.ante)} · 더블 오어 낫싱 ×2)</small></span>
            <div class="setup-btns">
              <button type="button" class="btn btn-ghost btn-lg" data-act="instant">${icon('bolt', 15)} INSTANT PLAY</button>
              <button type="button" class="btn btn-gold btn-lg" data-act="start" ${poor ? 'disabled' : ''}>START DUEL ${icon('arrowRight', 15)}</button>
            </div>
          </div>
          ${B.daily ? `<p class="bs-daily-note">${icon('lock', 12)} 일일 챌린지는 일반 테이블 · 보통 난이도 · 3라운드 고정 — 보상·칭호는 하루 1회(00:00 KST 초기화), 재도전 가능.</p>` : ''}
          ${poor ? `<p class="setup-warn">${icon('shield', 13)} 칩이 부족해요. 로비에서 일일 보너스를 받아가세요.</p>` : ''}
        </div>
      </div>
    </section>`;
  }

  // ---------------- GAME START / ROUND FLOW ----------------

  function startGame() {
    if (state.chips < B.ante) {
      renderSetup();
      return;
    }
    audio.unlock();
    audio.startAmbience();
    audio.startIngameBgm();
    state.take(B.ante);
    B.startedAt = Date.now(); // v3.0 #35521: admin-log session duration
    try { logEvent('game_start', `솔로 벅샷 룰렛 · 판돈 ${B.ante} CHIPS`); } catch (_) {}
    B.setIndex = 0;
    B.pot = B.ante * 2;
    B.settled = false;
    B.over = null;
    B.log = [];
    B.lastEvent = null;
    B.evSeq = 0;
    B.aim = null;
    B.aimBy = null;
    B.tension = false;
    B.busy = false;
    B.dealerThink = false;
    B.reloadNo = 0;
    B.turnTimer = null;
    B.challengeReward = null;
    B.flash = null;
    B.hitPulse = null;
    B.healPulse = null;
    B.drawQueue = [];
    B.drawActive = false;
    B.loading = null;
    B.intermission = null;
    B.intro = null;
    B.taunt = null;
    B.stats = { shots: 0, ejected: 0, deaths: 0, revives: 0 };
    B.victoryHold = false;
    B.casePrompt = false;
    B.caseOpened = false;
    B.mult = DIFF_MULT[B.diff] || 1;
    if (B.sceneReady && B.scene && B.scene.cancelBriefcase) { try { B.scene.cancelBriefcase(); } catch (_) {} }
    B.phase = 'intro';
    if (B.sceneReady && B.scene && B.scene.dealerCalm) { try { B.scene.dealerCalm(); } catch (_) {} }
    startRound(1);
  }

  async function startRound(n) {
    const cfg = getRoundCfg(n);
    // v2.9.1 #35069: entering a new round/set (incl. the ×2 DOUBLE OR NOTHING run) always clears the victory briefcase
    B.victoryHold = false;
    B.casePrompt = false;
    B.caseOpened = false;
    if (B.sceneReady && B.scene && (B.scene.caseReveal || B.scene.cancelBriefcase)) { try { B.scene.cancelBriefcase(); } catch (_) {} }
    B.round = n;
    B.maxHp = cfg.hp;
    B.hp = { player: cfg.hp, dealer: cfg.hp };
    B.items = zeroItems();
    B.ditems = zeroItems();
    B.itemSlots = new Array(8).fill(null);
    B.dealerSlots = new Array(8).fill(null);
    B.offer = null;
    B.offerResolve = null;
    B.blackout = { player: false, dealer: false };
    B.defibUsed = false;
    B.selectedItem = null;
    B.stealMode = false;
    B.cuffed = false;
    B.playerCuffed = false;
    B.sawed = false;
    B.dsawed = false;
    B.peeked = null;
    B.dpeek = null;
    B.prediction = null;
    B.dpredict = null;
    B.inverted = false;
    B.display = null;
    B.turnTimer = null;
    B.roundReloadIdx = 0;
    B.lastLoadKey = '';
    B.shotSeq += 1;
    B.aimSelect = false;
    B.busy = true;
    B.aim = null;
    B.aimBy = null;
    B.display = null;
    B.tension = false;
    B.dealerThink = false;
    B.taunt = null;
    const skipIntro = !!B.skipIntro;
    B.skipIntro = false;
    B.intro = skipIntro ? null : { round: n, cfg };
    B.phase = skipIntro ? 'reload' : 'intro';
    if (B.sceneReady && B.scene && B.scene.dealerReset) B.scene.dealerReset();
    renderArena();
    if (!skipIntro) {
      audio.cupSlam();
      if (n === 3) fx.flash('red');
      if (!(await scope.wait(n === 1 ? 1100 : 1450))) return;
      B.intro = null;
    } else if (!(await scope.wait(180))) return;
    const ok = await runReload(true);
    if (ok) beginTurn('player');
  }

  function nextLoadForRound() {
    const cfg = getRoundCfg(B.round);
    // Wide pool per round; never repeat the exact same (live, blank) pair back-to-back.
    const varied = cfg.loads.filter((l) => l.join(',') !== B.lastLoadKey);
    const src = varied.length ? varied : cfg.loads;
    const base = src[randBelow(src.length)];
    // v3.4 — LIVE FLOOD / DOUBLE DRINK counter-balance: +1 live shell in every magazine
    const lb = B.daily ? challengeLiveBonus(B.daily.id) : 0;
    const load = lb ? [base[0] + lb, base[1]] : base;
    B.roundReloadIdx += 1;
    B.lastLoadKey = load.join(',');
    return load;
  }

  async function waitSceneReadyForReveal() {
    // scene may still be loading models when the duel starts (instant play / first load) — wait up to 8s
    for (let i = 0; i < 80; i++) {
      if (scope.alive === false) return false;
      if (B.sceneFallback) return false;
      if (B.sceneReady && B.scene && typeof B.scene.playShellReveal === 'function') return true;
      if (!(await scope.wait(100))) return false;
    }
    return false;
  }

  function playShellReveal(live, blank) {
    return new Promise((resolve) => {
      if (B.sceneReady && B.scene && typeof B.scene.playShellReveal === 'function') { /* ready */ }
      else if (B.sceneFallback) { scope.wait(900).then((ok) => resolve(!!ok)); return; }
      let done = false;
      const finish = (ok) => {
        if (done) return;
        done = true;
        resolve(!!ok && scope.alive);
      };
      scope.add(() => {
        try { B.scene && B.scene.cancelShellReveal && B.scene.cancelShellReveal(); } catch (_) {}
        finish(false);
      });
      waitSceneReadyForReveal().then((ok) => {
        if (!ok || done) { finish(false); return; }
        const info = B.scene.getRevealInfo && B.scene.getRevealInfo();
        B.scene.playShellReveal({
          live,
          blank,
          onLoad: () => { audio.shellInsert(false); audio.tick({ minGap: 30 }); },
          onRack: () => { audio.shellRack(); audio.shellChamber(); },
          onLidClose: () => { try { audio.rackLid(); } catch (_) {} },
          onDone: (ok2) => finish(ok2 !== false),
        });
      });
    });
  }

  async function runReload(firstOfRound = false) {
    B.phase = 'reload';
    B.busy = true;
    B.selectedItem = null;
    B.stealMode = false;
    if (B.sceneReady && B.scene) { try { B.scene.setSelectedItem(null); B.scene.setStealPick(false); } catch (_) {} }
    B.peeked = null;
    B.dpeek = null;
    B.prediction = null;
    B.dpredict = null;
    B.sawed = false;
    B.dsawed = false;
    B.inverted = false; // v2.7 #33607: next magazine → normal LIVE/BLANK counts again
    B.display = null;
    // v2.5 #32723: do NOT clear cuffed / playerCuffed on reload — a shot that empties the magazine triggers the
    // reload inside afterShot() BEFORE the cuffs-skip check, so resetting the flags here silently erased handcuffs
    // (and let the cuffed side act again). Cuffs are consumed by the skip itself (afterShot / beginTurn) or at
    // round start (startRound resets both flags).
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
    B.log.unshift(B.diff === 'hardcore' ? `탄창 장전 (ROUND ${B.round})` : `탄창 장전: LIVE ${live} · BLANK ${blank} (ROUND ${B.round})`);

    // 1) v2.1 SHELL REVEAL: red LIVE / blue BLANK shells line up on the mat ("실탄 N발 · 공탄 M발"),
    //    slide one-by-one into the breech with metallic load SFX, finish with the horizontal pump rack
    //    (찰칵!) and glide smoothly back into the player turn.
    B.loading = { live, blank };
    renderArena();
    showSubtitle(`실탄 ${live}발 · 공탄 ${blank}발`, 3800);
    audio.cardDeal();
    // v2.3 moving table: slabs sink/rise + SUPPLY elevator lifts climb out of the pits with mechanical SFX
    if (B.sceneReady && B.scene && B.scene.elevatorBeat) { try { B.scene.elevatorBeat(); } catch (_) {} }
    try { audio.elevator('up'); } catch (_) {}
    if (B.sceneReady && B.scene) {
      try { B.scene.clearSpentShells(); } catch (_) {}
    }
    const revOk = await playShellReveal(live, blank);
    if (!revOk) return false;
    B.loading = null;
    renderArena();
    if (!(await scope.wait(200))) return false;

    // 2) Item box draw sequence (R1/R2/R3): the supply crate rises out of the hatch and deals items one by one.
    const cfg = getRoundCfg(B.round);
    const chId = B.daily ? B.daily.id : null;
    if (cfg.items > 0 || chId) {
      const queue = [];
      const sim = { player: Object.assign({}, B.items), dealer: Object.assign({}, B.ditems) };
      // v2.4 #31034: every dealt item goes into a currently EMPTY (null) slot index — never overlaps, never shifts
      const simSlots = { player: B.itemSlots.slice(), dealer: B.dealerSlots.slice() };
      // v3.2 #36281: daily challenge — weighted pool, per-slot copy multiplier (INVERTER ×2) + symmetric guarantees
      const perSide = (side) => {
        const keys = [];
        for (let i = 0; i < cfg.items; i++) keys.push(chId ? pickChallengeItem(cfg.pool, chId) : pick(cfg.pool));
        if (chId) {
          const gs = challengeGuaranteed(chId, Math.max(0, B.roundReloadIdx - 1));
          for (const g of gs) keys.push(g);
        }
        const out = [];
        for (const k of keys) {
          const copies = chId ? challengeItemCopies(chId, k) : 1;
          for (let c = 0; c < copies; c++) out.push(k);
        }
        return out;
      };
      const sideKeys = { player: perSide('player'), dealer: perSide('dealer') };
      const maxLen = Math.max(sideKeys.player.length, sideKeys.dealer.length);
      for (let i = 0; i < maxLen; i++) {
        for (const side of ['player', 'dealer']) {
          const key = sideKeys[side][i];
          if (!key) continue;
          const slot = simSlots[side].indexOf(null);
          if (slot < 0) {
            // v2.8 #34292: player's 8 slots are full → OFFER (swap 1 of 8 slots or skip). Dealer (AI) just skips.
            if (side === 'player') queue.push({ who: 'player', key, slot: null, offer: true });
            continue;
          }
          simSlots[side][slot] = key;
          sim[side][key] = (sim[side][key] || 0) + 1;
          queue.push({ who: side, key, slot });
        }
      }
      if (queue.length) {
        B.phase = 'draw';
        B.drawQueue = queue;
        B.drawShown = 0;
        B.drawActive = true;
        B.lastDraw = null;
        renderArena();
        if (B.sceneReady && B.scene) {
          B.scene.startCrate(); // v3.2 #36579/#36601: v3.0 elevator crate rises out of the SUPPLY · YOU pit
          try { audio.thump(); } catch (_) {}
        } else {
          audio.thump();
        }
        await waitCrateArrived(2200);
        if (!scope.alive) return false;
        // v3.4 — 보급 상자 자동 열기 설정 (기본 OFF): ON이면 도착 즉시 뚜껑이 열린다 (−108°·걸쇠 먼저 연출 유지)
        const autoOpenCrate = (() => { try { return !!state.autoOpenCrate; } catch (_) { return false; } })();
        B.crateWaiting = true;
        if (autoOpenCrate) {
          showSubtitle('보급 상자 자동 열기…', 1200);
          if (!(await scope.wait(160))) return false;
          if (B.sceneReady && B.scene && B.scene.openCrate) { try { B.scene.openCrate(); } catch (_) {} }
        } else {
          // parked → wait for the tap with the small monospace subtitle [#35808]
          showCrateHint();
        }
        const opened = await waitCrateOpened(9000);
        B.crateWaiting = false;
        hideSubtitleNow();
        if (!scope.alive) return false;
        if (!opened && B.sceneReady && B.scene && B.scene.openCrate) { try { B.scene.openCrate(); } catch (_) {} }
        try { audio.crateOpen && audio.crateOpen(); } catch (_) {}
        // lid flip beat before the items fly out
        if (!(await scope.wait(390))) return false;
        for (let i = 0; i < queue.length; i++) {
          const it = queue[i];
          if (it.offer) {
            B.lastDraw = { who: 'player', key: it.key, seq: ++B.evSeq, offer: true };
            renderArena();
            audio.thump();
            await offerSwap(it.key); // blocks until the player picks a slot or [안 받기]
            if (!scope.alive) return false;
            B.lastDraw = null;
            if (!(await scope.wait(160))) return false;
            continue;
          }
          if (it.who === 'player') { B.items[it.key] += 1; B.itemSlots[it.slot] = it.key; }
          else { B.ditems[it.key] += 1; B.dealerSlots[it.slot] = it.key; }
          B.drawShown = i + 1;
          B.lastDraw = { who: it.who, key: it.key, seq: ++B.evSeq };
          renderArena();
          if (B.sceneReady && B.scene) B.scene.dealFromCrate(it.who, it.key, it.slot);
          // v2.7 #33648: no item-list text during supply crate dealing — clean 3D drop + SFX only
          // v2.9.1 #35149: the launch itself is silent — the landing SFX fires on the exact touchdown frame (scene.onDealLand)
          if (!(await scope.wait(300))) return false;
        }
        B.drawActive = false;
        B.lastDraw = null;
        if (B.sceneReady && B.scene) B.scene.endCrate();
        try { audio.elevator('down'); } catch (_) {}
        renderArena();
        if (!(await scope.wait(360))) return false;
      }
    }
    B.busy = false;
    return true;
  }

  // v2.8 #34292: full 8-slot item offer — choose 1 of 8 existing slots to replace (positions stay fixed) OR skip.
  async function offerSwap(key) {
    return new Promise((resolve) => {
      B.offer = { key, seq: ++B.evSeq };
      B.offerResolve = (slot) => {
        B.offer = null;
        if (Number.isInteger(slot) && slot >= 0 && slot < MAX_SLOTS) {
          const old = B.itemSlots[slot];
          if (old) B.items[old] = Math.max(0, (B.items[old] || 0) - 1);
          B.itemSlots[slot] = key;
          B.items[key] = (B.items[key] || 0) + 1;
          B.log.unshift(`공급 상자: ${ITEMS[old] ? ITEMS[old].name : '빈 칸'} → ${ITEMS[key].name}(으)로 교체!`);
          showSubtitle(`${ITEMS[key].name} — ${ITEMS[old] ? ITEMS[old].name : '빈 칸'} 자리와 교체`, 2200);
          audio.chip();
        } else {
          B.log.unshift(`공급 상자: ${ITEMS[key].name} 건너뜀`);
          showSubtitle(`${ITEMS[key].name} — 안 받기`, 1700);
        }
        renderArena();
        resolve(Number.isInteger(slot) && slot >= 0);
      };
      renderArena();
    });
  }
  function resolveOffer(slot) {
    if (!B.offer) return;
    const r = B.offerResolve;
    B.offerResolve = null;
    if (r) r(slot);
  }
  function offerHTML() {
    const of = B.offer;
    if (!of) return '';
    const inc = ITEMS[of.key] || { name: '?', icon: 'gift', short: '' };
    const slots = B.itemSlots.map((k, i) => {
      const it = k ? ITEMS[k] : null;
      return `<button type="button" class="bs-offer-slot ${k ? '' : 'empty'}" data-act="offer-slot" data-slot="${i}">
        <small class="en">SLOT ${i + 1}</small><span class="bos-ic">${icon(it ? it.icon : 'close', 18)}</span><b>${esc(it ? it.name : '빈 칸')}</b></button>`;
    }).join('');
    return `<div class="bs-offer-back"><div class="bs-offer-card">
      <div class="bos-kicker en">SUPPLY CRATE · 8/8 SLOTS FULL</div>
      <div class="bos-incoming"><span class="bos-inc-ic">${icon(inc.icon, 26)}</span><div><b>${esc(inc.name)}</b><small>${esc(inc.short)}</small></div><em class="en">NEW</em></div>
      <p class="bos-desc">8칸이 모두 찼다 — 교체할 칸 1개를 고르거나 <b>안 받기</b>로 넘긴다. (칸 위치 고정)</p>
      <div class="bs-offer-grid">${slots}</div>
      <div class="bos-actions"><button type="button" class="btn btn-ghost btn-lg" data-act="offer-skip">안 받기</button></div>
    </div></div>`;
  }

  function beginTurn(who) {
    if (!scope.alive || ['gameOver', 'intermission', 'double', 'intro', 'setup'].includes(B.phase)) return;
    if (B.hp.player <= 0 || B.hp.dealer <= 0) return;
    B.shotSeq += 1; // v2.4 #31983: kill any stale shot continuation from the previous turn
    B.aimSelect = false;
    if (B.sceneReady && B.scene) { try { B.scene.setAimSelect(false); } catch (_) {} }
    B.turn = who;
    B.busy = false;
    B.aim = null;
    B.tension = false;
    B.toolsThisTurn = 0; // v3.4 ONE TOOL / TURN — new turn resets the tool budget
    // v3.4 NO CUFFS counter-balance — 턴당 추가 칩 (turn bonus chips)
    if (who === 'player' && dailyIs('no_cuffs') && B.hp.player > 0 && B.hp.dealer > 0 && !B.settled) {
      const tb = Math.round(B.ante * 0.2 * challengeTurnChipMult('no_cuffs'));
      if (tb > 0) {
        try { state.payout(tb); } catch (_) {}
        B.log.unshift(`턴 보너스 +${fmt(tb)} CHIPS (수갑 금지 · 턴당 추가 칩 1.2×)`);
      }
    }
    if (who !== 'player') B.turnTimer = null;
    if (who === 'player') {
      if (B.playerCuffed) {
        B.playerCuffed = false;
        B.log.unshift('수갑! 내 턴을 건너뜁니다.');
        B.lastEvent = { kind: 'skip', seq: ++B.evSeq, who: 'player' };
        B.phase = 'anim';
        renderArena();
        showSubtitle('수갑 — 내 턴을 건너뛴다.', 1900);
        audio.skip();
        scope.wait(950).then((ok) => {
          if (ok && B.phase === 'anim') beginTurn('dealer');
        });
        return;
      }
      B.phase = 'player';
      B.dealerThink = false;
      // v3.2 #36281: 1턴 12초 타임어택 — every fresh player turn starts at 12.0 s
      B.turnTimer = dailyIs('time_12s') ? { remain: 12, last: performance.now() } : null;
      renderArena();
      audio.tick();
    } else {
      if (B.cuffed) {
        B.cuffed = false;
        B.log.unshift('수갑! 딜러의 턴을 건너뜁니다.');
        B.lastEvent = { kind: 'skip', seq: ++B.evSeq, who: 'dealer' };
        B.phase = 'anim';
        renderArena();
        showSubtitle('수갑 — 딜러의 턴을 건너뛴다.', 1900);
        audio.skip();
        scope.wait(950).then((ok) => {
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
    if (B.round < 3) return; // R3 and every ENDLESS stage beyond it
    if (B.hp[who] > 0 && B.hp[who] <= 2 && !B.blackout[who]) {
      // v2.1 Permanent Blackout: once HP drops to ≤2 in R3, the defibrillator monitor cuts out
      // (OFFLINE / 회복 불가) and healing can NEVER restore HP again for the rest of the round.
      B.blackout[who] = true;
      B.log.unshift(`제세동기 오프라인! ${whoKr(who)} HP ${B.hp[who]} — 회복 아이템 사용 불가!`);
      // v2.4 #30979: blackout → cold mono subtitle → steady CRT OFFLINE warning
      if (who === 'player') {
        const bo = root.querySelector('#bs3dBlackout');
        if (bo) {
          bo.classList.add('show');
          setTimeout(() => { try { bo.classList.remove('show'); } catch (_) {} }, 760);
        }
        try { audio.cutForHit(0.9, { fadeOut: 0.3, fadeIn: 0.95, heartbeat: false }); } catch (_) {}
      }
      // v2.2 #28659: this stark line triggers ONLY here — R3 when someone drops to ≤ 2 HP (defibrillator locks out)
      showSubtitle('더 이상의 제세동기는 없다. 더 이상의 회복도 없다.', 3200);
      if (who !== 'player') say(pick(DEALER_TAUNTS.blackout));
      // v2.3 R3 DefibCutter: zoom onto the defibrillator console → sparks + error sound → ⚡ bar OFFLINE
      audio.thump();
      // v3.2 #36631: R3 HP ≤ 2 HP OFFLINE — heavy circuit-breaker switch off + machine powering down (CC0)
      try { audio.powerOffSfx(); } catch (_) {}
      fx.shake('sm');
      fx.flash('crimson-edge');
      if (B.sceneReady && B.scene && B.scene.wireCut) B.scene.wireCut(who);
      else if (B.sceneReady && B.scene && B.scene.focusMonitor) B.scene.focusMonitor(1.2);
    }
  }

  // v2.3 temporary death (R1 · R2 · or R3 while the defib is still online):
  // instant blackout + ALL audio cut → br_defibrillator.glb slides in + heartbeat slow→fast + zap + white flash
  // → audio fades back in + monitor ⚡ HP updates → "일어나. 밤은 아직 일러." → resume.
  // v2.4 #30979/#30990: player hit (survives) — instant pitch-black cut → BGM smooth 0.35s fade out + low thud
  // → 0.9s tense silence + slow heartbeat (heartbeat_slow) → crisp electric white defibrillator shock flash + buzz
  // → smooth dim fade back to the table while the lost HP bolt snaps dark on the CRT.
  // v2.7 #33202/#33403: HP > 0 surviving hit → EVERY time: blackout → 3D defibrillator charges in at the player's
  // centered chest-front close-up → heartbeat slow→fast → electric shock → smooth fade back to the table.
  // (HP === 0 death NEVER plays this — clean blackout straight to defeat.)
  async function playerHitDrama() {
    B.phase = 'anim';
    B.busy = true;
    const bo = root.querySelector('#bs3dBlackout');
    if (bo) bo.classList.add('show');
    try { audio.cutForHit(2.4, { fadeOut: 0.3, fadeIn: 1.15 }); } catch (_) {}
    audio.thump();
    // v2.7.1 #34413: 3D defibrillator robot-arm close-up REMOVED — clean blackout → white flash + shock sound → table.
    if (!(await scope.wait(420))) return false;
    audio.heartbeatSfx('slow');
    if (!(await scope.wait(440))) return false;
    const fl = root.querySelector('#bs3dDefibFlash');
    if (fl) {
      fl.classList.remove('show');
      void fl.offsetWidth;
      fl.classList.add('show');
    }
    try { audio.defibShock(); } catch (_) {}
    fx.flash('white');
    fx.shake('md');
    B.lastEvent = Object.assign({}, B.lastEvent || {}, { defibAt: performance.now() });
    if (!(await scope.wait(640))) return false;
    if (bo) bo.classList.remove('show');
    // v3.1 #36181 hygiene: drop the .show class after the defibrillator white flash finishes so it can never re-trigger
    if (fl) { try { fl.classList.remove('show'); } catch (_) {} }
    if (!(await scope.wait(360))) return false;
    B.busy = false;
    return true;
  }

  // ---------------- TWO-STEP ITEM ACTIVATION (tap 1 = preview + [사용], tap 2 = execute) ----------------

  function selectItem(key) {
    if (!canUseItem(key)) return;
    if (B.stealMode) return;
    B.selectedItem = key;
    if (B.sceneReady && B.scene) {
      try { B.scene.setSelectedItem(key); } catch (_) {}
    }
    B.tipHoldUntil = 0;
    showTip(null);
    const tipEl = root.querySelector('#bs3dTip');
    if (tipEl) tipEl.classList.remove('show');
    audio.click();
    renderItemConfirm();
  }

  function clearItemSelection() {
    if (!B.selectedItem && !root.querySelector('#bs3dItemConfirm.show')) return;
    B.selectedItem = null;
    if (B.sceneReady && B.scene) {
      try { B.scene.setSelectedItem(null); } catch (_) {}
    }
    renderItemConfirm();
  }

  function renderItemConfirm() {
    const el = root.querySelector('#bs3dItemConfirm');
    if (!el) return;
    const k = B.selectedItem;
    if (!k || !ITEMS[k] || !canUseItem(k)) {
      el.classList.remove('show');
      el.innerHTML = '';
      syncBottomBars();
      return;
    }
    const desc = String((PROP_TIPS[k] && PROP_TIPS[k].desc) || ITEMS[k].short).replace(/\n/g, ' ');
    el.innerHTML = `<div class="bs3d-confirm-card">
      <div class="bs3d-confirm-txt"><b>${esc(ITEMS[k].name)}</b><span>${esc(desc)}</span></div>
      <div class="bs3d-confirm-btns">
        <button type="button" class="bs3d-cbtn use" data-act="item-use">사용</button>
        <button type="button" class="bs3d-cbtn" data-act="item-cancel">취소</button>
      </div>
    </div>`;
    el.classList.add('show');
    syncBottomBars();
  }

  // v2.2 #28424: strict mutual exclusion at bottom center — while the item confirm bar / hover tooltip /
  // subtitle bar is visible, the "샷건을 눌러 대상 선택" prompt is hidden so two bottom bars NEVER overlap.
  function syncBottomBars() {
    const confirmEl = root.querySelector('#bs3dItemConfirm');
    const subEl = root.querySelector('#bs3dSubtitle');
    const tipEl = root.querySelector('#bs3dTip');
    const promptEl = root.querySelector('#bs3dPrompt');
    const cancelEl = root.querySelector('#bs3dCancel');
    const busy = !!(confirmEl && confirmEl.classList.contains('show')) || !!(subEl && subEl.classList.contains('show')) || !!(tipEl && tipEl.classList.contains('show'));
    const setSup = (node, want) => {
      if (!node) return;
      if (want && !node.classList.contains('suppressed')) node.classList.add('suppressed');
      else if (!want && node.classList.contains('suppressed')) node.classList.remove('suppressed');
    };
    setSup(promptEl, busy);
    setSup(cancelEl, !!(confirmEl && confirmEl.classList.contains('show')));
  }

  function cancelStealMode() {
    if (!B.stealMode) return;
    B.stealMode = false;
    if (B.sceneReady && B.scene) {
      try { B.scene.setStealPick(false); } catch (_) {}
    }
    renderArena();
  }

  function enterStealMode() {
    if (B.phase !== 'player' || B.busy || B.tension) return;
    if (!stealableForPlayer().length) return;
    clearItemSelection();
    B.stealMode = true;
    if (B.sceneReady && B.scene) {
      try { B.scene.setStealPick(true); } catch (_) {}
    }
    B.tipHoldUntil = 0;
    const tipEl = root.querySelector('#bs3dTip');
    if (tipEl) tipEl.classList.remove('show');
    showSubtitle('훔칠 아이템을 선택하세요', 3000);
    audio.click();
    renderArena();
  }

  function stealFromOpponent(key) {
    if (!B.stealMode) return;
    if (key === 'cuffs' && B.cuffed) {
      // v3.2.4 (#37282): 이미 SKIP 대기 중인 딜러 — 수갑을 훔쳐도 효과가 겹치지 않는다. 스틸칩을 태우지 않고 모드 유지.
      showSubtitle('SKIP 대기 — 이미 수갑이 걸린 대상이다. 다른 도구를 고르세요.', 2200);
      try { audio.error(); } catch (_) {}
      return;
    }
    if (!stealableForPlayer().includes(key)) return;
    B.stealMode = false;
    if (B.sceneReady && B.scene) {
      try { B.scene.setStealPick(false); } catch (_) {}
    }
    usePlayerItem('steal', key);
  }

  // ---------------- ITEM EFFECTS (shared by player, dealer & steal) ----------------

  function afterShellShift() {
    // v2.4 #31045: phone predictions are 0-based offsets from the CURRENT front shell (remaining unfired shells).
    // When the front shell is removed the offset shifts down; reaching 0 means "the next shell is known".
    if (B.prediction) {
      B.prediction.idx -= 1;
      if (B.prediction.idx < 0) B.prediction = null;
      else if (B.prediction.idx === 0) {
        B.peeked = B.prediction.type;
        B.prediction = null;
        showSubtitle(`현재 탄은 ${B.peeked === 'L' ? '실탄' : '공탄'}이다.`, 2800);
      }
    }
    if (B.dpredict) {
      B.dpredict.idx -= 1;
      if (B.dpredict.idx < 0) B.dpredict = null;
      else if (B.dpredict.idx === 0) {
        B.dpeek = B.dpredict.type;
        B.dpredict = null;
      }
    }
  }

  // v2.4 #31045: burner-phone phrase — always relative to RIGHT NOW (remaining unfired shells only)
  function phonePhrase(idx, type, len) {
    const what = type === 'L' ? '실탄' : '공탄';
    if (len <= 0) return '유감스럽게도... 더 볼 탄이 없다.';
    // v2.7 #34071: never reveal how many shells remain — only the predicted shell's ordinal
    if (idx === 0) return `바로 다음 탄… ${what}이다.`;
    return `앞으로 ${idx + 1}번째 탄… ${what}이다.`;
  }

  async function applyItemEffect(who, key, opts = {}) {
    const inv = invOf(who);
    const slots = who === 'player' ? B.itemSlots : B.dealerSlots;
    if (!opts.stolen && inv[key] > 0) {
      inv[key] -= 1;
      // v2.4 #31034: free ONLY this item's own slot — every other item stays put (no compaction)
      const si = slots.indexOf(key);
      if (si >= 0) slots[si] = null;
    }
    const isP = who === 'player';
    // v3.5 (#38965): 전적 리포트 — 도구별 사용 횟수 (실제 사용된 아이템만 기록 · 훔쳐 쓴 아이템 포함)
    if (isP) { try { state.recordCombat({ item: key }); } catch (_) {} }
    B.toolsThisTurn = (B.toolsThisTurn || 0) + 1; // v3.4 ONE TOOL / TURN
    B.flash = { who, key, seq: ++B.evSeq };
    // v3.0: pulse only the user's own tray prop, and trigger the 1st-person item motion rig for the player
    if (B.sceneReady && B.scene && B.scene.pulseItem) B.scene.pulseItem(key, isP ? 'player' : 'opp');

    if (key === 'magnifier') {
      if (isP) {
        B.peeked = B.shells[0];
        B.log.unshift(`돋보기: 다음 탄은 ${shellName(B.peeked)}!`);
        showSubtitle(`현재 탄은… ${B.peeked === 'L' ? '실탄이다.' : '공탄이다.'}`, 3000);
        audio.peek();
        try { if (B.sceneReady && B.scene && B.scene.peekShell) B.scene.peekShell(B.peeked); } catch (_) {}
      } else {
        // v2.6 #32909: the dealer's magnifier read is PRIVATE to the dealer — the player ONLY sees the motion
        // and a neutral line; the LIVE/BLANK result must never appear on the player's screen (no shell close-up).
        B.dpeek = B.shells[0];
        B.log.unshift('딜러가 돋보기를 사용했습니다.');
        showSubtitle('딜러가 현재 탄을 확인했다.', 2200);
        audio.peek();
      }
      renderArena();
      if (!(await scope.wait(700))) return { ejectedLast: false };
    } else if (key === 'drink') {
      const ej = B.shells.shift();
      if (B.scene && B.sceneReady) B.scene.ejectShell(ej);
      B.stats.ejected += 1;
      B.remaining[ej === 'L' ? 'live' : 'blank'] -= 1;
      B.peeked = null;
      B.dpeek = null;
      afterShellShift();
      B.log.unshift(isP ? `음료 캔: ${shellName(ej)} 1발을 배출했습니다!` : '딜러가 음료 캔으로 탄 1발을 배출했습니다.');
      B.lastEvent = { kind: 'eject', seq: ++B.evSeq, shell: ej };
      audio.beer();
      renderArena();
      if (isP) showSubtitle(`${ej === 'L' ? '실탄' : '공탄'} 1발을 배출했다.`, 2200);
      if (!(await scope.wait(640))) return { ejectedLast: false };
      clearFlash();
      return { ejectedLast: B.shells.length === 0 };
    } else if (key === 'cuffs') {
      if (isP) {
        if (B.cuffed) { clearFlash(); return { ejectedLast: false }; } // #35540: 이미 SKIP 대기 중인 딜러에게 중복 사용 불가
        B.cuffed = true;
        B.log.unshift('수갑: 딜러의 다음 턴을 건너뜁니다!');
        showSubtitle('수갑 — 딜러의 다음 턴을 건너뛴다.', 2200);
      } else {
        if (B.playerCuffed) { clearFlash(); return { ejectedLast: false }; } // #35540: 이미 SKIP 대기 중인 플레이어에게 중복 사용 불가
        B.playerCuffed = true;
        B.log.unshift('딜러가 수갑을 사용했습니다 — 내 다음 턴을 건너뜁니다!');
        showSubtitle('수갑 — 내 다음 턴을 건너뛴다.', 2200);
      }
      audio.cuff();
      renderArena();
      if (!(await scope.wait(680))) return { ejectedLast: false };
    } else if (key === 'saw') {
      if (isP) {
        B.sawed = true;
        B.log.unshift('쇠톱: 다음 발사 피해가 2배!');
        showSubtitle('쇠톱 — 이번 발사 피해 ×2', 2200);
      } else if (B.dpeek === 'B') {
        // v2.9 #34864: dealer AI NEVER saws a shell it knows is BLANK
        B.log.unshift('딜러가 공탄에 쇠톱을 쓰지 않았다.');
      } else {
        B.dsawed = true;
        B.log.unshift('딜러가 쇠톱을 사용했습니다 — 다음 발사 피해 2배!');
        showSubtitle('딜러가 총신을 잘라낸다… 피해 ×2', 2200);
      }
      audio.saw();
      renderArena();
      if (!(await scope.wait(700))) return { ejectedLast: false };
    } else if (key === 'charge') {
      // v3.1 #35954: 요청한 순서 — ① 정면 플레이 카메라에서 회복 아이템 1인칭 모션 완료 → ② 왼쪽 MasterView CRT로 줌인
      // → ③ 모니터 HP 충전 점등 + 회복 SFX → ④ 정면 카메라로 부드럽게 복귀.
      if (isP) {
        try { await (B.sceneReady && B.scene && B.scene.waitItemMotionDone ? B.scene.waitItemMotionDone('charge', 9000) : scope.wait(700)); } catch (_) {}
      } else if (!(await scope.wait(900))) return { ejectedLast: false };
      if (!scope.alive) return { ejectedLast: false };
      if (healBlocked(who)) {
        // v2.9 #34908: R3 HP ≤ 2 (defibrillator offline) → healing is COMPLETELY blocked (+0)
        if (B.round >= 3) B.blackout[who] = true;
        B.log.unshift(isP ? `구급함: 회복 불가 — HP +0 (${B.hp.player}/${B.maxHp})` : `딜러가 구급함을 썼지만 회복 불가 — HP +0 (${B.hp.dealer}/${B.maxHp})`);
        showSubtitle('제세동기 오프라인 — 회복 불가 (HP +0)', 2000);
        try { audio.error(); } catch (_) {}
        renderArena();
        if (!(await scope.wait(560))) return { ejectedLast: false };
        clearFlash();
        return { ejectedLast: false, healBlocked: true };
      }
      // ② zoom to the left CRT, then ③ show the HP bolt charge + heal SFX on the monitor
      if (B.sceneReady && B.scene && B.scene.focusMonitor) { try { B.scene.focusMonitor(2.0); } catch (_) {} }
      if (!(await scope.wait(520))) return { ejectedLast: false };
      B.hp[who] = Math.min(B.maxHp, B.hp[who] + 1);
      B.healPulse = { who, seq: ++B.evSeq };
      B.log.unshift(isP ? `충전팩: HP +1 회복 (${B.hp[who]}/${B.maxHp})` : `딜러가 충전팩으로 HP +1 회복 (${B.hp.dealer}/${B.maxHp})`);
      audio.healCharge();
      if (B.sceneReady && B.scene && B.scene.heal) B.scene.heal(who);
      renderArena();
      if (isP) showSubtitle(`충전팩 — HP 회복 (${B.hp[who]}/${B.maxHp})`, 1800);
      if (!(await scope.wait(1000))) return { ejectedLast: false };
      B.healPulse = null;
      renderArena();
      // ④ monitorFocus finishes away → camera glides back to the front table view
      if (!(await scope.wait(460))) return { ejectedLast: false };
    } else if (key === 'invert') {
      B.inverted = true; // v2.7 #33607: counts masked as LIVE ?? / BLANK ?? until the next reload
      if (B.shells.length) {
        const old = B.shells[0];
        const neu = old === 'L' ? 'B' : 'L';
        B.shells[0] = neu;
        if (old === 'L') { B.remaining.live -= 1; B.remaining.blank += 1; }
        else { B.remaining.blank -= 1; B.remaining.live += 1; }
        if (B.peeked) B.peeked = B.peeked === 'L' ? 'B' : 'L';
        if (B.dpeek) B.dpeek = B.dpeek === 'L' ? 'B' : 'L';
        if (B.prediction && B.prediction.idx === 0) B.prediction.type = B.prediction.type === 'L' ? 'B' : 'L';
        if (B.dpredict && B.dpredict.idx === 0) B.dpredict.type = B.dpredict.type === 'L' ? 'B' : 'L';
        B.log.unshift(isP ? `반전기: 이번 탄이 ${shellName(neu)}(으)로 반전!` : '딜러가 반전기를 사용했습니다 — 탄 종류가 뒤바뀌었습니다.');
        showSubtitle('반전기 — 이번 탄의 실탄↔공탄이 뒤바뀐다.', 2300);
      }
      audio.invert();
      renderArena();
      if (!(await scope.wait(760))) return { ejectedLast: false };
    } else if (key === 'phone') {
      const len = B.shells.length;
      // v2.4 #31045: strictly index the remaining UNFIRED shells (0-based from the current front shell)
      const idx = len <= 1 ? 0 : randBelow(len);
      const type = B.shells[idx];
      const phrase = phonePhrase(idx, type, len);
      if (isP) {
        B.prediction = { idx, type };
        B.log.unshift(`예언폰: ${phrase}`);
        showSubtitle(phrase, 4200);
      } else {
        B.dpredict = { idx, type };
        B.log.unshift(`딜러가 예언폰을 사용했습니다 — ${idx === 0 ? '바로 다음 탄' : `앞으로 ${idx + 1}번째 탄`}을 안다.`);
      }
      audio.phone();
      renderArena();
      if (!(await scope.wait(840))) return { ejectedLast: false };
    } else if (key === 'pill') {
      // v2.8 유효기간 지난 약 — 50% +2 HP (cap maxHp) / 50% −1 HP (HP === 0 → immediate loss, NO revive)
      // v2.9 #34908: R3 HP ≤ 2 (defibrillator offline) → the +2 HEAL is blocked (+0); the −1 side effect still applies
      // v3.1 #35954: the +2 heal follows the same order — 1st-person pill motion → CRT zoom → HP charge + SFX → return.
      const good = randBelow(2) === 0;
      if (good) {
        if (isP) {
          try { await (B.sceneReady && B.scene && B.scene.waitItemMotionDone ? B.scene.waitItemMotionDone('pill', 9000) : scope.wait(800)); } catch (_) {}
        } else if (!(await scope.wait(800))) return { ejectedLast: false };
        if (!scope.alive) return { ejectedLast: false };
        if (healBlocked(who)) {
          if (B.round >= 3) B.blackout[who] = true;
          B.log.unshift(isP ? `유효기간 지난 약: 효과 발동? 회복 차단 — HP +0 (${B.hp.player}/${B.maxHp})` : `딜러가 유효기간 지난 약을 삼켰지만 회복 불가 — HP +0 (${B.hp.dealer}/${B.maxHp})`);
          showSubtitle(isP ? '회복 차단 — HP +0' : '딜러 유효기간 지난 약 — 회복 차단 HP +0', 2100);
          try { audio.error(); } catch (_) {}
          renderArena();
          if (!(await scope.wait(640))) return { ejectedLast: false };
        } else {
          if (B.sceneReady && B.scene && B.scene.focusMonitor) { try { B.scene.focusMonitor(2.0); } catch (_) {} }
          if (!(await scope.wait(520))) return { ejectedLast: false };
          B.hp[who] = Math.min(B.maxHp, B.hp[who] + 2);
          B.healPulse = { who, seq: ++B.evSeq };
          B.log.unshift(isP ? `유효기간 지난 약: 효과 발동! HP +2 (${B.hp.player}/${B.maxHp})` : `딜러가 유효기간 지난 약을 삼켰다 — HP +2 (${B.hp.dealer}/${B.maxHp})`);
          audio.pillGood();
          if (B.sceneReady && B.scene && B.scene.heal) B.scene.heal(who);
          if (isP) recordMissionEvent(state, 'pill_heal', { mode: 'solo' });
          renderArena();
          showSubtitle(isP ? `유효기간 지난 약 — 효과 발동! HP +2 (${B.hp.player}/${B.maxHp})` : '딜러 유효기간 지난 약 — HP +2', 2100);
          if (!(await scope.wait(1000))) return { ejectedLast: false };
          B.healPulse = null;
          renderArena();
          if (!(await scope.wait(460))) return { ejectedLast: false };
        }
      } else {
        // v2.9.1 #35138: expired-medicine side effect (−1 HP) reads exactly like taking a live shell:
        // dealer → recoil & slump back under the table · player → blackout → white shock flash (or blackout → defeat at 0 HP)
        B.hp[who] = Math.max(0, B.hp[who] - 1);
        B.log.unshift(isP ? `유효기간 지난 약: 부작용! HP -1 (${B.hp.player}/${B.maxHp})` : `딜러가 유효기간 지난 약을 삼켰다 — 부작용! HP -1 (${B.hp.dealer}/${B.maxHp})`);
        B.hitPulse = { who, dmg: 1, saw: false, seq: ++B.evSeq };
        B.lastEvent = { kind: 'live', seq: ++B.evSeq, shooter: who, target: who, dmg: 1, pill: true };
        // v3.1 #35786: expired-medicine −1 HP is NOT a gunshot — real electric/os-collision CC0 only, zero gunfire SFX.
        audio.pillBad();
        fx.flash('crimson-edge'); fx.shake('lg'); fx.hitstop(80);
        if (who === 'dealer') {
          if (B.sceneReady && B.scene && B.scene.dealerHit) { try { B.scene.dealerHit({ isShot: false }); } catch (_) {} }
          if (B.hp.dealer <= 0 && B.sceneReady && B.scene && B.scene.dealerSink) { try { B.scene.dealerSink(true); } catch (_) {} }
          try { audio.crash(); } catch (_) {}
          try { audio.cutForHit(0.85, { fadeOut: 0.12, fadeIn: 0.95, heartbeat: false }); } catch (_) {}
          renderArena();
          showSubtitle(isP ? `유효기간 지난 약 — 부작용! HP -1 (${B.hp.player}/${B.maxHp})` : '딜러 유효기간 지난 약 — 부작용! HP -1', 2300);
          if (!(await scope.wait(1040))) return { ejectedLast: false };
          B.hitPulse = null;
          if (B.hp[who] <= 0) { clearFlash(); return { ejectedLast: false, diedByPill: who }; }
          checkBlackout(who); // R3 HP ≤ 2 reached via pill side effect → defib offline + healing locked
          renderArena();
        } else {
          renderArena();
          showSubtitle(isP ? `유효기간 지난 약 — 부작용! HP -1 (${B.hp.player}/${B.maxHp})` : '딜러 유효기간 지난 약 — 부작용! HP -1', 2300);
          if (!(await scope.wait(560))) return { ejectedLast: false };
          B.hitPulse = null;
          if (B.hp[who] <= 0) {
            triggerHitBlackout(1500);
            renderArena();
            if (!(await scope.wait(700))) return { ejectedLast: false };
            clearFlash();
            return { ejectedLast: false, diedByPill: who };
          }
          // survived: same blackout → defibrillator white-flash → back to the table as a surviving gunshot
          const dramaOk = await playerHitDrama();
          if (!dramaOk) return { ejectedLast: false };
          B.phase = 'player'; B.turn = 'player';
          checkBlackout(who);
          renderArena();
          if (!(await scope.wait(160))) return { ejectedLast: false };
        }
      }
    } else if (key === 'steal') {
      renderArena();
      await scope.wait(240);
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
  // v3.2.4 (#37282): SKIP 대기 중인 딜러에게는 수갑을 중복으로 얹을 수 없다 (#35540) — 스틸칩 후보에서도 제외해
  // 스틸칩이 '아무 일도 없이' 소모되고 상대 수갑만 사라지는 낭비를 막는다.
  function stealableForPlayer() {
    return stealableKeys(B.ditems).filter((k) => !(k === 'cuffs' && B.cuffed));
  }

  // v2.9 #34864: is it safe for the dealer AI to take a saw right now (it will only ever fire it at the player)?
  function dealerSawSafe() {
    if (B.dpeek === 'L') return true;
    if (B.dpeek === 'B') return false;
    const o = odds();
    if (o.total > 0 && o.live === o.total) return true; // every remaining shell is certainly LIVE
    if (B.diff === 'hard' || B.diff === 'hardcore') return dealerFrontKnown(o) === 'L';
    return false;
  }

  async function useSteal(who, chosenKey = null) {
    const victim = otherOf(who);
    const vinv = invOf(victim);
    const inv = invOf(who);
    if (inv.steal <= 0) return false;
    const keys = stealableKeys(vinv);
    if (!keys.length) return false;
    // v2.9 #34864: dealer AI NEVER steals the handsaw unless the front shell is certainly LIVE
    // (stealing applies the item immediately — a stolen saw on a known BLANK made the dealer saw & self-shoot a blank).
    let pool = keys;
    if (who === 'dealer') {
      pool = keys.filter((k) => (k !== 'saw' || dealerSawSafe()) && !(k === 'cuffs' && B.playerCuffed));
      if (!pool.length) return false;
    } else {
      // v3.2.4 (#37282): 이미 수갑이 걸린 딜러의 수갑은 훔쳐도 적용되지 않으므로 후보에서 제외 (스틸칩 소모 방지)
      pool = keys.filter((k) => !(k === 'cuffs' && B.cuffed));
      if (!pool.length) return false;
    }
    // v2.1: the player picks the exact opponent item to steal (dealer AI still picks its own best target)
    const stolen = chosenKey && pool.includes(chosenKey) ? chosenKey : pick(pool);
    inv.steal -= 1;
    // free the steal-chip's own slot on the thief (fixed-slot trays #31034)
    const thiefSlots = who === 'player' ? B.itemSlots : B.dealerSlots;
    const tsi = thiefSlots.indexOf('steal');
    if (tsi >= 0) thiefSlots[tsi] = null;
    vinv[stolen] -= 1;
    // free ONLY the stolen item's own slot on the victim
    const victimSlots = victim === 'player' ? B.itemSlots : B.dealerSlots;
    const vsi = victimSlots.indexOf(stolen);
    if (vsi >= 0) victimSlots[vsi] = null;
    B.log.unshift(`${who === 'player' ? '스틸칩' : '딜러 스틸칩'}: ${victim === 'player' ? '내' : '딜러'} ${ITEMS[stolen].name}을(를) 훔쳐 즉시 사용!`);
    if (who === 'player') {
      recordMissionEvent(state, 'steal_use', { mode: 'solo' });
      // v3.5 (#38965): 전적 리포트 — 도구별 사용 횟수 (스틸칩)
      try { state.recordCombat({ item: 'steal' }); } catch (_) {}
    }
    showSubtitle(`스틸칩 — ${ITEMS[stolen].name}을(를) 훔쳐 사용한다.`, 2300);
    audio.steal();
    audio.chipCascade();
    renderArena();
    if (!(await scope.wait(520))) return false;
    const res = await applyItemEffect(who, stolen, { stolen: true });
    return res;
  }

  // ---------------- PLAYER ACTIONS ----------------

  function canUseItem(key) {
    if (B.phase !== 'player' || B.busy || B.shells.length === 0) return false;
    if (B.crateWaiting || B.drawActive) return false; // v3.2.1 (#37099): crate waiting / opening → items locked
    if (dailyIs('one_tool_turn') && (B.toolsThisTurn || 0) >= 1) return false; // v3.4 한 턴에 도구 1개 제한
    if (B.items[key] <= 0) return false;
    if (key === 'magnifier' && B.peeked) return false;
    if (key === 'cuffs' && B.cuffed) return false;
    if (key === 'saw' && B.sawed) return false;
    if (key === 'charge') {
      if (B.hp.player >= B.maxHp) return false;
      if (healBlocked('player')) return false; // v2.9 #34908: R3 HP ≤ 2 → defib offline, no healing
    }
    if (key === 'steal' && stealableForPlayer().length === 0) return false;
    return true;
  }

  function itemDisableReason(key) {
    if (dailyIs('one_tool_turn') && (B.toolsThisTurn || 0) >= 1) return '이번 턴 도구 1개 제한 — 이미 사용함';
    if (B.items[key] <= 0) return '보유 도구 없음';
    if (key === 'magnifier' && B.peeked) return '이미 이번 탄을 확인함';
    if (key === 'cuffs' && B.cuffed) return 'SKIP 대기 — 이미 다음 턴이 저지된 대상입니다';
    if (key === 'saw' && B.sawed) return '이미 쇠톱 장착됨';
    if (key === 'charge') {
      if (healBlocked('player')) return '제세동기 오프라인 · 회복 불가';
      if (B.hp.player >= B.maxHp) return 'HP가 이미 가득 참';
    }
    if (key === 'steal') {
      if (stealableKeys(B.ditems).length === 0) return '훔칠 상대 도구 없음';
      if (stealableForPlayer().length === 0) return 'SKIP 대기 — 상대가 이미 수갑 적용 중 (중복 불가)';
    }
    return '';
  }

  // v3.2 #36281: 1턴 12초 타임어택 — timer pauses during animations (busy / tension / non-player phases)
  function addTurnTimer(sec) {
    if (!B.turnTimer) return;
    B.turnTimer.remain = Math.min(60, Math.max(0, B.turnTimer.remain + sec));
    B.turnTimer.last = performance.now();
    const el = root.querySelector('#bsTurnTimer');
    if (el) { el.textContent = `⏱ ${B.turnTimer.remain.toFixed(1)}s`; el.classList.toggle('low', B.turnTimer.remain <= 3); }
  }
  function turnTimerTick() {
    const T = B.turnTimer;
    if (!T) return;
    const paused = B.phase !== 'player' || B.turn !== 'player' || B.busy || B.tension || B.victoryHold || B.settled;
    const now = performance.now();
    if (paused) { T.last = now; return; }
    const dt = Math.min(0.4, Math.max(0, (now - (T.last || now)) / 1000));
    T.last = now;
    T.remain = Math.max(0, T.remain - dt);
    const el = root.querySelector('#bsTurnTimer');
    if (el) { el.textContent = `⏱ ${T.remain.toFixed(1)}s`; el.classList.toggle('low', T.remain <= 3); }
    if (T.remain <= 0) expireTurnTimer();
  }
  function expireTurnTimer() {
    if (!dailyIs('time_12s')) return;
    if (B.phase !== 'player' || B.turn !== 'player' || B.busy || B.tension || B.settled) return;
    B.turnTimer = null;
    B.shotSeq += 1;
    B.aimSelect = false;
    B.selectedItem = null;
    B.stealMode = false;
    if (B.sceneReady && B.scene) { try { B.scene.setAimSelect(false); B.scene.setSelectedItem(null); B.scene.setStealPick(false); } catch (_) {} }
    B.log.unshift('시간 초과! 12초 제한 — 턴을 넘긴다.');
    B.lastEvent = { kind: 'skip', seq: ++B.evSeq, who: 'player' };
    B.phase = 'anim';
    B.turn = 'dealer';
    renderArena();
    showSubtitle('시간 초과 — 턴을 넘긴다.', 1900);
    try { audio.error(); } catch (_) {}
    scope.wait(820).then((ok) => { if (ok && B.phase === 'anim') beginTurn('dealer'); });
  }
  let turnTimerIv = 0;
  try { turnTimerIv = setInterval(turnTimerTick, 100); scope.add(() => clearInterval(turnTimerIv)); } catch (_) {}

  async function usePlayerItem(key, chosenKey = null) {
    if (key !== 'steal' && B.selectedItem) clearItemSelection();
    if (!canUseItem(key)) return;
    if (key === 'steal') {
      if (chosenKey === null) { enterStealMode(); return; }
    }
    audio.click();
    // v3.2 #36281: 아이템 사용 시 타이머 +4초 연장
    addTurnTimer(4);
    if (key === 'steal') B.scene && B.scene.pulseItem('steal', 'player');
    if (key === 'steal') {
      B.busy = true;
      const res = await useSteal('player', chosenKey);
      B.busy = false;
      if (!scope.alive) return;
      if (res && res.ejectedLast && B.hp.player > 0 && B.hp.dealer > 0) {
        const ok = await runReload(false);
        if (ok) beginTurn('player');
      } else renderArena();
      return;
    }
    B.busy = true;
    renderArena();
    const res = await applyItemEffect('player', key);
    B.busy = false;
    if (!scope.alive) return;
    if (res && res.diedByPill === 'player') {
      // v2.8: HP === 0 by expired medicine → immediate defeat (no revive, no defib flash)
      B.stats.deaths += 1;
      B.log.unshift('유효기간 지난 약의 부작용으로 쓰러졌다.');
      renderArena();
      endGameLose();
      return;
    }
    if (res && res.ejectedLast && B.hp.player > 0 && B.hp.dealer > 0) {
      const ok = await runReload(false);
      if (ok) beginTurn('player');
    } else renderArena();
  }

  function playerShoot(target) {
    // v2.4 #31953/#31983: strict turn-ownership gate — a shot can only start when it is really the player's turn
    // (phase 'player', player's turn, not busy, no shot already in flight) and the aim select is open.
    if (B.phase !== 'player' || B.turn !== 'player' || B.busy || B.tension || B.shells.length === 0) return;
    resolveShot('player', target);
  }

  // ---------------- DEALER AI ----------------

  async function scheduleDealer() {
    // v2.1 calmer, suspenseful dealer beat
    if (!(await scope.wait(1150 + randInt(420)))) return;
    if (B.phase !== 'dealer' || !B.dealerThink) return;
    B.dealerThink = false;
    dealerStep();
  }

  // v2.9.1 #35091: dealer AI decision core — pure & QA-drivable.
  //   easy ×0.8  · 기존 실수 곡선 유지 (32%) · 확정 LIVE/BLANK 읽기는 항상 존중
  //   normal ×1.0 · 기존 실수 곡선 유지 (20%)
  //   hard ×1.5  · 의도적 실수 3% · magnifier/phone 선판독 → 남은 탄 확률 추론 → invert+saw 콤보 → 확정 LIVE에 cuffs·saw·조준
  //   hardcore ×2.5 · 의도적 실수 0% · 예언폰 인덱스 + 반전기 패리티 + drink 배출 반영 추론 · 킬각(상대 HP ≤ 2) saw/cuffs 최우선 연타 · 스틸칩 우선순위
  const MISTAKE_P = { easy: 0.32, normal: 0.20, hard: 0.03, hardcore: 0 };
  // v3.3 internal: high-stakes table brain level (never surfaced in UI / notes)
  //   0 = GENERAL (original logic, byte-for-byte behaviour) · 1 = 50K table · 2 = 200K table
  const tierBrainLevel = () => (B.tier === 'high' ? 2 : B.tier === 'vip' ? 1 : 0);
  function dealerFrontKnown(o) {
    if (B.dpeek === 'L' || B.dpeek === 'B') return B.dpeek;
    if (o.live === 0 && o.total > 0) return 'B';
    if (o.blank === 0 && o.total > 0) return 'L';
    // 예언폰 추론: 미래 위치(idx)의 탄이 알려졌을 때, 그 밖의 미지 탄이 모두 같은 종류뿐이면 앞 탄은 확정
    const dp = B.dpredict;
    if (dp && (B.diff === 'hard' || B.diff === 'hardcore')) {
      if (tierBrainLevel() && dp.idx === 0) return dp.type; // exact index read on the high-stakes tables
      const liveEx = o.live - (dp.type === 'L' ? 1 : 0);
      const blankEx = o.blank - (dp.type === 'B' ? 1 : 0);
      if (liveEx <= 0) return 'B';
      if (blankEx <= 0) return 'L';
    }
    return null;
  }
  // v2.9.1 #35091: 스틸칩 우선순위 — 저체력 charge · 확정 LIVE saw/cuffs · 정보 부족 magnifier/phone · 그 외 위협(수갑·반전기·음료)
  function dealerStealPick(front) {
    const keys = stealableKeys(B.items);
    if (!keys.length) return null;
    const hc = B.diff === 'hardcore';
    const lv = tierBrainLevel();
    const pref = [];
    if (lv >= 1) {
      // v3.3 internal: cuffs → saw → medkit → magnifier → inverter → phone → drink (guards below still apply)
      pref.push('cuffs', 'saw', 'charge', 'magnifier', 'invert', 'phone', 'drink', 'pill');
      if (lv >= 2 && B.hp.dealer <= 2 && !healBlocked('dealer')) pref.unshift('charge');
    } else {
      if (B.hp.dealer < B.maxHp && !healBlocked('dealer')) pref.push('charge');
      if (front === 'L') pref.push('saw', 'cuffs');
      if (front === 'B') pref.push('invert');
      if (!front) pref.push('magnifier', 'phone');
      if (hc) pref.push('saw', 'cuffs', 'invert');
      pref.push('cuffs', 'invert', 'drink', 'magnifier', 'phone', 'pill');
    }
    for (const k of pref) {
      if (!keys.includes(k)) continue;
      if (k === 'saw' && !dealerSawSafe()) continue;
      if (k === 'cuffs' && B.playerCuffed) continue; // #35540: already SKIP-pending target is never re-cuffed
      if (k === 'charge' && (B.hp.dealer >= B.maxHp || healBlocked('dealer'))) continue;
      return k;
    }
    return null;
  }
  // v3.3 internal: high-stakes table decision layer (50K → lv 1 · 200K → lv 2). Returns an item plan or null
  // (null → the caller falls through to the shooting choice, which also uses the tier thresholds).
  function dealerTierPlan(o, d, lv, rnd, out) {
    const curDmg = B.dsawed ? 2 : 1;
    const front = out.front;
    const pHp = B.hp.player, dHp = B.hp.dealer, maxHp = B.maxHp;
    // 1) heal timing — charge first; pill only as a crisis gamble (hp ≤ 2) and never against the R3 ≤2 heal lock
    if (d.charge > 0 && dHp < maxHp && !healBlocked('dealer')) return Object.assign(out, { action: 'item', key: 'charge' });
    if (d.pill > 0 && !healBlocked('dealer') && dHp >= 2 && dHp < maxHp) {
      if (lv >= 2 ? dHp <= 2 : (dHp <= 2 || d.charge === 0)) return Object.assign(out, { action: 'item', key: 'pill' });
    }
    // 2) steal chip — tier priority (saw-safe / already-cuffed guards live inside dealerStealPick)
    if (d.steal > 0) {
      const pickSteal = dealerStealPick(front);
      if (pickSteal) return Object.assign(out, { action: 'item', key: 'steal', stealKey: pickSteal });
    }
    // 3) information first — magnifier on an unknown shell, phone to pin an exact index
    if (d.magnifier > 0 && !front && o.live > 0 && o.blank > 0) return Object.assign(out, { action: 'item', key: 'magnifier' });
    if (d.phone > 0 && !front && !B.dpredict && o.total > 1) return Object.assign(out, { action: 'item', key: 'phone' });
    if (front === 'L') {
      // confirmed LIVE — saw whenever it changes the damage math, cuffs when another turn is still needed
      if (d.saw > 0 && !B.dsawed) {
        const lethalWithSaw = pHp > curDmg;
        const leavesKillRange = pHp > curDmg + 1;
        if (lethalWithSaw || (lv >= 2 && leavesKillRange)) return Object.assign(out, { action: 'item', key: 'saw' });
      }
      if (d.cuffs > 0 && !B.playerCuffed && pHp > (B.dsawed ? 2 : 1)) return Object.assign(out, { action: 'item', key: 'cuffs' });
      return Object.assign(out, { action: 'shoot', target: 'player' });
    }
    if (front === 'B') {
      // confirmed BLANK — never a saw here. inverter only when the flip buys a kill line or a real EV swing
      const sawReady = d.saw > 0 || B.dsawed;
      const killAfterFlip = sawReady ? pHp <= 2 : pHp <= 1;
      const pressureFlip = lv >= 2 && pHp <= 2;
      const evFlip = lv >= 2 && o.blank > o.live;
      if (d.invert > 0 && (killAfterFlip || pressureFlip || evFlip)) return Object.assign(out, { action: 'item', key: 'invert' });
      if (d.drink > 0 && o.total > 1) return Object.assign(out, { action: 'item', key: 'drink' });
      return Object.assign(out, { action: 'shoot', target: 'dealer' });
    }
    // unknown front — tuned probability gates
    if (lv >= 2) {
      if (d.cuffs > 0 && !B.playerCuffed && pHp > curDmg && o.p >= 0.45) return Object.assign(out, { action: 'item', key: 'cuffs' });
      if (d.saw > 0 && !B.dsawed && pHp > curDmg && o.p >= 0.62) return Object.assign(out, { action: 'item', key: 'saw' });
    } else {
      if (d.cuffs > 0 && !B.playerCuffed && pHp > curDmg && o.p >= 0.5) return Object.assign(out, { action: 'item', key: 'cuffs' });
      if (d.saw > 0 && !B.dsawed && pHp > curDmg && o.p >= 0.68) return Object.assign(out, { action: 'item', key: 'saw' });
    }
    void rnd;
    return null;
  }
  function dealerDecide({ rnd = Math.random } = {}) {
    const o = odds();
    const d = B.ditems;
    const diff = B.diff || 'normal';
    const easy = diff === 'easy', normal = diff === 'normal', hard = diff === 'hard', hardcore = diff === 'hardcore';
    const lv = tierBrainLevel();
    const mp = MISTAKE_P[diff] === undefined ? 0.2 : MISTAKE_P[diff];
    const madeMistake = lv >= 2 ? false : lv === 1 ? (rnd() < 0.01) : (hardcore ? false : (rnd() < mp)); // 하드코어: 의도적 실수 0%
    const out = { diff, madeMistake, action: null, key: null, target: null, stealKey: null, front: dealerFrontKnown(o) };
    const skipItems = madeMistake;
    const front = out.front;
    const k2 = B.dpeek;
    if (!skipItems) {
      if (lv >= 1) {
        const tp = dealerTierPlan(o, d, lv, rnd, out);
        if (tp) return tp;
      } else {
      const canHeal = d.charge > 0 && B.hp.dealer < B.maxHp && !healBlocked('dealer');
      const comboGate = normal ? rnd() < 0.85 : true;
      // 1) 회복 최우선 (R3 HP ≤ 2 차단 규칙 유지)
      if (canHeal && (hard || hardcore || rnd() < (easy ? 0.55 : 0.85))) return Object.assign(out, { action: 'item', key: 'charge' });
      if (d.pill > 0 && !healBlocked('dealer') && B.hp.dealer >= 2 && B.hp.dealer < B.maxHp && (hard || hardcore || rnd() < (easy ? 0.3 : 0.55))) return Object.assign(out, { action: 'item', key: 'pill' });
      // 2) 정보 확보 — 돋보기 선사용 (확정 전 탄이 아직 없을 때)
      if (d.magnifier > 0 && !front && o.live > 0 && o.blank > 0 && (hard || hardcore || rnd() < (easy ? 0.5 : 0.85))) return Object.assign(out, { action: 'item', key: 'magnifier' });
      // 3) 스틸칩 — hard/hardcore 은 가치 있는 표적만 골라 즉시 사용
      const stealPick = dealerStealPick(front);
      const dStealKeys = stealableKeys(B.items).filter((k) => k !== 'saw' || dealerSawSafe());
      if (d.steal > 0 && dStealKeys.length > 0) {
        if (hardcore) { if (stealPick) return Object.assign(out, { action: 'item', key: 'steal', stealKey: stealPick }); }
        else if (hard) { if (stealPick) return Object.assign(out, { action: 'item', key: 'steal', stealKey: stealPick }); }
        else if (B.hp.dealer < B.maxHp ? rnd() < 0.6 : rnd() < (easy ? 0.25 : 0.6)) return Object.assign(out, { action: 'item', key: 'steal' });
      }
      if (hard || hardcore) {
        const curDmg = B.dsawed ? 2 : 1;
        // 4) 확정 LIVE — 킬각/콤보 후 상대 조준 (쇠톱은 절대 공탄에 쓰지 않음)
        if (front === 'L') {
          if (d.saw > 0 && !B.dsawed && B.hp.player > curDmg && (hardcore || rnd() < 0.85)) return Object.assign(out, { action: 'item', key: 'saw' });
          if (d.cuffs > 0 && !B.playerCuffed && B.hp.player > (B.dsawed ? 2 : 1)) return Object.assign(out, { action: 'item', key: 'cuffs' });
          return Object.assign(out, { action: 'shoot', target: 'player' });
        }
        // 5) 확정 BLANK — 공탄엔 쇠톱 금지. 반전기로 킬각/콤보가 되면 뒤집고, 아니면 음료로 배출하거나 자신을 쏴 추가 턴
        if (front === 'B') {
          const killLine = B.hp.player <= 2 || ((d.saw > 0 || B.dsawed) && (d.cuffs > 0 || B.playerCuffed ? true : B.hp.player <= 2));
          if (d.invert > 0 && (hardcore ? killLine : B.hp.player <= 2)) return Object.assign(out, { action: 'item', key: 'invert' });
          if (d.drink > 0 && o.total > 1) return Object.assign(out, { action: 'item', key: 'drink' });
          if (d.invert > 0 && hard) return Object.assign(out, { action: 'item', key: 'invert' });
          return Object.assign(out, { action: 'shoot', target: 'dealer' });
        }
        // 6) 미확정 — 예언폰으로 남은 탄 추적 (앞 탄 추론 가능)
        if (d.phone > 0 && !B.dpredict && o.total > 1) return Object.assign(out, { action: 'item', key: 'phone' });
        // 확률이 높을 때만 수갑 (상대를 쏠 계획일 때)
        if (d.cuffs > 0 && !B.playerCuffed && o.p >= 0.5 && B.hp.player > curDmg) return Object.assign(out, { action: 'item', key: 'cuffs' });
        if (d.saw > 0 && !B.dsawed && o.p >= 0.75 && B.hp.player > curDmg && hardcore) return Object.assign(out, { action: 'item', key: 'saw' });
      } else {
        // easy / normal 레거시 아이템 순서 (확정 읽기 존중)
        if (d.saw > 0 && !B.dsawed && comboGate && (k2 === 'L' || (!k2 && o.total > 0 && o.live === o.total)) && rnd() < (easy ? 0.5 : 0.8)) return Object.assign(out, { action: 'item', key: 'saw' });
        if (d.cuffs > 0 && !B.playerCuffed && B.hp.player > 0 && comboGate && rnd() < (easy ? 0.4 : normal ? 0.6 : 0.8)) return Object.assign(out, { action: 'item', key: 'cuffs' });
        if (d.invert > 0 && k2 === 'B' && B.hp.player <= 2) return Object.assign(out, { action: 'item', key: 'invert' });
        if (d.drink > 0 && k2 === 'B' && rnd() < 0.7) return Object.assign(out, { action: 'item', key: 'drink' });
        if (d.invert > 0 && k2 === 'B' && rnd() < 0.8) return Object.assign(out, { action: 'item', key: 'invert' });
        if (d.phone > 0 && !k2 && o.total > 1 && !B.dpredict && rnd() < (easy ? 0.4 : 0.85)) return Object.assign(out, { action: 'item', key: 'phone' });
      }
      }
    }
    const knownNow = B.dpeek;
    const frontNow = dealerFrontKnown(o);
    let target;
    const p = o.p;
    if (frontNow === 'L') target = 'player';
    else if (frontNow === 'B') target = 'dealer';
    else if (madeMistake) target = rnd() < 0.5 ? 'player' : 'dealer';
    else if (lv >= 2) {
      // v3.3 internal: 200K table — ruthless EV: pressure from ≥50%, pounce on any lethal chance, gamble only when cornered
      const curDmg2 = B.dsawed ? 2 : 1;
      target = p >= 0.5 ? 'player' : 'dealer';
      if (B.hp.player <= curDmg2 && p >= 0.34) target = 'player';
      if (B.hp.player <= 2 && p >= 0.42) target = 'player';
      if (B.playerCuffed && p >= 0.4) target = 'player';
      if (B.hp.dealer === 1 && p < 0.66) target = 'dealer';
      if (B.hp.dealer === 1 && B.hp.player <= curDmg2) target = p >= 0.38 ? 'player' : 'dealer';
    } else if (lv === 1) {
      // v3.3 internal: 50K table — hard plus: slightly sharper thresholds, never reckless
      const curDmg2 = B.dsawed ? 2 : 1;
      target = p >= 0.5 ? 'player' : 'dealer';
      if (B.hp.player <= curDmg2 && p >= 0.36) target = 'player';
      if (B.hp.player <= 2 && p >= 0.42) target = 'player';
      if (B.hp.dealer === 1 && p < 0.62) target = 'dealer';
    } else if (hardcore) {
      const curDmg = B.dsawed ? 2 : 1;
      target = p >= 0.5 ? 'player' : 'dealer';
      if (B.hp.player <= curDmg && p >= 0.34) target = 'player'; // 킬각이면 낮은 확률도 노린다
      if (B.hp.player <= 2 && p >= 0.4) target = 'player';
      if (B.hp.dealer === 1 && p < 0.62) target = 'dealer';
    } else if (hard) {
      target = p >= 0.5 ? 'player' : 'dealer';
      if (B.hp.player <= 2 && p >= 0.4) target = 'player';
      if (B.hp.dealer === 1 && p < 0.58) target = 'dealer';
    } else if (normal) {
      target = p >= 0.5 ? 'player' : 'dealer';
      if (Math.abs(p - 0.5) < 0.09 && rnd() < 0.4) target = rnd() < 0.5 ? 'player' : 'dealer';
      if (B.hp.player === 1 && p >= 0.34) target = 'player';
    } else {
      if (p >= 0.5) target = rnd() < 0.85 ? 'player' : 'dealer';
      else if (p >= 0.34) target = rnd() < 0.5 ? 'player' : 'dealer';
      else target = 'dealer';
      if (B.hp.player === 1 && p >= 0.34) target = 'player';
    }
    // v2.9 #34864 HARD RULES — a sawed barrel is ONLY fired at the player. Never saw → self-shot.
    if (B.dsawed) {
      if (knownNow === 'B' || o.live === 0) {
        B.dsawed = false;
        B.log.unshift('딜러가 공탄에 쇠톱을 아꼈다.');
        if (target !== 'dealer') target = 'dealer';
      } else {
        target = 'player';
      }
    }
    return Object.assign(out, { action: 'shoot', target });
  }

  async function dealerStep() {
    if (!scope.alive || B.phase !== 'dealer' || B.hp.player <= 0 || B.hp.dealer <= 0) return;
    const plan = dealerDecide();
    B.lastDealerMistake = !!plan.madeMistake;
    if (plan.action === 'item' && plan.key) {
      // v3.4 ONE TOOL / TURN — dealer also limited to a single tool per turn; otherwise shoot
      if (!(dailyIs('one_tool_turn') && (B.toolsThisTurn || 0) >= 1)) return dealerUseItem(plan.key, plan.stealKey || null);
      return resolveShot('dealer', plan.target === 'dealer' ? 'dealer' : 'player');
    }
    if (plan.action === 'shoot') {
      // v2.9.1 #35091: hard/hardcore auto-combo — after cuffs/saw were just used, dealerStep re-enters and lands here
      return resolveShot('dealer', plan.target === 'player' ? 'player' : 'dealer');
    }
  }

  async function dealerUseItem(key, stealKey = null) {
    if (B.phase !== 'dealer') return;
    if (B.ditems[key] <= 0) return;
    // v2.9 #34864: a dealer that knows the shell is BLANK never equips the saw
    if (key === 'saw' && B.dpeek === 'B') return;
    if (key === 'cuffs' && B.playerCuffed) return; // #35540: never double-cuff an already SKIP-pending player
    audio.click();
    // v2.5 #32041: every dealer item has its own visible 3D use motion at a deliberate 0.9~1.2 s tempo
    const ITEM_LINE = {
      magnifier: ['흥미롭군.'], // v2.6 #32909: neutral line only — never hints the dealer's private read
      drink: ['한 잔의 여유지.'],
      cuffs: ['손목을 내놓아라.'],
      charge: ['아직 끝이 아니다.'],
      invert: ['뒤집어 보지.'],
      phone: ['다음 수가 들린다.'],
      steal: ['빌려 쓰겠다.'],
      saw: ['길이를 줄이지.'],
    };
    if (B.sceneReady && B.scene && B.scene.dealerAct) {
      B.scene.dealerAct(key);
      if (ITEM_LINE[key]) { const line = pick(ITEM_LINE[key]); say(line); showSubtitle(line, 1900); }
      if (!(await scope.wait(430))) return;
      if (B.phase !== 'dealer') return;
    } else {
      if (Math.random() < 0.5) say(pick(DEALER_TAUNTS.item));
      if (!(await scope.wait(520))) return;
      if (B.phase !== 'dealer') return;
    }
    if (key === 'steal') {
      const res = await useSteal('dealer', stealKey || null);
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
    if (res && res.diedByPill === 'dealer') {
      B.stats.deaths += 1;
      B.log.unshift('딜러가 유효기간 지난 약의 부작용으로 쓰러졌다.');
      renderArena();
      onDealerDown();
      return;
    }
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
    // v2.4 #31953/#32114: consume the shell & damage modifiers SYNCHRONOUSLY right here — before any await —
    // so the magazine count can never stay stale if the shot is interrupted, and an in-flight shot token
    // (shotSeq) makes sure a stale continuation can never fire a second time or act on someone else's turn.
    const myShot = ++B.shotSeq;
    // v2.7 #33800: freeze EVERYTHING shown on the CRT / HUD at the exact counters of the aim-start moment.
    // The real state below is consumed synchronously (regression-safe), but the display snapshot is released
    // only at the blast (gunfire / blank click) so the monitor can never spoil the shell before the shot.
    B.display = { remaining: Object.assign({}, B.remaining), comp: Object.assign({}, B.comp), hp: Object.assign({}, B.hp), maxHp: B.maxHp, shellsLeft: B.shells.length };
    const shell = B.shells.shift();
    const sawedShot = shooter === 'player' ? !!B.sawed : !!B.dsawed;
    let dmg = sawedShot ? 2 : 1;
    if (dailyIs('top_dmg_x3')) dmg = challengeDamage(dmg, 'top_dmg_x3');
    // v3.4 daily rules — SAW FESTIVAL (always ×2) · LOW-HP FURY (HP ≤ 2 → ×2) · CRITICAL REVERSAL (HP 1 → ×2)
    if (dailyIs('saw_festival')) dmg *= 2;
    if (dailyIs('low_hp_fury') && (B.hp[shooter] || 0) <= 2) dmg *= 2;
    if (dailyIs('crit_reversal') && (B.hp[shooter] || 0) === 1) dmg *= 2;
    if (shooter === 'player') B.sawed = false;
    else B.dsawed = false;
    B.stats.shots += 1;
    B.stats.ejected += 1;
    // v3.5 (#38965): 전적 리포트 — 샷건 명중(상대 향한 실탄) · 자공탄 성공(자기 향한 공탄) 누적 (솔로·멀티 공통)
    if (shooter === 'player') {
      try {
        state.recordCombat({
          shots: 1,
          hits: (shell === 'L' && target === 'dealer') ? 1 : 0,
          selfShots: target === 'player' ? 1 : 0,
          selfBlanks: (target === 'player' && shell === 'B') ? 1 : 0,
        });
      } catch (_) {}
    }
    B.remaining[shell === 'L' ? 'live' : 'blank'] -= 1;
    B.peeked = null;
    B.dpeek = null;
    afterShellShift();
    B.busy = true;
    B.dealerThink = false;
    clearItemSelection();
    B.stealMode = false;
    if (B.sceneReady && B.scene && B.scene.setStealPick) B.scene.setStealPick(false);
    B.aim = target;
    B.aimBy = shooter; // v2.7 #33840
    B.phase = 'anim';
    B.tension = true;
    renderArena();
    audio.tick();
    audio.thump();
    const stale = () => myShot !== B.shotSeq || !scope.alive;

    const selfShot = shooter === 'player' && target === 'player';
    // v2.6 #33159: dealer shot ORDER — (1) gun is raised & aimed the instant the shot begins,
    // (2) muzzle held dead-on for 2.1~2.25 s in tense silence (BGM ducked + heartbeat),
    // (3) only THEN the blast (LIVE recoil / BLANK click). No more "gun on the table for 2.5 s, then grab & instant shot".
    const dealerHoldMs = shooter === 'dealer' ? (target === 'player' ? 2250 : 2100) : 0;
    if (B.sceneReady && B.scene && shooter === 'dealer') {
      const durSec = dealerHoldMs / 1000 + 0.35; // keep the raised pose visible through the whole hold + blast
      if (target === 'dealer') B.scene.dealerRaise('self', durSec);
      else B.scene.dealerRaise('player', durSec);
    }
    // tense pre-shot beat; faint heartbeat + BGM micro-duck while a muzzle aims at the player (v2.5 #31899)
    if (target === 'player') {
      try { audio.heartbeatSfx(selfShot ? 'slow' : 'fast'); } catch (_) {}
      try { audio.duckBgm && audio.duckBgm(0.4, shooter === 'dealer' ? dealerHoldMs / 1000 + 0.25 : 1.5); } catch (_) {}
    }
    if (selfShot) {
      // v2.4 #31023: brief 0.55 s trembling hold with the muzzle bore staring into the camera, then click/blast
      if (!(await scope.wait(550))) return;
      audio.tick();
    } else if (shooter === 'dealer') {
      // (2) AIM HOLD — the dealer's shotgun is already up; hold the aim pose in dead silence, then fire
      if (!(await scope.wait(620))) return; if (stale()) return;
      audio.tick();
      if (!(await scope.wait(Math.max(0, dealerHoldMs - 620 - 140)))) return; if (stale()) return;
      audio.shellClick && audio.shellClick();
      if (!(await scope.wait(140))) return; if (stale()) return;
    } else {
      // player → dealer: brief raise beat
      if (!(await scope.wait(560))) return; if (stale()) return;
      audio.tick();
      if (!(await scope.wait(660))) return; if (stale()) return;
    }
    B.tension = false;
    // v2.7 #33800: EXACT blast moment — release the display snapshot so CRT / HUD numbers drop now.
    B.display = null;
    B.fireLockAt = performance.now();
    renderArena();

    const lethalToDealer = shell === 'L' && target === 'dealer' && (B.hp.dealer - dmg) <= 0;
    if (B.scene) B.scene.fire({ shell, target: target === 'player' ? 'self' : 'dealer', sawed: sawedShot, pump: shooter === 'player', lethal: lethalToDealer });

    if (shell === 'L') {
      B.hp[target] = Math.max(0, B.hp[target] - dmg);
      if (lethalToDealer && sawedShot) recordMissionEvent(state, 'saw_kill', { mode: 'solo' });
      B.hitPulse = { who: target, dmg, saw: dmg >= 2, seq: ++B.evSeq };
      B.lastEvent = { kind: 'live', seq: ++B.evSeq, shooter, target, dmg };
      if (target === 'player') say(pick(DEALER_TAUNTS.hitPlayer));
      else say(pick(DEALER_TAUNTS.hitDealer));
      B.log.unshift(`${whoEn(shooter)} → ${whoEn(target)}: LIVE! ${dmg} 피해`);
      audio.boom(dmg >= 2);
      monitorBeat(target);
      fx.flash(target === 'player' ? 'crimson-edge' : 'gold');
      fx.shake('lg');
      if (dmg >= 2) {
        fx.flash('white');
        setTimeout(() => { try { if (scope.alive) fx.shake('lg'); } catch (_) {} }, 150);
      }
      fx.hitstop(dmg >= 2 ? 110 : 80);
      const playerSurvives = target === 'player' && B.hp.player > 0;
      if (playerSurvives) {
        // v2.7 #33202: EVERY surviving hit → blackout → centered chest-front defibrillator close-up → shock → return
        renderArena();
        if (!(await playerHitDrama())) return; if (stale()) return;
        B.hitPulse = null;
        B.phase = 'anim';
        checkBlackout('player'); // R3 ≤ 2 HP → permanent defib OFFLINE warning
        renderArena();
        if (!(await scope.wait(200))) return;
        await afterShot(shooter, target, shell);
        return;
      }
      if (target === 'player') triggerHitBlackout(1500);
      // v2.3/v2.4: dealer takes a live shell → snap to the damaged face, crashes back/down under the table (0.8s silence)
      if (target === 'dealer') {
        if (B.sceneReady && B.scene && B.scene.dealerHit) { try { B.scene.dealerHit(); } catch (_) {} }
        try { audio.crash(); } catch (_) {}
        // v2.9 #34886: the lethal R3 kill no longer hard-cuts the BGM (music stays alive under the briefcase / DOUBLE OR NOTHING)
        if (lethalToDealer) { try { audio.duckBgm && audio.duckBgm(0.65, 1.4); } catch (_) {} }
        else { try { audio.cutForHit(0.85, { fadeOut: 0.12, fadeIn: 0.95, heartbeat: false }); } catch (_) {} }
        setTimeout(() => { try { if (scope.alive) fx.shake('lg'); } catch (_) {} }, 140);
      }
      renderArena();
      if (!(await scope.wait(1040))) return; if (stale()) return;
      B.hitPulse = null;
      if (B.hp[target] <= 0) {
        if (target === 'dealer') { onDealerDown(); return; }
        // v2.7 #33202/#33403: HP === 0 death — the defibrillator NEVER fires. Clean blackout → straight to defeat.
        B.stats.deaths += 1;
        endGameLose();
        return;
      }
      checkBlackout(target);
      renderArena();
      if (!(await scope.wait(300))) return; if (stale()) return;
      await afterShot(shooter, target, shell);
    } else {
      B.lastEvent = { kind: 'blank', seq: ++B.evSeq, shooter, target };
      B.log.unshift(`${whoEn(shooter)} → ${whoEn(target)}: BLANK! 철컥`);
      audio.dryFire();
      fx.flash('gold');
      if (target === shooter) {
        audio.matchPing();
        showSubtitle(shooter === 'dealer' ? '철컥 — 공탄. 한 번 더.' : '공탄 — 추가 턴!', 2000);
        if (shooter === 'dealer') say(pick(DEALER_TAUNTS.blankSelf));
      } else {
        showSubtitle('철컥 — 공탄.', 1700);
      }
      renderArena();
      if (!(await scope.wait(720))) return; if (stale()) return;
      await afterShot(shooter, target, shell);
    }
  }

  async function afterShot(shooter, target, shell) {
    if (!scope.alive || ['gameOver', 'intermission', 'double', 'intro'].includes(B.phase)) return;
    const myShot = B.shotSeq;
    // v2.7 #33840: dealer's shot is over — clear aim so the player's first-person gun never snaps to an aim pose
    B.aim = null;
    B.aimBy = null;
    // v2.4 #31983: dealer self + BLANK keeps the dealer's turn; otherwise turn passes to the opponent.
    let nextTurn = target === shooter && shell === 'B' ? shooter : otherOf(shooter);
    if (shooter === 'player' && target === 'player' && shell === 'B') recordMissionEvent(state, 'self_blank', { mode: 'solo' });

    // v2.7 #33856: cuffs grant EXACTLY ONE extra skip (max 2 consecutive turns). If the cuffed side's owner keeps the
    // turn via a self-BLANK extra turn, the cuffs are consumed right now — a single cuff can never yield a 3rd turn.
    if (nextTurn === shooter && shell === 'B') {
      if (shooter === 'player' && B.cuffed) {
        B.cuffed = false;
        B.log.unshift('수갑 해제 — 추가 턴과 함께 풀린다.');
        B.lastEvent = { kind: 'cuff-release', seq: ++B.evSeq, who: 'dealer' };
        renderArena();
      } else if (shooter === 'dealer' && B.playerCuffed) {
        B.playerCuffed = false;
        B.log.unshift('수갑 해제 — 추가 턴과 함께 풀린다.');
        B.lastEvent = { kind: 'cuff-release', seq: ++B.evSeq, who: 'player' };
        renderArena();
      }
    }

    if (B.shells.length === 0) {
      const ok = await runReload(false);
      if (!ok || myShot !== B.shotSeq) return;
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
      showSubtitle('수갑 — 딜러의 턴을 건너뛴다.', 1900);
      if (!(await scope.wait(920))) return; if (myShot !== B.shotSeq) return;
      nextTurn = 'player';
    } else if (nextTurn === 'player' && B.playerCuffed) {
      B.playerCuffed = false;
      B.log.unshift('수갑! 내 턴을 건너뜁니다.');
      B.lastEvent = { kind: 'skip', seq: ++B.evSeq, who: 'player' };
      audio.skip();
      B.phase = 'anim';
      B.turn = 'player';
      renderArena();
      showSubtitle('수갑 — 내 턴을 건너뛴다.', 1900);
      if (!(await scope.wait(920))) return; if (myShot !== B.shotSeq) return;
      nextTurn = 'dealer';
    }
    if (myShot !== B.shotSeq) return;
    beginTurn(nextTurn);
  }

  // ---------------- ROUND / SET END ----------------

  function onDealerDown() {
    B.busy = false;
    B.aim = null;
    B.tension = false;
    B.turnTimer = null;
    recordMissionEvent(state, 'round_clear', { mode: 'solo', round: B.round, diff: B.diff });
    if (B.endless) { onStageClearEndless(); return; }
    if (B.round < 3) {
      // CRT takeover beat — camera pivots onto the right-side monitor, ROUND II/III flashes,
      // HP lightning bars charge up sequentially with retro beeps (no big 2D modal popup).
      const next = B.round + 1;
      const nextCfg = getRoundCfg(next);
      const label = next === 2 ? 'ROUND II' : 'ROUND III';
      B.phase = 'intermission';
      B.intermission = null;
      say(pick(DEALER_TAUNTS.roundClear));
      renderArena();
      audio.cashout();
      if (B.sceneReady && B.scene) {
        // v2.5 #32794 (reference 4-beat round transition):
        //   1) kill shot 2) zoom onto the left CRT (DEALER HP bolts off) 3) I II ☠ + ○○○ takeover 4) back to table + subtitle
        B.scene.focusMonitor(2.4);
        setTimeout(() => {
          if (!scope.alive || B.phase !== 'intermission' || !B.scene || !B.scene.showRoundBanner) return;
          B.scene.showRoundBanner(label, nextCfg.hp, 2450);
        }, 700);
      }
      for (let i = 0; i < nextCfg.hp; i++) {
        setTimeout(() => {
          if (scope.alive) try { audio.retroBeep(i); } catch (_) {}
        }, 980 + i * 190);
      }
      setTimeout(() => {
        if (!scope.alive || B.phase !== 'intermission') return;
        B.skipIntro = true;
        startRound(next);
        // stage 4: camera returns to the table, black-bar mono subtitle announces the new round
        setTimeout(() => {
          if (scope.alive) showSubtitle(next === 3 ? 'ROUND III START · 3라운드 시작 — 최후의 라운드' : 'ROUND II START · 2라운드 시작', 2400);
        }, 320);
      }, 1900);
    } else if (B.hp.player > 0) {
      // v2.5 #32166/#32228: Cleared Round 3 → darkness + twin spotlights → closed cash briefcase slides in →
      // camera close-up → [ 클릭하여 열기 ] → latch '찰칵' real CC0 SFX & lid opens → $100 stacks → settlement.
      // #31724: clearing R3 marks this difficulty as cleared (easy+normal+hard ⇒ hardcore unlocked).
      const newly = state.markDifficultyCleared(B.diff);
      if (newly && !B.daily) {
        const hc = state.hardcoreUnlocked();
        toast(hc ? '하드코어 난이도 해금! (PRE-GAME WAIVER에서 선택)' : `${DIFF_KR[B.diff] || B.diff} 난이도 클리어 기록 저장`, 'gold', 2600);
      }
      // v3.2 #36281: daily challenge R3 clear — first clear of the day grants the big chip reward + limited title
      if (B.daily && !B.challengeReward) {
        try {
          const res = claimDailyChallengeClear(state, B.daily.dayKey, B.daily);
          B.challengeReward = res;
          if (res && res.first) {
            toast(`DAILY CHALLENGE CLEAR! +${fmt(res.chips)} CHIPS · 칭호 ‘${res.title.name}’ 획득`, 'gold', 4200);
            try { fx.float(`+${fmt(res.chips)} CHIPS · DAILY CLEAR`, fx.w / 2, fx.h * 0.30, { color: '#ffe1a1', size: 30 }); } catch (_) {}
          } else {
            toast('오늘의 챌린지 보상은 이미 받았어요 — 재도전 클리어!', 'info', 2400);
          }
        } catch (_) {}
      }
      B.phase = 'anim';
      B.busy = true;
      B.victoryHold = true;
      B.casePrompt = false;
      B.caseOpened = false;
      renderArena();
      audio.thump();
      try { audio.caseUnlock(); } catch (_) {}
      // v3.1 #36028: victory briefcase outro BGM — in-game BGM fades out, random CC0 track fades in
      try { audio.startVictoryBgm(0.7); } catch (_) {}
      const reveal = () => {
        if (!scope.alive || !B.victoryHold) return;
        B.victoryHold = false;
        B.casePrompt = false;
        B.busy = false;
        B.phase = 'double';
        renderArena();
        audio.cashout();
      };
      if (B.sceneReady && B.scene && B.scene.startBriefcaseReveal) {
        // v3.2 #36579/#36610: briefcase glides out of the darkness behind the dealer → parks → '가방을 눌러 열기' → tap opens
        B.scene.startBriefcaseReveal({
          onArrived: () => {
            if (!scope.alive || !B.victoryHold) return;
            B.casePrompt = true;
            renderArena();
            showCaseHint();
          },
          onOpened: () => {
            hideSubtitleNow();
            B.casePrompt = false;
            if (!scope.alive) return;
            audio.cashout();
            B.caseOpened = true;
            renderArena();
            setTimeout(() => { if (scope.alive) reveal(); }, 1150);
          },
        });
      } else {
        setTimeout(reveal, 400);
      }
    }
  }

  // v3.0 #35521 (ADMIN ONLY user log metadata — never shown in public patch notes)
  function adminMeta(result, reason, extra = {}) {
    const tier = B.tier === 'vip' ? 'VIP 50K' : B.tier === 'high' ? 'HIGH ROLLER 200K' : '일반';
    const mode = B.endless ? '무한' : '3R';
    const round = B.endless ? `STAGE ${Math.max(1, B.round)}` : `${Math.max(1, Math.min(3, B.round))}/3`;
    return Object.assign({
      tier,
      diff: DIFF_KR[B.diff] || B.diff || '보통',
      mode,
      round: B.setIndex > 0 ? `${round} · SET ${B.setIndex + 1}` : round,
      result,
      reason,
      duration: Math.max(0, Math.round((Date.now() - (B.startedAt || Date.now())) / 1000)),
    }, extra);
  }

  // v2.5 #31735 ENDLESS: every cleared stage extends the run — pot grows ×1.5, dealer HP/items escalate,
  // player chooses [정산하고 종료] or [다음 스테이지]. Dying forfeits the whole accumulated pot.
  function onStageClearEndless() {
    const cleared = B.round;
    state.setBestStage(cleared);
    B.pot = Math.round(B.pot * 1.5);
    B.phase = 'intermission';
    B.intermission = { cleared, next: cleared + 1, endless: true };
    B.busy = false;
    say(pick(DEALER_TAUNTS.roundClear));
    renderArena();
    audio.cashout();
    if (B.sceneReady && B.scene) {
      B.scene.focusMonitor(1.8);
      B.scene.showRoundBanner(`STAGE ${cleared} CLEAR`, Math.min(6, getRoundCfg(cleared + 1).hp), 2000);
    }
  }

  function endlessBank() {
    if (!B.endless || B.settled) return;
    if (!(B.phase === 'intermission' && B.intermission && B.intermission.endless) && !(B.phase === 'player' && B.turn === 'player' && !B.busy)) return;
    B.settled = true;
    B.phase = 'gameOver';
    B.busy = false;
    B.intermission = null;
    B.victoryHold = false;
    const payout = Math.round(B.pot * B.mult);
    const net = payout - B.ante;
    state.payout(payout);
    state.recordRound({
      game: 'buckshot',
      net,
      note: `무한 모드 ${B.round}스테이지 정산! ${fmt(payout)} CHIPS (${DIFF_KR[B.diff]} ×${B.mult})`,
      win: true,
      extra: { best: B.round },
      meta: adminMeta('정산', `무한 모드 STAGE ${B.round} 정산`, { rounds: B.round }),
    });
    recordMissionEvent(state, 'win', { mode: 'solo', diff: B.diff, ante: B.ante, sets: 0, payout, streak: state.streak, endless: true });
    try { audio.restoreBgm(0.25); } catch (_) {}
    audio.cashout();
    B.over = { win: true, payout, net, ante: B.ante, pot: B.pot, sets: 0, banked: true, rounds: B.round, endless: true, stage: B.round, mult: B.mult };
    renderArena();
  }

  function endlessContinue() {
    if (!B.endless || B.phase !== 'intermission' || !B.intermission || !B.intermission.endless) return;
    const next = B.round + 1;
    B.intermission = null;
    B.skipIntro = true;
    B.log.unshift(`ENDLESS STAGE ${next} 돌입! 상금 POT ${fmt(B.pot)} CHIPS`);
    renderArena();
    startRound(next);
  }

  function bankPot() {
    if (B.settled) return;
    B.settled = true;
    B.phase = 'gameOver';
    B.busy = false;
    B.over = null;
    const pot = Math.round(B.pot * B.mult);
    const net = pot - B.ante;
    state.payout(pot);
    state.recordRound({
      game: 'buckshot',
      net,
      note: `ROUND 3 클리어! 상금 ${fmt(pot)} CHIPS 정산 (SET ${B.setIndex + 1} · ${DIFF_KR[B.diff]} ×${B.mult})`,
      win: true,
      meta: adminMeta('정산', 'ROUND 3 클리어 정산', { rounds: 3 }),
    });
    recordMissionEvent(state, 'win', { mode: 'solo', diff: B.diff, ante: B.ante, sets: B.setIndex + 1, payout: pot, streak: state.streak });
    try { audio.restoreBgm(0.22); } catch (_) {}
    // v2.4 #31001: cold / grounded victory — no confetti rain, no coin sparkles
    audio.cashout();
    B.over = { win: true, payout: pot, net, ante: B.ante, pot, sets: B.setIndex + 1, banked: true, rounds: 3, mult: B.mult };
    if (B.sceneReady && B.scene && B.scene.cancelBriefcase) { try { B.scene.cancelBriefcase(); } catch (_) {} }
    renderArena();
  }

  function doubleDown() {
    if (B.phase !== 'double') return;
    audio.cashout();
    // v3.1 #36028: leaving the victory briefcase for the ×2 run → back to the in-game BGM (fades Transmission out)
    try { audio.startIngameBgm(); } catch (_) {}
    B.pot = B.pot * 2;
    // v3.4 #37629 — DOUBLE OR NOTHING keeps ROUND 3 (never resets to round 1): immediate R3 rules (HP · wires-cut · 2× pot)
    const r3 = getRoundCfg(3);
    if (B.sceneReady && B.scene) {
      B.scene.focusMonitor(2.0);
      B.scene.showRoundBanner('×2 TRY · ROUND III', r3.hp, 2200);
    }
    for (let i = 0; i < r3.hp; i++) setTimeout(() => { if (scope.alive) try { audio.retroBeep(i); } catch (_) {} }, 560 + i * 190);
    B.skipIntro = true;
    B.setIndex += 1;
    B.log.unshift(`DOUBLE OR NOTHING! 상금 ×2 → ${fmt(B.pot)} CHIPS · 3라운드 연속 도전 (SET ${B.setIndex + 1})`);
    fx.flash('gold');
    fx.float(`2× → ${fmt(B.pot)} CHIPS`, fx.w / 2, fx.h * 0.34, { color: '#ffe1a1', size: 32 });
    renderArena();
    startRound(3);
    setTimeout(() => {
      if (scope.alive) showSubtitle('ROUND III START · 3라운드 시작 — 최후의 라운드 (×2 도전)', 2400);
    }, 340);
  }

  function endGameLose() {
    if (B.settled) return;
    B.settled = true;
    B.turnTimer = null;
    try { audio.restoreBgm(0.2); } catch (_) {}
    // v2.9.1 #35069: a defeat must NEVER leave the victory cash briefcase on screen
    B.victoryHold = false;
    B.casePrompt = false;
    B.caseOpened = false;
    if (B.sceneReady && B.scene && B.scene.cancelBriefcase) { try { B.scene.cancelBriefcase(); } catch (_) {} }
    B.phase = 'gameOver';
    B.busy = false;
    B.dealerThink = false;
    B.aim = null;
    B.tension = false;
    B.hitPulse = null;
    const net = -B.ante;
    state.recordRound({
      game: 'buckshot',
      net,
      note: B.setIndex > 0 ? `더블 오어 낫싱 실패 — 상금 ${fmt(B.pot)} 소멸` : '딜러에게 격파당함',
      win: false,
      meta: adminMeta('패배', B.setIndex > 0 ? '더블 오어 낫싱 실패' : 'HP 소진 — 딜러에게 격파', { rounds: Math.max(0, B.round - 1) }),
    });
    audio.lose();
    fx.flash('crimson-edge');
    fx.shake('lg');
    B.over = { win: false, payout: 0, net, ante: B.ante, pot: B.pot, sets: B.setIndex, banked: false, rounds: B.round - 1 };
    renderArena();
  }

  // ---------------- RENDER HELPERS ----------------

  function hintText() {
    if (B.phase === 'intro' && B.intro) return `ROUND ${B.intro.round} 시작 — ${B.intro.cfg.rule}`;
    if (B.phase === 'reload') return B.loading ? '탄창에 탄을 장전하는 중…' : '재장전 중… 탄창 구성을 확인하세요!';
    if (B.phase === 'draw') return B.crateWaiting ? '상자를 눌러 열기' : '어둠 속에서 보급 상자가 다가오는 중…';
    if (B.phase === 'player') return B.stealMode ? '훔칠 아이템을 선택하세요' : B.selectedItem ? `${ITEMS[B.selectedItem].name} — [사용]을 누르면 발동합니다` : '샷건을 눌러 대상을 선택하세요';
    if (B.phase === 'dealer') return B.dealerThink ? '딜러가 생각 중…' : '딜러가 도구를 사용합니다…';
    if (B.phase === 'anim') return B.aim === 'player' && B.tension ? '내 조준선… 장전된 탄을 발사!' : B.tension ? '딜러의 총구가 나를 향한다…' : '발사!';
    if (B.phase === 'intermission') return '라운드 클리어! 다음 라운드 준비 중…';
    if (B.phase === 'double') return 'DOUBLE OR NOTHING — 상금을 정산하거나 2배 도전!';
    return 'ROUND 1 → 2 → 3 · 더블 오어 낫싱!';
  }

  function hpCells(who) {
    let out = '';
    const dispHpNow = dispHp(who);
    const lostCount = B.hitPulse && B.hitPulse.who === who ? B.hitPulse.dmg : 0;
    const startLost = dispHpNow;
    for (let i = 0; i < (B.display ? B.display.maxHp : B.maxHp); i++) {
      const on = i < dispHpNow;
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
      ${k === 'cuffs' && B.cuffed ? '<span class="bi-wait en">SKIP 대기</span>' : ''}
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
    const cfg = getRoundCfg(B.round);
    return `<div class="bs-roundbar">
      ${B.tier !== 'normal' ? `<span class="bs-tierbadge ${esc(B.tier)}" title="VIP 고액 테이블 — 승자 독식 ×2.0 × 난이도">${icon('crown', 12)} ${esc(TIER_LABEL[B.tier])}</span>` : ''}
      <div class="bs-roundpips" aria-label="ROUND ${B.round} / 3">
        ${B.endless ? `<span class="bs-rpip r3 cur">∞</span>` : [1, 2, 3].map((r) => `<span class="bs-rpip r${r} ${r < B.round ? 'done' : ''} ${r === B.round ? 'cur' : ''}">${r}</span>`).join('<i></i>')}
        <b class="bs-roundtxt">${B.endless ? `ENDLESS · STAGE ${B.round}` : `ROUND ${B.round}/3`}${B.setIndex > 0 ? ` · SET ${B.setIndex + 1} ×2` : ''} · ${esc(DIFF_KR[B.diff] || B.diff)} ×${B.mult}</b>
      </div>
      <span class="bs-roundrule">${esc(cfg.rule)}</span>
      ${B.turnTimer ? `<span class="bs-turn-timer${B.turnTimer.remain <= 3 ? ' low' : ''}" id="bsTurnTimer" title="1턴 12초 타임어택 — 아이템 사용 시 +4초">⏱ ${B.turnTimer.remain.toFixed(1)}s</span>` : ''}
      ${B.endless && B.phase === 'player' ? `<button type="button" class="btn btn-gold btn-sm bs-endless-bank" data-act="endless-bank-now" id="bsEndlessBankNow">${icon('coin', 12)} 정산하고 종료 <b class="tabular">${fmt(Math.round(B.pot * B.mult))}</b></button>` : ''}
      <span class="bs-potbox">${icon('trophy', 13)} <small class="en">POT</small> <b class="tabular" id="bsPot">${fmt(B.pot)}</b> <small>CHIPS${B.mult !== 1 ? ` ×${B.mult}` : ''}</small></span>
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
    const masked = countsMasked();
    const dr = dispRemaining();
    const dShells = dispShellsLeft();
    const dComp = B.display ? B.display.comp : B.comp;
    const liveCaps = Array.from({ length: dr.live }, () => capsuleHTML(masked ? null : 'L')).join('');
    const blankCaps = Array.from({ length: dr.blank }, () => capsuleHTML(masked ? null : 'B')).join('');
    const peekType = B.peeked;
    // v3.5.1 (#39142): on normal/hard (counts known) an unpeeked chamber is NOT a scary "? · 미확인" —
    // say plainly what it is and how to check it (magnifier). "? · 미확인" stays only while the counts are masked
    // (hardcore / inverter / blind challenge), where the chamber genuinely is unknown.
    const magLeft = Number(B.items && B.items.magnifier) || 0;
    const peekTxt = peekType === 'L' ? 'LIVE · 실탄!' : peekType === 'B' ? 'BLANK · 공포탄!'
      : masked ? '? · 미확인'
      : (magLeft > 0 ? `${icon('magnifier', 11)} 미확인 · 돋보기로 확인` : '미확인 · 다음 탄');
    const predLen = dShells;
    const predHTML = B.prediction
      ? `<span class="bs-pred">${icon('phone', 11)} ${B.prediction.idx === 0 ? '바로 다음 탄' : `앞으로 ${B.prediction.idx + 1}번째 탄`}… <b>${B.prediction.type === 'L' ? '실탄' : '공탄'}</b></span>`
      : '';
    return `<div class="bs-nextwrap">
        <span class="bs-next-label en">NEXT CHAMBER · 다음 탄</span>
        <div class="bs-next ${peekType === 'L' ? 'live' : peekType === 'B' ? 'blank' : ''}${peekType ? ' peek-glow' : ''}${!peekType && !masked ? ' next-open' : ''}">
          ${capsuleHTML(peekType)}
          <b class="bs-next-txt">${peekTxt}</b>
        </div>
        ${predHTML}
      </div>
      <div class="bs-tube">
        <span class="bs-tube-label en">SHELLS LEFT · 남은 탄 ${dShells}</span>
        <div class="bs-caps">${liveCaps}${blankCaps}</div>
      </div>
      <div class="bs-comp">이번 탄창 <b class="live">LIVE ${masked ? '??' : dComp.live}</b> · <b class="blank">BLANK ${masked ? '??' : dComp.blank}</b> · 남은 <b class="live">LIVE ${masked ? '??' : dr.live}</b> / <b class="blank">BLANK ${masked ? '??' : dr.blank}</b>${masked ? ` <small class="bs-mask-note">(${dailyIs('blind_mag') ? '블라인드 탄창 — 탄 수 ??' : blindFirst() ? '블라인드 1발 — 첫 탄 수 ??' : B.diff === 'hardcore' ? '하드코어 — 탄약 비표시' : '반전기 — 다음 장전까지 비표시'})</small>` : ''}</div>`;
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
    // v3.2 #36579/#36610: no full-screen case prompt — once the briefcase parks, a small bottom subtitle
    // '가방을 눌러 열기' (clickable) waits for the tap.
    if (B.phase === 'intermission' && B.intermission && B.intermission.endless) {
      const nx = getRoundCfg(B.intermission.next);
      return `<div class="bs-over intermission endless">
        <div class="bs-over-card win">
          <div class="bs-over-kicker en">${icon('sparkles', 12)} ENDLESS · STAGE ${B.intermission.cleared} CLEAR!</div>
          <h2 class="bs-over-title en">STAGE ${B.intermission.cleared} 돌파!</h2>
          <p class="bs-over-sub">누적 상금 <b class="tabular">${fmt(B.pot)}</b> CHIPS (×${B.mult} 난이도 배수) · 최고 기록 <b class="tabular">${state.bestStage}</b> 스테이지</p>
          <div class="bs-over-next">
            <b class="en">NEXT · STAGE ${B.intermission.next}</b>
            <span>${esc(nx.rule)}</span>
            <small>HP ${nx.hp} vs ${nx.hp} · 도구 4개 · 딜러가 더 냉혹해집니다</small>
          </div>
          <div class="bs-double-btns">
            <button type="button" class="btn btn-crimson btn-lg" data-act="endless-next" id="bsEndlessNext">${icon('bolt', 15)} 다음 스테이지 도전 <small>상금 ${fmt(Math.round(B.pot * 1.5))}로 증가 · 지면 몰수</small></button>
            <button type="button" class="btn btn-gold btn-lg" data-act="endless-bank" id="bsEndlessBank">${icon('check', 15)} 정산하고 종료 <small>CASHOUT · +${fmt(Math.round(B.pot * B.mult))} CHIPS</small></button>
          </div>
        </div>
      </div>`;
    }
    if (B.phase === 'intermission' && B.intermission) {
      const nx = getRoundCfg(B.intermission.next);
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
          <div class="bs-over-kicker en">SURVIVED · ROUND 3 CLEAR · SET ${B.setIndex + 1} ${B.setIndex > 0 ? '×2 CHAIN' : ''}</div>
          <h2 class="bs-over-title en bs-mono-result">DOUBLE OR NOTHING <small class="en">· ×2 도전 또는 정산</small></h2>
          <p class="bs-over-sub">지금까지의 상금 — <b>3라운드(최종 라운드)</b>를 그대로 다시 통과하면 판돈이 ×2! (1라운드로 돌아가지 않습니다)</p>
          <div class="bs-potbig"><small class="en">CURRENT PRIZE POT</small><b class="tabular" id="bsDoublePot">${fmt(B.pot)}</b><span>CHIPS</span></div>
          <div class="bs-double-btns">
            <button type="button" class="btn btn-crimson btn-lg" data-act="double" id="bsDouble">${icon('bolt', 15)} ×2 도전 <small>DOUBLE · 상금 ${fmt(B.pot * 2)} CHIPS · 지면 전액 소멸</small></button>
            <button type="button" class="btn btn-gold btn-lg" data-act="bank" id="bsBank">${icon('check', 15)} 정산하기 <small>CASHOUT · +${fmt(B.pot)} CHIPS</small></button>
          </div>
        </div>
      </div>`;
    }
    if (B.phase === 'gameOver' && B.over) {
      const o = B.over;
      // v2.3 cashout receipt — monospace stats: 발사 수 · 배출 탄피 · 사망 횟수 · 회복 사용 · 최종 획득 칩
      const stt = B.stats || { shots: 0, ejected: 0, deaths: 0, revives: 0 };
      const receipt = o.win ? `<div class="bs-receipt" id="bsReceipt">
          <div class="rc-head en">CASHOUT RECEIPT · 정산 영수증</div>
          <div class="rc-row"><span>발사 수</span><b class="tabular">${stt.shots}</b></div>
          <div class="rc-row"><span>배출 탄피</span><b class="tabular">${stt.ejected}</b></div>
          <div class="rc-row"><span>사망 횟수</span><b class="tabular">${stt.deaths}</b></div>
          <div class="rc-row"><span>회복 사용</span><b class="tabular">${stt.revives}</b></div>
          ${o.mult && o.mult !== 1 ? `<div class="rc-row"><span>난이도 배수</span><b class="tabular">${esc(DIFF_KR[B.diff] || B.diff)} ×${o.mult}</b></div>` : ''}
          ${o.endless ? `<div class="rc-row"><span>무한 모드 스테이지</span><b class="tabular">${o.stage} STAGE (최고 ${state.bestStage})</b></div>` : ''}
          ${B.daily ? `<div class="rc-row ch"><span>일일 챌린지 · ${esc(B.daily.name)}</span><b class="tabular">${B.challengeReward && B.challengeReward.first ? `+${fmt(B.challengeReward.chips)} CHIPS` : '오늘 보상 수령 완료'}</b></div>` : ''}
          ${B.challengeReward && B.challengeReward.first && B.challengeReward.title ? `<div class="rc-row ch"><span>한정 칭호 지급</span><b>${esc(B.challengeReward.title.name)}</b></div>` : ''}
          <div class="rc-row total"><span>최종 획득 칩</span><b class="tabular">+${fmt(o.payout)}${B.challengeReward && B.challengeReward.first ? ` <small>(+${fmt(B.challengeReward.chips)} 챌린지 보상 별도)</small>` : ''}</b></div>
          <div class="rc-foot en">BUCKSHOT ROULETTE · ${o.endless ? 'ENDLESS' : `SET ${o.sets}`} · 100% VIRTUAL CHIPS</div>
        </div>` : '';
      return `<div class="bs-over gameover">
        <div class="bs-over-card ${o.win ? 'win' : 'lose'}">
          <div class="bs-over-kicker en">${o.win ? 'SURVIVED · CASHED OUT' : o.sets > 0 ? 'DOUBLE OR NOTHING FAILED' : 'YOU ARE OUT'}</div>
          <h2 class="bs-over-title en bs-mono-result">${o.win ? 'SURVIVED' : 'GAME OVER'}</h2>
          <p class="bs-over-sub">${o.win ? `${o.sets > 1 ? `SET ${o.sets} 클리어 · ` : ''}상금 정산 완료` : o.sets > 0 ? `더블 오어 낫싱 실패 — 상금 ${fmt(o.pot)} CHIPS 소멸` : `ROUND ${o.rounds + 1}에서 딜러에게 격파당했어요.`}</p>
          <div class="bs-over-num bs-mono-result tabular ${o.win ? 'pos' : 'neg'}">${o.win ? `+${fmt(o.payout)}` : signed(o.net)} CHIPS</div>
          ${receipt}
          <div class="bs-over-btns">
            <button type="button" class="btn btn-gold btn-lg" data-act="rematch">${icon('bolt', 15)} 한 판 더!</button>
            <button type="button" class="btn btn-ghost btn-lg" data-act="lobby">로비로</button>
          </div>
        </div>
      </div>`;
    }
    return '';
  }

  function syncHeartbeat() {
    // v3.2 #36281/#36771: MY HP === 1 → heartbeat loop + subtle red edge breathing right away.
    // fast when the dealer is also at 1 HP · slow when only I am at 1 HP. Stops on heal (HP ≥ 2), round/game end, death, leave.
    const live = ['player', 'dealer', 'anim', 'reload', 'draw'].includes(B.phase) && !B.victoryHold && !B.settled;
    const on = live && B.hp.player === 1;
    setHeartbeatTension(on, { fast: on && B.hp.dealer === 1 });
  }

  function destroyScene() {
    try { stopHeartbeatTension(); } catch (_) {}
    if (B.scene) {
      try { B.scene.dispose(); } catch (_) {}
    }
    B.scene = null;
    B.sceneReady = false;
    B.sceneFallback = false;
    B.aimSelect = false;
    stopAimRaf();
    if (B.tipTimer) clearTimeout(B.tipTimer);
    if (B.subTimer) clearTimeout(B.subTimer);
  }

  function showSubtitle(text, ms = 1750) {
    const el = root.querySelector('#bs3dSubtitle');
    if (!el) return;
    el.textContent = text;
    el.classList.remove('crate-hint');
    el.onclick = null;
    el.classList.add('show');
    syncBottomBars();
    if (B.subTimer) clearTimeout(B.subTimer);
    B.subTimer = setTimeout(() => {
      const cur = root.querySelector('#bs3dSubtitle');
      if (cur) cur.classList.remove('show');
      syncBottomBars();
    }, pace(ms));
  }

  // v3.1 #35797/#35808: supply crate slide-in from the darkness → park → wait for a tap ("상자를 눌러 열기" subtitle)
  function hideSubtitleNow() {
    if (B.subTimer) { clearTimeout(B.subTimer); B.subTimer = null; }
    const el = root.querySelector('#bs3dSubtitle');
    if (el) { el.classList.remove('show'); el.classList.remove('crate-hint'); el.onclick = null; }
    syncBottomBars();
  }
  function showCrateHint() {
    const el = root.querySelector('#bs3dSubtitle');
    if (!el) return;
    if (B.subTimer) { clearTimeout(B.subTimer); B.subTimer = null; }
    el.textContent = '상자를 눌러 열기';
    el.classList.add('show'); el.classList.add('crate-hint');
    el.onclick = () => { try { if (B.scene && B.scene.cratePhase === 'waiting' && B.scene.openCrate) B.scene.openCrate(); } catch (_) {} };
    syncBottomBars();
  }
  // v3.2 #36610: parked briefcase hint — small bottom subtitle, click opens the case
  function showCaseHint() {
    const el = root.querySelector('#bs3dSubtitle');
    if (!el) return;
    if (B.subTimer) { clearTimeout(B.subTimer); B.subTimer = null; }
    el.textContent = '가방을 눌러 열기';
    el.classList.add('show'); el.classList.add('crate-hint');
    el.onclick = () => { openCaseFromTap(); };
    syncBottomBars();
  }
  function openCaseFromTap() {
    if (!B.victoryHold || B.caseOpened || !B.sceneReady || !B.scene) return;
    const cr = B.scene.caseReveal;
    if (!cr || !cr.arrived || cr.opened) return;
    hideSubtitleNow();
    B.casePrompt = false;
    audio.click();
    try { audio.caseOpen(); } catch (_) {}
    B.scene.openBriefcase();
    renderArena();
  }
  function waitCrateArrived(maxMs = 6000) {
    if (!B.sceneReady || !B.scene || !B.scene.waitCrateArrive) {
      return new Promise((resolve) => { setTimeout(() => resolve(true), pace(1250)); });
    }
    return new Promise((resolve) => {
      let done = false;
      const fin = () => { if (done) return; done = true; resolve(true); };
      try { B.scene.waitCrateArrive().then((ok) => { if (ok) fin(); }); } catch (_) { fin(); }
      // real-time safety net only — the scene promise resolves the moment the crate parks
      setTimeout(fin, maxMs);
    });
  }
  function waitCrateOpened(maxMs = 9000) {
    if (!B.sceneReady || !B.scene || !B.scene.waitCrateOpen) return Promise.resolve(true);
    return new Promise((resolve) => {
      let done = false;
      const fin = (v) => { if (done) return; done = true; resolve(v); };
      try { B.scene.waitCrateOpen().then((ok) => { if (ok) fin(true); }); } catch (_) { fin(true); }
      setTimeout(() => fin(false), maxMs);
    });
  }

  let aimRaf = 0;
  function stopAimRaf() {
    if (aimRaf) {
      try { cancelAnimationFrame(aimRaf); } catch (_) {}
    }
    aimRaf = 0;
  }
  function positionAimLabels() {
    const wrap = root.querySelector('#bs3dAimLabels');
    if (!wrap || !B.aimSelect || !B.sceneReady || !B.scene) return;
    const labels = B.scene.getAimLabels();
    for (const l of labels) {
      const btn = wrap.querySelector(`.aim-label[data-aim-target="${String(l.id).replace(/"/g, '')}"]`);
      if (btn) {
        btn.style.left = `${Math.round(l.x)}px`;
        btn.style.top = `${Math.round(l.y)}px`;
      }
    }
  }
  function renderAimLabels() {
    const wrap = root.querySelector('#bs3dAimLabels');
    if (!wrap) return;
    if (!B.aimSelect || !B.sceneReady || !B.scene) {
      stopAimRaf();
      wrap.classList.remove('show');
      wrap.innerHTML = '';
      delete wrap.dataset.sig;
      return;
    }
    const labels = B.scene.getAimLabels();
    const sig = labels.map((l) => l.id).join(',');
    if (wrap.dataset.sig !== sig) {
      wrap.dataset.sig = sig;
      wrap.innerHTML = labels
        .map((l) => `<button type="button" class="aim-label ${l.id === 'self' ? 'self' : ''}" data-aim-target="${esc(l.id)}" style="left:${Math.round(l.x)}px;top:${Math.round(l.y)}px"><b class="en">${esc(l.label)}</b><span>${esc(l.sub)}</span></button>`)
        .join('') + `<button type="button" class="aim-cancel" data-aim-target="cancel">취소</button>`;
    } else {
      positionAimLabels();
    }
    wrap.classList.add('show');
    // keep the giant DEALER / YOU labels glued to their 3D anchors while the camera swings up to aim view
    if (!aimRaf && typeof requestAnimationFrame === 'function') {
      const tick = () => {
        if (!B.aimSelect || !scope.alive) {
          aimRaf = 0;
          return;
        }
        positionAimLabels();
        aimRaf = requestAnimationFrame(tick);
      };
      aimRaf = requestAnimationFrame(tick);
    }
  }

  function enterAimSelect() {
    if (B.phase !== 'player' || B.busy || B.tension || !B.shells.length) return;
    if (B.selectedItem) clearItemSelection();
    if (B.stealMode) cancelStealMode();
    B.aimSelect = true;
    B.aimOpenedAt = performance.now();
    if (B.sceneReady && B.scene) {
      B.scene.setAimSelect(true);
      B.scene.setAim(null);
      try { B.scene.clearHover(); } catch (_) {}
    }
    renderAimLabels();
    updateScene();
  }

  function exitAimSelect() {
    B.aimSelect = false;
    if (B.sceneReady && B.scene) {
      B.scene.setAimSelect(false);
      B.scene.setAim(null);
    }
    renderAimLabels();
    updateScene();
  }

  function triggerHitBlackout(hold = 950) {
    const el = root.querySelector('#bs3dBlackout');
    if (el) {
      el.classList.add('show');
      setTimeout(() => el.classList.remove('show'), hold);
    }
    try {
      audio.cutForHit((hold + 80) / 1000, { fadeOut: 0.35, fadeIn: 1.1 });
    } catch (_) {}
  }

  function monitorBeat(target) {
    if (B.sceneReady && B.scene) B.scene.focusMonitor(1.25);
    const lines = target === 'player'
      ? ['움직이지 마라.', '다음은 너다.', '기회는 없었다.']
      : ['운이 좋군.', '방심하지 마라.', '아직 끝나지 않았다.'];
    showSubtitle(pick(lines));
  }

  function showTip(info) {
    const tip = root.querySelector('#bs3dTip');
    if (!tip) return;
    // v2.1: while the 2-step confirm panel or steal-pick is active, the hover tooltip yields to it
    // v2.2 #28596: the bottom 샷건 hover tooltip also hides during DEALER / YOU target-select
    if (info && (B.selectedItem || B.stealMode || B.aimSelect)) info = null;
    if (B.aimSelect) {
      if (B.tipTimer) clearTimeout(B.tipTimer);
      tip.classList.remove('show');
      return;
    }
    if (info) {
      if (B.tipTimer) clearTimeout(B.tipTimer);
      tip.innerHTML = `<b>${esc(info.title)}</b>${String(info.desc || '').split('\n').map((l) => `<span>${esc(l)}</span>`).join('')}`;
      const x = clamp(info.x, 110, Math.max(110, window.innerWidth - 110));
      const y = clamp(info.y, 96, Math.max(96, window.innerHeight - 150));
      tip.style.left = `${x}px`;
      tip.style.top = `${y}px`;
      tip.classList.add('show');
      B.tipHoldUntil = Date.now() + 900;
    } else {
      const wait = Math.max(0, (B.tipHoldUntil || 0) - Date.now());
      if (B.tipTimer) clearTimeout(B.tipTimer);
      B.tipTimer = setTimeout(() => {
        const t = root.querySelector('#bs3dTip');
        if (t) t.classList.remove('show');
      }, wait);
    }
  }

  function ensureShell() {
    if (root.querySelector('.bs3d-stage')) return;
    try {
      disposeHomeStage();
    } catch (_) {}
    root.innerHTML = `
    <section class="game bs bs3d" data-game="buckshot">
      <div class="bs3d-stage" id="bs3dStage">
        <div class="bs3d-canvas-host" id="bs3dCanvasHost"></div>
        <div class="bs3d-haze"></div>
        <div class="bs3d-grain"></div>
        <div class="bs3d-scan"></div>
        <div class="bs3d-vignette"></div>
        <div class="bs3d-blackout" id="bs3dBlackout"></div>
        <div class="bs3d-defibflash" id="bs3dDefibFlash"></div>
        <div class="bs3d-fallback">
          <div class="bs3d-fb-room"></div>
          <div class="bs3d-fb-table"></div>
          <div class="bs3d-fb-gun">${GUN_SVG}</div>
          <span class="bs3d-fb-note en">2D FALLBACK · WEBGL OFF</span>
        </div>
        <div class="bs3d-tip" id="bs3dTip" aria-live="polite"></div>
        <div class="bs3d-prompt" id="bs3dPrompt">샷건을 눌러 대상 선택</div>
        <button type="button" class="bs3d-cancel" id="bs3dCancel" data-act="cancel-steal">취소</button>
        <div class="bs3d-confirm" id="bs3dItemConfirm"></div>
        <div class="bs3d-aimlabels" id="bs3dAimLabels"></div>
        <div class="bs3d-subtitle" id="bs3dSubtitle"></div>
      </div>
      <div class="bs-hud" id="bsHud"></div>
    </section>`;
    try {
      const mo = new MutationObserver(() => syncBottomBars());
      ['#bs3dItemConfirm', '#bs3dSubtitle', '#bs3dTip', '#bs3dCancel'].forEach((sel) => {
        const n = root.querySelector(sel);
        if (n) mo.observe(n, { attributes: true, attributeFilter: ['class'] });
      });
      scope.add(() => mo.disconnect());
    } catch (_) {}
    const host = root.querySelector('#bs3dCanvasHost');
    const stage = root.querySelector('#bs3dStage');
    try {
      const obj = new BuckshotScene(host, {
        mode: 'solo',
        onItem: (key, owner) => {
          if (B.phase !== 'player' || B.busy || B.tension) return;
          if (B.stealMode) {
            if (owner === 'opp') stealFromOpponent(key);
            return;
          }
          // v2.1 two-step activation: tap 1 selects (preview + [사용]), tap 2 executes
          selectItem(key);
        },
        onPickEmpty: () => {
          if (B.stealMode) cancelStealMode();
          else if (B.selectedItem) clearItemSelection();
        },
        onHover: showTip,
        onShotgun: () => enterAimSelect(),
        onShellDrop: () => audio.shellDrop(),
        onDealLand: (key, owner, slot) => { try { audio.itemLand(Number(slot) || 0); } catch (_) {} },
        onItemSfx: (name) => playItemMotionSfx(audio, name),
      });
      B.scene = obj;
      obj.initPromise
        .then(() => {
          if (!scope.alive || B.scene !== obj) return;
          B.sceneReady = true;
          updateScene();
          renderArena();
        })
        .catch((e) => {
          console.warn('[BLUFF CLUB] 3D scene fallback:', e && e.message ? e.message : e);
          if (B.scene === obj) {
            B.sceneFallback = true;
            stage.classList.add('fallback');
          }
        });
    } catch (e) {
      console.warn('[BLUFF CLUB] 3D init failed:', e && e.message ? e.message : e);
      B.sceneFallback = true;
      stage.classList.add('fallback');
    }
  }

  function updateScene() {
    const promptEl = root.querySelector('#bs3dPrompt');
    if (promptEl) {
      promptEl.classList.toggle('show', !!(B.sceneReady && !B.sceneFallback && B.phase === 'player' && !B.busy && !B.tension && B.shells.length > 0 && !B.aimSelect && !B.selectedItem && !B.stealMode && !B.victoryHold && !B.casePrompt && !B.caseOpened && !B.offer && !(B.scene && B.scene.caseReveal)));
    }
    syncBottomBars();
    const cancelEl = root.querySelector('#bs3dCancel');
    if (cancelEl) cancelEl.classList.toggle('show', !!(B.stealMode && B.phase === 'player' && !B.busy));
    if (!B.scene || !B.sceneReady) return;
    const dHp = B.display ? B.display.hp : B.hp;
    const dRem = B.display ? B.display.remaining : B.remaining;
    const dCmp = B.display ? B.display.comp : B.comp;
    B.scene.update({
      mode: 'solo',
      hp: { player: dHp.player, dealer: dHp.dealer },
      maxHp: B.display ? B.display.maxHp : B.maxHp,
      remaining: dRem,
      comp: dCmp,
      hideCounts: countsMasked(),
      items: B.items,
      oppItems: B.ditems,
      // v2.4 #31034: fixed 8-slot trays (own & dealer)
      slots: B.itemSlots,
      oppSlots: B.dealerSlots,
      round: B.round,
      pot: B.pot,
      playerName: state.nickname,
      cuffed: B.cuffed,
      blackout: { player: !!B.blackout.player, dealer: !!B.blackout.dealer },
      loading: null,
      crateActive: !!B.drawActive,
      peeked: B.peeked,
      turn: B.phase === 'player' ? 'player' : B.phase === 'dealer' ? 'dealer' : null,
      turnText: B.phase === 'player' ? 'YOUR TURN' : B.phase === 'dealer' ? 'DEALER THINKING...' : 'STAND BY',
      // v2.7 #33840: ONLY the player's own shot drives the first-person gun pose. A dealer shot NEVER touches it
      // (previously after a dealer shot the gun visible-swap snapped the player's shotgun into self-aim right in front of the lens).
      aim: B.aimBy === 'player' ? (B.aim === 'player' ? 'self' : 'dealer') : null,
      interactive: B.phase === 'player' && !B.busy && !B.tension && B.shells.length > 0 && !B.stealMode && !B.crateWaiting && !B.drawActive,
      // v3.2.1 (#37099): supply crate parked ('상자를 눌러 열기') or opening/dealing → table item interaction blocked
      crateBlock: !!(B.crateWaiting || B.drawActive),
    });
  }

  function renderArena() {
    if (!scope.alive) return;
    if (B.phase === 'setup') {
      destroyScene();
      renderSetup();
      return;
    }
    if (B.aimSelect && (B.phase !== 'player' || B.busy || B.tension)) exitAimSelect();
    if (B.phase === 'gameOver' || B.phase === 'intermission' || B.phase === 'double') { B.aim = null; B.aimBy = null; }
    if ((B.selectedItem || B.stealMode) && (B.phase !== 'player' || B.busy || B.tension)) { B.selectedItem = null; B.stealMode = false; }
    ensureShell();
    const hud = root.querySelector('#bsHud');
    if (!hud) return;
    // v2.7 #33875: settlement stage — hide HUD + leftover props so the spotlighted briefcase is the only focus
    const secEl = root.querySelector('.bs3d');
    if (secEl) secEl.classList.toggle('bs-case-stage', !!B.victoryHold);
    hud.classList.toggle('clean-mode', !!(B.sceneReady && !B.sceneFallback));
    const canShoot = B.phase === 'player' && !B.busy && !B.tension && B.shells.length > 0;
    const logs = B.log.slice(0, 2).map((l, i) => `<span class="bs-logline ${i === 0 ? 'fresh' : ''}">${esc(maskCountsText(l))}</span>`).join('');
    const aimCls = B.aim === 'dealer' ? 'aim-dealer' : B.aim === 'player' ? 'aim-self' : '';
    const hitClass = (who) => (B.hitPulse && B.hitPulse.who === who ? (B.hitPulse.saw ? ' hit-flash saw-hit' : ' hit-flash') : '');
    const healClass = (who) => (B.healPulse && B.healPulse.who === who ? ' heal-flash' : '');
    // v2.7 #33648: clean crate label only — NO item names / duage text list while dealing
    const crateHTML = B.drawActive
      ? `<div class="bs-crate bs3d-crate" id="bsCrate">
          <span class="bs-crate-ic">${icon('gift', 16)}</span>
          <span class="bs-crate-txt"><b class="en">SUPPLY CRATE</b><small>아이템을 나눠 주는 중…</small></span>
        </div>`
      : '';

    hud.innerHTML = `
      <div class="bs3d-top">
        ${gbarHTML()}
        <div class="bs3d-meta">
          ${roundBarHTML()}
          <div class="bs-hint">${icon('help', 13)} <span>${esc(hintText())}</span></div>
          <div class="bs3d-chamber">${chamberAreaHTML()}</div>
        </div>
      </div>

      <div class="bs3d-sides">
      <div class="bs3d-side bs3d-dealer ${B.phase === 'dealer' ? 'active' : ''}${hitClass('dealer')}${healClass('dealer')}${B.blackout.dealer ? ' blackout' : ''}" data-who="dealer">
        <div class="bs-who">
          <span class="bs-avatar dealer en">D</span>
          <div class="bs-who-txt"><b class="en">DEALER</b><small>차가운 딜러${B.cuffed ? ' · CUFFED' : ''}${B.dsawed ? ' · SAW ×2' : ''}</small></div>
        </div>
        <div class="bs-hp" data-who="dealer">${hpCells('dealer')}</div>
        ${B.taunt ? `<span class="bs-taunt">“${esc(B.taunt)}”</span>` : ''}
        ${B.phase === 'dealer' && B.dealerThink ? '<span class="bs-think">THINKING<i>.</i><i>.</i><i>.</i></span>' : ''}
        ${B.cuffed ? `<span class="bs-cuffbadge">${icon('cuffs', 13)} 수갑</span>` : ''}
        ${B.blackout.dealer ? `<span class="bs-blackout-badge">${icon('shield', 12)} BLACKOUT</span>` : ''}
        ${dealerTrayHTML()}
      </div>

      <div class="bs3d-side bs3d-player ${B.phase === 'player' ? 'active' : ''}${hitClass('player')}${healClass('player')}${B.blackout.player ? ' blackout' : ''}" data-who="player">
        <div class="bs-who">
          <span class="bs-avatar player en">YOU</span>
          <div class="bs-who-txt"><b class="en">${esc(state.nickname)}</b><small>YOU${B.sawed ? ' · SAW ×2' : ''}${B.playerCuffed ? ' · CUFFED' : ''}</small></div>
        </div>
        <div class="bs-hp" data-who="player">${hpCells('player')}</div>
        ${B.sawed ? `<span class="bs-sawbadge">${icon('saw', 13)} ×2 피해</span>` : ''}
        ${B.playerCuffed ? `<span class="bs-cuffbadge">${icon('cuffs', 13)} 수갑</span>` : ''}
        ${B.blackout.player ? `<span class="bs-blackout-badge">${icon('shield', 12)} BLACKOUT</span>` : ''}
      </div>
      </div>
      ${(B.taunt || (B.phase === 'dealer' && B.dealerThink)) ? `<div class="bs3d-dealer-toast" id="bsDealerToast">${B.taunt ? `<span class="bs-taunt">“${esc(B.taunt)}”</span>` : ''}${B.phase === 'dealer' && B.dealerThink ? '<span class="bs-think">THINKING<i>.</i><i>.</i><i>.</i></span>' : ''}</div>` : ''}

      <div class="bs3d-bottom">
        <div class="bs-items bs3d-items">${ITEM_KEYS.map(itemBtn).join('')}</div>
        <div class="bs-actions bs3d-actions">
          <button type="button" class="btn btn-crimson btn-lg bs-shoot bs-shoot-dealer" data-act="shoot" data-target="dealer" ${canShoot ? '' : 'disabled'}>
            <span class="en">SHOOT DEALER</span><small>딜러 쏘기 · LIVE ${countsMasked() ? '??' : Math.round(dispOdds().p * 100) + '%'}</small>
          </button>
          <button type="button" class="btn btn-dark btn-lg bs-shoot bs-shoot-self" data-act="shoot" data-target="self" ${canShoot ? '' : 'disabled'}>
            <span class="en">SHOOT SELF</span><small>나 쏘기 · 공탄이면 추가 턴!</small>
          </button>
          <span class="bs-log">${logs}</span>
        </div>
      </div>
      ${crateHTML}
      ${renderOverlay()}
      ${offerHTML()}`;
    renderItemConfirm();
    updateScene();
    syncHeartbeat();
    if (B.aimSelect) renderAimLabels();
  }

  // ---------------- EXIT ----------------

  async function onBack() {
    if (B.phase === 'setup' || B.phase === 'gameOver') {
      ctx.go('#/lobby');
      return;
    }
    const ok = await ctx.confirm({
      title: '듀얼 포기',
      html: `진행 중인 듀얼을 포기하면 판돈 <b>${fmt(B.ante)} CHIPS</b>${B.setIndex > 0 ? '와 상금' : ''}을 돌려받지 못해요.<br>정말 로비로 나갈까요?`,
      confirmLabel: '포기하고 나가기',
      cancelLabel: '계속하기',
      danger: true,
    });
    if (!ok || !scope.alive) return;
    if (!B.settled) {
      B.settled = true;
      state.recordRound({ game: 'buckshot', net: -B.ante, note: '중도 포기 — 판돈 소멸', win: false, meta: adminMeta('패배', '중도 포기 (로비 복귀)', { rounds: Math.max(0, B.round - 1) }) });
    }
    ctx.go('#/lobby');
  }

  // ---------------- EVENTS ----------------

  scope.on(root, 'click', (e) => {
    audio.unlock();
    // v2.7 #33875: clicking anywhere over the spotlit briefcase opens it (not only the slim bottom prompt)
    const caseOv = e.target.closest('.bs-over.case-prompt');
    if (caseOv && B.casePrompt && B.victoryHold) {
      audio.click();
      B.casePrompt = false;
      try { audio.caseOpen(); } catch (_) {}
      if (B.sceneReady && B.scene && B.scene.openBriefcase) B.scene.openBriefcase();
      renderArena();
      return;
    }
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
      selectItem(el.getAttribute('data-item'));
    } else if (act === 'item-use') {
      const k = B.selectedItem;
      clearItemSelection();
      if (k) usePlayerItem(k);
    } else if (act === 'item-cancel') {
      audio.click();
      clearItemSelection();
    } else if (act === 'cancel-steal') {
      audio.click();
      cancelStealMode();
    } else if (act === 'offer-slot' || act === 'offer-skip') {
      if (!B.offer) return;
      audio.click();
      resolveOffer(act === 'offer-skip' ? -1 : Number(el.getAttribute('data-slot')));
    } else if (act === 'shoot') {
      const t = el.getAttribute('data-target');
      playerShoot(t === 'self' ? 'player' : 'dealer');
    } else if (act === 'bank') {
      audio.click();
      bankPot();
    } else if (act === 'double') {
      doubleDown();
    } else if (act === 'case-open') {
      audio.click();
      B.casePrompt = false;
      try { audio.caseOpen(); } catch (_) {}
      if (B.sceneReady && B.scene && B.scene.openBriefcase) B.scene.openBriefcase();
      renderArena();
    } else if (act === 'endless-next') {
      audio.click();
      endlessContinue();
    } else if (act === 'endless-bank' || act === 'endless-bank-now') {
      audio.click();
      endlessBank();
    } else if (act === 'rematch') {
      audio.click();
      if (state.chips >= B.ante) startGame();
      else { try { audio.stopVictoryBgm(0.6); } catch (_) {} renderSetup(); }
    } else if (act === 'lobby') {
      audio.click();
      destroyScene();
      audio.stopAmbience();
      try { audio.stopVictoryBgm(0.6); } catch (_) {}
      ctx.go('#/lobby');
    }
  });

  scope.on(root, 'click', (e) => {
    const aimBtn = e.target.closest('[data-aim-target]');
    if (aimBtn) {
      // v2.4 #31983: the synthetic click from the SAME tap that opened the aim select (canvas pointerup →
      // labels appear under the finger) must NEVER fire a shot by itself.
      if (!B.aimSelect || B.phase !== 'player' || B.turn !== 'player' || B.busy || B.tension) return;
      if (performance.now() - (B.aimOpenedAt || 0) < 280) return;
      audio.unlock();
      const t = aimBtn.getAttribute('data-aim-target');
      audio.click();
      if (t === 'cancel') { exitAimSelect(); return; }
      if (t !== 'self' && t !== 'dealer') return;
      exitAimSelect();
      playerShoot(t === 'self' ? 'player' : 'dealer');
    }
  });
  scope.on(root, 'pointerover', (e) => {
    const btn = e.target.closest('[data-act="shoot"]');
    if (btn && B.sceneReady && B.scene && !btn.disabled) {
      const t = btn.getAttribute('data-target');
      B.scene.setAim(t === 'self' ? 'self' : 'dealer');
    }
  });
  scope.on(root, 'pointerout', (e) => {
    const btn = e.target.closest('[data-act="shoot"]');
    if (btn && B.sceneReady && B.scene && B.phase === 'player' && !B.aimSelect) B.scene.setAim(null);
  });
  scope.on(window, 'resize', () => {
    if (B.aimSelect) renderAimLabels();
  });

  // ---------------- BOOT ----------------

  if (query.instant === '1') startGame();
  else renderSetup();

  return {
    name: 'buckshot',
    requestExit: onBack,
    // QA-only helpers (used by Playwright visual tests; never shown in UI)
    qaRound(n) {
      const r = clamp(Number(n) || 1, 1, 3);
      if (B.phase === 'setup') startGame();
      setTimeout(() => {
        if (scope.alive) startRound(r);
      }, 40);
    },
    qaItems(obj, dealerObj) {
      Object.assign(B.items, obj || {});
      if (dealerObj) Object.assign(B.ditems, dealerObj);
      renderArena();
    },
    qaDealerPose(mood, pose) {
      if (!B.sceneReady || !B.scene) return false;
      try {
        if (mood && B.scene._setDealerMood) B.scene._setDealerMood(mood);
        if (B.scene._qaDealerPose) B.scene._qaDealerPose(pose || 'idle');
        return true;
      } catch (_) { return false; }
    },
    qaCrate() {
      B.drawActive = true;
      B.phase = 'reload';
      renderArena();
      if (B.sceneReady && B.scene) B.scene.startCrate();
    },
    qaCrateOpen() { if (B.scene && B.scene.openCrate) return B.scene.openCrate(); return false; },
    qaShowCrateHint() { B.crateWaiting = true; showCrateHint(); return true; },
    // v3.3 QA-only: open the 8/8 supply-crate replace/skip panel (phone thumb-panel layout check)
    qaOffer(key) { offerSwap(key || 'magnifier'); return true; },
    // QA-only: force deterministic state (hp / next shell / items / blackout) for visual E2E checks
    qaState(patch) {
      patch = patch || {};
      if (patch.hp) Object.assign(B.hp, patch.hp);
      if (patch.maxHp) B.maxHp = Number(patch.maxHp) || B.maxHp;
      if (Array.isArray(patch.shells)) B.shells = patch.shells.slice();
      if (patch.remaining) Object.assign(B.remaining, patch.remaining);
      if (patch.comp) B.comp = Object.assign({}, patch.comp);
      if (patch.items) { B.items = zeroItems(); Object.assign(B.items, patch.items); }
      if (patch.ditems) { B.ditems = zeroItems(); Object.assign(B.ditems, patch.ditems); }
      if (Array.isArray(patch.itemSlots)) B.itemSlots = patch.itemSlots.slice(0, 8).concat(new Array(Math.max(0, 8 - patch.itemSlots.length)).fill(null));
      if (Array.isArray(patch.dealerSlots)) B.dealerSlots = patch.dealerSlots.slice(0, 8).concat(new Array(Math.max(0, 8 - patch.dealerSlots.length)).fill(null));
      if (patch.blackout) Object.assign(B.blackout, patch.blackout);
      if (patch.defibUsed !== undefined) B.defibUsed = !!patch.defibUsed;
      if (patch.round) B.round = patch.round;
      if (patch.phase) B.phase = patch.phase;
      if (patch.turn) B.turn = patch.turn;
      if (patch.busy !== undefined) B.busy = !!patch.busy;
      if (patch.tension !== undefined) B.tension = !!patch.tension;
      if (patch.dpeek !== undefined) B.dpeek = patch.dpeek;
      if (patch.dpredict !== undefined) B.dpredict = patch.dpredict;
      if (patch.diff) B.diff = patch.diff;
      if (patch.pot !== undefined) B.pot = Math.max(0, Number(patch.pot) || 0);
      if (patch.setIndex !== undefined) B.setIndex = Math.max(0, Number(patch.setIndex) || 0);
      if (patch.toolsThisTurn !== undefined) B.toolsThisTurn = Number(patch.toolsThisTurn) || 0;
      if (patch.turnTimer !== undefined) B.turnTimer = patch.turnTimer === null ? null : { remain: Math.max(0, Number(patch.turnTimer) || 0), last: performance.now() };
      if (patch.peeked !== undefined) B.peeked = patch.peeked;
      if (patch.cuffed !== undefined) B.cuffed = !!patch.cuffed;
      if (patch.playerCuffed !== undefined) B.playerCuffed = !!patch.playerCuffed;
      if (patch.sawed !== undefined) B.sawed = !!patch.sawed;
      if (patch.dsawed !== undefined) B.dsawed = !!patch.dsawed;
      if (patch.aimSelect !== undefined) B.aimSelect = !!patch.aimSelect;
      if (patch.log) B.log = patch.log.slice();
      if (patch.stats) B.stats = Object.assign(B.stats, patch.stats);
      // v3.5.1 QA-only: freeze a dealer THINKING + taunt state for the phone HUD overlap check (#39153)
      if (patch.taunt !== undefined) B.taunt = patch.taunt || null;
      if (patch.dealerThink !== undefined) B.dealerThink = !!patch.dealerThink;
      renderArena();
    },
    // QA-only: exercise the VFX fire path (noise/smoke/sparks/ejected shells) n times and clear spent shells
    qaVfx(n) {
      if (!B.sceneReady || !B.scene) return 0;
      const k = Number(n) || 1;
      for (let i = 0; i < k; i++) {
        try { B.scene.fire({ shell: i % 2 ? 'B' : 'L', target: i % 2 ? 'dealer' : 'self', sawed: false, pump: true }); } catch (_) {}
      }
      return k;
    },
    qaClearShells() { if (B.scene && B.scene.clearSpentShells) B.scene.clearSpentShells(); return true; },
    // QA-only: jump straight to the R3 settlement cash-briefcase reveal (closed → click → opened)
    qaBriefcase() {
      if (B.phase === 'setup') startGame();
      B.round = 3;
      B.phase = 'player';
      B.busy = false;
      onDealerDown();
      return true;
    },
    // QA-only: hand the turn to the Dealer right now (deterministic dealer self-BLANK / cuffs regressions)
    qaDealerTurn() {
      if (B.phase === 'setup') startGame();
      B.shotSeq += 1;
      B.turn = 'dealer';
      B.phase = 'dealer';
      B.busy = false;
      B.tension = false;
      B.dealerThink = true;
      renderArena();
      scheduleDealer();
      return true;
    },
    destroy() {
      destroyScene();
      try { stopHeartbeatTension(); } catch (_) {}
      try { audio.stopVictoryBgm(0.6); audio.restoreBgm(0.15); } catch (_) {}
      audio.stopAmbience();
      scope.destroy();
    },
    // v2.9.1 QA-only (#35091): drive the dealer AI decision core directly (no side effects)
    qaDealerPlan(opts = {}) {
      const rnd = opts.rnd === undefined ? (() => 0.99) : (() => opts.rnd);
      return dealerDecide({ rnd });
    },
    qaDealerMistakeRate(diff, n = 4000) {
      const old = B.diff;
      B.diff = diff;
      let m = 0;
      try { for (let i = 0; i < n; i++) { const plan = dealerDecide(); if (plan.madeMistake) m += 1; } } finally { B.diff = old; }
      return { diff, n, mistakes: m, rate: m / n };
    },
    // v3.3 QA-only: drive the dealer brain under a given table tier (normal / vip / high) without touching the UI
    qaDealerPlanTier(tier, opts = {}) {
      const ot = B.tier;
      B.tier = tier || 'normal';
      try { return dealerDecide({ rnd: opts.rnd === undefined ? (() => 0.99) : (() => opts.rnd) }); } finally { B.tier = ot; }
    },
    qaDealerTierRate(tier, diff, n = 4000) {
      const ot = B.tier, od = B.diff;
      B.tier = tier || 'normal'; B.diff = diff || B.diff;
      let m = 0;
      try { for (let i = 0; i < n; i++) { const plan = dealerDecide(); if (plan.madeMistake) m += 1; } } finally { B.tier = ot; B.diff = od; }
      return { tier, diff, n, mistakes: m, rate: m / n };
    },
    // v2.9 QA-only helpers (#34864 / #34908 / #34930 regressions)
    qaPool() { return getRoundCfg(B.round).pool.slice(); },
    qaHealBlocked(who) { return healBlocked(who === 'dealer' ? 'dealer' : 'player'); },
    // v3.0 QA-only: 1st-person item motion rig inspection
    qaItemMotion() { return B.scene && B.scene.qaItemMotion ? B.scene.qaItemMotion() : null; },
    qaPlayItem(key, opts) { if (!B.sceneReady || !B.scene) return null; return B.scene.playItemUse(key, opts || {}); },
    async qaApplyItem(who, key, opts) {
      const w = who === 'dealer' ? 'dealer' : 'player';
      B.busy = true;
      let res = null;
      try { res = await applyItemEffect(w, key, opts || {}); } catch (_) {}
      B.busy = false;
      if (scope.alive) renderArena();
      return res ? { ejectedLast: !!res.ejectedLast, diedByPill: res.diedByPill || null, healBlocked: !!res.healBlocked } : null;
    },
    debug() {
      const o = odds();
      return {
        screen: 'buckshot',
        daily: B.daily ? B.daily.id : null,
        toolsThisTurn: B.toolsThisTurn || 0,
        crateAuto: (() => { try { return !!state.autoOpenCrate; } catch (_) { return false; } })(),
        phase: B.phase,
        chips: state.chips,
        ante: B.ante,
        tier: B.tier,
        diff: B.diff,
        scene3d: B.scene ? { ready: B.scene.ready, fallback: B.sceneFallback, loaded: B.scene.loaded || [], errors: B.scene.errors || [], info: B.scene.qaInfo ? B.scene.qaInfo() : null } : { fallback: B.sceneFallback, ready: false },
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
        itemSlots: B.itemSlots.slice(),
        dealerSlots: B.dealerSlots.slice(),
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
        selectedItem: B.selectedItem,
        stealMode: B.stealMode,
        offer: B.offer ? { key: B.offer.key, seq: B.offer.seq } : null,
        defibUsed: B.defibUsed,
        stats: Object.assign({}, B.stats),
        shotSeq: B.shotSeq,
        aimSelect: !!B.aimSelect,
        aim: B.aim || null,
        aimBy: B.aimBy || null,
        dpeek: B.dpeek || null,
        log: (B.log || []).slice(0, 8),
        loading: !!B.loading,
        drawing: !!B.drawActive,
        drawShown: B.drawShown,
        drawTotal: B.drawQueue.length,
        reloadNo: B.reloadNo,
        odds: { live: o.live, blank: o.blank, p: o.p },
        over: B.over ? Object.assign({}, B.over) : null,
        endless: B.endless,
        mult: B.mult,
        casePrompt: !!B.casePrompt,
        inverted: !!B.inverted,
        masked: countsMasked(),
        display: B.display ? JSON.parse(JSON.stringify(B.display)) : null,
        hardcore: B.diff === 'hardcore',
        challenge: B.daily ? { id: B.daily.id, no: B.daily.no, name: B.daily.name, rule: B.daily.rule, counter: B.daily.counter, reward: B.daily.reward, dayKey: B.daily.dayKey, timer: B.turnTimer ? +B.turnTimer.remain.toFixed(2) : null, rewardResult: B.challengeReward ? { first: !!B.challengeReward.first, chips: B.challengeReward.chips || 0, title: B.challengeReward.title ? B.challengeReward.title.name : null } : null } : null,
        fireLockAt: B.fireLockAt || 0,
        lastDealerMistake: !!B.lastDealerMistake,
      };
    },
  };
}
