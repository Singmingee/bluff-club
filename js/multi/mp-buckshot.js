// BLUFF CLUB — MULTI game: BUCKSHOT ROULETTE (friend room, host-authoritative 1v1 duel)
// Host keeps the shell order secret; clients only see LIVE/BLANK counts and their own magnifier peek.

import { Net } from './net.js';
import { createScope, esc, fmt, signed, clamp, randInt, shuffle, pick } from '../core/util.js';
import { icon } from '../core/icons.js';
import { RULES, toast } from '../core/ui.js';
import { mpHeaderHTML, ensureAnte, settleOnce, leaveMp } from './common.js';

const ITEMS = {
  magnifier: { name: '돋보기', en: 'MAGNIFIER', icon: 'magnifier' },
  beer: { name: '맥주', en: 'BEER', icon: 'beer' },
  cuffs: { name: '수갑', en: 'HANDCUFFS', icon: 'cuffs' },
  saw: { name: '톱', en: 'SAW', icon: 'saw' },
};
const ITEM_KEYS = ['magnifier', 'beer', 'cuffs', 'saw'];
const MAX_HP = 3;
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

  const host = {
    on: false,
    hostPid: null,
    gameNo: 1,
    order: [],
    players: {},
    hp: {},
    shells: [],
    remaining: { live: 0, blank: 0 },
    comp: { live: 0, blank: 0 },
    items: {},
    peeked: {},
    cuffSkip: {},
    sawed: {},
    turn: null,
    evSeq: 0,
    log: [],
    current: null,
    botToken: 0,
    rev: 0,
    finished: false,
    winnerId: null,
  };

  const otherOf = (id) => host.order.find((x) => x !== id) || id;

  // ================= HOST ENGINE =================

  function publish(extra = {}) {
    host.rev += 1;
    const st = Object.assign(
      {
        gameNo: host.gameNo,
        maxHp: MAX_HP,
        ante,
        pot: ante * 2,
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
    const total = 4 + randInt(3);
    const maxLive = Math.min(3, total - 2);
    const live = 1 + randInt(Math.max(1, maxLive));
    const blank = total - live;
    host.comp = { live, blank };
    host.shells = shuffle([...Array(live).fill('L'), ...Array(blank).fill('B')]);
    host.remaining = { live, blank };
    host.peeked = {};
    host.sawed = {};
    host.cuffSkip = {};
    for (const id of host.order) if (!host.players[id].isBot) Net.hostSetPrivate(id, { peek: null });
  }

  function grantItems(id, n) {
    if (host.players[id].isBot) return;
    const it = host.items[id];
    if (!it) return;
    const count = () => ITEM_KEYS.reduce((a, k) => a + it[k], 0);
    for (let i = 0; i < n; i++) {
      if (count() >= 4) break;
      it[pick(ITEM_KEYS)] += 1;
    }
  }

  function hostInit(room) {
    if (host.on) return;
    host.on = true;
    host.hostPid = room.hostId;
    host.gameNo = 1;
    host.evSeq = 0;
    const humans = (room.order || Object.keys(room.players || {})).filter((id) => room.players[id]).map((id) => room.players[id]);
    const list = humans.slice(0, 2).map((p) => ({ id: p.pid, name: p.name, titleId: p.titleId || 'rookie', titleText: p.titleText || '', isBot: false }));
    if (list.length < 2 && room.fillBots) {
      list.push({ id: 'bot1', name: 'DEALER AI', titleId: 'master', titleText: '', isBot: true });
    }
    host.order = list.map((p) => p.id);
    host.players = {};
    for (const p of list) host.players[p.id] = p;
    hostSetupDuel(true);
  }

  function hostSetupDuel(first) {
    if (!first) host.gameNo += 1;
    host.finished = false;
    host.winnerId = null;
    host.hp = {};
    host.items = {};
    host.log = [];
    for (const id of host.order) {
      host.hp[id] = MAX_HP;
      host.items[id] = { magnifier: 0, beer: 0, cuffs: 0, saw: 0 };
    }
    hostNewShells();
    for (const id of host.order) grantItems(id, 2);
    host.turn = host.order[randInt(host.order.length)];
    host.log.unshift(`탄창 장전: LIVE ${host.comp.live} · BLANK ${host.comp.blank}`);
    host.event = { seq: ++host.evSeq, kind: 'reload', text: `탄창 장전 — LIVE ${host.comp.live} / BLANK ${host.comp.blank}` };
    publish({ phase: 'play', turn: host.turn });
    maybeBot();
  }

  function maybeBot() {
    if (!host.turn) return;
    if (!host.players[host.turn] || !host.players[host.turn].isBot || host.finished) return;
    const token = ++host.botToken;
    scope.wait(900 + randInt(320)).then((ok) => {
      if (!ok || token !== host.botToken) return;
      if (host.finished || !host.current || host.current.phase !== 'play' || host.turn === null) return;
      if (!host.players[host.turn] || !host.players[host.turn].isBot) return;
      const botId = host.turn;
      const live = host.remaining.live;
      const blank = host.remaining.blank;
      let target;
      if (live === 0) target = 'self';
      else if (blank === 0) target = 'player';
      else {
        target = live / (live + blank) >= 0.5 ? 'player' : 'self';
        if (Math.random() < 0.08) target = target === 'player' ? 'self' : 'player';
      }
      const targetId = target === 'self' ? botId : otherOf(botId);
      hostResolveShot(botId, targetId);
    });
  }

  function hostHandleAction(actorId, action) {
    if (!action || !host.current) return;
    const st = host.current;
    if (st.phase === 'finished' || host.finished) {
      if (actorId !== host.hostPid) return;
      if (action.type === 'restart') hostSetupDuel(false);
      else if (action.type === 'toLobby') Net.hostPatch({ status: 'lobby', state: null, actions: {} });
      return;
    }
    if (st.phase !== 'play' || host.turn !== actorId) return;
    const p = host.players[actorId];
    if (!p || p.isBot) return;

    if (action.type === 'item') {
      const kind = action.item;
      const it = host.items[actorId];
      if (!it || !ITEM_KEYS.includes(kind) || it[kind] <= 0) return;
      if (kind === 'magnifier') {
        if (host.peeked[actorId] || host.shells.length === 0) return;
        it.magnifier -= 1;
        host.peeked[actorId] = host.shells[0];
        Net.hostSetPrivate(actorId, { peek: host.peeked[actorId] });
        host.log.unshift(`${p.name} 돋보기 사용`);
        host.event = { seq: ++host.evSeq, kind: 'item', item: 'magnifier', actor: actorId, text: `${p.name} 돋보기 사용` };
        publish({ phase: 'play', turn: host.turn });
      } else if (kind === 'beer') {
        if (host.shells.length === 0) return;
        it.beer -= 1;
        const ej = host.shells.shift();
        host.remaining[ej === 'L' ? 'live' : 'blank'] -= 1;
        host.peeked = {};
        for (const id of host.order) if (!host.players[id].isBot) Net.hostSetPrivate(id, { peek: null });
        host.log.unshift(`${p.name} 맥주 — ${ej === 'L' ? 'LIVE' : 'BLANK'} 1발 배출!`);
        host.event = { seq: ++host.evSeq, kind: 'eject', actor: actorId, shell: ej, text: `${p.name} 맥주 — ${ej === 'L' ? 'LIVE' : 'BLANK'} 배출!` };
        if (host.shells.length === 0) {
          hostNewShells();
          for (const id of host.order) grantItems(id, 2);
          host.log.unshift(`재장전: LIVE ${host.comp.live} · BLANK ${host.comp.blank}`);
          host.event = { seq: ++host.evSeq, kind: 'reload', text: `재장전 — LIVE ${host.comp.live} / BLANK ${host.comp.blank}` };
        }
        publish({ phase: 'play', turn: host.turn });
      } else if (kind === 'cuffs') {
        const opp = otherOf(actorId);
        if (host.cuffSkip[opp]) return;
        it.cuffs -= 1;
        host.cuffSkip[opp] = true;
        host.log.unshift(`${p.name} 수갑 — 상대의 다음 턴 스킵!`);
        host.event = { seq: ++host.evSeq, kind: 'cuff', actor: actorId, text: `${p.name} 수갑 — 상대 턴 스킵!` };
        publish({ phase: 'play', turn: host.turn });
      } else if (kind === 'saw') {
        if (host.sawed[actorId]) return;
        it.saw -= 1;
        host.sawed[actorId] = true;
        host.log.unshift(`${p.name} 톱 — 다음 발사 2× 피해!`);
        host.event = { seq: ++host.evSeq, kind: 'saw', actor: actorId, text: `${p.name} 톱 — 다음 발사 2×!` };
        publish({ phase: 'play', turn: host.turn });
      }
      return;
    }

    if (action.type === 'shoot') {
      if (host.shells.length === 0) return;
      const targetId = action.target === 'self' ? actorId : otherOf(actorId);
      hostResolveShot(actorId, targetId);
    }
  }

  function hostResolveShot(shooter, target) {
    host.botToken += 1;
    const shell = host.shells.shift();
    host.remaining[shell === 'L' ? 'live' : 'blank'] -= 1;
    const dmg = host.sawed[shooter] ? 2 : 1;
    host.sawed[shooter] = false;
    host.peeked = {};
    for (const id of host.order) if (!host.players[id].isBot) Net.hostSetPrivate(id, { peek: null });
    const shName = host.players[shooter].name;
    const tgName = host.players[target].name;
    if (shell === 'L') host.hp[target] = Math.max(0, host.hp[target] - dmg);
    host.event = {
      seq: ++host.evSeq,
      kind: shell === 'L' ? 'live' : 'blank',
      shooter,
      target,
      shell,
      dmg,
      text: shell === 'L' ? `${shName} → ${tgName}: LIVE! ${dmg} 피해` : `${shName} → ${tgName}: BLANK! 철컥`,
    };
    host.log.unshift(host.event.text);
    publish({ phase: 'anim', event: host.event });
    const token = ++host.nextToken || (host.nextToken = 1);
    scope.wait(1150).then((ok) => {
      if (!ok || host.nextToken !== token) return;
      if (host.finished) return;
      if (host.hp[target] <= 0) {
        host.finished = true;
        host.winnerId = otherOf(target);
        publish({ phase: 'finished', finished: true, winnerId: host.winnerId, turn: null });
        return;
      }
      let next = target === shooter && shell === 'B' ? shooter : otherOf(shooter);
      let ev = host.event;
      let reloaded = false;
      if (host.shells.length === 0) {
        hostNewShells();
        for (const id of host.order) grantItems(id, 2);
        reloaded = true;
        host.log.unshift(`재장전: LIVE ${host.comp.live} · BLANK ${host.comp.blank}`);
        ev = { seq: ++host.evSeq, kind: 'reload', text: `재장전 — LIVE ${host.comp.live} / BLANK ${host.comp.blank}` };
      }
      if (host.cuffSkip[next]) {
        host.cuffSkip[next] = false;
        host.log.unshift(`수갑! ${host.players[next].name}의 턴을 건너뜁니다.`);
        ev = { seq: ++host.evSeq, kind: 'skip', target: next, text: `수갑! ${host.players[next].name} 턴 스킵${reloaded ? ' · 재장전 완료' : ''}` };
        next = otherOf(next);
      }
      host.event = ev;
      host.turn = next;
      publish({ phase: 'play', event: ev, turn: next });
      maybeBot();
    });
  }

  function hostOnRoom(room) {
    if (!room || room.status !== 'playing') return;
    if (!host.on) {
      host.on = true;
      host.hostPid = room.hostId;
      host.gameNo = 1;
      const humans = (room.order || Object.keys(room.players || {})).filter((id) => room.players[id]).map((id) => room.players[id]);
      const list = humans.slice(0, 2).map((p) => ({ id: p.pid, name: p.name, titleId: p.titleId || 'rookie', titleText: p.titleText || '', isBot: false }));
      if (list.length < 2 && room.fillBots) list.push({ id: 'bot1', name: 'DEALER AI', titleId: 'master', titleText: '', isBot: true });
      host.order = list.map((p) => p.id);
      host.players = {};
      for (const p of list) host.players[p.id] = p;
      hostSetupDuel(true);
      return;
    }
    const acts = room.actions || {};
    for (const id of Object.keys(acts)) {
      const a = acts[id];
      if (!a || !a.action) continue;
      const seq = Number(a.seq) || 0;
      if ((host.lastSeq[id] || 0) >= seq) continue;
      host.lastSeq[id] = seq;
      hostHandleAction(id, a.action);
    }
  }
  host.lastSeq = {};
  host.nextToken = 0;

  function submitLocal(action) {
    if (Net.isHost()) hostHandleAction(pid, action);
    else Net.sendAction(action);
  }

  // ================= CLIENT VIEW =================

  function capsule(type) {
    if (type === 'L') return '<span class="capsule live"><i></i></span>';
    if (type === 'B') return '<span class="capsule blank"><i></i></span>';
    return '<span class="capsule unknown"><i></i><b>?</b></span>';
  }

  function hpCells(who, st) {
    const hp = st.hp[who] || 0;
    let out = '';
    for (let i = 0; i < st.maxHp; i++) out += `<span class="hp-cell ${i < hp ? 'on' : 'off'}">${icon('heart', 13)}</span>`;
    return out;
  }

  function whoBadge(p, st) {
    return `<span class="mp-av ring-${p.titleId || 'rookie'}">${esc(String(p.name || '?').slice(0, 2).toUpperCase())}</span>
      <div class="bs-who-txt"><b class="en">${esc(p.name)}</b><small>${p.isBot ? 'AI DEALER' : p.titleText ? `<span class="title-chip title-${p.titleId || 'rookie'}">${esc(p.titleText)}</span>` : 'PLAYER'}</small></div>`;
  }

  function settleFinished(st) {
    settleOnce(`${code}.buckshot.${st.gameNo}`, () => {
      const won = st.winnerId === pid;
      if (won) {
        state.payout(st.pot);
        state.recordRound({ game: 'buckshot', net: st.pot - ante, note: `멀티 듀얼 승리! 순 ${signed(st.pot - ante)}`, win: true });
        audio.win();
        fx.confetti();
        fx.coinsFrom(fx.w / 2, fx.h / 2, '#chipPill', 16);
      } else {
        state.recordRound({ game: 'buckshot', net: -ante, note: '멀티 듀얼 패배', win: false });
        audio.lose();
      }
    });
  }

  function playEvent(st) {
    const ev = st.event;
    if (!ev || ev.seq === lastEvSeq) return;
    lastEvSeq = ev.seq;
    if (ev.kind === 'live') {
      audio.boom();
      fx.flash('red');
      fx.shake('lg');
      fx.hitstop(90);
      const tgt = root.querySelector(`.bs-hp[data-who="${ev.target}"]`);
      if (tgt) {
        const c = fx.centerOf(tgt);
        fx.burst(c.x, c.y, { count: 28, colors: ['#e5484d', '#ff7b7f', '#ffe1a1', '#ffffff'], speed: [2, 9], gravity: 0.25 });
        fx.float(`BOOM! -${ev.dmg} HP`, c.x, c.y - 8, { color: '#ff7b7f', size: 26 });
      }
    } else if (ev.kind === 'blank') {
      audio.shellClick();
      fx.flash('gold');
      const g = root.querySelector('.bs-gun');
      if (g) {
        const c = fx.centerOf(g);
        fx.burst(c.x, c.y, { count: 8, colors: ['#7cc0ff', '#ffffff'], speed: [1, 4], gravity: 0.05, size: [1.5, 3] });
      }
      if (ev.target === ev.shooter) {
        audio.matchPing();
        fx.float('EXTRA TURN!', fx.w / 2, fx.h * 0.6, { color: '#ffe1a1', size: 22 });
      }
    } else if (ev.kind === 'reload') {
      audio.cupSlam();
      audio.cardDeal();
    } else if (ev.kind === 'skip') {
      audio.skip();
      fx.shake('sm');
    } else if (ev.kind === 'cuff') {
      audio.cuff();
    } else if (ev.kind === 'saw') {
      audio.saw();
    } else if (ev.kind === 'eject') {
      audio.beer();
    } else if (ev.kind === 'item') {
      audio.peek();
    }
  }

  function render() {
    if (!scope.alive) return;
    const room = Net.getRoom();
    const st = room && room.state;
    if (!st) {
      root.innerHTML = `<section class="game mp mp-bs">${mpHeaderHTML('BUCKSHOT ROULETTE', '벅샷 룰렛', code)}<div class="mp-wrap felt"><div class="mp-loading">게임을 준비하는 중…</div></div></section>`;
      return;
    }
    const iAmHost = Net.isHost();
    const meP = st.players[pid] || { name: state.nickname };
    const oppId = st.order.find((id) => id !== pid);
    const oppP = oppId ? st.players[oppId] : { name: '?' };
    const myTurn = st.phase === 'play' && st.turn === pid && !st.finished;
    const oppTurn = st.phase === 'play' && st.turn === oppId && !st.finished;
    const priv = Net.getPriv();
    const myPeek = priv && priv.peek ? priv.peek : null;
    const ev = st.event;
    const aimTarget = st.phase === 'anim' && ev ? (ev.target === pid ? 'self' : 'dealer') : null;
    const aimCls = aimTarget === 'self' ? 'aim-self' : aimTarget === 'dealer' ? 'aim-dealer' : '';
    const canShoot = myTurn && !pending && st.shellsLeft > 0;
    const myItems = st.items[pid] || { magnifier: 0, beer: 0, cuffs: 0, saw: 0 };
    const mySawed = !!(st.sawed && st.sawed[pid]);
    const oppSawed = !!(st.sawed && st.sawed[oppId]);
    const oppCuffed = !!(st.cuffSkip && st.cuffSkip[oppId]);
    const myCuffed = !!(st.cuffSkip && st.cuffSkip[pid]);

    let hint;
    if (st.finished) hint = '듀얼 종료!';
    else if (st.phase === 'anim') hint = ev && ev.kind === 'blank' ? '철컥— 공포탄! BLANK!' : ev && ev.kind === 'live' ? 'LIVE! 실탄 발사!!' : '발사!';
    else if (myTurn) hint = '상대를 쏘거나 나를 쏘세요. 공포탄으로 나를 쏘면 한 턴 더!';
    else if (oppTurn) hint = `${esc(oppP.name)}의 차례… 다음 탄을 예측해 보세요!`;
    else hint = RULES.buckshot.hint;

    const liveCaps = Array.from({ length: st.remaining.live }, () => capsule('L')).join('');
    const blankCaps = Array.from({ length: st.remaining.blank }, () => capsule('B')).join('');

    const itemDisabled = (k) => {
      if (!myTurn || pending || myItems[k] <= 0 || st.shellsLeft <= 0) return true;
      if (k === 'magnifier' && myPeek) return true;
      if (k === 'cuffs' && oppCuffed) return true;
      if (k === 'saw' && mySawed) return true;
      return false;
    };
    const itemsHTML = ITEM_KEYS.map((k) => {
      const it = ITEMS[k];
      const active = (k === 'magnifier' && !!myPeek) || (k === 'cuffs' && oppCuffed) || (k === 'saw' && mySawed);
      return `<button type="button" class="bs-item ${active ? 'active' : ''}" data-act="mp-item" data-item="${k}" ${itemDisabled(k) ? 'disabled' : ''} aria-label="${it.name}">
        <span class="bi-ic">${icon(it.icon, 18)}</span><span class="bi-name">${it.name}</span><span class="bi-count tabular">×${myItems[k]}</span>
      </button>`;
    }).join('');

    let overlayHTML = '';
    if (st.finished) {
      const won = st.winnerId === pid;
      const wName = st.players[st.winnerId] ? st.players[st.winnerId].name : '?';
      overlayHTML = `<div class="over-back">
        <div class="over-card ${won ? 'win' : 'lose'}">
          <div class="over-kicker en">MULTI · DUEL OVER</div>
          <h2 class="over-title en">${won ? 'DUEL WON!' : 'DUEL LOST'}</h2>
          <p class="over-sub">${won ? `멀티 듀얼 승리! 상금 ${fmt(st.pot)} CHIPS 획득` : `${esc(wName)} 승리 — 판돈 ${fmt(st.pot)} CHIPS`}</p>
          <div class="over-num tabular ${won ? 'pos' : 'neg'}">${signed(won ? st.pot - ante : -ante)} CHIPS</div>
          <div class="over-btns">
            ${iAmHost ? `<button type="button" class="btn btn-gold btn-lg" data-act="mp-again">${icon('bolt', 15)} 재대결</button><button type="button" class="btn btn-ghost" data-act="mp-to-lobby">방으로 돌아가기</button>` : `<button type="button" class="btn btn-ghost btn-lg" data-act="mp-leave">${icon('logout', 14)} 방 나가기</button>`}
          </div>
          ${!iAmHost ? '<p class="mp-waitnote">방장이 [재대결]을 누르면 새 듀얼이 시작됩니다.</p>' : ''}
        </div>
      </div>`;
    }

    root.innerHTML = `
    <section class="game mp mp-bs">
      ${mpHeaderHTML('BUCKSHOT ROULETTE', '벅샷 룰렛', code)}
      <div class="mp-wrap felt bs-arena mp-bs-arena phase-${st.phase} ${aimCls}">
        <div class="mp-hint">${icon('help', 13)} <span>${esc(hint)}</span><span class="mp-seat-chips">${icon('coin', 11)} POT ${fmt(st.pot)}</span></div>

        <div class="bs-dealer-row bs-who-row ${oppTurn ? 'active' : ''}">
          <div class="bs-who">${whoBadge(oppP, st)}</div>
          <div class="bs-hp" data-who="${oppId}">${hpCells(oppId, st)}</div>
          ${oppTurn ? '<span class="bs-think">THINKING<i>.</i><i>.</i><i>.</i></span>' : ''}
          ${oppCuffed ? `<span class="bs-cuffbadge">${icon('cuffs', 13)} 수갑</span>` : ''}
          ${oppSawed ? `<span class="bs-sawbadge">${icon('saw', 13)} ×2</span>` : ''}
        </div>

        <div class="bs-mid">
          <div class="bs-gun ${aimCls}">${GUN_SVG}</div>
          <div class="bs-chamber">
            <div class="bs-nextwrap">
              <span class="bs-next-label en">NEXT CHAMBER · 다음 탄</span>
              <div class="bs-next ${myPeek === 'L' ? 'live' : myPeek === 'B' ? 'blank' : ''}">
                ${capsule(myPeek)}
                <b class="bs-next-txt">${myPeek === 'L' ? 'LIVE · 실탄! (나만 보임)' : myPeek === 'B' ? 'BLANK · 공포탄! (나만 보임)' : '? · 미확인'}</b>
              </div>
            </div>
            <div class="bs-tube">
              <span class="bs-tube-label en">SHELLS LEFT · 남은 탄 ${st.shellsLeft}</span>
              <div class="bs-caps">${liveCaps}${blankCaps}</div>
            </div>
            <div class="bs-comp">이번 탄창 <b class="live">LIVE ${st.comp.live}</b> · <b class="blank">BLANK ${st.comp.blank}</b> · 남은 <b class="live">LIVE ${st.remaining.live}</b> / <b class="blank">BLANK ${st.remaining.blank}</b></div>
          </div>
        </div>

        <div class="bs-player-row bs-who-row ${myTurn ? 'active' : ''}">
          <div class="bs-who">${whoBadge(Object.assign({}, meP, { name: state.nickname, titleId: state.titleInfo().id, titleText: state.titleInfo().text }), st)}</div>
          <div class="bs-hp" data-who="${pid}">${hpCells(pid, st)}</div>
          ${mySawed ? `<span class="bs-sawbadge">${icon('saw', 13)} ×2 피해</span>` : ''}
          ${myCuffed ? `<span class="bs-cuffbadge">${icon('cuffs', 13)} 수갑</span>` : ''}
        </div>

        <div class="bs-items">${itemsHTML}</div>

        <div class="bs-actions">
          <button type="button" class="btn btn-crimson btn-lg bs-shoot bs-shoot-dealer" data-act="mp-shoot" data-target="dealer" ${canShoot ? '' : 'disabled'}>
            <span class="en">SHOOT OPPONENT</span><small>상대 쏘기</small>
          </button>
          <button type="button" class="btn btn-dark btn-lg bs-shoot bs-shoot-self" data-act="mp-shoot" data-target="self" ${canShoot ? '' : 'disabled'}>
            <span class="en">SHOOT SELF</span><small>나 쏘기 · 공포탄이면 한 턴 더!</small>
          </button>
        </div>

        <div class="bs-log">${(st.log || []).slice(0, 2).map((l, i) => `<span class="bs-logline ${i === 0 ? 'fresh' : ''}">${esc(l)}</span>`).join('')}</div>
        ${overlayHTML}
      </div>
    </section>`;

    playEvent(st);
  }

  // ================= ROOM EVENTS =================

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
    if (priv && priv.peek && priv.peek !== lastPrivPeek) {
      audio.peek();
    }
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
      leaveMp(ctx, '벅샷 룰렛');
      return;
    }
    if (!st) return;

    const send = (action, sfx) => {
      if (sfx) audio.click();
      if (!Net.isHost()) pending = true;
      submitLocal(action);
      if (!Net.isHost()) render();
    };
    if (act === 'mp-item') {
      send({ type: 'item', item: el.getAttribute('data-item') }, true);
    } else if (act === 'mp-shoot') {
      send({ type: 'shoot', target: el.getAttribute('data-target') }, false);
    } else if (act === 'mp-again') {
      if (!Net.isHost()) return;
      audio.click();
      submitLocal({ type: 'restart' });
    } else if (act === 'mp-to-lobby') {
      if (!Net.isHost()) return;
      audio.click();
      submitLocal({ type: 'toLobby' });
    }
  });

  const unsub = Net.subscribe(onRoom);
  scope.add(unsub);
  onRoom(Net.getRoom());
  if (!Net.getRoom()) ctx.go('#/lobby');

  return {
    name: 'buckshot-mp',
    destroy() {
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
      };
    },
  };
}
