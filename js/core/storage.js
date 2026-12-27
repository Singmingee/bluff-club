// BLUFF CLUB — account & persistent storage layer.
// - Local-first: accounts + profiles live in localStorage (keyed by normalized username).
// - Passwords/PINs: salted SHA-256 via Web Crypto (never stored in plain text).
// - Cloud sync: Firebase Realtime Database REST hook, isolated here and OFF until a URL is set
//   (window.BLUFF_CLUB_FIREBASE_URL = 'https://<project>-default-rtdb.firebaseio.com').
//   When enabled: profile is PUT under /bluffclub/accounts/<normalized-username>.json and
//   pulled (newer updatedAt wins) on sign-in — no UI code needs to change.

import { defaultShop, normalizeShop } from './shop.js?v=3.5.6';
import { fbRequest } from '../multi/net.js?v=3.5.6';

const ACC_KEY = 'bluffclub.accounts.v1';
const SESSION_KEY = 'bluffclub.session.v1';
const GUEST_KEY = 'bluffclub.guest.v1';
// v2.1 #28182: one-time cumulative profit/loss reset migration flag (per device).
const STATS_RESET_V21_KEY = 'bluffclub.migration.statsResetV21';
export const DEFAULT_RTDB_BASE = 'https://card-game-e5dc6-default-rtdb.firebaseio.com';

export const ADMIN_USERNAME = 'singmingee';
export const START_CHIPS = 10000;
export const DAILY_BONUS = 2500;
export const BAILOUT_CHIPS = 3000;
export const BAILOUT_THRESHOLD = 200;
export const GUEST_DEFAULT_NICK = '게스트';
export const NICKNAME_MIN = 2;
export const NICKNAME_MAX = 12;

// Display nickname guards (2~12 chars, Korean/English/digits, no profanity).
const PROFANITY = ['시발', '씨발', '병신', '개새끼', '개색끼', '좆', '지랄', '미친놈', '엠창', '느금마', '창녀', '걸레', 'fuck', 'shit', 'bitch', 'asshole', 'bastard', 'cunt', 'dick', 'whore', 'nigger', 'faggot'];

export function validateNickname(raw) {
  const t = String(raw ?? '').trim();
  if (!t) return '닉네임을 입력해 주세요.';
  if (t.length < NICKNAME_MIN) return '닉네임은 2자 이상이어야 합니다.';
  if (t.length > NICKNAME_MAX) return '닉네임은 12자 이하로 정해 주세요.';
  if (/\s/.test(t)) return '닉네임에는 공백을 넣을 수 없어요.';
  if (!/^[가-힣a-zA-Z0-9]+$/.test(t)) return '닉네임은 한글·영문·숫자만 쓸 수 있어요.';
  const compact = t.toLowerCase().replace(/[^a-z0-9가-힣]/g, '');
  if (PROFANITY.some((w) => compact.includes(w))) return '사용할 수 없는 단어가 포함되어 있어요.';
  return null;
}

export function cleanNickname(raw) {
  return String(raw ?? '').replace(/\s+/g, ' ').trim().slice(0, NICKNAME_MAX);
}

export function fallbackNickname(name) {
  let t = String(name || '').replace(/[^가-힣a-zA-Z0-9]/g, '').slice(0, NICKNAME_MAX);
  if (t.length < NICKNAME_MIN) t = (t + 'player').slice(0, NICKNAME_MAX);
  return t;
}

