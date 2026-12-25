// ─────────────────────────────────────────────────────────────────────────────
// DEBT PIT v2.1 — audio (HTMLAudio elements only · real recorded CC0 sounds)
// Sound set is 100% NEW — downloaded for DEBT PIT from OpenGameArt / Kenney (CC0).
// Nothing is shared with BUCKSHOT ROULETTE's sound library.
// v2.1: BGM 3종(home / ingame / escape) 듀얼 <audio> 심리스 크로스페이드 루프 +
//       장면 전환 1.5s 크로스페이드 + 음소거 연동 + 탭 백그라운드 즉시 pause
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
const BGM_BASE = './assets/bgm/';
const BGM_FILES = { home: 'home_bgm.mp3', ingame: 'ingame_bgm.mp3', escape: 'escape_bgm.mp3' };
const BGM_VOL = { home: 0.5, ingame: 0.4, escape: 0.62 };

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
    const rate = opts.rate != null ? opts.rate : 1 + Math.min(10, step) * 0.055;
    return this.play(`coin${n}`, { rate, vol: opts.vol != null ? opts.vol : 0.55, delay: opts.delay || 0 });
  }

  // rapid coin cascade (distinct files so delayed plays never collide)
  cascade(count = 8, opts = {}) {
    if (this.muted) return;
    const base = opts.base || 0, gap = opts.gap != null ? opts.gap : 55, vol = opts.vol != null ? opts.vol : 0.42, rate0 = opts.rate || 1.0;
    for (let i = 0; i < count; i++) {
      this.coin(base + i, { vol, delay: i * gap, rate: rate0 + i * 0.02 });
    }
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

// ── BGM: dual-<audio> seamless crossfade loop (ends 3.5s early, crossfades into next pass) ──
const XFADE_LOOP = 3.5;   // seconds before end where the next pass overlaps
const XFADE_SCENE = 1.5;  // scene transition crossfade
class BgmBus {
  constructor() {
    this.scene = null;        // 'home' | 'ingame' | 'escape' | null
    this.muted = false;
    this.hidden = false;
    this.slots = {};          // scene → { a:[Audio,Audio], idx, vol, active }
    this.timer = 0;
    this.fadeUntil = 0;
  }

  _ensure(scene) {
    let s = this.slots[scene];
    if (!s) {
      const mk = () => {
        const a = new Audio(BGM_BASE + BGM_FILES[scene]);
        a.preload = 'auto'; a.loop = false; a.volume = 0;
        try { a.preservesPitch = true; } catch (_) {}
        return a;
      };
      s = { a: [mk(), mk()], cur: 0, vol: BGM_VOL[scene] || 0.45, target: 0, started: false };
      this.slots[scene] = s;
    }
    return s;
  }

  _tick() {
    if (!this.scene || this.muted || this.hidden) return;
    const s = this.slots[this.scene];
    if (!s) return;
    const now = performance.now();
    const cur = s.a[s.cur], nxt = s.a[1 - s.cur];
    if (cur.paused) return;
    const d = isFinite(cur.duration) && cur.duration > 1 ? cur.duration : 90;
    const remain = d - cur.currentTime;
    // fade in the fresh pass (1.5s scene transition)
    if (s.fadeIn && !s.looping) {
      cur.volume = Math.min(s.vol, cur.volume + (s.vol / XFADE_SCENE) * 0.12);
      if (cur.volume >= s.vol - 0.003) { cur.volume = s.vol; s.fadeIn = false; }
    }
    // seamless loop: start the next pass 3.5s before the end and crossfade
    if (remain <= XFADE_LOOP && remain > 0.08 && !s.looping) {
      s.looping = true; s.loopStart = now;
      try { nxt.currentTime = 0; nxt.volume = 0; nxt.play().catch(() => {}); } catch (_) {}
    }
    if (s.looping) {
      const k = Math.min(1, (now - s.loopStart) / (XFADE_LOOP * 1000));
      cur.volume = Math.max(0, s.vol * Math.cos(k * Math.PI / 2));
      nxt.volume = Math.min(s.vol, s.vol * Math.sin(k * Math.PI / 2));
      if (k >= 1 || cur.ended) {
        try { cur.pause(); cur.currentTime = 0; } catch (_) {}
        s.cur = 1 - s.cur; s.looping = false; s.fadeIn = false;
        try { s.a[s.cur].volume = s.vol; } catch (_) {}
      }
    } else if (cur.ended) {
      try { cur.currentTime = 0; cur.volume = s.vol; cur.play().catch(() => {}); } catch (_) {}
    }
  }

  play(scene) {
    if (!BGM_FILES[scene]) return;
    if (this.scene === scene && !this.muted) return;
    this.scene = scene;
    if (this.muted || this.hidden) return;
    const s = this._ensure(scene);
    // fade out other scenes (1.5s)
    for (const [k, sc] of Object.entries(this.slots)) {
      if (k === scene) continue;
      this._fadeOutScene(sc);
    }
    // start current scene from the beginning of a pass (fresh fade-in 1.5s)
    try {
      s.looping = false; s.fadeIn = true;
      const el = s.a[s.cur];
      if (el.paused) { el.currentTime = 0; el.volume = 0; el.play().catch(() => {}); }
      s.a[1 - s.cur].pause();
    } catch (_) {}
    this._startTimer();
  }

  _fadeOutScene(sc) {
    // simple timed fade using volume steps
    const els = sc.a.filter((e) => !e.paused);
    if (!els.length) return;
    const steps = 15, gap = (XFADE_SCENE * 1000) / steps;
    for (const el of els) {
      const v0 = el.volume;
      let i = 0;
      const id = setInterval(() => {
        i++;
        try { el.volume = Math.max(0, v0 * (1 - i / steps)); } catch (_) {}
        if (i >= steps) { clearInterval(id); try { el.pause(); el.currentTime = 0; el.volume = 0; } catch (_) {} }
      }, gap);
    }
  }

  stop() {
    this.scene = null;
    for (const sc of Object.values(this.slots)) {
      sc.looping = false; sc.fadeIn = false;
      for (const el of sc.a) { try { el.pause(); el.currentTime = 0; el.volume = 0; } catch (_) {} }
    }
  }

  setMuted(m) {
    this.muted = !!m;
    if (this.muted) {
      for (const sc of Object.values(this.slots)) for (const el of sc.a) { try { el.pause(); } catch (_) {} }
    } else if (this.scene && !this.hidden) {
      const sc = this.slots[this.scene]; const el = sc && sc.a[sc.cur];
      if (el) { sc.fadeIn = true; try { el.volume = Math.max(0.02, el.volume); el.play().catch(() => {}); } catch (_) {} this._startTimer(); }
    }
  }

  setHidden(h) {
    this.hidden = !!h;
    // #40114: 탭 전환/백그라운드 시 모든 BGM 즉시 pause(), 복귀 시 재개(음소거 아닐 때)
    if (this.hidden) {
      for (const sc of Object.values(this.slots)) for (const el of sc.a) { try { el.pause(); } catch (_) {} }
      if (this.timer) { clearInterval(this.timer); this.timer = 0; }
    } else if (this.scene && !this.muted) {
      const sc = this.slots[this.scene]; const el = sc && sc.a[sc.cur];
      if (el) { sc.fadeIn = true; try { el.play().catch(() => {}); } catch (_) {} }
      this._startTimer();
    }
  }

  _startTimer() {
    if (this.timer) return;
    this.timer = setInterval(() => this._tick(), 120);
  }

  state() {
    const s = this.scene ? this.slots[this.scene] : null;
    return {
      scene: this.scene, muted: this.muted, hidden: this.hidden,
      playing: s ? s.a.map((e) => !e.paused) : [false, false],
      volumes: s ? s.a.map((e) => +e.volume.toFixed(3)) : [0, 0],
      times: s ? s.a.map((e) => +e.currentTime.toFixed(2)) : [0, 0],
      looping: s ? !!s.looping : false,
    };
  }
}

export const audio = new AudioBus();
export const bgm = new BgmBus();
