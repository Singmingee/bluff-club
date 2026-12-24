// BLUFF CLUB v2.2 — FRIENDS panel + DIRECT DUEL invites (#27793)
// • Search players by nickname/handle → + 친구
// • Incoming requests: 수락 / 거절 · Friends list: live online dot + status (로비/대기실/게임 중)
// • 대결 신청: creates a private 1v1 room, sends /duels/{friend}/{me}; the recipient gets a crisp
//   top banner with [수락]/[거절]; accepting joins the room and the host auto-starts the 3D table.

import { icon } from '../core/icons.js?v=3.5.1';
import { esc, fmt, timeHM } from '../core/util.js?v=3.5.1';
import { openModal, toast } from '../core/ui.js?v=3.5.1';
import { Net } from '../multi/net.js?v=3.5.1';
import {
  socialMe,
  getFriends,
  sendFriendRequest,
  acceptFriendRequest,
  removeFriendEdge,
  searchUsers,
  sendDuelInvite,
  getDuelInvites,
  clearDuelInvite,
  cancelDuelInvite,
} from '../core/social.js?v=3.5.1';
import { getPresence, getOnline, subscribePresence, statusLabel, refreshPresenceNow } from '../core/presence.js?v=3.5.1';
import { avatarInnerHTML } from '../core/identity.js?v=3.5.1';

// ---- shared cache so lobby/room buttons can show live friend state ----
let friendsCache = {};
let friendsCacheAt = 0;
let incomingCount = 0;
let onFriendsChanged = null;

export function getFriendsCache() {
  return friendsCache;
}

export function setFriendsChangedHandler(fn) {
  onFriendsChanged = fn;
}

export async function refreshFriendsCache() {
  const me = socialMe();
  if (!me.id) return {};
  const f = await getFriends(me.id);
  friendsCache = f || {};
  friendsCacheAt = Date.now();
  incomingCount = Object.values(friendsCache).filter((x) => x && x.status === 'pending' && x.dir === 'in').length;
  try {
    updateFriendBadges();
  } catch (_) {}
  if (typeof onFriendsChanged === 'function') {
    try { onFriendsChanged(friendsCache); } catch (_) {}
  }
  return friendsCache;
}

export function incomingFriendCount() {
  return incomingCount;
}

export function updateFriendBadges() {
  document.querySelectorAll('[data-friend-req-badge]').forEach((el) => {
    el.textContent = incomingCount > 9 ? '9+' : String(incomingCount);
    el.classList.toggle('show', incomingCount > 0);
  });
}

// Send a friend request from any "+ 친구" button (leaderboard rows / multi room seats).
export async function addFriendById(id, name, ctx) {
  const res = await sendFriendRequest(id, name);
  if (res.ok) {
    try { ctx && ctx.audio && ctx.audio.chip(); } catch (_) {}
    toast(`${name || '플레이어'}님에게 친구 요청을 보냈어요!`, 'gold', 2200);
    refreshFriendsCache();
  } else {
    try { ctx && ctx.audio && ctx.audio.error(); } catch (_) {}
    toast(res.error || '친구 요청에 실패했어요.', 'warn', 2200);
  }
  return res;
}

function relOf(friends, id) {
  const f = friends && friends[id];
  if (!f) return 'none';
  if (f.status === 'accepted') return 'friend';
  return f.dir === 'in' ? 'incoming' : 'outgoing';
}

// ---------------- Direct duel ----------------

export async function sendDuelRequest(ctx, friendId, friendName) {
  const { state, audio } = ctx;
  const me = socialMe();
  if (!friendId || friendId === me.id) return false;
  const cur = Net.getRoom();
  if (cur && cur.status === 'playing') {
    toast('게임 중에는 대결 신청을 할 수 없어요.', 'warn');
    return false;
  }
  if (Net.getCode()) {
    try { await Net.leaveRoom(); } catch (_) {}
  }
  const t = state.titleInfo();
  const res = await Net.createRoom({
    game: 'buckshot',
    name: state.nickname,
    titleId: t.id,
    titleText: t.text,
    uid: me.id,
    maxPlayers: 2,
    fillBots: false,
    ante: 250,
    config: { duel: true, duelWith: friendId, duelName: friendName || '' },
  });
  if (!res || !res.ok) {
    toast((res && res.error) || '방을 만들지 못했어요.', 'warn');
    return false;
  }
  await sendDuelInvite(friendId, res.code);
  try { audio.cashout(); } catch (_) {}
  toast(`${friendName || '친구'}님에게 대결 신청을 보냈어요 — 수락을 기다리는 중!`, 'gold', 2600);
  ctx.go('#/multi?room=' + res.code);
  return true;
}