export function defaultProfile(name) {
  return {
    nickname: name || GUEST_DEFAULT_NICK,
    chips: START_CHIPS,
    bestChips: START_CHIPS,
    streak: 0,
    bestStreak: 0,
    lastDaily: null,
    lastBailout: 0,
    muted: false,
    wildOn: true,
    difficulty: 'normal',
    pace: 'normal',
    ante: 250,
    history: [],
    stats: {},
    lbMe: { net: 0, wins: 0, played: 0 },
    shop: defaultShop(),
    // v2.5 profile decoration & progression
    status: '',
    avatar: null, // { type: 'skull' | 'upload', id?: 'skull_01' }
    avatarImg: '', // data URL (128x128 webp/jpeg) for uploaded avatars
    diffCleared: { easy: false, normal: false, hard: false },
    bestStage: 0, // ENDLESS 최고 연속 스테이지
    roulette: { last: null, streak: 0 }, // 일일 출석 룰렛
    minigame: { day: null, used: 0 }, // 하이로우 + 러시안 룰렛 합산 하루 30회
    // v2.7 #33800 은행 ATM — 지갑 CHIPS 와 분리된 안전 금고(BANK) + 최근 입출금 내역 20건
    bank: 0,
    bankLog: [],
    // v2.9 #34796: VIP 고액 테이블 티어 + 오늘의 미션 3종 전용 저장 키 (dailyMissions)
    tableTier: 'normal',
    dailyMissions: { day: null, progress: {}, claimed: {}, bonusClaimed: false },
    // v3.2 #36281: daily special-rule challenge — first clear of the day (00:00 KST reset)
    dailyChallenge: { lastDay: null, totalClears: 0, lastReward: 0 },
    // v3.4 — settings (supply crate auto-open OFF by default · room theme · light mood)
    settings: { autoOpenCrate: false, roomTheme: 'basement', lightMood: 'tungsten', origMode: true },
    // v3.4 — DAILY JACKPOT 777 state (free daily spin 00:00 KST · tickets · 5-loss ceiling streak)
    // v3.5 (#38965): totalBet / totalWin → 잭팟 777 통계 (총 투입 · 총 회수 · 순수익 · 회수율)
    jackpot: { lastFree: null, tickets: { spin: 0, skin: 0, discount: 0, minigame: 0 }, lossStreak: 0, totalSpins: 0, totalBet: 0, totalWin: 0, bestWin: 0, lastResult: null },
    // v3.5 (#38965): 전적 리포트용 누적 전투 기록 (샷건 명중 · 자공탄 성공 · 도구별 사용 횟수)
    combat: { shots: 0, hits: 0, selfShots: 0, selfBlanks: 0, itemUses: {} },
    updatedAt: Date.now(),
  };
}

