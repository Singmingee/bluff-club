// BLUFF CLUB — Web Audio API synth SFX engine (no sample files, zero dependencies)

// CC0 foley pack (assets/sfx/*.mp3) layered on top of the Web Audio synth engine.
const SFX_BASE = new URL('../../assets/sfx/', import.meta.url).href;
// v2.7 #33191 전역 비-총성 SFX 밸런스: 실탄 총소리(gunfire/boom)만 현재 음량 유지, 나머지는 약 -7 dB(≈0.45×).
// loudnorm 때문에 과하게 크던 회복·아이템·UI·룰렛·걸쇠음을 일괄 낮춰 총소리가 묵직하게 돋보이게 한다.
const SFX_BALANCE = 0.28; // v2.7 #33818: 비-총성 SFX -11 dB — 총소리만 강렬하게
const FOLEY_FILES = [
  'amb_freezer', 'bgm_home', 'bgm_ingame', 'shell_insert_1', 'shell_insert_more', 'shell_chamber', 'shell_rack', 'shell_reload',
  'shot_cock', 'gunfire', 'can_open', 'can_fizz', 'can_gulp', 'cuffs', 'cuffs_2', 'saw', 'lens',
  'medkit', 'phone', 'invert', 'steal', 'shell_drop', 'lock', 'tool_scrape', 'metal_hit', 'slam',
  'heartbeat_slow', 'heartbeat_fast', 'phone_beep', 'mag_click', 'cuffs_lock', 'saw_cut', 'charge_fizz',
  'switch_click', 'chip_clink', 'zap', 'metal_tick',
  // v2.5 CC0 real recordings (#32080): roulette · ratchet · cards · heal · defib · case latch · door locks
  'roulette_spin', 'mech_rattle', 'mech_clunk1', 'mech_clunk2', 'mech_click1', 'mech_tick1',
  'card_cut', 'card_flip1', 'card_flip2', 'card_shuffle', 'card_shuffle_bridge',
  'defib_spark', 'defib_powerdown', 'heal_charge', 'heal_powerup', 'heal_recharge',
  'case_latch', 'lock_unlock', 'lock_open', 'lock_locked', 'lock_jiggle',
  // v2.9 CC0 money / chip recordings are in LAZY_FOLEY_FILES below (loaded on demand)
  // v3.2 #36281: HP 1 vs 1 heartbeat tension loop (bart — Heartbeat sounds, OpenGameArt CC0)
  'heartbeat_tense_slow', 'heartbeat_tense_fast',
  // v3.2 #36631: R3 HP ≤ 2 HP OFFLINE — circuit breaker switch off + machine powering down (CC0)
  'breaker_off', 'machine_power_off',
];
// v3.4.1: deferred group — loaded on demand (or via warmFoley when entering the matching view)
const LAZY_FOLEY_FILES = [
  // victory BGM (2.7 MB) — only needed after a won match
  'bgm_victory_1',
  // v2.9 CC0 real money / chip recordings (purchase / payout cascades)
  'snd_purchase',
  'coin_01', 'coin_02', 'coin_03', 'coin_04', 'coin_05', 'coin_06', 'coin_07', 'coin_08', 'coin_09', 'coin_10', 'coin_11', 'coin_12',
  'chip_lay_1', 'chip_lay_2', 'chip_lay_3',
  'chips_collide_1', 'chips_collide_2', 'chips_collide_3', 'chips_collide_4',
  'chips_handle_1', 'chips_handle_2', 'chips_handle_3', 'chips_handle_4', 'chips_handle_5', 'chips_handle_6',
  'chips_stack_1', 'chips_stack_2', 'chips_stack_3', 'chips_stack_4',
  // v3.4 DAILY JACKPOT 777 — rubberduck 100 CC0 SFX + BMacZero Mechanical Sounds + Vinrax coin_drop (all CC0)
  'jp_lever', 'jp_spin', 'jp_stop1', 'jp_stop2', 'jp_stop3', 'jp_tick', 'jp_rattle', 'jp_mech',
  'jp_bell1', 'jp_bell2', 'jp_bell3', 'jp_gong', 'jp_coin', 'jp_lose', 'jp_ticket',
  // v3.4.5 #38790: user-supplied Slot Machine Jackpot track (5.25 s · 3.90 s burst) — single-shot, replaces the old bell chime
  'slot_jackpot_user',
];
export const FOLEY_WARM = FOLEY_FILES;
export const FOLEY_LAZY = LAZY_FOLEY_FILES;

function randIntN(n) {
  return Math.max(0, Math.floor(Math.random() * Math.max(1, n || 1)));
}

