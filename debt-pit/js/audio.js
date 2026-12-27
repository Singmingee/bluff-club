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
  jackpot: 'fanfare.mp3', fanfare: 'fanfare.mp3', combo: 'combo.mp3', rise: 'rise.mp3', lose: 'lose.mp3', fx: 'fx.mp3',
  coin: 'coin_hit.mp3', coinHit: 'coin_hit.mp3', coinGold: 'coin_gold.mp3', coinDrop: 'coin_drop.mp3', coinSplash: 'coin_splash.mp3', cashSack: 'cash_sack.mp3',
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
  // v2.3.2 (#41439): 레버 묵직한 당김음 + 기어 — 레이어링용 (원래 MAP.lever 가 덮어써서 사라졌던 원본 레버 파일 복원)
  leverPull: 'lever_pull.mp3', leverPull2: 'lever_pull2.mp3',
};
for (let i = 1; i <= 12; i++) MAP[`coin${i}`] = `coin_${i}.mp3`;
// v2.2: 슬롯 SFX 슬롯명 교체 (tick/stop_*/lever_pull 조합 폐기)
MAP.stop1 = 'reel_stop.mp3'; MAP.stop2 = 'reel_stop2.mp3'; MAP.stop3 = 'reel_stop.mp3'; MAP.stopHeavy = 'reel_stop2.mp3';
MAP.spin = 'reel_tick.mp3'; MAP.lever = 'lever_clack.mp3'; MAP.lever2 = 'lever_clack2.mp3';

const BASE = './assets/sfx/';
const BGM_BASE = './assets/bgm/';
const BGM_FILES = { home: 'home_bgm.mp3', ingame: 'ingame_bgm.mp3', escape: 'escape_bgm.mp3' };
// v2.3.2 (#41393/#41405): BGM 하향 금지 — MP3 원본 3곡을 ffmpeg 로 재정규화(mean ≈ −14 dB · max −3.0 dB)
//   home −14.3 / ingame −14.5 / escape −14.2 dB 로 균등해져 GainNode 1.0 기준 세 씬 모두 또렷하게 들린다.
//   HTMLAudio 폴백도 volume 1.0 이라 같은 음량. WebAudio 경로는 master → DynamicsCompressor → destination 으로 클리핑 방지.
const BGM_VOL = { home: 1.0, ingame: 1.0, escape: 1.0 };
// v2.3.2 (#41382/#41393): SFX 전체 타격감 배율 — 재정규화된 CC0 파일 위에 배율을 얹고 1.0 상한으로 클리핑 방지
const SFX_MASTER = 1.35;
const XFADE_LOOP = 3.5;   // seconds before end where the next pass overlaps
const XFADE_SCENE = 1.5;  // scene transition crossfade

class AudioBus {
  constructor() {
    this.muted = false;
    this.pools = new Map();        // HTMLAudio 폴백 풀 (Web Audio 사용 불가/디코드 실패 시만)
    this.loops = new Map();
    this.unlocked = false;
    // v2.4.1 (#41756): SFX 도 Web Audio(AudioBufferSourceNode→Gain→BGM master)로 재생.
    //   iOS Safari 는 하드웨어 무음 스위치에서 <audio> 엘리먼트를 음소거하지만 Web Audio(AudioContext)는 계속 재생한다.
    //   예전 SFX(HTMLAudio 풀)는 BGM(WebAudio)과 다른 경로라 '기계 소리만 안 들림' 현상이 났다.
    this.ctx = null; this.out = null; this._ownCtx = false;
    this.sfxBuffers = new Map();   // key → AudioBuffer
    this.sfxLoading = new Set();   // key (로딩/실패 포함 — 재시도 폭주 방지)
    this.sfxFailed = new Set();    // key → 디코드 실패
    this.activeSfx = 0;            // 현재 재생 중인 SFX 소스 수 (QA/누수 추적)
    this.sfxPlays = 0; this.sfxHtmlPlays = 0;
    // v3.0.0: 스팀 인디급 사운드 디자인 — 밀실 Room Reverb 센드 + 레이어링 + 미세 랜덤화
    this.send = null; this.conv = null; this.wet = null; this._reverbTried = false;
    this.layeredCount = 0; this.lastLayer = null;
    try { this.muted = localStorage.getItem(LS.muted) === '1'; } catch (_) {}
  }

