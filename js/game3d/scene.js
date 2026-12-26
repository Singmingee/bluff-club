// BLUFF CLUB v2.0 — gritty 1st-person 3D Buckshot tabletop scene (Three.js ESM)
// All 11 real .glb assets (compressed WebP) + procedural original dealer silhouette,
// emerald tactical grid mat, 3D item trays, dynamic CRT monitor & shell ejection.

import * as THREE from '../../assets/vendor/three.module.js';
import { GLTFLoader } from '../../assets/vendor/GLTFLoader.js';
import { shopItem } from '../core/shop.js?v=3.5.5';
import { ItemMotionRig, itemMotionSpec, bakeSkinnedModel, preloadItemMotionSprites } from './item-motion.js?v=3.5.5';
import { detectQuality, tierOf, nextLowerTier, applyDomTier } from './quality.js?v=3.5.5';

const ASSET_BASE = new URL('../../assets/3d/', import.meta.url).href;
const VFX_BASE = new URL('../../assets/vfx/', import.meta.url).href;
// v3.4 — basement room themes (CC BY light-weight interiors · 512–1024px WebP) + 3 lighting moods
const ROOM_ASSET_BASE = new URL('../../assets/rooms/', import.meta.url).href;
export const ROOM_THEMES = {
  basement:    { id: 'basement', kr: '기본 지하실', en: 'BASEMENT', file: null },
  // v3.4.2 (#38311): warehouse floor baked black + shredded gravel piles → concrete floor, rubble removed (tools/v342_room_fix.py)
  // v3.5.1 (#39153-followup): the warehouse roof truss crosses the default crate-phase camera (z 2.85 · y 2.35) → the
  // crate waiting screen went almost black. Room-specific crate camera stays under the beam and frames both crates.
  // v3.5.1 (#39153-followup): the warehouse roof truss sits right in front of the elevated crate-phase overview
  // (z 2.85 · y 2.35) → the crate waiting screen rendered almost black. In the warehouse the crate phase therefore
  // keeps the proven bright seated eye-level camera (frames both the near YOU crate and the far DEALER crate).
  warehouse:   { id: 'warehouse', kr: '버려진 창고', en: 'ABANDONED WAREHOUSE', file: 'warehouse.glb', rotY: Math.PI / 2, scale: 0.52, oy: 0, oz: 0, em: 0.35,
                 crateCam: { seated: true } },
  // v3.4.3 (#38462): bunker hall squared to the screen axis (rotY π/2) → the +x wall becomes the backdrop behind the
  // dealer (armoured doors · poster · world map right); console desk / TV racks / wall monitors cut from the GLB
  // (tools/v343_bunker_fix.py) → dealer chin + YOU-L slots fully clear, map wall stays as atmosphere
  bunker:      { id: 'bunker', kr: '지하 벙커', en: 'UNDERGROUND BUNKER', file: 'bunker.glb', rotY: Math.PI / 2, scale: 1.16, oy: 0, oz: -0.492, ox: 0.3, em: 0.36 },
  // v3.4.2 (#38311): the two full-width wooden lintel beams that cut through the lobby / seated view were dropped from the
  // GLB; the vault axis is squared to Z (rotY + 0.068), widened (1.22) and centred (oz 0) → open brick vault, door wall as backdrop
  wine_cellar: { id: 'wine_cellar', kr: '와인 저장고', en: 'WINE CELLAR', file: 'wine_cellar.glb', rotY: Math.PI / 2 + 0.068, scale: 1.22, oy: -0.15, oz: 0, ox: 0.18, em: 0.32, homeCam: { y: 1.25, rad: 4.0, radP: 4.9, angAmp: 0.30, lookY: 0.5 } },
};
export const LIGHT_MOODS = {
  tungsten:    { id: 'tungsten', kr: '기본 텅스텐', en: 'TUNGSTEN', amb: ['#737f9c', '#1b130d', 0.56], warm: ['#ffd5a4', 62], cool: ['#8fb6ff', 36], rim: ['#ff9b70', 32], fog: '#05070a', bg: '#040507', dust: 0xffe2b5, exposure: 1.08 },
  fluorescent: { id: 'fluorescent', kr: '냉광 형광등', en: 'FLUORESCENT', amb: ['#8ff0c0', '#0e1a12', 0.58], warm: ['#c2ffdc', 50], cool: ['#6dffa8', 42], rim: ['#7dffb0', 30], fog: '#04100a', bg: '#020705', dust: 0xc9ffe0, exposure: 1.02 },
  bloodmoon:   { id: 'bloodmoon', kr: '블러드 문', en: 'BLOOD MOON', amb: ['#ff7a68', '#1a0606', 0.54], warm: ['#ff4a3a', 60], cool: ['#ff8a6a', 34], rim: ['#ff2a1a', 38], fog: '#140505', bg: '#090203', dust: 0xffb0a0, exposure: 1.06 },
};
const MODEL_FILES = {
  dealer_mask: 'dealer_mask.glb',
  // v3.2.2 (#37210): supply crate → REAL Soviet weapons ammo crate (lil_bentley, CC BY 4.0, WebP 0.68 MB).
  // Authored nodes: body · lid (rear hinge) · locks (front latches) · carbines (inner rifles → hidden).
  ammo_crate: '../models/soviet_ammo_crate.glb?v=3.5.5',
  dealer_hands: 'dealer_hands.glb',
  inverter: 'inverter.glb',
  steal_chip: 'steal_chip.glb',
  room: 'room.glb',
  shotgun: 'shotgun.glb',
  shell: 'shell.glb',
  magnifier: 'magnifier.glb',
  handsaw: 'handsaw.glb',
  handcuffs: 'handcuffs.glb',
  soda_can: 'soda_can.glb',
  medkit: 'medkit.glb',
  phone: 'phone.glb',
  jammer: 'jammer.glb',   // v2.8 — Signal Jammer (AspectStudios, CC BY 4.0) · multiplayer 재머
  remote: 'remote.glb',   // v2.8 — 90's TV Remote (KhalifaAdam96, CC BY 4.0) · 3–4P 리모트
  pill: 'pill_bottle.glb', // v2.8 — Pill Bottle (stfuaahil, CC BY 4.0) · 유효기간 지난 약
  spotlight: 'stage_spotlight.glb',
  hifi: 'hifi_stack.glb',
  // v2.2/v2.3 assets (textures compressed to WebP)
  dealer_head: 'br_dealer_3d.glb', // v2.3: VibaPop real 3D calm/damaged heads + matching VibaPop hands (no billboard!)
  crt_console: 'br_screens_console.glb', // v2.3: enlarged 3-tube CRT bank = multiplayer overhead scoreboard
  waiver: 'br_waiver_numpad.glb',
  crt_monitor: 'crt_monitor.glb', // v2.3 #30289: vintage CRT behind-right of the rail = LIVE/BLANK · ROUND display
  br_table: '../models/br_table.glb', // v2.3: Buckshot Roulette Table (mihirdoesvfx, CC BY-NC 4.0)
};

// v2.1 CC0 sprite VFX (Kenney smokeParticleAssets + leftshoe18 muzzleFlash0, converted to WebP)
const VFX_FILES = {
  muzzle: 'muzzle_strip.webp',
  burst: 'flash_burst.webp',
  burst2: 'flash_burst2.webp',
  smoke: ['smoke_a.webp', 'smoke_b.webp', 'smoke_c.webp', 'smoke_d.webp'],
  dark: ['smoke_dark_a.webp', 'smoke_dark_b.webp'],
  ember: 'ember_burst.webp',
};
let VFX_PROMISE = null;
let VFX_CACHE = null;

// ---------- v3.0 ITEM SKIN (11 real CC BY 3D skins) — lazy GLB cache + per-template table placement opts ----------
const ITEM_SKIN_CACHE = {};
function loadItemSkinModel(file) {
  if (!file) return Promise.resolve(null);
  if (!ITEM_SKIN_CACHE[file]) {
    const loader = new GLTFLoader();
    ITEM_SKIN_CACHE[file] = loader.loadAsync(ASSET_BASE + file)
      .then((g) => bakeSkinnedModel(g.scene))
      .catch((e) => { console.warn('[BLUFF CLUB] item skin load failed:', file, e && e.message ? e.message : e); ITEM_SKIN_CACHE[file] = null; return null; });
  }
  return ITEM_SKIN_CACHE[file];
}
// template key -> { base: normalizeModel opts, skin: normalizeModel opts } (table placement — Box3 ground + facing)
const ITEM_TEMPLATE_SPECS = {
  magnifier: { base: { maxDim: 0.21, rotateX: 0.22, rotateY: 0.25, ground: true, center: true }, skin: { maxDim: 0.23, rotateY: 0.3, ground: true, center: true } },
  jammer: { base: { maxDim: 0.2, rotateY: 0.35, ground: true, center: true }, skin: { maxDim: 0.23, rotateY: -0.3, ground: true, center: true } },
  cuffs: { base: { maxDim: 0.2, rotateY: 0.3, ground: true, center: true }, skin: { maxDim: 0.23, rotateX: -1.22, rotateY: 0.25, ground: true, center: true } },
  remote: { base: { maxDim: 0.24, rotateX: -0.18, rotateY: 0.3, ground: true, center: true }, skin: { maxDim: 0.27, rotateY: 0.35, rotateZ: 0.06, ground: true, center: true } },
  pill: { base: { maxDim: 0.21, rotateY: 0.3, ground: true, center: true }, skin: { maxDim: 0.19, rotateY: 0.3, ground: true, center: true } },
  saw: { base: { maxDim: 0.27, rotateY: 0.25, rotateZ: 0.12, ground: true, center: true }, skin: { maxDim: 0.3, rotateY: 0.4, rotateZ: 0.1, ground: true, center: true } },
  drink: { base: { maxDim: 0.165, rotateY: 0.4, ground: true, center: true }, skin: { maxDim: 0.17, rotateY: 0.4, ground: true, center: true } },
  charge: { base: { maxDim: 0.2, rotateY: -0.25, ground: true, center: true }, skin: { maxDim: 0.22, rotateY: -0.3, ground: true, center: true } },
  phone: { base: { maxDim: 0.21, rotateY: 0.3, ground: true, center: true }, skin: { maxDim: 0.22, rotateY: 0.28, ground: true, center: true } },
  // v3.1 #35914 (IMG_1163): the switchboard skin faces −Z at its authored origin → rotateY 0.25 put the back plate
  // toward the seated camera. +π turns the gauges / switches front to face the player on the table.
  invert: { base: { maxDim: 0.24, rotateX: -Math.PI / 2, rotateZ: Math.PI, rotateY: 0.28, ground: true, center: true }, skin: { maxDim: 0.25, rotateX: -Math.PI / 2, rotateY: 0.25 + Math.PI, ground: true, center: true } },
  steal: { base: { maxDim: 0.23, rotateX: -Math.PI / 2, rotateY: 0.35, ground: true, center: true }, skin: { maxDim: 0.27, rotateY: 0.35, ground: true, center: true } },
};
const ITEM_TEMPLATE_KEYS = Object.keys(ITEM_TEMPLATE_SPECS);
function loadVfxTextures() {
  if (VFX_CACHE) return Promise.resolve(VFX_CACHE);
  if (VFX_PROMISE) return VFX_PROMISE;
  VFX_PROMISE = (async () => {
    const loader = new THREE.TextureLoader();
    const out = {};
    const one = (file) =>
      new Promise((resolve) => {
        loader.load(
          VFX_BASE + file,
          (t) => {
            t.colorSpace = THREE.SRGBColorSpace;
            resolve(t);
          },
          undefined,
          () => resolve(null)
        );
      });
    const [muzzle, burst, burst2, ember, ...rest] = await Promise.all([
      one(VFX_FILES.muzzle), one(VFX_FILES.burst), one(VFX_FILES.burst2), one(VFX_FILES.ember),
      ...VFX_FILES.smoke.map(one), ...VFX_FILES.dark.map(one),
    ]);
    out.muzzle = muzzle;
    out.burst = burst;
    out.burst2 = burst2;
    out.ember = ember;
    out.smoke = rest.slice(0, VFX_FILES.smoke.length).filter(Boolean);
    out.dark = rest.slice(VFX_FILES.smoke.length).filter(Boolean);
    VFX_CACHE = out;
    return out;
  })();
  return VFX_PROMISE;
}

// v2.1 1v1 tabletop layout constants (world metres). The white grid is drawn on its own always-on
// transparent overlay plane so NO theme / crate / state transition can ever erase the lines.
const MAT_W = 3.4;
const MAT_D = 3.0;
const MAT_CZ = -0.04; // mat plane centre z
const CIRCLE_CX = 500; // canvas px
const CIRCLE_CY = 445;
const CIRCLE_RX = 165; // canvas px -> world radius ≈0.561 (x) / 0.560 (z)
const CIRCLE_RY = 168;
const CIRCLE_WORLD_Z = 0.0045; // v2.3 br_table centre circle centre (rotated portrait layout)
const GRID_ROWS = {
  player: [0.73, 1.12],
  dealer: [-1.40, -1.02],
};
const CIRCLE_WORLD_R = 0.58;

// v2.3 br_table.glb (Buckshot Roulette Table · mihirdoesvfx · CC BY-NC 4.0) — ROTATED −90° ABOUT Y so the table
// runs DEEP front-to-back (IMG_1070): trays & elevator pit on the left/right sides, SHELL RACK right of centre.
// model→world: wx = −(mz − 4.4)·K · wy = (my + 0.051)·K · wz = mx·K   (K = 0.64)
const TB = {
  K: 0.64,
  top: { w: 1.7408, d: 3.1744 },                 // world tabletop (x width 1.74 · z depth 3.17)
  tray: {
    playerL: { xs: [-0.62144, -0.3552], zs: [1.16864, 0.73856] },   // left-near (player)
    playerR: { xs: [0.3552, 0.62144], zs: [1.16864, 0.73856] },     // right-near (player)
    dealerL: { xs: [-0.62144, -0.3552], zs: [-1.16864, -0.73856] }, // left-far (dealer)
    dealerR: { xs: [0.3552, 0.62144], zs: [-1.16864, -0.73856] },   // right-far (dealer)
  },
  cellHalf: { w: 0.133, d: 0.215 },
  // real recessed pit cut into Cube.011 (near = YOU · floor −0.453 m) · painted twin on Cube.002 (far = DEALER)
  pocket: { x0: -0.1926, x1: 0.1965, nearZ: 1.310, farZ: -1.310, d: 0.3315, yFloorNear: -0.453 },
  circle: { cx: 0.0045, cz: 0, rx: 0.5773, rz: 0.7821 },
  // 8-slot SHELL RACK strip: runs along X right of centre (x 0.205…0.664 · z 0…0.081)
  rack: { x0: 0.234, dx: 0.0574, z: 0.0403, n: 8 },
  // solo HUD console (standalone 3-tube CRT bank) sits on the RIGHT side outside the table, angled at the player
  console: { x: 0.99, y: 0.01, z: 0.86, rotY: -0.5, h: 0.47 },
};
function tableSlotPos(isPlayer, i) {
  const tr = i < 4 ? (isPlayer ? TB.tray.playerL : TB.tray.dealerL) : (isPlayer ? TB.tray.playerR : TB.tray.dealerR);
  const j = i < 4 ? i : i - 4;
  return new THREE.Vector3(tr.xs[j % 2], 0.02, tr.zs[Math.floor(j / 2)]);
}

// Crisp Korean pixel tooltips (shown bare over the 3D scene, IMG_1072 style)
export const PROP_TIPS = {
  shotgun: { title: '샷건', desc: '자신에게 공탄을 쏘면\n상대의 턴을 건너뛴다.' },
  magnifier: { title: '돋보기', desc: '약실에 장전된 현재 탄을\n몰래 확인한다.' },
  drink: { title: '음료 캔', desc: '샷건을 당겨 현재 탄을\n발사 없이 배출한다.' },
  cuffs: { title: '수갑', desc: '상대의 다음 턴을\n1회 건너뛴다. (연속 불가)' },
  saw: { title: '쇠톱', desc: '이번 발사의 피해량이\n2배로 증가한다.' },
  charge: { title: '구급함', desc: '체력을 1칸 회복한다.\n(마지막 위험 구간 사용 불가)' },
  invert: { title: '반전기', desc: '현재 탄의 종류를\n실탄 ↔ 공탄으로 바꾼다.' },
  phone: { title: '예언폰', desc: '남은 탄 중 무작위 순서의\n종류를 몰래 알려 준다.' },
  steal: { title: '스틸칩', desc: '상대 아이템 하나를 훔쳐\n그 자리에서 즉시 사용한다.' },
  // v2.8: multiplayer-only props
  jammer: { title: '재머', desc: '살아 있는 상대 1명을 골라\n그 사람의 다음 턴을 1회 건너뛴다.' },
  remote: { title: '리모트', desc: '3–4P 전용 — 진행 방향을\n시계 ↔ 반시계로 반전한다.' },
  pill: { title: '유효기간 지난 약', desc: '50% 확률로 HP +2 회복,\n50% 확률로 HP -1 (0이면 즉시 탈락).' },
  dealer: { title: '딜러', desc: '차가운 시선으로 다음 수를 읽는다.' },
  crt: { title: 'CRT 모니터', desc: '양측 체력과 LIVE / BLANK 탄 수를 표시한다.' },
  crate: { title: '보급 상자', desc: '재장전마다 열려 새 도구를\n테이블 격자 칸에 나눠 준다.' },
};

// v2.7 #33252: canvas-drawn skull glyph (replaces the Unicode ☠ emoji on CRT/scoreboard)
// v3.3 (#37466): full anatomical phosphor redraw — wide faceted cranium, temple / cheekbone shading + scanline hatching,
// torn slanted eye sockets with a faint red phosphor ember, inverted-heart nasal aperture, cracks across brow & cheek,
// a sharp fanged upper row + short lower teeth, inner rim highlight, subtle RGB split and phosphor bloom.
// Reads as one hard CRT glyph next to the I / II numerals in both states: lit (glow) and unlit (flat dim phosphor).
const SKULL_OUTLINE = [
  [-12, -47.4], [-22.4, -45.8], [-32.6, -41.2], [-40.6, -33.2], [-45.8, -22], [-47.6, -10], [-46.6, 3.4], [-42.4, 12.2],
  [-33.6, 15.2], [-27.4, 19.4], [-24.6, 28.4], [-20, 37.4], [-12.6, 44], [-6, 47.2],
  [6, 47.2], [12.6, 44], [20, 37.4], [24.6, 28.4], [27.4, 19.4], [33.6, 15.2], [42.4, 12.2],
  [46.6, 3.4], [47.6, -10], [45.8, -22], [40.6, -33.2], [32.6, -41.2], [22.4, -45.8], [12, -47.4],
];
const SKULL_SOCKET_L = [[-41.4, -14.6], [-37.4, -24.4], [-13.4, -23.6], [-9.4, -11.4], [-9.6, 0.4], [-15.2, 5.6], [-19.4, -1.6], [-23.2, 4.4], [-28.6, 2.4], [-35.4, -3.4], [-40.4, -8.2]];
function skullPath(g, pts, sx = 1, sy = 1) {
  g.beginPath();
  g.moveTo(pts[0][0] * sx, pts[0][1] * sy);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0] * sx, pts[i][1] * sy);
  g.closePath();
}
function drawSkull(g, x, y, s, color, glow, hole) {
  const ink = hole || '#050906';
  const big = s >= 70;
  g.save();
  g.translate(x, y);
  g.scale(s / 100, s / 100);
  // 1) faint RGB split ghosts (lit, medium+ size) — CRT chromatic aberration
  if (glow && big) {
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = 0.26;
    g.fillStyle = '#ff2e43'; g.save(); g.translate(-1.7, 0.5); skullPath(g, SKULL_OUTLINE); g.fill(); g.restore();
    g.fillStyle = '#22e6ff'; g.save(); g.translate(1.7, -0.5); skullPath(g, SKULL_OUTLINE); g.fill(); g.restore();
    g.restore();
  }
  // 2) main phosphor silhouette
  g.fillStyle = color;
  if (glow) { g.shadowColor = glow; g.shadowBlur = 20; }
  else { g.shadowBlur = 0; g.shadowColor = 'rgba(0,0,0,0)'; }
  skullPath(g, SKULL_OUTLINE);
  g.fill();
  g.shadowBlur = 0;
  // 3) inside the silhouette: facet shading, hatching, inner rim highlight, scanlines
  g.save();
  skullPath(g, SKULL_OUTLINE); g.clip();
  // temple shade wedges (both sides) — pushes the cranium back, leaves the brow ridge forward
  g.fillStyle = ink; g.globalAlpha = 0.42;
  g.beginPath(); g.moveTo(-48, -30); g.lineTo(-33, -22); g.lineTo(-36, -9); g.lineTo(-48, -4); g.closePath(); g.fill();
  g.beginPath(); g.moveTo(48, -30); g.lineTo(33, -22); g.lineTo(36, -9); g.lineTo(48, -4); g.closePath(); g.fill();
  // zygomatic hollow (under the sockets)
  g.globalAlpha = 0.36;
  g.beginPath(); g.moveTo(-40, 6); g.lineTo(-22, 10); g.lineTo(-19, 16); g.lineTo(-34, 17); g.closePath(); g.fill();
  g.beginPath(); g.moveTo(40, 6); g.lineTo(22, 10); g.lineTo(19, 16); g.lineTo(34, 17); g.closePath(); g.fill();
  // fine scanline hatching inside the skull (phosphor raster)
  g.globalAlpha = 0.20;
  for (let yy = -47; yy < 48; yy += 3.4) g.fillRect(-50, yy, 100, 1.05);
  // diagonal hatch marks on the temples (engraved feel)
  g.globalAlpha = 0.42; g.strokeStyle = ink; g.lineWidth = 1.3; g.lineCap = 'round';
  for (let i = 0; i < 5; i++) {
    const o = -42 + i * 2.6;
    g.beginPath(); g.moveTo(o, -27); g.lineTo(o + 8, -14); g.stroke();
    g.beginPath(); g.moveTo(-o, -27); g.lineTo(-o - 8, -14); g.stroke();
  }
  // inner rim highlight (double rim) — light caught on the bone edge
  g.globalAlpha = glow ? 0.34 : 0.15; g.strokeStyle = '#ffffff'; g.lineWidth = 3.2; g.lineJoin = 'miter';
  skullPath(g, SKULL_OUTLINE); g.stroke();
  g.restore();
  g.globalAlpha = 1;
  // 4) cavities in ink
  g.fillStyle = ink;
  // — torn eye sockets (mirror of each other)
  skullPath(g, SKULL_SOCKET_L); g.fill();
  g.save(); g.scale(-1, 1); skullPath(g, SKULL_SOCKET_L); g.fill(); g.restore();
  // — brow ridge highlight hairline (the socket top itself is the deep brow shadow)
  g.strokeStyle = glow ? 'rgba(255,255,255,0.34)' : 'rgba(255,255,255,0.14)'; g.lineWidth = 1.5; g.lineJoin = 'miter'; g.lineCap = 'butt';
  g.beginPath(); g.moveTo(-41.8, -19.4); g.lineTo(-37.4, -27.6); g.lineTo(-13.2, -26.8); g.lineTo(-8.2, -14.2); g.stroke();
  g.beginPath(); g.moveTo(41.8, -19.4); g.lineTo(37.4, -27.6); g.lineTo(13.2, -26.8); g.lineTo(8.2, -14.2); g.stroke();
  // — nasal bridge ridge (light hairline between the sockets)
  g.beginPath(); g.moveTo(0, -26.4); g.lineTo(0, -14.8); g.stroke();
  g.fillStyle = ink;
  // — inverted-heart nasal aperture
  g.beginPath();
  g.moveTo(0, -14.5);
  g.quadraticCurveTo(-2.4, -5.5, -8.6, 4.6);
  g.quadraticCurveTo(-5.4, 11.2, -1.4, 7.6);
  g.lineTo(0, 10.8);
  g.lineTo(1.4, 7.6);
  g.quadraticCurveTo(5.4, 11.2, 8.6, 4.6);
  g.quadraticCurveTo(2.4, -5.5, 0, -14.5);
  g.closePath(); g.fill();
  // — mouth cavity
  g.beginPath();
  g.moveTo(-21, 25.2); g.lineTo(21, 25.2); g.lineTo(18.4, 37);
  g.quadraticCurveTo(0, 43.4, -18.4, 37); g.closePath(); g.fill();
  // — jaw-seat line under the lower teeth
  g.beginPath(); g.moveTo(-17, 43.4); g.quadraticCurveTo(0, 46.6, 17, 43.4); g.strokeStyle = ink; g.lineWidth = 1.8; g.stroke();
  // — cracks: forehead + right cheekbone
  g.strokeStyle = ink; g.lineWidth = 2.1; g.lineJoin = 'miter'; g.lineCap = 'butt';
  g.beginPath(); g.moveTo(-9, -47); g.lineTo(-13.4, -39.5); g.lineTo(-7.6, -34.4); g.lineTo(-11.8, -28.4); g.lineTo(-6.6, -23.2); g.stroke();
  g.beginPath(); g.moveTo(-8.4, -38.6); g.lineTo(-16, -36.2); g.stroke();
  g.beginPath(); g.moveTo(29.4, 8.4); g.lineTo(25.2, 13.6); g.lineTo(29.8, 17.6); g.stroke();
  g.beginPath(); g.moveTo(43.5, -34.5); g.lineTo(39.4, -28.4); g.lineTo(42.6, -23.4); g.stroke();
  // 5) teeth — one sharp tapered upper row in phosphor with ordered gaps (canines longest)
  g.fillStyle = color;
  const tooth = (cx, wide, top, tip) => { g.beginPath(); g.moveTo(cx - wide, top); g.lineTo(cx + wide, top); g.lineTo(cx + wide * 0.34, tip); g.lineTo(cx - wide * 0.34, tip); g.closePath(); g.fill(); };
  const upper = [[-15.8, 3.2, 36.2], [-8, 3.5, 40.6], [0, 3.4, 38.4], [8, 3.5, 40.6], [15.8, 3.2, 36.2]];
  for (const t of upper) tooth(t[0], t[1], 23.6, t[2]);
  // 6) lit state only: a faint red phosphor ember pooling at the bottom of each hollow socket
  if (glow) {
    const ember = (mirror) => {
      g.save();
      if (mirror) g.scale(-1, 1);
      skullPath(g, SKULL_SOCKET_L); g.clip();
      const rg = g.createLinearGradient(0, -26, 0, 7);
      rg.addColorStop(0, 'rgba(255,70,82,0)');
      rg.addColorStop(0.45, 'rgba(255,70,82,0.10)');
      rg.addColorStop(0.78, 'rgba(255,84,86,0.36)');
      rg.addColorStop(1, 'rgba(255,116,100,0.78)');
      g.fillStyle = rg;
      g.fillRect(-46, -30, 46, 42);
      g.restore();
    };
    ember(false); ember(true);
  }
  g.restore();
}

// v2.7 #33323: per-key model cache + mode-filtered parallel loading.
// Multiplayer skips the heavy SOLO-only GLBs (VibaPop dealer head, defibrillator, waiver, solo CRT monitor,
// hifi stack, stage spotlights) — the table / masks / items still load in parallel via Promise.all.
const MULTI_SKIP_MODELS = new Set(['dealer_head', 'waiver', 'crt_monitor', 'hifi', 'spotlight']);
// v2.7.1 #34413 / v2.8 #34611: the 3D defibrillator robot-arm close-up is retired in SOLO and MULTI — the model is
// never built (surviving hit = clean blackout → white flash + shock sound → table).
const ALWAYS_SKIP_MODELS = new Set([]);
// v2.8: 재머 · 리모트 are multiplayer-only 3D props; solo never loads them.
const SOLO_SKIP_MODELS = new Set(['jammer', 'remote']);
const MODELS_BY_KEY = {};
const MODELS_PROMISES = {};
let MODELS_STATUS = { loaded: [], errors: [] };
let MODELS_LOADER = null;

function keysForMode(mode) {
  const all = Object.keys(MODEL_FILES).filter((k) => !ALWAYS_SKIP_MODELS.has(k));
  return mode === 'multi' ? all.filter((k) => !MULTI_SKIP_MODELS.has(k)) : all.filter((k) => !SOLO_SKIP_MODELS.has(k));
}

export function loadModelsForMode(mode, onProgress = null) {
  const keys = keysForMode(mode);
  let done = 0;
  const total = keys.length;
  const tick = (key, ok) => {
    done += 1;
    if (ok && !MODELS_STATUS.loaded.includes(MODEL_FILES[key])) MODELS_STATUS.loaded.push(MODEL_FILES[key]);
    if (typeof onProgress === 'function') { try { onProgress(done, total, key); } catch (_) {} }
  };
  return Promise.all(keys.map(async (key) => {
    if (MODELS_BY_KEY[key] !== undefined) { tick(key, !!MODELS_BY_KEY[key]); return; }
    if (!MODELS_PROMISES[key]) {
      if (!MODELS_LOADER) MODELS_LOADER = new GLTFLoader();
      MODELS_PROMISES[key] = MODELS_LOADER.loadAsync(ASSET_BASE + MODEL_FILES[key])
        .then((gltf) => { MODELS_BY_KEY[key] = gltf.scene; return gltf.scene; })
        .catch((e) => {
          const msg = `${MODEL_FILES[key]}: ${e && e.message ? e.message : e}`;
          if (!MODELS_STATUS.errors.includes(msg)) MODELS_STATUS.errors.push(msg);
          MODELS_BY_KEY[key] = null;
          return null;
        });
    }
    const res = await MODELS_PROMISES[key];
    tick(key, !!res);
  })).then(() => MODELS_BY_KEY);
}

// Lobby preload (v2.7 #33323): warm the multi model cache while players are still in the waiting room.
let MULTI_PRELOAD_PROMISE = null;
export function preloadSceneForMode(mode = 'multi') {
  if (mode === 'multi' && MULTI_PRELOAD_PROMISE) return MULTI_PRELOAD_PROMISE;
  const pr = loadModelsForMode(mode);
  if (mode === 'multi') { MULTI_PRELOAD_PROMISE = pr; try { loadVfxTextures(); } catch (_) {} }
  return pr;
}

export function getModelStatus() {
  return { loaded: MODELS_STATUS.loaded.slice(), errors: MODELS_STATUS.errors.slice() };
}

// ---------- model helpers ----------

function normalizeModel(src, { maxDim = 1, rotateX = 0, rotateY = 0, rotateZ = 0, ground = true, center = true } = {}) {
  const root = src.clone(true);
  root.rotation.set(rotateX, rotateY, rotateZ);
  root.updateMatrixWorld(true);
  let box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());
  const max = Math.max(size.x, size.y, size.z) || 1;
  const s = maxDim / max;
  root.scale.multiplyScalar(s);
  root.updateMatrixWorld(true);
  box = new THREE.Box3().setFromObject(root);
  const c = box.getCenter(new THREE.Vector3());
  root.position.x -= c.x;
  root.position.z -= c.z;
  if (ground) root.position.y -= box.min.y;
  else if (center) root.position.y -= c.y;
  root.updateMatrixWorld(true);
  return root;
}

function findMeshByMaterial(root, re) {
  let found = null;
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (found || !o.isMesh) return;
    const names = [
      o.name,
      o.material && o.material.name,
      o.parent && o.parent.name,
      o.parent && o.parent.parent && o.parent.parent.name,
    ].filter(Boolean);
    if (names.some((n) => re.test(n))) found = o;
  });
  return found;
}

// v2.0.1: shell.glb raw geometry is huge (meters). EVERY shell clone (reload bar, 1v1 eject, multiplayer) goes through
// this helper so its longest side is strictly a real 12-gauge shell length (~0.11–0.14 m), centred on its own origin.
function normalizeShellClone(clone, target = 0.12) {
  if (!clone) return clone;
  clone.position.set(0, 0, 0);
  clone.rotation.set(0, 0, 0);
  clone.scale.set(1, 1, 1);
  clone.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(clone);
  const sz = b.getSize(new THREE.Vector3());
  const max = Math.max(sz.x, sz.y, sz.z) || 1;
  const k = target / max;
  clone.scale.setScalar(k);
  const c = b.getCenter(new THREE.Vector3());
  clone.position.set(-c.x * k, -c.y * k, -c.z * k);
  clone.updateMatrixWorld(true);
  clone.userData.shellMax = target;
  return clone;
}

// v2.1: rescale any cloned model to an absolute world size (fixes the 10× giant handcuffs where
// scale.setScalar() wiped the normalisation scale of the cloned template) and re-centre it.
function normalizeObjectToSize(obj, target = 0.28) {
  if (!obj) return obj;
  obj.position.set(0, 0, 0);
  obj.rotation.set(0, 0, 0);
  obj.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(obj);
  const sz = b.getSize(new THREE.Vector3());
  const max = Math.max(sz.x, sz.y, sz.z) || 1;
  obj.scale.multiplyScalar(target / max);
  obj.updateMatrixWorld(true);
  const b2 = new THREE.Box3().setFromObject(obj);
  const c = b2.getCenter(new THREE.Vector3());
  obj.position.sub(c);
  obj.updateMatrixWorld(true);
  return obj;
}

function cloneDetachedMesh(mesh) {
  const tmp = mesh.clone(true);
  mesh.updateMatrixWorld(true);
  mesh.matrixWorld.decompose(tmp.position, tmp.quaternion, tmp.scale);
  return tmp;
}

function prepMeshMaterial(mesh, { cast = true, receive = false, env = 0.7 } = {}) {
  mesh.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = cast;
    o.receiveShadow = receive;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if (!m) continue;
      if (m.map) m.map.anisotropy = 4;
      if ('envMapIntensity' in m) m.envMapIntensity = env;
      m.needsUpdate = true;
    }
  });
}

function disposeGroup(g) {
  if (!g) return;
  g.traverse((o) => {
    if (o.isMesh && o.userData._temp) {
      // geometry shared from templates; only dispose temp materials if flagged
      if (o.userData._ownMat && o.material) {
        if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
        else o.material.dispose();
      }
    }
  });
  if (g.parent) g.parent.remove(g);
}

// v2.2 table felt themes (3D table mat + 4P round turntable). Each theme drives a real regenerated canvas
// texture so burgundy / obsidian / brass / navy read as true felt colors (not a green base with a tint).
export const FELT_THEMES = {
  emerald: { top: '#174737', mid: '#123f31', bot: '#0c2d25', em: 0x164535, emI: 0.95, light: 'rgba(195,215,165,' },
  burgundy: { top: '#5e1622', mid: '#45101a', bot: '#2a0910', em: 0x47101a, emI: 0.9, light: 'rgba(235,190,175,' },
  obsidian: { top: '#2a2d32', mid: '#1a1c20', bot: '#0b0c0e', em: 0x17191c, emI: 0.72, light: 'rgba(210,214,220,' },
  brass: { top: '#6f5624', mid: '#523d18', bot: '#33250d', em: 0x46320f, emI: 0.85, light: 'rgba(240,220,170,' },
  navy: { top: '#1a396b', mid: '#11274c', bot: '#081631', em: 0x10264c, emI: 0.9, light: 'rgba(180,205,240,' },
};

// v2.5 fix: real $100 bill print for the victory cash briefcase money stacks.
// The GLB ships with NO texture/UVs for the bills — only near-white speckled vertex colors (mean ≈ 0.80, noisy)
// so the stacks blew out to white popcorn under the reveal spotlights. We re-texture them with a public-domain
// US currency scan (Wikimedia Commons: "Obverse of the series 2013 $100 Federal Reserve Note.jpg", public domain)
// compressed to assets/3d/textures/cash_100.webp (1024×436). Falls back to a drawn note if the file cannot load.
const CASH_BILL_TEX = new URL('../../assets/3d/textures/cash_100.webp', import.meta.url).href;
function makeCashBillFallbackTexture() {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 436;
  const g = c.getContext('2d');
  g.fillStyle = '#dfe8d2'; g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = '#2f5c3d'; g.lineWidth = 14; g.strokeRect(14, 14, c.width - 28, c.height - 28);
  g.strokeStyle = '#4d7d5c'; g.lineWidth = 3; g.strokeRect(30, 30, c.width - 60, c.height - 60);
  g.fillStyle = '#2b5537';
  g.font = '800 150px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('100', 150, 120); g.fillText('100', c.width - 150, 120);
  g.fillText('100', 150, c.height - 110); g.fillText('100', c.width - 150, c.height - 110);
  g.fillStyle = '#8fb89a'; g.beginPath(); g.ellipse(c.width / 2, c.height / 2, 120, 150, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#22432c'; g.font = '700 46px Arial, sans-serif'; g.fillText('ONE HUNDRED DOLLARS', c.width / 2, 52);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  return tex;
}
function loadCashBillTexture() {
  return new Promise((resolve) => {
    new THREE.TextureLoader().load(CASH_BILL_TEX, (t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
      resolve(t);
    }, undefined, () => resolve(makeCashBillFallbackTexture()));
  });
}
// Box-projected UVs (per dominant normal axis) so every money stack carries the bill print on its faces
function applyCashBillUV(geo, seed = 0) {
  const pos = geo && geo.attributes && geo.attributes.position;
  if (!pos) return false;
  const nor = geo.attributes.normal;
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  const sx = Math.max(1e-6, bb.max.x - bb.min.x), sy = Math.max(1e-6, bb.max.y - bb.min.y), sz = Math.max(1e-6, bb.max.z - bb.min.z);
  const uv = new Float32Array(pos.count * 2);
  const offU = (((seed * 37) % 11) / 11) * 0.10, offV = (((seed * 53) % 7) / 7) * 0.08;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) - bb.min.x, y = pos.getY(i) - bb.min.y, z = pos.getZ(i) - bb.min.z;
    const nx = nor ? Math.abs(nor.getX(i)) : 0, ny = nor ? Math.abs(nor.getY(i)) : 1, nz = nor ? Math.abs(nor.getZ(i)) : 0;
    let u, v;
    if (ny >= nx && ny >= nz) { u = x / sx; v = z / sz; }            // top / bottom face → full bill print
    else if (nx >= nz) { u = z / sz; v = 1 - y / sy; }                // X-facing stack side
    else { u = x / sx; v = 1 - y / sy; }                              // Z-facing stack side
    uv[i * 2] = Math.max(0, Math.min(1, u * 0.94 + 0.03 + offU));
    uv[i * 2 + 1] = Math.max(0, Math.min(1, v * 0.94 + 0.03 + offV));
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  if (geo.attributes.color) geo.deleteAttribute('color');             // drop the speckled white vertex colors
  return true;
}

// Felt base texture (felt gradient + grime only — NO grid lines).
// The white grid lives on its own permanently-locked overlay texture (makeGridTexture).
function makeFeltTexture(pal = FELT_THEMES.emerald) {
  const c = document.createElement('canvas');
  c.width = 1000;
  c.height = 900;
  const W = c.width, H = c.height;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, pal.top);
  grad.addColorStop(0.5, pal.mid);
  grad.addColorStop(1, pal.bot);
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);
  let seed = 1337;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let i = 0; i < 3600; i++) {
    const x = rnd() * W, y = rnd() * H, w = 2 + rnd() * 34;
    g.strokeStyle = rnd() < 0.55 ? `rgba(3,10,8,${0.08 + rnd() * 0.18})` : `${pal.light}${0.03 + rnd() * 0.08})`;
    g.lineWidth = 0.5 + rnd() * 1.5;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + w, y + (rnd() - 0.5) * 7);
    g.stroke();
  }
  for (let i = 0; i < 60; i++) {
    const x = rnd() * W, y = rnd() * H, r = 20 + rnd() * 110;
    const rad = g.createRadialGradient(x, y, 0, x, y, r);
    rad.addColorStop(0, `rgba(0,0,0,${0.12 + rnd() * 0.16})`);
    rad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = rad;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

// v2.2 round 4P turntable felt: theme-aware base + armillary rings + seat dividers + ENLARGED 2×4 trays
// (each cell 96×78 px = 0.32×0.26 m · one 3D item fits strictly inside one cell, zero crossing).
// v2.4 (IMG_1125): clean matte dark green/charcoal round-table felt — subtle woven speckle + crisp thin
// concentric ring & crosshair grid only (no rust, no junk atlas, no dirty stains).
function makeCleanRoundFeltTexture() {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 1024;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(512, 512, 40, 512, 512, 512);
  g.addColorStop(0, '#1d3328');
  g.addColorStop(0.55, '#15261e');
  g.addColorStop(1, '#0b1511');
  x.fillStyle = g; x.fillRect(0, 0, 1024, 1024);
  // fine felt weave speckle
  let seed = 12345;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (let i = 0; i < 15000; i++) {
    const px = rnd() * 1024, py = rnd() * 1024, a = rnd();
    x.fillStyle = a < 0.5 ? 'rgba(0,0,0,0.10)' : 'rgba(180,220,190,0.045)';
    x.fillRect(px, py, 1 + (a > 0.85 ? 1 : 0), 1);
  }
  // clean circular grid: concentric rings + 8 radial ticks, subtle pale gold
  x.strokeStyle = 'rgba(226,214,170,0.34)'; x.lineWidth = 3;
  for (const rr of [498, 452, 330, 190]) { x.beginPath(); x.arc(512, 512, rr, 0, Math.PI * 2); x.stroke(); }
  x.strokeStyle = 'rgba(226,214,170,0.20)'; x.lineWidth = 1.6;
  for (let k = 0; k < 8; k++) {
    const a = k * Math.PI / 4 + Math.PI / 8;
    x.beginPath(); x.moveTo(512 + Math.cos(a) * 190, 512 + Math.sin(a) * 190); x.lineTo(512 + Math.cos(a) * 452, 512 + Math.sin(a) * 452); x.stroke();
  }
  x.strokeStyle = 'rgba(226,214,170,0.22)'; x.lineWidth = 2;
  x.beginPath(); x.moveTo(512 - 452, 512); x.lineTo(512 + 452, 512); x.moveTo(512, 512 - 452); x.lineTo(512, 512 + 452); x.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  return tex;
}

// v2.6 #32896: CLEAN solo tabletop mat — still NO double grid, NO red stains, NO ghosting (v2.5 #31874),
// but the slab now gets the tactile WEATHERED GRIT of the original br_table: multi-octave worn mottling,
// per-pixel grain, micro fibres + fine scuffs, plus a matching bump map (material roughness 0.96 · matte).
let _cleanMatBumpTex = null;
function makeCleanSoloMatTexture() {
  const W = 930, H = 1695;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  // deep slate-emerald matte felt, gently lit from the centre (same clean palette as v2.5)
  const rad = g.createRadialGradient(W / 2, H * 0.48, 40, W / 2, H * 0.5, H * 0.62);
  rad.addColorStop(0, '#22352d');
  rad.addColorStop(0.55, '#182821');
  rad.addColorStop(1, '#0e1814');
  g.fillStyle = rad; g.fillRect(0, 0, W, H);
  let seed = 20251225;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  // 1) worn weathering patches (large soft mottling — neutral dark / dusty light, never red)
  for (let i = 0; i < 150; i++) {
    const x = rnd() * W, y = rnd() * H, r = 60 + rnd() * 190;
    const light = rnd() < 0.5;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    const a = 0.028 + rnd() * 0.045;
    gr.addColorStop(0, light ? `rgba(168,186,172,${a})` : `rgba(0,0,0,${a * 1.25})`);
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // 2) per-pixel grit (fine weathered grain — strongest on the whole slab, like sanded slate / worn felt)
  const img = g.getImageData(0, 0, W, H);
  const d = img.data;
  for (let y = 0; y < H; y++) {
    // slow row drift so the grain reads as brushed/weathered nap instead of TV static
    const rowWob = Math.sin(y * 0.21) * 0.6 + Math.sin(y * 0.047) * 0.4;
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      const n = (rnd() + rnd() + rnd() - 1.5) * 21 + rowWob * 3.2;
      d[i] = Math.max(0, Math.min(255, d[i] + n * 1.0));
      d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n * 1.04));
      d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n * 0.95));
    }
  }
  g.putImageData(img, 0, 0);
  // 3) micro fibres — thousands of short hairline threads (grab the key light)
  for (let i = 0; i < 9000; i++) {
    const x = rnd() * W, y = rnd() * H, len = 3 + rnd() * 12, ang = (rnd() - 0.5) * 1.3;
    g.strokeStyle = rnd() < 0.55 ? `rgba(0,0,0,${0.05 + rnd() * 0.09})` : `rgba(214,232,216,${0.03 + rnd() * 0.055})`;
    g.lineWidth = 0.6 + rnd() * 0.7;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    g.stroke();
  }
  // 4) dry scuff scratches (sparse, long, faint)
  for (let i = 0; i < 260; i++) {
    const x = rnd() * W, y = rnd() * H, len = 18 + rnd() * 90, ang = (rnd() - 0.5) * 2.2;
    g.strokeStyle = rnd() < 0.5 ? `rgba(0,0,0,${0.10 + rnd() * 0.10})` : `rgba(205,224,208,${0.05 + rnd() * 0.08})`;
    g.lineWidth = 0.7 + rnd() * 1.1;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + Math.cos(ang) * len * 0.5 + (rnd() - 0.5) * 6, y + Math.sin(ang) * len * 0.5 + (rnd() - 0.5) * 6, x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    g.stroke();
  }
  // 5) faint hairline border seam inside the slab edge (clean, neutral — NOT a second grid)
  g.strokeStyle = 'rgba(0,0,0,0.20)'; g.lineWidth = 6;
  g.strokeRect(3, 3, W - 6, H - 6);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  // matching roughness / bump grit (grayscale noise, tiles cleanly)
  const bc = document.createElement('canvas'); bc.width = 256; bc.height = 464;
  const bg = bc.getContext('2d');
  const bim = bg.createImageData(256, 464);
  let bs = 9911;
  const brnd = () => { bs = (bs * 1664525 + 1013904223) >>> 0; return bs / 4294967296; };
  for (let i = 0; i < bim.data.length; i += 4) {
    const v = 104 + (brnd() + brnd() + brnd() - 1.5) * 92;
    bim.data[i] = bim.data[i + 1] = bim.data[i + 2] = Math.max(0, Math.min(255, v));
    bim.data[i + 3] = 255;
  }
  bg.putImageData(bim, 0, 0);
  const bump = new THREE.CanvasTexture(bc);
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(4, 7);
  bump.anisotropy = 4;
  _cleanMatBumpTex = bump;
  return tex;
}

function makeRoundFeltTexture(themeId = 'emerald', overlayOnly = false) {
  const pal = FELT_THEMES[themeId] || FELT_THEMES.emerald;
  const c = document.createElement('canvas');
  c.width = 900; c.height = 900;
  const x = c.getContext('2d');
  if (!overlayOnly) {
    x.fillStyle = pal.mid; x.fillRect(0, 0, 900, 900);
    const rad0 = x.createRadialGradient(450, 450, 40, 450, 450, 450);
    rad0.addColorStop(0, pal.top); rad0.addColorStop(0.55, pal.mid); rad0.addColorStop(1, pal.bot);
    x.fillStyle = rad0; x.fillRect(0, 0, 900, 900);
    // scratches
    let sd = 99;
    const rn = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
    for (let i = 0; i < 1200; i++) { x.strokeStyle = rn() < 0.5 ? 'rgba(0,0,0,0.12)' : `${pal.light}0.05)`; x.lineWidth = 0.7; x.beginPath(); const px = rn() * 900, py = rn() * 900; x.moveTo(px, py); x.lineTo(px + 4 + rn() * 26, py + (rn() - 0.5) * 8); x.stroke(); }
  }
  // armillary rings
  x.strokeStyle = 'rgba(232,235,196,0.8)'; x.lineWidth = 5;
  x.beginPath(); x.arc(450, 450, 405, 0, Math.PI * 2); x.stroke();
  x.lineWidth = 3; x.strokeStyle = 'rgba(232,235,196,0.45)';
  x.beginPath(); x.arc(450, 450, 385, 0, Math.PI * 2); x.stroke();
  x.beginPath(); x.arc(450, 450, 178, 0, Math.PI * 2); x.stroke();
  // radial seat dividers
  x.setLineDash([12, 10]); x.lineWidth = 3; x.strokeStyle = 'rgba(232,235,196,0.4)';
  for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4; x.beginPath(); x.moveTo(450 + Math.cos(a) * 180, 450 + Math.sin(a) * 180); x.lineTo(450 + Math.cos(a) * 385, 450 + Math.sin(a) * 385); x.stroke(); }
  x.setLineDash([]);
  // v2.2 #28275: enlarged 2×4 item tray per seat (cell 96×78 px = 0.32×0.26 m, tray centre 0.98 m from centre).
  // Outer edge 1.24 m · corners r=1.395 m stay inside the 1.48 m rim · HP panels sit at 1.37 m just outside.
  const tray = (cx, cy, rot) => {
    x.save(); x.translate(cx, cy); x.rotate(rot);
    const cw = 96, ch = 78, tw = cw * 4, th = ch * 2;
    x.strokeStyle = 'rgba(232,235,196,0.88)'; x.lineWidth = 5;
    x.strokeRect(-tw / 2, -th / 2, tw, th);
    for (let r = 0; r < 2; r++) for (let col = 0; col < 4; col++) {
      const px = -tw / 2 + col * cw, py = -th / 2 + r * ch;
      x.strokeStyle = 'rgba(232,235,196,0.7)'; x.lineWidth = 2.6;
      x.strokeRect(px + 3, py + 3, cw - 6, ch - 6);
      x.strokeStyle = 'rgba(232,235,196,0.22)'; x.lineWidth = 1.6;
      x.strokeRect(px + 12, py + 12, cw - 24, ch - 24);
    }
    x.restore();
  };
  tray(450, 450 + 294, 0);          // YOU bottom
  tray(450, 450 - 294, Math.PI);    // top opponent
  tray(450 - 294, 450, Math.PI / 2); // left
  tray(450 + 294, 450, -Math.PI / 2); // right
  const feltTex = new THREE.CanvasTexture(c);
  feltTex.colorSpace = THREE.SRGBColorSpace; feltTex.anisotropy = 8;
  return feltTex;
}

// v2.1 PERMANENT WHITE GRID OVERLAY — transparent texture with the 2×2 trays, SHELL RACK, SUPPLY,
// enlarged centre shotgun circle and labels. It sits on a MeshBasicMaterial plane above the felt,
// so theme swaps / crate / round-state transitions can never clear the white lines.
function makeGridTexture() {
  // v2.3 permanent white tray / slot overlay aligned EXACTLY to the rotated br_table.glb (IMG_1070 layout).
  // World metres ↔ canvas: x∈[-0.8704, 0.8704] → 0..620px · z∈[-1.5872, 1.5872] → 0..1130px.
  const c = document.createElement('canvas');
  c.width = 620;
  c.height = 1130;
  const W = c.width, H = c.height;
  const g = c.getContext('2d');
  const X = (wx) => ((wx / TB.top.w) + 0.5) * W;
  const Y = (wz) => ((wz / TB.top.d) + 0.5) * H;
  const line = 'rgba(246,248,226,0.96)';
  g.shadowColor = 'rgba(220,238,190,0.7)';
  g.shadowBlur = 7;
  // ---- 4 × 2×2 trays (cells 0.266 wide × 0.430 deep) ----
  const drawTray = (tr, tag, topLabel) => {
    const hw = 0.151, hd = 0.228; // v2.3 #29871: generous IMG_1070-style cells (painted slightly wider than the recess)
    const xsMin = Math.min(...tr.xs), xsMax = Math.max(...tr.xs), zsMin = Math.min(...tr.zs), zsMax = Math.max(...tr.zs);
    const x0 = xsMin - hw, x1 = xsMax + hw, z0 = zsMin - hd, z1 = zsMax + hd;
    const mx = (xsMin + xsMax) / 2, mz = (zsMin + zsMax) / 2;
    g.strokeStyle = line; g.lineWidth = 4;
    g.strokeRect(X(x0), Y(z0), X(x1) - X(x0), Y(z1) - Y(z0));
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(X(mx), Y(z0)); g.lineTo(X(mx), Y(z1));
    g.moveTo(X(x0), Y(mz)); g.lineTo(X(x1), Y(mz));
    g.stroke();
    g.lineWidth = 1.5; g.strokeStyle = 'rgba(242,245,219,0.34)';
    for (const cx of tr.xs) for (const cz of tr.zs) {
      g.strokeRect(X(cx - hw + 0.022), Y(cz - hd + 0.03), X(cx + hw - 0.022) - X(cx - hw + 0.022), Y(cz + hd - 0.03) - Y(cz - hd + 0.03));
    }
    if (tag) {
      g.shadowBlur = 2;
      g.fillStyle = 'rgba(246,247,222,0.86)';
      g.font = '700 13px "IBM Plex Mono", monospace';
      g.textAlign = 'left'; g.textBaseline = 'top';
      g.fillText(tag, X(x0) + 4, topLabel ? Y(z0) + 3 : Y(z1) - 17);
    }
  };
  drawTray(TB.tray.dealerL, 'DEALER L', true);
  drawTray(TB.tray.dealerR, 'DEALER R', true);
  drawTray(TB.tray.playerL, 'YOU L', false);
  drawTray(TB.tray.playerR, 'YOU R', false);

  // ---- centre shotgun circle ----
  g.shadowBlur = 9;
  g.strokeStyle = line; g.lineWidth = 5;
  g.beginPath();
  g.ellipse(X(TB.circle.cx), Y(TB.circle.cz), X(TB.circle.rx) - X(0), Y(TB.circle.rz) - Y(0), 0, 0, Math.PI * 2);
  g.stroke();
  g.lineWidth = 2; g.strokeStyle = 'rgba(242,245,219,0.42)';
  g.beginPath();
  g.ellipse(X(TB.circle.cx), Y(TB.circle.cz), (X(TB.circle.rx) - X(0)) * 0.9, (Y(TB.circle.rz) - Y(0)) * 0.9, 0, 0, Math.PI * 2);
  g.stroke();

  // ---- SUPPLY elevator pits (near = YOU real pit · far = DEALER) ----
  const roundRect = (wx, wz, w, d, r) => {
    const x = X(wx - w / 2), y = Y(wz - d / 2), ww = X(w) - X(0), hh = Y(d) - Y(0);
    g.beginPath();
    g.moveTo(x + r, y); g.lineTo(x + ww - r, y); g.quadraticCurveTo(x + ww, y, x + ww, y + r);
    g.lineTo(x + ww, y + hh - r); g.quadraticCurveTo(x + ww, y + hh, x + ww - r, y + hh);
    g.lineTo(x + r, y + hh); g.quadraticCurveTo(x, y + hh, x, y + hh - r);
    g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath();
  };
  const pcx = (TB.pocket.x0 + TB.pocket.x1) / 2, pcw = TB.pocket.x1 - TB.pocket.x0;
  // near (YOU) — the REAL recessed pit in Cube.011: no fill, just a crisp outline + label
  g.shadowBlur = 6; g.strokeStyle = 'rgba(246,248,226,0.95)'; g.lineWidth = 4;
  roundRect(pcx, TB.pocket.nearZ, pcw + 0.012, TB.pocket.d + 0.012, 12); g.stroke();
  // far (DEALER) — painted twin on Cube.002
  roundRect(pcx, TB.pocket.farZ, pcw + 0.012, TB.pocket.d + 0.012, 12); g.stroke();
  g.shadowBlur = 2;
  g.fillStyle = 'rgba(246,247,222,0.9)';
  g.font = '700 13px "IBM Plex Mono", monospace';
  g.textAlign = 'center'; g.textBaseline = 'bottom';
  g.fillText('SUPPLY · DEALER', X(pcx), Y(TB.pocket.farZ - TB.pocket.d / 2 - 0.014));
  g.textBaseline = 'top';
  g.fillText('SUPPLY · YOU', X(pcx), Y(TB.pocket.nearZ + TB.pocket.d / 2 + 0.014));

  // ---- v3.2.1 (#37067): the 8-slot SHELL RACK etch (frame + 'SHELL RACK' label) moved OUT of this big grid
  // texture into its own decal plane (makeRackDecalTexture · renderOrder 5 · polygonOffset · y +4 mm above the grid)
  // so the rack cover can never bury it on any GPU (iPad Safari). Nothing is drawn here for the rack any more.
  g.shadowBlur = 0;

  // table tag
  g.shadowBlur = 0;
  g.fillStyle = 'rgba(246,247,222,0.45)';
  g.font = '600 11px "IBM Plex Mono", monospace';
  g.textAlign = 'left'; g.textBaseline = 'bottom';
  g.fillText('TABLE 01 · BUCKSHOT', X(-0.845), Y(1.54));

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

// v3.2.1 (#37067): SHELL RACK etched decal — 8-slot engraved frame + 'SHELL RACK' label on its own small canvas plane
// that floats 4 mm above the felt grid (polygonOffset · renderOrder 5 · depthWrite:false) → always drawn on top,
// never buried under the rack felt cover / transparent pass order (iPad Safari WebGL included).
const RACK_DECAL = { x0: 0.178, x1: 0.692, z0: -0.050, z1: 0.100, y: 0.0088 };
function makeRackDecalTexture() {
  const W = 771, H = 225;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  const X = (wx) => ((wx - RACK_DECAL.x0) / (RACK_DECAL.x1 - RACK_DECAL.x0)) * W;
  const Y = (wz) => ((wz - RACK_DECAL.z0) / (RACK_DECAL.z1 - RACK_DECAL.z0)) * H;
  // the old grid texture was 620 px wide over 1.7408 m → this decal is ~4.2× denser (crisp on Retina / iPad)
  const k = W / ((RACK_DECAL.x1 - RACK_DECAL.x0) * (620 / 1.7408));
  const rx0 = TB.rack.x0 - TB.rack.dx / 2, rx1 = TB.rack.x0 + TB.rack.dx * (TB.rack.n - 0.5), rz0 = TB.rack.z - 0.041, rz1 = TB.rack.z + 0.041;
  const etchRect = (x, y, w, h, lw) => {
    // soft light lip (bottom-right) → reads as a shallow carved groove on felt
    g.strokeStyle = 'rgba(232,246,224,0.30)'; g.lineWidth = lw + 0.6 * k;
    g.strokeRect(x + 0.9 * k, y + 1.1 * k, w, h);
    g.strokeStyle = 'rgba(3,8,5,0.72)'; g.lineWidth = lw;
    g.strokeRect(x, y, w, h);
  };
  etchRect(X(rx0), Y(rz0), X(rx1) - X(rx0), Y(rz1) - Y(rz0), 2.2 * k);
  // inner hairline echo of the frame
  g.strokeStyle = 'rgba(3,8,5,0.34)'; g.lineWidth = 1 * k;
  g.strokeRect(X(rx0) + 3.5 * k, Y(rz0) + 3.5 * k, (X(rx1) - X(rx0)) - 7 * k, (Y(rz1) - Y(rz0)) - 7 * k);
  for (let i = 0; i < TB.rack.n; i++) {
    const xc = TB.rack.x0 + i * TB.rack.dx;
    etchRect(X(xc - 0.022), Y(TB.rack.z - 0.03), X(0.044) - X(0), Y(0.06) - Y(0), 1.6 * k);
  }
  g.font = `600 ${Math.round(11 * k)}px "IBM Plex Mono", monospace`;
  g.textAlign = 'center'; g.textBaseline = 'bottom';
  g.fillStyle = 'rgba(232,246,224,0.34)';
  g.fillText('SHELL RACK', X((rx0 + rx1) / 2) + 0.7 * k, Y(rz0 - 0.014) + 1.1 * k);
  g.fillStyle = 'rgba(8,14,10,0.82)';
  g.fillText('SHELL RACK', X((rx0 + rx1) / 2), Y(rz0 - 0.014));
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function makeNoiseTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  const img = g.createImageData(128, 128);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 110 + Math.random() * 90;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 38;
  }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

// v2.2 CRT monitor phosphor palettes (health ⚡ bolts, LIVE/BLANK, round banner, scanlines, glow light).
export const CRT_PALETTES = {
  emerald: { id: 'emerald', main: '#5cff7a', bright: '#f2fff4', soft: '#c9ffd6', dim: '#1f7a48', dim2: '#2c7a52', scan: 'rgba(92,255,122,0.045)', scan2: 'rgba(92,255,122,0.06)', glow: 'rgba(92,255,122,0.95)', light: '#5cff8a', border: '#63ff86', out: '#5d3a3a', deadBorder: '#3a1414' },
  amber: { id: 'amber', main: '#ffb454', bright: '#fff3dd', soft: '#ffe0b0', dim: '#7a5018', dim2: '#6e5024', scan: 'rgba(255,180,84,0.05)', scan2: 'rgba(255,180,84,0.065)', glow: 'rgba(255,180,84,0.95)', light: '#ffb454', border: '#ffb454', out: '#6a4a2a', deadBorder: '#3a2a14' },
  crimson: { id: 'crimson', main: '#ff5c6c', bright: '#ffecee', soft: '#ffc2c8', dim: '#7a1820', dim2: '#6e242c', scan: 'rgba(255,92,108,0.05)', scan2: 'rgba(255,92,108,0.065)', glow: 'rgba(255,92,108,0.95)', light: '#ff5c6c', border: '#ff5c6c', out: '#5d2a2e', deadBorder: '#3a1414' },
  cyan: { id: 'cyan', main: '#7fe7ff', bright: '#effcff', soft: '#c4f3ff', dim: '#175a76', dim2: '#22566c', scan: 'rgba(127,231,255,0.05)', scan2: 'rgba(127,231,255,0.065)', glow: 'rgba(127,231,255,0.95)', light: '#7fe7ff', border: '#7fe7ff', out: '#2a4a5a', deadBorder: '#14303a' },
};

// v2.2 shotgun finish tints (multiplicative on the Remington 870 PBR textures).
const FINISH_TINTS = {
  gunmetal: { tint: '#ffffff', env: 0.85 },
  matte: { tint: '#4f555c', env: 0.62 },
  gold: { tint: '#f2c574', env: 1.15 },
  rust: { tint: '#c48a5a', env: 0.72 },
};

export class BuckshotScene {
  constructor(container, opts = {}) {
    this.container = container;
    this.mode = opts.mode || 'solo'; // solo | multi
    this.mySeat = opts.mySeat || 0;
    this.seats = opts.seats || null; // [{id,name,isMe}]
    this.onItem = opts.onItem || (() => {});
    this.onShotgun = opts.onShotgun || (() => {});
    this.onShake = opts.onShake || (() => {});
    this.onItemSfx = opts.onItemSfx || null; // v3.0 1st-person item motion SFX (real CC0 recordings)
    this.itemRig = null;
    this._itemSkinSig = null;
    this._itemSkinApplied = {};
    this._itemSkinModels = {};
    this._itemSkinMap = {};
    this._lastItemMotion = null;
    this.monitorFocus = 0;
    this.aimSelect = false;
    this.aimSelectLift = 0;
    this.onReady = opts.onReady || (() => {});
    this.ready = false;
    this.destroyed = false;
    this.loaded = [];
    this.errors = [];
    this.optsOnProgress = opts.onProgress || null;
    this.state = null;
    this.itemSig = '';
    this.pickables = [];
    this.raycastTargets = [];
    this.hoverKey = null;
    this.hovered = null;
    this.hover = null;
    this.onHover = opts.onHover || (() => {});
    this.onDealLand = opts.onDealLand || (() => {}); // v2.9.1 #35149: item actually lands in its slot → landing SFX
    this.onCrateClick = opts.onCrateClick || null; // v3.1 #35797/#35808: supply crate clicked while waiting to open
    this.cratePhase = 'hidden'; // v3.1: hidden | incoming | waiting | opened | leaving
    this.cratePhaseT0 = 0;
    this.crateT = 0;
    this._crateWaiters = [];
    this._crateOpenFired = false;
    this._imWaiters = []; // v3.1 #35954: wait for a 1st-person item motion to finish (heal sequence order)
    this.tweens = {};
    this.shells = [];
    this.aimTarget = null;
    this.gunYaw = 0;
    this.gunTargetYaw = 0;
    this.gunPitch = 0;
    this.gunTargetPitch = 0;
    this.recoil = 0;
    this.flashT = 0;
    this.shake = 0;
    this.flinch = 0;
    this.flinchWho = null;
    this.time = 0;
    this.camBase = new THREE.Vector3(0, 1.35, 3.35);
    this.camPos = new THREE.Vector3(0, 1.35, 3.35);
    this.camLook = new THREE.Vector3(0, 0.55, -0.35);
    this.camLookTarget = new THREE.Vector3(0, 0.55, -0.35);
    this.inspectHoldUntil = 0;
    this.fitSig = '';
    this.screenGlow = 0;
    this.models = {};
    this.templates = {};
    // v2.1 state: VFX textures, selected item, dealer acts, shell reveal timeline, crate hatch
    this.vfx = null;
    this.selectedItemKey = null;
    this.vfxPuffs = [];
    this.dealerAnim = { mode: 'idle', t: 0, dur: 0, stayDown: false, down: 0, rising: 0, sink: 0 };
    this.dealerPropAnim = null;
    this.reveal = null;
    this.caseReveal = null;
    this._briefcaseModel = null;
    this.pumpT = 0;
    this.crateRaise = 0;
    this.crateOpen = 0;
    // dealer hands relax/aim: fingers droop gently when idle (see _handPose)
    this.crateBaseY = 0.02;
    this.crateSinkY = -0.46;
    // v2.2 fps rig calibration (tuned against screenshots: model normalized to 1.0 m inside holder)
    this._fpsCal = { rx: 0, ry: Math.PI, rz: 0, sc: 1.0 };
    this.blackoutAt = 0;
    this.dealerGunAnim = { mode: 'idle', t: 0, dur: 0, from: 'idle' };
    this.aimSeatGlow = 0;
    // v2.4 perf (#30946): reusable scratch objects (zero per-frame GC) + canvas/texture dirty signatures
    this._tmpV3 = new THREE.Vector3();
    this._tmpV3b = new THREE.Vector3();
    this._tmpV3c = new THREE.Vector3();
    this._tmpBox = new THREE.Box3();
    this._poseCache = new Map();
    this._monSig = '';
    this._scoreSig = '';
    this._drawMonitorCalls = 0;
    this._drawScoreCalls = 0;
    this._dealerLean = 0;
    this._pickQueued = false;
    if (typeof window !== 'undefined') {
      window.__BS_SCENES__ = window.__BS_SCENES__ || [];
      window.__BS_SCENES__.push(this);
    }
    this.initPromise = this._init();
  }

  async _init() {
    // v3.2.3: 전 기기 자동 적응형 품질 프로파일 — 기기(GPU·메모리·코어·UA) 1차 판별 → low / balanced / high
    // (그래픽 하한선 유지: 텍스처·모델·조명·대비는 그대로, 비용만 눈에 안 띄는 곳에서 줄인다)
    if (!this._qualityParams) {
      const qd = detectQuality();
      this._qualityInitial = qd.id;
      this._qualityReason = qd.reason;
      this._qualityDevice = {
        gpu: String((qd.device && qd.device.gpu) || '').slice(0, 80),
        memory: qd.device ? qd.device.memory : null,
        cores: qd.device ? qd.device.cores : null,
        software: !!(qd.device && qd.device.software),
        iOS: !!(qd.device && qd.device.ios),
        iPad: !!(qd.device && qd.device.iPad),
      };
      this.qualityProfile = qd.id;
      this._qualityParams = tierOf(qd.id);
      applyDomTier(qd.id);
    }
    for (let attempt = 0; ; attempt++) {
      try {
        this.renderer = new THREE.WebGLRenderer({ antialias: !!this._qualityParams.antialias, alpha: false, powerPreference: 'high-performance' });
        break;
      } catch (e) {
        // low 등급 antialias:false 실패 시 기본값으로 폴백
        try { this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' }); break; } catch (e2) {
          // v3.5.3 (#39271): context creation can fail transiently right after a previous context was force-released —
          // retry twice after a short pause instead of giving up with a black home stage.
          if (attempt < 2 && !this.destroyed) { await new Promise((r) => setTimeout(r, 260 * (attempt + 1))); continue; }
          this.errors.push('WebGL: ' + (e2 && e2.message ? e2.message : e2));
          throw e2;
        }
      }
    }
    if (this.destroyed) return;
    const renderer = this.renderer;
    // v2.5: production perf — skip three's per-program validateProgram() debug check (it also throws spurious
    // VALIDATE_STATUS console errors under software WebGL when several tabs share one GPU process).
    try { renderer.debug.checkShaderErrors = false; } catch (_) {}
    // Lo-fi indie-horror render: soft PS1-era haze (CSS filter adds gentle blur on top).
    // v2.4 perf (#30946): explicit DPR cap on iPad/mobile so Safari never burns 4× fillrate behind the grain/scan lines.
    // v3.2.3: balanced/high 는 기존 0.9 / 0.8 그대로(선명도 동일) · low 만 0.78 / 0.70 + MSAA off
    this._applyPixelRatio();
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = true;
    // v2.4 perf (#30946): single-pass PCF instead of multi-tap PCFSoft — tighter, cheaper on iPad
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false; // #31638: re-render shadows only every N-th frame (see _loop · profile.shadowEvery)
    this._shadowTick = 0;
    renderer.domElement.className = 'bs3d-canvas';
    renderer.domElement.setAttribute('aria-label', '3D 벅샷 룰렛 테이블');
    this.container.appendChild(renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#040507');
    this.scene.fog = new THREE.FogExp2('#05070a', 0.08);

    this.camera = new THREE.PerspectiveCamera(48, 1, 0.05, 60);
    this.scene.add(this.camera); // camera must be in the graph so camera-space FP item props render

    // ---- lights: twin dramatic overhead spots + low fill (v2.4 perf #30946: pruned 5 redundant washes —
    // 21 lights → 11 so every PBR material evaluates half as many lights per pixel on iPad) ----
    const amb = new THREE.HemisphereLight('#737f9c', '#1b130d', 0.56);
    this.scene.add(amb);
    const warm = new THREE.SpotLight('#ffd5a4', 62, 13, 0.55, 0.62, 1.5);
    warm.position.set(-1.75, 3.1, 1.35);
    warm.target.position.set(0, 0, -0.05);
    warm.castShadow = true;
    // #31638: trimmed shadow resolution · v3.2.3 low 등급은 512 고정 (balanced/high 는 기존 768/512 그대로)
    const smSize = (this._qualityParams && this._qualityParams.shadowSize) || ((window.innerWidth || 1024) < 700 ? 512 : 768);
    warm.shadow.mapSize.set(smSize, smSize);
    warm.shadow.bias = -0.0008;
    this.scene.add(warm, warm.target);
    const cool = new THREE.SpotLight('#8fb6ff', 36, 12, 0.5, 0.65, 1.5);
    cool.position.set(1.9, 3.05, -1.1);
    cool.target.position.set(0, 0, -0.05);
    this.scene.add(cool, cool.target);
    this.spotWarm = warm;
    this.spotCool = cool;
    const rimDealer = new THREE.SpotLight('#ff9b70', 32, 7, 0.5, 0.72, 1.4);
    rimDealer.position.set(-0.55, 2.6, -1.3);
    rimDealer.target.position.set(0, 1.12, -1.75);
    this.scene.add(rimDealer, rimDealer.target);
    this.ambLight = amb;
    this.rimDealerLight = rimDealer;
    if (typeof this.optsOnProgress === 'function') { try { this.optsOnProgress(0.05, 'assets'); } catch (_) {} }
    const models = await loadModelsForMode(this.mode, (done, total, key) => {
      if (typeof this.optsOnProgress === 'function') { try { this.optsOnProgress(0.05 + 0.72 * (done / Math.max(1, total)), key); } catch (_) {} }
      if (this.onLoadProgress) { try { this.onLoadProgress(done, total, key); } catch (_) {} }
    });
    this.models = models || {};
    if (typeof this.optsOnProgress === 'function') { try { this.optsOnProgress(0.8, 'vfx'); } catch (_) {} }
    try {
      this.vfx = await loadVfxTextures();
    } catch (_) {
      this.vfx = null;
    }
    if (this.destroyed) return;
    this.loaded = getModelStatus().loaded.slice();
    this.errors = getModelStatus().errors.slice();
    if (this.destroyed) return;

    this._buildRoom();
    this._buildTable();
    this._buildRoundTable();
    this._buildDealerAndSeats();
    this._buildShotgun();
    this._buildMonitor();
    this._registerStaticHoverTargets();
    this._buildItemTemplates();
    this._buildCrate();
    this._buildStageProps();
    this._buildWaiver();
    this._buildBriefcase();
    // v2.7.1 #34371: the overhead multi scoreboard is built ONLY for a real multiplayer table — a solo/home scene
    // never even creates it, so a stale "WAITING FOR PLAYERS…" board can never leak into solo play.
    if (this.mode === 'multi') this._buildScoreboard();
    // v3.0: 1st-person item use motion rig (camera-space Bézier prop + sparks + real SFX)
    if (this.mode !== 'home' && this.mode !== 'gliding' && this.mode !== 'home-done') {
      try {
        this.itemRig = new ItemMotionRig({
          parent: this.camera,
          container: this.container,
          getModel: (key, skinned) => this._rawItemModel(key, skinned),
          onSfx: (name) => { try { if (this.onItemSfx) this.onItemSfx(name); } catch (_) {} },
          onDone: (key, skinned) => {
            this._lastItemMotionDone = { key, skinned, at: Date.now() };
            this._resolveItemMotionWaiters(key);
          },
        });
      } catch (e) {
        console.warn('[BLUFF CLUB] item motion rig failed:', e && e.message ? e.message : e);
        this.itemRig = null;
      }
    }
    this._applyCosmetics();
    // v3.1 #35933: `_applyCosmetics()` no-ops until `ready` — apply the equipped item-skin map explicitly here so the
    // skin GLBs start loading BEFORE the warm-up awaits them (otherwise the first skinned item use compiles at runtime).
    try {
      const ds0 = (typeof document !== 'undefined' && document.body && document.body.dataset) || {};
      const smap0 = JSON.parse(ds0.itemskins || '{}');
      this._applyItemSkins(smap0 || {});
    } catch (_) {}
    // v3.1 #35933: preload + GPU-warm every equipped item skin, default holder and Kenney motion sprite BEFORE the table
    // becomes interactive — the first item use then hits an already-compiled shader/texture instead of freezing mid-animation.
    if (this.mode !== 'home' && this.mode !== 'gliding' && this.mode !== 'home-done') {
      try { await this._prewarmItemMotion(); } catch (_) {}
      if (this.destroyed) return;
    }
    if (this.mode === 'home') this._scatterHomeShells();
    // v2.2 #29052: player first-person arms are HIDDEN per user request — only the clean remington_870.glb is shown
    this.fpsRig = null;

    this.resize();
    this._bindEvents();
    this.ready = true;
    // v3.4: apply room theme + lighting mood + cosmetics as soon as the scene is ready (also home stage)
    try { this._applyCosmetics(); } catch (_) {}
    this._applyState();
    this._loop();
    this.onReady(this);
  }

  _buildRoom() {
    const roomSrc = this.models.room;
    if (roomSrc) {
      const room = normalizeModel(roomSrc, { maxDim: 10.8, ground: false, center: true });
      // hide the centre wooden chair + coils so our table sits dead-centre in the interrogation room
      room.traverse((o) => {
        const n = `${o.name || ''} ${o.parent ? o.parent.name || '' : ''}`.toLowerCase();
        if (/chair|coil|chain|rope|wood|cardboard|debris|column/i.test(n)) o.visible = false;
      });
      prepMeshMaterial(room, { cast: false, receive: true, env: 0.45 });
      room.traverse((o) => {
        if (!o.isMesh) return;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach((m) => {
          if (m && m.isMeshStandardMaterial) {
            m.roughness = Math.max(0.72, m.roughness === undefined ? 0.9 : m.roughness);
            m.color.multiplyScalar(0.9);
          }
        });
      });
      const box = new THREE.Box3().setFromObject(room);
      const size = box.getSize(new THREE.Vector3());
      // keep the floor just under the table legs
      room.position.y -= box.min.y + 1.12;
      this.room = room;
      this.roomBox = { size, min: box.min.clone(), max: box.max.clone() };
      this.scene.add(room);
      // v2.1: record overhead ceiling/plank meshes so the 3-4P seated camera can hide any low beam
      room.updateMatrixWorld(true);
      this.ceilingBits = [];
      room.traverse((o) => {
        if (!o.isMesh || !o.visible) return;
        const b = new THREE.Box3().setFromObject(o);
        if (b.isEmpty()) return;
        if (b.min.y > 1.45 && (b.min.y + b.max.y) / 2 > 1.85) this.ceilingBits.push(o);
      });
    } else {
      this._buildFallbackRoom();
    }

    // atmospheric dust motes in the spotlight beams
    const dustGeo = new THREE.BufferGeometry();
    const N = 220;
    const arr = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      arr[i * 3] = (Math.random() - 0.5) * 5.4;
      arr[i * 3 + 1] = 0.1 + Math.random() * 2.4;
      arr[i * 3 + 2] = (Math.random() - 0.5) * 3.8;
    }
    dustGeo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    const dustMat = new THREE.PointsMaterial({ color: 0xffe2b5, size: 0.012, transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending });
    this.dust = new THREE.Points(dustGeo, dustMat);
    this.dustGeo = dustGeo;
    this._dustFull = N;
    const dustN = Math.min(N, (this._qualityParams && this._qualityParams.dust) || N);
    if (dustN < N) dustGeo.setDrawRange(0, dustN);
    this.scene.add(this.dust);
  }

  _buildFallbackRoom() {
    const g = new THREE.Group();
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x1a1412, roughness: 0.95 });
    const floorMat = new THREE.MeshStandardMaterial({ color: 0x0e0d0c, roughness: 0.9 });
    const back = new THREE.Mesh(new THREE.BoxGeometry(9.5, 3.8, 0.18), wallMat);
    back.position.set(0, 1.0, -4.6);
    const left = back.clone();
    left.rotation.y = Math.PI / 2;
    left.position.set(-4.7, 1.0, 0);
    const right = left.clone();
    right.position.x = 4.7;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(9.5, 9.2), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.96;
    const ceil = floor.clone();
    ceil.position.y = 3.0;
    ceil.rotation.x = Math.PI / 2;
    g.add(back, left, right, floor, ceil);
    this.room = g;
    this.roomBox = { size: new THREE.Vector3(9.5, 4, 9.2), min: new THREE.Vector3(-4.7, -0.96, -4.6), max: new THREE.Vector3(4.7, 3, 4.6) };
    this.scene.add(g);
  }

  _buildTable() {
    // v2.3: authentic Buckshot Roulette Table (br_table.glb · mihirdoesvfx · CC BY-NC 4.0) replaces the flat table.glb.
    // Cube.001 = rusted frame + recesses + built-in TV housing · Cube.011/Cube.002 = the two movable tabletop slabs.
    const bt = this.models && this.models.br_table;
    if (bt) {
      try {
        this._buildBrTable(bt);
        return;
      } catch (e) {
        console.warn('[BLUFF CLUB] br_table build failed:', e && e.message ? e.message : e);
      }
    }
    // fallback steel-box table (only if br_table.glb missing)
    const table = new THREE.Group();
    const top = new THREE.Mesh(new THREE.BoxGeometry(2.95, 0.08, 2.6), new THREE.MeshStandardMaterial({ color: 0x2a2d30, metalness: 0.8, roughness: 0.45 }));
    top.position.y = -0.04;
    top.castShadow = true;
    top.receiveShadow = true;
    table.add(top);
    this.table = table;
    this.scene.add(table);
    const w = 3.4, d = 3.0;
    const gridTex = makeGridTexture();
    this.gridOverlay = new THREE.Mesh(new THREE.PlaneGeometry(TB.top.w, TB.top.d), new THREE.MeshBasicMaterial({ map: gridTex, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    this.gridOverlay.rotation.x = -Math.PI / 2;
    this.gridOverlay.position.set(0, 0.012, 0);
    this.gridOverlay.renderOrder = 2;
    this.scene.add(this.gridOverlay);
    this.gridTexture = gridTex;
    this._buildLifts();
  }

  _buildBrTable(src) {
    const root = new THREE.Group();
    // v2.3 #29587/#29598: rotate ENTIRE br_table.glb root −90° about Y → table runs DEEP front-to-back (IMG_1070).
    // Native separated slabs Cube.002 / Cube.011 are animated straight along world Y inside their real cutouts.
    const spin = new THREE.Group();
    spin.rotation.y = -Math.PI / 2;
    spin.position.set(4.4 * TB.K, 0, 0);
    const inner = src.clone(true);
    inner.scale.setScalar(TB.K);
    inner.position.set(0, 0.051 * TB.K, 0);
    spin.add(inner);
    root.add(spin);
    root.updateMatrixWorld(true);
    const pick = {};
    inner.traverse((o) => {
      if (!o.isMesh) return;
      const nm = `${o.name || ''} ${(o.material && o.material.name) || ''}`;
      for (const [key, re] of [['slabR', /Cube\.?011/i], ['slabL', /Cube\.?002/i], ['monDetail', /Procedural/i], ['main', /Cycles/i], ['concrete', /concrete/i], ['metal', /Metal_0|_Metal_/i], ['under', /Material\.?003/i]]) {
        if (re.test(nm)) { if (!pick[key]) pick[key] = o; break; }
      }
    });
    const tune = (m, o = {}) => {
      if (!m) return;
      prepareReadableMaterials(m, { env: o.env === undefined ? 0.5 : o.env, rough: o.rough === undefined ? 0.6 : o.rough, metal: o.metal === undefined ? 0.2 : o.metal });
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      for (const mat of mats) {
        if (!mat) continue;
        if (mat.isMeshStandardMaterial) {
          mat.color.setRGB(o.r === undefined ? 1 : o.r, o.g === undefined ? 1 : o.g, o.b === undefined ? 1 : o.b);
          mat.roughness = o.rough === undefined ? 0.62 : o.rough;
          mat.metalness = o.metal === undefined ? 0.3 : o.metal;
          mat.envMapIntensity = o.env === undefined ? 0.5 : o.env;
          if (o.emColor !== undefined) { mat.emissive.setHex(o.emColor); mat.emissiveIntensity = o.em === undefined ? 0.1 : o.em; }
        }
        mat.needsUpdate = true;
      }
      m.castShadow = false; m.receiveShadow = true;
    };
    // rusted frame stays warm iron · tabletop slabs & felt get a DEEP SLATE-EMERALD / CHARCOAL matte so the
    // white grid + recessed pits pop crisply (steering #29587/#29598)
    tune(pick.main, { r: 0.80, g: 0.74, b: 0.68, rough: 0.66, metal: 0.36, emColor: 0x140e09, em: 0.06 });
    tune(pick.metal, { r: 0.84, g: 0.80, b: 0.74, rough: 0.42, metal: 0.62, emColor: 0x0f0b07, em: 0.04 });
    tune(pick.monDetail, { r: 0.90, g: 0.86, b: 0.80, rough: 0.5, metal: 0.35, emColor: 0x0f0b07, em: 0.05 });
    tune(pick.slabR, { r: 0.46, g: 0.58, b: 0.52, rough: 0.78, metal: 0.18, env: 0.4, emColor: 0x0a1310, em: 0.16 });
    tune(pick.slabL, { r: 0.46, g: 0.58, b: 0.52, rough: 0.78, metal: 0.18, env: 0.4, emColor: 0x0a1310, em: 0.16 });
    tune(pick.under, { rough: 0.9, metal: 0.1 });
    tune(pick.concrete, { rough: 0.95, metal: 0.05 });
    if (pick.concrete) { pick.concrete.material.color.setHex(0x2a2622); pick.concrete.material.emissiveIntensity = 0; }
    if (pick.under) { pick.under.material.color.setHex(0x3a3833); pick.under.material.emissiveIntensity = 0; }
    // v2.5 #31874: replace the rusted/painted br_table slab texture with ONE clean matte mat (zero stains/double grid)
    const cleanMatTex = makeCleanSoloMatTexture();
    for (const sl of [pick.slabR, pick.slabL]) {
      if (!sl) continue;
      const mats = Array.isArray(sl.material) ? sl.material : [sl.material];
      for (const m of mats) {
        if (!m) continue;
        m.map = cleanMatTex;
        if (m.isMeshStandardMaterial) {
          m.color.set('#ffffff');
          // v2.6 #32896: rough matte weathered slab (roughness 0.96) + grit bump so the grain catches the key light
          m.roughness = 0.96;
          m.metalness = 0.04;
          m.envMapIntensity = 0.18;
          m.emissive.setHex(0x0b1511);
          m.emissiveIntensity = 0.25;
          m.bumpMap = _cleanMatBumpTex || null;
          m.bumpScale = 0.012;
        }
        m.needsUpdate = true;
      }
    }
    this._slabMap = cleanMatTex;
    // bake the two NATIVE movable slabs out of the Sketchfab hierarchy (local = world; slide along world Y only)
    this._slabs = [];
    for (const key of ['slabR', 'slabL']) {
      const raw = pick[key];
      if (!raw) continue;
      raw.updateWorldMatrix(true, false);
      const c = raw.clone(true);
      raw.matrixWorld.decompose(c.position, c.quaternion, c.scale);
      c.matrixAutoUpdate = true;
      c.castShadow = false; c.receiveShadow = true;
      c.userData.homeY = c.position.y;
      if (raw.parent) raw.parent.remove(raw);
      root.add(c);
      this._slabs.push(c);
      this[key] = c;
    }
    // v2.3 #30522: hide br_table.glb's jagged rail monitor sub-meshes; mount our own clean sloped matte-black
    // HP wedge parallel to the RIGHT rail (IMG_1070), tilted up-left toward the player.
    for (const k of ['monDetail', 'metal']) {
      const m = pick[k];
      if (m && m.parent) m.parent.remove(m);
      pick[k] = null;
    }
    this._initHudCanvases();
    this.scene.add(root);
    this.tableRoot = root;
    // v2.5 fix (#32537): br_table.glb still carried a slanted brass cover/lid plate over the SHELL RACK strip
    // (x 0.213–0.661 · y −0.017–0.062 · z −0.016–0.065) rising diagonally above the tabletop and slicing straight
    // through the painted "SHELL RACK" label in close-ups. It lives in TWO meshes of the source file — the
    // Cube.001 frame (Cube001_Cycles…) AND the Cube.011 slab (Cube011_Material_0 · shares geometry with its clone).
    // Drop every triangle of those meshes that reaches above the tabletop (y > 0.012) inside the rack footprint —
    // nothing else of the table sits in that volume (flat slab/tabletop faces stay at y ≈ 0.005 and are kept).
    {
      try {
        root.updateMatrixWorld(true);
        const trimTargets = [pick.main, pick.slabR, pick.slabL, this.slabR, this.slabL].filter((m) => m && m.isMesh && m.geometry && m.geometry.index);
        const doneGeo = new Set();
        const v = new THREE.Vector3();
        for (const mesh of trimTargets) {
          const geo = mesh.geometry;
          if (doneGeo.has(geo)) continue;
          doneGeo.add(geo);
          const pAttr = geo.attributes.position;
          const idx = geo.index;
          const wp = (i) => { v.fromBufferAttribute(pAttr, i).applyMatrix4(mesh.matrixWorld); return [v.x, v.y, v.z]; };
          const keep = [];
          for (let t = 0; t < idx.count; t += 3) {
            const ia = idx.getX(t), ib = idx.getX(t + 1), ic = idx.getX(t + 2);
            const a = wp(ia), b2 = wp(ib), c = wp(ic);
            const minx = Math.min(a[0], b2[0], c[0]), maxx = Math.max(a[0], b2[0], c[0]);
            const miny = Math.min(a[1], b2[1], c[1]), maxy = Math.max(a[1], b2[1], c[1]);
            const minz = Math.min(a[2], b2[2], c[2]), maxz = Math.max(a[2], b2[2], c[2]);
            const hitsPlate = maxx > 0.19 && minx < 0.69 && maxz > -0.035 && minz < 0.085 && maxy > 0.012 && miny < 0.075;
            if (hitsPlate) continue;
            keep.push(ia, ib, ic);
          }
          if (keep.length !== idx.count) {
            const ng = geo.clone();
            ng.setIndex(keep);
            ng.computeBoundingSphere();
            // every mesh sharing this BufferGeometry (e.g. the baked movable slab clone) gets the trimmed copy
            root.traverse((o) => { if (o.isMesh && o.geometry === geo) o.geometry = ng; });
          }
        }
      } catch (e) {
        console.warn('[BLUFF CLUB] shell-rack plate trim failed:', e && e.message ? e.message : e);
      }
    }
    this.table = root;
    this.tableSize = new THREE.Vector3(TB.top.w + 0.45, 1.7, TB.top.d + 0.56);
    this.squareTableBits = [];
    this.mat = null;
    this.gridTexture = makeGridTexture();
    const gridMat = new THREE.MeshBasicMaterial({ map: this.gridTexture, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const grid = new THREE.Mesh(new THREE.PlaneGeometry(TB.top.w, TB.top.d), gridMat);
    grid.rotation.x = -Math.PI / 2;
    grid.position.set(0, 0.0048, 0);
    grid.renderOrder = 2;
    this.gridOverlay = grid;
    this.scene.add(grid);
    // v3.2.1 (#37067): SHELL RACK etched decal on its own plane — sits 4 mm above the felt grid, polygonOffset +
    // renderOrder 5 + depthWrite:false → drawn last, always crisp on top (iPad Safari included).
    {
      const rackDecal = new THREE.Mesh(
        new THREE.PlaneGeometry(RACK_DECAL.x1 - RACK_DECAL.x0, RACK_DECAL.z1 - RACK_DECAL.z0),
        new THREE.MeshBasicMaterial({ map: makeRackDecalTexture(), transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })
      );
      rackDecal.rotation.x = -Math.PI / 2;
      rackDecal.position.set((RACK_DECAL.x0 + RACK_DECAL.x1) / 2, RACK_DECAL.y, (RACK_DECAL.z0 + RACK_DECAL.z1) / 2);
      rackDecal.renderOrder = 5;
      rackDecal.name = 'shellRackDecal';
      this.rackDecal = rackDecal;
      this.scene.add(rackDecal);
    }
    // warm key light over the portrait tabletop so the slate slabs + recessed pits read clearly
    const rimR = new THREE.PointLight('#ffb27a', 10, 6.5, 2);
    rimR.position.set(2.35, 1.55, 0.25);
    this.scene.add(rimR);
    this.consoleRimLight = rimR;
    const tableKey = new THREE.SpotLight('#ffe0bc', 30, 8, 0.7, 0.7, 1.3);
    tableKey.position.set(0.1, 2.6, 0.7);
    tableKey.target.position.set(0, 0, -0.05);
    this.scene.add(tableKey, tableKey.target);
    this.tableKey = tableKey;
    this._buildShellRack();
    this._buildTableCovers();
    // v3.2 #36244: no dark floor plate, no dark strip — SHELL RACK blends into the green felt (transparent etched grid only).
  }

  // v2.3 #29727: keep the tabletop SOLID & FLUSH at rest — Cube.011's recessed tray troughs get flat opaque covers
  // and the real SUPPLY pit gets a hinged hatch lid (flush closed at rest; opens ONLY during the lift's rise).
  _buildTableCovers() {
    if (!this.tableRoot) return;
    // #29904: covers reuse br_table.glb's OWN weathered slab texture (rough 0.96 · metal 0.02 → ZERO plastic shine)
    const mkCoverMat = (w, d) => {
      const map = this._slabMap || null;
      if (map) {
        const t = map.clone();
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.repeat.set(Math.min(0.3, w / 1.74), Math.min(0.45, d / 1.74));
        t.offset.set(0.31, 0.08); // mid-patch of the slab atlas (warm weathered paint — avoids the dark recess zone)
        t.needsUpdate = true;
        return new THREE.MeshStandardMaterial({ map: t, color: new THREE.Color(0.98, 1.12, 1.04), roughness: 0.94, metalness: 0.06, envMapIntensity: 0.3, emissive: 0x1c1510, emissiveIntensity: 0.34 });
      }
      return new THREE.MeshStandardMaterial({ color: 0x6a544c, roughness: 0.96, metalness: 0.02 });
    };
    let coverMat = null;
    // near trays on Cube.011 (tray wells): left & right — thin slate plates flush with the slab top
    const hw = TB.cellHalf.w, hd = TB.cellHalf.d;
    for (const tr of [TB.tray.playerL, TB.tray.playerR]) {
      const xs = tr.xs, zs = tr.zs;
      const w = (Math.max(...xs) - Math.min(...xs)) + hw * 2;
      const d = (Math.max(...zs) - Math.min(...zs)) + hd * 2;
      const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2;
      if (!coverMat) coverMat = mkCoverMat(w, d);
      const plate = new THREE.Mesh(new THREE.BoxGeometry(w, 0.004, d), coverMat);
      plate.position.set(cx, -0.0024, cz); // TOP at −0.0004 → EXACTLY flush with the slab top (#29855)
      plate.receiveShadow = true;
      this.tableRoot.add(plate);
    }
    // v3.2 #36244 (IMG_1165): the br_table.glb recessed rack tray (dark rim + cream metal floor) is covered with a
    // SLAB/FELT-MATCHED plate (same weathered mat as the surrounding tabletop) — NOT a black board any more. The whole
    // SHELL RACK area now reads as continuous green felt, with the 8-slot frame + 'SHELL RACK' etched into it by the
    // transparent grid overlay above (top of cover 0.0042 → just under the grid overlay plane at 0.0048).
    {
      // v3.2.1 (#37067): the old alpha-feathered, texture-cloned rack cover rendered as a gray rectangle on iPad and
      // sorted ON TOP of the etched SHELL RACK decal (getray patch + invisible frame/text: IMG_1170). It is now a plain
      // OPAQUE plane that shares the tabletop slab's OWN material and samples the EXACT same felt texels it replaces
      // (same formula Cube.011 / Cube.002 use: u = 0.5734 + 0.29776·(x − 0.213) · v = 0.4951 − 0.29892·z), so the
      // felt continues seamlessly on every GPU with no transparency, no sorting and no color mismatch.
      const slabSrc = this.slabR || this.slabL;
      let rackMat = null;
      if (slabSrc && slabSrc.material) {
        // v3.4.2 (#38311): own clone (never tint the slab) + tone match — the source texture's rack/tray texels are ~10%
        // brighter than the surrounding felt, so the bare quad showed as a grey rectangle on the felt (all 4 room themes).
        const baseMat = Array.isArray(slabSrc.material) ? slabSrc.material[0] : slabSrc.material;
        rackMat = baseMat.clone();
        rackMat.color.multiply(new THREE.Color(0.90, 0.82, 0.81));
      }
      if (!rackMat) {
        const rt = this._slabMap ? this._slabMap.clone() : null;
        rackMat = mkCoverMat(0.74, 0.40);
        if (rt) { rackMat.map = rt; rackMat.needsUpdate = true; }
      }
      const rackGeo = new THREE.PlaneGeometry(0.74, 0.40);
      try {
        const pos = rackGeo.attributes.position, uv = rackGeo.attributes.uv;
        const cx0 = 0.435, cz0 = -0.012;
        for (let i = 0; i < pos.count; i++) {
          const wx = cx0 + pos.getX(i), wz = cz0 - pos.getY(i); // plane local +y → world −z after rotation.x = −π/2
          uv.setXY(i, 0.5734 + 0.29776 * (wx - 0.213), 0.4951 - 0.29892 * wz);
        }
        uv.needsUpdate = true;
      } catch (_) {}
      const rackCover = new THREE.Mesh(rackGeo, rackMat);
      rackCover.rotation.x = -Math.PI / 2;
      rackCover.position.set(0.435, 0.0042, -0.012); // world x 0.065…0.805 · z −0.212…0.188 (covers the recessed rack tray)
      rackCover.receiveShadow = true;
      rackCover.name = 'shellRackFeltCover';
      this.tableRoot.add(rackCover);
      this.rackFeltCover = rackCover;
      this.rackLineStrip = null;
    }
    // SUPPLY pit hinged hatch (long rear edge at z = nearZ − d/2)
    const pcx = (TB.pocket.x0 + TB.pocket.x1) / 2;
    const pw = (TB.pocket.x1 - TB.pocket.x0) + 0.008, pd = TB.pocket.d + 0.008;
    const hinge = new THREE.Group();
    hinge.position.set(pcx, 0.003, TB.pocket.nearZ - pd / 2);
    const hatchMat = mkCoverMat(pw, pd);
    const hatch = new THREE.Mesh(new THREE.BoxGeometry(pw, 0.004, pd), hatchMat);
    hatch.position.set(0, 0, pd / 2);
    hinge.add(hatch);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(pw, 0.007, 0.010), new THREE.MeshStandardMaterial({ color: 0x9d8248, metalness: 0.85, roughness: 0.36, emissive: 0x241a08, emissiveIntensity: 0.5 }));
    strip.position.set(0, 0.001, pd - 0.008);
    hinge.add(strip);
    this.tableRoot.add(hinge);
    this.supplyHatch = hinge;
  }

  // v2.3 #29631: 3D 8-slot SHELL RACK rig on br_table's right-side rack strip — dark recessed wells + brass dividers
  // + a hinged lid along the long REAR edge that flips down flush into the table after the reveal (sr_end_02–05).
  _buildShellRack() {
    if (!this.tableRoot) return;
    const cx = TB.rack.x0 + TB.rack.dx * (TB.rack.n - 1) / 2;
    const cz = TB.rack.z;
    const w = TB.rack.dx * TB.rack.n + 0.012;   // ≈0.471
    const d = 0.088;
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);
    // v3.2 #36244 (IMG_1165): the opaque matte-black floor plate AND the dark rear strip are REMOVED — they read as
    // a separate black rectangle pasted on the green felt. No raised brass rails either: the 8-slot frame + 'SHELL
    // RACK' label now live in the transparent grid overlay as a thin etched engraving straight on the felt.
    // Keep an (empty) rackRig group so existing show/hide + reveal bookkeeping keeps working unchanged.
    this.tableRoot.add(g);
    this.rackFloor = null;
    this.rackRig = { g, hinge: null, lid: null, w, d, cx, cz, open: 0, target: 0 };
  }

  // v2.3: two SUPPLY lifts — YOU = rises straight out of the REAL recessed pit cut into Cube.011 (near, floor −0.453);
  // v3.2.2 (#37210): clone the REAL Soviet ammo crate (lil_bentley, CC BY 4.0) for a lift platform.
  //   · wrapper group first → normalizeModel may rotate/scale the wrapper without touching the Sketchfab root matrix
  //   · carbines (the rifles packed inside the lid) are hidden — they must never show in the supply crate
  //   · lid / locks keep their authored pivot translations → 180° rear-hinge swing + front-latch unclasp (see _poseAmmoCrate)
  _makeAmmoCrate(maxDim = 0.35) {
    const src = this.models && this.models.ammo_crate;
    if (!src) return null;
    try {
      const wrap = new THREE.Group();
      wrap.add(src.clone(true));
      const root = normalizeModel(wrap, { maxDim, rotateY: 0, ground: true, center: true });
      let lid = null, locks = null, carbines = null;
      root.traverse((o) => {
        const n = o.name || '';
        if (n === 'lid') lid = o;
        else if (n === 'locks') locks = o;
        else if (n === 'carbines') carbines = o;
        // hide the carbines node AND its mesh child (and anything else named carbine*)
        if (/^carbine/i.test(n) || (o.parent && /^carbine/i.test(o.parent.name || ''))) o.visible = false;
      });
      if (carbines) carbines.visible = false;
      if (lid) lid.userData.q0 = lid.quaternion.clone();
      if (locks) locks.userData.q0 = locks.quaternion.clone();
      prepareReadableMaterials(root, { env: 0.78, rough: 0.5, metal: 0.18 });
      prepMeshMaterial(root, { cast: true, receive: true, env: 0.85 });
      root.traverse((o) => {
        if (!o.isMesh) return;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) {
          if (!m) continue;
          if (m.map) { m.map.anisotropy = 4; m.map.needsUpdate = true; }
          if (m.roughness !== undefined) m.roughness = Math.max(0.5, Math.min(0.82, m.roughness));
          if (m.metalness !== undefined) m.metalness = Math.min(0.6, m.metalness);
          m.needsUpdate = true;
        }
      });
      return { root, lid, locks, carbines };
    } catch (e) {
      console.warn('[BLUFF CLUB] ammo crate build failed:', e && e.message ? e.message : e);
      return null;
    }
  }

  // v3.2.2 (#37210): authored hinge pose. e = 0 sealed … 1 fully open.
  // v3.2.4 (#37321): the Sketchfab 'Scene' keyframes rotate BOTH nodes about their LOCAL +X axis in the NEGATIVE
  // direction (lid → −180° over the rear hinge, latches → −100°..−137° flipping forward/up). Our old +π turned the lid
  // the opposite way first — straight DOWN through the crate body and front wall — before landing on the same flipped
  // pose. Now: latches unclasp first (front flap swings out/up), then the lid swings BACK over the rear hinge to 108°
  // (standing wide open, leaning slightly behind the box — never clipping the body or the table).
  _poseAmmoCrate(L, e) {
    const t = Math.max(0, Math.min(1, Number(e) || 0));
    const q = this._qCrate || (this._qCrate = new THREE.Quaternion());
    const ax = this._axCrate || (this._axCrate = new THREE.Vector3(1, 0, 0));
    const latchT = Math.min(1, t / 0.24); // 0 … 0.24 → front latches flip out first (~150 ms of the 640 ms)
    const latchK = 1 - Math.pow(1 - latchT, 3);
    const lidT = Math.max(0, Math.min(1, (t - 0.18) / 0.82)); // lid starts once the latches are free
    const lidK = 1 - Math.pow(1 - lidT, 3);
    if (L.lid && L.lidQ0) {
      q.setFromAxisAngle(ax, -1.885 * lidK); // −108° over the rear hinge (authored negative X direction)
      L.lid.quaternion.copy(L.lidQ0).multiply(q);
    }
    if (L.locks && L.locksQ0) {
      q.setFromAxisAngle(ax, -2.03 * latchK); // unclasp forward/out (authored negative X unlock direction)
      L.locks.quaternion.copy(L.locksQ0).multiply(q);
    }
  }

  // DEALER = sits on the painted far pocket and slides up from behind the far rim (no fake holes / no fake flaps).
  _buildLifts() {
    this.lifts = {};
    const steel = new THREE.MeshStandardMaterial({ color: 0x2c3033, metalness: 0.85, roughness: 0.38 });
    const brass = new THREE.MeshStandardMaterial({ color: 0x9a7c46, metalness: 0.86, roughness: 0.34, emissive: 0x2a1e0b, emissiveIntensity: 0.5 });
    const pcx = (TB.pocket.x0 + TB.pocket.x1) / 2;
    const cfg = [
      // v3.2.2 (#37210): lift R carries the 35 cm Soviet ammo crate → platform widened to match (still inside the pit hole)
      { key: 'R', who: 'YOU', z: TB.pocket.nearZ, down: TB.pocket.yFloorNear + 0.018, up: 0.115, hiddenAtRest: true, pw: 0.362, pd: 0.24, crateMax: 0.35 },
      { key: 'L', who: 'DEALER', z: TB.pocket.farZ, down: -0.30, up: 0.018, hiddenAtRest: false, pw: 0.285, pd: 0.265, crateMax: 0.30 },
    ];
    for (const c of cfg) {
      const grp = new THREE.Group();
      grp.position.set(pcx, 0, c.z);
      const lift = new THREE.Group();
      lift.position.y = c.down;
      grp.add(lift);
      const plate = new THREE.Mesh(new THREE.BoxGeometry(c.pw, 0.02, c.pd), steel);
      plate.position.y = 0.01;
      plate.receiveShadow = true;
      lift.add(plate);
      const rim = new THREE.Mesh(new THREE.BoxGeometry(c.pw + 0.014, 0.016, c.pd + 0.014), brass);
      rim.position.y = 0.002;
      lift.add(rim);
      // v3.2.2 (#37210): the v3.0 elevator crate — now the REAL Soviet weapons ammo crate (lil_bentley, CC BY 4.0) with
      // its authored body / lid / locks nodes. Rises straight out of the SUPPLY · YOU pit, parks sealed (lid + latches
      // shut), opens on tap (latch unclasp → 180° rear-hinge lid), then sinks back. Carbines inside stay hidden.
      let boxM = null;
      let lid = null;
      let locks = null;
      const crate = this._makeAmmoCrate(c.crateMax);
      if (crate) {
        boxM = crate.root;
        lid = crate.lid;
        locks = crate.locks;
        boxM.position.y += 0.021; // sit on the lift plate top (plate y 0.02)
        lift.add(boxM);
      }
      const bbb = boxM ? new THREE.Box3().setFromObject(boxM) : null;
      const cw = bbb ? bbb.max.x - bbb.min.x : 0.2;
      const cd = bbb ? bbb.max.z - bbb.min.z : 0.19;
      const topY = bbb ? bbb.max.y : 0.15;
      const glow = new THREE.Mesh(new THREE.PlaneGeometry(Math.max(0.12, cw * 0.82), Math.max(0.1, cd * 0.78)), new THREE.MeshBasicMaterial({ color: 0xffd68f, transparent: true, opacity: 0, toneMapped: false, side: THREE.DoubleSide, depthWrite: false }));
      glow.rotation.x = -Math.PI / 2;
      glow.position.y = Math.max(0.02, topY - 0.03);
      lift.add(glow);
      const light = null; // v2.4 perf: lift glow plane only (removes 2 always-compiled point lights)
      const hit = new THREE.Mesh(new THREE.BoxGeometry(c.key === 'R' ? 0.44 : 0.34, c.key === 'R' ? 0.36 : 0.3, c.key === 'R' ? 0.32 : 0.3), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false }));
      hit.position.y = c.key === 'R' ? 0.16 : 0.14;
      hit.userData.tipKey = 'crate';
      hit.userData.tipOwner = 'crate';
      grp.add(hit);
      // v3.2.2 (#37210): lifts live on the SCENE root, not on the square br_table root — in 3–4P multiplayer the round
      // table hides `this.table` (the square tableRoot), which used to hide the supply crate with it (crate invisible in
      // 3P/4P). tableRoot is an identity group, so world coordinates are unchanged; _applyModeLayout nudges the round
      // table's lift Z to the near/far rim.
      this.scene.add(grp);
      this.lifts[c.key] = {
        grp, lift, box: boxM, lid, locks, glow, light, hit, t: 0, side: c.key, down: c.down, up: c.up, hiddenAtRest: c.hiddenAtRest,
        isAmmo: !!crate, lidQ0: lid ? lid.userData.q0.clone() : null, locksQ0: locks ? locks.userData.q0.clone() : null,
      };
      if (c.key === 'R') this.crateHit = hit;
    }
    this.crateObjs = null;
  }

  // v2.3: BR waiver clipboard + numpad on the front table edge during the 3D lobby (fades out on play)
  _buildWaiver() {
    if (!this.models.waiver) return;
    try {
      const g = new THREE.Group();
      const m = normalizeModel(this.models.waiver.clone(true), { maxDim: 0.40, rotateX: 0, rotateY: 0, ground: true, center: true });
      prepareReadableMaterials(m, { env: 0.55, rough: 0.55, metal: 0.2 });
      prepMeshMaterial(m, { cast: true, receive: true, env: 0.6 });
      m.traverse((o) => {
        if (!o.isMesh) return;
        o.raycast = () => {};
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const mt of mats) {
          if (!mt) continue;
          mt.transparent = true;
          mt.opacity = 1;
        }
      });
      g.add(m);
      g.position.set(-0.02, 0.03, 1.74);
      g.rotation.y = Math.PI;
      g.renderOrder = 3;
      this.scene.add(g);
      this.waiver = g;
      this.waiverFade = 1;
    } catch (e) {
      console.warn('[BLUFF CLUB] waiver failed:', e && e.message ? e.message : e);
    }
  }

  // v2.3: briefcase + two eerie red lights for the Victory / cashout (Results) payoff
  _buildBriefcase() {
    const g = new THREE.Group();
    const leather = new THREE.MeshStandardMaterial({ color: 0x2a1f16, roughness: 0.62, metalness: 0.12 });
    const brass = new THREE.MeshStandardMaterial({ color: 0xc9a24e, metalness: 0.9, roughness: 0.28, emissive: 0x3d2a08, emissiveIntensity: 0.5 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.46, 0.13), leather);
    body.position.y = 0.23;
    body.castShadow = true;
    g.add(body);
    for (const sx of [-0.24, 0.24]) {
      const latch = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.05, 0.03), brass);
      latch.position.set(sx, 0.40, 0.07);
      g.add(latch);
    }
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.016, 8, 16, Math.PI), leather);
    handle.position.set(0, 0.46, 0);
    g.add(handle);
    const lidPivot = new THREE.Group();
    lidPivot.position.set(0, 0.46, -0.06);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.045, 0.13), leather);
    lid.position.set(0, 0.0, 0.06);
    lidPivot.add(lid);
    g.add(lidPivot);
    const cash = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.1, 0.05), new THREE.MeshStandardMaterial({ color: 0x7ac07a, emissive: 0x1f7a3a, emissiveIntensity: 0.9, roughness: 0.6 }));
    cash.position.set(0, 0.41, 0.0);
    g.add(cash);
    const glow = new THREE.PointLight('#ff3a30', 0, 3.2, 2);
    glow.position.set(0, 0.55, 0.25);
    g.add(glow);
    g.visible = false;
    this.scene.add(g);
    this.briefcase = { g, lidPivot, glow, cash };
    // v2.5 #32166: twin overhead spotlights for the real cash briefcase reveal
    this.caseSpots = [];
    for (const sx of [-1.15, 1.15]) {
      const sp = new THREE.SpotLight('#ffe6c2', 0, 8, 0.42, 0.7, 1.4);
      sp.position.set(sx, 2.6, 1.5);
      sp.target.position.set(0, 0.35, 0.72);
      this.scene.add(sp, sp.target);
      this.caseSpots.push(sp);
    }
    // v3.2 #36579: overhead pin spotlight that follows the briefcase as it glides out of the darkness behind the dealer
    this.casePin = new THREE.SpotLight('#ffe6c2', 0, 11, 0.30, 0.7, 1.25);
    this.casePin.position.set(0, 3.0, -2.2);
    this.casePin.target.position.set(0, 0.3, -2.2);
    this.scene.add(this.casePin, this.casePin.target);
    // two eerie red bulbs in the dark
    this.redEyes = [];
    for (const sx of [-0.62, 0.62]) {
      const bulb = new THREE.Sprite(new THREE.SpriteMaterial({ map: (this.vfx && this.vfx.burst) || null, color: 0xff2a22, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
      bulb.scale.set(0.42, 0.42, 1);
      bulb.position.set(sx, 1.06, -1.55);
      bulb.visible = false;
      this.scene.add(bulb);
      this.redEyes.push(bulb);
    }
  }

  _buildRoundTable() {
    // v2.4 (IMG_1125): 3–4P round table top is now a PRISTINE dark matte green/charcoal felt (roughness 0.94)
    // with clean circular grid lines only — the br_table.glb junk/rust texture atlas is NO LONGER mapped here.
    const g = new THREE.Group();
    g.visible = false;
    const topTex = makeCleanRoundFeltTexture();
    const felt = new THREE.Mesh(
      new THREE.CylinderGeometry(1.5, 1.5, 0.035, 48),
      new THREE.MeshStandardMaterial({ map: topTex, color: 0xffffff, roughness: 0.94, metalness: 0.0, envMapIntensity: 0.18, emissive: 0x07130d, emissiveIntensity: 0.35 })
    );
    felt.position.y = 0.022; felt.receiveShadow = true; g.add(felt);
    this.roundFeltMat = felt.material;
    // painted tray/ring overlay (transparent) so every seat's 2×4 tray stays crisp over the steel
    const ovTex = makeRoundFeltTexture('emerald', true);
    const overlay = new THREE.Mesh(new THREE.CircleGeometry(1.495, 48), new THREE.MeshBasicMaterial({ map: ovTex, transparent: true, opacity: 0.62, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    overlay.rotation.x = -Math.PI / 2; overlay.position.y = 0.0405; overlay.renderOrder = 2; g.add(overlay);
    this.roundOverlay = overlay;
    const rimSteel = new THREE.MeshStandardMaterial({ color: 0x3b2c22, metalness: 0.78, roughness: 0.52, envMapIntensity: 0.5 });
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(1.63, 1.58, 0.18, 48), new THREE.MeshStandardMaterial({ color: 0x271f19, metalness: 0.7, roughness: 0.6 }));
    skirt.position.y = -0.07; skirt.castShadow = false; skirt.receiveShadow = true; g.add(skirt); // #31638: no castShadow on static round-table skirt
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.068, 12, 48), rimSteel);
    rim.rotation.x = Math.PI / 2; rim.position.y = 0.02; g.add(rim);
    // central circular turntable pedestal for the shotgun
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.62, 0.14, 32), new THREE.MeshStandardMaterial({ color: 0x342a22, metalness: 0.8, roughness: 0.45 }));
    ped.position.y = 0.06; ped.castShadow = false; ped.receiveShadow = true; g.add(ped);
    const pedTop = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.03, 32), new THREE.MeshStandardMaterial({ color: 0x2c2a26, metalness: 0.5, roughness: 0.58, emissive: 0x120d09, emissiveIntensity: 0.4 }));
    pedTop.position.y = 0.137; g.add(pedTop);
    const pedRing = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.022, 8, 36), new THREE.MeshStandardMaterial({ color: 0xa58a54, metalness: 0.85, roughness: 0.3, emissive: 0x3a2a10, emissiveIntensity: 0.6 }));
    pedRing.rotation.x = Math.PI / 2; pedRing.position.y = 0.148; g.add(pedRing);
    this.roundDisplays = [];
    this.scene.add(g);
    this.roundTable = g;
  }

  _updateRoundDisplays(st) {
    // v2.3: individual rim HP panels removed by design — nothing to update here.
  }

  // v2.3: BIG overhead multi-player CRT scoreboard — enlarged br_screens_console.glb (3-tube rusted CRT bank)
  // mounted behind the table, facing all seats. Shows every player's nickname + ⚡ HP + LIVE/BLANK counts.
  // v2.4 (IMG_1125): BIG clean overhead CRT scoreboard — pure dark 1024×512 screen (zero rust / contamination),
  // 2.84 × 1.42 m mounted behind the round table, high-contrast neon green / white large type,
  // huge LIVE N발 (red) · BLANK M발 (blue) top bar, per-seat names + ⚡ HP bolts + ROUND I/II/☠.
  _buildScoreboard() {
    const wrap = new THREE.Group();
    this.scoreCanvas = document.createElement('canvas');
    this.scoreCanvas.width = 1024;
    this.scoreCanvas.height = 512;
    this.scoreTex = new THREE.CanvasTexture(this.scoreCanvas);
    this.scoreTex.colorSpace = THREE.SRGBColorSpace;
    this.scoreTex.minFilter = THREE.LinearFilter;
    this.scoreTex.magFilter = THREE.LinearFilter;
    this.scoreTex.generateMipmaps = false;
    this.scoreTex.anisotropy = 8;

    const SW = 2.6, SH = 1.3;
    // sleek matte-black bezel (clean geometry — the rusted br_screens_console bank is NOT used any more)
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(SW + 0.18, SH + 0.18, 0.1),
      new THREE.MeshStandardMaterial({ color: 0x111418, roughness: 0.52, metalness: 0.62, envMapIntensity: 0.45 })
    );
    frame.position.set(0, 0, -0.06);
    wrap.add(frame);
    const bevel = new THREE.Mesh(
      new THREE.BoxGeometry(SW + 0.05, SH + 0.05, 0.1),
      new THREE.MeshStandardMaterial({ color: 0x262b31, roughness: 0.35, metalness: 0.8, envMapIntensity: 0.5 })
    );
    bevel.position.set(0, 0, -0.055);
    wrap.add(bevel);
    const scr = new THREE.Mesh(
      new THREE.PlaneGeometry(SW, SH),
      new THREE.MeshBasicMaterial({ map: this.scoreTex, toneMapped: false })
    );
    scr.position.set(0, 0, 0.012);
    scr.renderOrder = 8;
    wrap.add(scr);
    this.scoreScreen = scr;
    // two clean hanging rods to the ceiling
    const rodMat = new THREE.MeshStandardMaterial({ color: 0x191c20, roughness: 0.6, metalness: 0.6 });
    for (const sx of [-1.05, 1.05]) {
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.3, 8), rodMat);
      rod.position.set(sx, SH / 2 + 0.72, -0.08);
      wrap.add(rod);
    }
    const gl = new THREE.PointLight('#6dff9c', 0.5, 5.5, 2);
    gl.position.set(0, 0, 0.75);
    wrap.add(gl);
    this.scoreLight = gl;
    // centered high behind the table: bottom y≈1.44 · top y≈2.86 (visible in both 2P & 3-4P seated cameras)
    wrap.position.set(0, 2.03, -2.45);
    wrap.visible = false;
    this.scene.add(wrap);
    this.scoreWrap = wrap;
    this._drawScoreboard(null);
  }

  _drawScoreboard(st) {
    const c = this.scoreCanvas;
    if (!c) return;
    const s0 = st || {};
    const seats0 = Array.isArray(s0.seats) ? s0.seats.slice(0, 4) : [];
    const rem0 = s0.remaining || { live: 0, blank: 0 };
    const hide0 = !!s0.hideCounts; // v2.7 #33607/#33618 — inverter / hardcore mask on the shared scoreboard
    const rb0 = this.roundBanner;
    const banner0 = !!(rb0 && performance.now() <= rb0.until);
    const fxNow = performance.now();
    const fxFrame = (id) => { const f = this._seatFxMap && this._seatFxMap[id]; if (!f) return 0; const age = fxNow - f.t0; return age > 1400 ? 0 : 1 + Math.floor(age / 90); };
    let sig;
    if (banner0) {
      const nowB = performance.now();
      const rev0 = Math.max(0, Math.min(rb0.hpCount, Math.floor((nowB - rb0.start) / rb0.step) + 1));
      const bl0 = Math.sin(nowB / 85) > -0.25 ? 1 : 0;
      sig = `b|${rb0.roundNo}|${rb0.hpCount}|${rev0}|${bl0}|${this._crtId()}`;
    } else {
      sig = JSON.stringify([
        this._crtId(), hide0 ? 1 : 0, Number(rem0.live) || 0, Number(rem0.blank) || 0,
        Number(s0.comp && s0.comp.live) || 0, Number(s0.comp && s0.comp.blank) || 0,
        Number(s0.round) || 1, Number(s0.maxHp) || 2, s0.roundMode || 'full',
        s0.activeSeatId || null, s0.dir === -1 ? -1 : 1,
        seats0.map((x) => [x.id, x.name, x.alive === false ? 0 : 1, Number(s0.hpBySeat && s0.hpBySeat[x.id]) || 0, Number(s0.roundWins && s0.roundWins[x.id]) || 0, fxFrame(x.id), Number(s0.maxHpBySeat && s0.maxHpBySeat[x.id]) || 0]),
      ]);
    }
    if (sig === this._scoreSig) return;
    this._scoreSig = sig;
    this._drawScoreCalls = (this._drawScoreCalls || 0) + 1;
    const g = c.getContext('2d');
    const W = 1024, H = 512;
    const font = (px, w = 800) => `${w} ${px}px "IBM Plex Mono", "Galmuri11", monospace`;
    const NEON = '#8cffb4', WHITE = '#ffffff', RED = '#ff4d58', BLUE = '#4fc8ff', GOLD = '#ffd65c', DIM = '#2f6047', MUTED = '#6fb891', OUT = '#c7444c';
    // PURE dark screen — no scanlines, no rust overlays
    g.fillStyle = '#020c0e'; g.fillRect(0, 0, W, H);
    g.strokeStyle = '#2b6a4a'; g.lineWidth = 6; g.strokeRect(3, 3, W - 6, H - 6);

    const shellIcon = (cx, cy, color) => {
      g.save(); g.translate(cx, cy);
      g.fillStyle = color; g.shadowColor = color; g.shadowBlur = 14;
      g.beginPath();
      if (g.roundRect) g.roundRect(-15, -32, 30, 46, 9); else g.rect(-15, -32, 30, 46);
      g.fill();
      g.shadowBlur = 0;
      g.fillStyle = '#d9b45a'; g.fillRect(-16, 12, 32, 18);
      g.restore();
    };
    const stepG = (x, y, size, on, color) => {
      g.save(); g.translate(x, y); g.scale(size / 32, size / 32);
      g.beginPath(); g.moveTo(9, 0); g.lineTo(0, 19); g.lineTo(8.4, 19); g.lineTo(3.4, 32); g.lineTo(19, 12); g.lineTo(10.4, 12); g.closePath();
      if (on) { g.shadowColor = color; g.shadowBlur = 14; g.fillStyle = color; g.fill(); g.shadowBlur = 0; g.lineWidth = 2; g.strokeStyle = 'rgba(255,255,255,0.9)'; g.stroke(); }
      else { g.strokeStyle = '#24483a'; g.lineWidth = 4; g.stroke(); }
      g.restore();
    };

    if (banner0) {
      // v2.4 #30338: round-transition CRT takeover — I · II · ☠ with sequential HP bolts
      const roundNo = rb0.roundNo || 2;
      const revealed = Math.max(0, Math.min(rb0.hpCount, Math.floor((performance.now() - rb0.start) / rb0.step) + 1));
      const blinkOn = Math.sin(performance.now() / 85) > -0.25;
      const glyphs = ['I', 'II', '\u2620'];
      const gx = [190, 512, 834];
      g.textAlign = 'center'; g.textBaseline = 'middle';
      for (let i = 0; i < 3; i++) {
        const on = i + 1 === roundNo;
        g.font = font(144, 900);
        if (i === 2) {
          if (on) { if (blinkOn) drawSkull(g, gx[i], 124, 150, NEON, NEON); }
          else drawSkull(g, gx[i], 124, 150, i + 1 < roundNo ? MUTED : DIM, null);
          continue;
        }
        if (on) { g.shadowColor = NEON; g.shadowBlur = 26; g.fillStyle = NEON; if (blinkOn) g.fillText(glyphs[i], gx[i], 124); g.shadowBlur = 0; }
        else { g.fillStyle = i + 1 < roundNo ? MUTED : DIM; g.fillText(glyphs[i], gx[i], 124); }
      }
      for (let i = 0; i < 3; i++) {
        const cx = W * 0.5 + (i - 1) * 160, cy = 258, cr = 36;
        g.beginPath(); g.arc(cx, cy, cr, 0, Math.PI * 2);
        if (i + 1 === roundNo) {
          if (blinkOn) { g.shadowColor = NEON; g.shadowBlur = 24; g.fillStyle = NEON; g.fill(); g.shadowBlur = 0; }
          g.beginPath(); g.arc(cx, cy, cr + 14, 0, Math.PI * 2); g.strokeStyle = NEON; g.lineWidth = 6; g.stroke();
        } else if (i + 1 < roundNo) { g.fillStyle = MUTED; g.fill(); }
        else { g.strokeStyle = NEON; g.lineWidth = 6; g.stroke(); }
      }
      // v2.5 #32783: explicit next-round notice — "ROUND II START" + "2라운드 시작"
      g.fillStyle = WHITE; g.font = font(58, 900);
      g.fillText(`ROUND ${roundNo === 3 ? 'III' : roundNo === 2 ? 'II' : 'I'} START`, W / 2, 356);
      g.fillStyle = NEON; g.font = font(36, 700);
      g.fillText(roundNo === 3 ? '3라운드 시작 · 최후의 라운드' : `${roundNo}라운드 시작`, W / 2, 408);
      g.fillStyle = WHITE; g.font = font(44, 900);
      g.fillText(`HP ${rb0.hpCount} · ${revealed}/${rb0.hpCount}`, W / 2, 470);
      this.scoreTex.needsUpdate = true;
      return;
    }

    const liveN = Number(rem0.live) || 0, blankN = Number(rem0.blank) || 0;
    const roundNo = Math.max(1, Math.min(3, Number(s0.round) || 1));
    const glyphs = ['I', 'II', '\u2620'];
    g.textBaseline = 'middle';

    // ---- TOP BAR: huge LIVE N발 (red) · ROUND · BLANK M발 (blue) ----
    g.fillStyle = 'rgba(18, 42, 30, 0.72)'; g.fillRect(0, 0, W, 108);
    g.fillStyle = '#1f4a33'; g.fillRect(0, 108, W, 4);
    g.textAlign = 'left';
    shellIcon(44, 56, RED);
    g.fillStyle = RED; g.shadowColor = RED; g.shadowBlur = 12;
    g.font = font(58, 900);
    g.fillText(hide0 ? 'LIVE ??발' : `LIVE ${liveN}발`, 78, 54);
    g.shadowBlur = 0;
    g.textAlign = 'right';
    g.fillStyle = BLUE; g.shadowColor = BLUE; g.shadowBlur = 12;
    g.fillText(hide0 ? 'BLANK ??발' : `BLANK ${blankN}발`, W - 22, 54);
    const wBlank = g.measureText(hide0 ? 'BLANK ??발' : `BLANK ${blankN}발`).width;
    g.shadowBlur = 0;
    shellIcon(W - 22 - wBlank - 30, 56, BLUE);
    g.textAlign = 'center';
    g.fillStyle = GOLD; g.font = font(42, 900);
    if (roundNo === 3) drawSkull(g, W / 2 + 96, 40, 46, GOLD, GOLD);
    g.fillText(roundNo === 3 ? 'ROUND III' : `ROUND ${glyphs[roundNo - 1]}`, W / 2, 40);
    g.fillStyle = '#c8f2dc'; g.font = font(22, 700);
    g.fillText(s0.roundMode === 'quick' ? 'QUICK · 1 ROUND' : '3 ROUNDS', W / 2, 82);

    // ---- SEAT COLUMNS ----
    if (!seats0.length) {
      g.fillStyle = NEON; g.font = font(64, 900); g.textAlign = 'center';
      g.fillText('WAITING FOR PLAYERS…', W / 2, H / 2 + 20);
      this.scoreTex.needsUpdate = true;
      return;
    }
    const nSeats = seats0.length;
    const colW = (W - 20) / nSeats;
    const maxHp = Math.max(1, Math.min(12, Number(s0.maxHp) || 2)); // v2.7 #34126: R3 maxHp 7 → HP 7/7
    for (let i = 0; i < nSeats; i++) {
      const seat = seats0[i];
      const x0 = 10 + i * colW;
      const hp = Math.max(0, Number(s0.hpBySeat && s0.hpBySeat[seat.id]) || 0);
      const smax = Math.max(1, Math.min(12, Number(s0.maxHpBySeat && s0.maxHpBySeat[seat.id]) || maxHp)); // v2.8 #34677: per-seat max HP
      const alive = seat.alive !== false && hp > 0;
      const isActive = !!s0.activeSeatId && seat.id === s0.activeSeatId;
      if (isActive) { g.fillStyle = 'rgba(125, 255, 168, 0.09)'; g.fillRect(x0 + 4, 118, colW - 8, H - 126); }
      // v2.7 #33356/#33585: heal (green charge) / damage (red shake) seat-slot feedback
      const sfx = this._seatFxMap && this._seatFxMap[seat.id];
      if (sfx && fxNow - sfx.t0 < 1400) {
        const age = fxNow - sfx.t0;
        const a = Math.max(0, 1 - age / 1400) * (0.45 + 0.35 * Math.abs(Math.sin(age / 70)));
        const col = sfx.kind === 'heal' ? '125, 255, 170' : sfx.kind === 'item' ? '255, 214, 92' : '255, 84, 92';
        g.fillStyle = `rgba(${col}, ${a * 0.42})`;
        g.fillRect(x0 + 6, 120, colW - 12, H - 130);
        g.strokeStyle = `rgba(${col}, ${Math.min(1, a + 0.35)})`;
        g.lineWidth = 8;
        g.strokeRect(x0 + 8, 122, colW - 16, H - 134);
      }
      g.strokeStyle = isActive ? NEON : '#1f4a33';
      g.lineWidth = isActive ? 6 : 3;
      if (isActive) { g.shadowColor = NEON; g.shadowBlur = 14; }
      g.strokeRect(x0 + 4, 118, colW - 8, H - 126);
      g.shadowBlur = 0;
      g.textAlign = 'center';
      let nm = String(seat.name || '?').toUpperCase();
      if (/^DEALER\s*AI\s*\d+/.test(nm)) nm = nm.replace(/^DEALER\s*AI\s*/i, 'AI '); // v2.7 #34126: 4P column clipping
      else nm = nm.slice(0, 10);
      g.font = font(Math.max(22, Math.min(46, Math.floor((colW - 18) / Math.max(3, nm.length * 0.62)))), 900);
      g.fillStyle = alive ? (isActive ? WHITE : NEON) : OUT;
      g.fillText(nm, x0 + colW / 2, 162);
      if (!alive) {
        g.fillStyle = OUT; g.font = font(68, 900);
        g.fillText('OUT', x0 + colW / 2, 300);
        g.fillStyle = '#5b3a3a'; g.font = font(24, 700);
        g.fillText('ELIMINATED', x0 + colW / 2, 366);
        continue;
      }
      // ⚡ HP bolts — large & high contrast
      const size = Math.min(68, Math.floor((colW - 44) / smax) - 6);
      const span = smax * (size + 6);
      for (let k = 0; k < smax; k++) stepG(x0 + colW / 2 - span / 2 + k * (size + 6) + 2, 214, size, k < hp, k < hp ? (isActive ? WHITE : NEON) : null);
      g.fillStyle = isActive ? WHITE : NEON; g.font = font(50, 900);
      g.fillText(`HP ${hp}/${smax}`, x0 + colW / 2, 304);
      g.font = font(40, 900);
      g.fillStyle = isActive ? GOLD : MUTED;
      g.fillText(isActive ? 'TURN' : 'WAITING', x0 + colW / 2, 360);
      g.fillStyle = '#c8f2dc'; g.font = font(28, 700);
      if ((s0.roundMode || 'full') !== 'quick') g.fillText(`ROUND WINS ${Number(s0.roundWins && s0.roundWins[seat.id]) || 0}`, x0 + colW / 2, 408);
      g.fillStyle = '#d6f0e0'; g.font = font(26, 700);
      g.fillText(hide0 ? '탄창 L? · B?' : `탄창 L${Number(s0.comp && s0.comp.live) || 0} · B${Number(s0.comp && s0.comp.blank) || 0}`, x0 + colW / 2, 458);
    }
    // v2.8 #34560: turn-direction indicator (리모트 flips it) — arrow row along the bottom of the shared screen
    {
      const revDir = s0.dir === -1;
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = revDir ? '#ffd65c' : '#6fb891';
      g.font = font(24, 800);
      g.fillText(revDir ? '\u27F2  TURN DIRECTION  ·  COUNTER-CLOCKWISE' : '\u27F3  TURN DIRECTION  ·  CLOCKWISE', W / 2, 492);
    }
    this.scoreTex.needsUpdate = true;
  }

  _attachHands(g) {
    if (!this._handsTemplate && this.models && this.models.dealer_hands) {
      try {
        const meshes = [];
        this.models.dealer_hands.traverse((o) => {
          if (o.isMesh) meshes.push(o);
        });
        this._handsTemplate = meshes.slice(0, 2).map((m) => {
          const h = normalizeModel(m, { maxDim: 0.44, ground: false, center: true });
          prepareReadableMaterials(h, { env: 0.45, rough: 0.68, metal: 0.06 });
          prepMeshMaterial(h, { cast: true, receive: false, env: 0.55 });
          h.traverse((o) => {
            if (!o.isMesh) return;
            const mats = Array.isArray(o.material) ? o.material : [o.material];
            for (const mat of mats) {
              if (!mat) continue;
              if (mat.color) mat.color.multiplyScalar(0.62);
              if (mat.roughness !== undefined) mat.roughness = Math.max(0.58, mat.roughness);
              mat.envMapIntensity = 0.75;
            }
          });
          return h;
        });
      } catch (e) {
        console.warn('[BLUFF CLUB] dealer hands failed:', e && e.message ? e.message : e);
      }
    }
    if (this._handsTemplate && this._handsTemplate.length >= 2) {
      const hands = [];
      for (let i = 0; i < 2; i++) {
        const h = this._handsTemplate[i].clone(true);
        h.traverse((o) => { if (o.isMesh) o.raycast = () => {}; });
        const hp = this._handPose(i, null, false);
        h.position.set(hp.x, hp.y, hp.z);
        h.quaternion.copy(hp.q);
        g.add(h);
        hands.push(h);
      }
      g.userData.hands = hands;
    } else {
      // fallback dark gloved hands resting on the far edge
      const gloveMat = new THREE.MeshStandardMaterial({ color: 0x2a2b2e, roughness: 0.62, metalness: 0.08, emissive: 0x0a0b0d, emissiveIntensity: 0.6 });
      const hands = [];
      for (const sx of [-1, 1]) {
        const hand = new THREE.Group();
        const palm = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 9), gloveMat);
        palm.scale.set(1.15, 0.42, 1.05);
        palm.position.set(sx * 0.34, 0.12, 1.1);
        hand.add(palm);
        for (let i = 0; i < 4; i++) {
          const finger = new THREE.Mesh(new THREE.CapsuleGeometry(0.021, 0.1, 4, 8), gloveMat);
          finger.rotation.x = Math.PI / 2.1;
          finger.position.set(sx * (0.24 + i * 0.07), 0.11, 1.2 + (i % 2) * 0.02);
          hand.add(finger);
        }
        g.add(hand);
        hands.push(hand);
      }
      g.userData.hands = hands;
    }
  }

  _makeDealerFigure(tint = '#ff5a3c', opts = {}) {
    // v2.2 #28840: solo 1v1 — iconic grinning low-poly Dealer head (br_dealer_lowpoly.glb, VibaPop CC BY 4.0)
    if (opts.useHead && this.models && this.models.dealer_head) {
      try {
        return this._makeVibaDealer();
      } catch (e) {
        console.warn('[BLUFF CLUB] VibaPop dealer failed:', e && e.message ? e.message : e);
      }
    }
    // Real compressed Plague Doctor Mask template
    if (!this._dealerMaskTemplate && this.models && this.models.dealer_mask) {
      try {
        const dm = normalizeModel(this.models.dealer_mask, { maxDim: 0.86, ground: false, center: true });
        prepareReadableMaterials(dm, { env: 0.7, rough: 0.46, metal: 0.14 });
        prepMeshMaterial(dm, { cast: true, receive: false, env: 0.85 });
        dm.traverse((o) => {
          if (!o.isMesh) return;
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of mats) {
            if (m && m.isMeshStandardMaterial) {
              m.roughness = Math.min(0.56, m.roughness === undefined ? 0.5 : m.roughness);
              m.envMapIntensity = 0.95;
              if (m.color) m.color.multiplyScalar(1.25);
            }
          }
        });
        this._dealerMaskTemplate = dm;
      } catch (e) {
        console.warn('[BLUFF CLUB] dealer mask failed:', e && e.message ? e.message : e);
      }
    }
    // real matte-black tactical leather gloves pair (Exactly, CC BY 4.0)
    if (!this._handsTemplate && this.models && this.models.dealer_hands) {
      try {
        const meshes = [];
        this.models.dealer_hands.traverse((o) => {
          if (o.isMesh) meshes.push(o);
        });
        this._handsTemplate = meshes.slice(0, 2).map((m) => {
          const h = normalizeModel(m, { maxDim: 0.44, ground: false, center: true });
          prepareReadableMaterials(h, { env: 0.45, rough: 0.68, metal: 0.06 });
          prepMeshMaterial(h, { cast: true, receive: false, env: 0.55 });
          h.traverse((o) => {
            if (!o.isMesh) return;
            const mats = Array.isArray(o.material) ? o.material : [o.material];
            for (const mat of mats) {
              if (!mat) continue;
              if (mat.color) mat.color.multiplyScalar(0.62);
              if (mat.roughness !== undefined) mat.roughness = Math.max(0.58, mat.roughness);
              mat.envMapIntensity = 0.75;
            }
          });
          return h;
        });
      } catch (e) {
        console.warn('[BLUFF CLUB] dealer hands failed:', e && e.message ? e.message : e);
      }
    }
    const g = new THREE.Group();
    // pure pitch-black shadow veil behind the mask (no cone torso / shoulder geometry!)
    const veil = new THREE.Mesh(
      new THREE.SphereGeometry(0.52, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.82, depthWrite: false })
    );
    veil.scale.set(1.15, 1.35, 0.25);
    veil.position.set(0, 0.68, -0.12);
    g.add(veil);

    {
      const maskTpl = this._maskActiveTemplate || this._dealerMaskTemplate;
      if (maskTpl) {
      const maskModel = maskTpl.clone(true);
      // floats straight out of the black void right between the two black gloves, fully visible in frame
      maskModel.position.set(0, 0.72, 0.46);
      g.add(maskModel);
      g.userData.maskModel = maskModel;
      // eerie amber/red eye embers peeking through the glass holes
      const eyeMat = new THREE.MeshBasicMaterial({ color: tint, toneMapped: false });
      for (const sx of [-1, 1]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.028, 12, 10), eyeMat);
        eye.scale.set(1.06, 0.82, 0.5);
        eye.position.set(sx * 0.115, 0.81, 0.66);
        g.add(eye);
        g.userData.eyes = g.userData.eyes || [];
        g.userData.eyes.push(eye);
      }
      }
    }
    if (!g.userData.maskModel) {
      const maskMat = new THREE.MeshStandardMaterial({ color: 0xd7ccb4, roughness: 0.48, metalness: 0.12, emissive: 0x2a2014, emissiveIntensity: 0.7 });
      const mask = new THREE.Mesh(new THREE.SphereGeometry(0.245, 24, 20), maskMat);
      mask.scale.set(0.86, 1.06, 0.38);
      mask.position.set(0, 1.08, 0.3);
      g.add(mask);
      const eyeMat = new THREE.MeshBasicMaterial({ color: tint, toneMapped: false });
      for (const sx of [-1, 1]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.034, 12, 10), eyeMat);
        eye.scale.set(1, 0.72, 0.42);
        eye.position.set(sx * 0.102, 1.13, 0.4);
        g.add(eye);
        g.userData.eyes = g.userData.eyes || [];
        g.userData.eyes.push(eye);
      }
    }
    if (opts.glow !== false) {
      const eyeGlow = new THREE.PointLight(tint, 1.1, 1.3, 2);
      eyeGlow.position.set(0, 0.78, 0.74);
      g.add(eyeGlow);
    }
    this._attachHands(g);
    return g;
  }

  // v2.3: 100% REAL 3D VibaPop Dealer — calm (IMG_1113) & damaged/jaw-cracked (IMG_1114) heads + matching
  // VibaPop low-poly hands, ALL genuine meshes extracted from br_dealer_lowpoly.glb (no billboards, no backdrop plane).
  _makeVibaDealer() {
    if (!this._vibaTpl) {
      const src = this.models.dealer_head;
      const byName = (n) => { let f = null; src.traverse((o) => { if (!f && o.isMesh && new RegExp(n, 'i').test(o.name || '')) f = o; }); return f; };
      const tex = (() => { let t = null; src.traverse((o) => { if (!t && o.isMesh && o.material && o.material.map) t = o.material.map; }); return t; })();
      const mkMat = () => new THREE.MeshStandardMaterial({ map: tex || null, color: tex ? 0xffffff : 0xc9b39c, roughness: 0.66, metalness: 0.04, envMapIntensity: 0.55, emissive: 0x22160f, emissiveIntensity: 0.42 });
      const prep = (mesh) => {
        const c = cloneDetachedMesh(mesh);
        c.matrix.identity(); c.matrixAutoUpdate = true;
        c.traverse((o) => { if (o.isMesh) { o.material = mkMat(); o.raycast = () => {}; o.castShadow = false; o.receiveShadow = false; o.frustumCulled = false; } });
        return c;
      };
      this._vibaTpl = { calm: prep(byName('DealerCalm')), damaged: prep(byName('DealerDamaged')), handL: prep(byName('HandL')), handR: prep(byName('HandR')) };
    }
    const g = new THREE.Group();
    const HS = 0.35;   // heads: 3.38×3.40×3.85 → ≈1.18 m wide — IMG_1077: sinister silhouette with dark negative space between the spotlights
    const HW = 0.23;   // hands: 2.03 wide → ≈0.47 m — visible under the chin (IMG_1077) · snug on the gun grip
    const headY = 1.06, headZ = 0;
    const mkHead = (tpl) => { const h = tpl.clone(true); h.scale.setScalar(HS); h.position.set(0, headY, headZ); return h; };
    const calm = mkHead(this._vibaTpl.calm);
    const dmg = mkHead(this._vibaTpl.damaged);
    dmg.visible = false;
    g.add(calm, dmg);
    const hl = this._vibaTpl.handL.clone(true); hl.scale.setScalar(HW);
    const hr = this._vibaTpl.handR.clone(true); hr.scale.setScalar(HW);
    g.add(hl, hr);
    g.userData.viba = true;
    g.userData.headCalm = calm;
    g.userData.headDamaged = dmg;
    g.userData.hands = [hl, hr];
    g.userData.mood = 'calm';
    // soft face key light so the grin & eye hollows read out of the pitch-black basement
    // #30300 horror lighting: tight brow/cheekbone graze only — the wall behind stays pitch black
    const faceLit = new THREE.SpotLight('#ffd4ad', 20, 5.0, 0.44, 0.85, 1.6);
    faceLit.position.set(0.16, 1.95, 1.0); // dealer-local → above the rail, grazing brow & cheekbones
    faceLit.target.position.set(0, headY + 0.08, headZ);
    g.add(faceLit, faceLit.target);
    this.dealerFaceLight = faceLit;
    // pitch-black void recess behind the Dealer (hides the lit back wall & pipes)
    if (!this._voidBackdrop) {
      const cv = document.createElement('canvas'); cv.width = 64; cv.height = 64; const vx = cv.getContext('2d');
      const gr = vx.createRadialGradient(32, 36, 3, 32, 34, 44); gr.addColorStop(0, '#0b0a0c'); gr.addColorStop(0.55, '#060608'); gr.addColorStop(1, '#020203');
      vx.fillStyle = gr; vx.fillRect(0, 0, 64, 64);
      const vt = new THREE.CanvasTexture(cv); vt.colorSpace = THREE.SRGBColorSpace;
      const vp = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 4.8), new THREE.MeshBasicMaterial({ map: vt, toneMapped: false, fog: false }));
      vp.position.set(0, 1.35, -1.18);
      g.add(vp);
      this._voidBackdrop = vp;
    }
    // initial hand placement
    g.userData.hands.forEach((h, i) => { const tp = this._vibaHandPose(i, null, false); h.position.set(tp.x, tp.y, tp.z); h.quaternion.copy(tp.q); });
    return g;
  }

  // VibaPop hand poses in dealer-local space (dealer root at world z≈-3.05; table far edge local z≈+1.60).
  // Hand template local axes: fingers point +Z, palm faces down, arch up.
  // v2.4 #30946 perf: poses are static → cached per (hand, mode, cuffed); zero Quaternion allocations per frame.
  _vibaHandPose(i, mode = null, cuffed = false) {
    const key = `v|${i}|${mode || 'idle'}|${cuffed ? 1 : 0}`;
    if (this._poseCache && this._poseCache.has(key)) return this._poseCache.get(key);
    const sx = i === 0 ? -1 : 1;
    const qY = (a) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), a);
    const qX = (a) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), a);
    const qZ = (a) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), a);
    let res;
    if (cuffed) {
      res = { x: sx * 0.13, y: 0.085, z: 1.36, q: qY(sx * -0.28).multiply(qX(0.05)) };
    } else if (mode === 'grab') {
      // right hand reaches forward onto the table to pick up a prop
      if (i === 1) res = { x: 0.18, y: 0.26, z: 1.22, q: qY(-0.34).multiply(qX(-0.34)).multiply(qZ(0.18)) };
      else res = { x: -0.33, y: 0.075, z: 1.34, q: qY(0.2).multiply(qX(0.06)) };
    } else if (mode === 'raise' || mode === 'self' || mode === 'pump' || mode === 'hold') {
      // v2.4 #30968: hands properly flank the grip & pump along the ACTUAL 3D gun axis (no sideways pancake hold).
      const gp = this._dealerGunPose(mode === 'hold' ? 'hold' : mode, 0);
      // gun forward (muzzle) unit vector for Euler XYZ (rx, ry, 0)
      const fx = -Math.sin(gp.ry);
      const fy = Math.cos(gp.ry) * Math.sin(gp.rx);
      const fz = -Math.cos(gp.ry) * Math.cos(gp.rx);
      const along = mode === 'self' ? (i === 0 ? 0.17 : -0.20) : (i === 0 ? 0.21 : -0.19); // hand 0 (left) = forend · hand 1 (right) = grip/stock
      const x = gp.x + fx * along + sx * 0.022;
      const y = gp.y + fy * along - 0.048;
      const z = gp.z + fz * along;
      const yaw = Math.atan2(fx, fz || 0.0001);
      const tilt = Math.max(-0.9, Math.min(0.9, fy));
      const q = qY(yaw + Math.PI / 2 * sx).multiply(qX(-0.95 + tilt * 0.55)).multiply(qZ(sx * 1.15));
      res = { x, y, z, q };
    } else {
      // idle: resting on the far table edge, fingers toward the player
      res = { x: sx * 0.33, y: 0.075, z: 1.34, q: qY(sx * -0.22).multiply(qX(0.05)).multiply(qZ(sx * 0.05)) };
    }
    if (this._poseCache) this._poseCache.set(key, res);
    return res;
  }

  // Dealer shotgun group pose (dealer-local). Shared by the gun animation and the gripping hands.
  // v2.4 #30968: rewritten from the ACTUAL seated player camera view. Dealer-local +Z = toward the player.
  // Gun model muzzle = local −Z, so ry≈π sends the muzzle straight at the player camera; rz = 0 (never rolled sideways).
  //   raise  → aimplayer: stock by the Dealer's chest, bore staring dead straight into the player's eyes
  //   self   → aimself: rotates 180° back under the Dealer's own jaw, muzzle tilted sharply UP into the face
  //   hold   → upright / forward along the table axis, chest height
  //   pump   → raises & racks along the same forward axis (no sideways hold)
  _dealerGunPose(mode, slide = 0) {
    // v2.4 #30968 re-take: gun held in a READABLE 3/4 profile across the void — the barrel comes from the Dealer's
    // side diagonally toward the player camera so the whole Remington silhouette reads (a perfectly camera-collinear
    // barrel just foreshortened to an invisible dot). Per-pose flags: _dgScale.
    // raise → aimplayer: muzzle points DEAD STRAIGHT at the player camera (yaw rotated 90° back to camera-facing)
    // aimplayer: barrel pushed right up toward the lens, bore dead-centre on the camera (big readable muzzle cross-section)
    if (mode === 'raise') return { x: 0.465, y: 0.85, z: 2.625, rx: -0.039, ry: 2.922, rz: 0, _s: 2.75 };
    if (mode === 'self') return { x: 0.26, y: 0.62, z: 0.72, rx: 1.57, ry: 0.694, rz: 0, _s: 1.4 };
    if (mode === 'pump') {
      const b = this._dealerGunPose('raise', 0);
      return { x: b.x, y: b.y, z: b.z - slide * 0.2, rx: b.rx, ry: b.ry + slide * 0.06, rz: b.rz, _s: 2.75 };
    }
    if (mode === 'return') return this._dealerGunPose('self', slide);
    // 'hold' / idle grip: upright forward along table axis
    return { x: 0.30, y: 0.74, z: 1.06, rx: -0.16, ry: 2.985, rz: 0, _s: 1.25 };
  }

  _setDealerMood(mood) {
    const d = this.dealer;
    if (!d || !d.userData || !d.userData.viba) return;
    const m = mood === 'damaged' ? 'damaged' : 'calm';
    if (d.userData.mood === m) return;
    d.userData.mood = m;
    d.userData.headCalm.visible = m === 'calm';
    d.userData.headDamaged.visible = m === 'damaged';
    // brief hit flash of the face light
    this.dealerMoodFlash = 1;
  }

  // v2.2 dealer glove poses in dealer-local space (cached — static constants, zero per-frame allocations).
  // Glove template local axes: +Y = fingertips, +Z = back of hand (knuckles), −Z = palm.
  _handPose(i, mode = null, cuffed = false) {
    const key = `g|${i}|${mode || 'idle'}|${cuffed ? 1 : 0}`;
    if (this._poseCache && this._poseCache.has(key)) return this._poseCache.get(key);
    const sx = i === 0 ? -1 : 1;
    const AX = new THREE.Vector3(1, 0, 0), AY = new THREE.Vector3(0, 1, 0), AZ = new THREE.Vector3(0, 0, 1);
    const qY = (a) => new THREE.Quaternion().setFromAxisAngle(AY, a);
    const qX = (a) => new THREE.Quaternion().setFromAxisAngle(AX, a);
    const qZ = (a) => new THREE.Quaternion().setFromAxisAngle(AZ, a);
    // R0: knuckles UP (+Z_l → +Y), fingers toward the player (+Y_l → +Z), palm flat DOWN (−Z_l → −Y)
    const R0 = qY(Math.PI).multiply(qX(-Math.PI / 2));
    let res;
    if (mode === 'raise' || mode === 'self' || mode === 'pump' || mode === 'hold') {
      // gun muzzle direction & centre in dealer-local space (mirrors the dealerGun pose block, v2.4 3/4 profile)
      let fw, gc, yBase, yStep;
      if (mode === 'raise' || mode === 'pump') { fw = [-0.218, 0.976]; gc = [0.465, 0.85, 2.625]; yBase = 0.78; yStep = 0.02; }
      else if (mode === 'self') { fw = [-0.64, 0.0]; gc = [0.26, 0.62, 0.72]; yBase = 0.62; yStep = 0.13; }
      else { fw = [-0.156, 0.975]; gc = [0.30, 0.72, 1.08]; yBase = 0.68; yStep = 0.0; }
      const yaw = Math.atan2(fw[0], fw[1]);
      // hand 0 (sx=-1) grips the front/forend, hand 1 (sx=+1) grips the rear stock; palms face INWARD
      const along = i === 0 ? 0.20 : -0.20;
      const x = gc[0] + fw[0] * along + sx * 0.015;
      const z = gc[2] + fw[1] * along;
      const q = qY(yaw).multiply(qZ(sx * (-Math.PI / 2) * 0.86)).multiply(R0);
      res = { x, y: yBase + (i === 0 ? yStep : -yStep), z, q };
    } else {
      // relaxed resting pose — flat palm-down on the far table edge, fingers drooping gently onto the felt
      const x = sx * (cuffed ? 0.155 : 0.31);
      const y = 0.118;
      const z = cuffed ? 1.10 : 1.115;
      const q = qY(Math.PI + sx * (cuffed ? 0.24 : 0.10)).multiply(qX(-Math.PI / 2 + 0.14)).multiply(qZ(sx * 0.06));
      res = { x, y, z, q };
    }
    if (this._poseCache) this._poseCache.set(key, res);
    return res;
  }

  _buildDealerAndSeats() {
    this.dealer = this._makeDealerFigure('#ff6a48', { useHead: this.mode !== 'multi' });
    // v2.3: VibaPop dealer stands right behind the br_table far edge (table far edge z ≈ -1.45) —
    // his huge 3D head looms between the two overhead stage spotlights. Mask figures (multi) keep the old spot.
    if (this.dealer.userData.viba) {
      this.dealer.position.set(0, 0, -3.05);
      this.dealer.scale.set(1, 1, 1);
    } else {
      this.dealer.position.set(0, -0.02, -2.56);
      this.dealer.scale.set(1.35, 1.1, 0.95);
    }
    this.dealer.rotation.y = 0;
    this.scene.add(this.dealer);
    this.dealerBaseZ = this.dealer.userData.viba ? -1.5 : -0.98;
    // invisible hitboxes make the shotgun / dealer / CRT easy to inspect for floating tooltips
    const hitMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false });
    const hit = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.4, 0.5), hitMat);
    if (this.dealer.userData.viba) hit.position.set(0, 1.02, 0.0);
    else hit.position.set(0, 0.78, 0.05);
    hit.userData.tipKey = 'dealer';
    hit.userData.tipOwner = 'dealer';
    this.dealer.add(hit);
    this.dealerHitMesh = hit; // v2.9.1: renamed — never shadow the dealerHit() method below

    // optional multi opponent figures around table
    this.seatFigures = [];
    this.seatAnchors = [
      new THREE.Vector3(0, 0.05, -0.98), // seat 0? (my seat uses camera, never figure)
      new THREE.Vector3(0, 0.05, -0.98),
      new THREE.Vector3(-1.62, 0.08, 0.0),
      new THREE.Vector3(1.62, 0.08, 0.0),
    ];
  }

  // v2.5 #31161: generic shotgun template prep — Box3-normalised to EXACTLY the base Remington 870 placement
  // (length = maxDim, muzzle along −Z, grounded). Every 3D gun skin goes through this.
  _prepGunTemplate(srcTpl, maxDim = 1.0, ground = true, center = true) {
    if (!srcTpl) return null;
    const src = srcTpl.clone(true);
    src.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(src);
    const sz = b.getSize(new THREE.Vector3());
    let rx = 0, ry = 0;
    if (sz.x >= sz.y && sz.x >= sz.z) ry = Math.PI / 2;
    else if (sz.y >= sz.x && sz.y >= sz.z) rx = Math.PI / 2;
    const gun = normalizeModel(src, { maxDim, rotateX: rx, rotateY: ry, ground, center });
    // hide promo/floating shells & 12ga rounds that are not part of the gun silhouette
    gun.traverse((o) => {
      if (!o.isMesh) return;
      const n = `${o.name || ''} ${o.parent ? o.parent.name || '' : ''} ${(o.material && o.material.name) || ''}`.toLowerCase();
      if (/12ge|12gauge|federal|hornady|shell(?!.*rack)/i.test(n)) o.visible = false;
    });
    prepareReadableMaterials(gun, { env: 0.8, rough: 0.42, metal: 0.2 });
    prepMeshMaterial(gun, { cast: false, receive: false, env: 0.85 });
    gun.traverse((o) => { if (o.isMesh && o.visible) o.castShadow = false; });
    return gun;
  }

  async setGunModel(id) {
    if (!this.ready || !this.gunPivot) return;
    const item = shopItem('gunmodel', id) || shopItem('gunmodel', 'base');
    if (!item) return;
    const file = item.file;
    try {
      let tpl = null;
      if (file === 'shotgun.glb') tpl = this.models.shotgun;
      else {
        this._gunSkinCache = this._gunSkinCache || {};
        if (!this._gunSkinCache[file]) {
          const loader = new GLTFLoader();
          const gltf = await loader.loadAsync(ASSET_BASE + file);
          this._gunSkinCache[file] = gltf.scene;
        }
        tpl = this._gunSkinCache[file];
      }
      if (!tpl || this.destroyed || this._gunModelId !== id) return;
      const built = this._prepGunTemplate(tpl, 1.0, true, true);
      if (!built) return;
      const pivot = this.gunPivot;
      if (this.gun && this.gun.parent === pivot) pivot.remove(this.gun);
      pivot.add(built);
      this.gun = built;
      this._gunBaseScale = built.scale.clone();
      // flat rest height for the new model
      try {
        const probe = new THREE.Group();
        probe.add(built.clone(true));
        probe.rotation.set(0, 0.24, 1.44);
        probe.updateMatrixWorld(true);
        const fb = new THREE.Box3().setFromObject(probe);
        this._gunFlatY = Math.max(0.002, 0.006 - fb.min.y);
      } catch (_) {}
      // re-collect gun materials (emissive pulse + finish tint)
      this._gunMats = [];
      built.traverse((o) => {
        if (!o.isMesh) return;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) {
          if (m && m.emissive) {
            m.userData = m.userData || {};
            if (m.userData._baseEmissive === undefined) m.userData._baseEmissive = m.emissiveIntensity === undefined ? 1 : m.emissiveIntensity;
            if (m.userData._baseEmissiveColor === undefined) m.userData._baseEmissiveColor = m.emissive.getHex();
            this._gunMats.push(m);
          }
        }
      });
      // apply current finish tint immediately
      const ds = (typeof document !== 'undefined' && document.body && document.body.dataset) || {};
      const fin = FINISH_TINTS[ds.finish] || FINISH_TINTS.gunmetal;
      const paint = (g) => g && g.traverse((o) => { if (!o.isMesh) return; const ms = Array.isArray(o.material) ? o.material : [o.material]; for (const m of ms) { if (!m) continue; if (m.color) m.color.set(fin.tint); if ('envMapIntensity' in m) m.envMapIntensity = fin.env; } });
      paint(built);
      this._finishApplied = ds.finish;
      // dealer gun model follows the same skin
      if (this.dealerGun) {
        const dgBuilt = this._prepGunTemplate(tpl, 0.95, false, true);
        if (dgBuilt) {
          if (this.dealerGunModel && this.dealerGunModel.parent) this.dealerGun.remove(this.dealerGunModel);
          this.dealerGun.add(dgBuilt);
          this.dealerGunModel = dgBuilt;
          paint(dgBuilt);
          this._dgMats = [];
          this.dealerGun.traverse((o) => {
            if (!o.isMesh) return;
            const ms = Array.isArray(o.material) ? o.material : [o.material];
            for (const m of ms) {
              if (!m || !m.emissive) continue;
              m.userData = m.userData || {};
              if (m.userData._bE === undefined) m.userData._bE = m.emissiveIntensity === undefined ? 1 : m.emissiveIntensity;
              if (m.userData._bC === undefined) m.userData._bC = m.emissive.getHex();
              this._dgMats.push(m);
            }
          });
          this._dgLit = false;
        }
      }
      this.gunModelFile = file;
    } catch (e) {
      console.warn('[BLUFF CLUB] gun skin load failed:', e && e.message ? e.message : e);
    }
  }

  // v2.5 #31361: 3D mask skins — applied to every multiplayer seat figure's head (and dealer mask figures).
  // Normalised to the same Box3 size & facing as the base dealer_plague_mask.
  async setMaskModel(file) {
    this._maskFile = file || '';
    let tpl = null;
    if (!file) {
      if (!this._dealerMaskTemplate && this.models && this.models.dealer_mask) {
        const dm = normalizeModel(this.models.dealer_mask, { maxDim: 0.86, ground: false, center: true });
        prepareReadableMaterials(dm, { env: 0.7, rough: 0.46, metal: 0.14 });
        prepMeshMaterial(dm, { cast: true, receive: false, env: 0.85 });
        this._dealerMaskTemplate = dm;
      }
      tpl = this._dealerMaskTemplate;
    } else {
      try {
        this._maskCache = this._maskCache || {};
        if (!this._maskCache[file]) {
          const loader = new GLTFLoader();
          const gltf = await loader.loadAsync(ASSET_BASE + 'skins/' + file);
          // v3.5.3: the scene may have been disposed (context released) while the GLB was in flight
          if (this.destroyed) return;
          this._maskCache = this._maskCache || {};
          const m = normalizeModel(gltf.scene, { maxDim: 0.86, ground: false, center: true });
          // oni_metallic is authored facing −Z → spin 180° so it faces the camera like the rest
          if (/oni_metallic/.test(file)) m.rotation.y = Math.PI;
          // lift slightly for tall masks so the eyes line up with the dealer_mask silhouette
          m.updateMatrixWorld(true);
          const bb = new THREE.Box3().setFromObject(m);
          const cy = bb.getCenter(new THREE.Vector3());
          m.position.y += (0.72 - cy.y) ;
          prepareReadableMaterials(m, { env: 0.75, rough: 0.44, metal: 0.16 });
          prepMeshMaterial(m, { cast: true, receive: false, env: 0.9 });
          m.traverse((o) => { if (o.isMesh) { o.raycast = () => {}; o.material && (o.material.envMapIntensity = 1.0); } });
          this._maskCache[file] = m;
        }
        tpl = this._maskCache[file].clone(true);
        if (this.destroyed || this._maskFile !== (file || '')) return;
      } catch (e) {
        console.warn('[BLUFF CLUB] mask skin load failed:', e && e.message ? e.message : e);
        return;
      }
    }
    if (!tpl) return;
    this._maskActiveTemplate = tpl;
    const swap = (fig) => {
      if (!fig) return;
      const old = fig.userData.maskModel;
      if (old && old.parent) old.parent.remove(old);
      const mm = tpl.clone(true);
      mm.position.set(0, 0.72, 0.46);
      fig.add(mm);
      fig.userData.maskModel = mm;
    };
    if (this.seatFigures) this.seatFigures.forEach(swap);
    if (this.dealer && !(this.dealer.userData && this.dealer.userData.viba)) swap(this.dealer);
  }

  _buildShotgun() {
    const pivot = new THREE.Group();
    // v2.1: rests dead-centre in the enlarged table circle (z ≈ -0.0567)
    pivot.position.set(0, 0.02, CIRCLE_WORLD_Z);
    this.gunPivot = pivot;
    this.gunBasePos = pivot.position.clone();
    let gun;
    if (this.models.shotgun) {
      // Remington 870 PBR (tris.blend, CC BY 4.0) — orient longest axis along -Z (muzzle forward)
      let src = this.models.shotgun.clone(true);
      src.updateMatrixWorld(true);
      let b = new THREE.Box3().setFromObject(src);
      let s = b.getSize(new THREE.Vector3());
      this.gunRawSize = { x: s.x, y: s.y, z: s.z };
      let rx = 0, ry = 0;
      if (s.x >= s.y && s.x >= s.z) {
        ry = Math.PI / 2; // X-long -> Z-long
      } else if (s.y >= s.x && s.y >= s.z) {
        rx = Math.PI / 2; // Y-long -> Z-long
      }
      // v2.1: total length 1.00 m → fits fully inside the 0.56 m-radius centre circle
      gun = normalizeModel(src, { maxDim: 1.0, rotateX: rx, rotateY: ry, ground: true, center: true });
      // the bundled 12-gauge shell inside the receiver is not part of the gun silhouette
      gun.traverse((o) => {
        const n = `${o.name || ''} ${o.parent ? o.parent.name || '' : ''}`.toLowerCase();
        if (/12ge|shell/i.test(n)) o.visible = false;
      });
      prepareReadableMaterials(gun, { env: 0.8, rough: 0.42, metal: 0.2 });
      prepMeshMaterial(gun, { cast: false, receive: false, env: 0.85 });
      gun.traverse((o) => { if (o.isMesh) o.castShadow = false; });
      // keep normalizeModel's grounding offset (min.y = 0) — do NOT wipe position here
    } else {
      gun = new THREE.Group();
      const gm = new THREE.MeshStandardMaterial({ color: 0x35393f, metalness: 0.85, roughness: 0.38 });
      const wood = new THREE.MeshStandardMaterial({ color: 0x4a2c1b, roughness: 0.65 });
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.78, 12), gm);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.z = -0.2;
      const stock = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.38), wood);
      stock.position.set(0, -0.04, 0.38);
      gun.add(barrel, stock);
    }
    pivot.add(gun);
    this.gun = gun;
    this._gunBaseScale = gun.scale.clone();
    // v2.2 #28532: measure the shotgun lying FLAT on its side (roll 1.44) so it rests flush on the felt
    try {
      const probe = new THREE.Group();
      probe.add(gun.clone(true));
      probe.rotation.set(0, 0.24, 1.44);
      probe.updateMatrixWorld(true);
      const fb = new THREE.Box3().setFromObject(probe);
      this._gunFlatY = Math.max(0.002, 0.006 - fb.min.y);
    } catch (_) { this._gunFlatY = 0.1; }
    // soft contact shadow under the resting gun so it feels heavy & seated on the felt
    try {
      const cv = document.createElement('canvas'); cv.width = 128; cv.height = 128;
      const cx2 = cv.getContext('2d');
      const gr = cx2.createRadialGradient(64, 64, 6, 64, 64, 62);
      gr.addColorStop(0, 'rgba(0,0,0,0.7)'); gr.addColorStop(0.55, 'rgba(0,0,0,0.34)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      cx2.fillStyle = gr; cx2.fillRect(0, 0, 128, 128);
      const stex = new THREE.CanvasTexture(cv);
      const sh = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.6), new THREE.MeshBasicMaterial({ map: stex, transparent: true, depthWrite: false, opacity: 0.9 }));
      sh.rotation.x = -Math.PI / 2; sh.rotation.z = -0.24; sh.position.set(0, 0.003, CIRCLE_WORLD_Z);
      sh.renderOrder = 1;
      this.scene.add(sh);
      this.gunRestShadow = sh;
    } catch (_) {}
    // collect gun materials for the hover/tap + selected-item highlight pulse
    this._gunMats = [];
    gun.traverse((o) => {
      if (!o.isMesh) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        if (m && m.emissive) {
          m.userData = m.userData || {};
          if (m.userData._baseEmissive === undefined) m.userData._baseEmissive = m.emissiveIntensity === undefined ? 1 : m.emissiveIntensity;
          if (m.userData._baseEmissiveColor === undefined) m.userData._baseEmissiveColor = m.emissive.getHex();
          this._gunMats.push(m);
        }
      }
    });
    this._gunHoverAmt = 0;
    // v2.1: tight hit box matching the 1.00 m shotgun so it never swallows neighbouring trays
    const gHit = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.28, 1.06),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false })
    );
    gHit.position.set(0, 0.09, 0);
    gHit.userData.tipKey = 'shotgun';
    gHit.userData.tipOwner = 'gun';
    pivot.add(gHit);
    this.gunHit = gHit;
    this.scene.add(pivot);
    // golden floor ring under the shotgun: subtle pulse on the player's turn, bright on hover/tap
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    const gunRing = new THREE.Mesh(new THREE.RingGeometry(0.25, 0.35, 48), ringMat);
    gunRing.rotation.x = -Math.PI / 2;
    gunRing.position.set(0, 0.047, CIRCLE_WORLD_Z);
    gunRing.renderOrder = 4;
    this.scene.add(gunRing);
    this.gunRing = gunRing;

    // muzzle anchor at the barrel tip
    const muzzle = new THREE.Object3D();
    muzzle.position.set(0, 0.07, -0.5);
    pivot.add(muzzle);
    this.muzzleAnchor = muzzle;

    // v2.1 CC0 sprite VFX: 4-frame warm-white muzzle flash strip + grey gunsmoke puffs
    const mTex = this.vfx && this.vfx.muzzle ? this.vfx.muzzle.clone() : null;
    if (mTex) {
      mTex.repeat.set(0.25, 1);
      mTex.offset.set(0, 0);
      mTex.needsUpdate = true;
    }
    const mfMat = new THREE.SpriteMaterial({
      map: mTex || null, color: 0xfff1d6, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, toneMapped: false,
    });
    const mf = new THREE.Sprite(mfMat);
    mf.scale.set(0.62, 0.62, 1);
    mf.position.set(0, 0.07, -0.62);
    mf.visible = false;
    mf.renderOrder = 12;
    pivot.add(mf);
    this.muzzleFlash = mf;
    this.muzzleFlashFrame = -1;
    // soft warm bloom behind the strip
    const bloomMat = new THREE.SpriteMaterial({
      map: (this.vfx && this.vfx.burst) || null, color: 0xffc27a, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, toneMapped: false,
    });
    const bloom = new THREE.Sprite(bloomMat);
    bloom.scale.set(0.85, 0.85, 1);
    bloom.position.set(0, 0.07, -0.58);
    bloom.visible = false;
    bloom.renderOrder = 11;
    pivot.add(bloom);
    this.muzzleBloom = bloom;
    const flashLight = new THREE.PointLight('#ffb45c', 0, 6, 2);
    flashLight.position.set(0, 0.08, -0.60);
    pivot.add(flashLight);
    this.flashLight = flashLight;
    // dedicated smoke sprite pool (world space, spawned at muzzle on every shot)
    this.smokePool = [];
    this.smokeLive = [];
    const smokeTex = [...((this.vfx && this.vfx.smoke) || []), ...((this.vfx && this.vfx.dark) || [])];
    if (smokeTex.length) {
      for (let i = 0; i < 14; i++) {
        const tex = smokeTex[i % smokeTex.length];
        const mat = new THREE.SpriteMaterial({ map: tex, color: 0xb9bfc4, transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
        const sp = new THREE.Sprite(mat);
        sp.visible = false;
        sp.renderOrder = 10;
        this.scene.add(sp);
        this.smokePool.push(sp);
      }
    }
  }

  // v2.3 #30395: one HUD canvas set, mapped on the vintage CRT console glass (crt_monitor.glb).
  _initHudCanvases() {
    this.monitorCanvas = document.createElement('canvas');
    this.monitorCanvas.width = 1024;
    this.monitorCanvas.height = 320;   // #30657: 3.2:1 long wedge face — DEALER / YOU HP bolts side by side
    this.monitorTex = new THREE.CanvasTexture(this.monitorCanvas);
    this.monitorTex.colorSpace = THREE.SRGBColorSpace;
    this.monitorTex.minFilter = THREE.LinearFilter; this.monitorTex.magFilter = THREE.LinearFilter;
    this.monitorTex.generateMipmaps = false; this.monitorTex.anisotropy = 4;
    this.monitorSubCanvas = document.createElement('canvas');
    this.monitorSubCanvas.width = 640;
    this.monitorSubCanvas.height = 480; // left vintage CRT: LIVE N · BLANK M · ROUND + banner
    this.monitorSubTex = new THREE.CanvasTexture(this.monitorSubCanvas);
    this.monitorSubTex.colorSpace = THREE.SRGBColorSpace;
    this.monitorSubTex.minFilter = THREE.LinearFilter; this.monitorSubTex.magFilter = THREE.LinearFilter;
    this.monitorSubTex.generateMipmaps = false; this.monitorSubTex.anisotropy = 4;
    this.monitorWrap = null; this.monitorScreen = null; this.monitorHit = null; this.monitorLight = null;
    this._drawMonitor(null);
  }

  _buildMonitor() {
    // v2.3 #30289: HP is mapped on br_table's own right-rail monitor (built in _buildBrTable → _buildTableMonitor);
    // LIVE / BLANK · ROUND lives on the vintage CRT console grounded behind-right of the rail.
    this._buildCrtConsole();
    if (this.monitorCanvas) this._drawMonitor(null);
  }

  _buildCrtConsole() {
    if (!this.models.crt_monitor) return;
    try {
      const wrap = new THREE.Group();
      // #30726: off the table — grounded on its own floor stand outside the LEFT table edge, angled to the player
      wrap.position.set(-1.50, 0.02, -0.32);
      wrap.rotation.y = 0.72;
      const src = this.models.crt_monitor.clone(true);
      src.updateMatrixWorld(true);
      let glass = findMeshByMaterial(src, /glass/i);
      const wholeBox = new THREE.Box3().setFromObject(src);
      let frontSign = 1;
      if (glass) {
        const gb = new THREE.Box3().setFromObject(glass);
        frontSign = gb.getCenter(new THREE.Vector3()).z >= wholeBox.getCenter(new THREE.Vector3()).z ? 1 : -1;
      }
      const mon = normalizeModel(src, { maxDim: 0.82, ground: true, center: true }); // #30800: ~0.82× so every glyph reads crisply
      mon.updateMatrixWorld(true);
      prepareReadableMaterials(mon, { env: 0.45, rough: 0.72 });
      prepMeshMaterial(mon, { cast: true, receive: true, env: 0.45 });
      mon.traverse((o) => {
        if (!o.isMesh) return;
        o.raycast = () => {};
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) {
          if (m && m.color) m.color.multiplyScalar(0.62);
          if (m && m.roughness !== undefined) m.roughness = Math.max(0.72, m.roughness);
        }
      });
      if (frontSign < 0) mon.rotation.y += Math.PI;
      let glassMesh = findMeshByMaterial(mon, /glass/i);
      if (!glassMesh) {
        let best = null;
        mon.traverse((o) => { if (!o.isMesh) return; const c = new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3()); if (!best || c.z > best.z) best = c.z; });
      }
      if (glassMesh) {
        glassMesh.geometry.computeBoundingBox();
        const bb = glassMesh.geometry.boundingBox;
        const gx = bb.max.x - bb.min.x, gz = bb.max.z - bb.min.z;
        const cx = (bb.min.x + bb.max.x) / 2, cz = (bb.min.z + bb.max.z) / 2;
        glassMesh.material = new THREE.MeshStandardMaterial({ color: 0x0c130f, roughness: 0.28, metalness: 0.25 });
        const screen = new THREE.Mesh(new THREE.PlaneGeometry(gx * 0.86, gz * 0.82), new THREE.MeshBasicMaterial({ map: this.monitorSubTex, toneMapped: false, side: THREE.DoubleSide }));
        screen.rotation.x = Math.PI / 2;
        screen.position.set(cx, bb.min.y - 0.012, cz);
        screen.renderOrder = 12;
        screen.raycast = () => {};
        glassMesh.parent.add(screen);
        this.crtScreen = screen;
      }
      wrap.add(mon);
      // v2.8 #34281: the tall dark pedestal is gone — the monitor now sits ON the wooden side console below
      const stand = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.018, 0.34), new THREE.MeshStandardMaterial({ color: 0x1a1c1f, metalness: 0.72, roughness: 0.5 }));
      stand.position.set(0, 0.008, -0.02); stand.castShadow = false; stand.receiveShadow = true;
      wrap.add(stand);
      wrap.position.y = 0.035; // v2.8: box-seated flush on the wooden console top (SHELF_TOP)
      const gl = new THREE.PointLight('#5cff8a', 0.4, 1.6, 2);
      gl.position.set(0.0, 0.62, 0.55);
      wrap.add(gl);
      this.crtLight = gl;
      this.scene.add(wrap);
      this.crtConsole = wrap;
      // v2.5 #32052: world anchor of the LEFT CRT glass (used by the heal-zoom camera)
      this.monitorWorld = new THREE.Vector3(-1.46, 0.60, -0.30);
    } catch (e) {
      console.warn('[BLUFF CLUB] CRT console failed:', e && e.message ? e.message : e);
    }
  }

  _makeItemTemplateFrom(src, opts, find) {
    if (!src) return null;
    const s = src.clone(true);
    s.updateMatrixWorld(true);
    let base = s;
    if (find) {
      let mesh = null;
      s.traverse((o) => {
        if (mesh || !o.isMesh) return;
        const path = [];
        let p = o;
        for (let i = 0; i < 5 && p; i++, p = p.parent) path.push(p.name || '');
        if (find.test(path.join(' '))) mesh = o;
      });
      if (mesh) base = cloneDetachedMesh(mesh);
    }
    const out = normalizeModel(base, opts);
    prepareReadableMaterials(out, { env: 0.75, rough: 0.5 });
    prepMeshMaterial(out, { cast: true, receive: true, env: 0.78 });
    return out;
  }

  // v3.0: build one default template by key (raw base GLB → Box3-normalised, grounded table prop)
  _makeBaseItemTemplate(tk) {
    const spec = ITEM_TEMPLATE_SPECS[tk];
    if (!spec) return null;
    const m = this.models || {};
    if (tk === 'magnifier') return this._makeItemTemplateFrom(m.magnifier, spec.base);
    if (tk === 'jammer') return this._makeItemTemplateFrom(m.jammer, spec.base);
    if (tk === 'cuffs') return (this.mode === 'multi' && m.jammer) ? null : this._makeItemTemplateFrom(m.handcuffs, spec.base);
    if (tk === 'remote') return this._makeItemTemplateFrom(m.remote, spec.base);
    if (tk === 'pill') return this._makeItemTemplateFrom(m.pill, spec.base);
    if (tk === 'saw') return this._makeItemTemplateFrom(m.handsaw, spec.base);
    if (tk === 'drink') {
      let tpl = this._makeItemTemplateFrom(m.soda_can, spec.base, /SodaCan_0|Object_4|SodaCan/i);
      if (!tpl) tpl = this._makeItemTemplateFrom(m.soda_can, spec.base);
      return tpl;
    }
    if (tk === 'charge') return this._makeItemTemplateFrom(m.medkit, spec.base);
    if (tk === 'phone') return this._makeItemTemplateFrom(m.phone, spec.base);
    if (tk === 'invert') {
      const tpl = this._makeItemTemplateFrom(m.inverter, spec.base);
      if (tpl) return tpl;
      const inv = new THREE.Group();
      const bodyMat = new THREE.MeshStandardMaterial({ color: 0x20252d, metalness: 0.86, roughness: 0.28 });
      const goldMat = new THREE.MeshStandardMaterial({ color: 0xd4a74e, metalness: 0.92, roughness: 0.25, emissive: 0x3d2a08, emissiveIntensity: 0.5 });
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.075, 0.12), bodyMat);
      b.position.y = 0.045; b.castShadow = true; inv.add(b);
      const coil = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.012, 8, 20), goldMat);
      coil.rotation.x = Math.PI / 2; coil.position.set(0, 0.085, 0); inv.add(coil);
      return inv;
    }
    if (tk === 'steal') {
      const tpl = this._makeItemTemplateFrom(m.steal_chip, spec.base);
      if (tpl) return tpl;
      const chip = new THREE.Group();
      const chipMat = new THREE.MeshStandardMaterial({ color: 0xc9a24e, metalness: 0.88, roughness: 0.28, emissive: 0x2a1c07, emissiveIntensity: 0.5 });
      const cBase = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.094, 0.028, 20), chipMat);
      cBase.position.y = 0.03; cBase.castShadow = true; chip.add(cBase);
      return chip;
    }
    return null;
  }

  _buildItemTemplates() {
    const t = {};
    const mkFrom = (src, opts, find) => this._makeItemTemplateFrom(src, opts, find);

    t.magnifier = this._makeBaseItemTemplate('magnifier');
    // v2.8: in MULTI the cuffs slot is the 3D JAMMER (jammer.glb); solo keeps the handcuffs model.
    t.jammer = this._makeBaseItemTemplate('jammer');
    t.cuffs = (this.mode === 'multi' && t.jammer) ? t.jammer : this._makeBaseItemTemplate('cuffs');
    t.remote = this._makeBaseItemTemplate('remote');
    t.pill = this._makeBaseItemTemplate('pill');
    t.saw = this._makeBaseItemTemplate('saw');
    t.drink = this._makeBaseItemTemplate('drink');
    // crushed can template from the same file
    let crushed = null;
    if (this.models.soda_can) {
      let cm = null;
      this.models.soda_can.traverse((o) => {
        if (cm || !o.isMesh) return;
        const path = [];
        let p = o;
        for (let i = 0; i < 5 && p; i++, p = p.parent) path.push(p.name || '');
        if (/Crushed1|Crushed2/i.test(path.join(' '))) cm = o;
      });
      if (cm) {
        crushed = normalizeModel(cloneDetachedMesh(cm), { maxDim: 0.16, ground: true, center: true });
        prepareReadableMaterials(crushed, { env: 0.7, rough: 0.55 });
        prepMeshMaterial(crushed, { cast: true, receive: true, env: 0.7 });
      }
    }
    t.drinkCrushed = crushed || t.drink;
    t.charge = this._makeBaseItemTemplate('charge');
    t.phone = this._makeBaseItemTemplate('phone');
    t.invert = this._makeBaseItemTemplate('invert');
    t.steal = this._makeBaseItemTemplate('steal');

    // standard item ring (ground indicator)
    this.templates = t;
    this.itemRingGeo = new THREE.RingGeometry(0.082, 0.103, 32);
    this.itemRingMat = new THREE.MeshBasicMaterial({ color: 0xf2c46d, transparent: true, opacity: 0.34, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
  }

  // ---------- v3.0 ITEM SKIN: live template swap + 1st-person motion hooks ----------
  _skinSlotForTemplate(tk) {
    // multi cuffs slot is the JAMMER (재머) → its skin is the jammer slot; solo cuffs slot is 수갑
    return (tk === 'cuffs' && this.mode === 'multi') ? 'jammer' : tk;
  }

  _applyItemSkins(map) {
    const m = (map && typeof map === 'object') ? map : {};
    this._itemSkinMap = m;
    const sig = ITEM_TEMPLATE_KEYS.map((tk) => m[this._skinSlotForTemplate(tk)] || '').join('|');
    if (sig === this._itemSkinSig) return;
    this._itemSkinSig = sig;
    for (const tk of ITEM_TEMPLATE_KEYS) {
      if (tk === 'jammer' && this.mode !== 'multi') continue; // multi-only 상대역할
      if (tk === 'remote' && this.mode !== 'multi') continue;
      if (tk === 'cuffs' && this.mode === 'multi') continue; // handled by jammer
      const slot = this._skinSlotForTemplate(tk);
      const id = m[slot];
      const it = id ? shopItem('itemskin', id) : null;
      const file = it && it.slot === slot ? it.file : '';
      if ((this._itemSkinApplied[tk] || '') === (file || '')) continue;
      this._itemSkinApplied[tk] = file || '';
      const pr = this._rebuildItemTemplate(tk, file);
      this._itemSkinLoads = this._itemSkinLoads || [];
      this._itemSkinLoads.push(Promise.resolve(pr).catch(() => {}));
    }
  }

  // v3.1 #35933: item-use stutter removal — wait for equipped item-skin GLBs, pre-mount every default + skinned holder,
  // load the Kenney sprites and run ONE off-screen warm render so shaders & textures are uploaded up front.
  async _prewarmItemMotion() {
    if (!this.itemRig) return;
    try {
      if (this._itemSkinLoads && this._itemSkinLoads.length) {
        // wait for every equipped item-skin GLB (slow SwiftShader decode can exceed 6 s — never start the warm-up half-loaded)
        await Promise.race([
          Promise.all(this._itemSkinLoads),
          new Promise((resolve) => setTimeout(resolve, 45000)),
        ]);
      }
    } catch (_) {}
    if (this.destroyed || !this.itemRig) return;
    let cacheCount = 0;
    for (const tk of ITEM_TEMPLATE_KEYS) {
      if (tk === 'jammer' && this.mode !== 'multi') continue;
      if (tk === 'remote' && this.mode !== 'multi') continue;
      if (tk === 'cuffs' && this.mode === 'multi') continue;
      const slot = this._skinSlotForTemplate(tk);
      const rawD = this._rawItemModel(slot, false);
      if (rawD) this.itemRig.preload(slot, false, rawD);
      const skinId = this._itemSkinMap && this._itemSkinMap[slot];
      if (skinId) {
        const rawS = this._rawItemModel(slot, true);
        if (rawS) { this.itemRig.preload(slot, true, rawS); cacheCount++; }
      }
    }
    try { await preloadItemMotionSprites(); } catch (_) {}
    this._prewarmInfo = { holders: Object.keys(this.itemRig.holderCache || {}).length, skinned: cacheCount };
    try { await this.itemRig.prewarm(this.renderer, this.scene, this.camera); } catch (_) {}
    // v3.1 #35797 (retired v3.2 #36601): no separate slide-in crate rig any more — the elevator crate lives on lift R
    // and is warmed together with the rest of the table.
    try {
      const C = this.lifts && this.lifts.R && this.lifts.R.box;
      if (C && C.parent && C.parent.parent) {
        const prevParent = C.parent;
        const p0 = C.position.clone(), r0 = C.rotation.clone(), s0 = C.scale.clone();
        const vis0 = C.visible;
        C.visible = true;
        this.camera.add(C);
        C.position.set(0, 0, -1.0);
        C.rotation.set(0, 0, 0);
        C.scale.setScalar(0.12);
        try { this.renderer.compile(this.scene, this.camera); } catch (_) {}
        try { this.renderer.render(this.scene, this.camera); } catch (_) {}
        this.camera.remove(C);
        prevParent.add(C);
        C.position.copy(p0); C.rotation.copy(r0); C.scale.copy(s0); C.visible = vis0;
      }
    } catch (_) {}
    // the warm frame renders once — force the live frame to be a fresh one
    this._shadowTick = 0;
  }

  async _rebuildItemTemplate(tk, file) {
    const token = this._itemTplToken || (this._itemTplToken = {});
    token[tk] = file || '';
    let model = null;
    if (file) {
      model = await loadItemSkinModel(file);
      if (!model) return; // keep default template on load failure
    }
    if (this.destroyed || token[tk] !== (file || '')) return;
    const spec = ITEM_TEMPLATE_SPECS[tk];
    if (!spec) return;
    let tpl = null;
    if (model) {
      this._itemSkinModels[tk] = model;
      tpl = this._makeItemTemplateFrom(model, spec.skin);
    } else {
      delete this._itemSkinModels[tk];
      tpl = this._makeBaseItemTemplate(tk);
    }
    if (!tpl) return;
    this.templates[tk] = tpl;
    if (tk === 'jammer' && this.mode === 'multi') { this.templates.jammer = tpl; this.templates.cuffs = tpl; }
    if (tk === 'cuffs' && this.mode !== 'multi') this.templates.cuffs = tpl;
    // dealer acting props + wrist cuffs clone follow the new template
    if (this.dealerProps && this.dealerProps[tk]) {
      this._rebuildDealerProp(tk);
      if (tk === 'magnifier') this.dealerMagnifier = this.dealerProps.magnifier;
      if (tk === 'saw') this.dealerSaw = this.dealerProps.saw;
    }
    if (tk === 'cuffs' && this.dealer && this.mode !== 'multi') {
      try {
        if (this.dealerCuff && this.dealerCuff.parent) this.dealerCuff.parent.remove(this.dealerCuff);
        const cu = normalizeObjectToSize(tpl.clone(true), 0.30);
        cu.position.set(0, 0.115, 1.36);
        cu.rotation.x = 0.12;
        cu.visible = false;
        this.dealer.add(cu);
        this.dealerCuff = cu;
      } catch (_) {}
    }
    // rebuild table trays with the new template (keep fixed 8-slot layout)
    this.itemSig = '';
    try { if (this.state) this._applyState(); } catch (_) {}
  }

  _rebuildDealerProp(tk) {
    const g = this.dealerProps && this.dealerProps[tk];
    const sp = this._dealerPropSpecs && this._dealerPropSpecs[tk];
    const tpl = this.templates[tk];
    if (!g || !sp || !tpl) return;
    while (g.children.length) g.remove(g.children[0]);
    const c = tpl.clone(true);
    c.scale.multiplyScalar(sp.scale);          // same convention as mkProp: container holds the pose, clone holds normalisation×spec
    c.position.copy(tpl.position);             // keep the template's own grounded/centred offset
    c.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    g.add(c);
    g.scale.set(1, 1, 1);                      // container scale stays 1 — the clone carries the size
    g.position.set(sp.x, sp.y, sp.z);          // rest pose = spec (animation overwrites this every frame)
    g.visible = false;
  }

  // Raw (un-normalised) model used by the 1st-person motion rig (holders are prepared + cached inside the rig)
  _rawItemModel(key, skinned) {
    if (skinned && this._itemSkinModels && this._itemSkinModels[key]) return this._itemSkinModels[key];
    this._rawItemDefaults = this._rawItemDefaults || {};
    if (this._rawItemDefaults[key]) return this._rawItemDefaults[key];
    const m = this.models || {};
    if (key === 'drink') {
      const src = m.soda_can;
      if (!src) return null;
      let mesh = null;
      src.traverse((o) => {
        if (mesh || !o.isMesh) return;
        const path = [];
        let p = o;
        for (let i = 0; i < 5 && p; i++, p = p.parent) path.push(p.name || '');
        if (/SodaCan_0|Object_4|SodaCan/i.test(path.join(' '))) mesh = o;
      });
      const raw = mesh ? cloneDetachedMesh(mesh) : src;
      this._rawItemDefaults[key] = raw;
      return raw;
    }
    const rawKey = {
      magnifier: 'magnifier', saw: 'handsaw', phone: 'phone', charge: 'medkit',
      cuffs: this.mode === 'multi' ? 'jammer' : 'handcuffs', jammer: 'jammer', remote: 'remote',
      pill: 'pill', invert: 'inverter', steal: 'steal_chip',
    }[key];
    const raw = rawKey ? (m[rawKey] || null) : null;
    if (raw) this._rawItemDefaults[key] = raw;
    return raw;
  }

  // v3.0: play the local player's 1st-person item-use motion. skinned defaults to the equipped skin for that slot.
  // v3.1 #35954: wait for the current 1st-person item motion of `key` to finish (resolves true when done,
  // or immediately if nothing of that key is playing; false only if the timeout guard trips)
  waitItemMotionDone(key, timeoutMs = 2600) {
    if (!this.itemRig || !this.itemRig.active || this.itemRig.active.key !== key) return Promise.resolve(true);
    return new Promise((resolve) => {
      const w = { key, done: false, resolve: (ok) => resolve(ok) };
      this._imWaiters = this._imWaiters || [];
      this._imWaiters.push(w);
      setTimeout(() => {
        if (w.done) return;
        w.done = true;
        try { resolve(false); } catch (_) {}
      }, Math.max(200, timeoutMs));
    });
  }
  _resolveItemMotionWaiters(key) {
    const list = this._imWaiters || [];
    const rest = [];
    for (const w of list) {
      if (!w.done && w.key === key) { w.done = true; try { w.resolve(true); } catch (_) {} }
      else if (!w.done) rest.push(w);
    }
    this._imWaiters = rest;
  }

  playItemUse(key, opts = {}) {
    if (!this.ready || !this.itemRig) return null;
    const slot = (this.mode === 'multi' && key === 'cuffs') ? 'jammer' : key;
    if (!itemMotionSpec(slot)) return null;
    const sk = opts.skinned !== undefined ? !!opts.skinned : !!(this._itemSkinMap && this._itemSkinMap[slot]);
    const info = this.itemRig.play(slot, { skinned: sk });
    if (info) this._lastItemMotion = info;
    return info;
  }

  qaItemMotion() {
    return {
      active: this.itemRig ? this.itemRig.info() : null,
      last: this._lastItemMotion || null,
      lastDone: this._lastItemMotionDone || null,
      skins: Object.assign({}, this._itemSkinMap || {}),
      skinModels: Object.keys(this._itemSkinModels || {}),
      prewarm: this._prewarmInfo || null,
      templates: Object.keys(this.templates || {}).filter((k) => !!this.templates[k]),
    };
  }

  _buildCrate() {
    // v3.2 #36579/#36601: supply crate = v3.0 elevator lift crate (rises out of the SUPPLY · YOU pit); the old
    // darkness slide-in rig is retired.
    if (!this.lifts) this._buildLifts();
    this.supplyCrate = null;
  }

  _registerStaticHoverTargets() {
    // gun/dealer/CRT/crate hitboxes are always registered; item slots are added in _rebuildItemTrays
    this.raycastTargets = [this.gunHit, this.dealerHitMesh, this.monitorHit, this.crateHit].filter(Boolean);
  }

  _buildStageProps() {
    // shell templates (red LIVE, blue BLANK) extracted from shell.glb
    let red = null, blue = null;
    const shellSrc = this.models.shell;
    if (shellSrc) {
      const findShell = (re) => {
        let m = null;
        shellSrc.traverse((o) => {
          if (m || !o.isMesh) return;
          const path = [];
          let p = o;
          for (let i = 0; i < 4 && p; i++, p = p.parent) path.push(p.name || '');
          const mat = Array.isArray(o.material) ? o.material[0] : o.material;
          path.push(mat && mat.name ? mat.name : '');
          if (re.test(path.join(' '))) m = o;
        });
        return m;
      };
      const rm = findShell(/Red/i) || findShell(/Shell/i);
      const bm = findShell(/Blue/i) || findShell(/Shell/i);
      if (rm) {
        red = normalizeModel(cloneDetachedMesh(rm), { maxDim: 0.09, ground: false, center: true });
        prepMeshMaterial(red, { cast: true, env: 0.8 });
      }
      if (bm) {
        blue = normalizeModel(cloneDetachedMesh(bm), { maxDim: 0.09, ground: false, center: true });
        prepMeshMaterial(blue, { cast: true, env: 0.8 });
      }
    }
    // 3D handcuff prop around the dealer's / opponents' wrists when cuffed (crisp wrist-sized ~0.28 m)
    if (this.templates && this.templates.cuffs) {
      const cu = normalizeObjectToSize(this.templates.cuffs.clone(true), 0.30);
      cu.position.set(0, 0.115, 1.36);
      cu.rotation.x = 0.12;
      cu.visible = false;
      this.dealer.add(cu);
      this.dealerCuff = cu;
    }
    // guaranteed red/blue tint even if material names differ
    const tintCloned = (src, color) => {
      const g = src ? src.clone(true) : new THREE.Group();
      if (!src) {
        const m = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.085, 12), new THREE.MeshStandardMaterial({ color, metalness: 0.65, roughness: 0.35 }));
        m.rotation.z = Math.PI / 2;
        g.add(m);
      }
      g.traverse((o) => {
        if (!o.isMesh) return;
        o.material = Array.isArray(o.material) ? o.material.map((m) => m.clone()) : o.material.clone();
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) {
          if (!m) continue;
          if (m.color) m.color.set(color);
          if (m.emissive) {
            m.emissive.set(color);
            m.emissiveIntensity = 0.18;
          }
        }
      });
      return g;
    };
    this.shellRed = tintCloned(red, '#b72028');
    this.shellBlue = tintCloned(blue || red, '#255cc4');

    // v2.1: twin barn-door stage spotlights flanking the mask + vintage hi-fi stack balancing the left side
    this._buildAtmosphereProps();
    // v2.1: dealer shotgun + acting props (magnifier / saw)
    this._buildDealerGunAndProps();
  }

  _buildAtmosphereProps() {
    this.atmoGroup = new THREE.Group();
    this.scene.add(this.atmoGroup);
    // --- twin Stage Spotlights (JOT4ROO, CC BY 4.0) hanging left & right above the Plague Doctor mask ---
    if (this.models.spotlight) {
      const mkSpot = (sx) => {
        try {
          const sp = normalizeModel(this.models.spotlight.clone(true), { maxDim: 0.92, ground: false, center: true });
          prepareReadableMaterials(sp, { env: 0.55, rough: 0.52, metal: 0.35 });
          prepMeshMaterial(sp, { cast: false, receive: false, env: 0.6 });
          sp.traverse((o) => {
            if (!o.isMesh) return;
            const mats = Array.isArray(o.material) ? o.material : [o.material];
            for (const m of mats) {
              if (!m) continue;
              if (m.color) m.color.multiplyScalar(0.82);
              if (m.roughness !== undefined) m.roughness = Math.max(0.42, m.roughness);
              m.envMapIntensity = 0.75;
            }
          });
          sp.position.set(sx * 1.34, 2.30, -2.55);
          sp.rotation.set(0.56, sx > 0 ? -1.08 : -0.5, sx * -0.14);
          this.atmoGroup.add(sp);
          return sp;
        } catch (e) {
          console.warn('[BLUFF CLUB] spotlight failed:', e && e.message ? e.message : e);
          return null;
        }
      };
      this.spotProps = [mkSpot(-1), mkSpot(1)].filter(Boolean);
    }
    // --- Vintage Stereo Hi-Fi Stack (Glowbox 3D, CC BY 4.0) on the outer LEFT side, mirroring the CRT ---
    if (this.models.hifi) {
      try {
        const hifi = normalizeModel(this.models.hifi.clone(true), { maxDim: 1.0, ground: true, center: true });
        prepareReadableMaterials(hifi, { env: 0.5, rough: 0.6, metal: 0.2 });
        prepMeshMaterial(hifi, { cast: true, receive: true, env: 0.55 });
        hifi.traverse((o) => {
          if (!o.isMesh) return;
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of mats) {
            if (!m) continue;
            if (m.color) m.color.multiplyScalar(1.05);
            if (m.roughness !== undefined) m.roughness = Math.max(0.55, Math.min(0.9, m.roughness));
            if ('envMapIntensity' in m) m.envMapIntensity = 0.55;
          }
        });
        hifi.position.set(-1.92, 0.035, 0.55);
        hifi.rotation.y = 1.02;
        hifi.scale.multiplyScalar(0.98);
        this.atmoGroup.add(hifi);
        this.hifiProp = hifi;
        // v2.8 #34281: Box3-grounded onto the wooden side console top (no floating in pitch black)
        hifi.updateMatrixWorld(true);
        const hb = new THREE.Box3().setFromObject(hifi);
        hifi.position.y += (0.035 - hb.min.y);
        this.hifiStand = null;
        // v2.3 #29760: smaller second hi-fi / amp tower tucked behind the right console near the brick wall
        const hifi2 = hifi.clone(true);
        hifi2.position.set(2.02, -0.98, -0.95);
        hifi2.rotation.y = 0.86;
        hifi2.scale.copy(hifi.scale).multiplyScalar(0.72);
        hifi2.traverse((o) => { if (o.isMesh) o.castShadow = false; });
        this.atmoGroup.add(hifi2);
        this.hifi2Prop = hifi2;
      } catch (e) {
        console.warn('[BLUFF CLUB] hifi failed:', e && e.message ? e.message : e);
      }
    }
    this._buildLeftShelf();
  }

  // v2.8 #34281: worn matte dark-wood side console (4 legs + apron + lower plank) under the solo LEFT
  // CRT monitor · speaker · stereo stack — Box3-seated flush, with a dim warm rim light so the shelf reads
  // against the black void instead of the props floating in pitch dark.
  _buildLeftShelf() {
    if (this.mode === 'multi') return; // solo/home only (crt + hifi props are solo-only)
    if (!this.models.crt_monitor && !this.models.hifi) return;
    try {
      const TOP = 0.035, FLOOR = -1.12;
      // procedural matte walnut grain (no external asset)
      const cv = document.createElement('canvas'); cv.width = 256; cv.height = 256;
      const g = cv.getContext('2d');
      g.fillStyle = '#2a1c12'; g.fillRect(0, 0, 256, 256);
      let seed = 1337;
      const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
      for (let i = 0; i < 220; i++) {
        const y = rnd() * 256, h = 0.6 + rnd() * 2.2;
        const l = 14 + Math.floor(rnd() * 22);
        g.fillStyle = `rgba(${l + 16}, ${l + 8}, ${Math.max(4, l - 2)}, ${0.16 + rnd() * 0.3})`;
        g.fillRect(0, y, 256, h);
      }
      for (let i = 0; i < 26; i++) {
        g.strokeStyle = `rgba(10, 6, 3, ${0.25 + rnd() * 0.3})`; g.lineWidth = 0.6 + rnd() * 1.4;
        g.beginPath();
        const y0 = rnd() * 256; g.moveTo(0, y0);
        for (let x = 0; x <= 256; x += 32) g.lineTo(x, y0 + Math.sin(x * 0.04 + i) * 3 * rnd());
        g.stroke();
      }
      const tex = new THREE.CanvasTexture(cv);
      tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(2.4, 1.6);
      tex.anisotropy = 4;
      const wood = new THREE.MeshStandardMaterial({ map: tex, color: 0xb9a794, roughness: 0.93, metalness: 0.02, envMapIntensity: 0.22 });
      const woodDark = new THREE.MeshStandardMaterial({ map: tex, color: 0x7d6d5e, roughness: 0.95, metalness: 0.02, envMapIntensity: 0.16 });
      const grp = new THREE.Group();
      const add = (geo, mat, x, y, z) => {
        const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z);
        m.castShadow = true; m.receiveShadow = true; m.traverse((o) => { if (o.isMesh) o.raycast = () => {}; });
        grp.add(m); return m;
      };
      const CX = -1.71, CZ = 0.12, SW = 1.56, SD = 2.06;
      // top slab (top surface exactly at y = TOP)
      add(new THREE.BoxGeometry(SW, 0.07, SD), wood, CX, TOP - 0.035, CZ);
      // front/back/left/right apron rails
      add(new THREE.BoxGeometry(SW - 0.12, 0.11, 0.055), woodDark, CX, TOP - 0.125, CZ + SD / 2 - 0.06);
      add(new THREE.BoxGeometry(SW - 0.12, 0.11, 0.055), woodDark, CX, TOP - 0.125, CZ - SD / 2 + 0.06);
      add(new THREE.BoxGeometry(0.055, 0.11, SD - 0.12), woodDark, CX + SW / 2 - 0.06, TOP - 0.125, CZ);
      add(new THREE.BoxGeometry(0.055, 0.11, SD - 0.12), woodDark, CX - SW / 2 + 0.06, TOP - 0.125, CZ);
      // 4 legs to the floor
      const LH = TOP - 0.07 - FLOOR;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        add(new THREE.BoxGeometry(0.095, LH, 0.095), woodDark, CX + sx * (SW / 2 - 0.085), FLOOR + LH / 2, CZ + sz * (SD / 2 - 0.085));
      }
      // lower plank shelf
      add(new THREE.BoxGeometry(SW - 0.16, 0.05, SD - 0.2), wood, CX, FLOOR + 0.46, CZ);
      // subtle dim rim light revealing the wood grain (warm key from above-front + faint cool back rim)
      const key = new THREE.PointLight('#ffb877', 1.05, 3.4, 2);
      key.position.set(-1.95, 0.9, 0.45);
      grp.add(key);
      const rim = new THREE.PointLight('#7fa9cc', 0.42, 2.8, 2);
      rim.position.set(-2.55, 0.3, -0.95);
      grp.add(rim);
      this.scene.add(grp);
      this.leftShelf = grp;
      this.leftShelfTop = TOP;
    } catch (e) {
      console.warn('[BLUFF CLUB] left shelf failed:', e && e.message ? e.message : e);
    }
  }

  _buildDealerGunAndProps() {
    const dealer = this.dealer;
    let gun = null;
    if (this.models.shotgun) {
      try {
        let src = this.models.shotgun.clone(true);
        src.updateMatrixWorld(true);
        const b = new THREE.Box3().setFromObject(src);
        const s = b.getSize(new THREE.Vector3());
        let rx = 0, ry = 0;
        if (s.x >= s.y && s.x >= s.z) ry = Math.PI / 2;
        else if (s.y >= s.x && s.y >= s.z) rx = Math.PI / 2;
        gun = normalizeModel(src, { maxDim: 0.95, rotateX: rx, rotateY: ry, ground: false, center: true });
        gun.traverse((o) => {
          const n = `${o.name || ''} ${o.parent ? o.parent.name || '' : ''}`.toLowerCase();
          if (/12ge|shell/i.test(n)) o.visible = false;
        });
        prepareReadableMaterials(gun, { env: 0.8, rough: 0.42, metal: 0.2 });
        prepMeshMaterial(gun, { cast: false, receive: false, env: 0.85 });
      } catch (_) {
        gun = null;
      }
    }
    const dg = new THREE.Group();
    dg.position.set(0.02, 0.58, 1.32);
    dg.visible = false;
    if (gun) dg.add(gun);
    dealer.add(dg);
    this.dealerGun = dg;
    this.dealerGunModel = gun;
    this._dgMats = [];
    dg.traverse((o) => {
      if (!o.isMesh) return;
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of ms) {
        if (!m || !m.emissive) continue;
        m.userData = m.userData || {};
        if (m.userData._bE === undefined) m.userData._bE = m.emissiveIntensity === undefined ? 1 : m.emissiveIntensity;
        if (m.userData._bC === undefined) m.userData._bC = m.emissive.getHex();
        this._dgMats.push(m);
      }
    });
    // v3.5.5 #42114: the prop is ALWAYS a plain container Group with the scaled template clone inside.
    // (Before, the container itself was the cloned template mesh — when an item skin rebuilt it, the old
    //  mesh stayed as a full-size 3.07 m can at scale 1 and the dealer drank a giant can on skinned accounts.)
    const mkProp = (tpl, scale, x, y, z, key) => {
      const g = new THREE.Group();
      if (tpl) {
        const inner = tpl.clone(true);
        inner.scale.multiplyScalar(scale);   // keeps the template's own normalisation scale (e.g. drink 0.0537)
        g.add(inner);
      }
      g.position.set(x, y, z);
      g.visible = false;
      dealer.add(g);
      if (key) {
        this._dealerPropSpecs = this._dealerPropSpecs || {};
        this._dealerPropSpecs[key] = { scale, x, y, z };
      }
      return g;
    };
    this.dealerMagnifier = mkProp(this.templates.magnifier, 2.4, 0.14, 0.56, 1.22, 'magnifier');
    this.dealerSaw = mkProp(this.templates.saw, 2.0, 0.1, 0.55, 1.26, 'saw');
    // v2.5 #32041: every dealer item has its own visible 3D use motion (0.9~1.2 s tempo)
    this.dealerProps = {
      magnifier: this.dealerMagnifier,
      saw: this.dealerSaw,
      drink: mkProp(this.templates.drink, 1.5, 0.02, 0.52, 1.18, 'drink'),   // v3.5.5 #42114: 2.6 → 1.5 (0.248 m — same class as the table can 0.256 m · 21% of the dealer head)
      cuffs: mkProp(this.templates.cuffs, 2.2, 0.06, 0.46, 1.24, 'cuffs'),
      charge: mkProp(this.templates.charge, 2.6, -0.02, 0.5, 1.18, 'charge'),
      invert: mkProp(this.templates.invert, 2.0, 0.02, 0.46, 1.22, 'invert'),
      phone: mkProp(this.templates.phone, 2.2, 0.1, 0.56, 1.12, 'phone'),
      steal: mkProp(this.templates.steal, 2.2, 0.1, 0.5, 1.2, 'steal'),
    };
    // v2.5 #31709/#32016: dedicated warm key light on the raised dealer gun so muzzle & barrel read clearly
    // against the black void whenever aimplayer / aimself is shown.
    const dgLight = new THREE.PointLight('#ffe2b8', 0, 4.5, 2);
    dgLight.position.set(0.35, 1.05, 2.2);
    dealer.add(dgLight);
    this.dealerGunLight = dgLight;
  }

  _bindEvents() {
    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);
    if (window.ResizeObserver) {
      this._ro = new ResizeObserver(() => this.resize());
      this._ro.observe(this.container);
    }
    const el = this.renderer.domElement;
    this._down = null;
    const pickFromXY = (cx, cy) => {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const nx = ((cx - r.left) / r.width) * 2 - 1;
      const ny = -((cy - r.top) / r.height) * 2 + 1;
      this._pickAt(nx, ny);
    };
    this._pickFromXY = pickFromXY;
    const pickFromEvent = (e) => pickFromXY(e.clientX, e.clientY);
    this._onDown = (e) => {
      this._down = { x: e.clientX, y: e.clientY, t: performance.now() };
      pickFromEvent(e); // touch devices: select the prop right on tap
    };
    this._onUp = (e) => {
      const d = this._down;
      this._down = null;
      if (!d) return;
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 18) return; // forgiving touch tap slop (v2.4 #30245)
      if (this.caseReveal && !this.caseReveal.opened) { try { this.openBriefcase(); } catch (_) {} return; }
      // re-pick at the release point so the tap resolves against exactly what is under the finger
      pickFromEvent(e);
      const h = this.hover;
      if (!h) { if (this.onPickEmpty) { try { this.onPickEmpty(); } catch (_) {} } return; }
      const key = h.key || h.tipKey; // v2.0.1: _pickAt stores tipKey; h.key was undefined before → taps never fired
      if (!key) return;
      if (key === 'shotgun') {
        try { this.onShotgun(); } catch (_) {}
        return;
      }
    // v3.1 #35797/#35808: crate tap while parked → opens the lid (game view then deals the items)
      if (key === 'crate') {
        if (this.cratePhase === 'waiting') {
          this.openCrate();
          try { if (this.onCrateClick) this.onCrateClick(); } catch (_) {}
        }
        return;
      }
      // v3.2.1 (#37099): crate waiting / opening → no item interaction at all (defensive guard behind _pickAt)
      if (this._crateBlocksItems()) {
        if (this.onPickEmpty) { try { this.onPickEmpty(); } catch (_) {} }
        return;
      }
      // v3.2.4 (#37282): in steal-pick mode an opponent prop still routes to onItem even when it is blocked
      // (victim already SKIP-pending) so the game can explain why instead of silently cancelling the pick.
      const stealCand = !!(this.stealPick && key !== 'steal' && h.owner && h.owner !== 'player' && h.owner !== 'dealer' && h.owner !== 'crt' && h.owner !== 'gun' && h.owner !== 'crate');
      if ((h.interactive && this.state && this.state.interactive) || stealCand) {
        this.onItem(key, h.owner);
      } else if (this.onPickEmpty) {
        try { this.onPickEmpty(); } catch (_) {}
      }
    };
    // v2.4 perf (#30946): coalesce pointermove raycasts to one per animation frame
    this._onMove = (e) => {
      this._moveXY = { x: e.clientX, y: e.clientY };
      // #31638: coalesce to ≤30 Hz (rAF + 33 ms gate) so pointer moves never hog the frame on iPad
      const nowM = performance.now();
      if (nowM - (this._lastPickMove || 0) < 33) return;
      if (this._pickQueued) return;
      this._pickQueued = true;
      requestAnimationFrame(() => {
        this._pickQueued = false;
        this._lastPickMove = performance.now();
        if (this.destroyed || !this._moveXY) return;
        pickFromXY(this._moveXY.x, this._moveXY.y);
      });
    };
    this._onLeave = () => this._setHoverTip(null);
    el.addEventListener('pointercancel', this._onLeave);
    el.addEventListener('pointerdown', this._onDown);
    el.addEventListener('pointerup', this._onUp);
    el.addEventListener('pointermove', this._onMove);
    el.addEventListener('pointerleave', this._onLeave);
    this._cleanup = () => {
      window.removeEventListener('resize', this._onResize);
      if (this._ro) this._ro.disconnect();
      el.removeEventListener('pointerdown', this._onDown);
      el.removeEventListener('pointerup', this._onUp);
      el.removeEventListener('pointermove', this._onMove);
      el.removeEventListener('pointerleave', this._onLeave);
      el.removeEventListener('pointercancel', this._onLeave);
    };
  }

  // v3.2.1 (#37099): while the supply crate is rising / parked ('상자를 눌러 열기') or being opened and dealing items,
  // table item click · hover · raycast are blocked — ONLY the crate tap is allowed.
  _crateBlocksItems() {
    const ph = this.cratePhase;
    if (ph === 'incoming' || ph === 'waiting' || ph === 'opened') return true;
    return !!(this.state && this.state.crateBlock);
  }

  // v3.2.4 (#37282): a victim that is already waiting on a SKIP (cuffed / cuffSkip) cannot be cuffed a second time
  // (#35540) — its cuffs/jammer is not a valid steal-pick target, so the steal chip is never wasted on it.
  _stealBlocked(key, owner) {
    if (key !== 'cuffs') return false;
    const st = this.state || {};
    if (this.mode === 'multi') {
      const m = /^seat(\d+)$/.exec(String(owner || ''));
      const seat = m && this.seats ? this.seats[Number(m[1])] : null;
      const sid = seat && (seat.id || seat.name);
      return !!(sid && st.cuffedBySeat && st.cuffedBySeat[sid]);
    }
    if (owner === 'opp' || owner === 'dealer') return !!st.cuffed;
    return false;
  }

  _pickAt(nx, ny) {
    if (!this.camera) return;
    if (this.mode === 'home' || this.mode === 'gliding' || this.mode === 'home-done') {
      this._setHoverTip(null);
      return;
    }
    const crateBlock = this._crateBlocksItems();
    this._ray = this._ray || new THREE.Raycaster();
    this._ray.setFromCamera({ x: nx, y: ny }, this.camera);
    const hits = this._ray.intersectObjects(this.raycastTargets, true);
    let rec = null;
    for (const h of hits) {
      // v2.0.1: Three.js r160 raycasts hidden meshes too — skip ANY hit whose object or ancestor is invisible
      // (idle supply crate, hidden dealer figure in multi, removed props, etc.)
      if (!this._isVisibleChain(h.object)) continue;
      let o = h.object;
      while (o) {
        if (o.userData && o.userData.tipKey) {
          const key = o.userData.tipKey;
          // v3.2.1 (#37099): crate waiting / opening → items can't be hovered, highlighted or tapped (crate tap only)
          if (crateBlock && key !== 'crate') { rec = null; break; }
          rec = {
            key,
            tipKey: key,
            owner: o.userData.tipOwner || '',
            interactive: !!o.userData.tipInteractive,
            clickable: !!o.userData.tipInteractive || (key === 'shotgun' && !!o.userData.tipKey),
            anchor: o,
          };
          break;
        }
        o = o.parent;
      }
      if (rec) break;
    }
    this._setHoverTip(rec);
  }

  _isVisibleChain(obj) {
    let o = obj;
    while (o) {
      if (o.visible === false) return false;
      o = o.parent;
    }
    return true;
  }

  _projectTip(rec) {
    if (!rec || !rec.anchor || !this.camera) return { x: 0, y: 0 };
    const box = this._tmpBox.setFromObject(rec.anchor);
    const wp = box.getCenter(this._tmpV3);
    wp.y = box.max.y + 0.04;
    wp.project(this.camera);
    const rect = this.container.getBoundingClientRect();
    return {
      x: rect.left + (wp.x * 0.5 + 0.5) * rect.width,
      y: rect.top + (-wp.y * 0.5 + 0.5) * rect.height,
    };
  }

  _emitHover() {
    const rec = this.hover;
    if (!rec) {
      this.onHover(null);
      return;
    }
    const tip = PROP_TIPS[rec.tipKey];
    if (!tip) {
      this.onHover(null);
      return;
    }
    const p = this._projectTip(rec);
    this.onHover(Object.assign({ key: rec.tipKey, owner: rec.owner, interactive: rec.interactive, x: p.x, y: p.y }, tip));
  }

  _scatterHomeShells() {
    // Scattered real shell.glb props across the table for the living menu scene.
    if (!this.shellRed || !this.shellBlue) return;
    const spots = [
      [-0.58, 0.03, 0.92, 0, 'L'], [0.55, 0.03, 1.05, 1.1, 'B'], [0.64, 0.03, -0.70, 2.1, 'L'],
      [-0.60, 0.03, -0.95, 0.7, 'B'], [-0.24, 0.03, -1.32, 1.7, 'L'], [0.30, 0.03, 1.34, 2.8, 'B'],
    ];
    this.homeShells = [];
    for (const [x, y, z, ry, t] of spots) {
      const s = normalizeShellClone((t === 'L' ? this.shellRed : this.shellBlue).clone(true), 0.1);
      s.position.set(x, y, z);
      s.rotation.set(Math.PI / 2, ry, 0);
      s.traverse((o) => {
        if (o.isMesh) o.castShadow = true;
      });
      this.scene.add(s);
      this.homeShells.push(s);
    }
  }

  // Smoothly glide the living menu camera from its eerie orbit into the seated 1st-person view.
  glideSeat(cb, dur = 1.15) {
    if (this.destroyed) return;
    this.mode = 'gliding';
    this.glideCb = cb;
    this.glideUntil = performance.now() + dur * 1000;
    const portrait = window.innerWidth / Math.max(1, window.innerHeight) < 0.82;
    const narrow = window.innerWidth / Math.max(1, window.innerHeight) < 0.58;
    this.camBase.set(0, narrow ? 1.72 : portrait ? 1.52 : 1.32, narrow ? 4.8 : portrait ? 4.0 : 3.28);
    this.camLookTarget.set(0, narrow ? 0.46 : 0.52, narrow ? -0.1 : -0.35);
  }

  _setHoverTip(rec) {
    if (this.mode === 'home' || this.mode === 'gliding' || this.mode === 'home-done') rec = null;
    const prevKey = this.hover ? this.hover.tipKey : null;
    const prevAnchor = this.hover ? this.hover.anchor : null;
    this.hover = rec;
    const key = rec ? rec.tipKey : null;
    const canTap = !!(this.state && this.state.interactive);
    const stealOk = !!(this.stealPick && rec && rec.tipKey !== 'steal' && rec.owner && rec.owner !== 'player' && rec.owner !== 'dealer' && rec.owner !== 'crt' && rec.owner !== 'gun' && rec.owner !== 'crate' && !this._stealBlocked(rec.tipKey, rec.owner));
    const pointerKey = rec && (rec.interactive || rec.tipKey === 'shotgun') && canTap ? rec.tipKey : stealOk ? rec.tipKey : null;
    this.hoverKey = pointerKey;
    const el = this.renderer && this.renderer.domElement;
    if (el) el.style.cursor = pointerKey ? 'pointer' : 'default';
    // highlight hovered 3D item (own or opponent)
    for (const g of this.raycastTargets) {
      if (!g.userData || !g.userData.tipKey || g.userData.tipKey === 'shotgun' || g.userData.tipKey === 'dealer' || g.userData.tipKey === 'crt') continue;
      g.userData.hover = g === (rec && rec.anchor);
    }
    if (prevKey !== key || prevAnchor !== (rec && rec.anchor)) this._emitHover();
  }

  _setHover(key) {
    if (!key) this._setHoverTip(null);
  }

  // v2.1 스틸칩 pick mode: opponent stealable items glow & become tappable
  setStealPick(on) {
    this.stealPick = !!on;
    if (!on) this.clearHover();
  }

  clearHover() {
    this._setHoverTip(null);
  }

  resize() {
    if (!this.renderer || !this.camera) return;
    this._applyPixelRatio();
    const w = Math.max(1, this.container.clientWidth || window.innerWidth);
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.renderer.setSize(w, h, false);
    const aspect = w / h;
    this.camera.aspect = aspect;
    // portrait phones: pull the camera back & tilt down slightly to keep the table in frame
    const portrait = aspect < 0.82;
    const narrow = aspect < 0.58;
    // iconic IMG_1070 low seated 1st-person wide-angle framing (v3.3 narrow: wider FOV for phone portrait)
    this.camera.fov = narrow ? 82 : portrait ? 64 : 60;
    this.camera.updateProjectionMatrix();
    this.camBase.set(0, narrow ? 1.78 : portrait ? 1.55 : 1.35, narrow ? 5.2 : portrait ? 4.1 : 3.35);
    this.camLookTarget.set(0, narrow ? 0.40 : 0.55, narrow ? -0.1 : -0.35);
    this.fitSig = `${w}x${h}`;
  }

  // ---------- v3.2.3 adaptive quality (per-device profile · live downgrade) ----------
  _applyPixelRatio() {
    if (!this.renderer) return 1;
    const q = this._qualityParams || tierOf('balanced');
    const devPr = Math.max(0.5, Math.min(window.devicePixelRatio || 1, 1.5)); // #31638: hard ≤ 1.5 cap
    const w = window.innerWidth || 1024;
    const base = w < 600 ? q.dprSmall : q.dprLarge;
    const pr = Math.max(0.5, Math.min(devPr, base));
    this.renderer.setPixelRatio(pr);
    this._pixelRatio = +pr.toFixed(3);
    return pr;
  }

  // 실시간 모니터링으로 한 단계씩 하향 (high → balanced → low). 대부분의 knob 은 재컴파일 없이 바로 적용된다.
  setQuality(id, why = '') {
    if (!tierOf(id) || id === this.qualityProfile) return false;
    if (!['low', 'balanced', 'high'].includes(id)) return false;
    this._qualityDowngrades = this._qualityDowngrades || [];
    this._qualityDowngrades.push({ from: this.qualityProfile, to: id, why: String(why || '').slice(0, 60), at: Date.now() });
    this.qualityProfile = id;
    this._qualityParams = tierOf(id);
    applyDomTier(id);
    try { this.resize(); } catch (_) {}
    try {
      if (this.dustGeo) this.dustGeo.setDrawRange(0, Math.min(this._dustFull || 220, this._qualityParams.dust));
      const L = this.spotWarm;
      const sz = this._qualityParams.shadowSize || ((window.innerWidth || 1024) < 700 ? 512 : 768);
      if (L && L.shadow && L.shadow.mapSize.x !== sz) {
        L.shadow.mapSize.set(sz, sz);
        if (L.shadow.map) { try { L.shadow.map.dispose(); } catch (_) {} L.shadow.map = null; }
      }
      if (this.renderer && this.renderer.shadowMap) this.renderer.shadowMap.needsUpdate = true;
    } catch (_) {}
    return true;
  }

  // 실시간 프레임 시간 감시 — 지속 저프레임(평균 > 34 ms, 약 30 fps 미만) 두 창 연속이면 자동 하향
  _qualityWatch(rawMs) {
    if (this.destroyed) return;
    const qa = globalThis.__BLUFF_QA__ || {};
    const dev = this._qualityDevice || {};
    if (dev.software && !qa.autoQuality) return; // SwiftShader 헤드리스: 자동 하향 비활성(결정적 before/after QA)
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    if (!(rawMs > 0) || rawMs > 500) return; // 탭 전환 · GC 스파이크는 표본 제외
    const w = this._qualityWatchState || (this._qualityWatchState = { n: 0, sum: 0, bad: 0, settle: 90 });
    if (w.settle > 0) { w.settle--; return; }
    w.n++; w.sum += rawMs;
    if (w.n < 45) return;
    const avg = w.sum / w.n; w.n = 0; w.sum = 0;
    this._qualityMeasuredMs = +avg.toFixed(1);
    if (avg > 34) w.bad++; else w.bad = 0;
    if (w.bad >= 2) {
      w.bad = 0; w.settle = 60;
      const nxt = nextLowerTier(this.qualityProfile);
      if (nxt) this.setQuality(nxt, 'auto-frame ' + avg.toFixed(1) + 'ms');
    }
  }

  qualityState() {
    const q = this._qualityParams || tierOf(this.qualityProfile || 'balanced');
    return {
      profile: this.qualityProfile, initial: this._qualityInitial || this.qualityProfile, reason: this._qualityReason || '',
      device: this._qualityDevice || null,
      dpr: this._pixelRatio || (this.renderer ? +this.renderer.getPixelRatio().toFixed(3) : null),
      shadowEvery: q.shadowEvery, shadowSize: q.shadowSize || 'auto', dust: q.dust, antialias: !!q.antialias,
      measuredMs: this._qualityMeasuredMs || null, downgrades: (this._qualityDowngrades || []).slice(),
    };
  }

  _applyModeLayout() {
    // For multi, hide solo dealer & show seat-specific figures; solo keeps dealer across the table.
    const isMulti = this.mode === 'multi' && this.seats && this.seats.length > 1;
    const roundMode = isMulti && this.seats.length >= 3;
    if (this.roundTable) this.roundTable.visible = roundMode;
    if (this.table) this.table.visible = !roundMode;
    if (this.mat) this.mat.visible = !roundMode;
    if (this.gridOverlay) this.gridOverlay.visible = !roundMode;
    if (this.squareTableBits) this.squareTableBits.forEach((m) => { if (m) m.visible = !roundMode; });
    // v3.2.2 (#37210): 3–4P round table — the supply lifts sit INSIDE the 1.5 m round felt (z ±1.335, clear of the item
    // rows at z 0.85 / 1.11); square-table modes keep the recessed SUPPLY pit coordinates.
    if (this.lifts) {
      if (this.lifts.R && this.lifts.R.grp) this.lifts.R.grp.position.z = roundMode ? 1.335 : TB.pocket.nearZ;
      if (this.lifts.L && this.lifts.L.grp) this.lifts.L.grp.position.z = roundMode ? -1.335 : TB.pocket.farZ;
    }
    // v2.3: built-in table TV screens in solo/home · the big overhead 3-tube CRT scoreboard in every multiplayer match
    if (this.monitorWrap) this.monitorWrap.visible = !isMulti;
    if (this.monitorLight) this.monitorLight.visible = !isMulti;
    if (this.scoreWrap) { this.scoreWrap.visible = isMulti; if (this.scoreLight) this.scoreLight.visible = isMulti; }
    if (this.crtConsole) this.crtConsole.visible = !isMulti;
    if (this.monitorStand) this.monitorStand.visible = !roundMode;
    // hide low ceiling/plank beams in the 3-4P seated camera so the top opponent's mask is never blocked
    if (this.ceilingBits) this.ceilingBits.forEach((m) => { m.visible = !roundMode; });
    // hide the dealer's extra acting props once we switch to seat figures
    if (this.atmoGroup) this.atmoGroup.visible = true;
    // v2.4: spotlights overlapped the big multi scoreboard · v3.4.3 #38462: room themes hide them (they dangle in front of the backdrop)
    if (this.spotProps) this.spotProps.forEach((sp) => { sp.visible = !isMulti && (this.roomThemeActive || 'basement') === 'basement'; });
    if (!isMulti) {
      const da = this.dealerAnim ? this.dealerAnim.mode : 'idle';
      this.dealer.visible = !(da === 'ko' || da === 'wait');
      if (this.seatFigures) this.seatFigures.forEach((f) => (f.visible = false));
      return;
    }
    // build opponent figures once around the cardinal seat anchors (off the table rim)
    if (!this.seatFigures || !this.seatFigures.length) {
      this.seatFigures = [];
      const anchors = [
        new THREE.Vector3(0, 0.02, 2.2),
        new THREE.Vector3(0, -0.04, -2.3),
        new THREE.Vector3(-2.3, -0.04, 0),
        new THREE.Vector3(2.3, -0.04, 0),
      ];
      for (let i = 0; i < 4; i++) {
        const fig = this._makeDealerFigure(i % 2 ? '#7cc0ff' : '#ff5a3c', { glow: false });
        fig.position.copy(anchors[i]);
        fig.scale.set(0.84, 0.8, 0.8);
        fig.rotation.y = i === 2 ? Math.PI / 2 : i === 3 ? -Math.PI / 2 : 0;
        fig.userData.seatId = this.seats[i] ? this.seats[i].id : null;
        fig.visible = false;
        this.seatFigures.push(fig);
        this.scene.add(fig);
      }
    }
    this.dealer.visible = false;
    if (roundMode && this.seatFigures && !this.seatFigures[0].userData.shadowTrimmed) {
      // #31638: 3 large masked figures no longer cast real-time shadows (big shadow-pass saving in 3-4P)
      this.seatFigures.forEach((f) => { f.userData.shadowTrimmed = true; f.traverse((o) => { if (o.isMesh) o.castShadow = false; }); });
    }
    if (this.renderer && this.renderer.shadowMap) this.renderer.shadowMap.needsUpdate = true;
    this.seatFigures.forEach((f, i) => {
      const seat = this.seats[i];
      if (seat) f.userData.seatId = seat.id;
      f.visible = i < this.seats.length && i !== this.mySeat && (!seat || seat.alive !== false);
      if (this.templates && this.templates.cuffs) {
        if (!f.userData.cuff) {
          const cu = normalizeObjectToSize(this.templates.cuffs.clone(true), 0.28);
          cu.position.set(0, 0.22, 0.62);
          cu.rotation.x = 0.1;
          cu.visible = false;
          f.add(cu);
          f.userData.cuff = cu;
        }
        f.userData.cuff.visible = !!(this.state && this.state.cuffedBySeat && seat && this.state.cuffedBySeat[seat.id]);
      }
    });
  }

  // ---------- public state sync ----------

  setInteractive(on) {
    if (this.state) this.state.interactive = !!on;
    if (!on) this._setHoverTip(null);
  }

  update(state) {
    this.state = Object.assign({}, this.state || {}, state || {});
    this._applyCosmetics();
    this._applyState();
  }

  // v2.7.1 #34371: explicit mode switch — entering solo/home force-hides every multi-only object.
  setMode(mode) {
    const m = mode === 'multi' || mode === 'home' ? mode : 'solo';
    this.mode = m;
    if (m !== 'multi') {
      if (this.scoreWrap) this.scoreWrap.visible = false;
      if (this.scoreLight) this.scoreLight.visible = false;
      if (this.seatFigures) this.seatFigures.forEach((f) => { if (f) f.visible = false; });
    }
    try { this._applyModeLayout(); } catch (_) {}
  }

  _feltThemeId() {
    const ds = (typeof document !== 'undefined' && document.body && document.body.dataset) || {};
    return FELT_THEMES[ds.felt] ? ds.felt : 'emerald';
  }

  _crtId() {
    const ds = (typeof document !== 'undefined' && document.body && document.body.dataset) || {};
    return CRT_PALETTES[ds.crt] ? ds.crt : 'emerald';
  }

  _crtPalette() {
    return CRT_PALETTES[this._crtId()] || CRT_PALETTES.emerald;
  }

  _applyCosmetics() {
    if (!this.ready) return;
    const ds = (typeof document !== 'undefined' && document.body && document.body.dataset) || {};
    // ---- table felt theme (regenerate real canvas texture only when the theme changes) ----
    const feltId = this._feltThemeId();
    const pal = FELT_THEMES[feltId] || FELT_THEMES.emerald;
    if (this.matTheme !== feltId) {
      this.matTheme = feltId;
      this._feltTexCache = this._feltTexCache || {};
      if (!this._feltTexCache[feltId]) this._feltTexCache[feltId] = makeFeltTexture(pal);
      if (this.mat && this.mat.material) {
        this.mat.material.map = this._feltTexCache[feltId];
        this.mat.material.emissive.setHex(pal.em);
        this.mat.material.emissiveIntensity = pal.emI;
        this.mat.material.color.set('#ffffff');
        this.mat.material.needsUpdate = true;
      }
    }
    if (this.roundFeltMat && this.roundFeltTheme !== feltId) {
      this.roundFeltTheme = feltId;
      // v2.4: round turntable keeps its clean dark felt — only the tray overlay is repainted
      if (this.roundOverlay && this.roundOverlay.material) {
        this.roundOverlay.material.map = makeRoundFeltTexture(feltId, true);
        this.roundOverlay.material.needsUpdate = true;
      }
    }
    // ---- shotgun finish (table gun + dealer gun share the chosen tint) ----
    const fin = FINISH_TINTS[ds.finish] || FINISH_TINTS.gunmetal;
    const paintGun = (g) => {
      if (!g) return;
      g.traverse((o) => {
        if (!o.isMesh) return;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) {
          if (!m) continue;
          if (m.color) m.color.set(fin.tint);
          if ('envMapIntensity' in m) m.envMapIntensity = fin.env;
        }
      });
    };
    if (this._finishApplied !== ds.finish) {
      this._finishApplied = ds.finish;
      paintGun(this.gun);
      paintGun(this.dealerGunModel);
    }
    // ---- v2.5: equipped 3D gun model skin (lazy load + dispose of previous) ----
    const gmId = ds.gunmodel || 'base';
    if (this._gunModelId !== gmId) {
      this._gunModelId = gmId;
      if (gmId === 'base') { this.setGunModel('base'); }
      else this.setGunModel(gmId);
    }
    // ---- v2.5: equipped 3D mask skin ----
    const maskFile = ds.mask || '';
    if (this._maskApplied !== maskFile) {
      this._maskApplied = maskFile;
      this.setMaskModel(maskFile);
    }
    // ---- v3.0: equipped 3D ITEM SKIN map { slot: skinId } (solo & multi tables swap templates live) ----
    if (this.mode !== 'home' && this.mode !== 'gliding' && this.mode !== 'home-done') {
      let smap = null;
      try { smap = JSON.parse(ds.itemskins || '{}'); } catch (_) { smap = {}; }
      try { this._applyItemSkins(smap || {}); } catch (_) {}
    }
    // ---- CRT monitor phosphor palette ----
    const crtId = this._crtId();
    const cp = CRT_PALETTES[crtId] || CRT_PALETTES.emerald;
    if (this.monitorLight) this.monitorLight.color.set(cp.light);
    if (this.crtTheme !== crtId) {
      this.crtTheme = crtId;
      try { this._drawMonitor(this.state || null); } catch (_) {}
      try { this._updateRoundDisplays(this.state || {}); } catch (_) {}
    }
    // v3.4 room themes × lighting moods
    try { this._applyLightMood(); } catch (_) {}
    try { this._applyRoomTheme(); } catch (_) {}
  }

  // ---- v3.4: 4 rooms × 3 lighting moods ----
  _roomThemeId() {
    const ds = (typeof document !== 'undefined' && document.body && document.body.dataset) || {};
    return ROOM_THEMES[ds.room] ? ds.room : 'basement';
  }
  _lightMoodId() {
    const ds = (typeof document !== 'undefined' && document.body && document.body.dataset) || {};
    return LIGHT_MOODS[ds.mood] ? ds.mood : 'tungsten';
  }
  _applyLightMood() {
    if (!this.ready) return;
    const id = this._lightMoodId();
    const M = LIGHT_MOODS[id] || LIGHT_MOODS.tungsten;
    if (this._moodApplied === id + '|' + (this.spotWarm && this.spotWarm.intensity)) {
      // still re-apply (cheap) so round-win flashes can never leave a stale colour
    }
    this._moodApplied = id;
    this._activeMood = id;
    if (this.ambLight) { this.ambLight.color.set(M.amb[0]); this.ambLight.groundColor.set(M.amb[1]); this.ambLight.intensity = M.amb[2]; }
    if (this.spotWarm) { this.spotWarm.color.set(M.warm[0]); this.spotWarm.intensity = M.warm[1]; }
    if (this.spotCool) { this.spotCool.color.set(M.cool[0]); this.spotCool.intensity = M.cool[1]; }
    if (this.rimDealerLight) { this.rimDealerLight.color.set(M.rim[0]); this.rimDealerLight.intensity = M.rim[1]; }
    try {
      if (this.scene) {
        if (!this._moodBgColor) this._moodBgColor = new THREE.Color();
        this._moodBgColor.set(M.bg);
        this.scene.background = this._moodBgColor;
        if (!this._moodFog) this._moodFog = new THREE.FogExp2(M.fog, 0.08);
        else this._moodFog.color.set(M.fog);
        this.scene.fog = this._moodFog;
      }
    } catch (_) {}
    if (this.renderer) this.renderer.toneMappingExposure = M.exposure;
    if (this.dust && this.dust.material) this.dust.material.color.setHex(M.dust);
  }
  _showRoomGroup(which) {
    if (this.room) this.room.visible = (which === 'basement');
    if (this._roomThemeCache) {
      for (const k of Object.keys(this._roomThemeCache)) {
        const g = this._roomThemeCache[k];
        if (g) g.visible = (k === which);
      }
    }
    this.roomThemeActive = which;
    // v3.4.3 (#38462): the twin barn-door stage spotlights were built to flank the Plague Doctor mask in the default
    // basement room — with a room theme active they dangle in front of the backdrop (bunker world map) → hide them
    if (this.spotProps) {
      const multi = this.mode === 'multi' && this.seats && this.seats.length > 1;
      this.spotProps.forEach((sp) => { sp.visible = (which === 'basement') && !multi; });
    }
    // v3.4.1 perf: keep only the ACTIVE room GLB loaded — release the previous room's geometries/materials/textures
    this._evictRoomThemes(which);
  }
  _evictRoomThemes(keep) {
    const cache = this._roomThemeCache;
    if (!cache) return;
    const TEX_KEYS = ['map', 'emissiveMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'alphaMap', 'specularMap', 'bumpMap', 'envMap', 'lightMap'];
    for (const k of Object.keys(cache)) {
      if (k === keep) continue;
      const g = cache[k];
      delete cache[k];
      if (this._roomThemeLoads) delete this._roomThemeLoads[k];
      if (!g) continue;
      try {
        if (g.parent) g.parent.remove(g);
        const seenG = new Set(), seenM = new Set(), seenT = new Set();
        g.traverse((o) => {
          if (!o.isMesh) return;
          if (o.geometry && o.geometry.dispose && !seenG.has(o.geometry)) { seenG.add(o.geometry); try { o.geometry.dispose(); } catch (_) {} }
          const ms = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of ms) {
            if (!m || seenM.has(m)) continue; seenM.add(m);
            for (const tk of TEX_KEYS) { const t = m[tk]; if (t && t.dispose && !seenT.has(t)) { seenT.add(t); try { t.dispose(); } catch (_) {} } }
            try { m.dispose(); } catch (_) {}
          }
        });
      } catch (_) {}
    }
  }
  _applyRoomTheme() {
    if (!this.ready) return;
    const low = this.qualityProfile === 'low';
    let want = this._roomThemeId();
    if (!ROOM_THEMES[want]) want = 'basement';
    // low tier (old device) → 저해상도/기본 지하실 fallback (OOM 0건 보장)
    this.roomThemeFallback = false;
    if (want !== 'basement' && low) { want = 'basement'; this.roomThemeFallback = true; }
    if (this._roomThemeCurrent === want) return;
    this._roomThemeCurrent = want;
    if (want === 'basement') { this._showRoomGroup('basement'); return; }
    this._roomThemeCache = this._roomThemeCache || {};
    this._roomThemeLoads = this._roomThemeLoads || {};
    if (this._roomThemeCache[want]) { this._showRoomGroup(want); return; }
    if (this._roomThemeLoads[want]) return; // in flight → shown when resolved
    const cfg = ROOM_THEMES[want];
    const loader = new GLTFLoader();
    this._roomThemeLoads[want] = loader.loadAsync(`${ROOM_ASSET_BASE}${cfg.file}?v=3.5.5`)
      .then((g) => {
        if (this.destroyed) { try { disposeGroup(g.scene); } catch (_) {} return; }
        const grp = new THREE.Group();
        grp.name = 'roomTheme_' + want;
        const inner = g.scene;
        inner.rotation.y = cfg.rotY || 0;
        inner.updateMatrixWorld(true);
        const box0 = new THREE.Box3().setFromObject(inner);
        const size0 = box0.getSize(new THREE.Vector3());
        inner.scale.setScalar(cfg.scale || (10.8 / Math.max(size0.x, size0.z, 0.01)));
        inner.updateMatrixWorld(true);
        const b2 = new THREE.Box3().setFromObject(inner);
        inner.position.y += (-1.12 - b2.min.y) + (cfg.oy || 0);
        const c = b2.getCenter(new THREE.Vector3());
        inner.position.x += -c.x + (cfg.ox || 0);
        inner.position.z += -c.z + (cfg.oz || 0);
        inner.traverse((o) => {
          if (!o.isMesh) return;
          if (!o.geometry.attributes.normal) { try { o.geometry.computeVertexNormals(); } catch (_) {} }
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          mats.forEach((m) => {
            if (!m || !m.isMeshStandardMaterial) return;
            m.envMapIntensity = 0.5;
            m.roughness = Math.min(1, Math.max(0.7, m.roughness === undefined ? 0.9 : m.roughness));
            if (m.map) { m.emissive = new THREE.Color(0xffffff); m.emissiveMap = m.map; m.emissiveIntensity = cfg.em === undefined ? 0.34 : cfg.em; }
            m.needsUpdate = true;
          });
          o.castShadow = false;
          o.receiveShadow = true;
        });
        grp.add(inner);
        grp.visible = false;
        this.scene.add(grp);
        if (this._roomThemeLoads) delete this._roomThemeLoads[want];
        if (this.destroyed || this._roomThemeCurrent !== want) {
          // switched away while the GLB was still downloading → free it right away instead of caching stale rooms
          try { this.scene.remove(grp); disposeGroup(inner); } catch (_) {}
          return null;
        }
        this._roomThemeCache[want] = grp;
        this._showRoomGroup(want);
        return grp;
      })
      .catch((e) => {
        console.warn('[BLUFF CLUB] room theme load failed:', want, e && e.message ? e.message : e);
        if (this._roomThemeLoads) delete this._roomThemeLoads[want];
        this.roomThemeFallback = true;
        if (this._roomThemeCurrent === want) { this._roomThemeCurrent = 'basement'; this._showRoomGroup('basement'); }
        return null;
      });
  }

  _applyState() {
    if (!this.ready || !this.state) return;
    const st = this.state;
    // v2.7 #33356/#33585: shared scoreboard heal / damage pulses — detect HP deltas on every seat
    if (this.mode === 'multi' && st.hpBySeat) {
      if (!this._prevHpSeat) this._prevHpSeat = {};
      const nowMs = performance.now();
      for (const id of Object.keys(st.hpBySeat)) {
        const cur = Number(st.hpBySeat[id]) || 0;
        const prev = this._prevHpSeat[id];
        if (prev !== undefined && cur !== prev) {
          this._seatFxMap = this._seatFxMap || {};
          this._seatFxMap[id] = { kind: cur > prev ? 'heal' : 'hit', t0: nowMs };
          this._scoreSig = '';
        }
        this._prevHpSeat[id] = cur;
      }
    }
    if (Array.isArray(st.seats)) this.seats = st.seats;
    if (typeof st.mySeat === 'number') this.mySeat = st.mySeat;
    this._applyModeLayout();
    // v2.7.1 #34371: defensive — a solo / home scene must never show any multiplayer-only object
    // (overhead shared scoreboard, seat figures, direction markers…).
    if (this.mode !== 'multi') {
      if (this.scoreWrap) this.scoreWrap.visible = false;
      if (this.scoreLight) this.scoreLight.visible = false;
      if (this.seatFigures) this.seatFigures.forEach((f) => { if (f) f.visible = false; });
    }

    // item trays: player's own items (pickable) + opponent(s)
    // v2.4 #31034: fixed 8-slot indexing — each item keeps its own square until consumed (no left-shifting / overlap)
    const ownSig = JSON.stringify(st.slots || st.items || {}) + JSON.stringify(st.oppSlots || st.oppItems || {});
    const oppSig = JSON.stringify(st.slotsBySeat || st.itemsBySeat || {});
    const sig = ownSig + '|' + oppSig + '|' + JSON.stringify((st.seats || []).map((s) => s.id || s.name)) + '|' + (st.mySeat === undefined ? '' : st.mySeat);
    if (sig !== this.itemSig) {
      this.itemSig = sig;
      this._rebuildItemTrays(st);
    }
    this._updateShellBar(st.loading || null);
    this.crateTarget = st.crateActive ? 1 : 0;
    this.crateActiveNow = !!st.crateActive;
    if (this.dealerCuff) this.dealerCuff.visible = !!st.cuffed;
    // R3 blackout flicker timestamp (monitor cuts out → OFFLINE screen)
    const boNow = !!(st.blackout && (st.blackout.player || st.blackout.dealer));
    if (boNow && !this._boWas) this.blackoutAt = performance.now();
    this._boWas = boNow;
    // selection is invalidated whenever the table is no longer interactive (or the crate blocks items)
    if (this.selectedItemKey && (!st.interactive || this._crateBlocksItems())) this.setSelectedItem(null);
    this._updateRoundDisplays(st);
    // CRT display — don't let a state update overwrite the round-transition banner takeover
    if (!this.roundBanner || performance.now() > this.roundBanner.until) this._drawMonitor(st);
    if (this.mode === 'multi' && this.scoreWrap && this.scoreWrap.visible) this._drawScoreboard(st);
    // aim
    // state.aim: 'self' | 'dealer' | seat id.
    this.setAim(st.aim || null);
  }

  _makeSlotGroup(key, template, index, side, pos, fit = null) {
    const g = new THREE.Group();
    g.position.copy(pos);
    const prop = template ? template.clone(true) : new THREE.Group();
    prop.traverse((o) => {
      if (o.isMesh) {
        o.userData._temp = true;
        o.castShadow = false;
        o.receiveShadow = true;
        // v2.1 raycast precision: only the bounded cell hitbox below is ray-testable — prop geometry can
        // never steal taps from a neighbouring cell.
        o.raycast = () => {};
      }
    });
    // per-item scale so every prop fills ~70% of its 2×2 cell WITHOUT touching a neighbouring cell
    const slotScale = { magnifier: 1.45, drink: 1.55, cuffs: 1.5, saw: 1.15, charge: 1.5, invert: 1.3, phone: 1.45, steal: 1.1, remote: 1.3, pill: 1.35 };
    prop.scale.multiplyScalar(slotScale[key] || 1.4);
    prop.rotation.y = ((index * 37 + (side === 'player' ? 0 : 19)) % 41) * 0.02 - 0.4;
    g.add(prop);
    if (fit && fit.maxFoot) {
      // v2.2 #28275: round 4P table — fit & centre every 3D item strictly inside its own single cell
      this._fitPropInSlot(g, prop, fit.maxFoot, fit.maxHeight || 0.22);
    }
    const ring = new THREE.Mesh(this.itemRingGeo, this.itemRingMat.clone());
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.004;
    ring.scale.setScalar(fit && fit.ringScale ? fit.ringScale : 1.5);
    g.add(ring);
    // v2.1 raycast precision: a THIN, strictly cell-bounded plate centred in the grid cell — gap to every
    // neighbouring cell and no tall wall that could block an item behind it from the seated camera.
    const hitW = fit && fit.hitW ? fit.hitW : 0.46;
    const hitD = fit && fit.hitD ? fit.hitD : 0.30;
    const slotHit = new THREE.Mesh(
      new THREE.BoxGeometry(hitW, 0.07, hitD),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false })
    );
    slotHit.position.y = 0.055;
    slotHit.userData.itemKey = key;
    g.add(slotHit);
    g.userData.itemKey = key;
    g.userData.tipKey = key;
    g.userData.tipOwner = side;
    g.userData.tipInteractive = side === 'player';
    g.userData.baseScale = 1;
    g.userData.baseY = pos.y;
    g.userData.basePos = pos.clone();
    g.userData.ring = ring;
    g.userData.prop = prop;
    g.userData.slotHit = slotHit;
    // v2.8: small blinking LED on the multiplayer jammer (cuffs slot) & remote props (LED glow on use)
    if (this.mode === 'multi' && (key === 'cuffs' || key === 'remote')) {
      try {
        prop.updateMatrixWorld(true);
        const pb = new THREE.Box3().setFromObject(prop);
        const led = new THREE.Mesh(
          new THREE.SphereGeometry(key === 'remote' ? 0.011 : 0.013, 10, 8),
          new THREE.MeshBasicMaterial({ color: key === 'remote' ? 0x66ffd0 : 0xff3b4e, toneMapped: false, transparent: true, opacity: 1 })
        );
        led.position.set(0, Math.min(0.2, pb.max.y - pos.y + 0.015), 0);
        led.visible = false;
        g.add(led);
        g.userData.led = led;
        g.userData.ledT = 0;
      } catch (_) {}
    }
    prop.traverse((o) => {
      o.userData.itemKey = key;
    });
    return g;
  }

  // Measure a cloned prop in the slot-group's local space, scale it so its footprint / height fit the
  // cell, then re-centre it horizontally and rest it on the felt (min.y = 0).
  _fitPropInSlot(g, prop, maxFoot, maxHeight) {
    try {
      const saved = g.position.clone();
      g.position.set(0, 0, 0);
      g.updateMatrixWorld(true);
      prop.updateMatrixWorld(true);
      let b = new THREE.Box3().setFromObject(prop);
      let sz = b.getSize(new THREE.Vector3());
      const foot = Math.max(sz.x, sz.z, 0.0001);
      const k = Math.min(maxFoot / foot, maxHeight / Math.max(0.0001, sz.y));
      if (Number.isFinite(k) && k > 0) prop.scale.multiplyScalar(k);
      prop.updateMatrixWorld(true);
      b = new THREE.Box3().setFromObject(prop);
      const c = b.getCenter(new THREE.Vector3());
      prop.position.x -= c.x;
      prop.position.z -= c.z;
      prop.position.y -= b.min.y;
      prop.userData.fitScale = k;
      g.position.copy(saved);
      g.updateMatrixWorld(true);
      prop.updateMatrixWorld(true);
    } catch (_) {}
  }

  _clearTrayGroup(group) {
    if (!group) return;
    while (group.children.length) {
      const c = group.children[0];
      group.remove(c);
    }
  }

  _rebuildItemTrays(st) {
    // remove EVERY previous tray prop (both own pickables and opponent/dealer items!) so nothing stacks
    for (const g of this.pickables || []) {
      if (g && g.parent) g.parent.remove(g);
    }
    for (const g of this.trayGroups || []) {
      if (g && g.parent) g.parent.remove(g);
    }
    this.pickables = [];
    this.trayGroups = [];
    if (this.mode !== 'multi') this.inspectHoldUntil = performance.now() + 1800; // gentle tilt-down right after deal
    this.raycastTargets = [this.gunHit, this.dealerHitMesh, this.monitorHit, this.crateHit].filter(Boolean);
    this._setHoverTip(null);
    this.selectedItemKey = null;

    const isMulti = this.mode === 'multi' && Array.isArray(st.seats) && st.seats.length > 1;
    // v2.1 IMG_1074 layout: 2×2 trays, slots at the exact grid-cell centres that makeGridTexture draws.
    // v2.3: 8 slots per side = the four 2×2 recessed trays printed on br_table.glb (0.538×0.333 m cells)
    const SOLO_FIT = { hitW: 0.31, hitD: 0.37, ringScale: 0.98, maxFoot: 0.205, maxHeight: 0.175 };
    const gridPos = (player, i) => tableSlotPos(player, i);
    // v2.2 #28275: 3-4P round turntable — each cardinal seat owns an ENLARGED 2×4 tray (cell 0.32×0.26 m,
    // tray centre 0.98 m from centre, matching makeRoundFeltTexture). One 3D item fits strictly per cell.
    const ROUND_XS = [-0.48, -0.16, 0.16, 0.48];
    const ROUND_D0 = 0.85;
    const ROUND_DSTEP = 0.26;
    const ROUND_FIT = { maxFoot: 0.235, maxHeight: 0.215, hitW: 0.34, hitD: 0.27, ringScale: 1.15 };
    const ROUND_TH = { 0: 0, 1: Math.PI, 2: -Math.PI / 2, 3: Math.PI / 2 };
    const roundPos = (si, i) => {
      const xs = ROUND_XS[i % 4];
      const d = ROUND_D0 + Math.floor(i / 4) * ROUND_DSTEP;
      const th = ROUND_TH[si] || 0;
      const cs = Math.cos(th), sn = Math.sin(th);
      return new THREE.Vector3(xs * cs + d * sn, 0.02, -xs * sn + d * cs);
    };

    // v2.4 #31034: add items from a FIXED 8-slot array (slots[0..7], null = empty square). Legacy count objects are
    // expanded into consecutive slots only as a fallback.
    const expandSlots = (slotsArr, countsObj) => {
      if (Array.isArray(slotsArr) && slotsArr.length) {
        const out = new Array(8).fill(null);
        for (let i = 0; i < 8; i++) out[i] = slotsArr[i] || null;
        return out;
      }
      const out = new Array(8).fill(null);
      let s = 0;
      for (const key of ['magnifier', 'drink', 'cuffs', 'saw', 'charge', 'invert', 'phone', 'steal']) {
        const count = Math.min(4, Number(countsObj && countsObj[key]) || 0);
        for (let n = 0; n < count && s < 8; n++) out[s++] = key;
      }
      return out;
    };
    const addItems = (slotsArr, countsObj, placeFn, pickable, sideLabel, fitOpt = null) => {
      const arr = expandSlots(slotsArr, countsObj);
      for (let i = 0; i < 8; i++) {
        const key = arr[i];
        if (!key) continue;
        const tpl = this.templates[key] || null;
        const pos = placeFn(i);
        const g = this._makeSlotGroup(key, tpl, i, sideLabel, pos, fitOpt);
        g.userData.slotIndex = i;
        this.scene.add(g);
        this.raycastTargets.push(g);
        this.trayGroups.push(g);
        if (pickable) this.pickables.push(g);
      }
    };

    if (!isMulti) {
      addItems(st.slots, st.items || {}, (i) => gridPos(true, i), true, 'player', SOLO_FIT);
      addItems(st.oppSlots, st.oppItems || {}, (i) => gridPos(false, i), false, 'opp', SOLO_FIT);
    } else {
      // each seat has its own tray zone around the table (round layout for 3–4P)
      const seats = st.seats;
      const roundM = seats.length >= 3;
      for (let si = 0; si < seats.length; si++) {
        const sid = seats[si].id || seats[si].name || String(si);
        const inv = (st.itemsBySeat && st.itemsBySeat[sid]) || (si === this.mySeat ? st.items : null) || {};
        const slotsArr = (st.slotsBySeat && st.slotsBySeat[sid]) || (si === this.mySeat ? st.slots : null);
        const isMe = si === this.mySeat;
        let placeFn;
        if (roundM) {
          placeFn = (i) => roundPos(si, i);
        } else if (si === 0) placeFn = (i) => gridPos(true, i);
        else placeFn = (i) => gridPos(false, i);
        addItems(slotsArr, inv, placeFn, isMe, isMe ? 'player' : `seat${si}`, roundM ? ROUND_FIT : null);
      }
    }
  }

  // ---------- aim / firing / animation hooks ----------

  _seatWorldAnchors() {
    const roundM = this.mode === 'multi' && Array.isArray(this.seats) && this.seats.length >= 3;
    if (!roundM) {
      return [new THREE.Vector3(0, 0.1, 1.0), new THREE.Vector3(0, 0.1, -1.1), new THREE.Vector3(-1.2, 0.1, 0), new THREE.Vector3(1.2, 0.1, 0)];
    }
    return [new THREE.Vector3(0, 0.1, 1.5), new THREE.Vector3(0, 0.1, -1.5), new THREE.Vector3(-1.5, 0.1, 0), new THREE.Vector3(1.5, 0.1, 0)];
  }

  setAim(target) {
    this.aimTarget = target;
    if (!this.ready) return;
    let yaw = 0;
    let pitch = 0;
    const isMulti = this.mode === 'multi' && Array.isArray(this.seats) && this.seats.length > 1;
    if (target === 'self') {
      yaw = Math.PI;
      pitch = 0.58;
    } else if (isMulti && target && target !== 'dealer') {
      const idx = this.seats.findIndex((s) => (s.id || s.name) === target || String(s.id) === String(target));
      if (idx >= 0) {
        if (idx === this.mySeat) {
          yaw = Math.PI;
          pitch = 0.58;
        } else {
          const anchors = this._seatWorldAnchors();
          const a = anchors[Math.min(3, idx)];
          const gp = this.gunPivot.position;
          const dx = a.x - gp.x;
          const dz = a.z - gp.z;
          yaw = Math.atan2(-dx, -dz);
          pitch = Math.atan2(a.y - gp.y, Math.hypot(dx, dz)) * 0.85;
        }
      }
    } else {
      // dealer across table
      yaw = 0;
      pitch = 0.03;
    }
    this.gunTargetYaw = yaw;
    this.gunTargetPitch = pitch;
  }

  // v2.1 dramatic horizontal pump-rack ("찰칵!") slide for the first-person shotgun
  rackPump() {
    this.pumpT = 1;
  }

  // v2.1 selected item highlight (two-step activation preview)
  setSelectedItem(key) {
    const k = key || null;
    if (k && this.pickables) {
      for (const g of this.pickables) {
        if (g.userData.itemKey === k) { this.selectedItemKey = k; return; }
      }
      this.selectedItemKey = null;
      return;
    }
    this.selectedItemKey = null;
  }

  fire({ shell = 'L', target = 'dealer', sawed = false, pump = false, lethal = false } = {}) {
    try { this._fireLog = this._fireLog || []; this._fireLog.push({ t: Date.now(), shell, target }); if (this._fireLog.length > 20) this._fireLog.shift(); } catch (_) {} // v2.7 QA: wall-clock epoch
    if (!this.ready) return;
    if (this.reveal && this.reveal.active) this.cancelShellReveal();
    // eject the spent shell cleanly onto the mat (red for LIVE, slate-blue for BLANK)
    this._spawnEjectedShell(shell, sawed);
    if (shell !== 'L') {
      // v2.1 BLANK: NO muzzle blast / smoke / heavy recoil — only a tiny trigger twitch + a light pump click,
      // and the slate-blue empty shell drops onto the felt.
      this.dryTwitch = 1;
      if (pump) this.pumpT = 0.62;
      return;
    }
    // LIVE: warm-white muzzle flash sprite + billowing gunsmoke + heavy recoil
    this.recoil = 1;
    this._fpsShoot();
    this.flashT = sawed ? 0.14 : 0.1;
    this.flashDur = this.flashT;
    this.shake = sawed ? 0.065 : 0.038;
    this._spawnMuzzleVfx(shell, sawed);
    if (pump) this.pumpT = 1;
    if (target === 'dealer') {
      this.flinch = 1;
      this.flinchWho = 'dealer';
    } else if (this.mode === 'multi' && target) {
      this.flinch = 1;
      this.flinchWho = target;
    }
    // v2.1: live round on the solo Dealer → recoil, tumble/slump below the far table edge
    if (this.mode !== 'multi' && target === 'dealer') {
      this._setDealerMood('damaged'); // v2.3: SNAP-SWAP to the jaw-cracked angry head the instant the first live shell hits
      this.dealerSink(!!lethal);
    }
    try {
      this.onShake(sawed ? 'lg' : 'sm');
    } catch (_) {}
  }

  _spawnMuzzleVfx(shell, sawed) {
    // warm-white muzzle flash sprite sequence + billowing grey gunsmoke at the muzzle anchor
    this.muzzleFlashFrame = 0;
    if (this.muzzleFlash) {
      this.muzzleFlash.visible = true;
      this.muzzleFlash.material.opacity = 1;
      const sc = (sawed ? 0.78 : 0.62) + Math.random() * 0.12;
      this.muzzleFlash.scale.set(sc, sc, 1);
      this.muzzleFlash.material.rotation = Math.random() * 6.28;
    }
    if (this.muzzleBloom) {
      this.muzzleBloom.visible = true;
      this.muzzleBloom.material.opacity = 0.85;
      const bs = (sawed ? 1.1 : 0.85) + Math.random() * 0.2;
      this.muzzleBloom.scale.set(bs, bs, 1);
    }
    if (!this.muzzleAnchor || !this.smokePool || !this.smokePool.length) return;
    this.scene.updateMatrixWorld(true);
    const wp = new THREE.Vector3();
    this.muzzleAnchor.getWorldPosition(wp);
    const n = shell === 'L' ? (sawed ? 7 : 5) : 2;
    for (let i = 0; i < n; i++) {
      const sp = this.smokePool.find((x) => !x.visible);
      if (!sp) break;
      sp.visible = true;
      sp.material.opacity = 0;
      sp.material.rotation = Math.random() * 6.28;
      sp.material.color.setHex(shell === 'L' ? (i % 3 === 0 ? 0x9aa0a6 : 0xc4c8cc) : 0xb8bcc0);
      sp.position.copy(wp).add(new THREE.Vector3((Math.random() - 0.5) * 0.08, Math.random() * 0.05, (Math.random() - 0.5) * 0.08));
      const s0 = shell === 'L' ? 0.18 + Math.random() * 0.1 : 0.12;
      sp.scale.set(s0, s0, 1);
      this.smokeLive.push({
        sp,
        age: 0,
        life: shell === 'L' ? 1.05 + Math.random() * 0.5 : 0.55,
        vel: new THREE.Vector3((Math.random() - 0.5) * 0.38, 0.42 + Math.random() * 0.42, 0.28 + Math.random() * 0.5),
        grow: shell === 'L' ? 1.15 + Math.random() * 0.5 : 0.75,
        peak: shell === 'L' ? 0.44 + Math.random() * 0.16 : 0.22,
      });
    }
  }

  // Dealer acting combo: magnifier peek → saw barrel, or lift shotgun.
  dealerAct(key, target = 'player') {
    if (!this.dealer || this.mode === 'multi') return;
    if (key === 'shoot' || key === 'shotgun') {
      this.dealerRaise(target === 'self' || target === 'dealer' ? 'self' : 'player', 1.7);
    } else if (['magnifier', 'saw', 'drink', 'cuffs', 'charge', 'invert', 'phone', 'steal'].includes(key)) {
      // v2.5 #32041: 0.9~1.2 s deliberate item-use motion (never a 0.2 s flicker)
      const dur = key === 'saw' ? 1.2 : key === 'charge' ? 1.15 : 1.0;
      this.dealerPropAnim = { key, t: 0, dur };
    }
  }

  dealerRaise(target = 'player', dur = 1.6) {
    if (!this.dealerGun || this.mode === 'multi') return;
    this.dealerGunAnim = { mode: target === 'self' ? 'self' : target === 'pump' ? 'pump' : 'raise', t: 0, dur };
    if (this.dealerGun) this.dealerGun.visible = true;
  }

  // Horizontal chest-level pump/rack (찰칵!) with the dealer shotgun
  dealerPump(dur = 1.1) {
    if (!this.dealerGun || this.mode === 'multi') return;
    this.dealerGunAnim = { mode: 'pump', t: 0, dur };
    this.dealerGun.visible = true;
  }

  // v2.1: dealer hit → tumble backward and sink rapidly below the far table edge; rises back if HP > 0
  dealerSink(stayDown = false) {
    if (!this.dealer || this.mode === 'multi') return;
    const a = this.dealerAnim;
    if (a.mode === 'down' && stayDown) return;
    a.mode = 'down';
    a.stayDown = !!stayDown;
    a.t = 0;
    a.dur = 0.55; // fall + sink
    if (this.dealerGun) this.dealerGun.visible = false;
    this.dealerPropAnim = null;
  }

  dealerCalm() {
    // v2.3: new game → calm grinning head again (within a game the damaged face persists once hit)
    this._setDealerMood('calm');
    if (this.dealer && this.dealer.userData && this.dealer.userData.viba) {
      this.dealer.visible = true;
      this.dealerAnim.mode = 'idle'; this.dealerAnim.t = 0;
      this.dealer.userData.animY = 0; this.dealer.userData.animZ = 0; this.dealer.userData.animRotX = 0; this.dealer.userData.animRotZ = 0;
    }
  }

  dealerReset() {
    if (!this.dealer) return;
    const a = this.dealerAnim;
    a.mode = 'up';
    a.t = 0;
    a.dur = 0.9;
    a.stayDown = false;
    a.down = 0;
    if (this.dealerGun) this.dealerGun.visible = false;
    this.dealerGunAnim = { mode: 'idle', t: 0, dur: 0 };
    this.dealerPropAnim = null;
  }

  heal(who) {
    // v2.7 #33180: solo CRT camera zoom is driven by the caller BEFORE this bolt-charge beat (zoom → charge → return).
    // v2.7 #33356/#33585: multiplayer has NO left CRT monitor — never move the camera into empty space.
    // In multi the shared scoreboard seat slot + player HUD flash the HP gain instead (see _drawScoreboard / HUD).
    this.screenGlow = 1;
    this.healFx = { who: who === 'dealer' ? 'dealer' : 'player', t0: performance.now() };
    this._monSig = '';
    if (this.mode === 'multi') {
      // pulse the healed seat slot on the shared scoreboard (owner seat id passed via itemFx)
      const sid = this._healSeatId || (who && typeof who === 'string' ? who : null);
      if (sid) { this._seatFxMap = this._seatFxMap || {}; this._seatFxMap[sid] = { kind: 'heal', t0: performance.now() }; this._scoreSig = ''; }
      try { this._drawScoreboard(this.state || {}); } catch (_) {}
      return;
    }
    try { this._drawMonitor(this.state || {}); } catch (_) {}
  }

  pulseItem(key, owner = null) {
    // brief pop on the matching 3D prop(s) — v2.4: any seat's tray prop (owner 'player' | 'seatN' | null = mine)
    for (const g of this.trayGroups || this.pickables || []) {
      const ud = g.userData || {};
      if (ud.itemKey !== key) continue;
      if (owner && ud.tipOwner && ud.tipOwner !== owner) continue;
      ud.pulse = 1;
      if (ud.led) ud.ledT = 1; // v2.8: jammer / remote LED glow
    }
    // v3.0: local player's own use → full 1st-person Bézier motion (default ↔ equipped skin)
    if ((!owner || owner === 'player') && this.itemRig && this.mode !== 'home') {
      try {
        const k = (this.mode === 'multi' && key === 'cuffs') ? 'cuffs' : key;
        if (itemMotionSpec(k === 'cuffs' && this.mode === 'multi' ? 'jammer' : k)) this.playItemUse(k);
      } catch (_) {}
    }
  }

  // v2.4 #30208: per-item 3D beat for multiplayer item use (cuffs / saw / drink / medkit / inverter / phone / steal chip)
  itemFx(kind, owner = null, targetSeat = null) {
    this.pulseItem(kind, owner);
    if (kind === 'charge') { this.screenGlow = 1; this._healSeatId = owner; this.heal(owner); this._healSeatId = null; }
    else if (kind === 'invert') { this.screenGlow = 0.8; this.shake = Math.max(this.shake || 0, 0.018); }
    else if (kind === 'saw') { this.shake = Math.max(this.shake || 0, 0.02); }
    else if (kind === 'cuffs') { this.shake = Math.max(this.shake || 0, 0.012); this.screenGlow = Math.max(this.screenGlow || 0, 0.35); if (targetSeat) { this.flinch = 0.7; this.flinchWho = targetSeat; } }
    else if (kind === 'remote') { this.shake = Math.max(this.shake || 0, 0.016); this.screenGlow = Math.max(this.screenGlow || 0, 0.5); }
    else if (kind === 'pill') { this.shake = Math.max(this.shake || 0, 0.02); }
    else if (kind === 'phone') { this.shake = Math.max(this.shake || 0, 0.008); }
    else if (kind === 'steal') { this.shake = Math.max(this.shake || 0, 0.01); }
  }

  startCrate() {
    // v3.2.1 (#37099): the moment the crate starts rising, table item interaction is off until it has gone
    this._setHoverTip(null);
    // v3.2 #36579/#36590/#36601: v3.0 elevator crate — the supply box rises straight out of the SUPPLY · YOU pit
    // (lift R). The table itself stays dead still (no slabPulse). Lid stays sealed until the tap.
    if (!this.lifts) this._buildLifts();
    this.elevatorBeat();
    const R = this.lifts && this.lifts.R;
    this.crateTarget = 1;
    this.cratePhase = 'incoming';
    this.cratePhaseT0 = performance.now();
    this.crateT = 0;
    this._crateLidE = 0;
    this._crateOpenFired = false;
    this._crateWaiters = [];
    // v3.5 (#38908): the DEALER-side supply crate (lift L · same shared soviet_ammo_crate.glb — 0 extra bytes) also
    // rises for the round item grant and opens itself automatically (−108° rear-hinge lid, no click needed).
    this._dealerCrateLidE = 0;
    this._dealerCrateT0 = null;
    if (R) {
      R.t = 0;
      R.lift.position.y = R.down;
      if (R.isAmmo) this._poseAmmoCrate(R, 0); // v3.2.2: authored lid + latches back to their closed pose
      else if (R.lid) R.lid.rotation.x = 0;
      R.grp.visible = true;
    }
    // v3.5 (#38908): dealer crate starts from the pit too — same elevator beat as the player's crate
    const L = this.lifts && this.lifts.L;
    if (L && L.isAmmo) {
      L.t = 0;
      L.lift.position.y = L.down;
      this._poseAmmoCrate(L, 0);
      L.grp.visible = true;
    }
    // dealer-side lift no longer waits for the shell reveal only — it rides along with the supply crate now
  }
  // resolves true once the crate has stopped at the table centre (ready to be tapped), false if cancelled
  waitCrateArrive() {
    if (this.cratePhase === 'waiting' || this.cratePhase === 'opened') return Promise.resolve(true);
    if (this.cratePhase !== 'incoming') return Promise.resolve(false);
    return new Promise((resolve) => { this._crateWaiters.push({ kind: 'arrive', resolve }); });
  }
  // resolves true when the crate has been opened (tap or external openCrate)
  waitCrateOpen() {
    if (this.cratePhase === 'opened' || this.cratePhase === 'leaving' || this.cratePhase === 'hidden') return Promise.resolve(true);
    return new Promise((resolve) => { this._crateWaiters.push({ kind: 'open', resolve }); });
  }
  _resolveCrateWaiters(kind) {
    const list = this._crateWaiters || [];
    const rest = [];
    for (const w of list) {
      if (w.kind === kind) { try { w.resolve(true); } catch (_) {} }
      else rest.push(w);
    }
    this._crateWaiters = rest;
  }
  // tap / external open — only while the crate is parked and waiting at the table centre
  openCrate() {
    if (this.cratePhase !== 'waiting') return false;
    this._setHoverTip(null); // v3.2.1 (#37099): lid opening + dealing → items stay blocked
    this.cratePhase = 'opened';
    this.cratePhaseT0 = performance.now();
    this._crateOpenFired = true; // resolves waitCrateOpen immediately (subtitle fades out on the exact tap)
    this._resolveCrateWaiters('arrive');
    this._resolveCrateWaiters('open');
    return true;
  }
  clickCrate() { return this.openCrate(); }
  endCrate() {
    this.crateTarget = 0;
    if (this.cratePhase === 'hidden') return;
    this.cratePhase = 'leaving';
    this.cratePhaseT0 = performance.now();
    this._resolveCrateWaiters('arrive');
    this._resolveCrateWaiters('open');
  }

  // v3.2 #36579/#36601: frame update for the v3.0 elevator crate (lift R rises from the pit → parks sealed → tap
  // opens the lid → retreats down into the pit). Phase mirrors lift R progress (driven in the main lift block).
  _updateCrate() {
    const R = this.lifts && this.lifts.R;
    const L = this.lifts && this.lifts.L;
    const now = performance.now();
    const ph = this.cratePhase;
    // v3.5 (#38908): dealer crate auto-open — 640 ms latch-then-lid swing (−108°) that starts on its own once the
    // elevators have arrived; independent of the player's 보급 상자 자동 열기 toggle (no tap wait ever).
    const dealerOpenT = this._dealerCrateT0 === null || this._dealerCrateT0 === undefined ? 0 : Math.max(0, Math.min(1, (now - this._dealerCrateT0) / 640));
    if (ph === 'incoming') {
      const rt = R ? R.t : 1;
      this.crateT = rt;
      this._dealerCrateLidE = 0;
      if (rt >= 0.995) {
        this.cratePhase = 'waiting';
        this.cratePhaseT0 = now;
        this._crateLidE = 0;
        this._dealerCrateT0 = now + 80; // soft beat after arrival → dealer lid unclasps & swings back
        this._resolveCrateWaiters('arrive');
      }
    } else if (ph === 'waiting') {
      this._crateLidE = 0;
      this._dealerCrateLidE = dealerOpenT;
    } else if (ph === 'opened') {
      // v3.2.4 (#37321): 640 ms slow-open — latches first, then the rear-hinge lid (see _poseAmmoCrate)
      const t = Math.min(1, (now - this.cratePhaseT0) / 640);
      this._crateLidE = t;
      this._dealerCrateLidE = dealerOpenT;
      if (t >= 1 && !this._crateOpenFired) {
        this._crateOpenFired = true;
        this._resolveCrateWaiters('open');
      }
    } else if (ph === 'leaving') {
      this._crateLidE = Math.max(0, (this._crateLidE || 0) - 0.06);
      this._dealerCrateLidE = Math.max(0, (this._dealerCrateLidE || 0) - 0.06);
      if (!R || R.t <= 0.004) {
        this.cratePhase = 'hidden';
        this._crateLidE = 0;
        this._dealerCrateLidE = 0;
        this._dealerCrateT0 = null;
        if (R) {
          if (R.isAmmo) this._poseAmmoCrate(R, 0);
          else if (R.lid) R.lid.rotation.x = 0;
          R.grp.visible = !R.hiddenAtRest;
        }
        if (L && L.isAmmo) this._poseAmmoCrate(L, 0);
      }
    }
  }

  // v2.8 #34303: slot-aware crate deal — every item flies straight from the supply crate to its ACTUAL assigned
  // world slot (YOU L 0–3 left · YOU R 4–7 right). The old key-only match picked the first tray group with the
  // same key (e.g. a left-side twin) so a right-side item flew left and then snapped right on rebuild.
  dealFromCrate(who, key, slot = null) {
    this.pendingDeals = this.pendingDeals || [];
    this.pendingDeals.push({ who, key, slot: (slot === null || slot === undefined) ? null : Number(slot) });
    this._applyPendingDeals();
  }

  _applyPendingDeals() {
    if (!this.pendingDeals || !this.pendingDeals.length) return;
    const remaining = [];
    for (const d of this.pendingDeals) {
      let target = null;
      let fallback = null;
      for (const g of this.raycastTargets) {
        const ud = g.userData || {};
        if (!ud.itemKey || ud.dealT > 0) continue;
        let ownerMatch;
        if (d.who === 'player') ownerMatch = ud.tipOwner === 'player';
        else if (d.who === 'dealer' || d.who === 'opp') ownerMatch = ud.tipOwner !== 'player' && ud.tipOwner !== 'crate' && ud.tipOwner !== 'gun' && ud.tipOwner !== 'dealer' && ud.tipOwner !== 'crt';
        else ownerMatch = ud.tipOwner === d.who; // multi seatN
        if (ud.itemKey !== d.key || !ownerMatch) continue;
        if (d.slot !== null && Number(ud.slotIndex) === d.slot) { target = g; break; }
        if (!fallback) fallback = g;
      }
      if (!target && d.slot !== null && fallback && fallback.userData && Number(fallback.userData.slotIndex) === d.slot) target = fallback;
      if (!target && d.slot === null) target = fallback;
      if (target) {
        target.userData.dealT = 1;
        // v2.9.1 #35149: a batch of deals (multi reload sends every new slot at once) leaves the crate one-by-one —
        // each item starts ~95 ms after the previous so every landing has its own beat & landing SFX
        const nowMs = (typeof performance !== 'undefined' ? performance.now() : Date.now());
        this._dealNextAt = Math.max(this._dealNextAt || 0, nowMs) + (this._dealCount ? 95 : 0);
        this._dealCount = (this._dealCount || 0) + 1;
        target.userData.dealDelay = Math.max(0, (this._dealNextAt - nowMs) / 1000);
        // v2.2 #28478 / v2.3: items pop out of the SUPPLY elevator pit (right = YOU · left = DEALER)
        target.userData.dealFrom = new THREE.Vector3((TB.pocket.x0 + TB.pocket.x1) / 2, 0.30, d.who === 'player' ? TB.pocket.nearZ : TB.pocket.farZ);
      } else {
        remaining.push(d);
      }
    }
    this.pendingDeals = remaining;
    if (!remaining.length) { this._dealCount = 0; this._dealNextAt = 0; }
  }

  // v2.1 upright-standing shell helper (sits on the mat at y≈0.005, 0.12 m tall)
  // v2.4 #30935/#30957: flat shell helper — lies 100% FLAT on the table, long axis straight along Z,
  // geometry RE-CENTRED on its own bbox (red & blue were offset differently before → red hung +Z, blue −Z),
  // bottom flush at y=0 in local space so every shell can share the exact same resting Y / Z in the rack.
  // v3.2.1 (#37067): true long-axis of a shell clone (vertex PCA) — shell.glb bakes its blue copies diagonally, so the
  // old bbox guess left blank shells skewed inside their slot. Returns a unit Vector3 (or null).
  _shellLongAxis(obj) {
    try {
      const pts = [];
      const v = new THREE.Vector3();
      obj.updateMatrixWorld(true);
      obj.traverse((o) => {
        if (!o.isMesh || !o.geometry || !o.geometry.attributes || !o.geometry.attributes.position) return;
        const pa = o.geometry.attributes.position;
        const step = Math.max(1, Math.floor(pa.count / 260));
        for (let i = 0; i < pa.count; i += step) {
          v.fromBufferAttribute(pa, i).applyMatrix4(o.matrixWorld);
          pts.push([v.x, v.y, v.z]);
        }
      });
      if (pts.length < 8) return null;
      let mx = 0, my = 0, mz = 0;
      for (const p of pts) { mx += p[0]; my += p[1]; mz += p[2]; }
      mx /= pts.length; my /= pts.length; mz /= pts.length;
      let xx = 0, xy = 0, xz = 0, yy = 0, yz = 0, zz = 0;
      for (const p of pts) {
        const x = p[0] - mx, y = p[1] - my, z = p[2] - mz;
        xx += x * x; xy += x * y; xz += x * z; yy += y * y; yz += y * z; zz += z * z;
      }
      let ax = 0, ay = 1, az = 0;
      for (let it = 0; it < 28; it++) {
        const nx = xx * ax + xy * ay + xz * az;
        const ny = xy * ax + yy * ay + yz * az;
        const nz = xz * ax + yz * ay + zz * az;
        const len = Math.hypot(nx, ny, nz) || 1;
        ax = nx / len; ay = ny / len; az = nz / len;
      }
      const ax2 = Math.abs(ax), ay2 = Math.abs(ay), az2 = Math.abs(az);
      // deterministic sign: keep the dominant component positive (same facing as the old bbox rotation for red shells)
      if ((ax2 >= ay2 && ax2 >= az2 && ax < 0) || (ay2 > ax2 && ay2 >= az2 && ay < 0) || (az2 > ax2 && az2 > ay2 && az < 0)) { ax = -ax; ay = -ay; az = -az; }
      return new THREE.Vector3(ax, ay, az);
    } catch (_) {
      return null;
    }
  }

  _makeFlatShell(type, target = 0.12) {
    const tpl = type === 'L' ? this.shellRed : this.shellBlue;
    if (!tpl) return null;
    const inner = normalizeShellClone(tpl.clone(true), target);
    inner.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(inner);
    const sz = b.getSize(new THREE.Vector3());
    // v3.2.1 (#37067): align the REAL long axis (vertex PCA) exactly with world +Z — blank shells no longer tilt/skew
    const axis = this._shellLongAxis(inner);
    if (axis) {
      inner.quaternion.premultiply(new THREE.Quaternion().setFromUnitVectors(axis, new THREE.Vector3(0, 0, 1)));
      inner.updateMatrixWorld(true);
    } else {
      if (sz.x >= sz.y && sz.x >= sz.z) inner.rotation.y = Math.PI / 2; // X-long → Z-long
      else if (sz.y >= sz.x && sz.y >= sz.z) inner.rotation.x = Math.PI / 2; // Y-long → Z-long
    }
    inner.traverse((o) => { if (o.isMesh) o.castShadow = false; });
    inner.updateMatrixWorld(true);
    // v3.2 #36244 (IMG_1165): the old re-centering wrote offsets into the OUTER object's position, which the reveal
    // then overwrote with slot coordinates → every red/blue shell hung off-centre (red +Z / blue −Z, up over the rim).
    // Now the rotation + re-centering is baked into an INNER wrapper whose local origin is the true Box3 centre
    // (centre x/z = 0, bottom y = 0). The returned outer wrapper sits exactly at the slot's 3D world centre.
    const b2 = new THREE.Box3().setFromObject(inner);
    const c2 = b2.getCenter(new THREE.Vector3());
    inner.position.x -= c2.x;
    inner.position.z -= c2.z;
    inner.position.y -= b2.min.y;
    inner.updateMatrixWorld(true);
    const wrap = new THREE.Group();
    wrap.add(inner);
    wrap.updateMatrixWorld(true);
    const b3 = new THREE.Box3().setFromObject(wrap);
    const half = Math.max(0.002, (b3.max.y - b3.min.y) / 2);
    wrap.userData.flatHalfH = half;
    wrap.userData.flatRestY = 0.0052; // local bottom (y=0) rests on the felt/grid surface (grid overlay y = 0.0048)
    wrap.userData.flatSize = b3.getSize(new THREE.Vector3());
    wrap.userData.flatCenter = b3.getCenter(new THREE.Vector3());
    return wrap;
  }

  _makeStandingShell(type, target = 0.12) {
    const tpl = type === 'L' ? this.shellRed : this.shellBlue;
    if (!tpl) return null;
    const s = normalizeShellClone(tpl.clone(true), target);
    s.updateMatrixWorld(true);
    const axis = this._shellLongAxis(s);
    if (axis) {
      s.quaternion.premultiply(new THREE.Quaternion().setFromUnitVectors(axis, new THREE.Vector3(0, 1, 0))); // long axis → straight up
      s.updateMatrixWorld(true);
    } else {
      const b = new THREE.Box3().setFromObject(s);
      const sz = b.getSize(new THREE.Vector3());
      if (sz.x >= sz.y && sz.x >= sz.z) s.rotation.z = Math.PI / 2;
      else if (sz.z >= sz.y && sz.z >= sz.x) s.rotation.x = Math.PI / 2;
    }
    s.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    return s;
  }

  // v2.1 SHELL REVEAL: line up LIVE/BLANK shells in the 8 painted slots → sit flat while "실탄 N발 · 공탄 M발" reads
  // v2.4 #30935/#30957: EVERY revealed shell sits at the EXACT same z centre (TB.rack.z) and same y rest height,
  // evenly spaced in slots 1..N, scaled to fit INSIDE each white slot rectangle (0.044 × 0.060 m), straight (no tilt).
  // The old hinged lid that swung up as a dark bar behind the rack is kept FLAT (never raised).
  playShellReveal({ live = 0, blank = 0, onLoad = null, onRack = null, onDone = null, onLidClose = null } = {}) {
    this._revealPlays = (this._revealPlays || 0) + 1; // v2.8 QA: reveal play counter (solo + multi)
    this.cancelShellReveal();
    const types = [...Array(live).fill('L'), ...Array(blank).fill('B')].slice(0, 8);
    const shells = [];
    const n = types.length;
    if (this.rackRig) this.rackRig.target = (this.roundTable && this.roundTable.visible) ? 0 : 1; // round table: no square rack
    const rackZ = TB.rack.z;
    // v2.4 (IMG_1125): 3-4P round table — the reload reveal lays the big red/blue shells in a clean row on the
    // round felt right in front of the player (the square-table rack coords are hidden there).
    const roundMulti = !!(this.roundTable && this.roundTable.visible);
    // fit inside the painted white slot (0.044 wide × 0.060 deep): 0.050 long shell leaves a clean margin front & back
    const SLOT_SHELL = roundMulti ? 0.095 : 0.050;
    const made = types.map((t, i) => this._makeFlatShell(t, SLOT_SHELL));
    // v3.2 #36244: EVERY shell (red LIVE or blue BLANK) shares the SAME Box3 centre Y and Z inside its slot —
    // bottoms rest on the felt (0.0052) and the vertical centre is aligned to the tallest shell's half-height.
    const maxHalf = made.reduce((m, sh) => Math.max(m, (sh && sh.userData.flatHalfH) || 0), 0.007);
    const rackCenterY = 0.0052 + maxHalf;
    const rackY = roundMulti ? 0.044 : rackCenterY;
    for (let i = 0; i < n; i++) {
      const s = made[i];
      if (!s) continue;
      const x = roundMulti ? (i - (n - 1) / 2) * 0.125 : TB.rack.x0 + i * TB.rack.dx;
      const z = roundMulti ? 0.68 - Math.abs(i - (n - 1) / 2) * 0.03 : rackZ;
      const py = roundMulti ? rackY : (rackCenterY - ((s.userData.flatHalfH) || 0));
      s.position.set(x, py, z);
      s.userData._rCenterY = py + ((s.userData.flatHalfH) || 0);
      s.rotation.set(s.rotation.x, s.rotation.y + (roundMulti ? Math.PI / 2 : 0), 0); // strictly straight & parallel
      s.userData._rBase = new THREE.Vector3(x, py, z);
      s.userData._rType = types[i];
      s.userData._rIdx = i;
      s.userData._rScale0 = s.scale.clone(); // real normalised shell scale
      s.scale.multiplyScalar(0.01); // pops in
      this.scene.add(s);
      shells.push(s);
    }
    const paceMs = (ms) => {
      try {
        const k = globalThis.__BLUFF_PACE__ || 'normal';
        const f = { slow: 1.55, normal: 1, fast: 0.65 }[k] || 1;
        const q = globalThis.__BLUFF_QA__;
        const qs = q && typeof q.speed === 'number' ? Math.max(0.01, q.speed) : 1;
        return Math.max(12, Math.round(ms * f * qs));
      } catch (_) {
        return ms;
      }
    };
    const hold = paceMs(2300);
    const gapMs = paceMs(90);
    const closeMs = paceMs(430);
    const tailMs = paceMs(360);
    this.reveal = {
      active: true,
      live, blank,
      shells, n,
      t0: performance.now(),
      hold, gapMs, closeMs, tailMs,
      loaded: 0,
      racked: false,
      lidClosed: false,
      ended: false,
      onLoad, onRack, onDone, onLidClose,
    };
    return this.reveal;
  }

  cancelShellReveal(finished = false) {
    const r = this.reveal;
    if (!r) return;
    this.reveal = null;
    if (this.rackRig) this.rackRig.target = 0; // lid returns flush flat
    for (const s of r.shells || []) {
      if (s && s.parent) s.parent.remove(s);
    }
    if (!finished && typeof r.onDone === 'function') {
      try { r.onDone(false); } catch (_) {}
    }
  }

  getRevealInfo() {
    const r = this.reveal;
    if (!r) return null;
    return { active: !!r.active, live: r.live, blank: r.blank, loaded: r.loaded, n: r.n, racked: !!r.racked };
  }

  _updateReveal(now) {
    const r = this.reveal;
    if (!r || !r.active) return;
    if (r._paused) return;
    const el = now - r.t0;
    // step 1: pop-in of the shells inside their slots (LIVE first, then BLANK) — 100% flat & parallel:
    // same y, same z, straight rotation (no bob / no tilt) so every shell stays inside its white slot rectangle.
    for (let i = 0; i < r.n; i++) {
      const s = r.shells[i];
      if (!s || s.userData._rGone) continue;
      const baseScale = s.userData._rScale0 || s.scale.clone();
      const appearAt = i * (r.gapMs * 0.5);
      const ap = Math.max(0, Math.min(1, (el - appearAt) / 140));
      const e = 1 - Math.pow(1 - ap, 3);
      s.scale.copy(baseScale).multiplyScalar(Math.max(0.001, e));
      s.position.set(s.userData._rBase.x, s.userData._rBase.y, s.userData._rBase.z);
    }
    // step 3: lid flips DOWN into the pit along its long rear edge — shells vanish inside
    if (el >= r.hold) {
      if (!r.lidClosing) {
        r.lidClosing = true;
        if (this.rackRig) this.rackRig.target = 0;
        if (typeof r.onLidClose === 'function') { try { r.onLidClose(); } catch (_) {} }
      }
      const c = Math.min(1, (el - r.hold) / r.closeMs);
      const hideFrom = 0.34; // as the lid crosses the rack, the shells are swallowed + load clicks run
      for (let i = 0; i < r.n; i++) {
        const s = r.shells[i];
        if (!s || s.userData._rGone) continue;
        const th = hideFrom + i * 0.055;
        if (c >= th) {
          s.userData._rGone = true;
          s.visible = false;
          r.loaded += 1;
          if (typeof r.onLoad === 'function') { try { r.onLoad(i, s.userData._rType); } catch (_) {} }
        }
      }
    }
    if (!r.racked && el >= r.hold + r.closeMs + 40) {
      r.racked = true;
      r.lidClosed = true;
      this.pumpT = 1;
      if (typeof r.onRack === 'function') { try { r.onRack(); } catch (_) {} }
    }
    if (r.racked && el >= r.hold + r.closeMs + 40 + r.tailMs) {
      const done = r.onDone;
      this.cancelShellReveal(true);
      if (typeof done === 'function') { try { done(true); } catch (_) {} }
    }
  }

  _updateShellBar(loading) {
    const live = loading ? Number(loading.live) || 0 : 0;
    const blank = loading ? Number(loading.blank) || 0 : 0;
    const sig = loading ? `${live},${blank}` : '';
    if (sig === this.shellBarSig) return;
    this.shellBarSig = sig;
    if (loading) this.clearSpentShells(); // fresh magazine reload clears spent shells from the mat
    if (this.shellBarItems) {
      for (const s of this.shellBarItems) {
        if (s && s.parent) s.parent.remove(s);
      }
    }
    this.shellBarItems = [];
    if (!loading || !this.shellRed || !this.shellBlue) return;
    const arr = [...Array(live).fill('L'), ...Array(blank).fill('B')].slice(0, 8);
    arr.forEach((t, i) => {
      const s = this._makeStandingShell(t, 0.12);
      if (!s) return;
      // v2.3 SHELL RACK strip: 8 upright shells standing in br_table's printed rack slots along the centre divider
      s.position.set(TB.rack.x0 + i * TB.rack.dx, 0.062, TB.rack.z);
      this.scene.add(s);
      this.shellBarItems.push(s);
    });
  }

  // v2.1 multi: projected screen anchors for floating seat nickname labels above each opponent mask
  getMultiSeatAnchors() {
    const out = [];
    if (!this.camera) return out;
    const roundM = Array.isArray(this.seats) && this.seats.length >= 3;
    const anchors = roundM
      ? [new THREE.Vector3(0, 1.05, -2.3), new THREE.Vector3(-2.3, 1.05, 0), new THREE.Vector3(2.3, 1.05, 0)]
      : [new THREE.Vector3(0, 1.05, -2.3), new THREE.Vector3(-2.3, 1.05, 0), new THREE.Vector3(2.3, 1.05, 0)];
    const rect = this.container.getBoundingClientRect();
    for (let i = 1; i < Math.min(4, (this.seats || []).length); i++) {
      const a = anchors[Math.min(2, i - 1)];
      const p = a.clone().project(this.camera);
      out.push({
        seat: i,
        id: this.seats[i].id,
        x: rect.left + (p.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-p.y * 0.5 + 0.5) * rect.height,
        visible: p.z < 1,
      });
    }
    return out;
  }

  // Round-transition CRT takeover: iconic phosphor round row + progress circles.
  showRoundBanner(text, hpCount = 4, dur = 2300) {
    const now = performance.now();
    const t = String(text || 'ROUND');
    const roundNo = /III|3/.test(t) ? 3 : /II|2/.test(t) ? 2 : /I|1/.test(t) ? 1 : null;
    this.roundBanner = { text: t, roundNo, hpCount: Math.max(1, hpCount | 0), start: now + 260, step: 175, until: now + dur };
    if (this.ready) this._drawMonitor(this.state || {});
  }

  // v2.2 #28352 (m_01): magnifier peek — brief close-up of the real shell.glb (red LIVE / blue BLANK)
  // floating beside the chamber (no bulky modal).
  peekShell(kind = 'L') {
    try {
      const key = kind === 'B' ? 'B' : 'L';
      const slot = key === 'L' ? '_peekMeshL' : '_peekMeshB';
      if (!this[slot]) {
        const tpl = key === 'L' ? this.shellRed : this.shellBlue;
        if (!tpl) return;
        const grp = new THREE.Group();
        const m = normalizeShellClone(tpl.clone(true), 0.34);
        m.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.raycast = () => {}; } });
        grp.add(m);
        grp.visible = false;
        this.scene.add(grp);
        this[slot] = grp;
      }
      this.peekAnim = { t: 0, dur: 1.05, kind: key };
    } catch (_) {}
  }

  // Cinematic camera beat toward the CRT monitor (+ black subtitle bar handled by the view).
  focusMonitor(dur = 1.35) {
    this.monitorFocus = dur;
  }

  // Diegetic target selection: lift the shotgun diagonally across the foreground.
  setAimSelect(on) {
    this.aimSelect = !!on;
  }

  projectToScreen(v3) {
    if (!this.camera) return { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    const p = v3.clone().project(this.camera);
    const rect = this.container.getBoundingClientRect();
    return {
      x: rect.left + (p.x * 0.5 + 0.5) * rect.width,
      y: rect.top + (-p.y * 0.5 + 0.5) * rect.height,
    };
  }

  getAimLabels() {
    const out = [];
    const vw = window.innerWidth || 1024, vh = window.innerHeight || 768;
    const fit = (p, top = 116) => ({ x: Math.max(72, Math.min(vw - 72, p.x)), y: Math.max(top, Math.min(vh - 150, p.y)) });
    if (this.mode === 'multi' && Array.isArray(this.seats) && this.seats.length > 1) {
      const roundM = this.seats.length >= 3;
      const anchors = roundM
        ? [new THREE.Vector3(0, 0.22, 0.7), new THREE.Vector3(0, 0.86, -2.15), new THREE.Vector3(-2.0, 0.86, 0), new THREE.Vector3(2.0, 0.86, 0)]
        : [new THREE.Vector3(0, 0.22, 0.7), new THREE.Vector3(0, 1.16, -2.15), new THREE.Vector3(-2.0, 1.1, 0), new THREE.Vector3(2.0, 1.1, 0)];
      for (let i = 0; i < this.seats.length; i++) {
        if (this.seats[i].alive === false) continue;
        const p = fit(this.projectToScreen(anchors[Math.min(3, i)]));
        out.push({ id: i === this.mySeat ? 'self' : this.seats[i].id, label: i === this.mySeat ? 'YOU' : this.seats[i].name, sub: i === this.mySeat ? '나' : '', x: p.x, y: p.y });
      }
      return out;
    }
    // solo: DEALER label sits LOW at the far table edge on the right (keeping the grinning mask fully visible);
    // YOU sits bottom-centre near side.
    // v2.2 #28596: DEALER sits lower-right over the far table edge (never covering the grinning mask) and
    // YOU sits bottom-centre — fixed, crisp, readable like the reference frame.
    // v2.3 #29534 (IMG_1115): DEALER upper-center on the dealer's side of the table · YOU lower-center clear of the gun
    out.push({ id: 'dealer', label: 'DEALER', sub: '딜러', x: Math.round(vw * 0.5), y: Math.round(vh * 0.335) });
    out.push({ id: 'self', label: 'YOU', sub: '나', x: Math.round(vw * 0.5), y: Math.round(vh * 0.82) });
    return out;
  }

  // v2.2 #28513/#28519: rigged FPS arms (Cransh, CC BY 4.0) — real gloved hands hold / shoot / reload
  // the Remington 870 via AnimationMixer. Shown in 1st-person express/aim/shot beats; while shown the
  // tabletop gun MUST stay hidden (strictly ONE shotgun visible at any moment).
  _buildFpsRig() {
    try {
      const gltf = this._fpsGltf;
      if (!gltf || !gltf.scene) return;
      const root = gltf.scene;
      root.updateMatrixWorld(true);
      let box = new THREE.Box3().setFromObject(root);
      const size = box.getSize(new THREE.Vector3());
      const maxDim = Math.max(size.x, size.y, size.z) || 1;
      const k = 1.0 / maxDim; // normalize longest dim to 1.0 m in rig space
      const holder = new THREE.Group();
      const inner = new THREE.Group();
      inner.add(root);
      inner.scale.setScalar(k);
      const c = box.getCenter(new THREE.Vector3());
      inner.position.set(-c.x * k, -c.y * k, -c.z * k);
      holder.add(inner);
      prepareReadableMaterials(root, { env: 0.6, rough: 0.56, metal: 0.1 });
      prepMeshMaterial(root, { cast: false, receive: false, env: 0.65 });
      root.traverse((o) => { if (o.isMesh) o.raycast = () => {}; });
      // camera-space container: camera looks down -Z, so +X right / +Y up
      const rig = new THREE.Group();
      rig.add(holder);
      rig.visible = false;
      this.fpsHolder = holder;
      this.fpsRig = rig;
      this.scene.add(this.camera);
      this.camera.add(rig);
      this.fpsMixer = new THREE.AnimationMixer(root);
      this.fpsClips = {};
      for (const clip of gltf.animations || []) {
        const nm = clip.name || '';
        const key = /Idle/i.test(nm) ? 'idle' : /Shot/i.test(nm) ? 'shot' : /Reload/i.test(nm) ? 'reload' : /Walk/i.test(nm) ? 'walk' : null;
        if (!key) continue;
        const act = this.fpsMixer.clipAction(clip);
        this.fpsClips[key] = act;
        if (key === 'idle') { act.play(); this.fpsAction = 'idle'; this.fpsCur = act; }
      }
      this.fpsShowT = 0;
      this.fpsClips.sizes = {};
      for (const clip of gltf.animations || []) this.fpsClips.sizes[clip.name] = clip.duration;
    } catch (e) {
      console.warn('[BLUFF CLUB] fps rig failed:', e && e.message ? e.message : e);
      this.fpsRig = null;
    }
  }

  _fpsPlay(key, once = false) {
    if (!this.fpsClips || !this.fpsMixer) return;
    const a = this.fpsClips[key];
    if (!a) return;
    if (this.fpsCur === a && once) { /* restart */ }
    try {
      if (once) { a.reset(); a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
      else { a.setLoop(THREE.LoopRepeat, Infinity); a.clampWhenFinished = false; }
      if (this.fpsCur && this.fpsCur !== a) this.fpsCur.fadeOut(0.1);
      a.reset().fadeIn(0.06).play();
      this.fpsCur = a;
      this.fpsAction = key;
      this.fpsActionT = 0;
    } catch (_) {}
  }

  _fpsShoot() {
    if (!this.fpsRig) return;
    this.fpsShowT = Math.max(this.fpsShowT || 0, 0.9);
    this._fpsPlay('shot', true);
  }

  _spawnEjectedShell(shell, sawed) {
    if (!this.shellRed || !this.shellBlue) return;
    const tpl = shell === 'L' ? this.shellRed : this.shellBlue;
    // v2.0.1: normalize via bounding box (was s.scale.setScalar(1.0) → raw shell.glb = bus-sized shell in solo & multi!)
    const s = normalizeShellClone(tpl.clone(true), sawed ? 0.1 : 0.12);
    s.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        if (!o.material || o.material.__isCloneForThrow) return;
      }
    });
    const pivot = this.gunPivot;
    const start = new THREE.Vector3(0.12, 0.18, -0.15);
    pivot.localToWorld(start);
    // v2.5 #31966: ejected casings always land ON the table (clamped inside the tabletop / round felt safely)
    if (this.roundTable && this.roundTable.visible) {
      const rr = Math.hypot(start.x, start.z);
      if (rr > 1.26) { start.x *= 1.26 / rr; start.z *= 1.26 / rr; }
      start.y = Math.max(0.12, Math.min(0.6, start.y));
    } else {
      start.x = Math.max(-0.72, Math.min(0.72, start.x));
      start.z = Math.max(-1.42, Math.min(1.42, start.z));
      start.y = Math.max(0.12, Math.min(0.55, start.y));
    }
    s.position.copy(start);
    s.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    this.scene.add(s);
    while (this.shells.length >= 5) { const old = this.shells.shift(); if (old && old.obj && old.obj.parent) old.obj.parent.remove(old.obj); }
    this.shells.push({
      obj: s,
      vel: new THREE.Vector3((Math.random() * 0.34 - 0.05), 0.62 + Math.random() * 0.18, (Math.random() * 0.22 - 0.02)),
      spin: new THREE.Vector3((Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9),
      rest: false,
      life: (this.roundTable && this.roundTable.visible) ? 12 : 9999,
      dropped: false,
    });
  }

  // Ejected shell from 음료 캔 (drink can): same red=LIVE / blue=BLANK spent shell on the mat.
  ejectShell(shell = 'L') {
    if (!this.ready) return;
    this._spawnEjectedShell(shell, false);
  }

  // Clear spent ejected shells on the mat (called on every new magazine reload).
  clearSpentShells() {
    if (!this.shells || !this.shells.length) return;
    for (const s of this.shells) {
      if (s && s.obj && s.obj.parent) s.obj.parent.remove(s.obj);
    }
    this.shells = [];
  }

  // ---------- CRT canvas ----------

  _drawMonitor(st) {
    // v2.3 #30800: ONE canvas on the grounded left vintage CRT — DEALER ⚡⚡ / YOU ⚡⚡ (top rows) +
    // LIVE N · BLANK M (middle) + ROUND n/3 · POT (bottom). Round banner takeover · OFFLINE flash.
    const c = this.monitorSubCanvas || this.monitorCanvas;
    if (!c) return;
    const g = c.getContext('2d');
    const W = c.width, H = c.height;
    const font = (px, w = 800) => `${w} ${px}px "Galmuri11", "IBM Plex Mono", monospace`;
    const pal = this._crtPalette();
    const BG = '#050906';
    const GREEN = pal.main, WHITE = pal.bright, DIM = pal.dim;
    const stepG = (x, y, size, on, color) => {
      g.save(); g.translate(x, y); g.scale(size / 32, size / 32);
      g.beginPath(); g.moveTo(9, 0); g.lineTo(0, 19); g.lineTo(8.4, 19); g.lineTo(3.4, 32); g.lineTo(19, 12); g.lineTo(10.4, 12); g.closePath();
      if (on) { g.shadowColor = pal.glow; g.shadowBlur = 20; g.fillStyle = color; g.fill(); g.fill(); g.shadowBlur = 0; g.lineWidth = 2.4; g.strokeStyle = 'rgba(240,255,244,0.95)'; g.stroke(); }
      else { g.strokeStyle = pal.dim2; g.lineWidth = 4.4; g.stroke(); }
      g.restore();
    };
    const s = st || {};
    const maxHp = Math.max(1, Math.min(12, Number(s.maxHp) || 1)); // v2.8 #34677: never clamp to 6 — MP R3 is 7/7
    const hpDealer = s.hp ? Number(s.hp.dealer) || 0 : 0;
    const hpMe = s.hp ? Number(s.hp.player) || 0 : 0;
    const boD = !!(s.blackout && s.blackout.dealer);
    const boP = !!(s.blackout && s.blackout.player);
    const hideCounts = !!s.hideCounts; // v2.7 #33607/#33618 — inverter / hardcore LIVE·BLANK mask
    const boAge = performance.now() - (this.blackoutAt || 0);
    // v2.4 #30979: rapid flicker on impact, then a STEADY red OFFLINE warning (no endless blinking)
    const boFlick = boAge < 2100 ? Math.sin(boAge / 60) > -0.2 : true;
    const n = maxHp;
    const rem = s.remaining || { live: 0, blank: 0 };
    const liveN = Number(rem.live) || 0, blankN = Number(rem.blank) || 0;
    const rb = this.roundBanner;
    const bannerActive = !!(rb && performance.now() <= rb.until);
    if (rb && !bannerActive) this.roundBanner = null;
    // v2.4 perf (#30946): only redraw the 640×480 CRT canvas (and re-upload its texture) when the displayed
    // values actually changed — or when a live animation (round banner / blackout flicker) needs a new frame.
    let sig;
    if (bannerActive) {
      const nowR = performance.now();
      const revealed0 = Math.max(0, Math.min(rb.hpCount, Math.floor((nowR - rb.start) / rb.step) + 1));
      const blink0 = Math.sin(nowR / 85) > -0.25 ? 1 : 0;
      sig = `b|${rb.roundNo || 2}|${rb.hpCount}|${revealed0}|${blink0}|${this._crtId()}`;
    } else {
      let flick = 0;
      if (boD || boP) flick = boAge < 2100 ? Math.floor(boAge / 70) % 2 : 1;
      const hfAge = this.healFx ? performance.now() - this.healFx.t0 : 1e9;
      const hf = hfAge < 1500 ? `${this.healFx.who}:${Math.floor(hfAge / 70) % 6}` : '';
      sig = `n|${maxHp}|${hpDealer}|${hpMe}|${boD ? 1 : 0}|${boP ? 1 : 0}|${liveN}|${blankN}|${Number(s.round) || 1}|${Number(s.pot) || 0}|${flick}|${this._crtId()}|${hf}|${hideCounts ? 1 : 0}`;
    }
    if (sig === this._monSig) return;
    this._monSig = sig;
    this._drawMonitorCalls = (this._drawMonitorCalls || 0) + 1;

    g.fillStyle = BG; g.fillRect(0, 0, W, H);
    g.fillStyle = pal.scan; for (let y = 0; y < H; y += 6) g.fillRect(0, y, W, 2.5);
    g.strokeStyle = DIM; g.lineWidth = 4; g.strokeRect(8, 8, W - 16, H - 16);
    g.textBaseline = 'middle';
    if (bannerActive) {
      const roundNo = rb.roundNo || 2;
      const revealed = Math.max(0, Math.min(rb.hpCount, Math.floor((performance.now() - rb.start) / rb.step) + 1));
      const blinkOn = Math.sin(performance.now() / 85) > -0.25;
      const glyphs = ['I', 'II', '\u2620'];
      const gx = [W * 0.2, W * 0.5, W * 0.8];
      g.textAlign = 'center';
      for (let i = 0; i < 3; i++) {
        const on = i + 1 === roundNo;
        g.font = font(90);
        if (i === 2) {
          const col = on ? (blinkOn ? GREEN : 'rgba(0,0,0,0)') : i + 1 < roundNo ? pal.dim2 : pal.dim;
          if (on && blinkOn) drawSkull(g, gx[i], 84, 96, col, pal.glow);
          else if (!on) drawSkull(g, gx[i], 84, 96, col, null);
          continue;
        }
        if (on) { g.shadowColor = pal.glow; g.shadowBlur = 20; g.fillStyle = GREEN; if (blinkOn) g.fillText(glyphs[i], gx[i], 84); g.shadowBlur = 0; }
        else { g.fillStyle = i + 1 < roundNo ? pal.dim2 : pal.dim; g.fillText(glyphs[i], gx[i], 84); }
      }
      for (let i = 0; i < 3; i++) {
        const cx = W * 0.5 + (i - 1) * 130, cy = 205, cr = 26;
        g.beginPath(); g.arc(cx, cy, cr, 0, Math.PI * 2);
        if (i + 1 === roundNo) {
          if (blinkOn) { g.shadowColor = pal.glow; g.shadowBlur = 20; g.fillStyle = GREEN; g.fill(); g.shadowBlur = 0; }
          g.beginPath(); g.arc(cx, cy, cr + 12, 0, Math.PI * 2); g.strokeStyle = GREEN; g.lineWidth = 5; g.stroke();
        } else if (i + 1 < roundNo) { g.fillStyle = pal.dim; g.fill(); }
        else { g.strokeStyle = GREEN; g.lineWidth = 5; g.stroke(); }
      }
      // v2.5 #32783: explicit next-round notice — "ROUND II START" + "2라운드 시작"
      g.fillStyle = WHITE; g.font = font(46, 800);
      g.fillText(`ROUND ${roundNo === 3 ? 'III' : roundNo === 2 ? 'II' : 'I'} START`, W / 2, 292);
      g.fillStyle = GREEN; g.font = font(30, 700);
      g.fillText(roundNo === 3 ? '3라운드 시작 · 최후의 라운드' : `${roundNo}라운드 시작`, W / 2, 340);
      g.fillStyle = WHITE; g.font = font(44);
      g.fillText(`HP ${rb.hpCount}  ·  ${revealed}/${rb.hpCount}`, W / 2, 416);
      g.textAlign = 'left';
    } else {
      // rows 1-2: DEALER / YOU with green bolts
      const drawSide = (y0, label, hp, bo) => {
        g.textAlign = 'left';
        g.fillStyle = WHITE; g.font = font(54);
        g.fillText(label, 24, y0 + 34);
        if (bo) {
          g.fillStyle = boFlick ? 'rgba(120,16,20,0.96)' : 'rgba(46,9,11,0.92)';
          g.fillRect(W - 250, y0 + 2, 226, 62);
          g.strokeStyle = boFlick ? '#ff6060' : '#8a2a2e'; g.lineWidth = 4; g.strokeRect(W - 250, y0 + 2, 226, 62);
          g.textAlign = 'center'; g.fillStyle = boFlick ? '#ff7070' : '#b03a3e'; g.font = font(40);
          g.fillText('OFFLINE', W - 137, y0 + 34);
        } else {
          const step = Math.min(62, 230 / n);
          for (let i = 0; i < n; i++) stepG(W - 20 - (n - i) * step + 10, y0 + 6, 54, i < hp, GREEN);
        }
      };
      drawSide(22, 'DEALER', hpDealer, boD);
      drawSide(96, 'YOU', hpMe, boP);
      // v2.5 #32052: phosphor-green ⚡ charge flash over the healed side
      if (this.healFx) {
        const hfAge = performance.now() - this.healFx.t0;
        if (hfAge < 1500) {
          const hy = this.healFx.who === 'dealer' ? 20 : 94;
          const pulse = 0.5 + 0.5 * Math.sin(hfAge / 90);
          g.save();
          g.globalAlpha = Math.max(0.15, (1 - hfAge / 1500) * (0.55 + 0.35 * pulse));
          g.fillStyle = '#2bff7a';
          g.shadowColor = '#7dffb0'; g.shadowBlur = 26;
          g.fillRect(16, hy, W - 32, 70);
          g.restore();
          // re-draw the row glyphs bright on top of the flash
          drawSide(hy + 2, this.healFx.who === 'dealer' ? 'DEALER' : 'YOU', this.healFx.who === 'dealer' ? hpDealer : hpMe, false);
          g.save();
          g.textAlign = 'center'; g.font = font(30, 700); g.fillStyle = '#eafff0';
          g.shadowColor = '#3dff8a'; g.shadowBlur = 18;
          g.fillText('CHARGE +1', W / 2, hy + 36);
          g.restore();
          g.textAlign = 'center';
        }
      }
      g.fillStyle = DIM; g.fillRect(24, 168, W - 48, 4);
      g.textAlign = 'center';
      g.font = font(64, 700);
      g.fillStyle = '#ff646c'; g.shadowColor = 'rgba(255,80,90,0.85)'; g.shadowBlur = 16;
      g.fillText(hideCounts ? 'LIVE ??' : `LIVE ${liveN}`, W * 0.26, 232);
      g.fillStyle = '#86d2ff'; g.shadowColor = 'rgba(120,200,255,0.85)';
      g.fillText(hideCounts ? 'BLANK ??' : `BLANK ${blankN}`, W * 0.74, 232);
      g.shadowBlur = 0;
      g.fillStyle = DIM; g.fillRect(24, 296, W - 48, 4);
      g.fillStyle = GREEN; g.font = font(46);
      g.fillText(`ROUND ${s.round || 1}/3 · POT ${Number(s.pot) || 0}`, W / 2, 346);
      if (boD || boP) {
        g.fillStyle = boFlick ? '#ff6060' : '#8a2a2e'; g.font = font(34);
        g.fillText(boD && boP ? 'BOTH OFFLINE' : boD ? 'DEALER OFFLINE' : 'YOU OFFLINE', W / 2, 416);
      } else {
        g.fillStyle = DIM; g.font = font(26, 600);
        g.fillText('CHOOSE YOUR TARGET', W / 2, 416);
      }
      g.textAlign = 'left';
    }
    if (this.monitorSubTex) this.monitorSubTex.needsUpdate = true;
    if (this.monitorTex && this.monitorTex !== this.monitorSubTex) this.monitorTex.needsUpdate = true;
  }

  // ---------- v2.3 sequence API (called by the duel view) ----------

  // Mechanical elevator beat: the two tabletop slabs sink into the frame & rise back with a clunk.
  elevatorBeat() {
    // v2.5 #31924: NO slab pulse — the tabletop stays dead still; only the supply lifts + small hatch move.
    this.slabPulse = 0;
  }

  // R3 wire-cut (DefibCutter): v2.7.1 #34413 — no 3D defib model; just CRT monitor focus + error SFX/sparks.
  wireCut(who = 'player') {
    this.monitorFocus = 1.4;
    this.focusTarget = null;
  }

  // v2.8 #34611: 3D defibrillator is fully retired (solo + multi) — surviving hit = blackout → white flash + shock only.

  spawnSparks(pos, n = 10) {
    if (!pos) return;
    const tex = (this.vfx && (this.vfx.ember || this.vfx.burst)) || null;
    for (let i = 0; i < n; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: i % 2 ? 0xffe6a8 : 0xbfe3ff, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
      sp.position.copy(pos).add(new THREE.Vector3((Math.random() - 0.5) * 0.2, (Math.random() - 0.5) * 0.2, (Math.random() - 0.5) * 0.2));
      const sc = 0.08 + Math.random() * 0.1;
      sp.scale.set(sc, sc, 1);
      this.scene.add(sp);
      this.smokeLive.push({ sp, age: 0, life: 0.35 + Math.random() * 0.45, vel: new THREE.Vector3((Math.random() - 0.5) * 1.6, 0.5 + Math.random() * 1.4, (Math.random() - 0.5) * 1.6), grow: -0.1, peak: 1.0 });
    }
  }

  // Victory / cashout (Results): red eyes → briefcase slides in & opens → onDone fires
  victoryBriefcase(onDone, dur = 2.9) {
    this.victory = { t: 0, dur, done: onDone || null };
    if (this.briefcase) this.briefcase.lidPivot.rotation.x = 0;
  }

  // ---------- v2.9.1 #35068: cash_briefcase.glb (clean low-poly hard-surface case, tech.service.allwe CC BY 4.0) ----------
  // Baked by tools/bake_briefcase_v291.py: BODY + CASH_BILLS (matte paper, vivid $100 print) + LID_TOP (hinge node at the
  // back rim, open = rotation.x 0 → sealed shut = rotation.x +PI/2, dead level, zero gap) + LID_LINING.
  // Exterior aluminum atlas regions are re-toned gunmetal for the basement; latches/handle stay chrome.
  async _ensureBriefcaseModel() {
    if (this._briefcaseModel) return this._briefcaseModel;
    if (!this._briefcasePromise) {
      this._briefcasePromise = (async () => {
        try {
          const gltf = await new GLTFLoader().loadAsync(ASSET_BASE + 'cash_briefcase.glb?v=3.5.5');
          if (this.destroyed) return null;
          const src = gltf.scene;
          src.updateMatrixWorld(true);
          const wrap = new THREE.Group();
          wrap.add(src);
          let bb = new THREE.Box3().setFromObject(wrap);
          let sz = bb.getSize(new THREE.Vector3());
          const k = 1.12 / Math.max(sz.x, sz.y, sz.z);
          src.scale.multiplyScalar(k);
          src.updateMatrixWorld(true);
          bb = new THREE.Box3().setFromObject(wrap);
          const c = bb.getCenter(new THREE.Vector3());
          src.position.x -= c.x; src.position.z -= c.z; src.position.y -= bb.min.y;
          wrap.updateMatrixWorld(true);
          bb = new THREE.Box3().setFromObject(wrap);
          const H = bb.max.y - bb.min.y;
          const lidPivot = src.getObjectByName('LID_TOP');
          if (!lidPivot) throw new Error('LID_TOP node missing');
          const lidClosedRot = Math.PI / 2; // sealed shut: level, flush on the front rim, hides every bill
          const lidOpenRot = 0.0;           // upright authored open pose — no tearing, no inner bill clipping
          const mark = (m, o) => {
            if (!m) return;
            m.envMapIntensity = 0.85;
            m.side = THREE.DoubleSide;
            if (o && o.metal !== undefined) m.metalness = o.metal;
            if (o && o.rough !== undefined) m.roughness = o.rough;
            m.needsUpdate = true;
          };
          wrap.traverse((o) => {
            if (!o.isMesh) return;
            o.castShadow = true; o.receiveShadow = true; o.raycast = () => {};
            const nm = String(o.name || '') + '|' + String(o.parent && o.parent.name || '');
            const mats = Array.isArray(o.material) ? o.material : [o.material];
            for (const m of mats) {
              if (!m) continue;
              if (m.name === 'cash_bills') { mark(m, { metal: 0.0, rough: 0.93 }); if (m.color) m.color.setRGB(0.46, 0.53, 0.37); }
              else if (m.name === 'lid_lining') mark(m, { metal: 0.0, rough: 0.92 });
              else { mark(m, { metal: 0.26, rough: 0.62 }); if (m.color) m.color.setRGB(0.16, 0.18, 0.22); }
              if (o.material && o.material.map) o.material.map.anisotropy = 4;
            }
            void nm;
          });
          if (this.caseSpots) this._caseSpotLevels = { closed: 3.1, opened: 4.3 };
          lidPivot.rotation.x = lidClosedRot;
          const lidClosedPos = lidPivot.position.clone();
          const lidOpenPos = lidPivot.position.clone();
          this._bcDbg = { H: +H.toFixed(3), minY: +bb.min.y.toFixed(3), maxY: +bb.max.y.toFixed(3), hinge: { y: +lidPivot.position.y.toFixed(3), z: +lidPivot.position.z.toFixed(3), k: +k.toFixed(3) }, items: [] };
          const g = new THREE.Group();
          g.add(wrap);
          g.visible = false;
          this.scene.add(g);
          this._briefcaseModel = { g, wrap, lidPivot, lidClosed: lidClosedRot, lidOpen: lidOpenRot, lidClosedPos, lidOpenPos };
          return this._briefcaseModel;
        } catch (e) {
          console.warn('[BLUFF CLUB] briefcase glb load failed', e && e.message ? e.message : e);
          return null;
        }
      })();
    }
    return this._briefcasePromise;
  }

  // v2.7 #33875: settlement stage — hide every leftover tabletop prop (items, shotgun, spent shells, crates, rack)
  // so the spotlighted cash briefcase is the ONLY star of the ending shot.
  _setBriefcaseClean(on) {
    this._caseClean = !!on;
    try {
      for (const g of this.trayGroups || []) g.visible = !on;
      for (const g of this.pickables || []) g.visible = !on;
      if (on) {
        this.clearSpentShells();
        if (this.reveal) { try { this.cancelShellReveal(); } catch (_) {} }
        if (this.lifts) for (const k of Object.keys(this.lifts)) this.lifts[k].grp.visible = false;
        this.cratePhase = 'hidden';
        this._crateLidE = 0;
        if (this.casePin) this.casePin.intensity = 0;
        if (this.rackRig && this.rackRig.g) this.rackRig.g.visible = false;
        if (this.monitorStand) this.monitorStand.visible = false;
        if (this.scoreWrap) this.scoreWrap.visible = false;
        if (this.monitorWrap) this.monitorWrap.visible = false;
        if (this.strip || this.rackStripGroup) { if (this.strip) this.strip.visible = false; }
      }
      if (this.gunPivot) this.gunPivot.visible = !on && !(this.dealerGun && this.dealerGun.visible);
      if (this.dealerGun) this.dealerGun.visible = false;
      if (this.fpsRig) this.fpsRig.visible = false;
      if (this.dealer) this.dealer.visible = !on || this.mode === 'home';
      this.dealerGunAnim = { mode: 'idle', t: 0, dur: 0 };
      this._scoreSig = '';
    } catch (_) {}
  }

  async startBriefcaseReveal({ onOpened, onArrived, autoOpenAt = 0, autoCloseAt = 0, arriveDur = 1.35 } = {}) {
    this.cancelBriefcase();
    this._setBriefcaseClean(true);
    // v3.2 #36579/#36610: briefcase glides forward out of the deep darkness behind the dealer (ease-out ~1.35 s)
    // under a pin spotlight, parks at the front-centre of the table, then waits for a tap ('가방을 눌러 열기').
    this.caseReveal = { phase: 'in', t: 0, opened: false, openT: 0, openedFired: false, arrived: false, arriveDur: Number(arriveDur) || 1.35, onOpened: onOpened || null, onArrived: onArrived || null, ready: false, fallbackT: 0, autoOpenAt: autoOpenAt || 0, autoCloseAt: autoCloseAt || 0 };
    if (this.victory) this.victory = null;
    await this._ensureBriefcaseModel();
    if (!this.caseReveal || this.destroyed) return;
    this.caseReveal.ready = !!this._briefcaseModel;
  }

  openBriefcase() {
    const cr = this.caseReveal;
    if (!cr || cr.opened || !cr.arrived) return false;
    cr.opened = true;
    cr.openT = 0;
    cr.phase = 'open';
    return true;
  }

  cancelBriefcase() {
    this.caseReveal = null;
    if (this.casePin) this.casePin.intensity = 0;
    this._setBriefcaseClean(false);
    if (this._briefcaseModel) {
      const bm = this._briefcaseModel;
      bm.g.visible = false;
      bm.g.position.set(0, 0, 0);
      bm.g.rotation.set(0, 0, 0);
      bm.lidPivot.rotation.x = bm.lidClosed;
      if (bm.lidClosedPos) bm.lidPivot.position.copy(bm.lidClosedPos);
    }
    if (this.briefcase) { this.briefcase.g.visible = false; if (this.briefcase.glow) this.briefcase.glow.intensity = 0; }
    if (this.redEyes) this.redEyes.forEach((sp) => { sp.visible = false; sp.material.opacity = 0; });
    if (this.caseSpots) this.caseSpots.forEach((sp) => { sp.intensity = 0; });
  }

  // QA-only forced camera: qaCam([x,y,z], [lx,ly,lz], fov) · qaCam(null) restores normal framing
  qaCam(pos, look, fov = 42) {
    this._qaCam = pos ? { pos, look, fov } : null;
  }

  // QA hook: force one of the 7 hand poses (idle · grab · holdgun · load · aimplayer · aimself · cuffed)
  _qaDealerPose(pose) {
    this._qaPose = pose || null;
    const d = this.dealer;
    if (!d || !d.userData || !d.userData.viba) return;
    const map = { idle: null, grab: 'grab', holdgun: 'hold', load: 'pump', aimplayer: 'raise', aimself: 'self', cuffed: null };
    this.dealerGun.visible = !!(pose === 'aimplayer' || pose === 'aimself' || pose === 'load' || pose === 'holdgun');
    if (this.dealerGun.visible) {
      const gm = pose === 'aimself' ? 'self' : pose === 'load' ? 'pump' : pose === 'holdgun' ? 'hold' : 'raise';
      const gp = this._dealerGunPose(gm, 0);
      this.dealerGun.position.set(gp.x, gp.y, gp.z); this.dealerGun.rotation.set(gp.rx, gp.ry, gp.rz);
      this.dealerGun.scale.setScalar(gp._s || 1.4);
    }
    if (this.dealerCuff) this.dealerCuff.visible = pose === 'cuffed';
    d.userData.hands.forEach((h, i) => {
      const hp = this._vibaHandPose(i, map[pose] || null, pose === 'cuffed');
      h.position.set(hp.x, hp.y, hp.z); h.quaternion.copy(hp.q);
    });
  }

  // Dealer self-shot: the shotgun first returns to the centre of the table, then the blast
  dealerReturnGun(dur = 0.4) {
    if (!this.dealerGun || this.mode === 'multi') return;
    this.dealerGunAnim = { mode: 'return', t: 0, dur };
    this.dealerGun.visible = true;
  }

  // Dealer takes a live shell: snap-swap to the damaged face right now
  // v2.9.1 #35138: multi seat recoils back like taking a live shell (expired-medicine side effect)
  // v3.1 #35786: isShot:false marks the non-gunshot recoil (expired-medicine −1 HP) — animation only, no gunfire.
  seatHurt(who, power = 1, opts = {}) {
    if (!who) return;
    this._lastSeatHurt = { who, power, isShot: opts.isShot !== false, at: Date.now() };
    this.flinch = Math.max(this.flinch || 0, power);
    this.flinchWho = who;
    this.shake = Math.max(this.shake || 0, 0.03);
  }

  dealerHit(opts = {}) {
    this._lastDealerHit = { isShot: opts.isShot !== false, at: Date.now() };
    this._setDealerMood('damaged');
    this.flinch = 1;
    this.flinchWho = 'dealer';
  }

  pause() {
    if (this._paused) return;
    this._paused = true;
    cancelAnimationFrame(this._raf);
  }

  resume() {
    if (!this._paused || this.destroyed) return;
    this._paused = false;
    this._clock = performance.now();
    this._loop();
  }

  _loop() {
    if (this.destroyed || this._paused) return;
    this._raf = requestAnimationFrame(() => this._loop());
    // v3.5.3 (#39271): inactive-tab render sleep — skip the whole frame (no GPU work) while the tab/app is hidden
    if (typeof document !== 'undefined' && document.hidden) { this._clock = performance.now(); return; }
    const nowPerf = performance.now();
    const rawMs = this._clock ? nowPerf - this._clock : 16.667;
    const dtMax = (globalThis.__BLUFF_QA__ && Number(globalThis.__BLUFF_QA__.dtMax)) || 0.05;
    const dt = Math.min(dtMax, rawMs / 1000);
    this._clock = nowPerf;
    this.time += dt;
    if (!this.ready) return;
    const now = nowPerf;
    // v3.2.3: 실시간 프레임 시간 모니터링 — 지속 저프레임이면 품질 등급을 한 단계씩 자동 하향
    this._qualityWatch(rawMs);
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    const portrait = aspect < 0.82;
    const narrow = aspect < 0.58;
    const isPlay = this.mode !== 'home' && this.mode !== 'gliding' && this.mode !== 'home-done';
    const roundMode = this.mode === 'multi' && Array.isArray(this.seats) && this.seats.length >= 3;
    const st = this.state || {};
    const revealActive = !!(this.reveal && this.reveal.active);
    const selfAim = isPlay && st.aim === 'self' && !this.aimSelect;

    // ---------- camera ----------
    let wantFov = narrow ? 68 : portrait ? 64 : 60;
    if (this.mode === 'home') {
      const hc = (this.roomThemeActive && ROOM_THEMES[this.roomThemeActive] && ROOM_THEMES[this.roomThemeActive].homeCam) || null;
      const ang = Math.sin(this.time * 0.13) * (hc ? hc.angAmp : 0.42);
      const rad = (hc ? hc.rad : 4.1) + Math.sin(this.time * 0.21) * 0.2;
      const radP = hc ? (hc.radP || hc.rad || 4.1) : 5.2;
      const camH = hc ? hc.y : (portrait ? 2.1 : 1.95);
      this.camBase.set(Math.sin(ang) * (portrait ? 1.5 * (hc ? 0.55 : 1) : rad), camH + Math.sin(this.time * 0.37) * 0.07, Math.cos(ang) * (portrait ? radP : rad) + 0.12);
      this.camLookTarget.set(0, hc ? hc.lookY : (portrait ? 0.32 : 0.42), -0.15);
    } else if (revealActive && !roundMode) {
      // v2.3 #29631 SHELL REVEAL: zoom smoothly right over the right-side 8-slot SHELL RACK (sr_end_02)
      this.camBase.set(narrow ? 0.50 : portrait ? 0.52 : 0.44, narrow ? 1.36 : portrait ? 1.22 : 1.02, narrow ? 1.55 : portrait ? 1.28 : 0.97);
      this.camLookTarget.set(narrow ? 0.36 : portrait ? 0.40 : 0.40, 0.0, narrow ? -0.04 : 0.03);
      wantFov = narrow ? 56 : portrait ? 52 : 42;
    } else if (revealActive) {
      this.camBase.set(0, narrow ? 3.15 : portrait ? 2.85 : 2.46, narrow ? 4.5 : portrait ? 3.7 : 2.78);
      this.camLookTarget.set(0, 0.02, narrow ? 0.26 : 0.24);
      wantFov = narrow ? 62 : portrait ? 58 : 54;
    } else if (isPlay && roundMode) {
      // v2.1 IMG_1081: LOW SEATED 1st-person view across the round turntable
      // v2.2 #28573: hover NO LONGER drives the camera (it caused pointer wobble). Only explicit
      // selection / aim-select / steal-pick / crate transitions move the camera.
      if (this.aimSelect) {
        this.camBase.set(0, narrow ? 3.5 : 3.2, narrow ? 4.4 : 3.1);
        this.camLookTarget.set(0, 0.04, 0.02);
      } else if (this.stealPick) {
        this.camBase.set(0, narrow ? 2.9 : 2.6, narrow ? 2.0 : 1.55);
        this.camLookTarget.set(0, 0.02, narrow ? -0.05 : -0.14);
        wantFov = narrow ? 66 : 58;
      } else if (st.crateActive) {
        this.camBase.set(0, narrow ? 2.4 : 2.45, narrow ? 3.5 : 2.95);
        this.camLookTarget.set(0, 0.02, narrow ? 0.78 : 0.86);
      } else if (this.selectedItemKey) {
        this.camBase.set(0, narrow ? 2.35 : portrait ? 2.15 : 2.02, narrow ? 3.6 : portrait ? 3.05 : 2.68);
        this.camLookTarget.set(0, 0.02, narrow ? 0.18 : 0.12);
        wantFov = narrow ? 74 : portrait ? 70 : 64;
      } else {
        this.camBase.set(0, narrow ? 1.62 : portrait ? 1.44 : 1.32, narrow ? 4.25 : portrait ? 3.35 : 2.85);
        this.camLookTarget.set(0, narrow ? 0.2 : 0.24, narrow ? -0.25 : -0.42);
        wantFov = narrow ? 78 : portrait ? 78 : 68;
      }
    } else if (isPlay && this.monitorFocus > 0) {
      this.monitorFocus = Math.max(0, this.monitorFocus - dt);
      const mp = this.focusTarget || this.monitorWorld || this._mpDef || (this._mpDef = new THREE.Vector3(0, 0.225, -1.04));
      if (this.monitorFocus <= 0.0001) this.focusTarget = null;
      if (this.focusTarget) {
        // R3 wire-cut: zoom right onto the defibrillator console
        this.camBase.set(narrow ? 0.75 : 0.92, narrow ? 1.3 : 1.15, narrow ? 2.3 : 1.55);
        this.camLookTarget.copy(mp);
        wantFov = narrow ? 60 : 46;
      } else {
        // v2.5 #32052: zoom straight onto the LEFT CRT monitor glass (camera sits along its facing normal)
        this.camBase.set(narrow ? -0.2 : -0.66, narrow ? 1.14 : 0.88, narrow ? 1.12 : 0.66);
        this.camLookTarget.copy(mp);
        wantFov = narrow ? 50 : 36;
      }
    } else if (isPlay && this.aimSelect) {
      // high-angle table view while choosing a target
      this.camBase.set(0, narrow ? 3.5 : 3.2, narrow ? 4.4 : 3.1);
      this.camLookTarget.set(0, 0.04, 0.02);
    } else if (isPlay && this.stealPick) {
      // v2.2 #28435: steal-chip pick — glide forward & down into a top-down close-up over the opponent's trays
      if (roundMode) {
        this.camBase.set(0, narrow ? 2.9 : 2.6, narrow ? 2.0 : 1.55);
        this.camLookTarget.set(0, 0.02, narrow ? -0.05 : -0.14);
        wantFov = narrow ? 66 : 58;
      } else {
        this.camBase.set(0, narrow ? 2.08 : 1.98, narrow ? 0.08 : 0.02);
        this.camLookTarget.set(0, 0.02, -1.18);
        wantFov = narrow ? 60 : 54;
      }
    } else if (isPlay && st.crateActive) {
      // v3.1 #36493: solo 보급 상자는 플레이어 앞 SUPPLY · YOU 박스(z≈1.31)에 안착 → 그 상자를 내려다보도록 카메라를 맞춘다
      // v3.5 (#38908): 이제 딜러 쪽 보급 상자(DEALER · z≈−1.3)도 함께 열리므로 두 상자 + 양쪽 아이템 칸이
      // 한 화면에 모두 들어오는 전체 구도로 내려다본다.
      // v3.5.1: room themes can override this camera (warehouse roof truss blocked the default overview → dark screen).
      const crateRoom = ROOM_THEMES[this.roomThemeActive || 'basement'];
      const cc = crateRoom && crateRoom.crateCam;
      if (cc && cc.seated) {
        this.camBase.set(0, narrow ? 1.30 : portrait ? 1.05 : 0.92, narrow ? 4.55 : portrait ? 3.28 : 2.62);
        this.camLookTarget.set(0, narrow ? 0.32 : 0.41, narrow ? -0.22 : -0.36);
        wantFov = narrow ? 82 : portrait ? 68 : 66;
      } else if (cc) {
        this.camBase.set(0, narrow ? (cc.ny || cc.y) : cc.y, narrow ? (cc.nz || cc.z) : cc.z);
        this.camLookTarget.set(0, narrow ? (cc.nly || cc.ly) : cc.ly, narrow ? (cc.nlz || cc.lz) : cc.lz);
        wantFov = narrow ? (cc.nfov || cc.fov) : cc.fov;
      } else {
        this.camBase.set(0, narrow ? 2.6 : 2.35, narrow ? 3.6 : 2.85);
        this.camLookTarget.set(0, 0.04, narrow ? 0.12 : 0.2);
        wantFov = 56;
      }
    } else if (isPlay && st.aim && st.aim !== 'self') {
      // eye-level 1st-person aim toward the Dealer / opponent (v2.2 #28613: self-shot keeps seated camera)
      const target = this._aimTgt || (this._aimTgt = new THREE.Vector3());
      target.set(0, 1.12, -2.5);
      let sideX = 0;
      if (this.mode === 'multi' && Array.isArray(this.seats) && st.aim && st.aim !== 'self') {
        const idx = this.seats.findIndex((s) => (s.id || s.name) === st.aim || String(s.id) === String(st.aim));
        if (idx === 1) target.set(0, 0.66, -2.25);
        else if (idx === 2) { target.set(-2.25, 0.66, 0); sideX = -0.5; }
        else if (idx === 3) { target.set(2.25, 0.66, 0); sideX = 0.5; }
      }
      if (roundMode) {
        this.camBase.set(sideX, narrow ? 1.5 : 1.34, narrow ? 2.5 : 2.1);
      } else {
        this.camBase.set(sideX, narrow ? 1.18 : 1.12, narrow ? 1.55 : 1.08);
      }
      this.camLookTarget.copy(target);
      wantFov = narrow ? 62 : 56;
    } else if (isPlay && !roundMode) {
      // v2.2 #28573: only an explicit item selection / post-deal hold tilts down — hovering an item NEVER
      // moves the camera (so the pointer can never wobble the view on/off a hitbox).
      const hoverItem = !!this.selectedItemKey;
      const inspect = (hoverItem || now < (this.inspectHoldUntil || 0)) && this.pickables && this.pickables.length > 0;
      if (inspect) {
        this.camBase.set(0, narrow ? 2.55 : 2.35, narrow ? 4.2 : 2.85);
        this.camLookTarget.set(0, 0.04, narrow ? 0.14 : 0.2);
        wantFov = narrow ? 80 : 56;
      } else {
        // v2.3 #30095: seated EYE-LEVEL across the table (level horizon, zero roll, x=0) — portrait table fills the frame
        // #30127: pulled slightly back (low eye-level, roll 0) so ALL 8 player slots (YOU L/R) + front rim stay in frame
        // v3.3 📱 phone portrait (narrow aspect < 0.58 — iPad 0.79 / desktop never take this branch):
        // pulled back + wider FOV so the CRT monitor, dealer hands/items, YOU L·R slots, SUPPLY·YOU crate and the
        // shotgun all fit inside 360~430px without side clipping (and are easier to tap).
        this.camBase.set(0, narrow ? 1.30 : portrait ? 1.05 : 0.92, narrow ? 4.55 : portrait ? 3.28 : 2.62);
        this.camLookTarget.set(0, narrow ? 0.32 : 0.41, narrow ? -0.22 : -0.36);
        wantFov = narrow ? 82 : portrait ? 68 : 66;
      }
    }
    if (this._qaCam) {
      // QA-only forced camera (pose / 3D-proof screenshots) — never used by normal play
      this.camBase.set(this._qaCam.pos[0], this._qaCam.pos[1], this._qaCam.pos[2]);
      this.camLookTarget.set(this._qaCam.look[0], this._qaCam.look[1], this._qaCam.look[2]);
      wantFov = this._qaCam.fov || 42;
    }
    if (this.caseReveal) {
      // v3.2 #36579/#36610: while the briefcase glides out of the darkness behind the dealer → wide elevated table view
      // watching the pin-lit glide; once parked (arrived) → straight-on frontal close-up framing.
      const crz = 0.56;
      const cr = this.caseReveal;
      if (cr.opened || cr.arrived) {
        this.camBase.set(0.0, 0.88, crz + 1.78);
        this.camLookTarget.set(0.0, 0.44, crz);
        wantFov = 42;
      } else {
        const k = Math.min(1, cr.t / (cr.arriveDur || 1.35));
        this.camBase.set(0.0, 1.36 - 0.10 * k, 3.40);
        this.camLookTarget.set(0.0, 0.40, -1.0 + 0.55 * k);
        wantFov = 50;
      }
    }
    if (this.camera && Math.abs(this.camera.fov - wantFov) > 0.05) {
      this.camera.fov += (wantFov - this.camera.fov) * Math.min(1, dt * 5.5);
      this.camera.updateProjectionMatrix();
    }
    // v2.2 #28695: crisp fast-start / slow-settle ease-out camera transitions (no hover feedback)
    this.camPos.lerp(this.camBase, 1 - Math.pow(0.00004, dt));
    this.camLook.lerp(this.camLookTarget, 1 - Math.pow(0.00004, dt));
    if (this.mode === 'gliding' && now >= this.glideUntil) {
      this.mode = 'home-done';
      const cb = this.glideCb;
      this.glideCb = null;
      if (cb) {
        try { cb(); } catch (_) {}
      }
    }
    this.camera.position.copy(this.camPos);
    // ultra-gentle slow seated breathing drift (≤ 0.005 m, vertical only — never enough to wobble a hover)
    if ((isPlay || this.mode === 'home') && !this.stealPick && !this.aimSelect) {
      this.camera.position.y += Math.sin(this.time * 0.7) * 0.004;
    }
    if (this.shake > 0.0005) {
      this.camera.position.x += (Math.random() - 0.5) * this.shake;
      this.camera.position.y += (Math.random() - 0.5) * this.shake;
      this.shake *= Math.pow(0.0008, dt);
    }
    this.camera.lookAt(this.camLook);
    this.camera.rotation.z += Math.sin(this.time * 0.6) * 0.0025;

    // ---------- v3.0 1st-person item motion rig (camera-space Bézier + sparks + glow) ----------
    if (this.itemRig) this.itemRig.update(dt);
    // ---------- first-person shotgun pose ----------
    const k = 1 - Math.pow(0.0003, dt);
    this.gunYaw += (this.gunTargetYaw - this.gunYaw) * k;
    this.gunPitch += (this.gunTargetPitch - this.gunPitch) * k;
    let pumpOff = 0;
    if (this.pumpT > 0) {
      this.pumpT = Math.max(0, this.pumpT - dt * 2.8);
      pumpOff = Math.sin(this.pumpT * Math.PI) * 0.13;
    }
    if (this.gunPivot) {
      if (this.mode === 'home' || this.mode === 'gliding' || this.mode === 'home-done') {
        this.gunPivot.position.set(0.0 + Math.sin(this.time * 0.4) * 0.004, 0.12, CIRCLE_WORLD_Z);
        this.gunPivot.rotation.set(0.02, 0.3, 0.05);
      } else {
        const swayX = Math.sin(this.time * 1.15) * 0.008;
        const swayY = Math.cos(this.time * 0.86) * 0.006;
        const rec = this.recoil;
        const eyeAim = !!(st.aim && st.aim !== 'self');
        let wp, wr;
        if (this.aimSelect) {
          // v2.2 #28329/#28352 (m_02): classic 1st-person pickup — the Remington lifts UP HUGE into the
          // lower-right foreground angled diagonally up-left across the table while DEALER / YOU appear.
          wp = [0.46 + swayX, 1.16 + swayY, 2.0];
          wr = [0.12, 1.0, 0.58];
        } else if (roundMode && st.aim) {
          // v2.4 #31396: MULTI 3D AIM — on the round table the centre shotgun lifts upright off the pedestal and
          // rotates its muzzle straight at the chosen target seat: 'self' → camera lens (with micro-tremor),
          // left / top / right opponent → that mask's face. Holds ≥ 0.7 s before the blast.
          const isSelfTgt = st.aim === 'self';
          const seatIdx = isSelfTgt ? 0 : Math.max(1, (this.seats || []).findIndex((sc) => (sc.id || sc.name) === st.aim || String(sc.id) === String(st.aim)));
          const base = isSelfTgt ? this._mpAimBaseSelf || (this._mpAimBaseSelf = new THREE.Vector3(0, 0.40, -0.18)) : this._mpAimBaseSeat || (this._mpAimBaseSeat = new THREE.Vector3(0, 0.44, 0.02));
          const tgt = this._mpAimTgt || (this._mpAimTgt = new THREE.Vector3());
          if (isSelfTgt) tgt.set(0, 1.30, 2.85 - (st.spread || 0));
          else if (seatIdx === 1) tgt.set(0, 0.78, -2.3);
          else if (seatIdx === 2) tgt.set(-2.3, 0.78, 0);
          else tgt.set(2.3, 0.78, 0);
          const dir = this._tmpV3c.copy(tgt).sub(base).normalize();
          // v2.5 fix (#32603): build the aim orientation from a WORLD-UP basis instead of the shortest-arc
          // setFromUnitVectors() flip — rotating ~163° about X turned the gun belly-up (it looked like it was aiming
          // backwards / flipped over) when a bot aimed at the local player. Now: muzzle → dir, and the gun's top
          // (local +Y) always stays UP; the stock stays at the bottom.
          const upV = this._mpAimUp || (this._mpAimUp = new THREE.Vector3());
          upV.set(0, 1, 0).addScaledVector(dir, -dir.y);
          if (upV.lengthSq() < 1e-5) upV.set(1, 0, 0);
          upV.normalize();
          const rtV = this._mpAimRt || (this._mpAimRt = new THREE.Vector3());
          rtV.crossVectors(dir, upV).normalize();
          const zV = this._mpAimZ || (this._mpAimZ = new THREE.Vector3());
          zV.copy(dir).negate();
          const bm = this._mpAimM || (this._mpAimM = new THREE.Matrix4());
          bm.makeBasis(rtV, upV, zV);
          const qAim = this._mpAimQ || (this._mpAimQ = new THREE.Quaternion());
          qAim.setFromRotationMatrix(bm);
          const eAim = this._mpAimE || (this._mpAimE = new THREE.Euler());
          eAim.setFromQuaternion(qAim, 'XYZ');
          const trA = Math.sin(this.time * 47) * 0.008 + Math.sin(this.time * 91) * 0.004;
          const trB = Math.cos(this.time * 53) * 0.007;
          wp = [base.x + trA * 0.25, base.y + trB * 0.25 + swayY * 0.5, base.z + rec * 0.16 + pumpOff];
          wr = [eAim.x + trB * 0.55 + rec * 0.34, eAim.y + trA * 0.35, eAim.z + rec * 0.1 + trA * 0.2];
        } else if (selfAim) {
          // v2.4 #31023 (IMG_1122): SELF-SHOT — the Remington sits LOW-CENTER right in front of the camera,
          // flipped 180° so the muzzle bore stares STRAIGHT into the lens / the player's own chin (it used to
          // hang diagonally in the upper-right corner like a floating stick). Slight tense hand tremor only.
          const trX = (Math.sin(this.time * 53) + Math.sin(this.time * 87) * 0.6) * 0.0045;
          const trY = (Math.cos(this.time * 47) + Math.sin(this.time * 79) * 0.5) * 0.004;
          const trR = Math.sin(this.time * 61) * 0.014 + Math.sin(this.time * 113) * 0.006;
          wp = [0.0 + swayX + trX, 0.735 + swayY + trY - rec * 0.02, 1.92 + rec * 0.2 + pumpOff];
          wr = [0.045 + trY * 1.6 + rec * 0.30, Math.PI + trX * 1.4, trR + rec * 0.08];
        } else if (eyeAim) {
          // IMG_1077 / m_03: close barrel-down-the-middle eye-level aim toward the Dealer (stock safely in front of camera)
          // m_04: LIVE fire — the shotgun kicks down-left in a heavy recoil beat
          wp = [0.2 + swayX - rec * 0.08, 0.5 + swayY - rec * 0.1, 0.28 + rec * 0.16 + pumpOff];
          wr = [-this.gunPitch - 0.06 + rec * 0.42, this.gunYaw - 0.04 + rec * 0.1, 0.06 + Math.sin(this.time * 0.7) * 0.01 + rec * 0.22];
        } else {
          // v2.2 #28532: resting shotgun lies completely FLAT & flush on the felt (on its side, roll 1.44)
          const roundRest = !!(this.roundTable && this.roundTable.visible);
          if (roundRest) {
            // v2.4 (IMG_1125): 3-4P round table — the Remington rests clearly ON TOP of the centre pedestal,
            // laid across it along X so it is unmistakably visible on the player's turn (it used to sit
            // inside the pedestal cylinder → invisible).
            wp = [swayX, 0.154 + (this._gunFlatY || 0.1) + swayY, 0.0 + pumpOff];
            wr = [0.0, Math.PI / 2 + 0.2, 1.44];
          } else {
            wp = [swayX, (this._gunFlatY || 0.1) + swayY, CIRCLE_WORLD_Z + pumpOff];
            wr = [0.0, 0.24, 1.44 - pumpOff * 0.3]; // v2.3: lies along the circle pointing at the Dealer (±14°)
          }
        }
        // v2.2: smooth swing between poses (table rest ↔ huge pickup ↔ eye-level aim ↔ recoil ↔ self aim)
        if (!this._gunPose) this._gunPose = { p: new THREE.Vector3(wp[0], wp[1], wp[2]), r: { x: wr[0], y: wr[1], z: wr[2] } };
        const gk = 1 - Math.pow(0.00001, dt);
        this._gunPose.p.x += (wp[0] - this._gunPose.p.x) * gk;
        this._gunPose.p.y += (wp[1] - this._gunPose.p.y) * gk;
        this._gunPose.p.z += (wp[2] - this._gunPose.p.z) * gk;
        this._gunPose.r.x += (wr[0] - this._gunPose.r.x) * gk;
        this._gunPose.r.y += (wr[1] - this._gunPose.r.y) * gk;
        this._gunPose.r.z += (wr[2] - this._gunPose.r.z) * gk;
        this.gunPivot.position.copy(this._gunPose.p);
        this.gunPivot.rotation.set(this._gunPose.r.x, this._gunPose.r.y, this._gunPose.r.z);
        this.recoil = Math.max(0, this.recoil - dt * 5.2);
        // BLANK dry-fire twitch: barely a flinch of the receiver (never recoil)
        if (this.dryTwitch > 0) {
          this.gunPivot.position.z += this.dryTwitch * 0.012;
          this.gunPivot.rotation.x -= this.dryTwitch * 0.028;
          this.dryTwitch = Math.max(0, this.dryTwitch - dt * 6.5);
        }
      }
    }
    // shotgun hover/tap highlight: golden ring pulse under the gun + warm emissive lift
    {
      const gunHover = !!(this.hover && this.hover.tipKey === 'shotgun') || this.hoverKey === 'shotgun';
      const canTapGun = isPlay && !this.aimSelect && !st.aim && !revealActive && !!(st.interactive);
      // v2.1: resting remington keeps its realistic dark gunmetal / walnut tones — emissive lifts ONLY on hover
      const want = gunHover && canTapGun ? 1 : 0;
      this._gunHoverAmt = (this._gunHoverAmt || 0) + (want - (this._gunHoverAmt || 0)) * Math.min(1, dt * 10);
      const amt = this._gunHoverAmt;
      const roundRestNow = !!(this.roundTable && this.roundTable.visible);
      if (this.gunRing) {
        this.gunRing.position.set(0, roundRestNow ? 0.164 : 0.047, roundRestNow ? 0.0 : CIRCLE_WORLD_Z);
        const idleRing = canTapGun ? 0.24 + Math.sin(this.time * 3.4) * 0.08 : 0;
        const ringOp = Math.max(amt * 0.85, idleRing);
        this.gunRing.visible = ringOp > 0.01;
        this.gunRing.material.opacity = ringOp;
        const rs = (1 + amt * 0.07 + Math.sin(this.time * 4.2) * 0.015 * (0.3 + amt)) * (roundRestNow ? 1.25 : 1);
        this.gunRing.scale.set(1.0 * rs, 1.0 * rs, 1);
      }
      if (this.gun && this._gunMats && this._gunMats.length) {
        const stA_ = this.state || {};
        const aimLift = this.mode !== 'home' && this.mode !== 'gliding' && this.mode !== 'home-done' && (this.aimSelect || stA_.aim) ? (this.aimSelect ? 1.55 : 1.5) : 1;
        const roundLift = roundRestNow && !this.aimSelect && !stA_.aim ? 1.14 : 1;
        const sc = (1 + amt * 0.05) * aimLift * roundLift;
        if (this._gunBaseScale) this.gun.scale.copy(this._gunBaseScale).multiplyScalar(sc); else this.gun.scale.setScalar(sc);
        for (const m of this._gunMats) {
          const base = (m.userData && m.userData._baseEmissive) || 0;
          const hex = (m.userData && m.userData._baseEmissiveColor) || 0;
          const br = ((hex >> 16) & 255) / 255, bg = ((hex >> 8) & 255) / 255, bb = (hex & 255) / 255;
          try {
            if (amt > 0.002) {
              m.emissive.setRGB(br + (0.62 - br) * amt, bg + (0.44 - bg) * amt, bb + (0.16 - bb) * amt);
              m.emissiveIntensity = base + amt * 0.85;
              m.userData._emissiveLit = true;
            } else if (m.userData._emissiveLit) {
              m.emissive.setHex(hex);
              m.emissiveIntensity = base;
              m.userData._emissiveLit = false;
            }
          } catch (_) {}
        }
      }
    }
    // animate round-transition CRT takeover (sequential HP pips)
    if (this.roundBanner) {
      this._rbTick = (this._rbTick || 0) + 1;
      if (this._rbTick % 2 === 0) {
        this._drawMonitor(st);
        if (this.mode === 'multi' && this.scoreWrap && this.scoreWrap.visible) this._drawScoreboard(st);
      }
    }
    // flicker CRT into the blackout/offline state during R3 danger zone
    if (st.blackout && (st.blackout.player || st.blackout.dealer)) {
      this._boTick = (this._boTick || 0) + 1;
      const sinceBo = now - (this.blackoutAt || now);
      if (sinceBo < 1800 ? this._boTick % 3 === 0 : this._boTick % 24 === 0) this._drawMonitor(st);
    }
    // v2.1 sprite muzzle flash (4-frame strip) + bloom + light
    if (this.muzzleFlash) {
      if (this.flashT > 0) {
        this.flashT -= dt;
        const dur = this.flashDur || 0.1;
        const f = Math.max(0, this.flashT / dur);
        const frame = Math.max(0, Math.min(3, Math.floor((1 - f) * 4)));
        if (this.muzzleFlashFrame !== frame && this.muzzleFlash.material.map) {
          this.muzzleFlashFrame = frame;
          this.muzzleFlash.material.map.offset.x = frame * 0.25;
        }
        this.muzzleFlash.material.opacity = Math.min(1, f * 2.1);
        this.muzzleFlash.material.rotation += dt * 3.5;
        if (this.muzzleBloom) this.muzzleBloom.material.opacity = Math.min(1, f * 1.5) * 0.85;
        if (this.flashLight) this.flashLight.intensity = 72 * f;
      } else if (this.muzzleFlash.visible) {
        this.muzzleFlash.visible = false;
        this.muzzleFlash.material.opacity = 0;
        if (this.muzzleBloom) { this.muzzleBloom.visible = false; this.muzzleBloom.material.opacity = 0; }
        if (this.flashLight) this.flashLight.intensity = 0;
      }
    }
    // v2.1 billowing gunsmoke puffs
    for (let i = this.smokeLive.length - 1; i >= 0; i--) {
      const p = this.smokeLive[i];
      p.age += dt;
      const t = p.age / p.life;
      if (t >= 1) {
        p.sp.visible = false;
        this.smokeLive.splice(i, 1);
        continue;
      }
      p.sp.position.addScaledVector(p.vel, dt);
      p.vel.multiplyScalar(1 - dt * 1.5);
      p.vel.y += dt * 0.1;
      const sc = 0.16 + p.grow * t;
      p.sp.scale.set(sc, sc, 1);
      p.sp.material.opacity = p.peak * Math.sin(Math.min(1, t * 3.4) * Math.PI * 0.5) * (1 - t) * (1 - t * 0.2);
      p.sp.material.rotation += dt * 0.45;
    }
    // v2.1 SHELL REVEAL timeline
    if (this.reveal) this._updateReveal(now);
    // ---------- v2.3 moving table: SUPPLY elevator lifts · movable slabs · waiver · defib · briefcase ----------
    // v3.2 #36579/#36601: the supply crate rides lift R again (v3.0 elevator) — lifts rise for the reveal AND while the
    // crate phase is incoming / waiting / opened. The crate lid stays SEALED while it parks and only opens on tap.
    const crateLiftOn = ['incoming', 'waiting', 'opened'].includes(this.cratePhase);
    if (this.lifts) {
      for (const side of ['L', 'R']) {
        const L = this.lifts[side];
        if (!L) continue;
        // v3.2 #36590: the SUPPLY · YOU crate rides lift R; the dealer-side lift rises with the shell reveal.
        // v3.5 (#38908): from now on the DEALER-side lift (L) ALSO rises with the supply crate phase so the dealer
        // receives round items from its own auto-opening crate (same shared ammo-crate model, no extra memory).
        const up = this.mode !== 'home' && (revealActive || crateLiftOn);
        const prev = L.t;
        let rate = up ? 2.4 : 2.0;
        // QA / speed: crate elevator rise is time-based friendly (0.55s normal, scaled by __BLUFF_QA__.speed)
        if (this.cratePhase === 'incoming') {
          const qa = globalThis.__BLUFF_QA__;
          const qs = qa && typeof qa.speed === 'number' ? Math.max(0.05, qa.speed) : 1;
          rate = 1 / Math.max(0.05, 0.62 * qs); // reach t=1 in ~0.62 s (scaled by QA speed)
        }
        L.t = Math.max(0, Math.min(1, L.t + dt * rate * (up ? 1 : -1)));
        const e = 1 - Math.pow(1 - L.t, 3);
        const running = Math.abs(L.t - prev) > 0.0002;
        const shudder = running ? Math.sin(L.t * Math.PI * 7) * 0.004 : 0;
        L.lift.position.y = L.down + (L.up - L.down) * e + shudder;
        const crateOwnsR = side === 'R' && crateLiftOn;
        const crateOwnsL = side === 'L' && crateLiftOn;
        const ownLidE = crateOwnsR ? (this._crateLidE || 0) : crateOwnsL ? (this._dealerCrateLidE || 0) : Math.max(0, Math.min(1, (L.t - 0.55) / 0.45));
        if (L.lid) {
          // v3.2.2 (#37210): Soviet ammo crate → authored hinges (latch unclasp → −108° lid) instead of the old plate
          if (L.isAmmo) this._poseAmmoCrate(L, ownLidE);
          else if (crateOwnsR) L.lid.rotation.x = -1.45 * (this._crateLidE || 0);
          else L.lid.rotation.x = -1.45 * Math.max(0, Math.min(1, (L.t - 0.55) / 0.45));
        }
        if (L.glow) {
          const lidOpenFrac = ownLidE;
          L.glow.material.opacity = (side === 'R' && crateOwnsR) ? L.t * (0.16 + Math.sin(this.time * 5) * 0.04) * (1 - lidOpenFrac) : L.t * (0.5 + Math.sin(this.time * 5) * 0.12) * (1 - lidOpenFrac);
        }
        if (L.light) L.light.intensity = L.t * 2.0;
        L.grp.visible = !this._caseClean && !(L.hiddenAtRest && L.t < 0.002);
      }
      this.crateRaise = this.lifts.R ? this.lifts.R.t : 0;
      this.crateOpen = this.crateRaise;
      if (this.supplyHatch) {
        if (this.lifts && this.lifts.R && this.lifts.R.isAmmo) {
          // v3.2.3: 소련군 탄약 상자가 피트 뚜껑 역할을 한다 — 예전 사각 해치(플랩)는 열린 채 세워두지 않고
          // 상자가 올라와 있는 동안 숨김 · 상자가 내려가 있을 때만 테이블에 납작히 덮여 있음
          this._hatchOpen = 0;
          this.supplyHatch.rotation.x = 0;
          this.supplyHatch.visible = !this._caseClean && !(this.lifts.R.grp.visible && this.lifts.R.t > 0.004);
        } else {
          // hatch flips open as the SUPPLY elevator rises, closes flush when the lift is down
          const hp = this.lifts.R ? Math.max(0, Math.min(1, (this.lifts.R.t - 0.04) / 0.35)) : 0;
          this._hatchOpen = (this._hatchOpen || 0) + (hp - (this._hatchOpen || 0)) * Math.min(1, dt * 12);
          this.supplyHatch.rotation.x = -1.78 * this._hatchOpen;
          this.supplyHatch.visible = !this._caseClean;
        }
      }
    }
    // v3.1 #35797: slide-in SUPPLY crate (darkness → table centre front · pin spotlight · lid)
    this._updateCrate();
    // v2.5 #31924: tabletop slabs NEVER sink/pulse — the slab stays fixed at homeY forever.
    // Only the small SUPPLY hatch + its lift box rise/fall.
    if (this._slabs && this._slabs.length) {
      for (const sl of this._slabs) sl.position.y = sl.userData.homeY;
    }
    // v2.3 #29631: 8-slot SHELL RACK hinged lid — flips down flush into the table after the reveal
    if (this.rackRig) {
      const R = this.rackRig;
      const tgt = R.target || 0;
      R.open += (tgt - R.open) * Math.min(1, dt * (tgt > R.open ? 10 : 15));
      if (Math.abs(tgt - R.open) < 0.002) R.open = tgt;
      // v2.4 #30957: FLAT RACK — the old hinged lid no longer swings up as a dark bar behind the white slots.
      // The lid is permanently hidden & flush; only the shallow wells + brass dividers show during the reveal.
      if (R.hinge) { R.hinge.rotation.x = 0; R.hinge.visible = false; }
      // at rest ONLY the crisp flat painted 8-slot outline shows — the 3D rack (well/lid/rails) is hidden
      if (R.g) R.g.visible = R.open > 0.02;
    }
    // waiver clipboard + numpad fades away once the duel starts
    if (this.waiver) {
      const wantW = (this.mode === 'home' || this.mode === 'gliding' || this.mode === 'home-done') ? 1 : 0;
      if (this.waiverFade === undefined) this.waiverFade = wantW;
      this.waiverFade += (wantW - this.waiverFade) * Math.min(1, dt * 6);
      this.waiver.visible = this.waiverFade > 0.02;
      // v3.2.3 GC: fade 가 바뀔 때만 traverse (매 프레임 모든 메시 재할당 제거)
      if (this.waiver.visible && (this._waiverApplied === undefined || Math.abs(this._waiverApplied - this.waiverFade) > 0.0008)) {
        this._waiverApplied = this.waiverFade;
        this.waiver.traverse((o) => {
          if (!o.isMesh) return;
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of mats) if (m) m.opacity = this.waiverFade;
        });
      }
    }
    // dealer face-light flash when the calm face snap-swaps to damaged
    if (this.dealerMoodFlash > 0) {
      this.dealerMoodFlash = Math.max(0, this.dealerMoodFlash - dt * 2.4);
      if (this.dealerFaceLight) this.dealerFaceLight.intensity = 20 + this.dealerMoodFlash * 46;
    }
    // v2.5 #32166 · v3.2 #36579/#36610: real cash briefcase reveal — glides out of the deep darkness behind the dealer
    // (ease-out ~1.35 s, pin spotlight tracking) → parks front-centre → tap opens the latch & lid.
    if (this.caseReveal) {
      const cr = this.caseReveal;
      cr.t += dt;
      // v2.8 #34666: self-timed multiplayer beat — auto-open once parked, auto-clear after the reveal
      if (cr.autoOpenAt && cr.ready && cr.arrived && !cr.opened && cr.t >= cr.autoOpenAt) { cr.opened = true; cr.openT = 0; cr.phase = 'open'; }
      const eye = Math.min(1, cr.t / 0.45) * (0.7 + Math.sin(this.time * 9) * 0.16);
      for (let i = 0; i < this.redEyes.length; i++) { const sp = this.redEyes[i]; sp.visible = eye > 0.02; sp.material.opacity = Math.max(0, Math.min(1, eye)); }
      const spotOn = Math.min(1, cr.t / 0.85);
      if (this.caseSpots) {
        const lv = this._caseSpotLevels || { closed: 4, opened: 5.5 };
        const iv = spotOn * (cr.opened ? lv.opened : lv.closed);
        for (let i = 0; i < this.caseSpots.length; i++) this.caseSpots[i].intensity = iv;
      }
      if (this.briefcase && this.briefcase.glow) {
        this.briefcase.glow.position.set(0, 0.62, 0.86);
        this.briefcase.glow.intensity = spotOn * (cr.opened ? 3.0 + Math.sin(this.time * 8) * 0.4 : 0.9);
      }
      const bm = this._briefcaseModel;
      if (bm && cr.ready) {
        bm.g.visible = true;
        const crz = 0.56;
        const groundY = 0.006; // tabletop plane — Box3.min.y lands exactly on the table (no sink, no float)
        if (!cr.opened) {
          if (!cr.arrived) {
            const k = Math.min(1, cr.t / (cr.arriveDur || 1.35));
            const e0 = 1 - Math.pow(1 - k, 3.0); // heavy ease-out glide
            const zStart = -3.35;
            bm.g.position.set(0, groundY, zStart + (crz - zStart) * e0);
            if (k >= 1) {
              cr.arrived = true;
              cr.phase = 'waiting';
              bm.g.position.set(0, groundY, crz);
              const cbA = cr.onArrived;
              if (typeof cbA === 'function') { try { cbA(); } catch (_) {} }
            }
          } else {
            bm.g.position.set(0, groundY, crz);
          }
          if (this.casePin) {
            const bz = bm.g.position.z;
            this.casePin.position.set(0, 3.0, bz - 0.75);
            this.casePin.target.position.set(0, 0.30, bz);
            this.casePin.intensity = spotOn * 58;
          }
          bm.g.rotation.set(0, 0, 0); // dead-front, level, square to the camera
          bm.lidPivot.rotation.x = bm.lidClosed; // fully sealed: no gap, no peeking bills
          if (bm.lidClosedPos) bm.lidPivot.position.copy(bm.lidClosedPos);
        } else { 
          if (this.casePin) {
            this.casePin.position.set(0, 3.0, crz - 0.75);
            this.casePin.target.position.set(0, 0.30, crz);
            this.casePin.intensity = spotOn * 62;
          }
          cr.openT += dt;
          const p = Math.min(1, cr.openT / 0.72);
          const ease = 1 - Math.pow(1 - p, 3.2);
          bm.g.position.set(0, groundY + Math.sin(p * Math.PI) * 0.008, crz);
          bm.g.rotation.set(0, 0, 0);
          // hinge opens smoothly from the sealed 1.52 rad to the upright authored pose (0.03 rad)
          bm.lidPivot.rotation.x = bm.lidClosed * (1 - ease) + bm.lidOpen * ease + Math.sin(p * Math.PI) * 0.04 * (1 - p);
          if (bm.lidClosedPos && bm.lidOpenPos) bm.lidPivot.position.lerpVectors(bm.lidClosedPos, bm.lidOpenPos, ease);
          if (p >= 0.5 && !cr.openedFired) {
            cr.openedFired = true;
            const cb = cr.onOpened;
            if (typeof cb === 'function') { try { cb(); } catch (_) {} }
          }
        }
      } else if (cr.opened && !cr.openedFired) {
        cr.openT += dt;
        if (cr.openT > 0.35) { cr.openedFired = true; const cb = cr.onOpened; if (typeof cb === 'function') { try { cb(); } catch (_) {} } }
      }
      if (cr.autoCloseAt && cr.opened && cr.openT >= cr.autoCloseAt) { this.cancelBriefcase(); }
    }
    // victory briefcase: two eerie red lights in darkness → briefcase slides in & opens
    if (this.briefcase && this.victory) {
      const vb = this.victory; vb.t += dt;
      const t = vb.t;
      const b = this.briefcase;
      const eyeFade = t > vb.dur - 0.5 ? Math.max(0, (vb.dur - t) / 0.5) : 1;
      const eye = Math.min(1, t / 0.5) * (0.78 + Math.sin(t * 9) * 0.2) * eyeFade;
      for (let i = 0; i < this.redEyes.length; i++) { const sp = this.redEyes[i]; sp.visible = eye > 0.01; sp.material.opacity = Math.max(0, eye); }
      if (t >= 0.42) {
        b.g.visible = true;
        const sp = Math.min(1, (t - 0.42) / 0.8);
        const e = 1 - Math.pow(1 - sp, 3);
        b.g.position.set(0.25 + 1.35 * (1 - e), 0.02, -0.62);
        b.g.rotation.y = -0.46 + 0.3 * e;
        const op = Math.min(1, Math.max(0, (t - 1.2) / 0.5));
        b.lidPivot.rotation.x = -op * 1.72;
        b.glow.intensity = op * 2.4 * eyeFade;
        b.cash.visible = op > 0.5;
      }
      if (t >= vb.dur) {
        const done = vb.done;
        this.victory = null;
        b.g.visible = false; b.glow.intensity = 0;
        for (let i = 0; i < this.redEyes.length; i++) { this.redEyes[i].visible = false; this.redEyes[i].material.opacity = 0; }
        if (typeof done === 'function') { try { done(); } catch (_) {} }
      }
    }
    // shell physics
    for (let i = this.shells.length - 1; i >= 0; i--) {
      const sh = this.shells[i];
      sh.life -= dt;
      if (!sh.rest) {
        sh.vel.y -= 4.8 * dt;
        sh.obj.position.addScaledVector(sh.vel, dt);
        sh.obj.rotation.x += sh.spin.x * dt;
        sh.obj.rotation.y += sh.spin.y * dt;
        sh.obj.rotation.z += sh.spin.z * dt;
        const roundFloor = !!(this.roundTable && this.roundTable.visible);
        const floorY = roundFloor ? 0.047 : 0.035;
        if (roundFloor) {
          // v2.4 (IMG_1125): spent shells stay on the round felt (never fall to the floor) and bounce back from the rim
          const rr = Math.hypot(sh.obj.position.x, sh.obj.position.z);
          if (rr > 1.34) { sh.obj.position.x *= 1.34 / rr; sh.obj.position.z *= 1.34 / rr; sh.vel.x *= -0.25; sh.vel.z *= -0.25; }
        } else {
          // v2.5 #31966: solo square table — hard clamp inside the tabletop rail (never floats off the table edge)
          const xMax = 0.76, zMin = -1.46, zMax = 1.46;
          if (sh.obj.position.x > xMax) { sh.obj.position.x = xMax; sh.vel.x = -Math.abs(sh.vel.x) * 0.28; }
          if (sh.obj.position.x < -xMax) { sh.obj.position.x = -xMax; sh.vel.x = Math.abs(sh.vel.x) * 0.28; }
          if (sh.obj.position.z > zMax) { sh.obj.position.z = zMax; sh.vel.z = -Math.abs(sh.vel.z) * 0.28; }
          if (sh.obj.position.z < zMin) { sh.obj.position.z = zMin; sh.vel.z = Math.abs(sh.vel.z) * 0.28; }
        }
        if (sh.obj.position.y <= floorY) {
          sh.obj.position.y = floorY;
          if (!sh.dropped) {
            sh.dropped = true;
            try { this.onShellDrop && this.onShellDrop(); } catch (_) {}
          }
          if (Math.abs(sh.vel.y) < 0.6) {
            sh.rest = true;
            sh.obj.rotation.x = Math.PI / 2;
          } else {
            sh.vel.y = -sh.vel.y * 0.34;
            sh.vel.x *= 0.55;
            sh.vel.z *= 0.55;
            sh.spin.multiplyScalar(0.45);
          }
        }
      }
      if (sh.life <= 0) {
        this.scene.remove(sh.obj);
        this.shells.splice(i, 1);
      }
    }
    // ---------- dealer / seat figures ----------
    const dealerMove = (fig) => {
      if (!fig || !fig.visible) return;
      if (fig.userData.baseY === undefined) {
        fig.userData.baseY = fig.position.y;
        fig.userData.baseZ = fig.position.z;
      }
      const isFlinch = this.flinch > 0.001 && (this.flinchWho === 'dealer' || this.flinchWho === fig.userData.seatId);
      const ay = fig.userData.animY || 0, az = fig.userData.animZ || 0, arx = fig.userData.animRotX || 0, arz = fig.userData.animRotZ || 0;
      fig.position.y = fig.userData.baseY + Math.sin(this.time * 1.25) * 0.012 + ay;
      fig.position.z = fig.userData.baseZ + az;
      fig.rotation.x = Math.sin(this.time * 0.8) * 0.012 + arx;
      fig.rotation.z = arz;
      if (isFlinch) {
        fig.position.z = fig.userData.baseZ + az - this.flinch * 0.16;
        fig.rotation.x -= this.flinch * 0.28;
        fig.rotation.z = arz + Math.sin(this.flinch * 20) * 0.04 * this.flinch;
      }
      // real gloved hands slide inward together when the dealer is handcuffed; while the dealer handles
      // the shotgun they reach forward to grip the stock & forend
      if (fig.userData.hands) {
        let cuffed = !!(fig === this.dealer && this.state && this.state.cuffed);
        let hm = fig === this.dealer && this.dealerGun && this.dealerGun.visible ? (this.dealerGunAnim && this.dealerGunAnim.mode) : null;
        if (!hm && fig === this.dealer && this.dealerPropAnim) hm = 'grab';
        if (this._qaPose && fig === this.dealer) {
          const qm = { idle: null, grab: 'grab', holdgun: 'hold', load: 'pump', aimplayer: 'raise', aimself: 'self', cuffed: null }[this._qaPose];
          hm = qm || null;
          cuffed = this._qaPose === 'cuffed';
          if (fig.userData.viba) this.dealerGun.visible = !!(this._qaPose === 'aimplayer' || this._qaPose === 'aimself' || this._qaPose === 'load' || this._qaPose === 'holdgun');
        }
        const kk = Math.min(1, dt * 7.5);
        // v2.2 #28286/#28295/#28413: relaxed palm-down resting hands on the far table edge (knuckles up,
        // fingers gently drooping), cuffed hands neatly together, and natural inward vertical grip
        // on the stock & pump forend while the dealer holds the shotgun (zero palm-up platter poses).
        fig.userData.hands.forEach((h, i) => {
          const tp = fig.userData.viba ? this._vibaHandPose(i, hm, cuffed) : this._handPose(i, hm, cuffed);
          h.position.x += (tp.x - h.position.x) * kk;
          h.position.y += (tp.y - h.position.y) * kk;
          h.position.z += (tp.z - h.position.z) * kk;
          if (!h.quaternion) h.quaternion = tp.q.clone();
          h.quaternion.slerp(tp.q, kk);
        });
      }
    };
    // solo Dealer death/revive state machine (v2.1: fall/slump below the far table edge)
    if (this.dealer && this.mode !== 'multi') {
      const a = this.dealerAnim;
      const ud = this.dealer.userData;
      if (a.mode === 'down') {
        a.t += dt;
        const p = Math.min(1, a.t / a.dur);
        const e = p * p * (3 - 2 * p);
        ud.animY = -e * 1.55 + Math.sin(p * Math.PI) * 0.16;
        ud.animZ = -e * 0.45;
        ud.animRotX = -e * 0.95 + Math.sin(p * Math.PI) * 0.22;
        ud.animRotZ = Math.sin(p * Math.PI * 2) * 0.07 * (1 - p);
        if (p >= 1) {
          if (a.stayDown) {
            a.mode = 'ko';
            this.dealer.visible = false;
          } else {
            a.mode = 'wait';
            a.t = 0;
            a.dur = 0.8; // v2.4 #30979: 0.8 s eerie silence under the table before rising back
            this.dealer.visible = false;
          }
        }
      } else if (a.mode === 'wait') {
        a.t += dt;
        if (a.t >= a.dur) {
          a.mode = 'rise';
          a.t = 0;
          a.dur = 1.35;
          this.dealer.visible = true;
        }
      } else if (a.mode === 'rise') {
        a.t += dt;
        const p = Math.min(1, a.t / a.dur);
        const e = 1 - Math.pow(1 - p, 2.2);
        ud.animY = -1.55 * (1 - e);
        ud.animZ = -0.45 * (1 - e);
        ud.animRotX = -0.95 * (1 - e) + Math.sin(p * Math.PI) * 0.08;
        ud.animRotZ = Math.sin(this.time * 9) * 0.016 * (1 - p);
        if (p >= 1) {
          a.mode = 'idle';
          a.t = 0;
          ud.animY = 0; ud.animZ = 0; ud.animRotX = 0; ud.animRotZ = 0;
        }
      } else if (a.mode === 'up') {
        a.t += dt;
        const p = Math.min(1, a.t / a.dur);
        const e = 1 - Math.pow(1 - p, 2);
        this.dealer.visible = true;
        ud.animY = -1.55 * (1 - e);
        ud.animZ = -0.45 * (1 - e);
        ud.animRotX = -0.95 * (1 - e);
        ud.animRotZ = 0;
        if (p >= 1) {
          a.mode = 'idle';
          a.t = 0;
          ud.animY = 0; ud.animZ = 0; ud.animRotX = 0; ud.animRotZ = 0;
        }
      }
      dealerMove(this.dealer);
      // dealer shotgun poses: raise / self / pump
      if (this.dealerGun) {
        const ga = this.dealerGunAnim;
        if (this._qaPose) {
          // QA forced pose (7-pose screenshot gate): static gun pose, no auto-hide
          const qgm = { aimplayer: 'raise', aimself: 'self', load: 'pump', holdgun: 'hold' }[this._qaPose];
          if (qgm) { const gp = this._dealerGunPose(qgm, 0); this.dealerGun.position.set(gp.x, gp.y, gp.z); this.dealerGun.rotation.set(gp.rx, gp.ry, gp.rz); this.dealerGun.scale.setScalar(gp._s || 1.4); }
        } else if (!ga || ga.mode === 'idle' || !this.dealer.visible) {
          this.dealerGun.visible = false;
        } else {
          ga.t += dt;
          const p = Math.min(1, ga.t / ga.dur);
          const g = this.dealerGun;
          g.visible = true;
          if (ga.mode === 'raise') {
            // v2.4 #30968: snaps up quickly (≈0.4 s) and holds DEAD STRAIGHT toward the player camera
            const e = 1 - Math.pow(1 - Math.min(1, p * 4.5), 2.4);
            const settle = p > 0.3 ? Math.sin(this.time * 1.7) * 0.006 : 0;
            const gp0 = this._dealerGunPose('raise', 0);
            g.scale.setScalar(gp0._s || 1.7);
            g.position.set(gp0.x, gp0.y - 0.22 * (1 - e) + settle * 0.4, gp0.z - 0.3 * (1 - e));
            g.rotation.set(gp0.rx + settle, gp0.ry, gp0.rz + Math.sin(this.time * 2.1) * 0.008);
            if (this.dealer) { this.dealer.rotation.x += 0.05 * e; this.dealer.position.z += 0.05 * e; } // subtle forward lean
            if (p >= 1) this.dealerGunAnim = { mode: 'idle', t: 0, dur: 0 };
          } else if (ga.mode === 'self') {
            // v2.4 #30968: 180° back under the Dealer's own jaw, muzzle tilted sharply UP into the face
            const tr = Math.sin(this.time * 57) * 0.009 + Math.sin(this.time * 89) * 0.004;
            const gp0 = this._dealerGunPose('self', 0);
            const e = 1 - Math.pow(1 - Math.min(1, p * 4.5), 2.4);
            g.scale.setScalar(gp0._s || 1.4);
            g.position.set(gp0.x + tr * 0.4, gp0.y - 0.2 * (1 - e), gp0.z + 0.1 * (1 - e));
            g.rotation.set(gp0.rx + tr * 0.5, gp0.ry, gp0.rz + tr);
            if (this.dealer) { this.dealer.rotation.x -= 0.035 * e; } // leans back away from the muzzle
            if (p >= 1) this.dealerGunAnim = { mode: 'idle', t: 0, dur: 0 };
          } else if (ga.mode === 'pump') {
            // horizontal chest-level pump rack along the forward axis: 찰칵!
            const slide = Math.sin(Math.min(1, p * 1.7) * Math.PI) * 0.1;
            const gp0 = this._dealerGunPose('pump', slide);
            g.scale.setScalar(gp0._s || 1.7);
            g.position.set(gp0.x, gp0.y, gp0.z);
            g.rotation.set(gp0.rx, gp0.ry, gp0.rz);
            if (p >= 1) this.dealerGunAnim = { mode: 'idle', t: 0, dur: 0 };
          } else if (ga.mode === 'return') {
            // v2.4: self-shot keeps the aimself pose at the blast (same as 'self')
            const gp0 = this._dealerGunPose('return', 0);
            g.scale.setScalar(gp0._s || 1.4);
            g.position.set(gp0.x, gp0.y, gp0.z);
            g.rotation.set(gp0.rx, gp0.ry, gp0.rz);
            if (p >= 1) this.dealerGunAnim = { mode: 'idle', t: 0, dur: 0 };
          }
        }
      }
      // v2.4 #30968: warm emissive lift on the dealer's gun while it is raised (dark gunmetal must read against the void)
      if (this.dealerGun && this._dgMats && this._dgMats.length) {
        const lit = !!this.dealerGun.visible;
        if (lit !== this._dgLit) {
          this._dgLit = lit;
          for (const m of this._dgMats) {
            m.emissive.setHex(lit ? 0x9a6a36 : (m.userData._bC || 0));
            m.emissiveIntensity = (m.userData._bE || 0) + (lit ? 1.15 : 0);
          }
          if (this.dealerGunLight) this.dealerGunLight.intensity = lit ? 2.2 : 0;
        }
      }
      // v2.1 STRICT: ONLY ONE shotgun mesh visible at a time — the tabletop gun hides while the dealer holds theirs
      // v2.7 #33840: while the dealer holds the gun, the first-person gun is pinned to its rest pose — when the
      // dealer's gun lowers & hides, the player's shotgun reappears FLAT ON THE TABLE CENTER (never a camera-close snap).
      if (this.gunPivot) {
        const dealerHolding = !!(this.dealerGun && this.dealerGun.visible);
        this.gunPivot.visible = !dealerHolding && !this._caseClean;
        if (dealerHolding) { this.gunYaw = 0; this.gunTargetYaw = 0; this.gunPitch = 0; this.gunTargetPitch = 0; this.recoil = 0; }
      }
      if (this._caseClean) {
        // v2.7 #33875: settlement spotlight — ONLY the cash briefcase on the table (no shotgun, crates, monitors, dealer)
        if (this.gunPivot) this.gunPivot.visible = false;
        if (this.dealerGun) this.dealerGun.visible = false;
        if (this.dealer) this.dealer.visible = false;
        if (this.scoreWrap) this.scoreWrap.visible = false;
        if (this.monitorWrap) this.monitorWrap.visible = false;
        if (this.lifts) for (const k in this.lifts) { if (this.lifts[k] && this.lifts[k].grp) this.lifts[k].grp.visible = false; }
        if (this.rackRig && this.rackRig.g) this.rackRig.g.visible = false;
        for (const g of this.trayGroups || []) g.visible = false;
      } else if (this.scoreWrap && this.mode === 'multi' && this.seats && this.seats.length > 1) { this.scoreWrap.visible = true; if (this.scoreLight) this.scoreLight.visible = true; }
      else if (this.scoreWrap) { this.scoreWrap.visible = false; if (this.scoreLight) this.scoreLight.visible = false; }
      // v2.2 #28513/#28519: rigged 1st-person arms + Remington during express/aim/shot beats
      if (this.fpsRig) {
        const stt = this.state || {};
        const express = !!(stt.aim || this.aimSelect) && this.mode !== 'home' && this.mode !== 'gliding' && this.mode !== 'home-done';
        if (this.fpsShowT > 0) this.fpsShowT = Math.max(0, this.fpsShowT - dt);
        const show = express || this.fpsShowT > 0.001;
        this.fpsRig.visible = show;
        if (this.fpsMixer) {
          if (express && !this.fpsAction) this._fpsPlay('idle');
          if (express && this.fpsAction === 'shot' && this.fpsShowT <= 0.001 && this.fpsCur && this.fpsCur.time >= (this.fpsCur.getClip().duration - 0.02)) this._fpsPlay('idle');
          this.fpsMixer.update(dt);
        }
        if (show) {
          // strictly ONE shotgun: tabletop gun + its contact shadow hide while the rig is up
          if (this.gunPivot) this.gunPivot.visible = false;
          if (this.gunRestShadow) this.gunRestShadow.visible = false;
          const holder = this.fpsHolder;
          const selfA = !!(stt.aim === 'self' && !this.aimSelect);
          const rec = this.recoil || 0;
          if (holder) {
            // calibrated so the Remington points straight down -Z (forward) in camera space
            holder.rotation.set(this._fpsCal.rx, this._fpsCal.ry, this._fpsCal.rz);
            holder.scale.setScalar(this._fpsCal.sc);
            if (selfA) {
              this.fpsRig.position.set(0.30, -0.26, -0.40);
              this.fpsRig.rotation.set(0.05, Math.PI - 0.06 + Math.sin(this.time * 55) * 0.012, 0.12 + Math.sin(this.time * 61) * 0.02);
            } else if (this.aimSelect) {
              this.fpsRig.position.set(0.27 + Math.sin(this.time * 1.15) * 0.006, -0.27 + Math.cos(this.time * 0.86) * 0.005, -0.40);
              this.fpsRig.rotation.set(0.16, 0.24, 0.44);
            } else {
              this.fpsRig.position.set(0.17, -0.24 - rec * 0.02, -0.34 + rec * 0.14);
              this.fpsRig.rotation.set(0.04 + rec * 0.34, 0.04, 0.05 + rec * 0.2);
            }
          }
        }
      }
      // v2.2 #28532: soft contact shadow only while the shotgun lies flat at rest on the felt
      if (this.gunRestShadow) {
        const stt = this.state || {};
        this.gunRestShadow.visible = this.mode !== 'home' && this.mode !== 'gliding' && this.mode !== 'home-done' && !this.aimSelect && !stt.aim && !(this.dealerGun && this.dealerGun.visible) && !(this.reveal && this.reveal.active);
      }
      // v2.2 #28352 (m_01): magnifier shell peek close-up floating beside the chamber
      if (this.peekAnim) {
        const pa = this.peekAnim; pa.t += dt;
        const mesh = pa.kind === 'L' ? this._peekMeshL : this._peekMeshB;
        if (mesh && this.camera) {
          const p = Math.min(1, pa.t / pa.dur);
          const env = Math.sin(Math.min(1, p * 2.4) * Math.PI * 0.5) * (1 - Math.max(0, (p - 0.7) / 0.3));
          const fwd = this._peekFwd || (this._peekFwd = new THREE.Vector3());
          const right = this._peekRight || (this._peekRight = new THREE.Vector3());
          const upv = this._peekUp || (this._peekUp = new THREE.Vector3());
          this.camera.getWorldDirection(fwd);
          right.crossVectors(fwd, this.camera.up).normalize();
          upv.crossVectors(right, fwd).normalize();
          mesh.position.copy(this.camera.position).addScaledVector(fwd, 0.86).addScaledVector(right, 0.24).addScaledVector(upv, -0.06 + Math.sin(this.time * 2) * 0.008);
          mesh.rotation.set(0.55 + Math.sin(this.time * 1.2) * 0.1, this.time * 1.1, 0.25);
          mesh.scale.setScalar(0.55 + 0.55 * env);
          mesh.visible = env > 0.02;
        }
        if (pa.t >= pa.dur) {
          if (this._peekMeshL) this._peekMeshL.visible = false;
          if (this._peekMeshB) this._peekMeshB.visible = false;
          this.peekAnim = null;
        }
      }
      // dealer acting props — v2.5 #32041: 8 distinct item-use motions at 0.9~1.2 s tempo
      if (this.dealerPropAnim) {
        const pa = this.dealerPropAnim;
        pa.t += dt;
        const p = Math.min(1, pa.t / pa.dur);
        const prop = (this.dealerProps && this.dealerProps[pa.key]) || (pa.key === 'magnifier' ? this.dealerMagnifier : pa.key === 'saw' ? this.dealerSaw : null);
        if (prop) {
          prop.visible = true;
          const e = Math.sin(p * Math.PI);
          const rise = Math.min(1, p * 3.2) * Math.min(1, (1 - p) * 3.2);
          if (pa.key === 'magnifier') {
            // 돋보기 — raises to the eye and inspects the chamber
            prop.position.set(0.12 + 0.04 * rise, 0.34 + 0.42 * rise, 1.18 + 0.16 * rise);
            prop.rotation.set(-0.3 + rise * 0.5, Math.sin(this.time * 2.6) * 0.42, rise * 0.2);
          } else if (pa.key === 'saw') {
            // 쇠톱 — drags across the barrel to saw it down
            prop.position.set(0.4 - rise * 0.42 + Math.sin(p * Math.PI * 6) * 0.03, 0.46 + 0.12 * rise, 1.24);
            prop.rotation.set(0.22, 0.4 + Math.sin(this.time * 9) * 0.18, 0.3 + rise * 0.25);
          } else if (pa.key === 'drink') {
            // 음료 캔 — lifts the can, tilts it and gulps (v3.5.5 #42114: y 0.56 + 0.32·rise so the smaller can still reaches the mouth)
            prop.position.set(0.03, 0.56 + 0.32 * rise, 1.16 + 0.06 * rise);
            prop.rotation.set(-rise * 1.15, 0.2, 0.08 * rise);
          } else if (pa.key === 'cuffs') {
            // 수갑 — holds the cuffs up and snaps them shut
            prop.position.set(0.05, 0.46 + 0.2 * rise, 1.22 + 0.1 * rise);
            prop.rotation.set(0.1, Math.sin(this.time * 3.2) * 0.35 * (1 - p * 0.5), 0.25 * rise);
          } else if (pa.key === 'charge') {
            // 충전팩 — brings the medkit to the chest, recovery glow
            prop.position.set(-0.02, 0.5 + 0.18 * rise, 1.18 + 0.06 * rise);
            prop.rotation.set(-0.2 * rise, Math.sin(this.time * 2.4) * 0.2, 0.05);
            if (this.dealerFaceLight && rise > 0.5) this.dealerFaceLight.color.setHex(0x9fe6b0);
          } else if (pa.key === 'invert') {
            // 반전기 — presses the big switch down
            prop.position.set(0.03, 0.46 + 0.14 * rise, 1.22 + 0.04 * rise);
            prop.rotation.set(0.15 * rise, 0.25, 0);
          } else if (pa.key === 'phone') {
            // 예언폰 — raises the handset to the ear and listens
            prop.position.set(0.16, 0.54 + 0.34 * rise, 1.04 + 0.02 * rise);
            prop.rotation.set(0.1, -0.5, 0.25 * rise);
          } else if (pa.key === 'steal') {
            // 스틸칩 — reaches out toward the player's tray and snatches a chip
            prop.position.set(0.08 + 0.1 * e, 0.5 + 0.06 * rise, 1.2 + 0.26 * e);
            prop.rotation.set(0.2, 0.4 * e, 0.1);
          }
        }
        if (p >= 1) {
          if (prop) prop.visible = false;
          if (pa.key === 'charge' && this.dealerFaceLight) this.dealerFaceLight.color.setHex(0xffd4ad);
          this.dealerPropAnim = null;
        }
      } else if (this.dealerProps) {
        const dpv = this._dealerPropList || (this._dealerPropList = Object.values(this.dealerProps));
        for (let i = 0; i < dpv.length; i++) { const g = dpv[i]; if (g) g.visible = false; }
      }
    }
    if (this.seatFigures) this.seatFigures.forEach(dealerMove);
    if (this.flinch > 0) this.flinch = Math.max(0, this.flinch - dt * 3.4);

    // hover / selected / pulse item scales
    if (this.hover && this.mode !== 'home') {
      this._tipTick = (this._tipTick || 0) + 1;
      if (this._tipTick % 3 === 0) this._emitHover();
    }
    this._dealingNow = false;
    for (const g of this.raycastTargets) {
      const ud = g.userData;
      if (!ud || !ud.itemKey) continue;
      if (ud.dealT > 0) {
        this._dealingNow = true;
        // v2.9.1 #35149: staggered launch — the item waits hidden at the crate mouth until its turn
        const from = ud.dealFrom || new THREE.Vector3(0, 0.34, 1.02);
        if (ud.dealDelay > 0) {
          ud.dealDelay = Math.max(0, ud.dealDelay - dt);
          g.position.copy(from);
          g.scale.setScalar(0.02);
          if (ud.ring) ud.ring.material.opacity = 0;
          continue;
        }
        // item flies out of the open supply hatch and arcs into its tabletop slot
        ud.dealT = Math.max(0, ud.dealT - dt * 2.1);
        const p = 1 - ud.dealT;
        const e = 1 - Math.pow(1 - p, 2.2);
        const base = ud.basePos || new THREE.Vector3(0, ud.baseY, 0);
        g.position.x = from.x + (base.x - from.x) * e;
        g.position.z = from.z + (base.z - from.z) * e;
        g.position.y = base.y + Math.sin(p * Math.PI) * 0.3;
        g.scale.setScalar(0.45 + 0.55 * e);
        g.rotation.y = (1 - e) * 3.5;
        if (ud.ring) ud.ring.material.opacity = 0;
        if (ud.dealT === 0 && !ud._landFired) {
          // touchdown — the exact frame the item settles into its slot
          ud._landFired = true;
          try { this.onDealLand(ud.itemKey, ud.tipOwner || null, ud.slotIndex); } catch (_) {}
          setTimeout(() => { try { if (g && g.userData) g.userData._landFired = false; } catch (_) {} }, 30);
        }
        continue;
      }
      const isMine = ud.tipOwner === 'player';
      const sel = !!(isMine && this.selectedItemKey && ud.itemKey === this.selectedItemKey);
      const stealHi = !!(this.stealPick && !isMine && ud.itemKey !== 'steal');
      const targetScale = sel ? 1.2 : ud.hover ? 1.16 : stealHi ? 1.08 : 1.0;
      const cur = g.scale.x;
      let next = cur + (targetScale - cur) * Math.min(1, dt * 14);
      if (ud.pulse) {
        next += Math.sin((1 - ud.pulse) * Math.PI) * 0.22;
        ud.pulse = Math.max(0, ud.pulse - dt * 2.6);
      }
      g.scale.setScalar(next);
      if (ud.led) {
        if (ud.ledT > 0) {
          ud.ledT = Math.max(0, ud.ledT - dt * 1.15);
          ud.led.visible = true;
          const bl = 0.45 + 0.55 * Math.abs(Math.sin(this.time * 26));
          ud.led.material.opacity = Math.min(1, ud.ledT * 2.2) * bl;
        } else if (ud.led.visible) ud.led.visible = false;
      }
      const base = ud.basePos;
      if (base) {
        g.position.x = base.x;
        g.position.z = base.z;
      }
      g.position.y = ud.baseY + Math.sin(this.time * 2 + (ud.baseY * 17)) * 0.004 + (ud.hover ? 0.025 : 0) + (sel ? 0.05 + Math.sin(this.time * 6.5) * 0.008 : 0) + (stealHi ? 0.02 + Math.sin(this.time * 5.5 + (base ? base.x * 8 : 0)) * 0.006 : 0);
      g.rotation.y = isMine ? Math.sin(this.time * 0.8 + (base ? base.x * 9 : 0)) * 0.04 : Math.sin(this.time * 0.6 + (base ? base.z * 9 : 0)) * 0.03;
      if (ud.ring) ud.ring.material.opacity = sel ? 1.0 : stealHi ? 0.82 + Math.sin(this.time * 5.5 + (base ? base.x * 8 : 0)) * 0.18 : ud.hover ? 1.0 : isMine ? 0.42 : 0.2;
      if (ud.ring) ud.ring.material.color.set(sel || ud.hover ? 0xffe9bd : stealHi ? 0xffb63c : isMine ? 0xf2c46d : 0xc25a5a);
    }

    // dust drift
    if (this.dust) this.dust.rotation.y += dt * 0.02;
    // monitor flicker
    if (this.monitorLight) {
      this.monitorLight.intensity = 0.42 + Math.sin(this.time * 9.3) * 0.05 + Math.random() * 0.04;
    }
    // heal green glow pulse
    if (this.screenGlow > 0) {
      this.screenGlow = Math.max(0, this.screenGlow - dt * 1.8);
      this.spotWarm.color.setRGB(1.0, 0.84 + this.screenGlow * 0.1, 0.64 + this.screenGlow * 0.25);
    }

    // #31638: shadow map refresh at reduced frame rate (lights are static; moving gun/dealer shadows stay smooth enough)
    // v3.2.3: profile.shadowEvery (high 3 · balanced 4 · low 6) + 유휴(idle) 프레임 스킵 —
    //   동적 요소(상자 · 탄피 공개 · 돈가방 · 아이템 모션 · 딜러 낙하/기상 · 조준 · 아이템 거래/발사)가 없으면
    //   정적 그림자 맵을 다시 그리지 않는다 (47 캐스터 × 그림자 패스 절약). 24프레임마다 안전 갱신.
    let shellMoving = false;
    for (let i = 0; i < this.shells.length; i++) { if (!this.shells[i].rest) { shellMoving = true; break; } }
    const shadowDyn = this.cratePhase !== 'hidden' || revealActive || !!this.caseReveal || !!this.victory || !!(this.itemRig && this.itemRig.active)
      || (this.dealerAnim && this.dealerAnim.mode !== 'idle') || !!this.dealerPropAnim || !!this.selectedItemKey || !!this.hover || !!this.stealPick || !!this.aimSelect
      || !!(this.state && this.state.aim) || this.flinch > 0 || this.recoil > 0 || !!this._dealingNow || !!(this.pendingDeals && this.pendingDeals.length) || shellMoving;
    this._shadowTick = (this._shadowTick || 0) + 1;
    const shadowEvery = (this._qualityParams && this._qualityParams.shadowEvery) || 3;
    const wasDynShadow = !!this._wasDynShadow;
    this._wasDynShadow = shadowDyn;
    if (shadowDyn ? (!wasDynShadow || this._shadowTick % shadowEvery === 0) : (this._shadowTick % 24 === 0)) {
      if (this.renderer && this.renderer.shadowMap) this.renderer.shadowMap.needsUpdate = true;
    }
    this.renderer.render(this.scene, this.camera);
  }

  // v2.7 #33930: brief seat-slot highlight on the shared scoreboard (multiplayer item use: actor & target)
  seatFlash(id, kind = 'item') {
    if (!id) return;
    this._seatFxMap = this._seatFxMap || {};
    this._seatFxMap[id] = { kind, t0: performance.now() };
    this._scoreSig = '';
    try { this._drawScoreboard(this.state || {}); } catch (_) {}
  }

  // v2.7 QA: briefcase geometry & leak metrics (read-only, never shown in UI)
  qaInfo() {
    const out = { defibPlays: 0, defibAnim: null, defibPos: null,
      // v3.4 room theme × lighting mood state
      room: { active: this.roomThemeActive || 'basement', requested: this._roomThemeId(), fallback: !!this.roomThemeFallback, low: this.qualityProfile === 'low', loaded: this._roomThemeCache ? Object.keys(this._roomThemeCache) : [] },
      mood: this._activeMood || 'tungsten',
      gunPivotVisible: !!(this.gunPivot && this.gunPivot.visible), dealerGunVisible: !!(this.dealerGun && this.dealerGun.visible),
      dealerGunMode: this.dealerGunAnim ? this.dealerGunAnim.mode : null,
      gunYaw: +Number(this.gunYaw || 0).toFixed(3), gunPos: this.gunPivot ? { x: +this.gunPivot.position.x.toFixed(2), y: +this.gunPivot.position.y.toFixed(2), z: +this.gunPivot.position.z.toFixed(2) } : null };
    try {
      out.mem = { geometries: this.renderer.info.memory.geometries, textures: this.renderer.info.memory.textures, children: this.scene ? this.scene.children.length : -1,
        calls: this.renderer.info.render.calls };
    } catch (_) {}
    // v3.5 (#38908): supply-crate elevator state for QA — player crate (R) + dealer crate (L)
    try {
      const lidAngle = (L, q0) => {
        if (!L || !L.lid || !q0) return null;
        try { return +L.lid.quaternion.angleTo(q0).toFixed(3); } catch (_) { return null; }
      };
      const R = this.lifts && this.lifts.R, L = this.lifts && this.lifts.L;
      const lbox = (lift) => {
        if (!lift || !lift.box) return null;
        try {
          const b = new THREE.Box3().setFromObject(lift.box);
          return { minX: +b.min.x.toFixed(3), maxX: +b.max.x.toFixed(3), minY: +b.min.y.toFixed(3), maxY: +b.max.y.toFixed(3), minZ: +b.min.z.toFixed(3), maxZ: +b.max.z.toFixed(3) };
        } catch (_) { return null; }
      };
      out.crate = {
        phase: this.cratePhase,
        R: R ? { t: +R.t.toFixed(3), y: +R.lift.position.y.toFixed(3), lidE: +Number(this._crateLidE || 0).toFixed(3), lidAngle: lidAngle(R, R.lidQ0), isAmmo: !!R.isAmmo, visible: !!R.grp.visible, box: lbox(R) } : null,
        L: L ? { t: +L.t.toFixed(3), y: +L.lift.position.y.toFixed(3), lidE: +Number(this._dealerCrateLidE || 0).toFixed(3), lidAngle: lidAngle(L, L.lidQ0), isAmmo: !!L.isAmmo, visible: !!L.grp.visible, box: lbox(L) } : null,
      };
    } catch (_) {}
    try {
      const bm = this._briefcaseModel;
      if (bm && bm.g.visible) {
        const box = new THREE.Box3().setFromObject(bm.g);
        out.briefcase = { minY: +box.min.y.toFixed(4), maxY: +box.max.y.toFixed(4), minX: +box.min.x.toFixed(3), maxX: +box.max.x.toFixed(3), minZ: +box.min.z.toFixed(3), maxZ: +box.max.z.toFixed(3),
          pos: { x: +bm.g.position.x.toFixed(3), y: +bm.g.position.y.toFixed(3), z: +bm.g.position.z.toFixed(3) }, rotY: +bm.g.rotation.y.toFixed(3),
          lidRotX: +bm.lidPivot.rotation.x.toFixed(3), lidClosed: bm.lidClosed, lidPos: bm.lidPivot.position ? { x:+bm.lidPivot.position.x.toFixed(3), y:+bm.lidPivot.position.y.toFixed(3), z:+bm.lidPivot.position.z.toFixed(3) } : null, lidKids: bm.lidPivot.children ? bm.lidPivot.children.map((c)=>{ const bx=new THREE.Box3().setFromObject(c); return { n:c.name, sz:[+(bx.max.x-bx.min.x).toFixed(2), +(bx.max.y-bx.min.y).toFixed(2), +(bx.max.z-bx.min.z).toFixed(2)], cy:+((bx.min.y+bx.max.y)/2).toFixed(2) }; }) : [], wrapKids: bm.wrap.children.length, clean: !!this._caseClean,
          traysVisible: (this.trayGroups || []).filter((g) => g.visible).length, shells: (this.shells || []).length };
      }
    } catch (_) {}
    return out;
  }

  dispose() {
    this.destroyed = true;
    this._roomThemeCache = null;
    this._roomThemeLoads = null;
    cancelAnimationFrame(this._raf);
    if (this._cleanup) this._cleanup();
    // v3.2.3: 백투백 재진입 최적화 + 누수 0 —
    //  · GLB 캐시(MODELS_BY_KEY · ITEM_SKIN_CACHE · itemRig holder)의 공유 geometry/material/texture 는 유지
    //    (예전에는 공유 캐시까지 dispose 해서 다음 판에서 텍스처 재업로드·셰이더 재컴파일 히치가 났다)
    //  · 이 씬이 직접 만든 것(캔버스 텍스처 · clone 된 머티리얼 · 임시 geometry · 스프라이트)만 dispose
    //  · __BS_SCENES__ QA 배열에서 제거 + 큰 참조 null 처리 → JS 힙 평탄
    try {
      const sharedGeos = new Set(), sharedMats = new Set(), sharedTexs = new Set();
      const markShared = (root) => {
        if (!root || !root.traverse) return;
        root.traverse((o) => {
          if (o.geometry) sharedGeos.add(o.geometry);
          const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
          for (const m of mats) {
            if (!m) continue;
            sharedMats.add(m);
            for (const k of ['map', 'emissiveMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'alphaMap', 'envMap', 'lightMap', 'specularMap', 'bumpMap', 'clearcoatMap', 'sheenColorMap']) {
              if (m[k]) sharedTexs.add(m[k]);
            }
          }
        });
      };
      const keyCache = (MODELS_BY_KEY && typeof MODELS_BY_KEY === 'object') ? MODELS_BY_KEY : {};
      for (const k of Object.keys(keyCache)) markShared(keyCache[k]);
      for (const k of Object.keys(ITEM_SKIN_CACHE)) {
        const v = ITEM_SKIN_CACHE[k];
        if (v && typeof v.then === 'function') v.then(markShared).catch(() => {}); else markShared(v);
      }
      if (this.itemRig && this.itemRig.holderCache) for (const k of Object.keys(this.itemRig.holderCache)) markShared(this.itemRig.holderCache[k]);
      // 1인칭 아이템 모션 리그(카메라 자식 스프라이트 · 오버레이 DOM · 리스너) 정리
      if (this.itemRig) { try { this.itemRig.dispose(); } catch (_) {} this.itemRig = null; }

      const seenMat = new Set(), seenGeo = new Set();
      const disposeObj = (root) => {
        if (!root || !root.traverse) return;
        root.traverse((o) => {
          if (o.geometry && o.geometry.dispose && !sharedGeos.has(o.geometry) && !seenGeo.has(o.geometry)) {
            seenGeo.add(o.geometry); try { o.geometry.dispose(); } catch (_) {}
          }
          const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
          for (const m of mats) {
            if (!m || sharedMats.has(m) || seenMat.has(m)) continue;
            seenMat.add(m);
            for (const k of ['map', 'emissiveMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'alphaMap', 'envMap', 'lightMap', 'specularMap', 'bumpMap', 'clearcoatMap', 'sheenColorMap']) {
              const tx = m[k];
              if (tx && tx.dispose && !sharedTexs.has(tx)) { try { tx.dispose(); } catch (_) {} }
            }
            try { m.dispose(); } catch (_) {}
          }
        });
      };
      disposeObj(this.scene);
      // 씬 전용 생성 텍스처 (캔버스 펠트 · CRT · 점수판 · 그리드)
      const ownTex = [this.scoreTex, this.monitorTex, this.monitorSubTex, this.gridTexture].concat(Object.values(this._feltTexCache || {}));
      for (const t of ownTex) { if (t && t.dispose && !sharedTexs.has(t)) { try { t.dispose(); } catch (_) {} } }
      // 씬 그래프 밖 템플릿 클론 중 씬 소유 clone 머티리얼이 있으면 정리 (공유분은 위 set 으로 보호)
      if (this.templates) for (const tk of Object.keys(this.templates)) { try { disposeObj(this.templates[tk]); } catch (_) {} }
      // 먼지 입자
      if (this.dust) {
        if (this.dust.geometry && !sharedGeos.has(this.dust.geometry)) { try { this.dust.geometry.dispose(); } catch (_) {} }
        if (this.dust.material) { try { this.dust.material.dispose(); } catch (_) {} }
      }
    } catch (_) {}
    try {
      if (this.renderer) {
        this.renderer.dispose();
        // v3.5.3 (#39271): immediately release the WebGL context. Without this every home/solo scene left a live context
        // behind until the browser hit its ~16-context cap (the 3-roundtrip sweep created 45 contexts and Chrome started
        // evicting the oldest ones). forceContextLoss() + canvas removal hands the slot back right away.
        try { this.renderer.forceContextLoss(); } catch (_) {}
        if (this.renderer.domElement && this.renderer.domElement.parentNode) this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
      }
    } catch (_) {}
    // QA 레지스트리에서 제거 — v3.2.2 까지는 dispose 된 씬이 __BS_SCENES__ 에 남아 JS 힙을 붙잡았다
    try {
      const arr = globalThis.__BS_SCENES__;
      if (Array.isArray(arr)) { const i = arr.indexOf(this); if (i >= 0) arr.splice(i, 1); }
    } catch (_) {}
    // 큰 참조 정리 (GC 가 씬 그래프 전체를 회수할 수 있게)
    this.scene = null;
    this.camera = null;
    this.renderer = null;
    this.models = null;
    this.templates = null;
    this.dealerProps = null;
    this._dealerPropList = null;
    this._maskCache = null;
    this._vibaTpl = null;
    this._handsTemplate = null;
    this.raycastTargets = [];
    this.pickables = [];
    this.shells = [];
    this.vfxPuffs = [];
    this.smokeLive = [];
    this._feltTexCache = null;
    this.dust = null;
    this.dustGeo = null;
  }
}

// Brighten/tone PBR materials that Sketchfab models often ship with very dark or metallic values.
function prepareReadableMaterials(root, { env = 0.7, rough = 0.5, metal = 0.15 } = {}) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if (!m || !m.isMeshStandardMaterial) continue;
      if (m.map) {
        m.color.setRGB(1, 1, 1);
      }
      if (m.roughness !== undefined) m.roughness = Math.min(1, Math.max(0.18, m.roughness * 0.92 + rough * 0.25));
      if (m.metalness !== undefined) m.metalness = Math.min(0.95, Math.max(0.05, m.metalness * 0.85));
      m.envMapIntensity = env;
      m.needsUpdate = true;
    }
  });
}
