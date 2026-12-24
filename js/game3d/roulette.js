// BLUFF CLUB v2.5 — 3D daily attendance roulette stage (roulette_wheel.glb, CC BY 4.0 Robilben)
// v2.5 fix (spin motion review · "룰렛 모션 너무 뚜둑 끊겨서 별로야"):
//   · ONE rAF loop drives the spin (previously spinTo() ran a second rAF loop that raced the render loop → 1-frame lag).
//   · Angle is integrated from real elapsed time (performance.now) with a continuous quintic ease-out velocity curve
//     plus a short 7 % inertial spin-up — no per-tick snapping, no dt-clamped stepping.
//   · The per-frame shadow-map depth pass (1024² PCF spotlight, 30k-tri wheel) is baked once (shadowMap.autoUpdate = false)
//     instead of being re-rendered every frame, DPR is capped at 1.5 (same rule as the main scene), and tick SFX are
//     throttled to segment crossings only.
import * as THREE from '../../assets/vendor/three.module.js';
import { GLTFLoader } from '../../assets/vendor/GLTFLoader.js';
import { secondaryDprCap } from './quality.js?v=3.2.4';

const ASSET_BASE = new URL('../../assets/3d/', import.meta.url).href;

// Continuous spin easing: velocity v(p) = smoothstep(p / 0.07) · 5(1−p)^4   (quintic ease-out + short spin-up)
// Pre-integrated to a monotonic 0→1 position table (1024 samples, linear interpolation → C1-smooth to the eye).
const SPIN_EASE_N = 1024;
const SPIN_EASE = (() => {
  const N = SPIN_EASE_N, u = 0.07;
  const raw = new Float64Array(N + 1);
  let acc = 0;
  for (let i = 1; i <= N; i++) {
    const p = (i - 0.5) / N;
    const t = Math.min(1, p / u);
    const ramp = t * t * (3 - 2 * t);
    const decay = 5 * Math.pow(1 - p, 4);
    acc += ramp * decay;
    raw[i] = acc;
  }
  const out = new Float32Array(N + 1);
  for (let i = 0; i <= N; i++) out[i] = raw[i] / acc;
  out[0] = 0; out[N] = 1;
  return out;
})();

export function spinEase(p) {
  if (p <= 0) return 0;
  if (p >= 1) return 1;
  const x = p * SPIN_EASE_N;
  const i = Math.floor(x);
  const f = x - i;
  return SPIN_EASE[i] + (SPIN_EASE[i + 1] - SPIN_EASE[i]) * f;
}

export class RouletteStage {
  constructor(container) {
    this.container = container;
    this.destroyed = false;
    this.ready = false;
    this.spinning = false;
    this.rotation = 0;
    this._spin = null;
    this._manual = false;
    this._raf = null;
    this._last = 0;
    this._bob = 0;
    // v2.6 #32973: reward markers riding inside the wheel pockets + winner pop-up reveal
    this.markers = null;
    this.revealAnim = null;
    this.segCount = 24;
    this._prizeTypes = null;
    this._init();
  }

  // Segment metadata (from ROULETTE_SEGMENTS) so each pocket capsule reads chips / skin / title
  setSegments(segments) {
    this._prizeTypes = (segments || []).map((s) => (s.type === 'chips' ? 'chips' : (s.title ? 'title' : 'skin')));
    this.segCount = (segments && segments.length) || 24;
    if (this.wheel) this._buildRewardMarkers();
  }

