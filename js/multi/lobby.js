// BLUFF CLUB — MULTI entry + friend room lobby (#/multi, #/multi?room=CODE)

import { state } from '../core/state.js';
import { audio } from '../core/audio.js';
import { fx } from '../core/fx.js';
import { icon } from '../core/icons.js';
import { esc, fmt, createScope, clamp } from '../core/util.js';
import { toast } from '../core/ui.js';
import { Net } from './net.js';
import { resetMpKeys } from './common.js';

export const MP_GAMES = [
  {
    id: 'liars-dice',
    en: "LIAR'S DICE",
    kr: '라이어스 다이스',
    icon: 'dice',
    accent: '#2ed689',
    maxOptions: [2, 3, 4],
    defaultMax: 3,
    bots: true,
    ante: 200,
    desc: '호스트가 주사위를 굴리고 각자 자기 주사위만 비공개! 입찰과 LIAR!로 심리전.',
  },
  {
    id: 'indian-poker',
    en: 'INDIAN POKER',
    kr: '인디언 포커',
    icon: 'spade',
    accent: '#e5484d',
    maxOptions: [2, 3, 4],
    defaultMax: 3,
    bots: true,
    ante: 200,
    desc: '내 카드만 모르는 이마 카드 심리전. 호스트가 각자에게 상대 카드만 보내줍니다.',
  },
  {
    id: 'buckshot',
    en: 'BUCKSHOT ROULETTE',
    kr: '벅샷 룰렛',
    icon: 'shotgun',
    accent: '#6fb1ff',
    maxOptions: [2],
    defaultMax: 2,
    bots: true,
    ante: 250,
    desc: '1 vs 1 듀얼. 공포탄이면 한 턴 더, 아이템 4종으로 상대 HP를 먼저 0으로!',
  },
  {
    id: 'hi-lo',
    en: 'HI-LO LIVE',
    kr: '하이로우 라이브',
    icon: 'cards',
    accent: '#ff9b54',
    maxOptions: [2, 3, 4, 5, 6],
    defaultMax: 4,
    bots: false,
    ante: 100,
    desc: '공유 카드로 번갈아 HIGH/LOW! 틀리면 탈락, 마지막 생존자가 판돈 독식.',
  },
  {
    id: 'russian-roulette',
    en: 'RUSSIAN ROULETTE LIVE',
    kr: '러시안 룰렛 라이브',
    icon: 'revolver',
    accent: '#f2c46d',
    maxOptions: [2, 3, 4, 5, 6],
    defaultMax: 4,
    bots: false,
    ante: 100,
    livesOptions: [1, 2],
    desc: '6연발 실린더를 번갈아 당기는 서바이벌! BANG! 실탄이 나오면 탈락, 마지막 생존자 승리.',
  },
];

function gameOf(id) {
  return MP_GAMES.find((g) => g.id === id) || MP_GAMES[0];
}

