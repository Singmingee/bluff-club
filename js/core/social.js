// BLUFF CLUB v2.2 — social cloud layer (Firebase RTDB REST under bluffClub/):
//   users/{id}        public directory (nickname / title) for friend search
//   friends/{a}/{b}   friend graph edges (pending / accepted, dir in|out)
//   duels/{to}/{from} 1v1 direct duel invites (room code + sender)
//   bugReports/{key}  public bug reports from the lobby box
//   adminLogs/{key}   compact user activity log (admin console only)
// Presence lives in presence.js (bluffClub/presence/{id}).
// This module is dependency-light (no state.js import) so state.js can call logEvent().

import { fbBase, fbRequest } from '../multi/net.js?v=3.5.5';
import { SHOP, SHOP_CATS } from './shop.js?v=3.5.5';
import { Storage, ADMIN_USERNAME, hashPin, normUser, defaultProfile } from './storage.js?v=3.5.5';

const GUEST_ID_KEY = 'bluffclub.guestId.v1';
const DIR_SYNC_KEY = 'bluffclub.dirSync.v1';

const ME = { id: '', name: '', isGuest: true, titleId: 'rookie', titleText: '신입 도박사', statusMsg: '', avatarType: '', avatarId: '', avatarImg: '' };

function enc(s) {
  return encodeURIComponent(String(s || ''));
}

function rnd(n) {
  let out = '';
  for (let i = 0; i < n; i++) out += Math.floor(Math.random() * 16).toString(16);
  return out;
}

export function guestUserId() {
  try {
    let id = localStorage.getItem(GUEST_ID_KEY);
    if (!id) {
      id = 'guest_' + rnd(8);
      localStorage.setItem(GUEST_ID_KEY, id);
    }
    return id;
  } catch (_) {
    if (!guestUserId._mem) guestUserId._mem = 'guest_' + rnd(8);
    return guestUserId._mem;
  }
}

export function setSocialMe({ id, name, isGuest = true, titleId = 'rookie', titleText = '신입 도박사', statusMsg = '', avatarType = '', avatarId = '', avatarImg = '' } = {}) {
  const nextId = String(id || guestUserId());
  const changed = nextId !== ME.id || String(name || '') !== ME.name || titleId !== ME.titleId || avatarType !== ME.avatarType || avatarId !== ME.avatarId || avatarImg !== ME.avatarImg || statusMsg !== ME.statusMsg;
  ME.id = nextId;
  ME.name = String(name || '플레이어').slice(0, 24);
  ME.isGuest = !!isGuest;
  ME.titleId = titleId || 'rookie';
  ME.titleText = titleText || '';
  ME.statusMsg = String(statusMsg || '').slice(0, 30);
  ME.avatarType = avatarType || '';
  ME.avatarId = avatarId || '';
  ME.avatarImg = avatarImg || '';
  if (changed && ME.id) syncDirectory().catch(() => {});
  return ME;
}

export function socialMe() {
  return Object.assign({}, ME);
}

// Public directory row so other players can find me by nickname.
export async function syncDirectory(force = false) {
  if (!ME.id) return false;
  const payload = {
    id: ME.id,
    name: ME.name,
    titleId: ME.titleId,
    titleText: ME.titleText,
    statusMsg: ME.statusMsg || '',
    avatarType: ME.avatarType || '',
    avatarId: ME.avatarId || '',
    avatarImg: ME.avatarImg || '',
    isGuest: !!ME.isGuest,
    updatedAt: Date.now(),
  };
  try {
    const sig = JSON.stringify([payload.id, payload.name, payload.titleId, payload.avatarType, payload.avatarId, payload.avatarImg, payload.statusMsg]);
    let last = null;
    try {
      last = JSON.parse(localStorage.getItem(DIR_SYNC_KEY) || 'null');
    } catch (_) {}
    if (!force && last && last.sig === sig && Date.now() - (last.at || 0) < 6 * 3600 * 1000) return false;
    const ok = await fbPut('/users/' + enc(ME.id), payload);
    if (ok) {
      try { localStorage.setItem(DIR_SYNC_KEY, JSON.stringify({ sig, at: Date.now() })); } catch (_) {}
    }
    return ok;
  } catch (_) {
    return false;
  }
}