  // v2.6 #32973: 24 reward capsules (pearls) seated in the wheel's pocket ring — children of the wheel so they
  // spin WITH it, stop under the pointer and the winning one pops up out of its pocket.
  _buildRewardMarkers() {
    if (!this.wheel) return;
    try {
      if (this.markers && this.markers.parent) this.markers.parent.remove(this.markers);
      const V = THREE.Vector3;
      const v = new V();
      let rMin = Infinity, rMax = 0, yMin = Infinity, yMax = -Infinity;
      this.wheel.updateMatrixWorld(true);
      this.wheel.traverse((o) => {
        if (!o.isMesh || !o.geometry) return;
        const ms = Array.isArray(o.material) ? o.material : [o.material];
        const nm = ms.map((m) => (m && m.name) || '').join(' ');
        if (!/Felder/i.test(nm)) return; // red / black / green pocket meshes
        const pos = o.geometry.attributes.position;
        for (let i = 0; i < pos.count; i += 3) {
          v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
          const r = Math.hypot(v.x, v.z);
          if (r > 0.02) { rMin = Math.min(rMin, r); rMax = Math.max(rMax, r); }
          yMin = Math.min(yMin, v.y); yMax = Math.max(yMax, v.y);
        }
      });
      if (!isFinite(rMin) || rMax <= 0) { rMin = 0.2; rMax = 0.62; yMin = 0.04; yMax = 0.1; }
      // sit the capsules in the middle of the pocket band, a touch above the pocket floor
      const ringR = rMin + (rMax - rMin) * 0.56;
      const ringY = yMax + 0.028;
      const n = this.segCount || 24;
      const segAng = (Math.PI * 2) / n;
      const geo = new THREE.SphereGeometry(0.034, 16, 12);
      const matDef = {
        chips: { color: 0xf2c46d, emissive: 0x6a4a12, metalness: 0.85, roughness: 0.22 },
        skin: { color: 0xbfe2ff, emissive: 0x2c4d72, metalness: 0.8, roughness: 0.22 },
        title: { color: 0xff6a7a, emissive: 0x6a1620, metalness: 0.8, roughness: 0.24 },
      };
      const mats = {};
      for (const k of Object.keys(matDef)) mats[k] = new THREE.MeshStandardMaterial({ ...matDef[k], emissiveIntensity: 0.95 });
      const grp = new THREE.Group();
      grp.name = 'rewardCapsules';
      const list = [];
      for (let i = 0; i < n; i++) {
        const kind = (this._prizeTypes && this._prizeTypes[i]) || 'chips';
        const a = (i + 0.5) * segAng;
        const m = new THREE.Mesh(geo, mats[kind]);
        m.castShadow = true; m.receiveShadow = false;
        const base = new V(Math.sin(a) * ringR, ringY, Math.cos(a) * ringR);
        m.position.copy(base);
        m.scale.setScalar(1);
        m.userData = { base: base.clone(), kind, idx: i };
        grp.add(m);
        list.push(m);
      }
      // subtle gold collar ring to anchor the capsule band
      const collar = new THREE.Mesh(
        new THREE.TorusGeometry(ringR, 0.008, 8, 64),
        new THREE.MeshStandardMaterial({ color: 0x7a5f2c, metalness: 0.9, roughness: 0.35, emissive: 0x2a1e08, emissiveIntensity: 0.4 })
      );
      collar.rotation.x = Math.PI / 2;
      collar.position.y = yMax + 0.006;
      grp.add(collar);
      this.wheel.add(grp);
      this.markers = grp;
      this._markerList = list;
      this._markerRing = { ringR, ringY, segAng };
      this.revealAnim = null;
    } catch (e) {
      console.warn('[ROULETTE] reward markers failed', e && e.message ? e.message : e);
    }
  }

  // Winning capsule rises ("톡") out of its pocket after the wheel settles — resolves when the pop completes.
  revealWinner(segIndex, dur = 900) {
    return new Promise((resolve) => {
      const list = this._markerList || [];
      const m = list[segIndex];
      if (!m) { resolve(false); return; }
      this.revealAnim = { t0: performance.now(), dur, idx: segIndex, settled: false, resolve };
    });
  }

