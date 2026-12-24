// BLUFF CLUB — realtime friend-room transport for MULTI (친구 방)
// Two interchangeable transports behind one API:
//   1) Firebase Realtime Database REST (same RTDB instance as Singmingee's other web games,
//      under its own `bluffClub/` namespace so nothing collides):
//        /bluffClub/rooms/{CODE}        — room doc (host-authoritative public state)
//        /bluffClub/priv/{CODE}/{PID}   — per-player secrets written by the host (dice, peek…)
//   2) BroadcastChannel fallback (same-browser tabs, offline) when Firebase is unreachable
//      or forced with `?net=local`.
// Host authority: only the host mutates game state; guests send intents via `actions/{pid}`.

const FB_BASE_DEFAULT = 'https://card-game-e5dc6-default-rtdb.firebaseio.com/bluffClub';
const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const POLL_MS = 480;
const ROOM_TTL = 60 * 60 * 1000;

const N = {
  transport: null,
  forced: null,
  code: null,
  room: null,
  priv: null,
  host: false,
  spectating: false,
  pid: null,
  listeners: new Set(),
  pollTimer: null,
  lastSig: '',
  lastSeenAt: 0,
  bc: null,
  bcName: '',
  hostLocal: null, // { room, priv: {} }
  heartbeatTimer: null,
  joinWaiters: [],
  mySeq: 0,
  closed: false,
  // v2.4: chat + fast-poll / priv-sync helpers
  privChain: Promise.resolve(),
  lastPrivPoll: 0,
  fastUntil: 0,
  pollInFlight: false,
  pollKick: null,
  clockOffset: 0, // v2.7 #33368: server clock offset for synchronized fireAt
};

const fb = fbRequest;

function rndHex(n) {
  try {
    const a = new Uint8Array(n);
    crypto.getRandomValues(a);
    return Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('');
  } catch (_) {
    let s = '';
    for (let i = 0; i < n; i++) s += Math.floor(Math.random() * 256).toString(16).padStart(2, '0');
    return s;
  }
}

function getPid() {
  if (N.pid) return N.pid;
  try {
    let p = sessionStorage.getItem('bluffclub.pid.v1');
    if (!p) {
      p = 'u' + rndHex(4);
      sessionStorage.setItem('bluffclub.pid.v1', p);
    }
    N.pid = p;
  } catch (_) {
    N.pid = 'u' + rndHex(4);
  }
  return N.pid;
}

export function fbBase() {
  const custom = typeof window !== 'undefined' && window.BLUFF_CLUB_FIREBASE_URL;
  if (custom) return String(custom).replace(/\/+$/, '') + '/bluffClub';
  return FB_BASE_DEFAULT;
}

// v3.4.2 #38373: exported so core/storage.js can reuse the same RTDB REST helper for the shared account credential record
// v3.4.3 #38499: hardened — 12 s timeout · AbortController-less browsers fall back to Promise.race · GET retries 3× (350 ms · 900 ms)
// · retries drop `cache: 'no-store'` and append a ?t= cache-buster (some Samsung Internet / in-app webviews fail the
// no-store + CORS combination) · the real failure reason (err.name / err.message / HTTP status) is logged and attached
// to the thrown error as `.reason` so callers never report a bare "network error".
function _fbFailReason(e) {
  if (!e) return 'unknown';
  if (e.name === 'AbortError' || e.name === 'TimeoutError') return 'timeout';
  if (e.name === 'HttpError') return 'http ' + e.status;
  return (e.name || 'Error') + ': ' + (e.message || String(e));
}
const _fbSleep = (ms) => new Promise((r) => setTimeout(r, ms));
export async function fbRequest(method, path, body, opts) {
  const m = String(method || 'GET').toUpperCase();
  const isGet = m === 'GET';
  const o = opts || {};
  const timeoutMs = Number(o.timeoutMs) > 0 ? Number(o.timeoutMs) : 12000;
  const tries = isGet ? Math.max(1, Number(o.tries) || 3) : 1;
  const retryDelays = [350, 900];
  let lastReason = 'unknown';
  for (let attempt = 0; attempt < tries; attempt++) {
    // 1st attempt keeps the classic `cache: 'no-store'` request; retries omit it and add a ?t= cache-bust query
    const useBust = attempt > 0;
    const url = `${fbBase()}${path}.json${useBust ? (String(path).includes('?') ? '&' : '?') + 't=' + Date.now() : ''}`;
    let ctrl = null;
    let timer = null;
    try {
      const init = { method: m, headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined, body: body !== undefined ? JSON.stringify(body) : undefined };
      if (!useBust) init.cache = 'no-store';
      const hasAbort = typeof AbortController === 'function' && typeof AbortSignal !== 'undefined';
      if (hasAbort) {
        try { ctrl = new AbortController(); init.signal = ctrl.signal; } catch (_) { ctrl = null; delete init.signal; }
      }
      let res;
      if (ctrl) {
        timer = setTimeout(() => { try { ctrl.abort(); } catch (_) {} }, timeoutMs);
        res = await fetch(url, init);
      } else {
        // no AbortController (very old webview) → race the fetch against a timer; the late response is simply ignored
        res = await Promise.race([
          fetch(url, init),
          new Promise((_, rej) => { timer = setTimeout(() => { const e = new Error('fb timeout'); e.name = 'TimeoutError'; rej(e); }, timeoutMs); }),
        ]);
      }
      clearTimeout(timer); timer = null;
      const txt = await res.text();
      if (!res.ok) { const he = new Error('fb ' + res.status); he.name = 'HttpError'; he.status = res.status; throw he; }
      if (!txt) return null;
      try { return JSON.parse(txt); } catch (pe) { const je = new Error('bad json'); je.name = 'ParseError'; je.cause = pe; throw je; }
    } catch (e) {
      if (timer) clearTimeout(timer);
      lastReason = _fbFailReason(e);
      const hard4xx = e && e.name === 'HttpError' && e.status >= 400 && e.status < 500 && e.status !== 408 && e.status !== 429;
      if (hard4xx || attempt >= tries - 1) break;
      await _fbSleep(retryDelays[attempt] || 900);
    }
  }
  try { console.warn('[BLUFF CLUB] fbRequest failed:', m, path, '→', lastReason); } catch (_) {}
  const err = new Error('fbRequest failed: ' + lastReason);
  err.name = 'FbRequestError';
  err.reason = lastReason;
  throw err;
}