// ---------------- RTDB REST helpers ----------------

// v3.5.5: every social/admin cloud call now goes through net.js fbRequest() — 12 s timeout · GET up to 3 tries
// · cache-bust on retry. (Before: a one-shot 5.5 s fetch, which aborted the 350 KB /adminLogs read on slow links.)
const FB_TIMEOUT_MS = 12000;

export async function fbGet(path) {
  return fbRequest('GET', path, undefined, { timeoutMs: FB_TIMEOUT_MS });
}
export async function fbPut(path, body) {
  await fbRequest('PUT', path, body, { timeoutMs: FB_TIMEOUT_MS });
  return true;
}
export async function fbPatch(path, body) {
  await fbRequest('PATCH', path, body, { timeoutMs: FB_TIMEOUT_MS });
  return true;
}
export async function fbPost(path, body) {
  return fbRequest('POST', path, body, { timeoutMs: FB_TIMEOUT_MS });
}
export async function fbDelete(path) {
  await fbRequest('DELETE', path, undefined, { timeoutMs: FB_TIMEOUT_MS });
  return true;
}
// Multi-path atomic update rooted at /bluffClub (keys like `friends/a/b`).
export async function fbMultiUpdate(obj) {
  await fbRequest('PATCH', '', obj, { timeoutMs: FB_TIMEOUT_MS });
  return true;
}

// ---------------- friends ----------------

export async function getFriends(idRaw) {
  const id = idRaw || ME.id;
  if (!id) return {};
  try {
    const data = await fbGet('/friends/' + enc(id));
    return data && typeof data === 'object' ? data : {};
  } catch (_) {
    return {};
  }
}

export async function sendFriendRequest(targetId, targetName) {
  const me = ME;
  const tid = String(targetId || '').trim();
  if (!me.id || !tid) return { ok: false, error: '대상 정보가 없어요.' };
  if (tid === me.id) return { ok: false, error: '나 자신은 친구로 추가할 수 없어요.' };
  try {
    const cur = await fbGet(`/friends/${enc(me.id)}/${enc(tid)}`);
    if (cur && cur.status === 'accepted') return { ok: false, error: '이미 친구예요.' };
    if (cur && cur.status === 'pending') {
      if (cur.dir === 'in') return { ok: false, error: '이미 받은 친구 요청이 있어요 — [수락]을 눌러 주세요.' };
      return { ok: false, error: '이미 친구 요청을 보냈어요.' };
    }
    const now = Date.now();
    const nm = String(targetName || (cur && cur.name) || tid).slice(0, 24);
    await fbMultiUpdate({
      [`friends/${me.id}/${tid}`]: { id: tid, name: nm, status: 'pending', dir: 'out', at: now },
      [`friends/${tid}/${me.id}`]: { id: me.id, name: me.name, status: 'pending', dir: 'in', at: now },
    });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: '서버 연결에 실패했어요.' };
  }
}

export async function acceptFriendRequest(otherIdRaw) {
  const oid = String(otherIdRaw || '').trim();
  if (!ME.id || !oid) return false;
  try {
    const now = Date.now();
    await fbMultiUpdate({
      [`friends/${ME.id}/${oid}/status`]: 'accepted',
      [`friends/${ME.id}/${oid}/at`]: now,
      [`friends/${oid}/${ME.id}/status`]: 'accepted',
      [`friends/${ME.id}/${oid}/name`]: ME.name,
    });
    return true;
  } catch (_) {
    return false;
  }
}

export async function removeFriendEdge(otherIdRaw) {
  const oid = String(otherIdRaw || '').trim();
  if (!ME.id || !oid) return false;
  try {
    await fbMultiUpdate({ [`friends/${ME.id}/${oid}`]: null, [`friends/${oid}/${ME.id}`]: null });
    return true;
  } catch (_) {
    return false;
  }
}

