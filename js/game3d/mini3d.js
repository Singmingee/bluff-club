// BLUFF CLUB v2.5 — 3D minigame stages: real 52-card GLB (4 deck themes) + Colt Python .357 revolver with built-in animations
import * as THREE from '../../assets/vendor/three.module.js';
import { GLTFLoader } from '../../assets/vendor/GLTFLoader.js';
import { secondaryDprCap } from './quality.js?v=3.5.5';

const ASSET_BASE = new URL('../../assets/3d/', import.meta.url).href;

let CARDS_PROMISE = null;
function loadCardsScene() {
  if (!CARDS_PROMISE) CARDS_PROMISE = new GLTFLoader().loadAsync(ASSET_BASE + 'playing_cards_52.glb').then((g) => g.scene);
  return CARDS_PROMISE;
}

// v2.7.1 #34374 — RAZOR-SHARP Hi-Low cards: the 208-card 4096/2048 atlas gave each card only ~75×136 px
// (blurry on iPad retina). Now every visible card (slot 0/1 only) gets its own freshly generated 512×716 texture
// from the CC0 vector deck (assets/cards/*.svg, Wikimedia Commons public domain) recolored into the 4 deck themes.
// Only 2 textures live at a time (2 × 1.4 MB ≈ 3 MB VRAM vs 16–67 MB atlas); previous card texture is disposed at once.
const CARD_SVG_BASE = new URL('../../assets/cards/', import.meta.url).href;
const CARD_FACE_W = 512, CARD_FACE_H = 716;
const CARD_SVG_PROMISES = new Map();
function cardSvgFile(cardName) {
  const m = /^([a-z0-9]+)_of_([a-z]+)$/.exec(String(cardName || ''));
  if (!m) return null;
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  return `${cap(m[1])}_of_${cap(m[2])}.svg`;
}
function loadCardSvg(cardName) {
  if (CARD_SVG_PROMISES.has(cardName)) return CARD_SVG_PROMISES.get(cardName);
  const p = new Promise((resolve, reject) => {
    const file = cardSvgFile(cardName);
    if (!file) { reject(new Error('bad card ' + cardName)); return; }
    const img = new Image();
    try { img.decoding = 'async'; } catch (_) {}
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('card svg failed: ' + file));
    img.src = CARD_SVG_BASE + file;
  });
  CARD_SVG_PROMISES.set(cardName, p);
  return p;
}
// v3.2.1 #36859: 4 CARD SKIN themes — 512×716 individual textures (52 fronts + back per theme) cut straight from the
// user's original deck atlas (orig_cards_atlas.png from playing_cards_52.glb), mirrored back to upright.
// Extracted by tools/v321_extract_cards.py (no code-drawn cards).
const CARD_HD_BASE = new URL('../../assets/cards/hd/', import.meta.url).href;
const CARD_HD_DIR = { simple: 'classic', fantasy: 'fantasy', anime: 'anime', cyberpunk: 'cyberpunk' };
const CARD_HD_PROMISES = new Map();
function cardHdFile(cardName) {
  const m = /^([a-z0-9]+)_of_([a-z]+)$/.exec(String(cardName || ''));
  if (!m) return null;
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  return `${cap(m[1])}_of_${cap(m[2])}.webp`;
}
function loadCardHdImage(dir, file) {
  const key = `${dir}/${file}`;
  if (CARD_HD_PROMISES.has(key)) return CARD_HD_PROMISES.get(key);
  const p = new Promise((resolve, reject) => {
    const img = new Image();
    try { img.decoding = 'async'; } catch (_) {}
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('card hd failed: ' + key));
    img.src = CARD_HD_BASE + key + '?v=3.5.5'; // v3.2.1: bust the stale cached iPad card skin
  });
  CARD_HD_PROMISES.set(key, p);
  return p;
}
// legacy recolor palette (only used as an emergency fallback if an HD texture fails to load)
const CARD_THEME_PALETTES = {
  fantasy: { bg: [216, 195, 154], ink: [58, 42, 26], red: [122, 44, 36] },     // VINTAGE PARCHMENT — sepia + wine
  anime: { bg: [244, 227, 224], ink: [42, 22, 34], red: [176, 30, 78] },       // ROSE NOIR — ivory pink + deep rose
  cyberpunk: { bg: [6, 10, 20], ink: [63, 227, 255], red: [255, 63, 143] },    // DARK CYBER — obsidian + neon cyan/magenta
};

function baseStage(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, secondaryDprCap())); // v2.7 #34175: iPad DPR cap 1.5 (v3.2.3: low 등급 1.0)
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.22;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.domElement.className = 'mini3d-canvas';
  container.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  {
    const c = document.createElement('canvas'); c.width = 64; c.height = 64; const g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 34, 2, 32, 34, 48); gr.addColorStop(0, '#17191d'); gr.addColorStop(0.55, '#0a0b0d'); gr.addColorStop(1, '#030304');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; scene.background = t;
  }
  scene.fog = new THREE.FogExp2(0x050506, 0.07);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.05, 50);
  scene.add(new THREE.HemisphereLight('#8894ad', '#141210', 0.6));
  const key = new THREE.SpotLight('#ffe4c0', 80, 16, 0.8, 0.75, 2);
  key.position.set(-1.2, 2.5, 2.0); key.castShadow = true; key.shadow.mapSize.set(512, 512); // v2.7 #34175: lighter shadow map key.shadow.bias = -0.0005;
  scene.add(key, key.target);
  const rim = new THREE.SpotLight('#8fb6ff', 42, 14, 0.75, 0.8, 2);
  rim.position.set(1.8, 1.6, -1.6);
  scene.add(rim, rim.target);
  const fill = new THREE.PointLight('#ffc9a0', 3.2, 8, 2);
  fill.position.set(0.4, 0.8, 1.6);
  scene.add(fill);
  // dark green felt round table
  const feltTex = (() => {
    const c = document.createElement('canvas'); c.width = 512; c.height = 512; const g = c.getContext('2d');
    const gr = g.createRadialGradient(256, 256, 30, 256, 256, 256); gr.addColorStop(0, '#1c3328'); gr.addColorStop(0.6, '#13251d'); gr.addColorStop(1, '#0a1410');
    g.fillStyle = gr; g.fillRect(0, 0, 512, 512);
    let sd = 7; const rnd = () => { sd = (sd * 1664525 + 1013904223) >>> 0; return sd / 4294967296; };
    for (let i = 0; i < 6000; i++) { g.fillStyle = rnd() < 0.5 ? 'rgba(0,0,0,0.1)' : 'rgba(190,225,200,0.045)'; g.fillRect(rnd() * 512, rnd() * 512, 1, 1); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const felt = new THREE.Mesh(new THREE.CircleGeometry(1.75, 56), new THREE.MeshStandardMaterial({ map: feltTex, roughness: 0.95, metalness: 0.02, emissive: 0x07130d, emissiveIntensity: 0.3 }));
  felt.rotation.x = -Math.PI / 2; felt.receiveShadow = true; scene.add(felt);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.68, 0.045, 10, 56), new THREE.MeshStandardMaterial({ color: 0xa8864e, metalness: 0.9, roughness: 0.3, emissive: 0x3a2a0e, emissiveIntensity: 0.4 }));
  ring.rotation.x = Math.PI / 2; ring.position.y = 0.01; scene.add(ring);
  return { renderer, scene, camera, key, rim, fill, felt, feltTex, ring, bgTex: scene.background };
}