export function mountMultiLobby(root, ctx, query = {}) {
  const scope = createScope();
  const codeParam = String(query.room || '').trim().toUpperCase();

  const UI = {
    booted: false,
    view: 'entry', // entry | lobby
    transport: 'firebase',
    error: '',
    gameId: 'liars-dice',
    maxByGame: {},
    fillBots: true,
    lives: 1,
    codeInput: codeParam,
    busy: false,
    joining: false,
    room: null,
    copied: false,
  };

  let unsub = null;
  let lastRoomSig = '';
  let navigating = false;

  function cleanupSub() {
    if (unsub) {
      unsub();
      unsub = null;
    }
  }

  function subscribeRoom() {
    cleanupSub();
    unsub = Net.subscribe(onRoom);
    scope.add(unsub);
  }

  function goLobbyClean() {
    cleanupSub();
    try {
      history.replaceState(null, '', location.pathname + '#/lobby');
    } catch (_) {}
    ctx.go('#/lobby');
  }

  function onRoom(room) {
    if (!scope.alive) return;
    if (!room) {
      toast('방이 닫혔어요. (방장이 나갔거나 연결이 끊김)', 'warn', 2600);
      cleanupSub();
      UI.view = 'entry';
      UI.room = null;
      UI.busy = false;
      UI.joining = false;
      UI.error = '';
      lastRoomSig = '';
      try {
        history.replaceState(null, '', location.pathname + '#/multi');
      } catch (_) {}
      render();
      return;
    }
    if (room.status === 'playing') {
      if (!navigating) {
        navigating = true;
        cleanupSub();
        ctx.go(`#/${room.game}?room=${room.code}`);
      }
      return;
    }
    const sig = JSON.stringify(room);
    if (sig === lastRoomSig) return;
    lastRoomSig = sig;
    UI.view = 'lobby';
    UI.room = room;
    UI.busy = false;
    UI.joining = false;
    UI.error = '';
    render();
  }

  function gbarHTML() {
    return `<div class="gbar">
      <button class="btn btn-ghost btn-sm gbar-back" type="button" data-act="back">${icon('arrowLeft', 14)} <span>LOBBY</span></button>
      <div class="gbar-title"><span class="en">MULTI · FRIEND ROOMS</span><small>친구 방 · 실시간 멀티</small></div>
      <span class="gbar-chips">${icon('coin', 13)} <b class="tabular">${fmt(state.chips)}</b></span>
    </div>`;
  }

  // ---------------- ENTRY VIEW ----------------

  function entryHTML() {
    const g = gameOf(UI.gameId);
    const maxP = UI.maxByGame[g.id] || g.defaultMax;
    const tp = UI.transport;
    const gameTiles = MP_GAMES.map(
      (x) => `<button type="button" class="me-gtile ${x.id === UI.gameId ? 'active' : ''}" data-act="pick-game" data-game="${x.id}" style="--accent:${x.accent}">
        <span class="me-gtile-ic">${icon(x.icon, 20)}</span>
        <span class="me-gtile-txt"><b class="en">${esc(x.en)}</b><small>${esc(x.kr)} · ${x.maxOptions[0]}~${x.maxOptions[x.maxOptions.length - 1]}인 · 판돈 ${fmt(x.ante)}</small></span>
      </button>`
    ).join('');
    const maxSeg = g.maxOptions
      .map((n) => `<button type="button" class="seg-btn ${maxP === n ? 'active' : ''}" data-act="pick-max" data-v="${n}"><b>${n}인</b></button>`)
      .join('');
    return `
    <section class="multi screen-multi">
      ${gbarHTML()}
      <div class="multi-entry felt">
        <div class="me-hint">${icon('help', 13)} <span>방을 만들고 4자리 코드나 초대 링크를 친구에게 보내면, 다른 기기에서도 실시간으로 함께 플레이! 호스트가 모든 숨은 정보(주사위·카드·탄창)를 관리합니다.</span></div>
        <div class="me-grid">
          <div class="me-panel">
            <h2 class="me-title en">CREATE ROOM <span>친구 방 만들기</span></h2>
            <div class="me-games">${gameTiles}</div>
            <p class="me-gdesc">${esc(g.desc)}</p>
            <div class="me-row">
              <span class="setup-label">최대 인원</span>
              <div class="seg me-maxseg">${maxSeg}</div>
            </div>
            ${
              g.bots
                ? `<div class="me-row">
                    <span class="setup-label">빈 자리 AI 봇 채우기</span>
                    <div class="seg">
                      <button type="button" class="seg-btn ${UI.fillBots ? 'active' : ''}" data-act="pick-bots" data-v="1"><b>ON</b><small>빈 자리를 AI가 채움</small></button>
                      <button type="button" class="seg-btn ${!UI.fillBots ? 'active' : ''}" data-act="pick-bots" data-v="0"><b>OFF</b><small>친구만 입장</small></button>
                    </div>
                  </div>`
                : `<div class="me-row"><span class="setup-label">AI 봇</span><div class="me-note-inline">${icon('users', 13)} 이 게임은 친구끼리만 (최소 2인) 플레이합니다.</div></div>`
            }
            ${
              g.livesOptions
                ? `<div class="me-row">
                    <span class="setup-label">실린더 LIVE 수</span>
                    <div class="seg">
                      ${g.livesOptions.map((l) => `<button type="button" class="seg-btn ${UI.lives === l ? 'active' : ''}" data-act="pick-lives" data-v="${l}"><b class="live">${l} LIVE</b><small>${l === 1 ? '클래식 · 생존 확률 83%' : '스릴 · 생존 확률 67%'}</small></button>`).join('')}
                    </div>
                  </div>`
                : ''
            }
            <div class="me-create-info"><span>${icon('coin', 13)} 판돈 <b class="tabular">${fmt(g.ante)}</b> CHIPS / 1인</span><span>우승자 판돈 독식</span></div>
            <button type="button" class="btn btn-gold btn-lg btn-block me-create-btn" data-act="create" ${UI.busy ? 'disabled' : ''}>${UI.busy ? '방 만드는 중…' : `CREATE ROOM ${icon('arrowRight', 15)}`}</button>
          </div>

          <div class="me-panel">
            <h2 class="me-title en">JOIN BY CODE <span>코드로 입장</span></h2>
            <p class="me-desc">친구에게 받은 4자리 코드를 입력하세요. 초대 링크로 들어오면 자동으로 입장됩니다.</p>
            <div class="me-code">
              <input class="field-input me-codein en tabular" id="meCodeInput" maxlength="4" placeholder="ABCD" autocomplete="off" spellcheck="false" aria-label="4자리 방 코드" value="${esc(UI.codeInput || '')}" ${UI.joining ? 'disabled' : ''}>
              <button type="button" class="btn btn-gold btn-lg" data-act="join" ${UI.joining ? 'disabled' : ''}>${UI.joining ? '입장 중…' : `입장하기 ${icon('arrowRight', 15)}`}</button>
            </div>
            <div class="me-conn">
              <span class="conn-badge ${tp === 'firebase' ? 'online' : 'local'}">${icon(tp === 'firebase' ? 'shield' : 'bolt', 12)} ${tp === 'firebase' ? 'ONLINE · Firebase 실시간 동기화' : 'LOCAL · 같은 브라우저 탭끼리 연결'}</span>
              <p class="me-conn-note">${tp === 'firebase' ? '4자리 코드 하나로 다른 기기·다른 장소에서도 함께 플레이할 수 있어요. (bluffClub/ 네임스페이스)' : 'Firebase 서버에 연결되지 않아 지금은 같은 브라우저의 다른 탭끼리만 연결됩니다. 온라인이 되면 자동으로 Firebase 모드로 동작해요.'}</p>
            </div>
            <ul class="me-tips">
              <li>${icon('check', 12)} 호스트가 시작 버튼을 누르면 전원이 동시에 게임 화면으로 이동</li>
              <li>${icon('check', 12)} 참가자 전원이 READY를 누르면 호스트가 시작할 수 있어요</li>
              <li>${icon('check', 12)} 판돈은 각자 로컬 칩에서 차감되고, 우승자가 판돈 전액 획득</li>
            </ul>
          </div>
        </div>
        ${UI.error ? `<div class="me-error" role="alert">${icon('close', 14)} ${esc(UI.error)}</div>` : ''}
        ${UI.joining ? `<div class="me-joining"><span class="wait-dots"><i></i><i></i><i></i></span> 방 ${esc(UI.codeInput)}에 입장하는 중…</div>` : ''}
      </div>
    </section>`;
  }

  // ---------------- ROOM LOBBY VIEW ----------------

  function lobbyHTML() {
    const room = UI.room;
    if (!room) return '';
    const g = gameOf(room.game);
    const myPid = Net.getPid();
    const iAmHost = Net.isHost();
    const me = room.players[myPid] || {};
    const humans = (room.order || Object.keys(room.players || {})).filter((id) => room.players[id]);
    const seats = [];
    for (let i = 0; i < room.maxPlayers; i++) seats.push(humans[i] ? room.players[humans[i]] : null);
    const guests = humans.filter((id) => id !== room.hostId);
    const allReady = guests.every((id) => room.players[id].ready);
    const canStart = (humans.length >= 2 || (room.fillBots && g.bots && room.maxPlayers >= 2)) && allReady && !UI.busy;
    const invite = Net.buildInviteUrl(room.code);
    const tp = UI.transport || Net.transport();

    const seatsHTML = seats
      .map((p, i) => {
        if (!p) {
          return `<div class="seat empty"><span class="seat-av empty">+</span><div class="seat-info"><b class="seat-name muted">빈 자리 ${i + 1}</b><span class="seat-title">${room.fillBots && g.bots ? '시작 시 AI 봇으로 채워짐' : '친구를 초대하세요'}</span></div></div>`;
        }
        const isMe = p.pid === myPid;
        const isHostP = p.pid === room.hostId;
        return `<div class="seat ${isMe ? 'me' : ''} ${p.ready || isHostP ? 'ready' : ''}">
          <span class="seat-av ring-${p.titleId || 'rookie'}">${esc(String(p.name || '?').slice(0, 1).toUpperCase())}</span>
          <div class="seat-info">
            <b class="seat-name">${esc(p.name)} ${isMe ? '<em class="lb-tag you">YOU</em>' : ''}${isHostP ? '<em class="lb-tag host">HOST</em>' : ''}</b>
            <span class="seat-title title-chip title-${p.titleId || 'rookie'}">${esc(p.titleText || '신입 도박사')}</span>
          </div>
          <span class="seat-state ${p.ready || isHostP ? 'on' : ''}">${isHostP ? '방장' : p.ready ? 'READY ✓' : '대기 중'}</span>
        </div>`;
      })
      .join('');

    return `
    <section class="multi screen-multi">
      ${gbarHTML()}
      <div class="room-wrap felt">
        <div class="room-top">
          <div class="room-codebox">
            <span class="rc-label en">ROOM CODE · 초대 코드</span>
            <span class="rc-code en tabular" id="roomCodeText">${esc(room.code)}</span>
          </div>
          <div class="room-gamebox" style="--accent:${g.accent}">
            <span class="rg-ic">${icon(g.icon, 22)}</span>
            <div><b class="en">${esc(g.en)}</b><small>${esc(g.kr)} · 최대 ${room.maxPlayers}인 · 판돈 ${fmt(room.ante)} CHIPS</small></div>
          </div>
          <span class="conn-badge ${tp === 'firebase' ? 'online' : 'local'}">${icon(tp === 'firebase' ? 'shield' : 'bolt', 12)} ${tp === 'firebase' ? 'ONLINE' : 'LOCAL'}</span>
        </div>

        <div class="room-invite">
          <span class="ri-label en">INVITE LINK</span>
          <input class="field-input ri-input" id="inviteLinkInput" readonly value="${esc(invite)}" aria-label="초대 링크">
          <button type="button" class="btn btn-ghost btn-sm" data-act="copy-code">${icon('copy', 14)} 코드 복사</button>
          <button type="button" class="btn btn-gold btn-sm" data-act="copy-link">${icon('link', 14)} 초대 링크 복사</button>
        </div>

        <div class="room-seats">${seatsHTML}</div>

        <div class="room-controls">
          <div class="room-ctrl-left">
            ${iAmHost ? `<button type="button" class="btn btn-ghost btn-sm" data-act="toggle-bots" ${!g.bots ? 'disabled' : ''}>${icon(g.bots ? 'dice' : 'lock', 14)} 빈 자리 AI 봇: <b>${room.fillBots ? 'ON' : 'OFF'}</b></button>` : ''}
            <span class="room-rule-note">${icon('shield', 12)} 호스트가 주사위·카드·탄창 순서를 권위 있게 관리해 모두가 같은 상태를 봅니다.</span>
          </div>
          <div class="room-ctrl-right">
            <button type="button" class="btn btn-ghost" data-act="leave">${icon('logout', 14)} ${iAmHost ? '방 닫고 나가기' : '방 나가기'}</button>
            ${
              iAmHost
                ? `<button type="button" class="btn btn-gold btn-lg room-start" data-act="start" ${canStart ? '' : 'disabled'}>게임 시작 ${icon('arrowRight', 15)}</button>`
                : `<button type="button" class="btn ${me.ready ? 'btn-gold' : 'btn-gold'} btn-lg room-ready" data-act="ready">${icon(me.ready ? 'check' : 'bolt', 15)} ${me.ready ? 'READY ✓ — 준비 완료' : 'READY — 준비하기'}</button>`
            }
          </div>
        </div>
        <p class="room-hintline">${iAmHost ? (allReady ? '모든 참가자가 준비됐어요! [게임 시작]을 눌러 주세요.' : '친구가 READY를 누르면 시작할 수 있어요. (혼자라면 AI 봇을 켜고 시작!)') : (me.ready ? '방장이 시작하길 기다리는 중…' : '[READY — 준비하기]를 눌러 주세요!')}</p>
      </div>
    </section>`;
  }

  function render() {
    if (!scope.alive) return;
    if (!UI.booted) {
      root.innerHTML = `<section class="multi screen-multi">${gbarHTML()}<div class="multi-entry felt"><div class="mp-loading">연결 확인 중…</div></div></section>`;
      return;
    }
    root.innerHTML = UI.view === 'lobby' && UI.room ? lobbyHTML() : entryHTML();
    const inp = root.querySelector('#meCodeInput');
    if (inp && UI.view === 'entry') {
      inp.addEventListener('input', () => {
        inp.value = inp.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
        UI.codeInput = inp.value;
      });
      inp.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') doJoin(inp.value);
      });
    }
  }

  // ---------------- ACTIONS ----------------

  async function doCreate() {
    if (UI.busy) return;
    UI.busy = true;
    UI.error = '';
    render();
    const g = gameOf(UI.gameId);
    const maxP = UI.maxByGame[g.id] || g.defaultMax;
    const t = state.titleInfo();
    const res = await Net.createRoom({
      game: g.id,
      name: state.nickname,
      titleId: t.id,
      titleText: t.text,
      maxPlayers: maxP,
      fillBots: g.bots ? UI.fillBots : false,
      ante: g.ante,
      config: g.livesOptions ? { lives: UI.lives } : {},
    });
    UI.busy = false;
    if (!res || !res.ok) {
      UI.error = (res && res.error) || '방을 만들지 못했어요.';
      audio.error();
      render();
      return;
    }
    audio.cashout();
    fx.coinsFrom(fx.w / 2, fx.h * 0.5, '#chipPill', 10);
    toast(`친구 방 생성! 코드 ${res.code} — 초대 링크를 공유하세요`, 'gold', 2600);
    try {
      history.replaceState(null, '', Net.buildInviteUrl(res.code) + '#/multi');
    } catch (_) {}
    lastRoomSig = '';
    navigating = false;
    subscribeRoom();
    onRoom(Net.getRoom());
  }

  async function doJoin(codeRaw) {
    if (UI.joining || UI.busy) return;
    const code = String(codeRaw || '').trim().toUpperCase();
    UI.codeInput = code;
    if (!/^[A-Z0-9]{4}$/.test(code)) {
      UI.error = '4자리 방 코드를 입력해 주세요. (예: ABCD)';
      audio.error();
      render();
      return;
    }
    UI.joining = true;
    UI.error = '';
    render();
    const t = state.titleInfo();
    const res = await Net.joinRoom(code, { name: state.nickname, titleId: t.id, titleText: t.text });
    UI.joining = false;
    if (!res || !res.ok) {
      UI.error = (res && res.error) || '입장하지 못했어요.';
      audio.error();
      render();
      return;
    }
    audio.chip();
    toast(`방 ${res.code}에 입장했어요!`, 'gold');
    try {
      history.replaceState(null, '', Net.buildInviteUrl(res.code) + '#/multi');
    } catch (_) {}
    lastRoomSig = '';
    navigating = false;
    subscribeRoom();
    onRoom(Net.getRoom());
  }

  async function doLeave() {
    const room = Net.getRoom();
    const code = room ? room.code : null;
    await Net.leaveRoom();
    if (code) resetMpKeys(code);
    cleanupSub();
    UI.view = 'entry';
    UI.room = null;
    lastRoomSig = '';
    UI.busy = false;
    audio.click();
    goLobbyClean();
  }

  async function copyText(text, label) {
    let ok = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        ok = true;
      }
    } catch (_) {}
    if (!ok) {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        ok = document.execCommand('copy');
        ta.remove();
      } catch (_) {}
    }
    audio.chip();
    toast(ok ? `${label} 복사됨!` : `${label}: ${text} (길게 눌러 복사)`, 'gold', 2200);
    if (ok) fx.burst(fx.w / 2, 90, { count: 14, colors: ['#ffe1a1', '#f2c46d', '#ffffff'], speed: [1.5, 5], gravity: 0.12 });
  }

  scope.on(root, 'click', (e) => {
    audio.unlock();
    const el = e.target.closest('[data-act]');
    if (!el || el.disabled) return;
    const act = el.getAttribute('data-act');
    const room = Net.getRoom();

    if (act === 'back') {
      audio.click();
      if (room && UI.view === 'lobby') {
        doLeave();
      } else {
        if (room) doLeave();
        else goLobbyClean();
      }
      return;
    }
    if (act === 'pick-game') {
      audio.click();
      UI.gameId = el.getAttribute('data-game');
      UI.error = '';
      const g = gameOf(UI.gameId);
      if (g.bots) UI.fillBots = true;
      render();
    } else if (act === 'pick-max') {
      audio.click();
      UI.maxByGame[UI.gameId] = Number(el.getAttribute('data-v'));
      render();
    } else if (act === 'pick-bots') {
      audio.click();
      UI.fillBots = el.getAttribute('data-v') === '1';
      render();
    } else if (act === 'pick-lives') {
      audio.click();
      UI.lives = Number(el.getAttribute('data-v'));
      render();
    } else if (act === 'create') {
      doCreate();
    } else if (act === 'join') {
      const inp = root.querySelector('#meCodeInput');
      doJoin(inp ? inp.value : UI.codeInput);
    } else if (act === 'copy-code') {
      if (room) copyText(room.code, '방 코드');
    } else if (act === 'copy-link') {
      if (room) copyText(Net.buildInviteUrl(room.code), '초대 링크');
    } else if (act === 'toggle-bots') {
      if (!room || !Net.isHost()) return;
      audio.click();
      Net.hostPatch({ fillBots: !room.fillBots });
    } else if (act === 'ready') {
      if (!room) return;
      const me = room.players[Net.getPid()];
      audio.click();
      Net.setReady(!(me && me.ready));
    } else if (act === 'start') {
      if (!room || !Net.isHost() || UI.busy) return;
      const g = gameOf(room.game);
      const humans = (room.order || []).filter((id) => room.players[id]);
      const guests = humans.filter((id) => id !== room.hostId);
      const allReady = guests.every((id) => room.players[id].ready);
      if (!allReady) return;
      if (humans.length < 2 && !(room.fillBots && g.bots && room.maxPlayers >= 2)) return;
      UI.busy = true;
      audio.cashout();
      render();
      Net.hostPatch({ status: 'playing', actions: {} });
    } else if (act === 'leave') {
      doLeave();
    }
  });

  // ---------------- BOOT ----------------

  (async () => {
    await Net.init();
    UI.transport = Net.transport();
    UI.booted = true;
    const activeRoom = Net.getRoom();
    if (activeRoom && Net.getCode() && activeRoom.status !== 'playing') {
      lastRoomSig = '';
      navigateToLobbyViewIfNeeded: {
        UI.view = 'lobby';
        UI.room = activeRoom;
      }
      subscribeRoom();
      onRoom(activeRoom);
      return;
    }
    if (activeRoom && activeRoom.status === 'playing') {
      ctx.go(`#/${activeRoom.game}?room=${activeRoom.code}`);
      return;
    }
    if (codeParam) {
      UI.codeInput = codeParam;
      doJoin(codeParam);
      return;
    }
    render();
  })();

  return {
    name: 'multi-lobby',
    destroy() {
      cleanupSub();
      scope.destroy();
    },
    debug() {
      return { screen: 'multi', view: UI.view, transport: UI.transport, code: Net.getCode(), room: Net.getRoom(), net: Net.debug() };
    },
  };
}