function mergeProfile(base, saved) {
  const out = Object.assign({}, base, saved || {});
  out.stats = Object.assign({}, (saved && saved.stats) || {});
  out.lbMe = Object.assign({ net: 0, wins: 0, played: 0 }, (saved && saved.lbMe) || {});
  out.history = Array.isArray(out.history) ? out.history : [];
  out.chips = Number.isFinite(Number(out.chips)) ? Math.max(0, Math.round(Number(out.chips))) : START_CHIPS;
  out.bestChips = Math.max(Number(out.bestChips) || 0, out.chips);
  out.bestStreak = Number(out.bestStreak) || 0;
  out.streak = Number(out.streak) || 0;
  out.nickname = cleanNickname(out.nickname) || base.nickname;
  out.shop = normalizeShop(out.shop);
  if (!['easy', 'normal', 'hard', 'hardcore'].includes(out.difficulty)) out.difficulty = 'normal';
  if (!['slow', 'normal', 'fast'].includes(out.pace)) out.pace = 'normal';
  out.ante = [100, 250, 500, 1000].includes(Number(out.ante)) ? Number(out.ante) : 250;
  out.status = typeof out.status === 'string' ? out.status.slice(0, 30) : '';
  out.avatar = out.avatar && typeof out.avatar === 'object' ? out.avatar : null;
  out.avatarImg = typeof out.avatarImg === 'string' && out.avatarImg.startsWith('data:image/') ? out.avatarImg : '';
  out.diffCleared = Object.assign({ easy: false, normal: false, hard: false }, out.diffCleared || {});
  out.bestStage = Math.max(0, Math.round(Number(out.bestStage) || 0));
  out.roulette = Object.assign({ last: null, streak: 0 }, out.roulette || {});
  out.minigame = Object.assign({ day: null, used: 0 }, out.minigame || {});
  out.bank = Number.isFinite(Number(out.bank)) ? Math.max(0, Math.round(Number(out.bank))) : 0;
  out.bankLog = Array.isArray(out.bankLog) ? out.bankLog.filter((x) => x && typeof x === 'object').slice(0, 20) : [];
  out.tableTier = ['normal', 'vip', 'high'].includes(out.tableTier) ? out.tableTier : 'normal';
  {
    const dm = out.dailyMissions && typeof out.dailyMissions === 'object' ? out.dailyMissions : {};
    out.dailyMissions = {
      day: typeof dm.day === 'string' ? dm.day : null,
      progress: dm.progress && typeof dm.progress === 'object' ? dm.progress : {},
      claimed: dm.claimed && typeof dm.claimed === 'object' ? dm.claimed : {},
      bonusClaimed: !!dm.bonusClaimed,
    };
  }
  {
    const dc = out.dailyChallenge && typeof out.dailyChallenge === 'object' ? out.dailyChallenge : {};
    out.dailyChallenge = {
      lastDay: typeof dc.lastDay === 'string' ? dc.lastDay : null,
      totalClears: Math.max(0, Math.round(Number(dc.totalClears) || 0)),
      lastReward: Math.max(0, Math.round(Number(dc.lastReward) || 0)),
    };
  }
  out.endless = !!out.endless;
  {
    const st = out.settings && typeof out.settings === 'object' ? out.settings : {};
    let room = ['basement', 'warehouse', 'bunker', 'wine_cellar'].includes(st.roomTheme) ? st.roomTheme : 'basement';
    let mood = ['tungsten', 'fluorescent', 'bloodmoon'].includes(st.lightMood) ? st.lightMood : 'tungsten';
    // v3.4.1 #38177: theme is now purchased in the shop — a saved theme that isn't owned falls back to the free default
    const ownedThemes = (out.shop && out.shop.owned && Array.isArray(out.shop.owned.theme)) ? out.shop.owned.theme : [];
    if (room !== 'basement' && !ownedThemes.includes(room)) room = 'basement';
    if (mood !== 'tungsten' && !ownedThemes.includes(mood)) mood = 'tungsten';
    out.settings = {
      autoOpenCrate: st.autoOpenCrate === true,
      roomTheme: room,
      lightMood: mood,
      origMode: st.origMode !== false, // v3.5.6 원작 모드 기본 ON
    };
  }
  {
    const jp = out.jackpot && typeof out.jackpot === 'object' ? out.jackpot : {};
    const tk = jp.tickets && typeof jp.tickets === 'object' ? jp.tickets : {};
    out.jackpot = {
      lastFree: typeof jp.lastFree === 'string' ? jp.lastFree : null,
      tickets: {
        spin: Math.max(0, Math.round(Number(tk.spin) || 0)),
        skin: Math.max(0, Math.round(Number(tk.skin) || 0)),
        discount: Math.max(0, Math.round(Number(tk.discount) || 0)),
        minigame: Math.max(0, Math.round(Number(tk.minigame) || 0)),
      },
      lossStreak: Math.max(0, Math.round(Number(jp.lossStreak) || 0)),
      totalSpins: Math.max(0, Math.round(Number(jp.totalSpins) || 0)),
      totalBet: Math.max(0, Math.round(Number(jp.totalBet) || 0)),
      totalWin: Math.max(0, Math.round(Number(jp.totalWin) || 0)),
      bestWin: Math.max(0, Math.round(Number(jp.bestWin) || 0)),
      lastResult: jp.lastResult && typeof jp.lastResult === 'object' ? jp.lastResult : null,
    };
  }
  {
    // v3.5 (#38965): combat stats — missing fields safely start from 0 (legacy profiles pay nothing)
    const cb = out.combat && typeof out.combat === 'object' ? out.combat : {};
    const uses = cb.itemUses && typeof cb.itemUses === 'object' ? cb.itemUses : {};
    const cleanUses = {};
    for (const k of Object.keys(uses)) {
      const v = Math.max(0, Math.round(Number(uses[k]) || 0));
      if (v > 0 && /^[a-z]+$/.test(k)) cleanUses[k] = v;
    }
    out.combat = {
      shots: Math.max(0, Math.round(Number(cb.shots) || 0)),
      hits: Math.max(0, Math.round(Number(cb.hits) || 0)),
      selfShots: Math.max(0, Math.round(Number(cb.selfShots) || 0)),
      selfBlanks: Math.max(0, Math.round(Number(cb.selfBlanks) || 0)),
      itemUses: cleanUses,
    };
  }
  return out;
}

function readJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const v = JSON.parse(raw);
    return v === null || v === undefined ? fallback : v;
  } catch (_) {
    return fallback;
  }
}

function writeJSON(key, val) {
  try {
    localStorage.setItem(key, JSON.stringify(val));
    return true;
  } catch (_) {
    return false;
  }
}

export function normUser(u) {
  return String(u || '').trim().toLowerCase();
}

