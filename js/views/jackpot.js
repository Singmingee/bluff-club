// BLUFF CLUB v3.4 — DAILY JACKPOT 777: 3D vintage slot machine (doomsentinel · Vintage Slot Machine, CC BY)
//   · articulated metal lever → 3 cylindrical reel drums (7 · 다이아 · 해골 · BAR · 탄피 · 칩) → tension stop → win flash
//   · free spin 1/day (00:00 KST) → free-spin tickets → 10,000 chips per extra spin
//   · 12-tier paytable (+ loss ceiling) · prize table modal · admin-only [다시 돌려보기] (never in public notes)
//   · 100% real CC0 recordings (audio.js jackpot*) — zero oscillators

import * as THREE from '../../assets/vendor/three.module.js';
import { GLTFLoader } from '../../assets/vendor/GLTFLoader.js';
import { icon } from '../core/icons.js?v=3.4.4';
import { esc, fmt, createScope, animateNumber } from '../core/util.js?v=3.4.4';
import { openModal, toast } from '../core/ui.js?v=3.4.4';
import { detectQuality, secondaryDprCap } from '../game3d/quality.js?v=3.4.4';
import { shopItem } from '../core/shop.js?v=3.4.4';
import {
  SPIN_COST, LOSS_CEILING, SYMBOLS, SYMBOL_IDS, PAYTABLE, TIER_BY_ID,
  spinReels, evaluateReels, paytableWithOdds, fmtProb, expectedReturn, evPercent, applyTierBonus, tierProbability,
} from '../core/jackpot.js?v=3.4.4';

const SLOT_URL = new URL('../../assets/3d/slot_machine.glb', import.meta.url).href;
const MODEL_SCALE = 2.35 / 774.95; // normalized machine height 2.35 m
const MACHINE_Y = 1.2;

// geometry tuned against screenshots of the CC BY model (front window + right-side lever)
const WIN = { x: -0.112, y: MACHINE_Y + 0.288, z: 0.56, w: 0.60, h: 0.46 }; // reel window on the front plate
const PITCH = 0.192;
const DRUM_R = 0.15;
const DRUM_W = 0.176;
const DRUM_Z = WIN.z - 0.19;
const PANE_W = 0.176;
const PANE_H = 0.18; // ≈ one symbol cell arc (2πr/6 = 0.157) → classic single-symbol reel window
const FRAME_W = 0.615;
const FRAME_H = 0.34;
const LEVER_PIVOT = { x: 0.60, y: MACHINE_Y + 0.03, z: 0.24 };

const SYM_STYLE = {
  seven:   { bg1: '#3a0707', bg2: '#160202', fg: '#ff3b30', accent: '#ffd56b', face: '#ff2d23', edge: '#ffd56b' },
  diamond: { bg1: '#062a3a', bg2: '#02101a', fg: '#66e6ff', accent: '#c9f7ff', face: '#39c9f2', edge: '#cfeeff' },
  skull:   { bg1: '#1c1c22', bg2: '#07070a', fg: '#f2efe6', accent: '#d0c8b4', face: '#e9e4d6', edge: '#8f8a7c' },
  bar:     { bg1: '#3a2407', bg2: '#180d02', fg: '#ffd05a', accent: '#fff0b8', face: '#ffcb52', edge: '#fff0b8' },
  shell:   { bg1: '#3a0d12', bg2: '#180305', fg: '#ff6b5e', accent: '#ffd0c8', face: '#d9372c', edge: '#ffd0c8' },
  chip:    { bg1: '#0b2d1c', bg2: '#03120b', fg: '#5cf2a2', accent: '#d2ffe4', face: '#39d988', edge: '#d2ffe4' },
};

