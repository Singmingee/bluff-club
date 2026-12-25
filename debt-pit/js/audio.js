// ─────────────────────────────────────────────────────────────────────────────
// DEBT PIT v2.0 — audio (HTMLAudio elements only · real recorded CC0 sounds)
// Sound set is 100% NEW — downloaded for DEBT PIT from OpenGameArt / Kenney (CC0).
// Nothing is shared with BUCKSHOT ROULETTE's sound library.
// ─────────────────────────────────────────────────────────────────────────────
import { LS } from './data.js';

const MAP = {
  lever: 'lever_pull.mp3', lever2: 'lever_pull2.mp3', spin: 'tick.mp3', tick: 'tick.mp3',
  stop1: 'stop_1.mp3', stop2: 'stop_2.mp3', stop3: 'stop_3.mp3', stopHeavy: 'stop_heavy.mp3',
  mech: 'mech.mp3', unlock: 'unlock.mp3', impact: 'impact.mp3', metalRing: 'metal_ring.mp3',
  jackpot: 'fanfare.mp3', combo: 'combo.mp3', rise: 'rise.mp3', lose: 'lose.mp3', fx: 'fx.mp3',
  coin: 'coin_hit.mp3', coinGold: 'coin_gold.mp3', coinDrop: 'coin_drop.mp3', coinSplash: 'coin_splash.mp3', cashSack: 'cash_sack.mp3',
  ticket: 'correct.mp3', pleasing: 'pleasing.mp3', purchase: 'purchase.mp3', sndPurchase: 'purchase.mp3', charmGet: 'charm_get.mp3',
  bell: 'bell.mp3', bell2: 'bell2.mp3', chime: 'chime.mp3', ding1: 'ding_1.mp3', ding2: 'ding_2.mp3', ding3: 'ding_3.mp3', ding4: 'ding_4.mp3',
  alarm: 'alarm.mp3', alarm2: 'alarm2.mp3', alarm3: 'alarm3.mp3', buzz: 'buzz.mp3', shutdown: 'shutdown.mp3',
  hatch: 'hatch_open.mp3', slam: 'slam.mp3', metalFall: 'metal_fall.mp3', falling1: 'falling_1.mp3', falling2: 'falling_2.mp3',
  phoneRing: 'phone_ring.mp3', phoneRed: 'phone_red.mp3', phoneBeep: 'ding_1.mp3',
  diceShake: 'dice_shake.mp3', diceThrow: 'dice_throw.mp3', powerOff: 'shutdown.mp3',
  amb: 'amb_room.mp3', drawerOpen: 'drawer_open.mp3', drawerClose: 'drawer_close.mp3', drawerSlam: 'drawer_slam.mp3',
  doorCreak: 'door_creak.mp3', doorIron: 'door_iron.mp3', lockOpen: 'lock_open.mp3', hatchLid: 'hatch_lid.mp3',
};
for (let i = 1; i <= 12; i++) MAP[`coin${i}`] = `coin_${i}.mp3`;

const BASE = './assets/sfx/';

class AudioBus {
  constructor() {
    this.muted = false;
    this.pools = new Map();
    this.loops = new Map();
    try { this.muted = localStorage.getItem(LS.muted) === '1'; } catch (_) {}
  }

  setMuted(m) {
    this.muted = !!m;
    try { localStorage.setItem(LS.muted, this.muted ? '1' : '0'); } catch (_) {}
    if (this.muted) this.stopAllLoops();
  }

  _pool(key) {
    let arr = this.pools.get(key);
    if (!arr) {
      const file = MAP[key];
      if (!file) return null;
      const n = key === 'tick' ? 5 : 3;
      arr = [];
      for (let i = 0; i < n; i++) {
        const a = new Audio(BASE + file);
        a.preload = 'auto';
        a.volume = 0.62;
        arr.push(a);
      }
      this.pools.set(key, arr);
    }
    return arr;
  }

  play(key, opts = {}) {
    if (this.muted) return null;
    const arr = this._pool(key);
    if (!arr) return null;
    const { rate = 1, vol = 0.62, delay = 0 } = opts;
    const a = arr.find((x) => x.paused || x.ended) || arr[0];
    try {
      a.currentTime = 0;
      a.playbackRate = Math.max(0.5, Math.min(2.5, rate));
      a.volume = Math.max(0, Math.min(1, vol));
      if (delay > 0) setTimeout(() => { try { a.play().catch(() => {}); } catch (_) {} }, delay);
      else { const p = a.play(); if (p && p.catch) p.catch(() => {}); }
    } catch (_) {}
    return a;
  }

  // combo coin — 12 real coin recordings, pitch climbs with the combo counter
  coin(step = 0, opts = {}) {
    const n = ((step % 12) + 12) % 12 + 1;
    const rate = 1 + Math.min(10, step) * 0.055;
    return this.play(`coin${n}`, { rate, vol: opts.vol != null ? opts.vol : 0.55 });
  }

  loop(key, opts = {}) {
    if (this.muted) return;
    if (this.loops.has(key)) return;
    const file = MAP[key];
    if (!file) return;
    const a = new Audio(BASE + file);
    a.loop = true;
    a.volume = opts.vol != null ? opts.vol : 0.5;
    this.loops.set(key, a);
    try { const p = a.play(); if (p && p.catch) p.catch(() => {}); } catch (_) {}
  }

  stopLoop(key) {
    const a = this.loops.get(key);
    if (!a) return;
    try { a.pause(); a.currentTime = 0; } catch (_) {}
    this.loops.delete(key);
  }

  stopAllLoops() {
    for (const k of Array.from(this.loops.keys())) this.stopLoop(k);
  }
}

export const audio = new AudioBus();