async function detectFirebase() {
  try {
    const res = await fetch(`${fbBase()}/rooms.json?shallow=true&_=${Date.now()}`, { cache: 'no-store' });
    return res.ok;
  } catch (_) {
    return false;
  }
}

function emit() {
  const room = N.room;
  for (const fn of Array.from(N.listeners)) {
    try {
      fn(room);
    } catch (e) {
      console.error(e);
    }
  }
}

function resetState() {
  stopPolling();
  stopHeartbeat();
  closeBC();
  N.code = null;
  N.room = null;
  N.priv = null;
  N.host = false;
  N.spectating = false;
  N.lastSig = '';
  N.hostLocal = null;
  N.mySeq = 0;
  N.closed = false;
}

function stopPolling() {
  if (N.pollTimer) {
    clearTimeout(N.pollTimer);
    N.pollTimer = null;
  }
}

// v2.4: cheap stable signature of the room doc — avoids duplicate emits / re-renders when nothing changed.
function sigOf(r) {
  if (!r) return '';
  const st = r.state || null;
  const acts = r.actions ? Object.keys(r.actions).sort().map((k) => `${k}:${r.actions[k] && r.actions[k].seq}`).join(',') : '';
  const pl = r.players ? Object.keys(r.players).sort().map((k) => `${k}:${r.players[k] ? (r.players[k].ready ? 1 : 0) + (r.players[k].name || '') : ''}`).join(',') : '';
  let chatN = 0, chatTs = 0;
  if (r.chat && typeof r.chat === 'object') {
    for (const k of Object.keys(r.chat)) { const m = r.chat[k]; if (m) { chatN += 1; if ((m.ts || 0) > chatTs) chatTs = m.ts || 0; } }
  }
  return JSON.stringify([
    r.rev || 0, r.status || '', r.updatedAt || 0, r.finished || false,
    st ? [st.rev || 0, st.event ? st.event.seq : 0, st.phase || '', st.turn || '', st.finished ? 1 : 0, st.round || 1, st.matchNo || 0] : null,
    acts, pl, r.order ? r.order.join(',') : '', chatN, chatTs,
  ]);
}

function chatArray(room) {
  const c = room && room.chat;
  if (!c || typeof c !== 'object') return [];
  const arr = Array.isArray(c) ? c.slice() : Object.values(c);
  return arr.filter((m) => m && typeof m === 'object' && m.text).sort((a, b) => (Number(a.ts) || 0) - (Number(b.ts) || 0));
}
function stopHeartbeat() {
  if (N.heartbeatTimer) {
    clearInterval(N.heartbeatTimer);
    N.heartbeatTimer = null;
  }
}
function closeBC() {
  if (N.bc) {
    try {
      N.bc.onmessage = null;
      N.bc.close();
    } catch (_) {}
    N.bc = null;
  }
}

function mkPlayer(cfg) {
  return {
    pid: getPid(),
    uid: String(cfg.uid || ''),
    name: String(cfg.name || 'PLAYER').trim().slice(0, 12) || 'PLAYER',
    titleId: cfg.titleId || 'rookie',
    titleText: cfg.titleText || '',
    ready: false,
    joinedAt: Date.now(),
    lastSeen: Date.now(),
  };
}

function genCodeLocal() {
  let c = '';
  for (let i = 0; i < 4; i++) c += ROOM_ALPHABET[Math.floor(Math.random() * ROOM_ALPHABET.length)];
  return c;
}

async function genCodeFirebase() {
  for (let tries = 0; tries < 6; tries++) {
    const code = genCodeLocal();
    try {
      const existing = await fb('GET', `/rooms/${code}`);
      if (!existing) return code;
    } catch (_) {}
  }
  return genCodeLocal();
}

// deep patch for local transport: keys like `players/abc/ready` are treated as paths
function applyDeepPatch(obj, patch) {
  for (const key of Object.keys(patch)) {
    const parts = key.split('/');
    let cur = obj;
    for (let i = 0; i < parts.length - 1; i++) {
      const k = parts[i];
      if (cur[k] === null || typeof cur[k] !== 'object' || cur[k] === undefined) cur[k] = {};
      cur = cur[k];
    }
    const last = parts[parts.length - 1];
    if (patch[key] === null) delete cur[last];
    else cur[last] = patch[key];
  }
  return obj;
}

// ---------------- BroadcastChannel transport (local fallback) ----------------