// v3.5.3 (#39271): free the stage-owned GPU resources (felt/ring/bg texture + shadow map) on destroy.
// (Disposing only the renderer left these to linger until the context was lost.)
function disposeStageAssets(st) {
  const d = (x) => { try { if (x && typeof x.dispose === 'function') x.dispose(); } catch (_) {} };
  try { if (st.felt) { d(st.felt.geometry); d(st.felt.material); } } catch (_) {}
  try { d(st.feltTex); } catch (_) {}
  try { if (st.ring) { d(st.ring.geometry); d(st.ring.material); } } catch (_) {}
  try { d(st.bgTex); } catch (_) {}
  try { if (st.key && st.key.shadow && st.key.shadow.map) d(st.key.shadow.map); } catch (_) {}
}

// v2.7 #33782 — theme-specific card back artwork (logical 128×176, drawn at 4× scale)
export function drawCardBack(g, theme = 'simple') {
  const W = 128, H = 176;
  const gold = '#e0bd6e';
  if (theme === 'fantasy') {
    // VINTAGE PARCHMENT — aged sepia leather + burgundy medallion + antique gold corner frame
    const bg = g.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#d8c39a'); bg.addColorStop(0.5, '#c2a878'); bg.addColorStop(1, '#a98d5f');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    let sd = 11; const rnd = () => { sd = (sd * 1664525 + 1013904223) >>> 0; return sd / 4294967296; };
    for (let i = 0; i < 500; i++) { g.fillStyle = rnd() < 0.5 ? 'rgba(70,45,20,0.06)' : 'rgba(255,240,210,0.08)'; g.fillRect(rnd() * W, rnd() * H, 1.4, 1.4); }
    g.strokeStyle = '#7a5a2a'; g.lineWidth = 5; g.strokeRect(4, 4, W - 8, H - 8);
    g.strokeStyle = 'rgba(122,90,42,0.85)'; g.lineWidth = 1.5; g.strokeRect(10, 10, W - 20, H - 20);
    // diamond lattice
    g.strokeStyle = 'rgba(110,70,40,0.28)'; g.lineWidth = 1;
    for (let i = -H; i < W + H; i += 14) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + H, H); g.stroke(); g.beginPath(); g.moveTo(i + H, 0); g.lineTo(i, H); g.stroke(); }
    // medieval medallion
    g.fillStyle = '#5a1a1e'; g.beginPath(); g.arc(64, 88, 30, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#c9a24e'; g.lineWidth = 3; g.beginPath(); g.arc(64, 88, 27, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = 'rgba(201,162,78,0.7)'; g.lineWidth = 1.2; g.beginPath(); g.arc(64, 88, 21, 0, Math.PI * 2); g.stroke();
    g.fillStyle = '#e8c977'; g.beginPath();
    g.moveTo(64, 72); g.lineTo(76, 88); g.lineTo(64, 104); g.lineTo(52, 88); g.closePath(); g.fill();
    g.fillStyle = '#5a1a1e'; g.beginPath(); g.arc(64, 88, 5, 0, Math.PI * 2); g.fill();
    // corner flourishes
    for (const [cx, cy] of [[10, 10], [118, 10], [10, 166], [118, 166]]) {
      g.strokeStyle = '#7a5a2a'; g.lineWidth = 2;
      g.beginPath(); g.arc(cx + (cx < 64 ? 6 : -6), cy + (cy < 88 ? 6 : -6), 5, 0, Math.PI * 2); g.stroke();
    }
    return;
  }
  if (theme === 'anime') {
    // ROSE NOIR — ivory silk + deep rose damask + gold foil medallion
    const bg = g.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#f4ece4'); bg.addColorStop(0.5, '#ead8d6'); bg.addColorStop(1, '#d8bfc4');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    g.strokeStyle = '#b98a4a'; g.lineWidth = 4; g.strokeRect(4, 4, W - 8, H - 8);
    g.strokeStyle = 'rgba(150,90,100,0.6)'; g.lineWidth = 1.2; g.strokeRect(9.5, 9.5, W - 19, H - 19);
    // damask rose pattern
    g.fillStyle = 'rgba(160,32,78,0.16)';
    for (let y = 18; y < H - 8; y += 24) for (let x = 16 + ((Math.floor(y / 24) % 2) ? 12 : 0); x < W - 8; x += 24) {
      g.beginPath(); g.arc(x, y, 4.2, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(x + 5, y - 4, 2.6, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(x - 5, y - 4, 2.6, 0, Math.PI * 2); g.fill();
    }
    // rose medallion
    g.fillStyle = '#5c1228'; g.beginPath(); g.arc(64, 88, 31, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#d8ae62'; g.lineWidth = 3; g.beginPath(); g.arc(64, 88, 28, 0, Math.PI * 2); g.stroke();
    g.fillStyle = '#e8c783';
    for (let k = 0; k < 6; k++) { const ang = (k / 6) * Math.PI * 2; g.beginPath(); g.ellipse(64 + Math.cos(ang) * 10, 88 + Math.sin(ang) * 10, 8.5, 4.6, ang, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = '#a81e4e'; g.beginPath(); g.arc(64, 88, 6, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#d8ae62'; g.lineWidth = 1.4; g.beginPath(); g.arc(64, 88, 33, 0, Math.PI * 2); g.stroke();
    // corner petals
    g.fillStyle = '#a81e4e';
    for (const [cx, cy, a] of [[11, 11, 0], [117, 11, Math.PI / 2], [117, 165, Math.PI], [11, 165, -Math.PI / 2]]) {
      g.save(); g.translate(cx, cy); g.rotate(a); g.beginPath(); g.ellipse(5, 5, 6, 2.6, Math.PI / 4, 0, Math.PI * 2); g.fill(); g.restore();
    }
    return;
  }
  if (theme === 'cyberpunk') {
    // DARK CYBER — obsidian black + neon cyan/magenta circuit frame
    const bg = g.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#0a0d15'); bg.addColorStop(0.55, '#06080e'); bg.addColorStop(1, '#0d0a16');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    // fine grid
    g.strokeStyle = 'rgba(60,240,255,0.08)'; g.lineWidth = 0.6;
    for (let x = 0; x <= W; x += 8) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
    for (let y = 0; y <= H; y += 8) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    // neon frame
    g.strokeStyle = '#2ee6ff'; g.lineWidth = 2.4; g.shadowColor = '#2ee6ff'; g.shadowBlur = 8; g.strokeRect(5, 5, W - 10, H - 10);
    g.shadowBlur = 0;
    g.strokeStyle = 'rgba(255,63,127,0.85)'; g.lineWidth = 1.2; g.strokeRect(10, 10, W - 20, H - 20);
    // circuit traces
    g.strokeStyle = '#2ee6ff'; g.lineWidth = 1.4; g.shadowColor = '#2ee6ff'; g.shadowBlur = 5;
    const traces = [[16, 26, 46, 26, 54, 34], [112, 30, 86, 30, 76, 40], [14, 148, 40, 148, 50, 138], [114, 146, 90, 146, 78, 136], [64, 20, 64, 40], [64, 156, 64, 136]];
    for (const t of traces) { g.beginPath(); g.moveTo(t[0], t[1]); g.lineTo(t[2], t[3]); g.lineTo(t[4], t[5]); g.stroke(); g.beginPath(); g.arc(t[4], t[5], 2.2, 0, Math.PI * 2); g.fillStyle = '#ff3f7f'; g.fill(); }
    g.shadowBlur = 0;
    // hex emblem
    g.save(); g.translate(64, 88);
    g.strokeStyle = '#ff3f7f'; g.lineWidth = 2.6; g.shadowColor = '#ff3f7f'; g.shadowBlur = 10;
    g.beginPath(); for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2 - Math.PI / 2; const x = Math.cos(a) * 27, y = Math.sin(a) * 27; if (k === 0) g.moveTo(x, y); else g.lineTo(x, y); } g.closePath(); g.stroke();
    g.strokeStyle = '#2ee6ff'; g.shadowColor = '#2ee6ff'; g.lineWidth = 2; g.beginPath(); for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2 - Math.PI / 2; const x = Math.cos(a) * 18, y = Math.sin(a) * 18; if (k === 0) g.moveTo(x, y); else g.lineTo(x, y); } g.closePath(); g.stroke();
    g.fillStyle = '#e8faff'; g.shadowBlur = 0; g.beginPath(); g.arc(0, 0, 4.5, 0, Math.PI * 2); g.fill();
    g.restore();
    return;
  }
  // CLASSIC (simple) — navy leather + gold lattice + spade medallion
  g.fillStyle = '#0f1b33'; g.fillRect(0, 0, W, H);
  g.strokeStyle = '#c9a45a'; g.lineWidth = 7; g.strokeRect(7, 7, W - 14, H - 14);
  g.strokeStyle = 'rgba(201,164,90,.5)'; g.lineWidth = 3;
  for (let i = -H; i < W; i += 18) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + H, H); g.stroke(); g.beginPath(); g.moveTo(i + H, 0); g.lineTo(i, H); g.stroke(); }
  g.fillStyle = '#0f1b33'; g.beginPath(); g.arc(64, 88, 30, 0, Math.PI * 2); g.fill();
  g.strokeStyle = gold; g.lineWidth = 3; g.beginPath(); g.arc(64, 88, 26, 0, Math.PI * 2); g.stroke();
  g.fillStyle = gold; g.beginPath(); g.moveTo(64, 72); g.bezierCurveTo(74, 82, 79, 88, 79, 94); g.bezierCurveTo(79, 100, 73, 102, 69, 99); g.lineTo(66, 106); g.lineTo(62, 106); g.lineTo(59, 99); g.bezierCurveTo(55, 102, 49, 100, 49, 94); g.bezierCurveTo(49, 88, 54, 82, 64, 72); g.closePath(); g.fill();
}

export class CardStage {
  constructor(container, { theme = 'simple' } = {}) {
    this.container = container;
    this.theme = theme;
    this.destroyed = false;
    this.ready = false;
    this._cards = new Map();
    const b = baseStage(container);
    Object.assign(this, b);
    this.camera.position.set(0, 0.86, 2.02);
    this.camera.lookAt(0, 0.84, 0);
    this.holder = new THREE.Group();
    this.scene.add(this.holder);
    this.resize();
    // v3.4.1 perf: keep a bound handler so destroy() really removes it (anonymous listener kept the whole stage alive)
    this._onResize = () => { if (!this.destroyed) this.resize(); };
    window.addEventListener('resize', this._onResize);
    this._last = performance.now();
    this._dirty = true;
    this._init();
  }

  async _init() {
    try {
      const src = await loadCardsScene();
      if (this.destroyed) return;
      // v2.7.1 #34374: keep ONLY geometry + each card's front-face UV rect. The shared 208-card atlas texture is
      // disposed right after (it is never sampled again — faces are drawn from the 512×716 per-card textures).
      const byName = new Map();
      const uvRects = new Map();
      const atlasMaps = new Set();
      src.updateMatrixWorld(true);
      src.traverse((o) => {
        if (!o.isMesh) return;
        try {
          const ms = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of ms) { if (m && m.map) atlasMaps.add(m.map); }
        } catch (_) {}
        const nm = `${o.parent ? o.parent.name : ''}`;
        const m = nm.match(/^(anime|cyberpunk|fantasy|simple)_(.+_of_.+)$/);
        if (!m) return;
        const key = `${m[1]}|${m[2]}`;
        const geo = o.geometry;
        byName.set(key, geo);
        const uv = geo && geo.attributes && geo.attributes.uv;
        const pos = geo && geo.attributes && geo.attributes.position;
        if (uv && pos) {
          let u0 = Infinity, v0 = Infinity, u1 = -Infinity, v1 = -Infinity, n = 0;
          for (let i = 0; i < uv.count; i++) {
            if (pos.getZ(i) > 0.0003) { // front face only (the back face is hidden by the card-back plane)
              const u = uv.getX(i), v = uv.getY(i);
              if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v; n++;
            }
          }
          if (n > 0 && u1 > u0 && v1 > v0) uvRects.set(key, { u0, v0, u1, v1 });
        }
      });
      this._cardMeshes = byName;
      this._uvRects = uvRects;
      for (const t of atlasMaps) { try { t.dispose(); } catch (_) {} }
    } catch (e) { console.warn('[CARDS] load failed', e); }
    this.ready = true;
    if (!this.holder.children.length) this.showBack(0); // idle: one face-down deck card on the felt
    this._raf = requestAnimationFrame(() => this._loop());
  }

  resize() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    this._dirty = true;
  }

  _instantiate(cardName, theme) {
    const geo = this._cardMeshes && this._cardMeshes.get(`${theme}|${cardName}`);
    if (!geo) return null;
    // v2.7.1 #34374: the card face material is assigned per card (512×716 texture) — placeholder until it arrives.
    if (!this._placeholderMat) {
      this._placeholderMat = new THREE.MeshStandardMaterial({ color: 0xe9e4d8, roughness: 0.78, metalness: 0.0, side: THREE.DoubleSide, envMapIntensity: 0.5 });
    }
    const g = new THREE.Group();
    const m2 = new THREE.Mesh(geo, this._placeholderMat);
    m2.castShadow = true; m2.receiveShadow = false;
    g.add(m2);
    g.updateMatrixWorld(true);
    const bb = new THREE.Box3().setFromObject(g);
    const sz = bb.getSize(new THREE.Vector3());
    // orient: card lies in XY? use longest two dims as the face; thin axis toward camera
    if (sz.z > Math.min(sz.x, sz.y) * 1.2) g.rotation.x = -Math.PI / 2; // lay flat → face camera upright
    g.updateMatrixWorld(true);
    const bb2 = new THREE.Box3().setFromObject(g);
    const s2 = bb2.getSize(new THREE.Vector3());
    // portrait card: long axis vertical (if the mesh is authored landscape, spin it in-plane)
    const g2 = new THREE.Group();
    g2.add(g);
    if (s2.x > s2.y * 1.12) g2.rotation.z = Math.PI / 2;
    g2.updateMatrixWorld(true);
    const s2b = new THREE.Box3().setFromObject(g2).getSize(new THREE.Vector3());
    const height = 0.52;
    const k = height / Math.max(1e-6, Math.max(s2b.x, s2b.y, s2b.z));
    g2.scale.multiplyScalar(k);
    g2.updateMatrixWorld(true);
    const bb3 = new THREE.Box3().setFromObject(g2);
    const c = bb3.getCenter(new THREE.Vector3());
    g2.position.sub(c);
    const wrap = new THREE.Group();
    wrap.add(g2);
    return wrap;
  }

  // v3.2 #36407: draw the theme's own 512×716 HD card artwork (4 distinct designs, upright, razor sharp).
  async _makeCardTexture(cardName) {
    const cv = document.createElement('canvas');
    cv.width = CARD_FACE_W; cv.height = CARD_FACE_H;
    const g = cv.getContext('2d');
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    const dir = CARD_HD_DIR[this.theme] || 'classic';
    const hdFile = cardHdFile(cardName);
    let usedHd = false;
    try {
      if (!hdFile) throw new Error('bad hd card name ' + cardName);
      const img = await loadCardHdImage(dir, hdFile);
      g.fillStyle = dir === 'cyberpunk' ? '#06080d' : '#fbf8f0'; g.fillRect(0, 0, CARD_FACE_W, CARD_FACE_H);
      g.drawImage(img, 0, 0, CARD_FACE_W, CARD_FACE_H);
      usedHd = true;
    } catch (e) {
      console.warn('[CARDS] HD texture fallback', cardName, e && e.message ? e.message : e);
    }
    if (!usedHd) {
      try {
        const img = await loadCardSvg(cardName);
        g.fillStyle = '#ffffff'; g.fillRect(0, 0, CARD_FACE_W, CARD_FACE_H);
        g.drawImage(img, 0, 0, CARD_FACE_W, CARD_FACE_H);
        const pal = CARD_THEME_PALETTES[this.theme];
        if (pal) this._recolorCardCanvas(g, pal);
      } catch (e) {
        g.fillStyle = '#f4efe4'; g.fillRect(0, 0, CARD_FACE_W, CARD_FACE_H);
      }
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.flipY = false; // glTF UV rows start at the top of the atlas → match the canvas top row
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    try { tex.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy ? this.renderer.capabilities.getMaxAnisotropy() : 4); } catch (_) {}
    return tex;
  }
  _recolorCardCanvas(g, pal) {
    const W = CARD_FACE_W, H = CARD_FACE_H;
    const im = g.getImageData(0, 0, W, H);
    const d = im.data;
    const [br, bgc, bb] = pal.bg, [ir, ig, ib] = pal.ink, [rr, rg, rb] = pal.red;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i], gg = d[i + 1], bl = d[i + 2];
      const mn = gg < bl ? gg : bl;
      const aTot = 1 - mn / 255; // total ink coverage over the white paper
      if (aTot <= 0.004) { d[i] = br; d[i + 1] = bgc; d[i + 2] = bb; continue; }
      let aRed = (r - (gg + bl) / 2) / 255;
      if (aRed < 0) aRed = 0; else if (aRed > aTot) aRed = aTot;
      const aInk = aTot - aRed, aBg = 1 - aTot;
      d[i] = aBg * br + aInk * ir + aRed * rr;
      d[i + 1] = aBg * bgc + aInk * ig + aRed * rg;
      d[i + 2] = aBg * bb + aInk * ib + aRed * rb;
    }
    g.putImageData(im, 0, 0);
  }
  _disposeSlotTex(slot) {
    this._slotTex = this._slotTex || {};
    const cur = this._slotTex[slot];
    if (!cur) return;
    try { if (cur.tex) cur.tex.dispose(); } catch (_) {}
    try { if (cur.mat) cur.mat.dispose(); } catch (_) {}
    this._slotTex[slot] = null;
  }
  async _applyCardFace(wrap, cardName, slot, req) {
    let tex;
    try { tex = await this._makeCardTexture(cardName); } catch (_) { return false; }
    if (this.destroyed || !wrap.parent || (this._slotReq && this._slotReq[slot] !== req)) { try { tex.dispose(); } catch (_) {} return false; }
    const rect = this._uvRects && this._uvRects.get(`${this.theme}|${cardName}`);
    if (rect) {
      const du = rect.u1 - rect.u0, dv = rect.v1 - rect.v0;
      // v2.8: this card GLB is authored landscape with U running along the portrait length → after the +90° portrait
      // rotation the U axis is mirrored. Map U backwards (u' = (u1 - u)/du) so the face reads true orientation.
      tex.repeat.set(-1 / du, 1 / dv);
      tex.offset.set(rect.u1 / du, -rect.v0 / dv);
      tex.needsUpdate = true;
    }
    let mesh = null;
    wrap.traverse((o) => { if (!mesh && o.isMesh && o.material === this._placeholderMat) mesh = o; });
    if (!mesh) { try { tex.dispose(); } catch (_) {} return false; }
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.72, metalness: 0.0, side: THREE.DoubleSide, envMapIntensity: 0.5 });
    mesh.material = mat;
    this._slotTex = this._slotTex || {};
    this._slotTex[slot] = { tex, mat };
    this._dirty = true;
    return true;
  }

  _clear() {
    while (this.holder.children.length) { const c = this.holder.children[0]; this._disposeOwnGeo(c); this.holder.remove(c); }
  }

  // v3.5.3 (#39271): the card-back plane created per showBack() is stage-owned — free it when a slot is cleared.
  _disposeOwnGeo(wrap) {
    try {
      wrap.traverse((o) => { if (o.isMesh && o.userData && o.userData.own && o.geometry) o.geometry.dispose(); });
    } catch (_) {}
  }

  // v2.7 #33452: remove ONLY one slot's card — the other slot stays intact across consecutive hands
  slotInfo() {
    const out = [];
    for (const c of this.holder.children) {
      let meshes = 0; c.traverse((o) => { if (o.isMesh) meshes++; });
      out.push({ slot: c.userData ? c.userData.slot : null, meshes, rotY: +(c.rotation.y || 0).toFixed(2), x: +(c.position.x || 0).toFixed(2) });
    }
    return out;
  }

  // v2.7.1 #34374 QA: per-slot live card texture size (proves the 512×716 razor-sharp face + dispose)
  slotTexInfo() {
    const out = [];
    for (const c of this.holder.children) {
      const slot = c.userData ? c.userData.slot : null;
      const info = { slot: slot, card: null, texW: 0, texH: 0, texCount: 0 };
      if (c.userData && c.userData.card) info.card = c.userData.card;
      c.traverse((o) => {
        if (!o.isMesh || !o.material || !o.material.map) return;
        const m = o.material.map;
        if (m.image && m.image.width) { info.texW = m.image.width; info.texH = m.image.height; info.texCount += 1; }
      });
      out.push(info);
    }
    const live = this._slotTex ? Object.values(this._slotTex).filter(Boolean).length : 0;
    return { slots: out, liveSlotTextures: live };
  }

  _clearSlot(slot) {
    for (const c of this.holder.children.slice()) {
      if (!c.userData || c.userData.slot === slot || c.userData.slot === undefined) { this._disposeOwnGeo(c); this.holder.remove(c); }
    }
  }

  // Show a card face (theme from equipped CARD SKIN) — returns a flip-in Promise.
  showCard(cardName, { flip = true, slot = 0 } = {}) {
    return new Promise((resolve) => {
      this._busy = true;
      const go = () => {
        // v2.7.1 #34374: request token is taken INSIDE go() — the idle showBack(0) that runs when _init finishes
        // must not invalidate a showCard that was queued before `ready`.
        this._slotReq = this._slotReq || {};
        const req = (this._slotReq[slot] = (this._slotReq[slot] || 0) + 1);
        this._dirty = true;
        this._clearSlot(slot);
        this._disposeSlotTex(slot);
        const wrap = this._instantiate(cardName, this.theme);
        if (!wrap) { this._busy = false; resolve(false); return; }
        wrap.userData.slot = slot;
        wrap.userData.card = cardName;
        wrap.position.set(slot === 0 ? -0.3 : 0.3, 0.9, 0.02 - slot * 0.04);
        wrap.rotation.y = flip ? Math.PI : 0;
        wrap.rotation.z = slot ? (slot * -0.06) : 0.02;
        this.holder.add(wrap);
        const faceJob = this._applyCardFace(wrap, cardName, slot, req);
        let started = false;
        const startFlip = () => {
          if (started) return;
          started = true;
          if (this.destroyed || this._slotReq[slot] !== req) { resolve(false); return; }
          if (!flip) { this._busy = false; this._dirty = true; resolve(true); return; }
          const t0 = performance.now();
          const dur = 360;
          const step = () => {
            if (this.destroyed) { resolve(false); return; }
            if (!wrap.parent) { resolve(false); return; }
            const p = Math.min(1, (performance.now() - t0) / dur);
            const e = 1 - Math.pow(1 - p, 3);
            wrap.rotation.y = Math.PI * (1 - e);
            wrap.position.y = 0.9 + Math.sin(p * Math.PI) * 0.08;
            if (p < 1) { this._dirty = true; requestAnimationFrame(step); }
            else { wrap.rotation.y = 0; this._busy = false; this._dirty = true; resolve(true); }
          };
          requestAnimationFrame(step);
        };
        Promise.resolve(faceJob).then(startFlip, startFlip);
        setTimeout(startFlip, 140); // keep the flip snappy if the SVG image is still decoding
      };
      if (this.ready) go(); else { const iv = setInterval(() => { if (this.ready) { clearInterval(iv); go(); } }, 60); }
    });
  }

  showBack(slot = 1) {
    // wait for the GLB card map before instancing (CardStage._init is async)
    if (!this.ready || !this._cardMeshes || !this._cardMeshes.size) { setTimeout(() => { if (!this.destroyed) this.showBack(slot); }, 90); return; }
    // face-down card: card mesh covered by an opaque dark card-back plane (single-sided GLB cards)
    this._slotReq = this._slotReq || {};
    this._slotReq[slot] = (this._slotReq[slot] || 0) + 1;
    this._disposeSlotTex(slot);
    this._clearSlot(slot);
    const wrap = this._instantiate('ace_of_spades', this.theme);
    if (!wrap) return;
    wrap.rotation.set(0, 0, slot ? (slot * -0.06) : 0.02);
    const bb = new THREE.Box3().setFromObject(wrap);
    const sz = bb.getSize(new THREE.Vector3());
    const c = bb.getCenter(new THREE.Vector3());
    if (!this._backMats) this._backMats = {};
    if (!this._backMats[this.theme]) {
      // v3.2 #36423: 512×716 HD card back faithful to the original deck back (navy lattice · gold compass · purple sakura · neon diamond)
      const cv = document.createElement('canvas'); cv.width = 512; cv.height = 716; const g = cv.getContext('2d');
      g.fillStyle = '#0f1b33'; g.fillRect(0, 0, 512, 716);
      const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
      const em = this.theme === 'cyberpunk' ? 0x0a1a22 : this.theme === 'fantasy' ? 0x1a140a : this.theme === 'anime' ? 0x1a0a12 : 0x0a1222;
      const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.62, metalness: 0.08, emissive: em, emissiveIntensity: 0.35 });
      this._backMats[this.theme] = mat;
      const dir = CARD_HD_DIR[this.theme] || 'classic';
      loadCardHdImage(dir, 'back.webp').then((img) => {
        try {
          g.drawImage(img, 0, 0, 512, 716);
          tex.needsUpdate = true;
          this._dirty = true;
        } catch (_) {}
      }).catch(() => {
        // emergency fallback to the legacy drawn back
        try { g.save(); g.scale(4, 4); drawCardBack(g, this.theme); g.restore(); tex.needsUpdate = true; this._dirty = true; } catch (_) {}
      });
    }
    this._backMat = this._backMats[this.theme];
    const back = new THREE.Mesh(new THREE.PlaneGeometry(sz.x * 0.985, sz.y * 0.985), this._backMat);
    back.userData.own = true;
    back.position.set(c.x, c.y, bb.max.z + 0.004);
    wrap.add(back);
    wrap.position.set(slot === 0 ? -0.3 : 0.3, 0.9, 0.02 - slot * 0.04);
    wrap.userData.slot = slot;
    this.holder.add(wrap);
    this._dirty = true;
  }

  _loop() {
    if (this.destroyed) return;
    this._raf = requestAnimationFrame(() => this._loop());
    // v3.5.3 (#39271): inactive-tab render sleep (keep _dirty so the next visible frame repaints)
    if (typeof document !== 'undefined' && document.hidden) return;
    // v2.7 #34175: render ON DEMAND — idle hands cost 0 GPU frames (was a continuous 60 fps redraw on iPad)
    if (!this._dirty && !this._busy) return;
    this._dirty = false;
    this.renderer.render(this.scene, this.camera);
  }
  markDirty() { this._dirty = true; }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    cancelAnimationFrame(this._raf);
    try { if (this._onResize) window.removeEventListener('resize', this._onResize); } catch (_) {}
    if (this.vigEl) { try { this.vigEl.remove(); } catch (_) {} }
    // v2.7.1 #34374: free the two live 512×716 card textures + placeholder/back materials at once
    try { for (const s of [0, 1]) this._disposeSlotTex(s); } catch (_) {}
    try { this._clear(); } catch (_) {}
    try { if (this._placeholderMat) this._placeholderMat.dispose(); } catch (_) {}
    try { for (const m of Object.values(this._backMats || {})) { if (m && m.map) m.map.dispose(); if (m && m.dispose) m.dispose(); } } catch (_) {}
    try { disposeStageAssets(this); } catch (_) {}
    try { this.renderer.dispose(); this.renderer.forceContextLoss(); } catch (_) {}
    if (this.renderer.domElement.parentNode) this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
  }
}