export async function searchUsers(queryRaw) {
  const q = String(queryRaw || '').trim().toLowerCase();
  if (!q) return [];
  const out = new Map();
  try {
    const users = (await fbGet('/users')) || {};
    for (const [id, u] of Object.entries(users)) {
      if (!u || typeof u !== 'object') continue;
      const nm = String(u.name || '').toLowerCase();
      if (nm.includes(q) || id.toLowerCase().includes(q)) out.set(id, { id, name: u.name || id, titleId: u.titleId || 'rookie', titleText: u.titleText || '', updatedAt: Number(u.updatedAt) || 0 });
    }
  } catch (_) {}
  try {
    const lb = (await fbGet('/leaderboard')) || {};
    for (const [key, r] of Object.entries(lb)) {
      if (!r || typeof r !== 'object') continue;
      const id = String(r.norm || key || '').toLowerCase();
      if (!id || id === 'guest') continue;
      const nm = String(r.name || '').toLowerCase();
      if (nm.includes(q) || id.includes(q)) {
        if (!out.has(id)) out.set(id, { id, name: r.name || id, titleId: 'rookie', titleText: '', updatedAt: Number(r.updatedAt) || 0 });
      }
    }
  } catch (_) {}
  out.delete(ME.id);
  return Array.from(out.values()).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)).slice(0, 12);
}

// ---------------- direct duel invites ----------------

export async function sendDuelInvite(toIdRaw, code) {
  const to = String(toIdRaw || '').trim();
  if (!ME.id || !to || !code) return false;
  try {
    await fbPut(`/duels/${enc(to)}/${enc(ME.id)}`, {
      from: ME.id,
      fromName: ME.name,
      titleId: ME.titleId,
      titleText: ME.titleText,
      code: String(code).toUpperCase(),
      game: 'buckshot',
      at: Date.now(),
    });
    return true;
  } catch (_) {
    return false;
  }
}

export async function getDuelInvites() {
  if (!ME.id) return [];
  try {
    const data = await fbGet('/duels/' + enc(ME.id));
    if (!data || typeof data !== 'object') return [];
    const now = Date.now();
    return Object.values(data)
      .filter((d) => d && d.code && now - (Number(d.at) || 0) < 90000)
      .sort((a, b) => (b.at || 0) - (a.at || 0));
  } catch (_) {
    return [];
  }
}

export async function clearDuelInvite(fromIdRaw) {
  if (!ME.id) return false;
  try {
    await fbDelete(`/duels/${enc(ME.id)}/${enc(fromIdRaw || '')}`);
    return true;
  } catch (_) {
    return false;
  }
}

export async function cancelDuelInvite(toIdRaw) {
  if (!ME.id) return false;
  try {
    await fbDelete(`/duels/${enc(toIdRaw || '')}/${enc(ME.id)}`);
    return true;
  } catch (_) {
    return false;
  }
}

// ---------------- bug reports ----------------

export async function submitBugReport({ cat = 'bug', text = '', device = '', shot = '' } = {}) {
  const body = {
    cat: String(cat || 'bug').slice(0, 20),
    text: String(text || '').trim().slice(0, 800),
    device: String(device || '').slice(0, 400),
    shot: shot ? String(shot).slice(0, 260000) : '',
    uid: ME.id,
    name: ME.name,
    ts: Date.now(),
    status: 'open',
  };
  if (!body.text) return { ok: false, error: '내용을 입력해 주세요.' };
  try {
    const r = await fbPost('/bugReports', body);
    return { ok: true, key: (r && r.name) || '' };
  } catch (_) {
    // offline fallback: keep it locally so nothing is lost
    try {
      const list = JSON.parse(localStorage.getItem('bluffclub.bugReports.local.v1') || '[]');
      list.unshift(Object.assign({ key: 'local_' + Date.now() }, body));
      localStorage.setItem('bluffclub.bugReports.local.v1', JSON.stringify(list.slice(0, 20)));
    } catch (_) {}
    return { ok: false, error: '서버 연결에 실패했어요. 잠시 후 다시 시도해 주세요.' };
  }
}

