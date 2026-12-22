// BLUFF CLUB — account & persistent storage layer.
// - Local-first: accounts + profiles live in localStorage (keyed by normalized username).
// - Passwords/PINs: salted SHA-256 via Web Crypto (never stored in plain text).
// - Cloud sync: Firebase Realtime Database REST hook, isolated here and OFF until a URL is set
//   (window.BLUFF_CLUB_FIREBASE_URL = 'https://<project>-default-rtdb.firebaseio.com').
//   When enabled: profile is PUT under /bluffclub/accounts/<normalized-username>.json and
//   pulled (newer updatedAt wins) on sign-in — no UI code needs to change.

import { defaultShop, normalizeShop } from './shop.js';

const ACC_KEY = 'bluffclub.accounts.v1';
const SESSION_KEY = 'bluffclub.session.v1';
const GUEST_KEY = 'bluffclub.guest.v1';
export const DEFAULT_RTDB_BASE = 'https://card-game-e5dc6-default-rtdb.firebaseio.com';

export const ADMIN_USERNAME = 'singmingee';
export const START_CHIPS = 10000;
export const DAILY_BONUS = 2500;
export const BAILOUT_CHIPS = 3000;
export const BAILOUT_THRESHOLD = 200;

export function defaultProfile(name) {
  return {
    nickname: name || '승민',
    chips: START_CHIPS,
    bestChips: START_CHIPS,
    streak: 0,
    bestStreak: 0,
    lastDaily: null,
    lastBailout: 0,
    muted: false,
    wildOn: true,
    history: [],
    stats: {},
    lbMe: { net: 0, wins: 0, played: 0 },
    shop: defaultShop(),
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
  out.shop = normalizeShop(out.shop);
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

export const CLOUD_SYNC = {
  url: '',
  _timer: null,
  enabled() {
    return !!this.url;
  },
  configure(url) {
    this.url = String(url || '').replace(/\/+$/, '');
  },
  async push(identity, profile) {
    if (!this.enabled() || !identity || !identity.norm) return;
    try {
      const payload = { username: identity.username, updatedAt: Date.now(), profile: Object.assign({}, profile, { updatedAt: Date.now() }) };
      await fetch(`${this.url}/bluffClub/accounts/${encodeURIComponent(identity.norm)}.json`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
    } catch (_) {}
  },
  schedulePush(identity, profile) {
    if (!this.enabled() || !identity || !identity.norm) return;
    clearTimeout(this._timer);
    // Snapshot now so later mutations don't race the debounce.
    const snap = JSON.parse(JSON.stringify(profile));
    this._timer = setTimeout(() => {
      this.push(identity, snap);
    }, 900);
  },
  async pull(identity) {
    if (!this.enabled() || !identity || !identity.norm) return null;
    try {
      const res = await fetch(`${this.url}/bluffClub/accounts/${encodeURIComponent(identity.norm)}.json`);
      if (!res.ok) return null;
      const data = await res.json();
      if (data && data.profile && Number(data.updatedAt) > Number((identity._localUpdatedAt) || 0)) {
        return data.profile;
      }
    } catch (_) {}
    return null;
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
    return this.identityFor(acc);
  },

  loadProfile(identity) {
    if (identity && !identity.guest && identity.norm) {
      const acc = this.getAccount(identity.norm);
      if (acc) return mergeProfile(defaultProfile(acc.username), acc.profile);
    }
    return mergeProfile(defaultProfile('승민'), readJSON(GUEST_KEY, null));
  },

  saveProfile(identity, profile) {
    profile.updatedAt = Date.now();
    if (identity && !identity.guest && identity.norm) {
      const accounts = this._accounts();
      const acc = accounts[identity.norm];
      if (acc) {
        acc.profile = JSON.parse(JSON.stringify(profile));
        acc.updatedAt = profile.updatedAt;
        this._saveAccounts(accounts);
        CLOUD_SYNC.schedulePush(identity, profile);
      }
    } else {
      writeJSON(GUEST_KEY, profile);
    }
  },

  async signup(username, pin) {
    const errU = validateUsername(username);
    if (errU) return { ok: false, error: errU };
    const errP = validatePin(pin);
    if (errP) return { ok: false, error: errP };
    const name = String(username).trim();
    const norm = normUser(name);
    const accounts = this._accounts();
    if (accounts[norm]) return { ok: false, error: '이미 가입된 닉네임입니다. 로그인해 주세요.' };
    const salt = randomSalt();
    const hash = await hashPin(pin, salt);
    const now = Date.now();
    const acc = { username: name, norm, salt, hash, createdAt: now, updatedAt: now, profile: Object.assign(defaultProfile(name), { updatedAt: now }) };
    accounts[norm] = acc;
    this._saveAccounts(accounts);
    writeJSON(SESSION_KEY, { norm });
    const identity = this.identityFor(acc);
    CLOUD_SYNC.schedulePush(identity, acc.profile);
    return { ok: true, identity };
  },

  async login(username, pin) {
    const norm = normUser(username);
    if (!norm) return { ok: false, error: '닉네임을 입력해 주세요.' };
    if (!pin) return { ok: false, error: '비밀번호(PIN)를 입력해 주세요.' };
    const accounts = this._accounts();
    const acc = accounts[norm];
    if (!acc) return { ok: false, error: '가입되지 않은 닉네임입니다. 회원가입해 주세요.' };
    const hash = await hashPin(pin, acc.salt);
    if (hash !== acc.hash) return { ok: false, error: '비밀번호(PIN)가 일치하지 않습니다.' };
    writeJSON(SESSION_KEY, { norm });
    const identity = this.identityFor(acc);
    // Optional cloud pull: newer remote profile wins.
    try {
      identity._localUpdatedAt = acc.profile ? acc.profile.updatedAt || 0 : 0;
      const remote = await CLOUD_SYNC.pull(identity);
      if (remote) {
        acc.profile = mergeProfile(defaultProfile(acc.username), remote);
        acc.updatedAt = Date.now();
        this._saveAccounts(accounts);
      }
      delete identity._localUpdatedAt;
    } catch (_) {}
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
};