// ---------------- Friends modal ----------------

export function openFriendsModal(ctx) {
  if (!ctx || !ctx.state) return null;
  const { state, audio } = ctx;
  let query = '';
  let results = [];
  let searching = false;
  let timer = null;
  let disposed = false;

  const html = `
    <div class="fr-modal" id="frModal">
      <div class="fr-me" id="frMe"></div>
      <div class="fr-searchbox">
        <div class="fr-search">
          <input class="field-input" id="frSearchInput" maxlength="16" placeholder="닉네임 / 아이디로 친구 찾기" autocomplete="off" spellcheck="false" aria-label="친구 검색">
          <button type="button" class="btn btn-gold btn-sm" data-fr="search" id="frSearchBtn">${icon('magnifyingGlass', 13)} 검색</button>
        </div>
        <div class="fr-results" id="frResults"></div>
      </div>
      <div class="fr-section" id="frIncoming"></div>
      <div class="fr-section" id="frList"></div>
      <p class="adm-hint fr-hint">${icon('shield', 12)} 친구 목록은 계정에 저장되며, 접속 중인 친구에게는 초록 점과 함께 지금 상태(로비 · 대기실 · 게임 중)가 표시됩니다.</p>
    </div>`;

  const modal = openModal({
    title: `FRIENDS <span class="modal-kr">친구 · 대결 신청</span>`,
    sub: '닉네임으로 친구를 찾고, 온라인 친구에게 1v1 대결을 신청하세요.',
    html,
    panelCls: 'modal-friends',
    dismissible: true,
    actions: [{ label: '닫기', cls: 'btn-ghost' }],
    onClose() {
      disposed = true;
      if (timer) clearInterval(timer);
    },
  });
  if (!modal) return null;
  const back = modal.back;
  const q = (s) => back.querySelector(s);

  function el(sel) {
    return q(sel);
  }

  function meHTML() {
    const me = socialMe();
    const ti = state.titleInfo();
    const n = getOnline().length;
    return `<span class="fr-av ring-${ti.id}">${esc(String(state.nickname || '?').slice(0, 1).toUpperCase())}</span>
      <div class="fr-me-txt"><b>${esc(state.nickname)} <span class="title-chip title-${ti.id} sm">${esc(ti.text)}</span></b><small>내 아이디 <span class="tabular">${esc(me.id)}</span> · 현재 <b class="on-num tabular">${n}</b>명 접속 중</small></div>
      <span class="fr-onchip"><i class="pb-dot"></i> ONLINE</span>`;
  }

  function userRowHTML(u, friends, kind) {
    const rel = relOf(friends, u.id);
    const p = getPresence(u.id);
    const online = !!p && Date.now() - (Number(p.lastSeen) || 0) < 65000;
    let btn;
    if (kind === 'incoming') {
      btn = `<button type="button" class="btn btn-gold btn-sm" data-fr="accept" data-id="${esc(u.id)}" data-name="${esc(u.name)}">${icon('check', 12)} 수락</button><button type="button" class="btn btn-crimson btn-sm" data-fr="decline" data-id="${esc(u.id)}">거절</button>`;
    } else if (kind === 'outgoing') {
      btn = `<span class="fr-pending en">PENDING</span><button type="button" class="btn btn-ghost btn-sm" data-fr="cancel" data-id="${esc(u.id)}">취소</button>`;
    } else if (kind === 'friend') {
      btn = `${online ? `<button type="button" class="btn btn-gold btn-sm" data-fr="duel" data-id="${esc(u.id)}" data-name="${esc(u.name)}">${icon('shotgun', 12)} 대결 신청</button>` : ''}<button type="button" class="btn btn-ghost btn-sm" data-fr="remove" data-id="${esc(u.id)}" data-name="${esc(u.name)}">삭제</button>`;
    } else {
      if (rel === 'friend') btn = `<span class="fr-rel friend en">FRIEND</span>`;
      else if (rel === 'outgoing') btn = `<span class="fr-rel pending en">요청됨</span>`;
      else if (rel === 'incoming') btn = `<button type="button" class="btn btn-gold btn-sm" data-fr="accept" data-id="${esc(u.id)}" data-name="${esc(u.name)}">${icon('check', 12)} 수락</button>`;
      else btn = `<button type="button" class="btn btn-gold btn-sm" data-fr="add" data-id="${esc(u.id)}" data-name="${esc(u.name)}">+ 친구</button>`;
    }
    const statusTxt = kind === 'friend' ? (online ? statusLabel(p.status) + (p.roomCode ? ` · 방 ${p.roomCode}` : '') : '오프라인') : (online ? statusLabel(p.status) : '오프라인');
    return `<li class="fr-row ${kind}" data-fid="${esc(u.id)}">
      <span class="fr-dot ${kind === 'friend' ? (online ? 'online' : 'off') : 'none'}"></span>
      <span class="fr-av ring-${esc(u.titleId || 'rookie')}">${avatarInnerHTML(u)}</span>
      <div class="fr-info"><b>${esc(u.name)}</b><small>${esc(statusTxt)}</small></div>
      <div class="fr-acts">${btn}</div>
    </li>`;
  }

  function paintMe() {
    const m = el('#frMe');
    if (m) m.innerHTML = meHTML();
  }

  function paintResults() {
    const box = el('#frResults');
    if (!box) return;
    if (!query.trim()) {
      box.innerHTML = '';
      return;
    }
    if (searching) {
      box.innerHTML = `<div class="fr-empty"><span class="wait-dots"><i></i><i></i><i></i></span> 검색 중…</div>`;
      return;
    }
    if (!results.length) {
      box.innerHTML = `<div class="fr-empty">${icon('user', 14)} “${esc(query)}” 검색 결과가 없어요 — 닉네임을 정확히 확인해 주세요.</div>`;
      return;
    }
    box.innerHTML = `<div class="fr-sublabel en">SEARCH RESULTS · 검색 결과</div><ul class="fr-list">${results.map((u) => userRowHTML(u, friendsCache, 'search')).join('')}</ul>`;
  }

  function paintFriends() {
    const friends = friendsCache || {};
    const incoming = Object.values(friends).filter((f) => f && f.status === 'pending' && f.dir === 'in');
    const outgoing = Object.values(friends).filter((f) => f && f.status === 'pending' && f.dir === 'out');
    const accepted = Object.values(friends).filter((f) => f && f.status === 'accepted');
    const incEl = el('#frIncoming');
    if (incEl) {
      if (!incoming.length && !outgoing.length) incEl.innerHTML = '';
      else {
        incEl.innerHTML = `${incoming.length ? `<div class="fr-sublabel en">REQUESTS · 받은 친구 요청 <b class="fr-count tabular">${incoming.length}</b></div><ul class="fr-list">${incoming.map((f) => userRowHTML({ id: f.id, name: f.name || f.id }, friends, 'incoming')).join('')}</ul>` : ''}${outgoing.length ? `<div class="fr-sublabel en">SENT · 보낸 요청</div><ul class="fr-list">${outgoing.map((f) => userRowHTML({ id: f.id, name: f.name || f.id }, friends, 'outgoing')).join('')}</ul>` : ''}`;
      }
    }
    const listEl = el('#frList');
    if (listEl) {
      const sorted = accepted.slice().sort((a, b) => {
        const pa = getPresence(a.id), pb = getPresence(b.id);
        const oa = pa && Date.now() - (Number(pa.lastSeen) || 0) < 65000 ? 1 : 0;
        const ob = pb && Date.now() - (Number(pb.lastSeen) || 0) < 65000 ? 1 : 0;
        return ob - oa || String(a.name || '').localeCompare(String(b.name || ''));
      });
      listEl.innerHTML = `<div class="fr-sublabel en">MY FRIENDS · 내 친구 <b class="fr-count tabular">${accepted.length}</b></div>` + (sorted.length
        ? `<ul class="fr-list">${sorted.map((f) => userRowHTML({ id: f.id, name: f.name || f.id }, friends, 'friend')).join('')}</ul>`
        : `<div class="fr-empty">${icon('users', 15)} 아직 친구가 없어요 — 위에서 닉네임으로 찾아 + 친구를 눌러 보세요!</div>`);
    }
  }

  function paintAll() {
    if (disposed) return;
    paintMe();
    paintResults();
    paintFriends();
  }

  async function doSearch() {
    const inp = el('#frSearchInput');
    query = inp ? inp.value : '';
    if (!query.trim()) {
      results = [];
      paintResults();
      return;
    }
    searching = true;
    paintResults();
    try {
      results = await searchUsers(query);
    } catch (_) {
      results = [];
    }
    searching = false;
    paintResults();
  }

  async function reload() {
    await refreshFriendsCache();
    if (disposed) return;
    paintAll();
  }

  back.addEventListener('click', async (e) => {
    const tab = e.target.closest('[data-fr]');
    if (tab) {
      const act = tab.getAttribute('data-fr');
      const id = tab.getAttribute('data-id');
      const name = tab.getAttribute('data-name') || id;
      if (!id && act !== 'search') return;
      try { audio.click(); } catch (_) {}
      if (act === 'search') {
        doSearch();
      } else if (act === 'add') {
        const r = await sendFriendRequest(id, name);
        toast(r.ok ? `${name}님에게 친구 요청을 보냈어요!` : (r.error || '요청 실패'), r.ok ? 'gold' : 'warn');
        await reload();
      } else if (act === 'accept') {
        const ok = await acceptFriendRequest(id);
        toast(ok ? `${name}님과 친구가 되었어요!` : '수락에 실패했어요.', ok ? 'gold' : 'warn');
        if (ok) { try { audio.matchPing(); } catch (_) {} }
        await reload();
      } else if (act === 'decline' || act === 'remove' || act === 'cancel') {
        const ok = await removeFriendEdge(id);
        toast(ok ? (act === 'remove' ? `${name}님을 친구 목록에서 삭제했어요.` : '친구 요청을 정리했어요.') : '처리에 실패했어요.', ok ? '' : 'warn');
        await reload();
      } else if (act === 'duel') {
        modal.close();
        await sendDuelRequest(ctx, id, name);
        return;
      }
      return;
    }
  });

  const inp = el('#frSearchInput');
  if (inp) {
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        doSearch();
      }
    });
  }

  paintAll();
  refreshFriendsCache().then(paintAll).catch(() => {});
  const offPresence = subscribePresence(() => paintAll());
  timer = setInterval(() => { if (!disposed) paintAll(); }, 3500);
  const origClose = modal.close;
  return {
    close: () => {
      disposed = true;
      if (timer) clearInterval(timer);
      try { offPresence(); } catch (_) {}
      origClose();
    },
  };
}