export async function listBugReports() {
  const out = [];
  try {
    const data = (await fbGet('/bugReports')) || {};
    for (const [key, r] of Object.entries(data)) {
      if (r && typeof r === 'object') out.push(Object.assign({ key }, r));
    }
  } catch (_) {}
  try {
    const local = JSON.parse(localStorage.getItem('bluffclub.bugReports.local.v1') || '[]');
    for (const r of local) if (r && r.key && !out.some((x) => x.key === r.key)) out.push(r);
  } catch (_) {}
  out.sort((a, b) => (Number(b.ts) || 0) - (Number(a.ts) || 0));
  return out;
}

export async function setBugReportStatus(key, status) {
  try {
    await fbPatch('/bugReports/' + enc(key), { status: status === 'resolved' ? 'resolved' : 'open', resolvedAt: status === 'resolved' ? Date.now() : null });
    return true;
  } catch (_) {
    return false;
  }
}

export async function deleteBugReport(key) {
  try {
    await fbDelete('/bugReports/' + enc(key));
    return true;
  } catch (_) {
    return false;
  }
}

// ---------------- admin activity log ----------------

export const LOG_TYPES = {
  login: '로그인',
  game_start: '게임 시작',
  game_end: '게임 종료',
  shop_buy: '상점 구매',
  room_create: '방 생성',
  room_join: '방 입장',
  nickname_change: '닉네임 변경',
};

export function logEvent(type, detail = '', meta = null) {
  if (!type) return;
  const body = {
    ts: Date.now(),
    type: String(type).slice(0, 24),
    detail: String(detail || '').slice(0, 160),
    uid: ME.id || '',
    name: ME.name || 'PLAYER',
  };
  // v3.0 #35521 (ADMIN ONLY — never exposed in public version.json / What's New):
  // detailed session metadata for the operator's user-log feed
  //   tier(일반/VIP 50K/HIGH ROLLER 200K) · diff(쉬움/보통/어려움/하드코어) · mode(3R/무한/멀티 1R/멀티 3R/멀티 연속/미니게임)
  //   round(도달 라운드/스테이지) · result(승리/패배/정산) · delta(칩 변동 ±) · reason(종료 사유) · duration(소요 초)
  if (meta && typeof meta === 'object') {
    for (const k of ['tier', 'diff', 'mode', 'round', 'result', 'reason']) {
      if (meta[k] !== undefined && meta[k] !== null && meta[k] !== '') body[k] = String(meta[k]).slice(0, 80);
    }
    for (const k of ['delta', 'duration', 'players', 'rounds']) {
      if (meta[k] !== undefined && meta[k] !== null && Number.isFinite(Number(meta[k]))) body[k] = Math.round(Number(meta[k]));
    }
  }
  try {
    const url = `${fbBase()}/adminLogs.json`;
    fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      keepalive: true,
    }).catch(() => {});
  } catch (_) {}
}

// v3.5.5: returns { ok, list, reason } — a failure keeps its real reason (timeout / http 5xx / …) instead of
// collapsing to null so the console can show why and offer a retry.
export async function listAdminLogs() {
  try {
    const data = (await fbGet('/adminLogs')) || {};
    const list = Object.entries(data)
      .filter(([, r]) => r && typeof r === 'object')
      .map(([key, r]) => Object.assign({ key }, r))
      .sort((a, b) => (Number(b.ts) || 0) - (Number(a.ts) || 0));
    return { ok: true, list, reason: '' };
  } catch (e) {
    const reason = String((e && (e.reason || e.message)) || 'unknown');
    try { console.warn('[BLUFF CLUB] listAdminLogs failed:', reason); } catch (_) {}
    return { ok: false, list: [], reason };
  }
}

export async function clearAdminLogs() {
  try {
    await fbDelete('/adminLogs');
    return true;
  } catch (_) {
    return false;
  }
}

// ---------------- admin user management (cloud accounts + local accounts) ----------------

function allShopIds() {
  const out = {};
  for (const cat of SHOP_CATS) out[cat] = SHOP[cat].items.map((i) => i.id);
  return out;
}

