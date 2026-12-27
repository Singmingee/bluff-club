// ─────────────────────────────────────────────────────────────────────────────
// DEBT PIT v3.0.0 — 실시간 접속자(presence) + 관리자 전용 유저 로그 (Firebase RTDB REST)
//   · 전용 네임스페이스 `/debtPit/` — BUCKSHOT ROULETTE(`/bluffClub/`)와 완전 분리
//       /debtPit/presence/{sessionId}   — 하트비트 25s · TTL 90s (홈 화면 공개 배지 + 관리자 접속자 목록)
//       /debtPit/adminLogs/{key}         — 주요 액션 로그 (관리자 콘솔 전용 · 유저 UI 비노출)
//   · 12s 타임아웃 · GET 3회 재시도(캐시버스터) · pagehide/visibilitychange 정리
// ─────────────────────────────────────────────────────────────────────────────
const FB_BASE_DEFAULT = 'https://card-game-e5dc6-default-rtdb.firebaseio.com/debtPit';
const HEARTBEAT_MS = 25000;
const STALE_MS = 90000;
const POLL_MS = 5000;
const TIMEOUT_MS = 12000;
const LS_GID = 'debtPit_v1_gid';
const LS_NAME = 'debtPit_v1_name';
const SS_SID = 'debtPit_v1_sid';

function fbBase() {
  try { if (typeof window !== 'undefined' && window.DEBT_PIT_FB_BASE) return String(window.DEBT_PIT_FB_BASE).replace(/\/+$/, ''); } catch (_) {}
  return FB_BASE_DEFAULT;
}
function fbOff() { return fbBase() === 'off'; }
function enc(s) { return encodeURIComponent(String(s == null ? '' : s)); }
function rndHex(n) { try { const a = new Uint8Array(n); crypto.getRandomValues(a); return Array.from(a, (b) => b.toString(16).padStart(2, '0')).join(''); } catch (_) { let s = ''; for (let i = 0; i < n; i++) s += Math.floor(Math.random() * 256).toString(16).padStart(2, '0'); return s; } }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fbRequest(method, path, body, opts) {
  if (fbOff()) throw Object.assign(new Error('off'), { reason: 'off' });
  const m = String(method || 'GET').toUpperCase();
  const isGet = m === 'GET';
  const o = opts || {};
  const timeoutMs = Number(o.timeoutMs) > 0 ? Number(o.timeoutMs) : TIMEOUT_MS;
  const tries = isGet ? Math.max(1, Number(o.tries) || 3) : 1;
  const retryDelays = [350, 900];
  let lastReason = 'unknown';
  for (let attempt = 0; attempt < tries; attempt++) {
    const bust = attempt > 0;
    const url = `${fbBase()}${path}.json${bust ? (String(path).includes('?') ? '&' : '?') + 't=' + Date.now() : ''}`;
    let ctrl = null, timer = null;
    try {
      const init = { method: m, headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined, body: body !== undefined ? JSON.stringify(body) : undefined };
      if (!bust) init.cache = 'no-store';
      if (typeof AbortController === 'function') { ctrl = new AbortController(); init.signal = ctrl.signal; }
      timer = ctrl ? setTimeout(() => { try { ctrl.abort(); } catch (_) {} }, timeoutMs) : null;
      const res = ctrl ? await fetch(url, init) : await Promise.race([fetch(url, init), sleep(timeoutMs).then(() => { throw Object.assign(new Error('timeout'), { reason: 'timeout' }); })]);
      if (timer) clearTimeout(timer);
      if (!res.ok) throw Object.assign(new Error('HTTP ' + res.status), { reason: 'http ' + res.status });
      const txt = await res.text();
      if (!txt) return null;
      try { return JSON.parse(txt); } catch (_) { return txt; }
    } catch (e) {
      if (timer) clearTimeout(timer);
      lastReason = (e && (e.reason || e.name === 'AbortError' ? 'timeout' : (e.message || String(e)))) || 'unknown';
      if (attempt < tries - 1) await sleep(retryDelays[Math.min(attempt, retryDelays.length - 1)]);
    }
  }
  throw Object.assign(new Error('fb ' + lastReason), { reason: lastReason });
}

// ── identity (DEBT PIT 로컬 세이브 키와 분리된 가벼운 식별자) ──────────────────
function gid() { try { let v = localStorage.getItem(LS_GID); if (!v) { v = 'dp_' + rndHex(6); localStorage.setItem(LS_GID, v); } return v; } catch (_) { return gid._m || (gid._m = 'dp_' + rndHex(6)); } }
function sid() { try { let v = sessionStorage.getItem(SS_SID); if (!v) { v = 's' + rndHex(8); sessionStorage.setItem(SS_SID, v); } return v; } catch (_) { return sid._m || (sid._m = 's' + rndHex(8)); } }
export function playerName() { try { const v = localStorage.getItem(LS_NAME); if (v) return String(v).slice(0, 24); } catch (_) {} return gid().slice(0, 10); }
export function deviceKind() {
  try {
    const ua = navigator.userAgent || '';
    const touch = (navigator.maxTouchPoints || 0) > 1;
    if (/iPad|Tablet/i.test(ua) || (/Macintosh/.test(ua) && touch) || (/Android/.test(ua) && !/Mobile/.test(ua))) return 'pad';
    if (/Mobi|Android|iPhone/i.test(ua)) return 'phone';
    return 'pc';
  } catch (_) { return 'pc'; }
}

// ── presence ───────────────────────────────────────────────────────────────
let started = false, map = {}, lastSig = '', lastWriteAt = 0, hbTimer = null, pollTimer = null, polling = false;
const listeners = new Set();
const info = { screen: 'home', deadline: 1, phase: 'home' };

