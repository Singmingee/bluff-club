// BLUFF CLUB v2.0 — MULTI 2–4 PLAYER BUCKSHOT ROULETTE SURVIVAL (3D table)
// Host-authoritative: secret shell order & private peeks never leave the host.
// On your turn: shoot ANY living opponent OR yourself. Self + BLANK = extra turn.
// 수갑 / 스틸칩 also pick which living opponent to target. Last survivor takes the ENTIRE pot.

import { Net } from './net.js';
import { createScope, esc, fmt, signed, clamp, randInt } from '../core/util.js';
import { icon } from '../core/icons.js';
import { RULES, toast } from '../core/ui.js';
import { mpHeaderHTML, ensureAnte, settleOnce, leaveMp } from './common.js';
import { BuckshotScene } from '../game3d/scene.js';
import { disposeHomeStage } from '../game3d/home.js';

const ITEMS = {
  magnifier: { name: '돋보기', en: 'MAGNIFIER', icon: 'magnifier', short: '이번 탄 확인' },
  drink: { name: '음료 캔', en: 'DRINK CAN', icon: 'can', short: '이번 탄 배출' },
  cuffs: { name: '수갑', en: 'CUFFS', icon: 'cuffs', short: '대상 턴 1회 스킵' },
  saw: { name: '쇠톱', en: 'HANDSAW', icon: 'saw', short: '데미지 ×2' },
  charge: { name: '구급함', en: 'MEDKIT', icon: 'pulse', short: '+1 HP 회복' },
  invert: { name: '반전기', en: 'INVERTER', icon: 'swap', short: '이번 탄 실탄↔공탄' },
  phone: { name: '예언폰', en: 'ORACLE PHONE', icon: 'phone', short: '미래 탄 순서 예언' },
  steal: { name: '스틸칩', en: 'STEAL CHIP', icon: 'chip', short: '대상 도구 훔치기' },
};
const ITEM_KEYS = Object.keys(ITEMS);
const MAX_SLOTS = 8;
const MAX_HP = 3;
const MAX_PLAYERS = 4;