// ---------------- Online users modal (click the presence pill) ----------------

export function openOnlineUsersModal(ctx) {
  if (!ctx || !ctx.state) return null;
  const { state, audio } = ctx;
  let disposed = false;
  let timer = null;

  const html = `
    <div class="online-modal" id="onlineModal">
      <div class="online-sum" id="onlineSum"></div>
      <ul class="fr-list online-list" id="onlineList"></ul>
      <p class="adm-hint fr-hint">${icon('shield', 12)} 실시간 접속 현황입니다 — 친구가 아니어도 [대결 신청]으로 바로 1v1 대결을 걸 수 있어요.</p>
    </div>`;

  const modal = openModal({
    title: `ONLINE <span class="modal-kr">접속 중인 유저</span>`,
    sub: '지금 접속해 있는 플레이어 — 친구 추가 · 대결 신청을 바로 보내세요.',
    html,
    panelCls: 'modal-online',
    dismissible: true,
    actions: [{ label: '닫기', cls: 'btn-ghost' }],
    onClose() {
      disposed = true;
      if (timer) clearInterval(timer);
      try { offPresence(); } catch (_) {}
    },
  });
  if (!modal) return null;
  const back = modal.back;
  const q = (s) => back.querySelector(s);
  const me = socialMe();
  let offPresence = () => {};

  function paint() {
    if (disposed) return;
    const list = getOnline();
    const playing = list.filter((p) => p && (p.status === 'playing' || p.status === 'game')).length;
    const sum = q('#onlineSum');
    if (sum) sum.innerHTML = `<i class="pb-dot"></i><b class="tabular">${list.length}</b>명 접속 중 <span class="pb-sep">·</span> <b class="tabular playing">${playing}</b>명 게임 중`;
    const ul = q('#onlineList');
    if (!ul) return;
    const friends = friendsCache || {};
    const rows = list.map((p) => {
      const isMe = p.id === me.id;
      const rel = relOf(friends, p.id);
      const stLabel = p.status === 'playing' || p.status === 'game' ? '게임 중' : p.status === 'room' ? '대기실' : '로비';
      const stCls = p.status === 'playing' || p.status === 'game' ? 'playing' : p.status === 'room' ? 'room' : 'lobby';
      let acts = '';
      if (isMe) acts = `<span class="fr-rel me">나</span>`;
      else {
        if (rel === 'none') acts += `<button type="button" class="btn btn-gold btn-sm" data-on-act="add" data-id="${esc(p.id)}" data-name="${esc(p.name)}">+ 친추</button>`;
        else if (rel === 'outgoing') acts += `<span class="fr-rel pending en">요청 보냄</span>`;
        else if (rel === 'incoming') acts += `<button type="button" class="btn btn-gold btn-sm" data-on-act="accept" data-id="${esc(p.id)}" data-name="${esc(p.name)}">${icon('check', 12)} 수락</button>`;
        else if (rel === 'friend') acts += `<span class="fr-rel friend en">${icon('check', 11)} 친구</span>`;
        const canDuel = p.status !== 'playing' && p.status !== 'game';
        acts += `<button type="button" class="btn ${canDuel ? 'btn-crimson' : 'btn-ghost'} btn-sm" data-on-act="duel" data-id="${esc(p.id)}" data-name="${esc(p.name)}" ${canDuel ? '' : 'disabled'}>${icon('shotgun', 12)} ${canDuel ? '대결 신청' : '게임 중'}</button>`;
      }
      // v2.3 #29782 (IMG_1117): clean 2-line structure — Row1 [Nickname · YOU · title badge], Row2 [@handle · status], right = actions
      return `<li class="fr-row online ${isMe ? 'me' : ''}" data-oid="${esc(p.id)}">
        <span class="fr-dot online"></span>
        <span class="fr-av ring-${esc(p.titleId || 'rookie')}">${avatarInnerHTML(p)}</span>
        <div class="fr-info">
          <b class="fr-name-line"><span class="fr-nick">${esc(p.name || '?')}</span>${isMe ? `<em class="lb-tag you">YOU</em>` : ''}${p.titleText ? `<span class="title-chip title-${esc(p.titleId || 'rookie')} sm">${esc(p.titleText)}</span>` : ''}</b>
          <small class="fr-sub-line en"><span class="fr-handle">@${esc(p.id)}</span><span class="fr-sep">·</span><span class="on-status ${stCls}">${stLabel}${p.roomCode ? ' · ' + esc(p.roomCode) : ''}</span>${p.statusMsg ? `<span class="fr-sep">·</span><span class="fr-statusmsg">${esc(p.statusMsg)}</span>` : ''}</small>
        </div>
        <div class="fr-acts">${acts}</div>
      </li>`;
    }).join('');
    ul.innerHTML = rows || `<li class="fr-empty">${icon('users', 15)} 지금 접속 중인 플레이어가 없어요.</li>`;
  }

  back.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-on-act]');
    if (!btn) return;
    const act = btn.getAttribute('data-on-act');
    const id = btn.getAttribute('data-id');
    const name = btn.getAttribute('data-name') || id;
    try { audio.click(); } catch (_) {}
    if (act === 'add') {
      const r = await sendFriendRequest(id, name);
      toast(r.ok ? `${name}님에게 친구 요청을 보냈어요!` : (r.error || '요청 실패'), r.ok ? 'gold' : 'warn');
      await refreshFriendsCache();
      paint();
    } else if (act === 'accept') {
      const ok = await acceptFriendRequest(id);
      toast(ok ? `${name}님과 친구가 되었어요!` : '수락에 실패했어요.', ok ? 'gold' : 'warn');
      await refreshFriendsCache();
      paint();
    } else if (act === 'duel') {
      modal.close();
      await sendDuelRequest(ctx, id, name);
    }
  });

  paint();
  refreshFriendsCache().then(paint).catch(() => {});
  offPresence = subscribePresence(() => paint());
  timer = setInterval(paint, 2000);
  return modal;
}

