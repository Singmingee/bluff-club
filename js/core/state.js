// BLUFF CLUB — app state: chips, streak, stats, history, leaderboard "me", auth identity.
// Every mutation persists through Storage (per-account localStorage + Firebase hook).

import {
  Storage,
  CLOUD_SYNC,
  defaultProfile,
  cleanNickname,
  validateNickname,
  GUEST_DEFAULT_NICK,
  DAILY_BONUS,
  BAILOUT_CHIPS,
  BAILOUT_THRESHOLD,
  START_CHIPS,
  runStatsResetV21,
} from './storage.js?v=3.5.6';
import { shopItem, titleIdOf, titleTextOf, SHOP, SHOP_CATS, defaultShop, effectivePrice, themeItemKind, themeOwnedByShop, avatarItem, avatarOwnedByShop } from './shop.js?v=3.5.6';
import { AVATAR_3D_IDS } from './identity.js?v=3.5.6';
import { kstDay, fmt } from './util.js?v=3.5.6';
import { verifyAdminCode, ADMIN_UNLOCK_KEY } from './admin-lock.js?v=3.5.6';
import { queueLeaderboardSync } from './leaderboard.js?v=3.5.6';
import { logEvent } from './social.js?v=3.5.6';

export const GAME_META = {
  'lucky-wheel': { en: 'LUCKY WHEEL', kr: '골드 휠' },
  'hi-lo': { en: 'HI-LO RUSH', kr: '하이로우 러시' },
  'indian-poker': { en: 'INDIAN POKER', kr: '인디언 포커' },
  buckshot: { en: 'BUCKSHOT ROULETTE', kr: '벅샷 룰렛' },
  'russian-roulette': { en: 'RUSSIAN ROULETTE', kr: '러시안 룰렛' },
  bonus: { en: 'DAILY BONUS', kr: '일일 보너스' },
  bailout: { en: 'BAILOUT', kr: '구제 충전' },
  admin: { en: 'OPERATOR', kr: '운영자 충전' },
  shop: { en: 'VIP SHOP', kr: '상점 구매' },
  jackpot: { en: 'JACKPOT 777', kr: '일일 잭팟' },
  challenge: { en: 'DAILY CHALLENGE', kr: '일일 챌린지' },
};

const GUEST_IDENTITY = { guest: true, norm: null, username: null, isAdmin: false };
const MAX_HISTORY = 40;

class State {
  constructor() {
    this.identity = Object.assign({}, GUEST_IDENTITY);
    this.profile = defaultProfile(GUEST_DEFAULT_NICK);
    this.listeners = new Set();
    this.booted = false;
    // v3.2 #36211/#36220: operator (ADMIN) features stay LOCKED until the admin code is verified in the account popup.
    this.isAdminUnlocked = false;
  }

  boot() {
    // v2.1 #28182: one-time reset of cumulative profit/loss + win/loss stats (runs exactly once per device).
    this.statsResetV21 = runStatsResetV21();
    try { this.isAdminUnlocked = sessionStorage.getItem(ADMIN_UNLOCK_KEY) === '1'; } catch (_) { this.isAdminUnlocked = false; }
    const restored = Storage.restoreSession();
    if (restored) {
      this.identity = restored;
      this.profile = Storage.loadProfile(restored);
    } else {
      this.identity = Object.assign({}, GUEST_IDENTITY);
      this.profile = Storage.loadProfile(null);
    }
    this._migrateAvatarOwnership();
    this.profile.bestChips = Math.max(this.profile.bestChips || 0, this.profile.chips || 0);
    globalThis.__BLUFF_PACE__ = this.pace;
    this.booted = true;
    return this;
  }

  // v3.5.1 (#39067): 3D avatars moved from free → shop unlocks. Anyone already wearing one keeps it:
  // the equipped avatar is granted to shop.owned.avatar once (never breaks an existing profile photo).
  _migrateAvatarOwnership() {
    try {
      const p = this.profile;
      const av = p && p.avatar;
      if (!av || av.type !== '3d' || !AVATAR_3D_IDS.includes(String(av.id || ''))) return false;
      const it = avatarItem(av.id);
      if (!it) return false;
      const shop = p.shop || (p.shop = defaultShop());
      if (!Array.isArray(shop.owned.avatar)) shop.owned.avatar = [];
      if (shop.owned.avatar.includes(av.id)) return false;
      shop.owned.avatar.push(av.id);
      p.updatedAt = Date.now();
      try { Storage.saveProfile(this.identity, p); } catch (_) {}
      return true;
    } catch (_) { return false; }
  }

