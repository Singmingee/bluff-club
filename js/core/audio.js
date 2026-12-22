// BLUFF CLUB — Web Audio API synth SFX engine (no sample files, zero dependencies)

class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this._unlocked = false;
  }

  setMuted(m) {
    this.muted = !!m;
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
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch (_) {
      return null;
    }
  }

  unlock() {
    this._unlocked = true;
    this.ensure();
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
    this.noiseHit({ filter: 'bandpass', freq: 3200, q: 4, dur: 0.03, vol: 0.42 });
    this.tone({ freq: 920, toFreq: 320, type: 'square', dur: 0.035, vol: 0.08 });
    this.tone({ freq: 190, toFreq: 130, type: 'sine', dur: 0.05, vol: 0.08 });
  }

  boom() {
    this.noiseHit({ filter: 'lowpass', freq: 2600, toFreq: 120, dur: 0.55, vol: 0.82 });
    this.noiseHit({ filter: 'bandpass', freq: 420, q: 0.6, dur: 0.32, vol: 0.36 });
    this.tone({ freq: 148, toFreq: 30, type: 'sine', dur: 0.62, vol: 0.78 });
    this.tone({ freq: 84, toFreq: 26, type: 'sawtooth', dur: 0.5, vol: 0.26 });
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
    this.noiseHit({ filter: 'bandpass', freq: 900, toFreq: 2600, q: 3, dur: 0.26, vol: 0.2 });
    this.noiseHit({ filter: 'bandpass', freq: 1800, toFreq: 600, q: 3, dur: 0.2, vol: 0.16, t: 0.16 });
  }

  cuff() {
    this.tone({ freq: 1400, type: 'square', dur: 0.03, vol: 0.1 });
    this.tone({ freq: 1650, type: 'square', dur: 0.03, vol: 0.1, t: 0.09 });
    this.noiseHit({ filter: 'highpass', freq: 3600, dur: 0.025, vol: 0.18, t: 0.05 });
  }

  beer() {
    this.noiseHit({ filter: 'highpass', freq: 3200, dur: 0.26, vol: 0.1 });
    this.tone({ freq: 250, toFreq: 88, type: 'sine', dur: 0.13, vol: 0.2 });
  }

  peek() {
    this.tone({ freq: 880, toFreq: 1320, type: 'sine', dur: 0.18, vol: 0.09 });
    this.tone({ freq: 1760, type: 'sine', dur: 0.14, vol: 0.06, t: 0.08 });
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
