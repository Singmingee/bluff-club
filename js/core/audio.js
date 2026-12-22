// BLUFF CLUB — Web Audio API synth SFX engine (no sample files, zero dependencies)

// CC0 foley pack (assets/sfx/*.mp3) layered on top of the Web Audio synth engine.
const SFX_BASE = new URL('../../assets/sfx/', import.meta.url).href;
const FOLEY_FILES = [
  'amb_freezer', 'bgm_home', 'bgm_ingame', 'shell_insert_1', 'shell_insert_more', 'shell_chamber', 'shell_rack', 'shell_reload',
  'shot_cock', 'gunfire', 'can_open', 'can_fizz', 'can_gulp', 'cuffs', 'cuffs_2', 'saw', 'lens',
  'medkit', 'phone', 'invert', 'steal', 'shell_drop', 'lock', 'tool_scrape', 'metal_hit', 'slam',
  'heartbeat_slow', 'heartbeat_fast', 'phone_beep', 'mag_click', 'cuffs_lock', 'saw_cut', 'charge_fizz',
  'switch_click', 'chip_clink', 'zap', 'metal_tick',
];

class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this._unlocked = false;
    this._foley = new Map();
    this._loading = new Map();
    this._preloadStarted = false;
    this._ambNode = null;
    this._ambGain = null;
    this._ambWanted = false;
    this._ambPending = false;
    this._ambLevel = 0.07; // v2.0.1: trimmed from 0.16 — subtle basement hum under the music bed
    this._bgmNode = null;
    this._bgmGain = null;
    this._bgmAudioEl = null;
    this._bgmAudioPool = {};
    this._bgmWanted = false;
    this._bgmKind = null;
    this._bgmActiveKind = null;
    this._bgmToken = 0;
    this._bgmPendingStart = false;
    // v2.0.1: real audible BGM gains (was 0.11 / 0.085 — ~10 dB quieter than the wind ambience on iPad speaker)
    this._bgmLevels = { home: 0.55, ingame: 0.72 };
    this._bgmLevel = 0.55;
    this._bgmDuckTimer = null;
    this._cutTimer = null;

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
      if (b) this._startBgmBuffer(k, b, 0.6);
    }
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
      if (b) this._startBgmBuffer(k, b, 0.35);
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
        if (name === 'bgm_home' || name === 'bgm_ingame') {
          const k = name === 'bgm_ingame' ? 'ingame' : 'home';
          if (this._bgmKind === k && this._bgmWanted && !this._bgmNode && !this._bgmAudioEl) {
            this._startBgmBuffer(k, audioBuf, 0.6);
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
    // Decode a couple at a time so mobile Safari stays happy.
    const queue = FOLEY_FILES.slice();
    const next = () => {
      const n = queue.shift();
      if (!n) return;
      this._loadFoley(n).then(() => setTimeout(next, 35));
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
        g.gain.value = Math.max(0, o.vol === undefined ? 0.5 : o.vol);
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
    return kind === 'ingame' ? 'bgm_ingame' : 'bgm_home';
  }

  _switchBgm(kind, fade = 0.85) {
    if (!kind) return this.fadeOutBgm(fade);
    const k = kind === 'ingame' ? 'ingame' : 'home';
    const alreadyActive = this._bgmActiveKind === k && (this._bgmNode || this._bgmAudioEl);
    this._bgmKind = k;
    this._bgmWanted = true;
    if (this.muted) return;
    const ctx = this.ensure();
    if (!ctx) return;
    if (alreadyActive) {
      // already running: keep its level healthy and nudge playback (iOS may pause elements on tab switches)
      this._bgmLevel = this._bgmLevels[k] || 0.55;
      try {
        if (this._bgmGain) this._bgmGain.gain.value = this.muted ? 0 : this._bgmLevel;
        if (this._bgmAudioEl) this._bgmAudioEl.volume = Math.min(1, this._bgmLevel * 1.15);
      } catch (_) {}
      this._kickBgmPlayback();
      return;
    }
    const oldNode = this._bgmNode;
    const oldGain = this._bgmGain;
    const oldEl = this._bgmAudioEl;
    this._bgmNode = null;
    this._bgmGain = null;
    this._bgmAudioEl = null;
    this._bgmActiveKind = null;
    if (oldNode && oldGain) {
      try {
        const t = ctx.currentTime;
        oldGain.gain.cancelScheduledValues(t);
        oldGain.gain.setValueAtTime(oldGain.gain.value, t);
        oldGain.gain.linearRampToValueAtTime(0.0001, t + fade);
      } catch (_) {}
      setTimeout(() => {
        try {
          oldNode.stop();
        } catch (_) {}
        try {
          oldGain.disconnect();
        } catch (_) {}
      }, fade * 1000 + 90);
    }
    if (oldEl) {
      try {
        oldEl.pause();
      } catch (_) {}
    }
    const token = ++this._bgmToken;
    const file = this._bgmFile(k);
    // Cached buffer → start synchronously (inside the user gesture whenever possible — required on iPadOS Safari)
    const cached = this._foley.get(file);
    if (cached) {
      this._startBgmBuffer(k, cached, fade);
      return;
    }
    this._loadFoley(file).then((buf) => {
      if (this._bgmKind !== k || this._bgmToken !== token || this.muted) return;
      if (!buf) {
        // decodeAudioData failed on this browser (long mp3 on older Safari) → native <audio> fallback
        this._startBgmElement(k);
        return;
      }
      this._startBgmBuffer(k, buf, fade);
    });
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
      this._bgmLevel = level;
      this._bgmAudioEl = null;
    } catch (_) {}
  }

  _startBgmElement(k) {
    if (this.muted || this._bgmKind !== k || this._bgmAudioEl) return;
    try {
      let el = this._bgmAudioPool[k];
      if (!el) {
        el = new Audio(`${SFX_BASE}${this._bgmFile(k)}.mp3`);
        el.loop = true;
        el.preload = 'auto';
        el.setAttribute('playsinline', '');
        this._bgmAudioPool[k] = el;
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

  stopBgm() {
    this._bgmKind = null;
    this._bgmWanted = false;
    this._bgmPendingStart = false;
    this._bgmToken += 1;
    if (this._bgmDuckTimer) clearTimeout(this._bgmDuckTimer);
    this._bgmDuckTimer = null;
    try {
      if (this._bgmNode) this._bgmNode.stop();
      if (this._bgmGain) this._bgmGain.disconnect();
      if (this._bgmAudioEl) this._bgmAudioEl.pause();
    } catch (_) {}
    this._bgmNode = null;
    this._bgmGain = null;
    this._bgmAudioEl = null;
    this._bgmActiveKind = null;
  }

  fadeOutBgm(dur = 0.75) {
    this._bgmKind = null;
    this._bgmWanted = false;
    this._bgmPendingStart = false;
    this._bgmToken += 1;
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

  // Crisp retro CRT beep for round-up HP bar sequence (rising pitch per pip).
  retroBeep(i = 0) {
    if (this.muted) return;
    const ctx = this.ensure();
    if (!ctx) return;
    try {
      const t = ctx.currentTime;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'square';
      o.frequency.setValueAtTime(520 + (i || 0) * 110, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.11, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
      o.connect(g);
      g.connect(this.master);
      o.start(t);
      o.stop(t + 0.15);
    } catch (_) {}
  }

  // Crisp retro CRT beep for round-up HP bar sequence (rising pitch per pip).
  retroBeep(i = 0) {
    if (this.muted) return;
    const ctx = this.ensure();
    if (!ctx) return;
    try {
      const t = ctx.currentTime;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'square';
      o.frequency.setValueAtTime(520 + (i || 0) * 110, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.11, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
      o.connect(g);
      g.connect(this.master);
      o.start(t);
      o.stop(t + 0.15);
    } catch (_) {}
  }

  // LIVE-hit blackout: cut BGM + basement hum to near-total silence, then swell back in as vision returns.
  cutForHit(hold = 1.0) {
    if (this.muted) return;
    const ctx = this.ctx;
    if (!ctx) return;
    const g = this._bgmGain;
    const ag = this._ambGain;
    try {
      const t = ctx.currentTime;
      if (g) {
        g.gain.cancelScheduledValues(t);
        g.gain.setValueAtTime(g.gain.value, t);
        g.gain.linearRampToValueAtTime(0.0001, t + 0.035);
      }
      if (ag) {
        ag.gain.cancelScheduledValues(t);
        ag.gain.setValueAtTime(ag.gain.value, t);
        ag.gain.linearRampToValueAtTime(0.0001, t + 0.06);
      }
      // eerie muffled thump under the blackout
      const o = ctx.createOscillator();
      const og = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(58, t);
      o.frequency.exponentialRampToValueAtTime(34, t + 0.42);
      og.gain.setValueAtTime(0.0001, t);
      og.gain.exponentialRampToValueAtTime(0.22, t + 0.03);
      og.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
      o.connect(og);
      og.connect(this.master);
      o.start(t);
      o.stop(t + 0.6);
    } catch (_) {}
    if (this._cutTimer) clearTimeout(this._cutTimer);
    this._cutTimer = setTimeout(() => {
      this._cutTimer = null;
      if (this.muted || !this.ctx) return;
      const t = this.ctx.currentTime;
      if (this._bgmGain) {
        try {
          this._bgmGain.gain.cancelScheduledValues(t);
          this._bgmGain.gain.setValueAtTime(0.0001, t);
          this._bgmGain.gain.linearRampToValueAtTime(this._bgmLevel || this._bgmLevels[this._bgmKind] || 0.55, t + 0.7);
        } catch (_) {}
      }
      if (this._ambGain && this._ambWanted) {
        try {
          this._ambGain.gain.cancelScheduledValues(t);
          this._ambGain.gain.setValueAtTime(0.0001, t);
          this._ambGain.gain.linearRampToValueAtTime(this._ambLevel, t + 0.55);
        } catch (_) {}
      }
    }, hold * 1000);
  }

  // Gently duck the active BGM under a gunshot, then ease back to the soft bed level.
  // levelFrac: fraction of the active BGM level to dip to (0.35 = 35% of normal).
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
      g.gain.linearRampToValueAtTime(back, t + backIn);
      if (this._bgmDuckTimer) clearTimeout(this._bgmDuckTimer);
      this._bgmDuckTimer = setTimeout(() => {
        this._bgmDuckTimer = null;
      }, backIn * 1000 + 120);
    } catch (_) {}
  }

  _noise(dur) {
    const ctx = this.ctx;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  _env(gainNode, t0, attack, vol, dur) {
    const g = gainNode.gain;
    g.setValueAtTime(0.0001, t0);
    g.exponentialRampToValueAtTime(Math.max(0.0003, vol), t0 + Math.max(0.002, attack));
    g.exponentialRampToValueAtTime(0.0001, t0 + dur);
  }

  tone(o = {}) {
    const ctx = this.ensure();
    if (!ctx) return;
    try {
      const t0 = ctx.currentTime + (o.t || 0);
      const dur = o.dur || 0.15;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = o.type || 'sine';
      osc.frequency.setValueAtTime(Math.max(1, o.freq || 440), t0);
      if (o.toFreq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(1, o.toFreq), t0 + dur);
      }
      this._env(g, t0, o.attack === undefined ? 0.005 : o.attack, o.vol === undefined ? 0.25 : o.vol, dur);
      osc.connect(g);
      g.connect(this.master);
      osc.start(t0);
      osc.stop(t0 + dur + 0.05);
    } catch (_) {}
  }

  noiseHit(o = {}) {
    const ctx = this.ensure();
    if (!ctx) return;
    try {
      const t0 = ctx.currentTime + (o.t || 0);
      const dur = o.dur || 0.1;
      const src = ctx.createBufferSource();
      src.buffer = this._noise(dur + 0.02);
      const f = ctx.createBiquadFilter();
      f.type = o.filter || 'highpass';
      f.frequency.setValueAtTime(Math.max(20, o.freq || 1200), t0);
      if (o.toFreq) {
        f.frequency.exponentialRampToValueAtTime(Math.max(20, o.toFreq), t0 + dur);
      }
      f.Q.value = o.q === undefined ? 0.8 : o.q;
      const g = ctx.createGain();
      this._env(g, t0, o.attack === undefined ? 0.003 : o.attack, o.vol === undefined ? 0.2 : o.vol, dur);
      src.connect(f);
      f.connect(g);
      g.connect(this.master);
      src.start(t0);
      src.stop(t0 + dur + 0.04);
    } catch (_) {}
  }

  // ---------- named SFX ----------

  click() {
    this._lastClickAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
    this.tone({ freq: 540, toFreq: 360, type: 'triangle', dur: 0.055, vol: 0.07 });
  }

  // Global delegated VIP button click: subtle tick; brighter chime for primary CTA buttons.
  uiClick(primary = false) {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (this.muted) return;
    // An element's own handler already played a click SFX for this tap → don't double-fire.
    if (now - (this._lastClickAt || -9999) < 38) return;
    if (now - (this._lastUiAt || -9999) < 34) return;
    this._lastUiAt = now;
    if (primary) {
      this.tone({ freq: 1240, toFreq: 1400, type: 'triangle', dur: 0.05, vol: 0.05 });
      this.tone({ freq: 1860, type: 'sine', dur: 0.075, vol: 0.045, t: 0.032 });
      this.noiseHit({ filter: 'highpass', freq: 4200, dur: 0.02, vol: 0.035 });
    } else {
      this.tone({ freq: 1500, toFreq: 1080, type: 'triangle', dur: 0.032, vol: 0.036 });
      this.noiseHit({ filter: 'highpass', freq: 3400, dur: 0.018, vol: 0.04 });
    }
  }

  chip(t = 0, count = 3) {
    for (let k = 0; k < count; k++) {
      const f = 1900 + Math.random() * 1100 + k * 180;
      this.tone({ freq: f, type: 'triangle', dur: 0.06, vol: 0.11, t: t + k * 0.026 });
      this.tone({ freq: f * 1.48, type: 'sine', dur: 0.045, vol: 0.06, t: t + k * 0.026 + 0.008 });
    }
    this.noiseHit({ filter: 'highpass', freq: 5200, dur: 0.045, vol: 0.08, t });
  }

  chipCascade() {
    for (let k = 0; k < 7; k++) this.chip(0.045 * k, 2);
  }

  cardFlip() {
    this.noiseHit({ filter: 'bandpass', freq: 1500, toFreq: 3600, q: 1.4, dur: 0.13, vol: 0.16 });
    this.tone({ freq: 240, toFreq: 90, type: 'square', dur: 0.05, vol: 0.04, t: 0.04 });
  }

  cardDeal() {
    this.noiseHit({ filter: 'bandpass', freq: 2600, toFreq: 900, q: 1.2, dur: 0.09, vol: 0.12 });
  }

  diceShake(dur = 0.42) {
    const n = 6;
    for (let k = 0; k < n; k++) {
      const t = (k / n) * dur;
      this.noiseHit({ filter: 'bandpass', freq: 2000 + Math.random() * 900, q: 2.2, dur: 0.035, vol: 0.12, t });
      this.noiseHit({ filter: 'bandpass', freq: 1300 + Math.random() * 600, q: 2, dur: 0.03, vol: 0.08, t: t + 0.03 });
    }
  }

  cupSlam() {
    this.tone({ freq: 160, toFreq: 54, type: 'sine', dur: 0.22, vol: 0.5 });
    this.noiseHit({ filter: 'lowpass', freq: 600, toFreq: 200, dur: 0.12, vol: 0.26 });
    this.noiseHit({ filter: 'highpass', freq: 3000, dur: 0.025, vol: 0.12 });
  }

  thump() {
    this.tone({ freq: 98, toFreq: 42, type: 'sine', dur: 0.3, vol: 0.42 });
    this.tone({ freq: 62, toFreq: 36, type: 'sine', dur: 0.4, vol: 0.2, t: 0.08 });
  }

  heartbeat() {
    this.thump();
    this.tone({ freq: 86, toFreq: 40, type: 'sine', dur: 0.24, vol: 0.3, t: 0.22 });
  }

  liarStab() {
    this.tone({ freq: 220, toFreq: 52, type: 'sawtooth', dur: 0.5, vol: 0.22 });
    this.tone({ freq: 116, toFreq: 40, type: 'square', dur: 0.46, vol: 0.12, t: 0.02 });
    this.noiseHit({ filter: 'lowpass', freq: 2800, toFreq: 180, dur: 0.42, vol: 0.3 });
  }

  diePop() {
    this.tone({ freq: 660 + Math.random() * 240, toFreq: 940, type: 'triangle', dur: 0.05, vol: 0.08 });
  }

  matchPing() {
    this.tone({ freq: 1080, type: 'sine', dur: 0.12, vol: 0.12 });
    this.tone({ freq: 1620, type: 'sine', dur: 0.14, vol: 0.09, t: 0.05 });
  }

  shellClick() {
    this._playFoley('shot_cock', { vol: 0.42, rate: 1.16 });
    this.noiseHit({ filter: 'bandpass', freq: 3200, q: 4, dur: 0.03, vol: 0.42 });
    this.tone({ freq: 920, toFreq: 320, type: 'square', dur: 0.035, vol: 0.08 });
    this.tone({ freq: 190, toFreq: 130, type: 'sine', dur: 0.05, vol: 0.08 });
  }

  // Crisp metallic empty-chamber click for BLANK shots.
  dryFire() {
    this._playFoley('shot_cock', { vol: 0.72, rate: 1.22 });
    this._playFoley('metal_hit', { vol: 0.38, rate: 1.5 });
    this.tone({ freq: 760, toFreq: 260, type: 'square', dur: 0.035, vol: 0.1 });
    this.tone({ freq: 150, toFreq: 95, type: 'sine', dur: 0.06, vol: 0.09 });
  }

  shellInsert(first = false) {
    this._playFoley(first ? 'shell_insert_1' : 'shell_insert_more', { vol: 0.62 });
  }
  shellChamber() {
    this._playFoley('shell_chamber', { vol: 0.64 });
  }
  shellRack() {
    this._playFoley('shell_rack', { vol: 0.78 });
    this._playFoley('shot_cock', { vol: 0.42, delay: 0.12 });
  }
  shellReload() {
    this._playFoley('shell_reload', { vol: 0.62 });
  }
  shellDrop() {
    this._playFoley('shell_drop', { vol: 0.5, rate: 0.9 + Math.random() * 0.2 });
  }

  boom(sawed = false) {
    // v2.1 audio polish: play the raw CC0 gunfire.mp3 at full crisp volume with NO synthetic
    // oscillator/noise layer on top. The WebAudio synth blast is ONLY an emergency fallback when
    // the MP3 buffer failed to load/decode.
    if (this._bgmGain) this.duckBgm(0.3, sawed ? 1.15 : 0.85);
    const synthFallback = () => {
      this.noiseHit({ filter: 'lowpass', freq: 2600, toFreq: 120, dur: 0.55, vol: 0.72 });
      this.noiseHit({ filter: 'bandpass', freq: 420, q: 0.6, dur: 0.32, vol: 0.36 });
      this.tone({ freq: 148, toFreq: 30, type: 'sine', dur: 0.62, vol: 0.72 });
      this.tone({ freq: 84, toFreq: 26, type: 'sawtooth', dur: 0.5, vol: sawed ? 0.55 : 0.26 });
      if (sawed) {
        this.tone({ freq: 58, toFreq: 22, type: 'sine', dur: 0.85, vol: 0.65, t: 0.03 });
        this.noiseHit({ filter: 'lowpass', freq: 900, toFreq: 70, dur: 0.5, vol: 0.45, t: 0.04 });
      }
    };
    const playReal = (buf) => {
      if (!buf || this.muted) return false;
      const ctx = this.ensure();
      if (!ctx) return false;
      try {
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.playbackRate.value = sawed ? 0.86 : 1;
        const g = ctx.createGain();
        g.gain.value = sawed ? 1.0 : 0.92;
        src.connect(g);
        g.connect(this.master);
        src.start();
        return true;
      } catch (_) {
        return false;
      }
    };
    this._playFoley('shell_rack', { vol: 0.34, delay: 0.34, rate: 1.05 });
    if (this.muted) return;
    const loaded = this._foley.get('gunfire');
    if (loaded) {
      if (!playReal(loaded)) synthFallback();
      return;
    }
    this._loadFoley('gunfire').then((buf) => {
      if (!playReal(buf)) synthFallback();
    });
  }

  win() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((f, i) => {
      this.tone({ freq: f, type: 'triangle', dur: 0.3, vol: 0.19, t: i * 0.085 });
      this.tone({ freq: f * 2, type: 'sine', dur: 0.22, vol: 0.06, t: i * 0.085 });
    });
    this.noiseHit({ filter: 'highpass', freq: 6000, dur: 0.45, vol: 0.07, t: 0.1 });
    this.chipCascade();
  }

  cashout() {
    const notes = [659.25, 880, 1108.7, 1318.5, 1760];
    notes.forEach((f, i) => {
      this.tone({ freq: f, type: 'sine', dur: 0.2, vol: 0.17, t: i * 0.06 });
      this.tone({ freq: f * 1.5, type: 'triangle', dur: 0.12, vol: 0.05, t: i * 0.06 });
    });
    this.chipCascade();
  }

  lose() {
    this.tone({ freq: 330, toFreq: 170, type: 'sawtooth', dur: 0.3, vol: 0.15 });
    this.tone({ freq: 246, toFreq: 108, type: 'sawtooth', dur: 0.42, vol: 0.15, t: 0.18 });
    this.noiseHit({ filter: 'lowpass', freq: 900, toFreq: 140, dur: 0.5, vol: 0.14, t: 0.1 });
  }

  saw() {
    this._playFoley('saw_cut', { vol: 0.74 });
    this._playFoley('saw', { vol: 0.55, delay: 0.05 });
    this.noiseHit({ filter: 'bandpass', freq: 900, toFreq: 2600, q: 3, dur: 0.26, vol: 0.2 });
    this.noiseHit({ filter: 'bandpass', freq: 1800, toFreq: 600, q: 3, dur: 0.2, vol: 0.16, t: 0.16 });
  }

  cuff() {
    this._playFoley('cuffs_lock', { vol: 0.78 });
    this._playFoley(Math.random() < 0.5 ? 'cuffs' : 'cuffs_2', { vol: 0.56, delay: 0.04 });
    this.tone({ freq: 1400, type: 'square', dur: 0.03, vol: 0.1 });
    this.tone({ freq: 1650, type: 'square', dur: 0.03, vol: 0.1, t: 0.09 });
    this.noiseHit({ filter: 'highpass', freq: 3600, dur: 0.025, vol: 0.18, t: 0.05 });
  }

  beer() {
    // 음료 캔: crisp open pop + fizz + gulp.
    this._playFoley('can_open', { vol: 0.78 });
    this._playFoley('can_fizz', { vol: 0.5, delay: 0.12 });
    this._playFoley('can_gulp', { vol: 0.5, delay: 0.34 });
    this.noiseHit({ filter: 'highpass', freq: 3200, dur: 0.26, vol: 0.1 });
    this.tone({ freq: 250, toFreq: 88, type: 'sine', dur: 0.13, vol: 0.2 });
  }

  peek() {
    // 돋보기: crisp metallic casing click + lens shimmer
    this._playFoley('mag_click', { vol: 0.66 });
    this._playFoley('lens', { vol: 0.5, delay: 0.05 });
    this.tone({ freq: 880, toFreq: 1320, type: 'sine', dur: 0.18, vol: 0.09 });
    this.tone({ freq: 1760, type: 'sine', dur: 0.14, vol: 0.06, t: 0.08 });
  }

  medkit() {
    // 충전팩: electric fizz + medkit foley + recovery beep
    this._playFoley('charge_fizz', { vol: 0.7 });
    this._playFoley('medkit', { vol: 0.56, delay: 0.08 });
    this.matchPing();
  }
  phone() {
    this._playFoley('phone_beep', { vol: 0.9 });
    this._playFoley('phone', { vol: 0.5, delay: 0.06 });
    this.tone({ freq: 1180, type: 'square', dur: 0.05, vol: 0.04, t: 0.2 });
    this.tone({ freq: 1480, type: 'square', dur: 0.05, vol: 0.04, t: 0.33 });
  }
  invert() {
    this._playFoley('switch_click', { vol: 0.85 });
    this._playFoley('invert', { vol: 0.5, delay: 0.03 });
    this.tone({ freq: 420, toFreq: 880, type: 'triangle', dur: 0.16, vol: 0.08 });
  }
  steal() {
    this._playFoley('chip_clink', { vol: 0.52 });
    this._playFoley('steal', { vol: 0.56, delay: 0.04 });
    this.tone({ freq: 1320, toFreq: 760, type: 'triangle', dur: 0.12, vol: 0.06 });
  }
  // v2.1 defibrillator revive: slow → fast heartbeat + sharp electric zap
  heartbeatSfx(kind = 'slow') {
    this._playFoley(kind === 'fast' ? 'heartbeat_fast' : 'heartbeat_slow', { vol: 0.95 });
  }
  zapSfx() {
    this._playFoley('zap', { vol: 0.95 });
    this.noiseHit({ filter: 'highpass', freq: 2600, dur: 0.14, vol: 0.3 });
    this.tone({ freq: 90, toFreq: 40, type: 'sawtooth', dur: 0.3, vol: 0.4 });
  }
  tool() {
    this._playFoley('tool_scrape', { vol: 0.42 });
    this._playFoley('lock', { vol: 0.42, delay: 0.04 });
  }

  spin() {
    this.noiseHit({ filter: 'bandpass', freq: 500, toFreq: 2400, q: 1.2, dur: 0.9, vol: 0.1 });
    const n = 16;
    for (let k = 0; k < n; k++) {
      const p = k / n;
      const t = 1.05 * (1 - Math.pow(1 - p, 1.6));
      this.noiseHit({ filter: 'bandpass', freq: 2600 + Math.random() * 500, q: 4, dur: 0.02, vol: 0.13 * (1 - p * 0.7), t });
      this.tone({ freq: 1500 + Math.random() * 300, type: 'square', dur: 0.015, vol: 0.035, t });
    }
  }

  tick() {
    this.tone({ freq: 1240, type: 'square', dur: 0.018, vol: 0.05 });
  }

  skip() {
    this.tone({ freq: 700, toFreq: 300, type: 'triangle', dur: 0.14, vol: 0.12 });
    this.tone({ freq: 420, toFreq: 200, type: 'triangle', dur: 0.18, vol: 0.1, t: 0.1 });
  }

  error() {
    this.tone({ freq: 180, toFreq: 120, type: 'square', dur: 0.14, vol: 0.09 });
    this.tone({ freq: 150, toFreq: 100, type: 'square', dur: 0.16, vol: 0.09, t: 0.1 });
  }
}

export const audio = new AudioEngine();
