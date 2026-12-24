// BLUFF CLUB v2.2 — real-time online presence (Firebase RTDB REST under bluffClub/presence/{id}).
// • Heartbeat: PUT { id, name, status, roomCode, lastSeen } every ~20s.
// • onDisconnect: DELETE my record on pagehide / beforeunload (keepalive fetch).
// • Everyone polls /presence.json every ~4s; a record counts as ONLINE while lastSeen is fresh (< 65s).
// • Status: 'lobby' (로비) | 'room' (대기실) | 'game' (게임 중).

import { fbGet, fbPut, fbDelete, socialMe } from './social.js?v=3.4.3';
import { fbBase } from '../multi/net.js?v=3.4.3';

const HEARTBEAT_MS = 20000;
const STALE_MS = 65000;
const POLL_MS = 4000;

let started = false;
let map = {}; // id -> presence record
let status = 'lobby';
let roomCode = '';
let hbTimer = null;
let pollTimer = null;
let polling = false;
let lastSig = '';
let lastWriteAt = 0;
const listeners = new Set();

function enc(s) {
  return encodeURIComponent(String(s || ''));
}

function now() {
  return Date.now();
}

function myId() {
  return socialMe().id;
}

function buildPayload() {
  const me = socialMe();
  return {
    id: me.id,
    name: me.name,
    titleId: me.titleId || 'rookie',
    titleText: me.titleText || '',
    statusMsg: me.statusMsg || '',
    avatarType: me.avatarType || '',
    avatarId: me.avatarId || '',
    avatarImg: me.avatarImg || '',
    isGuest: !!me.isGuest,
    status,
    roomCode,
    lastSeen: now(),
  };
}

function notify() {
  for (const fn of Array.from(listeners)) {
    try { fn(); } catch (_) {}
  }
}

export function statusLabel(st) {
  if (st === 'lobby') return '로비';
  if (st === 'room') return '대기실';
  if (st === 'playing' || st === 'game') return '게임 중';
  return '로비';
}

function prune(nowMs = now()) {
  const out = {};
  for (const [id, p] of Object.entries(map)) {
    if (!p || typeof p !== 'object') continue;
    const fresh = nowMs - (Number(p.lastSeen) || 0) < STALE_MS;
    if (fresh) out[id] = p;
  }
  map = out;
  return map;
}

function ensureSelf() {
  const me = socialMe();
  if (!me.id) return;
  const cur = map[me.id] || {};
  map[me.id] = Object.assign({}, cur, buildPayload(), { lastSeen: now() });
}

function emitIfChanged() {
  const list = getOnline();
  const sig = list.map((p) => `${p.id}:${p.status}:${p.roomCode || ''}:${p.name}`).join('|');
  if (sig !== lastSig) {
    lastSig = sig;
    notify();
  }
}

export async function heartbeat(force = false) {
  const me = socialMe();
  if (!me.id) return;
  const t = now();
  if (!force && t - lastWriteAt < 2500) return;
  lastWriteAt = t;
  ensureSelf();
  try {
    await fbPut('/presence/' + enc(me.id), buildPayload());
  } catch (_) {}
}

async function poll() {
  if (polling) return;
  polling = true;
  try {
    const data = await fbGet('/presence');
    const fresh = {};
    if (data && typeof data === 'object') {
      for (const [id, p] of Object.entries(data)) {
        if (!p || typeof p !== 'object') continue;
        fresh[p.id || id] = Object.assign({ id: p.id || id }, p);
      }
    }
    map = fresh;
    ensureSelf();
  } catch (_) {
    ensureSelf();
  }
  polling = false;
  prune();
  emitIfChanged();
}

function onLeave() {
  const me = socialMe();
  if (!me.id) return;
  try {
    fetch(`${fbBase()}/presence/${enc(me.id)}.json`, { method: 'DELETE', keepalive: true }).catch(() => {});
  } catch (_) {}
}

export function initPresence() {
  if (started) return;
  started = true;
  ensureSelf();
  lastSig = '';
  heartbeat(true);
  poll();
  hbTimer = setInterval(() => heartbeat(false), HEARTBEAT_MS);
  pollTimer = setInterval(poll, POLL_MS);
  window.addEventListener('pagehide', onLeave);
  window.addEventListener('beforeunload', onLeave);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      heartbeat(false);
      poll();
    }
  });
}

export function setPresenceStatus(nextStatus, nextRoom) {
  const s = ['lobby', 'room', 'playing'].includes(nextStatus) ? nextStatus : 'lobby';
  const rc = nextRoom || '';
  if (s === status && rc === roomCode) return;
  status = s;
  roomCode = rc;
  ensureSelf();
  emitIfChanged();
  lastWriteAt = 0;
  heartbeat(true);
}

export function refreshPresenceNow() {
  lastWriteAt = 0;
  heartbeat(true);
  poll();
}

export function getPresenceMap() {
  return map;
}

export function getOnline(nowMs = now()) {
  prune(nowMs);
  return Object.values(map)
    .filter((p) => p && p.id && nowMs - (Number(p.lastSeen) || 0) < STALE_MS)
    .sort((a, b) => (Number(b.lastSeen) || 0) - (Number(a.lastSeen) || 0));
}

export function countOnline() {
  return getOnline().length;
}

export function countPlaying() {
  return getOnline().filter((p) => p && (p.status === 'playing' || p.status === 'game')).length;
}

export function getPresence(id) {
  return map[String(id || '')] || null;
}

export function subscribePresence(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

// Tiny reusable badge element: ● N명 접속 중 · M명 게임 중
export function presenceBadgeHTML(idAttr = '', withPlaying = true) {
  const n = countOnline();
  const m = countPlaying();
  return `<span class="presence-badge" ${idAttr ? `id="${idAttr}"` : ''} data-presence-badge title="지금 접속 중인 플레이어 (실시간)"><i class="pb-dot"></i><b class="tabular" data-presence-n>${n}</b><span>명 접속 중</span>${withPlaying ? `<i class="pb-sep">·</i><b class="tabular playing" data-presence-playing>${m}</b><span>명 게임 중</span>` : ''}</span>`;
}

export function updatePresenceBadges(root = document) {
  const n = countOnline();
  const m = countPlaying();
  root.querySelectorAll('[data-presence-n]').forEach((el) => {
    if (el.textContent !== String(n)) el.textContent = String(n);
  });
  root.querySelectorAll('[data-presence-playing]').forEach((el) => {
    if (el.textContent !== String(m)) el.textContent = String(m);
  });
}