export async function adminListUsers() {
  const map = new Map();
  try {
    const users = (await fbGet('/users')) || {};
    for (const [id, u] of Object.entries(users)) {
      if (!u || typeof u !== 'object') continue;
      map.set(id, { id, name: u.name || id, updatedAt: Number(u.updatedAt) || 0, hasAccount: false, hasCloud: true, isGuest: !!u.isGuest });
    }
  } catch (_) {}
  try {
    const lb = (await fbGet('/leaderboard')) || {};
    for (const [key, r] of Object.entries(lb)) {
      if (!r || typeof r !== 'object') continue;
      const id = String(r.norm || key || '').toLowerCase();
      if (!id) continue;
      if (!map.has(id)) map.set(id, { id, name: r.name || id, updatedAt: Number(r.updatedAt) || 0, hasAccount: true, hasCloud: true, isGuest: false });
      else map.get(id).hasAccount = true;
    }
  } catch (_) {}
  try {
    const accounts = (await fbGet('/accounts')) || {};
    for (const [id, a] of Object.entries(accounts)) {
      if (!a || typeof a !== 'object') continue;
      const nm = (a.profile && a.profile.nickname) || a.username || id;
      const cur = map.get(id) || { id, name: nm, updatedAt: Number(a.updatedAt) || 0, hasAccount: true, hasCloud: true };
      cur.hasAccount = true;
      if (!cur.name) cur.name = nm;
      map.set(id, cur);
    }
  } catch (_) {}
  try {
    for (const acc of Storage.allAccounts()) {
      const nm = (acc.profile && acc.profile.nickname) || acc.username || acc.norm;
      const cur = map.get(acc.norm);
      if (cur) {
        cur.local = true;
        if (!cur.hasAccount) cur.hasAccount = true;
      } else {
        map.set(acc.norm, { id: acc.norm, name: nm, updatedAt: Number(acc.updatedAt) || 0, hasAccount: true, hasCloud: false, local: true });
      }
    }
  } catch (_) {}
  return Array.from(map.values()).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
}

export async function adminLoadUser(normRaw) {
  const norm = String(normRaw || '').trim().toLowerCase();
  if (!norm) return null;
  let cloud = null;
  try {
    const acc = await fbGet('/accounts/' + enc(norm));
    if (acc && typeof acc === 'object') cloud = acc;
  } catch (_) {}
  const localAcc = Storage.getAccount(norm);
  return { norm, cloud, local: localAcc || null };
}

function applyShopUnlock(profile) {
  const ids = allShopIds();
  const shop = profile.shop && typeof profile.shop === 'object' ? profile.shop : { owned: {}, equipped: {} };
  shop.owned = shop.owned || {};
  shop.equipped = shop.equipped || {};
  let added = 0;
  for (const cat of SHOP_CATS) {
    const owned = new Set(Array.isArray(shop.owned[cat]) ? shop.owned[cat] : []);
    for (const id of ids[cat]) {
      if (!owned.has(id)) { owned.add(id); added += 1; }
    }
    shop.owned[cat] = Array.from(owned);
    if (!shop.equipped[cat] || !ids[cat].includes(shop.equipped[cat])) shop.equipped[cat] = ids[cat][0];
  }
  profile.shop = shop;
  return added;
}