function zeroItems() {
  return { magnifier: 0, drink: 0, cuffs: 0, saw: 0, charge: 0, invert: 0, phone: 0, steal: 0 };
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
  try {
    audio.startIngameBgm();
    audio.startAmbience();
  } catch (_) {}

  // ================= HOST ENGINE =================

  const host = {
    on: false,
    hostPid: null,
    gameNo: 1,
    order: [],
    basePot: ante * 2,
    players: {},
    hp: {},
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
    lastLoadKey: '',
    lastSeq: {},
    nextToken: 0,
  };

  const living = (id) => !!host.players[id] && (host.hp[id] || 0) > 0;
  const livingIds = () => host.order.filter(living);

  function publish(extra = {}) {
    host.rev += 1;
    const st = Object.assign(
      {
        gameNo: host.gameNo,
        mode: 'multi',
        maxHp: MAX_HP,
        ante,
        pot: host.pot || host.basePot,
        phase: host.phase || 'play',
        matchNo: host.matchNo || 0,
        vote: host.vote ? Object.assign({}, host.vote) : null,
        voteDeadline: host.voteDeadline || 0,
        order: host.order.slice(),
        players: JSON.parse(JSON.stringify(host.players)),
        hp: Object.assign({}, host.hp),
        remaining: Object.assign({}, host.remaining),
        comp: Object.assign({}, host.comp),
        shellsLeft: host.shells.length,
        items: JSON.parse(JSON.stringify(host.items)),
        cuffSkip: Object.assign({}, host.cuffSkip),
        sawed: Object.assign({}, host.sawed),
        turn: host.turn,
        event: host.event || null,
        log: host.log.slice(0, 4),
        finished: !!host.finished,
        winnerId: host.winnerId || null,
        rev: host.rev,
      },
      extra
    );
    host.current = st;
    Net.hostSetState(st);
  }

  function hostNewShells() {
    host.remaining = { live: 0, blank: 0 };
    let live, blank, key, tries = 0;
    do {
      const total = 4 + randBelow(4); // 4..7
      live = 1 + randBelow(Math.max(1, Math.min(3, total - 2)));
      blank = total - live;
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

  function grantItems(id, n) {
    if (!host.items[id] || !living(id)) return;
    const it = host.items[id];
    for (let i = 0; i < n; i++) {
      if (totalItems(it) >= MAX_SLOTS) break;
      const pool = ITEM_KEYS;
      it[pool[randBelow(pool.length)]] += 1;
    }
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
    host.phase = 'play';
    host.pot = host.basePot;
    host.matchNo = 0;
    host.vote = null;
    host.voteDeadline = 0;
    host.finished = false;
    host.winnerId = null;
    host.hp = {};
    host.items = {};
    host.log = [];
    host.cuffSkip = {};
    host.sawed = {};
    host.event = null;
    host.peeked = {};
    host.pred = {};
    for (const id of host.order) {
      host.hp[id] = MAX_HP;
      host.items[id] = zeroItems();
    }
    hostNewShells();
    for (const id of host.order) grantItems(id, 2);
    host.turn = host.order[randBelow(host.order.length)];
    host.log.unshift(`탄창 장전: LIVE ${host.comp.live} · BLANK ${host.comp.blank}  ·  최후의 생존자가 ${fmt(host.basePot)} CHIPS 독식`);
    host.event = { seq: ++host.evSeq, kind: 'reload', text: `탄창 장전 — LIVE ${host.comp.live} / BLANK ${host.comp.blank}` };
    publish({ phase: 'play', turn: host.turn });
    maybeBot();
  }

  function privFor(id) {
    if (host.players[id] && host.players[id].isBot) return;
    Net.hostSetPrivate(id, { peek: host.peeked[id] || null, pred: host.pred[id] || null });
  }

  function clearPeeksAndShift() {
    for (const id of host.order) {
      host.peeked[id] = null;
      const pr = host.pred[id];
      if (pr) {
        pr.idx -= 1;
        if (pr.idx <= 0) host.pred[id] = null;
        else if (pr.idx === 1) {
          host.peeked[id] = pr.type;
          host.pred[id] = null;
        }
      }
      privFor(id);
    }
  }

  function pushEvent(ev, phase = 'play') {
    host.event = Object.assign({ seq: ++host.evSeq }, ev);
    if (ev.text) host.log.unshift(ev.text);
    publish({ phase, turn: host.turn });
  }

  function maybeReload(actorId) {
    if (host.shells.length > 0) return null;
    hostNewShells();
    for (const id of livingIds()) grantItems(id, 2);
    const ev = { seq: ++host.evSeq, kind: 'reload', text: `재장전 — LIVE ${host.comp.live} / BLANK ${host.comp.blank}` };
    host.event = ev;
    host.log.unshift(ev.text);
    return ev;
  }

  function nextTurnAfter(shooter, target, shell) {
    // Self + BLANK = extra turn; otherwise next living clockwise.
    if (target === shooter && shell === 'B' && living(shooter)) return shooter;
    let idx = host.order.indexOf(shooter);
    let ev = null;
    for (let k = 0; k < host.order.length * 2; k++) {
      idx = (idx + 1) % host.order.length;
      const id = host.order[idx];
      if (!living(id)) continue;
      if (host.cuffSkip[id]) {
        host.cuffSkip[id] = false;
        ev = { kind: 'skip', target: id, text: `수갑! ${host.players[id].name}의 턴을 건너뜁니다.` };
        host.log.unshift(ev.text);
        continue;
      }
      return id;
    }
    return shooter;
  }

  function maybeBot() {
    if (!host.turn || host.finished) return;
    const p = host.players[host.turn];
    if (!p || !p.isBot) return;
    const botId = host.turn;
    const token = ++host.botToken;
    scope.wait(780 + randInt(280)).then((ok) => {
      if (!ok || token !== host.botToken) return;
      if (host.finished || !host.current || host.current.phase !== 'play' || host.turn !== botId) return;
      botAct(botId);
    });
  }

  function botAct(botId) {
    if (!living(botId)) return;
    const it = host.items[botId];
    const opps = livingIds().filter((x) => x !== botId);
    if (!opps.length) return;
    const lowHpOpp = opps.slice().sort((a, b) => host.hp[a] - host.hp[b])[0];
    const peek = host.peeked[botId];
    const p = host.remaining.live / Math.max(1, host.remaining.live + host.remaining.blank);
    // heal when hurt
    if (it.charge > 0 && host.hp[botId] < MAX_HP) return act(botId, { type: 'item', item: 'charge' }, true);
    // peek if unknown
    if (!peek && it.magnifier > 0 && host.remaining.live > 0 && host.remaining.blank > 0) return act(botId, { type: 'item', item: 'magnifier' }, true);
    if (!host.pred[botId] && !peek && it.phone > 0 && host.shells.length > 1) return act(botId, { type: 'item', item: 'phone' }, true);
    if (host.remaining.live === 0) {
      if (it.drink > 0 && host.shells.length > 1) return act(botId, { type: 'item', item: 'drink' }, true);
      return act(botId, { type: 'shoot', target: 'self' }, true);
    }
    if (host.remaining.blank === 0) {
      if (it.saw > 0 && !host.sawed[botId]) return act(botId, { type: 'item', item: 'saw' }, true);
      if (it.cuffs > 0 && !host.cuffSkip[lowHpOpp]) return act(botId, { type: 'item', item: 'cuffs', targetId: lowHpOpp }, true);
      return act(botId, { type: 'shoot', target: 'opp', targetId: lowHpOpp }, true);
    }
    if (peek === 'B') {
      if (it.invert > 0 && host.hp[lowHpOpp] <= 2) return act(botId, { type: 'item', item: 'invert' }, true);
      return act(botId, { type: 'shoot', target: 'self' }, true);
    }
    if (peek === 'L') {
      if (it.saw > 0 && !host.sawed[botId]) return act(botId, { type: 'item', item: 'saw' }, true);
      if (it.cuffs > 0 && !host.cuffSkip[lowHpOpp]) return act(botId, { type: 'item', item: 'cuffs', targetId: lowHpOpp }, true);
      return act(botId, { type: 'shoot', target: 'opp', targetId: lowHpOpp }, true);
    }
    if (Math.random() < 0.18) return act(botId, { type: 'shoot', target: 'self' }, true); // occasional bold blank-gamble
    if (p >= 0.5) {
      if (it.steal > 0 && totalItems(host.items[lowHpOpp]) > 0 && Math.random() < 0.6) return act(botId, { type: 'item', item: 'steal', targetId: lowHpOpp }, true);
      return act(botId, { type: 'shoot', target: 'opp', targetId: lowHpOpp }, true);
    }
    return act(botId, { type: 'shoot', target: 'self' }, true);
  }

  function botScheduleNext() {
    if (host.turn && host.players[host.turn] && host.players[host.turn].isBot) maybeBot();
  }

  const act = (actorId, action, isBot = false) => hostHandleAction(actorId, action, isBot);

  function hostHandleAction(actorId, action, isBot = false) {
    if (!action || !host.current) return;
    const st = host.current;
    if (st.phase === 'vote' || host.phase === 'vote') {
      if (action.type === 'vote' && host.players[actorId] && !host.players[actorId].isBot) {
        host.vote[actorId] = action.value === 'stop' ? 'stop' : 'continue';
        const ids = host.order;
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
    if (st.phase !== 'play' || host.turn !== actorId) return;
    const p = host.players[actorId];
    if (!p || (!isBot && p.isBot)) return;
    if (!living(actorId)) return;
    const it = host.items[actorId];
    const opps = livingIds().filter((x) => x !== actorId);

    if (action.type === 'item') {
      const kind = action.item;
      if (!ITEM_KEYS.includes(kind) || !it || it[kind] <= 0) return;
      if (kind === 'magnifier') {
        if (host.peeked[actorId] || host.shells.length === 0) return;
        it.magnifier -= 1;
        host.peeked[actorId] = host.shells[0];
        privFor(actorId);
        pushEvent({ kind: 'item', item: 'magnifier', actor: actorId, text: `${p.name} 돋보기 사용` }, 'play');
        if (isBot) botScheduleNext();
      } else if (kind === 'drink') {
        if (host.shells.length === 0) return;
        it.drink -= 1;
        const ej = host.shells.shift();
        host.remaining[ej === 'L' ? 'live' : 'blank'] -= 1;
        clearPeeksAndShift();
        const reloadEv = maybeReload(actorId);
        pushEvent(reloadEv ? { kind: 'eject', actor: actorId, shell: ej, text: `${p.name} 음료 캔 — ${ej === 'L' ? 'LIVE' : 'BLANK'} 배출 · 재장전!` } : { kind: 'eject', actor: actorId, shell: ej, text: `${p.name} 음료 캔 — ${ej === 'L' ? 'LIVE' : 'BLANK'} 배출!` }, 'play');
        if (reloadEv) audioQueueReload();
        if (isBot) botScheduleNext();
      } else if (kind === 'cuffs') {
        const tid = opps.includes(action.targetId) ? action.targetId : opps[0];
        if (!tid || host.cuffSkip[tid]) return;
        it.cuffs -= 1;
        host.cuffSkip[tid] = true;
        pushEvent({ kind: 'cuff', actor: actorId, target: tid, text: `${p.name} 수갑 → ${host.players[tid].name} 턴 스킵!` }, 'play');
        if (isBot) botScheduleNext();
      } else if (kind === 'saw') {
        if (host.sawed[actorId]) return;
        it.saw -= 1;
        host.sawed[actorId] = true;
        pushEvent({ kind: 'saw', actor: actorId, text: `${p.name} 쇠톱 — 다음 발사 2× 피해!` }, 'play');
        if (isBot) botScheduleNext();
      } else if (kind === 'charge') {
        if (host.hp[actorId] >= MAX_HP) return;
        it.charge -= 1;
        host.hp[actorId] = Math.min(MAX_HP, host.hp[actorId] + 1);
        pushEvent({ kind: 'heal', actor: actorId, target: actorId, text: `${p.name} 구급함 — HP +1 (${host.hp[actorId]}/${MAX_HP})` }, 'play');
        if (isBot) botScheduleNext();
      } else if (kind === 'invert') {
        if (host.shells.length === 0) return;
        it.invert -= 1;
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
          if (host.pred[id] && host.pred[id].idx === 1) host.pred[id].type = host.pred[id].type === 'L' ? 'B' : 'L';
          privFor(id);
        }
        pushEvent({ kind: 'invert', actor: actorId, text: `${p.name} 반전기 — 이번 탄 ${neu === 'L' ? 'LIVE' : 'BLANK'}(으)로 반전!` }, 'play');
        if (isBot) botScheduleNext();
      } else if (kind === 'phone') {
        if (host.shells.length < 2) return;
        it.phone -= 1;
        const idx = 1 + randBelow(host.shells.length - 1);
        const type = host.shells[idx];
        host.pred[actorId] = { idx, type };
        privFor(actorId);
        pushEvent({ kind: 'phone', actor: actorId, text: `${p.name} 예언폰 — ${idx + 1}번째 탄 예언` }, 'play');
        if (isBot) botScheduleNext();
      } else if (kind === 'steal') {
        const tid = opps.includes(action.targetId) ? action.targetId : opps[0];
        if (!tid || !opps.length) return;
        const stolen = pickKey(host.items[tid]);
        if (!stolen) return;
        it.steal -= 1;
        host.items[tid][stolen] -= 1;
        // apply stolen item to the thief (cuffs applies to the victim)
        applyStolen(actorId, tid, stolen);
        pushEvent({ kind: 'steal', actor: actorId, target: tid, item: stolen, text: `${p.name} 스틸칩 → ${host.players[tid].name}의 ${ITEMS[stolen].name} 훔쳐 즉시 사용!` }, 'play');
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
      hostResolveShot(actorId, targetId);
    }
  }

  function applyStolen(actorId, victimId, key) {
    const it = host.items[actorId];
    const itv = host.items[victimId];
    if (key === 'magnifier') {
      if (!host.peeked[actorId] && host.shells.length) {
        host.peeked[actorId] = host.shells[0];
        privFor(actorId);
      }
    } else if (key === 'drink') {
      if (host.shells.length) {
        const ej = host.shells.shift();
        host.remaining[ej === 'L' ? 'live' : 'blank'] -= 1;
        clearPeeksAndShift();
        maybeReload(actorId);
      }
    } else if (key === 'cuffs') {
      if (!host.cuffSkip[victimId]) host.cuffSkip[victimId] = true;
    } else if (key === 'saw') {
      host.sawed[actorId] = true;
    } else if (key === 'charge') {
      host.hp[actorId] = Math.min(MAX_HP, host.hp[actorId] + 1);
    } else if (key === 'invert') {
      if (host.shells.length) {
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
          if (host.pred[id] && host.pred[id].idx === 1) host.pred[id].type = host.pred[id].type === 'L' ? 'B' : 'L';
          privFor(id);
        }
      }
    } else if (key === 'phone') {
      if (host.shells.length > 1) {
        const idx = 1 + randBelow(host.shells.length - 1);
        host.pred[actorId] = { idx, type: host.shells[idx] };
        privFor(actorId);
      }
    }
  }

  function audioQueueReload() {
    // reload event is emitted right before/after eject; sounds handled on view event
  }

  function hostEnterVote(winnerId) {
    host.phase = 'vote';
    host.finished = false;
    host.turn = null;
    host.winnerId = winnerId;
    host.vote = {};
    for (const id of host.order) {
      // bots are generous hosts: they auto-vote to keep the ×2 table going
      if (host.players[id] && host.players[id].isBot) host.vote[id] = 'continue';
    }
    host.voteDeadline = Date.now() + 15000;
    host.log.unshift(`${host.players[winnerId] ? host.players[winnerId].name : '?'} 승리! 전원 동의하면 ×2 계속 도전!`);
    publish({ phase: 'vote', finished: false, winnerId, vote: host.vote, voteDeadline: host.voteDeadline, matchNo: host.matchNo });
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
    const ids = host.order.slice();
    const anyStop = ids.some((id) => host.vote[id] === 'stop');
    const allYes = ids.every((id) => host.vote[id] === 'continue');
    if (allYes && !anyStop) {
      // unanimous consent → next ×2 pot match starts immediately
      host.matchNo = (host.matchNo || 0) + 1;
      host.pot = (host.pot || host.basePot) * 2;
      host.phase = 'play';
      host.finished = false;
      host.vote = null;
      host.voteDeadline = 0;
      host.event = null;
      host.peeked = {};
      host.pred = {};
      host.sawed = {};
      host.cuffSkip = {};
      for (const id of ids) {
        host.hp[id] = MAX_HP;
        host.items[id] = zeroItems();
        grantItems(id, 2);
      }
      hostNewShells();
      host.turn = host.winnerId && host.players[host.winnerId] ? host.winnerId : host.order[0];
      host.winnerId = null;
      host.event = { seq: ++host.evSeq, kind: 'reload', text: `전원 동의! ×2 계속 도전 — 새 판돈 ${fmt(host.pot)} CHIPS` };
      host.log.unshift(`모두 동의! ×2 계속 도전 — 판돈 ${fmt(host.pot)} CHIPS (SET ${host.matchNo + 1})`);
      publish({ phase: 'play', finished: false, winnerId: null, vote: null, voteDeadline: 0, matchNo: host.matchNo, turn: host.turn, event: host.event });
      maybeBot();
    } else {
      host.phase = 'finished';
      host.finished = true;
      host.vote = null;
      host.voteDeadline = 0;
      publish({ phase: 'finished', finished: true, winnerId: host.winnerId, vote: null, voteDeadline: 0, matchNo: host.matchNo, turn: null });
    }
  }

  function hostResolveShot(shooter, target) {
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
      target,
      shell,
      dmg,
      sawed,
      text: shell === 'L' ? `${shName} → ${tgName}: LIVE! ${dmg} 피해` : `${shName} → ${tgName}: BLANK! 철컥`,
    };
    host.event = ev;
    host.log.unshift(ev.text);
    publish({ phase: 'anim', event: ev, turn: host.turn });

    const token = ++host.nextToken;
    scope.wait(1180).then((ok) => {
      if (!ok || host.nextToken !== token || host.finished) return;
      if (host.hp[target] <= 0) {
        const alive = livingIds();
        if (alive.length <= 1) {
          hostEnterVote(alive[0] || shooter);
          return;
        }
      }
      let reloadEv = null;
      if (host.shells.length === 0) {
        reloadEv = maybeReload(shooter);
        if (reloadEv) {
          const rEv = reloadEv;
          let next = nextTurnAfter(shooter, target, shell);
          // include skip event text if next turn was skipped, but keep reload event visible
          host.event = Object.assign({}, rEv, { text: rEv.text + (next !== (target === shooter && shell === 'B' ? shooter : next) ? '' : '') });
          host.turn = next;
          publish({ phase: 'play', event: rEv, turn: next });
          maybeBot();
          return;
        }
      }
      let next = nextTurnAfter(shooter, target, shell);
      host.turn = next;
      // if a skip happened inside nextTurnAfter, its text is already in host.log; emit a skip event if no reload event.
      publish({ phase: 'play', event: host.event, turn: next });
      maybeBot();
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
      if (!host.players[id].isBot && !present[id] && living(id) && !host.finished) {
        host.hp[id] = 0;
        host.log.unshift(`플레이어 이탈 — ${host.players[id].name} 탈락`);
        changed = true;
      }
    }
    if (changed && !host.finished) {
      const alive = livingIds();
      if (alive.length <= 1) {
        if (alive[0]) hostEnterVote(alive[0]);
        else {
          host.phase = 'finished'; host.finished = true; host.winnerId = null; host.turn = null;
          publish({ phase: 'finished', finished: true, winnerId: null, turn: null });
        }
        return;
      } else if (!living(host.turn)) {
        let idx = host.order.indexOf(host.turn);
        for (let k = 0; k < host.order.length; k++) {
          idx = (idx + 1) % host.order.length;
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
        <div class="bs3d-tip" id="mpBsTip" aria-live="polite"></div>
        <div class="bs3d-aimlabels" id="mpBsAimLabels"></div>
        <div class="bs3d-subtitle" id="mpBsSubtitle"></div>
      </div>
      <div class="bs-hud" id="mpBsHud"></div>
    </section>`;
    const hostEl = root.querySelector('#mpBsCanvasHost');
    const stage = root.querySelector('#mpBsStage');
    try {
      const obj = new BuckshotScene(hostEl, { mode: 'multi', onItem: (key) => on3DItem(key), onHover: showTip, onShotgun: () => enterAimSelect(), onShellDrop: () => audio.shellDrop() });
      scene = obj;
      obj.initPromise
        .then(() => {
          if (!scope.alive || scene !== obj) return;
          sceneReady = true;
          render();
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

  function showSubtitle(text, ms = 1750) {
    const el = root.querySelector('#mpBsSubtitle');
    if (!el) return;
    el.textContent = text;
    el.classList.add('show');
    if (subTimer) clearTimeout(subTimer);
    subTimer = setTimeout(() => {
      const cur = root.querySelector('#mpBsSubtitle');
      if (cur) cur.classList.remove('show');
    }, ms);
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
    if (!st || st.finished || st.phase !== 'play' || st.turn !== pid || pending) return;
    aimSelect = true;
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

  function playEvent(st) {
    const ev = st.event;
    if (!ev || ev.seq === lastEvSeq) return;
    lastEvSeq = ev.seq;
    if (ev.kind === 'live') {
      audio.boom(ev.dmg >= 2);
      if (sceneReady) {
        scene.fire({ shell: 'L', target: ev.target === pid ? 'self' : seatVisualId(st, ev.target), sawed: ev.dmg >= 2 });
        scene.focusMonitor(1.2);
      }
      const dead = (st.hp[ev.target] || 0) <= 0;
      showSubtitle(dead ? '한 명 탈락이다...' : ev.target === pid ? '조심해...' : '이번엔 못 피해.', 1700);
      if (ev.target === pid) {
        const bo = root.querySelector('#mpBsBlackout');
        const hold = dead ? 1250 : 980;
        if (bo) {
          bo.classList.add('show');
          setTimeout(() => bo.classList.remove('show'), hold);
        }
        try {
          audio.cutForHit((hold + 80) / 1000);
        } catch (_) {}
      }
      fx.flash(ev.target === pid ? 'crimson-edge' : 'gold');
      fx.shake(ev.dmg >= 2 ? 'lg' : 'sm');
      fx.hitstop(90);
      const tgt = root.querySelector(`.bs3d-seat[data-seat="${ev.target}"]`) || root.querySelector('.bs3d-seat.active');
      if (tgt) {
        const c = fx.centerOf(tgt);
        fx.burst(c.x, c.y, { count: ev.dmg >= 2 ? 40 : 26, colors: ['#e5484d', '#ff7b7f', '#ffe1a1', '#ffffff'], speed: [2, ev.dmg >= 2 ? 11 : 8], gravity: 0.25 });
        fx.float(`-${ev.dmg}${ev.dmg >= 2 ? '!' : ''}`, c.x, c.y - 8, { color: '#ff7b7f', size: ev.dmg >= 2 ? 36 : 28 });
      }
    } else if (ev.kind === 'blank') {
      audio.dryFire();
      if (sceneReady) scene.fire({ shell: 'B', target: ev.target === pid ? 'self' : seatVisualId(st, ev.target), sawed: false });
      fx.flash('gold');
      if (ev.target === ev.shooter) {
        audio.matchPing();
        fx.float('EXTRA TURN!', fx.w / 2, fx.h * 0.58, { color: '#ffe1a1', size: 22 });
      }
    } else if (ev.kind === 'reload') {
      audio.shellReload();
      audio.shellRack();
    } else if (ev.kind === 'skip') {
      audio.skip();
      fx.shake('sm');
    } else if (ev.kind === 'cuff') audio.cuff();
    else if (ev.kind === 'saw') audio.saw();
    else if (ev.kind === 'eject') {
      audio.beer();
      audio.shellRack();
    } else if (ev.kind === 'item') audio.peek();
    else if (ev.kind === 'phone') audio.phone();
    else if (ev.kind === 'invert') audio.invert();
    else if (ev.kind === 'steal') audio.steal();
    else if (ev.kind === 'heal') {
      audio.medkit();
      if (ev.target === pid) fx.float('+1 HP', fx.w / 2, fx.h * 0.45, { color: '#8ff5c4', size: 28 });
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
    for (const id of vo) itemsBySeat[id] = (st.items && st.items[id]) || zeroItems();
    const priv = Net.getPriv() || {};
    const ev = st.event;
    const aim = st.phase === 'anim' && ev && (ev.kind === 'live' || ev.kind === 'blank') ? (ev.target === pid ? 'self' : ev.target) : targeting ? null : null;
    return {
      mode: 'multi',
      mySeat: 0,
      mySeatId: pid,
      cuffedBySeat: (() => {
        const m = {};
        for (const id of vo) m[id] = !!(st.cuffSkip && st.cuffSkip[id]);
        return m;
      })(),
      seats,
      hpBySeat: st.hp || {},
      maxHp: st.maxHp,
      remaining: st.remaining,
      comp: st.comp,
      loading: st.phase === 'play' && st.shellsLeft === (st.comp.live || 0) + (st.comp.blank || 0) ? { live: st.comp.live, blank: st.comp.blank } : null,
      items: itemsBySeat[pid] || zeroItems(),
      itemsBySeat,
      round: 1,
      pot: st.pot,
      peeked: priv.peek || null,
      turn: st.finished ? null : st.turn === pid ? 'player' : 'other',
      turnText: st.finished ? 'GAME OVER' : st.turn === pid ? 'YOUR TURN' : 'WAITING...',
      aim,
      interactive: !st.finished && st.phase === 'play' && st.turn === pid && !pending && aliveIds(st).includes(pid),
    };
  }

  function playerName(st, id) {
    if (id === pid) return state.nickname;
    return st.players[id] ? st.players[id].name : '?';
  }

  function seatCardHTML(st, id) {
    const p = st.players[id] || { name: '?' };
    const hp = st.hp[id] || 0;
    const dead = hp <= 0;
    const isMe = id === pid;
    const isTurn = st.turn === id && !st.finished;
    const cuffed = !!(st.cuffSkip && st.cuffSkip[id]);
    const sawed = !!(st.sawed && st.sawed[id]);
    const items = (st.items && st.items[id]) || {};
    const cnt = totalItems(items);
    let pips = '';
    for (let i = 0; i < st.maxHp; i++) pips += `<i class="mp-pip ${i < hp ? 'on' : 'off'}"></i>`;
    return `<div class="bs3d-seat ${isMe ? 'me' : ''} ${isTurn ? 'active' : ''} ${dead ? 'dead' : ''}" data-seat="${esc(id)}">
      <span class="bs3d-seat-av ring-${p.titleId || 'rookie'}">${dead ? '✕' : esc(String(p.name || '?').slice(0, 1).toUpperCase())}</span>
      <div class="bs3d-seat-txt">
        <b>${esc(playerName(st, id))}${isMe ? ' <em class="lb-tag you">YOU</em>' : ''}${isTurn ? ' <em class="lb-tag host">TURN</em>' : ''}</b>
        <span class="mp-pips" data-seat="${esc(id)}">${pips}</span>
      </div>
      <div class="bs3d-seat-tags">
        ${cuffed ? `<span class="bs-cuffbadge">${icon('cuffs', 11)} 수갑</span>` : ''}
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
      if (!root.querySelector('.bs3d-stage')) {
        root.innerHTML = `<section class="game mp mp-bs">${mpHeaderHTML('BUCKSHOT ROULETTE 3D', '벅샷 룰렛 3D', code)}<div class="mp-wrap felt"><div class="mp-loading">게임을 준비하는 중…</div></div></section>`;
      }
      return;
    }
    ensureShell();
    const hud = root.querySelector('#mpBsHud');
    if (!hud) return;
    const iAmHost = Net.isHost();
    const vo = visualOrder(st);
    const myAlive = aliveIds(st).includes(pid);
    const myTurn = !st.finished && st.phase === 'play' && st.turn === pid && myAlive;
    const priv = Net.getPriv() || {};
    const myPeek = priv.peek || null;
    const myPred = priv.pred || null;
    const myItems = (st.items && st.items[pid]) || zeroItems();
    const opps = aliveIds(st).filter((id) => id !== pid);
    const pLive = st.remaining.live + st.remaining.blank > 0 ? st.remaining.live / (st.remaining.live + st.remaining.blank) : 0;
    const canAct = myTurn && !pending && st.shellsLeft > 0;

    let hint;
    if (st.finished) hint = '게임 종료 — 최후의 생존자가 판돈을 가져갑니다.';
    else if (st.phase === 'anim') hint = st.event && st.event.kind === 'blank' ? '철컥 — 공탄!' : 'LIVE! 실탄 발사!';
    else if (myTurn) hint = '생존자 중 누구든(또는 자신을) 지목해 쏘세요. 공탄으로 자신을 쏘면 추가 턴!';
    else hint = `${esc(st.turn && st.players[st.turn] ? st.players[st.turn].name : '?')}의 차례를 기다리는 중…`;

    const targetLabel = targeting ? ITEMS[targeting.item].name : '';
    const targetChooser = targeting
      ? `<div class="bs3d-targets bs3d-chooser">
          <span class="bs3d-tlabel en">${esc(targetLabel)} TARGET · 대상 선택</span>
          <div class="bs3d-tbtns">
            ${opps.map((id) => `<button type="button" class="btn btn-crimson btn-sm bs3d-target" data-act="mp-item-target" data-item="${esc(targeting.item)}" data-target="${esc(id)}">
              ${esc(playerName(st, id))} <small>${st.hp[id] || 0} HP</small>
            </button>`).join('')}
            <button type="button" class="btn btn-ghost btn-sm" data-act="mp-target-cancel">취소</button>
          </div>
        </div>`
      : '';

    const shootRow = myTurn && !targeting
      ? `<div class="bs3d-targets">
          <span class="bs3d-tlabel en">WHO DO YOU SHOOT? · 누구 쏠래?</span>
          <div class="bs3d-tbtns">
            ${opps.map((id) => `<button type="button" class="btn btn-crimson btn-sm bs3d-target" data-act="mp-shoot" data-target="${esc(id)}" data-hover-seat="${esc(id)}" ${canAct ? '' : 'disabled'}>
              ${esc(playerName(st, id))} <small>LIVE ${Math.round(pLive * 100)}%</small>
            </button>`).join('')}
            <button type="button" class="btn btn-dark btn-sm bs3d-target bs3d-self" data-act="mp-shoot" data-target="self" data-hover-seat="self" ${canAct ? '' : 'disabled'}>
              나 쏘기 <small>공탄 = 추가 턴</small>
            </button>
          </div>
        </div>`
      : '';

    const itemDisabled = (k) => {
      if (!myTurn || pending || myItems[k] <= 0 || st.shellsLeft <= 0) return true;
      if (k === 'magnifier' && myPeek) return true;
      if (k === 'saw' && st.sawed && st.sawed[pid]) return true;
      if (k === 'charge' && (st.hp[pid] || 0) >= st.maxHp) return true;
      if (k === 'phone' && st.shellsLeft < 2) return true;
      if (k === 'cuffs' && !opps.some((id) => !(st.cuffSkip && st.cuffSkip[id]))) return true;
      if (k === 'steal' && !opps.some((id) => totalItems((st.items && st.items[id]) || {}) > 0)) return true;
      return false;
    };
    const itemsHTML = ITEM_KEYS.map((k) => {
      const it = ITEMS[k];
      const active = (k === 'magnifier' && !!myPeek) || (k === 'saw' && st.sawed && st.sawed[pid]) || (targeting && targeting.item === k);
      return `<button type="button" class="bs-item ${active ? 'active' : ''}" data-act="mp-item" data-item="${k}" ${itemDisabled(k) ? 'disabled' : ''} aria-label="${it.name}" title="${it.name} · ${it.short}">
        <span class="bi-ic">${icon(it.icon, 17)}</span><span class="bi-name">${it.name}</span><span class="bi-count tabular">×${myItems[k]}</span>
      </button>`;
    }).join('');

    let overlayHTML = '';
    if (st.finished) {
      const won = st.winnerId === pid;
      const wName = st.players[st.winnerId] ? st.players[st.winnerId].name : '?';
      overlayHTML = `<div class="over-back"><div class="over-card ${won ? 'win' : 'lose'}">
        <div class="over-kicker en">MULTI · ${st.order.length}P SURVIVAL OVER</div>
        <h2 class="over-title en">${won ? 'LAST ONE STANDING!' : 'ELIMINATED'}</h2>
        <p class="over-sub">${won ? `최후의 생존자! 판돈 ${fmt(st.pot)} CHIPS 독식!` : `${esc(wName)} 최후의 생존 — 판돈 ${fmt(st.pot)} CHIPS`}</p>
        <div class="over-num tabular ${won ? 'pos' : 'neg'}">${signed(won ? st.pot - ante : -ante)} CHIPS</div>
        <div class="over-btns">
          ${iAmHost ? `<button type="button" class="btn btn-gold btn-lg" data-act="mp-again">${icon('bolt', 15)} 재대결</button><button type="button" class="btn btn-ghost" data-act="mp-to-lobby">방으로 돌아가기</button>` : `<button type="button" class="btn btn-ghost btn-lg" data-act="mp-leave">${icon('logout', 14)} 방 나가기</button>`}
        </div>
        ${!iAmHost ? '<p class="mp-waitnote">방장이 [재대결]을 누르면 새 게임이 시작됩니다.</p>' : ''}
      </div></div>`;
    } else if (st.phase === 'vote' && st.vote) {
      const myVote = st.vote[pid];
      const wP = st.players[st.winnerId] || {};
      const nextPot = (st.pot || 0) * 2;
      const votedCount = Object.keys(st.vote).length;
      const secs = Math.max(0, Math.ceil(((st.voteDeadline || 0) - Date.now()) / 1000));
      const rows = st.order.map((id) => {
        const p = st.players[id] || {};
        const v = st.vote[id];
        return `<div class="mp-vote-row ${v ? 'done' : ''}">
          <b>${esc(id === pid ? '나' : p.name || '?')}</b>
          <span>${v === 'continue' ? '✅ 계속 ×2' : v === 'stop' ? '🛑 그만 정산' : '⏳ 투표 중...'}</span>
        </div>`;
      }).join('');
      overlayHTML = `<div class="over-back"><div class="over-card vote-card">
        <div class="over-kicker en">UNANIMOUS VOTE · ${votedCount}/${st.order.length} · ${secs}s</div>
        <h2 class="over-title en">더 하실 건가요? <small>×2 CONTINUE</small></h2>
        <p class="over-sub"><b>${esc(wP.name || '?')}</b> 승리! 모두가 동의하면 판돈 <b class="tabular">${fmt(nextPot)} CHIPS</b>(×2)로 다음 판이 바로 시작됩니다. 단 한 명이라도 그만하기를 누르거나 시간이 지나면 지금 판돈 <b class="tabular">${fmt(st.pot)} CHIPS</b>로 정산합니다.</p>
        <div class="mp-vote-list">${rows}</div>
        <div class="over-btns mp-vote-btns">
          <button type="button" class="btn btn-crimson btn-lg" data-act="mp-vote" data-val="continue" ${myVote || pending ? 'disabled' : ''}>${icon('bolt', 15)} ${myVote === 'continue' ? '동의 완료 · 대기 중' : '계속 (×2)'}</button>
          <button type="button" class="btn btn-ghost btn-lg" data-act="mp-vote" data-val="stop" ${myVote || pending ? 'disabled' : ''}>${icon('check', 15)} ${myVote === 'stop' ? '정산 선택됨' : '그만 정산'}</button>
        </div>
        <p class="mp-waitnote">${myVote ? '다른 플레이어의 선택을 기다리는 중입니다...' : '15초 안에 선택하지 않으면 자동으로 정산됩니다.'}</p>
      </div></div>`;
    }

    hud.classList.toggle('clean-mode', !!sceneReady);
    // keep tooltip element outside HUD; update only HUD
    hud.innerHTML = `
      <div class="bs3d-top">
        ${mpHeaderHTML('BUCKSHOT ROULETTE 3D', '벅샷 룰렛 3D · 2~4인 서바이벌', code)}
        <div class="bs3d-meta mp-meta">
          <div class="bs-roundbar">
            <span class="bs-potbox">${icon('trophy', 13)} <small class="en">POT</small> <b class="tabular">${fmt(st.pot)}</b> <small>CHIPS</small></span>
            <span class="bs-roundrule">${esc(hint)}</span>
          </div>
          <div class="bs3d-chamber">
            <div class="bs-nextwrap">
              <span class="bs-next-label en">NEXT CHAMBER · 다음 탄</span>
              <div class="bs-next ${myPeek === 'L' ? 'live' : myPeek === 'B' ? 'blank' : ''}${myPeek ? ' peek-glow' : ''}">
                <span class="capsule ${myPeek === 'L' ? 'live' : myPeek === 'B' ? 'blank' : 'unknown'}"><i></i>${myPeek ? '' : '<b>?</b>'}</span>
                <b class="bs-next-txt">${myPeek === 'L' ? 'LIVE · 실탄!' : myPeek === 'B' ? 'BLANK · 공포탄!' : '? · 미확인'}</b>
              </div>
              ${myPred ? `<span class="bs-pred">${icon('phone', 11)} 예언 ${myPred.idx + 1}번째 = <b>${myPred.type === 'L' ? 'LIVE' : 'BLANK'}</b></span>` : ''}
            </div>
            <div class="bs-comp">이번 탄창 <b class="live">LIVE ${st.comp.live}</b> · <b class="blank">BLANK ${st.comp.blank}</b> · 남은 <b class="live">LIVE ${st.remaining.live}</b> / <b class="blank">BLANK ${st.remaining.blank}</b></div>
          </div>
        </div>
      </div>

      <div class="bs3d-seats">
        ${vo.map((id) => seatCardHTML(st, id)).join('')}
      </div>

      <div class="bs3d-bottom">
        ${targetChooser}
        ${shootRow}
        <div class="bs-items bs3d-items mp-items">${itemsHTML}</div>
        <div class="bs-log">${(st.log || []).slice(0, 2).map((l, i) => `<span class="bs-logline ${i === 0 ? 'fresh' : ''}">${esc(l)}</span>`).join('')}</div>
      </div>
      ${overlayHTML}`;

    if (aimSelect && (!myTurn || st.finished)) {
      aimSelect = false;
      if (sceneReady && scene) {
        scene.setAimSelect(false);
        scene.setAim(null);
      }
    }
    // sync 3D scene
    if (sceneReady && scene) {
      scene.update(sceneStateFrom(st));
    }
    renderAimLabels();
    playEvent(st);
    lastRenderedPhase = st.phase;
  }

  // ================= ACTIONS =================

  function tryUseItem(key) {
    const room = Net.getRoom();
    const st = room && room.state;
    if (!st || st.finished || st.phase !== 'play' || st.turn !== pid || pending) return;
    const items = (st.items && st.items[pid]) || zeroItems();
    if (items[key] <= 0) return;
    const opps = aliveIds(st).filter((id) => id !== pid);
    if ((key === 'cuffs' || key === 'steal') && opps.length > 1) {
      let valid = opps;
      if (key === 'cuffs') valid = opps.filter((id) => !(st.cuffSkip && st.cuffSkip[id]));
      if (key === 'steal') valid = opps.filter((id) => totalItems((st.items && st.items[id]) || {}) > 0);
      if (!valid.length) return;
      targeting = { item: key, targets: valid };
      render();
      return;
    }
    let targetId;
    if (key === 'cuffs') targetId = opps.find((id) => !(st.cuffSkip && st.cuffSkip[id])) || opps[0];
    if (key === 'steal') targetId = opps.find((id) => totalItems((st.items && st.items[id]) || {}) > 0) || opps[0];
    targeting = null;
    send({ type: 'item', item: key, targetId });
  }

  function on3DItem(key) {
    tryUseItem(key);
  }

  function send(action) {
    if (!Net.isHost()) pending = true;
    submitLocal(action);
    if (!Net.isHost()) render();
    else render();
  }

  function settleFinished(st) {
    settleOnce(`${code}.buckshot.${st.gameNo}`, () => {
      const won = st.winnerId === pid;
      if (won) {
        state.payout(st.pot);
        state.recordRound({ game: 'buckshot', net: st.pot - ante, note: `멀티 ${st.order.length}인 서바이벌 최후의 생존자! +${fmt(st.pot - ante)}`, win: true });
        audio.win();
        fx.confetti(['#f2c46d', '#ffe1a1', '#6fb1ff', '#ffffff']);
        fx.coinsFrom(fx.w / 2, fx.h / 2, '#chipPill', 18);
      } else {
        state.recordRound({ game: 'buckshot', net: -ante, note: `멀티 ${st.order.length}인 서바이벌 탈락`, win: false });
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
    const st = room.state;
    const priv = Net.getPriv();
    const sig = JSON.stringify(st || null) + '|' + JSON.stringify(priv || null);
    if (sig === lastSig) return;
    lastSig = sig;
    pending = false;
    if (st) {
      ensureAnte(code, st.gameNo, st.ante || ante);
      if (st.finished) settleFinished(st);
    }
    if (priv && priv.peek && priv.peek !== lastPrivPeek) audio.peek();
    lastPrivPeek = priv ? priv.peek : null;
    render();
  }

  // ================= EVENTS =================

  scope.on(root, 'click', (e) => {
    audio.unlock();
    const el = e.target.closest('[data-act]');
    if (!el || el.disabled) return;
    const act = el.getAttribute('data-act');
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
    if (!st) return;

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
    if (act === 'mp-item-target') {
      const item = el.getAttribute('data-item');
      const targetId = el.getAttribute('data-target');
      audio.click();
      targeting = null;
      send({ type: 'item', item, targetId });
      return;
    }
    if (act === 'mp-item') {
      audio.click();
      tryUseItem(el.getAttribute('data-item'));
      return;
    }
    if (act === 'mp-shoot') {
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

  return {
    name: 'buckshot-mp',
    destroy() {
      if (scene) {
        try {
          scene.dispose();
        } catch (_) {}
      }
      scene = null;
      if (tipTimer) clearTimeout(tipTimer);
      try {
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
        scene3d: scene ? { ready: sceneReady, fallback: sceneFallback, loaded: scene.loaded || [], errors: scene.errors || [] } : { fallback: sceneFallback, ready: false },
      };
    },
  };
}