export class RevolverStage {
  constructor(container) {
    this.container = container;
    this.destroyed = false;
    this.ready = false;
    const b = baseStage(container);
    Object.assign(this, b);
    this.camera.position.set(0.42, 0.58, 1.62);
    this.camera.lookAt(0, 0.34, 0.02);
    this.pivot = new THREE.Group();
    this.scene.add(this.pivot);
    // muzzle flash sprite (procedural glow)
    const c = document.createElement('canvas'); c.width = 128; c.height = 128; const g = c.getContext('2d');
    const gr = g.createRadialGradient(64, 64, 2, 64, 64, 62); gr.addColorStop(0, 'rgba(255,245,220,1)'); gr.addColorStop(0.35, 'rgba(255,190,90,0.8)'); gr.addColorStop(1, 'rgba(255,120,40,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    this.flashTex = new THREE.CanvasTexture(c);
    this.flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.flashTex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    this.flash.scale.set(0.5, 0.5, 1);
    this.flash.position.set(0, 0.34, -0.5);
    this.pivot.add(this.flash);
    this.flashT = 0;
    // v2.7 #33886 — cinematic tension: camera zoom, danger vignette, hammer cock / release, blast pulse
    this.zoomT = 0; this.zoomTarget = 0;
    this.danger = 0; this.dangerTarget = 0;
    this.hammerT = 0; this.hammerDir = 1;
    this.recT = 0;
    this.vigEl = document.createElement('div');
    this.vigEl.className = 'rr-vignette';
    container.appendChild(this.vigEl);
    this.resize();
    this._onResize = () => { if (!this.destroyed) this.resize(); };
    window.addEventListener('resize', this._onResize);
    this._last = performance.now();
    this._dirty = true;
    this._init();
  }

  async _init() {
    try {
      const loader = new GLTFLoader();
      const gltf = await loader.loadAsync(ASSET_BASE + 'colt_python.glb');
      if (this.destroyed) return;
      const root = gltf.scene;
      root.updateMatrixWorld(true);
      const bb = new THREE.Box3().setFromObject(root);
      const sz = bb.getSize(new THREE.Vector3());
      // orient: longest axis along Z (muzzle forward), side profile visible to the camera at +Z/X
      const k = 1.05 / Math.max(sz.x, sz.y, sz.z);
      root.scale.multiplyScalar(k);
      root.rotation.y = Math.PI / 2; // profile across the frame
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
      // v2.5: a slightly raised display pedestal look — keep gun on the felt, rotate ~-25° toward camera
      root.rotation.z = 0;
      this.model = root;
      this.pivot.add(root);
      this.mixer = new THREE.AnimationMixer(root);
      this.clips = {};
      for (const clip of gltf.animations || []) this.clips[clip.name] = clip;
      this.animNames = Object.keys(this.clips);
      // v2.9.1 #35113: the revolver's own cylinder bone (Caricatore_2) + clip chaining — every Proiettile_n clip
      // turns the cylinder exactly one chamber (60°); chaining them spins the real cylinder 60° per step.
      this.cylBone = root.getObjectByName('Caricatore_2') || null;
      this._cylBase = this.cylBone ? this.cylBone.quaternion.clone() : null;
      this._cylQueue = [];
      this.spinCount = 0;
      try { this.mixer.addEventListener('finished', () => { if (this._cylQueue && this._cylQueue.length) this._spinNextStep(); }); } catch (_) {}
      // idle: gently rotate the whole gun toward the viewer
      this.pivot.rotation.y = -0.35;
    } catch (e) { console.warn('[REVOLVER] load failed', e); }
    this.ready = true;
    this._raf = requestAnimationFrame(() => this._loop());
  }

  // v2.7 #33886: tension controls for the Russian Roulette mini-game
  zoomIn() { this.zoomTarget = 1; }
  zoomOut() { this.zoomTarget = 0; }
  setDanger(p) { this.dangerTarget = Math.max(0, Math.min(1, Number(p) || 0)); }
  cockHammer() { this.hammerT = 1; this.hammerDir = 1; }
  releaseHammer() { this.hammerT = 1; this.hammerDir = -1; }
  blastPulse() { this.recT = 1; }

  resize() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    this._dirty = true;
  }

