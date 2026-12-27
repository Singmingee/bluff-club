// BLUFF CLUB v2.0 — MULTI 2–4 PLAYER BUCKSHOT ROULETTE SURVIVAL (3D table)
// Host-authoritative: secret shell order & private peeks never leave the host.
// On your turn: shoot ANY living opponent OR yourself. Self + BLANK = extra turn.
// 수갑 / 스틸칩 also pick which living opponent to target. Last survivor takes the ENTIRE pot.

import { Net } from './net.js?v=3.5.6';
import { createScope, esc, fmt, signed, clamp, randInt } from '../core/util.js?v=3.5.6';
import { icon } from '../core/icons.js?v=3.5.6';
import { RULES, toast } from '../core/ui.js?v=3.5.6';
import { mpHeaderHTML, ensureAnte, settleOnce, leaveMp } from './common.js?v=3.5.6';
import { createMpChat } from './chat.js?v=3.5.6';
import { BuckshotScene, PROP_TIPS } from '../game3d/scene.js?v=3.5.6';
import { playItemMotionSfx } from '../game3d/item-motion.js?v=3.5.6';
import { disposeHomeStage } from '../game3d/home.js?v=3.5.6';
import { setPresenceStatus } from '../core/presence.js?v=3.5.6';
import { logEvent } from '../core/social.js?v=3.5.6';
import { recordMissionEvent } from '../core/missions.js?v=3.5.6';
import { setHeartbeatTension, stopHeartbeatTension } from '../core/heartbeat-tense.js?v=3.5.6';
import { createEmotePicker, encodeEmote, parseEmote, emoteImgHTML, EMOTE_KR } from '../core/emotes.js?v=3.5.6';
import { preloadSceneForMode } from '../game3d/scene.js?v=3.5.6';
import { isPhoneUI } from '../core/mobile.js?v=3.5.6';

const ITEMS = {
  magnifier: { name: '돋보기', en: 'MAGNIFIER', icon: 'magnifier', short: '이번 탄 확인' },
  drink: { name: '음료 캔', en: 'DRINK CAN', icon: 'can', short: '이번 탄 배출' },
  // v2.8 #34560: multiplayer-only 3D JAMMER (jammer.glb) — same slot/key as cuffs, targets 1 living opponent,
  // skips their next turn (SKIP badge on the scoreboard).
  cuffs: { name: '재머', en: 'JAMMER', icon: 'jammer', short: '대상의 다음 턴 1회 스킵' },
  saw: { name: '쇠톱', en: 'HANDSAW', icon: 'saw', short: '데미지 ×2' },
  charge: { name: '구급함', en: 'MEDKIT', icon: 'pulse', short: '+1 HP 회복' },
  invert: { name: '반전기', en: 'INVERTER', icon: 'swap', short: '이번 탄 실탄↔공탄' },
  phone: { name: '예언폰', en: 'ORACLE PHONE', icon: 'phone', short: '미래 탄 순서 예언' },
  steal: { name: '스틸칩', en: 'STEAL CHIP', icon: 'chip', short: '대상 도구 훔치기' },
  remote: { name: '리모트', en: 'REMOTE', icon: 'remote', short: '3–4P 전용 · 진행 방향 반전' },
  pill: { name: '유효기간 지난 약', en: 'EXPIRED MEDICINE', icon: 'pill', short: '50% +2 HP · 50% −1 HP' },
};
const ITEM_KEYS = Object.keys(ITEMS);
const MAX_SLOTS = 8;
const MAX_PLAYERS = 4;
// v2.9 #34796: VIP High Roller tables — badge label from the room's entry stake
const tierOfAnte = (a) => (Number(a) >= 200000 ? 'high' : Number(a) >= 50000 ? 'vip' : 'normal');
const TIER_LABEL = { normal: '', vip: 'VIP 50K', high: 'HIGH ROLLER 200K' };

// v2.5 #32556: multiplayer FULL (3-round) mode HP is raised to R1 3 → R2 5 → R3 7 (가중된 3라운드전).
// Quick / survival (1R) keeps the original R1 rule: 2 HP · 도구 2 (quickHp).
//   R3: HP ≤2 → 제세동기 영구 오프라인(회복 불가) — unchanged.
const MP_ROUNDS = [
  { round: 1, hp: 3, quickHp: 2, items: 2, loads: [[1, 2], [2, 1], [1, 3], [2, 2], [3, 1]], glyph: 'I', tag: 'ROUND I' },
  { round: 2, hp: 5, items: 3, loads: [[2, 2], [3, 2], [2, 3], [3, 3], [4, 2], [2, 4], [4, 1]], glyph: 'II', tag: 'ROUND II' },
  { round: 3, hp: 7, items: 4, loads: [[3, 2], [3, 3], [4, 2], [4, 3], [3, 4], [4, 4], [5, 2], [5, 3], [3, 5]], glyph: 'III', tag: 'ROUND III' },
];
const ROMAN = ['I', 'II', 'III'];

function clampInt(v, lo, hi) { const n = Number(v) || lo; return Math.max(lo, Math.min(hi, n)); }

function phonePhrase(idx, type, len) {
  const what = type === 'L' ? '실탄' : '공탄';
  if (len <= 0) return '유감스럽게도... 더 볼 탄이 없다.';
  // v2.7 #34071: never leak remaining shell counts — only the predicted shell's ordinal
  if (idx === 0) return `바로 다음 탄… ${what}이다.`;
  return `앞으로 ${idx + 1}번째 탄… ${what}이다.`;
}