// action: { kind: 'add' | 'set' | 'zero' | 'unlock', amount }
export async function adminModifyUser(normRaw, action = {}) {
  const norm = String(normRaw || '').trim().toLowerCase();
  if (!norm) return { ok: false, error: '대상 유저가 없어요.' };
  if (norm === ADMIN_USERNAME) return { ok: false, error: '관리자 본인 계정은 [칩 관리] 탭에서 조작하세요.' };
  let acc = null;
  try {
    acc = await fbGet('/accounts/' + enc(norm));
  } catch (_) {}
  let localAcc = null;
  try {
    const accounts = Storage._accounts();
    localAcc = accounts[norm] || null;
  } catch (_) {}
  if (!acc && !localAcc) return { ok: false, error: '계정 데이터를 찾을 수 없어요.' };
  const src = acc || localAcc;
  const prof = JSON.parse(JSON.stringify((src && src.profile) || {}));
  prof.chips = Math.max(0, Math.round(Number(prof.chips) || 0));
  prof.bestChips = Math.max(Number(prof.bestChips) || 0, prof.chips);
  let msg = '';
  if (action.kind === 'add') {
    const amt = Math.max(0, Math.round(Number(action.amount) || 0));
    prof.chips += amt;
    msg = `+${amt.toLocaleString('en-US')} 지급`;
  } else if (action.kind === 'set') {
    prof.chips = Math.max(0, Math.round(Number(action.amount) || 0));
    msg = `${prof.chips.toLocaleString('en-US')}로 설정`;
  } else if (action.kind === 'zero') {
    prof.chips = 0;
    msg = '0 초기화';
  } else if (action.kind === 'unlock') {
    const added = applyShopUnlock(prof);
    msg = `상점 전 품목 해금 (+${added})`;
  } else {
    return { ok: false, error: '알 수 없는 동작' };
  }
  prof.bestChips = Math.max(Number(prof.bestChips) || 0, prof.chips);
  const now = Date.now();
  if (acc) {
    acc.profile = Object.assign({}, prof, { updatedAt: now });
    acc.updatedAt = now;
    try {
      await fbPut('/accounts/' + enc(norm), acc);
    } catch (_) {
      return { ok: false, error: 'Firebase 저장 실패' };
    }
  }
  if (localAcc) {
    try {
      const accounts = Storage._accounts();
      if (accounts[norm]) {
        accounts[norm].profile = Object.assign({}, accounts[norm].profile || {}, prof, { updatedAt: now });
        accounts[norm].updatedAt = now;
        Storage._saveAccounts(accounts);
      }
    } catch (_) {}
  }
  return { ok: true, chips: prof.chips, msg };
}

export async function adminUserPreview(normRaw) {
  const norm = String(normRaw || '').trim().toLowerCase();
  const loaded = await adminLoadUser(norm);
  if (!loaded) return null;
  const acc = loaded.cloud || loaded.local;
  if (!acc) return null;
  const prof = acc.profile || {};
  const shop = prof.shop || {};
  const owned = SHOP_CATS.map((cat) => `${cat} ${(shop.owned && shop.owned[cat] ? shop.owned[cat].length : 0)}/${SHOP[cat].items.length}`).join(' · ');
  return {
    norm,
    username: acc.username || norm,
    nickname: prof.nickname || acc.username || norm,
    chips: Math.max(0, Math.round(Number(prof.chips) || 0)),
    chipsText: Math.round(Number(prof.chips) || 0).toLocaleString('en-US'),
    chipsHuman: Math.round(Number(prof.chips) || 0).toLocaleString('en-US'),
    owned,
    hasCloud: !!loaded.cloud,
    hasLocal: !!loaded.local,
    updatedAt: Number(acc.updatedAt) || 0,
  };
}

// ---------------- redeem / promo codes (#28448) ----------------
// /bluffClub/codes/{CODE}             = { code, rewardChips, rewardItemId, maxUses, usedCount, expiresAt, active, createdAt, note }
// /bluffClub/codeUses/{userId}/{CODE}  = { code, at, rewardChips, rewardItemId, name }

export function normalizeCode(raw) {
  return String(raw || '').toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 24);
}

export async function getCode(codeRaw) {
  const code = normalizeCode(codeRaw);
  if (!code) return null;
  try {
    return await fbGet('/codes/' + enc(code));
  } catch (_) {
    return undefined; // network error vs null (not found)
  }
}