/* ------------------------------------------------------------------ symbol strip texture (6 cells) */
function drawSymbolCell(g, id, x, y, S) {
  const st = SYM_STYLE[id] || SYM_STYLE.seven;
  const grd = g.createLinearGradient(x, y, x, y + S);
  grd.addColorStop(0, st.bg1); grd.addColorStop(1, st.bg2);
  g.fillStyle = grd; g.fillRect(x, y, S, S);
  // cell frame
  g.strokeStyle = 'rgba(255,255,255,0.10)'; g.lineWidth = Math.max(2, S * 0.018);
  g.strokeRect(x + S * 0.045, y + S * 0.045, S * 0.91, S * 0.91);
  g.strokeStyle = 'rgba(0,0,0,0.65)'; g.lineWidth = Math.max(3, S * 0.03);
  g.strokeRect(x + S * 0.01, y + S * 0.01, S * 0.98, S * 0.98);
  const cx = x + S / 2, cy = y + S / 2;
  g.save();
  g.textAlign = 'center'; g.textBaseline = 'middle';
  if (id === 'seven') {
    g.shadowColor = '#ff5a3a'; g.shadowBlur = S * 0.12;
    const fs = S * 0.72;
    g.font = `900 ${fs}px "Arial Black", Impact, sans-serif`;
    const grad = g.createLinearGradient(0, cy - fs / 2, 0, cy + fs / 2);
    grad.addColorStop(0, '#fff3c4'); grad.addColorStop(0.42, '#ffcf4a'); grad.addColorStop(0.55, '#ff5a2a'); grad.addColorStop(1, '#a30f08');
    g.lineWidth = S * 0.035; g.strokeStyle = '#2a0402'; g.strokeText('7', cx, cy + S * 0.03);
    g.fillStyle = grad; g.fillText('7', cx, cy + S * 0.03);
    g.shadowBlur = 0;
  } else if (id === 'diamond') {
    g.shadowColor = '#5ce4ff'; g.shadowBlur = S * 0.10;
    const R = S * 0.33;
    const path = () => { g.beginPath(); g.moveTo(cx, cy - R); g.lineTo(cx + R * 0.82, cy); g.lineTo(cx, cy + R); g.lineTo(cx - R * 0.82, cy); g.closePath(); };
    const grad = g.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
    grad.addColorStop(0, '#e6fbff'); grad.addColorStop(0.45, '#4fd6ff'); grad.addColorStop(1, '#0b5e9c');
    g.lineWidth = S * 0.03; g.strokeStyle = '#03202f'; path(); g.stroke();
    g.fillStyle = grad; g.fill();
    // facets
    g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = S * 0.012;
    g.beginPath(); g.moveTo(cx - R * 0.82, cy); g.lineTo(cx + R * 0.82, cy); g.moveTo(cx, cy - R); g.lineTo(cx - R * 0.3, cy); g.lineTo(cx, cy + R); g.moveTo(cx, cy - R); g.lineTo(cx + R * 0.3, cy); g.lineTo(cx, cy + R); g.stroke();
    g.shadowBlur = 0;
  } else if (id === 'skull') {
    g.shadowColor = '#ffffff'; g.shadowBlur = S * 0.06;
    const r = S * 0.30;
    g.fillStyle = st.face; g.strokeStyle = '#0e0e12'; g.lineWidth = S * 0.028;
    g.beginPath(); g.arc(cx, cy - r * 0.12, r, Math.PI * 0.95, Math.PI * 2.05); g.lineTo(cx + r * 0.62, cy + r * 0.52); g.lineTo(cx + r * 0.62, cy + r * 0.88); g.lineTo(cx - r * 0.62, cy + r * 0.88); g.lineTo(cx - r * 0.62, cy + r * 0.52); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#0a0a0d';
    g.beginPath(); g.ellipse(cx - r * 0.42, cy - r * 0.12, r * 0.28, r * 0.34, 0.15, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(cx + r * 0.42, cy - r * 0.12, r * 0.28, r * 0.34, -0.15, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.moveTo(cx, cy + r * 0.12); g.lineTo(cx - r * 0.14, cy + r * 0.36); g.lineTo(cx + r * 0.14, cy + r * 0.36); g.closePath(); g.fill();
    g.fillRect(cx - r * 0.42, cy + r * 0.56, r * 0.14, r * 0.32); g.fillRect(cx - r * 0.07, cy + r * 0.56, r * 0.14, r * 0.32); g.fillRect(cx + r * 0.28, cy + r * 0.56, r * 0.14, r * 0.32);
    g.shadowBlur = 0;
  } else if (id === 'bar') {
    g.shadowColor = '#ffc247'; g.shadowBlur = S * 0.08;
    const w = S * 0.66, h = S * 0.36, rx = cx - w / 2, ry = cy - h / 2;
    const grad = g.createLinearGradient(0, ry, 0, ry + h);
    grad.addColorStop(0, '#fff6d2'); grad.addColorStop(0.35, '#ffd258'); grad.addColorStop(0.7, '#c8861a'); grad.addColorStop(1, '#6f4407');
    g.fillStyle = grad; g.strokeStyle = '#2b1803'; g.lineWidth = S * 0.03;
    g.beginPath(); g.roundRect(rx, ry, w, h, S * 0.05); g.fill(); g.stroke();
    g.fillStyle = '#1c0f02'; g.font = `900 ${S * 0.30}px "Arial Black", Impact, sans-serif`;
    g.fillText('BAR', cx, cy + S * 0.015);
    g.shadowBlur = 0;
  } else if (id === 'shell') {
    g.shadowColor = '#ff5a4a'; g.shadowBlur = S * 0.08;
    const w = S * 0.26, h = S * 0.62, rx = cx - w / 2, ry = cy - h / 2;
    const grad = g.createLinearGradient(rx, 0, rx + w, 0);
    grad.addColorStop(0, '#7c1610'); grad.addColorStop(0.35, '#ff5a45'); grad.addColorStop(0.62, '#c9271c'); grad.addColorStop(1, '#5d0f0a');
    g.fillStyle = grad; g.strokeStyle = '#2a0604'; g.lineWidth = S * 0.025;
    g.beginPath(); g.roundRect(rx, ry + h * 0.22, w, h * 0.78, S * 0.03); g.fill(); g.stroke();
    // brass base
    const bg = g.createLinearGradient(0, ry + h * 0.76, 0, ry + h);
    bg.addColorStop(0, '#ffe9a8'); bg.addColorStop(1, '#9a6a1c');
    g.fillStyle = bg; g.beginPath(); g.roundRect(rx - w * 0.12, ry + h * 0.78, w * 1.24, h * 0.22, S * 0.025); g.fill(); g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.28)'; g.fillRect(rx + w * 0.16, ry + h * 0.27, w * 0.16, h * 0.46);
    g.shadowBlur = 0;
  } else if (id === 'chip') {
    g.shadowColor = '#4be09a'; g.shadowBlur = S * 0.08;
    const R = S * 0.32;
    g.fillStyle = '#14794a'; g.strokeStyle = '#e8fff4'; g.lineWidth = S * 0.032;
    g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.fill(); g.stroke();
    // edge notches
    g.strokeStyle = '#e8fff4'; g.lineWidth = S * 0.045;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      g.beginPath(); g.moveTo(cx + Math.cos(a) * R * 0.78, cy + Math.sin(a) * R * 0.78); g.lineTo(cx + Math.cos(a) * R * 0.98, cy + Math.sin(a) * R * 0.98); g.stroke();
    }
    g.fillStyle = '#0c3f27'; g.beginPath(); g.arc(cx, cy, R * 0.62, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#7dffc0'; g.lineWidth = S * 0.02; g.beginPath(); g.arc(cx, cy, R * 0.62, 0, Math.PI * 2); g.stroke();
    g.fillStyle = '#d9ffe9'; g.font = `900 ${S * 0.30}px "Arial Black", Impact, sans-serif`; g.fillText('$', cx, cy + S * 0.02);
    g.shadowBlur = 0;
  }
  g.restore();
}

function makeReelTexture() {
  // canvas: 6 cells along u (circumference scroll → world Y) · 1 cell tall along v (drum axis → world X).
  // each cell is drawn rotated 90° inside its strip segment so the symbol stands upright on the drum.
  const cell = 256;
  const cv = document.createElement('canvas');
  cv.width = cell * SYMBOL_IDS.length; cv.height = cell;
  const g = cv.getContext('2d');
  for (let i = 0; i < SYMBOL_IDS.length; i++) {
    g.save();
    g.translate(i * cell + cell / 2, cell / 2);
    g.rotate(Math.PI / 2);
    drawSymbolCell(g, SYMBOL_IDS[i], -cell / 2, -cell / 2, cell);
    g.restore();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  return tex;
}

function symbolAngle(k) { return (2 * Math.PI * (k + 0.5)) / SYMBOL_IDS.length; }

// v3.4 FINAL (#38054): smooth reel motion profile — ease-in accel → constant cruise → long quartic ease-out.
// Normalized position f(p) ∈ [0,1]: f(0)=0 · velocity 0 at start and at landing (no snap/slam).
const REEL_A = 0.10, REEL_B = 0.56;
const REEL_VMAX = 1 / (REEL_A * 0.5 + (REEL_B - REEL_A) + (1 - REEL_B) * 0.25);
function reelEase(p) {
  if (p <= 0) return 0;
  if (p >= 1) return 1;
  if (p < REEL_A) {
    const u = p / REEL_A;
    return REEL_VMAX * REEL_A * (u * u * u - 0.5 * u * u * u * u);
  }
  if (p < REEL_B) return REEL_VMAX * (REEL_A * 0.5 + (p - REEL_A));
  const u = (p - REEL_B) / (1 - REEL_B);
  const q = 1 - u;
  return REEL_VMAX * (REEL_A * 0.5 + (REEL_B - REEL_A)) + REEL_VMAX * (1 - REEL_B) * (1 - q * q * q * q) * 0.25;
}

/* ------------------------------------------------------------------ 3D scene */
class JackpotScene {
  constructor(host) {
    this.host = host;
    this.ready = false;
    this.errors = [];
    this.destroyed = false;
    this.reels = []; // { group, spin:{...} }
    this.lever = null;
    this.leverAngle = 0;
    this.leverAnim = null;
    this.bulbs = [];
    this.bulbFlash = 0;
    this.winFlash = 0;
    this.shakeT = 0;
    this.time = 0;
    this.quality = detectQuality().id;
    const aa = this.quality !== 'low';
    try {
      this.renderer = new THREE.WebGLRenderer({ antialias: aa, alpha: false, powerPreference: 'high-performance' });
    } catch (e) {
      this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    }
    try { this.renderer.debug.checkShaderErrors = false; } catch (_) {}
    this.renderer.setPixelRatio(Math.min(secondaryDprCap(), window.devicePixelRatio || 1) * (this.quality === 'low' ? 0.85 : 1));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.domElement.className = 'jp-canvas';
    this.renderer.domElement.setAttribute('aria-label', '3D 잭팟 777 슬롯머신');
    this.host.appendChild(this.renderer.domElement);
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#050409');
    this.scene.fog = new THREE.FogExp2('#08060d', 0.055);
    this.camera = new THREE.PerspectiveCamera(36, 1, 0.05, 60);
    this.scene.add(new THREE.HemisphereLight('#8b7fb5', '#1a0d08', 0.72));
    const key = new THREE.SpotLight('#ffe0b0', 70, 12, 0.5, 0.65, 1.5); key.position.set(-1.8, 3.4, 2.6); key.target.position.set(0, 1.2, 0); this.scene.add(key, key.target);
    const cool = new THREE.SpotLight('#7fa8ff', 38, 12, 0.5, 0.7, 1.5); cool.position.set(2.2, 2.6, 1.6); cool.target.position.set(0, 1.15, 0); this.scene.add(cool, cool.target);
    const rim = new THREE.SpotLight('#ff7a4a', 42, 8, 0.5, 0.7, 1.4); rim.position.set(0.6, 2.8, -2.4); rim.target.position.set(0, 1.3, 0); this.scene.add(rim, rim.target);
    this.winPoint = new THREE.PointLight('#ffd070', 0, 8, 2); this.winPoint.position.set(0, 1.9, 1.1); this.scene.add(this.winPoint);

    // dark glossy floor under the machine
    const floor = new THREE.Mesh(new THREE.CircleGeometry(3.2, 48), new THREE.MeshStandardMaterial({ color: 0x121016, roughness: 0.55, metalness: 0.55 }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = 0.02; this.scene.add(floor);
    this.raf = 0;
    this.initPromise = this._init();
  }

  async _init() {
    try {
      const loader = new GLTFLoader();
      const g = await loader.loadAsync(SLOT_URL);
      if (this.destroyed) return;
      const root = g.scene;
      root.scale.setScalar(MODEL_SCALE);
      root.position.y = MACHINE_Y;
      root.traverse((o) => {
        if (!o.isMesh) return;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach((m) => {
          if (!m) return;
          if (m.map) m.map.anisotropy = 4;
          m.envMapIntensity = 0.85;
          if (m.isMeshStandardMaterial) { m.roughness = Math.min(1, Math.max(0.35, m.roughness === undefined ? 0.55 : m.roughness)); m.metalness = Math.max(0.15, m.metalness === undefined ? 0.25 : m.metalness); }
          m.needsUpdate = true;
        });
      });
      this.scene.add(root);
      this.machine = root;
      this._buildReels();
      this._buildLever();
      this._buildMarquee();
      this.resize();
      this.ready = true;
      this._loop();
    } catch (e) {
      this.errors.push(String(e && e.message || e).slice(0, 160));
      console.warn('[BLUFF CLUB] jackpot 3D init failed:', e && e.message ? e.message : e);
    }
  }

  _buildReels() {
    const tex = makeReelTexture();
    this.reelTex = tex;
    // dark backing plate so the retired painted reels never show behind the drums
    const back = new THREE.Mesh(new THREE.PlaneGeometry(WIN.w + 0.06, WIN.h + 0.06), new THREE.MeshBasicMaterial({ color: 0x030304 }));
    back.position.set(WIN.x, WIN.y, DRUM_Z - DRUM_R - 0.004);
    this.scene.add(back);
    // frame overlay: dark metal panel with 3 pane openings + gold trim
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x141418, roughness: 0.34, metalness: 0.88 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0xd8a94e, roughness: 0.3, metalness: 0.95, emissive: 0x2a1a04, emissiveIntensity: 0.55 });
    const F = { w: FRAME_W, h: FRAME_H, z: WIN.z };
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(F.w, F.h), frameMat);
    panel.position.set(WIN.x, WIN.y, F.z); this.scene.add(panel);
    this.framePanes = [];
    // (old solid pane/trim planes removed — the shaded holes + trim bars are built below)
    // the real opening: dark metal panel with 3 rectangular holes (shape holes) + gold trim bars around each pane
    const shape = new THREE.Shape();
    shape.moveTo(-F.w / 2, -F.h / 2); shape.lineTo(F.w / 2, -F.h / 2); shape.lineTo(F.w / 2, F.h / 2); shape.lineTo(-F.w / 2, F.h / 2); shape.closePath();
    const paneW = PANE_W, paneH = PANE_H;
    for (let i = 0; i < 3; i++) {
      const hpath = new THREE.Path();
      const x0 = (i - 1) * PITCH - paneW / 2, x1 = (i - 1) * PITCH + paneW / 2, y0 = -paneH / 2, y1 = paneH / 2;
      hpath.moveTo(x0, y0); hpath.lineTo(x1, y0); hpath.lineTo(x1, y1); hpath.lineTo(x0, y1); hpath.closePath();
      shape.holes.push(hpath);
      // gold trim bars (4 thin boxes per pane) at the pane rim — never cover the opening
      const t = 0.012;
      const barT = new THREE.Mesh(new THREE.BoxGeometry(paneW + t * 2, t, 0.02), trimMat); barT.position.set(WIN.x + (i - 1) * PITCH, WIN.y + paneH / 2 + t / 2, F.z + 0.010); this.scene.add(barT);
      const barB = barT.clone(); barB.position.y = WIN.y - paneH / 2 - t / 2; this.scene.add(barB);
      const barL = new THREE.Mesh(new THREE.BoxGeometry(t, paneH, 0.02), trimMat); barL.position.set(WIN.x + (i - 1) * PITCH - paneW / 2 - t / 2, WIN.y, F.z + 0.010); this.scene.add(barL);
      const barR = barL.clone(); barR.position.x = WIN.x + (i - 1) * PITCH + paneW / 2 + t / 2; this.scene.add(barR);
    }
    const cutGeo = new THREE.ShapeGeometry(shape);
    const cut = new THREE.Mesh(cutGeo, frameMat);
    cut.position.set(WIN.x, WIN.y, F.z + 0.006);
    this.scene.add(cut);
    panel.visible = false;

    // 3 cylindrical drums
    const geo = new THREE.CylinderGeometry(DRUM_R, DRUM_R, DRUM_W, 48, 1, true);    for (let i = 0; i < 3; i++) {
      const grp = new THREE.Group();
      grp.position.set(WIN.x + (i - 1) * PITCH, WIN.y, DRUM_Z);
      const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.42, metalness: 0.18, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.36, side: THREE.DoubleSide }));
      mesh.rotation.z = Math.PI / 2; // cylinder axis → X (left-right), circumference scrolls vertically
      grp.add(mesh);
      // side caps
      const capMat = new THREE.MeshStandardMaterial({ color: 0x0c0c10, roughness: 0.5, metalness: 0.7 });
      for (const sx of [-1, 1]) {
        const cap = new THREE.Mesh(new THREE.CircleGeometry(DRUM_R, 24), capMat);
        cap.rotation.y = sx * Math.PI / 2;
        cap.position.x = sx * DRUM_W / 2;
        grp.add(cap);
      }
      grp.rotation.x = symbolAngle(0);
      this.scene.add(grp);
      this.reels.push({ group: grp, mesh, spin: null, draw: symbolAngle(0) });
    }
  }

  _buildLever() {
    const grp = new THREE.Group();
    grp.position.set(LEVER_PIVOT.x, LEVER_PIVOT.y, LEVER_PIVOT.z);
    const steel = new THREE.MeshStandardMaterial({ color: 0xd7dde8, roughness: 0.24, metalness: 0.96 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x2a2c33, roughness: 0.4, metalness: 0.85 });
    // base housing
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.062, 0.09, 18), dark);
    base.rotation.z = Math.PI / 2; base.position.x = -0.03; grp.add(base);
    // arm (tilted slightly right like the classic machine)
    const armGrp = new THREE.Group();
    armGrp.rotation.z = -0.21;
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.024, 0.78, 16), steel);
    rod.position.y = 0.39; armGrp.add(rod);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.04, 0.07, 16), dark);
    neck.position.y = 0.03; armGrp.add(neck);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.062, 20, 16), new THREE.MeshStandardMaterial({ color: 0xe8eef8, roughness: 0.2, metalness: 0.98 }));
    knob.position.y = 0.80; armGrp.add(knob);
    grp.add(armGrp);
    grp.rotation.x = 0;
    this.scene.add(grp);
    this.lever = grp;
    this.leverArm = armGrp;
  }

  _buildMarquee() {
    const matOff = new THREE.MeshBasicMaterial({ color: 0x33240f });
    const geo = new THREE.SphereGeometry(0.024, 12, 10);
    for (let i = 0; i < 9; i++) {
      const m = new THREE.Mesh(geo, matOff.clone());
      m.position.set(-0.48 + i * 0.12, MACHINE_Y + 0.80, 0.47);
      this.scene.add(m);
      this.bulbs.push(m);
    }
  }

  resize() {
    const w = this.host.clientWidth || window.innerWidth;
    const h = this.host.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    const aspect = this.camera.aspect;
    const halfFov = (this.camera.fov * Math.PI) / 360;
    const needW = 1.36 / Math.max(0.35, aspect); // keep the 1.53m wide machine + lever inside portrait screens
    const needH = 3.85;
    const dist = Math.max(5.1, (needW / 2) / Math.tan(halfFov) * 1.16, (needH / 2) / Math.tan(halfFov));
    this.camDist = dist;
    this.camY = 1.6;
    this.camera.position.set(0, this.camY, dist);
    this.camera.lookAt(0, 1.22, 0);
    this.camera.updateProjectionMatrix();
  }

  // ---- lever + reels animation ----
  // clock source: real time, or QA slow-motion capture (__BLUFF_QA__.jpTimeScale 0.42 → 25fps video re-timed to ~60fps)
  _now() {
    const s = (globalThis.__BLUFF_QA__ && Number(globalThis.__BLUFF_QA__.jpTimeScale)) || 1;
    return s === 1 ? performance.now() : performance.now() * s;
  }
  pullLever() {
    this.leverAnim = { t0: this._now(), pulled: false };
  }
  // spin reel i to land on symbol id; resolves via onStop callback
  startReel(i, symId, opts = {}) {
    const r = this.reels[i];
    if (!r) return;
    const k = Math.max(0, SYMBOL_IDS.indexOf(symId));
    const target = symbolAngle(k);
    const cur = r.group.rotation.x;
    // ensure at least `turns` full rotations + land exactly on the symbol angle mod 2π
    const turns = Math.max(1, Math.round(opts.turns || (3 + i))); // integer turns → exact symbol landing (mod 2π = target angle)
    let delta = target - (cur % (Math.PI * 2));
    while (delta < 0) delta += Math.PI * 2;
    const total = Math.PI * 2 * turns + delta;
    const now = this._now();
    const delay = opts.delay || 0;
    r.settle = null;
    r.spin = {
      t0: now + delay * 1000,
      dur: (opts.dur || 1.25) * 1000,
      from: cur,
      total,
      target,
      stopAt: now + delay * 1000 + (opts.dur || 1.25) * 1000,
      onStop: opts.onStop || null,
      stopped: false,
      suspense: !!opts.suspense,
    };
  }
  revealReels(reels, opts = {}) {
    // reels: [symId, symId, symId]; timeline: lever → 3 reels staggered → tension stop on last
    const now = this._now();
    this.pullLever();
    const pair = reels[0] === reels[1];
    const strong = pair && reels[0] === 'seven';
    const t0 = opts.at || now;
    this.startReel(0, reels[0], { delay: 0.20, dur: 1.25, turns: 2.4, onStop: () => opts.onReelStop && opts.onReelStop(0) });
    this.startReel(1, reels[1], { delay: 0.30, dur: 1.75, turns: 3.1, onStop: () => opts.onReelStop && opts.onReelStop(1) });
    this.startReel(2, reels[2], pair
      ? { delay: 0.42, dur: strong ? 2.95 : 2.45, turns: strong ? 4.6 : 4.0, suspense: true, onStop: () => opts.onReelStop && opts.onReelStop(2) }
      : { delay: 0.42, dur: 2.05, turns: 3.6, onStop: () => opts.onReelStop && opts.onReelStop(2) });
    this.lastReels = reels.slice();
    this.spinDoneAt = Math.max(...this.reels.map((r) => (r.spin ? r.spin.stopAt : now)));
  }
  flashWin(level) {
    this.winFlash = Math.max(0.6, Math.min(2.2, 0.5 + level * 0.34));
    this.bulbFlash = this.winFlash;
    this.shakeT = level >= 4 ? 0.55 : 0.28;
  }

  _loop() {
    if (this.destroyed) return;
    this.raf = requestAnimationFrame(() => this._loop());
    const now = this._now();
    const dt = Math.min(0.05, (now - (this._last || now)) / 1000);
    this._last = now;
    this.time += dt;
    // lever: smooth ease-in-out pull down toward the player → damped-spring return
    if (this.leverAnim) {
      const a = this.leverAnim;
      const PULL = 0.46, MAXA = 1.12;
      const p = (now - a.t0) / 1000;
      if (p < PULL) {
        const k = Math.max(0, p / PULL);
        const ease = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; // easeInOutCubic
        this.leverAngle = MAXA * ease;
      } else {
        // critically-under-damped spring: x(0)=MAXA, x'(0)=0 → soft overshoot & settle
        const s = p - PULL;
        const zeta = 0.42, wn = 15.5, wd = wn * Math.sqrt(1 - zeta * zeta);
        const env = Math.exp(-zeta * wn * s);
        const ang = MAXA * env * (Math.cos(wd * s) + (zeta * wn / wd) * Math.sin(wd * s));
        if (s > 1.5 || Math.abs(ang) < 0.0015) { this.leverAngle = 0; this.leverAnim = null; }
        else this.leverAngle = ang;
      }
    }
    if (this.lever) this.lever.rotation.x = this.leverAngle;
    // reels — smooth accel → cruise → long ease-out, then a tiny mechanical settle bounce (≤ 4°)
    for (let i = 0; i < this.reels.length; i++) {
      const r = this.reels[i];
      const s = r.spin;
      if (s) {
        if (now < s.t0) continue;
        const p = Math.min(1, (now - s.t0) / s.dur);
        r.group.rotation.x = s.from + s.total * reelEase(p);
        if (p >= 1 && !s.stopped) {
          s.stopped = true;
          const base = s.from + s.total;
          r.group.rotation.x = base;
          r.spin = null;
          r.settle = { t0: now, amp: 0.12, base }; // amp 0.12 rad → ~3.7° nose bounce before resting
          if (s.onStop) { try { s.onStop(); } catch (_) {} }
        }
      } else if (r.settle) {
        const t = (now - r.settle.t0) / 1000;
        if (t > 0.5) { r.group.rotation.x = r.settle.base; r.settle = null; }
        else r.group.rotation.x = r.settle.base + r.settle.amp * Math.exp(-15 * t) * Math.sin(34 * t);
      }
    }
    // win flash — soft sine pulse + travelling chase (no stepped blinking)
    if (this.winFlash > 0) {
      this.winFlash = Math.max(0, this.winFlash - dt * 0.9);
      const f = this.winFlash;
      if (this.winPoint) this.winPoint.intensity = Math.pow(Math.min(1, f), 1.4) * 26;
      const pulse = 0.5 + 0.5 * Math.sin(this.time * 9.5);
      for (let i = 0; i < this.bulbs.length; i++) {
        const chase = 0.5 + 0.5 * Math.sin(this.time * 6.0 - i * 0.85);
        const k = f * (0.30 + 0.70 * (0.55 * pulse + 0.45 * chase));
        this.bulbs[i].material.color.setRGB(0.22 + k * 2.6, 0.16 + k * 1.9, 0.05 + k * 0.6);
      }
    } else {
      if (this.winPoint) this.winPoint.intensity = 0;
      for (let i = 0; i < this.bulbs.length; i++) {
        // smooth travelling sine wave (idle marquee)
        const w = 0.5 + 0.5 * Math.sin(this.time * 2.4 - i * 0.55);
        const on = 0.16 + 0.40 * w;
        this.bulbs[i].material.color.setRGB(0.55 * on + 0.03, 0.36 * on, 0.10 * on);
      }
    }
    // camera micro shake on big win (softened frequencies)
    if (this.shakeT > 0) {
      this.shakeT = Math.max(0, this.shakeT - dt);
      const k = this.shakeT;
      this.camera.position.x = Math.sin(this.time * 46) * 0.014 * k * 3;
      this.camera.position.y = this.camY + Math.cos(this.time * 39) * 0.010 * k * 3;
    } else if (this.camDist) {
      this.camera.position.x = 0;
      this.camera.position.y = this.camY;
      this.camera.position.z = this.camDist;
    }
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    if (this.destroyed) return;
    this.destroyed = true;
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    try { this.reelTex && this.reelTex.dispose(); } catch (_) {}
    // v3.4.1 perf: free geometry + every texture (GLB maps included) + materials, then force-lose the GL context
    // immediately so repeated #/jackpot entries never pile up WebGL contexts (iPad / phone Safari crash cause).
    try {
      const seenG = new Set(), seenM = new Set(), seenT = new Set();
      const TEX_KEYS = ['map', 'emissiveMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'alphaMap', 'specularMap', 'bumpMap', 'envMap', 'lightMap', 'clearcoatMap'];
      this.scene && this.scene.traverse((o) => {
        if (!o.isMesh) return;
        if (o.geometry && o.geometry.dispose && !seenG.has(o.geometry)) { seenG.add(o.geometry); try { o.geometry.dispose(); } catch (_) {} }
        const ms = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of ms) {
          if (!m || seenM.has(m)) continue; seenM.add(m);
          for (const k of TEX_KEYS) { const t = m[k]; if (t && t.dispose && !seenT.has(t)) { seenT.add(t); try { t.dispose(); } catch (_) {} } }
          if (m.dispose) { try { m.dispose(); } catch (_) {} }
        }
      });
    } catch (_) {}
    try {
      this.renderer.dispose();
      try { this.renderer.forceContextLoss(); } catch (_) {}
      this.renderer.domElement.remove();
    } catch (_) {}
    this.scene = null; this.camera = null; this.renderer = null; this.machine = null;
    this.reels = []; this.bulbs = []; this.lever = null; this.reelTex = null;
  }
}

