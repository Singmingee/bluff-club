// ─────────────────────────────────────────────────────────────────────────────
// DEBT PIT v2.2 — audio (real recorded CC0 sounds · createOscillator 0건)
//   v2.2 BGM 전면 개편 (iOS Safari 완전 대응):
//     · Web Audio API 1순위 — fetch → decodeAudioData → AudioBufferSourceNode + GainNode
//       (iOS Safari 는 HTMLAudioElement.volume 이 read-only 라 GainNode 로 페이드/크로스페이드)
//     · 첫 사용자 제스처에서 AudioContext.resume() + 모든 씬 버퍼 로드 + 폴백 <audio> unlock
//     · 같은 씬이라도 실제로 재생 중이 아니면(자동재생 차단) play(scene) 를 다시 시도 — 재시도 차단 버그 제거
//     · BGM_VOL 상향 (home 0.90 / ingame 0.85 / escape 0.95) — MP3 자체가 정규화돼 있어 이중 감쇠 금지
//     · HTMLAudio 단일 <audio loop playsinline> 폴백 (Web Audio 불가/디코드 실패 시)
//     · window.__dpDebug.bgmState() 로 실시간 상태 노출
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
  // v2.2 slot reels — 교체/튜닝분 (레버 · 릴 탁탁 · 정지 텅)
  reelTick: 'reel_tick.mp3', reelTick2: 'reel_tick2.mp3', reelStop: 'reel_stop.mp3', reelStop2: 'reel_stop2.mp3',
  leverClack: 'lever_clack.mp3', leverClack2: 'lever_clack2.mp3',
};
for (let i = 1; i <= 12; i++) MAP[`coin${i}`] = `coin_${i}.mp3`;
// v2.2: 슬롯 SFX 슬롯명 교체 (tick/stop_*/lever_pull 조합 폐기)
MAP.stop1 = 'reel_stop.mp3'; MAP.stop2 = 'reel_stop2.mp3'; MAP.stop3 = 'reel_stop.mp3'; MAP.stopHeavy = 'reel_stop2.mp3';
MAP.spin = 'reel_tick.mp3'; MAP.lever = 'lever_clack.mp3'; MAP.lever2 = 'lever_clack2.mp3';

const BASE = './assets/sfx/';
const BGM_BASE = './assets/bgm/';
const BGM_FILES = { home: 'home_bgm.mp3', ingame: 'ingame_bgm.mp3', escape: 'escape_bgm.mp3' };
// v2.2: MP3 자체가 정규화(home/escape −19.6 dB · ingame −24 LUFS)돼 있어 JS 이중 감쇠를 제거하고 상향
const BGM_VOL = { home: 0.90, ingame: 0.85, escape: 0.95 };
const XFADE_LOOP = 3.5;   // seconds before end where the next pass overlaps
const XFADE_SCENE = 1.5;  // scene transition crossfade

class AudioBus {
  constructor() {
    this.muted = false;
    this.pools = new Map();
    this.loops = new Map();
    this.unlocked = false;
    try { this.muted = localStorage.getItem(LS.muted) === '1'; } catch (_) {}
  }

  setMuted(m) {
    this.muted = !!m;
    try { localStorage.setItem(LS.muted, this.muted ? '1' : '0'); } catch (_) {}
    if (this.muted) this.stopAllLoops();
  }

  _mk(file) {
    const a = new Audio(BASE + file);
    a.preload = 'auto';
    try { a.playsInline = true; a.setAttribute('playsinline', ''); } catch (_) {}
    a.volume = 0.62;
    return a;
  }

  _pool(key) {
    let arr = this.pools.get(key);
    if (!arr) {
      const file = MAP[key];
      if (!file) return null;
      const n = key === 'tick' || key === 'reelTick' ? 5 : 3;
      arr = [];
      for (let i = 0; i < n; i++) arr.push(this._mk(file));
      this.pools.set(key, arr);
    }
    return arr;
  }