function openBC() {
  closeBC();
  const name = 'bluffclub-net-' + N.code;
  N.bcName = name;
  try {
    N.bc = new BroadcastChannel(name);
    N.bc.onmessage = (ev) => onBCMessage(ev.data);
  } catch (_) {
    N.bc = null;
  }
}

function bcPost(msg) {
  if (!N.bc) return;
  try {
    N.bc.postMessage(Object.assign({ code: N.code }, msg));
  } catch (_) {}
}

// v2.1: local (BroadcastChannel) room registry shared across tabs of the same browser, so a newly
// created room appears in every other tab's room list immediately.
const LOCAL_REG_KEY = 'bluffclub.localrooms.v1';
function localRegistryUpsert(room) {
  try {
    const all = JSON.parse(localStorage.getItem(LOCAL_REG_KEY) || '{}');
    if (room && (room.status === 'lobby' || room.status === 'playing')) {
      all[room.code] = {
        code: room.code, hostName: room.hostName || '?', game: room.game || 'buckshot',
        roomName: room.roomName || '', hasPass: !!room.roomPass,
        maxPlayers: Number(room.maxPlayers) || 2, count: Object.keys(room.players || {}).length,
        ante: Number(room.ante) || 0, fillBots: !!room.fillBots, status: room.status,
        spectators: Object.keys(room.spectators || {}).length,
        mode: (room.config && room.config.mode) || 'full',
        createdAt: room.createdAt || Date.now(), updatedAt: Date.now(),
      };
    } else if (room && room.code) {
      delete all[room.code];
    }
    localStorage.setItem(LOCAL_REG_KEY, JSON.stringify(all));
  } catch (_) {}
}
function localRegistryRemove(code) {
  try {
    const all = JSON.parse(localStorage.getItem(LOCAL_REG_KEY) || '{}');
    if (all[code]) { delete all[code]; localStorage.setItem(LOCAL_REG_KEY, JSON.stringify(all)); }
  } catch (_) {}
}

function broadcastRoom() {
  try { localRegistryUpsert(N.hostLocal.room); } catch (_) {}
  bcPost({ type: 'room', room: N.hostLocal.room });
  if (N.hostLocal && N.hostLocal.priv) {
    for (const pid of Object.keys(N.hostLocal.priv)) {
      bcPost({ type: 'priv', pid, data: N.hostLocal.priv[pid] });
    }
  }
}

function hostLocalPatch(patch) {
  const h = N.hostLocal;
  if (!h) return;
  applyDeepPatch(h.room, patch);
  h.room.rev = (h.room.rev || 0) + 1;
  h.room.updatedAt = Date.now();
  N.room = h.room;
  broadcastRoom();
  emit();
}

function onBCMessage(m) {
  if (!m || m.code !== N.code) return;
  const h = N.hostLocal;
  if (N.host && h) {
    const r = h.room;
    if (m.type === 'join') {
      const p = m.player;
      if (!p || !p.pid) return;
      if (r.roomPass && String(m.pass || '') !== String(r.roomPass)) {
        bcPost({ type: 'reject', pid: p.pid, error: '비밀번호가 필요해요.' });
        return;
      }
      // v2.5 #32281: playing room or >4 full → join as SPECTATOR (👀 관전)
      if (r.status !== 'lobby' || (!r.players[p.pid] && Object.keys(r.players).length >= r.maxPlayers)) {
        if (!r.spectators) r.spectators = {};
        r.spectators[p.pid] = Object.assign({}, p, { ready: false, isHost: false, joinedAt: Date.now(), lastSeen: Date.now() });
        r.updatedAt = Date.now();
        broadcastRoom();
        emit();
        return;
      }
      if (!r.players[p.pid]) {
        r.players[p.pid] = Object.assign({}, p, { ready: false, isHost: false, lastSeen: Date.now() });
        r.order = Array.isArray(r.order) ? r.order : [];
        if (!r.order.includes(p.pid)) r.order.push(p.pid);
      }
      r.updatedAt = Date.now();
      broadcastRoom();
      emit();
    } else if (m.type === 'hello') {
      broadcastRoom();
    } else if (m.type === 'ready') {
      if (r.players[m.pid]) {
        r.players[m.pid].ready = !!m.ready;
        r.updatedAt = Date.now();
        broadcastRoom();
        emit();
      }
    } else if (m.type === 'action') {
      if (!r.actions) r.actions = {};
      r.actions[m.pid] = { seq: m.seq, action: m.action, at: Date.now() };
      r.updatedAt = Date.now();
      broadcastRoom();
      emit();
    } else if (m.type === 'rename') {
      if (r.players[m.pid] && m.name) {
        r.players[m.pid].name = String(m.name).slice(0, 12);
        if (r.hostId === m.pid) r.hostName = r.players[m.pid].name;
        r.updatedAt = Date.now();
        broadcastRoom();
        emit();
      }
    } else if (m.type === 'presence') {
      if (r.players[m.pid]) r.players[m.pid].lastSeen = Date.now();
    } else if (m.type === 'chat' && m.msg && m.msg.id) {
      if (!r.chat || typeof r.chat !== 'object') r.chat = {};
      r.chat[m.msg.id] = m.msg;
      r.updatedAt = Date.now();
      broadcastRoom();
      emit();
    } else if (m.type === 'bye') {
      let dirty = false;
      if (r.players[m.pid]) {
        delete r.players[m.pid];
        r.order = (r.order || []).filter((id) => id !== m.pid);
        dirty = true;
      }
      if (r.spectators && r.spectators[m.pid]) { delete r.spectators[m.pid]; dirty = true; }
      if (dirty) { r.updatedAt = Date.now(); broadcastRoom(); emit(); }
    }
    return;
  }
  // guest tab
  if (m.type === 'room' && m.room) {
    const sig = JSON.stringify(m.room);
    const changed = sig !== N.lastSig;
    N.lastSig = sig;
    N.room = m.room;
    if (changed) {
      waitersResolve(m.room);
      emit();
    }
  } else if (m.type === 'chat' && m.msg && m.msg.id) {
    // v2.4 fix: local-mode guest must accept raw chat broadcasts from the host (host→guest waiting-room chat)
    if (N.room) {
      if (!N.room.chat || typeof N.room.chat !== 'object') N.room.chat = {};
      N.room.chat[m.msg.id] = m.msg;
      emit();
    }
  } else if (m.type === 'priv' && m.pid === getPid()) {
    N.priv = m.data;
    emit();
  } else if (m.type === 'reject' && m.pid === getPid()) {
    waitersResolve(null, m.error || '입장할 수 없어요.');
  } else if (m.type === 'closed') {
    if (N.code) {
      N.room = null;
      N.closed = true;
      emit();
    }
  }
}

