// BLUFF CLUB — app state: chips, streak, stats, history, leaderboard "me", auth identity.
// Every mutation persists through Storage (per-account localStorage + Firebase hook).

import { Storage, defaultProfile, DAILY_BONUS, BAILOUT_CHIPS, BAILOUT_THRESHOLD, START_CHIPS } from './storage.js';
import { shopItem, titleIdOf, titleTextOf } from './shop.js';
import { kstDay, fmt } from './util.js';

export const GAME_META = {
  'liars-dice': { en: "LIAR'S DICE", kr: '라이어스 다이스' },
  'hi-lo': { en: 'HI-LO RUSH', kr: '하이로우 러시' },
  'indian-poker': { en: 'INDIAN POKER', kr: '인디언 포커' },
  'buckshot': { en: 'BUCKSHOT ROULETTE', kr: '벅샷 룰렛' },
  'russian-roulette': { en: 'RUSSIAN ROULETTE', kr: '러시안 룰렛' },
  bonus: { en: 'DAILY BONUS', kr: '일일 보너스' },
  bailout: { en: 'BAILOUT', kr: '구제 충전' },
  admin: { en: 'OPERATOR', kr: '운영자 충전' },
  shop: { en: 'VIP SHOP', kr: '상점 구매' },
};

const GUEST_IDENTITY = { guest: true, norm: null, username: null, isAdmin: false };
const MAX_HISTORY = 40;

class State {
  constructor() {
    this.identity = Object.assign({}, GUEST_IDENTITY);
    this.profile = defaultProfile('승민');
    this.listeners = new Set();
    this.booted = false;
  }

  boot() {
    const restored = Storage.restoreSession();
    if (restored) {
      this.identity = restored;
      this.profile = Storage.loadProfile(restored);
    } else {
      this.identity = Object.assign({}, GUEST_IDENTITY);
      this.profile = Storage.loadProfile(null);
    }
    this.profile.bestChips = Math.max(this.profile.bestChips || 0, this.profile.chips || 0);
    this.booted = true;
    return this;
  }

  // ---- accessors ----
  get chips() { return this.profile.chips; }
  get nickname() { return this.profile.nickname; }
  get streak() { return this.profile.streak; }
  get bestStreak() { return this.profile.bestStreak; }
  get bestChips() { return this.profile.bestChips; }
  get history() { return this.profile.history; }
  get stats() { return this.profile.stats; }
  get lbMe() { return this.profile.lbMe; }
  get muted() { return !!this.profile.muted; }
  get wildOn() { return this.profile.wildOn !== false; }
  get isLoggedIn() { return !this.identity.guest; }
  get isAdmin() { return !!this.identity.isAdmin; }
  get username() { return this.identity.username || null; }
  get shop() { return this.profile.shop; }
  titleInfo() { return { id: titleIdOf(this.profile), text: titleTextOf(this.profile) }; }

  // ---- events ----
  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  emit() {
    for (const fn of Array.from(this.listeners)) {
      try { fn(this); } catch (e) { console.error(e); }
    }
  }
  save() {
    this.profile.bestChips = Math.max(this.profile.bestChips || 0, this.profile.chips || 0);
    Storage.saveProfile(this.identity, this.profile);
  }

  // ---- chips primitives (no history) ----
  take(amount) {
    const a = Math.max(0, Math.round(Number(amount) || 0));
    this.profile.chips = Math.max(0, this.profile.chips - a);
    this.save();
    this.emit();
    return a;
  }
  payout(amount) {
    const a = Math.max(0, Math.round(Number(amount) || 0));
    this.profile.chips += a;
    this.profile.bestChips = Math.max(this.profile.bestChips || 0, this.profile.chips);
    this.save();
    this.emit();
    return a;
  }

  // Free chips (daily bonus / bailout / operator refill): logged in history, never counts as a "win".
  grant(amount, game, note) {
    const a = Math.max(0, Math.round(Number(amount) || 0));
    this.profile.chips += a;
    this.profile.bestChips = Math.max(this.profile.bestChips || 0, this.profile.chips);
    this.profile.history.unshift({
      ts: Date.now(),
      game,
      delta: a,
      note: note || '무료 충전',
      chipsAfter: this.profile.chips,
      win: null,
    });
    if (this.profile.history.length > MAX_HISTORY) this.profile.history.length = MAX_HISTORY;
    this.save();
    this.emit();
    return a;
  }

