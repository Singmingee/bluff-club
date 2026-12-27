// BLUFF CLUB — GAME 04: BUCKSHOT ROULETTE (벅샷 룰렛)
// v3.5.6 — 원작 Buckshot Roulette 100% 룰 교정 + 4단계 딜러 AI + 난이도별 베팅 상한:
//   Story R1: HP 2/2 · 도구 0개 · 기본 5종 풀 (탄창 [1,2]→[3,2]→[3,2]→[3,3]→[5,2] 반복)
//   Story R2: HP 4/4 · 도구 2개 · 같은 5종 풀 (탄창 [1,1]→[2,2]→[3,2]→[3,3]→[5,2] 반복)
//   Story R3: HP 6/6 (정상 4 + 흐릿 2) · 도구 4개 · HP 2 이하가 되는 타격 → 전선 절단 · HP 1 고정 · 회복 불가 · 다음 타격 즉사
//   R1/R2 패배: 의사 부활 → 잃은 스테이지 재도전 · R3 패배: 런 종료
//   DOUBLE OR NOTHING: 3스테이지 세트 반복 · 스테이지마다 HP 2~4 랜덤 · 9종 풀 · 도구 2~5개 · 아이템 승계
//   수갑 3원칙 · 예언폰(현재 약실 제외) · 매 탄창 플레이어 선공 · 약 50/50 · 종류별 드로우 캡 · 쇠톱 유지 조건
//   원작 모드(기본): 잔탄 카운터 HUD 숨김 · R3 탄 수 비공지 (설정에서 편의 모드로 전환 가능)
//   의도적 확장 유지: 칩·판돈 경제, 4단계 난이도(숨은 고액 테이블 AI 포함), 일일 챌린지, ENDLESS, 잭팟 777, 상점·아바타, 멀티, 4공간·3D

import { createScope, esc, fmt, signed, shuffle, randInt, pick, clamp, pace, kstDay } from '../core/util.js?v=3.5.6';
import { aiDecide, aiMistakeRate } from './buckshot-ai.js?v=3.5.6';
import { icon } from '../core/icons.js?v=3.5.6';
import { RULES, toast } from '../core/ui.js?v=3.5.6';
import { BuckshotScene, PROP_TIPS } from '../game3d/scene.js?v=3.5.6';
import { playItemMotionSfx } from '../game3d/item-motion.js?v=3.5.6';
import { disposeHomeStage } from '../game3d/home.js?v=3.5.6';
import { logEvent } from '../core/social.js?v=3.5.6';
import { recordMissionEvent } from '../core/missions.js?v=3.5.6';
import { setHeartbeatTension, stopHeartbeatTension } from '../core/heartbeat-tense.js?v=3.5.6';
import { todayChallenge, challengeById, challengeHp, challengeDamage, challengeItemBonus, challengePool, challengeLoads, pickChallengeItem, challengeGuaranteed, challengeItemCopies, claimDailyChallengeClear, challengeLiveBonus, challengeTurnChipMult } from '../core/daily-challenge.js?v=3.5.6';

// v2.9 #34796: VIP High Roller tables — entry stake 50,000 / 200,000 (winner takes all ×2.0 × difficulty)
const ANTE_ALLOWED = [100, 250, 500, 1000, 50000, 200000];
const tierOfAnte = (a) => (a >= 200000 ? 'high' : a >= 50000 ? 'vip' : 'normal');
const TIER_LABEL = { normal: '', vip: 'VIP 50K', high: 'HIGH ROLLER 200K' };
// v3.5.6 — 난이도별 베팅 테이블 상한 잠금 (시작 시 강제 클램프 · URL/콘솔 우회 방지)
const DIFF_MAX_ANTE = { easy: 500, normal: 1000, hard: 50000, hardcore: 200000 };
const clampAnteForDiff = (a, diff) => {
  const cap = DIFF_MAX_ANTE[diff] || 1000;
  let best = 100;
  for (const v of ANTE_ALLOWED) if (v <= cap && v <= a) best = v;
  return best;
};

const ITEMS = {
  magnifier: { name: '돋보기', en: 'MAGNIFIER', icon: 'magnifier', short: '이번 탄 확인' },
  drink: { name: '음료 캔', en: 'DRINK CAN', icon: 'can', short: '이번 탄 배출' },
  cuffs: { name: '수갑', en: 'CUFFS', icon: 'cuffs', short: '상대 턴 1회 스킵' },
  saw: { name: '쇠톱', en: 'HANDSAW', icon: 'saw', short: '데미지 ×2' },
  charge: { name: '구급함', en: 'MEDKIT', icon: 'pulse', short: '+1 HP 회복' },
  invert: { name: '반전기', en: 'INVERTER', icon: 'swap', short: '이번 탄 실탄↔공탄' },
  phone: { name: '예언폰', en: 'ORACLE PHONE', icon: 'phone', short: '다음 탄(index 2+) 예언' },
  steal: { name: '스틸칩', en: 'STEAL CHIP', icon: 'chip', short: '상대 도구 훔치기' },
  pill: { name: '유효기간 지난 약', en: 'EXPIRED MEDICINE', icon: 'pill', short: '50% +2 HP · 50% −1 HP' },
};
const ITEM_KEYS = Object.keys(ITEMS);
const MAX_SLOTS = 8;
const DEFAULT_ANTE = 250;

// v3.5.6 — 원작 도구 풀: 스토리 R1~R3는 기본 5종(돋보기·음료 캔(맥주)·구급함(담배)·쇠톱·수갑)만.
// DoN 전용 4종(반전기·예언폰·스틸칩(아드레날린)·유효기간 지난 약)은 DOUBLE OR NOTHING / ENDLESS 풀.
const BASIC_POOL = ['magnifier', 'drink', 'cuffs', 'saw', 'charge'];
const DON_POOL = ['magnifier', 'drink', 'cuffs', 'saw', 'charge', 'invert', 'phone', 'steal', 'pill'];
const STORY_CAPS = { magnifier: 8, drink: 8, cuffs: 8, saw: 8, charge: 2 }; // 종류별 드로우 캡 (원작)
const DON_CAPS = { saw: 3, magnifier: 3, drink: 2, charge: 1, cuffs: 1, pill: 1, phone: 1, steal: 2, invert: 8 };
const DON_LOADS = [[1, 1], [1, 2], [2, 2], [2, 3], [3, 3], [3, 4], [4, 4]]; // 7종 균등 · 실탄 ≤ 공탄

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
    pool: DON_POOL,
    cap: DON_CAPS,
    loads: ENDLESS_LOADS,
    wireCut: true,
    tag: `ENDLESS · STAGE ${n}`,
    rule: `무한 모드 STAGE ${n} · HP ${hp} vs ${hp} · 도구 4개 · 클리어마다 상금 ×1.5`,
    loadsTxt: '4L/4B · 5L/3B · 3L/5B · 6L/3B …',
  };
}