class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this._unlocked = false;
    this._foley = new Map();
    this._loading = new Map();
    this._foleyLast = {}; // v2.3 #29534: per-SFX cooldown — identical recorded hits can never stack on top of each other
    this._preloadStarted = false;
    this._ambNode = null;
    this._ambGain = null;
    this._ambWanted = false;
    this._ambPending = false;
    this._ambLevel = 0.045; // v2.3 #29534: ultra-clean subtle basement hum (was 0.07) — never drowns the music bed
    this._bgmNode = null;
    this._bgmGain = null;
    this._bgmFading = new Set(); // v2.7.1 #34424: fading-out BGM sources (hard-stopped on the next switch — single source)
    this._bgmAudioEl = null;
    this._bgmAudioPool = {};
    this._bgmWanted = false;
    this._bgmKind = null;
    this._bgmActiveKind = null;
    this._bgmToken = 0;
    this._bgmPendingStart = false;
    // v2.0.1: real audible BGM gains (was 0.11 / 0.085 — ~10 dB quieter than the wind ambience on iPad speaker)
    this._bgmLevels = { home: 0.55, ingame: 0.72, victory: 0.66 }; // v3.1 #36028: victory briefcase BGM (Transmission, CC0)
    this._bgmLevel = 0.55;
    this._bgmDuckTimer = null;
    this._cutTimer = null;
    this._bgmHold = 1; // v2.9: soft duck hold factor (DOUBLE OR NOTHING modal = 0.65 — never a hard stop)
    this._bgmActiveFile = '';
    // v3.1 #36134/#36147: victory briefcase outro BGM — 50/50 random pick between two CC0 tracks
    this._victoryPool = ['bgm_victory_1'];
    this._victoryTrack = null;
    this._victoryFadeTimer = null;
    // v3.2 #36281: HP 1 vs 1 heartbeat tension loop (single source, fade-in/out, never overlaps)
    this._hbWanted = false;
    this._hbTension = null; // { src, g }
    this._hbStopping = new Set();
    this._hbLevel = 0.72;

    // v2.0.1: arm unlock on the very first pointer/touch/click anywhere (iPadOS Safari needs resume() inside a gesture)
    if (typeof document !== 'undefined' && document.addEventListener) {
      this._gestureHook = () => {
        try {
          this.unlock();
        } catch (_) {}
      };
      for (const evt of ['pointerdown', 'touchend', 'mousedown', 'keydown']) {
        document.addEventListener(evt, this._gestureHook, { capture: true, passive: true });
      }
      document.addEventListener('click', this._gestureHook, { capture: true, passive: true });
    }

    // v2.1 #28101: silence ALL audio the moment the tab/window/app goes to the background; resume when back.
    this._hiddenSuspended = false;
    if (typeof document !== 'undefined' && document.addEventListener) {
      this._onVisibility = () => {
        try {
          if (document.hidden) this.suspendForHidden();
          else this.resumeFromHidden();
        } catch (_) {}
      };
      document.addEventListener('visibilitychange', this._onVisibility);
    }
    if (typeof window !== 'undefined' && window.addEventListener) {
      window.addEventListener('pagehide', () => { try { this.suspendForHidden(); } catch (_) {} });
      window.addEventListener('pageshow', () => {
        try { if (typeof document === 'undefined' || !document.hidden) this.resumeFromHidden(); } catch (_) {}
      });
    }
  }

  // Tab/app switched away: immediately suspend the AudioContext (kills BGM, ambience and any tail SFX)
  // and pause every fallback <audio> BGM element.
  suspendForHidden() {
    this._hiddenSuspended = true;
    try {
      if (this.ctx && this.ctx.state === 'running') {
        const pr = this.ctx.suspend();
        if (pr && pr.catch) pr.catch(() => {});
      }
    } catch (_) {}
    try {
      if (this._bgmAudioEl && !this._bgmAudioEl.paused) this._bgmAudioEl.pause();
    } catch (_) {}
    for (const el of Object.values(this._bgmAudioPool || {})) {
      try {
        if (el && !el.paused) el.pause();
      } catch (_) {}
    }
    if (this._ambPending) this._ambPending = false;
  }

  // Back in the tab/app: smoothly resume what was playing (unless the user muted audio).
  resumeFromHidden() {
    if (!this._hiddenSuspended) return;
    this._hiddenSuspended = false;
    if (this.muted) return;
    try {
      const ctx = this.ensure();
      if (ctx && ctx.state === 'suspended') {
        const pr = ctx.resume();
        if (pr && pr.catch) pr.catch(() => {});
      }
    } catch (_) {}
    try {
      if (this._bgmWanted && this._bgmKind) {
        if (this._bgmAudioEl) {
          if (this._bgmAudioEl.paused) {
            const pr = this._bgmAudioEl.play();
            if (pr && pr.catch) pr.catch(() => {});
          }
        } else if (!this._bgmNode) {
          const el = this._bgmAudioPool[this._bgmKind];
          if (el) {
            el.muted = false;
            try { el.volume = Math.min(1, (this._bgmLevels[this._bgmKind] || 0.55) * 1.15); } catch (_) {}
            const pr = el.play();
            if (pr && pr.catch) pr.catch(() => {});
            this._bgmAudioEl = el;
            this._bgmActiveKind = this._bgmKind;
            this._bgmLevel = this._bgmLevels[this._bgmKind] || 0.55;
            this._bgmNode = null;
            this._bgmGain = null;
          }
        }
      }
    } catch (_) {}
  }

  setMuted(m) {
    this.muted = !!m;
    try {
      if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
      if (this._ambGain) this._ambGain.gain.value = this.muted ? 0 : this._ambLevel;
      if (this._bgmGain) this._bgmGain.gain.value = this.muted ? 0 : (this._bgmLevel || this._bgmLevels[this._bgmKind] || 0.55);
      if (this._bgmAudioEl) this._bgmAudioEl.muted = this.muted;
      for (const el of Object.values(this._bgmAudioPool || {})) el.muted = this.muted;
    } catch (_) {}
    if (!this.muted) {
      const ctx = this.ensure();
      if (ctx) {
        try {
          const pr = ctx.resume();
          if (pr && pr.catch) pr.catch(() => {});
        } catch (_) {}
        if (this._ambWanted && !this._ambNode) this.startAmbience();
        if (this._bgmKind && !this._bgmNode && !this._bgmAudioEl) this._switchBgm(this._bgmKind);
        else this._kickBgmPlayback();
        if (this._hbWanted && !this._hbTension) this.startHeartbeatTension(this._hbVariant === 'heartbeat_tense_fast');
      }
    } else {
      // muted: silence the tension loop at once (state stays 'wanted' so unmuting resumes it)
      const cur = this._hbTension;
      if (cur) {
        this._hbTension = null;
        try { cur.src.stop(); } catch (_) {}
        try { cur.g.disconnect(); } catch (_) {}
      }
    }
  }

  ensure() {
    if (this.muted) return null;
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.5;
        const comp = this.ctx.createDynamicsCompressor();
        comp.threshold.value = -16;
        comp.knee.value = 18;
        comp.ratio.value = 6;
        comp.attack.value = 0.003;
        comp.release.value = 0.22;
        this.master.connect(comp);
        comp.connect(this.ctx.destination);
        this.ctx.onstatechange = () => {
          if (this.ctx && this.ctx.state === 'running') this._onRunning();
        };
      }
      if (this.ctx.state === 'suspended') {
        try {
          const pr = this.ctx.resume();
          if (pr && pr.catch) pr.catch(() => {});
        } catch (_) {}
      }
      if (this.muted && this.master) this.master.gain.value = 0;
      return this.ctx;
    } catch (_) {
      return null;
    }
  }

  // Context just became 'running' (unlocked by a gesture): flush any track that was waiting on it.
  _onRunning() {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    if (this._ambWanted && !this._ambNode) {
      const ab = this._foley.get('amb_freezer');
      if (ab) this._startAmbBuffer(ab);
    }
    if (this._bgmWanted && this._bgmKind && !this._bgmNode && !this._bgmAudioEl) {
      const k = this._bgmKind;
      const b = this._foley.get(this._bgmFile(k));
      if (b) this._startBgmBuffer(k, b, k === 'victory' ? 1.2 : 0.6);
    }
    if (this._hbWanted && !this._hbTension) this.startHeartbeatTension(this._hbVariant === 'heartbeat_tense_fast');
  }

  unlock() {
    this._unlocked = true;
    if (this.muted) return;
    const ctx = this.ensure();
    if (ctx) {
      // v2.0.1 iOS/iPadOS Safari: resume + silent primer + start the active BGM RIGHT HERE inside the gesture.
      try {
        const pr = ctx.resume();
        if (pr && pr.catch) pr.catch(() => {});
      } catch (_) {}
      this._silentUnlock(ctx);
    }
    this.preloadFoley();
    this._primeFromGesture();
  }

  _silentUnlock(ctx) {
    try {
      const buf = ctx.createBuffer(1, 1, 22050);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(ctx.destination);
      src.start(0);
    } catch (_) {}
  }

  // Starts whatever track is wanted from an already-decoded buffer, synchronously within the current gesture.
  _primeFromGesture() {
    if (this.muted || !this.ctx) return;
    if (this._ambWanted && !this._ambNode) {
      const ab = this._foley.get('amb_freezer');
      if (ab) this._startAmbBuffer(ab);
    }
    if (this._bgmWanted && this._bgmKind && !this._bgmNode && !this._bgmAudioEl) {
      const k = this._bgmKind;
      const b = this._foley.get(this._bgmFile(k));
      if (b) this._startBgmBuffer(k, b, k === 'victory' ? 1.2 : 0.35);
    } else {
      this._kickBgmPlayback();
    }
  }

  _kickBgmPlayback() {
    try {
      if (this._bgmAudioEl && this._bgmAudioEl.paused) {
        const pr = this._bgmAudioEl.play();
        if (pr && pr.catch) pr.catch(() => {});
      }
      if (this._bgmNode && this.ctx && this.ctx.state === 'suspended') {
        const pr = this.ctx.resume();
        if (pr && pr.catch) pr.catch(() => {});
      }
    } catch (_) {}
  }

  // ---------------- CC0 foley samples (fetched + decoded once) ----------------

  _decode(ctx, buf) {
    // Supports both the promise form and the legacy callback form (older Safari).
    return new Promise((resolve, reject) => {
      let done = false;
      const ok = (b) => {
        if (!done) {
          done = true;
          resolve(b);
        }
      };
      const err = (e) => {
        if (!done) {
          done = true;
          reject(e);
        }
      };
      try {
        const p = ctx.decodeAudioData(buf, ok, err);
        if (p && typeof p.then === 'function') p.then(ok, err);
      } catch (e) {
        err(e);
      }
    });
  }

  _loadFoley(name) {
    if (this._foley.has(name)) return Promise.resolve(this._foley.get(name));
    if (this._loading.has(name)) return this._loading.get(name);
    const ctx = this.ctx;
    if (!ctx) return Promise.resolve(null);
    const job = fetch(`${SFX_BASE}${name}.mp3`)
      .then((r) => {
        if (!r.ok) throw new Error('sfx ' + r.status);
        return r.arrayBuffer();
      })
      .then((buf) => this._decode(ctx, buf))
      .then((audioBuf) => {
        this._foley.set(name, audioBuf);
        this._loading.delete(name);
        if (name === 'bgm_home' || name === 'bgm_ingame' || name === 'bgm_victory_1') {
          const k = name === 'bgm_ingame' ? 'ingame' : (name === 'bgm_victory_1') ? 'victory' : 'home';
          if (k !== 'victory' || this._bgmFile('victory') === name) {
            if (this._bgmKind === k && this._bgmWanted && !this._bgmNode && !this._bgmAudioEl) {
              this._startBgmBuffer(k, audioBuf, k === 'victory' ? 1.2 : 0.6);
            }
          }
        }
        if (name === 'amb_freezer' && this._ambWanted && !this._ambNode) this._startAmbBuffer(audioBuf);
        return audioBuf;
      })
      .catch(() => {
        this._loading.delete(name);
        return null;
      });
    this._loading.set(name, job);
    return job;
  }

  preloadFoley() {
    if (this._preloadStarted) return;
    this._preloadStarted = true;
    const ctx = this.ensure();
    if (!ctx) return;
    // v3.4.1 perf: only warm the core lobby/game foley immediately; the big rare tracks (victory BGM 2.7 MB,
    // jackpot jp_* 15 files, shop coin/chip cascade) load on demand via _playFoley/_switchBgm so the first tap
    // after entering doesn't compete with game assets on mobile data.
    const queue = FOLEY_FILES.slice();
    const next = () => {
      const n = queue.shift();
      if (!n) return;
      this._loadFoley(n).then(() => setTimeout(next, 35));
    };
    next();
  }

  // v3.4.1: warm a specific group ahead of use (e.g. jackpot view warms its 15 jp_* SFX; victory path warms its BGM)
  warmFoley(names = []) {
    if (this.muted) return;
    if (!this._preloadStarted) this.preloadFoley();
    const list = names.filter((n) => n && !this._foley.has(n) && !this._loading.has(n));
    const next = () => {
      const n = list.shift();
      if (!n) return;
      this._loadFoley(n).then(() => setTimeout(next, 30));
    };
    next();
  }

  _playFoley(name, o = {}) {
    if (this.muted) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const play = (buf) => {
      if (!buf || this.muted) return;
      try {
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.playbackRate.value = o.rate || 1;
        src.loop = !!o.loop;
        const g = ctx.createGain();
        const bal = o.raw ? 1 : SFX_BALANCE;
        g.gain.value = Math.max(0, (o.vol === undefined ? 0.5 : o.vol) * bal);
        src.connect(g);
        g.connect(this.master);
        const t = ctx.currentTime + (o.delay || 0);
        src.start(t, o.offset || 0);
        if (o.dur) src.stop(t + o.dur);
        return src;
      } catch (_) {
        return null;
      }
    };
    if (this._foley.has(name)) return play(this._foley.get(name));
    this._loadFoley(name).then(play);
    return null;
  }

  // Low-volume dark basement ambience loop; respects the global mute toggle.
  startAmbience() {
    this._ambWanted = true;
    if (this.muted) return;
    const ctx = this.ensure();
    if (!ctx || this._ambNode) return;
    const buf = this._foley.get('amb_freezer');
    if (buf) {
      this._startAmbBuffer(buf);
      return;
    }
    this._loadFoley('amb_freezer').then((b) => {
      if (b) this._startAmbBuffer(b);
    });
  }

  _startAmbBuffer(buf) {
    if (!buf || !this._ambWanted || this._ambNode || this.muted) return;
    const ctx = this.ensure();
    if (!ctx) return;
    if (ctx.state !== 'running') {
      this._ambPending = true;
      return;
    }
    this._ambPending = false;
    try {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const g = ctx.createGain();
      g.gain.value = this.muted ? 0 : this._ambLevel;
      src.connect(g);
      g.connect(this.master);
      src.start();
      this._ambNode = src;
      this._ambGain = g;
    } catch (_) {}
  }

  stopAmbience() {
    this._ambWanted = false;
    this._ambPending = false;
    try {
      if (this._ambNode) this._ambNode.stop();
      if (this._ambGain) this._ambGain.disconnect();
    } catch (_) {}
    this._ambNode = null;
    this._ambGain = null;
  }

  // Seamless BGM manager: home loop (#1 - Blank Shell) ↔ in-game loop (Before Every Load 1),
  // crossfaded between tracks. Web Audio buffer first; <audio> element fallback if decode fails.
  _bgmFile(kind) {
    return kind === 'ingame' ? 'bgm_ingame' : kind === 'victory' ? (this._victoryTrack || 'bgm_victory_1') : 'bgm_home';
  }

  // v2.7.1 #34424: immediately stop every BGM source that is still fading out (no stacked/overlapping BGM).
  _hardStopBgmFading() {
    if (!this._bgmFading) { this._bgmFading = new Set(); return; }
    for (const f of this._bgmFading) {
      try { if (f.node) f.node.stop(); } catch (_) {}
      try { if (f.gain) f.gain.disconnect(); } catch (_) {}
    }
    this._bgmFading.clear();
  }

  _switchBgm(kind, fade = 0.85) {
    if (!kind) return this.fadeOutBgm(fade);
    const k = (kind === 'ingame' || kind === 'victory') ? kind : 'home';
    // v3.1 #36147: if a victory outro fade-out is still running, wait for it to finish before starting the next BGM
    // so the two tracks never overlap (clean single-source hand-off).
    if (this._victoryFadeTimer) {
      this._bgmHold = 1;
      this._bgmKind = k;
      this._bgmWanted = true;
      const deferTok = ++this._bgmToken;
      const wait = Math.max(30, (this._victoryFadeEndAt || 0) - performance.now());
      setTimeout(() => {
        if (this._bgmToken !== deferTok || this._bgmKind !== k || !this._bgmWanted) return;
        this._switchBgm(kind, fade);
      }, wait);
      return;
    }
    // v3.1 #36134: for victory a fresh random track is chosen before comparing, so a new victory always restarts
    const alreadyActive = this._bgmActiveKind === k && (this._bgmNode || this._bgmAudioEl) && this._bgmActiveFile === this._bgmFile(k);
    const wasContinuity = this._bgmActiveKind === k && (this._bgmNode || this._bgmAudioEl);
    this._bgmHold = 1;
    this._bgmKind = k;
    this._bgmWanted = true;
    if (this.muted) return;
    const ctx = this.ensure();
    if (!ctx) return;
    if (wasContinuity && alreadyActive) {
      // already running: keep its level healthy and nudge playback (iOS may pause elements on tab switches)
      this._bgmLevel = this._bgmLevels[k] || 0.55;
      try {
        if (this._bgmGain) this._bgmGain.gain.value = this.muted ? 0 : this._bgmLevel;
        if (this._bgmAudioEl) this._bgmAudioEl.volume = Math.min(1, this._bgmLevel * 1.15);
      } catch (_) {}
      this._kickBgmPlayback();
      return;
    }
    // v2.7.1 #34424: STRICT single-source BGM — kill any earlier fading source, fade the current track out,
    // stop it completely, and only THEN start the new track (no two BGMs overlapping when switching views quickly).
    this._hardStopBgmFading();
    const oldNode = this._bgmNode;
    const oldGain = this._bgmGain;
    const oldEl = this._bgmAudioEl;
    const oldKind = this._bgmActiveKind;
    this._bgmNode = null;
    this._bgmGain = null;
    this._bgmAudioEl = null;
    this._bgmActiveKind = null;
    this._bgmActiveFile = '';
    const token = ++this._bgmToken;
    // v3.2 #36656/#36669: entering VICTORY — the old in-game BGM is stopped IMMEDIATELY (no 0.65 s fade wait) and the
    // trimmed victory track fades in right away (0.6–0.8 s) as the ONLY playing track. Leaving victory keeps a short fade.
    const enterVictory = k === 'victory';
    const cutMs = enterVictory ? 0 : Math.min(oldKind === 'victory' ? 0.55 : 0.25, Math.max(0.05, fade)) * 1000;
    const fadeIn = k === 'victory' ? Math.min(0.8, Math.max(0.6, fade || 0.7)) : Math.min(fade, 0.45);
    let hadOld = false;
    if (oldNode && oldGain) {
      if (enterVictory) {
        // instant hard stop — just one track (victory) plays from the first sample
        try { oldNode.stop(); } catch (_) {}
        try { oldGain.disconnect(); } catch (_) {}
      } else {
        hadOld = true;
        try {
          const t = ctx.currentTime;
          oldGain.gain.cancelScheduledValues(t);
          oldGain.gain.setValueAtTime(oldGain.gain.value, t);
          oldGain.gain.linearRampToValueAtTime(0.0001, t + cutMs / 1000);
        } catch (_) {}
        const fd = { node: oldNode, gain: oldGain };
        this._bgmFading.add(fd);
        setTimeout(() => {
          try { oldNode.stop(); } catch (_) {}
          try { oldGain.disconnect(); } catch (_) {}
          this._bgmFading.delete(fd);
        }, cutMs + 60);
      }
    }
    if (oldEl) {
      try { oldEl.pause(); oldEl.currentTime = 0; } catch (_) {}
      if (!enterVictory) hadOld = true;
    }
    const begin = () => {
      if (this._bgmKind !== k || this._bgmToken !== token || this.muted) return;
      const file = this._bgmFile(k);
      // Cached buffer → start synchronously (inside the user gesture whenever possible — required on iPadOS Safari)
      const cached = this._foley.get(file);
      if (cached) {
        this._startBgmBuffer(k, cached, fadeIn);
        return;
      }
      this._loadFoley(file).then((buf) => {
        if (this._bgmKind !== k || this._bgmToken !== token || this.muted) return;
        if (!buf) {
          // decodeAudioData failed on this browser (long mp3 on older Safari) → native <audio> fallback
          this._startBgmElement(k);
          return;
        }
        this._startBgmBuffer(k, buf, fadeIn);
      });
    };
    if (hadOld) setTimeout(begin, cutMs + 70);
    else begin();
  }

  _startBgmBuffer(k, buf, fade = 0.85) {
    if (this.muted || this._bgmKind !== k || !buf || this._bgmNode) return;
    const ctx = this.ensure();
    if (!ctx) return;
    if (ctx.state !== 'running') {
      // Never leave a source scheduled on a suspended context (iOS silently drops it) — _onRunning() starts it.
      this._bgmPendingStart = true;
      return;
    }
    this._bgmPendingStart = false;
    // v2.7.1 #34424: single-source — never leave an <audio> fallback element running under the buffer BGM
    if (this._bgmAudioEl) { try { this._bgmAudioEl.pause(); } catch (_) {} this._bgmAudioEl = null; }
    try {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const g = ctx.createGain();
      const level = this._bgmLevels[k] || 0.55;
      const t = ctx.currentTime;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(level, t + Math.max(0.04, fade));
      src.connect(g);
      g.connect(this.master);
      src.start(t);
      this._bgmNode = src;
      this._bgmGain = g;
      this._bgmActiveKind = k;
      this._bgmActiveFile = this._bgmFile(k);
      this._bgmLevel = level;
      this._bgmAudioEl = null;
    } catch (_) {}
  }

  _startBgmElement(k) {
    if (this.muted || this._bgmKind !== k || this._bgmAudioEl) return;
    try {
      const pkey = k === 'victory' ? `victory:${this._bgmFile(k)}` : k;
      // stop-before-start: never leave any other source running underneath
      for (const [ok, oel] of Object.entries(this._bgmAudioPool || {})) {
        if (ok !== pkey && oel && !oel.paused) { try { oel.pause(); oel.currentTime = 0; } catch (_) {} }
      }
      if (this._bgmNode) { try { this._bgmNode.stop(); } catch (_) {} this._bgmNode = null; this._bgmGain = null; }
      let el = this._bgmAudioPool[pkey];
      if (!el) {
        el = new Audio(`${SFX_BASE}${this._bgmFile(k)}.mp3`);
        el.loop = true;
        el.preload = 'auto';
        el.setAttribute('playsinline', '');
        this._bgmAudioPool[pkey] = el;
      }
      el.muted = this.muted;
      try {
        el.volume = Math.min(1, (this._bgmLevels[k] || 0.55) * 1.15);
      } catch (_) {}
      try {
        el.currentTime = 0;
      } catch (_) {}
      const pr = el.play();
      if (pr && typeof pr.catch === 'function') pr.catch(() => {});
      this._bgmAudioEl = el;
      this._bgmActiveKind = k;
      this._bgmActiveFile = this._bgmFile(k);
      this._bgmLevel = this._bgmLevels[k] || 0.55;
      this._bgmNode = null;
      this._bgmGain = null;
    } catch (_) {}
  }

  startHomeBgm() {
    this._switchBgm('home');
  }
  startIngameBgm() {
    this._switchBgm('ingame');
  }
  // v3.1 #36134/#36147: victory cash-briefcase outro BGM — 50/50 random pick of Corrupt Data Stream / Pyro (CC0).
  // The in-game BGM fades out (~0.65 s), then the chosen track fades in slowly (1.0–1.4 s).
  startVictoryBgm(fade = 0.7) {
    const pool = this._victoryPool || ['bgm_victory_1'];
    this._victoryTrack = pool[Math.min(pool.length - 1, Math.floor(Math.random() * pool.length))];
    // v3.2 #36656/#36669: trimmed tracks start straight into the music — quick 0.6–0.8 s fade-in, no delay
    this._switchBgm('victory', Math.max(0.6, Math.min(0.8, Number(fade) || 0.7)));
  }
  // v3.1 #36147: fade the victory track out (~0.5–0.7 s) then fully stop — buffer stopped + disconnected + refs cleared,
  // <audio> element paused and currentTime reset. Safe to call from any button / route / destroy handler.
  stopVictoryBgm(dur = 0.6) {
    const active = this._bgmKind === 'victory' || this._bgmActiveKind === 'victory';
    if (!active) return false;
    this._bgmHold = 1;
    this._bgmKind = null;
    this._bgmWanted = false;
    this._bgmPendingStart = false;
    this._bgmToken += 1;
    this._hardStopBgmFading();
    if (this._bgmDuckTimer) { clearTimeout(this._bgmDuckTimer); this._bgmDuckTimer = null; }
    const node = this._bgmNode, g = this._bgmGain, el = this._bgmAudioEl, ctx = this.ctx;
    this._bgmNode = null; this._bgmGain = null; this._bgmAudioEl = null;
    this._bgmActiveKind = null; this._bgmActiveFile = '';
    const d = Math.max(0.2, Math.min(1.2, Number(dur) || 0.6));
    if (this._victoryFadeTimer) { clearTimeout(this._victoryFadeTimer); this._victoryFadeTimer = null; }
    if (node && g && ctx) {
      try {
        const t = ctx.currentTime;
        g.gain.cancelScheduledValues(t);
        g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), t);
        g.gain.linearRampToValueAtTime(0.0001, t + d);
      } catch (_) {}
      this._victoryFadeTimer = setTimeout(() => {
        this._victoryFadeTimer = null;
        this._victoryFadeEndAt = 0;
        try { node.stop(); } catch (_) {}
        try { g.disconnect(); } catch (_) {}
      }, d * 1000 + 80);
      this._victoryFadeEndAt = performance.now() + d * 1000 + 80;
    }
    if (el) {
      try {
        const v0 = Number(el.volume) || 0;
        const t0 = performance.now();
        const ms = d * 1000;
        const step = () => {
          const p = Math.min(1, (performance.now() - t0) / Math.max(40, ms));
          try { el.volume = Math.max(0, v0 * (1 - p)); } catch (_) {}
          if (p < 1) { try { requestAnimationFrame(step); } catch (_) {} }
          else { try { el.pause(); el.currentTime = 0; el.volume = Math.min(1, (this._bgmLevels.victory || 0.66) * 1.15); } catch (_) {} }
        };
        try { requestAnimationFrame(step); } catch (_) { try { el.pause(); el.currentTime = 0; } catch (_) {} }
      } catch (_) {}
    }
    return true;
  }
  // ---------------- v3.2 #36631: R3 HP ≤ 2 HP OFFLINE — breaker switch '탁' then machine powering down ----------------
  powerOffSfx() {
    this._playFoley('breaker_off', { vol: 1.3, raw: false });
    this._playFoley('machine_power_off', { vol: 1.15, delay: 0.12, raw: false });
  }

  // ---------------- v3.2 #36281: HP 1 vs 1 heartbeat tension (CC0 real recording loop) ----------------
  // Starts a looping low heartbeat with a gentle fade-in. Single source: repeat calls are ignored while playing.
  startHeartbeatTension(fast = false, level) {
    const variant = fast ? 'heartbeat_tense_fast' : 'heartbeat_tense_slow';
    this._hbWanted = true;
    this._hbVariant = variant;
    if (typeof level === 'number' && level > 0) this._hbLevel = Math.max(0.05, Math.min(1, level));
    if (this.muted) return false;
    if (this._hbTension && this._hbTension.variant === variant) return true;
    if (this._hbTension) { // tension level changed (fast ↔ slow) → swap the loop cleanly
      const old = this._hbTension;
      this._hbTension = null;
      try { old.src.stop(); } catch (_) {}
      try { old.g.disconnect(); } catch (_) {}
    }
    const ctx = this.ensure();
    if (!ctx) return false;
    // hard-stop any still-fading previous loop so two heartbeats never stack
    for (const st of Array.from(this._hbStopping || [])) {
      try { st.node.stop(); } catch (_) {}
      try { st.gain.disconnect(); } catch (_) {}
      this._hbStopping.delete(st);
    }
    if (ctx.state !== 'running') return true; // _onRunning() will start it the moment the context resumes
    const go = (buf) => {
      if (!buf || !this._hbWanted || this._hbTension || this.muted) return;
      try {
        const c2 = this.ctx;
        if (!c2 || c2.state !== 'running') return;
        const src = c2.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        const g = c2.createGain();
        const t = c2.currentTime;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(this._hbLevel, t + 1.4);
        src.connect(g);
        g.connect(this.master);
        src.start(t);
        this._hbTension = { src, g, variant };
      } catch (_) {}
    };
    if (this._foley.has(variant)) go(this._foley.get(variant));
    else this._loadFoley(variant).then(go);
    return true;
  }
  // Fade the loop out smoothly, then fully stop + disconnect it (calling again is safe).
  stopHeartbeatTension(dur = 0.5) {
    this._hbWanted = false;
    const cur = this._hbTension;
    if (!cur) return false;
    this._hbTension = null;
    const d = Math.max(0.06, Math.min(1.2, Number(dur) || 0.5));
    const ctx = this.ctx;
    try {
      if (ctx) {
        const t = ctx.currentTime;
        cur.g.gain.cancelScheduledValues(t);
        cur.g.gain.setValueAtTime(Math.max(0.0001, cur.g.gain.value), t);
        cur.g.gain.linearRampToValueAtTime(0.0001, t + d);
      }
    } catch (_) {}
    const rec = { node: cur.src, gain: cur.g };
    this._hbStopping.add(rec);
    setTimeout(() => {
      try { cur.src.stop(); } catch (_) {}
      try { cur.g.disconnect(); } catch (_) {}
      this._hbStopping.delete(rec);
    }, d * 1000 + 80);
    return true;
  }
  heartbeatTensionState() {
    const gv = this._hbTension && this._hbTension.g ? this._hbTension.g.gain.value : 0;
    return { wanted: !!this._hbWanted, active: !!this._hbTension, variant: this._hbTension ? (this._hbTension.variant || '') : '', gain: +Number(gv || 0).toFixed(3), stopping: (this._hbStopping || new Set()).size, level: this._hbLevel };
  }
  // QA/debug snapshot — victory stop verification (playing=false after the fade completes)
  bgmState() {
    const kind = this._bgmKind || this._bgmActiveKind || null;
    return { kind, activeKind: this._bgmActiveKind, file: this._bgmActiveFile || (kind ? this._bgmFile(kind) : ''), victoryTrack: this._victoryTrack, node: !!this._bgmNode, elPlaying: !!(this._bgmAudioEl && !this._bgmAudioEl.paused), fading: !!this._victoryFadeTimer, wanted: !!this._bgmWanted };
  }

  stopBgm() {
    this._bgmHold = 1;
    this._bgmKind = null;
    this._bgmWanted = false;
    this._bgmPendingStart = false;
    this._bgmToken += 1;
    this._bgmActiveFile = '';
    if (this._victoryFadeTimer) { clearTimeout(this._victoryFadeTimer); this._victoryFadeTimer = null; }
    this._hardStopBgmFading();
    if (this._bgmDuckTimer) clearTimeout(this._bgmDuckTimer);
    this._bgmDuckTimer = null;
    try {
      if (this._bgmNode) this._bgmNode.stop();
      if (this._bgmGain) this._bgmGain.disconnect();
      if (this._bgmAudioEl) { this._bgmAudioEl.pause(); this._bgmAudioEl.currentTime = 0; }
    } catch (_) {}
    this._bgmNode = null;
    this._bgmGain = null;
    this._bgmAudioEl = null;
    this._bgmActiveKind = null;
  }

  fadeOutBgm(dur = 0.75) {
    this._bgmHold = 1;
    this._bgmKind = null;
    this._bgmWanted = false;
    this._bgmPendingStart = false;
    this._bgmToken += 1;
    this._bgmActiveFile = '';
    this._hardStopBgmFading();
    const node = this._bgmNode;
    const g = this._bgmGain;
    const el = this._bgmAudioEl;
    const ctx = this.ctx;
    this._bgmNode = null;
    this._bgmGain = null;
    this._bgmAudioEl = null;
    this._bgmActiveKind = null;
    if (el) {
      try {
        el.pause();
      } catch (_) {}
    }
    if (!node || !g || !ctx) return;
    try {
      const t = ctx.currentTime;
      g.gain.cancelScheduledValues(t);
      g.gain.setValueAtTime(g.gain.value, t);
      g.gain.linearRampToValueAtTime(0.0001, t + dur);
    } catch (_) {}
    setTimeout(() => {
      try {
        node.stop();
      } catch (_) {}
      try {
        g.disconnect();
      } catch (_) {}
    }, dur * 1000 + 80);
  }

  fadeOutHomeBgm(dur = 0.75) {
    if (this._bgmKind === 'home' || !this._bgmKind) this.fadeOutBgm(dur);
  }

  // v2.2 #28808: REAL recorded CC0 SFX only — synth is a dead-buffer fallback.
  // Returns true when a loaded foley buffer was actually played.
  _playFoley(name, o = {}) {
    if (this.muted) return true;
    const ctx = this.ensure();
    if (!ctx) return false;
    const play = (buf) => {
      if (!buf || this.muted) return false;
      try {
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.playbackRate.value = o.rate || 1;
        src.loop = !!o.loop;
        const g = ctx.createGain();
        const bal = o.raw ? 1 : SFX_BALANCE;
        g.gain.value = Math.max(0, (o.vol === undefined ? 0.5 : o.vol) * bal);
        src.connect(g);
        g.connect(this.master);
        const t = ctx.currentTime + (o.delay || 0);
        src.start(t, o.offset || 0);
        if (o.dur) src.stop(t + o.dur);
        return true;
      } catch (_) {
        return false;
      }
    };
    // v2.3 #29534: single-instance + cooldown guard — one identical recorded hit at a time (no machine-gun stacking).
    if (o.loop || o.allowStack) { /* loops / explicit stacks bypass the cooldown */ } else {
      const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const gap = o.minGap === undefined ? 55 : o.minGap;
      if (this._foleyLast[name] !== undefined && nowMs - this._foleyLast[name] < gap) return true;
      this._foleyLast[name] = nowMs;
    }
    if (this._foley.has(name)) return play(this._foley.get(name));
    // Not decoded yet: queue the load and report "handled" so callers NEVER layer another sound on top.
    this._loadFoley(name).then((buf) => {
      if (buf && !this.muted) play(buf);
    });
    return true;
  }

  // v2.5 #32080: ALL synthesized oscillators / noise buffers removed — real CC0 recordings only.
  retroBeep(i = 0) {
    if (this.muted) return;
    const rate = 0.82 + (i || 0) * 0.18;
    this._playFoley('phone_beep', { vol: 0.62, rate, dur: 0.16 });
  }

  // v2.4 #30990/#30979: smooth BGM cut for hit / revive — ≈0.35 s ramp DOWN into silence (never a jarring hard cut),
  // nonzero ramp back IN (≈1.0–1.2 s) as the room fades back. Applies to both WebAudio buffer and <audio> fallback.
  _rampElBgm(el, toVol, dur) {
    if (!el) return;
    try {
      const from = Number(el.volume) || 0;
      const t0 = performance.now();
      const ms = Math.max(40, dur * 1000);
      const step = () => {
        if (!el || el !== this._bgmAudioEl) return;
        const p = Math.min(1, (performance.now() - t0) / ms);
        try { el.volume = Math.max(0, Math.min(1, from + (toVol - from) * p)); } catch (_) {}
        if (p < 1) requestAnimationFrame(step);
      };
      step();
    } catch (_) {}
  }

  cutForHit(hold = 1.0, opts = {}) {
    if (this.muted) return;
    const ctx = this.ctx;
    const fadeOut = Math.max(0.05, Number(opts.fadeOut) || 0.35);
    const fadeIn = Math.max(0.2, Number(opts.fadeIn) || 1.1);
    if (!ctx && !this._bgmAudioEl) return;
    const g = this._bgmGain;
    const ag = this._ambGain;
    const el = this._bgmAudioEl;
    const nominal = this._bgmLevel || this._bgmLevels[this._bgmKind] || 0.55;
    try {
      const t = ctx ? ctx.currentTime : 0;
      if (g && ctx) {
        g.gain.cancelScheduledValues(t);
        g.gain.setValueAtTime(g.gain.value, t);
        g.gain.linearRampToValueAtTime(0.0001, t + fadeOut);
      }
      if (ag && ctx) {
        ag.gain.cancelScheduledValues(t);
        ag.gain.setValueAtTime(ag.gain.value, t);
        ag.gain.linearRampToValueAtTime(0.0001, t + Math.min(0.25, fadeOut));
      }
      if (el) this._rampElBgm(el, 0.001, fadeOut);
      if (opts.heartbeat !== false) this._playFoley('heartbeat_slow', { vol: 1.0, rate: 1.05 });
    } catch (_) {}
    if (this._cutTimer) clearTimeout(this._cutTimer);
    this._cutTimer = setTimeout(() => {
      this._cutTimer = null;
      if (this.muted) return;
      if (this.ctx && this._bgmGain) {
        const t = this.ctx.currentTime;
        try {
          this._bgmGain.gain.cancelScheduledValues(t);
          this._bgmGain.gain.setValueAtTime(0.0001, t);
          this._bgmGain.gain.linearRampToValueAtTime(nominal * (this._bgmHold || 1), t + fadeIn);
        } catch (_) {}
      }
      if (this._bgmAudioEl) this._rampElBgm(this._bgmAudioEl, Math.min(1, nominal * 1.15), fadeIn);
      if (this.ctx && this._ambGain && this._ambWanted) {
        const t = this.ctx.currentTime;
        try {
          this._ambGain.gain.cancelScheduledValues(t);
          this._ambGain.gain.setValueAtTime(0.0001, t);
          this._ambGain.gain.linearRampToValueAtTime(this._ambLevel, t + Math.min(0.9, fadeIn));
        } catch (_) {}
      }
    }, hold * 1000);
  }

  // Gently duck the active BGM under a gunshot, then ease back to the soft bed level.
  duckBgm(levelFrac = 0.35, backIn = 0.85) {
    const g = this._bgmGain;
    const ctx = this.ctx;
    if (!g || !ctx || this.muted) return;
    try {
      const t = ctx.currentTime;
      const back = this._bgmLevel || this._bgmLevels[this._bgmKind] || 0.55;
      const frac = Math.max(0.02, Math.min(1, levelFrac));
      const to = Math.max(0.0001, back * frac);
      g.gain.cancelScheduledValues(t);
      g.gain.setValueAtTime(g.gain.value, t);
      g.gain.linearRampToValueAtTime(to, t + 0.06);
      g.gain.linearRampToValueAtTime(back * (this._bgmHold || 1), t + backIn);
      if (this._bgmDuckTimer) clearTimeout(this._bgmDuckTimer);
      this._bgmDuckTimer = setTimeout(() => {
        this._bgmDuckTimer = null;
      }, backIn * 1000 + 120);
    } catch (_) {}
  }

  // v2.9 (#34886): soft BGM hold for the DOUBLE OR NOTHING modal — keeps the music playing, never a hard stop.
  // Ramps the active BGM to `frac` × normal level and holds it there until restoreBgm().
  duckHoldBgm(frac = 0.65, ramp = 0.18) {
    const f = Math.max(0.05, Math.min(1, Number(frac) || 0.65));
    this._bgmHold = f;
    if (this.muted) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const nominal = this._bgmLevel || this._bgmLevels[this._bgmKind] || 0.55;
    try {
      const t = ctx.currentTime;
      if (this._bgmGain) {
        this._bgmGain.gain.cancelScheduledValues(t);
        this._bgmGain.gain.setValueAtTime(this._bgmGain.gain.value, t);
        this._bgmGain.gain.linearRampToValueAtTime(Math.max(0.0001, nominal * f), t + Math.max(0.04, ramp));
      }
      if (this._bgmAudioEl) this._rampElBgm(this._bgmAudioEl, Math.max(0.001, nominal * f * 1.15), Math.max(0.04, ramp));
    } catch (_) {}
  }

  // Ramps the held/ducked BGM smoothly back to its full 1.0× level (no restart, no gap).
  restoreBgm(ramp = 0.28) {
    this._bgmHold = 1;
    if (this.muted) return;
    const ctx = this.ctx;
    if (!ctx) return;
    const nominal = this._bgmLevel || this._bgmLevels[this._bgmKind] || 0.55;
    try {
      const t = ctx.currentTime;
      if (this._bgmGain) {
        this._bgmGain.gain.cancelScheduledValues(t);
        this._bgmGain.gain.setValueAtTime(this._bgmGain.gain.value, t);
        this._bgmGain.gain.linearRampToValueAtTime(nominal, t + Math.max(0.05, ramp));
      }
      if (this._bgmAudioEl) this._rampElBgm(this._bgmAudioEl, Math.min(1, nominal * 1.15), Math.max(0.05, ramp));
    } catch (_) {}
  }

  // v2.4 #30979 / v2.5: crisp electric defibrillator shock — real recordings only (defib_spark + zap).
  defibShock() {
    if (this.muted) return;
    this._playFoley('defib_spark', { vol: 1.0 });
    this._playFoley('zap', { vol: 0.9, delay: 0.01 });
    this._playFoley('metal_hit', { vol: 0.42, rate: 1.45, delay: 0.03 });
  }

  // ---------- named SFX (100% real CC0 recordings) ----------

  click() {
    this._lastClickAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
    this._playFoley('switch_click', { vol: 0.3, rate: 1.4, dur: 0.09 });
  }

  uiClick(primary = false) {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (this.muted) return;
    if (now - (this._lastClickAt || -9999) < 38) return;
    if (now - (this._lastUiAt || -9999) < 34) return;
    this._lastUiAt = now;
    if (primary) {
      this._playFoley('chip_clink', { vol: 0.32, rate: 1.25, dur: 0.14 });
      this._playFoley('mag_click', { vol: 0.2, rate: 1.35, delay: 0.01, dur: 0.09 });
    } else {
      this._playFoley('switch_click', { vol: 0.26, rate: 1.5, dur: 0.07 });
    }
  }

  chip(t = 0, count = 3) {
    for (let k = 0; k < count; k++) {
      this._playFoley('chip_clink', { vol: 0.5, rate: 0.95 + k * 0.11 + Math.random() * 0.08, delay: t + k * 0.026, allowStack: true });
    }
  }

  chipCascade() {
    for (let k = 0; k < 5; k++) this._playFoley('chip_clink', { vol: 0.42, rate: 0.92 + k * 0.07, delay: 0.045 * k, allowStack: true });
  }

  cardFlip() {
    this._playFoley(Math.random() < 0.5 ? 'card_flip1' : 'card_flip2', { vol: 0.62, rate: 0.96 + Math.random() * 0.1 });
  }

  cardDeal() {
    this._playFoley('card_cut', { vol: 0.6 });
  }

  cardShuffle() {
    this._playFoley('card_shuffle', { vol: 0.7 });
  }

  cardShuffleBridge() {
    this._playFoley('card_shuffle_bridge', { vol: 0.7 });
  }

  diceShake(dur = 0.42) {
    const n = 3;
    for (let k = 0; k < n; k++) this._playFoley('mech_rattle', { vol: 0.36, rate: 1.05 + k * 0.08, delay: (k / n) * dur, allowStack: true, dur: 0.14 });
  }

  cupSlam() { this._playFoley('slam', { vol: 0.78 }); }
  thump() { this._playFoley('slam', { vol: 0.72, rate: 0.85 }); }
  heartbeat() { this._playFoley('heartbeat_slow', { vol: 0.95 }); }
  liarStab() { this._playFoley('metal_hit', { vol: 0.7, rate: 0.7 }); }
  diePop() { this._playFoley('metal_tick', { vol: 0.4, rate: 1.3 }); }
  matchPing() { this._playFoley('phone_beep', { vol: 0.55, rate: 1.22 }); }

  shellClick() {
    this._playFoley('shot_cock', { vol: 0.52, rate: 1.16 });
    this._playFoley('metal_tick', { vol: 0.42, rate: 1.2 });
  }

  dryFire() {
    this._playFoley('shot_cock', { vol: 0.85, rate: 1.22 });
    this._playFoley('metal_hit', { vol: 0.5, rate: 1.5, delay: 0.01 });
  }

  shellInsert(first = false) { this._playFoley(first ? 'shell_insert_1' : 'shell_insert_more', { vol: 0.62 }); }
  shellChamber() { this._playFoley('shell_chamber', { vol: 0.64 }); }
  shellRack() {
    this._playFoley('shell_rack', { vol: 0.78 });
    this._playFoley('shot_cock', { vol: 0.42, delay: 0.12 });
  }
  shellReload() { this._playFoley('shell_reload', { vol: 0.62 }); }
  shellDrop() { this._playFoley('shell_drop', { vol: 0.5, rate: 0.9 + Math.random() * 0.2 }); }

  boom(sawed = false) {
    if (this._bgmGain) this.duckBgm(0.18, 0.9);
    this._playFoley('shell_rack', { vol: 0.34, delay: 0.34, rate: 1.05 });
    if (this.muted) return;
    const loaded = this._foley.get('gunfire');
    const playReal = (buf) => {
      if (!buf || this.muted) return;
      const ctx = this.ensure();
      if (!ctx) return;
      try {
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.playbackRate.value = sawed ? 0.86 : 1;
        const comp = ctx.createDynamicsCompressor ? ctx.createDynamicsCompressor() : null;
        const g = ctx.createGain();
        g.gain.value = sawed ? 1.3 : 1.0;
        src.connect(g);
        if (comp) {
          comp.threshold.value = -10; comp.knee.value = 18; comp.ratio.value = 5; comp.attack.value = 0.002; comp.release.value = 0.18;
          g.connect(comp); comp.connect(this.master);
        } else {
          g.connect(this.master);
        }
        src.start();
      } catch (_) {}
    };
    if (loaded) playReal(loaded);
    else this._loadFoley('gunfire').then(playReal);
  }

  // ---------- v2.9 CC0 money / chip settlement SFX (#34796 / #34842) — real recordings only ----------
  purchaseSfx() {
    this._playFoley('snd_purchase', { vol: 0.95 });
  }
  coinDrop(delay = 0) {
    const n = String(1 + randIntN(12)).padStart(2, '0');
    this._playFoley('coin_' + n, { vol: 0.9, rate: 0.94 + Math.random() * 0.14, delay });
  }
  coinCascade(count = 4, delay = 0) {
    for (let k = 0; k < count; k++) {
      const n = String(1 + randIntN(12)).padStart(2, '0');
      this._playFoley('coin_' + n, { vol: 0.85, rate: 0.92 + Math.random() * 0.18, delay: delay + k * 0.075, allowStack: true });
    }
  }
  chipLay() {
    const n = 1 + randIntN(3);
    this._playFoley('chip_lay_' + n, { vol: 0.95 });
  }
  chipsStack() {
    const n = 1 + randIntN(4);
    this._playFoley('chips_stack_' + n, { vol: 0.95 });
  }
  chipsCollide() {
    const n = 1 + randIntN(4);
    this._playFoley('chips_collide_' + n, { vol: 0.9, rate: 0.95 + Math.random() * 0.1 });
  }
  chipsHandle() {
    const n = 1 + randIntN(6);
    this._playFoley('chips_handle_' + n, { vol: 0.9 });
  }
  // big winner payout — chips handled & stacked across the felt + coin cascade + purchase chime
  payoutBig() {
    this.chipsHandle();
    this._playFoley('chips_stack_' + (1 + randIntN(4)), { vol: 0.95, delay: 0.16 });
    this.coinCascade(5, 0.26);
    this._playFoley('snd_purchase', { vol: 0.9, delay: 0.42 });
  }
  // spectator prediction HIT — casino chip lay/stack + coin rain + register chime (#34842)
  spectatorWin() {
    this.chipLay();
    this._playFoley('chips_collide_' + (1 + randIntN(4)), { vol: 0.95, delay: 0.08 });
    this._playFoley('chips_stack_' + (1 + randIntN(4)), { vol: 0.95, delay: 0.2 });
    this.coinCascade(5, 0.3);
    this._playFoley('snd_purchase', { vol: 0.95, delay: 0.52 });
  }
  // daily mission reward claim — coin shower + register
  missionReward() {
    this.chipsHandle();
    this.coinCascade(4, 0.14);
    this._playFoley('snd_purchase', { vol: 0.95, delay: 0.32 });
  }

  win() {
    [1.0, 1.12, 1.26, 1.4, 1.6].forEach((r, i) => this._playFoley('chip_clink', { vol: 0.48, rate: r * 1.15, delay: 0.085 * i, allowStack: true }));
    this.chipCascade();
    this.chipLay();
    this._playFoley('chips_stack_' + (1 + randIntN(4)), { vol: 0.7, delay: 0.2 });
  }

  cashout() {
    this.chipLay();
    this._playFoley('chips_collide_' + (1 + randIntN(4)), { vol: 0.8, delay: 0.07 });
    this._playFoley('snd_purchase', { vol: 0.85, delay: 0.14 });
    this.coinDrop(0.3);
  }

  lose() {
    this._playFoley('slam', { vol: 0.7, rate: 0.8 });
    this._playFoley('heartbeat_slow', { vol: 0.8, delay: 0.25 });
  }

  saw() {
    this._playFoley('saw_cut', { vol: 0.85 });
    this._playFoley('saw', { vol: 0.62, delay: 0.05 });
    this._playFoley('tool_scrape', { vol: 0.42, delay: 0.22, rate: 1.15 });
  }

  cuff() {
    this._playFoley('cuffs_lock', { vol: 0.88 });
    this._playFoley(Math.random() < 0.5 ? 'cuffs' : 'cuffs_2', { vol: 0.62, delay: 0.04 });
  }

  beer() {
    this._playFoley('can_open', { vol: 0.88 });
    this._playFoley('can_fizz', { vol: 0.58, delay: 0.12 });
    this._playFoley('can_gulp', { vol: 0.58, delay: 0.34 });
  }

  peek() {
    this._playFoley('mag_click', { vol: 0.78 });
    this._playFoley('lens', { vol: 0.58, delay: 0.05 });
  }

  // v2.7 #33180: heal charge trimmed (~0.7 s) + softened — short crisp pulse, no ear-piercing tail
  medkit() {
    this._playFoley('heal_charge', { vol: 0.62 });
    this._playFoley('medkit', { vol: 0.4, delay: 0.06 });
  }
  healCharge() {
    this._playFoley('heal_charge', { vol: 0.62 });
  }
  healPowerup() { this._playFoley('heal_powerup', { vol: 0.6 }); }
  healRecharge() { this._playFoley('heal_recharge', { vol: 0.55 }); }
  // v2.7 #33800 BANK ATM — reuse existing CC0 mechanical recordings
  bankKey() { this._playFoley('mech_click1', { vol: 0.55, rate: 1.08 }); }
  bankClunk() { this._playFoley(Math.random() < 0.5 ? 'mech_clunk1' : 'mech_clunk2', { vol: 0.62 }); }
  bankBeep() { this._playFoley('phone_beep', { vol: 0.44, rate: 1.1, dur: 0.1 }); }
  defibPowerdown() { this._playFoley('defib_powerdown', { vol: 0.85 }); }

  phone() {
    this._playFoley('phone_beep', { vol: 0.95 });
    this._playFoley('phone', { vol: 0.55, delay: 0.06 });
    this._playFoley('phone_beep', { vol: 0.6, delay: 0.33, rate: 1.26, dur: 0.12 });
  }
  invert() {
    this._playFoley('switch_click', { vol: 0.92 });
    this._playFoley('invert', { vol: 0.58, delay: 0.03 });
  }
  steal() {
    this._playFoley('chip_clink', { vol: 0.62 });
    this._playFoley('steal', { vol: 0.66, delay: 0.04 });
  }
  heartbeatSfx(kind = 'slow') {
    this._playFoley(kind === 'fast' ? 'heartbeat_fast' : 'heartbeat_slow', { vol: 1.0 });
  }
  zapSfx() {
    this._playFoley('zap', { vol: 1.0 });
    this._playFoley('defib_spark', { vol: 0.85, delay: 0.01 });
    this._playFoley('metal_hit', { vol: 0.4, delay: 0.02, rate: 1.3 });
  }
  tool() {
    this._playFoley('tool_scrape', { vol: 0.5 });
    this._playFoley('lock', { vol: 0.48, delay: 0.04 });
  }

  elevator(dir = 'up') {
    if (this.muted) return;
    this._playFoley('tool_scrape', { vol: 0.42, rate: dir === 'up' ? 1.05 : 0.84 });
    this._playFoley('metal_tick', { vol: 0.46, delay: 0.05, rate: 0.86 });
    this._playFoley('shell_rack', { vol: 0.34, delay: 0.12, rate: dir === 'up' ? 0.8 : 0.7 });
    this._playFoley('slam', { vol: 0.36, delay: dir === 'up' ? 0.44 : 0.5, rate: 1.08 });
  }

  // v3.1 #35797: supply crate slow wooden slide from the darkness (scrape) + soft settle (thump) at arrival
  crateSlide(dur = 1.25) {
    if (this.muted) return;
    const d = Math.max(0.3, Math.min(2.0, Number(dur) || 1.25));
    this._playFoley('tool_scrape', { vol: 0.5, rate: 0.82, dur: Math.min(1.15, d) });
    this._playFoley('metal_tick', { vol: 0.26, delay: 0.06, rate: 0.78 });
    this._playFoley('slam', { vol: 0.5, delay: Math.max(0.2, d - 0.04), rate: 1.18 });
    this._playFoley('metal_hit', { vol: 0.3, delay: Math.max(0.22, d - 0.01), rate: 1.35 });
  }
  crateOpen() {
    if (this.muted) return;
    this._playFoley('lock_open', { vol: 0.45, rate: 1.08 });
    this._playFoley('case_latch', { vol: 0.5, delay: 0.05 });
  }

  crash() {
    if (this.muted) return;
    this._playFoley('slam', { vol: 0.78, rate: 0.8 });
    this._playFoley('metal_hit', { vol: 0.62, delay: 0.04, rate: 0.68 });
    this._playFoley('shell_drop', { vol: 0.5, delay: 0.16, rate: 0.9 });
  }

  rackLid() {
    if (this.muted) return;
    this._playFoley('tool_scrape', { vol: 0.34, rate: 0.95, dur: 0.32 });
    this._playFoley('slam', { vol: 0.42, delay: 0.24, rate: 1.24 });
    this._playFoley('metal_tick', { vol: 0.36, delay: 0.25, rate: 1.1 });
  }

  // v2.5: money briefcase — real lock/latch CC0 recordings (#32245)
  briefcase() {
    if (this.muted) return;
    this._playFoley('lock_jiggle', { vol: 0.55 });
    this._playFoley('lock_unlock', { vol: 0.7, delay: 0.25 });
    this._playFoley('case_latch', { vol: 0.95, delay: 0.72 });
    this._playFoley('lock_open', { vol: 0.7, delay: 0.86 });
  }
  caseUnlock() {
    this._playFoley('lock_jiggle', { vol: 0.6 });
    this._playFoley('lock_unlock', { vol: 0.78, delay: 0.22 });
  }
  caseOpen() {
    this._playFoley('case_latch', { vol: 1.0 });
    this._playFoley('lock_open', { vol: 0.78, delay: 0.1 });
  }

  // v2.5 roulette (#31840 CC0): real roulette spin bed + ratchet ticks
  rouletteSpin(dur = 3.4) {
    this._playFoley('roulette_spin', { vol: 0.82, dur });
  }
  mechTick(rate = 1) {
    this._playFoley('mech_tick1', { vol: 0.55, rate, minGap: 22 });
  }
  mechClunk() {
    this._playFoley(Math.random() < 0.5 ? 'mech_clunk1' : 'mech_clunk2', { vol: 0.6 });
  }
  mechClick() {
    this._playFoley('mech_click1', { vol: 0.6 });
  }
  mechRattle() {
    this._playFoley('mech_rattle', { vol: 0.5 });
  }

  spin() {
    this._playFoley('roulette_spin', { vol: 0.6, dur: 1.0 });
    for (let k = 0; k < 10; k++) {
      const p = k / 10;
      const t = 1.05 * (1 - Math.pow(1 - p, 1.6));
      this._playFoley('mech_tick1', { vol: 0.3 * (1 - p * 0.6), rate: 0.9 + p * 0.5, delay: t, allowStack: true });
    }
  }

  tick() { this._playFoley('metal_tick', { vol: 0.42, rate: 1.1 }); }

  skip() {
    this._playFoley('cuffs_lock', { vol: 0.55, rate: 1.2 });
    this._playFoley('lock', { vol: 0.42, delay: 0.08 });
  }

  // v2.8 — multiplayer Jammer (LED beep · CC0 recordings), Remote (click+beep), Expired Medicine (good/bad)
  jammer() {
    this._playFoley('mech_click1', { vol: 0.62 });
    this._playFoley('phone_beep', { vol: 0.5, delay: 0.05, dur: 0.12 });
    this._playFoley('mech_tick1', { vol: 0.42, delay: 0.15, rate: 1.25 });
  }
  remote() {
    this._playFoley('switch_click', { vol: 0.88 });
    this._playFoley('phone_beep', { vol: 0.55, delay: 0.06, dur: 0.1 });
  }
  // v2.9.1 #35149: supply-crate item touchdown — light CC0 mechanical landing at low level (-10~-12 dB)
  itemLand(i = 0) {
    const names = ['mech_clunk1', 'mech_clunk2', 'mech_click1'];
    const nm = names[Math.abs(Number(i) || 0) % names.length];
    this._playFoley(nm, { vol: 0.27, rate: 0.94 + Math.random() * 0.14, minGap: 35 });
  }
  pillGood() {
    this._playFoley('heal_charge', { vol: 0.62 });
    this._playFoley('medkit', { vol: 0.42, delay: 0.05 });
  }
  pillBad() {
    this._playFoley('zap', { vol: 0.72, rate: 0.82 });
    this._playFoley('metal_hit', { vol: 0.4, delay: 0.02, rate: 1.2 });
  }

  // v3.4 DAILY JACKPOT 777 — CC0 mechanical lever / reel / bell / coin recordings (zero oscillators)
  jackpotLever() {
    this._playFoley('jp_lever', { vol: 0.95, rate: 0.92 });
    this._playFoley('jp_rattle', { vol: 0.5, rate: 1.05, delay: 0.08 });
  }
  jackpotSpinStart() {
    if (this.muted) return;
    const ctx = this.ensure();
    if (!ctx) return;
    this.jackpotSpinStop(0.03);
    const start = (buf) => {
      if (!buf || this.muted) return;
      try {
        const src = ctx.createBufferSource();
        src.buffer = buf; src.loop = true; src.playbackRate.value = 1.3;
        const g = ctx.createGain(); g.gain.value = 0.42;
        src.connect(g); g.connect(this.master); src.start();
        this._jpLoop = { src, g };
      } catch (_) {}
    };
    if (this._foley.has('jp_spin')) start(this._foley.get('jp_spin'));
    else this._loadFoley('jp_spin').then(start);
  }
  jackpotSpinStop(fade = 0.12) {
    const L = this._jpLoop;
    this._jpLoop = null;
    if (!L) return;
    try {
      const ctx = this.ctx;
      const now = ctx.currentTime;
      L.g.gain.cancelScheduledValues(now);
      L.g.gain.setValueAtTime(L.g.gain.value, now);
      L.g.gain.linearRampToValueAtTime(0.0001, now + Math.max(0.02, fade));
      L.src.stop(now + Math.max(0.03, fade) + 0.02);
    } catch (_) {}
  }
  jackpotStop(i = 0) {
    this._playFoley('jp_stop' + ((i % 3) + 1), { vol: 0.95, rate: 0.94 + i * 0.04, minGap: 30 });
    this._playFoley('jp_lever', { vol: 0.42, rate: 1.25, minGap: 30, delay: 0.02 });
  }
  jackpotTick() {
    this._playFoley('jp_tick', { vol: 0.8, rate: 1.12, minGap: 50 });
  }
  jackpotSuspense() {
    this._playFoley('jp_mech', { vol: 0.55, rate: 0.85, minGap: 400 });
  }
  jackpotLose() { this._playFoley('jp_lose', { vol: 0.8, rate: 0.82 }); }
  jackpotTicket() {
    this._playFoley('jp_ticket', { vol: 0.9 });
  }
  // v3.4.5 (#38692/#38790): the old silver-bell chimes (jp_bell1/2/3) + coin cascade are retired from the win cue —
  // the user-supplied slot jackpot track (jackpotUserSound) now carries the win fanfare, synced to reel 3 landing.
  // The method stays as the single win hook (level is kept for callers / future variants).
  jackpotWin(level = 1) {
    this._jpWinLevel = level;
  }
  // v3.4.5 (#38790): user-supplied Slot Machine Jackpot track — 5.25 s, burst peak at 3.90 s.
  // Starts with the lever pull; the reels are timed so reel 3 lands on the 3.90 s burst. Single source only:
  // any previous run is faded out first, and jackpotUserStop() fades + stops immediately on re-spin / screen exit.
  jackpotUserSound(o = {}) {
    if (this.muted) return null;
    const ctx = this.ensure();
    if (!ctx) return null;
    this.jackpotUserStop(0.05); // never stack two runs
    const tok = (this._jpUserTok = (this._jpUserTok || 0) + 1);
    const start = (buf) => {
      if (!buf || this.muted || tok !== this._jpUserTok) return;
      try {
        const c = this.ctx;
        if (!c) return;
        const src = c.createBufferSource();
        src.buffer = buf;
        const g = c.createGain();
        const vol = Math.max(0, o.vol === undefined ? 0.62 : o.vol);
        const t = c.currentTime + Math.max(0, o.delay || 0);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(vol, t + 0.015);
        src.connect(g); g.connect(this.master);
        src.start(t, Math.max(0, o.offset || 0));
        const rec = { src, g, vol, startedAt: t };
        this._jpUser = rec;
        src.onended = () => { try { g.disconnect(); } catch (_) {} if (this._jpUser === rec) this._jpUser = null; };
      } catch (_) {}
    };
    if (this._foley.has('slot_jackpot_user')) start(this._foley.get('slot_jackpot_user'));
    else this._loadFoley('slot_jackpot_user').then(start);
    return true;
  }
  jackpotUserStop(fade = 0.12) {
    this._jpUserTok = (this._jpUserTok || 0) + 1; // cancels a still-loading start too
    const U = this._jpUser;
    this._jpUser = null;
    if (!U) return;
    try {
      const ctx = this.ctx;
      if (!ctx) { try { U.src.stop(); } catch (_) {} return; }
      const now = ctx.currentTime;
      const f = Math.max(0.03, fade);
      try { U.g.gain.cancelScheduledValues(now); } catch (_) {}
      try { U.g.gain.setValueAtTime(Math.max(0.0001, U.g.gain.value), now); } catch (_) {}
      try { U.g.gain.linearRampToValueAtTime(0.0001, now + f); } catch (_) {}
      try { U.src.stop(now + f + 0.02); } catch (_) {}
    } catch (_) {}
  }
  jackpotUserActive() { return !!this._jpUser; }
  error() { this._playFoley('lock', { vol: 0.4, rate: 0.78 }); }
}

export const audio = new AudioEngine();
