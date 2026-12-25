// ─────────────────────────────────────────────────────────────────────────────
// DEBT PIT v2.0 — 1인칭 3D 독방 씬 (단일 WebGLRenderer · 1-WebGL-컨텍스트)
// 19종 전용 실사 .glb (모두 CC BY 4.0 · WebP 경량화) 을 하나의 WebGL 씬에 배치.
//   the_room · jennings_slot · dystopian_atm · vintage_telephone · hatch · solitary_door
//   wooden_drawer · skull_salazar · roman_coins · sapphire_dice · horseshoe · skeleton_key
//   fine_gold_bar · diamond · reception_bell · skull_lantern · cthulhu_artifact
//   old_lock_and_key · gold_coin
// ─────────────────────────────────────────────────────────────────────────────
import * as T from '../assets/vendor/three.module.js';
import { GLTFLoader } from '../assets/vendor/GLTFLoader.js';

const BASE = './assets/3d/';

// 도감(3D SHOWCASE) 목록 — 19종 전원
export const GALLERY = [
  { id: 'room',      ko: '벽돌 독방',          en: 'The Room',              by: 'brewed-e',              role: '메인 3D 배경',        note: '스포트라이트가 떨어지는 어두운 벽돌 밀실' },
  { id: 'slot',      ko: 'Jennings 슬롯머신',   en: 'Jennings Four Star Chief', by: 'Klinepeter',        role: '정면 슬롯 · 라이브 릴', note: '5×3 릴 스크린과 3D 레버가 달린 빈티지 슬롯' },
  { id: 'atm',       ko: '디스토피아 ATM',      en: 'Dystopian Gritty Cash Machine', by: 'BatOnDrugs', role: '좌측 ATM · 이자/빚 납부', note: '녹슨 철제 현금 인출기 — 예치·출금·빚 상환' },
  { id: 'phone',     ko: '빈티지 전화기',       en: 'Vintage Telephone',      by: 'mvrc.art (Maxim Mavrichev)', role: '우측 전화 · 계약 3지선다', note: '저당 / 붉은 / 백색 전화가 울리는 자리' },
  { id: 'drawer',    ko: '고목 유물 서랍장',    en: 'Wooden Drawer',          by: 'mkky',                  role: '우측 서랍장 · 유물 보관', note: '115노드 9칸 서랍 — 열면 서랍이 실제로 빠진다' },
  { id: 'hatch',     ko: '바닥 철제 해치',      en: 'Hatch',                  by: 'brtgames2019',          role: '마감 실패 · 추락',    note: '빚을 못 갚으면 뚜껑이 열리고 아래로 떨어진다' },
  { id: 'door',      ko: '독방 철문',           en: 'Door Of The Solitary Cell Of The Prison', by: 'ahmagh2e', role: 'D9 탈출 · 엔딩', note: '1,000,000을 갚으면 철문이 열린다' },
  { id: 'skull',     ko: '흑금 해골 살라자르',  en: 'Skull Salazar',          by: 'jvitorsouzadesign',     role: '666 저주',            note: '666이 터질 때 붉은 안광과 함께 나타난다' },
  { id: 'cthulhu',   ko: '고대 청동 우상',      en: 'Ancient Bronze Cthulhu Artifact', by: 'INGSOC1984',   role: '저주 토템',           note: '서랍장 위에 세워 둔 저주 유물' },
  { id: 'coins',     ko: '로마 금화 산더미',    en: 'Roman Coins',            by: 'denis_cliofas',         role: '자산 비례 코인 더미', note: '모은 돈이 목표에 가까울수록 커진다' },
  { id: 'lantern',   ko: '해골 랜턴',           en: 'Skull Lantern',          by: 'brendanwood872',        role: '천장 조명 소품',      note: '사슬에 매달린 촛불 해골 등불' },
  { id: 'dice',      ko: '사파이어 주사위',     en: 'Metallic + Sapphire Dice', by: 'mo7amed85',           role: '테이블 소품',         note: '다크 메탈 사파이어 눈금 주사위' },
  { id: 'horseshoe', ko: '강철 편자',           en: 'Horse Shoe',             by: 'GetDeadEntertainment',  role: '테이블 소품',         note: '행운 상징 강철 편자' },
  { id: 'skey',      ko: '황동 해골 열쇠',      en: 'Key',                    by: 'Gektark',               role: '테이블 소품',         note: '서랍·해치 해금을 상징하는 해골 열쇠' },
  { id: 'goldbar',   ko: '999.9 순금괴',        en: 'Fine Gold Bar',          by: 'incg5764',              role: '테이블 소품 · 탈출',  note: 'FINE GOLD 999.9 각인 금괴' },
  { id: 'diamond',   ko: '스파클 다이아몬드',   en: 'Diamond',                by: 'KarolinaRenkiewicz',    role: '테이블 소품',         note: '컷 다이아몬드' },
  { id: 'bell',      ko: '구리 리셉션 벨',      en: 'Reception Bell',         by: 'risteralline',          role: '테이블 소품',         note: '구리 데스크 벨' },
  { id: 'lockkey',   ko: '낡은 자물쇠와 열쇠',  en: 'Old Lock and Key',       by: 'drobluda',              role: '바닥 소품',           note: '녹슨 철제 자물쇠와 열쇠 세트' },
  { id: 'goldcoin',  ko: '3D 금화',             en: 'CC0 - Gold Coin Blank',  by: 'plaggy',                role: '잭팟 금화 분수',      note: 'InstancedMesh로 쏟아지는 3D 금화' },
];

const FILES = {
  room: 'the_room.glb', slot: 'jennings_slot.glb', atm: 'dystopian_atm.glb', phone: 'vintage_telephone.glb',
  hatch: 'hatch.glb', door: 'solitary_door.glb', drawer: 'wooden_drawer.glb', skull: 'skull_salazar.glb',
  coins: 'roman_coins.glb', dice: 'sapphire_dice.glb', horseshoe: 'horseshoe.glb', skey: 'skeleton_key.glb',
  goldbar: 'fine_gold_bar.glb', diamond: 'diamond.glb', bell: 'reception_bell.glb', lantern: 'skull_lantern.glb',
  cthulhu: 'cthulhu_artifact.glb', lockkey: 'old_lock_and_key.glb', goldcoin: 'gold_coin.glb',
};
// 로딩 우선순위 — 배경방 + 슬롯 + 전화 + ATM 먼저, 소품·해치·문은 순차
const LOAD_ORDER = ['room', 'slot', 'lantern', 'phone', 'atm', 'drawer', 'hatch', 'door', 'coins', 'cthulhu', 'bell',
  'horseshoe', 'dice', 'skey', 'goldbar', 'diamond', 'lockkey', 'skull', 'goldcoin'];

const PRESETS = {
  overview: { p: [0.05, 1.56, 2.38], t: [0.12, 1.16, -1.40], fov: 56 },
  slot:     { p: [0.52, 1.14, 1.74], t: [0.52, 0.98, -0.72], fov: 44 },
  atm:      { p: [-0.30, 1.24, 0.42], t: [-1.62, 1.02, -1.32], fov: 46 },
  phone:    { p: [0.95, 1.34, 0.34], t: [1.50, 1.06, -1.28], fov: 38 },
  drawer:   { p: [0.80, 1.08, 0.78], t: [1.68, 0.52, -1.12], fov: 46 },
  hatch:    { p: [0.0, 1.64, 2.52], t: [0.0, 0.22, 0.55], fov: 56 },
  door:     { p: [-0.80, 1.55, 0.45], t: [0.0, 1.42, -2.86], fov: 56 },
  curse:    { p: [0.10, 1.45, 1.08], t: [0.10, 1.40, -0.90], fov: 50 },
  ending:   { p: [-0.78, 1.55, 0.05], t: [0.0, 1.45, -2.86], fov: 58 },
};