// ---------------- Global social watcher: friend request badge + duel invite banner ----------------

let watcherStarted = false;
let inviteSeenKey = '';
let duelBusy = false;

export function startSocialWatcher(ctx) {
  if (watcherStarted) return;
  watcherStarted = true;
  refreshFriendsCache();
  setInterval(() => { refreshFriendsCache().catch(() => {}); }, 7000);
  setInterval(() => { checkDuelInvites(ctx).catch(() => {}); }, 2500);
  setTimeout(() => checkDuelInvites(ctx).catch(() => {}), 1800);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      refreshFriendsCache().catch(() => {});
      checkDuelInvites(ctx).catch(() => {});
    }
  });
}

export function resetWatcherForTests() {
  watcherStarted = false;
  inviteSeenKey = '';
  duelBusy = false;
  const el = document.getElementById('duelInviteBanner');
  if (el) el.remove();
}

function hideDuelBanner() {
  const el = document.getElementById('duelInviteBanner');
  if (el) el.remove();
  inviteSeenKey = '';
}

async function checkDuelInvites(ctx) {
  if (duelBusy) return;
  const me = socialMe();
  if (!me.id) return;
  const cur = Net.getRoom();
  if (cur && cur.status === 'playing') {
    hideDuelBanner();
    return;
  }
  const invites = await getDuelInvites();
  const inv = invites[0];
  if (!inv) {
    hideDuelBanner();
    return;
  }
  const key = `${inv.from}:${inv.code}:${inv.at}`;
  if (key === inviteSeenKey && document.getElementById('duelInviteBanner')) return;
  inviteSeenKey = key;
  showDuelBanner(ctx, inv);
}