  // iOS: 첫 제스처에서 만들어진 풀 엘리먼트를 play()→pause() 로 미리 해금
  unlock() {
    this.unlocked = true;
    for (const arr of this.pools.values()) {
      for (const a of arr) {
        try {
          const p = a.play();
          if (p && p.then) p.then(() => { try { a.pause(); a.currentTime = 0; } catch (_) {} }).catch(() => {});
          else { try { a.pause(); a.currentTime = 0; } catch (_) {} }
        } catch (_) {}
      }
    }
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
      if (delay > 0) setTimeout(() => { try { const p = a.play(); if (p && p.catch) p.catch(() => {}); } catch (_) {} }, delay);
      else { const p = a.play(); if (p && p.catch) p.catch(() => {}); }
    } catch (_) {}
    return a;
  }

  coin(step = 0, opts = {}) {
    const n = ((step % 12) + 12) % 12 + 1;
    const rate = opts.rate != null ? opts.rate : 1 + Math.min(10, step) * 0.055;
    return this.play(`coin${n}`, { rate, vol: opts.vol != null ? opts.vol : 0.55, delay: opts.delay || 0 });
  }

  cascade(count = 8, opts = {}) {
    if (this.muted) return;
    const base = opts.base || 0, gap = opts.gap != null ? opts.gap : 55, vol = opts.vol != null ? opts.vol : 0.42, rate0 = opts.rate || 1.0;
    for (let i = 0; i < count; i++) this.coin(base + i, { vol, delay: i * gap, rate: rate0 + i * 0.02 });
  }

  loop(key, opts = {}) {
    if (this.muted) return;
    if (this.loops.has(key)) return;
    const file = MAP[key];
    if (!file) return;
    const a = this._mk(file);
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

  stopAllLoops() { for (const k of Array.from(this.loops.keys())) this.stopLoop(k); }
}

// ── BGM: Web Audio (AudioBufferSourceNode + GainNode) 우선 · HTMLAudio 폴백 ─────
class BgmBus {
  constructor() {
    this.scene = null;          // 'home' | 'ingame' | 'escape' | null
    this.muted = false;
    this.hidden = false;
    this.unlocked = false;
    this.ctx = null; this.master = null;
    this.mode = 'none';         // 'webaudio' | 'html' | 'none'
    this.buffers = {};          // scene → AudioBuffer
    this.load = {};             // scene → 'idle' | 'loading' | 'ok' | 'err'
    this.scenes = {};           // scene → { gain, srcA, srcB, startAt, dur, looping, loopStart, vol, stopAt }
    this.html = {};             // scene → HTMLAudioElement (폴백 / unlock 용)
    this.errors = [];
    this.timer = 0;
    this.attempts = 0;
    this.loopCount = 0;
  }

  _err(e) {
    try {
      const m = String((e && e.message) || e).slice(0, 180);
      this.errors.push(m + ' @' + Math.round(performance.now()));
      if (this.errors.length > 10) this.errors.shift();
      console.warn('[dp-bgm]', m);
    } catch (_) {}
  }