const cam = { p: new T.Vector3(0, 1.62, 2.46), t: new T.Vector3(0.05, 1.22, -1.45), fov: 56 };

export async function createRoom(canvas, hooks = {}) {
  const { onPick = () => {}, onLoaded = () => {}, onProgress = () => {} } = hooks;

  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  let ctxLost = 0;
  let ctxLostNow = false;
  canvas.addEventListener('webglcontextlost', () => { ctxLost++; ctxLostNow = true; try { console.warn('[dp-room] CONTEXT LOST', screen, focusName, 'loaded', loaded.length); } catch (_) {} }, false);
  canvas.addEventListener('webglcontextrestored', () => { ctxLostNow = false; try { forceFrame = true; console.warn('[dp-room] CONTEXT RESTORED'); } catch (_) {} }, false);
  renderer.setClearColor(0x050403, 1);
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.22;
  renderer.shadowMap.enabled = false;
  let dprCap = 2;
  const isMobile = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent || '');
  if (isMobile) dprCap = 1.75;
  renderer.setPixelRatio(Math.min(dprCap, window.devicePixelRatio || 1));
  // software / low-power GPU detection (SwiftShader · llvmpipe) → adaptive low-power profile
  let softGpu = false;
  try {
    const gl = renderer.getContext();
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const rn = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : '');
    softGpu = /swiftshader|llvmpipe|software|basic render/i.test(rn);
  } catch (_) {}
  let qualityLevel = 0, built = false, forceFrame = true; // 0 full · 1 reduced · 2 low-power
  function applyQuality(lv) {
    lv = Math.max(0, Math.min(2, lv | 0));
    if (lv === qualityLevel) return;
    qualityLevel = lv;
    if (lv === 1) { dprCap = Math.min(dprCap, 1.0); }
    if (lv === 2) { dprCap = Math.min(dprCap, 0.62); }
    try { resize(); } catch (_) {}
    if (built) { try { applyQualityToScene(); } catch (_) {} }
    forceFrame = true;
  }
  if (softGpu) { qualityLevel = -1; applyQuality(2); }

  const scene = new T.Scene();
  scene.background = new T.Color(0x050403);
  const camera = new T.PerspectiveCamera(56, 1, 0.03, 60);
  camera.position.copy(cam.p); camera.lookAt(cam.t);

  // ── environment (metal reflections) — one small PMREM, built once
  let envRT = null;
  try {
    const c = document.createElement('canvas'); c.width = 256; c.height = 128;
    const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, 128);
    gr.addColorStop(0, '#0b0805'); gr.addColorStop(0.36, '#2a1b0e'); gr.addColorStop(0.5, '#8a5a22');
    gr.addColorStop(0.58, '#ffcf7a'); gr.addColorStop(0.72, '#5a3a16'); gr.addColorStop(1, '#080503');
    g.fillStyle = gr; g.fillRect(0, 0, 256, 128);
    for (const [x, y, r, col] of [[70, 42, 46, 'rgba(255,240,200,.95)'], [188, 56, 40, 'rgba(255,170,80,.75)'], [128, 96, 60, 'rgba(120,80,40,.5)']]) {
      const rg = g.createRadialGradient(x, y, 1, x, y, r);
      rg.addColorStop(0, col); rg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = rg; g.fillRect(0, 0, 256, 128);
    }
    const tex = new T.CanvasTexture(c);
    tex.mapping = T.EquirectangularReflectionMapping;
    tex.colorSpace = T.SRGBColorSpace;
    const pm = new T.PMREMGenerator(renderer);
    envRT = pm.fromEquirectangular(tex);
    tex.dispose(); pm.dispose();
    scene.environment = envRT.texture;
  } catch (_) {}

  // ── lights
  const hemi = new T.HemisphereLight(0x8f8069, 0x120c08, 0.5); scene.add(hemi);
  const spot = new T.SpotLight(0xffd9a8, 52, 14, 0.64, 0.55, 1.3);
  spot.position.set(0.45, 3.02, -0.30); scene.add(spot); scene.add(spot.target);
  spot.target.position.set(0.45, 1.05, -1.35);
  const fillL = new T.PointLight(0xffb070, 5.5, 9, 2); fillL.position.set(-1.5, 2.0, 0.7); scene.add(fillL);
  const rimL = new T.PointLight(0x7186c8, 3.0, 9, 2); rimL.position.set(1.7, 1.9, 0.5); scene.add(rimL);
  const slotL = new T.PointLight(0xffcf8a, 1.6, 3.2, 2); slotL.position.set(0.52, 1.35, -0.35); scene.add(slotL);
  const phoneL = new T.PointLight(0xffb45a, 0, 3.4, 2); phoneL.position.set(1.35, 1.5, -0.75); scene.add(phoneL);
  const curseL = new T.PointLight(0xff1822, 0, 6.5, 1.8); curseL.position.set(0.0, 1.7, -0.55); scene.add(curseL);
  const doorL = new T.PointLight(0xfff1cf, 0, 8, 1.6); doorL.position.set(0.0, 1.6, -2.55); scene.add(doorL);
  const hatchL = new T.PointLight(0xff2a1a, 0, 3.2, 1.8); hatchL.position.set(0.0, 0.1, 0.55); scene.add(hatchL);
  const goldL = new T.PointLight(0xffc861, 0, 4.5, 2); goldL.position.set(0.3, 1.0, -2.2); scene.add(goldL);
  const atmL = new T.PointLight(0xd8efe4, 16, 4.5, 2); atmL.position.set(-0.92, 1.35, -0.72); scene.add(atmL);
  const atmL2 = new T.PointLight(0xffd9b0, 10, 4.0, 2); atmL2.position.set(-1.5, 2.2, -0.6); scene.add(atmL2);
  const doorFill = new T.PointLight(0xffe0b0, 3.4, 5.5, 2); doorFill.position.set(-0.3, 1.9, -1.85); scene.add(doorFill);
  const hatchViewL = new T.PointLight(0xffd0a0, 0, 4.5, 2); hatchViewL.position.set(0.0, 1.35, 1.05); scene.add(hatchViewL);

  // ── load models sequentially (priority order) — nothing blocks first paint
  const loader = new GLTFLoader();
  const gltfs = {};
  const loaded = [];
  let loadingDone = false;
  const loadPromise = (async () => {
    for (const id of LOAD_ORDER) {
      try {
        gltfs[id] = await loader.loadAsync(BASE + FILES[id]);
        loaded.push(id);
        onProgress(id, loaded.length, LOAD_ORDER.length);
      } catch (e) {
        try { console.warn('[dp-room] load fail', id, e && e.message); } catch (_) {}
      }
    }
    loadingDone = true;
  })();

  // ── scene objects
  const H = {}; // holders by id
  const interactive = [];
  let roomHolder = null, slotHolder = null, atmHolder = null, phoneHolder = null, drawerHolder = null;
  let hatchHolder = null, doorHolder = null, lanternHolder = null, coinsHolder = null, cthulhuHolder = null;
  let skullHolder = null, goldbarHolder = null, goldbarEscape = null, bellHolder = null, horseshoeHolder = null;
  let diceHolder = null, skeyHolder = null, diamondHolder = null, lockHolder = null;
  let hatchPivot = null, doorPivot = null, hatchPit = null, doorGlow = null, reelsMesh = null, reelsCtx = null;
  let drawerParts = [];
  let goldMesh = null; // substitute holder for the gold coin gallery display
  let curseTotem = null;

  const METAL_PROPS = { hatch: 1, lockkey: 1, dice: 1, coins: 1, goldbar: 1, horseshoe: 1, bell: 1, skey: 1, bell2: 1 };
  function prep(obj, id) {
    const metalProp = !!METAL_PROPS[id];
    obj.traverse((o) => {
      if (o.isMesh) {
        o.frustumCulled = false;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) {
          if (!m) continue;
          if (m.isMeshStandardMaterial) {
            m.envMapIntensity = metalProp ? 1.9 : 1.25;
            if (metalProp) {
              m.metalness = Math.min(m.metalness != null ? m.metalness : 0.5, id === 'hatch' ? 0.5 : 0.75);
              m.roughness = Math.max(0.34, m.roughness != null ? m.roughness : 0.5);
            } else if (m.metalness > 0.9) { m.metalness = 0.9; }
            if (m.transparent) { m.depthWrite = false; }
          }
        }
        o.userData.dpId = id;
      }
    });
  }
  function addHolder(id, gltf, opt = {}) {
    const model = gltf.scene || gltf.scenes[0];
    model.updateMatrixWorld(true);
    const box = new T.Box3().setFromObject(model);
    const size = box.getSize(new T.Vector3());
    const center = box.getCenter(new T.Vector3());
    const holder = new T.Group();
    holder.add(model);
    model.position.x -= center.x; model.position.z -= center.z;
    model.position.y -= opt.floor ? box.min.y : center.y;
    holder.scale.setScalar(opt.scale || 1);
    holder.position.set(opt.pos[0], opt.pos[1], opt.pos[2]);
    holder.rotation.y = opt.rotY || 0;
    holder.userData.dpId = id;
    holder.userData.size = size.clone().multiplyScalar(opt.scale || 1);
    scene.add(holder);
    holder.updateMatrixWorld(true);
    prep(model, id);
    H[id] = holder;
    return { holder, model, box, size, center };
  }
  function localPoint(holder, model, box, native) {
    // native coordinates (as authored) → holder-local coordinate (accounting for re-centering)
    return new T.Vector3(native[0] - (box.min.x + box.max.x) / 2, native[1] - box.min.y, native[2] - (box.min.z + box.max.z) / 2);
  }

  let drawerTop = null;
  function buildScene() {
    if (gltfs.room) {
      const r = addHolder('room', gltfs.room, { scale: 0.01, pos: [0, 0, 0], floor: true });
      roomHolder = r.holder;
      // hide the room's original door + chair (we use solitary_door.glb & keep the floor clear for the pit)
      r.model.traverse((o) => { if (/theDoor/i.test(o.name || '') || /chair/i.test(o.name || '')) o.visible = false; });
    }
    if (gltfs.slot) {
      const s = addHolder('slot', gltfs.slot, { scale: 6.2, pos: [0.52, 0.0, -1.30], floor: true });
      slotHolder = s.holder;
      // hide the small native glass so our live 5×3 reel display sits on the cabinet front
      s.model.traverse((o) => { if (/glass/i.test(o.name || '')) o.visible = false; });
      const SLOT_SCALE = 6.2;
      const bw = 0.80 / SLOT_SCALE, bh = 0.48 / SLOT_SCALE; // holder-local (scaled by 6.2 → 0.80m × 0.48m in the room)
      const nat = { x: (s.box.min.x + s.box.max.x) / 2, y: 0.168, z: s.box.max.z + 0.004 };
      const lp = localPoint(s.holder, s.model, s.box, [nat.x, nat.y, nat.z]);
      // screen rims
      const rimMat = new T.MeshStandardMaterial({ color: 0x0b0806, roughness: 0.55, metalness: 0.65 });
      const rim = new T.Mesh(new T.PlaneGeometry(bw * 1.06, bh * 1.10), rimMat);
      rim.position.set(lp.x, lp.y, lp.z - 0.012); s.holder.add(rim);
      const reelCanvas = document.createElement('canvas'); reelCanvas.width = 750; reelCanvas.height = 450;
      reelsCtx = reelCanvas.getContext('2d');
      // initial placeholder (dark glass with 777 hint) until app attaches the live reels canvas
      reelsCtx.fillStyle = '#0b0907'; reelsCtx.fillRect(0, 0, 750, 450);
      reelsCtx.fillStyle = 'rgba(255,190,90,.25)'; reelsCtx.font = 'bold 900 120px monospace'; reelsCtx.textAlign = 'center';
      reelsCtx.fillText('7 7 7', 375, 300);
      const reelsTex = new T.CanvasTexture(reelCanvas);
      reelsTex.colorSpace = T.SRGBColorSpace;
      const screenMat = new T.MeshBasicMaterial({ map: reelsTex, toneMapped: false });
      const screen = new T.Mesh(new T.PlaneGeometry(bw, bh), screenMat);
      screen.position.set(lp.x, lp.y, lp.z); screen.userData.dpId = 'slot';
      s.holder.add(screen);
      reelsMesh = { mesh: screen, canvas: reelCanvas, ctx: reelsCtx, tex: reelsTex, own: true };
      interactive.push(s.holder);
    }
    if (gltfs.lantern) {
      const l = addHolder('lantern', gltfs.lantern, { scale: 0.09, pos: [1.28, 3.13 - 17.3 * 0.09, 1.42], rotY: 0.6 });
      lanternHolder = l.holder;
    }
    if (gltfs.atm) {
      const a = addHolder('atm', gltfs.atm, { scale: 0.80, pos: [-1.74, 0.0, -1.58], rotY: 0.5, floor: true });
      atmHolder = a.holder;
      interactive.push(atmHolder);
      // dedicated fill light parented to the ATM (native local coords: just in front of the face, +z is front)
      const atmFace = new T.PointLight(0xfff0d8, 5.2, 4.5, 1.6); atmFace.position.set(0.2, 1.25, 1.05); atmHolder.add(atmFace);
      const atmFace2 = new T.PointLight(0x9fe0c4, 2.2, 3.5, 1.6); atmFace2.position.set(-0.45, 1.5, 0.8); atmHolder.add(atmFace2);
    }
    if (gltfs.drawer) {
      const d = addHolder('drawer', gltfs.drawer, { scale: 0.45, pos: [1.78, 0.0, -1.35], rotY: -2.0, floor: true });
      drawerHolder = d.holder;
      interactive.push(drawerHolder);
      // collect drawer part nodes (local x > 0.66) for the slide-open animation
      d.holder.updateMatrixWorld(true);
      const parts = [];
      d.model.traverse((o) => {
        if (!o.isMesh) return;
        const b = new T.Box3().setFromObject(o);
        const c = b.getCenter(new T.Vector3());
        const lp = d.holder.worldToLocal(c.clone());
        if (lp.x > 0.66) parts.push({ mesh: o, node: o.parent && o.parent.parent ? o.parent : o, lp });
      });
      const groups = new Map();
      for (const p of parts) {
        const key = `${Math.round(p.lp.z / 0.78)}_${Math.round(p.lp.y / 0.66)}_${p.lp.x > 0.9 ? 1 : 0}`;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(p);
      }
      let gi = 0;
      for (const arr of groups.values()) {
        const st = { k: gi++, cur: 0, target: 0, speed: 4.2, dist: 0.20 + (gi % 3) * 0.035, nodes: [] };
        for (const p of arr) {
          const node = p.mesh.parent && p.mesh.parent.children.length === 1 && !p.mesh.parent.isMesh ? p.mesh.parent : p.mesh;
          const base = node.position.clone();
          const q = node.parent ? node.parent.getWorldQuaternion(new T.Quaternion()).invert() : new T.Quaternion();
          const dirLocal = new T.Vector3(1, 0, 0).applyQuaternion(q).normalize(); // holder +x expressed in node-parent local space
          st.nodes.push({ node, base, dirLocal });
        }
        drawerParts.push(st);
      }
      // world point helper for the table-top props
      const topWorld = new T.Vector3(0.0, 2.06, 0.0);
      drawerHolder.localToWorld(topWorld);
      drawerTop = topWorld;
    }
    if (gltfs.hatch) {
      const h = addHolder('hatch', gltfs.hatch, { scale: 1.15, pos: [0.0, 0.0, 0.62], rotY: Math.PI, floor: true });
      hatchHolder = h.holder;
      interactive.push(hatchHolder);
      const lid = h.model.getObjectByName('HatchDoor_Hatch_0');
      if (lid) {
        const piv = new T.Group();
        piv.position.copy(localPoint(h.holder, h.model, h.box, [0.0, 0.49, 0.81]));
        h.holder.add(piv); h.holder.updateMatrixWorld(true);
        piv.attach(lid);
        hatchPivot = piv;
      }
      // dark pit plane revealed when the lid opens
      const pitMat = new T.MeshBasicMaterial({ color: 0x000000 });
      hatchPit = new T.Mesh(new T.CircleGeometry(0.78, 32), pitMat);
      hatchPit.rotation.x = -Math.PI / 2; hatchPit.position.set(0.0, 0.32, 0.62); hatchPit.visible = false;
      scene.add(hatchPit);
    }
    if (gltfs.door) {
      const dr = addHolder('door', gltfs.door, { scale: 1.30, pos: [0.0, 0.0, -2.86], floor: true });
      doorHolder = dr.holder;
      interactive.push(doorHolder);
      const leaf = dr.model.getObjectByName('Symmetry__0') || dr.model.getObjectByProperty('isMesh', true);
      if (leaf) {
        const piv = new T.Group();
        piv.position.set(dr.box.min.x - (dr.box.min.x + dr.box.max.x) / 2, 0, 0);
        dr.holder.add(piv); dr.holder.updateMatrixWorld(true);
        piv.attach(leaf);
        doorPivot = piv;
      }
      // light pouring through the opened doorway
      const glowMat = new T.MeshBasicMaterial({ color: 0xfff3d0, toneMapped: false });
      doorGlow = new T.Mesh(new T.PlaneGeometry(1.34, 2.9), glowMat);
      doorGlow.position.set(0.0, 1.45, -2.93); doorGlow.visible = false; scene.add(doorGlow);
    }
    if (gltfs.phone && drawerTop) {
      const ph = addHolder('phone', gltfs.phone, { scale: 0.0016, pos: [1.505, drawerTop.y, -1.278], rotY: 0.55 });
      phoneHolder = ph.holder;
      interactive.push(phoneHolder);
      phoneL.position.set(1.46, drawerTop.y + 0.42, -1.0);
    }
    if (gltfs.coins) {
      const c = addHolder('coins', gltfs.coins, { scale: 0.6, pos: [-0.92, 0.012, -0.62], rotY: 0.4, floor: true });
      coinsHolder = c.holder;
    }
    if (gltfs.cthulhu && drawerTop) {
      const c = addHolder('cthulhu', gltfs.cthulhu, { scale: 0.26, pos: [1.33, drawerTop.y, -1.75], rotY: 2.1 });
      // curse ritual twin (shown beside the skull during 666)
      const ct = gltfs.cthulhu.scene.clone(true);
      curseTotem = new T.Group(); curseTotem.add(ct); ct.updateMatrixWorld(true);
      const cb = new T.Box3().setFromObject(ct); const cc = cb.getCenter(new T.Vector3()); ct.position.sub(cc);
      curseTotem.scale.setScalar(0.52); curseTotem.position.set(0.0, 1.11, -0.70); curseTotem.rotation.y = 0.35; curseTotem.visible = false; scene.add(curseTotem);
      prep(ct, 'cthulhu');
      cthulhuHolder = c.holder;
    }
    if (gltfs.bell && drawerTop) {
      const b = addHolder('bell', gltfs.bell, { scale: 1.55, pos: [1.952, drawerTop.y, -1.052], rotY: 0.3, floor: true });
      bellHolder = b.holder;
    }
    if (gltfs.horseshoe && drawerTop) {
      const b = addHolder('horseshoe', gltfs.horseshoe, { scale: 0.0011, pos: [2.05, drawerTop.y + 0.012, -1.27], rotY: 1.2, floor: true });
      horseshoeHolder = b.holder;
    }
    if (gltfs.dice && drawerTop) {
      const b = addHolder('dice', gltfs.dice, { scale: 0.046, pos: [1.756, drawerTop.y + 0.046, -1.416], rotY: 0.6 });
      diceHolder = b.holder;
    }
    if (gltfs.skey && drawerTop) {
      const b = addHolder('skey', gltfs.skey, { scale: 0.00058, pos: [1.60, drawerTop.y + 0.03, -1.675], rotY: 2.2 });
      skeyHolder = b.holder;
      // lay it flat on the cabinet top
      skeyHolder.rotation.x = -Math.PI / 2;
    }
    if (gltfs.goldbar && drawerTop) {
      const b = addHolder('goldbar', gltfs.goldbar, { scale: 0.085, pos: [1.19, drawerTop.y, -1.38], rotY: 0.2, floor: true });
      goldbarHolder = b.holder;
    }
    if (gltfs.diamond && drawerTop) {
      const b = addHolder('diamond', gltfs.diamond, { scale: 0.04, pos: [1.954, drawerTop.y + 0.035, -1.49], rotY: 0.4 });
      diamondHolder = b.holder;
    }
    if (gltfs.lockkey) {
      const b = addHolder('lockkey', gltfs.lockkey, { scale: 0.0011, pos: [0.98, 0.0, 0.48], rotY: 0.7, floor: true });
      lockHolder = b.holder;
    }
    if (gltfs.skull) {
      const sk = addHolder('skull', gltfs.skull, { scale: 0.44, pos: [-0.54, 1.40, -0.88], rotY: 0.20 });
      skullHolder = sk.holder; skullHolder.visible = false;
    }
    if (gltfs.goldcoin) {
      // InstancedMesh coin fountain (gold_coin.glb)
      const root = gltfs.goldcoin.scene || gltfs.goldcoin.scenes[0];
      root.updateMatrixWorld(true);
      let src = null; root.traverse((o) => { if (o.isMesh && !src) src = o; });
      if (src) {
        const box = new T.Box3().setFromObject(src);
        const size = box.getSize(new T.Vector3());
        const center = box.getCenter(new T.Vector3());
        const geo = src.geometry.clone();
        geo.translate(-center.x, -center.y, -center.z);
        const m4 = new T.Matrix4();
        if (size.y <= size.x && size.y <= size.z) m4.makeRotationX(Math.PI / 2);
        else if (size.x <= size.y && size.x <= size.z) m4.makeRotationY(Math.PI / 2);
        geo.applyMatrix4(m4);
        geo.computeBoundingBox();
        const bb = geo.boundingBox;
        const dia = Math.max(bb.max.x - bb.min.x, bb.max.y - bb.min.y) || 1;
        geo.scale(1 / dia, 1 / dia, 1 / dia);
        const sm = Array.isArray(src.material) ? src.material[0] : src.material;
        const mat = new T.MeshStandardMaterial({
          map: sm && sm.map ? sm.map : null, color: new T.Color(0xffdf8a), metalness: 0.75, roughness: 0.28,
          emissive: new T.Color(0xe0a020), emissiveIntensity: 0.75, side: T.DoubleSide,
        });
        goldMesh = new T.InstancedMesh(geo, mat, MAX_COINS);
        goldMesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
        goldMesh.frustumCulled = false;
        goldMesh.count = 0; // zero triangles when idle
        const zero = new T.Matrix4().makeScale(0, 0, 0);
        for (let i = 0; i < MAX_COINS; i++) goldMesh.setMatrixAt(i, zero);
        scene.add(goldMesh);
        coinState.mesh = goldMesh; coinState.zero = zero;
      }
      // gallery / escape clone of the coin model
      const gc = addHolder('goldcoin', gltfs.goldcoin, { scale: 0.34, pos: [0, -20, 0], rotY: 0.3 });
      gc.holder.visible = false;
    }
    if (gltfs.goldbar) {
      const gb2 = gltfs.goldbar.scene.clone(true);
      goldbarEscape = new T.Group(); goldbarEscape.add(gb2);
      gb2.updateMatrixWorld(true);
      const b = new T.Box3().setFromObject(gb2); const c = b.getCenter(new T.Vector3());
      gb2.position.sub(c);
      goldbarEscape.scale.setScalar(0.16); goldbarEscape.position.set(0.36, 0.1, -2.25); goldbarEscape.rotation.y = 0.5;
      goldbarEscape.visible = false; scene.add(goldbarEscape);
    }
    // initial wealth pile size
    setWealth(0);
    applyQualityToScene();
    scene.updateMatrixWorld(true);
  }
  function applyQualityToScene() {
    const lv = qualityLevel;
    fillL.visible = lv === 0; rimL.visible = lv === 0;
    slotL.visible = true; atmL.visible = true; atmL2.visible = lv <= 1; doorFill.visible = true;
    hemi.intensity = lv === 0 ? 0.5 : lv === 1 ? 0.62 : 0.78;
    atmL.intensity = lv === 2 ? 24 : 16;
    if (envRT) { try { scene.environment = envRT.texture; } catch (_) {} }
    if (softGpu && lv === 0) applyQuality(2);
  }

  // ── coin fountain (instanced) ───────────────────────────────────────────────
  const MAX_COINS = 120;
  const coinState = { mesh: null, zero: null, coins: [], running: false };
  function burstCoins(count = 70, power = 1) {
    if (!coinState.mesh) return false;
    let spawned = 0;
    for (let i = 0; i < MAX_COINS && spawned < count; i++) {
      let c = coinState.coins[i];
      if (!c) { c = { active: false }; coinState.coins[i] = c; }
      if (c.active) continue;
      spawned++;
      c.active = true;
      c.x = 0.52 + (Math.random() * 2 - 1) * 0.62;
      c.y = 0.62 + Math.random() * 0.25;
      c.z = -0.55 + (Math.random() * 2 - 1) * 0.24;
      c.vx = (Math.random() - 0.5) * 1.9 * power;
      c.vy = (2.5 + Math.random() * 2.6) * power;
      c.vz = (Math.random() - 0.2) * 1.5 * power;
      c.g = -(5.4 + Math.random() * 1.8);
      c.rx = Math.random() * 6.28; c.ry = Math.random() * 6.28; c.rz = Math.random() * 6.28;
      c.sx = (Math.random() - 0.5) * 11; c.sy = (Math.random() - 0.5) * 11; c.sz = (Math.random() - 0.5) * 8;
      c.life = 0; c.max = 1.3 + Math.random() * 0.7;
      c.size = 0.085 * (0.8 + Math.random() * 0.5);
    }
    if (spawned > 0) { coinState.running = true; coinState.mesh.count = MAX_COINS; }
    return spawned > 0;
  }
  const dummy = new T.Object3D();
  function stepCoins(dt) {
    if (!coinState.running || !coinState.mesh) return;
    let alive = 0;
    for (let i = 0; i < MAX_COINS; i++) {
      const c = coinState.coins[i];
      if (!c || !c.active) continue;
      c.life += dt; c.vy += c.g * dt;
      c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt;
      const p = c.life / c.max;
      if (p >= 1 || c.y < -0.2) { c.active = false; coinState.mesh.setMatrixAt(i, coinState.zero); continue; }
      const fade = p > 0.82 ? Math.max(0, 1 - (p - 0.82) / 0.18) : 1;
      const s = c.size * fade;
      dummy.position.set(c.x, c.y, c.z);
      dummy.rotation.set(c.life * c.sx, c.life * c.sy, c.life * c.sz);
      dummy.scale.set(s, s, s); dummy.updateMatrix();
      coinState.mesh.setMatrixAt(i, dummy.matrix);
      alive++;
    }
    coinState.mesh.instanceMatrix.needsUpdate = true;
    if (!alive) { coinState.running = false; coinState.mesh.count = 0; }
  }

  // ── state ─────────────────────────────────────────────────────────────────
  let screen = 'home';       // 'home' | 'room' | 'gallery'
  let focusName = 'overview';
  let galleryId = 'slot';
  let ringTone = null, ringT = 0;
  let curseOn = false, curseT = 0;
  let wealth = 0;
  let drawerOpen = 0;        // 0..1 target
  let hatchAmt = 0, hatchTarget = 0, diveT = -1, diveStart = 0;
  let doorAmt = 0, doorTarget = 0;
  let leverT = -1;
  let t0 = performance.now(), lastT = t0;
  let raf = 0, disposed = false;
  let curFocusFov = 56;
  const galleryHolder = new T.Group(); galleryHolder.position.y = 1.30; scene.add(galleryHolder);
  const galLights = new T.Group(); scene.add(galLights);
  {
    const gl1 = new T.PointLight(0xffe2b0, 30, 12, 1.6); gl1.position.set(1.6, 2.6, 2.4); galLights.add(gl1);
    const gl2 = new T.PointLight(0xff7a3a, 16, 12, 1.6); gl2.position.set(-2.0, 1.4, 1.2); galLights.add(gl2);
    const gl3 = new T.DirectionalLight(0x8fb0ff, 0.8); gl3.position.set(-2, 3, -2); galLights.add(gl3);
    galLights.visible = false;
  }
  let galModel = null;

  // ── drawer ─────────────────────────────────────────────────────────────────
  function setDrawer(open) { drawerOpen = open ? 1 : 0; }
  function stepDrawer(dt) {
    for (const st of drawerParts) {
      const diff = drawerOpen - st.cur;
      if (Math.abs(diff) < 0.002) continue;
      st.cur += Math.sign(diff) * Math.min(Math.abs(diff), dt * st.speed);
      for (const n of st.nodes) {
        n.node.position.copy(n.base).addScaledVector(n.dirLocal, st.dist * easeOut(st.cur));
      }
    }
  }
  const easeOut = (x) => 1 - Math.pow(1 - x, 3);

  // ── wealth (roman coins pile) ──────────────────────────────────────────────
  function setWealth(ratio) {
    wealth = Math.max(0, Math.min(1.6, Number(ratio) || 0));
    if (!coinsHolder) return;
    const s = 0.42 + Math.pow(wealth, 0.72) * 3.0;
    coinsHolder.scale.setScalar(s);
    coinsHolder.visible = wealth > 0.001;
  }

  // ── phone ring ─────────────────────────────────────────────────────────────
  const TONE_LIGHT = { normal: 0xffb45a, red: 0xff2030, white: 0xfff2c0 };
  function setPhone(tone) {
    ringTone = tone || null; ringT = 0;
    if (!ringTone) {
      phoneL.intensity = 0;
      if (phoneHolder) phoneHolder.position.x = 1.44;
      if (focusName === 'phone') { /* keep view */ }
    } else {
      phoneL.color.setHex(TONE_LIGHT[ringTone] || TONE_LIGHT.normal);
    }
  }
  function stepPhone(dt) {
    if (!phoneHolder) return;
    if (!ringTone) return;
    ringT += dt;
    const cyc = ringT % 1.15;
    const on = cyc < 0.62 ? 1 : (cyc < 0.78 ? 0.25 : 0.05);
    const pulse = 0.55 + 0.45 * Math.sin(ringT * 46);
    phoneL.intensity = on * (5 + 9 * pulse);
    const j = on * 0.012;
    phoneHolder.position.x = 1.44 + Math.sin(ringT * 61) * j;
    phoneHolder.rotation.z = Math.sin(ringT * 53) * 0.035 * on;
  }

  // ── curse (666) ────────────────────────────────────────────────────────────
  function curse(on) {
    curseOn = !!on; curseT = 0;
    if (skullHolder) skullHolder.visible = !!on;
    if (curseTotem) curseTotem.visible = !!on;
    curseL.intensity = on ? 6 : 0;
    spot.intensity = on ? 22 : 52;
    hemi.color.setHex(on ? 0x7a3a3c : 0x8f8069);
  }

  // ── game over (hatch) ──────────────────────────────────────────────────────
  function gameOver() {
    focusName = 'hatch';
    hatchTarget = 1; hatchPit && (hatchPit.visible = true);
    hatchL.intensity = 2.4;
    diveT = -1; diveStart = 0;
    setTimeout(() => { diveStart = performance.now(); diveT = 0; }, 620);
  }
  function resetHatch() {
    hatchTarget = 0; hatchAmt = 0; diveT = -1; diveStart = 0;
    if (hatchPit) hatchPit.visible = false;
    hatchL.intensity = 0;
    if (hatchPivot) hatchPivot.rotation.x = 0;
  }
  // ── escape (door) ──────────────────────────────────────────────────────────
  function escape() {
    focusName = 'ending';
    doorTarget = 1;
    if (doorGlow) doorGlow.visible = true;
    if (goldbarEscape) goldbarEscape.visible = true;
    goldL.intensity = 9;
  }
  function resetDoor() {
    doorTarget = 0; doorAmt = 0; goldL.intensity = 0;
    if (doorPivot) doorPivot.rotation.y = 0;
    if (doorGlow) doorGlow.visible = false;
    if (goldbarEscape) goldbarEscape.visible = false;
  }

  // ── gallery ────────────────────────────────────────────────────────────────
  function setGallery(id) {
    galleryId = id;
    if (galModel) { galleryHolder.remove(galModel); galModel = null; }
    const g = gltfs[id];
    if (!g) return false;
    if (id === 'goldcoin') {
      // instanced coin mesh is used for the fountain; show a single mesh clone instead
      const root = (g.scenes && g.scenes[0]) || g.scene;
      galModel = root.clone(true);
    } else if (id === 'room') {
      galModel = g.scene.clone(true);
      galModel.traverse((o) => { if (/theDoor/i.test(o.name || '') || /chair/i.test(o.name || '')) o.visible = false; });
    } else {
      galModel = g.scene.clone(true);
    }
    galModel.updateMatrixWorld(true);
    const box = new T.Box3().setFromObject(galModel);
    const size = box.getSize(new T.Vector3()); const c = box.getCenter(new T.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z) || 1;
    const wrap = new T.Group();
    wrap.add(galModel);
    galModel.position.sub(c);
    wrap.scale.setScalar(1.02 / maxDim);
    galleryHolder.add(wrap);
    galModel = wrap;
    galleryHolder.rotation.y = 0;
    return true;
  }

  // ── screen / focus ─────────────────────────────────────────────────────────
  function setScreen(mode) {
    screen = mode;
    const isGal = mode === 'gallery';
    galLights.visible = isGal; galleryHolder.visible = isGal;
    if (roomHolder) roomHolder.visible = !isGal && true;
    for (const id of ['slot', 'atm', 'phone', 'drawer', 'hatch', 'door', 'lantern', 'coins', 'cthulhu', 'bell', 'horseshoe', 'dice', 'skey', 'goldbar', 'diamond', 'lockkey']) {
      if (H[id]) H[id].visible = !isGal && (id !== 'coins' || wealth > 0.001);
    }
    if (skullHolder) skullHolder.visible = !isGal && curseOn;
    if (curseTotem) curseTotem.visible = !isGal && curseOn;
    if (goldbarEscape) goldbarEscape.visible = !isGal && doorTarget > 0.2;
    if (isGal) { if (hatchPit) hatchPit.visible = false; if (doorGlow) doorGlow.visible = false; }
    spot.intensity = isGal ? 0 : (curseOn ? 26 : 52);
    hemi.intensity = isGal ? 0.22 : 0.5;
    fillL.intensity = isGal ? 0 : 5.5; rimL.intensity = isGal ? 0 : 3.0;
    if (mode === 'home') focusName = 'home';
    if (mode === 'room') focusName = 'overview';
  }
  function focus(name) {
    if (!PRESETS[name]) name = 'overview';
    focusName = name;
    if (name === 'overview') { if (!doorTarget) resetHatch(); }
  }
  function focusExternal(name) { focusName = name; }

  // ── reels canvas: use the app's live 5×3 canvas as the slot screen texture
  function attachReelsCanvas(srcCanvas) {
    if (!reelsMesh) return false;
    reelsMesh.tex.dispose();
    const tex = new T.CanvasTexture(srcCanvas);
    tex.colorSpace = T.SRGBColorSpace;
    tex.generateMipmaps = false; tex.minFilter = T.LinearFilter; tex.magFilter = T.LinearFilter;
    reelsMesh.mesh.material.map = tex;
    reelsMesh.mesh.material.needsUpdate = true;
    reelsMesh = { mesh: reelsMesh.mesh, canvas: srcCanvas, tex, own: false };
    return true;
  }
  function markReelsDirty() { if (reelsMesh && !reelsMesh.own) reelsMesh.tex.needsUpdate = true; }

  // ── picking ────────────────────────────────────────────────────────────────
  const ray = new T.Raycaster();
  const ndc = new T.Vector2();
  function pickAt(cx, cy) {
    if (screen !== 'room') return null;
    const rect = canvas.getBoundingClientRect();
    ndc.x = ((cx - rect.left) / rect.width) * 2 - 1;
    ndc.y = -((cy - rect.top) / rect.height) * 2 + 1;
    ray.setFromCamera(ndc, camera);
    const hits = ray.intersectObjects(interactive, true);
    if (!hits.length) return null;
    let o = hits[0].object;
    while (o && !o.userData.dpId) o = o.parent;
    return o ? o.userData.dpId : null;
  }
  function hoverAt(cx, cy) { return !!pickAt(cx, cy); }

  // ── camera loop ────────────────────────────────────────────────────────────
  const tmpP = new T.Vector3(), tmpT = new T.Vector3();
  function updateCamera(dt, t) {
    let p, tg, fov;
    if (screen === 'gallery') {
      p = tmpP.set(0.0, 1.32, 3.05); tg = tmpT.set(0.0, 1.30, 0.0); fov = 34;
    } else if (screen === 'home') {
      const ox = Math.sin(t * 0.11) * 0.38, oz = Math.sin(t * 0.19 + 0.6) * 0.14;
      p = tmpP.set(-0.12 + ox, 1.66 + Math.sin(t * 0.24) * 0.05, 2.50 + oz);
      tg = tmpT.set(-0.52 + Math.sin(t * 0.09) * 0.16, 1.28 + Math.sin(t * 0.16) * 0.03, -1.55); fov = 52;
    } else {
      const pr = PRESETS[focusName] || PRESETS.overview;
      p = tmpP.set(pr.p[0], pr.p[1], pr.p[2]); tg = tmpT.set(pr.t[0], pr.t[1], pr.t[2]); fov = pr.fov;
      // gentle breathing sway
      p.x += Math.sin(t * 0.55) * 0.012; p.y += Math.sin(t * 0.7 + 1.2) * 0.008;
      if (curseOn) { const s = 0.022 * (1 - Math.min(1, curseT / 1.4) * 0.3); p.x += Math.sin(t * 52) * s; p.y += Math.cos(t * 47) * s; }
      if (leverT >= 0) { const k = Math.max(0, 1 - (performance.now() - leverT) / 420); p.y -= Math.sin(k * Math.PI) * 0.02; }
    }
    // aspect-aware framing (portrait phones: widen fov & pull back slightly)
    const asp = camera.aspect;
    if (screen !== 'gallery') {
      if (asp < 1.0) { fov = fov * (1 + (1.0 - asp) * 0.34); }
      else if (asp < 1.25) { fov *= 1.06; }
    } else if (asp < 1.0) { fov *= 1.25; }
    // clamp inside room
    if (screen !== 'gallery') {
      p.x = Math.max(-2.15, Math.min(2.15, p.x));
      p.z = Math.max(-0.42, Math.min(2.78, p.z));
      p.y = Math.max(0.35, Math.min(2.9, p.y));
    }
    const k = 1 - Math.exp(-Math.min(0.12, dt) * (screen === 'gallery' ? 7 : 5.2));
    cam.p.lerp(p, k); cam.t.lerp(tg, k); cam.fov += (fov - cam.fov) * k;
    camera.position.copy(cam.p); camera.lookAt(cam.t);
    if (Math.abs(camera.fov - cam.fov) > 0.01) { camera.fov = cam.fov; camera.updateProjectionMatrix(); }
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(2, Math.round(rect.width || window.innerWidth));
    const h = Math.max(2, Math.round(rect.height || window.innerHeight));
    renderer.setPixelRatio(Math.min(dprCap, window.devicePixelRatio || 1));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  resize();
  let ro = null;
  if (typeof ResizeObserver !== 'undefined') { ro = new ResizeObserver(resize); ro.observe(canvas); }
  window.addEventListener('resize', resize);

  // ── main loop ──────────────────────────────────────────────────────────────
  let frameNo = 0, buildSceneCalls = 0, renderCount = 0, lastRender = 0, lastRenderMs = 0, slowAcc = 0, slowN = 0;
  let reelsSpinActive = false, idleThrottle = false;
  const tmpGoal = new T.Vector3();
  function camGoalPos(t) {
    if (screen === 'gallery') return tmpGoal.set(0.0, 1.32, 3.05);
    if (screen === 'home') return tmpGoal.set(-0.12 + Math.sin(t * 0.11) * 0.38, 1.66 + Math.sin(t * 0.24) * 0.05, 2.50 + Math.sin(t * 0.19 + 0.6) * 0.14);
    const pr = PRESETS[focusName] || PRESETS.overview;
    return tmpGoal.set(pr.p[0], pr.p[1], pr.p[2]);
  }
  // advance every in-room animation by dt seconds. returns true while the game-over camera dive owns the camera.
  function simulate(dt, t, now) {
    curseT += dt;
    if (curseOn) curseL.intensity = 5.2 + Math.sin(t * 30) * 1.8 + Math.sin(t * 8.5) * 1.4;
    stepPhone(dt);
    stepDrawer(dt);
    stepCoins(dt);
    if (hatchPivot && Math.abs(hatchTarget - hatchAmt) > 0.001) {
      hatchAmt += Math.sign(hatchTarget - hatchAmt) * Math.min(Math.abs(hatchTarget - hatchAmt), dt * 1.5);
      hatchPivot.rotation.x = -2.0 * easeOut(hatchAmt);
    }
    if (doorPivot && Math.abs(doorTarget - doorAmt) > 0.001) {
      doorAmt += Math.sign(doorTarget - doorAmt) * Math.min(Math.abs(doorTarget - doorAmt), dt * 0.85);
      doorPivot.rotation.y = -1.9 * easeOut(doorAmt);
      doorL.intensity = 34 * easeOut(doorAmt);
    } else if (doorL) {
      doorL.intensity = 34 * easeOut(doorAmt) + (doorAmt > 0 ? Math.sin(t * 3) * 2 : 0);
    }
    if (screen === 'gallery') {
      galleryHolder.rotation.y += dt * 0.45;
      galleryHolder.position.y = 1.30 + Math.sin(t * 0.9) * 0.03;
    }
    if (slotHolder && leverT >= 0) {
      const k = (performance.now() - leverT) / 420;
      if (k >= 1) { slotHolder.rotation.x = 0; slotHolder.position.z = -1.30; leverT = -1; }
      else { slotHolder.rotation.x = -Math.sin(k * Math.PI) * 0.035; slotHolder.position.z = -1.30 - Math.sin(k * Math.PI) * 0.02; }
    }
    if (diveT >= 0) {
      diveT = (now - diveStart) / 1000;
      if (diveT > 0.85) {
        const k = Math.min(1.5, diveT - 0.85);
        camera.position.set(Math.sin(t * 30) * 0.03 * k, 1.25 - k * 3.4, 0.9 - k * 0.55);
        camera.lookAt(0.0, 0.1 - k * 2.0, 0.52);
        return true;
      }
    }
    return false;
  }
  function loop(now) {
    if (disposed) return;
    frameNo++;
    const t = (now - t0) / 1000;
    const dt = Math.min(0.1, Math.max(0.001, (now - lastT) / 1000)); lastT = now;
    if (!built && loadingDone) { built = true; buildSceneCalls++; try { buildScene(); } catch (e) { try { console.warn('[dp-room build]', e); } catch (_) {} } onLoaded(loaded.slice()); }
    if (document.hidden) { raf = requestAnimationFrame(loop); return; }

    const hvT = (focusName === 'hatch' || diveT >= 0) && screen === 'room' ? (diveT >= 0 ? 8 : 6.5) : 0;
    hatchViewL.intensity += (hvT - hatchViewL.intensity) * Math.min(1, dt * 6);
    const diveLock = simulate(dt, t, now);
    if (diveLock) {
      renderer.render(scene, camera); lastRender = now; renderCount++;
      raf = requestAnimationFrame(loop); return;
    }
    if (reelsMesh && !reelsMesh.own && reelsSpinActive) markReelsDirty();

    // adaptive render throttle — only draw when something is moving (battery / GPU saving)
    const camMoving = cam.p.distanceToSquared(camGoalPos(t)) > 4e-4 || Math.abs(camera.fov - cam.fov) > 0.12;
    let drawerMoving = false;
    for (const st of drawerParts) if (Math.abs(drawerOpen - st.cur) >= 0.002) { drawerMoving = true; break; }
    const animating = camMoving || curseOn || !!ringTone || Math.abs(hatchTarget - hatchAmt) > 0.001 || Math.abs(doorTarget - doorAmt) > 0.001
      || drawerMoving || coinState.running || leverT >= 0 || screen === 'gallery' || (screen === 'home' && !idleThrottle)
      || (reelsMesh && !reelsMesh.own && reelsSpinActive);
    // adaptive quality: if frames stay slow while animating, step down
    if (animating && now - lastRender > 0 && now - lastRender < 2500) {
      slowAcc += (now - lastRender); slowN++;
      if (slowN >= 14) {
        const avg = slowAcc / slowN; slowAcc = 0; slowN = 0;
        if (avg > 52 && qualityLevel < 2) applyQuality(qualityLevel + 1);
      }
    } else if (!animating) { slowAcc = 0; slowN = 0; }
    const minGap = animating ? (screen === 'home' ? 34 : 16) : 420;
    if (now - lastRender >= minGap || forceFrame) {
      forceFrame = false; lastRender = now;
      updateCamera(dt, t);
      const _r0 = performance.now();
      renderer.render(scene, camera);
      lastRenderMs = performance.now() - _r0;
      renderCount++;
    }
    raf = requestAnimationFrame(loop);
  }
  raf = requestAnimationFrame(loop);

  await loadPromise;
  if (loadingDone && !built) { built = true; try { buildScene(); } catch (e) { try { console.warn('[dp-room build2]', e); } catch (_) {} } onLoaded(loaded.slice()); }

  return {
    ready: true,
    gallery: GALLERY,
    loaded: () => loaded.slice(),
    setScreen, focus, focusExternal,
    attachReelsCanvas, markReelsDirty,
    leverPull() { leverT = performance.now(); },
    burstCoins, stopCoins() { for (const c of coinState.coins) if (c) c.active = false; coinState.running = false; },
    coinsActive: () => coinState.running,
    setPhone, curse, gameOver, resetHatch, escape, resetDoor,
    setWealth, setDrawer, setGallery,
    pickAt, hoverAt,
    bumpAtm() { if (atmHolder) { atmHolder.userData.bump = performance.now(); } },
    state: () => ({ screen, focus: focusName, galleryId, curseOn, hatch: hatchAmt, door: doorAmt, drawer: drawerOpen, wealth, ring: ringTone, loaded: loaded.length }),
    setDprCap(v) { dprCap = Math.max(0.5, Math.min(2, Number(v) || 2)); resize(); },
    setQuality(lv) { applyQuality(lv); },
    // instantly converge the camera to the current preset and render (QA / screenshot helper)
    jumpTo(name) {
      if (name) { if (PRESETS[name]) focusName = name; else if (name === 'home') { screen = 'home'; focusName = 'home'; } }
      if (screen === 'gallery') { cam.p.set(0, 1.32, 3.05); cam.t.set(0, 1.30, 0); cam.fov = 34; }
      else if (screen === 'home') { cam.p.set(-0.12, 1.66, 2.50); cam.t.set(-0.52, 1.28, -1.55); cam.fov = 52; }
      else { const pr = PRESETS[focusName] || PRESETS.overview; cam.p.set(pr.p[0], pr.p[1], pr.p[2]); cam.t.set(pr.t[0], pr.t[1], pr.t[2]); cam.fov = pr.fov; }
      camera.position.copy(cam.p); camera.lookAt(cam.t);
      const asp = camera.aspect; let f = cam.fov;
      if (screen !== 'gallery') { if (asp < 1.0) f = f * (1 + (1.0 - asp) * 0.34); else if (asp < 1.25) f *= 1.06; } else if (asp < 1.0) f *= 1.25;
      camera.fov = f; camera.updateProjectionMatrix();
      renderer.render(scene, camera);
      return { p: cam.p.toArray().map((v) => +v.toFixed(2)), fov: +camera.fov.toFixed(1) };
    },
    pump(n = 8, dtSec = 0.06) {
      const now = performance.now();
      for (let i = 0; i < n; i++) {
        const t = (now - t0) / 1000 + i * dtSec;
        hatchViewL.intensity += (((focusName === 'hatch' || diveT >= 0) && screen === 'room' ? 6.5 : 0) - hatchViewL.intensity) * Math.min(1, dtSec * 6);
        const diveLock = simulate(dtSec, t, now + i * dtSec * 1000);
        if (!diveLock) updateCamera(dtSec, t);
      }
      if (!built) return false;
      renderer.render(scene, camera);
      return true;
    },
    quality: () => qualityLevel,
    setReelsSpinning(on) { reelsSpinActive = !!on; },
    setIdleMode(on) { idleThrottle = !!on; },
    forceRender() {
      if (!built) return false;
      updateCamera(0.0001, (performance.now() - t0) / 1000);
      renderer.render(scene, camera);
      forceFrame = false;
      return true;
    },
    renderInfo: () => ({ frames: frameNo, renders: renderCount }),
    dbgHideScreen(v) { if (reelsMesh) reelsMesh.mesh.visible = v !== false; },
    dbgPick(x, y) {
      const rect = canvas.getBoundingClientRect();
      ndc.x = ((x - rect.left) / rect.width) * 2 - 1; ndc.y = -((y - rect.top) / rect.height) * 2 + 1;
      ray.setFromCamera(ndc, camera);
      const hits = ray.intersectObjects(scene.children, true);
      return hits.slice(0, 4).map((h) => ({ name: h.object.name, mat: h.object.material && h.object.material.name, id: h.object.userData.dpId, d: +h.distance.toFixed(2), col: h.object.material && h.object.material.color ? h.object.material.color.getHexString() : null, vis: h.object.visible, map: !!(h.object.material && h.object.material.map) }));
    },
    dbgGpu() {
      try {
        const gl = renderer.getContext();
        const t0 = performance.now(); renderer.render(scene, camera); gl.finish();
        return { gpuMs: +(performance.now() - t0).toFixed(1), q: qualityLevel, dpr: dprCap, soft: softGpu, w: canvas.width, h: canvas.height };
      } catch (e) { return { err: String(e) }; }
    },
    dbgScreen() {
      if (!reelsMesh) return null;
      const m = reelsMesh.mesh; m.updateWorldMatrix(true, true);
      const g = m.geometry; g.computeBoundingBox(); const bb = g.boundingBox;
      const pts = [];
      for (const x of [bb.min.x, bb.max.x]) for (const y of [bb.min.y, bb.max.y]) {
        const v = new T.Vector3(x, y, 0).applyMatrix4(m.matrixWorld).project(camera);
        pts.push([+(((v.x + 1) / 2) * canvas.clientWidth).toFixed(0), +(((1 - v.y) / 2) * canvas.clientHeight).toFixed(0)]);
      }
      const ws = m.getWorldScale(new T.Vector3());
      return { pts, ws: ws.toArray().map((v) => +v.toFixed(2)), geo: [bb.max.x - bb.min.x, bb.max.y - bb.min.y].map((v) => +v.toFixed(3)), pos: m.position.toArray().map((v) => +v.toFixed(3)), parentScale: m.parent ? m.parent.scale.toArray().map((v) => +v.toFixed(2)) : null, camPos: camera.position.toArray().map((v) => +v.toFixed(2)), camFov: camera.fov };
    },
    dbg() {
      const out = { cam: camera.position.toArray().map((v) => +v.toFixed(2)), fov: +camera.fov.toFixed(1), aspect: +camera.aspect.toFixed(2) };
      if (reelsMesh) { const b = new T.Box3().setFromObject(reelsMesh.mesh); out.reelBox = [b.min.toArray().map((v) => +v.toFixed(2)), b.max.toArray().map((v) => +v.toFixed(2))]; out.reelScale = reelsMesh.mesh.getWorldScale(new T.Vector3()).toArray().map((v) => +v.toFixed(3)); }
      if (slotHolder) { const b = new T.Box3().setFromObject(slotHolder); out.slotBox = [b.min.toArray().map((v) => +v.toFixed(2)), b.max.toArray().map((v) => +v.toFixed(2))]; }
      out.draws = renderer.info.render.calls; out.tris = renderer.info.render.triangles; out.tex = renderer.info.memory.textures;
      try {
        let mem = 0; const seen = new Set();
        scene.traverse((o) => {
          if (!o.isMesh) return;
          for (const m of (Array.isArray(o.material) ? o.material : [o.material])) {
            if (!m) continue;
            for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap']) {
              const tx = m[k]; if (!tx || !tx.image || seen.has(tx)) continue; seen.add(tx);
              const im = tx.image; mem += (im.width || 0) * (im.height || 0) * 4 * 1.34;
            }
          }
        });
        out.texMB = +(mem / 1048576).toFixed(1); out.texCount = seen.size;
      } catch (_) {}
      out.frameNo = frameNo; out.renderCount = renderCount; out.buildSceneCalls = buildSceneCalls; out.ms = +lastRenderMs.toFixed(1); out.lost = ctxLost; out.lostNow = ctxLostNow; out.q = qualityLevel; out.dpr = dprCap; out.soft = softGpu;
      return out;
    },
    dispose() {
      disposed = true; cancelAnimationFrame(raf);
      try { ro && ro.disconnect(); } catch (_) {}
      window.removeEventListener('resize', resize);
      try { envRT && envRT.dispose(); } catch (_) {}
      try { renderer.dispose(); } catch (_) {}
      try { if (renderer.forceContextLoss) renderer.forceContextLoss(); } catch (_) {}
    },
  };
}