// ---------------- v2.1 one-time stats reset (#28182) ----------------
// Wipes ONLY cumulative profit/loss + win/loss counters (lbMe.net/wins/played, per-game played/wins/
// losses/best, current streak) on every account stored on this device + the guest profile.
// Accounts, PIN hashes, nicknames, chips, owned/equipped shop items, records and history stay intact.
// Guarded by the localStorage flag `statsResetV21` → runs EXACTLY ONCE per device, never wipes new matches.
function zeroProfileStats(prof) {
  if (!prof || typeof prof !== 'object') return false;
  let changed = false;
  const lb = prof.lbMe && typeof prof.lbMe === 'object' ? prof.lbMe : null;
  if (!lb || Number(lb.net) || Number(lb.wins) || Number(lb.played)) {
    prof.lbMe = { net: 0, wins: 0, played: 0 };
    changed = true;
  }
  if (prof.stats && typeof prof.stats === 'object') {
    for (const g of Object.keys(prof.stats)) {
      const s = prof.stats[g];
      if (!s || typeof s !== 'object') continue;
      if (Number(s.played) || Number(s.wins) || Number(s.losses) || Number(s.best)) {
        s.played = 0; s.wins = 0; s.losses = 0; s.best = 0;
        changed = true;
      }
    }
  }
  if (Number(prof.streak)) {
    prof.streak = 0;
    changed = true;
  }
  return changed;
}

export function runStatsResetV21() {
  let already = false;
  try { already = localStorage.getItem(STATS_RESET_V21_KEY) === '1'; } catch (_) { already = false; }
  if (already) return false;
  try {
    const accounts = Storage._accounts();
    for (const norm of Object.keys(accounts)) {
      const prof = accounts[norm] && accounts[norm].profile;
      if (prof && typeof prof === 'object') zeroProfileStats(prof);
    }
    Storage._saveAccounts(accounts);
    const guest = readJSON(GUEST_KEY, null);
    if (guest && typeof guest === 'object') {
      zeroProfileStats(guest);
      writeJSON(GUEST_KEY, guest);
    }
  } catch (_) {}
  try { localStorage.setItem(STATS_RESET_V21_KEY, '1'); } catch (_) {}
  return true;
}

