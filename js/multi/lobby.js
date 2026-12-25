// BLUFF CLUB — MULTI entry + friend room lobby (#/multi, #/multi?room=CODE)

import { state } from '../core/state.js?v=3.5.2';
import { audio } from '../core/audio.js?v=3.5.2';
import { fx } from '../core/fx.js?v=3.5.2';
import { icon } from '../core/icons.js?v=3.5.2';
import { esc, fmt, createScope, clamp } from '../core/util.js?v=3.5.2';
import { toast } from '../core/ui.js?v=3.5.2';
import { Net } from './net.js?v=3.5.2';
import { resetMpKeys } from './common.js?v=3.5.2';
import { createMpChat } from './chat.js?v=3.5.2';
import { preloadSceneForMode } from '../game3d/scene.js?v=3.5.2';
import { disposeHomeStage } from '../game3d/home.js?v=3.5.2';
import { presenceBadgeHTML, updatePresenceBadges, subscribePresence, setPresenceStatus } from '../core/presence.js?v=3.5.2';
import { openFriendsModal, addFriendById, updateFriendBadges, refreshFriendsCache } from '../views/friends.js?v=3.5.2';
import { logEvent, socialMe, cancelDuelInvite } from '../core/social.js?v=3.5.2';

export const MP_GAMES = [
  {
    id: 'buckshot',
    en: 'BUCKSHOT ROULETTE 3D',
    kr: '벅샷 룰렛 3D',
    icon: 'shotgun',
    accent: '#6fb1ff',
    maxOptions: [2, 3, 4],
    defaultMax: 4,
    bots: true,
    ante: 250,
    desc: '2~4인 서바이벌! 자기 차례에 생존자 중 누구든(또는 자기 자신) 지목해 쏘고, 수갑·스틸칩도 대상을 찍어 사용합니다. 공탄으로 자신을 쏘면 추가 턴 — 최후의 1인이 판돈 전액 독식!',
    modes: [
      { id: 'full', icon: '\ud83d\udd25', label: '\ud83d\udd25 \ud480 \uac8c\uc784 (3\ub77c\uc6b4\ub4dc)', short: '\ud83d\udd25 \ud480 3R', desc: 'R1 3HP\u00b7\ub3c4\uad6c 2 \u2192 R2 5HP\u00b73 \u2192 R3 7HP\u00b74 \u00b7 \u22642HP \uc81c\uc138\ub3d9\uae30 \uc601\uad6c \uc815\uc9c0 + DOUBLE OR NOTHING' },
      { id: 'quick', icon: '\u26a1', label: '\u26a1 \ube60\ub978 \ub300\uc804 (1\ub77c\uc6b4\ub4dc)', short: '\u26a1 \ube60\ub978 1R', desc: '\ube60\ub974\uac8c \ud55c \ud310 \uc2b9\ubd80! 2 HP \u00b7 \ub3c4\uad6c 2\uac1c\uc758 \uc9e7\uc740 \ud55c \ub77c\uc6b4\ub4dc' },
      { id: 'survival', icon: '\u267e', label: '\u267e \uc5f0\uc18d \ube60\ub978 \ub300\uc804 (\uc11c\ubc14\uc774\ubc8c \ub9ac\ub9e4\uce58)', short: '\u267e \uc5f0\uc18d \ube60\ub978', desc: '\ube60\ub978 \ub300\uc804(1R)\uc744 \ucd5c\ud6c4\uc758 1\uc778\uc774 \ub0a8\uc744 \ub54c\uae4c\uc9c0 \uc5f0\uc18d \uc9c4\ud589 \u2192 \uc885\ub8cc \ud6c4 \ucc38\uac00\uc790 \uc804\uc6d0 [\ub2e4\uc74c \ud310 \uc218\ub77d] \uc2dc \uc989\uc2dc \ub2e4\uc74c \ud310 \uc790\ub3d9 \uc2dc\uc791 (1\uba85\uc774\ub77c\ub3c4 \uac70\uc808/\uc774\ud0c8 \uc2dc \ub85c\ube44 \ub300\uae30\uc2e4 \ubcf5\uadc0)' },
    ],
  },
];

function gameOf(id) {
  return MP_GAMES.find((g) => g.id === id) || MP_GAMES[0];
}

function modeBadgeText(mode) {
  if (mode === 'quick') return '빠른 대전 · 1R';
  if (mode === 'survival') return '연속 빠른 대전';
  return '풀 게임 · 3R';
}
function modeCls(mode) {
  return mode === 'quick' ? 'quick' : mode === 'survival' ? 'survival' : 'full';
}