export async function redeemCode(codeRaw) {
  const code = normalizeCode(codeRaw);
  if (!code) return { ok: false, error: '코드를 입력해 주세요.' };
  if (code.length < 3) return { ok: false, error: '코드가 너무 짧아요.' };
  const me = ME;
  if (!me.id) return { ok: false, error: '잠시 후 다시 시도해 주세요.' };
  try {
    const c = await fbGet('/codes/' + enc(code));
    if (!c || typeof c !== 'object') return { ok: false, error: '존재하지 않는 코드예요.' };
    if (c.active === false) return { ok: false, error: '사용 중지된 코드예요.' };
    const now = Date.now();
    if (Number(c.expiresAt) > 0 && now > Number(c.expiresAt)) return { ok: false, error: '사용 기간이 만료된 코드예요.' };
    const maxUses = Number(c.maxUses) || 0;
    const used = Number(c.usedCount) || 0;
    if (maxUses > 0 && used >= maxUses) return { ok: false, error: '선착순 사용 한도가 모두 소진된 코드예요.' };
    const prior = await fbGet(`/codeUses/${enc(me.id)}/${enc(code)}`);
    if (prior) return { ok: false, error: '이미 사용한 코드예요 — 코드당 1회만 등록할 수 있어요.' };
    const rewardChips = Math.max(0, Math.round(Number(c.rewardChips) || 0));
    const rewardItemId = String(c.rewardItemId || '').trim();
    const use = { code, at: now, rewardChips, rewardItemId, name: me.name };
    await fbPut(`/codeUses/${enc(me.id)}/${enc(code)}`, use);
    try { await fbPatch('/codes/' + enc(code), { usedCount: used + 1 }); } catch (_) {}
    return { ok: true, code, rewardChips, rewardItemId, usesLeft: maxUses > 0 ? Math.max(0, maxUses - used - 1) : -1 };
  } catch (_) {
    return { ok: false, error: '서버 연결에 실패했어요. 잠시 후 다시 시도해 주세요.' };
  }
}

export async function getMyCodeUses() {
  if (!ME.id) return {};
  try {
    const data = await fbGet('/codeUses/' + enc(ME.id));
    return data && typeof data === 'object' ? data : {};
  } catch (_) {
    return {};
  }
}

export async function adminListCodes() {
  try {
    const data = (await fbGet('/codes')) || {};
    return Object.entries(data)
      .filter(([, c]) => c && typeof c === 'object')
      .map(([code, c]) => Object.assign({ code }, c))
      .sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0));
  } catch (_) {
    return null;
  }
}

export async function adminSaveCode(codeRaw, data = {}) {
  const code = normalizeCode(codeRaw);
  if (code.length < 3) return { ok: false, error: '코드는 영문·숫자 3자 이상으로 정해 주세요.' };
  const payload = {
    code,
    rewardChips: Math.max(0, Math.round(Number(data.rewardChips) || 0)),
    rewardItemId: String(data.rewardItemId || '').trim(),
    maxUses: Math.max(0, Math.round(Number(data.maxUses) || 0)),
    usedCount: Math.max(0, Math.round(Number(data.usedCount) || 0)),
    expiresAt: Math.max(0, Number(data.expiresAt) || 0),
    active: data.active !== false,
    note: String(data.note || '').slice(0, 60),
    createdAt: Number(data.createdAt) || Date.now(),
    updatedAt: Date.now(),
  };
  try {
    await fbPut('/codes/' + enc(code), payload);
    return { ok: true, code, payload };
  } catch (_) {
    return { ok: false, error: '코드 저장 실패 (서버 연결)' };
  }
}

export async function adminToggleCode(codeRaw, active) {
  const code = normalizeCode(codeRaw);
  if (!code) return false;
  try {
    await fbPatch('/codes/' + enc(code), { active: !!active });
    return true;
  } catch (_) {
    return false;
  }
}

export async function adminDeleteCode(codeRaw) {
  const code = normalizeCode(codeRaw);
  if (!code) return false;
  try {
    await fbDelete('/codes/' + enc(code));
    return true;
  } catch (_) {
    return false;
  }
}

// ---------------- account recovery codes (#28459) ----------------
// Export: logged-in user mints a one-line code `BC-XXXX-XXXX-XXXX`. We only store its salted SHA-256
// hash at /recoverCodes/{hash} → { norm, username, at }; the cloud /accounts/{norm} holds the profile.
// Restore (new browser/device): code + a NEW PIN → local account rebuilt from the cloud profile with a fresh PIN hash.

function genRecoveryToken() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  try {
    const arr = new Uint8Array(12);
    crypto.getRandomValues(arr);
    for (let i = 0; i < 12; i++) s += A[arr[i] % A.length];
  } catch (_) {
    for (let i = 0; i < 12; i++) s += A[Math.floor(Math.random() * A.length)];
  }
  return `BC-${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8, 12)}`;
}