function payload() {
  return { id: sid(), uid: gid(), name: playerName(), isGuest: true, device: deviceKind(), screen: info.screen, deadline: info.deadline, phase: info.phase, lastSeen: Date.now() };
}
function prune(nowMs = Date.now()) { const out = {}; for (const [k, p] of Object.entries(map)) { if (p && typeof p === 'object' && nowMs - (Number(p.lastSeen) || 0) < STALE_MS) out[k] = p; } map = out; return map; }
function ensureSelf() { if (fbOff()) { map[sid()] = payload(); return; } }
function notify() { for (const fn of Array.from(listeners)) { try { fn(); } catch (_) {} } }
function sig() { return Object.values(map).map((p) => `${p.id}:${p.screen}:${p.deadline}:${p.phase}:${p.name}`).join('|'); }

async function heartbeat(force) {
  const t = Date.now();
  if (!force && t - lastWriteAt < 4000) return;
  lastWriteAt = t;
  ensureSelf();
  if (fbOff()) { notify(); return; }
  try { await fbRequest('PUT', '/presence/' + enc(sid()), payload()); } catch (_) {}
}
async function poll() {
  if (polling) return; polling = true;
  try {
    const data = await fbRequest('GET', '/presence');
    const fresh = {};
    if (data && typeof data === 'object') for (const [k, p] of Object.entries(data)) { if (p && typeof p === 'object') fresh[p.id || k] = Object.assign({ id: p.id || k }, p); }
    map = fresh; ensureSelf();
  } catch (_) { ensureSelf(); }
  polling = false;
  prune();
  const s = sig(); if (s !== lastSig) { lastSig = s; notify(); }
}
function onLeave() {
  if (fbOff()) return;
  try { fetch(`${fbBase()}/presence/${enc(sid())}.json`, { method: 'DELETE', keepalive: true }).catch(() => {}); } catch (_) {}
}

export function initPresence() {
  if (started) return; started = true;
  ensureSelf(); heartbeat(true); poll();
  hbTimer = setInterval(() => heartbeat(false), HEARTBEAT_MS);
  pollTimer = setInterval(poll, POLL_MS);
  window.addEventListener('pagehide', onLeave);
  window.addEventListener('beforeunload', onLeave);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') onLeave();
    else { lastWriteAt = 0; heartbeat(true); poll(); }
  });
}
export function setPresenceInfo(patch) {
  let changed = false;
  for (const k of ['screen', 'deadline', 'phase']) if (patch && patch[k] !== undefined && info[k] !== patch[k]) { info[k] = patch[k]; changed = true; }
  if (changed) { ensureSelf(); lastWriteAt = 0; heartbeat(true); }
}
export function getOnline(nowMs = Date.now()) { prune(nowMs); return Object.values(map).filter((p) => p && p.id && nowMs - (Number(p.lastSeen) || 0) < STALE_MS).sort((a, b) => (Number(b.lastSeen) || 0) - (Number(a.lastSeen) || 0)); }
export function countOnline() { return getOnline().length; }
export function subscribePresence(fn) { listeners.add(fn); return () => listeners.delete(fn); }
export function presenceState() { return { started, base: fbOff() ? 'off' : fbBase(), online: countOnline(), me: sid(), pollMs: POLL_MS, heartbeatMs: HEARTBEAT_MS, ttlMs: STALE_MS }; }

// ── admin-only user activity log (/debtPit/adminLogs/{key}) ───────────────────
const _lastLogAt = {};
export function logEvent(type, detail = '', meta = null) {
  if (!type) return;
  const key = String(type);
  const now = Date.now();
  if (_lastLogAt[key] && now - _lastLogAt[key] < 1500) return;     // 가벼운 쓰로틀 (같은 이벤트 연타 방지)
  _lastLogAt[key] = now;
  const body = { ts: now, type: key.slice(0, 28), detail: String(detail || '').slice(0, 180), uid: gid(), name: playerName(), isGuest: true, device: deviceKind(), deadline: info.deadline | 0, screen: info.screen, phase: info.phase };
  if (meta && typeof meta === 'object') {
    for (const k of ['deadline', 'round', 'coins', 'tickets', 'delta', 'result', 'reason']) if (meta[k] !== undefined && meta[k] !== null && meta[k] !== '') body[k] = (typeof meta[k] === 'number') ? Math.round(meta[k]) : String(meta[k]).slice(0, 40);
  }
  if (fbOff()) { _mockedLogs.push(Object.assign({ key: 'local_' + now + '_' + Math.floor(Math.random() * 9999) }, body)); return; }
  try {
    fetch(`${fbBase()}/adminLogs.json`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), keepalive: true }).catch(() => {});
  } catch (_) {}
}
const _mockedLogs = [];
export async function listAdminLogs() {
  if (fbOff()) { const list = _mockedLogs.slice().sort((a, b) => (b.ts || 0) - (a.ts || 0)); return { ok: true, list, reason: '' }; }
  try {
    const data = (await fbRequest('GET', '/adminLogs', undefined, { timeoutMs: TIMEOUT_MS, tries: 3 })) || {};
    const list = Object.entries(data).filter(([, r]) => r && typeof r === 'object').map(([k, r]) => Object.assign({ key: k }, r)).sort((a, b) => (Number(b.ts) || 0) - (Number(a.ts) || 0));
    return { ok: true, list, reason: '' };
  } catch (e) { return { ok: false, list: [], reason: String((e && (e.reason || e.message)) || 'unknown') }; }
}
export async function clearAdminLogs() {
  if (fbOff()) { _mockedLogs.length = 0; return true; }
  try { await fbRequest('DELETE', '/adminLogs', undefined, { timeoutMs: TIMEOUT_MS }); return true; } catch (_) { return false; }
}