const TIER_ANTE = { vip: 50000, high: 200000 };
const TIER_BADGE = { vip: 'VIP 50K', high: 'HIGH ROLLER 200K' };
const tierOfAnte = (a) => (Number(a) >= 200000 ? 'high' : Number(a) >= 50000 ? 'vip' : 'normal');
function tierAnteOf(g, UI) {
  const t = (UI && UI.tierByGame && UI.tierByGame[g.id]) || 'normal';
  return t === 'normal' ? g.ante : (TIER_ANTE[t] || g.ante);
}

export function mountMultiLobby(root, ctx, query = {}) {
  const scope = createScope();
  try {
    disposeHomeStage();
  } catch (_) {}
  const codeParam = String(query.room || '').trim().toUpperCase();

  const UI = {
    booted: false,
    view: 'entry', // entry | lobby
    transport: 'firebase',
    error: '',
    gameId: 'buckshot',
    maxByGame: {},
    modeByGame: { buckshot: 'full' },
    // v2.9 #34796: VIP 하이롤러 고액 테이블 입장료 티어 (normal / vip 50,000 / high 200,000)
    tierByGame: { buckshot: 'normal' },
    hardcore: false, // v2.7 #33618: hardcore (ammo hidden) room option
    fillBots: true,
    lives: 1,
    codeInput: codeParam,
    roomName: '',
    roomPass: '',
    passInput: '',
    busy: false,
    joining: false,
    room: null,
    copied: false,
    rooms: [],
    roomsLoaded: false,
    roomsLoading: false,
    roomsErr: '',
  };

  let roomsTimer = null;
  let roomsBusy = false;
  let duelAutoTimer = null;

  function roomsHTML() {
    if (UI.roomsErr && !UI.rooms.length) {
      return `<div class="me-rooms-empty warn">${icon('close', 13)} ${esc(UI.roomsErr)} <button type="button" class="me-room-retry" data-act="rooms-refresh">다시 시도</button></div>`;
    }
    if (!UI.roomsLoaded && UI.roomsLoading) {
      return `<div class="me-rooms-empty"><span class="wait-dots"><i></i><i></i><i></i></span> 열린 방을 찾는 중…</div>`;
    }
    if (!UI.rooms.length) {
      return `<div class="me-rooms-empty">${icon('door', 14)} 아직 열린 방이 없어요 — 왼쪽에서 첫 방을 만들어 보세요!</div>`;
    }
    return UI.rooms
      .map((r) => {
        const g = gameOf(r.game);
        const ago = Math.max(0, Math.round((Date.now() - (r.updatedAt || r.createdAt || Date.now())) / 1000));
        const spectate = !!r.playing || !!r.full;
        return `<button type="button" class="me-room ${r.full ? 'full' : ''} ${r.playing ? 'playing' : ''} ${tierOfAnte(r.ante) !== 'normal' ? 'tiered ' + tierOfAnte(r.ante) : ''}" data-act="join-room" data-code="${esc(r.code)}" data-locked="${r.hasPass ? '1' : '0'}" data-spectate="${spectate ? '1' : '0'}">
          <span class="me-room-code en tabular">${esc(r.code)}</span>
          <span class="me-room-info">
            <b>${esc(r.roomName || `${r.hostName || '?'}의 방`)}${r.hasPass ? ` <span class="me-room-lock" title="비밀번호 방">${icon('lock', 11)}</span>` : ''}${r.playing ? ' <em class="me-room-live">● 진행 중</em>' : ''}${tierOfAnte(r.ante) !== 'normal' ? ` <em class="me-room-tier ${tierOfAnte(r.ante)}">${icon('crown', 10)} ${TIER_BADGE[tierOfAnte(r.ante)]}</em>` : ''}</b>
            <small>${esc(g.kr)} · ${Number(r.count) || 1}/${Number(r.maxPlayers) || 2}인${r.spectators ? ` · ${icon('eye', 11)} ${r.spectators}명 관전 중` : ''} · 판돈 ${fmt(Number(r.ante) || 0)} CHIPS <em class="me-room-mode ${modeCls(r.mode)}">${modeBadgeText(r.mode)}</em></small>
          </span>
          <span class="me-room-side">
            <em class="en">${spectate ? '\ud83d\udc40 \uad00\uc804' : 'JOIN'}</em>
            <small>${ago < 60 ? `${ago}초 전` : `${Math.floor(ago / 60)}분 전`}</small>
          </span>
        </button>`;
      })
      .join('');
  }

  function paintRooms() {
    const el = root.querySelector('#meRoomList');
    if (el) el.innerHTML = roomsHTML();
  }

  async function loadRooms(manual = false) {
    if (roomsBusy || UI.view !== 'entry' || !scope.alive) return;
    roomsBusy = true;
    if (manual) { UI.roomsErr = ''; }
    UI.roomsLoading = true;
    if (!UI.roomsLoaded) paintRooms();
    try {
      const res = await Net.listRooms();
      if (!scope.alive) return;
      UI.rooms = (res && res.rooms) || [];
      UI.roomsErr = res && res.ok === false ? (res.error || '방 목록을 불러오지 못했어요.') : '';
      UI.roomsLoaded = true;
    } catch (_) {
      UI.roomsErr = '방 목록을 불러오지 못했어요.';
      UI.roomsLoaded = true;
    } finally {
      roomsBusy = false;
      UI.roomsLoading = false;
      paintRooms();
    }
  }

  function startRoomsPoll() {
    stopRoomsPoll();
    roomsTimer = setInterval(() => { if (UI.view === 'entry') loadRooms(false); }, 2200);
  }
  function stopRoomsPoll() {
    if (roomsTimer) clearInterval(roomsTimer);
    roomsTimer = null;
  }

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
    if (!room || !room.code) {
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
        setPresenceStatus('playing', room.code);
        ctx.go(`#/${room.game}?room=${room.code}`);
      }
      return;
    }
    // v2.2 duel room: as soon as the challenged friend joins, the host starts the 1v1 immediately
    if (room.config && room.config.duel && Net.isHost() && room.status === 'lobby' && !duelAutoTimer) {
      const humans = (room.order || Object.keys(room.players || {})).filter((id) => room.players[id]);
      if (humans.length >= 2) {
        duelAutoTimer = setTimeout(() => {
          duelAutoTimer = null;
          if (!scope.alive) return;
          const cur = Net.getRoom();
          if (cur && cur.code === room.code && cur.status === 'lobby' && Net.isHost()) Net.hostPatch({ status: 'playing', actions: {} });
        }, 650);
      }
    }
    if (lobbyChat) { try { lobbyChat.widget.update(room); } catch (_) {} }
    // v2.4: chat messages must NOT rebuild the whole lobby DOM (keeps the chat input focused)
    const sig = JSON.stringify(Object.assign({}, room, { chat: undefined }));
    if (sig === lastRoomSig) return;
    lastRoomSig = sig;
    stopRoomsPoll();
    setPresenceStatus('room', room.code);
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
      <span class="gbar-presence" id="multiPresence">${presenceBadgeHTML()}</span>
      <span class="gbar-chips">${icon('coin', 13)} <b class="tabular">${fmt(state.chips)}</b></span>
    </div>`;
  }

  // ---------------- ENTRY VIEW ----------------

  function entryHTML() {
    const g = gameOf(UI.gameId);
    const maxP = UI.maxByGame[g.id] || g.defaultMax;
    const effAnte = tierAnteOf(g, UI);
    const tp = UI.transport;
    const gameTiles = MP_GAMES.map(
      (x) => `<button type="button" class="me-gtile ${x.id === UI.gameId ? 'active' : ''}" data-act="pick-game" data-game="${x.id}" style="--accent:${x.accent}">
        <span class="me-gtile-ic">${icon(x.icon, 20)}</span>
        <span class="me-gtile-txt"><b class="en">${esc(x.en)}</b><small>${esc(x.kr)} · ${x.maxOptions[0]}~${x.maxOptions[x.maxOptions.length - 1]}인 · 일반 ${fmt(x.ante)} ~ VIP 200K</small></span>
      </button>`
    ).join('');
    const maxSeg = g.maxOptions
      .map((n) => `<button type="button" class="seg-btn ${maxP === n ? 'active' : ''}" data-act="pick-max" data-v="${n}"><b>${n}인</b></button>`)
      .join('');
    return `
    <section class="multi screen-multi">
      ${gbarHTML()}
      <div class="multi-entry felt">
        <div class="me-hint">${icon('help', 13)} <span>방을 만들고 4자리 코드나 초대 링크를 친구에게 보내면, 다른 기기에서도 실시간으로 함께 플레이! <b>2~4인 서바이벌 벅샷 룰렛</b> — 호스트가 탄창 순서를 관리합니다.</span></div>
        <div class="me-grid">
          <div class="me-panel">
            <h2 class="me-title en">CREATE ROOM <span>친구 방 만들기</span></h2>
            <div class="me-games">${gameTiles}</div>
            <p class="me-gdesc">${esc(g.desc)}</p>
            <div class="me-row">
              <span class="setup-label">방 이름 <small>(선택)</small></span>
              <input class="field-input me-roomname" id="meRoomName" maxlength="20" placeholder="예: 승민의 1v1" autocomplete="off" value="${esc(UI.roomName)}" aria-label="방 이름 (선택)">
            </div>
            <div class="me-row">
              <span class="setup-label">방 비밀번호 <small>(선택)</small></span>
              <input class="field-input me-roompass" id="meRoomPass" maxlength="12" placeholder="비워두면 공개 방" autocomplete="off" value="${esc(UI.roomPass)}" aria-label="방 비밀번호 (선택)">
            </div>
            <div class="me-row">
              <span class="setup-label">최대 인원</span>
              <div class="seg me-maxseg">${maxSeg}</div>
            </div>
            ${
              g.modes
                ? `<div class="me-row me-moderow">
                    <span class="setup-label">게임 모드</span>
                    <div class="seg me-modeseg">
                      ${g.modes.map((m) => `<button type="button" class="seg-btn ${(UI.modeByGame[g.id] || 'full') === m.id ? 'active' : ''}" data-act="pick-mode" data-v="${m.id}" title="${esc(m.desc)}"><b>${m.label}</b><small>${esc(m.desc)}</small></button>`).join('')}
                    </div>
                  </div>`
                : ''
            }
            ${
              g.modes
                ? `<div class="me-row me-hcrow">
                    <span class="setup-label">하드코어 <small>(탄약 비표시)</small></span>
                    <div class="seg">
                      <button type="button" class="seg-btn ${UI.hardcore ? 'active' : ''}" data-act="pick-hardcore" data-v="1"><b>ON</b><small>LIVE/BLANK 개수 숨김 — 첫 공개만 보고 암산</small></button>
                      <button type="button" class="seg-btn ${!UI.hardcore ? 'active' : ''}" data-act="pick-hardcore" data-v="0"><b>OFF</b><small>일반 표시</small></button>
                    </div>
                  </div>`
                : ''
            }
            <div class="me-row">
              <span class="setup-label">TABLE STAKES <small>입장료 티어</small></span>
              <div class="seg me-tierseg">
                ${[{ id: 'normal', en: 'GENERAL', kr: '일반', ante: g.ante }, { id: 'vip', en: 'VIP 50K', kr: 'VIP 하이롤러', ante: 50000 }, { id: 'high', en: 'HIGH ROLLER 200K', kr: '하이롤러', ante: 200000 }].map((t) => {
                  const afford = state.chips >= t.ante;
                  const on = (UI.tierByGame[g.id] || 'normal') === t.id;
                  return `<button type="button" class="seg-btn me-tier-btn ${on ? 'active' : ''} ${t.id !== 'normal' ? 'tier-' + t.id : ''}" data-act="pick-tier" data-v="${t.id}" ${afford ? '' : 'disabled aria-disabled="true"'}>
                    <b class="en">${t.en}${afford ? '' : ' ' + icon('lock', 10)}</b><small>${t.kr} · ${fmt(t.ante)}</small>
                  </button>`;
                }).join('')}
              </div>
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
            <div class="me-create-info"><span>${icon('coin', 13)} 판돈 <b class="tabular">${fmt(effAnte)}</b> CHIPS / 1인</span><span>최후의 1인 승자 독식${tierOfAnte(effAnte) !== 'normal' ? ` · ${maxP}인 풀 <b class="tabular">${fmt(effAnte * maxP)}</b>` : ''}</span></div>
            ${state.chips < effAnte ? `<div class="me-poor" id="mePoorNote">${icon('lock', 13)} 보유 칩 부족 — 입장료 <b class="tabular">${fmt(effAnte)}</b> CHIPS가 필요합니다 (보유 ${fmt(state.chips)} CHIPS). 티어를 낮춰 주세요.</div>` : ''}
            <button type="button" class="btn btn-gold btn-lg btn-block me-create-btn" data-act="create" ${UI.busy || state.chips < effAnte ? 'disabled' : ''}>${UI.busy ? '방 만드는 중…' : `CREATE ROOM ${icon('arrowRight', 15)}`}</button>
          </div>

          <div class="me-panel">
            <h2 class="me-title en">JOIN BY CODE <span>코드로 입장</span></h2>
            <p class="me-desc">친구에게 받은 4자리 코드를 입력하세요. 초대 링크로 들어오면 자동으로 입장됩니다.</p>
            <div class="me-code">
              <input class="field-input me-codein en tabular" id="meCodeInput" maxlength="4" placeholder="ABCD" autocomplete="off" spellcheck="false" aria-label="4자리 방 코드" value="${esc(UI.codeInput || '')}" ${UI.joining ? 'disabled' : ''}>
              <button type="button" class="btn btn-gold btn-lg" data-act="join" ${UI.joining ? 'disabled' : ''}>${UI.joining ? '입장 중…' : `입장하기 ${icon('arrowRight', 15)}`}</button>
            </div>
            <div class="me-passrow">
              <input class="field-input me-passin" id="mePassInput" maxlength="12" placeholder="방 비밀번호 (비밀번호 방만)" autocomplete="off" aria-label="방 비밀번호" value="${esc(UI.passInput || '')}" ${UI.joining ? 'disabled' : ''}>
            </div>
            <div class="me-conn">
              <span class="conn-badge ${tp === 'firebase' ? 'online' : 'local'}">${icon(tp === 'firebase' ? 'shield' : 'bolt', 12)} ${tp === 'firebase' ? 'ONLINE · 실시간 동기화' : 'LOCAL · 같은 브라우저 탭끼리 연결'}</span>
              <p class="me-conn-note">${tp === 'firebase' ? '4자리 코드 하나로 다른 기기·다른 장소에서도 함께 플레이할 수 있어요.' : '서버에 연결되지 않아 지금은 같은 브라우저의 다른 탭끼리만 연결됩니다. 온라인이 되면 자동으로 실시간 모드로 동작해요.'}</p>
            </div>
            <ul class="me-tips">
              <li>${icon('check', 12)} 2~4인 서바이벌 — 자기 차례에 생존자 누구든 지목해 쏘기</li>
              <li>${icon('check', 12)} 공탄으로 자신을 쏘면 추가 턴 · 수갑·스틸칩도 대상 지정</li>
              <li>${icon('check', 12)} 최후의 1인이 판돈 전액 독식 (판돈은 각자 로컬 칩에서 차감)</li>
            </ul>
          </div>
        </div>
        ${UI.error ? `<div class="me-error" role="alert">${icon('close', 14)} ${esc(UI.error)}</div>` : ''}
        ${UI.joining ? `<div class="me-joining"><span class="wait-dots"><i></i><i></i><i></i></span> 방 ${esc(UI.codeInput)}에 입장하는 중…</div>` : ''}
        <div class="me-rooms" id="meRooms">
          <div class="me-rooms-head">
            <h2 class="me-title en">OPEN ROOMS <span>열린 방 목록 · 자동 새로고침</span></h2>
            <div class="me-rooms-acts">
              <button type="button" class="btn btn-ghost btn-sm me-friends-btn" id="meFriendsBtn">${icon('users', 13)} 친구 · 대결 <span class="friend-req-badge" data-friend-req-badge></span></button>
              <button type="button" class="btn btn-ghost btn-sm me-rooms-refresh" data-act="rooms-refresh">${icon('refresh', 13)} 새로고침</button>
            </div>
          </div>
          <div class="me-room-list" id="meRoomList">${roomsHTML()}</div>
        </div>
      </div>
    </section>`;
  }

  // ---------------- ROOM LOBBY VIEW ----------------

  function lobbyHTML() {
    const room = UI.room;
    if (!room) return '';
    // v2.7 #33323: warm the multiplayer GLB cache while everyone waits in the room
    if (room.game === 'buckshot' && room.status === 'lobby') { try { preloadSceneForMode('multi'); } catch (_) {} }
    const g = gameOf(room.game);
    const myPid = Net.getPid();
    const iAmHost = Net.isHost();
    const me = room.players[myPid] || {};
    const humans = (room.order || Object.keys(room.players || {})).filter((id) => room.players[id]);
    const seats = [];
    for (let i = 0; i < room.maxPlayers; i++) seats.push(humans[i] ? room.players[humans[i]] : null);
    const guests = humans.filter((id) => id !== room.hostId);
    const allReady = guests.every((id) => room.players[id].ready);
    const hostAfford = state.chips >= (Number(room.ante) || 0);
    const canStart = (humans.length >= 2 || (room.fillBots && g.bots && room.maxPlayers >= 2)) && allReady && !UI.busy && hostAfford;
    const rTier = tierOfAnte(room.ante);
    const invite = Net.buildInviteUrl(room.code);
    const tp = UI.transport || Net.transport();

    const seatsHTML = seats
      .map((p, i) => {
        if (!p) {
          return `<div class="seat empty"><span class="seat-av empty">+</span><div class="seat-info"><b class="seat-name muted">빈 자리 ${i + 1}</b><span class="seat-title">${room.fillBots && g.bots ? '시작 시 AI 봇으로 채워짐' : '친구를 초대하세요'}</span></div></div>`;
        }
        const isMe = p.pid === myPid;
        const isHostP = p.pid === room.hostId;
        const myUid = socialMe().id;
        const showAdd = !isMe && p.uid && p.uid !== myUid;
        return `<div class="seat ${isMe ? 'me' : ''} ${p.ready || isHostP ? 'ready' : ''}">
          <span class="seat-av ring-${p.titleId || 'rookie'}">${esc(String(p.name || '?').slice(0, 1).toUpperCase())}</span>
          <div class="seat-info">
            <b class="seat-name">${esc(p.name)} ${isMe ? '<em class="lb-tag you">YOU</em>' : ''}${isHostP ? '<em class="lb-tag host">HOST</em>' : ''}</b>
            <span class="seat-title title-chip title-${p.titleId || 'rookie'}">${esc(p.titleText || '신입 도박사')}</span>
          </div>
          ${showAdd ? `<button type="button" class="seat-addfr" data-act="add-friend" data-id="${esc(p.uid)}" data-name="${esc(p.name)}" title="친구 추가">+ 친구</button>` : ''}
          <span class="seat-state ${p.ready || isHostP ? 'on' : ''}">${isHostP ? '방장' : p.ready ? 'READY' : '대기 중'}</span>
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
            ${room.roomName ? `<span class="rc-name">${esc(room.roomName)}${room.roomPass ? ` ${icon('lock', 11)}` : ''}</span>` : ''}
          </div>
          <div class="room-gamebox" style="--accent:${g.accent}">
            <span class="rg-ic">${icon(g.icon, 22)}</span>
            <div><b class="en">${esc(g.en)}</b><small>${esc(g.kr)} · 최대 ${room.maxPlayers}인 · 판돈 ${fmt(room.ante)} CHIPS${rTier !== 'normal' ? ` · 우승자 독식 풀 ${fmt((Number(room.ante) || 0) * Math.max(2, humans.length))}` : ''}</small></div>
            ${rTier !== 'normal' ? `<span class="room-tier-badge ${rTier}" title="VIP 고액 테이블 — 최후의 1인 승자 독식">${icon('crown', 12)} ${TIER_BADGE[rTier]}</span>` : ''}
            <span class="room-mode-badge ${modeCls(room.config && room.config.mode)}" title="게임 모드">${modeBadgeText(room.config && room.config.mode)}${room.config && room.config.hardcore ? ' · 하드코어(탄약 비표시)' : ''}</span>
          </div>
          <span class="room-count-badge" id="roomCountBadge" title="현재 이 방에 참가 중인 인원 (실시간)"><i class="pb-dot"></i><b class="tabular">${humans.length}</b>명 참가 중</span>
          <span class="conn-badge ${tp === 'firebase' ? 'online' : 'local'}">${icon(tp === 'firebase' ? 'shield' : 'bolt', 12)} ${tp === 'firebase' ? 'ONLINE' : 'LOCAL'}</span>
        </div>

        ${room.config && room.config.duel ? `<div class="room-duelwait">${icon('shotgun', 15)} <span>${iAmHost ? `<b>${esc(room.config.duelName || '친구')}</b>님에게 1v1 대결 신청을 보냈어요 — 수락을 기다리는 중…` : '1v1 대결 방입니다 — 곧 자동으로 게임이 시작됩니다!'}</span></div>` : ''}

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
            <span class="room-rule-note">${icon('shield', 12)} 호스트가 탄창 순서를 관리합니다 · 2~4인 서바이벌 · 최후의 1인 판돈 독식</span>
          </div>
          <div class="room-ctrl-right">
            <button type="button" class="btn btn-ghost" data-act="leave">${icon('logout', 14)} ${iAmHost ? '방 닫고 나가기' : '방 나가기'}</button>
            ${
              Net.getSpectator()
                ? `<span class="room-spectator-tag en">${icon('eye', 14)} SPECTATOR · 관전자로 대기 중 — 게임이 시작되면 자동으로 관전 화면으로 이동합니다</span>`
                : iAmHost
                ? `<button type="button" class="btn btn-gold btn-lg room-start" data-act="start" ${canStart ? '' : 'disabled'}>게임 시작 ${icon('arrowRight', 15)}</button>`
                : `<button type="button" class="btn ${me.ready ? 'btn-gold' : 'btn-gold'} btn-lg room-ready" data-act="ready">${icon(me.ready ? 'check' : 'bolt', 15)} ${me.ready ? 'READY — 준비 완료' : 'READY — 준비하기'}</button>`
            }
          </div>
        </div>
        <p class="room-hintline">${iAmHost ? (!hostAfford ? `${icon('lock', 12)} 보유 칩 부족 — 이 테이블 입장료 ${fmt(Number(room.ante) || 0)} CHIPS가 필요합니다 (보유 ${fmt(state.chips)} CHIPS).` : allReady ? '모든 참가자가 준비됐어요! [게임 시작]을 눌러 주세요.' : '친구가 READY를 누르면 시작할 수 있어요. (혼자라면 AI 봇을 켜고 시작!)') : (me.ready ? '방장이 시작하길 기다리는 중…' : '[READY — 준비하기]를 눌러 주세요!')}</p>
      </div>
    </section>`;
  }

  function render() {
    if (!scope.alive) return;
    if (!UI.booted) {
      root.innerHTML = `<section class="multi screen-multi">${gbarHTML()}<div class="multi-entry felt"><div class="mp-loading">연결 확인 중…</div></div></section>`;
      return;
    }
    root.innerHTML = UI.view === 'lobby' && UI.room && UI.room.code ? lobbyHTML() : entryHTML();
    if (lobbyChat) {
      if (UI.view === 'lobby' && UI.room && UI.room.code) {
        if (lobbyChat.hostEl.parentNode !== root) root.appendChild(lobbyChat.hostEl);
        lobbyChat.widget.update(UI.room);
      } else if (lobbyChat.hostEl.parentNode) {
        lobbyChat.hostEl.parentNode.removeChild(lobbyChat.hostEl);
      }
    }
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
    const rn = root.querySelector('#meRoomName');
    if (rn) rn.addEventListener('input', () => { UI.roomName = rn.value.slice(0, 20); });
    const rp = root.querySelector('#meRoomPass');
    if (rp) rp.addEventListener('input', () => { UI.roomPass = rp.value.slice(0, 12); });
    const pp = root.querySelector('#mePassInput');
    if (pp) {
      pp.addEventListener('input', () => { UI.passInput = pp.value.slice(0, 12); });
      pp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { const ci = root.querySelector('#meCodeInput'); doJoin(ci ? ci.value : UI.codeInput); } });
    }
  }

  // ---------------- ACTIONS ----------------

  async function doCreate() {
    if (UI.busy) return;
    const g0 = gameOf(UI.gameId);
    const effAnte0 = tierAnteOf(g0, UI);
    if (state.chips < effAnte0) {
      UI.error = `보유 칩 부족 — 입장료 ${fmt(effAnte0)} CHIPS가 필요합니다 (보유 ${fmt(state.chips)} CHIPS).`;
      audio.error();
      render();
      return;
    }
    UI.busy = true;
    UI.error = '';
    render();
    const g = gameOf(UI.gameId);
    const maxP = UI.maxByGame[g.id] || g.defaultMax;
    const t = state.titleInfo();
    const effAnte = tierAnteOf(g, UI);
    const stakeTier = tierOfAnte(effAnte);
    const res = await Net.createRoom({
      game: g.id,
      name: state.nickname,
      titleId: t.id,
      titleText: t.text,
      uid: socialMe().id,
      maxPlayers: maxP,
      fillBots: g.bots ? UI.fillBots : false,
      ante: effAnte,
      roomName: UI.roomName || '',
      roomPass: UI.roomPass || '',
      config: Object.assign({}, g.livesOptions ? { lives: UI.lives } : {}, g.modes ? { mode: UI.modeByGame[g.id] || 'full', hardcore: !!UI.hardcore, tier: stakeTier } : {}),
    });
    UI.busy = false;
    if (!res || !res.ok) {
      UI.error = (res && res.error) || '방을 만들지 못했어요.';
      audio.error();
      render();
      return;
    }
    try { logEvent('room_create', `방 ${res.code} 생성 · ${g.kr} · ${maxP}인`); } catch (_) {}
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
    const passEl = root.querySelector('#mePassInput');
    const pass = passEl ? passEl.value : UI.passInput || '';
    UI.passInput = pass;
    const res = await Net.joinRoom(code, {
      name: state.nickname, titleId: t.id, titleText: t.text, uid: socialMe().id, pass,
      // v2.9 #34796: VIP / HIGH ROLLER 입장료 부족 시 입장 차단 (관전은 무료)
      checkAnte: (room) => {
        const a = Number(room && room.ante) || 0;
        if (state.chips < a) return `보유 칩 부족 — 이 테이블 입장료 ${fmt(a)} CHIPS가 필요합니다 (보유 ${fmt(state.chips)} CHIPS).`;
        return null;
      },
    });
    UI.joining = false;
    if (!res || !res.ok) {
      UI.error = (res && res.error) || '입장하지 못했어요.';
      audio.error();
      render();
      const pe = root.querySelector('#mePassInput');
      if (pe && /비밀번호/.test(UI.error)) { try { pe.focus(); } catch (_) {} }
      return;
    }
    try { logEvent('room_join', `방 ${res.code} 입장${res.spectator ? ' (관전)' : ''}`); } catch (_) {}
    audio.chip();
    toast(res.spectator ? `방 ${res.code} 관전 모드로 입장 — 실시간 테이블을 지켜봅니다!` : `방 ${res.code}에 입장했어요!`, 'gold');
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
    if (room && room.config && room.config.duel && room.config.duelWith && Net.isHost()) {
      try { cancelDuelInvite(room.config.duelWith); } catch (_) {}
    }
    if (duelAutoTimer) { clearTimeout(duelAutoTimer); duelAutoTimer = null; }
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
    if (e.target.closest('#meFriendsBtn')) {
      audio.click();
      openFriendsModal(ctx);
      return;
    }
    const addFr = e.target.closest('[data-act="add-friend"]');
    if (addFr) {
      audio.click();
      addFriendById(addFr.getAttribute('data-id'), addFr.getAttribute('data-name'), ctx);
      return;
    }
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
    } else if (act === 'pick-tier') {
      const tv = el.getAttribute('data-v');
      UI.tierByGame[UI.gameId] = ['normal', 'vip', 'high'].includes(tv) ? tv : 'normal';
      audio.click();
      render();
    } else if (act === 'pick-mode') {
      audio.click();
      const mv = el.getAttribute('data-v'); UI.modeByGame[UI.gameId] = ['full', 'quick', 'survival'].includes(mv) ? mv : 'full';
      render();
    } else if (act === 'pick-hardcore') {
      audio.click();
      UI.hardcore = el.getAttribute('data-v') === '1';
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
    } else if (act === 'join-room') {
      const c = el.getAttribute('data-code');
      const locked = el.getAttribute('data-locked') === '1';
      if (locked && !(UI.passInput || '').trim()) {
        audio.click();
        UI.codeInput = c || '';
        UI.error = `방 ${c}은(는) 비밀번호가 걸린 방이에요 — 방 비밀번호를 입력하고 [입장하기]를 눌러 주세요.`;
        render();
        const pe = root.querySelector('#mePassInput');
        if (pe) { try { pe.focus(); } catch (_) {} }
        return;
      }
      if (c) { audio.click(); doJoin(c); }
    } else if (act === 'rooms-refresh') {
      audio.click();
      loadRooms(true);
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
      if (state.chips < (Number(room.ante) || 0)) {
        audio.error();
        toast(`보유 칩 부족 — 입장료 ${fmt(Number(room.ante) || 0)} CHIPS가 필요합니다.`, 'warn', 2400);
        return;
      }
      UI.busy = true;
      audio.cashout();
      render();
      Net.hostPatch({ status: 'playing', actions: {} });
    } else if (act === 'leave') {
      doLeave();
    }
  });

  // v2.4 realtime waiting-room chat (rooms/{code}/chat) — persistent floating widget
  const lobbyChatHost = document.createElement('div');
  lobbyChatHost.className = 'mpchat-host';
  const lobbyChat = { hostEl: lobbyChatHost, widget: createMpChat({ host: lobbyChatHost, audio, variant: 'lobby' }) };

  // ---------------- BOOT ----------------

  (async () => {
    try {
      audio.startAmbience();
      audio.startHomeBgm();
    } catch (_) {}
    await Net.init();
    UI.transport = Net.transport();
    UI.booted = true;
    setPresenceStatus('room', Net.getCode() || '');
    const activeRoom = Net.getRoom();
    if (activeRoom && activeRoom.code && Net.getCode() && activeRoom.status !== 'playing') {
      lastRoomSig = '';
      navigateToLobbyViewIfNeeded: {
        UI.view = 'lobby';
        UI.room = activeRoom;
      }
      subscribeRoom();
      onRoom(activeRoom);
      return;
    }
    if (activeRoom && activeRoom.code && activeRoom.status === 'playing') {
      ctx.go(`#/${activeRoom.game}?room=${activeRoom.code}`);
      return;
    }
    if (codeParam) {
      UI.codeInput = codeParam;
      doJoin(codeParam);
      return;
    }
    render();
    loadRooms(false);
    startRoomsPoll();
    scope.on(document, 'visibilitychange', () => {
      if (document.visibilityState === 'visible' && UI.view === 'entry') loadRooms(false);
    });
  })();

  try { updatePresenceBadges(root); } catch (_) {}
  updateFriendBadges();
  refreshFriendsCache().then(() => updateFriendBadges()).catch(() => {});
  const offPresence = subscribePresence(() => { try { updatePresenceBadges(root); } catch (_) {} });
  scope.add(offPresence);

  return {
    name: 'multi-lobby',
    destroy() {
      stopRoomsPoll();
      if (duelAutoTimer) { clearTimeout(duelAutoTimer); duelAutoTimer = null; }
      cleanupSub();
      try { lobbyChat.widget.destroy(); } catch (_) {}
      scope.destroy();
    },
    debug() {
      return { screen: 'multi', view: UI.view, transport: UI.transport, code: Net.getCode(), room: Net.getRoom(), net: Net.debug() };
    },
  };
}