function waitersResolve(room, error) {
  const ws = N.joinWaiters.splice(0);
  for (const w of ws) w(room ? { room } : { error });
}

function localJoinHandshake(code, player, pass) {
  return new Promise((resolve) => {
    let done = false;
    const finish = (res) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      const idx = N.joinWaiters.indexOf(waiter);
      if (idx >= 0) N.joinWaiters.splice(idx, 1);
      resolve(res && res.room ? res.room : null);
    };
    const timer = setTimeout(() => finish(null), 1800);
    const waiter = (res) => finish(res);
    N.joinWaiters.push(waiter);
    bcPost({ type: 'join', player, pass: String(pass || '') });
    // repeat hello in case host missed the join
    setTimeout(() => {
      if (!done) bcPost({ type: 'hello' });
    }, 650);
  });
}

function startLocalHeartbeat() {
  stopHeartbeat();
  N.heartbeatTimer = setInterval(() => {
    if (!N.hostLocal) return;
    broadcastRoom();
  }, 900);
}

// ---------------- Firebase transport polling ----------------

function startPolling() {
  stopPolling();
  let tickRef = null;
  const schedule = (ms) => {
    stopPolling();
    N.pollTimer = setTimeout(tickRef, ms);
  };
  // v2.4 #30245: immediate poll kick — used right after sending an action / receiving a state change
  N.pollKick = () => {
    if (N.transport !== 'firebase' || !N.code) return;
    N.fastUntil = Math.max(N.fastUntil || 0, Date.now() + 1500);
    if (N.pollInFlight) return; // tick will reschedule with the fast delay
    schedule(0);
  };
  let clockSynced = false;
  const tick = async () => {
    if (!N.code || N.transport !== 'firebase') return;
    if (!clockSynced) { clockSynced = true; try { await N.syncClock(); } catch (_) {} }
    const code = N.code;
    N.pollInFlight = true;
    let kickAfter = false;
    try {
      const room = await fb('GET', `/rooms/${code}`);
      if (code !== N.code) return;
      if (!room || !room.players) {
        N.room = null;
        N.closed = true;
        emit();
        return;
      }
      const sig = sigOf(room);
      const changed = sig !== N.lastSig;
      // Host: never let a stale snapshot (GET that raced our own PATCH) roll the room back.
      if (N.host && N.room && Number(room.rev || 0) < Number(N.room.rev || 0)) {
        kickAfter = true;
        return;
      }
      N.lastSig = sig;
      N.room = room;
      // v2.4: refresh private peek/pred on every room change, AND periodically while playing
      // (fixes the magnifier race where /priv landed after the room snapshot that first showed the new state)
      const dp = Date.now() - (N.lastPrivPoll || 0);
      let privChanged = false;
      if (changed || (room.status === 'playing' && dp > 1100)) {
        try {
          const prevSig = JSON.stringify(N.priv || null);
          const priv = await fb('GET', `/priv/${code}/${getPid()}`);
          N.lastPrivPoll = Date.now();
          const nextSig = JSON.stringify(priv || null);
          N.priv = priv;
          if (nextSig !== prevSig) privChanged = true;
        } catch (_) {}
      }
      if (!N.host && room.players[getPid()] && Date.now() - N.lastSeenAt > 2400) {
        N.lastSeenAt = Date.now();
        fb('PATCH', `/rooms/${code}`, { [`players/${getPid()}/lastSeen`]: N.lastSeenAt }).catch(() => {});
      }
      // host housekeeping: keep the room chat node bounded (last 40 messages)
      if (N.host && room.chat && typeof room.chat === 'object') {
        const keys = Object.keys(room.chat);
        if (keys.length > 40) {
          const chatArr = chatArray(room).slice(-40);
          const keep = new Set(chatArr.map((m) => m.id).filter(Boolean));
          const patch = {};
          for (const k of keys) if (!keep.has(k)) patch[`chat/${k}`] = null;
          if (Object.keys(patch).length) fb('PATCH', `/rooms/${code}`, patch).catch(() => {});
        }
      }
      if (changed || privChanged) emit();
    } catch (_) {
      /* transient network error — retry on next tick */
    } finally {
      N.pollInFlight = false;
      if (N.code === code && N.transport === 'firebase') {
        if (kickAfter) schedule(0);
        else {
          const fast = Date.now() < (N.fastUntil || 0);
          schedule(fast ? 85 : POLL_MS); // v2.8 #34589: faster fast-poll (130 → 85 ms) while a match action is in flight
        }
      }
    }
  };
  tickRef = tick;
  schedule(120);
}