  _updateReveal(now) {
    const ra = this.revealAnim;
    if (!ra) return;
    const list = this._markerList || [];
    const m = list[ra.idx];
    if (!m) { this.revealAnim = null; ra.resolve && ra.resolve(false); return; }
    const p = Math.max(0, Math.min(1, (now - ra.t0) / ra.dur));
    // ease-out-back: quick pop up, tiny overshoot, settle
    const c1 = 1.4, c3 = c1 + 1;
    const e = 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2);
    const base = m.userData.base;
    m.position.set(base.x, base.y + 0.32 * e, base.z); // clears the centre turret (and stays below the header) so the pop is clearly visible
    m.scale.setScalar(1 + 1.0 * Math.max(0, e));
    m.rotation.y = p * Math.PI * 0.9;
    m.material.emissiveIntensity = 0.95 + 1.1 * p;
    if (p >= 1 && !ra.settled) {
      ra.settled = true;
      if (ra.resolve) ra.resolve(true);
    }
  }

  _resetMarkers() {
    this.revealAnim = null;
    for (const m of this._markerList || []) {
      m.position.copy(m.userData.base);
      m.scale.setScalar(1);
      m.rotation.set(0, 0, 0);
      m.material.emissiveIntensity = 0.95;
    }
  }

  async _init() {
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    // v3.2.3: 저사양 등급은 DPR 1.0 상한
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, secondaryDprCap()));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.25;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false; // static baked shadow (updated once on load / resize) — no per-frame depth pass
    renderer.domElement.className = 'rlt-canvas';
    this.container.appendChild(renderer.domElement);
    this.renderer = renderer;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#050506');
    this.scene.fog = new THREE.FogExp2('#060607', 0.07);
    this.camera = new THREE.PerspectiveCamera(38, 1, 0.05, 60);

    this.scene.add(new THREE.HemisphereLight('#8894ad', '#141210', 0.55));
    const key = new THREE.SpotLight('#ffe0b8', 90, 16, 0.75, 0.7, 1.6);
    key.position.set(-1.6, 3.2, 1.8);
    key.target.position.set(0, 0.1, 0);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.bias = -0.0006;
    this.scene.add(key, key.target);
    const rim = new THREE.SpotLight('#8fb6ff', 50, 16, 0.7, 0.8, 1.6);
    rim.position.set(1.9, 2.2, -1.6);
    rim.target.position.set(0, 0.15, 0);
    this.scene.add(rim, rim.target);
    const gold = new THREE.PointLight('#ffb454', 4, 6, 2);
    gold.position.set(0.9, 1.0, 1.0);
    this.scene.add(gold);
    this.goldLight = gold;

    // dark poker table disc + floor
    const floor = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.6, 0.12, 48), new THREE.MeshStandardMaterial({ color: 0x0c0d0f, roughness: 0.82, metalness: 0.12 }));
    floor.position.y = -1.06;
    floor.receiveShadow = true;
    this.scene.add(floor);
    const tableTop = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 1.95, 0.09, 64), new THREE.MeshStandardMaterial({ color: 0x123024, roughness: 0.93, metalness: 0.02, emissive: 0x07130d, emissiveIntensity: 0.35 }));
    tableTop.position.y = -0.05;
    tableTop.receiveShadow = true;
    this.scene.add(tableTop);
    const rimRing = new THREE.Mesh(new THREE.TorusGeometry(1.9, 0.055, 12, 64), new THREE.MeshStandardMaterial({ color: 0xa8864e, roughness: 0.32, metalness: 0.9, emissive: 0x3a2a0e, emissiveIntensity: 0.45 }));
    rimRing.rotation.x = Math.PI / 2;
    rimRing.position.y = 0.0;
    this.scene.add(rimRing);

    // static brass pointer arrow above the wheel (points down onto the pockets at the far-centre)
    const pointer = new THREE.Group();
    const pMat = new THREE.MeshStandardMaterial({ color: 0xffd27a, metalness: 0.95, roughness: 0.25, emissive: 0x6a4a12, emissiveIntensity: 0.9 });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.2, 4), pMat);
    cone.rotation.x = Math.PI;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.26, 10), pMat);
    stem.position.y = 0.22;
    pointer.add(cone, stem);
    pointer.position.set(0, 0.34, -1.28);
    pointer.rotation.x = -0.55;
    this.scene.add(pointer);
    this.pointer = pointer;

    // load the real roulette wheel
    try {
      const loader = new GLTFLoader();
      const gltf = await loader.loadAsync(ASSET_BASE + 'roulette_wheel.glb');
      if (this.destroyed) return;
      const root = gltf.scene;
      root.updateMatrixWorld(true);
      const b = new THREE.Box3().setFromObject(root);
      const s = b.getSize(new THREE.Vector3());
      const k = 1.6 / Math.max(s.x, s.y, s.z);
      const inner = new THREE.Group();
      inner.add(root);
      root.scale.multiplyScalar(k);
      root.updateMatrixWorld(true);
      const b2 = new THREE.Box3().setFromObject(root);
      const c = b2.getCenter(new THREE.Vector3());
      root.position.x -= c.x; root.position.z -= c.z; root.position.y -= b2.min.y;
      root.traverse((o) => {
        if (!o.isMesh) return;
        o.castShadow = true; o.receiveShadow = true;
        const ms = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of ms) { if (m) { if (m.map) m.map.anisotropy = 4; if ('envMapIntensity' in m) m.envMapIntensity = 0.85; m.needsUpdate = true; } }
      });
      this.wheel = inner;
      this.scene.add(inner);
      this.wheelH = 1.6 * (s.y / Math.max(s.x, s.y, s.z));
    } catch (e) {
      console.warn('[ROULETTE] wheel load failed', e);
      // fallback simple wheel disc so the screen never stays empty
      const g = new THREE.Group();
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 0.08, 48), new THREE.MeshStandardMaterial({ color: 0x5a1a1a, roughness: 0.6, metalness: 0.3 }));
      g.add(disc);
      for (let i = 0; i < 12; i++) {
        const p = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.012, 0.62), new THREE.MeshStandardMaterial({ color: i % 2 ? 0x0b0b0b : 0x8a1414 }));
        p.position.set(Math.sin(i / 12 * Math.PI * 2) * 0.4, 0.05, Math.cos(i / 12 * Math.PI * 2) * 0.4);
        p.rotation.y = i / 12 * Math.PI * 2;
        g.add(p);
      }
      this.wheel = g;
      this.scene.add(g);
      this.wheelH = 0.1;
    }
    this._buildRewardMarkers();
    this.resize();
    window.addEventListener('resize', () => this.resize());
    this.ready = true;
    this._last = performance.now();
    this._loop();
    try { this.onReady && this.onReady(this); } catch (_) {}
  }

  resize() {
    if (!this.renderer) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    const portrait = w / Math.max(1, h) < 0.9;
    this.camera.position.set(0, portrait ? 1.75 : 1.55, portrait ? 2.35 : 2.1);
    this.camera.lookAt(0, 0.12, 0.02);
    this.renderer.shadowMap.needsUpdate = true;
    this._dirty = true;
  }

  // spin so that segment index lands under the pointer. returns Promise resolved when settled.
  spinTo(segIndex, segCount = 24, dur = 3.2, onTick = null) {
    return new Promise((resolve) => {
      if (!this.ready || this.spinning) { resolve(false); return; }
      this.spinning = true;
      this._resetMarkers();
      const start = this.rotation;
      // final rotation: align the chosen segment centre to the pointer (pointer sits at −Z → angle π)
      const segAng = (Math.PI * 2) / segCount;
      const land = Math.PI - (segIndex + 0.5) * segAng;
      const turns = 3 + Math.floor(Math.random() * 2); // 3–4 heavy turns
      const delta = ((land - start) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
      const end = start + delta + turns * Math.PI * 2;
      this._spin = {
        t0: performance.now(),
        dur,
        start,
        end,
        segAng,
        lastSeg: -1,
        onTick,
        resolve,
      };
    });
  }

  // advance the active spin to an absolute timestamp (performance.now timeline) — continuous, time-based
  _advanceSpin(now) {
    const sp = this._spin;
    if (!sp) return;
    const p = Math.min(1, Math.max(0, (now - sp.t0) / (sp.dur * 1000)));
    const ang = sp.start + (sp.end - sp.start) * spinEase(p);
    this.rotation = ang;
    const segNow = Math.floor((((Math.PI - ang) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2)) / sp.segAng);
    if (segNow !== sp.lastSeg) {
      sp.lastSeg = segNow;
      if (sp.onTick) { try { sp.onTick(p, segNow); } catch (_) {} }
    }
    if (p >= 1) {
      this.spinning = false;
      this._spin = null;
      const done = sp.resolve;
      if (done) done(true);
    }
  }

  _draw() {
    if (this.wheel) this.wheel.rotation.y = this.rotation;
    // v2.5 #32502: static, restrained lighting — no pulsing glow, no bobbing pointer, no flash effects.
    if (this.pointer) this.pointer.position.y = 0.34;
    if (this.goldLight) this.goldLight.intensity = 3.4;
    this.renderer.render(this.scene, this.camera);
  }

  _loop() {
    if (this.destroyed) return;
    this._raf = requestAnimationFrame(() => this._loop());
    // v3.2.3: 유휴(정지) 상태에서는 다시 그리지 않는다 — 회전·당첨 연출 중에만 렌더 (출석 룰렛 페이지 GPU 절약)
    if (!this._spin && !this.revealAnim && !this._dirty) return;
    this._dirty = false;
    const now = performance.now();
    const dt = Math.min(0.05, (now - this._last) / 1000);
    this._last = now;
    this._bob += dt * (2 * Math.PI / 0.7);
    if (this._spin) this._advanceSpin(now);
    if (this.revealAnim) this._updateReveal(now);
    this._draw();
  }

  // ---------- QA capture hooks (used by the smooth-spin .mp4 harness only) ----------
  // Freeze the real-time loop and render an exact virtual spin time tMs after spinTo() started, frame by frame.
  // On a software GL renderer (SwiftShader ~3–5 fps) live recording can never show the 60 fps motion curve.
  qaManual(on = true) {
    this._manual = !!on;
    if (on) {
      if (this._raf) { cancelAnimationFrame(this._raf); this._raf = null; }
    } else if (!this._raf && !this.destroyed) {
      this._last = performance.now();
      this._loop();
    }
  }

  qaSpinStarted() { return !!this._spin; }

  qaRenderAt(tMs) {
    const sp = this._spin;
    if (!sp) return false;
    this._advanceSpin(sp.t0 + Math.max(0, tMs));
    if (this._spin) this._draw();
    return true;
  }

  destroy() {
    this.destroyed = true;
    if (this._raf) cancelAnimationFrame(this._raf);
    this._raf = null;
    if (this._spin) { const r = this._spin.resolve; this._spin = null; this.spinning = false; if (r) r(false); }
    try { this.renderer && this.renderer.dispose(); } catch (_) {}
    if (this.renderer && this.renderer.domElement && this.renderer.domElement.parentNode) this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
  }
}