export async function createRecoveryCode({ norm, username }) {
  const n = String(norm || '').trim().toLowerCase();
  if (!n) return { ok: false, error: '로그인한 계정만 복구 코드를 만들 수 있어요.' };
  const token = genRecoveryToken();
  const hash = await hashPin(token.toUpperCase(), 'bluffclub-recover-v1');
  const key = String(hash).replace(/[^a-zA-Z0-9]/g, '').slice(0, 64);
  try {
    await fbPut('/recoverCodes/' + enc(key), { norm: n, username: username || n, at: Date.now() });
  } catch (_) {
    return { ok: false, error: '서버 연결에 실패했어요. 잠시 후 다시 시도해 주세요.' };
  }
  try {
    const list = JSON.parse(localStorage.getItem('bluffclub.recovery.v1') || '[]');
    list.unshift({ norm: n, code: token, at: Date.now() });
    localStorage.setItem('bluffclub.recovery.v1', JSON.stringify(list.slice(0, 5)));
  } catch (_) {}
  return { ok: true, code: token };
}

export async function restoreAccountByCode(codeRaw, newPin) {
  const token = String(codeRaw || '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
  if (!/^BC-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(token)) return { ok: false, error: '복구 코드 형식이 올바르지 않아요. (예: BC-XXXX-XXXX-XXXX)' };
  if (!newPin || String(newPin).length < 4) return { ok: false, error: '새 PIN을 4자리 이상으로 정해 주세요.' };
  const hash = await hashPin(token, 'bluffclub-recover-v1');
  const key = String(hash).replace(/[^a-zA-Z0-9]/g, '').slice(0, 64);
  let rec = null;
  try {
    rec = await fbGet('/recoverCodes/' + enc(key));
  } catch (_) {
    return { ok: false, error: '서버 연결에 실패했어요. 잠시 후 다시 시도해 주세요.' };
  }
  if (!rec || !rec.norm) return { ok: false, error: '유효하지 않은 복구 코드예요.' };
  const norm = normUser(rec.norm);
  let cloud = null;
  try {
    cloud = await fbGet('/accounts/' + enc(norm));
  } catch (_) {}
  const username = (cloud && cloud.username) || rec.username || norm;
  const prof = Object.assign(defaultProfile(username), (cloud && cloud.profile) || {}, { nickname: (cloud && cloud.profile && cloud.profile.nickname) || username, updatedAt: Date.now() });
  const salt = 'r' + Math.random().toString(36).slice(2) + Date.now().toString(36);
  const pinHash = await hashPin(String(newPin), salt);
  const now = Date.now();
  const accounts = Storage._accounts();
  accounts[norm] = { username, norm, salt, hash: pinHash, createdAt: (accounts[norm] && accounts[norm].createdAt) || now, updatedAt: now, profile: prof };
  Storage._saveAccounts(accounts);
  // v3.4.2 #38373: recovery sets a NEW PIN → overwrite the shared credential record so the new PIN works on any browser
  try { Storage.syncAccountToCloud(accounts[norm], true).catch(() => {}); } catch (_) {}
  // log in as the restored account
  const identity = Storage.identityFor(accounts[norm]);
  return { ok: true, identity, username, nickname: prof.nickname };
}

// ---------------- admin: grant bonus chips to ALL accounts ----------------

export async function adminGrantAll(amountRaw) {
  const amt = Math.max(0, Math.round(Number(amountRaw) || 0));
  if (!amt) return { ok: false, error: '지급할 금액을 1 이상으로 입력해 주세요.' };
  const users = await adminListUsers();
  const targets = users.filter((u) => u.hasAccount && u.id && u.id !== ADMIN_USERNAME);
  let done = 0;
  const failed = [];
  for (const u of targets) {
    const r = await adminModifyUser(u.id, { kind: 'add', amount: amt });
    if (r.ok) done += 1;
    else failed.push(u.id);
  }
  return { ok: true, total: targets.length, done, failed, amt };
}