// ---------------- public API ----------------

export const Net = {
  configure(opts = {}) {
    if (opts.transport === 'local' || opts.transport === 'firebase') N.forced = opts.transport;
  },
  async init() {
    if (N.transport) return N.transport;
    if (N.forced) {
      N.transport = N.forced;
      return N.transport;
    }
    N.transport = (await detectFirebase()) ? 'firebase' : 'local';
    return N.transport;
  },
  transport() {
    return N.transport;
  },
  getPid,
  getCode() {
    return N.code;
  },
  isHost() {
    return N.host;
  },
  getRoom() {
    return N.room;
  },
  getSpectator() { return !!N.spectating; },
  getPriv() {
    return N.priv;
  },
  isActive() {
    return !!N.code && !!N.room;
  },
  getGame() {
    return N.room ? N.room.game : null;
  },
  subscribe(fn) {
    N.listeners.add(fn);
    return () => N.listeners.delete(fn);
  },
  buildInviteUrl(code) {
    const base = location.origin + location.pathname;
    return `${base}?room=${encodeURIComponent(code)}`;
  },

  async createRoom(cfg) {
    await this.init();
    resetState();
    getPid();
    const code = N.transport === 'firebase' ? await genCodeFirebase() : genCodeLocal();
    const me = Object.assign(mkPlayer(cfg), { isHost: true });
    const now = Date.now();
    const room = {
      code,
      game: cfg.game,
      hostId: getPid(),
      hostName: me.name,
      roomName: String(cfg.roomName || '').replace(/\s+/g, ' ').trim().slice(0, 20),
      roomPass: String(cfg.roomPass || '').slice(0, 12),
      maxPlayers: Number(cfg.maxPlayers) || 2,
      fillBots: !!cfg.fillBots,
      ante: Number(cfg.ante) || 0,
      config: cfg.config || {},
      status: 'lobby',
      rev: 1,
      createdAt: now,
      updatedAt: now,
      order: [getPid()],
      players: { [getPid()]: me },
      actions: {},
      state: null,
      result: null,
      chat: {},
    };
    N.code = code;
    N.host = true;
    N.room = room;
    N.priv = null;
    N.privChain = Promise.resolve();
    N.fastUntil = 0;
    N.lastPrivPoll = 0;
    if (N.transport === 'firebase') {
      await fb('PUT', `/rooms/${code}`, room);
      try {
        await fb('DELETE', `/priv/${code}`);
      } catch (_) {}
      startPolling();
    } else {
      N.hostLocal = { room, priv: {} };
      localRegistryUpsert(room);
      openBC();
      startLocalHeartbeat();
    }
    emit();
    return { ok: true, code };
  },

  async joinRoom(codeRaw, cfg) {
    await this.init();
    const code = String(codeRaw || '').trim().toUpperCase();
    if (!/^[A-Z0-9]{4}$/.test(code)) return { ok: false, error: '4자리 방 코드를 입력해 주세요.' };
    resetState();
    getPid();
    N.code = code;
    N.host = false;
    const me = mkPlayer(cfg);

    if (N.transport === 'firebase') {
      let room;
      try {
        room = await fb('GET', `/rooms/${code}`);
      } catch (_) {
        resetState();
        return { ok: false, error: '서버 연결에 실패했어요. 잠시 후 다시 시도해 주세요.' };
      }
      if (!room || !room.players) {
        resetState();
        return { ok: false, error: '방을 찾을 수 없어요. 4자리 코드를 확인해 주세요.' };
      }
      if (room.roomPass && String(cfg.pass || '') !== String(room.roomPass)) {
        resetState();
        return { ok: false, error: '비밀번호가 필요해요. 방 비밀번호를 입력해 주세요.' };
      }
      if (Date.now() - (room.updatedAt || 0) > ROOM_TTL) {
        resetState();
        return { ok: false, error: '오래 닫힌 방이에요.' };
      }
      // v2.9 #34796: VIP / HIGH ROLLER 입장료 가드 — 새 플레이어로 참가할 때만 검사 (관전·재접속은 무료)
      const existingCheck = room.players[getPid()];
      const willSpectate = !existingCheck && (room.status !== 'lobby' || Object.keys(room.players).length >= (room.maxPlayers || 2));
      if (!existingCheck && !willSpectate && typeof cfg.checkAnte === 'function') {
        const errA = cfg.checkAnte(room);
        if (errA) {
          resetState();
          return { ok: false, error: errA };
        }
      }
      const existing = room.players[getPid()];
      if (existing) {
        // rejoining
        room.players[getPid()] = Object.assign({}, existing, { uid: me.uid || existing.uid || '', name: me.name, titleId: me.titleId, titleText: me.titleText, lastSeen: Date.now() });
      } else if (room.status !== 'lobby' || Object.keys(room.players).length >= (room.maxPlayers || 2)) {
        // v2.5 #32281: playing room / full (4인 초과) → 👀 spectate instead of rejecting
        const sp = { pid: getPid(), uid: me.uid, name: me.name, titleId: me.titleId, titleText: me.titleText, joinedAt: Date.now(), lastSeen: Date.now() };
        try { await fb('PATCH', `/rooms/${code}`, { [`spectators/${getPid()}`]: sp, updatedAt: Date.now() }); } catch (_) {}
        if (!room.spectators) room.spectators = {};
        room.spectators[getPid()] = sp;
        N.spectating = true;
        N.room = room;
        N.lastSig = '';
        startPolling();
        emit();
        return { ok: true, code, spectator: true };
      } else {
        room.players[getPid()] = Object.assign({}, me, { ready: false, isHost: false });
      }
      const order = Array.isArray(room.order) ? room.order.slice() : Object.keys(room.players);
      if (!order.includes(getPid())) order.push(getPid());
      room.order = order;
      try {
        await fb('PATCH', `/rooms/${code}`, {
          [`players/${getPid()}`]: room.players[getPid()],
          order,
          updatedAt: Date.now(),
        });
      } catch (_) {
        resetState();
        return { ok: false, error: '입장 요청에 실패했어요. 다시 시도해 주세요.' };
      }
      N.room = room;
      N.lastSig = '';
      startPolling();
      emit();
      return { ok: true, code };
    }

    // local (BroadcastChannel)
    openBC();
    const room = await localJoinHandshake(code, me, cfg.pass || '');
    if (!room) {
      resetState();
      return { ok: false, error: 'LOCAL 모드: 방장 탭이 열려 있어야 입장할 수 있어요. (같은 브라우저의 다른 탭에서 방을 열어 주세요)' };
    }
    // v2.9 #34796: VIP / HIGH ROLLER 입장료 가드 (로컬 모드) — 플레이어로 참가한 경우만, 관전은 무료
    if (room.players && room.players[getPid()] && typeof cfg.checkAnte === 'function') {
      const errA = cfg.checkAnte(room);
      if (errA) {
        try { bcPost({ type: 'bye', pid: getPid() }); } catch (_) {}
        resetState();
        return { ok: false, error: errA };
      }
    }
    N.room = room;
    N.spectating = !(room.players && room.players[getPid()]);
    N.lastSig = JSON.stringify(room);
    emit();
    return { ok: true, code, spectator: !!N.spectating };
  },

  // Live nickname change → update this player's seat (and hostName) in the active room.
  async updateMyName(nameRaw) {
    if (!N.code || !N.room || !N.room.players) return false;
    const name = String(nameRaw || '').trim().slice(0, 12);
    if (!name) return false;
    const pid = getPid();
    const me = N.room.players[pid];
    if (!me) return false;
    const isHostPid = N.room.hostId === pid;
    me.name = name;
    if (isHostPid) N.room.hostName = name;
    emit();
    try {
      if (N.transport === 'firebase') {
        const patch = { [`players/${pid}/name`]: name, updatedAt: Date.now() };
        if (isHostPid) patch.hostName = name;
        if (N.host) {
          N.room.rev = (N.room.rev || 0) + 1;
          patch.rev = N.room.rev;
        }
        await fb('PATCH', `/rooms/${N.code}`, patch);
      } else if (N.host && N.hostLocal) {
        hostLocalPatch(isHostPid ? { [`players/${pid}/name`]: name, hostName: name } : { [`players/${pid}/name`]: name });
      } else {
        bcPost({ type: 'rename', pid, name });
      }
    } catch (_) {}
    return true;
  },

  // ---- ADMIN helpers (Singmingee console only; UI guarded by state.isAdmin) ----
  async adminRooms() {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 5000);
      let data = null;
      try {
        const res = await fetch(`${fbBase()}/rooms.json`, { cache: 'no-store', signal: ctrl.signal });
        if (!res.ok) return { ok: false, error: 'Firebase ' + res.status };
        data = await res.json();
      } finally {
        clearTimeout(timer);
      }
      const now = Date.now();
      const rooms = Object.entries(data || {})
        .filter(([, r]) => r && r.players && typeof r.players === 'object')
        .map(([code, r]) => ({
          code,
          game: r.game || '',
          status: r.status || 'lobby',
          ante: Number(r.ante) || 0,
          maxPlayers: Number(r.maxPlayers) || 2,
          hostName: r.hostName || (r.players[r.hostId] && r.players[r.hostId].name) || '?',
          roomName: r.roomName || '',
          hasPass: !!r.roomPass,
          paused: !!r.paused,
          players: Object.values(r.players).map((p) => ({ name: p && p.name ? p.name : '?', ready: !!(p && p.ready) })),
          updatedAt: Number(r.updatedAt) || Number(r.createdAt) || 0,
          createdAt: Number(r.createdAt) || 0,
          stale: now - (Number(r.updatedAt) || Number(r.createdAt) || 0) > ROOM_TTL,
        }))
        .sort((a, b) => b.updatedAt - a.updatedAt);
      return { ok: true, rooms };
    } catch (e) {
      return { ok: false, error: '연결할 수 없어요' };
    }
  },

  async adminCloseRoom(codeRaw) {
    const code = String(codeRaw || '').trim().toUpperCase();
    if (!/^[A-Z0-9]{4}$/.test(code)) return { ok: false, error: 'invalid code' };
    try {
      const res = await fetch(`${fbBase()}/rooms/${code}.json`, { method: 'DELETE' });
      await fetch(`${fbBase()}/priv/${code}.json`, { method: 'DELETE' }).catch(() => {});
      if (N.code === code) {
        resetState();
        emit();
      }
      return { ok: res.ok || res.status === 204, code };
    } catch (e) {
      return { ok: false, error: '연결할 수 없어요' };
    }
  },

  // v2.2: admin pause / force-close helpers (Singmingee console only)
  async adminPatchRoom(codeRaw, patch) {
    const code = String(codeRaw || '').trim().toUpperCase();
    if (!/^[A-Z0-9]{4}$/.test(code)) return { ok: false, error: 'invalid code' };
    try {
      const res = await fetch(`${fbBase()}/rooms/${code}.json`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(Object.assign({ updatedAt: Date.now() }, patch || {})),
      });
      return { ok: res.ok, code };
    } catch (_) {
      return { ok: false, error: '연결할 수 없어요' };
    }
  },

  async adminGetRoom(codeRaw) {
    const code = String(codeRaw || '').trim().toUpperCase();
    if (!/^[A-Z0-9]{4}$/.test(code)) return null;
    try {
      const res = await fetch(`${fbBase()}/rooms/${code}.json`, { cache: 'no-store' });
      if (!res.ok) return null;
      return await res.json();
    } catch (_) {
      return null;
    }
  },

  async setReady(ready) {
    if (!N.code) return;
    const pid = getPid();
    const val = !!ready;
    if (N.room && N.room.players && N.room.players[pid]) {
      N.room.players[pid].ready = val;
    }
    emit();
    if (N.transport === 'firebase') {
      try {
        await fb('PATCH', `/rooms/${N.code}`, { [`players/${pid}/ready`]: val, updatedAt: Date.now() });
      } catch (_) {}
    } else {
      bcPost({ type: 'ready', pid, ready: val });
    }
  },

  async sendAction(action) {
    if (!N.code || N.host) return;
    const pid = getPid();
    N.mySeq += 1;
    const seq = N.mySeq;
    if (N.room) {
      N.room.actions = N.room.actions || {};
      N.room.actions[pid] = { seq, action, at: Date.now() };
    }
    if (N.transport === 'firebase') {
      try {
        await fb('PATCH', `/rooms/${N.code}`, { [`actions/${pid}`]: { seq, action, at: Date.now() } });
      } catch (_) {}
      // v2.4 #30245: kick fast polling right away so the host sees the action within ~130 ms instead of up to 480 ms
      if (N.pollKick) N.pollKick();
    } else {
      bcPost({ type: 'action', pid, seq, action });
    }
  },

  // ---- v2.4 realtime ROOM CHAT (bluffClub/rooms/{code}/chat) ----
  getChat() {
    return chatArray(N.room);
  },
  async sendChat(textRaw) {
    if (!N.code || !N.room) return null;
    const text = String(textRaw || '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
    if (!text) return null;
    const pid = getPid();
    const me = (N.room.players && N.room.players[pid]) || {};
    const now = Date.now();
    const id = `m${now.toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
    const msg = { id, pid, name: String(me.name || 'PLAYER').slice(0, 12), text, ts: now };
    if (!N.room.chat || typeof N.room.chat !== 'object') N.room.chat = {};
    N.room.chat[id] = msg;
    emit();
    try {
      if (N.transport === 'firebase') {
        await fb('PATCH', `/rooms/${N.code}`, { [`chat/${id}`]: msg, updatedAt: now });
        if (N.pollKick) N.pollKick();
      } else {
        bcPost({ type: 'chat', msg });
      }
    } catch (_) {}
    return msg;
  },
  // v2.7 #33368: wall-clock synchronized shots — serverNow = local clock + server offset (Firebase Date header)
  serverNow() {
    return Date.now() + (N.clockOffset || 0);
  },
  async syncClock() {
    if (N.transport !== 'firebase') { N.clockOffset = 0; return; }
    try {
      const t0 = Date.now();
      const res = await fetch(`${fbBase()}/rooms.json?shallow=true`, { method: 'HEAD', cache: 'no-store' });
      const t1 = Date.now();
      const d = res.headers.get('date');
      if (d) {
        const srv = Date.parse(d);
        if (isFinite(srv)) N.clockOffset = Math.round(srv + 500 + (t1 - t0) / 2 - t1);
      }
    } catch (_) {}
  },
  poke(ms = 1200) {
    N.fastUntil = Math.max(N.fastUntil || 0, Date.now() + ms);
    if (N.pollKick) N.pollKick();
  },

  async hostPatch(patch) {
    if (!N.code || !N.host) return;
    const code = N.code;
    if (N.transport === 'firebase') {
      const cur = N.room || {};
      const nextRev = (cur.rev || 0) + 1;
      const now = Date.now();
      const body = Object.assign({}, patch, { rev: nextRev, updatedAt: now });
      // optimistic local merge (shallow for nested objects)
      for (const k of Object.keys(patch)) {
        if (k.includes('/')) applyDeepPatch(cur, { [k]: patch[k] });
        else cur[k] = patch[k];
      }
      cur.rev = nextRev;
      cur.updatedAt = now;
      N.room = cur;
      N.lastSig = sigOf(cur);
      emit();
      try {
        // v2.4 #30208: private peek/pred PUT must land BEFORE the public state PATCH (no magnifier race)
        if (N.privChain) await N.privChain;
        await fb('PATCH', `/rooms/${code}`, body);
        N.fastUntil = Math.max(N.fastUntil || 0, Date.now() + 700);
      } catch (_) {}
    } else if (N.hostLocal) {
      hostLocalPatch(patch);
    }
  },

  async hostSetState(state) {
    return this.hostPatch({ state });
  },

  async hostSetPrivate(pid, data) {
    if (!N.code || !N.host) return;
    if (N.transport === 'firebase') {
      if (pid === getPid()) N.priv = data;
      // serialize private writes so a following state PATCH waits for them
      N.privChain = (N.privChain || Promise.resolve())
        .then(() => fb('PUT', `/priv/${N.code}/${pid}`, data))
        .catch(() => {});
      return N.privChain;
    } else if (N.hostLocal) {
      if (data === null) delete N.hostLocal.priv[pid];
      else N.hostLocal.priv[pid] = data;
      if (pid === getPid()) N.priv = data;
      bcPost({ type: 'priv', pid, data });
    }
  },

  async leaveRoom() {
    if (!N.code) return;
    const code = N.code;
    const pid = getPid();
    const wasHost = N.host;
    const room = N.room;
    const transport = N.transport;
    if (transport === 'firebase') {
      stopPolling();
      try {
        if (wasHost) {
          await fetch(`${fbBase()}/rooms/${code}.json`, { method: 'DELETE', keepalive: true });
          await fetch(`${fbBase()}/priv/${code}.json`, { method: 'DELETE', keepalive: true }).catch(() => {});
        } else if (room) {
          const order = (room.order || []).filter((id) => id !== pid);
          await fb('PATCH', `/rooms/${code}`, { [`players/${pid}`]: null, [`spectators/${pid}`]: null, order, updatedAt: Date.now() });
        }
      } catch (_) {}
    } else {
      if (wasHost) {
        localRegistryRemove(code);
        bcPost({ type: 'closed' });
      } else {
        bcPost({ type: 'bye', pid });
      }
    }
    resetState();
    emit();
  },

  // pagehide best-effort
  leaveKeeping() {
    if (!N.code) return;
    const code = N.code;
    if (N.transport === 'firebase') {
      try {
        if (N.host) {
          fetch(`${fbBase()}/rooms/${code}.json`, { method: 'DELETE', keepalive: true });
        }
      } catch (_) {}
    } else {
      if (N.host) bcPost({ type: 'closed' });
      else bcPost({ type: 'bye', pid: getPid() });
    }
  },

  // v2.9 #34842: 관전자 승부 예측 배팅 — 본 게임 상태(rooms/{code}/state)와 완전히 분리된 spectatorBets 노드.
  // 절대 await 하지 않고 실패해도 무시 → 생존 플레이어 턴/격발/동기화에 간섭 0.
  specBetPut(code, pid, bet) {
    if (!code || !pid) return Promise.resolve(false);
    if (N.transport === 'firebase') {
      return fb('PUT', `/spectatorBets/${code}/${pid}`, bet || null)
        .then(() => true)
        .catch(() => false);
    }
    try {
      const k = `bluffclub.spectatorBets.${code}`;
      const all = JSON.parse(localStorage.getItem(k) || '{}');
      if (bet) all[pid] = bet;
      else delete all[pid];
      localStorage.setItem(k, JSON.stringify(all));
      return Promise.resolve(true);
    } catch (_) {
      return Promise.resolve(false);
    }
  },

  // v2.1: list open rooms (Firebase RTDB /rooms or the local tab registry) for the lobby room list.
  async listRooms() {
    await this.init();
    if (N.transport === 'firebase') {
      try {
        const all = await fb('GET', '/rooms');
        const now = Date.now();
        const out = [];
        for (const code of Object.keys(all || {})) {
          const r = all[code];
          if (!r || !r.players) continue;
          if (r.status !== 'lobby' && r.status !== 'playing') continue;
          if (now - (r.updatedAt || r.createdAt || 0) > ROOM_TTL) continue;
          const count = Object.keys(r.players).length;
          const maxPlayers = Number(r.maxPlayers) || 2;
          out.push({
            code: r.code || code, hostName: r.hostName || '?', game: r.game || 'buckshot', maxPlayers,
            roomName: r.roomName || '', hasPass: !!r.roomPass,
            count, ante: Number(r.ante) || 0, fillBots: !!r.fillBots, full: count >= maxPlayers,
            status: r.status, playing: r.status === 'playing',
            spectators: Object.keys(r.spectators || {}).length,
            mode: (r.config && r.config.mode) || 'full',
            createdAt: r.createdAt || 0, updatedAt: r.updatedAt || 0,
          });
        }
        out.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        return { ok: true, rooms: out.slice(0, 24), transport: 'firebase' };
      } catch (e) {
        return { ok: false, rooms: [], transport: 'firebase', error: '방 목록을 불러오지 못했어요.' };
      }
    }
    try {
      const now = Date.now();
      const all = JSON.parse(localStorage.getItem(LOCAL_REG_KEY) || '{}');
      const out = [];
      for (const code of Object.keys(all)) {
        const r = all[code];
        if (!r || (r.status !== 'lobby' && r.status !== 'playing')) continue;
        if (now - (r.updatedAt || 0) > 60000) continue;
        out.push(Object.assign({}, r, { full: r.count >= (r.maxPlayers || 2), playing: r.status === 'playing', mode: r.mode || 'full' }));
      }
      out.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      return { ok: true, rooms: out, transport: 'local' };
    } catch (_) {
      return { ok: true, rooms: [], transport: 'local' };
    }
  },

  debug() {
    return {
      transport: N.transport,
      code: N.code,
      host: N.host,
      pid: getPid(),
      room: N.room,
      priv: N.priv,
    };
  },
};

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => {
    try {
      Net.leaveKeeping();
    } catch (_) {}
  });
}