  // v3.4.4 #38572/#38581: cross-browser / cross-tab live profile sync.
  // Called right after boot and when the tab becomes visible again (5 s debounce in main.js).
  // Adopts the cloud profile only when its updatedAt is newer than local (or when a fresh cloud login
  // couldn't read it yet — `cloudPending`), and never while a local change is still queued for its
  // debounced PATCH — so local chips are not rolled back by an older server snapshot.
  async pullCloudProfile() {
    if (!this.isLoggedIn || !this.identity || !this.identity.norm) return false;
    if (CLOUD_SYNC.busy()) return false;
    const norm = this.identity.norm;
    const identity = this.identity;
    const res = await CLOUD_SYNC.pull(identity);
    if (!res || !res.ok) return false;
    if (!this.isLoggedIn || !this.identity || this.identity.norm !== norm) return false;
    if (CLOUD_SYNC.busy()) return false;
    const acc = Storage.getAccount(norm);
    const pending = !!(acc && acc.cloudPending);
    if (!res.profile) {
      if (pending) Storage.clearCloudPending(norm);
      return false;
    }
    const localAt = Number(this.profile && this.profile.updatedAt) || 0;
    if (!pending && res.updatedAt <= localAt) return false;
    const merged = Storage.adoptCloudProfile(identity, res.profile, res.updatedAt);
    if (!merged) return false;
    this.profile = Storage.loadProfile(this.identity);
    this._migrateAvatarOwnership();
    this.profile.bestChips = Math.max(this.profile.bestChips || 0, this.profile.chips || 0);
    globalThis.__BLUFF_PACE__ = this.pace;
    this.emit();
    return true;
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
  get difficulty() { return this.profile.difficulty || 'normal'; }
  get endless() { return !!this.profile.endless; }
  get status() { return this.profile.status || ''; }
  get bestStage() { return Number(this.profile.bestStage) || 0; }
  get avatar() { return this.profile.avatar || null; }
  get avatarImg() { return this.profile.avatarImg || ''; }
  get pace() { return this.profile.pace || 'normal'; }
  get ante() { return Number(this.profile.ante) || 250; }
  // v2.9 #34796: table tier — normal / vip (50,000) / high (HIGH ROLLER 200,000)
  get tableTier() { return ['normal', 'vip', 'high'].includes(this.profile.tableTier) ? this.profile.tableTier : 'normal'; }
  get dailyMissions() { return this.profile.dailyMissions || null; }
  get isLoggedIn() { return !this.identity.guest; }
  // v3.2 #36211/#36220: an operator account still needs the admin code (SHA-256 verified) before any ADMIN UI appears.
  get isAdminAccount() { return !!this.identity.isAdmin; }
  get isAdmin() { return !!this.identity.isAdmin && this.isAdminUnlocked === true; }
  async unlockAdmin(code) {
    if (!this.identity.isAdmin) return false;
    const ok = await verifyAdminCode(code);
    if (!ok) return false;
    this.isAdminUnlocked = true;
    try { sessionStorage.setItem(ADMIN_UNLOCK_KEY, '1'); } catch (_) {}
    this.emit();
    try { window.dispatchEvent(new CustomEvent('bluff:admin-change', { detail: { unlocked: true } })); } catch (_) {}
    return true;
  }
  lockAdmin() {
    const was = this.isAdminUnlocked;
    this.isAdminUnlocked = false;
    try { sessionStorage.removeItem(ADMIN_UNLOCK_KEY); } catch (_) {}
    if (was) this.emit();
    try { window.dispatchEvent(new CustomEvent('bluff:admin-change', { detail: { unlocked: false } })); } catch (_) {}
    return true;
  }
  get username() { return this.identity.username || null; }
  get norm() { return this.identity.norm || null; }
  get shop() { return this.profile.shop; }
  // v3.4 settings (localStorage-persisted via profile)
  get settings() { return this.profile.settings || (this.profile.settings = { autoOpenCrate: false, roomTheme: 'basement', lightMood: 'tungsten', origMode: true }); }
  get autoOpenCrate() { return this.settings.autoOpenCrate === true; }
  // v3.5.6 — 원작 모드 (기본 ON): 잔탄 카운터 HUD 숨김 · R3 탄 수 비공지. OFF → 편의 카운터 표시
  get origMode() { return this.settings.origMode !== false; }
  // v3.4.1 #38177: an unowned saved theme always falls back to the free default (basement / tungsten)
  themeOwned(id) { return themeOwnedByShop(this.profile.shop, id); }
  get roomTheme() {
    const v = this.settings.roomTheme || 'basement';
    return (v === 'basement' || this.themeOwned(v)) ? v : 'basement';
  }
  get lightMood() {
    const v = this.settings.lightMood || 'tungsten';
    return (v === 'tungsten' || this.themeOwned(v)) ? v : 'tungsten';
  }
  get jackpotState() {
    return this.profile.jackpot || (this.profile.jackpot = { lastFree: null, tickets: { spin: 0, skin: 0, discount: 0, minigame: 0 }, lossStreak: 0, totalSpins: 0, totalBet: 0, totalWin: 0, bestWin: 0, lastResult: null });
  }
  // v3.5 (#38965): lifetime combat stats (샷건 명중 · 자공탄 성공 · 도구별 사용 횟수) — solo + multi
  get combat() {
    let c = this.profile.combat;
    if (!c || typeof c !== 'object') c = this.profile.combat = { shots: 0, hits: 0, selfShots: 0, selfBlanks: 0, itemUses: {} };
    if (!c.itemUses || typeof c.itemUses !== 'object') c.itemUses = {};
    return c;
  }
  recordCombat(ev = {}) {
    const c = this.combat;
    const n = (v) => Math.max(0, Math.round(Number(v) || 0));
    let touched = false;
    if (ev.shots) { c.shots = (Number(c.shots) || 0) + n(ev.shots); touched = true; }
    if (ev.hits) { c.hits = (Number(c.hits) || 0) + n(ev.hits); touched = true; }
    if (ev.selfShots) { c.selfShots = (Number(c.selfShots) || 0) + n(ev.selfShots); touched = true; }
    if (ev.selfBlanks) { c.selfBlanks = (Number(c.selfBlanks) || 0) + n(ev.selfBlanks); touched = true; }
    if (ev.item) { c.itemUses[ev.item] = (Number(c.itemUses[ev.item]) || 0) + n(ev.itemCount || 1); touched = true; }
    if (touched) { try { this.save(); } catch (_) {} }
    return c;
  }
  // v3.5 (#38965): 전적 리포트 snapshot — cumulative W/L/winrate, best streak, shotgun accuracy, self-blank rate,
  // tool usage ranking and JACKPOT 777 spin/bet/payout ROI. Legacy profiles without these fields start safely at 0.
  statsReport() {
    const st = this.profile.stats || {};
    let played = 0, wins = 0, losses = 0;
    for (const k of Object.keys(st)) {
      if (k === 'jackpot') continue; // slot machine has its own section below
      const s = st[k] || {};
      played += Math.max(0, Number(s.played) || 0);
      wins += Math.max(0, Number(s.wins) || 0);
      losses += Math.max(0, Number(s.losses) || 0);
    }
    if (!played && !wins && !losses) {
      const me = this.profile.lbMe || {};
      played = Math.max(0, Number(me.played) || 0);
      wins = Math.max(0, Number(me.wins) || 0);
      losses = Math.max(0, played - wins);
    }
    const decided = wins + losses;
    const winRate = decided > 0 ? Math.round((wins / decided) * 1000) / 10 : 0;
    const c = this.combat;
    const shots = Math.max(0, Number(c.shots) || 0), hits = Math.max(0, Number(c.hits) || 0);
    const selfShots = Math.max(0, Number(c.selfShots) || 0), selfBlanks = Math.max(0, Number(c.selfBlanks) || 0);
    const accuracy = shots > 0 ? Math.min(100, Math.round((hits / shots) * 1000) / 10) : 0;
    const selfRate = selfShots > 0 ? Math.min(100, Math.round((selfBlanks / selfShots) * 1000) / 10) : 0;
    const items = Object.keys(c.itemUses || {})
      .map((k) => ({ key: k, count: Math.max(0, Math.round(Number(c.itemUses[k]) || 0)) }))
      .filter((x) => x.count > 0)
      .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
    const jp = this.jackpotState;
    const spins = Math.max(0, Math.round(Number(jp.totalSpins) || 0));
    const bet = Math.max(0, Math.round(Number(jp.totalBet) || 0));
    const won = Math.max(0, Math.round(Number(jp.totalWin) || 0));
    const jackpot = { spins, bet, won, net: won - bet, roi: bet > 0 ? Math.round((won / bet) * 1000) / 10 : 0 };
    return { played, wins, losses, winRate, bestStreak: Math.max(0, Math.round(Number(this.profile.bestStreak) || 0)), shots, hits, accuracy, selfShots, selfBlanks, selfRate, items, jackpot };
  }
  get bank() { return Math.max(0, Math.round(Number(this.profile.bank) || 0)); }
  get bankLog() { return Array.isArray(this.profile.bankLog) ? this.profile.bankLog : []; }
  titleInfo() { return { id: titleIdOf(this.profile), text: titleTextOf(this.profile) }; }

  leaderboardMe() {
    return {
      norm: this.identity.norm || null,
      username: this.identity.username || null,
      nickname: this.profile.nickname,
      net: Number(this.profile.lbMe && this.profile.lbMe.net) || 0,
      wins: Number(this.profile.lbMe && this.profile.lbMe.wins) || 0,
      played: Number(this.profile.lbMe && this.profile.lbMe.played) || 0,
    };
  }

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
    if (this.isLoggedIn && this.identity.norm) queueLeaderboardSync(this.leaderboardMe());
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

  _pushHistory(entry) {
    this.profile.history.unshift(Object.assign({ nick: this.profile.nickname }, entry));
    while (this.profile.history.length > MAX_HISTORY) this.profile.history.pop();
  }

  // Free chips (daily bonus / bailout / operator refill): logged in history, never counts as a "win".
  grant(amount, game, note) {
    const a = Math.max(0, Math.round(Number(amount) || 0));
    this.profile.chips += a;
    this.profile.bestChips = Math.max(this.profile.bestChips || 0, this.profile.chips);
    this._pushHistory({
      ts: Date.now(),
      game,
      delta: a,
      note: note || '무료 충전',
      chipsAfter: this.profile.chips,
      win: null,
    });
    this.save();
    this.emit();
    return a;
  }

  // Settle a finished game/hand: chips must already be reflected via take()/payout().
  // v3.0 #35521: optional `meta` = detailed session metadata stored on the (admin-only) user log entry.
  recordRound({ game, net, note, win, extra, meta }) {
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

    this._pushHistory({
      ts: Date.now(),
      game,
      delta: n,
      note: note || '',
      chipsAfter: this.profile.chips,
      win: !!win,
    });

    this.save();
    this.emit();
    const logMeta = meta && typeof meta === 'object'
      ? Object.assign({ delta: n, result: win ? '승리' : '패배' }, meta)
      : { mode: game === 'buckshot' ? '3R' : '미니게임', result: win ? '승리' : '패배', delta: n, reason: String(note || '').slice(0, 60) };
    try { logEvent('game_end', `${game || '?'} · ${win ? '승리' : '패배'} · ${n >= 0 ? '+' : ''}${n} CHIPS`, logMeta); } catch (_) {}
  }

  // ---- v2.7 #33800 BANK ATM (지갑 CHIPS ↔ 안전 금고 BANK) ----
  // 금고 칩은 판돈·베팅과 분리되어 패배/연패에도 그대로 보관된다. 입출금은 모두 정수 CHIPS 단위.
  bankPushLog(kind, amount, ts) {
    const log = Array.isArray(this.profile.bankLog) ? this.profile.bankLog : (this.profile.bankLog = []);
    log.unshift({ ts: ts || Date.now(), kind: kind === 'deposit' ? 'deposit' : 'withdraw', amount, bankAfter: this.bank, chipsAfter: this.profile.chips });
    if (log.length > 20) log.length = 20;
  }
  bankDeposit(amount) {
    const raw = Math.floor(Number(amount) || 0);
    const a = Math.min(Math.max(0, raw), this.profile.chips);
    if (a <= 0) return 0;
    this.profile.chips -= a;
    this.profile.bank = this.bank + a;
    this.bankPushLog('deposit', a);
    this.save();
    this.emit();
    return a;
  }
  bankWithdraw(amount) {
    const raw = Math.floor(Number(amount) || 0);
    const a = Math.min(Math.max(0, raw), this.bank);
    if (a <= 0) return 0;
    this.profile.bank = this.bank - a;
    this.profile.chips += a;
    this.profile.bestChips = Math.max(this.profile.bestChips || 0, this.profile.chips);
    this.bankPushLog('withdraw', a);
    this.save();
    this.emit();
    return a;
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
  // v3.4 settings
  setAutoOpenCrate(v) {
    this.settings.autoOpenCrate = !!v;
    this.save();
    this.emit();
    return this.settings.autoOpenCrate;
  }
  // v3.5.6 — 원작 모드 토글
  setOrigMode(v) {
    this.settings.origMode = !!v;
    this.save();
    this.emit();
    return this.origMode;
  }
  setRoomTheme(v) {
    const next = ['basement', 'warehouse', 'bunker', 'wine_cellar'].includes(v) ? v : 'basement';
    // v3.4.1 #38177: paid rooms need shop.owned.theme — locked themes are refused (UI shows lock + price)
    if (next !== 'basement' && !this.themeOwned(next)) return false;
    this.settings.roomTheme = next;
    this.save();
    this.emit();
    return this.settings.roomTheme;
  }
  setLightMood(v) {
    const next = ['tungsten', 'fluorescent', 'bloodmoon'].includes(v) ? v : 'tungsten';
    if (next !== 'tungsten' && !this.themeOwned(next)) return false;
    this.settings.lightMood = next;
    this.save();
    this.emit();
    return this.settings.lightMood;
  }
  // v3.4 DAILY JACKPOT 777 helpers
  jackpotFreeAvailable() {
    return this.jackpotState.lastFree !== kstDay();
  }
  consumeJackpotFree() {
    this.jackpotState.lastFree = kstDay();
    this.save();
    this.emit();
    return true;
  }
  jackpotTicket(kind = 'spin') {
    return Math.max(0, Number(this.jackpotState.tickets[kind]) || 0);
  }
  addJackpotTicket(kind = 'spin', n = 1) {
    const tk = this.jackpotState.tickets;
    if (!(kind in tk)) return 0;
    tk[kind] = Math.max(0, (Number(tk[kind]) || 0) + Math.round(n));
    this.save();
    this.emit();
    return tk[kind];
  }
  useJackpotTicket(kind = 'spin') {
    const tk = this.jackpotState.tickets;
    if (!(kind in tk) || (Number(tk[kind]) || 0) <= 0) return false;
    tk[kind] = (Number(tk[kind]) || 0) - 1;
    this.save();
    this.emit();
    return true;
  }
  // v3.4 — settle one jackpot spin (bet already deducted by caller OR pass bet here): delta = win - bet
  // v3.5 (#38965): `stake` = chips actually spent on this spin (paid spins = SPIN_COST, free/ticket = 0) — counted in
  // jp.totalBet for the stats report without altering the chip delta (price was already taken by state.take).
  jackpotResolve({ bet = 0, stake = null, win = 0, note = '', tier = null } = {}) {
    const b = Math.max(0, Math.round(Number(bet) || 0));
    const w = Math.max(0, Math.round(Number(win) || 0));
    const stk = Math.max(0, Math.round(Number(stake === null ? bet : stake) || 0));
    const delta = w - b;
    this.profile.chips = Math.max(0, (this.profile.chips || 0) + delta);
    this.profile.bestChips = Math.max(this.profile.bestChips || 0, this.profile.chips);
    const jp = this.jackpotState;
    jp.totalSpins = (Number(jp.totalSpins) || 0) + 1;
    jp.totalBet = Math.max(0, Math.round(Number(jp.totalBet) || 0)) + stk;
    jp.totalWin = Math.max(0, Math.round(Number(jp.totalWin) || 0)) + w;
    if (w > (Number(jp.bestWin) || 0)) jp.bestWin = w;
    const st = this.profile.stats;
    const s = st['jackpot'] || (st['jackpot'] = { played: 0, wins: 0, losses: 0, best: 0 });
    s.played += 1;
    if (w > 0) s.wins += 1; else s.losses += 1;
    if (w > (s.best || 0)) s.best = w;
    this._pushHistory({ ts: Date.now(), game: 'jackpot', delta, note: note || (tier ? `JACKPOT 777 · ${tier}` : 'JACKPOT 777'), chipsAfter: this.profile.chips, win: w > 0 });
    this.save();
    this.emit();
    return delta;
  }
  // v3.4 — redeem a skin voucher: grant a random unowned paid cosmetic; if every skin is owned → 150,000 chips
  redeemSkinVoucher() {
    const shop = this.profile.shop;
    if (!shop) return { ok: false };
    if ((Number(this.jackpotState.tickets.skin) || 0) <= 0) return { ok: false, reason: 'no_voucher' };
    const cats = ['mask', 'gunmodel', 'finish', 'crt', 'cardskin', 'avatar', 'itemskin', 'emote'];
    const pool = [];
    for (const c of cats) {
      for (const it of SHOP[c].items) {
        if (it.limited || (Number(it.price) || 0) <= 0) continue;
        if (shop.owned[c] && shop.owned[c].includes(it.id)) continue;
        pool.push({ c, id: it.id, item: it });
      }
    }
    this.jackpotState.tickets.skin = Math.max(0, (Number(this.jackpotState.tickets.skin) || 0) - 1);
    if (!pool.length) {
      this.grant(150000, 'jackpot', 'JACKPOT 777 · 스킨 교환권 전량 보유 대체 +150,000 CHIPS');
      return { ok: true, altChips: 150000 };
    }
    const pickIdx = Math.floor(Math.random() * pool.length);
    const p = pool[pickIdx];
    if (!shop.owned[p.c]) shop.owned[p.c] = [];
    shop.owned[p.c].push(p.id);
    this._pushHistory({ ts: Date.now(), game: 'jackpot', delta: 0, note: `JACKPOT 777 · 스킨 교환권 → ${p.item.name}`, chipsAfter: this.profile.chips, win: null });
    this.save();
    this.emit();
    return { ok: true, cat: p.c, id: p.id, name: p.item.name };
  }
  setDifficulty(v) {
    let d = ['easy', 'normal', 'hard', 'hardcore'].includes(v) ? v : 'normal';
    if (d === 'hardcore' && !this.hardcoreUnlocked()) d = 'normal';
    this.profile.difficulty = d;
    this.save();
    this.emit();
    return this.profile.difficulty;
  }
  // v2.5 #31724/#31746: difficulty clear flags + reward multipliers
  markDifficultyCleared(diff) {
    const d = ['easy', 'normal', 'hard'].includes(diff) ? diff : null;
    if (!d) return false;
    if (!this.profile.diffCleared) this.profile.diffCleared = { easy: false, normal: false, hard: false };
    if (this.profile.diffCleared[d]) return false;
    this.profile.diffCleared[d] = true;
    this.save();
    this.emit();
    return true;
  }
  hardcoreUnlocked() {
    const c = this.profile.diffCleared || {};
    return !!(c.easy && c.normal && c.hard);
  }
  difficultyCleared(diff) {
    return !!(this.profile.diffCleared && this.profile.diffCleared[diff]);
  }
  setBestStage(n) {
    const v = Math.max(0, Math.round(Number(n) || 0));
    if (v > (Number(this.profile.bestStage) || 0)) {
      this.profile.bestStage = v;
      this.save();
      this.emit();
      return true;
    }
    return false;
  }
  setEndless(v) {
    this.profile.endless = !!v;
    this.save();
    this.emit();
    return this.profile.endless;
  }
  // v2.5 #31098: profile decoration — one-line status message & avatar (skull emblem or uploaded 128×128)
  setStatus(text) {
    const t = String(text == null ? '' : text).replace(/[\r\n\t]+/g, ' ').replace(/\s{2,}/g, ' ').trim().slice(0, 30);
    this.profile.status = t;
    this.save();
    this.emit();
    return t;
  }
  // v3.5.1 (#39067/#39084): 3D avatar ownership helpers (shop AVATAR category)
  avatarOwned(id) {
    const p = this.profile;
    return avatarOwnedByShop(p && p.shop, id);
  }
  setAvatar(av) {
    if (!av) {
      this.profile.avatar = null;
      this.profile.avatarImg = '';
      this.save();
      this.emit();
      return null;
    }
    if (av.type === 'skull' && /^skull_(0[1-9]|10)$/.test(String(av.id || ''))) {
      this.profile.avatar = { type: 'skull', id: av.id };
      this.profile.avatarImg = '';
    } else if (av.type === '3d' && AVATAR_3D_IDS.includes(String(av.id || '')) && this.avatarOwned(av.id)) {
      // v3.5.1 (#39067): network 3D avatars must be unlocked in the shop (worn-before-migration is auto-granted)
      this.profile.avatar = { type: '3d', id: av.id };
      this.profile.avatarImg = '';
    } else if (av.type === 'upload' && typeof av.img === 'string' && av.img.startsWith('data:image/') && av.img.length <= 90000) {
      this.profile.avatar = { type: 'upload' };
      this.profile.avatarImg = av.img;
    } else {
      return null;
    }
    this.save();
    this.emit();
    return this.profile.avatar;
  }
  // v2.5 #31485: award an item without paying (roulette jackpot / limited title).
  grantItem(cat, id, note) {
    const item = shopItem(cat, id);
    const shop = this.profile.shop;
    if (!item || !shop || !shop.owned || !shop.owned[cat]) return false;
    if (shop.owned[cat].includes(id)) return false;
    shop.owned[cat].push(id);
    this._pushHistory({ ts: Date.now(), game: 'roulette', delta: 0, note: note || ('룰렛 획득 · ' + item.name), chipsAfter: this.profile.chips, win: null });
    this.save();
    this.emit();
    try { logEvent('shop_buy', `${item.name} · 룰렛 획득`); } catch (_) {}
    return true;
  }
  // v2.5 #31270: daily attendance roulette state
  rouletteAvailable() {
    const r = this.profile.roulette || {};
    return r.last !== kstDay();
  }
  rouletteStreak() {
    const r = this.profile.roulette || {};
    return Number(r.streak) || 0;
  }
  commitRouletteSpin(prevDay) {
    const today = kstDay();
    const r = this.profile.roulette || (this.profile.roulette = { last: null, streak: 0 });
    // consecutive-day streak bonus (yesterday KST → +1, otherwise reset to 1)
    const y = kstDay(Date.now() - 24 * 3600 * 1000);
    const prevDayKst = prevDay || r.last;
    r.streak = prevDayKst === y ? (Number(r.streak) || 0) + 1 : 1;
    r.last = today;
    this.save();
    this.emit();
    return r.streak;
  }
  // v2.5 #31560: Hi-Low + Russian Roulette combined daily quota (30 / day, 00:00 KST reset)
  minigameRemaining() {
    const m = this.profile.minigame || {};
    const used = m.day === kstDay() ? Number(m.used) || 0 : 0;
    return Math.max(0, 30 - used);
  }
  consumeMinigame(n = 1) {
    const today = kstDay();
    const m = this.profile.minigame || (this.profile.minigame = { day: today, used: 0 });
    if (m.day !== today) { m.day = today; m.used = 0; }
    if ((Number(m.used) || 0) + n > 30) {
      // v3.4: 미니게임 무료 패스(잭팟 777 보상) — 하루 30회를 넘겨도 패스 1장으로 1회 이용
      const tk = this.jackpotState.tickets;
      if ((Number(tk.minigame) || 0) >= n) {
        tk.minigame = (Number(tk.minigame) || 0) - n;
        this.save();
        this.emit();
        return true;
      }
      return false;
    }
    m.used = (Number(m.used) || 0) + n;
    this.save();
    this.emit();
    return true;
  }
  setPace(v) {
    this.profile.pace = ['slow', 'normal', 'fast'].includes(v) ? v : 'normal';
    globalThis.__BLUFF_PACE__ = this.profile.pace;
    this.save();
    this.emit();
    return this.profile.pace;
  }
  setAnte(v) {
    const n = Number(v);
    this.profile.ante = [100, 250, 500, 1000].includes(n) ? n : 250;
    this.save();
    this.emit();
    return this.profile.ante;
  }
  // v2.9 #34796: VIP / HIGH ROLLER table tier persistence (normal · vip · high)
  setTableTier(v) {
    this.profile.tableTier = ['normal', 'vip', 'high'].includes(v) ? v : 'normal';
    this.save();
    this.emit();
    return this.profile.tableTier;
  }
  // Validated display nickname change — reflects in header, lobby, leaderboard, history & room seats.
  setNickname(name) {
    const err = validateNickname(name);
    if (err) return { ok: false, error: err };
    const t = cleanNickname(name);
    const prevNick = this.profile.nickname;
    this.profile.nickname = t;
    if (Array.isArray(this.profile.history)) {
      for (const h of this.profile.history) {
        if (h && typeof h === 'object') h.nick = t;
      }
    }
    this.save();
    this.emit();
    if (prevNick !== t) { try { logEvent('nickname_change', `${prevNick} → ${t}`); } catch (_) {} }
    return { ok: true, nickname: t };
  }

  // ---- OPERATOR (Singmingee-only) — every method also guards isAdmin ----
  adminGrant(amount) {
    if (!this.isAdmin) return 0;
    return this.grant(amount, 'admin', '운영자 충전 +' + fmt(amount));
  }
  adminSetChips(amount) {
    if (!this.isAdmin) return null;
    const v = Math.max(0, Math.round(Number(amount) || 0));
    const prev = this.profile.chips;
    const delta = v - prev;
    this.profile.chips = v;
    this.profile.bestChips = Math.max(this.profile.bestChips || 0, v);
    this._pushHistory({ ts: Date.now(), game: 'admin', delta, note: '운영자 칩 설정 → ' + fmt(v), chipsAfter: v, win: null });
    this.save();
    this.emit();
    return v;
  }
  adminResetChips() {
    if (!this.isAdmin) return null;
    const prev = this.profile.chips;
    this.profile.chips = 0;
    this._pushHistory({ ts: Date.now(), game: 'admin', delta: -prev, note: '운영자 칩 초기화 (0)', chipsAfter: 0, win: null });
    this.save();
    this.emit();
    return 0;
  }
  adminUnlockAll() {
    if (!this.isAdmin) return null;
    const shop = this.profile.shop || (this.profile.shop = defaultShop());
    let added = 0;
    for (const cat of SHOP_CATS) {
      const ids = SHOP[cat].items.map((i) => i.id);
      const owned = new Set(shop.owned[cat] || []);
      for (const id of ids) if (!owned.has(id)) added += 1;
      shop.owned[cat] = ids.slice();
      if (cat === 'avatar' || cat === 'theme') continue;
      if (!shop.equipped[cat] || !ids.includes(shop.equipped[cat])) shop.equipped[cat] = ids[0];
    }
    this.save();
    this.emit();
    return added;
  }
  adminResetShop() {
    if (!this.isAdmin) return null;
    this.profile.shop = defaultShop();
    this.save();
    this.emit();
    return true;
  }
  adminResetDaily() {
    if (!this.isAdmin) return null;
    this.profile.lastDaily = null;
    this.save();
    this.emit();
    return true;
  }
  adminGrantBailout() {
    if (!this.isAdmin) return 0;
    this.profile.lastBailout = Date.now();
    return this.grant(BAILOUT_CHIPS, 'bailout', '운영자 구제금 +' + fmt(BAILOUT_CHIPS));
  }
  adminResetRecords() {
    if (!this.isAdmin) return null;
    this.profile.stats = {};
    this.profile.history = [];
    this.profile.lbMe = { net: 0, wins: 0, played: 0 };
    this.profile.streak = 0;
    this.profile.bestStreak = 0;
    this.profile.combat = { shots: 0, hits: 0, selfShots: 0, selfBlanks: 0, itemUses: {} };
    this.save();
    this.emit();
    return true;
  }
  adminSetTestStats({ streak, bestStreak, bestMult } = {}) {
    if (!this.isAdmin) return null;
    const num = (v, d = 0) => {
      const n = Number(v);
      return Number.isFinite(n) ? n : d;
    };
    if (streak !== undefined && streak !== null && streak !== '') this.profile.streak = Math.max(0, Math.round(num(streak)));
    if (bestStreak !== undefined && bestStreak !== null && bestStreak !== '') this.profile.bestStreak = Math.max(0, Math.round(num(bestStreak)));
    if (bestMult !== undefined && bestMult !== null && bestMult !== '') {
      const m = Math.max(0, Math.round(num(bestMult) * 100) / 100);
      for (const gid of ['hi-lo', 'russian-roulette']) {
        const s = this.profile.stats[gid] || (this.profile.stats[gid] = { played: 0, wins: 0, losses: 0, best: 0 });
        s.best = m;
        if (m > 0 && !s.played) s.played = 1;
      }
    }
    this.save();
    this.emit();
    const s = this.profile.stats['hi-lo'];
    return { streak: this.profile.streak, bestStreak: this.profile.bestStreak, bestMult: s ? s.best : 0 };
  }

  // ---- VIP shop (spend virtual chips on persistent cosmetics) ----
  // v3.4: optional `opts.useCoupon` → consume a 10% discount coupon from JACKPOT 777 (price → 10% off, rounded to 100)
  buyItem(cat, id, opts = {}) {
    const item = shopItem(cat, id);
    if (!item || item.limited) return false;
    const shop = this.profile.shop;
    if (!shop || !shop.owned || !shop.owned[cat]) return false;
    if (shop.owned[cat].includes(id)) return false;
    let price = effectivePrice(cat, id);
    let usedCoupon = false;
    if (opts && opts.useCoupon && price > 0 && (Number(this.jackpotState.tickets.discount) || 0) > 0) {
      price = Math.max(0, Math.round((price * 0.9) / 100) * 100);
      usedCoupon = true;
    }
    if (this.profile.chips < price) return false;
    if (usedCoupon) this.jackpotState.tickets.discount = Math.max(0, (Number(this.jackpotState.tickets.discount) || 0) - 1);
    this.profile.chips -= price;
    shop.owned[cat].push(id);
    this._pushHistory({
      ts: Date.now(),
      game: 'shop',
      delta: -price,
      note: `상점 구매 · ${item.name}`,
      chipsAfter: this.profile.chips,
      win: null,
    });
    this.save();
    this.emit();
    try { logEvent('shop_buy', `${item.name} · -${price} CHIPS`); } catch (_) {}
    return true;
  }
  equipItem(cat, id, slot = null) {
    const shop = this.profile.shop;
    if (!shop || !shop.owned || !shop.owned[cat]) return false;
    if (cat === 'itemskin') {
      // v3.0 ITEM SKIN: equipped.itemskin is a { [itemSlot]: skinId } map — one skin per item slot.
      if (!shop.equipped.itemskin || typeof shop.equipped.itemskin !== 'object') shop.equipped.itemskin = {};
      if (id === null) {
        const key = slot || null;
        if (!key || !shop.equipped.itemskin[key]) return false;
        delete shop.equipped.itemskin[key];
        this.save();
        this.emit();
        return true;
      }
      const it = shopItem('itemskin', id);
      if (!it || !shop.owned.itemskin.includes(id)) return false;
      shop.equipped.itemskin[it.slot] = id;
      this.save();
      this.emit();
      return true;
    }
    if (id === null && cat === 'mask') {
      shop.equipped.mask = null;
      this.save();
      this.emit();
      return true;
    }
    // v3.5.1 AVATAR: equip = profile.avatar { type:'3d', id } (validated by shop.owned.avatar)
    if (cat === 'avatar') {
      const it = avatarItem(id);
      if (!it || !shop.owned.avatar || !shop.owned.avatar.includes(id)) return false;
      this.profile.avatar = { type: '3d', id };
      this.profile.avatarImg = '';
      this.save();
      this.emit();
      return true;
    }
    // v3.4.1 THEME: equip = set settings.roomTheme / settings.lightMood (validated by ownership)
    if (cat === 'theme') {
      const it = shopItem('theme', id);
      if (!it || !shop.owned.theme || !shop.owned.theme.includes(id)) return false;
      const kind = themeItemKind(id) || it.kind;
      if (kind === 'mood') this.settings.lightMood = id; else this.settings.roomTheme = id;
      this.save();
      this.emit();
      return true;
    }
    const item = shopItem(cat, id);
    if (!item) return false;
    if (!shop.owned[cat].includes(id)) return false;
    shop.equipped[cat] = id;
    this.save();
    this.emit();
    return true;
  }

  // v3.5 (#38938): one-click "기본으로 되돌리기" for every shop category — itemskin (clear all slot skins),
  // mask (remove), theme (basement + tungsten), and every single-equip category → its free default item.
  resetCategoryDefault(cat) {
    const shop = this.profile.shop;
    if (!shop || !shop.owned || !shop.owned[cat]) return false;
    let changed = false;
    if (cat === 'itemskin') {
      const map = shop.equipped.itemskin && typeof shop.equipped.itemskin === 'object' ? shop.equipped.itemskin : {};
      for (const slot of Object.keys(map)) {
        if (map[slot]) { delete map[slot]; changed = true; }
      }
      shop.equipped.itemskin = map;
    } else if (cat === 'mask') {
      if (shop.equipped.mask) { shop.equipped.mask = null; changed = true; }
    } else if (cat === 'theme') {
      if (this.settings.roomTheme !== 'basement') { this.settings.roomTheme = 'basement'; changed = true; }
      if (this.settings.lightMood !== 'tungsten') { this.settings.lightMood = 'tungsten'; changed = true; }
    } else if (cat === 'avatar') {
      // v3.5.1: only a 3D avatar is cleared → 기본(닉네임 첫 글자). Uploaded / skull photos stay untouched.
      if (this.profile.avatar && this.profile.avatar.type === '3d') { this.profile.avatar = null; this.profile.avatarImg = ''; changed = true; }
    } else {
      const def = { title: 'rookie', crt: 'emerald', finish: 'gunmetal', gunmodel: 'base', cardskin: 'classic', emote: 'basic' }[cat];
      if (!def) return false;
      if (shop.equipped[cat] !== def) { shop.equipped[cat] = def; changed = true; }
    }
    if (!changed) return false;
    this.save();
    this.emit();
    return true;
  }

  // ---- auth (identity switch persists previous profile first) ----
  _switch(identity) {
    this.identity = identity || Object.assign({}, GUEST_IDENTITY);
    // switching accounts always re-locks the operator console (the code must be entered again)
    this.isAdminUnlocked = false;
    try { sessionStorage.removeItem(ADMIN_UNLOCK_KEY); } catch (_) {}
    this.profile = Storage.loadProfile(identity);
    this._migrateAvatarOwnership();
    this.profile.bestChips = Math.max(this.profile.bestChips || 0, this.profile.chips || 0);
    globalThis.__BLUFF_PACE__ = this.pace;
    this.emit();
  }
  async signup(username, pin, nickname) {
    this.save();
    const r = await Storage.signup(username, pin, nickname);
    if (!r.ok) return r;
    this._switch(r.identity);
    if (this.isLoggedIn) {
      queueLeaderboardSync(this.leaderboardMe());
      try { logEvent('login', `회원가입 · ${r.identity.username}`); } catch (_) {}
    }
    return { ok: true, username: r.identity.username, nickname: this.nickname };
  }
  async login(username, pin, nickname) {
    const nRaw = String(nickname ?? '').trim();
    if (nRaw) {
      const errN = validateNickname(nRaw);
      if (errN) return { ok: false, error: errN };
    }
    this.save();
    const r = await Storage.login(username, pin);
    if (!r.ok) return r;
    this._switch(r.identity);
    if (nRaw && cleanNickname(nRaw) !== this.profile.nickname) {
      const res = this.setNickname(nRaw);
      if (!res.ok) return { ok: false, error: res.error };
    } else if (this.isLoggedIn) {
      queueLeaderboardSync(this.leaderboardMe());
    }
    if (this.isLoggedIn) { try { logEvent('login', `로그인 · ${r.identity.username}`); } catch (_) {} }
    return { ok: true, username: r.identity.username, nickname: this.nickname };
  }
  logout() {
    this.save();
    Storage.logout();
    this._switch(null);
  }
  continueAsGuest(nickname) {
    const nRaw = String(nickname ?? '').trim();
    if (nRaw) {
      const err = validateNickname(nRaw);
      if (err) return { ok: false, error: err };
    }
    this.save();
    Storage.guest();
    this._switch(null);
    if (nRaw) {
      const res = this.setNickname(nRaw);
      if (!res.ok) return res;
    }
    return { ok: true, nickname: this.nickname };
  }
  accountCount() {
    return Storage.accountCount();
  }
}

export const state = new State();
export { START_CHIPS };