function showDuelBanner(ctx, inv) {
  let el = document.getElementById('duelInviteBanner');
  if (!el) {
    el = document.createElement('div');
    el.id = 'duelInviteBanner';
    el.className = 'duel-invite';
    document.body.appendChild(el);
  }
  el.innerHTML = `<span class="di-ic">${icon('shotgun', 18)}</span>
    <div class="di-txt"><b><span class="en">DUEL CHALLENGE</span> · 1v1 대결 신청!</b><span><b>${esc(inv.fromName || '친구')}</b>님이 당신에게 벅샷 룰렛 대결을 신청했어요. (방 코드 <span class="tabular">${esc(inv.code)}</span>)</span></div>
    <div class="di-acts">
      <button type="button" class="btn btn-gold btn-sm" data-duel-act="accept">${icon('check', 13)} 수락</button>
      <button type="button" class="btn btn-ghost btn-sm" data-duel-act="decline">거절</button>
    </div>`;
  if (ctx.audio) {
    try { ctx.audio.matchPing ? ctx.audio.matchPing() : ctx.audio.chip(); } catch (_) {}
  }
}

let duelClickBound = false;
export function bindDuelBanner(ctx) {
  if (duelClickBound) return;
  duelClickBound = true;
  document.addEventListener('click', async (e) => {
    const badge = e.target.closest && e.target.closest('[data-presence-badge]');
    if (badge) {
      if (ctx.audio) { try { ctx.audio.unlock(); ctx.audio.click(); } catch (_) {} }
      openOnlineUsersModal(ctx);
      return;
    }
    const btn = e.target.closest && e.target.closest('[data-duel-act]');
    if (!btn) return;
    const act = btn.getAttribute('data-duel-act');
    const el = document.getElementById('duelInviteBanner');
    if (!el) return;
    const inv = (await getDuelInvites())[0];
    if (ctx.audio) { try { ctx.audio.click(); } catch (_) {} }
    if (!inv) {
      el.remove();
      return;
    }
    if (act === 'decline') {
      await clearDuelInvite(inv.from);
      el.remove();
      inviteSeenKey = '';
      toast('대결 신청을 거절했어요.', '', 1800);
      return;
    }
    if (act === 'accept') {
      if (duelBusy) return;
      duelBusy = true;
      btn.disabled = true;
      await clearDuelInvite(inv.from);
      el.remove();
      inviteSeenKey = '';
      await finishDuelJoin(ctx, inv);
      duelBusy = false;
    }
  });
}

export async function finishDuelJoin(ctx, inv) {

  const { state, audio } = ctx;
  try {
    if (Net.getCode()) await Net.leaveRoom();
    await Net.init();
    const me = socialMe();
    const t = state.titleInfo();
    const res = await Net.joinRoom(inv.code, { name: state.nickname, titleId: t.id, titleText: t.text, uid: me.id });
    if (!res || !res.ok) {
      toast((res && res.error) || '대결 방에 입장하지 못했어요. (방이 이미 닫혔을 수 있어요)', 'warn', 2600);
      return false;
    }
    try { audio.cashout(); } catch (_) {}
    toast(`대결 수락! ${inv.fromName || '친구'}님의 방 ${inv.code}에 입장했어요.`, 'gold', 2400);
    ctx.go('#/multi?room=' + encodeURIComponent(inv.code));
    return true;
  } catch (e) {
    toast('대결 방에 입장하지 못했어요.', 'warn');
    return false;
  }
}

export { cancelDuelInvite };