  _play(name, loop = false) {
    if (!this.mixer || !this.clips || !this.clips[name]) return false;
    try {
      // v2.9.1 #35113: single active action — an old clamped clip must never blend over / freeze the new one
      this.mixer.stopAllAction();
      const a = this.mixer.clipAction(this.clips[name]);
      a.reset();
      a.setEffectiveWeight(1);
      a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1);
      a.clampWhenFinished = true;
      a.play();
      // v3.5.3 (#39271): keep the full frame rate while a clip is actually playing (idle throttles to ~12 fps)
      try { const dur = this.clips[name].duration || 0.6; this._animUntil = performance.now() + Math.max(350, dur * 1000 + 180); } catch (_) {}
      return true;
    } catch (_) { return false; }
  }

  // v2.9.1 #35113: real cylinder spin — chain the model's own Proiettile_n clips (each = exactly 1 chamber / 60°).
  // Default 3 steps = a visible 180° roll; pass 6 for a full revolution.
  spinCylinder(steps = 3) {
    const order = ['Proiettile_1', 'Proiettile_2', 'Proiettile_3', 'Proiettile_4', 'Proiettile_5', 'Proiettile_6'].filter((n) => this.clips && this.clips[n]);
    if (!this.mixer || !order.length) { this._cylT = 0.6; return; }
    const n = Math.max(1, Math.min(6, Number(steps) || 3));
    this._cylQueue = [];
    const start = Math.floor(Math.random() * order.length);
    for (let i = 0; i < n; i++) this._cylQueue.push(order[(start + i) % order.length]);
    this.spinCount = (this.spinCount || 0) + 1;
    this._spinNextStep();
    this._cylT = 0.6; // mechanical twitch accent
  }

  _spinNextStep() {
    if (!this._cylQueue || !this._cylQueue.length) return;
    const nm = this._cylQueue.shift();
    if (!this._play(nm, false)) this._cylQueue = [];
  }

  // QA-only: current cylinder rotation away from its rest pose, degrees (0..180)
  cylAngleDeg() {
    const b = this.cylBone;
    if (!b || !this._cylBase) return 0;
    const dot = Math.min(1, Math.abs(b.quaternion.dot(this._cylBase)));
    return 2 * Math.acos(dot) * 180 / Math.PI;
  }

  reload() {
    if (this.mixer) {
      if (!this._play('Ricarica', false)) this.spinCylinder();
    }
  }

  fire() {
    this.flashT = 1;
    if (this.mixer) {
      if (!this._play('Sparo', false)) this._play('Proiettile_1', false);
    }
    this._recoil = 1;
  }

  _loop() {
    if (this.destroyed) return;
    this._raf = requestAnimationFrame(() => this._loop());
    // v3.5.3 (#39271): inactive-tab render sleep
    if (typeof document !== 'undefined' && document.hidden) return;
    const now = performance.now();
    const dt = Math.min(0.05, (now - this._last) / 1000);
    this._last = now;
    if (this.mixer) this.mixer.update(dt);
    if (this.flashT > 0) {
      this.flashT = Math.max(0, this.flashT - dt * 5.5);
      this.flash.material.opacity = Math.min(1, this.flashT * 1.6);
      const sc = 0.35 + (1 - this.flashT) * 0.5;
      this.flash.scale.set(sc, sc, 1);
    }
    if (this._recoil > 0) {
      this._recoil = Math.max(0, this._recoil - dt * 4.5);
      this.pivot.rotation.x = -this._recoil * 0.16;
      this.pivot.position.z = this._recoil * 0.08;
    }
    if (this._cylT > 0) {
      this._cylT = Math.max(0, this._cylT - dt);
      this.pivot.rotation.z = Math.sin(this._cylT * 30) * 0.05 * this._cylT;
    }
    // v2.7 #33886: camera pushes in toward the cylinder when pulling the trigger; danger vignette follows odds
    this.zoomT += (this.zoomTarget - this.zoomT) * Math.min(1, dt * 6.5);
    const zt = this.zoomT * this.zoomT * (3 - 2 * this.zoomT);
    this.camera.position.set(0.42 - 0.14 * zt, 0.58 - 0.16 * zt, 1.62 - 0.56 * zt);
    this.camera.lookAt(0.0, 0.34 - 0.03 * zt, 0.02 + 0.06 * zt);
    this.danger += (this.dangerTarget - this.danger) * Math.min(1, dt * 3.2);
    if (this.vigEl) {
      const pulse = 0.82 + 0.18 * Math.sin(now / 420);
      const op = Math.max(0, (this.danger - 0.22) / 0.78);
      this.vigEl.style.opacity = String(Math.min(1, op * pulse));
      this.vigEl.classList.toggle('high', this.danger >= 0.5);
      this.vigEl.classList.toggle('max', this.danger >= 0.96);
    }
    if (this.hammerT > 0) {
      this.hammerT = Math.max(0, this.hammerT - dt * 4.2);
      const hm = Math.sin((1 - this.hammerT) * Math.PI) * 0.07 * this.hammerDir;
      this.pivot.rotation.x = (this._recoil ? -this._recoil * 0.16 : 0) + hm;
    }
    if (this.recT > 0) {
      this.recT = Math.max(0, this.recT - dt * 3.4);
      this.pivot.position.x = Math.sin(this.recT * 42) * 0.035 * this.recT;
    } else this.pivot.position.x = 0;
    if (this.pivot) this.pivot.rotation.y = -0.35 + Math.sin(now / 2600) * 0.06;
    // v3.5.3 (#39271): idle throttle — the resting revolver only sways slowly (16 s period), so drawing it at 60 fps
    // wasted a full WebGL frame every tick (measured 83.8 ms/frame on software GL vs 16.7 ms for the idle card stage).
    // While a shot / cylinder spin / hammer / zoom / danger vignette is animating we keep every frame; when idle we
    // repaint at ~12 fps — same picture, ~6× less GPU work.
    const moving = this.flashT > 0 || this._recoil > 0 || this._cylT > 0 || this.hammerT > 0 || this.recT > 0 ||
      Math.abs(this.zoomTarget - this.zoomT) > 0.004 || Math.abs(this.dangerTarget - this.danger) > 0.004 ||
      (this._cylQueue && this._cylQueue.length > 0) || now < (this._animUntil || 0) || this.danger > 0.225;
    if (!moving && now - (this._lastRender || 0) < 82) return;
    this._lastRender = now;
    this.renderer.render(this.scene, this.camera);
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    cancelAnimationFrame(this._raf);
    try { if (this._onResize) window.removeEventListener('resize', this._onResize); } catch (_) {}
    if (this.vigEl) { try { this.vigEl.remove(); } catch (_) {} }
    try { if (this.mixer) this.mixer.stopAllAction(); } catch (_) {}
    try {
      if (this.model) this.model.traverse((o) => {
        if (!o.isMesh) return;
        if (o.geometry && o.geometry.dispose) o.geometry.dispose();
        const ms = Array.isArray(o.material) ? o.material : [o.material];
        ms.forEach((m) => { if (!m) return; if (m.map && m.map.dispose) m.map.dispose(); if (m.dispose) m.dispose(); });
      });
    } catch (_) {}
    try { if (this.flash) { if (this.flash.geometry) this.flash.geometry.dispose(); if (this.flash.material) this.flash.material.dispose(); } } catch (_) {}
    try { if (this.flashTex) this.flashTex.dispose(); } catch (_) {}
    try { disposeStageAssets(this); } catch (_) {}
    try { this.renderer.dispose(); this.renderer.forceContextLoss(); } catch (_) {}
    if (this.renderer.domElement.parentNode) this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
    this.model = null; this.mixer = null;
  }
}