  setMuted(m) {
    this.muted = !!m;
    try { localStorage.setItem(LS.muted, this.muted ? '1' : '0'); } catch (_) {}
    if (this.muted) this.stopAllLoops();
  }

  // ── Web Audio 경로 (BGM 컨텍스트 공유 · master → compressor → destination) ──
  _ensureCtx() {
    if (this.ctx && this.out) return this.ctx;
    try {
      let ctx = null;
      if (typeof bgm !== 'undefined' && bgm && bgm._ensureCtx) ctx = bgm._ensureCtx();
      if (ctx && bgm.master && !this._ownCtx) { this.ctx = ctx; this.out = bgm.master; }
      else {
        if (!ctx) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null; ctx = new AC(); this._ownCtx = true; }
        this.ctx = ctx;
        this.bus = this.bus || ctx.createGain();
        this.bus.gain.value = 1;
        try { (bgm && bgm.comp) ? this.bus.connect(bgm.comp) : this.bus.connect(ctx.destination); } catch (_) {}
        this.out = this.bus;
      }
      if (ctx.state === 'suspended' || ctx.state === 'interrupted') { const p = ctx.resume(); if (p && p.catch) p.catch(() => {}); }
      this._buildReverb();
    } catch (_) { this.ctx = null; this.out = null; }
    return this.ctx;
  }
  // 가벼운 밀실 Room Reverb — 0.26s 지수 감쇠 노이즈 임펄스(합성 오실레이터 0건) → Convolver → wet 14% 센드
  _buildReverb() {
    if (this._reverbTried) return; this._reverbTried = true;
    try {
      const ctx = this.ctx; if (!ctx || !ctx.createConvolver) return;
      const len = Math.max(1, Math.floor(ctx.sampleRate * 0.26));
      const ir = ctx.createBuffer(2, len, ctx.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const d = ir.getChannelData(ch);
        let lp = 0;
        for (let i = 0; i < len; i++) { const t = i / len; const env = Math.pow(1 - t, 3.2) * (t < 0.004 ? t / 0.004 : 1); const n = (Math.random() * 2 - 1); lp = lp * 0.62 + n * 0.38; d[i] = lp * env * 0.72; }
      }
      const conv = ctx.createConvolver(); conv.buffer = ir;
      const send = ctx.createGain(); send.gain.value = 1;
      const wet = ctx.createGain(); wet.gain.value = 0.15;
      send.connect(conv); conv.connect(wet); wet.connect(this.out);
      this.send = send; this.conv = conv; this.wet = wet;
    } catch (_) { this.send = null; }
  }
  _state() { return this.ctx && this.out ? null : null;
  }
  _loadBuf(key) {
    if (this.sfxBuffers.has(key) || this.sfxLoading.has(key) || this.sfxFailed.has(key)) return;
    const file = MAP[key];
    if (!file) return;
    const ctx = this._ensureCtx();
    if (!ctx) { this.sfxFailed.add(key); return; }
    this.sfxLoading.add(key);
    (async () => {
      try {
        const res = await fetch(BASE + file);
        if (!res.ok) throw new Error('HTTP ' + res.status + ' ' + file);
        const ab = await res.arrayBuffer();
        const buf = await new Promise((resolve, reject) => {
          try {
            const p = ctx.decodeAudioData(ab, resolve, reject);
            if (p && p.then) p.then(resolve).catch(reject);
          } catch (e) { reject(e); }
        });
        if (!buf || !buf.duration) throw new Error('empty buffer ' + file);
        this.sfxBuffers.set(key, buf);
      } catch (_) {
        this.sfxFailed.add(key);
      } finally { this.sfxLoading.delete(key); }
    })();
  }
  _preloadAll() {
    // 첫 제스처 뒤 SFX 전체를 백그라운드로 디코드 (작은 mp3 60여 개 · 순차 2개씩)
    const keys = Object.keys(MAP);
    let i = 0; const run = async () => {
      while (i < keys.length) {
        const k = keys[i++];
        if (this.sfxBuffers.has(k) || this.sfxLoading.has(k) || this.sfxFailed.has(k)) continue;
        this._loadBuf(k);
        await new Promise((r) => setTimeout(r, 15));
      }
    };
    run(); run();
  }
  _playBuf(buf, rate, vol, delay) {
    const ctx = this.ctx; if (!ctx || !this.out) return null;
    try {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = Math.max(0.5, Math.min(2.5, rate));
      const g = ctx.createGain();
      g.gain.value = Math.max(0, Math.min(1.6, vol));
      src.connect(g); g.connect(this.out);
      const sendAmt = rate && typeof rate === 'object' ? 0 : (arguments.length > 5 ? 0 : 0);
      const snd = (typeof arguments[4] === 'number') ? arguments[4] : 0;
      if (snd > 0 && this.send) { try { const sg = ctx.createGain(); sg.gain.value = Math.max(0, Math.min(1, snd)); g.connect(sg); sg.connect(this.send); } catch (_) {} }
      const t0 = ctx.currentTime + (delay > 0 ? delay / 1000 : 0);
      src.onended = () => { this.activeSfx = Math.max(0, this.activeSfx - 1); try { src.disconnect(); } catch (_) {} try { g.disconnect(); } catch (_) {} };
      src.start(t0);
      this.activeSfx++; this.sfxPlays++;
      return src;
    } catch (_) { return null; }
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

  // iOS: 첫 제스처에서 만들어진 풀 엘리먼트를 play()→pause() 로 미리 해금 (폴백 전용)
  unlock() {
    this.unlocked = true;
    try { this._ensureCtx(); } catch (_) {}
    try { this._preloadAll(); } catch (_) {}
    for (const arr of this.pools.values()) {
      for (const a of arr) {
        if (a.__dpUnlocked) continue;
        a.__dpUnlocked = true;
        try {
          a.volume = 0;
          const p = a.play();
          const done = () => { try { a.pause(); a.currentTime = 0; a.volume = 0.62; } catch (_) {} };
          if (p && p.then) p.then(done).catch(() => { try { a.volume = 0.62; } catch (_) {} });
          else done();
        } catch (_) {}
      }
    }
  }

  play(key, opts = {}) {
    if (this.muted) return null;
    if (typeof document !== 'undefined' && document.hidden) return null;   // v2.3.2: 비활성 탭에서 SFX 발화 금지
    if (!MAP[key]) return null;
    const { rate = 1, vol = 0.62, delay = 0 } = opts;
    // v3.0.0: 반복 피로 제거 — 미세 피치(±3.5%)·볼륨(±5%) 랜덤화 (opts.noRand 로 고정 가능)
    const rndR = opts.noRand ? 1 : 1 + (Math.random() * 2 - 1) * 0.035;
    const rndV = opts.noRand ? 1 : 1 + (Math.random() * 2 - 1) * 0.05;
    const rateF = rate * rndR;
    // v2.3.2: SFX_MASTER 배율 적용 (vol * 1.35 · 상한 1.0 — 찢어짐 없이 시원하게)
    const outVol = Math.max(0, Math.min(1, vol * rndV * SFX_MASTER * (opts.boost != null ? opts.boost : 1)));
    // v2.3.2: 같은 키 35ms 이내 중복 발화(pointerdown+click 이중 트리거 등) 차단 — 단 연속 틱(55ms+ 간격)은 유지
    const nowMs = performance.now();
    this._lastAt = this._lastAt || {};
    if (!delay && this._lastAt[key] != null && nowMs - this._lastAt[key] < 35) return null;
    if (!delay) this._lastAt[key] = nowMs;
    // 1순위: Web Audio 버퍼 재생 (iOS 무음 스위치에서도 BGM 과 같은 경로로 재생)
    const buf = this.sfxBuffers.get(key);
    if (buf && this.ctx && this.out) {
      const src = this._playBuf(buf, rateF, outVol, delay, opts.send || 0);
      if (src) return src;
    }
    if (!this.sfxBuffers.has(key) && !this.sfxFailed.has(key)) this._loadBuf(key);   // 다음 재생부터 Web Audio
    // 2순위: HTMLAudio 폴백 (컨텍스트 없음/디코드 실패/버퍼 로딩 전)
    const arr = this._pool(key);
    if (!arr) return null;
    const a = arr.find((x) => x.paused || x.ended) || arr[0];
    try {
      a.currentTime = 0;
      a.playbackRate = Math.max(0.5, Math.min(2.5, rateF));
      a.volume = outVol;
      this.sfxHtmlPlays++;
      if (delay > 0) setTimeout(() => { try { if (this.muted || (typeof document !== 'undefined' && document.hidden)) return; const p = a.play(); if (p && p.catch) p.catch(() => {}); } catch (_) {} }, delay);
      else { const p = a.play(); if (p && p.catch) p.catch(() => {}); }
    } catch (_) {}
    return a;
  }

  // ── v3.0.0: 스팀 인디게임급 레이어링 — 기계음 + 저역 펀치 + 미세 금속 잔향 ──
  //   각 레시피: [{k, r, v, d, s(send 0..1), b(boost)}] · 모든 레이어는 CC0 실녹음 파일만 사용
  layered(name, p = {}) {
    if (this.muted) return null;
    this.layeredCount++; this.lastLayer = name;
    const L = (k, r, v, d = 0, s = 0.12, b) => this.play(k, { rate: r, vol: v, delay: d, send: s, boost: b });
    const low = (d = 0, v = 0.5) => this.play('impact', { rate: 0.62, vol: v, delay: d, send: 0.08 });
    switch (name) {
      case 'uiClick': // 무거운 기계식 스위치/릴레이 클릭 (싸구려 틱 금지)
        L('leverClack2', 0.82, 0.34, 0, 0.14); this.play('tick', { rate: 0.7, vol: 0.16, delay: 4, send: 0.06 }); low(2, 0.16); break;
      case 'uiBack':
        L('leverClack', 0.78, 0.3, 0, 0.14); this.play('tick', { rate: 0.62, vol: 0.14, delay: 4, send: 0.06 }); break;
      case 'leverPull': // 당김 → 홀드 → 스프링 복귀 3단
        L('leverPull', 0.94, 0.72, 0, 0.16); L('leverClack', 0.9, 0.68, 28, 0.16); L('mech', 0.9, 0.5, 70, 0.14); low(8, 0.5);
        L('leverClack2', 1.14, 0.42, 250, 0.14); this.play('metalRing', { rate: 0.86, vol: 0.2, delay: 300, send: 0.18 }); break;
      case 'leverRelease':
        L('leverClack2', 1.16, 0.5, 0, 0.16); L('leverClack', 1.24, 0.34, 18, 0.14); this.play('tick', { rate: 0.9, vol: 0.2, delay: 6, send: 0.08 }); break;
      case 'reelTick':
        L('reelTick', 0.96 + Math.random() * 0.08, 0.26, 0, 0.07); break;
      case 'reelStop': {
        const c = Math.max(1, Math.min(5, p.step || 1));
        const rate = 0.86 + c * 0.075;                      // 1→5 단계마다 피치·강도 상승
        this.play(c >= 4 ? 'reelStop2' : 'reelStop', { rate, vol: 0.5 + c * 0.07, send: 0.12 });
        this.play('tick', { rate: 1.0 + c * 0.08, vol: 0.28 + c * 0.03, delay: 6, send: 0.08 });
        low(4, 0.22 + c * 0.07);
        if (c >= 5) { this.play('stopHeavy', { rate: 0.86, vol: 0.85, delay: 2, send: 0.16 }); this.play('metalRing', { rate: 0.8, vol: 0.34, delay: 26, send: 0.2 }); }
        break; }
      case 'coinGain':
        this.coin(p.step || 0, { vol: 0.62, rate: p.rate || 1 }); L('coinDrop', 1.0 + Math.random() * 0.06, 0.3, 14, 0.1); break;
      case 'winSmall':
        L('ding1', 1.0, 0.6, 0, 0.14); this.coin(0, { vol: 0.5 }); L('chime', 1.0, 0.4, 30, 0.16); break;
      case 'winMedium':
        L('ding2', 1.0, 0.68, 0, 0.14); L('bell', 1.02, 0.62, 24, 0.18); L('chime', 1.04, 0.52, 12, 0.16); low(6, 0.3);
        this.cascade(p.step || 0, { count: 5, gap: 55, vol: 0.5 }); break;
      case 'winBig': // JACKPOT / 고배율 — 베젤 발광 + 히트스톱 + 코인 분수 + BGM 덕킹
        L('bell2', 1.04, 0.8, 0, 0.18); L('combo', 1.0, 0.7, 50, 0.16); low(10, 0.66); L('impact', 1.04, 0.5, 22, 0.1);
        L('chime', 1.1, 0.6, 36, 0.18); L('metalRing', 1.0, 0.42, 150, 0.22);
        L('coinSplash', 1.0, 0.66, 90, 0.14); L('coinSplash', 1.05, 0.5, 300, 0.14);
        this.cascade(0, { count: 10, gap: 50, vol: 0.58, rate: 1.0 }); this.play('fanfare', { rate: 0.94, vol: 0.78, delay: 40, send: 0.2 });
        try { bgm.duck(0.42, 380); } catch (_) {}
        break;
      case 'winMega': // T4 끝장난 잭팟 — 묵직한 저역 펀치 + 대형 코인 캐스케이드 + 벨 + BGM 순간 덕킹
        low(0, 0.9); L('fanfare', 1.0, 0.92, 30, 0.22); L('jackpot', 1.0, 0.8, 110, 0.22); L('impact', 0.9, 0.7, 12, 0.12);
        L('bell2', 1.08, 0.82, 80, 0.2); L('bell', 1.2, 0.7, 220, 0.2); L('combo', 1.04, 0.72, 180, 0.16);
        L('chime', 1.16, 0.64, 60, 0.2); L('metalRing', 1.02, 0.5, 180, 0.22);
        L('coinSplash', 1.0, 0.82, 100, 0.14); L('coinSplash', 1.04, 0.72, 250, 0.14); L('coinSplash', 1.08, 0.64, 400, 0.14);
        L('cashSack', 1.0, 0.8, 320, 0.16); this.cascade(0, { count: 18, gap: 46, vol: 0.62, rate: 1.0 });
        try { bgm.duck(0.62, 620); } catch (_) {}
        break;
      case 'curse666':
        this.play('alarm', { rate: 0.62, vol: 0.62, send: 0.18 }); this.play('buzz', { rate: 0.7, vol: 0.5, delay: 120, send: 0.14 }); low(0, 0.74);
        this.play('shutdown', { rate: 0.78, vol: 0.42, delay: 60, send: 0.16 }); break;
      case 'phonePickup': // 수화기 집기 — 딸깍 + 저역 + 삐
        L('leverClack2', 0.9, 0.54, 0, 0.14); low(0, 0.28); this.play('phoneBeep', { rate: 1.0, vol: 0.5, delay: 40, send: 0.12 }); break;
      case 'phoneHangup':
        L('slam', 0.9, 0.72, 0, 0.16); low(0, 0.4); L('metalRing', 0.84, 0.24, 40, 0.2); break;
      case 'phoneBell':
        L('phoneRing', 1.0, 0.5, 0, 0.14); break;
      case 'drawerOpen':
        L('drawerOpen', 1.0, 0.56, 0, 0.12); L('mech', 0.78, 0.22, 10, 0.12); break;
      case 'drawerClose':
        L('drawerClose', 1.0, 0.52, 0, 0.12); low(6, 0.2); break;
      case 'shopBuy': // 구매 — 계산대 벨 + 종이 + 금속
        L('purchase', 0.94, 0.8, 0, 0.14); L('cashSack', 0.96, 0.62, 24, 0.14); L('charmGet', 0.98, 0.6, 90, 0.16); L('coinGold', 1.0, 0.64, 150, 0.12); this.play('bell', { rate: 1.08, vol: 0.3, delay: 60, send: 0.2 }); break;
      case 'shopReroll': // 리롤 — 철컥 + 기계 + 돈 + 잔향
        L('leverClack2', 0.92, 0.7, 0, 0.16); L('mech', 0.86, 0.52, 60, 0.14); L('cashSack', 0.94, 0.56, 30, 0.14); low(20, 0.3); break;
      case 'atmDeposit': // 입금 — 캡 철컥 + 코인 쏟아짐 + 기계
        L('leverClack', 0.86, 0.6, 0, 0.14); L('coinSplash', 0.96, 0.58, 16, 0.14); L('mech', 0.8, 0.36, 50, 0.12); low(10, 0.24); break;
      case 'atmTray': // 트레이 배출
        L('drawerClose', 0.9, 0.5, 0, 0.12); L('coinGold', 0.94, 0.56, 40, 0.12); low(8, 0.22); break;
      default: break;
    }
    return name;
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
    if (typeof document !== 'undefined' && document.hidden) return;
    if (this.loops.has(key)) return;
    const file = MAP[key];
    if (!file) return;
    const vol = opts.vol != null ? opts.vol : 0.5;
    // Web Audio 루프 우선 (버퍼가 준비돼 있으면) — 없으면 버퍼 로드 + HTMLAudio 폴백
    const buf = this.sfxBuffers.get(key);
    if (buf && this.ctx && this.out) {
      try {
        const src = this.ctx.createBufferSource(); src.buffer = buf; src.loop = true;
        src.playbackRate.value = Math.max(0.5, Math.min(2.5, opts.rate || 1));
        const g = this.ctx.createGain(); g.gain.value = Math.max(0, Math.min(1.6, vol * SFX_MASTER));
        src.connect(g); g.connect(this.out);
        src.start();
        this.loops.set(key, { wa: true, src, gain: g });
        return;
      } catch (_) {}
    }
    if (!this.sfxBuffers.has(key) && !this.sfxFailed.has(key)) this._loadBuf(key);
    const a = this._mk(file);
    a.loop = true;
    a.volume = vol;
    this.loops.set(key, a);
    try { const p = a.play(); if (p && p.catch) p.catch(() => {}); } catch (_) {}
  }

  stopLoop(key) {
    const a = this.loops.get(key);
    if (!a) return;
    try {
      if (a.wa) { try { a.src.stop(); } catch (_) {} try { a.src.disconnect(); } catch (_) {} try { a.gain.disconnect(); } catch (_) {} }
      else { a.pause(); a.currentTime = 0; }
    } catch (_) {}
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
    this.activeSources = new Set();     // v2.3.2: 살아 있는 모든 AudioBufferSourceNode 단일 트래킹
    this._htmlUnlockDone = false;
  }

  _track(node, tag) {
    try { node.__dpTag = tag; } catch (_) {}
    this.activeSources.add(node);
    try { node.addEventListener('ended', () => { this.activeSources.delete(node); }); } catch (_) {}
    return node;
  }
  _stopNode(node) {
    if (!node) return;
    this.activeSources.delete(node);
    try { node.stop(); } catch (_) {}
    try { node.disconnect(); } catch (_) {}
  }
  activeCount() {
    let n = 0;
    for (const node of Array.from(this.activeSources)) {
      try { if (node.__dpStopped) { this.activeSources.delete(node); continue; } } catch (_) {}
      n++;
    }
    return n;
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
      // v2.3.2 (#41393): master → DynamicsCompressor → destination (BGM 클리핑 방지 · 단일 트랙 불변)
      this.comp = null;
      try {
        const c = this.ctx.createDynamicsCompressor();
        c.threshold.value = -8; c.knee.value = 6; c.ratio.value = 4;
        c.attack.value = 0.003; c.release.value = 0.25;
        this.master.connect(c); c.connect(this.ctx.destination);
        this.comp = c;
      } catch (_) { this.master.connect(this.ctx.destination); }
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
      this._stopNode(src.node);
      try { if (src.gain) src.gain.disconnect(); } catch (_) {}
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
      if (o.stopAt) { this._killScene(k); continue; }      // v2.3.2: 이미 페이드 중인 이전 씬은 즉시 정리 → 동시 활성 최대 2개(현재+직전 1개) 보장
      o.stopAt = now + XFADE_SCENE + 0.05;
      if (o.gain) {
        try {
          o.gain.gain.cancelScheduledValues(now);
          o.gain.gain.setValueAtTime(o.gain.gain.value, now);
          o.gain.gain.linearRampToValueAtTime(0, now + XFADE_SCENE);
        } catch (_) {}
      }
      // v2.3.2: _tick(setInterval) 이 메인스레드 과부하로 늦어져도 페이드 종료 시각에 확실히 정리 (setTimeout 백스톱)
      const myStop = o.stopAt, key = k;
      try { setTimeout(() => { const cur = this.scenes[key]; if (cur && cur.stopAt === myStop && this.scene !== key) this._killScene(key); }, (XFADE_SCENE + 0.12) * 1000); } catch (_) {}
    }
    // restart current scene — 기존 소스/타이머 전부 즉시 정리(동일 트랙 2중 재생 방지)
    for (const src of [s.srcA, s.srcB]) {
      if (!src) continue;
      this._stopNode(src.node);
      try { if (src.gain) src.gain.disconnect(); } catch (_) {}
    }
    s.srcA = null; s.srcB = null; s.looping = false;
    if (s.gain) { try { s.gain.disconnect(); } catch (_) {} }
    for (const [k, el] of Object.entries(this.html)) { if (k !== scene && el) { try { el.pause(); } catch (_) {} } }
    const buf = this.buffers[scene];
    const gain = ctx.createGain(); gain.gain.value = 0; gain.connect(this.master);
    const gA = ctx.createGain(); gA.gain.value = 1; gA.connect(gain);
    const src = this._track(ctx.createBufferSource(), scene + ':A'); src.buffer = buf; src.connect(gA);
    try { src.start(now, 0); } catch (e) { this._err(e); }
    try {
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(s.vol, now + XFADE_SCENE);
    } catch (_) { gain.gain.value = s.vol; }
    s.gain = gain; s.srcA = { node: src, gain: gA }; s.srcB = null;
    s.startAt = now; s.dur = buf.duration; s.looping = false; s.loopStart = 0; s.stopAt = 0; s.vol = BGM_VOL[scene] || 0.85;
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
    // 폴백 <audio> unlock — v2.3.2: 3곡을 한꺼번에 play() 하면 unlock 순간 3곡이 동시에 들려 '브금 겹침' →
    //   현재 씬의 폴백 엘리먼트 1개만 음소거(volume 0)로 unlock 하고 즉시 pause. WebAudio 경로면 필요 없음.
    try {
      const sc = this.scene;
      if (sc && !this._htmlUnlockDone && (this.mode === 'html' || this.load[sc] === 'err')) {
        this._htmlUnlockDone = true;
        let el = this.html[sc];
        if (!el) {
          el = new Audio(BGM_BASE + BGM_FILES[sc]);
          el.preload = 'auto'; el.loop = true;
          try { el.playsInline = true; el.setAttribute('playsinline', ''); } catch (_) {}
          el.volume = Math.min(1, BGM_VOL[sc] || 0.85);
          this.html[sc] = el;
        }
        const shouldPlay = this.mode === 'html' || this.load[sc] === 'err';
        if (!shouldPlay && !el.__dpUnlocked) {
          el.__dpUnlocked = true;
          const v0 = el.volume; el.volume = 0;
          const p = el.play();
          const done = () => { try { el.pause(); el.currentTime = 0; el.volume = v0; } catch (_) {} };
          if (p && p.then) p.then(done).catch(() => { try { el.volume = v0; } catch (_) {} });
          else done();
        }
      }
    } catch (e) { this._err(e); }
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
      // v2.3.2: 현재 씬이 아닌 씬은 페이드 종료 즉시 정리(최대 1개), stopAt 이 없는 잔여 씬도 즉시 페이드
      for (const [k, o] of Object.entries(this.scenes)) {
        if (k === this.scene) continue;
        if (!o.stopAt) {
          o.stopAt = now + XFADE_SCENE + 0.05;
          if (o.gain) { try { o.gain.gain.cancelScheduledValues(now); o.gain.gain.setValueAtTime(o.gain.gain.value, now); o.gain.gain.linearRampToValueAtTime(0, now + XFADE_SCENE); } catch (_) {} }
        }
        if (now >= o.stopAt) this._killScene(k);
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
          if (s.srcB) { this._stopNode(s.srcB.node); try { s.srcB.gain.disconnect(); } catch (_) {} s.srcB = null; }
          const gB = ctx.createGain(); gB.gain.value = 0; gB.connect(s.gain);
          const src = this._track(ctx.createBufferSource(), this.scene + ':B'); src.buffer = this.buffers[this.scene]; src.connect(gB);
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
          this._stopNode(a.node);
          try { a.gain.disconnect(); } catch (_) {}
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

  // v3.0.0: 순간 덕킹 — 대당첨/전화 순간 BGM 을 부드럽게 눌렀다 복귀
  duck(amount = 0.45, holdMs = 320) {
    try {
      const sc = this.scene; const s = sc ? this.scenes[sc] : null; const ctx = this.ctx;
      if (!s || !s.gain || !ctx) return false;
      const base = (s.vol != null ? s.vol : (BGM_VOL[sc] || 1));
      const now = ctx.currentTime; const g = s.gain.gain;
      const target = Math.max(0, base * (1 - Math.max(0, Math.min(0.85, amount))));
      try { g.cancelScheduledValues(now); } catch (_) {}
      g.setValueAtTime(Math.max(0.0001, g.value), now);
      g.linearRampToValueAtTime(target, now + 0.045);
      g.setValueAtTime(target, now + Math.max(0.06, holdMs / 1000));
      g.linearRampToValueAtTime(base, now + Math.max(0.06, holdMs / 1000) + 0.55);
      this.duckAt = now;
      return true;
    } catch (_) { return false; }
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
  // QA 전용: 현재 씬을 끝나기 remain 초 전으로 이동시켜 루프 크로스페이드를 즉시 검증
  _qaSeekNearEnd(remain = 4.0) {
    const s = this.scene && this.scenes[this.scene];
    if (!s || !s.srcA || !this.ctx) return false;
    s.startAt = this.ctx.currentTime - (s.dur - remain);
    return true;
  }

  state() {
    const sc = this.scene;
    const s = sc ? this.scenes[sc] : null;
    const el = sc ? this.html[sc] : null;
    const mg = this.master ? this.master.gain.value : 1;
    const comp = this.comp ? { threshold: +this.comp.threshold.value.toFixed(1), ratio: +this.comp.ratio.value.toFixed(1), knee: +this.comp.knee.value.toFixed(1), reduction: +(this.comp.reduction || 0).toFixed(2) } : null;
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
      sources: Object.fromEntries(Object.entries(this.scenes).map(([k, o]) => [k, { a: !!(o.srcA && o.srcA.node), b: !!(o.srcB && o.srcB.node), stopAt: o.stopAt ? +o.stopAt.toFixed(2) : 0, gain: o.gain ? +o.gain.gain.value.toFixed(3) : 0, startAt: +(o.startAt || 0).toFixed(2), dur: +(o.dur || 0).toFixed(1), looping: !!o.looping }])),
      htmlPlaying: Object.fromEntries(Object.entries(this.html).map(([k, el]) => [k, !el.paused])),
      ctxNow: this.ctx ? +this.ctx.currentTime.toFixed(2) : 0,
      activeCount: this.activeCount(), sceneCount: Object.keys(this.scenes).length,
      comp, volTarget: Object.assign({}, BGM_VOL), sfxMaster: SFX_MASTER,
      volGain: +(s && s.vol != null ? s.vol : (BGM_VOL[sc] || 0)).toFixed(3),
    };
  }
}

export const audio = new AudioBus();
export const bgm = new BgmBus();

// 디버그 상태 노출 (QA · 실기기 진단용)
try {
  window.__dpDebug = Object.assign(window.__dpDebug || {}, {
    bgmState: () => bgm.state(),
    audioState: () => ({ muted: audio.muted, unlocked: audio.unlocked, loops: Array.from(audio.loops.keys()), pools: audio.pools.size, wa: !!audio.ctx, waState: audio.ctx ? audio.ctx.state : 'none', sfxReady: audio.sfxBuffers.size, sfxFailed: audio.sfxFailed.size, activeSfx: audio.activeSfx, sfxPlays: audio.sfxPlays, sfxHtmlPlays: audio.sfxHtmlPlays, reverb: !!(audio.conv && audio.wet), wet: audio.wet ? +audio.wet.gain.value.toFixed(3) : 0, layered: audio.layeredCount, lastLayer: audio.lastLayer }),
    bgmFiles: BGM_FILES, bgmVol: BGM_VOL, sfxMaster: SFX_MASTER,
  });
} catch (_) {}