function zeroItems() {
  return { magnifier: 0, drink: 0, cuffs: 0, saw: 0, charge: 0, invert: 0, phone: 0, steal: 0, remote: 0, pill: 0 };
}
function totalItems(inv) {
  return ITEM_KEYS.reduce((a, k) => a + (Number(inv && inv[k]) || 0), 0);
}
function randBelow(n) {
  if (n <= 1) return 0;
  try {
    if (globalThis.crypto && crypto.getRandomValues) {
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
function shuffleArr(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = randBelow(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function pickKey(inv) {
  const keys = ITEM_KEYS.filter((k) => k !== 'steal' && (Number(inv && inv[k]) || 0) > 0);
  if (!keys.length) return null;
  return keys[randBelow(keys.length)];
}

const GUN_SVG = `
<svg class="gun-svg" viewBox="0 0 260 120" role="img" aria-label="샷건">
  <defs><linearGradient id="gunGradM" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe6b0"/><stop offset="0.5" stop-color="#c9a56e"/><stop offset="1" stop-color="#6b4d24"/></linearGradient></defs>
  <g fill="rgba(20,16,8,.72)" stroke="url(#gunGradM)" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round">
    <rect x="26" y="42" width="148" height="15" rx="3"/><rect x="174" y="39" width="16" height="21" rx="3"/>
    <rect x="118" y="66" width="48" height="14" rx="5"/><path d="M118 57 h62 v28 h-48 l-14 -12 z"/><path d="M118 66 L64 80 L40 106 L66 112 L124 86 z"/>
  </g>
</svg>`;

export function mountMpBuckshot(root, ctx, opts = {}) {
  const { state, audio, fx } = ctx;
  const scope = createScope();
  const pid = Net.getPid();
  const code = opts.code || Net.getCode();
  const startRoom = Net.getRoom() || {};
  const ante = Number(startRoom.ante) || 250;
  // v2.5 #32281: spectator mode (room full >4 or joined mid-game) + [나가기 예약] (EXIT QUEUE)
  const spectating = Net.getSpectator ? Net.getSpectator() : !(startRoom.players && startRoom.players[pid]);
  let exitQueued = false;
  try { exitQueued = sessionStorage.getItem(`bluffclub.exitq.${code}`) === '1'; } catch (_) {}
  let exitLeaving = false;
  let lastSeenMatchNo = -1;
  function modeKr(m) { return m === 'quick' ? '빠른 1라운드' : m === 'survival' ? '연속 빠른 대전' : '풀 3라운드'; }
  // v2.7 #33941: 1v1 (2 players) keeps 수갑(handcuffs); 3–4 players use 턴 스킵 (TURN SKIP) targeting any living opponent
  // v3.0 #35540: a target already waiting on a SKIP (cuffSkip) can NEVER be jammed a second time —
  // target chooser shows the seat with a disabled `SKIP 대기` badge + message, AI never targets it.
  const SKIP_BLOCK_MSG = '이미 다음 턴이 저지된 대상입니다';
  const isManyPlayers = (st) => !!((st && st.order && st.order.length >= 3) || (host.order && host.order.length >= 3));
  const cuffName = () => '재머'; // v3.5.6 (P1-8): 2인 포함 모든 멀티에서 재머 명칭 통일
  const serverNow = () => (Net.serverNow ? Net.serverNow() : Date.now());
  // v2.7 #34093: magazine reload / reveal animation lock — blocks item & fire input on BOTH client UI and host side.
  // revealUntil is always clamped to ≤4.5 s from now, so it can never dead-lock the table.
  const REVEAL_LOCK_MS = 3200;
  const hostRevealLocked = () => host.phase === 'reloading' || serverNow() < (Number(host.revealUntil) || 0) - 30;
  // v3.2.1 (#37099): crate parked ('상자를 눌러 열기') / opening / dealing also locks items & shooting
  const stRevealLocked = (st) => !!st && (st.phase === 'reloading' || Number(st.revealUntil) > serverNow() || mpCrateLocked());
  async function forceExitToLobby(reason) {
    if (exitLeaving) return;
    exitLeaving = true;
    try { toast(reason || '나가기 예약 — 정산 후 안전하게 퇴장합니다.', 'gold', 2200); } catch (_) {}
    try { await Net.leaveRoom(); } catch (_) {}
    try { sessionStorage.removeItem(`bluffclub.exitq.${code}`); } catch (_) {}
    try { history.replaceState(null, '', location.pathname + '#/lobby'); } catch (_) {}
    if (scope.alive) ctx.go('#/lobby');
  }

  let lastSig = '';
  let pending = false;
  let inTick = false;
  let lastEvSeq = 0;
  let lastPrivPeek = null;
  let scene = null;
  let sceneReady = false;
  let sceneFallback = false;
  let targeting = null; // { item, targets:[id] }
  let aimSelect = false;
  let subTimer = null;
  let lastRenderedPhase = null;
  let tipTimer = null;
  let tipHoldUntil = 0;
  let selectedItem = null;
  let stealMode = null;
  let chatOpen = false;
  let lastChatSentAt = 0;
  let seenChatLen = 0;
  let labelRaf = 0;
  let lastRevealKey = '';
  let lastCrateTimer = null;
  let lastHintSig = '';
  let chatWidget = null;
  let lastChatSig = '';
  let lastRoundBannerKey = '';
  let lastDefibHandledSeq = 0;
  let drawnItemsRef = {};
  let drawnSlotsRef = {}; // v2.8 #34303: per-seat 8-slot snapshot for exact-slot crate flights
  let optimistic = null; // { kind:'shoot'|'item', at } — instant local feedback while the host confirms (#30245)
  let lastPredShown = '';
  let aimOpenedAt = 0; // v2.4 #31983: ghost-click guard for aim labels
  let lastDrawnKey = '';
  // v2.7 #33323 — dark basement loader with real progress (방 연결 → 테이블 → 에셋 → 시작!)
  const mpT0 = performance.now();
  let loadMs = 0;
  let loaderGone = false;
  let lastRevealMag = '';
  let mpEmotePicker = null;
  let lastSeatHp = {};
  let seatFx = {};
  let seatFxTimer = null;
  let seenEmotes = {};
  let pendingAt = 0;
  let optimisticTimer = null;
  let lastStateAt = Date.now();
  let lastStateRev = -1;
  const loaderEl = document.createElement('div');
  loaderEl.id = 'mpLoaderV27';
  loaderEl.className = 'mp-loader-v27';
  loaderEl.innerHTML = `
    <div class="mpl-kicker">BUCKSHOT ROULETTE · MULTIPLAYER</div>
    <h2 class="mpl-title">INCOMING TABLE</h2>
    <p class="mpl-sub" id="mplSub">방 연결 중…</p>
    <div class="mpl-bar"><div class="mpl-fill" id="mplFill"></div></div>
    <div class="mpl-pct" id="mplPct">0%</div>
    <div class="mpl-steps" id="mplSteps">
      <span class="mpl-step" data-mpls="0">방 연결</span>
      <span class="mpl-step" data-mpls="1">테이블</span>
      <span class="mpl-step" data-mpls="2">에셋</span>
      <span class="mpl-step" data-mpls="3">시작!</span>
    </div>`;
  try { document.body.appendChild(loaderEl); } catch (_) {}
  function setLoader(pct, sub, step) {
    if (loaderGone) return;
    const v = Math.max(0, Math.min(100, Math.round(pct)));
    const f = loaderEl.querySelector('#mplFill'); if (f) f.style.width = v + '%';
    const p = loaderEl.querySelector('#mplPct'); if (p) p.textContent = v + '%';
    const su = loaderEl.querySelector('#mplSub'); if (su && sub) su.textContent = sub;
    if (step !== undefined) {
      loaderEl.querySelectorAll('.mpl-step').forEach((el) => {
        const i = Number(el.getAttribute('data-mpls'));
        el.classList.toggle('done', i < step);
        el.classList.toggle('on', i === step);
      });
    }
  }
  function finishLoader() {
    if (loaderGone) return;
    loaderGone = true;
    loadMs = Math.round(performance.now() - mpT0);
    setLoader(100, '시작!', 3);
    try { loaderEl.querySelectorAll('.mpl-step').forEach((el) => el.classList.add('done')); } catch (_) {}
    setTimeout(() => { try { loaderEl.remove(); } catch (_) {} }, 260);
  }
  setLoader(6, '방 연결 중…', 0);
  try {
    audio.startIngameBgm();
    audio.startAmbience();
  } catch (_) {}
  try { setPresenceStatus('playing', code); } catch (_) {}

  // ================= HOST ENGINE =================

  const host = {
    on: false,
    hostPid: null,
    gameNo: 1,
    order: [],
    basePot: ante * 2,
    players: {},
    hp: {},
    maxHp: MP_ROUNDS[0].hp,
    round: 1,
    roundMode: 'full',
    roundWins: {},
    blackout: {},
    defibUsed: {},
    slots: {},
    shells: [],
    remaining: { live: 0, blank: 0 },
    comp: { live: 0, blank: 0 },
    items: {},
    peeked: {},
    pred: {},
    cuffSkip: {},
    sawed: {},
    turn: null,
    evSeq: 0,
    event: null,
    log: [],
    current: null,
    botToken: 0,
    rev: 0,
    finished: false,
    winnerId: null,
    phase: 'play',
    pot: 0,
    matchNo: 0,
    vote: null,
    voteDeadline: 0,
    voteTimer: null,
    roundTimer: null,
    lastLoadKey: '',
    lastSeq: {},
    nextToken: 0,
    left: {},
    // v2.7: inverter mask · hardcore ammo-hidden room · magazine id (reveal once per magazine) · synchronized fireAt
    inverted: false,
    hardcoreMode: false,
    magNo: 0,
    fireAt: 0,
    revealUntil: 0,
    // v2.8: turn direction (+1 clockwise / -1 reversed by 리모트) · 8-slot full-tray incoming item offers
    dir: 1,
    offers: {},
    offerSeq: 0,
  };
  const offerTimers = {};
  const totalRounds = () => ((host.roundMode === 'quick' || host.roundMode === 'survival') ? 1 : 3);
  // v2.5 #32556: quick/survival single round keeps 2 HP; the full 3-round mode uses 3 / 5 / 7
  const roundHpOf = (cfg) => (totalRounds() === 1 && cfg.quickHp !== undefined ? cfg.quickHp : cfg.hp);

  const living = (id) => !!host.players[id] && !host.left[id] && (host.hp[id] || 0) > 0;
  const livingIds = () => host.order.filter(living);
  // v2.9 #34908: R3 (final round) HP ≤ 2 or defib blackout → ALL healing is blocked (+0) across every seat
  const hostHealBlocked = (id) => host.round >= 3 && ((host.hp[id] || 0) <= 2 || !!host.blackout[id]);

  function publish(extra = {}) {
    host.rev += 1;
    const st = Object.assign(
      {
        gameNo: host.gameNo,
        mode: 'multi',
        roundMode: host.roundMode,
        round: host.round,
        nextRound: host.round < totalRounds() ? host.round + 1 : 0,
        maxHp: host.maxHp,
        ante,
        pot: host.pot || host.basePot,
        phase: host.phase || 'play',
        matchNo: host.matchNo || 0,
        vote: host.vote ? Object.assign({}, host.vote) : null,
        voteDeadline: host.voteDeadline || 0,
        order: host.order.slice(),
        players: JSON.parse(JSON.stringify(host.players)),
        hp: Object.assign({}, host.hp),
        // v2.8 #34677: per-seat max HP map — every seat (host · guests · AI) shares the round's exact maxHp (3/5/7)
        maxHpBySeat: host.order.reduce((m, id) => { m[id] = host.maxHp; return m; }, {}),
        blackout: Object.assign({}, host.blackout),
        defibUsed: Object.assign({}, host.defibUsed),
        roundWins: Object.assign({}, host.roundWins),
        remaining: Object.assign({}, host.remaining),
        comp: Object.assign({}, host.comp),
        shellsLeft: host.shells.length,
        items: JSON.parse(JSON.stringify(host.items)),
        slots: JSON.parse(JSON.stringify(host.slots || {})),
        cuffSkip: Object.assign({}, host.cuffSkip),
        cuffCd: Object.assign({}, host.cuffCd || {}),
        sawed: Object.assign({}, host.sawed),
        turn: host.turn,
        event: host.event || null,
        log: host.log.slice(0, 4),
        finished: !!host.finished,
        winnerId: host.winnerId || null,
        rev: host.rev,
        inverted: !!host.inverted,
        shellsUnknown: !!host.inverted, // v2.8 #34644: inverter → LIVE/BLANK masked as ?? for EVERY player until reload
        hardcore: !!host.hardcoreMode,
        dir: host.dir === -1 ? -1 : 1, // v2.8 #34560: 리모트 turn direction
        offers: JSON.parse(JSON.stringify(host.offers || {})),
        magNo: host.magNo || 0,
        fireAt: host.fireAt || 0,
        revealUntil: host.phase === 'play' ? Math.min(serverNow() + 4500, Number(host.revealUntil) || 0) : 0,
      },
      extra
    );
    host.current = st;
    Net.hostSetState(st);
  }

  function hostNewShells() {
    host.remaining = { live: 0, blank: 0 };
    host.magNo = (host.magNo || 0) + 1; // v2.7 #33381/#33574: one reveal per real magazine (never a fake reload after items)
    host.inverted = false; // v2.7 #33607: fresh magazine → counts visible again (unless hardcore)
    const cfg = MP_ROUNDS[Math.max(0, Math.min(2, host.round - 1))];
    let live, blank, key, tries = 0;
    do {
      const pick = cfg.loads[randBelow(cfg.loads.length)];
      live = pick[0];
      blank = pick[1];
      key = `${live},${blank}`;
      tries += 1;
    } while (key === host.lastLoadKey && tries < 8);
    host.lastLoadKey = key;
    host.comp = { live, blank };
    host.shells = shuffleArr([...Array(live).fill('L'), ...Array(blank).fill('B')]);
    host.remaining = { live, blank };
    host.peeked = {};
    host.pred = {};
    for (const id of host.order) if (!host.players[id].isBot) Net.hostSetPrivate(id, { peek: null, pred: null });
  }

  // v2.9 #34930: round 1 never drops the handsaw (saw only from round ≥ 2) · remote is 3–4P only
  const itemPool = (round = host.round) => ITEM_KEYS.filter((k) => {
    if (k === 'remote' && host.order.length < 3) return false;
    if (k === 'saw' && Number(round) === 1) return false;
    if (k === 'pill') return false; // v3.5.6 (P1-6) 원작 멀티: 유효기간 지난 약 미등장 ("No pills included")
    return true;
  });
  // v2.9 #34864: bot may only take a handsaw when the front shell is certainly LIVE (never on a known BLANK)
  const botSawSafe = (id) => host.peeked[id] === 'L' || (!host.peeked[id] && host.remaining.blank === 0);
  const botStealKeys = (botId, tid) => ITEM_KEYS.filter((k) => k !== 'steal'
    && (Number(host.items[tid] && host.items[tid][k]) || 0) > 0
    && (k !== 'saw' || botSawSafe(botId))
    && !(k === 'cuffs' && ((host.cuffSkip && host.cuffSkip[tid]) || (host.cuffCd && host.cuffCd[tid]))));
  function hostGrantItems(id, n) {
    if (!host.items[id] || !host.slots[id] || !living(id)) return;
    const it = host.items[id];
    const slots = host.slots[id];
    const pool = itemPool();
    for (let i = 0; i < n; i++) {
      const key = pool[randBelow(pool.length)];
      const empty = slots.indexOf(null);
      if (empty >= 0) {
        // v2.4 #31034: fixed 8-slot indexing — each new item fills the first EMPTY (null) slot only
        slots[empty] = key;
        it[key] += 1;
      } else {
        // v2.8 #34292: all 8 slots full → the player gets an OFFER (swap 1 of 8 slots, or skip) with a 15 s auto-skip.
        if (!host.offers[id]) {
          const seq = ++host.offerSeq;
          host.offers[id] = { key, seq, deadline: serverNow() + 15000 };
          if (offerTimers[id]) clearTimeout(offerTimers[id]);
          offerTimers[id] = setTimeout(() => hostAutoSkipOffer(id, seq), 15200);
        }
        break;
      }
    }
  }
  function hostClearOffer(id) {
    if (offerTimers[id]) { clearTimeout(offerTimers[id]); offerTimers[id] = null; }
    if (host.offers) delete host.offers[id];
  }
  function hostAutoSkipOffer(id, seq) {
    if (!host.offers || !host.offers[id] || host.offers[id].seq !== seq) return;
    hostClearOffer(id);
    if (host.on && !host.finished) publish({ phase: host.phase, turn: host.turn });
  }
  const grantItems = hostGrantItems;

  function hostRemoveSlot(id, key) {
    const slots = host.slots[id];
    if (!Array.isArray(slots)) return;
    const i = slots.indexOf(key);
    if (i >= 0) slots[i] = null;
  }

  function hostBuildRoster(room) {
    const humans = (room.order || Object.keys(room.players || {}))
      .filter((id) => room.players[id])
      .map((id) => room.players[id]);
    const list = humans.slice(0, MAX_PLAYERS).map((p) => ({
      id: p.pid,
      name: p.name,
      titleId: p.titleId || 'rookie',
      titleText: p.titleText || '',
      isBot: false,
    }));
    if (room.fillBots) {
      let n = 1;
      while (list.length < Math.min(MAX_PLAYERS, Math.max(2, Number(room.maxPlayers) || 2))) {
        list.push({ id: `bot${n}`, name: `DEALER AI ${n}`, titleId: 'master', titleText: '', isBot: true });
        n += 1;
      }
    }
    return list;
  }

  function hostInit(room) {
    if (host.on) return;
    host.on = true;
    host.hostPid = room.hostId;
    host.gameNo = 1;
    host.evSeq = 0;
    {
      const cm = (room.config && room.config.mode) || 'full';
      host.roundMode = cm === 'quick' ? 'quick' : cm === 'survival' ? 'survival' : 'full';
      host.hardcoreMode = !!(room.config && room.config.hardcore); // v2.7 #33618 multiplayer hardcore (ammo hidden)
    }
    const list = hostBuildRoster(room);
    if (list.length < 2) return; // wait for another player to join
    host.order = list.map((p) => p.id);
    host.players = {};
    for (const p of list) host.players[p.id] = p;
    host.basePot = (Number(room.ante) || ante) * host.order.length;
    hostSetup(true);
  }

  function hostSetup(first) {
    if (!first) host.gameNo += 1;
    if (host.voteTimer) clearTimeout(host.voteTimer);
    host.voteTimer = null;
    if (host.roundTimer) clearTimeout(host.roundTimer);
    host.roundTimer = null;
    host.pot = host.basePot;
    host.matchNo = 0;
    host.vote = null;
    host.voteDeadline = 0;
    host.finished = false;
    host.winnerId = null;
    host.log = [];
    host.roundWins = {};
    host.event = null;
    hostStartRound(1, { first: true });
  }

  // v2.4 #30338: start a round (1..3) with solo-parity HP / item economy / shell loads
  function hostStartRound(n, opts = {}) {
    if (host.roundTimer) clearTimeout(host.roundTimer);
    host.roundTimer = null;
    host.round = Math.max(1, Math.min(totalRounds(), Number(n) || 1));
    const cfg = MP_ROUNDS[host.round - 1];
    const roundHp = roundHpOf(cfg);
    host.maxHp = roundHp;
    host.phase = 'play';
    host.hp = {};
    host.items = {};
    host.slots = {};
    host.blackout = {};
    host.defibUsed = {};
    host.cuffSkip = {};
    host.cuffCd = {}; // v3.5.6 수갑 3원칙 ②: 방금 스킵된 좌석은 실제 턴 전까지 재재머 불가
    host.sawed = {};
    host.peeked = {};
    host.pred = {};
    host.dir = 1; // v2.8: 리모트 방향 reset every round
    for (const id of Object.keys(host.offers || {})) hostClearOffer(id);
    host.offers = {};
    host.event = null;
    for (const id of host.order) {
      if (host.left[id]) { host.hp[id] = 0; host.items[id] = zeroItems(); host.slots[id] = new Array(8).fill(null); host.blackout[id] = false; host.defibUsed[id] = false; continue; }
      host.hp[id] = roundHp;
      host.items[id] = zeroItems();
      host.slots[id] = new Array(8).fill(null);
      host.blackout[id] = false;
      host.defibUsed[id] = false;
    }
    hostNewShells();
    for (const id of host.order) grantItems(id, cfg.items);
    // starter: previous round winner (if still in the match) else random
    const alivePool = livingIds();
    host.turn = opts.starter && alivePool.includes(opts.starter) ? opts.starter : alivePool[randBelow(Math.max(1, alivePool.length))] || host.order[0];
    host.log.unshift(`ROUND ${cfg.glyph} — 실탄 ${host.comp.live}발 · 공탄 ${host.comp.blank}발 · HP ${roundHp} · 도구 ${cfg.items}개`);
    host.event = { seq: ++host.evSeq, kind: 'reload', round: host.round, text: `ROUND ${cfg.glyph} — 실탄 ${host.comp.live}발 · 공탄 ${host.comp.blank}발` };
    host.revealUntil = serverNow() + REVEAL_LOCK_MS; // v2.7 #34093: early input blocked until reveal/deal finishes
    publish({ phase: 'play', turn: host.turn, round: host.round, maxHp: host.maxHp });
    maybeBot();
  }

  function privFor(id) {
    if (host.players[id] && host.players[id].isBot) return;
    // v2.7.1 #34448: private payload carries a fresh seq so a repeated peek of the SAME value (or a stolen
    // magnifier/phone right after one) still triggers the result subtitle / shell close-up on that player's screen.
    host.privSeq = (host.privSeq || 0) + 1;
    Net.hostSetPrivate(id, { peek: host.peeked[id] || null, pred: host.pred[id] || null, seq: host.privSeq });
  }

  function clearPeeksAndShift() {
    for (const id of host.order) {
      host.peeked[id] = null;
      const pr = host.pred[id];
      if (pr) {
        // v2.4 #31045: 0-based offset from the current front shell
        pr.idx -= 1;
        if (pr.idx < 0) host.pred[id] = null;
        else if (pr.idx === 0) {
          host.peeked[id] = pr.type;
          host.pred[id] = null;
        }
      }
      privFor(id);
    }
  }

  function pushEvent(ev, phase = 'play') {
    host.phase = phase;
    host.event = Object.assign({ seq: ++host.evSeq }, ev);
    if (ev.text) host.log.unshift(ev.text);
    publish({ phase, turn: host.turn });
  }

  function maybeReload(actorId) {
    if (host.shells.length > 0) return null;
    hostNewShells();
    // v3.5.6: 새 탄창 장전 시 재머(수갑) 전부 해제 · 쇠톱 초기화 (P0-4 ③ / P1-9)
    for (const id of host.order) { host.cuffSkip[id] = false; if (host.cuffCd) host.cuffCd[id] = false; host.sawed[id] = false; }
    host.revealUntil = serverNow() + REVEAL_LOCK_MS; // v2.7 #34093: reload reveal lock
    const cfg = MP_ROUNDS[host.round - 1];
    for (const id of livingIds()) grantItems(id, cfg.items);
    const ev = { seq: ++host.evSeq, kind: 'reload', round: host.round, text: `재장전 — 실탄 ${host.comp.live}발 · 공탄 ${host.comp.blank}발` };
    host.event = ev;
    host.log.unshift(ev.text);
    return ev;
  }

  function nextTurnAfter(shooter, target, shell) {
    // Self + BLANK = extra turn; otherwise next living player in the CURRENT direction (리모트 flips it: +1 ⇄ -1).
    if (target === shooter && shell === 'B' && living(shooter)) return shooter;
    const dirStep = host.dir === -1 ? -1 : 1;
    let idx = host.order.indexOf(shooter);
    let ev = null;
    for (let k = 0; k < host.order.length * 2; k++) {
      idx = (idx + host.order.length + dirStep) % host.order.length;
      const id = host.order[idx];
      if (!living(id)) continue;
      if (host.cuffSkip[id]) {
        host.cuffSkip[id] = false;
        if (host.cuffCd) host.cuffCd[id] = true; // v3.5.6 수갑 3원칙 ②: 스킵 소모 → 실제 턴 전까지 재적용 불가
        // v3.2.4 (#37282): the skip is now a REAL event (seq + kind 'skip') that the caller publishes — previously
        // it was only pushed to the log and no client ever announced that the jammer/skip fired.
        ev = { seq: ++host.evSeq, kind: 'skip', target: id, text: `재머! ${host.players[id].name}의 턴을 건너뜁니다.` };
        host.log.unshift(ev.text);
        host._skipEv = ev;
        continue;
      }
      if (host.cuffCd) host.cuffCd[id] = false; // 실제 턴 시작 → 재머 재적용 가능
      return id;
    }
    return shooter;
  }

  // v2.4 (IMG_1125): AI turns are paced so every beat is clearly readable —
  //   turn start 0.85–1.1 s · item use highlight 1.05–1.3 s · aim 0.85–1.05 s → fire → result 0.9–1.2 s+.
  function maybeBot(delay) {
    if (host.botsFrozen) return; // v2.8 QA: freeze dealer-AI turns for deterministic E2E

    if (hostRevealLocked()) {
      const waitMs = Math.max(120, Math.min(4500, (Number(host.revealUntil) || 0) - serverNow() + 60));
      scope.wait(waitMs).then((ok) => { if (ok && host.on && !host.finished && host.current) maybeBot(0); });
      return;
    }
    if (!host.turn || host.finished) return;
    const p = host.players[host.turn];
    if (!p || !p.isBot) return;
    const botId = host.turn;
    const token = ++host.botToken;
    const ms = delay === undefined ? 850 + randInt(250) : delay;
    scope.wait(ms).then((ok) => {
      if (!ok || token !== host.botToken) return;
      if (host.finished || !host.current || host.current.phase !== 'play' || host.turn !== botId) return;
      botAct(botId);
    });
  }

  // v2.5 #32666: AIM HOLD — after the aim event the shotgun visibly points at the target for ~2.2–2.5 s
  // before the live/blank blast lands (was 0.82–1.05 s → opponents seemed to die instantly).
  const AIM_HOLD_MS = 1250; // v2.8 #34589: aim beat tightened 2300 → 1250 ms (snappier turns, still readable)
  function botAimThenShoot(botId, targetId) {
    const p = host.players[botId];
    const tg = host.players[targetId];
    if (!p || !tg) return;
    host.botToken += 1;
    const token = ++host.nextToken;
    // v2.7 #33368: wall-clock synchronized fireAt — everyone fires at this exact moment (no stacked holds)
    const hold = 2200 + randInt(300);
    const fireAt = serverNow() + hold;
    host.fireAt = fireAt;
    pushEvent({ kind: 'aim', actor: botId, target: targetId, fireAt, text: `${p.name} → ${tg.name} 조준…` }, 'anim');
    scope.wait(hold).then((ok) => {
      if (!ok || host.nextToken !== token || host.finished || host.phase !== 'anim') return;
      hostResolveShot(botId, targetId);
    });
  }

  // v2.9.1 #35091: multiplayer bot brain — normal 방 = hard(확률 계산·아이템 최적화, 3% 실수) · 하드코어 방 = hardcore
  // (의도적 실수 0% · 예언폰 인덱스 추론 · 킬각 saw/cuffs 연타 · 스틸칩 우선순위). known BLANK → 쇠톱 금지 유지.
  // v3.3 internal: high-stakes room brain level (0 = standard room · 1 = 50K room · 2 = 200K room) — never surfaced in UI
  const botTierLv = () => {
    const a = Number((host.current && host.current.ante) || ante) || 250;
    return a >= 200000 ? 2 : a >= 50000 ? 1 : 0;
  };
  const botFrontKnown = (botId) => {
    if (host.peeked[botId] === 'L' || host.peeked[botId] === 'B') return host.peeked[botId];
    const o = { live: host.remaining.live, blank: host.remaining.blank };
    if (o.live === 0) return 'B';
    if (o.blank === 0) return 'L';
    const pr = host.pred[botId];
    if (pr) {
      if (botTierLv() >= 1 && pr.idx === 0) return pr.type; // exact index read on high-stakes rooms
      const liveEx = o.live - (pr.type === 'L' ? 1 : 0);
      const blankEx = o.blank - (pr.type === 'B' ? 1 : 0);
      if (liveEx <= 0) return 'B';
      if (blankEx <= 0) return 'L';
    }
    return null;
  };
  const botStealPick = (botId, tid, front, keys) => {
    if (!keys.length) return null;
    const lv = botTierLv();
    const pref = [];
    if (lv >= 1) {
      pref.push('cuffs', 'saw', 'charge', 'magnifier', 'invert', 'phone', 'drink', 'pill');
      if (lv >= 2 && host.hp[botId] <= 2 && !hostHealBlocked(botId)) pref.unshift('charge');
    } else {
      if (host.hp[botId] < host.maxHp && !hostHealBlocked(botId)) pref.push('charge');
      if (front === 'L') pref.push('saw', 'cuffs');
      if (front === 'B') pref.push('invert');
      if (!front) pref.push('magnifier', 'phone');
      if (host.hardcoreMode) pref.push('saw', 'cuffs', 'invert');
      pref.push('cuffs', 'invert', 'drink', 'magnifier', 'phone', 'pill');
    }
    for (let k = 0; k < pref.length; k++) {
      const kk = pref[k];
      if (!keys.includes(kk)) continue;
      if (kk === 'saw' && !botSawSafe(botId)) continue;
      if (kk === 'charge' && (host.hp[botId] >= host.maxHp || hostHealBlocked(botId))) continue;
      if (kk === 'cuffs' && host.cuffSkip && host.cuffSkip[tid]) continue; // #35540: already SKIP-pending target
      return kk;
    }
    void tid;
    return null;
  };
  function botAct(botId, dryRun = false) {
    if (!living(botId)) return null;
    const it = host.items[botId];
    const opps = livingIds().filter((x) => x !== botId);
    if (!opps.length) return null;
    const dry = [];
    const doAct = (a) => { if (dryRun) { dry.push(a); return true; } return act(botId, a, true); };
    // v2.5 #32592: FAIR target choice — lowest HP first, but ties are broken RANDOMLY across every living seat
    const pickTier = (pool) => {
      if (!pool.length) return null;
      const lo = Math.min(...pool.map((id) => host.hp[id]));
      const tied = pool.filter((id) => host.hp[id] === lo);
      return dryRun ? tied[0] : tied[randBelow(tied.length)];
    };
    const lowHpOpp = pickTier(opps);
    const cuffTarget = pickTier(opps.filter((id) => !host.cuffSkip[id] && !(host.cuffCd && host.cuffCd[id])));
    const stealTarget = pickTier(opps.filter((id) => totalItems(host.items[id]) > 0));
    const hc = !!host.hardcoreMode;
    const o = { live: host.remaining.live, blank: host.remaining.blank, total: host.remaining.live + host.remaining.blank };
    const p = o.live / Math.max(1, o.total);
    const front = botFrontKnown(botId);
    const curDmg = host.sawed[botId] ? 2 : 1;
    const finish = () => (dryRun ? dry[0] || null : null);
    // 1) heal when hurt — never when R3 HP ≤ 2 / defib blackout (healing blocked)
    if (it.charge > 0 && host.hp[botId] < host.maxHp && !hostHealBlocked(botId)) { doAct({ type: 'item', item: 'charge' }); return finish(); }
    // 2) knowledge: magnifier when the front shell is unknown
    if (!front && it.magnifier > 0 && o.live > 0 && o.blank > 0) { doAct({ type: 'item', item: 'magnifier' }); return finish(); }
    // 3) steal with priority (only a valuable item counts)
    if (it.steal > 0 && stealTarget) {
      const keys = botStealKeys(botId, stealTarget);
      const pickSteal = botStealPick(botId, stealTarget, front, keys);
      if (pickSteal) { doAct({ type: 'item', item: 'steal', targetId: stealTarget, stealKey: pickSteal }); return finish(); }
    }
    // 4) oracle phone when still unknown
    if (!front && !host.pred[botId] && it.phone > 0 && o.total > 1) { doAct({ type: 'item', item: 'phone' }); return finish(); }
    // 5) certain LIVE → kill line: saw (2 dmg only when it matters) · cuffs · 최저 HP 상대 조준
    if (front === 'L') {
      if (it.saw > 0 && !host.sawed[botId] && host.hp[lowHpOpp] > curDmg) { doAct({ type: 'item', item: 'saw' }); return finish(); }
      if (it.cuffs > 0 && cuffTarget && host.hp[cuffTarget] > (host.sawed[botId] ? 2 : 1)) { doAct({ type: 'item', item: 'cuffs', targetId: cuffTarget }); return finish(); }
      doAct({ type: 'shoot', target: 'opp', targetId: lowHpOpp }); return finish();
    }
    // 6) certain BLANK → NEVER saw. invert for a kill line · drink to eject · else self BLANK (extra turn)
    if (front === 'B') {
      const killLine = host.hp[lowHpOpp] <= 2 || ((it.saw > 0 || host.sawed[botId]) && it.cuffs > 0 && host.hp[lowHpOpp] <= 4);
      if (it.invert > 0 && (hc ? killLine : host.hp[lowHpOpp] <= 2)) { doAct({ type: 'item', item: 'invert' }); return finish(); }
      if (host.sawed[botId]) host.sawed[botId] = false; // a sawed barrel must never be fired at yourself
      if (it.drink > 0 && o.total > 1) { doAct({ type: 'item', item: 'drink' }); return finish(); }
      if (hc && it.invert > 0) { doAct({ type: 'item', item: 'invert' }); return finish(); }
      doAct({ type: 'shoot', target: 'self' }); return finish();
    }
    // 7) sawed barrel already equipped → only for opponents
    if (host.sawed[botId]) {
      if (it.cuffs > 0 && cuffTarget) { doAct({ type: 'item', item: 'cuffs', targetId: cuffTarget }); return finish(); }
      doAct({ type: 'shoot', target: 'opp', targetId: lowHpOpp }); return finish();
    }
    // 8) front unknown
    const blv = botTierLv();
    if (!hc && blv === 0 && !dryRun && Math.random() < 0.03) { doAct({ type: 'shoot', target: randBelow(2) ? 'self' : 'opp', targetId: lowHpOpp }); return finish(); }
    if (p >= 0.5) {
      if (it.cuffs > 0 && cuffTarget && host.hp[cuffTarget] > 1) { doAct({ type: 'item', item: 'cuffs', targetId: cuffTarget }); return finish(); }
      if (hc && it.saw > 0 && !host.sawed[botId] && p >= (blv >= 2 ? 0.62 : 0.75) && host.hp[lowHpOpp] > 1) { doAct({ type: 'item', item: 'saw' }); return finish(); }
      doAct({ type: 'shoot', target: 'opp', targetId: lowHpOpp }); return finish();
    }
    if (blv >= 2 && p >= 0.45) { doAct({ type: 'shoot', target: 'opp', targetId: lowHpOpp }); return finish(); }
    if (blv >= 1 && it.cuffs > 0 && cuffTarget && p >= 0.5 && host.hp[cuffTarget] > 1) { doAct({ type: 'item', item: 'cuffs', targetId: cuffTarget }); return finish(); }
    doAct({ type: 'shoot', target: 'self' }); return finish();
  }

  function botScheduleNext() {
    // after an item use / action the AI pauses 1.05–1.3 s so its highlighted action is clearly seen
    if (host.turn && host.players[host.turn] && host.players[host.turn].isBot) maybeBot(1050 + randInt(250));
  }

  const act = (actorId, action, isBot = false) => hostHandleAction(actorId, action, isBot);

  function hostHandleAction(actorId, action, isBot = false) {
    if (!action || !host.current) return;
    // room chat now lives at rooms/{code}/chat (Net.sendChat) — legacy 'chat' actions are ignored
    if (action.type === 'chat') return;
    const st = host.current;
    if (st.phase === 'vote' || host.phase === 'vote') {
      if (action.type === 'vote' && host.players[actorId] && !host.players[actorId].isBot) {
        host.vote[actorId] = action.value === 'stop' ? 'stop' : 'continue';
        const ids = host.order.filter((id) => host.players[id] && !host.left[id]);
        const anyStop = ids.some((id) => host.vote[id] === 'stop');
        const allVoted = ids.every((id) => !!host.vote[id]);
        if (anyStop || allVoted) {
          hostResolveVote();
        } else {
          publish({ phase: 'vote', finished: false, winnerId: host.winnerId, vote: host.vote, voteDeadline: host.voteDeadline, matchNo: host.matchNo });
        }
      }
      return;
    }
    if (st.phase === 'finished' || host.finished) {
      if (actorId !== host.hostPid) return;
      if (action.type === 'restart') hostSetup(false);
      else if (action.type === 'toLobby') Net.hostPatch({ status: 'lobby', state: null, actions: {} });
      return;
    }
    // v2.8 #34292: 8-slot full-tray item offer — answerable at ANY time (not tied to the player's turn)
    if (action.type === 'offer') {
      const of = host.offers && host.offers[actorId];
      if (!of) return;
      if (action.seq !== undefined && Number(action.seq) !== of.seq) return;
      const slot = Number(action.slot);
      if (Number.isInteger(slot) && slot >= 0 && slot < MAX_SLOTS) {
        const slots = host.slots[actorId];
        const it2 = host.items[actorId];
        if (slots && it2) {
          const old = slots[slot];
          if (old && it2[old] > 0) it2[old] -= 1;
          slots[slot] = of.key;
          it2[of.key] = (it2[of.key] || 0) + 1;
          const pn = host.players[actorId] ? host.players[actorId].name : '?';
          host.log.unshift(`${pn} ${ITEMS[of.key].name}(으)로 ${ITEMS[old] ? ITEMS[old].name : '빈 칸'} 교체`);
        }
      } else {
        const pn = host.players[actorId] ? host.players[actorId].name : '?';
        host.log.unshift(`${pn} ${ITEMS[of.key].name} 건너뜀`);
      }
      hostClearOffer(actorId);
      if (host.on && !host.finished) publish({ phase: host.phase, turn: host.turn });
      return;
    }
    if (st.phase !== 'play' || host.turn !== actorId) return;
    if (hostRevealLocked()) return; // v2.7 #34093: reload/reveal animation still playing — reject early input
    const p = host.players[actorId];
    if (!p || (!isBot && p.isBot)) return;
    if (!living(actorId)) return;
    const it = host.items[actorId];
    const opps = livingIds().filter((x) => x !== actorId);

    if (action.type === 'item') {
      const kind = action.item;
      if (!ITEM_KEYS.includes(kind) || !it || it[kind] <= 0) return;
      if (kind === 'magnifier') {
        if (host.shells.length === 0) return; // v3.5.6 원작: 이미 본 탄에 재사용(버리기) 허용
        it.magnifier -= 1;
        hostRemoveSlot(actorId, 'magnifier');
        host.peeked[actorId] = host.shells[0];
        privFor(actorId);
        pushEvent({ kind: 'item', item: 'magnifier', actor: actorId, text: `${p.name} 돋보기 사용` }, 'play');
        if (isBot) botScheduleNext();
      } else if (kind === 'drink') {
        if (host.shells.length === 0) return;
        it.drink -= 1;
        hostRemoveSlot(actorId, 'drink');
        const ej = host.shells.shift();
        host.remaining[ej === 'L' ? 'live' : 'blank'] -= 1;
        clearPeeksAndShift();
        const reloadEv = maybeReload(actorId);
        pushEvent(reloadEv ? { kind: 'eject', actor: actorId, shell: ej, reload: { magNo: host.magNo }, text: `${p.name} 음료 캔 — ${ej === 'L' ? 'LIVE' : 'BLANK'} 배출 · 재장전!` } : { kind: 'eject', actor: actorId, shell: ej, text: `${p.name} 음료 캔 — ${ej === 'L' ? 'LIVE' : 'BLANK'} 배출!` }, 'play');
        if (reloadEv) audioQueueReload();
        if (isBot) botScheduleNext();
      } else if (kind === 'cuffs') {
        const tid = opps.includes(action.targetId) ? action.targetId : opps[0];
        if (!tid || host.cuffSkip[tid] || (host.cuffCd && host.cuffCd[tid])) return;
        it.cuffs -= 1;
        hostRemoveSlot(actorId, 'cuffs');
        host.cuffSkip[tid] = true;
        pushEvent({ kind: 'cuff', actor: actorId, target: tid, text: `${p.name} · 재머 → ${host.players[tid].name} (다음 턴 스킵)` }, 'play');
        if (isBot) botScheduleNext();
      } else if (kind === 'saw') {
        if (host.sawed[actorId]) return;
        it.saw -= 1;
        hostRemoveSlot(actorId, 'saw');
        host.sawed[actorId] = true;
        pushEvent({ kind: 'saw', actor: actorId, text: `${p.name} 쇠톱 — 다음 발사 2× 피해!` }, 'play');
        if (isBot) botScheduleNext();
      } else if (kind === 'charge') {
        // v3.5.6 (P1-4) 원작: 만HP · 전선 절단 후에도 담배(구급함)는 사용 가능 — 소모되고 효과 0
        const blocked = hostHealBlocked(actorId) || host.hp[actorId] >= host.maxHp;
        it.charge -= 1;
        hostRemoveSlot(actorId, 'charge');
        if (!blocked) {
          host.hp[actorId] = Math.min(host.maxHp, host.hp[actorId] + 1);
          pushEvent({ kind: 'heal', actor: actorId, target: actorId, text: `${p.name} 구급함 — HP +1 (${host.hp[actorId]}/${host.maxHp})` }, 'play');
        } else {
          pushEvent({ kind: 'heal', actor: actorId, target: actorId, noEffect: true, text: `${p.name} 구급함 — 효과 없음 (+0${hostHealBlocked(actorId) ? ' · 전선 절단' : ' · 만HP'})` }, 'play');
        }
        if (isBot) botScheduleNext();
      } else if (kind === 'invert') {
        if (host.shells.length === 0) return;
        it.invert -= 1;
        hostRemoveSlot(actorId, 'invert');
        host.inverted = true; // v2.7 #33607: mask LIVE/BLANK counts until next reload
        const old = host.shells[0];
        const neu = old === 'L' ? 'B' : 'L';
        host.shells[0] = neu;
        if (old === 'L') {
          host.remaining.live -= 1;
          host.remaining.blank += 1;
        } else {
          host.remaining.blank -= 1;
          host.remaining.live += 1;
        }
        for (const id of host.order) {
          if (host.peeked[id]) host.peeked[id] = host.peeked[id] === 'L' ? 'B' : 'L';
          if (host.pred[id] && host.pred[id].idx === 0) host.pred[id].type = host.pred[id].type === 'L' ? 'B' : 'L';
          privFor(id);
        }
        pushEvent({ kind: 'invert', actor: actorId, text: `${p.name} 반전기 — 이번 탄 ${neu === 'L' ? 'LIVE' : 'BLANK'}(으)로 반전!` }, 'play');
        if (isBot) botScheduleNext();
      } else if (kind === 'phone') {
        // v3.5.6 (P0-5) 원작: 현재 약실 제외 · 멀티는 남은 탄이 2발 이하면 실패(소모)
        const len = host.shells.length;
        if (len < 1) return;
        it.phone -= 1;
        hostRemoveSlot(actorId, 'phone');
        if (len <= 2) {
          pushEvent({ kind: 'phone', actor: actorId, fail: true, text: `${p.name} 예언폰 — 유감스럽게도... (남은 탄 2발 이하 · 실패)` }, 'play');
        } else {
          const idx = 1 + randBelow(len - 1);
          const type = host.shells[idx];
          host.pred[actorId] = { idx, type, len };
          privFor(actorId);
          pushEvent({ kind: 'phone', actor: actorId, text: `${p.name} 예언폰 — 앞으로 ${idx + 1}번째 탄 예언` }, 'play');
        }
        if (isBot) botScheduleNext();
      } else if (kind === 'remote') {
        // v2.8 #34560: 리모트 — 3–4P only. Flips the turn direction (clockwise ↔ counterclockwise).
        if (host.order.length < 3) return;
        if (host.shells.length === 0) return;
        it.remote -= 1;
        hostRemoveSlot(actorId, 'remote');
        host.dir = host.dir === -1 ? 1 : -1;
        pushEvent({ kind: 'remote', actor: actorId, dir: host.dir, text: `${p.name} · 리모트 — 진행 방향 반전 (${host.dir === -1 ? '반시계' : '시계'})` }, 'play');
        if (isBot) botScheduleNext();
      } else if (kind === 'pill') {
        // v2.8 유효기간 지난 약 — 50% +2 HP (cap maxHp) / 50% −1 HP (HP 0 → eliminated immediately, no revive)
        // v2.9 #34908: R3 HP ≤ 2 (defib offline) → the +2 heal is blocked (+0); the −1 side effect still applies
        it.pill -= 1;
        hostRemoveSlot(actorId, 'pill');
        const good = randBelow(2) === 0;
        if (good) {
          const blocked = hostHealBlocked(actorId);
          if (!blocked) host.hp[actorId] = Math.min(host.maxHp, host.hp[actorId] + 2);
          if (host.round >= 3 && host.hp[actorId] <= 2) host.blackout[actorId] = true;
          pushEvent({ kind: 'pill', actor: actorId, outcome: blocked ? 'blocked' : 'heal', hp: host.hp[actorId], text: `${p.name} 유효기간 지난 약 — ${blocked ? '회복 차단! HP +0' : '효과 발동! HP +2'} (${host.hp[actorId]}/${host.maxHp})` }, 'play');
          if (isBot) botScheduleNext();
        } else {
          host.hp[actorId] = Math.max(0, host.hp[actorId] - 1);
          const dead = host.hp[actorId] <= 0;
          if (!dead && host.round >= 3 && host.hp[actorId] <= 2) host.blackout[actorId] = true; // R3 ≤2 reached via pill → defib offline
          host.event = { seq: ++host.evSeq, kind: 'pill', actor: actorId, outcome: 'hurt', hp: host.hp[actorId], dead, text: `${p.name} 유효기간 지난 약 — 부작용! HP -1 (${host.hp[actorId]}/${host.maxHp})` };
          host.log.unshift(host.event.text);
          if (dead) {
            host.items[actorId] = zeroItems();
            host.slots[actorId] = new Array(8).fill(null);
            host.peeked[actorId] = null;
            host.pred[actorId] = null;
            host.cuffSkip[actorId] = false;
            hostClearOffer(actorId);
            privFor(actorId);
            host.log.unshift(`${p.name} 탈락!`);
            const alive = livingIds();
            if (alive.length <= 1) { hostEndRound(alive[0] || actorId); return; }
            host._skipEv = null;
            host.turn = nextTurnAfter(actorId, actorId, 'B');
            const skipEvPill = host._skipEv; host._skipEv = null;
            host.event = { seq: ++host.evSeq, kind: 'elim', target: actorId, text: `${p.name} 탈락!` };
            host.log.unshift(host.event.text);
            host.phase = 'anim';
            publish({ phase: 'anim', event: host.event, turn: host.turn });
            host.event = { seq: ++host.evSeq, kind: 'pill', actor: actorId, outcome: 'hurt', hp: 0, dead: true, text: host.event.text };
            // publish the pill result first so every screen shows the pill, then the elim roll-call
            host.phase = 'play';
            if (skipEvPill) host.event = skipEvPill;
            publish({ phase: 'play', turn: host.turn });
            maybeBot(1100);
          } else {
            publish({ phase: 'play', turn: host.turn, event: host.event });
            if (isBot) botScheduleNext();
          }
        }
      } else if (kind === 'steal') {
        // v2.7 #34104: dead players (HP 0 / not alive) can NEVER be steal targets (client list + host check)
        const aliveOpps = opps.filter((x) => living(x) && Number(host.hp[x]) > 0);
        const tid = aliveOpps.includes(action.targetId) ? action.targetId : aliveOpps[0];
        if (!tid || !aliveOpps.length) return;
        // v3.2.4 (#37282): use the exact item the player tapped (stealKey), never random when a valid pick was sent
        // v2.9 #34864: dealer-AI never steals a handsaw unless the front shell is certainly LIVE
        // v3.2.4: a victim already waiting on a SKIP (cuffSkip) cannot be jammed again → its cuffs is not stealable
        const cuffsBlocked = !!host.cuffSkip[tid] || !!(host.cuffCd && host.cuffCd[tid]);
        const wanted = action.stealKey && action.stealKey !== 'steal' && !(action.stealKey === 'cuffs' && cuffsBlocked) && host.items[tid] && host.items[tid][action.stealKey] > 0 ? action.stealKey : null;
        let stolen = wanted;
        if (!stolen) {
          if (isBot) {
            const bpool = botStealKeys(actorId, tid);
            if (!bpool.length) { botScheduleNext(); return; }
            stolen = bpool[randBelow(bpool.length)];
          } else {
            const hpool = ITEM_KEYS.filter((k) => k !== 'steal' && host.items[tid] && host.items[tid][k] > 0 && !(k === 'cuffs' && cuffsBlocked));
            if (!hpool.length) return;
            stolen = hpool[randBelow(hpool.length)];
          }
        }
        if (!stolen) return;
        if (stolen === 'cuffs' && (host.cuffSkip[tid] || (host.cuffCd && host.cuffCd[tid]))) return; // guard: never burn the chip on a SKIP-pending victim
        it.steal -= 1;
        hostRemoveSlot(actorId, 'steal');
        host.items[tid][stolen] -= 1;
        hostRemoveSlot(tid, stolen);
        // apply stolen item to the thief (cuffs applies to the victim)
        const stolenReload = applyStolen(actorId, tid, stolen);
        // v2.7 #33414/#33430: priv (phone prediction) is written BEFORE this publish (hostPatch awaits privChain);
        // victim count + slot are already decremented, so the stolen item vanishes from the owner's tray instantly.
        pushEvent({ kind: 'steal', actor: actorId, target: tid, item: stolen, reload: stolenReload || null, text: `${p.name} 스틸칩 → ${host.players[tid].name}의 ${ITEMS[stolen].name} 훔쳐 즉시 사용!` }, 'play');
        if (isBot) botScheduleNext();
      }
      return;
    }

    if (action.type === 'shoot') {
      if (host.shells.length === 0) return;
      let targetId = actorId;
      if (action.target === 'opp' || action.target === 'other' || action.targetId) {
        targetId = opps.includes(action.targetId) ? action.targetId : opps[0];
      }
      if (action.target === 'self' || !targetId) targetId = actorId;
      if (targetId !== actorId && !opps.includes(targetId)) return;
      if (isBot) botAimThenShoot(actorId, targetId);
      else hostResolveShot(actorId, targetId);
    }
  }

  function applyStolen(actorId, victimId, key) {
    let reloadInfo = null;
    if (key === 'magnifier') {
      if (host.shells.length) {
        host.peeked[actorId] = host.shells[0];
        privFor(actorId);
      }
    } else if (key === 'drink') {
      if (host.shells.length) {
        const ej = host.shells.shift();
        host.remaining[ej === 'L' ? 'live' : 'blank'] -= 1;
        clearPeeksAndShift();
        const rev = maybeReload(actorId);
        if (rev) reloadInfo = { magNo: host.magNo };
      }
    } else if (key === 'cuffs') {
      if (!host.cuffSkip[victimId] && !(host.cuffCd && host.cuffCd[victimId])) host.cuffSkip[victimId] = true;
    } else if (key === 'saw') {
      if (!(host.players[actorId] && host.players[actorId].isBot) || botSawSafe(actorId)) host.sawed[actorId] = true;
    } else if (key === 'charge') {
      if (!hostHealBlocked(actorId)) host.hp[actorId] = Math.min(host.maxHp, host.hp[actorId] + 1);
    } else if (key === 'invert') {
      if (host.shells.length) {
        host.inverted = true;
        const old = host.shells[0];
        const neu = old === 'L' ? 'B' : 'L';
        host.shells[0] = neu;
        if (old === 'L') {
          host.remaining.live -= 1;
          host.remaining.blank += 1;
        } else {
          host.remaining.blank -= 1;
          host.remaining.live += 1;
        }
        for (const id of host.order) {
          if (host.peeked[id]) host.peeked[id] = host.peeked[id] === 'L' ? 'B' : 'L';
          if (host.pred[id] && host.pred[id].idx === 0) host.pred[id].type = host.pred[id].type === 'L' ? 'B' : 'L';
          privFor(id);
        }
      }
    } else if (key === 'phone') {
      // v2.7 #33414 / v3.5.6: stolen oracle phone — current chamber excluded · fails with ≤2 shells left (consumed)
      if (host.shells.length > 2) {
        const idx = 1 + randBelow(host.shells.length - 1);
        host.pred[actorId] = { idx, type: host.shells[idx], len: host.shells.length };
        privFor(actorId);
      }
    } else if (key === 'remote') {
      if (host.order.length >= 3 && host.shells.length > 0) host.dir = host.dir === -1 ? 1 : -1;
    } else if (key === 'pill') {
      const good = randBelow(2) === 0;
      if (good) {
        if (!hostHealBlocked(actorId)) host.hp[actorId] = Math.min(host.maxHp, host.hp[actorId] + 2);
      } else host.hp[actorId] = Math.max(0, host.hp[actorId] - 1);
      if (host.hp[actorId] > 0 && host.round >= 3 && host.hp[actorId] <= 2) host.blackout[actorId] = true;
      if (host.hp[actorId] <= 0) {
        host.items[actorId] = zeroItems();
        host.slots[actorId] = new Array(8).fill(null);
        host.peeked[actorId] = null;
        host.pred[actorId] = null;
        host.cuffSkip[actorId] = false;
        hostClearOffer(actorId);
        privFor(actorId);
        // note: caller (steal branch) publishes the steal event; the death resolves via the same nextTurn logic below
        reloadInfo = { pillDead: true };
      }
    }
    return reloadInfo;
  }

  function audioQueueReload() {
    // reload event is emitted right before/after eject; sounds handled on view event
  }

  function hostEnterVote(winnerId) {
    if (host.roundTimer) clearTimeout(host.roundTimer);
    host.roundTimer = null;
    host.phase = 'vote';
    host.finished = false;
    host.turn = null;
    host.winnerId = winnerId;
    host.vote = {};
    for (const id of host.order) {
      // bots are generous hosts: they auto-vote to keep the ×2 table going
      if (host.players[id] && host.players[id].isBot && !host.left[id]) host.vote[id] = 'continue';
    }
    host.voteDeadline = Date.now() + 15000;
    host.log.unshift(host.roundMode === 'survival'
      ? `${host.players[winnerId] ? host.players[winnerId].name : '?'} 승리! 전원 [다음 판 수락] 시 즉시 다음 빠른 대전 시작!`
      : `${host.players[winnerId] ? host.players[winnerId].name : '?'} 승리! 전원 동의하면 ×2 계속 도전!`);
    publish({ phase: 'vote', finished: false, winnerId, vote: host.vote, voteDeadline: host.voteDeadline, matchNo: host.matchNo, turn: null });
    if (host.voteTimer) clearTimeout(host.voteTimer);
    host.voteTimer = setTimeout(() => {
      host.voteTimer = null;
      if (host.phase === 'vote') hostResolveVote();
    }, 15300);
  }

  function hostResolveVote() {
    if (host.phase !== 'vote') return;
    if (host.voteTimer) clearTimeout(host.voteTimer);
    host.voteTimer = null;
    const ids = host.order.slice().filter((id) => host.players[id] && !host.left[id]);
    const anyStop = ids.some((id) => host.vote[id] === 'stop');
    const allYes = ids.length > 0 && ids.every((id) => host.vote[id] === 'continue');
    if (host.roundMode === 'survival') {
      if (allYes && !anyStop) {
        // v2.5 #32281 연속 빠른 대전: 전원 [다음 판 수락] → 즉시 다음 빠른 대전 자동 시작
        host.matchNo = (host.matchNo || 0) + 1;
        host.pot = host.basePot;
        host.vote = null;
        host.voteDeadline = 0;
        host.finished = false;
        host.winnerId = null;
        host.roundWins = {};
        host.log = [];
        host.log.unshift(`전원 수락! 연속 빠른 대전 ${host.matchNo + 1}판째 시작 — 판돈 ${fmt(host.pot)} CHIPS`);
        hostStartRound(1, { starter: ids[0] });
      } else {
        // 1명이라도 거절/이탈 → 로비 대기실 복귀
        host.vote = null;
        host.voteDeadline = 0;
        host.finished = false;
        host.winnerId = null;
        host.phase = 'lobby';
        host.turn = null;
        host.on = false;
        host.current = null;
        for (const id of Object.keys(host.players)) { if (host.players[id] && !host.players[id].isBot) host.players[id].ready = false; }
        Net.hostPatch({ status: 'lobby', state: null, actions: {}, vote: null });
        hostStartRound;
      }
      return;
    }
    if (allYes && !anyStop) {
      // unanimous consent → ×2 pot, fresh full 3-round match starts immediately
      host.matchNo = (host.matchNo || 0) + 1;
      host.pot = (host.pot || host.basePot) * 2;
      host.vote = null;
      host.voteDeadline = 0;
      host.finished = false;
      host.winnerId = null;
      host.roundWins = {};
      host.log = [];
      host.log.unshift(`모두 동의! ×2 계속 도전 — 판돈 ${fmt(host.pot)} CHIPS (SET ${host.matchNo + 1})`);
      hostStartRound(1, { starter: ids[0] });
    } else {
      host.phase = 'finished';
      host.finished = true;
      host.vote = null;
      host.voteDeadline = 0;
      publish({ phase: 'finished', finished: true, winnerId: host.winnerId, vote: null, voteDeadline: 0, matchNo: host.matchNo, turn: null });
    }
  }

  // v2.4 #30338: end of a round → CRT I · II · ☠ transition to next round, or DOUBLE OR NOTHING vote after the last round
  // v2.8 #34666: the last survivor's cash briefcase (closed → open) plays for 3.2 s BEFORE the next round / final result.
  const ROUND_WIN_BEAT_MS = 3400;
  function hostEndRound(winnerId) {
    host.botToken += 1;
    if (host.roundTimer) clearTimeout(host.roundTimer);
    host.roundTimer = null;
    host.roundWins[winnerId] = (host.roundWins[winnerId] || 0) + 1;
    const total = totalRounds();
    const isFinal = host.roundMode === 'quick' || host.round >= total;
    const wn = host.players[winnerId] ? host.players[winnerId].name : '?';
    host.phase = 'round';
    host.turn = null;
    for (const id of Object.keys(host.offers || {})) hostClearOffer(id);
    host.offers = {};
    if (!isFinal) {
      const next = host.round + 1;
      const ncfg = MP_ROUNDS[next - 1];
      const ccfg = MP_ROUNDS[host.round - 1];
      const nhp = roundHpOf(ncfg);
      host.event = { seq: ++host.evSeq, kind: 'round', round: host.round, nextRound: next, hp: nhp, items: ncfg.items, prevWinner: winnerId, text: `ROUND ${ccfg.glyph} 승리: ${wn} — ROUND ${ncfg.glyph} (HP ${nhp} · 도구 ${ncfg.items})` };
      host.log.unshift(host.event.text);
      publish({ phase: 'round', turn: null, event: host.event, round: host.round, nextRound: next });
    } else {
      host.event = { seq: ++host.evSeq, kind: 'round', final: true, round: host.round, nextRound: 0, prevWinner: winnerId, winnerId, text: `${wn} 최후의 생존자 — 돈가방 오픈!` };
      host.log.unshift(host.event.text);
      publish({ phase: 'round', turn: null, event: host.event, round: host.round, nextRound: 0 });
    }
    host.roundTimer = setTimeout(() => {
      host.roundTimer = null;
      if (host.finished || host.phase !== 'round') return;
      if (!isFinal) { hostStartRound(host.round + 1, { starter: winnerId }); return; }
      if (host.roundMode === 'quick') {
        host.phase = 'finished';
        host.finished = true;
        host.winnerId = winnerId;
        host.turn = null;
        host.event = { seq: ++host.evSeq, kind: 'finished', winnerId, text: `${wn} 최후의 생존자 — 게임 종료!` };
        host.log.unshift(host.event.text);
        publish({ phase: 'finished', finished: true, winnerId, turn: null, event: host.event });
        return;
      }
      hostEnterVote(winnerId);
    }, ROUND_WIN_BEAT_MS);
  }

  function hostResolveShot(shooter, target) {
    // v2.4 #31396: every shot gets a readable AIM beat — the table shotgun turns toward the target seat first.
    // v2.7 #33368: the host broadcasts `fireAt = serverNow + hold` the INSTANT aiming starts; host & guests all
    // detonate at that same wall-clock instant (host hold + RTDB + guest hold stacking is gone).
    const aimedEv = host.event;
    const alreadyAimed = !!(aimedEv && aimedEv.kind === 'aim' && aimedEv.actor === shooter && aimedEv.target === target);
    if (!alreadyAimed) {
      host.botToken += 1;
      const aimToken = ++host.nextToken;
      const shN = host.players[shooter] ? host.players[shooter].name : '?';
      const tgN = shooter === target ? '자신' : (host.players[target] ? host.players[target].name : '?');
      const hold = AIM_HOLD_MS;
      const fireAt = serverNow() + hold;
      host.fireAt = fireAt;
      pushEvent({ kind: 'aim', actor: shooter, target, fireAt, text: `${shN} → ${tgN} 조준…` }, 'anim');
      scope.wait(hold).then((ok) => {
        if (!ok || host.nextToken !== aimToken || host.finished || host.phase !== 'anim') return;
        hostResolveShot(shooter, target);
      });
      return;
    }
    const fireAt = Number(aimedEv.fireAt) || serverNow();
    host.botToken += 1;
    const shell = host.shells.shift();
    host.remaining[shell === 'L' ? 'live' : 'blank'] -= 1;
    const sawed = !!host.sawed[shooter];
    const dmg = sawed ? 2 : 1;
    host.sawed[shooter] = false;
    clearPeeksAndShift();
    const shName = host.players[shooter].name;
    const tgName = host.players[target].name;
    if (shell === 'L') host.hp[target] = Math.max(0, host.hp[target] - dmg);
    const ev = {
      seq: ++host.evSeq,
      kind: shell === 'L' ? 'live' : 'blank',
      shooter,
      actor: shooter,
      target,
      shell,
      dmg,
      sawed,
      at: fireAt, // v2.7 #33368: synchronized blast wall-clock (serverNow epoch)
      fireAt,
      text: shell === 'L' ? `${shName} → ${tgName}: LIVE! ${dmg} 피해` : `${shName} → ${tgName}: BLANK! 철컥`,
    };
    host.phase = 'anim';
    host.event = ev;
    host.log.unshift(ev.text);
    publish({ phase: 'anim', event: ev, turn: host.turn });

    const token = ++host.nextToken;
    scope.wait(1100).then((ok) => {
      if (!ok || host.nextToken !== token || host.finished) return;
      if (host.phase === 'round' || host.phase === 'vote' || host.phase === 'finished') return;
      let extraDelay = 0;
      if (host.hp[target] <= 0) {
        // v2.7 #33202/#33403: HP === 0 death — defibrillator NEVER fires in multiplayer either → eliminated.
        // Play continues until ONE survivor remains; then full → next round, quick → game over.
        // v2.7 #34104: the dead player's items are wiped instantly (empty tray, cannot be stolen).
        host.items[target] = zeroItems();
        host.slots[target] = new Array(8).fill(null);
        host.peeked[target] = null;
        host.pred[target] = null;
        host.cuffSkip[target] = false;
        hostClearOffer(target);
        privFor(target);
        host.log.unshift(`${tgName} 탈락!`);
        const alive = livingIds();
        if (alive.length <= 1) { hostEndRound(alive[0] || shooter); return; }
        host.event = { seq: ++host.evSeq, kind: 'elim', target, text: `${tgName} 탈락!` };
        host.log.unshift(host.event.text);
        publish({ phase: 'anim', event: host.event, turn: host.turn });
        extraDelay = 900;
      } else if (host.round === 3 && host.hp[target] <= 2 && !host.blackout[target]) {
        host.blackout[target] = true;
        host.phase = 'anim';
        host.event = { seq: ++host.evSeq, kind: 'blackout', target, text: `제세동기 오프라인 — ${tgName} HP ${host.hp[target]} · 회복 불가` };
        host.log.unshift(host.event.text);
        publish({ phase: 'anim', event: host.event, turn: host.turn });
        extraDelay = 950;
      }
      const finish = () => {
        if (host.finished || host.phase === 'round' || host.phase === 'vote' || host.phase === 'finished') return;
        host.phase = 'play';
        if (host.shells.length === 0) {
          const reloadEv = maybeReload(shooter);
          if (reloadEv) {
            host._skipEv = null;
            host.turn = nextTurnAfter(shooter, target, shell);
            const skipEv = host._skipEv; host._skipEv = null;
            if (skipEv) { reloadEv.skipTarget = skipEv.target; reloadEv.skipText = skipEv.text; host.event = reloadEv; }
            publish({ phase: 'play', event: reloadEv, turn: host.turn });
            maybeBot();
            return;
          }
        }
        // v3.5.6 (P0-4 ①): 자공탄 추가 턴은 재머 스킵을 소모하지 않는다 (해제 블록 삭제) · 재적용은 cuffCd로 차단
        host._skipEv = null;
        host.turn = nextTurnAfter(shooter, target, shell);
        const skipEv = host._skipEv; host._skipEv = null;
        if (target === shooter && shell === 'B' && living(shooter)) {
          // v2.5: self-BLANK extra turn — two readable beats (turn notice + re-aim beat) before the shooter acts again
          host.event = { seq: ++host.evSeq, kind: 'turn', actor: shooter, target: shooter, text: `${shName} — 공탄! 추가 턴` };
          host.log.unshift(host.event.text);
          host.event = { seq: ++host.evSeq, kind: 'aim', actor: shooter, target: shooter, text: `${shName} — 추가 턴! 다시 조준…` };
        } else if (skipEv) {
          // v3.2.4 (#37282): announce the jammed/skipped turn on every screen
          host.event = skipEv;
        }
        publish({ phase: 'play', event: host.event, turn: host.turn });
        maybeBot();
      };
      if (extraDelay > 0) {
        scope.wait(extraDelay).then((ok2) => {
          if (!ok2 || host.nextToken !== token || host.finished) return;
          finish();
        });
      } else finish();
    });
  }

  function hostOnRoom(room) {
    if (!room || room.status !== 'playing') return;
    if (!host.on) {
      hostInit(room);
      return;
    }
    // If a human player left the room mid-game, eliminate them cleanly.
    const present = room.players || {};
    let changed = false;
    for (const id of host.order.slice()) {
      if (!host.players[id].isBot && !present[id] && !host.left[id] && !host.finished) {
        host.left[id] = true;
        host.hp[id] = 0;
        host.log.unshift(`플레이어 이탈 — ${host.players[id].name} 탈락`);
        changed = true;
      }
    }
    if (changed && !host.finished) {
      const alive = livingIds();
      if (alive.length <= 1 && (host.phase === 'play' || host.phase === 'anim')) {
        if (alive[0]) hostEndRound(alive[0]); // v2.7 #33403: same last-survivor rule (full → next round · quick → end)
        else {
          host.phase = 'finished'; host.finished = true; host.winnerId = null; host.turn = null;
          publish({ phase: 'finished', finished: true, winnerId: null, turn: null });
        }
        return;
      } else if (host.phase === 'play' && host.turn && !living(host.turn)) {
        const dStep = host.dir === -1 ? -1 : 1;
        let idx = host.order.indexOf(host.turn);
        for (let k = 0; k < host.order.length; k++) {
          idx = (idx + host.order.length + dStep) % host.order.length;
          if (living(host.order[idx])) {
            host.turn = host.order[idx];
            break;
          }
        }
        publish({ phase: host.current ? host.current.phase : 'play', turn: host.turn });
        maybeBot();
      }
    }
    const acts = room.actions || {};
    for (const id of Object.keys(acts)) {
      const a = acts[id];
      if (!a || !a.action) continue;
      const seq = Number(a.seq) || 0;
      if ((host.lastSeq[id] || 0) >= seq) continue;
      host.lastSeq[id] = seq;
      hostHandleAction(id, a.action, false);
    }
  }

  function submitLocal(action) {
    if (Net.isHost()) hostHandleAction(pid, action, false);
    else Net.sendAction(action);
  }

  // ================= v2.9 #34842 SPECTATOR PREDICTION BETTING =================
  // 탈락한 플레이어 · 외부 관전자는 생존자 2인 이상일 때 최후의 1인을 1회 배팅한다.
  // 저장: localStorage(방별) + 별도 `/spectatorBets/{code}` 노드에 fire-and-forget 미러 → rooms/{code}/state 무간섭!
  const SPEC_STAKES = [1000, 5000, 10000];
  let specStake = 1000;
  let specPending = false;
  let specBets = {};
  try { specBets = JSON.parse(localStorage.getItem(`bluffclub.specbets.${code}`) || '{}') || {}; } catch (_) { specBets = {}; }
  let bgmVoteHeld = false;
  function saveSpecBets() { try { localStorage.setItem(`bluffclub.specbets.${code}`, JSON.stringify(specBets)); } catch (_) {} }
  function specRoundKeyOf(st) { return `${(st && st.gameNo) || 1}:${(st && st.matchNo) || 0}:${(st && st.round) || 1}`; }
  function betOddsFor(st, id) {
    const alive = aliveIds(st);
    const n = Math.max(2, alive.length);
    const base = n <= 2 ? 1.8 : n === 3 ? 2.2 : 2.5; // ×1.8 ~ ×2.5 (생존자 수 비례)
    const hp = Math.max(1, Number(st.hp[id]) || 1);
    const avg = alive.reduce((a, x) => a + Math.max(1, Number(st.hp[x]) || 1), 0) / alive.length;
    const adj = Math.max(1.3, Math.min(4.0, base * (avg / hp))); // 저체력 언더독일수록 배당 ↑
    return Math.round(adj * 100) / 100;
  }
  function specBetPillHTML(bet) {
    const status = bet.settled
      ? (bet.hit ? `<b class="pos tabular">적중! +${fmt(bet.payout || 0)} CHIPS</b>` : `<b class="neg">미적중 · 소멸</b>`)
      : '정산 대기…';
    return `<div class="specbet-pill ${bet.settled ? (bet.hit ? 'hit' : 'miss') : 'pending'}" id="specBetPill">
      <span class="sbp-ic">${icon('eye', 13)}</span>
      <span class="sbp-txt"><small class="en">MY SPECTATOR BET</small><b>${esc(bet.targetName)} <em class="tabular">×${bet.odds}</em> · ${fmt(bet.amount)} CHIPS</b></span>
      <span class="sbp-status">${status}</span>
    </div>`;
  }
  function specBetPanelHTML(st, aliveNow) {
    const targets = aliveNow
      .map((id) => `<button type="button" class="specbet-target" data-act="specbet-pick" data-target="${esc(id)}" ${specPending ? 'disabled' : ''}>
        <b>${esc(playerName(st, id))}</b><small>${st.hp[id] || 0} HP</small><em class="tabular">×${betOddsFor(st, id)}</em>
      </button>`)
      .join('');
    const stakes = SPEC_STAKES.map((v) => `<button type="button" class="seg-btn ${specStake === v ? 'active' : ''}" data-act="specbet-stake" data-v="${v}" ${state.chips < v ? 'disabled' : ''}><b class="tabular">${fmt(v)}</b></button>`).join('');
    return `<div class="specbet-box" id="specbetBox">
      <div class="specbet-head"><span class="specbet-k en">${icon('eye', 13)} SPECTATOR PREDICTION</span><b>관전자 승부 예측 — 최후의 1인을 찍어라</b><small>생존자 ${aliveNow.length}인 · 1회 배팅만 가능 · 변경/취소 불가 · 적중 시 배당 지급 / 미적중 시 배팅액 소멸</small></div>
      <div class="specbet-stakes"><span class="setup-label">배팅액</span><div class="seg">${stakes}</div><span class="specbet-chips tabular">${icon('coin', 12)} ${fmt(state.chips)}</span></div>
      <div class="specbet-targets">${targets}</div>
    </div>`;
  }
  async function placeSpecBet(st, targetId) {
    if (specPending || !st) return;
    const key = specRoundKeyOf(st);
    if (specBets[key]) return;
    const alive = aliveIds(st);
    if (alive.length < 2 || !alive.includes(targetId) || targetId === pid) return; // 자기 자신 불가
    if (!(st.phase === 'play' || st.phase === 'anim') || st.finished) return;
    const amount = specStake;
    if (state.chips < amount) {
      audio.error();
      toast('보유 칩이 부족해요 — 배팅액을 낮춰 주세요.', 'warn', 2200);
      return;
    }
    const odds = betOddsFor(st, targetId);
    const tName = playerName(st, targetId);
    const winAmt = Math.round(amount * odds);
    specPending = true;
    let ok = false;
    try {
      ok = await ctx.confirm({
        title: '관전자 승부 예측',
        html: `<b>${esc(tName)}</b> 최후의 1인 배팅<br><b class="tabular">${fmt(amount)} CHIPS</b> × <b>×${odds}</b> → 적중 시 <b class="tabular">+${fmt(winAmt)} CHIPS</b><br><small>배팅은 이번 라운드 1회만 가능 · 변경/취소 불가 · 미적중 시 배팅액 소멸</small>`,
        confirmLabel: '배팅하기',
        cancelLabel: '취소',
      });
    } catch (_) { ok = false; }
    specPending = false;
    if (!ok || !scope.alive) { try { render(); } catch (_) {} return; }
    const cur = (Net.getRoom() || {}).state;
    if (!cur || specRoundKeyOf(cur) !== key || specBets[key]) { try { render(); } catch (_) {} return; }
    const taken = state.take(amount);
    if (taken <= 0) { try { render(); } catch (_) {} return; }
    const bet = {
      targetId, targetName: tName, amount: taken, odds, roundKey: key,
      gameNo: st.gameNo || 1, matchNo: st.matchNo || 0, round: st.round || 1,
      placedAt: Date.now(), settled: false, hit: false, payout: 0,
    };
    specBets[key] = bet;
    saveSpecBets();
    // ★ 분리된 spectatorBets 노드로 best-effort 미러 — await 금지 (본 게임 동기화 간섭 0)
    try { Net.specBetPut && Net.specBetPut(code, pid, bet); } catch (_) {}
    try { audio.chip(); audio.chipLay(); } catch (_) {}
    try { toast(`관전자 예측 배팅 완료 — ${tName} ×${odds} · ${fmt(taken)} CHIPS`, 'gold', 2400); } catch (_) {}
    try { render(); } catch (_) {}
  }
  // 정산: 라운드/매치 우승자가 확정되면 이 라운드의 내 배팅을 1회만 정산 (적중 → 배당 / 미적중 → 소멸)
  function settleSpecBets(st) {
    if (!st) return;
    let rKey = null;
    let winnerId = null;
    if (st.phase === 'round' && st.event && (st.event.prevWinner || st.event.winnerId)) {
      rKey = specRoundKeyOf(st);
      winnerId = st.event.prevWinner || st.event.winnerId;
    } else if (st.phase === 'vote' && st.winnerId) {
      rKey = specRoundKeyOf(st);
      winnerId = st.winnerId;
    } else if (st.finished && st.winnerId) {
      rKey = specRoundKeyOf(st);
      winnerId = st.winnerId;
    }
    if (!rKey || !winnerId) return;
    const bet = specBets[rKey];
    if (!bet || bet.settled) return;
    const skey = `${code}.specbet.${rKey}.${bet.placedAt}`;
    settleOnce(skey, () => {
      bet.settled = true;
      bet.winnerId = winnerId;
      bet.hit = winnerId === bet.targetId;
      if (bet.hit) {
        const payout = Math.round(bet.amount * bet.odds);
        bet.payout = payout;
        state.payout(payout);
        try {
          state._pushHistory({ ts: Date.now(), game: 'buckshot', delta: payout - bet.amount, note: `관전자 승부 예측 적중! ${bet.targetName} ×${bet.odds} → +${fmt(payout)} CHIPS`, chipsAfter: state.chips, win: true });
          state.save(); state.emit();
        } catch (_) {}
        try { audio.spectatorWin(); } catch (_) {}
        try { toast(`관전자 예측 적중! ${bet.targetName} ×${bet.odds} → +${fmt(payout)} CHIPS`, 'gold', 3200); } catch (_) {}
      } else {
        bet.payout = 0;
        try {
          state._pushHistory({ ts: Date.now(), game: 'buckshot', delta: -bet.amount, note: `관전자 승부 예측 미적중 — ${fmt(bet.amount)} CHIPS`, chipsAfter: state.chips, win: false });
          state.save(); state.emit();
        } catch (_) {}
        try { audio.lose(); } catch (_) {}
        try { toast(`관전자 예측 미적중… 배팅 ${fmt(bet.amount)} CHIPS 소멸`, 'warn', 2600); } catch (_) {}
      }
      saveSpecBets();
      try { Net.specBetPut && Net.specBetPut(code, pid, bet); } catch (_) {}
      try { render(); } catch (_) {}
    });
  }

  // ================= CLIENT VIEW =================

  function ensureShell() {
    if (root.querySelector('.bs3d-stage')) return;
    try {
      disposeHomeStage();
    } catch (_) {}
    root.innerHTML = `
    <section class="game mp mp-bs bs3d" data-game="buckshot-mp">
      <div class="bs3d-stage" id="mpBsStage">
        <div class="bs3d-canvas-host" id="mpBsCanvasHost"></div>
        <div class="bs3d-haze"></div>
        <div class="bs3d-grain"></div>
        <div class="bs3d-scan"></div>
        <div class="bs3d-vignette"></div>
        <div class="bs3d-blackout" id="mpBsBlackout"></div>
        <div class="bs3d-fallback">
          <div class="bs3d-fb-room"></div>
          <div class="bs3d-fb-table"></div>
          <div class="bs3d-fb-gun">${GUN_SVG}</div>
          <span class="bs3d-fb-note en">2D FALLBACK · WEBGL OFF</span>
        </div>
        <div class="bs3d-seatlabels" id="mpBsSeatLabels"></div>
        <div class="bs3d-tip" id="mpBsTip" aria-live="polite"></div>
        <button type="button" class="bs3d-cancel" id="mpBsCancel" data-act="mp-item-cancel">취소</button>
        <div class="bs3d-chooser" id="mpBsChooser"></div>
        <div class="bs3d-confirm" id="mpBsItemConfirm"></div>
        <div class="bs3d-turncue" id="mpBsTurnCue"></div>
        <div class="bs3d-aimlabels" id="mpBsAimLabels"></div>
        <div class="bs3d-subtitle" id="mpBsSubtitle"></div>
        <div class="mp3d-status" id="mp3dStatus" aria-live="polite"></div>
        <div class="bs3d-defibflash" id="mpBsDefibFlash"></div>
        <div id="mpChatHost" class="mpchat-host"></div>
      </div>
      <div class="bs-hud" id="mpBsHud"></div>
    </section>`;
    try {
      if (chatWidget) { try { chatWidget.destroy(); } catch (_) {} chatWidget = null; }
      const chHost = root.querySelector('#mpChatHost');
      if (chHost) chatWidget = createMpChat({ host: chHost, audio, variant: 'game' });
      // v2.7 #33263: in-game reaction emote dock (owned packs only · cooldown · pop above seat)
      if (mpEmotePicker) { try { mpEmotePicker.destroy(); } catch (_) {} mpEmotePicker = null; }
      const dock = document.createElement('div');
      dock.id = 'mpEmoteDock';
      dock.style.cssText = 'position:absolute;right:12px;bottom:84px;z-index:35;';
      root.querySelector('#mpBsStage').appendChild(dock);
      mpEmotePicker = createEmotePicker({
        state, audio, label: '이모지',
        onPick: (pack, emo) => {
          try { Net.sendChat(encodeEmote(pack, emo)); } catch (_) {}
          showEmotePop(pack, emo, state.nickname, pid, (Net.getRoom() || {}).state);
        },
      });
      dock.appendChild(mpEmotePicker.el);
    } catch (_) {}
    try {
      const mo = new MutationObserver(() => syncBottomBars());
      ['#mpBsItemConfirm', '#mpBsSubtitle', '#mpBsTip', '#mpBsTurnCue', '#mpBsCancel'].forEach((sel) => {
        const n = root.querySelector(sel);
        if (n) mo.observe(n, { attributes: true, attributeFilter: ['class'] });
      });
      scope.add(() => mo.disconnect());
    } catch (_) {}
    const hostEl = root.querySelector('#mpBsCanvasHost');
    const stage = root.querySelector('#mpBsStage');
    try {
      setLoader(22, '에셋 불러오는 중…', 2);
      const obj = new BuckshotScene(hostEl, {
        mode: 'multi',
        onProgress: (pct, key) => setLoader(22 + pct * 70, key ? `에셋 · ${key}` : '에셋 불러오는 중…', 2),
        onItem: (key, owner) => on3DItem(key, owner),
        onPickEmpty: () => {
          if (stealMode) cancelSteal();
          else if (selectedItem) clearSelected();
        },
        onHover: showTip,
        onShotgun: () => enterAimSelect(),
        onShellDrop: () => audio.shellDrop(),
        onItemSfx: (name) => playItemMotionSfx(audio, name),
        onDealLand: (key, owner, slot) => { try { audio.itemLand(Number(slot) || 0); } catch (_) {} },
      });
      scene = obj;
      obj.initPromise
        .then(() => {
          if (!scope.alive || scene !== obj) return;
          sceneReady = true;
          startLabelLoop();
          lastSig = '';
          setLoader(97, '테이블 세팅 완료 — 시작!', 3);
          onRoom(Net.getRoom());
          finishLoader();
        })
        .catch((e) => {
          console.warn('[BLUFF CLUB] Multi 3D fallback:', e && e.message ? e.message : e);
          if (scene === obj) {
            sceneFallback = true;
            stage.classList.add('fallback');
          }
        });
    } catch (e) {
      console.warn('[BLUFF CLUB] Multi 3D init failed:', e && e.message ? e.message : e);
      sceneFallback = true;
      stage.classList.add('fallback');
    }
  }

  // v2.2 #28424: strict mutual exclusion at bottom center — while the item confirm bar / hover tooltip /
  // subtitle bar is visible, the turn cue (and steal-pick cancel button) hides so two bottom bars NEVER overlap.
  function syncBottomBars() {
    const confirmEl = root.querySelector('#mpBsItemConfirm');
    const subEl = root.querySelector('#mpBsSubtitle');
    const tipEl = root.querySelector('#mpBsTip');
    const cueEl = root.querySelector('#mpBsTurnCue');
    const cancelEl = root.querySelector('#mpBsCancel');
    const confirmOn = !!(confirmEl && confirmEl.classList.contains('show'));
    const subOn = !!(subEl && subEl.classList.contains('show'));
    const tipOn = !!(tipEl && tipEl.classList.contains('show'));
    const busy = confirmOn || subOn || tipOn;
    const setSup = (node, want) => {
      if (!node) return;
      if (want && !node.classList.contains('suppressed')) node.classList.add('suppressed');
      else if (!want && node.classList.contains('suppressed')) node.classList.remove('suppressed');
    };
    setSup(cueEl, busy);
    setSup(cancelEl, confirmOn || subOn);
  }

  function showSubtitle(text, ms = 1750) {
    const el = root.querySelector('#mpBsSubtitle');
    if (!el) return;
    // v3.1 #35808: while the parked supply crate waits for a tap, keep the "상자를 눌러 열기" hint on screen
    if (mpCrateWaiting) return;
    el.textContent = text;
    el.classList.remove('crate-hint');
    el.onclick = null;
    el.classList.add('show');
    syncBottomBars();
    if (subTimer) clearTimeout(subTimer);
    subTimer = setTimeout(() => {
      const cur = root.querySelector('#mpBsSubtitle');
      if (cur) cur.classList.remove('show');
      syncBottomBars();
    }, ms);
  }

  // v3.1 #35797/#35808: multiplayer supply crate — same slide-in from the dark → park → tap to open beat
  // v3.1 #36028: victory outro BGM flag — cleared when a new match/round begins or the view is left
  let victoryBgmOn = false;
  let victoryHoldSeen = false;
  let mpCrateToken = 0;
  let mpCrateWaiting = false;
  let mpCrateDealing = false; // v3.2.1 (#37099): crate opening / dealing items → item interaction locked
  const mpCrateLocked = () => mpCrateWaiting || mpCrateDealing;
  function hideSubtitleNowMp() {
    if (subTimer) { clearTimeout(subTimer); subTimer = null; }
    const el = root.querySelector('#mpBsSubtitle');
    if (el) { el.classList.remove('show'); el.classList.remove('crate-hint'); el.onclick = null; }
    syncBottomBars();
  }
  function showCrateHintMp() {
    const el = root.querySelector('#mpBsSubtitle');
    if (!el) return;
    if (subTimer) { clearTimeout(subTimer); subTimer = null; }
    el.textContent = '상자를 눌러 열기';
    el.classList.add('show'); el.classList.add('crate-hint');
    el.onclick = () => { try { if (scene && scene.cratePhase === 'waiting' && scene.openCrate) scene.openCrate(); } catch (_) {} };
    syncBottomBars();
  }
  function waitCrateArrivedMp(maxMs = 6000) {
    if (!scene || !scene.waitCrateArrive) return new Promise((resolve) => setTimeout(() => resolve(true), 1250));
    return new Promise((resolve) => {
      let done = false;
      const fin = () => { if (done) return; done = true; resolve(true); };
      try { scene.waitCrateArrive().then((ok) => { if (ok) fin(); }); } catch (_) { fin(); }
      setTimeout(fin, maxMs);
    });
  }
  function waitCrateOpenedMp(maxMs = 9000) {
    if (!scene || !scene.waitCrateOpen) return Promise.resolve(true);
    return new Promise((resolve) => {
      let done = false;
      const fin = (v) => { if (done) return; done = true; resolve(v); };
      try { scene.waitCrateOpen().then((ok) => { if (ok) fin(true); }); } catch (_) { fin(true); }
      setTimeout(() => fin(false), maxMs);
    });
  }

  // ================= v2.1 CLIENT HELPERS: labels, cue, confirm, steal-pick, chat, reveal =================

  function startLabelLoop() {
    if (labelRaf) return;
    const tick = () => {
      if (!scope.alive || !scene || scene.destroyed) { labelRaf = 0; return; }
      if (scene.ready && scene.getMultiSeatAnchors) {
        const anchors = scene.getMultiSeatAnchors();
        const wrap = root.querySelector('#mpBsSeatLabels');
        if (wrap) {
          for (const a of anchors) {
            const el = wrap.querySelector(`.bs3d-seatlabel[data-seat="${a.seat}"]`);
            if (!el) continue;
            el.style.left = `${Math.round(a.x)}px`;
            el.style.top = `${Math.round(a.y)}px`;
            el.style.display = a.visible ? '' : 'none';
          }
        }
      }
      labelRaf = requestAnimationFrame(tick);
    };
    labelRaf = requestAnimationFrame(tick);
  }

  function renderSeatLabels(st) {
    const wrap = root.querySelector('#mpBsSeatLabels');
    if (!wrap) return;
    const vo = visualOrder(st);
    const html = vo.slice(1).map((id, k) => {
      const i = k + 1;
      const p = st.players[id] || {};
      const hp = st.hp[id] || 0;
      const dead = hp <= 0;
      const active = st.turn === id && !st.finished && st.phase !== 'vote';
      const skipped = !!(st.cuffSkip && st.cuffSkip[id]);
      return `<div class="bs3d-seatlabel ${active ? 'active' : ''} ${dead ? 'dead' : ''}" data-seat="${i}">
        <b>${active ? icon('arrowRight', 10) + ' ' : ''}${esc(p.name || '?')}</b>
        <small>${dead ? '탈락' : `${hp} HP${skipped ? ' · SKIP' : ''}`}</small>
      </div>`;
    }).join('');
    if (wrap.dataset.sig !== html) {
      wrap.dataset.sig = html;
      wrap.innerHTML = html;
    }
  }

  function itemDisabledFor(st, k) {
    const priv = Net.getPriv() || {};
    const myItems = (st.items && st.items[pid]) || zeroItems();
    const opps = aliveIds(st).filter((id) => id !== pid);
    if (!st || st.finished || st.phase !== 'play' || st.turn !== pid || pending || myItems[k] <= 0 || st.shellsLeft <= 0) return true;
    // v3.5.6 원작: 돋보기 재사용 · 만HP/전선 절단 후 구급함(효과 0) 모두 사용 가능
    if (k === 'saw' && st.sawed && st.sawed[pid]) return true;
    if (k === 'phone' && st.shellsLeft < 3) return true; // 멀티 예언폰: 남은 탄 2발 이하면 실패
    if (k === 'remote' && ((st.order || []).length < 3 || st.shellsLeft < 1)) return true;
    if (k === 'cuffs' && !opps.some((id) => !(st.cuffSkip && st.cuffSkip[id]) && !(st.cuffCd && st.cuffCd[id]))) return true;
    if (k === 'steal' && !opps.some((id) => stealableOppKeys(st, id).length > 0)) return true;
    return false;
  }

  function selectItem(key) {
    const room = Net.getRoom();
    const st = room && room.state;
    if (!st || itemDisabledFor(st, key)) return;
    if (stealMode) cancelSteal();
    selectedItem = key;
    if (sceneReady && scene) { try { scene.setSelectedItem(key); } catch (_) {} }
    tipHoldUntil = 0;
    const tipEl = root.querySelector('#mpBsTip');
    if (tipEl) tipEl.classList.remove('show');
    audio.click();
    renderItemConfirm(st);
    renderTurnCue(st);
  }

  function clearSelected() {
    if (!selectedItem) return;
    selectedItem = null;
    if (sceneReady && scene) { try { scene.setSelectedItem(null); } catch (_) {} }
    const st = (Net.getRoom() || {}).state;
    renderItemConfirm(st);
    renderTurnCue(st);
  }

  function renderItemConfirm(st) {
    const el = root.querySelector('#mpBsItemConfirm');
    if (!el) return;
    if (!selectedItem || !st || itemDisabledFor(st, selectedItem)) {
      selectedItem = null;
      el.classList.remove('show');
      el.innerHTML = '';
      if (sceneReady && scene) { try { scene.setSelectedItem(null); } catch (_) {} }
      return;
    }
    const k = selectedItem;
    const desc = String(k === 'cuffs' ? '살아 있는 상대 1명을 골라\n그 사람의 다음 턴을 1회 건너뛴다. (SKIP)' : (PROP_TIPS[k] && PROP_TIPS[k].desc) || ITEMS[k].short).replace(/\n/g, ' ');
    el.innerHTML = `<div class="bs3d-confirm-card">
      <div class="bs3d-confirm-txt"><b>${esc(ITEMS[k].name)}</b><span>${esc(desc)}</span></div>
      <div class="bs3d-confirm-btns">
        <button type="button" class="bs3d-cbtn use" data-act="mp-item-use">사용</button>
        <button type="button" class="bs3d-cbtn" data-act="mp-item-cancel">취소</button>
      </div>
    </div>`;
    el.classList.add('show');
    syncBottomBars();
  }

  function activateSelected() {
    const st = (Net.getRoom() || {}).state;
    const key = selectedItem;
    if (!key || !st) return;
    if (itemDisabledFor(st, key)) { clearSelected(); return; }
    clearSelected();
    audio.click();
    if (sceneReady && scene) { try { scene.pulseItem(key); } catch (_) {} }
    tryUseItem(key);
  }

  // v3.2.4 (#37282): a victim already waiting on a SKIP (cuffSkip) cannot be jammed again (#35540) — its cuffs/jammer
  // is excluded from steal targets so the steal chip is never consumed for an effect that cannot stack.
  function stealableOppKeys(st, id) {
    const inv = (st.items && st.items[id]) || {};
    return ITEM_KEYS.filter((k) => k !== 'steal' && (inv[k] || 0) > 0 && !(k === 'cuffs' && ((st.cuffSkip && st.cuffSkip[id]) || (st.cuffCd && st.cuffCd[id]))));
  }

  function enterStealPick() {
    const st = (Net.getRoom() || {}).state;
    if (!st || !st || st.finished || st.phase !== 'play' || st.turn !== pid || pending) return;
    const opps = aliveIds(st).filter((id) => id !== pid);
    const valid = opps.filter((id) => stealableOppKeys(st, id).length > 0);
    if (!valid.length) return;
    selectedItem = null;
    stealMode = { targets: valid };
    if (sceneReady && scene) { try { scene.setStealPick(true); } catch (_) {} }
    tipHoldUntil = 0;
    const tipEl = root.querySelector('#mpBsTip');
    if (tipEl) tipEl.classList.remove('show');
    showSubtitle('훔칠 아이템을 선택하세요', 3400);
    render();
  }

  function cancelSteal() {
    if (!stealMode) return;
    stealMode = null;
    if (sceneReady && scene) { try { scene.setStealPick(false); } catch (_) {} }
    const st = (Net.getRoom() || {}).state;
    renderItemConfirm(st);
    renderTurnCue(st);
    const el = root.querySelector('#mpBsCancel');
    if (el) el.classList.remove('show');
  }

  function on3DStealPick(key, owner) {
    const room = Net.getRoom();
    const st = room && room.state;
    if (!st || !stealMode) return;
    const m = /^seat(\d+)$/.exec(String(owner || ''));
    if (!m) return;
    const vo = visualOrder(st);
    const victim = vo[Number(m[1])];
    if (!victim || victim === pid) return;
    // v3.2.4 (#37282): already SKIP-pending victim's cuffs/jammer cannot stack — explain instead of silently wasting the chip
    if (key === 'cuffs' && ((st.cuffSkip && st.cuffSkip[victim]) || (st.cuffCd && st.cuffCd[victim]))) {
      try { audio.error(); } catch (_) {}
      showSubtitle(`${playerName(st, victim)} — 이미 SKIP 대기 중 (수갑 중복 불가)`, 2100);
      return;
    }
    if (!stealMode.targets.includes(victim)) return;
    if (stealableOppKeys(st, victim).indexOf(key) < 0) return;
    stealMode = null;
    if (sceneReady && scene) { try { scene.setStealPick(false); } catch (_) {} }
    audio.click();
    send({ type: 'item', item: 'steal', targetId: victim, stealKey: key });
    render();
  }

  function renderTurnCue(st) {
    const el = root.querySelector('#mpBsTurnCue');
    if (!el) return;
    let txt = '';
    let mine = false;
    if (st && !st.finished && st.phase !== 'vote') {
      if (st.phase === 'play' && st.turn === pid) {
        mine = true;
        txt = stealMode ? '훔칠 아이템을 선택하세요'
          : selectedItem ? `${ITEMS[selectedItem].name} — [사용]을 누르면 발동합니다`
          : targeting ? '대상을 선택하세요'
          : '내 턴 — 샷건을 눌러 대상 선택';
      } else if (st.phase === 'play' || st.phase === 'anim') {
        const tName = st.turn && st.players[st.turn] ? st.players[st.turn].name : '?';
        const ev = st.event;
        txt = st.phase === 'anim' && ev && (ev.kind === 'live' || ev.kind === 'blank')
          ? (ev.shooter === pid ? '내 발사…' : `${tName}의 발사…`)
          : `${tName}의 차례…`;
      }
    }
    el.textContent = txt;
    el.classList.toggle('show', !!txt);
    el.classList.toggle('mine', mine);
    const cancelEl = root.querySelector('#mpBsCancel');
    if (cancelEl) cancelEl.classList.toggle('show', !!(stealMode && st && st.turn === pid && st.phase === 'play'));
    syncBottomBars();
  }

  function renderChooser(st) {
    const el = root.querySelector('#mpBsChooser');
    if (!el) return;
    let html = '';
    if (targeting && st) {
      const opps = targeting.targets || aliveIds(st).filter((id) => id !== pid);
      html = `<div class="bs3d-tlabel en">${esc(ITEMS[targeting.item].name)} TARGET · 대상 선택</div>
        <div class="bs3d-tbtns">
          ${opps.map((id) => {
            const skipped = !!(st.cuffSkip && st.cuffSkip[id]);
            const lock = targeting.item === 'cuffs' && skipped;
            return `<button type="button" class="btn btn-crimson btn-sm bs3d-target ${lock ? 'is-skipped' : ''}" data-act="mp-item-target" data-item="${esc(targeting.item)}" data-target="${esc(id)}" ${lock ? 'aria-disabled="true"' : ''}>
            ${esc(playerName(st, id))} <small>${st.hp[id] || 0} HP</small>${lock ? ' <em class="bs3d-skipbadge en">SKIP 대기</em>' : ''}
          </button>`;
          }).join('')}
          <button type="button" class="btn btn-ghost btn-sm" data-act="mp-target-cancel">취소</button>
        </div>`;
    }
    el.innerHTML = html;
    el.classList.toggle('show', !!html);
  }

  // v2.4 #30208: multiplayer reload reveal + moving table (slabs sink/rise, SUPPLY lifts climb, items fly out).
  // Shows "실탄 N발 · 공탄 M발" subtitle for ALL players and syncs the LIVE / BLANK counts everywhere.
  function startReveal(st, key) {
    const rk = `${st.gameNo}:${key}`; // key already contains matchNo/round/magNo
    if (rk === lastRevealKey) return;
    lastRevealKey = rk;
    mpCrateWaiting = false; mpCrateDealing = false; // v3.2.1 (#37099): fresh reload → clear the previous crate lock before the new cycle
    if (!(sceneReady && scene && typeof scene.playShellReveal === 'function')) return;
    const live = Number(st.comp && st.comp.live) || 0;
    const blank = Number(st.comp && st.comp.blank) || 0;
    // v2.8 #34622: opening / reload subtitle always shows on EVERY screen (even hardcore — the CRT/HUD hides
    // the counts afterwards); in a hardcore room the SHELL RACK shell types stay secret (no rack shells).
    showSubtitle(`실탄 ${live}발 · 공탄 ${blank}발`, 3800);
    try { scene.clearSpentShells && scene.clearSpentShells(); } catch (_) {}
    try { scene.elevatorBeat && scene.elevatorBeat(); } catch (_) {}
    try { audio.elevator('up'); } catch (_) {}
    let crateStarted = false;
    const revTok = ++mpCrateToken;
    const beginCrate = () => {
      if (crateStarted || !scope.alive || revTok !== mpCrateToken) return;
      crateStarted = true;
      try { scene && scene.startCrate && scene.startCrate(); } catch (_) {}
      try { audio.thump(); } catch (_) {} // v3.2 #36579: elevator crate rises out of the SUPPLY · YOU pit
      runCrateDealMp(st);
    };
    scene.playShellReveal({
      live: st.hardcore ? 0 : live,
      blank: st.hardcore ? 0 : blank,
      onLoad: (i) => { audio.shellInsert(false); if (i === 0 || i === undefined) audio.tick({ minGap: 30 }); },
      onRack: () => { audio.shellRack(); audio.shellChamber(); },
      onLidClose: () => { try { audio.rackLid(); } catch (_) {} },
      onDone: () => { beginCrate(); },
    });
    // safety net in case the reveal callback is skipped (cancelled reveal / slow frame)
    setTimeout(beginCrate, 4600);
  }

  // v3.1 #35797/#35808: after the shell reveal → crate glides in from the dark → park → tap ("상자를 눌러 열기") → lid up → items fly
  async function runCrateDealMp(st) {
    const token = ++mpCrateToken;
    if (lastCrateTimer) { clearTimeout(lastCrateTimer); lastCrateTimer = null; }
    mpCrateDealing = true; // v3.2.1 (#37099): the crate is on its way up / about to open → lock items
    await waitCrateArrivedMp(6000);
    if (!scope.alive || token !== mpCrateToken) { mpCrateDealing = false; return; }
    mpCrateWaiting = true;
    // v3.4 — 보급 상자 자동 열기 설정 (기본 OFF) — 멀티에서도 도착 즉시 뚜껑 열림 (−108° 걸쇠 먼저 연출 유지)
    const autoOpenCrate = (() => { try { return !!state.autoOpenCrate; } catch (_) { return false; } })();
    if (autoOpenCrate) {
      const el = root.querySelector('#mpBsSubtitle');
      if (el) { el.textContent = '보급 상자 자동 열기…'; el.classList.remove('crate-hint'); el.onclick = null; el.classList.add('show'); }
      await new Promise((resolve) => setTimeout(resolve, 160));
      if (!scope.alive || token !== mpCrateToken) { mpCrateDealing = false; return; }
      if (scene && scene.openCrate) { try { scene.openCrate(); } catch (_) {} }
    } else {
      showCrateHintMp();
    }
    const opened = await waitCrateOpenedMp(9000);
    mpCrateWaiting = false;
    hideSubtitleNowMp();
    if (!scope.alive || token !== mpCrateToken) { mpCrateDealing = false; return; }
    if (!opened && scene && scene.openCrate) { try { scene.openCrate(); } catch (_) {} }
    try { audio.crateOpen && audio.crateOpen(); } catch (_) {}
    await new Promise((resolve) => setTimeout(resolve, 390));
    if (!scope.alive || token !== mpCrateToken) return;
    // v2.8 #34303: items fly out of the SUPPLY crate into their ACTUAL assigned 8-slot world positions
    // (slot diff: new key in slot i vs the previous magazine → that exact slot; never "first same key").
    try {
      const vo = visualOrder(st);
      for (const id of vo) {
        const seatName = id === pid ? 'player' : `seat${vo.indexOf(id)}`;
        const curSlots = (st.slots && st.slots[id]) || [];
        const prevSlots = (drawnSlotsRef && drawnSlotsRef[id]) || [];
        for (let i = 0; i < 8; i++) {
          const k = curSlots[i] || null;
          const pk = prevSlots[i] || null;
          if (k && k !== pk) { try { scene.dealFromCrate(seatName, k, i); } catch (_) {} }
        }
        drawnSlotsRef = drawnSlotsRef || {};
        drawnSlotsRef[id] = curSlots.slice(0, 8);
      }
      drawnItemsRef = JSON.parse(JSON.stringify(st.items || {}));
    } catch (_) {}
    if (lastCrateTimer) clearTimeout(lastCrateTimer);
    lastCrateTimer = setTimeout(() => {
      if (token !== mpCrateToken) return;
      mpCrateDealing = false; // v3.2.1 (#37099): crate is gone → items unlocked
      try { scene && scene.endCrate && scene.endCrate(); } catch (_) {}
      try { audio.elevator('down'); } catch (_) {}
    }, 3200);
  }

  function renderAimLabels() {
    const wrap = root.querySelector('#mpBsAimLabels');
    const room = Net.getRoom();
    const st = room && room.state;
    if (!aimSelect || !sceneReady || !scene || !st) {
      if (wrap) {
        wrap.classList.remove('show');
        wrap.innerHTML = '';
      }
      return;
    }
    const labels = scene.getAimLabels();
    if (wrap) {
      wrap.innerHTML = labels
        .map((l) => {
          const p = st.players[l.id] || {};
          const isSelf = l.id === 'self' || l.id === pid;
          return `<button type="button" class="aim-label ${isSelf ? 'self' : ''}" data-aim-target="${esc(isSelf ? 'self' : l.id)}" style="left:${Math.round(l.x)}px;top:${Math.round(l.y)}px"><b class="en">${esc(isSelf ? state.nickname : l.label)}</b><span>${isSelf ? '나' : `상대 · ${st.hp[l.id] || 0} HP`}</span></button>`;
        })
        .join('') + `<button type="button" class="aim-cancel" data-aim-target="cancel">취소</button>`;
      wrap.classList.add('show');
    }
  }

  function enterAimSelect() {
    const room = Net.getRoom();
    const st = room && room.state;
    if (!st || st.finished || st.phase !== 'play' || st.turn !== pid || pending || optimistic) return;
    aimSelect = true;
    aimOpenedAt = performance.now();
    targeting = null;
    if (sceneReady && scene) {
      scene.setAimSelect(true);
      scene.setAim(null);
      setTimeout(renderAimLabels, 60);
    }
    render();
  }

  function exitAimSelect() {
    aimSelect = false;
    if (sceneReady && scene) {
      scene.setAimSelect(false);
      scene.setAim(null);
    }
    renderAimLabels();
  }

  function showTip(info) {
    const tip = root.querySelector('#mpBsTip');
    if (!tip) return;
    if (info && (selectedItem || stealMode)) info = null;
    if (info) {
      if (tipTimer) clearTimeout(tipTimer);
      tip.innerHTML = `<b>${esc(info.title)}</b>${String(info.desc || '').split('\n').map((l) => `<span>${esc(l)}</span>`).join('')}`;
      tip.style.left = `${clamp(info.x, 110, Math.max(110, window.innerWidth - 110))}px`;
      tip.style.top = `${clamp(info.y, 100, Math.max(100, window.innerHeight - 150))}px`;
      tip.classList.add('show');
      tipHoldUntil = Date.now() + 900;
    } else {
      const wait = Math.max(0, tipHoldUntil - Date.now());
      if (tipTimer) clearTimeout(tipTimer);
      tipTimer = setTimeout(() => {
        const t = root.querySelector('#mpBsTip');
        if (t) t.classList.remove('show');
      }, wait);
    }
  }

  function aliveIds(st) {
    return (st.order || []).filter((id) => (st.hp[id] || 0) > 0);
  }
  function myItemsOf(st) {
    return (pid, st) => (st.items && st.items[pid]) || zeroItems();
  }

  // v2.8 #34611: multiplayer hit drama — blackout → white shock flash + shock SFX → table (NO 3D defibrillator)
  function multiHitDrama(hold = 1.7) {
    const bo = root.querySelector('#mpBsBlackout');
    if (bo) bo.classList.add('show');
    try { audio.cutForHit(hold, { fadeOut: 0.35, fadeIn: 1.15 }); } catch (_) {}
    audio.thump();
    setTimeout(() => {
      if (!scope.alive) return;
      const fl = root.querySelector('#mpBsDefibFlash');
      if (fl) { fl.classList.remove('show'); void fl.offsetWidth; fl.classList.add('show'); }
      try { audio.defibShock(); } catch (_) {}
      fx.flash('white');
    }, 900);
    setTimeout(() => { if (scope.alive && bo) bo.classList.remove('show'); }, 1720);
  }

  // v2.7 #33930: multiplayer item-use visibility — top-center dark/gold action banner (SVG icon + nickname + item → target)
  // and brief seat highlight on the shared scoreboard + HUD card. Magnifier/phone RESULT values are never shown.
  let itemBannerTimer = null;
  let bcRevealTimers = []; // v2.8 #34666: multiplayer cash-briefcase reveal timers
  let bcTicking = false;
  function showItemBanner(ev, st) {
    try {
      const stageEl = root.querySelector('#mpBsStage') || root;
      let host = root.querySelector('#mpItemBanner');
      if (!host) {
        host = document.createElement('div');
        host.id = 'mpItemBanner';
        host.className = 'mp-item-banner';
        stageEl.appendChild(host);
      }
      const nm = (id) => (st && st.players && st.players[id] ? st.players[id].name : '?');
      let ic = 'gift', label = '', targetId = null;
      if (ev.kind === 'cuff') { ic = 'jammer'; label = '재머 · 다음 턴 스킵'; targetId = ev.target; }
      else if (ev.kind === 'remote') { ic = 'remote'; label = `리모트 · 진행 방향 반전 (${ev.dir === -1 ? '반시계' : '시계'})`; }
      else if (ev.kind === 'pill') { ic = 'pill'; label = ev.outcome === 'heal' ? '유효기간 지난 약 · HP +2' : ev.outcome === 'blocked' ? '유효기간 지난 약 · 회복 차단 HP +0' : '유효기간 지난 약 · 부작용 HP -1'; }
      else if (ev.kind === 'saw') { ic = 'saw'; label = '쇠톱 · 다음 발사 ×2'; }
      else if (ev.kind === 'item') { ic = 'magnifier'; label = '돋보기 · 현재 탄 확인'; }
      else if (ev.kind === 'phone') { ic = 'phone'; label = '예언폰 · 미래 탄 예언'; }
      else if (ev.kind === 'invert') { ic = 'swap'; label = '반전기 · 이번 탄 반전'; }
      else if (ev.kind === 'steal') { ic = 'chip'; label = '스틸칩 · ' + (ITEMS[ev.item] ? ITEMS[ev.item].name : '도구') + ' 훔침'; targetId = ev.target; }
      else if (ev.kind === 'heal') { ic = 'pulse'; label = '구급함 · HP +1'; }
      else if (ev.kind === 'eject') { ic = 'can'; label = '음료 캔 · 탄 1발 배출'; }
      else return;
      const actor = ev.actor || ev.shooter || ev.target;
      host.innerHTML = `<span class="mpib-ic">${icon(ic, 18)}</span><b class="mpib-name">${esc(nm(actor))}</b><span class="mpib-arrow en">USE</span><span class="mpib-item">${esc(label)}</span>${targetId ? `<span class="mpib-arrow en">→</span><b class="mpib-target">${esc(nm(targetId))}</b>` : ''}`;
      host.classList.remove('show');
      void host.offsetWidth;
      host.classList.add('show');
      if (itemBannerTimer) clearTimeout(itemBannerTimer);
      itemBannerTimer = setTimeout(() => { try { host.classList.remove('show'); } catch (_) {} }, 1850);
    } catch (_) {}
  }
  function flashItemSeats(ev) {
    try {
      const ids = [ev.actor || ev.shooter];
      if (ev.kind === 'cuff' || ev.kind === 'steal') ids.push(ev.target);
      for (const id of ids) {
        if (!id) continue;
        seatFx[id] = { kind: 'item', t0: Date.now() };
        if (scene && scene.seatFlash) { try { scene.seatFlash(id, 'item'); } catch (_) {} }
      }
      if (seatFxTimer) clearTimeout(seatFxTimer);
      seatFxTimer = setTimeout(() => { seatFx = {}; if (scope.alive) render(); }, 1350);
    } catch (_) {}
  }

  // v2.7 #33263: floating emote pop anchored over the sender's seat (or bottom center for me / spectators)
  function showEmotePop(pack, emo, name, senderPid, st) {
    try {
      const pop = document.createElement('div');
      pop.className = 'emote-pop';
      pop.innerHTML = `${emoteImgHTML(pack, emo, 40)}<small>${esc(String(name || '?').slice(0, 12))} · ${esc(EMOTE_KR[emo] || emo)}</small>`;
      let x = window.innerWidth / 2, y = window.innerHeight * 0.62;
      try {
        const vo = st ? visualOrder(st) : [];
        const idx = senderPid ? vo.indexOf(senderPid) : -1;
        if (idx > 0) {
          const lab = root.querySelector(`.bs3d-seatlabel[data-seat="${idx}"]`);
          if (lab) { const r = lab.getBoundingClientRect(); x = r.left + r.width / 2; y = r.top - 10; }
        } else if (idx === 0) {
          y = window.innerHeight - 170;
        }
      } catch (_) {}
      pop.style.left = Math.max(24, Math.min(window.innerWidth - 78, x - 30)) + 'px';
      pop.style.top = Math.max(30, y) + 'px';
      document.body.appendChild(pop);
      setTimeout(() => { try { pop.remove(); } catch (_) {} }, 1950);
    } catch (_) {}
  }

  function seatOwner(st, id) {
    if (!id) return null;
    if (id === pid) return 'player';
    const vo = visualOrder(st);
    const idx = vo.indexOf(id);
    return idx > 0 ? `seat${idx}` : null;
  }

  // v2.4 #30208: multiplayer 3D event playback — reload reveal, shotgun aim/fire recoil, shell ejection and
  // item animations (cuffs · saw · drink · medkit · inverter · phone · steal chip) at solo-parity quality.
  function playEvent(st) {
    const ev = st.event;
    if (!ev || ev.seq === lastEvSeq) return;
    if (!sceneReady && !sceneFallback) return; // wait for the 3D scene so reveal/flash plays
    lastEvSeq = ev.seq;
    const nm = (id) => (st.players[id] ? st.players[id].name : '?');
    const fxSeat = (id, kind = null) => { try { if (scene && scene.itemFx) scene.itemFx(kind, seatOwner(st, id)); } catch (_) {} };
    const ownerA = seatOwner(st, ev.actor);
    // v3.5 (#38965): 전적 리포트 — 멀티에서 내가 쓴 도구 이벤트 누적 (actor === 내 좌석 pid)
    try {
      if (ev.actor === pid) {
        const ITEM_EV_MAP = { item: 'magnifier', eject: 'drink', cuff: 'cuffs', saw: 'saw', heal: 'charge', invert: 'invert', phone: 'phone', remote: 'remote', pill: 'pill' };
        if (ITEM_EV_MAP[ev.kind]) state.recordCombat({ item: ITEM_EV_MAP[ev.kind] });
        if (ev.kind === 'steal') {
          state.recordCombat({ item: 'steal' });
          if (ev.item) state.recordCombat({ item: ev.item });
        }
      }
    } catch (_) {}
    if (ev.kind === 'live' || ev.kind === 'blank') {
      // v2.9 mission hooks (#34796)
      if (ev.kind === 'live' && ev.shooter === pid && ev.sawed && (st.hp[ev.target] || 0) <= 0) recordMissionEvent(state, 'saw_kill', { mode: 'multi' });
      if (ev.kind === 'blank' && ev.shooter === pid && ev.target === pid) recordMissionEvent(state, 'self_blank', { mode: 'multi' });
      // v3.5 (#38965): 전적 리포트 — 샷건 명중(상대 향한 실탄) · 자공탄 성공(자기 향한 공탄) 누적
      if (ev.shooter === pid) {
        try {
          state.recordCombat({
            shots: 1,
            hits: (ev.kind === 'live' && ev.target !== pid) ? 1 : 0,
            selfShots: ev.target === pid ? 1 : 0,
            selfBlanks: (ev.target === pid && ev.kind === 'blank') ? 1 : 0,
          });
        } catch (_) {}
      }
      // v2.1: brief suspense beat, then 3D CC0 sprite muzzle flash + gunsmoke + recoil
      try { if (scene && scene.clearSpentShells) scene.clearSpentShells(); } catch (_) {}
      const targetArg = ev.target === pid ? 'self' : seatVisualId(st, ev.target);
      if (ev.target === pid) { try { audio.heartbeatSfx('fast'); } catch (_) {} }
      if (ev.kind === 'live') {
        fx.flash(ev.target === pid ? 'crimson-edge' : 'gold');
        fx.shake(ev.dmg >= 2 ? 'lg' : 'sm');
        fx.hitstop(90);
        const dead = (st.hp[ev.target] || 0) <= 0;
        if (ev.target === pid && !dead) {
          // v2.4 #30979: player hit (survives) → blackout · heartbeat · defib shock · dim fade back
          multiHitDrama(1.7);
          showSubtitle('조심해...', 2000);
        } else if (ev.target === pid && dead) {
          const bo = root.querySelector('#mpBsBlackout');
          if (bo) { bo.classList.add('show'); setTimeout(() => bo.classList.remove('show'), 1500); }
          try { audio.cutForHit(1.5, { fadeOut: 0.35, fadeIn: 1.1 }); } catch (_) {}
          showSubtitle('눈이 감긴다…', 2100);
        } else if (dead) showSubtitle(`${nm(ev.target)} 탈락…`, 2100);
        else showSubtitle('아직 끝나지 않았어.', 1800);
      } else {
        fx.flash('gold');
        if (ev.target === ev.shooter) showSubtitle('철컥 — 공탄. 한 번 더.', 1800);
        else showSubtitle('철컥 — 공탄.', 1600);
      }
      // v2.7 #33368: fire at the host's synchronized wall-clock instant (no extra 300 ms guest hold)
      const fireWait = Math.max(0, Math.min(600, (Number(ev.at) || 0) - serverNow()));
      setTimeout(() => {
        if (!scope.alive || !scene || scene.destroyed) return;
        if (ev.kind === 'live') {
          audio.boom(ev.dmg >= 2);
          scene.fire({ shell: 'L', target: targetArg, sawed: ev.dmg >= 2, pump: true });
          if (ev.target !== pid) fx.shake(ev.dmg >= 2 ? 'lg' : 'sm');
        } else {
          audio.dryFire();
          scene.fire({ shell: 'B', target: targetArg, sawed: false, pump: true });
        }
      }, fireWait);
    } else if (ev.kind === 'aim') {
      // v2.4 (IMG_1125): AI aim beat — readable name banner + tension tick before the shot
      audio.tick();
      audio.thump();
      fx.shake('sm');
      showSubtitle(`${nm(ev.actor)} → ${ev.target === pid ? '나' : nm(ev.target)} 조준…`, 1000);
    } else if (ev.kind === 'reload') {
      // v2.7 #33381/#33574: magazine reveal is driven ONLY by st.magNo increasing (once per real reload)
      audio.shellReload();
      audio.shellRack();
      // v3.2.4 (#37282): a jammer skip consumed on this reload → announce it after the reveal beat
      if (ev.skipTarget) {
        const stxt = ev.skipText || `재머! ${nm(ev.skipTarget)}의 턴을 건너뜁니다.`;
        setTimeout(() => { if (!scope.alive) return; try { audio.skip(); } catch (_) {} fx.shake('sm'); showSubtitle(stxt, 2300); }, 1500);
      }
    } else if (ev.kind === 'round') {
      // v2.4 #30338 CRT I · II · ☠ round transition · v2.5 #32783/#32794 notice
      // v2.9 #34886: soft BGM duck under the cash-briefcase beat / DOUBLE OR NOTHING — never a hard cut
      try { audio.duckBgm && audio.duckBgm(0.65, 1.5); } catch (_) {}
      // v2.8 #34666: BEFORE the next round / final result, the last survivor's cash briefcase (closed → open) is shown.
      const next = Number(ev.nextRound) || 0;
      const isFinal = !!ev.final || next === 0;
      const hp = Number(ev.hp) || 2;
      if (!isFinal) {
        showSubtitle(`ROUND ${next === 3 ? 'III' : next === 2 ? 'II' : 'I'} START · ${next}라운드 시작 — HP ${hp} · 도구 ${Number(ev.items) || 2}`, 2800);
        for (let i = 0; i < hp; i++) setTimeout(() => { if (scope.alive) try { audio.retroBeep(i); } catch (_) {} }, 1500 + i * 150);
      } else {
        showSubtitle(`${nm(ev.winnerId || ev.prevWinner)} 최후의 생존자 — ${fmt(st.pot)} CHIPS!`, 3000);
      }
      // money briefcase open beat (v2.8 #34666): frame-driven timeline — closed slide-in → auto-open after 1.15 s of
      // ANIMATION time (so a slow device load can never race the host's round timer) → clear 1.5 s after opening.
      // v2.9.1 #35069: ONLY the round/match winner (the last survivor) gets the briefcase — an eliminated/defeated
      // player never sees it, and any leftover reveal is cancelled at once.
      try {
        bcRevealTimers.forEach((t) => clearTimeout(t)); bcRevealTimers = [];
        const bcWinner = ev.winnerId || ev.prevWinner || null;
        const iWonBeat = !!bcWinner && bcWinner === pid;
        if (iWonBeat && scene && scene.startBriefcaseReveal) {
          audio.cashout();
          // v3.1 #36028: winner's victory briefcase outro BGM — in-game BGM fades out, Transmission (SRG774, CC0) fades in
          try { audio.startVictoryBgm && audio.startVictoryBgm(0.7); } catch (_) {}
          victoryBgmOn = true;
          // v3.2 #36579/#36610: briefcase glides out of the darkness behind the dealer (~1.35 s) → parks → '가방을 눌러 열기'
          scene.startBriefcaseReveal({
            onOpened: () => {},
            onArrived: () => { try { if (scope.alive) showSubtitle('가방을 눌러 열기', 1900); } catch (_) {} },
            autoOpenAt: 2.25, autoCloseAt: 1.05, arriveDur: 1.35,
          });
          // wall-clock safety nets only (animation-time timeline drives the beat; slow devices must never skip the glide)
          bcRevealTimers.push(setTimeout(() => { try { const sc3 = scene; if (scope.alive && sc3 && sc3.caseReveal && sc3.caseReveal.arrived && !sc3.caseReveal.opened) sc3.openBriefcase(); } catch (_) {} }, 2600));
          bcRevealTimers.push(setTimeout(() => { try { if (scope.alive && scene && scene.cancelBriefcase) scene.cancelBriefcase(); } catch (_) {} }, 12000));
        } else if (scene && scene.cancelBriefcase) {
          try { scene.cancelBriefcase(); } catch (_) {}
        }
      } catch (_) {}
      if (!isFinal) {
        // let the just-ended round's HP 0 show on the big CRT for a beat before the I II ☠ takeover
        setTimeout(() => {
          if (scope.alive && scene && scene.showRoundBanner) scene.showRoundBanner(next === 3 ? 'ROUND III' : next === 2 ? 'ROUND II' : 'ROUND I', hp, 2400);
        }, 2950);
      }
      try { audio.retroBeep && 0; } catch (_) {}
    } else if (ev.kind === 'blackout') {
      // R3 ≤2 HP → defibrillator permanent OFFLINE
      if (ev.target === pid) {
        const bo = root.querySelector('#mpBsBlackout');
        if (bo) { bo.classList.add('show'); setTimeout(() => bo.classList.remove('show'), 760); }
        try { audio.cutForHit(0.9, { fadeOut: 0.3, fadeIn: 0.95, heartbeat: false }); } catch (_) {}
      }
      showSubtitle('더 이상의 제세동기는 없다. 더 이상의 회복도 없다.', 3200);
      // v3.2 #36631: R3 HP ≤ 2 HP OFFLINE — breaker switch off + machine powering down (CC0)
      try { audio.powerOffSfx(); } catch (_) {}
      fx.shake('sm'); fx.flash('crimson-edge');
    } else if (ev.kind === 'skip') {
      audio.skip();
      fx.shake('sm');
      showSubtitle(ev.target === pid ? '재머 — 내 턴을 건너뛴다. (SKIP)' : `${nm(ev.target)} — 재머로 턴 스킵 (SKIP)`, 2200);
    } else if (ev.kind === 'cuff') {
      showItemBanner(ev, st); flashItemSeats(ev);
      audio.jammer(); // v2.8: LED beep SFX (CC0 recordings)
      try { if (scene && scene.itemFx) scene.itemFx('cuffs', ownerA, seatVisualId(st, ev.target)); } catch (_) {}
      fx.shake('sm');
      showSubtitle(`${nm(ev.actor)} · 재머 → ${nm(ev.target)} — 다음 턴 스킵!`, 1900);
    } else if (ev.kind === 'remote') {
      showItemBanner(ev, st); flashItemSeats(ev);
      audio.remote(); // click + beep (CC0)
      try { if (scene && scene.itemFx) scene.itemFx('remote', ownerA); } catch (_) {}
      fx.shake('sm');
      showSubtitle(`${nm(ev.actor)} · 리모트 — 진행 방향 반전 (${ev.dir === -1 ? '반시계 ⟲' : '시계 ⟳'})`, 2400);
    } else if (ev.kind === 'pill') {
      showItemBanner(ev, st); flashItemSeats(ev);
      if (ev.actor === pid && ev.outcome === 'heal') recordMissionEvent(state, 'pill_heal', { mode: 'multi' });
      if (ev.outcome === 'heal') {
        audio.pillGood();
        // v3.2 #36631: R3 HP ≤ 2 reached via pill → HP OFFLINE power-down SFX
        if (Number(st.round) >= 3 && Number(ev.hp) <= 2) { try { audio.powerOffSfx(); } catch (_) {} }
        try { if (scene && scene.itemFx) scene.itemFx('pill', ownerA); } catch (_) {}
        showSubtitle(`${nm(ev.actor)} 유효기간 지난 약 — 효과 발동! HP +2`, 2000);
      } else if (ev.outcome === 'blocked') {
        audio.error();
        try { if (scene && scene.itemFx) scene.itemFx('pill', ownerA); } catch (_) {}
        showSubtitle(`${nm(ev.actor)} 유효기간 지난 약 — 회복 차단! HP +0`, 2100);
      } else {
        // v2.9.1 #35138: expired-medicine side effect (−1 HP) reads like taking a live shell (blackout / recoil)
        // v3.1 #35786: but it is NOT a gunshot — electric/collision CC0 SFX only, zero gunfire SFX.
        audio.pillBad();
        fx.flash('crimson-edge');
        fx.shake('lg');
        fx.hitstop(80);
        try { if (scene && scene.itemFx) scene.itemFx('pill', ownerA); } catch (_) {}
        if (ev.actor === pid) {
          if (ev.dead) {
            const bo = root.querySelector('#mpBsBlackout');
            if (bo) { bo.classList.add('show'); setTimeout(() => bo.classList.remove('show'), 1500); }
            try { audio.cutForHit(1.5, { fadeOut: 0.35, fadeIn: 1.1 }); } catch (_) {}
            showSubtitle('눈이 감긴다…', 2100);
          } else {
            multiHitDrama(1.7);
            showSubtitle('조심해...', 2000);
          }
        } else {
          const hurtV = seatVisualId(st, ev.actor);
          try { if (scene && scene.seatHurt) scene.seatHurt(hurtV, 1, { isShot: false }); } catch (_) {}
          showSubtitle(`${nm(ev.actor)} 유효기간 지난 약 — 부작용! HP -1${ev.dead ? ' · 탈락!' : ''}`, 2300);
        }
      }
    } else if (ev.kind === 'saw') {
      showItemBanner(ev, st); flashItemSeats(ev);
      audio.saw();
      fxSeat(ev.actor, 'saw');
      showSubtitle(`${nm(ev.actor)} 쇠톱 — 다음 발사 ×2`, 1700);
    } else if (ev.kind === 'eject') {
      showItemBanner(ev, st); flashItemSeats(ev);
      audio.beer();
      audio.shellRack();
      fxSeat(ev.actor, 'drink');
      if (sceneReady && scene) scene.ejectShell(ev.shell || 'L');
      showSubtitle(`${nm(ev.actor)} 음료 캔 — ${ev.shell === 'L' ? '실탄' : '공탄'} 1발 배출`, 1900);
    } else if (ev.kind === 'item') {
      // v2.6 #32909: magnifier — audio + 3D prop pulse for everyone; the event carries NO shell value.
      // Only the actor's private channel (onRoom priv handler) reveals LIVE/BLANK; others get a neutral line.
      showItemBanner(ev, st); flashItemSeats(ev);
      audio.peek();
      fxSeat(ev.actor, 'magnifier');
      if (ev.actor !== pid) showSubtitle(`${nm(ev.actor)} 돋보기 — 현재 탄을 확인했다.`, 1900);
    } else if (ev.kind === 'phone') {
      // v2.8 #34600/#34655: EVERY screen sees the actor's motion + banner "○○ — 예언폰 사용".
      // The prediction CONTENT goes only to the phone's owner (priv.pred → onRoom priv handler + here as a fallback).
      showItemBanner(ev, st); flashItemSeats(ev);
      audio.phone();
      fxSeat(ev.actor, 'phone');
      if (ev.actor === pid) {
        const pv = Net.getPriv() || {};
        if (pv.pred) showSubtitle(`예언폰 — ${phonePhrase(pv.pred.idx, pv.pred.type, 1)}`, 4200);
      } else {
        showSubtitle(`${nm(ev.actor)} — 예언폰 사용`, 1900);
      }
    } else if (ev.kind === 'invert') {
      showItemBanner(ev, st); flashItemSeats(ev);
      audio.invert();
      fxSeat(ev.actor, 'invert');
      showSubtitle(`${nm(ev.actor)} 반전기 — 이번 탄 실탄↔공탄 반전`, 1700);
    } else if (ev.kind === 'steal') {
      showItemBanner(ev, st); flashItemSeats(ev);
      if (ev.actor === pid) recordMissionEvent(state, 'steal_use', { mode: 'multi' });
      audio.steal();
      audio.chipCascade();
      fxSeat(ev.actor, 'steal');
      // v2.7.1 #34448: give the stolen prop its own beat + show the RESULT to the thief only (magnifier/phone)
      try { if (scene && scene.pulseItem) scene.pulseItem(ev.item, seatOwner(st, ev.target)); } catch (_) {}
      if (ev.item === 'magnifier' || ev.item === 'phone') {
        try { audio.peek(); } catch (_) {}
      }
      let stTxt = `${nm(ev.actor)} 스틸칩 — ${ITEMS[ev.item] ? ITEMS[ev.item].name : '도구'} 훔침!`;
      if (ev.actor === pid) {
        const pv = Net.getPriv() || {};
        if (ev.item === 'magnifier' && pv.peek) stTxt = `스틸칩 — 돋보기: 현재 탄은… ${pv.peek === 'L' ? '실탄이다.' : '공탄이다.'}`;
        else if (ev.item === 'phone' && pv.pred) stTxt = `스틸칩 — 예언폰: ${phonePhrase(pv.pred.idx, pv.pred.type, 1)}`;
        else if (ev.item === 'invert') stTxt = '스틸칩 — 반전기: 이번 탄 실탄↔공탄 반전';
        else if (ev.item === 'cuffs') stTxt = `스틸칩 — 재머: ${nm(ev.target)}의 다음 턴 스킵`;
        else if (ev.item === 'remote') stTxt = `스틸칩 — 리모트: 진행 방향 반전 (${(ev.dir || st.dir) === -1 ? '반시계 ⟲' : '시계 ⟳'})`;
        else if (ev.item === 'pill') stTxt = '스틸칩 — 유효기간 지난 약: 50/50 도박!';
        else if (ev.item === 'saw') stTxt = '스틸칩 — 쇠톱: 다음 발사 ×2';
        else if (ev.item === 'drink') stTxt = '스틸칩 — 음료 캔: 탄 1발 배출';
        else if (ev.item === 'charge') stTxt = '스틸칩 — 구급함: HP +1';
      }
      showSubtitle(stTxt, 2400);
    } else if (ev.kind === 'heal') {
      showItemBanner(ev, st); flashItemSeats(ev);
      // v2.7 #33180/#33356: short soft charge + shared scoreboard / HUD seat slot pulse — camera stays on the table
      audio.healCharge();
      fxSeat(ev.actor, 'charge');
      showSubtitle(`${nm(ev.actor)} 구급함 — HP +1`, 1700);
    }
  }

  // Map original host order index → visual seat index (0 = me at bottom camera).
  function visualOrder(st) {
    const order = st.order || [];
    const meIdx = Math.max(0, order.indexOf(pid));
    return order.slice(meIdx).concat(order.slice(0, meIdx));
  }
  function seatVisualId(st, id) {
    const vo = visualOrder(st);
    const idx = vo.indexOf(id);
    return idx >= 0 ? id : 'dealer';
  }

  function sceneStateFrom(st) {
    const vo = visualOrder(st);
    const seats = vo.map((id) => ({ id, name: st.players[id] ? st.players[id].name : '?', alive: (st.hp[id] || 0) > 0 }));
    const itemsBySeat = {};
    const slotsBySeat = {};
    for (const id of vo) {
      itemsBySeat[id] = (st.items && st.items[id]) || zeroItems();
      slotsBySeat[id] = (st.slots && st.slots[id]) || new Array(8).fill(null);
    }
    const priv = Net.getPriv() || {};
    const ev = st.event;
    const aim = st.phase === 'anim' && ev && (ev.kind === 'live' || ev.kind === 'blank' || ev.kind === 'aim') ? (ev.target === pid ? 'self' : ev.target) : null;
    return {
      mode: 'multi',
      mySeat: 0,
      mySeatId: pid,
      activeSeatId: st.finished || st.phase === 'round' || st.phase === 'vote' ? null : st.turn,
      cuffedBySeat: (() => {
        const m = {};
        for (const id of vo) m[id] = !!(st.cuffSkip && st.cuffSkip[id]);
        return m;
      })(),
      seats,
      hpBySeat: st.hp || {},
      maxHpBySeat: st.maxHpBySeat || {},
      maxHp: st.maxHp,
      remaining: st.remaining,
      comp: st.comp,
      hideCounts: !!(st.hardcore || st.inverted || st.shellsUnknown), // v2.7 #33607/#33618 + v2.8 #34644: inverter / hardcore ammo-hidden for EVERY seat
      dir: st.dir === -1 ? -1 : 1, // v2.8 #34560: 리모트 turn direction arrow on the shared scoreboard
      loading: null,
      items: itemsBySeat[pid] || zeroItems(),
      itemsBySeat,
      slots: slotsBySeat[pid],
      slotsBySeat,
      round: st.phase === 'round' && st.nextRound ? st.nextRound : st.round || 1,
      pot: st.pot,
      peeked: priv.peek || null,
      turn: st.finished ? null : st.turn === pid ? 'player' : 'other',
      turnText: st.finished ? 'GAME OVER' : st.turn === pid ? 'YOUR TURN' : 'WAITING...',
      aim,
      interactive: !st.finished && st.phase === 'play' && st.turn === pid && !pending && aliveIds(st).includes(pid) && !stealMode && !mpCrateLocked(),
      crateBlock: mpCrateLocked(), // v3.2.1 (#37099): crate waiting / opening / dealing → items locked
      // v3.2.2 (#37210): same elevated crate-focus camera as solo while the supply crate rises / waits / opens (round 3–4P
      // table branch + square table branch both key off st.crateActive)
      crateActive: mpCrateLocked(),
    };
  }

  function playerName(st, id) {
    if (id === pid) return state.nickname;
    return st.players[id] ? st.players[id].name : '?';
  }

  // v3.3 📱 phone-only compact roster — 2~4P HP/탈락/SKIP 칩을 상단 한 줄에 고정 표시(3D 좌석 라벨 대체)
  function phoneRosterHTML(st) {
    if (!isPhoneUI()) return '';
    const vo = visualOrder(st);
    const ids = vo && vo.length ? vo : Object.keys(st.players || {});
    return `<div class="bs3d-seats phone-roster" id="mpPhoneRoster">${ids.map((id) => seatCardHTML(st, id)).join('')}</div>`;
  }

  function seatCardHTML(st, id) {
    const p = st.players[id] || { name: '?' };
    const hp = st.hp[id] || 0;
    const dead = hp <= 0;
    const isMe = id === pid;
    const isTurn = st.turn === id && !st.finished;
    const cuffed = !!(st.cuffSkip && st.cuffSkip[id]);
    const manySeat = isManyPlayers(st);
    const sawed = !!(st.sawed && st.sawed[id]);
    const items = (st.items && st.items[id]) || {};
    const cnt = totalItems(items);
    let pips = '';
    for (let i = 0; i < st.maxHp; i++) pips += `<i class="mp-pip ${i < hp ? 'on' : 'off'}"></i>`;
    const sfx = seatFx[id];
    const fxCls = sfx && Date.now() - sfx.t0 < 1350 ? (sfx.kind === 'heal' ? ' heal-flash' : sfx.kind === 'item' ? ' item-flash' : ' hit-flash') : '';
    return `<div class="bs3d-seat ${isMe ? 'me' : ''} ${isTurn ? 'active' : ''} ${dead ? 'dead' : ''}${fxCls}" data-seat="${esc(id)}">
      <span class="bs3d-seat-av ring-${p.titleId || 'rookie'}">${dead ? icon('close', 13) : esc(String(p.name || '?').slice(0, 1).toUpperCase())}</span>
      <div class="bs3d-seat-txt">
        <b>${esc(playerName(st, id))}${isMe ? ' <em class="lb-tag you">YOU</em>' : ''}${isTurn ? ' <em class="lb-tag host">TURN</em>' : ''}</b>
        <span class="mp-pips" data-seat="${esc(id)}">${pips}</span>
        <span class="mp-hpnum tabular">${hp}/${st.maxHp}</span>
      </div>
      <div class="bs3d-seat-tags">
        ${cuffed ? `<span class="bs-cuffbadge">${icon('jammer', 11)} SKIP</span>` : ''}
        ${sawed ? `<span class="bs-sawbadge">${icon('saw', 11)} ×2</span>` : ''}
        <span class="bs3d-seat-items">${icon('gift', 10)} ${cnt}</span>
      </div>
    </div>`;
  }

  function render() {
    if (!scope.alive) return;
    const room = Net.getRoom();
    const st = room && room.state;
    if (!st) {
      // v2.7 #33323: no more empty green '게임을 준비하는 중…' box — the dark basement progress loader covers this
      return;
    }
    // v3.1 #36028: victory outro BGM stays through the briefcase → result/vote modal; a new round/match returns to in-game BGM
    if (victoryBgmOn) {
      if (st.finished || st.phase === 'vote') victoryHoldSeen = true;
      else if (victoryHoldSeen && (st.phase === 'play' || st.phase === 'reloading')) {
        victoryBgmOn = false; victoryHoldSeen = false;
        try { audio.startIngameBgm(); } catch (_) {}
      }
    }
    ensureShell();
    const hud = root.querySelector('#mpBsHud');
    if (!hud) return;
    // v2.9 #34886: DOUBLE OR NOTHING vote → gentle 0.65× BGM hold (no hard stop), restore on resolve
    {
      const holdVote = !st.finished && st.phase === 'vote' && st.roundMode !== 'survival';
      if (holdVote && !bgmVoteHeld) { bgmVoteHeld = true; try { audio.duckHoldBgm(0.65, 0.25); } catch (_) {} }
      else if (!holdVote && bgmVoteHeld) { bgmVoteHeld = false; try { audio.restoreBgm(0.25); } catch (_) {} }
    }
    const iAmHost = Net.isHost() && !spectating;
    const vo = visualOrder(st);
    const myAlive = !spectating && aliveIds(st).includes(pid);
    const myTurn = !spectating && !st.finished && st.phase === 'play' && st.turn === pid && myAlive;
    const spCount = Object.keys((Net.getRoom() || {}).spectators || {}).length;
    const priv = Net.getPriv() || {};
    const myPeek = priv.peek || null;
    const myPred = priv.pred || null;
    const myItems = (st.items && st.items[pid]) || zeroItems();
    const opps = aliveIds(st).filter((id) => id !== pid);
    // v2.7 #33607/#33618: inverter used this magazine OR hardcore room → LIVE/BLANK counts masked as ??
    const hideCounts = !!(st.hardcore || st.inverted || st.shellsUnknown); // v2.8 #34644: inverter masks ?? for EVERY player until reload
    const revealLock = (st.phase === 'reloading') || (Number(st.revealUntil) > serverNow()) || mpCrateLocked(); // v3.2.1 (#37099): + crate waiting/opening
    const maskCnt = (t) => (hideCounts ? String(t).replace(/LIVE\s*\d+/g, 'LIVE ??').replace(/BLANK\s*\d+/g, 'BLANK ??').replace(/실탄\s*\d+발/g, '실탄 ??발').replace(/공탄\s*\d+발/g, '공탄 ??발').replace(/L\d+/g, 'L?').replace(/B\d+/g, 'B?') : String(t));
    const myTurnLocked = pending || !!optimistic;

    const displayRound = st.phase === 'round' && st.nextRound ? st.nextRound : (st.round || 1);
    const roundGlyph = ROMAN[Math.max(0, Math.min(2, displayRound - 1))];
    const myBlackout = !!(st.blackout && st.blackout[pid]);
    let hint;
    if (st.finished) hint = '게임 종료 — 최후의 생존자가 판돈을 가져갑니다.';
    else if (st.phase === 'round') hint = `ROUND ${roundGlyph} 준비 중…`;
    else if (st.phase === 'anim') hint = st.event && st.event.kind === 'aim'
      ? `${st.event.actor && st.players[st.event.actor] ? st.players[st.event.actor].name : '?'} 조준 중…`
      : st.event && st.event.kind === 'blank' ? '철컥 — 공탄!' : 'LIVE! 실탄 발사!';
    else if (myTurn) hint = revealLock ? '장전 중…' : myTurnLocked ? '처리 중…' : '샷건을 눌러 대상을 선택 — 생존자 누구든, 또는 자신을 쏠 수 있습니다.';
    else hint = `${st.turn && st.players[st.turn] ? st.players[st.turn].name : '?'}의 차례를 기다리는 중…`;

    const manyP = isManyPlayers(st);
    const itemsHTML = ITEM_KEYS.map((k) => {
      const it = ITEMS[k];
      // v2.8: 재머 (3D jammer) is named 재머 in every MP seat count; 리모트 only exists in 3–4P rooms
      const nmK = it.name;
      const icK = it.icon;
      const subK = k === 'cuffs' ? '살아 있는 상대 1명의 다음 턴 1회 스킵 (SKIP)' : it.short;
      if (k === 'remote' && !manyP) return '';
      const active = (k === 'magnifier' && !!myPeek) || (k === 'saw' && st.sawed && st.sawed[pid]) || (targeting && targeting.item === k) || selectedItem === k;
      const sentNow = optimistic && optimistic.action && optimistic.action.type === 'item' && optimistic.action.item === k;
      // #35540: all living opponents already SKIP-pending → disabled + visible `SKIP 대기` badge + reason title
      const skipBlocked = k === 'cuffs' && opps.length > 0 && !opps.some((id) => !(st.cuffSkip && st.cuffSkip[id]) && !(st.cuffCd && st.cuffCd[id]));
      const titleK = skipBlocked ? `${nmK} — SKIP 대기 · ${SKIP_BLOCK_MSG}` : `${nmK} · ${subK}`;
      return `<button type="button" class="bs-item ${active ? 'active' : ''}${sentNow ? ' sent' : ''}${skipBlocked ? ' skipwait' : ''}" data-act="mp-item" data-item="${k}" ${itemDisabledFor(st, k) || optimistic || revealLock ? 'disabled' : ''} aria-label="${nmK}" title="${titleK}">
        <span class="bi-ic">${icon(icK, 17)}</span><span class="bi-name">${nmK}</span>${skipBlocked ? '<span class="bi-wait en">SKIP 대기</span>' : ''}<span class="bi-count tabular">×${myItems[k]}</span>
      </button>`;
    }).join('');

    let offerHTML = '';
    { // v2.8 #34292: full 8-slot tray → incoming item offer (swap 1 of 8 slots · or skip · 15 s auto-skip)
      const of = st.offers && st.offers[pid];
      if (of && !st.finished && !spectating && st.phase !== 'vote') {
        const inc = ITEMS[of.key] || { name: '?', icon: 'gift', short: '' };
        const secs = Math.max(0, Math.ceil(((Number(of.deadline) || 0) - serverNow()) / 1000));
        const slotBtns = (st.slots && st.slots[pid] ? st.slots[pid] : new Array(8).fill(null)).map((k, i) => {
          const it = k ? ITEMS[k] : null;
          return `<button type="button" class="bs-offer-slot ${k ? '' : 'empty'}" data-act="mp-offer-slot" data-slot="${i}" ${optimistic ? 'disabled' : ''}>
            <small class="en">SLOT ${i + 1}</small><span class="bos-ic">${icon(it ? it.icon : 'close', 18)}</span><b>${esc(it ? it.name : '빈 칸')}</b>
          </button>`;
        }).join('');
        offerHTML = `<div class="bs-offer-back"><div class="bs-offer-card">
          <div class="bos-kicker en">SUPPLY CRATE · 8/8 SLOTS FULL · <span class="tabular">${secs}s</span></div>
          <div class="bos-incoming"><span class="bos-inc-ic">${icon(inc.icon, 26)}</span><div><b>${esc(inc.name)}</b><small>${esc(inc.short)}</small></div><em class="en">NEW</em></div>
          <p class="bos-desc">8칸이 모두 찼다 — 교체할 칸 1개를 고르거나 <b>안 받기</b>로 넘긴다.</p>
          <div class="bs-offer-grid">${slotBtns}</div>
          <div class="bos-actions"><button type="button" class="btn btn-ghost btn-lg" data-act="mp-offer-skip" ${optimistic ? 'disabled' : ''}>안 받기</button></div>
        </div></div>`;
      }
    }
    let overlayHTML = '';
    if (st.finished) {
      const won = !spectating && st.winnerId === pid;
      const wName = st.players[st.winnerId] ? st.players[st.winnerId].name : '?';
      overlayHTML = `<div class="over-back"><div class="over-card ${won ? 'win' : 'lose'}">
        <div class="over-kicker en">MULTI · ${st.order.length}P SURVIVAL OVER</div>
        <h2 class="over-title en bs-mono-result">${won ? 'SURVIVED' : 'ELIMINATED'}</h2>
        <p class="over-sub">${won ? `최후의 생존자! 판돈 ${fmt(st.pot)} CHIPS 독식!` : `${esc(wName)} 최후의 생존 — 판돈 ${fmt(st.pot)} CHIPS`}</p>
        <div class="over-num bs-mono-result tabular ${won ? 'pos' : 'neg'}">${won ? '+' : ''}${signed(won ? st.pot - ante : -ante)} CHIPS</div>
        <div class="over-btns">
          ${spectating ? `<button type="button" class="btn btn-ghost btn-lg" data-act="mp-leave">${icon('logout', 14)} 관전 나가기</button>` : iAmHost ? `<button type="button" class="btn btn-gold btn-lg" data-act="mp-again">${icon('bolt', 15)} 재대결</button><button type="button" class="btn btn-ghost" data-act="mp-to-lobby">방으로 돌아가기</button>` : `<button type="button" class="btn btn-ghost btn-lg" data-act="mp-leave">${icon('logout', 14)} 방 나가기</button>`}
        </div>
        ${!iAmHost && !spectating ? '<p class="mp-waitnote">방장이 [재대결]을 누르면 새 게임이 시작됩니다.</p>' : ''}
      </div></div>`;
    } else if (st.phase === 'vote' && st.vote) {
      const myVote = st.vote[pid];
      const wP = st.players[st.winnerId] || {};
      const surv = st.roundMode === 'survival';
      const nextPot = (st.pot || 0) * 2;
      const votedCount = Object.keys(st.vote).length;
      const secs = Math.max(0, Math.ceil(((st.voteDeadline || 0) - Date.now()) / 1000));
      const rows = st.order.map((id) => {
        const p = st.players[id] || {};
        const v = st.vote[id];
        return `<div class="mp-vote-row ${v ? 'done' : ''}">
          <b>${esc(id === pid ? (spectating ? p.name || '?' : '나') : p.name || '?')}</b>
          <span>${v === 'continue' ? (surv ? icon('check', 12) + ' 다음 판 수락' : icon('check', 12) + ' 계속 ×2') : v === 'stop' ? icon('close', 12) + (surv ? ' 로비로' : ' 그만 정산') : icon('timer', 12) + ' 투표 중...'}</span>
        </div>`;
      }).join('');
      overlayHTML = `<div class="over-back"><div class="over-card vote-card ${surv ? 'survival' : ''}">
        <div class="over-kicker en">${surv ? 'NEXT MATCH VOTE' : 'UNANIMOUS VOTE'} · ${votedCount}/${st.order.length} · ${secs}s</div>
        <h2 class="over-title en bs-mono-result">${surv ? '연속 빠른 대전 <small class="en">· 서바이벌 리매치</small>' : 'DOUBLE OR NOTHING <small class="en">· ×2 CONTINUE</small>'}</h2>
        <p class="over-sub"><b>${esc(wP.name || '?')}</b> 승리! ${surv ? '전원이 [다음 판 수락]을 누르면 즉시 다음 빠른 대전이 자동 시작됩니다. 1명이라도 거절하거나 이탈하면 로비 대기실로 돌아갑니다.' : `모두가 동의하면 판돈 <b class="tabular">${fmt(nextPot)} CHIPS</b>(×2)로 다음 판이 바로 시작됩니다. 단 한 명이라도 그만하기를 누르거나 시간이 지나면 지금 판돈 <b class="tabular">${fmt(st.pot)} CHIPS</b>로 정산합니다.`}</p>
        <div class="mp-vote-list">${rows}</div>
        ${spectating ? `<p class="mp-waitnote">관전 중 — 플레이어들의 선택을 지켜보는 중… <button type="button" class="btn btn-ghost btn-sm" data-act="mp-leave">${icon('logout', 12)} 관전 나가기</button></p>` : `<div class="over-btns mp-vote-btns">
          <button type="button" class="btn btn-crimson btn-lg" data-act="mp-vote" data-val="continue" ${myVote || pending ? 'disabled' : ''}>${icon('bolt', 15)} ${myVote === 'continue' ? (surv ? '수락 완료 · 대기 중' : '동의 완료 · 대기 중') : (surv ? '다음 판 수락' : '계속 (×2)')}</button>
          <button type="button" class="btn btn-ghost btn-lg" data-act="mp-vote" data-val="stop" ${myVote || pending ? 'disabled' : ''}>${icon('check', 15)} ${myVote === 'stop' ? (surv ? '거절 선택됨' : '정산 선택됨') : (surv ? '거절 · 로비로' : '그만 정산')}</button>
        </div>
        <p class="mp-waitnote">${myVote ? '다른 플레이어의 선택을 기다리는 중입니다...' : surv ? '전원 수락 시 즉시 다음 판 자동 시작 · 15초 안에 선택하지 않으면 로비로 돌아갑니다.' : '15초 안에 선택하지 않으면 자동으로 정산됩니다.'}</p>`}
      </div></div>`;
    }

    hud.classList.toggle('clean-mode', !!sceneReady);
    // v2.9 #34842: spectator prediction betting UI — only for spectators / eliminated players while ≥2 survivors remain
    let betHTML = '';
    {
      const aliveNow = aliveIds(st);
      const rKeyNow = specRoundKeyOf(st);
      const myBet = specBets[rKeyNow] || null;
      const iAmOut = spectating || !myAlive;
      const canOffer = iAmOut && !st.finished && (st.phase === 'play' || st.phase === 'anim') && aliveNow.length >= 2 && !myBet;
      if (iAmOut) {
        if (myBet) betHTML = specBetPillHTML(myBet);
        else if (canOffer) betHTML = specBetPanelHTML(st, aliveNow);
      }
    }
    hud.innerHTML = `
      <div class="bs3d-top">
        ${mpHeaderHTML('BUCKSHOT ROULETTE 3D', `벅샷 룰렛 3D · ${modeKr(st.roundMode)}${spectating ? ' · 관전 중' : ''}`, code, `${tierOfAnte(st.ante || ante) !== 'normal' ? `<span class="bs-tierbadge ${tierOfAnte(st.ante || ante)} mp-gbar-tier" title="VIP 고액 테이블 — 최후의 1인 승자 독식">${icon('crown', 12)} ${esc(TIER_LABEL[tierOfAnte(st.ante || ante)])}</span>` : ''}${spectating ? `<span class="mp-spec-badge en">${icon('eye', 12)} SPECTATOR · 관전자 ${spCount}명</span><button type="button" class="btn btn-ghost btn-sm mp-spec-leave" data-act="mp-leave">${icon('logout', 12)} 나가기</button>` : `<button type="button" class="btn btn-sm mp-exitq ${exitQueued ? 'queued' : ''}" data-act="mp-exit-queue" title="현재 판이 끝나면 정산 후 안전하게 퇴장">${icon('logout', 12)} ${exitQueued ? icon('timer', 12) + ' 나가기 예약됨' : '나가기 예약'}</button>`}`)}
        <div class="bs3d-meta mp-meta">
          <div class="bs-roundbar">
            ${tierOfAnte(st.ante || ante) !== 'normal' ? `<span class="bs-tierbadge ${tierOfAnte(st.ante || ante)}" title="VIP 고액 테이블 — 승자 독식 ×2.0">${icon('crown', 12)} ${esc(TIER_LABEL[tierOfAnte(st.ante || ante)])}</span>` : ''}
            <span class="bs-potbox">${icon('trophy', 13)} <small class="en">POT</small> <b class="tabular">${fmt(st.pot)}</b> <small>CHIPS</small></span>
            <span class="mp-dirpill ${st.dir === -1 ? 'rev' : ''}" title="진행 방향 — 리모트로 반전됩니다"><span class="en">${st.dir === -1 ? '⟲ 반시계' : '⟳ 시계'}</span><small>${st.dir === -1 ? 'REVERSED' : 'TURN DIR'}</small></span>
            <span class="bs-roundrule">${esc(hint)}</span>
          </div>
          <div class="bs3d-chamber">
            <div class="bs-nextwrap">
              <span class="bs-next-label en">NEXT CHAMBER · 다음 탄</span>
              <div class="bs-next ${myPeek === 'L' ? 'live' : myPeek === 'B' ? 'blank' : ''}${myPeek ? ' peek-glow' : ''}">
                <span class="capsule ${myPeek === 'L' ? 'live' : myPeek === 'B' ? 'blank' : 'unknown'}"><i></i>${myPeek ? '' : '<b>?</b>'}</span>
                <b class="bs-next-txt">${myPeek === 'L' ? 'LIVE · 실탄!' : myPeek === 'B' ? 'BLANK · 공포탄!' : hideCounts ? '? · 미확인' : `${icon('magnifier', 11)} 미확인 · 돋보기로 확인`}</b>
              </div>
              ${myPred ? `<span class="bs-pred">${icon('phone', 11)} ${myPred.idx === 0 ? '바로 다음 탄' : `앞으로 ${myPred.idx + 1}번째 탄`}… <b>${myPred.type === 'L' ? '실탄' : '공탄'}</b></span>` : ''}
            </div>
            <div class="bs-comp">이번 탄창 <b class="live">LIVE ${hideCounts ? '??' : st.comp.live}</b> · <b class="blank">BLANK ${hideCounts ? '??' : st.comp.blank}</b> · 남은 <b class="live">LIVE ${hideCounts ? '??' : st.remaining.live}</b> / <b class="blank">BLANK ${hideCounts ? '??' : st.remaining.blank}</b>${hideCounts ? ` <small class="bs-mask-note">(${st.hardcore ? '하드코어 — 탄약 비표시' : '반전기 — 다음 장전까지 비표시'})</small>` : ''}</div>
          </div>
        </div>
      </div>
      ${phoneRosterHTML(st)}

      ${spectating ? `<div class="bs3d-bottom mp-spec-log"><div class="bs-log">${(st.log || []).slice(0, 3).map((l, i) => `<span class="bs-logline ${i === 0 ? 'fresh' : ''}">${esc(l)}</span>`).join('')}</div></div>` : `<div class="bs3d-bottom">
        <div class="bs-items bs3d-items mp-items">${itemsHTML}</div>
        <div class="bs-log">${(st.log || []).slice(0, 2).map((l, i) => `<span class="bs-logline ${i === 0 ? 'fresh' : ''}">${esc(hideCounts ? maskCnt(l) : l)}</span>`).join('')}</div>
      </div>`}
      ${offerHTML}${betHTML}${overlayHTML}`;
    // v2.9.1 #35069: spectator bet panel publishes its height → the LIVE/BLANK subtitle lifts clear above it
    try {
      const bsEl = root.querySelector('.mp-bs');
      const sb = root.querySelector('.specbet-box, .specbet-pill');
      if (bsEl) {
        bsEl.classList.toggle('has-specbet', !!sb);
        if (sb) bsEl.style.setProperty('--specbet-h', Math.round(sb.getBoundingClientRect().height) + 'px');
      }
    } catch (_) {}

    if (aimSelect && (!myTurn || st.finished)) {
      aimSelect = false;
      if (sceneReady && scene) {
        scene.setAimSelect(false);
        scene.setAim(null);
      }
    }
    // selection states are dropped whenever it's no longer my playable turn
    if (selectedItem && (!myTurn || itemDisabledFor(st, selectedItem))) {
      selectedItem = null;
      if (sceneReady && scene) { try { scene.setSelectedItem(null); } catch (_) {} }
    }
    if (stealMode && (!myTurn || !stealMode.targets.length)) {
      stealMode = null;
      if (sceneReady && scene) { try { scene.setStealPick(false); } catch (_) {} }
    }
    if (targeting && (!myTurn || !aliveIds(st).includes(targeting.targets[0]))) targeting = null;

    // v3.2 #36281/#36771: MY HP === 1 → heartbeat suspense right away; fast when every remaining opponent is also at 1 HP
    try {
      const aliveNow = aliveIds(st);
      const live = !st.finished && !['round', 'vote', 'finished'].includes(st.phase);
      const hbOn = live && aliveNow.includes(pid) && (st.hp[pid] || 0) === 1;
      const others = aliveNow.filter((id) => id !== pid);
      const hbFast = hbOn && others.length > 0 && others.every((id) => (st.hp[id] || 0) === 1);
      setHeartbeatTension(hbOn, { fast: hbFast });
    } catch (_) {}

    // sync 3D scene
    if (sceneReady && scene) {
      // v2.8 #34666: the cash-briefcase beat only lives during the round-win phase — drop it when the next phase starts
      if (scene.caseReveal && st.phase !== 'round') { bcTicking = false; try { scene.cancelBriefcase(); } catch (_) {} }
      scene.update(sceneStateFrom(st));
      // v2.7 #33381/#33574: exactly ONE reveal per real magazine (host bumps st.magNo on every reload).
      // No heuristic on shellsLeft → using an item can never trigger a spurious late reload animation.
      const magKey = `${st.gameNo}:${st.matchNo}:${st.round}:${Number(st.magNo) || 0}`;
      if (st.magNo && lastRevealMag !== magKey && (st.phase === 'play' || st.phase === 'anim') && !st.finished) {
        lastRevealMag = magKey;
        startReveal(st, magKey);
      }
    }
    renderSeatLabels(st);
    renderTurnCue(st);
    renderItemConfirm(st);
    renderChooser(st);
    // v2.4 #30226: always-visible LIVE / BLANK counts + round + private peek result (clean-mode safe)
    const stEl = root.querySelector('#mp3dStatus');
    if (stEl) {
      const peekHtml = myPeek ? `<span class="st-pill st-peek ${myPeek === 'L' ? 'live' : 'blank'}">${icon('magnifier', 11)} ${myPeek === 'L' ? 'LIVE 실탄' : 'BLANK 공탄'}</span>` : '';
      const boHtml = myBlackout ? `<span class="st-pill" style="color:#ff8a8e;border-color:rgba(255,110,110,.55)">${icon('shield', 11)} OFFLINE</span>` : '';
      const html = `<span class="st-pill"><span class="st-round">ROUND ${roundGlyph}</span> <span class="st-live">LIVE ${hideCounts ? '??' : st.remaining.live}</span> <span class="st-blank">BLANK ${hideCounts ? '??' : st.remaining.blank}</span></span>${peekHtml}${boHtml}${hideCounts ? `<span class="st-pill st-comp">${st.hardcore ? 'HARDCORE · 탄약 비표시' : 'INVERTED · 탄 ?'}</span>` : ''}`;
      if (stEl.dataset.sig !== html) { stEl.dataset.sig = html; stEl.innerHTML = html; }
    }
    if (chatWidget && room) chatWidget.update(room);
    renderAimLabels();
    playEvent(st);
    // initial round banner (ROUND I / II / ☠) exactly once per round via the CRT scoreboard
    if (sceneReady && scene && scene.showRoundBanner && (st.phase === 'play' || st.phase === 'round')) {
      const rk = `${st.gameNo}:${st.matchNo}:${st.round}:${st.phase === 'round' ? st.nextRound : 'p'}`;
      const bRound = st.phase === 'round' ? (st.nextRound || st.round) : st.round;
      if (st.phase === 'round' && lastRoundBannerKey !== rk) {
        lastRoundBannerKey = rk;
      } else if (st.phase === 'play' && lastRoundBannerKey !== rk) {
        lastRoundBannerKey = rk;
        const hp = Number(st.maxHp) || 2;
        scene.showRoundBanner(bRound === 1 ? 'ROUND I' : bRound === 2 ? 'ROUND II' : 'ROUND III', hp, 1900);
      }
    }
    lastRenderedPhase = st.phase;
  }

  // ================= ACTIONS =================

  function tryUseItem(key) {
    const room = Net.getRoom();
    const st = room && room.state;
    if (!st || itemDisabledFor(st, key)) return;
    if (key === 'steal') { enterStealPick(); return; }
    const opps = aliveIds(st).filter((id) => id !== pid);
    if (key === 'cuffs') {
      // #35540: only opponents NOT already waiting on a SKIP can be jammed
      const valid = opps.filter((id) => !(st.cuffSkip && st.cuffSkip[id]) && !(st.cuffCd && st.cuffCd[id]));
      if (!valid.length) {
        audio.error();
        toast(`${SKIP_BLOCK_MSG}.`, 'warn', 1900);
        return;
      }
      if (opps.length > 1) {
        // show every living opponent — the already-skipped seat is rendered disabled with a `SKIP 대기` badge
        targeting = { item: key, targets: opps };
        render();
        return;
      }
      targeting = null;
      send({ type: 'item', item: key, targetId: valid[0] });
      return;
    }
    targeting = null;
    send({ type: 'item', item: key });
  }

  // 3D table tap: two-step select (preview + [사용]) or, during 스틸칩 pick mode, steal the tapped opponent item
  function on3DItem(key, owner) {
    if (stealMode) { on3DStealPick(key, owner); return; }
    selectItem(key);
  }

  // v2.4 #30245: optimistic instant feedback (highlight + click SFX already fired) + fast RTDB poke
  function send(action) {
    // v2.7 #33334: instant optimistic feedback — the tapped button locks & shows '처리 중…' until the host
    // confirms via a new state rev (or the 2.6 s watchdog releases it).
    optimistic = { at: Date.now(), action };
    if (!Net.isHost()) pending = true;
    pendingAt = Date.now();
    submitLocal(action);
    if (Net.poke) { try { Net.poke(2200); } catch (_) {} }
    if (optimisticTimer) clearTimeout(optimisticTimer);
    optimisticTimer = setTimeout(() => {
      if (optimistic && Date.now() - optimistic.at >= 2500) {
        optimistic = null; pending = false;
        if (scope.alive) render();
      }
    }, 2600);
    render();
  }

  // v3.0 #35521 (ADMIN ONLY user log metadata — never exposed in public notes)
  const mpMatchStart = {};
  function mpAdminMeta(st, result, reason, extra = {}) {
    const a = Number(st.ante) || ante;
    const tier = a >= 200000 ? 'HIGH ROLLER 200K' : a >= 50000 ? 'VIP 50K' : '일반';
    const mode = st.roundMode === 'quick' ? '멀티 1R' : st.roundMode === 'survival' ? '멀티 연속' : '멀티 3R';
    const totalR = st.roundMode === 'quick' ? 1 : 3;
    const mn = Number(st.matchNo) || 0;
    const round = `${Math.max(1, Math.min(totalR, Number(st.round) || 1))}/${totalR}${mn > 0 ? ` · SET ${mn + 1}` : ''}`;
    const key = `${code}:${st.gameNo}:${mn}`;
    const started = mpMatchStart[key] || Date.now();
    return Object.assign({
      tier,
      diff: st.hardcore ? '하드코어' : '표준',
      mode,
      round,
      result,
      reason,
      duration: Math.max(0, Math.round((Date.now() - started) / 1000)),
      players: (st.order || []).length,
    }, extra);
  }

  function settleFinished(st) {
    settleOnce(`${code}.buckshot.${st.gameNo}`, () => {
      const won = st.winnerId === pid;
      if (won) {
        state.payout(st.pot);
        state.recordRound({ game: 'buckshot', net: st.pot - ante, note: `멀티 ${st.order.length}인 서바이벌 최후의 생존자! +${fmt(st.pot - ante)}`, win: true, meta: mpAdminMeta(st, '승리', `멀티 ${st.order.length}인 최후의 생존자`) });
        recordMissionEvent(state, 'win', { mode: 'multi', ante: st.ante || ante, payout: st.pot, players: st.order.length, streak: state.streak });
        // v2.4 #31001: cold / grounded victory — no falling confetti or coin sparkles
        audio.cashout();
      } else {
        state.recordRound({ game: 'buckshot', net: -ante, note: `멀티 ${st.order.length}인 서바이벌 탈락`, win: false, meta: mpAdminMeta(st, '패배', `멀티 ${st.order.length}인 중도 탙락`) });
        audio.lose();
      }
    });
  }

  function onRoom(room) {
    if (!scope.alive) return;
    if (!room) {
      toast('방이 닫혔어요.', 'warn');
      ctx.go('#/lobby');
      return;
    }
    if (room.status !== 'playing') {
      if (exitQueued && !exitLeaving) { forceExitToLobby('나가기 예약 — 판 종료 후 퇴장 완료.'); return; }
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
    // v2.4: chat lives on its own room path (rooms/{code}/chat) → update the widget without re-rendering the game
    if (chatWidget) chatWidget.update(room);
    const st = room.state;
    const priv = Net.getPriv();
    const sig = JSON.stringify(st || null) + '|' + JSON.stringify(priv || null);
    if (sig === lastSig) return;
    lastSig = sig;
    pending = false;
    optimistic = null;
    if (optimisticTimer) { clearTimeout(optimisticTimer); optimisticTimer = null; }
    lastStateAt = Date.now();
    if (st && Number(st.rev) !== lastStateRev) lastStateRev = Number(st.rev) || 0;
    // v2.7 #33356/#33585: seat HP delta → shared scoreboard + HUD seat flash (heal green / hit red)
    if (st && st.hp) {
      for (const id of Object.keys(st.hp)) {
        const cur = Number(st.hp[id]) || 0;
        if (lastSeatHp[id] !== undefined && cur !== lastSeatHp[id]) {
          seatFx[id] = { kind: cur > lastSeatHp[id] ? 'heal' : 'hit', t0: Date.now() };
        }
        lastSeatHp[id] = cur;
      }
      if (Object.keys(seatFx).length) {
        if (seatFxTimer) clearTimeout(seatFxTimer);
        seatFxTimer = setTimeout(() => { seatFx = {}; if (scope.alive) render(); }, 1350);
      }
    }
    if (st) {
      settleSpecBets(st); // v2.9 #34842: 정산 완료·라운드 종료 → 내 관전 배팅 정산 (별도 노드, 본 게임과 무간섭)
      if (!loaderGone && !sceneReady) setLoader(Math.max(18, 18), '테이블 준비 중…', 1);
      if (!spectating) ensureAnte(code, st.gameNo, st.ante || ante);
      if (!spectating && st.finished) settleFinished(st);
      if (!spectating && st.roundMode === 'survival' && st.phase === 'vote' && st.winnerId) {
        // 연속 빠른 대전: 매 판 종료 시 우승자 정산 (한 판 1회)
        settleOnce(`${code}.surv.${st.matchNo}.${st.winnerId}`, () => {
          if (st.winnerId === pid) {
            state.payout(st.pot);
            state.recordRound({ game: 'buckshot', net: st.pot - ante, note: `연속 빠른 대전 ${st.matchNo + 1}판 우승! +${fmt(st.pot - ante)}`, win: true, meta: mpAdminMeta(st, '승리', `연속 빠른 대전 ${st.matchNo + 1}판 우승`) });
            recordMissionEvent(state, 'win', { mode: 'multi', ante: st.ante || ante, payout: st.pot, players: st.order.length, streak: state.streak });
            audio.cashout();
          }
        });
      }
      // v2.5 EXIT QUEUE: leave safely right after this match resolves (never mid-round)
      if (exitQueued && !exitLeaving) {
        if (st.finished) setTimeout(() => forceExitToLobby('나가기 예약 — 판 종료·정산 완료 후 퇴장합니다.'), 1500);
        else if (st.roundMode === 'survival' && st.phase === 'vote') setTimeout(() => forceExitToLobby('나가기 예약 — 이번 판 정산 완료 후 퇴장합니다.'), 900);
      }
      if (Net.isHost() && st.gameNo) {
        const gk = `bc.mp.gstart.${code}.${st.gameNo}`;
        try {
          if (!sessionStorage.getItem(gk)) {
            sessionStorage.setItem(gk, '1');
            logEvent('game_start', `멀티 ${(st.order || []).length}인 벅샷 룰렛 · 판돈 ${st.ante || ante} CHIPS`);
          }
        } catch (_) {}
      }
      if (st && !st.finished && st.phase === 'play') {
        const mk = `${code}:${st.gameNo}:${Number(st.matchNo) || 0}`;
        if (!mpMatchStart[mk]) mpMatchStart[mk] = Date.now();
      }
      const dk = `${st.gameNo}:${st.matchNo}:${st.round}`;
      if (dk !== lastDrawnKey) { lastDrawnKey = dk; drawnItemsRef = {}; drawnSlotsRef = {}; }
    }
    // v2.4 #30208 MAGNIFIER FIX: private peek is shown ONLY to the actor — 3D shell close-up + unmistakable subtitle
    const peekSig = priv && priv.peek ? `${priv.seq || 0}:${priv.peek}` : '';
    if (priv && priv.peek && peekSig !== lastPrivPeek) {
      audio.peek();
      try { if (scene && scene.peekShell) scene.peekShell(priv.peek); } catch (_) {}
      showSubtitle(priv.peek === 'L' ? '돋보기 — 현재 탄은… 실탄이다.' : '돋보기 — 현재 탄은… 공탄이다.', 3000);
    }
    lastPrivPeek = peekSig;
    // v2.4 #31045: private phone prediction → unmistakable "relative to right now" subtitle
    const predKey = priv && priv.pred ? `${priv.seq || ''}:${priv.pred.idx}:${priv.pred.type}:${priv.pred.len || ''}` : '';
    if (predKey && predKey !== lastPredShown) {
      lastPredShown = predKey;
      if (priv.pred) {
        showSubtitle(phonePhrase(priv.pred.idx, priv.pred.type, 1), 4200); // v2.7 #34071: never show remaining counts
      }
    } else if (!predKey) lastPredShown = '';
    // v2.7 #33263: reaction emote pops over seats when a new emote chat message arrives
    try {
      const chatMsgs = (room.chat && typeof room.chat === 'object') ? Object.values(room.chat) : [];
      for (const m of chatMsgs) {
        if (!m || !m.id || seenEmotes[m.id]) continue;
        seenEmotes[m.id] = 1;
        const em = parseEmote(m.text);
        if (em) showEmotePop(em.pack, em.emo, m.name || '?', m.pid || null, st);
      }
    } catch (_) {}
    render();
  }

  // ================= EVENTS =================

  scope.on(root, 'click', (e) => {
    audio.unlock();
    // v2.8 #34666/#34875: during the round-win briefcase beat, any tap on the closed case opens it at once
    try {
      if (scene && scene.caseReveal && !scene.caseReveal.opened && !e.target.closest('[data-act], button, a, input')) {
        scene.openBriefcase();
        try { audio.caseOpen(); } catch (_) {}
      }
    } catch (_) {}
    const el = e.target.closest('[data-act]');
    if (!el || el.disabled) return;
    const act = el.getAttribute('data-act');
    // v3.1 #36147: any post-win transition button fades the victory outro BGM out (~0.6 s) and fully stops it
    if (victoryBgmOn && (act === 'mp-vote' || act === 'mp-again' || act === 'mp-to-lobby' || act === 'mp-leave')) {
      try { audio.stopVictoryBgm(0.6); } catch (_) {}
      if (act === 'mp-to-lobby' || act === 'mp-leave') { victoryBgmOn = false; victoryHoldSeen = false; }
    }
    const room = Net.getRoom();
    const st = room && room.state;

    if (act === 'mp-help') {
      audio.click();
      ctx.openRules('buckshot');
      return;
    }
    if (act === 'mp-leave') {
      audio.click();
      leaveMp(ctx, '벅샷 룰렛 3D');
      return;
    }
    if (act === 'mp-exit-queue') {
      audio.click();
      exitQueued = !exitQueued;
      try { sessionStorage.setItem(`bluffclub.exitq.${code}`, exitQueued ? '1' : '0'); } catch (_) {}
      toast(exitQueued ? '나가기 예약 — 현재 판이 끝나고 정산되면 자동으로 퇴장합니다.' : '나가기 예약 취소 — 계속 함께합니다.', exitQueued ? 'gold' : '', 2200);
      render();
      return;
    }
    if (!st) return;

    if (act === 'specbet-stake') {
      audio.click();
      specStake = Number(el.getAttribute('data-v')) || 1000;
      render();
      return;
    }
    if (act === 'specbet-pick') {
      if (specPending) return;
      audio.click();
      placeSpecBet(st, el.getAttribute('data-target'));
      return;
    }
    if (act === 'mp-target-cancel') {
      audio.click();
      targeting = null;
      render();
      return;
    }
    if (act === 'mp-aim-cancel') {
      audio.click();
      exitAimSelect();
      return;
    }
    if (act === 'mp-vote') {
      const val = el.getAttribute('data-val') === 'stop' ? 'stop' : 'continue';
      audio.cashout();
      pending = true;
      submitLocal({ type: 'vote', value: val });
      render();
      return;
    }
    if (act === 'mp-offer-slot' || act === 'mp-offer-skip') {
      // v2.8 #34292: full 8-slot tray item offer — swap chosen slot (0–7) or skip
      const of = st.offers && st.offers[pid];
      if (!of || optimistic) return;
      audio.click();
      const slot = act === 'mp-offer-skip' ? -1 : Number(el.getAttribute('data-slot'));
      send({ type: 'offer', slot, seq: of.seq });
      return;
    }
    if (act === 'mp-item-target') {
      const item = el.getAttribute('data-item');
      const targetId = el.getAttribute('data-target');
      // #35540: tapping an already SKIP-pending seat explains the block instead of sending the action
      if (item === 'cuffs' && st && ((st.cuffSkip && st.cuffSkip[targetId]) || (st.cuffCd && st.cuffCd[targetId]))) {
        audio.error();
        toast(`${SKIP_BLOCK_MSG}.`, 'warn', 1900);
        return;
      }
      audio.click();
      targeting = null;
      send({ type: 'item', item, targetId });
      return;
    }
    if (stRevealLocked(Net.getRoom() && Net.getRoom().state) && (act === 'mp-item' || act === 'mp-item-target' || act === 'mp-item-use' || act === 'mp-shoot')) { audio.error(); return; }
    if (act === 'mp-item') {
      selectItem(el.getAttribute('data-item'));
      return;
    }
    if (act === 'mp-item-use') {
      activateSelected();
      return;
    }
    if (act === 'mp-item-cancel') {
      audio.click();
      if (stealMode) cancelSteal();
      else clearSelected();
      renderItemConfirm(st);
      renderTurnCue(st);
      return;
    }
    if (act === 'mp-shoot') {
      if (!aimSelect || performance.now() - aimOpenedAt < 280) return;
      const t = el.getAttribute('data-target');
      audio.click();
      if (sceneReady && scene) scene.setAim(t === 'self' ? 'self' : t);
      send(t === 'self' ? { type: 'shoot', target: 'self' } : { type: 'shoot', target: 'opp', targetId: t });
      return;
    }
    if (act === 'mp-again') {
      if (!Net.isHost()) return;
      audio.click();
      targeting = null;
      send({ type: 'restart' });
      return;
    }
    if (act === 'mp-to-lobby') {
      if (!Net.isHost()) return;
      audio.click();
      send({ type: 'toLobby' });
    }
  });

  // Hovering target buttons pans the 3D camera/gun toward that seat for anticipation.
  scope.on(root, 'pointerover', (e) => {
    const btn = e.target.closest('[data-hover-seat]');
    if (!btn || !sceneReady || !scene) return;
    const id = btn.getAttribute('data-hover-seat');
    scene.setAim(id === 'self' ? 'self' : id);
  });
  scope.on(root, 'pointerout', (e) => {
    const btn = e.target.closest('[data-hover-seat]');
    if (!btn || !sceneReady || !scene) return;
    const st = (Net.getRoom() || {}).state;
    if (st && st.phase === 'anim') return;
    scene.setAim(null);
  });

  scope.on(root, 'click', (e) => {
    const aimBtn = e.target.closest('[data-aim-target]');
    if (!aimBtn) return;
    // v2.4 #31983: never let the synthetic click of the tap that OPENED aim-select fire a shot by itself
    if (!aimSelect) return;
    if (performance.now() - aimOpenedAt < 280) return;
    audio.unlock();
    const t = aimBtn.getAttribute('data-aim-target');
    audio.click();
    exitAimSelect();
    if (t === 'self') send({ type: 'shoot', target: 'self' });
    else if (t && t !== 'cancel') {
      if (sceneReady && scene) scene.setAim(t);
      send({ type: 'shoot', target: 'opp', targetId: t });
    }
  });
  scope.on(window, 'resize', () => {
    if (aimSelect) renderAimLabels();
  });

  const unsub = Net.subscribe(onRoom);
  scope.add(unsub);
  onRoom(Net.getRoom());
  if (!Net.getRoom()) ctx.go('#/lobby');

  // v2.7 #33334: stuck-turn watchdog — never leave a player frozen on a lost action / dead host turn.
  setLoader(14, '테이블 준비 중…', 1);
  try { preloadSceneForMode('multi'); } catch (_) {}
  const wd1 = setInterval(() => {
    if (!scope.alive) return;
    // 1) lost action → release the optimistic lock and re-poke the room
    if ((pending || optimistic) && Date.now() - pendingAt > 2600) {
      pending = false; optimistic = null;
      if (Net.poke) { try { Net.poke(900); } catch (_) {} }
      try { render(); } catch (_) {}
    }
  }, 600);
  scope.add(() => clearInterval(wd1));
  const wd2 = setInterval(() => {
    if (!scope.alive || !Net.isHost() || !host.on || !host.current) return;
    // 2) host animation phase stuck (a stale timer) → roll the turn forward cleanly
    if ((host.phase === 'anim' || host.phase === 'play') && Date.now() - lastStateAt > 14000) {
      const alive = livingIds();
      if (alive.length <= 1) { hostEndRound(alive[0] || host.turn || host.order[0]); return; }
      if (!host.turn || !living(host.turn)) host.turn = alive[0];
      host.phase = 'play';
      host.botToken += 1;
      host.nextToken += 1;
      host.event = { seq: ++host.evSeq, kind: 'qa', text: '턴 복구' };
      lastStateAt = Date.now();
      publish({ phase: 'play', turn: host.turn });
      maybeBot();
    }
  }, 1800);
  scope.add(() => clearInterval(wd2));

  // QA-only deterministic host state hook (used by Playwright E2E; not shown in UI)
  function qaHost(patch) {
    if (!Net.isHost() || !host.on || !host.current) return false;
    patch = patch || {};
    if (patch.startRound) {
      hostStartRound(clampInt(patch.startRound, 1, totalRounds()), {});
      return true;
    }
    if (patch.endRound) {
      hostEndRound(patch.winner || pid);
      return true;
    }
    if (Array.isArray(patch.shells)) {
      host.shells = patch.shells.slice();
      const l = host.shells.filter((x) => x === 'L').length;
      host.remaining = { live: l, blank: host.shells.length - l };
      host.comp = { live: l, blank: host.shells.length - l };
    }
    if (patch.hp) Object.assign(host.hp, patch.hp);
    if (patch.blackout) Object.assign(host.blackout, patch.blackout);
    if (patch.turn) host.turn = patch.turn;
    if (patch.cuffSkip) host.cuffSkip = Object.assign({}, patch.cuffSkip);
    if (patch.cuffCd) host.cuffCd = Object.assign({}, patch.cuffCd);
    if (patch.sawed) host.sawed = Object.assign({}, patch.sawed);
    if (patch.inverted !== undefined) host.inverted = !!patch.inverted;
    if (patch.round) host.round = clampInt(patch.round, 1, totalRounds());
    if (patch.maxHp) host.maxHp = patch.maxHp;
    if (patch.revealUntil !== undefined) host.revealUntil = patch.revealUntil;
    if (patch.hardcore !== undefined) host.hardcoreMode = !!patch.hardcore;
    if (patch.botsFrozen !== undefined) host.botsFrozen = !!patch.botsFrozen;
    if (patch.dir !== undefined) host.dir = patch.dir === -1 ? -1 : 1;
    if (patch.clearItems) { for (const id of host.order) { host.items[id] = zeroItems(); host.slots[id] = new Array(8).fill(null); } }
    if (Array.isArray(patch.giveMe)) {
      for (const key of patch.giveMe) {
        const it = host.items[pid];
        const slots = host.slots[pid];
        const empty = slots.indexOf(null);
        if (empty >= 0 && it && ITEM_KEYS.includes(key)) { slots[empty] = key; it[key] += 1; }
      }
    }
    // v2.6 QA: deterministic item grant for any seat (e.g. the guest uses a magnifier while the host watches)
    if (patch.giveTo && typeof patch.giveTo === 'object') {
      for (const id of Object.keys(patch.giveTo)) {
        const list = Array.isArray(patch.giveTo[id]) ? patch.giveTo[id] : [];
        for (const key of list) {
          const it = host.items[id];
          const slots = host.slots[id];
          if (!it || !slots) continue;
          const empty = slots.indexOf(null);
          if (empty >= 0 && ITEM_KEYS.includes(key)) { slots[empty] = key; it[key] += 1; }
        }
      }
    }
    host.phase = 'play';
    host.peeked = {};
    host.pred = {};
    // v2.9 QA: deterministic known-shell setup for the AI saw/blank regression tests
    if (patch.peeked && typeof patch.peeked === 'object') {
      for (const id of Object.keys(patch.peeked)) host.peeked[id] = patch.peeked[id];
    }
    for (const id of host.order) if (!host.players[id].isBot) privFor(id);
    host.event = { seq: ++host.evSeq, kind: 'qa', text: 'QA' };
    // QA: cancel any in-flight shot/aim continuation timers so the deterministic patch is not overwritten
    host.nextToken = (host.nextToken || 0) + 1;
    host.botToken = (host.botToken || 0) + 1;
    publish({ phase: 'play', turn: host.turn, round: host.round, maxHp: host.maxHp });
    if (host.turn && host.players[host.turn] && host.players[host.turn].isBot && !host.botsFrozen) maybeBot(90);
    return true;
  }

  return {
    name: 'buckshot-mp',
    destroy() {
      try { loaderEl.remove(); } catch (_) {}
      // v2.7.1 #34371: full cleanup of every multi-only DOM overlay on leaving the table (no stale banner/emote pop
      // or scoreboard leftovers when the next view is solo play).
      try { const bn = root.querySelector('#mpItemBanner'); if (bn) bn.remove(); } catch (_) {}
      try { document.querySelectorAll('.emote-pop').forEach((n) => n.remove()); } catch (_) {}
      try { document.querySelectorAll('#mpEmoteDock, #mpItemBanner, #mpLoaderV27').forEach((n) => n.remove()); } catch (_) {}
      if (mpEmotePicker) { try { mpEmotePicker.destroy(); } catch (_) {} mpEmotePicker = null; }
      if (seatFxTimer) clearTimeout(seatFxTimer);
      if (itemBannerTimer) clearTimeout(itemBannerTimer);
      if (optimisticTimer) clearTimeout(optimisticTimer);
      try { (bcRevealTimers || []).forEach((t) => clearTimeout(t)); bcRevealTimers = []; bcTicking = false; } catch (_) {}
      try { Object.keys(offerTimers || {}).forEach((k) => clearTimeout(offerTimers[k])); } catch (_) {}
      if (scene) {
        try {
          scene.dispose();
        } catch (_) {}
      }
      scene = null;
      sceneReady = false;
      try { stopHeartbeatTension(); } catch (_) {}
      if (tipTimer) clearTimeout(tipTimer);
      if (labelRaf) { try { cancelAnimationFrame(labelRaf); } catch (_) {} labelRaf = 0; }
      if (lastCrateTimer) clearTimeout(lastCrateTimer);
      if (chatWidget) { try { chatWidget.destroy(); } catch (_) {} chatWidget = null; }
      bgmVoteHeld = false;
      try {
        audio.stopVictoryBgm(0.6);
        audio.restoreBgm(0.15);
        audio.stopAmbience();
      } catch (_) {}
      scope.destroy();
    },
    debug() {
      const room = Net.getRoom();
      return {
        screen: 'buckshot-mp',
        pid,
        host: Net.isHost(),
        transport: Net.transport(),
        code,
        chips: state.chips,
        phase: room && room.state ? room.state.phase : null,
        state: room ? room.state : null,
        priv: Net.getPriv(),
        pending,
        targeting,
        selectedItem,
        stealMode: stealMode ? stealMode.targets : null,
        chat: Net.getChat ? Net.getChat() : [],
        round: room && room.state ? room.state.round : null,
        roundMode: room && room.state ? room.state.roundMode : null,
        spectating, exitQueued, exitLeaving,
        loadMs,
        fireAt: host.fireAt || 0,
        dir: room && room.state ? (room.state.dir || 1) : 1,
        offers: room && room.state ? (room.state.offers || {}) : {},
        shellsUnknown: !!(room && room.state && (room.state.shellsUnknown || room.state.inverted)),
        hardcore: !!(room && room.state && room.state.hardcore),
        inverted: !!(room && room.state && room.state.inverted),
        magNo: room && room.state ? room.state.magNo : 0,
        pool: itemPool(),
        specBets: JSON.parse(JSON.stringify(specBets || {})),
        specStake,
        specRoundKey: room && room.state ? specRoundKeyOf(room.state) : null,
        myHealBlocked: hostHealBlocked(pid),
        fireLog: scene && scene._fireLog ? scene._fireLog.slice(-6) : [],
        revealPlays: scene ? (scene._revealPlays || 0) : 0,
        revealLock: stRevealLocked(room && room.state),
        seatFx: Object.keys(seatFx || {}),
        scoreSeatFx: (scene && scene._seatFxMap) ? Object.keys(scene._seatFxMap) : [],
        optimistic: optimistic ? optimistic.action : null,
        targeting: targeting ? { item: targeting.item, targets: (targeting.targets || []).slice() } : null,
        itemMotion: scene && scene.qaItemMotion ? scene.qaItemMotion() : null,
        scene3d: scene ? { ready: sceneReady, fallback: sceneFallback, loaded: scene.loaded || [], errors: scene.errors || [] } : { fallback: sceneFallback, ready: false },
      };
    },
    // v2.9.1 QA-only (#35091): dry-run the multiplayer bot brain for a seat without executing
    qaBotPlan(botId) {
      if (!host.on || !host.current) return null;
      const id = botId || host.turn;
      return { front: botFrontKnown(id), hardcore: !!host.hardcoreMode, hasSaw: (host.items[id] && host.items[id].saw > 0) || !!host.sawed[id], plan: botAct(id, true) };
    },
    qaHost,
    // v2.7 QA-only action drivers (same optimistic/send pipeline as UI taps)
    qaSend(action) { try { send(action); return true; } catch (_) { return false; } },
    qaAim() { try { enterAimSelect(); return true; } catch (_) { return false; } },
    // v3.0 QA-only: 1st-person item motion rig + jammer target chooser probes
    qaItemMotion() { return scene && scene.qaItemMotion ? scene.qaItemMotion() : null; },
    qaPlayItem(key, opts) { if (!sceneReady || !scene) return null; return scene.playItemUse(key, opts || {}); },
    qaTryItem(key) { try { tryUseItem(key); return true; } catch (_) { return false; } },
    qaChooserHTML() { const el = root.querySelector('#mpBsChooser'); return el ? el.innerHTML : ''; },
  };
}