  // Settle a finished game/hand: chips must already be reflected via take()/payout().
  recordRound({ game, net, note, win, extra }) {
    const n = Math.round(Number(net) || 0);
    const stats = this.profile.stats;
    const s = stats[game] || (stats[game] = { played: 0, wins: 0, losses: 0, best: 0 });
    s.played += 1;
    if (win) s.wins += 1;
    else s.losses += 1;
    if (extra && typeof extra.best === 'number' && extra.best > (s.best || 0)) s.best = extra.best;

    const me = this.profile.lbMe;
    me.played += 1;
    me.net += n;
    if (n > 0) me.wins += 1;

    if (n > 0) {
      this.profile.streak = (this.profile.streak || 0) + 1;
      this.profile.bestStreak = Math.max(this.profile.bestStreak || 0, this.profile.streak);
    } else if (n < 0) {
      this.profile.streak = 0;
    }

    this.profile.history.unshift({
      ts: Date.now(),
      game,
      delta: n,
      note: note || '',
      chipsAfter: this.profile.chips,
      win: !!win,
    });
    if (this.profile.history.length > MAX_HISTORY) this.profile.history.length = MAX_HISTORY;

    this.save();
    this.emit();
  }

  // ---- daily / bailout ----
  dailyAvailable() {
    return this.profile.lastDaily !== kstDay();
  }
  claimDaily() {
    if (!this.dailyAvailable()) return false;
    this.profile.lastDaily = kstDay();
    this.grant(DAILY_BONUS, 'bonus', '일일 보너스 +' + fmt(DAILY_BONUS));
    return true;
  }
  bailoutAvailable() {
    return this.profile.chips < BAILOUT_THRESHOLD && Date.now() - (this.profile.lastBailout || 0) > 3000;
  }
  claimBailout() {
    if (!this.bailoutAvailable()) return false;
    this.profile.lastBailout = Date.now();
    this.grant(BAILOUT_CHIPS, 'bailout', '파산 구제 충전 +' + fmt(BAILOUT_CHIPS));
    return true;
  }

  // ---- settings ----
  setMuted(m) {
    this.profile.muted = !!m;
    this.save();
    this.emit();
  }
  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }
  setWildOn(v) {
    this.profile.wildOn = !!v;
    this.save();
  }
  setNickname(name) {
    const t = String(name || '').trim().slice(0, 12);
    if (!t) return false;
    this.profile.nickname = t;
    this.save();
    this.emit();
    return true;
  }
  adminGrant(amount) {
    if (!this.isAdmin) return 0;
    return this.grant(amount, 'admin', '운영자 충전 +' + fmt(amount));
  }

  // ---- VIP shop (spend virtual chips on persistent cosmetics) ----
  buyItem(cat, id) {
    const item = shopItem(cat, id);
    if (!item) return false;
    const shop = this.profile.shop;
    if (!shop || !shop.owned || !shop.owned[cat]) return false;
    if (shop.owned[cat].includes(id)) return false;
    const price = Math.max(0, Number(item.price) || 0);
    if (this.profile.chips < price) return false;
    this.profile.chips -= price;
    shop.owned[cat].push(id);
    this.profile.history.unshift({
      ts: Date.now(),
      game: 'shop',
      delta: -price,
      note: `상점 구매 · ${item.name}`,
      chipsAfter: this.profile.chips,
      win: null,
    });
    if (this.profile.history.length > MAX_HISTORY) this.profile.history.length = MAX_HISTORY;
    this.save();
    this.emit();
    return true;
  }
  equipItem(cat, id) {
    const item = shopItem(cat, id);
    const shop = this.profile.shop;
    if (!item || !shop || !shop.owned || !shop.owned[cat]) return false;
    if (!shop.owned[cat].includes(id)) return false;
    shop.equipped[cat] = id;
    this.save();
    this.emit();
    return true;
  }

  // ---- auth (identity switch persists previous profile first) ----
  _switch(identity) {
    this.identity = identity || Object.assign({}, GUEST_IDENTITY);
    this.profile = Storage.loadProfile(identity);
    this.profile.bestChips = Math.max(this.profile.bestChips || 0, this.profile.chips || 0);
    this.emit();
  }
  async signup(username, pin) {
    this.save();
    const r = await Storage.signup(username, pin);
    if (!r.ok) return r;
    this._switch(r.identity);
    return { ok: true, username: r.identity.username };
  }
  async login(username, pin) {
    this.save();
    const r = await Storage.login(username, pin);
    if (!r.ok) return r;
    this._switch(r.identity);
    return { ok: true, username: r.identity.username };
  }
  logout() {
    this.save();
    Storage.logout();
    this._switch(null);
  }
  continueAsGuest() {
    this.save();
    Storage.guest();
    this._switch(null);
  }
  accountCount() {
    return Storage.accountCount();
  }
}

export const state = new State();
export { START_CHIPS };