  _ensureCtx() {
    if (this.ctx) return this.ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 1;
      this.master.connect(this.ctx.destination);
      this.mode = 'webaudio';
    } catch (e) { this._err(e); this.ctx = null; }
    return this.ctx;
  }

  _loadBuffer(scene) {
    if (this.load[scene] === 'ok' || this.load[scene] === 'loading') return;
    const ctx = this._ensureCtx(); if (!ctx) return;
    this.load[scene] = 'loading';
    const url = BGM_BASE + BGM_FILES[scene];
    (async () => {
      try {
        const res = await fetch(url);
        if (!res.ok) throw new Error('HTTP ' + res.status + ' ' + url);
        const ab = await res.arrayBuffer();
        const buf = await new Promise((resolve, reject) => {
          try {
            const p = ctx.decodeAudioData(ab, resolve, reject);
            if (p && p.then) p.then(resolve).catch(reject);
          } catch (e) { reject(e); }
        });
        if (!buf || !buf.duration) throw new Error('empty buffer ' + url);
        this.buffers[scene] = buf; this.load[scene] = 'ok';
        if (this.scene === scene && !this.muted && !this.hidden) this._startScene(scene);
      } catch (e) {
        this.load[scene] = 'err'; this._err(e);
        if (this.scene === scene && !this.muted && !this.hidden) this._htmlPlay(scene);
      }
    })();
  }

  _isRunning(scene) {
    const s = this.scenes[scene];
    return !!(s && s.srcA && !s.stopAt);
  }

  _killScene(k) {
    const o = this.scenes[k];
    if (!o) return;
    for (const src of [o.srcA, o.srcB]) {
      if (!src) continue;
      try { src.node.stop(); } catch (_) {}
      try { src.node.disconnect(); src.gain.disconnect(); } catch (_) {}
    }
    if (o.gain) { try { o.gain.disconnect(); } catch (_) {} }
    delete this.scenes[k];
  }

  _startScene(scene) {
    const ctx = this.ctx;
    if (!ctx || !this.buffers[scene]) { this._htmlPlay(scene); return; }
    const now = ctx.currentTime;
    const s = this.scenes[scene] || (this.scenes[scene] = { vol: BGM_VOL[scene] || 0.85 });
    s.vol = BGM_VOL[scene] || 0.85;
    // fade out other scenes over XFADE_SCENE, then kill
    for (const [k, o] of Object.entries(this.scenes)) {
      if (k === scene) continue;
      o.stopAt = now + XFADE_SCENE + 0.05;
      if (o.gain) {
        try {
          o.gain.gain.cancelScheduledValues(now);
          o.gain.gain.setValueAtTime(o.gain.gain.value, now);
          o.gain.gain.linearRampToValueAtTime(0, now + XFADE_SCENE);
        } catch (_) {}
      }
    }
    // restart current scene
    for (const src of [s.srcA, s.srcB]) {
      if (!src) continue;
      try { src.node.stop(); src.node.disconnect(); src.gain.disconnect(); } catch (_) {}
    }
    if (s.gain) { try { s.gain.disconnect(); } catch (_) {} }
    const buf = this.buffers[scene];
    const gain = ctx.createGain(); gain.gain.value = 0; gain.connect(this.master);
    const gA = ctx.createGain(); gA.gain.value = 1; gA.connect(gain);
    const src = ctx.createBufferSource(); src.buffer = buf; src.connect(gA);
    try { src.start(now, 0); } catch (e) { this._err(e); }
    try {
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(s.vol, now + XFADE_SCENE);
    } catch (_) { gain.gain.value = s.vol; }
    s.gain = gain; s.srcA = { node: src, gain: gA }; s.srcB = null;
    s.startAt = now; s.dur = buf.duration; s.looping = false; s.loopStart = 0; s.stopAt = 0;
    if (this.html[scene]) { try { this.html[scene].pause(); } catch (_) {} }
    this.attempts++;
    this._startTimer();
  }

  _htmlPlay(scene) {
    try {
      let el = this.html[scene];
      if (!el) {
        el = new Audio(BGM_BASE + BGM_FILES[scene]);
        el.preload = 'auto'; el.loop = true;
        try { el.playsInline = true; el.setAttribute('playsinline', ''); } catch (_) {}
        el.volume = Math.min(1, BGM_VOL[scene] || 0.85);
        this.html[scene] = el;
      }
      for (const [k, o] of Object.entries(this.html)) { if (k !== scene && o) { try { o.pause(); } catch (_) {} } }
      if (el.paused) {
        try {
          const p = el.play();
          if (p && p.catch) p.catch((e) => this._err(e));
        } catch (e) { this._err(e); }
      }
      if (this.mode !== 'webaudio') this.mode = 'html';
    } catch (e) { this._err(e); }
  }

  // 첫 사용자 제스처에서 호출 (app.js) — AudioContext.resume + 전 씬 버퍼 로드 + <audio> unlock + 재시도
  unlock() {
    const first = !this.unlocked;
    this.unlocked = true;
    const ctx = this._ensureCtx();
    if (ctx) {
      try { if (ctx.state === 'suspended' || ctx.state === 'interrupted') { const p = ctx.resume(); if (p && p.catch) p.catch((e) => this._err(e)); } } catch (e) { this._err(e); }
      for (const sc of Object.keys(BGM_FILES)) this._loadBuffer(sc);
    }
    // 폴백 <audio> unlock (play → pause) — 무음 제스처 통과용
    for (const sc of Object.keys(BGM_FILES)) {
      try {
        let el = this.html[sc];
        if (!el) {
          el = new Audio(BGM_BASE + BGM_FILES[sc]);
          el.preload = 'auto'; el.loop = true;
          try { el.playsInline = true; el.setAttribute('playsinline', ''); } catch (_) {}
          el.volume = Math.min(1, BGM_VOL[sc] || 0.85);
          this.html[sc] = el;
        }
        const shouldPlay = (this.scene === sc) && (this.mode === 'html' || this.load[sc] === 'err');
        if (!shouldPlay && !el.__dpUnlocked) {
          el.__dpUnlocked = true;
          const p = el.play();
          if (p && p.then) p.then(() => { try { if (!(this.scene === sc && this.mode === 'html')) { el.pause(); el.currentTime = 0; } } catch (_) {} }).catch((e) => this._err(e));
        }
      } catch (e) { this._err(e); }
    }
    // 재생 중이 아니면 현재 씬 재시도 (같은 씬이라도 paused/무버퍼면 무조건 재시도)
    if (this.scene && !this.muted && !this.hidden) {
      const same = this._isRunning(this.scene) || (this.mode === 'html' && this.html[this.scene] && !this.html[this.scene].paused);
      if (!same) this.play(this.scene);
    }
    if (first) this._startTimer();
  }

  _tick() {
    if (!this.scene || this.muted || this.hidden) return;
    // Web Audio 경로
    if (this.mode === 'webaudio' && this.ctx) {
      const ctx = this.ctx, now = ctx.currentTime;
      for (const [k, o] of Object.entries(this.scenes)) {
        if (k !== this.scene && o.stopAt && now >= o.stopAt) this._killScene(k);
      }
      const s = this.scenes[this.scene];
      if (!s || !s.gain || !s.srcA) {
        if (this.load[this.scene] === 'ok' && this.unlocked) { this._startScene(this.scene); }
        else if (this.load[this.scene] === 'err') this._htmlPlay(this.scene);
        return;
      }
      const a = s.srcA, b = s.srcB;
      const remain = s.dur - (now - s.startAt);
      if (!s.looping && remain <= XFADE_LOOP && remain > 0.05) {
        try {
          const gB = ctx.createGain(); gB.gain.value = 0; gB.connect(s.gain);
          const src = ctx.createBufferSource(); src.buffer = this.buffers[this.scene]; src.connect(gB);
          src.start(now, 0);
          s.srcB = { node: src, gain: gB };
          s.looping = true; s.loopStart = now;
        } catch (e) { this._err(e); }
      }
      if (s.looping && s.srcB) {
        const k = Math.min(1, (now - s.loopStart) / XFADE_LOOP);
        try {
          a.gain.gain.setValueAtTime(Math.max(0, Math.cos(k * Math.PI / 2)), now);
          s.srcB.gain.gain.setValueAtTime(Math.min(1, Math.sin(k * Math.PI / 2)), now);
        } catch (_) {}
        if (k >= 1) {
          try { a.node.stop(); a.node.disconnect(); a.gain.disconnect(); } catch (_) {}
          s.srcA = s.srcB; s.srcB = null; s.looping = false;
          s.loopCount = (s.loopCount || 0) + 1; this.loopCount++;
          s.startAt = s.loopStart; s.dur = this.buffers[this.scene].duration;
          try { s.srcA.gain.gain.setValueAtTime(1, now); } catch (_) {}
        }
      }
      return;
    }
    // HTML 폴백 경로
    const el = this.html[this.scene];
    if (el && el.paused && this.unlocked) {
      try { const p = el.play(); if (p && p.catch) p.catch((e) => this._err(e)); } catch (e) { this._err(e); }
    }
  }

  // 같은 씬이라도 실제 재생 중이 아니면 재시도 (v2.1 라인 181 차단 버그 제거)
  play(scene) {
    if (!BGM_FILES[scene]) return;
    this.scene = scene;
    if (this.muted || this.hidden) { this._startTimer(); return; }
    const ctx = this._ensureCtx();
    if (ctx) {
      if (ctx.state === 'suspended' || ctx.state === 'interrupted') { try { const p = ctx.resume(); if (p && p.catch) p.catch((e) => this._err(e)); } catch (e) { this._err(e); } }
      if (this.load[scene] === 'ok') {
        if (this._isRunning(scene)) { this._startTimer(); return; }
        this._startScene(scene);
        return;
      }
      if (this.load[scene] === 'err') { this._htmlPlay(scene); this._startTimer(); return; }
      this._loadBuffer(scene);
      this._startTimer();
      return;
    }
    this._htmlPlay(scene);
    this._startTimer();
  }

  stop() {
    this.scene = null;
    for (const k of Object.keys(this.scenes)) this._killScene(k);
    for (const el of Object.values(this.html)) { try { el.pause(); el.currentTime = 0; } catch (_) {} }
  }

  setMuted(m) {
    this.muted = !!m;
    if (this.ctx && this.master) {
      try {
        const now = this.ctx.currentTime;
        this.master.gain.cancelScheduledValues(now);
        this.master.gain.setValueAtTime(this.master.gain.value, now);
        this.master.gain.linearRampToValueAtTime(this.muted ? 0 : 1, now + 0.15);
      } catch (_) { this.master.gain.value = this.muted ? 0 : 1; }
    }
    if (this.muted) {
      for (const el of Object.values(this.html)) { try { el.pause(); } catch (_) {} }
    } else if (this.scene && !this.hidden) {
      this.play(this.scene);
    }
  }

  setHidden(h) {
    this.hidden = !!h;
    if (this.hidden) {
      if (this.ctx) { try { this.ctx.suspend(); } catch (_) {} }
      for (const el of Object.values(this.html)) { try { el.pause(); } catch (_) {} }
    } else if (this.scene && !this.muted) {
      if (this.ctx) { try { const p = this.ctx.resume(); if (p && p.catch) p.catch(() => {}); } catch (_) {} }
      if (this.mode === 'webaudio' && this._isRunning(this.scene)) { /* ctx resumed */ }
      else this.play(this.scene);
      this._startTimer();
    }
  }

  _startTimer() { if (!this.timer) this.timer = setInterval(() => this._tick(), 120); }

  state() {
    const sc = this.scene;
    const s = sc ? this.scenes[sc] : null;
    const el = sc ? this.html[sc] : null;
    const mg = this.master ? this.master.gain.value : 1;
    const xa = s && s.srcA && s.srcA.gain ? s.srcA.gain.gain.value : 0;
    const xb = s && s.srcB && s.srcB.gain ? s.srcB.gain.gain.value : 0;
    return {
      scene: sc, muted: this.muted, hidden: this.hidden, unlocked: this.unlocked, mode: this.mode,
      ctx: this.ctx ? this.ctx.state : 'none', master: +mg.toFixed(3),
      load: Object.assign({ home: 'idle', ingame: 'idle', escape: 'idle' }, this.load),
      buffers: Object.fromEntries(Object.keys(BGM_FILES).map((k) => [k, this.buffers[k] ? +this.buffers[k].duration.toFixed(1) : 0])),
      playing: this.mode === 'webaudio' ? [!!(this._isRunning(sc) && this.ctx && this.ctx.state === 'running'), !!(s && s.srcB)] : [!!(el && !el.paused), false],
      volumes: this.mode === 'webaudio' ? [+((s && s.gain ? s.gain.gain.value : 0) * mg).toFixed(3), +(xb * mg).toFixed(3)] : [el ? +el.volume.toFixed(2) : 0, 0],
      xfade: this.mode === 'webaudio' ? [+xa.toFixed(3), +xb.toFixed(3)] : [0, 0],
      times: this.mode === 'webaudio' && s ? [+(Math.max(0, (this.ctx.currentTime - s.startAt)) % Math.max(1, s.dur)).toFixed(2), 0] : [el ? +el.currentTime.toFixed(2) : 0, 0],
      looping: !!(s && s.looping), loopCount: this.loopCount, attempts: this.attempts, errors: this.errors.slice(-4),
    };
  }
}

export const audio = new AudioBus();
export const bgm = new BgmBus();

// 디버그 상태 노출 (QA · 실기기 진단용)
try {
  window.__dpDebug = Object.assign(window.__dpDebug || {}, {
    bgmState: () => bgm.state(),
    audioState: () => ({ muted: audio.muted, unlocked: audio.unlocked, loops: Array.from(audio.loops.keys()), pools: audio.pools.size }),
    bgmFiles: BGM_FILES, bgmVol: BGM_VOL,
  });
} catch (_) {}
