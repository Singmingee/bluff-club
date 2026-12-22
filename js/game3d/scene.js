// BLUFF CLUB v2.0 — gritty 1st-person 3D Buckshot tabletop scene (Three.js ESM)
// All 11 real .glb assets (compressed WebP) + procedural original dealer silhouette,
// emerald tactical grid mat, 3D item trays, dynamic CRT monitor & shell ejection.

import * as THREE from '../../assets/vendor/three.module.js';
import { GLTFLoader } from '../../assets/vendor/GLTFLoader.js';

const ASSET_BASE = new URL('../../assets/3d/', import.meta.url).href;
const VFX_BASE = new URL('../../assets/vfx/', import.meta.url).href;
const MODEL_FILES = {
  dealer_mask: 'dealer_mask.glb',
  supply_box: 'supply_box.glb',
  dealer_hands: 'dealer_hands.glb',
  inverter: 'inverter.glb',
  steal_chip: 'steal_chip.glb',
  room: 'room.glb',
  table: 'table.glb',
  shotgun: 'shotgun.glb',
  shell: 'shell.glb',
  magnifier: 'magnifier.glb',
  handsaw: 'handsaw.glb',
  handcuffs: 'handcuffs.glb',
  soda_can: 'soda_can.glb',
  medkit: 'medkit.glb',
  phone: 'phone.glb',
  crt_monitor: 'crt_monitor.glb',
  spotlight: 'stage_spotlight.glb',
  hifi: 'hifi_stack.glb',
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
const CIRCLE_WORLD_Z = ((CIRCLE_CY / 900) - 0.5) * MAT_D + MAT_CZ; // ≈ -0.0567
const GRID_ROWS = {
  player: [0.73, 1.12],
  dealer: [-1.40, -1.02],
};
const CIRCLE_WORLD_R = 0.56;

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
  dealer: { title: '딜러', desc: '차가운 시선으로 다음 수를 읽는다.' },
  crt: { title: 'CRT 모니터', desc: '양측 체력과 LIVE / BLANK 탄 수를 표시한다.' },
  crate: { title: '보급 상자', desc: '재장전마다 열려 새 도구를\n테이블 격자 칸에 나눠 준다.' },
};

let MODELS_PROMISE = null;
let MODELS_CACHE = null;
let MODELS_STATUS = { loaded: [], errors: [] };