function hex(buf) {
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

function randomSalt() {
  try {
    const arr = new Uint8Array(16);
    crypto.getRandomValues(arr);
    return hex(arr);
  } catch (_) {
    return 's' + Math.random().toString(36).slice(2) + Date.now().toString(36);
  }
}

// Fallback hash for non-secure contexts where crypto.subtle is unavailable.
function fallbackHash(str) {
  let h1 = 0xdeadbeef ^ str.length;
  let h2 = 0x41c6ce57 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  let out = (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
  // stretch
  for (let k = 0; k < 3; k++) {
    let x = 0x811c9dc5;
    for (let i = 0; i < out.length; i++) {
      x ^= out.charCodeAt(i);
      x = Math.imul(x, 0x01000193);
    }
    out = (x >>> 0).toString(16).padStart(8, '0') + out.slice(0, 56);
  }
  return out;
}

export async function hashPin(pin, salt) {
  const input = salt + ':' + String(pin);
  try {
    if (globalThis.crypto && crypto.subtle && globalThis.TextEncoder) {
      const data = new TextEncoder().encode('bluffclub|' + input);
      const digest = await crypto.subtle.digest('SHA-256', data);
      return 'sha256$' + hex(digest);
    }
  } catch (_) {}
  return 'fallback$' + fallbackHash('bluffclub|' + input);
}

export function validateUsername(u) {
  const t = String(u || '').trim();
  if (t.length < 2) return '닉네임은 2글자 이상이어야 합니다.';
  if (t.length > 16) return '닉네임은 16글자 이하로 정해 주세요.';
  if (!/^[가-힣a-zA-Z0-9_.]+$/.test(t)) return '닉네임은 한글·영문·숫자·_·.만 쓸 수 있습니다.';
  return null;
}

export function validatePin(p) {
  const s = String(p || '');
  if (s.length < 4) return '비밀번호(PIN)는 4자리 이상이어야 합니다.';
  if (s.length > 32) return '비밀번호(PIN)는 32자리 이하로 정해 주세요.';
  if (/\s/.test(s)) return '비밀번호에는 공백을 넣을 수 없습니다.';
  return null;
}

// ---------------- Cloud sync hook (Firebase Realtime Database REST) ----------------

// v3.4.2 #38373: QA runs set __BLUFF_QA__.noCloudPush → never touch the shared cloud DB for accounts / profiles.
export function cloudAllowed() {
  try { if (globalThis.__BLUFF_QA__ && globalThis.__BLUFF_QA__.noCloudPush) return false; } catch (_) {}
  return true;
}

// v3.4.2 #38373 — shared account credential record (cross-browser / cross-device login).
// Stored at the same RTDB node as the cloud profile: bluffClub/accounts/{norm} = { username, norm, salt, hash,
// nickname, createdAt, updatedAt, profile }. The PIN itself is NEVER stored — only the salted SHA-256 hash.
export const ACCOUNT_AUTH = {
  path(norm) { return `/accounts/${encodeURIComponent(norm)}`; },
  // → { ok:true, record } | { ok:false, record:null, reason } (network / DB unreachable)
  // v3.4.3 #38499: a single failed GET no longer turns into a bare "network error" — fbRequest retries 3× with a
  // 12 s timeout and the real reason is logged + returned so the login modal can tell what actually went wrong.
  async fetch(norm) {
    if (!cloudAllowed()) return { ok: true, record: null, skipped: true };
    try {
      const rec = await fbRequest('GET', this.path(norm));
      return { ok: true, record: rec && typeof rec === 'object' ? rec : null };
    } catch (e) {
      const reason = (e && e.reason) || (e && (e.name || 'Error') + ': ' + (e.message || String(e))) || 'unknown';
      try { console.warn('[BLUFF CLUB] ACCOUNT_AUTH.fetch failed:', norm, '→', reason); } catch (_) {}
      return { ok: false, record: null, reason };
    }
  },
  // PATCH = merge only the credential fields (never clobbers the cloud profile living in the same node)
  async save(norm, rec) {
    if (!cloudAllowed()) return false;
    try {
      await fbRequest('PATCH', this.path(norm), rec);
      return true;
    } catch (e) {
      try { console.warn('[BLUFF CLUB] ACCOUNT_AUTH.save failed:', norm, '→', (e && e.reason) || (e && e.message) || e); } catch (_) {}
      return false;
    }
  },
};

function authRecordOf(acc) {
  return {
    username: acc.username,
    norm: acc.norm,
    salt: acc.salt,
    hash: acc.hash,
    nickname: (acc.profile && acc.profile.nickname) || acc.username,
    createdAt: Number(acc.createdAt) || Date.now(),
    updatedAt: Date.now(),
  };
}

export const CLOUD_SYNC = {
  url: '',
  _timer: null,
  _pushing: 0,
  lastPullAt: 0,
  enabled() {
    return !!this.url;
  },
  configure(url) {
    this.url = String(url || '').replace(/\/+$/, '');
  },
  // A debounced local change is still on its way up → remote snapshots read right now are older than local.
  busy() {
    return !!this._timer || this._pushing > 0;
  },
  // v3.4.4 #38572/#38581: a fresh cloud login whose profile could not be read yet keeps `cloudPending` on the
  // account → push is refused so local 10,000-chip defaults can never overwrite the real server profile.
  _pushBlocked(identity) {
    try {
      const acc = Storage.getAccount(identity && identity.norm);
      return !!(acc && acc.cloudPending);
    } catch (_) { return false; }
  },
  // v3.4.4 #38572/#38581: fbRequest (12 s timeout · GET retry ×3 + cache-bust · PATCH merge) instead of a bare
  // fetch() — mobile / in-app browsers silently failed it and profiles fell back to the 10,000-chip default.
  async push(identity, profile) {
    if (!this.enabled() || !cloudAllowed() || !identity || !identity.norm) return false;
    if (this._pushBlocked(identity)) return false;
    this._pushing += 1;
    try {
      const now = Date.now();
      const prof = Object.assign({}, profile, { updatedAt: Number(profile && profile.updatedAt) || now });
      const payload = { username: identity.username, updatedAt: now, profile: prof };
      // PATCH (not PUT) so the credential record (salt / hash) in the same node survives every profile sync
      await fbRequest('PATCH', `/accounts/${encodeURIComponent(identity.norm)}`, payload);
      return true;
    } catch (e) {
      try { console.warn('[BLUFF CLUB] CLOUD_SYNC.push failed:', identity.norm, '→', (e && e.reason) || (e && e.message) || e); } catch (_) {}
      return false;
    } finally {
      this._pushing = Math.max(0, this._pushing - 1);
    }
  },
  schedulePush(identity, profile) {
    if (!this.enabled() || !cloudAllowed() || !identity || !identity.norm) return;
    clearTimeout(this._timer);
    // Snapshot now so later mutations don't race the debounce.
    const snap = JSON.parse(JSON.stringify(profile));
    this._timer = setTimeout(() => {
      this._timer = null;
      this.push(identity, snap);
    }, 900);
  },
  // → { ok, profile, updatedAt, reason? } — ok:false means the DB could not be reached (NOT "no profile").
  async pull(identity, opts) {
    if (!this.enabled() || !cloudAllowed() || !identity || !identity.norm) return { ok: false, profile: null, updatedAt: 0, disabled: true };
    try {
      const data = await fbRequest('GET', `/accounts/${encodeURIComponent(identity.norm)}`, undefined, opts);
      this.lastPullAt = Date.now();
      const prof = data && data.profile && typeof data.profile === 'object' ? data.profile : null;
      return { ok: true, profile: prof, updatedAt: prof ? (Number(prof.updatedAt) || 0) : 0 };
    } catch (e) {
      const reason = (e && e.reason) || (e && e.message) || 'unknown';
      try { console.warn('[BLUFF CLUB] CLOUD_SYNC.pull failed:', identity.norm, '→', reason); } catch (_) {}
      return { ok: false, profile: null, updatedAt: 0, reason };
    }
  },
};

// ---------------- Storage API ----------------

export const Storage = {
  _accounts() {
    const a = readJSON(ACC_KEY, {});
    return a && typeof a === 'object' ? a : {};
  },
  _saveAccounts(a) {
    return writeJSON(ACC_KEY, a);
  },
  accountCount() {
    return Object.keys(this._accounts()).length;
  },
  getAccount(norm) {
    return this._accounts()[normUser(norm)] || null;
  },

  identityFor(acc) {
    return { guest: false, norm: acc.norm, username: acc.username, isAdmin: acc.norm === ADMIN_USERNAME };
  },

  restoreSession() {
    const sess = readJSON(SESSION_KEY, null);
    if (!sess || !sess.norm) return null;
    const acc = this.getAccount(sess.norm);
    if (!acc) return null;
    // v3.4.2 #38373: existing device-only accounts get their salted hash record backfilled to the cloud DB (background)
    try { this.syncAccountToCloud(acc).catch(() => {}); } catch (_) {}
    return this.identityFor(acc);
  },

  // v3.4.2 #38373: make sure the shared cloud credential record exists (backfill legacy local-only accounts).
  // Never overwrites a record that already carries a credential.
  async syncAccountToCloud(acc, force = false) {
    if (!acc || !acc.norm || !acc.salt || !acc.hash) return false;
    const chk = await ACCOUNT_AUTH.fetch(acc.norm);
    if (!chk.ok) return false;
    if (!force && chk.record && chk.record.hash && chk.record.salt) return false;
    const okSaved = await ACCOUNT_AUTH.save(acc.norm, authRecordOf(acc));
    // also seed the cloud profile so another browser gets chips / skins / themes right after logging in —
    // v3.4.4: only when the cloud node has no profile yet (never overwrite an existing server profile)
    if (okSaved && acc.profile && !(chk.record && chk.record.profile)) { try { await CLOUD_SYNC.push(this.identityFor(acc), acc.profile); } catch (_) {} }
    return okSaved;
  },

  // v3.4.4 #38572/#38581: replace the local account profile with a newer cloud profile (merged + normalized).
  adoptCloudProfile(identity, remote, remoteAt) {
    if (!identity || identity.guest || !identity.norm || !remote || typeof remote !== 'object') return null;
    const accounts = this._accounts();
    const acc = accounts[identity.norm];
    if (!acc) return null;
    const merged = mergeProfile(defaultProfile(acc.username || identity.username), remote);
    merged.updatedAt = Math.max(Number(remoteAt) || 0, Number(merged.updatedAt) || 0);
    acc.profile = JSON.parse(JSON.stringify(merged));
    acc.updatedAt = Date.now();
    delete acc.cloudPending;
    this._saveAccounts(accounts);
    return merged;
  },
  clearCloudPending(norm) {
    const accounts = this._accounts();
    const acc = accounts[norm];
    if (acc && acc.cloudPending) { delete acc.cloudPending; this._saveAccounts(accounts); return true; }
    return false;
  },

  loadProfile(identity) {
    if (identity && !identity.guest && identity.norm) {
      const acc = this.getAccount(identity.norm);
      if (acc) return mergeProfile(defaultProfile(acc.username), acc.profile);
    }
    const saved = readJSON(GUEST_KEY, null);
    const prof = mergeProfile(defaultProfile(GUEST_DEFAULT_NICK), saved);
    // Migrate legacy guest profiles that stored a hardcoded personal name.
    if (prof.nickname === '승민' || !prof.nickname) {
      prof.nickname = GUEST_DEFAULT_NICK;
      try { writeJSON(GUEST_KEY, prof); } catch (_) {}
    }
    return prof;
  },

  saveProfile(identity, profile) {
    // v3.4.4: strictly increasing updatedAt so "newer wins" holds across browsers even within the same millisecond
    const prevAt = Number(profile.updatedAt) || 0;
    profile.updatedAt = Math.max(Date.now(), prevAt + 1);
    if (identity && !identity.guest && identity.norm) {
      const accounts = this._accounts();
      const acc = accounts[identity.norm];
      if (acc) {
        acc.profile = JSON.parse(JSON.stringify(profile));
        acc.updatedAt = profile.updatedAt;
        this._saveAccounts(accounts);
        // v3.4.4 #38572/#38581: always a safe PATCH via fbRequest — except while a fresh cloud login has not
        // read the server profile yet (cloudPending), so defaults can never clobber real chips.
        if (!acc.cloudPending) CLOUD_SYNC.schedulePush(identity, profile);
      }
    } else {
      writeJSON(GUEST_KEY, profile);
    }
  },

  async signup(username, pin, nickname) {
    const errU = validateUsername(username);
    if (errU) return { ok: false, error: errU };
    const errP = validatePin(pin);
    if (errP) return { ok: false, error: errP };
    const name = String(username).trim();
    const hasNick = nickname !== undefined && nickname !== null && String(nickname).trim() !== '';
    if (hasNick) {
      const errN = validateNickname(nickname);
      if (errN) return { ok: false, error: errN };
    }
    const display = hasNick ? cleanNickname(nickname) : fallbackNickname(name);
    const norm = normUser(name);
    const accounts = this._accounts();
    if (accounts[norm]) return { ok: false, error: '이미 가입된 아이디입니다. 로그인해 주세요.' };
    // v3.4.2 #38373: an account created on another browser/device lives in the shared credential record → block duplicates
    const cloudChk = await ACCOUNT_AUTH.fetch(norm);
    if (cloudChk.ok && cloudChk.record && cloudChk.record.hash && cloudChk.record.salt) {
      return { ok: false, error: '이미 가입된 아이디입니다. 로그인해 주세요.' };
    }
    const salt = randomSalt();
    const hash = await hashPin(pin, salt);
    const now = Date.now();
    const acc = { username: name, norm, salt, hash, createdAt: now, updatedAt: now, profile: Object.assign(defaultProfile(display), { nickname: display, updatedAt: now }) };
    accounts[norm] = acc;
    this._saveAccounts(accounts);
    writeJSON(SESSION_KEY, { norm });
    const identity = this.identityFor(acc);
    // credential record first (another browser can sign in at once), then the debounced cloud profile push
    if (cloudChk.ok) { try { await ACCOUNT_AUTH.save(norm, authRecordOf(acc)); } catch (_) {} }
    CLOUD_SYNC.schedulePush(identity, acc.profile);
    return { ok: true, identity };
  },

  async login(username, pin) {
    const norm = normUser(username);
    if (!norm) return { ok: false, error: '닉네임을 입력해 주세요.' };
    if (!pin) return { ok: false, error: '비밀번호(PIN)를 입력해 주세요.' };
    const accounts = this._accounts();
    let acc = accounts[norm];
    let fromCloud = false;
    let cloudRec = null;
    if (!acc) {
      // v3.4.2 #38373: not on this browser/device → look up the shared credential record (salt + SHA-256 hash)
      const cloudChk = await ACCOUNT_AUTH.fetch(norm);
      if (!cloudChk.ok) return { ok: false, error: '네트워크에 연결할 수 없어 로그인하지 못했어요. 잠시 후 다시 시도해 주세요.' };
      const rec = cloudChk.record;
      if (!rec || !rec.hash || !rec.salt) return { ok: false, error: '가입되지 않은 닉네임입니다. 회원가입해 주세요.' };
      const cloudHash = await hashPin(pin, rec.salt);
      if (cloudHash !== rec.hash) return { ok: false, error: '비밀번호(PIN)가 일치하지 않습니다.' };
      const now = Date.now();
      acc = {
        username: rec.username || String(username).trim(),
        norm,
        salt: rec.salt,
        hash: rec.hash,
        createdAt: Number(rec.createdAt) || now,
        updatedAt: now,
        profile: null,
        cloudPending: true, // until the real server profile has been read — push stays blocked meanwhile
      };
      accounts[norm] = acc;
      this._saveAccounts(accounts);
      fromCloud = true;
      cloudRec = rec;
    } else {
      const hash = await hashPin(pin, acc.salt);
      if (hash !== acc.hash) return { ok: false, error: '비밀번호(PIN)가 일치하지 않습니다.' };
    }
    writeJSON(SESSION_KEY, { norm });
    const identity = this.identityFor(acc);
    // v3.4.4 #38572/#38581: the account node ACCOUNT_AUTH.fetch just returned already carries `profile`
    // (chips · skins · theme · stats). Use it at once instead of discarding it and re-pulling — the old code
    // threw it away, a raw fetch() pull failed silently on mobile, and the profile fell back to 10,000 chips.
    let remote = null;
    let remoteAt = 0;
    let pullOk = false;
    if (fromCloud && cloudRec && cloudRec.profile && typeof cloudRec.profile === 'object') {
      remote = cloudRec.profile;
      remoteAt = Number(remote.updatedAt) || 0;
      pullOk = true;
    } else {
      const pulled = await CLOUD_SYNC.pull(identity, fromCloud ? undefined : { timeoutMs: 4000, tries: 2 });
      pullOk = !!(pulled && pulled.ok);
      if (pullOk && pulled.profile) { remote = pulled.profile; remoteAt = Number(pulled.updatedAt) || 0; }
    }
    if (fromCloud) {
      if (remote) {
        acc.profile = mergeProfile(defaultProfile(acc.username), remote);
        acc.profile.updatedAt = Math.max(remoteAt, Number(acc.profile.updatedAt) || 0);
        delete acc.cloudPending;
      } else {
        // cloud profile still unread (network failure) — run on defaults locally (updatedAt 0) but NEVER
        // overwrite the server copy: cloudPending blocks push until state.pullCloudProfile() reads it.
        acc.profile = Object.assign(defaultProfile(acc.username), { updatedAt: 0 });
        acc.cloudPending = true;
      }
      acc.updatedAt = Date.now();
      this._saveAccounts(accounts);
    } else {
      const localAt = acc.profile ? Number(acc.profile.updatedAt) || 0 : 0;
      if (remote && remoteAt > localAt) {
        // another browser/device played later → the newer cloud profile wins immediately
        acc.profile = mergeProfile(defaultProfile(acc.username), remote);
        acc.profile.updatedAt = Math.max(remoteAt, Number(acc.profile.updatedAt) || 0);
        acc.updatedAt = Date.now();
        this._saveAccounts(accounts);
      } else if (pullOk && acc.profile && localAt > remoteAt) {
        // local profile is newer than the cloud copy → push it up so other browsers get it
        CLOUD_SYNC.schedulePush(identity, acc.profile);
      }
    }
    // v3.4.2 #38373: legacy local-only account → backfill its credential record so other browsers can sign in
    if (!fromCloud) { try { this.syncAccountToCloud(acc).catch(() => {}); } catch (_) {} }
    return { ok: true, identity };
  },

  logout() {
    writeJSON(SESSION_KEY, null);
    try {
      localStorage.removeItem(SESSION_KEY);
    } catch (_) {}
  },

  guest() {
    this.logout();
  },

  listUsernames() {
    return Object.values(this._accounts()).map((a) => a.username);
  },
  allAccounts() {
    return Object.values(this._accounts()).filter((a) => a && a.norm);
  },
};