// v3.5.6 — 원작 스토리 탄창 목록 (5개 고정 후 5번째 반복) · 도구 지급 0 / 2 / 4 · 기본 5종 풀
const ROUNDS = [
  {
    round: 1,
    hp: 2,
    items: 0,
    pool: BASIC_POOL,
    cap: STORY_CAPS,
    loads: [[1, 2], [3, 2], [3, 2], [3, 3], [5, 2]],
    wireCut: false,
    tag: 'ROUND 1 · WARM-UP',
    rule: 'HP 2 vs 2 · 도구 없음 · 탄창 1L/2B → 3L/2B',
    loadsTxt: '1L/2B → 3L/2B → 3L/2B → 3L/3B → 5L/2B(반복)',
  },
  {
    round: 2,
    hp: 4,
    items: 2,
    pool: BASIC_POOL,
    cap: STORY_CAPS,
    loads: [[1, 1], [2, 2], [3, 2], [3, 3], [5, 2]],
    wireCut: false,
    tag: 'ROUND 2 · TACTICAL',
    rule: 'HP 4 vs 4 · 재장전마다 도구 2개 (최대 8칸) · 기본 5종',
    loadsTxt: '1L/1B → 2L/2B → 3L/2B → 3L/3B → 5L/2B(반복)',
  },
  {
    round: 3,
    hp: 6,
    items: 4,
    pool: BASIC_POOL,
    cap: STORY_CAPS,
    loads: [[1, 2], [4, 4], [3, 2], [4, 2], [5, 3]],
    wireCut: true,
    tag: 'ROUND 3 · FINAL',
    rule: 'HP 6 vs 6 (정상 4 + 흐릿 2) · 도구 4개 · HP 2 이하 타격 시 전선 절단 → HP 1 고정 · 회복 불가',
    loadsTxt: '1L/2B → 4L/4B → 3L/2B → 4L/2B → 5L/3B(반복)',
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
  const initDiff = qCh ? 'normal' : (() => {
    let d = ['easy', 'normal', 'hard', 'hardcore'].includes(query.diff) ? query.diff : state.difficulty || 'normal';
    if (d === 'hardcore' && !state.hardcoreUnlocked()) d = 'normal';
    return d;
  })();
  // v3.5.6 — 난이도별 베팅 상한 강제 클램프 (URL 쿼리 · 콘솔 우회 방지): easy ≤ 500 · normal ≤ 1,000 · hard ≤ 50,000 · hardcore ≤ 200,000
  const rawAnte = ANTE_ALLOWED.includes(qAnte) ? qAnte : (Number(state.ante) || DEFAULT_ANTE);
  const initialAnte = clampAnteForDiff(rawAnte, initDiff);
  const B = {
    daily: qCh, // { id, no, name, rule, counter, reward, titleId, titleName, dayKey } | null
    challengeReward: null,
    turnTimer: null,
    phase: 'setup', // setup | intro | reload | draw | player | dealer | anim | intermission | double | gameOver
    ante: initialAnte,
    tier: tierOfAnte(initialAnte),
    diff: initDiff,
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
    preds: [], // v3.5.6: player's phone predictions [{ idx, type }] — multiple phones stack (idx 0 = current excluded)
    dpreds: [], // dealer's phone predictions
    cuffed: false, // dealer's next turn skipped (player used cuffs)
    playerCuffed: false, // player's next turn skipped (dealer used cuffs)
    cuffCd: { player: false, dealer: false }, // v3.5.6 수갑 3원칙 ②: just-skipped seat cannot be re-cuffed until it takes a real turn
    drawn: zeroItems(), // v3.5.6 종류별 드로우 캡 counters (player)
    ddrawn: zeroItems(), // (dealer)
    don: false, // v3.5.6 Double or Nothing set mode (3 stages · HP 2~4 random · 9-item pool)
    donHp: 3, donItems: 3, donLoads: null, // per-stage rolled config
    stealDeadline: 0, // v3.5.6 스틸칩 10초 선택 제한 (사용 즉시 소모)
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
    // v3.5.6 DOUBLE OR NOTHING — 3스테이지 세트 반복: 스테이지마다 HP 2~4 랜덤 · 도구 2~5개 · 9종 풀 · 7종 랜덤 탄창
    if (B.don && !B.daily && !B.endless) {
      const hp = B.donHp || 3;
      const items = B.donItems || 3;
      return {
        round: n, hp, items, pool: DON_POOL, cap: DON_CAPS,
        loads: (B.donLoads && B.donLoads.length ? B.donLoads : DON_LOADS).slice(),
        wireCut: false,
        tag: `DOUBLE OR NOTHING · SET ${B.setIndex + 1} · STAGE ${n}`,
        rule: `HP ${hp} vs ${hp} · 도구 ${items}개 · 랜덤 탄창 · 9종 풀 (전선 절단 없음)`,
        loadsTxt: '랜덤 2~8발 (실탄 ≤ 공탄 · 5번째 반복)',
      };
    }
    const base = (B.endless && n > 3 ? endlessCfg(n) : ROUNDS[Math.max(0, Math.min(2, n - 1))]);
    if (!B.daily) return base;
    const id = B.daily.id;
    // 일일 챌린지는 오리지널 확장 — 9종 풀에서 챌린지별 보정 적용
    return Object.assign({}, base, {
      hp: challengeHp(base.hp, id),
      items: base.items + challengeItemBonus(id),
      pool: challengePool(DON_POOL, id),
      loads: challengeLoads(id, n) || base.loads,
      tag: `DAILY · ${B.daily.name}`,
      rule: `${B.daily.name} — ${B.daily.rule} / ${B.daily.counter}`,
    });
  };
  // v3.5.6 — 원작 모드(기본 ON): 잔탄 카운터 HUD 숨김 · R3 탄 수 비공지. 설정에서 토글.
  const origMode = () => { try { return state.origMode !== false; } catch (_) { return true; } };
  const isWireRound = () => !B.don && B.round >= 3;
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
  const countsMasked = () => !!B.inverted || B.diff === 'hardcore' || dailyIs('blind_mag') || blindFirst() || origMode();
  // v2.9 #34908: R3(final round, incl. ENDLESS stage ≥3) HP ≤ 2 or blackout (wiresCut) → ALL healing is blocked (HP +0)
  const healBlocked = (who) => isWireRound() && ((B.hp[who] || 0) <= 2 || !!B.blackout[who]);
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
          <p class="setup-desc">3개 라운드 에스컬레이션 대결! <b>R1 HP 2 · 도구 0개 → R2 HP 4 · 도구 2개 → R3 HP 6(정상 4 + 흐릿 2) · 도구 4개</b>. 매 탄창은 플레이어가 먼저 쏘고, <b>공포탄으로 나를 쏘면 추가 턴</b>. HP 2 이하가 되는 타격은 전선이 끊겨 HP 1 고정(회복 불가 · 다음 타격 즉사)! R1·R2에서 쓰러지면 의사가 되살려 같은 라운드를 다시 도전합니다. R3 클리어 후 <b>더블 오어 낫싱</b>(3스테이지 세트 · HP 2~4 랜덤)으로 상금을 키우세요.</p>
          <div class="bs-round-preview">
            ${ROUNDS.map((r) => `<div class="bs-rp r${r.round}">
              <b class="en">${r.tag}</b>
              <span>${esc(r.rule)}</span>
              <small>탄창 ${esc(r.loadsTxt)}</small>
            </div>`).join('')}
          </div>
          <div class="bs-setup-items">
            <span class="bs-setup-pool-label en">STORY POOL · 기본 5종</span>
            ${BASIC_POOL.map((k) => `<span class="bs-setup-item story">${icon(ITEMS[k].icon, 16)}<b>${ITEMS[k].name}</b><small>${ITEMS[k].short}</small></span>`).join('')}
            <span class="bs-setup-pool-label en">DOUBLE OR NOTHING · +4종</span>
            ${['invert', 'phone', 'steal', 'pill'].map((k) => `<span class="bs-setup-item don">${icon(ITEMS[k].icon, 16)}<b>${ITEMS[k].name}</b><small>${ITEMS[k].short}</small></span>`).join('')}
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
    B.don = false; B.donHp = 3; B.donItems = 3; B.donLoads = null;
    B.drawn = zeroItems(); B.ddrawn = zeroItems();
    B.cuffCd = { player: false, dealer: false };
    B.preds = []; B.dpreds = [];
    B.stealDeadline = 0;
    B.victoryHold = false;
    B.casePrompt = false;
    B.caseOpened = false;
    B.mult = DIFF_MULT[B.diff] || 1;
    if (B.sceneReady && B.scene && B.scene.cancelBriefcase) { try { B.scene.cancelBriefcase(); } catch (_) {} }
    B.phase = 'intro';
    if (B.sceneReady && B.scene && B.scene.dealerCalm) { try { B.scene.dealerCalm(); } catch (_) {} }
    startRound(1);
  }

  async function startRound(n, opts = {}) {
    const keepItems = !!opts.keepItems; // v3.5.6 DoN: 세트 승리 → 다음 세트 STAGE 1로 아이템 승계
    // v3.5.6 DoN: 스테이지마다 HP 2~4 · 도구 2~5 · 랜덤 탄창 5개(DON_LOADS 7종에서) 새로 뽑기
    if (B.don && !B.daily && !B.endless) {
      B.donHp = 2 + randBelow(3); // 2 · 3 · 4
      B.donItems = 2 + randBelow(4); // 2 ~ 5
      B.donLoads = [];
      for (let i = 0; i < 5; i++) B.donLoads.push(DON_LOADS[randBelow(DON_LOADS.length)].slice());
    }
    const cfg = getRoundCfg(n);
    // v2.9.1 #35069: entering a new round/set (incl. the ×2 DOUBLE OR NOTHING run) always clears the victory briefcase
    B.victoryHold = false;
    B.casePrompt = false;
    B.caseOpened = false;
    if (B.sceneReady && B.scene && (B.scene.caseReveal || B.scene.cancelBriefcase)) { try { B.scene.cancelBriefcase(); } catch (_) {} }
    B.round = n;
    B.maxHp = cfg.hp;
    B.hp = { player: cfg.hp, dealer: cfg.hp };
    if (!keepItems) {
      B.items = zeroItems();
      B.ditems = zeroItems();
      B.itemSlots = new Array(8).fill(null);
      B.dealerSlots = new Array(8).fill(null);
      B.drawn = zeroItems();
      B.ddrawn = zeroItems();
      B.offer = null;
      B.offerResolve = null;
    }
    B.blackout = { player: false, dealer: false };
    B.defibUsed = false;
    B.selectedItem = null;
    B.stealMode = false;
    B.stealDeadline = 0;
    if (B.stealTimer) { clearTimeout(B.stealTimer); B.stealTimer = null; }
    B.cuffed = false;
    B.playerCuffed = false;
    B.cuffCd = { player: false, dealer: false };
    B.sawed = false;
    B.dsawed = false;
    B.peeked = null;
    B.dpeek = null;
    B.preds = [];
    B.dpreds = [];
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
      if (n === 3 && !B.don) fx.flash('red');
      if (!(await scope.wait(n === 1 ? 1100 : 1450))) return;
      B.intro = null;
    } else if (!(await scope.wait(180))) return;
    const ok = await runReload(true);
    if (ok) beginTurn('player');
  }

  function nextLoadForRound() {
    const cfg = getRoundCfg(B.round);
    // v3.5.6 — 원작 탄창 목록: 순서 고정 · 5번째 탄창을 계속 반복 (라운드마다 랜덤 아님)
    const list = cfg.loads;
    const idx = Math.min(B.roundReloadIdx, list.length - 1);
    const base = list[idx];
    B.roundReloadIdx += 1;
    // v3.4 — LIVE FLOOD / DOUBLE DRINK counter-balance: +1 live shell in every magazine
    const lb = B.daily ? challengeLiveBonus(B.daily.id) : 0;
    const load = lb ? [base[0] + lb, base[1]] : base.slice();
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
    B.preds = [];
    B.dpreds = [];
    // v3.5.6 쇠톱 유지 조건: 재장전으로 쇠톱을 해제하지 않는다 (맥주로 마지막 탄을 비워 생긴 재장전은 턴 종료 없이 이어짐 ·
    // 사격으로 소모된 경우는 resolveShot에서 이미 해제됨).
    // v3.5.6 수갑 3원칙 ③: 새 탄창 장전 시 수갑은 전부 해제 (아직 스킵이 남아 있어도).
    B.cuffed = false;
    B.playerCuffed = false;
    B.cuffCd = { player: false, dealer: false };
    B.inverted = false; // v2.7 #33607: next magazine → normal LIVE/BLANK counts again
    B.display = null;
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
    const hideCountsNow = countsMasked();
    B.log.unshift(hideCountsNow ? `탄창 장전 (ROUND ${B.round})` : `탄창 장전: LIVE ${live} · BLANK ${blank} (ROUND ${B.round})`);

    // 1) v2.1 SHELL REVEAL: red LIVE / blue BLANK shells line up on the mat ("실탄 N발 · 공탄 M발"),
    //    slide one-by-one into the breech with metallic load SFX, finish with the horizontal pump rack
    //    (찰칵!) and glide smoothly back into the player turn.
    B.loading = { live, blank };
    renderArena();
    // v3.5.6 원작: R1/R2는 실탄·공탄 개수를 알려 주지만 R3(+ DoN)는 섞인 탄만 보여 주고 개수는 말하지 않는다
    const hideRevealCount = origMode() && (B.round >= 3 || B.don);
    showSubtitle(hideRevealCount ? '탄창 장전 — 섞인 탄을 살펴라.' : `실탄 ${live}발 · 공탄 ${blank}발`, 3800);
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
        if (chId) {
          // v3.2 #36281: daily challenge — weighted pool, per-slot copy multiplier + symmetric guarantees
          for (let i = 0; i < cfg.items; i++) keys.push(pickChallengeItem(cfg.pool, chId));
          const gs = challengeGuaranteed(chId, Math.max(0, B.roundReloadIdx - 1));
          for (const g of gs) keys.push(g);
        } else {
          // v3.5.6 종류별 드로우 캡: 캡에 도달한 종류를 빼고 남은 종류에서 균등 추첨
          const drawn = side === 'player' ? B.drawn : B.ddrawn;
          const cap = cfg.cap || {};
          for (let i = 0; i < cfg.items; i++) {
            const avail = cfg.pool.filter((k) => (drawn[k] || 0) < (cap[k] === undefined ? 99 : cap[k]));
            if (!avail.length) break;
            const k = pick(avail);
            drawn[k] = (drawn[k] || 0) + 1;
            keys.push(k);
          }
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
            // v3.5.6 원작: 8칸이 가득 차면 새 도구는 받을 수 없다 (그냥 버려짐 — 교체 제안 없음)
            queue.push({ who: side, key, slot: null, discard: true });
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
          if (it.discard) {
            B.log.unshift(`${it.who === 'player' ? '공급 상자' : '딜러'} — 8칸 가득: ${ITEMS[it.key].name} 받지 못함`);
            if (it.who === 'player') showSubtitle(`8칸 가득 — ${ITEMS[it.key].name} 받지 못함`, 1800);
            B.lastDraw = { who: it.who, key: it.key, seq: ++B.evSeq, discard: true };
            renderArena();
            if (!(await scope.wait(260))) return false;
            B.lastDraw = null;
            continue;
          }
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
        B.cuffCd.player = true; // v3.5.6 수갑 3원칙 ②: 실제 턴을 치기 전까지 다시 수갑을 걸 수 없다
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
      B.cuffCd.player = false; // 실제 턴 시작 → 수갑 재적용 가능
      B.phase = 'player';
      B.dealerThink = false;
      // v3.2 #36281: 1턴 12초 타임어택 — every fresh player turn starts at 12.0 s
      B.turnTimer = dailyIs('time_12s') ? { remain: 12, last: performance.now() } : null;
      renderArena();
      audio.tick();
    } else {
      if (B.cuffed) {
        B.cuffed = false;
        B.cuffCd.dealer = true; // v3.5.6 수갑 3원칙 ②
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
      B.cuffCd.dealer = false; // 실제 턴 시작 → 수갑 재적용 가능
      B.phase = 'dealer';
      B.dealerThink = true;
      renderArena();
      scheduleDealer();
    }
  }

  function checkBlackout(who) {
    if (!isWireRound()) return; // R3 and every ENDLESS stage beyond it (NOT Double or Nothing)
    if (B.hp[who] > 0 && B.hp[who] <= 2 && !B.blackout[who]) {
      // v3.5.6 (P0-6) 원작 전선 절단: HP가 2 이하가 되는 타격을 받으면 제세동기 전선이 잘리고 HP가 1로 고정된다.
      // 이후 어떤 회복 아이템도 무효, 다음 타격은 즉사 (실효 HP 6→5→4→3→컷(1)→0).
      B.hp[who] = 1;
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

  function endStealMode() {
    if (B.stealTimer) { clearTimeout(B.stealTimer); B.stealTimer = null; }
    B.stealMode = false;
    B.stealDeadline = 0;
    if (B.sceneReady && B.scene) {
      try { B.scene.setStealPick(false); } catch (_) {}
    }
  }
  function cancelStealMode() {
    if (!B.stealMode) return;
    // v3.5.6 (P1-5) 원작: 스틸칩은 사용 즉시 소모 — 취소해도 돌아오지 않는다
    endStealMode();
    B.log.unshift('스틸칩 취소 — 빈손 소모.');
    showSubtitle('스틸칩 취소 — 빈손 소모', 1800);
    renderArena();
  }

  function consumePlayerSteal() {
    if (B.items.steal > 0) {
      B.items.steal -= 1;
      const si = B.itemSlots.indexOf('steal');
      if (si >= 0) B.itemSlots[si] = null;
    }
  }

  function enterStealMode() {
    if (B.phase !== 'player' || B.busy || B.tension) return;
    if (B.items.steal <= 0) return;
    // v3.5.6 (P1-5) 원작 아드레날린(스틸칩): 사용 즉시 소모 · 대상이 없거나 10초 안에 고르지 않으면 빈손 소모.
    consumePlayerSteal();
    try { state.recordCombat({ item: 'steal' }); } catch (_) {}
    const keys = stealableForPlayer();
    if (!keys.length) {
      B.log.unshift('스틸칩: 훔칠 상대 도구가 없다 — 빈손 소모.');
      showSubtitle('훔칠 상대 도구가 없다 — 스틸칩 소모', 2200);
      renderArena();
      return;
    }
    clearItemSelection();
    B.stealMode = true;
    B.stealDeadline = Date.now() + 10000;
    if (B.sceneReady && B.scene) {
      try { B.scene.setStealPick(true); } catch (_) {}
    }
    B.tipHoldUntil = 0;
    const tipEl = root.querySelector('#bs3dTip');
    if (tipEl) tipEl.classList.remove('show');
    showSubtitle('훔칠 아이템을 선택하세요 — 10초', 3200);
    audio.click();
    if (B.stealTimer) clearTimeout(B.stealTimer);
    B.stealTimer = setTimeout(() => {
      B.stealTimer = null;
      if (!B.stealMode || !scope.alive) return;
      endStealMode();
      B.log.unshift('스틸칩 시간 초과 — 빈손 소모.');
      showSubtitle('시간 초과 — 스틸칩 소모', 2000);
      try { audio.error(); } catch (_) {}
      renderArena();
    }, 10000);
    renderArena();
  }

  function stealFromOpponent(key) {
    if (!B.stealMode) return;
    usePlayerItem('steal', key);
  }

  // ---------------- ITEM EFFECTS (shared by player, dealer & steal) ----------------

  function addPred(list, idx, type) {
    const ex = list.find((p) => p.idx === idx);
    if (ex) ex.type = type;
    else list.push({ idx, type });
  }
  function shiftPredList(list, onPeek) {
    for (let i = list.length - 1; i >= 0; i--) {
      const pr = list[i];
      pr.idx -= 1;
      if (pr.idx < 0) list.splice(i, 1);
      else if (pr.idx === 0) { list.splice(i, 1); onPeek(pr.type); }
    }
  }
  function afterShellShift() {
    // v3.5.6: phone predictions are 0-based offsets from the CURRENT front shell; multiple phones stack.
    shiftPredList(B.preds, (t) => {
      B.peeked = t;
      showSubtitle(`현재 탄은 ${t === 'L' ? '실탄' : '공탄'}이다.`, 2800);
    });
    shiftPredList(B.dpreds, (t) => { B.dpeek = t; });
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
        if (B.cuffed || B.cuffCd.dealer) { clearFlash(); return { ejectedLast: false }; } // #35540 / v3.5.6 수갑 3원칙 ②
        B.cuffed = true;
        B.log.unshift('수갑: 딜러의 다음 턴을 건너뜁니다!');
        showSubtitle('수갑 — 딜러의 다음 턴을 건너뛴다.', 2200);
      } else {
        if (B.playerCuffed || B.cuffCd.player) { clearFlash(); return { ejectedLast: false }; }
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
      // v3.5.6 (P1-4) 원작: 만HP이거나 전선 절단 후에도 담배(구급함)는 사용 가능 — 아이템만 소모되고 효과는 0.
      if (healBlocked(who) || B.hp[who] >= B.maxHp) {
        if (isWireRound() && (B.hp[who] || 0) <= 2) B.blackout[who] = true;
        const blocked = healBlocked(who);
        B.log.unshift(isP
          ? `구급함: 효과 없음 — HP +0 (${B.hp.player}/${B.maxHp}${blocked ? ' · 전선 절단' : ' · 만HP'})`
          : `딜러가 구급함을 썼지만 효과 없음 — HP +0 (${B.hp.dealer}/${B.maxHp})`);
        showSubtitle(blocked ? '제세동기 오프라인 — 회복 불가 (HP +0)' : 'HP가 이미 가득 참 — 효과 없음 (+0)', 1800);
        try { audio.error(); } catch (_) {}
        renderArena();
        if (!(await scope.wait(480))) return { ejectedLast: false };
        clearFlash();
        return { ejectedLast: false, healBlocked: blocked, noEffect: true };
      }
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
        for (const pr of B.preds) if (pr.idx === 0) pr.type = pr.type === 'L' ? 'B' : 'L';
        for (const pr of B.dpreds) if (pr.idx === 0) pr.type = pr.type === 'L' ? 'B' : 'L';
        B.log.unshift(isP ? `반전기: 이번 탄이 ${shellName(neu)}(으)로 반전!` : '딜러가 반전기를 사용했습니다 — 탄 종류가 뒤바뀌었습니다.');
        showSubtitle('반전기 — 이번 탄의 실탄↔공탄이 뒤바뀐다.', 2300);
      }
      audio.invert();
      renderArena();
      if (!(await scope.wait(760))) return { ejectedLast: false };
    } else if (key === 'phone') {
      const len = B.shells.length;
      // v3.5.6 (P0-5) 원작 예언폰: 현재 약실은 절대 알려주지 않는다 — 남은 탄 중 2번째 이후(idx 1..len-1)만 무작위 1발.
      // 남은 탄이 1발뿐이면 "How unfortunate…" — 아무것도 알려주지 않고 소모된다. 여러 장 사용 가능(같은 탄 허용).
      if (len <= 1) {
        if (isP) {
          B.log.unshift('예언폰: 유감스럽게도... 남은 탄이 1발뿐이다.');
          showSubtitle('유감스럽게도... 더 볼 탄이 없다.', 2600);
        } else {
          B.log.unshift('딜러가 예언폰을 썼지만 실패했다 — 남은 탄이 1발뿐이다.');
          showSubtitle('딜러의 예언폰이 빈손으로 돌아왔다.', 1800);
        }
        audio.phone();
        renderArena();
        if (!(await scope.wait(780))) return { ejectedLast: false };
        clearFlash();
        return { ejectedLast: false, phoneFail: true };
      }
      const idx = 1 + randBelow(len - 1);
      const type = B.shells[idx];
      const phrase = phonePhrase(idx, type, len);
      if (isP) {
        addPred(B.preds, idx, type);
        B.log.unshift(`예언폰: ${phrase}`);
        showSubtitle(phrase, 4200);
      } else {
        addPred(B.dpreds, idx, type);
        B.log.unshift(`딜러가 예언폰을 사용했습니다 — 앞으로 ${idx + 1}번째 탄을 안다.`);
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
  // v3.5.6 수갑 3원칙 ②: SKIP 대기 중이거나 방금 스킵된(쿨다운) 좌석의 수갑은 훔쳐도 적용되지 않으므로 후보에서 제외
  function stealableForPlayer() {
    return stealableKeys(B.ditems).filter((k) => !(k === 'cuffs' && (B.cuffed || B.cuffCd.dealer)));
  }

  // dealer-only: dealer steal chip (player uses the 2-step steal mode above). Item is applied immediately.
  async function useSteal(who, chosenKey = null) {
    if (who !== 'dealer') return false;
    const victim = 'player';
    const vinv = invOf(victim);
    const inv = invOf(who);
    if (inv.steal <= 0) return false;
    const keys = stealableKeys(vinv);
    if (!keys.length) return false;
    // dealer AI never steals a handsaw unless the front shell is certainly LIVE, and never an already-pending cuff
    const pool = keys.filter((k) => (k !== 'saw' || dealerSawSafe()) && !(k === 'cuffs' && (B.playerCuffed || B.cuffCd.player)));
    if (!pool.length) return false;
    const stolen = chosenKey && pool.includes(chosenKey) ? chosenKey : pick(pool);
    inv.steal -= 1;
    const thiefSlots = B.dealerSlots;
    const tsi = thiefSlots.indexOf('steal');
    if (tsi >= 0) thiefSlots[tsi] = null;
    vinv[stolen] -= 1;
    const victimSlots = B.itemSlots;
    const vsi = victimSlots.indexOf(stolen);
    if (vsi >= 0) victimSlots[vsi] = null;
    B.log.unshift(`딜러 스틸칩: 내 ${ITEMS[stolen].name}을(를) 훔쳐 즉시 사용!`);
    showSubtitle(`스틸칩 — ${ITEMS[stolen].name}을(를) 훔쳐 사용한다.`, 2300);
    audio.steal();
    audio.chipCascade();
    renderArena();
    if (!(await scope.wait(520))) return false;
    return applyItemEffect(who, stolen, { stolen: true });
  }

  // ---------------- PLAYER ACTIONS ----------------

  function canUseItem(key) {
    if (B.phase !== 'player' || B.busy || B.shells.length === 0) return false;
    if (B.crateWaiting || B.drawActive) return false; // v3.2.1 (#37099): crate waiting / opening → items locked
    if (dailyIs('one_tool_turn') && (B.toolsThisTurn || 0) >= 1) return false; // v3.4 한 턴에 도구 1개 제한
    if (B.items[key] <= 0) return false;
    // v3.5.6 원작: 돋보기 재사용·만HP 담배·전선 절단 후 담배·빈손 스틸칩 모두 '버리기'로 사용 가능 (P1-4/P1-5/P2-2)
    if (key === 'cuffs' && (B.cuffed || B.cuffCd.dealer)) return false; // 수갑 3원칙 ②
    if (key === 'saw' && B.sawed) return false; // 중첩 불가
    return true;
  }

  function itemDisableReason(key) {
    if (dailyIs('one_tool_turn') && (B.toolsThisTurn || 0) >= 1) return '이번 턴 도구 1개 제한 — 이미 사용함';
    if (B.items[key] <= 0) return '보유 도구 없음';
    if (key === 'cuffs' && (B.cuffed || B.cuffCd.dealer)) return 'SKIP 대기 / 방금 스킵됨 — 실제 턴을 치기 전에는 다시 걸 수 없음';
    if (key === 'saw' && B.sawed) return '이미 쇠톱 장착됨';
    if (key === 'charge' && healBlocked('player')) return '제세동기 오프라인 — 사용 가능하지만 효과 없음 (+0)';
    if (key === 'charge' && B.hp.player >= B.maxHp) return 'HP가 이미 가득 참 — 사용 가능하지만 효과 없음 (+0)';
    if (key === 'steal' && B.items.steal > 0 && stealableForPlayer().length === 0) return '훔칠 상대 도구 없음 — 사용하면 빈손 소모';
    if (key === 'steal') return '사용 즉시 소모 · 10초 안에 훔칠 도구를 고르세요 (취소·시간 초과 시 빈손 소모)';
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
    if (key === 'steal') {
      // v3.5.6 (P1-5): 1단계 = usePlayerItem('steal') → 즉시 소모 + 훔칠 도구 선택 모드 (10초)
      //                   2단계 = usePlayerItem('steal', chosenKey) → 이미 소모된 스틸칩으로 훔친 도구 즉시 사용
      if (chosenKey === null) {
        if (B.phase !== 'player' || B.busy || B.tension) return;
        if (dailyIs('one_tool_turn') && (B.toolsThisTurn || 0) >= 1) return;
        addTurnTimer(4);
        enterStealMode();
        return;
      }
      if (!B.stealMode) return;
      if (chosenKey === 'cuffs' && (B.cuffed || B.cuffCd.dealer)) {
        showSubtitle('SKIP 대기 / 방금 스킵됨 — 이미 수갑이 걸린 대상이다. 다른 도구를 고르세요.', 2200);
        try { audio.error(); } catch (_) {}
        return;
      }
      if (!stealableForPlayer().includes(chosenKey)) return;
      endStealMode();
      audio.click();
      addTurnTimer(4);
      B.busy = true;
      if (B.sceneReady && B.scene && B.scene.pulseItem) B.scene.pulseItem('steal', 'player');
      // v3.5.6 fix: 훔친 도구는 상대(딜러)의 보유 수·슬롯에서 반드시 제거한다 (스틸칩은 진입 시 이미 소모됨)
      if (B.ditems[chosenKey] > 0) B.ditems[chosenKey] -= 1;
      const dsi = B.dealerSlots.indexOf(chosenKey);
      if (dsi >= 0) B.dealerSlots[dsi] = null;
      B.log.unshift(`스틸칩: 딜러의 ${ITEMS[chosenKey].name}을(를) 훔쳐 즉시 사용!`);
      showSubtitle(`스틸칩 — ${ITEMS[chosenKey].name}을(를) 훔쳐 사용한다.`, 2300);
      audio.steal();
      audio.chipCascade();
      renderArena();
      if (!(await scope.wait(420))) { B.busy = false; return; }
      if (!scope.alive) { B.busy = false; return; }
      const res = await applyItemEffect('player', chosenKey, { stolen: true });
      B.busy = false;
      if (!scope.alive) return;
      await afterPlayerItemResult(res);
      return;
    }
    if (B.selectedItem) clearItemSelection();
    if (!canUseItem(key)) return;
    audio.click();
    // v3.2 #36281: 아이템 사용 시 타이머 +4초 연장
    addTurnTimer(4);
    B.busy = true;
    renderArena();
    const res = await applyItemEffect('player', key);
    B.busy = false;
    if (!scope.alive) return;
    await afterPlayerItemResult(res);
  }

  // shared tail for a finished player item: pill death (R1/R2 doctor revive vs R3 defeat) · last-shell drink → reload
  async function afterPlayerItemResult(res) {
    if (res && res.diedByPill === 'player') {
      // v2.8: HP === 0 by expired medicine
      B.stats.deaths += 1;
      B.log.unshift('유효기간 지난 약의 부작용으로 쓰러졌다.');
      renderArena();
      if (canDoctorRevive()) { await doctorRevive(); return; }
      endGameLose();
      return;
    }
    if (res && res.ejectedLast && B.hp.player > 0 && B.hp.dealer > 0) {
      const ok = await runReload(false);
      if (ok) beginTurn('player');
      return;
    }
    renderArena();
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
  // v3.5.6 — 4단계 딜러 AI (js/games/buckshot-ai.js 순수 코어): easy < normal < hard < hardcore 계단식 지능
  //   easy 실수 40% · normal 20% · hard 4% · hardcore 0% (최적 기댓값/킬각 · 도구 콤보 · 낭비 0)
  // v3.3 internal: high-stakes table brain level (never surfaced in UI / notes)
  //   0 = GENERAL (standard difficulty AI) · 1 = 50K table (+edge) · 2 = 200K table (+edge)
  const tierBrainLevel = () => (B.tier === 'high' ? 2 : B.tier === 'vip' ? 1 : 0);
  function dealerFrontKnown(o) {
    if (B.dpeek === 'L' || B.dpeek === 'B') return B.dpeek;
    if (o.live === 0 && o.total > 0) return 'B';
    if (o.blank === 0 && o.total > 0) return 'L';
    return null;
  }
  // is it safe for the dealer AI to take a saw right now (it will only ever fire it at the player)?
  function dealerSawSafe() {
    if (B.dpeek === 'L') return true;
    if (B.dpeek === 'B') return false;
    const o = odds();
    if (o.total > 0 && o.live === o.total) return true; // every remaining shell is certainly LIVE
    return false;
  }
  function buildDealerAIView() {
    const n = B.shells.length;
    const known = new Array(n).fill(null);
    if (B.dpeek === 'L' || B.dpeek === 'B') known[0] = B.dpeek;
    for (const pr of B.dpreds) if (pr.idx >= 0 && pr.idx < n) known[pr.idx] = pr.type;
    return {
      diff: B.diff,
      tierLv: tierBrainLevel(),
      me: { hp: B.hp.dealer, maxHp: B.maxHp, items: B.ditems },
      opp: { hp: B.hp.player, maxHp: B.maxHp, items: B.items },
      remaining: { live: B.remaining.live, blank: B.remaining.blank },
      total: n,
      known,
      sawed: !!B.dsawed,
      oppCuffed: !!B.playerCuffed,
      oppCuffCd: !!B.cuffCd.player,
      meHealBlocked: healBlocked('dealer'),
      oppHealBlocked: healBlocked('player'),
    };
  }
  function dealerDecide({ rnd = Math.random } = {}) {
    const plan = aiDecide(buildDealerAIView(), rnd);
    const out = {
      diff: B.diff,
      madeMistake: !!plan.madeMistake,
      action: plan.action,
      key: plan.key || null,
      stealKey: plan.stealKey || null,
      target: plan.action === 'shoot' ? (plan.target === 'dealer' ? 'dealer' : 'player') : null,
      front: plan.front || null,
    };
    // v2.9 #34864 HARD RULES — a sawed barrel is ONLY fired at the player. Never saw → self-shot.
    if (out.action === 'shoot' && B.dsawed) {
      const o = odds();
      const knownNow = B.dpeek;
      if (knownNow === 'B' || o.live === 0) {
        B.dsawed = false;
        B.log.unshift('딜러가 공탄에 쇠톱을 아꼈다.');
        out.target = 'dealer';
      } else out.target = 'player';
    }
    return out;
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
    if (key === 'cuffs' && (B.playerCuffed || B.cuffCd.player)) return; // #35540 + v3.5.6 수갑 3원칙 ②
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
      if (!res) {
        // nothing stealable → burn the chip and re-decide (never loop on the same failed steal)
        if (B.ditems.steal > 0) {
          B.ditems.steal -= 1;
          const si = B.dealerSlots.indexOf('steal');
          if (si >= 0) B.dealerSlots[si] = null;
        }
        B.log.unshift('딜러 스틸칩 — 훔칠 도구 없음 (빈손 소모)');
      } else if (res.ejectedLast && B.hp.player > 0 && B.hp.dealer > 0) {
        const ok = await runReload(false);
        if (ok) beginTurn('player'); // v3.5.6: reload → player first
        return;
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
      beginTurn('player'); // v3.5.6 (P0-3): every freshly loaded magazine starts with the player's turn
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
    // v3.5.6 (P1-3): 사격 1회로 소모 — 단, 딜러가 공탄으로 자신을 쏴 추가 턴을 이어 가면 쇠톱은 다음 발사까지 유지된다
    if (shooter === 'player') B.sawed = false;
    else if (!(shell === 'B' && target === 'dealer')) B.dsawed = false;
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
        // v2.7 #33202/#33403: HP === 0 death — clean blackout.
        // v3.5.6 (P0-8) 원작: Story R1/R2는 의사가 제세동기로 부활시켜 잃은 스테이지를 재도전 (R3·DoN·ENDLESS·챌린지는 런 종료)
        B.stats.deaths += 1;
        if (canDoctorRevive()) { await doctorRevive(); return; }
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

    // v3.5.6 (P0-4 ①): 자공탄(공탄 자해) 추가 턴은 수갑 스킵을 소모하지 않는다 — 수갑 해제 블록 삭제.

    let reloaded = false;
    if (B.shells.length === 0) {
      const ok = await runReload(false);
      if (!ok || myShot !== B.shotSeq) return;
      if (['gameOver', 'intermission', 'double', 'intro'].includes(B.phase)) return;
      reloaded = true;
    }

    if (reloaded) {
      // v3.5.6 (P0-3) 원작 싱글: 매 탄창마다 플레이어가 무조건 선공 · 수갑은 재장전에서 전부 해제됨 (3원칙 ③)
      if (myShot !== B.shotSeq) return;
      beginTurn('player');
      return;
    }

    if (nextTurn === 'dealer' && B.cuffed) {
      B.cuffed = false;
      B.cuffCd.dealer = true; // v3.5.6 수갑 3원칙 ②: 실제 턴을 치기 전까지 다시 걸 수 없음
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
      B.cuffCd.player = true;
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

  // v3.5.6 (P0-8) — Story R1/R2 defeat: the doctor revives you with the defibrillator and you retry the lost stage
  // from the top (R3, Double or Nothing, ENDLESS and daily challenge remain real run-enders).
  function canDoctorRevive() {
    return !B.daily && !B.endless && !B.don && B.setIndex === 0 && B.round < 3;
  }
  async function doctorRevive() {
    if (!scope.alive) return;
    B.phase = 'anim';
    B.busy = true;
    B.tension = false;
    B.stats.revives = (B.stats.revives || 0) + 1;
    B.log.unshift(`의사가 제세동기로 되살렸다 — ROUND ${B.round} 처음부터 재도전! (사망 ${B.stats.deaths}회)`);
    triggerHitBlackout(900);
    showSubtitle('일어나. 밤은 아직 일러.', 2400);
    try { audio.thump(); } catch (_) {}
    if (!(await scope.wait(1250))) return;
    if (!scope.alive) return;
    try { audio.defibShock(); } catch (_) {}
    fx.flash('white');
    fx.shake('md');
    if (!(await scope.wait(760))) return;
    if (!scope.alive) return;
    B.skipIntro = true;
    startRound(B.round);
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
    B.over = { win: true, payout: pot, net, ante: B.ante, pot, sets: B.setIndex + 1, don: !!B.don, banked: true, rounds: 3, mult: B.mult };
    if (B.sceneReady && B.scene && B.scene.cancelBriefcase) { try { B.scene.cancelBriefcase(); } catch (_) {} }
    renderArena();
  }

  // v3.5.6 (P0-7) 원작 DOUBLE OR NOTHING — 3스테이지 세트 반복:
  //   스테이지마다 HP 2~4 랜덤 · 도구 2~5개 · 9종 풀 · 탄창 7종 랜덤(실탄 ≤ 공탄) · 세트 간 아이템 승계 · 사망 = 런 종료
  //   (칩 판돈 ×2 정산 경제는 이 게임의 오리지널 확장으로 유지)
  function doubleDown() {
    if (B.phase !== 'double') return;
    audio.cashout();
    // v3.1 #36028: leaving the victory briefcase for the ×2 run → back to the in-game BGM (fades Transmission out)
    try { audio.startIngameBgm(); } catch (_) {}
    B.pot = B.pot * 2;
    B.don = true;
    B.setIndex += 1;
    const keepItems = B.setIndex > 1; // 이전 세트 STAGE 3의 도구를 그대로 다음 세트 STAGE 1으로 승계
    if (B.sceneReady && B.scene) B.scene.focusMonitor(2.0);
    B.skipIntro = true;
    B.log.unshift(`DOUBLE OR NOTHING! 상금 ×2 → ${fmt(B.pot)} CHIPS · 새 3스테이지 세트 도전 (SET ${B.setIndex + 1}${keepItems ? ' · 도구 승계' : ''})`);
    fx.flash('gold');
    fx.float(`2× → ${fmt(B.pot)} CHIPS`, fx.w / 2, fx.h * 0.34, { color: '#ffe1a1', size: 32 });
    renderArena();
    startRound(1, { keepItems });
    setTimeout(() => {
      if (!scope.alive || !B.don) return;
      const c = getRoundCfg(1);
      if (B.sceneReady && B.scene && B.scene.showRoundBanner) B.scene.showRoundBanner(`SET ${B.setIndex + 1} · STAGE 1`, c.hp, 1900);
      for (let i = 0; i < c.hp; i++) setTimeout(() => { if (scope.alive) try { audio.retroBeep(i); } catch (_) {} }, 560 + i * 190);
      showSubtitle(`DOUBLE OR NOTHING SET ${B.setIndex + 1} 시작 — HP ${c.hp} vs ${c.hp} · 도구 ${c.items}개`, 2400);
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
    const dispMax = B.display ? B.display.maxHp : B.maxHp;
    const lostCount = B.hitPulse && B.hitPulse.who === who ? B.hitPulse.dmg : 0;
    const startLost = dispHpNow;
    const wire = isWireRound() || (B.display && B.display.wire);
    for (let i = 0; i < dispMax; i++) {
      const on = i < dispHpNow;
      const justLost = !on && i >= startLost && i < startLost + lostCount;
      // v3.5.6 원작 R3 HP 6칸 = 정상 4 + 흐릿(faded) 2 — 마지막 두 칸은 전선 절단 임박 구간
      const faded = wire && dispMax === 6 && i >= 4;
      out += `<span class="hp-cell ${on ? 'on' : 'off'}${faded ? ' faded' : ''}${justLost ? ' lost' : ''}${B.healPulse && B.healPulse.who === who && on ? ' healed' : ''}">${icon('heart', 13)}</span>`;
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
    const orig = origMode();
    if (loading) {
      const total = loading.live + loading.blank;
      const seqTypes = [...Array(loading.live).fill('L'), ...Array(loading.blank).fill('B')];
      // v3.5.6 원작 모드: R3·DoN은 개수를 말하지 않고 섞인 탄만 보여 준다
      const hide = orig && (B.round >= 3 || B.don);
      if (hide) {
        const mixed = [...Array(total).fill('?')];
        return `<div class="bs-nextwrap orig">
          <span class="bs-next-label en">LOADING CHAMBERS · 탄창 장전</span>
          <div class="bs-next loading-tag"><b class="bs-next-txt">섞인 탄 ${total}발 장전 중…</b></div>
        </div>
        <div class="bs-tube">
          <span class="bs-tube-label en">SHELLS · ${total}발</span>
          <div class="bs-caps bs-loadcaps">${mixed.map((t, i) => capsuleHTML(t, 'load-in', i)).join('')}</div>
        </div>`;
      }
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
    // v3.5.6 원작 모드(기본): 잔탄 카운터 HUD 없음 — 현재 약실에 대한 '내가 아는 정보'(돋보기·예언폰)만 보여 준다
    if (orig) {
      const peekType = B.peeked;
      const preds = B.preds.slice().sort((x, y) => x.idx - y.idx);
      const predHTML = preds.length
        ? preds.map((pr) => `<span class="bs-pred">${icon('phone', 11)} ${pr.idx === 0 ? '바로 다음 탄' : `앞으로 ${pr.idx + 1}번째 탄`}… <b>${pr.type === 'L' ? '실탄' : '공탄'}</b></span>`).join('')
        : '';
      return `<div class="bs-nextwrap orig">
        <span class="bs-next-label en">NEXT CHAMBER · 다음 탄 <small class="bs-orig-tag">원작 모드 · 잔탄 카운터 숨김</small></span>
        <div class="bs-next ${peekType === 'L' ? 'live' : peekType === 'B' ? 'blank' : ''}${peekType ? ' peek-glow' : ''}">
          ${capsuleHTML(peekType)}
          <b class="bs-next-txt">${peekType === 'L' ? 'LIVE · 실탄!' : peekType === 'B' ? 'BLANK · 공포탄!' : '미확인 · 직접 기억하자'}</b>
        </div>
        ${predHTML}
      </div>`;
    }
    const masked = countsMasked();
    const dr = dispRemaining();
    const dShells = dispShellsLeft();
    const dComp = B.display ? B.display.comp : B.comp;
    const liveCaps = Array.from({ length: dr.live }, () => capsuleHTML(masked ? null : 'L')).join('');
    const blankCaps = Array.from({ length: dr.blank }, () => capsuleHTML(masked ? null : 'B')).join('');
    const peekType = B.peeked;
    const magLeft = Number(B.items && B.items.magnifier) || 0;
    const peekTxt = peekType === 'L' ? 'LIVE · 실탄!' : peekType === 'B' ? 'BLANK · 공포탄!'
      : masked ? '? · 미확인'
      : (magLeft > 0 ? `${icon('magnifier', 11)} 미확인 · 돋보기로 확인` : '미확인 · 다음 탄');
    const predHTML = B.preds.slice().sort((x, y) => x.idx - y.idx)
      .map((pr) => `<span class="bs-pred">${icon('phone', 11)} ${pr.idx === 0 ? '바로 다음 탄' : `앞으로 ${pr.idx + 1}번째 탄`}… <b>${pr.type === 'L' ? '실탄' : '공탄'}</b></span>`)
      .join('');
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
            ${B.intro.round === 3 && !B.don ? `<span class="bs-ovp danger">${icon('shield', 13)} 전선 절단 · HP 1 고정 · 회복 차단</span>` : ''}
            ${B.intro.round < 3 && !B.daily && !B.endless && !B.don ? `<span class="bs-ovp">${icon('shield', 13)} 쓰러지면 의사 부활 → 재도전</span>` : ''}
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
          <div class="bs-over-kicker en">SURVIVED · ${B.don ? `SET ${B.setIndex + 1} STAGE 3 CLEAR` : 'ROUND 3 CLEAR'} · ×2 CHAIN</div>
          <h2 class="bs-over-title en bs-mono-result">DOUBLE OR NOTHING <small class="en">· ×2 도전 또는 정산</small></h2>
          <p class="bs-over-sub">지금까지의 상금 — <b>새 3스테이지 세트</b>(스테이지마다 HP 2~4 랜덤 · 도구 2~5개 · 9종 풀)를 돌파하면 판돈이 ×2!${B.setIndex > 0 ? ' STAGE 3의 도구는 다음 세트로 그대로 승계됩니다.' : ''}</p>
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
          <div class="rc-row"><span>의사 부활</span><b class="tabular">${stt.revives || 0}</b></div>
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
            <span class="en">SHOOT DEALER</span><small>${origMode() ? '딜러 쏘기' : `딜러 쏘기 · LIVE ${countsMasked() ? '??' : Math.round(dispOdds().p * 100) + '%'}`}</small>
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
    // v3.5.6 QA hooks — rule verification (canUse / forced shot / reload / cfg / difficulty)
    qaCanUse(key) { return canUseItem(key); },
    qaDisableReason(key) { return itemDisableReason(key); },
    qaShoot(shooter, target) {
      if (B.phase === 'setup' || B.phase === 'gameOver') return false;
      if (!B.shells.length) return false;
      B.phase = shooter === 'player' ? 'player' : 'dealer';
      B.turn = shooter;
      B.busy = false; B.tension = false; B.dealerThink = false;
      resolveShot(shooter === 'player' ? 'player' : 'dealer', target === 'player' ? 'player' : 'dealer');
      return true;
    },
    qaReload() {
      if (B.phase === 'setup') return Promise.resolve(false);
      B.skipIntro = true;
      return runReload(false);
    },
    qaCfg(n) {
      const c = getRoundCfg(n || B.round);
      return { hp: c.hp, items: c.items, pool: c.pool.slice(), cap: Object.assign({}, c.cap || {}), loads: c.loads.map((x) => x.slice()), wireCut: !!c.wireCut, rule: c.rule, tag: c.tag };
    },
    qaDiff(d) {
      if (!['easy', 'normal', 'hard', 'hardcore'].includes(d)) return false;
      B.diff = d; B.mult = DIFF_MULT[d] || 1; renderArena(); return true;
    },
    qaUsePlayerItem(key, chosen) { usePlayerItem(key, chosen === undefined ? null : chosen); return true; },
    qaCancelSteal() { cancelStealMode(); return true; },
    qaStealMode() { return !!B.stealMode; },
    qaStartRound(n, opts) { startRound(n, opts || {}); return true; },
    qaDouble() { if (B.phase !== 'double') return false; doubleDown(); return true; },
    qaHeal(who) { checkBlackout(who === 'dealer' ? 'dealer' : 'player'); renderArena(); return true; },
    qaAI(view, rnd) { const r = rnd === undefined ? 0.99 : Number(rnd); return aiDecide(view, () => r); },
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
      if (patch.dpreds !== undefined) B.dpreds = Array.isArray(patch.dpreds) ? patch.dpreds.map((p) => Object.assign({}, p)) : [];
      if (patch.preds !== undefined) B.preds = Array.isArray(patch.preds) ? patch.preds.map((p) => Object.assign({}, p)) : [];
      if (patch.cuffCd) Object.assign(B.cuffCd, patch.cuffCd);
      if (patch.don !== undefined) B.don = !!patch.don;
      if (patch.donHp !== undefined) B.donHp = Number(patch.donHp) || 3;
      if (patch.donItems !== undefined) B.donItems = Number(patch.donItems) || 3;
      if (patch.donLoads !== undefined) B.donLoads = Array.isArray(patch.donLoads) ? patch.donLoads.map((x) => x.slice()) : null;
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
      if (patch.settled !== undefined) B.settled = !!patch.settled;
      // v3.5.1 QA-only: freeze a dealer THINKING + taunt state for the phone HUD overlap check (#39153)
      if (patch.taunt !== undefined) B.taunt = patch.taunt || null;
      if (patch.dealerThink !== undefined) B.dealerThink = !!patch.dealerThink; else B.dealerThink = false;
      // v3.5.6 QA-only: invalidate any in-flight shot/dealer continuation so a seeded state is never overwritten by a stale async chain
      B.shotSeq += 1;
      B.display = null;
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
      return aiMistakeRate(diff, n);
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
      return res ? { ejectedLast: !!res.ejectedLast, diedByPill: res.diedByPill || null, healBlocked: !!res.healBlocked, phoneFail: !!res.phoneFail, noEffect: !!res.noEffect } : null;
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
        prediction: B.preds.length ? Object.assign({}, B.preds.slice().sort((x, y) => x.idx - y.idx)[0]) : null,
        predictions: B.preds.map((p) => Object.assign({}, p)),
        dpredictions: B.dpreds.map((p) => Object.assign({}, p)),
        cuffCd: Object.assign({}, B.cuffCd),
        drawn: Object.assign({}, B.drawn),
        ddrawn: Object.assign({}, B.ddrawn),
        don: !!B.don,
        donHp: B.donHp, donItems: B.donItems,
        origMode: origMode(),
        wireRound: isWireRound(),
        maxAnteForDiff: DIFF_MAX_ANTE[B.diff] || 0,
        maxHpNow: B.maxHp,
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