async function loadAllModels() {
  if (MODELS_CACHE) return MODELS_CACHE;
  if (MODELS_PROMISE) return MODELS_PROMISE;
  MODELS_PROMISE = (async () => {
    const loader = new GLTFLoader();
    const out = {};
    const loaded = [];
    const errors = [];
    const entries = Object.entries(MODEL_FILES);
    await Promise.all(
      entries.map(async ([key, file]) => {
        try {
          const gltf = await loader.loadAsync(ASSET_BASE + file);
          out[key] = gltf.scene;
          loaded.push(file);
        } catch (e) {
          errors.push(`${file}: ${e && e.message ? e.message : e}`);
          out[key] = null;
        }
      })
    );
    MODELS_STATUS = { loaded, errors };
    MODELS_CACHE = out;
    return out;
  })();
  return MODELS_PROMISE;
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

// Emerald tactical steel mat base texture (felt gradient + grime only — NO grid lines).
// The white grid lives on its own permanently-locked overlay texture (makeGridTexture).
function makeFeltTexture() {
  const c = document.createElement('canvas');
  c.width = 1000;
  c.height = 900;
  const W = c.width, H = c.height;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#174737');
  grad.addColorStop(0.5, '#123f31');
  grad.addColorStop(1, '#0c2d25');
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);
  let seed = 1337;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let i = 0; i < 3600; i++) {
    const x = rnd() * W, y = rnd() * H, w = 2 + rnd() * 34;
    g.strokeStyle = rnd() < 0.55 ? `rgba(3,10,8,${0.08 + rnd() * 0.18})` : `rgba(195,215,165,${0.03 + rnd() * 0.08})`;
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

// v2.1 PERMANENT WHITE GRID OVERLAY — transparent texture with the 2×2 trays, SHELL RACK, SUPPLY,
// enlarged centre shotgun circle and labels. It sits on a MeshBasicMaterial plane above the felt,
// so theme swaps / crate / round-state transitions can never clear the white lines.
function makeGridTexture() {
  const c = document.createElement('canvas');
  c.width = 1000;
  c.height = 900;
  const W = c.width, H = c.height;
  const g = c.getContext('2d');
  g.clearRect(0, 0, W, H);

  const line = 'rgba(242,245,219,0.97)';
  g.shadowColor = 'rgba(215,235,180,0.6)';
  g.shadowBlur = 8;
  g.strokeStyle = line;
  g.lineWidth = 6;
  g.strokeRect(20, 20, W - 40, H - 40);

  // big 2×2 item tray
  const drawQuad = (x, y, w, h, tag) => {
    g.shadowBlur = 8;
    g.strokeStyle = line;
    g.lineWidth = 5;
    g.strokeRect(x, y, w, h);
    g.lineWidth = 4;
    const cw = w / 2, ch = h / 2;
    g.beginPath();
    g.moveTo(x + cw, y); g.lineTo(x + cw, y + h);
    g.moveTo(x, y + ch); g.lineTo(x + w, y + ch);
    g.stroke();
    g.lineWidth = 2;
    g.strokeStyle = 'rgba(240,243,214,0.5)';
    for (let i = 0; i < 2; i++) {
      for (let j = 0; j < 2; j++) {
        g.strokeRect(x + i * cw + 14, y + j * ch + 14, cw - 28, ch - 28);
      }
    }
    if (tag) {
      g.shadowBlur = 3;
      g.fillStyle = 'rgba(242,244,216,0.78)';
      g.font = '700 17px "IBM Plex Mono", monospace';
      g.textAlign = 'left';
      g.fillText(tag, x + 7, y + 19);
    }
  };

  // far (DEALER) left 2×2 + right 2×2  (rows at z -1.40 / -1.02)
  drawQuad(40, 36, 340, 234, 'DEALER L');
  drawQuad(620, 36, 340, 234, 'DEALER R');
  // near (YOU) left 2×2 + right 2×2  (rows at z 0.73 / 1.12)
  drawQuad(40, 622, 340, 236, 'YOU L');
  drawQuad(620, 622, 340, 236, 'YOU R');

  // ENLARGED central shotgun circle (resting zone) — radius 0.56 m
  g.shadowBlur = 9;
  g.strokeStyle = line;
  g.lineWidth = 6;
  g.beginPath();
  g.ellipse(CIRCLE_CX, CIRCLE_CY, CIRCLE_RX, CIRCLE_RY, 0, 0, Math.PI * 2);
  g.stroke();
  g.lineWidth = 2.5;
  g.strokeStyle = 'rgba(242,245,219,0.44)';
  g.beginPath();
  g.ellipse(CIRCLE_CX, CIRCLE_CY, CIRCLE_RX - 18, CIRCLE_RY - 18, 0, 0, Math.PI * 2);
  g.stroke();
  // inner diagonal sighting ticks (reads like a shotgun rest)
  g.beginPath();
  g.moveTo(CIRCLE_CX - 34, CIRCLE_CY + 60); g.lineTo(CIRCLE_CX - 10, CIRCLE_CY + 26);
  g.moveTo(CIRCLE_CX + 34, CIRCLE_CY + 60); g.lineTo(CIRCLE_CX + 10, CIRCLE_CY + 26);
  g.stroke();

  // bottom-centre supply crate hatch square (right in front of the player)
  g.shadowBlur = 8;
  g.strokeStyle = line;
  g.lineWidth = 5;
  g.strokeRect(388, 678, 224, 178);
  g.lineWidth = 2.2;
  g.strokeStyle = 'rgba(242,245,219,0.48)';
  g.strokeRect(402, 692, 196, 150);
  g.shadowBlur = 3;
  g.fillStyle = 'rgba(242,244,216,0.76)';
  g.font = '700 17px "IBM Plex Mono", monospace';
  g.textAlign = 'center';
  g.fillText('SUPPLY', 500, 670);
  g.textAlign = 'left';

  // middle-right narrow 8-slot SHELL RACK (clear of the enlarged circle)
  g.shadowBlur = 6;
  g.strokeStyle = 'rgba(242,245,219,0.88)';
  g.lineWidth = 4;
  g.strokeRect(676, 410, 284, 60);
  const slotW = 284 / 8;
  g.lineWidth = 2.2;
  for (let i = 0; i < 8; i++) {
    g.strokeStyle = 'rgba(242,245,219,0.55)';
    g.strokeRect(676 + i * slotW + 4, 416, slotW - 8, 48);
  }
  g.fillStyle = 'rgba(242,245,219,0.66)';
  g.font = '600 13px "IBM Plex Mono", monospace';
  g.textAlign = 'center';
  g.fillText('SHELL RACK', 676 + 142, 490);
  g.textAlign = 'left';

  // left-centre markings
  g.shadowBlur = 2;
  g.strokeStyle = 'rgba(242,245,219,0.38)';
  g.lineWidth = 2;
  g.setLineDash([9, 9]);
  g.beginPath();
  g.moveTo(58, 445); g.lineTo(300, 445);
  g.stroke();
  g.setLineDash([]);
  g.fillStyle = 'rgba(242,245,219,0.42)';
  g.font = '600 12px "IBM Plex Mono", monospace';
  g.fillText('TABLE 01 · BUCKSHOT', 60, 470);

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

export class BuckshotScene {
  constructor(container, opts = {}) {
    this.container = container;
    this.mode = opts.mode || 'solo'; // solo | multi
    this.mySeat = opts.mySeat || 0;
    this.seats = opts.seats || null; // [{id,name,isMe}]
    this.onItem = opts.onItem || (() => {});
    this.onShotgun = opts.onShotgun || (() => {});
    this.onShake = opts.onShake || (() => {});
    this.monitorFocus = 0;
    this.aimSelect = false;
    this.aimSelectLift = 0;
    this.onReady = opts.onReady || (() => {});
    this.ready = false;
    this.destroyed = false;
    this.loaded = [];
    this.errors = [];
    this.state = null;
    this.itemSig = '';
    this.pickables = [];
    this.raycastTargets = [];
    this.hoverKey = null;
    this.hovered = null;
    this.hover = null;
    this.onHover = opts.onHover || (() => {});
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
    this.pumpT = 0;
    this.crateRaise = 0;
    this.crateOpen = 0;
    this.crateBaseY = 0.02;
    this.crateSinkY = -0.46;
    this.blackoutAt = 0;
    this.dealerGunAnim = { mode: 'idle', t: 0, dur: 0, from: 'idle' };
    this.aimSeatGlow = 0;
    if (typeof window !== 'undefined') {
      window.__BS_SCENES__ = window.__BS_SCENES__ || [];
      window.__BS_SCENES__.push(this);
    }
    this.initPromise = this._init();
  }

  async _init() {
    try {
      this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    } catch (e) {
      this.errors.push('WebGL: ' + (e && e.message ? e.message : e));
      throw e;
    }
    const renderer = this.renderer;
    // Lo-fi indie-horror render: soft PS1-era haze (CSS filter adds gentle blur on top).
    renderer.setPixelRatio(window.innerWidth < 600 ? 0.8 : 0.9);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.className = 'bs3d-canvas';
    renderer.domElement.setAttribute('aria-label', '3D 벅샷 룰렛 테이블');
    this.container.appendChild(renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#040507');
    this.scene.fog = new THREE.FogExp2('#05070a', 0.08);

    this.camera = new THREE.PerspectiveCamera(48, 1, 0.05, 60);

    // ---- lights: twin dramatic overhead spots + low fill ----
    const amb = new THREE.HemisphereLight('#6b7c98', '#17100b', 0.48);
    this.scene.add(amb);
    const warm = new THREE.SpotLight('#ffd5a4', 58, 13, 0.55, 0.62, 1.5);
    warm.position.set(-1.75, 3.1, 1.35);
    warm.target.position.set(0, 0, -0.05);
    warm.castShadow = true;
    warm.shadow.mapSize.set(1024, 1024);
    warm.shadow.bias = -0.0008;
    this.scene.add(warm, warm.target);
    const cool = new THREE.SpotLight('#8fb6ff', 34, 12, 0.5, 0.65, 1.5);
    cool.position.set(1.9, 3.05, -1.1);
    cool.target.position.set(0, 0, -0.05);
    this.scene.add(cool, cool.target);
    this.spotWarm = warm;
    this.spotCool = cool;
    const fill = new THREE.PointLight('#ff9d6b', 3.2, 6, 2);
    fill.position.set(0.1, 1.7, 1.8);
    this.scene.add(fill);
    // back-wall washes + dealer rim so the brick basement and masked silhouette read through the haze
    const wallWarm = new THREE.PointLight('#c47a4e', 11, 10, 2);
    wallWarm.position.set(-0.4, 2.0, -2.4);
    this.scene.add(wallWarm);
    const wallCool = new THREE.PointLight('#6e93c4', 8, 9, 2);
    wallCool.position.set(2.6, 1.55, -2.6);
    this.scene.add(wallCool);
    const rimDealer = new THREE.SpotLight('#ff9b70', 30, 7, 0.5, 0.72, 1.4);
    rimDealer.position.set(-0.55, 2.6, -1.3);
    rimDealer.target.position.set(0, 1.12, -1.75);
    this.scene.add(rimDealer, rimDealer.target);
    const underDealer = new THREE.PointLight('#ff7a52', 2.1, 2.4, 2);
    underDealer.position.set(0.25, 0.45, -1.25);
    this.scene.add(underDealer);
    const rimCool = new THREE.PointLight('#84aee0', 1.5, 2.4, 2);
    rimCool.position.set(-0.6, 1.35, -1.1);
    this.scene.add(rimCool);


    // ---- load all real GLB assets ----
    const models = await loadAllModels();
    this.models = models || {};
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
    this._applyCosmetics();
    if (this.mode === 'home') this._scatterHomeShells();

    this.resize();
    this._bindEvents();
    this.ready = true;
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
    let table;
    if (this.models.table) {
      // orient the steel table so its long side runs left↔right across the camera view
      const tsrc = this.models.table.clone(true);
      tsrc.updateMatrixWorld(true);
      const rawBox = new THREE.Box3().setFromObject(tsrc);
      const rawSize = rawBox.getSize(new THREE.Vector3());
      this.tableRawSize = { x: rawSize.x, y: rawSize.y, z: rawSize.z };
      const rotY = rawSize.z > rawSize.x * 1.05 ? Math.PI / 2 : 0;
      table = normalizeModel(tsrc, { maxDim: 3.45, rotateY: rotY, ground: false, center: true });
      // near-square deep tabletop proportion (IMG_1076): trim width, deepen fore-to-aft
      table.scale.multiply(new THREE.Vector3(1.0125, 1.0, 2.35));
      table.updateMatrixWorld(true);
      prepareReadableMaterials(table, { env: 0.65, rough: 0.6 });
      prepMeshMaterial(table, { cast: true, receive: true, env: 0.65 });
      const box = new THREE.Box3().setFromObject(table);
      // put the table top at y = 0
      table.position.y -= box.max.y;
      table.updateMatrixWorld(true);
    } else {
      table = new THREE.Group();
      const top = new THREE.Mesh(new THREE.BoxGeometry(2.95, 0.08, 2.6), new THREE.MeshStandardMaterial({ color: 0x2a2d30, metalness: 0.8, roughness: 0.45 }));
      top.position.y = -0.04;
      top.castShadow = true;
      top.receiveShadow = true;
      const legMat = new THREE.MeshStandardMaterial({ color: 0x1b1d20, metalness: 0.85, roughness: 0.4 });
      for (const x of [-1.35, 1.35]) for (const z of [-1.15, 1.15]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.86, 0.08), legMat);
        leg.position.set(x, -0.47, z);
        leg.castShadow = true;
        table.add(leg);
      }
      table.add(top);
    }
    this.table = table;
    this.scene.add(table);
    table.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(table);
    const size = box.getSize(new THREE.Vector3());
    this.tableSize = size;
    const w = 3.4;
    const d = 3.0;

    // emerald felt base (theme-tintable) + PERMANENT white grid overlay (never cleared)
    const matTex = makeFeltTexture();
    const matMat = new THREE.MeshStandardMaterial({ map: matTex, roughness: 0.52, metalness: 0.16, envMapIntensity: 0.55, emissive: 0x164535, emissiveIntensity: 0.95 });
    const mat = new THREE.Mesh(new THREE.PlaneGeometry(w, d), matMat);
    mat.rotation.x = -Math.PI / 2;
    mat.position.set(0, 0.016, MAT_CZ);
    mat.receiveShadow = true;
    this.scene.add(mat);
    this.mat = mat;
    this.matW = w;
    this.matD = d;
    const gridTex = makeGridTexture();
    const gridMat = new THREE.MeshBasicMaterial({
      map: gridTex, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    const grid = new THREE.Mesh(new THREE.PlaneGeometry(w, d), gridMat);
    grid.rotation.x = -Math.PI / 2;
    grid.position.set(0, 0.0185, MAT_CZ);
    grid.renderOrder = 2;
    this.scene.add(grid);
    this.gridOverlay = grid;
    this.gridTexture = gridTex;

    // thin dark steel frame bars around the mat (never a solid lid — that would cover the grid!)
    const rimMat = new THREE.MeshStandardMaterial({ color: 0x111316, metalness: 0.9, roughness: 0.35 });
    const barW = 0.055;
    const barH = 0.026;
    const mkBar = (bw, bd, x, z) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(bw, barH, bd), rimMat);
      m.position.set(x, 0.006, z);
      m.receiveShadow = true;
      this.scene.add(m);
      return m;
    };
    this.squareTableBits = [
      mkBar(w + 0.13, barW, 0, -0.04 - d / 2 - barW / 2),
      mkBar(w + 0.13, barW, 0, -0.04 + d / 2 + barW / 2),
      mkBar(barW, d + 0.13, -w / 2 - barW / 2, -0.04),
      mkBar(barW, d + 0.13, w / 2 + barW / 2, -0.04),
    ];

    // subtle table centre ring / crack glow line (helps geometry grounding) — matches enlarged circle
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xa5b67c, transparent: true, opacity: 0.14, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.545, 0.56, 64), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(0, 0.017, CIRCLE_WORLD_Z);
    this.scene.add(ring);
    this.squareTableBits.push(ring);
  }

  _buildRoundTable() {
    // 3–4 player octagonal/circular metal-rimmed turntable (IMG_1081). Hidden for 1v1/home.
    const g = new THREE.Group();
    g.visible = false;
    const c = document.createElement('canvas');
    c.width = 900; c.height = 900;
    const x = c.getContext('2d');
    x.fillStyle = '#0d3328'; x.fillRect(0, 0, 900, 900);
    const rad0 = x.createRadialGradient(450, 450, 40, 450, 450, 450);
    rad0.addColorStop(0, 'rgba(130,240,170,0.16)'); rad0.addColorStop(0.55, 'rgba(10,45,32,0.35)'); rad0.addColorStop(1, 'rgba(0,0,0,0.55)');
    x.fillStyle = rad0; x.fillRect(0, 0, 900, 900);
    // scratches
    let sd = 99;
    const rn = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
    for (let i = 0; i < 1200; i++) { x.strokeStyle = rn() < 0.5 ? 'rgba(0,0,0,0.12)' : 'rgba(200,230,180,0.05)'; x.lineWidth = 0.7; x.beginPath(); const px = rn() * 900, py = rn() * 900; x.moveTo(px, py); x.lineTo(px + 4 + rn() * 26, py + (rn() - 0.5) * 8); x.stroke(); }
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
    // 4 cardinal item tray grids (2×4 compact slots fanning beside each seat)
    const tray = (cx, cy, rot) => {
      x.save(); x.translate(cx, cy); x.rotate(rot);
      x.strokeStyle = 'rgba(232,235,196,0.8)'; x.lineWidth = 4;
      for (let r = 0; r < 2; r++) for (let col = 0; col < 4; col++) {
        x.strokeStyle = 'rgba(232,235,196,0.62)'; x.lineWidth = 2.5;
        x.strokeRect(-150 + col * 75, -50 + r * 50, 66, 42);
      }
      x.restore();
    };
    tray(450, 715, 0);          // YOU bottom  (pulled inward so the HP panel sits outside the slots)
    tray(450, 185, Math.PI);    // top opponent
    tray(185, 450, Math.PI / 2); // left
    tray(715, 450, -Math.PI / 2); // right
    const feltTex = new THREE.CanvasTexture(c);
    feltTex.colorSpace = THREE.SRGBColorSpace; feltTex.anisotropy = 8;
    const felt = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 0.035, 48), new THREE.MeshStandardMaterial({ map: feltTex, roughness: 0.55, metalness: 0.16, emissive: 0x113a2d, emissiveIntensity: 0.75 }));
    felt.position.y = 0.022; felt.receiveShadow = true; g.add(felt);
    const rimSteel = new THREE.MeshStandardMaterial({ color: 0x181c1f, metalness: 0.9, roughness: 0.32 });
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(1.63, 1.58, 0.18, 48), rimSteel);
    skirt.position.y = -0.07; skirt.castShadow = true; skirt.receiveShadow = true; g.add(skirt);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.068, 12, 48), rimSteel);
    rim.rotation.x = Math.PI / 2; rim.position.y = 0.02; g.add(rim);
    // central circular turntable pedestal for the shotgun
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.62, 0.14, 32), new THREE.MeshStandardMaterial({ color: 0x24282c, metalness: 0.86, roughness: 0.34 }));
    ped.position.y = 0.06; ped.castShadow = true; ped.receiveShadow = true; g.add(ped);
    const pedTop = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.03, 32), new THREE.MeshStandardMaterial({ color: 0x14352c, metalness: 0.35, roughness: 0.5, emissive: 0x0f362a, emissiveIntensity: 0.7 }));
    pedTop.position.y = 0.137; g.add(pedTop);
    const pedRing = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.022, 8, 36), new THREE.MeshStandardMaterial({ color: 0xa58a54, metalness: 0.85, roughness: 0.3, emissive: 0x3a2a10, emissiveIntensity: 0.6 }));
    pedRing.rotation.x = Math.PI / 2; pedRing.position.y = 0.148; g.add(pedRing);
    // v2.1 compact chamfered ⚡ HP panels — OUTSIDE the 2x4 item trays, on the outer rim lip (IMG_1081 spot)
    const dispDefs = [
      [0, 1.335, 0], [0, -1.335, Math.PI], [-1.335, 0, -Math.PI / 2], [1.335, 0, Math.PI / 2],
    ];
    this.roundDisplays = [];
    for (const [dx, dz, rz] of dispDefs) {
      const dc = document.createElement('canvas'); dc.width = 380; dc.height = 120;
      const tex = new THREE.CanvasTexture(dc); tex.colorSpace = THREE.SRGBColorSpace;
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.50, 0.158), new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false, depthWrite: false }));
      mesh.rotation.set(-Math.PI / 2, 0, rz);
      mesh.position.set(dx, 0.056, dz);
      mesh.renderOrder = 3;
      g.add(mesh);
      this.roundDisplays.push({ mesh, canvas: dc, tex });
    }
    this.scene.add(g);
    this.roundTable = g;
  }

  _updateRoundDisplays(st) {
    if (!this.roundTable || !this.roundTable.visible || !Array.isArray(this.roundDisplays)) return;
    const seats = st && st.seats ? st.seats : [];
    const activeId = st && st.activeSeatId ? st.activeSeatId : null;
    const now = performance.now();
    this.roundDisplays.forEach((d, i) => {
      const seat = seats[i];
      const c = d.canvas, x = c.getContext('2d');
      const W = c.width, H = c.height;
      x.clearRect(0, 0, W, H);
      const alive = !!seat && (!(st.hpBySeat && st.hpBySeat[seat.id] <= 0));
      const hp = seat && st.hpBySeat ? Number(st.hpBySeat[seat.id]) || 0 : 0;
      const maxHp = Math.max(1, Math.min(6, Number(st.maxHp) || 3));
      const bo = !!(st.blackoutBySeat && seat && st.blackoutBySeat[seat.id]);
      const isActive = !!(seat && activeId && seat.id === activeId && alive);
      // chamfered dark-glass frame
      const ch = 12;
      const framePath = (inset) => {
        const x0 = inset, y0 = inset, x1 = W - inset, y1 = H - inset, k = ch;
        x.beginPath();
        x.moveTo(x0 + k, y0); x.lineTo(x1 - k, y0); x.lineTo(x1, y0 + k); x.lineTo(x1, y1 - k);
        x.lineTo(x1 - k, y1); x.lineTo(x0 + k, y1); x.lineTo(x0, y1 - k); x.lineTo(x0, y0 + k); x.closePath();
      };
      x.fillStyle = '#050906';
      framePath(3); x.fill();
      // faint scanlines
      x.fillStyle = 'rgba(92,255,122,0.06)';
      for (let yy = 6; yy < H - 4; yy += 4) x.fillRect(5, yy, W - 10, 1);
      const borderCol = !alive ? '#3a1414' : bo ? (((now / 140) | 0) % 2 ? '#ff5c5c' : '#5c1616') : isActive ? '#d9ffe3' : '#5cff7a';
      framePath(3); x.strokeStyle = borderCol; x.lineWidth = isActive ? 5 : 4; x.stroke();

      if (!alive) {
        x.fillStyle = '#5d3a3a';
        x.font = '700 40px "Galmuri11", "IBM Plex Mono", monospace';
        x.textAlign = 'center'; x.textBaseline = 'middle';
        x.fillText('OUT', W / 2, H / 2);
        d.tex.needsUpdate = true;
        return;
      }
      // name tag
      const nm = i === 0 ? 'YOU' : String((seat && seat.name) || 'CPU').toUpperCase().slice(0, 8);
      x.textBaseline = 'top'; x.textAlign = 'left';
      x.fillStyle = isActive ? '#ffffff' : '#c9ffd6';
      x.font = '700 22px "Galmuri11", "IBM Plex Mono", monospace';
      x.fillText(nm, 16, 8);
      // right-aligned numeric HP
      x.textAlign = 'right';
      x.fillStyle = '#5cff7a';
      x.font = '700 24px "Galmuri11", "IBM Plex Mono", monospace';
      x.fillText(bo ? 'OFFLINE' : `${hp}/${maxHp}`, W - 16, 8);
      // big bright phosphor ⚡ bolts
      const n = maxHp;
      const step = Math.min(56, (W - 32 - 34) / n);
      const bx0 = (W - (step * n - (step - 30))) / 2;
      for (let k = 0; k < n; k++) {
        const bx = bx0 + k * step, by = 48;
        x.save();
        x.translate(bx, by);
        x.scale(1.05, 1.15);
        x.beginPath();
        x.moveTo(10, 0); x.lineTo(0, 20); x.lineTo(9, 20); x.lineTo(4, 38); x.lineTo(20, 14); x.lineTo(11, 14); x.closePath();
        if (k < hp) {
          x.fillStyle = bo ? '#ff6b6b' : '#5cff7a';
          x.fill();
        } else {
          x.strokeStyle = '#1c3a26'; x.lineWidth = 3; x.stroke();
        }
        x.restore();
      }
      d.tex.needsUpdate = true;
    });
  }

  _makeDealerFigure(tint = '#ff5a3c', opts = {}) {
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

    if (this._dealerMaskTemplate) {
      const maskModel = this._dealerMaskTemplate.clone(true);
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
    } else {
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
    if (this._handsTemplate && this._handsTemplate.length >= 2) {
      const hands = [];
      for (let i = 0; i < 2; i++) {
        const sx = i === 0 ? -1 : 1;
        const h = this._handsTemplate[i].clone(true);
        h.position.set(sx * 0.46, 0.16, 1.06);
        h.rotation.set(Math.PI / 2.05, Math.PI + sx * 0.22, -sx * 0.14);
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
        palm.position.set(sx * 0.48, 0.12, 0.98);
        hand.add(palm);
        for (let i = 0; i < 4; i++) {
          const finger = new THREE.Mesh(new THREE.CapsuleGeometry(0.021, 0.14, 4, 8), gloveMat);
          finger.rotation.x = Math.PI / 2.1;
          finger.rotation.z = sx * (0.03 + i * 0.08);
          finger.position.set(sx * (0.4 + i * 0.07), 0.115, 1.1 + (i % 2) * 0.02);
          hand.add(finger);
        }
        g.add(hand);
        hands.push(hand);
      }
      g.userData.hands = hands;
    }
    return g;
  }

  _buildDealerAndSeats() {
    this.dealer = this._makeDealerFigure('#ff6a48');
    // cleared cleanly BEHIND the table's far lip (table far edge ~z=-0.69; cloak/mask front stays < -0.89)
    this.dealer.position.set(0, -0.02, -2.56);
    this.dealer.scale.set(1.35, 1.1, 0.95);
    this.dealer.rotation.y = 0;
    this.scene.add(this.dealer);
    this.dealerBaseZ = -0.98;
    // invisible hitboxes make the shotgun / dealer / CRT easy to inspect for floating tooltips
    const hitMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false });
    const hit = new THREE.Mesh(new THREE.BoxGeometry(1.25, 1.7, 0.9), hitMat);
    hit.position.set(0, 0.78, 0.05);
    hit.userData.tipKey = 'dealer';
    hit.userData.tipOwner = 'dealer';
    this.dealer.add(hit);
    this.dealerHit = hit;

    // optional multi opponent figures around table
    this.seatFigures = [];
    this.seatAnchors = [
      new THREE.Vector3(0, 0.05, -0.98), // seat 0? (my seat uses camera, never figure)
      new THREE.Vector3(0, 0.05, -0.98),
      new THREE.Vector3(-1.62, 0.08, 0.0),
      new THREE.Vector3(1.62, 0.08, 0.0),
    ];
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
      new THREE.BoxGeometry(0.26, 0.20, 1.0),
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

  _buildMonitor() {
    this.monitorCanvas = document.createElement('canvas');
    this.monitorCanvas.width = 1024;
    this.monitorCanvas.height = 768;
    this.monitorTex = new THREE.CanvasTexture(this.monitorCanvas);
    this.monitorTex.colorSpace = THREE.SRGBColorSpace;
    this.monitorTex.minFilter = THREE.LinearFilter;
    this.monitorTex.magFilter = THREE.LinearFilter;
    this.monitorTex.generateMipmaps = false;
    this.monitorTex.anisotropy = 4;

    const wrap = new THREE.Group();
    // mounted completely OFF the tabletop, beside the right outer edge; v2.1 turned inward toward the player
    wrap.position.set(2.04, 0.04, 0.2);
    wrap.rotation.y = -0.62;
    wrap.scale.setScalar(1.14);
    const stand = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.96, 0.4), new THREE.MeshStandardMaterial({ color: 0x171a1d, metalness: 0.78, roughness: 0.42 }));
    stand.position.set(2.04, -0.48, 0.2);
    stand.castShadow = true; stand.receiveShadow = true;
    this.scene.add(stand);
    this.monitorStand = stand;
    let screenMesh;
    if (this.models.crt_monitor) {
      const src = this.models.crt_monitor.clone(true);
      src.updateMatrixWorld(true);
      // find monitor glass to know which way the screen faces
      src.updateMatrixWorld(true);
      let glass = findMeshByMaterial(src, /glass/i);
      const wholeBox = new THREE.Box3().setFromObject(src);
      let frontSign = 1;
      if (glass) {
        const gb = new THREE.Box3().setFromObject(glass);
        const gc = gb.getCenter(new THREE.Vector3());
        const wc = wholeBox.getCenter(new THREE.Vector3());
        frontSign = gc.z >= wc.z ? 1 : -1;
      }
      const mon = normalizeModel(src, { maxDim: 0.66, ground: true, center: true });
      // normalizeModel grounds; compute local box
      mon.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(mon);
      const size = box.getSize(new THREE.Vector3());
      prepareReadableMaterials(mon, { env: 0.45, rough: 0.7 });
      prepMeshMaterial(mon, { cast: true, receive: true, env: 0.45 });
      mon.traverse((o) => {
        if (!o.isMesh) return;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) {
          if (m && m.color) m.color.multiplyScalar(0.58);
          if (m && m.roughness !== undefined) m.roughness = Math.max(0.7, m.roughness);
        }
      });
      if (frontSign < 0) mon.rotation.y += Math.PI;
      // CRT glass mesh is a curved surface; place a dead-flush flat CanvasTexture plane
      // inside its bezel, using the glass geometry bounding box in parent-local space.
      let glassMesh = findMeshByMaterial(mon, /glass/i);
      if (!glassMesh) {
        let best = null;
        mon.traverse((o) => {
          if (!o.isMesh) return;
          const b = new THREE.Box3().setFromObject(o);
          const c = b.getCenter(new THREE.Vector3());
          if (!best || c.z > best.z) best = { mesh: o, z: c.z };
        });
        glassMesh = best && best.mesh;
      }
      if (glassMesh) {
        glassMesh.geometry.computeBoundingBox();
        const bb = glassMesh.geometry.boundingBox;
        const gx = bb.max.x - bb.min.x;
        const gz = bb.max.z - bb.min.z;
        const cx = (bb.min.x + bb.max.x) / 2;
        const cz = (bb.min.z + bb.max.z) / 2;
        // dark curved glass behind the live display (no stretched texture)
        glassMesh.material = new THREE.MeshStandardMaterial({ color: 0x0c130f, roughness: 0.28, metalness: 0.25 });
        const screen = new THREE.Mesh(
          new THREE.PlaneGeometry(gx * 0.84, gz * 0.79),
          new THREE.MeshBasicMaterial({ map: this.monitorTex, toneMapped: false, side: THREE.DoubleSide, depthTest: false })
        );
        screen.rotation.x = Math.PI / 2;
        screen.position.set(cx, bb.min.y - 0.012, cz);
        screen.renderOrder = 12;
        glassMesh.parent.add(screen);
        screenMesh = screen;
      }
      wrap.add(mon);
      this.scene.add(wrap);
      wrap.userData.screen = screenMesh;
    } else {
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.38, 0.34), new THREE.MeshStandardMaterial({ color: 0x272a2c, roughness: 0.6, metalness: 0.25 }));
      body.position.y = 0.19;
      wrap.add(body);
      screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.25), new THREE.MeshBasicMaterial({ map: this.monitorTex, toneMapped: false }));
      screenMesh.position.set(0, 0.21, 0.171);
      wrap.add(screenMesh);
    }
    wrap.position.y = 0.0;
    // small glow light from screen
    this.monitorLight = new THREE.PointLight('#5cff8a', 0.5, 1.2, 2);
    this.monitorLight.position.set(0.15, 0.3, 0.3);
    wrap.add(this.monitorLight);
    this.monitorWrap = wrap;
    this.monitorScreen = screenMesh;
    const mHit = new THREE.Mesh(
      new THREE.BoxGeometry(0.58, 0.5, 0.44),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false })
    );
    mHit.position.set(0, 0.26, 0);
    mHit.userData.tipKey = 'crt';
    mHit.userData.tipOwner = 'crt';
    wrap.add(mHit);
    this.monitorHit = mHit;
    if (!this.monitorWrap) this.monitorWrap = wrap;
    this.scene.add(wrap);
    this._drawMonitor(null);
  }

  _buildItemTemplates() {
    const t = {};
    const mkFrom = (src, opts, find) => {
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
    };

    t.magnifier = mkFrom(this.models.magnifier, { maxDim: 0.21, rotateX: 0.22, rotateY: 0.25, ground: true, center: true });
    t.cuffs = mkFrom(this.models.handcuffs, { maxDim: 0.2, rotateY: 0.3, ground: true, center: true });
    t.saw = mkFrom(this.models.handsaw, { maxDim: 0.27, rotateY: 0.25, rotateZ: 0.12, ground: true, center: true });
    t.drink = mkFrom(this.models.soda_can, { maxDim: 0.165, rotateY: 0.4, ground: true, center: true }, /SodaCan_0|Object_4|SodaCan/i);
    if (!t.drink) t.drink = mkFrom(this.models.soda_can, { maxDim: 0.165, ground: true, center: true });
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
    t.charge = mkFrom(this.models.medkit, { maxDim: 0.2, rotateY: -0.25, ground: true, center: true });
    t.phone = mkFrom(this.models.phone, { maxDim: 0.21, rotateY: 0.3, ground: true, center: true });

    // REAL 반전기 (single black vintage industrial switch) + REAL 스틸칩 (VIP chip)
    t.invert = mkFrom(this.models.inverter, { maxDim: 0.24, rotateX: -Math.PI / 2, rotateZ: Math.PI, rotateY: 0.28, ground: true, center: true });
    if (!t.invert) {
      const inv = new THREE.Group();
      const bodyMat = new THREE.MeshStandardMaterial({ color: 0x20252d, metalness: 0.86, roughness: 0.28 });
      const goldMat = new THREE.MeshStandardMaterial({ color: 0xd4a74e, metalness: 0.92, roughness: 0.25, emissive: 0x3d2a08, emissiveIntensity: 0.5 });
      const cyanMat = new THREE.MeshBasicMaterial({ color: 0x67e8ff, toneMapped: false });
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.075, 0.12), bodyMat);
      b.position.y = 0.045; b.castShadow = true; inv.add(b);
      const coil = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.012, 8, 20), goldMat);
      coil.rotation.x = Math.PI / 2; coil.position.set(0, 0.085, 0); inv.add(coil);
      t.invert = inv;
    }
    t.steal = mkFrom(this.models.steal_chip, { maxDim: 0.23, rotateX: -Math.PI / 2, rotateY: 0.35, ground: true, center: true });
    if (!t.steal) {
      const chip = new THREE.Group();
      const chipMat = new THREE.MeshStandardMaterial({ color: 0xc9a24e, metalness: 0.88, roughness: 0.28, emissive: 0x2a1c07, emissiveIntensity: 0.5 });
      const cBase = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.094, 0.028, 20), chipMat);
      cBase.position.y = 0.03; cBase.castShadow = true; chip.add(cBase);
      t.steal = chip;
    }

    // standard item ring (ground indicator)
    this.templates = t;
    this.itemRingGeo = new THREE.RingGeometry(0.082, 0.103, 32);
    this.itemRingMat = new THREE.MeshBasicMaterial({ color: 0xf2c46d, transparent: true, opacity: 0.34, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
  }

  _buildCrate() {
    // v2.1 rising-hatch supply crate: nests recessed below the SUPPLY hatch, rises up → lid opens → deals → sinks back.
    const g = new THREE.Group();
    g.position.set(0, this.crateSinkY, 1.02);
    g.visible = false;
    const steel = new THREE.MeshStandardMaterial({ color: 0x242a2c, metalness: 0.82, roughness: 0.36 });
    const steelDark = new THREE.MeshStandardMaterial({ color: 0x14181a, metalness: 0.88, roughness: 0.32 });
    const brass = new THREE.MeshStandardMaterial({ color: 0x9a7c46, metalness: 0.86, roughness: 0.34, emissive: 0x2a1e0b, emissiveIntensity: 0.5 });
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.13, 0.31), steel);
    base.position.y = 0.065;
    base.castShadow = true; base.receiveShadow = true;
    g.add(base);
    const bands = [];
    for (const x of [-0.15, 0.15]) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.135, 0.32), steelDark);
      band.position.set(x, 0.066, 0);
      g.add(band);
      bands.push(band);
    }
    const latch = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.05, 0.022), brass);
    latch.position.set(0, 0.095, 0.162);
    g.add(latch);
    const glowMat = new THREE.MeshBasicMaterial({ color: 0xffd68f, transparent: true, opacity: 0, toneMapped: false, side: THREE.DoubleSide });
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.25), glowMat);
    glow.rotation.x = -Math.PI / 2;
    glow.position.set(0, 0.132, 0.01);
    g.add(glow);
    const crateLight = new THREE.PointLight('#ffcf8a', 0, 1.5, 2);
    crateLight.position.set(0, 0.25, 0.02);
    g.add(crateLight);
    const lidPivot = new THREE.Group();
    lidPivot.position.set(0, 0.135, -0.155);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.455, 0.032, 0.325), steel);
    lid.position.set(0, 0.016, 0.158);
    lid.castShadow = true; lid.receiveShadow = true;
    lidPivot.add(lid);
    for (const x of [-0.15, 0.15]) {
      const lb = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.036, 0.33), steelDark);
      lb.position.set(x, 0.017, 0.158);
      lidPivot.add(lb);
    }
    for (const x of [-0.2, 0.2]) {
      const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.06, 8), brass);
      hinge.rotation.z = Math.PI / 2;
      hinge.position.set(x, 0.0, 0.01);
      lidPivot.add(hinge);
    }
    g.add(lidPivot);
    // Real compressed Military Box GLB as the crate exterior; its hinge lid is driven by our lidPivot overlay.
    if (this.models.supply_box) {
      try {
        const bm = normalizeModel(this.models.supply_box, { maxDim: 0.47, rotateY: Math.PI / 2, ground: true, center: true });
        bm.scale.multiply(new THREE.Vector3(1.0, 0.7, 1.18));
        bm.updateMatrixWorld(true);
        {
          const pre = new THREE.Box3().setFromObject(bm);
          bm.position.y -= pre.min.y;
        }
        bm.updateMatrixWorld(true);
        prepareReadableMaterials(bm, { env: 0.55, rough: 0.48, metal: 0.45 });
        prepMeshMaterial(bm, { cast: true, receive: true, env: 0.65 });
        bm.traverse((o) => {
          if (!o.isMesh) return;
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of mats) {
            if (!m) continue;
            if (m.color) m.color.multiply(new THREE.Color(0.24, 0.27, 0.32));
            if (m.roughness !== undefined) m.roughness = Math.max(0.42, Math.min(0.68, m.roughness));
            m.envMapIntensity = 0.85;
          }
        });
        const bb = new THREE.Box3().setFromObject(bm);
        const topY = bb.max.y;
        base.visible = false;
        bands.forEach((bnd) => (bnd.visible = false));
        g.add(bm);
        this.crateModel = bm;
        this.crateModelTop = topY;
        glow.position.set(0, topY + 0.008, 0.01);
        lidPivot.position.set(0, topY + 0.018, -0.145);
        latch.position.set(0, Math.max(0.06, topY - 0.035), 0.166);
        crateLight.position.set(0, topY + 0.17, 0.02);
      } catch (e) {
        console.warn('[BLUFF CLUB] supply box failed:', e && e.message ? e.message : e);
      }
    }
    this.crate = g;
    this.crateLid = lidPivot;
    this.crateGlow = glow;
    this.crateLight = crateLight;
    this.crateOpen = 0;
    this.crateRaise = 0;
    this.crateTarget = 0;
    this.cratePop = 0;
    this.scene.add(g);
    const chit = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.32, 0.36), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false }));
    chit.position.set(0, 0.16, 0);
    chit.userData.tipKey = 'crate';
    chit.userData.tipOwner = 'crate';
    g.add(chit);
    this.crateHit = chit;
  }

  _registerStaticHoverTargets() {
    // gun/dealer/CRT/crate hitboxes are always registered; item slots are added in _rebuildItemTrays
    this.raycastTargets = [this.gunHit, this.dealerHit, this.monitorHit, this.crateHit].filter(Boolean);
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
      const cu = normalizeObjectToSize(this.templates.cuffs.clone(true), 0.28);
      cu.position.set(0, 0.2, 1.05);
      cu.rotation.x = 0.1;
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
          sp.position.set(sx * 1.34, 2.18, -2.05);
          sp.rotation.set(0.56, sx > 0 ? -1.08 : -0.5, sx * -0.14);
          this.atmoGroup.add(sp);
          const gl = new THREE.PointLight('#ffd7a2', 3.6, 4.2, 2);
          gl.position.set(sx * 1.12, 1.9, -1.72);
          this.atmoGroup.add(gl);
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
        hifi.position.set(-2.12, -0.02, 0.18);
        hifi.rotation.y = 1.02;
        hifi.scale.multiplyScalar(0.98);
        this.atmoGroup.add(hifi);
        this.hifiProp = hifi;
        const hstand = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.94, 0.52), new THREE.MeshStandardMaterial({ color: 0x141618, metalness: 0.78, roughness: 0.44 }));
        hstand.position.set(-2.12, -0.49, 0.18);
        hstand.castShadow = true; hstand.receiveShadow = true;
        this.atmoGroup.add(hstand);
        this.hifiStand = hstand;
      } catch (e) {
        console.warn('[BLUFF CLUB] hifi failed:', e && e.message ? e.message : e);
      }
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
    dg.position.set(0.02, 0.56, 1.28);
    dg.visible = false;
    if (gun) dg.add(gun);
    dealer.add(dg);
    this.dealerGun = dg;
    this.dealerGunModel = gun;
    const mkProp = (tpl, scale, x, y, z) => {
      const g = tpl ? tpl.clone(true) : new THREE.Group();
      g.scale.multiplyScalar(scale);
      g.position.set(x, y, z);
      g.visible = false;
      dealer.add(g);
      return g;
    };
    this.dealerMagnifier = mkProp(this.templates.magnifier, 2.4, 0.14, 0.56, 1.22);
    this.dealerSaw = mkProp(this.templates.saw, 2.0, 0.1, 0.55, 1.2);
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
    const pickFromEvent = (e) => {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const nx = ((e.clientX - r.left) / r.width) * 2 - 1;
      const ny = -((e.clientY - r.top) / r.height) * 2 + 1;
      this._pickAt(nx, ny);
    };
    this._onDown = (e) => {
      this._down = { x: e.clientX, y: e.clientY, t: performance.now() };
      pickFromEvent(e); // touch devices: select the prop right on tap
    };
    this._onUp = (e) => {
      const d = this._down;
      this._down = null;
      if (!d) return;
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 12) return;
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
      const stealOk = this.stealPick && key !== 'steal' && h.owner && h.owner !== 'player' && h.owner !== 'dealer' && h.owner !== 'crt' && h.owner !== 'gun' && h.owner !== 'crate';
      if ((h.interactive && this.state && this.state.interactive) || stealOk) {
        this.onItem(key, h.owner);
      } else if (this.onPickEmpty) {
        try { this.onPickEmpty(); } catch (_) {}
      }
    };
    this._onMove = (e) => pickFromEvent(e);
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

  _pickAt(nx, ny) {
    if (!this.camera) return;
    if (this.mode === 'home' || this.mode === 'gliding' || this.mode === 'home-done') {
      this._setHoverTip(null);
      return;
    }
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
    const box = new THREE.Box3().setFromObject(rec.anchor);
    const wp = box.getCenter(new THREE.Vector3());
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
      [-0.62, 0.03, 0.42, 0, 'L'], [0.54, 0.03, 0.28, 1.1, 'B'], [0.82, 0.03, -0.42, 2.1, 'L'],
      [-0.86, 0.03, -0.62, 0.7, 'B'], [-0.18, 0.03, -0.88, 1.7, 'L'], [0.28, 0.03, 0.72, 2.8, 'B'],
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
    const stealOk = !!(this.stealPick && rec && rec.tipKey !== 'steal' && rec.owner && rec.owner !== 'player' && rec.owner !== 'dealer' && rec.owner !== 'crt' && rec.owner !== 'gun' && rec.owner !== 'crate');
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
    const w = Math.max(1, this.container.clientWidth || window.innerWidth);
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.renderer.setSize(w, h, false);
    const aspect = w / h;
    this.camera.aspect = aspect;
    // portrait phones: pull the camera back & tilt down slightly to keep the table in frame
    const portrait = aspect < 0.82;
    const narrow = aspect < 0.58;
    // iconic IMG_1070 low seated 1st-person wide-angle framing
    this.camera.fov = narrow ? 68 : portrait ? 64 : 60;
    this.camera.updateProjectionMatrix();
    this.camBase.set(0, narrow ? 1.75 : portrait ? 1.55 : 1.35, narrow ? 4.9 : portrait ? 4.1 : 3.35);
    this.camLookTarget.set(0, narrow ? 0.48 : 0.55, narrow ? -0.1 : -0.35);
    this.fitSig = `${w}x${h}`;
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
    if (this.monitorWrap) this.monitorWrap.visible = !roundMode;
    if (this.monitorStand) this.monitorStand.visible = !roundMode;
    // hide low ceiling/plank beams in the 3-4P seated camera so the top opponent's mask is never blocked
    if (this.ceilingBits) this.ceilingBits.forEach((m) => { m.visible = !roundMode; });
    // hide the dealer's extra acting props once we switch to seat figures
    if (this.atmoGroup) this.atmoGroup.visible = true;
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
        fig.visible = false;
        this.seatFigures.push(fig);
        this.scene.add(fig);
      }
    }
    this.dealer.visible = false;
    this.seatFigures.forEach((f, i) => {
      const seat = this.seats[i];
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

  _applyCosmetics() {
    if (!this.ready) return;
    const ds = (typeof document !== 'undefined' && document.body && document.body.dataset) || {};
    const feltTint = { emerald: '#ffffff', obsidian: '#f0d49a', crimson: '#ffb0a4', sapphire: '#a8c8ff' }[ds.felt] || '#ffffff';
    if (this.mat && this.mat.material && this.mat.material.color) this.mat.material.color.set(feltTint);
    const finTint = { steel: '#ffffff', brass: '#f0d19a', blued: '#a9c1e8', gold: '#ffdf9a' }[ds.finish] || '#ffffff';
    if (this.gun) {
      this.gun.traverse((o) => {
        if (!o.isMesh) return;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) if (m && m.color) m.color.set(finTint);
      });
    }
    const shellPair = {
      classic: ['#b72028', '#255cc4'],
      emerald: ['#27c27f', '#b9f06b'],
      amber: ['#ff9f38', '#ffe2a0'],
      violet: ['#a55cff', '#63c8ff'],
    }[ds.shell] || ['#b72028', '#255cc4'];
    const paintShell = (g, col) => {
      if (!g) return;
      g.traverse((o) => {
        if (!o.isMesh) return;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) {
          if (!m) continue;
          if (m.color) m.color.set(col);
          if (m.emissive) m.emissive.set(col);
        }
      });
    };
    paintShell(this.shellRed, shellPair[0]);
    paintShell(this.shellBlue, shellPair[1]);
  }

  _applyState() {
    if (!this.ready || !this.state) return;
    const st = this.state;
    if (Array.isArray(st.seats)) this.seats = st.seats;
    if (typeof st.mySeat === 'number') this.mySeat = st.mySeat;
    this._applyModeLayout();

    // item trays: player's own items (pickable) + opponent(s)
    const ownSig = JSON.stringify(st.items || {});
    const oppSig = JSON.stringify(st.oppItems || st.itemsBySeat || {});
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
    // selection is invalidated whenever the table is no longer interactive
    if (this.selectedItemKey && !st.interactive) this.setSelectedItem(null);
    this._updateRoundDisplays(st);
    // CRT display
    this._drawMonitor(st);
    // aim
    // state.aim: 'self' | 'dealer' | seat id.
    this.setAim(st.aim || null);
  }

  _makeSlotGroup(key, template, index, side, pos) {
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
    const slotScale = { magnifier: 1.45, drink: 1.55, cuffs: 1.5, saw: 1.15, charge: 1.5, invert: 1.3, phone: 1.45, steal: 1.1 };
    prop.scale.multiplyScalar(slotScale[key] || 1.4);
    prop.rotation.y = ((index * 37 + (side === 'player' ? 0 : 19)) % 41) * 0.02 - 0.4;
    g.add(prop);
    const ring = new THREE.Mesh(this.itemRingGeo, this.itemRingMat.clone());
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.004;
    ring.scale.setScalar(1.5);
    g.add(ring);
    // v2.1 raycast precision: a THIN, strictly cell-bounded plate (0.46 × 0.07 × 0.30) centred in the
    // 0.578 × 0.39 grid cell → 4.5–6 cm gap to every neighbouring cell and no tall wall that could
    // block an item behind it from the seated camera.
    const slotHit = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.07, 0.30),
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
    prop.traverse((o) => {
      o.userData.itemKey = key;
    });
    return g;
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
    this.raycastTargets = [this.gunHit, this.dealerHit, this.monitorHit, this.crateHit].filter(Boolean);
    this._setHoverTip(null);
    this.selectedItemKey = null;

    const isMulti = this.mode === 'multi' && Array.isArray(st.seats) && st.seats.length > 1;
    // v2.1 IMG_1074 layout: 2×2 trays, slots at the exact grid-cell centres that makeGridTexture draws.
    const gridPos = (player, i) => {
      const xLeft = [-1.275, -0.70];
      const xRight = [0.70, 1.275];
      const zRows = player ? GRID_ROWS.player : GRID_ROWS.dealer;
      if (i < 4) {
        return new THREE.Vector3(xLeft[i % 2], 0.02, zRows[Math.floor(i / 2)]);
      }
      const j = i - 4;
      return new THREE.Vector3(xRight[j % 2], 0.02, zRows[Math.floor(j / 2)]);
    };
    // 3-4P round turntable: each cardinal seat owns a 2×4 tray at radius 0.98 m (matches _buildRoundTable)
    const ROUND_XS = [-0.433, -0.156, 0.122, 0.400];
    const ROUND_D0 = 0.873;
    const ROUND_DSTEP = 0.185;
    const ROUND_TH = { 0: 0, 1: Math.PI, 2: -Math.PI / 2, 3: Math.PI / 2 };
    const roundPos = (si, i) => {
      const xs = ROUND_XS[i % 4];
      const d = ROUND_D0 + Math.floor(i / 4) * ROUND_DSTEP;
      const th = ROUND_TH[si] || 0;
      const cs = Math.cos(th), sn = Math.sin(th);
      return new THREE.Vector3(xs * cs + d * sn, 0.02, -xs * sn + d * cs);
    };

    const addItems = (inv, placeFn, pickable, sideLabel) => {
      let slot = 0;
      for (const key of ['magnifier', 'drink', 'cuffs', 'saw', 'charge', 'invert', 'phone', 'steal']) {
        const count = Math.min(4, Number(inv && inv[key]) || 0);
        for (let n = 0; n < count && slot < 8; n++) {
          const tpl = this.templates[key] || null;
          const pos = placeFn(slot);
          const g = this._makeSlotGroup(key, tpl, slot, sideLabel, pos);
          this.scene.add(g);
          this.raycastTargets.push(g);
          this.trayGroups.push(g);
          if (pickable) this.pickables.push(g);
          slot += 1;
        }
      }
    };

    if (!isMulti) {
      addItems(st.items || {}, (i) => gridPos(true, i), true, 'player');
      addItems(st.oppItems || {}, (i) => gridPos(false, i), false, 'opp');
    } else {
      // each seat has its own tray zone around the table (round layout for 3–4P)
      const seats = st.seats;
      const roundM = seats.length >= 3;
      for (let si = 0; si < seats.length; si++) {
        const sid = seats[si].id || seats[si].name || String(si);
        const inv = (st.itemsBySeat && st.itemsBySeat[sid]) || (si === this.mySeat ? st.items : null) || {};
        const isMe = si === this.mySeat;
        let placeFn;
        if (roundM) {
          placeFn = (i) => roundPos(si, i);
        } else if (si === 0) placeFn = (i) => gridPos(true, i);
        else placeFn = (i) => gridPos(false, i);
        addItems(inv, placeFn, isMe, isMe ? 'player' : `seat${si}`);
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
  dealerAct(key) {
    if (!this.dealer || this.mode === 'multi') return;
    if (key === 'magnifier' || key === 'saw') {
      this.dealerPropAnim = { key, t: 0, dur: 1.5 };
    } else if (key === 'shoot' || key === 'shotgun') {
      this.dealerRaise('player', 1.7);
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
    this.screenGlow = 1;
  }

  pulseItem(key) {
    // brief pop on the matching 3D prop(s)
    for (const g of this.pickables) {
      if (g.userData.itemKey !== key) continue;
      g.userData.pulse = 1;
    }
  }

  startCrate() {
    this.crateTarget = 1;
  }
  endCrate() {
    this.crateTarget = 0;
  }

  dealFromCrate(who, key) {
    this.pendingDeals = this.pendingDeals || [];
    this.pendingDeals.push({ who, key });
    this._applyPendingDeals();
  }

  _applyPendingDeals() {
    if (!this.pendingDeals || !this.pendingDeals.length) return;
    const remaining = [];
    for (const d of this.pendingDeals) {
      let target = null;
      for (const g of this.raycastTargets) {
        const ud = g.userData || {};
        if (!ud.itemKey || ud.dealT > 0) continue;
        const ownerMatch = d.who === 'player' ? ud.tipOwner === 'player' : ud.tipOwner !== 'player' && ud.tipOwner !== 'crate' && ud.tipOwner !== 'gun' && ud.tipOwner !== 'dealer' && ud.tipOwner !== 'crt';
        if (ud.itemKey === d.key && ownerMatch) {
          target = g;
          break;
        }
      }
      if (target) {
        target.userData.dealT = 1;
        target.userData.dealFrom = new THREE.Vector3(0, 0.34, 1.02);
      } else {
        remaining.push(d);
      }
    }
    this.pendingDeals = remaining;
  }

  // v2.1 upright-standing shell helper (sits on the mat at y≈0.005, 0.12 m tall)
  // v2.1 #28222 flat shell helper: lies FLAT on the mat, long axis fore-to-aft (along Z),
  // centred at the origin horizontally and resting flush on the green felt (y = mat top + half height).
  _makeFlatShell(type, target = 0.12) {
    const tpl = type === 'L' ? this.shellRed : this.shellBlue;
    if (!tpl) return null;
    const s = normalizeShellClone(tpl.clone(true), target);
    s.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(s);
    const sz = b.getSize(new THREE.Vector3());
    if (sz.x >= sz.y && sz.x >= sz.z) s.rotation.y = Math.PI / 2; // X-long → Z-long
    else if (sz.y >= sz.x && sz.y >= sz.z) s.rotation.x = Math.PI / 2; // Y-long → Z-long
    s.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    s.updateMatrixWorld(true);
    const b2 = new THREE.Box3().setFromObject(s);
    const half = Math.max(0.004, (b2.max.y - b2.min.y) / 2);
    s.userData.flatRestY = 0.0185 + half; // grid overlay sits at y≈0.0185 → shell rests flush on the felt
    return s;
  }

  _makeStandingShell(type, target = 0.12) {
    const tpl = type === 'L' ? this.shellRed : this.shellBlue;
    if (!tpl) return null;
    const s = normalizeShellClone(tpl.clone(true), target);
    const b = new THREE.Box3().setFromObject(s);
    const sz = b.getSize(new THREE.Vector3());
    if (sz.x >= sz.y && sz.x >= sz.z) s.rotation.z = Math.PI / 2;
    else if (sz.z >= sz.y && sz.z >= sz.x) s.rotation.x = Math.PI / 2;
    s.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    return s;
  }

  // v2.1 SHELL REVEAL: line up LIVE/BLANK shells on the green mat → slide one-by-one into the breech → 찰칵 pump → return.
  playShellReveal({ live = 0, blank = 0, onLoad = null, onRack = null, onDone = null } = {}) {
    this.cancelShellReveal();
    const types = [...Array(live).fill('L'), ...Array(blank).fill('B')].slice(0, 8);
    const shells = [];
    const n = types.length;
    // v2.1 #28163/#28222: the reveal lineup sits INSIDE the right-side 8-slot SHELL RACK box drawn in
    // makeGridTexture (px 676..960 / 410..470 → world x 0.6588 + i*0.1207, z ≈ -0.0733), next to the
    // centre circle. Each shell lies FLAT on the felt in its own printed slot rectangle, pauses for the
    // subtitle, then flies to the breech.
    const rackX = (i) => 0.6588 + i * 0.1207;
    const rackZ = -0.0733;
    for (let i = 0; i < n; i++) {
      const s = this._makeFlatShell(types[i], 0.12);
      if (!s) continue;
      const x = rackX(i);
      const ry = s.userData.flatRestY || 0.036;
      s.position.set(x, ry, rackZ);
      s.userData._rBase = new THREE.Vector3(x, ry, rackZ);
      s.userData._rType = types[i];
      s.userData._rIdx = i;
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
    const hold = paceMs(2100);
    const gapMs = paceMs(240);
    const flyMs = paceMs(300);
    const rackMs = paceMs(560);
    const tailMs = paceMs(420);
    this.reveal = {
      active: true,
      live, blank,
      shells, n,
      t0: performance.now(),
      hold, gapMs, flyMs, rackMs, tailMs,
      loadT: new Array(n).fill(-1),
      loaded: 0,
      racked: false,
      ended: false,
      onLoad, onRack, onDone,
    };
    return this.reveal;
  }

  cancelShellReveal(finished = false) {
    const r = this.reveal;
    if (!r) return;
    this.reveal = null;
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
    // gentle float / spin of waiting shells
    for (let i = 0; i < r.n; i++) {
      const s = r.shells[i];
      if (!s || s.userData._rGone) continue;
      const start = r.hold + (r.n - 1 - i) * 0 + i * r.gapMs;
      if (r.loadT[i] < 0 && el >= start) {
        r.loadT[i] = el;
      }
      if (r.loadT[i] < 0) {
        // waiting FLAT in its rack slot — only a subtle settle wiggle so it never leaves the slot rectangle
        s.rotation.y = Math.sin(this.time * 1.5 + i) * 0.05;
        s.position.y = (s.userData._rBase ? s.userData._rBase.y : 0.036) + Math.sin(this.time * 2 + i * 0.7) * 0.002;
      } else {
        const p = Math.min(1, (el - r.loadT[i]) / r.flyMs);
        if (p < 1) {
          const e = p * p * (3 - 2 * p);
          const base = s.userData._rBase;
          // breech target: centre of the shotgun receiver (world ~ (0, 0.14, CIRCLE_WORLD_Z + 0.10))
          const bx = 0.02, by = 0.16, bz = CIRCLE_WORLD_Z + 0.12;
          s.position.set(base.x + (bx - base.x) * e, base.y + (by - base.y) * e + Math.sin(p * Math.PI) * 0.22, base.z + (bz - base.z) * e);
          const sc = 1 - e * 0.5;
          s.scale.copy(s.userData._rBaseScale || s.scale).multiplyScalar(1);
          const baseScale = s.userData._rScale0 || (s.userData._rScale0 = s.scale.clone());
          s.scale.copy(baseScale).multiplyScalar(1 - e * 0.55);
          s.rotation.x += 0.02;
          s.rotation.y = e * 2.4;
        } else if (!s.userData._rGone) {
          s.userData._rGone = true;
          s.visible = false;
          r.loaded += 1;
          if (typeof r.onLoad === 'function') { try { r.onLoad(i, s.userData._rType); } catch (_) {} }
        }
      }
    }
    const loadAllAt = r.hold + (r.n ? (r.n - 1) * r.gapMs + r.flyMs : 0);
    if (!r.racked && el >= loadAllAt + 120) {
      r.racked = true;
      this.pumpT = 1;
      if (typeof r.onRack === 'function') { try { r.onRack(); } catch (_) {} }
    }
    if (r.racked && el >= loadAllAt + 120 + r.rackMs + r.tailMs) {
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
      // v2.1 SHELL RACK strip: 8 upright slots centred in the grid-box slots (px 676..960 → world 0.6588 + i*0.1207)
      s.position.set(0.6588 + i * 0.1207, 0.07, -0.0733);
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

  // Round-transition CRT takeover: big ROUND II/III title + sequential HP lightning bars.
  showRoundBanner(text, hpCount = 4, dur = 2300) {
    const now = performance.now();
    this.roundBanner = { text: String(text || 'ROUND'), hpCount: Math.max(1, hpCount | 0), start: now + 260, step: 175, until: now + dur };
    if (this.ready) this._drawMonitor(this.state || {});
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
    // solo: dealer across the table, you near side
    const d = fit(this.projectToScreen(new THREE.Vector3(0, 1.26, -2.42)));
    const y = fit(this.projectToScreen(new THREE.Vector3(0, 0.2, 1.2)));
    out.push({ id: 'dealer', label: 'DEALER', sub: '딜러', x: d.x, y: d.y });
    out.push({ id: 'self', label: 'YOU', sub: '나', x: y.x, y: y.y });
    return out;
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
    s.position.copy(start);
    s.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    this.scene.add(s);
    this.shells.push({
      obj: s,
      vel: new THREE.Vector3((Math.random() * 0.8 + 0.4) * (sawed ? 1.4 : 1), 1.1 + Math.random() * 0.4, (Math.random() * 0.5 + 0.2)),
      spin: new THREE.Vector3((Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9),
      rest: false,
      life: 9999,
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
    const c = this.monitorCanvas;
    if (!c) return;
    const g = c.getContext('2d');
    const W = c.width;
    const H = c.height;
    const font = (px, w = 800) => `${w} ${px}px "Galmuri11", "IBM Plex Mono", monospace`;
    const BG = '#050906';
    const GREEN = '#63ff86';
    const WHITE = '#f2fff4';
    const stepG = (x, y, size, on, color) => {
      g.save();
      g.translate(x, y);
      g.scale(size / 32, size / 32);
      g.beginPath();
      g.moveTo(9, 0); g.lineTo(0, 19); g.lineTo(8.4, 19); g.lineTo(3.4, 32); g.lineTo(19, 12); g.lineTo(10.4, 12); g.closePath();
      if (on) {
        // bright phosphor emerald with a soft glow so HP bolts pop from across the room
        g.shadowColor = color === '#5cff7a' ? 'rgba(92,255,122,0.95)' : 'rgba(255,96,96,0.9)';
        g.shadowBlur = 22;
        g.fillStyle = color;
        g.fill();
        g.shadowBlur = 0;
        g.lineWidth = 2.6;
        g.strokeStyle = 'rgba(240,255,244,0.92)';
        g.stroke();
      } else {
        g.strokeStyle = '#2c7a52';
        g.lineWidth = 4.4;
        g.stroke();
      }
      g.restore();
    };
    const scan = () => {
      g.fillStyle = 'rgba(92,255,122,0.045)';
      for (let y = 0; y < H; y += 8) g.fillRect(0, y, W, 3);
    };
    // ---- Round-transition banner takeover ----
    const rb = this.roundBanner;
    if (rb) {
      const now = performance.now();
      if (now > rb.until) {
        this.roundBanner = null;
      } else {
        g.fillStyle = BG; g.fillRect(0, 0, W, H);
        scan();
        g.strokeStyle = GREEN; g.lineWidth = 8; g.strokeRect(16, 16, W - 32, H - 32);
        const revealed = Math.max(0, Math.min(rb.hpCount, Math.floor((now - rb.start) / rb.step) + 1));
        const n = Math.min(6, rb.hpCount);
        g.textAlign = 'center'; g.textBaseline = 'top';
        g.fillStyle = GREEN;
        g.font = font(150);
        g.fillText(rb.text, W / 2, 52);
        g.fillStyle = '#1f7a48'; g.fillRect(70, 232, W - 140, 6);
        const step = Math.min(130, (W - 330 - 40) / n);
        g.textAlign = 'left';
        g.font = font(64);
        g.fillStyle = WHITE; g.fillText('DEALER', 70, 290);
        for (let i = 0; i < n; i++) stepG(340 + i * step, 282, 92, i < revealed, GREEN);
        g.fillStyle = GREEN; g.fillText('YOU', 70, 470);
        for (let i = 0; i < n; i++) stepG(340 + i * step, 462, 92, i < revealed, GREEN);
        g.font = font(40); g.fillStyle = GREEN; g.textAlign = 'center';
        g.fillText(revealed >= rb.hpCount ? 'ALL SYSTEMS READY' : `LOADING HP ${revealed}/${rb.hpCount}`, W / 2, 660);
        g.textAlign = 'left';
        if (this.monitorTex) this.monitorTex.needsUpdate = true;
        return;
      }
    }
    const s = st || {};
    const rem = s.remaining || { live: 0, blank: 0 };
    const maxHp = Math.max(1, Math.min(6, Number(s.maxHp) || 1));
    g.fillStyle = BG;
    g.fillRect(0, 0, W, H);
    scan();
    g.textBaseline = 'top';

    if (s.mode === 'multi' && Array.isArray(s.seats)) {
      // multi (2P square table only)
      const alive = s.seats.filter((p) => !(s.hpBySeat && s.hpBySeat[p.id] <= 0)).length;
      g.textAlign = 'left';
      g.fillStyle = GREEN; g.font = font(56);
      g.fillText(`ALIVE ${alive}/${s.seats.length}`, 34, 22);
      g.fillStyle = '#1f7a48'; g.fillRect(28, 96, W - 56, 6);
      let y = 116;
      s.seats.slice(0, 4).forEach((p) => {
        const hp = s.hpBySeat ? Number(s.hpBySeat[p.id]) || 0 : 0;
        g.fillStyle = hp > 0 ? WHITE : '#3c4a41';
        g.font = font(54);
        g.fillText(String(p.name || '?').toUpperCase().slice(0, 8), 34, y);
        const n = Math.min(6, maxHp);
        const step = Math.min(84, (W - 560 - 24) / n);
        for (let i = 0; i < n; i++) stepG(560 + i * step, y, 66, i < hp, GREEN);
        y += 100;
      });
      g.textAlign = 'left';
    } else {
      // SOLO — huge, razor-sharp, decluttered:
      //   DEALER (name) + 6 huge phosphor ⚡ bolts, YOU + 6 huge bolts, BIG LIVE / BLANK, ROUND n/3
      const hpDealer = s.hp ? Number(s.hp.dealer) || 0 : 0;
      const hpMe = s.hp ? Number(s.hp.player) || 0 : 0;
      const boD = !!(s.blackout && s.blackout.dealer);
      const boP = !!(s.blackout && s.blackout.player);
      // v2.1 IMG_1098: blackout flicker stays STRICTLY on that side's HP ⚡ bar (DEALER row / YOU row) with a
      // tiny OFFLINE tag — the BIG LIVE / BLANK counters below y=502 stay 100% unobstructed ALWAYS.
      const boAge = performance.now() - (this.blackoutAt || 0);
      const boFlick = boAge < 2100 ? Math.sin(boAge / 60) > -0.2 : Math.sin(performance.now() / 900) > 0.86;
      const boBand = (y0) => {
        g.fillStyle = boFlick ? 'rgba(92,12,16,0.94)' : 'rgba(40,8,10,0.9)';
        g.fillRect(26, y0, W - 52, 126);
        g.strokeStyle = boFlick ? '#ff5c5c' : '#7c2327';
        g.lineWidth = 6;
        g.strokeRect(26, y0, W - 52, 126);
      };
      const boTag = (y) => {
        g.textAlign = 'right';
        g.fillStyle = boFlick ? '#ff5c5c' : '#9a3034';
        g.font = font(46);
        g.fillText('OFFLINE', W - 36, y);
        g.textAlign = 'left';
      };
      const n = maxHp;
      const step = Math.min(154, (W - 80 - 112) / n);
      g.textAlign = 'left';
      g.fillStyle = WHITE; g.font = font(88);
      g.fillText('DEALER', 36, 18);
      if (boD) boTag(46);
      else {
        g.fillStyle = GREEN; g.font = font(64); g.textAlign = 'right';
        g.fillText(`${hpDealer}/${maxHp}`, W - 36, 36);
        g.textAlign = 'left';
      }
      if (boD) boBand(112);
      for (let i = 0; i < n; i++) stepG(40 + i * step, 122, 108, i < hpDealer, boD ? '#ff6060' : GREEN);
      g.textAlign = 'left';
      g.fillStyle = WHITE; g.font = font(88);
      g.fillText('YOU', 36, 258);
      if (boP) boTag(286);
      else {
        g.fillStyle = GREEN; g.font = font(64); g.textAlign = 'right';
        g.fillText(`${hpMe}/${maxHp}`, W - 36, 276);
        g.textAlign = 'left';
      }
      if (boP) boBand(352);
      for (let i = 0; i < n; i++) stepG(40 + i * step, 362, 108, i < hpMe, boP ? '#ff6060' : GREEN);
      g.fillStyle = '#1f7a48'; g.fillRect(28, 502, W - 56, 6);
      // BIG LIVE / BLANK counters
      g.font = font(112);
      g.textAlign = 'left';
      g.fillStyle = '#ff646c';
      g.fillText(`LIVE ${Number(rem.live) || 0}`, 28, 528);
      g.textAlign = 'right';
      g.fillStyle = '#86d2ff';
      g.fillText(`BLANK ${Number(rem.blank) || 0}`, W - 28, 528);
      g.textAlign = 'left';
      g.font = font(58);
      g.fillStyle = GREEN;
      g.fillText(`ROUND ${s.round || 1}/3`, 36, 672);
      if (s.peeked) {
        g.textAlign = 'right';
        g.fillStyle = s.peeked === 'L' ? '#ff8b90' : '#9bd6ff';
        g.fillText(s.peeked === 'L' ? 'NEXT: LIVE!' : 'NEXT: BLANK', W - 36, 672);
        g.textAlign = 'left';
      }
    }
    if (this.monitorTex) this.monitorTex.needsUpdate = true;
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
    const dt = Math.min(0.05, (this._clock ? (performance.now() - this._clock) / 1000 : 0.016));
    this._clock = performance.now();
    this.time += dt;
    if (!this.ready) return;
    const now = performance.now();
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
      const ang = Math.sin(this.time * 0.13) * 0.42;
      const rad = 4.1 + Math.sin(this.time * 0.21) * 0.2;
      this.camBase.set(Math.sin(ang) * (portrait ? 1.5 : rad), (portrait ? 2.1 : 1.95) + Math.sin(this.time * 0.37) * 0.07, Math.cos(ang) * (portrait ? 5.2 : rad) + 0.12);
      this.camLookTarget.set(0, portrait ? 0.32 : 0.42, -0.15);
    } else if (revealActive) {
      // v2.1 SHELL REVEAL: smooth tilt down onto the green mat + gun circle
      this.camBase.set(0, narrow ? 3.15 : portrait ? 2.85 : 2.46, narrow ? 4.5 : portrait ? 3.7 : 2.78);
      this.camLookTarget.set(0, 0.02, narrow ? 0.26 : 0.24);
      wantFov = narrow ? 62 : portrait ? 58 : 54;
    } else if (isPlay && roundMode) {
      // v2.1 IMG_1081: LOW SEATED 1st-person view across the round turntable
      const inspect = !!(this.aimSelect || (this.hover && this.hover.interactive) || this.selectedItemKey);
      if (inspect) {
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
      const mp = new THREE.Vector3();
      if (this.monitorWrap) this.monitorWrap.getWorldPosition(mp);
      this.camBase.set(narrow ? 0.55 : 1.2, narrow ? 1.15 : 1.15, narrow ? 3.1 : 2.35);
      this.camLookTarget.copy(mp).add(new THREE.Vector3(0, 0.32, 0));
    } else if (isPlay && this.aimSelect) {
      // high-angle table view while choosing a target
      this.camBase.set(0, narrow ? 3.5 : 3.2, narrow ? 4.4 : 3.1);
      this.camLookTarget.set(0, 0.04, 0.02);
    } else if (isPlay && st.crateActive) {
      // f_03/f_04 crate opening beat: tilt-down onto the front-centre supply crate + trays
      this.camBase.set(0, narrow ? 2.4 : 2.45, narrow ? 3.5 : 2.95);
      this.camLookTarget.set(0, 0.02, narrow ? 0.78 : 0.86);
    } else if (isPlay && (selfAim || (st.aim && st.aim !== 'self'))) {
      // eye-level 1st-person aim toward the Dealer / opponent (or knife-edge self aim)
      let target = new THREE.Vector3(0, 0.82, -2.12);
      let sideX = 0;
      if (this.mode === 'multi' && Array.isArray(this.seats) && st.aim && st.aim !== 'self') {
        const idx = this.seats.findIndex((s) => (s.id || s.name) === st.aim || String(s.id) === String(st.aim));
        if (idx === 1) target.set(0, 0.66, -2.25);
        else if (idx === 2) { target.set(-2.25, 0.66, 0); sideX = -0.5; }
        else if (idx === 3) { target.set(2.25, 0.66, 0); sideX = 0.5; }
      }
      if (roundMode) {
        this.camBase.set(sideX, narrow ? 1.5 : 1.34, narrow ? 2.5 : 2.1);
        if (selfAim) target.set(0, 0.8, 0.0);
      } else {
        this.camBase.set(sideX, narrow ? 1.18 : 1.12, narrow ? 1.55 : 1.08);
      }
      this.camLookTarget.copy(target);
      wantFov = narrow ? 62 : 56;
    } else if (isPlay && !roundMode) {
      // iconic low seated 1st-person eye-level view; gently tilts down ONLY while inspecting items or just after deal
      const hoverItem = !!(this.hover && this.hover.interactive) || !!this.selectedItemKey;
      const inspect = (hoverItem || now < (this.inspectHoldUntil || 0)) && this.pickables && this.pickables.length > 0;
      if (inspect) {
        this.camBase.set(0, narrow ? 2.65 : 2.45, narrow ? 4.15 : 3.05);
        this.camLookTarget.set(0, 0.04, narrow ? 0.12 : 0.18);
      } else {
        this.camBase.set(0, narrow ? 1.75 : portrait ? 1.55 : 1.35, narrow ? 4.9 : portrait ? 4.1 : 3.35);
        this.camLookTarget.set(0, narrow ? 0.48 : 0.55, narrow ? -0.1 : -0.35);
      }
    }
    if (this.camera && Math.abs(this.camera.fov - wantFov) > 0.05) {
      this.camera.fov += (wantFov - this.camera.fov) * Math.min(1, dt * 5.5);
      this.camera.updateProjectionMatrix();
    }
    this.camPos.lerp(this.camBase, 1 - Math.pow(0.002, dt));
    this.camLook.lerp(this.camLookTarget, 1 - Math.pow(0.002, dt));
    if (this.mode === 'gliding' && now >= this.glideUntil) {
      this.mode = 'home-done';
      const cb = this.glideCb;
      this.glideCb = null;
      if (cb) {
        try { cb(); } catch (_) {}
      }
    }
    this.camera.position.copy(this.camPos);
    if (this.shake > 0.0005) {
      this.camera.position.x += (Math.random() - 0.5) * this.shake;
      this.camera.position.y += (Math.random() - 0.5) * this.shake;
      this.shake *= Math.pow(0.0008, dt);
    }
    this.camera.lookAt(this.camLook);
    this.camera.rotation.z += Math.sin(this.time * 0.6) * 0.0025;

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
        this.gunPivot.rotation.set(0.02, 0.9, 0.05);
      } else {
        const swayX = Math.sin(this.time * 1.15) * 0.008;
        const swayY = Math.cos(this.time * 0.86) * 0.006;
        const rec = this.recoil;
        const eyeAim = !!(st.aim && st.aim !== 'self');
        if (this.aimSelect) {
          // IMG_1075: shotgun lifts diagonally across the foreground for target pick
          this.gunPivot.position.set(-0.02 + swayX, 0.46 + swayY, 1.12);
          this.gunPivot.rotation.set(-0.26, 0.9, 0.4);
        } else if (selfAim) {
          // v2.1 SELF-AIM: muzzle pulls close to the player's face with tense hand tremor
          const trX = (Math.sin(this.time * 53) + Math.sin(this.time * 87) * 0.6) * 0.0055;
          const trY = (Math.cos(this.time * 47) + Math.sin(this.time * 79) * 0.5) * 0.0045;
          const trR = Math.sin(this.time * 61) * 0.022 + Math.sin(this.time * 113) * 0.009;
          this.gunPivot.position.set(0.13 + swayX + trX, 0.44 + swayY + trY - rec * 0.02, 0.30 + rec * 0.2 + pumpOff);
          this.gunPivot.rotation.set(-0.22 + rec * 0.34, Math.PI - 0.015 + trX * 2.2, 0.05 + trR + rec * 0.08);
        } else if (eyeAim) {
          // IMG_1077: close barrel-down-the-middle eye-level aim (stock safely in front of camera, never clipping)
          this.gunPivot.position.set(0.2 + swayX, 0.5 + swayY - rec * 0.02, 0.28 + rec * 0.2 + pumpOff);
          this.gunPivot.rotation.set(-this.gunPitch - 0.06 + rec * 0.34, this.gunYaw - 0.04, 0.06 + Math.sin(this.time * 0.7) * 0.01 + rec * 0.08);
        } else {
          // default tactical table view: shotgun rests diagonally dead-centre inside the enlarged circle (IMG_1074)
          this.gunPivot.position.set(swayX, 0.022 + swayY, CIRCLE_WORLD_Z + pumpOff);
          this.gunPivot.rotation.set(0.02 - pumpOff * 0.3, 0.9, 0.04);
        }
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
      if (this.gunRing) {
        const idleRing = canTapGun ? 0.24 + Math.sin(this.time * 3.4) * 0.08 : 0;
        const ringOp = Math.max(amt * 0.85, idleRing);
        this.gunRing.visible = ringOp > 0.01;
        this.gunRing.material.opacity = ringOp;
        const rs = 1 + amt * 0.07 + Math.sin(this.time * 4.2) * 0.015 * (0.3 + amt);
        this.gunRing.scale.set(1.0 * rs, 1.0 * rs, 1);
      }
      if (this.gun && this._gunMats && this._gunMats.length) {
        const sc = 1 + amt * 0.05;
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
      if (this._rbTick % 4 === 0) this._drawMonitor(st);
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
    // v2.1 rising-hatch supply crate (rise → open lid → deal → close → sink back into the table)
    if (this.crate) {
      const wantUp = this.mode === 'home' ? 1 : this.crateActiveNow ? 1 : 0;
      if (wantUp) {
        this.crateRaise = Math.min(1, this.crateRaise + dt * 2.2);
        if (this.crateRaise > 0.7) this.crateOpen = Math.min(1, this.crateOpen + dt * 3.6);
      } else {
        if (this.crateOpen > 0.02) this.crateOpen = Math.max(0, this.crateOpen - dt * 4.4);
        else this.crateRaise = Math.max(0, this.crateRaise - dt * 1.9);
      }
      const er = 1 - Math.pow(1 - this.crateRaise, 3);
      if (this.crateLid) this.crateLid.rotation.x = -this.crateOpen * 1.85;
      if (this.crateGlow) this.crateGlow.material.opacity = this.crateOpen * (0.72 + Math.sin(this.time * 5) * 0.12);
      if (this.crateLight) this.crateLight.intensity = this.crateOpen * 2.8;
      const wobble = this.crateOpen > 0.05 ? Math.sin(this.time * 1.3) * 0.0015 : 0;
      this.crate.position.set(0, this.crateSinkY + (this.crateBaseY - this.crateSinkY) * er + wobble, 1.02);
      this.crate.rotation.z = Math.sin(this.crateRaise * Math.PI * 3) * 0.012 * (1 - this.crateRaise) * wantUp;
      this.crate.visible = this.mode === 'home' || this.crateActiveNow || this.crateRaise > 0.001 || this.crateOpen > 0.02;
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
        if (sh.obj.position.y <= 0.035) {
          sh.obj.position.y = 0.035;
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
        const cuffed = !!(fig === this.dealer && this.state && this.state.cuffed);
        const hm = fig === this.dealer && this.dealerGun && this.dealerGun.visible ? (this.dealerGunAnim && this.dealerGunAnim.mode) : null;
        const kk = Math.min(1, dt * 9);
        let targets = null;
        // v2.1 #28233: hands pulled close together cradling the stock (left) and pump forend (right) of the
        // angled shotgun — natural shotgun grip, NOT wide palm-up presenting hands.
        if (hm === 'raise') {
          targets = [
            { x: -0.05, y: 0.525, z: 1.2, rx: 1.92, rz: 0.98, ry: 0.5 },
            { x: 0.115, y: 0.525, z: 1.35, rx: 1.86, rz: -0.94, ry: -0.44 },
          ];
        } else if (hm === 'self') {
          targets = [
            { x: -0.05, y: 0.58, z: 1.33, rx: 1.2, rz: 0.6, ry: 0.32 },
            { x: 0.2, y: 0.56, z: 1.26, rx: 1.15, rz: -0.56, ry: -0.32 },
          ];
        } else if (hm === 'pump') {
          targets = [
            { x: -0.15, y: 0.555, z: 1.335, rx: 1.14, rz: 0.56, ry: 0.4 },
            { x: 0.13, y: 0.545, z: 1.315, rx: 1.1, rz: -0.52, ry: -0.4 },
          ];
        }
        fig.userData.hands.forEach((h, i) => {
          const sx = i === 0 ? -1 : 1;
          const tx = targets ? targets[i].x : sx * (cuffed ? 0.17 : 0.42);
          const ty = targets ? targets[i].y : 0.16;
          const tz = targets ? targets[i].z : cuffed ? 1.06 : 1.02;
          const trz = targets ? targets[i].rz : sx * (cuffed ? 0.3 : 0.14);
          const trx = targets ? targets[i].rx : Math.PI / 2.05;
          const try_ = targets ? targets[i].ry : 0;
          h.position.x += (tx - h.position.x) * kk;
          h.position.y += (ty - h.position.y) * kk;
          h.position.z += (tz - h.position.z) * kk;
          h.rotation.x += (trx - h.rotation.x) * kk;
          h.rotation.z += (trz - h.rotation.z) * kk;
          h.rotation.y += (try_ - h.rotation.y) * kk;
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
            a.dur = 0.55;
            this.dealer.visible = false;
          }
        }
      } else if (a.mode === 'wait') {
        a.t += dt;
        if (a.t >= a.dur) {
          a.mode = 'rise';
          a.t = 0;
          a.dur = 1.2;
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
        if (!ga || ga.mode === 'idle' || !this.dealer.visible) {
          this.dealerGun.visible = false;
        } else {
          ga.t += dt;
          const p = Math.min(1, ga.t / ga.dur);
          const g = this.dealerGun;
          g.visible = true;
          if (ga.mode === 'raise') {
            const e = 1 - Math.pow(1 - Math.min(1, p * 3), 2.4);
            const settle = p > 0.34 ? Math.sin(this.time * 1.7) * 0.007 : 0;
            // v2.1 #28233: 3/4 yaw across the chest so the barrel + wood stock silhouette visibly reads
            // (no dead-centre foreshortening), held between the two cradled gloves.
            g.position.set(0.06 + settle, 0.22 + 0.36 * e + settle * 0.5, 1.1 + 0.2 * e);
            g.rotation.set(-0.1 + Math.max(0, p - 0.78) * 1.1, Math.PI + 0.62 + settle * 1.6, 0.16 + Math.sin(this.time * 2.1) * 0.014);
            if (p >= 1) this.dealerGunAnim = { mode: 'idle', t: 0, dur: 0 };
          } else if (ga.mode === 'self') {
            // dealer points the shotgun at their own mask with the same nervous micro-tremor
            const tr = Math.sin(this.time * 57) * 0.011 + Math.sin(this.time * 89) * 0.005;
            g.position.set(0.08 + tr * 0.4, 0.58, 1.22);
            g.rotation.set(0.22 + tr * 0.5, Math.PI * 0.6, 0.28 + tr);
            if (p >= 1) this.dealerGunAnim = { mode: 'idle', t: 0, dur: 0 };
          } else if (ga.mode === 'pump') {
            // horizontal chest-level pump rack: 찰칵!
            const slide = Math.sin(Math.min(1, p * 1.7) * Math.PI) * 0.1;
            g.position.set(0.02 - slide, 0.58, 1.3);
            g.rotation.set(0.05, Math.PI / 2, 0.1);
            if (p >= 1) this.dealerGunAnim = { mode: 'idle', t: 0, dur: 0 };
          }
        }
      }
      // v2.1 STRICT: ONLY ONE shotgun mesh visible at a time — the tabletop gun hides while the dealer holds theirs
      if (this.gunPivot) this.gunPivot.visible = !(this.dealerGun && this.dealerGun.visible);
      // dealer acting props (magnifier peek / saw barrel)
      if (this.dealerPropAnim) {
        const pa = this.dealerPropAnim;
        pa.t += dt;
        const p = Math.min(1, pa.t / pa.dur);
        const prop = pa.key === 'magnifier' ? this.dealerMagnifier : this.dealerSaw;
        if (prop) {
          prop.visible = true;
          const e = Math.sin(p * Math.PI);
          if (pa.key === 'magnifier') {
            prop.position.set(0.11, 0.3 + 0.3 * e, 1.1 + 0.14 * e);
            prop.rotation.set(-0.3 + e * 0.38, Math.sin(this.time * 2.6) * 0.42, e * 0.2);
          } else {
            prop.position.set(0.34 - e * 0.34, 0.42 + 0.1 * e, 1.18);
            prop.rotation.set(0.22, 0.4 + Math.sin(this.time * 9) * 0.18, 0.3 + Math.sin(this.time * 7) * 0.12);
          }
        }
        if (p >= 1) {
          if (prop) prop.visible = false;
          this.dealerPropAnim = null;
        }
      } else {
        if (this.dealerMagnifier) this.dealerMagnifier.visible = false;
        if (this.dealerSaw) this.dealerSaw.visible = false;
      }
    }
    if (this.seatFigures) this.seatFigures.forEach(dealerMove);
    if (this.flinch > 0) this.flinch = Math.max(0, this.flinch - dt * 3.4);

    // hover / selected / pulse item scales
    if (this.hover && this.mode !== 'home') {
      this._tipTick = (this._tipTick || 0) + 1;
      if (this._tipTick % 3 === 0) this._emitHover();
    }
    for (const g of this.raycastTargets) {
      const ud = g.userData;
      if (!ud || !ud.itemKey) continue;
      if (ud.dealT > 0) {
        // item flies out of the open supply hatch and arcs into its tabletop slot
        ud.dealT = Math.max(0, ud.dealT - dt * 2.1);
        const p = 1 - ud.dealT;
        const e = 1 - Math.pow(1 - p, 2.2);
        const from = ud.dealFrom || new THREE.Vector3(0, 0.34, 1.02);
        const base = ud.basePos || new THREE.Vector3(0, ud.baseY, 0);
        g.position.x = from.x + (base.x - from.x) * e;
        g.position.z = from.z + (base.z - from.z) * e;
        g.position.y = base.y + Math.sin(p * Math.PI) * 0.3;
        g.scale.setScalar(0.45 + 0.55 * e);
        g.rotation.y = (1 - e) * 3.5;
        if (ud.ring) ud.ring.material.opacity = 0;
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
      const base = ud.basePos;
      if (base) {
        g.position.x = base.x;
        g.position.z = base.z;
      }
      g.position.y = ud.baseY + Math.sin(this.time * 2 + (ud.baseY * 17)) * 0.004 + (ud.hover ? 0.025 : 0) + (sel ? 0.05 + Math.sin(this.time * 6.5) * 0.008 : 0) + (stealHi ? 0.02 + Math.sin(this.time * 5.5 + (base ? base.x * 8 : 0)) * 0.006 : 0);
      g.rotation.y = isMine ? Math.sin(this.time * 0.8 + (base ? base.x * 9 : 0)) * 0.04 : Math.sin(this.time * 0.6 + (base ? base.z * 9 : 0)) * 0.03;
      if (ud.ring) ud.ring.material.opacity = sel || stealHi ? 1.0 : ud.hover ? 1.0 : isMine ? 0.42 : 0.2;
      if (ud.ring) ud.ring.material.color.set(sel || stealHi || ud.hover ? 0xffe9bd : isMine ? 0xf2c46d : 0xc25a5a);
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

    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.destroyed = true;
    cancelAnimationFrame(this._raf);
    if (this._cleanup) this._cleanup();
    try {
      if (this.renderer) {
        this.renderer.dispose();
        try {
          this.renderer.forceContextLoss();
        } catch (_) {}
        if (this.renderer.domElement && this.renderer.domElement.parentNode) {
          this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
        }
      }
    } catch (_) {}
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