function tierLight(f) { return Math.min(1, f); }

/* ------------------------------------------------------------------ view */
export function mountJackpot(root, ctx) {
  const { state, audio, fx } = ctx;
  const scope = createScope();
  try { audio.startAmbience(); audio.startHomeBgm(); audio.warmFoley && audio.warmFoley(['jp_lever', 'jp_spin', 'jp_stop1', 'jp_stop2', 'jp_stop3', 'jp_tick', 'jp_mech', 'jp_bell1', 'jp_bell2', 'jp_bell3', 'jp_gong', 'jp_coin', 'jp_lose', 'jp_ticket']); } catch (_) {}

  let scene = null;
  let busy = false;
  let lastSpin = null; // { reels, tierId, chips, at, bonusText }
  let lastTierId = null;
  let forceNextReels = null; // QA hook
  let shownChips = state.chips;
  let resultHideTimer = null;

  root.innerHTML = `
    <section class="jp screen-jp" data-screen="jackpot">
      <div class="jp-stage" id="jpStage">
        <div class="jp-canvas-host" id="jpCanvasHost"></div>
        <div class="jp-vignette"></div>
        <div class="jp-scan"></div>
        <div class="jp-flash" id="jpFlash"></div>
        <div class="gbar jp-gbar">
          <button class="btn btn-ghost btn-sm gbar-back" type="button" data-act="back">${icon('arrowLeft', 14)} <span>LOBBY</span></button>
          <div class="gbar-title"><span class="en">DAILY JACKPOT 777</span><small>일일 잭팟 슬롯 · 하루 1회 무료</small></div>
          <span class="gbar-chips">${icon('coin', 13)} <b class="tabular" id="jpChips">${fmt(state.chips)}</b></span>
          <button class="icon-btn gbar-help" type="button" data-act="table" aria-label="당첨표 보기">${icon('help', 18)}</button>
        </div>
        <div class="jp-top">
          <div class="jp-kicker en">${icon('sparkles', 12)} DAILY JACKPOT · 3 REELS · 12 PRIZES</div>
          <h1 class="jp-title en">JACKPOT <em>777</em></h1>
          <div class="jp-stat">
            <span class="jp-pill" id="jpFreePill">오늘 무료 스핀</span>
            <span class="jp-pill" id="jpStreakPill">연속 꽝 0 / ${LOSS_CEILING}</span>
            <span class="jp-pill" id="jpTicketPill">티켓 0</span>
          </div>
        </div>
        <div class="jp-result" id="jpResult" aria-live="polite"></div>
        <div class="jp-bottom">
          <div class="jp-tickets" id="jpTicketBar"></div>
          <div class="jp-buttons">
            <button type="button" class="btn btn-gold btn-xl jp-spin" id="jpSpinBtn">SPIN</button>
            <button type="button" class="btn btn-ghost jp-sub" data-act="table">${icon('sparkles', 14)} 당첨표 보기</button>
            ${state.isAdmin ? `<button type="button" class="btn btn-ghost jp-sub jp-admin" id="jpReplayBtn" data-act="replay">${icon('refresh', 14)} 다시 돌려보기</button>` : ''}
          </div>
          <p class="jp-note">7·7·7 약 0.25% · 유료 스핀 1회 <b>${fmt(SPIN_COST)} CHIPS</b> · 5연속 꽝 시 무료 스핀 티켓 1장 · 100% 가상 칩 전용</p>
        </div>
      </div>
    </section>`;

  const stageEl = root.querySelector('#jpStage');
  const hostEl = root.querySelector('#jpCanvasHost');
  try {
    scene = new JackpotScene(hostEl);
    window.__JP_SCENE__ = scene;
  } catch (e) {
    console.warn('[BLUFF CLUB] jackpot scene failed:', e && e.message ? e.message : e);
    scene = null;
  }
  const onResize = () => { try { scene && scene.resize(); } catch (_) {} };
  window.addEventListener('resize', onResize);
  scope.add(() => window.removeEventListener('resize', onResize));

  /* ---------- UI state paint ---------- */
  function spinCostState() {
    const free = state.jackpotFreeAvailable();
    const tickets = state.jackpotTicket('spin');
    const poor = state.chips < SPIN_COST;
    if (free) return { mode: 'free', label: '무료 스핀 · 오늘 1회', sub: 'FREE DAILY SPIN', disabled: busy };
    if (tickets > 0) return { mode: 'ticket', label: `스핀 티켓 사용 ×${tickets}`, sub: 'FREE SPIN TICKET', disabled: busy };
    if (!poor) return { mode: 'paid', label: `스핀 · ${fmt(SPIN_COST)} CHIPS`, sub: 'PAID SPIN', disabled: busy };
    return { mode: 'poor', label: `칩 부족 · ${fmt(SPIN_COST)} CHIPS 필요`, sub: 'NOT ENOUGH CHIPS', disabled: true };
  }
  function paint() {
    const elChips = root.querySelector('#jpChips');
    if (elChips) {
      elChips.textContent = fmt(state.chips);
      shownChips = state.chips;
    }
    const freePill = root.querySelector('#jpFreePill');
    if (freePill) {
      const free = state.jackpotFreeAvailable();
      freePill.textContent = free ? '오늘 무료 스핀 남음' : '무료 스핀 사용 완료';
      freePill.classList.toggle('on', free);
    }
    const streak = state.jackpotState.lossStreak || 0;
    const sp = root.querySelector('#jpStreakPill');
    if (sp) { sp.textContent = `연속 꽝 ${streak} / ${LOSS_CEILING}`; sp.classList.toggle('hot', streak >= LOSS_CEILING - 1); }
    const tk = state.jackpotTicket('spin');
    const tp = root.querySelector('#jpTicketPill');
    if (tp) { tp.textContent = `무료 티켓 ×${tk}`; tp.classList.toggle('on', tk > 0); }
    const btn = root.querySelector('#jpSpinBtn');
    if (btn) {
      const st = spinCostState();
      btn.disabled = st.disabled;
      btn.dataset.mode = st.mode;
      btn.innerHTML = busy ? `<span class="en">SPINNING…</span><small>릴이 돌아가는 중…</small>` : `<span class="en">${icon('bolt', 15)} ${esc(st.label)}</span><small class="en">${esc(st.sub)}</small>`;
    }
    // ticket / voucher strip
    const bar = root.querySelector('#jpTicketBar');
    if (bar) {
      const t = state.jackpotState.tickets;
      const items = [];
      if (t.spin > 0) items.push(`<span class="jp-ticket">${icon('bolt', 11)} 무료 스핀 티켓 <b class="tabular">×${t.spin}</b></span>`);
      if (t.discount > 0) items.push(`<span class="jp-ticket">${icon('shop', 11)} 상점 10% 할인 쿠폰 <b class="tabular">×${t.discount}</b></span>`);
      if (t.minigame > 0) items.push(`<span class="jp-ticket">${icon('dice', 11)} 미니게임 무료 패스 <b class="tabular">×${t.minigame}</b></span>`);
      if (t.skin > 0) items.push(`<button type="button" class="jp-ticket jp-voucher" data-act="redeem-skin">${icon('gift', 11)} 스킨 교환권 <b class="tabular">×${t.skin}</b> · 사용</button>`);
      bar.innerHTML = items.join('');
    }
    const replay = root.querySelector('#jpReplayBtn');
    if (replay) replay.disabled = busy || !lastSpin;
    if (lastTierId) {
      const r = root.querySelector('#jpResult');
      if (r && !r.classList.contains('show')) { /* keep hidden between spins */ }
    }
  }

  function setResult(tier, extras = {}) {
    const el = root.querySelector('#jpResult');
    if (!el) return;
    const win = tier && tier.chips > 0;
    if (resultHideTimer) { clearTimeout(resultHideTimer); resultHideTimer = null; }
    el.className = `jp-result show ${win ? 'win ' + (tier.level >= 4 ? 'big' : tier.level >= 3 ? 'mid' : 'small') : 'lose'}`;
    const bonusTxt = [];
    const titleTier = !!(tier && typeof tier.bonus === 'string' && tier.bonus.startsWith('title:'));
    if (tier && tier.bonusText && win && !titleTier) bonusTxt.push(tier.bonusText);
    if (extras.titleNew) bonusTxt.push(`한정 칭호 ‘${extras.titleName || ''}’ 획득!`);
    else if (extras.titleOwned) bonusTxt.push(`한정 칭호 ‘${extras.titleName || ''}’ 이미 보유`);
    if (extras.skin) bonusTxt.push('스킨 교환권 1장 획득 — 도감/진열장에서 사용');
    if (extras.ceiling) bonusTxt.push(`${LOSS_CEILING}연속 꽝 천장 보너스 — 무료 스핀 티켓 1장 지급!`);
    el.innerHTML = `<div class="jpr-card">
      <div class="jpr-combo en">${tier.kind === 'loss' ? '<span class="jpr-sym">꽝</span>' : `<span class="jpr-sym">${esc(tier.combo)}</span>`}</div>
      <div class="jpr-en en">${esc(tier.en)}</div>
      <div class="jpr-kr">${esc(tier.kr)}</div>
      <div class="jpr-chips tabular">${win ? `+${fmt(tier.chips)} CHIPS` : '+0 CHIPS'}</div>
      ${bonusTxt.length ? `<div class="jpr-bonus">${bonusTxt.map((b) => `<span>${icon('gift', 11)} ${esc(b)}</span>`).join('')}</div>` : ''}
    </div>`;
    // banners fade out by themselves so the reels stay readable (big wins stay longer)
    const hideScale = Math.max(0.1, (globalThis.__BLUFF_QA__ && Number(globalThis.__BLUFF_QA__.jpTimeScale)) || 1);
    resultHideTimer = setTimeout(() => { if (scope.alive && el) el.classList.remove('show'); resultHideTimer = null; }, (tier.level >= 4 ? 5200 : 3400) / hideScale);
  }

  function flashStage(kind) {
    const fl = root.querySelector('#jpFlash');
    if (!fl) return;
    fl.className = `jp-flash ${kind}`;
    void fl.offsetWidth;
    fl.classList.add('go');
    setTimeout(() => fl.classList.remove('go'), 900);
  }

  /* ---------- spin flow ---------- */
  async function doSpin(source = 'auto') {
    if (busy) return;
    if (source === 'auto') {
      if (state.jackpotFreeAvailable()) source = 'free';
      else if (state.jackpotTicket('spin') > 0) source = 'ticket';
      else if (state.chips >= SPIN_COST) source = 'paid';
      else { toast(`칩이 부족해요 — 스핀 1회 ${fmt(SPIN_COST)} CHIPS`, 'warn', 1900); try { audio.error(); } catch (_) {} return; }
    }
    if (source === 'replay') {
      if (!lastSpin) return;
    }
    busy = true;
    paint();
    const resultEl = root.querySelector('#jpResult');
    if (resultEl) resultEl.className = 'jp-result';
    let reels, tier, paid = 0;
    if (source === 'replay') {
      reels = lastSpin.reels.slice();
      tier = TIER_BY_ID[lastSpin.tierId] || evaluateReels(reels);
    } else {
      // payment
      if (source === 'free') state.consumeJackpotFree();
      else if (source === 'ticket') state.useJackpotTicket('spin');
      else if (source === 'paid') { paid = state.take(SPIN_COST); }
      reels = (forceNextReels && forceNextReels.length === 3) ? forceNextReels.slice() : spinReels();
      forceNextReels = null;
      tier = evaluateReels(reels);
    }
    paint();

    // run the 3D show (or a timed fallback when WebGL is unavailable)
    let stopCount = 0;
    let finalStopAt = performance.now() + 2400;
    const pair = reels[0] === reels[1];
    const strong = pair && reels[0] === 'seven';
    const total3 = 250 + (pair ? (strong ? 2950 : 2450) : 2050) + 350; // last reel stop + settle
    const startedAt = performance.now();
    try { audio.jackpotLever(); } catch (_) {}
    try { audio.jackpotSpinStart && setTimeout(() => { try { if (!sceneDone()) audio.jackpotSpinStart(); } catch (_) {} }, 160); } catch (_) {}
    let stopped1 = false, stopped2 = false, stopped3 = false;
    let tickTimer = null;
    const sceneDone = () => stopCount >= 3;
    if (scene && scene.ready) {
      scene.revealReels(reels, {
        onReelStop: (i) => {
          stopCount += 1;
          try { audio.jackpotStop(i); } catch (_) {}
          if (i === 0) stopped1 = true;
          if (i === 1) stopped2 = true;
          if (i === 2) { stopped3 = true; try { audio.jackpotSpinStop(0.12); } catch (_) {} }
        },
      });
      // suspense tick while the 3rd reel crawls (pair)
      if (pair) {
        tickTimer = setInterval(() => {
          if (stopped3) { clearInterval(tickTimer); return; }
          if (stopped1 && stopped2) { try { audio.jackpotTick(); } catch (_) {} }
        }, strong ? 190 : 260);
      }
      // wait until all reels stopped (safety timeout)
      const t0 = performance.now();
      const waitLimit = 7000 / Math.max(0.1, (globalThis.__BLUFF_QA__ && Number(globalThis.__BLUFF_QA__.jpTimeScale)) || 1);
      while (!sceneDone() && performance.now() - t0 < waitLimit && scope.alive) {
        await new Promise((r) => setTimeout(r, 60));
      }
      try { audio.jackpotSpinStop(0.1); } catch (_) {}
    } else {
      // fallback: timed reveal without WebGL
      try { audio.jackpotSpinStart(); } catch (_) {}
      await new Promise((r) => setTimeout(r, 900)); if (!scope.alive) return;
      try { audio.jackpotStop(0); } catch (_) {}
      await new Promise((r) => setTimeout(r, 620)); if (!scope.alive) return;
      try { audio.jackpotStop(1); } catch (_) {}
      await new Promise((r) => setTimeout(r, 700)); if (!scope.alive) return;
      if (pair) { for (let k = 0; k < 4; k++) { try { audio.jackpotTick(); } catch (_) {} await new Promise((r) => setTimeout(r, 220)); } }
      try { audio.jackpotStop(2); audio.jackpotSpinStop(0.1); } catch (_) {}
    }
    if (tickTimer) clearInterval(tickTimer);
    if (!scope.alive) return;
    await new Promise((r) => setTimeout(r, 220));
    if (!scope.alive) return;

    // ---- settle rewards (never on admin replay) ----
    let extras = { ceiling: false };
    if (source !== 'replay') {
      const win = tier.chips || 0;
      try {
        state.jackpotResolve({ bet: 0, win, note: `JACKPOT 777 · ${tier.en}${win ? ` +${fmt(win)} CHIPS` : ''}` });
      } catch (_) {}
      const bonus = applyTierBonus(state, tier);
      extras = Object.assign(extras, bonus);
      if (bonus.title) {
        const it = state.profile.shop.owned.title.includes(bonus.title);
        extras.titleNew = !!bonus.titleNew;
        extras.titleOwned = !bonus.titleNew && it;
        extras.titleName = (shopItem('title', bonus.title) || {}).name || '';
      }
      const jp = state.jackpotState;
      if (tier.kind === 'loss') {
        jp.lossStreak = (Number(jp.lossStreak) || 0) + 1;
        if (jp.lossStreak >= LOSS_CEILING) {
          jp.lossStreak = 0;
          state.addJackpotTicket('spin', 1);
          extras.ceiling = true;
        }
      } else {
        jp.lossStreak = 0;
      }
      jp.lastResult = { reels: reels.slice(), tierId: tier.id, chips: win, at: Date.now() };
      state.save();
      state.emit();
      lastSpin = { reels: reels.slice(), tierId: tier.id, chips: win, at: Date.now() };
      lastTierId = tier.id;
    }

    // ---- presentation ----
    if (tier.chips > 0) {
      if (scene && scene.ready) scene.flashWin(tier.level || 1);
      flashStage(tier.level >= 4 ? 'gold' : 'warm');
      try { audio.jackpotWin(tier.level || 1); } catch (_) {}
      try { fx.float(`+${fmt(tier.chips)} CHIPS`, fx.w / 2, fx.h * 0.36, { color: tier.level >= 4 ? '#ffe27a' : '#ffe1a1', size: tier.level >= 4 ? 34 : 24 }); } catch (_) {}
      if (tier.level >= 4) { try { fx.flash('gold'); } catch (_) {} }
    } else {
      try { audio.jackpotLose(); } catch (_) {}
    }
    if (extras.ceiling) { try { audio.jackpotTicket(); toast('5연속 꽝 천장 보너스! 무료 스핀 티켓 +1', 'gold', 2600); } catch (_) {} }
    setResult(tier, extras);
    busy = false;
    paint();
  }

  /* ---------- prize table modal ---------- */
  function openTable() {
    try { audio.click(); } catch (_) {}
    const rows = paytableWithOdds().map((t) => `<tr class="${t.kind === 'loss' ? 'loss' : 'tier t' + t.level}">
      <td class="jt-combo en">${esc(t.combo)}</td>
      <td class="jt-name"><b>${esc(t.en)}</b><small>${esc(t.kr)}</small></td>
      <td class="jt-prob tabular">${fmtProb(t.prob)}</td>
      <td class="jt-chips tabular">${t.chips ? '+' + fmt(t.chips) : '0'}</td>
      <td class="jt-bonus">${esc(t.bonusText || '—')}</td>
    </tr>`).join('');
    const ev = expectedReturn();
    openModal({
      title: 'PRIZE TABLE <span class="modal-kr">잭팟 777 당첨표</span>',
      sub: `12종 조합 · 7·7·7 약 ${fmtProb(tierProbability(TIER_BY_ID.triple_seven))} · 유료 스핀 기대 회수 ${evPercent().toFixed(1)}% (${fmt(Math.round(ev))} / ${fmt(SPIN_COST)} CHIPS)`,
      html: `<div class="jp-table-wrap">
        <table class="jp-table" id="jpPrizeTable">
          <thead><tr><th>조합</th><th>당첨</th><th>확률</th><th>칩</th><th>추가 보상</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
        <div class="jp-ceiling">
          <span class="jpc-k en">LOSS CEILING · 5연속 꽝 천장</span>
          <span class="jpc-v">연속 꽝 <b class="tabular">${state.jackpotState.lossStreak || 0} / ${LOSS_CEILING}</b> — 5회 연속 꽝이면 무료 스핀 티켓 1장 자동 지급!</span>
        </div>
        <p class="jp-table-note">${icon('shield', 12)} 무료 스핀 1회는 매일 00:00 KST 초기화 · 무료 스핀 티켓이 있으면 10,000 칩보다 먼저 사용됩니다 · 100% 가상 칩 전용</p>
      </div>`,
      panelCls: 'modal-jp-table',
      dismissible: true,
      actions: [{ label: '닫기', cls: 'btn-gold' }],
    });
  }

  /* ---------- events ---------- */
  scope.on(root, 'click', (e) => {
    try { audio.unlock(); } catch (_) {}
    const act = e.target.closest('[data-act]');
    const id = act ? act.getAttribute('data-act') : null;
    if (e.target.closest('#jpSpinBtn')) { try { audio.click(); } catch (_) {} doSpin('auto'); return; }
    if (id === 'back') { try { audio.click(); } catch (_) {} ctx.go('#/lobby'); return; }
    if (id === 'table') { openTable(); return; }
    if (id === 'replay') { doSpin('replay'); return; }
    if (id === 'redeem-skin') {
      try { audio.click(); } catch (_) {}
      const r = state.redeemSkinVoucher();
      if (r && r.ok) {
        if (r.altChips) toast(`모든 스킨 보유 — 대체 보상 +${fmt(r.altChips)} CHIPS!`, 'gold', 2600);
        else toast(`스킨 교환권 사용 — ‘${r.name}’ 획득!`, 'gold', 2600);
        try { audio.purchaseSfx(); audio.coinCascade(4, 0.06); } catch (_) {}
      } else toast('사용할 스킨 교환권이 없어요.', 'info', 1500);
      paint();
      return;
    }
  });
  const unsub = state.subscribe(() => { if (scope.alive && !busy) paint(); });
  scope.add(unsub);

  paint();
  return {
    name: 'jackpot',
    destroy() {
      try { audio.jackpotSpinStop(0.05); } catch (_) {}
      try { scene && scene.dispose(); } catch (_) {}
      scene = null;
      try { if (window.__JP_SCENE__) delete window.__JP_SCENE__; } catch (_) {}
      scope.destroy();
    },
    debug() {
      return {
        screen: 'jackpot',
        busy,
        chips: state.chips,
        freeAvailable: state.jackpotFreeAvailable(),
        tickets: Object.assign({}, state.jackpotState.tickets),
        lossStreak: state.jackpotState.lossStreak || 0,
        lastSpin: lastSpin ? JSON.parse(JSON.stringify(lastSpin)) : null,
        lastTierId,
        isAdmin: !!state.isAdmin,
        scene3d: scene ? { ready: !!scene.ready, errors: scene.errors || [], reels: scene.reels.map((r) => +((r.group.rotation.x % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2)).toFixed(3)), leverAngle: +(scene.leverAngle || 0).toFixed(3), spinning: scene.reels.some((r) => !!r.spin), mid: scene.mid, dpr: scene.renderer ? scene.renderer.getPixelRatio() : null } : { ready: false, fallback: true },
      };
    },
    qaForceReels(reels) { forceNextReels = Array.isArray(reels) ? reels.slice(0, 3) : null; return forceNextReels; },
    qaSpin(reels, source) { if (reels) forceNextReels = reels.slice(0, 3); return doSpin(source || 'auto'); },
    qaOpenTable: openTable,
    qaSetLast(reels, tierId, chips) { lastSpin = { reels: reels.slice(), tierId: tierId || evaluateReels(reels).id, chips: chips || 0, at: Date.now() }; paint(); return true; },
  };
}
